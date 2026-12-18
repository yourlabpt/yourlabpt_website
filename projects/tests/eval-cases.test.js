const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { skillOf, candidatesOf, caseFiles } = require('../lib/eval-cases');

test('review reasons become candidates, by the skill the work touched, repeats counted', () => {
  const project = { workItems: [
    { id: 'witem_a', title: 'Diagrama', runs: [{ at: 'x' }], change: { paths: ['yourlab/diagrams/a.json', 'src/a.js'], status: 'open' },
      updates: [{ bodyMarkdown: 'Alteração pedida (depois da ronda 1): Faltam as legendas nas ligações.', createdAt: '2026-12-18T10:00:00Z' }, { bodyMarkdown: 'O Claude leu a tarefa.' }] },
    { id: 'witem_b', title: 'Código', runs: [{ at: 'x' }], change: { paths: ['src/b.js'], status: 'rejected', reason: 'faltam as legendas nas ligações', closedAt: '2026-12-18T11:00:00Z' }, updates: [] },
    { id: 'witem_c', title: 'Sem Claude', change: { paths: [], status: 'rejected', reason: 'x', origin: 'deepinfra' }, updates: [] },
  ] };
  const list = candidatesOf(project);
  assert.deepEqual(list.map((entry) => [entry.taskId, entry.kind, entry.skill, entry.repeats]), [['witem_b', 'rejeição', 'yourlab-build', 2], ['witem_a', 'alteração', 'yourlab-diagram', 2]]);
  assert.equal(list[1].reason, 'Faltam as legendas nas ligações.');
  assert.equal(skillOf(['openspec/specs/x/spec.md', 'openspec/specs/y/spec.md', 'yourlab/phases/01-a.md']), 'yourlab-spec');
});

test('a case is the task, the files it started from, and the reason for the judge; its scaffold builds the repository', () => {
  const made = caseFiles({
    task: { id: 'witem_1234567', title: 'Fluxo de cancelamento', description: 'D', mayWriteIn: ['src'], artefacts: ['yourlab/diagrams/a.json'] },
    candidate: { skill: 'yourlab-diagram', kind: 'alteração', reason: 'Faltam as legendas.' },
    files: [{ path: 'yourlab/diagrams/a.json', content: '{"x": 1}\n' }, { path: 'src/a.js', content: "module.exports = 'it''s';\n" }],
  });
  assert.equal(made.dir, 'evals/yourlab-diagram/fluxo-de-cancelamento-123456');
  assert.deepEqual(made.files.map((file) => file.path.slice(made.dir.length + 1)), ['case.yaml', 'prompt.md', 'scaffold.sh', 'graders/no-session.md', 'graders/review.md']);
  assert.match(made.files.find((file) => file.path.endsWith('review.md')).content, /> Faltam as legendas\./);
  assert.match(made.files.find((file) => file.path.endsWith('prompt.md')).content, /"mayWriteIn": \[\n\s+"src"/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'case-'));
  try {
    fs.writeFileSync(path.join(dir, 'scaffold.sh'), made.files.find((file) => file.path.endsWith('scaffold.sh')).content);
    execFileSync('bash', ['scaffold.sh'], { cwd: dir });
    assert.equal(fs.readFileSync(path.join(dir, 'src/a.js'), 'utf8'), "module.exports = 'it''s';\n");
    assert.equal(fs.readFileSync(path.join(dir, 'yourlab/diagrams/a.json'), 'utf8'), '{"x": 1}\n');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
