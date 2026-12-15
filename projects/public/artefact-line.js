/**
 * The line the artefacts are built along, and where each stands.
 *
 * Engineers set the objectives and the architecture; the AI builds from what they approved.
 * So the artefacts have an order — each step is written, revised, and approved before the
 * next one leans on it:
 *
 *   Objetivos → Requisitos → Arquitectura → Decisões → Dados → Workflows → Fases → Mockup → Código
 *
 * An ADR (yourlab/decisions/) is not approved through versions.md: its own status says it —
 * proposta is a draft waiting for a ruling; aceite, rejeitada and substituída are decided.
 *
 * A file's state, from the snapshot and yourlab/versions.md (no git, no clock):
 *   missing     the step has no file yet
 *   incomplete  a section the step needs is missing (`missing` names it): it cannot be
 *               approved until it is there; an approved file keeps its version
 *   draft       written, never approved
 *   approved  the current text is an approved version (vN)
 *   changed   edited since its last approval: the change waits for a new approval
 *   review    approved, but an earlier step was approved again or changed afterwards:
 *             what this one says may no longer hold
 *
 * Pure: snapshot in, line out — the same in the browser (window.ArtefactLine), the server,
 * the MCP and the tests.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.ArtefactLine = build();
}(typeof self !== 'undefined' ? self : this, () => {

  const STEPS = [
    { key: 'objetivos', label: 'Objetivos', question: 'Para quê, para quem, e o que conta como sucesso.', match: (file) => file === 'yourlab/project.md' },
    { key: 'requisitos', label: 'Requisitos', question: 'O que o sistema tem de fazer, verificável.', match: (file) => /^openspec\/specs\/[^/]+\/spec\.md$/.test(file) },
    { key: 'arquitectura', label: 'Arquitectura', question: 'As peças, onde correm e como falam.', match: (file, snap) => isDiagram(file) && sectionOf(diagramType(file, snap)) === 'arquitectura' },
    { key: 'decisoes', label: 'Decisões', question: 'O que se decidiu sobre a arquitectura, e porquê.', match: (file) => isAdr(file) },
    { key: 'dados', label: 'Dados', question: 'O que se guarda, como se relaciona e por onde passa.', match: (file, snap) => file === 'yourlab/database.md' || (isDiagram(file) && sectionOf(diagramType(file, snap)) === 'dados') },
    { key: 'workflows', label: 'Workflows', question: 'Os processos e o uso, passo a passo.', match: (file, snap) => /^yourlab\/workflows\//.test(file) || (isDiagram(file) && sectionOf(diagramType(file, snap)) === 'workflows') },
    { key: 'fases', label: 'Fases', question: 'Por que ordem se entrega.', match: (file) => /^yourlab\/phases\//.test(file) },
    { key: 'mockup', label: 'Mockup', question: 'Como fica para quem usa.', match: (file) => /^yourlab\/mockup\//.test(file) },
  ];

  // A step shows its most urgent file: what is in doubt, then what waits for approval, then drafts.
  const STATE_RANK = { review: 0, changed: 1, incomplete: 2, draft: 3, approved: 4 };

  // What a file must say before it can be approved (fosa ch5: the characteristics come first).
  const REQUIRED = {
    'yourlab/project.md': (snap) => [
      !snap?.project?.success?.length && 'Sucesso',
      !snap?.project?.characteristics?.length && 'Características',
    ].filter(Boolean),
  };

  /** The sections `file` still lacks, by name ([] when none). */
  function gapsOf(snap, file) {
    return REQUIRED[file] ? REQUIRED[file](snap) : [];
  }

  function isAdr(file) { return /^yourlab\/decisions\/\d{4}-[a-z0-9-]+\.md$/.test(file); }
  const ADR_WORD = { proposed: 'proposta', accepted: 'aceite', rejected: 'rejeitada', superseded: 'substituída' };

  function isDiagram(file) { return /^yourlab\/diagrams\/[^/]+\.(mmd|json)$/.test(file); }
  function diagramType(file, snap) {
    const diagram = (snap?.diagrams || []).find((entry) => entry.file === file);
    return diagram?.kind === 'entidades' ? 'erd' : diagram?.kind || '';
  }

  /**
   * Where a diagram belongs, by the question it answers: the data (tables, where data goes),
   * the workflows (processes, how people use it, states), or the architecture (everything
   * else). One drawing, one editor and the same links to code and requirements for all three.
   */
  const SECTION = { erd: 'dados', dataflow: 'dados', entidades: 'dados', dados: 'dados', workflow: 'workflows', lifecycle: 'workflows', fluxo: 'workflows', jornada: 'workflows', estados: 'workflows' };
  function sectionOf(type) { return SECTION[type] || 'arquitectura'; }

  function stepOf(file, snap) {
    return STEPS.findIndex((step) => step.match(file, snap));
  }

  /** Every approval of `file`, oldest first. */
  function approvalsOf(snap, file) {
    return (snap?.approvals || []).filter((entry) => entry.file === file).sort((a, b) => a.version - b.version);
  }

  /** The state of one artefact file, and why. */
  function fileState(snap, file, line = null) {
    const current = (snap?.files || []).find((entry) => entry.path === file);
    if (!current) return { file, state: 'missing', version: 0, why: '' };
    const adr = isAdr(file) ? (snap?.decisions || []).find((entry) => entry.file === file) : null;
    if (adr) {
      return adr.status === 'proposed'
        ? { file, state: 'draft', version: 0, label: ADR_WORD.proposed, why: 'Proposta: espera que uma pessoa a aceite ou rejeite.' }
        : { file, state: 'approved', version: 0, label: ADR_WORD[adr.status] || adr.status, by: adr.approvedBy, approvedAt: adr.decided, why: '' };
    }
    const approvals = approvalsOf(snap, file);
    const last = approvals[approvals.length - 1];
    const missing = gapsOf(snap, file);
    const gap = missing.length ? `Falta${missing.length > 1 ? 'm as secções' : ' a secção'} ${missing.join(' e ')}: sem ${missing.length > 1 ? 'elas' : 'ela'} não se aprova.` : '';
    if (!last) return missing.length ? { file, state: 'incomplete', version: 0, missing, why: gap } : { file, state: 'draft', version: 0, why: 'Ainda não aprovado.' };
    const matching = [...approvals].reverse().find((entry) => current.sha.startsWith(entry.sha) || entry.sha.startsWith(current.sha));
    if (!matching || matching !== last) {
      return { file, state: 'changed', version: last.version, approvedAt: last.at, missing, why: missing.length ? `Alterado depois da v${last.version}. ${gap}` : `Alterado depois da v${last.version}: a alteração espera aprovação.` };
    }
    // Approved: does an earlier step say something newer than what this one was approved against?
    const index = stepOf(file, snap);
    const upstream = (line || []).slice(0, Math.max(0, index)).flatMap((step) => step.files);
    const moved = upstream.find((entry) => entry.state === 'changed' || (entry.approvedAt && last.at && entry.approvedAt > last.at));
    if (moved) {
      return {
        file, state: 'review', version: last.version, approvedAt: last.at, missing,
        why: moved.state === 'changed'
          ? `${moved.file} mudou depois da sua aprovação: veja se esta versão ainda está certa.`
          : `${moved.file} foi aprovado de novo (v${moved.version}) depois desta: veja se ainda está certa.`,
      };
    }
    if (missing.length) return { file, state: 'incomplete', version: last.version, approvedAt: last.at, by: last.by, missing, why: gap };
    return { file, state: 'approved', version: last.version, approvedAt: last.at, by: last.by, why: '' };
  }

  /**
   * The line: each step with its files and the state of the step (its weakest file), and
   * the next step to work on — the first one not approved.
   */
  function buildLine(snap) {
    const files = (snap?.files || []).map((entry) => entry.path);
    const line = [];
    for (const step of STEPS) {
      const own = files.filter((file) => step.match(file, snap)).sort();
      const states = own.map((file) => fileState(snap, file, line));
      const state = !states.length ? 'missing' : states.reduce((top, entry) => (STATE_RANK[entry.state] < STATE_RANK[top] ? entry.state : top), 'approved');
      line.push({ key: step.key, label: step.label, question: step.question, state, files: states });
    }
    const next = line.find((step) => step.state !== 'approved') || null;
    return { steps: line, next: next ? next.key : '' };
  }

  /** What the AI must hold fixed: every approved artefact, as `path vN`. */
  function approvedArtefacts(snap) {
    return buildLine(snap).steps.flatMap((step) => step.files)
      // An approved text stays fixed while a newer rule asks it for more (incomplete with a version).
      .filter((entry) => !isAdr(entry.file))
      .filter((entry) => entry.state === 'approved' || entry.state === 'review' || (entry.state === 'incomplete' && entry.version))
      .map((entry) => `${entry.file} v${entry.version}`);
  }

  /**
   * The decisions due before code (plan §2; fosa ch19 p.302: decide at the last responsible
   * moment, and code is that moment for these). Each item says whether it holds and what to
   * open to make it hold. `required: false` is advice: integrations only when there are any.
   */
  function readiness(snap) {
    const line = buildLine(snap);
    const files = line.steps.flatMap((step) => step.files);
    const fixed = (entry) => entry && (entry.state === 'approved' || entry.state === 'review');
    const stepFixed = (key) => {
      const step = line.steps.find((entry) => entry.key === key);
      return Boolean(step?.files.length) && step.files.every(fixed);
    };
    const project = snap?.project || null;
    const projectFixed = fixed(files.find((entry) => entry.file === 'yourlab/project.md'));
    const accepted = (snap?.decisions || []).filter((adr) => adr.status === 'accepted');
    const adrOn = (topic, kinds = []) => accepted.some((adr) => adr.topic === topic || (!adr.topic && kinds.includes(adr.kind)));
    const diagrams = (snap?.diagrams || []).filter((diagram) => fixed(files.find((entry) => entry.file === diagram.file)));
    const isContext = (diagram) => /context/i.test(`${diagram.title} ${diagram.file}`);
    const phaseFixed = files.some((entry) => /^yourlab\/phases\//.test(entry.file) && fixed(entry));
    const items = [
      { id: 'B1', label: 'Propósito e sucesso', ok: Boolean(project?.purpose && project.success?.length) && projectFixed, open: 'yourlab/project.md', how: 'Escreva ## Sucesso e aprove os Objetivos.' },
      { id: 'B2', label: 'As 3 características', ok: Boolean(project?.characteristics?.length) && projectFixed, open: 'yourlab/project.md', how: 'Escreva ## Características e aprove os Objetivos.' },
      { id: 'B3', label: 'Restrições (contexto)', ok: Boolean(project?.context) && projectFixed, open: 'yourlab/project.md', how: 'Escreva ## Contexto: orçamento, prazo, quem fica com o quê.' },
      { id: 'B4', label: 'Diagrama de contexto', ok: diagrams.some(isContext), open: '@group:diagram', how: 'Um diagrama com «Contexto» no título (pessoas, o sistema, sistemas externos), aprovado.' },
      { id: 'B5', label: 'Estilo e contentores', ok: adrOn('estilo', ['structure']) && diagrams.some((diagram) => !isContext(diagram) && !['entidades', 'erd'].includes(diagram.kind)), open: '@group:decision', how: 'Um ADR aceite de estrutura (topic: estilo) e um diagrama de contentores aprovado.' },
      { id: 'B6', label: 'Comprar ou construir', ok: adrOn('comprar', ['construction']), open: '@group:decision', how: 'Um ADR aceite «porque não uma ferramenta que já existe?» (topic: comprar).' },
      { id: 'B7', label: 'Dados', ok: stepFixed('dados'), open: 'yourlab/database.md', how: 'As entidades (database.md ou um diagrama de dados), aprovadas.' },
      { id: 'B8', label: 'Fronteiras dos módulos', ok: accepted.some((adr) => adr.topic === 'fronteiras' || adr.checks.some((check) => /^boundary\s/i.test(check))), open: '@group:decision', how: 'Um ADR aceite com «- Verificação: boundary A !-> B» (topic: fronteiras).' },
      { id: 'B9', label: 'Integrações', ok: adrOn('integracoes', ['interfaces']), open: '@group:decision', how: 'Se há sistemas externos: um ADR por sistema (topic: integracoes).', required: false },
      { id: 'B10', label: 'Segurança', ok: adrOn('seguranca'), open: '@group:decision', how: 'Um ADR aceite: quem entra, quem vê o quê, onde vivem os segredos, dados pessoais (topic: seguranca).' },
      { id: 'B11', label: 'Entrega', ok: adrOn('entrega'), open: '@group:decision', how: 'Um ADR aceite: onde corre, deploy e volta atrás num comando, backups (topic: entrega).' },
      { id: 'B12', label: 'Requisitos e fase 1', ok: stepFixed('requisitos') && phaseFixed, open: '@group:spec', how: 'Os requisitos aprovados e a primeira fase aprovada.' },
    ].map((item) => ({ required: true, ...item }));
    const missing = items.filter((item) => item.required && !item.ok);
    return { ready: !missing.length, items, missing };
  }

  return { STEPS, buildLine, fileState, approvalsOf, approvedArtefacts, stepOf, gapsOf, isAdr, readiness, sectionOf };
}));
