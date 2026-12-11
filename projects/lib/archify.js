/**
 * Archify, inside the platform: a diagram in yourlab/diagrams/*.json is Archify's JSON IR,
 * drawn by Archify's own renderers (vendor/archify, see VENDOR.md) into its interactive page.
 *
 * Each render is Archify's command line — `node render-<type>.mjs in.json out.html` — run in
 * a child process, as Archify runs it. The renderers keep process-wide state (diagnostics,
 * exit codes) and write files, so a process per render is the boundary they were built for.
 * A render takes about 0.2 s; the page (~0.9 MB) is kept by the content's hash.
 *
 * Before a render the platform sets what is its to set: Portuguese, no Archify footer, no
 * logos fetched from the network, and — when the project has a git clone — the repository
 * and HEAD, so the `sources` on each part are verified against the code and link to it.
 */
const { execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const VENDOR = path.join(__dirname, '..', 'vendor', 'archify');
const TYPES = ['architecture', 'workflow', 'sequence', 'dataflow', 'lifecycle', 'erd', 'class', 'tree', 'timeline', 'waterfall'];
// A big diagram's first automatic layout can take minutes on a small server; nobody waits on
// the request for it (lib/async-jobs.js), so the limit only stops a renderer that hangs.
const RENDER_TIMEOUT_MS = 180000;
const CACHE_MAX = 24;
// Pages kept on disk, by content hash: a diagram is drawn once per version, not once per view
// or per restart. ~1 MB each; the oldest go past this many.
const DISK_MAX = 300;
let cacheDir = '';

/** Where drawn pages are kept between restarts (api.js: <data>/archify-cache). */
function configure(options = {}) {
  if (options.cacheDir) {
    cacheDir = options.cacheDir;
    fs.mkdirSync(cacheDir, { recursive: true });
  }
}

function diskRead(key) {
  if (!cacheDir) return null;
  try { return JSON.parse(fs.readFileSync(path.join(cacheDir, `${key}.json`), 'utf8')); } catch { return null; }
}

let writes = 0;
function diskWrite(key, result) {
  if (!cacheDir) return;
  fs.writeFile(path.join(cacheDir, `${key}.json`), JSON.stringify(result), () => {
    writes += 1;
    if (writes % 20) return;
    // ponytail: a sweep every 20 writes; an index file when the folder holds thousands.
    fs.readdir(cacheDir, (error, names) => {
      if (error || names.length <= DISK_MAX) return;
      const aged = names.map((name) => ({ name, at: fs.statSync(path.join(cacheDir, name)).mtimeMs })).sort((a, b) => a.at - b.at);
      for (const entry of aged.slice(0, names.length - DISK_MAX)) fs.rm(path.join(cacheDir, entry.name), { force: true }, () => {});
    });
  });
}
// ponytail: two renders at a time keep the small i5 server responsive; a queue beyond that.
const MAX_PARALLEL = 2;

const cache = new Map();
let running = 0;
let background = 0;
// A person waiting on a diagram goes before any pre-drawing, and the pre-drawing never takes
// both places: one is always free for whoever opens a diagram.
const waiting = [];

function slot({ urgent = true } = {}) {
  const free = running < MAX_PARALLEL && (urgent || background < MAX_PARALLEL - 1);
  if (free) {
    running += 1;
    if (!urgent) background += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const entry = { urgent, resolve };
    if (urgent) {
      const at = waiting.findIndex((item) => !item.urgent);
      if (at < 0) waiting.push(entry); else waiting.splice(at, 0, entry);
    } else {
      waiting.push(entry);
    }
  });
}
function release({ urgent = true } = {}) {
  if (!urgent) background -= 1;
  const index = waiting.findIndex((item) => item.urgent || background < MAX_PARALLEL - 1);
  const [next] = index < 0 ? [] : waiting.splice(index, 1);
  if (next && !next.urgent) background += 1;
  return next ? next.resolve() : (running -= 1);
}
function rendererPath(type) {
  return path.join(VENDOR, 'renderers', type, `render-${type}.mjs`);
}

/** Every object in the diagram that is a part: it has an id and something to show. */
function partsOf(diagram) {
  const out = [];
  for (const [collection, list] of Object.entries(diagram || {})) {
    if (!Array.isArray(list)) continue;
    for (const item of list) if (item && typeof item === 'object' && typeof item.id === 'string') out.push({ collection, item });
  }
  return out;
}

