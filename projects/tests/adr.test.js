/**
 * Architecture decisions (ADRs) as files in the client's repository (plan I2;
 * fosa ch19 p.305–311): proposed by a person or an AI, ruled only by a signed-in person,
 * superseded on both sides, and a step of their own on the artefact line.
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
const packs = require('../lib/prompt-packs');

const ADR = (status, extra = '') => `---\nstatus: ${status}\nkind: construção\n${extra}author: Ana\ndate: 2026-12-14\n---\n\n# 0003. Validar entradas com zod\n\n## Contexto\nEntradas soltas.\n\n## Decisão\nVamos validar com zod.\n\n## Consequências\nUma dependência a mais.\n\n## Conformidade\n- Verificação: manual — revisto no fecho da fase\n`;

test('an ADR is read with its status, kind, links and checks; broken ones say why', () => {
  const snap = format.readWorkspace([
    { path: 'yourlab/decisions/0003-validar-com-zod.md', content: ADR('aceite', 'supersedes: 0001\napproved_by: Rui\n') },
    { path: 'yourlab/decisions/0001-usar-joi.md', content: ADR('aceite', 'approved_by: Rui\n').replace('0003. Validar entradas com zod', '0001. Usar joi') },
    { path: 'yourlab/decisions/0004-sem-estado.md', content: '---\nstatus: talvez\n---\n\n# 0004. Sem estado\n' },
  ]);
  const zod = snap.decisions.find((adr) => adr.number === 3);
  assert.deepEqual([zod.title, zod.status, zod.kind, zod.supersedes, zod.approvedBy, zod.checks], ['Validar entradas com zod', 'accepted', 'construction', 1, 'Rui', ['manual — revisto no fecho da fase']]);
  const messages = snap.findings.map((finding) => `${finding.file} ${finding.message}`);
  assert.ok(messages.some((m) => /0001-usar-joi\.md O ADR 3 substitui este: falta superseded_by: 3/.test(m)));
  assert.ok(messages.some((m) => /0004-sem-estado\.md status deve ser proposta/.test(m)));
  assert.ok(messages.some((m) => /0004-sem-estado\.md Falta a secção ## Decisão/.test(m)));
  assert.match(format.guide(), /## decisions\/NNNN-name\.md/);
});

test('a write may propose an ADR, never rule one', () => {
  const file = 'yourlab/decisions/0003-validar-com-zod.md';
  assert.equal(format.decisionWriteProblem(file, '', ADR('proposta')), '');
  assert.match(format.decisionWriteProblem(file, '', ADR('aceite')), /um ADR novo é sempre status: proposta/);
  assert.match(format.decisionWriteProblem(file, ADR('proposta'), ADR('aceite', 'approved_by: IA\n')), /status, approved_by só mudam em Decisões/);
  assert.equal(format.decisionWriteProblem(file, ADR('proposta'), ADR('proposta').replace('Entradas soltas.', 'Entradas sem validação.')), '');
  assert.equal(format.decisionWriteProblem('yourlab/project.md', '', 'x'), '');
  // Setting fields keeps everything a person wrote.
  const ruled = format.setDecisionFields(ADR('proposta'), { status: 'aceite', approved_by: 'Rui' });
  assert.match(ruled, /^---\nstatus: aceite\nkind: construção\nauthor: Ana\ndate: 2026-12-14\napproved_by: Rui\n---\n\n# 0003/);
  assert.ok(ruled.endsWith(ADR('proposta').split('---\n\n')[1]));
});

test('Decisões is a step of the line: proposals wait, decided ones are done, none is fixed as a version', () => {
  const files = [{ path: 'yourlab/decisions/0003-validar-com-zod.md', content: ADR('proposta') }];
  let line = ArtefactLine.buildLine(format.readWorkspace(files));
  let step = line.steps.find((entry) => entry.key === 'decisoes');
  assert.deepEqual(line.steps.map((entry) => entry.key).slice(2, 5), ['arquitectura', 'decisoes', 'dados']);
  assert.deepEqual([step.state, step.files[0].label], ['draft', 'proposta']);
  files[0].content = ADR('aceite', 'approved_by: Rui\n');
  const snap = format.readWorkspace(files);
  step = ArtefactLine.buildLine(snap).steps.find((entry) => entry.key === 'decisoes');
  assert.deepEqual([step.state, step.files[0].label, step.files[0].by], ['approved', 'aceite', 'Rui']);
  assert.deepEqual(ArtefactLine.approvedArtefacts(snap), []);
});

/* ------------------------------------------------------------ the routes, on a real git repository */

