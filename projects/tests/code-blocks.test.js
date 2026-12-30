/**
 * From a block down to its functions: the code is read to functions, routes and tables
 * (lib/code-outline.js), opened level by level, compared with the drawing, and tied to the
 * requirements that name it (public/code-blocks.js). A small repository, no network, no AI.
 */
const test = require('node:test');
const assert = require('node:assert/strict');

const outline = require('../lib/code-outline');
const Blocks = require('../public/code-blocks');
const A = require('../public/archify-diagram');
const E = require('../public/archify-editor');
const L = require('../public/diagram-layout');
const { linksOf } = require('../lib/artefact-drift');

const FILES = {
  'server/agenda/calendario.js': `
const { getDb } = require('../db');
const tempo = require('./tempo');
// function falsa() { return 1; } — a comment is not code
const texto = 'function tambemFalsa() {}';
const REGRA = /\\/function\\s*{/;
function criar(dados) { const min = (n) => n * 60; const db = getDb();
  return db.insert(\`x \${tempo.hoje()} }\`, min(2));
}
async function bloquear(dia) {
  function intervalos() {
    return tempo.hoje();
  }
  return criar({ dia, i: intervalos() });
}
const cancelar = async (id) => {
  return getDb().delete(id);
};
module.exports = { criar, bloquear, cancelar };`,
  'server/agenda/tempo.js': 'exports.hoje = function () {\n  return new Date();\n};\n',
  'server/agenda/rotas.js': `
const calendario = require('./calendario');
module.exports = function montar(app) {
  app.post('/api/negocio/:id/calendario/bloquear', async (req, res) => {
    res.json(await calendario.bloquear(req.body.dia)); // FR-04.09
  });
};`,
  'server/db.js': "function getDb() {\n  return {};\n}\nconst SQL = `CREATE TABLE IF NOT EXISTS marcacao (\n  id TEXT PRIMARY KEY,\n  dia TEXT NOT NULL DEFAULT (date('now')),\n  UNIQUE(dia, id)\n);`;\ngarante('marcacao', 'nota', 'TEXT');\nmodule.exports = { getDb };\n",
  'server/avisos.js': 'function avisar() {\n  return 1;\n}\nmodule.exports = { avisar };\n',
  'web/app.tsx': "export class Ecra {\n  render() {\n    return this.pedir();\n  }\n  pedir() {\n    return fetch(`${base}/calendario/bloquear`, { method: 'POST' });\n  }\n}\n",
  'tools/limpar.py': 'import os\n\ndef limpar(x):\n    """def nada():"""\n    return _um(x)\n\ndef _um(x):\n    return x\n',
};
const files = Object.entries(FILES).map(([path, content]) => ({ path, content }));
const ix = Blocks.open(outline.codeIndex(files, { paths: [...Object.keys(FILES), 'docs/notas.md'] }));
const names = (path) => ix.symbolsOf(path).map((entry) => entry.name);

test('a file is read to its functions, routes, classes and tables; words are not code', () => {
  assert.deepEqual(names('server/agenda/calendario.js'), ['criar', 'bloquear', 'intervalos', 'cancelar']);
  assert.deepEqual(names('server/agenda/rotas.js'), ['montar', 'POST /api/negocio/:id/calendario/bloquear']);
  assert.deepEqual(names('web/app.tsx'), ['Ecra', 'render', 'pedir']);
  assert.deepEqual(names('tools/limpar.py'), ['limpar', '_um']);
  const [bloquear] = ix.symbolsOf('server/agenda/calendario.js').filter((entry) => entry.name === 'bloquear');
  assert.equal(FILES['server/agenda/calendario.js'].split('\n')[bloquear.line - 1], 'async function bloquear(dia) {');
  assert.equal(FILES['server/agenda/calendario.js'].split('\n')[bloquear.end - 1], '}');
  assert.deepEqual(ix.raw.tables, [{ name: 'marcacao', columns: ['id', 'dia', 'nota'], line: 4, file: 'server/db.js' }]);
});

