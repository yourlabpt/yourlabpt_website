/**
 * The caderno on the server (the model is public/nova/caderno.js): it starts from what the project already
 * says, the AI writes the sheets that are missing from a plan, and what a person decided goes to the place of
 * the project that owns it — a rule, a requirement, a journey, a phase. A decision changed later changes that
 * same thing, and one that goes out takes it to the trash: the caderno never makes a second copy.
 */
const crypto = require('crypto');
const nova = require('./nova');
const { mexer } = require('./nova-pacote');
const Caderno = require('../public/nova/caderno');
const PlanoCaixas = require('../public/nova/plano-caixas');
const comercial = require('./nova-comercial');
const { documentos } = require('./canvas-leitura');

const PARADO_MS = 6 * 60 * 1000;
const novoId = (p) => `${p}_${crypto.randomUUID().slice(0, 8)}`;
const lista = (v) => (Array.isArray(v) ? v : []);
const texto = (v, max = 400) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
/** Sem limite: cortar o plano aqui fazia passar por «proposta» tudo o que ele diz depois das primeiras linhas. */
const chave = (v) => texto(v, Infinity).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const erro = (m) => { throw new Error(m); };

// ---- to begin with ---------------------------------------------------------------------------
/** What the project already has, in boxes, each tied to the thing it came from: deciding here changes that thing. */
function daPlataforma(project, sub = '') {
  const n = nova.ler(project);
  const aqui = (x) => (sub ? x.sub === sub : !x.sub);
  const caixas = [];
  const c0 = { caixas, notas: [] };
  /** `id`: what it is tied to. `marca`: how it reads when nobody said otherwise yet. */
  const junta = (folha, d, id = '', tipo = '') => {
    const x = Caderno.caixa({ id: novoId('cx'), folha, codigo: Caderno.codigoNovo(c0, folha), de: 'projecto', ...d });
    if (id) x.foi = { em: new Date().toISOString(), id, tipo, marca: '' };
    caixas.push(x);
  };
  const canvas = (n.canvas[sub]?.rascunho || n.canvas[sub]?.emUso)?.respostas || {};
  for (const q of nova.perguntasDe(project, sub)) junta('pagina', { titulo: q.pergunta, texto: canvas[q.id]?.texto || '', alvo: q.id });
  for (const b of n.blocos.filter((x) => !x.pai && ['pessoa', 'externo'].includes(x.tipo) && !sub)) { const l = n.ligacoes.find((y) => y.de === b.id || y.para === b.id); junta('volta', { titulo: b.nome, texto: b.frase, tipo: b.tipo === 'pessoa' ? 'pessoa' : 'fora', passa: l?.frase || '' }, b.id, 'bloco'); }
  for (const r of n.regras.filter(aqui)) junta('regras', { titulo: r.texto, opcoes: r.quem ? [r.quem] : [] }, r.id, 'regra');
  for (const e of n.estados.filter(aqui)) junta('estados', { titulo: e.nome, passos: e.passos }, e.id, 'estado');
  // A journey drawn by hand, with choices and arrows back, is not turned into a list to be marked: it stays where it is.
  for (const r of lista(project.requirements).filter((x) => ['functional', 'stakeholder'].includes(x.type) && x.source !== 'openspec' && (sub ? n.etiquetas[x.id] === sub : !n.etiquetas[x.id])).slice(0, 40)) junta('casos', { titulo: r.title, feito: r.verification || r.shall || '' }, r.id, 'requisito');
  for (const e of n.entidades.filter(aqui)) junta('guarda', { titulo: e.nome, texto: e.guarda, quem: e.pessoal ? 'pessoas' : '', escolha: [], opcoes: e.prazo ? [e.prazo] : [], plano: e.prazo ? [e.prazo] : [] }, e.id, 'entidade');
  if (!sub) for (const f of comercial.fasesDe(project).filter((x) => !comercial.faseDeModelo(x.nome))) junta('marcos', { titulo: f.nome, opcoes: f.entregas, feito: f.criterios.join('; '), outro: f.semanas ? String(f.semanas) : '' }, f.chave, 'fase');
  for (const d of n.adiadas.filter(aqui)) junta('depois', { titulo: d.titulo }, d.id, 'adiada');
  for (const d of n.abertas.filter(aqui)) junta('abertas', { titulo: d.titulo, opcoes: d.opcoes.map((o) => o.nome), pesa: d.opcoes.map((o) => o.custa).filter(Boolean)[0] || '' }, d.id, 'aberta');
  const respondidas = new Set(lista(project.workspace?.snapshot?.questions).filter((q) => q.state === 'answered').map((q) => chave(q.question)));
  if (!sub) for (const q of lista(project.clarificationQuestions).filter((x) => !x.answer && !respondidas.has(chave(x.question))).slice(0, 30)) junta('perguntas', { titulo: q.question }, q.id, 'pergunta');
  for (const [nome, t] of [['Funciona sem falhar', 'A acção principal acaba bem quase sempre.'], ['Usa-se sem ajuda', 'Ninguém precisa de telefonar a perguntar como se faz.'], ['Os dados das pessoas ficam protegidos', 'Cada um só vê o que é seu.'], ['Troca-se de fornecedor sem refazer tudo', 'O que é de fora está atrás de uma porta.'], ['Cresce sem começar de novo', 'Mais pessoas, ou outra área, cabem no que já existe.']]) junta('qualidades', { titulo: nome, texto: t, de: 'proposta' });
  return caixas;
}

