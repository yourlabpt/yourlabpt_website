/**
 * Pieces of an application (lib/packs-pecas.js), into and out of the project: what the AI reads to
 * cut them, and the tasks they become once a person accepts them. A piece is a task like any other,
 * with the pieces it waits for and the steps to try it.
 */
const crypto = require('crypto');
const nova = require('./nova');
const workItems = require('./work-items');
const { eDeModelo } = require('../public/nova/construcao');

const lista = (v) => (Array.isArray(v) ? v : []);
const texto = (v, max = 400) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);
const MAX_REQUISITOS = 60;

const aberta = (t) => !['completed', 'cancelled'].includes(t.status);

/** Every requirement, typed here or written in the repository, once. */
function requisitosTodos(project) {
  const l = lista(project?.requirements).filter((r) => r.type !== 'test_case' && !['deprecated', 'rejected'].includes(r.status)).map((r) => ({ id: r.id, titulo: texto(r.title, 200), texto: [r.title, r.shall && `O sistema ${String(r.shall).replace(/^\s*(deve|shall)\s+/i, 'deve ')}`, r.verification && `Prova-se: ${r.verification}`].filter(Boolean).join('. ').slice(0, 420), parte: texto(r.phase, 120), feito: ['implemented', 'done', 'verified'].includes(r.status) }));
  const ha = new Set(l.map((r) => r.titulo.toLowerCase()));
  for (const s of lista(project?.workspace?.snapshot?.requirements)) {
    for (const r of lista(s.requirements)) {
      if (!r?.title || ha.has(String(r.title).toLowerCase())) continue;
      ha.add(String(r.title).toLowerCase());
      l.push({ id: r.id || `${s.capability}/${r.title}`.slice(0, 80), titulo: texto(r.title, 200), texto: [r.title, texto(r.text || r.shall || r.body, 260)].filter(Boolean).join('. '), parte: texto(s.capability, 120), feito: false });
    }
  }
  return l;
}

/** The parts a person can choose from: the phases or capabilities the requirements name, with how many each has. */
function partes(project) {
  const m = new Map();
  for (const r of porConstruir(project)) if (r.parte) m.set(r.parte, (m.get(r.parte) || 0) + 1);
  return [...m].map(([nome, quantos]) => ({ nome, quantos }));
}
/** Not built, and not in a task already: a piece never asks twice for the same thing. */
function porConstruir(project) {
  const pedidos = new Set(workItems.getWorkItems(project).filter((t) => t.status !== 'cancelled' && !eDeModelo(t)).flatMap((t) => lista(t.linkedRequirementIds)));
  const escritos = workItems.getWorkItems(project).filter((t) => t.status !== 'cancelled' && !eDeModelo(t)).map((t) => String(t.descriptionMarkdown || '').match(/^Requisitos: (.+)$/m)?.[1] || '').join(', ').split(', ');
  return requisitosTodos(project).filter((r) => !r.feito && !pedidos.has(r.id) && !escritos.includes(r.id));
}

/** What the AI needs to cut the project (lib/nova-ia.js puts the rest of the project beside it). */
function paraDividir(project, { parte = '', primeiro = '' } = {}) {
  const todos = porConstruir(project).filter((r) => !parte || r.parte === parte);
  const tarefas = workItems.getWorkItems(project).filter((t) => t.status !== 'cancelled' && !eDeModelo(t) && t.executorMode !== 'agent' && !/^(Canvas:|IA:)/.test(t.title));
  return {
    parte, primeiro: texto(primeiro, 600),
    requisitos: todos.slice(0, MAX_REQUISITOS).map(({ id, texto: t }) => ({ id, texto: t })),
    aMais: Math.max(0, todos.length - MAX_REQUISITOS),
    feito: tarefas.slice(0, 40).map((t) => `${t.title}${t.status === 'completed' ? ' (feito)' : ''}`),
    temCodigo: lista(project?.workspace?.snapshot?.sessions).length > 0 || tarefas.some((t) => t.change?.status === 'merged'),
  };
}