test('a block opens level by level until there is only code', () => {
  const folder = ix.inside([{ path: 'server' }]);
  assert.deepEqual(folder.parts.map((part) => part.label), ['agenda', 'avisos.js', 'db.js']);
  assert.deepEqual(folder.links.map((link) => `${link.from}>${link.to}`), ['agenda>db']);
  const file = ix.inside([{ path: 'server/agenda/calendario.js' }]);
  assert.equal(file.level, 'functions');
  assert.deepEqual(file.links.map((link) => `${link.from}>${link.to}`), ['bloquear>criar']);
  const fn = [{ path: 'server/agenda/calendario.js', label: 'bloquear()' }];
  assert.deepEqual(ix.inside(fn).parts.map((part) => part.label), ['intervalos']);
  assert.equal(ix.opens(fn), true);
  assert.equal(ix.opens([{ path: 'server/agenda/calendario.js', label: 'criar()' }]), false, 'the deepest level');
  assert.equal(ix.between([{ path: 'web' }], [{ path: 'server' }]).http, 1, 'a request finds its route by the end of the address');
  // Each level is a diagram the board draws and the platform accepts.
  for (const made of [folder, file]) {
    const text = A.stringify(ix.toDiagram(made, { title: 'X', keep: true }));
    assert.deepEqual(E.problems(text), []);
    assert.doesNotMatch(L.svg(L.scene(JSON.parse(text))), /NaN|undefined/);
  }
});

test('a level of hundreds shows the most connected, the rest behind one block that opens', () => {
  const many = Array.from({ length: 60 }, (_, i) => `function f${i}() {\n  return f${(i * 7) % 5}();\n}`).join('\n');
  const big = Blocks.open(outline.codeIndex([{ path: 'a.js', content: many }]));
  const level = big.inside([{ path: 'a.js' }]);
  assert.equal(level.parts.length, 24);
  const rest = level.parts.find((part) => part.more);
  assert.equal(rest.label, '+ 37 funções');
  assert.ok(big.inside(rest.sources).parts.length > 20);
});

const drawn = (components, connections) => ({ schema_version: 1, diagram_type: 'architecture', meta: { title: 'T' }, components, connections });
const at = (id, path, label) => ({ id, type: 'backend', label: id, sources: [{ path, label: label || 'código' }] });

test('the drawing against the code: what does not exist, what is backwards, what is missing', () => {
  const diagram = drawn([at('agenda', 'server/agenda'), at('db', 'server/db.js'), at('web', 'web'), at('velho', 'server/velho.js'), at('sumiu', 'server/db.js', 'apagar()'), { id: 'dono', type: 'external', label: 'Dono' }], [
    { from: 'db', to: 'agenda', label: 'x' }, { from: 'web', to: 'agenda', label: 'pede' }, { from: 'web', to: 'db', label: 'lê' }, { from: 'dono', to: 'web', label: 'usa' },
  ]);
  const report = ix.compare(diagram, { whole: [{ path: 'server' }] });
  assert.match(report.nodes.get('velho').notes[0].text, /server\/velho\.js não existe/);
  assert.match(report.nodes.get('sumiu').notes[0].text, /apagar não existe em server\/db\.js/);
  assert.equal(report.nodes.has('dono'), false, 'a person has no code to check');
  assert.match(report.edges.get(0).notes[0].text, /ao contrário/);
  assert.equal(report.edges.get(1).level, 'ok');
  assert.match(report.edges.get(2).notes[0].text, /não mostra/);
  assert.deepEqual([report.errors, report.warnings], [2, 2]);
  assert.deepEqual(report.missingBlocks.map((entry) => entry.label), ['avisos.js']);
  const right = ix.compare(drawn([at('agenda', 'server/agenda'), at('web', 'web')], []));
  assert.deepEqual(right.missingLines.map((line) => `${line.from}>${line.to}`), ['web>agenda']);
  assert.equal(ix.state({ path: 'docs/notas.md' }), 'ok', 'a file that is not source still exists');
});