function comecar(project, { sub = '', plano = {}, quem }) {
  if (nova.ler(project).cadernos[sub]) erro('Este projecto já tem caderno.');
  const n0 = nova.ler(project);
  const personas = [...new Set([...n0.pessoas.map((p) => p.nome), ...n0.blocos.filter((b) => b.tipo === 'pessoa').map((b) => b.nome)])].slice(0, 6);
  mexer(project, (n) => {
    n.cadernos[sub] = { id: novoId('cad'), v: 1, em: quem.agora, por: quem.nome, plano, personas, caixas: daPlataforma(project, sub), notas: [], riscos: [], sessoes: [] };
    // What came from the project is there already: until it changes here, there is nothing to pass.
    for (const x of n.cadernos[sub].caixas) if (x.foi) x.foi.marca = Caderno.impressao([x]);
  });
}

// ---- the AI writes ------------------------------------------------------------------------------
const parou = (c, agora = Date.now()) => c?.escrever?.estado === 'a_fazer' && agora - Date.parse(c.escrever.mexeu || 0) > PARADO_MS;
/** Rules before cases, and tools last: each sheet reads what the ones before it say. */
const ORDEM = Caderno.COM_CAIXAS.map((f) => f.id).filter((id) => id !== 'qualidades');

/** What the plan says word for word is «plano»; everything else is a proposal, whatever the AI called it. */
function noPlano(plano, citacao) {
  const c = chave(citacao);
  return c.length > 8 && chave(plano).includes(c);
}
/** The page of the project: its questions are there already, and the AI answers the ones nobody answered. */
function responderPagina(c, vindas, documentos = '') {
  let postas = 0;
  for (const v of lista(vindas)) {
    const i = c.caixas.findIndex((x) => x.folha === 'pagina' && x.codigo === texto(v.titulo) && Caderno.porEscrever(x));
    if (i < 0 || !texto(v.texto)) continue;
    c.caixas[i] = Caderno.caixa({ ...c.caixas[i], texto: v.texto, ref: v.ref, de: noPlano(`${c.plano.texto}\n${documentos}`, v.citacao) ? 'plano' : 'proposta' });
    postas += 1;
  }
  return postas;
}
/**
 * New boxes, without the ones that are there already in other letters. A box the plan has with a code keeps that
 * code and its words: `entradas` are the plan's own (public/nova/plano-caixas.js). `so`: «plano» takes nothing the
 * plan does not say.
 */
