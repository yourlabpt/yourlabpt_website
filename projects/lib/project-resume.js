/**
 * What happened while nobody was looking.
 *
 * The engineer opens the platform after hours away, and the first thing they need is
 * not a list of projects: it is what the agents did, what is waiting on them, and what
 * broke. This turns the raw project records into exactly that, per project.
 *
 * Read-only. Nothing here decides or changes anything.
 */
const loop = require('./orchestration-loop');
const workItems = require('./work-items');
const gitRepositories = require('./git-repositories');
const agentPersonas = require('./agent-personas');
const nova = require('./nova');
const comercial = require('./nova-comercial');

/** The two every project is born with. They are the house's starting points, and wait for nobody (public/nova/guiado.js, daCasa1). */
const DA_CASA = /^(Monólito modular, SQLite até medir|Porque não uma ferramenta que já existe\?)$/;
const { eDeModelo } = require('../public/nova/construcao');

// An Execução in one of these is stopped and will not move without a person.
const STOPPED_STATUSES = new Set(['halted', 'paused_budget']);

// A delivery stage in one of these is behind the project, not where it stands.
const PASSED_STAGE_STATUSES = new Set(['approved', 'done']);

// How many waiting or failed tasks the entry screen names. Beyond this it is a count.
const ATTENTION_LIMIT = 5;

function textOr(value, fallback = '') {
  const result = value === null || value === undefined ? '' : String(value).trim();
  return result || fallback;
}

/** Most recent timestamp among the values given; empty when there is none. */
function latest(...values) {
  return values
    .map((value) => textOr(value))
    .filter(Boolean)
    .sort()
    .pop() || '';
}

/** A persona's name as people read it; the id when the registry does not know it. */
function personaLabel(personaId) {
  const id = textOr(personaId);
  if (!id) return '';
  return agentPersonas.listPersonas().find((persona) => persona.id === id)?.label || id;
}

/** What is live: the last version recorded, or what the address answered when it was opened. Null when nobody said. */
function noArDe(project) {
  const n = project.nova || {};
  const pub = (n.publicacoes || []).find((p) => p.ambiente === 'producao');
  const visto = (n.sinais?.pontos || []).find((p) => p.ambiente !== 'teste' && (p.codigo || p.erro));
  const fora = textOr(n.alojamento?.programa);
  return pub || visto || fora ? { versao: pub?.versao || '', em: pub?.em || '', fora, respondeu: visto ? !visto.erro && visto.codigo < 500 : null, vistoEm: visto?.em || '' } : null;
}

/** The canvas asks a person something: the same rule as the project's own page (public/nova/paginas.js, aEspera). */
function canvasPorResponder(project) {
  const n = project.nova || {};
  // An empty project does not start by a questionnaire: it starts by telling what one wants.
  const vazio = !(n.blocos || []).length && !(project.requirements || []).length && !Object.values((n.canvas?.['']?.emUso || n.canvas?.['']?.rascunho)?.respostas || {}).some((x) => textOr(x?.texto));
  if (vazio || textOr(n.ideia) || (n.construcao?.tarefas || []).length || (n.pacote?.itens || []).some((i) => i.estado === 'novo')) return false;
  const c = n.canvas?.[''] || {};
  const r = (c.rascunho || c.emUso)?.respostas || {};
  return nova.perguntasDe(project, '').some((q) => !q.depois && !textOr(r[q.id]?.texto) && r[q.id]?.prova !== 'perguntar');
}

/** The first delivery stage not yet approved — where the project actually stands. */
function currentStage(project) {
  const stages = Array.isArray(project.stages) ? project.stages : [];
  if (!stages.length) return { id: '', index: -1, total: 0 };
  const index = stages.findIndex((stage) => !PASSED_STAGE_STATUSES.has(textOr(stage?.status)));
  const at = index === -1 ? stages.length - 1 : index;
  return { id: textOr(stages[at]?.id), index: at, total: stages.length };
}

