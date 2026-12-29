'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const SQ = require('../public/nova/sequencia');
const JQ = require('../public/nova/jornada-quadro');
const Archify = require('../lib/archify');
const nova = require('../lib/nova');
const docs = require('../lib/nova-documentos');
const pecas = require('../lib/nova-pecas');

const base = () => SQ.normalizar({
  partes: [{ id: 'cli', nome: 'Cliente', tipo: 'pessoa' }, { id: 'app', nome: 'Marcações', tipo: 'servico', bloco: 'b1' }, { id: 'bd', nome: 'Base de dados', tipo: 'base', bloco: 'b2' }],
  passos: [
    { id: 'm1', t: 'msg', de: 'cli', para: 'app', texto: 'Escolhe a hora', como: 'pede' },
    { id: 'm2', t: 'msg', de: 'app', para: 'bd', texto: 'Guarda a hora', como: 'pede' },
    { id: 'm3', t: 'msg', de: 'app', para: 'cli', texto: 'Está marcada', como: 'responde' },
  ],
});
const ids = (l) => l.map((x) => x.id);
const ctx = { quemId: 'u1', nome: 'Ana', agora: '2026-12-29T10:00:00Z' };

test('o que não se lê sai, e uma moldura vazia fica', () => {
  const s = SQ.normalizar({ partes: [{ id: 'a', nome: 'A' }, { id: 'a', nome: 'outra vez' }], passos: [{ id: 'x', t: 'msg', de: 'a', para: 'ninguem' }, { id: 'r', t: 'repete' }] });
  assert.equal(s.partes.length, 1);
  assert.deepEqual(s.passos, [{ id: 'r', t: 'repete', ramos: [{ quando: '', passos: [] }] }]);
  assert.equal(SQ.normalizar(null), null);
});

test('mudar não toca no que veio, e o impossível devolve o mesmo', () => {
  const s = base();
  const antes = JSON.stringify(s);
  assert.notEqual(SQ.mudar(s, { op: 'apagar', id: 'm1' }), s);
  assert.equal(JSON.stringify(s), antes);
  assert.equal(SQ.mudar(s, { op: 'apagar', id: 'nao-ha' }), s);
});

test('envolver, mover para dentro e para fora, e tirar a moldura', () => {
  let s = SQ.mudar(base(), { op: 'envolver', id: 'm1', ate: 'm2', t: 'repete', novo: 'r', quando: 'até haver hora' });
  assert.deepEqual(ids(s.passos), ['r', 'm3']);
  assert.deepEqual(ids(s.passos[0].ramos[0].passos), ['m1', 'm2']);
  s = SQ.mudar(s, { op: 'mover', id: 'm3', por: -1 });
  assert.deepEqual(ids(s.passos[0].ramos[0].passos), ['m1', 'm2', 'm3']);
  s = SQ.mudar(s, { op: 'mover', id: 'm3', por: 1 });
  assert.deepEqual(ids(s.passos), ['r', 'm3']);
  assert.deepEqual(ids(SQ.mudar(s, { op: 'abrir', id: 'r' }).passos), ['m1', 'm2', 'm3']);
});

test('uma moldura não entra em si própria', () => {
  const s = SQ.mudar(base(), { op: 'envolver', id: 'm1', t: 'se', novo: 'e' });
  assert.equal(SQ.mudar(s, { op: 'levar', id: 'e', onde: { em: 'e', ramo: 1, i: 0 } }), s);
});

test('mudar de «se» para «repete» não perde passos', () => {
  let s = SQ.mudar(base(), { op: 'envolver', id: 'm1', t: 'se', novo: 'e' });
  s = SQ.mudar(s, { op: 'levar', id: 'm2', onde: { em: 'e', ramo: 1, i: 0 } });
  s = SQ.mudar(s, { op: 'tipo', id: 'e', t: 'repete' });
  assert.deepEqual(ids(s.passos[0].ramos[0].passos), ['m1', 'm2']);
});

const comTudo = () => {
  let s = SQ.mudar(base(), { op: 'envolver', id: 'm1', t: 'repete', novo: 'r', quando: 'até haver hora' });
  s = SQ.mudar(s, { op: 'envolver', id: 'm2', t: 'se', novo: 'e', quando: 'a hora está livre' });
  s = SQ.mudar(s, { op: 'msg', novo: 'm4', de: 'app', para: 'cli', texto: 'Já não há', como: 'responde', onde: { em: 'e', ramo: 1, i: 0 } });
  return s;
};

test('por palavras e em Mermaid, com as molduras', () => {
  const s = comTudo();
  assert.match(SQ.palavras(s), /Repete: até haver hora\n {3}1\. Cliente → Marcações: Escolhe a hora/);
  const m = SQ.mermaid(s);
  assert.match(m, /loop até haver hora/);
  assert.match(m, /alt a hora está livre[\s\S]*else[\s\S]*end/);
});

