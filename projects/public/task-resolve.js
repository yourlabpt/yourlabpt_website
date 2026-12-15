/**
 * The task editor's two hands. «Pôr na fila do Claude Code» queues the task, with the details
 * the person wrote, for Claude Code to take as one pile (fila_claude). «Documentar com IA»: one small DeepInfra call proposes the
 * artefacts (text, diagrams, documentation) the task needs — it reads the linked code and
 * never writes it — shown as diffs; nothing is written before «Escrever». «Enviar ao Claude
 * Code» hands the task to Claude through the platform's MCP: the only way code changes
 * (lib/mcp-routes.js; docs/action-map.md, «The MCP»).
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
  const ORIGIN_WORD = { deepinfra: 'IA (DeepInfra)', mcp: 'Claude (MCP)', branch: 'um ramo enviado' };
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
      window.showToast?.(kind === 'revise' ? 'Escreva o que mudar: é o que a IA recebe.' : 'Diga porque rejeita: fica na tarefa.', 'error');
      host.querySelector('[data-change-note]')?.focus();
      return;
    }
    if (kind === 'revise') { ask(host, note); return; }
    const entry = reviews.get(taskId) || {};
    reviews.set(taskId, { ...entry, busy: true });
    paintReview(taskId);
    try {
      await window.apiRequest(`${base(taskId)}/change/${kind}`, { method: 'POST', body: kind === 'reject' ? { reason: note } : {} });
      window.showToast?.(kind === 'merge' ? 'Juntada ao ramo principal. Tarefa concluída.' : 'Alteração rejeitada. A tarefa voltou a estar pronta, com a razão.', 'ok');
      reviews.delete(taskId);
      const project = window.state?.selectedProject;
      if (project) { window.WorkItemsUI?.openTask?.(project, taskId); window.WorkItemsUI?.refreshTasks?.(project); }
    } catch (error) {
      reviews.set(taskId, { ...entry, busy: false });
      window.showToast?.(error.message, 'error');
      loadReview(taskId);
    }
  }

  /** The task's ways to get done, on one row. `split` adds «Dividir» (workspace-ui.js owns it). */
  function markup(item, { split = false } = {}) {
    // A task with a Change shows it first: that is what waits for a person.
    if (item.change && !reviews.has(item.id)) setTimeout(() => loadReview(item.id), 0);
    return `
      <section class="ado-editor-section ado-resolve" data-task-resolve="${esc(item.id)}" ${split ? `data-split-task="${esc(item.id)}"` : ''}>
        ${item.change ? `<div data-change-review>${reviewMarkup(item.id)}</div>` : ''}
        <div class="ado-action-bar ado-task-actions">
          ${item.forClaude
    ? '<button type="button" class="ado-action-ghost" data-resolve-unqueue>Tirar da fila do Claude Code</button>'
    : '<button type="button" class="ado-action-primary" data-resolve-claude title="O código muda só pelo Claude Code, com o MCP da plataforma. Escreva primeiro na descrição o que é preciso.">Pôr na fila do Claude Code</button>'}
          <button type="button" class="ado-action-ghost" data-resolve-ask title="Texto, diagramas e documentação — nunca código">Documentar com IA</button>
          ${split ? '<button type="button" class="ado-action-ghost" data-split-ask>Dividir em tarefas pequenas</button>' : ''}
        </div>
        <div data-resolve-result>${resultMarkup(item.id)}</div>
        ${split ? '<div data-split-result></div>' : ''}
      </section>`;
  }

  // The fitness functions (lib/fitness.js), in the words a reviewer reads.
  const CHECK_WORD = { format: 'formato', boundary: 'fronteiras', 'adr-needed': 'dependências', secrets: 'segredos', links: 'ligações', size: 'tamanho', fixed: 'aprovados', c4: 'diagrama (C4)' };
  function checksMarkup(checks) {
    if (!checks) return '';
    const failed = new Set(checks.results.map((entry) => entry.id));
    const passed = checks.ran.filter((id) => !failed.has(id)).map((id) => CHECK_WORD[id] || id);
    const row = (entry) => `<li class="is-${entry.level}"><strong>${entry.level === 'error' ? 'Erro' : 'Aviso'} · ${esc(CHECK_WORD[entry.id] || entry.id)}</strong>${entry.file ? ` <code>${esc(entry.file)}${entry.line ? `:${entry.line}` : ''}</code>` : ''} ${esc(entry.message)}${entry.source ? ` <small>(${esc(entry.source)})</small>` : ''}</li>`;
    return `
      <div class="ado-checks ${checks.errors ? 'has-errors' : ''}">
        <strong>Verificações${checks.errors ? ` — ${checks.errors} erro${checks.errors > 1 ? 's' : ''}: não se escreve assim` : checks.warnings ? ` — ${checks.warnings} aviso${checks.warnings > 1 ? 's' : ''} para rever` : ': tudo certo'}</strong>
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
    if (entry.claude !== undefined) {
      return entry.claude
        ? `<p class="ado-section-hint">Na fila (${entry.queued} tarefa${entry.queued === 1 ? '' : 's'}). Quando a fila estiver pronta, cole no Claude Code, no repositório do projecto (MCP yourlab ligado — Conta → Claude) — copiado: <code>${esc(entry.claude)}</code></p>`
        : '<p class="ado-section-hint">Fora da fila. A fila do Claude Code está vazia.</p>';
    }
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
      if (project) { window.WorkItemsUI?.openTask?.(project, taskId); window.WorkItemsUI?.refreshTasks?.(project); }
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
      if (project) { window.WorkItemsUI?.openTask?.(project, taskId); window.WorkItemsUI?.refreshTasks?.(project); }
    } catch (error) {
      window.showToast?.(error.message, 'error');
    }
  }

  async function sendToClaude(host, override = '') {
    const taskId = host.dataset.taskResolve;
    try {
      const response = await window.apiRequest(`${base(taskId)}/claude`, { method: 'POST', body: override ? { override } : {} });
      await navigator.clipboard?.writeText(response.prompt).catch(() => null);
      proposals.set(taskId, { claude: response.prompt, queued: response.queued });
      refresh(taskId);
    } catch (error) {
      if (error.payload?.needsOverride) { proposals.set(taskId, { gate: error.payload.missing || [] }); paint(host); return; }
      window.showToast?.(error.message, 'error');
    }
  }

  async function unqueue(host) {
    const taskId = host.dataset.taskResolve;
    try {
      const response = await window.apiRequest(`${base(taskId)}/claude`, { method: 'DELETE' });
      if (response.prompt) await navigator.clipboard?.writeText(response.prompt).catch(() => null);
      proposals.set(taskId, { claude: response.prompt, queued: response.queued });
      refresh(taskId);
    } catch (error) {
      window.showToast?.(error.message, 'error');
    }
  }

  // The task re-drawn (its button follows the queue); the result line survives in `proposals`.
  function refresh(taskId) {
    const project = window.state?.selectedProject;
    if (project) { window.WorkItemsUI?.openTask?.(project, taskId); window.WorkItemsUI?.refreshTasks?.(project); }
  }

  document.addEventListener('click', (event) => {
    const host = event.target?.closest?.('[data-task-resolve]');
    if (!host) return;
    if (event.target.closest('[data-resolve-ask]')) ask(host);
    else if (event.target.closest('[data-resolve-apply]')) apply(host);
    else if (event.target.closest('[data-resolve-claude]')) sendToClaude(host);
    else if (event.target.closest('[data-resolve-unqueue]')) unqueue(host);
    else if (event.target.closest('[data-resolve-discard]')) { proposals.delete(host.dataset.taskResolve); paint(host); }
    else if (event.target.closest('[data-gate-override]')) {
      const reason = host.querySelector('[data-gate-reason]')?.value.trim();
      if (!reason) { window.showToast?.('Diga porque constrói já: fica como decisão na tarefa.', 'error'); return; }
      sendToClaude(host, reason);
    }
    else if (event.target.closest('[data-change-merge]')) changeAction(host, 'merge');
    else if (event.target.closest('[data-change-revise]')) changeAction(host, 'revise');
    else if (event.target.closest('[data-change-reject]')) changeAction(host, 'reject');
  });

  window.TaskResolve = { markup };
}());
