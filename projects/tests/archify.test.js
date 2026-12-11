/**
 * Archify inside the platform: the vendored renderers draw every type, the platform's
 * own settings go in before a render, a refusal comes back in Archify's words, and the AI
 * gets one repair round with them. Runs Archify's real renderers (about 0.2 s each).
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const archify = require('../lib/archify');
const ArchifyDiagram = require('../public/archify-diagram');
const artefactEdit = require('../public/artefact-edit');
const { linksOf } = require('../lib/artefact-drift');
const workspaceFormat = require('../lib/workspace-format');
const gitLocal = require('../lib/git-local');
const packs = require('../lib/prompt-packs');

const RUN_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'archify-packs-'));

test('every new diagram, of each of the ten types, is one Archify draws', async () => {
  for (const type of ArchifyDiagram.TYPES) {
    const drawn = await archify.render(ArchifyDiagram.template(type.id, `Teste ${type.label}`));
    assert.equal(drawn.ok, true, `${type.id}: ${JSON.stringify(drawn.diagnostics)}`);
    assert.match(drawn.html, /data-node-id=/, type.id);
  }
});

test('a diagram Archify refuses comes back with where, what and how to fix it', async () => {
  const bad = JSON.stringify({ schema_version: 1, diagram_type: 'architecture', meta: { title: 'X', output: 'x.html' }, components: [{ id: 'a', type: 'nope', label: 'A' }] });
  const drawn = await archify.render(bad);
  assert.equal(drawn.ok, false);
  assert.equal(drawn.diagnostics[0].where, '/components/0/type');
  assert.match(archify.problemsOf(drawn.diagnostics), /^- \/components\/0\/type \(id\/label: "a"\) must .*\(como corrigir: /);
  assert.equal((await archify.render('{ not json')).ok, false);
  assert.match((await archify.render('{"diagram_type":"gantt"}')).diagnostics[0].message, /diagram_type/);
});

test('before a render the platform sets its own: Portuguese, no footer, no fetched logos, no unverified sources', () => {
  const input = JSON.parse(ArchifyDiagram.template('architecture', 'X'));
  input.components[0].brand = { url: 'https://example.com/logo.png', sha256: 'x' };
  input.components[1].brand = 'https://example.com/logo.svg';
  input.components[2].brand = 'postgresql';
  input.components[2].sources = [{ path: 'src/api' }];
  const ready = archify.prepared(input);
  assert.equal(ready.meta.locale, 'pt-PT');
  assert.equal(ready.meta.feedback_links, false);
  assert.equal(ready.components[0].brand, undefined);
  assert.equal(ready.components[1].brand, undefined);
  assert.equal(ready.components[2].brand, 'postgresql');
  assert.equal(ready.components[2].sources, undefined, 'no repository to verify against');
  const pinned = archify.prepared(input, { repository: { url: 'https://github.com/a/b', revision: 'a'.repeat(40), provider: 'github', linkMode: 'web' } });
  assert.deepEqual(pinned.components[2].sources, [{ path: 'src/api' }]);
  assert.equal(pinned.meta.repository.revision, 'a'.repeat(40));
  assert.equal(input.meta.feedback_links, undefined, 'the file itself is not touched');
});

test('a part\'s code link is Archify\'s `sources`, read the same way as a Mermaid %% code: line', () => {
  let text = ArchifyDiagram.template('architecture', 'Contentores');
  text = ArchifyDiagram.setLink(text, 'api', 'server/lib/');
  text = ArchifyDiagram.addPart(text, 'Worker', 'jobs');
  assert.deepEqual(ArchifyDiagram.asFlow(text).links, { api: 'server/lib', worker: 'jobs' });
  assert.deepEqual(artefactEdit.codeLinksOf('yourlab/diagrams/contentores.json', text), ['server/lib', 'jobs']);
  assert.deepEqual(artefactEdit.codeLinksOf('yourlab/diagrams/contentores.json', text, 'worker'), ['jobs']);
  const snapshot = workspaceFormat.readWorkspace([{ path: 'yourlab/diagrams/contentores.json', content: text }]);
  assert.equal(snapshot.diagrams[0].format, 'archify');
  assert.equal(snapshot.diagrams[0].kind, 'architecture');
  assert.deepEqual(linksOf(snapshot).map((link) => `${link.what}=${link.folder}`), ['API=server/lib', 'Worker=jobs']);
  assert.deepEqual(ArchifyDiagram.changedIds(ArchifyDiagram.template('architecture', 'Contentores'), text), ['api', 'worker']);
  // A tapped part goes to the AI as its JSON and the lines that touch it.
  assert.match(ArchifyDiagram.partText(text, 'api'), /"id":"api"[\s\S]*"from":"web","to":"api"/);
  assert.equal(ArchifyDiagram.canAddPart(ArchifyDiagram.template('sequence', 'S')), false);
});

test('a .json diagram that is not Archify is a format error that names the file', () => {
  const snapshot = workspaceFormat.readWorkspace([{ path: 'yourlab/diagrams/x.json', content: '{"diagram_type":"pie"}' }]);
  assert.equal(snapshot.findings.filter((finding) => finding.level === 'error' && finding.file === 'yourlab/diagrams/x.json').length, 1);
});

test('an AI edit Archify refuses goes back once with its diagnostics, and the repaired answer wins', async () => {
  const current = ArchifyDiagram.template('architecture', 'Contentores');
  const broken = JSON.parse(current);
  broken.components[1].type = 'microservice';
  const fixed = JSON.parse(current);
  fixed.components.push({ id: 'fila', type: 'messagebus', label: 'Fila' });
  const prompts = [];
  const run = packs.createPackRunner({
    dataDir: RUN_DIR,
    complete: async ({ prompt }) => {
      prompts.push(prompt);
      return { text: JSON.stringify({ diagram: prompts.length === 1 ? broken : fixed, summary: 'junta uma fila' }) };
    },
  });
  const input = { path: 'yourlab/diagrams/contentores.json', request: 'Junte uma fila', part: '' };
  const outcome = await run('edit_artefact', { input, current });
  assert.equal(outcome.error, undefined);
  assert.equal(prompts.length, 2);
  assert.match(prompts[0], /Formato: Archify, diagram_type «architecture»/);
  assert.match(prompts[0], /"diagram":\{/);
  assert.match(prompts[1], /O Archify recusou-a ao desenhar:\n\nyourlab\/diagrams\/contentores\.json:\n- \/components\/1\/type/);
  assert.equal(outcome.result.repaired, true);
  assert.equal(outcome.result.refused, undefined);
  assert.equal(JSON.parse(outcome.result.file.content).components.at(-1).id, 'fila');
});

test('a Mermaid diagram converts to the matching Archify type, as a new .json beside it', async () => {
  assert.equal(packs.mermaidToArchifyType('%% kind: contentores\nC4Container'), 'architecture');
  assert.equal(packs.mermaidToArchifyType('sequenceDiagram\n  A->>B: x'), 'sequence');
  assert.equal(packs.mermaidToArchifyType('stateDiagram-v2\n  [*] --> A'), 'lifecycle');
  assert.equal(packs.mermaidToArchifyType('erDiagram\n  A ||--o{ B : x'), 'erd');
  assert.equal(packs.mermaidToArchifyType('flowchart LR\n  A --> B'), 'workflow');
  let prompt = '';
  const run = packs.createPackRunner({
    dataDir: RUN_DIR,
    complete: async (call) => { prompt = call.prompt; return { text: JSON.stringify({ diagram: JSON.parse(ArchifyDiagram.template('sequence', 'Pedido')), summary: 'ok' }) }; },
  });
  const outcome = await run('archify_from_mermaid', { input: { path: 'yourlab/diagrams/pedido.mmd' }, current: '%% title: Pedido\nsequenceDiagram\n  A->>B: pede' });
  assert.equal(outcome.result.file.path, 'yourlab/diagrams/pedido.json');
  assert.match(prompt, /diagram_type «sequence»/);
  assert.match(prompt, /%% code: no = pasta/);
  assert.equal((await run('archify_from_mermaid', { input: { path: 'yourlab/diagrams/pedido.json' }, current: '' })).status, 400);
});

test('a clone\'s origin becomes a credential-free web address, pinned to HEAD', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'archify-git-'));
  const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'pipe' });
  git('init', '-q');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '--allow-empty', '-q', '-m', 'x');
  git('remote', 'add', 'origin', 'https://token:secret@github.com/yourlabpt/demo.git');
  const pinned = await gitLocal.originAndHead(dir);
  assert.equal(pinned.url, 'https://github.com/yourlabpt/demo');
  assert.equal(pinned.provider, 'github');
  assert.match(pinned.revision, /^[0-9a-f]{40}$/);
  git('remote', 'set-url', 'origin', 'git@gitlab.com:team/app.git');
  assert.equal((await gitLocal.originAndHead(dir)).url, 'https://gitlab.com/team/app');
  git('remote', 'set-url', 'origin', 'https://git.internal.example/app.git');
  assert.equal((await gitLocal.originAndHead(dir)).linkMode, 'local-only');
  fs.rmSync(dir, { recursive: true, force: true });
});

/* ------------------------------------------------------------ Mermaid → Archify, by rule */

