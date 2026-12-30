/** «Sincronizar o repositório»: do código às partes, com provas, e o que uma pessoa já desenhou fica. */
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');

const outline = require('../lib/code-outline');
const { lerCodigo } = require('../lib/ler-codigo');
const { jaDesenhado, desenhar } = require('../lib/desenho-lido');
const { paraNomear, comNomes, nomearPartes } = require('../lib/packs-leitura');
const sinc = require('../lib/sincronizar');
const Blocos = require('../public/code-blocks');

const rota = (m, a) => `app.${m}('${a}', (req, res) => { res.json(1); });`;
const f = (p, content) => ({ path: p, content });
/** Um servidor dividido em módulos, com bibliotecas ao lado, um ecrã e guiões. */
const LOJA = [
  f('server/server.js', "const a = require('./modulos/marcar/rotas');\nconst b = require('./modulos/caixa/rotas');\nconst c = require('./modulos/clientes/rotas');\nmodule.exports = { a, b, c };\n"),
  f('server/modulos/marcar/rotas.js', `// O que se marca.\nconst regras = require('../../lib/marcar-regras');\nconst db = require('../../db');\nconst sms = require('../../lib/sms');\n${rota('post', '/api/marcar')}\n${rota('get', '/api/marcar/horas')}\nmodule.exports = { regras, db, sms };\n`),
  f('server/modulos/caixa/rotas.js', `const regras = require('../../lib/marcar-regras');\nconst soma = require('../../lib/soma');\nconst db = require('../../db');\n${rota('post', '/api/caixa/fechar')}\nmodule.exports = { regras, soma, db };\n`),
  f('server/modulos/clientes/rotas.js', `const db = require('../../db');\nconst marcar = require('../marcar/rotas');\n${rota('get', '/api/clientes')}\nmodule.exports = { db, marcar };\n`),
  f('server/lib/marcar-regras.js', 'function livre() {\n  return true;\n}\nmodule.exports = { livre };\n'),
  f('server/lib/soma.js', 'function soma() {\n  return 1;\n}\nmodule.exports = { soma };\n'),
  f('server/lib/sms.js', "const m = require('./sms-modelos');\nasync function enviar() {\n  return fetch('https://api.stripe.com/v1/x', m);\n}\nmodule.exports = { enviar };\n"),
  f('server/lib/sms-modelos.js', 'module.exports = { ola() {\n  return 1;\n} };\n'),
  f('server/db.js', 'db.exec(`CREATE TABLE IF NOT EXISTS marcacao (id TEXT, hora TEXT); CREATE TABLE cliente (id TEXT, nome TEXT);`);\nfunction abrir() {\n  return db;\n}\nmodule.exports = { abrir };\n'),
  f('app/index.html', '<!doctype html>\n<script src="/app/app.js"></script>\n'),
  f('app/app.js', "function mostrar() {\n  fetch('/api/marcar/horas');\n  fetch('/api/caixa/fechar');\n  fetch('/api/clientes');\n}\n"),
  f('scripts/limpar.js', "const db = require('../server/db');\nfunction limpar() {\n  return db;\n}\nlimpar();\n"),
];
const indiceDe = (l) => ({ ...outline.codeIndex(l, { paths: l.map((x) => x.path) }), manifests: [outline.manifestOf('package.json', '{"dependencies":{"better-sqlite3":"1","nodemailer":"1"}}')] });
const snapDe = (ficheiros, mais = {}) => ({ ...mais, diagrams: ficheiros.filter((x) => x.path.endsWith('.json')).map((x) => ({ file: x.path, title: JSON.parse(x.content).meta.title, kind: 'architecture', source: x.content })) });
const nomes = (l) => l.map((x) => x.nome).sort();
const servidor = (l) => l.aplicacoes.find((a) => a.tipo === 'backend');
const requisitos = [{ capability: 'marcacoes', title: 'Marcações', requirements: [{ id: 'FR-1', title: 'Marcar', shall: 'Por `POST /api/marcar`.' }, { id: 'FR-2', title: 'Ver horas', shall: 'Por `GET /api/marcar/horas`.' }, { id: 'FR-3', title: 'Depressa', shall: 'Em menos de um segundo.' }] }, { capability: 'fecho', title: 'Fecho do dia', requirements: [{ id: 'FR-4', title: 'Fechar', shall: 'Por `POST /api/caixa/fechar`.' }] }];

