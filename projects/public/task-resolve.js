/**
 * The task editor's two hands. «Começar» opens a Claude session for the task
 * (lib/claude-sessions.js): the only way code changes. «Documentar com IA»: one small DeepInfra
 * call proposes the artefacts (text, diagrams, documentation) the task needs — it reads the
 * linked code and never writes it — shown as diffs; nothing is written before «Escrever».
 */
(function taskResolve() {
  // Proposals per task id, so re-drawing the editor does not lose them.
  const proposals = new Map();
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const projectId = () => window.state?.selectedProject?.id || '';
  const base = (taskId) => `/${encodeURIComponent(projectId())}/work-items/${encodeURIComponent(taskId)}`;

  /* ------------------------------------------------------------ the Change: review, merge, ask again, reject */

  // The review per task: what GET …/change answered, and whether a click is running.
  const reviews = new Map();
  const ORIGIN_WORD = { deepinfra: 'IA (DeepInfra)', mcp: 'Claude (MCP)', branch: 'Claude' };
  const CI_WORD = { none: 'Sem CI neste repositório', pending: 'CI a correr', success: 'CI verde', failure: 'CI falhou' };

  async function loadReview(taskId) {
    const entry = reviews.get(taskId) || {};
    reviews.set(taskId, { ...entry, loading: true, error: '' });
    paintReview(taskId);
    try {
      reviews.set(taskId, { data: await window.apiRequest(`${base(taskId)}/change`) });
    } catch (error) {
      reviews.set(taskId, { error: error.message });
    }
    paintReview(taskId);
  }

  function paintReview(taskId) {
    const host = document.querySelector(`[data-task-resolve="${CSS.escape(taskId)}"] [data-change-review]`);
    if (host) host.innerHTML = reviewMarkup(taskId);
    const run = document.querySelector(`[data-task-resolve="${CSS.escape(taskId)}"] [data-run]`);
    if (run && drawn.has(taskId)) run.innerHTML = runMarkup(drawn.get(taskId).item);
  }

  function reviewMarkup(taskId) {
    const entry = reviews.get(taskId);
    if (!entry || (entry.loading && !entry.data)) return '<p class="ado-section-hint">A ler a alteração…</p>';
    if (entry.error) return `<div class="av-archify-error"><strong>Não foi possível ler a alteração.</strong> ${esc(entry.error)}</div>`;
    const { change, files, checks, ci, gate } = entry.data;
    if (change.status === 'merged') return `<p class="ado-section-hint">Alteração juntada a ${esc(change.base)} (${change.round} ronda${change.round > 1 ? 's' : ''}).</p>`;
    if (change.status === 'rejected') return `<p class="ado-section-hint">Alteração rejeitada: ${esc(change.reason)}</p>`;
    const ordered = [...files].sort((a, b) => Number(b.artefact) - Number(a.artefact) || a.path.localeCompare(b.path));
    return `
      <div class="ado-change">
        <div class="ado-change-head">
          <strong>Alteração · ronda ${change.round}</strong>
          <span class="ado-section-hint">${esc(ORIGIN_WORD[change.origin] || change.origin)} · ramo <code>${esc(change.branch)}</code>${change.pr?.url ? ` · <a href="${esc(change.pr.url)}" target="_blank" rel="noopener">PR #${change.pr.number}</a>` : ''} · ${ci.url ? `<a href="${esc(ci.url)}" target="_blank" rel="noopener">${esc(CI_WORD[ci.state])}</a>` : esc(CI_WORD[ci.state] || ci.state)}</span>
        </div>
        <div class="ado-gate ${gate.canMerge ? 'is-ready' : ''}">
          ${gate.canMerge ? '<strong>Pronta a juntar.</strong> Leia o que mudou; juntar leva-a para o ramo principal.' : `<strong>Ainda não se junta:</strong><ul>${gate.reasons.map((reason) => `<li>${esc(reason)}</li>`).join('')}</ul>`}
        </div>
        ${checksMarkup(checks)}
        ${ordered.map((file) => `
          <details class="ado-advanced-details">
            <summary><code>${esc(file.path)}</code> · ${esc(file.status)}${file.artefact ? ' · artefacto' : ''}</summary>
            <pre>${esc(file.diff || '(sem diferenças de texto)')}</pre>
          </details>`).join('')}
        <div class="ado-change-actions">
          <button type="button" class="ado-action-primary" data-change-merge ${gate.canMerge && !entry.busy ? '' : 'disabled'}>Aprovar e juntar</button>
          <input class="ios-input" data-change-note placeholder="O que mudar (para outra ronda) ou porque rejeita" autocomplete="off" />
          <button type="button" class="ado-action-ghost" data-change-revise ${entry.busy ? 'disabled' : ''}>Pedir alteração</button>
          <button type="button" class="ado-action-ghost" data-change-reject ${entry.busy ? 'disabled' : ''}>Rejeitar</button>
        </div>
      </div>`;
  }

  async function changeAction(host, kind) {
    const taskId = host.dataset.taskResolve;
    const note = host.querySelector('[data-change-note]')?.value.trim() || '';
    if ((kind === 'revise' || kind === 'reject') && !note) {
      window.showToast?.(kind === 'revise' ? 'Escreva o que mudar: é o que o Claude recebe.' : 'Diga porque rejeita: fica na tarefa.', 'error');
      host.querySelector('[data-change-note]')?.focus();
      return;
    }
    const entry = reviews.get(taskId) || {};
    if (kind === 'revise') {
      // Whoever did the work gets the note: the small model its documents, Claude its code.
      if (entry.data?.change.origin === 'deepinfra') { ask(host, note); return; }
      await backToClaude(taskId, 'change/revise', { note });
      return;
    }
    reviews.set(taskId, { ...entry, busy: true });
    paintReview(taskId);
    try {
      await window.apiRequest(`${base(taskId)}/change/${kind}`, { method: 'POST', body: kind === 'reject' ? { reason: note } : {} });
      window.showToast?.(kind === 'merge' ? 'Juntada ao ramo principal. Tarefa concluída.' : 'Alteração rejeitada. A tarefa voltou a estar pronta, com a razão.', 'ok');
      reviews.delete(taskId);
      const project = window.state?.selectedProject;
      if (project) { window.WorkItemsUI?.refreshTasks?.(project, { openTaskId: taskId }); }
    } catch (error) {
      reviews.set(taskId, { ...entry, busy: false });
      window.showToast?.(error.message, 'error');
      loadReview(taskId);
    }
  }

  /* ------------------------------------------------------------ Claude sessions: start, follow, what came out */

  // Whether this project opens sessions by itself (Definições → Repositório). Asked once.
  const links = new Map();
  function linkState() {
    if (window.isSuperAdmin?.() !== true) return 'partner';
    const id = projectId();
    if (!links.has(id)) {
      links.set(id, null);
      window.apiRequest(`/${encodeURIComponent(id)}/claude-sessions`).then((link) => { links.set(id, link.ready ? 'ready' : 'off'); repaintAll(); }).catch(() => null);
    }
    return links.get(id) || 'asking';
  }

  // The last task drawn and how, to draw its section again without touching the form around it.
  const drawn = new Map();
  function repaint(item) {
    const host = document.querySelector(`[data-task-resolve="${CSS.escape(item.id)}"]`);
    if (!host || host.contains(document.activeElement) && document.activeElement.matches('input')) return;
    host.outerHTML = markup(item, drawn.get(item.id)?.opts);
  }
  // A copy: drawing puts the task back in the map, and the live one would never end.
  function repaintAll() { for (const { item } of [...drawn.values()]) repaint(item); }

  /** While Claude has the task, ask how it goes; the person's own edits stay where they are. */
  let following = 0;
  function follow(item) {
    clearTimeout(following);
    if (!window.TaskState.activeRun(item)) return;
    following = setTimeout(async () => {
      if (!document.querySelector(`[data-task-resolve="${CSS.escape(item.id)}"]`)) return;
      const fresh = await window.apiRequest(`/projects/${encodeURIComponent(projectId())}/work-items/${encodeURIComponent(item.id)}`).then((answer) => answer.workItem).catch(() => null);
      const moved = fresh && (fresh.status !== item.status || fresh.updatedAt !== item.updatedAt);
      // An answer half written is left alone: look again later.
      const writing = document.activeElement?.matches('[data-task-resolve] input');
      if (!moved || writing) { follow(item); return; }
      // Nothing being typed: the whole task again, so a later «Guardar» does not write back an old state.
      const form = document.querySelector('[data-ado-detail-form]');
      const typed = form && [...form.elements].some((field) => field.type !== 'button' && 'defaultValue' in field && field.type !== 'radio' && field.type !== 'checkbox' && field.value !== field.defaultValue);
      const project = window.state?.selectedProject;
      if (typed) repaint(fresh);
      if (project) window.WorkItemsUI?.refreshTasks?.(project, typed ? {} : { openTaskId: item.id });
    }, document.hidden ? 60000 : 15000);
  }

  const RUN_WORD = { start: 'começo', revise: 'alteração pedida', answer: 'resposta dada' };
  /** How a server run was set (Claude page → «Como corre cada sessão»): « · opus, esforço high, 80 voltas, 30 min». */
  const runSettingsText = (run) => (run.settings
    ? ` · ${esc([run.settings.model || 'modelo predefinido', run.settings.effort ? `esforço ${run.settings.effort}` : '', run.settings.turns ? `${run.settings.turns} voltas` : '', run.settings.minutes ? `${run.settings.minutes} min` : ''].filter(Boolean).join(', '))}`
    : '');
  const STEP_GLYPH = { done: '✓', run: '●', wait: '!', fail: '×', todo: '' };
  const STEP_WORD = { done: 'feito', run: 'a decorrer', wait: 'à espera', fail: 'falhou', todo: 'por fazer' };

  /** What Claude said it did on the last run, newest first: the same in the cloud and on the server. */
  function progressMarkup(item) {
    const progress = ((item.runs || []).slice(-1)[0]?.progress || []).slice().reverse();
    if (!progress.length) return '';
    const time = (at) => new Date(at).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
    const line = (entry) => `<li><time>${esc(time(entry.at))}</time> <strong>${esc(entry.step)}</strong>${entry.note ? ` — ${esc(entry.note)}` : ''}</li>`;
    return `<div class="ado-progress"><h3 class="ado-section-title">O que o Claude está a fazer</h3>
      <ul class="commit-list">${progress.slice(0, 5).map(line).join('')}</ul>
      ${progress.length > 5 ? `<details><summary>Antes · ${progress.length - 5}</summary><ul class="commit-list">${progress.slice(5).map(line).join('')}</ul></details>` : ''}</div>`;
  }

  /** The run as steps, what it produced, and its sessions (public/task-state.js says each state). */
  function runMarkup(item) {
    const steps = window.TaskState.stepsOf(item, reviews.get(item.id)?.data || null);
    if (!steps.length) return '';
    const made = window.TaskState.producedBy(item);
    const merged = item.change?.status === 'merged';
    const file = (path, kind) => (merged ? `<button type="button" class="ado-made-link" data-made="${kind}" data-path="${esc(path)}">${esc(path)}</button>` : `<code>${esc(path)}</code>`);
    const rows = [
      ['Código', made.code.map((path) => file(path, 'code'))],
      ['Artefactos', made.docs.map((path) => file(path, 'doc'))],
      ['Decisões', made.decisions.map((entry) => `${esc(entry.proposal)}${entry.adr ? ` · ADR ${esc(entry.adr)}` : ''} <small>${esc({ proposed: 'espera por si', accepted: 'aceite', rejected: 'rejeitada' }[entry.status] || entry.status)}</small>`)],
      // What the diff cannot show, as Claude said it in concluir_tarefa.
      ['Testes', (item.change?.record?.tests || []).map((line) => esc(line))],
      ['Sem artefactos', [item.change?.record?.noArtefacts].filter(Boolean).map((line) => esc(line))],
      ['Sessão', made.session.map((path) => file(path, 'doc'))],
    ].filter(([, list]) => list.length);
    return `
      <ol class="ado-steps" aria-label="Passos desta tarefa">${steps.map((step) => `
        <li class="is-${step.state}"><b aria-hidden="true">${STEP_GLYPH[step.state]}</b><span><strong>${esc(step.label)}</strong><small>${esc(step.note || STEP_WORD[step.state])}</small></span></li>`).join('')}</ol>
      ${progressMarkup(item)}
      ${rows.length ? `<div class="ado-made"><h3 class="ado-section-title">Produzido nesta tarefa</h3><dl>${rows.map(([label, list]) => `<dt>${label}</dt><dd>${list.slice(0, 12).map((entry) => `<div>${entry}</div>`).join('')}${list.length > 12 ? `<div><small>e mais ${list.length - 12}</small></div>` : ''}</dd>`).join('')}</dl></div>` : ''}
      ${(item.runs || []).length ? `<details class="ado-advanced-details"><summary>Sessões do Claude · ${item.runs.length}</summary>${[...item.runs].reverse().map((run) => `<p class="ado-section-hint">${esc(new Date(run.at).toLocaleString('pt-PT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))} · ${esc(RUN_WORD[run.reason])} · ${run.error ? esc(run.error) : run.mode === 'local' ? `no servidor${runSettingsText(run)}${run.costUsd ? ` · $${esc(run.costUsd.toFixed(2))}` : ''}` : run.url ? `<a href="${esc(run.url)}" target="_blank" rel="noopener">abrir em claude.ai</a>` : 'aberta'}${(run.skillsUsed || []).length ? ` · skills: ${esc(run.skillsUsed.join(', '))}` : ''}${(run.skillsMissing || []).length ? ` · <strong>sem ${esc(run.skillsMissing.join(', '))}</strong>` : ''}</p>`).join('')}</details>` : ''}`;
  }

  /** «Começar»: a session of its own for this task. */
  async function start(host, override = '') {
    const taskId = host.dataset.taskResolve;
    const button = host.querySelector('[data-resolve-start]');
    const again = button?.dataset.again === '1';
    if (button) { button.disabled = true; button.textContent = 'A abrir a sessão…'; }
    try {
      await window.apiRequest(`${base(taskId)}/claude/run`, { method: 'POST', body: { ...(override ? { override } : {}), ...(again ? { again: true } : {}) } });
      proposals.delete(taskId);
      window.showToast?.('Sessão aberta. Pode fechar a página: o trabalho continua.', 'ok');
    } catch (error) {
      if (error.payload?.needsOverride) { proposals.set(taskId, { gate: error.payload.missing || [], start: true }); paint(host); if (button) { button.disabled = false; button.textContent = 'Começar'; } return; }
      window.showToast?.(error.message, 'error');
    }
    refresh(taskId);
  }

  /** Sends the task back to Claude's queue with words of the person's: a change, an answer. */
  async function backToClaude(taskId, route, body) {
    try {
      const response = await window.apiRequest(`${base(taskId)}/${route}`, { method: 'POST', body });
      reviews.delete(taskId);
      proposals.delete(taskId);
      if (response.run?.error) window.showToast?.(response.run.error, 'error');
      else window.showToast?.(response.run ? 'O Claude continua numa sessão nova.' : 'Guardado. Fica à espera que se abra a sessão.', 'ok');
      refresh(taskId);
    } catch (error) {
      window.showToast?.(error.message, 'error');
    }
  }

  /** The state in one line, and who acts (public/task-state.js); then Claude's question, if any. */
  function stateMarkup(item) {
    const state = { ...window.TaskState.stateOf(item) };
    if (item.forClaude && state.tone === 'ready') {
      const link = linkState();
      if (link === 'partner') Object.assign(state, { who: 'Um administrador', next: 'Vai abrir a sessão do Claude.' });
      else if (link === 'off') state.next = 'Falta ligar este projecto ao Claude. Faz-se uma vez.';
    }
    const asked = window.TaskState.openQuestion(item);
    const answered = (item.questions || []).filter((entry) => entry.answer);
    return `
      <div class="ado-state is-${state.tone}">
        <strong>${esc(state.label)}</strong>
        ${state.who ? `<span>${esc(state.who)}</span>` : ''}
        ${state.next ? `<p>${esc(state.next)}</p>` : ''}
      </div>
      ${item.change?.status === 'open' && item.change.request ? `<p class="ado-section-hint">Pediu: «${esc(item.change.request)}»</p>` : ''}
      ${asked?.question ? `
        <div class="ado-question">
          <p>${esc(asked.question)}</p>
          <div class="ado-change-actions">
            <input class="ios-input" data-answer-text placeholder="A sua resposta" aria-label="A sua resposta" autocomplete="off" />
            <button type="button" class="ado-action-primary" data-answer-send>Responder</button>
          </div>
        </div>` : ''}
      ${answered.length ? `<details class="ado-advanced-details"><summary>Perguntas respondidas · ${answered.length}</summary>${answered.map((entry) => `<p class="ado-section-hint"><strong>${esc(entry.question)}</strong><br>${esc(entry.answer)}</p>`).join('')}</details>` : ''}`;
  }

  /** What can be asked of Claude now: start, connect first, or (a partner) ask the admin to. */
  function claudeButtons(item, link, active, stuck) {
    // A question or a Change waits for the person: its own buttons are above.
    if (window.TaskState.openQuestion(item) || (item.status === 'waiting_review' && item.change?.status === 'open')) return '';
    const again = active && (stuck || item.status === 'in_progress');
    const main = active && !again ? ''
      : link === 'ready' ? `<button type="button" class="${again && !stuck ? 'ado-action-ghost' : 'ado-action-primary'}" data-resolve-start ${again ? 'data-again="1"' : ''} title="Abre uma sessão do Claude só para esta tarefa">${again ? 'Começar de novo' : 'Começar'}</button>`
        : link === 'off' ? '<button type="button" class="ado-action-primary" data-claude-page title="Uma vez por projecto">Ligar ao Claude</button>'
          : link === 'partner' && !item.forClaude ? '<button type="button" class="ado-action-primary" data-resolve-claude title="Um administrador abre a sessão">Pedir ao Claude</button>' : '';
    const failed = link === 'ready' && (stuck || (item.runs || []).slice(-1)[0]?.error);
    return `${main}
          ${failed ? '<button type="button" class="ado-action-ghost" data-claude-page>Verificar a ligação</button>' : ''}
          ${item.forClaude ? `<button type="button" class="ado-action-ghost" data-resolve-unqueue>${active ? 'Deixar de esperar' : 'Tirar da fila'}</button>` : ''}`;
  }

  /** The task's ways to get done, on one row. `split` adds «Dividir» (workspace-ui.js owns it). */
  function markup(item, { split = false, closed = false } = {}) {
    drawn.clear();
    drawn.set(item.id, { item, opts: { split, closed } });
    follow(item);
    const link = closed ? '' : linkState();
    const startable = link === 'ready';
    const active = window.TaskState.activeRun(item);
    const stuck = active && window.TaskState.stateOf(item).tone === 'failed';
    // A task with a Change shows it first: that is what waits for a person.
    // Read again when the task moved on since: a new round, a merge, a request.
    if (item.change && (!reviews.has(item.id) || reviews.get(item.id).data?.change.updatedAt !== item.change.updatedAt) && !reviews.get(item.id)?.loading) setTimeout(() => loadReview(item.id), 0);
    return `
      <section class="ado-editor-section ado-resolve" data-task-resolve="${esc(item.id)}" ${split ? `data-split-task="${esc(item.id)}"` : ''}>
        ${stateMarkup(item)}
        <div data-run>${runMarkup(item)}</div>
        ${item.change ? `<div data-change-review>${reviewMarkup(item.id)}</div>` : ''}
        ${closed ? '' : `<div class="ado-action-bar ado-task-actions">
          ${claudeButtons(item, link, active, stuck)}
          <button type="button" class="ado-action-ghost" data-resolve-ask title="Texto, diagramas e documentação — nunca código">Documentar com IA</button>
          ${split ? '<button type="button" class="ado-action-ghost" data-split-ask>Dividir em tarefas pequenas</button>' : ''}
        </div>`}
        <div data-resolve-result>${resultMarkup(item.id)}</div>
        ${split ? '<div data-split-result></div>' : ''}
      </section>`;
  }

  // The fitness functions (lib/fitness.js), in the words a reviewer reads.
  const CHECK_WORD = { format: 'formato', boundary: 'fronteiras', 'adr-needed': 'dependências', secrets: 'segredos', links: 'ligações', size: 'tamanho', fixed: 'aprovados', c4: 'diagrama (C4)', trace: 'regra-mestra' };
  function checksMarkup(checks) {
    if (!checks) return '';
    const failed = new Set(checks.results.map((entry) => entry.id));
    const passed = checks.ran.filter((id) => !failed.has(id)).map((id) => CHECK_WORD[id] || id);
    const row = (entry) => `<li class="is-${entry.level}"><strong>${entry.level === 'error' ? 'Erro' : 'Aviso'} · ${esc(CHECK_WORD[entry.id] || entry.id)}</strong>${entry.file ? ` <code>${esc(entry.file)}${entry.line ? `:${entry.line}` : ''}</code>` : ''} ${esc(entry.message)}${entry.source ? ` <small>(${esc(entry.source)})</small>` : ''}</li>`;
    return `
      <div class="ado-checks ${checks.errors ? 'has-errors' : ''}">
        <strong>Verificações${checks.errors ? ` — ${checks.errors} erro${checks.errors > 1 ? 's' : ''}: não passa assim` : checks.warnings ? ` — ${checks.warnings} aviso${checks.warnings > 1 ? 's' : ''} para rever` : ': tudo certo'}</strong>
        ${checks.results.length ? `<ul>${checks.results.map(row).join('')}</ul>` : ''}
        ${passed.length ? `<p class="ado-section-hint">Passaram: ${esc(passed.join(' · '))}</p>` : ''}
      </div>`;
  }

  function resultMarkup(taskId) {
    const entry = proposals.get(taskId);
    if (!entry) return '';
    if (entry.running) return '<p class="ado-section-hint">A IA está a ler a tarefa e os ficheiros…</p>';
    // The readiness gate: say what is missing, and let a person build anyway with a reason.
    if (entry.gate) {
      return `
        <div class="ado-gate">
          <strong>O projecto ainda não está pronto para construir código.</strong> Falta decidir:
          <ul>${entry.gate.map((item) => `<li>${esc(item.label)} — ${esc(item.how)}</li>`).join('')}</ul>
          <div class="ado-change-actions">
            <input class="ios-input" data-gate-reason placeholder="Porque construir já? (fica registado na tarefa)" autocomplete="off" />
            <button type="button" class="ado-action-ghost" data-gate-override>Construir mesmo assim</button>
          </div>
        </div>`;
    }
    if (entry.failed) return `<div class="av-archify-error"><strong>A IA não conseguiu.</strong> ${esc(entry.failed)} <span>Ficou registado na tarefa; pode tentar de novo.</span></div>`;
    const result = entry.result;
    if (!result) return '';
    if (!result.files.length) return `<p class="ado-section-hint">${esc(result.summary || 'A IA não propôs alterações.')}</p>`;
    return `
      ${result.summary ? `<p class="ado-section-hint">${esc(result.summary)}</p>` : ''}
      ${window.ArtefactViews?.decisionsBlock?.(result.decisions) || ''}
      ${result.refused ? `<div class="av-archify-error"><strong>O diagrama ainda tem problemas:</strong><pre>${esc(result.refused)}</pre></div>` : ''}
      ${checksMarkup(result.checks)}
      ${result.files.map((file) => `
        <details class="ado-advanced-details" open>
          <summary><code>${esc(file.path)}</code>${file.exists ? '' : ' · novo'}</summary>
          <pre>${esc(file.diff || file.content)}</pre>
        </details>`).join('')}
      <div class="ado-action-bar">
        <button type="button" class="ado-action-primary" data-resolve-apply ${result.checks?.errors ? 'disabled title="Há verificações com erro: peça outra proposta"' : ''}>Escrever ${result.files.length === 1 ? 'o ficheiro' : `os ${result.files.length} ficheiros`} no ramo da tarefa</button>
        <button type="button" class="ado-action-ghost" data-resolve-discard>Descartar</button>
      </div>`;
  }

  function paint(host) {
    const out = host.querySelector('[data-resolve-result]');
    if (out) out.innerHTML = resultMarkup(host.dataset.taskResolve);
    const ask = host.querySelector('[data-resolve-ask]');
    const entry = proposals.get(host.dataset.taskResolve);
    if (ask) {
      ask.disabled = Boolean(entry?.running);
      ask.textContent = entry?.result ? 'Pedir outra proposta' : entry?.failed ? 'Tentar de novo' : 'Documentar com IA';
    }
  }

  async function ask(host, feedback = '') {
    const taskId = host.dataset.taskResolve;
    proposals.set(taskId, { running: true });
    paint(host);
    try {
      const result = await window.apiRequest(`${base(taskId)}/resolve`, { method: 'POST', body: feedback ? { feedback } : {} });
      proposals.set(taskId, { result });
    } catch (error) {
      // The failure is on the task now (Falhou, and why): show the task as it stands.
      proposals.set(taskId, { failed: error.message });
      window.showToast?.(error.message, 'error');
      const project = window.state?.selectedProject;
      if (project) { window.WorkItemsUI?.refreshTasks?.(project, { openTaskId: taskId }); }
      return;
    }
    paint(host);
  }

  async function apply(host) {
    const taskId = host.dataset.taskResolve;
    const files = proposals.get(taskId)?.result?.files || [];
    if (!files.length) return;
    try {
      const response = await window.apiRequest(`${base(taskId)}/resolve/apply`, {
        method: 'POST',
        body: { files: files.map((file) => ({ path: file.path, content: file.content })), decisions: proposals.get(taskId)?.result?.decisions || [] },
      });
      proposals.delete(taskId);
      reviews.delete(taskId);
      window.showToast?.(`Escrito no ramo ${response.change?.branch || 'da tarefa'} (ronda ${response.change?.round || 1}): reveja a alteração e junte-a.${response.adrs?.length ? ` ${response.adrs.length === 1 ? 'Um ADR proposto' : `${response.adrs.length} ADRs propostos`} em Decisões.` : ''}`, 'ok');
      const project = window.state?.selectedProject;
      if (project) { window.WorkItemsUI?.refreshTasks?.(project, { openTaskId: taskId }); }
    } catch (error) {
      window.showToast?.(error.message, 'error');
    }
  }

  async function sendToClaude(host, override = '') {
    const taskId = host.dataset.taskResolve;
    try {
      await window.apiRequest(`${base(taskId)}/claude`, { method: 'POST', body: override ? { override } : {} });
      proposals.delete(taskId);
      window.showToast?.('Pedido feito. Um administrador abre a sessão.', 'ok');
      refresh(taskId);
    } catch (error) {
      if (error.payload?.needsOverride) { proposals.set(taskId, { gate: error.payload.missing || [] }); paint(host); return; }
      window.showToast?.(error.message, 'error');
    }
  }

  async function unqueue(host) {
    const taskId = host.dataset.taskResolve;
    try {
      await window.apiRequest(`${base(taskId)}/claude`, { method: 'DELETE' });
      refresh(taskId);
    } catch (error) {
      window.showToast?.(error.message, 'error');
    }
  }

  // The task re-drawn (its button follows the queue); the result line survives in `proposals`.
  function refresh(taskId) {
    const project = window.state?.selectedProject;
    if (project) { window.WorkItemsUI?.refreshTasks?.(project, { openTaskId: taskId }); }
  }

  document.addEventListener('click', (event) => {
    const host = event.target?.closest?.('[data-task-resolve]');
    if (!host) return;
    if (event.target.closest('[data-resolve-ask]')) ask(host);
    else if (event.target.closest('[data-resolve-apply]')) apply(host);
    else if (event.target.closest('[data-resolve-claude]')) sendToClaude(host);
    else if (event.target.closest('[data-resolve-start]')) start(host);
    else if (event.target.closest('[data-claude-page]')) window.AgentsAdminUI?.open(projectId());
    else if (event.target.closest('[data-made]')) {
      const { made, path } = event.target.closest('[data-made]').dataset;
      if (made === 'code') window.BlockExplorer?.openCode({ projectId: projectId(), path });
      else { window.switchToTab?.('plano'); window.WorkspaceUI?.openArtefact(path); }
    }
    else if (event.target.closest('[data-resolve-unqueue]')) unqueue(host);
    else if (event.target.closest('[data-resolve-discard]')) { proposals.delete(host.dataset.taskResolve); paint(host); }
    else if (event.target.closest('[data-gate-override]')) {
      const reason = host.querySelector('[data-gate-reason]')?.value.trim();
      if (!reason) { window.showToast?.('Diga porque constrói já: fica como decisão na tarefa.', 'error'); return; }
      if (proposals.get(host.dataset.taskResolve)?.start) { proposals.delete(host.dataset.taskResolve); start(host, reason); } else sendToClaude(host, reason);
    }
    else if (event.target.closest('[data-answer-send]')) {
      const answer = host.querySelector('[data-answer-text]').value.trim();
      if (!answer) { window.showToast?.('Escreva a resposta.', 'error'); return; }
      backToClaude(host.dataset.taskResolve, 'answer', { answer });
    }
    else if (event.target.closest('[data-change-merge]')) changeAction(host, 'merge');
    else if (event.target.closest('[data-change-revise]')) changeAction(host, 'revise');
    else if (event.target.closest('[data-change-reject]')) changeAction(host, 'reject');
  });

  // These fields live inside the task's form: Enter answers here, it does not save the task.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || !event.target?.closest?.('[data-task-resolve] .ado-change-actions')) return;
    event.preventDefault();
    if (event.target.matches('[data-answer-text]')) event.target.closest('[data-task-resolve]').querySelector('[data-answer-send]').click();
  });

  window.TaskResolve = { markup, reload: loadReview, forgetLink: (id) => links.delete(id) };
}());