const ArchifyMermaid = require('../public/archify-mermaid');
const ArchifyEditor = require('../public/archify-editor');

const MERMAID = {
  // The nested-subgraph architecture an AI conversion refused (workflow/column-capacity).
  arquitetura: `%% title: Arquitetura (uma instalação por cliente)
flowchart TD
  subgraph Utilizadores
    G[Gerente]
    D[Donos]
  end
  subgraph Servidor["Servidor do cliente"]
    C[Caddy / túnel Cloudflare]
    subgraph App["Contentor app"]
      FE[Next.js frontend]
      subgraph BE["NestJS backend"]
        X1[auth, utilizadores, auditoria]
        X2[faturação diária e gorjetas]
      end
    end
    DB[(PostgreSQL)]
  end
  G & D -->|HTTPS| C
  C --> FE -->|API REST| X1 --> X2
  BE -->|SQL| DB
%% code: FE = frontend`,
  processo: `flowchart LR
  A([Pede férias]) --> B{Aprovado?}
  B -- sim --> C[Marca no calendário]
  B -- não --> D[Avisa o funcionário]`,
  c4: `C4Container
  Person(u, "Utilizador", "Quem usa")
  System_Boundary(s, "Sistema") {
    Container(web, "Web", "HTML, JS", "O que se vê")
    ContainerDb(db, "Base", "SQLite", "Guarda")
  }
  Rel(u, web, "Abre", "HTTPS")
  Rel(web, db, "Lê e grava", "SQL")`,
  sequencia: `sequenceDiagram
  actor U as Utilizador
  participant A as API
  U->>A: pede
  A-->>U: devolve`,
  estados: `stateDiagram-v2
  [*] --> Novo
  Novo --> EmCurso : aceite
  EmCurso --> Feito : entregue
  Feito --> [*]`,
  entidades: `erDiagram
  CLIENTE ||--o{ ENCOMENDA : faz
  CLIENTE {
    int id PK
  }
  ENCOMENDA {
    int id PK
    int cliente_id FK
  }`,
};

