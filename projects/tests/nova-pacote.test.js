/** «Preencher o projecto»: the AI drafts everything in order, nothing enters without a person, and what they changed is what enters. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { PACKS, buildInstructions } = require('../lib/prompt-packs');
const nova = require('../lib/nova');
const pacotes = require('../lib/nova-pacote');
const Campos = require('../public/nova/pacote-campos');
const Guia = require('../public/nova/guia');

const casos = (pack) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'evals', `${pack}.json`), 'utf8'));
const de = (pack, id) => casos(pack).find((c) => c.id === id).boa;
const quem = { nome: 'Ana', quemId: 'u1', agora: '2026-12-28T10:00:00.000Z' };
const RASCUNHO = {
  regras: { itens: [{ texto: 'Nunca se entrega uma peça sem o talão', quem: '', porque: '«sem o talão»' }] },
  jornadas: { itens: [{ quem: 'cliente', titulo: 'Saber que está pronta', passos: ['Costureira: acaba a peça', 'Cliente: vem buscar'], falha: '', porque: '«ligam a perguntar»' }] },
  requisitos: { itens: [{ titulo: 'Avisar que a peça está pronta', quando: 'a peça fica pronta', faz: 'avisa quem a deixou', medida: '', etiqueta: 'caso', quem: 'a costureira', teste: 'Marcar uma peça como pronta: sai um aviso.', porque: '«Quer avisar»' }] },
  dados: { itens: [{ nome: 'Peça', guarda: 'De quem é e o que tem de ser feito', pessoal: true, prazo: '', quemVe: '', porque: '«deixam a roupa»' }] },
  pontos: { itens: [{ id: 'comprar', texto: 'Falta saber que programas ela já viu.', porque: 'x' }, { id: 'alojamento', texto: 'Num servidor pequeno que já temos.', porque: 'x' }] },
  decisoes: { itens: [{ titulo: 'Por onde sai o aviso?', sinal: 'Uma pessoa não receber o aviso.', porque: 'x' }] },
  ciclo: { itens: [{ meta: 'Uma peça fica pronta, e a costureira sabe de quem é.', porque: 'x' }] },
  tarefas: { itens: [{ titulo: 'Recusar a entrega sem talão', faz: 'Sem o talão, a peça não sai.', pronto: ['Sem talão, é recusada.'], serve: 'Nunca se entrega uma peça sem o talão', porque: 'x' }] },
};
const DESENHO = { blocos: [{ chave: 'a', nome: 'Costureira', frase: 'marca o que está pronto', tipo: 'pessoa', porque: 'x' }, { chave: 'b', nome: 'Entregas', frase: 'não deixa sair uma peça sem talão', tipo: 'aplicacao', papel: 'regra', porque: 'x' }], ligacoes: [{ de: 'a', para: 'b', frase: 'diz que está pronta' }], duvidas: ['Os talões têm número?'] };

/** The model, answering what each pack asks; keeps every prompt it was sent. */
function modelo(falha = {}) {
  const pedidos = [];
  const runPack = async (packId, context) => {
    const tipo = context.input.tipo || packId;
    pedidos.push({ tipo, prompt: buildInstructions(packId, { ...context, snapshot: null }) });
    if (falha[tipo]) return { error: falha[tipo][0], status: falha[tipo][1] };
    const erro = PACKS[packId].inputError(context);
    if (erro) return { error: erro, status: 400 };
    const raw = { canvas_inteiro: () => de('canvas_inteiro', 'costureira'), perguntas_pesquisa: () => de('perguntas_pesquisa', 'sem-nomes'), resumir_pesquisa: () => ({ factos: [{ facto: 'Há programas desde 19 euros por mês', tema: 'alternativas', fontes: [1] }] }), desenhar: () => DESENHO }[packId]?.() || RASCUNHO[tipo];
    return { result: PACKS[packId].validate(raw, context).result, runId: `run_${tipo}`, costUsd: 0.001 };
  };
  return { runPack, pedidos };
}
const CONTADO = 'Uma costureira faz arranjos. As pessoas ligam a perguntar se está pronta. Nunca entrega uma peça sem o talão.';
function projecto(pacote = {}) {
  const p = { id: 'p1', name: 'Linha Fina', projectType: 'cliente', clientName: 'Atelier Exemplo', requirements: [], clarificationQuestions: [], workItems: [] };
  pacotes.mexer(p, (n) => { n.ideia = CONTADO; n.pacote = { ...pacotes.criar({ contado: 'Uma costureira faz arranjos. As pessoas ligam a perguntar se está pronta. Nunca entrega uma peça sem o talão.', pesquisar: true, nome: 'Ana', agora: new Date().toISOString() }), ...pacote }; });
  return p;
}
const guarda = (p) => async (fn) => { const r = fn(p); return r && JSON.parse(JSON.stringify(r)); };
const encher = (p, m, procurar = async () => [{ n: 1, titulo: 'Programa', url: 'https://exemplo.pt/a', data: '2026-10-01', texto: 'Desde 19 euros por mês.' }]) => pacotes.encher({ projectId: 'p1', gravar: guarda(p), runPack: m.runPack, procurar });
const pacote = (p) => nova.ler(p).pacote;
const doPasso = (p, passo) => pacote(p).itens.filter((i) => i.passo === passo);

