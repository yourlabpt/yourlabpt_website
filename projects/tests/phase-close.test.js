/**
 * Closing a phase (plan I7): an increment closes when its work is done, merged, decided and
 * approved, a person ticked each criterion and manual check, and wrote what it taught and
 * measured. Then the phase is «concluída» and versions.md records the project version.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const express = require('../../server/node_modules/express');

const format = require('../lib/workspace-format');
const ArtefactLine = require('../public/artefact-line');
const workItems = require('../lib/work-items');
const { registerWorkspaceRoutes } = require('../lib/workspace-routes');

const PHASE = format.serializePhase({ title: 'MVP', weeks: 6, features: [{ title: 'Gerar cupão', requirements: ['cupoes'] }], closeCriteria: ['30 lojas validam um cupão no telemóvel'] });
const SPEC = '# Cupões\n\n## Purpose\nCupões.\n\n## Requirements\n\n### Requirement: Gerar cupão\nThe system SHALL gerar um cupão.\n\n#### Scenario: um\n- WHEN x\n- THEN y\n';
const ADR = format.serializeDecision({ number: 1, title: 'Monólito', status: 'accepted', kind: 'structure', approvedBy: 'Rui', decision: 'Vamos.', checks: ['manual — um só processo em produção', 'exists src'] });

function git(root, args) { return execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], { cwd: root, encoding: 'utf8' }).trim(); }

async function server(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'phase-'));
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'phase-data-'));
  t.after(() => { fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(dataDir, { recursive: true, force: true }); });
  let versions = '';
  for (const [file, content] of [['yourlab/phases/01-mvp.md', PHASE], ['openspec/specs/cupoes/spec.md', SPEC]]) {
    versions = format.appendVersion(versions, { file, version: 1, sha: format.fileSha(content), commit: 'abc1234', at: '2026-12-14T10:00Z', by: 'Rui', note: '' });
  }
  const files = {
    'yourlab/project.md': '---\nname: X\ntype: ideia\nstage: idea\n---\n\n## Propósito\nP.\n',
    'yourlab/phases/01-mvp.md': PHASE,
    'openspec/specs/cupoes/spec.md': SPEC,
    'yourlab/decisions/0001-monolito.md': ADR,
    'yourlab/versions.md': versions,
    'src/index.js': 'module.exports = {};\n',
  };
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  for (const [file, content] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), content); }
  git(root, ['add', '-A']);
  git(root, ['commit', '-qm', 'init']);

  const task = workItems.normalizeWorkItem({ id: 'witem_1', title: 'Gerar cupão', status: 'in_progress', sourceRefs: [{ type: 'artifact', id: 'openspec/specs/cupoes/spec.md' }] });
  const store = { projects: [{ id: 'p1', name: 'X', repository: { provider: 'github', owner: 'o', name: 'x', fullName: 'o/x', defaultBranch: 'main', localPath: root }, workItems: [task] }] };
  let viaAccessKey = false;
  const app = express();
  app.use(express.json());
  registerWorkspaceRoutes(app, {
    authMiddleware: (req, res, next) => { req.auth = { user: { id: 'u1', name: 'Rui' }, viaAccessKey }; next(); },
    requireRole: () => (req, res, next) => next(),
    loadProjectForUser: (req, res, next) => { req.loadedProject = store.projects[0]; next(); },
    updateStore: async (fn) => fn(store),
    appendActivity: () => {},
    loadProject: async () => store.projects[0],
    dataDir,
  });
  const listener = app.listen(0);
  t.after(() => listener.close());
  const base = `http://127.0.0.1:${listener.address().port}/api/projects/p1`;
  const call = async (method, route, body) => {
    const response = await fetch(`${base}${route}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: response.status, body: await response.json() };
  };
  await call('POST', '/workspace/sync');
  return { root, store, call, asKey: (value) => { viaAccessKey = value; } };
}

test('a phase closes only when nothing blocks, every point is confirmed, and the lesson and measure are written', async (t) => {
  const { root, store, call, asKey } = await server(t);
  const phase = 'yourlab/phases/01-mvp.md';
  let res = await call('GET', `/workspace/phases/close?path=${encodeURIComponent(phase)}`);
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual(res.body.blockers.map((entry) => [entry.what, entry.open]), [['Gerar cupão', 'task:witem_1']]);
  assert.deepEqual(res.body.criteria, [{ id: 'c0', text: '30 lojas validam um cupão no telemóvel' }]);
  assert.deepEqual(res.body.manual.map((entry) => [entry.id, entry.text]), [['adr1-0', 'um só processo em produção']]);
  assert.equal((await call('POST', '/workspace/phases/close', { path: phase })).status, 409);

  store.projects[0].workItems[0].status = 'completed';
  const body = { path: phase, confirmed: ['c0', 'adr1-0'], lesson: 'Validar com as lojas antes de desenhar.', measurement: '32 lojas activas; validação em 4 s.' };
  asKey(true);
  assert.equal((await call('POST', '/workspace/phases/close', body)).status, 403);
  asKey(false);
  res = await call('POST', '/workspace/phases/close', { ...body, confirmed: ['c0'] });
  assert.equal(res.status, 422);
  assert.match(res.body.message, /um só processo em produção/);
  assert.equal((await call('POST', '/workspace/phases/close', { ...body, lesson: '' })).status, 400);

  const before = Number(git(root, ['rev-list', '--count', 'HEAD']));
  res = await call('POST', '/workspace/phases/close', body);
  assert.equal(res.status, 200, res.body.message);
  assert.equal(Number(git(root, ['rev-list', '--count', 'HEAD'])), before + 1);
  assert.deepEqual(git(root, ['show', '--name-only', '--format=', 'HEAD']).split('\n').sort(), ['yourlab/phases/01-mvp.md', 'yourlab/versions.md']);

  const snapshot = store.projects[0].workspace.snapshot;
  const closed = snapshot.phases[0];
  assert.deepEqual([closed.status, closed.lesson, closed.measurement], ['done', body.lesson, body.measurement]);
  // The closed phase is approved as written; the project version names what stood.
  assert.equal(ArtefactLine.fileState(snapshot, phase).state, 'approved');
  const row = snapshot.approvals.find((entry) => entry.file === 'fase-01');
  assert.match(row.note, /^Fase 1 fechada: /);
  assert.deepEqual(row.note.replace(/^Fase 1 fechada: /, '').split('; ').sort(), ['openspec/specs/cupoes/spec.md v1', 'yourlab/phases/01-mvp.md v2']);
  assert.equal(snapshot.findings.filter((finding) => finding.file === 'yourlab/versions.md').length, 0);

  res = await call('GET', `/workspace/phases/close?path=${encodeURIComponent(phase)}`);
  assert.deepEqual(res.body.blockers.map((entry) => entry.why), ['Já está fechada.']);
});

test('a broken rule, an unapproved file or a proposed ADR blocks the close', async (t) => {
  const { root, store, call } = await server(t);
  store.projects[0].workItems[0].status = 'completed';
  fs.rmSync(path.join(root, 'src'), { recursive: true });
  fs.writeFileSync(path.join(root, 'openspec/specs/cupoes/spec.md'), `${SPEC}\n### Requirement: Expirar\nThe system SHALL expirar.\n\n#### Scenario: dois\n- WHEN x\n- THEN y\n`);
  fs.writeFileSync(path.join(root, 'yourlab/decisions/0002-cache.md'), format.serializeDecision({ number: 2, title: 'Cache', status: 'proposed', kind: 'structure', decision: 'Vamos.' }));
  git(root, ['add', '-A']);
  git(root, ['commit', '-qm', 'drift']);
  await call('POST', '/workspace/sync');
  const res = await call('GET', `/workspace/phases/close?path=${encodeURIComponent('yourlab/phases/01-mvp.md')}`);
  const whys = res.body.blockers.map((entry) => `${entry.what} — ${entry.why}`).join('\n');
  assert.match(whys, /openspec\/specs\/cupoes\/spec\.md — Alterado depois da v1/);
  assert.match(whys, /ADR 0002 Cache — Proposto/);
  assert.match(whys, /src não existe, e o ADR 0001 diz que tem de existir/);
});

test('a snapshot read before close criteria existed still opens the close panel', async (t) => {
  const { store, call } = await server(t);
  for (const phase of store.projects[0].workspace.snapshot.phases) delete phase.closeCriteria;
  const res = await call('GET', `/workspace/phases/close?path=${encodeURIComponent('yourlab/phases/01-mvp.md')}`);
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual(res.body.criteria, []);
});
