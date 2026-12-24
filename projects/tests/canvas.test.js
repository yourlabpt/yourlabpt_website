/**
 * The canvas: yourlab/canvas.md reads back what was written, a box shows its artefacts when
 * nobody wrote it, what is missing comes from the gate and never from the text, and a change
 * to the code reaches the right boxes.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const format = require('../lib/workspace-format');
const model = require('../public/nova/canvas-model');
const { impactMap, readImpact } = require('../lib/canvas-impact');
const { buildCodeIndex } = require('../lib/code-outline');
const { createLocalReader } = require('../lib/workspace-sync');
const skills = require('../lib/yourlab-skills');

const CANVAS = `# Canvas

## Caso de negócio
O tempo do dono fica para o negócio.

Porque o dono não tem tempo.
E a noite é curta.

### Vender o objectivo
Os produtos mudam.
- Facto: há quatro objectivos.
- Facto: cada um tem uma ferramenta.
- Decisão: uma funcionalidade, um objectivo.
- Em aberto: quantas horas?

## Desafios e riscos
Um só servidor.
`;

const drawing = (title, components, connections = []) => JSON.stringify({ schema_version: 1, diagram_type: 'architecture', meta: { title }, components, connections });
const part = (id, label, folder) => ({ id, type: 'backend', label, ...(folder ? { sources: [{ path: folder }] } : {}) });
const adr = (n, topic, status, checks = '') => ({ path: `yourlab/decisions/000${n}-${topic}.md`, content: `---\nstatus: ${status}\nkind: estrutura\ntopic: ${topic}\n${status === 'aceite' ? 'approved_by: Tulio\n' : ''}---\n\n# ${n}. Sobre ${topic}\n\n## Contexto\nPrecisamos disto.\n\n## Decisão\nVamos fazer ${topic}. Assim fica.\n${checks}` });

const FILES = [
  { path: 'yourlab/project.md', content: '---\nname: Loja\nclient: X\ntype: ideia\nstage: requirements\n---\n\n## Propósito\nVender flores. A loja abre cedo.\n\n## Contexto\nDuas pessoas. Pouco dinheiro.\n\n## Riscos\n- A net falha.\n' },
  { path: 'yourlab/questions.md', content: '## Há entregas?\n- Para: cliente\n- Estado: aberta\n' },
  { path: 'yourlab/diagrams/contexto.json', content: drawing('Contexto', [part('dono', 'Dono'), part('loja', 'Loja', 'src'), part('banco', 'Banco')], [{ from: 'dono', to: 'loja', label: 'gere' }, { from: 'loja', to: 'banco', label: 'cobra' }]) },
  { path: 'yourlab/diagrams/componentes.json', content: drawing('Componentes', [part('a', 'Agenda', 'src/agenda'), part('p', 'Pagamentos', 'src/pagamentos'), part('n', 'Núcleo', 'src/nucleo')]) },
  { path: 'yourlab/workflows/marcar.md', content: '# Marcar\n- Código: src/agenda\n1. Escolher.\n2. Confirmar.\n' },
  adr(1, 'estilo', 'proposta'), adr(2, 'entrega', 'aceite'),
];
const snapshot = (extra = []) => format.readWorkspace([...FILES, ...extra]);

test('canvas.md reads into boxes: the idea, why it matters, the choices', () => {
  const snap = snapshot([{ path: model.FILE, content: CANVAS }]);
  const box = snap.canvas.blocks.case;
  assert.equal(box.say, 'O tempo do dono fica para o negócio.');
  assert.equal(box.mean, 'Porque o dono não tem tempo. E a noite é curta.');
  assert.deepEqual(box.cards, [{ title: 'Vender o objectivo', why: 'Os produtos mudam.', facts: ['há quatro objectivos.', 'cada um tem uma ferramenta.'], decision: 'uma funcionalidade, um objectivo.', open: 'quantas horas?' }]);
  assert.deepEqual(snap.findings.filter((entry) => entry.file === model.FILE), []);
  assert.equal(format.isWritablePath(model.FILE), true);
  assert.equal(format.pieceOf(model.FILE, CANVAS).kind, 'canvas');
});

test('a section that is no box, or twice, is reported with its line', () => {
  const { findings } = snapshot([{ path: model.FILE, content: '# Canvas\n\n## Marketing\nx\n\n## Partes\na\n\n## Partes\nb\n' }]);
  const own = findings.filter((entry) => entry.file === model.FILE);
  assert.deepEqual(own.map((entry) => entry.line), [3, 9]);
  assert.match(own[0].message, /não é uma caixa/);
});

test('editing one box leaves the others as they were, and keeps the canvas order', () => {
  const edited = model.withBody(CANVAS, 'case', 'Outra frase.\n\n## Um título solto\ntexto');
  assert.equal(model.bodyOf(edited, 'risk'), 'Um só servidor.');
  assert.match(model.bodyOf(edited, 'case'), /^Outra frase\.\n\n### Um título solto/, 'a ## inside a box cannot cut the file');
  const added = model.withBody(CANVAS, 'qual', 'Primeiro, certo.');
  assert.ok(added.indexOf('## Caso') < added.indexOf('## Metas') && added.indexOf('## Metas') < added.indexOf('## Desafios'));
  assert.equal(model.bodyOf(added, 'case'), model.bodyOf(CANVAS, 'case'));
  assert.equal(model.withBody('', 'case', 'Só isto.'), '# Canvas\n\n## Caso de negócio\n\nSó isto.\n');
  assert.equal(model.bodyOf(model.withBody(CANVAS, 'case', ''), 'case'), '', 'empty removes the box');
  for (const block of model.BLOCKS) assert.equal(model.bodyOf(model.withBody(CANVAS, block.id, 'a\n\nb'), block.id), 'a\n\nb', block.id);
});

test('without canvas.md a box says what its artefacts say', () => {
  const snap = snapshot();
  assert.equal(model.block(snap, 'case').say, 'Vender flores.');
  assert.equal(model.block(snap, 'org').mean, 'Pouco dinheiro.');
  assert.deepEqual(model.flowOf(snap).into, ['Dono']);
  assert.deepEqual(model.flowOf(snap).out, ['Banco']);
  assert.equal(model.block(snap, 'arch').cards[0].open, 'Proposta: falta aceitá-la ou rejeitá-la.');
  assert.deepEqual(model.block(snap, 'runtime').cards[0].facts, ['Escolher.', 'Confirmar.']);
  for (const entry of model.BLOCKS) { model.block(null, entry.id); model.block(format.readWorkspace([]), entry.id); }
});

test('what is missing is read from the gate: a text cannot say a thing is decided', () => {
  const snap = snapshot([{ path: model.FILE, content: `${CANVAS}\n## Metas de qualidade\nTudo aprovado.\n` }]);
  const state = Object.fromEntries(model.gate(snap).map((item) => [item.id, item.state]));
  assert.equal(state.B1, 'write');
  assert.equal(state.B3, 'write', 'project.md is approved whole: Contexto waits for the missing sections');
  assert.equal(state.B4, 'approve');
  assert.equal(state.B5, 'approve');
  assert.equal(state.B11, 'ok');
  assert.ok(model.gapsOf(snap, 'qual').some((gap) => /Características|características/.test(gap.text)));
});

test('every decision of the gate and every kind of file has a box', () => {
  assert.deepEqual(model.gate(snapshot()).filter((item) => !model.by(item.block)), []);
  for (const file of ['yourlab/project.md', 'yourlab/questions.md', 'yourlab/database.md', 'yourlab/ideas.md', 'yourlab/phases/01-a.md', 'yourlab/workflows/a.md', 'yourlab/mockup/index.html', 'yourlab/diagrams/a.json', 'yourlab/decisions/0001-a.md', 'openspec/specs/a/spec.md']) {
    const place = model.placeOf(file, snapshot());
    assert.ok(model.by(place.block) && place.boxes.every((id) => model.by(id)?.box), file);
  }
});

test('the prompts carry the gaps, the files and the rule that only a person approves', () => {
  const snap = snapshot();
  assert.match(model.fixPrompt(snap, 'arch', 'Loja'), /Estilo e contentores[\s\S]*0001-estilo\.md[\s\S]*Não aproves nada/);
  assert.match(model.writePrompt('Loja', 'risk'), /«Desafios e riscos» em yourlab\/canvas\.md/);
});

/* ------------------------------------------------------------ impact */

