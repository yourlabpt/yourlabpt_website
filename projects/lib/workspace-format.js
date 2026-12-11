/**
 * The yourlab/ folder: how a project documents itself in its own repository.
 *
 * The repository is the single source of truth for everything written about a project —
 * purpose, context, ideas, questions and answers, fases, diagrams, database, workflows,
 * the mockup — and any person or AI may edit those files. The platform only reads them.
 * This module is that reading, and it is deliberately boring:
 *
 *   - pure: files in, snapshot out. No model, no network, no clock.
 *   - deterministic: the same files give the same snapshot, whatever order they came in.
 *   - forgiving and loud: a malformed file still yields what can be read, plus a finding
 *     that names the file, the line and what to write instead.
 *
 * The rules a writer follows live in workspace-guide.md, copied into every repository as
 * yourlab/GUIDE.md. A test keeps the two in step: every path read here is named there.
 *
 * It also writes the starting folder from what the platform already knows about a
 * project, so a project documented before this existed moves over without retyping.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const openspecFormat = require('./openspec-format');
const diagramKinds = require('./diagram-kinds');
const archifyDiagram = require('../public/archify-diagram');
const { promptDiff } = require('./work-snapshot');

const ROOT = 'yourlab';
const SPEC_PREFIX = 'openspec/specs/';
const GUIDE_PATH = `${ROOT}/GUIDE.md`;
const SNAPSHOT_VERSION = 1;
const MAX_TEXT_BYTES = 200 * 1024;
// Parts in one diagram: past this, split it into layers; past the other, fix its positions.
const BIG_DIAGRAM = 30;
const SLOW_AUTO_LAYOUT = 10;

const STAGES = ['idea', 'discovery', 'requirements', 'architecture', 'roadmap', 'implementation', 'validation', 'delivery', 'operations'];
const TYPES = { ideia: 'ideia', resgate: 'resgate', consolidacao: 'consolidacao', interno: 'interno' };
const PHASE_STATUS = { planeada: 'planned', 'em curso': 'in_progress', concluida: 'done' };
const PHASE_STATUS_WORD = { planned: 'planeada', in_progress: 'em curso', done: 'concluída' };
const QUESTION_STATE = { aberta: 'open', respondida: 'answered' };
const QUESTION_AUDIENCE = { cliente: 'client', equipa: 'team' };
const IDEA_STATE = { nova: 'new', 'a explorar': 'exploring', aceite: 'accepted', rejeitada: 'rejected' };

// The requirement types the platform already works in — same ids as REQUIREMENT_TYPE_META
// in api.js, which serves their labels and prefixes to the browser. A requirement whose
// block carries no type= lands in 'undefined', so the gap is visible instead of guessed.
const REQUIREMENT_TYPES = ['stakeholder', 'functional', 'non_functional', 'test_case', 'undefined', 'out_of_scope'];

// Where each kind of file lives. The guide names every one of these.
const PATHS = {
  project: /^yourlab\/project\.md$/,
  ideas: /^yourlab\/ideas\.md$/,
  questions: /^yourlab\/questions\.md$/,
  database: /^yourlab\/database\.md$/,
  phase: /^yourlab\/phases\/(\d{2})-[a-z0-9-]+\.md$/,
  // A diagram is Archify JSON (.json, drawn by Archify) or, for the older ones, Mermaid (.mmd).
  diagram: /^yourlab\/diagrams\/[a-z0-9-]+\.(mmd|json)$/,
  workflow: /^yourlab\/workflows\/[a-z0-9-]+\.md$/,
  mockup: /^yourlab\/mockup\/[a-z0-9-]+\.html$/,
  // The approved versions of every artefact: written by the platform, read by everyone.
  versions: /^yourlab\/versions\.md$/,
  spec: /^openspec\/specs\/([^/]+)\/spec\.md$/,
};

/* ------------------------------------------------------------------ small readers */

function clean(value) {
  return String(value ?? '').trim();
}

