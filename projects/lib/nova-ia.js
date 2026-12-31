/**
 * What each button of the new pages sends to the AI: which pack, and with what from the project.
 *
 * Apart from the route, so the cases that test a method (evals/, lib/pack-evals.js) go through the
 * same door as a person's click. Pure: what needs the disk or the internet (a document's text,
 * today's search results) comes in as an argument.
 */
const jornadas = require('../public/nova/jornada-quadro');
const Caderno = require('../public/nova/caderno');
const C4 = require('../public/nova/c4');
const Guia = require('../public/nova/canvas-guia');
const nova = require('./nova');
const pecas = require('./nova-pecas');
const leitura = require('./canvas-leitura');
const paginas = require('./nova-pagina');
const novoPedido = require('./nova-pedido');
const { SECRET_PATTERNS } = require('./fitness');
const Contexto = require('../public/nova/contexto');
const DiagramaIA = require('../public/nova/diagrama-ia');

/** What a person wrote is never cut without a word: past what fits, it says so. */
const LONGO = 12000;
const inteiro = (v) => { const t = String(v || '').trim(); if (t.length > LONGO) throw new Error(`Este texto tem ${t.length} letras, e cabem ${LONGO}. Tire o que não for preciso, ou junte-o em Biblioteca como documento.`); return t; };
const corta = (v, max) => String(v || '').trim().slice(0, max);
const linhasDe = (l, fn, max = 80) => l.slice(0, max).map(fn).join('\n');
const TITULOS = { canvas_ajuda: 'Ajuda no canvas', tirar_de_texto: 'Separar um texto', opcoes_decisao: 'Preparar opções', comparar_fontes: 'Procurar opções actuais', rascunho_pagina: 'Rascunho de uma página', desenhar: 'Primeiro desenho', criticar_desenho: 'Crítica ao desenho', explicar: 'Explicar', explicar_codigo: 'Explicar o código', ligar_modulos: 'Ligar o negócio ao código', nomear_partes: 'Dar nome às partes do código', preparar_pedido: 'Preparar um pedido', perceber_pedido: 'Perceber o que se pede', desenhar_diagrama: 'Desenhar um diagrama', melhorar_texto: 'Melhorar um texto', canvas_inteiro: 'Preencher o canvas', canvas_ler: 'Ler um aspecto do canvas', canvas_concorrente: 'Ler um concorrente', perguntas_pesquisa: 'Escolher o que pesquisar', resumir_pesquisa: 'Resumir a pesquisa', juntar_versoes: 'Juntar duas versões', dividir_pecas: 'Dividir em peças', trabalhar_pagina: 'Ajuda numa página', caderno_folha: 'Escrever uma folha do caderno', caderno_ler: 'Ler as respostas do caderno', caderno_corrigir: 'Corrigir o caderno', codigo_ler: 'Perceber o código que já existe', codigo_ecras: 'Dizer que ecrãs existem', codigo_estrutura: 'Dizer de que módulos é feito', codigo_tecnologia: 'Comparar tecnologias', codigo_pecas: 'Dizer que classes e interfaces se escrevem' };

/** The canvas answers in use or in draft; the project's own, and in the top one the business model's too. */
function respostasDe(project, sub) {
  const n = nova.ler(project);
  const c = n.canvas[sub] || {};
  const respostas = c.rascunho?.respostas || c.emUso?.respostas || {};
  const perguntas = nova.perguntasDe(project, sub);
  const ha = new Set(perguntas.map((q) => q.id));
  // The business model asks its nine questions in every project (nova.js, canvas_responder).
  const todas = sub ? perguntas : [...perguntas, ...nova.perguntasDoModelo().filter((q) => !ha.has(q.id))];
  return { n, respostas, todas, canvas: todas.filter((q) => respostas[q.id]?.texto).map((q) => `${q.pergunta} ${respostas[q.id].texto}`).join('\n') };
}
const requisitosDe = (project, n, sub) => linhasDe((project.requirements || []).filter((r) => r.type !== 'test_case' && (!sub || n.etiquetas[r.id] === sub)), (r) => `- ${r.title}`);
/** The whole drawing, with the ids: what a new block may be tied to. */
const desenhoInteiro = (n, pai) => {
  const aqui = n.blocos.filter((b) => b.pai === pai);
  const ids = new Set(aqui.map((b) => b.id));
  return {
    ha: aqui.map((b) => ({ id: b.id, nome: b.nome, frase: b.frase, tipo: b.tipo, papel: C4.papelDe(b), forma: b.forma, pai: b.pai })),
    ligadas: n.ligacoes.filter((l) => ids.has(l.de) && ids.has(l.para)).map((l) => ({ de: l.de, para: l.para })),
  };
};

