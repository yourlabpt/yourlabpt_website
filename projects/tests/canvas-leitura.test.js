/**
 * Reading the canvas: every aspect has a full guide, the score is counted by code from words that
 * are really there, a sentence that would fit any project never reaches a person, and a competitor
 * only climbs a step with proof. What nobody knows is never a no.
 */
const test = require('node:test');
const assert = require('node:assert/strict');

const G = require('../public/nova/canvas-guia');
const CM = require('../public/nova/canvas-model');
const { canvasLer, canvasConcorrente } = require('../lib/packs-canvas');
const leitura = require('../lib/canvas-leitura');
const nova = require('../lib/nova');
const pesquisa = require('../lib/pesquisa');

const eu = { nome: 'Ana', quemId: 'u1', agora: '2026-12-29T10:00:00.000Z' };
const projecto = (n = {}, mais = {}) => ({ id: 'p', name: 'Cozinha a horas', projectType: 'interno', description: 'Uma cozinha que se aluga à hora a quem faz bolos.', requirements: [], ...mais, nova: nova.normalizar(n) });
const fazer = (p, op, args) => nova.aplicar(p, { op, args }, eu);

test('every aspect of the board has its guide: what it is, five questions, five steps, and what it holds in the others', () => {
  assert.deepEqual(G.ASPECTOS.map((a) => a.id), CM.boxes().map((b) => b.id));
  for (const a of G.ASPECTOS) {
    assert.equal(CM.by(a.id).name, G.nome(a.id));
    assert.deepEqual(CM.by(a.id).ask, a.pontos.map((p) => p.pergunta), 'one place asks the questions');
    assert.equal(a.pontos.length, 5); assert.equal(a.degraus.length, 5);
    for (const l of [a.pontos, a.degraus]) assert.equal(new Set(l.map((x) => x.id)).size, 5);
    for (const p of a.pontos) { assert.match(p.pergunta, /\?$/); assert.ok(p.vago && p.bom, `${a.id}.${p.id}`); }
    for (const m of a.muda) assert.ok(G.de(m.para) && m.para !== a.id);
    const tudo = JSON.stringify(a);
    assert.doesNotMatch(tudo, /\s[—–]\s/); assert.equal(G.feita(`${a.eo} ${a.porque} ${a.ler} ${a.pontos.map((p) => p.bom).join(' ')}`), '', 'the guide does not say what it forbids');
  }
  assert.ok(G.ASPECTOS.some((a) => a.degraus.some((d) => d.fora)));
});

test('a sentence that would fit any project is recognised, and one of this project is not', () => {
  const material = 'A dona do salão perde marcações porque está a cortar cabelo quando o telefone toca.';
  for (const f of ['É fundamental garantir a qualidade do serviço prestado.', 'A solução deve ser robusta e escalável.', 'Queremos melhorar a experiência dos nossos clientes.', 'O processo faz-se de forma eficiente e integrada.', 'Num mercado cada vez mais digital, é preciso inovar.', 'Trata-se de uma plataforma inovadora para gerir tudo.', 'Os objectivos devem estar alinhados com a estratégia.']) assert.notEqual(G.vazio(f, material), '', f);
  for (const f of ['A dona perde marcações a meio de um corte.', 'Quem telefona ao salão não é atendido.', 'O telefone toca, e ela tem as mãos no cabelo de outra.']) assert.equal(G.vazio(f, material), '', f);
  assert.equal(G.vazio('Uma solução inovadora, disse a dona do salão.', `${material} «solução inovadora»`), '', 'when the person said it, it is theirs');
  assert.match(CM.hints('case', 'Uma solução inovadora.').join(' '), /serve a qualquer projecto/);
});

test('the words quoted must be there, and an amount is an amount', () => {
  assert.ok(G.citado('PORQUE está a cortar   cabelo', 'perde marcações porque está a cortar cabelo quando'));
  assert.ok(!G.citado('porque corta cabelo', 'porque está a cortar cabelo'));
  assert.ok(!G.citado('cabelo', 'está a cortar cabelo'), 'a loose word proves nothing');
  assert.ok(G.citado('19 euros', 'Plano Base 19 euros por mês'));
  for (const t of ['duas irmãs', 'até ao Natal', '12 euros', 'uma pessoa']) assert.ok(G.quantifica(t), t);
  for (const t of ['o orçamento é curto', 'uma cozinha', 'depressa']) assert.ok(!G.quantifica(t), t);
});