function git(root, args) { return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim(); }

async function server(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-repo-'));
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adr-data-'));
  t.after(() => { fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(dataDir, { recursive: true, force: true }); });
  git(root, ['init', '-q', '-b', 'main']);
  fs.mkdirSync(path.join(root, 'yourlab'));
  fs.writeFileSync(path.join(root, 'yourlab/project.md'), '---\nname: X\ntype: ideia\nstage: idea\n---\n\n## Propósito\nP.\n');
  git(root, ['add', '-A']);
  git(root, ['-c', 'user.name=t', '-c', 'user.email=t@example.test', 'commit', '-qm', 'init']);

  const task = workItems.addWorkItemDecision(workItems.normalizeWorkItem({ id: 'witem_1', title: 'Validar cupões', status: 'waiting_review' }), {
    artifact: 'src/coupons/index.js', proposal: 'Usar zod para validar o cupão', rationale: 'já está no projecto', changedBy: 'agent', kind: 'construction',
  });
  const store = { projects: [{ id: 'p1', name: 'X', repository: { provider: 'github', owner: 'o', name: 'x', fullName: 'o/x', defaultBranch: 'main', localPath: root }, workItems: [task.item] }] };
  let viaAccessKey = false;
  const app = express();
  app.use(express.json());
  registerWorkspaceRoutes(app, {
    // Code reaches a task only from Claude Code (an access key, the MCP): these writes are its.
    authMiddleware: (req, res, next) => { req.auth = { user: { id: 'u1', name: 'Rui' }, viaAccessKey: viaAccessKey || req.path.endsWith('/resolve/apply') }; next(); },
    requireRole: () => (req, res, next) => next(),
    loadProjectForUser: (req, res, next) => { req.loadedProject = store.projects.find((entry) => entry.id === req.params.projectId); next(); },
    updateStore: async (fn) => fn(store),
    appendActivity: () => {},
    loadProject: async (id) => store.projects.find((entry) => entry.id === id),
    dataDir,
  });
  const listener = app.listen(0);
  t.after(() => listener.close());
  const base = `http://127.0.0.1:${listener.address().port}/api/projects/p1`;
  const call = async (method, route, body) => {
    const response = await fetch(`${base}${route}`, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: response.status, body: await response.json() };
  };
  return { root, store, call, asKey: (value) => { viaAccessKey = value; }, updateId: task.update.id };
}

