const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const io = require('../lib/workspace-io');
const format = require('../lib/workspace-format');

/** A Git host in memory: one branch, files by path, every write a commit on it. */
function fakeHost(files = {}) {
  const commits = [];
  return {
    commits,
    files,
    async listTree(owner, name, prefix = '') { return Object.keys(files).filter((p) => p.startsWith(prefix)); },
    async readFile(owner, name, p) { return files[p] ?? null; },
    async writeFile(owner, name, p, content, { branch, message }) { files[p] = content; commits.push({ p, branch, message }); },
  };
}
const REMOTE = { provider: 'github', owner: 'x', name: 'r', fullName: 'x/r', defaultBranch: 'main' };

test('with no working copy, a save is a commit on the default branch and the next read shows it', async () => {
  const host = fakeHost({ 'yourlab/project.md': '---\nname: A\n---\n\n## Propósito\nA.\n' });
  io.factory.remoteClient = async () => host;
  const result = await io.writeFiles('/tmp', REMOTE, [{ path: 'yourlab/ideas.md', content: '## X\n- Estado: nova\n' }], 'yourlab');
  assert.equal(result.source, 'remote');
  assert.deepEqual(host.commits.map((c) => [c.p, c.branch]), [['yourlab/ideas.md', 'main']]);
  assert.equal(await io.readFile('/tmp', REMOTE, 'yourlab/ideas.md'), '## X\n- Estado: nova\n');
  await assert.rejects(io.writeFiles('/tmp', null, [{ path: 'a', content: 'b' }]), /não tem repositório/);
});

test('a sync pulls the spec files into the platform requirements, keeping what only the platform knows', async () => {
  const spec = '# Reservas Specification\n\n## Requirements\n\n### Requirement: Criar reserva\n<!-- yourlab: id=FR-001; type=functional; module=Backend -->\n\nO sistema SHALL criar.\n\n#### Scenario: Ok\n- **WHEN** a\n- **THEN** b\n\n### Requirement: Encher a sala\n<!-- yourlab: id=STK-001; type=stakeholder -->\n\nO dono quer a sala cheia.\n';
  const host = fakeHost({ 'yourlab/project.md': '---\nname: A\n---\n\n## Propósito\nA.\n', 'openspec/specs/reservas/spec.md': spec });
  io.factory.remoteClient = async () => host;
  const store = { projects: [{ id: 'p1', repository: REMOTE, requirements: [{ id: 'FR-001', type: 'functional', title: 'Velho', shall: 'x', phase: 'Fase 1', status: 'approved' }, { id: 'FR-999', type: 'functional', title: 'Só na plataforma' }] }] };
  const deps = { dataDir: '/tmp', updateStore: async (fn) => fn(store), appendActivity: () => {} };
  await io.syncProject(deps, 'p1', REMOTE, 'u1');
  const reqs = store.projects[0].requirements;
  const fr = reqs.find((r) => r.id === 'FR-001');
  assert.equal(fr.title, 'Criar reserva', 'the file wins');
  assert.equal(fr.phase, 'Fase 1', 'the platform keeps its own fields');
  assert.equal(fr.status, 'approved');
  assert.equal(reqs.find((r) => r.id === 'STK-001').type, 'stakeholder');
  assert.equal(reqs.find((r) => r.type === 'test_case').linkedFunctionalRequirement, 'FR-001');
  assert.equal(reqs.some((r) => r.id === 'FR-999'), false, 'not in the files, not in the project');
  // What was just pulled is agreed: persisting it must not push.
  assert.equal(io.noteRequirements('p1', reqs), false);
  assert.equal(io.noteRequirements('p1', [...reqs, { id: 'FR-002', type: 'functional', title: 'Novo' }]), true);
});

test('a project whose repository has no specs keeps its platform requirements, and initialize writes them', async () => {
  const host = fakeHost({ 'yourlab/project.md': '---\nname: A\n---\n\n## Propósito\nA.\n' });
  io.factory.remoteClient = async () => host;
  const requirements = [{ id: 'FR-001', type: 'functional', module: 'Backend', title: 'Criar', shall: 'DEVE criar.' }, { id: 'OOS-001', type: 'out_of_scope', module: 'Backend', title: 'Fora', shall: 'Não faz.' }];
  const store = { projects: [{ id: 'p1', repository: REMOTE, requirements }] };
  const deps = { dataDir: '/tmp', updateStore: async (fn) => fn(store), appendActivity: () => {} };
  await io.syncProject(deps, 'p1', REMOTE, 'u1');
  assert.equal(store.projects[0].requirements.length, 2);

  const files = format.skeletonFiles({ name: 'A' }, { existing: new Set(['yourlab/project.md']), requirements });
  const spec = files.find((file) => file.path === 'openspec/specs/backend/spec.md');
  assert.ok(spec, 'platform requirements become spec files');
  assert.match(spec.content, /type=out_of_scope/);
  assert.equal(format.skeletonFiles({ name: 'A' }, { existing: new Set(['openspec/specs/x/spec.md']), requirements }).some((f) => f.path.startsWith('openspec/')), false, 'never over specs that exist');
});

