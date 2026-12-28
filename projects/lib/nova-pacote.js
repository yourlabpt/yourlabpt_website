/**
 * «Preencher o projecto»: from what a person tells and what the internet says today, a first
 * version of every artefact, waiting for that person to read it (docs/nova/ESPECIFICACAO.md).
 *
 * One step at a time, in the order the guide gives: each step works on a copy of the project
 * where the drafts of the steps before are already in, so the requirements know the rules and the
 * drawing knows the requirements. The copy is thrown away. What is kept is a list of items, and
 * an item only enters the project when a person says it is right, with the words they left in it.
 *
 * It runs behind the page, writing after each step: a restart loses one step, not the package.
 */
const crypto = require('crypto');
const nova = require('./nova');
const { montar } = require('./nova-ia');
const Campos = require('../public/nova/pacote-campos');
const workItems = require('./work-items');
const ideia = require('./nova-ideia');

const PARADO_MS = 8 * 60 * 1000;
const novoId = (p) => `${p}_${crypto.randomUUID().slice(0, 8)}`;
const lista = (v) => (Array.isArray(v) ? v : []);
const copia = (x) => JSON.parse(JSON.stringify(x));
const texto = (v, max = 4000) => String(v ?? '').trim().slice(0, max);

/** Writes in the package without touching what a person has open: no new `rev`. */
function mexer(project, fn) {
  const n = nova.ler(project);
  fn(n);
  project.nova = nova.normalizar(n);
  return project.nova;
}
const nomesDe = (project) => [project.name, project.clientName, ...String(project.clientName || '').split(/\s+/).filter((x) => x.length > 3)].filter(Boolean);

/** One accepted item, into the project, by the same operations the pages use. Returns its new id. */
function porItem(project, item, { nome = '', quemId = '', agora = new Date().toISOString(), novoRequisito = null } = {}) {
  const fazer = (op, args) => nova.aplicar(project, { op, args }, { nome, quemId, agora });
  const d = item.dados;
  switch (item.passo) {
    case 'canvas': fazer('canvas_responder', { sub: '', bloco: d.id, texto: d.texto, prova: 'por_provar' }); return d.id;
    case 'regras': return fazer('regra_guardar', { texto: d.texto, quem: d.quem, de: 'Proposta da IA, revista' }).id;
    case 'jornadas': return fazer('jornada_guardar', { quem: d.quem, titulo: d.titulo, passos: d.passos, falha: d.falha }).id;
    case 'requisitos': {
      const corpo = { title: d.titulo, type: ['regra', 'caso'].includes(d.etiqueta) || !d.etiqueta ? 'functional' : 'non_functional', condition: d.quando, shall: d.faz, measure: d.medida, verification: d.teste, rationale: item.porque };
      const id = novoRequisito ? novoRequisito(project, corpo, quemId) : `FR-rascunho-${item.id}`;
      if (!novoRequisito) project.requirements = [...lista(project.requirements), { id, status: 'draft', ...corpo }];
      fazer('rotulo_guardar', { chave: id, etiqueta: d.etiqueta || 'caso', quem: d.quem });
      return id;
    }
    case 'desenho': {
      fazer('blocos_importar', { blocos: [{ id: item.id, nome: d.nome, frase: d.frase, tipo: d.tipo, papel: d.papel, forma: d.forma, pai: '' }], ligacoes: [] });
      return nova.ler(project).blocos.find((b) => !b.pai && b.nome.toLowerCase() === String(d.nome).toLowerCase())?.id || '';
    }
    case 'dados': return fazer('entidade_guardar', { nome: d.nome, guarda: d.guarda, pessoal: d.pessoal, prazo: d.prazo, quemVe: d.quemVe }).id;
    case 'pontos': if (d.id === 'alojamento') fazer('alojamento', { sitio: d.texto }); else fazer('ponto_guardar', { id: d.id, texto: d.texto }); return d.id;
    case 'decisoes': fazer('adiar', { titulo: d.titulo, sinal: d.sinal }); return '';
    case 'ciclo': return fazer('ciclo_criar', { meta: d.meta }).id;
    case 'tarefas': {
      const id = `witem_${crypto.randomUUID()}`;
      const t = workItems.normalizeWorkItem({ id, title: d.titulo, descriptionMarkdown: `${d.faz}\n\nPronto quando:\n${lista(d.pronto).map((x) => `- ${x}`).join('\n')}`, complexity: 'low', status: 'planned', origin: 'human', executorMode: 'human', deliveryStageId: 'implementation', createdAt: agora, updatedAt: agora, createdBy: quemId, updatedBy: quemId }, { project, actorUserId: quemId });
      workItems.setWorkItems(project, [t, ...workItems.getWorkItems(project)]);
      if (d.serve) fazer('servir', { tarefa: id, serve: d.serve });
      return id;
    }
    default: return '';
  }
}