test('ADRs through the platform: starter pair, a superseding one, rulings, and the AI kept out', async (t) => {
  const { root, store, call, asKey, updateId } = await server(t);
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const one = 'yourlab/decisions/0001-monolito-modular-sqlite-ate-medir.md';

  let res = await call('POST', '/workspace/decisions', { starter: true });
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual(res.body.written, [one, 'yourlab/decisions/0002-porque-nao-uma-ferramenta-que-ja-existe.md']);
  assert.match(read(one), /status: proposta[\s\S]*Regra ARC-01/);
  assert.equal((await call('POST', '/workspace/decisions', { starter: true })).status, 409);

  // Editing may not rule: a save that flips the status is refused; the text may change.
  res = await call('PUT', '/workspace/file', { path: one, content: read(one).replace('status: proposta', 'status: aceite') });
  assert.equal(res.status, 422);
  assert.equal((await call('POST', '/workspace/approve', { path: one })).status, 400);

  // An access key (an AI) cannot rule; a person can.
  asKey(true);
  assert.equal((await call('POST', '/workspace/decisions/rule', { path: one, accepted: true })).status, 403);
  asKey(false);
  res = await call('POST', '/workspace/decisions/rule', { path: one, accepted: true });
  assert.equal(res.status, 200, res.body.message);
  assert.match(read(one), /status: aceite[\s\S]*approved_by: Rui/);
  assert.equal((await call('POST', '/workspace/decisions/rule', { path: one, accepted: true })).status, 409);

  // A newer ADR that supersedes it: accepting it marks the old one on both sides, in one commit.
  const three = 'yourlab/decisions/0003-postgres.md';
  const proposal = format.serializeDecision({ number: 3, title: 'Postgres', status: 'proposed', kind: 'structure', supersedes: 1, decision: 'Vamos usar Postgres: 50 escritas por segundo medidas.' });
  assert.equal((await call('PUT', '/workspace/file', { path: three, content: proposal })).status, 200);
  const commits = Number(git(root, ['rev-list', '--count', 'HEAD']));
  res = await call('POST', '/workspace/decisions/rule', { path: three, accepted: true });
  assert.equal(res.status, 200, res.body.message);
  assert.equal(res.body.superseded, one);
  assert.equal(Number(git(root, ['rev-list', '--count', 'HEAD'])), commits + 1);
  assert.match(read(one), /status: substituída[\s\S]*superseded_by: 0003/);
  const snap = store.projects[0].workspace.snapshot;
  assert.deepEqual(snap.decisions.map((adr) => [adr.number, adr.status]), [[1, 'superseded'], [2, 'proposed'], [3, 'accepted']]);
  assert.equal(snap.findings.filter((finding) => finding.file.startsWith('yourlab/decisions/')).length, 0);

  // A task decision becomes an ADR; ruling the ADR rules the task decision with it.
  res = await call('POST', '/workspace/decisions', { taskId: 'witem_1', updateId });
  assert.equal(res.status, 200, res.body.message);
  const four = res.body.written[0];
  assert.match(four, /^yourlab\/decisions\/0004-usar-zod/);
  assert.match(read(four), /status: proposta\nkind: construção[\s\S]*author: IA[\s\S]*task: witem_1[\s\S]*Usar zod para validar o cupão — já está no projecto/);
  const linked = () => store.projects[0].workItems[0].updates.find((entry) => entry.id === updateId).decision;
  assert.equal(linked().adr, '0004');
  assert.throws(() => workItems.decideWorkItemUpdate(store.projects[0].workItems[0], updateId, { accepted: true }), /\(0004\): decida-a na página da peça/);
  res = await call('POST', '/workspace/decisions/rule', { path: four, accepted: false });
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual([linked().status, linked().decidedBy], ['rejected', 'u1']);
});

/* ------------------------------------------------------------ I3: the AI's decisions, by kind */

