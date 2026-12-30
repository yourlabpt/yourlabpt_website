/**
 * The drawing board: shows any diagram of the project and, with `editable`, changes it by
 * hand — drag a part, pull a line from one part to another, double-click to add or rename.
 * Everything happens in the browser (public/diagram-layout.js places and draws,
 * public/archify-editor.js writes the file's JSON): nothing here waits for a server.
 *
 * `mount(host, opts)` draws, or updates what is already there without losing the zoom, the
 * selection or what is being typed. opts: text, editable, onChange(text), onPart(part),
 * onDrill({ kind, file }), marks, tall, diagrams ([{ href, label }]), name, onArchify().
 *
 * An architecture can be drawn at a C4 level: `level` (1 to 3) names each box as C4 does,
 * and `kinds` ([[id, label]]) replaces the types a part can have there, `noun` what it is called.
 * Past 24 lines, only the words of the selected part's lines show: all at once, none is read.
 *
 * What the code says about the drawing comes from outside (public/block-explorer.js):
 * `look(text)` returns the marks of each part and line (CodeBlocks.compare) or null,
 * `opens(id)` whether a part has an inside, `onInside(id)` opens it, and `panel(pick, board)`
 * the words for the panel beside the drawing, whose clicks go to `onPanel(event, board)`.
 */