/** The arrows whose two ends are in the project by now: an end is an item of the package, or a block that was there. */
function ligar(project, pacote, quem) {
  const n = nova.ler(project);
  const real = (id) => pacote.itens.find((i) => i.passo === 'desenho' && i.dados.chave === id)?.feito || (n.blocos.some((b) => b.id === id) ? id : '');
  const prontas = pacote.ligacoes.map((l) => ({ de: real(l.de), para: real(l.para), frase: l.frase })).filter((l) => l.de && l.para);
  if (prontas.length) nova.aplicar(project, { op: 'blocos_importar', args: { blocos: [], ligacoes: prontas } }, quem);
}

/** A copy of the project with every draft still waiting already in: what the next step reads. */
function ensaio(project) {
  const p = copia(project);
  const pacote = nova.ler(p).pacote;
  if (!pacote) return p;
  for (const passo of Campos.PASSOS) {
    for (const item of pacote.itens.filter((i) => i.passo === passo.id && i.estado === 'novo')) {
      // A draft that does not fit (a second goal for the week, data with no deadline) is just not read by the next step.
      try { item.feito = porItem(p, item.passo === 'dados' && item.dados.pessoal && !item.dados.prazo ? { ...item, dados: { ...item.dados, prazo: 'por definir' } } : item); } catch { /* fica de fora do ensaio */ }
    }
  }
  try { ligar(p, pacote, {}); } catch { /* idem */ }
  return p;
}

const comItens = (passo, l, r) => l.map((x) => ({ id: novoId('pct'), passo, run: r.runId || '', estado: 'novo', ...x }));
/** What each step asks for, and the items its answer becomes. `p` is the rehearsal copy. */
const FAZER = {
  async pesquisa(p, { pedir, procurar }) {
    if (!procurar) return { itens: [] };
    const o = await pedir(p, { pedido: 'que_pesquisar' });
    const paginas = [];
    for (const q of o.result.perguntas) {
      const achadas = await procurar(q.pergunta).catch((e) => { if (e.status === 409) throw e; return []; });
      for (const f of achadas.slice(0, 5)) if (!paginas.some((x) => x.url === f.url)) paginas.push({ ...f, n: paginas.length + 1 });
    }
    if (!paginas.length) return { itens: [], nota: 'A pesquisa não encontrou páginas que servissem.' };
    const r = await pedir(p, { pedido: 'resumir_pesquisa', perguntas: o.result.perguntas }, { fontes: paginas.slice(0, 24) });
    return { itens: [], factos: r.result.factos, perguntas: o.result.perguntas };
  },
  async canvas(p, { pedir }) {
    const r = await pedir(p, { pedido: 'canvas_todo' });
    return { itens: comItens('canvas', r.result.respostas.map((x) => ({ dados: { id: x.id, texto: x.rascunho }, porque: x.porque, assumi: x.assumi, confirmar: x.confirmar })), r) };
  },
  async desenho(p, { pedir }) {
    const r = await pedir(p, { pedido: 'desenhar', pai: '' });
    // The keys are this package's own: two drafts never share one.
    const marca = novoId('b');
    const k = (id) => (r.result.blocos.some((b) => b.chave === id) ? `${marca}-${id}` : id);
    return { itens: comItens('desenho', r.result.blocos.map(({ porque, chave, ...b }) => ({ dados: { ...b, chave: k(chave) }, porque })), r), ligacoes: r.result.ligacoes.map((l) => ({ ...l, de: k(l.de), para: k(l.para) })), duvidas: r.result.duvidas, nota: r.result.porAcertar.join(' ') };
  },
};
const rascunho = (tipo, quantos = 9) => async (p, { pedir }) => {
  const r = await pedir(p, { pedido: 'rascunho', tipo });
  return { itens: comItens(tipo, r.result.itens.slice(0, quantos).map(({ porque, ...dados }) => ({ dados, porque })), r) };
};
for (const tipo of ['regras', 'jornadas', 'requisitos', 'dados', 'pontos', 'decisoes']) FAZER[tipo] = rascunho(tipo);