/** A brand that is a URL (not one of Archify's bundled marks) would be fetched; drop it. */
function withoutRemoteBrands(diagram) {
  for (const { item } of partsOf(diagram)) {
    if (item.brand && (typeof item.brand === 'object' || /^[a-z]+:\/\//i.test(String(item.brand)))) delete item.brand;
  }
}

function withoutSources(diagram) {
  for (const { item } of partsOf(diagram)) delete item.sources;
  if (diagram.meta) delete diagram.meta.repository;
}

function hasSources(diagram) {
  return partsOf(diagram).some(({ item }) => Array.isArray(item.sources) && item.sources.length);
}

/** The diagram as the renderer will read it: the file plus what the platform sets. */
function prepared(diagram, { repository } = {}) {
  const copy = JSON.parse(JSON.stringify(diagram));
  copy.meta = { ...(copy.meta || {}) };
  if (!copy.meta.locale) copy.meta.locale = 'pt-PT';
  copy.meta.feedback_links = false;
  if (!copy.meta.output) copy.meta.output = 'diagrama.html';
  withoutRemoteBrands(copy);
  if (hasSources(copy) && repository?.url && repository?.revision) {
    copy.meta.repository = { url: repository.url, revision: repository.revision, ...(repository.provider ? { provider: repository.provider } : {}), link_mode: repository.linkMode || 'web' };
  } else {
    withoutSources(copy);
  }
  return copy;
}

/** Archify's diagnostics, from the JSON it prints; the first line of anything else. */
function diagnosticsOf(stderr) {
  const text = String(stderr || '').trim();
  for (const line of text.split('\n').reverse()) {
    if (!line.trim().startsWith('{')) continue;
    try {
      const report = JSON.parse(line);
      if (Array.isArray(report.diagnostics)) {
        return report.diagnostics.map((entry) => ({
          code: entry.code || '', severity: entry.severity || 'error', message: entry.message || report.error || '',
          where: entry.subject?.path || '', fixes: Array.isArray(entry.supportedFixes) ? entry.supportedFixes : [],
        }));
      }
    } catch { /* not the report line */ }
  }
  return text ? [{ code: 'render', severity: 'error', message: text.split('\n')[0].slice(0, 400), where: '', fixes: [] }] : [];
}

function runRenderer(type, input, { repoRoot, report = false } = {}) {
  return new Promise((resolve) => {
    fs.mkdtemp(path.join(os.tmpdir(), 'archify-'), (mkError, dir) => {
      if (mkError) { resolve({ ok: false, diagnostics: [{ code: 'tmp', severity: 'error', message: mkError.message, where: '', fixes: [] }] }); return; }
      const inFile = path.join(dir, 'diagram.json');
      const outFile = path.join(dir, 'diagram.html');
      const done = (result) => { fs.rm(dir, { recursive: true, force: true }, () => resolve(result)); };
      fs.writeFile(inFile, JSON.stringify(input), (writeError) => {
        if (writeError) { done({ ok: false, diagnostics: [{ code: 'tmp', severity: 'error', message: writeError.message, where: '', fixes: [] }] }); return; }
        const reportFile = path.join(dir, 'layout.json');
        const env = { PATH: process.env.PATH || '', HOME: dir, ARCHIFY_DIAGNOSTIC_FORMAT: 'json', ...(repoRoot ? { ARCHIFY_REPO_ROOT: repoRoot } : {}), ...(report ? { ARCHIFY_LAYOUT_REPORT_PATH: reportFile } : {}) };
        execFile(process.execPath, [rendererPath(type), inFile, outFile], { cwd: dir, env, timeout: RENDER_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 }, (error, _stdout, stderr) => {
          const diagnostics = diagnosticsOf(stderr);
          if (error) { done({ ok: false, diagnostics: diagnostics.length ? diagnostics : [{ code: 'render', severity: 'error', message: error.killed ? 'O Archify demorou demasiado a desenhar.' : error.message, where: '', fixes: [] }] }); return; }
          fs.readFile(outFile, 'utf8', (readError, html) => {
            if (readError) { done({ ok: false, diagnostics: [...diagnostics, { code: 'render/no-output', severity: 'error', message: 'O Archify não escreveu a página.', where: '', fixes: [] }] }); return; }
            let layout = null;
            if (report) { try { layout = JSON.parse(fs.readFileSync(reportFile, 'utf8')); } catch { /* the type writes none */ } }
            done({ ok: true, html, diagnostics, ...(layout ? { layout } : {}) });
          });
        });
      });
    });
  });
}

/**
 * Reads a diagram file's text. `{ ok:false, error }` when it is not Archify JSON at all —
 * the checks Archify itself makes come from render().
 */
function parse(text) {
  let diagram;
  try {
    diagram = JSON.parse(String(text || ''));
  } catch (error) {
    return { ok: false, error: `Não é JSON válido: ${error.message}` };
  }
  if (!diagram || typeof diagram !== 'object' || Array.isArray(diagram)) return { ok: false, error: 'O ficheiro deve ser um objecto JSON.' };
  if (!TYPES.includes(diagram.diagram_type)) return { ok: false, error: `diagram_type deve ser um de: ${TYPES.join(', ')}.` };
  return { ok: true, diagram, type: diagram.diagram_type };
}

/**
 * Draws a diagram. `repository` ({ url, revision, provider }) and `repoRoot` (the clone)
 * verify the parts' `sources`; when that check is what fails, the drawing is made without
 * them and the failure comes back as a warning, so a moved folder never hides the diagram.
 */
async function render(text, { repository = null, repoRoot = '', urgent = true } = {}) {
  const read = parse(text);
  if (!read.ok) return { ok: false, diagnostics: [{ code: 'input', severity: 'error', message: read.error, where: '', fixes: [] }] };
  const input = prepared(read.diagram, { repository });
  const verify = Boolean(input.meta.repository && repoRoot);
  // The key is the diagram, not the commit it was drawn at: every save moves HEAD, and a key
  // with the commit in it would throw away every kept page each time. The links of a kept
  // page point at the commit it was drawn at, which stays valid.
  const keyed = JSON.parse(JSON.stringify(input));
  if (keyed.meta?.repository) delete keyed.meta.repository.revision;
  const key = crypto.createHash('sha256').update(JSON.stringify(keyed)).update(verify ? repoRoot : '').digest('hex');
  if (cache.has(key)) {
    const hit = cache.get(key);
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const kept = diskRead(key);
  if (kept) { cache.set(key, kept); return kept; }
  // The same diagram asked twice while drawing (a view and a pre-draw) is drawn once.
  if (drawing.has(key)) return drawing.get(key);
  const pending = draw(read, input, verify, repoRoot, key, urgent);
  drawing.set(key, pending);
  try { return await pending; } finally { drawing.delete(key); }
}

const drawing = new Map();

async function draw(read, input, verify, repoRoot, key, urgent = true) {
  await slot({ urgent });
  let result;
  try {
    result = await runRenderer(read.type, input, { repoRoot: verify ? repoRoot : '' });
    if (!result.ok && input.meta.repository && result.diagnostics.some((entry) => entry.code.startsWith('repository-evidence/'))) {
      const evidence = result.diagnostics.filter((entry) => entry.code.startsWith('repository-evidence/'));
      const bare = JSON.parse(JSON.stringify(input));
      withoutSources(bare);
      result = await runRenderer(read.type, bare, {});
      result.diagnostics = [...evidence.map((entry) => ({ ...entry, severity: 'warning', message: `Ligação ao código por confirmar: ${entry.message}` })), ...result.diagnostics];
    }
  } finally {
    release({ urgent });
  }
  result.type = read.type;
  if (result.ok) {
    cache.set(key, result);
    while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    diskWrite(key, result);
  }
  return result;
}

/**
 * Draws diagrams nobody has opened yet, one after another, so opening them is instant
 * (after a sync). Never throws; a diagram Archify refuses is simply not kept.
 */
// One pre-drawing at a time, whatever asks for it: each sync adds its diagrams to this queue
// (once each) instead of starting another loop that would hold a render place.
const prewarmQueue = new Map();
let prewarming = false;

async function prewarm(texts, options = {}) {
  for (const text of texts) prewarmQueue.set(text, options);
  if (prewarming) return;
  prewarming = true;
  try {
    while (prewarmQueue.size) {
      const [text, drawOptions] = prewarmQueue.entries().next().value;
      prewarmQueue.delete(text);
      try { await render(text, { ...drawOptions, urgent: false }); } catch { /* the next one */ }
    }
  } finally {
    prewarming = false;
  }
}

/* ------------------------------------------------------------ fixed positions */

// Archify's automatic layout searches placements: seconds for a dozen parts, tens of seconds
// for two dozen (measured: 12 parts 3 s, 24 parts and 37 lines 22 s). The same diagram with
// each part's position and size and each label's spot written in draws in ~0.3 s.

// The same test and its undo run in the browser (public/archify-diagram.js).
const { isFrozen, unfreeze } = require('../public/archify-diagram');

/**
 * Lays an architecture diagram out once, automatically, and writes where Archify put
 * everything into it — positions, sizes, label spots, the canvas — so every later draw skips
 * the search. Returns { ok, text, ms } or { ok: false, diagnostics }.
 */
async function freeze(text) {
  const read = parse(text);
  if (!read.ok) return { ok: false, diagnostics: [{ code: 'input', severity: 'error', message: read.error, where: '', fixes: [] }] };
  if (read.type !== 'architecture') return { ok: false, diagnostics: [{ code: 'freeze/type', severity: 'error', message: 'Só os diagramas de arquitectura escolhem as posições sozinhos: os outros tipos já desenham depressa.', where: '', fixes: [] }] };
  const original = JSON.parse(JSON.stringify(read.diagram));
  const auto = JSON.parse(JSON.stringify(original));
  auto.layout = { mode: 'auto' };
  for (const part of auto.components || []) { delete part.pos; delete part.size; delete part.row; delete part.col; }
  for (const line of auto.connections || []) { delete line.labelAt; delete line.via; }
  if (auto.meta) delete auto.meta.viewBox;
  const started = Date.now();
  await slot();
  let laid;
  try { laid = await runRenderer('architecture', prepared(auto, {}), { report: true }); } finally { release(); }
  const layout = laid.layout;
  if (!laid.ok || !layout) return { ok: false, diagnostics: laid.diagnostics || [] };
  const boxes = new Map((layout.components || []).map((box) => [box.id, box]));
  const frozen = original;
  frozen.layout = { mode: 'grid' };
  // The schema's floor for a canvas: 320 × 240.
  frozen.meta = { ...(frozen.meta || {}), ...(Array.isArray(layout.viewBox) ? { viewBox: [Math.max(320, Math.round(layout.viewBox[0])), Math.max(240, Math.round(layout.viewBox[1]))] } : {}) };
  for (const part of frozen.components || []) {
    const box = boxes.get(part.id);
    if (!box) continue;
    delete part.row; delete part.col;
    part.pos = [Math.round(box.x), Math.round(box.y)];
    part.size = [Math.round(box.width), Math.round(box.height)];
  }
  (frozen.connections || []).forEach((line, index) => {
    const placed = (layout.connections || [])[index];
    delete line.via;
    if (placed && placed.from === line.from && placed.to === line.to && Array.isArray(placed.labelAt) && line.label) line.labelAt = placed.labelAt.map(Math.round);
  });
  const textOut = `${JSON.stringify(frozen, null, 2)}\n`;
  const check = await render(textOut);
  return check.ok ? { ok: true, text: textOut, ms: Date.now() - started } : { ok: false, diagnostics: check.diagnostics };
}

/* ------------------------------------------------------------ what the AI is told */

// Archify's own guidance for a fresh candidate (vendor/archify/references), cut to what
// applies here: no repository authoring (the platform pins it), no finalize commands.
const DEFAULTS = (() => {
  const text = fs.readFileSync(path.join(VENDOR, 'references', 'authoring-defaults.md'), 'utf8');
  const keep = ['## Composition and meaning', '## Layout and routing', '## Presentation and modes'];
  return text.split(/\n(?=## )/).filter((section) => keep.some((heading) => section.startsWith(heading))).join('\n\n')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
})();

const EXAMPLES = {
  architecture: 'web-app.architecture.json', workflow: 'incident-response.workflow.json', sequence: 'cache-miss-request.sequence.json',
  dataflow: 'product-analytics.dataflow.json', lifecycle: 'deployment-release.lifecycle.json', erd: 'orders.erd.json',
  class: 'payments.class.json', tree: 'payment-platform.tree.json', timeline: 'payment-incident.timeline.json', waterfall: 'checkout-request.waterfall.json',
};
const minified = (file) => JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8')));
const notes = new Map();

/**
 * Everything the model needs to write one Archify type well: Archify's authoring defaults,
 * the type's schema and the shared definitions it points at, and Archify's own example of
 * that type («examples teach shape, not facts»).
 */
function promptNote(type) {
  const id = TYPES.includes(type) ? type : 'architecture';
  if (!notes.has(id)) {
    notes.set(id, [
      `Formato: Archify, diagram_type «${id}». O ficheiro é JSON e tem de passar o esquema do Archify: nenhum campo que o esquema não tenha.`,
      'A plataforma escreve meta.repository ao desenhar: não o escreva. Mantenha os `sources` que já existem (são a ligação ao código).',
      'Regras de autoria do Archify:',
      DEFAULTS,
      `Esquema do tipo ${id}:`,
      minified(path.join(VENDOR, 'schemas', `${id}.schema.json`)),
      'Definições partilhadas (common.schema.json):',
      minified(path.join(VENDOR, 'schemas', 'common.schema.json')),
      `Exemplo oficial do Archify (ensina a forma, não os factos — ids, textos e conteúdo são do projecto):`,
      minified(path.join(VENDOR, 'examples', EXAMPLES[id])),
    ].join('\n\n'));
  }
  return notes.get(id);
}

/** Why Archify refuses a diagram, as lines the model (or a person) can act on. */
function problemsOf(diagnostics) {
  return diagnostics.filter((entry) => entry.severity === 'error')
    .map((entry) => `- ${entry.where && !entry.message.startsWith(entry.where) ? `${entry.where}: ` : ''}${entry.message}${entry.fixes.length ? ` (como corrigir: ${entry.fixes.join('; ')})` : ''}`)
    .join('\n');
}

/** Each Archify diagram among `files` drawn by Archify; what it refuses, per file. */
async function checkFiles(files) {
  const out = [];
  for (const file of files || []) {
    if (!/^yourlab\/diagrams\/[a-z0-9-]+\.json$/.test(String(file?.path || ''))) continue;
    const drawn = await render(file.content);
    const problems = drawn.ok ? '' : problemsOf(drawn.diagnostics);
    if (problems) out.push({ path: file.path, problems });
  }
  return out;
}

/**
 * A Mermaid text as an Archify diagram, by rule (public/archify-mermaid.js), checked by
 * Archify. When the chosen type cannot hold it (too many columns, too wide), a flow or C4
 * diagram comes back as an architecture, which lays itself out, with a note saying why.
 * `{ ok, type, requestedType, content, diagnostics, notes }`, or `{ message }` when nothing fits.
 */
async function fromMermaid(source, wantedType = '') {
  const archifyMermaid = require('../public/archify-mermaid');
  const archifyDiagram = require('../public/archify-diagram');
  const wanted = wantedType || archifyMermaid.targets(source)[0] || 'architecture';
  const tries = [...new Set([wanted, ...(['flow', 'c4'].includes(archifyMermaid.kindOf(source)) ? ['architecture'] : [])])];
  const refusals = [];
  for (const type of tries) {
    let converted;
    try { converted = archifyMermaid.convert(source, type); } catch (error) { refusals.push(error.message); continue; }
    const content = archifyDiagram.stringify(converted.diagram);
    const drawn = await render(content);
    if (!drawn.ok && type !== tries[tries.length - 1]) { refusals.push(problemsOf(drawn.diagnostics).split('\n')[0].replace(/^- /, '')); continue; }
    const why = refusals[0] ? `Como «${wanted}» não dava (${refusals[0]}), ficou como arquitectura.` : '';
    return { ok: drawn.ok, type, requestedType: wanted, content, diagnostics: drawn.diagnostics, notes: [...(why ? [why] : []), ...converted.notes] };
  }
  return { message: refusals.join('\n') || 'Não foi possível converter este diagrama.' };
}

module.exports = { TYPES, VENDOR, configure, parse, render, prewarm, freeze, unfreeze, isFrozen, fromMermaid, prepared, partsOf, diagnosticsOf, promptNote, problemsOf, checkFiles };