function repository() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'canvas-'));
  const write = (file, content) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), content); };
  const git = (...args) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8' });
  for (const file of FILES) write(file.path, file.content);
  write('src/nucleo/base.js', 'module.exports = 1;\n');
  write('src/agenda/index.js', "const base = require('../nucleo/base');\nmodule.exports = base;\n");
  write('src/pagamentos/index.js', "const agenda = require('../agenda');\nmodule.exports = agenda;\n");
  write('tests/agenda.test.js', "require('../src/agenda');\n");
  git('init', '-q'); git('add', '-A'); git('commit', '-qm', 'tudo');
  return { root, write, git };
}
const mapOf = async (root, options = {}) => { const reader = createLocalReader(root); return readImpact({ snapshot: snapshot(), index: await buildCodeIndex(reader), root, ...options }); };

test('a part knows who uses it, which tests reach it and which boxes describe it', async () => {
  const { root } = repository();
  const map = await mapOf(root);
  const agenda = map.parts.find((entry) => entry.name === 'Agenda');
  assert.deepEqual(agenda.reaches, ['Pagamentos']);
  assert.equal(agenda.tests, 1);
  assert.deepEqual(agenda.boxes.func, ['yourlab/workflows/marcar.md']);
  const effect = model.effectOf(map, 'part:Agenda');
  assert.equal(effect.level, 'medium');
  assert.match(model.impactPrompt(effect, 'Loja'), /marcar\.md \(Visão funcional\)[\s\S]*Pagamentos/);
  assert.equal(model.effectOf(map, 'part:Não existe'), null);
});

