/**
 * Changes (plan I5): the AI's work lands on a branch of its own, a person reviews it and
 * merges it, asks for another round, or rejects it. Run against a real clone with a bare
 * origin, so pushes, merges and branch deletions are git's own.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const express = require('../../server/node_modules/express');

const format = require('../lib/workspace-format');
const workItems = require('../lib/work-items');
const taskState = require('../public/task-state');
const claudeRunner = require('../lib/claude-runner');
const { EventEmitter } = require('events');

/** Docker as the runner sees it: each run's arguments, and a container that prints `lines` and exits. */
const fakeDocker = {
  runs: [],
  script: () => [],
  spawn(command, args, options) {
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    const work = (args[args.indexOf('-v') + 1] || '').split(':')[0];
    this.runs.push({ command, args, env: options?.env || {}, work });
    const lines = this.script({ args, work });
    setImmediate(() => { for (const line of lines) child.stdout.emit('data', `${JSON.stringify(line)}\n`); child.emit('close', 0); });
    return child;
  },
};
const { registerWorkspaceRoutes } = require('../lib/workspace-routes');
const { createGitProviderClient } = require('../lib/git-provider-client');

const ID = { 'user.name': 't', 'user.email': 't@example.test' };
function git(root, args) { return execFileSync('git', ['-c', `user.name=${ID['user.name']}`, '-c', `user.email=${ID['user.email']}`, ...args], { cwd: root, encoding: 'utf8' }).trim(); }

async function server(t, { runPack } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'change-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const origin = path.join(tmp, 'origin.git');
  const root = path.join(tmp, 'clone');
  const dataDir = path.join(tmp, 'data');
  fs.mkdirSync(dataDir);
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  execFileSync('git', ['clone', '-q', origin, root], { stdio: 'ignore' });
  const write = (file, content) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), content); };
  write('yourlab/project.md', '---\nname: X\ntype: ideia\nstage: idea\n---\n\n## Propósito\nP.\n');
  write('yourlab/workflows/cupoes.md', '# Cupões\n- Código: src/coupons\n1. Validar o cupão.\n');
  write('src/coupons/index.js', 'module.exports = {};\n');
  write('src/db/pool.js', 'module.exports = {};\n');
  git(root, ['checkout', '-q', '-b', 'main']);
  git(root, ['add', '-A']);
  git(root, ['commit', '-qm', 'init']);
  git(root, ['push', '-q', '-u', 'origin', 'main']);

  // These tests are about Changes, not the readiness gate (plan I6): each task carries a person's override.
  const authorised = (item) => workItems.addWorkItemDecision(item, { proposal: 'Construir antes de estar pronto', rationale: 'teste', changedBy: 'human', status: 'accepted', gateOverride: true }).item;
  const task = (id, title) => authorised(workItems.normalizeWorkItem({ id, title, status: 'ready', sourceRefs: [{ type: 'artifact', id: 'yourlab/workflows/cupoes.md' }] }));
  const store = { projects: [{ id: 'p1', name: 'X', repository: { provider: 'github', owner: 'o', name: 'x', fullName: 'o/x', defaultBranch: 'main', localPath: root }, workItems: [task('witem_aaa111', 'Validar cupão'), task('witem_bbb222', 'Expirar cupões')] }] };
  let viaAccessKey = false;
  let role = 'super_admin';
  const fired = [];
  let answer = () => new Response(JSON.stringify({ claude_code_session_id: `cse_${fired.length}`, claude_code_session_url: `https://claude.ai/code/cse_${fired.length}` }), { status: 200 });
  const app = express();
  app.use(express.json());
  registerWorkspaceRoutes(app, {
    // Code reaches a task only from Claude Code (an access key, the MCP): these writes are its.
    authMiddleware: (req, res, next) => { req.auth = { user: { id: 'u1', name: 'Rui', role }, viaAccessKey: viaAccessKey || req.path.endsWith('/resolve/apply') }; next(); },
    requireRole: () => (req, res, next) => next(),
    loadProjectForUser: (req, res, next) => { req.loadedProject = store.projects[0]; next(); },
    updateStore: async (fn) => fn(store),
    appendActivity: () => {},
    loadProject: async () => store.projects[0],
    sessionFetch: async (url, options) => { fired.push({ url, ...options }); return answer(); },
    // Servidor mode: a fake Docker (docker() says what the container prints), real git, a local origin.
    runnerSpawn: (command, args, options) => fakeDocker.spawn(command, args, options),
    runnerExec: (command, args, options) => (command === 'docker' ? Promise.resolve('') : claudeRunner.run(command, args, options)),
    runnerCloneUrl: () => origin,
    runnerGitToken: async () => '',
    runPack,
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
  const originHas = (ref) => { try { return git(origin, ['rev-parse', '--verify', '--quiet', ref]); } catch { return ''; } };
  return { base, dataDir, fired, answerWith: (fn) => { answer = fn; }, as: (value) => { role = value; }, root, origin, store, call, write, originHas, asKey: (value) => { viaAccessKey = value; }, task: (id) => store.projects[0].workItems.find((entry) => entry.id === id) };
}

test('the AI writes to a branch; main stays as it was until a person merges', async (t) => {
  const { root, call, originHas, asKey, task } = await server(t);
  const mainBefore = originHas('main');

  let res = await call('POST', '/work-items/witem_aaa111/resolve/apply', {
    files: [{ path: 'src/coupons/validate.js', content: 'module.exports = (code) => code.length === 8;\n' }],
    decisions: [{ decision: 'Usar a SIBS para validar', kind: 'dependencies' }, { decision: 'Chamar validate ao ficheiro', kind: 'design' }],
  });
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual([res.body.change.branch, res.body.change.round, res.body.change.status], ['yourlab/t-aaa111', 1, 'open']);
  assert.equal(task('witem_aaa111').status, 'waiting_review');
  assert.ok(originHas('yourlab/t-aaa111'));
  // The work is not on main; the ADR proposal is (a proposal changes nothing).
  assert.equal(fs.existsSync(path.join(root, 'src/coupons/validate.js')), false);
  assert.notEqual(originHas('main'), mainBefore);
  assert.deepEqual(git(root, ['show', '--name-only', '--format=', 'origin/main']).split('\n'), ['yourlab/decisions/0001-usar-a-sibs-para-validar.md']);

  // The review: what changed. Both choices are an engineer's: listed, and accepted by whoever merges.
  res = await call('GET', '/work-items/witem_aaa111/change');
  assert.deepEqual(res.body.files.map((file) => [file.path, file.status]), [['src/coupons/validate.js', 'novo']]);
  assert.equal(res.body.gate.canMerge, false);
  assert.doesNotMatch(res.body.gate.reasons.join(' '), /decis/);
  assert.deepEqual([res.body.decisions.pending, res.body.decisions.tecnicas.length], [0, 2]);
  assert.equal(res.body.ci.state, 'none');

  // A second round lands on the same branch and reads from it.
  res = await call('POST', '/work-items/witem_aaa111/resolve/apply', { files: [
    { path: 'src/coupons/validate.js', content: 'module.exports = (code) => /^[A-Z0-9]{8}$/.test(code);\n' },
    { path: 'yourlab/sessions/2026-12-17-validar.md', content: SESSION('witem_aaa111', { decisions: 'O ficheiro chama-se validate — é o verbo' }) },
    { path: 'yourlab/workflows/cupoes.md', content: FLOW },
  ] });
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.change.round, 2);
  assert.equal(git(root, ['rev-list', '--count', 'main..yourlab/t-aaa111']), '2');

  // The two rounds, side by side: only what the second one changed.
  res = await call('GET', '/work-items/witem_aaa111/change/rounds?de=1&ate=2');
  assert.equal(res.status, 200, res.body.message);
  const mudou = res.body.files.find((file) => file.path === 'src/coupons/validate.js');
  assert.match(mudou.diff, /- module\.exports = \(code\) => code\.length === 8/);
  assert.equal((await call('GET', '/work-items/witem_aaa111/change/rounds?de=1&ate=9')).status, 404);

  res = await call('GET', '/work-items/witem_aaa111/change');
  assert.deepEqual(res.body.gate, { canMerge: true, reasons: [] });

  assert.equal((await call('GET', '/work-items/witem_aaa111/change')).body.checks.ran.includes('trace'), true);
  // Only a person merges.
  asKey(true);
  assert.equal((await call('POST', '/work-items/witem_aaa111/change/merge')).status, 403);
  asKey(false);
  res = await call('POST', '/work-items/witem_aaa111/change/merge');
  assert.equal(res.status, 200, res.body.message);
  assert.equal(task('witem_aaa111').status, 'completed');
  assert.equal(task('witem_aaa111').change.status, 'merged');
  assert.match(fs.readFileSync(path.join(root, 'src/coupons/validate.js'), 'utf8'), /\[A-Z0-9\]\{8\}/);
  assert.equal(git(root, ['show', 'origin/main:src/coupons/validate.js']), 'module.exports = (code) => /^[A-Z0-9]{8}$/.test(code);');
  assert.equal(originHas('yourlab/t-aaa111'), '');
  assert.match(git(root, ['log', '--format=%s', 'origin/main']), /Juntar: Validar cupão \(aprovado por Rui\)/);
  // Merging was the yes: the choices are ruled with the name of who merged, in the repository too.
  assert.ok(task('witem_aaa111').updates.filter((update) => update.decision).every((update) => update.decision.status === 'accepted'));
  assert.match(git(root, ['show', 'origin/main:yourlab/decisions/0001-usar-a-sibs-para-validar.md']), /status: aceite[\s\S]*approved_by: Rui/);
});

test('a rule accepted after the Change opened blocks the merge; rejecting closes it with the reason', async (t) => {
  const { root, call, originHas, task } = await server(t);
  let res = await call('POST', '/work-items/witem_bbb222/resolve/apply', { files: [{ path: 'src/coupons/expire.js', content: "const pool = require('../db/pool');\nmodule.exports = pool;\n" }] });
  assert.equal(res.status, 200, res.body.message);

  const adr = 'yourlab/decisions/0001-cupoes-sem-base-de-dados.md';
  const content = format.serializeDecision({ number: 1, title: 'Cupões sem base de dados', status: 'proposed', kind: 'structure', decision: 'Vamos.', checks: ['boundary src/coupons !-> src/db'] });
  assert.equal((await call('PUT', '/workspace/file', { path: adr, content })).status, 200);
  assert.equal((await call('POST', '/workspace/decisions/rule', { path: adr, accepted: true })).status, 200);

  res = await call('POST', '/work-items/witem_bbb222/change/merge');
  assert.equal(res.status, 409);
  assert.match(res.body.message, /Uma verificação falha/);
  assert.equal(res.body.review.checks.results[0].id, 'boundary');

  assert.equal((await call('POST', '/work-items/witem_bbb222/change/reject', {})).status, 400);
  res = await call('POST', '/work-items/witem_bbb222/change/reject', { reason: 'Fala com a base de dados directamente.' });
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual([task('witem_bbb222').status, task('witem_bbb222').change.status, task('witem_bbb222').change.reason], ['ready', 'rejected', 'Fala com a base de dados directamente.']);
  assert.equal(originHas('yourlab/t-bbb222'), '');
  assert.equal(git(root, ['branch', '--list', 'yourlab/t-bbb222']), '');
  assert.equal(fs.existsSync(path.join(root, 'src/coupons/expire.js')), false);
});

