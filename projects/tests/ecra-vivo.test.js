/** The screens as they are today: where each one is seen, its pictures, the next version, and what is not in the repository yet. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vivo = require('../lib/ecra-vivo');
const codigo = require('../lib/nova-codigo');
const nova = require('../lib/nova');
const PC = require('../public/nova/plano-codigo');
const { createSplitStoreLayer } = require('../lib/split-store');

const quem = { nome: 'Ana', quemId: 'u1', agora: '2026-12-31T10:00:00Z' };
const cod = (fic, mais = {}) => ({ chave: fic, fic, ...mais });
const comPlano = (c, mais = {}) => { const p = { id: 'p1', name: 'Loja', requirements: [], workItems: [], ...mais }; nova.aplicar(p, { op: 'codigo_guardar', args: { qual: 'ecras', campos: { nome: 'x' } } }, quem); codigo.mexer(p, '', (y) => { Object.assign(y, PC.normalizar(c)); }); return p; };
const LIDO = { em: '2026-12-30T10:00:00Z', sha: 'aaa' };

test('only public https addresses are opened, and a shape is not an address', async () => {
  for (const u of ['http://exemplo.pt/', 'https://127.0.0.1/', 'https://10.0.0.4/', 'https://[::1]/', 'https://169.254.169.254/x', 'https://a:b@8.8.8.8/']) assert.equal(await vivo.publico(new URL(u)), false, u);
  assert.equal(await vivo.publico(new URL('https://8.8.8.8/')), true);
  const casa = 'https://app.exemplo.pt';
  assert.equal(vivo.enderecoDe({ caminho: '/agenda' }, casa), 'https://app.exemplo.pt/agenda');
  assert.equal(vivo.enderecoDe({ caminho: '/clientes/:id' }, casa), '');
  assert.equal(vivo.enderecoDe({ caminho: '/clientes/:id', vivo: '/clientes/7' }, casa), 'https://app.exemplo.pt/clientes/7');
  assert.equal(vivo.enderecoDe({ vivo: '//outro.pt/x' }, casa), '', 'não sai da aplicação');
  assert.equal(vivo.enderecoDe({ caminho: '/agenda' }, ''), '');
});

test('a site that refuses to be framed is not framed', () => {
  const h = (o) => new Headers(o);
  assert.equal(vivo.deixaMoldura(h({})), true);
  assert.equal(vivo.deixaMoldura(h({ 'x-frame-options': 'SAMEORIGIN' })), false);
  assert.equal(vivo.deixaMoldura(h({ 'content-security-policy': "default-src *; frame-ancestors 'self'" })), false);
  assert.equal(vivo.deixaMoldura(h({ 'content-security-policy': 'frame-ancestors *' })), true);
});

test('a picture finds its screen by the code or the name, and says its size', () => {
  const ecras = [{ id: 'a', codigo: 'E1', nome: 'Agenda' }, { id: 'b', codigo: 'E12', nome: 'Entrar na conta', caminho: '/entrar' }];
  assert.deepEqual(PC.deQuem('yourlab/ecras/E12-computador.png', ecras), { id: 'b', tam: 'largo' });
  assert.deepEqual(PC.deQuem('E1.png', ecras), { id: 'a', tam: 'tele' });
  assert.deepEqual(PC.deQuem('entrar-na-conta.jpg', ecras), { id: 'b', tam: 'tele' });
  assert.equal(PC.deQuem('E99.png', ecras), null);
  assert.equal(PC.deQuem('ferias.png', ecras), null);
  assert.equal(vivo.tipoDe(Buffer.from('<svg onload=x>')), '');
  assert.equal(vivo.tipoDe(Buffer.from([0x89, 0x50, 0x4e, 0x47, 1])), 'image/png');
});

test('a page is served from the folder its styles are in', () => {
  const ha = new Set(['public/estilo.css', 'app/entrar.html']);
  assert.equal(vivo.raizDaPagina('public/ajuda/a.html', '<link href="/estilo.css">', (f) => ha.has(f)), 'public');
  assert.equal(vivo.raizDaPagina('app/rgpd.html', '<link href="/app/x.css">', (f) => f === 'app/x.css'), '');
  assert.equal(vivo.porMontar('<script src="/src/main.tsx"></script>'), true);
});

test('a page of the repository is photographed from its files, without a network', async () => {
  const pedidos = [];
  const pagina = () => { let ouve; return { setViewport: async () => {}, setRequestInterception: async () => {}, on: (_, f) => { ouve = f; }, url: () => 'https://ecra.invalid/app/a.html', screenshot: async () => Buffer.from([0xff, 0xd8, 0xff]), close: async () => {},
    goto: async (url) => { for (const u of [url, 'https://ecra.invalid/app/a.css', 'https://ecra.invalid/.env', 'http://10.0.0.1/x']) await new Promise((ok) => { ouve({ url: () => u, respond: async (r) => { pedidos.push([u, r.status]); ok(); }, abort: async () => { pedidos.push([u, 'não']); ok(); }, continue: async () => { pedidos.push([u, 'rede']); ok(); } }); }); return { status: () => 200 }; } }; };
  const r = await vivo.fotografar([{ id: 'e', pagina: 'app/a.html', ler: async (f) => (/\.(html|css|env)$/.test(f) ? Buffer.from('x') : null) }], { tamanhos: ['tele'], abrir: async () => ({ newPage: async () => pagina(), close: async () => {} }) });
  assert.equal(r.fotos.length, 1);
  assert.deepEqual(pedidos, [['https://ecra.invalid/app/a.html', 200], ['https://ecra.invalid/app/a.css', 200], ['https://ecra.invalid/.env', 404], ['http://10.0.0.1/x', 'não']]);
});

test('an approved next version becomes what changes in the screen; a new one becomes a screen to write', () => {
  const p = comPlano({ lido: LIDO, temCodigo: true, ecras: [{ id: 'e1', codigo: 'E1', nome: 'Agenda', cod: cod('a.js') }] });
  nova.aplicar(p, { op: 'ecra_ligar', args: { id: 'm1', codigo: 'e1' } }, quem);
  const r = nova.aplicar(p, { op: 'ecra_para_codigo', args: { id: 'm1', nome: 'Outro nome', ficheiro: 'yourlab/mockup/agenda.html', muda: 'O próximo cliente em cima' } }, quem);
  assert.equal(r.ecra, 'e1');
  let c = codigo.plano(p);
  assert.match(c.ecras[0].muda, /desenho aprovado.*próximo cliente em cima/);
  nova.aplicar(p, { op: 'ecra_para_codigo', args: { id: 'm2', nome: 'Recibos', ficheiro: 'yourlab/mockup/recibos.html', muda: 'Os recibos do mês' } }, quem);
  c = codigo.plano(p);
  assert.deepEqual(PC.porEscrever(c).map((y) => [y.x.nome, y.muda]), [['Agenda', true], ['Recibos', false]]);
  const l = PC.pedidos(c);
  assert.deepEqual(l.map((t) => t.titulo), ['Mudar o ecrã Agenda', 'Escrever o ecrã Recibos']);
  assert.match(PC.textoPedido(c, l[0]), /em a\.js\. Muda nele:[^]*yourlab\/mockup\/agenda\.html/);
  assert.doesNotMatch(PC.textoPedido(c, l[0]), /vem depois: \./);
  // A drawing with a strange path is not passed on.
  nova.aplicar(p, { op: 'ecra_para_codigo', args: { id: 'm3', nome: 'Z', ficheiro: '../../x' } }, quem);
  assert.equal(codigo.plano(p).ecras.find((e) => e.nome === 'Z').desenhoFic, '');
});

test('one request goes on its own, without the ones it does not need', () => {
  const p = comPlano({ lido: LIDO, temCodigo: true, modulos: [{ id: 'm', codigo: 'M1', nome: 'Agenda', cod: { chave: 'a', fontes: ['a'] }, muda: 'Guardar trinta dias' }], pecas: [{ id: 'n', codigo: 'C1', nome: 'recibo', tipo: 'funcao', modulo: 'm' }] });
  const l = codigo.pedidosDe(p, '');
  assert.deepEqual(l.map((t) => t.chave), ['r:m', 'x:m']);
  assert.deepEqual(PC.antesDe(codigo.plano(p), l, l[1]), []);
  const [id] = codigo.enviar(p, '', ['x:m'], quem);
  assert.ok(id);
  assert.equal(codigo.pedidosDe(p, '').find((t) => t.chave === 'x:m').tarefa, id);
});

test('reading keeps the version, the pictures of the repository, and says when a picture is old', () => {
  const FIC = 'web/index.html';
  const indice = { files: [{ path: FIC, lines: 3, symbols: [], imports: [], http: [], test: false }], tables: [], paths: [FIC] };
  const p = { id: 'p1', name: 'Loja', requirements: [], workItems: [], workspace: { snapshot: {} } };
  const ler = (texto, imagens, sha, agora) => { codigo.lerExistente(p, '', { indice, textos: new Map([[FIC, texto]]), sha, imagens: new Map(imagens), quem: { ...quem, agora } }); return codigo.plano(p); };
  let c = ler('<body><h1>Loja</h1></body>', [], 'aaa', '2026-12-01');
  assert.equal(c.lido.sha, 'aaa');
  const cod1 = c.ecras[0].codigo;
  c = ler('<body><h1>Loja</h1></body>', [[`yourlab/ecras/${cod1}.png`, 's1'], ['yourlab/ecras/fotografar.mjs', 's9']], 'bbb', '2026-12-02');
  assert.deepEqual(c.ecras[0].fotos.map((f) => [f.de, f.tam, f.em]), [['repositorio', 'tele', '2026-12-02']]);
  assert.equal(PC.fotoVelha(c.ecras[0], PC.fotoDe(c.ecras[0])), false);
  c = ler('<body><h1>Loja nova</h1></body>', [[`yourlab/ecras/${cod1}.png`, 's1']], 'ccc', '2026-12-03');
  assert.equal(PC.fotoVelha(c.ecras[0], PC.fotoDe(c.ecras[0])), true);
  c = ler('<body><h1>Loja nova</h1></body>', [[`yourlab/ecras/${cod1}.png`, 's2']], 'ddd', '2026-12-04');
  assert.equal(PC.fotoVelha(c.ecras[0], PC.fotoDe(c.ecras[0])), false);
  // One a person puts there takes the place of the one a person had put, and not of the repository's.
  const antes = codigo.porFotos(p, '', [{ id: 'f1', ecra: c.ecras[0].id, tam: 'tele', de: 'mao' }], { agora: '2026-12-05', nome: 'Ana' });
  assert.deepEqual(antes, []);
  assert.deepEqual(codigo.porFotos(p, '', [{ id: 'f2', ecra: c.ecras[0].id, tam: 'tele', de: 'mao' }], { agora: '2026-12-06' }), ['f1']);
  c = codigo.plano(p);
  assert.equal(PC.fotoDe(c.ecras[0]).id, 'f2');
  assert.equal(c.ecras[0].fotos.length, 2);
});

test('a project is read from the disk once: a late reading does not put the old one over what was saved', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'uma-leitura-'));
  fs.mkdirSync(path.join(dataDir, 'projects'));
  const escreve = (f, v) => fs.writeFileSync(path.join(dataDir, f), JSON.stringify(v));
  escreve('projects/p.json', { id: 'p', name: 'antes' });
  escreve('store-index.json', { version: 1, meta: {}, users: [], activity: [], projects: [{ id: 'p', name: 'antes' }] });
  let demora = 0;
  const layer = createSplitStoreLayer({ dataDir, storePath: path.join(dataDir, 'store.json'), withStoreLock: (fn) => fn(), nowIso: () => '2026-12-31T00:00:00Z', writeJson: async (f, v) => fs.writeFileSync(f, JSON.stringify(v)),
    readJson: async (f) => { const t = fs.readFileSync(f, 'utf8'); demora += 1; await new Promise((ok) => { setTimeout(ok, demora * 15); }); return JSON.parse(t); } });
  const primeira = layer.readProjectBlob('p');
  const segunda = layer.readProjectBlob('p');
  (await primeira).name = 'depois';
  assert.equal(await segunda, await primeira);
  assert.equal((await layer.readProjectBlob('p')).name, 'depois');
  // The shape written to the disk does not take the place of the one in memory.
  await layer.writeProjectBlob({ id: 'p', name: 'para o disco' }, { naMemoria: false });
  assert.equal((await layer.readProjectBlob('p')).name, 'depois');
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test('the files of a commit are asked of the provider once, however many ask at the same time', async () => {
  const changes = require('../lib/changes');
  let pedidos = 0;
  const remoteClient = async () => ({ readBytes: async (o, n, f, ref) => { pedidos += 1; return f === 'falha.js' && pedidos < 3 ? Promise.reject(new Error('rede')) : Buffer.from(`${ref}:${f}`); }, listTree: async () => { pedidos += 1; return ['a.js']; } });
  const repository = { owner: 'x', name: `r${process.pid}` };
  const [a, b] = await Promise.all([1, 2].map(() => changes.doCommit({ repository, sha: 's1', file: 'a.js', remoteClient })));
  assert.equal(String(a), 's1:a.js'); assert.equal(a, b); assert.equal(pedidos, 1);
  await assert.rejects(changes.doCommit({ repository, sha: 's1', file: 'falha.js', remoteClient }));
  pedidos = 5;
  assert.equal(String(await changes.doCommit({ repository, sha: 's1', file: 'falha.js', remoteClient })), 's1:falha.js', 'uma falha não fica guardada');
  assert.equal(String(await changes.doCommit({ repository, sha: 's2', file: 'a.js', remoteClient })), 's2:a.js');
  const n = pedidos;
  await changes.nomesDoCommit({ repository, sha: 's1', remoteClient }); await changes.nomesDoCommit({ repository, sha: 's1', remoteClient });
  assert.equal(pedidos, n + 1);
});

test('a page shown inside the platform finds its scripts, its letters and what they bring', () => {
  const { responder } = require('../lib/ver-app');
  const js = String(responder('a.js', Buffer.from("import { x } from '/js/ui.js'; const y = import('/z.js'); fetch('/api/a'); import './b.js';"), '/v/1/').corpo);
  assert.equal(js, "import { x } from '/v/1/js/ui.js'; const y = import('/v/1/z.js'); fetch('/api/a'); import './b.js';");
  assert.equal(String(responder('a.css', Buffer.from("src:url('/f.woff2')"), '/v/1/').corpo), "src:url('/v/1/f.woff2')");
  assert.deepEqual(vivo.pedidosDaPagina('web/a/i.html', '<link href="/x.css?v=1"><script src="../b.js"></script><script src="https://fora.pt/c.js"></script>', 'web'), ['web/x.css', 'web/b.js']);
  // The server's own rule about origins does not stand in the way of these addresses, and of no others.
  const servidor = fs.readFileSync(path.join(__dirname, '../../server/server.js'), 'utf8');
  const re = new RegExp(servidor.match(/const VE_APLICACAO = \/(.+)\/;/)[1]);
  assert.ok(re.test('/api/projects/p1/ver/abc-_1/js/a.js'));
  for (const x of ['/api/projects/p1/nova', '/api/projects/p1/ver', '/api/projects/auth/me', '/api/projects/p1/verdict/a/b']) assert.ok(!re.test(x), x);
});
