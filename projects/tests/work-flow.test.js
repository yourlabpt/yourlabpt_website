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

const PROJECT = '---\ntitle: City Pass\nclient: Impakta\ntype: ideia\nstage: requirements\n---\n\n## Propósito\nCupões.\n\n## Sucesso\n- 100 cupões usados no primeiro mês\n\n## Características\n- Simplicidade (implícita): orçamento fechado — cada módulo novo tem uma decisão\n';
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

test('objectives without success or characteristics are incomplete, and cannot be approved', () => {
  const bare = '---\nname: X\ntype: ideia\nstage: idea\n---\n\n## Propósito\nCupões.\n';
  // Never approved: incomplete, naming what is missing.
  let snap = format.readWorkspace([{ path: 'yourlab/project.md', content: bare }]);
  let entry = ArtefactLine.buildLine(snap).steps[0].files[0];
  assert.equal(entry.state, 'incomplete');
  assert.deepEqual(entry.missing, ['Sucesso', 'Características']);
  assert.match(entry.why, /Faltam as secções Sucesso e Características/);
  assert.deepEqual(ArtefactLine.gapsOf(snap, 'yourlab/project.md'), ['Sucesso', 'Características']);

  // Approved before the rule existed: keeps its version, stays fixed for the AI, asks for more.
  const versions = approve('', 'yourlab/project.md', bare, 1, '2026-12-09T10:00Z');
  snap = format.readWorkspace([{ path: 'yourlab/project.md', content: bare }, { path: 'yourlab/versions.md', content: versions }]);
  entry = ArtefactLine.buildLine(snap).steps[0].files[0];
  assert.deepEqual([entry.state, entry.version], ['incomplete', 1]);
  assert.deepEqual(ArtefactLine.approvedArtefacts(snap), ['yourlab/project.md v1']);
  assert.equal(ArtefactLine.buildLine(snap).next, 'objetivos');

  // Complete: a draft like any other; other files are never incomplete.
  snap = format.readWorkspace([{ path: 'yourlab/project.md', content: PROJECT }]);
  assert.equal(ArtefactLine.buildLine(snap).steps[0].files[0].state, 'draft');
  assert.deepEqual(ArtefactLine.gapsOf(snap, 'yourlab/database.md'), []);
});