test('a running CI holds code back, never a change that is only text; a failed one holds both', async (t) => {
  const changes = require('../lib/changes');
  const real = changes.ci;
  t.after(() => { changes.ci = real; });
  const { call } = await server(t);
  await call('POST', '/work-items/witem_aaa111/resolve/apply', { files: [{ path: 'yourlab/canvas.md', content: '# Canvas\n\n## Caso de negócio\nVender mais.\n' }] });
  await call('POST', '/work-items/witem_bbb222/resolve/apply', { files: [{ path: 'src/coupons/expire.js', content: 'module.exports = 1;\n' }] });
  const why = async (id) => (await call('GET', `/work-items/${id}/change`)).body.gate.reasons.join(' ');
  changes.ci = async () => ({ state: 'pending', url: '' });
  assert.equal(await why('witem_aaa111'), '');
  assert.match(await why('witem_bbb222'), /O CI ainda está a correr/);
  changes.ci = async () => ({ state: 'failure', url: '' });
  assert.match(await why('witem_aaa111'), /O CI falhou/);
  assert.equal((await call('POST', '/work-items/witem_bbb222/change/merge')).status, 409);
  changes.ci = async () => ({ state: 'pending', url: '' });
  // Approving is for what was on the screen: another content on the branch is refused, and the new one is read.
  const seen = (await call('GET', '/work-items/witem_aaa111/change')).body.versao;
  assert.match(seen, /^[0-9a-f]{20}$/);
  const other = await call('POST', '/work-items/witem_aaa111/change/merge', { versao: '0'.repeat(20) });
  assert.deepEqual([other.status, other.body.outraVersao, other.body.review.versao], [409, true, seen]);
  const merged = await call('POST', '/work-items/witem_aaa111/change/merge', { versao: seen });
  assert.equal(merged.status, 200, merged.body.message);
});

test('work pushed on a branch by Claude Code becomes the Change; the main branch itself is refused', async (t) => {
  const { origin, call, originHas, task } = await server(t);
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-code-'));
  t.after(() => fs.rmSync(other, { recursive: true, force: true }));
  execFileSync('git', ['clone', '-q', origin, other], { stdio: 'ignore' });
  git(other, ['checkout', '-q', '-b', 'claude/expirar']);
  fs.writeFileSync(path.join(other, 'src/coupons/expire.js'), 'module.exports = () => false;\n');
  fs.mkdirSync(path.join(other, 'yourlab/sessions'));
  fs.writeFileSync(path.join(other, 'yourlab/sessions/2026-12-17-expirar.md'), SESSION('witem_bbb222', { code: '`src/coupons/expire.js` — novo', artefacts: 'Nenhum: o fluxo desenhado já dizia que os cupões expiram' }));
  git(other, ['add', '-A']);
  git(other, ['commit', '-qm', 'expirar']);
  git(other, ['push', '-q', 'origin', 'claude/expirar']);

  assert.equal((await call('POST', '/work-items/witem_bbb222/done', { summary: 'Feito.', branch: 'main' })).status, 400);
  let res = await call('POST', '/work-items/witem_bbb222/done', { summary: 'Expira cupões.', branch: 'claude/expirar' });
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual(res.body.missing, []);
  assert.deepEqual([task('witem_bbb222').status, res.body.change.origin, res.body.change.adopted], ['waiting_review', 'branch', true]);
  res = await call('GET', '/work-items/witem_bbb222/change');
  assert.deepEqual(res.body.files.map((file) => file.path), ['src/coupons/expire.js', 'yourlab/sessions/2026-12-17-expirar.md']);
  assert.equal(res.body.gate.canMerge, true);
  res = await call('POST', '/work-items/witem_bbb222/change/merge');
  assert.equal(res.status, 200, res.body.message);
  assert.equal(git(origin, ['show', 'main:src/coupons/expire.js']), 'module.exports = () => false;');
  assert.equal(originHas('claude/expirar'), '');
});

test('the provider speaks merge, close, delete, compare and CI in its own API', async (t) => {
  const calls = [];
  let answer = () => ({});
  const realFetch = global.fetch;
  global.fetch = async (url, options) => {
    calls.push(`${options.method} ${url.replace('https://api.github.com', '')}`);
    const body = answer(url);
    return { ok: true, status: 200, json: async () => body };
  };
  t.after(() => { global.fetch = realFetch; });
  const client = createGitProviderClient({ provider: 'github', token: 'test-token' });
  await client.mergeChangeRequest('o', 'x', 7, { message: 'Juntar' });
  await client.closeChangeRequest('o', 'x', 7);
  await client.deleteBranch('o', 'x', 'yourlab/t-abc');
  answer = () => ({ files: [{ filename: 'a.js' }] });
  assert.deepEqual(await client.compareFiles('o', 'x', 'main', 'yourlab/t-abc'), ['a.js']);
  assert.deepEqual(calls.slice(0, 4), [
    'PUT /repos/o/x/pulls/7/merge', 'PATCH /repos/o/x/pulls/7', 'DELETE /repos/o/x/git/refs/heads/yourlab/t-abc', 'GET /repos/o/x/compare/main...yourlab%2Ft-abc',
  ]);
  const ci = (runs, status) => { answer = (url) => (url.includes('check-runs') ? { check_runs: runs } : status); return client.ciStatus('o', 'x', 'abc'); };
  assert.equal((await ci([], { total_count: 0 })).state, 'none');
  assert.equal((await ci([{ status: 'completed', conclusion: 'success', html_url: 'u' }], { total_count: 0 })).state, 'success');
  assert.equal((await ci([{ status: 'in_progress' }], { total_count: 1, state: 'success' })).state, 'pending');
  assert.equal((await ci([{ status: 'completed', conclusion: 'success' }], { total_count: 1, state: 'failure' })).state, 'failure');
});

test('deploy safety: a rejected adopted branch stays; a lost worktree resumes from the pushed branch; option-like names are refused', async (t) => {
  const { root, origin, store, call, originHas, task } = await server(t);
  // Option-like or range-like branch names never reach git.
  for (const branch of ['-D', '--upload-pack=x', 'a..b', 'x.lock']) {
    assert.equal((await call('POST', '/work-items/witem_bbb222/done', { summary: 'x', branch })).status, 400, branch);
  }
  // Someone else's branch: rejecting the review keeps their work on the remote.
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-code-'));
  t.after(() => fs.rmSync(other, { recursive: true, force: true }));
  execFileSync('git', ['clone', '-q', origin, other], { stdio: 'ignore' });
  git(other, ['checkout', '-q', '-b', 'claude/rascunho']);
  fs.writeFileSync(path.join(other, 'src/coupons/draft.js'), 'module.exports = 1;\n');
  git(other, ['add', '-A']);
  git(other, ['commit', '-qm', 'draft']);
  git(other, ['push', '-q', 'origin', 'claude/rascunho']);
  assert.equal((await call('POST', '/work-items/witem_bbb222/done', { summary: 'Rascunho.', branch: 'claude/rascunho' })).status, 200);
  assert.equal((await call('POST', '/work-items/witem_bbb222/change/reject', { reason: 'Ainda não.' })).status, 200);
  assert.ok(originHas('claude/rascunho'));
  assert.equal(task('witem_bbb222').change.status, 'rejected');

  // Round 1, then the server loses its worktree and local branch (a new clone): round 2 builds on round 1.
  let res = await call('POST', '/work-items/witem_aaa111/resolve/apply', { files: [{ path: 'src/coupons/a.js', content: 'module.exports = 1;\n' }] });
  assert.equal(res.status, 200, res.body.message);
  const dataDir = path.join(path.dirname(root), 'data');
  fs.rmSync(path.join(dataDir, 'changes'), { recursive: true, force: true });
  git(root, ['worktree', 'prune']);
  git(root, ['branch', '-D', 'yourlab/t-aaa111']);
  res = await call('POST', '/work-items/witem_aaa111/resolve/apply', { files: [{ path: 'src/coupons/b.js', content: 'module.exports = 2;\n' }] });
  assert.equal(res.status, 200, res.body.message);
  assert.equal(git(origin, ['rev-list', '--count', 'main..yourlab/t-aaa111']), '2');
  assert.deepEqual(git(origin, ['ls-tree', '--name-only', 'yourlab/t-aaa111', 'src/coupons/']).split('\n').sort(), ['src/coupons/a.js', 'src/coupons/b.js', 'src/coupons/index.js']);
  assert.ok(store);
});

/* ------------------------------------------------------------ the master rule (lib/trace.js) */

const SESSION = (task, patch = {}) => `---\ntask: ${task}\ndate: 2026-12-17\n---\n\n# Sessão\n\n## Pedido\nValidar.\n\n## Código\n- ${patch.code || '`src/coupons/validate.js` — novo'}\n\n## Artefactos\n- ${patch.artefacts || 'yourlab/workflows/cupoes.md — passo novo'}\n\n## Decisões\n- ${patch.decisions || 'Nenhuma'}\n\n## Requisitos\n- Nenhum\n\n## Testes\n- Não corridos: não há\n`;
const FLOW = '# Cupões\n- Código: src/coupons\n1. Validar o cupão.\n2. Dizer se serve.\n';

test('the master rule: code without its artefacts does not merge, and Claude is told what is missing', async (t) => {
  const { call, task } = await server(t);
  const id = 'witem_aaa111';
  const code = { path: 'src/coupons/validate.js', content: 'module.exports = 1;\n' };
  let res = await call('GET', `/work-items/${id}/context`);
  assert.match(res.body.masterRule, /concluir_tarefa com `testes`/);
  assert.equal(res.body.session, undefined, 'no session file to fill in');

  res = await call('POST', `/work-items/${id}/resolve/apply`, { files: [code], decisions: [{ decision: 'Oito letras', kind: 'design' }] });
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual(res.body.missing.map((entry) => entry.slice(0, 30)), ['O código mudou e nenhum artefa', 'Diga em concluir_tarefa (teste']);
  const update = task(id).updates.find((entry) => entry.decision?.proposal === 'Oito letras');
  Object.assign(update.decision, { status: 'accepted', decidedBy: 'u1' });
  res = await call('POST', `/work-items/${id}/change/merge`);
  assert.equal(res.status, 409);
  assert.match(res.body.message, /regra-mestra/);

  // concluir_tarefa without a branch, after escrever_ficheiros: the record goes on the task, which stays in review.
  res = await call('POST', `/work-items/${id}/done`, { summary: 'Valida cupões.', tests: '- node --test — 3 passam' });
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual(res.body.missing.map((entry) => entry.slice(0, 30)), ['O código mudou e nenhum artefa']);
  assert.deepEqual([task(id).status, task(id).change.record.tests], ['waiting_review', ['node --test — 3 passam']]);
  assert.deepEqual((await call('GET', `/work-items/${id}/change`)).body.tests, ['node --test — 3 passam']);

  // The artefact on the same branch, in the next round: the record stays, and it merges.
  res = await call('POST', `/work-items/${id}/resolve/apply`, { files: [{ path: 'yourlab/workflows/cupoes.md', content: FLOW }] });
  assert.deepEqual(res.body.missing, []);
  assert.equal((await call('POST', `/work-items/${id}/change/merge`)).status, 200);
});

