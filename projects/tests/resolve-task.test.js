/** «Resolver com IA» keeps only artefacts and code inside the task's linked folders. */
const test = require('node:test');
const assert = require('node:assert/strict');

const { PACKS, buildInstructions } = require('../lib/prompt-packs');
const { buildScope } = require('../lib/agent-code-commit');
const workItems = require('../lib/work-items');

const pack = PACKS.resolve_task;

test('artefacts are kept, code only inside the scope, the rest dropped', () => {
  const scope = buildScope({ modulePaths: ['src/bookings'] });
  const { result, dropped } = pack.validate({
    files: [
      { path: 'yourlab/diagrams/fluxo.mmd', content: 'flowchart LR\n  A-->B' },
      { path: 'src/bookings/create.js', content: 'module.exports = 1;' },
      { path: 'src/payments/pay.js', content: 'x' },
      { path: 'package.json', content: '{}' },
      { path: '../etc/passwd', content: 'x' },
    ],
    summary: 'Feito.',
  }, { scope });
  assert.deepEqual(result.files.map((file) => file.path), ['yourlab/diagrams/fluxo.mmd', 'src/bookings/create.js']);
  assert.equal(dropped, 3);
});

test('without linked code only artefacts pass', () => {
  const { result } = pack.validate({ files: [{ path: 'src/a.js', content: 'x' }, { path: 'yourlab/project.md', content: '---\nname: x\n---' }] }, { scope: null });
  assert.deepEqual(result.files.map((file) => file.path), ['yourlab/project.md']);
});

test('the prompt carries the task and the files it points to', () => {
  const prompt = buildInstructions('resolve_task', {
    task: { title: 'Acrescentar o passo de pagamento', descriptionMarkdown: 'Depois da reserva.' },
    artefacts: [{ path: 'yourlab/diagrams/fluxo.mmd', content: 'flowchart LR' }],
    snapshot: { initialized: true },
  });
  assert.match(prompt, /Acrescentar o passo de pagamento/);
  assert.match(prompt, /### yourlab\/diagrams\/fluxo\.mmd/);
  assert.match(prompt, /Pode escrever só nos artefactos/);
});

test('open tasks from the retired local runtime read as cancelled', () => {
  assert.equal(workItems.normalizeWorkItem({ id: 'a', title: 't', origin: 'agent', agentRequestId: 'areq_1', status: 'in_progress', createdAt: '2026-07-16T10:00:00Z' }).status, 'cancelled');
  assert.equal(workItems.normalizeWorkItem({ id: 'd', title: 't', origin: 'agent', agentRequestId: 'areq_2', status: 'in_progress', createdAt: '2026-12-09T10:00:00Z' }).status, 'in_progress');
  assert.equal(workItems.normalizeWorkItem({ id: 'b', title: 't', origin: 'agent', agentRequestId: 'areq_1', status: 'completed' }).status, 'completed');
  assert.equal(workItems.normalizeWorkItem({ id: 'c', title: 't', origin: 'platform', status: 'in_progress' }).status, 'in_progress');
});
