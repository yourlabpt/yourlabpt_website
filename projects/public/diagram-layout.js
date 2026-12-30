/**
 * Where everything in a diagram goes, and its SVG. Pure: the same in the browser and in the
 * tests, no server, no library, a few milliseconds for the biggest diagram we have.
 *
 * It reads the file as it is (yourlab/diagrams/*.json, ten types, public/archify-diagram.js).
 * `scene(diagram)` places the parts and routes the lines; `svg(scene)` draws it. What a
 * person moved by hand is kept in `meta.canvas.positions` ({ id: [x, y] }), which wins over
 * the automatic placement; workflow and data-flow parts sit where their lane/column says.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('./archify-editor'));
  else root.DiagramLayout = build(root.ArchifyEditor);
}(typeof self !== 'undefined' ? self : this, (Editor) => {
  const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  const round = (value) => Math.round(value * 10) / 10;
  const listOf = (diagram, key) => (Array.isArray(diagram?.[key]) ? diagram[key].filter((item) => item && typeof item === 'object') : []);

  const CLASS_KIND = { class: 'classe', abstract: 'abstracta', interface: 'interface', enum: 'enumeração', record: 'registo' };
  const CARDINAL = { one: '1', many: 'N' };

  /* ------------------------------------------------------------ text */

  /** Breaks text into at most `lines` lines of about `chars` characters; the last says «…» if cut. */
  function wrap(text, chars, lines) {
    const out = [];
    let line = '';
    for (const whole of String(text || '').trim().split(/\s+/).filter(Boolean)) {
      for (let word = whole; word;) {
        const piece = word.length > chars ? word.slice(0, chars) : word;
        word = word.slice(piece.length);
        if (line && line.length + 1 + piece.length > chars) { out.push(line); line = piece; } else line = line ? `${line} ${piece}` : piece;
      }
    }
    if (line) out.push(line);
    if (out.length <= lines) return out;
    const kept = out.slice(0, lines);
    kept[lines - 1] = `${kept[lines - 1].slice(0, Math.max(1, chars - 1))}…`;
    return kept;
  }

  /* ------------------------------------------------------------ one part's box */

  const labelOf = (item) => String(item.label || item.title || item.name || item.id || '');

  /** What a box says and how big it is. `rows` are a table's fields or a class's members. */
  /** C4: what a box is, at the level being drawn. `tech` is only on drawings of the pages, never in a file. */
  function c4Caption(level, item, kind) {
    const outside = { person: 'Pessoa', system: 'O nosso sistema', external: level === 1 ? 'Sistema externo' : kind }[item.type];
    const words = outside || `${{ 1: 'Sistema', 2: 'Contentor', 3: 'Componente' }[level] || ''}: ${kind}`;
    const all = item.tech ? `${words}, ${item.tech}` : words;
    return all.length > 34 ? `${all.slice(0, 33)}…` : all;
  }

  function box(type, item, level = 0, own = null, whole = false) {
    const kinds = own || Editor.SPEC[type]?.kinds || [];
    const base = { id: item.id, item, kind: item.type || item.kind || '', change: item.change || '', drill: Boolean(item.drilldowns?.length || item.href), linked: Boolean(item.sources?.length) };
    if (type === 'erd' || type === 'class') {
      const rows = [
        ...(item.attributes || []).map((attr) => ({ name: String(attr.name || ''), type: String(attr.type || ''), key: [].concat(attr.key || []).join(' ').toUpperCase(), change: attr.change || '' })),
        ...(item.methods || []).map((method) => ({ name: `${method.name || ''}(${method.parameters || ''})`, type: String(method.returns || ''), key: '', method: true })),
      ];
      const lines = wrap(labelOf(item), 30, 2);
      const subs = item.sublabel ? wrap(item.sublabel, 38, 2) : [];
      const widest = Math.max(...lines.map((line) => line.length * 8 + 34), ...subs.map((line) => line.length * 6.2 + 30),
        ...rows.map((row) => row.name.length * 6.8 + Math.min(24, row.type.length) * 6.2 + (row.key ? row.key.length * 6.5 + 14 : 0) + 42), 0);
      const w = clamp(Math.round(widest), 160, 340);
      const head = 18 + lines.length * 17 + subs.length * 14 + (type === 'class' ? 12 : 0);
      return { ...base, table: true, caption: type === 'class' ? CLASS_KIND[item.kind] || 'classe' : '', lines, subs, rows, head, w, h: head + (rows.length ? rows.length * 20 + 8 : 0) };
    }
    // `caption` is for drawings made on the spot (the code's levels), never in a file.
    const kind = kinds.find(([id]) => id === item.type)?.[1] || '';
    const caption = item.caption || (type === 'architecture' && level && level < 4 ? c4Caption(level, item, kind) : kind);
    // `whole`: the box grows with its words, and nothing is cut.
    const lines = wrap(labelOf(item), 22, whole ? 99 : 3);
    const subs = wrap(item.sublabel, 30, whole ? 99 : 3);
    const w = clamp(Math.round(Math.max(...lines.map((line) => line.length * 8), ...subs.map((line) => line.length * 6.2), caption.length * (level ? 7.4 : 6.6), 0) + 36), 128, level ? 290 : 224);
    return { ...base, caption, lines, subs, w, h: 20 + (caption ? 14 : 0) + lines.length * 18 + (subs.length ? 3 + subs.length * 14 : 0) };
  }

  /* ------------------------------------------------------------ automatic placement */

  /** Positions that keep their order and their gaps, as near as possible to where each wants to be. */
  function settle(wanted, sizes, gap) {
    const offsets = [];
    sizes.forEach((size, index) => { offsets[index] = index ? offsets[index - 1] + sizes[index - 1] / 2 + gap + size / 2 : 0; });
    const blocks = [];
    wanted.forEach((value, index) => {
      blocks.push({ sum: value - offsets[index], count: 1 });
      while (blocks.length > 1 && blocks[blocks.length - 2].sum / blocks[blocks.length - 2].count > blocks[blocks.length - 1].sum / blocks[blocks.length - 1].count) {
        const last = blocks.pop();
        blocks[blocks.length - 1].sum += last.sum;
        blocks[blocks.length - 1].count += last.count;
      }
    });
    const out = [];
    for (const block of blocks) for (let n = 0; n < block.count; n += 1) out.push(block.sum / block.count + offsets[out.length]);
    return out;
  }

  /**
   * One connected group of parts in layers: what leads, first; a line that skips layers gets
   * a place of its own in each, so it never runs behind a box. `dir` is 'TB' or 'LR'.
   */
  function layered(nodes, edges, dir, gaps) {
    const index = new Map(nodes.map((node, at) => [node.id, at]));
    const out = nodes.map(() => []);
    for (const edge of edges) if (edge.from !== edge.to) out[index.get(edge.from)].push(edge);
    // A line that closes a circle is followed backwards for the layering only.
    const state = nodes.map(() => 0);
    const back = new Set();
    const visit = (at) => {
      state[at] = 1;
      for (const edge of out[at]) {
        const to = index.get(edge.to);
        if (state[to] === 1) back.add(edge); else if (!state[to]) visit(to);
      }
      state[at] = 2;
    };
    const incoming = nodes.map((node) => edges.filter((edge) => edge.to === node.id && edge.from !== node.id).length);
    nodes.map((_, at) => at).sort((a, b) => Math.min(1, incoming[a]) - Math.min(1, incoming[b]) || a - b).forEach((at) => { if (!state[at]) visit(at); });
    const flow = edges.filter((edge) => edge.from !== edge.to).map((edge) => (back.has(edge) ? { edge, a: index.get(edge.to), b: index.get(edge.from), back: true } : { edge, a: index.get(edge.from), b: index.get(edge.to) }));

    const rank = nodes.map(() => 0);
    for (let pass = 0; pass < nodes.length; pass += 1) {
      let moved = false;
      for (const line of flow) if (rank[line.b] < rank[line.a] + 1) { rank[line.b] = rank[line.a] + 1; moved = true; }
      if (!moved) break;
    }
    // A part nothing leads to sits just before what it leads to, not at the far start.
    nodes.forEach((_, at) => {
      const next = flow.filter((line) => line.a === at).map((line) => rank[line.b]);
      if (next.length && !flow.some((line) => line.b === at)) rank[at] = Math.max(0, Math.min(...next) - 1);
    });

    const tall = dir === 'LR';
    const layers = Array.from({ length: Math.max(0, ...rank) + 1 }, () => []);
    const items = nodes.map((node, at) => ({ size: tall ? node.h : node.w, depth: tall ? node.w : node.h, rank: rank[at], up: [], down: [], cross: 0 }));
    items.forEach((item) => layers[item.rank].push(item));
    const chains = flow.map((line) => {
      const chain = [];
      let last = items[line.a];
      for (let level = rank[line.a] + 1; level < rank[line.b]; level += 1) {
        const bend = { size: 18, depth: 0, rank: level, up: [], down: [], cross: 0, bend: true };
        layers[level].push(bend);
        last.down.push(bend); bend.up.push(last);
        chain.push(bend);
        last = bend;
      }
      last.down.push(items[line.b]); items[line.b].up.push(last);
      return { ...line, chain };
    });

    const crossings = () => {
      let total = 0;
      for (const layer of layers) {
        const lines = [];
        layer.forEach((item, at) => item.down.forEach((to) => lines.push([at, layers[to.rank].indexOf(to)])));
        for (let i = 0; i < lines.length; i += 1) for (let j = i + 1; j < lines.length; j += 1) if ((lines[i][0] - lines[j][0]) * (lines[i][1] - lines[j][1]) < 0) total += 1;
      }
      return total;
    };
    let best = { score: crossings(), order: layers.map((layer) => [...layer]) };
    for (let sweep = 0; sweep < 10 && best.score; sweep += 1) {
      const downwards = sweep % 2 === 0;
      for (const layer of downwards ? layers.slice(1) : layers.slice(0, -1).reverse()) {
        const near = downwards ? 'up' : 'down';
        const places = new Map();
        layer.forEach((item, at) => {
          const others = item[near];
          places.set(item, others.length ? others.reduce((sum, other) => sum + layers[other.rank].indexOf(other), 0) / others.length : at);
        });
        layer.sort((a, b) => places.get(a) - places.get(b));
      }
      const score = crossings();
      if (score < best.score) best = { score, order: layers.map((layer) => [...layer]) };
    }
    best.order.forEach((layer, level) => { layers[level] = layer; });

    for (const layer of layers) { let at = 0; for (const item of layer) { item.cross = at + item.size / 2; at += item.size + gaps.cross; } }
    for (let sweep = 0; sweep < 12; sweep += 1) {
      for (const layer of sweep % 2 ? [...layers].reverse() : layers) {
        const wanted = layer.map((item) => { const near = [...item.up, ...item.down]; return near.length ? near.reduce((sum, other) => sum + other.cross, 0) / near.length : item.cross; });
        settle(wanted, layer.map((item) => item.size), gaps.cross).forEach((value, at) => { layer[at].cross = value; });
      }
    }
    let along = 0;
    const starts = layers.map((layer) => { const depth = Math.max(0, ...layer.map((item) => item.depth)); const start = along; along += depth + gaps.along; return { start, depth }; });
    const low = Math.min(...items.map((item) => item.cross - item.size / 2), ...chains.flatMap((line) => line.chain.map((item) => item.cross - 9)));
    const at = (item) => { const layer = starts[item.rank]; const main = layer.start + layer.depth / 2; return tall ? [main, item.cross - low] : [item.cross - low, main]; };
    const places = new Map(nodes.map((node, n) => { const [x, y] = at(items[n]); return [node.id, { x: x - node.w / 2, y: y - node.h / 2 }]; }));
    const via = new Map(chains.map((line) => [line.edge, (line.back ? [...line.chain].reverse() : line.chain).map(at)]));
    const size = (key, extent) => Math.max(...nodes.map((node) => places.get(node.id)[key] + node[extent]), ...[...via.values()].flat().map((point) => point[key === 'x' ? 0 : 1] + 9));
    return { places, via, w: size('x', 'w'), h: size('y', 'h'), dir };
  }

  /** Every group of connected parts laid out, the way that fits a screen best, then packed. */
  function arrange(nodes, edges, gaps) {
    const group = new Map(nodes.map((node) => [node.id, node.id]));
    const find = (id) => { let at = id; while (group.get(at) !== at) at = group.get(at); return at; };
    for (const edge of edges) group.set(find(edge.from), find(edge.to));
    const groups = new Map();
    for (const node of nodes) { const key = find(node.id); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(node); }
    const blocks = [];
    const loose = [];
    for (const members of groups.values()) {
      if (members.length === 1) { loose.push({ places: new Map([[members[0].id, { x: 0, y: 0 }]]), via: new Map(), w: members[0].w, h: members[0].h, dir: 'TB' }); continue; }
      const ids = new Set(members.map((node) => node.id));
      const own = edges.filter((edge) => ids.has(edge.from));
      // Nearest to a screen's shape, 3:2, without growing the area for it.
      const score = (block) => Math.max(block.w / 1.5, block.h);
      const down = layered(members, own, 'TB', { cross: gaps.cross, along: gaps.down });
      const across = layered(members, own, 'LR', { cross: Math.round(gaps.cross * 0.7), along: gaps.across });
      blocks.push(score(across) < score(down) ? across : down);
    }
    blocks.sort((a, b) => b.w * b.h - a.w * a.h);
    const all = [...blocks, ...loose.sort((a, b) => b.h - a.h)];
    const gap = gaps.cross + 16;
    const target = Math.max(...all.map((block) => block.w), Math.sqrt(all.reduce((sum, block) => sum + (block.w + gap) * (block.h + gap), 0) * 1.6));
    const places = new Map();
    const via = new Map();
    const dirs = new Map();
    let x = 0; let y = 0; let row = 0;
    for (const block of all) {
      if (x && x + block.w > target + 1) { x = 0; y += row + gap; row = 0; }
      for (const [id, place] of block.places) { places.set(id, { x: place.x + x, y: place.y + y }); dirs.set(id, block.dir); }
      for (const [edge, points] of block.via) via.set(edge, points.map(([px, py]) => [px + x, py + y]));
      x += block.w + gap;
      row = Math.max(row, block.h);
    }
    return { places, via, dirs };
  }

  /* ------------------------------------------------------------ lines */

  const NORMAL = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };
  const sidePoint = (node, side, share = 0.5) => (side === 'top' ? [node.x + node.w * share, node.y] : side === 'bottom' ? [node.x + node.w * share, node.y + node.h]
    : side === 'left' ? [node.x, node.y + node.h * share] : [node.x + node.w, node.y + node.h * share]);

  function cubic(p0, p1, n0, n1) {
    const reach = clamp(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) * 0.42, 22, 170);
    return [p0, [p0[0] + n0[0] * reach, p0[1] + n0[1] * reach], [p1[0] + n1[0] * reach, p1[1] + n1[1] * reach], p1];
  }
  const pointOn = ([a, b, c, d], t) => [0, 1].map((k) => (1 - t) ** 3 * a[k] + 3 * (1 - t) ** 2 * t * b[k] + 3 * (1 - t) * t * t * c[k] + t ** 3 * d[k]);

  const PAIRS = [['right', 'left'], ['left', 'right'], ['bottom', 'top'], ['top', 'bottom'], ['top', 'top'], ['bottom', 'bottom'], ['right', 'right'], ['left', 'left'], ['right', 'top'], ['bottom', 'left'], ['left', 'top'], ['bottom', 'right'],
    ['top', 'right'], ['top', 'left'], ['right', 'bottom'], ['left', 'bottom']];

  /** The two sides a line leaves from and arrives at: the pair that crosses the fewest boxes, then the shortest. */
  function sidesFor(a, b, nodes) {
    let best = null;
    PAIRS.forEach((pair, order) => {
      const curve = cubic(sidePoint(a, pair[0]), sidePoint(b, pair[1]), NORMAL[pair[0]], NORMAL[pair[1]]);
      let hits = 0; let length = 0; let last = curve[0];
      for (let step = 1; step <= 14; step += 1) {
        const point = pointOn(curve, step / 14);
        length += Math.hypot(point[0] - last[0], point[1] - last[1]);
        last = point;
        if (step < 14) for (const node of nodes) if (point[0] > node.x - 3 && point[0] < node.x + node.w + 3 && point[1] > node.y - 3 && point[1] < node.y + node.h + 3) hits += node === a || node === b ? 2 : 1;
      }
      const cost = hits * 400 + length + (order > 3 ? 60 : 0);
      if (!best || cost < best.cost) best = { cost, pair };
    });
    return best.pair;
  }

  /** Routes every line and finds a free spot for its words. */
  function connect(nodes, links, { via = new Map(), dirs = new Map(), chars = 24 } = {}) {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const edges = links.map((item, index) => ({ item, index, a: byId.get(item.from), b: byId.get(item.to) })).filter((edge) => edge.a && edge.b);
    const centre = (node) => [node.x + node.w / 2, node.y + node.h / 2];
    const ports = new Map();
    for (const edge of edges) {
      if (edge.a === edge.b) { edge.sides = ['right', 'right']; continue; }
      edge.via = via.get(edge.item) || null;
      const dir = edge.via ? dirs.get(edge.a.id) : '';
      if (dir) {
        const key = dir === 'LR' ? 0 : 1;
        const forward = centre(edge.b)[key] >= centre(edge.a)[key];
        edge.sides = dir === 'LR' ? (forward ? ['right', 'left'] : ['left', 'right']) : (forward ? ['bottom', 'top'] : ['top', 'bottom']);
      } else edge.sides = sidesFor(edge.a, edge.b, nodes);
      [[edge.a, edge.sides[0], 'a'], [edge.b, edge.sides[1], 'b']].forEach(([node, side, end]) => {
        const key = `${node.id}|${side}`;
        if (!ports.has(key)) ports.set(key, []);
        const far = end === 'a' ? edge.via?.[0] || centre(edge.b) : edge.via?.[edge.via.length - 1] || centre(edge.a);
        ports.get(key).push({ edge, end, far: side === 'top' || side === 'bottom' ? far[0] : far[1] });
      });
    }
    // Lines that share a side are spread along it, in the order of where they go.
    for (const list of ports.values()) list.sort((p, q) => p.far - q.far || p.edge.index - q.edge.index).forEach((port, at) => { port.edge[`share${port.end}`] = (at + 1) / (list.length + 1); });

    const taken = nodes.map((node) => ({ x: node.x - 2, y: node.y - 2, w: node.w + 4, h: node.h + 4 }));
    const clash = (spot) => taken.reduce((sum, other) => sum + Math.max(0, Math.min(spot.x + spot.w, other.x + other.w) - Math.max(spot.x, other.x)) * Math.max(0, Math.min(spot.y + spot.h, other.y + other.h) - Math.max(spot.y, other.y)), 0);
    for (const edge of edges) {
      const curves = [];
      if (edge.a === edge.b) {
        const [x, y] = [edge.a.x + edge.a.w, edge.a.y + edge.a.h / 2];
        curves.push([[x, y - 12], [x + 54, y - 34], [x + 54, y + 34], [x, y + 12]]);
      } else {
        const start = sidePoint(edge.a, edge.sides[0], edge.sharea);
        const end = sidePoint(edge.b, edge.sides[1], edge.shareb);
        const stops = [start, ...(edge.via || []), end];
        for (let n = 1; n < stops.length; n += 1) {
          const n0 = n === 1 ? NORMAL[edge.sides[0]] : NORMAL[edge.sides[0]];
          curves.push(cubic(stops[n - 1], stops[n], n0, NORMAL[edge.sides[1]]));
        }
      }
      edge.curves = curves;
      edge.d = `M${curves[0][0].map(round).join(',')}${curves.map((curve) => ` C${curve.slice(1).map((point) => point.map(round).join(',')).join(' ')}`).join('')}`;
      edge.lines = wrap(edge.item.label, chars, 3);
      edge.change = edge.item.change || '';
      if (edge.lines.length) {
        const w = Math.max(...edge.lines.map((line) => line.length)) * 6.3 + 12;
        const h = edge.lines.length * 14 + 6;
        let best = null;
        for (const [nth, curve] of curves.entries()) {
          for (const t of [0.5, 0.38, 0.62, 0.26, 0.74, 0.16, 0.84]) {
            const [x, y] = pointOn(curve, t);
            const spot = { x: x - w / 2, y: y - h / 2, w, h };
            const cost = clash(spot) + Math.abs(t - 0.5) * 40 + Math.abs(nth - (curves.length - 1) / 2) * 12;
            if (!best || cost < best.cost) best = { cost, spot };
          }
        }
        edge.label = best.spot;
        taken.push(best.spot);
      }
      const near = (point, normal) => [point[0] + normal[0] * 15 + (normal[0] ? 0 : 10), point[1] + normal[1] * 15 + (normal[0] ? -7 : 4)];
      if (edge.item.fromCardinality) {
        edge.ends = [[CARDINAL[edge.item.fromCardinality] || '', near(curves[0][0], NORMAL[edge.sides[0]])], [CARDINAL[edge.item.toCardinality] || '', near(curves[curves.length - 1][3], NORMAL[edge.sides[1]])]];
      }
    }
    return edges;
  }

  /* ------------------------------------------------------------ one scene per family of types */

  function bounds(scene) {
    const boxes = [...scene.nodes, ...(scene.areas || []), ...scene.edges.filter((edge) => edge.label).map((edge) => edge.label),
      ...scene.edges.flatMap((edge) => (edge.curves || []).flatMap((curve) => [0.2, 0.5, 0.8].map((t) => { const [x, y] = pointOn(curve, t); return { x, y, w: 0, h: 0 }; })))];
    if (!boxes.length) return { x: 0, y: 0, w: 480, h: 280 };
    const x = Math.min(...boxes.map((item) => item.x)); const y = Math.min(...boxes.map((item) => item.y));
    return { x, y, w: Math.max(...boxes.map((item) => item.x + item.w)) - x, h: Math.max(...boxes.map((item) => item.y + item.h)) - y };
  }

  /** Boxes and lines, placed by themselves or by hand: architecture, states, tables, classes, trees. */
  function graphScene(diagram, type, level = 0, kinds = null) {
    const spec = Editor.SPEC[type];
    const nodes = listOf(diagram, spec.parts).filter((item) => item.id).map((item) => box(type, item, level, kinds, Boolean(diagram.meta?.canvas?.whole)));
    const ids = new Set(nodes.map((node) => node.id));
    const links = type === 'tree' ? nodes.filter((node) => ids.has(node.item.parent)).map((node) => ({ from: node.item.parent, to: node.id, parent: true, change: node.change === 'removed' ? 'removed' : '' }))
      : listOf(diagram, spec.links).filter((item) => ids.has(item.from) && ids.has(item.to));
    const saved = diagram.meta?.canvas?.positions || {};
    const frozen = type === 'architecture' && diagram.layout?.mode === 'grid';
    const placeOf = (node) => (Array.isArray(saved[node.id]) ? saved[node.id] : frozen && Array.isArray(node.item.pos) ? node.item.pos : null);
    const placed = nodes.filter(placeOf);
    const worded = links.some((link) => link.label);
    const gaps = type === 'erd' || type === 'class' ? { cross: 44, down: 76, across: worded ? 150 : 90 } : type === 'tree' ? { cross: 28, down: 56, across: 70 } : { cross: 46, down: worded ? 92 : 64, across: worded ? 168 : 84 };
    const auto = arrange(placed.length ? nodes.filter((node) => !placeOf(node)) : nodes, placed.length ? links.filter((link) => !placeOf(nodes.find((node) => node.id === link.from)) && !placeOf(nodes.find((node) => node.id === link.to))) : links, gaps);
    for (const node of placed) [node.x, node.y] = placeOf(node).map(Number);
    // What has no place yet goes under what was placed by hand, where it is seen.
    const floor = placed.length ? Math.max(...placed.map((node) => node.y + node.h)) + 64 : 0;
    const left = placed.length ? Math.min(...placed.map((node) => node.x)) : 0;
    for (const node of nodes) if (!placeOf(node)) { const place = auto.places.get(node.id); node.x = place.x + left; node.y = place.y + floor; }
    const edges = connect(nodes, links, placed.length ? {} : auto);
    const areas = listOf(diagram, 'boundaries').map((item, index) => {
      const inside = nodes.filter((node) => (item.wraps || []).includes(node.id));
      if (!inside.length) return null;
      const x = Math.min(...inside.map((node) => node.x)) - 20; const y = Math.min(...inside.map((node) => node.y)) - 38;
      return { kind: 'group', index, label: String(item.label || ''), x, y, w: Math.max(...inside.map((node) => node.x + node.w)) + 20 - x, h: Math.max(...inside.map((node) => node.y + node.h)) + 20 - y, change: item.change || '' };
    }).filter(Boolean);
    return { type, shape: 'graph', movable: true, nodes, edges, areas };
  }

  /** Lanes and columns (workflow) or stages (data flow): the file says where each part sits. */
  function gridScene(diagram, type, kinds = null) {
    const spec = Editor.SPEC[type];
    const nodes = listOf(diagram, spec.parts).filter((item) => item.id).map((item) => box(type, item, 0, kinds, Boolean(kinds)));
    const flow = type === 'dataflow';
    const lanes = flow ? [{ id: '', label: '' }] : listOf(diagram, 'lanes');
    const stages = flow ? listOf(diagram, 'stages') : [];
    const columnOf = (node) => Math.max(0, Number(flow ? node.item.stage : node.item.col) || 0);
    const laneOf = (node) => (flow ? 0 : Math.max(0, lanes.findIndex((lane) => lane.id === node.item.lane)));
    const columns = Math.max(stages.length, 1, ...nodes.map((node) => columnOf(node) + 1));
    const links = listOf(diagram, spec.links);
    const widths = Array.from({ length: columns }, (_, col) => Math.max(140, ...nodes.filter((node) => columnOf(node) === col).map((node) => node.w)));
    const gap = links.some((link) => link.label) ? 132 : 76;
    const starts = []; widths.forEach((width, col) => { starts[col] = col ? starts[col - 1] + widths[col - 1] + gap : 0; });
    const total = starts[columns - 1] + widths[columns - 1];
    const areas = [];
    const cells = [];
    let y = 0;
    lanes.forEach((lane, at) => {
      const inLane = nodes.filter((node) => laneOf(node) === at);
      const stacks = Array.from({ length: columns }, (_, col) => {
        const stack = inLane.filter((node) => columnOf(node) === col);
        return flow ? stack.sort((a, b) => (Number(a.item.row) || 0) - (Number(b.item.row) || 0)) : stack;
      });
      const height = (stack) => stack.reduce((sum, node) => sum + node.h + 26, -26);
      const inner = Math.max(64, ...stacks.map(height));
      stacks.forEach((stack, col) => {
        let top = y + 24 + (inner - height(stack)) / 2;
        for (const node of stack) { node.x = starts[col] + (widths[col] - node.w) / 2; node.y = top; top += node.h + 26; }
      });
      if (!flow) areas.push({ kind: 'lane', index: at, label: String(lane.label || lane.id), x: -158, y, w: total + 182, h: inner + 48 });
      cells.push({ lane: at, y, h: inner + 48 });
      y += inner + 48;
    });
    if (flow) stages.forEach((stage, col) => areas.push({ kind: 'stage', index: col, label: String(stage.label || ''), x: starts[col] - 22, y: -40, w: widths[col] + 44, h: y + 40 }));
    for (const group of listOf(diagram, 'groups')) {
      const at = lanes.findIndex((lane) => lane.id === group.lane);
      if (at < 0) continue;
      const from = clamp(Number(group.fromCol) || 0, 0, columns - 1); const to = clamp(Number(group.toCol) || 0, from, columns - 1);
      areas.push({ kind: 'group', label: String(group.label || ''), x: starts[from] - 14, y: cells[at].y + 4, w: starts[to] + widths[to] - starts[from] + 28, h: cells[at].h - 8 });
    }
    for (const phase of listOf(diagram, 'phases')) {
      const from = clamp(Number(phase.fromCol) || 0, 0, columns - 1); const to = clamp(Number(phase.toCol) || 0, from, columns - 1);
      areas.push({ kind: 'phase', label: String(phase.label || ''), x: starts[from] - 14, y: -34, w: starts[to] + widths[to] - starts[from] + 28, h: 26 });
    }
    const edges = connect(nodes, links.filter((link) => nodes.some((node) => node.id === link.from) && nodes.some((node) => node.id === link.to)), { chars: 20 });
    return { type, shape: 'grid', movable: true, nodes, edges, areas, grid: { starts, widths, gap, cells, columns, flow, max: flow ? Math.max(0, stages.length - 1) : Editor.lastCol(diagram) } };
  }

  /** Who talks to whom, from top to bottom. */
  function sequenceScene(diagram) {
    const nodes = listOf(diagram, 'participants').filter((item) => item.id).map((item) => box('sequence', item));
    const messages = listOf(diagram, 'messages').map((item, index) => ({ item, index })).sort((a, b) => (Number(a.item.y) || 0) - (Number(b.item.y) || 0) || a.index - b.index);
    const step = Math.max(210, ...nodes.map((node) => node.w + 40));
    const head = Math.max(0, ...nodes.map((node) => node.h));
    nodes.forEach((node, at) => { node.x = at * step + (step - node.w) / 2; node.y = head - node.h; });
    const axis = new Map(nodes.map((node) => [node.id, node.x + node.w / 2]));
    let y = head + 34;
    const edges = [];
    for (const { item, index } of messages) {
      const from = axis.get(item.from); const to = axis.get(item.to);
      if (from === undefined || to === undefined) continue;
      const self = item.from === item.to;
      const lines = wrap(item.label, Math.max(26, Math.floor((Math.abs(to - from) - 30) / 6.3)), 3);
      const w = Math.max(...lines.map((line) => line.length), 1) * 6.3 + 12; const h = lines.length * 14 + 6;
      y += h;
      const curves = self ? [[[from, y], [from + 64, y], [from + 64, y + 30], [from, y + 30]]] : [[[from, y], [from + (to - from) / 3, y], [from + (to - from) * 2 / 3, y], [to, y]]];
      edges.push({ item, index, order: edges.length, curves, d: self ? `M${from},${y} h44 v26 h-44` : `M${from},${y} L${to},${y}`, lines, label: { x: self ? from + 52 : (from + to) / 2 - w / 2, y: self ? y - 2 : y - h - 2, w, h }, change: item.change || '', y });
      y += self ? 46 : 22;
    }
    const areas = nodes.map((node) => ({ kind: 'life', x: axis.get(node.id), y: node.y + node.h, w: 0, h: y + 14 - node.y - node.h }));
    for (const segment of listOf(diagram, 'segments')) {
      const inside = edges.filter((edge) => Number(edge.item.y) >= Number(segment.from) && Number(edge.item.y) <= Number(segment.to));
      if (inside.length) areas.push({ kind: 'group', label: String(segment.label || ''), x: 6, y: inside[0].label.y - 26, w: nodes.length * step - 12, h: inside[inside.length - 1].y - inside[0].label.y + 44 });
    }
    return { type: 'sequence', shape: 'sequence', movable: 'order', nodes, edges, areas, step };
  }

  const day = (at) => { const time = new Date(at); return Number.isNaN(time.getTime()) ? String(at || '') : time.toLocaleDateString('pt-PT', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }); };
  const clock = (at) => { const text = String(at || '').slice(11, 16); return text && text !== '00:00' ? text : ''; };

  /** What happened, in order of time. */
  function timelineScene(diagram) {
    const lanes = new Map(listOf(diagram, 'lanes').map((lane) => [lane.id, String(lane.label || lane.id)]));
    let y = 0;
    const nodes = listOf(diagram, 'events').filter((item) => item.id).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).map((item) => {
      const lines = wrap(item.title, 46, 3); const subs = wrap([lanes.get(item.lane), item.detail].filter(Boolean).join(' · '), 62, 4);
      const node = { id: item.id, item, kind: item.kind || 'default', change: item.change || '', linked: Boolean(item.sources?.length), caption: '', lines, subs, x: 150, y, w: 420, h: 20 + lines.length * 18 + (subs.length ? 3 + subs.length * 14 : 0), when: [day(item.at), clock(item.at)] };
      y += node.h + 22;
      return node;
    });
    return { type: 'timeline', shape: 'timeline', movable: false, nodes, edges: [], areas: nodes.length ? [{ kind: 'axis', x: 126, y: 0, w: 0, h: Math.max(0, y - 22) }] : [] };
  }

  /** Where the time went: one bar per step, on one scale. */
  function waterfallScene(diagram) {
    const spans = listOf(diagram, 'spans').filter((item) => item.id);
    const endOf = (item) => (item.end !== undefined ? Number(item.end) : (Number(item.start) || 0) + (Number(item.duration) || 0)) || 0;
    const low = Math.min(0, ...spans.map((item) => Number(item.start) || 0)); const high = Math.max(1, ...spans.map(endOf));
    const scale = 640 / (high - low); const unit = String(diagram.meta?.unit || 'ms');
    const depth = (item, seen = 0) => { const parent = spans.find((other) => other.id === item.parent); return parent && seen < 8 ? 1 + depth(parent, seen + 1) : 0; };
    const nodes = spans.map((item, at) => {
      const start = Number(item.start) || 0; const end = Math.max(start, endOf(item));
      return { id: item.id, item, bar: true, kind: item.status || '', change: item.change || '', linked: Boolean(item.sources?.length), lines: wrap(labelOf(item), 34 - depth(item) * 2, 1), subs: [], indent: depth(item) * 14, x: 250 + (start - low) * scale, y: 30 + at * 38, w: Math.max(4, (end - start) * scale), h: 24, span: `${round(end - start)} ${unit}` };
    });
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((part) => ({ kind: 'tick', label: `${round(low + (high - low) * part)} ${unit}`, x: 250 + 640 * part, y: 8, w: 0, h: 22 + spans.length * 38 }));
    return { type: 'waterfall', shape: 'waterfall', movable: false, nodes, edges: [], areas: [...ticks, { kind: 'names', x: 0, y: 0, w: 960, h: 34 + spans.length * 38 }] };
  }

  /** Where everything goes. Never throws on a half-written diagram: what cannot be placed is left out. */
  /** `level`: the C4 layer an architecture is drawn at (1 to 3); without it, boxes say only their type.
   *  `kinds`: the names of the types there, when they are not the format's own. */
  function scene(diagram, { level = 0, kinds = null } = {}) {
    const type = diagram?.diagram_type;
    const made = type === 'sequence' ? sequenceScene(diagram) : type === 'timeline' ? timelineScene(diagram) : type === 'waterfall' ? waterfallScene(diagram)
      : type === 'workflow' || type === 'dataflow' ? gridScene(diagram, type, kinds) : Editor.SPEC[type] ? graphScene(diagram, type, level, kinds) : null;
    if (!made) return null;
    made.title = String(diagram.meta?.title || '');
    made.bounds = bounds(made);
    return made;
  }

  /* ------------------------------------------------------------ the drawing */

  // Colours are variables so the page's theme applies; an exported file carries these same rules.
  const STYLE = `
.dg{--dg-ink:#1c1c1e;--dg-soft:#6e6e73;--dg-line:#8e8e93;--dg-box:#fff;--dg-edge:#d1d1d6;--dg-paper:#fff;--dg-band:rgba(120,120,128,.07);--dg-pick:#9a7412;
--dg-frontend:#2f6fde;--dg-backend:#1f8a5b;--dg-database:#7a4fd0;--dg-cloud:#0f8a9d;--dg-security:#c2571a;--dg-messagebus:#b3318a;--dg-external:#6e6e73;
font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
[data-theme="dark"] .dg{--dg-ink:#f2f2f7;--dg-soft:#a5a5ab;--dg-line:#8e8e93;--dg-box:#242427;--dg-edge:#48484c;--dg-paper:#161618;--dg-band:rgba(160,160,170,.08);--dg-pick:#d4af37;
--dg-frontend:#6ea2ff;--dg-backend:#4fc78d;--dg-database:#ad8bf5;--dg-cloud:#4cc3d6;--dg-security:#f0965c;--dg-messagebus:#ea7cc7;--dg-external:#a5a5ab}
.dg text{fill:var(--dg-ink);font-size:13px}
.dg-box{fill:var(--dg-box);stroke:var(--dg-edge);stroke-width:1.2}
.dg-node{--k:var(--dg-external)}.dg-node.k-person{--k:var(--dg-frontend)}.dg-node.k-system{--k:var(--dg-pick)}
.dg-node.k-frontend,.dg-node.k-active{--k:var(--dg-frontend)}.dg-node.k-backend,.dg-node.k-success,.dg-node.k-recovery,.dg-node.k-ok{--k:var(--dg-backend)}.dg-node.k-database,.dg-node.k-start,.dg-node.k-change{--k:var(--dg-database)}
.dg-node.k-cloud,.dg-node.k-waiting,.dg-node.k-action{--k:var(--dg-cloud)}.dg-node.k-security,.dg-node.k-decision,.dg-node.k-alert,.dg-node.k-incomplete{--k:var(--dg-security)}.dg-node.k-messagebus,.dg-node.k-failure,.dg-node.k-error{--k:var(--dg-messagebus)}
.dg-node.k-faz{--k:var(--dg-frontend)}.dg-node.k-responde{--k:var(--dg-backend)}.dg-node.k-decide{--k:var(--dg-database)}.dg-node.k-espera{--k:var(--dg-cloud)}.dg-node.k-custa{--k:var(--dg-security)}.dg-node.k-fim{--k:var(--dg-pick)}
.is-dense .dg-edge:not(.is-near) :is(.dg-words,.dg-plate){display:none}.is-dense .dg-edge.is-near .dg-path{stroke:var(--dg-ink);stroke-width:2.2}
.dg-mark{fill:var(--k)}.dg-wash{fill:var(--k);opacity:.12}
.dg text.dg-cap{fill:var(--k);font-size:10px;font-weight:700;letter-spacing:.05em;text-transform:uppercase}
.dg text.dg-name{font-size:14px;font-weight:600}.dg text.dg-sub{fill:var(--dg-soft);font-size:11.5px}
.dg text.dg-field{font-size:12px}.dg text.dg-type{fill:var(--dg-soft);font-size:11px}.dg text.dg-key{fill:var(--k);font-size:10px;font-weight:700}
.dg-rule{stroke:var(--dg-edge);stroke-width:1}
.dg-path{fill:none;stroke:var(--dg-line);stroke-width:1.5}.dg-hit{fill:none;stroke:transparent;stroke-width:16}
.dg-edge.v-emphasis .dg-path{stroke-width:2.6;stroke:var(--dg-ink)}.dg-edge.v-dashed .dg-path,.dg-edge.v-return .dg-path,.dg-edge.r-dependency .dg-path,.dg-edge.r-realization .dg-path{stroke-dasharray:6 5}.dg-edge.v-security .dg-path{stroke:var(--dg-security)}
.dg-tip{fill:var(--dg-line)}.dg-plate{fill:var(--dg-paper);opacity:.92}.dg text.dg-words{fill:var(--dg-ink);font-size:11.5px}.dg text.dg-end{fill:var(--dg-soft);font-size:11px;font-weight:700}
.dg-lane{fill:var(--dg-band);stroke:var(--dg-edge);stroke-width:1}.dg-group{fill:none;stroke:var(--dg-line);stroke-width:1.2;stroke-dasharray:5 4}.dg-life{stroke:var(--dg-edge);stroke-width:1.2;stroke-dasharray:4 4}.dg-axis{stroke:var(--dg-edge);stroke-width:2}
.dg text.dg-area{fill:var(--dg-soft);font-size:12px;font-weight:600}
.dg .c-added .dg-box{stroke:#2f9e6b;stroke-width:2.6}.dg .c-modified .dg-box{stroke:#c58a12;stroke-width:2.6}.dg .c-removed .dg-box{stroke:#c0453a;stroke-width:2;stroke-dasharray:6 5}.dg .c-removed{opacity:.55}
.dg .c-added .dg-path{stroke:#2f9e6b;stroke-width:2.4}.dg .c-modified .dg-path{stroke:#c58a12;stroke-width:2.4}.dg .c-removed .dg-path{stroke:#c0453a;stroke-dasharray:6 5}
.dg .is-marked .dg-box{stroke:var(--dg-pick);stroke-width:2.6}.dg.is-review .dg-node:not([class*="c-"]),.dg.is-review .dg-edge:not([class*="c-"]){opacity:.45}`;

  const lineText = (lines, x, y, step, cls, anchor = 'start') => lines.map((line, at) => `<text class="${cls}" x="${round(x)}" y="${round(y + at * step)}"${anchor === 'start' ? '' : ` text-anchor="${anchor}"`}>${esc(line)}</text>`).join('');

  function drawNode(node, sceneShape, opts) {
    const { x, y, w, h } = node;
    const classes = ['dg-node', node.kind ? `k-${String(node.kind).replace(/[^a-z-]/g, '')}` : '', node.change ? `c-${node.change}` : '', opts.marks?.includes(node.id) ? 'is-marked' : '', node.item?.papel ? `p-${String(node.item.papel).replace(/[^a-z]/g, '')}` : ''].filter(Boolean).join(' ');
    const name = labelOf(node.item);
    let inner;
    if (node.bar) {
      inner = `<rect class="dg-wash" x="0" y="${y - 7}" width="960" height="38" style="opacity:0"/>${lineText(node.lines, 8 + node.indent, y + 16, 16, 'dg-field')}<rect class="dg-box" x="${round(x)}" y="${y}" width="${round(w)}" height="${h}" rx="4" style="fill:var(--k);fill-opacity:.3;stroke:var(--k)"/><text class="dg-type" x="${round(x + w > 820 ? x - 6 : x + w + 6)}" y="${y + 16}"${x + w > 820 ? ' text-anchor="end"' : ''}>${esc(node.span)}</text>`;
    } else if (node.table) {
      const cx = x + w / 2; let at = y + 18;
      inner = `<rect class="dg-box" x="${round(x)}" y="${round(y)}" width="${w}" height="${h}" rx="8"/><path class="dg-wash" d="M${round(x)},${round(y + node.head)} v${-(node.head - 8)} q0,-8 8,-8 h${w - 16} q8,0 8,8 v${node.head - 8} z"/>`;
      if (node.caption) { inner += lineText([node.caption], cx, at - 2, 0, 'dg-cap', 'middle'); at += 13; }
      inner += lineText(node.lines, cx, at + 3, 17, 'dg-name', 'middle'); at += node.lines.length * 17;
      inner += lineText(node.subs, cx, at + 1, 14, 'dg-sub', 'middle');
      if (node.rows.length) inner += `<line class="dg-rule" x1="${round(x)}" x2="${round(x + w)}" y1="${round(y + node.head)}" y2="${round(y + node.head)}"/>`;
      node.rows.forEach((row, n) => {
        const base = y + node.head + 18 + n * 20;
        const type = row.type.length > 24 ? `${row.type.slice(0, 23)}…` : row.type;
        const room = Math.floor((w - 32 - type.length * 6.2 - (row.key ? row.key.length * 6.5 + 14 : 0)) / 6.5);
        inner += `${row.key ? `<text class="dg-key" x="${round(x + 12)}" y="${round(base)}">${esc(row.key)}</text>` : ''}<text class="dg-field" x="${round(x + 12 + (row.key ? row.key.length * 6.5 + 8 : 0))}" y="${round(base)}">${esc(row.name.length > room ? `${row.name.slice(0, Math.max(3, room - 1))}…` : row.name)}</text><text class="dg-type" x="${round(x + w - 12)}" y="${round(base)}" text-anchor="end">${esc(type)}</text>`;
      });
    } else {
      const left = x + 18; let at = y + 20;
      const rx = node.kind === 'external' || node.kind === 'start' ? 18 : 9;
      const shape = node.kind === 'database' && sceneShape !== 'timeline'
        ? `<path class="dg-box" d="M${round(x)},${round(y + 5)} a${w / 2},7 0 0 1 ${w},0 v${h - 10} a${w / 2},7 0 0 1 ${-w},0 z"/><path class="dg-rule" fill="none" d="M${round(x)},${round(y + 5)} a${w / 2},7 0 0 0 ${w},0"/>`
        : `<rect class="dg-box" x="${round(x)}" y="${round(y)}" width="${w}" height="${h}" rx="${rx}"/>`;
      inner = `${shape}<rect class="dg-mark" x="${round(x + 7)}" y="${round(y + 14)}" width="3.5" height="${h - 28}" rx="1.75"/>`;
      if (node.caption) { inner += lineText([node.caption], left, at - 1, 0, 'dg-cap'); at += 15; } else at += 2;
      inner += lineText(node.lines, left, at + 1, 18, 'dg-name'); at += node.lines.length * 18;
      inner += lineText(node.subs, left, at + 1, 14, 'dg-sub');
      if (node.when) inner += `${lineText([node.when[0]], 112, y + 22, 0, 'dg-field', 'end')}${node.when[1] ? lineText([node.when[1]], 112, y + 37, 0, 'dg-type', 'end') : ''}<circle class="dg-mark" cx="126" cy="${round(y + 18)}" r="6"/>`;
    }
    const marks = `${node.item.texto ? `<text class="dg-cap" x="${round(x + w - 12)}" y="${round(y + 15)}" text-anchor="end"><title>Tem mais para ler: toque</title>≡</text>` : ''}${node.drill ? `<text class="dg-cap" x="${round(x + w - 12)}" y="${round(y + 15)}" text-anchor="end"><title>Abre noutro diagrama</title>↓</text>` : ''}`;
    return `<g class="${classes}" data-dg-node="${esc(node.id)}" ${opts.interactive ? `tabindex="0" role="button" aria-label="${esc([name, node.caption, node.subs?.join(' ')].filter(Boolean).join(', '))}"` : ''}>${inner}${marks}</g>`;
  }

  const TIP = { inheritance: 'hollow', realization: 'hollow', composition: 'diamond', aggregation: 'openDiamond' };

  function drawEdge(edge, type, uid) {
    const rel = type === 'class' ? edge.item.kind || 'association' : '';
    const classes = ['dg-edge', edge.item.variant ? `v-${String(edge.item.variant).replace(/[^a-z]/g, '')}` : '', rel ? `r-${rel}` : '', edge.change ? `c-${edge.change}` : '', edge.item.alerta ? 'is-warn is-alerta' : ''].filter(Boolean).join(' ');
    const plain = type === 'tree' || type === 'erd' || rel === 'association';
    const tip = TIP[rel] || 'tip';
    const marker = plain ? '' : tip === 'diamond' || tip === 'openDiamond' ? ` marker-start="url(#${uid}-${tip})"` : ` marker-end="url(#${uid}-${tip})"`;
    const label = edge.label ? `<rect class="dg-plate" x="${round(edge.label.x)}" y="${round(edge.label.y)}" width="${round(edge.label.w)}" height="${edge.label.h}" rx="4"/>${lineText(edge.lines, edge.label.x + edge.label.w / 2, edge.label.y + 14, 14, 'dg-words', 'middle')}` : '';
    // An arrow that asks a question (nova/c4.js, alertas): a mark a person sees without colour.
    const aviso = edge.item.alerta && edge.label ? `<circle class="dg-alerta" cx="${round(edge.label.x - 4)}" cy="${round(edge.label.y + edge.label.h / 2)}" r="9"/><text class="dg-alerta-t" x="${round(edge.label.x - 4)}" y="${round(edge.label.y + edge.label.h / 2 + 4)}" text-anchor="middle">!</text>` : '';
    const ends = (edge.ends || []).map(([text, [x, y]]) => `<text class="dg-end" x="${round(x)}" y="${round(y)}" text-anchor="middle">${text}</text>`).join('');
    const open = `<g class="${classes}" data-dg-edge="${edge.index}"${edge.item.parent === true ? ` data-dg-parent="${esc(edge.item.to)}"` : ''}>`;
    return { line: `${open}<path class="dg-hit" d="${edge.d}"/><path class="dg-path" d="${edge.d}"${marker}/></g>`, words: ends || label ? `${open}${ends}${label}${aviso}</g>` : '' };
  }

  function drawArea(area) {
    const { x, y, w, h } = area;
    const at = `x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}"`;
    if (area.kind === 'life') return `<line class="dg-life" x1="${round(x)}" x2="${round(x)}" y1="${round(y)}" y2="${round(y + h)}"/>`;
    if (area.kind === 'axis') return `<line class="dg-axis" x1="${x}" x2="${x}" y1="${y}" y2="${round(y + h)}"/>`;
    if (area.kind === 'names') return '';
    if (area.kind === 'tick') return `<line class="dg-life" x1="${round(x)}" x2="${round(x)}" y1="${y + 6}" y2="${y + h}"/><text class="dg-type" x="${round(x)}" y="${y}" text-anchor="middle">${esc(area.label)}</text>`;
    if (area.kind === 'lane') return `<g data-dg-lane="${area.index}"><rect class="dg-lane" ${at}/>${lineText(wrap(area.label, 16, 4), x + 14, y + h / 2 - (Math.min(4, wrap(area.label, 16, 4).length) - 1) * 8 + 4, 16, 'dg-area')}</g>`;
    if (area.kind === 'stage') return `<g data-dg-lane="${area.index}"><rect class="dg-lane" ${at} rx="10"/>${lineText(wrap(area.label, Math.floor(w / 7), 1), x + w / 2, y + 24, 16, 'dg-area', 'middle')}</g>`;
    if (area.kind === 'phase') return `<rect class="dg-lane" ${at} rx="6"/>${lineText([area.label], x + w / 2, y + 18, 0, 'dg-area', 'middle')}`;
    return `<g class="${area.change ? `c-${area.change}` : ''}"><rect class="dg-group" ${at} rx="12"/>${lineText([area.label], x + 14, y + 20, 0, 'dg-area')}</g>`;
  }

  /** The inside of the drawing: areas, then lines, then parts, so a line never covers a name. */
  function inner(made, { marks = [], interactive = false, uid = 'dg' } = {}) {
    const arrow = (id, shape, box, ref, style = '') => `<marker id="${uid}-${id}" viewBox="0 0 ${box} 10" refX="${ref}" refY="5" markerWidth="${box > 10 ? 15 : 8}" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse">${`<path class="dg-tip" d="${shape}"${style}/>`}</marker>`;
    const hollow = ' style="fill:var(--dg-paper);stroke:var(--dg-line);stroke-width:1.2"';
    const defs = `<defs>${arrow('tip', 'M0,0 L10,5 L0,10 z', 10, 9)}${arrow('hollow', 'M1,1 L9,5 L1,9 z', 10, 9, hollow)}${arrow('diamond', 'M0,5 L9,1 L18,5 L9,9 z', 18, 18)}${arrow('openDiamond', 'M1,5 L9,1 L17,5 L9,9 z', 18, 17, hollow)}</defs>`;
    // Every line first, then every line's words: no line strikes through another's text.
    const edges = made.edges.map((edge) => drawEdge(edge, made.type, uid));
    return `${defs}${made.areas.map(drawArea).join('')}${edges.map((edge) => edge.line).join('')}${edges.map((edge) => edge.words).join('')}${made.nodes.map((node) => drawNode(node, made.shape, { marks, interactive })).join('')}`;
  }

  const hasReview = (made) => [...made.nodes, ...made.edges].some((item) => item.change);

  /** A whole SVG file on its own: to export, to print, or to show without the canvas around it. */
  function svg(made, opts = {}) {
    const pad = 28; const { x, y, w, h } = made.bounds;
    return `<svg xmlns="http://www.w3.org/2000/svg" class="dg${hasReview(made) ? ' is-review' : ''}" viewBox="${round(x - pad)} ${round(y - pad)} ${round(w + pad * 2)} ${round(h + pad * 2)}" width="${Math.round(w + pad * 2)}" height="${Math.round(h + pad * 2)}" role="img" aria-label="${esc(made.title || 'Diagrama')}"><style>${STYLE}</style><rect x="${round(x - pad)}" y="${round(y - pad)}" width="100%" height="100%" style="fill:var(--dg-paper)"/>${inner(made, opts)}</svg>`;
  }

  return { scene, inner, svg, STYLE, wrap, box, hasReview, esc };
}));