test('steps a third function puts in order are not a discrepancy in a workflow', () => {
  const flow = { diagram_type: 'workflow', lanes: [{ id: 'a', label: 'A' }], nodes: [at('um', 'server/agenda/tempo.js'), at('dois', 'server/db.js'), at('tres', 'server/avisos.js')].map((node) => ({ ...node, lane: 'a' })), edges: [{ from: 'um', to: 'dois' }, { from: 'dois', to: 'tres' }] };
  const report = ix.compare(flow);
  assert.equal(report.edges.get(0).level, 'ok', 'criar() uses both');
  assert.equal(report.edges.get(1).level, 'warn');
});

test('a table drawn is checked against its CREATE TABLE', () => {
  const erd = { diagram_type: 'erd', entities: [{ id: 'marcacao', label: 'marcacao', attributes: [{ name: 'id' }, { name: 'hora' }] }, { id: 'cliente', label: 'cliente', attributes: [] }] };
  const report = ix.compare(erd);
  assert.match(report.nodes.get('marcacao').notes[0].text, /campo hora não existe/);
  assert.match(report.nodes.get('marcacao').notes[1].text, /dia, nota/);
  assert.equal(report.nodes.get('cliente').level, 'error');
});

test('requirements reach the functions they name, the routes, and the code that cites them', () => {
  const specs = [{ capability: 'agenda', title: 'Agenda', requirements: [
    { id: 'FR-04.02', title: 'Bloquear horas', shall: 'deixar bloquear (`POST …/calendario/bloquear` → `calendario.bloquear`)', scenarios: [] },
    { id: 'FR-04.09', title: 'Citado no código', shall: 'x', scenarios: [] },
    { id: 'FR-04.10', title: 'Partido', shall: '`calendario.adiar`', scenarios: [] },
  ] }];
  const of = (sources, extra = {}) => ix.requirements(specs, { sources, ...extra });
  assert.deepEqual(of([{ path: 'server/agenda/calendario.js', label: 'bloquear()' }]).map((entry) => entry.id), ['FR-04.02']);
  assert.deepEqual(of([{ path: 'server/agenda/calendario.js', label: 'criar()' }]), []);
  assert.deepEqual(of([{ path: 'server/agenda/rotas.js' }]).map((entry) => entry.id), ['FR-04.02', 'FR-04.09']);
  const all = of([{ path: 'server/agenda' }], { id: 'agenda' });
  assert.equal(all.length, 3, 'the block with the capability\'s name has all of it');
  assert.deepEqual(all.find((entry) => entry.id === 'FR-04.10').broken, ['calendario.adiar']);
  assert.deepEqual(of([{ path: 'server/avisos.js' }], { linked: ['FR-04.10'] }).map((entry) => entry.how), ['ligado à mão']);
});

test('a diagram made from a block hangs from it without touching the one above', () => {
  const above = A.stringify({ ...drawn([at('agenda', 'server/agenda')], []), meta: { title: 'Componentes' } });
  const of = [{ path: 'server/agenda' }];
  const below = A.stringify(ix.toDiagram(ix.inside(of), { title: 'Agenda', parentHref: 'componentes.html', part: 'agenda', of, keep: true }));
  const snap = { diagrams: [{ file: 'yourlab/diagrams/componentes.json', title: 'Componentes', format: 'archify', source: above }, { file: 'yourlab/diagrams/componentes-agenda.json', title: 'Agenda', format: 'archify', source: below }] };
  assert.deepEqual(A.insideOf(snap, 'yourlab/diagrams/componentes.json', JSON.parse(above).components[0]).map((entry) => entry.title), ['Agenda']);
  assert.deepEqual(A.wholeOf(snap, 'yourlab/diagrams/componentes-agenda.json', JSON.parse(below)), of);
  // «Arrumar» lets go of the positions, not of where the diagram belongs.
  const tidy = E.edit(E.edit(below, { op: 'positions', value: { calendario: [1, 2] } }), { op: 'positions', value: null });
  assert.equal(JSON.parse(tidy).meta.canvas.part, 'agenda');
  let text = E.edit(below, { op: 'source', id: 'calendario', path: 'server/db.js', label: 'getDb()' });
  text = E.edit(text, { op: 'requirement', id: 'calendario', requirement: 'FR-04.02' });
  assert.equal(JSON.parse(text).components[0].sources.length, 2);
  assert.deepEqual(linksOf({ diagrams: [{ ...snap.diagrams[0], source: text }] }).filter((link) => link.id === 'calendario').map((link) => link.folder), ['server/agenda/calendario.js', 'server/db.js']);
  text = E.edit(E.edit(text, { op: 'source', id: 'calendario', path: 'server/db.js', label: 'getDb()', on: false }), { op: 'removePart', id: 'calendario' });
  assert.deepEqual(JSON.parse(text).meta.canvas.requirements, {});
});