test('a change asked for goes back to Claude with the note; a question waits for a person and stays written', async (t) => {
  const { root, call, asKey, task } = await server(t);
  const id = 'witem_aaa111';
  assert.equal((await call('POST', `/work-items/${id}/claude/start`)).status, 409, 'only a queued task starts');
  await call('POST', `/work-items/${id}/claude`, {});
  assert.equal((await call('POST', `/work-items/${id}/claude/start`)).body.task.status, 'in_progress');

  asKey(true);
  let res = await call('POST', `/work-items/${id}/question`, { question: 'A tarefa é vaga. Que resultado quer?' });
  assert.equal(res.status, 409, 'a vague task is not a reason to stop');
  assert.match(res.body.message, /Não pare por isto.*decisoes.*abrir_questao/);
  assert.notEqual(task(id).status, 'waiting_input');
  asKey(false);
  res = await call('POST', `/work-items/${id}/question`, { question: 'Maiúsculas contam?' });
  assert.deepEqual([res.body.task.status, res.body.task.forClaude], ['waiting_input', false]);
  assert.equal((await call('POST', `/work-items/${id}/question`, { question: 'Outra?' })).status, 409, 'one at a time');
  asKey(true);
  assert.equal((await call('POST', `/work-items/${id}/answer`, { answer: 'Sim' })).status, 403, 'an AI does not answer itself');
  asKey(false);
  res = await call('POST', `/work-items/${id}/answer`, { answer: 'Não, aceite as duas.' });
  assert.deepEqual([res.body.queued, res.body.recorded, res.body.task.status, res.body.task.forClaude], [1, true, 'ready', true]);
  assert.match(fs.readFileSync(path.join(root, 'yourlab/questions.md'), 'utf8'), /## Maiúsculas contam\?[\s\S]*- Resposta: Não, aceite as duas\./);
  assert.deepEqual((await call('GET', `/work-items/${id}/context`)).body.answers, [{ question: 'Maiúsculas contam?', answer: 'Não, aceite as duas.' }]);

  await call('POST', `/work-items/${id}/resolve/apply`, { files: [{ path: 'src/coupons/validate.js', content: 'module.exports = 1;\n' }] });
  assert.deepEqual([task(id).status, task(id).forClaude], ['waiting_review', false], 'delivered: out of the queue');
  assert.equal((await call('POST', `/work-items/${id}/change/revise`, {})).status, 400);
  res = await call('POST', `/work-items/${id}/change/revise`, { note: 'Falta o fim de semana.' });
  assert.equal(res.body.queued, 1);
  assert.equal((await call('GET', '/claude-queue')).body.tasks[0].asked, 'Falta o fim de semana.');
  const context = (await call('GET', `/work-items/${id}/context`)).body.previousRound;
  assert.deepEqual([context.asked, context.round, context.branch], ['Falta o fim de semana.', 1, 'yourlab/t-aaa111']);
  assert.match(context.toFix.join(' '), /nenhum artefacto mudou/);
  assert.match((await call('GET', `/work-items/${id}/change`)).body.gate.reasons.join(' '), /Pediu uma alteração/);
  await call('DELETE', `/work-items/${id}/claude`);
  assert.deepEqual([task(id).status, task(id).change.request], ['waiting_review', ''], 'out of the queue, the request is withdrawn');
  await call('POST', `/work-items/${id}/resolve/apply`, { files: [{ path: 'src/coupons/validate.js', content: 'module.exports = 2;\n' }] });
  assert.deepEqual([task(id).change.round, task(id).change.request], [2, ''], 'the next round answers it');
});

test('Claude stops only with a reason, its options are apart from the text, and «decide» is final', async (t) => {
  const { call, asKey, task } = await server(t);
  const id = 'witem_aaa111';
  await call('POST', `/work-items/${id}/claude`, {});
  await call('POST', `/work-items/${id}/claude/start`);
  asKey(true);
  let res = await call('POST', `/work-items/${id}/question`, { question: 'O ADR 2 diz que não se apagam clientes. O que faço?', options: ['Arquivar em vez de apagar', 'Mudar a decisão'], recommended: 1, reason: 'contraria_decisao' });
  assert.equal(res.status, 200);
  const [asked] = task(id).questions;
  assert.deepEqual([asked.options, asked.recommended, asked.reason], [['Arquivar em vez de apagar', 'Mudar a decisão'], 1, 'contraria_decisao']);
  asKey(false);
  const PerguntaIA = require('../public/nova/pergunta-ia');
  assert.equal((await call('POST', `/work-items/${id}/answer`, { answer: PerguntaIA.SEGUE })).status, 200);
  asKey(true);
  res = await call('POST', `/work-items/${id}/question`, { question: 'E agora?', reason: 'irreversivel' });
  assert.equal(res.status, 409, 'told to decide, it does not ask again');
  // What was typed as one long text comes out as a short question and options to click.
  const p = PerguntaIA.separar('A tarefa não tem critérios. Que resultado quer? A) Rever as specs. B) Escrever uma nova. Recomendo B, porque é mais curto.');
  assert.deepEqual([p.pergunta, p.contexto, p.opcoes, p.recomendada, p.nota], ['Que resultado quer?', 'A tarefa não tem critérios.', ['Rever as specs.', 'Escrever uma nova.'], 1, 'Recomendo B, porque é mais curto.']);
  assert.deepEqual(PerguntaIA.separar('O plano B) falhou. Continuo?').opcoes, []);
});

test('what the rule reads: a new file no block points at, a new table nobody drew, an older branch\'s session file', () => {
  const { checkTrace } = require('../lib/trace');
  const snapshot = format.readWorkspace([{ path: 'yourlab/workflows/cupoes.md', content: FLOW }]);
  const record = { tests: ['node --test — passa'], noArtefacts: 'o fluxo desenhado já o dizia' };
  const said = (files, given = record, task = 't1') => checkTrace({ files, task, snapshot, record: given }).results.filter((entry) => entry.level === 'error').map((entry) => entry.message).join(' | ');
  const sql = { path: 'src/coupons/db.js', before: '', after: 'db.exec(`CREATE TABLE cupao (id TEXT, loja TEXT)`);\n' };
  const diagram = { path: 'yourlab/diagrams/dados.json', before: '', after: JSON.stringify({ schema_version: 1, diagram_type: 'erd', meta: { title: 'D' }, entities: [{ id: 'cupao', label: 'cupao', attributes: [] }], relationships: [] }) };
  assert.match(said([{ path: 'src/avisos/enviar.js', before: '', after: 'x' }, diagram]), /Nenhum bloco de diagrama aponta para este ficheiro novo: src\/avisos\/enviar\.js/);
  assert.match(said([sql]), /tabela «cupao» é nova/);
  assert.equal(said([sql, diagram]), '');
  assert.equal(said([{ path: 'src/avisos/novo.test.js', before: '', after: 'x' }, diagram]), '', 'tests need no block');
  assert.match(said([sql, diagram], { tests: [] }), /testes/);
  assert.match(said([sql], { tests: ['x'] }), /nenhum artefacto mudou/);
  assert.equal(said([diagram], null), '', 'artefacts alone need no record');
  // An older branch's session file still counts, for its own task only.
  const session = { path: 'yourlab/sessions/2026-12-17-x.md', before: '', after: SESSION('t1', { artefacts: 'Nenhum: o fluxo já o dizia' }) };
  assert.equal(said([session, { path: 'src/coupons/x.js', before: '', after: 'x' }], null), '');
  assert.match(said([session, { path: 'src/coupons/x.js', before: '', after: 'x' }], null, 't2'), /testes/);
});

/* ------------------------------------------------------------ Claude sessions (lib/claude-sessions.js) */

const FIRE = 'https://api.anthropic.com/v1/claude_code/routines/trig_0123456789abcdef/fire';
const TOKEN = `sk-ant-oat01-${'x'.repeat(40)}`;

test('«Começar» opens a session for one task; a change and an answer open the next one', async (t) => {
  const { call, asKey, as, fired, task, dataDir, store , origin} = await server(t);
  const id = 'witem_aaa111';
  assert.equal((await call('POST', `/work-items/${id}/claude/run`, {})).body.needsSetup, true);
  // The token goes only to Anthropic's address, is kept encrypted, and never comes back.
  for (const url of ['https://evil.test/v1/claude_code/routines/trig_0123456789abcdef/fire', 'https://api.anthropic.com/v1/claude_code/routines/']) assert.equal((await call('PUT', '/claude-sessions', { url, token: TOKEN })).status, 400, url);
  assert.equal((await call('PUT', '/claude-sessions', { url: FIRE })).status, 400, 'a new trigger needs its token');
  assert.deepEqual((await call('PUT', '/claude-sessions', { url: FIRE, token: TOKEN })).body.ready, true);
  assert.equal((await call('PUT', '/claude-sessions', { url: FIRE })).status, 200, 'the same trigger keeps it');
  const link = await call('GET', '/claude-sessions');
  assert.equal(JSON.stringify([link.body, store]).includes(TOKEN), false);
  assert.equal(fs.readFileSync(path.join(dataDir, 'claude-sessions.secret.json'), 'utf8').includes(TOKEN), false);
  assert.match(link.body.instructions, /routine-fire-payload/);

  as('partner');
  assert.equal((await call('POST', `/work-items/${id}/claude/run`, {})).status, 403, 'a session spends the admin\'s plan');
  as('super_admin');
  asKey(true);
  assert.equal((await call('POST', `/work-items/${id}/claude/run`, {})).status, 403, 'an AI does not open sessions');
  asKey(false);

  let res = await call('POST', `/work-items/${id}/claude/run`, {});
  assert.equal(res.status, 200, res.body.message);
  assert.equal(fired[0].url, FIRE);
  assert.equal(fired[0].headers.Authorization, `Bearer ${TOKEN}`);
  assert.match(JSON.parse(fired[0].body).text, /projeto: p1\ntarefa: witem_aaa111/);
  assert.match(JSON.parse(fired[0].body).text, /carrega as skills yourlab-build, yourlab-diagram/, 'the request names the skills the task needs');
  assert.equal(git(origin, ['show', 'main:.claude/skills/yourlab-build/SKILL.md']), require('../lib/yourlab-skills').repositoryFiles().find((file) => file.path.endsWith('yourlab-build/SKILL.md')).content.trim(), 'the cloud session clones the current skills');
  assert.deepEqual([task(id).runs[0].url, task(id).status, task(id).forClaude], ['https://claude.ai/code/cse_1', 'ready', true]);
  assert.equal((await call('POST', `/work-items/${id}/claude/run`, {})).status, 409, 'not twice');
  assert.deepEqual((await call('GET', '/claude-queue')).body.tasks, [], 'no other Claude takes it');

  assert.equal((await call('POST', `/work-items/${id}/progress`, { step: 'cedo' })).status, 200, 'a session may say where it is before starting');
  await call('POST', `/work-items/${id}/claude/start`);
  assert.ok(task(id).runs[0].startedAt);
  // Progress is kept on the run, in both modes, and the task says what Claude is doing.
  assert.equal((await call('POST', `/work-items/${id}/progress`, {})).status, 400);
  await call('POST', `/work-items/${id}/progress`, { step: 'a correr os testes', note: '214 passaram' });
  assert.deepEqual(task(id).runs[0].progress.map((entry) => entry.step), ['skills', 'cedo', 'a correr os testes']);
  assert.equal(taskState.stateOf(task(id)).next, 'a correr os testes — 214 passaram');
  assert.equal(taskState.stepsOf(task(id))[1].note, 'a correr os testes');
  assert.equal(task(id).updates.some((update) => /testes/.test(update.body || '')), false, 'a step is not news');
  await call('POST', `/work-items/${id}/question`, { question: 'Qual?' });
  res = await call('POST', `/work-items/${id}/answer`, { answer: 'Esta.' });
  assert.deepEqual([res.body.run.url, task(id).runs.map((run) => run.reason)], ['https://claude.ai/code/cse_2', ['start', 'answer']]);
  await call('POST', `/work-items/${id}/resolve/apply`, { files: [{ path: 'src/coupons/validate.js', content: 'module.exports = 1;\n' }] });
  await call('POST', `/work-items/${id}/change/revise`, { note: 'Outra vez.' });
  assert.deepEqual([fired.length, task(id).runs[2].reason], [3, 'revise']);
  assert.equal((await call('POST', `/work-items/${id}/change/revise`, { note: 'E mais.' })).status, 409, 'one session at a time');
  as('partner');
  await call('DELETE', `/work-items/${id}/claude`);
  res = await call('POST', `/work-items/${id}/change/revise`, { note: 'De um parceiro.' });
  assert.deepEqual([res.body.run, fired.length, res.body.queued], [null, 3, 1], 'a partner\'s request waits in the queue');
});

test('a session that does not open says why, on the task, and can be started again', async (t) => {
  const { call, task, answerWith } = await server(t);
  const id = 'witem_bbb222';
  await call('PUT', '/claude-sessions', { url: FIRE, token: TOKEN });
  answerWith(() => new Response('{}', { status: 429, headers: { 'Retry-After': '600' } }));
  let res = await call('POST', `/work-items/${id}/claude/run`, {});
  assert.deepEqual([res.status, task(id).runs[0].error], [502, 'Limite de sessões atingido: tente daqui a 10 min.']);
  answerWith(() => { throw Object.assign(new Error('x'), { name: 'TimeoutError' }); });
  res = await call('POST', `/work-items/${id}/claude/run`, {});
  assert.match(res.body.message, /Veja em claude\.ai\/code se a sessão abriu/);
  answerWith(() => new Response(JSON.stringify({ claude_code_session_id: 'cse_9', claude_code_session_url: 'javascript:alert(1)' }), { status: 200 }));
  res = await call('POST', `/work-items/${id}/claude/run`, {});
  assert.deepEqual([res.status, task(id).runs[2].url, task(id).runs[2].sessionId], [200, '', 'cse_9'], 'only a claude.ai address becomes a link');
});

test('the steps say what the platform knows, and whose word the tests are', () => {
  const { stateOf, stepsOf, producedBy } = require('../public/task-state');
  const now = Date.parse('2026-12-17T12:00:00Z');
  const run = { at: '2026-12-17T11:58:00Z', reason: 'start' };
  const steps = (item, review) => stepsOf(item, review).map((step) => step.state).join(' ');
  const sent = { status: 'ready', forClaude: true, runs: [run] };
  assert.deepEqual([stateOf(sent, now).label, stateOf(sent, now + 20 * 60000).label], ['Enviada ao Claude', 'O Claude não começou']);
  assert.equal(stateOf({ ...sent, runs: [{ ...run, error: 'Limite' }] }, now).label, 'A sessão não abriu');
  assert.equal(steps({ ...sent, status: 'in_progress' }), 'done run todo todo todo todo todo todo');
  const change = { status: 'open', round: 1, paths: ['src/a.js', 'yourlab/diagrams/a.json', 'yourlab/sessions/x.md'] };
  const item = { status: 'waiting_review', forClaude: false, runs: [run], change };
  const review = { checks: { results: [{ id: 'trace', level: 'error' }] }, ci: { state: 'success' }, tests: ['npm test — 12 passam'] };
  assert.equal(steps(item, review), 'done done done fail done done wait todo');
  assert.equal(stepsOf(item, review)[2].note, 'o Claude diz: npm test — 12 passam');
  assert.equal(steps({ ...item, status: 'ready', forClaude: true, change: { ...change, request: 'x' } }, review), 'done run todo todo todo todo todo todo', 'another round starts over');
  assert.equal(steps({ ...item, status: 'completed', change: { ...change, status: 'merged' } }), 'done done done done done done done done');
  assert.deepEqual([producedBy(item).code, producedBy(item).docs, producedBy(item).session], [['src/a.js'], ['yourlab/diagrams/a.json'], ['yourlab/sessions/x.md']]);
  assert.deepEqual(stepsOf({ status: 'planned' }), [], 'a task nobody sent has no run');
});

test('.mcp.json gets the platform and keeps the rest, with no key', () => {
  const { mcpFile } = require('../lib/claude-sessions');
  const made = JSON.parse(mcpFile('{"mcpServers":{"outro":{"command":"x"}},"z":1}', 'https://yourlabpt.com'));
  assert.deepEqual(made, { mcpServers: { outro: { command: 'x' }, 'yourlab-sessao': { type: 'http', url: 'https://yourlabpt.com/api/projects/mcp' } }, z: 1 });
  assert.throws(() => mcpFile('{ nope', 'https://x.pt'), /não é JSON válido/);
});

test('«Testar a ligação» is proved only by the session calling back, from the right repository', async (t) => {
  const { call, asKey, fired, answerWith, root, write, base } = await server(t);
  const state = async () => (await call('GET', '/claude-sessions')).body.connection;
  assert.equal((await state()).state, 'off');
  assert.equal((await call('POST', '/claude-sessions/test')).status, 409);
  await call('PUT', '/claude-sessions', { url: FIRE, token: TOKEN });
  assert.equal((await state()).state, 'untested');
  // No .mcp.json: the session could never answer, so no session is spent on it.
  const unprepared = await call('POST', '/claude-sessions/test');
  assert.deepEqual([unprepared.status, /Preparar o repositório/.test(unprepared.body.message), fired.length], [409, true, 0]);
  write('.mcp.json', JSON.stringify({ mcpServers: { 'yourlab-sessao': { type: 'http', url: 'https://yourlabpt.com/api/projects/mcp' } } }));
  git(root, ['add', '-A']);
  git(root, ['commit', '-qm', 'mcp']);
  git(root, ['push', '-q']);
  await call('POST', '/workspace/sync');
  assert.equal((await call('GET', '/claude-sessions')).body.mcp, false, 'the MCP without the yourlab skills is not ready');
  // «Preparar o repositório» also writes the pinned skills: cloud sessions read them from the clone.
  for (const file of require('../lib/yourlab-skills').repositoryFiles()) write(file.path, file.content);
  git(root, ['add', '-A']);
  git(root, ['commit', '-qm', 'skills']);
  git(root, ['push', '-q']);
  await call('POST', '/workspace/sync');
  assert.equal((await call('GET', '/claude-sessions')).body.mcp, true);
  asKey(true);
  assert.equal((await call('POST', '/claude-sessions/test')).status, 403, 'an AI does not open sessions');
  asKey(false);
  let res = await call('POST', '/claude-sessions/test');
  assert.deepEqual([res.body.connection.state, res.body.connection.url], ['testing', 'https://claude.ai/code/cse_1']);
  const codeSent = () => JSON.parse(fired.at(-1).body).text.match(/teste: (\w+)/)[1];
  assert.equal(JSON.stringify(res.body).includes(codeSent()), false, 'the code goes only to the session');
  assert.equal((await call('POST', '/claude-sessions/test')).status, 409, 'one at a time');
  assert.equal((await call('POST', '/claude-sessions/confirm', { code: 'outro' })).status, 409);
  assert.equal((await call('POST', '/claude-sessions/confirm', {})).status, 400);
  asKey(true);
  await call('POST', '/claude-sessions/confirm', { code: codeSent(), repository: 'http://proxy@127.0.0.1:99/git/alguem/outro.git' });
  asKey(false);
  assert.match((await state()).message, /alguem\/outro/);
  // The request carries what to do: an older paste at claude.ai still works.
  assert.match(JSON.parse(fired.at(-1).body).text, /confirmar_ligacao[\s\S]*\/api\/projects\/claude-sessions\/report/);

  // A session without the MCP says why, with the test's code and no key: the page stops waiting.
  res = await call('POST', '/claude-sessions/test');
  const reportAt = `${base.replace(/\/p1$/, '')}/claude-sessions/report`;
  const report = (body) => fetch(reportAt, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await report({ codigo: 'nao-existe', mcpJson: true, ping: '' })).status, 404);
  assert.equal((await report({ codigo: codeSent(), mcpJson: true, ping: '{"message":"Falta a chave: crie uma"}' })).status, 200);
  assert.deepEqual([(await state()).state, /Network secrets/.test((await state()).message)], ['failed', true]);
  assert.equal((await report({ codigo: codeSent(), mcpJson: false })).status, 404, 'one report per test');

  // «Cancelar» stops a test that is not coming back.
  await call('POST', '/claude-sessions/test');
  assert.equal((await call('POST', '/claude-sessions/test/cancel')).body.connection.state, 'failed');

  answerWith(() => new Response('{}', { status: 401 }));
  res = await call('POST', '/claude-sessions/test');
  assert.deepEqual([res.body.connection.state, /recusou o token/.test(res.body.connection.message)], ['failed', true]);
});

