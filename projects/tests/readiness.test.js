/**
 * The readiness gate (plan I6): the decisions due before code, read from the repository;
 * code waits for them, or for a person's recorded reason to build anyway.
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
const ArchifyDiagram = require('../public/archify-diagram');
const workItems = require('../lib/work-items');
const { registerWorkspaceRoutes } = require('../lib/workspace-routes');

const PROJECT = '---\nname: X\ntype: ideia\nstage: idea\n---\n\n## Propósito\nCupões.\n\n## Contexto\nOrçamento fechado, 6 semanas.\n\n## Sucesso\n- 30 lojas no primeiro mês\n\n## Características\n- Simplicidade (implícita): orçamento fechado — cada módulo tem um ADR\n';
const SPEC = '# Cupões\n\n## Purpose\nCupões.\n\n## Requirements\n\n### Requirement: Gerar cupão\nThe system SHALL gerar um cupão.\n\n#### Scenario: um\n- WHEN x\n- THEN y\n';
const adr = (number, topic, kind, checks = ['manual — revisto']) => format.serializeDecision({ number, title: `Decisão ${topic}`, status: 'accepted', kind, topic, approvedBy: 'Rui', decision: 'Vamos.', checks });

/** A project with every decision due before code taken and approved. */
function readyFiles() {
  const files = [
    { path: 'yourlab/project.md', content: PROJECT },
    { path: 'openspec/specs/cupoes/spec.md', content: SPEC },
    { path: 'yourlab/diagrams/contexto.json', content: ArchifyDiagram.template('architecture', 'Contexto') },
    { path: 'yourlab/diagrams/contentores.json', content: ArchifyDiagram.template('architecture', 'Contentores') },
    { path: 'yourlab/database.md', content: '## Entidade: Cupão\n| Campo | Tipo | Notas |\n|---|---|---|\n| id | uuid | |\n' },
    { path: 'yourlab/phases/01-mvp.md', content: '---\ntitle: MVP\nweeks: 6\nstatus: planeada\n---\n\n## Objetivo\nCupões.\n\n## Features\n\n### Gerar\n- Requisitos: cupoes\nGera.\n' },
    { path: 'yourlab/decisions/0001-estilo.md', content: adr(1, 'estilo', 'structure') },
    { path: 'yourlab/decisions/0002-comprar.md', content: adr(2, 'comprar', 'construction') },
    { path: 'yourlab/decisions/0003-fronteiras.md', content: adr(3, '', 'structure', ['boundary src/domain !-> src/db']) },
    { path: 'yourlab/decisions/0004-seguranca.md', content: adr(4, 'seguranca', 'characteristics') },
    { path: 'yourlab/decisions/0005-entrega.md', content: adr(5, 'entrega', 'construction') },
  ];
  let versions = '';
  for (const file of files.filter((entry) => !entry.path.includes('/decisions/'))) {
    versions = format.appendVersion(versions, { file: file.path, version: 1, sha: format.fileSha(file.content), commit: 'abc1234', at: '2026-12-14T10:00Z', by: 'Rui', note: '' });
  }
  return [...files, { path: 'yourlab/versions.md', content: versions }];
}

