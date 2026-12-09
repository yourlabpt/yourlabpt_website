/**
 * The studio: a diagram or a workflow, full page, edited by its parts.
 *
 * An Archify diagram (.json) is drawn by Archify itself (public/archify-view.js): its own
 * reader on the canvas, a tap on any part picks it, and the change is asked in a sentence —
 * Archify's way of editing. The AI's version is drawn by Archify with the changed parts
 * marked; Aceitar, then Guardar, runs the same impact and code proposals as any diagram.
 *
 * Every edit is a text edit (window.ArtefactEdit) on the same draft the Artefactos editor
 * keeps, so closing the studio loses nothing and «Guardar» is the same save — pull,
 * write, commit, push. The code is one tap away from each node: its folder, its files,
 * the map the imports draw, and a proposal that changes it when the drawing changes.
 */
(function initArtefactStudio() {
  const E = () => window.ArtefactEdit;
  const ws = () => window.WorkspaceUI.studio;
  function kit() { return window.IosKit; }
  function esc(value) { return kit().escapeHtml(value); }
  function icon(name, size = 18) { return kit().icon(name, size); }
  function api(path, options) { return window.apiRequest(`/${encodeURIComponent(ws().projectId())}${path}`, options); }

  const st = {
    open: false, path: '', kind: '', text: '', saved: '', history: [], tab: 'draw', selected: '',
    zoom: { k: 1, x: 0, y: 0 }, fitted: false, map: null, mapError: '', file: null,
    proposal: null, proposing: false, writing: false, saving: false, renderSeq: 0, sheet: false,
    consequences: null,
    // Archify's way of editing: tap a part, say what changes; the AI redraws it and the
    // changed parts are marked; Guardar then asks what else the change puts in doubt.
    part: null, change: null, after: null,
  };

  const A = () => window.ArchifyDiagram;
  const isArchify = () => st.kind === 'diagram' && /\.json$/.test(st.path);
  const isDiagram = () => st.kind === 'diagram';
  const parsed = () => (isArchify() ? A().asFlow(st.text) : E().parseFlowchart(st.text));
  const setLink = (text, id, path) => (isArchify() ? A().setLink(text, id, path) : E().setLink(text, id, path));
  const dirty = () => st.text !== st.saved;

  /* ------------------------------------------------------------ open, edit, save */

  function open(path) {
    const ctx = ws().context(path);
    if (!ctx) return;
    Object.assign(st, {
      open: true, path, kind: /^yourlab\/diagrams\/.+\.(mmd|json)$/.test(path) ? 'diagram' : 'workflow', text: ctx.text, saved: ctx.saved,
      history: [], tab: 'draw', selected: '', zoom: { k: 1, x: 0, y: 0 }, fitted: false, file: null,
      proposal: null, proposing: false, writing: false, saving: false, sheet: false, consequences: null,
      part: null, change: null, after: null,
    });
    document.body.classList.add('av-stage-open');
    document.addEventListener('keydown', keys, true);
    paint();
    loadMap();
  }

  function close() {
    if (!st.open) return;
    st.open = false;
    document.getElementById('artefactStudio')?.remove();
    document.body.classList.remove('av-stage-open');
    document.removeEventListener('keydown', keys, true);
    ws().refresh();
  }

  /** Every change goes through here: history, the shared draft, a repaint. */
  function edit(next, { keepSelection = true } = {}) {
    if (next === st.text) return;
    st.history.push(st.text);
    if (st.history.length > 100) st.history.shift();
    st.text = next;
    ws().setDraft(st.path, next === st.saved ? null : next);
    if (!keepSelection) st.selected = '';
    paint();
  }

  function undo() {
    const previous = st.history.pop();
    if (previous === undefined) return;
    st.text = previous;
    ws().setDraft(st.path, previous === st.saved ? null : previous);
    paint();
  }

  async function save() {
    if (!dirty() || st.saving) return;
    st.saving = true;
    paint();
    const diff = await ws().save(st.path, st.text);
    st.saving = false;
    if (diff !== null) {
      st.saved = st.text;
      st.history = [];
      // A saved change is the moment to see what it implies: the other artefacts it puts
      // in doubt and, for a drawing linked to code, the code. Proposals only, both at once.
      if (diff) {
        afterSave(diff);
        if (E().codeLinksOf(st.path, st.text).length) propose('', '', diff);
      }
    }
    paint();
  }

  /* ------------------------------------------------------------ tap, say, see the change */

  async function askChange(request) {
    if (st.change?.asking) return;
    const part = st.part ? (st.part.lines.join('\n') || st.part.text) : '';
    st.change = { request, asking: true, before: st.text };
    paint();
    try {
      const outcome = await api('/packs/edit_artefact', { method: 'POST', body: { path: st.path, request, part, draft: st.text } });
      if (!outcome.result?.file?.content) throw new Error(outcome.result?.summary || 'A IA não devolveu o diagrama.');
      const content = outcome.result.file.content;
      st.change = { request, before: st.text, outcome, content, marks: isArchify() ? A().changedIds(st.text, content) : E().changedWords(st.text, content) };
    } catch (error) {
      window.showToast?.(error.message, 'error');
      st.change = null;
    }
    paint();
  }

  function settleChange(accept) {
    const change = st.change;
    if (!change?.content) return;
    window.WorkspaceUI.reportOutcome(change.outcome?.runId, accept ? 'accepted' : 'discarded');
    st.change = null;
    st.part = null;
    // Accepted: the AI's decisions go with the next Guardar, onto the review task it leaves.
    if (accept) { ws().addDecisions?.(st.path, change.outcome?.result?.decisions); edit(change.content, { keepSelection: false }); } else paint();
  }

  async function afterSave(diff) {
    st.after = { diff, loading: true, outcome: null, drafts: {} };
    paint();
    try {
      st.after.outcome = await api('/packs/impact', { method: 'POST', body: { path: st.path, diff, taskId: ws().savedTaskId?.(st.path) || '' } });
    } catch (error) {
      st.after.error = error.message;
    }
    st.after.loading = false;
    paint();
  }

  /** A file the change put in doubt, rewritten by the AI as a draft the person reviews. */
  async function proposeForFile(filePath, why) {
    const after = st.after;
    if (!after || after.drafts[filePath]?.loading) return;
    after.drafts[filePath] = { loading: true };
    paint();
    const request = `${st.path} mudou e isto deixou de estar certo aqui: ${why}\nA mudança:\n${after.diff}`.slice(0, 1000);
    try {
      const outcome = await api('/packs/edit_artefact', { method: 'POST', body: { path: filePath, request } });
      after.drafts[filePath] = { outcome };
    } catch (error) {
      after.drafts[filePath] = { error: error.message };
    }
    paint();
  }

  function reviewDraft(filePath) {
    const draft = st.after?.drafts[filePath]?.outcome;
    if (!draft?.result?.file?.content) return;
    window.WorkspaceUI.reportOutcome(draft.runId, 'accepted');
    ws().setDraft(filePath, draft.result.file.content);
    close();
    ws().open(filePath);
  }

  function keys(event) {
    if (!st.open) return;
    const typing = event.target?.matches?.('input, textarea, select');
    if (event.key === 'Escape' && !typing) { event.stopPropagation(); if (st.selected) { st.selected = ''; paint(); } else close(); }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); save(); }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && !typing) { event.preventDefault(); undo(); }
    if ((event.key === 'Delete' || event.key === 'Backspace') && !typing && st.selected && isDiagram()) {
      event.preventDefault();
      edit(E().removeNode(st.text, st.selected), { keepSelection: false });
    }
  }

  /* ------------------------------------------------------------ the code side */

  async function loadMap(refresh = false) {
    if (st.map && !refresh) return;
    try {
      const response = await api(`/workspace/code-map${refresh ? '?refresh=1' : ''}`);
      st.map = response.map;
      st.mapError = '';
    } catch (error) {
      st.mapError = error.message;
    }
    if (st.open) paint();
  }

  function comparison() {
    return st.map && isDiagram() ? E().compareWithCode(parsed(), st.map.modules) : null;
  }

  function filesOf(path) {
    if (!st.map || !path) return [];
    return Object.entries(st.map.filesByModule || {})
      .flatMap(([, files]) => files)
      .filter((file) => file === path || file.startsWith(`${path}/`));
  }

  async function openFile(filePath) {
    st.file = { path: filePath, content: '', loading: true };
    paint();
    try {
      const response = await api(`/repository/file?path=${encodeURIComponent(filePath)}`);
      st.file = { path: filePath, content: response.content, truncated: response.truncated };
    } catch (error) {
      st.file = { path: filePath, content: '', error: error.message };
    }
    paint();
  }

  async function propose(nodeId, request, diff = '') {
    st.proposing = true;
    st.proposal = { nodeId, request };
    paint();
    try {
      const outcome = await api('/packs/code_from_artefact', {
        method: 'POST',
        body: { path: st.path, nodeId, request, diff, taskId: diff ? ws().savedTaskId?.(st.path) || '' : '' },
      });
      st.proposal = { nodeId, request, outcome };
    } catch (error) {
      window.showToast?.(error.message, 'error');
      st.proposal = null;
    } finally {
      st.proposing = false;
      paint();
    }
  }

  async function writeProposal() {
    const outcome = st.proposal?.outcome;
    if (!outcome?.result?.files?.length || st.writing) return;
    st.writing = true;
    paint();
    try {
      const response = await api('/repository/code-from-artefact', {
        method: 'POST',
        body: { path: st.path, nodeId: st.proposal.nodeId || '', files: outcome.result.files.map(({ path, content }) => ({ path, content })), taskId: outcome.taskId || '', decisions: outcome.result.decisions || [] },
      });
      const git = response.git;
      window.showToast?.(git?.pushed ? `Código escrito e enviado (${git.commit}).`
        : git?.committed ? `Código com commit ${git.commit}; ${git.message}`
          : `Código escrito em ${response.written.length} ficheiro(s).`, git?.committed && !git?.pushed ? 'warn' : 'ok');
      window.WorkspaceUI.reportOutcome(outcome.runId, 'accepted');
      st.consequences = { files: outcome.result.files.map(({ path, diff, content }) => ({ path, diff: diff || content.slice(0, 2000) })), check: null, checking: false };
      st.proposal = null;
      st.map = null;
      loadMap(true);
    } catch (error) {
      window.showToast?.(error.message, 'error');
    } finally {
      st.writing = false;
      paint();
    }
  }

  /* ------------------------------------------------------------ painting */

  function head() {
    const k = kit();
    const tabs = isDiagram()
      ? [['draw', 'Diagrama'], ['code', 'Código'], ['text', 'Texto']]
      : [['draw', 'Passos'], ['flow', 'Fluxo'], ['text', 'Texto']];
    const flow = isDiagram() ? parsed() : null;
    return `
      <header class="av-stage-head st-head">
        <button type="button" class="btn ios-round" data-st="close" aria-label="Fechar">${icon('close')}</button>
        <div class="av-stage-title">
          <p class="av-kicker">${isDiagram() ? 'Diagrama' : 'Workflow'} · estúdio</p>
          <h2>${esc(isDiagram() ? (flow.title || st.path.split('/').pop()) : (E().parseWorkflow(st.text).title || 'Workflow'))}</h2>
        </div>
        <div class="ios-segmented st-tabs" role="tablist">${tabs.map(([id, label]) => `
          <button type="button" class="ios-segment ${st.tab === id ? 'is-active' : ''}" data-st-tab="${id}">${label}</button>`).join('')}</div>
        <button type="button" class="btn ios-round" data-st="undo" ${st.history.length ? '' : 'disabled'} aria-label="Desfazer" title="Desfazer (⌘Z)">↶</button>
        ${dirty() ? k.badge('amber', 'não guardado') : ''}
        <button type="button" class="btn primary" data-st="save" ${dirty() && !st.saving ? '' : 'disabled'}>${st.saving ? 'A guardar…' : 'Guardar'}</button>
      </header>`;
  }

  function nodeInspector(flow, cmp) {
    const node = flow.nodes.find((entry) => entry.id === st.selected);
    if (!node) return '';
    const out = flow.edges.filter((edge) => edge.from === node.id);
    const incoming = flow.edges.filter((edge) => edge.to === node.id);
    const others = flow.nodes.filter((entry) => entry.id !== node.id);
    return `
      <div class="st-sheet-grip" aria-hidden="true"></div>
      <section class="st-block">
        <label class="st-field"><span>Nome</span><input class="ios-input" data-st-label value="${esc(node.label)}" /></label>
        <p class="st-id">id <code>${esc(node.id)}</code></p>
      </section>
      <section class="st-block">
        <h3 class="av-label">Ligações</h3>
        <div class="ios-list">
          ${out.map((edge) => `<div class="ios-row is-static"><span class="ios-row-main"><span class="ios-row-title">→ ${esc(flow.nodes.find((n) => n.id === edge.to)?.label || edge.to)}</span>${edge.label ? `<span class="ios-row-sub">${esc(edge.label)}</span>` : ''}</span><button type="button" class="btn tiny" data-st-unlink="${esc(edge.from)}|${esc(edge.to)}" aria-label="Remover ligação">×</button></div>`).join('')}
          ${incoming.map((edge) => `<div class="ios-row is-static"><span class="ios-row-main"><span class="ios-row-title">← ${esc(flow.nodes.find((n) => n.id === edge.from)?.label || edge.from)}</span>${edge.label ? `<span class="ios-row-sub">${esc(edge.label)}</span>` : ''}</span><button type="button" class="btn tiny" data-st-unlink="${esc(edge.from)}|${esc(edge.to)}" aria-label="Remover ligação">×</button></div>`).join('')}
          ${!out.length && !incoming.length ? '<p class="av-empty st-pad">Sem ligações.</p>' : ''}
        </div>
        <form class="st-inline" data-st-connect>
          <select class="ios-input" name="to">${others.map((entry) => `<option value="${esc(entry.id)}">${esc(entry.label)}</option>`).join('')}</select>
          <input class="ios-input" name="label" placeholder="texto (opcional)" />
          <button type="submit" class="btn" ${others.length ? '' : 'disabled'}>Ligar</button>
        </form>
        <form class="st-inline" data-st-child>
          <input class="ios-input" name="label" placeholder="Novo nó ligado a este" required />
          <button type="submit" class="btn">+ Nó</button>
        </form>
      </section>
      ${codeLinkBlock(node.id, cmp)}
      <section class="st-block">
        <button type="button" class="btn st-danger" data-st-remove>Apagar nó</button>
      </section>`;
  }

  /** «Código ligado» for one part: its folder, its files, and a code change asked in a sentence. */
  function codeLinkBlock(id, cmp) {
    const k = kit();
    const info = cmp?.nodes.find((entry) => entry.id === id);
    const link = parsed().links[id] || '';
    const files = filesOf(link);
    const modules = st.map?.modules || [];
    const proposalHere = st.proposal && (st.proposal.nodeId === id);
    return `
      <section class="st-block">
        <h3 class="av-label">Código ligado</h3>
        ${link ? `<p class="st-link">${info?.state === 'missing' ? k.badge('red', 'pasta não existe') : k.badge('green', 'ligado')} <code>${esc(link)}</code> <button type="button" class="btn tiny" data-st-setlink="">Desligar</button></p>` : `<p class="av-empty">${isArchify() ? 'Esta parte' : 'Este nó'} ainda não aponta para o código.</p>`}
        ${!link && info?.suggestion ? `<button type="button" class="btn tiny primary" data-st-setlink="${esc(info.suggestion)}">Ligar a ${esc(info.suggestion)}</button>` : ''}
        <form class="st-inline" data-st-linkform>
          <input class="ios-input" name="path" list="stModules" placeholder="pasta, ex.: src/auth" value="${esc(link)}" />
          <datalist id="stModules">${modules.map((entry) => `<option value="${esc(entry.name)}"></option>`).join('')}</datalist>
          <button type="submit" class="btn">Ligar</button>
        </form>
        ${files.length ? `<div class="ios-list st-files">${files.slice(0, 20).map((file) => `<button type="button" class="ios-row" data-st-file="${esc(file)}"><span class="ios-row-main"><span class="ios-row-title">${esc(file.split('/').pop())}</span><span class="ios-row-sub">${esc(file)}</span></span>${icon('chevron', 14)}</button>`).join('')}</div>` : ''}
        ${link ? `
          <form class="st-ask" data-st-propose>
            <textarea class="ios-input" name="request" placeholder="O que mudar no código ${isArchify() ? 'desta parte' : 'deste nó'} — ex.: acrescenta o envio de SMS">${esc(proposalHere ? st.proposal.request || '' : '')}</textarea>
            <button type="submit" class="btn primary" ${st.proposing ? 'disabled' : ''}>${st.proposing && proposalHere ? 'A preparar…' : `${icon('sparkle', 14)} Propor mudança no código`}</button>
          </form>` : ''}
        ${proposalHere ? proposalView() : ''}
      </section>`;
  }

  function proposalView() {
    const outcome = st.proposal?.outcome;
    if (!outcome) return '';
    const files = outcome.result?.files || [];
    return `
      <div class="st-proposal">
        <div class="av-ai-note">${icon('sparkle', 16)}<span><strong>Proposta · por rever.</strong> ${esc(outcome.result?.summary || '')}</span></div>
        ${window.ArtefactViews.decisionsBlock(outcome.result?.decisions)}
        ${window.ArtefactViews.promptFold(outcome)}
        ${files.length ? files.map((file) => `
          <details class="ios-fold" open>
            <summary class="ios-row"><span class="ios-row-main"><span class="ios-row-title">${esc(file.path)}</span></span></summary>
            <pre class="ios-code">${esc(file.diff || file.content)}</pre>
          </details>`).join('') : '<p class="av-empty">Sem alterações ao código.</p>'}
        ${outcome.dropped ? `<p class="ios-footnote">${outcome.dropped} ficheiro(s) fora das pastas ligadas foram recusados.</p>` : ''}
        <div class="ios-card-actions">
          ${files.length ? `<button type="button" class="btn primary" data-st="write-code" ${st.writing ? 'disabled' : ''}>${st.writing ? 'A escrever…' : 'Escrever, commit e push'}</button>` : ''}
          <button type="button" class="btn" data-st="drop-proposal">Descartar</button>
        </div>
      </div>`;
  }

  /**
   * After code was written: every other artefact linked to the folders that changed
   * (read from the files, no AI), and — on request — whether they still say the same.
   */
  function linkedArtefacts(paths) {
    const snap = ws().snapshot();
    if (!snap) return [];
    const covers = (link) => paths.some((filePath) => filePath === link || filePath.startsWith(`${link}/`));
    const out = [];
    for (const diagram of snap.diagrams || []) {
      const flow = diagram.format === 'archify' ? A().asFlow(diagram.source || '') : E().parseFlowchart(diagram.source || '');
      const nodes = Object.entries(flow.links).filter(([, link]) => covers(link))
        .map(([id]) => flow.nodes.find((node) => node.id === id)?.label || id);
      if (nodes.length) out.push({ path: diagram.file, title: diagram.title, detail: `nó(s): ${nodes.join(', ')}` });
    }
    for (const workflow of snap.workflows || []) {
      const code = E().parseWorkflow(workflow.text || '').code.filter(covers);
      if (code.length) out.push({ path: workflow.file, title: workflow.title, detail: `ligado a ${code.join(', ')}` });
    }
    return out;
  }

  async function checkConsequences() {
    const c = st.consequences;
    if (!c || c.checking) return;
    c.checking = true;
    paint();
    try {
      c.check = await api('/packs/sync_back', { method: 'POST', body: { changes: c.files.slice(0, 4) } });
    } catch (error) {
      window.showToast?.(error.message, 'error');
    } finally {
      c.checking = false;
      paint();
    }
  }

  function consequencesCard() {
    const c = st.consequences;
    if (!c) return '';
    const linked = linkedArtefacts(c.files.map((file) => file.path)).filter((entry) => entry.path !== st.path);
    const proposals = c.check?.result?.proposals || [];
    return `
      <section class="st-block st-consequences">
        <h3 class="av-label">Consequências do código escrito</h3>
        <p class="ios-footnote">${c.files.map((file) => `<code>${esc(file.path)}</code>`).join(', ')}</p>
        <div class="ios-list">
          ${linked.length ? linked.map((entry) => `
            <button type="button" class="ios-row" data-st-open="${esc(entry.path)}">
              <span class="ios-row-main"><span class="ios-row-title">${esc(entry.title)}</span><span class="ios-row-sub">${esc(entry.detail)}</span></span>
              ${icon('chevron', 14)}
            </button>`).join('') : '<p class="av-empty st-pad">Nenhum outro artefacto está ligado a estas pastas.</p>'}
        </div>
        ${c.check ? `
          ${window.ArtefactViews.promptFold(c.check)}
          ${proposals.length ? `<div class="ios-list">${proposals.map((entry) => `
            <button type="button" class="ios-row" data-st-open="${esc(entry.path)}">
              <span class="ios-row-main"><span class="ios-row-title">${esc(entry.path)}</span><span class="ios-row-sub ios-wrap">${esc(entry.suggestion || entry.why || '')}</span></span>
              ${icon('chevron', 14)}
            </button>`).join('')}</div>` : `<p class="av-empty">${esc(c.check.result?.summary || 'Os artefactos continuam a dizer o que o código faz.')}</p>`}` : ''}
        <div class="ios-card-actions">
          ${c.check ? '' : `<button type="button" class="btn primary" data-st="check-consequences" ${c.checking ? 'disabled' : ''}>${c.checking ? 'A comparar…' : `${icon('sparkle', 14)} Os artefactos ainda dizem o mesmo?`}</button>`}
          <button type="button" class="btn" data-st="drop-consequences">Fechar</button>
        </div>
      </section>`;
  }

  /** After a save of a linked drawing: bring the code along, or not — and its answer. */
  function pendingCard() {
    if (st.proposal && !st.proposal.nodeId && !st.proposal.pendingDiff) {
      return st.proposal.outcome ? proposalView() : (st.proposing ? '<p class="av-empty">A preparar a mudança no código…</p>' : '');
    }
    if (!st.proposal?.pendingDiff) return '';
    return `
      <div class="st-pending">
        <span>${isDiagram() ? 'O diagrama mudou' : 'O workflow mudou'} e está ligado ao código.</span>
        <button type="button" class="btn primary" data-st="propose-diff" ${st.proposing ? 'disabled' : ''}>${st.proposing ? 'A preparar…' : 'Propor a mudança no código'}</button>
        <button type="button" class="btn" data-st="drop-proposal">Agora não</button>
      </div>`;
  }

  /** «O que muda aqui?» — for the tapped part, or for the whole diagram. */
  function askBlock() {
    if (st.change?.content) return '';
    const part = st.part;
    return `
      <section class="st-block st-askchange">
        <h3 class="av-label">${part ? 'O que muda aqui?' : 'O que muda no diagrama?'}</h3>
        ${part ? `<p class="st-part">${icon('sparkle', 14)} <strong>${esc(part.text)}</strong>${part.lines.length && !isArchify() ? `<code>${esc(part.lines[0])}</code>` : ''}
          <button type="button" class="btn tiny" data-st="drop-part">Outra parte</button></p>` : '<p class="ios-footnote">Toque numa caixa, seta ou texto do diagrama, ou diga a mudança para o diagrama todo.</p>'}
        <form class="st-ask" data-st-askchange>
          <textarea class="ios-input" name="request" placeholder="${part ? 'Ex.: passa a guardar as sessões no Redis' : 'Ex.: junta o envio de emails por SMTP'}">${esc(st.change?.request || '')}</textarea>
          <button type="submit" class="btn primary" ${st.change?.asking ? 'disabled' : ''}>${st.change?.asking ? 'A redesenhar…' : `${icon('sparkle', 14)} Pedir à IA`}</button>
        </form>
      </section>`;
  }

  /**
   * What the AI's version changed, in words: each part or line added (+), changed (~) or
   * removed (−) — the same marks Archify draws in its change review — and any refusal.
   */
  function archifyChangeNote(change) {
    const review = A().review(change.before, change.content);
    const glyph = { added: '+', modified: '~', removed: '−' };
    return `
      ${review ? `<ul class="ax-change-list">${review.changes.slice(0, 14).map((item) => `<li class="ax-change is-${item.state}"><b>${glyph[item.state]}</b> <span>${esc(item.what)} <strong>${esc(item.label)}</strong>${item.from ? ` <em>(era «${esc(item.from)}»)</em>` : ''}${item.detail ? ` — ${esc(item.detail)}` : ''}</span></li>`).join('')}</ul>
      <p class="ios-footnote">No desenho: o que entra (+), muda (~) e sai (−, a tracejado); o resto fica esbatido.</p>` : '<p class="ios-footnote">A IA não mudou nada no desenho.</p>'}
      ${change.outcome.result.refused ? `<div class="av-archify-error"><strong>O Archify ainda recusa:</strong><pre>${esc(change.outcome.result.refused)}</pre></div>` : ''}
      ${change.outcome.result.repaired ? '<p class="ios-footnote">A primeira versão foi recusada pelo Archify e corrigida pela IA.</p>' : ''}`;
  }

  /** The AI's version, drawn on the canvas with the changed parts marked. */
  function changeCard() {
    const change = st.change;
    if (!change?.content) return '';
    return `
      <section class="st-block st-change">
        <div class="av-ai-note">${icon('sparkle', 16)}<span><strong>Proposta · marcada no desenho.</strong> ${esc(change.outcome.result.summary || '')}</span></div>
        ${isArchify() ? archifyChangeNote(change) : change.marks.filter((word) => !change.before.includes(word)).length ? `<p class="ios-footnote">Novo: ${change.marks.filter((word) => !change.before.includes(word)).slice(0, 8).map((word) => `<code>${esc(word)}</code>`).join(' ')}</p>` : ''}
        ${window.ArtefactViews.decisionsBlock(change.outcome.result.decisions)}
        ${window.ArtefactViews.promptFold(change.outcome)}
        <div class="ios-card-actions">
          <button type="button" class="btn primary" data-st="accept-change">Aceitar</button>
          <button type="button" class="btn" data-st="drop-change">Descartar</button>
        </div>
      </section>`;
  }

  /** After Guardar: what else the change puts in doubt, each with a proposal one tap away. */
  function afterCard() {
    const after = st.after;
    if (!after) return '';
    const result = after.outcome?.result;
    const docs = result?.artefacts || [];
    const areas = result?.codeAreas || [];
    const row = (entry) => {
      const draft = after.drafts[entry.path] || {};
      const file = draft.outcome?.result?.file;
      return `
        <div class="ios-row is-static st-impact-row">
          <span class="ios-row-main"><span class="ios-row-title">${esc(entry.path)}</span><span class="ios-row-sub ios-wrap">${esc(draft.outcome ? draft.outcome.result.summary || '' : entry.why)}</span></span>
          ${file ? `<button type="button" class="btn tiny primary" data-st-review="${esc(entry.path)}">Rever e guardar</button>`
            : `<button type="button" class="btn tiny" data-st-proposefor="${esc(entry.path)}" data-why="${esc(entry.why)}" ${draft.loading ? 'disabled' : ''}>${draft.loading ? 'A preparar…' : draft.error ? 'Tentar de novo' : 'Propor alteração'}</button>`}
        </div>`;
    };
    return `
      <section class="st-block st-after">
        <h3 class="av-label">O que esta mudança implica</h3>
        ${after.loading ? '<p class="av-empty">A ver os requisitos, as fases e o resto…</p>' : ''}
        ${after.error ? `<p class="av-empty">${esc(after.error)}</p>` : ''}
        ${result ? `
          <p class="ios-footnote">${esc(result.summary || '')}</p>
          ${docs.length ? `<div class="ios-list">${docs.map(row).join('')}</div>` : '<p class="av-empty st-pad">Nenhum outro artefacto fica em dúvida.</p>'}
          ${areas.length ? `<p class="ios-footnote">Código a rever: ${areas.map((entry) => `<code title="${esc(entry.why)}">${esc(entry.area)}</code>`).join(' ')}</p>` : ''}
          ${window.ArtefactViews.promptFold(after.outcome)}` : ''}
        <div class="ios-card-actions"><button type="button" class="btn" data-st="drop-after">Fechar</button></div>
      </section>`;
  }

  function diagramBody() {
    const flow = parsed();
    const cmp = comparison();
    if (st.tab === 'text') return textBody();
    if (st.tab === 'code') return codeBody(cmp);
    if (!flow.editable) {
      const partCode = isArchify() && st.selected && flow.nodes.some((node) => node.id === st.selected) ? codeLinkBlock(st.selected, cmp) : '';
      return `
        <div class="st-work">
          ${canvasMarkup(flow)}
          <aside class="st-inspector">${afterCard()}${consequencesCard()}${pendingCard()}${changeCard()}${askBlock()}${partCode}</aside>
        </div>
        ${st.file ? fileView() : ''}`;
    }
    const inspector = st.selected ? `${changeCard()}${askBlock()}${nodeInspector(flow, cmp)}` : `${changeCard()}${askBlock()}`;
    const legacy = st.selected ? '' : `
      <section class="st-block">
        <p class="av-empty">Toque num nó para o editar e ver o seu código.</p>
        <form class="st-inline" data-st-child>
          <input class="ios-input" name="label" placeholder="Nome do novo nó" required />
          <button type="submit" class="btn">+ Nó</button>
        </form>
        ${cmp ? `<p class="ios-footnote">${cmp.nodes.filter((n) => n.state === 'linked').length} de ${cmp.nodes.length} nós ligados ao código${cmp.undrawn.length ? ` · ${cmp.undrawn.length} módulo(s) do código sem nó (separador Código)` : ''}.</p>` : (st.mapError ? `<p class="ios-footnote">Mapa do código: ${esc(st.mapError)}</p>` : '<p class="ios-footnote">A ler o código…</p>')}
      </section>`;
    return `
      <div class="st-work">
        ${canvasMarkup(flow)}
        <aside class="st-inspector ${st.selected ? 'has-node' : ''}">${afterCard()}${consequencesCard()}${pendingCard()}${inspector}${legacy}</aside>
      </div>
      ${st.file ? fileView() : ''}`;
  }

  function canvasMarkup(flow) {
    // Archify's page brings its own zoom, search and export.
    if (isArchify()) return '<div class="st-canvas st-archify" data-st-canvas><div class="st-archify-host" data-st-archify></div></div>';
    return `
        <div class="st-canvas ${st.change?.content ? 'is-proposal' : ''}" data-st-canvas>
          <div class="st-stage" data-st-stagebox><p class="av-empty st-pad">A desenhar…</p></div>
          <p class="st-error" hidden></p>
          <div class="st-float">
            <button type="button" class="btn ios-round" data-st-zoom="out" aria-label="Reduzir">−</button>
            <button type="button" class="btn" data-st-zoom="fit">Ajustar</button>
            <button type="button" class="btn ios-round" data-st-zoom="in" aria-label="Ampliar">+</button>
            ${flow.editable && !st.change?.content ? `<button type="button" class="btn" data-st-dir title="Direcção">${flow.direction === 'LR' ? '↔' : '↕'}</button>` : ''}
          </div>
        </div>`;
  }

  function codeBody(cmp) {
    const k = kit();
    if (!st.map) return `<div class="st-scroll"><p class="av-empty st-pad">${st.mapError ? esc(st.mapError) : 'A ler o código…'}</p></div>`;
    const unlinked = cmp.nodes.filter((n) => n.state === 'unlinked');
    const missing = cmp.nodes.filter((n) => n.state === 'missing');
    const suggestions = unlinked.filter((n) => n.suggestion);
    return `
      <div class="st-work">
        ${isArchify() ? '<div class="st-canvas st-archify" data-st-canvas><div class="st-archify-host" data-st-archify-code></div></div>' : `
        <div class="st-canvas" data-st-canvas>
          <div class="st-stage" data-st-stagebox data-st-source="code"><p class="av-empty st-pad">A desenhar…</p></div>
          <div class="st-float">
            <button type="button" class="btn ios-round" data-st-zoom="out" aria-label="Reduzir">−</button>
            <button type="button" class="btn" data-st-zoom="fit">Ajustar</button>
            <button type="button" class="btn ios-round" data-st-zoom="in" aria-label="Ampliar">+</button>
          </div>
        </div>`}
        <aside class="st-inspector">
          <section class="st-block">
            <h3 class="av-label">O código, lido dos imports</h3>
            <p class="ios-footnote">${st.map.modules.length} módulos · ${st.map.edges.length} dependências · ${st.map.readFiles} ficheiros lidos${st.map.truncated ? ' (cortado)' : ''}. <button type="button" class="btn tiny" data-st="reload-map">Ler de novo</button></p>
          </section>
          <section class="st-block">
            <h3 class="av-label">No código, sem ${isArchify() ? 'parte' : 'nó'} · ${cmp.undrawn.length}</h3>
            ${cmp.undrawn.length ? `<div class="ios-list">${cmp.undrawn.map((name) => `<div class="ios-row is-static"><span class="ios-row-main"><span class="ios-row-title">${esc(name)}</span></span>${!isArchify() || A().canAddPart(st.text) ? `<button type="button" class="btn tiny" data-st-draw="${esc(name)}">Desenhar</button>` : ''}</div>`).join('')}</div>` : '<p class="av-empty">Todos os módulos estão no diagrama.</p>'}
          </section>
          <section class="st-block">
            <h3 class="av-label">${isArchify() ? 'Partes' : 'Nós'} sem código · ${unlinked.length}</h3>
            ${suggestions.length > 1 ? `<button type="button" class="btn tiny primary" data-st="link-all">Ligar as ${suggestions.length} sugestões</button>` : ''}
            ${unlinked.length ? `<div class="ios-list">${unlinked.map((n) => `<div class="ios-row is-static"><span class="ios-row-main"><span class="ios-row-title">${esc(n.label)}</span>${n.suggestion ? `<span class="ios-row-sub">parece ${esc(n.suggestion)}</span>` : ''}</span>${n.suggestion ? `<button type="button" class="btn tiny" data-st-linknode="${esc(n.id)}|${esc(n.suggestion)}">Ligar</button>` : `<button type="button" class="btn tiny" data-st-pick="${esc(n.id)}">Escolher</button>`}</div>`).join('')}</div>` : '<p class="av-empty">Todos os nós apontam para o código.</p>'}
          </section>
          ${missing.length ? `<section class="st-block"><h3 class="av-label">Ligados a pastas que não existem · ${missing.length}</h3><div class="ios-list">${missing.map((n) => `<div class="ios-row is-static"><span class="ios-row-main"><span class="ios-row-title">${esc(n.label)}</span><span class="ios-row-sub">${esc(n.path)}</span></span>${k.badge('red', 'em falta')}</div>`).join('')}</div></section>` : ''}
          <section class="st-block">
            <button type="button" class="btn" data-st="map-as-diagram">Criar um diagrama a partir do código</button>
          </section>
        </aside>
      </div>`;
  }

  function textBody() {
    const partsOnly = isDiagram() && !parsed().editable;
    return `
      <div class="st-scroll st-textwrap">
        ${partsOnly ? '<p class="ios-footnote">O estúdio edita por partes só os fluxogramas. Este tipo de diagrama edita-se aqui, em texto; a Vista mostra-o desenhado.</p>' : ''}
        <textarea class="ios-editor-text st-text" data-st-text spellcheck="false">${esc(st.text)}</textarea>
        <p class="ios-footnote">O ficheiro tal como fica no repositório. ⌘S guarda.</p>
      </div>`;
  }

  function workflowBody() {
    if (st.tab === 'text') return textBody();
    const flow = E().parseWorkflow(st.text);
    if (st.tab === 'flow') {
      return `
        <div class="st-work">
          <div class="st-canvas" data-st-canvas>
            <div class="st-stage" data-st-stagebox data-st-source="flow"><p class="av-empty st-pad">A desenhar…</p></div>
            <div class="st-float">
              <button type="button" class="btn ios-round" data-st-zoom="out">−</button>
              <button type="button" class="btn" data-st-zoom="fit">Ajustar</button>
              <button type="button" class="btn ios-round" data-st-zoom="in">+</button>
            </div>
          </div>
        </div>`;
    }
    const modules = st.map?.modules || [];
    const proposal = st.proposal && !st.proposal.nodeId ? st.proposal : null;
    return `
      <div class="st-scroll">
        <div class="st-steps-page">
          ${consequencesCard()}
          ${pendingCard()}
          <label class="st-field st-title"><span>Título</span><input class="ios-input" data-wf-title value="${esc(flow.title)}" /></label>
          <ol class="st-steps">${flow.steps.map((step, index) => `
            <li class="st-step">
              <span class="st-step-n">${index + 1}</span>
              <textarea class="ios-input st-step-text" data-wf-step="${index}" rows="2">${esc(step)}</textarea>
              <div class="st-step-tools">
                <button type="button" class="btn tiny" data-wf-move="${index}|-1" ${index ? '' : 'disabled'} aria-label="Subir">↑</button>
                <button type="button" class="btn tiny" data-wf-move="${index}|1" ${index < flow.steps.length - 1 ? '' : 'disabled'} aria-label="Descer">↓</button>
                <button type="button" class="btn tiny" data-wf-insert="${index}" aria-label="Passo a seguir">+</button>
                <button type="button" class="btn tiny" data-wf-delete="${index}" aria-label="Apagar passo">×</button>
              </div>
            </li>`).join('')}</ol>
          <button type="button" class="btn" data-wf-insert="${flow.steps.length - 1}">+ Passo</button>
          <section class="st-block">
            <h3 class="av-label">Código ligado</h3>
            <div class="av-chips">${flow.code.map((path) => `<span class="ios-chip">${esc(path)} <button type="button" class="st-chip-x" data-wf-uncode="${esc(path)}" aria-label="Desligar">×</button></span>`).join('') || '<span class="av-empty">Ainda sem pastas ligadas.</span>'}</div>
            <form class="st-inline" data-wf-code>
              <input class="ios-input" name="path" list="stModulesWf" placeholder="pasta, ex.: src/auth" />
              <datalist id="stModulesWf">${modules.map((entry) => `<option value="${esc(entry.name)}"></option>`).join('')}</datalist>
              <button type="submit" class="btn">Ligar</button>
            </form>
            ${flow.code.length ? `
              <form class="st-ask" data-st-propose>
                <textarea class="ios-input" name="request" placeholder="O que mudar no código para seguir este workflow">${esc(proposal?.request || '')}</textarea>
                <button type="submit" class="btn primary" ${st.proposing ? 'disabled' : ''}>${st.proposing ? 'A preparar…' : `${icon('sparkle', 14)} Propor mudança no código`}</button>
              </form>` : ''}
          </section>
        </div>
      </div>`;
  }

  function fileView() {
    return `
      <div class="st-file">
        <header class="st-file-head"><code>${esc(st.file.path)}</code><button type="button" class="btn ios-round" data-st="close-file" aria-label="Fechar">${icon('close', 16)}</button></header>
        ${st.file.loading ? '<p class="av-empty st-pad">A ler…</p>' : st.file.error ? `<p class="av-empty st-pad">${esc(st.file.error)}</p>` : `<pre class="ios-code st-file-code">${esc(st.file.content)}</pre>`}
      </div>`;
  }

  function paint() {
    if (!st.open) return;
    let host = document.getElementById('artefactStudio');
    if (!host) {
      host = document.createElement('div');
      host.id = 'artefactStudio';
      host.className = 'av-stage st-studio';
      host.setAttribute('role', 'dialog');
      host.setAttribute('aria-modal', 'true');
      document.body.appendChild(host);
    }
    // Keep the caret of whatever field was being typed in.
    const active = document.activeElement;
    const focusKey = active && host.contains(active) ? ['data-st-label', 'data-wf-title', 'data-wf-step', 'data-st-text'].find((attr) => active.hasAttribute(attr)) : '';
    const focusValue = focusKey ? active.getAttribute(focusKey) : '';
    const caret = focusKey ? [active.selectionStart, active.selectionEnd] : null;
    const scroll = host.querySelector('.st-inspector, .st-scroll')?.scrollTop || 0;
    const markup = `${head()}<div class="st-body">${isDiagram() ? diagramBody() : workflowBody()}</div>`;
    // Archify's page keeps its zoom and focus: on the same tab, everything around it is swapped instead.
    const kept = host.querySelector('[data-st-archify], [data-st-archify-code]');
    const sameCanvas = kept && ((st.tab === 'draw' && kept.matches('[data-st-archify]')) || (st.tab === 'code' && kept.matches('[data-st-archify-code]') && st.map));
    if (isArchify() && sameCanvas) {
      const next = document.createElement('div');
      next.innerHTML = markup;
      host.querySelector('.st-head')?.replaceWith(next.querySelector('.st-head'));
      const aside = next.querySelector('.st-inspector');
      if (aside) host.querySelector('.st-inspector')?.replaceWith(aside);
      host.querySelector('.st-file')?.remove();
      const file = next.querySelector('.st-file');
      if (file) host.querySelector('.st-body')?.appendChild(file);
      host.querySelector('.st-inspector')?.scrollTo?.(0, scroll);
      drawCanvas();
      return;
    }
    host.innerHTML = markup;
    host.querySelector('.st-inspector, .st-scroll')?.scrollTo?.(0, scroll);
    if (focusKey) {
      const again = host.querySelector(`[${focusKey}${focusValue ? `="${focusValue}"` : ''}]`);
      if (again) { again.focus(); if (caret && again.setSelectionRange) again.setSelectionRange(...caret); }
    }
    drawCanvas();
  }

  /* ------------------------------------------------------------ the canvas */

  /** Archify draws the diagram (or, on the Código tab, the code's modules) with its own reader. */
  function drawArchify() {
    const draw = document.querySelector('#artefactStudio [data-st-archify]');
    const code = document.querySelector('#artefactStudio [data-st-archify-code]');
    const host = draw || code;
    if (!host) return false;
    const content = code
      ? A().fromModules(st.map?.modules || [], 'O código, lido dos imports', (st.map?.edges || []).map((edge) => ({ from: edge.from, to: edge.to, label: edge.count > 1 ? `importa · ${edge.count}` : 'importa' })))
      // The AI's version is drawn as Archify's change review of it against the current text.
      : (st.change?.content ? A().review(st.change.before, st.change.content)?.text || st.change.content : st.text);
    const marks = [];
    const key = `${content}\u0000${marks.join(',')}`;
    if (host.dataset.key === key) return true;
    host.dataset.key = key;
    window.ArchifyView.mount(host, { projectId: ws().projectId(), path: st.path, content, marks, onPart: draw ? tapArchify : null, tall: true });
    return true;
  }

  async function drawCanvas() {
    if (isArchify() && drawArchify()) return;
    const box = document.querySelector('#artefactStudio [data-st-stagebox]');
    if (!box) return;
    const source = box.dataset.stSource === 'code' ? st.map?.mermaid
      : box.dataset.stSource === 'flow' ? window.ArtefactViews.flowchartFrom('', E().parseWorkflow(st.text).steps)
        : st.change?.content || st.text;
    if (!source) return;
    const seq = ++st.renderSeq;
    try {
      const mermaid = await window.ensureMermaidLoaded();
      const { svg } = await mermaid.render(`st-${Date.now()}`, source.trim());
      if (seq !== st.renderSeq) return;
      box.innerHTML = svg;
      const node = box.querySelector('svg');
      const viewBox = node.viewBox?.baseVal;
      node.style.maxWidth = 'none';
      if (viewBox?.width) { node.setAttribute('width', viewBox.width); node.setAttribute('height', viewBox.height); }
      decorate(box, box.dataset.stSource);
      if (!box.dataset.stSource) markWords(box);
      const error = document.querySelector('#artefactStudio .st-error');
      if (error) error.hidden = true;
      if (!st.fitted) { fit(); st.fitted = true; } else applyZoom();
      if (st.centerOn) { centerOn(st.centerOn); st.centerOn = ''; }
    } catch (error) {
      if (seq !== st.renderSeq) return;
      const note = document.querySelector('#artefactStudio .st-error');
      if (note) { note.textContent = String(error.message || error).split('\n').find((line) => /error/i.test(line)) || String(error.message || error).split('\n')[0]; note.hidden = false; }
    }
  }

  /** Marks each drawn node with its code state and the selection, and makes it tappable. */
  function decorate(box, source) {
    const cmp = source ? null : comparison();
    const states = new Map((cmp?.nodes || []).map((n) => [n.id, n.state]));
    box.querySelectorAll('g.node').forEach((group) => {
      const id = nodeIdOf(group);
      if (!id) return;
      group.classList.add('st-node');
      if (!source) {
        group.classList.toggle('st-selected', id === st.selected);
        const state = states.get(id);
        if (state) group.classList.add(`st-${state}`);
      }
    });
  }

  /** The leaf elements that carry the drawing's words, whatever the diagram type. */
  function wordElements(box) {
    return [...box.querySelectorAll('svg text, svg tspan, svg foreignObject span, svg foreignObject p, svg foreignObject div')]
      .filter((el) => !el.querySelector('tspan, span, p, div') && el.textContent.trim());
  }

  const foldWord = (text) => String(text || '').replace(/^[[(]+|[\])]+$/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

  /** Marks what the AI's proposal changed, and the part the person tapped. */
  function markWords(box) {
    const changed = new Set((st.change?.marks || []).map(foldWord));
    const tapped = foldWord(st.part?.text);
    for (const el of wordElements(box)) {
      const word = foldWord(el.textContent);
      const near = el.closest('g.node') || el.closest('g.edgeLabel') || el.closest('g');
      // A group holding one shape is that box; a group holding many (C4 draws every arrow
      // in one) would light them all, so only the words themselves are marked there.
      const shapes = near ? near.querySelectorAll(':scope > :is(rect, path, line, polygon, circle, ellipse)').length : 0;
      const target = near && shapes && shapes <= 3 ? near : el.closest('text') || el;
      if (changed.has(word)) target.classList.add('st-changed');
      if (tapped && word === tapped) target.classList.add('st-tapped');
    }
  }

  function nodeIdOf(group) {
    return group?.id?.match(/^flowchart-(.+)-\d+$/)?.[1] || '';
  }

  function stageBox() { return document.querySelector('#artefactStudio [data-st-stagebox]'); }

  function applyZoom() {
    const box = stageBox();
    if (box) box.style.transform = `translate(${st.zoom.x}px, ${st.zoom.y}px) scale(${st.zoom.k})`;
  }

  function fit() {
    const box = stageBox();
    const canvas = box?.parentElement;
    const svg = box?.querySelector('svg');
    if (!svg || !canvas) return;
    const w = Number(svg.getAttribute('width')) || svg.getBoundingClientRect().width;
    const h = Number(svg.getAttribute('height')) || svg.getBoundingClientRect().height;
    const cw = canvas.clientWidth - 32;
    const ch = canvas.clientHeight - 80;
    const k = Math.max(0.2, Math.min(2.5, cw / w, ch / h));
    st.zoom = { k, x: (canvas.clientWidth - w * k) / 2, y: Math.max(16, (canvas.clientHeight - h * k) / 2) };
    applyZoom();
  }

  /** Brings a node to the middle of what is visible of the canvas (the sheet covers the rest on a phone). */
  function centerOn(id) {
    const canvas = document.querySelector('#artefactStudio [data-st-canvas]');
    const group = [...(stageBox()?.querySelectorAll('g.node') || [])].find((entry) => nodeIdOf(entry) === id);
    if (!canvas || !group) return;
    const c = canvas.getBoundingClientRect();
    const n = group.getBoundingClientRect();
    st.zoom = { ...st.zoom, x: st.zoom.x + (c.left + c.width / 2) - (n.left + n.width / 2), y: st.zoom.y + (c.top + c.height / 2) - (n.top + n.height / 2) };
    applyZoom();
  }

  function zoomAt(factor, px, py) {
    const k = Math.min(6, Math.max(0.15, st.zoom.k * factor));
    st.zoom = { k, x: px - (px - st.zoom.x) * (k / st.zoom.k), y: py - (py - st.zoom.y) * (k / st.zoom.k) };
    applyZoom();
  }

  // One finger or the mouse pans; two fingers pinch; a tap without movement selects.
  const pointers = new Map();
  let gesture = null;
  document.addEventListener('pointerdown', (event) => {
    const canvas = event.target.closest?.('#artefactStudio [data-st-canvas]');
    if (!canvas || event.target.closest('.st-float')) return;
    canvas.setPointerCapture?.(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const rect = canvas.getBoundingClientRect();
    if (pointers.size === 1) {
      gesture = { type: 'pan', sx: event.clientX, sy: event.clientY, ox: st.zoom.x, oy: st.zoom.y, moved: false, target: event.target };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      gesture = { type: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), k: st.zoom.k, ox: st.zoom.x, oy: st.zoom.y, mx: (a.x + b.x) / 2 - rect.left, my: (a.y + b.y) / 2 - rect.top, moved: true };
    }
  });
  document.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId) || !gesture) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (gesture.type === 'pan' && pointers.size === 1) {
      const dx = event.clientX - gesture.sx;
      const dy = event.clientY - gesture.sy;
      if (Math.abs(dx) + Math.abs(dy) > 6) gesture.moved = true;
      st.zoom = { ...st.zoom, x: gesture.ox + dx, y: gesture.oy + dy };
      applyZoom();
    } else if (gesture.type === 'pinch' && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const k = Math.min(6, Math.max(0.15, gesture.k * (Math.hypot(a.x - b.x, a.y - b.y) / gesture.d)));
      st.zoom = { k, x: gesture.mx - (gesture.mx - gesture.ox) * (k / gesture.k), y: gesture.my - (gesture.my - gesture.oy) * (k / gesture.k) };
      applyZoom();
    }
  });
  const release = (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    if (gesture?.type === 'pan' && !gesture.moved && pointers.size === 0) tap(gesture.target);
    if (!pointers.size) gesture = null;
  };
  document.addEventListener('pointerup', release);
  document.addEventListener('pointercancel', release);
  document.addEventListener('wheel', (event) => {
    const canvas = event.target.closest?.('#artefactStudio [data-st-canvas]');
    if (!canvas) return;
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    zoomAt(event.deltaY < 0 ? 1.1 : 0.9, event.clientX - rect.left, event.clientY - rect.top);
  }, { passive: false });

  function tap(target) {
    const box = stageBox();
    if (!box || box.dataset.stSource || !isDiagram() || st.change?.content) return;
    // Any type: the words under the finger, and the source lines that draw them.
    const group = target?.closest?.('g');
    const word = (target?.closest?.('text, foreignObject') || group?.querySelector?.('text, foreignObject'))?.textContent?.trim() || '';
    const id = nodeIdOf(target?.closest?.('g.node'));
    if (parsed().editable) {
      st.selected = id || '';
      st.centerOn = id || '';
    }
    const text = id ? (parsed().nodes.find((node) => node.id === id)?.label || id) : word;
    st.part = text ? { text: text.slice(0, 120), lines: E().linesForText(st.text, text) } : null;
    st.file = null;
    paint();
  }

  /** A part tapped on Archify's page: it becomes the part the next change is about. */
  function tapArchify(part) {
    if (!st.open || !isArchify() || st.tab !== 'draw' || st.change?.content) return;
    const flow = parsed();
    const name = (id) => flow.nodes.find((node) => node.id === id)?.label || id;
    if (part.kind === 'node') {
      st.selected = part.id;
      st.part = { text: name(part.id) || part.label, lines: [A().partText(st.text, part.id)].filter(Boolean) };
    } else {
      st.selected = '';
      const text = `${name(part.from)} → ${name(part.to)}${part.label ? ` · ${part.label}` : ''}`;
      st.part = { text, lines: [A().partText(st.text, part.id) || A().partText(st.text, `${part.from}->${part.to}`)].filter(Boolean) };
    }
    st.file = null;
    paint();
  }

  /* ------------------------------------------------------------ wiring */

  document.addEventListener('click', (event) => {
    const host = document.getElementById('artefactStudio');
    if (!host || !host.contains(event.target)) return;
    const t = event.target;
    const action = t.closest('[data-st]')?.dataset.st;
    if (action === 'close') close();
    else if (action === 'undo') undo();
    else if (action === 'save') save();
    else if (action === 'close-file') { st.file = null; paint(); }
    else if (action === 'write-code') writeProposal();
    else if (action === 'drop-proposal') { window.WorkspaceUI.reportOutcome(st.proposal?.outcome?.runId, 'discarded'); st.proposal = null; paint(); }
    else if (action === 'check-consequences') checkConsequences();
    else if (action === 'accept-change') settleChange(true);
    else if (action === 'drop-change') settleChange(false);
    else if (action === 'drop-part') { st.part = null; paint(); }
    else if (action === 'drop-after') { st.after = null; paint(); }
    else if (action === 'drop-consequences') { st.consequences = null; paint(); }
    else if (action === 'propose-diff') propose('', '', st.proposal?.pendingDiff || '');
    else if (action === 'reload-map') { st.map = null; paint(); loadMap(true); }
    else if (action === 'link-all') {
      let text = st.text;
      for (const n of comparison().nodes) if (n.state === 'unlinked' && n.suggestion) text = setLink(text, n.id, n.suggestion);
      edit(text);
    } else if (action === 'map-as-diagram') {
      // The code's modules as a new Archify architecture, each part linked to its folder.
      ws().newDraft('yourlab/diagrams/codigo.json', A().fromModules(st.map.modules, 'Módulos do código', st.map.edges.map((edge) => ({ from: edge.from, to: edge.to, label: 'importa' }))));
      close();
    }
    if (action) return;
    const tab = t.closest('[data-st-tab]')?.dataset.stTab;
    if (tab) { st.tab = tab; st.fitted = false; st.file = null; paint(); return; }
    const zoom = t.closest('[data-st-zoom]')?.dataset.stZoom;
    if (zoom) {
      const canvas = host.querySelector('[data-st-canvas]');
      if (zoom === 'fit') fit(); else zoomAt(zoom === 'in' ? 1.25 : 0.8, canvas.clientWidth / 2, canvas.clientHeight / 2);
      return;
    }
    if (t.closest('[data-st-dir]')) { edit(E().setDirection(st.text, parsed().direction === 'LR' ? 'TD' : 'LR')); st.fitted = false; paint(); return; }
    const unlink = t.closest('[data-st-unlink]')?.dataset.stUnlink;
    if (unlink) { const [from, to] = unlink.split('|'); edit(E().removeEdge(st.text, from, to)); return; }
    const setlink = t.closest('[data-st-setlink]');
    if (setlink) { edit(setLink(st.text, st.selected, setlink.dataset.stSetlink)); return; }
    const linknode = t.closest('[data-st-linknode]')?.dataset.stLinknode;
    if (linknode) { const [id, path] = linknode.split('|'); edit(setLink(st.text, id, path)); return; }
    const pick = t.closest('[data-st-pick]')?.dataset.stPick;
    if (pick) { st.tab = 'draw'; st.selected = pick; st.fitted = false; paint(); return; }
    const draw = t.closest('[data-st-draw]')?.dataset.stDraw;
    if (draw) {
      if (isArchify()) { edit(A().addPart(st.text, draw.split('/').pop(), draw)); return; }
      const added = E().addNode(st.text, draw.split('/').pop());
      edit(E().setLink(added.source, added.id, draw));
      return;
    }
    const proposeFor = t.closest('[data-st-proposefor]');
    if (proposeFor) { proposeForFile(proposeFor.dataset.stProposefor, proposeFor.dataset.why || ''); return; }
    const review = t.closest('[data-st-review]')?.dataset.stReview;
    if (review) { reviewDraft(review); return; }
    const openArtefact = t.closest('[data-st-open]')?.dataset.stOpen;
    if (openArtefact) { close(); ws().open(openArtefact); return; }
    const file = t.closest('[data-st-file]')?.dataset.stFile;
    if (file) { openFile(file); return; }
    if (t.closest('[data-st-remove]') && st.selected && window.confirm('Apagar este nó e as suas ligações?')) { edit(E().removeNode(st.text, st.selected), { keepSelection: false }); return; }
    // Workflow steps.
    const move = t.closest('[data-wf-move]')?.dataset.wfMove;
    if (move) {
      const [index, delta] = move.split('|').map(Number);
      const flow = E().parseWorkflow(st.text);
      const [step] = flow.steps.splice(index, 1);
      flow.steps.splice(index + delta, 0, step);
      edit(E().serializeWorkflow(flow));
      return;
    }
    const insert = t.closest('[data-wf-insert]')?.dataset.wfInsert;
    if (insert !== undefined) {
      const flow = E().parseWorkflow(st.text);
      flow.steps.splice(Number(insert) + 1, 0, 'Novo passo.');
      edit(E().serializeWorkflow(flow));
      requestAnimationFrame(() => { const field = document.querySelector(`[data-wf-step="${Number(insert) + 1}"]`); field?.focus(); field?.select(); });
      return;
    }
    const del = t.closest('[data-wf-delete]')?.dataset.wfDelete;
    if (del !== undefined) {
      const flow = E().parseWorkflow(st.text);
      flow.steps.splice(Number(del), 1);
      edit(E().serializeWorkflow(flow));
      return;
    }
    const uncode = t.closest('[data-wf-uncode]')?.dataset.wfUncode;
    if (uncode) { const flow = E().parseWorkflow(st.text); flow.code = flow.code.filter((path) => path !== uncode); edit(E().serializeWorkflow(flow)); }
  });

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!form.closest?.('#artefactStudio')) return;
    event.preventDefault();
    const data = new FormData(form);
    if (form.matches('[data-st-connect]')) {
      edit(E().addEdge(st.text, st.selected, data.get('to'), String(data.get('label') || '').trim()));
    } else if (form.matches('[data-st-child]')) {
      const label = String(data.get('label') || '').trim();
      if (!label) return;
      const added = E().addNode(st.text, label, st.selected);
      st.selected = added.id;
      edit(added.source);
    } else if (form.matches('[data-st-linkform]')) {
      edit(setLink(st.text, st.selected, String(data.get('path') || '')));
    } else if (form.matches('[data-st-askchange]')) {
      const request = String(data.get('request') || '').trim();
      if (request.length < 3) { window.showToast?.('Diga numa frase o que muda.', 'error'); return; }
      askChange(request);
    } else if (form.matches('[data-st-propose]')) {
      const request = String(data.get('request') || '').trim();
      if (request.length < 3) { window.showToast?.('Diga numa frase o que mudar.', 'error'); return; }
      propose(isDiagram() ? st.selected : '', request);
    } else if (form.matches('[data-wf-code]')) {
      const path = String(data.get('path') || '').trim().replace(/^\/+|\/+$/g, '');
      if (!path) return;
      const flow = E().parseWorkflow(st.text);
      if (!flow.code.includes(path)) flow.code.push(path);
      edit(E().serializeWorkflow(flow));
    }
  });

  // Typing edits text in place; the drawing follows after a short pause.
  let typingTimer = null;
  document.addEventListener('input', (event) => {
    const field = event.target;
    if (!field.closest?.('#artefactStudio')) return;
    const apply = (next) => {
      clearTimeout(typingTimer);
      typingTimer = setTimeout(() => edit(next), 350);
    };
    if (field.hasAttribute('data-st-text')) apply(field.value);
    else if (field.hasAttribute('data-st-label')) apply(E().renameNode(st.text, st.selected, field.value));
    else if (field.hasAttribute('data-wf-title')) { const flow = E().parseWorkflow(st.text); flow.title = field.value; apply(E().serializeWorkflow(flow)); }
    else if (field.hasAttribute('data-wf-step')) {
      const flow = E().parseWorkflow(st.text);
      flow.steps[Number(field.dataset.wfStep)] = field.value;
      apply(E().serializeWorkflow(flow));
    }
  });

  window.ArtefactStudio = { open, close, isOpen: () => st.open };
})();