describe('ler o código até às partes', () => {
  test('cada ficheiro tem um só dono, e os números são contados', () => {
    const l = lerCodigo(indiceDe(LOJA)); const s = servidor(l);
    assert.deepEqual(l.aplicacoes.map((a) => [a.nome, a.tipo]), [['Server', 'backend'], ['App', 'frontend']]);
    assert.deepEqual(nomes(s.partes).slice(0, 5), ['Arranque', 'Base de dados', 'Caixa', 'Clientes', 'Marcar'].sort().slice(0, 5));
    const todos = s.partes.flatMap((p) => p.caminhos); assert.equal(new Set(todos).size, todos.length); assert.equal(todos.length, 9);
    const de = (n) => s.partes.find((p) => p.nome === n);
    assert.ok(de('Marcar').caminhos.includes('server/lib/marcar-regras.js'), 'uma biblioteca com o nome do módulo é dele, mesmo que outro também a use');
    assert.ok(de('Caixa').caminhos.includes('server/lib/soma.js'), 'uma que só um módulo usa é desse módulo');
    assert.deepEqual([de('Marcar').rotas.length, de('Base de dados').tabelas], [2, ['marcacao', 'cliente']]);
    assert.equal(l.usos.find((m) => m.de === 'server/caixa' && m.para === 'server/marcar').n, 1);
    assert.deepEqual(l.fora.map((x) => x.nome), ['Stripe', 'Servidor de email'], 'pelo endereço e pela biblioteca');
  });
  test('dividido por camadas, o assunto está no nome dos ficheiros', () => {
    const l = ['user', 'order', 'token'].flatMap((n) => [f(`src/controllers/${n}.controller.js`, `const s = require('../services/${n}.service');\nfunction ver() {\n  return s;\n}\nmodule.exports = { ver };\n`), f(`src/services/${n}.service.js`, 'function ler() {\n  return 1;\n}\nmodule.exports = { ler };\n'), f(`src/routes/${n}.route.js`, `const c = require('../controllers/${n}.controller');\nrouter\n  .route('/${n}')\n  .get(c.ver)\n  .post(c.ver);\n`)]);
    const s = servidor(lerCodigo(indiceDe(l)));
    assert.deepEqual(nomes(s.partes), ['Order', 'Token', 'User']);
    assert.deepEqual(s.partes.map((p) => [p.nFicheiros, p.rotas.length]), [[3, 2], [3, 2], [3, 2]]);
  });
  test('Python: módulos pelas pastas que se repetem, rotas pelos decoradores, tabelas pelas classes', () => {
    const l = ['artigos', 'perfis', 'contas'].flatMap((n) => [f(`loja/${n}/__init__.py`, ''), f(`loja/${n}/models.py`, `class M(Base):\n    __tablename__ = '${n}'\n    id = Column(Integer)\n    nome = db.Column(db.String)\n`), f(`loja/${n}/views.py`, `from loja.${n}.models import M\n\n@bp.route('/api/${n}/<int:id>', methods=('GET', 'DELETE'))\ndef ver(id):\n    return M\n\n@router.post('/api/${n}')\nasync def criar():\n    return 1\n`)]);
    const s = servidor(lerCodigo(indiceDe(l)));
    assert.deepEqual(nomes(s.partes), ['Artigos', 'Contas', 'Perfis']);
    assert.deepEqual(s.partes[0].rotas.sort(), ['DELETE /api/artigos/:id', 'GET /api/artigos/:id', 'POST /api/artigos']);
    assert.deepEqual(s.partes.map((p) => p.tabelas), [['artigos'], ['perfis'], ['contas']]);
  });
  test('rotas de outras linguagens', () => {
    const r = (p, t) => outline.outlineOf(p, t).symbols.filter((s) => s.k === 'route').map((s) => s.n);
    assert.deepEqual(r('a/rotas.go', 'package a\nfunc R(r *gin.RouterGroup) {\n\tr.GET("/feed", Ver)\n\tr.POST("/x", Criar)\n}\n'), ['GET /feed', 'POST /x']);
    assert.deepEqual(r('a/A.java', 'class A {\n  @GetMapping("/feed")\n  public String ver() { return map.get("/nada"); }\n}\n'), ['GET /feed']);
  });
  test('duas partes que precisam uma da outra são uma dificuldade, com o ficheiro que as prende', () => {
    const dep = (p, l) => f(p, `${l.map((x, i) => `const x${i} = require('${x}');`).join('\n')}\nfunction faz() {\n  return 1;\n}\nmodule.exports = { faz };\n`);
    const l = [...LOJA, dep('server/modulos/marcar/a.js', ['../caixa/rotas']), dep('server/modulos/marcar/b.js', ['../caixa/rotas']), dep('server/modulos/caixa/c.js', ['../marcar/rotas'])];
    const d = lerCodigo(indiceDe(l)).dificuldades.find((x) => x.tipo === 'circulo');
    assert.match(d.frase, /«Caixa» e «Marcar»|«Marcar» e «Caixa»/); assert.deepEqual(d.numeros, [2, 2]);
  });
  test('sem código, di-lo', () => { assert.throws(() => lerCodigo(indiceDe([f('README.md', '# x')])), /Não encontrei código/); });
});

