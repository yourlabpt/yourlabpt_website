/** A project that already has code, screens or a drawing starts the page Código from them, and stays tied to them. */
const test = require('node:test');
const assert = require('node:assert/strict');
const outline = require('../lib/code-outline');
const codigoLido = require('../lib/codigo-lido');
const codigo = require('../lib/nova-codigo');
const nova = require('../lib/nova');
const PC = require('../public/nova/plano-codigo');
const workItems = require('../lib/work-items');

const quem = { nome: 'Rita', quemId: 'u1', agora: '2026-12-31T10:00:00.000Z' };
const LOJA = {
  'package.json': JSON.stringify({ dependencies: { react: '^18.2.0', 'react-router-dom': '6.0.0', express: '4.18.0', pg: '8.0.0' }, devDependencies: { vitest: '1.0.0' } }),
  'tsconfig.json': '{}',
  'web/App.tsx': `import { Route } from 'react-router-dom';\nimport Lista from './pages/Lista';\nimport Produto from './pages/Produto';\nimport Novo from './pages/Novo';\nexport default function App() {\n  return <div><nav><a href="/novo">Novo produto</a></nav>\n  <Route path="/" element={<Lista />} />\n  <Route path="/produtos/:id" element={<Privado><Produto /></Privado>} />\n  <Route path="/novo" element={<Novo />} /></div>;\n}\n`,
  'web/pages/Lista.tsx': 'import { Cartao } from "../components/Cartao";\nexport default function Lista() {\n  return <main><h1>Produtos à venda</h1><Cartao /></main>;\n}\n',
  'web/components/Cartao.tsx': 'export function Cartao({ id }: { id: string }) {\n  const abre = () => navigate(`/produtos/${id}`);\n  return <button onClick={abre}>Ver o produto</button>;\n}\n',
  'web/pages/Produto.tsx': 'export default function Produto() {\n  const compra = () => fetch("/api/encomendas", { method: "POST" });\n  return <main><h1>Um produto</h1><button onClick={compra}>Comprar</button></main>;\n}\n',
  'web/pages/Novo.tsx': 'export default function Novo() {\n  return <form><label>Nome do produto</label><input /><button>Gravar</button></form>;\n}\n',
  'server/encomendas/rotas.ts': 'import { encomendar } from "./encomendar";\nexport function rotas(app) {\n  /** Faz uma encomenda. */\n  app.post("/api/encomendas", (req, res) => res.json(encomendar(req.body)));\n  app.get("/api/encomendas", (req, res) => res.json([]));\n}\n',
  'server/encomendas/encomendar.ts': 'import { Guarda } from "./guarda";\n/** Só aceita uma encomenda quando há stock. */\nexport function encomendar(pedido: Pedido) {\n  return pedido;\n}\n',
  'server/encomendas/guarda.ts': 'export interface Guarda {\n  gravar(x: string): void;\n}\nexport class GuardaPostgres implements Guarda {\n  gravar(x: string) { return x; }\n  private abre() { return 1; }\n}\n',
  'server/encomendas/encomendar.test.ts': 'import { encomendar } from "./encomendar";\ntest("x", () => encomendar({}));\n',
};
function indiceDe(ficheiros) {
  const l = Object.entries(ficheiros);
  const ix = outline.codeIndex(l.filter(([p]) => outline.INDEXED.test(p)).map(([path, content]) => ({ path, content })), { paths: Object.keys(ficheiros) });
  ix.manifests = l.filter(([p]) => /package\.json$/.test(p)).map(([p, t]) => outline.manifestOf(p, t));
  return { indice: ix, textos: new Map(l) };
}
const projecto = (mais = {}) => ({ id: 'p', name: 'Loja', description: 'Uma loja.', requirements: [{ id: 'r1', title: 'Comprar um produto', type: 'functional', shall: 'gravar a encomenda em `POST /api/encomendas`' }, { id: 'r2', title: 'Ver os produtos', type: 'functional', shall: 'mostrar' }], phases: [], workItems: [], clarificationQuestions: [], ...mais });
const ler = (p, ficheiros = LOJA) => codigo.lerExistente(p, '', { ...indiceDe(ficheiros), quem });
const de = (l, nome) => l.find((x) => x.nome === nome);

