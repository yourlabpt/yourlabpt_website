/** Repos with yourlab/project.md and no project here are suggested; adding one fills in from the file. */
const test = require('node:test');
const assert = require('node:assert/strict');

const providerClient = require('../lib/git-provider-client');
const gitSettings = require('../lib/git-provider-settings');

const repos = [
  { owner: 'yourlabpt', name: 'ribeirosystem', fullName: 'yourlabpt/ribeirosystem', defaultBranch: 'main', url: 'u1' },
  { owner: 'yourlabpt', name: 'linked', fullName: 'yourlabpt/linked', defaultBranch: 'main', url: 'u2' },
  { owner: 'yourlabpt', name: 'no-yourlab', fullName: 'yourlabpt/no-yourlab', defaultBranch: 'main', url: 'u3' },
];
const files = {
  'ribeirosystem': '---\nname: Ribeiro System\nclient: Porto dos Ribeiros\ntype: resgate\nstage: implementation\n---\n\n## Propósito\nSite do café com pedidos por WhatsApp.\n',
  'linked': '---\nname: Linked\n---\n',
};
let aCriar = null;
providerClient.createGitProviderClient = () => ({
  createRepository: (x) => aCriar(x),
  listRepositories: async () => repos,
  getRepository: async (owner, name) => repos.find((r) => r.name === name),
  readFile: async (owner, name) => files[name] || null,
});
gitSettings.readGitProviderSettings = async () => ({ token: { data: 'x' }, workspaceRoot: '' });
gitSettings.resolveGitToken = async () => 'x';

const { registerGitRoutes } = require('../lib/git-routes');

function harness(updateStore = async () => {}) {
  const routes = {};
  const app = {};
  for (const verb of ['get', 'post', 'patch', 'put', 'delete']) {
    app[verb] = (route, ...handlers) => { routes[`${verb} ${route}`] = handlers[handlers.length - 1]; };
  }
  const created = [];
  const { criarRepositorio } = registerGitRoutes(app, {
    authMiddleware: () => {}, requireRole: () => () => {}, loadProjectForUser: () => {},
    updateStore, appendActivity: () => {}, dataDir: '/nowhere',
    createProject: async (body, user, extra) => { created.push({ ...body, ...extra }); return { id: 'prj_new', ...body }; },
    listProjectIndex: async () => [{ id: 'p1', repositoryFullName: 'yourlabpt/linked' }],
  });
  const call = async (key, req) => {
    let out;
    const res = { status: () => res, json: (body) => { out = body; return res; } };
    await routes[key]({ auth: { user: { id: 'u' } }, query: {}, ...req }, res);
    return out;
  };
  return { call, created, criarRepositorio };
}

test('suggests only unlinked repos that carry yourlab/project.md', async () => {
  const { call } = harness();
  const { suggestions } = await call('get /api/projects/repository-suggestions', {});
  assert.deepEqual(suggestions.map((s) => [s.repository, s.name, s.projectType, s.clientName]), [
    ['yourlabpt/ribeirosystem', 'Ribeiro System', 'resgate', 'Porto dos Ribeiros'],
  ]);
});

test('adding a repo creates a linked project from its project.md', async () => {
  const { call, created } = harness();
  await call('post /api/projects/projects/from-repository', { body: { repository: 'yourlabpt/ribeirosystem' } });
  assert.equal(created[0].name, 'Ribeiro System');
  assert.equal(created[0].description, 'Site do café com pedidos por WhatsApp.');
  assert.equal(created[0].repository.fullName, 'yourlabpt/ribeirosystem');
  const refused = await call('post /api/projects/projects/from-repository', { body: { repository: 'yourlabpt/linked' } });
  assert.match(refused.message, /ja tem um projecto/);
});

test('starting to build makes the repository: private, with the project’s name, and the next free one when it is taken', async () => {
  const pedidos = [];
  aCriar = async (x) => { pedidos.push([x.name, x.visibility]); if (pedidos.length === 1) throw new Error('Repository creation failed: name already exists on this account'); return { provider: 'github', owner: 'yourlabpt', name: x.name, fullName: `yourlabpt/${x.name}`, url: '', defaultBranch: 'main' }; };
  const store = { projects: [{ id: 'p9', name: 'Salão da Esquina' }] };
  const { criarRepositorio } = harness(async (fn) => fn(store));
  const r = await criarRepositorio(store.projects[0], { id: 'u' }, { visibility: 'private' });
  assert.deepEqual(pedidos, [['salao-da-esquina', 'private'], ['salao-da-esquina-2', 'private']]);
  assert.equal(store.projects[0].repository.fullName, r.fullName);
});