const FONTES = [{ n: 1, onde: 'Canvas', texto: 'Duas irmãs, ao fim do dia. O orçamento é curto. A licença está em nome da Marta.', provadas: ['A licença está em nome da Marta.'] }, { n: 2, onde: 'Regras do negócio', texto: 'Quem não limpa paga a limpeza', provadas: [] }];
const ler = (r, aspecto = 'org') => canvasLer.validate({ sentido: 'São duas irmãs, ao fim do dia. A licença está só em nome da Marta, e o orçamento é curto.', ...r }, { input: { aspecto, fontes: FONTES } });

test('the score is ours: quotes that are not there, amounts that are missing and confirmations nobody gave do not count', () => {
  const { result, dropped } = ler({ pontos: [
    { id: 'gente', nivel: 'concreto', diz: 'Duas irmãs, ao fim do dia.', cita: 'Duas irmãs, ao fim do dia', fonte: 1 },
    { id: 'dinheiro', nivel: 'concreto', diz: 'O orçamento é curto.', cita: 'O orçamento é curto', fonte: 1, falta: 'Quantos euros têm as duas irmãs até abrir?' },
    { id: 'prazo', nivel: 'concreto', diz: 'Abre em Março.', cita: 'Abre em Março', fonte: 1 },
    { id: 'decide', nivel: 'concreto', diz: 'A licença está em nome da Marta.', cita: 'A licença está em nome da Marta', fonte: 1 },
  ] });
  assert.deepEqual(Object.fromEntries(Object.entries(result.pontos).map(([k, p]) => [k, p.nivel])), { gente: 'concreto', dinheiro: 'vago', prazo: 'nada', lei: 'nada', decide: 'confirmado' });
  assert.equal(result.pontos.dinheiro.falta, 'Quantos euros têm as duas irmãs até abrir?');
  assert.equal(result.pontos.prazo.falta, G.de('org').pontos[2].pergunta, 'what the AI did not ask, the guide asks');
  assert.equal(dropped, 1);
  assert.deepEqual(G.nota({ id: 'org', pontos: result.pontos }), { valor: 40, fechados: 2, de: 5 });
  assert.equal(G.nota({ id: 'org' }), null);
  assert.deepEqual(G.notaGeral({ org: { pontos: result.pontos } }), { valor: 40, lidos: 1, de: 8 }, 'what was not read is not a zero');
});

test('a reading of stock phrases is sent back, and never kept', () => {
  const { result } = ler({ sentido: 'É fundamental garantir a qualidade. A equipa deve trabalhar de forma eficiente. Custa 5000 euros às duas irmãs.' });
  assert.equal(result.sentido, '');
  assert.equal(result.fora.length, 3);
  assert.match(canvasLer.recheck(result), /menos de duas frases[\s\S]*serve a qualquer projecto[\s\S]*5000, que ninguém disse/);
  assert.equal(canvasLer.recheck(ler({}).result), '');
  const m = ler({ muda: [{ para: 'org', porque: 'A Marta tem a licença.' }, { para: 'risk', porque: 'Como a licença está em nome da Marta, a cozinha pára sem ela.' }, { para: 'risk', porque: 'A licença da Marta outra vez.' }, { para: 'arch', porque: 'É importante garantir a qualidade.' }], choques: [{ diz: 'A licença da Marta', fontes: [9] }] }).result;
  assert.deepEqual([m.muda.map((x) => x.para), m.choques], [['risk'], []]);
});