test('copies a Mac leaves («x 2.js») are counted, not read as code', async () => {
  const list = ['a/server.js', 'a/server 2.js', 'a/fase 2.js'];
  const raw = await outline.buildCodeIndex({ kind: 'local', listTree: async () => list, readFile: async () => 'function a() {\n  return 1;\n}' });
  assert.deepEqual(raw.files.map((file) => file.path), ['a/fase 2.js', 'a/server.js']);
  assert.deepEqual(raw.copies, ['a/server 2.js']);
});

test('um ficheiro com classes é um só desenho: cada classe à volta das suas funções, com o que fazem', () => {
  const swift = '/// Mostra a agenda.\nstruct Agenda {\n  // Guarda a hora, se estiver livre.\n  func marcar(_ hora: Date) -> Bool {\n    return ver(hora)\n  }\n  func ver(_ hora: Date) -> Bool { return true }\n}\n\nfunc solta() { }\n';
  const own = Blocks.open(outline.codeIndex([{ path: 'app/Agenda.swift', content: swift }]));
  const made = own.document('app/Agenda.swift');
  assert.deepEqual(made.parts.map((part) => [part.id, part.said]), [['agenda-marcar', 'Guarda a hora, se estiver livre.'], ['agenda-ver', ''], ['solta', '']]);
  assert.deepEqual(made.links.map((link) => `${link.from}>${link.to}`), ['agenda-marcar>agenda-ver']);
  const diagram = own.toDiagram(made, { title: 'Agenda', keep: true, whole: true });
  assert.deepEqual(diagram.boundaries, [{ kind: 'region', label: 'Agenda: Mostra a agenda.', wraps: ['agenda-marcar', 'agenda-ver'] }]);
  assert.equal(diagram.components[0].sublabel, 'Guarda a hora, se estiver livre.');
  assert.deepEqual(E.problems(A.stringify(diagram)), []);
  assert.equal(own.document('app/Agenda.swift', 1), null, 'não cabe: abre-se nível a nível');
});

test('uma rota com vários endereços são várias, e o que chega por «ctx» é uma dependência', () => {
  const raw = outline.codeIndex([
    { path: 'modulos/cartao.js', content: "let ctx = null;\nfunction montar(app, c) {\n  ctx = c;\n  app.get(['/marcar', '/marcar/', '/marcar/:chave'], (req, res) => { ctx.avisarDono(req); ctx.guardarTudo(1); res.end(); });\n}\nmodule.exports = montar;\n" },
    { path: 'servicos/avisos.js', content: 'async function avisarDono(req) {\n  return req;\n}\nmodule.exports = { avisarDono };\n' },
    { path: 'servicos/a.js', content: 'function guardarTudo() {\n  return 1;\n}\n' }, { path: 'servicos/b.js', content: 'function guardarTudo() {\n  return 2;\n}\n' },
  ]);
  const cartao = raw.files[0];
  assert.deepEqual(cartao.symbols.filter((s) => s.k === 'route').map((s) => [s.n, cartao.symbols[s.p].n]), [['GET /marcar', 'montar'], ['GET /marcar/:chave', 'montar']]);
  const r = Blocks.open(raw).compare(drawn([at('cartao', 'modulos'), at('avisos', 'servicos/avisos.js'), at('a', 'servicos/a.js')], []));
  assert.deepEqual(r.missingLines.map((l) => [l.from, l.to]), [['cartao', 'avisos']], 'um nome que dois ficheiros têm não diz de quem é');
});
