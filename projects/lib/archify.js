/**
 * Archify, inside the platform, as an option: a diagram in yourlab/diagrams/*.json is in
 * Archify's JSON format, and the platform draws and edits it itself, in the browser
 * (public/diagram-layout.js, public/diagram-canvas.js). Nothing depends on this file to open
 * or save a diagram; it makes Archify's own interactive page when a person asks for it.
 *
 * Each render is Archify's command line — `node render-<type>.mjs in.json out.html` — in a
 * child process. Archify's search for positions took up to a minute and 500 MB per diagram
 * (measured) and starved the small server; given the positions of the platform's own drawing
 * it takes about 0.3 s. One at a time, and cut at RENDER_TIMEOUT_MS.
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

const layout = require('../public/diagram-layout');
const { isFrozen } = require('../public/archify-diagram');
const { problems } = require('../public/archify-editor');

const VENDOR = path.join(__dirname, '..', 'vendor', 'archify');
const TYPES = ['architecture', 'workflow', 'sequence', 'dataflow', 'lifecycle', 'erd', 'class', 'tree', 'timeline', 'waterfall'];
const RENDER_TIMEOUT_MS = 30000;
const CACHE_MAX = 24;

const cache = new Map();
let last = Promise.resolve();
// ponytail: one render at a time for everyone; a pool when people queue for this view.
function inTurn(job) {
  const run = last.then(job, job);
  last = run.catch(() => {});
  return run;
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

/** An architecture with the positions of the platform's own drawing, so Archify searches none. */
function placed(diagram) {
  if (diagram.diagram_type !== 'architecture' || isFrozen(diagram)) return;
  const drawn = layout.scene(diagram);
  if (!drawn?.nodes.length) return;
  const margin = 60;
  const [dx, dy] = [margin - drawn.bounds.x, margin - drawn.bounds.y];
  const boxes = new Map(drawn.nodes.map((node) => [node.id, node]));
  diagram.layout = { mode: 'grid' };
  // «showcase» refuses a drawing over small spacings; what a person arranged is shown as it is.
  diagram.meta.quality_profile = 'standard';
  diagram.meta.viewBox = [Math.max(320, Math.round(drawn.bounds.w + margin * 2)), Math.max(240, Math.round(drawn.bounds.h + margin * 2 + 40))];
  for (const part of diagram.components) {
    const box = boxes.get(part.id);
    delete part.row; delete part.col;
    part.pos = [Math.round(box.x + dx), Math.round(box.y + dy)];
    part.size = [Math.round(Math.max(box.w, 160)), Math.round(Math.max(box.h, 60))];
    // Archify writes the detail on one line, 3.7 px a letter at its smallest, and refuses what does not fit.
    const room = Math.floor((part.size[0] - 16) / 3.7);
    if (String(part.sublabel || '').length > room) part.sublabel = `${part.sublabel.slice(0, room - 1)}…`;
  }
  (diagram.connections || []).forEach((line, index) => {
    const label = drawn.edges.find((edge) => edge.index === index)?.label;
    delete line.via;
    if (line.label && label) line.labelAt = [Math.round(label.x + dx + label.w / 2), Math.round(label.y + dy + label.h / 2)];
  });
}