test('it drafts every part, in order, each one reading the drafts before it, and changes nothing in the project', async () => {
  const p = projecto();
  const m = modelo();
  await encher(p, m);
  assert.deepEqual(m.pedidos.map((x) => x.tipo), ['perguntas_pesquisa', 'resumir_pesquisa', 'canvas_inteiro', 'regras', 'jornadas', 'requisitos', 'desenhar', 'dados', 'pontos', 'decisoes']);
  const prompt = (tipo) => m.pedidos.find((x) => x.tipo === tipo).prompt;
  assert.match(prompt('canvas_inteiro'), /Nunca entrega uma peça sem o talão/, 'what the person told');
  assert.match(prompt('canvas_inteiro'), /Há programas desde 19 euros por mês \[Programa\]/, 'what was read');
  assert.match(prompt('requisitos'), /Nunca se entrega uma peça sem o talão/, 'the rule drafted before');
  assert.match(prompt('desenhar'), /Avisar que a peça está pronta|Regras do negócio:\n- Nunca se entrega/);
  assert.match(prompt('requisitos'), /O que a pessoa contou, pelas palavras dela[\s\S]*ligam a perguntar/, 'their own words reach every step');
  const n = nova.ler(p);
  assert.deepEqual([n.pacote.estado, n.regras.length, p.requirements.length, n.blocos.length, p.workItems.length, n.canvas['']], ['pronto', 0, 0, 0, 0, undefined]);
  assert.ok(n.pacote.itens.length > 18 && n.pacote.itens.every((i) => i.estado === 'novo' && i.porque));
  assert.equal(n.factos[0].fontes[0].url, 'https://exemplo.pt/a');
  assert.ok(n.pacote.custoUsd > 0.01);
});

test('each request carries the part of the guide it writes', () => {
  const input = { tipo: 'dados', projecto: 'x' };
  assert.match(buildInstructions('rascunho_pagina', { input }), /O guia da plataforma[\s\S]*Dados\nO que é: O que se guarda/);
  assert.doesNotMatch(buildInstructions('rascunho_pagina', { input }), /Jornadas\nO que é/);
});

test('what a person changed is what enters; what is missing stays, and says why', async () => {
  const p = projecto();
  await encher(p, modelo());
  const [regra] = doPasso(p, 'regras');
  const [dado] = doPasso(p, 'dados');
  const [comprar, casa] = doPasso(p, 'pontos');
  let r = pacotes.aceitar(p, [{ id: regra.id, dados: { texto: 'Nenhuma peça sai sem o talão', quem: 'a costureira', estado: 'x' } }, { id: dado.id }, { id: comprar.id }, { id: casa.id }], quem);
  assert.deepEqual(nova.ler(p).regras.map((x) => [x.texto, x.quem]), [['Nenhuma peça sai sem o talão', 'a costureira']]);
  assert.deepEqual(r.falhou.map((x) => x.porque), ['São dados de pessoas: diga por quanto tempo se guardam.', 'A IA não encontrou a resposta. Responda, ou deixe para depois.']);
  assert.deepEqual(r.feitos.map((x) => [x.passo, x.mudado]), [['regras', true], ['pontos', false]]);
  assert.equal(nova.ler(p).alojamento.sitio, 'Num servidor pequeno que já temos.');
  assert.equal(doPasso(p, 'dados')[0].estado, 'novo');
  r = pacotes.aceitar(p, [{ id: dado.id, dados: { prazo: 'um ano' } }], quem);
  assert.equal(nova.ler(p).entidades[0].prazo, 'um ano');
  // Twice the same is once.
  pacotes.aceitar(p, [{ id: regra.id }], quem);
  assert.equal(nova.ler(p).regras.length, 1);
});

