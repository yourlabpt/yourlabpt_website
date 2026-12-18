/**
 * The master rule: whatever Claude does, it leaves written in the project. Code, requirements
 * and decisions arrive with their artefacts on the same branch, or the Change cannot be merged.
 *
 * Read from the files, no AI: it says whether the trace is there and points at real code, not
 * whether it is true — that is what the person reviewing is for. Same result shape as
 * lib/fitness.js; every entry has id «trace».
 */
const codeMap = require('./code-map');
const format = require('./workspace-format');
const { linksOf } = require('./artefact-drift');
const { outlineOf } = require('./code-outline');
const archifyDiagram = require('../public/archify-diagram');

const TEST = /(^|\/)(tests?|__tests__|e2e|spec)\/|\.(test|spec)\.[a-z]+$/i;
const isArtefact = (file) => format.isWritablePath(file) || file === format.VERSIONS_PATH || file === format.GUIDE_PATH;
const covers = (folder, file) => { const base = String(folder || '').replace(/^\.?\/+|\/+$/g, ''); return Boolean(base) && (file === base || file.startsWith(`${base}/`)); };

/** The tables the documents know: database.md and the data diagrams. */
function drawnTables(snapshot) {
  const names = new Set((snapshot?.database?.entities || []).map((entity) => entity.name.toLowerCase()));
  for (const diagram of snapshot?.diagrams || []) {
    const read = diagram.format === 'archify' ? archifyDiagram.parse(diagram.source || '').diagram : null;
    if (read?.diagram_type === 'erd') for (const part of archifyDiagram.parts(read)) { names.add(part.id.toLowerCase()); names.add(part.label.toLowerCase()); }
  }
  return names;
}

/**
 * @param files      [{ path, before, after }] the Change, against the base
 * @param task       the task's id
 * @param snapshot   the project's snapshot (the main branch)
 * @param record     what the diff cannot show, from concluir_tarefa: { tests: [lines], noArtefacts }
 */
function checkTrace({ files = [], task = '', snapshot = null, record = null }) {
  const results = [];
  const fail = (message, file = '', level = 'error') => results.push({ id: 'trace', level, file, line: 0, source: 'regra-mestra', message });
  const code = files.filter((file) => !isArtefact(file.path));
  const artefacts = files.filter((file) => isArtefact(file.path) && format.kindOf(file.path) !== 'session');

  // What the diff cannot show, on the task (concluir_tarefa). An older branch may still carry a
  // yourlab/sessions/ file: its answers count the same.
  const legacy = format.readWorkspace(files.filter((file) => file.after && format.kindOf(file.path) === 'session').map((file) => ({ path: file.path, content: file.after }))).sessions.find((entry) => entry.task === task);
  const tests = record?.tests?.length ? record.tests : legacy?.tests || [];
  const why = String(record?.noArtefacts || (legacy?.artefacts || []).join(' ')).replace(/^nenhum\w*/i, '').replace(/[\s:.,—-]+/g, ' ').trim();
  if (code.length && !artefacts.length && why.length < 8) fail('O código mudou e nenhum artefacto mudou: actualize-os, ou diga porquê em concluir_tarefa (sem_artefactos).');
  if (code.length && !tests.length) fail('Diga em concluir_tarefa (testes) o comando que correu e o resultado, ou porque não correu testes.');

  // The documents as they will be once merged: the main branch's, with this Change over them.
  const changed = new Set(artefacts.map((file) => file.path));
  const now = format.readWorkspace(artefacts.filter((file) => file.after).map((file) => ({ path: file.path, content: file.after })));
  const merged = {
    diagrams: [...(snapshot?.diagrams || []).filter((entry) => !changed.has(entry.file)), ...now.diagrams],
    workflows: [...(snapshot?.workflows || []).filter((entry) => !changed.has(entry.file)), ...now.workflows],
    database: changed.has('yourlab/database.md') ? now.database : snapshot?.database,
  };

  const added = code.filter((file) => !file.before && file.after && codeMap.SOURCE.test(file.path) && !TEST.test(file.path));
  const links = linksOf(merged).map((link) => link.folder);
  const loose = added.filter((file) => !links.some((folder) => covers(folder, file.path)));
  if (loose.length) fail(`Nenhum bloco de diagrama aponta para ${loose.length === 1 ? 'este ficheiro novo' : `estes ${loose.length} ficheiros novos`}: ${loose.slice(0, 6).map((file) => file.path).join(', ')}${loose.length > 6 ? '…' : ''}. Junte-o ao «sources» do bloco certo, ou desenhe um.`, loose[0].path);

  const known = drawnTables(merged);
  for (const file of code.filter((entry) => entry.after && !TEST.test(entry.path) && /CREATE\s+TABLE/i.test(entry.after))) {
    const had = new Set((outlineOf(file.path, file.before).tables || []).map((table) => table.name.toLowerCase()));
    for (const table of outlineOf(file.path, file.after).tables || []) {
      const name = table.name.toLowerCase();
      if (!had.has(name) && !known.has(name)) fail(`A tabela «${table.name}» é nova e não está nos Dados (diagrama de base de dados ou database.md).`, file.path);
    }
  }
  return { results, ran: ['trace'] };
}

module.exports = { checkTrace };
