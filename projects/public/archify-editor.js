/**
 * The YourLab diagram editor: an Archify diagram (yourlab/diagrams/*.json) changed through
 * a form — its parts, the lines between them, its lanes or stages — not by typing JSON and
 * not by asking an AI. Archify still draws every version (public/archify-view.js); this
 * only writes the JSON it reads, inside what its schemas allow.
 *
 * `edit(text, op)` is pure (same in the browser and in tests); `mount(host, …)` draws the
 * form and calls `onChange(text)` after each change.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.ArchifyEditor = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const COMPONENT = [
    ['backend', 'Serviço'], ['frontend', 'Interface'], ['database', 'Base de dados'], ['cloud', 'Infra / nuvem'],
    ['security', 'Segurança / decisão'], ['messagebus', 'Fila / eventos'], ['external', 'Pessoa / externo'],
  ];
  const STATE = [
    ['start', 'Início'], ['active', 'Em curso'], ['waiting', 'À espera'], ['decision', 'Decisão'],
    ['success', 'Sucesso'], ['failure', 'Falha'], ['neutral', 'Parado'], ['external', 'Externo'],
  ];

  // What each Archify type lets a person change here. `parts` and `links` are the type's
  // collections (public/archify-diagram.js); the rest are the fields its schema requires.
  const SPEC = {
    // `layers`: Archify lets these types open into another diagram (drilldowns, parentHref).
    architecture: { parts: 'components', links: 'connections', kinds: COMPONENT, sub: true, layers: true },
    workflow: { parts: 'nodes', links: 'edges', kinds: COMPONENT, sub: true, lane: true, col: true, layers: true },
    sequence: { parts: 'participants', links: 'messages', kinds: COMPONENT, linkLabel: true, layers: true },
    dataflow: { parts: 'nodes', links: 'flows', kinds: COMPONENT, sub: true, stage: true, linkLabel: true, layers: true },
    lifecycle: { parts: 'states', links: 'transitions', kinds: STATE, layers: true },
    erd: { parts: 'entities', links: 'relationships', fields: true },
    class: { parts: 'types', links: 'relationships' },
    tree: { parts: 'nodes', parent: true },
    timeline: { parts: 'events', label: 'title' },
    waterfall: { parts: 'spans', label: 'name' },
  };

  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slug = (text) => {
    const base = String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return /^[a-z]/.test(base) ? base : `p-${base || 'parte'}`;
  };

  function read(text) {
    try {
      const diagram = JSON.parse(String(text || ''));
      const spec = SPEC[diagram?.diagram_type];
      return spec ? { diagram, spec } : null;
    } catch { return null; }
  }
  const write = (diagram) => `${JSON.stringify(diagram, null, 2)}\n`;
  const labelKey = (spec) => spec.label || 'label';
  const list = (diagram, key) => (Array.isArray(diagram[key]) ? diagram[key] : (diagram[key] = []));

  function freeId(diagram, spec, label) {
    const taken = new Set(list(diagram, spec.parts).map((part) => part.id));
    const base = slug(label);
    let id = base;
    for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
    return id;
  }

  /** A new part with what its type requires, placed after the last one. */
  function newPart(diagram, spec, label) {
    const parts = list(diagram, spec.parts);
    const id = freeId(diagram, spec, label);
    const last = parts[parts.length - 1] || {};
    switch (diagram.diagram_type) {
      case 'architecture': {
        // A diagram with fixed positions needs one for the new part too: below the lowest.
        const placed = parts.filter((part) => Array.isArray(part.pos));
        if (diagram.layout?.mode !== 'grid' || !placed.length || placed.length < parts.length) return { id, type: 'backend', label };
        const lowest = placed.reduce((low, part) => (part.pos[1] > low.pos[1] ? part : low));
        const size = [Math.max(160, Math.round(label.length * 9) + 40), 64];
        const pos = [lowest.pos[0], lowest.pos[1] + (lowest.size?.[1] || 64) + 64];
        if (Array.isArray(diagram.meta?.viewBox)) diagram.meta.viewBox = [Math.max(diagram.meta.viewBox[0], pos[0] + size[0] + 40), Math.max(diagram.meta.viewBox[1], pos[1] + size[1] + 80)];
        return { id, type: 'backend', label, pos, size };
      }
      case 'sequence': return { id, type: 'backend', label };
      case 'workflow': return { id, lane: last.lane || list(diagram, 'lanes')[0]?.id || 'geral', col: Math.min(5, (Number(last.col) || 0) + 1), type: 'backend', label };
      case 'dataflow': {
        const stage = Number(last.stage) || 0;
        return { id, type: 'backend', label, stage, row: parts.filter((part) => part.stage === stage).length };
      }
      case 'lifecycle': return { id, type: 'active', label };
      case 'erd': case 'class': {
        const cols = Math.max(1, Math.ceil(Math.sqrt(parts.length + 1)));
        return { id, label, row: Math.floor(parts.length / cols), col: parts.length % cols, ...(diagram.diagram_type === 'erd' ? { attributes: [{ name: 'id', type: 'integer', key: 'pk' }] } : { kind: 'class' }) };
      }
      case 'tree': return { id, label, ...(parts[0] ? { parent: parts.find((part) => !part.parent)?.id || parts[0].id } : {}) };
      case 'timeline': return { id, at: new Date().toISOString().replace(/\.\d+Z$/, 'Z'), title: label };
      case 'waterfall': return { id, name: label, start: 0, end: Math.max(10, ...parts.map((part) => Number(part.end) || 0)) };
      default: return { id, label };
    }
  }

  function newLink(diagram, spec, from, to) {
    const links = list(diagram, spec.links);
    switch (diagram.diagram_type) {
      case 'sequence': return { id: `m${links.length + 1}-${Date.now() % 10000}`, from, to, y: Math.max(116, ...links.map((link) => Number(link.y) || 0)) + 44, label: 'mensagem' };
      case 'dataflow': return { from, to, label: '→' };
      case 'erd': return { from, to, fromCardinality: 'one', toCardinality: 'many' };
      case 'class': return { from, to, kind: 'association' };
      default: return { from, to };
    }
  }

  /** «campo tipo pk, outro texto» ↔ an ERD entity's attributes. */
  function fieldsText(attributes = []) {
    return attributes.map((attr) => [attr.name, attr.type, ...[].concat(attr.key || [])].filter(Boolean).join(' ')).join(', ');
  }
  function parseFields(text, previous = []) {
    return String(text || '').split(',').map((chunk) => chunk.trim().split(/\s+/)).filter((words) => words[0]).map(([name, type = '', ...keys]) => {
      const old = previous.find((attr) => attr.name === name) || {};
      const key = keys.map((word) => word.toLowerCase()).filter((word) => ['pk', 'fk', 'uk'].includes(word));
      return { ...old, name, ...(type ? { type } : {}), ...(key.length ? { key: key.length === 1 ? key[0] : key } : { key: undefined }) };
    }).map((attr) => JSON.parse(JSON.stringify(attr)));
  }

  /**
   * One change to the diagram's text. Ops: title, part (id, field, value), addPart (label),
   * removePart (id), link (index, field, value), addLink, removeLink (index), lane (index,
   * label), addLane, stage (index, label), addStage. Unknown or impossible ops return `text`.
   */
  function edit(text, op) {
    const got = read(text);
    if (!got) return text;
    const { diagram, spec } = got;
    const parts = list(diagram, spec.parts);
    const links = spec.links ? list(diagram, spec.links) : [];
    const part = (id) => parts.find((entry) => entry.id === id);
    switch (op.op) {
      case 'title':
        diagram.meta = { ...(diagram.meta || {}), title: String(op.value || '').trim() || 'Diagrama' };
        break;
      case 'part': {
        const target = part(op.id);
        if (!target) return text;
        const value = op.value;
        if (op.field === 'label') target[labelKey(spec)] = String(value).trim() || target.id;
        else if (op.field === 'fields') target.attributes = parseFields(value, target.attributes);
        else if (op.field === 'drill') {
          // One child diagram per part: the layer below it. Archify's `href` is the same thing.
          delete target.href;
          if (value && spec.layers) target.drilldowns = [{ href: String(value), label: String(op.label || value).slice(0, 80) }];
          else delete target.drilldowns;
        }
        else if (['col', 'stage', 'row'].includes(op.field)) target[op.field] = Math.max(0, Number(value) || 0);
        else if (value === '' || value === null || value === undefined) delete target[op.field];
        else target[op.field] = String(value);
        break;
      }
      case 'parentHref':
        if (!spec.layers) return text;
        diagram.meta = { ...(diagram.meta || {}) };
        if (op.value) diagram.meta.parentHref = String(op.value); else delete diagram.meta.parentHref;
        break;
      case 'addPart': {
        const label = String(op.label || '').trim() || 'Nova parte';
        parts.push(newPart(diagram, spec, label));
        break;
      }
      case 'removePart': {
        const index = parts.findIndex((entry) => entry.id === op.id);
        if (index < 0) return text;
        parts.splice(index, 1);
        if (spec.links) diagram[spec.links] = links.filter((link) => link.from !== op.id && link.to !== op.id);
        for (const entry of parts) if (entry.parent === op.id) delete entry.parent;
        if (Array.isArray(diagram.mainPath)) diagram.mainPath = diagram.mainPath.filter((id) => id !== op.id);
        if (Array.isArray(diagram.boundaries)) {
          diagram.boundaries = diagram.boundaries.map((boundary) => ({ ...boundary, wraps: (boundary.wraps || []).filter((id) => id !== op.id) })).filter((boundary) => boundary.wraps.length);
          if (!diagram.boundaries.length) delete diagram.boundaries;
        }
        break;
      }
      case 'link': {
        const target = links[op.index];
        if (!target) return text;
        if (op.field === 'label' && !String(op.value).trim() && !spec.linkLabel) delete target.label;
        else target[op.field] = op.field === 'label' && spec.linkLabel ? (String(op.value).trim() || '→') : String(op.value);
        break;
      }
      case 'addLink': {
        if (!spec.links || parts.length < 2) return text;
        const from = op.from || parts[parts.length - 2].id;
        const to = op.to || parts[parts.length - 1].id;
        links.push(newLink(diagram, spec, from, to));
        break;
      }
      case 'removeLink':
        if (!links[op.index]) return text;
        links.splice(op.index, 1);
        break;
      case 'lane': case 'stage': {
        const key = op.op === 'lane' ? 'lanes' : 'stages';
        const target = list(diagram, key)[op.index];
        if (!target) return text;
        target.label = String(op.value).trim() || target.label;
        break;
      }
      case 'addLane': {
        const lanes = list(diagram, 'lanes');
        const label = String(op.label || '').trim() || `Raia ${lanes.length + 1}`;
        let id = slug(label);
        for (let n = 2; lanes.some((lane) => lane.id === id); n += 1) id = `${slug(label)}-${n}`;
        lanes.push({ id, label });
        break;
      }
      case 'addStage': {
        const stages = list(diagram, 'stages');
        if (stages.length >= 5) return text;
        stages.push({ label: String(op.label || '').trim() || `Etapa ${stages.length + 1}` });
        break;
      }
      default:
        return text;
    }
    return write(diagram);
  }

  /* ------------------------------------------------------------ the form */

  function options(pairs, value) {
    return pairs.map(([id, label]) => `<option value="${esc(id)}" ${String(value) === String(id) ? 'selected' : ''}>${esc(label)}</option>`).join('');
  }

  function partRow(diagram, spec, entry, selected, diagrams = []) {
    const parts = diagram[spec.parts] || [];
    const lanes = (diagram.lanes || []).map((lane) => [lane.id, lane.label]);
    const stages = (diagram.stages || []).map((stage, index) => [index, stage.label]);
    return `
      <div class="ax-row ax-part ${entry.id === selected ? 'is-selected' : ''}" data-ax-part="${esc(entry.id)}">
        <input class="ios-input ax-grow" data-ax-f="label" value="${esc(entry[labelKey(spec)] || '')}" aria-label="Nome" />
        ${spec.kinds ? `<select class="ios-input" data-ax-f="type" aria-label="Tipo">${options(spec.kinds, entry.type)}</select>` : ''}
        ${spec.lane ? `<select class="ios-input" data-ax-f="lane" aria-label="Raia">${options(lanes, entry.lane)}</select>` : ''}
        ${spec.col ? `<select class="ios-input ax-narrow" data-ax-f="col" aria-label="Coluna">${options([0, 1, 2, 3, 4, 5].map((n) => [n, `col. ${n + 1}`]), entry.col)}</select>` : ''}
        ${spec.stage ? `<select class="ios-input" data-ax-f="stage" aria-label="Etapa">${options(stages, entry.stage)}</select>` : ''}
        ${spec.parent ? `<select class="ios-input" data-ax-f="parent" aria-label="Dentro de"><option value="">— raiz —</option>${options(parts.filter((other) => other.id !== entry.id).map((other) => [other.id, other.label || other.id]), entry.parent)}</select>` : ''}
        <button type="button" class="btn tiny ax-x" data-ax-remove-part aria-label="Remover parte">×</button>
        ${spec.sub ? `<input class="ios-input ax-sub" data-ax-f="sublabel" value="${esc(entry.sublabel || '')}" placeholder="detalhe (tecnologia, o que faz)" aria-label="Detalhe" />` : ''}
        ${spec.layers && diagrams.length ? `<label class="ax-sub ax-drill">↓ Abre em<select class="ios-input" data-ax-f="drill" aria-label="Camada abaixo"><option value="">— nenhum diagrama —</option>${options(diagrams.map((d) => [d.href, d.label]), entry.drilldowns?.[0]?.href || entry.href || '')}</select></label>` : ''}
        ${spec.fields ? `<input class="ios-input ax-sub" data-ax-f="fields" value="${esc(fieldsText(entry.attributes))}" placeholder="campos: id integer pk, nome text" aria-label="Campos" />` : ''}
      </div>`;
  }

  function linkRow(diagram, spec, link, index) {
    const parts = (diagram[spec.parts] || []).map((entry) => [entry.id, entry[labelKey(spec)] || entry.id]);
    return `
      <div class="ax-row ax-link" data-ax-link="${index}">
        <select class="ios-input" data-ax-l="from" aria-label="De">${options(parts, link.from)}</select>
        <span class="ax-arrow">→</span>
        <select class="ios-input" data-ax-l="to" aria-label="Para">${options(parts, link.to)}</select>
        <input class="ios-input ax-grow" data-ax-l="label" value="${esc(link.label || '')}" placeholder="${spec.linkLabel ? 'o que passa (obrigatório)' : 'o que pede ou envia'}" aria-label="Texto" />
        <button type="button" class="btn tiny ax-x" data-ax-remove-link aria-label="Remover ligação">×</button>
      </div>`;
  }

  function markup(text, selected = '', diagrams = []) {
    const got = read(text);
    if (!got) return '<p class="av-empty">O JSON tem um erro: corrija-o em «JSON» para voltar ao editor.</p>';
    const { diagram, spec } = got;
    const parts = diagram[spec.parts] || [];
    const links = spec.links ? diagram[spec.links] || [] : [];
    const group = (title, count, add, body) => `
      <section class="ax-sec">
        <header class="ax-head"><h3 class="av-label">${esc(title)}${count === null ? '' : ` · ${count}`}</h3>${add}</header>
        <div class="ax-rows">${body}</div>
      </section>`;
    return `
      <div class="ax" data-ax>
        <label class="ax-title"><span class="av-label">Título</span><input class="ios-input" data-ax-title value="${esc(diagram.meta?.title || '')}" /></label>
        ${spec.layers && diagrams.length ? `<label class="ax-title"><span class="av-label">↑ Camada acima</span><select class="ios-input" data-ax-parent><option value="">— nenhuma —</option>${options(diagrams.map((d) => [d.href, d.label]), diagram.meta?.parentHref || '')}</select></label>` : ''}
        ${diagram.diagram_type === 'workflow' ? group('Raias', (diagram.lanes || []).length, '<button type="button" class="btn tiny" data-ax-add-lane>+ Raia</button>',
    (diagram.lanes || []).map((lane, index) => `<div class="ax-row"><input class="ios-input ax-grow" data-ax-lane="${index}" value="${esc(lane.label)}" aria-label="Raia" /></div>`).join('')) : ''}
        ${diagram.diagram_type === 'dataflow' ? group('Etapas', (diagram.stages || []).length, (diagram.stages || []).length < 5 ? '<button type="button" class="btn tiny" data-ax-add-stage>+ Etapa</button>' : '',
    (diagram.stages || []).map((stage, index) => `<div class="ax-row"><input class="ios-input ax-grow" data-ax-stage="${index}" value="${esc(stage.label)}" aria-label="Etapa" /></div>`).join('')) : ''}
        ${group('Partes', parts.length, '<button type="button" class="btn tiny" data-ax-add-part>+ Parte</button>', parts.map((entry) => partRow(diagram, spec, entry, selected, diagrams)).join('') || '<p class="av-empty">Sem partes.</p>')}
        ${spec.links ? group('Ligações', links.length, parts.length > 1 ? '<button type="button" class="btn tiny" data-ax-add-link>+ Ligação</button>' : '', links.map((link, index) => linkRow(diagram, spec, link, index)).join('') || '<p class="av-empty">Sem ligações.</p>') : ''}
        <p class="ios-footnote">Toque numa parte do desenho para a encontrar aqui. O Archify volta a desenhar a cada alteração.</p>
      </div>`;
  }

  /**
   * Draws the form in `host`. `getText()` is the current JSON; `onChange(text)` gets each
   * new version. Returns { select(id), refresh() } for the page around it.
   */
  function mount(host, { getText, onChange, diagrams = [] }) {
    let selected = '';
    const paint = () => { host.innerHTML = markup(getText(), selected, diagrams); };
    const apply = (op, { repaint = false } = {}) => {
      const before = getText();
      const after = edit(before, op);
      if (after === before) return;
      onChange(after);
      if (repaint) paint();
    };
    host.oninput = (event) => {
      const target = event.target;
      if (target.matches('[data-ax-title]')) apply({ op: 'title', value: target.value });
      else if (target.matches('[data-ax-lane]')) apply({ op: 'lane', index: Number(target.dataset.axLane), value: target.value });
      else if (target.matches('[data-ax-stage]')) apply({ op: 'stage', index: Number(target.dataset.axStage), value: target.value });
      else if (target.matches('input[data-ax-f]')) apply({ op: 'part', id: target.closest('[data-ax-part]').dataset.axPart, field: target.dataset.axF, value: target.value });
      else if (target.matches('input[data-ax-l]')) apply({ op: 'link', index: Number(target.closest('[data-ax-link]').dataset.axLink), field: 'label', value: target.value });
    };
    host.onchange = (event) => {
      const target = event.target;
      // Names show up in other rows' pickers: draw again once the name is settled.
      if (target.matches('input[data-ax-f="label"]')) { paint(); return; }
      if (target.matches('[data-ax-parent]')) apply({ op: 'parentHref', value: target.value });
      else if (target.matches('select[data-ax-f]')) apply({ op: 'part', id: target.closest('[data-ax-part]').dataset.axPart, field: target.dataset.axF, value: target.value, label: target.selectedOptions[0]?.textContent || '' }, { repaint: true });
      else if (target.matches('select[data-ax-l]')) apply({ op: 'link', index: Number(target.closest('[data-ax-link]').dataset.axLink), field: target.dataset.axL, value: target.value }, { repaint: true });
    };
    host.onclick = (event) => {
      const target = event.target;
      if (target.closest('[data-ax-add-part]')) {
        const label = window.prompt('Nome da nova parte');
        if (label) { apply({ op: 'addPart', label }, { repaint: true }); host.querySelector('.ax-part:last-of-type input')?.focus(); }
      } else if (target.closest('[data-ax-remove-part]')) {
        apply({ op: 'removePart', id: target.closest('[data-ax-part]').dataset.axPart }, { repaint: true });
      } else if (target.closest('[data-ax-add-link]')) {
        apply({ op: 'addLink', from: selected || '' }, { repaint: true });
      } else if (target.closest('[data-ax-remove-link]')) {
        apply({ op: 'removeLink', index: Number(target.closest('[data-ax-link]').dataset.axLink) }, { repaint: true });
      } else if (target.closest('[data-ax-add-lane]')) {
        const label = window.prompt('Nome da raia (quem faz)');
        if (label) apply({ op: 'addLane', label }, { repaint: true });
      } else if (target.closest('[data-ax-add-stage]')) {
        apply({ op: 'addStage' }, { repaint: true });
      } else {
        const row = target.closest('[data-ax-part]');
        if (row && row.dataset.axPart !== selected) { selected = row.dataset.axPart; host.querySelectorAll('.ax-part').forEach((el) => el.classList.toggle('is-selected', el === row)); }
      }
    };
    paint();
    return {
      refresh: paint,
      select(id) {
        selected = id;
        paint();
        const row = [...host.querySelectorAll('[data-ax-part]')].find((el) => el.dataset.axPart === id);
        row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        row?.querySelector('input')?.focus();
      },
    };
  }

  return { SPEC, edit, markup, mount, parseFields, fieldsText };
}));