test('everything accepted at once: the drawing is tied, the requirement has its label, closing puts it to use', async () => {
  const p = projecto();
  await encher(p, modelo());
  const ids = [];
  const novoRequisito = (project, body) => { const id = `FR-0${project.requirements.length + 1}`; project.requirements.push({ id, status: 'draft', ...body }); ids.push(id); return id; };
  const itens = pacote(p).itens.map((i) => ({ id: i.id, dados: i.passo === 'dados' ? { prazo: 'um ano' } : {} }));
  const r = pacotes.aceitar(p, itens, { ...quem, novoRequisito });
  const n = nova.ler(p);
  assert.deepEqual(r.falhou.length, 1, 'only the answer nobody has');
  assert.deepEqual([n.blocos.length, n.ligacoes.length, n.blocos.find((b) => b.nome === 'Entregas').papel], [2, 1, 'regra']);
  assert.deepEqual([ids, n.rotulos['FR-01'].etiqueta, p.requirements[0].verification], [['FR-01'], 'caso', 'Marcar uma peça como pronta: sai um aviso.']);
  assert.equal(n.canvas[''].rascunho.respostas.problema.prova, 'por_provar', 'a draft a person read is still not proved');
  assert.equal(p.requirements[0].status, 'approved', 'accepted here is not a draft to accept again elsewhere');
  assert.equal(p.workItems.length, 0, 'the work is cut afterwards, once');
  assert.equal(n.adiadas[0].titulo, 'Por onde sai o aviso?');
  pacotes.fechar(p, quem);
  const f = nova.ler(p);
  assert.deepEqual([f.pacote, Boolean(f.canvas[''].emUso), f.desenhos.length, f.ideia.length > 40], [null, true, 1, true]);
  assert.match(f.pontos.comprar.texto, /Ainda não se procurou/);
  assert.deepEqual(nova.pronto(p).agora.filter((x) => !x.ok).map((x) => x.id), [], 'nothing left to press before building');
});

test('a step that fails does not stop the others; no key stops it, and it goes on from there', async () => {
  let p = projecto();
  await encher(p, modelo({ jornadas: ['O modelo não devolveu o JSON pedido.', 502] }));
  assert.equal(pacote(p).estado, 'pronto');
  assert.match(pacote(p).feitos.jornadas.erro, /JSON/);
  assert.ok(doPasso(p, 'requisitos').length);
  p = projecto();
  await encher(p, modelo({ regras: ['Falta a chave da DeepInfra.', 409] }));
  assert.deepEqual([pacote(p).estado, pacote(p).erro, doPasso(p, 'canvas').length > 5, doPasso(p, 'requisitos').length], ['parado', 'Falta a chave da DeepInfra.', true, 0]);
  pacotes.mexer(p, (n) => { n.pacote.estado = 'a_fazer'; });
  const m = modelo();
  await encher(p, m);
  assert.deepEqual([pacote(p).estado, m.pedidos[0].tipo], ['pronto', 'regras'], 'what was done is not asked again');
});

test('without the search it still works, and says so; a restart is seen', async () => {
  const p = projecto();
  const m = modelo();
  await encher(p, m, null);
  assert.equal(m.pedidos[0].tipo, 'canvas_inteiro');
  assert.equal(nova.ler(p).factos.length, 0);
  assert.equal(pacotes.parou({ estado: 'a_fazer', mexeu: new Date(Date.now() - 60 * 60000).toISOString() }), true);
  assert.equal(pacotes.parou({ estado: 'pronto', mexeu: '' }), false);
});

test('a client never sees the drafts', async () => {
  const p = projecto();
  p.clientUserIds = ['c1'];
  const ve = nova.paraQuemVe(p, { id: 'c1', role: 'client' });
  assert.equal('pacote' in ve || 'factos' in ve, false);
});