/**
 * The three things a person acts on. Kept separate rather than lumped into one
 * "needs attention" number, because each one is a different action: answer, wait, fix.
 */
function summarizeProject(project) {
  const execucao = loop.activeExecucao(project);
  const items = workItems.getWorkItems(project);

  let awaitingReview = 0;
  let failed = 0;
  // Named, not only counted: "1 a rever" is a number; "Rever login" is something to open.
  const attention = [];
  for (const item of items) {
    const chip = workItems.executionStatusChip(item);
    if (chip.tone !== 'review' && chip.tone !== 'failed') continue;
    if (chip.tone === 'review') awaitingReview += 1;
    else failed += 1;
    attention.push({ id: item.id, title: textOr(item.title), tone: chip.tone, label: chip.label, updatedAt: textOr(item.updatedAt) });
  }

  // An Execução holding a question is itself something to answer.
  const question = execucao?.status === 'waiting_human' ? execucao.question : null;
  if (question) awaitingReview += 1;

  const stopped = execucao && STOPPED_STATUSES.has(execucao.status) ? execucao : null;
  if (stopped) failed += 1;

  // The building, piece by piece: what «Hoje» of all the projects says about each one.
  const c = project.nova?.construcao || {};
  const pecas = (Array.isArray(c.tarefas) ? c.tarefas : []).map((id) => items.find((item) => item.id === id)).filter((item) => item && item.status !== 'cancelled');
  const construir = pecas.length ? { estado: textOr(c.estado, 'parada'), feitas: pecas.filter((item) => item.status === 'completed').length, total: pecas.length, motivo: c.estado === 'ligada' ? '' : textOr(c.motivo) } : null;

  // What waits for a person, by kind, counted from the same records the project's own pages read.
  // Decisions written in the repository count too: the last reading of it is in the project.
  // What was put off until tomorrow does not count until then (nova.adiamentos).
  const lista = (v) => (Array.isArray(v) ? v : []);
  const hoje = new Date().toISOString().slice(0, 10);
  const espera = (id) => !(project.nova?.adiamentos?.[`e:${id}`] > hoje);
  const porEstado = (...estados) => items.filter((item) => estados.includes(item.status) && espera(item.id)).length;
  const adrs = lista(project.workspace?.snapshot?.decisions).filter((d) => d.status === 'proposed' && !DA_CASA.test(textOr(d.title)) && !items.some((item) => item.id === d.task && item.change?.status === 'open') && espera(d.file)).length;
  const daIA = items.filter((item) => item.change?.status !== 'open').flatMap((item) => lista(item.updates)).filter((u) => u.decision?.status === 'proposed' && u.decision.proposal && espera(u.id)).length;
  const esperam = {
    rever: porEstado('waiting_review'),
    responder: porEstado('waiting_input'),
    paradas: porEstado('failed', 'blocked'),
    decidir: lista(project.nova?.abertas).filter((d) => espera(d.id)).length + adrs + daIA,
    // Payments of the accepted proposal that can be asked for: the phase they were waiting for is closed.
    receber: comercial.pagamentos(project.nova?.comercial, comercial.fasesDe(project)).filter((m) => m.estado === 'por_pedir' && espera(`pg${m.id}`)).length,
    problemas: lista(project.nova?.problemas).filter((p) => p.estado === 'aberto' && espera(p.id)).length,
    revisoes: lista(project.nova?.revisoes).filter((r) => espera(r.id)).length,
    ecras: lista(project.mockupSessions).filter((m) => { const ultima = lista(m.iterations).at(-1); return m.status !== 'discarded' && ultima && ultima.id !== m.approvedIterationId && ultima.verdict !== 'changes' && espera(`ec${m.id}`); }).length,
    canvas: canvasPorResponder(project) && espera('canvas') ? 1 : 0,
  };
  const vivas = items.filter((item) => !['completed', 'cancelled'].includes(item.status));
  const respostas = project.nova?.canvas?.['']?.emUso?.respostas || project.nova?.canvas?.['']?.rascunho?.respostas || {};
  const comecado = Boolean(textOr(project.nova?.ideia) || Object.values(respostas).some((r) => textOr(r?.texto)) || lista(project.nova?.blocos).length || lista(project.requirements).length || items.length);

  return {
    projectId: project.id,
    construir,
    esperam,
    comecado,
    // What runs for real people, as far as the platform was told or saw by itself.
    noAr: noArDe(project),
    produtos: lista(project.nova?.subs).filter((s) => !s.arquivado).map((s) => ({ id: s.id, nome: s.nome })),
    // Whole phases that came with the project: they are not work anybody asked for.
    deModelo: vivas.filter(eDeModelo).length,
    porFazer: vivas.length,
    aCorrer: items.filter((item) => item.status === 'in_progress' && item.forClaude).length,
    porRever: project.nova?.pacote?.estado === 'pronto' ? 'A IA escreveu o projecto e espera que o leia' : project.nova?.pecas ? 'As peças esperam pelo seu sim' : '',
    name: textOr(project.name),
    clientName: textOr(project.clientName),
    status: textOr(project.status, 'active'),
    stage: currentStage(project),
    // Empty when the project cannot execute at all — the resume says so rather than
    // showing a project that looks idle when it is actually unable to start.
    hasRepository: Boolean(gitRepositories.normalizeProjectRepository(project.repository)),
    running: execucao?.status === 'running' ? 1 : 0,
    awaitingReview,
    failed,
    attention: attention.slice(0, ATTENTION_LIMIT),
    tasks: items.length,
    execucao: execucao ? {
      id: execucao.id,
      goal: textOr(execucao.goal),
      kind: textOr(execucao.kind),
      status: execucao.status,
      startedAt: textOr(execucao.startedAt),
      currentPersonaId: textOr(execucao.currentPersonaId),
      currentPersonaLabel: personaLabel(execucao.currentPersonaId),
      question: question ? {
        text: textOr(question.text),
        personaId: textOr(question.personaId),
        personaLabel: personaLabel(question.personaId),
        // What the answer is about, so the screen can say "aprovar mockup" rather than
        // quoting the question back.
        kind: textOr(question.kind),
        artifact: textOr(question.artifact),
        workItemId: textOr(question.workItemId),
        raisedAt: textOr(question.raisedAt),
      } : null,
      haltReason: textOr(stopped?.haltReason),
      // What it has spent against its cap — enough for a bar; the full clock is on the home.
      budget: {
        spentUsd: Number(execucao.budget?.spentUsd) || 0,
        maxCostUsd: Number(execucao.budget?.maxCostUsd) || 0,
        currency: textOr(execucao.budget?.currency, 'USD'),
      },
    } : null,
    lastActivityAt: latest(
      project.updatedAt,
      execucao?.history?.[execucao.history.length - 1]?.at,
      ...items.map((item) => item.updatedAt),
    ),
  };
}

/**
 * The whole picture, newest movement first — a project that moved an hour ago matters
 * more than one untouched for a month.
 */
function buildResume(projects) {
  const entries = projects.map(summarizeProject);
  entries.sort((a, b) => {
    // Anything asking for a decision floats above anything that is merely busy.
    const weight = (entry) => (entry.awaitingReview ? 3 : 0) + (entry.failed ? 2 : 0) + (entry.running ? 1 : 0);
    const byWeight = weight(b) - weight(a);
    if (byWeight) return byWeight;
    return String(b.lastActivityAt).localeCompare(String(a.lastActivityAt));
  });

  return {
    projects: entries,
    totals: {
      projects: entries.length,
      running: entries.reduce((sum, entry) => sum + entry.running, 0),
      awaitingReview: entries.reduce((sum, entry) => sum + entry.awaitingReview, 0),
      failed: entries.reduce((sum, entry) => sum + entry.failed, 0),
      withoutRepository: entries.filter((entry) => !entry.hasRepository).length,
    },
    observedAt: new Date().toISOString(),
  };
}

module.exports = { buildResume, summarizeProject };