/** The diagram as the renderer will read it: the file plus what the platform sets. */
function prepared(diagram, { repository } = {}) {
  const copy = JSON.parse(JSON.stringify(diagram));
  copy.meta = { ...(copy.meta || {}) };
  placed(copy);
  // Where the person put each part is the platform's, not Archify's: its schema refuses it.
  delete copy.meta.canvas;
  if (!copy.meta.locale) copy.meta.locale = 'pt-PT';
  copy.meta.feedback_links = false;
  if (!copy.meta.output) copy.meta.output = 'diagrama.html';
  withoutRemoteBrands(copy);
  if (hasSources(copy) && repository?.url && repository?.revision) {
    copy.meta.repository = { url: repository.url, revision: repository.revision, ...(repository.provider ? { provider: repository.provider } : {}), link_mode: repository.linkMode || 'web' };
  } else {
    withoutSources(copy);
  }
  // Archify takes three places per part; the platform's blocks may have more.
  for (const { item } of partsOf(copy)) if (item.sources) item.sources = item.sources.slice(0, 3);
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

function runRenderer(type, input, { repoRoot } = {}) {
  return new Promise((resolve) => {
    fs.mkdtemp(path.join(os.tmpdir(), 'archify-'), (mkError, dir) => {
      if (mkError) { resolve({ ok: false, diagnostics: [{ code: 'tmp', severity: 'error', message: mkError.message, where: '', fixes: [] }] }); return; }
      const inFile = path.join(dir, 'diagram.json');
      const outFile = path.join(dir, 'diagram.html');
      const done = (result) => { fs.rm(dir, { recursive: true, force: true }, () => resolve(result)); };
      fs.writeFile(inFile, JSON.stringify(input), (writeError) => {
        if (writeError) { done({ ok: false, diagnostics: [{ code: 'tmp', severity: 'error', message: writeError.message, where: '', fixes: [] }] }); return; }
        const env = { PATH: process.env.PATH || '', HOME: dir, ARCHIFY_DIAGNOSTIC_FORMAT: 'json', ...(repoRoot ? { ARCHIFY_REPO_ROOT: repoRoot } : {}) };
        execFile(process.execPath, [rendererPath(type), inFile, outFile], { cwd: dir, env, timeout: RENDER_TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024 }, (error, _stdout, stderr) => {
          const diagnostics = diagnosticsOf(stderr);
          if (error) { done({ ok: false, diagnostics: diagnostics.length ? diagnostics : [{ code: 'render', severity: 'error', message: error.killed ? 'O Archify demorou demasiado a desenhar.' : error.message, where: '', fixes: [] }] }); return; }
          fs.readFile(outFile, 'utf8', (readError, html) => {
            if (readError) { done({ ok: false, diagnostics: [...diagnostics, { code: 'render/no-output', severity: 'error', message: 'O Archify não escreveu a página.', where: '', fixes: [] }] }); return; }
            done({ ok: true, html, diagnostics });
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
async function render(text, { repository = null, repoRoot = '' } = {}) {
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
  return inTurn(() => draw(read, input, verify, repoRoot, key));
}

async function draw(read, input, verify, repoRoot, key) {
  if (cache.has(key)) return cache.get(key);
  let result = await runRenderer(read.type, input, { repoRoot: verify ? repoRoot : '' });
  if (!result.ok && input.meta.repository && result.diagnostics.some((entry) => entry.code.startsWith('repository-evidence/'))) {
    const evidence = result.diagnostics.filter((entry) => entry.code.startsWith('repository-evidence/'));
    const bare = JSON.parse(JSON.stringify(input));
    withoutSources(bare);
    result = await runRenderer(read.type, bare, {});
    result.diagnostics = [...evidence.map((entry) => ({ ...entry, severity: 'warning', message: `Ligação ao código por confirmar: ${entry.message}` })), ...result.diagnostics];
  }
  result.type = read.type;
  if (result.ok) {
    cache.set(key, result);
    while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  }
  return result;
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

/** What cannot be drawn among `files`' diagrams, per file (the check is ArchifyEditor.problems). */
function checkFiles(files) {
  return (files || []).filter((file) => /^yourlab\/diagrams\/[a-z0-9-]+\.json$/.test(String(file?.path || '')))
    .map((file) => ({ path: file.path, problems: problems(file.content).map((line) => `- ${line}`).join('\n') }))
    .filter((entry) => entry.problems);
}

module.exports = { TYPES, VENDOR, parse, render, prepared, partsOf, diagnosticsOf, promptNote, problemsOf, checkFiles };