test('an edit on the platform is pushed as the changed spec files only, then read back', async () => {
  const host = fakeHost({ 'yourlab/project.md': '---\nname: A\n---\n\n## Propósito\nA.\n' });
  io.factory.remoteClient = async () => host;
  const project = { id: 'p1', name: 'A', repository: REMOTE, requirements: [{ id: 'FR-001', type: 'functional', module: 'Backend', title: 'Criar', shall: 'DEVE criar.' }] };
  const store = { projects: [project] };
  const deps = { dataDir: '/tmp', updateStore: async (fn) => fn(store), appendActivity: () => {}, loadProject: async () => store.projects[0] };
  const first = await io.pushRequirements(deps, project, 'u1');
  assert.deepEqual(first.written, ['openspec/specs/backend/spec.md']);
  assert.equal(store.projects[0].workspace.snapshot.requirements[0].capability, 'backend');
  const again = await io.pushRequirements(deps, store.projects[0], 'u1');
  assert.deepEqual(again.written, [], 'nothing changed, nothing written');
  assert.equal(host.commits.length, 1);
  // A person says what this part is for, in the file: the next push does not take it out.
  const mao = fakeHost({ 'yourlab/project.md': '---\nname: A\n---\n\n## Propósito\nA.\n', 'openspec/specs/backend/spec.md': '# Backend Specification\n\n## Purpose\n\nQuem marca sabe a que horas vem.\n\n## Requirements\n' });
  io.factory.remoteClient = async () => mao;
  await io.pushRequirements({ ...deps, updateStore: async (fn) => fn({ projects: [JSON.parse(JSON.stringify(project))] }) }, project, 'u1');
  assert.match(await mao.readFile('o', 'n', 'openspec/specs/backend/spec.md'), /Quem marca sabe a que horas vem\.[\s\S]*DEVE criar/);
  // The part has a name of its own in the file: the push once wrote «Backend» over it, in every part of a project.
  const nome = fakeHost({ 'yourlab/project.md': '---\nname: A\n---\n\n## Propósito\nA.\n', 'openspec/specs/backend/spec.md': '# Cartão digital Specification\n<!-- yourlab: capability=backend; module=cartao -->\n\n## Purpose\n\nX.\n\n## Requirements\n\n### Requirement: Criar\n<!-- yourlab: id=FR-001; type=functional; module=Cartão digital -->\n\nDeve.\n' });
  io.factory.remoteClient = async () => nome;
  await io.pushRequirements({ ...deps, updateStore: async (fn) => fn({ projects: [JSON.parse(JSON.stringify(project))] }) }, project, 'u1');
  const escrito = await nome.readFile('o', 'n', 'openspec/specs/backend/spec.md');
  assert.match(escrito, /^# Cartão digital Specification\n<!-- yourlab: capability=backend; module=cartao -->/);
  assert.match(escrito, /id=FR-001;[^>]*module=Cartão digital/);
  assert.match(escrito, /DEVE criar/, 'what the platform does know is written');
});

test('Actualizar on a hand-written spec keeps its capability and writes nothing back', async () => {
  // The platform's own normalizer, as every load applies it (api.js).
  const { normalizeRequirementRecord } = require('../api');
  const spec = '# Chat do site\n\n## Purpose\n\nO chat do site.\n\n## Requirements\n\n### Requirement: Conversa guardada\n\nO sistema SHALL guardar a conversa.\n\n#### Scenario: Volta ao site\n- **WHEN** o visitante volta\n- **THEN** vê a conversa\n';
  const host = fakeHost({ 'yourlab/project.md': '---\nname: A\n---\n\n## Propósito\nA.\n', 'openspec/specs/chat-do-site/spec.md': spec });
  io.factory.remoteClient = async () => host;
  const store = { projects: [{ id: 'p-chat', name: 'A', repository: REMOTE, requirements: [] }] };
  const deps = { dataDir: '/tmp', updateStore: async (fn) => fn(store), appendActivity: () => {} };
  for (let press = 0; press < 3; press += 1) {
    await io.syncProject(deps, 'p-chat', REMOTE, 'u1');
    const project = store.projects[0];
    project.requirements = project.requirements.map(normalizeRequirementRecord); // the next load
    if (io.noteRequirements('p-chat', project.requirements)) await io.pushRequirements(deps, project, 'u1'); // the next persist
  }
  assert.deepEqual(Object.keys(host.files).filter((p) => p.startsWith('openspec/')), ['openspec/specs/chat-do-site/spec.md'], 'no spec under another capability');
  assert.equal(host.files['openspec/specs/chat-do-site/spec.md'], spec, 'the file is untouched');
  assert.equal(host.commits.length, 0, 'no real change, no commit');
  assert.equal(store.projects[0].requirements.filter((r) => r.type !== 'test_case').length, 1);
});