test('Mermaid becomes an Archify diagram without AI, and Archify draws it', async () => {
  const cases = [['arquitetura', 'architecture'], ['processo', 'workflow'], ['processo', 'lifecycle'], ['c4', 'architecture'], ['sequencia', 'sequence'], ['estados', 'lifecycle'], ['entidades', 'erd']];
  for (const [name, type] of cases) {
    const { diagram } = ArchifyMermaid.convert(MERMAID[name], type);
    const drawn = await archify.render(JSON.stringify(diagram));
    assert.equal(drawn.ok, true, `${name} → ${type}: ${archify.problemsOf(drawn.diagnostics)}`);
  }
  const arch = ArchifyMermaid.convert(MERMAID.arquitetura, 'architecture').diagram;
  assert.equal(arch.meta.title, 'Arquitetura (uma instalação por cliente)');
  assert.deepEqual(arch.components.find((part) => part.id === 'fe').sources, [{ path: 'frontend', label: 'código' }]);
  assert.equal(arch.components.find((part) => part.id === 'db').type, 'database');
  assert.ok(arch.connections.some((link) => link.from === 'g' && link.to === 'c' && link.label === 'HTTPS'));
  assert.ok(arch.boundaries.some((boundary) => boundary.label === 'Servidor do cliente' && boundary.wraps.includes('x2')));
  assert.throws(() => ArchifyMermaid.convert('flowchart LR\n  a-->b-->c-->d-->e-->f-->g-->h', 'workflow'), /6 colunas/);
  assert.deepEqual(ArchifyMermaid.targets('gantt\n  a :a, 2026-01-01, 3d'), []);
});

