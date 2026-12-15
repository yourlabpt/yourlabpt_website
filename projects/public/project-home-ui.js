/**
 * Resumo — the project's home.
 *
 * Opening a project answers where it stands before anything else: what waits on you,
 * the documentation's state, what is still undecided, the artefacts and the plan.
 * On a phone the same page also lists the project's sections, because there is no
 * sidebar to hold them.
 *
 * Read-only. Every action here is a way through to the screen that owns it.
 */
(function initProjectHomeUi() {
  const state = { project: null };

  function kit() { return window.IosKit; }

  function truncate(text, max) {
    const value = String(text || '').trim();
    return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
  }

  function firstSentence(text, max) {
    const sentence = String(text || '').split(/(?<=[.!?])\s/)[0] || '';
    return truncate(sentence, max);
  }

  /* ------------------------------------------------------------ parts */

  function header(project, entry, stage) {
    const k = kit();
    const snap = window.WorkspaceUI?.forProject?.(project.id);
    // What the app is for, from the repository when it says so.
    const about = firstSentence(snap?.project?.purpose || project.description, 160);
    const subtitle = [project.clientName, about].filter(Boolean).join(' · ');
    return `
      <header class="ios-page-head">
        <div>
          <h1 class="ios-large-title">${k.escapeHtml(project.name)}</h1>
          ${subtitle ? `<p class="ios-subtitle ios-desktop-only">${k.escapeHtml(subtitle)}</p>` : ''}
          <p class="ios-subtitle ios-mobile-only">${k.escapeHtml([project.clientName, k.stageText(stage)].filter(Boolean).join(' · '))}</p>
        </div>
        <div class="ios-page-actions">${k.projectStatusBadge(project, entry)}</div>
      </header>`;
  }

  function attention(entry) {
    const k = kit();
    const items = entry?.attention || [];
    if (!items.length) return '';
    return `
      <section class="ios-section">
        <h2 class="ios-group-label">Precisa de si</h2>
        <div class="ios-list">
          ${items.map((item) => `
            <button type="button" class="ios-row" data-nav-go="tarefas">
              <span class="ios-tile ${item.tone === 'failed' ? 'is-danger' : ''}">${k.icon(item.tone === 'failed' ? 'alert' : 'check')}</span>
              <span class="ios-row-main">
                <span class="ios-row-title">${k.escapeHtml(item.title)}</span>
                <span class="ios-row-sub">${k.escapeHtml(item.label)}</span>
              </span>
              ${k.icon('chevron', 14, 'ios-chevron')}
            </button>`).join('')}
        </div>
      </section>`;
  }

  function phases(project) {
    const k = kit();
    const snap = window.WorkspaceUI?.forProject?.(project.id);
    // The repository's fases when it has them; the platform's older record otherwise.
    const list = snap?.phases?.length
      ? snap.phases.map((phase) => ({ name: phase.title, weeks: phase.weeks, status: phase.status, file: phase.file }))
      : (project.phases || []).map((phase, index) => ({
        name: String(phase.name || '').replace(/^\s*fase\s*\d+\s*[-–·:]\s*/i, '').trim() || `Fase ${index + 1}`,
        weeks: Number(phase.durationWeeks) || 0,
        status: '',
      }));
    if (!list.length) return '';
    const badges = { in_progress: k.badge('green', 'Em curso'), done: k.badge('gray', 'Concluída') };
    return `
      <section class="ios-section">
        <h2 class="ios-group-label">Fases</h2>
        <div class="ios-list">
          ${list.map((phase, index) => `
            <button type="button" class="ios-row" ${phase.file ? `data-ws-open="${k.escapeHtml(phase.file)}"` : 'data-nav-go="plano"'}>
              <span class="ios-row-index">${index + 1}</span>
              <span class="ios-row-main"><span class="ios-row-title">${k.escapeHtml(phase.name)}</span></span>
              ${badges[phase.status] || (phase.weeks ? `<span class="ios-row-meta">${phase.weeks} semana${phase.weeks === 1 ? '' : 's'}</span>` : '')}
              ${k.icon('chevron', 14, 'ios-chevron')}
            </button>`).join('')}
        </div>
      </section>`;
  }

  /**
   * Every artefact, one row each, straight into its formatted view. Fases and Perguntas
   * have their own sections here, so they are not listed twice.
   */
  function artefacts(project) {
    const k = kit();
    if (window.isClientUser?.() === true || !window.ArtefactViews) return '';
    const snap = window.WorkspaceUI?.forProject?.(project.id);
    if (!snap?.initialized) return '';
    const rows = window.ArtefactViews.summaries(snap).filter((row) => row.key !== 'phases' && row.key !== 'questions');
    return `
      <section class="ios-section">
        <h2 class="ios-group-label">Artefactos</h2>
        <div class="ios-list">
          ${rows.map((row) => `
            <button type="button" class="ios-row" data-ws-open="${k.escapeHtml(row.target)}">
              <span class="ios-tile">${k.icon(row.icon, 16)}</span>
              <span class="ios-row-main">
                <span class="ios-row-title">${k.escapeHtml(row.label)}</span>
                <span class="ios-row-sub">${k.escapeHtml(row.sub)}</span>
              </span>
              ${k.icon('chevron', 14, 'ios-chevron')}
            </button>`).join('')}
        </div>
      </section>`;
  }

  /** What is still undecided, from the repository's questions.md. */
  function openQuestions(project) {
    const k = kit();
    const snap = window.WorkspaceUI?.forProject?.(project.id);
    const client = window.isClientUser?.() === true;
    const open = (snap?.questions || []).filter((question) => question.state === 'open' && (!client || question.audience === 'client'));
    if (!open.length) return '';
    return `
      <section class="ios-section">
        <h2 class="ios-group-label">Perguntas em aberto · ${open.length}</h2>
        <div class="ios-list">
          ${open.map((question) => `
            <${client ? 'div class="ios-row is-static"' : 'button type="button" class="ios-row" data-ws-open="yourlab/questions.md"'}>
              <span class="ios-tile">${k.icon('help', 16)}</span>
              <span class="ios-row-main">
                <span class="ios-row-title ios-wrap">${k.escapeHtml(question.question)}</span>
                <span class="ios-row-sub">${question.audience === 'client' ? 'Para o cliente' : 'Para a equipa'}</span>
              </span>
              ${client ? '' : k.icon('chevron', 14, 'ios-chevron')}
            </${client ? 'div' : 'button'}>`).join('')}
        </div>
      </section>`;
  }

  /** On a phone there is no sidebar, so the project's sections are listed on its home. */
  function sections(project, entry) {
    const k = kit();
    const groups = window.getProjectNavGroups?.() || [];
    const phaseCount = Array.isArray(project.phases) ? project.phases.length : 0;
    // A count where one says something at a glance, as the mockup's rows do.
    const trailing = {
      plano: phaseCount ? `${phaseCount} fase${phaseCount === 1 ? '' : 's'}` : '',
      tarefas: entry?.tasks ? String(entry.tasks) : '',
    };
    return groups.map((group) => {
      const items = group.items.filter((item) => item.id !== 'projeto');
      if (!items.length) return '';
      return `
        <section class="ios-section">
          <h2 class="ios-group-label">${k.escapeHtml(group.label)}</h2>
          <div class="ios-list">
            ${items.map((item) => `
              <button type="button" class="ios-row" data-nav-go="${k.escapeHtml(item.id)}">
                <span class="ios-row-icon">${window.navIconSvg?.(item.icon) || ''}</span>
                <span class="ios-row-main"><span class="ios-row-title">${k.escapeHtml(item.label)}</span></span>
                ${trailing[item.id] ? `<span class="ios-row-meta">${k.escapeHtml(trailing[item.id])}</span>` : ''}
                ${k.icon('chevron', 14, 'ios-chevron')}
              </button>`).join('')}
          </div>
        </section>`;
    }).join('');
  }

  function paint() {
    const host = document.getElementById('projectHome');
    const project = state.project;
    if (!host || !project || !kit()) return;
    const client = window.isClientUser?.() === true;
    const entry = window.ResumeUI?.entryFor?.(project.id) || null;
    const stage = window.WorkspaceUI?.stageOf?.(project.id, entry?.stage || null) || entry?.stage || null;
    // A client sees where the project stands and what it is for — not the agents' run.
    host.classList.toggle('ios-home-client', client);
    host.innerHTML = `
      ${header(project, entry, stage)}
      ${window.WorkspaceUI?.lineCard?.(project) || ''}
      ${client ? '' : measuresLine(project)}
      <div class="ios-home-aside">
        <div class="ios-home-col">
          ${client ? '' : attention(entry)}
          ${window.WorkspaceUI?.statusCard?.(project) || ''}
          ${openQuestions(project)}
        </div>
        <div class="ios-home-col">
          ${artefacts(project)}
          ${phases(project)}
        </div>
      </div>
      <div class="ios-home-sections">${sections(project, entry)}</div>`;
  }

  // How the way of working is doing (lib/measures.js): one line, read once per visit.
  const numbers = { projectId: '', sentence: '' };
  function measuresLine(project) {
    if (numbers.projectId !== project.id) {
      numbers.projectId = project.id;
      numbers.sentence = '';
      window.apiRequest?.(`/${encodeURIComponent(project.id)}/measures`)
        .then((response) => { if (numbers.projectId === project.id) { numbers.sentence = response.sentence || ''; paint(); } })
        .catch(() => {});
    }
    return numbers.sentence ? `<p class="ios-footnote ios-home-measures"><strong>Como corre:</strong> ${kit().escapeHtml(numbers.sentence)}</p>` : '';
  }

  function render(project) {
    if (!project) return;
    state.project = project;
    numbers.projectId = '';
    paint();
    window.WorkspaceUI?.load?.(project.id);
    // The persona chain is on hold; Resumo no longer reads the orchestration.
    if (window.isClientUser?.() !== true) window.ResumeUI?.load?.();
  }

  document.addEventListener('click', (event) => {
    const go = event.target?.closest?.('#projectHome [data-nav-go]');
    if (go) window.switchToTab?.(go.dataset.navGo);
  });

  window.ProjectHomeUI = {
    render,
    refreshAttention: () => { if (state.project) paint(); },
  };

  // The repository's documentation arrives after the page; draw again when it does.
  window.WorkspaceUI?.subscribe?.(() => { if (state.project) paint(); });
})();
