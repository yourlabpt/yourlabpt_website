/**
 * The yourlab/ folder: how a project documents itself in its own repository.
 *
 * The repository is the single source of truth for everything written about a project —
 * purpose, context, ideas, questions and answers, fases, diagrams, database, workflows,
 * the mockup — and any person or AI may edit those files. The platform only reads them.
 * This module is that reading, and it is deliberately boring:
 *
 *   - pure: files in, snapshot out. No model, no network, no clock.
 *   - deterministic: the same files give the same snapshot, whatever order they came in.
 *   - forgiving and loud: a malformed file still yields what can be read, plus a finding
 *     that names the file, the line and what to write instead.
 *
 * The rules a writer follows live in the yourlab skills (lib/yourlab-skills.js), copied into every repository as
 * yourlab/GUIDE.md. A test keeps the two in step: every path read here is named there.
 *
 * It also writes the starting folder from what the platform already knows about a
 * project, so a project documented before this existed moves over without retyping.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const openspecFormat = require('./openspec-format');
const diagramKinds = require('./diagram-kinds');
const archifyDiagram = require('../public/archify-diagram');
const canvasModel = require('../public/nova/canvas-model');
const { promptDiff } = require('./work-snapshot');

const ROOT = 'yourlab';
const SPEC_PREFIX = 'openspec/specs/';
const GUIDE_PATH = `${ROOT}/GUIDE.md`;
const SNAPSHOT_VERSION = 1;
const MAX_TEXT_BYTES = 200 * 1024;
// Parts in one diagram: past this, split it into layers.
const BIG_DIAGRAM = 30;

const STAGES = ['idea', 'discovery', 'requirements', 'architecture', 'roadmap', 'implementation', 'validation', 'delivery', 'operations'];
const TYPES = { ideia: 'ideia', resgate: 'resgate', consolidacao: 'consolidacao', interno: 'interno' };
const PHASE_STATUS = { planeada: 'planned', 'em curso': 'in_progress', concluida: 'done' };
const PHASE_STATUS_WORD = { planned: 'planeada', in_progress: 'em curso', done: 'concluída' };
const QUESTION_STATE = { aberta: 'open', respondida: 'answered' };
const QUESTION_AUDIENCE = { cliente: 'client', equipa: 'team' };
// ADR status and kind as written in the file (pt-PT) → as the platform reads them.
const DECISION_STATUS = { proposta: 'proposed', aceite: 'accepted', rejeitada: 'rejected', substituida: 'superseded' };
const DECISION_STATUS_WORD = { proposed: 'proposta', accepted: 'aceite', rejected: 'rejeitada', superseded: 'substituída' };
// Nygard's five (fosa ch19 p.304–305): what makes a decision architecturally significant.
const DECISION_KIND = { estrutura: 'structure', caracteristicas: 'characteristics', dependencias: 'dependencies', interfaces: 'interfaces', construcao: 'construction' };
const DECISION_KIND_WORD = { structure: 'estrutura', characteristics: 'características', dependencies: 'dependências', interfaces: 'interfaces', construction: 'construção' };
// What an ADR settles among the decisions due before code (plan §2, the readiness gate).
const DECISION_TOPICS = ['estilo', 'comprar', 'dados', 'fronteiras', 'integracoes', 'seguranca', 'entrega'];
const IDEA_STATE = { nova: 'new', 'a explorar': 'exploring', aceite: 'accepted', rejeitada: 'rejected' };

// The requirement types the platform already works in — same ids as REQUIREMENT_TYPE_META
// in api.js, which serves their labels and prefixes to the browser. A requirement whose
// block carries no type= lands in 'undefined', so the gap is visible instead of guessed.
const REQUIREMENT_TYPES = ['stakeholder', 'functional', 'non_functional', 'test_case', 'undefined', 'out_of_scope'];

// Where each kind of file lives. The guide names every one of these.
const PATHS = {
  project: /^yourlab\/project\.md$/,
  ideas: /^yourlab\/ideas\.md$/,
  questions: /^yourlab\/questions\.md$/,
  // The project on one page, in plain words (public/nova/canvas-model.js). Optional: a box without text shows its artefacts.
  canvas: /^yourlab\/canvas\.md$/,
  database: /^yourlab\/database\.md$/,
  phase: /^yourlab\/phases\/(\d{2})-[a-z0-9-]+\.md$/,
  // A diagram is Archify JSON (.json, drawn by Archify) or, for the older ones, Mermaid (.mmd).
  diagram: /^yourlab\/diagrams\/[a-z0-9-]+\.(mmd|json)$/,
  workflow: /^yourlab\/workflows\/[a-z0-9-]+\.md$/,
  mockup: /^yourlab\/mockup\/[a-z0-9-]+\.html$/,
  // One architecture decision per file (ADR), numbered in the order they were raised.
  decision: /^yourlab\/decisions\/(\d{4})-[a-z0-9-]+\.md$/,
  // The approved versions of every artefact: written by the platform, read by everyone.
  versions: /^yourlab\/versions\.md$/,
  // What one task's work left behind, written by whoever did it (the master rule, lib/trace.js).
  session: /^yourlab\/sessions\/[a-z0-9-]+\.md$/,
  spec: /^openspec\/specs\/([^/]+)\/spec\.md$/,
};

/* ------------------------------------------------------------------ small readers */

function clean(value) {
  return String(value ?? '').trim();
}