test('a change waits for its documents until one is corrected, there or later', async () => {
  const { root, write, git } = repository();
  write('src/agenda/index.js', "const base = require('../nucleo/base');\nmodule.exports = base + 1;\n");
  git('commit', '-qam', 'muda a agenda');
  let map = await mapOf(root);
  let change = map.changes[0];
  assert.equal(change.title, 'muda a agenda');
  assert.equal(change.level, 'medium');
  assert.deepEqual(change.boxes.func.check, ['yourlab/workflows/marcar.md']);
  assert.ok(model.effectOf(map, `edit:${change.id}`));

  write('yourlab/workflows/marcar.md', '# Marcar\n- Código: src/agenda\n1. Escolher.\n');
  map = await mapOf(root);
  assert.equal(map.changes[0].id, 'now', 'what is not committed comes first');
  assert.equal(map.changes[0].boxes.func.updated, 1);
  assert.equal(map.changes[1].boxes.func, undefined, 'corrected later: it no longer waits');

  const id = map.changes[1].id;
  change = (await mapOf(root, { broken: [{ level: 'error', file: 'src/agenda/index.js', message: 'usa o que o ADR 0003 proíbe.' }] })).changes.find((entry) => entry.id === id);
  assert.equal(change.level, 'stop');
});

test('a folder that holds a quarter of the code says nothing about one file', () => {
  const files = Array.from({ length: 60 }, (_, at) => ({ path: `src/m${at % 6}/f${at}.js`, imports: [], test: false }));
  const snap = format.readWorkspace([{ path: 'yourlab/diagrams/partes.json', content: drawing('Partes', [part('t', 'Tudo', 'src'), part('m', 'Módulo', 'src/m1')]) }]);
  assert.deepEqual(impactMap({ snapshot: snap, index: { files } }).parts.map((entry) => entry.name), ['Módulo']);
  const none = impactMap({ snapshot: format.readWorkspace([]), index: null });
  assert.equal(none.linked, false);
  assert.deepEqual(none.parts, []);
});