describe('do que se leu ao desenho', () => {
  const indice = indiceDe(LOJA); const snapshot = { diagrams: [], requirements: requisitos };
  const primeiro = () => desenhar({ leitura: lerCodigo(indice), snapshot, indice, nome: 'Salão' });

  test('todas as setas entre código existem no código, e ler outra vez não muda nada', () => {
    const d = primeiro();
    assert.deepEqual(d.ficheiros.map((x) => x.path.split('/').pop()), ['contexto.json', 'contentores.json', 'componentes.json', 'areas-e-modulos.json', 'estado-actual.md']);
    for (const x of d.ficheiros.filter((y) => /componentes|contentores/.test(y.path))) { const r = Blocos.open(indice).compare(JSON.parse(x.content), {}); assert.equal(r.errors, 0, x.path); assert.deepEqual([...r.edges.values()].filter((e) => e.level !== 'ok'), [], x.path); }
    const snap = snapDe(d.ficheiros, { requirements: requisitos }); const dois = desenhar({ leitura: lerCodigo(indice, { desenhadas: jaDesenhado(snap).aplicacoes }), snapshot: snap, indice, nome: 'Salão' });
    assert.equal(dois.nada, true, JSON.stringify(dois.mudou));
    assert.deepEqual(d.areas.map((a) => [a.nome, `${a.com}/${a.total}`, a.partes.map((p) => p.nome), a.sem]), [['Marcações', '2/3', ['Marcar'], ['Depressa']], ['Fecho do dia', '1/1', ['Caixa'], []]]);
    assert.match(d.ficheiros.at(-1).content, /### Marcar[\s\S]*Cumpre:\*\* Marcações \(2 de 3\)/);
  });
  test('o nome, a frase e as ligações que uma pessoa deu ficam; o módulo novo entra, o que se apagou sai', () => {
    const fs1 = primeiro().ficheiros.map((x) => { if (!x.path.endsWith('componentes.json')) return x; const d = JSON.parse(x.content); const m = d.components.find((c) => c.label === 'Marcar'); Object.assign(m, { label: 'Marcações da casa', sublabel: 'horas livres', drilldowns: [{ href: 'contexto.html', label: 'Dados' }] }); d.connections.push({ from: 'caixa', to: 'clientes', label: 'pergunta quem é' }); return { ...x, content: JSON.stringify(d) }; });
    const snap = snapDe(fs1, { requirements: requisitos });
    const agora = indiceDe([...LOJA.filter((x) => !x.path.includes('/clientes/') && x.path !== 'server/server.js'), f('server/server.js', "const a = require('./modulos/marcar/rotas');\nconst b = require('./modulos/caixa/rotas');\nconst c = require('./modulos/vales/rotas');\nmodule.exports = { a, b, c };\n"), f('server/modulos/vales/rotas.js', `const db = require('../../db');\n${rota('post', '/api/vales')}\n${rota('get', '/api/vales')}\nmodule.exports = { db };\n`), f('server/modulos/vales/regras.js', 'function vale() {\n  return 1;\n}\nmodule.exports = { vale };\n'), f('server/modulos/vales/texto.js', 'function texto() {\n  return 1;\n}\nmodule.exports = { texto };\n')]);
    const d = desenhar({ leitura: lerCodigo(agora, { desenhadas: jaDesenhado(snap).aplicacoes }), snapshot: snap, indice: agora, nome: 'Salão' });
    assert.deepEqual([nomes(d.mudou.entram), nomes(d.mudou.saem)], [['Vales'], ['Clientes']]);
    const c = JSON.parse(d.ficheiros.find((x) => x.path.endsWith('componentes.json')).content);
    const m = c.components.find((x) => x.id === 'marcar'); assert.deepEqual([m.label, m.sublabel, m.drilldowns.length], ['Marcações da casa', 'horas livres', 1]);
    assert.ok(!c.connections.some((l) => l.to === 'clientes'));
  });
  test('um desenho em que duas caixas apontam para as mesmas pastas volta a fazer-se, com os nomes que ainda servem', () => {
    const fs1 = primeiro().ficheiros.map((x) => { if (!x.path.endsWith('componentes.json')) return x; const d = JSON.parse(x.content); const de = (l) => d.components.find((c) => c.label === l); de('Marcar').label = 'Marcações da casa'; for (const n of ['Vendas', 'Recibos']) d.components.push({ id: n.toLowerCase(), type: 'backend', label: n, sources: [...de('Caixa').sources, ...de('Clientes').sources] }); return { ...x, content: JSON.stringify(d) }; });
    const snap = snapDe(fs1); const d = desenhar({ leitura: lerCodigo(indice, { desenhadas: jaDesenhado(snap).aplicacoes }), snapshot: snap, indice, nome: 'Salão' });
    assert.deepEqual([d.mudou.entram, nomes(d.mudou.saem)], [[], ['Recibos', 'Vendas']]);
    assert.ok(JSON.parse(d.ficheiros.find((x) => x.path.endsWith('componentes.json')).content).components.some((c) => c.label === 'Marcações da casa'));
  });
  test('uma ligação que alguém desenhou e o código não mostra fica, e diz-se', () => {
    const fs1 = primeiro().ficheiros.map((x) => { if (!x.path.endsWith('componentes.json')) return x; const d = JSON.parse(x.content); d.connections.push({ from: 'caixa', to: 'clientes', label: 'pergunta quem é' }); return { ...x, content: JSON.stringify(d) }; });
    const snap = snapDe(fs1); const d = desenhar({ leitura: lerCodigo(indice, { desenhadas: jaDesenhado(snap).aplicacoes }), snapshot: snap, indice, nome: 'Salão' });
    assert.deepEqual(d.porConfirmar, [{ onde: 'Server', de: 'Caixa', para: 'Clientes' }]); assert.equal(d.nada, true);
  });
});

describe('a IA dá nomes, e mais nada', () => {
  const leitura = () => lerCodigo(indiceDe(LOJA));
  const input = () => { const l = leitura(); return paraNomear(l, servidor(l), { soltosDe: 1 }); };
  test('não inventa partes, não repete nomes, e recusa frases que não dizem nada', () => {
    const i = input(); const P = (n) => i.partes.find((p) => p.nome === n).id;
    const { result, dropped } = nomearPartes.validate({ partes: [{ id: P('Marcar'), nome: 'Marcações', frase: 'horas livres e marcar.' }, { id: P('Caixa'), nome: 'Marcações', frase: 'é responsável por gerir' }, { id: 'P99', nome: 'Motor', frase: 'inventada' }, { id: P('Base de dados'), nome: 'Outra', frase: 'x' }], novas: [{ nome: 'Só um', ficheiros: ['F1'] }, { nome: 'Fantasma', ficheiros: ['F77', 'F78'] }], arruma: [{ ficheiro: 'F1', parte: P('Base de dados') }], setas: i.setas.slice(0, 1).map((s) => ({ id: s.id, frase: 'usa' })) }, { input: i });
    assert.deepEqual(result.partes.map((p) => [p.nome, p.frase]), [['Marcações', 'horas livres e marcar']]);
    assert.deepEqual([result.novas, result.arruma, result.setas], [[], [], []]); assert.ok(dropped >= 5);
  });
  test('o que ela arruma muda de dono, e tudo se conta outra vez', async () => {
    const indice = indiceDe(LOJA); let pedido = null;
    const p = await sinc.sincronizar({ project: { id: 'p', name: 'Salão' }, indice, snapshot: { diagrams: [], requirements: requisitos }, pedirIA: async (i) => { pedido = i; return { costUsd: 0.01, result: nomearPartes.validate({ aplicacao: { nome: 'Servidor', frase: 'guarda as marcações' }, partes: i.partes.filter((x) => x.novo).map((x) => ({ id: x.id, nome: `${x.nome} do salão`, frase: 'o que se faz aqui' })), setas: i.setas.map((s) => ({ id: s.id, frase: 'as horas livres' })) }, { input: i }).result }; } });
    assert.equal(pedido.nome, 'Server'); assert.deepEqual([p.ia.usada, p.ia.pedidos, p.ia.custoUsd], [true, 1, 0.01]);
    assert.deepEqual(nomes(p.aplicacoes[0].partes).filter((n) => /salão/.test(n)).length >= 3, true); assert.equal(p.aplicacoes[0].nome, 'Servidor');
    // Aceite: da vez seguinte já tudo tem nome, e não se pede nada.
    let outra = 0; const snap = snapDe(p.ficheiros, { requirements: requisitos }); const q = await sinc.sincronizar({ project: { id: 'p', name: 'Salão' }, indice, snapshot: snap, pedirIA: async () => { outra += 1; return { error: 'x' }; } });
    assert.deepEqual([outra, q.nada, q.aplicacoes[0].nome], [0, true, 'Servidor']);
  });
  test('sem resposta da IA, o desenho sai na mesma, com os nomes das pastas', async () => {
    const p = await sinc.sincronizar({ project: { id: 'p', name: 'Salão' }, indice: indiceDe(LOJA), snapshot: { diagrams: [] }, pedirIA: async () => { throw new Error('Sem crédito.'); } });
    assert.deepEqual([p.ia.usada, p.ia.erro, p.nada], [false, 'Sem crédito.', false]); assert.ok(p.ficheiros.length >= 4);
    // Quando ela voltar, ainda se lhe pergunta: «2 rotas» não é o que a parte faz.
    let pediu = 0; await sinc.sincronizar({ project: { id: 'p', name: 'Salão' }, indice: indiceDe(LOJA), snapshot: snapDe(p.ficheiros), pedirIA: async (i) => { pediu = i.partes.filter((x) => x.novo).length; return { error: 'x' }; } }); assert.ok(pediu >= 2);
  });
  test('juntar ficheiros soltos numa parte nova tira-os de onde estavam', () => {
    const l = leitura(); const a = servidor(l); const no = `${a.id}/${a.partes.find((p) => p.nome === 'Marcar').id}`; const alvo = a.partes.find((p) => p.nome === 'Marcar').caminhos.slice(0, 2);
    const { desenhadas } = comNomes(l, [{ app: a.id, result: { aplicacao: {}, partes: [{ no, nome: 'Marcações', frase: '' }], arruma: [], novas: [{ nome: 'Mensagens', frase: '', ficheiros: alvo }], setas: [], fora: [] } }]);
    const partes = desenhadas.find((x) => x.id === a.id).partes; assert.deepEqual(partes.at(-1).fontes, alvo); assert.ok(!partes.find((p) => p.nome === 'Marcações').fontes.some((x) => alvo.includes(x)));
  });
  test('a proposta guarda-se fora do projecto, e as páginas não recebem o texto dos ficheiros', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sinc-')); assert.equal(await sinc.ler(dir, 'p1'), null);
    await sinc.guardar(dir, 'p1', { em: 'x', ficheiros: [{ path: 'a.json', content: 'segredo' }] });
    assert.deepEqual(sinc.paraVer(await sinc.ler(dir, 'p1')), { em: 'x', ficheiros: ['a.json'] }); assert.ok(fs.existsSync(path.join(dir, 'leituras', 'p1.json')));
  });
});

test('«sincroniza o repositório», escrito numa caixa qualquer, é o botão; um pedido de trabalho não é', () => {
  const fonte = fs.readFileSync(path.join(__dirname, '..', 'public', 'nova', 'sincronizar.js'), 'utf8');
  const re = new Function(`return ${fonte.match(/const pedeSincronizar = (.*);\n/)[1]}`)();
  for (const t of ['sincroniza o repositório', 'Sincronizar repositorio', 'Por favor, lê o repositório outra vez', 'podes analisar o código todo?', 'sync repo']) assert.equal(re(t), true, t);
  for (const t of ['Quero que o dono possa ler o recibo', 'A página de sincronizar está lenta', 'Muda o botão que lê o repositório para verde. Depois avisa.', 'actualiza o preço']) assert.equal(re(t), false, t);
});
