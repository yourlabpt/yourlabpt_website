/**
 * Prompt packs: small AI calls that each do one job.
 *
 * Every call is built from the same four blocks, in this order:
 *
 *   1. skill     — the stable method, from skills/_packs/<pack>/SKILL.md
 *   2. slice     — only what this job needs from the project, capped
 *   3. change    — what the person just did
 *   4. contract  — the exact JSON to answer with
 *
 * One job per call, never a chain. The answer is checked against the project before it
 * is shown (a named file must exist), and nothing is ever applied: a person reads it and
 * decides. A pack with `recheck` (Archify diagrams) has its answer drawn by Archify; a
 * refusal goes back to the model once with Archify's diagnostics, as Archify's own
 * finalize-and-repair loop does. Same call as lib/mockup-runner.js (lib/llm-call.js) — no work item, no persona
 * history.
 */
const llmCall = require('./llm-call');
const promptRegistry = require('./prompt-registry');
const skills = require('./skills');
const openspecFormat = require('./openspec-format');
const aiSteps = require('./ai-steps');
const { REQUIREMENT_TYPES, kindOf, isWritablePath } = require('./workspace-format');
const diagramKinds = require('./diagram-kinds');
const archify = require('./archify');
const archifyDiagram = require('../public/archify-diagram');
const ArtefactLine = require('../public/artefact-line');
const { normalizeRepoPath, buildScope, isInScope } = require('./agent-code-commit');
const posix = require('path').posix;

// ~2k tokens of project context. A job that needs more is a job to split.
// ponytail: fixed cap; size it from MODEL_PROFILES if packs start running on bigger engines.
const MAX_SLICE_CHARS = 8000;
const MAX_CHANGE_CHARS = 6000;

function cap(text, max) {
  const value = String(text || '');
  return value.length > max ? `${value.slice(0, max)}\n… (cortado em ${max} caracteres)` : value;
}

/*
 * Engineers set the objectives and the architecture; the AI builds from what they approved,
 * and says what it decided on its own. Every pack that builds answers with `decisions` —
 * each choice the request did not fix — and they are recorded on the task for a person to
 * rule on (lib/work-items.js decisions). Approved artefacts are fixed: the AI may propose to
 * change one only as a decision.
 */
const DECISIONS_CONTRACT = [
  '"decisions":[{"decision":"<o que decidiu que o pedido não fixava, numa frase>","why":"<porquê>","affects":["<caminho de um ficheiro>"],"kind":"<structure|characteristics|dependencies|interfaces|construction|design>","security":<true|false>}]',
  'Em `decisions` ponha cada escolha que fez por sua conta (um nome, uma estrutura, uma biblioteca, um campo, um caminho que o pedido não dizia). [] se não houve nenhuma. `kind`: structure se muda as peças ou como se ligam; characteristics se mexe numa característica de yourlab/project.md (desempenho, disponibilidade…); dependencies se acrescenta ou troca uma dependência (biblioteca, serviço externo, módulo de que outro passa a depender); interfaces se muda um contrato que outros usam (API, formato de ficheiro, evento); construction se escolhe plataforma, framework, ferramenta ou processo; design para tudo o resto (um nome, um campo, uma função). `security`: true se toca em autenticação, permissões, segredos ou dados pessoais. As cinco primeiras e as de segurança viram um ADR proposto que uma pessoa decide: não escreva ficheiros em yourlab/decisions/, a plataforma escreve-os.',
].join('\n');
const MAX_DECISIONS = 6;

// Nygard's five (fosa ch19 p.304–305) and «design» for the rest; the AI may answer in Portuguese.
const DECISION_KINDS = new Set(['structure', 'characteristics', 'dependencies', 'interfaces', 'construction', 'design']);
const KIND_ALIAS = { estrutura: 'structure', caracteristicas: 'characteristics', dependencias: 'dependencies', construcao: 'construction', desenho: 'design' };
function decisionKindOf(value) {
  const word = String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  return DECISION_KINDS.has(word) ? word : KIND_ALIAS[word] || 'design';
}

/** The decisions in an answer: at most six, each one sentence, with the files it touches and its kind. */
function decisionsOf(answer) {
  const raw = Array.isArray(answer?.decisions) ? answer.decisions : [];
  return raw.map((entry) => ({
    decision: String(entry?.decision || entry?.title || '').replace(/\s+/g, ' ').trim().slice(0, 300),
    why: String(entry?.why || entry?.rationale || '').replace(/\s+/g, ' ').trim().slice(0, 400),
    affects: (Array.isArray(entry?.affects) ? entry.affects : []).map((path) => String(path || '').trim()).filter(Boolean).slice(0, 6),
    kind: decisionKindOf(entry?.kind),
    security: entry?.security === true || entry?.security === 'true',
  })).filter((entry) => entry.decision).slice(0, MAX_DECISIONS);
}

/** Whether a decision changes the architecture (or security): then it is an ADR a person rules on. */
function isSignificant(entry) {
  return Boolean(entry) && (entry.kind !== 'design' || entry.security === true);
}