/** Lowercase, accents off: «Propósito», «proposito» and «PROPÓSITO» are the same key. */
function key(value) {
  return clean(value).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function linesOf(content) {
  return String(content ?? '').replace(/\r\n?/g, '\n').split('\n');
}

function baseName(filePath) {
  return path.posix.basename(filePath).replace(/\.[^.]+$/, '');
}

function humanize(slug) {
  const words = String(slug).replace(/^\d+-/, '').replace(/-/g, ' ').trim();
  return words ? words[0].toUpperCase() + words.slice(1) : '';
}

function frontmatter(content) {
  const all = linesOf(content);
  if (all[0]?.trim() !== '---') return { data: {}, body: all, offset: 0, present: false, broken: false };
  const end = all.findIndex((line, index) => index > 0 && line.trim() === '---');
  if (end === -1) return { data: {}, body: all, offset: 0, present: true, broken: true };
  const data = {};
  for (const line of all.slice(1, end)) {
    const match = line.match(/^\s*([^:]+):\s*(.*)$/);
    if (match) data[key(match[1])] = clean(match[2]);
  }
  return { data, body: all.slice(end + 1), offset: end + 1, present: true, broken: false };
}

/** Splits lines on headings of one level. `line` is 1-based, in the whole file. */
function sectionsOf(lines, offset, level) {
  const marker = `${'#'.repeat(level)} `;
  const sections = [];
  const before = [];
  let current = null;
  lines.forEach((line, index) => {
    if (line.startsWith(marker)) {
      current = { title: clean(line.slice(marker.length)), line: offset + index + 1, lines: [], offset: offset + index + 1 };
      sections.push(current);
    } else if (current) {
      current.lines.push(line);
    } else {
      before.push(line);
    }
  });
  return { sections, before };
}

function byTitle(sections) {
  const map = new Map();
  for (const section of sections) if (!map.has(key(section.title))) map.set(key(section.title), section);
  return map;
}

const FIELD = /^\s*[-*]\s+([^:]+):\s*(.*)$/;

function fieldsOf(lines = []) {
  const out = {};
  for (const line of lines) {
    const match = line.match(FIELD);
    if (match && !(key(match[1]) in out)) out[key(match[1])] = clean(match[2]);
  }
  return out;
}

/**
 * The text of a section, whole. `fields`: the names this kind of section uses for its own data
 * (`- Estado: aberta`), read apart; any other `- Nome: texto` is something a person wrote.
 */
function proseOf(lines = [], fields = []) {
  return lines.filter((line) => { const match = line.match(FIELD); return !match || !fields.includes(key(match[1])); }).join('\n').trim();
}

function bulletsOf(lines = []) {
  return lines
    .map((line) => line.match(/^\s*[-*]\s+(.*)$/))
    .filter(Boolean)
    .map((match) => clean(match[1]))
    .filter(Boolean);
}

function listOf(value) {
  // slugify('') falls back to a default name; an empty entry is no capability at all.
  return String(value || '').split(',').map(clean).filter(Boolean).map((entry) => openspecFormat.slugify(entry));
}

/* ------------------------------------------------------------------ one reader per kind */

function readProject(file, content, note) {
  const fm = frontmatter(content);
  if (!fm.present) note(file, 1, 'error', 'Falta o bloco inicial --- com name, client, type e stage ---.');
  if (fm.broken) note(file, 1, 'error', 'O bloco inicial --- não fecha. Termine-o com uma linha só com ---.');

  const type = TYPES[key(fm.data.type)] || '';
  if (!type) note(file, 1, 'warning', 'type deve ser ideia, resgate, consolidacao ou interno.');
  const stage = STAGES.includes(key(fm.data.stage)) ? key(fm.data.stage) : '';
  if (!stage) note(file, 1, 'warning', `stage deve ser um de: ${STAGES.join(', ')}.`);

  const { sections } = sectionsOf(fm.body, fm.offset, 2);
  const map = byTitle(sections);
  const purpose = proseOf(map.get('proposito')?.lines);
  if (!purpose) note(file, 1, 'error', 'Falta a secção ## Propósito: um parágrafo sobre porque esta app existe e para quem.');

  return {
    name: clean(fm.data.name),
    client: clean(fm.data.client),
    type,
    stage,
    purpose,
    context: proseOf(map.get('contexto')?.lines),
    risks: bulletsOf(map.get('riscos')?.lines),
    assumptions: bulletsOf(map.get('assuncoes')?.lines),
    success: bulletsOf(map.get('sucesso')?.lines),
    characteristics: characteristicsOf(file, map.get('caracteristicas'), note),
    deferred: deferredOf(file, map.get('adiado'), note),
  };
}

// `- Nome: porquê — como se verifica`; the verification may also follow ` -- `.
const CHECK_SPLIT = /\s+(?:—|–|--)\s+/;
const MAX_CHARACTERISTICS = 3;

/** Each bullet with the line it is on, so a finding can point at it. */
function bulletEntries(section) {
  if (!section) return [];
  return section.lines.map((text, index) => ({ match: text.match(/^\s*[-*]\s+(.*)$/), line: section.offset + index + 1 }))
    .filter((entry) => entry.match && clean(entry.match[1]))
    .map((entry) => ({ text: clean(entry.match[1]), line: entry.line }));
}

/** The few qualities the architecture must hold, and how each is checked (fosa ch5). */
function characteristicsOf(file, section, note) {
  const out = bulletEntries(section).map(({ text, line }) => {
    const colon = text.indexOf(':');
    const head = colon > 0 ? text.slice(0, colon) : text;
    const [why = '', ...rest] = (colon > 0 ? text.slice(colon + 1) : '').split(CHECK_SPLIT);
    const implicit = /\(impl[ií]cita\)/i.test(head);
    const entry = { name: clean(head.replace(/\(impl[ií]cita\)/i, '')), why: clean(why), check: clean(rest.join(' — ')), implicit, line };
    if (!entry.check) note(file, line, 'warning', `${entry.name}: diga como se verifica, depois de « — » (ex.: «- ${entry.name}: porquê — como se verifica»).`);
    return entry;
  });
  if (out.length > MAX_CHARACTERISTICS) {
    note(file, out[MAX_CHARACTERISTICS].line, 'warning', `${out.length} características: fique com as ${MAX_CHARACTERISTICS} que mais pesam. As outras passam a riscos ou assunções.`);
  }
  return out;
}

/** Decisions left open on purpose, each with what will force it (clean-arch ch15). */
function deferredOf(file, section, note) {
  return bulletEntries(section).map(({ text, line }) => {
    const colon = text.indexOf(':');
    const entry = { decision: clean(colon > 0 ? text.slice(0, colon) : text), trigger: clean(colon > 0 ? text.slice(colon + 1) : ''), line };
    if (!entry.trigger) note(file, line, 'warning', `${entry.decision}: diga o que obriga a decidir, depois de «:».`);
    return entry;
  });
}

function readIdeas(file, content, note) {
  const { sections } = sectionsOf(linesOf(content), 0, 2);
  return sections.map((section) => {
    const fields = fieldsOf(section.lines);
    const state = IDEA_STATE[key(fields.estado)] || '';
    if (fields.estado && !state) note(file, section.line, 'warning', 'Estado deve ser nova, a explorar, aceite ou rejeitada.');
    return { title: section.title, state: state || 'new', text: proseOf(section.lines, ['estado']), line: section.line };
  });
}

function readQuestions(file, content, note) {
  const { sections } = sectionsOf(linesOf(content), 0, 2);
  return sections.map((section) => {
    const fields = fieldsOf(section.lines);
    const answer = clean(fields.resposta);
    const state = QUESTION_STATE[key(fields.estado)] || (answer ? 'answered' : 'open');
    if (fields.estado && !QUESTION_STATE[key(fields.estado)]) {
      note(file, section.line, 'warning', 'Estado deve ser aberta ou respondida.');
    }
    if (state === 'answered' && !answer) note(file, section.line, 'warning', 'Está respondida mas falta - Resposta: …');
    return {
      question: section.title,
      audience: QUESTION_AUDIENCE[key(fields.para)] || 'team',
      state,
      answer,
      notes: proseOf(section.lines, ['para', 'estado', 'resposta']),
      line: section.line,
    };
  });
}

function readPhase(file, content, note) {
  const number = Number(file.match(PATHS.phase)[1]);
  const fm = frontmatter(content);
  if (!fm.present || fm.broken) note(file, 1, 'error', 'Falta o bloco inicial --- com title, weeks e status ---.');

  const title = clean(fm.data.title) || humanize(baseName(file));
  if (!clean(fm.data.title)) note(file, 1, 'warning', 'Falta title: — usei o nome do ficheiro.');

  const weeks = Number(fm.data.weeks);
  const weeksValid = Number.isInteger(weeks) && weeks > 0;
  if (fm.data.weeks !== undefined && !weeksValid) note(file, 1, 'warning', 'weeks deve ser um número inteiro de semanas.');

  const status = PHASE_STATUS[key(fm.data.status)] || '';
  if (fm.data.status && !status) note(file, 1, 'warning', 'status deve ser planeada, em curso ou concluída.');

  const { sections } = sectionsOf(fm.body, fm.offset, 2);
  const map = byTitle(sections);
  const featureSection = map.get('features');
  const features = featureSection
    ? sectionsOf(featureSection.lines, featureSection.offset, 3).sections.map((feature) => ({
      title: feature.title,
      requirements: listOf(fieldsOf(feature.lines).requisitos),
      text: proseOf(feature.lines, ['requisitos']),
      line: feature.line,
    }))
    : [];

  return {
    number,
    file,
    title,
    weeks: weeksValid ? weeks : 0,
    status: status || 'planned',
    objective: proseOf((map.get('objetivo') || map.get('objectivo'))?.lines),
    features,
    deliverables: bulletsOf(map.get('entregaveis')?.lines),
    // What must be true to close it; on close, what was learnt and measured (plan I7).
    closeCriteria: bulletsOf(map.get('criterios de fecho')?.lines),
    lesson: proseOf(map.get('licao')?.lines),
    measurement: proseOf(map.get('medicao')?.lines),
  };
}

/**
 * A phase as it is closed: status «concluída», and the lesson and the measurement appended.
 * Everything a person wrote stays as it was.
 */
function closePhase(content, { lesson, measurement }) {
  const lines = linesOf(content);
  const end = lines[0]?.trim() === '---' ? lines.findIndex((line, index) => index > 0 && line.trim() === '---') : -1;
  if (end < 0) throw new Error('A fase não tem o bloco inicial ---.');
  const head = lines.slice(1, end).filter((line) => key(line.split(':')[0]) !== 'status');
  const body = lines.slice(end + 1).join('\n').replace(/\s*$/, '');
  return `${['---', ...head, 'status: concluída', '---'].join('\n')}\n${body}\n\n## Lição\n${clean(lesson)}\n\n## Medição\n${clean(measurement)}\n`;
}

const MERMAID_START = /^(graph|flowchart|sequenceDiagram|classDiagram|stateDiagram(-v2)?|erDiagram|journey|gantt|pie|mindmap|timeline|C4Context|C4Container|C4Component|C4Dynamic|C4Deployment|quadrantChart|gitGraph)\b/;

/** An Archify diagram: its type, title and parts. Archify's own checks run when it draws. */
function readArchifyDiagram(file, content, note) {
  const read = archifyDiagram.parse(content);
  if (!read.diagram) note(file, 1, 'error', `${read.error} Um diagrama .json é o formato do Archify (veja GUIDE.md).`);
  else if (!read.type) note(file, 1, 'error', `diagram_type deve ser um de: ${archifyDiagram.TYPES.map((type) => type.id).join(', ')}.`);
  else if (!clean(read.diagram.meta?.title)) note(file, 1, 'warning', 'Sem título: escreva-o em meta.title, a dizer o tipo e o âmbito.');
  if (read.diagram && read.type) {
    // Measured: an architecture in automatic layout takes ~3 s at 12 parts, ~20 s at 24 (the
    // same with its positions fixed: ~0.3 s). Past what a person reads at once, it is two diagrams.
    const count = archifyDiagram.parts(read.diagram).length;
    if (count > BIG_DIAGRAM) {
      note(file, 1, 'warning', `${count} partes num diagrama: divida-o em camadas (uma parte abre noutro diagrama), até ${BIG_DIAGRAM} cada.`);
    }
    if (read.type.id === 'architecture') {
      for (const finding of c4Review(read.diagram, content)) note(file, finding.line, 'warning', `C4: ${finding.message}`);
    }
  }
  const title = clean(read.diagram?.meta?.title) || humanize(baseName(file).replace(/\.json$/, ''));
  return {
    file, title, format: 'archify',
    kind: read.type?.id || '', kindLabel: read.type?.label || '',
    parts: read.diagram && read.type ? archifyDiagram.parts(read.diagram).length : 0,
    source: String(content).trim(),
  };
}

/**
 * The C4 diagram review checklist (c4 ch18) on an architecture diagram, where the file can
 * answer it: a legend, every element named, every arrow labelled with its intent, and — on a
 * container diagram, where technology is the point — the technology of parts and arrows.
 * Warnings: a person reviews them; nothing is refused.
 */
const C4_TECH_TYPES = new Set(['frontend', 'backend', 'database', 'messagebus', 'cloud']);
function c4Review(diagram, content) {
  const lines = linesOf(content);
  const lineOf = (...needles) => {
    const index = lines.findIndex((line, at) => needles.every((needle, offset) => (lines[at + offset] || '').includes(needle) || lines.slice(at, at + 6).some((near) => near.includes(needle))) && line.includes(needles[0]));
    return index + 1;
  };
  const out = [];
  if (diagram.meta?.legend?.mode === 'hidden') out.push({ line: lineOf('"legend"'), message: 'a legenda está escondida: sem ela, as cores e formas não se lêem.' });
  const containers = /contentor|container/i.test(clean(diagram.meta?.title));
  for (const part of diagram.components || []) {
    if (!clean(part.label)) out.push({ line: lineOf(`"id": "${part.id}"`), message: `a peça «${part.id}» não tem nome (label).` });
    else if (containers && C4_TECH_TYPES.has(part.type) && !clean(part.sublabel)) {
      out.push({ line: lineOf(`"id": "${part.id}"`), message: `«${part.label}»: diga o que faz e com que tecnologia (sublabel), num diagrama de contentores.` });
    }
  }
  for (const link of diagram.connections || []) {
    const line = lineOf(`"from": "${link.from}"`, `"to": "${link.to}"`);
    const label = clean(link.label);
    if (!label) out.push({ line, message: `a seta ${link.from} → ${link.to} não diz para quê (label).` });
    else if (containers && !/·|\bvia\b|https?|sql|grpc|json|amqp|smtp|tcp|websocket|rest|browser/i.test(label)) {
      out.push({ line, message: `a seta ${link.from} → ${link.to} («${label}»): acrescente a tecnologia, ex.: «${label} · HTTPS».` });
    }
  }
  return out;
}

function readDiagram(file, content, note) {
  if (file.endsWith('.json')) return readArchifyDiagram(file, content, note);
  const lines = linesOf(content);
  // `%% title:` wins; an older file may name itself on its first bare `%%` line.
  const titled = lines.find((line) => /^%%\s*title:/i.test(line.trim()));
  const bare = lines.find((line) => /^%%\s*/.test(line.trim()) && !/^%%\s*\w+:/.test(line.trim()));
  const titleMatch = (titled || bare)?.trim().match(/^%%\s*(?:title:\s*)?(.+)$/i);
  const firstStatement = lines.map((line) => line.trim()).find((line) => line && !line.startsWith('%%')) || '';
  if (!MERMAID_START.test(firstStatement)) note(file, 1, 'warning', 'Não parece Mermaid: a primeira linha deve ser flowchart, sequenceDiagram, erDiagram…');
  for (const finding of diagramKinds.check(content)) note(file, finding.line, finding.level, finding.message);
  const kind = diagramKinds.kindOf(content);
  return { file, title: clean(titleMatch?.[1]) || humanize(baseName(file)), format: 'mermaid', kind: kind?.id || '', kindLabel: kind?.label || '', source: String(content).trim() };
}

/* ------------------------------------------------------------------ versions.md */

const VERSIONS_PATH = `${ROOT}/versions.md`;
const VERSIONS_HEAD = `# Versões aprovadas

Cada linha é uma versão de um artefacto que uma pessoa aprovou. A plataforma escreve-as
quando se carrega em «Aprovar esta versão»: não as altere à mão. O que vem a seguir na
linha dos artefactos (GUIDE.md) parte das versões aprovadas.

| Artefacto | Versão | Conteúdo | Commit | Data | Por | Nota |
|---|---|---|---|---|---|---|
`;

/** One row per approval: { file, version, sha, commit, at, by, note }. */
function readVersions(file, content, note) {
  const out = [];
  for (const [index, line] of linesOf(content).entries()) {
    const text = line.trim();
    if (!text.startsWith('|') || /^\|\s*:?-{2,}/.test(text) || /^\|\s*Artefacto\s*\|/i.test(text)) continue;
    const [artefact = '', version = '', sha = '', commit = '', at = '', by = '', remark = ''] = text.replace(/^\||\|$/g, '').split('|').map(clean);
    const number = Number(String(version).replace(/^v/i, ''));
    if (!artefact || !number || !/^[0-9a-f]{8,64}$/i.test(sha)) {
      note(file, index + 1, 'warning', 'Linha de versão ilegível: | ficheiro | vN | conteúdo | commit | data | por | nota |.');
      continue;
    }
    out.push({ file: artefact.replace(/^`|`$/g, ''), version: number, sha: sha.toLowerCase(), commit: commit.replace(/^`|`$/g, ''), at, by, note: remark });
  }
  return out;
}

/** versions.md with one more row. Table cells never carry a `|` or a line break. */
function appendVersion(content, entry) {
  const cell = (value) => String(value ?? '').replace(/\s*[|\n\r]+\s*/g, ' ').trim();
  const base = String(content || '').trim() ? String(content).replace(/\s*$/, '\n') : VERSIONS_HEAD;
  return `${base}| ${cell(entry.file)} | v${entry.version} | ${cell(entry.sha)} | ${cell(entry.commit)} | ${cell(entry.at)} | ${cell(entry.by)} | ${cell(entry.note)} |\n`;
}

/** yourlab/canvas.md: one section per box, checked against the box names. */
function readCanvas(file, content, note) {
  return canvasModel.parse(content, (line, message) => note(file, line, 'warning', message));
}

function readDatabase(file, content, note) {
  const { sections } = sectionsOf(linesOf(content), 0, 2);
  const entities = sections.map((section) => {
    const name = clean(section.title.replace(/^entidade:\s*/i, ''));
    const rows = section.lines.filter((line) => line.trim().startsWith('|'));
    const fields = rows
      .map((row) => row.trim().replace(/^\||\|$/g, '').split('|').map(clean))
      .filter((cells) => cells.length && !cells.every((cell) => /^:?-{2,}:?$/.test(cell)))
      .slice(1)
      .map(([field = '', type = '', notes = '']) => ({ name: field, type, notes }))
      .filter((field) => field.name);
    if (!fields.length) note(file, section.line, 'warning', `A entidade ${name} não tem a tabela | Campo | Tipo | Notas |.`);
    return {
      name,
      fields,
      notes: section.lines.filter((line) => !line.trim().startsWith('|')).join('\n').trim(),
      line: section.line,
    };
  });
  if (!entities.length) note(file, 1, 'warning', 'Sem entidades: cada uma é uma secção ## Entidade: Nome.');
  return { entities };
}

function readWorkflow(file, content, note) {
  const lines = linesOf(content);
  const titleLine = lines.find((line) => line.startsWith('# '));
  const steps = lines.map((line) => line.match(/^\s*\d+[.)]\s+(.*)$/)).filter(Boolean).map((match) => clean(match[1]));
  if (!steps.length) note(file, 1, 'warning', 'Sem passos: escreva-os como lista numerada 1. 2. 3.');
  return { file, title: clean(titleLine?.slice(2)) || humanize(baseName(file)), steps, text: String(content).trim() };
}

