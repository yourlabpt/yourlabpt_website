/**
 * Mermaid → Archify, by rule, no AI. The same file runs in the browser and on the server.
 *
 * Archify reads a Mermaid diagram by keeping its topology and meaning, not its styling
 * (Archify SKILL.md «Mermaid input»). That is mechanical, so it is done here: the parts,
 * the lines between them and their labels, the groups (subgraphs, C4 boundaries), the
 * title and each `%% code:` link (it becomes the part's `sources`). Positions are left to
 * Archify's own automatic layout wherever the type has one; where a type needs columns
 * (workflow, dataflow) they come from the longest path to each step.
 *
 * Read: flowchart/graph, C4*, sequenceDiagram, stateDiagram, erDiagram.
 * Write: architecture, workflow, dataflow, tree, lifecycle (from a flow); sequence,
 * lifecycle, erd from their own Mermaid kinds; architecture from C4.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.ArchifyMermaid = build();
}(typeof self !== 'undefined' ? self : this, () => {
  /* ------------------------------------------------------------ small pieces */

  function slug(text) {
    const base = String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
    return /^[a-z]/.test(base) ? base : `n-${base || 'parte'}`;
  }

  /** Mermaid ids are free-form; Archify's are `^[a-zA-Z][a-zA-Z0-9_-]*$`. One map per diagram. */
  function idMaker() {
    const seen = new Map();
    const used = new Set();
    return (raw) => {
      const key = String(raw);
      if (seen.has(key)) return seen.get(key);
      const base = slug(key);
      let id = base;
      for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`;
      seen.set(key, id);
      used.add(id);
      return id;
    };
  }

  function cleanLabel(text) {
    return String(text || '')
      .replace(/^["'`]+|["'`]+$/g, '')
      .replace(/#quot;/g, '"').replace(/#amp;/g, '&')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/\bfa:fa-[\w-]+\s*/g, '')
      .replace(/\*\*|__/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function header(source) {
    const lines = String(source || '').split('\n').map((line) => line.trim());
    return lines.find((line) => line && !line.startsWith('%%')) || '';
  }

  function commonMeta(source) {
    const text = String(source || '');
    const links = {};
    for (const match of text.matchAll(/^\s*%%\s*code:\s*([^=\n]+?)\s*=\s*(.+?)\s*$/gm)) links[match[1].trim()] = match[2].trim().replace(/^\/+|\/+$/g, '');
    return { title: cleanLabel(text.match(/^\s*%%\s*title:\s*(.+)$/m)?.[1] || ''), links };
  }

  // What a part is, from its shape and its words. Archify colours and icons follow it.
  function componentType(label, shape = '') {
    const text = ` ${String(label).toLowerCase()} `;
    if (shape === 'db' || /\b(db|bd|base de dados|database|sql|postgres|mysql|sqlite|mongo|redis|storage|armazenamento|bucket|s3|ficheiros|disco)\b/.test(text)) return 'database';
    if (/\b(fila|filas|queue|kafka|rabbit|pubsub|pub\/sub|event bus|eventos|mensagens|bull|webhook)\b/.test(text)) return 'messagebus';
    if (/\b(auth|autentica|login|segur|security|firewall|token|jwt|oauth|permiss|auditoria)/.test(text)) return 'security';
    if (/\b(cloudflare|caddy|nginx|proxy|cdn|aws|azure|gcp|cloud|nuvem|servidor|server|docker|contentor|container|kubernetes|vps|hosting|alojamento|t[uú]nel)/.test(text)) return 'cloud';
    if (/\b(utilizador|utilizadores|cliente|clientes|gerente|escrit[oó]rio|dono|donos|pessoa|user|users|visitante|equipa|actor|ator|telem[oó]vel|externo|stripe|github|google|whatsapp|email|deepinfra|parceiro|fornecedor)/.test(text)) return 'external';
    if (/\b(web|frontend|front-end|ui|ecr[aã]|app|next|react|vue|pwa|p[aá]gina|site|mobile|browser|html)/.test(text)) return 'frontend';
    return 'backend';
  }

  /* ------------------------------------------------------------ flowchart */

  // Longest first: `[(` before `[`, `((` before `(`.
  const SHAPES = [
    ['[[', ']]', 'sub'], ['[(', ')]', 'db'], ['([', '])', 'stadium'], ['(((', ')))', 'circle'], ['((', '))', 'circle'],
    ['{{', '}}', 'hex'], ['[/', '/]', 'para'], ['[\\', '\\]', 'para'], ['[/', '\\]', 'para'], ['[\\', '/]', 'para'],
    ['[', ']', 'box'], ['(', ')', 'round'], ['{', '}', 'decision'], ['>', ']', 'flag'],
  ];
  const ID = /^[\p{L}\p{N}_][\p{L}\p{N}_-]*/u;
  // An operator: `-->`, `---`, `-.->`, `==>`, `--x`, `--o`, `<-->`, `~~~`, then an optional |label|.
  const EDGE = /^\s*(<)?(-{2,}|={2,}|-\.+-|~{3,})(>|x(?=\s)|o(?=\s))?\s*(?:\|([^|]*)\|)?\s*/;

  /** Reads one node at the start of `text`: its id, label and shape, and what is left. */
  function readNode(text) {
    const trimmed = text.replace(/^\s+/, '');
    // A trailing `-` belongs to an arrow (`A-->B`), not to the id.
    const raw = trimmed.match(ID)?.[0]?.replace(/-+$/, '');
    if (!raw) return null;
    let rest = trimmed.slice(raw.length);
    let label = '';
    let shape = '';
    for (const [open, close, name] of SHAPES) {
      if (!rest.startsWith(open)) continue;
      let body = rest.slice(open.length);
      let end;
      if (body.trimStart().startsWith('"')) {
        const start = body.indexOf('"');
        const quoteEnd = body.indexOf('"', start + 1);
        end = quoteEnd < 0 ? -1 : body.indexOf(close, quoteEnd);
      } else {
        end = body.indexOf(close);
      }
      if (end < 0) continue;
      label = body.slice(0, end);
      rest = body.slice(end + close.length);
      shape = name;
      break;
    }
    rest = rest.replace(/^:::[\w-]+/, '');
    return { id: raw, label: cleanLabel(label), shape, rest };
  }

  /** `A -- texto --> B` and `A -. texto .-> B` become `A -->|texto| B`. */
  function inlineEdgeText(line) {
    return line
      .replace(/(\s|^)--\s+([^|>-][^|>]*?)\s+(-->|---)/g, (_, pre, label, op) => `${pre}${op}|${label}|`)
      .replace(/(\s|^)==\s+([^|>=][^|>]*?)\s+(==>|===)/g, (_, pre, label, op) => `${pre}${op}|${label}|`)
      .replace(/(\s|^)-\.\s+([^|>]+?)\s+\.->/g, (_, pre, label) => `${pre}-.->|${label}|`);
  }

  function readFlow(source) {
    const nodes = new Map(); // mermaid id → { id, label, shape, group }
    const groups = []; // { key, label, parent }
    const edges = [];
    const stack = [];
    const groupKeys = new Set();
    const touch = (node) => {
      const known = nodes.get(node.id);
      if (known) {
        if (node.label && (!known.label || known.label === known.id)) known.label = node.label;
        if (node.shape && !known.shape) known.shape = node.shape;
        return known;
      }
      const entry = { id: node.id, label: node.label || node.id, shape: node.shape, group: stack[stack.length - 1] ?? null };
      nodes.set(node.id, entry);
      return entry;
    };
    const lines = String(source || '').split('\n');
    let started = false;
    for (const rawLine of lines) {
      for (let line of rawLine.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/)) {
        line = line.trim();
        if (!line || line.startsWith('%%')) continue;
        if (!started) { started = /^(flowchart|graph)\b/.test(line); continue; }
        if (/^(classDef|class|style|linkStyle|click|direction|accTitle|accDescr)\b/.test(line)) continue;
        const sub = line.match(/^subgraph\s+(.+)$/);
        if (sub) {
          const head = sub[1].trim();
          const named = head.match(/^([\p{L}\p{N}_-]+)\s*\[\s*"?([^"\]]*)"?\s*\]$/u);
          const key = named ? named[1] : cleanLabel(head);
          const label = named ? cleanLabel(named[2]) : cleanLabel(head);
          groups.push({ key, label: label || key, parent: stack[stack.length - 1] ?? null });
          groupKeys.add(key);
          stack.push(groups.length - 1);
          continue;
        }
        if (line === 'end') { stack.pop(); continue; }
        // One statement: groups of nodes joined by arrows, `A & B --> C -->|x| D`.
        let rest = inlineEdgeText(line);
        let previous = null;
        let pending = null;
        while (rest.trim()) {
          const batch = [];
          for (;;) {
            const node = readNode(rest);
            if (!node) { rest = ''; break; }
            batch.push(touch(node));
            rest = node.rest;
            const and = rest.match(/^\s*&\s*/);
            if (!and) break;
            rest = rest.slice(and[0].length);
          }
          if (previous && pending) {
            for (const from of previous) for (const to of batch) edges.push({ from: from.id, to: to.id, ...pending });
          }
          const op = rest.match(EDGE);
          if (!op || !batch.length) break;
          previous = batch;
          pending = {
            label: cleanLabel(op[4] || ''),
            dashed: op[2].includes('.') || op[2].startsWith('~'),
            both: Boolean(op[1]) && op[3] === '>',
            hidden: op[2].startsWith('~'),
          };
          rest = rest.slice(op[0].length);
        }
      }
    }
    // An arrow to a subgraph by its id goes to its first part.
    const firstOf = (key) => {
      const index = groups.findIndex((group) => group.key === key);
      const inside = (groupIndex) => {
        for (const node of nodes.values()) if (node.group === groupIndex) return node.id;
        for (let child = 0; child < groups.length; child += 1) if (groups[child].parent === groupIndex) { const hit = inside(child); if (hit) return hit; }
        return null;
      };
      return index < 0 ? null : inside(index);
    };
    const resolved = [];
    for (const edge of edges) {
      if (edge.hidden) continue;
      const from = groupKeys.has(edge.from) && nodes.get(edge.from)?.label === edge.from ? firstOf(edge.from) : edge.from;
      const to = groupKeys.has(edge.to) && nodes.get(edge.to)?.label === edge.to ? firstOf(edge.to) : edge.to;
      if (from && to && from !== to) resolved.push({ ...edge, from, to });
    }
    for (const key of groupKeys) {
      const node = nodes.get(key);
      if (node && node.label === key && !resolved.some((edge) => edge.from === key || edge.to === key)) nodes.delete(key);
    }
    return { nodes: [...nodes.values()], groups, edges: resolved };
  }

  /* ------------------------------------------------------------ C4 */

  function args(text) {
    const out = [];
    let current = '';
    let quoted = false;
    for (const char of text) {
      if (char === '"') { quoted = !quoted; continue; }
      if (char === ',' && !quoted) { out.push(current.trim()); current = ''; continue; }
      current += char;
    }
    if (current.trim()) out.push(current.trim());
    return out;
  }

  function readC4(source) {
    const nodes = [];
    const groups = [];
    const edges = [];
    const stack = [];
    for (const rawLine of String(source || '').split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('%%')) continue;
      if (line === '}') { stack.pop(); continue; }
      const call = line.match(/^([A-Za-z_]+)\s*\((.*)\)\s*(\{)?\s*$/);
      if (!call) continue;
      const [, fn, inner, opens] = call;
      const parts = args(inner);
      if (/Boundary$/.test(fn) || fn === 'Boundary') {
        groups.push({ key: parts[0], label: cleanLabel(parts[1] || parts[0]), parent: stack[stack.length - 1] ?? null });
        if (opens) stack.push(groups.length - 1);
        continue;
      }
      if (/^(Bi)?Rel/.test(fn)) {
        const [from, to, label = '', tech = ''] = parts;
        edges.push({ from, to, label: cleanLabel([label, tech].filter(Boolean).join(' · ')), both: fn.startsWith('Bi') });
        continue;
      }
      if (/^(Person|System|Container|Component|Node|Deployment_Node)/.test(fn)) {
        const isContainerLike = /^(Container|Component)/.test(fn);
        const [id, label = id, third = '', fourth = ''] = parts;
        const tech = isContainerLike ? third : '';
        const description = isContainerLike ? fourth : third;
        let type = componentType(`${label} ${tech}`);
        if (/^Person/.test(fn) || /_Ext$/.test(fn)) type = 'external';
        else if (/Db/.test(fn)) type = 'database';
        else if (/Queue/.test(fn)) type = 'messagebus';
        else if (type === 'external') type = 'backend';
        nodes.push({ id, label: cleanLabel(label), type, sub: cleanLabel(tech), explanation: cleanLabel(description), group: stack[stack.length - 1] ?? null });
        if (opens) { groups.push({ key: id, label: cleanLabel(label), parent: stack[stack.length - 1] ?? null }); stack.push(groups.length - 1); }
      }
    }
    return { nodes, groups, edges };
  }

  /* ------------------------------------------------------------ graph helpers */

  /** Each part's column: the longest path to it, back edges ignored. */
  function depths(nodes, edges) {
    const out = new Map(nodes.map((node) => [node.id, 0]));
    const next = new Map(nodes.map((node) => [node.id, []]));
    for (const edge of edges) next.get(edge.from)?.push(edge.to);
    const state = new Map();
    const order = [];
    const visit = (id) => {
      state.set(id, 1);
      for (const to of next.get(id) || []) if (!state.has(to)) visit(to);
      state.set(id, 2);
      order.push(id);
    };
    const incoming = new Set(edges.map((edge) => edge.to));
    for (const node of nodes) if (!incoming.has(node.id) && !state.has(node.id)) visit(node.id);
    for (const node of nodes) if (!state.has(node.id)) visit(node.id);
    order.reverse();
    const rank = new Map(order.map((id, index) => [id, index]));
    for (const id of order) {
      for (const to of next.get(id) || []) {
        if (rank.get(to) > rank.get(id)) out.set(to, Math.max(out.get(to), out.get(id) + 1));
      }
    }
    return out;
  }

  /** The longest chain of forward edges from the first root: a lifecycle's main path. */
  function longestPath(nodes, edges, start) {
    const depth = depths(nodes, edges);
    const best = new Map([[start, [start]]]);
    const sorted = [...nodes].sort((a, b) => depth.get(a.id) - depth.get(b.id));
    for (const node of sorted) {
      const path = best.get(node.id);
      if (!path) continue;
      for (const edge of edges) {
        if (edge.from !== node.id || depth.get(edge.to) <= depth.get(node.id) || path.includes(edge.to)) continue;
        if (!best.has(edge.to) || best.get(edge.to).length < path.length + 1) best.set(edge.to, [...path, edge.to]);
      }
    }
    return [...best.values()].sort((a, b) => b.length - a.length)[0] || [start];
  }

  /** Each subgraph's parts, its own and its children's. */
  function members(model, index) {
    const out = model.nodes.filter((node) => node.group === index).map((node) => node.id);
    model.groups.forEach((group, child) => { if (group.parent === index) out.push(...members(model, child)); });
    return out;
  }

  function topGroup(model, groupIndex) {
    let at = groupIndex;
    while (at !== null && at !== undefined && model.groups[at]?.parent !== null && model.groups[at]?.parent !== undefined) at = model.groups[at].parent;
    return at;
  }

  function dedupeEdges(edges) {
    const seen = new Map();
    for (const edge of edges) {
      const key = `${edge.from}\u0000${edge.to}`;
      const known = seen.get(key);
      if (!known) seen.set(key, { ...edge });
      else if (edge.label && !known.label.includes(edge.label)) known.label = [known.label, edge.label].filter(Boolean).join(' · ');
    }
    return [...seen.values()];
  }

  /* ------------------------------------------------------------ writers */

  function meta(title, fallback) {
    return { title: title || fallback, output: 'diagrama.html', locale: 'pt-PT', quality_profile: 'standard' };
  }

  function sources(links, mermaidId) {
    const folder = links[mermaidId];
    return folder ? { sources: [{ path: folder, label: 'código' }] } : {};
  }

  function toArchitecture(model, info) {
    const id = idMaker();
    const notes = [];
    const components = model.nodes.map((node) => ({
      id: id(node.id),
      type: node.type || componentType(node.label, node.shape),
      label: node.label || node.id,
      ...(node.sub ? { sublabel: node.sub } : {}),
      ...(node.explanation ? { explanation: node.explanation.slice(0, 1200) } : {}),
      ...sources(info.links, node.id),
    }));
    const known = new Set(model.nodes.map((node) => node.id));
    const connections = dedupeEdges(model.edges.filter((edge) => known.has(edge.from) && known.has(edge.to))).map((edge) => ({
      from: id(edge.from), to: id(edge.to),
      ...(edge.label ? { label: edge.label } : {}),
      ...(edge.dashed ? { variant: 'dashed' } : {}),
    }));
    // A subgraph or C4 boundary is a region around its parts; one wrapping exactly what
    // another already wraps adds nothing.
    const boundaries = [];
    const wrapped = new Set();
    model.groups.forEach((group, index) => {
      const wraps = members(model, index).map((nodeId) => id(nodeId));
      const key = [...wraps].sort().join(',');
      if (!wraps.length || wrapped.has(key)) return;
      wrapped.add(key);
      boundaries.push({ kind: 'region', label: group.label || 'Grupo', wraps });
    });
    if (!components.length) throw new Error('O diagrama não tem partes que o conversor reconheça.');
    return { diagram: { schema_version: 1, diagram_type: 'architecture', meta: meta(info.title, 'Arquitectura'), layout: { mode: 'auto' }, components, ...(boundaries.length ? { boundaries } : {}), connections }, notes };
  }

  const STACK_GAP = 76;

  function toWorkflow(model, info) {
    const id = idMaker();
    const depth = depths(model.nodes, model.edges);
    const max = Math.max(0, ...depth.values());
    if (max > 5) throw new Error(`Um workflow do Archify tem até 6 colunas; este processo tem ${max + 1} passos seguidos. Converta como Arquitectura ou Estados.`);
    const laneOf = (node) => {
      const top = topGroup(model, node.group);
      return top === null || top === undefined ? 'geral' : id(`lane-${model.groups[top].key}`);
    };
    const lanes = [];
    const seenLanes = new Set();
    for (const node of model.nodes) {
      const lane = laneOf(node);
      if (seenLanes.has(lane)) continue;
      seenLanes.add(lane);
      const top = topGroup(model, node.group);
      lanes.push({ id: lane, label: top === null || top === undefined ? (info.title || 'Processo') : model.groups[top].label });
    }
    // Branches that land in the same lane and column are stacked; the lane grows to fit.
    const cells = new Map();
    for (const node of model.nodes) {
      const key = `${laneOf(node)}:${depth.get(node.id)}`;
      cells.set(key, [...(cells.get(key) || []), node.id]);
    }
    const offset = new Map();
    for (const ids of cells.values()) if (ids.length > 1) ids.forEach((nodeId, index) => offset.set(nodeId, Math.round((index - (ids.length - 1) / 2) * STACK_GAP)));
    const typeOf = (node) => (node.shape === 'decision' ? 'security' : (node.shape === 'stadium' || node.shape === 'circle') ? 'external' : componentType(node.label, node.shape));
    return {
      diagram: {
        schema_version: 2, diagram_type: 'workflow', meta: meta(info.title, 'Processo'), lanes,
        nodes: model.nodes.map((node) => ({ id: id(node.id), lane: laneOf(node), col: depth.get(node.id), type: typeOf(node), label: node.label, ...(offset.has(node.id) ? { yOffset: offset.get(node.id) } : {}), ...sources(info.links, node.id) })),
        edges: dedupeEdges(model.edges).map((edge) => ({ from: id(edge.from), to: id(edge.to), ...(edge.label ? { label: edge.label } : {}), ...(edge.dashed ? { variant: 'dashed' } : {}) })),
      },
      notes: [],
    };
  }

  function toDataflow(model, info) {
    const id = idMaker();
    const depth = depths(model.nodes, model.edges);
    const levels = Math.max(...depth.values()) + 1;
    if (levels < 2 || levels > 5) throw new Error(`O fluxo de dados do Archify tem de 2 a 5 etapas; este diagrama tem ${levels}. Converta como Arquitectura.`);
    const stages = Array.from({ length: levels }, (_, stage) => {
      const groupsHere = new Set(model.nodes.filter((node) => depth.get(node.id) === stage).map((node) => node.group));
      const only = groupsHere.size === 1 ? [...groupsHere][0] : null;
      return { label: only !== null && only !== undefined ? model.groups[only].label : `Etapa ${stage + 1}` };
    });
    const widest = Math.max(...[...depth.values()].reduce((count, stage) => count.set(stage, (count.get(stage) || 0) + 1), new Map()).values());
    if (widest > 5) throw new Error(`O fluxo de dados do Archify tem até 5 partes por etapa; uma etapa deste diagrama tem ${widest}. Converta como Arquitectura.`);
    const rows = new Map();
    return {
      diagram: {
        schema_version: 1, diagram_type: 'dataflow', meta: meta(info.title, 'Fluxo de dados'), stages,
        nodes: model.nodes.map((node) => {
          const stage = depth.get(node.id);
          const row = rows.get(stage) || 0;
          rows.set(stage, row + 1);
          return { id: id(node.id), type: componentType(node.label, node.shape), label: node.label, stage, row, ...sources(info.links, node.id) };
        }),
        flows: dedupeEdges(model.edges).map((edge) => ({ from: id(edge.from), to: id(edge.to), label: edge.label || '→', ...(edge.dashed ? { variant: 'dashed' } : {}) })),
      },
      notes: model.edges.some((edge) => !edge.label) ? ['Ligações sem texto ficaram com «→»: escreva o que passa em cada uma.'] : [],
    };
  }

  function toTree(model, info) {
    const id = idMaker();
    const parent = new Map();
    // Subgraphs are branches too: a part with no arrow into it hangs from its subgraph.
    const groupNode = (index) => id(`grupo-${model.groups[index].key}`);
    const nodes = [];
    model.groups.forEach((group, index) => nodes.push({ id: groupNode(index), label: group.label, ...(group.parent !== null && group.parent !== undefined ? { parent: groupNode(group.parent) } : {}) }));
    const queue = model.nodes.filter((node) => !model.edges.some((edge) => edge.to === node.id)).map((node) => node.id);
    const reached = new Set(queue);
    while (queue.length) {
      const at = queue.shift();
      for (const edge of model.edges) {
        if (edge.from !== at || reached.has(edge.to)) continue;
        reached.add(edge.to);
        parent.set(edge.to, at);
        queue.push(edge.to);
      }
    }
    for (const node of model.nodes) {
      const up = parent.has(node.id) ? id(parent.get(node.id)) : (node.group !== null && node.group !== undefined ? groupNode(node.group) : null);
      nodes.push({ id: id(node.id), label: node.label, ...(up ? { parent: up } : {}), ...sources(info.links, node.id) });
    }
    const roots = nodes.filter((node) => !node.parent);
    if (roots.length > 1) {
      const top = id('raiz');
      for (const node of roots) node.parent = top;
      nodes.unshift({ id: top, label: info.title || 'Sistema' });
    }
    return { diagram: { schema_version: 1, diagram_type: 'tree', meta: meta(info.title, 'Árvore'), nodes }, notes: model.edges.length > nodes.length - 1 ? ['Uma árvore tem um só pai por parte: as ligações a mais não aparecem.'] : [] };
  }

  function toLifecycle(model, info, { starts = [], ends = [] } = {}) {
    const id = idMaker();
    if (model.nodes.length < 2) throw new Error('Um diagrama de estados precisa de pelo menos dois estados.');
    const incoming = new Set(model.edges.map((edge) => edge.to));
    const outgoing = new Set(model.edges.map((edge) => edge.from));
    const start = starts[0] || model.nodes.find((node) => !incoming.has(node.id))?.id || model.nodes[0].id;
    const path = longestPath(model.nodes, model.edges, start);
    if (path.length < 2) throw new Error('Não há um caminho principal entre estados (falta uma seta a partir do primeiro).');
    const bad = /(erro|falh|cancel|recus|rejeit|expir|perdid|fail|error)/i;
    const typeOf = (node) => {
      if (node.id === start) return 'start';
      if (node.shape === 'decision' || node.choice) return 'decision';
      if (ends.includes(node.id) || !outgoing.has(node.id)) return bad.test(node.label) ? 'failure' : 'success';
      if (/(espera|aguard|pendente|waiting)/i.test(node.label)) return 'waiting';
      return 'active';
    };
    return {
      diagram: {
        schema_version: 3, diagram_type: 'lifecycle', meta: meta(info.title, 'Estados'), mainPath: path.map((nodeId) => id(nodeId)),
        states: model.nodes.map((node) => ({ id: id(node.id), type: typeOf(node), label: node.label, ...sources(info.links, node.id) })),
        transitions: dedupeEdges(model.edges).map((edge) => ({ from: id(edge.from), to: id(edge.to), ...(edge.label ? { label: edge.label } : {}) })),
      },
      notes: [],
    };
  }

  /* ------------------------------------------------------------ the other Mermaid kinds */

  function readSequence(source) {
    const participants = new Map();
    const messages = [];
    const add = (raw, label, actor = false) => {
      if (!participants.has(raw)) participants.set(raw, { id: raw, label: cleanLabel(label || raw), actor });
      return participants.get(raw);
    };
    for (const rawLine of String(source || '').split('\n')) {
      const line = rawLine.trim();
      const decl = line.match(/^(participant|actor)\s+(\S+?)(?:\s+as\s+(.+))?$/);
      if (decl) { add(decl[2], decl[3], decl[1] === 'actor'); continue; }
      const msg = line.match(/^([^-\s:]+?)\s*(-{1,2})(>>|>|x|\))\s*[+-]?\s*([^:\s]+?)\s*:\s*(.*)$/);
      if (!msg) continue;
      add(msg[1]);
      add(msg[4]);
      messages.push({ from: msg[1], to: msg[4], label: cleanLabel(msg[5]) || '…', back: msg[2] === '--' });
    }
    return { participants: [...participants.values()], messages };
  }

  function toSequence(source, info) {
    const id = idMaker();
    const read = readSequence(source);
    if (read.participants.length < 2 || !read.messages.length) throw new Error('O diagrama de sequência precisa de dois participantes e uma mensagem.');
    return {
      diagram: {
        schema_version: 1, diagram_type: 'sequence', meta: meta(info.title, 'Sequência'),
        participants: read.participants.map((part) => ({ id: id(part.id), type: part.actor ? 'external' : componentType(part.label), label: part.label, ...sources(info.links, part.id) })),
        messages: read.messages.map((message, index) => ({
          id: `m${index + 1}`, from: id(message.from), to: id(message.to), y: 160 + index * 44, label: message.label, ...(message.back ? { variant: 'return' } : {}),
        })),
      },
      notes: [],
    };
  }

  function readStates(source) {
    const nodes = new Map();
    const edges = [];
    const starts = [];
    const ends = [];
    const node = (raw) => {
      if (!nodes.has(raw)) nodes.set(raw, { id: raw, label: raw, shape: '', group: null });
      return nodes.get(raw);
    };
    let ended = 0;
    for (const rawLine of String(source || '').split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('%%') || /^(stateDiagram|direction|note|end note|classDef|class|\}|--)/.test(line)) continue;
      const alias = line.match(/^state\s+"([^"]+)"\s+as\s+(\S+)/);
      if (alias) { node(alias[2]).label = cleanLabel(alias[1]); continue; }
      const choice = line.match(/^state\s+(\S+)\s+<<(choice|fork|join)>>/);
      if (choice) { node(choice[1]).choice = true; continue; }
      if (/^state\s+\S+\s*\{$/.test(line)) continue;
      const arrow = line.match(/^(\S+)\s*-->\s*(\S+)(?:\s*:\s*(.+))?$/);
      if (arrow) {
        const [, from, to, label = ''] = arrow;
        if (from === '[*]') { starts.push(to); node(to); continue; }
        if (to === '[*]') { ends.push(from); node(from); ended += 1; continue; }
        node(from); node(to);
        edges.push({ from, to, label: cleanLabel(label) });
        continue;
      }
      const described = line.match(/^(\S+)\s*:\s*(.+)$/);
      if (described) node(described[1]).label = cleanLabel(described[2]);
    }
    void ended;
    return { model: { nodes: [...nodes.values()], groups: [], edges }, starts, ends };
  }

  const CARD = (token, side) => {
    const t = side === 'left' ? token.split('').reverse().join('') : token;
    return { many: /[{}]/.test(t), optional: t.includes('o') };
  };

  function toErd(source, info) {
    const id = idMaker();
    const entities = new Map();
    const relationships = [];
    let current = null;
    const entity = (raw) => {
      if (!entities.has(raw)) entities.set(raw, { raw, attributes: [] });
      return entities.get(raw);
    };
    for (const rawLine of String(source || '').split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('%%') || line === 'erDiagram') continue;
      const open = line.match(/^([\w-]+)(?:\["?([^"\]]*)"?\])?\s*\{$/);
      if (open) { current = entity(open[1]); if (open[2]) current.label = cleanLabel(open[2]); continue; }
      if (line === '}') { current = null; continue; }
      if (current) {
        const field = line.match(/^(\S+)\s+(\S+)(?:\s+((?:PK|FK|UK)(?:\s*,\s*(?:PK|FK|UK))*))?/);
        if (field) {
          const keys = (field[3] || '').split(',').map((key) => key.trim().toLowerCase()).filter(Boolean);
          current.attributes.push({ name: field[2], type: field[1], ...(keys.length ? { key: keys.length === 1 ? keys[0] : keys } : {}) });
        }
        continue;
      }
      const rel = line.match(/^([\w-]+)\s+([|}o]{2})(--|\.\.)([|{o]{2})\s+([\w-]+)\s*:\s*(.*)$/);
      if (rel) {
        entity(rel[1]); entity(rel[5]);
        const left = CARD(rel[2], 'left');
        const right = CARD(rel[4], 'right');
        relationships.push({
          from: rel[1], to: rel[5], label: cleanLabel(rel[6]),
          fromCardinality: left.many ? 'many' : 'one', toCardinality: right.many ? 'many' : 'one',
          ...(left.optional ? { fromOptional: true } : {}), ...(right.optional ? { toOptional: true } : {}),
          ...(rel[3] === '..' ? { identifying: false } : {}),
        });
        continue;
      }
      const bare = line.match(/^([\w-]+)$/);
      if (bare) entity(bare[1]);
    }
    if (!entities.size) throw new Error('O diagrama de entidades não tem tabelas.');
    const cols = Math.max(1, Math.ceil(Math.sqrt(entities.size)));
    const list = [...entities.values()];
    // Archify wants every FK to name what it points at: `<entity>.<field>`. From the field's
    // name (`cliente_id` → CLIENTE), else from the relationship into this table; else no FK.
    const pkOf = (item) => item.attributes.find((attr) => [].concat(attr.key || []).includes('pk'))?.name || 'id';
    const byName = (name) => list.find((item) => [item.raw, item.label].some((value) => value && slug(value).replace(/s$/, '') === slug(name).replace(/s$/, '')));
    for (const item of list) {
      for (const attr of item.attributes) {
        const keys = [].concat(attr.key || []);
        if (!keys.includes('fk')) continue;
        const target = byName(attr.name.replace(/_?id$/i, '')) || entities.get(relationships.find((rel) => rel.to === item.raw && rel.from !== item.raw)?.from);
        if (target) attr.references = `${id(target.raw)}.${pkOf(target)}`;
        else if (keys.length === 1) delete attr.key;
        else attr.key = keys.filter((key) => key !== 'fk');
      }
    }
    return {
      diagram: {
        schema_version: 1, diagram_type: 'erd', meta: meta(info.title, 'Base de dados'), layout: { mode: 'grid' },
        entities: list.map((item, index) => ({ id: id(item.raw), label: item.label || item.raw, row: Math.floor(index / cols), col: index % cols, ...(item.attributes.length ? { attributes: item.attributes } : {}), ...sources(info.links, item.raw) })),
        relationships: relationships.map(({ label, ...rel }) => ({ ...rel, from: id(rel.from), to: id(rel.to), ...(label ? { label } : {}) })),
      },
      notes: [],
    };
  }

  /* ------------------------------------------------------------ public */

  const FLOW_TARGETS = ['architecture', 'workflow', 'dataflow', 'lifecycle', 'tree'];

  /** What a Mermaid text is, as the converter reads it. */
  function kindOf(source) {
    const first = header(source);
    if (/^(flowchart|graph)\b/.test(first)) return 'flow';
    if (/^C4/.test(first)) return 'c4';
    if (/^sequenceDiagram/.test(first)) return 'sequence';
    if (/^stateDiagram/.test(first)) return 'state';
    if (/^erDiagram/.test(first)) return 'erd';
    return 'other';
  }

  /** The Archify types this Mermaid text converts to, best first. */
  function targets(source) {
    switch (kindOf(source)) {
      case 'flow': return FLOW_TARGETS;
      case 'c4': return ['architecture', 'tree'];
      case 'sequence': return ['sequence'];
      case 'state': return ['lifecycle'];
      case 'erd': return ['erd'];
      default: return [];
    }
  }

  /**
   * The Archify diagram for `source`, as `type`. Throws with a sentence a person can act on
   * when the type cannot hold it (too many columns, an unknown Mermaid kind).
   */
  function convert(source, type) {
    const info = commonMeta(source);
    const kind = kindOf(source);
    const want = type || targets(source)[0];
    if (kind === 'flow' || kind === 'c4') {
      const model = kind === 'flow' ? readFlow(source) : readC4(source);
      if (!model.nodes.length) throw new Error('O conversor não encontrou partes neste diagrama.');
      if (want === 'architecture') return { ...toArchitecture(model, info), type: want };
      if (want === 'workflow') return { ...toWorkflow(model, info), type: want };
      if (want === 'dataflow') return { ...toDataflow(model, info), type: want };
      if (want === 'tree') return { ...toTree(model, info), type: want };
      if (want === 'lifecycle') return { ...toLifecycle(model, info), type: want };
    }
    if (kind === 'sequence' && want === 'sequence') return { ...toSequence(source, info), type: want };
    if (kind === 'state' && want === 'lifecycle') {
      const read = readStates(source);
      return { ...toLifecycle(read.model, info, read), type: want };
    }
    if (kind === 'erd' && want === 'erd') return { ...toErd(source, info), type: want };
    throw new Error(kind === 'other'
      ? 'Este tipo de Mermaid ainda não tem conversão automática (só flowchart, C4, sequência, estados e entidades).'
      : `Um diagrama Mermaid deste tipo não passa a «${want}».`);
  }

  /** `convert`, and when the chosen type cannot hold a flow, as an architecture, saying why. */
  function convertBest(source, type) {
    const want = type || targets(source)[0];
    try { return convert(source, want); } catch (error) {
      if (want === 'architecture' || !['flow', 'c4'].includes(kindOf(source))) throw error;
      const made = convert(source, 'architecture');
      return { ...made, notes: [`Como «${want}» não dava (${error.message}), ficou como arquitectura.`, ...(made.notes || [])] };
    }
  }

  return { kindOf, targets, convert, convertBest, readFlow, readC4, componentType, slug };
}));