test('the screens are the addresses the code answers, with what one reads and presses, and where each leads', () => {
  const p = projecto(); ler(p); const { ecras } = codigo.plano(p);
  assert.deepEqual(ecras.map((e) => [e.caminho, e.nome, e.tipo]), [['/', 'Lista', 'painel'], ['/produtos/:id', 'Produto', 'detalhe'], ['/novo', 'Novo', 'formulario']]);
  assert.deepEqual(ecras[0].mostra, ['Produtos à venda']);
  assert.deepEqual(ecras[1].accoes, ['Comprar']);
  // The list leads to the product through a component of its own, and to the new one through the menu of the frame.
  assert.deepEqual(ecras[0].vai.map((x) => ecras.find((e) => e.id === x).nome).sort(), ['Novo', 'Produto']);
});

test('the pieces have their file, their signatures and who they use, from the screen to the route that answers it', () => {
  const p = projecto(); ler(p); const c = codigo.plano(p);
  const g = de(c.pecas, 'GuardaPostgres');
  assert.equal(g.cumpre, de(c.pecas, 'Guarda').id);
  assert.equal(de(c.pecas, 'Guarda').tipo, 'interface');
  assert.deepEqual(g.metodos.map((m) => m.assinatura), ['gravar(x: string)'], 'o que é privado não se mostra');
  const rota = c.pecas.find((x) => x.tipo === 'rota');
  assert.deepEqual(rota.metodos.map((m) => m.assinatura), ['POST /api/encomendas', 'GET /api/encomendas']);
  assert.ok(rota.usa.includes(de(c.pecas, 'encomendar').id));
  assert.ok(de(c.pecas, 'Produto').usa.includes(rota.id), 'a página chama o endereço, e a rota responde-lhe');
  assert.equal(de(c.pecas, 'encomendar').faz, 'Só aceita uma encomenda quando há stock.');
  assert.ok(c.pecas.every((x) => PC.existe(x) && c.modulos.some((m) => m.id === x.modulo)));
  assert.ok(c.pecas.some((x) => x.tipo === 'teste' && x.usa.includes(de(c.pecas, 'encomendar').id)));
});

test('the technology in use is chosen, with the versions the project has', () => {
  const p = projecto(); ler(p); const o = PC.escolhida(codigo.plano(p));
  assert.equal(o.de, 'codigo');
  assert.match(o.framework, /React.*Express|Express.*React/);
  assert.equal(o.dados, 'PostgreSQL');
  assert.equal(o.bibliotecas.find((b) => b.pacote === 'react-router-dom').versao, '6.0.0');
  assert.ok(o.regras.some((r) => /Vitest/.test(r)));
});

test('a requirement that names an address is tied to the route, and the plan knows what it is not tied to', () => {
  const p = projecto(); ler(p); const c = codigo.plano(p);
  assert.deepEqual(c.pecas.find((x) => x.tipo === 'rota').serve.map((s) => s.id), ['requisito:r1']);
  assert.ok(PC.ligadas(nova.ler(p).codigos, 'requisito:r1').length);
  nova.aplicar(p, { op: 'codigo_ligar', args: { pares: [{ id: c.ecras[0].id, fonte: 'requisito:r2', h: '' }, { id: 'nada', fonte: 'requisito:r2' }] } }, quem);
  assert.deepEqual(codigo.plano(p).ecras[0].serve.map((s) => s.id), ['requisito:r2']);
});

