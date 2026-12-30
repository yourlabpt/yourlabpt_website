/**
 * What a person can change in a diagram (yourlab/diagrams/*.json): its parts, the lines
 * between them, its lanes or stages, where each part sits. `edit(text, op)` is pure (same in
 * the browser and in tests) and writes only fields the format has. The drawing board
 * (public/diagram-canvas.js) is how most people use it; `mount(host, …)` is the same as a
 * list, for a keyboard or a screen reader.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.ArchifyEditor = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const COMPONENT = [
    ['backend', 'Serviço'], ['frontend', 'Interface'], ['database', 'Base de dados'], ['cloud', 'Infra / nuvem'],
    ['security', 'Segurança / decisão'], ['messagebus', 'Fila / eventos'], ['external', 'Pessoa / externo'],
  ];
  // In a workflow the lane already says who does it: the box says what it is.
  const PASSO = [
    ['backend', 'Passo'], ['security', 'Escolha'], ['external', 'Princípio ou fim'], ['frontend', 'Num ecrã'],
    ['database', 'Guarda-se'], ['messagebus', 'Aviso'], ['cloud', 'Fora daqui'],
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
    workflow: { parts: 'nodes', links: 'edges', kinds: PASSO, sub: true, lane: true, col: true, layers: true },
    sequence: { parts: 'participants', links: 'messages', kinds: COMPONENT, linkLabel: true, layers: true },
    dataflow: { parts: 'nodes', links: 'flows', kinds: COMPONENT, sub: true, stage: true, linkLabel: true, layers: true },
    lifecycle: { parts: 'states', links: 'transitions', kinds: STATE, layers: true },
    erd: { parts: 'entities', links: 'relationships', fields: true },
    class: { parts: 'types', links: 'relationships', fields: true },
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
  /** The last column of a workflow: Archify's format stops at six; a drawing of the pages may say more. */
  const lastCol = (diagram) => Math.max(1, Number(diagram?.meta?.canvas?.columns) || 6) - 1;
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
      case 'workflow': return { id, lane: last.lane || list(diagram, 'lanes')[0]?.id || 'geral', col: Math.min(lastCol(diagram), (Number(last.col) || 0) + 1), type: 'backend', label };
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
  const KEYS = ['pk', 'fk', 'uk'];
  function fieldsText(attributes = [], separator = ', ') {
    return attributes.map((attr) => [attr.name, attr.type, ...[].concat(attr.key || []), ...(attr.references ? [attr.references] : [])].filter(Boolean).join(' ')).join(separator);
  }
  /**
   * «nome tipo pk» or «cliente_id inteiro fk clientes.id», one per comma (or per line when
   * `separator` is a line break, so a type may hold a comma: decimal(10,2)).
   */
  function parseFields(text, previous = [], separator = ',') {
    return String(text || '').split(separator).map((chunk) => chunk.trim().split(/\s+/)).filter((words) => words[0]).map(([name, ...rest]) => {
      const old = previous.find((attr) => attr.name === name) || {};
      const key = rest.map((word) => word.toLowerCase()).filter((word) => KEYS.includes(word));
      const at = rest.findIndex((word) => KEYS.includes(word.toLowerCase()));
      const type = (at < 0 ? rest : rest.slice(0, at)).join(' ');
      const target = at < 0 ? '' : rest.slice(at).find((word) => /^[^.\s]+\.[^.\s]+$/.test(word)) || '';
      const references = key.includes('fk') ? target || old.references : undefined;
      return { ...old, name, type: type || undefined, key: key.length ? (key.length === 1 ? key[0] : key) : undefined, references };
    }).map((attr) => JSON.parse(JSON.stringify(attr)));
  }
  /** «pagar(valor: number) void», one method per line. */
  const methodsText = (methods = []) => methods.map((method) => `${method.name}(${method.parameters || ''})${method.returns ? ` ${method.returns}` : ''}`).join('\n');
  function parseMethods(text, previous = []) {
    return String(text || '').split('\n').map((line) => line.trim().match(/^([^(\s]+)\s*(?:\(([^)]*)\))?\s*:?\s*(.*)$/)).filter(Boolean).map(([, name, parameters, returns]) => {
      const old = previous.find((method) => method.name === name) || {};
      return JSON.parse(JSON.stringify({ ...old, name, parameters: parameters?.trim() || undefined, returns: returns.trim() || undefined }));
    });
  }

  /**
   * One change to the diagram's text. Ops: title, part (id, field, value), addPart (label),
   * removePart (id), duplicate (id), link (index, field, value), addLink, removeLink (index),
   * swap (index), linkOrder (index, by), lane/stage (index, value), addLane, addStage,
   * removeLane, removeStage, group (id, label), and where things sit: positions (value),
   * cell (id, lane, col, row), order (id, to). Unknown or impossible ops return `text`.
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
        else if (op.field === 'fieldLines') target.attributes = parseFields(value, target.attributes, '\n');
        else if (op.field === 'methodLines') { target.methods = parseMethods(value, target.methods); if (!target.methods.length) delete target.methods; }
        else if (op.field === 'code') {
          // The folder of the code this part is (Archify's `sources`).
          const folder = String(value || '').trim().replace(/^\/+|\/+$/g, '');
          if (folder) target.sources = [{ path: folder, label: 'código' }]; else delete target.sources;
        } else if (op.field === 'start' || op.field === 'end') {
          const number = Math.max(0, Number(String(value).replace(',', '.')) || 0);
          target[op.field] = number;
          if (op.field === 'end') delete target.duration;
          if (target.end !== undefined && target.end < target.start) target.end = target.start;
        } else if (op.field === 'at') {
          const time = new Date(/T/.test(String(value)) ? `${String(value).slice(0, 16)}:00Z` : `${value}T00:00:00Z`);
          if (Number.isNaN(time.getTime())) return text;
          target.at = time.toISOString().replace(/\.\d+Z$/, 'Z');
        }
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
      case 'source': {
        // One more place in the code this part is (a folder, a file, or a function of it), or one less.
        const target = part(op.id);
        const path = String(op.path || '').trim().replace(/^\.?\/+|\/+$/g, '');
        if (!target || !path) return text;
        const same = (entry) => String(entry.path).replace(/\/+$/, '') === path && (/\(\)$|^[A-Z]+ \//.test(entry.label || '') ? entry.label : '') === (op.label || '');
        const kept = (target.sources || []).filter((entry) => !same(entry));
        if (op.on !== false) kept.push({ path, ...(op.label ? { label: String(op.label).slice(0, 48) } : { label: 'código' }) });
        if (kept.length) target.sources = kept; else delete target.sources;
        break;
      }
      case 'requirement': {
        // A requirement tied to a part by hand: ours, beside the positions.
        if (!part(op.id) || !op.requirement) return text;
        diagram.meta = { ...(diagram.meta || {}) };
        const canvas = { ...(diagram.meta.canvas || {}) };
        const all = { ...(canvas.requirements || {}) };
        const kept = (all[op.id] || []).filter((id) => id !== op.requirement);
        if (op.on !== false) kept.push(op.requirement);
        if (kept.length) all[op.id] = kept; else delete all[op.id];
        if (Object.keys(all).length) canvas.requirements = all; else delete canvas.requirements;
        if (Object.keys(canvas).length) diagram.meta.canvas = canvas; else delete diagram.meta.canvas;
        break;
      }
      case 'parentHref':
        if (!spec.layers) return text;
        diagram.meta = { ...(diagram.meta || {}) };
        if (op.value) diagram.meta.parentHref = String(op.value); else delete diagram.meta.parentHref;
        break;
      case 'addPart': {
        const label = String(op.label || '').trim() || 'Nova parte';
        const made = newPart(diagram, spec, label);
        if (op.type && (op.free || spec.kinds?.some(([id]) => id === op.type))) made.type = op.type;
        if (op.parent && spec.parent && part(op.parent)) made.parent = op.parent;
        if (op.lane && spec.lane && list(diagram, 'lanes').some((lane) => lane.id === op.lane)) made.lane = op.lane;
        if (Number.isInteger(op.col) && spec.col) made.col = Math.min(lastCol(diagram), Math.max(0, op.col));
        if (Number.isInteger(op.stage) && spec.stage) { made.stage = Math.max(0, op.stage); made.row = parts.filter((entry) => entry.stage === made.stage).length; }
        if (Array.isArray(op.sources) && op.sources.length) made.sources = op.sources.map(({ path, label: name }) => ({ path, ...(name ? { label: name } : {}) }));
        parts.push(made);
        if (Array.isArray(op.at) && diagram.meta?.canvas?.positions) diagram.meta.canvas.positions[made.id] = op.at.map(Math.round);
        break;
      }
      case 'duplicate': {
        const source = part(op.id);
        if (!source) return text;
        const name = `${source[labelKey(spec)] || source.id} (cópia)`;
        const copy = { ...JSON.parse(JSON.stringify(source)), id: freeId(diagram, spec, name), [labelKey(spec)]: name };
        delete copy.pos;
        parts.splice(parts.indexOf(source) + 1, 0, copy);
        const at = diagram.meta?.canvas?.positions?.[source.id];
        if (at) diagram.meta.canvas.positions[copy.id] = [at[0] + 36, at[1] + 36];
        if (diagram.layout?.mode === 'grid' && source.pos) copy.pos = [source.pos[0] + 36, source.pos[1] + 36];
        break;
      }
      case 'positions': {
        // Where a person put each part. Ours, not Archify's: it is taken out before Archify reads the file.
        diagram.meta = { ...(diagram.meta || {}) };
        if (op.value) diagram.meta.canvas = { ...(diagram.meta.canvas || {}), positions: Object.fromEntries(Object.entries(op.value).filter(([id]) => part(id)).map(([id, at]) => [id, at.map(Math.round)])) };
        else {
          if (diagram.meta?.canvas) { delete diagram.meta.canvas.positions; if (!Object.keys(diagram.meta.canvas).length) delete diagram.meta.canvas; }
          if (diagram.diagram_type === 'architecture' && diagram.layout?.mode === 'grid') {
            diagram.layout = { mode: 'auto' };
            for (const entry of parts) { delete entry.pos; delete entry.size; delete entry.row; delete entry.col; }
            for (const link of links) { delete link.labelAt; delete link.via; }
            delete diagram.meta.viewBox;
          }
        }
        break;
      }
      case 'cell': {
        const target = part(op.id);
        if (!target || !(spec.lane || spec.stage)) return text;
        if (spec.lane) {
          if (op.lane !== undefined && list(diagram, 'lanes')[op.lane]) target.lane = diagram.lanes[op.lane].id;
          target.col = Math.min(lastCol(diagram), Math.max(0, Math.round(op.col)));
          if (Number.isInteger(op.row)) {
            // The order inside one cell is the order in the file.
            const mates = parts.filter((entry) => entry !== target && entry.lane === target.lane && entry.col === target.col);
            parts.splice(parts.indexOf(target), 1);
            const before = mates[op.row];
            parts.splice(before ? parts.indexOf(before) : parts.length, 0, target);
          }
        } else {
          target.stage = Math.min(Math.max(0, list(diagram, 'stages').length - 1), Math.max(0, Math.round(op.col)));
          const mates = parts.filter((entry) => entry !== target && entry.stage === target.stage).sort((a, b) => (a.row || 0) - (b.row || 0));
          mates.splice(Math.max(0, op.row || 0), 0, target);
          mates.forEach((entry, row) => { entry.row = row; });
        }
        break;
      }
      case 'order': {
        const from = parts.findIndex((entry) => entry.id === op.id);
        if (from < 0) return text;
        const [moved] = parts.splice(from, 1);
        parts.splice(Math.min(parts.length, Math.max(0, op.to)), 0, moved);
        break;
      }
      case 'group': {
        // A box around several parts (architecture only): a part is in one group at most.
        if (diagram.diagram_type !== 'architecture' || !part(op.id)) return text;
        const label = String(op.label || '').trim();
        const groups = list(diagram, 'boundaries').map((group) => ({ ...group, wraps: (group.wraps || []).filter((id) => id !== op.id) }));
        if (label) {
          const into = groups.find((group) => group.label === label);
          if (into) into.wraps.push(op.id); else groups.push({ kind: 'region', label, wraps: [op.id] });
        }
        diagram.boundaries = groups.filter((group) => group.wraps.length);
        if (!diagram.boundaries.length) delete diagram.boundaries;
        break;
      }
      case 'removePart': {
        const index = parts.findIndex((entry) => entry.id === op.id);
        if (index < 0) return text;
        parts.splice(index, 1);
        if (spec.links) diagram[spec.links] = links.filter((link) => link.from !== op.id && link.to !== op.id);
        for (const entry of parts) if (entry.parent === op.id) delete entry.parent;
        if (Array.isArray(diagram.mainPath)) diagram.mainPath = diagram.mainPath.filter((id) => id !== op.id);
        for (const key of ['positions', 'requirements']) if (diagram.meta?.canvas?.[key]) delete diagram.meta.canvas[key][op.id];
        if (Array.isArray(diagram.activations)) { diagram.activations = diagram.activations.filter((entry) => entry.participant !== op.id); if (!diagram.activations.length) delete diagram.activations; }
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
        else if (op.field === 'variant' && (!op.value || op.value === 'default')) delete target.variant;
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
      case 'swap': {
        const target = links[op.index];
        if (!target) return text;
        [target.from, target.to] = [target.to, target.from];
        if (target.fromCardinality) [target.fromCardinality, target.toCardinality] = [target.toCardinality, target.fromCardinality];
        for (const key of ['fromSide', 'toSide', 'via', 'labelAt']) delete target[key];
        break;
      }
      case 'linkOrder': {
        // Messages are read by height: moving one is trading places with its neighbour.
        const target = links[op.index];
        if (!target || diagram.diagram_type !== 'sequence') return text;
        const order = [...links].sort((a, b) => (Number(a.y) || 0) - (Number(b.y) || 0));
        const other = order[order.indexOf(target) + (op.by > 0 ? 1 : -1)];
        if (!other) return text;
        [target.y, other.y] = [other.y, target.y];
        break;
      }
      case 'removeLane': {
        const lanes = list(diagram, 'lanes');
        if (lanes.length < 2 || !lanes[op.index]) return text;
        const [gone] = lanes.splice(op.index, 1);
        const heir = lanes[Math.max(0, op.index - 1)].id;
        for (const entry of parts) if (entry.lane === gone.id) entry.lane = heir;
        if (Array.isArray(diagram.groups)) diagram.groups = diagram.groups.filter((group) => group.lane !== gone.id);
        break;
      }
      case 'removeStage': {
        const stages = list(diagram, 'stages');
        if (stages.length < 2 || !stages[op.index]) return text;
        stages.splice(op.index, 1);
        for (const entry of parts) if (entry.stage >= op.index && entry.stage > 0) entry.stage -= entry.stage > op.index || op.index === stages.length ? 1 : 0;
        break;
      }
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
      case 'named': {
        // A part just created gets its real name: its id follows, everywhere it is mentioned.
        // (Later renames keep the id: other diagrams and requirements point at it.)
        const target = part(op.id);
        const label = String(op.label || '').trim();
        if (!target || !label) return text;
        target[labelKey(spec)] = '';
        const to = freeId({ ...diagram, [spec.parts]: parts.filter((entry) => entry !== target) }, spec, label);
        const follow = (value, key) => {
          if (Array.isArray(value)) return value.map((entry) => follow(entry, key));
          if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, entry]) => [['positions', 'requirements'].includes(key) && name === op.id ? to : name, follow(entry, name)]));
          return value === op.id && !['label', 'title', 'name', 'sublabel', 'detail'].includes(key) ? to : value;
        };
        const named = follow(diagram, '');
        named[spec.parts].find((entry) => entry.id === to)[labelKey(spec)] = label;
        return write(named);
      }
      case 'clear': {
        // An empty board of the same type: the title, the lanes and the stages stay.
        for (const key of Object.keys(diagram)) if (Array.isArray(diagram[key]) && !['lanes', 'stages'].includes(key)) delete diagram[key];
        diagram[spec.parts] = [];
        if (spec.links) diagram[spec.links] = [];
        break;
      }
      default:
        return text;
    }
    return write(diagram);
  }

  /**
   * What is wrong with a diagram's text, one sentence each; [] when it can be drawn. This is
   * the gate before a file is written (by a person or by the AI): a read of the JSON, at once.
   */
  function problems(text) {
    let diagram;
    try { diagram = JSON.parse(String(text || '')); } catch (error) { return [`Não é JSON válido: ${error.message}`]; }
    const type = diagram?.diagram_type;
    const spec = SPEC[type];
    if (!spec) return [`diagram_type deve ser um de: ${Object.keys(SPEC).join(', ')}.`];
    if (!Array.isArray(diagram[spec.parts])) return [`Falta a lista «${spec.parts}».`];
    const out = [];
    const ids = new Set();
    const kinds = new Set((spec.kinds || []).map(([id]) => id));
    diagram[spec.parts].forEach((part, index) => {
      const at = `/${spec.parts}/${index}`;
      if (!part || typeof part !== 'object' || typeof part.id !== 'string' || !part.id) { out.push(`${at}: falta o id.`); return; }
      if (ids.has(part.id)) out.push(`${at}: o id «${part.id}» está repetido.`);
      ids.add(part.id);
      if (!part[labelKey(spec)]) out.push(`${at} («${part.id}»): falta «${labelKey(spec)}».`);
      if (kinds.size && !kinds.has(part.type)) out.push(`${at}/type («${part.id}»): «${part.type ?? ''}» não existe; use um de: ${[...kinds].join(', ')}.`);
      if (type === 'workflow' && !(diagram.lanes || []).some((lane) => lane?.id === part.lane)) out.push(`${at}/lane («${part.id}»): a raia «${part.lane ?? ''}» não existe.`);
      if (type === 'dataflow' && !(diagram.stages || [])[Number(part.stage)]) out.push(`${at}/stage («${part.id}»): a etapa «${part.stage ?? ''}» não existe.`);
    });
    if (spec.links) {
      (Array.isArray(diagram[spec.links]) ? diagram[spec.links] : []).forEach((link, index) => {
        for (const end of ['from', 'to']) if (!ids.has(link?.[end])) out.push(`/${spec.links}/${index}/${end}: «${link?.[end] ?? ''}» não é nenhuma das partes.`);
      });
    }
    const parents = new Map(diagram[spec.parts].filter((part) => part?.parent).map((part) => [part.id, part.parent]));
    for (const [id, parent] of parents) {
      if (!ids.has(parent)) { out.push(`«${id}» está dentro de «${parent}», que não existe.`); continue; }
      const seen = new Set([id]);
      for (let at = parent; at; at = parents.get(at)) { if (seen.has(at)) { out.push(`«${id}» está dentro de si próprio.`); break; } seen.add(at); }
    }
    return out;
  }

  return { SPEC, lastCol, problems, edit, parseFields, fieldsText, methodsText, parseMethods };
}));
