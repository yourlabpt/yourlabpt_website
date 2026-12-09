/**
 * The line the artefacts are built along, and where each stands.
 *
 * Engineers set the objectives and the architecture; the AI builds from what they approved.
 * So the artefacts have an order — each step is written, revised, and approved before the
 * next one leans on it:
 *
 *   Objetivos → Requisitos → Arquitectura → Dados → Workflows → Fases → Mockup → Código
 *
 * A file's state, from the snapshot and yourlab/versions.md (no git, no clock):
 *   missing   the step has no file yet
 *   draft     written, never approved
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
    { key: 'arquitectura', label: 'Arquitectura', question: 'As peças, onde correm e como falam.', match: (file, snap) => isDiagram(file) && diagramType(file, snap) !== 'erd' },
    { key: 'dados', label: 'Dados', question: 'O que se guarda e como se relaciona.', match: (file, snap) => file === 'yourlab/database.md' || (isDiagram(file) && diagramType(file, snap) === 'erd') },
    { key: 'workflows', label: 'Workflows', question: 'Os processos, passo a passo.', match: (file) => /^yourlab\/workflows\//.test(file) },
    { key: 'fases', label: 'Fases', question: 'Por que ordem se entrega.', match: (file) => /^yourlab\/phases\//.test(file) },
    { key: 'mockup', label: 'Mockup', question: 'Como fica para quem usa.', match: (file) => /^yourlab\/mockup\//.test(file) },
  ];

  // A step shows its most urgent file: what is in doubt, then what waits for approval, then drafts.
  const STATE_RANK = { review: 0, changed: 1, draft: 2, approved: 3 };

  function isDiagram(file) { return /^yourlab\/diagrams\/[^/]+\.(mmd|json)$/.test(file); }
  function diagramType(file, snap) {
    const diagram = (snap?.diagrams || []).find((entry) => entry.file === file);
    return diagram?.kind === 'entidades' ? 'erd' : diagram?.kind || '';
  }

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
    const approvals = approvalsOf(snap, file);
    const last = approvals[approvals.length - 1];
    if (!last) return { file, state: 'draft', version: 0, why: 'Ainda não aprovado.' };
    const matching = [...approvals].reverse().find((entry) => current.sha.startsWith(entry.sha) || entry.sha.startsWith(current.sha));
    if (!matching || matching !== last) {
      return { file, state: 'changed', version: last.version, approvedAt: last.at, why: `Alterado depois da v${last.version}: a alteração espera aprovação.` };
    }
    // Approved: does an earlier step say something newer than what this one was approved against?
    const index = stepOf(file, snap);
    const upstream = (line || []).slice(0, Math.max(0, index)).flatMap((step) => step.files);
    const moved = upstream.find((entry) => entry.state === 'changed' || (entry.approvedAt && last.at && entry.approvedAt > last.at));
    if (moved) {
      return {
        file, state: 'review', version: last.version, approvedAt: last.at,
        why: moved.state === 'changed'
          ? `${moved.file} mudou depois da sua aprovação: veja se esta versão ainda está certa.`
          : `${moved.file} foi aprovado de novo (v${moved.version}) depois desta: veja se ainda está certa.`,
      };
    }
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
      .filter((entry) => entry.state === 'approved' || entry.state === 'review')
      .map((entry) => `${entry.file} v${entry.version}`);
  }

  return { STEPS, buildLine, fileState, approvalsOf, approvedArtefacts, stepOf };
}));
