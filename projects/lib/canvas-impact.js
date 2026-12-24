/**
 * What a change reaches — code to other parts, to the documents, to the boxes of the canvas.
 *
 * The platform already follows an artefact's edit to the code (workspace-format impactOfEdit)
 * and says which drawings are older than their code (artefact-drift). This is the other way:
 * a file of code changes, and these are the documents that describe it, the parts that import
 * it, the tests that reach it and the decisions it may put in doubt.
 *
 * No AI and nothing guessed: a document is here because it links to the folder (`sources`,
 * «- Código:»), a part because it imports the file. A link means «look here», not «this is
 * wrong» — whether the text still holds is for a person, or Claude, to read.
 * ponytail: one import away, and no HTTP calls or queues; follow them when a miss costs something.
 */
const { linksOf } = require('./artefact-drift');
const gitLocal = require('./git-local');
const ArtefactLine = require('../public/artefact-line');
const { placeOf } = require('../public/nova/canvas-model');

const TEST = /(^|\/)(tests?|__tests__|e2e|spec)\/|\.(test|spec)\.[a-z]+$/i;
const NOT_CODE = /(^|\/)(node_modules|vendor|dist|build|coverage|\.[^/]+)\//;
const CODE = /\.(js|mjs|cjs|ts|tsx|jsx|vue|svelte|py|swift|kt|java|go|dart|rb|php|cs|c|cc|cpp|h|css|html|sql|sh)$/i;
const MAX_LISTED = 40;

const isDoc = (file) => /^(yourlab|openspec)\//.test(file);
const isCode = (file) => CODE.test(file) && !isDoc(file) && !NOT_CODE.test(file) && !TEST.test(file);
const under = (file, folder) => file === folder || file.startsWith(`${folder}/`);
const uniq = (items) => [...new Set(items)];
const some = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/**
 * Pure: the snapshot, the code index (lib/code-outline.js) and the changes in; the map out.
 * `blocks` are the pieces of the Desenho page that say where their code is ({ name, folders }):
 * when they cover more of it than any drawing in the repository, they are the parts.
 */
