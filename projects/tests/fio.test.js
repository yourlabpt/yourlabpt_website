/** O fio do negócio ao código (public/nova/fio.js): o que liga cada coisa às outras, e de onde vem cada ligação. */
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const Fio = require('../public/nova/fio');
const { codeIndex } = require('../lib/code-outline');
const nova = require('../lib/nova');
const { porLigar, doProjecto } = require('../lib/nova-fio');
const novoPedido = require('../lib/nova-pedido');

const FICHEIROS = [
  { path: 'server/lib/agenda/rotas.js', content: "app.post('/api/agenda', (req, res) => res.json(marcar(req)));\napp.get('/api/agenda/:id', (req, res) => res.json(ler(req)));\nfunction marcar(req) { return guardar(req); }\n" },
  { path: 'server/lib/caixa/index.js', content: "function fecharDia() { return somar(); }\nconst trabalhos = { 'fecho_diario': fecharDia };\n" },
  { path: 'server/lib/base.js', content: 'db.exec(`CREATE TABLE marcacoes (id TEXT, hora TEXT)`);\n' },
];
const base = (mais = {}) => ({
  areas: [{ id: 'agenda', nome: 'Agenda' }, { id: 'acoes', nome: 'Ações' }],
  requisitos: [
    { chave: 'agenda/FR-1', numero: 'FR-1', area: 'agenda', nome: 'Marcar uma hora livre', texto: '', tudo: 'Marcar uma hora livre. O pedido vai a `POST /api/agenda` e fica em `marcacoes`.' },
    { chave: 'agenda/FR-2', numero: 'FR-2', area: 'agenda', nome: 'Ver a marcação', texto: '', tudo: 'Abre com `GET …/agenda/:id`.' },
    { chave: 'acoes/FR-3', numero: 'FR-3', area: 'acoes', nome: 'Fechar o dia', texto: '', tudo: 'Corre `fecho_diario` à meia-noite.' },
  ],
  blocos: [{ id: 'srv', nome: 'Servidor', tipo: 'aplicacao', ficheiros: ['server'] }, { id: 'b1', nome: 'Agenda', tipo: 'peca', pai: 'srv', ficheiros: ['server/lib/agenda'] }, { id: 'b2', nome: 'Acções', tipo: 'peca', pai: 'srv', ficheiros: ['server/lib/caixa'] }, { id: 'p', nome: 'Cliente', tipo: 'pessoa' }],
  ligacoes: [{ de: 'b1', para: 'b2' }],
  regras: [{ id: 'r1', nome: 'Duas marcações nunca ficam na mesma hora', texto: '' }],
  jornadas: [{ id: 'j1', nome: 'Marcar à noite', texto: '', passos: [{ nome: 'Escolhe a hora', bloco: 'b1', requisitos: ['FR-1'] }] }],
  decisoes: [{ id: 'd1', nome: 'Uma só caixa', texto: '', tudo: 'As contas ficam em server/lib/caixa/index.js.' }],
  indice: codeIndex(FICHEIROS),
  ...mais,
});
const agenda = (f) => f.modulos.find((m) => m.nome === 'Agenda');
const tem = (m, tipo) => m.itens[tipo].map((x) => `${x.id} ${x.de}`);

