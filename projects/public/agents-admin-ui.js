/**
 * The Claude page: whether each project's sessions really reach the platform, the
 * instructions that go to Claude, which MCP tools any Claude gets, and how to connect another
 * Claude (a laptop, the server) to the same MCP. Nothing else: what a session does is seen on
 * its task (task-resolve.js). Setup, step by step: docs/claude-sessions-setup.md.
 */
(function initClaudePage() {
  const state = { connections: {}, projectId: '', link: null, setup: false, prompts: [], open: '', busy: false, error: '', tools: [], newKey: '', serverKey: '', preview: null, server: null };
  let timer = 0;

  const api = (path, options) => window.apiRequest(path, options);
  const esc = (value) => window.IosKit.escapeHtml(value);
  const base = () => `/${encodeURIComponent(state.projectId)}/claude-sessions`;
  const toast = (message, kind = 'ok') => window.showToast?.(message, kind);

  const WORD = { off: ['gray', 'Por ligar'], untested: ['amber', 'Por testar'], testing: ['amber', 'A testar…'], ok: ['green', 'Ligado'], partial: ['amber', 'Sem as skills'], failed: ['red', 'Não chega'] };
  const badge = (connection) => window.IosKit.badge(...(WORD[connection?.state] || WORD.off));
  const mcpUrl = () => `${window.location.origin}/api/projects/mcp`;
  const copyField = (id, value, label) => `<div class="st-inline"><input class="ios-input" id="${id}" value="${esc(value)}" readonly aria-label="${esc(label)}" /><button type="button" class="btn tiny" data-claude-copy="${id}">Copiar</button></div>`;

  /** A key is shown once: here, right after it is made, and never again. */
  async function makeKey(label) {
    const { key } = await api('/auth/access-keys', { method: 'POST', body: { label } });
    return key;
  }

  /* ------------------------------------------------------------ connection */

  /** Three steps, in the order they are done: here, at claude.ai (one form, top to bottom), here. */
  function setupMarkup(link) {
    const mark = (ok) => window.IosKit.badge(ok ? 'green' : 'gray', ok ? 'feito' : 'por fazer');
    const host = window.location.hostname;
    return `
      <ol class="claude-steps">
        <li><strong>Preparar o repositório</strong> ${mark(link.mcp)}
          <p class="ios-footnote">Escreve em <code>${esc(link.repository)}</code> o <code>.mcp.json</code> (o endereço da plataforma, sem chave) e as skills yourlab em <code>.claude/skills/</code>: é de lá que a sessão na nuvem as lê. Volte a carregar quando as skills tiverem versão nova.</p>
          ${link.mcp ? '' : '<button type="button" class="btn tiny primary" data-claude="mcp">Preparar o repositório</button>'}</li>

        <li><strong>Em <a href="https://claude.ai/code/routines" target="_blank" rel="noopener noreferrer">claude.ai/code/routines</a>, criar uma tarefa agendada</strong>, com a conta que paga o uso. Preencha, de cima para baixo:
          <ol type="a">
            <li><em>Repositório</em>: só <code>${esc(link.repository)}</code>. Com a <a href="https://github.com/apps/claude" target="_blank" rel="noopener noreferrer">app do Claude no GitHub</a> instalada nele.</li>
            <li><em>Instruções</em>: cole isto, uma só vez.
              <textarea class="claude-instructions" id="claudeInstructions" rows="5" readonly aria-label="Instruções para a tarefa agendada">${esc(link.instructions)}</textarea>
              <button type="button" class="btn tiny" data-claude-copy="claudeInstructions">Copiar</button></li>
            <li><em>Ambiente → Network access</em>: <strong>Limited</strong>, e em <em>Allowed domains</em> junte ${copyField('claudeDomain', host, 'Domínio a permitir')}</li>
            <li><em>Ambiente → Network secrets → Add secret</em>: tipo <strong>Bearer</strong>, <em>Allowed websites</em> o mesmo domínio, e como valor uma chave:
              ${state.newKey ? `${copyField('claudeNewKey', state.newKey, 'Chave nova')}<small class="field-help">Só aparece agora. Revoga-se em Conta → Claude.</small>` : '<br><button type="button" class="btn tiny" data-claude="key">Criar a chave</button>'}</li>
            <li><em>Trigger → + → API</em>: copie o <strong>Fire URL</strong> e carregue em <strong>Generate token</strong>.</li>
          </ol></li>

        <li><strong>Colar aqui e testar</strong> ${mark(link.ready)}
          <div class="form-grid compact mt-8">
            <label class="full">Fire URL<input id="claudeUrl" autocomplete="off" placeholder="${link.ready ? `${esc(link.trigger.slice(0, 10))}… (guardado)` : 'https://api.anthropic.com/v1/claude_code/routines/trig_…/fire'}" /></label>
            <label class="full">Token do trigger<input id="claudeToken" type="password" autocomplete="new-password" placeholder="${link.ready ? 'guardado; cole outro para o trocar' : 'o de «Generate token» em claude.ai'}" />
              <small class="field-help">O de <em>Generate token</em> na tarefa agendada, não o de <code>claude setup-token</code> (esse é para «Servidor · aqui»).</small></label>
          </div>
          <button type="button" class="btn tiny primary" data-claude="save">${link.mcp ? 'Guardar e testar' : 'Guardar'}</button>
          ${link.ready ? '<button type="button" class="btn tiny ghost" data-claude="remove">Desligar</button>' : ''}
          <p class="ios-footnote">O teste abre uma sessão que só responde à plataforma: um ou dois minutos. Se falhar, a sessão diz qual destes passos falta.</p></li>
      </ol>`;
  }

  /* ------------------------------------------------------------ how a session runs */

  const MODEL_WORD = { '': 'Predefinido do Claude Code', fable: 'Fable — o mais capaz', opus: 'Opus', sonnet: 'Sonnet — mais rápido', haiku: 'Haiku — o mais barato' };
  const EFFORT_WORD = { '': 'Predefinido', low: 'Baixo', medium: 'Médio', high: 'Alto', xhigh: 'Muito alto', max: 'Máximo' };
  const options = (words, value) => Object.entries(words).map(([key, label]) => `<option value="${esc(key)}" ${key === value ? 'selected' : ''}>${esc(label)}</option>`).join('');

  /** Servidor: the project's model, effort, turns and time limit, used from the next «Começar». */
  function runMarkup(local) {
    const run = state.link?.run || { model: '', effort: '', turns: 80, minutes: 30 };
    if (!local) return `<p class="ios-footnote claude-run-cloud">Na nuvem, o modelo e os limites são os da tarefa agendada: mudam-se em <a href="https://claude.ai/code/routines" target="_blank" rel="noopener noreferrer">claude.ai/code/routines</a>.</p>`;
    return `
      <section class="claude-run" aria-labelledby="claudeRunTitle">
        <h3 class="av-label" id="claudeRunTitle">Como corre cada sessão</h3>
        <div class="form-grid compact">
          <label>Modelo<select class="ios-input" id="claudeRunModel">${options(MODEL_WORD, run.model)}</select></label>
          <label>Esforço<select class="ios-input" id="claudeRunEffort">${options(EFFORT_WORD, run.effort)}</select></label>
          <label>Voltas, no máximo<input class="ios-input" id="claudeRunTurns" type="number" min="10" max="200" step="5" value="${esc(run.turns)}" inputmode="numeric" />
            <small class="field-help">Cada ferramenta que o Claude usa é uma volta. 10 a 200.</small></label>
          <label>Minutos, no máximo<input class="ios-input" id="claudeRunMinutes" type="number" min="5" max="60" step="5" value="${esc(run.minutes)}" inputmode="numeric" />
            <small class="field-help">Passado isto, a sessão pára. 5 a 60.</small></label>
        </div>
        <div class="st-inline">
          <button type="button" class="btn tiny primary" data-claude="run" ${state.busy ? 'disabled' : ''}>Guardar</button>
          <span class="ios-footnote">Vale a partir do próximo «Começar» deste projecto. Cada sessão guarda como correu.</span>
        </div>
      </section>`;
  }

  function connectionMarkup() {
    const link = state.link;
    if (state.error) return `<p class="claude-note is-failed">${esc(state.error)}</p>`;
    if (!link) return '<p class="muted-text">A ler a ligação…</p>';
    if (!link.github) return '<p class="claude-note">As sessões só trabalham em repositórios do GitHub. Ligue um em Definições do projecto → Repositório.</p>';
    const { state: now, message, at, url } = link.connection;
    // «Servidor · aqui» picked before the server has its login: the login form, here, instead of an error.
    const mode = state.pickLocal ? 'local' : (link.mode || 'cloud');
    const local = mode === 'local';
    const open = !local && (state.setup || now === 'off' || !link.mcp);
    const modes = `
      <p class="ios-footnote">Onde corre o Claude deste projecto?${link.skills ? ` · skills yourlab ${esc(link.skills.version)} (${esc(link.skills.commit)})${mode === 'cloud' ? (link.skills.inRepository ? ' · no repositório ✓' : ' · no repositório: desactualizadas (actualizam-se ao «Começar»)') : ''}` : ''}</p>
      <div class="st-inline claude-modes" role="group" aria-label="Onde correm as tarefas">
        <button type="button" class="btn tiny ${mode === 'cloud' ? 'primary' : 'ghost'}" data-claude-mode="cloud" aria-pressed="${mode === 'cloud'}">Nuvem · claude.ai</button>
        <button type="button" class="btn tiny ${local ? 'primary' : 'ghost'}" data-claude-mode="local" aria-pressed="${local}">Servidor · aqui</button>
        <button type="button" class="btn tiny ghost" data-claude="preview" aria-expanded="${Boolean(state.preview)}">${state.preview ? 'Esconder o que o Claude recebe' : 'Ver o que o Claude recebe'}</button>
      </div>
      ${state.preview ? `<div class="claude-preview">${state.preview.sections.map((part, index) => `
        <details ${index === 1 ? 'open' : ''}><summary>${index + 1}. ${esc(part.title)}</summary><pre class="ios-code">${esc(part.text)}</pre></details>`).join('')}</div>` : ''}`;
    if (local && !state.server?.configured) return `${modes}${serverLoginMarkup()}`;
    return `${modes}
      ${local ? `<p class="ios-footnote">${window.IosKit.badge('green', 'Login do servidor guardado')} <button type="button" class="btn tiny ghost" data-claude="serverChange">Trocar o token</button></p>${state.serverChange ? serverLoginMarkup() : ''}` : ''}
      <div class="claude-note is-${esc(now)}">
        <p>${badge(link.connection)} ${esc(message)}</p>
        ${at || url ? `<p class="ios-footnote">${at ? `${now === 'ok' ? 'Confirmado' : 'Último teste'} ${esc(window.IosKit.ago(at))}` : ''}${url ? ` · <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">abrir a sessão</a>` : ''}</p>` : ''}
        <div class="st-inline">
          ${link.ready ? `<button type="button" class="btn ${now === 'ok' ? '' : 'primary'}" data-claude="test" ${state.busy || now === 'testing' || (!local && !link.mcp) ? 'disabled' : ''} title="${local ? 'Corre o Claude no servidor, só para responder à plataforma' : link.mcp ? 'Abre uma sessão que só responde à plataforma' : 'Prepare primeiro o repositório (passo 1)'}">${now === 'testing' ? 'À espera da sessão…' : now === 'untested' ? 'Testar a ligação' : 'Testar de novo'}</button>` : ''}
          ${now === 'testing' ? '<button type="button" class="btn ghost" data-claude="cancel">Cancelar</button>' : ''}
          ${now === 'off' || local ? '' : `<button type="button" class="btn ghost" data-claude="setup" aria-expanded="${open}">${open ? 'Esconder os passos' : 'Ver os passos da ligação'}</button>`}
        </div>
      </div>
      ${open ? setupMarkup(link) : ''}
      ${link.ready ? runMarkup(local) : ''}`;
  }

  function paintConnection() {
    const host = document.getElementById('claudeConnection');
    if (!host) return;
    // What is being pasted in stays in.
    if (host.contains(document.activeElement) && document.activeElement.matches('input, select')) return;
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
    if (what === 'serverChange') { state.serverChange = !state.serverChange; paintConnection(); return; }
    if (what === 'serverToken') {
      try {
        state.server = await api('/claude-runner', { method: 'PUT', body: { token: document.getElementById('claudeServerToken').value.trim() } });
        state.serverChange = false;
        if (state.link?.mode !== 'local') take(await api(`${base()}/mode`, { method: 'PUT', body: { mode: 'local' } }));
        state.pickLocal = false;
        document.activeElement?.blur?.();
        toast('Login do servidor guardado. A testar…');
        await act('test');
      } catch (error) { toast(error.message, 'error'); paintConnection(); }
      return;
    }
    if (what === 'run') {
      const value = (id) => document.getElementById(id)?.value ?? '';
      try {
        take(await api(`${base()}/run`, { method: 'PUT', body: { model: value('claudeRunModel'), effort: value('claudeRunEffort'), turns: Number(value('claudeRunTurns')), minutes: Number(value('claudeRunMinutes')) } }));
        document.activeElement?.blur?.();
        toast('Guardado. Vale a partir da próxima sessão.');
      } catch (error) { toast(error.message, 'error'); }
      paintConnection();
      return;
    }
    if (what === 'preview') {
      try { state.preview = state.preview ? null : await api(`/${encodeURIComponent(state.projectId)}/claude-preview`); } catch (error) { toast(error.message, 'error'); }
      paintConnection();
      return;
    }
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
        if (state.link.mcp) { take(await api(`${base()}/test`, { method: 'POST', body: {} })); state.setup = false; toast('Guardado. A sessão de teste está a abrir.'); } else { state.setup = true; toast('Guardado. Falta preparar o repositório (passo 1).'); }
      } else if (what === 'remove') await api(base(), { method: 'DELETE' });
      else if (what === 'mcp') { await api(`${base()}/mcp`, { method: 'POST', body: {} }); toast('.mcp.json e skills escritos no ramo principal.'); state.setup = true; }
      else if (what === 'cancel') take(await api(`${base()}/test/cancel`, { method: 'POST', body: {} }));
      else if (what === 'test') { take(await api(`${base()}/test`, { method: 'POST', body: {} })); state.setup = false; }
    } catch (error) { toast(error.message, 'error'); }
    state.busy = false;
    document.activeElement?.blur?.();
    await loadLink({ quiet: true });
  }

  /* ------------------------------------------------------------ the server's Claude login */

  /** Servidor mode's one setup: the login, shared by every project. Two steps, nothing else. */
  function serverLoginMarkup() {
    if (!state.server) return '<p class="muted-text">A ler…</p>';
    return `
      <ol class="claude-steps">
        <li><strong>No servidor, corra</strong> (com a conta Claude que paga):
          ${copyField('claudeSetupCmd', 'claude setup-token', 'Comando')}</li>
        <li><strong>Cole aqui o que ele mostra</strong> (começa por <code>sk-ant-oat01-</code>):
          <div class="st-inline"><input class="ios-input" id="claudeServerToken" type="password" autocomplete="new-password" placeholder="sk-ant-oat01-…" aria-label="Token do Claude do servidor" />
            <button type="button" class="btn tiny primary" data-claude="serverToken">Guardar e testar</button></div>
          <small class="field-help">Vale para todos os projectos. Fica cifrado. O primeiro teste prepara o contentor: uns minutos.</small></li>
      </ol>`;
  }

  async function loadServer() {
    try { state.server = await api('/claude-runner'); } catch (error) { state.server = null; toast(error.message, 'error'); }
    paintConnection();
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

  /* ------------------------------------------------------------ review reasons → eval cases */

  /** «Casos por avaliar»: what people said of Claude's work on the open project, by skill. */
  function paintCases() {
    const host = document.getElementById('claudeCases');
    if (!host) return;
    if (!state.projectId) { host.innerHTML = '<p class="muted-text">Abra um projecto em «Ligação, por projecto».</p>'; return; }
    if (!state.cases) { host.innerHTML = '<p class="muted-text">A ler…</p>'; return; }
    if (!state.cases.length) { host.innerHTML = '<p class="muted-text">Ainda ninguém pediu alterações nem rejeitou trabalho do Claude neste projecto.</p>'; return; }
    host.innerHTML = `<div class="ios-list">${state.cases.map((entry) => `
      <div class="ios-row">
        <span class="ios-row-main"><span class="ios-row-title">${esc(entry.reason)}</span>
          <span class="ios-row-sub">${esc(entry.skill)} · ${esc(entry.kind)} · ${esc(entry.title)}${entry.repeats > 1 ? ` · <strong>${entry.repeats}×</strong>` : ''}</span></span>
        <button type="button" class="btn tiny ${entry.repeats >= 3 ? 'primary' : 'ghost'}" data-claude-case="${esc(entry.taskId)}|${esc(entry.at)}">Fazer caso</button>
      </div>`).join('')}</div>`;
  }

  async function loadCases() {
    state.cases = null;
    paintCases();
    if (!state.projectId) return;
    try { state.cases = (await api(`/${encodeURIComponent(state.projectId)}/eval-candidates`)).candidates; } catch (error) { state.cases = []; toast(error.message, 'error'); }
    paintCases();
  }

  async function makeCase(value) {
    const [taskId, at] = value.split('|');
    try {
      const made = await api(`/${encodeURIComponent(state.projectId)}/work-items/${encodeURIComponent(taskId)}/eval-case`, { method: 'POST', body: { at } });
      toast('Caso proposto em yourlab-skills: o CI corre as avaliações.');
      if (made.url) window.open(made.url, '_blank', 'noopener');
    } catch (error) { toast(error.message, 'error'); }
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
        <p class="mt-8">As skills yourlab no mesmo Claude (o método e o formato de cada artefacto), uma vez:</p>
        ${copyField('claudeSkillsMarket', 'claude plugin marketplace add yourlabpt/yourlab-skills', 'Comando para juntar o marketplace')}
        ${copyField('claudeSkillsInstall', 'claude plugin install yourlab@yourlab-skills', 'Comando para instalar as skills')}
        <p class="ios-footnote mt-8">Sem acesso ao repositório yourlab-skills (é privado), use a cópia da plataforma: <code>claude plugin marketplace add &lt;pasta da plataforma&gt;/projects/vendor/yourlab-skills</code>. No claude.ai (chat), junte o plugin em claude.ai/customize/plugins. Sem as skills, o Claude usa <code>ler_skill</code> pelo MCP.</p>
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
      if (state.preview) { state.preview = null; paintConnection(); }
      toast(message);
    } catch (error) { toast(error.message, 'error'); }
  }

  /* ------------------------------------------------------------ the page */

  document.addEventListener('click', (event) => {
    if (!event.target?.closest?.('#claudePage')) return;
    const data = (name) => event.target.closest(`[data-${name}]`)?.dataset[name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())];
    const project = data('claude-project');
    const mode = data('claude-mode');
    if (mode === 'local' && !state.server?.configured) { state.pickLocal = true; paintConnection(); return; }
    if (mode) { state.pickLocal = false; api(`${base()}/mode`, { method: 'PUT', body: { mode } }).then((link) => { take(link); state.preview = null; paintConnection(); }, (error) => toast(error.message, 'error')); return; }
    if (project) { state.projectId = project === state.projectId ? '' : project; state.setup = false; state.newKey = ''; state.preview = null; paintConnection(); loadLink(); loadCases(); return; }
    const evalCase = data('claude-case');
    if (evalCase) { makeCase(evalCase); return; }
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
    loadCases();
    if (!state.tools.length) loadTools(); else paintTools();
    loadServer();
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