test('what the project says is gathered from where it lives, and a change makes the reading old', () => {
  const p = projecto({ canvas: { '': { rascunho: { v: 1, respostas: { valor: { texto: 'Quem faz bolos não tem licença.', prova: 'provado', quem: 'a Marta' }, custos: { texto: 'A limpeza.', prova: 'por_provar' } } } } }, regras: [{ id: 'r1', texto: 'Quem não limpa paga a limpeza', quem: 'a Marta' }] });
  const n = nova.ler(p);
  const de = (id) => leitura.fontesDe(p, n, id, nova.perguntasDoCanvas(p));
  assert.ok(de('case').some((f) => /Quem faz bolos/.test(f.texto) && f.provadas.length === 1));
  assert.ok(!de('case').some((f) => f.onde.includes('Quanto custa')), 'each answer goes to its own aspect');
  assert.ok(de('org').some((f) => f.texto.includes('A limpeza.') && !f.provadas.length));
  const r = canvasLer.validate({ sentido: 'Quem faz bolos não os pode vender, porque não tem licença. A cozinha que se aluga à hora resolve isso.', pontos: [], degraus: [{ id: 'paraquem', cita: 'Quem faz bolos não tem licença', fonte: 1 }] }, { input: { aspecto: 'case', fontes: de('case') } }).result;
  nova.mercado.guardarLeitura(n, r, { em: eu.agora, marca: leitura.marcaDe(de('case')), run: 'x' });
  p.nova = nova.normalizar(n);
  const ve = () => nova.paraQuemVe(p, { id: 'u1', role: 'super_admin' });
  assert.equal(ve().leituras.case.velha, false);
  assert.equal(ve().nos.case.degraus.paraquem.estado, 'tem');
  fazer(p, 'canvas_responder', { bloco: 'valor', texto: 'Quem faz bolos perde encomendas de cafés.' });
  assert.equal(ve().leituras.case.velha, true);
  const cliente = nova.paraQuemVe({ ...p, clientEmail: 'c@x.pt' }, { id: 'c', role: 'client' });
  assert.ok(!cliente.leituras && !cliente.concorrentes && !cliente.nos, 'a client never sees the readings nor the competitors');
});

test('a competitor climbs a step only with words of a page about them', () => {
  const fontes = [
    { n: 1, titulo: 'Forno Livre', url: 'https://fornolivre.example/', texto: 'Aluga uma cozinha com licença por 15 euros à hora. Já temos 900 clientes.' },
    { n: 2, titulo: 'Forno Velho', url: 'https://outro.example/', texto: 'Uma padaria com 40 anos em Évora.' },
    { n: 3, titulo: 'Forno Livre cresce', url: 'https://jornal.example/', texto: 'O Forno Livre tem 900 clientes, segundo o registo.' },
  ];
  const v = (aspectos) => canvasConcorrente.validate({ aspectos }, { input: { nome: 'Forno Livre', site: 'https://www.fornolivre.example', fontes } });
  const { result, dropped } = v([{ id: 'case', como: 'Aluga a cozinha por 15 euros à hora.', fontes: [1], tem: [{ degrau: 'preco', cita: '15 euros à hora', fonte: 1 }, { degrau: 'tamanho', cita: 'Já temos 900 clientes', fonte: 1 }, { degrau: 'ganho', cita: 'ganhou muito', fonte: 1 }] }, { id: 'risk', como: 'Existe há 40 anos em Évora.', fontes: [2], tem: [{ degrau: 'anos', cita: 'com 40 anos em Évora', fonte: 2 }] }]);
  assert.deepEqual(Object.keys(result.aspectos), ['case']);
  assert.deepEqual(Object.keys(result.aspectos.case.degraus), ['preco']);
  assert.equal(dropped, 4);
  assert.deepEqual(Object.keys(v([{ id: 'case', tem: [{ degrau: 'tamanho', cita: 'tem 900 clientes', fonte: 3 }] }]).result.aspectos.case.degraus), ['tamanho'], 'somebody else says how big they are');
  assert.equal(v([{ id: 'case', como: 'É a solução completa e líder.', fontes: [1] }]).result.aspectos.case, undefined);
});

