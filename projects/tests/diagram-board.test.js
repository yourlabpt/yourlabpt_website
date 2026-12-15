/**
 * The drawing board without a browser: every type is placed and drawn, from its example and
 * from an empty board, and what a hand does (drag, place in a lane, reorder) is written.
 */
const test = require('node:test');
const assert = require('node:assert/strict');

const A = require('../public/archify-diagram');
const E = require('../public/archify-editor');
const L = require('../public/diagram-layout');

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const scene = (text) => L.scene(JSON.parse(text));

test('each of the ten types is drawn, with no part over another', () => {
  for (const type of A.TYPES) {
    const made = scene(A.template(type.id, `Teste <b>${type.label}</b>`));
    assert.ok(made.nodes.length, type.id);
    made.nodes.forEach((a, i) => made.nodes.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${type.id}: ${a.id} × ${b.id}`)));
    const svg = L.svg(made);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity|<b>/, type.id);
  }
  assert.equal(L.scene({ diagram_type: 'pie' }), null);
});

test('an empty board of each type draws, takes a first part and a second, and links them', () => {
  for (const type of A.TYPES) {
    let text = E.edit(A.template(type.id, 'Vazio'), { op: 'clear' });
    assert.equal(scene(text).nodes.length, 0, type.id);
    assert.doesNotMatch(L.svg(scene(text)), /NaN|undefined|Infinity/, type.id);
    text = E.edit(text, { op: 'addPart', label: 'Primeira' });
    text = E.edit(text, { op: 'addPart', label: 'Segunda' });
    const [first, second] = scene(text).nodes;
    if (E.SPEC[type.id].links) {
      text = E.edit(text, { op: 'addLink', from: first.id, to: second.id });
      assert.equal(scene(text).edges.length, 1, type.id);
    }
    assert.deepEqual(E.problems(text), [], type.id);
    assert.equal(scene(text).nodes.length, 2, type.id);
    assert.doesNotMatch(L.svg(scene(text)), /NaN|undefined|Infinity/, type.id);
  }
});

test('a part dragged stays where it was left; one added later finds room; «Arrumar» lets go', () => {
  const start = A.template('architecture', 'X');
  const places = Object.fromEntries(scene(start).nodes.map((node) => [node.id, [node.x, node.y]]));
  const id = Object.keys(places)[0];
  places[id] = [2000, 40];
  let text = E.edit(start, { op: 'positions', value: places });
  const at = scene(text).nodes.find((node) => node.id === id);
  assert.deepEqual([at.x, at.y], [2000, 40]);
  text = E.edit(text, { op: 'addPart', label: 'Fila' });
  const nodes = scene(text).nodes;
  nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${a.id} × ${b.id}`)));
  const tidy = E.edit(text, { op: 'positions', value: null });
  assert.equal(JSON.parse(tidy).meta.canvas, undefined);
  assert.equal(JSON.parse(E.edit(text, { op: 'removePart', id })).meta.canvas.positions[id], undefined);
});

test('a workflow part moves between lanes and columns, a participant changes its place', () => {
  const flow = A.template('workflow', 'X');
  const before = JSON.parse(flow);
  const moved = JSON.parse(E.edit(flow, { op: 'cell', id: before.nodes[0].id, lane: before.lanes.length - 1, col: 3, row: 0 }));
  const part = moved.nodes.find((node) => node.id === before.nodes[0].id);
  assert.deepEqual([part.lane, part.col], [before.lanes.at(-1).id, 3]);
  const sequence = A.template('sequence', 'X');
  const last = JSON.parse(sequence).participants.at(-1).id;
  assert.equal(JSON.parse(E.edit(sequence, { op: 'order', id: last, to: 0 })).participants[0].id, last);
});

test('fields are written as words: type, key and the table they point at', () => {
  const erd = A.template('erd', 'X');
  const id = JSON.parse(erd).entities[0].id;
  const made = JSON.parse(E.edit(erd, { op: 'part', id, field: 'fieldLines', value: 'id integer pk\nvalor decimal(10,2)\ncliente_id integer fk clientes.id' }));
  const [pk, value, fk] = made.entities[0].attributes;
  assert.equal(pk.key, 'pk');
  assert.equal(value.type, 'decimal(10,2)');
  assert.equal(fk.key, 'fk');
});

test('a part just created takes its id from its first name, everywhere it is mentioned', () => {
  let text = A.template('architecture', 'X');
  const from = JSON.parse(text).components[0].id;
  text = E.edit(text, { op: 'positions', value: Object.fromEntries(scene(text).nodes.map((node) => [node.id, [node.x, node.y]])) });
  text = E.edit(text, { op: 'addPart', label: 'Nova parte', at: [500, 500] });
  text = E.edit(text, { op: 'addLink', from, to: 'nova-parte' });
  text = E.edit(text, { op: 'named', id: 'nova-parte', label: 'Fila de emails' });
  const made = JSON.parse(text);
  assert.deepEqual([made.components.at(-1).id, made.components.at(-1).label], ['fila-de-emails', 'Fila de emails']);
  assert.equal(made.connections.at(-1).to, 'fila-de-emails');
  assert.deepEqual(made.meta.canvas.positions['fila-de-emails'], [500, 500]);
  assert.doesNotMatch(text, /nova-parte/);
  assert.equal(JSON.parse(E.edit(text, { op: 'part', id: 'fila-de-emails', field: 'label', value: 'Outra' })).components.at(-1).id, 'fila-de-emails');
});