test('what a session without the MCP saw becomes the step to fix', () => {
  const { diagnosis } = require('../lib/claude-sessions');
  assert.match(diagnosis({ mcpJson: false, ping: '' }), /Preparar o repositório/);
  assert.match(diagnosis({ mcpJson: true, ping: '{"jsonrpc":"2.0","id":1,"result":{}}' }), /só este repositório/);
  assert.match(diagnosis({ mcpJson: true, ping: '{"message":"Falta a chave"}' }), /Network secrets/);
  assert.match(diagnosis({ mcpJson: true, ping: 'curl: (56) CONNECT tunnel failed, response 403' }), /Allowed domains/);
});

test('the connection says what to look at when the session never calls back', () => {
  const { connectionOf } = require('../lib/claude-sessions');
  const entry = { trigger: 't', token: 'x', test: { at: '2026-12-17T12:00:00Z' } };
  const at = (minutes) => connectionOf(entry, Date.parse('2026-12-17T12:00:00Z') + minutes * 60000);
  assert.equal(at(2).state, 'testing');
  assert.deepEqual([at(6).state, /três linhas/.test(at(6).message)], ['failed', true]);
  assert.equal(connectionOf({ ...entry, test: { ...entry.test, confirmedAt: 'x' } }).state, 'ok');
});

test('the instructions go with the task, by moment, and an edited one holds from then on', async (t) => {
  const { dataDir } = await server(t);
  const prompts = require('../lib/claude-prompts');
  const registry = require('../lib/prompt-registry');
  assert.equal(prompts.momentOf({}), 'claude-comecar');
  assert.equal(prompts.momentOf({ change: { status: 'open', request: 'x' } }), 'claude-alterar');
  assert.equal(prompts.momentOf({ questions: [{ question: 'a', answer: 'b' }] }), 'claude-resposta');
  assert.equal(prompts.momentOf({ questions: [{ question: 'a', answer: 'b' }], change: { status: 'open', request: 'x' } }), 'claude-alterar');
  assert.match(await prompts.instructionsFor(dataDir, {}), /## Como o Claude trabalha[^]*## Começar uma tarefa/);
  await registry.saveVersion(dataDir, 'claude-comecar', { body: 'Começa sempre por escrever o teste que falha.' });
  const now = await prompts.instructionsFor(dataDir, {});
  assert.match(now, /teste que falha/);
  assert.doesNotMatch(now, /Cria um ramo/);
});

test('«Ver o que o Claude recebe» shows the texts that are sent, with the writing style; the mode stays cloud until the runner exists', async (t) => {
  const { call, store } = await server(t);
  store.projects[0].workItems[0].forClaude = true;
  const preview = (await call('GET', '/claude-preview')).body;
  assert.equal(preview.mode, 'cloud');
  const titles = preview.sections.map((part) => part.title);
  assert.match(titles[0], /claude\.ai/);
  assert.match(titles[1], /Validar cupão/, 'the next task in the queue');
  const all = preview.sections.map((part) => part.text).join('\n');
  assert.match(all, /Como o Claude escreve para si/);
  assert.match(all, /Nunca mais de 15 linhas/);
  assert.match(all, /skill yourlab-build/);

  assert.equal((await call('PUT', '/claude-sessions/mode', { mode: 'local' })).status, 400, 'no runner yet');
  assert.equal((await call('PUT', '/claude-sessions/mode', { mode: 'x' })).status, 400);
  assert.equal((await call('PUT', '/claude-sessions/mode', { mode: 'cloud' })).body.mode, 'cloud');
  await call('PUT', '/claude-sessions', { url: FIRE, token: TOKEN });
  assert.equal((await call('GET', '/claude-sessions')).body.mode, 'cloud', 'saving the trigger keeps the mode');
});

test('a session that started and then says nothing for 45 minutes shows as stopped, with a way to start again', () => {
  const startedAt = '2026-12-18T10:00:00Z';
  const item = { status: 'in_progress', forClaude: true, runs: [{ at: startedAt, startedAt, reason: 'start', progress: [{ at: '2026-12-18T10:20:00Z', step: 'a escrever', note: '' }], lastActivityAt: '2026-12-18T10:20:00Z' }] };
  const at = (minutes) => taskState.stateOf(item, Date.parse('2026-12-18T10:20:00Z') + minutes * 60000);
  assert.deepEqual([at(10).label, at(10).next], ['O Claude está a trabalhar', 'a escrever']);
  assert.deepEqual([at(46).label, at(46).tone], ['O Claude deixou de dar notícias', 'failed']);
});

test('the server stream becomes lines a person reads; its own MCP calls are left to it', () => {
  const tool = (name, input) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } });
  assert.deepEqual(claudeRunner.progressOf(tool('Bash', { command: 'npm test\nmore' })), { step: 'a experimentar se funciona', note: '' });
  assert.deepEqual(claudeRunner.progressOf(tool('Edit', { file_path: '/work/src/a.js' })), { step: 'a escrever', note: 'src/a.js' });
  assert.equal(claudeRunner.progressOf(tool('mcp__yourlab-sessao__ler_tarefa', {})), null);
  assert.equal(claudeRunner.progressOf({ type: 'assistant', message: { content: [{ type: 'text', text: 'olá' }] } }), null);
  // RAM peak, from `docker stats` MemUsage.
  assert.equal(claudeRunner.memMb('172.3MiB / 1.465GiB'), 172);
  assert.equal(claudeRunner.memMb('1.2GiB / 1.465GiB'), 1229);
  assert.equal(claudeRunner.memMb('512kB / 1GB'), 1);
  assert.equal(claudeRunner.memMb(''), 0);
});

