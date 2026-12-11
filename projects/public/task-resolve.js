/**
 * «Resolver com IA» in the task editor: one DeepInfra call proposes the files that do the
 * task, shown as diffs; «Escrever» writes them to the repository and closes the task.
 * Nothing is written before that click. «Enviar ao Claude» hands the same task to Claude
 * through the platform's MCP (lib/mcp-routes.js; docs/action-map.md, «The MCP»).
 */
(function taskResolve() {
  // Proposals per task id, so re-drawing the editor does not lose them.
  const proposals = new Map();
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const projectId = () => window.state?.selectedProject?.id || '';
  const base = (taskId) => `/${encodeURIComponent(projectId())}/work-items/${encodeURIComponent(taskId)}`;

  /** The task's ways to get done, on one row. `split` adds «Dividir» (workspace-ui.js owns it). */
  function markup(item, { split = false } = {}) {
    return `
      <section class="ado-editor-section ado-resolve" data-task-resolve="${esc(item.id)}" ${split ? `data-split-task="${esc(item.id)}"` : ''}>
        <div class="ado-action-bar ado-task-actions">
          <button type="button" class="ado-action-primary" data-resolve-ask>Resolver com IA</button>
          <button type="button" class="ado-action-ghost" data-resolve-claude>Enviar ao Claude</button>
          ${split ? '<button type="button" class="ado-action-ghost" data-split-ask>Dividir em tarefas pequenas</button>' : ''}
        </div>
        <div data-resolve-result>${resultMarkup(item.id)}</div>
        ${split ? '<div data-split-result></div>' : ''}
      </section>`;
  }

  function resultMarkup(taskId) {
    const entry = proposals.get(taskId);
    if (!entry) return '';
    if (entry.running) return '<p class="ado-section-hint">A IA está a ler a tarefa e os ficheiros…</p>';
    if (entry.failed) return `<div class="av-archify-error"><strong>A IA não conseguiu.</strong> ${esc(entry.failed)} <span>Ficou registado na tarefa; pode tentar de novo.</span></div>`;
    if (entry.claude) return `<p class="ado-section-hint">Copiado. Cole no Claude (com o MCP da YourLab ligado): <code>${esc(entry.claude)}</code></p>`;
    const result = entry.result;
    if (!result) return '';
    if (!result.files.length) return `<p class="ado-section-hint">${esc(result.summary || 'A IA não propôs alterações.')}</p>`;
    return `
      ${result.summary ? `<p class="ado-section-hint">${esc(result.summary)}</p>` : ''}
      ${window.ArtefactViews?.decisionsBlock?.(result.decisions) || ''}
      ${result.refused ? `<div class="av-archify-error"><strong>O Archify ainda recusa:</strong><pre>${esc(result.refused)}</pre></div>` : ''}
      ${result.files.map((file) => `
        <details class="ado-advanced-details" open>
          <summary><code>${esc(file.path)}</code>${file.exists ? '' : ' · novo'}</summary>
          <pre>${esc(file.diff || file.content)}</pre>
        </details>`).join('')}
      <div class="ado-action-bar">
        <button type="button" class="ado-action-primary" data-resolve-apply>Escrever ${result.files.length === 1 ? 'o ficheiro' : `os ${result.files.length} ficheiros`}</button>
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
      ask.textContent = entry?.result ? 'Pedir outra proposta' : entry?.failed ? 'Tentar de novo' : 'Resolver com IA';
    }
  }

  async function ask(host) {
    const taskId = host.dataset.taskResolve;
    proposals.set(taskId, { running: true });
    paint(host);
    try {
      const result = await window.apiRequest(`${base(taskId)}/resolve`, { method: 'POST', body: {} });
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
      window.showToast?.(response.decisions
        ? `Escrito: ${response.written.length} ficheiro(s). ${response.decisions} decisão(ões) da IA esperam a sua revisão na tarefa.`
        : `Escrito no repositório: ${response.written.length} ficheiro(s). Tarefa concluída.`, 'ok');
      if (window.state?.selectedProject) window.WorkItemsUI?.open?.(window.state.selectedProject);
    } catch (error) {
      window.showToast?.(error.message, 'error');
    }
  }

  async function sendToClaude(host) {
    const taskId = host.dataset.taskResolve;
    try {
      const response = await window.apiRequest(`${base(taskId)}/claude`, { method: 'POST', body: {} });
      await navigator.clipboard?.writeText(response.prompt).catch(() => null);
      proposals.set(taskId, { claude: response.prompt });
      paint(host);
    } catch (error) {
      window.showToast?.(error.message, 'error');
    }
  }

  document.addEventListener('click', (event) => {
    const host = event.target?.closest?.('[data-task-resolve]');
    if (!host) return;
    if (event.target.closest('[data-resolve-ask]')) ask(host);
    else if (event.target.closest('[data-resolve-apply]')) apply(host);
    else if (event.target.closest('[data-resolve-claude]')) sendToClaude(host);
    else if (event.target.closest('[data-resolve-discard]')) { proposals.delete(host.dataset.taskResolve); paint(host); }
  });

  window.TaskResolve = { markup };
}());
