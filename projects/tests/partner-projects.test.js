/** A partner creates projects and runs them like the admin does, and gains nothing on anyone else's. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Made here, for a throwaway data folder; must be set before the platform loads its store.
process.env.REQ_PLATFORM_SUPER_ADMIN_EMAIL = 'admin@test.local';
process.env.REQ_PLATFORM_SUPER_ADMIN_PASSWORD = 'test-only-password';

const express = require('../../server/node_modules/express');
const { registerRequirementsPlatform } = require('../api');

test('a partner manages the projects they create, and only those', async (t) => {
  const platformDir = fs.mkdtempSync(path.join(os.tmpdir(), 'partner-'));
  const app = express();
  app.use(express.json());
  registerRequirementsPlatform(app, { platformDir });
  const server = app.listen(0);
  t.after(() => { server.close(); server.closeAllConnections(); });

  const call = async (token, method, route, body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/projects${route}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const login = async (email) => (await call('', 'POST', '/auth/login', { email, password: 'test-only-password' })).body;

  const admin = (await login('admin@test.local')).token;
  for (const [name, role] of [['ana', 'partner'], ['rui', 'partner'], ['cli', 'client'], ['outro', 'client']]) {
    assert.equal((await call(admin, 'POST', '/users', { name, role, email: `${name}@test.local`, password: 'test-only-password' })).status, 200);
  }
  const [ana, rui, cli] = [await login('ana@test.local'), await login('rui@test.local'), await login('cli@test.local')];

  // Creating: partner yes, client no.
  assert.equal((await call(cli.token, 'POST', '/projects', { name: 'X' })).status, 403);
  const made = await call(ana.token, 'POST', '/projects', { name: 'Da Ana' });
  assert.equal(made.status, 200);
  const mine = made.body.project;
  assert.equal(mine.createdBy, ana.user.id);
  assert.deepEqual(mine.members.map((m) => [m.userId, m.role]), [[ana.user.id, 'partner']]);
  assert.deepEqual((await call(ana.token, 'GET', '/projects')).body.projects.map((p) => p.id), [mine.id]);

  // Managing it: settings, the pilot switch, people by email.
  const own = `/projects/${mine.id}`;
  assert.equal((await call(ana.token, 'PATCH', own, { name: 'Novo nome', createdBy: rui.user.id })).body.project.name, 'Novo nome');
  assert.equal((await call(ana.token, 'GET', own)).body.project.createdBy, ana.user.id);
  assert.equal((await call(ana.token, 'POST', `/${mine.id}/engineering/feature`, { enabled: true })).status, 200);
  assert.equal((await call(ana.token, 'POST', `${own}/members`, { email: 'nobody@test.local', role: 'client' })).status, 400);
  assert.equal((await call(ana.token, 'POST', `${own}/members`, { email: 'CLI@test.local', role: 'client' })).status, 200);
  assert.equal((await call(ana.token, 'POST', `${own}/members`, { email: 'rui@test.local', role: 'partner' })).status, 200);
  assert.equal((await call(ana.token, 'DELETE', `${own}/members/${ana.user.id}`)).status, 400);
  assert.equal((await call(ana.token, 'POST', `${own}/members`, { userId: ana.user.id, role: 'client' })).status, 400);
  // Reached the handler (no repository to detach) rather than being refused.
  assert.equal((await call(ana.token, 'DELETE', `/${mine.id}/repository`)).status, 404);

  // The people list holds her projects' people only, and nothing private.
  const people = (await call(ana.token, 'GET', '/users')).body.users;
  assert.deepEqual(people.map((u) => u.name).sort(), ['cli', 'rui']);
  assert.deepEqual(Object.keys(people[0]).sort(), ['email', 'id', 'name', 'role']);
  assert.deepEqual((await call(rui.token, 'GET', '/users')).body.users, []);
  assert.equal((await call(cli.token, 'GET', '/users')).status, 403);

  // Still the admin's, even on her own project: existing repositories, the server's disk, the platform.
  for (const [method, route] of [
    ['POST', `/${mine.id}/repository/link`], ['PATCH', `/${mine.id}/repository`],
    ['POST', '/projects/from-repository'], ['GET', '/git-provider/settings'], ['POST', '/users'],
  ]) assert.equal((await call(ana.token, method, route, method === 'GET' ? undefined : {})).status, 403, route);

  // A partner added to a project edits it but does not manage it, whoever made it.
  const theirs = (await call(admin, 'POST', '/projects', { name: 'Do admin' })).body.project;
  await call(admin, 'POST', `/projects/${theirs.id}/members`, { userId: ana.user.id, role: 'partner' });
  for (const [who, id] of [[rui, mine.id], [ana, theirs.id]]) {
    for (const [method, route, body] of [
      ['PATCH', `/projects/${id}`, { name: 'Não' }], ['POST', `/projects/${id}/members`, { email: 'outro@test.local' }],
      ['DELETE', `/projects/${id}/members/${cli.user.id}`], ['POST', `/${id}/engineering/feature`, {}],
      ['POST', `/${id}/repository/create`, {}], ['DELETE', `/${id}/repository`], ['POST', `/${id}/survey`, {}],
      ['POST', `/${id}/workspace/initialize`, {}], ['POST', `/${id}/openspec/push`, {}],
      ['GET', `/projects/${id}/generated/g/markdown`], ['DELETE', `/projects/${id}/generated/g`],
    ]) assert.equal((await call(who.token, method, route, body)).status, 403, `${method} ${route}`);
    assert.equal((await call(who.token, 'PATCH', `/projects/${id}`, { vision: {} })).status, 200);
  }

  // The admin keeps control: taking her off the project ends it.
  assert.equal((await call(admin, 'DELETE', `${own}/members/${ana.user.id}`)).status, 200);
  assert.equal((await call(ana.token, 'GET', own)).status, 403);
  assert.equal((await call(ana.token, 'PATCH', own, { name: 'Não' })).status, 403);
});

test('an archived person cannot get in and is in no list; an archived project is out of the way; both come back', async (t) => {
  const platformDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arquivo-'));
  const app = express();
  app.use(express.json());
  registerRequirementsPlatform(app, { platformDir });
  const server = app.listen(0);
  t.after(() => { server.close(); server.closeAllConnections(); });
  const call = async (token, method, route, body) => {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/projects${route}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json().catch(() => ({})) };
  };
  const login = (email) => call('', 'POST', '/auth/login', { email, password: 'test-only-password' });
  const { token: admin, user: eu } = (await login('admin@test.local')).body;
  await call(admin, 'POST', '/users', { name: 'ana', role: 'partner', email: 'ana@test.local', password: 'test-only-password' });
  const ana = (await login('ana@test.local')).body;
  const { project } = (await call(ana.token, 'POST', '/projects', { name: 'Da Ana' })).body;
  const nomes = async (q = '') => (await call(admin, 'GET', `/users${q}`)).body.users.map((u) => u.name);

  assert.equal((await call(ana.token, 'PATCH', `/users/${ana.user.id}`, { archived: true })).status, 403);
  assert.equal((await call(admin, 'PATCH', `/users/${eu.id}`, { archived: true })).status, 400, 'nobody shuts themselves out');
  assert.equal((await call(admin, 'PATCH', `/users/${ana.user.id}`, { archived: true })).status, 200);
  assert.equal((await call(ana.token, 'GET', '/projects')).status, 401, 'the open session ends at once');
  assert.equal((await login('ana@test.local')).status, 401);
  assert.deepEqual([(await nomes()).includes('ana'), await nomes('?arquivo=1')], [false, ['ana']]);
  assert.equal((await call(admin, 'POST', `/projects/${project.id}/members`, { email: 'ana@test.local', role: 'client' })).status, 400);
  await call(admin, 'PATCH', `/users/${ana.user.id}`, { archived: false });
  const outra = (await login('ana@test.local')).body.token;

  const lista = async (q = '') => (await call(outra, 'GET', `/projects${q}`)).body.projects.map((p) => p.status);
  assert.equal((await call(outra, 'POST', `/${project.id}/nova/estado`, { estado: 'arquivado' })).status, 200);
  assert.deepEqual([await lista(), await lista('?lixo=1'), (await call(outra, 'GET', '/resume')).body.projects.length], [[], ['arquivado'], 0]);
  assert.equal((await call(outra, 'GET', `/projects/${project.id}`)).status, 200, 'it can still be read');
  await call(outra, 'POST', `/${project.id}/nova/estado`, { estado: 'active' });
  assert.deepEqual(await lista(), ['active']);
});