describe('Do negócio ao código', () => {
  test('a área e a parte com o mesmo nome são um só módulo, mesmo escritas de maneira diferente', () => {
    const f = Fio.fazer(base());
    assert.deepEqual(f.modulos.map((m) => m.nome), ['Agenda', 'Ações']);
    assert.deepEqual(agenda(f).pastas, ['server/lib/agenda']);
    assert.equal(f.modulo(agenda(f).precisa[0]).nome, 'Ações', 'um precisa do outro como as partes precisam');
  });
  test('um requisito encontra o código que nomeia: um endereço, o fim de um endereço, um trabalho e uma tabela', () => {
    const f = Fio.fazer(base());
    const de = (chave) => f.de(`requisito:${chave}`).proprios.filter((x) => /^(codigo|dados):/.test(x.id)).map((x) => x.id);
    assert.deepEqual(de('agenda/FR-1').sort(), ['codigo:server/lib/agenda/rotas.js#POST /api/agenda', 'dados:marcacoes']);
    assert.deepEqual(de('agenda/FR-2'), ['codigo:server/lib/agenda/rotas.js#GET /api/agenda/:id']);
    assert.equal(de('acoes/FR-3').length, 1);
    assert.deepEqual([f.contas.noCodigo, f.noCodigo('agenda/FR-1')], [3, true]);
  });
  test('e da função volta-se à promessa e ao módulo', () => {
    const f = Fio.fazer(base());
    const x = f.doCodigo('server/lib/agenda/rotas.js', 'POST /api/agenda');
    assert.deepEqual(x.requisitos.map((y) => y.id), ['requisito:agenda/FR-1']);
    assert.equal(f.modulo(x.modulo).nome, 'Agenda');
  });
  test('diz de onde vem cada ligação, e uma parecença nunca passa por certa', () => {
    const m = agenda(Fio.fazer(base()));
    assert.deepEqual(tem(m, 'jornada'), ['jornada:j1 dito'], 'o passo da jornada diz que parte ajuda');
    assert.deepEqual(tem(m, 'regra'), ['regra:r1 talvez'], 'só fala das mesmas coisas');
    assert.ok(m.falta.includes('razao'), 'uma parecença não chega para dizer que há um porquê');
    assert.deepEqual(tem(Fio.fazer(base()).modulos[1], 'decisao'), ['decisao:d1 lido'], 'a decisão nomeia o ficheiro');
  });
  test('duas áreas que parecem feitas pela mesma parte continuam a ser dois módulos', () => {
    const f = Fio.fazer({
      areas: [{ id: 'atendimento', nome: 'Atendimento e conversas' }, { id: 'webhooks', nome: 'Webhooks de atendimento' }, { id: 'pessoas', nome: 'Pessoas' }],
      requisitos: [{ chave: 'atendimento/A', area: 'atendimento', nome: 'Responder' }, { chave: 'webhooks/B', area: 'webhooks', nome: 'Receber' }, { chave: 'pessoas/C', area: 'pessoas', nome: 'Juntar' }],
      blocos: [{ id: 'x', nome: 'Assistente de atendimento', tipo: 'peca', ficheiros: ['lib/bots'] }, { id: 'y', nome: 'Pessoas', tipo: 'peca', ficheiros: ['lib/pessoas'] }],
      jornadas: [{ id: 'j', nome: 'Falar', passos: [{ nome: 'Responde', bloco: 'x' }] }],
    });
    assert.equal(f.modulos.length, 3);
    for (const nome of ['Atendimento e conversas', 'Webhooks de atendimento']) {
      const m = f.modulos.find((x) => x.nome === nome);
      assert.deepEqual([m.itens.requisito.length, tem(m, 'bloco'), tem(m, 'jornada')], [1, ['bloco:x talvez'], ['jornada:j talvez']], nome);
    }
    assert.deepEqual(tem(f.modulos.find((x) => x.nome === 'Pessoas'), 'bloco'), ['bloco:y lido'], 'o mesmo nome, mesmo sendo uma palavra comum');
  });
  test('um endereço de outro sítio não serve só por acabar na mesma palavra', () => {
    const indice = codeIndex([{ path: 'server/admin/cartoes.js', content: "app.post('/api/admin/cartoes/:negocioId/bloquear', (req, res) => res.end());\n" }, { path: 'server/lib/agenda/rotas.js', content: "app.post('/api/sessoes/:token/calendario/:acao', (req, res) => res.end());\n" }]);
    const r = { chave: 'agenda/F', area: 'agenda', nome: 'Bloquear horas', tudo: 'Por `POST …/calendario/bloquear`.' };
    assert.deepEqual(Fio.fazer(base({ requisitos: [r], indice })).de('requisito:agenda/F').proprios.filter((x) => x.id.startsWith('codigo:')).map((x) => x.id), ['codigo:server/lib/agenda/rotas.js#POST /api/sessoes/:token/calendario/:acao']);
  });
  test('uma rota montada por partes também se encontra, e a de outro sítio não a substitui', () => {
    const helper = "function registar(app, getDb) {\n  const base = '/api/digitalize/sessoes/:token/notas';\n  const rota = (metodo, caminho, fazer) => app[metodo](`${base}${caminho}`, async (req, res) => { res.json(await fazer(getDb(), req)); });\n  rota('post', '', (db, r) => notas.criar(db, r));\n  rota('post', '/arrumar', (db, r) => notas.arrumar(db, r));\n}\n";
    const porParametro = "function rotas(app, base) {\n  app.post(base, (req, res) => res.json(1));\n  app.put(`${base}/:id/foto`, (req, res) => res.json(2));\n}\nfunction montar(app) { rotas(app, '/api/digitalize/sessoes/:token/pessoas'); }\n";
    const admin = "app.post('/api/admin/negocios/:id/notas', (req, res) => res.end());\napp.post('/api/digitalize/sessoes/:token/calendario', (req, res) => res.end());\napp.post('/api/digitalize/sessoes/:token/calendario/horario', (req, res) => res.end());\napp.post('/api/digitalize/sessoes/:token/calendario/:id', (req, res) => res.end());\n";
    const indice = codeIndex([{ path: 'server/notas.js', content: helper }, { path: 'server/pessoas.js', content: porParametro }, { path: 'server/admin.js', content: admin }]);
    assert.deepEqual(indice.files.flatMap((f) => f.symbols.filter((s) => s.k === 'route').map((s) => s.n)).slice(0, 4), ['POST /api/digitalize/sessoes/:token/notas', 'POST /api/digitalize/sessoes/:token/notas/arrumar', 'POST /api/digitalize/sessoes/:token/pessoas', 'PUT /api/digitalize/sessoes/:token/pessoas/:id/foto']);
    const req = (n, tudo) => ({ chave: `agenda/${n}`, area: 'agenda', nome: n, tudo });
    const lista = [req('a', '`POST …/notas`'), req('b', '`PUT …/pessoas/:id/foto`'), req('c', '`POST …/calendario`'), req('d', '`POST …/calendario/horario`')];
    const f = Fio.fazer(base({ requisitos: lista, indice }));
    const de = (n) => f.de(`requisito:agenda/${n}`).proprios.map((x) => x.id.split('#')[1]).filter(Boolean);
    assert.deepEqual(['a', 'b', 'c', 'd'].map((n) => de(n)), [['POST /api/digitalize/sessoes/:token/notas'], ['PUT /api/digitalize/sessoes/:token/pessoas/:id/foto'], ['POST /api/digitalize/sessoes/:token/calendario'], ['POST /api/digitalize/sessoes/:token/calendario/horario']]);
    // Sem a rota certa no código, não se mostra a de outro sítio só por acabar em «notas».
    const sem = Fio.fazer(base({ requisitos: lista, indice: codeIndex([{ path: 'server/pessoas.js', content: porParametro }, { path: 'server/admin.js', content: admin }]) }));
    assert.deepEqual(sem.de('requisito:agenda/a').proprios, []);
  });
  test('manda o código que os requisitos nomeiam, e não o nome parecido', () => {
    const rotas = (pasta, l) => ({ path: `server/${pasta}/rotas.js`, content: l.map((n) => `app.post('/api/${pasta}/${n}', (req, res) => res.end());`).join('\n') });
    const nomes = Array.from({ length: 10 }, (_, i) => `accao${i}`);
    const ecra = { path: 'app/redes.js', content: `function mostrar() {\n${nomes.map((n) => `  fetch('/api/publicar/${n}');`).join('\n')}\n}\n` };
    const indice = codeIndex([rotas('publicar', nomes), rotas('conta', ['entrar', 'sair']), ecra, { path: 'scripts/limpar.js', content: "correr('limpeza_diaria');\n" }, { path: 'server/conta/limpar.js', content: "function limpar() {\n  return fila('limpeza_diaria');\n}\n" }]);
    const bl = (id, nome, f) => ({ id, nome, tipo: 'peca', ficheiros: [f] });
    const f = Fio.fazer({
      areas: [{ id: 'sociais', nome: 'Redes' }, { id: 'avisos', nome: 'Avisos da conta de redes' }],
      requisitos: [...['accao0', 'accao1', 'accao2'].map((n) => ({ chave: `sociais/${n}`, area: 'sociais', nome: n, tudo: `\`POST /api/publicar/${n}\`` })), ...['entrar', 'sair'].map((n) => ({ chave: `avisos/${n}`, area: 'avisos', nome: n, tudo: `\`POST /api/conta/${n}\`` })), { chave: 'avisos/limpar', area: 'avisos', nome: 'Limpar', tudo: 'O trabalho `limpeza_diaria` corre à noite.' }],
      blocos: [bl('gestor', 'Gestor', 'server/publicar'), bl('conta', 'Contas', 'server/conta'), bl('ecra', 'Ecrã de publicar', 'app'), bl('guioes', 'Guiões', 'scripts'), bl('engano', 'Avisos de redes', 'server/nada')], indice,
    });
    const m = (n) => f.modulos.find((x) => x.nome === n);
    assert.deepEqual(tem(m('Redes'), 'bloco').sort(), ['bloco:ecra lido', 'bloco:gestor lido'], 'o ecrã que chama os endereços dela também é dela');
    assert.deepEqual(tem(m('Avisos da conta de redes'), 'bloco'), ['bloco:conta lido']);
    assert.deepEqual(f.de('requisito:avisos/limpar').proprios.map((x) => x.id), ['codigo:server/conta/limpar.js#limpar'], 'o mesmo nome num guião não conta, quando o servidor também o tem');
  });
  test('um sim fica, e a um não não se volta a perguntar', () => {
    const sim = Fio.fazer(base({ fios: [{ a: 'area:agenda', b: 'regra:r1', sim: true }] }));
    assert.deepEqual(tem(agenda(sim), 'regra'), ['regra:r1 dito']);
    assert.ok(!agenda(sim).falta.includes('razao'));
    assert.equal(sim.porConfirmar.length, 0);
    const nao = Fio.fazer(base({ fios: [{ a: 'regra:r1', b: 'area:agenda', sim: false }] }));
    assert.deepEqual([tem(agenda(nao), 'regra'), nao.porConfirmar], [[], []]);
  });
  test('uma ligação a uma coisa que já não existe não estraga nada', () => {
    const f = Fio.fazer(base({ fios: [{ a: 'area:foi-se', b: 'regra:r1', sim: true }], indice: null }));
    assert.equal(f.leu, false);
    assert.equal(f.contas.noCodigo, 0);
    assert.deepEqual(Fio.fazer({}).modulos, []);
  });
});