test('competitors are kept, compared and thrown away, and what a person marked stays', () => {
  const p = projecto();
  assert.throws(() => fazer(p, 'concorrente_guardar', { nome: 'X', site: 'isto não é' }), /não parece um site/);
  const { id } = fazer(p, 'concorrente_guardar', { nome: 'Forno Livre', site: 'fornolivre.example', faz: 'cozinhas à hora' });
  assert.throws(() => fazer(p, 'concorrente_guardar', { nome: 'forno livre' }), /Já está/);
  assert.equal(nova.ler(p).concorrentes[0].site, 'https://fornolivre.example/');
  const n = nova.ler(p);
  const prova = (cita) => ({ estado: 'tem', prova: cita, url: 'https://x.example' });
  nova.mercado.guardarConcorrente(n, id, { case: { como: 'Aluga.', fontes: [], degraus: { preco: prova('15 euros'), ganho: prova('ganhou 3 horas') } } }, { em: eu.agora, paginas: 3 });
  p.nova = nova.normalizar(n);
  assert.throws(() => fazer(p, 'degrau_marcar', { quem: id, aspecto: 'case', degrau: 'clientes', estado: 'tem' }), /Diga onde o viu/);
  fazer(p, 'degrau_marcar', { quem: id, aspecto: 'case', degrau: 'clientes', estado: 'nao', prova: 'liguei e disseram que não' });
  fazer(p, 'degrau_marcar', { quem: 'nos', aspecto: 'case', degrau: 'preco', estado: 'nao' });
  const m = nova.ler(p);
  nova.mercado.guardarConcorrente(m, id, { case: { como: 'Aluga.', fontes: [], degraus: { preco: prova('15 euros'), clientes: prova('Café Sol') } } }, { em: eu.agora, paginas: 2 });
  p.nova = nova.normalizar(m);
  const c = nova.ler(p).concorrentes[0];
  assert.deepEqual([c.aspectos.case.degraus.clientes.estado, c.aspectos.case.degraus.ganho], ['nao', undefined], 'the hand of a person wins, and what is no longer proved goes');
  assert.deepEqual(G.avanco('case', c.aspectos.case.degraus), { tem: 1, nao: 1, porSaber: 3, de: 5 });
  // A pasted page adds to what is there, and a later search does not throw it away.
  const k = nova.ler(p);
  nova.mercado.guardarConcorrente(k, id, { risk: { como: 'Sai-se no fim do mês.', fontes: [], degraus: { sair: { ...prova('cancele no fim do mês'), colado: true } } } }, { em: eu.agora, paginas: 1, soma: true });
  assert.ok(k.concorrentes[0].aspectos.case.degraus.preco && k.concorrentes[0].aspectos.risk.degraus.sair && k.concorrentes[0].paginas === 3);
  nova.mercado.guardarConcorrente(k, id, { case: { como: 'Aluga.', fontes: [], degraus: { preco: prova('15 euros') } } }, { em: eu.agora, paginas: 2 });
  assert.equal(k.concorrentes[0].aspectos.risk.degraus.sair.estado, 'tem');
  const f = G.aFrente(nova.ler(p).nos, nova.ler(p).concorrentes);
  assert.deepEqual(f.map((x) => [x.aspecto, x.degrau, x.certo]), [['case', 'preco', true]]);
  fazer(p, 'degrau_marcar', { quem: 'nos', aspecto: 'case', degrau: 'preco', estado: 'tem' });
  assert.deepEqual([G.aFrente(nova.ler(p).nos, nova.ler(p).concorrentes).length, G.soNos(nova.ler(p).nos, nova.ler(p).concorrentes).length], [0, 0]);
  const { anular } = fazer(p, 'concorrente_apagar', { id });
  assert.equal(nova.ler(p).concorrentes.length, 0);
  fazer(p, 'recuperar', { id: anular });
  assert.equal(nova.ler(p).concorrentes[0].nome, 'Forno Livre');
});