test('the diagram editor adds, links and removes parts and Archify still draws every type', async () => {
  for (const type of ArchifyDiagram.TYPES) {
    let text = ArchifyDiagram.template(type.id, 'Teste');
    text = ArchifyEditor.edit(text, { op: 'title', value: 'Mudado' });
    text = ArchifyEditor.edit(text, { op: 'addPart', label: 'Nova peça' });
    const spec = ArchifyEditor.SPEC[type.id];
    const parts = JSON.parse(text)[spec.parts];
    assert.equal(parts[parts.length - 1][spec.label || 'label'], 'Nova peça', type.id);
    if (spec.links) text = ArchifyEditor.edit(text, { op: 'addLink' });
    const drawn = await archify.render(text);
    assert.equal(drawn.ok, true, `${type.id}: ${archify.problemsOf(drawn.diagnostics)}`);
    const removed = ArchifyEditor.edit(text, { op: 'removePart', id: parts[parts.length - 1].id });
    const after = JSON.parse(removed);
    assert.equal(after[spec.parts].length, parts.length - 1, type.id);
    if (spec.links) assert.ok(after[spec.links].every((link) => link.from !== parts[parts.length - 1].id && link.to !== parts[parts.length - 1].id), type.id);
    assert.equal(after.meta.title, 'Mudado');
  }
});

test('a type that cannot hold the diagram falls back to an architecture, and says why', async () => {
  const fell = await archify.fromMermaid('flowchart LR\n  a-->b-->c-->d-->e-->f-->g-->h', 'workflow');
  assert.equal(fell.ok, true);
  assert.equal(fell.type, 'architecture');
  assert.equal(fell.requestedType, 'workflow');
  assert.match(fell.notes[0], /6 colunas/);
  const kept = await archify.fromMermaid(MERMAID.processo, 'workflow');
  assert.equal(kept.type, 'workflow');
  assert.deepEqual(kept.notes, []);
  assert.match((await archify.fromMermaid('gantt\n  a :a, 2026-01-01, 3d', '')).message, /conversão automática/);
});

test('what changed is drawn by Archify as its change review, for every type, and never saved', async () => {
  for (const type of ArchifyDiagram.TYPES) {
    const spec = ArchifyEditor.SPEC[type.id];
    const before = ArchifyDiagram.template(type.id, 'Teste');
    const list = JSON.parse(before)[spec.parts];
    let after = ArchifyEditor.edit(before, { op: 'addPart', label: 'Nova peça' });
    if (spec.links) after = ArchifyEditor.edit(after, { op: 'addLink' });
    after = ArchifyEditor.edit(after, { op: 'part', id: list[0].id, field: 'label', value: 'Renomeada' });
    after = ArchifyEditor.edit(after, { op: 'removePart', id: list[list.length - 1].id });
    const review = ArchifyDiagram.review(before, after);
    const states = review.changes.map((change) => change.state);
    assert.ok(states.includes('added') && states.includes('modified') && states.includes('removed'), `${type.id}: ${states}`);
    const drawn = await archify.render(review.text);
    assert.equal(drawn.ok, true, `${type.id}: ${archify.problemsOf(drawn.diagnostics)}`);
    assert.match(drawn.html, /data-change="added"/, type.id);
    assert.doesNotMatch(ArchifyDiagram.withoutMarks(review.text), /"change"/, type.id);
  }
  assert.equal(ArchifyDiagram.review(ArchifyDiagram.template('tree', 'A'), ArchifyDiagram.template('tree', 'A')), null);
});