function juntarCaixas(c, vindas, documentos = '', { so = '', entradas = [] } = {}) {
  const ha = new Set(c.caixas.map((x) => `${x.folha}/${chave(x.titulo)}`));
  const codigos = new Set(c.caixas.map((x) => x.codigo));
  const trazidos = new Set(c.caixas.map((x) => x.noPlano).filter(Boolean));
  const doPlano = new Map(entradas.map((e) => [e.codigo, e]));
  const fonte = `${c.plano.texto}\n${documentos}`;
  let postas = 0;
  for (const v0 of lista(vindas)) {
    const e = doPlano.get(texto(v0.codigo, 8));
    if (e && trazidos.has(e.codigo)) continue;
    const dito = Boolean(e) || noPlano(fonte, v0.citacao);
    if (so === 'plano' && !dito) continue;
    // What the plan does not say never goes in as if it did. A box it wrote with a code keeps only its own words; one
    // the AI put together keeps the questions and the ways out, which are for choosing, and loses any reason it made up.
    const v = !dito ? { ...v0 } : e ? PlanoCaixas.soOQueDiz(v0, `${e.corpo} ${e.secao}`).caixa : PlanoCaixas.soOQueDiz(v0, fonte, { campos: ['texto', 'contra', 'passa', 'pesa'] }).caixa;
    if (e && PlanoCaixas.parecido(e.corpo, v.titulo) < 0.6) v.titulo = PlanoCaixas.inteira(v.folha, e).titulo;
    const k = `${v.folha}/${chave(v.titulo)}`;
    if (!Caderno.folha(v.folha)?.letra || !chave(v.titulo) || (!e && ha.has(k)) || c.caixas.filter((x) => x.folha === v.folha).length >= Caderno.MAX.porFolha || c.caixas.length >= Caderno.MAX.caixas) continue;
    ha.add(k);
    const codigo = e && !codigos.has(e.codigo) ? e.codigo : Caderno.codigoNovo(c, v.folha);
    codigos.add(codigo);
    if (e) trazidos.add(e.codigo);
    const x = Caderno.caixa({ ...v, id: novoId('cx'), codigo, noPlano: e?.codigo || '', ref: v.ref || '', porque: v.porque || '', de: !dito || e?.proposta ? 'proposta' : 'plano', marca: '', escolha: [], outro: '', resposta: '', foi: null });
    // A value the plan has is shown as the plan's, and nobody has chosen it yet.
    x.plano = x.plano.filter((p) => x.opcoes.includes(p));
    c.caixas.push(x);
    if (x.quem && c.personas.length < 6 && ['casos', 'percurso'].includes(x.folha) && !c.personas.some((p) => chave(p) === chave(x.quem))) c.personas.push(x.quem);
    postas += 1;
  }
  // The boxes of a sheet are read in the plan's order, and the ideas after them.
  if (entradas.length) {
    const lugar = new Map(entradas.map((e, i) => [e.codigo, i]));
    const { folha } = lista(vindas)[0] || {};
    const [dela, outras] = [c.caixas.filter((x) => x.folha === folha), c.caixas.filter((x) => x.folha !== folha)];
    const n = (x) => (lugar.has(x.noPlano) ? lugar.get(x.noPlano) : 1e6);
    c.caixas = [...outras, ...dela.map((x, i) => [x, i]).sort((p, q) => n(p[0]) - n(q[0]) || p[1] - q[1]).map(([x]) => x)];
  }
  return postas;
}
/**
 * What the plan has with a code for one sheet: what goes in as it is, what needs somebody to put it in order, and
 * what came mixed up (a scan read in columns): those only the AI can untangle, and if it does not they show as missing.
 */
function doPlanoPara(c, folha) {
  const { traz, faltam } = PlanoCaixas.daFolha(c, folha);
  const lidas = faltam.map((e) => ({ e, x: PlanoCaixas.emCampos(folha, e) }));
  return { traz, prontas: lidas.filter(({ x }) => x.limpa && !x.sobra), dificeis: lidas.filter(({ x }) => x.limpa && x.sobra).map(({ e }) => e), confusas: lidas.filter(({ x }) => !x.limpa).map(({ e }) => e) };
}
/** Every coded box the plan has and the caderno has not, word for word, without any AI. */
function trazer(project, sub = '', { folhas = [], letra = '', para = '', confusasTambem = false } = {}) {
  let postas = 0;
  mexer(project, (n) => {
    const c = n.cadernos[sub] || erro('Este projecto ainda não tem caderno.');
    if (letra) c.folhasDe = { ...c.folhasDe, [letra]: para };
    for (const f of Caderno.COM_CAIXAS.map((x) => x.id).filter((x) => !['qualidades', 'pagina'].includes(x) && (!folhas.length || folhas.includes(x)))) {
      const { traz, prontas, dificeis, confusas } = doPlanoPara(c, f);
      postas += juntarCaixas(c, [...prontas.map(({ e }) => e), ...dificeis, ...(confusasTambem ? confusas : [])].map((e) => PlanoCaixas.inteira(f, e)), '', { entradas: traz });
    }
    if (postas) c.v += 1;
  });
  return postas;
}
/** `so`: «plano», only what it says; «ideias», what it leaves out too, kept apart. `motor`: who writes, when a person chose. */
const pedirFolhas = (project, sub, folhas, { so = '', motor = '' } = {}) => mexer(project, (n) => {
  const c = n.cadernos[sub] || erro('Este projecto ainda não tem caderno.');
  const l = ORDEM.filter((f) => !lista(folhas).length || folhas.includes(f));
  c.escrever = { estado: 'a_fazer', faltam: l, agora: l[0], erro: '', mexeu: new Date().toISOString(), custoUsd: 0, mal: [], so: so === 'plano' ? 'plano' : '', motor };
});

