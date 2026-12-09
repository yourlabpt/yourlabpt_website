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
