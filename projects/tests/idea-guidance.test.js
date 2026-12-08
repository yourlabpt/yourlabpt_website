const test = require('node:test');
const assert = require('node:assert/strict');
const deliveryOs = require('../lib/delivery-os');

test('idea section acceptance survives vision normalization and ignores unknown fields', () => {
  const vision = deliveryOs.normalizeVision({
    mainIdeaMarkdown: 'Uma ideia validada.',
    acceptedSections: ['mainIdeaMarkdown', 'targetUsers', 'unknownField', 'mainIdeaMarkdown'],
  });
  assert.deepEqual(vision.acceptedSections, ['mainIdeaMarkdown', 'targetUsers']);
});

test('stage hints describe augment-first idea workflow and discovery task path', () => {
  assert.match(deliveryOs.STAGE_NEXT_HINT.idea, /Expandir ideia com IA/);
  assert.match(deliveryOs.STAGE_NEXT_HINT.idea, /Idea → Discovery/);
  assert.match(deliveryOs.STAGE_NEXT_HINT.discovery, /Gerar descoberta com IA/);
  assert.match(deliveryOs.STAGE_NEXT_HINT.discovery, /Tarefas/);
});