function impactMap({ snapshot, index, changes = [], broken = [], local = false, blocks = [] }) {
  const files = index?.files || [];
  const sources = files.filter((entry) => !entry.test).map((entry) => entry.path);
  const all = linksOf(snapshot).map((link) => ({ ...link, folder: link.folder.replace(/^\.?\/+|\/+$/g, '') }));
  // A folder that holds a quarter of the code describes everything, so it says nothing about one file.
  const holds = new Map(uniq(all.map((link) => link.folder)).map((folder) => [folder, sources.filter((file) => under(file, folder)).length]));
  const links = all.filter((link) => files.some((entry) => entry.path === link.folder) || holds.get(link.folder) <= Math.max(12, sources.length / 4));

  // The parts are the ones of the drawing that points at the code most often.
  const drawings = {};
  for (const link of links) if (link.id && placeOf(link.artefact, snapshot).block === 'blocks') drawings[link.artefact] = (drawings[link.artefact] || 0) + 1;
  const drawing = Object.keys(drawings).sort((a, b) => drawings[b] - drawings[a])[0] || '';
  const drawn = blocks.flatMap((block) => block.folders.map((folder) => ({ what: block.name, folder })));
  const partLinks = (drawn.length > (drawings[drawing] || 0) ? drawn : links.filter((link) => link.artefact === drawing)).sort((a, b) => b.folder.length - a.folder.length);
  const partOf = (file) => partLinks.find((link) => under(file, link.folder))?.what || file.split('/').slice(0, Math.min(2, file.split('/').length - 1)).join('/') || file;

  const usedBy = new Map();
  files.forEach((entry) => (entry.imports || []).forEach(({ to }) => { const target = files[to]?.path; if (target) usedBy.set(target, [...(usedBy.get(target) || []), entry.path]); }));

  const approved = new Set(ArtefactLine.buildLine(snapshot).steps.flatMap((step) => step.files).filter((entry) => entry.version || entry.label === 'aceite').map((entry) => entry.file));

  /** What a set of code files reaches. */
  function reach(code) {
    const own = new Set(code.map(partOf));
    const users = uniq(code.flatMap((file) => usedBy.get(file) || [])).filter((file) => !code.includes(file));
    return {
      documents: uniq(links.filter((link) => code.some((file) => under(file, link.folder))).map((link) => link.artefact)),
      parts: [...own],
      reaches: uniq(users.filter((file) => !TEST.test(file)).map(partOf)).filter((name) => !own.has(name)),
      tests: users.filter((file) => TEST.test(file)).length,
    };
  }
  const gatesOf = (docs) => uniq(docs.flatMap((doc) => placeOf(doc, snapshot).gates)).sort((a, b) => a.slice(1) - b.slice(1));

  const parts = uniq(partLinks.map((link) => link.what)).map((name) => {
    const paths = partLinks.filter((link) => link.what === name).map((link) => link.folder);
    const { documents, reaches, tests } = reach(sources.filter((file) => paths.some((folder) => under(file, folder))));
    const boxes = {};
    for (const doc of documents) for (const box of placeOf(doc, snapshot).boxes) (boxes[box] ||= []).push(doc);
    return { name, paths: paths.slice(0, 4), reaches, tests, boxes, gates: gatesOf(documents) };
  }).sort((a, b) => a.name.localeCompare(b.name, 'pt'));

  const seen = changes.map((change, at) => {
    const code = change.files.filter(isCode);
    const docs = change.files.filter(isDoc);
    const { documents, parts: own, reaches, tests } = reach(code);
    // A document corrected in the same change, or in a later one, no longer waits.
    const later = new Set(changes.slice(0, at).flatMap((entry) => entry.files));
    const waiting = documents.filter((doc) => !docs.includes(doc) && !later.has(doc));
    const rules = broken.filter((entry) => entry.level === 'error' && code.includes(entry.file));
    const boxes = {};
    const put = (box, what, state) => { const entry = (boxes[box] ||= { check: [], general: [], updated: 0 }); if (state === 'updated') entry.updated += 1; else if (!entry.check.includes(what)) entry.check.push(what); };
    for (const doc of waiting) placeOf(doc, snapshot).boxes.forEach((box) => put(box, doc, 'check'));
    for (const doc of docs) placeOf(doc, snapshot).boxes.forEach((box) => put(box, doc, 'updated'));
    for (const rule of rules) put('arch', `${rule.file}: ${rule.message}`, 'check');

    const why = [];
    rules.forEach((rule) => why.push(['stop', rule.message]));
    waiting.filter((doc) => approved.has(doc)).forEach((doc) => why.push(['high', `${doc} está aprovado e descreve este código.`]));
    docs.filter((doc) => approved.has(doc)).forEach((doc) => why.push(['high', `${doc} estava aprovado: a mudança pede nova aprovação.`]));
    if (reaches.length > 3) why.push(['high', `${reaches.length} outras partes usam este código.`]);
    else if (reaches.length) why.push(['medium', `Também usam este código: ${reaches.join(', ')}.`]);
    if (waiting.length) why.push(['medium', `${some(waiting.length, 'documento ligado não mudou', 'documentos ligados não mudaram')} com o código.`]);
    if (!why.length) why.push(['low', code.length ? 'O que está ligado a este código já foi actualizado, ou nada lhe está ligado.' : 'Não mexe em código que outra coisa descreva.']);
    return {
      id: change.id, at: change.at, title: change.title, level: ['stop', 'high', 'medium', 'low'].find((level) => why.some((entry) => entry[0] === level)),
      why: uniq(why.map((entry) => entry[1])).slice(0, 6), boxes, reaches, parts: own.slice(0, MAX_LISTED), tests, gates: gatesOf([...waiting, ...docs]), code: code.length, docs: docs.length,
    };
  }).filter((change) => change.code + change.docs);

  return { version: 1, readAt: new Date().toISOString(), drawing, linked: links.length > 0 || drawn.length > 0, truncated: Boolean(index?.truncated), local, parts, changes: seen };
}

/** The same, with the recent changes read from the working copy when there is one. */
async function readImpact({ snapshot, index, root = '', broken = [], blocks = [], limit = 12 }) {
  const local = Boolean(root) && gitLocal.isRepo(root);
  return impactMap({ snapshot, index, broken, blocks, local, changes: local ? await gitLocal.recentChanges(root, limit) : [] });
}

module.exports = { impactMap, readImpact };