/** The pieces a person left on the page, in the shape a task is made from. Throws in words for them. */
function limpar(pecas) {
  const l = lista(pecas).slice(0, 20).map((x) => ({
    titulo: texto(x?.titulo, 160), faz: texto(x?.faz, 1000), experimentar: texto(x?.experimentar, 800), tamanho: x?.tamanho === 'normal' ? 'normal' : 'pequena',
    pronto: lista(x?.pronto).map((c) => texto(c, 300)).filter(Boolean).slice(0, 8), requisitos: lista(x?.requisitos).map((r) => texto(r, 80)).filter(Boolean), precisa: lista(x?.precisa).map(Number),
  }));
  if (!l.length) throw new Error('Não ficou nenhuma peça. Deixe pelo menos uma.');
  for (const [i, x] of l.entries()) {
    if (!x.titulo) throw new Error(`Falta o nome da peça ${i + 1}.`);
    if (!x.pronto.length) throw new Error(`Diga como se sabe que «${x.titulo}» está pronta: um caso, pelo menos.`);
  }
  return l.map((x, i) => ({ ...x, precisa: [...new Set(x.precisa)].filter((n) => n >= 1 && n <= i) }));
}

const descricao = (x) => [x.faz, `Pronto quando:\n${x.pronto.map((c) => `- ${c}`).join('\n')}`, x.experimentar && `Como experimentar:\n${x.experimentar}`, x.requisitos.length && `Requisitos: ${x.requisitos.join(', ')}`].filter(Boolean).join('\n\n');

/**
 * The accepted pieces become tasks, each waiting for the ones it needs, and join the building list in
 * order. `trocar`: the old generated tasks go to «cancelled» — they stay readable, and out of the way.
 */
function criar(project, vindas, { trocar = false, nome = '', quemId = '', agora = new Date().toISOString() } = {}) {
  const pecas = limpar(vindas);
  const ids = pecas.map(() => `witem_${crypto.randomUUID()}`);
  const regras = nova.regrasDe(project);
  const titulos = new Map(requisitosTodos(project).map((r) => [r.id, r.titulo]));
  const novas = pecas.map((x, i) => workItems.normalizeWorkItem({
    id: ids[i], title: x.titulo, descriptionMarkdown: descricao(x), complexity: x.tamanho === 'normal' ? 'medium' : 'low', status: 'planned', origin: 'human', executorMode: 'human', deliveryStageId: 'implementation',
    dependencyTaskIds: x.precisa.map((n) => ids[n - 1]), linkedRequirementIds: x.requisitos, createdAt: agora, updatedAt: agora, createdBy: quemId, updatedBy: quemId,
  }, { project, actorUserId: quemId }));
  let trocadas = 0;
  const antes = workItems.getWorkItems(project).map((t) => {
    if (!trocar || !aberta(t) || !eDeModelo(t) || t.change?.status === 'open') return t;
    trocadas += 1;
    return workItems.addWorkItemUpdate({ ...t, status: 'cancelled', forClaude: false, updatedAt: agora }, 'Trocada pelas peças, que se conseguem construir e experimentar.', { actorUserId: quemId, nowIso: () => agora });
  });
  workItems.setWorkItems(project, [...novas, ...antes]);
  for (const [i, x] of pecas.entries()) {
    const serve = titulos.get(x.requisitos[0]) || (regras.length === 1 ? regras[0].texto : '');
    if (serve) nova.aplicar(project, { op: 'servir', args: { tarefa: ids[i], serve } }, { nome, quemId, agora });
  }
  const n = nova.ler(project);
  const vivas = new Set(workItems.getWorkItems(project).filter(aberta).map((t) => t.id));
  n.construcao = { ...n.construcao, tarefas: [...n.construcao.tarefas.filter((id) => vivas.has(id) || !trocar), ...ids], estado: n.construcao.estado === 'ligada' ? 'ligada' : 'parada', motivo: '' };
  n.pecas = null;
  n.rev += 1;
  project.nova = nova.normalizar(n);
  return { ids, trocadas };
}

module.exports = { requisitosTodos, porConstruir, partes, paraDividir, limpar, criar, eDeModelo, descricao };
