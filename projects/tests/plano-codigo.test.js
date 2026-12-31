/** The page Código: what is planned, what is asked of whom writes the code, and what changes when the project does. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const PC = require('../public/nova/plano-codigo');
const codigo = require('../lib/nova-codigo');
const nova = require('../lib/nova');
const packs = require('../lib/prompt-packs');
const exames = require('../lib/pack-evals');

const quem = { nome: 'Rita', quemId: 'u1', agora: '2026-12-31T10:00:00.000Z' };
const salao = () => exames.casosDaCasa('codigo_pecas')[0].project;
const fazer = (p, op, args) => nova.aplicar(p, { op, args }, quem);
/** A whole plan, through the same path the page uses. */
function planeado() {
  const p = salao();
  const { pack, input } = codigo.perguntas(p, { passo: 'pecas' })[0];
  codigo.juntar(p, '', 'pecas', packs.PACKS[pack].validate(exames.casosDaCasa('codigo_pecas')[0].boa, { input }).result);
  return p;
}

test('every piece goes in exactly one request, and never before what it needs', () => {
  const p = planeado();
  for (const ordem of ['ecra', 'modulo']) {
    fazer(p, 'codigo_como', { ordem });
    const c = codigo.plano(p);
    const l = codigo.pedidosDe(p);
    assert.equal(l[0].chave, 'arranque');
    const saem = l.flatMap((t) => t.pecas);
    assert.deepEqual([...saem].sort(), c.pecas.map((x) => x.id).sort(), ordem);
    const em = new Map(l.flatMap((t, i) => t.pecas.map((x) => [x, i])));
    for (const x of c.pecas) for (const y of PC.precisa(x)) assert.ok(em.get(y) <= em.get(x.id), `${ordem}: ${x.nome}`);
    assert.ok(l.every((t) => t.pecas.length <= PC.MAX_POR_PEDIDO));
  }
  fazer(p, 'codigo_como', { temCodigo: true });
  assert.notEqual(codigo.pedidosDe(p)[0].chave, 'arranque');
});

