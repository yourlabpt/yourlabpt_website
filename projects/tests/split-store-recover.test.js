/** A project file the index forgot (a deploy reset the tracked index) comes back on load. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { createSplitStoreLayer } = require('../lib/split-store');

test('project files missing from the index are put back', async () => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'split-recover-'));
  fs.mkdirSync(path.join(dataDir, 'projects'));
  const write = (file, value) => fs.writeFileSync(path.join(dataDir, file), JSON.stringify(value));
  write('projects/prj_a.json', { id: 'prj_a', name: 'Antigo', repository: { fullName: 'yourlabpt/antigo' } });
  write('projects/prj_b.json', { id: 'prj_b', name: 'Feito no servidor' });
  write('projects/prj_b.json.pre-hybrid.bak', { id: 'prj_x', name: 'Backup' });
  write('store-index.json', { version: 1, meta: {}, users: [], activity: [], projects: [{ id: 'prj_a', name: 'Antigo' }] });

  const layer = createSplitStoreLayer({
    dataDir,
    storePath: path.join(dataDir, 'store.json'),
    readJson: async (file) => JSON.parse(fs.readFileSync(file, 'utf8')),
    writeJson: async (file, value) => fs.writeFileSync(file, JSON.stringify(value)),
    withStoreLock: (fn) => fn(),
    nowIso: () => '2026-12-08T00:00:00.000Z',
  });
  const idx = await layer.loadIndex();
  assert.deepEqual(idx.projects.map((p) => p.name), ['Antigo', 'Feito no servidor']);
  assert.equal(idx.projects[0].repositoryFullName, 'yourlabpt/antigo');
  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'store-index.json'), 'utf8'));
  assert.equal(saved.projects.length, 2);
  fs.rmSync(dataDir, { recursive: true, force: true });
});
