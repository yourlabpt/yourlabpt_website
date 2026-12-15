/**
 * Prompt packs: four blocks in a fixed order, a capped slice, a JSON answer checked
 * against the project before anyone sees it, and nothing applied.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const packs = require('../lib/prompt-packs');
const format = require('../lib/workspace-format');
// Runs are recorded in the prompt registry: never in the real data folder.
const RUN_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'packs-test-'));

const SNAPSHOT = format.readWorkspace([
  { path: 'yourlab/project.md', content: '---\nname: City Pass\ntype: ideia\nstage: requirements\n---\n## Propósito\nCupões para restaurantes.\n' },
  { path: 'yourlab/phases/01-mvp.md', content: '---\ntitle: MVP\nweeks: 6\n---\n## Features\n### Conta\n- Requisitos: authentication\n' },
  { path: 'openspec/specs/authentication/spec.md', content: '## Requirements\n### Requirement: Iniciar sessão\n<!-- yourlab: type=functional -->\n\nO sistema SHALL abrir a sessão.\n' },
]);
const INPUT = { path: 'openspec/specs/authentication/spec.md', diff: '+ O sistema SHALL abrir a sessão com Google.' };
const DATA_DIR = path.join(__dirname, '..', 'data');

test('the request is the four blocks, in order: skill, slice, change, contract', () => {
  const text = packs.buildInstructions('impact', { snapshot: SNAPSHOT, input: INPUT });
  const skill = text.indexOf('Your only job');
  const slice = text.indexOf('yourlab/phases/01-mvp.md — fase 1: MVP');
  const change = text.indexOf('+ O sistema SHALL abrir a sessão com Google.');
  const contract = text.indexOf('Responda APENAS com este JSON');
  assert.ok(skill >= 0 && slice > skill && change > slice && contract > change, 'blocks out of order or missing');
  // Names and headings only — never a file's full text.
  assert.ok(text.includes('requisitos: Iniciar sessão'), 'slice should name requirements by title');
  assert.ok(!text.includes('O sistema SHALL abrir a sessão.'), 'slice should not carry a requirement\'s full text');
});

test('a slice over the cap is cut, and says so', () => {
  const huge = { ...SNAPSHOT, diagrams: Array.from({ length: 400 }, (_, i) => ({ file: `yourlab/diagrams/d${i}.mmd`, title: 'x'.repeat(40) })) };
  const text = packs.buildInstructions('impact', { snapshot: huge, input: INPUT });
  assert.match(text, /cortado em 8000 caracteres/);
});

test('the answer is read out of fences or prose, and garbage is refused', () => {
  assert.deepEqual(packs.parseAnswer('```json\n{"summary":"ok"}\n```'), { summary: 'ok' });
  assert.deepEqual(packs.parseAnswer('Aqui está: {"summary":"ok"} fim'), { summary: 'ok' });
  assert.equal(packs.parseAnswer('não sei'), null);
  assert.equal(packs.parseAnswer('{"summary": }'), null);
});

test('an invented path is dropped and counted; the edited file itself is not "affected"', () => {
  const { result, dropped } = packs.PACKS.impact.validate({
    artefacts: [
      { path: 'yourlab/phases/01-mvp.md', why: 'A feature Conta usa esta capacidade.' },
      { path: 'yourlab/phases/99-inventada.md', why: 'x' },
      { path: INPUT.path, why: 'o próprio ficheiro' },
    ],
    codeAreas: [{ area: 'Login', why: 'Novo método de entrada.' }, { why: 'sem área' }],
    summary: 'Muda a entrada.',
  }, { snapshot: SNAPSHOT, input: INPUT });
  assert.deepEqual(result.artefacts.map((entry) => entry.path), ['yourlab/phases/01-mvp.md']);
  assert.equal(dropped, 2);
  assert.deepEqual(result.codeAreas, [{ area: 'Login', why: 'Novo método de entrada.' }]);
});

test('the runner sends one single-pass job and returns the checked answer', async () => {
  let sent = null;
  const complete = async (call) => {
    sent = call;
    return { text: '{"artefacts":[{"path":"yourlab/phases/01-mvp.md","why":"usa auth"}],"codeAreas":[],"summary":"s"}', costUsd: 0.002, model: 'm' };
  };
  const run = packs.createPackRunner({ dataDir: RUN_DIR, complete });
  const outcome = await run('impact', { snapshot: SNAPSHOT, input: INPUT });

  assert.equal(outcome.error, undefined);
  assert.deepEqual(outcome.result.artefacts, [{ path: 'yourlab/phases/01-mvp.md', why: 'usa auth' }]);
  assert.equal(outcome.costUsd, 0.002);
  assert.match(sent.prompt, /Responda APENAS com este JSON/);
});

test('the runner refuses cleanly: no input, no key, or an answer that is not JSON', async () => {
  const run = packs.createPackRunner({ dataDir: RUN_DIR, complete: async () => ({ text: 'desculpe' }) });
  assert.equal((await run('impact', { snapshot: SNAPSHOT, input: {} })).status, 400);
  assert.equal((await run('nada', { snapshot: SNAPSHOT, input: INPUT })).status, 404);
  assert.equal((await run('impact', { snapshot: SNAPSHOT, input: INPUT })).status, 502);
  const noKey = packs.createPackRunner({ dataDir: RUN_DIR, complete: async () => ({ error: 'Falta a chave da DeepInfra.', status: 409 }) });
  assert.equal((await noKey('impact', { snapshot: SNAPSHOT, input: INPUT })).status, 409);
});

const TASK = {
  id: 'witem_big',
  title: 'Implementar compra de plano',
  descriptionMarkdown: 'Escolher plano, pagar com MB Way, gerar cupão.',
  acceptanceCriteriaMarkdown: '- Cupão aparece depois do pagamento',
  executorMode: 'both',
  deliveryStageId: 'unclassified',
};

test('split_task sends only the task, and asks for 2–6 ordered tasks', () => {
  const text = packs.buildInstructions('split_task', { task: TASK, input: { taskId: TASK.id } });
  assert.match(text, /A tarefa:\n\nTítulo: Implementar compra de plano/);
  assert.match(text, /Cupão aparece depois do pagamento/);
  assert.match(text, /Entre 2 e 6 tarefas/);
  assert.ok(!text.includes('O projecto (só nomes e títulos)'), 'a split needs no project outline');
});

test('split_task drops empty and repeated titles and keeps at most six', () => {
  const answer = {
    tasks: [
      { title: 'Escolher plano', goal: 'O cliente escolhe um plano.' },
      { title: 'escolher plano', goal: 'duplicado' },
      { title: '', goal: 'sem título' },
      ...Array.from({ length: 8 }, (_, i) => ({ title: `Passo ${i}`, goal: 'g' })),
    ],
    summary: 'Três partes.',
  };
  const { result, dropped } = packs.PACKS.split_task.validate(answer);
  assert.equal(result.tasks.length, 6);
  assert.equal(result.tasks[0].title, 'Escolher plano');
  assert.equal(dropped, answer.tasks.length - 6);
});

test('the children a split creates sit under the task, in order, each after the one before', () => {
  let n = 0;
  const drafts = packs.splitDrafts(TASK, [{ title: 'A', goal: 'ga' }, { title: 'B', goal: 'gb' }, { title: 'C', goal: 'gc' }], {
    now: '2026-09-23T10:00:00.000Z', actorUserId: 'u', newId: () => `c${++n}`,
  });
  assert.deepEqual(drafts.map((d) => [d.id, d.parentTaskId, d.dependencyTaskIds]), [
    ['c1', 'witem_big', []], ['c2', 'witem_big', ['c1']], ['c3', 'witem_big', ['c2']],
  ]);
  assert.match(drafts[1].descriptionMarkdown, /Parte 2 de 3 de «Implementar compra de plano»/);

  // They pass the platform's own hierarchy and dependency checks.
  const workItems = require('../lib/work-items');
  const project = { id: 'p', requirements: [] };
  const records = drafts.map((d) => workItems.normalizeWorkItem(d, { project, actorUserId: 'u', nowIso: () => d.createdAt }));
  const all = [...records, workItems.normalizeWorkItem(TASK, { project, actorUserId: 'u', nowIso: () => 'T' })];
  for (const record of records) {
    workItems.validateHierarchy(record, all);
    workItems.validateDependencies(record, all);
  }
});

test('the runner splits with no repository read, and impact still asks for one', async () => {
  const run = packs.createPackRunner({ dataDir: RUN_DIR, complete: async () => ({ text: '{"tasks":[{"title":"A","goal":"a"},{"title":"B","goal":"b"}],"summary":"ok"}' }) });
  const split = await run('split_task', { snapshot: null, task: TASK, input: { taskId: TASK.id } });
  assert.deepEqual(split.result.tasks.map((t) => t.title), ['A', 'B']);
  assert.equal((await run('split_task', { snapshot: null, task: null, input: {} })).status, 400);
  const impact = await run('impact', { snapshot: null, input: INPUT });
  assert.equal(impact.status, 400);
  assert.match(impact.error, /ainda não foi lido/);
});

test('artefacts_from_code turns an answer into a spec.md that reads back with its types', () => {
  const { result, dropped } = packs.PACKS.artefacts_from_code.validate({
    capability: 'Cupões',
    summary: 'Gera e valida cupões.',
    requirements: [
      { title: 'Gerar cupão', type: 'functional', shall: 'O sistema SHALL gerar um cupão após o pagamento.', scenarios: [{ title: 'Pago', when: 'o pagamento é confirmado', then: 'o cupão fica activo' }] },
      { title: 'Limite de pessoas', type: 'non_functional', shall: 'O sistema SHALL aceitar no máximo 6 pessoas por cupão.' },
      { title: 'Estranho', type: 'inventado', shall: 'O sistema SHALL fazer x.' },
      { title: '', type: 'functional', shall: 'sem título' },
    ],
  }, { input: { area: 'src/coupons' } });

  assert.equal(result.path, 'openspec/specs/cupoes/spec.md');
  assert.equal(dropped, 1);
  const snapshot = format.readWorkspace([{ path: result.path, content: result.spec }]);
  const read = snapshot.requirements[0].requirements;
  assert.deepEqual(read.map((r) => [r.title, r.type, r.module]), [
    ['Gerar cupão', 'functional', 'src/coupons'],
    ['Limite de pessoas', 'non_functional', 'src/coupons'],
    ['Estranho', 'undefined', 'src/coupons'],
  ]);
  assert.equal(read[0].scenarios[0].then, 'o cupão fica activo');
  // Every requirement declares its type, so none is reported as untyped.
  assert.ok(!snapshot.findings.some((f) => /não diz o tipo/.test(f.message)));
  assert.match(result.spec, /Gerado do código em src\/coupons, por rever/);
});

test('artefacts_from_code sends the code as its slice, and refuses an area with no code', async () => {
  const code = [{ path: 'src/coupons/generate.js', content: 'function generate() { return uuid(); }' }];
  const text = packs.buildInstructions('artefacts_from_code', { code, input: { area: 'src/coupons' } });
  assert.match(text, /O código desta parte:\n\n### src\/coupons\/generate\.js/);
  assert.match(text, /Parte do código: src\/coupons/);

  const run = packs.createPackRunner({ dataDir: RUN_DIR, complete: async () => ({ text: '{"capability":"x","requirements":[]}' }) });
  assert.equal((await run('artefacts_from_code', { code: [], input: { area: 'src/vazio' } })).status, 400);
  assert.equal((await run('artefacts_from_code', { code, input: {} })).status, 400);
});

const SPEC_SNAPSHOT = format.readWorkspace([
  { path: 'yourlab/project.md', content: '---\nname: City Pass\ntype: ideia\nstage: requirements\n---\n## Propósito\nCupões.\n' },
  {
    path: 'openspec/specs/cupoes/spec.md',
    content: [
      '## Requirements',
      '### Requirement: Gerar cupão',
      '<!-- yourlab: id=FR-07; type=functional -->',
      '',
      'O sistema SHALL gerar um cupão após o pagamento.',
      '',
      '#### Scenario: Pagamento confirmado',
      '- **WHEN** o pagamento é confirmado',
      '- **THEN** o cupão fica activo',
      '',
    ].join('\n'),
  },
]);

test('resolve_task keeps artefacts always, and code only with a scope — never tests, config or lockfiles', () => {
  const { buildScope } = require('../lib/agent-code-commit');
  const files = [
    { path: 'yourlab/workflows/cupoes.md', content: '# Cupões\n1. Gerar.\n' },
    { path: 'src/coupons/generate.js', content: 'module.exports.gerar = () => "C-1";' },
    { path: 'src/coupons/helpers/format.js', content: 'module.exports = (x) => x;' },
    { path: 'src/payments/pay.js', content: 'fora da área' },
    { path: 'tests/cupoes.test.js', content: 'test mudado para passar' },
    { path: 'src/coupons/package.json', content: '{}' },
    { path: '../escapa.js', content: 'x' },
    { path: 'src/coupons/empty.js', content: '  ' },
  ];
  // Claude Code through the MCP: the task's linked folders.
  const claude = packs.PACKS.resolve_task.validate({ files }, { scope: buildScope({ modulePaths: ['src/coupons'] }) });
  assert.deepEqual(claude.result.files.map((f) => f.path), ['yourlab/workflows/cupoes.md', 'src/coupons/generate.js', 'src/coupons/helpers/format.js']);
  // The platform's own AI: no scope, so artefacts only.
  const small = packs.PACKS.resolve_task.validate({ files }, { scope: { prefixes: [] } });
  assert.deepEqual(small.result.files.map((f) => f.path), ['yourlab/workflows/cupoes.md']);
});

test('the platform\'s AI has no pack that writes code', () => {
  assert.deepEqual(Object.keys(packs.PACKS).filter((id) => /code_from|tests_from|sync_back/.test(id)), []);
});
