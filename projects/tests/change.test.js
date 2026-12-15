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
const { registerWorkspaceRoutes } = require('../lib/workspace-routes');
const { createGitProviderClient } = require('../lib/git-provider-client');

const ID = { 'user.name': 't', 'user.email': 't@example.test' };
function git(root, args) { return execFileSync('git', ['-c', `user.name=${ID['user.name']}`, '-c', `user.email=${ID['user.email']}`, ...args], { cwd: root, encoding: 'utf8' }).trim(); }

async function server(t) {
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
  const app = express();
  app.use(express.json());
  registerWorkspaceRoutes(app, {
    // Code reaches a task only from Claude Code (an access key, the MCP): these writes are its.
    authMiddleware: (req, res, next) => { req.auth = { user: { id: 'u1', name: 'Rui' }, viaAccessKey: viaAccessKey || req.path.endsWith('/resolve/apply') }; next(); },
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
  const originHas = (ref) => { try { return git(origin, ['rev-parse', '--verify', '--quiet', ref]); } catch { return ''; } };
  return { root, origin, store, call, write, originHas, asKey: (value) => { viaAccessKey = value; }, task: (id) => store.projects[0].workItems.find((entry) => entry.id === id) };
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

  // The review: what changed, and why it may not merge yet — two decisions wait.
  res = await call('GET', '/work-items/witem_aaa111/change');
  assert.deepEqual(res.body.files.map((file) => [file.path, file.status]), [['src/coupons/validate.js', 'novo']]);
  assert.equal(res.body.gate.canMerge, false);
  assert.match(res.body.gate.reasons.join(' '), /2 decisões esperam/);
  assert.equal(res.body.ci.state, 'none');

  // A second round lands on the same branch and reads from it.
  res = await call('POST', '/work-items/witem_aaa111/resolve/apply', { files: [{ path: 'src/coupons/validate.js', content: 'module.exports = (code) => /^[A-Z0-9]{8}$/.test(code);\n' }] });
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.change.round, 2);
  assert.equal(git(root, ['rev-list', '--count', 'main..yourlab/t-aaa111']), '2');

  // Rule the decisions: the ADR in Decisões, the design one on the task.
  assert.equal((await call('POST', '/workspace/decisions/rule', { path: 'yourlab/decisions/0001-usar-a-sibs-para-validar.md', accepted: true })).status, 200);
  const design = task('witem_aaa111').updates.find((update) => update.decision?.proposal === 'Chamar validate ao ficheiro');
  Object.assign(design.decision, { status: 'accepted', decidedBy: 'u1' });
  res = await call('GET', '/work-items/witem_aaa111/change');
  assert.deepEqual(res.body.gate, { canMerge: true, reasons: [] });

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
  assert.match(git(root, ['log', '-1', '--format=%s', 'origin/main']), /^Juntar: Validar cupão \(aprovado por Rui\)/);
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

test('work pushed on a branch by Claude Code becomes the Change; the main branch itself is refused', async (t) => {
  const { origin, call, originHas, task } = await server(t);
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'claude-code-'));
  t.after(() => fs.rmSync(other, { recursive: true, force: true }));
  execFileSync('git', ['clone', '-q', origin, other], { stdio: 'ignore' });
  git(other, ['checkout', '-q', '-b', 'claude/expirar']);
  fs.writeFileSync(path.join(other, 'src/coupons/expire.js'), 'module.exports = () => false;\n');
  git(other, ['add', '-A']);
  git(other, ['commit', '-qm', 'expirar']);
  git(other, ['push', '-q', 'origin', 'claude/expirar']);

  assert.equal((await call('POST', '/work-items/witem_bbb222/done', { summary: 'Feito.', branch: 'main' })).status, 400);
  let res = await call('POST', '/work-items/witem_bbb222/done', { summary: 'Expira cupões.', branch: 'claude/expirar' });
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual([task('witem_bbb222').status, res.body.change.origin, res.body.change.adopted], ['waiting_review', 'branch', true]);
  res = await call('GET', '/work-items/witem_bbb222/change');
  assert.deepEqual(res.body.files.map((file) => file.path), ['src/coupons/expire.js']);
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
