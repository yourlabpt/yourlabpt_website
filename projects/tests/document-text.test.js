/** The text of a pasted document must survive a reload and a change of title. */
const { it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const blobStore = require('../lib/blob-store');
const { normalizeProjectDocument } = require('../lib/phase-content');

const writeJson = async (file, value) => { await fs.mkdir(path.dirname(file), { recursive: true }); await fs.writeFile(file, JSON.stringify(value)); };

it('o texto de um documento lê-se depois de guardado, mesmo que a marca se tenha perdido', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'doc-'));
  const doc = normalizeProjectDocument({ id: 'doc_1', title: 'Notas', contentMarkdown: 'avisar ao fim de duas horas' });
  await blobStore.externalizeDocument(doc, 'prj_1', dir, writeJson);
  const relido = normalizeProjectDocument(doc);
  assert.equal(relido.hasContent, true);
  assert.match((await blobStore.hydrateDocument(relido, 'prj_1', dir)).contentMarkdown, /duas horas/);
  assert.match((await blobStore.hydrateDocument({ id: 'doc_1' }, 'prj_1', dir)).contentMarkdown, /duas horas/);
  await fs.rm(dir, { recursive: true });
});
