/** What a plan already says goes into the caderno whole: every coded box, with its code and its words, and nothing made up. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const nova = require('../lib/nova');
const Cad = require('../lib/nova-caderno');
const PlanoCaixas = require('../public/nova/plano-caixas');
const { cadernoFolha } = require('../lib/packs-caderno');

const PLANO = fs.readFileSync(path.join(__dirname, 'fixtures', 'plano-com-codigos.txt'), 'utf8');
const EU = { nome: 'Ana', quemId: 'u1', agora: '2026-01-02T10:00:00.000Z' };
const novo = (texto = PLANO) => { const p = { id: 'p1', name: 'Horta', description: '', requirements: [], phases: [], clarificationQuestions: [] }; Cad.comecar(p, { plano: { nome: 'Plano', texto }, quem: EU }); return p; };
const cad = (p) => nova.ler(p).cadernos[''];
async function escrever(p, responde, { folhas = [], ...mais } = {}) {
  const pedidos = [];
  Cad.pedirFolhas(p, '', folhas, mais);
  await Cad.escrever({ projectId: 'p1', gravar: async (fn) => fn(p), runPack: async (pack, { input, motor }) => { pedidos.push({ ...input, motor }); return responde(input); } });
  return pedidos;
}
const nada = () => ({ result: { itens: [] }, costUsd: 0 });
const contas = (p) => PlanoCaixas.conferir(cad(p));

test('every coded box of the plan is in the caderno, with its code, even when the AI brings nothing', async () => {
  const p = novo();
  const ha = PlanoCaixas.ler(PLANO);
  assert.equal(ha.length, 41);
  await escrever(p, nada);
  assert.deepEqual([contas(p).traz, contas(p).faltam], [41, []]);
  const c = cad(p);
  for (const e of ha) { const x = c.caixas.find((y) => y.codigo === e.codigo); assert.ok(x, e.codigo); assert.ok(PlanoCaixas.parecido(e.corpo, x.titulo) >= 0.9, `${e.codigo}: ${x.titulo}`); }
  assert.deepEqual(c.caixas.filter((x) => x.folha === 'casos').map((x) => x.codigo).slice(0, 7), ['P1', 'P2', 'P3', 'P4', 'P5', 'A1', 'A2']);
  const p1 = c.caixas.find((x) => x.codigo === 'P1');
  assert.deepEqual([p1.quem, p1.feito, p1.ese, p1.ref], ['Dono do terreno', 'o talhão aparece na lista', 'o terreno não é dele?', 'M0']);
});

test('without a key the AI writes nothing, and the plan is there all the same', async () => {
  const p = novo();
  await escrever(p, () => ({ error: 'Falta a chave.', status: 409 }));
  assert.equal(cad(p).escrever.estado, 'parado');
  assert.deepEqual(contas(p).faltam, []);
});

test('a reason the plan does not give stays missing: the AI does not get to supply one', async () => {
  const p = novo(PLANO.replace('Falta o motivo.', 'Falta o motivo. E ninguém sabe dizer quando se apagam.'));
  await escrever(p, (input) => (input.entradas.some((e) => e.codigo === 'G3') ? { result: { itens: [{ codigo: 'G3', titulo: 'Conversas entre vizinhos', texto: 'Para resolver disputas e melhorar o serviço', quem: 'todos', opcoes: [], plano: [] }] }, costUsd: 0 } : nada()), { folhas: ['guarda'] });
  const g3 = cad(p).caixas.find((x) => x.codigo === 'G3');
  assert.doesNotMatch(g3.texto, /disputas/);
  assert.equal(cad(p).caixas.filter((x) => x.codigo === 'G3').length, 1);
});

test('the ideas of the AI are asked apart, are marked as such, and can be left out', async () => {
  const ideia = (input) => ({ result: { itens: input.folha === 'casos' ? [{ titulo: 'Muda de casa a meio do ano', quem: 'Vizinho', feito: 'x', ese: 'y?', citacao: '', opcoes: [], plano: [] }] : [] }, costUsd: 0 });
  const p = novo();
  const pedidos = await escrever(p, ideia, { folhas: ['casos'] });
  assert.ok(pedidos.at(-1).soIdeias);
  assert.equal(cad(p).caixas.filter((x) => x.folha === 'casos' && x.de === 'proposta' && !x.noPlano).length, 1);
  const q = novo();
  assert.equal((await escrever(q, ideia, { folhas: ['casos'], so: 'plano', motor: 'opus' })).length, 0);
  assert.equal(cad(q).caixas.filter((x) => x.folha === 'casos').length, 19);
});

test('a plan without codes is read twice, and the second time only what can be quoted goes in', async () => {
  const texto = `${'Uma oficina de bicicletas na aldeia, com dois mecânicos e uma loja pequena. '.repeat(9)}O cliente aceita o orçamento antes de se mexer na bicicleta. Ninguém paga antes de levantar.`;
  const p = novo(texto);
  const caixa = (titulo, citacao) => ({ titulo, citacao, opcoes: [], plano: [], texto: '' });
  const pedidos = await escrever(p, (input) => ({ result: { itens: input.confere ? [caixa('Ninguém paga antes de levantar', 'Ninguém paga antes de levantar.'), caixa('Há sempre café', 'Há sempre café.')] : [caixa('O cliente aceita o orçamento antes', 'O cliente aceita o orçamento antes de se mexer na bicicleta.')] }, costUsd: 0 }), { folhas: ['regras'], motor: 'sonnet' });
  assert.deepEqual(pedidos.map((x) => [x.confere, x.motor]), [[false, 'sonnet'], [true, 'sonnet']]);
  assert.deepEqual(cad(p).caixas.filter((x) => x.folha === 'regras').map((x) => x.titulo), ['O cliente aceita o orçamento antes', 'Ninguém paga antes de levantar']);
});

test('what somebody typed by hand from the plan is not brought in twice, and what they took out does not come back', () => {
  const p = novo();
  const fazer = (op, args) => nova.aplicar(p, { op, args }, EU);
  fazer('caderno_caixa', { folha: 'casos', titulo: 'Abre um talhão' });
  Cad.trazer(p);
  assert.equal(cad(p).caixas.filter((x) => x.titulo === 'Abre um talhão').length, 1);
  assert.deepEqual(contas(p).faltam, []);
  fazer('caderno_caixa_apagar', { id: cad(p).caixas.find((x) => x.codigo === 'R3').id });
  assert.equal(Cad.trazer(p), 0);
  assert.ok(!cad(p).caixas.some((x) => x.codigo === 'R3'));
});

test('boxes under a heading that says nothing are told, and go where a person puts them', () => {
  const p = novo('# Assim e assado\n\nH1 O portão fecha às nove.\nH2 A chave fica no café.\nH3 Os cães ficam à porta.\n');
  assert.deepEqual(contas(p).semFolha.map((x) => [x.letra, x.quantas]), [['H', 3]]);
  assert.equal(Cad.trazer(p, '', { letra: 'H', para: 'regras' }), 3);
  assert.deepEqual([contas(p).semFolha, contas(p).faltam], [[], []]);
});

test('the request names every box that has to come back, and lets as many come', () => {
  const entradas = PlanoCaixas.ler(PLANO).filter((e) => e.letra === 'A');
  const input = { folha: 'casos', plano: PLANO, projecto: '', entradas, ditas: [] };
  const t = cadernoFolha.change({ input });
  for (const e of entradas) assert.match(t, new RegExp(`^${e.codigo} .*: `, 'm'));
  const itens = entradas.map((e) => ({ codigo: e.codigo, titulo: e.corpo.slice(0, 30) }));
  assert.equal(cadernoFolha.validate({ itens }, { input }).result.itens.length, entradas.length);
});
