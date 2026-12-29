/** From requirements to pieces, from pieces to a building that goes on by itself, and the page that opens a branch. */
const test = require('node:test');
const assert = require('node:assert/strict');

const Construcao = require('../public/nova/construcao');
const pecas = require('../lib/nova-pecas');
const nova = require('../lib/nova');
const workItems = require('../lib/work-items');
const { montar } = require('../lib/nova-ia');
const { PACKS } = require('../lib/prompt-packs');
const verApp = require('../lib/ver-app');

const AGORA = Date.parse('2026-12-28T12:00:00.000Z');
const t = (id, status, x = {}) => ({ id, title: id, status, dependencyTaskIds: [], runs: [], ...x });
const olhar = (tarefas) => Construcao.olhar({ tarefas: tarefas.map((x) => x.id) }, tarefas, AGORA);
const falha = { at: '2026-12-28T10:00:00.000Z', error: 'Passou de 30 minutos: parado.' };

test('the next piece: in order, only when what it needs is done, one at a time', () => {
  assert.equal(olhar([t('a', 'planned'), t('b', 'planned', { dependencyTaskIds: ['a'] })]).proxima.id, 'a');
  // A review not made yet stops the line: the next piece starts from what the person tried.
  const o = olhar([t('a', 'waiting_review'), t('b', 'planned', { dependencyTaskIds: ['a'] }), t('c', 'planned')]);
  assert.deepEqual([o.proxima, o.faltaDe({ dependencyTaskIds: ['a'] }).map((x) => x.id)], [null, ['a']]);
  // One session at a time, even when it is on a task that is not a piece.
  const outra = t('z', 'in_progress', { forClaude: true, runs: [{ at: new Date(AGORA).toISOString(), startedAt: new Date(AGORA).toISOString() }] });
  assert.equal(Construcao.olhar({ tarefas: ['a'] }, [t('a', 'planned'), outra], AGORA).proxima, null);
  // What nobody looks at does not pile up for ever.
  const cheio = olhar([t('a', 'waiting_review'), t('b', 'waiting_review'), t('c', 'waiting_input'), t('d', 'planned')]);
  assert.deepEqual([cheio.cheio, cheio.proxima], [true, null]);
  // Halfway: once more by itself, and then a person's. What does not depend on it goes on.
  assert.equal(olhar([t('a', 'failed', { forClaude: true, runs: [falha] })]).proxima.id, 'a');
  const presa = olhar([t('a', 'failed', { forClaude: true, runs: [falha, falha] }), t('b', 'planned', { dependencyTaskIds: ['a'] }), t('c', 'planned')]);
  assert.deepEqual([presa.presas.map((x) => x.id), presa.proxima.id], [['a'], 'c']);
  // The card of a list carries only the last session, and how many there were.
  assert.equal(olhar([t('a', 'failed', { forClaude: true, runs: [falha], quantasSessoes: 2 })]).presas.length, 1);
  assert.equal(olhar([t('a', 'in_progress')]).proxima, null, 'somebody is doing it by hand');
  assert.equal(olhar([t('a', 'completed'), t('b', 'cancelled')]).acabou, true);
});

const projecto = () => ({
  id: 'p', name: 'Agenda', nova: { regras: [{ id: 'reg_1', texto: 'Cada hora é só de uma pessoa' }] },
  requirements: [{ id: 'FR-1', title: 'Marcar uma hora', shall: 'deve guardar a hora', type: 'functional', status: 'approved', phase: 'Fase 1' }, { id: 'FR-2', title: 'Desmarcar', type: 'functional', status: 'draft', phase: 'Fase 2' }],
  workItems: [workItems.normalizeWorkItem({ id: 'witem_v1', title: 'Implementar módulos e dados da Fase 1 - Tudo', status: 'planned' }), workItems.normalizeWorkItem({ id: 'witem_v2', title: 'Ligar ao banco', status: 'planned' })],
});
const DUAS = [
  { titulo: 'Marcar uma hora', faz: 'Marca.', pronto: ['Marcar: fica marcada.', 'Repetir: é recusado.'], experimentar: 'Abra e marque.', requisitos: ['FR-1'], precisa: [] },
  { titulo: 'Desmarcar', faz: 'Desmarca.', pronto: ['Desmarcar: fica livre.'], experimentar: 'Abra e desmarque.', requisitos: ['FR-2'], precisa: [1, 2, 9] },
];

