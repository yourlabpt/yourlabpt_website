/** A first proposal carries YourLab's own terms: 35/35/30 and the stated promises. */
const test = require('node:test');
const assert = require('node:assert/strict');

const proposals = require('../lib/proposal-generator');

test('a new project proposes 35/35/30 with the default notes and exclusions', () => {
  const config = proposals.buildProposalConfigDefaults({ name: 'X', phases: [{ name: 'Primeira versão' }] });
  config.phases = config.phases.map((phase) => ({ ...phase, amount: 1000 }));
  const { milestones } = proposals.computePaymentMilestones(config);
  assert.deepEqual(milestones.map((m) => m.percent), [35, 35, 30]);
  assert.ok(config.notes.some((note) => note.includes('três rondas')));
  assert.ok(config.exclusions.length > 0);
});

test('terms a project already has are kept', () => {
  const config = proposals.buildProposalConfigDefaults({ name: 'X', commercialTerms: { notes: ['Só esta'], exclusions: ['Nada'] } });
  assert.deepEqual(config.notes, ['Só esta']);
  assert.deepEqual(config.exclusions, ['Nada']);
});