describe('Guardar e usar as ligações', () => {
  const projecto = () => ({ id: 'p', name: 'X', projectType: 'interno', requirements: [], workItems: [], workspace: { snapshot: { requirements: [{ capability: 'agenda', title: 'Agenda', requirements: [{ id: 'FR-1', title: 'Marcar uma hora', shall: 'Marca.', type: 'functional' }] }, { capability: 'caixa', title: 'Caixa', requirements: [{ id: 'FR-2', title: 'Fechar o dia', shall: 'Soma.', type: 'functional' }] }], decisions: [{ file: 'yourlab/decisions/0001-a.md', title: 'Guardar em papel', decision: 'As contas imprimem-se todas as noites.', status: 'accepted' }] } }, nova: { regras: [{ id: 'reg_1', texto: 'Ninguém entra depois das sete', quem: 'a dona' }] } });
  const quem = { nome: 'Rita', quemId: 'u' };
  test('só guarda coisas que se conhecem, e a última palavra é que vale', () => {
    const p = projecto();
    nova.aplicar(p, { op: 'fios_guardar', args: { sim: [{ a: 'area:agenda', b: 'regra:reg_1', porque: 'Fecha a agenda.' }, { a: 'nada', b: 'regra:reg_1' }] } }, quem);
    assert.deepEqual(nova.ler(p).fios.map(({ a, b, sim, porque }) => [a, b, sim, porque]), [['area:agenda', 'regra:reg_1', true, 'Fecha a agenda.']]);
    nova.aplicar(p, { op: 'fios_guardar', args: { nao: [{ a: 'regra:reg_1', b: 'area:agenda' }] } }, quem);
    assert.deepEqual(nova.ler(p).fios.map((x) => x.sim), [false]);
    assert.throws(() => nova.aplicar(p, { op: 'fios_guardar', args: { sim: [] } }, quem), /o que quer ligar/);
  });
  test('à IA vai só o que ainda não está ligado, com nomes curtos', () => {
    const p = projecto();
    const antes = porLigar(p);
    assert.deepEqual(antes.modulos.map((m) => [m.id, m.no]), [['M1', 'area:agenda'], ['M2', 'area:caixa']]);
    assert.deepEqual(antes.itens.map((x) => x.id), ['R1', 'D1']);
    nova.aplicar(p, { op: 'fios_guardar', args: { sim: [{ a: 'area:agenda', b: 'regra:reg_1' }] } }, quem);
    assert.deepEqual(porLigar(p).itens.map((x) => x.id), ['D1']);
  });
  test('um pedido traz a regra do módulo de que fala, mesmo sem nenhuma palavra em comum', () => {
    const p = projecto();
    const texto = 'Quero marcar uma hora na agenda por telefone';
    const com = () => novoPedido.ligaveis(p, { texto }).itens.findIndex((x) => /depois das sete/.test(x.nome));
    nova.aplicar(p, { op: 'fios_guardar', args: { sim: [{ a: 'area:agenda', b: 'regra:reg_1' }] } }, quem);
    assert.ok(com() >= 0);
    assert.ok(doProjecto(p).falaDe(texto).length);
  });
});
