/**
 * The fitness functions (plan I4; bea ch2 p.25): every check passes and fails on purpose,
 * the repository is checked against the accepted ADRs' rules, and `yourlab.js check` says so.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const format = require('../lib/workspace-format');
const fitness = require('../lib/fitness');
const yourlab = require('../bin/yourlab');

const RULE_ADR = (status) => `---\nstatus: ${status}\nkind: estrutura\napproved_by: Rui\n---\n\n# 0003. O domínio não conhece a base de dados\n\n## Decisão\nVamos manter o domínio sem base de dados.\n\n## Conformidade\n- Verificação: boundary src/domain !-> src/db\n- Verificação: exists docs/runbook.md\n- Verificação: manual — revisto no fecho da fase\n`;
const snapshotWith = (status = 'aceite', extra = []) => format.readWorkspace([{ path: 'yourlab/decisions/0003-dominio.md', content: RULE_ADR(status) }, ...extra]);
const ids = (report) => report.results.map((entry) => `${entry.level}:${entry.id}`);

test('only accepted ADRs make rules: boundary and exists; manual lines stay manual', () => {
  assert.deepEqual(fitness.rulesOf(snapshotWith()).map((rule) => [rule.kind, rule.from || rule.path, rule.to || '', rule.source]),
    [['boundary', 'src/domain', 'src/db', 'ADR 0003'], ['exists', 'docs/runbook.md', '', 'ADR 0003']]);
  assert.deepEqual(fitness.rulesOf(snapshotWith('proposta')), []);
});

test('boundary: an import across a forbidden line is an error, with the line it is on', async () => {
  const files = [{ path: 'src/domain/coupon.js', content: "const z = 1;\nconst db = require('../db/pool');\n" }, { path: 'src/domain/coupon.test.js', content: 'test' }];
  const report = await fitness.checkChange({ files, snapshot: snapshotWith() });
  const hit = report.results.find((entry) => entry.id === 'boundary');
  assert.deepEqual([hit.file, hit.line, hit.source], ['src/domain/coupon.js', 2, 'ADR 0003']);
  assert.match(hit.message, /src\/domain não depende de src\/db/);
  // The other way round is allowed, and a proposed ADR binds nothing yet.
  assert.equal((await fitness.checkChange({ files: [{ path: 'src/db/pool.js', content: "require('../domain/coupon')" }], snapshot: snapshotWith() })).errors, 0);
  assert.equal((await fitness.checkChange({ files, snapshot: snapshotWith('proposta') })).errors, 0);
});

test('adr-needed: a package the project does not have is an error unless a dependency decision comes with it', async () => {
  const files = [{ path: 'src/a.js', content: "import { z } from 'zod';\nimport fs from 'node:fs';\nconst path = require('path');\nconst x = require('express');\nimport y from '@scope/lib/deep';\n" }, { path: 'src/a.test.js', content: '' }];
  const packages = new Set(['express']);
  let report = await fitness.checkChange({ files, packages });
  assert.deepEqual(report.results.filter((entry) => entry.id === 'adr-needed').map((entry) => [entry.line, entry.message.match(/«(.+?)»/)[1]]), [[1, 'zod'], [5, '@scope/lib']]);
  report = await fitness.checkChange({ files, packages, decisions: [{ decision: 'Usar zod', kind: 'dependencies' }] });
  assert.equal(report.errors, 0);
  // Already imported before this change, or no package.json to compare with: not this change's decision.
  report = await fitness.checkChange({ files, packages, before: new Map([['src/a.js', "import { z } from 'zod';\nimport y from '@scope/lib';\n"]]) });
  assert.equal(report.errors, 0);
  assert.ok(!(await fitness.checkChange({ files, packages: null })).ran.includes('adr-needed'));
  assert.deepEqual(['zod', '@a/b', '', '', '', ''], ['zod/x', '@a/b/c', 'fs', 'node:crypto', './x', '@/x'].map(fitness.packageOf));
});

test('secrets: a key-shaped string the change adds is an error; one already there is not this change', async () => {
  const content = "const key = 'AKIAABCDEFGHIJKLMNOP';\nconst apiKey = \"0123456789abcdefXYZ\";\nconst ok = process.env.API_KEY;\n";
  const report = await fitness.checkChange({ files: [{ path: 'src/a.js', content }, { path: 'tests/a.test.js', content: '' }] });
  assert.deepEqual(report.results.filter((entry) => entry.id === 'secrets').map((entry) => entry.line), [1, 2]);
  const again = await fitness.checkChange({ files: [{ path: 'src/a.js', content }, { path: 'tests/a.test.js', content: '' }], before: new Map([['src/a.js', content]]) });
  assert.equal(again.errors, 0);
});

test('warnings: size, approved artefacts and accepted ADRs, broken links', async () => {
  const many = Array.from({ length: 9 }, (_, index) => ({ path: `src/f${index}.js`, content: 'x' }));
  assert.deepEqual(ids(await fitness.checkChange({ files: many })), ['warning:size']);
  assert.deepEqual(ids(await fitness.checkChange({ files: many.slice(0, 8) })), []);

  const project = '---\nname: X\ntype: ideia\nstage: idea\n---\n\n## Propósito\nP.\n\n## Sucesso\n- s\n\n## Características\n- A: b — c\n';
  const versions = format.appendVersion('', { file: 'yourlab/project.md', version: 2, sha: format.fileSha(project), commit: 'abc1234', at: '2026-12-14T10:00Z', by: 'Rui', note: '' });
  const snapshot = snapshotWith('aceite', [{ path: 'yourlab/project.md', content: project }, { path: 'yourlab/versions.md', content: versions }]);
  const report = await fitness.checkChange({ files: [{ path: 'yourlab/project.md', content: `${project}\n## Riscos\n- r\n` }, { path: 'yourlab/decisions/0003-dominio.md', content: RULE_ADR('aceite').replace('Vamos manter', 'Vamos deixar') }], snapshot });
  assert.deepEqual(report.results.map((entry) => [entry.id, entry.file, entry.source]), [
    ['fixed', 'yourlab/project.md', 'versions.md'], ['fixed', 'yourlab/decisions/0003-dominio.md', 'ADR 0003'],
  ]);

  const workflow = '# Checkout\n- Código: src/checkout\n1. Pagar.\n';
  const links = await fitness.checkChange({ files: [{ path: 'yourlab/workflows/checkout.md', content: workflow }], exists: async () => false });
  assert.deepEqual(ids(links), ['warning:links']);
  assert.equal((await fitness.checkChange({ files: [{ path: 'yourlab/workflows/checkout.md', content: workflow }, { path: 'src/checkout/index.js', content: 'x' }, { path: 'src/checkout/index.test.js', content: 'y' }], exists: async () => false })).results.length, 0);
});

test('format: an artefact the reader cannot read is an error', async () => {
  const report = await fitness.checkChange({ files: [{ path: 'yourlab/project.md', content: '## Contexto\nsem propósito\n' }] });
  assert.ok(report.results.some((entry) => entry.id === 'format' && entry.level === 'error' && /Propósito/.test(entry.message)));
  assert.match(fitness.refusal(report), /^As verificações recusam esta escrita:\n- yourlab\/project\.md/);
});

function tempRepo(t, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fitness-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  }
  return root;
}

test('the repository is checked against the accepted rules, and yourlab.js check fails on them', async (t) => {
  const root = tempRepo(t, {
    'yourlab/project.md': '---\nname: X\ntype: ideia\nstage: idea\n---\n\n## Propósito\nP.\n',
    'yourlab/decisions/0003-dominio.md': RULE_ADR('aceite'),
    'src/domain/coupon.js': "const db = require('../db/pool');\n",
    'src/db/pool.js': 'module.exports = {};\n',
  });
  const report = await yourlab.check(root);
  assert.deepEqual(report.fitness.results.map((entry) => [entry.id, entry.file, entry.line]),
    [['exists', 'yourlab/decisions/0003-dominio.md', 0], ['boundary', 'src/domain/coupon.js', 1]]);
  assert.equal(report.clean, false);
  assert.match(yourlab.printCheck(report), /Rules of the accepted ADRs, broken \(2\)[\s\S]*docs\/runbook\.md não existe/);

  fs.mkdirSync(path.join(root, 'docs'));
  fs.writeFileSync(path.join(root, 'docs/runbook.md'), '# Runbook\n');
  fs.writeFileSync(path.join(root, 'src/domain/coupon.js'), 'module.exports = {};\n');
  assert.equal((await yourlab.check(root)).fitness.errors, 0);
});
