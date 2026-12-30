/**
 * Fitness functions: "any mechanism that provides an objective integrity assessment of some
 * architectural characteristic" (bea ch2 p.25). Every change the AI proposes passes them
 * before a person sees «Escrever», and again when it is written (the MCP included); the
 * repository passes the rules of the accepted ADRs on every look at «Por actualizar» and in
 * `yourlab.js check`. No AI here: the same files always give the same answer.
 *
 * A result is { id, level: 'error' | 'warning', message, file, line, source }. An error stops
 * a write; a warning is for the person reviewing.
 *
 * The rules a team can write in an ADR's «Conformidade» (fosa ch19 p.310), the rest is manual:
 *   - Verificação: boundary src/domain !-> src/db   no file under the first imports the second
 *   - Verificação: exists docs/runbook.md             the path must exist
 */
const { builtinModules } = require('module');
const codeMap = require('./code-map');
const format = require('./workspace-format');
const { linksOf } = require('./artefact-drift');
const { emParalelo } = require('./em-paralelo');
const openspecFormat = require('./openspec-format');
const FraseClara = require('../public/nova/frase-clara');

// ponytail: fixed limits; per-project settings once real changes show where they bite (I8 measures it).
const LIMITS = { files: 8, lines: 400 };
const BUILTINS = new Set(builtinModules.map((name) => name.replace(/^node:/, '')));
const JS_SOURCE = /\.(js|mjs|cjs|ts|tsx|jsx|vue|svelte)$/i;