test('the gate lists what is not decided yet, and opens when every required decision is taken', () => {
  let gate = ArtefactLine.readiness(format.readWorkspace([{ path: 'yourlab/project.md', content: PROJECT }]));
  assert.equal(gate.ready, false);
  assert.deepEqual(gate.missing.map((item) => item.id), ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B10', 'B11', 'B12']);
  assert.equal(gate.items.find((item) => item.id === 'B9').required, false);

  gate = ArtefactLine.readiness(format.readWorkspace(readyFiles()));
  assert.deepEqual(gate.missing.map((item) => item.id), []);
  assert.equal(gate.ready, true);
  assert.equal(gate.items.find((item) => item.id === 'B9').ok, false);

  // An ADR only proposed does not count; an objective edited after approval does not either.
  const files = readyFiles().map((file) => (file.path.endsWith('0004-seguranca.md') ? { ...file, content: file.content.replace('status: aceite', 'status: proposta') } : file));
  assert.deepEqual(ArtefactLine.readiness(format.readWorkspace(files)).missing.map((item) => item.id), ['B10']);
  const edited = readyFiles().map((file) => (file.path === 'yourlab/project.md' ? { ...file, content: `${file.content}\n## Riscos\n- r\n` } : file));
  assert.deepEqual(ArtefactLine.readiness(format.readWorkspace(edited)).missing.map((item) => item.id), ['B1', 'B2', 'B3']);
  assert.match(format.guide(), /`topic` \(optional\)/);
});

async function server(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-'));
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-data-'));
  t.after(() => { fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(dataDir, { recursive: true, force: true }); });
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  const files = { 'yourlab/project.md': PROJECT, 'yourlab/workflows/cupoes.md': '# Cupões\n- Código: src/coupons\n1. Validar.\n', 'src/coupons/index.js': 'module.exports = {};\n' };
  for (const [file, content] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), content); }
  execFileSync('git', ['add', '-A'], { cwd: root });
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', 'commit', '-qm', 'init'], { cwd: root });

  const store = { projects: [{ id: 'p1', name: 'X', repository: { provider: 'github', owner: 'o', name: 'x', fullName: 'o/x', defaultBranch: 'main', localPath: root }, workItems: [workItems.normalizeWorkItem({ id: 'witem_1', title: 'Validar', status: 'ready', sourceRefs: [{ type: 'artifact', id: 'yourlab/workflows/cupoes.md' }] })] }] };
  let viaAccessKey = false;
  let packCalls = 0;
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
    runPack: async () => { packCalls += 1; return { result: { files: [{ path: 'src/coupons/validate.js', content: 'module.exports = () => true;\n' }], summary: 'ok', decisions: [] } }; },
  });
  const listener = app.listen(0);
  t.after(() => listener.close());
  const base = `http://127.0.0.1:${listener.address().port}/api/projects/p1`;
  const call = async (method, route, body) => {
    const response = await fetch(`${base}${route}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: response.status, body: await response.json() };
  };
  await call('POST', '/workspace/sync');
  return { call, store, asKey: (value) => { viaAccessKey = value; }, packCalls: () => packCalls };
}

test('code waits for the gate: resolve asks for a reason, the AI cannot give one, a person can', async (t) => {
  const { call, store, asKey, packCalls } = await server(t);
  const code = { files: [{ path: 'src/coupons/validate.js', content: 'module.exports = () => true;\n' }] };

  // The MCP's write (and «Escrever») refuse code while the gate is closed.
  let res = await call('POST', '/work-items/witem_1/resolve/apply', code);
  assert.equal(res.status, 409);
  assert.match(res.body.message, /^Antes de construir código, o projecto ainda não decidiu: B1 Propósito e sucesso; B2/);
  const context = await call('GET', '/work-items/witem_1/context');
  assert.ok(context.body.notReadyToBuild.some((line) => /^B10 Segurança/.test(line)));

  // «Resolver com IA» asks first; an access key cannot authorise itself.
  res = await call('POST', '/work-items/witem_1/resolve', {});
  assert.deepEqual([res.status, res.body.needsOverride], [409, true]);
  asKey(true);
  assert.equal((await call('POST', '/work-items/witem_1/resolve', { override: 'quero já' })).status, 409);
  asKey(false);
  assert.equal(packCalls(), 0);

  res = await call('POST', '/work-items/witem_1/resolve', { override: 'Demonstração ao cliente na sexta.' });
  assert.equal(res.status, 200, res.body.message);
  assert.equal(packCalls(), 1);
  const decision = store.projects[0].workItems[0].updates.find((update) => update.decision?.gateOverride).decision;
  assert.deepEqual([decision.status, decision.changedBy, decision.rationale], ['accepted', 'human', 'Demonstração ao cliente na sexta.']);
  assert.match(decision.proposal, /^Construir antes de estar pronto: falta Propósito e sucesso/);

  // With the override on record, the write goes through (to the task's branch).
  res = await call('POST', '/work-items/witem_1/resolve/apply', code);
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.change.branch, 'yourlab/t-1');
});