/** One sheet at a time, saved after each: closing the page loses nothing, and what is written can already be read. */
async function escrever({ gravar, runPack, projectId, sub = '' }) {
  const { montar } = require('./nova-ia');
  for (;;) {
    const p = await gravar((project) => {
      const c = nova.ler(project).cadernos[sub];
      if (c?.escrever?.estado !== 'a_fazer') return null;
      if (!c.escrever.faltam.length) { mexer(project, (n) => { Object.assign(n.cadernos[sub].escrever, { estado: 'pronto', agora: '', mexeu: new Date().toISOString() }); n.cadernos[sub].v += 1; }); return null; }
      mexer(project, (n) => { Object.assign(n.cadernos[sub].escrever, { agora: c.escrever.faltam[0], mexeu: new Date().toISOString() }); });
      return JSON.parse(JSON.stringify(project));
    });
    if (!p) return;
    const c0 = nova.ler(p).cadernos[sub];
    const f = c0.escrever.faltam[0];
    const { so, motor } = c0.escrever;
    const vindas = [];
    let mal = '';
    let parar = false;
    let custo = 0;
    const docs = sub ? '' : documentos(p.workspace?.snapshot);
    // What the plan has with a code goes in first, as it is written: it costs nothing, and none can be lost.
    const { traz, prontas, dificeis, confusas } = doPlanoPara(c0, f);
    const porArrumar = [...dificeis, ...confusas];
    vindas.push(...prontas.map(({ x }) => ({ ...x, folha: f })));
    /** One question to the AI about this sheet. */
    const perguntar = async (mais) => {
      const { pack, input } = montar(p, { pedido: 'caderno_folha', folha: f, sub, so, ...mais });
      const o = await runPack(pack, { projectId, project: p, snapshot: p.workspace?.snapshot || null, input, motor });
      custo += Math.max(0, Number(o.costUsd) || 0);
      if (o.error) throw Object.assign(new Error(o.error), { status: o.status });
      return o.result.itens.map((x) => ({ ...x, folha: f }));
    };
    const jaVao = () => vindas.map((x) => ({ codigo: x.codigo || '', titulo: x.titulo }));
    try {
      for (let i = 0; i < porArrumar.length; i += 20) vindas.push(...await perguntar({ entradas: porArrumar.slice(i, i + 20) }));
      // With every question of the first page answered there is nothing to ask the AI. A sheet the plan already brings
      // whole asks for ideas only when somebody wants them.
      const porPerguntar = f === 'pagina' ? Caderno.daFolha(c0, f).some(Caderno.porEscrever) : !(traz.length && so === 'plano');
      if (porPerguntar) {
        const novas = await perguntar({ jaVao: jaVao(), soIdeias: traz.length > 0 });
        vindas.push(...novas);
        // A second look at a plan without codes: what is there and did not come. Only what can be quoted goes in.
        if (f !== 'pagina' && !traz.length && c0.plano.texto.length > 600 && novas.some((x) => noPlano(`${c0.plano.texto}\n${docs}`, x.citacao))) {
          vindas.push(...(await perguntar({ jaVao: jaVao(), confere: true, so: 'plano' })).filter((x) => noPlano(`${c0.plano.texto}\n${docs}`, x.citacao)));
        }
      }
    } catch (e) { mal = String(e.message || e).slice(0, 200); parar = [402, 409].includes(e.status); }
    await gravar((project) => mexer(project, (n) => {
      const c = n.cadernos[sub];
      if (c?.escrever?.estado !== 'a_fazer') return;
      const w = c.escrever;
      Object.assign(w, { mexeu: new Date().toISOString(), custoUsd: w.custoUsd + custo });
      if (f === 'pagina') responderPagina(c, vindas, docs); else juntarCaixas(c, vindas, docs, { so, entradas: traz });
      // The ones the AI was asked to put in order and did not bring back: with everything the plan says, as it says it.
      if (!parar && dificeis.length) juntarCaixas(c, dificeis.map((e) => PlanoCaixas.inteira(f, e)), docs, { entradas: traz });
      c.v += 1;
      if (parar) { Object.assign(w, { estado: 'parado', erro: mal }); return; }
      if (mal) w.mal.push(`${Caderno.folha(f).nome}: ${mal}`);
      w.faltam = w.faltam.filter((x) => x !== f);
    }));
    // Without the AI the writing stops here, but what the plan has with a code still goes in.
    if (parar) { await gravar((project) => (nova.ler(project).cadernos[sub] ? trazer(project, sub) : 0)); return; }
  }
}
/** The AI read the answers and the notes: what they imply becomes new boxes, waiting for a yes like any other. */
function juntarLeitura(project, sub, { resumo = '', conversa = [], caixas = [] }, agora) {
  let postas = 0;
  mexer(project, (n) => {
    const c = n.cadernos[sub] || erro('Este projecto ainda não tem caderno.');
    postas = juntarCaixas(c, caixas);
    c.v += 1;
    c.leitura = { em: agora, v: c.v, resumo, conversa };
    for (const x of c.notas) x.lida = true;
  });
  return postas;
}

