/**
 * An Archify diagram (yourlab/diagrams/<name>.json) read and edited as data, the same in
 * the browser and on the server. Archify draws it (lib/archify.js); this file knows its
 * parts: which type it is, its title, each part's id and label, and the code each part
 * points at — Archify's own `sources` field, the link `%% code:` is in a Mermaid diagram.
 *
 * The ten types and the question each answers are Archify's type router (vendor/archify,
 * SKILL.md «Type router»), named in Portuguese.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.ArchifyDiagram = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const PATH = /^yourlab\/diagrams\/[a-z0-9-]+\.json$/;

  // Archify's type router, in the reader's words. `parts` names the collection whose
  // items are the drawn boxes; `links` the one whose items are the lines between them.
  const TYPES = [
    { id: 'architecture', label: 'Arquitectura', question: 'De que peças o sistema é feito, onde corre cada uma e como falam entre si (C4: contexto, contentores, componentes, implantação).', parts: 'components', links: 'connections' },
    { id: 'workflow', label: 'Workflow', question: 'Um processo passo a passo: quem faz o quê, as decisões e as aprovações.', parts: 'nodes', links: 'edges' },
    { id: 'sequence', label: 'Sequência', question: 'Uma conversa entre peças ao longo do tempo: o pedido, as respostas e os retornos.', parts: 'participants', links: 'messages' },
    { id: 'dataflow', label: 'Fluxo de dados', question: 'Por onde passam os dados (ou o dinheiro, ou os documentos), de onde vêm e quem os usa.', parts: 'nodes', links: 'flows' },
    { id: 'lifecycle', label: 'Estados', question: 'Os estados por que algo passa (uma encomenda, um pedido) e o que o faz mudar.', parts: 'states', links: 'transitions' },
    { id: 'erd', label: 'Base de dados', question: 'As tabelas, os campos, as chaves e como se relacionam.', parts: 'entities', links: 'relationships' },
    { id: 'class', label: 'Classes', question: 'Os tipos do código, os seus membros e as relações entre eles.', parts: 'types', links: 'relationships' },
    { id: 'tree', label: 'Árvore', question: 'O que contém o quê: módulos, funcionalidades ou equipas, cada um com um só pai.', parts: 'nodes', links: '' },
    { id: 'timeline', label: 'Cronologia', question: 'Quando cada coisa aconteceu: um incidente, um histórico de versões.', parts: 'events', links: '' },
    { id: 'waterfall', label: 'Tempos', question: 'Para onde foi o tempo de um pedido: cada passo, a sua duração e o que corre em paralelo.', parts: 'spans', links: '' },
  ];
  const TYPE = Object.fromEntries(TYPES.map((type) => [type.id, type]));
  // Each type's schema pins its own version: lifecycle 3 lays itself out; workflow 2 grows boxes to fit.
  const SCHEMA_VERSION = { lifecycle: 3, workflow: 2 };

  function isPath(filePath) { return PATH.test(String(filePath || '')); }

  function parse(text) {
    try {
      const diagram = JSON.parse(String(text || ''));
      if (!diagram || typeof diagram !== 'object' || Array.isArray(diagram)) return { ok: false, error: 'O ficheiro deve ser um objecto JSON.' };
      return { ok: Boolean(TYPE[diagram.diagram_type]), diagram, type: TYPE[diagram.diagram_type] || null, error: TYPE[diagram.diagram_type] ? '' : 'diagram_type desconhecido.' };
    } catch (error) {
      return { ok: false, error: `JSON inválido: ${error.message}` };
    }
  }

  function stringify(diagram) { return `${JSON.stringify(diagram, null, 2)}\n`; }

  /** The drawn parts, in file order: id, what it shows, and the code it points at. */
  function parts(diagram) {
    const type = TYPE[diagram?.diagram_type];
    const lists = type ? [type.parts] : Object.keys(diagram || {}).filter((key) => Array.isArray(diagram[key]));
    const out = [];
    for (const collection of lists) {
      for (const item of Array.isArray(diagram?.[collection]) ? diagram[collection] : []) {
        if (!item || typeof item.id !== 'string') continue;
        out.push({
          id: item.id,
          label: String(item.label || item.title || item.name || item.id),
          sub: String(item.sublabel || item.detail || ''),
          path: Array.isArray(item.sources) && item.sources[0]?.path ? String(item.sources[0].path).replace(/\/+$/, '') : '',
          collection,
        });
      }
    }
    return out;
  }

  function findPart(diagram, id) {
    for (const value of Object.values(diagram || {})) {
      if (!Array.isArray(value)) continue;
      const hit = value.find((item) => item && item.id === id);
      if (hit) return hit;
    }
    return null;
  }

  /** Lines between parts that touch `id`: Archify draws them from `from`/`to`. */
  function linesOf(diagram, id) {
    const out = [];
    for (const value of Object.values(diagram || {})) {
      if (!Array.isArray(value)) continue;
      for (const item of value) if (item && (item.from === id || item.to === id || item.parent === id)) out.push(item);
    }
    return out;
  }

  /** What the AI gets when a person taps a part: the part and the lines that touch it. */
  function partText(text, id) {
    const read = parse(text);
    if (!read.diagram) return '';
    const part = findPart(read.diagram, id);
    if (!part) {
      const line = Object.values(read.diagram).filter(Array.isArray).flat().find((item) => item && (item.id === id || `${item.from}->${item.to}` === id));
      return line ? JSON.stringify(line) : '';
    }
    return [JSON.stringify(part), ...linesOf(read.diagram, id).map((line) => JSON.stringify(line))].join('\n');
  }

  /** Same shape as ArtefactEdit.parseFlowchart, so the studio's code tab reads either. */
  function asFlow(text) {
    const read = parse(text);
    const list = read.diagram ? parts(read.diagram) : [];
    return {
      title: String(read.diagram?.meta?.title || ''),
      editable: false,
      direction: '',
      nodes: list.map((part) => ({ id: part.id, label: part.label })),
      edges: [],
      links: Object.fromEntries(list.filter((part) => part.path).map((part) => [part.id, part.path])),
    };
  }

  /** Points one part at a folder of the code (Archify's `sources`), or unlinks it. */
  function setLink(text, id, folder) {
    const read = parse(text);
    if (!read.diagram) return text;
    const part = findPart(read.diagram, id);
    if (!part) return text;
    const clean = String(folder || '').trim().replace(/^\/+|\/+$/g, '');
    if (clean) part.sources = [{ path: clean, label: 'código' }];
    else delete part.sources;
    return stringify(read.diagram);
  }

  // Types where a part needs nothing but a name: a box of an architecture, a node of a tree.
  const ADDABLE = {
    architecture: (label, id, folder) => ({ id, type: 'backend', label, sublabel: folder, sources: [{ path: folder, label: 'código' }] }),
    tree: (label, id, folder) => ({ id, label, sources: [{ path: folder, label: 'código' }] }),
  };

  function canAddPart(text) { return Boolean(ADDABLE[parse(text).diagram?.diagram_type]); }

  /** Adds a part for a folder of the code (architecture, tree), linked to it. */
  function addPart(text, label, folder) {
    const read = parse(text);
    const make = ADDABLE[read.diagram?.diagram_type];
    if (!make) return text;
    const collection = TYPE[read.diagram.diagram_type].parts;
    const base = String(label).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'parte';
    const taken = new Set(parts(read.diagram).map((part) => part.id));
    let id = base;
    for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
    read.diagram[collection] = [...(read.diagram[collection] || []), make(String(label), id, String(folder).replace(/^\/+|\/+$/g, ''))];
    return stringify(read.diagram);
  }

  /** The ids of the parts the AI added or changed: they are marked on its drawing. */
  function changedIds(before, after) {
    const old = new Map(parts(parse(before).diagram || {}).map((part) => [part.id, JSON.stringify(findPart(parse(before).diagram, part.id))]));
    const next = parse(after).diagram;
    if (!next) return [];
    return parts(next).filter((part) => old.get(part.id) !== JSON.stringify(findPart(next, part.id))).map((part) => part.id);
  }

  const STARTERS = {
    architecture: (title) => ({
      layout: { mode: 'auto' },
      components: [
        { id: 'utilizador', type: 'external', label: 'Utilizador', sublabel: 'browser ou telemóvel' },
        { id: 'web', type: 'frontend', label: 'Aplicação web', sublabel: 'o que o utilizador vê' },
        { id: 'api', type: 'backend', label: 'API', sublabel: 'as regras do negócio' },
        { id: 'base', type: 'database', label: 'Base de dados', sublabel: 'guarda os dados' },
      ],
      connections: [
        { from: 'utilizador', to: 'web', label: 'abre no browser' },
        { from: 'web', to: 'api', label: 'pede e envia dados · HTTPS' },
        { from: 'api', to: 'base', label: 'lê e grava · SQL' },
      ],
      _title: title,
    }),
    workflow: () => ({
      lanes: [{ id: 'cliente', label: 'Cliente' }, { id: 'equipa', label: 'Equipa' }],
      nodes: [
        { id: 'pedido', lane: 'cliente', col: 0, type: 'external', label: 'Faz o pedido' },
        { id: 'rever', lane: 'equipa', col: 1, type: 'backend', label: 'Revê o pedido' },
        { id: 'aprovado', lane: 'equipa', col: 2, type: 'security', label: 'Aprovado?' },
        { id: 'fim', lane: 'cliente', col: 3, type: 'external', label: 'Recebe a resposta' },
      ],
      edges: [{ from: 'pedido', to: 'rever' }, { from: 'rever', to: 'aprovado' }, { from: 'aprovado', to: 'fim', label: 'sim' }],
    }),
    sequence: () => ({
      participants: [
        { id: 'utilizador', type: 'external', label: 'Utilizador' },
        { id: 'web', type: 'frontend', label: 'Aplicação web' },
        { id: 'api', type: 'backend', label: 'API' },
      ],
      messages: [
        { id: 'abre', from: 'utilizador', to: 'web', y: 160, label: 'abre a página' },
        { id: 'pede', from: 'web', to: 'api', y: 200, label: 'pede os dados' },
        { id: 'devolve', from: 'api', to: 'web', y: 240, label: 'devolve os dados', variant: 'return' },
      ],
    }),
    dataflow: () => ({
      stages: [{ label: 'Origem' }, { label: 'Tratamento' }, { label: 'Uso' }],
      nodes: [
        { id: 'formulario', type: 'frontend', label: 'Formulário', stage: 0 },
        { id: 'api', type: 'backend', label: 'API', stage: 1 },
        { id: 'relatorio', type: 'external', label: 'Relatório', stage: 2 },
      ],
      flows: [{ from: 'formulario', to: 'api', label: 'dados do cliente' }, { from: 'api', to: 'relatorio', label: 'totais do mês' }],
    }),
    lifecycle: () => ({
      mainPath: ['novo', 'em-curso', 'concluido'],
      states: [
        { id: 'novo', type: 'start', label: 'Novo' },
        { id: 'em-curso', type: 'active', label: 'Em curso' },
        { id: 'concluido', type: 'success', label: 'Concluído' },
      ],
      transitions: [{ from: 'novo', to: 'em-curso', label: 'aceite' }, { from: 'em-curso', to: 'concluido', label: 'entregue' }],
    }),
    erd: () => ({
      layout: { mode: 'grid' },
      entities: [
        { id: 'clientes', label: 'clientes', row: 0, col: 0, attributes: [{ name: 'id', type: 'integer', key: 'pk' }, { name: 'nome', type: 'text' }] },
        { id: 'encomendas', label: 'encomendas', row: 0, col: 1, attributes: [{ name: 'id', type: 'integer', key: 'pk' }, { name: 'cliente_id', type: 'integer', key: 'fk', references: 'clientes.id' }] },
      ],
      relationships: [{ from: 'clientes', to: 'encomendas', fromCardinality: 'one', toCardinality: 'many', label: 'faz' }],
    }),
    class: () => ({
      layout: { mode: 'grid' },
      types: [
        { id: 'encomenda', label: 'Encomenda', kind: 'class', row: 0, col: 0, attributes: [{ name: 'id', type: 'string' }, { name: 'total', type: 'number' }], methods: [{ name: 'pagar', returns: 'void' }] },
        { id: 'pagamento', label: 'Pagamento', kind: 'interface', row: 0, col: 1.5, methods: [{ name: 'cobrar', parameters: 'valor: number', returns: 'Recibo' }] },
      ],
      relationships: [{ from: 'encomenda', to: 'pagamento', kind: 'dependency', label: 'usa' }],
    }),
    tree: () => ({
      nodes: [
        { id: 'app', label: 'Aplicação' },
        { id: 'clientes', label: 'Clientes', parent: 'app' },
        { id: 'encomendas', label: 'Encomendas', parent: 'app' },
      ],
    }),
    timeline: () => ({
      _meta: { evidence: 'illustrative' },
      events: [
        { id: 'inicio', at: '2026-01-05T09:00:00Z', title: 'Início do projecto' },
        { id: 'versao-1', at: '2026-02-16T09:00:00Z', title: 'Primeira versão' },
      ],
    }),
    waterfall: () => ({
      _meta: { evidence: 'illustrative', unit: 'ms' },
      spans: [
        { id: 'pedido', name: 'Pedido completo', start: 0, end: 320 },
        { id: 'base', name: 'Consulta à base de dados', start: 40, end: 260, parent: 'pedido' },
      ],
    }),
  };

  /** A new diagram of one type: valid for Archify, small enough to read in one look. */
  function template(typeId, title) {
    const type = TYPE[typeId] ? typeId : 'architecture';
    const body = STARTERS[type](title);
    const extraMeta = body._meta || {};
    delete body._title;
    delete body._meta;
    return stringify({
      schema_version: SCHEMA_VERSION[type] || 1,
      diagram_type: type,
      meta: { title: String(title || TYPE[type].label), output: 'diagrama.html', locale: 'pt-PT', quality_profile: 'showcase', ...extraMeta },
      ...body,
    });
  }

  const slug = (text, fallback) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || fallback;

  /**
   * An older workflows/*.md as an Archify workflow: one step per numbered line, in order, each
   * linked to the workflow's `- Código:` folders (refine per step on the board).
   */
  function fromWorkflow({ title = '', steps = [], code = [] } = {}) {
    const sources = code.map((path) => ({ path }));
    const seen = new Set();
    const nodes = steps.map((step, col) => {
      let id = slug(step, `passo-${col + 1}`).slice(0, 40).replace(/-+$/, '');
      while (seen.has(id)) id += '-2';
      seen.add(id);
      return { id, lane: 'passos', col, type: col === 0 || col === steps.length - 1 ? 'external' : 'backend', label: String(step).slice(0, 80), ...(sources.length ? { sources } : {}) };
    });
    return stringify({
      schema_version: SCHEMA_VERSION.workflow, diagram_type: 'workflow',
      meta: { title: String(title || 'Workflow'), output: 'diagrama.html', locale: 'pt-PT', quality_profile: 'showcase' },
      lanes: [{ id: 'passos', label: 'Passos' }],
      nodes,
      edges: nodes.slice(1).map((node, index) => ({ from: nodes[index].id, to: node.id })),
    });
  }

  /**
   * database.md as an Archify ERD: one entity per «## Entidade», its fields as attributes.
   * `id` is the key; a field `<tabela>_id` points at that table's id, and draws the relation.
   */
  function fromDatabase(entities = [], title = 'Base de dados') {
    const ids = new Map(entities.map((entity) => [slug(entity.name, 'tabela'), entity]));
    const known = (name) => [...ids.keys()].find((id) => id === name || id === `${name}s` || `${id}s` === name || id === `${name}es`);
    const relationships = [];
    const list = [...ids.entries()].map(([id, entity], index) => ({
      id, label: String(entity.name), row: Math.floor(index / 3), col: index % 3,
      attributes: (entity.fields || []).map((field) => {
        const name = String(field.name);
        const target = /_id$/.test(name) ? known(slug(name.replace(/_id$/, ''), '')) : '';
        if (target && target !== id) relationships.push({ from: target, to: id, fromCardinality: 'one', toCardinality: 'many', label: name });
        return { name, type: String(field.type || 'text'), ...(name === 'id' ? { key: 'pk' } : target ? { key: 'fk', references: `${target}.id` } : {}) };
      }),
    }));
    return stringify({
      schema_version: 1, diagram_type: 'erd',
      meta: { title, output: 'diagrama.html', locale: 'pt-PT', quality_profile: 'showcase' },
      layout: { mode: 'grid' },
      entities: list,
      relationships,
    });
  }

  /** The code's modules as an Archify architecture: one part per folder, linked to it. */
  function fromModules(modules, title, edges = [], note = '') {
    const id = (name) => String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'modulo';
    const names = (modules || []).map((entry) => (typeof entry === 'string' ? entry : entry.name)).filter(Boolean);
    const known = new Set(names.map(id));
    return stringify({
      schema_version: 1,
      diagram_type: 'architecture',
      meta: { title: String(title || 'Módulos do código'), ...(note ? { subtitle: note } : {}), output: 'diagrama.html', locale: 'pt-PT', quality_profile: 'standard' },
      layout: { mode: 'auto' },
      components: (modules || []).filter((entry) => (typeof entry === 'string' ? entry : entry?.name)).map((entry) => {
        const name = typeof entry === 'string' ? entry : entry.name;
        const files = typeof entry === 'object' && entry.files ? ` · ${entry.files} ficheiros` : '';
        return { id: id(name), type: 'backend', label: name.split('/').pop(), sublabel: `${name}${files}`, sources: [{ path: name, label: 'código' }] };
      }),
      connections: (edges || [])
        .map((edge) => ({ from: id(edge.from), to: id(edge.to), label: edge.label || 'importa' }))
        .filter((edge) => known.has(edge.from) && known.has(edge.to) && edge.from !== edge.to),
    });
  }

  /**
   * Which Archify type a Mermaid diagram should become — a suggestion; the person picks.
   * Archify's own router: a flowchart is a workflow when it is a process (decisions,
   * steps), an architecture when it maps parts (services, apps, stores). The `%% kind:`
   * line wins, then what the title says, then the shapes the diagram uses.
   */
  const KIND_TYPE = {
    contexto: 'architecture', contentores: 'architecture', componentes: 'architecture', implantacao: 'architecture',
    sequencia: 'sequence', fluxo: 'workflow', jornada: 'workflow', dados: 'dataflow', estados: 'lifecycle',
    classes: 'class', arvore: 'tree', cronologia: 'timeline', entidades: 'erd',
  };
  function suggestType(source, title = '') {
    const text = String(source || '');
    const kind = text.match(/^\s*%%\s*kind:\s*([a-z]+)/m)?.[1];
    const first = text.split('\n').map((line) => line.trim()).find((line) => line && !line.startsWith('%%')) || '';
    const named = `${title} ${text.match(/^\s*%%\s*title:\s*(.+)$/m)?.[1] || ''}`.toLowerCase();
    if (/^sequenceDiagram/.test(first)) return 'sequence';
    if (/^stateDiagram/.test(first)) return 'lifecycle';
    if (/^erDiagram/.test(first)) return 'erd';
    if (/^classDiagram/.test(first)) return 'class';
    if (/^mindmap/.test(first)) return 'tree';
    if (/^(gantt|timeline)/.test(first)) return 'timeline';
    if (/^C4/.test(first)) return 'architecture';
    if (KIND_TYPE[kind] && kind !== 'fluxo') return KIND_TYPE[kind];
    if (/arquitet|architect|contentor|container|component|infra|deploy|implanta|c4\b|stack|integra|actor|ator|stakeholder/.test(named)) return 'architecture';
    if (/dados|data ?flow|pipeline|etl/.test(named) && !/modelo de dados|data model/.test(named)) return 'dataflow';
    if (/estado|lifecycle|ciclo de vida/.test(named)) return 'lifecycle';
    if (/mapa de|scope|âmbito|ambito|hierarq|árvore|arvore/.test(named)) return 'tree';
    // A flowchart with decisions is a process; one with stores and no decisions is a map of parts.
    const decisions = /\w+\s*\{[^}]+\}/.test(text);
    const stores = /\[\(|\(\[|\[\[/.test(text);
    if (decisions) return 'workflow';
    if (stores) return 'architecture';
    return 'workflow';
  }

  /* ------------------------------------------------------------ what changed, drawn by Archify */

  // Field names a person reads in «O que mudou».
  const FIELD_WORDS = {
    label: 'nome', title: 'nome', name: 'nome', type: 'tipo', sublabel: 'detalhe', explanation: 'explicação', sources: 'ligação ao código',
    drilldowns: 'camada abaixo', lane: 'raia', col: 'coluna', stage: 'etapa', row: 'linha', parent: 'dentro de', attributes: 'campos',
    from: 'origem', to: 'destino', variant: 'estilo', y: 'ordem', kind: 'tipo', fromCardinality: 'cardinalidade', toCardinality: 'cardinalidade',
  };
  const linkKey = (link) => link.id || `${link.from}->${link.to}`;
  const bare = (item) => { const { change, ...rest } = item || {}; void change; return rest; };
  const nameOf = (item) => String(item?.label || item?.title || item?.name || item?.id || '');

  /**
   * Archify's change review of `after` against `before`: every part and line marked added or
   * modified, and what `before` had that is gone drawn as a ghost (removed). Archify then
   * subdues everything else, so the change reads first. `changes` says the same in words.
   * Null when the two draw the same thing.
   */
  function review(beforeText, afterText) {
    const before = parse(beforeText).diagram;
    const after = parse(afterText).diagram;
    if (!after || !TYPE[after.diagram_type]) return null;
    const type = TYPE[after.diagram_type];
    const merged = JSON.parse(JSON.stringify(after));
    const changes = [];
    const old = before && before.diagram_type === after.diagram_type ? before : {};
    const partsBefore = new Map((old[type.parts] || []).filter((item) => item?.id).map((item) => [item.id, bare(item)]));
    const partsNow = merged[type.parts] || [];
    for (const item of partsNow) {
      delete item.change;
      const was = partsBefore.get(item.id);
      if (!was) { item.change = 'added'; changes.push({ state: 'added', what: 'parte', label: nameOf(item) }); continue; }
      const fields = [...new Set([...Object.keys(was), ...Object.keys(item)])].filter((key) => key !== 'change' && JSON.stringify(was[key]) !== JSON.stringify(item[key]));
      if (!fields.length) continue;
      item.change = 'modified';
      const renamed = ['label', 'title', 'name'].find((key) => fields.includes(key));
      changes.push({ state: 'modified', what: 'parte', label: nameOf(item), detail: [...new Set(fields.map((key) => FIELD_WORDS[key] || key))].join(', '), from: renamed ? nameOf(was) : '' });
    }
    const present = new Set(partsNow.map((item) => item.id));
    const lanes = new Set((merged.lanes || []).map((lane) => lane.id));
    for (const [id, was] of partsBefore) {
      if (present.has(id)) continue;
      changes.push({ state: 'removed', what: 'parte', label: nameOf(was) });
      // A ghost needs somewhere to stand: its lane, its stage, its parent still there.
      if (was.lane && !lanes.has(was.lane)) continue;
      if (Number.isInteger(was.stage) && was.stage >= (merged.stages || []).length) continue;
      const ghost = { ...was, change: 'removed' };
      if (ghost.parent && !present.has(ghost.parent)) delete ghost.parent;
      partsNow.push(ghost);
      present.add(id);
    }
    if (type.links) {
      const linksBefore = new Map((old[type.links] || []).map((link) => [linkKey(link), bare(link)]));
      const linksNow = merged[type.links] || [];
      const name = (id) => nameOf(partsNow.find((item) => item.id === id)) || id;
      for (const link of linksNow) {
        delete link.change;
        const was = linksBefore.get(linkKey(link));
        if (!was) { link.change = 'added'; changes.push({ state: 'added', what: 'ligação', label: `${name(link.from)} → ${name(link.to)}${link.label ? ` («${link.label}»)` : ''}` }); continue; }
        if (JSON.stringify(was) !== JSON.stringify(bare(link))) {
          link.change = 'modified';
          changes.push({ state: 'modified', what: 'ligação', label: `${name(link.from)} → ${name(link.to)}`, detail: was.label !== link.label ? `texto: «${was.label || '—'}» → «${link.label || '—'}»` : 'alterada' });
        }
      }
      const kept = new Set(linksNow.map(linkKey));
      for (const [key, was] of linksBefore) {
        if (kept.has(key)) continue;
        changes.push({ state: 'removed', what: 'ligação', label: `${name(was.from)} → ${name(was.to)}` });
        if (present.has(was.from) && present.has(was.to)) linksNow.push({ ...was, change: 'removed' });
      }
      merged[type.links] = linksNow;
    }
    merged[type.parts] = partsNow;
    if (JSON.stringify(old.meta?.title || '') !== JSON.stringify(after.meta?.title || '') && before) changes.unshift({ state: 'modified', what: 'título', label: String(after.meta?.title || ''), from: String(old.meta?.title || '') });
    return changes.length ? { text: stringify(merged), changes } : null;
  }

  /** A diagram as it is written to the file: no change marks (those are only for the review). */
  function withoutMarks(text) {
    const read = parse(text);
    if (!read.diagram) return text;
    let touched = false;
    for (const value of Object.values(read.diagram)) {
      if (!Array.isArray(value)) continue;
      for (const item of value) if (item && typeof item === 'object' && 'change' in item) { delete item.change; touched = true; }
    }
    return touched ? stringify(read.diagram) : text;
  }

  /* ------------------------------------------------------------ layers: up and down */

  // The C4 zoom levels, which is how a person moves between our diagrams: the whole system
  // and who uses it, the pieces that run, the modules inside one, then the code itself.
  /**
   * What one part does to another. Written in the line's own text, as C4 does — «Guarda
   * marcações [lê e escreve · SQL]» — so any file keeps it and any reader sees it.
   * [id, words, how the line is drawn]
   */
  const RELATIONS = [
    ['usa', 'usa', 'default'], ['chama', 'chama e espera resposta', 'default'], ['envia', 'envia sem esperar', 'dashed'], ['avisa', 'avisa quando acontece', 'dashed'],
    ['le', 'lê', 'default'], ['escreve', 'lê e escreve', 'emphasis'], ['autentica', 'dá ou confirma acesso', 'security'], ['importa', 'usa o código de', 'default'], ['publica', 'mostra ou publica', 'default'],
  ];
  const plainWords = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  /** «texto [tipo · como]» → { text, kind, how }. What is not a known type is how it is done. */
  function readRelation(label) {
    const found = String(label || '').match(/^([\s\S]*?)\s*\[([^\[\]]+)\]\s*$/);
    if (!found) return { text: String(label || '').trim(), kind: '', how: '' };
    const bits = found[2].split('·').map((bit) => bit.trim()).filter(Boolean);
    const kind = RELATIONS.find(([, words]) => plainWords(words) === plainWords(bits[0]));
    return { text: found[1].trim(), kind: kind?.[0] || '', how: (kind ? bits.slice(1) : bits).join(' · ') };
  }
  function writeRelation({ text = '', kind = '', how = '' }) {
    const inside = [RELATIONS.find(([id]) => id === kind)?.[1], String(how).replace(/[\[\]]/g, '').trim()].filter(Boolean).join(' · ');
    return [String(text).trim(), inside && `[${inside}]`].filter(Boolean).join(' ');
  }

  const LAYERS = [
    { level: 1, label: 'Contexto', question: 'Quem usa o sistema e com quem ele fala.' },
    { level: 2, label: 'Contentores', question: 'As peças que correm: app, API, base de dados.' },
    { level: 3, label: 'Componentes e processos', question: 'Os módulos de uma peça e os processos que a atravessam.' },
    { level: 4, label: 'Código e dados', question: 'Tabelas, classes, a árvore do código.' },
  ];
  const LEVEL_TYPE = { architecture: 2, workflow: 3, sequence: 3, dataflow: 3, lifecycle: 3, timeline: 3, waterfall: 3, erd: 4, class: 4, tree: 4 };

  /** A diagram's layer, from its name and title first (contexto, contentores…), then its type. */
  function layerOf(file, title = '', type = '') {
    const words = `${String(file).split('/').pop()} ${title}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    if (/context/.test(words)) return 1;
    if (/contentor|container|implanta|deploy|infra|arquitet|architect|instala/.test(words)) return 2;
    if (/component|modul|fluxo|workflow|sequenc|estado|processo|jornada/.test(words)) return 3;
    if (/codigo|code|class|erd|entidade|tabela|base de dados|dados|arvore/.test(words)) return 4;
    return LEVEL_TYPE[type] || 2;
  }

  // Archify links diagrams as sibling pages (`contentores.html`); here each is a .json file.
  const hrefOf = (file) => `${String(file).split('/').pop().replace(/\.json$/, '')}.html`;
  const fileOfHref = (href) => {
    const name = String(href || '').split(/[?#]/)[0].split('/').pop().replace(/\.html$/, '');
    return /^[a-z0-9-]+$/.test(name) ? `yourlab/diagrams/${name}.json` : '';
  };

  /** The diagrams the parts of `text` open into (their drilldowns), as files. */
  function childrenOf(text) {
    const read = parse(text);
    const out = new Set();
    for (const value of Object.values(read.diagram || {})) {
      if (!Array.isArray(value)) continue;
      for (const item of value) for (const target of [].concat(item?.drilldowns || [], item?.href ? [{ href: item.href }] : [])) { const file = fileOfHref(target.href); if (file) out.add(file); }
    }
    return [...out];
  }

  /* ------------------------------------------------------------ fixed positions */

  /** An architecture whose parts all carry `pos`: Archify draws it without searching a layout. */
  function isFrozen(diagram) {
    return diagram?.diagram_type === 'architecture' && diagram.layout?.mode === 'grid'
      && Array.isArray(diagram.components) && diagram.components.length > 0 && diagram.components.every((part) => Array.isArray(part.pos));
  }

  /** Lets Archify place everything again: positions, sizes and label spots out, layout auto. */
  function unfreeze(text) {
    const read = parse(text);
    if (!read.diagram || read.diagram.diagram_type !== 'architecture') return text;
    const diagram = read.diagram;
    diagram.layout = { mode: 'auto' };
    for (const part of diagram.components || []) { delete part.pos; delete part.size; delete part.row; delete part.col; }
    for (const line of diagram.connections || []) { delete line.labelAt; delete line.via; }
    if (diagram.meta) delete diagram.meta.viewBox;
    return stringify(diagram);
  }

  /* ------------------------------------------------------------ what a part connects to */

  const touches = (a, b) => a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
  const codeLine = (text) => (String(text || '').match(/^- Código:\s*(.+)$/m)?.[1] || '').split(',').map((entry) => entry.trim().replace(/\/+$/, '')).filter(Boolean);

  /**
   * The diagrams a part opens into: the ones its drilldowns name, and the ones drawn from it,
   * which say so themselves (`meta.parentHref` and `meta.canvas.part`).
   */
  const metas = new WeakMap();
  function insideOf(snap, file, part) {
    const diagrams = (snap?.diagrams || []).filter((entry) => entry.format === 'archify');
    const named = [].concat(part?.drilldowns || [], part?.href ? [{ href: part.href }] : []).map((target) => fileOfHref(target.href));
    return diagrams.filter((entry) => {
      if (entry.file === file) return false;
      // Asked for every part at every redraw: each diagram's text is read once.
      if (!metas.has(entry)) metas.set(entry, parse(entry.source).diagram?.meta || {});
      const meta = metas.get(entry);
      return named.includes(entry.file) || (Boolean(part?.id) && meta.canvas?.part === part.id && fileOfHref(meta.parentHref || '') === file);
    }).map((entry) => ({ file: entry.file, title: entry.title }));
  }

  /** The code a whole diagram opens up: what it says, else what the part it hangs from has. */
  function wholeOf(snap, file, diagram) {
    if (diagram?.meta?.canvas?.of?.length) return diagram.meta.canvas.of;
    const above = fileOfHref(diagram?.meta?.parentHref || '');
    const parent = above && parse((snap?.diagrams || []).find((entry) => entry.file === above)?.source).diagram;
    const type = TYPE[parent?.diagram_type];
    const from = type && (parent[type.parts] || []).find((part) => part.id === diagram.meta?.canvas?.part || (part.drilldowns || []).some((target) => fileOfHref(target.href) === file));
    return from?.sources || [];
  }

  /**
   * Everything one part of a diagram is tied to, read from a workspace snapshot: its code
   * (`sources`), the diagram it opens into, the other diagrams that draw the same part
   * (same id — the GUIDE's rule), the requirements whose `module` is the part, the
   * workflows that touch the same code, and its table in database.md. Null when the part
   * is not in that diagram.
   */
  function connections(snap, file, id) {
    const diagrams = snap?.diagrams || [];
    const here = diagrams.find((entry) => entry.file === file);
    const read = here ? parse(here.source).diagram : null;
    const part = read ? findPart(read, id) : null;
    if (!part) return null;
    const code = [...new Set((part.sources || []).map((entry) => String(entry.path || '').replace(/\/+$/, '')).filter(Boolean))];
    const known = new Set(diagrams.map((entry) => entry.file));
    const titled = (target) => ({ file: target, title: diagrams.find((entry) => entry.file === target)?.title || target });
    const down = insideOf(snap, file, part);
    const up = fileOfHref(read.meta?.parentHref || '');
    const elsewhere = diagrams.filter((entry) => entry.file !== file && entry.format === 'archify' && findPart(parse(entry.source).diagram, id)).map((entry) => ({ file: entry.file, title: entry.title }));
    const workflows = (snap.workflows || []).filter((entry) => code.length && codeLine(entry.text).some((folder) => code.some((own) => touches(folder, own)))).map((entry) => ({ file: entry.file, title: entry.title }));
    const requirements = (snap.requirements || []).map((spec) => ({
      file: `openspec/specs/${spec.capability}/spec.md`, title: spec.title || spec.capability, count: (spec.requirements || []).filter((entry) => entry.module === id).length,
    })).filter((entry) => entry.count);
    const table = (snap.database?.entities || []).some((entity) => entity.name === id) ? 'yourlab/database.md' : '';
    return { id, label: nameOf(part), type: read.diagram_type, code, down, up: known.has(up) ? titled(up) : null, elsewhere, requirements, workflows, table };
  }

  return {
    connections, insideOf, wholeOf, isFrozen, unfreeze,
    PATH, TYPES, TYPE, LAYERS, isPath, suggestType, parse, stringify, parts, findPart, partText, asFlow, setLink, canAddPart, addPart, changedIds, template, fromModules,
    RELATIONS, readRelation, writeRelation, review, withoutMarks, layerOf, hrefOf, fileOfHref, childrenOf, fromWorkflow, fromDatabase,
  };
}));