test('characteristics and deferred decisions are read with their checks, and reach the AI', () => {
  const content = [
    '---', 'name: X', 'type: ideia', 'stage: idea', '---', '', '## Propósito', 'Reservas.', '',
    '## Características',
    '- Disponibilidade: reservas a qualquer hora — 99% do mês, medido por um alerta',
    '- Segurança (implícita): dados de clientes -- revisão ASVS antes de entregar',
    '- Rapidez: ecrãs leves',
    '- Custo: barato — fatura mensal abaixo de 20 €',
    '', '## Adiado', '- Postgres: mais de 20 escritas por segundo', '- Cache', '',
  ].join('\n');
  const snap = format.readWorkspace([{ path: 'yourlab/project.md', content }]);
  const [first, second, third] = snap.project.characteristics;
  assert.deepEqual(first, { name: 'Disponibilidade', why: 'reservas a qualquer hora', check: '99% do mês, medido por um alerta', implicit: false, line: 11 });
  assert.deepEqual([second.name, second.implicit, second.check], ['Segurança', true, 'revisão ASVS antes de entregar']);
  assert.equal(third.check, '');
  assert.deepEqual(snap.project.deferred.map((entry) => [entry.decision, entry.trigger]), [['Postgres', 'mais de 20 escritas por segundo'], ['Cache', '']]);
  const messages = snap.findings.map((finding) => `${finding.line} ${finding.message}`);
  assert.ok(messages.some((m) => /^13 Rapidez: diga como se verifica/.test(m)));
  assert.ok(messages.some((m) => /^14 4 características: fique com as 3/.test(m)));
  assert.ok(messages.some((m) => /^18 Cache: diga o que obriga a decidir/.test(m)));

  const outline = packs.projectOutline(snap);
  assert.match(outline, /características a garantir: Disponibilidade \(verifica-se: 99% do mês/);
  assert.match(outline, /adiado de propósito .*: Postgres; Cache/);
});

test('a new project.md starts with the three implicit characteristics, and reads back', () => {
  const content = format.serializeProject({ name: 'Y', type: 'ideia', purpose: 'P', success: ['10 reservas por semana'] });
  const snap = format.readWorkspace([{ path: 'yourlab/project.md', content }]);
  assert.deepEqual(snap.project.characteristics.map((entry) => [entry.name, entry.implicit, Boolean(entry.check)]),
    [['Simplicidade', true, true], ['Exequibilidade', true, true], ['Facilidade de entrega', true, true]]);
  assert.deepEqual(snap.project.success, ['10 reservas por semana']);
  assert.equal(snap.findings.filter((finding) => finding.level !== 'info').length, 0);
  assert.equal(ArtefactLine.buildLine(snap).steps[0].files[0].state, 'draft');
  assert.match(format.guide(), /## Características/);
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
  assert.deepEqual(decisions[0], { decision: 'Usar Redis para sessões', why: 'já existe no servidor', affects: ['server/lib'], kind: 'design', security: false });
  const versions = approve('', 'yourlab/project.md', PROJECT, 3, '2026-12-09T10:00Z');
  const snapshot = format.readWorkspace([{ path: 'yourlab/project.md', content: PROJECT }, { path: 'yourlab/versions.md', content: versions }]);
  assert.match(packs.fixedArtefacts(snapshot), /yourlab\/project\.md v3/);
  const slice = packs.PACKS.resolve_task.slice({ artefacts: [], codeFiles: [], scope: null, snapshot });
  assert.match(slice, /Aprovados por uma pessoa \(fixos/);
  for (const id of ['resolve_task', 'edit_artefact', 'archify_from_mermaid', 'artefact_from_code']) {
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
  // As api.js does for anything over 32 KB: compress first, send a moment later.
  app.use((req, res, next) => {
    const json = res.json.bind(res);
    res.json = (body) => {
      if (JSON.stringify(body).length < 32768) return json(body);
      setTimeout(() => { res.setHeader('Content-Type', 'application/json'); res.send(Buffer.from(JSON.stringify(body))); }, 5);
      return res;
    };
    next();
  });
  app.use(asyncJobs);
  const auth = (req, res, next) => { req.auth = { user: { id: req.get('X-User') || 'u1' } }; next(); };
  registerJobRoutes(app, { authMiddleware: auth });
  app.post('/api/projects/:projectId/packs/:packId', auth, async (req, res) => {
    await new Promise((resolve) => setTimeout(resolve, req.params.packId.startsWith('slow') ? GRACE_MS + 100 : 20));
    if (req.params.packId.endsWith('bad')) return res.status(400).json({ message: 'Diga numa frase.' });
    if (req.params.packId === 'big') return res.json({ html: 'x'.repeat(1e6) });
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
    // This one hung until Cloudflare's 524.
    const big = await fetch(`${base}/p1/packs/big`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Prefer-Async': '1' }, body: '{}', signal: AbortSignal.timeout(3000) });
    assert.equal((await big.json()).html.length, 1e6, 'a big answer within the grace arrives');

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

test('workflows and data are diagrams too: converted by rule, listed in their own step, valid for Archify', () => {
  const { checkFiles } = require('../lib/archify');
  const flow = ArchifyDiagram.fromWorkflow({ title: 'Validar cupão', steps: ['O parceiro lê o QR code.', 'O cupão fica usado.'], code: ['src/coupons'] });
  const data = ArchifyDiagram.fromDatabase([
    { name: 'Cliente', fields: [{ name: 'id', type: 'uuid' }, { name: 'nome', type: 'texto' }] },
    { name: 'Cupão', fields: [{ name: 'id', type: 'uuid' }, { name: 'cliente_id', type: 'uuid' }] },
  ]);
  assert.deepEqual(checkFiles([{ path: 'yourlab/diagrams/validar.json', content: flow }, { path: 'yourlab/diagrams/base-de-dados.json', content: data }]), []);
  const read = JSON.parse(flow);
  assert.deepEqual(read.nodes.map((node) => node.sources), [[{ path: 'src/coupons' }], [{ path: 'src/coupons' }]]);
  assert.deepEqual(read.edges, [{ from: read.nodes[0].id, to: read.nodes[1].id }]);
  const erd = JSON.parse(data);
  assert.deepEqual(erd.relationships, [{ from: 'cliente', to: 'cupao', fromCardinality: 'one', toCardinality: 'many', label: 'cliente_id' }]);
  assert.equal(erd.entities[1].attributes[1].references, 'cliente.id');

  const snap = format.readWorkspace([
    { path: 'yourlab/project.md', content: PROJECT },
    { path: 'yourlab/diagrams/validar.json', content: flow },
    { path: 'yourlab/diagrams/base-de-dados.json', content: data },
    { path: 'yourlab/diagrams/contentores.json', content: DIAGRAM },
  ]);
  const step = (file) => ArtefactLine.STEPS[ArtefactLine.stepOf(file, snap)].key;
  assert.deepEqual(['yourlab/diagrams/validar.json', 'yourlab/diagrams/base-de-dados.json', 'yourlab/diagrams/contentores.json'].map(step), ['workflows', 'dados', 'arquitectura']);
  assert.deepEqual(['dataflow', 'lifecycle', 'sequence'].map(ArtefactLine.sectionOf), ['dados', 'workflows', 'arquitectura']);
});