/** Is this in what the person told? A rule or a need that shares almost nothing with their words was put there by the AI, and says so. */
const COM_ORIGEM = new Set(['regras', 'requisitos']);
const acrescentado = (item, contado) => COM_ORIGEM.has(item.passo) && contado.length > 60 && ideia.parecidos(contado, [item.dados.texto, item.dados.titulo, item.dados.faz].filter(Boolean).join(' ')) < 0.34;

const criar = ({ contado, pesquisar, nome, agora }) => ({ id: novoId('pac'), em: agora, por: nome, contado: texto(contado, 6000), pesquisar: pesquisar === true, estado: 'a_fazer', passo: 'pesquisa', mexeu: agora, erro: '', feitos: {}, itens: [], ligacoes: [], duvidas: [], custoUsd: 0 });

/** Nobody is working on it any more: the server restarted, or a step never came back. */
const parou = (pacote, agora = Date.now()) => pacote?.estado === 'a_fazer' && agora - Date.parse(pacote.mexeu || 0) > PARADO_MS;

/**
 * Runs the steps still to do. `gravar(fn)` changes the stored project under its lock and answers
 * with what `fn` returned.
 */
async function encher({ gravar, runPack, procurar, projectId }) {
  let custo = 0;
  const pedir = async (p, body, extra = {}) => {
    const { pack, input } = montar(p, body, extra);
    const o = await runPack(pack, { projectId, project: p, snapshot: p.workspace?.snapshot || null, input });
    if (o.error) throw Object.assign(new Error(o.error), { status: o.status });
    custo += Math.max(0, Number(o.costUsd) || 0);
    return o;
  };
  for (const { id } of Campos.PASSOS) {
    const p = await gravar((project) => {
      const { pacote } = nova.ler(project);
      if (!pacote || pacote.estado !== 'a_fazer' || pacote.feitos[id]) return null;
      mexer(project, (n) => { n.pacote.passo = id; n.pacote.mexeu = new Date().toISOString(); });
      return ensaio(project);
    });
    if (!p) continue;
    let r = { itens: [] };
    let mal = '';
    let parar = false;
    custo = 0;
    try {
      r = await FAZER[id](p, { pedir, procurar: nova.ler(p).pacote.pesquisar ? procurar : null });
    } catch (e) {
      mal = String(e.message || e).slice(0, 300);
      // No key, or no budget left: the next steps would only say the same.
      parar = [402, 409].includes(e.status) && id !== 'pesquisa';
    }
    await gravar((project) => mexer(project, (n) => {
      if (!n.pacote) return;
      const x = n.pacote;
      Object.assign(x, { mexeu: new Date().toISOString(), custoUsd: x.custoUsd + custo });
      if (parar) { Object.assign(x, { estado: 'parado', erro: mal }); return; }
      x.feitos[id] = { erro: mal, nota: r.nota || '' };
      x.itens.push(...r.itens.map((i) => ({ ...i, fora: acrescentado(i, n.ideia || x.contado) })));
      x.ligacoes.push(...lista(r.ligacoes));
      x.duvidas.push(...lista(r.duvidas));
      if (r.factos?.length) n.factos = [...r.factos.map((f) => ({ ...f, em: x.mexeu })), ...n.factos];
    }));
    if (parar) return;
  }
  await gravar((project) => mexer(project, (n) => { if (n.pacote?.estado === 'a_fazer') Object.assign(n.pacote, { estado: 'pronto', passo: '', mexeu: new Date().toISOString() }); }));
}