/** The approved artefacts, for the slice: what the AI must hold fixed. */
function fixedArtefacts(snapshot) {
  const approved = ArtefactLine.approvedArtefacts(snapshot);
  const adrs = acceptedDecisions(snapshot);
  return [
    approved.length ? `Aprovados por uma pessoa (fixos: não os mude; se um tiver de mudar, diga-o em \`decisions\`):\n${approved.join('\n')}` : '',
    adrs.length ? `Decisões de arquitectura aceites (fixas: siga-as; para mudar uma, proponha outra em \`decisions\`, com kind):\n${adrs.map(adrLine).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
}

/** The accepted ADRs, for every AI call and for ler_tarefa: number, title, decision, checks. */
function acceptedDecisions(snapshot) {
  return (snapshot?.decisions || []).filter((adr) => adr.status === 'accepted').sort((a, b) => a.number - b.number)
    .map((adr) => ({ number: String(adr.number).padStart(4, '0'), file: adr.file, title: adr.title, decision: adr.decision, checks: adr.checks }));
}

function adrLine(adr) {
  return `ADR ${adr.number} ${adr.title}: ${String(adr.decision).split('\n')[0]}${adr.checks.length ? ` (verifica-se: ${adr.checks.join('; ')})` : ''}`;
}

// Archify's rules for a type run to ~30k characters: a pack that carries them lifts its cap.
const ARCHIFY_CHANGE_MAX = 48000;
// A whole Archify diagram comes back as the answer: an ERD with every column passes 4k tokens.
// 8192 is the output most DeepInfra models accept; at ~30 tokens/s that is ~4.5 minutes,
// so these calls get 6 (the browser waits on a job, not on the request: lib/async-jobs.js).
const ARCHIFY_MAX_TOKENS = 8192;
const ARCHIFY_TIMEOUT_MS = 6 * 60 * 1000;

/** The type an Archify diagram is (or will be): from its text, else from a Mermaid kind. */
function archifyTypeOf(text, fallback = 'architecture') {
  return archifyDiagram.parse(text).type?.id || fallback;
}

/** What Archify refuses among a reply's files, as one block for the repair round. */
async function archifyRecheck(files) {
  const refused = await archify.checkFiles(files);
  return refused.map((entry) => `${entry.path}:\n${entry.problems}`).join('\n\n');
}

/** What the project holds, as one line per file — names and headings, never full text. */
function projectOutline(snapshot) {
  const lines = [];
  for (const phase of snapshot?.phases || []) {
    const features = phase.features.map((feature) => `${feature.title}${feature.requirements.length ? ` [${feature.requirements.join(', ')}]` : ''}`);
    lines.push(`${phase.file} — fase ${phase.number}: ${phase.title}${features.length ? ` · features: ${features.join('; ')}` : ''}`);
  }
  for (const spec of snapshot?.requirements || []) {
    lines.push(`openspec/specs/${spec.capability}/spec.md — requisitos: ${spec.requirements.map((r) => r.title).join('; ')}`);
  }
  for (const diagram of snapshot?.diagrams || []) lines.push(`${diagram.file} — diagrama${diagram.kindLabel ? ` (${diagram.kindLabel})` : ''}: ${diagram.title}`);
  if (snapshot?.database?.entities?.length) {
    lines.push(`yourlab/database.md — entidades: ${snapshot.database.entities.map((entity) => entity.name).join(', ')}`);
  }
  for (const workflow of snapshot?.workflows || []) lines.push(`${workflow.file} — workflow: ${workflow.title}`);
  for (const screen of snapshot?.mockup?.screens || []) lines.push(`yourlab/mockup/${screen.file} — ecrã: ${screen.title}`);
  const project = snapshot?.project;
  if (project) {
    lines.push(`yourlab/project.md — propósito: ${String(project.purpose).split('\n')[0]}`);
    // What every choice is weighed against, and what must not be decided yet.
    if (project.characteristics?.length) {
      lines.push(`yourlab/project.md — características a garantir: ${project.characteristics.map((entry) => `${entry.name}${entry.check ? ` (verifica-se: ${entry.check})` : ''}`).join('; ')}`);
    }
    if (project.deferred?.length) {
      lines.push(`yourlab/project.md — adiado de propósito (não decida; se a tarefa o exigir, diga-o em decisions): ${project.deferred.map((entry) => entry.decision).join('; ')}`);
    }
  }
  return lines.join('\n');
}

function knownPaths(snapshot) {
  return new Set((snapshot?.files || []).map((file) => file.path));
}

const PACKS = {
  impact: {
    label: 'Analisar impacto',
  describe: { slice: 'Uma linha por ficheiro do projecto: nomes e títulos, nunca o texto.', change: 'O ficheiro guardado e o diff dessa gravação.' },
    // Our own packs live under skills/_packs/, apart from the vendored persona skills.
    skill: '_packs/impact',
    // Whose engine settings the call borrows. Personas are on hold; this is plumbing.
    slice: ({ snapshot }) => projectOutline(snapshot),
    change: ({ input }) => `Ficheiro alterado: ${input.path}\n\n${input.diff}`,
    contract: [
      'Responda APENAS com este JSON, sem texto antes ou depois:',
      '{"artefacts":[{"path":"<caminho da lista>","why":"<uma frase>"}],',
      ' "codeAreas":[{"area":"<parte do código>","why":"<uma frase>"}],',
      ' "summary":"<uma frase>"}',
      'No máximo 8 itens em cada lista. Listas vazias se nada for afectado.',
    ].join('\n'),
    validate(answer, { snapshot, input }) {
      const paths = knownPaths(snapshot);
      const artefacts = Array.isArray(answer?.artefacts) ? answer.artefacts : [];
      // A path the project does not have is a hallucination; it is dropped and counted.
      const kept = artefacts.filter((entry) => paths.has(String(entry?.path)) && entry.path !== input.path).slice(0, 8);
      return {
        result: {
          artefacts: kept.map((entry) => ({ path: String(entry.path), why: String(entry.why || '').slice(0, 300) })),
          codeAreas: (Array.isArray(answer?.codeAreas) ? answer.codeAreas : []).slice(0, 8)
            .map((entry) => ({ area: String(entry?.area || '').slice(0, 120), why: String(entry?.why || '').slice(0, 300) }))
            .filter((entry) => entry.area),
          summary: String(answer?.summary || '').slice(0, 300),
        },
        dropped: artefacts.length - kept.length,
      };
    },
    inputError: ({ input, snapshot }) => {
      if (!snapshot?.initialized) return 'O projecto ainda não foi lido do repositório. Toque em Actualizar em Artefactos.';
      return !input?.path || !input?.diff ? 'Falta o ficheiro e a alteração a analisar.' : '';
    },
  },

  split_task: {
    label: 'Dividir tarefa',
  describe: { slice: 'A tarefa: título, descrição e critérios de aceitação.', change: 'O pedido fixo: dividir em tarefas mais pequenas.' },
    skill: '_packs/split-task',
    sliceLabel: 'A tarefa:',
    // The task itself is the slice: nothing else is needed to cut it.
    slice: ({ task }) => [
      `Título: ${task.title}`,
      task.descriptionMarkdown ? `Descrição:\n${task.descriptionMarkdown}` : '',
      task.acceptanceCriteriaMarkdown ? `Critérios de aceitação:\n${task.acceptanceCriteriaMarkdown}` : '',
    ].filter(Boolean).join('\n\n'),
    change: () => 'Divida esta tarefa em tarefas mais pequenas.',
    contract: [
      'Responda APENAS com este JSON, sem texto antes ou depois:',
      '{"tasks":[{"title":"<imperativo curto>","goal":"<uma frase>"}],"summary":"<uma frase>"}',
      'Entre 2 e 6 tarefas, pela ordem em que devem ser feitas.',
    ].join('\n'),
    validate(answer) {
      const raw = Array.isArray(answer?.tasks) ? answer.tasks : [];
      const seen = new Set();
      const tasks = [];
      for (const entry of raw) {
        const title = String(entry?.title || '').trim().slice(0, 140);
        if (!title || seen.has(title.toLowerCase())) continue;
        seen.add(title.toLowerCase());
        tasks.push({ title, goal: String(entry?.goal || '').trim().slice(0, 400) });
      }
      const kept = tasks.slice(0, 6);
      return { result: { tasks: kept, summary: String(answer?.summary || '').slice(0, 300) }, dropped: raw.length - kept.length };
    },
    inputError: ({ task }) => (!task ? 'Tarefa não encontrada.' : ''),
  },
};

/**
 * Writing down what existing code already does, one area at a time. The files are read
 * by the route (only from an area the survey found), not by the model.
 */
PACKS.artefacts_from_code = {
  label: 'Requisitos a partir do código',
  describe: { slice: 'Até 6 ficheiros de uma parte do código que o levantamento encontrou.', change: 'A parte do código a descrever como requisitos.' },
  skill: '_packs/artefacts-from-code',
  sliceLabel: 'O código desta parte:',
  needsCode: true,
  slice: ({ code }) => (code || []).map((file) => `### ${file.path}\n${file.content}`).join('\n\n'),
  change: ({ input }) => `Parte do código: ${input.area}. Escreva os requisitos que este código já cumpre.`,
  contract: [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    '{"capability":"<slug>","summary":"<uma frase>",',
    ' "requirements":[{"title":"<curto>","type":"functional|non_functional|stakeholder|undefined",',
    '   "shall":"O sistema SHALL …","scenarios":[{"title":"…","when":"…","then":"…"}]}]}',
    'No máximo 12 requisitos e 3 cenários por requisito.',
  ].join('\n'),
  validate(answer, { input }) {
    const raw = Array.isArray(answer?.requirements) ? answer.requirements : [];
    const requirements = raw
      .map((entry) => ({
        title: String(entry?.title || '').trim().slice(0, 140),
        // A type the platform does not know is not guessed into one it does.
        type: REQUIREMENT_TYPES.includes(String(entry?.type)) && entry.type !== 'test_case' && entry.type !== 'out_of_scope' ? entry.type : 'undefined',
        shall: String(entry?.shall || '').trim().slice(0, 600),
        module: input.area,
        scenarios: (Array.isArray(entry?.scenarios) ? entry.scenarios : []).slice(0, 3).map((scenario) => ({
          title: String(scenario?.title || '').trim().slice(0, 140),
          when: String(scenario?.when || '').trim().slice(0, 300),
          then: String(scenario?.then || '').trim().slice(0, 300),
        })).filter((scenario) => scenario.title),
      }))
      .filter((entry) => entry.title && entry.shall)
      .slice(0, 12);
    const capability = openspecFormat.slugify(String(answer?.capability || input.area.split('/').pop() || 'codigo')) || 'codigo';
    const spec = openspecFormat.serializeSpec({
      capability,
      title: capability,
      module: input.area,
      purpose: `Gerado do código em ${input.area}, por rever. ${String(answer?.summary || '').slice(0, 300)}`.trim(),
      requirements,
    });
    return {
      result: { capability, path: `openspec/specs/${capability}/spec.md`, requirements, summary: String(answer?.summary || '').slice(0, 300), spec },
      dropped: raw.length - requirements.length,
    };
  },
  inputError: ({ input, code }) => {
    if (!input?.area) return 'Escolha uma parte do código.';
    return code?.length ? '' : 'Não encontrei ficheiros de código nessa parte.';
  },
};

/**
 * One yourlab/ artefact written from code, as whole files. The step (lib/ai-steps.js)
 * says which kind of file and which sources; the route reads the sources, not the model.
 */
PACKS.artefact_from_code = {
  label: 'Artefacto a partir do código',
  maxTokens: ARCHIFY_MAX_TOKENS,
  describe: { slice: 'Os factos do levantamento e os ficheiros de apoio do passo.', change: 'O ficheiro a escrever e o seu formato, tirado do GUIDE.md.' },
  skill: '_packs/artefact-from-code',
  sliceLabel: 'O que o código mostra:',
  slice: ({ step, sources, snapshot }) => [
    step.facts,
    step.needsOutline ? `O projecto já escrito:\n${projectOutline(snapshot)}` : '',
    sources,
  ].filter(Boolean).join('\n\n') || '(sem ficheiros de apoio — use só os factos)',
  change: ({ step, current }) => [
    `Escreva ${step.target} — ${step.title}.`,
    'Formato obrigatório (de yourlab/GUIDE.md):',
    aiSteps.guideSection(step.kind, step.target),
    step.kind === 'diagram' && String(step.target).endsWith('.json') ? archify.promptNote(archifyTypeOf(current, archifyDiagram.TYPE[step.diagramKind] ? step.diagramKind : 'architecture')) : '',
    step.kind === 'diagram' && String(step.target).endsWith('.mmd') ? diagramKinds.promptNote(current || `%% kind: ${step.diagramKind || 'contentores'}`) : '',
    current ? `Versão actual, mantenha o que ainda é verdade:\n${current}` : '',
  ].filter(Boolean).join('\n\n'),
  changeMax: ARCHIFY_CHANGE_MAX,
  recheck: (result) => archifyRecheck(result.files),
  contract: [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    '{"files":[{"path":"<caminho completo>","content":"<ficheiro inteiro>"}],"summary":"<uma frase>",' + DECISIONS_CONTRACT.split('\n')[0] + '}',
    'Só ficheiros deste tipo, no máximo 4.',
    DECISIONS_CONTRACT.split('\n')[1],
  ].join('\n'),
  validate(answer, { step }) {
    const raw = Array.isArray(answer?.files) ? answer.files : [];
    const files = aiSteps.checkFiles(step, raw);
    return { result: { files, summary: String(answer?.summary || '').slice(0, 300), decisions: decisionsOf(answer) }, dropped: raw.length - files.length };
  },
  inputError: ({ step }) => (!step || step.kind === 'spec' ? 'Passo desconhecido.' : ''),
};

/**
 * One artefact changed the way a person asked in a sentence. The route reads the file;
 * the answer is the whole file, which opens as a draft — Guardar is still the person's.
 */
PACKS.edit_artefact = {
  label: 'Editar artefacto',
  maxTokens: ARCHIFY_MAX_TOKENS,
  describe: { slice: 'O ficheiro como está agora, lido do repositório.', change: 'A frase da pessoa e o formato do ficheiro, do GUIDE.md.' },
  skill: '_packs/edit-artefact',
  needsFile: true,
  // A whole mockup screen is the file; cutting it would return a cut file.
  sliceMax: 24000,
  sliceLabel: 'O ficheiro, como está agora:',
  slice: ({ input, current }) => `${input.path}\n\n${current || '(ainda vazio)'}`,
  change: ({ input, current }) => [
    `O pedido: ${input.request}`,
    input.part ? `A parte do diagrama em que a pessoa tocou (mude esta; o resto só se o pedido o exigir):\n${input.part}` : '',
    'Formato obrigatório (de yourlab/GUIDE.md):',
    aiSteps.guideSection(kindOf(input.path), input.path) || '(siga o formato que o ficheiro já tem)',
    archifyDiagram.isPath(input.path) ? archify.promptNote(archifyTypeOf(current)) : '',
    kindOf(input.path) === 'diagram' && !archifyDiagram.isPath(input.path) ? diagramKinds.promptNote(current) : '',
  ].filter(Boolean).join('\n\n'),
  changeMax: ARCHIFY_CHANGE_MAX,
  recheck: (result) => archifyRecheck(result.file ? [result.file] : []),
  contract: ({ input }) => (archifyDiagram.isPath(input?.path) ? [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    `{"diagram":{<o diagrama Archify inteiro, já alterado>},"summary":"<uma frase: o que mudou>",${DECISIONS_CONTRACT.split('\n')[0]}}`,
    DECISIONS_CONTRACT.split('\n')[1],
  ] : [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    `{"content":"<o ficheiro inteiro, já alterado>","summary":"<uma frase: o que mudou>",${DECISIONS_CONTRACT.split('\n')[0]}}`,
    DECISIONS_CONTRACT.split('\n')[1],
  ]).join('\n'),
  validate(answer, { input }) {
    const diagram = archifyDiagram.isPath(input.path) ? archifyDiagramIn(answer) : null;
    const content = diagram ? archifyDiagram.stringify(diagram) : answer?.content;
    const [file] = aiSteps.checkFiles({ kind: kindOf(input.path) }, [{ path: input.path, content }]);
    return {
      result: { file: file || null, summary: String(answer?.summary || '').slice(0, 300), decisions: decisionsOf(answer) },
      dropped: file ? 0 : 1,
    };
  },
  inputError: ({ input }) => {
    if (!kindOf(input?.path)) return 'Escolha um artefacto.';
    return String(input?.request || '').length < 3 ? 'Diga numa frase o que mudar.' : '';
  },
};

/**
 * An older Mermaid diagram rewritten as Archify's JSON, the way Archify reads Mermaid input
 * (SKILL.md «Mermaid input»): the topology and meaning are kept, the styling is not; each
 * `%% code:` link becomes the part's `sources`. The answer opens as a new .json draft.
 */
PACKS.archify_from_mermaid = {
  label: 'Converter diagrama para o Archify',
  maxTokens: ARCHIFY_MAX_TOKENS,
  describe: { slice: 'O diagrama Mermaid, lido do repositório.', change: 'As regras do Archify para o tipo de diagrama de destino.' },
  skill: '_packs/archify-from-mermaid',
  needsFile: true,
  sliceMax: 24000,
  sliceLabel: 'O diagrama Mermaid:',
  slice: ({ input, current }) => `${input.path}\n\n${current || '(vazio)'}`,
  change: ({ current, input }) => {
    const type = mermaidToArchifyType(current, input?.type);
    return [
      `Escreva este diagrama no formato do Archify, diagram_type «${type}».`,
      'Como o Archify lê Mermaid: mantenha a topologia e o significado (peças, ligações, sentidos, rótulos, condições), não o estilo. O tipo de destino já foi escolhido por uma pessoa: escreva-o nesse tipo, mesmo que o Mermaid seja de outra forma (um flowchart de peças vira architecture; um gantt vira timeline com um evento por tarefa ou marco).',
      'Seja compacto: o JSON sem espaços nem quebras de linha, sem campos opcionais que não acrescentem nada.',
      'O título (`%% title:`) passa a meta.title. Cada linha `%% code: no = pasta` passa a `"sources": [{ "path": "pasta" }]` na parte com esse id. Mantenha os ids do Mermaid em minúsculas.',
      archify.promptNote(type),
    ].join('\n\n');
  },
  changeMax: ARCHIFY_CHANGE_MAX,
  contract: [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    `{"diagram":{<o diagrama Archify inteiro>},"summary":"<uma frase: o que foi mantido e o que mudou de forma>",${DECISIONS_CONTRACT.split('\n')[0]}}`,
    DECISIONS_CONTRACT.split('\n')[1],
  ].join('\n'),
  validate(answer, { input }) {
    const target = String(input.path || '').replace(/\.mmd$/, '.json');
    const diagram = archifyDiagramIn(answer);
    const [file] = diagram ? aiSteps.checkFiles({ kind: 'diagram' }, [{ path: target, content: archifyDiagram.stringify(diagram) }]) : [];
    return { result: { file: file || null, summary: String(answer?.summary || '').slice(0, 300), decisions: decisionsOf(answer) }, dropped: file ? 0 : 1 };
  },
  recheck: (result) => archifyRecheck(result.file ? [result.file] : []),
  inputError: ({ input }) => (/^yourlab\/diagrams\/[a-z0-9-]+\.mmd$/.test(String(input?.path || '')) ? '' : 'Escolha um diagrama .mmd para converter.'),
};

/**
 * The diagram in a model's answer, however it came: `{diagram:{…}}`, `{diagram:"<json>"}`,
 * `{content:"<json>"}`, or the diagram itself at the top level.
 */
function archifyDiagramIn(answer) {
  if (!answer || typeof answer !== 'object') return null;
  if (answer.diagram && typeof answer.diagram === 'object') return answer.diagram;
  for (const text of [answer.diagram, answer.content]) {
    if (typeof text === 'string') { const read = archifyDiagram.parse(text); if (read.diagram) return read.diagram; }
  }
  return answer.diagram_type ? (({ summary, ...diagram }) => diagram)(answer) : null;
}

/** The Archify type a conversion writes: the person's choice, else the suggestion. */
function mermaidToArchifyType(source, chosen = '') {
  return archifyDiagram.TYPE[chosen] ? chosen : archifyDiagram.suggestType(source);
}

/**
 * From an artefact to code: a diagram node or a workflow changed (or a sentence asked
 * for a change), and the code in the folders it is linked to follows. The route reads
 * the artefact, its links and the code; the scope comes from the links, never from the
 * browser.
 */
PACKS.code_from_artefact = {
  label: 'Código a partir do artefacto',
  describe: { slice: 'O artefacto (diagrama ou workflow) e até 6 ficheiros das pastas a que está ligado.', change: 'A frase da pessoa ou o diff do artefacto guardado.' },
  skill: '_packs/code-from-artefact',
  needsArtefactCode: true,
  sliceLabel: 'O artefacto e o código ligado a ele:',
  sliceMax: 30000,
  slice: ({ artefact, codeFiles = [], scope, input, snapshot }) => [
    `Pode escrever em: ${(scope?.prefixes || []).join(', ')}`,
    fixedArtefacts(snapshot),
    '',
    `### ${artefact.path} (o artefacto${input.nodeId ? `; o nó em causa é «${input.nodeId}»` : ''})`,
    ...[archifyDiagram.isPath(artefact.path)
      ? `Diagrama Archify (${archifyTypeOf(artefact.content)}). Cada parte aponta para o código em \`sources\`.`
      : diagramKinds.oneLine(artefact.content)].filter(Boolean),
    artefact.content,
    ...codeFiles.map((file) => `### ${file.path}\n${file.content}`),
  ].join('\n\n'),
  change: ({ input }) => [
    input.request ? `O pedido: ${input.request}` : '',
    input.diff ? `O que mudou no artefacto:\n${input.diff}` : '',
    !input.request && !input.diff ? 'Faça o código fazer o que o artefacto diz.' : '',
  ].filter(Boolean).join('\n\n'),
  contract: [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    `{"files":[{"path":"<caminho>","content":"<ficheiro completo>"}],"summary":"<uma frase>",${DECISIONS_CONTRACT.split('\n')[0]}}`,
    'No máximo 4 ficheiros, só dentro de «Pode escrever em».',
    DECISIONS_CONTRACT.split('\n')[1],
  ].join('\n'),
  validate(answer, { scope }) {
    const checked = PACKS.code_from_tests.validate(answer, { scope });
    checked.result.decisions = decisionsOf(answer);
    return checked;
  },
  inputError: ({ artefact, scope, input }) => {
    if (!artefact?.content) return 'Artefacto não encontrado.';
    if (!scope || scope.unrestricted || !scope.prefixes.length) return 'Ligue este nó ou workflow a uma pasta do código primeiro (no estúdio, «Código ligado»).';
    return input.request || input.diff ? '' : 'Diga numa frase o que mudar, ou guarde primeiro a alteração ao diagrama.';
  },
};

/**
 * One task done: the task, the artefacts it points to and, when one of them is linked to
 * code, that code. Answers whole files; the route shows them as diffs and writes nothing
 * until a person accepts. Artefacts keep their format (yourlab/GUIDE.md); code stays
 * inside the folders the artefact is linked to.
 */
const MAX_ARTEFACT_CHARS = 60000;
PACKS.resolve_task = {
  label: 'Resolver tarefa',
  maxTokens: ARCHIFY_MAX_TOKENS,
  describe: { slice: 'Os ficheiros a que a tarefa aponta, o código ligado a eles e uma linha por ficheiro do projecto.', change: 'A tarefa: título, descrição e critérios.' },
  skill: '_packs/resolve-task',
  sliceLabel: 'Os ficheiros desta tarefa:',
  sliceMax: 30000,
  slice: ({ artefacts = [], codeFiles = [], scope, snapshot }) => [
    scope?.prefixes?.length ? `Pode escrever em: ${scope.prefixes.join(', ')} (código) e nos artefactos.` : 'Pode escrever só nos artefactos (yourlab/, openspec/specs/).',
    fixedArtefacts(snapshot),
    ...artefacts.map((file) => `### ${file.path}\n${file.content || '(ainda vazio)'}`),
    ...codeFiles.map((file) => `### ${file.path}\n${file.content}`),
    `O resto do projecto, uma linha por ficheiro:\n${projectOutline(snapshot)}`,
  ].join('\n\n'),
  change: ({ task, artefacts = [], input = {} }) => {
    // A task on an Archify diagram carries Archify's rules for that diagram's type.
    const diagram = artefacts.find((file) => archifyDiagram.isPath(file.path));
    return [
      // Another round on the same Change: the files above are the last round; the person says what to change.
      input.revision ? `Uma pessoa reviu a ronda anterior (os ficheiros acima já a incluem) e pede: ${String(input.revision).slice(0, 1500)}\nDevolva os ficheiros que mudam, inteiros.` : '',
      `A tarefa: ${task.title}`,
      task.descriptionMarkdown ? `Descrição:\n${task.descriptionMarkdown}` : '',
      task.acceptanceCriteriaMarkdown ? `Critérios de aceitação:\n${task.acceptanceCriteriaMarkdown}` : '',
      diagram ? `${diagram.path} é um diagrama do Archify. ${archify.promptNote(archifyTypeOf(diagram.content))}` : '',
    ].filter(Boolean).join('\n\n');
  },
  changeMax: ARCHIFY_CHANGE_MAX,
  recheck: (result) => archifyRecheck(result.files),
  contract: [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    `{"files":[{"path":"<caminho>","content":"<ficheiro completo>"}],"summary":"<uma ou duas frases>",${DECISIONS_CONTRACT.split('\n')[0]}}`,
    'No máximo 6 ficheiros: artefactos (yourlab/, openspec/specs/) ou código dentro de «Pode escrever em».',
    DECISIONS_CONTRACT.split('\n')[1],
  ].join('\n'),
  validate(answer, { scope }) {
    const raw = Array.isArray(answer?.files) ? answer.files : [];
    const seen = new Set();
    const files = [];
    for (const entry of raw) {
      const path = normalizeRepoPath(entry?.path);
      const content = String(entry?.content || '');
      if (!path || seen.has(path) || !content.trim()) continue;
      const artefact = isWritablePath(path) && content.length <= MAX_ARTEFACT_CHARS;
      const code = !artefact && scope?.prefixes?.length
        && PACKS.code_from_tests.validate({ files: [{ path, content }] }, { scope }).result.files.length === 1;
      if (!artefact && !code) continue;
      seen.add(path);
      files.push({ path, content });
    }
    const kept = files.slice(0, 6);
    return { result: { files: kept, summary: String(answer?.summary || '').slice(0, 400), decisions: decisionsOf(answer) }, dropped: raw.length - kept.length };
  },
  inputError: ({ task, snapshot }) => {
    if (!task) return 'Tarefa não encontrada.';
    return snapshot?.initialized ? '' : 'O projecto ainda não foi lido do repositório. Toque em Actualizar em Artefactos.';
  },
};

// Where a test file may live. Anything else a pack returns is not a test and is dropped.
const TEST_PATH = /(^|\/)(tests?|__tests__|spec)\/.+\.[a-z]+$|\.(test|spec)\.[a-z]+$|(^|\/)test_[^/]+\.py$|_test\.(go|py)$/i;
const MAX_TEST_FILE_CHARS = 20000;

/** A safe, test-shaped repository path, or '' when it is not one. */
function testPath(raw) {
  const clean = normalizeRepoPath(raw);
  return clean && TEST_PATH.test(clean) && !clean.startsWith('yourlab/') ? clean : '';
}

// The frameworks whose name in package.json says how tests are run here.
const TEST_FRAMEWORKS = ['vitest', 'jest', 'mocha', 'ava', 'tap', '@playwright/test', 'cypress', 'supertest'];

PACKS.tests_from_artefacts = {
  label: 'Testes a partir dos requisitos',
  describe: { slice: 'Os requisitos e cenários de uma capacidade, a ferramenta de testes e os testes que já existem.', change: 'O pedido fixo: testes que provam estes requisitos.' },
  skill: '_packs/tests-from-artefacts',
  sliceLabel: 'Os requisitos a testar:',
  needsTestContext: true,
  slice: ({ snapshot, input, framework, existingTests }) => {
    const spec = (snapshot?.requirements || []).find((entry) => entry.capability === input.capability);
    const requirements = (spec?.requirements || []).map((requirement) => [
      `- ${requirement.id ? `[${requirement.id}] ` : ''}${requirement.title} (${requirement.type}): ${requirement.shall}`,
      ...requirement.scenarios.map((scenario) => `  - Cenário «${scenario.title}»: QUANDO ${scenario.when} ENTÃO ${scenario.then}`),
    ].join('\n'));
    return [
      `Capacidade: ${input.capability} (openspec/specs/${input.capability}/spec.md)`,
      `Framework de testes: ${framework || 'não detectado — use o runner padrão da linguagem'}`,
      existingTests?.length ? `Testes que já existem: ${existingTests.join(', ')}` : 'Ainda não há testes no repositório.',
      '',
      ...requirements,
    ].join('\n');
  },
  change: () => 'Escreva os testes que verificam estes requisitos e cenários, antes do código.',
  contract: [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    '{"files":[{"path":"tests/…","content":"<ficheiro completo>"}],',
    ' "covers":[{"requirement":"<título>","scenario":"<título ou vazio>"}],"summary":"<uma frase>"}',
    'No máximo 3 ficheiros, só de testes.',
  ].join('\n'),
  validate(answer) {
    const raw = Array.isArray(answer?.files) ? answer.files : [];
    const seen = new Set();
    const files = [];
    for (const entry of raw) {
      const path = testPath(entry?.path);
      const content = String(entry?.content || '');
      if (!path || seen.has(path) || !content.trim() || content.length > MAX_TEST_FILE_CHARS) continue;
      seen.add(path);
      files.push({ path, content });
    }
    const kept = files.slice(0, 3);
    return {
      result: {
        files: kept,
        covers: (Array.isArray(answer?.covers) ? answer.covers : []).slice(0, 40)
          .map((entry) => ({ requirement: String(entry?.requirement || '').slice(0, 140), scenario: String(entry?.scenario || '').slice(0, 140) }))
          .filter((entry) => entry.requirement),
        summary: String(answer?.summary || '').slice(0, 300),
      },
      dropped: raw.length - kept.length,
    };
  },
  inputError: ({ snapshot, input }) => {
    if (!snapshot?.initialized) return 'O projecto ainda não foi lido do repositório. Toque em Actualizar em Artefactos.';
    const spec = (snapshot.requirements || []).find((entry) => entry.capability === input?.capability);
    return spec?.requirements?.length ? '' : 'Essa capacidade não tem requisitos para testar.';
  },
};

// Files a code pack never writes, whatever the scope says.
const NEVER_CODE = /(^|\/)(package(-lock)?\.json|yarn\.lock|pnpm-lock\.yaml|\.env[^/]*)$|^(yourlab|openspec)\//i;
const MAX_CODE_FILE_CHARS = 40000;

/**
 * The code files a test file imports by relative path, resolved even when they do not
 * exist yet — tests come first. JS/TS only.
 * ponytail: relative require/import only; add language-specific resolvers when a Python or Go project needs it.
 */
function importTargets(testFilePath, content) {
  const dir = posix.dirname(testFilePath);
  const found = new Set();
  const patterns = [/require\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g, /from\s+['"](\.{1,2}\/[^'"]+)['"]/g, /import\s+['"](\.{1,2}\/[^'"]+)['"]/g];
  for (const pattern of patterns) {
    for (const match of String(content || '').matchAll(pattern)) {
      let target = normalizeRepoPath(posix.join(dir, match[1]));
      if (!target) continue;
      if (!/\.[a-z]+$/i.test(target)) target += posix.extname(testFilePath).replace(/^\.(test|spec)/, '') || '.js';
      if (!testPath(target) && !NEVER_CODE.test(target)) found.add(target);
    }
  }
  return [...found].sort();
}

/** Where a code pack may write: the folders of what the tests import. Empty = nowhere. */
function codeScopeFor(targets) {
  return buildScope({ modulePaths: [...new Set(targets.map((target) => posix.dirname(target)).filter((dir) => dir && dir !== '.'))] });
}

PACKS.code_from_tests = {
  label: 'Código a partir dos testes',
  describe: { slice: 'Os testes escolhidos e o código que eles importam.', change: 'A falha dos testes, se a pessoa a colou.' },
  skill: '_packs/code-from-tests',
  sliceLabel: 'Os testes e o código que eles usam:',
  needsTestsAndCode: true,
  slice: ({ testFiles = [], codeFiles = [], scope }) => [
    `Pode escrever em: ${(scope?.prefixes || []).join(', ')}`,
    '',
    ...testFiles.map((file) => `### ${file.path} (teste — não alterar)\n${file.content}`),
    ...codeFiles.map((file) => `### ${file.path}${file.content ? '' : ' (ainda não existe)'}\n${file.content}`),
  ].join('\n\n'),
  change: ({ input }) => (input.failure
    ? `Estes testes falham com:\n${String(input.failure).slice(0, 3000)}`
    : 'Escreva o código que faz estes testes passar.'),
  contract: [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    '{"files":[{"path":"<caminho>","content":"<ficheiro completo>"}],"summary":"<uma frase>"}',
    'No máximo 4 ficheiros, só dentro de «Pode escrever em».',
  ].join('\n'),
  validate(answer, { scope }) {
    const raw = Array.isArray(answer?.files) ? answer.files : [];
    const seen = new Set();
    const files = [];
    for (const entry of raw) {
      const path = normalizeRepoPath(entry?.path);
      const content = String(entry?.content || '');
      if (!path || seen.has(path) || testPath(path) || NEVER_CODE.test(path)) continue;
      if (!content.trim() || content.length > MAX_CODE_FILE_CHARS || !isInScope(path, scope)) continue;
      seen.add(path);
      files.push({ path, content });
    }
    const kept = files.slice(0, 4);
    return { result: { files: kept, summary: String(answer?.summary || '').slice(0, 400) }, dropped: raw.length - kept.length };
  },
  inputError: ({ testFiles, scope }) => {
    if (!testFiles?.length) return 'Escolha os testes a fazer passar.';
    // Fail closed: with nowhere declared, nothing is written.
    return scope && !scope.unrestricted ? '' : 'Os testes não importam código que eu consiga localizar (import/require relativo). Acrescente o import e tente de novo.';
  },
};

/**
 * From code back to the artefacts: which written artefacts the new code makes untrue,
 * and a short edit for each. Proposals only — a person makes the edit in Artefactos,
 * and saving it leaves a task like any other edit.
 */
PACKS.sync_back = {
  label: 'Os artefactos ainda dizem o mesmo?',
  describe: { slice: 'O índice do projecto: nomes e títulos dos artefactos.', change: 'Os diffs do código acabado de escrever.' },
  skill: '_packs/sync-back',
  slice: ({ snapshot }) => projectOutline(snapshot),
  change: ({ input }) => (input.changes || []).slice(0, 4)
    .map((change) => `### ${change.path}\n${cap(change.diff, 2000)}`).join('\n\n'),
  contract: [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    '{"proposals":[{"path":"<caminho da lista>","why":"<o que deixou de ser verdade>","suggestion":"<o que mudar, 1–2 frases>"}],',
    ' "summary":"<uma frase>"}',
    'No máximo 6 propostas. Lista vazia se os artefactos continuam certos.',
  ].join('\n'),
  validate(answer, { snapshot }) {
    const paths = knownPaths(snapshot);
    const raw = Array.isArray(answer?.proposals) ? answer.proposals : [];
    const seen = new Set();
    const proposals = [];
    for (const entry of raw) {
      const path = String(entry?.path || '');
      const suggestion = String(entry?.suggestion || '').trim().slice(0, 600);
      // Only a real, editable artefact; never the guide; one proposal per file.
      if (!paths.has(path) || path === 'yourlab/GUIDE.md' || seen.has(path) || !suggestion) continue;
      seen.add(path);
      proposals.push({ path, why: String(entry?.why || '').trim().slice(0, 300), suggestion });
    }
    const kept = proposals.slice(0, 6);
    return { result: { proposals: kept, summary: String(answer?.summary || '').slice(0, 300) }, dropped: raw.length - kept.length };
  },
  inputError: ({ snapshot, input }) => {
    if (!snapshot?.initialized) return 'O projecto ainda não foi lido do repositório. Toque em Actualizar em Artefactos.';
    return (input?.changes || []).some((change) => change.path && change.diff) ? '' : 'Falta a alteração de código a comparar.';
  },
};

/** Which test framework the project already uses, read from its package.json. */
function detectTestFramework(survey) {
  const deps = survey?.packageJson?.dependencies || [];
  return TEST_FRAMEWORKS.find((name) => deps.includes(name)) || '';
}

/**
 * The child tasks a split creates, in order. Each depends on the one before it, so the
 * sequence the AI proposed is the sequence the work follows. Pure, so it can be tested.
 */
function splitDrafts(parent, tasks, { now, actorUserId, newId }) {
  const drafts = [];
  for (const [index, entry] of tasks.entries()) {
    const id = newId();
    drafts.push({
      id,
      title: entry.title,
      descriptionMarkdown: [entry.goal, '', `Parte ${index + 1} de ${tasks.length} de «${parent.title}».`].join('\n').trim(),
      complexity: 'low',
      status: 'planned',
      origin: 'platform',
      // 'both' would make each child's status derive from children it does not have.
      executorMode: 'human',
      deliveryStageId: parent.deliveryStageId || 'unclassified',
      parentTaskId: parent.id,
      dependencyTaskIds: drafts.length ? [drafts[drafts.length - 1].id] : [],
      sourceRefs: [{ type: 'split_from', id: parent.id, label: parent.title }],
      createdAt: now,
      updatedAt: now,
      createdBy: actorUserId,
      updatedBy: actorUserId,
    });
  }
  return drafts;
}

/** The four blocks, joined. Pure, so what is sent can be read and tested. */
function buildInstructions(packId, context, methodOverride = '') {
  const pack = PACKS[packId];
  if (!pack) throw new Error(`Pacote desconhecido: ${packId}`);
  const method = methodOverride || skills.readBody(pack.skill);
  if (!method) throw new Error(`Falta skills/${pack.skill}/SKILL.md.`);
  return [
    method,
    '---',
    pack.sliceLabel || 'O projecto (só nomes e títulos):',
    cap(pack.slice(context), pack.sliceMax || MAX_SLICE_CHARS),
    '---',
    'A alteração:',
    cap(pack.change(context), pack.changeMax || MAX_CHANGE_CHARS),
    '---',
    typeof pack.contract === 'function' ? pack.contract(context) : pack.contract,
  ].join('\n\n');
}

/** Pulls the JSON object out of whatever came back — fenced, prefixed, or bare. */
function parseAnswer(raw) {
  const text = String(raw || '');
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1));
  } catch {
    return null;
  }
}

