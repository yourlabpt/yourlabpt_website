/**
 * One state per task, in words, with who has to act. The same in the list, the open task and
 * Hoje (lib/work-items.js executionStatusChip). Pure: a task in, { label, who, next, tone } out.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.TaskState = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const YOU = 'Você';
  const CLAUDE = 'O Claude';

  /** The question Claude is waiting on, or null. */
  const openQuestion = (item) => (item?.questions || []).find((entry) => entry.question && !entry.answer) || (item?.askedByClaude ? { question: '' } : null);

  // A session that never said it started is not being waited on for ever.
  const START_WITHIN_MS = 15 * 60 * 1000;
  // A session that started and then says nothing for this long has most likely stopped.
  const QUIET_AFTER_MS = 45 * 60 * 1000;
  /** The last thing Claude said it was doing on the run, or null. */
  const lastProgress = (run) => (run?.progress || [])[(run?.progress || []).length - 1] || null;
  /** The session the platform opened and that has not delivered yet, or null. */
  function activeRun(item) {
    const run = (item?.runs || [])[(item?.runs || []).length - 1];
    return run && !run.error && !run.endedAt && item.forClaude && ['planned', 'ready', 'in_progress'].includes(item.status) ? run : null;
  }

  function stateOf(item, now = Date.now()) {
    const run = activeRun(item);
    const failedRun = !run && (item?.runs || []).slice(-1).find((entry) => entry.error);
    const rework = item?.change?.status === 'open' && Boolean(item.change.request);
    switch (item?.status) {
      case 'completed': return { label: 'Feita', who: '', next: '', tone: 'done' };
      case 'cancelled': return { label: 'Cancelada', who: '', next: '', tone: 'done' };
      case 'failed': return { label: 'Falhou', who: YOU, next: 'Veja a razão e tente de novo.', tone: 'failed' };
      case 'blocked': return { label: 'Bloqueada', who: YOU, next: 'Veja o que a prende.', tone: 'failed' };
      case 'waiting_review': return { label: 'Para rever', who: YOU, next: 'Juntar, pedir alteração ou rejeitar.', tone: 'review' };
      case 'waiting_input': return openQuestion(item)
        ? { label: 'O Claude pergunta', who: YOU, next: 'Responda: a tarefa volta logo à fila.', tone: 'review' }
        : { label: 'Precisa de informação', who: YOU, next: 'Dê a informação que falta.', tone: 'paused' };
      case 'in_progress': {
        if (!item.forClaude) return { label: 'Em curso', who: YOU, next: '', tone: 'running' };
        const since = run && Date.parse(run.lastActivityAt || run.startedAt || run.at);
        if (since && now - since > QUIET_AFTER_MS) return { label: 'O Claude deixou de dar notícias', who: YOU, next: 'Abra a sessão: se parou, comece de novo.', tone: 'failed' };
        const doing = lastProgress(run);
        return { label: 'O Claude está a trabalhar', who: CLAUDE, next: doing ? `${doing.step}${doing.note ? ` — ${doing.note}` : ''}` : 'Nada a fazer: volta para rever ou com uma pergunta.', tone: 'running' };
      }
      default: break;
    }
    if (run && now - Date.parse(run.at) > START_WITHIN_MS) return { label: 'O Claude não começou', who: YOU, next: 'Abra a sessão e veja porquê; depois comece de novo.', tone: 'failed' };
    if (run) return { label: 'Enviada ao Claude', who: CLAUDE, next: 'A sessão está a abrir.', tone: 'running' };
    if (item?.forClaude && failedRun) return { label: 'A sessão não abriu', who: YOU, next: failedRun.error, tone: 'failed' };
    if (item?.forClaude) return { label: rework ? 'Na fila do Claude · alteração pedida' : 'Na fila do Claude', who: YOU, next: 'Falta abrir a sessão: carregue em «Começar».', tone: 'ready' };
    return item?.status === 'ready'
      ? { label: 'Pronta', who: YOU, next: 'Comece com o Claude, ou faça-a.', tone: 'ready' }
      : { label: 'Por começar', who: YOU, next: 'Diga o que é preciso e comece com o Claude.', tone: 'planned' };
  }

  /** Where a task stands on the board: you (a person has to act) · ai (being done) · todo · done. */
  function laneOf(item, now = Date.now()) {
    const { tone } = stateOf(item, now);
    if (tone === 'done') return 'done';
    if (['review', 'failed', 'paused'].includes(tone)) return 'you';
    return tone === 'running' && item.forClaude ? 'ai' : 'todo';
  }

  const SESSION = /^yourlab\/sessions\//;
  const isDoc = (file) => /^(yourlab|openspec)\//.test(file);

  /**
   * The task's run as steps, like a CI: [{ key, label, state, note }]. state: done · run · wait
   * (a person) · fail · todo. `review` is what GET …/change answers, when there is a Change.
   * Every state comes from the platform's own records; only the tests are Claude's word, and say so.
   */
  function stepsOf(item, review = null) {
    const runs = item?.runs || [];
    const change = item?.change || null;
    if (!runs.length && !change && !item?.forClaude) return [];
    const merged = change?.status === 'merged';
    const rejected = change?.status === 'rejected';
    const asked = openQuestion(item);
    const working = item.status === 'in_progress';
    const delivered = Boolean(change) && !change.request && !asked && !working && !(item.forClaude && change.status !== 'merged');
    const errors = (review?.checks?.results || []).filter((entry) => entry.level === 'error');
    const trace = errors.filter((entry) => entry.id === 'trace').length;
    const other = errors.length - trace;
    const known = delivered && review && !rejected;
    const step = (key, label, state, note = '') => ({ key, label, state, note });
    const checked = (bad, good) => (merged ? ['done', ''] : !known ? ['todo', ''] : bad ? ['fail', bad] : ['done', good]);
    const ci = review?.ci?.state || 'none';
    const last = runs[runs.length - 1];
    return [
      step('send', 'Enviar', last?.error && !delivered && !working ? 'fail' : activeRun(item) || working || change || asked ? 'done' : 'wait', last?.error && !delivered && !working ? last.error : activeRun(item) || working || change || asked ? '' : 'falta começar'),
      step('work', 'Claude trabalha', asked ? 'wait' : working ? 'run' : delivered || rejected ? 'done' : activeRun(item) ? 'run' : 'todo', asked ? 'espera a sua resposta' : working && lastProgress(last) ? lastProgress(last).step : activeRun(item) && !working ? 'a abrir a sessão' : change && !delivered ? `ronda ${change.round + 1}` : change ? `ronda ${change.round}` : ''),
      step('tests', 'Testes', delivered && review?.tests?.length ? (/^(não|nao)/i.test(review.tests[0]) ? 'wait' : 'done') : merged ? 'done' : 'todo', delivered && review?.tests?.length ? `o Claude diz: ${review.tests.join('; ')}` : ''),
      step('trace', 'Artefactos', ...checked(trace ? `falta${trace > 1 ? 'm' : ''} ${trace}` : '', 'regra-mestra cumprida')),
      step('checks', 'Verificações', ...checked(other ? `${other} erro${other > 1 ? 's' : ''}` : '', 'sem erros')),
      step('ci', 'CI do repositório', merged ? 'done' : !known ? 'todo' : { success: 'done', failure: 'fail', pending: 'run' }[ci] || 'todo', known && ci === 'none' ? 'este repositório não tem' : ''),
      step('review', 'Revisão', merged ? 'done' : rejected ? 'fail' : delivered ? 'wait' : 'todo', rejected ? 'rejeitada' : delivered && !merged ? 'você' : ''),
      step('merge', 'Juntar', merged ? 'done' : 'todo'),
    ];
  }

  /** What the task left: { code, docs, session, decisions }, from its branch's paths and its decisions. */
  function producedBy(item) {
    const paths = item?.change && item.change.status !== 'rejected' ? item.change.paths || [] : [];
    return {
      code: paths.filter((file) => !isDoc(file)),
      docs: paths.filter((file) => isDoc(file) && !SESSION.test(file)),
      session: paths.filter((file) => SESSION.test(file)),
      decisions: (item?.updates || []).filter((update) => update.decision?.changedBy === 'agent').map((update) => update.decision),
    };
  }

  return { stateOf, laneOf, stepsOf, producedBy, activeRun, openQuestion, lastProgress };
}));