// Strings shaped like credentials. First principles (SEC has no card yet): the well-known
// prefixes, private keys, and a long literal assigned to a name that says secret.
const SECRET_PATTERNS = [
  [/AKIA[0-9A-Z]{16}/, 'uma chave de acesso AWS'],
  [/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, 'uma chave privada'],
  [/\b(?:sk|rk)_live_[0-9a-zA-Z]{16,}/, 'uma chave secreta Stripe'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'um token GitHub'],
  [/\bxox[abprs]-[A-Za-z0-9-]{10,}/, 'um token Slack'],
  [/(?:api[_-]?key|secret|passw(?:or)?d|token)["']?\s*[:=]\s*["'][^"'\s]{12,}["']/i, 'um segredo escrito no código'],
];

const clean = (folder) => String(folder || '').trim().replace(/^\/+|\/+$/g, '');
const under = (file, folder) => { const base = clean(folder); return Boolean(base) && (file === base || file.startsWith(`${base}/`)); };
const linesOf = (text) => String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
const isArtefact = (file) => format.isWritablePath(file);

/** The rules the accepted ADRs state, as checks: boundary and exists. */
function rulesOf(snapshot) {
  const out = [];
  for (const adr of snapshot?.decisions || []) {
    if (adr.status !== 'accepted') continue;
    const source = `ADR ${String(adr.number).padStart(4, '0')}`;
    for (const check of adr.checks || []) {
      const boundary = check.match(/^boundary\s+(\S+)\s*(?:!->|!→|-\/->)\s*(\S+)/i);
      if (boundary) { out.push({ kind: 'boundary', from: clean(boundary[1]), to: clean(boundary[2]), source, adr: adr.file }); continue; }
      const exists = check.match(/^exists\s+(\S+)/i);
      if (exists) out.push({ kind: 'exists', path: clean(exists[1]), source, adr: adr.file });
    }
  }
  return out;
}

/** The line a text first appears on (1-based), or 0. */
function lineWith(content, needle) {
  const index = linesOf(content).findIndex((line) => line.includes(needle));
  return index + 1;
}

/** Imports from a folder the ADR forbids, in one file. */
function boundaryIn(file, content, rules) {
  const out = [];
  for (const rule of rules) {
    if (rule.kind !== 'boundary' || !under(file, rule.from)) continue;
    for (const spec of codeMap.importsOf(file, content)) {
      const target = codeMap.resolveImport(file, spec);
      if (!target || !under(target, rule.to)) continue;
      out.push({
        id: 'boundary', level: 'error', file, line: lineWith(content, spec), source: rule.source,
        message: `${file} importa «${spec}», de ${rule.to}: o ${rule.source} diz que ${rule.from} não depende de ${rule.to}.`,
      });
    }
  }
  return out;
}

/** The package a bare import names (`zod`, `@scope/name`), or '' for a path or a built-in. */
function packageOf(spec) {
  if (!spec || spec.startsWith('.') || spec.startsWith('/') || /^[@~]\//.test(spec)) return '';
  const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
  return BUILTINS.has(name.replace(/^node:/, '')) || spec.startsWith('node:') ? '' : name;
}

/**
 * Checks one proposed change.
 *
 * @param files      [{ path, content }] as they would be written
 * @param before     Map path → current content ('' or missing when new)
 * @param snapshot   the project's snapshot (accepted ADRs, approvals)
 * @param decisions  the AI's decisions, normalised (prompt-packs decisionsOf)
 * @param packages   Set of the dependencies package.json declares, or null when unknown
 * @param exists     async (path) → whether a file or folder exists in the repository
 */
async function checkChange({ files = [], before = new Map(), snapshot = null, decisions = [], packages = null, exists = async () => true }) {
  const results = [];
  const rules = rulesOf(snapshot);
  const code = files.filter((file) => !isArtefact(file.path));
  const ran = ['format', 'secrets', 'size', 'fixed'];

  // format — the artefacts in the change still read.
  const capabilities = (snapshot?.requirements || []).map((spec) => spec.capability);
  for (const file of files.filter((entry) => isArtefact(entry.path))) {
    for (const finding of format.pieceOf(file.path, file.content, { capabilities }).findings) {
      if (finding.level === 'error') results.push({ id: 'format', level: 'error', file: file.path, line: finding.line, message: finding.message, source: 'yourlab/GUIDE.md' });
      // c4 — the diagram review checklist (c4 ch18), as warnings for the reviewer.
      else if (finding.message.startsWith('C4: ')) results.push({ id: 'c4', level: 'warning', file: file.path, line: finding.line, message: finding.message.slice(4), source: 'C4' });
    }
  }

  // plain — a requirement is read by who knows the business. Only what this change writes or touches:
  // a file full of old ones can still be improved one at a time.
  for (const file of files.filter((entry) => format.kindOf(entry.path) === 'spec')) {
    if (!ran.includes('plain')) ran.push('plain');
    const said = (r) => JSON.stringify([r.title, r.shall, r.condition, (r.scenarios || []).map(({ when, then }) => [when, then])]);
    const old = new Set(openspecFormat.parseSpec(before.get(file.path) || '').requirements.map(said));
    for (const r of openspecFormat.parseSpec(file.content).requirements.filter((entry) => !['test_case', 'out_of_scope'].includes(entry.type) && !old.has(said(entry)))) {
      for (const p of FraseClara.doRequisito(r)) results.push({ id: 'plain', level: p.codigo ? 'error' : 'warning', file: file.path, line: lineWith(file.content, r.title), source: 'yourlab-spec', message: `«${String(r.title).slice(0, 80)}». ${p.onde}: ${p.texto}` });
    }
  }

  // boundary — the dependency rules of the accepted ADRs (clean-arch ch17 p.133: the arrows point one way).
  if (rules.some((rule) => rule.kind === 'boundary')) {
    ran.push('boundary');
    for (const file of code) results.push(...boundaryIn(file.path, file.content, rules));
  }

  // adr-needed — a package the project does not have yet is a dependency decision (USE-01).
  if (packages) {
    ran.push('adr-needed');
    const declared = decisions.some((entry) => entry.kind === 'dependencies' || entry.kind === 'construction');
    const seen = new Set();
    for (const file of code.filter((entry) => JS_SOURCE.test(entry.path))) {
      const had = new Set(codeMap.importsOf(file.path, before.get(file.path) || '').map(packageOf));
      for (const spec of codeMap.importsOf(file.path, file.content)) {
        const name = packageOf(spec);
        if (!name || packages.has(name) || had.has(name) || seen.has(name)) continue;
        seen.add(name);
        if (!declared) {
          results.push({
            id: 'adr-needed', level: 'error', file: file.path, line: lineWith(file.content, spec), source: 'USE-01',
            message: `Usa o pacote «${name}», que o projecto ainda não tem. Uma dependência nova é uma decisão de arquitectura: diga-a em decisions (kind dependencies), que vira ADR.`,
          });
        }
      }
    }
  }

  // secrets — never in a file the repository keeps (only lines this change adds).
  for (const file of files) {
    const old = new Set(linesOf(before.get(file.path)));
    linesOf(file.content).forEach((line, index) => {
      if (old.has(line)) return;
      const hit = SECRET_PATTERNS.find(([pattern]) => pattern.test(line));
      if (hit) results.push({ id: 'secrets', level: 'error', file: file.path, line: index + 1, source: 'segurança', message: `Parece ${hit[1]}. Segredos vivem em variáveis de ambiente, nunca no repositório.` });
    });
  }

  // links — what the changed diagrams and workflows point at must exist.
  const linked = format.readWorkspace(files.filter((entry) => isArtefact(entry.path)));
  const links = linksOf(linked);
  if (links.length) {
    ran.push('links');
    const written = new Set(code.map((file) => file.path));
    for (const link of links) {
      const here = [...written].some((file) => under(file, link.folder));
      if (!here && !(await exists(link.folder))) {
        results.push({ id: 'links', level: 'warning', file: link.artefact, line: 0, source: 'yourlab/GUIDE.md', message: `«${link.what}» liga a ${link.folder}, que não existe.` });
      }
    }
  }

  // size — small increments (bea ch3 p.41).
  const changed = files.reduce((sum, file) => {
    const old = new Set(linesOf(before.get(file.path)));
    return sum + linesOf(file.content).filter((line) => !old.has(line)).length;
  }, 0);
  if (files.length > LIMITS.files || changed > LIMITS.lines) {
    results.push({ id: 'size', level: 'warning', file: '', line: 0, source: 'incrementos pequenos', message: `${files.length} ficheiros e ${changed} linhas novas: acima de ${LIMITS.files} ficheiros ou ${LIMITS.lines} linhas, divida a tarefa («Dividir em tarefas pequenas»).` });
  }

  // ponytail: no «code without tests» check yet — a task's code may not write tests
  // (prompt-packs codeFileOk keeps them out), so it would always warn. Add it when a Change
  // (plan I5) can carry tests with its code.

  // fixed — approved artefacts and accepted ADRs are the engineers': a change waits for them.
  const approved = new Map((snapshot ? require('../public/artefact-line').approvedArtefacts(snapshot) : []).map((entry) => {
    const [file, version] = entry.split(' ');
    return [file, version];
  }));
  for (const file of files) {
    if (approved.has(file.path)) {
      results.push({ id: 'fixed', level: 'warning', file: file.path, line: 0, source: 'versions.md', message: `${file.path} está aprovado (${approved.get(file.path)}): esta alteração precisa de nova aprovação.` });
    }
    const adr = (snapshot?.decisions || []).find((entry) => entry.file === file.path && entry.status === 'accepted');
    if (adr) {
      results.push({ id: 'fixed', level: 'warning', file: file.path, line: 0, source: `ADR ${String(adr.number).padStart(4, '0')}`, message: 'É um ADR aceite: para mudar a decisão, proponha outro que o substitua.' });
    }
  }

  return summarise(results, ran);
}

/** The accepted ADRs' rules over the whole repository: boundaries and paths that must exist. */
async function checkRepository({ snapshot, reader, maxFiles = 400 }) {
  const rules = rulesOf(snapshot);
  const results = [];
  const existem = rules.filter((rule) => rule.kind === 'exists');
  const achados = await emParalelo(existem, async (rule) => Boolean(await reader.readFile(rule.path).catch(() => ''))
    || (await reader.listTree(`${rule.path}/`).catch(() => [])).length > 0);
  existem.forEach((rule, i) => { if (!achados[i]) results.push({ id: 'exists', level: 'error', file: rule.adr, line: 0, source: rule.source, message: `${rule.path} não existe, e o ${rule.source} diz que tem de existir.` }); });
  const boundaries = rules.filter((rule) => rule.kind === 'boundary');
  for (const from of [...new Set(boundaries.map((rule) => rule.from))]) {
    const paths = (await reader.listTree(`${from}/`).catch(() => [])).filter((file) => codeMap.SOURCE.test(file)).slice(0, maxFiles);
    const textos = await emParalelo(paths, (file) => reader.readFile(file).catch(() => ''));
    textos.forEach((content, i) => { if (content) results.push(...boundaryIn(paths[i], content, boundaries)); });
  }
  return summarise(results, rules.length ? ['exists', 'boundary'].filter((kind) => rules.some((rule) => rule.kind === kind)) : []);
}

function summarise(results, ran) {
  return {
    results,
    ran: [...new Set(ran)],
    errors: results.filter((entry) => entry.level === 'error').length,
    warnings: results.filter((entry) => entry.level === 'warning').length,
  };
}

/** Whether a path exists, through a reader (a working copy or the git provider). */
function existsWith(reader) {
  return async (target) => Boolean(await reader.readFile(target).catch(() => ''))
    || (await reader.listTree(`${clean(target)}/`).catch(() => [])).length > 0;
}

/** The packages package.json declares, or null when there is none to read. */
async function packagesWith(reader) {
  try {
    const pkg = JSON.parse(await reader.readFile('package.json') || 'null');
    if (!pkg) return null;
    return new Set(['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'].flatMap((key) => Object.keys(pkg[key] || {})));
  } catch {
    return null;
  }
}

/** The errors as one message, for a refused write (the MCP shows it to Claude as it is). */
function refusal(report) {
  const errors = report.results.filter((entry) => entry.level === 'error');
  return `As verificações recusam esta escrita:\n${errors.map((entry) => `- ${entry.file ? `${entry.file}${entry.line ? `:${entry.line}` : ''} — ` : ''}${entry.message}`).join('\n')}`;
}

module.exports = { checkChange, checkRepository, rulesOf, packageOf, existsWith, packagesWith, refusal, summarise, LIMITS, SECRET_PATTERNS };
