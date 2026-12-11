/**
 * The way work flows: engineers set and approve the artefacts in order, the AI builds from
 * what is approved and says what it decided, and every version can be found again.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('../../server/node_modules/express');

const format = require('../lib/workspace-format');
const ArtefactLine = require('../public/artefact-line');
const ArchifyDiagram = require('../public/archify-diagram');
const packs = require('../lib/prompt-packs');
const { asyncJobs, registerJobRoutes } = require('../lib/async-jobs');

const PROJECT = '---\ntitle: City Pass\nclient: Impakta\ntype: ideia\nstage: requirements\n---\n\n## Propósito\nCupões.\n';
const SPEC = '# Cupões\n\n## Purpose\nCupões.\n\n## Requirements\n\n### Requirement: Gerar cupão\nThe system SHALL gerar um cupão.\n\n#### Scenario: um\n- WHEN x\n- THEN y\n';
const DIAGRAM = ArchifyDiagram.template('architecture', 'Contentores');

function approve(versions, file, content, version, at) {
  return format.appendVersion(versions, { file, version, sha: format.fileSha(content), commit: 'abc1234', at, by: 'Túlio', note: '' });
}

test('the line reads each step\'s state from versions.md: draft, approved, changed, review', () => {
  let versions = '';
  versions = approve(versions, 'yourlab/project.md', PROJECT, 1, '2026-12-09T10:00Z');
  versions = approve(versions, 'yourlab/diagrams/contentores.json', DIAGRAM, 1, '2026-12-09T10:05Z');
  const files = [
    { path: 'yourlab/project.md', content: PROJECT },
    { path: 'openspec/specs/cupoes/spec.md', content: SPEC },
    { path: 'yourlab/diagrams/contentores.json', content: DIAGRAM },
    { path: 'yourlab/versions.md', content: versions },
  ];
  let line = ArtefactLine.buildLine(format.readWorkspace(files));
  const step = (key) => line.steps.find((entry) => entry.key === key);
  assert.equal(step('objetivos').state, 'approved');
  assert.equal(step('requisitos').state, 'draft');
  assert.equal(step('arquitectura').state, 'approved');
  assert.equal(step('dados').state, 'missing');
  assert.equal(line.next, 'requisitos');

  // Objectives edited after approval: changed; architecture leaned on the old version: review.
  files[0] = { path: 'yourlab/project.md', content: `${PROJECT}\n## Riscos\n- prazos\n` };
  line = ArtefactLine.buildLine(format.readWorkspace(files));
  assert.equal(step('objetivos').state, 'changed');
  assert.equal(step('arquitectura').state, 'review');
  assert.match(step('arquitectura').files[0].why, /project\.md mudou/);
  assert.equal(line.next, 'objetivos');

  // Approving the new objectives makes them v2 — and the architecture still needs a look.
  files[3] = { path: 'yourlab/versions.md', content: approve(versions, 'yourlab/project.md', files[0].content, 2, '2026-12-09T11:00Z') };
  const snap = format.readWorkspace(files);
  line = ArtefactLine.buildLine(snap);
  assert.equal(step('objetivos').files[0].version, 2);
  assert.match(step('arquitectura').files[0].why, /aprovado de novo \(v2\)/);
  assert.deepEqual(ArtefactLine.approvedArtefacts(snap), ['yourlab/project.md v2', 'yourlab/diagrams/contentores.json v1']);
});

test('versions.md is platform-owned: read, appended, never written by a person or an AI', () => {
  assert.equal(format.isWritablePath('yourlab/versions.md'), false);
  assert.equal(format.isReadablePath('yourlab/versions.md'), true);
  const text = format.appendVersion('', { file: 'yourlab/project.md', version: 1, sha: 'abcdef123456', commit: '1a2b3c4', at: '2026-12-09T10:00Z', by: 'A | B', note: 'linha\nnova' });
  const [entry] = format.readVersions('yourlab/versions.md', text, () => {});
  assert.deepEqual([entry.version, entry.by, entry.note], [1, 'A B', 'linha nova']);
  assert.match(format.guide(), /## The line: objectives first, code last/);
});

test('the AI\'s decisions come back with its work, and approved artefacts are fixed in its prompt', () => {
  const decisions = packs.decisionsOf({ decisions: [{ decision: 'Usar Redis para sessões', why: 'já existe no servidor', affects: ['server/lib'] }, { why: 'sem decisão' }, ...Array(10).fill({ decision: 'x' })] });
  assert.equal(decisions.length, 6);
  assert.deepEqual(decisions[0], { decision: 'Usar Redis para sessões', why: 'já existe no servidor', affects: ['server/lib'] });
  const versions = approve('', 'yourlab/project.md', PROJECT, 3, '2026-12-09T10:00Z');
  const snapshot = format.readWorkspace([{ path: 'yourlab/project.md', content: PROJECT }, { path: 'yourlab/versions.md', content: versions }]);
  assert.match(packs.fixedArtefacts(snapshot), /yourlab\/project\.md v3/);
  const slice = packs.PACKS.resolve_task.slice({ artefacts: [], codeFiles: [], scope: null, snapshot });
  assert.match(slice, /Aprovados por uma pessoa \(fixos/);
  for (const id of ['resolve_task', 'code_from_artefact', 'edit_artefact', 'archify_from_mermaid', 'artefact_from_code']) {
    const contract = typeof packs.PACKS[id].contract === 'function' ? packs.PACKS[id].contract({ input: { path: 'yourlab/diagrams/x.json' } }) : packs.PACKS[id].contract;
    assert.match(contract, /"decisions"/, id);
  }
});

test('a model\'s diagram is taken however it comes back', async () => {
  const diagram = JSON.parse(ArchifyDiagram.template('architecture', 'X'));
  const run = (answer) => packs.createPackRunner({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'wf-')), complete: async () => ({ text: JSON.stringify(answer) }) })(
    'archify_from_mermaid', { input: { path: 'yourlab/diagrams/x.mmd', type: 'architecture' }, current: 'flowchart TD\n  A --> B' });
  for (const answer of [{ diagram }, { diagram: JSON.stringify(diagram) }, { content: JSON.stringify(diagram) }, { ...diagram, summary: 's' }]) {
    const outcome = await run(answer);
    assert.equal(JSON.parse(outcome.result.file.content).diagram_type, 'architecture', JSON.stringify(Object.keys(answer)));
  }
});

test('an architecture flowchart is suggested as an Archify architecture, and the person\'s pick wins', () => {
  const auth = '%% title: CityPass — Arquitetura de autenticação e acesso\nflowchart TD\n  App --> API\n  API --> DB[(Auth database)]';
  assert.equal(ArchifyDiagram.suggestType(auth), 'architecture');
  assert.equal(ArchifyDiagram.suggestType('flowchart TD\n  A{Pago?} -->|sim| B'), 'workflow');
  assert.equal(ArchifyDiagram.suggestType('flowchart LR\n  A --> B[(Base)]'), 'architecture');
  assert.equal(ArchifyDiagram.suggestType('gantt\n  title Roteiro'), 'timeline');
  assert.equal(packs.mermaidToArchifyType(auth, 'dataflow'), 'dataflow');
  assert.equal(packs.mermaidToArchifyType(auth, 'nonsense'), 'architecture');
  const prompt = packs.PACKS.archify_from_mermaid.change({ current: auth, input: { type: 'architecture' } });
  assert.match(prompt, /diagram_type «architecture»/);
  assert.match(prompt, /escolhido por uma pessoa/);
});

test('a slow route answers 202 with a job, a quick one answers on the request, and the job gives the route\'s own answer', async () => {
  const { GRACE_MS } = require('../lib/async-jobs');
  const app = express();
  app.use(express.json());
  app.use(asyncJobs);
  const auth = (req, res, next) => { req.auth = { user: { id: req.get('X-User') || 'u1' } }; next(); };
  registerJobRoutes(app, { authMiddleware: auth });
  app.post('/api/projects/:projectId/packs/:packId', auth, async (req, res) => {
    await new Promise((resolve) => setTimeout(resolve, req.params.packId.startsWith('slow') ? GRACE_MS + 100 : 20));
    if (req.params.packId.endsWith('bad')) return res.status(400).json({ message: 'Diga numa frase.' });
    return res.json({ result: { summary: `ok ${req.params.packId}` } });
  });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}/api/projects`;
  const post = (pack, headers = {}) => fetch(`${base}/p1/packs/${pack}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: '{}' });
  try {
    assert.equal((await post('edit')).status, 200, 'without the header nothing changes');
    const quick = await post('edit', { 'X-Prefer-Async': '1' });
    assert.equal(quick.status, 200, 'an answer ready within the grace goes back on the request');
    assert.deepEqual(await quick.json(), { result: { summary: 'ok edit' } });
    assert.equal((await post('bad', { 'X-Prefer-Async': '1' })).status, 400);

    const started = await post('slow', { 'X-Prefer-Async': '1' });
    assert.equal(started.status, 202);
    const { jobId } = await started.json();
    assert.equal((await (await fetch(`${base}/jobs/${jobId}`)).json()).status, 'running');
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.deepEqual(await (await fetch(`${base}/jobs/${jobId}`)).json(), { status: 'done', httpStatus: 200, body: { result: { summary: 'ok slow' } } });
    assert.equal((await fetch(`${base}/jobs/${jobId}`, { headers: { 'X-User': 'someone-else' } })).status, 404, 'only the person who asked');
    const failed = await (await post('slow-bad', { 'X-Prefer-Async': '1' })).json();
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.deepEqual(await (await fetch(`${base}/jobs/${failed.jobId}`)).json(), { status: 'done', httpStatus: 400, body: { message: 'Diga numa frase.' } });
  } finally {
    server.close();
  }
});
