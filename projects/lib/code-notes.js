/**
 * What each function does, in one plain sentence, kept beside the project's code index.
 *
 * The code says it first (the comment above a function, lib/code-languages.js). Where it does not,
 * or says it for programmers only, the AI writes one sentence and a person may correct it. Each
 * sentence keeps the mark of the text it was written for: when the code changes, the sentence is
 * still shown, as old, until somebody asks for it again.
 *
 * One file per project in data/codigo/, never in the repository: it speaks of private code.
 */
const fs = require('fs/promises');
const path = require('path');

const MAX_CODE = 2200; // of one function: enough to say what it does
const MAX_BATCH = 20000; // of one request
const MAX_ITEMS = 24;

const fileOf = (dataDir, projectId) => path.join(dataDir, 'codigo', `${String(projectId).replace(/[^\w-]/g, '')}.json`);

/** «Agenda.marcar», and «marcar#2» for the second of the same name in the same place. */
function keysOf(symbols) {
  const seen = new Map();
  const full = [];
  symbols.forEach((symbol, at) => { full[at] = symbol.p === undefined || !full[symbol.p] ? symbol.n : `${full[symbol.p]}.${symbol.n}`; });
  return full.map((name) => { const n = (seen.get(name) || 0) + 1; seen.set(name, n); return n > 1 ? `${name}#${n}` : name; });
}

async function read(dataDir, projectId) {
  try { return JSON.parse(await fs.readFile(fileOf(dataDir, projectId), 'utf8')); } catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
}

// One write at a time per project: two files explained together must not erase each other.
const queue = new Map();
function change(dataDir, projectId, fn) {
  const run = (queue.get(projectId) || Promise.resolve()).catch(() => null).then(async () => {
    const all = await read(dataDir, projectId);
    fn(all);
    const file = fileOf(dataDir, projectId);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(`${file}.tmp`, JSON.stringify(all));
    await fs.rename(`${file}.tmp`, file);
    return all;
  });
  queue.set(projectId, run);
  return run;
}

/** The index with the sentences in it. `d`: what it does; `o`: who said it (ia, pessoa; nothing: its own comment); `old`: the code changed since. */
function join(index, notes) {
  return { ...index, files: index.files.map((file) => joinFile(file, notes[file.path])) };
}
function joinFile(file, note) {
  if (!note) return file;
  const keys = keysOf(file.symbols || []);
  return {
    ...file,
    ...(note.d ? { d: note.d, o: note.o || 'ia', ...(file.d ? { c: file.d } : {}) } : {}),
    symbols: (file.symbols || []).map((symbol, at) => { const said = note.s?.[keys[at]]; return said ? { ...symbol, d: said.d, o: said.o || 'ia', ...(symbol.d ? { c: symbol.d } : {}), ...(said.h !== symbol.h ? { old: 1 } : {}) } : symbol; }),
  };
}

/** The functions of a file that still have no sentence, or whose code changed; what a person wrote stays. `missing`: a comment in the code is enough. */
function pending(outline, note, { missing = false } = {}) {
  const keys = keysOf(outline.symbols || []);
  return (outline.symbols || []).map((symbol, at) => ({ symbol, at, key: keys[at] })).filter(({ symbol, key }) => { const said = note?.s?.[key]; return said ? said.o !== 'pessoa' && said.h !== symbol.h : !(missing && symbol.d); });
}

/** What goes to the AI this time: as many functions as fit, each with its own code. A class goes with its names only. */
function batch(outline, content, waiting) {
  const lines = String(content).split('\n');
  const kids = (at) => outline.symbols.filter((symbol) => symbol.p === at).map((symbol) => symbol.n);
  const out = []; let size = 0;
  for (const entry of waiting) {
    const { symbol, at } = entry;
    const whole = lines.slice(symbol.l - 1, symbol.e).join('\n');
    const holds = symbol.k === 'class' || symbol.k === 'object';
    const code = holds ? `${lines[symbol.l - 1].trim().slice(0, 300)}\n${kids(at).length ? `Tem dentro: ${kids(at).slice(0, 40).join(', ')}` : whole.slice(0, 600)}` : whole.length > MAX_CODE ? `${whole.slice(0, MAX_CODE)}\n…` : whole;
    if (out.length && (size + code.length > MAX_BATCH || out.length >= MAX_ITEMS)) break;
    size += code.length;
    out.push({ ...entry, n: out.length + 1, nome: entry.key, tipo: symbol.k, comentario: symbol.d || '', codigo: code });
  }
  return out;
}

/** Keeps what the AI said of a batch. */
const keep = (dataDir, projectId, outline, sent, { ficheiro = '', itens = [] }) => change(dataDir, projectId, (all) => {
  const note = all[outline.path] = all[outline.path] || { s: {} };
  if (ficheiro && note.o !== 'pessoa') { note.d = ficheiro; note.o = 'ia'; }
  for (const { n, faz } of itens) { const item = sent.find((entry) => entry.n === n); if (item) note.s[item.key] = { d: faz, h: item.symbol.h }; }
  // A function that is gone takes its sentence with it.
  const now = new Set(keysOf(outline.symbols || []));
  for (const key of Object.keys(note.s)) if (!now.has(key)) delete note.s[key];
});

/** What a person wrote over it. Empty: back to what the code or the AI says. */
const correct = (dataDir, projectId, outline, key, text) => change(dataDir, projectId, (all) => {
  const note = all[outline.path] = all[outline.path] || { s: {} };
  const said = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 240);
  if (!key) { if (said) { note.d = said; note.o = 'pessoa'; } else { delete note.d; delete note.o; } return; }
  const at = keysOf(outline.symbols || []).indexOf(key);
  if (at < 0) throw new Error('Esta função já não está neste ficheiro.');
  if (said) note.s[key] = { d: said, h: outline.symbols[at].h, o: 'pessoa' }; else delete note.s[key];
});

module.exports = { keysOf, read, join, joinFile, pending, batch, keep, correct };