test('layers: a part opens into another diagram and a diagram names the one above it', async () => {
  let text = ArchifyDiagram.template('architecture', 'Contentores');
  text = ArchifyEditor.edit(text, { op: 'part', id: 'api', field: 'drill', value: 'componentes-api.html', label: 'Componentes da API' });
  text = ArchifyEditor.edit(text, { op: 'parentHref', value: 'contexto.html' });
  const diagram = JSON.parse(text);
  assert.deepEqual(diagram.components.find((part) => part.id === 'api').drilldowns, [{ href: 'componentes-api.html', label: 'Componentes da API' }]);
  assert.equal(diagram.meta.parentHref, 'contexto.html');
  assert.deepEqual(ArchifyDiagram.childrenOf(text), ['yourlab/diagrams/componentes-api.json']);
  const drawn = await archify.render(text);
  assert.equal(drawn.ok, true, archify.problemsOf(drawn.diagnostics));
  assert.match(drawn.html, /data-node-drilldowns=/);
  // Types Archify gives no layers to are left alone.
  const tree = ArchifyDiagram.template('tree', 'Árvore');
  assert.equal(ArchifyEditor.edit(tree, { op: 'parentHref', value: 'contexto.html' }), tree);
  assert.equal(ArchifyDiagram.layerOf('yourlab/diagrams/contexto.json'), 1);
  assert.equal(ArchifyDiagram.layerOf('yourlab/diagrams/contentores.json'), 2);
  assert.equal(ArchifyDiagram.layerOf('yourlab/diagrams/modulos.json', 'Módulos do código'), 3);
  assert.equal(ArchifyDiagram.layerOf('yourlab/diagrams/x.json', 'Encomendas', 'erd'), 4);
  assert.equal(ArchifyDiagram.fileOfHref('contentores.html?from=contexto.html#focus=api'), 'yourlab/diagrams/contentores.json');
});

test('a part knows its code, its layers, the other diagrams, requirements, workflows and table it ties to', () => {
  const arch = JSON.stringify({
    schema_version: 1, diagram_type: 'architecture', meta: { title: 'Componentes', parentHref: 'contentores.html' }, layout: { mode: 'auto' },
    components: [{ id: 'agenda', type: 'backend', label: 'Agenda', sources: [{ path: 'server/lib/calendario.js' }], drilldowns: [{ href: 'dados-agenda.html', label: 'Dados' }] }],
    connections: [],
  });
  const containers = JSON.stringify({ schema_version: 1, diagram_type: 'architecture', meta: { title: 'Contentores' }, layout: { mode: 'auto' }, components: [{ id: 'agenda', type: 'backend', label: 'Agenda' }], connections: [] });
  const erd = JSON.stringify({ schema_version: 1, diagram_type: 'erd', meta: { title: 'Dados' }, entities: [{ id: 'agenda_trabalho', label: 'agenda_trabalho' }] });
  const snap = {
    diagrams: [
      { file: 'yourlab/diagrams/componentes.json', title: 'Componentes', format: 'archify', source: arch },
      { file: 'yourlab/diagrams/contentores.json', title: 'Contentores', format: 'archify', source: containers },
      { file: 'yourlab/diagrams/dados-agenda.json', title: 'Dados · Agenda', format: 'archify', source: erd },
    ],
    workflows: [{ file: 'yourlab/workflows/marcar.md', title: 'Marcar', text: '# Marcar\n- Código: server/lib/calendario.js, server/lib/marcar.js\n1. x' }, { file: 'yourlab/workflows/outro.md', title: 'Outro', text: '- Código: server/lib/notas.js' }],
    requirements: [{ capability: 'agenda', title: 'Agenda', requirements: [{ module: 'agenda' }, { module: 'agenda' }, { module: 'rotas' }] }],
    database: { entities: [{ name: 'agenda_trabalho' }] },
  };
  const links = ArchifyDiagram.connections(snap, 'yourlab/diagrams/componentes.json', 'agenda');
  assert.deepEqual(links.code, ['server/lib/calendario.js']);
  assert.deepEqual(links.down.map((entry) => entry.title), ['Dados · Agenda']);
  assert.equal(links.up.title, 'Contentores');
  assert.deepEqual(links.elsewhere.map((entry) => entry.title), ['Contentores']);
  assert.deepEqual(links.requirements, [{ file: 'openspec/specs/agenda/spec.md', title: 'Agenda', count: 2 }]);
  assert.deepEqual(links.workflows.map((entry) => entry.title), ['Marcar']);
  assert.equal(ArchifyDiagram.connections(snap, 'yourlab/diagrams/dados-agenda.json', 'agenda_trabalho').table, 'yourlab/database.md');
  assert.equal(ArchifyDiagram.connections(snap, 'yourlab/diagrams/componentes.json', 'nao-existe'), null);
});