test('nothing that exists is asked to be written; a change is, with who depends on it and after what it needs', () => {
  const p = projecto(); ler(p);
  assert.deepEqual(codigo.pedidosDe(p), []);
  const c = codigo.plano(p); const enc = de(c.pecas, 'encomendar');
  nova.aplicar(p, { op: 'codigo_guardar', args: { qual: 'pecas', campos: { nome: 'enviarRecibo', tipo: 'funcao', modulo: enc.modulo, ficheiro: 'server/encomendas/recibo.ts', faz: 'Envia o recibo.' } } }, quem);
  nova.aplicar(p, { op: 'codigo_guardar', args: { qual: 'pecas', id: enc.id, campos: { muda: 'No fim chama enviarRecibo.' } } }, quem);
  const l = codigo.pedidosDe(p);
  assert.equal(l.length, 1);
  assert.equal(l[0].titulo, 'Mudar encomendar, e escrever enviarRecibo');
  assert.match(l[0].texto, /Mudar C\d+ função encomendar, em server\/encomendas\/encomendar\.ts, linha 3\n {2}O que muda: No fim chama enviarRecibo/);
  assert.match(l[0].texto, /## Quem já usa o que vai mudar, e não pode partir\n[^#]*Rotas de encomendas/);
  assert.match(l[0].texto, /Nenhuma nova sem perguntar/);
  assert.ok(l[0].texto.indexOf('enviarRecibo, em') < l[0].texto.indexOf('Mudar C'));
});

test('when it is written and read again, it exists: the request is closed and the words people wrote stay', () => {
  const p = projecto(); ler(p);
  const c = codigo.plano(p); const enc = de(c.pecas, 'encomendar');
  nova.aplicar(p, { op: 'codigo_guardar', args: { qual: 'pecas', campos: { nome: 'enviarRecibo', tipo: 'funcao', modulo: enc.modulo, ficheiro: 'server/encomendas/recibo.ts', faz: 'Envia o recibo a quem pagou.' } } }, quem);
  nova.aplicar(p, { op: 'codigo_guardar', args: { qual: 'pecas', id: enc.id, campos: { muda: 'No fim chama enviarRecibo.', faz: 'A minha frase.' } } }, quem);
  const [t] = codigo.enviar(p, '', codigo.pedidosDe(p).map((x) => x.chave), quem);
  workItems.setWorkItems(p, workItems.getWorkItems(p).map((x) => (x.id === t ? { ...x, status: 'completed' } : x)));
  const r = ler(p, { ...LOJA, 'server/encomendas/recibo.ts': 'export function enviarRecibo(a: string) {\n  return a;\n}\n', 'server/encomendas/encomendar.ts': `import { enviarRecibo } from "./recibo";\n${LOJA['server/encomendas/encomendar.ts'].replace('return pedido', 'enviarRecibo("x"); return pedido')}` });
  assert.equal(r.escritos, 1);
  const d = codigo.plano(p); const novo = de(d.pecas, 'enviarRecibo');
  assert.ok(PC.existe(novo)); assert.equal(novo.faz, 'Envia o recibo a quem pagou.');
  assert.equal(de(d.pecas, 'encomendar').faz, 'A minha frase.'); assert.equal(de(d.pecas, 'encomendar').muda, '');
  assert.deepEqual(codigo.pedidosDe(p), []);
});

test('reading again without changes changes nothing, and what left the code leaves the plan unless somebody spoke of it', () => {
  const p = projecto(); ler(p); const antes = JSON.stringify([codigo.plano(p).ecras, codigo.plano(p).modulos, codigo.plano(p).pecas]);
  const v = codigo.plano(p).v.pecas;
  assert.deepEqual([ler(p).novos, codigo.plano(p).v.pecas], [0, v]);
  assert.equal(JSON.stringify([codigo.plano(p).ecras, codigo.plano(p).modulos, codigo.plano(p).pecas]), antes);
  const novo = codigo.plano(p).ecras[2];
  nova.aplicar(p, { op: 'codigo_ligar', args: { pares: [{ id: novo.id, fonte: 'requisito:r2' }] } }, quem);
  const menos = { ...LOJA, 'web/App.tsx': LOJA['web/App.tsx'].replace(/.*path="\/(novo|produtos[^"]*)".*\n/g, '') }; delete menos['web/pages/Novo.tsx']; delete menos['web/pages/Produto.tsx'];
  ler(p, `${''}` || menos);
  const d = codigo.plano(p);
  assert.deepEqual(d.ecras.map((e) => [e.nome, PC.existe(e)]), [['Lista', true], ['Novo', false]]);
  assert.ok(PC.faltas(d, 'ecras').some((x) => /Já não está no código: E3/.test(x)));
  assert.deepEqual(codigo.pedidosDe(p), []);
});

test('a requirement tied by its title stays tied when the repository gives it a number', () => {
  const spec = (id) => ({ snapshot: { requirements: [{ capability: 'loja', title: 'Loja', requirements: [{ id, title: 'Devolver um produto', type: 'functional', shall: 'aceitar' }] }] } });
  const p = projecto({ workspace: spec('') }); ler(p);
  const { id } = codigo.plano(p).ecras[0];
  nova.aplicar(p, { op: 'codigo_ligar', args: { pares: [{ id, fonte: 'requisito:loja/Devolver um produto', h: '' }] } }, quem);
  assert.deepEqual(codigo.trocasDeNumero(p, ''), {});
  p.workspace = spec('FR-001');
  const t = codigo.trocasDeNumero(p, '');
  codigo.trocarNumeros(p, '', t);
  assert.ok(codigo.plano(p).ecras[0].serve.some((s) => s.id === 'requisito:loja/FR-001'));
  assert.deepEqual(PC.mudados(codigo.plano(p), codigo.fontes(p)), []);
});

test('pages built by functions that share one object: what one reads, who opens whom, and the tables each one asks', () => {
  const p = projecto();
  ler(p, {
    'package.json': JSON.stringify({ dependencies: { express: '4' } }),
    'web/js/ecras/redes/redes.js': `/** As redes do negócio. */\nexport function instalarRedes(app) {\n  Object.assign(app, { renderRedes, linhaPost });\n  function renderRedes() { app.raiz.append(ui.typography.h1('As suas redes'), ui.button({ label: 'Ver o calendário', onClick: () => app.renderCalendario() })); }\n  function linhaPost(x) { return x; }\n}\n`,
    'web/js/ecras/redes/calendario.js': `export function instalarCalendario(app) {\n  Object.assign(app, { renderCalendario, semanaDe });\n  function renderCalendario() { app.raiz.append(el('h2', '', 'Calendário'), app.linhaPost(1)); }\n  function semanaDe(d) { return d; }\n}\n`,
    'web/js/ecras/conta/conta.js': `export function instalarConta(app) {\n  Object.assign(app, { renderConta, sair });\n  function renderConta() { app.raiz.append(ui.typography.h1('A sua conta')); }\n  function sair() { return 1; }\n}\n`,
    'server/redes/esquema.js': `module.exports = { SCHEMA: \`CREATE TABLE post (id TEXT, texto TEXT);\` };\n`,
    'server/redes/rotas.js': `module.exports = (app, db) => {\n  app.get('/api/posts', (req, res) => res.json(db.prepare('SELECT * FROM post').all()));\n};\n`,
    'data/015f0bd9-76a8-4f97-9252-daa77b681780/index.html': '<body><h1>O site de um cliente</h1></body>',
  });
  const c = codigo.plano(p);
  assert.deepEqual(c.ecras.map((e) => e.nome).sort(), ['Conta', 'Redes', 'Redes: calendario']);
  const r = de(c.ecras, 'Redes');
  assert.deepEqual([r.mostra, r.accoes, r.vai.map((x) => c.ecras.find((e) => e.id === x).nome)], [['As suas redes'], ['Ver o calendário'], ['Redes: calendario']]);
  const cal = c.pecas.find((x) => x.ecra === de(c.ecras, 'Redes: calendario').id);
  assert.deepEqual(cal.metodos.map((m) => m.assinatura), ['renderCalendario()', 'semanaDe(d)']);
  assert.ok(cal.usa.includes(c.pecas.find((x) => x.ecra === r.id).id), 'chama linhaPost, que é das redes');
  assert.ok(c.pecas.find((x) => x.tipo === 'rota').usa.includes(de(c.pecas, 'post').id), 'a rota lê a tabela');
  assert.ok(![...c.modulos.flatMap((m) => m.cod.fontes), ...c.pecas.map((x) => x.ficheiro)].some((x) => /015f0bd9/.test(x)));
});

test('a test with the title of its requirement does not hide it, and a screen gets the requirements of the addresses it calls', () => {
  const p = projecto({ requirements: [{ id: 'FR-1', title: 'Comprar', type: 'functional', shall: 'x', source: 'openspec' }, { id: 'TC-1', title: 'Comprar', type: 'test_case', source: 'openspec' }], workspace: { snapshot: { requirements: [{ capability: 'loja', title: 'Loja', requirements: [{ id: 'FR-1', title: 'Comprar', type: 'functional', shall: 'gravar em `POST /api/encomendas`', scenarios: [] }, { id: 'FR-2', title: 'Devolver', type: 'functional', shall: 'aceitar', scenarios: [] }] }] } } });
  assert.ok(codigo.fontes(p).some((x) => x.id === 'requisito:loja/FR-1' && x.caso));
  ler(p);
  const c = codigo.plano(p);
  assert.deepEqual(de(c.ecras, 'Produto').serve.map((s) => [s.id, s.auto]), [['requisito:loja/FR-1', true]]);
  assert.deepEqual(PC.porLigar(c, codigo.fontes(p)).map((x) => x.id), ['area:loja', 'requisito:loja/FR-2']);
  nova.aplicar(p, { op: 'codigo_ligar', args: { pares: [{ id: c.modulos[0].id, fonte: 'area:loja' }] } }, quem);
  assert.deepEqual(PC.porLigar(codigo.plano(p), codigo.fontes(p)), [], 'quem cumpre a área cumpre os requisitos dela');
  assert.ok(PC.ligadas(nova.ler(p).codigos, 'requisito:loja/FR-2').some((x) => x.id === c.modulos[0].id));
});

test('a module is tied to its own part of the drawing, and not to the one that only has a file in there', () => {
  const p = projecto();
  const bloco = (nome, ficheiros) => nova.aplicar(p, { op: 'bloco_criar', args: { nome, tipo: 'aplicacao', ficheiros } }, quem).id;
  bloco('Base de dados', ['server/encomendas/guarda.ts']); const certo = bloco('Encomendas', ['server']);
  ler(p);
  const m = codigo.plano(p).modulos.find((x) => x.cod?.fontes.some((f) => f.startsWith('server')));
  assert.deepEqual(m.serve.filter((s) => s.id.startsWith('bloco:')).map((s) => s.id), [`bloco:${certo}`]);
});

test('what the AI proposed can be another name for what exists: the ties go to it, and «Anular» brings it back', () => {
  const p = projecto(); ler(p);
  const c = codigo.plano(p); const [a] = c.modulos;
  const n = nova.aplicar(p, { op: 'codigo_guardar', args: { qual: 'modulos', campos: { nome: 'Vendas', tipo: 'casos', serve: [{ id: 'requisito:r2', h: '' }] } } }, quem);
  const r = nova.aplicar(p, { op: 'codigo_juntar', args: { qual: 'modulos', id: n.id, em: a.id } }, quem);
  assert.ok(codigo.plano(p).modulos.find((x) => x.id === a.id).serve.some((s) => s.id === 'requisito:r2'));
  assert.ok(!codigo.plano(p).modulos.some((x) => x.id === n.id));
  nova.aplicar(p, { op: 'recuperar', args: { id: r.anular } }, quem);
  assert.ok(codigo.plano(p).modulos.some((x) => x.id === n.id));
});

test('without a repository, the drawn screens and the parts of the drawing are the start', () => {
  const p = projecto();
  const a = nova.aplicar(p, { op: 'bloco_criar', args: { nome: 'Site da loja', frase: 'Onde se compra', tipo: 'aplicacao' } }, quem);
  const b = nova.aplicar(p, { op: 'bloco_criar', args: { nome: 'Pagamentos', frase: 'Cobra', tipo: 'externo' } }, quem);
  nova.aplicar(p, { op: 'bloco_criar', args: { nome: 'Cliente', tipo: 'pessoa' } }, quem);
  assert.ok(a.id && b.id);
  p.workspace = { snapshot: { mockup: { screens: [{ file: 'montra.html', title: 'Montra' }] } } };
  codigo.lerExistente(p, '', { quem });
  const c = codigo.plano(p);
  assert.deepEqual(c.modulos.map((m) => [m.nome, m.tipo, m.serve[0].id]), [['Site da loja', 'ecras', `bloco:${a.id}`], ['Pagamentos', 'fora', `bloco:${b.id}`]]);
  assert.deepEqual(c.ecras.map((e) => [e.nome, e.desenho, e.serve[0].id]), [['Montra', 'repo:montra.html', 'ecra:repo:montra.html']]);
  assert.equal(codigo.lerExistente(p, '', { quem }).novos, 0, 'à segunda não repete');
});

test('a page that is a file: Next.js, SvelteKit, plain HTML and a phone', () => {
  const ecras = (f, dep) => { const { indice, textos } = indiceDe({ 'package.json': JSON.stringify({ dependencies: dep || {} }), ...f }); return codigoLido.lerEcras(indice, textos).map((e) => e.caminho || e.ficheiro); };
  assert.deepEqual(ecras({ 'app/(loja)/produto/[id]/page.tsx': 'export default function P() { return <h1>Um</h1>; }', 'app/page.tsx': 'export default function H() { return <h1>Olá</h1>; }', 'app/layout.tsx': 'export default function L() { return null; }' }, { next: '15' }).sort(), ['/', '/produto/:id']);
  assert.deepEqual(ecras({ 'src/routes/conta/+page.svelte': '<h1>Conta</h1>' }, { '@sveltejs/kit': '2' }), ['/conta']);
  assert.deepEqual(ecras({ 'index.html': '<body><h1>Loja</h1><a href="contactos.html">Contactos</a></body>', 'contactos.html': '<body><h1>Contactos</h1></body>' }), ['index.html', 'contactos.html']);
  assert.deepEqual(ecras({ 'App/LojaView.swift': 'import SwiftUI\nstruct LojaView: View {\n  var body: some View { Text("Loja") }\n}\n' }), ['App/LojaView.swift']);
});

test('the AI is asked only for what nobody said, gets the lines of the code, and is not asked twice', async () => {
  const p = projecto(); ler(p);
  const vistos = []; let salta = [];
  for (let i = 0; i < 9; i += 1) {
    const g = await codigo.porPerceber(p, '', (f) => LOJA[f] || '', { salta });
    if (!g) break;
    vistos.push(g.qual); salta = [...salta, ...g.ids];
    if (g.qual === 'pecas') { assert.ok(g.input.itens.every((x) => x.nome !== 'encomendar'), 'já tem comentário'); assert.match(g.input.itens.find((x) => x.nome === 'Produto').factos, /fetch\("\/api\/encomendas"/); }
    codigo.juntarPercebido(p, '', g.qual, { itens: g.input.itens.slice(0, 1).map((x) => ({ id: x.id, nome: 'Outro nome', faz: 'Faz isto.', naoFaz: '', quem: 'Cliente', serve: [] })), vistos: g.ids }, g.ids);
  }
  assert.deepEqual(vistos, ['modulos', 'ecras', 'pecas']);
  const c = codigo.plano(p);
  assert.equal(c.ecras[0].nome === 'Outro nome' || c.ecras.some((e) => e.nome === 'Outro nome'), true);
  assert.ok(!c.pecas.some((x) => x.nome === 'Outro nome'), 'uma classe fica com o nome que tem no código');
  assert.equal(await codigo.porPerceber(p, '', () => '', {}), null);
});