const SESSION_SECTIONS = [['request', 'Pedido', 'o que foi pedido'], ['code', 'Código', 'cada ficheiro e o que mudou, ou «Nenhum»'], ['artefacts', 'Artefactos', 'cada um e o que mudou, ou «Nenhum: porquê»'],
  ['decisions', 'Decisões', 'cada escolha e a razão, ou «Nenhuma»'], ['requirements', 'Requisitos', 'os ids que cobre, ou «Nenhum»'], ['tests', 'Testes', 'o que correu e o resultado, ou «Não corridos: porquê»']];

/** A session record: what was asked, what changed and why. Every section is there and filled in. */
function readSession(file, content, note) {
  const { data, body, offset } = frontmatter(content);
  const { sections } = sectionsOf(body, offset, 2);
  const titleLine = body.find((line) => line.startsWith('# '));
  if (!data.task) note(file, 1, 'error', 'Falta «task:» no topo: o id da tarefa (witem_…).');
  const out = { file, title: clean(titleLine?.slice(2)) || humanize(baseName(file)), task: clean(data.task), date: clean(data.date) };
  for (const [field, title, hint] of SESSION_SECTIONS) {
    const found = sections.find((section) => key(section.title) === key(title));
    const lines = (found?.lines || []).map((line) => clean(line.replace(/^\s*[-*]\s+/, ''))).filter((line) => line && !/^(…|\.\.\.)/.test(line));
    if (!lines.length) note(file, found?.line || 1, 'error', `${found ? 'Por preencher' : 'Falta'}: ## ${title} — ${hint}.`);
    out[field] = field === 'request' ? lines.join(' ') : lines;
  }
  return out;
}