test('step 5: the two modes compared from the runs the tasks keep', () => {
  const { runsIn, compare } = require('../../scripts/compare-claude-modes');
  const run = (mode, minutes, extra = {}) => ({ mode, at: '2026-12-18T10:00:00Z', endedAt: new Date(Date.parse('2026-12-18T10:00:00Z') + minutes * 60000).toISOString(), ...extra });
  const projects = [{ name: 'X', workItems: [
    { id: 'a', change: { status: 'merged', round: 2 }, runs: [run('local', 2, { costUsd: 0.2, ramMb: 300 }), run('local', 4, { costUsd: 0.4, ramMb: 500 })] },
    { id: 'b', runs: [run('cloud', 6), run('cloud', 1, { error: 'não abriu' }), { mode: 'cloud', at: '2026-12-18T10:00:00Z' }] },
  ] }];
  const [cloud, local] = compare(runsIn(projects));
  assert.deepEqual(local, { mode: 'Servidor', tasks: 1, runs: 2, minutes: 3, roundsPerTask: 2, costUsd: 0.30000000000000004, ramMbPeak: 500, reviewed: 1, mergedFirstRound: 0, rejected: 0 });
  assert.deepEqual(cloud, { mode: 'Nuvem', tasks: 1, runs: 1, minutes: 6, roundsPerTask: 1, costUsd: null, ramMbPeak: null, reviewed: 0, mergedFirstRound: null, rejected: null }, 'failed and unfinished runs are left out');
});

test('Servidor: «Começar» runs Claude here, in a clone on the task branch; the next round resumes the same session; the platform pushes', async (t) => {
  const { call, task, dataDir, originHas } = await server(t);
  const id = 'witem_aaa111';
  fakeDocker.runs = [];
  fakeDocker.script = ({ work }) => {
    fs.writeFileSync(path.join(work, 'feito.txt'), 'sim\n');
    return [
      { type: 'system', subtype: 'init', session_id: 'sess_1', skills: ['yourlab-build', 'yourlab-diagram', 'other'] },
      { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'yourlab:yourlab-build' } }] } },
      { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Write', input: { file_path: '/work/feito.txt' } }] } },
      { type: 'result', total_cost_usd: 0.42, is_error: false, result: 'Escrevi feito.txt.', session_id: 'sess_1' },
    ];
  };
  const waitFor = async (check) => { for (let i = 0; i < 500 && !check(); i += 1) await new Promise((resolve) => setTimeout(resolve, 20)); assert.ok(check()); };

  assert.equal((await call('PUT', '/claude-sessions/mode', { mode: 'local' })).status, 400, 'not before the server has a login');
  assert.equal((await call('PUT', '/../claude-runner', { token: 'nope' })).status, 400);
  const SERVER_TOKEN = `sk-ant-oat01-${'y'.repeat(40)}`;
  assert.equal((await call('PUT', '/../claude-runner', { token: SERVER_TOKEN })).body.configured, true);
  assert.equal(fs.readFileSync(path.join(dataDir, claudeRunner.FILE_NAME), 'utf8').includes(SERVER_TOKEN), false, 'kept encrypted');
  assert.equal((await call('PUT', '/claude-sessions/mode', { mode: 'local' })).body.ready, true);

  const res = await call('POST', `/work-items/${id}/claude/run`, {});
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.run.mode, 'local');
  await waitFor(() => task(id).status === 'failed');
  const [first] = fakeDocker.runs;
  assert.ok(first.args.includes('--strict-mcp-config'), 'the repository\'s .mcp.json is not the one used');
  assert.equal(first.args.includes('--resume'), false);
  assert.equal(first.args.join(' ').includes(SERVER_TOKEN), false, 'the login goes by environment, not on the command line');
  assert.equal(first.env.CLAUDE_CODE_OAUTH_TOKEN, SERVER_TOKEN);
  assert.match(first.args[first.args.indexOf('-p') + 1], /já no ramo yourlab\/t-aaa111/);
  assert.match(first.args[first.args.indexOf('--append-system-prompt') + 1], /15 linhas/);
  const run = task(id).runs.at(-1);
  assert.deepEqual([run.mode, run.sessionId, run.costUsd, run.skills], ['local', 'sess_1', 0.42, require('../lib/yourlab-skills').version().version]);
  assert.deepEqual(run.progress.map((line) => line.step), ['a preparar', 'a ler a skill', 'terminou'], 'one line per 3 s: the skill, then the end');
  assert.deepEqual([run.skillsUsed, run.skillsAvailable], [['yourlab-build'], ['yourlab-build', 'yourlab-diagram']], 'what Claude had and what it loaded, from the stream');
  assert.match(task(id).updates.at(-1).bodyMarkdown, /sem concluir nem perguntar/, 'a run that stops halfway says so');
  assert.deepEqual(await require('../lib/access-keys').list(dataDir, 'u1'), [], 'the run\'s key is revoked');
  const home = first.args[first.args.indexOf(`${first.work}:/work`) + 2].split(':')[0];
  assert.ok(fs.existsSync(path.join(home, 'skills', 'yourlab-build', 'SKILL.md')), 'the container gets the pinned yourlab skills');

  // concluir_tarefa names the branch: the platform pushes what Claude left in the clone.
  await call('POST', `/work-items/${id}/claude/start`).catch(() => {});
  assert.equal(originHas('refs/heads/yourlab/t-aaa111'), '');
  const done = await call('POST', `/work-items/${id}/done`, { summary: 'Feito.', branch: 'yourlab/t-aaa111' });
  assert.equal(done.status, 200, done.body.message);
  assert.notEqual(originHas('refs/heads/yourlab/t-aaa111'), '', 'pushed by the platform');

  // A change asked for continues the same conversation.
  await call('POST', `/work-items/${id}/change/revise`, { note: 'Outra vez.' });
  await waitFor(() => fakeDocker.runs.length === 2);
  const second = fakeDocker.runs[1].args;
  assert.equal(second[second.indexOf('--resume') + 1], 'sess_1');

  // «Testar» in Servidor mode runs in a clone of the repository: login, Git access and MCP in one go.
  const test = await call('POST', '/claude-sessions/test');
  assert.equal(test.status, 200, test.body.message);
  await waitFor(() => fakeDocker.runs.length === 3);
  assert.ok(fs.existsSync(path.join(fakeDocker.runs[2].work, 'yourlab', 'project.md')), 'the test sees the repository');
});

test('validar: the checks a write would meet, on files not written yet', async (t) => {
  const { call } = await server(t);
  const bad = await call('POST', '/workspace/validate', { files: [
    { path: 'yourlab/diagrams/x.json', content: JSON.stringify({ schema_version: 2, diagram_type: 'workflow', meta: { title: 'X' }, lanes: [{ id: 'a', label: 'A' }], nodes: [{ id: 'n', lane: 'a', col: 0, label: 'N' }], edges: [] }) },
    { path: 'yourlab/decisions/0001-x.md', content: '---\nstatus: aceite\nkind: estrutura\n---\n\n# 0001. X\n\n## Contexto\nC.\n\n## Decisão\nVamos.\n\n## Consequências\nC.\n\n## Conformidade\n- Verificação: manual — ver\n' },
  ] });
  assert.equal(bad.status, 200, bad.body.message);
  assert.equal(bad.body.ok, false);
  assert.match(bad.body.problems.map((entry) => entry.message).join(' | '), /não se consegue desenhar[\s\S]*type/i);
  assert.match(bad.body.problems.map((entry) => `${entry.file} ${entry.message}`).join(' | '), /0001-x\.md/);
  const good = await call('POST', '/workspace/validate', { files: [{ path: 'yourlab/workflows/cupoes.md', content: FLOW }] });
  assert.deepEqual([good.body.ok, good.body.problems.filter((entry) => entry.level === 'error')], [true, []]);
  assert.equal((await call('POST', '/workspace/validate', { files: [] })).status, 400);
});