// ---- what was decided goes to the project ----------------------------------------------------------
const TIRAR = {
  regra: 'regra_apagar', entidade: 'entidade_apagar', jornada: 'jornada_apagar', estado: 'estado_apagar', bloco: 'bloco_apagar', aberta: 'decisao_apagar', adiada: 'adiada_apagar',
};
/** Takes out what an earlier decision had put there. What is already gone is not an error. */
function tirar(project, foi, fazer) {
  if (!foi?.id) return;
  if (foi.tipo === 'requisito' || foi.tipo === 'pergunta') {
    const l = lista(project[foi.tipo === 'requisito' ? 'requirements' : 'clarificationQuestions']);
    if (l.some((x) => x.id === foi.id)) fazer('apagar', { tipo: foi.tipo, id: foi.id });
    return;
  }
  if (foi.tipo === 'fase') { project.phases = lista(project.phases).filter((f) => f.id !== foi.id); return; }
  const campo = { regra: 'regras', entidade: 'entidades', jornada: 'jornadas', estado: 'estados', bloco: 'blocos', aberta: 'abertas', adiada: 'adiadas' }[foi.tipo];
  if (campo && nova.ler(project)[campo].some((x) => x.id === foi.id)) fazer(TIRAR[foi.tipo], { id: foi.id });
}