test('the searches cover the eight aspects, and a page counts once', async () => {
  const l = leitura.pesquisasDe({ nome: 'Forno Livre', site: 'fornolivre.example', faz: 'cozinhas à hora' });
  assert.equal(l.length, 3);
  assert.deepEqual(l[0].sitios, ['fornolivre.example']);
  assert.deepEqual(leitura.juntarPaginas([[{ n: 1, url: 'https://a.example/x' }], [{ n: 1, url: 'https://a.example/x/#y' }, { n: 2, url: 'https://b.example' }]]).map((f) => [f.n, f.url]), [[1, 'https://a.example/x'], [2, 'https://b.example']]);
  const dir = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'pesq-'));
  await pesquisa.guardar(dir, 'tvly-abcdefghijkl');
  let corpo;
  await pesquisa.procurar(dir, 'x y z', { sitios: ['a.example'], fetchImpl: async (_, o) => { corpo = JSON.parse(o.body); return { ok: true, status: 200, json: async () => ({ results: [] }) }; } });
  assert.deepEqual(corpo.include_domains, ['a.example']);
});

test('the reading gets the documents whole: the price in the second line, the option left out, what the diagram explains', () => {
  const { readWorkspace } = require('../lib/workspace-format');
  const snapshot = readWorkspace([
    { path: 'yourlab/project.md', content: '---\nname: Lavandaria\ntype: ideia\nstage: operations\n---\n\n## Propósito\nA roupa sai no dia certo.\n\n## Contexto\n- Quem lá trabalha são três pessoas.\n- Preços: 8 € por saco.\n\n## Características\n- Confiança: ninguém leva a roupa de outro — cada saco tem um talão\n\n## Assunções\n- Os clientes lêem as mensagens.\n' },
    { path: 'yourlab/decisions/0001-x.md', content: '---\nstatus: aceite\nkind: estrutura\napproved_by: Ana\n---\n\n# 1. Um talão por saco\n\n## Contexto\nA roupa trocava-se.\n\nAlternativas:\n- Etiquetas cosidas: estragam a roupa.\n\n## Decisão\nVamos dar um talão a cada saco.\n\n## Consequências\nQuem perde o talão espera.\n' },
    { path: 'yourlab/decisions/0002-y.md', content: '---\nstatus: proposta\nkind: estrutura\n---\n\n# 2. Mensagens só de dia\n\n## Contexto\nX.\n\n## Decisão\nVamos avisar só de dia.\n' },
  ]);
  const p = projecto({}, { workspace: { snapshot } });
  const de = (id) => leitura.fontesDe(p, nova.ler(p), id, []);
  assert.match(de('case').find((f) => /Contexto/.test(f.onde)).texto, /8 € por saco/, 'a line with a colon is something a person wrote');
  const arch = de('arch');
  const [um, dois] = arch.filter((f) => /^Decisão/.test(f.onde));
  assert.match(um.texto, /Etiquetas cosidas: estragam a roupa/); assert.match(um.onde, /aceite/); assert.equal(um.provadas.length, 1);
  assert.match(dois.onde, /proposta, por aceitar/); assert.equal(dois.provadas.length, 0);
  assert.match(de('qual').map((f) => f.texto).join('\n'), /Confiança: ninguém leva a roupa de outro\. Verifica-se: cada saco tem um talão/);
  assert.match(de('risk').find((f) => /Assunções/.test(f.onde)).onde, /ninguém as confirmou/);
  const docs = leitura.documentos(snapshot);
  assert.equal(docs.split('8 € por saco').length, 2, 'each document once');
});

test('what an AI wrote in canvas.md is not confirmed until a person approves the file', () => {
  const p = JSON.parse(JSON.stringify(require('../evals/_projectos.json').cozinha));
  p.id = 'p'; p.nova = nova.normalizar(p.nova);
  const provadas = () => leitura.fontesDe(p, nova.ler(p), 'qual', []).find((f) => /Metas de qualidade/.test(f.onde)).provadas;
  assert.ok(provadas().length);
  p.workspace.snapshot.approvals = [];
  assert.deepEqual(provadas(), []);
  // An AI that says «confirmado» only said that it is written: the mark is ours to give.
  assert.equal(ler({ pontos: [{ id: 'gente', nivel: 'confirmado', diz: 'Duas irmãs, ao fim do dia.', cita: 'Duas irmãs, ao fim do dia', fonte: 1 }] }).result.pontos.gente.nivel, 'concreto');
});