test('the guide explains every artefact in the same six answers, in plain words, and points at pages that exist', () => {
  const paginas = fs.readFileSync(path.join(__dirname, '..', 'public', 'nova', 'paginas.js'), 'utf8');
  for (const a of Guia.ARTEFACTOS) {
    for (const k of ['oque', 'porque', 'ler', 'fazer', 'bom', 'mau', 'pergunta', 'depois']) assert.ok(a[k]?.length > 4, `${a.id}.${k}`);
    assert.ok(Guia.GRUPOS.includes(a.grupo) && a.pergunta.endsWith('?'), a.id);
    assert.match(paginas, new RegExp(`\\n  '?${a.pag}'?: \\{`), a.pag);
    if (a.ir.tab) assert.match(paginas, new RegExp(`\\n      '?${a.ir.tab}'?:`), `${a.id}: ${a.ir.tab}`);
  }
  assert.doesNotMatch(Guia.markdown().replace(/^\*\*|\*\*|^#+ /gm, ''), /[—•]/);
  for (const p of Campos.PASSOS.filter((x) => x.guia)) assert.ok(Guia.de(p.guia), p.id);
});

let express = null;
try { express = require('../../server/node_modules/express'); } catch { /* the routes are tried where the server is installed */ }
test('over HTTP: it fills behind the page, only a person accepts, and a correction is kept to teach the method', { skip: !express }, async (t) => {
  const { registerNovaRoutes } = require('../lib/nova-routes');
  const aiCases = require('../lib/ai-cases');
  const dataDir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pacote-'));
  const store = { projects: [{ id: 'p1', name: 'Linha Fina', projectType: 'cliente', clientName: 'Atelier Exemplo', requirements: [], clarificationQuestions: [], workItems: [] }] };
  const m = modelo();
  const segue = (req, res, next) => next();
  let chave = false;
  const app = express();
  app.use(express.json());
  registerNovaRoutes(app, {
    runPack: async (id, context) => { const r = await m.runPack(id, context); if (r.runId) aiCases.remember(r.runId, { packId: id, version: 'base', projectId: 'p1', input: context.input, rest: 'pedido', result: r.result }); return r; },
    dataDir, appendActivity: () => {}, updateStore: async (fn) => fn(store), authMiddleware: (req, res, next) => { req.auth = { user: { id: 'u1', name: 'Ana', role: 'super_admin' }, viaAccessKey: chave }; next(); },
    requireRole: () => segue, requireProjectEditor: segue, requireProjectManager: segue, loadProjectForUser: (req, res, next) => { [req.loadedProject] = store.projects; next(); },
  });
  const s = app.listen(0); t.after(() => s.close());
  const manda = async (body) => { const r = await fetch(`http://127.0.0.1:${s.address().port}/api/projects/p1/nova/pacote`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  assert.equal((await manda({ accao: 'comecar', contado: 'curto' })).status, 400);
  assert.equal((await manda({ accao: 'comecar', contado: 'Uma costureira faz arranjos. Nunca entrega uma peça sem o talão. As pessoas ligam.' })).body.nova.pacote.estado, 'a_fazer');
  for (let i = 0; i < 100 && pacote(store.projects[0]).estado !== 'pronto'; i += 1) await new Promise((ok) => { setTimeout(ok, 20); });
  const [regra] = doPasso(store.projects[0], 'regras');
  chave = true;
  assert.equal((await manda({ accao: 'aceitar', itens: [{ id: regra.id }] })).status, 403, 'an AI does not accept its own drafts');
  chave = false;
  const r = await manda({ accao: 'aceitar', itens: [{ id: regra.id, dados: { texto: 'Nenhuma peça sai sem o talão' } }] });
  assert.deepEqual([r.status, r.body.falhou, r.body.nova.regras[0].texto], [200, [], 'Nenhuma peça sai sem o talão']);
  const [caso] = await aiCases.read(dataDir);
  assert.deepEqual([caso.packId, caso.estado, /Nenhuma peça sai sem o talão/.test(caso.final)], ['rascunho_pagina', 'novo', true]);
  const [jornada] = doPasso(store.projects[0], 'jornadas');
  await manda({ accao: 'tirar', ids: [jornada.id], motivo: 'Tem um passo a mais' });
  assert.match((await aiCases.read(dataDir)).at(-1).motivo, /Tem um passo a mais/);
  assert.equal((await manda({ accao: 'fechar' })).body.nova.pacote, null);
  assert.equal(nova.ler(store.projects[0]).regras.length, 1);
});
