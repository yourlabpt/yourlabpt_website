/**
 * The numbers of the way of working (plan I8): read from the tasks, their Changes and
 * decisions, the AI cost on each task, and the checks that refused a write.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { measure, sentence } = require('../lib/measures');
const { recordAiRun } = require('../lib/ai-runs');
const workItems = require('../lib/work-items');

const task = (id, change, decisions = [], extra = {}) => workItems.normalizeWorkItem({
  id, title: id, status: 'completed', createdAt: '2026-12-14T08:00:00Z', change,
  updates: decisions.map((decision, index) => ({ id: `u${id}${index}`, decision: { proposal: `d${index}`, changedBy: 'agent', ...decision } })),
  ...extra,
});

test('changes, rounds, time to merge, AI decisions, cost and overrides, in numbers and one sentence', () => {
  const tasks = [
    task('a', { branch: 'yourlab/t-a', status: 'merged', round: 1, origin: 'deepinfra', closedAt: '2026-12-14T10:00:00Z' }, [{ kind: 'design', status: 'accepted' }, { kind: 'dependencies', status: 'accepted' }], { aiCostUsd: 0.03 }),
    task('b', { branch: 'yourlab/t-b', status: 'merged', round: 3, origin: 'mcp', closedAt: '2026-12-14T14:00:00Z' }, [{ kind: 'design', status: 'rejected' }], { aiCostUsd: 0.05 }),
    task('c', { branch: 'yourlab/t-c', status: 'rejected', round: 1, origin: 'deepinfra' }, [{ kind: 'structure', status: 'proposed' }]),
    task('d', null, [{ proposal: 'Construir antes', changedBy: 'human', status: 'accepted', gateOverride: true }]),
  ];
  const numbers = measure({ tasks, snapshot: { decisions: [{ status: 'accepted' }, { status: 'proposed' }] }, refusals: { secrets: 1, boundary: 4 } });
  assert.deepEqual(numbers.changes, { total: 3, open: 0, merged: 2, rejected: 1, roundsPerMerge: 2, byOrigin: { deepinfra: 2, mcp: 1 }, hoursToMerge: 4 });
  assert.deepEqual([numbers.decisions.total, numbers.decisions.accepted, numbers.decisions.rejected, numbers.decisions.waiting, numbers.decisions.acceptedShare], [4, 2, 1, 1, 0.67]);
  assert.deepEqual(numbers.decisions.byKind.design, { accepted: 1, rejected: 1, proposed: 0 });
  assert.deepEqual(numbers.adrs, { proposed: 1, accepted: 1, rejected: 0, superseded: 0 });
  assert.equal(numbers.gateOverrides, 1);
  assert.deepEqual(numbers.refusals, [{ id: 'boundary', count: 4 }, { id: 'secrets', count: 1 }]);
  assert.deepEqual(numbers.cost, { totalUsd: 0.08, perMergedUsd: 0.04 });
  assert.equal(sentence(numbers), '2 alterações juntadas, 1 rejeitada, 2 rondas em média · da tarefa ao juntar: 4 h (mediana) · decisões da IA aceites: 67% de 3 · custo de IA por alteração juntada: 0,04 $ · 1 tarefa construída antes de estar pronto · verificação que mais recusou: boundary (4)');
  assert.equal(sentence(measure({ tasks: [] })), '');
});

test('each AI call adds its cost to the task it was for', async () => {
  const store = { projects: [{ id: 'p1', workItems: [workItems.normalizeWorkItem({ id: 'witem_1', title: 't', status: 'ready' })] }] };
  const deps = { updateStore: async (fn) => fn(store), appendActivity: () => {} };
  await recordAiRun(deps, 'p1', 'u1', { title: 'Resolver', taskId: 'witem_1', outcome: { costUsd: 0.012, result: {} } });
  await recordAiRun(deps, 'p1', 'u1', { title: 'Resolver', taskId: 'witem_1', outcome: { costUsd: 0.008, result: {} } });
  assert.equal(Math.round(workItems.getWorkItems(store.projects[0])[0].aiCostUsd * 1000) / 1000, 0.02);
  await recordAiRun(deps, 'p1', 'u1', { title: 'Outro', outcome: { costUsd: 0.5, result: {} } });
  assert.equal(workItems.getWorkItems(store.projects[0]).find((entry) => entry.title.startsWith('IA: Outro')).aiCostUsd, 0.5);
});
