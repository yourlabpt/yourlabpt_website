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
 * @param decisions  small decisions Claude stated in this Change (the ones without an ADR)
 */
function checkTrace({ files = [], task = '', snapshot = null, decisions = [] }) {
  const results = [];
  const fail = (message, file = '', level = 'error') => results.push({ id: 'trace', level, file, line: 0, source: 'regra-mestra', message });
  const code = files.filter((file) => !isArtefact(file.path));
  const artefacts = files.filter((file) => isArtefact(file.path));

  const sessions = format.readWorkspace(artefacts.filter((file) => file.after).map((file) => ({ path: file.path, content: file.after }))).sessions;
  const session = sessions.find((entry) => entry.task === task);
  if (!session) {
    fail(sessions.length
      ? `O registo da sessão não diz «task: ${task}»: é como a plataforma sabe que é desta tarefa.`
      : 'Falta o registo da sessão (yourlab/sessions/): o que foi pedido, o que mudou, que decisões se tomaram e que testes correram.', sessions[0]?.file || '');
  } else {
    const told = session.code.join('\n');
    const untold = code.filter((file) => !told.includes(file.path) && !session.code.some((line) => line.split(/[\s`]+/).some((word) => word.includes('/') && covers(word, file.path))));
    if (code.length && untold.length === code.length) fail('O registo da sessão não diz que código mudou (secção ## Código, com os caminhos).', session.file);
    else if (untold.length) fail(`O registo da sessão não fala de: ${untold.slice(0, 6).map((file) => file.path).join(', ')}${untold.length > 6 ? '…' : ''}.`, session.file, 'warning');
    const other = artefacts.filter((file) => file.path !== session.file);
    const why = session.artefacts.join(' ').replace(/^nenhum\w*/i, '').replace(/[\s:.,—-]+/g, ' ').trim();
    if (code.length && !other.length && why.length < 8) fail('O código mudou e nenhum artefacto mudou: actualize-os, ou diga em ## Artefactos porque não era preciso.', session.file);
    if (decisions.length && /^nenhum/i.test(session.decisions[0] || '')) fail(`Há ${decisions.length === 1 ? 'uma decisão declarada' : `${decisions.length} decisões declaradas`} na tarefa e o registo da sessão diz que não houve nenhuma.`, session.file);
  }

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
