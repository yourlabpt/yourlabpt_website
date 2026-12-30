/**
 * The code as blocks inside blocks: a system's part opens into its folders and files, a file
 * into its functions, a function into the ones inside it. Reads the index lib/code-outline.js
 * builds; pure, the same in the browser and in tests.
 *
 *   open(raw)            the index, ready to ask
 *   .inside(sources)     what a block is made of, one level down, and how the pieces connect
 *   .compare(diagram)    where a drawing and the code say different things
 *   .neighbours(sources) what it uses and what uses it
 *   .requirements(…)     the requirements that are about it
 *
 * A block is named by `sources`, as in the diagram file: { path } is a folder or a file;
 * { path, label: 'criar()' } is a function of that file (the label ends in «()»), and a
 * route is { path, label: 'POST /api/x' }.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('./archify-diagram'));
  else root.CodeBlocks = build(root.ArchifyDiagram);
}(typeof self !== 'undefined' ? self : this, (A) => {
  // A level is read in one look; the least connected pieces wait behind «+ N».
  const MAX_PIECES = 24;
  const clean = (path) => String(path || '').replace(/^\.?\/+|\/+$/g, '');
  const base = (path) => path.split('/').pop();
  const stem = (path) => base(path).replace(/\.[a-z]+$/i, '');
  const fold = (text) => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const ROUTE = /^(GET|POST|PUT|PATCH|DELETE) \//;

  /** The function a source names, or '' when it is the whole file or folder. */
  function memberOf(source) {
    const label = String(source?.label || '');
    if (ROUTE.test(label)) return label;
    return /^[A-Za-z_$][\w$.]*\(\)$/.test(label) ? label.slice(0, -2) : '';
  }
  const sourceFor = (file, symbol) => ({ path: file.path, label: (symbol.k === 'route' ? symbol.n : `${symbol.n}()`).slice(0, 48) });

  function open(raw) {
    const files = raw?.files || [];
    const at = new Map(files.map((file, index) => [file.path, index]));
    const others = new Set(raw?.paths || []);

    /* ------------------------------------------------------------ who refers to whom */

    // { f, s } → { f, s }: file and symbol indexes, s = -1 for the file itself.
    const refs = [];
    const byName = files.map((file) => { const map = new Map(); (file.symbols || []).forEach((symbol, s) => { if (!map.has(symbol.n)) map.set(symbol.n, s); }); return map; });
    /** The symbol a name means from inside another: its own, a neighbour's, or the file's. */
    const seen = (f, from, name) => {
      if (!byName[f].has(name)) return -1;
      const list = files[f].symbols;
      for (let home = from; ; home = list[home].p === undefined ? -1 : list[home].p) {
        const hit = list.findIndex((symbol) => symbol.n === name && (symbol.p === undefined ? -1 : symbol.p) === home);
        if (hit >= 0) return hit;
        if (home < 0) return -1;
      }
    };
    const globals = new Map();
    files.forEach((file, f) => (file.globals || []).forEach((name) => { if (!globals.has(name)) globals.set(name, f); }));
    files.forEach((file, f) => {
      const names = new Map();
      for (const entry of file.imports || []) for (const [local, imported] of Object.entries(entry.names || {})) names.set(local, { f: entry.to, name: imported });
      const reached = new Set();
      const point = (from, use) => {
        const [first, second] = use.split('.');
        const imported = names.get(first);
        if (imported) {
          const target = imported.name === '*' ? second : imported.name;
          const s = byName[imported.f].get(target);
          reached.add(imported.f);
          refs.push({ f, s: from, tf: imported.f, ts: s === undefined ? -1 : s, kind: 'call', name: target || first });
          return;
        }
        const own = seen(f, from, first);
        if (own !== -1 && own !== from) refs.push({ f, s: from, tf: f, ts: own, kind: 'call', name: first });
      };
      (file.symbols || []).forEach((symbol, s) => (symbol.u || []).forEach((use) => point(s, use)));
      (file.uses || []).forEach((use) => point(-1, use));
      for (const entry of file.imports || []) if (!reached.has(entry.to) && entry.to !== f) refs.push({ f, s: -1, tf: entry.to, ts: -1, kind: 'import', name: '' });
      for (const name of file.globalUses || []) { const target = globals.get(name); if (target !== undefined && target !== f) refs.push({ f, s: -1, tf: target, ts: -1, kind: 'import', name }); }
      for (const call of file.http || []) refs.push({ f, s: call.s, tf: call.f, ts: call.t, kind: 'http', name: files[call.f].symbols[call.t].n });
    });

    /* ------------------------------------------------------------ what a source covers */

    const under = (path) => { const folder = clean(path); const out = []; files.forEach((file, f) => { if (file.path === folder || file.path.startsWith(`${folder}/`)) out.push(f); }); return out; };

    function within(f, s) {
      const out = new Set([s]);
      files[f].symbols.forEach((symbol, index) => { if (symbol.p !== undefined && out.has(symbol.p)) out.add(index); });
      return out;
    }

    /** The symbol a source names in its file: its index, or -1 when the file has none so called. */
    function symbolOf(source) {
      const name = memberOf(source);
      const f = at.get(clean(source.path));
      if (!name || f === undefined) return -1;
      const exact = byName[f].get(name);
      if (exact !== undefined) return exact;
      // A long route is cut to fit the diagram file's label.
      return name.length >= 48 ? files[f].symbols.findIndex((symbol) => symbol.n.startsWith(name)) : -1;
    }

    /** ok · file (the path is not in the code) · function (the file is, the function is not). */
    function state(source) {
      const path = clean(source.path);
      if (!at.has(path) && !under(path).length) return others.has(path) || [...others].some((file) => file.startsWith(`${path}/`)) ? 'ok' : 'file';
      return memberOf(source) && symbolOf(source) < 0 ? 'function' : 'ok';
    }

    /** sources → Map(file → null for all of it, or the Set of its symbols). */
    function scope(sources) {
      const out = new Map();
      for (const source of sources || []) {
        if (source.only) { out.set(at.get(source.path), new Set(source.only.flatMap((s) => [...within(at.get(source.path), s)]))); continue; }
        if (!memberOf(source)) { for (const f of under(source.path)) out.set(f, null); continue; }
        const s = symbolOf(source);
        const f = at.get(clean(source.path));
        if (s < 0 || out.get(f) === null) continue;
        out.set(f, new Set([...(out.get(f) || []), ...within(f, s)]));
      }
      return out;
    }
    const has = (area, f, s) => area.has(f) && (area.get(f) === null || area.get(f).has(s));
    const overlaps = (a, b) => [...a].some(([f, own]) => b.has(f) && (own === null || b.get(f) === null || [...own].some((s) => b.get(f).has(s))));

    /** What goes from one block to another in the code: how many times, how, and by what names. */
    function between(a, b) {
      const out = { count: 0, http: 0, names: new Map() };
      for (const ref of refs) {
        if (!has(a, ref.f, ref.s) || !has(b, ref.tf, ref.ts) || (has(a, ref.tf, ref.ts) && has(b, ref.f, ref.s))) continue;
        out.count += 1;
        if (ref.kind === 'http') out.http += 1;
        if (ref.name) out.names.set(ref.name, (out.names.get(ref.name) || 0) + 1);
      }
      return { ...out, names: [...out.names].sort((x, y) => y[1] - x[1]).map(([name]) => name) };
    }
    /** «POST …/calendario/bloquear»: a route by its end, which is what tells it from the others. */
    const short = (name) => { const [method, address] = name.split(' '); const parts = (address || '').split('/').filter(Boolean); return ROUTE.test(name) && parts.length > 3 ? `${method} …/${parts.slice(-2).join('/')}` : name; };
    const routesIn = (names) => names.filter((name) => ROUTE.test(name));
    const wordsFor = (link) => (link.http ? `pede · ${routesIn(link.names).length === 1 ? short(routesIn(link.names)[0]) : `${routesIn(link.names).length} rotas`}` : link.names.length === 1 ? `chama · ${link.names[0]}` : link.names.length ? `chama · ${link.names.length} funções` : 'importa');

    /** Whether one function (or file) uses both: steps of a flow that a third one puts in order. */
    function together(a, b) {
      const seen = new Map();
      for (const ref of refs) {
        const side = (has(a, ref.tf, ref.ts) ? 1 : 0) | (has(b, ref.tf, ref.ts) ? 2 : 0);
        if (!side) continue;
        const key = `${ref.f}|${ref.s}`;
        seen.set(key, (seen.get(key) || 0) | side);
        if (seen.get(key) === 3) return true;
      }
      return false;
    }

    /* ------------------------------------------------------------ one level down */

    const kindOf = (paths, symbol) => (symbol?.k === 'route' ? 'external' : /(^|\/)(db|database|migrations?|sql|schema|models?)(\/|\.|$)/i.test(paths) ? 'database'
      : /\.(tsx|jsx|vue|svelte)$|(^|\/)(public|frontend|client|ui|components|pages|views|css)(\/|$)/i.test(paths) ? 'frontend' : /(^|\/)(auth|security|seguranca)/i.test(paths) ? 'security' : 'backend');
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

    function piece(sources, label, symbol) {
      // What it does, in words: from its comment, the AI or a person (lib/code-notes.js).
      const said = (symbol || files[at.get(clean(sources[0].path))])?.d || '';
      const area = scope(sources);
      const count = [...area].reduce((sum, [f, own]) => sum + (own ? own.size - (symbol ? 1 : 0) : files[f].symbols.length), 0);
      const lines = symbol ? symbol.e - symbol.l + 1 : [...area.keys()].reduce((sum, f) => sum + files[f].lines, 0);
      const inFiles = area.size > 1 ? `${plural(area.size, 'ficheiro', 'ficheiros')} · ` : '';
      const made = {
        what: symbol ? { route: 'Rota', class: 'Classe', object: 'Objecto', method: 'Método' }[symbol.k] || 'Função' : at.has(clean(sources[0].path)) ? 'Ficheiro' : 'Pasta',
        label, sources, area, lines, functions: count, kind: kindOf(sources[0].path, symbol), exported: Boolean(symbol?.x) || !symbol,
        said, size: symbol ? `${plural(lines, 'linha', 'linhas')}${count ? ` · ${count} dentro` : ''}` : `${inFiles}${count ? plural(count, 'função', 'funções') : plural(lines, 'linha', 'linhas')}`,
      };
      return { ...made, sub: said || made.size };
    }

    function piecesOf(sources) {
      const real = (sources || []).filter((source) => source.only || state(source) === 'ok' && scope([source]).size);
      if (!real.length) return { level: 'none', list: [] };
      if (real.length > 1) return { level: 'parts', list: real.map((source) => { const s = memberOf(source) ? symbolOf(source) : -1; const f = at.get(clean(source.path)); return piece([source], s >= 0 ? files[f].symbols[s].n : base(clean(source.path)), s >= 0 ? files[f].symbols[s] : null); }) };
      const [source] = real;
      const path = clean(source.path);
      const f = at.get(path);
      if (f !== undefined) {
        const inner = source.only ? -2 : memberOf(source) ? symbolOf(source) : -1;
        const own = files[f].symbols.map((symbol, s) => ({ symbol, s })).filter(({ symbol, s }) => (source.only ? source.only.includes(s) : (symbol.p === undefined ? -1 : symbol.p) === inner));
        return { level: 'functions', path, list: own.map(({ symbol, s }) => ({ ...piece([sourceFor(files[f], symbol)], short(symbol.n), symbol), s })) };
      }
      // A folder: what is directly in it. A chain of single folders is walked to where it opens.
      const groups = new Map();
      for (const index of under(path)) { const name = files[index].path.slice(path.length + 1).split('/')[0]; groups.set(`${path}/${name}`, (groups.get(`${path}/${name}`) || 0) + 1); }
      if (groups.size === 1 && !at.has([...groups.keys()][0])) return piecesOf([{ path: [...groups.keys()][0] }]);
      return { level: 'files', path, list: [...groups.keys()].sort().map((name) => piece([{ path: name }], base(name))) };
    }

    /** One level down: { level, parts: [{ id, label, sub, kind, sources, opens }], links, hidden }. */
    function inside(sources) {
      const { level, list, path } = piecesOf(sources);
      const weight = (entry) => refs.reduce((sum, ref) => sum + (has(entry.area, ref.tf, ref.ts) || has(entry.area, ref.f, ref.s) ? 1 : 0), 0);
      let shown = list; let rest = [];
      if (list.length > MAX_PIECES) {
        const ranked = list.map((entry) => [entry, weight(entry) + (entry.exported && level === 'functions' ? 1000 : 0)]).sort((a, b) => b[1] - a[1]).map(([entry]) => entry);
        const keep = new Set(ranked.slice(0, MAX_PIECES - 1));
        shown = list.filter((entry) => keep.has(entry)); rest = list.filter((entry) => !keep.has(entry));
      }
      // Two files of the same name are told apart by their folder.
      if (level !== 'functions') for (const entry of shown) if (shown.some((other) => other !== entry && other.label === entry.label)) entry.full = clean(entry.sources[0].path).split('/').slice(-2).join('/');
      for (const entry of shown) if (entry.full) entry.label = entry.full;
      if (rest.length) {
        const more = level === 'functions' ? [{ path, only: rest.map((entry) => entry.s) }] : rest.flatMap((entry) => entry.sources);
        shown = [...shown, { label: `+ ${rest.length} ${level === 'functions' ? 'funções' : 'ficheiros'}`, sub: 'as menos ligadas', kind: 'cloud', what: 'O resto', sources: more, area: scope(more), functions: rest.length, more: true }];
      }
      const taken = new Set();
      const parts = shown.map((entry) => {
        const slug = fold(entry.label).replace(/\.[a-z]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'parte';
        let id = /^[a-z]/.test(slug) ? slug : `p-${slug}`;
        for (let n = 2; taken.has(id); n += 1) id = `${slug}-${n}`;
        taken.add(id);
        return { id, label: entry.label, sub: entry.sub, said: entry.said || '', size: entry.size || entry.sub, kind: entry.kind, what: entry.what, sources: entry.sources, area: entry.area, more: Boolean(entry.more), opens: Boolean(entry.more || entry.functions) };
      });
      const links = [];
      for (const a of parts) for (const b of parts) if (a !== b) { const link = between(a.area, b.area); if (link.count) links.push({ from: a.id, to: b.id, label: link.names.length === 1 && link.names[0] === b.label ? '' : wordsFor(link), count: link.count }); }
      return { level, parts, links, hidden: rest.length };
    }

    /**
     * One file whole, as a document: every class with its functions inside, and the functions on their own.
     * null when it does not fit in one drawing: then it is opened level by level (inside).
     */
    function document(path, max = 40) {
      const f = at.get(clean(path));
      if (f === undefined) return null;
      const all = files[f].symbols;
      const kids = (s) => all.map((_, n) => n).filter((n) => all[n].p === s);
      const top = all.map((_, n) => n).filter((n) => all[n].p === undefined);
      const boxes = top.filter((s) => ['class', 'object'].includes(all[s].k) && kids(s).length);
      const shown = top.flatMap((s) => (boxes.includes(s) ? kids(s) : [s]));
      if (!boxes.length || shown.length > max) return null;
      const taken = new Set();
      const idOf = (name) => {
        const slug = fold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'parte';
        const first = /^[a-z]/.test(slug) ? slug : `p-${slug}`;
        let id = first;
        for (let n = 2; taken.has(id); n += 1) id = `${first}-${n}`;
        taken.add(id);
        return id;
      };
      const home = new Map(); // symbol → the part that shows it
      const parts = shown.map((s) => {
        const made = piece([sourceFor(files[f], all[s])], short(all[s].n), all[s]);
        const id = idOf(`${boxes.includes(all[s].p) ? `${all[all[s].p].n} ` : ''}${made.label}`);
        for (const n of within(f, s)) home.set(n, id);
        return { ...made, id, more: false, opens: Boolean(made.functions) };
      });
      const count = new Map();
      for (const ref of refs) {
        const [from, to] = ref.f === f && ref.tf === f ? [home.get(ref.s), home.get(ref.ts)] : [];
        if (from && to && from !== to) count.set(`${from}|${to}`, (count.get(`${from}|${to}`) || 0) + 1);
      }
      return {
        level: 'functions', parts, hidden: 0, links: [...count].map(([key, n]) => { const [from, to] = key.split('|'); return { from, to, label: '', count: n }; }),
        groups: boxes.map((s) => ({ label: all[s].n, said: all[s].d || '', ids: shown.map((n, i) => (all[n].p === s ? parts[i].id : '')).filter(Boolean) })),
      };
    }

    /** A level as a diagram the board draws, and a person may keep and change. */
    function toDiagram(made, { title = '', parentHref = '', part = '', of = [], keep = false, whole = false } = {}) {
      const parts = keep ? made.parts.filter((entry) => !entry.more) : made.parts;
      const ids = new Set(parts.map((entry) => entry.id));
      return {
        schema_version: 1, diagram_type: 'architecture',
        meta: { title, output: 'diagrama.html', locale: 'pt-PT', quality_profile: 'standard', ...(parentHref ? { parentHref } : {}), ...(part || whole ? { canvas: { ...(part ? { part } : {}), ...(whole ? { whole: true } : {}), ...(part && of.length ? { of: of.map(({ path, label }) => ({ path, ...(label ? { label } : {}) })) } : {}) } } : {}) },
        layout: { mode: 'auto' },
        components: parts.map((entry) => ({ id: entry.id, type: entry.kind, label: entry.label, sublabel: entry.sub, ...(keep ? {} : { caption: entry.what }), ...(keep || !entry.more ? { sources: entry.sources.slice(0, 3) } : {}) })),
        ...(made.groups?.length ? { boundaries: made.groups.map((group) => ({ kind: 'region', label: (group.said ? `${group.label}: ${group.said}` : group.label).slice(0, 90), wraps: group.ids })) } : {}),
        connections: made.links.filter((link) => ids.has(link.from) && ids.has(link.to)).map((link) => ({ from: link.from, to: link.to, ...(link.label || keep ? { label: link.label || 'chama' } : {}), ...(link.count > 4 ? { variant: 'emphasis' } : {}) })),
      };
    }

    /* ------------------------------------------------------------ the drawing against the code */

    /** Files (or functions) of `whole` that no part of the drawing covers, as the largest pieces. */
    function uncovered(whole, areas) {
      const out = [];
      const covered = (f, s) => areas.some((area) => has(area, f, s));
      const walk = (sources, depth) => {
        for (const entry of piecesOf(sources).list) {
          const own = [...entry.area].filter(([f]) => !files[f].test);
          if (!own.length) continue;
          const pairs = own.flatMap(([f, only]) => (only ? [...only].map((s) => [f, s]) : [[f, -1]]));
          const hit = pairs.filter(([f, s]) => covered(f, s) || (s < 0 && areas.some((area) => area.has(f)))).length;
          if (!hit) out.push(entry);
          else if (hit < pairs.length && depth < 6 && entry.sources[0].path !== whole[0]?.path) walk(entry.sources, depth + 1);
        }
      };
      walk(whole, 0);
      return out;
    }

    /**
     * { nodes: Map(id → { level, notes }), edges: Map(index → …), missingLines, missingBlocks,
     *   errors, warnings }. error: the drawing names code that does not exist. warn: it says
     * something the code does not show. The rest is in the code and not drawn.
     */
    function compare(diagram, { whole = [], stale = [] } = {}) {
      const type = A.TYPE[diagram?.diagram_type];
      const out = { nodes: new Map(), edges: new Map(), missingLines: [], missingBlocks: [], errors: 0, warnings: 0, checked: 0 };
      if (!type) return out;
      const note = (map, key, level, text) => {
        const entry = map.get(key) || { level: 'ok', notes: [] };
        entry.notes.push({ level, text });
        if (level === 'error' || (level === 'warn' && entry.level !== 'error')) entry.level = level;
        map.set(key, entry);
        if (level === 'error') out.errors += 1; else if (level === 'warn') out.warnings += 1;
      };
      const parts = (diagram[type.parts] || []).filter((part) => part?.id);

      if (diagram.diagram_type === 'erd') {
        const tables = new Map((raw.tables || []).map((table) => [table.name.toLowerCase(), table]));
        if (!tables.size) return out;
        for (const part of parts) {
          const table = tables.get(String(part.id).toLowerCase()) || tables.get(String(part.label || '').toLowerCase());
          out.checked += 1;
          if (!table) { note(out.nodes, part.id, 'error', 'Nenhum CREATE TABLE no código cria esta tabela.'); continue; }
          const drawn = new Set((part.attributes || []).map((field) => String(field.name).toLowerCase()));
          const real = new Set(table.columns.map((name) => name.toLowerCase()));
          const gone = [...drawn].filter((name) => !real.has(name));
          const more = table.columns.filter((name) => !drawn.has(name.toLowerCase()));
          out.nodes.set(part.id, { level: 'ok', notes: [], table });
          if (gone.length) note(out.nodes, part.id, 'error', `${gone.length === 1 ? 'O campo' : 'Os campos'} ${gone.join(', ')} não ${gone.length === 1 ? 'existe' : 'existem'} na tabela do código.`);
          if (more.length) note(out.nodes, part.id, 'info', `No código e não no desenho: ${more.slice(0, 12).join(', ')}${more.length > 12 ? ` e mais ${more.length - 12}` : ''}.`);
        }
        return out;
      }

      const areas = new Map();
      for (const part of parts) {
        if (!part.sources?.length) continue;
        out.checked += 1;
        out.nodes.set(part.id, { level: 'ok', notes: [] });
        for (const source of part.sources) {
          const found = state(source);
          if (found === 'file') note(out.nodes, part.id, 'error', `${clean(source.path)} não existe no código.`);
          if (found === 'function') note(out.nodes, part.id, 'error', `${memberOf(source)} não existe em ${clean(source.path)}.`);
        }
        const later = stale.filter((entry) => entry.id === part.id).map((entry) => base(entry.folder));
        if (later.length) note(out.nodes, part.id, 'info', `O código mudou depois deste desenho: ${later.join(', ')}.`);
        const area = scope(part.sources);
        if (area.size) areas.set(part.id, area);
      }
      if (!['architecture', 'workflow', 'sequence', 'dataflow'].includes(diagram.diagram_type)) return out;

      const lists = { architecture: 'connections', workflow: 'edges', sequence: 'messages', dataflow: 'flows' };
      const drawn = new Set();
      (diagram[lists[diagram.diagram_type]] || []).forEach((line, index) => {
        drawn.add(`${line.from}|${line.to}`); drawn.add(`${line.to}|${line.from}`);
        const a = areas.get(line.from); const b = areas.get(line.to);
        if (!a || !b || line.from === line.to || line.variant === 'return' || overlaps(a, b)) return;
        out.edges.set(index, { level: 'ok', notes: [] });
        const there = between(a, b);
        if (there.count) { out.edges.get(index).link = there; return; }
        const back = between(b, a);
        const flow = diagram.diagram_type !== 'architecture';
        if (flow && (back.count || together(a, b))) return;
        if (back.count) note(out.edges, index, 'warn', `No código é ao contrário (${wordsFor(back)}).`);
        else note(out.edges, index, 'warn', 'O código não mostra esta ligação.');
      });
      if (diagram.diagram_type !== 'architecture') return out;
      const coded = [...areas];
      coded.forEach(([from, a]) => coded.forEach(([to, b]) => {
        if (from === to || drawn.has(`${from}|${to}`) || overlaps(a, b)) return;
        const link = between(a, b);
        if (link.count) out.missingLines.push({ from, to, count: link.count, label: wordsFor(link) });
      }));
      out.missingLines.sort((a, b) => b.count - a.count);
      if (whole.length) out.missingBlocks = uncovered(whole, [...areas.values()]).map((entry) => ({ label: entry.label, sub: entry.sub, kind: entry.kind, sources: entry.sources }));
      return out;
    }

    /* ------------------------------------------------------------ around a block */

    function neighbours(sources) {
      const area = scope(sources);
      const uses = new Map(); const usedBy = new Map();
      const add = (map, f, s) => { const key = `${f}|${s}`; const entry = map.get(key) || { source: s >= 0 ? sourceFor(files[f], files[f].symbols[s]) : { path: files[f].path }, name: s >= 0 ? files[f].symbols[s].n : base(files[f].path), path: files[f].path, line: s >= 0 ? files[f].symbols[s].l : 1, count: 0 }; entry.count += 1; map.set(key, entry); };
      for (const ref of refs) {
        const from = has(area, ref.f, ref.s); const to = has(area, ref.tf, ref.ts);
        if (from && !to) add(uses, ref.tf, ref.ts); else if (to && !from && !files[ref.f].test && !(ref.s < 0 && ref.f === ref.tf)) add(usedBy, ref.f, ref.s);
      }
      const sorted = (map) => [...map.values()].sort((a, b) => b.count - a.count);
      return { uses: sorted(uses), usedBy: sorted(usedBy) };
    }

    /** The files of a block, and the lines when it is a function: what to open. */
    function places(sources) {
      const out = [];
      for (const source of sources || []) {
        const f = at.get(clean(source.path));
        if (f === undefined) { out.push({ path: clean(source.path), folder: under(source.path).length, missing: state(source) !== 'ok' }); continue; }
        const s = memberOf(source) ? symbolOf(source) : -1;
        const symbol = files[f].symbols[s];
        out.push({ path: files[f].path, lines: files[f].lines, functions: files[f].symbols.length, missing: Boolean(memberOf(source)) && !symbol, ...(symbol ? { name: symbol.n, line: symbol.l, end: symbol.e } : {}) });
      }
      return out;
    }
    const symbolsOf = (path) => (files[at.get(clean(path))]?.symbols || []).map((symbol) => ({ name: symbol.n, kind: symbol.k, line: symbol.l, end: symbol.e, depth: symbol.p === undefined ? 0 : 1 }));

    /* ------------------------------------------------------------ requirements */

    // A requirement is about a function when it names it (`calendario.criar`), its route
    // (`POST …/calendario/bloquear`), or when the code cites its id (FR-04.01).
    const spans = (text) => [...String(text || '').matchAll(/`([^`]+)`/g)].map((m) => m[1].trim());
    function targetsOf(requirement) {
      const found = []; const broken = [];
      const words = spans([requirement.shall, requirement.rationale, ...(requirement.scenarios || []).flatMap((entry) => [entry.when, entry.then])].join('\n'));
      for (const word of new Set(words)) {
        const route = word.match(/^(GET|POST|PUT|PATCH|DELETE)\s+(\S+)/);
        if (route) {
          const want = route[2].replace(/^(…|\.\.\.)/, '').split('/').filter(Boolean);
          files.forEach((file, f) => file.symbols.forEach((symbol, s) => {
            if (symbol.k !== 'route' || !symbol.n.startsWith(`${route[1]} `)) return;
            const parts = symbol.n.split(' ')[1].split('/').filter(Boolean);
            const tail = parts.slice(parts.length - want.length);
            if (want.length && tail.length === want.length && tail.every((part, n) => part === want[n] || (part.startsWith(':') && /^[:{*]/.test(want[n])))) found.push({ f, s });
          }));
          continue;
        }
        const call = word.match(/^([\w$-]+)\.([A-Za-z_$][\w$]*)(?:\(.*\))?$/);
        if (call) {
          const homes = files.map((file, f) => ({ file, f })).filter(({ file }) => stem(file.path) === call[1] && file.symbols.length && !file.test);
          const hit = homes.find(({ f }) => byName[f].has(call[2]));
          if (hit) found.push({ f: hit.f, s: byName[hit.f].get(call[2]) });
          else if (homes.length && !/^(js|ts|json|md|css|html|py)$/.test(call[2]) && !homes.some(({ file }) => (file.exports || []).includes(call[2]))) broken.push(word);
          continue;
        }
        const alone = word.match(/^([A-Za-z_$][\w$]*)\(.*\)$/);
        if (alone) files.forEach((file, f) => { const s = byName[f].get(alone[1]); if (s !== undefined && !file.test) found.push({ f, s }); });
        if (at.has(clean(word))) found.push({ f: at.get(clean(word)), s: -1 });
      }
      if (requirement.id) files.forEach((file, f) => { const hit = (file.cites || []).find(([id]) => id === requirement.id); if (hit) { let s = -1; file.symbols.forEach((symbol, n) => { if (symbol.l <= hit[1] && hit[1] <= symbol.e) s = n; }); found.push({ f, s }); } });
      return { found, broken, words: new Set(words) };
    }
    const targets = new WeakMap();
    const aim = (requirement) => { if (!targets.has(requirement)) targets.set(requirement, targetsOf(requirement)); return targets.get(requirement); };

    /**
     * The requirements about a block: { direct: […], around: […] }. Direct: the spec of the
     * same name, one linked by hand, or one that names code in the block. Around: what comes
     * from the block above (`above`), when nothing is said about this one.
     */
    function requirements(specs, { id = '', sources = [], linked = [], table = '' } = {}) {
      const area = scope(sources);
      const out = [];
      for (const spec of specs || []) for (const requirement of spec.requirements || []) {
        const { found, broken, words } = aim(requirement);
        const named = found.filter((target) => has(area, target.f, target.s));
        const how = linked.includes(requirement.id) ? 'ligado à mão' : named.length ? 'cita este código' : table && words.has(table) ? 'cita esta tabela' : id && (requirement.module === id || spec.capability === id) ? 'do mesmo módulo' : '';
        if (how) out.push({ id: requirement.id, title: requirement.title, shall: requirement.shall, file: `openspec/specs/${spec.capability}/spec.md`, spec: spec.title || spec.capability, how, broken });
      }
      return out;
    }

    /** Whether there is anything inside a block to show. */
    function opens(sources) {
      const area = scope(sources);
      if (area.size !== 1) return area.size > 1;
      const [[f, own]] = area;
      return own ? own.size > 1 : files[f].symbols.length > 0;
    }

    return { raw, files, state, scope, opens, inside, document, toDiagram, compare, neighbours, places, symbolsOf, requirements, between: (a, b) => between(scope(a), scope(b)), has: (sources) => scope(sources).size > 0 };
  }

  return { open, memberOf, ROUTE };
}));
