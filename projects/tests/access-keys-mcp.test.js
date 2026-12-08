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

test('the MCP offers the six task tools', () => {
  assert.deepEqual(TOOLS.map((tool) => tool.name), ['listar_projectos', 'listar_tarefas', 'ler_tarefa', 'ler_ficheiro', 'escrever_ficheiros', 'concluir_tarefa']);
});