/** Lowercase, accents off: «Propósito», «proposito» and «PROPÓSITO» are the same key. */
function key(value) {
  return clean(value).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function linesOf(content) {
  return String(content ?? '').replace(/\r\n?/g, '\n').split('\n');
}

function baseName(filePath) {
  return path.posix.basename(filePath).replace(/\.[^.]+$/, '');
}

function humanize(slug) {
  const words = String(slug).replace(/^\d+-/, '').replace(/-/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : '';
}

function frontmatter(content) {
  const all = linesOf(content);
  if (all[0]?.trim() !== '---') return { data: {}, body: all, offset: 0, present: false, broken: false };
  const end = all.findIndex((line, index) => index > 0 && line.trim() === '---');
  if (end === -1) return { data: {}, body: all, offset: 0, present: true, broken: true };
  const data = {};
  for (const line of all.slice(1, end)) {
    const match = line.match(/^\s*([^:]+):\s*(.*)$/);
    if (match) data[key(match[1])] = clean(match[2]);
  }
  return { data, body: all.slice(end + 1), offset: end + 1, present: true, broken: false };
}

/** Splits lines on headings of one level. `line` is 1-based, in the whole file. */
function sectionsOf(lines, offset, level) {
  const marker = `${'#'.repeat(level)} `;
  const sections = [];
  const before = [];
  let current = null;
  lines.forEach((line, index) => {
    if (line.startsWith(marker)) {
      current = { title: clean(line.slice(marker.length)), line: offset + index + 1, lines: [], offset: offset + index + 1 };
      sections.push(current);
    } else if (current) {
      current.lines.push(line);
    } else {
      before.push(line);
    }
  });
  return { sections, before };
}

function byTitle(sections) {
  const map = new Map();
  for (const section of sections) if (!map.has(key(section.title))) map.set(key(section.title), section);
  return map;
}

const FIELD = /^\s*[-*]\s+([^:]+):\s*(.*)$/;

function fieldsOf(lines = []) {
  const out = {};
  for (const line of lines) {
    const match = line.match(FIELD);
    if (match && !(key(match[1]) in out)) out[key(match[1])] = clean(match[2]);
  }
  return out;
}

function proseOf(lines = []) {
  return lines.filter((line) => !FIELD.test(line)).join('\n').trim();
}

function bulletsOf(lines = []) {
  return lines
    .map((line) => line.match(/^\s*[-*]\s+(.*)$/))
    .filter(Boolean)
    .map((match) => clean(match[1]))
    .filter(Boolean);
}

function listOf(value) {
  // slugify('') falls back to a default name; an empty entry is no capability at all.
  return String(value || '').split(',').map(clean).filter(Boolean).map((entry) => openspecFormat.slugify(entry));
}

/* ------------------------------------------------------------------ one reader per kind */

function readProject(file, content, note) {
  const fm = frontmatter(content);
  if (!fm.present) note(file, 1, 'error', 'Falta o bloco inicial --- com name, client, type e stage ---.');
  if (fm.broken) note(file, 1, 'error', 'O bloco inicial --- não fecha. Termine-o com uma linha só com ---.');

  const type = TYPES[key(fm.data.type)] || '';
  if (!type) note(file, 1, 'warning', 'type deve ser ideia, resgate, consolidacao ou interno.');
  const stage = STAGES.includes(key(fm.data.stage)) ? key(fm.data.stage) : '';
  if (!stage) note(file, 1, 'warning', `stage deve ser um de: ${STAGES.join(', ')}.`);

  const { sections } = sectionsOf(fm.body, fm.offset, 2);
  const map = byTitle(sections);
  const purpose = proseOf(map.get('proposito')?.lines);
  if (!purpose) note(file, 1, 'error', 'Falta a secção ## Propósito: um parágrafo sobre porque esta app existe e para quem.');

  return {
    name: clean(fm.data.name),
    client: clean(fm.data.client),
    type,
    stage,
    purpose,
    context: proseOf(map.get('contexto')?.lines),
    risks: bulletsOf(map.get('riscos')?.lines),
    assumptions: bulletsOf(map.get('assuncoes')?.lines),
  };
}

function readIdeas(file, content, note) {
  const { sections } = sectionsOf(linesOf(content), 0, 2);
  return sections.map((section) => {
    const fields = fieldsOf(section.lines);
    const state = IDEA_STATE[key(fields.estado)] || '';
    if (fields.estado && !state) note(file, section.line, 'warning', 'Estado deve ser nova, a explorar, aceite ou rejeitada.');
    return { title: section.title, state: state || 'new', text: proseOf(section.lines), line: section.line };
  });
}

function readQuestions(file, content, note) {
  const { sections } = sectionsOf(linesOf(content), 0, 2);
  return sections.map((section) => {
    const fields = fieldsOf(section.lines);
    const answer = clean(fields.resposta);
    const state = QUESTION_STATE[key(fields.estado)] || (answer ? 'answered' : 'open');
    if (fields.estado && !QUESTION_STATE[key(fields.estado)]) {
      note(file, section.line, 'warning', 'Estado deve ser aberta ou respondida.');
    }
    if (state === 'answered' && !answer) note(file, section.line, 'warning', 'Está respondida mas falta - Resposta: …');
    return {
      question: section.title,
      audience: QUESTION_AUDIENCE[key(fields.para)] || 'team',
      state,
      answer,
      notes: proseOf(section.lines),
      line: section.line,
    };
  });
}

function readPhase(file, content, note) {
  const number = Number(file.match(PATHS.phase)[1]);
  const fm = frontmatter(content);
  if (!fm.present || fm.broken) note(file, 1, 'error', 'Falta o bloco inicial --- com title, weeks e status ---.');

  const title = clean(fm.data.title) || humanize(baseName(file));
  if (!clean(fm.data.title)) note(file, 1, 'warning', 'Falta title: — usei o nome do ficheiro.');

  const weeks = Number(fm.data.weeks);
  const weeksValid = Number.isInteger(weeks) && weeks > 0;
  if (fm.data.weeks !== undefined && !weeksValid) note(file, 1, 'warning', 'weeks deve ser um número inteiro de semanas.');

  const status = PHASE_STATUS[key(fm.data.status)] || '';
  if (fm.data.status && !status) note(file, 1, 'warning', 'status deve ser planeada, em curso ou concluída.');

  const { sections } = sectionsOf(fm.body, fm.offset, 2);
  const map = byTitle(sections);
  const featureSection = map.get('features');
  const features = featureSection
    ? sectionsOf(featureSection.lines, featureSection.offset, 3).sections.map((feature) => ({
      title: feature.title,
      requirements: listOf(fieldsOf(feature.lines).requisitos),
      text: proseOf(feature.lines),
      line: feature.line,
    }))
    : [];

  return {
    number,
    file,
    title,
    weeks: weeksValid ? weeks : 0,
    status: status || 'planned',
    objective: proseOf(map.get('objetivo')?.lines),
    features,
    deliverables: bulletsOf(map.get('entregaveis')?.lines),
  };
}

const MERMAID_START = /^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|journey|gantt|pie|mindmap|timeline|C4Context|C4Container|C4Component|C4Dynamic|C4Deployment|quadrantChart|gitGraph)\b/;

/** An Archify diagram: its type, title and parts. Archify's own checks run when it draws. */
function readArchifyDiagram(file, content, note) {
  const read = archifyDiagram.parse(content);
  if (!read.diagram) note(file, 1, 'error', `${read.error} Um diagrama .json é o formato do Archify (veja GUIDE.md).`);
  else if (!read.type) note(file, 1, 'error', `diagram_type deve ser um de: ${archifyDiagram.TYPES.map((type) => type.id).join(', ')}.`);
  else if (!clean(read.diagram.meta?.title)) note(file, 1, 'warning', 'Sem título: escreva-o em meta.title, a dizer o tipo e o âmbito.');
  if (read.diagram && read.type) {
    // Measured: an architecture in automatic layout takes ~3 s at 12 parts, ~20 s at 24 (the
    // same with its positions fixed: ~0.3 s). Past what a person reads at once, it is two diagrams.
    const count = archifyDiagram.parts(read.diagram).length;
    const fixed = read.diagram.layout?.mode === 'grid' && (read.diagram.components || []).every((part) => Array.isArray(part.pos));
    if (count > BIG_DIAGRAM) {
      note(file, 1, 'warning', `${count} partes num diagrama: divida-o em camadas (uma parte abre noutro diagrama), até ${BIG_DIAGRAM} cada.`);
    } else if (read.type.id === 'architecture' && !fixed && count > SLOW_AUTO_LAYOUT) {
      note(file, 1, 'warning', `${count} partes com posições automáticas: o Archify demora segundos a arrumá-las de cada vez. Em Editar, «Fixar as posições».`);
    }
  }
  const title = clean(read.diagram?.meta?.title) || humanize(baseName(file).replace(/\.json$/, ''));
  return {
    file, title, format: 'archify',
    kind: read.type?.id || '', kindLabel: read.type?.label || '',
    parts: read.diagram && read.type ? archifyDiagram.parts(read.diagram).length : 0,
    source: String(content).trim(),
  };
}

function readDiagram(file, content, note) {
  if (file.endsWith('.json')) return readArchifyDiagram(file, content, note);
  const lines = linesOf(content);
  // `%% title:` wins; an older file may name itself on its first bare `%%` line.
  const titled = lines.find((line) => /^%%\s*title:/i.test(line.trim()));
  const bare = lines.find((line) => /^%%\s*/.test(line.trim()) && !/^%%\s*\w+:/.test(line.trim()));
  const titleMatch = (titled || bare)?.trim().match(/^%%\s*(?:title:\s*)?(.+)$/i);
  const firstStatement = lines.map((line) => line.trim()).find((line) => line && !line.startsWith('%%')) || '';
  if (!MERMAID_START.test(firstStatement)) note(file, 1, 'warning', 'Não parece Mermaid: a primeira linha deve ser flowchart, sequenceDiagram, erDiagram…');
  for (const finding of diagramKinds.check(content)) note(file, finding.line, finding.level, finding.message);
  const kind = diagramKinds.kindOf(content);
  return { file, title: clean(titleMatch?.[1]) || humanize(baseName(file)), format: 'mermaid', kind: kind?.id || '', kindLabel: kind?.label || '', source: String(content).trim() };
}

/* ------------------------------------------------------------------ versions.md */

const VERSIONS_PATH = `${ROOT}/versions.md`;
const VERSIONS_HEAD = `# Versões aprovadas

Cada linha é uma versão de um artefacto que uma pessoa aprovou. A plataforma escreve-as
quando se carrega em «Aprovar esta versão»: não as altere à mão. O que vem a seguir na
linha dos artefactos (GUIDE.md) parte das versões aprovadas.

| Artefacto | Versão | Conteúdo | Commit | Data | Por | Nota |
|---|---|---|---|---|---|---|
`;

/** One row per approval: { file, version, sha, commit, at, by, note }. */
function readVersions(file, content, note) {
  const out = [];
  for (const [index, line] of linesOf(content).entries()) {
    const text = line.trim();
    if (!text.startsWith('|') || /^\|\s*:?-{2,}/.test(text) || /^\|\s*Artefacto\s*\|/i.test(text)) continue;
    const [artefact = '', version = '', sha = '', commit = '', at = '', by = '', remark = ''] = text.replace(/^\||\|$/g, '').split('|').map(clean);
    const number = Number(String(version).replace(/^v/i, ''));
    if (!artefact || !number || !/^[0-9a-f]{8,64}$/i.test(sha)) {
      note(file, index + 1, 'warning', 'Linha de versão ilegível: | ficheiro | vN | conteúdo | commit | data | por | nota |.');
      continue;
    }
    out.push({ file: artefact.replace(/^`|`$/g, ''), version: number, sha: sha.toLowerCase(), commit: commit.replace(/^`|`$/g, ''), at, by, note: remark });
  }
  return out;
}

/** versions.md with one more row. Table cells never carry a `|` or a line break. */
function appendVersion(content, entry) {
  const cell = (value) => String(value ?? '').replace(/\s*[|\n\r]+\s*/g, ' ').trim();
  const base = String(content || '').trim() ? String(content).replace(/\s*$/, '\n') : VERSIONS_HEAD;
  return `${base}| ${cell(entry.file)} | v${entry.version} | ${cell(entry.sha)} | ${cell(entry.commit)} | ${cell(entry.at)} | ${cell(entry.by)} | ${cell(entry.note)} |\n`;
}

function readDatabase(file, content, note) {
  const { sections } = sectionsOf(linesOf(content), 0, 2);
  const entities = sections.map((section) => {
    const name = clean(section.title.replace(/^entidade:\s*/i, ''));
    const rows = section.lines.filter((line) => line.trim().startsWith('|'));
    const fields = rows
      .map((row) => row.trim().replace(/^\||\|$/g, '').split('|').map(clean))
      .filter((cells) => cells.length && !cells.every((cell) => /^:?-{2,}:?$/.test(cell)))
      .slice(1)
      .map(([field = '', type = '', notes = '']) => ({ name: field, type, notes }))
      .filter((field) => field.name);
    if (!fields.length) note(file, section.line, 'warning', `A entidade ${name} não tem a tabela | Campo | Tipo | Notas |.`);
    return {
      name,
      fields,
      notes: section.lines.filter((line) => !line.trim().startsWith('|')).join('\n').trim(),
      line: section.line,
    };
  });
  if (!entities.length) note(file, 1, 'warning', 'Sem entidades: cada uma é uma secção ## Entidade: Nome.');
  return { entities };
}

function readWorkflow(file, content, note) {
  const lines = linesOf(content);
  const titleLine = lines.find((line) => line.startsWith('# '));
  const steps = lines.map((line) => line.match(/^\s*\d+[.)]\s+(.*)$/)).filter(Boolean).map((match) => clean(match[1]));
  if (!steps.length) note(file, 1, 'warning', 'Sem passos: escreva-os como lista numerada 1. 2. 3.');
  return { file, title: clean(titleLine?.slice(2)) || humanize(baseName(file)), steps, text: String(content).trim() };
}