/** The record to fill in for a task: its sections, each with what goes there. */
function sessionTemplate({ task = '', title = '', date = '' }) {
  return [`---\ntask: ${task}\ndate: ${date}\n---\n\n# ${title}`, ...SESSION_SECTIONS.map(([field, name, hint]) => `## ${name}\n${field === 'request' ? '' : '- '}… ${hint}`)].join('\n\n') + '\n';
}

function sessionPath({ task = '', title = '', date = '' }) {
  const slug = openspecFormat.slugify(title).slice(0, 40).replace(/-+$/, '') || 'tarefa';
  const short = String(task).replace(/^witem_/, '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8);
  return `${ROOT}/sessions/${date}-${slug}${short ? `-${short}` : ''}.md`;
}

function readMockupScreen(file, content, note) {
  const title = clean(String(content).match(/<title>([\s\S]*?)<\/title>/i)?.[1]);
  if (/<script\b/i.test(content)) note(file, 1, 'warning', 'Os scripts não correm no mockup: fica só o ecrã estático.');
  if (/(src|href)\s*=\s*["']https?:/i.test(content)) {
    note(file, 1, 'warning', 'Nada é carregado da internet no mockup: use SVG inline ou data: URIs.');
  }
  const name = path.posix.basename(file);
  return { file: name, title: title || humanize(baseName(file)), entry: name === 'index.html' };
}

/** One ADR (fosa ch19 p.305–311): title, status, context, decision, consequences, compliance. */
function readDecision(file, content, note) {
  const number = Number(file.match(PATHS.decision)[1]);
  const fm = frontmatter(content);
  if (!fm.present) note(file, 1, 'error', 'Falta o bloco inicial --- com status e kind ---.');
  if (fm.broken) note(file, 1, 'error', 'O bloco inicial --- não fecha. Termine-o com uma linha só com ---.');
  const status = DECISION_STATUS[key(fm.data.status)] || '';
  if (!status) note(file, 1, 'error', 'status deve ser proposta, aceite, rejeitada ou substituída.');
  const kind = DECISION_KIND[key(fm.data.kind)] || '';
  if (!kind) note(file, 1, 'warning', 'kind deve ser estrutura, características, dependências, interfaces ou construção.');
  const topic = key(fm.data.topic).replace(/ç/g, 'c');
  if (topic && !DECISION_TOPICS.includes(topic)) note(file, 1, 'warning', `topic deve ser um de: ${DECISION_TOPICS.join(', ')}.`);
  const ref = (value) => { const n = Number(String(value || '').replace(/\D/g, '')); return n > 0 ? n : 0; };

  const { sections, before } = sectionsOf(fm.body, fm.offset, 2);
  const heading = before.find((line) => line.startsWith('# '));
  const title = clean(heading ? heading.slice(2).replace(/^\d+\.?\s*/, '') : '') || humanize(baseName(file).replace(/^\d{4}-/, ''));
  const map = byTitle(sections);
  const decision = proseOf(map.get('decisao')?.lines);
  if (!decision) note(file, 1, 'error', 'Falta a secção ## Decisão: «Vamos …» e porquê.');
  const checks = bulletsOf(map.get('conformidade')?.lines).map((line) => clean(line.replace(/^verifica[cç][aã]o:\s*/i, ''))).filter(Boolean);
  const approvedBy = clean(fm.data.approved_by);
  if (status === 'accepted' && !approvedBy) note(file, 1, 'warning', 'Aceite sem approved_by: aceite-a na plataforma (Decisões), que regista quem.');

  return {
    file,
    number,
    title,
    status,
    kind,
    topic: DECISION_TOPICS.includes(topic) ? topic : '',
    supersedes: ref(fm.data.supersedes),
    supersededBy: ref(fm.data.superseded_by),
    author: clean(fm.data.author),
    approvedBy,
    date: clean(fm.data.date),
    decided: clean(fm.data.decided),
    task: clean(fm.data.task),
    context: proseOf(map.get('contexto')?.lines),
    decision,
    consequences: proseOf(map.get('consequencias')?.lines),
    checks,
  };
}

function readSpec(file, content, note) {
  const capability = file.match(PATHS.spec)[1];
  const spec = openspecFormat.parseSpec(content, { capability });
  // parseSpec defaults a typeless requirement to functional. The blocks say what was
  // actually written, so an untyped one is reported as such rather than assumed.
  const declaresType = String(content).split(/^### Requirement:/m).slice(1)
    .map((block) => /<!--\s*yourlab:[^>]*\btype=/.test(block));

  return {
    capability: spec.capability || capability,
    title: spec.title || humanize(capability),
    purpose: /^por definir\.?$/i.test(clean(spec.purpose)) ? '' : clean(spec.purpose),
    requirements: spec.requirements.map((requirement, index) => {
      const declared = declaresType[index] === true;
      const type = declared && REQUIREMENT_TYPES.includes(key(requirement.type)) ? key(requirement.type) : 'undefined';
      if (!declared) {
        note(file, 0, 'warning', `«${clean(requirement.title)}» não diz o tipo. Acrescente <!-- yourlab: type=functional --> (ou stakeholder, non_functional, test_case, out_of_scope).`);
      }
      return {
        id: clean(requirement.id),
        title: clean(requirement.title) || clean(requirement.shall).slice(0, 120),
        type,
        module: clean(requirement.module),
        priority: clean(requirement.priority),
        shall: clean(requirement.shall),
        rationale: clean(requirement.rationale),
        code: clean(requirement.code),
        scenarios: (requirement.scenarios || []).map((scenario) => ({
          title: clean(scenario.title),
          when: clean(scenario.when),
          then: clean(scenario.then),
        })),
      };
    }),
  };
}

/* ------------------------------------------------------------------ the whole folder */

function kindOf(filePath) {
  if (filePath === GUIDE_PATH) return 'guide';
  for (const [kind, pattern] of Object.entries(PATHS)) if (pattern.test(filePath)) return kind;
  return '';
}

/** The files the platform owns (the guide, the approvals); a person edits everything else. */
function isWritablePath(filePath) {
  const kind = kindOf(filePath);
  return Boolean(kind) && kind !== 'guide' && kind !== 'versions';
}

/** Whether a path is one the platform reads — used to decide what to fetch at all. */
function isReadablePath(filePath) {
  return Boolean(kindOf(filePath)) || filePath.startsWith(`${ROOT}/`);
}

function digest(content) {
  return crypto.createHash('sha256').update(String(content)).digest('hex').slice(0, 12);
}

/**
 * Reads a set of files into the project's snapshot.
 *
 * @param files  [{ path, content }] — any order; only yourlab/ and openspec/specs/ matter
 */
function readWorkspace(files = []) {
  const unique = new Map();
  for (const file of files) if (file && file.path) unique.set(String(file.path), String(file.content ?? ''));
  const ordered = [...unique.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  const findings = [];
  const note = (file, line, level, message) => findings.push({ file, line, level, message });

  const snapshot = {
    version: SNAPSHOT_VERSION,
    initialized: false,
    project: null,
    ideas: [],
    questions: [],
    phases: [],
    diagrams: [],
    database: null,
    workflows: [],
    mockup: { entry: '', screens: [] },
    requirements: [],
    decisions: [],
    sessions: [],
    canvas: null,
    files: [],
    approvals: [],
    findings,
    contentHash: '',
  };

  for (const [filePath, content] of ordered) {
    const kind = kindOf(filePath);
    if (!kind && !filePath.startsWith(`${ROOT}/`)) continue;
    const bytes = Buffer.byteLength(content, 'utf8');
    snapshot.files.push({ path: filePath, bytes, sha: digest(content) });

    if (!kind) {
      note(filePath, 0, 'warning', 'Ficheiro ignorado: não é um dos ficheiros do GUIDE.md (nome em minúsculas, palavras com -).');
      continue;
    }
    if (kind === 'guide') {
      // The rules move on; a repository keeps whatever version it was given until refreshed.
      if (digest(content) !== digest(guide())) note(filePath, 1, 'warning', 'GUIDE.md é de uma versão anterior das regras. Documentação → Actualizar o guia (ou yourlab.js init).');
      continue;
    }
    if (bytes > MAX_TEXT_BYTES) {
      note(filePath, 0, 'warning', `Ficheiro ignorado: tem mais de ${Math.round(MAX_TEXT_BYTES / 1024)} KB.`);
      continue;
    }

    if (kind === 'project') snapshot.project = readProject(filePath, content, note);
    else if (kind === 'ideas') snapshot.ideas = readIdeas(filePath, content, note);
    else if (kind === 'questions') snapshot.questions = readQuestions(filePath, content, note);
    else if (kind === 'canvas') snapshot.canvas = readCanvas(filePath, content, note);
    else if (kind === 'database') snapshot.database = readDatabase(filePath, content, note);
    else if (kind === 'phase') snapshot.phases.push(readPhase(filePath, content, note));
    else if (kind === 'diagram') snapshot.diagrams.push(readDiagram(filePath, content, note));
    else if (kind === 'workflow') snapshot.workflows.push(readWorkflow(filePath, content, note));
    else if (kind === 'mockup') snapshot.mockup.screens.push(readMockupScreen(filePath, content, note));
    else if (kind === 'spec') snapshot.requirements.push(readSpec(filePath, content, note));
    else if (kind === 'decision') snapshot.decisions.push(readDecision(filePath, content, note));
    else if (kind === 'session') snapshot.sessions.push(readSession(filePath, content, note));
    else if (kind === 'versions') snapshot.approvals = readVersions(filePath, content, note);
  }

  const hasFolder = snapshot.files.some((file) => file.path.startsWith(`${ROOT}/`));
  snapshot.initialized = Boolean(snapshot.project);
  if (!hasFolder) {
    note(ROOT, 0, 'info', 'Este repositório ainda não tem a pasta yourlab/. Crie-a a partir da plataforma ou siga o GUIDE.md.');
  } else if (!snapshot.project) {
    note(`${ROOT}/project.md`, 0, 'error', 'Falta yourlab/project.md — é o ficheiro que diz o que a app é.');
  }

  // Order that does not depend on how the files arrived.
  snapshot.phases.sort((a, b) => a.number - b.number || (a.file < b.file ? -1 : 1));
  const seen = new Map();
  for (const phase of snapshot.phases) {
    if (seen.has(phase.number)) note(phase.file, 0, 'warning', `Dois ficheiros com o número ${String(phase.number).padStart(2, '0')}: ${seen.get(phase.number)} e este.`);
    else seen.set(phase.number, phase.file);
  }
  snapshot.mockup.screens.sort((a, b) => (b.entry - a.entry) || (a.file < b.file ? -1 : 1));
  snapshot.mockup.entry = snapshot.mockup.screens.find((screen) => screen.entry)?.file || '';
  if (snapshot.mockup.screens.length && !snapshot.mockup.entry) {
    note(`${ROOT}/mockup`, 0, 'warning', 'O mockup não tem index.html — é o primeiro ecrã que a plataforma abre.');
  }

  // ADRs: one number each, and a supersede is written on both sides.
  const byNumber = new Map();
  for (const adr of snapshot.decisions) {
    if (byNumber.has(adr.number)) note(adr.file, 0, 'warning', `Dois ADRs com o número ${String(adr.number).padStart(4, '0')}: ${byNumber.get(adr.number).file} e este.`);
    else byNumber.set(adr.number, adr);
  }
  for (const adr of snapshot.decisions) {
    const old = adr.supersedes ? byNumber.get(adr.supersedes) : null;
    if (adr.supersedes && !old) note(adr.file, 1, 'warning', `supersedes: o ADR ${adr.supersedes} não existe.`);
    if (old && adr.status === 'accepted' && old.supersededBy !== adr.number) note(old.file, 1, 'warning', `O ADR ${adr.number} substitui este: falta superseded_by: ${adr.number}.`);
  }

  // A feature pointing at a capability that does not exist is a broken link.
  const capabilities = new Set(snapshot.requirements.map((spec) => spec.capability));
  for (const phase of snapshot.phases) {
    for (const feature of phase.features) {
      for (const capability of feature.requirements) {
        if (!capabilities.has(capability)) {
          note(phase.file, feature.line, 'warning', `Requisitos: ${capability} não existe em openspec/specs/.`);
        }
      }
    }
  }

  const levelOrder = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0)
    || a.line - b.line
    || levelOrder[a.level] - levelOrder[b.level]
    || (a.message < b.message ? -1 : 1));

  snapshot.contentHash = digest(snapshot.files.map((file) => `${file.path}:${file.sha}`).join('\n'));
  return snapshot;
}

/* ------------------------------------------------------------------ an edit becomes a task */

// What an edit to each kind of file asks of the code. The artefact side comes from the
// snapshot's own links; this is the rest.
const CODE_AREA = {
  mockup: 'Interface: os ecrãs e a navegação entre eles.',
  database: 'Modelo de dados e as migrações.',
};

/**
 * What else an edit puts in doubt, read from the links the files already declare: a
 * requirement file is used by the fases whose features name its capability; a fase uses
 * the capabilities its features name. Nothing is guessed.
 */
function impactOfEdit(filePath, snapshot) {
  const kind = kindOf(filePath);
  const phases = snapshot?.phases || [];
  if (kind === 'spec') {
    const capability = filePath.match(PATHS.spec)[1];
    return {
      artefacts: phases.filter((phase) => phase.features.some((feature) => feature.requirements.includes(capability))).map((phase) => phase.file),
      code: [`Código e testes da capacidade ${capability}.`],
    };
  }
  if (kind === 'phase') {
    const phase = phases.find((entry) => entry.file === filePath);
    const capabilities = [...new Set((phase?.features || []).flatMap((feature) => feature.requirements))].sort();
    return {
      artefacts: capabilities.map((capability) => `openspec/specs/${capability}/spec.md`),
      code: capabilities.length ? ['Código das features desta fase.'] : [],
    };
  }
  if (kind === 'diagram' || kind === 'workflow') {
    // The code its blocks point at (sources, «Código:»); none, nothing to bring in line.
    const { linksOf } = require('./artefact-drift'); // here: artefact-drift is read by modules this one feeds
    const folders = [...new Set(linksOf(snapshot).filter((link) => link.artefact === filePath).map((link) => link.folder))];
    return { artefacts: [], code: folders.map((folder) => `\`${folder}\``) };
  }
  return { artefacts: [], code: CODE_AREA[kind] ? [CODE_AREA[kind]] : [] };
}

/**
 * The task a saved edit leaves behind: the diff, and what it puts in doubt. Null when
 * the text did not actually change, so saving twice never makes two tasks.
 */
function taskFromEdit({ filePath, before, after, snapshot }) {
  // An ADR waits for its ruling (Aceitar / Rejeitar): a review task on top would be the same thing twice.
  if (kindOf(filePath) === 'decision') return null;
  const diff = promptDiff(String(before ?? ''), String(after ?? ''));
  if (!diff) return null;
  const impact = impactOfEdit(filePath, snapshot);
  // Nothing depends on it: there is nothing to bring in line, so no task (it would only make work up).
  if (!impact.artefacts.length && !impact.code.length) return null;
  const lines = [`\`${filePath}\` mudou. Ponha de acordo com ela:`];
  if (impact.artefacts.length) lines.push(...impact.artefacts.map((entry) => `- \`${entry}\``));
  if (impact.code.length) lines.push(...impact.code.map((entry) => `- ${entry}`));
  lines.push('', '```diff', diff, '```');
  return {
    title: `Aplicar: ${path.posix.basename(filePath)}`,
    descriptionMarkdown: lines.join('\n'),
    impact,
    diff,
  };
}

/* ------------------------------------------------------------------ writing the starting folder */

let guideText = '';
function guide() {
  // One source: the yourlab skills the platform pins (lib/yourlab-skills.js).
  if (!guideText) guideText = require('./yourlab-skills').guideText();
  return guideText;
}

/**
 * The two files every local AI tool reads first, pointing it at the constitution.
 * Written only when absent: an AGENTS.md or CLAUDE.md someone wrote is never replaced.
 */
const POINTERS = {
  'AGENTS.md': [
    '# Agents',
    '',
    'This repository documents itself in `yourlab/` (requirements in `openspec/specs/`).',
    'Before changing anything, read `yourlab/GUIDE.md`: it says what each file holds and',
    'how diagrams are drawn (Archify JSON in `yourlab/diagrams/*.json`).',
    '',
    'With the YourLab MCP connected (server `yourlab`), change documents through it, not',
    'through git: `ler_projecto` → `ler_artefacto` → `guardar_artefacto` (one whole file, with',
    'the `sha` you read) → `verificar`. Code goes through a task: `ler_tarefa` →',
    '`escrever_ficheiros`. The platform commits, checks the format and leaves each change',
    'for a person to review.',
    '',
    'Without the MCP: after changing code, update the artefacts linked to it in the same',
    'commit («The constitution» in the GUIDE) and run `node <platform>/bin/yourlab.js check .`.',
    '',
  ].join('\n'),
  // Claude Code reads CLAUDE.md; this one imports the same instructions.
  'CLAUDE.md': '@AGENTS.md\n',
};
// What the platform wrote before: a file still exactly like one of these is replaced.
const FORMER_POINTERS = new Set([
  [
    '# Agents',
    '',
    'This repository documents itself in `yourlab/` (requirements in `openspec/specs/`).',
    'Before changing code, read `yourlab/GUIDE.md`. After changing code, update the',
    'artefacts linked to what you changed, in the same commit — the GUIDE says how',
    '(«The constitution»). When the YourLab command is available, run',
    '`node <platform>/bin/yourlab.js check .` before committing.',
    '',
  ].join('\n'),
]);
const isFormerPointer = (content) => FORMER_POINTERS.has(String(content || ''));
const POINTER_LINE = 'yourlab/GUIDE.md';

function frontmatterBlock(entries) {
  return ['---', ...entries.filter(([, value]) => value !== '' && value !== undefined).map(([k, v]) => `${k}: ${v}`), '---'].join('\n');
}

function bulletLines(items) {
  return items.map((item) => `- ${clean(item)}`).join('\n');
}

function serializeProject(project = {}) {
  const parts = [
    frontmatterBlock([
      ['name', clean(project.name)],
      ['client', clean(project.clientName || project.client)],
      ['type', TYPES[key(project.type)] || 'ideia'],
      ['stage', STAGES.includes(key(project.stage)) ? key(project.stage) : 'idea'],
    ]),
    '',
    '## Propósito',
    clean(project.purpose || project.description) || 'Porque esta app existe e para quem — um parágrafo.',
  ];
  if (clean(project.context)) parts.push('', '## Contexto', clean(project.context));
  const risks = (project.risks || []).map((risk) => (typeof risk === 'string' ? risk : risk?.description || risk?.title)).filter(Boolean);
  if (risks.length) parts.push('', '## Riscos', bulletLines(risks));
  const assumptions = (project.assumptions || []).map((entry) => (typeof entry === 'string' ? entry : entry?.description || entry?.title)).filter(Boolean);
  if (assumptions.length) parts.push('', '## Assunções', bulletLines(assumptions));
  const success = (project.success || []).filter((entry) => clean(entry));
  if (success.length) parts.push('', '## Sucesso', bulletLines(success));
  const characteristics = Array.isArray(project.characteristics) ? project.characteristics : IMPLICIT_CHARACTERISTICS;
  if (characteristics.length) {
    parts.push('', '## Características', characteristics.map((entry) => (typeof entry === 'string' ? `- ${clean(entry)}`
      : `- ${clean(entry.name)}${entry.implicit ? ' (implícita)' : ''}: ${clean(entry.why)} — ${clean(entry.check)}`)).join('\n'));
  }
  const deferred = (project.deferred || []).map((entry) => (typeof entry === 'string' ? entry : `${clean(entry.decision)}: ${clean(entry.trigger)}`)).filter(Boolean);
  if (deferred.length) parts.push('', '## Adiado', bulletLines(deferred));
  return `${parts.join('\n')}\n`;
}

// What every YourLab project holds without the client saying it: a closed budget and a first
// version in 4–6 weeks (simplicity, feasibility), and a system the client owns and runs (fosa ch5,
// «time and budget» → simplicity, feasibility). A person confirms or replaces them.
const IMPLICIT_CHARACTERISTICS = [
  { name: 'Simplicidade', implicit: true, why: 'orçamento fechado e primeira versão em 4–6 semanas', check: 'cada módulo novo tem uma decisão «porque não uma ferramenta que já existe?»' },
  { name: 'Exequibilidade', implicit: true, why: 'equipa pequena e prazo curto', check: 'a primeira fase cabe nas semanas combinadas' },
  { name: 'Facilidade de entrega', implicit: true, why: 'o cliente fica com o sistema e o código', check: 'instala-se e actualiza-se com um comando, com volta atrás' },
];

/* ------------------------------------------------------------------ ADRs */

const DECISION_DIR = `${ROOT}/decisions/`;
// The compliance line a new ADR starts with, until a person says how it is checked.
const MANUAL_PLACEHOLDER = 'o que se revê, e quando';
// Only the platform moves these: a person or an AI proposes, a signed-in person rules (fosa ch19 p.307–308).
const DECISION_OWNED = ['status', 'approved_by', 'superseded_by'];

/** An ADR as a file. `status`/`kind` in the platform's words (proposed, construction…). */
function serializeDecision(adr = {}) {
  const head = frontmatterBlock([
    ['status', DECISION_STATUS_WORD[adr.status] || 'proposta'],
    ['kind', DECISION_KIND_WORD[adr.kind] || ''],
    ['topic', DECISION_TOPICS.includes(adr.topic) ? adr.topic : ''],
    ['supersedes', adr.supersedes ? String(adr.supersedes).padStart(4, '0') : ''],
    ['superseded_by', adr.supersededBy ? String(adr.supersededBy).padStart(4, '0') : ''],
    ['author', clean(adr.author)],
    ['approved_by', clean(adr.approvedBy)],
    ['date', clean(adr.date)],
    ['task', clean(adr.task)],
  ]);
  const checks = (adr.checks || []).map((check) => `- Verificação: ${clean(check)}`);
  return [
    head, '',
    `# ${String(adr.number || 0).padStart(4, '0')}. ${clean(adr.title)}`, '',
    '## Contexto', clean(adr.context) || 'O que obriga a decidir, e as alternativas.', '',
    '## Decisão', clean(adr.decision) || 'Vamos … — e porquê (técnico e para o negócio).', '',
    '## Consequências', clean(adr.consequences) || 'O que ganhamos, o que perdemos, o que fica mais difícil.', '',
    '## Conformidade', checks.length ? checks.join('\n') : `- Verificação: manual — ${MANUAL_PLACEHOLDER}`, '',
  ].join('\n');
}

/** The next free ADR number and its path, from the files the project has. */
function nextDecisionPath(existingPaths = [], title = '') {
  const numbers = existingPaths.map((p) => String(p).match(PATHS.decision)).filter(Boolean).map((m) => Number(m[1]));
  const number = (numbers.length ? Math.max(...numbers) : 0) + 1;
  const slug = openspecFormat.slugify(clean(title) || 'decisao').slice(0, 50).replace(/-+$/, '') || 'decisao';
  return { number, path: `${DECISION_DIR}${String(number).padStart(4, '0')}-${slug}.md` };
}

/** Sets frontmatter fields in an ADR's text, keeping everything else as it was written. */
function setDecisionFields(content, patch = {}) {
  const lines = linesOf(content);
  const end = lines[0]?.trim() === '---' ? lines.findIndex((line, index) => index > 0 && line.trim() === '---') : -1;
  if (end < 0) throw new Error('O ADR não tem o bloco inicial ---.');
  const head = lines.slice(1, end);
  for (const [field, value] of Object.entries(patch)) {
    const at = head.findIndex((line) => key(line.split(':')[0]) === key(field));
    const line = `${field}: ${value}`;
    if (at >= 0) head[at] = line; else head.push(line);
  }
  return ['---', ...head.filter((line) => !/^\s*[^:]+:\s*$/.test(line)), '---', ...lines.slice(end + 1)].join('\n');
}

/**
 * Why a write to an ADR is refused, or '' when it is fine. A new ADR starts as a proposal;
 * an existing one keeps its status, approver and supersede link: only the rule route moves them.
 */
function decisionWriteProblem(filePath, before, after) {
  if (!PATHS.decision.test(filePath)) return '';
  const was = frontmatter(before || '').data;
  const now = frontmatter(after || '').data;
  if (!String(before || '').trim()) {
    if (key(now.status) !== 'proposta' || clean(now.approved_by) || clean(now.superseded_by)) {
      return `${filePath}: um ADR novo é sempre status: proposta, sem approved_by nem superseded_by. Aceitar é de uma pessoa, em Decisões.`;
    }
    return '';
  }
  const moved = DECISION_OWNED.filter((field) => key(was[key(field)]) !== key(now[key(field)]));
  return moved.length ? `${filePath}: ${moved.join(', ')} só ${moved.length > 1 ? 'mudam' : 'muda'} em Decisões (Aceitar, Rejeitar), não ao editar.` : '';
}

/** The two decisions every project starts from: ARC-01 and USE-01, proposed for the team to rule on. */
function starterDecisions(existingPaths = [], { author = 'YourLab', date = '' } = {}) {
  const paths = [...existingPaths];
  const out = [];
  const add = (fields) => {
    const { number, path: filePath } = nextDecisionPath(paths, fields.title);
    paths.push(filePath);
    out.push({ path: filePath, content: serializeDecision({ ...fields, number, status: 'proposed', author, date }) });
  };
  add({
    title: 'Monólito modular, SQLite até medir',
    kind: 'structure',
    topic: 'estilo',
    context: 'Uma equipa pequena, orçamento fechado e primeira versão em 4–6 semanas. Microserviços ou uma base de dados distribuída custam operação que a primeira versão não paga.',
    decision: 'Vamos construir uma única aplicação web, dividida em módulos (um por sistema externo), com SQLite. Passamos a Postgres quando a concorrência ou o volume medidos o pedirem. Regra ARC-01.',
    consequences: 'Um só deploy e uma só base para fazer backup. Os módulos não se importam uns aos outros por dentro; se um dia um sair, sai por essa fronteira. Escritas muito concorrentes ficam como limite conhecido.',
    checks: ['manual — revisto no fecho de cada fase: há um só processo a correr e uma só base de dados'],
  });
  add({
    title: 'Porque não uma ferramenta que já existe?',
    kind: 'construction',
    topic: 'comprar',
    context: 'Cada módulo construído é código para manter. Muitas necessidades já têm uma ferramenta pronta que o cliente pode usar.',
    decision: 'Vamos escrever, antes de construir um módulo novo, um ADR que responda «porque não uma ferramenta que já existe?». Sem resposta, usamos a ferramenta. Regra USE-01.',
    consequences: 'Menos código nosso e entregas mais rápidas; em troca, mais integrações para ligar e vigiar.',
    checks: ['manual — cada módulo novo tem o seu ADR antes do primeiro commit de código'],
  });
  return out;
}

function serializePhase(phase = {}) {
  const parts = [
    frontmatterBlock([
      ['title', clean(phase.title || phase.name).replace(/^\s*fase\s*\d+\s*[-–·:]\s*/i, '')],
      ['weeks', Number(phase.weeks || phase.durationWeeks) > 0 ? Math.round(Number(phase.weeks || phase.durationWeeks)) : ''],
      ['status', PHASE_STATUS_WORD[phase.status] || 'planeada'],
    ]),
    '',
    '## Objetivo',
    clean(phase.objective) || 'O que fica verdade para o cliente quando esta fase é entregue.',
  ];
  const features = phase.features || [];
  if (features.length) {
    parts.push('', '## Features');
    for (const feature of features) {
      parts.push('', `### ${clean(feature.title)}`);
      if ((feature.requirements || []).length) parts.push(`- Requisitos: ${feature.requirements.join(', ')}`);
      if (clean(feature.text)) parts.push(clean(feature.text));
    }
  }
  const deliverables = (phase.deliverables || []).map(clean).filter(Boolean);
  if (deliverables.length) parts.push('', '## Entregáveis', bulletLines(deliverables));
  const criteria = (phase.closeCriteria || []).map(clean).filter(Boolean);
  parts.push('', '## Critérios de fecho', criteria.length ? bulletLines(criteria) : '- O que tem de ser verdade, e verificável, para esta fase fechar');
  return `${parts.join('\n')}\n`;
}

function serializeQuestions(questions = []) {
  const blocks = questions.map((entry) => {
    const answered = Boolean(clean(entry.answer));
    const lines = [
      `## ${clean(entry.question || entry.title)}`,
      `- Para: ${entry.audience === 'client' || key(entry.targetRole) === 'client' ? 'cliente' : 'equipa'}`,
      `- Estado: ${answered ? 'respondida' : 'aberta'}`,
    ];
    if (answered) lines.push(`- Resposta: ${clean(entry.answer).replace(/\s*\n\s*/g, ' ')}`);
    // Prose under a question is part of it; an edit that rewrites the file keeps it.
    if (clean(entry.notes)) lines.push(clean(entry.notes));
    return lines.join('\n');
  });
  return blocks.length ? `${blocks.join('\n\n')}\n` : '';
}

/* ------------------------------------------------------------------ one file, for the viewer */

/**
 * One file as the viewer draws it: the same reader as a sync, applied to the text being
 * looked at (saved, a draft, or an AI proposal), so what is previewed is what will be read.
 */
function pieceOf(filePath, content, { capabilities = [] } = {}) {
  const kind = kindOf(filePath);
  if (!kind || kind === 'guide') return { kind: '', piece: null, findings: [] };
  const snap = readWorkspace([{ path: filePath, content }]);
  // Read alone, a fase cannot see the other files: links to capabilities that do exist
  // in the project are not broken.
  const known = new Set(capabilities);
  const findings = snap.findings.filter((finding) => finding.file === filePath && finding.level !== 'info'
    && !known.has(finding.message.match(/^Requisitos: (\S+) não existe/)?.[1]));
  const piece = {
    project: snap.project,
    ideas: snap.ideas,
    questions: snap.questions,
    canvas: snap.canvas,
    database: snap.database,
    phase: snap.phases[0],
    diagram: snap.diagrams[0],
    workflow: snap.workflows[0],
    spec: snap.requirements[0] ? { ...snap.requirements[0], file: filePath } : null,
    decision: snap.decisions[0],
    session: snap.sessions[0],
    mockup: { file: path.posix.basename(filePath), html: String(content) },
  }[kind] || null;
  return { kind, piece, findings, generated: String(content).includes(GENERATED_MARK) };
}

/**
 * A new file, or a new section for a file that holds many, written the way GUIDE.md says.
 * `append` means the content goes at the end of the existing file instead of a new one.
 */
// The Mermaid kinds (lib/diagram-kinds.js) map onto Archify's types; C4's levels are all
// an Archify architecture, told apart by the title.
const ARCHIFY_TYPE_OF_KIND = {
  contexto: 'architecture', contentores: 'architecture', componentes: 'architecture', implantacao: 'architecture',
  sequencia: 'sequence', fluxo: 'workflow', jornada: 'workflow', dados: 'dataflow', estados: 'lifecycle',
  classes: 'class', arvore: 'tree', cronologia: 'timeline',
};
function archifyTypeFor(kind) {
  return archifyDiagram.TYPE[kind] ? kind : ARCHIFY_TYPE_OF_KIND[kind] || 'architecture';
}

function templateFor(kind, name, existingPaths = [], diagramKind = '') {
  const title = clean(name);
  if (!title) throw new Error('Dê um nome.');
  const slug = openspecFormat.slugify(title).slice(0, 40).replace(/-+$/, '');
  if (!slug) throw new Error('O nome precisa de letras ou números.');
  const existing = new Set(existingPaths);
  const fresh = (filePath, content) => {
    if (existing.has(filePath)) throw new Error(`${filePath} já existe.`);
    return { path: filePath, content, append: false };
  };
  if (kind === 'phase') {
    const numbers = existingPaths.map((p) => p.match(PATHS.phase)).filter(Boolean).map((m) => Number(m[1]));
    const next = String((numbers.length ? Math.max(...numbers) : 0) + 1).padStart(2, '0');
    return fresh(`${ROOT}/phases/${next}-${slug}.md`, serializePhase({
      title,
      features: [{ title: 'Nome da feature', text: 'O que faz, em duas ou três linhas.' }],
      deliverables: ['O que o cliente recebe'],
    }));
  }
  if (kind === 'decision') {
    const { number, path: filePath } = nextDecisionPath(existingPaths, title);
    return fresh(filePath, serializeDecision({ number, title, status: 'proposed', date: new Date().toISOString().slice(0, 10) }));
  }
  // A new diagram is Archify's. The older Mermaid kinds still name the question it answers.
  if (kind === 'diagram') return fresh(`${ROOT}/diagrams/${slug}.json`, archifyDiagram.template(archifyTypeFor(diagramKind), title));
  if (kind === 'workflow') return fresh(`${ROOT}/workflows/${slug}.md`, `# ${title}
1. Primeiro passo.
2. Segundo passo.
`);
  if (kind === 'mockup') {
    return fresh(`${ROOT}/mockup/${slug}.html`, `<!doctype html>
<html lang="pt">
<head>
<meta charset="utf-8">
<title>${title}</title>
<style>
  body { font-family: -apple-system, sans-serif; margin: 0; padding: 24px; }
</style>
</head>
<body>
<h1>${title}</h1>
</body>
</html>
`);
  }
  if (kind === 'spec') {
    return fresh(`${SPEC_PREFIX}${slug}/spec.md`, openspecFormat.serializeSpec({
      capability: slug,
      title,
      purpose: 'O que esta parte da aplicação faz, numa frase.',
      requirements: [{ title: 'Primeiro requisito', type: 'undefined', shall: 'O sistema SHALL …' }],
    }));
  }
  if (kind === 'ideas') return { path: `${ROOT}/ideas.md`, content: `## ${title}
- Estado: nova
Porque pode importar, em poucas linhas.
`, append: true };
  if (kind === 'questions') return { path: `${ROOT}/questions.md`, content: `## ${title}
- Para: cliente
- Estado: aberta
`, append: true };
  if (kind === 'database') {
    return { path: `${ROOT}/database.md`, content: `## Entidade: ${title}
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | |
`, append: true };
  }
  throw new Error('Este tipo de artefacto não se cria assim.');
}

// Marks what was read off the code rather than decided by a person.
const GENERATED_MARK = 'gerado do código, por rever';

function firstParagraph(text) {
  return String(text || '').split(/\n\s*\n/).map((part) => part.replace(/^#+\s.*$/gm, '').trim()).find(Boolean) || '';
}

/** What the survey found, as the Contexto of project.md. Facts only. */
function surveyContext(survey) {
  const lines = [];
  if (survey.languages?.length) lines.push(`Linguagens: ${survey.languages.slice(0, 6).map((entry) => `${entry.language} (${entry.files})`).join(', ')}.`);
  if (survey.packageJson?.dependencies?.length) lines.push(`Pacotes: ${survey.packageJson.dependencies.slice(0, 15).join(', ')}.`);
  if (survey.modules?.length) lines.push(`Estrutura: ${survey.modules.slice(0, 12).map((entry) => `${entry.name} (${entry.files})`).join(', ')}.`);
  if (survey.routes?.length) lines.push(`Rotas: ${survey.routes.slice(0, 20).join(', ')}${survey.routes.length > 20 ? `, e mais ${survey.routes.length - 20}` : ''}.`);
  if (survey.schema?.length) lines.push(`Esquema de dados em: ${survey.schema.slice(0, 6).join(', ')}.`);
  return lines.join('\n');
}

/**
 * The files that start a project's folder, from what the platform already holds.
 * With a survey of existing code, the gaps are filled from the code instead: the
 * purpose from the manifest or README, the context from what is actually there, and a
 * diagram of the modules. Everything taken from the code is marked for review. Only
 * files the repository does not have yet are returned — except GUIDE.md, which the
 * platform owns and always refreshes.
 */
function skeletonFiles(project = {}, { existing = new Set(), survey = null, requirements = [] } = {}) {
  const files = [{ path: GUIDE_PATH, content: guide() }];
  const add = (filePath, content) => {
    if (content && !existing.has(filePath)) files.push({ path: filePath, content });
  };
  for (const [filePath, content] of Object.entries(POINTERS)) add(filePath, content);

  // Requirements the platform already holds move into the repository with the folder,
  // so from here on the files are the whole record. Never over a spec someone wrote.
  if (Array.isArray(requirements) && requirements.length && ![...existing].some((filePath) => filePath.startsWith(SPEC_PREFIX))) {
    for (const spec of require('./openspec-sync').buildSpecsFromRequirements(requirements)) {
      add(openspecFormat.specPath(spec.capability), openspecFormat.serializeSpec(spec));
    }
  }

  if (survey) {
    const projectMd = serializeProject({
      ...project,
      type: project.type || 'resgate',
      stage: project.stage || 'implementation',
      purpose: clean(project.description) || clean(survey.packageJson?.description) || firstParagraph(survey.readme),
      context: [clean(project.context), surveyContext(survey)].filter(Boolean).join('\n\n'),
    });
    add(`${ROOT}/project.md`, projectMd.replace('---\n\n## Propósito', `---\n\n<!-- ${GENERATED_MARK} -->\n\n## Propósito`));
    // Each part already points at its folder (Archify's `sources`): the bridge from day one.
    if (survey.modules?.length) {
      const nesting = survey.modules
        .map((entry) => ({ from: entry.name.slice(0, entry.name.lastIndexOf('/')), to: entry.name, label: 'contém' }))
        .filter((edge) => edge.from);
      add(`${ROOT}/diagrams/modulos.json`, archifyDiagram.fromModules(survey.modules, 'Módulos do código', nesting, GENERATED_MARK));
    }
  } else {
    add(`${ROOT}/project.md`, serializeProject(project));
  }

  if (![...existing].some((filePath) => PATHS.decision.test(filePath))) {
    for (const file of starterDecisions([...existing], { date: new Date().toISOString().slice(0, 10) })) add(file.path, file.content);
  }

  const questions = (project.clarificationQuestions || []).map((question) => ({
    question: question.question || question.title,
    answer: question.answer || question.resolution || '',
    targetRole: question.targetRole,
  })).filter((question) => clean(question.question));
  add(`${ROOT}/questions.md`, serializeQuestions(questions));

  (project.phases || []).forEach((phase, index) => {
    const title = clean(phase.name).replace(/^\s*fase\s*\d+\s*[-–·:]\s*/i, '') || `Fase ${index + 1}`;
    const slug = openspecFormat.slugify(title).slice(0, 40).replace(/-+$/, '') || 'fase';
    add(`${ROOT}/phases/${String(index + 1).padStart(2, '0')}-${slug}.md`, serializePhase({
      title,
      weeks: phase.durationWeeks,
      objective: phase.objective || phase.description,
      deliverables: phase.deliverables || [],
    }));
  });

  // Diagrams drawn on the platform before yourlab/ existed move in with the folder, like
  // the phases above. Mermaid only (these files are Mermaid); approved mockups go to mockup/.
  const taken = new Set(files.map((file) => file.path));
  for (const diagram of project.diagramArtifacts || []) {
    const source = clean(diagram.sourceText);
    if (diagram.notation !== 'mermaid' || !source || diagram.kind === 'mockup') continue;
    const title = clean(diagram.title) || 'Diagrama';
    const slug = openspecFormat.slugify(title).slice(0, 40).replace(/-+$/, '') || 'diagrama';
    let filePath = `${ROOT}/diagrams/${slug}.mmd`;
    for (let n = 2; taken.has(filePath); n += 1) filePath = `${ROOT}/diagrams/${slug}-${n}.mmd`;
    taken.add(filePath);
    add(filePath, `%% title: ${title}\n${source}\n`);
  }

  return files.sort((a, b) => (a.path < b.path ? -1 : 1));
}

module.exports = {
  sessionTemplate,
  sessionPath,
  VERSIONS_PATH,
  readVersions,
  appendVersion,
  ROOT,
  SPEC_PREFIX,
  GUIDE_PATH,
  PATHS,
  STAGES,
  REQUIREMENT_TYPES,
  guide,
  isReadablePath,
  isWritablePath,
  kindOf,
  fileSha: digest,
  readWorkspace,
  impactOfEdit,
  taskFromEdit,
  skeletonFiles,
  pieceOf,
  templateFor,
  POINTERS,
  POINTER_LINE,
  isFormerPointer,
  firstParagraph,
  GENERATED_MARK,
  serializeProject,
  serializePhase,
  serializeQuestions,
  serializeDecision,
  setDecisionFields,
  decisionWriteProblem,
  nextDecisionPath,
  starterDecisions,
  closePhase,
  MANUAL_PLACEHOLDER,
  DECISION_KIND_WORD,
  DECISION_TOPICS,
  decisionStatusWord: (status) => DECISION_STATUS_WORD[status] || status,
};