test('a request says what to write, what not to write, and what it is part of', () => {
  const p = planeado();
  const l = codigo.pedidosDe(p);
  const t = l.find((x) => x.texto.includes('podeDesmarcar(marcacao'));
  for (const parte of ['## De que faz parte', '## O que escrever, e só isto', '## O que não escrever', '## Com que se escreve', '## O que o projecto diz']) assert.ok(t.texto.includes(parte), parte);
  assert.match(t.texto, /src\/agenda\/regras\.ts/);
  assert.match(t.texto, /Não apaga: isso é de desmarcar/);
  assert.match(t.texto, /Só se desmarca até à véspera/);
  assert.match(t.texto, /TypeScript, Next\.js/);
  assert.ok(t.pronto.length > 2);
  // What an earlier request wrote is told as there already, and is not asked for again.
  const ultimo = l.at(-1);
  assert.match(ultimo.texto, /## O que já existe/);
});

test('sending: the order holds, nothing goes twice, and only what is there goes', () => {
  const p = planeado();
  const l = codigo.pedidosDe(p);
  assert.throws(() => codigo.enviar(p, '', [l[2].chave], quem));
  assert.throws(() => codigo.enviar(p, '', ['nada'], quem));
  const ids = codigo.enviar(p, '', l.slice(0, 2).map((t) => t.chave), quem);
  assert.equal(ids.length, 2);
  assert.throws(() => codigo.enviar(p, '', [l[0].chave], quem));
  const tarefas = p.workItems.filter((t) => ids.includes(t.id));
  assert.equal(tarefas.length, 2);
  assert.ok(JSON.stringify(tarefas[1]).includes('O que não escrever'), 'o texto vai inteiro');
  assert.deepEqual(codigo.pedidosDe(p).map((t) => Boolean(t.tarefa)).slice(0, 3), [true, true, false]);
});

test('when a rule changes, the plan says which modules and pieces came from it, until a person has seen it', () => {
  const p = planeado();
  assert.deepEqual(PC.mudados(codigo.plano(p), codigo.fontes(p)), []);
  const r = nova.ler(p).regras.find((x) => /véspera/.test(x.texto));
  fazer(p, 'regra_guardar', { id: r.id, texto: 'Só se desmarca com dois dias' });
  const [m] = PC.mudados(codigo.plano(p), codigo.fontes(p));
  assert.ok(m.afecta.some((x) => x.nome === 'podeDesmarcar'));
  fazer(p, 'codigo_revisto', { fonte: m.id, h: codigo.fontes(p).find((f) => f.id === m.id).h });
  assert.deepEqual(PC.mudados(codigo.plano(p), codigo.fontes(p)), []);
});

test('the structure refuses arrows the wrong way, loops, and calls it does not allow', () => {
  const c = PC.normalizar({ modulos: [{ id: 'a', codigo: 'M1', nome: 'Regras', tipo: 'regras', faz: 'x', usa: ['b'] }, { id: 'b', codigo: 'M2', nome: 'Dados', tipo: 'dados', faz: 'x', usa: ['a'] }] });
  assert.ok(PC.faltas(c, 'estrutura').length >= 2);
  const p = planeado();
  const pagina = codigo.plano(p).pecas.find((x) => x.nome === 'PaginaHoras');
  const base = codigo.plano(p).pecas.find((x) => x.nome === 'MarcacoesPostgres');
  assert.deepEqual(PC.faltas(codigo.plano(p), 'pecas'), []);
  fazer(p, 'codigo_guardar', { qual: 'pecas', id: pagina.id, campos: { usa: [...pagina.usa, base.id] } });
  assert.ok(PC.faltas(codigo.plano(p), 'pecas').some((x) => /PaginaHoras/.test(x)));
});

test('by hand: a new one has its own code, deleting lets go of it, and «Anular» brings both back', () => {
  const p = planeado();
  const antes = codigo.plano(p).pecas;
  const porta = antes.find((x) => x.tipo === 'interface');
  const r = fazer(p, 'codigo_apagar', { qual: 'pecas', ids: [porta.id] });
  assert.ok(!codigo.plano(p).pecas.some((x) => x.cumpre === porta.id || x.usa.includes(porta.id)));
  fazer(p, 'recuperar', { id: r.anular });
  const depois = codigo.plano(p).pecas;
  assert.equal(depois.find((x) => x.nome === 'MarcacoesPostgres').cumpre, porta.id);
  assert.deepEqual(depois.map((x) => [x.nome, [...x.usa].sort()]), antes.map((x) => [x.nome, [...x.usa].sort()]));
  const n = fazer(p, 'codigo_guardar', { qual: 'ecras', campos: { nome: 'Entrar', tipo: 'entrada' } });
  assert.equal(codigo.plano(p).ecras.find((x) => x.id === n.id).codigo, 'E4');
  assert.throws(() => fazer(p, 'codigo_guardar', { qual: 'repos', campos: { nome: 'x', endereco: 'https://exemplo.com/x' } }));
});

test('«está certo» stops being true when the step, or one before it, changes', () => {
  const p = planeado();
  for (const passo of ['ecras', 'estrutura', 'tecnologia', 'repositorios', 'pecas']) fazer(p, 'codigo_certo', { passo });
  assert.deepEqual(['ecras', 'estrutura', 'repositorios', 'pecas'].map((x) => PC.estado(codigo.plano(p), x)), ['certo', 'certo', 'certo', 'certo']);
  fazer(p, 'codigo_guardar', { qual: 'ecras', id: codigo.plano(p).ecras[0].id, campos: { faz: 'Outra coisa' } });
  assert.equal(PC.estado(codigo.plano(p), 'ecras'), 'por ver');
  assert.equal(PC.estado(codigo.plano(p), 'estrutura'), 'por ver');
});

test('an answer that cites what is not there keeps only what is', () => {
  const caso = exames.casosDaCasa('codigo_ecras')[0];
  const boa = JSON.parse(JSON.stringify(caso.boa));
  boa.ecras[0].vem.push('Z99');
  boa.ecras[0].vai = ['E2', 'E77'];
  const { result } = packs.PACKS.codigo_ecras.validate(boa, { input: caso.input });
  assert.equal(result.ecras[0].vai.length, 1);
  assert.equal(result.ecras[0].serve.length, 2);
  assert.equal(packs.PACKS.codigo_ecras.validate({ ecras: boa.ecras.slice(0, 1) }, { input: caso.input }).result.porCobrir.length, 1, 'desmarcar ficou sem ecrã');
});

test('libraries are looked up by name, and a registry that does not answer accuses nobody', async () => {
  const o = PC.opcao({ id: 'a', linguagem: 'TypeScript', ecossistema: 'npm', bibliotecas: [{ nome: 'Zod', pacote: 'zod' }, { nome: 'Nada', pacote: 'nao-ha' }] });
  const r = await codigo.verBibliotecas(o, async (url) => (/nao-ha/.test(url) ? { ok: false, status: 404 } : { ok: true, status: 200, json: async () => ({ version: '4.0.0', license: 'MIT' }) }));
  assert.deepEqual(r.bibliotecas.map((b) => b.estado), ['existe', 'falta']);
  const s = await codigo.verBibliotecas(o, async () => { throw new Error('sem rede'); });
  assert.ok(s.bibliotecas.every((b) => b.estado !== 'falta'));
});

test('other repositories reach only the tasks that came from this plan, and only from GitHub', () => {
  const p = planeado();
  fazer(p, 'codigo_guardar', { qual: 'repos', campos: { nome: 'dono/nome', endereco: 'https://github.com/dono/nome', uso: 'copiar', oque: 'os erros' } });
  const l = codigo.pedidosDe(p);
  const [id] = codigo.enviar(p, '', [l[0].chave], quem);
  assert.deepEqual(codigo.reposDaTarefa(p, id).map((r) => r.url), ['https://github.com/dono/nome']);
  assert.deepEqual(codigo.reposDaTarefa(p, 'outra'), []);
  assert.match(l[1].texto, /\/ref\//);
});

test('the drawing keeps every box, and an arrow that skips a column goes around the boxes', () => {
  const nos = ['a', 'b', 'c', 'd'].map((id) => ({ id, nome: id }));
  const c = PC.cena(nos, [{ de: 'a', para: 'b' }, { de: 'b', para: 'c' }, { de: 'a', para: 'c' }, { de: 'c', para: 'a' }]);
  assert.equal(c.caixas.length, 4);
  assert.equal(c.fios.length, 4);
  assert.equal(c.fios.filter((f) => f.volta).length, 1);
  assert.match(c.fios[2].d, /H/);
  assert.ok(c.caixas.every((x) => x.x + c.w <= c.largura && x.y + c.h <= c.altura));
});

test('the runner copies the other repositories without their git, gives them to Claude read only, and goes on without one that fails', async (t) => {
  const { createRunner } = require('../lib/claude-runner');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ref-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const correu = [];
  const ditos = [];
  const exec = async (cmd, args) => { if (args.includes('clone')) { const [url, destino] = args.slice(-2); if (/some/.test(url)) throw new Error('não há'); fs.mkdirSync(path.join(destino, '.git'), { recursive: true }); fs.writeFileSync(path.join(destino, 'a.txt'), 'a'); } return ''; };
  const spawnImpl = (cmd, args) => { correu.push(args); const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); setImmediate(() => c.emit('close', 0)); return c; };
  const runner = createRunner({ dataDir: dir, spawnImpl, exec, accessKeys: { create: async () => ({ key: 'k', record: { id: 'i' } }), revoke: async () => {} }, onEvent: async (job, e) => { ditos.push(e.note || ''); } });
  await runner.configure(`sk-ant-oat01-${'a'.repeat(30)}`);
  await runner.enqueue({ taskId: 'a', projectId: 'p', userId: 'u', port: 1, text: 'x', referencias: [{ url: 'https://github.com/dono/nome', pasta: 'nome' }, { url: 'https://github.com/dono/some', pasta: 'some' }, { url: 'https://exemplo.com/x', pasta: '../fora' }] }).done;
  const casa = path.join(dir, 'runner', 'a', 'ref');
  assert.ok(fs.existsSync(path.join(casa, 'nome', 'a.txt')) && !fs.existsSync(path.join(casa, 'nome', '.git')));
  assert.ok(correu[0].includes(`${casa}:/ref:ro`));
  assert.ok(ditos.some((x) => /some/.test(x) && /exemplo\.com/.test(x)));
});