/** The second round: the same prompt, the refused answer and what Archify said about it. */
function repairPrompt(prompt, previous, refused) {
  return [
    prompt,
    '---',
    'A sua resposta anterior:',
    cap(previous, 60000),
    '---',
    'O Archify recusou-a ao desenhar:',
    refused,
    'Corrija só o que o Archify aponta, mantenha o resto, e responda de novo no mesmo formato JSON.',
  ].join('\n\n');
}

/** Builds the runner the route calls. Same connection rules as the mockup runner. */
function createPackRunner(deps) {
  // `capOf(projectId)`: the project's monthly AI budget in dollars (0 = none), plan I9.
  const { dataDir, complete = llmCall.complete, capOf = null } = deps;

  return async function runPack(packId, context) {
    const pack = PACKS[packId];
    if (!pack) return { error: `Pacote desconhecido: ${packId}`, status: 404 };
    const inputError = pack.inputError?.(context);
    if (inputError) return { error: inputError, status: 400 };

    // Over the month's budget, the call is not made: the person sees why, not a bill.
    if (context.projectId && typeof capOf === 'function') {
      const cap = Math.max(0, Number(await capOf(context.projectId)) || 0);
      if (cap) {
        const spent = await promptRegistry.spentThisMonth(dataDir, context.projectId);
        if (spent >= cap) {
          return { error: `Este projecto já gastou ${spent.toFixed(2).replace('.', ',')} $ em IA este mês; o limite é ${String(cap).replace('.', ',')} $. Aumente-o em Definições do projecto, ou espere pelo próximo mês.`, status: 402, capReached: true };
        }
      }
    }
    const started = Date.now();
    const tokensOf = (reply) => Number(reply?.usage?.total_tokens) || (Number(reply?.usage?.prompt_tokens) || 0) + (Number(reply?.usage?.completion_tokens) || 0);

    // The method is the registry's active version; the other three blocks are code.
    let prompt;
    let version = 'base';
    try {
      const active = await promptRegistry.activeMethod(dataDir, packId, skills.readBody(pack.skill));
      version = active.version;
      prompt = buildInstructions(packId, context, active.body);
    } catch (error) {
      return { error: error.message, status: 500 };
    }

    // Every run is recorded against the version it used, answered or not.
    const record = (fields) => promptRegistry.recordRun(dataDir, { packId, version, projectId: context.projectId || '', ...fields }).catch(() => '');
    try {
      const limits = pack.maxTokens ? { maxTokens: pack.maxTokens, timeoutMs: ARCHIFY_TIMEOUT_MS } : {};
      const reply = await complete({ dataDir, prompt, ...limits });
      if (reply.error) return reply;
      const answer = parseAnswer(reply.text);
      if (!answer) {
        await record({ ok: false, costUsd: reply.costUsd, model: reply.model, seconds: (Date.now() - started) / 1000, tokens: tokensOf(reply) });
        return reply.finishReason === 'length'
          ? { error: 'A resposta do modelo foi cortada a meio (passou o limite de tamanho). Peça uma alteração mais pequena, ou divida o diagrama.', status: 502 }
          : { error: 'O modelo não devolveu o JSON pedido.', status: 502 };
      }
      let { result, dropped } = await pack.validate(answer, context);
      let costUsd = Math.max(0, Number(reply.costUsd) || 0);
      let tokens = tokensOf(reply);
      // Archify draws the answer; what it refuses goes back once, with its diagnostics.
      const refused = pack.recheck ? await pack.recheck(result, context) : '';
      if (refused) {
        const retry = await complete({ dataDir, prompt: repairPrompt(prompt, reply.text, refused), ...limits });
        const again = retry.error ? null : parseAnswer(retry.text);
        costUsd += Math.max(0, Number(retry.costUsd) || 0);
        tokens += tokensOf(retry);
        if (again) ({ result, dropped } = await pack.validate(again, context));
        const still = again ? await pack.recheck(result, context) : refused;
        if (still) result.refused = still;
        result.repaired = Boolean(again) && !still;
      }
      const seconds = Math.round((Date.now() - started) / 100) / 10;
      const runId = await record({ costUsd, model: reply.model, dropped, seconds, tokens });
      return { result, dropped, costUsd, seconds, tokens, model: reply.model, runId, promptVersion: version, prompt };
    } catch (error) {
      await record({ ok: false });
      return { error: `A DeepInfra não respondeu: ${error.message}`, status: 502 };
    }
  };
}

module.exports = { PACKS, decisionsOf, isSignificant, acceptedDecisions, fixedArtefacts, mermaidToArchifyType, buildInstructions, parseAnswer, projectOutline, splitDrafts, testPath, detectTestFramework, importTargets, codeScopeFor, createPackRunner, MAX_SLICE_CHARS, MAX_TEST_FILE_CHARS, MAX_CODE_FILE_CHARS };
