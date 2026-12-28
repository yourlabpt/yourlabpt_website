/** What the owner told reaches every step, what they refuse stays refused, and what is archived is out of the way. */
const test = require('node:test');
const assert = require('node:assert/strict');

const ideia = require('../lib/nova-ideia');
const escolhas = require('../lib/escolhas');
const pecas = require('../lib/nova-pecas');
const nova = require('../lib/nova');
const workItems = require('../lib/work-items');
const verApp = require('../lib/ver-app');
const { fazerZip } = require('../lib/zip');
const { montar } = require('../lib/nova-ia');
const { PACKS, buildInstructions } = require('../lib/prompt-packs');
const { buildResume } = require('../lib/project-resume');

const CONTADO = 'O restaurante tem 12 mesas. Cada reserva dura duas horas. Mais de 8 pessoas tem de telefonar. Os telefones apagam-se ao fim de 30 dias.';
const projecto = () => ({ id: 'p', name: 'Mesa', nova: { ideia: CONTADO }, requirements: [], workItems: [] });
const peca = (titulo, x = {}) => ({ titulo, faz: titulo, pronto: [`${titulo}: vê-se «feito».`], experimentar: 'Abra e experimente.', requisitos: [], ...x });

test('the text in sentences, and what the AI said that is nowhere in it', () => {
  assert.deepEqual(ideia.frases(CONTADO).length, 4);
  assert.deepEqual(ideia.frases('- Custa 2.50 euros\n- Fecha à segunda'), ['Custa 2.50 euros', 'Fecha à segunda']);
  assert.ok(ideia.estaDito('Uma reserva dura duas horas', CONTADO));
  assert.ok(!ideia.estaDito('Nenhuma ferramenta bloqueia a hora de almoço', CONTADO));
  assert.ok(ideia.parecidos('Usar SQLite para guardar', 'guardar em SQLite') > 0.9);
});

test('dividing reads the owner’s sentences, and each one ends in a piece or is shown as missing', () => {
  const p = projecto();
  const { pack, input } = montar(p, { pedido: 'pecas' });
  assert.equal(PACKS[pack].inputError({ input }), '', 'no requirement written yet, and it can still be divided');
  assert.match(buildInstructions(pack, { input }), /2\. Cada reserva dura duas horas\./);
  const { result } = PACKS[pack].validate({ pecas: [peca('Reservar uma das 12 mesas')], frases: [{ n: 1, pecas: [1] }, { n: 2, pecas: [1] }], acrescentei: ['Avisos por SMS'] }, { input });
  assert.deepEqual(result.frases.map((f) => [f.pecas, f.fica]), [[[1], ''], [[1], ''], [[], 'falta'], [[], 'falta']]);
  assert.match(result.porAcertar.join(' '), /nenhuma peça o faz: «Mais de 8 pessoas/);
  assert.deepEqual(result.acrescentos, ['Avisos por SMS']);
  assert.match(PACKS[pack].validate({ pecas: [peca('Mostrar a página', { pronto: ['A página abre em branco.'] })] }, { input }).result.porAcertar.join(' '), /página vazia/);
  assert.match(PACKS[pack].validate({ pecas: [peca('Somar', { pronto: ['O total está correcto.'] })] }, { input }).result.porAcertar.join(' '), /não diz o que se vê/);

  // The person ties one to a new piece, and puts the other off.
  p.nova = nova.normalizar({ ...p.nova, pecas: { em: 'x', ...result } });
  const { ids } = pecas.criar(p, [{ ...peca('Reservar'), k: 1 }, { ...peca('Pedir que telefone'), k: 2 }], { nome: 'Ana', frases: [{ pecas: [1] }, { pecas: [1] }, { pecas: [2] }, { pecas: [], fica: 'depois' }] });
  const n = nova.ler(p);
  assert.deepEqual(n.cobertura.map((c) => [c.tarefas, c.fica]), [[[ids[0]], ''], [[ids[0]], ''], [[ids[1]], ''], [[], 'depois']]);
  assert.deepEqual(workItems.findWorkItem(p, ids[1]).dependencyTaskIds, [ids[0]], 'one after another');
  assert.deepEqual(n.ciclos.map((c) => c.tarefas), [ids], 'the week counts the same pieces');

  // A piece they do not want leaves, and says so on its sentence. The one after it does not wait for ever.
  pecas.largarPeca(p, ids[0], 'Fazemos no papel.');
  assert.deepEqual([workItems.findWorkItem(p, ids[1]).dependencyTaskIds, nova.ler(p).construcao.tarefas], [[], [ids[1]]]);
  assert.match(nova.ler(p).cobertura[0].porque, /papel/);
  nova.aplicar(p, { op: 'frase_vista', args: { i: 2 } }, {});
  assert.equal(nova.ler(p).cobertura[2].visto, true);
});

test('only what a person can judge is asked; the rest goes in with the change, and nothing twice', () => {
  const de = (decision, x = {}) => escolhas.precisaDe({ decision, ...x });
  assert.equal(de('Usar CommonJS em vez de módulos ES'), '');
  assert.equal(de('Guardar em SQLite', { precisa: 'tecnica' }), '');
  assert.equal(de('O aviso por SMS é simulado'), 'fingir');
  assert.equal(de('O aviso é a fingir', { precisa: 'tecnica' }), 'fingir', 'never unseen, whatever the AI says');
  assert.equal(de('Guardar os telefones durante um ano'), 'pessoas');
  assert.equal(de('Qualquer escolha', { security: true }), 'seguranca');
  assert.equal(de('Fecha às 23:00', { precisa: 'facto' }), 'facto');
  assert.deepEqual(escolhas.novas([{ decision: 'Guardar em SQLite' }, { decision: 'Um botão azul' }], ['Usar SQLite para guardar']).map((x) => x.decision), ['Um botão azul']);
});

test('an application with a server says so, instead of opening broken; and it comes in one file', async () => {
  const de = (f) => async (nome) => (f[nome] ? Buffer.from(f[nome]) : null);
  const com = await verApp.encontrar(de({ 'public/index.html': '<p>x</p>', 'package.json': '{"scripts":{"start":"node server.js"},"dependencies":{"better-sqlite3":"1"}}' }));
  assert.deepEqual([com.raiz, com.servidor, com.comando], ['public', true, 'npm install && npm start']);
  assert.equal((await verApp.encontrar(de({ 'index.html': '<p>x</p>', 'package.json': '{"scripts":{"test":"node --test"}}' }))).servidor, false);
  assert.equal((await verApp.encontrar(de({ 'index.html': '<script src="app.js"></script>', 'app.js': "fetch('/api/reservas')" }))).servidor, true);
  const zip = fazerZip([{ nome: 'a/olá.txt', bytes: Buffer.from('olá') }]);
  assert.deepEqual([zip.subarray(0, 4).toString('hex'), zip.readUInt16LE(zip.length - 12)], ['504b0304', 1]);
  assert.doesNotMatch(verApp.moldura('Lista', 'abc'), /allow-same-origin/);
});

test('Hoje of all the projects says what each one waits for', () => {
  const t = (id, status) => ({ id, title: id, status });
  const { projects: [p] } = buildResume([{ id: 'p', name: 'P', workItems: [t('a', 'completed'), t('b', 'planned')], nova: { construcao: { estado: 'ligada', tarefas: ['a', 'b'] } } }]);
  assert.deepEqual([p.construir.estado, p.construir.feitas, p.construir.total], ['ligada', 1, 2]);
});