test('skills at work: ler_tarefa says which, ler_skill serves them and keeps the read, concluir_tarefa reports, a missing one is a line', async (t) => {
  const { call, task } = await server(t);
  const id = 'witem_aaa111';
  const context = (await call('GET', `/work-items/${id}/context`)).body;
  assert.deepEqual(context.skills.use, ['yourlab-build', 'yourlab-diagram'], 'the method, and the artefact it points at (a workflow)');
  assert.match(context.masterRule, /ler_skill/);

  const plain = await call('GET', '/../claude-skills/yourlab:yourlab-spec');
  assert.equal(plain.status, 200);
  assert.match(plain.body.skill, /name: yourlab-spec/);
  assert.match(plain.body.format, /## Requirements/);
  assert.equal((await call('GET', '/../claude-skills/nope')).status, 404);

  // A task's run keeps what was read (ler_skill) and what Claude says it used (concluir_tarefa).
  await call('POST', `/work-items/${id}/claude`, {});
  await call('POST', `/work-items/${id}/claude/start`);
  task(id).runs = [{ at: new Date().toISOString(), reason: 'start', mode: 'cloud' }];
  assert.equal((await call('GET', `/work-items/${id}/skills/yourlab-build`)).status, 200);
  assert.deepEqual(task(id).runs[0].skillsUsed, ['yourlab-build']);
  await call('POST', `/work-items/${id}/resolve/apply`, { files: [{ path: 'yourlab/workflows/cupoes.md', content: FLOW }, { path: 'src/coupons/validate.js', content: 'module.exports = 1;\n' }] });
  await call('POST', `/work-items/${id}/done`, { summary: 'Feito.', tests: 'node --test — passa', skills: ['yourlab:yourlab-spec'] });
  assert.deepEqual(task(id).runs[0].skillsUsed, ['yourlab-build', 'yourlab-spec']);
  assert.deepEqual(task(id).runs[0].skillsMissing, ['yourlab-diagram'], 'a workflow written without the diagram skill');
  assert.match(task(id).runs[0].progress.at(-1).note, /sem a skill yourlab-diagram/);
});

test('«Testar» checks the skills: a session that lacks them is amber, with the fix', () => {
  const { connectionOf } = require('../lib/claude-sessions');
  const entry = (skills) => ({ mode: 'cloud', trigger: 't', token: 'x', test: { at: new Date().toISOString(), confirmedAt: new Date().toISOString(), ...(skills ? { skills } : {}) } });
  assert.equal(connectionOf(entry(require('../lib/yourlab-skills').NAMES)).state, 'ok');
  assert.equal(connectionOf(entry(null)).state, 'ok', 'a test from before skills were asked');
  const partial = connectionOf(entry(['yourlab:yourlab-build']));
  assert.equal(partial.state, 'partial');
  assert.match(partial.message, /yourlab-diagram[\s\S]*Preparar o repositório/);
});

test('which skills a task needs: the method, the artefacts it points at, and what its words ask for', () => {
  const { forTask, readSkill } = require('../lib/yourlab-skills');
  assert.deepEqual(forTask({ title: 'Desenhar o fluxo de cancelamento' }), ['yourlab-build', 'yourlab-diagram']);
  assert.deepEqual(forTask({ title: 'Validar datas', paths: ['openspec/specs/marcacoes/spec.md', 'src/a.js'] }), ['yourlab-build', 'yourlab-spec']);
  assert.deepEqual(forTask({ title: 'Corrigir um erro' }), ['yourlab-build']);
  assert.equal(readSkill('yourlab-build').format, '', 'the method has no format of its own');
  assert.equal(readSkill('../etc'), null);
});

test('Servidor: the project\'s run settings (model, effort, turns, minutes) reach `claude -p` and stay on the run', async (t) => {
  const { call, task } = await server(t);
  const id = 'witem_aaa111';
  fakeDocker.runs = [];
  fakeDocker.script = () => [{ type: 'result', total_cost_usd: 0.1, is_error: false, result: 'ok', session_id: 's' }];
  const waitFor = async (check) => { for (let i = 0; i < 500 && !check(); i += 1) await new Promise((resolve) => setTimeout(resolve, 20)); assert.ok(check()); };
  await call('PUT', '/../claude-runner', { token: `sk-ant-oat01-${'y'.repeat(40)}` });
  await call('PUT', '/claude-sessions/mode', { mode: 'local' });

  // Defaults: no --model / --effort, 80 turns.
  assert.deepEqual((await call('GET', '/claude-sessions')).body.run, { model: '', effort: '', turns: 80, minutes: 30 });
  for (const bad of [{ model: 'gpt' }, { effort: 'huge' }, { turns: 5 }, { turns: 201 }, { minutes: 90 }, { turns: 12.5 }]) {
    assert.equal((await call('PUT', '/claude-sessions/run', bad)).status, 400, JSON.stringify(bad));
  }
  const saved = await call('PUT', '/claude-sessions/run', { model: 'opus', effort: 'high', turns: 120, minutes: 45 });
  assert.equal(saved.status, 200, saved.body.message);
  assert.deepEqual(saved.body.run, { model: 'opus', effort: 'high', turns: 120, minutes: 45 });
  assert.equal((await call('PUT', '/claude-sessions/mode', { mode: 'local' })).body.run.model, 'opus', 'changing mode keeps them');

  await call('POST', `/work-items/${id}/claude/run`, {});
  await waitFor(() => fakeDocker.runs.length === 1 && task(id).runs.at(-1)?.costUsd);
  const { args } = fakeDocker.runs[0];
  const flag = (name) => args[args.indexOf(name) + 1];
  assert.deepEqual([flag('--model'), flag('--effort'), flag('--max-turns')], ['opus', 'high', '120']);
  assert.deepEqual(task(id).runs.at(-1).settings, { model: 'opus', effort: 'high', turns: 120, minutes: 45 });
});

test('a canvas change: which AI can do it, the server used without setting up the project, and rounds that follow each other', async (t) => {
  const { call, asKey, as, task, origin, fired, store } = await server(t);
  const id = 'witem_aaa111';
  task(id).sourceRefs.push({ type: 'canvas', id: 'case' });
  assert.equal(workItems.toSlimCards(store.projects[0].workItems)[0].canvasBox, 'case');

  let res = await call('GET', '/ai-engines');
  assert.deepEqual([res.body.deepinfra.ready, res.body.servidor.ready, res.body.servidor.setup], [false, false, true]);
  assert.match(res.body.deepinfra.missing, /chave da DeepInfra/);
  assert.equal((await call('POST', `/work-items/${id}/claude/run`, { onde: 'local' })).status, 409, 'no Claude login on the server yet');

  // The first round, from the small model: the review carries both versions, to show the box as it was and as it would be.
  const file = 'yourlab/canvas.md';
  const first = '# Canvas\n\n## Caso de negócio\nVender cupões.\n';
  res = await call('POST', `/work-items/${id}/resolve/apply`, { files: [{ path: file, content: first }], decisions: [] });
  assert.equal(res.status, 200, res.body.message);
  res = await call('GET', `/work-items/${id}/change`);
  assert.deepEqual([res.body.files[0].before, res.body.files[0].after], ['', first]);

  await call('PUT', '/../claude-runner', { token: `sk-ant-oat01-${'y'.repeat(40)}` });
  assert.equal((await call('GET', '/ai-engines')).body.servidor.ready, true);
  as('partner');
  assert.match((await call('GET', '/ai-engines')).body.servidor.missing, /administrador/);
  as('super_admin');

  // The next one from Claude on the server: the project was never set to it, and round 1 is where it starts.
  fakeDocker.runs = [];
  let seen = '';
  fakeDocker.script = ({ work }) => {
    seen = fs.readFileSync(path.join(work, file), 'utf8');
    fs.writeFileSync(path.join(work, file), first.replace('Vender', 'Oferecer'));
    return [{ type: 'result', total_cost_usd: 0.1, is_error: false, result: 'ok', session_id: 's' }];
  };
  res = await call('POST', `/work-items/${id}/change/revise`, { note: 'Oferecer, e não vender.', onde: 'local' });
  assert.equal(res.body.run?.mode, 'local', res.body.message || res.body.run?.error);
  for (let i = 0; i < 500 && !task(id).runs.at(-1)?.costUsd; i += 1) await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(seen, first, 'Claude starts from round 1, not from main');
  assert.equal(fired.length, 0, 'nothing went to the cloud');
  asKey(true);
  res = await call('POST', `/work-items/${id}/done`, { summary: 'Mudei a frase.', branch: task(id).change.branch, tests: 'não se aplica' });
  asKey(false);
  assert.equal(res.status, 200, res.body.message);
  assert.equal(git(origin, ['rev-list', '--count', `main..${task(id).change.branch}`]), '2', 'round 1 is kept under round 2');
  // The list says which round it is: a page that shows round 1 knows it is no longer the one to approve.
  assert.equal(workItems.toSlimCards(store.projects[0].workItems).find((card) => card.id === id).change.round, 2);
  res = await call('GET', `/work-items/${id}/change`);
  assert.match(res.body.files[0].after, /Oferecer cupões/);
  res = await call('POST', `/work-items/${id}/change/merge`);
  assert.equal(res.status, 200, res.body.message);
  assert.match(git(origin, ['show', `main:${file}`]), /Oferecer cupões/);
});

const changes = require('../lib/changes');
const juntar = require('../lib/packs-juntar');
const { blocksOf, askFor } = require('../lib/change-blocks');

/** Someone else's work, straight on the main branch of the repository, from another clone. */
function pushToMain(origin, dir, files) {
  const other = path.join(dir, `other-${Math.random().toString(36).slice(2)}`);
  execFileSync('git', ['clone', '-q', origin, other], { stdio: 'ignore' });
  for (const [file, content] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(other, file)), { recursive: true }); fs.writeFileSync(path.join(other, file), content); }
  git(other, ['add', '-A']);
  git(other, ['commit', '-qm', 'someone else']);
  git(other, ['push', '-q', 'origin', 'main']);
  return other;
}
const propose = (call, task, files) => call('POST', `/work-items/${task}/resolve/apply`, { files: Object.entries(files).map(([file, content]) => ({ path: file, content })) });
const CUPOES = 'yourlab/workflows/cupoes.md';
const WITH_CODE = { [CUPOES]: '# Cupões\n- Código: src/coupons\n1. Validar o cupão, com oito letras.\n' };

test('a conflict in code is seen before anyone clicks, and one request sends it to Claude with what to do', async (t) => {
  const { root, origin, call, task } = await server(t);
  assert.equal((await propose(call, 'witem_aaa111', { 'src/coupons/index.js': 'module.exports = { valid: 8 };\n', ...WITH_CODE })).status, 200);
  pushToMain(origin, path.dirname(root), { 'src/coupons/index.js': 'module.exports = { expires: true };\n' });

  let res = await call('GET', '/work-items/witem_aaa111/change');
  assert.equal(res.body.gate.canMerge, false);
  const block = res.body.blocks.find((entry) => entry.kind === 'conflito');
  assert.deepEqual([block.who, block.files], ['ia', ['src/coupons/index.js']]);
  assert.match(res.body.ask, /git merge origin\/main/);
  assert.match(res.body.ask, /src\/coupons\/index\.js/);

  const refused = await call('POST', '/work-items/witem_aaa111/change/merge', {});
  assert.equal(refused.status, 409);
  assert.ok(refused.body.review.blocks.length, 'a refusal always comes with its way out');

  res = await call('POST', '/work-items/witem_aaa111/change/desbloquear', { note: 'O prazo é o mais importante.' });
  assert.equal(res.status, 200, res.body.message);
  const after = task('witem_aaa111');
  assert.equal(after.forClaude, true);
  assert.match(after.change.request, /git merge origin\/main[\s\S]*A pessoa acrescentou: O prazo é o mais importante\./);
  assert.equal(after.change.desbloqueios, 1);
  // What Claude reads says the same.
  const context = await call('GET', '/work-items/witem_aaa111/context');
  assert.match(context.body.previousRound.asked, /git merge origin\/main/);
});

test('Claude is told about a conflict when it delivers, not a person when they merge', async (t) => {
  const { root, origin, call } = await server(t);
  const other = pushToMain(origin, path.dirname(root), {  'README.md': 'x\n' });
  git(other, ['checkout', '-q', '-b', 'claude/x']);
  fs.writeFileSync(path.join(other, 'src/coupons/index.js'), 'module.exports = { a: 1 };\n');
  git(other, ['commit', '-qam', 'work']);
  git(other, ['push', '-q', 'origin', 'claude/x']);
  pushToMain(origin, path.dirname(root), { 'src/coupons/index.js': 'module.exports = { b: 2 };\n' });
  let res = await call('POST', '/work-items/witem_aaa111/done', { summary: 'feito', branch: 'claude/x' });
  assert.ok(res.body.missing.some((line) => /conflitos com main em src\/coupons\/index\.js/.test(line)), JSON.stringify(res.body.missing));
  // It brings main in and delivers again: the conflict is gone, and only its own files are shown.
  git(other, ['fetch', '-q', 'origin']);
  try { git(other, ['merge', 'origin/main']); } catch { /* the conflict */ }
  fs.writeFileSync(path.join(other, 'src/coupons/index.js'), 'module.exports = { a: 1, b: 2 };\n');
  git(other, ['commit', '-qam', 'main brought in']);
  git(other, ['push', '-q', 'origin', 'claude/x']);
  res = await call('POST', '/work-items/witem_aaa111/done', { summary: 'feito', branch: 'claude/x' });
  assert.equal(res.body.missing.some((line) => /conflitos/.test(line)), false);
  const review = await call('GET', '/work-items/witem_aaa111/change');
  assert.deepEqual(review.body.files.map((file) => file.path), ['src/coupons/index.js']);
  assert.equal(review.body.blocks.some((entry) => entry.kind === 'conflito'), false);
});

