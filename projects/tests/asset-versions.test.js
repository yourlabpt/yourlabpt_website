/** A changed script gets a new address, so no browser or CDN keeps the old one after a deploy. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { versioned } = require('../lib/asset-versions');

test('each static script is addressed by its own change time; a missing file keeps its address', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assets-'));
  fs.writeFileSync(path.join(dir, 'a.js'), '1');
  const html = '<script src="/projects/static/a.js?v=8"></script><link href="/projects/static/gone.css?v=3">';
  const first = versioned(html, dir);
  assert.match(first, /a\.js\?v=[0-9a-z]+"/);
  assert.notEqual(first.match(/a\.js\?v=([0-9a-z]+)/)[1], '8');
  assert.match(first, /gone\.css\?v=3/);
  fs.utimesSync(path.join(dir, 'a.js'), new Date(), new Date(Date.now() + 60000));
  assert.notEqual(versioned(html, dir), first, 'changing the file changes its address');
});

test('the real page has every script under /projects/static, so all of them are stamped', () => {
  const dir = path.join(__dirname, '..', 'public');
  const out = versioned(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'), dir);
  assert.equal(/\/projects\/static\/[\w./-]+\.(js|css)\?v=\d{1,3}"/.test(out), false, 'no hand-written version left');
});
