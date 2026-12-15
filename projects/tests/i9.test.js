/**
 * Plan I9: the C4 review of architecture diagrams, and the monthly AI budget per project.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const format = require('../lib/workspace-format');
const fitness = require('../lib/fitness');
const ArchifyDiagram = require('../public/archify-diagram');
const { createPackRunner } = require('../lib/prompt-packs');
const promptRegistry = require('../lib/prompt-registry');
const { measure, sentence } = require('../lib/measures');

test('C4 review: legend, names, labelled arrows, and technology on a container diagram', async () => {
  const clean = ArchifyDiagram.template('architecture', 'Contentores');
  assert.equal(format.readWorkspace([{ path: 'yourlab/diagrams/contentores.json', content: clean }]).findings.filter((f) => f.message.startsWith('C4:')).length, 0);

  const diagram = JSON.parse(clean);
  diagram.meta.legend = { mode: 'hidden' };
  diagram.connections[0].label = '';
  diagram.connections[1].label = 'pede dados';
  diagram.components[2].sublabel = '';
  const content = JSON.stringify(diagram, null, 2);
  const findings = format.readWorkspace([{ path: 'yourlab/diagrams/contentores.json', content }]).findings.filter((f) => f.message.startsWith('C4:'));
  assert.deepEqual(findings.map((f) => f.message.replace(/^C4: /, '').split(':')[0]), [
    'a legenda está escondida', '«API»', 'a seta utilizador → web não diz para quê (label).', 'a seta web → api («pede dados»)',
  ]);
  assert.ok(findings.every((f) => f.level === 'warning' && f.line > 0));
  // Only container diagrams are asked for technology; a context diagram is not.
  const context = JSON.stringify({ ...diagram, meta: { ...diagram.meta, title: 'Contexto', legend: undefined } }, null, 2);
  assert.deepEqual(format.readWorkspace([{ path: 'yourlab/diagrams/contexto.json', content: context }]).findings.filter((f) => f.message.startsWith('C4:')).map((f) => f.message), ['C4: a seta utilizador → web não diz para quê (label).']);

  const report = await fitness.checkChange({ files: [{ path: 'yourlab/diagrams/contentores.json', content }] });
  assert.deepEqual([report.errors, report.results.filter((r) => r.id === 'c4').length], [0, 4]);
});

test('the monthly AI budget stops calls once spent; time and tokens are recorded', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-'));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  let calls = 0;
  const complete = async () => { calls += 1; return { text: JSON.stringify({ items: [] }), usage: { prompt_tokens: 900, completion_tokens: 100 }, costUsd: 0.6, model: 'm' }; };
  const runPack = createPackRunner({ dataDir, complete, capOf: async () => 1 });
  const context = { projectId: 'p1', snapshot: { initialized: true, phases: [], requirements: [], diagrams: [], workflows: [], mockup: { screens: [] } }, input: {} };

  const first = await runPack('impact', { ...context, input: { path: 'yourlab/project.md', diff: '+x' } });
  assert.equal(first.error, undefined, first.error);
  assert.deepEqual([first.tokens, typeof first.seconds], [1000, 'number']);
  await runPack('impact', { ...context, input: { path: 'yourlab/project.md', diff: '+y' } });
  assert.equal(calls, 2);
  assert.equal(Math.round(await promptRegistry.spentThisMonth(dataDir, 'p1') * 100) / 100, 1.2);
  const runs = (await promptRegistry.read(dataDir)).runs;
  assert.deepEqual([runs[0].tokens, runs[0].projectId], [1000, 'p1']);

  const third = await runPack('impact', { ...context, input: { path: 'yourlab/project.md', diff: '+z' } });
  assert.deepEqual([third.status, third.capReached, calls], [402, true, 2]);
  assert.match(third.error, /já gastou 1,20 \$ em IA este mês; o limite é 1 \$/);
  // Another project, or no budget, is not stopped.
  assert.equal((await createPackRunner({ dataDir, complete, capOf: async () => 0 })('impact', { ...context, input: { path: 'yourlab/project.md', diff: '+w' } })).error, undefined);

  const numbers = measure({ tasks: [] });
  numbers.month = { spentUsd: 1.2, capUsd: 1 };
  assert.equal(sentence(numbers), 'IA este mês: 1,20 $ de 1,00 $');
});
