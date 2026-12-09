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

  return { PATH, TYPES, TYPE, isPath, parse, stringify, parts, findPart, partText, asFlow, setLink, canAddPart, addPart, changedIds, template, fromModules };
}));
