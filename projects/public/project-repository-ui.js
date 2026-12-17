/**
 * Per-project repository: link an existing one, create a new one, and see the work
 * the agents pushed into it.
 */
(function initProjectRepositoryUi() {
  const API = '/api/projects';
  const state = {
    projectId: '',
    data: null,
    activity: null,
    loading: false,
    // Repository picker: what the connected account offers, filtered by `search`.
    repositories: null,
    search: '',
    searching: false,
  };
  let searchTimer = null;

  function $(id) { return document.getElementById(id); }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  async function apiRequest(path, options = {}) {
    if (typeof window.apiRequest === 'function') return window.apiRequest(path, options);
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const token = window.state?.token || localStorage.getItem('requirements_platform_token');
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${API}${path}`, {
      ...options,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.message || `HTTP ${response.status}`);
    return payload;
  }

  function isSuperAdmin() {
    return typeof window.isSuperAdmin === 'function' ? window.isSuperAdmin() : false;
  }

  /** Creating and unlinking; linking an existing repository and the server folder stay the admin's. */
  function canManage() {
    return window.canManageProject?.() === true;
  }

  /** The list under the search box, or why there is nothing in it. */
  function repositoryResults() {
    if (state.searching) return '<p class="muted-text mt-8">A procurar…</p>';
    if (state.repositories === null) return '';
    if (!state.repositories.length) {
      return '<p class="muted-text mt-8">Nenhum repositório encontrado nesta conta.</p>';
    }
    return `<ul class="simple-list mt-8 repo-picker-list">${state.repositories.map((repo) => `
      <li>
        <button type="button" class="btn tiny ghost repo-pick" data-repo="${escapeHtml(repo.fullName)}">Ligar</button>
        <code>${escapeHtml(repo.fullName)}</code>
        <span class="muted-text">${repo.visibility === 'public' ? 'público' : 'privado'} · ramo ${escapeHtml(repo.defaultBranch)}</span>
      </li>`).join('')}</ul>`;
  }

  function renderUnlinked(data) {
    if (!data.providerReady) {
      return `
        <p class="muted-text">
          <span class="section-badge badge-gray">Sem conta GitHub</span>
          Ligue a conta em <strong>Definições da plataforma</strong> antes de ligar um repositório a este projecto.
        </p>`;
    }
    if (!canManage()) {
      return '<p class="muted-text">Ainda não há repositório ligado a este projecto.</p>';
    }
    return `
      <p class="muted-text">
        <span class="section-badge badge-amber">Projecto incompleto</span>
        Sem repositório não é possível executar: os agentes não teriam onde escrever.
      </p>
      ${isSuperAdmin() ? `<div class="form-grid compact mt-12">
        <label class="full">Ligar um repositório da conta
          <input id="repoSearch" placeholder="procurar por nome…" value="${escapeHtml(state.search)}" autocomplete="off" />
        </label>
      </div>
      ${repositoryResults()}
      <hr class="mt-12" />
      <p class="muted-text">Ou criar um repositório novo para este projecto.</p>` : '<p class="muted-text mt-12">Crie um repositório novo para este projecto. Para ligar um que já existe, peça ao administrador.</p>'}
      <div class="form-grid compact mt-8">
        <label>Nome do novo repositório<input id="repoCreateName" value="${escapeHtml(data.suggestedName || '')}" /></label>
        <label>Dono<input id="repoCreateOwner" value="${escapeHtml(data.defaultOwner || '')}" placeholder="vazio = a sua conta" /></label>
        <label>Visibilidade
          <select id="repoCreateVisibility">
            <option value="private"${data.defaultVisibility !== 'public' ? ' selected' : ''}>Privado</option>
            <option value="public"${data.defaultVisibility === 'public' ? ' selected' : ''}>Público</option>
          </select>
        </label>
        <div class="settings-save-row"><button type="button" class="btn primary" id="repoCreateBtn">Criar repositório</button></div>
      </div>`;
  }

  function renderActivity(activity) {
    if (!activity) {
      return '<p class="muted-text mt-8">Carregue o progresso para ver commits e ramos.</p>';
    }
    const commits = (activity.commits || []).slice(0, 8);
    const openspec = activity.openspec?.initialized
      ? '<span class="section-badge badge-green">OpenSpec presente</span>'
      : '<span class="section-badge badge-amber">Sem OpenSpec</span> ainda não existe <code>openspec/project.md</code>';
    return `
      <div class="mt-12">
        <p>${openspec}</p>
        <p class="muted-text">${(activity.branches || []).length} ramo(s) · ${(activity.changeRequests || []).length} pedido(s) de integração aberto(s)${activity.lastCommitAt ? ` · último commit ${new Date(activity.lastCommitAt).toLocaleString('pt-PT')}` : ''}</p>
        ${commits.length ? `<ul class="commit-list mt-8">${commits.map((commit) => `
          <li>
            <code class="commit-sha">${escapeHtml(commit.sha.slice(0, 7))}</code>
            <span class="commit-message">${escapeHtml(commit.message)}</span>
            <span class="muted-text commit-author">${escapeHtml(commit.author)}</span>
          </li>
        `).join('')}</ul>` : '<p class="muted-text mt-8">Sem commits ainda.</p>'}
        ${(activity.changeRequests || []).length ? `<ul class="commit-list mt-8">${activity.changeRequests.map((cr) => `
          <li>
            <code class="commit-sha">#${cr.number}</code>
            <span class="commit-message"><a href="${escapeHtml(cr.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(cr.title)}</a></span>
            <span class="muted-text commit-author">${escapeHtml(cr.branch)}${cr.draft ? ' · rascunho' : ''}</span>
          </li>
        `).join('')}</ul>` : ''}
      </div>`;
  }

  function renderLinked(repository, activity) {
    return `
      <div class="panel-title-row">
        <div>
          <strong><a href="${escapeHtml(repository.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(repository.fullName)}</a></strong>
          <p class="muted-text">
            ${escapeHtml(repository.providerLabel)} · ramo <code>${escapeHtml(repository.defaultBranch)}</code> ·
            ${repository.visibility === 'public' ? 'público' : 'privado'} ·
            ${repository.createdByPlatform ? 'criado pela plataforma' : 'ligado a um repositório existente'}
          </p>
        </div>
        <div class="ado-action-bar">
          <button type="button" class="btn tiny ghost" id="repoActivityBtn">Ver progresso</button>
          ${canManage() ? '<button type="button" class="btn tiny ghost" id="repoUnlinkBtn">Desligar</button>' : ''}
        </div>
      </div>
      <p class="muted-text mt-8">Clonar: <code>${escapeHtml(repository.cloneUrl)}</code></p>
      ${isSuperAdmin() ? `
      <div class="sandbox-explainer mt-12">
        <p><strong>Sandbox de desenvolvimento</strong></p>
        <p class="muted-text">
          É aqui que o trabalho acontece antes de existir no GitHub. A sequência é sempre
          a mesma, e é o que lhe dá o controlo:
        </p>
        <ol class="sandbox-steps mt-8">
          <li><strong>Alterar</strong> — os agentes escrevem nesta pasta, nunca no GitHub.</li>
          <li><strong>Testar</strong> — os testes correm aqui, sobre as alterações reais.</li>
          <li><strong>Rever</strong> — vê o diff e decide.</li>
          <li><strong>Commit</strong> — só a sua aceitação envia alguma coisa para o GitHub.</li>
        </ol>
        <div class="form-grid compact mt-12">
          <label class="full">Pasta da sandbox
            <input id="repoLocalPath" value="${escapeHtml(repository.localPath || state.data?.suggestedLocalPath || '')}" placeholder="./workspaces/dono/nome" />
            <small class="field-help">
              No servidor onde corre o Agent Runtime. Uma pasta por projecto, para que
              duas execuções nunca se pisem.
            </small>
          </label>
          <div class="settings-save-row"><button type="button" class="btn" id="repoLocalPathBtn">Guardar pasta</button></div>
        </div>
      </div>` : ''}
      ${isSuperAdmin() ? '<div class="claude-link mt-12" id="claudeLink"></div>' : ''}
      ${renderActivity(activity)}`;
  }

  /* ------------------------------------------------------------ Claude sessions (docs/claude-sessions-setup.md) */

  function renderClaude() {
    const host = $('claudeLink');
    const link = state.claude;
    if (!host || !link) return;
    if (link.error) { host.innerHTML = `<p class="muted-text">${escapeHtml(link.error)}</p>`; return; }
    const mark = (ok) => (ok ? '<span class="section-badge badge-green">feito</span>' : '<span class="section-badge badge-gray">por fazer</span>');
    host.innerHTML = `
      <p><strong>Sessões do Claude</strong></p>
      <p class="muted-text">Com isto, «Começar» numa tarefa abre uma sessão do Claude na nuvem, neste repositório. Gasta do plano da conta onde criar a tarefa agendada.</p>
      ${link.github ? '' : '<p class="muted-text">Só funciona com repositórios do GitHub.</p>'}
      <ol class="sandbox-steps mt-8">
        <li><strong>Criar a tarefa agendada</strong> em <a href="https://claude.ai/code/routines" target="_blank" rel="noopener noreferrer">claude.ai</a>, só com este repositório e um trigger <strong>API</strong>. Nas instruções dela, cole estas:
          <textarea class="claude-instructions" id="claudeInstructions" rows="5" readonly aria-label="Instruções para a tarefa agendada">${escapeHtml(link.instructions)}</textarea>
          <button type="button" class="btn tiny ghost" id="claudeCopyBtn">Copiar instruções</button></li>
        <li><strong>Ligar o trigger</strong> ${mark(link.ready)}
          <div class="form-grid compact mt-8">
            <label class="full">Fire URL<input id="claudeUrl" autocomplete="off" placeholder="${link.ready ? `${escapeHtml(link.trigger.slice(0, 10))}… (guardado)` : 'copie-o do painel do trigger API'}" /></label>
            <label class="full">Token<input id="claudeToken" type="password" autocomplete="new-password" placeholder="${link.ready ? 'guardado; cole outro para o trocar' : 'só aparece uma vez em claude.ai'}" />
              <small class="field-help">Fica cifrado no servidor e não volta a ser mostrado.</small></label>
            <div class="settings-save-row"><button type="button" class="btn" id="claudeSaveBtn">Guardar</button>${link.ready ? '<button type="button" class="btn tiny ghost" id="claudeRemoveBtn">Desligar</button>' : ''}</div>
          </div></li>
        <li><strong>Preparar o repositório</strong> ${mark(link.mcp)} — escreve o endereço da plataforma no <code>.mcp.json</code>, sem chave nenhuma.
          ${link.mcp ? '' : '<button type="button" class="btn tiny ghost" id="claudeMcpBtn">Preparar o repositório</button>'}</li>
        <li><strong>Dar a chave à sessão</strong>: crie uma em Conta → Claude e, em claude.ai, guarde-a no ambiente da tarefa como <em>Network secret</em> do tipo Bearer para <code>${escapeHtml(window.location.hostname)}</code>. Junte esse endereço aos domínios permitidos.</li>
      </ol>`;
  }

  async function loadClaude() {
    if (!isSuperAdmin() || !state.data?.repository) return;
    try { state.claude = await apiRequest(`/${encodeURIComponent(state.projectId)}/claude-sessions`); } catch (error) { state.claude = { error: error.message }; }
    renderClaude();
  }

  async function saveClaude() {
    await apiRequest(`/${encodeURIComponent(state.projectId)}/claude-sessions`, { method: 'PUT', body: { url: $('claudeUrl').value.trim(), token: $('claudeToken').value.trim() } });
    window.TaskResolve?.forgetLink(state.projectId);
    window.showToast?.('Ligado. Experimente «Começar» numa tarefa.', 'ok');
    await loadClaude();
  }

  async function removeClaude() {
    if (!window.confirm('Desligar as sessões do Claude deste projecto? As que já estão abertas continuam.')) return;
    await apiRequest(`/${encodeURIComponent(state.projectId)}/claude-sessions`, { method: 'DELETE' });
    window.TaskResolve?.forgetLink(state.projectId);
    await loadClaude();
  }

  async function prepareMcp() {
    await apiRequest(`/${encodeURIComponent(state.projectId)}/claude-sessions/mcp`, { method: 'POST', body: {} });
    window.showToast?.('.mcp.json escrito no ramo principal.', 'ok');
    await loadClaude();
  }

  function paint() {
    const host = $('projectRepositoryPanel');
    if (!host) return;
    if (state.loading) {
      host.innerHTML = '<p class="muted-text">A carregar…</p>';
      return;
    }
    if (!state.data) {
      host.innerHTML = '<p class="muted-text">Seleccione um projecto.</p>';
      return;
    }
    host.innerHTML = state.data.repository
      ? renderLinked(state.data.repository, state.activity)
      : renderUnlinked(state.data);
    renderClaude();
  }

  async function load(projectId, { withActivity = false } = {}) {
    if (!projectId) return;
    if (state.projectId !== projectId) state.claude = null;
    state.projectId = projectId;
    state.loading = true;
    paint();
    try {
      const payload = await apiRequest(`/${encodeURIComponent(projectId)}/repository${withActivity ? '?activity=true' : ''}`);
      state.data = payload;
      if (withActivity) state.activity = payload.activity || null;
    } catch (error) {
      state.data = null;
      const host = $('projectRepositoryPanel');
      if (host) host.innerHTML = `<p class="muted-text">${escapeHtml(error.message)}</p>`;
      return;
    } finally {
      state.loading = false;
    }
    paint();
    loadClaude();
    // Show the account's repositories straight away: picking is the common case,
    // and an empty box gives no clue that anything is there to pick.
    if (!state.data.repository && state.data.providerReady && isSuperAdmin() && state.repositories === null) {
      await searchRepositories();
    }
  }

  async function createRepository() {
    const payload = await apiRequest(`/${encodeURIComponent(state.projectId)}/repository/create`, {
      method: 'POST',
      body: {
        name: $('repoCreateName')?.value?.trim() || '',
        owner: $('repoCreateOwner')?.value?.trim() || '',
        visibility: $('repoCreateVisibility')?.value || 'private',
      },
    });
    window.showToast?.(`Repositório criado: ${payload.repository.fullName}`, 'ok');
    await load(state.projectId, { withActivity: true });
  }

  async function linkRepository(ref) {
    if (!ref) throw new Error('Indique o repositório.');
    const payload = await apiRequest(`/${encodeURIComponent(state.projectId)}/repository/link`, {
      method: 'POST',
      body: { repository: ref },
    });
    window.showToast?.(`Repositório ligado: ${payload.repository.fullName}`, 'ok');
    state.repositories = null;
    state.search = '';
    await load(state.projectId, { withActivity: true });
  }

  /**
   * Repositories come from the account the platform is authenticated as, so the
   * engineer picks from what actually exists instead of typing a name that may not.
   */
  async function searchRepositories() {
    // Repainting replaces the input element, so only give focus back if the engineer
    // was typing in it — never steal it when the list loads on its own.
    const wasTyping = document.activeElement?.id === 'repoSearch';
    state.searching = true;
    paint();
    try {
      const payload = await apiRequest(`/git-provider/repositories?q=${encodeURIComponent(state.search)}`);
      state.repositories = payload.repositories || [];
    } catch (error) {
      state.repositories = [];
      window.showToast?.(error.message, 'error');
    } finally {
      state.searching = false;
      paint();
      const input = wasTyping ? $('repoSearch') : null;
      if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    }
  }

  async function saveLocalPath() {
    const payload = await apiRequest(`/${encodeURIComponent(state.projectId)}/repository`, {
      method: 'PATCH',
      body: { localPath: $('repoLocalPath')?.value?.trim() || '' },
    });
    if (state.data) state.data.repository = payload.repository;
    window.showToast?.('Pasta local guardada.', 'ok');
    paint();
  }

  async function unlinkRepository() {
    const name = state.data?.repository?.fullName || '';
    // Unlinking is reversible and never touches the remote, but it still surprises
    // people, so confirm which repository is being detached.
    if (!window.confirm(`Desligar ${name} deste projecto? O repositório em si não é alterado.`)) return;
    await apiRequest(`/${encodeURIComponent(state.projectId)}/repository`, { method: 'DELETE' });
    state.activity = null;
    window.showToast?.('Repositório desligado.', 'ok');
    await load(state.projectId);
  }

  function guard(fn) {
    return () => fn().catch((error) => window.showToast?.(error.message, 'error'));
  }

  document.addEventListener('click', (event) => {
    const pick = event.target?.closest?.('.repo-pick');
    if (pick) { guard(() => linkRepository(pick.dataset.repo))(); return; }
    const id = event.target?.id;
    if (id === 'repoCreateBtn') guard(createRepository)();
    else if (id === 'repoUnlinkBtn') guard(unlinkRepository)();
    else if (id === 'repoLocalPathBtn') guard(saveLocalPath)();
    else if (id === 'claudeSaveBtn') guard(saveClaude)();
    else if (id === 'claudeRemoveBtn') guard(removeClaude)();
    else if (id === 'claudeMcpBtn') guard(prepareMcp)();
    else if (id === 'claudeCopyBtn') navigator.clipboard?.writeText($('claudeInstructions').value).then(() => window.showToast?.('Copiado.', 'ok'));
    else if (id === 'repoActivityBtn') guard(() => load(state.projectId, { withActivity: true }))();
  });

  document.addEventListener('input', (event) => {
    if (event.target?.id !== 'repoSearch') return;
    state.search = event.target.value;
    // Debounced: the list comes from the GitHub API, one call per keystroke is rude.
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => searchRepositories(), 300);
  });

  window.ProjectRepositoryUI = {
    render(project) {
      if (!project?.id) return;
      if (project.id !== state.projectId) {
        state.activity = null;
        state.repositories = null;
        state.search = '';
      }
      load(project.id);
    },
  };
})();