test('cada caminho dá um caso, e lê-se bem', () => {
  const l = SQ.caminhos(comTudo()).map(SQ.caso);
  assert.equal(l.length, 3);
  assert.match(l[0], /^Corre tudo bem: começa com «Escolhe a hora», de Cliente para Marcações/);
  assert.ok(l.includes('O ciclo «até haver hora» funciona à primeira, funciona à terceira, e acaba sempre.'));
  assert.ok(l.some((x) => /Já não há/.test(x)));
});

test('um ciclo sem fim dito não passa', () => {
  const s = SQ.mudar(base(), { op: 'envolver', id: 'm1', t: 'repete', novo: 'r' });
  assert.ok(SQ.faltas(s).some((x) => x.id === 'r' && x.grave));
  assert.ok(!SQ.faltas(comTudo()).some((x) => x.grave));
});

test('o ficheiro é uma sequência que o Archify aceita, e volta igual', async () => {
  const s = comTudo();
  const f = SQ.paraFicheiro(s, 'Marcar', { ficheiros: { b1: ['src/marcacoes'] } });
  assert.equal(SQ.impressao(SQ.deFicheiro(JSON.parse(JSON.stringify(f)))), SQ.impressao(s));
  const copia = JSON.parse(JSON.stringify(f));
  delete copia.meta.canvas;
  assert.equal(SQ.mensagens(SQ.deFicheiro(copia)).length, 4);
  const feito = await Archify.render(JSON.stringify(f));
  assert.ok(feito.ok, Archify.problemsOf(feito.diagnostics || []));
  assert.deepEqual(Archify.checkFiles([{ path: 'yourlab/diagrams/seq-x.json', content: JSON.stringify(f) }]), []);
  assert.equal(SQ.ficheiroDe('Marcar às 10h!'), 'yourlab/diagrams/seq-marcar-as-10h.json');
});

test('quem mexe no ficheiro à mão ganha à nossa cópia', () => {
  const f = SQ.paraFicheiro(base(), 'Marcar');
  f.messages[0].label = 'Pede a hora';
  assert.equal(SQ.mensagens(SQ.deFicheiro(f))[0].texto, 'Pede a hora');
});

test('uma jornada com uma seta que volta atrás dá um ciclo, com a decisão dita', () => {
  const j = JQ.normalizar({
    raias: [{ id: 'r1', nome: 'Cliente' }, { id: 'r2', nome: 'A aplicação' }],
    passos: [{ id: 'a', raia: 'r1', col: 0, nome: 'Escolhe a hora', tipo: 'faz' }, { id: 'b', raia: 'r2', col: 1, nome: 'Hora livre?', tipo: 'decide' }, { id: 'c', raia: 'r2', col: 2, nome: 'Guarda', tipo: 'responde' }],
    ligacoes: [{ de: 'a', para: 'b' }, { de: 'b', para: 'a', frase: 'não há' }, { de: 'b', para: 'c', frase: 'há' }],
  });
  const s = SQ.deJornada(j);
  assert.equal(s.passos[0].t, 'repete');
  assert.equal(s.passos[0].ramos[0].quando, 'Hora livre? não há');
  assert.notEqual(SQ.marcaDaJornada(j), SQ.marcaDaJornada({ ...j, passos: j.passos.slice(1) }));
  const outroSitio = { ...j, passos: j.passos.map((p) => ({ ...p, col: p.col + 3 })) };
  assert.equal(SQ.marcaDaJornada(j), SQ.marcaDaJornada(outroSitio));
});

test('o confronto diz o que o Desenho não mostra, e uma resposta não conta', () => {
  const blocos = [{ id: 'b1', nome: 'Marcações', pai: '' }, { id: 'b2', nome: 'Base', pai: '' }];
  const c = SQ.confronto(base(), blocos, []);
  assert.deepEqual(c.semBloco.map((x) => x.nome), ['Cliente']);
  assert.deepEqual(c.semLigacao.map((x) => [x.de, x.para]), [['b1', 'b2']]);
  assert.equal(SQ.confronto(base(), blocos, [{ de: 'b1', para: 'b2' }]).semLigacao.length, 0);
});

test('um pedido só, ou um por módulo com quem não depende de ninguém primeiro', () => {
  const [um, ...mais] = SQ.pedidos(comTudo(), { titulo: 'Marcar', ficheiros: { b1: ['src/marcacoes'] } });
  assert.equal(mais.length, 0);
  assert.match(um.faz, /src\/marcacoes/);
  assert.equal(um.pronto.length, 3);
  const l = SQ.pedidos(comTudo(), { titulo: 'Marcar', modo: 'partes' });
  assert.deepEqual(l.map((x) => x.parte || 'tudo'), ['bd', 'app', 'tudo']);
  assert.match(l[0].faz, /Recebe:\n- de Marcações: Guarda a hora/);
  assert.deepEqual(l[2].precisa, [1, 2]);
});