/** One box, one step: what a person marked as one thing is not split in two on the way to the board. */
function desenhoDoPercurso(vivos) {
  const raias = [...new Set(vivos.map((x) => x.quem || 'Quem usa'))].map((nome, i) => ({ id: `raia-${i + 1}`, nome }));
  const passos = vivos.map((x, i) => ({ id: `passo-${i + 1}`, raia: raias.find((r) => r.nome === (x.quem || 'Quem usa')).id, col: i, tipo: 'faz', nome: x.titulo }));
  return { raias, passos, ligacoes: passos.slice(1).map((p, i) => ({ de: passos[i].id, para: p.id })) };
}
/** One decision, where it belongs. Returns what it is tied to from now on. */
function porUnidade(project, c, u, { sub, fazer, quem, novoRequisito }) {
  const l = u.caixas.map((id) => c.caixas.find((x) => x.id === id));
  const x = l[0];
  const foi = u.foi || {};
  const n = nova.ler(project);
  const vive = (campo) => n[campo].some((y) => y.id === foi.id);
  /** Tied to a kind of thing it no longer is (a case that went from «agora» to «depois»): the old one goes. */
  const seEra = (tipo) => { if (foi.id && foi.tipo !== tipo) tirar(project, foi, fazer); return foi.tipo === tipo ? foi.id : ''; };
  const requisito = (corpo) => {
    const id = seEra('requisito');
    const antes = lista(project.requirements).find((r) => r.id === id);
    if (antes?.source === 'openspec') erro(`${x.codigo} já está escrito no repositório. Mude-o em Requisitos.`);
    if (antes) { Object.assign(antes, corpo, { updatedAt: quem.agora, updatedBy: quem.quemId }); return { id, tipo: 'requisito' }; }
    const novo = novoRequisito ? novoRequisito(project, { type: 'functional', priority: 'medium', ...corpo }, quem.quemId) : `FR-${x.id}`;
    if (!novoRequisito) project.requirements = [...lista(project.requirements), { id: novo, type: 'functional', ...corpo }];
    // A person decided it, box in hand: it does not wait to be approved a second time.
    const r = lista(project.requirements).find((y) => y.id === novo);
    if (r) r.status = 'approved';
    fazer('rotulo_guardar', { chave: novo, etiqueta: 'caso' });
    if (sub) fazer('etiquetar', { ids: [novo], sub });
    return { id: novo, tipo: 'requisito' };
  };
  const adiar = (titulo, sinal) => {
    const id = seEra('adiada');
    if (id && vive('adiadas')) tirar(project, foi, fazer);
    fazer('adiar', { titulo: titulo.slice(0, 200), sinal: sinal.slice(0, 300), sub });
    return { id: nova.ler(project).adiadas[0].id, tipo: 'adiada' };
  };
  const de = `Caderno, ${u.codigos.slice(0, 3).join(', ')}`;
  const porque = [x.de === 'plano' && x.ref ? `Do plano, ${x.ref}.` : '', x.cliente ? `Decidido por ${x.por}, do cliente.` : ''].filter(Boolean).join(' ');

  switch (u.folha) {
    case 'pagina': {
      const t = Caderno.valor(x);
      if (!t) erro(`${x.codigo}: escreva a resposta.`);
      const com = x.cliente ? x.por : c.sessoes.find((s) => s.id === x.sessao)?.com || '';
      fazer('canvas_responder', { sub, bloco: x.alvo, texto: t, ...(com ? { prova: 'provado', quem: `${com}: confirmou no caderno, em ${String(x.em).slice(0, 10)}.` } : { prova: 'por_provar' }) });
      return { id: x.alvo, tipo: 'canvas' };
    }
    case 'volta': {
      const nome = Caderno.valor(x);
      if (x.marca === 'depois') return adiar(`Ligar a: ${nome}`, 'Quando a primeira versão estiver a ser usada.');
      seEra('bloco');
      if (vive('blocos')) { fazer('bloco_editar', { id: foi.id, nome, frase: x.texto }); return foi; }
      // The arrow needs the other end: the application. When the drawing has none yet, it starts here.
      const tipos = ['pessoa', 'externo', 'sistema'];
      const nossa = sub ? n.blocos.find((b) => b.sub === sub) : n.blocos.find((b) => !b.pai && !tipos.includes(b.tipo));
      const app = nossa || { id: 'app', nome: project.name, frase: '', tipo: 'aplicacao', pai: '' };
      const eu = { id: 'eu', nome, frase: x.texto, tipo: x.tipo === 'pessoa' ? 'pessoa' : x.tipo === 'fora' ? 'externo' : 'peca', pai: x.tipo === 'nosso' ? nossa?.id || '' : '' };
      if (!nossa) fazer('blocos_importar', { blocos: [app], ligacoes: [] });
      const appId = nossa?.id || nova.ler(project).blocos.find((b) => !b.pai && b.nome === project.name)?.id || '';
      if (x.tipo === 'nosso') eu.pai = appId;
      fazer('blocos_importar', { blocos: [eu], ligacoes: [] });
      const b = nova.ler(project).blocos.find((y) => y.pai === eu.pai && y.nome.toLowerCase() === nome.toLowerCase());
      const [d, p] = x.tipo === 'pessoa' ? [b.id, appId] : [appId, b.id];
      if (x.tipo !== 'nosso' && appId && !nova.ler(project).ligacoes.some((y) => y.de === d && y.para === p)) fazer('ligacao_trocar', { de: d, para: p, frase: x.passa, tipo: 'usa' });
      return { id: b.id, tipo: 'bloco' };
    }
    case 'percurso': {
      const vivos = l.filter((y) => y.marca !== 'sai');
      const j = n.jornadas.find((y) => y.id === foi.id);
      // Drawn on by hand since: the drawing wins, and the person is told where to settle it.
      if (j && j.em > foi.em) erro(`A jornada «${j.titulo}» já foi mudada no quadro. Acerte-a em Requisitos, Jornadas.`);
      return { id: fazer('jornada_guardar', { ...(j ? { id: j.id } : { sub }), titulo: x.grupo || 'O percurso', quem: vivos[0].quem || 'Quem usa', desenho: desenhoDoPercurso(vivos) }).id, tipo: 'jornada' };
    }
    case 'regras': {
      const quemMuda = x.marca === 'nunca' ? 'ninguém: nunca muda' : Caderno.escolhas(x).join(', ') || (x.opcoes.length === 1 ? x.opcoes[0] : 'por dizer');
      return { id: fazer('regra_guardar', { ...(vive('regras') ? { id: foi.id } : { sub }), de, texto: Caderno.valor(x).slice(0, 300), quem: quemMuda }).id, tipo: 'regra' };
    }
    case 'estados': return { id: fazer('estado_guardar', { ...(vive('estados') ? { id: foi.id } : { sub }), nome: x.titulo, passos: x.passos }).id, tipo: 'estado' };
    case 'casos': case 'depois': {
      const nome = x.titulo;
      if (x.marca === 'depois') return adiar(nome, 'Quando a primeira versão estiver a ser usada.');
      const ese = x.ese ? `E se ${Caderno.semPergunta(x.ese)}? ${x.resposta || 'Por responder.'}` : x.resposta;
      return requisito({ title: nome.slice(0, 200), condition: x.quem ? `${x.quem} quer isto` : '', shall: [x.quem ? `${x.quem} consegue: ${nome.charAt(0).toLowerCase()}${nome.slice(1)}.` : `${nome}.`, ese].filter(Boolean).join(' '), verification: x.feito ? `Feito quando ${x.feito}` : '', rationale: [`${de}.`, porque].filter(Boolean).join(' ') });
    }
    case 'falhas': {
      if (x.marca === 'depois') return adiar(`Quando corre mal: ${x.titulo}`, 'Quando acontecer a primeira vez, ou antes da segunda versão.');
      const faz = [...Caderno.escolhas(x), x.resposta].filter(Boolean).join('; ');
      if (!faz) erro(`${x.codigo}: diga o que se faz.`);
      return requisito({ title: `Tratar quando ${x.titulo.charAt(0).toLowerCase()}${x.titulo.slice(1)}`.slice(0, 200), condition: x.titulo, shall: `${faz.charAt(0).toUpperCase()}${faz.slice(1)}.`, verification: `Provoque o caso «${x.titulo}», e veja que ${faz}.`, rationale: [`${de}.`, porque].filter(Boolean).join(' ') });
    }
    case 'acessos': {
      fazer('ponto_guardar', { id: 'seguranca', texto: l.map((y) => Caderno.emFrase(y)).join('. ').slice(0, 1000) });
      return { id: 'seguranca', tipo: 'ponto' };
    }
    case 'guarda': {
      const prazo = Caderno.escolhas(x)[0] || x.resposta;
      if (chave(prazo) === 'nao guardar') { if (foi.tipo === 'entidade') tirar(project, foi, fazer); return { id: fazer('regra_guardar', { ...(foi.tipo === 'regra' && vive('regras') ? { id: foi.id } : { sub, de }), texto: `Não se guarda: ${x.titulo.charAt(0).toLowerCase()}${x.titulo.slice(1)}`, quem: 'ninguém: nunca muda' }).id, tipo: 'regra' }; }
      seEra('entidade');
      const velha = n.entidades.find((y) => y.id === foi.id);
      return { id: fazer('entidade_guardar', { ...(velha ? { ...velha } : { sub }), nome: x.titulo, guarda: x.texto || x.titulo, pessoal: Boolean(x.quem) || velha?.pessoal, prazo }).id, tipo: 'entidade' };
    }
    case 'marcos': {
      if (comercial.fasesDe(project).some((f) => f.deOnde === 'repositorio')) erro('As fases deste projecto vivem no repositório. Mude-as em Plano, Fases.');
      if (lista(project.phases).length === 3 && project.phases.every((f) => comercial.faseDeModelo(f.name))) project.phases = [];
      const corpo = { name: x.titulo, objective: x.resposta || x.texto, deliverables: x.escolha.length ? x.escolha : x.opcoes, acceptanceCriteria: x.feito ? [x.feito] : [], durationWeeks: Number(String(x.outro).replace(',', '.').match(/\d+(\.\d+)?/)?.[0]) || 0 };
      const antes = lista(project.phases).find((f) => f.id === foi.id);
      // What was written in the plan and the notebook does not have stays: an empty answer is not a change of mind.
      if (antes) { Object.assign(antes, corpo, { objective: corpo.objective || antes.objective || '', durationWeeks: corpo.durationWeeks || antes.durationWeeks || 0 }); return { id: antes.id, tipo: 'fase' }; }
      const id = novoId('fase');
      project.phases = [...lista(project.phases), { id, status: 'planned', ...corpo }];
      return { id, tipo: 'fase' };
    }
    case 'abertas': {
      if (Caderno.decidida(x)) { if (vive('abertas')) fazer('decisao_fechar', { id: foi.id }); return { id: '', tipo: 'decidida' }; }
      if (vive('abertas')) return foi;
      return { id: fazer('decisao_abrir', { sub, titulo: x.titulo, opcoes: x.opcoes.map((nome) => ({ nome })), serve: de }).id, tipo: 'aberta' };
    }
    case 'perguntas': {
      const antes = lista(project.clarificationQuestions).find((q) => q.id === foi.id);
      const corpo = { question: x.titulo, answer: x.resposta, status: x.resposta ? 'answered' : 'open', updatedAt: quem.agora };
      if (antes) { Object.assign(antes, corpo); return foi; }
      const id = `q_${crypto.randomUUID().slice(0, 8)}`;
      project.clarificationQuestions = [{ id, context: [`${de}.`, x.dono && `Quem sabe: ${x.dono}.`].filter(Boolean).join(' '), createdAt: quem.agora, ...corpo }, ...lista(project.clarificationQuestions)].slice(0, 600);
      return { id, tipo: 'pergunta' };
    }
    case 'ferramentas': {
      if (x.marca === 'nosso') { if (foi.id) tirar(project, foi, fazer); return { id: '', tipo: 'nosso' }; }
      const candidatos = Caderno.linhasDe(x.resposta.split(/[,;\n]/));
      if (candidatos.length > 1) { seEra('aberta'); if (foi.tipo === 'aberta' && vive('abertas')) return foi; return { id: fazer('decisao_abrir', { sub, titulo: `Que ferramenta para: ${x.titulo.toLowerCase()}?`, opcoes: candidatos.map((nome) => ({ nome })), confirmar: [x.texto && `Tem de: ${x.texto}`, x.contra && `Não pode: ${x.contra}`].filter(Boolean).map((t) => t.slice(0, 200)), serve: de }).id, tipo: 'aberta' }; }
      return adiar(`Que ferramenta para: ${x.titulo.toLowerCase()}?`, `Antes de a construir. Tem de: ${x.texto || 'por dizer'}. Não pode: ${x.contra || 'por dizer'}.`);
    }
    default: return erro('Esta folha não passa para lado nenhum: a IA lê-a do caderno.');
  }
}