test('what a person accepts becomes tasks in order, and the old generated ones step aside only if asked', () => {
  const p = projecto();
  assert.deepEqual(pecas.partes(p), [{ nome: 'Fase 1', quantos: 1 }, { nome: 'Fase 2', quantos: 1 }]);
  const r = pecas.criar(p, DUAS, { trocar: true, nome: 'Ana', quemId: 'u1' });
  const [a, b] = r.ids.map((id) => workItems.findWorkItem(p, id));
  assert.deepEqual(b.dependencyTaskIds, [a.id], 'itself and what does not exist are dropped');
  assert.match(a.descriptionMarkdown, /Pronto quando:\n- Marcar: fica marcada\.[\s\S]*Como experimentar:\nAbra e marque\.[\s\S]*Requisitos: FR-1/);
  assert.equal(r.trocadas, 1);
  assert.deepEqual(['witem_v1', 'witem_v2'].map((id) => workItems.findWorkItem(p, id).status), ['cancelled', 'planned']);
  const n = nova.ler(p);
  assert.deepEqual([n.construcao.tarefas, n.construcao.estado, n.pecas], [r.ids, 'parada', null]);
  assert.equal(n.servem[a.id], 'Marcar uma hora');
  // What is already a task is not cut again.
  assert.deepEqual(pecas.porConstruir(p), []);
  assert.throws(() => pecas.criar(projecto(), [{ titulo: 'X', pronto: [] }]), /Diga como se sabe/);
});

test('the AI reads what is still to build, and its circles, layers and forgotten requirements are caught', () => {
  const p = projecto();
  const { pack, input } = montar(p, { pedido: 'pecas', parte: 'Fase 1', primeiro: 'marcar à noite' });
  assert.equal(pack, 'dividir_pecas');
  assert.deepEqual(input.requisitos.map((x) => x.id), ['FR-1']);
  assert.ok(!input.feito.some((x) => /Implementar módulos/.test(x)), 'a generated task is not work already asked for');
  const { result } = PACKS.dividir_pecas.validate({ pecas: [{ titulo: 'Criar a base de dados', faz: 'x', pronto: ['a'], requisitos: ['INVENTADO'], precisa: [2] }] }, { input });
  assert.deepEqual([result.pecas[0].precisa, result.pecas[0].requisitos, result.esquecidos], [[], [], ['FR-1']]);
  assert.equal(result.porAcertar.length, 4);
  assert.match(PACKS.dividir_pecas.inputError({ input: { requisitos: [], projecto: 'pouco' } }), /diz pouco/);
});

test('an application opened from a branch: its own files, never the platform', async () => {
  const app = { 'public/index.html': '<html><head><title>x</title></head><body><script src="/app.js"></script><a href="//fora.pt">y</a></body></html>', 'public/app.js': '1' };
  const ler = async (f) => (app[f] ? Buffer.from(app[f]) : null);
  assert.deepEqual(await verApp.encontrar(ler), { raiz: 'public', servidor: false, comando: '' });
  const comDemo = async (f) => (f === 'package.json' ? Buffer.from(JSON.stringify({ scripts: { start: 'node a.js', demo: 'node demo.js' } })) : null);
  assert.equal((await verApp.encontrar(comDemo)).comando, 'npm install && npm run demo'); // com dados inventados: é o que serve a quem quer experimentar
  assert.deepEqual(await verApp.encontrar(async (f) => (f === 'index.html' ? Buffer.from('<script type="module" src="/src/main.tsx"></script>') : null)), { raiz: null, porMontar: true, servidor: false, comando: '' });
  assert.equal(verApp.caminhoDe('public', '/'), 'public/index.html');
  for (const mau of ['/.env', '/a/.git/config', '/%2e%2e/%2e%2e/.env', '/..%5c.env', '/chave.pem', '/%']) assert.equal(verApp.caminhoDe('', mau), null, mau);
  assert.equal(verApp.caminhoDe('public', '/%2e%2e/segredo.js'), 'public/segredo.js', 'going up stays inside');
  const { tipo, corpo } = verApp.responder('public/index.html', await ler('public/index.html'), '/ver/abc/');
  assert.match(tipo, /html/);
  assert.match(String(corpo), /src="\/ver\/abc\/app\.js"/);
  assert.match(String(corpo), /href="\/\/fora\.pt"/);
  assert.ok(String(corpo).indexOf('localStorage') < String(corpo).indexOf('<title>'), 'the memory is there before its scripts run');
  assert.match(verApp.CABECALHOS['Content-Security-Policy'], /^sandbox /);
  assert.match(verApp.CABECALHOS['Content-Security-Policy'], /allow-downloads/); // «Levar para o Excel» tem de funcionar também aqui
  assert.doesNotMatch(verApp.CABECALHOS['Content-Security-Policy'], /allow-same-origin/);
  assert.doesNotMatch(verApp.CABECALHOS['Content-Security-Policy'], /allow-same-origin/);
});
