/** No AI request goes out empty: every one carries the project, and says what the project lacks. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const packs = require('../lib/prompt-packs');
const format = require('../lib/workspace-format');
const mockup = require('../lib/mockup-runner');
const { contextText, TITLE, MAX_CONTEXT_CHARS } = require('../lib/project-context');

const adr = (n, title, status, decision) => ({ path: `yourlab/decisions/${String(n).padStart(4, '0')}-d${n}.md`, content: `---\nstatus: ${status}\nkind: estrutura\napproved_by: Ana\n---\n\n# ${n}. ${title}\n\n## Contexto\nx\n\n## Decisão\n${decision}\n` });
const snapshotWith = (extra = []) => format.readWorkspace([
  { path: 'yourlab/project.md', content: '---\nname: Loja\ntype: ideia\nstage: requirements\n---\n## Propósito\nVender flores a quem passa.\n\n## Características\n- Rapidez: há fila ao balcão — abre em 2 segundos\n\n## Adiado\n- Que base de dados usar: quando houver 100 clientes\n' },
  { path: 'yourlab/canvas.md', content: '# Canvas\n\n## Restrições técnicas\nTem de correr num só servidor.\n' },
  adr(1, 'Um só servidor', 'aceite', 'Vamos usar um servidor.'), adr(2, 'Filas', 'proposta', 'Vamos usar filas.'), adr(3, 'Pagamentos por referência', 'aceite', 'Vamos cobrar por referência.'),
  ...extra,
]);
const project = (over = {}) => ({ id: 'p', name: 'Loja', clientName: 'X', workspace: { snapshot: snapshotWith() }, nova: { regras: [{ id: 'reg_1', texto: 'Cada encomenda é só de uma pessoa', quem: 'a dona' }], blocos: [{ id: 'b1', nome: 'Encomendas', papel: 'regra', tipo: 'aplicacao' }], adiadas: [{ id: 'a1', titulo: 'Avisar por mensagem?', sinal: 'dez encomendas por dia' }], pontos: { comprar: { texto: 'As feitas não deixam escolher a hora.', em: 'x' } }, canvas: { '': { emUso: { v: 1, respostas: { problema: { texto: 'As flores murcham.', prova: 'provado' }, essencial: { texto: 'Encomendar.' }, falhar: { texto: 'Perder uma encomenda.' } } } } } }, ...over });

// What each pack's own slice and change read, enough to build it.
const CONTEXT = {
  task: { title: 'Pagar', descriptionMarkdown: 'x' }, step: { kind: 'project', target: 'yourlab/project.md', title: 'Projecto', facts: 'x' }, sources: '', code: [], current: '',
  input: { path: 'yourlab/project.md', diff: '+x', request: 'x', area: 'src', tipo: 'jornadas', modo: 'proposta', fontes: [], ids: [], blocos: [], texto: 'x', aspecto: 'case' },
};

test('every pack is sent with the project, before its own slice', () => {
  const p = project();
  // «semProjecto»: it rewrites a method, not a project, and no client's words may go with it.
  for (const id of Object.keys(packs.PACKS).filter((x) => !packs.PACKS[x].semProjecto)) {
    const text = packs.buildInstructions(id, { ...CONTEXT, project: p, snapshot: p.workspace.snapshot });
    assert.ok(text.includes(TITLE), `${id} goes out without the project`);
    assert.match(text, /Vender flores a quem passa/, id);
    assert.ok(text.indexOf(TITLE) < text.indexOf('A alteração:'), id);
  }
  assert.match(mockup.instructionsFor({ project: p, session: { promptText: 'x' } }), /Vender flores a quem passa/);
});

test('it says what is proved, what limits, what is decided, and never a proposal as a decision', () => {
  const text = contextText(project());
  assert.match(text, /Problema: As flores murcham\.\n/);
  assert.match(text, /Essencial: Encomendar\. \(por provar\)/);
  assert.match(text, /Rapidez: há fila ao balcão \(verifica-se: abre em 2 segundos\)/);
  assert.match(text, /Não pode falhar: Perder uma encomenda[\s\S]*Tem de correr num só servidor[\s\S]*não decida: Que base de dados usar/);
  assert.match(text, /ADR 0001/);
  assert.doesNotMatch(text, /Filas|ainda não diz/);
});

test('the business rules come first, and what was postponed is not decided', () => {
  const text = contextText(project());
  assert.ok(text.indexOf('Cada encomenda é só de uma pessoa (só a muda: a dona)') < text.indexOf('Para que serve'));
  assert.match(text, /não decida: Avisar por mensagem\? Volta-se a isto quando: dez encomendas por dia/);
  assert.match(text, /Porque não uma ferramenta feita: As feitas não deixam/);
  assert.match(text, /Encomendas \(regra do negócio\)/);
});

test('the decisions that touch the request come first', () => {
  const text = contextText(project(), { input: { request: 'mudar os pagamentos' } });
  assert.ok(text.indexOf('ADR 0003') < text.indexOf('ADR 0001'));
});

test('a project that says nothing says so, instead of sending nothing', () => {
  for (const empty of [null, {}, { name: 'Nova' }]) assert.match(contextText(empty), /ainda não diz: regras do negócio; para que serve; metas de qualidade; limites .*; decisões aceites\. Não invente/);
});

test('it stays short, counts what did not fit, and leaves secrets out', () => {
  const many = Array.from({ length: 40 }, (_, i) => adr(i + 10, `Decisão ${i} ${'x'.repeat(80)}`, 'aceite', 'y'.repeat(300)));
  const long = Object.fromEntries(['problema', 'quem', 'hoje', 'essencial', 'desejavel', 'falhar', 'sucesso'].map((id) => [id, { texto: 'z'.repeat(4000) }]));
  const text = contextText(project({ workspace: { snapshot: snapshotWith(many) }, nova: { canvas: { '': { emUso: { v: 1, respostas: long } } }, alojamento: { sitio: `token: "${'a1'.repeat(12)}"` } } }));
  assert.ok(text.length <= MAX_CONTEXT_CHARS, `${text.length}`);
  assert.match(text, /e mais \d+, que não couberam/);
  assert.doesNotMatch(text, /a1a1a1/);
});

test('the runner fetches the project itself: no button can forget it', async () => {
  let sent = '';
  const run = packs.createPackRunner({ dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'ctx-')), projectOf: async () => project(), complete: async ({ prompt }) => { sent = prompt; return { text: '{"tasks":[{"title":"A"},{"title":"B"}]}' }; } });
  await run('split_task', { projectId: 'p', task: CONTEXT.task, input: {} });
  assert.match(sent, /Vender flores a quem passa/);
});
