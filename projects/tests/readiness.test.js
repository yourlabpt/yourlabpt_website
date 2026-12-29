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

async function server(t, runPackFor = null) {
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
    runPack: async (packId, context) => { packCalls += 1; if (runPackFor) return runPackFor(packId, context); return { result: { files: [{ path: 'src/coupons/validate.js', content: 'module.exports = () => true;\n' }], summary: 'ok', decisions: [] } }; },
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

test('code waits for the gate, and only Claude Code writes it: a person authorises at «Enviar ao Claude Code»', async (t) => {
  const { call, store, asKey, packCalls } = await server(t);
  const code = { files: [{ path: 'src/coupons/validate.js', content: 'module.exports = () => true;\n' }] };

  // The platform's own AI never writes code: a person's «Escrever» with code is refused.
  let res = await call('POST', '/work-items/witem_1/resolve/apply', code);
  assert.equal(res.status, 403);
  assert.match(res.body.message, /Claude Code/);

  // The MCP's write refuses code while the gate is closed.
  asKey(true);
  res = await call('POST', '/work-items/witem_1/resolve/apply', code);
  assert.equal(res.status, 409);
  assert.match(res.body.message, /^Antes de construir código, falta: Porque existe, e como se sabe que resultou \(/);
  const context = await call('GET', '/work-items/witem_1/context');
  // Claude starts from the same few lines as every other AI request.
  assert.match(context.body.context, /^O projecto \(para pensar com ele/);
  assert.ok(context.body.notReadyToBuild.some((line) => /^P2 Porque não usar uma ferramenta/.test(line)));
  // What waits is said apart: it does not stop the code, and nobody decides it on their own.
  assert.ok(context.body.decidedLater.some((line) => /^Quem entra, e quem vê o quê: antes da primeira pessoa real/.test(line)));

  // «Enviar ao Claude Code» asks first; an access key cannot authorise itself.
  assert.equal((await call('POST', '/work-items/witem_1/claude', { override: 'quero já' })).status, 409);
  asKey(false);
  res = await call('POST', '/work-items/witem_1/claude', {});
  assert.deepEqual([res.status, res.body.needsOverride], [409, true]);
  res = await call('POST', '/work-items/witem_1/claude', { override: 'Demonstração ao cliente na sexta.' });
  assert.equal(res.status, 200, res.body.message);
  const decision = store.projects[0].workItems[0].updates.find((update) => update.decision?.gateOverride).decision;
  assert.deepEqual([decision.status, decision.changedBy, decision.rationale], ['accepted', 'human', 'Demonstração ao cliente na sexta.']);
  assert.match(decision.proposal, /^Construir antes de estar pronto: falta Porque existe, e como se sabe que resultou/);

  // «Documentar com IA» runs with no gate and no code scope; what it proposes as code is dropped.
  res = await call('POST', '/work-items/witem_1/resolve', {});
  assert.equal(packCalls(), 1);

  // With the override on record, Claude's write goes through (to the task's branch).
  asKey(true);
  res = await call('POST', '/work-items/witem_1/resolve/apply', code);
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.change.branch, 'yourlab/t-1');
});

test('the flow: a save leaves a task, the impact plan lands in it, a person queues it, Claude reads the pile', async (t) => {
  const plan = { summary: 'A validação muda.', artefacts: [{ path: 'yourlab/project.md', why: 'o propósito fala de cupões' }], codeAreas: [{ area: 'src/coupons', why: 'validar a data' }] };
  const { call, store, asKey } = await server(t, (packId) => (packId === 'impact' ? { result: plan, costUsd: 0, model: 'small' } : { error: 'não' }));
  const workflow = '# Cupões\n- Código: src/coupons\n1. Validar.\n2. Guardar a data de uso.\n';
  let res = await call('PUT', '/workspace/file', { path: 'yourlab/workflows/cupoes.md', content: workflow });
  assert.equal(res.status, 200, res.body.message);
  const taskId = res.body.task.id;

  res = await call('POST', '/packs/impact', { path: 'yourlab/workflows/cupoes.md', diff: res.body.diff, taskId });
  assert.equal(res.status, 200, res.body.message);
  const task = () => store.projects[0].workItems.find((entry) => entry.id === taskId);
  assert.match(task().descriptionMarkdown, /## Plano de impacto \(IA · rever\)[\s\S]*src\/coupons — validar a data/);

  // Queued by a person: the gate asks first (linked to code), then the pile has it.
  res = await call('POST', `/work-items/${taskId}/claude`, {});
  assert.equal(res.status, 409);
  res = await call('POST', `/work-items/${taskId}/claude`, { override: 'Cliente quer já.' });
  assert.deepEqual([res.status, res.body.queued], [200, 1]);
  assert.equal(task().status, 'ready');

  asKey(true);
  res = await call('GET', '/claude-queue');
  assert.deepEqual(res.body.tasks.map((entry) => entry.id), [taskId]);
  assert.match(res.body.tasks[0].description, /Plano de impacto/);
  asKey(false);

  res = await call('DELETE', `/work-items/${taskId}/claude`);
  assert.deepEqual([res.status, res.body.queued], [200, 0]);
});