test('a diagram drawn once is kept on disk, and fixed positions are written in, kept and undone', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'archify-cache-'));
  archify.configure({ cacheDir: dir });
  const text = ArchifyDiagram.template('architecture', 'Contentores fixos');
  assert.equal((await archify.render(text)).ok, true);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(fs.readdirSync(dir).filter((name) => name.endsWith('.json')).length, 1, 'the drawn page is kept on disk');

  const fixed = await archify.freeze(text);
  assert.equal(fixed.ok, true, JSON.stringify(fixed.diagnostics));
  const diagram = JSON.parse(fixed.text);
  assert.equal(ArchifyDiagram.isFrozen(diagram), true);
  assert.ok(diagram.components.every((part) => part.pos.length === 2 && part.size.length === 2));
  assert.ok(diagram.connections.every((line) => !line.label || line.labelAt), 'each label keeps its spot');
  assert.ok(Array.isArray(diagram.meta.viewBox));
  assert.equal(diagram.components[0].label, JSON.parse(text).components[0].label, 'the content is untouched');
  assert.equal((await archify.render(fixed.text)).ok, true);

  // A part added to a fixed layout gets a free spot, so it still draws without a layout search.
  const grown = ArchifyEditor.edit(fixed.text, { op: 'addPart', label: 'Fila de trabalhos' });
  assert.ok(Array.isArray(JSON.parse(grown).components.at(-1).pos));
  assert.equal((await archify.render(grown)).ok, true);

  const auto = JSON.parse(ArchifyDiagram.unfreeze(fixed.text));
  assert.equal(auto.layout.mode, 'auto');
  assert.ok(auto.components.every((part) => !part.pos && !part.size));
  assert.equal(auto.meta.viewBox, undefined);
  assert.equal((await archify.freeze(ArchifyDiagram.template('tree', 'Árvore'))).ok, false, 'only architecture lays itself out');
  archify.configure({ cacheDir: '' });
});

test('the reader says when a diagram is too big to read, not when it lays itself out', () => {
  const big = JSON.parse(ArchifyDiagram.template('architecture', 'Grande'));
  big.components = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, type: 'backend', label: `Parte ${i}` }));
  big.connections = [];
  const read = (diagram) => workspaceFormat.readWorkspace([{ path: 'yourlab/project.md', content: '---\nname: X\n---\n## Propósito\nX.\n' }, { path: 'yourlab/diagrams/grande.json', content: JSON.stringify(diagram) }]).findings.filter((finding) => finding.file === 'yourlab/diagrams/grande.json').map((finding) => finding.message).join(' ');
  assert.equal(read(big), '', 'automatic positions are not a fault: drawn once per version and kept');
  big.layout = { mode: 'grid' };
  big.components.forEach((part, i) => { part.pos = [i * 200, 0]; });
  assert.equal(read(big), '', 'fixed positions: no warning');
  big.components = Array.from({ length: 31 }, (_, i) => ({ id: `p${i}`, type: 'backend', label: `Parte ${i}`, pos: [i * 200, 0] }));
  assert.match(read(big), /31 partes num diagrama: divida-o em camadas/);
});

test('a kept page survives a commit, and a person is drawn before the pre-drawing', async () => {
  const text = ArchifyDiagram.setLink(ArchifyDiagram.template('tree', 'Árvore kept'), 'clientes', 'src/clientes');
  const pin = (revision) => ({ repository: { url: 'https://github.com/a/b', revision, provider: 'github', linkMode: 'web' } });
  const first = await archify.render(text, pin('a'.repeat(40)));
  const second = await archify.render(text, pin('b'.repeat(40)));
  assert.equal(second, first, 'same diagram, new HEAD: the kept page');

  // Pre-draw a queue, then open one: it does not wait for the queue to drain.
  const queue = ArchifyDiagram.TYPES.map((type) => ArchifyDiagram.template(type.id, `Fila ${type.id}`));
  archify.prewarm(queue);
  const started = Date.now();
  const opened = await archify.render(ArchifyDiagram.template('sequence', 'Aberto por uma pessoa'));
  assert.equal(opened.ok, true);
  assert.ok(Date.now() - started < 5000, `opened in ${Date.now() - started} ms`);
});
