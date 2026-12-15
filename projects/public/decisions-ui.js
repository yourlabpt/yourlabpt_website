/**
 * Decisões — what changed, and what it put in doubt.
 *
 * Read when something moved, not out of habit: the nav badge is the whole point, and the
 * screen is deliberately a flat chronology rather than a dashboard. A decision is either
 * waiting on you or it is history, and both read the same way.
 */
(function initDecisionsUi() {
  const state = { projectId: '', entries: [], summary: null, filter: 'all' };

  function $(id) { return document.getElementById(id); }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function api(path, options) { return window.apiRequest(path, options); }

  /** Per-device, per-project. A nudge, not an audit — see the route's comment. */
  function seenKey(projectId) { return `yourlab_decisions_seen_${projectId}`; }

  function lastSeen(projectId) {
    try { return localStorage.getItem(seenKey(projectId)) || ''; } catch { return ''; }
  }

  function markSeen(projectId, at) {
    try { if (at) localStorage.setItem(seenKey(projectId), at); } catch { /* private window */ }
  }

  function when(iso) {
    if (!iso) return '';
    const then = new Date(iso).getTime();
    if (Number.isNaN(then)) return '';
    const minutes = Math.round((Date.now() - then) / 60000);
    if (minutes < 1) return 'agora mesmo';
    if (minutes < 60) return `há ${minutes} min`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `há ${hours}h`;
    return new Date(iso).toLocaleDateString('pt-PT');
  }

  const STATUS = {
    proposed: { badge: 'badge-amber', label: 'à sua espera' },
    accepted: { badge: 'badge-green', label: 'aceite' },
    rejected: { badge: 'badge-gray', label: 'recusada' },
  };

  function entryRow(entry, unread) {
    const status = STATUS[entry.status] || { badge: 'badge-gray', label: entry.status };
    const origin = entry.source === 'task'
      ? `<button type="button" class="btn tiny" data-dec-open="${escapeHtml(entry.workItemId)}">Abrir a tarefa «${escapeHtml(entry.taskTitle || 'tarefa')}»</button>`
      : `<span class="muted-text">fase ${escapeHtml(entry.stageId || '—')}</span>`;

    // An AI decision is a choice it made while writing; a person's is a change that put something in doubt.
    const files = (list) => (list || []).map((file) => `<span class="dec-artifact">${escapeHtml(file)}</span>`).join(', ');
    const others = (entry.affects || []).filter((file) => file !== entry.artifact);
    const moved = entry.changedBy === 'agent'
      ? `Decisão da IA${entry.artifact ? ` ao escrever ${files([entry.artifact])}` : ''}${others.length ? ` · toca em ${files(others)}` : ''}`
      : entry.artifact ? `${files([entry.artifact])} mudou` : '';
    const doubt = entry.changedBy !== 'agent' && others.length ? ` · põe em causa ${files(others)}` : '';
    // Ruled here, where the decisions are read; the task keeps the record.
    // Once it is an ADR it is ruled there; until then it can become one.
    const asAdr = entry.adr
      ? `<p class="muted-text dec-meta">É o ADR ${escapeHtml(entry.adr)}: decide-se lá, em cima.</p>`
      : entry.source === 'task' && entry.status !== 'rejected' && entry.updateId
        ? `<button type="button" class="btn tiny" data-dec-adr data-task="${escapeHtml(entry.workItemId)}" data-update="${escapeHtml(entry.updateId)}" title="Muda a arquitectura? Passa a ser um ADR no repositório, para uma pessoa aceitar">Tornar ADR</button>`
        : '';
    const rule = entry.source === 'task' && entry.status === 'proposed' && entry.updateId && !entry.adr
      ? `<div class="dec-rule">
          <button type="button" class="btn tiny primary" data-dec-rule="1" data-task="${escapeHtml(entry.workItemId)}" data-update="${escapeHtml(entry.updateId)}">Aceitar</button>
          <button type="button" class="btn tiny" data-dec-rule="0" data-task="${escapeHtml(entry.workItemId)}" data-update="${escapeHtml(entry.updateId)}">Rejeitar</button>
        </div>`
      : '';

    return `
      <article class="dec-row${unread ? ' is-unread' : ''}">
        <div class="dec-head">
          <span class="section-badge ${status.badge}">${escapeHtml(status.label)}</span>
          <span class="muted-text">${escapeHtml(when(entry.decidedAt || entry.raisedAt))}</span>
        </div>
        <p class="dec-proposal">${escapeHtml(entry.proposal)}</p>
        ${moved ? `<p class="muted-text dec-meta">${moved}${doubt}</p>` : ''}
        ${entry.rationale ? `<p class="muted-text dec-why">${escapeHtml(entry.rationale)}</p>` : ''}
        ${(entry.opened || []).length ? `<p class="dec-opened">${escapeHtml(entry.openedWhy)} <strong>${
  (entry.opened || []).map(escapeHtml).join(', ')}</strong> pode ter de rever.</p>` : ''}
        ${rule}${asAdr}
        <p class="muted-text dec-meta">${origin}${
  entry.decidedBy ? ` · decidida por ${escapeHtml(entry.decidedBy)}` : ''}</p>
      </article>`;
  }

  const ADR_STATUS = {
    proposed: { badge: 'badge-amber', label: 'proposta' },
    accepted: { badge: 'badge-green', label: 'aceite' },
    rejected: { badge: 'badge-gray', label: 'rejeitada' },
    superseded: { badge: 'badge-gray', label: 'substituída' },
  };
  const number = (n) => String(n || 0).padStart(4, '0');

  /** One ADR: the decision first, then why; a proposal is ruled here. */
  function adrRow(adr) {
    const status = ADR_STATUS[adr.status] || { badge: 'badge-gray', label: adr.status };
    const links = [adr.supersedes && `substitui o ${number(adr.supersedes)}`, adr.supersededBy && `substituída pelo ${number(adr.supersededBy)}`].filter(Boolean).join(' · ');
    return `
      <article class="dec-row">
        <div class="dec-head">
          <span class="section-badge ${status.badge}">${escapeHtml(status.label)}</span>
          <span class="muted-text">ADR ${escapeHtml(number(adr.number))}${adr.date ? ` · ${escapeHtml(adr.date)}` : ''}</span>
        </div>
        <p class="dec-proposal">${escapeHtml(adr.title)}</p>
        ${adr.decision ? `<p class="muted-text dec-why">${escapeHtml(adr.decision)}</p>` : ''}
        ${links ? `<p class="muted-text dec-meta">${escapeHtml(links)}</p>` : ''}
        ${adr.status === 'proposed' ? `<div class="dec-rule">
          <button type="button" class="btn tiny primary" data-adr-rule="1" data-path="${escapeHtml(adr.file)}">Aceitar</button>
          <button type="button" class="btn tiny" data-adr-rule="0" data-path="${escapeHtml(adr.file)}">Rejeitar</button>
        </div>` : ''}
        <p class="muted-text dec-meta"><button type="button" class="btn tiny" data-adr-open="${escapeHtml(adr.file)}">Abrir o ficheiro</button>${
  adr.approvedBy ? ` · decidida por ${escapeHtml(adr.approvedBy)}` : ''}${adr.author ? ` · proposta por ${escapeHtml(adr.author)}` : ''}</p>
      </article>`;
  }

  /** The architecture decisions: proposals waiting first, then what stands, then history. */
  function adrSection(adrs) {
    const rank = { proposed: 0, accepted: 1, superseded: 2, rejected: 3 };
    const sorted = [...adrs].sort((a, b) => (rank[a.status] ?? 4) - (rank[b.status] ?? 4) || a.number - b.number);
    return `
      <section class="dec-adrs">
        <h3 class="dec-section-title">Decisões de arquitectura (ADR)</h3>
        <p class="muted-text">No repositório, em yourlab/decisions/. A IA trata as aceites como fixas; para mudar uma, propõe outra que a substitui.</p>
        ${sorted.length ? sorted.map(adrRow).join('') : `
          <p class="muted-text">Ainda sem ADRs. Comece pelas duas que todo o projecto YourLab decide: monólito modular com SQLite (ARC-01) e «porque não uma ferramenta que já existe?» (USE-01).</p>
          <button type="button" class="btn tiny primary" data-adr-starter>Propor as decisões iniciais</button>`}
      </section>
      <h3 class="dec-section-title">Decisões nas tarefas</h3>`;
  }

  function paint() {
    const host = $('decisionsPanel');
    if (!host) return;
    const summary = state.summary;
    if (!summary) { host.innerHTML = '<p class="muted-text">Não foi possível ler o registo de decisões.</p>'; return; }
    const adrs = adrSection(summary.adrs || []);

    if (!state.entries.length) {
      host.innerHTML = `${adrs}<p class="muted-text">Ainda não há decisões nas tarefas. Aparecem aqui quando a IA escolhe algo por sua conta, ou quando uma alteração põe outra coisa em causa.</p>`;
      return;
    }

    const seen = state.seenAtLoad;
    const shown = state.filter === 'pending'
      ? state.entries.filter((entry) => entry.status === 'proposed')
      : state.entries;

    host.innerHTML = `
      ${adrs}
      <div class="dec-toolbar">
        <button type="button" class="btn tiny ${state.filter === 'all' ? 'primary' : 'ghost'}" data-dec-filter="all">Todas ${state.entries.length}</button>
        <button type="button" class="btn tiny ${state.filter === 'pending' ? 'primary' : 'ghost'}" data-dec-filter="pending">À espera de si ${summary.pending}</button>
      </div>
      ${shown.length
    ? shown.map((entry) => entryRow(entry, seen && String(entry.decidedAt || entry.raisedAt) > seen)).join('')
    : '<p class="muted-text">Nada à espera de si.</p>'}`;
  }

  async function load(projectId) {
    state.projectId = projectId || state.projectId;
    if (!state.projectId) return;
    // Captured before marking seen, so the first paint can still show what is new.
    state.seenAtLoad = lastSeen(state.projectId);
    try {
      const payload = await api(`/${state.projectId}/decisions-log?since=${encodeURIComponent(state.seenAtLoad)}`);
      state.entries = payload.entries || [];
      state.summary = payload;
      markSeen(state.projectId, payload.latestAt);
      window.DecisionsUI?.onCount?.(0);
    } catch (error) {
      state.summary = null;
      window.showToast?.(error.message, 'error');
    }
    paint();
  }

  /** The nav badge: how much has moved since this device last looked. */
  async function unreadCount(projectId) {
    if (!projectId) return 0;
    try {
      const payload = await api(`/${projectId}/decisions-log?since=${encodeURIComponent(lastSeen(projectId))}`);
      return Number(payload.unread) || 0;
    } catch {
      return 0;
    }
  }

  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!target?.closest || !$('decisionsPanel')?.contains(target)) return;

    const filter = target.getAttribute?.('data-dec-filter');
    if (filter) { state.filter = filter; paint(); return; }

    const open = target.closest('[data-dec-open]')?.getAttribute('data-dec-open');
    if (open) { window.switchToTab?.('tarefas', { workItemId: open }); return; }

    const adrOpen = target.closest('[data-adr-open]')?.getAttribute('data-adr-open');
    if (adrOpen) { window.WorkspaceUI?.openArtefact?.(adrOpen); return; }

    // Aceitar / Rejeitar an ADR, «Tornar ADR», the starter pair: each one commit, then read again.
    const busy = (button, request, done) => {
      button.disabled = true;
      request.then(() => { window.showToast?.(done, 'ok'); return load(state.projectId); })
        .catch((error) => { button.disabled = false; window.showToast?.(error.message, 'error'); });
    };
    const adrRule = target.closest('[data-adr-rule]');
    if (adrRule && !adrRule.disabled) {
      const accepted = adrRule.dataset.adrRule === '1';
      busy(adrRule, api(`/${encodeURIComponent(state.projectId)}/workspace/decisions/rule`, { method: 'POST', body: { path: adrRule.dataset.path, accepted } }),
        accepted ? 'ADR aceite: a IA passa a tratá-lo como fixo.' : 'ADR rejeitado.');
      return;
    }
    const toAdr = target.closest('[data-dec-adr]');
    if (toAdr && !toAdr.disabled) {
      busy(toAdr, api(`/${encodeURIComponent(state.projectId)}/workspace/decisions`, { method: 'POST', body: { taskId: toAdr.dataset.task, updateId: toAdr.dataset.update } }),
        'Escrito como ADR proposto, no repositório.');
      return;
    }
    const starter = target.closest('[data-adr-starter]');
    if (starter && !starter.disabled) {
      busy(starter, api(`/${encodeURIComponent(state.projectId)}/workspace/decisions`, { method: 'POST', body: { starter: true } }), 'Duas decisões propostas. Aceite-as ou rejeite-as.');
      return;
    }

    const rule = target.closest('[data-dec-rule]');
    if (rule && !rule.disabled) {
      rule.disabled = true;
      const accepted = rule.dataset.decRule === '1';
      api(`/projects/${encodeURIComponent(state.projectId)}/work-items/${encodeURIComponent(rule.dataset.task)}/decisions/${encodeURIComponent(rule.dataset.update)}`, { method: 'POST', body: { accepted } })
        .then(() => { window.showToast?.(accepted ? 'Decisão aceite.' : 'Decisão rejeitada.', 'ok'); return load(state.projectId); })
        .catch((error) => { rule.disabled = false; window.showToast?.(error.message, 'error'); });
    }
  });

  window.DecisionsUI = { render: load, refresh: load, unreadCount };

  // Deferred scripts can finish after the app's render pass; without this a deep link
  // straight to this tab paints nothing, silently.
  function renderIfAlreadyOpen() {
    const panel = document.querySelector('[data-panel="decisoes"]');
    if (!panel || panel.classList.contains('hidden')) return;
    const projectId = new URLSearchParams(window.location.search).get('project')
      || localStorage.getItem('requirements_platform_last_project')
      || '';
    if (projectId) load(projectId);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderIfAlreadyOpen);
  } else {
    renderIfAlreadyOpen();
  }
})();