/**
 * What a person read and approved on the request table goes to the AI word for word: too long or with a key in
 * it, it is refused with the reason, never cut or changed here.
 */
function escolhido(v) {
  const t = String(v || '').trim();
  if (!t) return '';
  if (t.length > Contexto.LIMITE) throw new Error(`O pedido tem ${t.length} letras, e cabem ${Contexto.LIMITE}. Desligue o que não for preciso.`);
  const segredo = t.split('\n').map((l) => [l, SECRET_PATTERNS.find(([p]) => p.test(l))]).find(([, x]) => x);
  if (segredo) throw new Error(`Uma linha do pedido parece ter ${segredo[1][1]}: «${segredo[0].slice(0, 40)}…». Tire-a antes de enviar.`);
  return t;
}

/** @returns {{ pack: string, input: object }} Throws, in words for the person, when the request makes no sense. */
function montar(project, body = {}, { fontes = [], textoLido = '' } = {}) {
  const pedido = String(body.pedido || '');
  const sub = String(body.sub || '');
  const { n, respostas, todas, canvas } = respostasDe(project, sub);
  const regras = nova.regrasDe(project).filter((r) => !sub || !r.sub || r.sub === sub).map((r) => `- ${r.texto}`).join('\n');
  const s = n.subs.find((x) => x.id === sub);
  const aqui = (x) => !sub || !x.sub || x.sub === sub;
  const raiz = n.blocos.find((b) => sub && b.sub === sub);

  if (pedido === 'aprofundar' || pedido === 'proposta') {
    const q = todas.find((x) => x.id === body.pergunta);
    const de = [`Projecto: ${project.name}.`, project.description, s && `Subprojecto: ${s.nome}. ${s.frase}`].filter(Boolean).join(' ');
    return { pack: 'canvas_ajuda', input: { sub, modo: pedido, aspecto: Guia.RESPOSTAS[q?.id] || '', pergunta: q?.pergunta || '', bloco: q?.nome || '', exemplo: q?.exemplo || '', resposta: respostas[q?.id]?.texto || '', canvas: [pedido === 'proposta' ? de : '', canvas].filter(Boolean).join('\n') } };
  }
  if (pedido === 'texto') {
    const jaTem = [...(project.requirements || []).slice(0, 80).map((r) => `- ${r.title}`), ...(project.clarificationQuestions || []).slice(0, 30).map((q) => `- ${q.question}`), ...nova.regrasDe(project).map((r) => `- ${r.texto}`)].join('\n');
    return { pack: 'tirar_de_texto', input: { sub, texto: corta(textoLido || body.texto, 24000), so: String(body.so || ''), jaTem } };
  }
  if (pedido === 'opcoes') {
    return { pack: 'opcoes_decisao', input: { sub, pergunta: corta(body.pergunta, 400), mais: corta(body.mais, 400), ...(fontes.length ? { fontes } : {}), projecto: escolhido(body.contexto) || [regras && `Regras do negócio, que nenhuma opção pode partir:\n${regras}`, canvas && `Canvas:\n${canvas}`, nova.paraCriticar(project, ''), n.alojamento.sitio && `Corre em: ${n.alojamento.sitio}.`, nova.verCasa().regras && `Regras da casa:\n${nova.verCasa().regras}`].filter(Boolean).join('\n\n') } };
  }
  if (pedido === 'pesquisar') {
    const pergunta = corta(body.pergunta, 380);
    if (pergunta.length < 8) throw new Error('Escreva a pergunta a decidir.');
    return { pack: 'comparar_fontes', input: { sub, pergunta, projecto: [n.alojamento.sitio && `Corre em: ${n.alojamento.sitio}.`, nova.verCasa().regras && `Regras da casa:\n${nova.verCasa().regras}`].filter(Boolean).join('\n'), fontes } };
  }
  if (pedido === 'rascunho') {
    const tipo = String(body.tipo || '');
    const reqs = requisitosDe(project, n, sub);
    const jaTem = { jornadas: n.jornadas.filter(aqui).map((j) => `- ${j.titulo}`), dados: n.entidades.filter(aqui).map((e) => `- ${e.nome}`), ciclo: n.ciclos.slice(0, 8).map((c) => `- ${c.meta}`), requisitos: [reqs], regras: [regras], pontos: Object.entries(n.pontos).map(([k, v]) => `- ${k}: ${v.texto}`).concat(n.alojamento.sitio ? [`- alojamento: ${n.alojamento.sitio}`] : []), decisoes: [...n.adiadas, ...n.abertas].map((d) => `- ${d.titulo}`), tarefas: (project.workItems || []).filter((t) => !['completed', 'cancelled'].includes(t.status)).slice(0, 40).map((t) => `- ${t.title}`) }[tipo] || [];
    return { pack: 'rascunho_pagina', input: { sub, tipo, projecto: [n.ideia && `O que a pessoa contou, pelas palavras dela (é o que manda):\n${n.ideia}`, canvas && `Canvas:\n${canvas}`, nova.paraCriticar(project, raiz?.id || ''), n.jornadas.length && `Jornadas:\n${n.jornadas.filter(aqui).slice(0, 10).map(jornadas.resumo).join('\n')}`, tipo !== 'requisitos' && reqs && `Requisitos:\n${reqs}`, ['tarefas', 'ciclo'].includes(tipo) && n.ciclos[0]?.estado === 'em_curso' && `A meta desta semana: ${n.ciclos[0].meta}`].filter(Boolean).join('\n\n'), jaTem: jaTem.join('\n') } };
  }
  if (pedido === 'desenhar') {
    const pai = String(body.pai || '');
    const bloco = n.blocos.find((b) => b.id === pai);
    if (pai && !bloco) throw new Error('O bloco de cima já não existe.');
    const reqs = requisitosDe(project, n, sub);
    return { pack: 'desenhar', input: { sub, nivel: pai ? 'pecas' : 'topo', mais: corta(body.mais, 400), dentroDe: bloco ? `${bloco.nome}${bloco.frase ? `: ${bloco.frase}` : ''}` : '', ...desenhoInteiro(n, pai), projecto: escolhido(body.contexto) || [n.ideia && `O que a pessoa contou, pelas palavras dela (é o que manda):\n${n.ideia}`, regras && `Regras do negócio:\n${regras}`, canvas && `Canvas:\n${canvas}`, nova.paraCriticar(project, pai), n.jornadas.length && `Jornadas:\n${n.jornadas.filter(aqui).slice(0, 10).map(jornadas.resumo).join('\n')}`, pai && reqs && `Requisitos:\n${reqs}`].filter(Boolean).join('\n\n') } };
  }
  if (pedido === 'pecas') {
    const de = pecas.paraDividir(project, { parte: String(body.parte || ''), primeiro: body.primeiro });
    return { pack: 'dividir_pecas', input: { sub, ...de, projecto: [regras && `Regras do negócio, que nenhuma peça pode partir:\n${regras}`, canvas && `Canvas:\n${canvas}`, nova.paraCriticar(project, ''), n.jornadas.length && `Jornadas:\n${n.jornadas.filter(aqui).slice(0, 12).map(jornadas.resumo).join('\n')}`, n.adiadas.length && `Adiado de propósito, fica de fora:\n${n.adiadas.map((d) => `- ${d.titulo}`).join('\n')}`].filter(Boolean).join('\n\n') } };
  }
  if (pedido === 'criticar') {
    const pai = String(body.pai || '');
    return { pack: 'criticar_desenho', input: { sub, desenho: nova.paraCriticar(project, pai), ids: n.blocos.filter((b) => b.pai === pai).map((b) => b.id) } };
  }
  if (pedido === 'preparar') {
    const texto = inteiro(body.texto);
    return { pack: 'preparar_pedido', input: { sub, texto, blocos: n.blocos.map((b) => b.id), ligaveis: novoPedido.ligaveis(project, { sub, texto }), projecto: [n.ideia && `O que a pessoa contou:\n${n.ideia}`, nova.paraCriticar(project, ''), raiz && nova.paraCriticar(project, raiz.id)].filter(Boolean).join('\n\n') } };
  }
  // The request table (public/nova/mesa.js): what the person means, and a diagram from the lines they chose.
  if (pedido === 'perceber') {
    const saida = Contexto.saida(String(body.saida || ''));
    return { pack: 'perceber_pedido', input: { sub, texto: inteiro(body.texto), saida: saida?.id || '', onde: corta(body.onde, 120), ...require('./nova-fio').paraPerceber(project) } };
  }
  if (pedido === 'diagrama') {
    const antes = body.antes && typeof body.antes === 'object' ? DiagramaIA.ler(body.antes, String(body.tipo || '')) : null;
    return { pack: 'desenhar_diagrama', input: { sub, tipo: String(body.tipo || ''), contexto: escolhido(body.contexto), mais: corta(body.mais, 1200), antes: antes?.partes.length ? corta([`${antes.titulo}.`, ...antes.partes.map((p) => `- ${p.nome}${p.quem ? ` (${p.quem})` : ''}${p.faz ? `: ${p.faz}` : ''}`), ...antes.ligacoes.map((l) => `- ${antes.partes.find((p) => p.id === l.de).nome} → ${antes.partes.find((p) => p.id === l.para).nome}${l.diz ? `: ${l.diz}` : ''}`)].join('\n'), 6000) : '' } };
  }
  if (pedido === 'explicar') return { pack: 'explicar', input: { sub, nome: String(body.nome || '').slice(0, 200), texto: String(body.texto || '').slice(0, 14000) } };
  if (pedido === 'ligar') return { pack: 'ligar_modulos', input: { sub, ...require('./nova-fio').porLigar(project) } };
  // What the code reader found, put together by the server (lib/sincronizar.js); `lido` is how the exam hands it over.
  if (pedido === 'leitura') return { pack: 'nomear_partes', input: { areas: [], soltos: [], setas: [], hosts: [], ...body.lido } };
  // One file at a time, chosen by the route (lib/code-notes.js), never by whoever asks.
  if (pedido === 'codigo') return { pack: 'explicar_codigo', input: { sub, ficheiro: corta(body.ficheiro, 300), lingua: corta(body.lingua, 30), sobre: corta(body.sobre, 300), funcoes: (Array.isArray(body.funcoes) ? body.funcoes : []).map(({ n, nome, tipo, comentario = '', codigo }) => ({ n, nome, tipo, comentario, codigo })) } };
  // The caderno (lib/nova-caderno.js). The plan rules; then what the project says; then what was already decided.
  if (pedido === 'caderno_folha' || pedido === 'caderno_ler') {
    const c = n.cadernos[sub];
    if (!c) throw new Error('Este projecto ainda não tem caderno.');
    if (pedido === 'caderno_ler') return { pack: 'caderno_ler', input: { sub, caderno: Caderno.paraIA(c), codigos: c.caixas.map((x) => x.codigo), notas: c.notas.map((x) => x.texto).join('\n'), respostas: c.caixas.filter(Caderno.decidida).length + c.notas.length, desde: c.leitura?.em ? c.leitura.em.slice(0, 10) : '' } };
    const folha = String(body.folha || '');
    const porFechar = sub ? '' : Object.values(n.leituras).flatMap((l) => Object.values(l.pontos)).map((p) => p.falta).filter(Boolean).slice(0, 16).map((t) => `- ${t}`).join('\n');
    const outras = { ...c, caixas: c.caixas.filter((x) => x.folha !== folha), notas: [] };
    const snap = sub ? null : project.workspace?.snapshot;
    const reqs = requisitosDe(project, n, sub);
    return { pack: 'caderno_folha', input: { sub, folha, plano: c.plano.texto, so: body.so === 'plano' ? 'plano' : '', soIdeias: body.soIdeias === true, confere: body.confere === true, entradas: Array.isArray(body.entradas) ? body.entradas : [], jaVao: Array.isArray(body.jaVao) ? body.jaVao : [], emUso: leitura.emUso(snap), ditas: c.caixas.filter((x) => x.folha !== folha).map((x) => x.titulo), documentos: leitura.documentos(snap), projecto: [`Projecto: ${project.name}. ${project.description || ''}`.trim(), n.ideia && `O que a pessoa contou, pelas palavras dela:\n${n.ideia}`, canvas && `Canvas:\n${canvas}`, regras && `Regras do negócio:\n${regras}`, n.jornadas.length && `Jornadas:\n${n.jornadas.filter(aqui).slice(0, 10).map(jornadas.resumo).join('\n')}`, reqs && `Requisitos:\n${reqs}`, porFechar && `O que a leitura do canvas diz que ninguém respondeu ainda (só se for desta folha):\n${porFechar}`].filter(Boolean).join('\n\n').slice(0, 14000), caderno: Caderno.paraIA(outras, { max: 45000 }), jaTem: Caderno.daFolha(c, folha).filter((x) => folha !== 'pagina' || Caderno.porEscrever(x)).map((x) => `- ${x.codigo}: ${x.titulo}`).join('\n') } };
  }
  // One step of the page Código. The page itself asks through its own route, which keeps the answer in the plan.
  if (pedido === 'codigo_perceber') return { pack: 'codigo_ler', input: { ...body.lido, fontes: require('./nova-codigo').comRefs(require('./nova-codigo').fontes(project, sub)).fontes, sistema: project.name } };
  if (pedido === 'codigo_plano') return require('./nova-codigo').perguntas(project, { sub, passo: String(body.passo || ''), mais: inteiro(body.mais) })[0];
  // One request, many boxes: what changes, what is added, what goes out. A person ticks each one before it is written.
  if (pedido === 'corrigir') {
    const c = n.cadernos[sub];
    if (!c) throw new Error('Este projecto ainda não tem caderno.');
    const antes = corta(body.recusada, 600);
    return { pack: 'caderno_corrigir', input: { sub, tipo: 'corrigir', folha: String(body.folha || ''), caderno: Caderno.paraIA(c), plano: c.plano.texto, caixas: c.caixas, texto: inteiro(body.texto), ...(antes ? { recusada: antes, motivo: corta(body.motivo, 400) } : {}) } };
  }
  // The block at the end of every page: a question, or a change to one thing that page keeps.
  if (pedido === 'pagina') {
    const p = paginas.pagina(project, String(body.pagina || ''), sub);
    const antes = corta(body.recusada, 600);
    return { pack: 'trabalhar_pagina', input: { sub, pagina: p.pagina, tipo: ['responder', 'propor', 'pensar'].includes(body.tipo) ? body.tipo : '', le: p.le, alvos: p.alvos, projecto: p.texto, fora: p.fora, codigos: p.codigos, texto: inteiro(body.texto), ...(antes ? { recusada: antes, motivo: corta(body.motivo, 400) } : {}) } };
  }
  // Asked by the merge itself (lib/workspace-routes.js, «Desbloquear»), one file at a time.
  if (pedido === 'juntar') return { pack: 'juntar_versoes', input: { sub, ficheiro: corta(body.ficheiro, 300), tarefa: corta(body.tarefa, 600), pedacos: (Array.isArray(body.pedacos) ? body.pedacos : []).map((p) => Object.fromEntries(['volta', 'antes', 'ramo', 'principal'].map((k) => [k, (Array.isArray(p?.[k]) ? p[k] : []).map(String)]))) } };
  if (pedido === 'melhorar') {
    const campos = (Array.isArray(body.campos) ? body.campos : []).slice(0, 10).map((c) => ({ id: String(c?.id || '').slice(0, 20), nome: String(c?.nome || '').slice(0, 200), ajuda: String(c?.ajuda || '').slice(0, 300), padrao: String(c?.padrao || ''), texto: corta(c?.texto, 3000) })).filter((c) => c.id && c.texto);
    return { pack: 'melhorar_texto', input: { sub, titulo: String(body.titulo || '').slice(0, 200), campos, texto: campos[0]?.texto || '', projecto: `${project.name}. ${project.description || ''}`.trim() } };
  }
  // One aspect of the canvas, read whole; and a competitor on the same canvas (lib/packs-canvas.js).
  if (pedido === 'canvas_ler') return { pack: 'canvas_ler', input: { sub: '', aspecto: String(body.aspecto || ''), fontes: Guia.de(body.aspecto) ? leitura.fontesDe(project, n, body.aspecto, nova.perguntasDoCanvas(project)) : [] } };
  if (pedido === 'canvas_concorrente') return { pack: 'canvas_concorrente', input: { sub: '', nome: corta(body.nome, 80), site: corta(body.site, 600), faz: corta(body.faz, 200), fontes } };
  // The three that fill a whole project (lib/nova-pacote.js).
  const contado = n.pacote?.contado || n.ideia || '';
  if (pedido === 'canvas_todo') return { pack: 'canvas_inteiro', input: { sub, contado, canvas, perguntas: todas.filter((q) => !respostas[q.id]?.texto).map(({ id, nome, pergunta, exemplo }) => ({ id, nome, pergunta, exemplo })) } };
  if (pedido === 'que_pesquisar') return { pack: 'perguntas_pesquisa', input: { sub, contado, nomes: [project.name, project.clientName].filter(Boolean) } };
  if (pedido === 'resumir_pesquisa') return { pack: 'resumir_pesquisa', input: { sub, perguntas: body.perguntas || [], fontes } };
  throw new Error('Pedido desconhecido.');
}

module.exports = { montar, TITULOS };