/** A person chose what passes. Each one that cannot says why, and stays for the next time. */
function passar(project, { sub = '', chaves = [] }, { nome = '', quemId = '', agora = new Date().toISOString(), novoRequisito = null } = {}) {
  const quem = { nome, quemId, agora };
  const c = nova.ler(project).cadernos[sub] || erro('Este projecto ainda não tem caderno.');
  const fazer = (op, args) => nova.aplicar(project, { op, args }, quem);
  const feitas = [];
  const falhou = [];
  const quer = new Set(chaves);
  // The same question asked on two sheets passes once, and both boxes point at it.
  const chaveIgual = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const passadas = new Map();
  for (const u of Caderno.porPassar(c).filter((x) => quer.has(x.chave))) {
    try {
      let foi = { id: '', tipo: 'fora' };
      const x = c.caixas.find((y) => y.id === u.caixas[0]);
      const aberta = ['abertas', 'perguntas'].includes(u.folha) && !Caderno.decidida(x) && !u.foi ? chaveIgual(x.titulo) : '';
      if (u.estado === 'tirar') tirar(project, u.foi, fazer); else foi = (aberta && passadas.get(aberta)) || porUnidade(project, c, u, { sub, fazer, quem, novoRequisito });
      if (aberta) passadas.set(aberta, foi);
      feitas.push({ ...u, aberta: Boolean(aberta), foi: { em: agora, id: foi.id || '', tipo: foi.tipo || '', marca: u.marca } });
    } catch (e) { falhou.push({ chave: u.chave, codigos: u.codigos, porque: e.message }); }
  }
  mexer(project, (n) => {
    const novo = n.cadernos[sub];
    for (const u of feitas) for (const id of u.caixas) { const x = novo.caixas.find((y) => y.id === id); if (x) x.foi = u.foi; }
    novo.v += 1;
    n.rev += 1;
  });
  return { feitas, falhou };
}

module.exports = { ORDEM, PARADO_MS, daPlataforma, comecar, parou, pedirFolhas, escrever, juntarCaixas, juntarLeitura, noPlano, passar, trazer, doPlanoPara };