test('a cena dá sítio a tudo, e largar no meio de uma moldura cai lá dentro', () => {
  const c = SQ.cena(comTudo());
  assert.equal(c.linhas.length, 4);
  assert.equal(c.molduras.length, 2);
  const l = c.linhas.find((x) => x.p.id === 'm1');
  assert.equal(SQ.sitioEm(c, l.topo).em, 'r');
  assert.ok(SQ.cena(comTudo(), { col: 140 }).largura < c.largura);
});

// ---- guardada na plataforma
const projecto = (seq = {}) => ({ id: 'p1', name: 'Salão', nova: { sequencias: [{ id: 's1', titulo: 'Marcar', desenho: comTudo(), tarefas: ['t1'], ...seq }] } });
const fazer = (p, op, args) => nova.aplicar(p, { op, args, rev: nova.ler(p).rev }, ctx);

test('desenhar volta a rascunho, aprovar é de uma pessoa e recusa o que está por acabar', { skip: !nova.aplicar }, () => {
  const p = projecto({ estado: 'aprovada' });
  fazer(p, 'sequencia_desenhar', { id: 's1', desenho: SQ.mudar(base(), { op: 'envolver', id: 'm1', t: 'repete', novo: 'r' }) });
  assert.equal(nova.ler(p).sequencias[0].estado, 'rascunho');
  assert.throws(() => fazer(p, 'sequencia_aprovar', { id: 's1' }), /Repete até quando/);
  fazer(p, 'sequencia_desenhar', { id: 's1', desenho: comTudo() });
  fazer(p, 'sequencia_aprovar', { id: 's1' });
  assert.equal(nova.ler(p).sequencias[0].estado, 'aprovada');
});

test('apagar vai para o lixo, e recupera-se', { skip: !nova.aplicar }, () => {
  const p = projecto();
  fazer(p, 'sequencia_apagar', { id: 's1' });
  assert.equal(nova.ler(p).sequencias.length, 0);
  fazer(p, 'recuperar', { id: nova.ler(p).lixo[0].id });
  assert.equal(nova.ler(p).sequencias[0].titulo, 'Marcar');
});

test('a tarefa que saiu de uma sequência recebe-a, como está agora', () => {
  const d = nova.desenhoDaTarefa(projecto(), 't1');
  assert.match(d.sequencia.porOrdem, /Repete: até haver hora/);
  assert.match(d.sequencia.mermaid, /^sequenceDiagram/);
  assert.equal(nova.desenhoDaTarefa(projecto(), 'outra')?.sequencia, undefined);
});

test('os documentos: só os que faltam, e o pedido não deixa mudar código nem inventar', () => {
  const p = { ...projecto(), workspace: { snapshot: { files: [{ path: 'yourlab/project.md' }], diagrams: [{ file: 'yourlab/diagrams/a.json', kind: 'architecture' }], phases: [{}], decisions: [], requirements: [], mockup: { screens: [] }, project: { purpose: 'x', success: [] } } } };
  const n = nova.ler(p);
  const l = docs.documentos(p, n);
  assert.equal(l.find((x) => x.id === 'projecto').estado, 'incompleto');
  assert.equal(l.find((x) => x.id === 'fases').estado, 'certo');
  assert.equal(l.find((x) => x.id === 'dados'), undefined);
  const r = docs.pedidos(p, n, { ids: l.map((x) => x.id), velhos: [{ ficheiro: 'yourlab/diagrams/a.json', titulo: 'A', pasta: 'src/a' }, { ficheiro: '../../etc/passwd' }] });
  assert.equal(r.length, 4);
  assert.ok(r.every((x) => /nada muda no código/.test(x.faz) && /pergunta em aberto/.test(x.faz)));
  assert.ok(!JSON.stringify(r).includes('Fases (') && !JSON.stringify(r).includes('passwd'));
  assert.deepEqual(docs.documentos({ nova: {} }, n), []);
});

test('criar pedidos a partir do desenho não deita fora as peças que a IA propôs', () => {
  const p = projecto();
  p.nova.pecas = { em: '2026-12-29', pecas: [{ titulo: 'Por aceitar', faz: 'x', pronto: ['y'] }] };
  const antes = nova.ler(p).pecas;
  const r = pecas.criar(p, SQ.pedidos(comTudo(), { titulo: 'Marcar', modo: 'partes' }), { manter: true, ...ctx });
  assert.equal(r.ids.length, 3);
  assert.deepEqual(nova.ler(p).pecas, antes);
});
