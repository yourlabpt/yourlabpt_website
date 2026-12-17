/**
 * The Claude page: whether each project's sessions really reach the platform, the
 * instructions that go to Claude, which MCP tools any Claude gets, and how to connect another
 * Claude (a laptop, the server) to the same MCP. Nothing else: what a session does is seen on
 * its task (task-resolve.js). Setup, step by step: docs/claude-sessions-setup.md.
 */
(function initClaudePage() {
  const state = { connections: {}, projectId: '', link: null, setup: false, prompts: [], open: '', busy: false, error: '', tools: [], newKey: '', serverKey: '' };
  let timer = 0;

  const api = (path, options) => window.apiRequest(path, options);
  const esc = (value) => window.IosKit.escapeHtml(value);
  const base = () => `/${encodeURIComponent(state.projectId)}/claude-sessions`;
  const toast = (message, kind = 'ok') => window.showToast?.(message, kind);

  const WORD = { off: ['gray', 'Por ligar'], untested: ['amber', 'Por testar'], testing: ['amber', 'A testar…'], ok: ['green', 'Ligado'], failed: ['red', 'Não chega'] };
  const badge = (connection) => window.IosKit.badge(...(WORD[connection?.state] || WORD.off));
  const mcpUrl = () => `${window.location.origin}/api/projects/mcp`;
  const copyField = (id, value, label) => `<div class="st-inline"><input class="ios-input" id="${id}" value="${esc(value)}" readonly aria-label="${esc(label)}" /><button type="button" class="btn tiny" data-claude-copy="${id}">Copiar</button></div>`;

  /** A key is shown once: here, right after it is made, and never again. */
  async function makeKey(label) {
    const { key } = await api('/auth/access-keys', { method: 'POST', body: { label } });
    return key;
  }

  /* ------------------------------------------------------------ connection */

  function setupMarkup(link) {
    const mark = (ok) => window.IosKit.badge(ok ? 'green' : 'gray', ok ? 'feito' : 'por fazer');
    return `
      <ol class="claude-steps">
        <li><strong>Criar a tarefa agendada</strong> em <a href="https://claude.ai/code/routines" target="_blank" rel="noopener noreferrer">claude.ai</a>, só com este repositório e um trigger <strong>API</strong>. Cole isto nas instruções dela, uma só vez: como o Claude trabalha muda-se aqui em baixo.
          <textarea class="claude-instructions" id="claudeInstructions" rows="5" readonly aria-label="Instruções para a tarefa agendada">${esc(link.instructions)}</textarea>
          <button type="button" class="btn tiny" data-claude="copy">Copiar</button></li>
        <li><strong>Ligar o trigger</strong> ${mark(link.ready)}
          <div class="form-grid compact mt-8">
            <label class="full">Fire URL<input id="claudeUrl" autocomplete="off" placeholder="${link.ready ? `${esc(link.trigger.slice(0, 10))}… (guardado)` : 'copie-o do painel do trigger API'}" /></label>
            <label class="full">Token<input id="claudeToken" type="password" autocomplete="new-password" placeholder="${link.ready ? 'guardado; cole outro para o trocar' : 'só aparece uma vez em claude.ai'}" />
              <small class="field-help">Fica cifrado no servidor e não volta a ser mostrado.</small></label>
          </div>
          <button type="button" class="btn tiny" data-claude="save">Guardar</button>
          ${link.ready ? '<button type="button" class="btn tiny ghost" data-claude="remove">Desligar</button>' : ''}</li>
        <li><strong>Preparar o repositório</strong> ${mark(link.mcp)} — escreve o endereço da plataforma no <code>.mcp.json</code>, sem chave.
          ${link.mcp ? '' : '<br><button type="button" class="btn tiny" data-claude="mcp">Preparar</button>'}</li>
        <li><strong>Dar a chave à sessão</strong> ${mark(link.connection.state === 'ok')}: em claude.ai, no ambiente da tarefa agendada:
          <ul>
            <li><em>Network access</em> → junte este domínio aos permitidos: ${copyField('claudeDomain', window.location.hostname, 'Domínio a permitir')}</li>
            <li><em>Network secrets → Add secret</em>, tipo <strong>Bearer</strong>, para o mesmo domínio, com uma chave:
              ${state.newKey ? `${copyField('claudeNewKey', state.newKey, 'Chave nova')}<small class="field-help">Só aparece agora. Cole-a em claude.ai e feche esta página; revoga-se em Conta → Claude.</small>` : '<br><button type="button" class="btn tiny" data-claude="key">Criar chave para as sessões</button>'}</li>
          </ul></li>
      </ol>`;
  }

  function connectionMarkup() {
    const link = state.link;
    if (state.error) return `<p class="claude-note is-failed">${esc(state.error)}</p>`;
    if (!link) return '<p class="muted-text">A ler a ligação…</p>';
    if (!link.github) return '<p class="claude-note">As sessões só trabalham em repositórios do GitHub. Ligue um em Definições do projecto → Repositório.</p>';
    const { state: now, message, at, url } = link.connection;
    const open = state.setup || now === 'off';
    return `
      <div class="claude-note is-${esc(now)}">
        <p>${badge(link.connection)} ${esc(message)}</p>
        ${at || url ? `<p class="ios-footnote">${at ? `${now === 'ok' ? 'Confirmado' : 'Último teste'} ${esc(window.IosKit.ago(at))}` : ''}${url ? ` · <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">abrir a sessão</a>` : ''}</p>` : ''}
        <div class="st-inline">
          ${link.ready ? `<button type="button" class="btn ${now === 'ok' ? '' : 'primary'}" data-claude="test" ${state.busy || now === 'testing' ? 'disabled' : ''} title="Abre uma sessão que só responde à plataforma">${now === 'testing' ? 'À espera da sessão…' : now === 'untested' ? 'Testar a ligação' : 'Testar de novo'}</button>` : ''}
          ${now === 'off' ? '' : `<button type="button" class="btn ghost" data-claude="setup" aria-expanded="${open}">${open ? 'Esconder os passos' : 'Ver os passos da ligação'}</button>`}
        </div>
      </div>
      ${open ? setupMarkup(link) : ''}`;
  }

  function paintConnection() {
    const host = document.getElementById('claudeConnection');
    if (!host) return;
    // What is being pasted in stays in.
    if (host.contains(document.activeElement) && document.activeElement.matches('input')) return;
    const projects = window.state?.projects || [];
    host.innerHTML = projects.length ? `
      <div class="ios-list">${projects.map((project) => `
        <button type="button" class="ios-row ${project.id === state.projectId ? 'is-selected' : ''}" data-claude-project="${esc(project.id)}" aria-expanded="${project.id === state.projectId}">
          <span class="ios-row-main"><span class="ios-row-title">${esc(project.name)}</span></span>
          ${badge(state.connections[project.id])}
          ${window.IosKit.icon(project.id === state.projectId ? 'chevronDown' : 'chevron', 14, 'ios-chevron')}
        </button>
        ${project.id === state.projectId ? `<div class="claude-detail">${connectionMarkup()}</div>` : ''}`).join('')}</div>` : '<p class="muted-text">Ainda não há projectos.</p>';
  }

  function take(link) {
    state.link = { ...state.link, ...link };
    state.connections[state.projectId] = state.link.connection;
    window.TaskResolve?.forgetLink(state.projectId);
  }

  /** The project's connection; while a test runs, asked again until the session answers. */
  async function loadLink({ quiet = false } = {}) {
    clearTimeout(timer);
    const id = state.projectId;
    if (!id) return;
    if (!quiet) { state.link = null; state.error = ''; paintConnection(); }
    try {
      const link = await api(base());
      if (id !== state.projectId) return;
      const was = state.link?.connection.state;
      take(link);
      if (was === 'testing' && link.connection.state === 'ok') toast('Ligação provada. Pode carregar em «Começar» nas tarefas.');
    } catch (error) { if (id === state.projectId && !quiet) state.error = error.message; }
    paintConnection();
    if (state.link?.connection.state === 'testing') timer = setTimeout(() => { if (document.getElementById('claudeConnection')?.offsetParent) loadLink({ quiet: true }); }, 5000);
  }

  async function act(what) {
    if (what === 'setup') { state.setup = !state.setup; paintConnection(); return; }
    if (what === 'copy') { await navigator.clipboard?.writeText(state.link.instructions); toast('Copiado.'); return; }
    if (what === 'key' || what === 'serverKey') {
      const project = (window.state?.projects || []).find((entry) => entry.id === state.projectId);
      try {
        const key = await makeKey(what === 'key' ? `Sessões · ${project?.name || state.projectId}` : 'Claude noutro computador');
        if (what === 'key') { state.newKey = key; paintConnection(); } else { state.serverKey = key; paintElsewhere(); }
      } catch (error) { toast(error.message, 'error'); }
      return;
    }
    if (what === 'remove' && !window.confirm('Desligar as sessões do Claude deste projecto? As que já estão abertas continuam.')) return;
    state.busy = true;
    try {
      if (what === 'save') {
        take(await api(base(), { method: 'PUT', body: { url: document.getElementById('claudeUrl').value.trim(), token: document.getElementById('claudeToken').value.trim() } }));
        state.setup = true;
        toast('Guardado. Faça os passos que faltam e teste a ligação.');
      } else if (what === 'remove') await api(base(), { method: 'DELETE' });
      else if (what === 'mcp') { await api(`${base()}/mcp`, { method: 'POST', body: {} }); toast('.mcp.json escrito no ramo principal.'); }
      else if (what === 'test') { take(await api(`${base()}/test`, { method: 'POST', body: {} })); state.setup = false; }
    } catch (error) { toast(error.message, 'error'); }
    state.busy = false;
    document.activeElement?.blur?.();
    await loadLink({ quiet: true });
  }

  /* ------------------------------------------------------------ tools and other Claudes */

  function paintTools() {
    const host = document.getElementById('claudeTools');
    if (!host) return;
    host.innerHTML = state.tools.length ? `<div class="ios-list">${state.tools.map((tool) => `
      <div class="ios-row">
        <span class="ios-row-main"><span class="ios-row-title"><code>${esc(tool.name)}</code> ${window.IosKit.badge(tool.readOnly ? 'gray' : 'amber', tool.readOnly ? 'lê' : 'muda')}</span><span class="ios-row-sub">${esc(tool.description.split(/(?<=[.:])\s/)[0].replace(/:$/, '.'))}</span></span>
        <label class="checkline" ${tool.core ? 'title="Faz parte do caminho de uma tarefa"' : ''}><input type="checkbox" data-claude-tool="${esc(tool.name)}" ${tool.on ? 'checked' : ''} ${tool.core ? 'disabled' : ''} aria-label="${esc(tool.name)}" /> ${tool.core ? 'sempre' : 'ligada'}</label>
      </div>`).join('')}</div>` : '<p class="muted-text">A ler as ferramentas…</p>';
  }

  function paintElsewhere() {
    const host = document.getElementById('claudeElsewhere');
    if (!host) return;
    const key = state.serverKey || 'ylk_…';
    host.innerHTML = `
      <div class="claude-detail">
        <p>Endereço do MCP</p>${copyField('claudeMcpUrl', mcpUrl(), 'Endereço do MCP')}
        <p class="mt-8">Num terminal com o Claude Code (computador ou servidor), uma vez:</p>
        ${copyField('claudeAddCmd', `claude mcp add --transport http --scope user yourlab ${mcpUrl()} --header "Authorization: Bearer ${key}"`, 'Comando para ligar')}
        ${state.serverKey ? '<small class="field-help">A chave vai no comando e só aparece agora. Revoga-se em Conta → Claude.</small>' : '<button type="button" class="btn tiny mt-8" data-claude="serverKey">Criar uma chave e pô-la no comando</button>'}
        <p class="ios-footnote mt-8">Depois, no terminal: <code>claude mcp list</code> mostra <em>yourlab</em> ligado, e pode pedir, por exemplo, «resolve a fila do Claude do projecto X».</p>
      </div>`;
  }

  async function loadTools() {
    try { state.tools = (await api('/mcp-tools')).tools; } catch (error) { toast(error.message, 'error'); }
    paintTools();
  }

  async function toggleTool(name, on) {
    const disabled = state.tools.filter((tool) => (tool.name === name ? !on : !tool.on)).map((tool) => tool.name);
    try {
      state.tools = (await api('/mcp-tools', { method: 'PUT', body: { disabled } })).tools;
      toast(on ? `${name} ligada.` : `${name} desligada: nenhum Claude a vê.`);
    } catch (error) { toast(error.message, 'error'); }
    paintTools();
  }

  /* ------------------------------------------------------------ instructions */

  function promptMarkup(prompt) {
    const open = state.open === prompt.id;
    const active = prompt.versions.find((version) => version.id === prompt.active) || prompt.versions[0];
    const row = `
      <button type="button" class="ios-row" data-claude-prompt="${open ? '' : esc(prompt.id)}" aria-expanded="${open}">
        <span class="ios-row-main"><span class="ios-row-title">${esc(prompt.label)}</span><span class="ios-row-sub">${esc(prompt.when)}${prompt.active === 'base' ? '' : ` · versão ${esc(prompt.active.slice(1))}`}</span></span>
        ${window.IosKit.icon(open ? 'chevronDown' : 'chevron', 14, 'ios-chevron')}
      </button>`;
    if (!open) return row;
    return `${row}
      <div class="claude-detail">
        <textarea class="ios-editor-text claude-prompt" id="claudePromptBody" aria-label="${esc(prompt.label)}" spellcheck="false">${esc(active.body)}</textarea>
        <div class="st-inline">
          <input class="ios-input" id="claudePromptNote" placeholder="O que mudou e porquê (opcional)" aria-label="O que mudou e porquê" />
          <button type="button" class="btn primary" data-claude-save="${esc(prompt.id)}">Guardar</button>
        </div>
        ${prompt.versions.length > 1 ? `
          <details><summary>Versões anteriores · ${prompt.versions.length - 1}</summary>
            ${[...prompt.versions].reverse().filter((version) => version.id !== prompt.active).map((version) => `
              <div class="claude-version"><p><strong>${version.id === 'base' ? 'Original' : `Versão ${esc(version.id.slice(1))}`}</strong>${version.createdAt ? ` · ${esc(window.IosKit.ago(version.createdAt))}` : ''}${version.note && version.id !== 'base' ? ` · ${esc(version.note)}` : ''}
                <button type="button" class="btn tiny" data-claude-use="${esc(prompt.id)}|${esc(version.id)}">Usar esta</button></p>
                <pre class="ios-code">${esc(version.body)}</pre></div>`).join('')}
          </details>` : ''}
      </div>`;
  }

  function paintPrompts() {
    const host = document.getElementById('claudePrompts');
    if (host) host.innerHTML = state.prompts.length ? `<div class="ios-list">${state.prompts.map(promptMarkup).join('')}</div>` : '<p class="muted-text">A ler as instruções…</p>';
  }

  const edited = () => {
    const prompt = state.prompts.find((entry) => entry.id === state.open);
    const box = document.getElementById('claudePromptBody');
    return Boolean(prompt && box && box.value !== prompt.versions.find((version) => version.id === prompt.active)?.body);
  };

  async function savePrompt(id, route, body, message) {
    try {
      const { pack } = await api(`/prompt-packs/${encodeURIComponent(id)}/${route}`, { method: 'POST', body });
      state.prompts = state.prompts.map((entry) => (entry.id === id ? pack : entry));
      paintPrompts();
      toast(message);
    } catch (error) { toast(error.message, 'error'); }
  }

  /* ------------------------------------------------------------ the page */

  document.addEventListener('click', (event) => {
    if (!event.target?.closest?.('#claudePage')) return;
    const data = (name) => event.target.closest(`[data-${name}]`)?.dataset[name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())];
    const project = data('claude-project');
    if (project) { state.projectId = project === state.projectId ? '' : project; state.setup = false; state.newKey = ''; paintConnection(); loadLink(); return; }
    const copy = data('claude-copy');
    if (copy) { navigator.clipboard?.writeText(document.getElementById(copy)?.value || ''); toast('Copiado.'); return; }
    if (data('claude')) { act(data('claude')); return; }
    const prompt = data('claude-prompt');
    if (prompt !== undefined) {
      if (edited() && !window.confirm('Há alterações por guardar nestas instruções. Sair sem guardar?')) return;
      state.open = prompt; paintPrompts(); return;
    }
    if (data('claude-save')) {
      if (!edited()) { toast('Ainda não mudou nada.', 'error'); return; }
      savePrompt(data('claude-save'), 'versions', { body: document.getElementById('claudePromptBody').value, note: document.getElementById('claudePromptNote').value }, 'Guardado. Vale a partir da próxima sessão.');
    } else if (data('claude-use')) {
      const [id, version] = data('claude-use').split('|');
      savePrompt(id, 'activate', { version }, 'Esta versão vale a partir da próxima sessão.');
    }
  });

  document.addEventListener('change', (event) => {
    const box = event.target?.closest?.('#claudePage [data-claude-tool]');
    if (box) toggleTool(box.dataset.claudeTool, box.checked);
  });

  async function render() {
    if (window.isSuperAdmin?.() !== true) {
      const page = document.getElementById('claudePage');
      if (page) page.innerHTML = '<p class="muted-text">Só um administrador configura o Claude.</p>';
      return;
    }
    if (!state.projectId) state.projectId = window.state?.selectedProject?.id || '';
    paintConnection();
    if (!edited()) paintPrompts();
    paintElsewhere();
    if (!state.tools.length) loadTools(); else paintTools();
    const [links, prompts] = await Promise.all([api('/claude-connections').catch(() => null), state.prompts.length ? null : api('/claude-prompts').catch(() => null), loadLink({ quiet: Boolean(state.link) })]);
    if (links) state.connections = links.connections;
    if (prompts) { state.prompts = prompts.prompts; paintPrompts(); }
    paintConnection();
  }

  /** From a task: the page, on that project. */
  function open(projectId) {
    if (projectId !== state.projectId) { state.projectId = projectId; state.link = null; }
    window.switchToTab?.('agentes');
  }

  window.AgentsAdminUI = { render, open };
}());
