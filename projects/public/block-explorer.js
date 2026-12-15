/**
 * From a block of a drawing down to the code: what is inside it (folders, files, functions),
 * where the drawing and the code disagree, and the requirements about it.
 *
 * The boards get their marks and their panel from here (`context`), and «ver por dentro»
 * opens the explorer: each level is drawn from the code as it is now, nothing is written,
 * until «Guardar como diagrama» turns the level on screen into a diagram file of the project.
 * The reading is public/code-blocks.js over GET …/workspace/code-index.
 *
 * `host` is the page around it (public/workspace-ui.js): snapshot(), canEdit(), go(file),
 * openArtefact(file), startDiagram(path, text), stale(file), codeHref(path), titleOf(file).
 */
(function blockExplorer() {
  const A = () => window.ArchifyDiagram;
  const E = () => window.ArchifyEditor;
  const esc = (value) => window.IosKit.escapeHtml(value);
  const host = () => window.BlockExplorer.host;
  const base = (path) => String(path).split('/').pop();
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

  /* ------------------------------------------------------------ the code, read once */

  const kept = new Map(); // projectId → { ix, error, reading }
  const waiting = new Set(); // boards to paint again when the code arrives

  function load(projectId, refresh = false) {
    let entry = kept.get(projectId);
    if (entry && !refresh) return entry.reading;
    entry = { ix: entry?.ix || null, error: '', reading: null };
    entry.reading = window.apiRequest(`/${encodeURIComponent(projectId)}/workspace/code-index${refresh ? '?refresh=1' : ''}`)
      .then((raw) => { entry.ix = window.CodeBlocks.open(raw); dots(projectId); })
      .catch((error) => { entry.error = error.message || 'Não foi possível ler o código.'; })
      .finally(() => { for (const board of waiting) { if (board.host.isConnected) board.refresh(); else waiting.delete(board); } });
    kept.set(projectId, entry);
    return entry.reading;
  }
  const indexOf = (projectId) => kept.get(projectId)?.ix || null;

  /* ------------------------------------------------------------ each diagram's state, on its chip */

  const states = new Map(); // file → { source, level, count }
  function statusOf(file) {
    const ix = indexOf(window.state?.selectedProject?.id);
    const entry = (host()?.snapshot()?.diagrams || []).find((diagram) => diagram.file === file);
    if (!ix || entry?.format !== 'archify') return null;
    const known = states.get(file);
    if (known?.source === entry.source && known.ix === ix) return known;
    const report = reportFor(ix, file, entry.source);
    const made = { source: entry.source, ix, count: report ? report.errors + report.warnings : 0, level: !report?.checked ? '' : report.errors ? 'error' : report.warnings ? 'warn' : 'ok' };
    states.set(file, made);
    return made;
  }
  function dot(file) {
    const status = statusOf(file);
    return status?.level ? `<i class="ax-dot is-${status.level}" title="${status.count ? plural(status.count, 'discrepância com o código', 'discrepâncias com o código') : 'Igual ao código'}"></i>` : '';
  }
  function dots() {
    document.querySelectorAll('.ax-chip[data-ax-go]').forEach((chip) => { if (!chip.querySelector('.ax-dot')) chip.insertAdjacentHTML('afterbegin', dot(chip.dataset.axGo)); });
  }

  function reportFor(ix, file, text) {
    const { diagram } = A().parse(text);
    if (!diagram) return null;
    return ix.compare(diagram, { whole: A().wholeOf(host()?.snapshot(), file, diagram), stale: host()?.stale(file) || [] });
  }

  /* ------------------------------------------------------------ words */

  const GLYPH = { error: '×', warn: '!', info: 'i' };
  const notesList = (notes) => (notes.length ? `<ul class="bx-notes">${notes.map((note) => `<li class="is-${note.level}"><b>${GLYPH[note.level]}</b><span>${esc(note.text)}</span></li>`).join('')}</ul>` : '');
  const section = (title, body, count = null) => (body ? `<section class="bx-sec"><h3 class="av-label">${title}${count === null ? '' : ` · ${count}`}</h3>${body}</section>` : '');
  /** The first rows, the rest folded. */
  const some = (rows, max = 6) => (rows.length <= max ? rows.join('') : `${rows.slice(0, max).join('')}<details class="bx-more"><summary>+ ${rows.length - max}</summary>${rows.slice(max).join('')}</details>`);
  const codeRow = (place, extra = '') => {
    const sub = place.missing ? 'não existe no código' : place.name ? (place.end > place.line ? `linhas ${place.line}–${place.end}` : `linha ${place.line}`) : place.folder !== undefined ? plural(place.folder, 'ficheiro', 'ficheiros') : `${plural(place.lines, 'linha', 'linhas')}${place.functions ? ` · ${plural(place.functions, 'função', 'funções')}` : ''}`;
    const opens = !place.missing && place.folder === undefined;
    return `<div class="bx-row ${place.missing ? 'is-missing' : ''}"><button type="button" class="bx-link" ${opens ? `data-bx="code" data-path="${esc(place.path)}" data-line="${place.line || 0}" data-end="${place.end || 0}" data-name="${esc(place.name || '')}"` : 'disabled'} title="${esc(place.path)}"><strong>${esc(place.name ? (/ /.test(place.name) ? place.name : `${place.name}()`) : base(place.path))}</strong><small>${esc(place.name ? `${base(place.path)} · ${sub}` : sub)}</small></button>${extra}</div>`;
  };

  function requirementRow(entry, editable) {
    const spec = (host()?.snapshot()?.requirements || []).find((item) => entry.file.includes(`/${item.capability}/`));
    const full = spec?.requirements.find((item) => item.id === entry.id && item.title === entry.title);
    return `<details class="bx-req"><summary><code>${esc(entry.id || 'req.')}</code><span>${esc(entry.title)}</span></summary>
      <p>${esc(entry.shall)}</p>
      ${(full?.scenarios || []).map((scenario) => `<p class="bx-scenario"><b>Quando</b> ${esc(scenario.when)}<br><b>Então</b> ${esc(scenario.then)}</p>`).join('')}
      ${entry.broken.length ? notesList([{ level: 'warn', text: `Cita ${entry.broken.map((name) => `«${name}»`).join(', ')}, que não existe no código.` }]) : ''}
      <div class="dgc-row"><button type="button" class="btn tiny" data-bx="artefact" data-file="${esc(entry.file)}">Abrir a especificação</button>${editable && entry.how === 'ligado à mão' ? `<button type="button" class="btn tiny" data-bx="unrequire" data-req="${esc(entry.id)}">Desligar</button>` : `<small class="ios-footnote">${esc(entry.how)}</small>`}</div>
    </details>`;
  }

  /* ------------------------------------------------------------ the panel of one block */

  /**
   * A block's panel: what is off, what is inside, its code, its requirements, what it uses
   * and who uses it. `block`: { id, label, sources, linked, notes, kids, rows, editable, fromCode }.
   */
  function blockPanel(ix, block) {
    const requirements = ix.requirements(host()?.snapshot()?.requirements, { id: block.fromCode ? '' : block.id, sources: block.sources, linked: block.linked || [], table: block.table?.name || '' });
    const named = requirements.filter((entry) => entry.how !== 'do mesmo módulo');
    // Inside the code only what names this piece; the rest belongs to the block above it.
    const around = block.fromCode && !named.length ? block.above || [] : [];
    const inside = ix.opens(block.sources || []);
    const { uses, usedBy } = block.sources?.length ? ix.neighbours(block.sources) : { uses: [], usedBy: [] };
    const near = (list) => some(list.map((entry) => `<div class="bx-row"><button type="button" class="bx-link" data-bx="code" data-path="${esc(entry.path)}" data-line="${entry.line}" data-name="${esc(entry.name)}" title="${esc(entry.path)}"><strong>${esc(entry.name)}</strong><small>${esc(entry.path)}${entry.count > 1 ? ` · ${entry.count}×` : ''}</small></button></div>`), 4);
    const places = block.table ? (block.table.file ? [{ path: block.table.file, name: `CREATE TABLE ${block.table.name}`, line: block.table.line, end: block.table.line }] : []) : ix.places(block.sources || []);
    const canDraw = host()?.canEdit() && !block.fromCode && !block.table;
    return `
      ${notesList(block.notes || [])}
      ${block.table && !(block.kids || []).length ? '' : section('Por dentro', `${(block.kids || []).map((kid) => `<button type="button" class="btn tiny" data-bx="go" data-file="${esc(kid.file)}">↓ ${esc(kid.title)}</button>`).join('')}
        ${inside ? `<button type="button" class="btn tiny primary" data-bx="inside">${block.fromCode ? 'Abrir por dentro' : 'Ver no código, por dentro'}</button>` : ''}
        ${canDraw ? `<button type="button" class="btn tiny" data-bx="draw" title="${inside ? 'Um diagrama novo com o que está dentro, tirado do código' : 'Um diagrama novo, em branco, do que está dentro'}">Criar diagrama de dentro</button>` : ''}
        ${!inside && !(block.kids || []).length && block.sources?.length && places.every((place) => !place.missing) ? '<p class="ios-footnote">É o nível mais fundo: daqui para baixo é o código.</p>' : ''}`)}
      ${section('Código', `${some(places.map((place, at) => codeRow(place, block.editable && !block.table ? `<button type="button" class="btn tiny" data-bx="unsource" data-at="${at}" aria-label="Desligar ${esc(place.path)}">×</button>` : '')), 8)}
        ${!places.length && !block.editable && !block.table ? '<p class="ios-footnote">Sem código ligado. Em «Editar» diga que pasta, ficheiro ou função é este bloco.</p>' : ''}
        ${block.editable && !block.table ? `<input class="ios-input" data-bx-source list="bxPlaces" placeholder="+ pasta, ficheiro ou «ficheiro função()»" aria-label="Acrescentar código" autocomplete="off" /><datalist id="bxPlaces"></datalist>` : ''}`)}
      ${section('Requisitos', `${some(requirements.map((entry) => requirementRow(entry, block.editable)), 5)}
        ${!requirements.length && around.length ? `<p class="ios-footnote">Nenhum cita esta parte. Do bloco de cima:</p>${some(around.map((entry) => requirementRow(entry, false)), 3)}` : ''}
        ${!requirements.length && !around.length ? '<p class="ios-footnote">Nenhum requisito fala deste bloco.</p>' : ''}
        ${block.editable ? `<input class="ios-input" data-bx-requirement list="bxReqs" placeholder="+ ligar um requisito" aria-label="Ligar um requisito" autocomplete="off" /><datalist id="bxReqs"></datalist>` : ''}`, requirements.length || null)}
      ${section('Usa', near(uses), uses.length || null)}
      ${section('É usado por', near(usedBy), usedBy.length || null)}
      ${block.rows || ''}`;
  }

  /* ------------------------------------------------------------ the panel of the whole drawing */

  function reportPanel(ix, report, diagram, editable) {
    const name = (id) => { const part = A().findPart(diagram, id); return part?.label || part?.title || part?.name || id; };
    const lists = { architecture: 'connections', workflow: 'edges', sequence: 'messages', dataflow: 'flows' };
    const off = [
      ...[...report.nodes].flatMap(([id, entry]) => entry.notes.filter((note) => note.level !== 'info').map((note) => `<button type="button" class="bx-issue is-${note.level}" data-bx="pick" data-id="${esc(id)}"><b>${GLYPH[note.level]}</b><span><strong>${esc(name(id))}</strong>${esc(note.text)}</span></button>`)),
      ...[...report.edges].flatMap(([index, entry]) => entry.notes.map((note) => { const line = diagram[lists[diagram.diagram_type]][index]; return `<button type="button" class="bx-issue is-${note.level}" data-bx="pick-line" data-index="${index}"><b>${GLYPH[note.level]}</b><span><strong>${esc(name(line.from))} → ${esc(name(line.to))}</strong>${esc(note.text)}</span></button>`; })),
    ];
    const unchecked = (A().parts(diagram) || []).length - report.checked;
    const row = (text, sub, action) => `<div class="bx-row"><span class="bx-link"><strong>${esc(text)}</strong><small>${esc(sub)}</small></span>${editable ? action : ''}</div>`;
    return `
      ${section('Desenho e código', off.length ? some(off, 8) : `<p class="bx-good">✓ ${report.checked ? `O que está desenhado existe no código (${plural(report.checked, 'bloco verificado', 'blocos verificados')}).` : 'Nenhum bloco está ligado ao código ainda.'}</p>`, off.length || null)}
      ${off.length ? '<p class="ios-footnote">Procuram-se chamadas, imports e pedidos HTTP directos. Se uma ligação existe e não aparece, falta código na lista de um dos dois blocos.</p>' : ''}
      ${unchecked > 0 && report.checked ? `<p class="ios-footnote">${plural(unchecked, 'bloco sem código ligado: não se verifica', 'blocos sem código ligado: não se verificam')}.</p>` : ''}
      ${section('No código e fora do desenho', `${report.missingBlocks.length ? `<h4>Código sem bloco · ${report.missingBlocks.length}</h4>${some(report.missingBlocks.map((entry, at) => row(entry.label, entry.sources[0].path, `<button type="button" class="btn tiny" data-bx="add-block" data-at="${at}">+ Desenhar</button>`)), 6)}` : ''}
        ${report.missingLines.length ? `<h4>Ligações por desenhar · ${report.missingLines.length}</h4>${some(report.missingLines.map((entry, at) => row(`${name(entry.from)} → ${name(entry.to)}`, `${entry.label}${entry.count > 1 ? ` · ${entry.count}×` : ''}`, `<button type="button" class="btn tiny" data-bx="add-line" data-at="${at}">+ Ligar</button>`)), 6)}` : ''}`.trim())}
      <p class="ios-footnote">${plural(ix.files.length, 'ficheiro lido', 'ficheiros lidos')}${ix.raw.truncated ? ' (só os primeiros: o repositório é maior)' : ''}${ix.raw.copies?.length ? ` · ${plural(ix.raw.copies.length, 'cópia solta ignorada', 'cópias soltas ignoradas')} (ex.: ${esc(base(ix.raw.copies[0]))})` : ''}. <button type="button" class="btn tiny" data-bx="reread">Ler de novo</button></p>`;
  }

  /* ------------------------------------------------------------ for the boards */

  /** What a board of `file` needs from the code. `rows(id, text)` adds the page's own links. */
  function context({ projectId, file, editable = false }) {
    const ix = () => indexOf(projectId);
    const partOf = (board, id) => A().findPart(board.diagram, id);
    const kidsOf = (part) => A().insideOf(host()?.snapshot(), file, part);
    load(projectId);

    function blockOf(view, id) {
      const part = partOf(view, id);
      // A table is its CREATE TABLE, not the functions of the file that holds it.
      const table = view.type === 'erd' ? view.report?.nodes.get(id)?.table || {} : null;
      return part && {
        id, label: String(part.label || part.title || part.name || id), sources: table ? [] : part.sources || [], table, editable, kids: kidsOf(part), linked: view.diagram.meta?.canvas?.requirements?.[id] || [],
        notes: view.report?.nodes.get(id)?.notes || [], rows: host()?.linksOf?.(file, id, view.text) || '',
      };
    }

    const api = {
      look: (text) => (ix() ? reportFor(ix(), file, text) : null),
      opens: (id, view) => { const part = view?.diagram && partOf(view, id); return Boolean(part && (kidsOf(part).length || (view.type !== 'erd' && ix() && part.sources?.length && ix().opens(part.sources)))); },
      onInside(id, view) {
        const block = blockOf(view, id);
        // Drawn from this part by someone: that drawing. Else the code as it is, else what it names.
        const drawn = block.kids.find((kid) => A().parse((host().snapshot().diagrams || []).find((entry) => entry.file === kid.file)?.source).diagram?.meta?.canvas?.part === id);
        if (drawn) host().go(drawn.file);
        else if (ix()?.opens(block.sources)) explore({ projectId, file, partId: id, label: block.label, sources: block.sources });
        else if (block.kids[0]) host().go(block.kids[0].file);
      },
      panel(pick, view) {
        const entry = kept.get(projectId);
        if (!ix()) return entry?.error ? `<p class="ios-footnote">${esc(entry.error)}</p>` : '<p class="ios-footnote">A ler o código…</p>';
        if (!view.diagram) return '';
        if (!pick) return view.report ? reportPanel(ix(), view.report, view.diagram, editable) : '';
        if (pick.kind === 'edge') {
          if (pick.child) return '';
          const line = view.report?.edges.get(pick.index);
          const reversed = line?.notes.some((note) => /ao contrário/.test(note.text));
          return `${notesList(line?.notes || [])}${line?.link ? section('No código', `<p class="ios-footnote">${plural(line.link.count, 'referência', 'referências')}${line.link.names.length ? `: ${esc(line.link.names.slice(0, 14).join(', '))}${line.link.names.length > 14 ? '…' : ''}` : ''}</p>`) : ''}${reversed && editable ? '<button type="button" class="btn tiny" data-dgc="swap">⇄ Inverter a seta</button>' : ''}`;
        }
        const block = blockOf(view, pick.id);
        return block ? blockPanel(ix(), block) : '';
      },
      onPanel(event, view) {
        const target = event.target;
        if (event.type === 'input') { suggest(ix(), target); return; }
        if (event.type === 'change') { if (target.matches('[data-bx-source]')) addSource(ix(), view, target); else if (target.matches('[data-bx-requirement]')) addRequirement(view, target); return; }
        const button = target.closest('[data-bx]');
        if (!button) { if (target.matches('input[list]')) suggest(ix(), target); return; }
        const { bx, at } = button.dataset;
        const id = view.pick?.id;
        if (common(button, projectId)) return;
        if (bx === 'inside') explore({ projectId, file, partId: id, label: blockOf(view, id).label, sources: blockOf(view, id).sources });
        else if (bx === 'draw') draw({ projectId, file, partId: id, label: blockOf(view, id).label, sources: blockOf(view, id).sources });
        else if (bx === 'pick') view.focusOn({ kind: 'node', id: button.dataset.id });
        else if (bx === 'pick-line') view.focusOn({ kind: 'edge', index: Number(button.dataset.index) });
        else if (bx === 'unsource') { const source = partOf(view, id).sources[at]; view.apply({ op: 'source', id, path: source.path, label: window.CodeBlocks.memberOf(source) ? source.label : '', on: false }); } else if (bx === 'unrequire') view.apply({ op: 'requirement', id, requirement: button.dataset.req, on: false });
        else if (bx === 'add-block') { const entry = view.report.missingBlocks[at]; view.apply([{ op: 'addPart', label: entry.label, type: entry.kind, sources: entry.sources }]); } else if (bx === 'add-line') { const entry = view.report.missingLines[at]; view.apply([{ op: 'addLink', from: entry.from, to: entry.to }, { op: 'link', index: (view.diagram.connections || []).length, field: 'label', value: entry.label }]); }
      },
      onOpen(id, view) { const [place] = ix()?.places(partOf(view, id)?.sources || []) || []; if (place && place.folder === undefined && !place.missing) openCode({ projectId, ...place }); },
    };
    return { ...api, attach(view) { waiting.add(view); } };
  }

  /** The buttons that mean the same in every panel. True when it was one of them. */
  function common(button, projectId) {
    const { bx } = button.dataset;
    if (bx === 'code') openCode({ projectId, path: button.dataset.path, line: Number(button.dataset.line) || 0, end: Number(button.dataset.end) || 0, name: button.dataset.name });
    else if (bx === 'artefact') { closeAll(); host().openArtefact(button.dataset.file); } else if (bx === 'go') { closeAll(); host().go(button.dataset.file); } else if (bx === 'reread') { button.disabled = true; button.textContent = 'A ler…'; load(projectId, true); } else return false;
    return true;
  }

  /** The files while a path is typed; the functions once a file is chosen. */
  function suggest(ix, field) {
    const list = field.parentElement.querySelector('datalist');
    if (!ix || !list) return;
    const value = field.value.trim();
    if (field.matches('[data-bx-requirement]')) {
      if (!list.children.length) list.innerHTML = (host()?.snapshot()?.requirements || []).flatMap((spec) => spec.requirements.filter((entry) => entry.id).map((entry) => `<option value="${esc(entry.id)}">${esc(entry.title)}</option>`)).join('');
      return;
    }
    const path = value.split(' ')[0];
    const symbols = ix.symbolsOf(path);
    const folders = symbols.length ? [] : [...new Set(ix.files.flatMap((file) => [file.path, file.path.replace(/\/[^/]+$/, '')]))].filter((entry) => entry.toLowerCase().includes(value.toLowerCase())).slice(0, 60);
    list.innerHTML = symbols.length ? symbols.filter((entry) => !entry.depth).slice(0, 200).map((entry) => `<option value="${esc(`${path} ${entry.kind === 'route' ? entry.name : `${entry.name}()`}`)}"></option>`).join('') : folders.map((entry) => `<option value="${esc(entry)}"></option>`).join('');
  }

  function addSource(ix, view, field) {
    const [path, ...rest] = field.value.trim().split(' ');
    if (!path) return;
    const source = { path: path.replace(/^\.?\/+|\/+$/g, ''), label: rest.join(' ') };
    if (source.label && !/\(\)$|^[A-Z]+ \//.test(source.label)) source.label = `${source.label}()`;
    const state = ix ? ix.state(source) : 'ok';
    if (state === 'function') { window.showToast?.(`${source.label} não existe em ${source.path}.`, 'error'); return; }
    if (state === 'file') window.showToast?.(`${source.path} ainda não existe no código: fica marcado até existir.`, 'warn');
    field.blur();
    view.apply({ op: 'source', id: view.pick.id, ...source });
  }

  function addRequirement(view, field) {
    const id = field.value.trim().split(' ')[0];
    if (!id) return;
    const known = (host()?.snapshot()?.requirements || []).some((spec) => spec.requirements.some((entry) => entry.id === id));
    if (!known) { window.showToast?.(`Não há requisito ${id}.`, 'error'); return; }
    field.blur();
    view.apply({ op: 'requirement', id: view.pick.id, requirement: id });
  }

  /* ------------------------------------------------------------ a diagram from a block's inside */

  function draw({ projectId, file, partId, label, sources, trail = [] }) {
    const ix = indexOf(projectId);
    const stem = [base(file).replace(/\.json$/, ''), partId, ...trail].join('-').replace(/[^a-z0-9-]+/g, '-').slice(0, 70);
    const path = `yourlab/diagrams/${stem}.json`;
    if ((host().snapshot()?.diagrams || []).some((entry) => entry.file === path)) { closeAll(); host().go(path); return; }
    const made = ix && sources?.length ? ix.inside(sources) : { parts: [], links: [] };
    const diagram = made.parts.length
      ? ix.toDiagram(made, { title: label, parentHref: A().hrefOf(file), part: partId, of: sources, keep: true })
      : { ...JSON.parse(E().edit(A().template('architecture', label), { op: 'clear' })) };
    if (!made.parts.length) Object.assign(diagram.meta, { parentHref: A().hrefOf(file), canvas: { part: partId } });
    closeAll();
    host().startDiagram(path, A().stringify(diagram));
    window.showToast?.(made.parts.length ? 'Diagrama feito a partir do código. Arrume, dê nomes e Guardar.' : 'Diagrama novo, ligado a este bloco. Desenhe e Guardar.', 'ok');
  }

  /* ------------------------------------------------------------ the explorer: level by level */

  let open = null; // { projectId, file, partId, levels: [{ label, sources, id }], element }

  function explore({ projectId, file, partId, label, sources }) {
    closeExplorer();
    const element = document.createElement('div');
    element.className = 'av-stage bx-explorer';
    element.setAttribute('role', 'dialog');
    element.setAttribute('aria-modal', 'true');
    element.setAttribute('aria-label', `${label} por dentro`);
    element.innerHTML = '<header class="av-stage-head" data-bx-head></header><div class="bx-board" data-bx-board></div>';
    document.body.appendChild(element);
    open = { projectId, file, partId, element, levels: [{ label, sources, id: partId }], back: document.activeElement };
    element.addEventListener('click', (event) => {
      const button = event.target.closest('[data-bx-head] [data-bx]');
      if (!button) return;
      const { bx, at } = button.dataset;
      if (bx === 'close') closeExplorer();
      else if (bx === 'crumb') { open.levels.length = Number(at) + 1; paintLevel(); } else if (bx === 'up') { if (open.levels.length > 1) { open.levels.pop(); paintLevel(); } else closeExplorer(); } else if (bx === 'draw') { const level = open.levels[open.levels.length - 1]; draw({ projectId, file, partId, label: open.levels.map((entry) => entry.label).join(' · '), sources: level.sources, trail: open.levels.slice(1).map((entry) => entry.id) }); }
    });
    document.addEventListener('keydown', explorerKeys, true);
    paintLevel();
  }

  function explorerKeys(event) {
    if (event.key !== 'Escape' || event.target?.matches?.('input, textarea')) return;
    if (document.querySelector('.bx-code')) return;
    event.stopPropagation();
    if (open.levels.length > 1) { open.levels.pop(); paintLevel(); } else closeExplorer();
  }

  function paintLevel() {
    const { projectId, file, levels, element } = open;
    const ix = indexOf(projectId);
    const level = levels[levels.length - 1];
    const made = ix.inside(level.sources);
    const pieces = new Map(made.parts.map((entry) => [entry.id, entry]));
    const what = { parts: 'as partes deste bloco', files: 'os ficheiros e pastas', functions: 'as funções e rotas' }[made.level] || '';
    element.querySelector('[data-bx-head]').innerHTML = `
      <button type="button" class="btn ios-round" data-bx="close" aria-label="Fechar">×</button>
      <nav class="bx-crumbs" aria-label="Onde está">
        <button type="button" data-bx="close">${esc(host()?.titleOf(file) || base(file))}</button>
        ${levels.map((entry, at) => `<span aria-hidden="true">›</span>${at === levels.length - 1 ? `<strong aria-current="page">${esc(entry.label)}</strong>` : `<button type="button" data-bx="crumb" data-at="${at}">${esc(entry.label)}</button>`}`).join('')}
        <small>${esc(what)}${made.hidden ? ` · ${made.hidden} menos ligadas em «+»` : ''} · lido do código</small>
      </nav>
      <button type="button" class="btn" data-bx="up">↑ Subir</button>
      ${host()?.canEdit() && made.parts.length ? '<button type="button" class="btn primary" data-bx="draw" title="Este nível passa a ser um diagrama do projecto, que se pode mudar">Guardar como diagrama</button>' : ''}`;
    // What the levels above say about requirements, for a piece none of them names.
    const above = ix.requirements(host()?.snapshot()?.requirements, { id: levels.length === 1 ? levels[0].id : '', sources: level.sources });
    const blockOf = (id) => { const piece = pieces.get(id); return { id, label: piece.label, sources: piece.sources, fromCode: true, above }; };
    const inside = (id) => { const piece = pieces.get(id); open.levels.push({ label: piece.label, sources: piece.sources, id }); paintLevel(); };
    window.DiagramCanvas.mount(element.querySelector('[data-bx-board]'), {
      key: `code:${levels.map((entry) => entry.id).join('/')}`, text: A().stringify(ix.toDiagram(made, { title: level.label })), tall: true,
      opens: (id) => Boolean(pieces.get(id)?.opens), onInside: inside,
      onOpen: (id) => { const [place] = ix.places(pieces.get(id).sources); if (place?.line) openCode({ projectId, ...place }); },
      panel: (pick, view) => {
        if (!pick) return `${section(esc(level.label), `<p class="ios-footnote">${plural(made.parts.length, 'parte', 'partes')}, ${plural(made.links.length, 'ligação', 'ligações')}. Toque numa parte para ver o código e os requisitos; toque duas vezes, ou na seta, para a abrir.</p>`)}${section('Requisitos', some(above.map((entry) => requirementRow(entry, false)), 8), above.length || null)}`;
        if (pick.kind === 'edge') { const line = view.diagram.connections[pick.index]; const link = ix.between(pieces.get(line.from).sources, pieces.get(line.to).sources); return section(`${esc(pieces.get(line.from).label)} → ${esc(pieces.get(line.to).label)}`, `<p class="ios-footnote">${plural(link.count, 'referência', 'referências')}${link.names.length ? `: ${esc(link.names.slice(0, 20).join(', '))}` : ''}</p>`); }
        return `<h2 class="bx-title">${esc(pieces.get(pick.id).label)}</h2>${blockPanel(ix, blockOf(pick.id))}`;
      },
      onPanel(event, view) { const button = event.type === 'click' && event.target.closest('[data-bx]'); if (!button || common(button, projectId)) return; if (button.dataset.bx === 'inside') inside(view.pick.id); },
    });
  }

  function closeExplorer() {
    if (!open) return;
    document.removeEventListener('keydown', explorerKeys, true);
    open.element.remove();
    open.back?.focus?.({ preventScroll: true });
    open = null;
  }

  /* ------------------------------------------------------------ the code itself */

  async function openCode({ projectId, path, line = 0, end = 0, name = '' }) {
    document.querySelector('.bx-code')?.remove();
    const ix = indexOf(projectId);
    const symbols = ix?.symbolsOf(path) || [];
    const here = symbols.find((entry) => entry.name === name && (!line || entry.line === line));
    const last = end || here?.end || line;
    const about = here ? ix.requirements(host()?.snapshot()?.requirements, { sources: [{ path, label: here.kind === 'route' ? name : `${name}()` }] }) : [];
    const modal = document.createElement('div');
    modal.className = 'av-modal bx-code';
    const href = host()?.codeHref?.(path) || '';
    modal.innerHTML = `
      <div class="av-modal-card" role="dialog" aria-modal="true" aria-label="${esc(path)}">
        <header class="av-modal-head"><h2>${esc(name ? (/ /.test(name) ? name : `${name}()`) : base(path))}<small>${esc(path)}${line ? ` · linha ${line}` : ''}</small></h2>${href ? `<a class="btn" href="${esc(href)}" target="_blank" rel="noopener">No repositório</a>` : ''}<button type="button" class="btn ios-round" data-close aria-label="Fechar">×</button></header>
        <div class="bx-code-body">
          ${symbols.length ? `<nav class="bx-symbols" aria-label="Funções deste ficheiro">${symbols.map((entry) => `<button type="button" class="${entry === here ? 'is-current' : ''}" data-line="${entry.line}" data-end="${entry.end}" data-name="${esc(entry.name)}" style="padding-left:${10 + entry.depth * 14}px">${esc(entry.name)}<small>${entry.line}</small></button>`).join('')}</nav>` : ''}
          <div class="bx-source">${about.length ? `<div class="bx-about">${about.map((entry) => `<button type="button" class="ax-chip" data-file="${esc(entry.file)}" title="${esc(entry.shall)}">${esc(entry.id)} ${esc(entry.title)}</button>`).join('')}</div>` : ''}<pre tabindex="0"><p class="av-empty">A ler…</p></pre></div>
        </div>
      </div>`;
    const keys = (event) => { if (event.key === 'Escape') { event.stopPropagation(); close(); } };
    const close = () => { modal.remove(); document.removeEventListener('keydown', keys, true); };
    document.addEventListener('keydown', keys, true);
    modal.addEventListener('click', (event) => {
      if (event.target === modal || event.target.closest('[data-close]')) { close(); return; }
      const chip = event.target.closest('[data-file]');
      if (chip) { close(); closeAll(); host().openArtefact(chip.dataset.file); return; }
      const symbol = event.target.closest('[data-line]');
      if (symbol) { close(); openCode({ projectId, path, line: Number(symbol.dataset.line), end: Number(symbol.dataset.end), name: symbol.dataset.name }); }
    });
    document.body.appendChild(modal);
    modal.querySelector('.bx-symbols .is-current')?.scrollIntoView({ block: 'center' });
    modal.querySelector('[data-close]').focus();
    const pre = modal.querySelector('pre');
    try {
      const file = await window.apiRequest(`/${encodeURIComponent(projectId)}/repository/file?path=${encodeURIComponent(path)}${line ? `&line=${line}&end=${last}` : ''}`);
      const first = file.firstLine || 1;
      pre.innerHTML = file.content ? file.content.split('\n').map((text, at) => { const n = first + at; return `<span class="${line && n >= line && n <= last ? 'is-here' : ''}" data-n="${n}">${esc(text) || ' '}</span>`; }).join('') : '<p class="av-empty">Ficheiro vazio.</p>';
      if (file.truncated) pre.insertAdjacentHTML('beforeend', '<p class="av-empty">O ficheiro é grande: só se mostra esta parte.</p>');
      const target = pre.querySelector('.is-here');
      if (target) pre.scrollTop = target.offsetTop - 60;
    } catch (error) { pre.innerHTML = `<p class="av-empty">${esc(error.message)}</p>`; }
  }

  function closeAll() { document.querySelector('.bx-code [data-close]')?.click(); closeExplorer(); }

  window.BlockExplorer = { host: null, context, explore, openCode, load, dot, statusOf, forget: (projectId) => kept.delete(projectId) };
})();