test('yourlab.js impact: what is new and not in git yet, and the part a path belongs to', async () => {
  const { effectsOf, impact, printImpact } = require('../bin/yourlab');
  const { root, write } = repository();
  write('src/agenda/nova.js', 'module.exports = 2;\n');
  const map = await impact(root);
  const [now] = effectsOf(map);
  assert.equal(now.id, 'now', 'a new file counts before it is added to git');
  assert.match(printImpact(map, [now]), /Impacto: MÉDIO[\s\S]*Visão funcional: yourlab\/workflows\/marcar\.md/);
  assert.deepEqual(effectsOf(map, './src/agenda/nova.js').map((entry) => entry.name), ['Agenda']);
  assert.deepEqual(effectsOf(map, 'src').map((entry) => entry.name).sort(), ['Agenda', 'Núcleo', 'Pagamentos']);
  assert.deepEqual(effectsOf(map, 'docs'), []);
});

test('the guide and the skills know the canvas', () => {
  assert.match(format.guide(), /## canvas\.md/);
  for (const block of model.BLOCKS) assert.ok(format.guide().includes(`\`${block.name}\``), `GUIDE.md does not name ${block.name}`);
  assert.equal(skills.skillOfPath(model.FILE), 'yourlab-canvas');
  const sample = format.guide().split('## canvas.md')[1].match(/```markdown\n([\s\S]*?)```/)[1];
  assert.equal(model.parse(sample).blocks.case.cards[0].facts.length, 1);
});

test('a box says what the pages hold when canvas.md does not say it', () => {
  const own = { say: 'Marcar sem telefonar.', cards: [{ title: 'Para quem', facts: [] }], gaps: [{ text: 'Falta responder: Quem paga?', kind: 'answer' }] };
  const box = model.block({}, 'case', own);
  assert.equal(box.say, 'Marcar sem telefonar.');
  assert.equal(box.cards.at(-1).title, 'Para quem');
  assert.equal(box.gaps[0].kind, 'answer');
  assert.equal(model.block({}, 'case').say, '');
});

test('the pieces of the Desenho are the parts, when they say where their code is', () => {
  const index = { files: [{ path: 'src/agenda/a.js', imports: [] }, { path: 'src/api/b.js', imports: [{ to: 0 }] }] };
  const map = impactMap({ snapshot: {}, index, blocks: [{ name: 'Agenda', folders: ['src/agenda'] }, { name: 'API', folders: ['src/api'] }] });
  assert.deepEqual(map.parts.map((p) => p.name).sort(), ['API', 'Agenda']);
  assert.deepEqual(map.parts.find((p) => p.name === 'Agenda').reaches, ['API']);
});

test('a change asked from a box: the words come back, and only that box changes', () => {
  const snap = snapshot([{ path: model.FILE, content: CANVAS }]);
  const text = model.changePrompt(snap, 'case', 'Loja', 'Mais simples.\n\nSem termos técnicos.');
  assert.equal(model.askedOf(text), 'Mais simples.\n\nSem termos técnicos.');
  assert.equal(model.askedOf('Outra tarefa'), '');
  // It stands alone: what the box says today, and the format, with no GUIDE.md to read.
  assert.match(text, /O tempo do dono fica para o negócio\./);
  assert.match(text, /- Em aberto: <no máximo uma>/);
  assert.match(model.changePrompt(snap, model.ALL, 'Loja', 'Tudo'), /Um só servidor\./);

  // The model also rewrote a box nobody asked about: that part is not taken.
  const answer = CANVAS.replace('O tempo do dono fica para o negócio.', 'O dono ganha tempo.').replace('Um só servidor.', 'Nenhum risco.');
  const kept = model.onlyBox(CANVAS, answer, 'case');
  assert.match(kept, /O dono ganha tempo\./);
  assert.match(kept, /Um só servidor\./);
  assert.deepEqual(model.changedBoxes(CANVAS, kept), ['case']);
  assert.deepEqual(model.changedBoxes(CANVAS, model.onlyBox(CANVAS, answer, model.ALL)), ['case', 'risk']);
  assert.equal(model.onlyBox(CANVAS, '# Canvas\n', 'case'), '');
  assert.match(model.onlyBox('', answer, 'case'), /^# Canvas\n\n## Caso de negócio\n/);
});