(function diagramCanvas() {
  const L = () => window.DiagramLayout;
  const E = () => window.ArchifyEditor;
  const A = () => window.ArchifyDiagram;
  const esc = (value) => L().esc(value);
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const boards = new WeakMap();
  let count = 0;

  const NOUN = { erd: 'Tabela', class: 'Classe', lifecycle: 'Estado', timeline: 'Acontecimento', waterfall: 'Passo', sequence: 'Participante', workflow: 'Passo' };
  const LINK_NOUN = { sequence: 'mensagem', lifecycle: 'transição', erd: 'relação', class: 'relação' };
  const VARIANT = [['default', 'Normal'], ['emphasis', 'Principal'], ['dashed', 'Tracejada'], ['security', 'Segurança']];
  const CLASS_KIND = [['class', 'Classe'], ['interface', 'Interface'], ['abstract', 'Abstracta'], ['enum', 'Enumeração'], ['record', 'Registo']];
  const RELATION = [['association', 'conhece'], ['dependency', 'usa'], ['inheritance', 'é um tipo de'], ['realization', 'implementa'], ['composition', 'é feita de'], ['aggregation', 'agrupa']];
  const EVENT = [['default', 'Normal'], ['change', 'Mudança'], ['alert', 'Alerta'], ['action', 'Acção'], ['recovery', 'Recuperação']];
  const STATUS = [['', '—'], ['ok', 'Correu bem'], ['error', 'Erro'], ['cancelled', 'Cancelado'], ['incomplete', 'Incompleto']];

  function style() {
    if (document.getElementById('dgStyle')) return;
    const tag = document.createElement('style');
    tag.id = 'dgStyle';
    tag.textContent = L().STYLE;
    document.head.appendChild(tag);
  }

  class Board {
    constructor(host) {
      this.host = host;
      this.uid = `dg${count += 1}`;
      this.view = { x: 0, y: 0, k: 1 };
      this.fitted = true;
      this.pick = null;
      this.tool = '';
      this.undo = [];
      this.redo = [];
      this.pointers = new Map();
      this.drag = null;
      this.text = null;
      this.opts = {};
    }

    /* -------------------------------------------------------- the frame around the drawing */

    update(opts) {
      const fresh = !this.stage || !this.host.contains(this.stage) || opts.editable !== this.opts.editable;
      const changed = opts.text !== this.text;
      // Another diagram in the same place starts clean; the same one keeps zoom, selection and undo.
      const other = opts.key !== this.opts.key;
      this.opts = { ...opts, was: opts.editable && this.opts.editable };
      if (other) { this.undo = []; this.redo = []; this.pick = null; this.fitted = true; }
      // Text changed from outside (typed in the JSON, written by the AI) is undone like any change.
      if (changed && !other && opts.editable && this.opts.was) { this.undo.push(this.text); this.redo = []; this.lastKey = ''; }
      if (changed) this.text = opts.text;
      if (fresh) this.build();
      if (changed || fresh) this.read();
      this.paint();
      if (this.fitted) this.fit();
      if (changed || fresh || other) this.paintSide();
      if (changed || fresh || other) this.compare(other || fresh ? 0 : 250);
    }

    build() {
      const edit = this.opts.editable;
      const button = (id, label, title, extra = '') => `<button type="button" class="btn tiny" data-dgc="${id}" title="${esc(title)}" aria-label="${esc(title)}" ${extra}>${label}</button>`;
      this.host.classList.add('dgc-host');
      this.host.innerHTML = `
        <div class="dgc ${edit ? 'is-edit' : ''} ${this.opts.tall ? 'is-tall' : ''}">
          <div class="dgc-bar" role="toolbar" aria-label="Ferramentas do diagrama">
            ${edit ? `<span class="dgc-tools">
              <button type="button" class="btn tiny primary" data-dgc="add" aria-expanded="false">+ <span data-dgc-noun>Parte</span></button>
              ${button('connect', 'Ligar', 'Ligar duas partes: toque numa e depois na outra')}
              ${button('undo', '↶', 'Desfazer (Ctrl+Z)')}${button('redo', '↷', 'Refazer (Ctrl+Shift+Z)')}
              ${button('tidy', 'Arrumar', 'Arrumar sozinho: volta às posições automáticas')}
            </span>` : ''}
            <span class="dgc-hint" data-dgc-hint role="status"></span>
            <span class="dgc-tools">
              ${button('out', '−', 'Afastar')}<span class="dgc-zoom" data-dgc-zoom></span>${button('in', '+', 'Aproximar')}${button('fit', 'Ajustar', 'Ver o diagrama inteiro')}
              ${button('svg', 'SVG', 'Guardar como imagem SVG')}${button('png', 'PNG', 'Guardar como imagem PNG')}
              ${this.opts.look ? '<button type="button" class="btn tiny dgc-report" data-dgc="report" hidden></button>' : ''}
              ${this.opts.onArchify && !edit ? button('archify', 'Vista Archify', 'Abrir também no leitor do Archify (desenhado no servidor, pode demorar)') : ''}
            </span>
          </div>
          <div class="dgc-palette dg" data-dgc-palette hidden></div>
          <div class="dgc-main">
            <div class="dgc-stage" data-dgc-stage tabindex="0" aria-label="Quadro do diagrama">
              <svg class="dg" width="100%" height="100%"><g data-dgc-world></g><g data-dgc-marks></g><g data-dgc-over></g></svg>
            </div>
            ${edit || this.opts.panel ? '<aside class="dgc-side" data-dgc-side aria-label="O que está seleccionado"></aside>' : ''}
          </div>
        </div>`;
      const $ = (name) => this.host.querySelector(`[data-dgc-${name}]`);
      Object.assign(this, { stage: $('stage'), world: $('world'), over: $('over'), marks: $('marks'), side: $('side'), hint: $('hint'), palette: $('palette'), zoomLabel: $('zoom') });
      this.svg = this.stage.querySelector('svg');
      this.listen();
      this.watch?.disconnect();
      this.watch = new ResizeObserver(() => { if (this.fitted) this.fit(); else this.keepInSight(); });
      this.watch.observe(this.stage);
    }

    read() {
      const got = A().parse(this.text);
      this.diagram = got.type ? got.diagram : null;
      this.type = got.type?.id || '';
      this.spec = E().SPEC[this.type] || {};
      this.scene = this.diagram ? L().scene(this.diagram, { level: this.opts.level, kinds: this.opts.kinds }) : null;
      this.problem = got.type ? '' : got.error;
      if (this.pick && !this.picked()) this.pick = null;
    }

    picked() {
      if (!this.pick || !this.scene) return null;
      if (this.pick.kind === 'node') return this.scene.nodes.find((node) => node.id === this.pick.id) || null;
      return this.scene.edges.find((edge) => edge.index === this.pick.index) || null;
    }

    paint() {
      if (!this.scene) {
        this.world.innerHTML = '';
        this.over.innerHTML = '';
        this.marks.innerHTML = '';
        this.say(`Não dá para desenhar: ${this.problem} Corrija o texto do ficheiro para o voltar a ver.`);
        return;
      }
      this.svg.classList.toggle('is-review', L().hasReview(this.scene));
      this.dense = this.type === 'architecture' && this.scene.edges.length > 24;
      this.svg.classList.toggle('is-dense', this.dense);
      this.world.innerHTML = L().inner(this.scene, { marks: this.opts.marks, interactive: true, uid: this.uid });
      const noun = this.host.querySelector('[data-dgc-noun]');
      if (noun) noun.textContent = this.opts.noun || NOUN[this.type] || 'Parte';
      this.place();
      this.paintMarks();
      this.paintOver();
      this.buttons();
      this.say();
    }

    /* -------------------------------------------------------- what the code says */

    /** Compares the drawing with the code a moment after it stops changing. */
    compare(wait = 250) {
      clearTimeout(this.looking);
      if (!this.opts.look) { this.report = null; return; }
      this.looking = setTimeout(() => {
        this.report = this.diagram ? this.opts.look(this.text) : null;
        this.paintMarks();
        this.paintOver();
        this.paintInfo();
        const chip = this.host.querySelector('[data-dgc="report"]');
        if (!chip) return;
        const { errors = 0, warnings = 0, checked = 0 } = this.report || {};
        chip.hidden = !checked;
        chip.className = `btn tiny dgc-report is-${errors ? 'error' : warnings ? 'warn' : 'ok'}`;
        chip.textContent = errors || warnings ? `${errors + warnings} ${errors + warnings === 1 ? 'discrepância' : 'discrepâncias'}` : '✓ Igual ao código';
        chip.title = 'O desenho comparado com o código';
      }, wait);
    }

    /** On each part: ✓ in the code, ! something is off; and the way inside it. */
    paintMarks() {
      if (!this.marks || !this.scene) return;
      const glyph = { ok: '✓', warn: '!', error: '×' };
      let html = '';
      for (const node of this.scene.nodes) {
        const entry = this.report?.nodes.get(node.id);
        if (entry) html += `<g class="dgc-mark is-${entry.level}"><title>${esc(entry.notes.filter((note) => note.level !== 'info').map((note) => note.text).join(' ') || 'Existe no código.')}</title><circle cx="${node.x}" cy="${node.y}" r="8"/><text x="${node.x}" y="${node.y + 3.8}" text-anchor="middle">${glyph[entry.level]}</text></g>`;
        if (this.opts.opens?.(node.id, this)) {
          const [cx, cy] = [node.x + node.w - 26, node.y + node.h];
          html += `<g class="dgc-in" data-dgc-in="${esc(node.id)}" role="button" aria-label="Ver por dentro"><title>Ver por dentro</title><rect x="${cx - 15}" y="${cy - 9}" width="30" height="18" rx="9"/><path d="M${cx - 5},${cy - 2} l5,5 l5,-5"/></g>`;
        }
      }
      this.marks.innerHTML = html;
      for (const [index, entry] of this.report?.edges || []) {
        if (entry.level !== 'ok') this.world.querySelectorAll(`[data-dg-edge="${index}"]`).forEach((el) => el.classList.add(`is-${entry.level}`));
      }
    }

    place() {
      const { x, y, k } = this.view;
      const at = `translate(${x} ${y}) scale(${k})`;
      this.world.setAttribute('transform', at);
      this.over.setAttribute('transform', at);
      this.marks.setAttribute('transform', at);
      this.zoomLabel.textContent = `${Math.round(k * 100)}%`;
    }

    /** What is selected, and the four dots a line is pulled from. */
    paintOver() {
      const target = this.picked();
      if (this.dense) for (const el of this.world.querySelectorAll('[data-dg-edge]')) { const line = this.scene.edges.find((edge) => edge.index === Number(el.dataset.dgEdge))?.item; el.classList.toggle('is-near', Boolean(target && line && (this.pick.kind === 'node' ? [line.from, line.to].includes(target.id) : line === target.item))); }
      let html = '';
      if (target && this.pick.kind === 'node') {
        const { x, y, w, h } = target;
        // What this part uses in the code and the drawing leaves out: dashed, the strongest first.
        const edge = (box, to) => { const [cx, cy] = [box.x + box.w / 2, box.y + box.h / 2]; const [dx, dy] = [to.x + to.w / 2 - cx, to.y + to.h / 2 - cy]; const t = Math.min(box.w / 2 / Math.abs(dx || 1e-6), box.h / 2 / Math.abs(dy || 1e-6)); return [cx + dx * t, cy + dy * t]; };
        for (const line of (this.report?.missingLines || []).filter((entry) => entry.from === target.id || entry.to === target.id).slice(0, 6)) {
          const a = this.scene.nodes.find((node) => node.id === line.from); const b = this.scene.nodes.find((node) => node.id === line.to);
          if (a && b) html += `<path class="dgc-ghost" d="M${edge(a, b)} L${edge(b, a)}" marker-end="url(#${this.uid}-tip)"><title>${esc(line.label)}</title></path>`;
        }
        html += `<rect class="dgc-ring" x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}" rx="12"/>`;
        if (this.opts.editable && this.canLink()) {
          html += [[x + w / 2, y - 4], [x + w + 4, y + h / 2], [x + w / 2, y + h + 4], [x - 4, y + h / 2]]
            .map(([cx, cy]) => `<circle class="dgc-port" data-dgc-port="${esc(target.id)}" cx="${cx}" cy="${cy}" r="${clamp(7 / this.view.k, 6, 14)}"><title>Puxe para ligar a outra parte</title></circle>`).join('');
        }
      } else if (target) html = `<path class="dgc-line" d="${target.d}"/>`;
      if (this.tool === 'connect' && this.from) {
        const from = this.scene.nodes.find((node) => node.id === this.from);
        if (from) html += `<rect class="dgc-ring is-from" x="${from.x - 4}" y="${from.y - 4}" width="${from.w + 8}" height="${from.h + 8}" rx="12"/>`;
      }
      this.over.innerHTML = html;
    }

    buttons() {
      const set = (id, disabled, pressed) => {
        const el = this.host.querySelector(`[data-dgc="${id}"]`);
        if (!el) return;
        el.disabled = disabled;
        if (pressed !== undefined) { el.setAttribute('aria-pressed', String(pressed)); el.classList.toggle('is-on', pressed); }
      };
      set('undo', !this.undo.length);
      set('redo', !this.redo.length);
      set('connect', !this.canLink() || (this.scene?.nodes.length || 0) < 2, this.tool === 'connect');
      const own = Boolean(this.diagram?.meta?.canvas?.positions) || (this.type === 'architecture' && this.diagram?.layout?.mode === 'grid');
      set('tidy', !own);
    }

    say(message = '') {
      const empty = this.scene && !this.scene.nodes.length;
      this.hint.textContent = message || (this.tool === 'connect' ? (this.from ? 'Agora toque na parte de destino.' : 'Toque na parte de onde sai a ligação.')
        : empty ? (this.opts.editable ? 'Quadro vazio: toque duas vezes nele para criar a primeira parte.' : 'Este diagrama ainda está vazio.')
          : this.dense && !this.pick ? 'Toque numa parte para ler as suas ligações.' : '');
    }

    canLink() { return Boolean(this.spec.links || this.spec.parent); }

    kinds() { return this.opts.kinds || this.spec.kinds; }

    /* -------------------------------------------------------- zoom */

    fit(whole = false) {
      const box = this.stage.getBoundingClientRect();
      if (!this.scene || !box.width || !box.height) return;
      const pad = 28; const { x, y, w, h } = this.scene.bounds;
      const k = clamp(Math.min((box.width - pad * 2) / Math.max(1, w), (box.height - pad * 2) / Math.max(1, h)), 0.08, 1.15);
      // A big drawing opens readable, from the top; «Ajustar» shows it whole.
      const near = whole || !(this.opts.kinds || (this.opts.readable && k < 0.5)) ? k : Math.max(k, 0.7);
      // Lanes read from the left: who does it, and the first step.
      const left = near > k && this.scene.shape === 'grid' && w * near > box.width - pad * 2 ? pad : (box.width - w * near) / 2;
      this.view = { k: near, x: left - x * near, y: near > k ? Math.max(pad, (box.height - h * near) / 2) - y * near : (box.height - h * k) / 2 - y * k };
      // On a phone the readable size shows a corner only: open on the part most others use, not on an empty one.
      const hub = near > k && box.width < 640 && this.scene.shape !== 'grid' ? this.hub() : null;
      if (hub) this.view = { k: near, x: box.width / 2 - (hub.x + hub.w / 2) * near, y: box.height * 0.36 - (hub.y + hub.h / 2) * near };
      this.fitted = true;
      this.place();
      this.paintOver();
    }

    /** The part with the most lines, or nothing when no part has any. */
    hub() {
      const n = new Map();
      for (const edge of this.scene.edges) for (const id of [edge.from ?? edge.item?.from, edge.to ?? edge.item?.to]) n.set(id, (n.get(id) || 0) + 1);
      return [...this.scene.nodes].filter((node) => n.get(node.id)).sort((a, b) => n.get(b.id) - n.get(a.id))[0] || null;
    }

    zoom(factor, at = null) {
      const box = this.stage.getBoundingClientRect();
      const [px, py] = at ? [at[0] - box.left, at[1] - box.top] : [box.width / 2, box.height / 2];
      const k = clamp(this.view.k * factor, 0.08, 4);
      this.view = { k, x: px - ((px - this.view.x) * k) / this.view.k, y: py - ((py - this.view.y) * k) / this.view.k };
      this.fitted = false;
      this.place();
      this.paintOver();
    }

    toWorld(clientX, clientY) {
      const box = this.stage.getBoundingClientRect();
      return [(clientX - box.left - this.view.x) / this.view.k, (clientY - box.top - this.view.y) / this.view.k];
    }

    /* -------------------------------------------------------- changes */

    /** Applies operations as one step to undo. Typing in one field is one step, not one per letter. */
    apply(ops, { key = '', side = true } = {}) {
      const before = this.text;
      let after = before;
      for (const op of [].concat(ops)) after = E().edit(after, op);
      if (after === before) return false;
      const now = Date.now();
      if (!(key && this.lastKey === key && now - this.lastAt < 1500)) { this.undo.push(before); if (this.undo.length > 100) this.undo.shift(); }
      this.lastKey = key;
      this.lastAt = now;
      this.redo = [];
      this.show(after, side);
      return true;
    }

    show(text, side = true) {
      this.text = text;
      this.opts.text = text;
      this.read();
      this.paint();
      if (side) this.paintSide();
      this.compare();
      this.opts.onChange?.(text);
    }

    /** Another whole drawing in place of this one, as one step to undo. */
    replace(text) {
      if (text === this.text) return;
      this.undo.push(this.text);
      this.redo = [];
      this.lastKey = '';
      this.show(text);
    }

    step(from, to) {
      if (!from.length) return;
      to.push(this.text);
      this.lastKey = '';
      this.show(from.pop());
    }

    /** Selects and brings into view: from a list of what is off. */
    focusOn(pick) {
      this.select(pick, { tell: false });
      const target = this.picked();
      if (target) this.reveal(pick.kind === 'node' ? pick.id : target.item.from);
    }

    select(pick, { tell = true } = {}) {
      this.pick = pick;
      this.paintOver();
      this.paintSide();
      this.say();
      const target = this.picked();
      if (!tell || !target) return;
      if (pick.kind === 'node') this.opts.onPart?.({ kind: 'node', id: target.id, label: String(target.item.label || target.item.title || target.item.name || target.id), path: this.opts.path || '' });
      else this.opts.onPart?.({ kind: 'edge', id: String(target.item.id || `${target.item.from}->${target.item.to}`), from: target.item.from, to: target.item.to, label: String(target.item.label || ''), path: this.opts.path || '' });
    }

    places() { return Object.fromEntries(this.scene.nodes.map((node) => [node.id, [node.x, node.y]])); }

    /** The lane/column (or stage) and the place in it under a point of a workflow or data flow. */
    cellAt([x, y], except = '') {
      const { starts, widths, gap, cells, flow, max } = this.scene.grid;
      let col = starts.findIndex((start, at) => x < start + widths[at] + gap / 2);
      if (col < 0) col = starts.length;
      col = Math.min(col, max);
      let lane = cells.findIndex((cell) => y < cell.y + cell.h);
      if (lane < 0) lane = cells.length - 1;
      const row = this.scene.nodes.filter((node) => node.id !== except && node.y + node.h / 2 < y
        && (flow ? Number(node.item.stage || 0) === col : Number(node.item.col || 0) === col && node.item.lane === this.diagram.lanes[lane]?.id)).length;
      return { col, lane, row };
    }

    /** A new part where the person pointed, or linked to what is selected; then its name, ready to type. */
    add({ type = '', at = null, from = '' } = {}) {
      const source = from || (!at && this.pick?.kind === 'node' ? this.pick.id : '');
      const before = new Set(this.scene.nodes.map((node) => node.id));
      const label = `${NOUN[this.type] === 'Tabela' || NOUN[this.type] === 'Classe' ? 'Nova' : NOUN[this.type] && this.type !== 'class' ? 'Novo' : 'Nova'} ${(NOUN[this.type] || 'parte').toLowerCase()}`;
      // `starts`: the type a part is born with, when the page has its own types.
      const op = { op: 'addPart', label, type: type || this.opts.starts || '', free: Boolean(this.opts.kinds) };
      const ops = [];
      if (this.scene.shape === 'grid') {
        const beside = this.scene.nodes.find((node) => node.id === source);
        const cell = at ? this.cellAt(at) : beside ? { col: Math.min(this.scene.grid.max, Number(this.scene.grid.flow ? beside.item.stage : beside.item.col) + 1 || 0), lane: Math.max(0, (this.diagram.lanes || []).findIndex((lane) => lane.id === beside.item.lane)) } : null;
        if (cell) { op.col = cell.col; op.stage = cell.col; op.lane = this.diagram.lanes?.[cell.lane]?.id; }
      } else if (this.scene.shape === 'graph') {
        const beside = this.scene.nodes.find((node) => node.id === source);
        const own = this.diagram.meta?.canvas?.positions;
        if (at || own) {
          if (!own) ops.push({ op: 'positions', value: this.places() });
          op.at = at ? [at[0] - 80, at[1] - 28] : beside ? [beside.x, beside.y + beside.h + 70] : [this.scene.bounds.x, this.scene.bounds.y + this.scene.bounds.h + 50];
        }
        if (this.spec.parent && source) op.parent = source;
      }
      ops.push(op);
      let text = this.text;
      for (const entry of ops) text = E().edit(text, entry);
      const id = (A().parse(text).diagram?.[this.spec.parts] || []).map((part) => part.id).find((entry) => !before.has(entry));
      if (source && this.spec.links && id) ops.push({ op: 'addLink', from: source, to: id });
      this.apply(ops);
      if (!id) return;
      this.select({ kind: 'node', id }, { tell: false });
      this.reveal(id);
      this.fresh = id;
      this.rename();
    }

    link(from, to) {
      if (!from || !to) return;
      if (this.spec.parent) {
        // A tree: what the line is pulled from holds what it is pulled to; never itself or one of its own.
        for (let at = this.part(from); at; at = this.part(at.parent)) if (at.id === to) { this.say('Uma parte não pode ficar dentro de si própria.'); return; }
        this.apply({ op: 'part', id: to, field: 'parent', value: from });
        return;
      }
      if (!this.apply({ op: 'addLink', from, to })) return;
      this.select({ kind: 'edge', index: (this.diagram[this.spec.links] || []).length - 1 }, { tell: false });
      this.side?.querySelector('[data-dgc-l="label"]')?.focus();
    }

    part(id) { return (this.diagram?.[this.spec.parts] || []).find((entry) => entry.id === id); }

    remove() {
      if (!this.opts.editable || !this.pick) return;
      const pick = this.pick;
      this.pick = null;
      if (pick.kind === 'node') this.apply({ op: 'removePart', id: pick.id });
      else if (pick.child) this.apply({ op: 'part', id: pick.child, field: 'parent', value: '' });
      else this.apply({ op: 'removeLink', index: pick.index });
    }

    /** Brings a part into view when the zoom has it off the edge. */
    reveal(id) {
      const node = this.scene.nodes.find((entry) => entry.id === id);
      const box = this.stage.getBoundingClientRect();
      if (!node || !box.width) return;
      const [x, y, k] = [node.x * this.view.k + this.view.x, node.y * this.view.k + this.view.y, this.view.k];
      if (x > 8 && y > 8 && x + node.w * k < box.width - 8 && y + node.h * k < box.height - 8) return;
      this.view.x += box.width / 2 - (x + (node.w * k) / 2);
      this.view.y += box.height / 2 - (y + (node.h * k) / 2);
      this.fitted = false;
      this.place();
      this.paintOver();
    }

    /** The name, typed over the part (or the words of a line) where it is. */
    rename() {
      const target = this.picked();
      if (!target || !this.opts.editable) return;
      this.stage.querySelector('.dgc-type')?.remove();
      const node = this.pick.kind === 'node';
      const pick = this.pick;
      const spot = node ? target : target.label || { x: target.curves[0][0][0], y: target.curves[0][0][1], w: 120, h: 20 };
      const value = node ? target.item[this.spec.label || 'label'] || '' : target.item.label || '';
      const input = document.createElement('input');
      input.className = 'dgc-type ios-input';
      input.value = value;
      input.setAttribute('aria-label', node ? 'Nome' : 'Texto da ligação');
      const wide = Math.max(170, spot.w * this.view.k);
      const box = this.stage.getBoundingClientRect();
      input.style.width = `${wide}px`;
      input.style.left = `${clamp(spot.x * this.view.k + this.view.x + (spot.w * this.view.k - wide) / 2, 4, Math.max(4, box.width - wide - 4))}px`;
      input.style.top = `${clamp((spot.y + spot.h / 2) * this.view.k + this.view.y - 18, 4, Math.max(4, box.height - 40))}px`;
      let done = false;
      const end = (keep) => {
        if (done) return;
        done = true;
        const next = input.value;
        input.remove();
        const fresh = node && this.fresh === pick.id;
        this.fresh = '';
        if (fresh && keep && next.trim() && next !== value) {
          // The name the part was created for: its id is made from it, not from «Nova parte».
          const at = this.diagram[this.spec.parts].findIndex((entry) => entry.id === pick.id);
          const named = E().edit(this.text, { op: 'named', id: pick.id, label: next });
          const id = A().parse(named).diagram[this.spec.parts][at].id;
          this.pick = { kind: 'node', id };
          this.apply({ op: 'named', id: pick.id, label: next });
        } else if (keep && next !== value) this.apply(node ? { op: 'part', id: pick.id, field: 'label', value: next } : { op: 'link', index: pick.index, field: 'label', value: next });
        this.stage.focus({ preventScroll: true });
      };
      input.addEventListener('keydown', (event) => { event.stopPropagation(); if (event.key === 'Enter') end(true); else if (event.key === 'Escape') end(false); });
      input.addEventListener('blur', () => end(true));
      input.addEventListener('pointerdown', (event) => event.stopPropagation());
      this.stage.appendChild(input);
      input.focus({ preventScroll: true });
      input.select();
    }

    /* -------------------------------------------------------- hands: mouse, finger, keyboard */

    hit(event) {
      const el = document.elementFromPoint(event.clientX, event.clientY);
      if (!el || !this.svg.contains(el)) return {};
      const port = el.closest('[data-dgc-port]');
      const into = el.closest('[data-dgc-in]');
      const node = el.closest('[data-dg-node]');
      const edge = el.closest('[data-dg-edge]');
      return { into: into?.dataset.dgcIn, port: port?.dataset.dgcPort, node: node?.dataset.dgNode, edge: edge ? Number(edge.dataset.dgEdge) : null, child: edge?.dataset.dgParent };
    }

    listen() {
      const { stage, host } = this;
      host.onclick = (event) => this.click(event);
      stage.onpointerdown = (event) => this.down(event);
      stage.onpointermove = (event) => this.move(event);
      stage.onpointerup = (event) => this.up(event);
      stage.onpointercancel = (event) => { this.pointers.delete(event.pointerId); this.drag = null; this.read(); this.paint(); };
      stage.ondblclick = (event) => this.double(event);
      stage.onkeydown = (event) => this.key(event);
      stage.addEventListener('wheel', (event) => {
        // Pinch or Ctrl zooms. A plain wheel moves the board only where the board is the page (edit, full screen).
        if (event.ctrlKey || event.metaKey) { event.preventDefault(); this.zoom(Math.exp(-event.deltaY * 0.01), [event.clientX, event.clientY]); return; }
        if (!this.opts.editable && !this.opts.tall) return;
        event.preventDefault();
        this.view.x -= event.shiftKey ? event.deltaY : event.deltaX;
        this.view.y -= event.shiftKey ? 0 : event.deltaY;
        this.fitted = false;
        this.place();
      }, { passive: false });
      if (this.side) {
        this.side.oninput = (event) => (event.target.closest('[data-dgc-info]') ? this.opts.onPanel?.(event, this) : this.typed(event.target, false));
        this.side.onchange = (event) => (event.target.closest('[data-dgc-info]') ? this.opts.onPanel?.(event, this) : this.typed(event.target, true));
      }
    }

    down(event) {
      if (event.button > 0 || event.target.closest?.('.dgc-type')) return;
      this.stage.querySelector('.dgc-type')?.blur();
      this.stage.focus({ preventScroll: true });
      this.palette.hidden = true;
      this.pointers.set(event.pointerId, [event.clientX, event.clientY]);
      this.stage.setPointerCapture(event.pointerId);
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.drag = { mode: 'pinch', gap: Math.hypot(a[0] - b[0], a[1] - b[1]) };
        return;
      }
      const hit = this.hit(event);
      const start = { at: [event.clientX, event.clientY], world: this.toWorld(event.clientX, event.clientY), hit, moved: false };
      if (this.opts.editable && hit.port) this.drag = { ...start, mode: 'link', from: hit.port };
      else if (this.opts.editable && hit.node && this.scene.movable && this.tool !== 'connect') {
        const node = this.scene.nodes.find((entry) => entry.id === hit.node);
        this.drag = { ...start, mode: 'part', id: hit.node, from: [node.x, node.y], places: this.places() };
      } else this.drag = { ...start, mode: 'pan', from: [this.view.x, this.view.y] };
    }

    move(event) {
      if (!this.pointers.has(event.pointerId)) return;
      this.pointers.set(event.pointerId, [event.clientX, event.clientY]);
      const drag = this.drag;
      if (!drag) return;
      if (drag.mode === 'pinch') {
        const [a, b] = [...this.pointers.values()];
        if (!b) return;
        const gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
        this.zoom(gap / Math.max(1, drag.gap), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
        drag.gap = gap;
        return;
      }
      const dx = event.clientX - drag.at[0]; const dy = event.clientY - drag.at[1];
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      drag.now = this.toWorld(event.clientX, event.clientY);
      if (this.frame) return;
      this.frame = requestAnimationFrame(() => { this.frame = 0; if (this.drag) this.dragging(event, dx, dy); });
    }

    dragging(event, dx, dy) {
      const drag = this.drag;
      if (drag.mode === 'pan') {
        const [x, y] = this.pointers.values().next().value || drag.at;
        this.view.x = drag.from[0] + x - drag.at[0];
        this.view.y = drag.from[1] + y - drag.at[1];
        this.fitted = false;
        this.place();
      } else if (drag.mode === 'link') {
        const from = this.scene.nodes.find((node) => node.id === drag.from);
        const over = this.nodeAt(drag.now, drag.from);
        this.paintOver();
        this.over.insertAdjacentHTML('beforeend', `<path class="dgc-line is-new" d="M${from.x + from.w / 2},${from.y + from.h / 2} L${drag.now[0]},${drag.now[1]}"/>${over ? `<rect class="dgc-ring is-from" x="${over.x - 4}" y="${over.y - 4}" width="${over.w + 8}" height="${over.h + 8}" rx="12"/>` : ''}`);
        this.say(over ? 'Largue para ligar.' : this.spec.links || this.spec.parent ? 'Largue numa parte para a ligar, ou no vazio para criar outra.' : '');
      } else if (drag.mode === 'part') {
        const to = [drag.from[0] + drag.now[0] - drag.world[0], drag.from[1] + drag.now[1] - drag.world[1]];
        if (this.scene.shape === 'graph') {
          // Eight to the step, so things line up without trying.
          drag.places[drag.id] = to.map((value) => Math.round(value / 8) * 8);
          const ghost = JSON.parse(this.text);
          ghost.meta = { ...(ghost.meta || {}), canvas: { positions: drag.places } };
          const { bounds } = this.scene;
          this.scene = L().scene(ghost);
          this.scene.bounds = bounds;
          this.pick = { kind: 'node', id: drag.id };
          this.world.innerHTML = L().inner(this.scene, { marks: this.opts.marks, interactive: true, uid: this.uid });
          this.paintMarks();
          this.paintOver();
        } else {
          const el = this.world.querySelector(`[data-dg-node="${CSS.escape(drag.id)}"]`);
          el?.setAttribute('transform', `translate(${to[0] - drag.from[0]} ${this.scene.shape === 'sequence' ? 0 : to[1] - drag.from[1]})`);
          el?.classList.add('dgc-moving');
          this.marks.innerHTML = '';
          this.over.innerHTML = '';
        }
      }
    }

    nodeAt([x, y], except = '') { return this.scene.nodes.find((node) => node.id !== except && x > node.x && x < node.x + node.w && y > node.y && y < node.y + node.h); }

    up(event) {
      this.pointers.delete(event.pointerId);
      const drag = this.drag;
      this.drag = null;
      if (this.frame) { cancelAnimationFrame(this.frame); this.frame = 0; }
      if (!drag || drag.mode === 'pinch') return;
      if (!drag.moved) { this.tap(drag.hit); return; }
      const now = this.toWorld(event.clientX, event.clientY);
      if (drag.mode === 'link') {
        const over = this.nodeAt(now, '');
        if (over && over.id !== drag.from) this.link(drag.from, over.id);
        else if (!over) this.add({ at: now, from: drag.from });
        else { this.paintOver(); this.say(); }
      } else if (drag.mode === 'part') {
        this.pick = { kind: 'node', id: drag.id };
        if (this.scene.shape === 'graph') {
          drag.places[drag.id] = [0, 1].map((n) => Math.round((drag.from[n] + now[n] - drag.world[n]) / 8) * 8);
          this.fitted = false;
          this.apply({ op: 'positions', value: drag.places });
        } else if (this.scene.shape === 'grid') {
          const node = this.scene.nodes.find((entry) => entry.id === drag.id);
          const middle = [node.x + node.w / 2 + now[0] - drag.world[0], node.y + node.h / 2 + now[1] - drag.world[1]];
          if (!this.apply({ op: 'cell', id: drag.id, ...this.cellAt(middle, drag.id) })) this.paint();
        } else {
          const node = this.scene.nodes.find((entry) => entry.id === drag.id);
          const middle = node.x + node.w / 2 + now[0] - drag.world[0];
          const to = this.scene.nodes.filter((entry) => entry.id !== drag.id && entry.x + entry.w / 2 < middle).length;
          if (!this.apply({ op: 'order', id: drag.id, to })) this.paint();
        }
      }
    }

    tap(hit) {
      if (hit.into) { this.opts.onInside?.(hit.into, this); return; }
      if (this.tool === 'connect') {
        if (!hit.node) { this.from = ''; this.paintOver(); this.say(); return; }
        if (!this.from) { this.from = hit.node; this.paintOver(); this.say(); return; }
        const from = this.from;
        this.from = '';
        this.tool = '';
        this.link(from, hit.node);
        this.buttons();
        this.say();
        return;
      }
      if (hit.node) this.select({ kind: 'node', id: hit.node });
      else if (hit.child) { this.pick = { kind: 'edge', index: hit.edge, child: hit.child }; this.paintOver(); this.paintSide(); }
      else if (Number.isInteger(hit.edge)) this.select({ kind: 'edge', index: hit.edge });
      else if (this.pick) { this.pick = null; this.paintOver(); this.paintSide(); }
    }

    double(event) {
      if (event.target.closest?.('.dgc-type')) return;
      const hit = this.hit(event);
      if (hit.into) return;
      if (hit.node) {
        const item = this.part(hit.node);
        const href = item?.drilldowns?.[0]?.href || item?.href;
        if (!this.opts.editable) { if (this.opts.opens?.(hit.node, this)) this.opts.onInside?.(hit.node, this); else if (href) this.opts.onDrill?.({ kind: 'drill', file: A().fileOfHref(href) }); else this.opts.onOpen?.(hit.node, this); return; }
        this.select({ kind: 'node', id: hit.node }, { tell: false });
        this.rename();
      } else if (!this.opts.editable) return;
      else if (Number.isInteger(hit.edge) && !hit.child) { this.select({ kind: 'edge', index: hit.edge }, { tell: false }); this.rename(); }
      else this.add({ at: this.toWorld(event.clientX, event.clientY) });
    }

    key(event) {
      if (event.target.closest?.('.dgc-type')) return;
      const command = event.ctrlKey || event.metaKey;
      const letter = event.key.toLowerCase();
      const focused = event.target.closest?.('[data-dg-node]')?.dataset.dgNode;
      const done = () => { event.preventDefault(); event.stopPropagation(); };
      if (event.key === 'Escape' && (this.pick || this.tool)) { this.tool = ''; this.from = ''; this.pick = null; this.buttons(); this.paintOver(); this.paintSide(); this.say(); done(); return; }
      if ((event.key === 'Enter' || event.key === ' ') && focused && this.pick?.id !== focused) { this.tap({ node: focused }); done(); return; }
      if (!this.opts.editable) return;
      if (command && letter === 'z') { if (event.shiftKey) this.step(this.redo, this.undo); else this.step(this.undo, this.redo); done(); }
      else if (command && letter === 'y') { this.step(this.redo, this.undo); done(); }
      else if (command && letter === 'd' && this.pick?.kind === 'node') { this.apply({ op: 'duplicate', id: this.pick.id }); done(); }
      else if ((event.key === 'Delete' || event.key === 'Backspace') && this.pick) { this.remove(); done(); }
      else if ((event.key === 'Enter' || event.key === 'F2') && this.pick) { this.rename(); done(); }
      else if (/^Arrow/.test(event.key) && this.pick?.kind === 'node' && this.scene.shape === 'graph') {
        const [dx, dy] = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[event.key];
        const places = this.places();
        places[this.pick.id] = [places[this.pick.id][0] + dx, places[this.pick.id][1] + dy];
        this.fitted = false;
        this.apply({ op: 'positions', value: places }, { key: `move:${this.pick.id}`, side: false });
        done();
      }
    }

    click(event) {
      const kind = event.target.closest('[data-dgc-kind]');
      if (kind) { this.palette.hidden = true; this.add({ type: kind.dataset.dgcKind }); return; }
      const act = event.target.closest('[data-dgc]')?.dataset.dgc;
      if (!act) { if (event.target.closest('[data-dgc-info]')) this.opts.onPanel?.(event, this); return; }
      const index = Number(event.target.closest('[data-dgc]').dataset.index);
      if (act === 'in' || act === 'out') this.zoom(act === 'in' ? 1.25 : 0.8);
      else if (act === 'fit') this.fit(true);
      else if (act === 'report') { this.pick = null; this.paintOver(); this.paintSide(); this.side?.querySelector('[data-dgc-info]')?.scrollIntoView({ block: 'nearest' }); }
      else if (act === 'svg' || act === 'png') this.save(act);
      else if (act === 'archify') this.opts.onArchify?.();
      else if (act === 'undo') this.step(this.undo, this.redo);
      else if (act === 'redo') this.step(this.redo, this.undo);
      else if (act === 'tidy') { this.fitted = true; this.apply({ op: 'positions', value: null }); this.fit(); }
      else if (act === 'connect') { this.tool = this.tool === 'connect' ? '' : 'connect'; this.from = this.tool && this.pick?.kind === 'node' ? this.pick.id : ''; this.buttons(); this.paintOver(); this.say(); }
      else if (act === 'add') {
        if (!this.kinds()) { this.add(); return; }
        this.palette.innerHTML = this.kinds().map(([id, label]) => `<button type="button" class="btn tiny dgc-kind dg-node k-${id}" data-dgc-kind="${id}"><i></i>${esc(label)}</button>`).join('');
        this.palette.hidden = !this.palette.hidden;
        event.target.closest('[data-dgc]').setAttribute('aria-expanded', String(!this.palette.hidden));
      } else if (act === 'remove') this.remove();
      else if (act === 'duplicate') this.apply({ op: 'duplicate', id: this.pick.id });
      else if (act === 'swap') this.apply({ op: 'swap', index: this.pick.index });
      else if (act === 'earlier' || act === 'later') this.apply({ op: 'linkOrder', index: this.pick.index, by: act === 'later' ? 1 : -1 });
      else if (act === 'down') this.opts.onDrill?.({ kind: 'drill', file: A().fileOfHref(this.picked()?.item.drilldowns?.[0]?.href || this.picked()?.item.href) });
      else if (act === 'addLane') this.apply({ op: 'addLane' });
      else if (act === 'addStage') this.apply({ op: 'addStage' });
      else if (act === 'removeLane' || act === 'removeStage') this.apply({ op: act, index });
    }

    /* -------------------------------------------------------- the panel: what is selected */

    /** A field of the panel changed. Names and texts as they are typed; the rest when chosen. */
    typed(el, settled) {
      const value = el.value;
      const live = el.matches('input:not([type="date"]):not([type="datetime-local"]):not([type="number"])') && !el.hasAttribute('data-dgc-late');
      if (live === settled) return;
      const opts = live ? { key: `${this.pick?.id ?? this.pick?.index ?? ''}:${el.name || Object.keys(el.dataset).join()}`, side: false } : {};
      if (el.dataset.dgcP) this.apply({ op: 'part', id: this.pick.id, field: el.dataset.dgcP, value, label: el.selectedOptions?.[0]?.textContent || '' }, opts);
      else if (el.dataset.dgcL) this.apply({ op: 'link', index: this.pick.index, field: el.dataset.dgcL, value }, opts);
      else if (el.dataset.dgcR) {
        const item = this.picked().item;
        const label = A().writeRelation({ ...A().readRelation(item.label), [el.dataset.dgcR]: value });
        const drawn = A().RELATIONS.find(([id]) => id === value);
        this.apply([{ op: 'link', index: this.pick.index, field: 'label', value: label }, ...(el.dataset.dgcR === 'kind' && drawn ? [{ op: 'link', index: this.pick.index, field: 'variant', value: drawn[2] }] : [])], opts);
        // The way the line is drawn follows its type: the panel says so.
        if (!live) this.paintSide();
      }
      else if (el.hasAttribute('data-dgc-title')) this.apply({ op: 'title', value }, opts);
      else if (el.hasAttribute('data-dgc-up')) this.apply({ op: 'parentHref', value }, opts);
      else if (el.hasAttribute('data-dgc-group')) this.apply({ op: 'group', id: this.pick.id, label: value });
      else if (el.dataset.dgcLane) this.apply({ op: this.scene.grid.flow ? 'stage' : 'lane', index: Number(el.dataset.dgcLane), value }, opts);
    }

    paintSide() {
      if (!this.side || !this.scene) { if (this.side) this.side.innerHTML = ''; return; }
      const target = this.picked();
      const fields = !this.opts.editable ? '' : !target ? this.wholePanel() : this.pick.kind === 'node' ? this.partPanel(target.item) : this.linkPanel(target.item);
      this.side.innerHTML = `${fields}<div class="dgc-info" data-dgc-info></div>`;
      this.side.scrollTop = 0;
      this.paintInfo();
    }

    /** On these pages, nothing picked is a line of help below: the drawing has the whole width. The view stays where it was. */
    foldSide() {
      if (!this.opts.kinds) return;
      const alone = !this.pick && !this.side.querySelector('[data-dgc-info]').innerHTML.trim();
      if (this.side.classList.contains('is-alone') !== alone) { if (!alone) this.fitted = false; this.side.classList.toggle('is-alone', alone); }
    }

    /** What was picked at the right edge is not left under the panel that opened. */
    keepInSight() {
      const node = this.drag || this.pick?.kind !== 'node' ? null : this.scene?.nodes.find((entry) => entry.id === this.pick.id);
      const room = this.stage.getBoundingClientRect().width;
      const over = node ? this.view.x + (node.x + node.w) * this.view.k + 24 - room : 0;
      if (over > 0) { this.view = { ...this.view, x: this.view.x - over }; this.place(); this.paintOver(); }
    }

    /** The part of the panel that comes from the code: painted alone, so a field being typed in stays. */
    paintInfo() {
      const info = this.side?.querySelector('[data-dgc-info]');
      if (!info || info.contains(document.activeElement) && document.activeElement.matches('input, textarea')) return;
      info.innerHTML = this.opts.panel?.(this.pick && this.picked() ? { ...this.pick, item: this.picked().item } : null, this) || '';
      this.foldSide();
    }

    /** What is around the drawing changed (the code was read): marks and panel again. */
    refresh() { this.compare(0); this.paintMarks(); this.paintInfo(); }

    static field(label, control) { return `<label class="dgc-field"><span>${esc(label)}</span>${control}</label>`; }

    static choice(attr, pairs, value) {
      return `<select class="ios-input" ${attr}>${pairs.map(([id, label]) => `<option value="${esc(id)}" ${String(value ?? '') === String(id) ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
    }

    wholePanel() {
      const { field, choice } = Board;
      const d = this.diagram;
      const lanes = this.scene.grid ? (this.scene.grid.flow ? d.stages : d.lanes) || [] : null;
      const stages = this.scene.grid?.flow;
      return `
        ${this.opts.kinds ? '' : field('Título', `<input class="ios-input" data-dgc-title value="${esc(d.meta?.title || '')}" />`)}
        ${this.spec.layers && this.opts.diagrams?.length ? field('Camada acima', choice('data-dgc-up', [['', '— nenhuma —'], ...this.opts.diagrams.map((entry) => [entry.href, entry.label])], d.meta?.parentHref)) : ''}
        ${lanes ? `<div class="dgc-field"><span>${stages ? 'Etapas' : this.opts.lanes || 'Quem faz (raias)'}</span>${lanes.map((lane, index) => `
          <div class="dgc-row"><input class="ios-input" data-dgc-lane="${index}" value="${esc(lane.label || '')}" aria-label="${stages ? 'Etapa' : 'Raia'} ${index + 1}" />${lanes.length > 1 ? `<button type="button" class="btn tiny" data-dgc="${stages ? 'removeStage' : 'removeLane'}" data-index="${index}" aria-label="Remover ${esc(lane.label || '')}">×</button>` : ''}</div>`).join('')}
          ${!stages || lanes.length < 5 ? `<button type="button" class="btn tiny" data-dgc="${stages ? 'addStage' : 'addLane'}">+ ${stages ? 'Etapa' : this.opts.lanes ? 'Pessoa ou sistema' : 'Raia'}</button>` : ''}</div>` : ''}
        <details class="dgc-helpfold" ${this.scene.nodes.length < 2 ? 'open' : ''}><summary>Como se desenha</summary><ul class="dgc-help">
          <li>Toque duas vezes no quadro para criar.</li>
          <li>Toque numa parte para a mudar aqui.</li>
          ${this.scene.movable ? `<li>${this.scene.shape === 'graph' ? 'Arraste-a para a mudar de sítio.' : this.scene.shape === 'grid' ? `Arraste-a para outra ${stages ? 'etapa' : 'raia ou coluna'}.` : 'Arraste um participante para trocar a ordem.'}</li>` : ''}
          ${this.canLink() ? '<li>Puxe um dos pontos dourados até outra parte para as ligar.</li>' : ''}
          ${this.opts.kinds && !this.opts.opens ? '' : '<li>A seta por baixo de uma parte mostra-a por dentro, até às funções.</li>'}
          <li>Delete apaga, Ctrl+Z desfaz.</li>
        </ul></details>`;
    }

    partPanel(item) {
      const { field, choice } = Board;
      const name = this.spec.label || 'label';
      const input = (key, value, extra = '') => `<input class="ios-input" data-dgc-p="${key}" value="${esc(value ?? '')}" ${extra} />`;
      const area = (key, value, rows, hint) => `<textarea class="ios-input dgc-area" data-dgc-p="${key}" rows="${rows}" placeholder="${esc(hint)}" spellcheck="false">${esc(value)}</textarea>`;
      const type = this.type;
      const href = item.drilldowns?.[0]?.href || item.href || '';
      const group = (this.diagram.boundaries || []).find((entry) => (entry.wraps || []).includes(item.id))?.label || '';
      const others = (this.diagram[this.spec.parts] || []).filter((entry) => entry.id !== item.id).map((entry) => [entry.id, entry[name] || entry.id]);
      return `
        ${field('Nome', input('label', item[name]))}
        ${this.kinds() ? field('Tipo', choice('data-dgc-p="type"', this.kinds(), item.type)) : ''}
        ${this.opts.kinds && type === 'architecture' ? field('Tecnologia', input('tech', item.tech, 'placeholder="ex.: Node e Express"')) : ''}
        ${type === 'class' ? field('Tipo', choice('data-dgc-p="kind"', CLASS_KIND, item.kind)) : ''}
        ${this.spec.sub || ['erd', 'class', 'lifecycle', 'sequence', 'tree'].includes(type) ? field(this.opts.detail?.[0] || 'Detalhe', input('sublabel', item.sublabel, `placeholder="${this.opts.detail ? esc(this.opts.detail[1]) : this.opts.kinds ? 'o que faz, numa frase' : 'o que faz, com que tecnologia'}"`)) : ''}
        ${this.spec.parent ? field('Dentro de', choice('data-dgc-p="parent"', [['', '— é a raiz —'], ...others], item.parent)) : ''}
        ${type === 'erd' ? field('Campos, um por linha', area('fieldLines', E().fieldsText(item.attributes, '\n'), Math.min(14, (item.attributes?.length || 0) + 2), 'id inteiro pk\ncliente_id inteiro fk clientes.id')) : ''}
        ${type === 'class' ? `${field('Atributos, um por linha', area('fieldLines', E().fieldsText(item.attributes, '\n'), 4, 'total number'))}${field('Métodos, um por linha', area('methodLines', E().methodsText(item.methods), 4, 'pagar(valor: number) void'))}` : ''}
        ${type === 'timeline' ? `${field('Quando', `<input type="datetime-local" class="ios-input" data-dgc-p="at" value="${esc(String(item.at || '').slice(0, 16))}" />`)}${field('Tipo', choice('data-dgc-p="kind"', EVENT, item.kind || 'default'))}${field('Detalhe', input('detail', item.detail))}` : ''}
        ${type === 'waterfall' ? `<div class="dgc-row">${field('Começa', input('start', item.start, 'type="number" min="0"'))}${field('Acaba', input('end', item.end ?? (Number(item.start) || 0) + (Number(item.duration) || 0), 'type="number" min="0"'))}</div>${field('Dentro de', choice('data-dgc-p="parent"', [['', '—'], ...others], item.parent))}${field('Como correu', choice('data-dgc-p="status"', STATUS, item.status))}` : ''}
        ${type === 'architecture' ? field('Grupo (caixa à volta)', `<input class="ios-input" data-dgc-group data-dgc-late list="${this.uid}-groups" value="${esc(group)}" placeholder="ex.: Um servidor" /><datalist id="${this.uid}-groups">${(this.diagram.boundaries || []).map((entry) => `<option value="${esc(entry.label)}"></option>`).join('')}</datalist>`) : ''}
        ${this.opts.panel ? '' : field('Pasta do código', input('code', item.sources?.[0]?.path || '', 'data-dgc-late placeholder="ex.: server/lib"'))}
        ${this.spec.layers && this.opts.diagrams?.length ? field('Abre noutro diagrama', choice('data-dgc-p="drill"', [['', '— nenhum —'], ...this.opts.diagrams.map((entry) => [entry.href, entry.label])], href)) : ''}
        <div class="dgc-row">
          ${href && this.opts.onDrill ? '<button type="button" class="btn tiny" data-dgc="down">↓ Abrir</button>' : ''}
          <button type="button" class="btn tiny" data-dgc="duplicate">Duplicar</button>
          <button type="button" class="btn tiny dgc-danger" data-dgc="remove">Apagar</button>
        </div>`;
    }

    /** What the line means: what for, which type of relation, and how it is done (C4). */
    relationFields(item) {
      const { field, choice } = Board;
      const now = A().readRelation(item.label);
      return `
        ${field('Para quê', `<input class="ios-input" data-dgc-r="text" value="${esc(now.text)}" placeholder="ex.: guarda as marcações" />`)}
        ${field('Tipo de relação', choice('data-dgc-r="kind"', [['', '— por dizer —'], ...A().RELATIONS.map(([id, words]) => [id, words])], now.kind))}
        ${field('Como', `<input class="ios-input" data-dgc-r="how" value="${esc(now.how)}" placeholder="ex.: HTTPS, SQL" />`)}`;
    }

    linkPanel(item) {
      const { field, choice } = Board;
      if (this.pick.child) return '<p class="ios-footnote">Esta linha diz que uma parte está dentro da outra.</p><div class="dgc-row"><button type="button" class="btn tiny dgc-danger" data-dgc="remove">Separar</button></div>';
      const name = this.spec.label || 'label';
      const parts = (this.diagram[this.spec.parts] || []).map((entry) => [entry.id, entry[name] || entry.id]);
      const many = [['one', 'um'], ['many', 'vários']];
      return `
        ${this.type === 'architecture' ? this.relationFields(item) : field('Texto', `<input class="ios-input" data-dgc-l="label" value="${esc(item.label || '')}" placeholder="o que pede, envia ou faz" />`)}
        ${field('De', choice('data-dgc-l="from"', parts, item.from))}
        ${this.type === 'erd' ? field('De cada lado: origem', choice('data-dgc-l="fromCardinality"', many, item.fromCardinality)) : ''}
        ${field('Para', choice('data-dgc-l="to"', parts, item.to))}
        ${this.type === 'erd' ? field('Destino', choice('data-dgc-l="toCardinality"', many, item.toCardinality)) : ''}
        ${this.type === 'class' ? field('Relação', choice('data-dgc-l="kind"', RELATION, item.kind)) : this.type === 'erd' ? '' : field('Linha', choice('data-dgc-l="variant"', this.type === 'sequence' ? [...VARIANT, ['return', 'Resposta']] : VARIANT, item.variant || 'default'))}
        <div class="dgc-row">
          ${this.type === 'sequence' ? '<button type="button" class="btn tiny" data-dgc="earlier">↑ Antes</button><button type="button" class="btn tiny" data-dgc="later">↓ Depois</button>' : ''}
          <button type="button" class="btn tiny" data-dgc="swap">⇄ Inverter</button>
          <button type="button" class="btn tiny dgc-danger" data-dgc="remove">Apagar ${LINK_NOUN[this.type] || 'ligação'}</button>
        </div>`;
    }

    /* -------------------------------------------------------- a picture of it */

    async save(kind) {
      if (!this.scene) return;
      const name = `${String(this.scene.title || 'diagrama').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'diagrama'}.${kind}`;
      const markup = L().svg(this.scene);
      let blob = new Blob([markup], { type: 'image/svg+xml' });
      if (kind === 'png') {
        const url = URL.createObjectURL(blob);
        try {
          const image = new Image();
          await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
          const sheet = document.createElement('canvas');
          const scale = Math.min(2, 8000 / Math.max(image.width, image.height));
          sheet.width = Math.round(image.width * scale); sheet.height = Math.round(image.height * scale);
          sheet.getContext('2d').drawImage(image, 0, 0, sheet.width, sheet.height);
          blob = await new Promise((resolve) => { sheet.toBlob(resolve, 'image/png'); });
        } catch { window.showToast?.('Não foi possível fazer o PNG. Guarde em SVG.', 'error'); return; } finally { URL.revokeObjectURL(url); }
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }
  }

  function mount(host, opts) {
    if (!host) return null;
    style();
    let board = boards.get(host);
    if (!board) { board = new Board(host); boards.set(host, board); }
    board.update({ ...opts, text: String(opts.text ?? '') });
    return board;
  }

  /* ------------------------------------------------------------ «Novo diagrama» */

  /** A small drawing of a type's starting example, for the gallery. */
  function preview(typeId) {
    const made = L().scene(A().parse(A().template(typeId, '')).diagram);
    const { x, y, w, h } = made.bounds;
    return `<svg class="dg" viewBox="${x - 16} ${y - 16} ${w + 32} ${h + 32}" aria-hidden="true">${L().inner(made, { uid: `pv-${typeId}` })}</svg>`;
  }

  /**
   * The creator: a name, what it should answer (ten types, each shown as it looks), and
   * whether to start from the example or from an empty board. `onCreate({ name, type, blank })`.
   */
  function create({ onCreate, suggested = '', types = null, title = 'Novo diagrama' }) {
    style();
    document.getElementById('dgCreate')?.remove();
    const host = document.createElement('div');
    host.id = 'dgCreate';
    host.className = 'av-modal';
    host.innerHTML = `
      <form class="av-modal-card dgc-create" role="dialog" aria-modal="true" aria-labelledby="dgCreateTitle">
        <header class="av-modal-head"><h2 id="dgCreateTitle">${esc(title)}</h2><button type="button" class="btn ios-round" data-dg-close aria-label="Fechar">×</button></header>
        <label class="dgc-field"><span>Nome</span><input class="ios-input" name="name" required maxlength="80" placeholder="ex.: Como se paga uma encomenda" autocomplete="off" /></label>
        <fieldset class="dgc-types"><legend>O que quer mostrar?</legend>${A().TYPES.filter((type) => !types || types.includes(type.id)).map((type, index) => `
          <label class="dgc-typecard"><input type="radio" name="type" value="${type.id}" ${(suggested ? type.id === suggested : !index) ? 'checked' : ''} />
            <span class="dgc-preview">${preview(type.id)}</span><strong>${esc(type.label)}</strong><small>${esc(type.question)}</small></label>`).join('')}</fieldset>
        <div class="ios-segmented dgc-start" role="radiogroup" aria-label="Como começar">
          <button type="button" class="ios-segment is-active" data-dg-start="example">Com um exemplo</button>
          <button type="button" class="ios-segment" data-dg-start="blank">Em branco</button>
        </div>
        <footer class="av-modal-foot"><button type="button" class="btn" data-dg-close>Cancelar</button><button type="submit" class="btn primary">Criar e abrir</button></footer>
      </form>`;
    document.body.appendChild(host);
    let blank = false;
    const back = document.activeElement;
    const close = () => { host.remove(); back?.focus?.(); };
    host.addEventListener('click', (event) => {
      if (event.target === host || event.target.closest('[data-dg-close]')) { close(); return; }
      const start = event.target.closest('[data-dg-start]');
      if (!start) return;
      blank = start.dataset.dgStart === 'blank';
      host.querySelectorAll('[data-dg-start]').forEach((el) => el.classList.toggle('is-active', el === start));
    });
    host.addEventListener('keydown', (event) => { event.stopPropagation(); if (event.key === 'Escape') close(); });
    host.querySelector('form').addEventListener('submit', (event) => {
      event.preventDefault();
      const data = new FormData(event.target);
      const name = String(data.get('name') || '').trim();
      if (!name) return;
      close();
      onCreate({ name, type: String(data.get('type') || 'architecture'), blank });
    });
    host.querySelector('[name="name"]').focus();
  }

  window.DiagramCanvas = { mount, create };
})();
