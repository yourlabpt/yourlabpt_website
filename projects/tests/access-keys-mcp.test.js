/** Access keys stand for one person until revoked; the MCP lists its tools and answers calls. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const accessKeys = require('../lib/access-keys');
const { TOOLS } = require('../lib/mcp-routes');

test('a key verifies to its owner, is stored only as a hash, and stops after revoking', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'keys-'));
  const { key, record } = await accessKeys.create(dir, 'usr_1', 'Claude');
  assert.match(key, /^ylk_/);
  assert.equal(fs.readFileSync(path.join(dir, accessKeys.FILE_NAME), 'utf8').includes(key), false);
  assert.equal(await accessKeys.verify(dir, key), 'usr_1');
  assert.equal(await accessKeys.verify(dir, `${key}x`), '');
  assert.equal(await accessKeys.revoke(dir, 'usr_2', record.id), false);
  assert.equal(await accessKeys.revoke(dir, 'usr_1', record.id), true);
  assert.equal(await accessKeys.verify(dir, key), '');
});

test('the MCP offers the artefact and task tools', () => {
  assert.deepEqual(TOOLS.map((tool) => tool.name), ['listar_projectos', 'ler_projecto', 'ler_artefacto', 'guardar_artefacto', 'actualizar_guia', 'verificar', 'fila_claude', 'listar_tarefas', 'ler_tarefa', 'comecar_tarefa', 'confirmar_ligacao', 'perguntar_pessoa', 'ler_ficheiro', 'escrever_ficheiros', 'concluir_tarefa']);
});

test('over HTTP: a missing key says where to get one; a git remote finds the project; a save needs the sha it read', async () => {
  const express = require('../../server/node_modules/express');
  const { registerMcpRoutes } = require('../lib/mcp-routes');
  const app = express();
  app.use(express.json());
  const auth = (req, res, next) => next();
  const saved = [];
  app.get('/api/projects/projects', (req, res) => res.json({ projects: [{ id: 'prj_1', name: 'City Pass', repositoryFullName: 'impakta/citypass' }] }));
  app.get('/api/projects/prj_1/workspace', (req, res) => res.json({
    hasRepository: true,
    diagramTypes: [],
    workspace: { snapshot: { initialized: true, files: [{ path: 'yourlab/project.md' }], findings: [{ file: 'yourlab/GUIDE.md', line: 1, message: 'GUIDE.md é de uma versão anterior das regras.' }] } },
  }));
  app.get('/api/projects/prj_1/workspace/file', (req, res) => res.json({ path: req.query.path, content: 'old', sha: 'abc' }));
  app.put('/api/projects/prj_1/workspace/file', (req, res) => { saved.push(req.body); res.json({ sha: 'def', written: 'remote', task: { id: 'witem_1' }, workspace: { snapshot: { findings: [] } } }); });
  registerMcpRoutes(app, { authMiddleware: auth });
  const server = app.listen(0);
  const url = `http://127.0.0.1:${server.address().port}/api/projects/mcp`;
  let id = 0;
  const call = async (name, args, headers = { Authorization: 'Bearer ylk_test' }) => {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } }) });
    const body = await res.json();
    return body.result ? { ...body.result, data: body.result.isError ? null : JSON.parse(body.result.content[0].text) } : { status: res.status, headers: res.headers, body };
  };
  try {
    const anon = await call('listar_projectos', {}, {});
    assert.equal(anon.status, 401);
    assert.match(anon.headers.get('www-authenticate'), /Bearer/);
    assert.match(anon.body.message, /Conta → Claude/);

    const overview = await call('ler_projecto', { projeto: 'git@github.com:Impakta/citypass.git' });
    assert.equal(overview.data.project, 'prj_1');
    assert.equal(overview.data.guideOutdated, true);
    assert.match(overview.data.next, /actualizar_guia/);

    const blind = await call('guardar_artefacto', { projeto: 'https://github.com/impakta/citypass', caminho: 'yourlab/project.md', conteudo: 'new' });
    assert.equal(blind.isError, true);
    assert.match(blind.content[0].text, /sha/);
    assert.equal(saved.length, 0, 'nothing written without the sha');

    const ok = await call('guardar_artefacto', { projeto: 'City Pass', caminho: 'yourlab/project.md', conteudo: 'new', sha: 'abc' });
    assert.deepEqual(saved, [{ path: 'yourlab/project.md', content: 'new', previousSha: 'abc' }]);
    assert.equal(ok.data.task, 'witem_1');
    assert.equal(ok.data.next, 'verificar');
  } finally {
    server.close();
  }
});