function readMockupScreen(file, content, note) {
  const title = clean(String(content).match(/<title>([\s\S]*?)<\/title>/i)?.[1]);
  if (/<script\b/i.test(content)) note(file, 1, 'warning', 'Os scripts não correm no mockup: fica só o ecrã estático.');
  if (/(src|href)\s*=\s*["']https?:/i.test(content)) {
    note(file, 1, 'warning', 'Nada é carregado da internet no mockup: use SVG inline ou data: URIs.');
  }
  const name = path.posix.basename(file);
  return { file: name, title: title || humanize(baseName(file)), entry: name === 'index.html' };
}

function readSpec(file, content, note) {
  const capability = file.match(PATHS.spec)[1];
  const spec = openspecFormat.parseSpec(content, { capability });
  // parseSpec defaults a typeless requirement to functional. The blocks say what was
  // actually written, so an untyped one is reported as such rather than assumed.
  const declaresType = String(content).split(/^### Requirement:/m).slice(1)
    .map((block) => /<!--\s*yourlab:[^>]*\btype=/.test(block));

  return {
    capability: spec.capability || capability,
    title: spec.title || humanize(capability),
    requirements: spec.requirements.map((requirement, index) => {
      const declared = declaresType[index] === true;
      const type = declared && REQUIREMENT_TYPES.includes(key(requirement.type)) ? key(requirement.type) : 'undefined';
      if (!declared) {
        note(file, 0, 'warning', `«${clean(requirement.title)}» não diz o tipo. Acrescente <!-- yourlab: type=functional --> (ou stakeholder, non_functional, test_case, out_of_scope).`);
      }
      return {
        id: clean(requirement.id),
        title: clean(requirement.title) || clean(requirement.shall).slice(0, 120),
        type,
        module: clean(requirement.module),
        priority: clean(requirement.priority),
        shall: clean(requirement.shall),
        rationale: clean(requirement.rationale),
        scenarios: (requirement.scenarios || []).map((scenario) => ({
          title: clean(scenario.title),
          when: clean(scenario.when),
          then: clean(scenario.then),
        })),
      };
    }),
  };
}

/* ------------------------------------------------------------------ the whole folder */

function kindOf(filePath) {
  if (filePath === GUIDE_PATH) return 'guide';
  for (const [kind, pattern] of Object.entries(PATHS)) if (pattern.test(filePath)) return kind;
  return '';
}

/** The files the platform owns (the guide, the approvals); a person edits everything else. */
function isWritablePath(filePath) {
  const kind = kindOf(filePath);
  return Boolean(kind) && kind !== 'guide' && kind !== 'versions';
}

/** Whether a path is one the platform reads — used to decide what to fetch at all. */
function isReadablePath(filePath) {
  return Boolean(kindOf(filePath)) || filePath.startsWith(`${ROOT}/`);
}

function digest(content) {
  return crypto.createHash('sha256').update(String(content)).digest('hex').slice(0, 12);
}

/**
 * Reads a set of files into the project's snapshot.
 *
 * @param files  [{ path, content }] — any order; only yourlab/ and openspec/specs/ matter
 */
function readWorkspace(files = []) {
  const unique = new Map();
  for (const file of files) if (file && file.path) unique.set(String(file.path), String(file.content ?? ''));
  const ordered = [...unique.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  const findings = [];
  const note = (file, line, level, message) => findings.push({ file, line, level, message });

  const snapshot = {
    version: SNAPSHOT_VERSION,
    initialized: false,
    project: null,
    ideas: [],
    questions: [],
    phases: [],
    diagrams: [],
    database: null,
    workflows: [],
    mockup: { entry: '', screens: [] },
    requirements: [],
    files: [],
    approvals: [],
    findings,
    contentHash: '',
  };

  for (const [filePath, content] of ordered) {
    const kind = kindOf(filePath);
    if (!kind && !filePath.startsWith(`${ROOT}/`)) continue;
    const bytes = Buffer.byteLength(content, 'utf8');
    snapshot.files.push({ path: filePath, bytes, sha: digest(content) });

    if (!kind) {
      note(filePath, 0, 'warning', 'Ficheiro ignorado: não é um dos ficheiros do GUIDE.md (nome em minúsculas, palavras com -).');
      continue;
    }
    if (kind === 'guide') {
      // The rules move on; a repository keeps whatever version it was given until refreshed.
      if (digest(content) !== digest(guide())) note(filePath, 1, 'warning', 'GUIDE.md é de uma versão anterior das regras. Documentação → Actualizar o guia (ou yourlab.js init).');
      continue;
    }
    if (bytes > MAX_TEXT_BYTES) {
      note(filePath, 0, 'warning', `Ficheiro ignorado: tem mais de ${Math.round(MAX_TEXT_BYTES / 1024)} KB.`);
      continue;
    }

    if (kind === 'project') snapshot.project = readProject(filePath, content, note);
    else if (kind === 'ideas') snapshot.ideas = readIdeas(filePath, content, note);
    else if (kind === 'questions') snapshot.questions = readQuestions(filePath, content, note);
    else if (kind === 'database') snapshot.database = readDatabase(filePath, content, note);
    else if (kind === 'phase') snapshot.phases.push(readPhase(filePath, content, note));
    else if (kind === 'diagram') snapshot.diagrams.push(readDiagram(filePath, content, note));
    else if (kind === 'workflow') snapshot.workflows.push(readWorkflow(filePath, content, note));
    else if (kind === 'mockup') snapshot.mockup.screens.push(readMockupScreen(filePath, content, note));
    else if (kind === 'spec') snapshot.requirements.push(readSpec(filePath, content, note));
    else if (kind === 'versions') snapshot.approvals = readVersions(filePath, content, note);
  }

  const hasFolder = snapshot.files.some((file) => file.path.startsWith(`${ROOT}/`));
  snapshot.initialized = Boolean(snapshot.project);
  if (!hasFolder) {
    note(ROOT, 0, 'info', 'Este repositório ainda não tem a pasta yourlab/. Crie-a a partir da plataforma ou siga o GUIDE.md.');
  } else if (!snapshot.project) {
    note(`${ROOT}/project.md`, 0, 'error', 'Falta yourlab/project.md — é o ficheiro que diz o que a app é.');
  }

  // Order that does not depend on how the files arrived.
  snapshot.phases.sort((a, b) => a.number - b.number || (a.file < b.file ? -1 : 1));
  const seen = new Map();
  for (const phase of snapshot.phases) {
    if (seen.has(phase.number)) note(phase.file, 0, 'warning', `Dois ficheiros com o número ${String(phase.number).padStart(2, '0')}: ${seen.get(phase.number)} e este.`);
    else seen.set(phase.number, phase.file);
  }
  snapshot.mockup.screens.sort((a, b) => (b.entry - a.entry) || (a.file < b.file ? -1 : 1));
  snapshot.mockup.entry = snapshot.mockup.screens.find((screen) => screen.entry)?.file || '';
  if (snapshot.mockup.screens.length && !snapshot.mockup.entry) {
    note(`${ROOT}/mockup`, 0, 'warning', 'O mockup não tem index.html — é o primeiro ecrã que a plataforma abre.');
  }

  // A feature pointing at a capability that does not exist is a broken link.
  const capabilities = new Set(snapshot.requirements.map((spec) => spec.capability));
  for (const phase of snapshot.phases) {
    for (const feature of phase.features) {
      for (const capability of feature.requirements) {
        if (!capabilities.has(capability)) {
          note(phase.file, feature.line, 'warning', `Requisitos: ${capability} não existe em openspec/specs/.`);
        }
      }
    }
  }

  const levelOrder = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0)
    || a.line - b.line
    || levelOrder[a.level] - levelOrder[b.level]
    || (a.message < b.message ? -1 : 1));

  snapshot.contentHash = digest(snapshot.files.map((file) => `${file.path}:${file.sha}`).join('\n'));
  return snapshot;
}

/* ------------------------------------------------------------------ an edit becomes a task */

// What an edit to each kind of file asks of the code. The artefact side comes from the
// snapshot's own links; this is the rest.
const CODE_AREA = {
  mockup: 'Interface: os ecrãs e a navegação entre eles.',
  diagram: 'Estrutura dos módulos e as ligações entre eles.',
  database: 'Modelo de dados e as migrações.',
  workflow: 'O fluxo descrito neste workflow.',
};

/**
 * What else an edit puts in doubt, read from the links the files already declare: a
 * requirement file is used by the fases whose features name its capability; a fase uses
 * the capabilities its features name. Nothing is guessed.
 */
function impactOfEdit(filePath, snapshot) {
  const kind = kindOf(filePath);
  const phases = snapshot?.phases || [];
  if (kind === 'spec') {
    const capability = filePath.match(PATHS.spec)[1];
    return {
      artefacts: phases.filter((phase) => phase.features.some((feature) => feature.requirements.includes(capability))).map((phase) => phase.file),
      code: [`Código e testes da capacidade ${capability}.`],
    };
  }
  if (kind === 'phase') {
    const phase = phases.find((entry) => entry.file === filePath);
    const capabilities = [...new Set((phase?.features || []).flatMap((feature) => feature.requirements))].sort();
    return {
      artefacts: capabilities.map((capability) => `openspec/specs/${capability}/spec.md`),
      code: capabilities.length ? ['Código das features desta fase.'] : [],
    };
  }
  return { artefacts: [], code: CODE_AREA[kind] ? [CODE_AREA[kind]] : [] };
}

/**
 * The task a saved edit leaves behind: the diff, and what it puts in doubt. Null when
 * the text did not actually change, so saving twice never makes two tasks.
 */
function taskFromEdit({ filePath, before, after, snapshot }) {
  const diff = promptDiff(String(before ?? ''), String(after ?? ''));
  if (!diff) return null;
  const impact = impactOfEdit(filePath, snapshot);
  const lines = [`Alteração guardada em \`${filePath}\`. O que fazer: pôr os artefactos e o código abaixo de acordo com ela (Resolver com IA ou Enviar ao Claude).`, '', '```diff', diff, '```'];
  if (impact.artefacts.length) lines.push('', 'Artefactos a rever:', ...impact.artefacts.map((entry) => `- \`${entry}\``));
  if (impact.code.length) lines.push('', 'No código:', ...impact.code.map((entry) => `- ${entry}`));
  if (!impact.artefacts.length && !impact.code.length) lines.push('', 'Rever se isto muda fases ou requisitos.');
  return {
    title: `Aplicar: ${path.posix.basename(filePath)}`,
    descriptionMarkdown: lines.join('\n'),
    impact,
    diff,
  };
}

/* ------------------------------------------------------------------ writing the starting folder */

let guideText = '';
function guide() {
  if (!guideText) guideText = fs.readFileSync(path.join(__dirname, 'workspace-guide.md'), 'utf8');
  return guideText;
}

/**
 * The two files every local AI tool reads first, pointing it at the constitution.
 * Written only when absent: an AGENTS.md or CLAUDE.md someone wrote is never replaced.
 */
const POINTERS = {
  'AGENTS.md': [
    '# Agents',
    '',
    'This repository documents itself in `yourlab/` (requirements in `openspec/specs/`).',
    'Before changing code, read `yourlab/GUIDE.md`. After changing code, update the',
    'artefacts linked to what you changed, in the same commit — the GUIDE says how',
    '(«The constitution»). When the YourLab command is available, run',
    '`node <platform>/bin/yourlab.js check .` before committing.',
    '',
  ].join('\n'),
  // Claude Code reads CLAUDE.md; this one imports the same instructions.
  'CLAUDE.md': '@AGENTS.md\n',
};
const POINTER_LINE = 'yourlab/GUIDE.md';

function frontmatterBlock(entries) {
  return ['---', ...entries.filter(([, value]) => value !== '' && value !== undefined).map(([k, v]) => `${k}: ${v}`), '---'].join('\n');
}

function bulletLines(items) {
  return items.map((item) => `- ${clean(item)}`).join('\n');
}

function serializeProject(project = {}) {
  const parts = [
    frontmatterBlock([
      ['name', clean(project.name)],
      ['client', clean(project.clientName || project.client)],
      ['type', TYPES[key(project.type)] || 'ideia'],
      ['stage', STAGES.includes(key(project.stage)) ? key(project.stage) : 'idea'],
    ]),
    '',
    '## Propósito',
    clean(project.purpose || project.description) || 'Porque esta app existe e para quem — um parágrafo.',
  ];
  if (clean(project.context)) parts.push('', '## Contexto', clean(project.context));
  const risks = (project.risks || []).map((risk) => (typeof risk === 'string' ? risk : risk?.description || risk?.title)).filter(Boolean);
  if (risks.length) parts.push('', '## Riscos', bulletLines(risks));
  const assumptions = (project.assumptions || []).map((entry) => (typeof entry === 'string' ? entry : entry?.description || entry?.title)).filter(Boolean);
  if (assumptions.length) parts.push('', '## Assunções', bulletLines(assumptions));
  return `${parts.join('\n')}\n`;
}

function serializePhase(phase = {}) {
  const parts = [
    frontmatterBlock([
      ['title', clean(phase.title || phase.name).replace(/^\s*fase\s*\d+\s*[-–·:]\s*/i, '')],
      ['weeks', Number(phase.weeks || phase.durationWeeks) > 0 ? Math.round(Number(phase.weeks || phase.durationWeeks)) : ''],
      ['status', PHASE_STATUS_WORD[phase.status] || 'planeada'],
    ]),
    '',
    '## Objetivo',
    clean(phase.objective) || 'O que fica verdade para o cliente quando esta fase é entregue.',
  ];
  const features = phase.features || [];
  if (features.length) {
    parts.push('', '## Features');
    for (const feature of features) {
      parts.push('', `### ${clean(feature.title)}`);
      if ((feature.requirements || []).length) parts.push(`- Requisitos: ${feature.requirements.join(', ')}`);
      if (clean(feature.text)) parts.push(clean(feature.text));
    }
  }
  const deliverables = (phase.deliverables || []).map(clean).filter(Boolean);
  if (deliverables.length) parts.push('', '## Entregáveis', bulletLines(deliverables));
  return `${parts.join('\n')}\n`;
}

function serializeQuestions(questions = []) {
  const blocks = questions.map((entry) => {
    const answered = Boolean(clean(entry.answer));
    const lines = [
      `## ${clean(entry.question || entry.title)}`,
      `- Para: ${entry.audience === 'client' || key(entry.targetRole) === 'client' ? 'cliente' : 'equipa'}`,
      `- Estado: ${answered ? 'respondida' : 'aberta'}`,
    ];
    if (answered) lines.push(`- Resposta: ${clean(entry.answer).replace(/\s*\n\s*/g, ' ')}`);
    // Prose under a question is part of it; an edit that rewrites the file keeps it.
    if (clean(entry.notes)) lines.push(clean(entry.notes));
    return lines.join('\n');
  });
  return blocks.length ? `${blocks.join('\n\n')}\n` : '';
}

/* ------------------------------------------------------------------ one file, for the viewer */

/**
 * One file as the viewer draws it: the same reader as a sync, applied to the text being
 * looked at (saved, a draft, or an AI proposal), so what is previewed is what will be read.
 */
function pieceOf(filePath, content, { capabilities = [] } = {}) {
  const kind = kindOf(filePath);
  if (!kind || kind === 'guide') return { kind: '', piece: null, findings: [] };
  const snap = readWorkspace([{ path: filePath, content }]);
  // Read alone, a fase cannot see the other files: links to capabilities that do exist
  // in the project are not broken.
  const known = new Set(capabilities);
  const findings = snap.findings.filter((finding) => finding.file === filePath && finding.level !== 'info'
    && !known.has(finding.message.match(/^Requisitos: (\S+) não existe/)?.[1]));
  const piece = {
    project: snap.project,
    ideas: snap.ideas,
    questions: snap.questions,
    database: snap.database,
    phase: snap.phases[0],
    diagram: snap.diagrams[0],
    workflow: snap.workflows[0],
    spec: snap.requirements[0] ? { ...snap.requirements[0], file: filePath } : null,
    mockup: { file: path.posix.basename(filePath), html: String(content) },
  }[kind] || null;
  return { kind, piece, findings, generated: String(content).includes(GENERATED_MARK) };
}

/**
 * A new file, or a new section for a file that holds many, written the way GUIDE.md says.
 * `append` means the content goes at the end of the existing file instead of a new one.
 */
// The Mermaid kinds (lib/diagram-kinds.js) map onto Archify's types; C4's levels are all
// an Archify architecture, told apart by the title.
const ARCHIFY_TYPE_OF_KIND = {
  contexto: 'architecture', contentores: 'architecture', componentes: 'architecture', implantacao: 'architecture',
  sequencia: 'sequence', fluxo: 'workflow', jornada: 'workflow', dados: 'dataflow', estados: 'lifecycle',
  classes: 'class', arvore: 'tree', cronologia: 'timeline',
};
function archifyTypeFor(kind) {
  return archifyDiagram.TYPE[kind] ? kind : ARCHIFY_TYPE_OF_KIND[kind] || 'architecture';
}

function templateFor(kind, name, existingPaths = [], diagramKind = '') {
  const title = clean(name);
  if (!title) throw new Error('Dê um nome.');
  const slug = openspecFormat.slugify(title).slice(0, 40).replace(/-+$/, '');
  if (!slug) throw new Error('O nome precisa de letras ou números.');
  const existing = new Set(existingPaths);
  const fresh = (filePath, content) => {
    if (existing.has(filePath)) throw new Error(`${filePath} já existe.`);
    return { path: filePath, content, append: false };
  };
  if (kind === 'phase') {
    const numbers = existingPaths.map((p) => p.match(PATHS.phase)).filter(Boolean).map((m) => Number(m[1]));
    const next = String((numbers.length ? Math.max(...numbers) : 0) + 1).padStart(2, '0');
    return fresh(`${ROOT}/phases/${next}-${slug}.md`, serializePhase({
      title,
      features: [{ title: 'Nome da feature', text: 'O que faz, em duas ou três linhas.' }],
      deliverables: ['O que o cliente recebe'],
    }));
  }
  // A new diagram is Archify's. The older Mermaid kinds still name the question it answers.
  if (kind === 'diagram') return fresh(`${ROOT}/diagrams/${slug}.json`, archifyDiagram.template(archifyTypeFor(diagramKind), title));
  if (kind === 'workflow') return fresh(`${ROOT}/workflows/${slug}.md`, `# ${title}
1. Primeiro passo.
2. Segundo passo.
`);
  if (kind === 'mockup') {
    return fresh(`${ROOT}/mockup/${slug}.html`, `<!doctype html>
<html lang="pt">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
  body { font-family: -apple-system, sans-serif; margin: 0; padding: 24px; }
</style>
</head>
<body>
<h1>${title}</h1>
</body>
</html>
`);
  }
  if (kind === 'spec') {
    return fresh(`${SPEC_PREFIX}${slug}/spec.md`, openspecFormat.serializeSpec({
      capability: slug,
      title,
      purpose: 'O que esta parte da aplicação faz, numa frase.',
      requirements: [{ title: 'Primeiro requisito', type: 'undefined', shall: 'O sistema SHALL …' }],
    }));
  }
  if (kind === 'ideas') return { path: `${ROOT}/ideas.md`, content: `## ${title}
- Estado: nova
Porque pode importar, em poucas linhas.
`, append: true };
  if (kind === 'questions') return { path: `${ROOT}/questions.md`, content: `## ${title}
- Para: cliente
- Estado: aberta
`, append: true };
  if (kind === 'database') {
    return { path: `${ROOT}/database.md`, content: `## Entidade: ${title}
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | |
`, append: true };
  }
  throw new Error('Este tipo de artefacto não se cria assim.');
}

// Marks what was read off the code rather than decided by a person.
const GENERATED_MARK = 'gerado do código, por rever';

function firstParagraph(text) {
  return String(text || '').split(/\n\s*\n/).map((part) => part.replace(/^#+\s.*$/gm, '').trim()).find(Boolean) || '';
}

/** What the survey found, as the Contexto of project.md. Facts only. */
function surveyContext(survey) {
  const lines = [];
  if (survey.languages?.length) lines.push(`Linguagens: ${survey.languages.slice(0, 6).map((entry) => `${entry.language} (${entry.files})`).join(', ')}.`);
  if (survey.packageJson?.dependencies?.length) lines.push(`Pacotes: ${survey.packageJson.dependencies.slice(0, 15).join(', ')}.`);
  if (survey.modules?.length) lines.push(`Estrutura: ${survey.modules.slice(0, 12).map((entry) => `${entry.name} (${entry.files})`).join(', ')}.`);
  if (survey.routes?.length) lines.push(`Rotas: ${survey.routes.slice(0, 20).join(', ')}${survey.routes.length > 20 ? `, e mais ${survey.routes.length - 20}` : ''}.`);
  if (survey.schema?.length) lines.push(`Esquema de dados em: ${survey.schema.slice(0, 6).join(', ')}.`);
  return lines.join('\n');
}

/**
 * The files that start a project's folder, from what the platform already holds.
 * With a survey of existing code, the gaps are filled from the code instead: the
 * purpose from the manifest or README, the context from what is actually there, and a
 * diagram of the modules. Everything taken from the code is marked for review. Only
 * files the repository does not have yet are returned — except GUIDE.md, which the
 * platform owns and always refreshes.
 */
function skeletonFiles(project = {}, { existing = new Set(), survey = null, requirements = [] } = {}) {
  const files = [{ path: GUIDE_PATH, content: guide() }];
  const add = (filePath, content) => {
    if (content && !existing.has(filePath)) files.push({ path: filePath, content });
  };
  for (const [filePath, content] of Object.entries(POINTERS)) add(filePath, content);

  // Requirements the platform already holds move into the repository with the folder,
  // so from here on the files are the whole record. Never over a spec someone wrote.
  if (Array.isArray(requirements) && requirements.length && ![...existing].some((filePath) => filePath.startsWith(SPEC_PREFIX))) {
    for (const spec of require('./openspec-sync').buildSpecsFromRequirements(requirements)) {
      add(openspecFormat.specPath(spec.capability), openspecFormat.serializeSpec(spec));
    }
  }

  if (survey) {
    const projectMd = serializeProject({
      ...project,
      type: project.type || 'resgate',
      stage: project.stage || 'implementation',
      purpose: clean(project.description) || clean(survey.packageJson?.description) || firstParagraph(survey.readme),
      context: [clean(project.context), surveyContext(survey)].filter(Boolean).join('\n\n'),
    });
    add(`${ROOT}/project.md`, projectMd.replace('---\n\n## Propósito', `---\n\n<!-- ${GENERATED_MARK} -->\n\n## Propósito`));
    // Each part already points at its folder (Archify's `sources`): the bridge from day one.
    if (survey.modules?.length) {
      const nesting = survey.modules
        .map((entry) => ({ from: entry.name.slice(0, entry.name.lastIndexOf('/')), to: entry.name, label: 'contém' }))
        .filter((edge) => edge.from);
      add(`${ROOT}/diagrams/modulos.json`, archifyDiagram.fromModules(survey.modules, 'Módulos do código', nesting, GENERATED_MARK));
    }
  } else {
    add(`${ROOT}/project.md`, serializeProject(project));
  }

  const questions = (project.clarificationQuestions || []).map((question) => ({
    question: question.question || question.title,
    answer: question.answer || question.resolution || '',
    targetRole: question.targetRole,
  })).filter((question) => clean(question.question));
  add(`${ROOT}/questions.md`, serializeQuestions(questions));

  (project.phases || []).forEach((phase, index) => {
    const title = clean(phase.name).replace(/^\s*fase\s*\d+\s*[-–·:]\s*/i, '') || `Fase ${index + 1}`;
    const slug = openspecFormat.slugify(title).slice(0, 40).replace(/-+$/, '') || 'fase';
    add(`${ROOT}/phases/${String(index + 1).padStart(2, '0')}-${slug}.md`, serializePhase({
      title,
      weeks: phase.durationWeeks,
      objective: phase.objective || phase.description,
      deliverables: phase.deliverables || [],
    }));
  });

  // Diagrams drawn on the platform before yourlab/ existed move in with the folder, like
  // the phases above. Mermaid only (these files are Mermaid); approved mockups go to mockup/.
  const taken = new Set(files.map((file) => file.path));
  for (const diagram of project.diagramArtifacts || []) {
    const source = clean(diagram.sourceText);
    if (diagram.notation !== 'mermaid' || !source || diagram.kind === 'mockup') continue;
    const title = clean(diagram.title) || 'Diagrama';
    const slug = openspecFormat.slugify(title).slice(0, 40).replace(/-+$/, '') || 'diagrama';
    let filePath = `${ROOT}/diagrams/${slug}.mmd`;
    for (let n = 2; taken.has(filePath); n += 1) filePath = `${ROOT}/diagrams/${slug}-${n}.mmd`;
    taken.add(filePath);
    add(filePath, `%% title: ${title}\n${source}\n`);
  }

  return files.sort((a, b) => (a.path < b.path ? -1 : 1));
}

module.exports = {
  VERSIONS_PATH,
  readVersions,
  appendVersion,
  ROOT,
  SPEC_PREFIX,
  GUIDE_PATH,
  PATHS,
  STAGES,
  REQUIREMENT_TYPES,
  guide,
  isReadablePath,
  isWritablePath,
  kindOf,
  fileSha: digest,
  readWorkspace,
  impactOfEdit,
  taskFromEdit,
  skeletonFiles,
  pieceOf,
  templateFor,
  POINTERS,
  POINTER_LINE,
  firstParagraph,
  GENERATED_MARK,
  serializeProject,
  serializePhase,
  serializeQuestions,
};