test('two versions of a document are joined at once by the small AI, and a person still merges', async (t) => {
  const asked = [];
  let duvida = '';
  const runPack = async (id, { input }) => {
    asked.push({ id, input });
    const linhas = [...input.pedacos[0].principal, ...input.pedacos[0].ramo.filter((line) => !input.pedacos[0].principal.includes(line))];
    return { result: juntar.juntarVersoes.validate({ pedacos: [{ n: 1, linhas }], mudou: 'Ficaram os dois passos novos.', duvida }, { input }).result };
  };
  const { root, origin, call, originHas, task } = await server(t, { runPack });
  const doc = (step) => `# Cupões\n- Código: src/coupons\n1. Validar o cupão.\n2. ${step}\n`;
  await propose(call, 'witem_aaa111', { [CUPOES]: doc('Recusar um cupão gasto.') });
  pushToMain(origin, path.dirname(root), { [CUPOES]: doc('Avisar quem o deu.') });

  const mainBefore = originHas('main');
  let res = await call('POST', '/work-items/witem_aaa111/change/desbloquear', {});
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual([res.body.resolvido, res.body.disse], [true, ['Ficaram os dois passos novos.']]);
  assert.equal(asked[0].id, 'juntar_versoes');
  assert.equal(JSON.stringify(asked[0].input).includes('Código: src/coupons'), true, 'the lines above, to place the piece');
  assert.equal(originHas('main'), mainBefore, 'nothing enters the project by itself');
  assert.equal(task('witem_aaa111').status, 'waiting_review');
  assert.equal(res.body.review.gate.canMerge, true, res.body.review.gate.reasons.join(' '));

  res = await call('POST', '/work-items/witem_aaa111/change/merge', {});
  assert.equal(res.status, 200, res.body.message);
  const merged = git(origin, ['show', `main:${CUPOES}`]);
  assert.match(merged, /Avisar quem o deu\.[\s\S]*Recusar um cupão gasto\./);
  assert.doesNotMatch(merged, /<<<<|>>>>|\|\|\|\|/);

  // Not sure: nothing is written, and Claude gets it, with what the small one said.
  duvida = 'O passo 2 é avisar ou recusar?';
  await propose(call, 'witem_bbb222', { [CUPOES]: `${merged}\n`.replace('Avisar quem o deu.', 'Avisar a loja.') });
  const branchBefore = originHas('yourlab/t-bbb222');
  pushToMain(origin, path.dirname(root), { [CUPOES]: `${merged}\n`.replace('Avisar quem o deu.', 'Avisar o cliente.') });
  res = await call('POST', '/work-items/witem_bbb222/change/desbloquear', {});
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.resolvido, undefined);
  assert.equal(originHas('yourlab/t-bbb222'), branchBefore);
  assert.match(task('witem_bbb222').change.request, /avisar ou recusar\?/);
});

test('a server copy with loose files, or that went its own way, does not stop a merge', async (t) => {
  const { root, origin, call, originHas } = await server(t);
  await propose(call, 'witem_aaa111', WITH_CODE);
  pushToMain(origin, path.dirname(root), { 'README.md': 'novo\n' });
  // A commit that never left the server, and a file nobody saved.
  fs.writeFileSync(path.join(root, 'solto.txt'), 'commit por enviar\n');
  git(root, ['add', 'solto.txt']);
  git(root, ['commit', '-qm', 'por enviar']);
  fs.writeFileSync(path.join(root, 'src/db/pool.js'), 'a meio\n');
  const res = await call('POST', '/work-items/witem_aaa111/change/merge', {});
  assert.equal(res.status, 200, res.body.message);
  assert.match(git(origin, ['show', `main:${CUPOES}`]), /com oito letras/);
  assert.equal(originHas('yourlab/t-aaa111'), '');
  assert.equal(fs.readFileSync(path.join(root, 'src/db/pool.js'), 'utf8'), 'a meio\n', 'what was loose stays as it was');
  assert.match(res.body.aviso, /não ficou em dia/);
  assert.equal(fs.readdirSync(path.join(path.dirname(root), 'data', 'changes')).some((name) => name.startsWith('tmp-')), false);
});

test('a merge the repository refuses is kept, said, and can be tried again', async (t) => {
  const { origin, call, task } = await server(t);
  await propose(call, 'witem_aaa111', WITH_CODE);
  const hook = path.join(origin, 'hooks', 'pre-receive');
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  fs.writeFileSync(hook, '#!/bin/sh\necho "error: GH006: Protected branch update failed" >&2\nexit 1\n', { mode: 0o755 });
  let res = await call('POST', '/work-items/witem_aaa111/change/merge', {});
  assert.equal(res.status, 409);
  assert.equal(task('witem_aaa111').status, 'waiting_review');
  const [first] = res.body.review.blocks;
  assert.deepEqual([first.kind, first.who, first.stops, res.body.review.gate.canMerge], ['juntar-protegido', 'pessoa', false, true]);
  // Still there when the page is opened again.
  assert.equal((await call('GET', '/work-items/witem_aaa111/change')).body.blocks[0].kind, 'juntar-protegido');
  fs.rmSync(hook);
  res = await call('POST', '/work-items/witem_aaa111/change/merge', {});
  assert.equal(res.status, 200, res.body.message);
  assert.equal(task('witem_aaa111').change.tentativa, null);
});

test('merged by hand on the repository: the task only has to be closed', async (t) => {
  const { root, origin, call, task } = await server(t);
  await propose(call, 'witem_aaa111', { 'src/coupons/validate.js': 'module.exports = 1;\n', ...WITH_CODE });
  const other = pushToMain(origin, path.dirname(root), { 'README.md': 'x\n' });
  git(other, ['merge', '-q', '-m', 'by hand', 'origin/yourlab/t-aaa111']);
  git(other, ['push', '-q', 'origin', 'main']);
  let res = await call('GET', '/work-items/witem_aaa111/change');
  assert.deepEqual([res.body.gate.canMerge, res.body.blocks.map((entry) => entry.kind)], [true, ['juntada-fora']]);
  res = await call('POST', '/work-items/witem_aaa111/change/merge', {});
  assert.equal(res.status, 200, res.body.message);
  assert.equal(task('witem_aaa111').status, 'completed');
});

test('through the provider: another way to merge, a closed request, a branch behind, and a request it cannot take', async () => {
  const change = { branch: 'b', base: 'main', pr: { number: 7 }, headSha: 'x', adopted: true };
  const repository = { owner: 'o', name: 'x', defaultBranch: 'main' };
  const said = [];
  const run = (over) => changes.merge({ dataDir: os.tmpdir(), repository, change, message: 'm', remoteClient: async () => ({ deleteBranch: async () => {}, changeRequest: async () => ({ state: 'open' }), ...over }) });
  const fails = (text) => async () => { throw new Error(text); };
  const kind = (over) => run(over).then(() => 'ok', (error) => error.kind);
  await run({ mergeChangeRequest: async (o, n, number, { method }) => { said.push(method); if (method === 'merge') throw new Error('GitHub: Merge commits are not allowed on this repository.'); return { sha: 's' }; } });
  assert.deepEqual(said, ['merge', 'squash']);
  assert.equal(await kind({ mergeChangeRequest: fails('GitHub: Pull Request is not mergeable') }), 'conflito');
  assert.equal(await kind({ mergeChangeRequest: fails('GitHub: At least 1 approving review is required by reviewers with write access.') }), 'protegido');
  assert.equal(await kind({ mergeChangeRequest: fails('Sem permissao (403): Resource not accessible by personal access token') }), 'acesso');
  assert.equal(await kind({ mergeChangeRequest: fails('GitHub: Head branch is out of date'), updateChangeRequest: async () => ({}) }), 'actualizado');
  assert.equal(await kind({ mergeChangeRequest: fails('O fornecedor Git nao respondeu a tempo.') }), 'rede');
  assert.equal((await run({ changeRequest: async () => ({ state: 'merged', sha: 'feito' }) })).sha, 'feito');
  let tries = 0;
  await run({ mergeChangeRequest: async () => { tries += 1; if (tries === 1) throw new Error('GitHub: Base branch was modified. Review and try the merge again.'); return {}; } });
  assert.equal(tries, 2);
  let opened = 0;
  await run({ changeRequest: async () => ({ state: 'closed' }), createChangeRequest: async () => { opened += 1; return { number: 9 }; }, mergeChangeRequest: async (o, n, number) => { assert.equal(number, 9); return {}; } });
  assert.equal(opened, 1);
});

test('nothing in the way is a dead end: each block says who moves it, and what the AI takes has a request', () => {
  const change = { status: 'open', branch: 'b', base: 'main', headSha: 's', roundAt: '' };
  const facts = [
    { changed: 0 }, { changed: 1, situation: { conflict: 'yes', files: [] } }, { changed: 1, errors: [{ id: 'boundary', file: 'a.js', message: 'x' }] },
    { changed: 1, errors: [{ id: 'trace', message: 'falta o desenho' }] }, { changed: 1, ci: { state: 'failure', url: 'u' } }, { changed: 1, ci: { state: 'pending' }, waitsForCi: true },
    { changed: 1, pending: 2 }, { changed: 1, rejected: ['Usar X'] },
    ...['conflito', 'protegido', 'acesso', 'rede', 'mudou', 'actualizado', 'outro', 'nunca visto'].map((kind) => ({ changed: 1, change: { ...change, tentativa: { kind, message: 'm', sha: 's' } } })),
  ];
  for (const fact of facts) {
    const blocks = blocksOf({ change, ...fact });
    assert.equal(blocks.length, 1, JSON.stringify(fact));
    const [block] = blocks;
    assert.ok(['ia', 'pessoa', 'esperar', 'definicoes', 'tentar'].includes(block.who), block.kind);
    assert.ok(block.title && block.text, block.kind);
    if (block.who === 'ia') assert.ok(askFor(blocks, change).length > 60, block.kind);
  }
  // A refused try is forgotten as soon as the branch is another one.
  assert.deepEqual(blocksOf({ changed: 1, change: { ...change, headSha: 'novo', tentativa: { kind: 'rede', sha: 's' } } }), []);
});

const nova = require('../lib/nova');
const until = async (what, ms = 20000) => { const end = Date.now() + ms; for (;;) { const v = await what(); if (v) return v; if (Date.now() > end) throw new Error('never happened'); await new Promise((ok) => setTimeout(ok, 60)); } };

test('building goes on by itself: one piece, its review, the next one; and it says why when it cannot', async (t) => {
  const { fired, store, call, task, as, asKey, origin, root, write, answerWith } = await server(t);
  const project = store.projects[0];
  const build = () => nova.ler(project).construcao;
  const [a, b] = ['witem_aaa111', 'witem_bbb222'];
  project.workItems = project.workItems.map((item) => (item.id === b ? { ...item, dependencyTaskIds: [a] } : item));
  // Nothing linked: said before anything starts.
  let res = await call('POST', '/nova/construcao', { accao: 'comecar', tarefas: [a, b], motivo: 'É um ensaio.' });
  assert.deepEqual([res.status, res.body.falta], [409, 'claude']);
  await call('PUT', '/claude-sessions', { url: FIRE, token: TOKEN });
  asKey(true); assert.equal((await call('POST', '/nova/construcao', { accao: 'comecar', tarefas: [a] })).status, 403); asKey(false);
  as('partner'); assert.equal((await call('POST', '/nova/construcao', { accao: 'comecar', tarefas: [a] })).status, 403); as('super_admin');

  const before = fired.length;
  res = await call('POST', '/nova/construcao', { accao: 'comecar', tarefas: [a, b] });
  assert.match(build().porque, /ainda por dizer/, 'what is not decided is kept, and nobody has to write why');
  assert.equal(res.status, 200, res.body.message);
  assert.equal(fired.length, before + 1, 'one session, for the first piece');
  assert.equal(task(a).forClaude, true);
  assert.equal(task(b).forClaude, false);

  // It delivers without its document: the building asks for it before any person looks.
  const ramo = (files) => { git(root, ['fetch', '-q', 'origin']); try { git(root, ['checkout', '-q', '-B', 'claude/a', 'origin/claude/a']); } catch { git(root, ['checkout', '-q', '-B', 'claude/a', 'origin/main']); } for (const [f, c] of Object.entries(files)) write(f, c); git(root, ['add', '-A']); git(root, ['commit', '-qm', 'x']); git(root, ['push', '-q', 'origin', 'claude/a']); git(root, ['checkout', '-q', 'main']); };
  ramo({ 'src/coupons/validate.js': 'module.exports = (c) => c.length === 8;\n' });
  await call('POST', `/work-items/${a}/done`, { summary: 'feito', branch: 'claude/a' });
  await until(() => task(a).change?.request);
  assert.match(task(a).change.request, /Faltam estes artefactos/);
  await until(() => fired.length === before + 2);
  assert.equal(task(b).forClaude, false, 'what depends on it waits');

  // Now whole: it waits for the person, and only the person merges.
  ramo({ 'src/coupons/validate.test.js': 'require("node:assert").ok(true);\n', [CUPOES]: '# Cupões\n- Código: src/coupons\n1. Validar o cupão, com oito letras.\n' });
  await call('POST', `/work-items/${a}/done`, { summary: 'feito', branch: 'claude/a', tests: 'node --test: 1 passou' });
  await new Promise((ok) => setTimeout(ok, 1500));
  const review = await call('GET', `/work-items/${a}/change`);
  assert.equal(review.body.gate.canMerge, true, review.body.gate.reasons.join(' '));
  assert.equal(task(a).status, 'waiting_review');
  assert.equal(task(b).forClaude, false);
  answerWith(() => new Response(JSON.stringify({ error: { message: 'x' } }), { status: 429 }));
  res = await call('POST', `/work-items/${a}/change/merge`, {});
  assert.equal(res.status, 200, res.body.message);
  // The next one starts by itself; the session does not open, and the building says so and stops.
  await until(() => build().estado === 'parada');
  assert.match(build().motivo, /Limite de sessões/);
  await until(() => task(b).runs.length === 1);
});

