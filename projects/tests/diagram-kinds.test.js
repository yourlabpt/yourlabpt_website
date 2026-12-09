const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const kinds = require('../lib/diagram-kinds');
const workspaceFormat = require('../lib/workspace-format');

test('the type is declared, or read from the first statement', () => {
  assert.equal(kinds.kindOf('%% title: X\nC4Container\n').id, 'contentores');
  assert.equal(kinds.kindOf('%% title: X\nflowchart LR\n  A --> B').id, 'fluxo');
  assert.equal(kinds.kindOf('%% title: X\n%% kind: componentes\nflowchart LR\n  A --> B').id, 'componentes');
  assert.equal(kinds.kindOf('stateDiagram-v2\n  [*] --> A').id, 'estados');
  assert.equal(kinds.kindOf('gantt\n  title x'), null);
});

test('the C4 checklist: unlabelled arrows and containers without technology are reported', () => {
  const source = '%% title: Contentores\nC4Container\n  Container(api, "API", "", "Regras")\n  ContainerDb(base, "Base", "SQLite, ficheiro", "Dados")\n  Rel(api, base)\n  Rel(api, base, "Lê e grava, por SQL", "SQL")\n';
  const found = kinds.check(source);
  assert.deepEqual(found.map((f) => f.line), [3, 5]);
  assert.match(found[0].message, /sem tecnologia/);
  assert.match(found[1].message, /sem rótulo/);
});

test('every template is valid for its own checks, and a diagram without title is noted', () => {
  for (const type of kinds.list()) {
    const source = kinds.template(type.id, 'Exemplo');
    assert.equal(kinds.kindOf(source).id, type.id);
    assert.deepEqual(kinds.check(source).filter((f) => f.level !== 'info'), [], type.id);
  }
  assert.match(kinds.check('flowchart LR\n  A --> B')[0].message, /Sem título/);
  assert.throws(() => kinds.template('entidades', 'X'), /database\.md/);
});

test('the snapshot carries the type, and a new diagram starts from its type', () => {
  const snap = workspaceFormat.readWorkspace([{ path: 'yourlab/diagrams/c.mmd', content: kinds.template('contexto', 'Contexto do City Pass') }]);
  assert.equal(snap.diagrams[0].title, 'Contexto do City Pass');
  assert.equal(snap.diagrams[0].kind, 'contexto');
  // A new diagram is Archify's; the Mermaid kind picks the matching Archify type.
  const file = workspaceFormat.templateFor('diagram', 'Pedido de cupão', [], 'sequencia');
  assert.equal(file.path, 'yourlab/diagrams/pedido-de-cupao.json');
  const diagram = JSON.parse(file.content);
  assert.equal(diagram.diagram_type, 'sequence');
  assert.equal(diagram.meta.title, 'Pedido de cupão');
});

test('an edit to a diagram sends its type and rules in the prompt', () => {
  const { PACKS } = require('../lib/prompt-packs');
  const current = kinds.template('contentores', 'Contentores');
  const change = PACKS.edit_artefact.change({ input: { path: 'yourlab/diagrams/contentores.mmd', request: 'Junte uma fila' }, current });
  assert.match(change, /tipo «Contentores \(C4 nível 2\)»/);
  assert.match(change, /tecnologia/);
});

test('GUIDE.md lists exactly these types', () => {
  const guide = fs.readFileSync(path.join(__dirname, '../lib/workspace-guide.md'), 'utf8');
  assert.ok(guide.includes(kinds.guideTable()), 'regenerate the table in lib/workspace-guide.md from diagram-kinds.guideTable()');
});

test('the editor buttons follow the type: C4 lines for C4, arrows for sequences', () => {
  const byId = Object.fromEntries(kinds.list().map((type) => [type.id, type.snippets.map(([label, text]) => text).join('')]));
  assert.match(byId.contentores, /Container\(/);
  assert.match(byId.sequencia, /->>/);
  assert.doesNotMatch(byId.sequencia, /subgraph/);
});

test('the tapped part travels in the prompt, so the AI changes that part', () => {
  const { PACKS } = require('../lib/prompt-packs');
  const current = kinds.template('contentores', 'Contentores');
  const change = PACKS.edit_artefact.change({ input: { path: 'yourlab/diagrams/c.mmd', request: 'Passa a PostgreSQL', part: '8: ContainerDb(base, "Base de dados", "SQLite", "Guarda os dados")' }, current });
  assert.match(change, /parte do diagrama em que a pessoa tocou[\s\S]*ContainerDb\(base/);
});

test('two lines run together are reported, so a broken code link is caught before it is saved', () => {
  const found = kinds.check('%% title: X\nflowchart LR\n  a --> b\n%% code: a = src/a%% code: b = src/b\n');
  assert.match(found.find((f) => f.line === 4).message, /Duas linhas juntas/);
});