/** A person said yes: the items go in, in order, with the words they left. Each one that cannot says why, and stays. */
function aceitar(project, vindos, quem) {
  const { pacote } = nova.ler(project);
  if (!pacote) throw new Error('Não há nada por rever.');
  const por = new Map(lista(vindos).map((v) => [String(v?.id || ''), v?.dados]));
  const falhou = [];
  const feitos = [];
  for (const passo of [...Campos.PASSOS, ...Campos.DE_ANTES]) {
    for (const item of pacote.itens.filter((i) => i.passo === passo.id && i.estado === 'novo' && por.has(i.id))) {
      const dados = Campos.juntar(item, por.get(item.id) || {});
      const falta = Campos.falta({ ...item, dados });
      if (falta?.dura) { falhou.push({ id: item.id, porque: falta.texto }); continue; }
      try {
        const feito = porItem(project, { ...item, dados }, quem);
        // Read and accepted by a person: it is approved, not a draft to approve again on another page.
        if (item.passo === 'requisitos') { const r = lista(project.requirements).find((x) => x.id === feito); if (r) r.status = 'approved'; }
        feitos.push({ ...item, mudado: Campos.mudou(item, dados), antes: item.dados, dados });
        Object.assign(item, { dados, feito, estado: 'certo' });
      } catch (e) { falhou.push({ id: item.id, porque: e.message }); }
    }
  }
  ligar(project, pacote, quem);
  // The week's goal and its tasks may be accepted in any order: they find each other here.
  const ciclo = pacote.itens.find((i) => i.passo === 'ciclo' && i.feito)?.feito;
  const n0 = nova.ler(project);
  const c = n0.ciclos.find((x) => x.id === ciclo && x.estado === 'em_curso');
  const tarefas = pacote.itens.filter((i) => i.passo === 'tarefas' && i.feito).map((i) => i.feito);
  if (c && tarefas.some((t) => !c.tarefas.includes(t))) nova.aplicar(project, { op: 'ciclo_editar', args: { id: c.id, tarefas: [...c.tarefas, ...tarefas] } }, quem);
  mexer(project, (n) => { for (const i of n.pacote.itens) { const novo = pacote.itens.find((x) => x.id === i.id); Object.assign(i, { dados: novo.dados, feito: novo.feito || '', estado: novo.estado }); } n.rev += 1; });
  return { feitos, falhou };
}
function tirar(project, ids) {
  const fora = [];
  mexer(project, (n) => { if (!n.pacote) throw new Error('Não há nada por rever.'); for (const i of n.pacote.itens) if (lista(ids).includes(i.id) && i.estado === 'novo') { i.estado = 'fora'; fora.push(i); } });
  return fora;
}

/**
 * The review is over: what the person accepted is put to use in one go. The canvas becomes the one in
 * use, the drawing gets its first version, and what nobody answered is left out. Nothing else to press.
 */
function fechar(project, quem) {
  const tentar = (op, args) => { try { nova.aplicar(project, { op, args }, quem); } catch { /* nothing drawn, nothing written: nothing to put to use */ } };
  const n = nova.ler(project);
  if (n.canvas['']?.rascunho) tentar('canvas_usar', { sub: '', motivo: 'Revisto depois de a IA preencher.' });
  if (n.blocos.some((b) => !b.pai) && !n.desenhos.some((d) => !d.pai)) tentar('desenho_guardar', { pai: '', motivo: 'Primeira versão, revista.' });
  if (!n.pontos.comprar?.texto) tentar('ponto_guardar', { id: 'comprar', texto: 'Ainda não se procurou. Decidiu-se construir na mesma.' });
  mexer(project, (x) => { x.pacote = null; x.rev += 1; });
}

module.exports = { fechar, criar, encher, aceitar, tirar, ensaio, porItem, mexer, parou, nomesDe, PARADO_MS };
