/**
 * What a task shows is its own status — never a retired runtime's — and an AI call that
 * failed leaves its task «Falhou», with why, until a call that works clears it.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const workItems = require('../lib/work-items');
const { recordAiRun } = require('../lib/ai-runs');

test('the task\'s own status wins over a leftover agentStatus', () => {
  const chip = (status, agentStatus = '') => workItems.executionStatusChip({ status, agentStatus }).label;
  assert.equal(chip('completed', 'failed'), 'Concluída');
  assert.equal(chip('cancelled', 'running'), 'Cancelada');
  assert.equal(chip('waiting_review', 'failed'), 'Aguarda revisão');
  assert.equal(chip('in_progress', 'failed'), 'A correr');
  assert.equal(chip('failed'), 'Falhou');
  // Only a task that says nothing more reads the old signal.
  assert.equal(chip('planned', 'failed'), 'Falhou');
  assert.equal(chip('ready', 'running'), 'A correr');
});

test('a failed AI call marks its task Falhou with the reason; the next one that works clears it', async () => {
  const store = { projects: [{ id: 'p1', workItems: [] }] };
  const deps = { updateStore: async (fn) => fn(store), appendActivity: (s, entry) => { (s.activity ||= []).push(entry); } };
  const project = store.projects[0];
  workItems.setWorkItems(project, [workItems.normalizeWorkItem({ id: 't1', title: 'Aplicar', status: 'waiting_review', agentStatus: 'failed' }, { project })]);

  await recordAiRun(deps, 'p1', 'u1', { title: 'Resolver tarefa', taskId: 't1', error: 'DeepInfra respondeu 502.' });
  let task = workItems.findWorkItem(project, 't1');
  assert.equal(task.status, 'failed');
  assert.equal(workItems.executionStatusChip(task).label, 'Falhou');
  assert.match(task.updates.at(-1).bodyMarkdown, /Falhou: DeepInfra respondeu 502/);
  assert.equal(store.activity.at(-1).action, 'ai_run_failed');

  await recordAiRun(deps, 'p1', 'u1', { title: 'Resolver tarefa', taskId: 't1', outcome: { result: { summary: 'ok' } } });
  task = workItems.findWorkItem(project, 't1');
  assert.equal(task.status, 'in_progress');
  assert.equal(task.agentStatus, '');

  // A call with no task of its own gets one that says it failed.
  const id = await recordAiRun(deps, 'p1', 'u1', { title: 'Converter diagrama', target: 'yourlab/diagrams/a.mmd', error: 'cortada' });
  assert.equal(workItems.findWorkItem(project, id).status, 'failed');
});