test('the application of a change opens from its branch, with a ticket, and never as the platform', async (t) => {
  const { base, call, origin, root } = await server(t);
  const other = pushToMain(origin, path.dirname(root), { 'README.md': 'x\n' });
  git(other, ['checkout', '-q', '-b', 'claude/ver']);
  fs.mkdirSync(path.join(other, 'public'));
  fs.writeFileSync(path.join(other, 'public/index.html'), '<!doctype html><html><head></head><body><h1>Cupões</h1><img src="/logo.png"></body></html>');
  fs.writeFileSync(path.join(other, 'public/.env'), 'SEGREDO=1');
  git(other, ['add', '-A']);
  git(other, ['commit', '-qm', 'page']);
  git(other, ['push', '-q', 'origin', 'claude/ver']);
  await call('POST', '/work-items/witem_aaa111/done', { summary: 'feito', branch: 'claude/ver' });
  let res = await call('POST', '/ver', { tarefa: 'witem_aaa111' });
  assert.equal(res.status, 200, res.body.message);
  const at = `${new URL(base).origin}${res.body.url}`;
  const page = await fetch(at);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /^sandbox (?!.*allow-same-origin)/);
  assert.match(await page.text(), /<h1>Cupões<\/h1><img src="\/api\/projects\/p1\/ver\/[\w-]+\/logo\.png">/);
  assert.equal((await fetch(`${at}.env`)).status, 404);
  assert.equal((await fetch(at, { method: 'POST' })).status, 405);
  assert.equal((await fetch(at.replace(/ver\/[\w-]+/, 'ver/inventado'))).status, 403);
  // The main branch has no page yet: said in words.
  res = await call('POST', '/ver', {});
  assert.deepEqual([res.status, res.body.semPagina], [409, true]);
});

test('before and after: two pages when the page changes, the reason when it cannot, and never the same thing twice', async (t) => {
  const { base, call, origin, root, task } = await server(t);
  const page = (text) => `<!doctype html><html><head></head><body><h1>${text}</h1></body></html>`;
  const other = pushToMain(origin, path.dirname(root), { 'public/index.html': page('Loja'), 'public/ajuda.html': page('Ajuda antiga'), 'lib/conta.py': 'x = 1\n' });
  const branch = (name, file, text) => {
    git(other, ['checkout', '-q', '-B', name, 'main']);
    fs.writeFileSync(path.join(other, file), text);
    git(other, ['commit', '-qam', name]);
    git(other, ['push', '-q', '-f', 'origin', name]);
  };
  const open = async (id, name) => { const res = await call('POST', `/work-items/${id}/done`, { summary: 'feito', branch: name }); assert.equal(res.status, 200, res.body.message); };
  const read = async (url) => (await fetch(`${new URL(base).origin}${url}`)).text();

  // The page the change touches is the one that opens, on both sides.
  branch('claude/ajuda', 'public/ajuda.html', page('Ajuda nova'));
  await open('witem_aaa111', 'claude/ajuda');
  let res = await call('POST', '/work-items/witem_aaa111/change/vista');
  assert.deepEqual([res.status, res.body.tipo, res.body.pagina], [200, 'pagina', 'ajuda.html']);
  assert.match(await read(res.body.antes), /Ajuda antiga/);
  assert.match(await read(res.body.depois), /Ajuda nova/);

  // Nothing the page loads: no two equal frames.
  branch('claude/conta', 'lib/conta.py', 'x = 2\n');
  await open('witem_bbb222', 'claude/conta');
  assert.equal((await call('POST', '/work-items/witem_bbb222/change/vista')).body.tipo, 'igual');

  // A server behind it: said once, with the way to run it.
  git(other, ['checkout', '-q', '-B', 'claude/conta', 'main']);
  fs.writeFileSync(path.join(other, 'package.json'), JSON.stringify({ scripts: { start: 'node server.js' } }));
  git(other, ['add', '-A']);
  git(other, ['commit', '-qm', 'server']);
  git(other, ['push', '-q', '-f', 'origin', 'claude/conta']);
  await call('GET', '/work-items/witem_bbb222/change?novo=1');
  res = await call('POST', '/work-items/witem_bbb222/change/vista');
  assert.deepEqual([res.body.tipo, res.body.servidor, res.body.comando], ['sem', true, 'npm install && npm start']);

  // While the repository's tests run, the page asks only for them.
  assert.deepEqual((await call('GET', '/work-items/witem_aaa111/change/ci')).body, { state: 'none', url: '' });
  task('witem_aaa111').change.status = 'merged';
  assert.equal((await call('GET', '/work-items/witem_aaa111/change/ci')).status, 404);
});

test('the same review is read once for the list and the page; new tests, or asking again, read it anew', async (t) => {
  const changes = require('../lib/changes');
  const real = { files: changes.files, ci: changes.ci };
  t.after(() => Object.assign(changes, real));
  const { call } = await server(t);
  await call('POST', '/work-items/witem_aaa111/resolve/apply', { files: [{ path: 'src/coupons/expire.js', content: 'module.exports = 1;\n' }] });
  let reads = 0;
  changes.files = (...args) => { reads += 1; return real.files(...args); };
  const get = async (q = '') => (await call('GET', `/work-items/witem_aaa111/change${q}`)).body;
  await get();
  await get();
  assert.equal(reads, 1);
  changes.ci = async () => ({ state: 'failure', url: '' });
  assert.equal((await get()).ci.state, 'failure');
  assert.equal(reads, 2);
  await get('?novo=1');
  assert.equal(reads, 3);
});

test('saying no to a choice sends the piece back with what the person wants, in one act, ADR or not', async (t) => {
  const { call, task, asKey, root } = await server(t);
  const id = 'witem_aaa111';
  let res = await call('POST', `/work-items/${id}/resolve/apply`, {
    files: [{ path: 'src/coupons/validate.js', content: 'module.exports = () => true;\n' }],
    decisions: [{ decision: 'O aviso por SMS é simulado', kind: 'interfaces' }, { decision: 'O preço mostra-se sem IVA', kind: 'design', precisa: 'dinheiro', simples: 'Os preços aparecem sem IVA.' }, { decision: 'Usar CommonJS', kind: 'construction' }],
  });
  assert.equal(res.status, 200, res.body.message);
  const de = (texto) => task(id).updates.find((u) => u.decision?.proposal === texto);
  const [sms, iva, cjs] = ['O aviso por SMS é simulado', 'O preço mostra-se sem IVA', 'Usar CommonJS'].map(de);
  assert.ok(sms.decision.adr && cjs.decision.adr && !iva.decision.adr);
  let { decisions } = (await call('GET', `/work-items/${id}/change`)).body;
  assert.deepEqual([decisions.pending, decisions.tecnicas, decisions.porque[iva.id]], [2, [cjs.id], 'Pode custar dinheiro']);
  asKey(true); assert.equal((await call('POST', `/work-items/${id}/escolhas`, { ids: [sms.id], accepted: true })).status, 403); asKey(false);

  // Yes to one that is also an ADR: here, and in the repository, at once.
  res = await call('POST', `/work-items/${id}/escolhas`, { ids: [sms.id], accepted: true });
  assert.equal(res.status, 200, res.body.message);
  assert.equal(de('O aviso por SMS é simulado').decision.status, 'accepted');
  assert.match(git(root, ['show', `origin/main:yourlab/decisions/${git(root, ['ls-tree', '--name-only', 'origin/main:yourlab/decisions']).split('\n').find((f) => f.startsWith(sms.decision.adr))}`]), /status: aceite/);

  // No needs a what-instead, and blocks the merge until the AI did it.
  assert.equal((await call('POST', `/work-items/${id}/escolhas`, { ids: [iva.id], accepted: false })).status, 400);
  res = await call('POST', `/work-items/${id}/escolhas`, { ids: [iva.id], accepted: false, motivo: 'Quero ver o preço com IVA.' });
  assert.equal(res.status, 200, res.body.message);
  assert.match(task(id).change.request, /não quer isto: «O preço mostra-se sem IVA»[\s\S]*Quero ver o preço com IVA/);
  assert.equal((await call('POST', `/work-items/${id}/change/merge`)).status, 409);
  const { naoQuer } = (await call('GET', '/work-items/witem_bbb222/context')).body;
  assert.match(naoQuer.join(' '), /com IVA/, 'the next pieces know it too');
});

test('a piece nobody wants leaves with its branch, and what came after it goes on', async (t) => {
  const { store, call, task, originHas } = await server(t);
  const [project] = store.projects;
  project.workItems = project.workItems.map((item) => (item.id === 'witem_bbb222' ? { ...item, dependencyTaskIds: ['witem_aaa111'] } : item));
  project.nova = nova.normalizar({ construcao: { estado: 'parada', tarefas: ['witem_aaa111', 'witem_bbb222'] }, cobertura: [{ frase: 'Os cupões têm oito letras.', tarefas: ['witem_aaa111'] }] });
  await call('POST', '/work-items/witem_aaa111/resolve/apply', { files: [{ path: 'src/coupons/validate.js', content: 'module.exports = 1;\n' }] });
  assert.ok(originHas('yourlab/t-aaa111'));
  const res = await call('POST', '/work-items/witem_aaa111/largar', { reason: 'Afinal não há cupões.' });
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual([task('witem_aaa111').status, originHas('yourlab/t-aaa111'), task('witem_bbb222').dependencyTaskIds], ['cancelled', '', []]);
  const n = nova.ler(project);
  assert.deepEqual([n.construcao.tarefas, n.cobertura[0].fica], [['witem_bbb222'], 'depois']);
});

test('a question about git never reaches a person; an address to show the application is made and closed by one', async (t) => {
  const { base, call, asKey, origin, root, store } = await server(t);
  asKey(true);
  const git1 = await call('POST', '/work-items/witem_aaa111/question', { question: 'O ramo tem conflitos com main. Posso fazer git merge?', reason: 'sem_acesso' });
  assert.deepEqual([git1.status, /não sabe responder a isto/.test(git1.body.message)], [409, true]);
  assert.equal((await call('POST', '/montra', {})).status, 403);
  asKey(false);
  const other = pushToMain(origin, path.dirname(root), { 'public/index.html': '<!doctype html><html><head></head><body><h1>Loja</h1></body></html>' });
  assert.ok(other);
  git(root, ['fetch', '-q', 'origin']);
  const { url } = (await call('POST', '/montra', {})).body;
  const at = `${new URL(base).origin}${url}`;
  assert.match(await (await fetch(at)).text(), /sandbox/);
  const page = await fetch(`${at}app/`);
  assert.match(page.headers.get('content-security-policy'), /^sandbox (?!.*allow-same-origin)/);
  assert.match(await page.text(), /<h1>Loja/);
  store.projects[0].status = 'arquivado';
  assert.equal((await fetch(at)).status, 404, 'archived: nobody sees it from outside');
  store.projects[0].status = 'active';
  await call('POST', '/montra', { ligar: false });
  assert.equal((await fetch(at)).status, 404);
  const zip = await fetch(`${base}/descarregar`);
  assert.deepEqual([zip.status, zip.headers.get('content-type')], [200, 'application/zip']);
});
