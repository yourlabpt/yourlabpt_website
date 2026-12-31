/** Who answers each request, how Claude is asked, and the kinds of request a person can make on a page. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const motores = require('../lib/motores');
const llm = require('../lib/llm-call');
const settings = require('../lib/llm-provider-settings');
const packs = require('../lib/prompt-packs');
const { montar } = require('../lib/nova-ia');
const nova = require('../lib/nova');
const PedidoIA = require('../public/nova/pedido-ia');
const Caderno = require('../public/nova/caderno');

const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'motores-'));
const CHAVE = 'sk-ant-api03-chaveinventadaparatestes00';
const TODOS = { deepinfra: true, anthropic: true };

test('each kind of work has its model, and a person can change it for one request or for a method', () => {
  const quem = (o) => motores.escolher({ ligados: TODOS, ...o });
  assert.equal(quem({ pack: 'melhorar_texto' }).motor, 'rapido');
  assert.equal(quem({ pack: 'caderno_folha' }).motor, 'sonnet');
  assert.equal(quem({ pack: 'caderno_ler' }).motor, 'opus');
  assert.equal(quem({ pack: 'trabalhar_pagina' }).motor, 'sonnet');
  assert.deepEqual([quem({ pack: 'trabalhar_pagina', tipo: 'pensar' }).motor, quem({ pack: 'trabalhar_pagina', tipo: 'pensar' }).esforco], ['opus', 'high']);
  assert.equal(quem({ pack: 'caderno_ler', guardado: motores.normalizar({ packs: { caderno_ler: 'sonnet' } }) }).motor, 'sonnet');
  assert.equal(quem({ pack: 'caderno_ler', guardado: motores.normalizar({ packs: { caderno_ler: 'sonnet' } }), pedido: 'opus' }).motor, 'opus');
  for (const id of Object.keys(motores.DE)) assert.ok(packs.PACKS[id], id);
});

test('the effort is suggested with the model, and either is changed without the other', () => {
  const quem = (o) => { const r = motores.escolher({ ligados: TODOS, ...o }); return [r.motor, r.esforco]; };
  assert.deepEqual(quem({ pack: 'caderno_ler' }), ['opus', 'high']);
  assert.deepEqual(quem({ pack: 'caderno_ler', pedido: ':low' }), ['opus', 'low']);
  assert.deepEqual(quem({ pack: 'caderno_ler', pedido: 'sonnet' }), ['sonnet', 'high']);
  assert.deepEqual(quem({ pack: 'caderno_ler', pedido: 'sonnet:max' }), ['sonnet', 'max']);
  assert.deepEqual(quem({ pack: 'caderno_ler', pedido: 'rapido:max' }), ['rapido', '']);
  assert.deepEqual(quem({ pack: 'caderno_ler', pedido: 'outro:imenso' }), ['opus', 'high']);
});

test('what is suggested for each kind of request is changed in one place, and goes back', async () => {
  const d = pasta();
  let g = await motores.guardar(d, { tipos: { corrigir: 'opus:xhigh', pensar: ':max', nada: 'opus' }, packs: { caderno_corrigir: 'rapido', caderno_folha: ':high' } });
  assert.deepEqual([g.tipos, g.packs], [{ corrigir: 'opus:xhigh', pensar: ':max' }, { caderno_folha: ':high' }]);
  const quem = (o) => { const r = motores.escolher({ ligados: TODOS, guardado: g, ...o }); return `${r.motor}:${r.esforco}`; };
  assert.equal(quem({ pack: 'caderno_corrigir', tipo: 'corrigir' }), 'opus:xhigh');
  assert.equal(quem({ pack: 'trabalhar_pagina', tipo: 'pensar' }), 'opus:max');
  assert.equal(quem({ pack: 'trabalhar_pagina', tipo: 'pensar', pedido: 'sonnet:low' }), 'sonnet:low');
  assert.equal(quem({ pack: 'caderno_folha' }), 'sonnet:high');
  g = await motores.guardar(d, { tipos: { corrigir: '' } });
  assert.equal(quem({ pack: 'caderno_corrigir' }), 'sonnet:medium');
  const v = motores.paraVer(g, TODOS, { caderno_folha: 'Folha', caderno_corrigir: 'Corrigir' });
  assert.deepEqual(v.metodos.map((x) => [x.id, x.de, x.esforco]), [['caderno_folha', 'sonnet', 'high']]);
  assert.deepEqual(v.tipos.find((x) => x.id === 'pensar'), { id: 'pensar', nome: 'Pensar a fundo', pagina: '', trabalho: 'Pensar a fundo', de: 'opus', deEsforco: 'high', escolhido: '', esforco: 'max' });
});

test('without a key for Claude the work goes on and says so; what a person chose is not changed behind their back', () => {
  const so = { deepinfra: true, anthropic: false };
  const r = motores.escolher({ pack: 'caderno_ler', ligados: so });
  assert.deepEqual([r.motor, r.emVezDe], ['rapido', 'opus']);
  assert.match(motores.escolher({ pack: 'caderno_ler', pedido: 'opus', ligados: so }).erro, /ligue primeiro a chave do Claude/);
});

test('the choice is kept, goes back to automatic, and a model that is not one is refused', async () => {
  const d = pasta();
  await motores.guardar(d, { packs: { caderno_folha: 'opus', explicar: 'nada' }, modelos: { opus: 'claude-opus-9', sonnet: 'gpt' } });
  let g = await motores.ler(d);
  assert.deepEqual([g.packs, g.modelos.opus, g.modelos.sonnet], [{ caderno_folha: 'opus' }, 'claude-opus-9', motores.MOTORES.sonnet.modelo]);
  await motores.guardar(d, { packs: { caderno_folha: '' } });
  g = await motores.ler(d);
  assert.deepEqual(g.packs, {});
  assert.equal(motores.paraVer(g, { deepinfra: true, anthropic: false }, { caderno_ler: 'Ler' }).metodos[0].de, 'opus');
});

test('a key that is not of the Claude API is refused with where to get one', async () => {
  await assert.rejects(settings.writeProviderSettings(pasta(), 'anthropic', { apiKey: 'sk-ant-oat01-a-outra' }), /sk-ant-api/);
});

const eventos = (l) => new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); const t = l.map((x) => `event: ${x.type}\ndata: ${JSON.stringify(x)}\n\n`).join(''); for (let i = 0; i < t.length; i += 37) c.enqueue(e.encode(t.slice(i, i + 37))); c.close(); } }), { headers: { 'content-type': 'text/event-stream; charset=utf-8' } });
test('Claude is asked as its API wants, the answer is put together as it comes, and the cost is counted', async () => {
  const d = pasta();
  await settings.writeProviderSettings(d, 'anthropic', { apiKey: CHAVE });
  let foi;
  const r = await llm.complete({ dataDir: d, prompt: 'Olá', maxTokens: 1000, motor: 'opus', esforco: 'high', fetchImpl: async (url, o) => { foi = { url, ...o, body: JSON.parse(o.body) }; return eventos([{ type: 'message_start', message: { usage: { input_tokens: 1000000, output_tokens: 1 } } }, { type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'hum' } }, { type: 'content_block_delta', delta: { type: 'text_delta', text: '{"não":' } }, { type: 'content_block_delta', delta: { type: 'text_delta', text: '"é"}' } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 100000 } }, { type: 'message_stop' }]); } });
  assert.equal(foi.url, 'https://api.anthropic.com/v1/messages');
  assert.equal(foi.headers['x-api-key'], CHAVE);
  assert.ok(foi.headers['anthropic-version'] && !foi.headers.Authorization);
  assert.deepEqual([foi.body.model, foi.body.output_config.effort, foi.body.temperature], ['claude-opus-5-6', 'high', undefined]);
  assert.ok(foi.body.max_tokens > 1000);
  assert.deepEqual([r.text, r.model, r.costUsd], ['{"não":"é"}', 'claude-opus-5-6', 6]);
});

test('an answer cut half way, a refused key and a full service each say what they are', async () => {
  const d = pasta();
  await settings.writeProviderSettings(d, 'anthropic', { apiKey: CHAVE });
  const com = (fetchImpl) => llm.complete({ dataDir: d, prompt: 'x', motor: 'sonnet', fetchImpl });
  await assert.rejects(com(async () => eventos([{ type: 'content_block_delta', delta: { type: 'text_delta', text: 'meia' } }])), /cortada a meio/);
  assert.match((await com(async () => new Response('{}', { status: 401 }))).error, /recusou a chave/);
  assert.match((await com(async () => new Response('{}', { status: 529 }))).error, /cheio/);
  assert.match((await llm.complete({ dataDir: pasta(), prompt: 'x', motor: 'sonnet' })).error, /Falta a chave do Claude/);
});

test('a request goes to the model that was chosen, and the answer says who gave it', async () => {
  const d = pasta();
  await settings.writeProviderSettings(d, 'anthropic', { apiKey: CHAVE });
  await settings.writeProviderSettings(d, 'deepinfra', { apiKey: 'chave-de-testes-000000000000' });
  const vistos = [];
  const run = packs.createPackRunner({ dataDir: d, complete: async (o) => { vistos.push([o.motor, o.esforco]); return { text: '{"ideia":"Uma.","exemplo":"","cuidado":"","pergunta":""}', costUsd: 0, model: o.modelo || 'm' }; } });
  const input = { nome: 'x', texto: 'Um texto com mais de vinte letras para explicar.' };
  assert.equal((await run('explicar', { input })).quem.motor, 'rapido');
  assert.equal((await run('explicar', { input, motor: 'opus' })).quem.nome, 'Opus');
  assert.equal((await run('explicar', { input, motor: 'opus:max' })).quem.esforco, 'max');
  assert.deepEqual(vistos, [['rapido', ''], ['opus', 'low'], ['opus', 'max']]);
});

test('the words say what kind of answer is wanted, and each page offers only what it can do', () => {
  const de = (t, p = 'Caderno') => PedidoIA.tipoDe(t, p);
  assert.equal(de('Quantos casos há do vizinho?'), 'responder');
  assert.equal(de('muda a R4 para 20 dias'), 'corrigir');
  assert.equal(de('na R1 falta dizer quem paga'), 'corrigir');
  assert.equal(de('Falta um caso: o vizinho empresta o talhão'), 'corrigir');
  assert.equal(de('Falta alguma regra?'), 'responder');
  assert.equal(de('Que decisões se contradizem?'), 'pensar');
  assert.equal(de('Acrescenta a recepcionista a quem usa', 'Canvas'), 'propor');
  assert.equal(de('Muda a cor do bloco', 'Desenho'), 'responder');
  assert.ok(!PedidoIA.tiposDe('Canvas').some(([k]) => k === 'corrigir'));
});

const comCaderno = (caixas) => ({ id: 'p1', name: 'Horta', description: '', requirements: [], nova: nova.ler({ nova: { cadernos: { '': { id: 'c1', plano: { nome: '', texto: '' }, caixas, notas: [] } } } }) });
const CASOS = Array.from({ length: 220 }, (_, i) => ({ id: `u${i + 1}`, folha: i < 110 ? 'casos' : 'falhas', codigo: `${i < 110 ? 'U' : 'F'}${(i % 110) + 1}`, titulo: `Faz a coisa número ${i + 1} desta horta com muito cuidado`, quem: 'Vizinho', feito: 'fica feita e toda a gente o sabe no mesmo dia', ese: 'chove durante três semanas seguidas?', opcoes: ['espera-se', 'faz-se noutro dia'] }));

test('on the Caderno page the AI gets the whole notebook, down to the last box', () => {
  const { input } = montar(comCaderno(CASOS), { pedido: 'pagina', pagina: 'Caderno', texto: 'Quantos há?', tipo: 'pensar' });
  const t = packs.PACKS.trabalhar_pagina.slice({ input });
  assert.ok(t.length > 24000);
  for (const c of CASOS) assert.match(t, new RegExp(`- ${c.codigo} \\[`), c.codigo);
  assert.deepEqual(input.fora, []);
  assert.ok(packs.PACKS.trabalhar_pagina.sliceMax > t.length);
});

test('a notebook that does not fit says which boxes stayed out, in the text and to the person', () => {
  const c = Caderno.normalizar({ id: 'c', caixas: CASOS, notas: [] });
  const { texto, fora } = Caderno.leituraIA(c, { max: 9000 });
  assert.ok(texto.length <= 9000 && fora.length > 50);
  assert.match(texto, new RegExp(`ATENÇÃO: ${fora.length} caixas não couberam`));
  for (const x of CASOS) assert.equal(fora.includes(x.codigo), !new RegExp(`- ${x.codigo} \\[`).test(texto), x.codigo);
  const r = packs.PACKS.trabalhar_pagina.validate({ tipo: 'resposta', resposta: 'Sim.' }, { input: { projecto: '', alvos: [], fora: ['12 caixas'] } });
  assert.deepEqual(r.result.fora, ['12 caixas']);
});

test('thinking it through brings points that say where they are, and a code that is not there is left out', () => {
  const input = { tipo: 'pensar', projecto: '- R1 [por decidir] O dono decide', codigos: ['R1'], alvos: [{ id: 'regra:nova', nome: '', agora: '' }] };
  const { result } = packs.PACKS.trabalhar_pagina.validate({ tipo: 'proposta', alvo: 'regra:nova', depois: 'x', resposta: 'Choca.', pontos: [{ diz: 'Uma coisa.', onde: ['R1', 'Z9', 'o dono decide'], faca: 'Perguntar.' }, { diz: '' }] }, { input });
  assert.equal(result.tipo, 'pontos');
  assert.deepEqual(result.pontos, [{ diz: 'Uma coisa.', onde: ['R1', 'o dono decide'], faca: 'Perguntar.' }]);
  assert.equal(packs.PACKS.trabalhar_pagina.validate({ tipo: 'proposta', alvo: 'regra:nova', depois: 'x', porque: 'y' }, { input: { ...input, tipo: 'responder' } }).result.tipo, 'resposta');
});

test('what was asked to correct becomes changes to boxes that exist, in fields the sheet has', () => {
  const p = comCaderno([{ id: 'a', folha: 'regras', codigo: 'R1', titulo: 'Paga-se antes' }, { id: 'b', folha: 'numeros', codigo: 'N1', titulo: 'Dias', opcoes: ['7', '15'] }]);
  const { pack, input } = montar(p, { pedido: 'corrigir', folha: 'regras', texto: 'muda tudo' });
  assert.equal(pack, 'caderno_corrigir');
  const { result } = packs.PACKS.caderno_corrigir.validate({ mudancas: [
    { faz: 'muda', codigo: 'R1', campos: { titulo: 'Paga-se antes do dia 1', marca: 'Nunca muda', feito: 'não é desta folha' } },
    { faz: 'muda', codigo: 'N1', campos: { escolha: ['30'] } },
    { faz: 'muda', codigo: 'R9', campos: { titulo: 'x' } },
    { faz: 'junta', folha: 'casos', campos: { titulo: 'Rega', quem: 'Vizinho' } },
    { faz: 'junta', folha: 'regras', campos: { titulo: 'paga-se antes' } },
  ], nao_fiz: [] }, { input });
  assert.deepEqual(result.mudancas.map((m) => [m.faz, m.codigo, Object.keys(m.campos)]), [['muda', 'R1', ['titulo', 'marca']], ['junta', '', ['titulo', 'quem']]]);
  assert.equal(result.mudancas[0].campos.marca, 'nunca');
  assert.match(result.naoFiz.at(-1), /3 mudanças não entraram/);
});

test('several changes go in together, or none does, and one undo puts everything back', () => {
  const p = comCaderno([{ id: 'a', folha: 'regras', codigo: 'R1', titulo: 'Uma' }, { id: 'b', folha: 'regras', codigo: 'R2', titulo: 'Duas', noPlano: 'R2' }, { id: 'c', folha: 'regras', codigo: 'R3', titulo: 'Três' }]);
  const fazer = (op, args) => nova.aplicar(p, { op, args }, { nome: 'Eu', quemId: 'u' });
  const antes = JSON.stringify(nova.ler(p).cadernos[''].caixas);
  assert.throws(() => fazer('caderno_varias', { mudancas: [{ faz: 'muda', id: 'a', campos: { titulo: 'Outra' } }, { faz: 'tira', id: 'não há' }] }));
  assert.equal(JSON.stringify(nova.ler(p).cadernos[''].caixas), antes);
  const r = fazer('caderno_varias', { mudancas: [{ faz: 'muda', id: 'a', campos: { titulo: 'Outra', marca: 'nunca' } }, { faz: 'tira', id: 'b' }, { faz: 'junta', folha: 'regras', campos: { titulo: 'Quatro' } }] });
  const c = nova.ler(p).cadernos[''];
  assert.deepEqual(c.caixas.map((x) => [x.codigo, x.titulo, x.marca]), [['R1', 'Outra', 'nunca'], ['R3', 'Três', ''], ['R4', 'Quatro', '']]);
  assert.deepEqual(c.tiradas, ['R2']);
  fazer('recuperar', { id: r.anular });
  assert.equal(JSON.stringify(nova.ler(p).cadernos[''].caixas), antes);
});

test('the pages share one scope: no name is declared twice, or none of them opens', () => {
  const dir = path.join(__dirname, '..', 'public', 'nova');
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const onde = new Map();
  for (const [, f] of html.matchAll(/static\/nova\/([\w-]+\.js)/g)) {
    for (const [, n] of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/^(?:const|let|class|(?:async )?function\*?) +([A-Za-z_$][\w$]*)/gm)) {
      assert.ok(!onde.has(n) || onde.get(n) === f, `${n}: ${onde.get(n)} e ${f}`);
      onde.set(n, f);
    }
  }
  assert.ok(onde.size > 300);
});