test('each AI decision has a kind; the five architecture kinds and security are significant', () => {
  const decisions = packs.decisionsOf({ decisions: [
    { decision: 'Usar zod para validar', kind: 'construction' },
    { decision: 'Guardar o token num cookie', kind: 'design', security: true },
    { decision: 'Chamar ao campo code_hash', kind: 'design' },
    { decision: 'Nova API de cupões', kind: 'Interfaces' },
    { decision: 'Separar o módulo de pagamentos', kind: 'estrutura' },
    { decision: 'Qualquer coisa', kind: 'inventado' },
  ] });
  assert.deepEqual(decisions.map((entry) => [entry.kind, entry.security, packs.isSignificant(entry)]), [
    ['construction', false, true], ['design', true, true], ['design', false, false],
    ['interfaces', false, true], ['structure', false, true], ['design', false, false],
  ]);
  // The contract every building pack carries asks for the kind, and says the platform writes the ADR.
  const contract = packs.PACKS.resolve_task.contract;
  assert.match(typeof contract === 'function' ? contract({ input: {} }) : contract, /"kind":"<structure\|characteristics\|dependencies\|interfaces\|construction\|design>"[\s\S]*não escreva ficheiros em yourlab\/decisions\//);
});

test('accepted ADRs are fixed in every prompt; proposed and rejected ones are not', () => {
  const snapshot = format.readWorkspace([
    { path: 'yourlab/decisions/0003-validar-com-zod.md', content: ADR('aceite', 'approved_by: Rui\n') },
    { path: 'yourlab/decisions/0004-usar-joi.md', content: ADR('rejeitada', 'approved_by: Rui\n').replace('0003.', '0004.') },
    { path: 'yourlab/decisions/0005-cache.md', content: ADR('proposta').replace('0003.', '0005.') },
  ]);
  assert.deepEqual(packs.acceptedDecisions(snapshot).map((adr) => adr.number), ['0003']);
  assert.match(packs.fixedArtefacts(snapshot), /Decisões de arquitectura aceites[\s\S]*ADR 0003 Validar entradas com zod: Vamos validar com zod\. \(verifica-se: manual — revisto no fecho da fase\)/);
  assert.doesNotMatch(packs.fixedArtefacts(snapshot), /0004|0005/);
});

test('written work carries its architecture decisions as ADR proposals on main, the work on its branch, linked on the task', async (t) => {
  const { root, store, call } = await server(t);
  const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
  const before = Number(git(root, ['rev-list', '--count', 'HEAD']));
  const res = await call('POST', '/work-items/witem_1/resolve/apply', {
    files: [{ path: 'yourlab/ideas.md', content: '## Pagamento com MB Way\n- Estado: nova\nPagar no telemóvel.\n' }],
    decisions: [
      { decision: 'Usar a API da SIBS para MB Way', why: 'é a que os bancos usam', affects: ['src/payments'], kind: 'dependencies' },
      { decision: 'Chamar à secção «Pagamento com MB Way»', kind: 'design' },
    ],
  });
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual(res.body.adrs, ['yourlab/decisions/0001-usar-a-api-da-sibs-para-mb-way.md']);
  // The proposal on main (it changes nothing); the work on the task's branch (plan I5).
  assert.equal(Number(git(root, ['rev-list', '--count', 'HEAD'])), before + 1);
  assert.deepEqual(git(root, ['show', '--name-only', '--format=', 'HEAD']).split('\n'), ['yourlab/decisions/0001-usar-a-api-da-sibs-para-mb-way.md']);
  assert.deepEqual(git(root, ['show', '--name-only', '--format=', 'yourlab/t-1']).split('\n'), ['yourlab/ideas.md']);
  assert.equal(res.body.change.branch, 'yourlab/t-1');
  assert.match(read(res.body.adrs[0]), /status: proposta\nkind: dependências\nauthor: IA[\s\S]*task: witem_1[\s\S]*Usar a API da SIBS para MB Way — é a que os bancos usam/);

  const task = store.projects[0].workItems[0];
  const ai = task.updates.filter((entry) => entry.decision?.changedBy === 'agent' && entry.decision.proposal !== 'Usar zod para validar o cupão').map((entry) => entry.decision);
  assert.deepEqual(ai.map((entry) => [entry.kind, entry.adr]), [['dependencies', '0001'], ['design', '']]);
  assert.equal(task.status, 'waiting_review');
  assert.equal(store.projects[0].workspace.snapshot.decisions[0].status, 'proposed');

  // Claude reads the accepted ones with the task; a proposal is not fixed yet.
  let context = await call('GET', '/work-items/witem_1/context');
  assert.deepEqual(context.body.decisions, []);
  assert.equal((await call('POST', '/workspace/decisions/rule', { path: res.body.adrs[0], accepted: true })).status, 200);
  context = await call('GET', '/work-items/witem_1/context');
  assert.deepEqual(context.body.decisions.map((adr) => [adr.number, adr.title]), [['0001', 'Usar a API da SIBS para MB Way']]);
});

/* ------------------------------------------------------------ I4: the checks refuse a write */

test('a write that breaks an accepted rule is refused with the reason; a clean one goes through', async (t) => {
  const { root, store, call } = await server(t);
  const write = (file, content) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), content); };
  write('yourlab/workflows/cupoes.md', '# Cupões\n- Código: src/domain\n1. Validar o cupão.\n');
  write('src/domain/index.js', 'module.exports = {};\n');
  write('src/db/pool.js', 'module.exports = {};\n');
  git(root, ['add', '-A']);
  git(root, ['-c', 'user.name=t', '-c', 'user.email=t@example.test', 'commit', '-qm', 'code']);
  const adr = 'yourlab/decisions/0001-dominio-sem-base-de-dados.md';
  const proposal = format.serializeDecision({ number: 1, title: 'Domínio sem base de dados', status: 'proposed', kind: 'structure', decision: 'Vamos manter o domínio sem base de dados.', checks: ['boundary src/domain !-> src/db'] });
  assert.equal((await call('PUT', '/workspace/file', { path: adr, content: proposal })).status, 200);
  assert.equal((await call('POST', '/workspace/decisions/rule', { path: adr, accepted: true })).status, 200);
  // Not about the readiness gate (plan I6): a person authorised this task to build.
  store.projects[0].workItems.push(workItems.addWorkItemDecision(workItems.normalizeWorkItem({ id: 'witem_2', title: 'Validar cupão', status: 'ready', sourceRefs: [{ type: 'artifact', id: 'yourlab/workflows/cupoes.md' }] }),
    { proposal: 'Construir antes de estar pronto', rationale: 'teste', changedBy: 'human', status: 'accepted', gateOverride: true }).item);

  const before = git(root, ['rev-parse', 'HEAD']);
  let res = await call('POST', '/work-items/witem_2/resolve/apply', { files: [
    { path: 'src/domain/coupon.js', content: "const pool = require('../db/pool');\nmodule.exports = () => pool;\n" },
  ] });
  assert.equal(res.status, 422);
  assert.match(res.body.message, /^As verificações recusam esta escrita:\n- src\/domain\/coupon\.js:1 — .*o ADR 0001 diz que src\/domain não depende de src\/db/);
  assert.equal(res.body.checks.errors, 1);
  assert.equal(git(root, ['rev-parse', 'HEAD']), before);
  // The refusal is counted (plan I8): which rule the AI breaks most.
  assert.deepEqual(store.projects[0].checkRefusals, { boundary: 1 });
  const numbers = await call('GET', '/measures');
  assert.deepEqual(numbers.body.numbers.refusals, [{ id: 'boundary', count: 1 }]);
  assert.match(numbers.body.sentence, /verificação que mais recusou: boundary \(1\)/);
  assert.equal(fs.existsSync(path.join(root, 'src/domain/coupon.js')), false);

  res = await call('POST', '/work-items/witem_2/resolve/apply', { files: [
    { path: 'src/domain/coupon.js', content: 'module.exports = (code) => code.length === 8;\n' },
  ] });
  assert.equal(res.status, 200, res.body.message);
  assert.deepEqual([res.body.checks.errors, res.body.checks.warnings], [0, 0]);

  // «Por actualizar» shows the rule once the code breaks it outside the platform.
  write('src/domain/leak.js', "require('../db/pool');\n");
  const drift = await call('GET', '/workspace/drift');
  assert.deepEqual(drift.body.fitness.results.map((entry) => [entry.id, entry.file]), [['boundary', 'src/domain/leak.js']]);
});
