/**
 * What people corrected, turned into cases that test the next version of a method.
 *
 * When a person refuses an answer and says why, or changes it before using it, that is the best
 * test there is: the same request, and what was wrong. It waits here until a person says it is a
 * case; from then on every version of that method is tried on it (lib/pack-evals.js). One in three
 * is kept aside (`guardado`): the AI that rewrites the method never sees it, so a method that only
 * learned its lesson by heart is found out.
 *
 * Kept in data/ai-cases.json, which git ignores: it holds clients' words.
 */
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { SECRET_PATTERNS } = require('./fitness');

const FILE_NAME = 'ai-cases.json';
const MAX = 400;
const MAX_REST = 60000;
const ESTADOS = new Set(['novo', 'caso', 'fora']);
const linha = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);

// What was asked lately, by run: enough to rebuild the request when somebody corrects the answer
// some minutes later. In memory only, so nothing about a client is written down unless it is used.
const lately = new Map();
const MAX_LATELY = 300;
function remember(runId, ask) {
  lately.set(runId, ask);
  while (lately.size > MAX_LATELY) lately.delete(lately.keys().next().value);
}

const file = (dataDir) => path.join(dataDir, FILE_NAME);
async function read(dataDir) {
  try {
    const raw = JSON.parse(await fs.readFile(file(dataDir), 'utf8'));
    return Array.isArray(raw.cases) ? raw.cases : [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}
let chain = Promise.resolve();
function update(dataDir, mutate) {
  const next = chain.then(async () => {
    const cases = await read(dataDir);
    const result = await mutate(cases);
    // The approved ones stay; of the rest, the newest.
    const kept = cases.filter((c) => c.estado === 'caso');
    const rest = cases.filter((c) => c.estado !== 'caso').slice(-Math.max(0, MAX - kept.length));
    await fs.mkdir(dataDir, { recursive: true });
    // Whole or not at all: another call may be reading it at this moment.
    await fs.writeFile(`${file(dataDir)}.tmp`, `${JSON.stringify({ cases: [...kept, ...rest] }, null, 2)}\n`, 'utf8');
    await fs.rename(`${file(dataDir)}.tmp`, file(dataDir));
    return result;
  });
  chain = next.catch(() => {});
  return next;
}

/** A person said what was wrong, or wrote it better. Without either there is nothing to learn. */
async function learn(dataDir, runId, { motivo = '', final = '' } = {}, who = '') {
  const ask = lately.get(runId);
  const why = linha(motivo, 600);
  const better = linha(final, 1500);
  if (!ask || (!why && !better) || ask.rest.length > MAX_REST) return null;
  if (SECRET_PATTERNS.some(([pattern]) => pattern.test(`${ask.rest}\n${why}\n${better}`))) return null;
  return update(dataDir, (cases) => {
    const old = cases.find((c) => c.runId === runId);
    // One answer may hold several things: what was corrected in each adds up.
    const add = (a, b, max) => (!b || a.includes(b) ? a : linha([a, b].filter(Boolean).join(' '), max));
    if (old) { Object.assign(old, { motivo: add(old.motivo, why, 600), final: add(old.final, better, 1500) }); return old; }
    const entry = { id: `cas_${crypto.randomUUID().slice(0, 8)}`, runId, packId: ask.packId, version: ask.version, projectId: ask.projectId, em: new Date().toISOString(), por: who, input: ask.input, rest: ask.rest, resposta: ask.result, motivo: why, final: better, estado: 'novo', guardado: false };
    cases.push(entry);
    return entry;
  });
}

/** Yes, it tests the method from now on; or no, it was only this once. */
async function decide(dataDir, id, { estado, motivo } = {}) {
  if (!ESTADOS.has(estado)) throw new Error('Estado desconhecido.');
  return update(dataDir, (cases) => {
    const c = cases.find((x) => x.id === id);
    if (!c) throw new Error('Caso não encontrado.');
    if (motivo !== undefined) c.motivo = linha(motivo, 600);
    if (estado === 'caso' && !c.motivo && !c.final) throw new Error('Diga o que estava mal: é isso que se vai verificar.');
    if (estado === 'caso' && c.estado !== 'caso') c.guardado = cases.filter((x) => x.packId === c.packId && x.estado === 'caso').length % 3 === 2;
    c.estado = estado;
    return c;
  });
}

/** As a page shows it: without the whole request. */
const view = (c) => ({ id: c.id, packId: c.packId, version: c.version, projectId: c.projectId, em: c.em, motivo: c.motivo, final: c.final, estado: c.estado, guardado: c.guardado, pedido: linha(c.input?.pergunta || c.input?.nome || c.input?.texto || c.input?.titulo || c.input?.tipo || c.input?.nivel || '', 300), resposta: c.resposta });

module.exports = { FILE_NAME, remember, read, learn, decide, view, _lately: lately };
