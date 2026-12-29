/**
 * The project's documented artifacts, as its repository holds them.
 *
 *   GET  /workspace                      the last snapshot, and whether a repository exists
 *   POST /workspace/sync                 read yourlab/ and openspec/specs/ again, now
 *   GET  /workspace/file?path=           one artefact's text, and the sha it was read at
 *   PUT  /workspace/file                 save it back: working copy, or a commit on the branch
 *   POST /workspace/initialize           write GUIDE.md and a starting folder (and the
 *                                        platform's requirements as openspec/specs/)
 *   GET  /workspace/mockup-link          a short-lived link to one mockup screen
 *   GET  /workspace/mockup/:ticket/:file the screen itself, sandboxed
 *   GET|POST /workspace/presentation-links       links to the mockup for clients
 *   DELETE   /workspace/presentation-links/:id   turn one off
 *   GET  /presentation/:token/:file      the mockup through such a link, no login
 *
 * Reading is deterministic and changes nothing. Writing goes to the project's working
 * copy, or straight to the default branch when there is none (lib/workspace-io.js), so
 * the next read already shows the save. Tests and code still go through a change request.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const gitRepositories = require('./git-repositories');
const { requireProjectManager } = require('./project-access');
const openspecRepository = require('./openspec-repository');
const secretBox = require('./secret-box');
const workspaceFormat = require('./workspace-format');
const openspecFormat = require('./openspec-format');
const workspaceSync = require('./workspace-sync');
const workItems = require('./work-items');
const promptPacks = require('./prompt-packs');
const aiSteps = require('./ai-steps');
const nova = require('./nova');
const aiRuns = require('./ai-runs');
const diagramKinds = require('./diagram-kinds');
const workspaceIo = require('./workspace-io');
const codeMap = require('./code-map');
const codeOutline = require('./code-outline');
const { checkTrace } = require('./trace');
const claudeSessions = require('./claude-sessions');
const claudeRunner = require('./claude-runner');
const yourlabSkills = require('./yourlab-skills');
const evalCases = require('./eval-cases');
const aiCases = require('./ai-cases');
const packEvals = require('./pack-evals');
const { blocksOf, askFor, forAi } = require('./change-blocks');
const juntar = require('./packs-juntar');
const novaIA = require('./nova-ia');
const pecas = require('./nova-pecas');
const verApp = require('./ver-app');
const Construcao = require('../public/nova/construcao');
const escolhas = require('./escolhas');
const { fazerZip } = require('./zip');
const novaPecas = require('./nova-pecas');
const PerguntaIA = require('../public/nova/pergunta-ia');
const accessKeys = require('./access-keys');
const gitSettings = require('./git-provider-settings');
const claudePrompts = require('./claude-prompts');
const { contextText, MAX_CONTEXT_CHARS } = require('./project-context');
const mcpRoutes = require('./mcp-routes');
const taskState = require('../public/task-state');
const promptRegistry = require('./prompt-registry');
const { driftReport } = require('./artefact-drift');
const canvasImpact = require('./canvas-impact');
const llmProviderSettings = require('./llm-provider-settings');
const { FILE: CANVAS_FILE } = require('../public/nova/canvas-model');
const skills = require('./skills');
const artefactEdit = require('../public/artefact-edit');
const archifyDiagram = require('../public/archify-diagram');
const archify = require('./archify');
const gitLocal = require('./git-local');
const artefactHistory = require('./artefact-history');
const ArtefactLine = require('../public/artefact-line');
const { buildScope } = require('./agent-code-commit');
const { promptDiff } = require('./work-snapshot');
const { RENDER_HEADERS } = require('./mockup-routes');
const fitness = require('./fitness');
const changes = require('./changes');
const measures = require('./measures');

// Long enough to click through a mockup's screens; a new link is one click away.
const MOCKUP_TICKET_TTL_MS = 30 * 60 * 1000;
const SCREEN_NAME = /^[a-z0-9-]+\.html$/;

function ticketPayload(projectId, expiresAt) {
  return `workspace-mockup:${projectId}:${expiresAt}`;
}

function signMockupTicket(dataDir, projectId, now = Date.now()) {
  const expiresAt = now + MOCKUP_TICKET_TTL_MS;
  const signature = crypto.createHmac('sha256', secretBox.signingKey(dataDir))
    .update(ticketPayload(projectId, expiresAt))
    .digest('base64url');
  return `${expiresAt}.${signature}`;
}

function mockupTicketValid(dataDir, projectId, ticket, now = Date.now()) {
  const [rawExpiry, signature] = String(ticket || '').split('.');
  const expiresAt = Number(rawExpiry);
  if (!Number.isFinite(expiresAt) || expiresAt < now || !signature) return false;
  const expected = crypto.createHmac('sha256', secretBox.signingKey(dataDir))
    .update(ticketPayload(projectId, expiresAt))
    .digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// A presentation link: the mockup a client opens without an account, for some weeks.
// The token names a link stored on the project, so a link can be turned off before it expires.
const PRESENTATION_DAYS_DEFAULT = 30;
const PRESENTATION_DAYS_MAX = 180;
const DAY_MS = 24 * 60 * 60 * 1000;

function presentationPayload(projectId, linkId, expiresAt) {
  return `workspace-presentation:${projectId}:${linkId}:${expiresAt}`;
}

function signPresentationToken(dataDir, projectId, link) {
  const expiresAt = Date.parse(link.expiresAt);
  const signature = crypto.createHmac('sha256', secretBox.signingKey(dataDir))
    .update(presentationPayload(projectId, link.id, expiresAt))
    .digest('base64url');
  return `${link.id}.${expiresAt}.${signature}`;
}

/** The link a token opens, or null: forged, expired, turned off or unknown all look the same. */
function presentationLinkFor(dataDir, project, token, now = Date.now()) {
  const [linkId, rawExpiry, signature] = String(token || '').split('.');
  const expiresAt = Number(rawExpiry);
  if (!linkId || !signature || !Number.isFinite(expiresAt) || expiresAt < now) return null;
  const expected = crypto.createHmac('sha256', secretBox.signingKey(dataDir))
    .update(presentationPayload(project?.id, linkId, expiresAt))
    .digest('base64url');
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const link = (project.presentationLinks || []).find((entry) => entry.id === linkId);
  if (!link || link.revokedAt || Date.parse(link.expiresAt) !== expiresAt) return null;
  return link;
}

function presentationView(dataDir, projectId, link, now = Date.now()) {
  const active = !link.revokedAt && Date.parse(link.expiresAt) > now;
  return {
    id: link.id,
    label: link.label,
    createdAt: link.createdAt,
    createdBy: link.createdBy,
    expiresAt: link.expiresAt,
    revokedAt: link.revokedAt || null,
    active,
    url: active ? `/api/projects/${encodeURIComponent(projectId)}/presentation/${signPresentationToken(dataDir, projectId, link)}/index.html` : null,
  };
}

/** What a client may see: the content, not the platform's notes about malformed files. */
function forViewer(workspace, user) {
  if (!workspace) return null;
  if (user?.role !== 'client') return workspace;
  return { ...workspace, snapshot: { ...workspace.snapshot, findings: [] } };
}

function registerWorkspaceRoutes(app, deps) {
  const { authMiddleware, requireRole, loadProjectForUser, updateStore, appendActivity, dataDir, loadProject, runPack } = deps;

  const remoteClient = () => workspaceIo.remoteClient(dataDir);
  const ioDeps = { dataDir, updateStore, appendActivity };

  /** What a diagram is drawn against: the clone and its HEAD, so `sources` are checked. */
  async function drawOptions(repository) {
    const root = workspaceSync.localPathUsable(repository) ? repository.localPath : '';
    const pinned = root ? await gitLocal.originAndHead(root) : null;
    return { repository: pinned, repoRoot: pinned ? root : '' };
  }

  /** Reads the repository again, keeps the snapshot and pulls the requirements from it. */
  const readAndStore = (projectId, repository, actorUserId, activity) => workspaceIo.syncProject(ioDeps, projectId, repository, actorUserId, activity);

  // What one area of code looks like to a pack: a few source files, each cut short.
  // ponytail: first N files by name; pick by size or recency if areas get large.
  const SOURCE_FILE = /\.(js|mjs|cjs|ts|tsx|jsx|py|rb|php|go|java|kt|cs|sql|prisma|vue|svelte)$/i;
  async function readArea(repository, area) {
    const reader = await workspaceSync.pickReader(repository, { remoteClient });
    const paths = (await reader.listTree(`${area}/`)).filter((filePath) => SOURCE_FILE.test(filePath)).sort().slice(0, 6);
    const files = [];
    for (const filePath of paths) files.push({ path: filePath, content: (await reader.readFile(filePath)).slice(0, 2000) });
    return files.filter((file) => file.content.trim());
  }

  /**
   * An artefact's code: the folders it is linked to (one node's, or all), as a scope,
   * and the source files inside them. Read here — the browser never says where to write.
   */
  async function loadArtefactCode(repository, artefactPath, nodeId = '', readerOverride = null) {
    if (!/^yourlab\/diagrams\/[a-z0-9-]+\.(mmd|json)$/.test(artefactPath) && !/^yourlab\/workflows\//.test(artefactPath)) throw new Error('Só diagramas e workflows se ligam ao código.');
    if (!workspaceFormat.isWritablePath(artefactPath)) throw new Error('Ficheiro fora do formato yourlab/.');
    const reader = readerOverride || await workspaceSync.pickReader(repository, { remoteClient });
    const content = await reader.readFile(artefactPath).catch(() => '');
    const paths = artefactEdit.codeLinksOf(artefactPath, content, nodeId)
      .map((entry) => String(entry).trim().replace(/^\/+|\/+$/g, ''))
      .filter((entry) => entry && !entry.split('/').some((part) => part === '..' || part.startsWith('.')));
    const scope = buildScope({ modulePaths: paths });
    const codeFiles = [];
    for (const prefix of scope.prefixes) {
      const listed = SOURCE_FILE.test(prefix) ? [prefix] : (await reader.listTree(`${prefix}/`).catch(() => [])).filter((p) => SOURCE_FILE.test(p)).sort();
      for (const filePath of listed) {
        if (codeFiles.length >= 6) break;
        const text = await reader.readFile(filePath).catch(() => '');
        if (text) codeFiles.push({ path: filePath, content: text.slice(0, 6000) });
      }
    }
    return { reader, artefact: { path: artefactPath, content }, scope, codeFiles };
  }

  // The map is read file by file; it is kept a while so opening the studio twice is free.
  // ponytail: in-memory, per process; key on the clone's HEAD if maps go stale in practice.
  const codeMaps = new Map();
  const CODE_MAP_TTL_MS = 10 * 60 * 1000;
  async function codeMapFor(project, repository, refresh = false) {
    let entry = codeMaps.get(project.id);
    if (!entry || refresh || Date.now() - entry.at > CODE_MAP_TTL_MS) {
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      const map = await codeMap.buildCodeMap(reader, project.repositorySurvey, { maxFiles: reader.kind === 'local' ? 300 : 80 });
      entry = { at: Date.now(), map };
      codeMaps.set(project.id, entry);
    }
    return entry;
  }

  // The code down to its functions, for the blocks of the drawing board (lib/code-outline.js).
  // Kept like the map; one read at a time per project, however many pages ask.
  const codeIndexes = new Map();
  function codeIndexFor(project, repository, refresh = false) {
    const kept = codeIndexes.get(project.id);
    if (kept && !refresh && Date.now() - kept.at < CODE_MAP_TTL_MS) return kept.reading;
    const reading = workspaceSync.pickReader(repository, { remoteClient }).then((reader) => codeOutline.buildCodeIndex(reader));
    codeIndexes.set(project.id, { at: Date.now(), reading });
    reading.catch(() => codeIndexes.delete(project.id));
    return reading;
  }
  /** The code changed here: what was read of it is old. */
  const forgetCode = (projectId) => { codeMaps.delete(projectId); codeIndexes.delete(projectId); };

  const noRepository = (res) => res.status(409).json({
    message: 'Este projecto não tem repositório ligado. Ligue um em Definições do projecto.',
  });

  const stepRef = (key) => ({ type: 'ai_step', id: key });

  /** The steps the survey implies, each with the task that carries it (if created). */
  function stepsWithTasks(project) {
    const items = workItems.getWorkItems(project);
    return aiSteps.planSteps(project.repositorySurvey).map((step) => {
      const task = workItems.findBySourceRef(items, stepRef(step.key));
      return { key: step.key, kind: step.kind, title: step.title, target: step.target, task: task ? { id: task.id, status: task.status } : null };
    });
  }

  const capabilitiesOf = (project) => (project.workspace?.snapshot?.requirements || []).map((spec) => spec.capability);

  // Every AI request leaves a performed task (lib/ai-runs.js).
  const recordAiRun = (projectId, actorUserId, run) => aiRuns.recordAiRun({ updateStore, appendActivity }, projectId, actorUserId, run);

  app.get('/api/projects/:projectId/workspace', authMiddleware, loadProjectForUser, async (req, res) => {
    const project = req.loadedProject;
    return res.json({
      workspace: forViewer(project.workspace || null, req.auth.user),
      hasRepository: Boolean(gitRepositories.normalizeProjectRepository(project.repository)),
      guidePath: workspaceFormat.GUIDE_PATH,
      surveyModules: (project.repositorySurvey?.modules || []).map((entry) => entry.name),
      aiSteps: stepsWithTasks(project),
      diagramKinds: diagramKinds.list(),
      // What a new diagram can be: Archify's ten types, each with the question it answers.
      diagramTypes: archifyDiagram.TYPES.map(({ id, label, question }) => ({ id, label, question })),
    });
  });

  app.post('/api/projects/:projectId/workspace/sync', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      // Replaced whole: a snapshot describes the repository as it is now. Its code is read again too.
      forgetCode(req.params.projectId);
      const workspace = await readAndStore(req.params.projectId, repository, req.auth.user.id, (snapshot, source) => ({
        action: 'workspace_synced',
        details: { files: snapshot.files.length, findings: snapshot.findings.length, contentHash: snapshot.contentHash, source },
      }));
      return res.json({ workspace: forViewer(workspace, req.auth.user) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.get('/api/projects/:projectId/workspace/file', authMiddleware, loadProjectForUser, async (req, res) => {
    try {
      const filePath = String(req.query?.path || '');
      if (!workspaceFormat.isWritablePath(filePath)) return res.status(400).json({ message: 'Ficheiro fora do formato yourlab/. Ver GUIDE.md.' });
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      const content = await reader.readFile(filePath);
      return res.json({
        path: filePath,
        content,
        sha: workspaceFormat.fileSha(content),
        view: content ? workspaceFormat.pieceOf(filePath, content, { capabilities: capabilitiesOf(req.loadedProject) }) : null,
      });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /**
   * One requirement edited as a form. The spec file is parsed, that requirement replaced,
   * added or removed, and the file given back as text — nothing written: the save is the
   * same PUT as any edit, so the sha check and the task are the same too.
   */
  app.post('/api/projects/:projectId/workspace/spec-edit', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, (req, res) => {
    const filePath = String(req.body?.path || '');
    const match = filePath.match(workspaceFormat.PATHS.spec);
    if (!match) return res.status(400).json({ message: 'Só ficheiros openspec/specs/<capacidade>/spec.md.' });
    const spec = openspecFormat.parseSpec(String(req.body?.content ?? ''), { capability: match[1] });
    const key = String(req.body?.key || '');
    const index = key ? spec.requirements.findIndex((entry) => (entry.id && entry.id === key) || entry.title === key) : -1;
    if (req.body?.remove) {
      if (index < 0) return res.status(404).json({ message: 'Requisito não encontrado no ficheiro.' });
      spec.requirements.splice(index, 1);
    } else {
      const src = req.body?.requirement || {};
      const clean = (value, max = 600) => String(value ?? '').trim().slice(0, max);
      const next = {
        id: clean(src.id, 40),
        type: workspaceFormat.REQUIREMENT_TYPES.includes(String(src.type)) ? String(src.type) : 'undefined',
        priority: clean(src.priority, 20),
        module: clean(src.module, 80),
        title: clean(src.title, 140) || 'Requisito',
        shall: clean(src.shall),
        rationale: clean(src.rationale),
        // The sentence is written as typed; an EARS shape read earlier would rebuild the old one.
        earsPattern: '',
        condition: '',
        scenarios: (Array.isArray(src.scenarios) ? src.scenarios : []).slice(0, 12)
          .map((scenario) => ({ title: clean(scenario?.title, 140), when: clean(scenario?.when, 300), then: clean(scenario?.then, 300) }))
          .filter((scenario) => scenario.title),
      };
      if (index >= 0) spec.requirements[index] = { ...spec.requirements[index], ...next };
      else spec.requirements.push(next);
    }
    return res.json({ content: openspecFormat.serializeSpec(spec) });
  });

  // The formatted view of text not saved yet (a draft, a proposal). Reads, never writes.
  /**
   * «Vista Archify»: one diagram as Archify's own page, only when a person asks for it (the
   * platform's drawing is the browser's). The saved file (`path`) or a draft (`content`).
   * With a git clone, its parts' `sources` are verified against HEAD and link to the code.
   */
  app.post('/api/projects/:projectId/archify/render', authMiddleware, loadProjectForUser, async (req, res) => {
    try {
      const filePath = String(req.body?.path || '');
      let content = typeof req.body?.content === 'string' ? req.body.content : null;
      if (content !== null && content.length > 400000) return res.status(413).json({ message: 'Diagrama demasiado grande.' });
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (content === null) {
        if (!archifyDiagram.isPath(filePath)) return res.status(400).json({ message: 'Escolha um diagrama .json de yourlab/diagrams/.' });
        if (!repository) return noRepository(res);
        content = await workspaceIo.readFile(dataDir, repository, filePath);
      }
      const drawn = await archify.render(content, await drawOptions(repository));
      return res.status(drawn.ok ? 200 : 422).json({ ok: drawn.ok, type: drawn.type || '', html: drawn.html || '', diagnostics: drawn.diagnostics });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.post('/api/projects/:projectId/workspace/preview', authMiddleware, loadProjectForUser, (req, res) => {
    const filePath = String(req.body?.path || '');
    const content = String(req.body?.content ?? '');
    if (!workspaceFormat.isWritablePath(filePath)) return res.status(400).json({ message: 'Ficheiro fora do formato yourlab/. Ver GUIDE.md.' });
    if (content.length > 200000) return res.status(413).json({ message: 'Texto grande de mais para pré-visualizar.' });
    return res.json(workspaceFormat.pieceOf(filePath, content, { capabilities: capabilitiesOf(req.loadedProject) }));
  });

  /* ------------------------------------------------------------ versions of an artefact */

  /**
   * Approves the artefact as it is now: one more row in yourlab/versions.md (vN), committed
   * like any save. What comes next on the line (public/artefact-line.js) builds from it.
   */
  app.post('/api/projects/:projectId/workspace/approve', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const filePath = String(req.body?.path || '');
      if (!workspaceFormat.isWritablePath(filePath)) return res.status(400).json({ message: 'Só artefactos de yourlab/ e openspec/specs/ se aprovam.' });
      if (workspaceFormat.kindOf(filePath) === 'decision') return res.status(400).json({ message: 'Um ADR não se aprova: aceita-se ou rejeita-se em Decisões.' });
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      const content = await reader.readFile(filePath);
      if (!content.trim()) return res.status(400).json({ message: 'O ficheiro está vazio ou ainda não foi guardado.' });
      // Objectives without success or characteristics give the architecture nothing to lean on.
      const gaps = ArtefactLine.gapsOf(workspaceFormat.readWorkspace([{ path: filePath, content }]), filePath);
      if (gaps.length) return res.status(422).json({ message: `Antes de aprovar, escreva ${gaps.map((name) => `## ${name}`).join(' e ')} (yourlab/GUIDE.md diz como).` });
      const existing = await reader.readFile(workspaceFormat.VERSIONS_PATH).catch(() => '');
      const approvals = workspaceFormat.readVersions(workspaceFormat.VERSIONS_PATH, existing, () => {}).filter((entry) => entry.file === filePath);
      const sha = workspaceFormat.fileSha(content);
      const last = approvals[approvals.length - 1];
      // The same text approved again is a confirmation: an earlier step moved, and this still holds.
      const confirm = req.body?.confirm === true;
      if (last && last.sha === sha && !confirm) return res.status(409).json({ message: `Esta versão já está aprovada (v${last.version}).` });
      const [latest] = await artefactHistory.history(repository, filePath, { remoteClient, limit: 1 }).catch(() => []);
      const entry = {
        file: filePath,
        version: (last?.version || 0) + 1,
        sha,
        commit: latest?.sha ? latest.sha.slice(0, 7) : '',
        at: `${new Date().toISOString().slice(0, 16)}Z`,
        by: req.auth.user.name || req.auth.user.email || '',
        note: String(req.body?.note || '').slice(0, 200) || (confirm && last?.sha === sha ? `Confirmada (igual à v${last.version}) depois de um passo anterior mudar.` : ''),
      };
      const written = await workspaceIo.writeFiles(dataDir, repository, [{ path: workspaceFormat.VERSIONS_PATH, content: workspaceFormat.appendVersion(existing, entry) }], `aprovar: ${filePath} v${entry.version}`);
      const workspace = await readAndStore(req.params.projectId, repository, req.auth.user.id, () => ({
        action: 'artefact_approved',
        details: { path: filePath, version: entry.version, sha },
      }));
      return res.json({ approval: entry, workspace: forViewer(workspace, req.auth.user), git: written.git || null });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /**
   * Rules on ADRs, one or several in the same commit: «aceite» or «rejeitada», by a signed-in person
   * — never by an access key, so an AI cannot approve its own decision. Accepting one that supersedes
   * another marks the old one «substituída» in the same commit. The task decisions they came from are
   * ruled with them: one act, wherever the person did it. `quais(adr)` picks them.
   */
  async function regerAdrs(projectId, repository, quais, accepted, user, motivo = '') {
    const reader = await workspaceSync.pickReader(repository, { remoteClient });
    const all = (await reader.listTree('yourlab/decisions/').catch(() => [])).filter((entry) => workspaceFormat.kindOf(entry) === 'decision');
    const files = await Promise.all(all.map(async (entry) => ({ path: entry, content: await reader.readFile(entry).catch(() => '') })));
    const read = workspaceFormat.readWorkspace(files).decisions;
    const adrs = read.filter(quais);
    if (!adrs.length) throw Object.assign(new Error('ADR não encontrado.'), { status: 404 });
    const abertos = adrs.filter((adr) => adr.status === 'proposed');
    if (!abertos.length) throw Object.assign(new Error(`Este ADR já está ${workspaceFormat.decisionStatusWord(adrs[0].status)}.`), { status: 409, jaDecidido: true });
    const who = user.name || user.email || '';
    const today = new Date().toISOString().slice(0, 10);
    const numero4 = (n) => String(n).padStart(4, '0');
    const conteudo = new Map(files.map((file) => [file.path, file.content]));
    const escrever = new Map();
    const substituidos = [];
    for (const adr of abertos) {
      escrever.set(adr.file, workspaceFormat.setDecisionFields(conteudo.get(adr.file), { status: accepted ? 'aceite' : 'rejeitada', approved_by: who, decided: today }));
      const old = accepted && adr.supersedes ? read.find((entry) => entry.number === adr.supersedes) : null;
      if (old && old.status === 'accepted') { escrever.set(old.file, workspaceFormat.setDecisionFields(conteudo.get(old.file), { status: 'substituída', superseded_by: numero4(adr.number) })); substituidos.push(old); }
    }
    const numeros = new Set(abertos.map((adr) => numero4(adr.number)));
    const nomes = [...numeros].join(', ');
    const written = await workspaceIo.writeFiles(dataDir, repository, [...escrever].map(([file, content]) => ({ path: file, content })), `${numeros.size > 1 ? 'decisões' : 'decisão'} ${nomes} ${accepted ? 'aceite' : 'rejeitada'}${numeros.size > 1 ? 's' : ''}${substituidos.length ? `, substitui ${substituidos.map((old) => numero4(old.number)).join(', ')}` : ''}`);
    await updateStore(async (store) => {
      const project = store.projects.find((entry) => entry.id === projectId);
      let changed = false;
      const next = workItems.getWorkItems(project).map((item) => {
        let current = item;
        for (const update of item.updates || []) {
          if (!numeros.has(update.decision?.adr) || update.decision.status !== 'proposed') continue;
          current = workItems.decideWorkItemUpdate(current, update.id, { accepted, actorUserId: user.id, viaAdr: true, motivo }).item;
          changed = true;
        }
        return current;
      });
      if (changed) workItems.setWorkItems(project, next);
      appendActivity(store, { projectId, actorUserId: user.id, action: accepted ? 'adr_accepted' : 'adr_rejected', details: { path: abertos.map((adr) => adr.file).join(', '), supersedes: substituidos.map((old) => old.file).join(', ') } });
    });
    const workspace = await readAndStore(projectId, repository, user.id, () => null);
    return { ruled: abertos.map((adr) => adr.file), superseded: substituidos.map((old) => old.file), workspace, git: written.git || null };
  }

  app.post('/api/projects/:projectId/workspace/decisions/rule', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Uma decisão é de uma pessoa: aceite-a ou rejeite-a na plataforma.' });
      const filePath = String(req.body?.path || '');
      if (workspaceFormat.kindOf(filePath) !== 'decision') return res.status(400).json({ message: 'Só ADRs (yourlab/decisions/) se decidem aqui.' });
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      const r = await regerAdrs(req.params.projectId, repository, (adr) => adr.file === filePath, req.body?.accepted !== false, req.auth.user);
      return res.json({ ruled: filePath, superseded: r.superseded[0] || '', workspace: forViewer(r.workspace, req.auth.user), git: r.git });
    } catch (error) {
      return res.status(error.status || 400).json({ message: error.message });
    }
  });

  /** Rules on choices of one task, with an ADR or without: the person never has to know which. */
  async function decidirEscolhas(projectId, taskId, ids, accepted, user, motivo = '') {
    const project = await loadProject(projectId);
    const quer = (update) => update.decision?.status === 'proposed' && ids.includes(update.id);
    const minhas = (workItems.findWorkItem(project, taskId)?.updates || []).filter(quer);
    const numeros = new Set(minhas.map((update) => update.decision.adr).filter(Boolean));
    const repository = gitRepositories.normalizeProjectRepository(project.repository);
    if (numeros.size && repository) {
      // The file is gone, or somebody ruled on it in the repository: the choice on the task is settled just the same.
      await regerAdrs(projectId, repository, (adr) => numeros.has(String(adr.number).padStart(4, '0')), accepted, user, motivo).catch((error) => { if (!error.jaDecidido && error.status !== 404) throw error; });
    }
    await updateStore(async (store) => {
      const target = store.projects.find((entry) => entry.id === projectId);
      workItems.setWorkItems(target, workItems.getWorkItems(target).map((item) => {
        if (item.id !== taskId) return item;
        return (item.updates || []).filter(quer).reduce((current, update) => workItems.decideWorkItemUpdate(current, update.id, { accepted, actorUserId: user.id, viaAdr: true, motivo }).item, item);
      }));
      for (const update of minhas) appendActivity(store, { actorUserId: user.id, projectId, action: accepted ? 'work_item_decision_accepted' : 'work_item_decision_rejected', details: { workItemId: taskId, updateId: update.id, artifact: update.decision.artifact } });
    });
    return minhas;
  }

  /**
   * «Serve» / «Quero de outra maneira», on the piece itself. Saying no is an order, not a note: the
   * piece goes back to the AI with what the person wants instead, and it cannot be merged before.
   */
  app.post('/api/projects/:projectId/work-items/:workItemId/escolhas', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Uma decisão é de uma pessoa: decida-a na plataforma.' });
      const project = req.loadedProject;
      const task = workItems.findWorkItem(project, req.params.workItemId);
      if (!task) return res.status(404).json({ message: 'Tarefa não encontrada.' });
      const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(String);
      const accepted = req.body?.accepted !== false;
      const motivo = String(req.body?.motivo || '').trim().slice(0, 1000);
      if (!accepted && !motivo) return res.status(400).json({ message: 'Diga o que quer em vez disso: é o que a IA vai fazer.' });
      if (!accepted && openChange(task) && (taskState.activeRun(task) || opening.has(task.id))) return res.status(409).json({ message: 'A IA está a mexer nesta peça. Espere que acabe, e diga-lhe depois.' });
      const minhas = await decidirEscolhas(project.id, task.id, ids, accepted, req.auth.user, motivo);
      if (!minhas.length) return res.status(409).json({ message: 'Esta escolha já foi decidida.' });
      if (!accepted && openChange(task)) {
        const agora = await loadProject(project.id);
        const pedido = `A pessoa não quer isto: ${minhas.map((update) => `«${update.decision.proposal}»`).join('; ')}.\nO que quer em vez disso: ${motivo}`;
        return res.json(await anotherRound(req, agora, workItems.findWorkItem(agora, task.id), pedido, `Não quis uma escolha da IA. Em vez disso: ${motivo}`));
      }
      empurrar(project.id);
      return res.json({ task: workItems.findWorkItem(await loadProject(project.id), task.id) });
    } catch (error) {
      return res.status(error.status || 400).json({ message: error.message });
    }
  });

  /**
   * Writes new ADRs as proposals: the two every project starts from (`starter`), or one
   * from a decision recorded on a task (`taskId` + `updateId`), which is then linked to it.
   */
  app.post('/api/projects/:projectId/workspace/decisions', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const project = req.loadedProject;
      const repository = gitRepositories.normalizeProjectRepository(project.repository);
      if (!repository) return noRepository(res);
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      const existing = (await reader.listTree('yourlab/decisions/').catch(() => [])).filter((entry) => workspaceFormat.kindOf(entry) === 'decision');
      const who = req.auth.user.name || req.auth.user.email || '';
      const today = new Date().toISOString().slice(0, 10);
      let files = [];
      let link = null;
      if (req.body?.starter) {
        if (existing.length) return res.status(409).json({ message: 'Este projecto já tem ADRs.' });
        files = workspaceFormat.starterDecisions(existing, { author: who, date: today });
      } else {
        const task = workItems.findWorkItem(project, String(req.body?.taskId || ''));
        const update = (task?.updates || []).find((entry) => entry.id === String(req.body?.updateId || ''));
        if (!update?.decision) return res.status(404).json({ message: 'Decisão não encontrada na tarefa.' });
        if (update.decision.adr) return res.status(409).json({ message: `Esta decisão já é o ADR ${update.decision.adr}.` });
        const decision = update.decision;
        const title = decision.proposal.replace(/\s+/g, ' ').slice(0, 90);
        const { number, path: filePath } = workspaceFormat.nextDecisionPath(existing, title);
        files = [{
          path: filePath,
          content: workspaceFormat.serializeDecision({
            number,
            title,
            status: 'proposed',
            kind: decision.kind || '',
            author: decision.changedBy === 'agent' ? 'IA' : who,
            date: today,
            task: task.id,
            context: `Decidido ${decision.changedBy === 'agent' ? 'pela IA' : 'numa revisão'} na tarefa «${task.title}»${decision.artifact ? `, ao escrever ${decision.artifact}` : ''}.`,
            decision: [decision.proposal, decision.rationale].filter(Boolean).join(' — '),
            consequences: (decision.affects || []).length ? `Toca em: ${decision.affects.join(', ')}.` : '',
          }),
        }];
        link = { taskId: task.id, updateId: update.id, adr: String(number).padStart(4, '0') };
      }
      const written = await workspaceIo.writeFiles(dataDir, repository, files, link ? `decisão ${link.adr} proposta (da tarefa)` : 'decisões iniciais propostas');
      await updateStore(async (store) => {
        const target = store.projects.find((entry) => entry.id === project.id);
        if (link) {
          const list = workItems.getWorkItems(target);
          const item = list.find((entry) => entry.id === link.taskId);
          const update = (item?.updates || []).find((entry) => entry.id === link.updateId);
          if (update?.decision) update.decision.adr = link.adr;
          workItems.setWorkItems(target, list);
        }
        appendActivity(store, { projectId: project.id, actorUserId: req.auth.user.id, action: 'adr_proposed', details: { paths: files.map((file) => file.path), from: link?.taskId || '' } });
      });
      const workspace = await readAndStore(project.id, repository, req.auth.user.id, () => null);
      return res.json({ written: files.map((file) => file.path), workspace: forViewer(workspace, req.auth.user), git: written.git || null });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** Every revision of one artefact (git), newest first, with its approved versions marked. */
  app.get('/api/projects/:projectId/workspace/history', authMiddleware, loadProjectForUser, async (req, res) => {
    try {
      const filePath = String(req.query?.path || '');
      if (!workspaceFormat.isReadablePath(filePath)) return res.status(400).json({ message: 'Ficheiro fora do formato yourlab/.' });
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      const revisions = await artefactHistory.history(repository, filePath, { remoteClient, limit: 60 });
      const approvals = ArtefactLine.approvalsOf(req.loadedProject.workspace?.snapshot, filePath);
      for (const revision of revisions) {
        const approved = approvals.filter((entry) => entry.commit && revision.sha.startsWith(entry.commit));
        if (approved.length) revision.versions = approved.map((entry) => entry.version);
      }
      return res.json({ path: filePath, revisions, approvals });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** One revision: its text, drawn as the artefact it is, and what changed since. */
  app.get('/api/projects/:projectId/workspace/version', authMiddleware, loadProjectForUser, async (req, res) => {
    try {
      const filePath = String(req.query?.path || '');
      const sha = String(req.query?.sha || '');
      if (!workspaceFormat.isReadablePath(filePath)) return res.status(400).json({ message: 'Ficheiro fora do formato yourlab/.' });
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      const [content, current] = await Promise.all([
        artefactHistory.versionAt(repository, filePath, sha, { remoteClient }),
        workspaceIo.readFile(dataDir, repository, filePath),
      ]);
      return res.json({
        path: filePath, sha, content,
        view: workspaceFormat.isWritablePath(filePath) ? workspaceFormat.pieceOf(filePath, content, { capabilities: capabilitiesOf(req.loadedProject) }) : null,
        diffToCurrent: promptDiff(content, current),
      });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  // A new artefact, from the GUIDE.md shapes. Nothing is written: it opens as a draft.
  app.get('/api/projects/:projectId/workspace/template', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, (req, res) => {
    try {
      const paths = (req.loadedProject.workspace?.snapshot?.files || []).map((file) => file.path);
      return res.json(workspaceFormat.templateFor(String(req.query?.kind || ''), String(req.query?.name || ''), paths, String(req.query?.type || '')));
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /**
   * Saving one artefact. Writes into the working copy when the project has one — the
   * edit is on disk immediately — and opens a change request when it does not.
   * `previousSha` is what the editor had when it opened the file: a mismatch means
   * somebody (or an agent) wrote to it meanwhile, and the save is refused rather than
   * silently overwriting them.
   */
  app.put('/api/projects/:projectId/workspace/file', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const filePath = String(req.body?.path || '');
      const content = String(req.body?.content ?? '');
      if (!workspaceFormat.isWritablePath(filePath)) {
        return res.status(400).json({ message: 'Ficheiro fora do formato yourlab/. Ver GUIDE.md.' });
      }
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      // A diagram is saved only when it can be drawn: a read of its JSON, at once.
      const [broken] = archify.checkFiles([{ path: filePath, content }]);
      if (broken) return res.status(422).json({ message: `Este diagrama não se consegue desenhar:\n${broken.problems}` });

      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      const before = await reader.readFile(filePath);
      const adrProblem = workspaceFormat.decisionWriteProblem(filePath, before, content);
      if (adrProblem) return res.status(422).json({ message: adrProblem });
      const previousSha = String(req.body?.previousSha || '');
      if (previousSha && previousSha !== workspaceFormat.fileSha(before)) {
        return res.status(409).json({ message: 'O ficheiro mudou no repositório desde que o abriu. Actualize e volte a aplicar as suas alterações.' });
      }

      // Working copy when there is one, a commit on the default branch otherwise — so
      // the next read, from either place, already shows this save.
      // A draft the AI wrote may carry architecture decisions: their ADRs go in the same commit.
      const ai = await adrProposals(reader, req.body?.decisions, { written: [filePath] });
      const written = await workspaceIo.writeFiles(dataDir, repository, [{ path: filePath, content }, ...ai.files], ai.files.length ? `yourlab, com ${ai.files.length} ADR proposto${ai.files.length > 1 ? 's' : ''}` : 'yourlab');
      const changeRequest = null;

      const workspace = await readAndStore(req.params.projectId, repository, req.auth.user.id, () => ({
        action: 'workspace_file_saved',
        details: { path: filePath, source: written.source, branch: written.branch || '' },
      }));

      // A saved edit leaves exactly one task behind: the diff, and what it puts in doubt.
      // It waits for a person — nothing is applied to code or other artefacts on its own.
      // ponytail: reusing waiting_review so Hoje shows it as-is; give it its own tone if Hoje gets noisy.
      let task = null;
      const draft = workspaceFormat.taskFromEdit({ filePath, before, after: content, snapshot: workspace.snapshot });
      const stepKey = String(req.body?.aiStep || '');
      if (stepKey) {
        // Writing an AI step's proposal is that step's task being done — not new work.
        await updateStore(async (store) => {
          const project = store.projects.find((entry) => entry.id === req.params.projectId);
          const list = workItems.getWorkItems(project);
          const done = workItems.findBySourceRef(list, stepRef(stepKey));
          if (!done) return;
          Object.assign(done, { status: 'completed', updatedAt: new Date().toISOString(), updatedBy: req.auth.user.id });
          workItems.setWorkItems(project, list);
          task = workItems.findWorkItem(project, done.id);
        });
      } else if (draft) {
        const now = new Date().toISOString();
        await updateStore(async (store) => {
          const project = store.projects.find((entry) => entry.id === req.params.projectId);
          if (!project) throw new Error('Projecto não encontrado.');
          // One file, one waiting task: a later save adds its diff on top instead of a twin.
          const waiting = workItems.findBySourceRef(
            workItems.getWorkItems(project).filter((item) => item.status === 'waiting_review' && item.title === draft.title),
            { type: 'artifact', id: filePath },
          );
          if (waiting) {
            const list = workItems.getWorkItems(project);
            const open = list.find((item) => item.id === waiting.id);
            Object.assign(open, {
              descriptionMarkdown: `${draft.descriptionMarkdown}\n\n---\n\n${open.descriptionMarkdown || ''}`,
              updatedAt: now,
              updatedBy: req.auth.user.id,
            });
            workItems.setWorkItems(project, list);
            task = workItems.findWorkItem(project, open.id);
            return;
          }
          const record = workItems.normalizeWorkItem({
            id: `witem_${crypto.randomUUID()}`,
            title: draft.title,
            descriptionMarkdown: draft.descriptionMarkdown,
            complexity: 'medium',
            status: 'waiting_review',
            origin: 'platform',
            executorMode: 'human',
            deliveryStageId: 'unclassified',
            // The changed file first, then what it puts in doubt: «Resolver» and the MCP read these.
            sourceRefs: [{ type: 'artifact', id: filePath, label: filePath }, ...draft.impact.artefacts.slice(0, 3).map((entry) => ({ type: 'artifact', id: entry, label: entry, relation: 'impact' }))],
            createdAt: now,
            updatedAt: now,
            createdBy: req.auth.user.id,
            updatedBy: req.auth.user.id,
          }, { project, actorUserId: req.auth.user.id, nowIso: () => now });
          const list = workItems.getWorkItems(project);
          list.unshift(record);
          workItems.setWorkItems(project, list.slice(0, 2000));
          task = workItems.findWorkItem(project, record.id);
          appendActivity(store, {
            projectId: project.id,
            actorUserId: req.auth.user.id,
            action: 'work_item_created',
            details: { workItemId: record.id, origin: 'platform', artifact: filePath },
          });
        });
      }

      // A draft the AI wrote comes with its decisions: they go on the review task this save left.
      if (task?.id && ai.decisions.length) {
        await recordAiDecisions(req.params.projectId, task.id, req.auth.user.id, ai.decisions, [filePath]);
      }
      return res.json({ workspace: forViewer(workspace, req.auth.user), sha: workspaceFormat.fileSha(content), changeRequest, written: written.source, branch: written.branch || '', git: written.git || null, task, diff: draft?.diff || '' });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  // One small AI call (lib/prompt-packs.js). It reads and answers; it applies nothing.
  app.post('/api/projects/:projectId/packs/:packId', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    if (typeof runPack !== 'function') return res.status(503).json({ message: 'Os pacotes de IA não estão ligados nesta instalação.' });
    const input = {
      path: String(req.body?.path || ''),
      diff: String(req.body?.diff || ''),
      taskId: String(req.body?.taskId || ''),
      area: String(req.body?.area || ''),
      capability: String(req.body?.capability || ''),
      request: String(req.body?.request || '').trim().slice(0, 1000),
      // The part of a diagram the person tapped: the source line(s) the change is about.
      // An Archify part comes as its JSON and the lines touching it, so it gets more room.
      part: String(req.body?.part || '').slice(0, 2500),
      // The Archify type a conversion writes, when the person chose one.
      type: String(req.body?.type || '').slice(0, 20),
    };
    let current = '';
    if (promptPacks.PACKS[req.params.packId]?.needsFile) {
      // The file is read here, never taken from the browser.
      if (!workspaceFormat.isWritablePath(input.path)) return res.status(400).json({ message: 'Ficheiro fora do formato yourlab/.' });
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      current = await reader.readFile(input.path).catch(() => '');
      // An unsaved studio draft is what the person is looking at; the change starts there.
      if (typeof req.body?.draft === 'string' && req.body.draft.length <= 60000) current = req.body.draft;
    }
    let code = null;
    if (promptPacks.PACKS[req.params.packId]?.needsCode && input.area) {
      // Only an area the survey found — never a path typed in.
      const known = (req.loadedProject.repositorySurvey?.modules || []).some((entry) => entry.name === input.area);
      if (!known) return res.status(400).json({ message: 'Essa parte do código não está no levantamento. Levante o código primeiro.' });
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      code = await readArea(repository, input.area);
    }
    const outcome = await runPack(req.params.packId, {
      projectId: req.params.projectId,
      snapshot: req.loadedProject.workspace?.snapshot || null,
      task: input.taskId ? workItems.findWorkItem(req.loadedProject, input.taskId) : null,
      code,
      current,
      input,
    });
    if (outcome.error) {
      // A model or provider failure is kept on the task it was for (or a task of its own).
      if ((outcome.status || 400) >= 409) {
        await recordAiRun(req.params.projectId, req.auth.user.id, { title: promptPacks.PACKS[req.params.packId]?.label || req.params.packId, request: input.request, target: input.path || input.area || '', taskId: input.taskId, error: outcome.error }).catch(() => null);
      }
      return res.status(outcome.status || 400).json({ message: outcome.error });
    }
    // The impact plan goes into the save's task, where the person adds detail before Claude Code.
    if (req.params.packId === 'impact' && input.taskId && outcome.result) {
      await updateStore(async (store) => {
        const target = store.projects.find((entry) => entry.id === req.params.projectId);
        const list = workItems.getWorkItems(target);
        const index = list.findIndex((entry) => entry.id === input.taskId);
        if (index < 0) return;
        list[index] = { ...list[index], descriptionMarkdown: workItems.withImpactPlan(list[index].descriptionMarkdown, outcome.result), updatedAt: new Date().toISOString() };
        workItems.setWorkItems(target, list);
      });
    }
    if (outcome.result?.file) {
      outcome.result.file.view = workspaceFormat.pieceOf(outcome.result.file.path, outcome.result.file.content, { capabilities: capabilitiesOf(req.loadedProject) });
    }
    outcome.taskId = await recordAiRun(req.params.projectId, req.auth.user.id, {
      title: promptPacks.PACKS[req.params.packId].label || req.params.packId,
      request: input.request,
      target: input.path || input.capability || input.area,
      outcome,
      taskId: input.taskId,
    });
    return res.json(outcome);
  });

  // Creates the smaller tasks a person accepted from split_task, under the original.
  /**
   * One task per step of filling the artefacts from code. Steps that already have a task
   * are left alone, so pressing it twice never duplicates work.
   */
  app.post('/api/projects/:projectId/ai-steps', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const steps = aiSteps.planSteps(req.loadedProject.repositorySurvey);
      if (!steps.length) return res.status(409).json({ message: 'Levante o código primeiro (Resumo → Documentação).' });
      let created = 0;
      let stepList = [];
      await updateStore(async (store) => {
        const project = store.projects.find((entry) => entry.id === req.params.projectId);
        if (!project) throw new Error('Projecto não encontrado.');
        const list = workItems.getWorkItems(project);
        const now = new Date().toISOString();
        const records = steps
          .filter((step) => !workItems.findBySourceRef(list, stepRef(step.key)))
          .map((step) => workItems.normalizeWorkItem({
            id: `witem_${crypto.randomUUID()}`,
            title: `IA ${steps.indexOf(step) + 1}/${steps.length}: ${step.title}`,
            descriptionMarkdown: `Escrever \`${step.target}\` a partir do código.\n\nExecute em Artefactos → Preencher a partir do código. Nada é escrito sem carregar em Escrever.`,
            complexity: 'low',
            status: 'planned',
            origin: 'platform',
            executorMode: 'human',
            deliveryStageId: 'unclassified',
            sourceRefs: [{ ...stepRef(step.key), label: step.target }],
            createdAt: now,
            updatedAt: now,
            createdBy: req.auth.user.id,
            updatedBy: req.auth.user.id,
          }, { project, actorUserId: req.auth.user.id, nowIso: () => now }));
        created = records.length;
        workItems.setWorkItems(project, [...list, ...records].slice(0, 2000));
        stepList = stepsWithTasks(project);
        if (created) {
          appendActivity(store, { projectId: project.id, actorUserId: req.auth.user.id, action: 'ai_steps_created', details: { count: created } });
        }
      });
      return res.json({ created, aiSteps: stepList });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** Runs one step: reads its sources, makes one call, returns files to review. Writes nothing. */
  app.post('/api/projects/:projectId/ai-steps/run', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    if (typeof runPack !== 'function') return res.status(503).json({ message: 'Os pacotes de IA não estão ligados nesta instalação.' });
    try {
      const project = req.loadedProject;
      const step = aiSteps.planSteps(project.repositorySurvey).find((entry) => entry.key === String(req.body?.key || ''));
      if (!step) return res.status(404).json({ message: 'Passo desconhecido. Levante o código outra vez.' });
      const repository = gitRepositories.normalizeProjectRepository(project.repository);
      if (!repository) return noRepository(res);
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      const snapshot = project.workspace?.snapshot || null;

      let outcome;
      if (step.kind === 'spec') {
        // Requirements already have their own pack; its answer becomes one file here.
        const code = await readArea(repository, step.area);
        outcome = await runPack('artefacts_from_code', { projectId: project.id, snapshot, code, input: { area: step.area } });
        if (!outcome.error) {
          const { result } = outcome;
          outcome.result = {
            files: result.requirements.length ? aiSteps.checkFiles(step, [{ path: result.path, content: result.spec }]) : [],
            summary: result.summary,
          };
        }
      } else {
        const sources = [];
        for (const filePath of step.sources) {
          const content = await reader.readFile(filePath).catch(() => '');
          if (content) sources.push({ path: filePath, content });
        }
        const single = !step.target.endsWith('/');
        const current = single ? await reader.readFile(step.target).catch(() => '') : '';
        outcome = await runPack('artefact_from_code', { projectId: project.id, snapshot, step, sources: aiSteps.readSources(sources), current, input: {} });
      }
      if (outcome.error) {
        const failedStep = workItems.findBySourceRef(workItems.getWorkItems(project), stepRef(step.key));
        if (failedStep) await recordAiRun(project.id, req.auth.user.id, { title: step.title, target: step.target, taskId: failedStep.id, error: outcome.error }).catch(() => null);
        return res.status(outcome.status || 400).json({ message: outcome.error });
      }
      for (const file of outcome.result.files) {
        const before = await reader.readFile(file.path).catch(() => '');
        file.exists = Boolean(before);
        file.sha = workspaceFormat.fileSha(before);
        file.diff = promptDiff(before, file.content);
        file.view = workspaceFormat.pieceOf(file.path, file.content, { capabilities: capabilitiesOf(project) });
      }
      const stepTask = workItems.findBySourceRef(workItems.getWorkItems(project), stepRef(step.key));
      await recordAiRun(req.params.projectId, req.auth.user.id, {
        title: step.title,
        target: step.target,
        outcome,
        taskId: stepTask?.id || '',
      });
      return res.json({ key: step.key, ...outcome });
    } catch (error) {
      return res.status(502).json({ message: error.message });
    }
  });

  /**
   * What a task touches: the artefacts it points to and, when one is a diagram or workflow
   * linked to code, that code and the scope it may be written in. Read here, never sent
   * by the browser — the same function guards the write.
   */
  async function taskContext(project, task) {
    const repository = gitRepositories.normalizeProjectRepository(project.repository);
    if (!repository) return { repository: null };
    const mainReader = await workspaceSync.pickReader(repository, { remoteClient });
    // A task with an open Change is read from its branch: the next round builds on the last one.
    const open = openChange(task);
    const reader = open ? await branchReader(repository, open) : mainReader;
    const paths = [...new Set((task.sourceRefs || [])
      .filter((ref) => ref.type === 'artifact' && workspaceFormat.isWritablePath(String(ref.id)))
      .map((ref) => String(ref.id)))].slice(0, 4);
    const artefacts = [];
    let codeFiles = [];
    let scope = null;
    for (const filePath of paths) {
      artefacts.push({ path: filePath, content: await reader.readFile(filePath).catch(() => '') });
      // ponytail: the first linked artefact sets the code scope; merge scopes if tasks start spanning two.
      if (!scope && (/^yourlab\/diagrams\/.+\.(mmd|json)$/.test(filePath) || /^yourlab\/workflows\//.test(filePath))) {
        const linked = await loadArtefactCode(repository, filePath, '', reader).catch(() => null);
        if (linked?.scope?.prefixes?.length) ({ scope, codeFiles } = linked);
      }
    }
    return { repository, reader, mainReader, artefacts, codeFiles, scope, change: open };
  }

  /**
   * The readiness gate (plan I6): what the project still lacks before the first cycle, unless a
   * person let this task build anyway — that override is a decision on the task, with its reason.
   * The list is the one the pages show (lib/nova-pronto.js): five points, wherever they were
   * written. What waits comes in `waiting`, so nobody builds as if it were decided.
   */
  function buildGate(project, task) {
    const { pronto: ready, agora, espera } = nova.pronto(project);
    const missing = agora.filter((item) => !item.ok).map((item) => ({ id: item.id, label: item.nome, how: item.desc }));
    const override = (task?.updates || []).find((update) => update.decision?.gateOverride);
    const waiting = espera.filter((item) => !item.ok).map((item) => ({ id: item.id, label: item.nome, when: item.sinal }));
    return { open: ready || Boolean(override), missing, waiting, override: override?.decision?.rationale || '' };
  }

  function gateMessage(missing) {
    return `Antes de construir código, falta: ${missing.map((item) => `${item.label} (${item.how.replace(/\.$/, '')})`).join('; ')}. Resolva-o em Hoje, «Pronto para construir», ou uma pessoa autoriza esta tarefa na plataforma, com a razão.`;
  }

  /** Records «Construir mesmo assim»: an accepted decision of the person, never silent. */
  async function recordGateOverride(projectId, taskId, actorUserId, reason, missing) {
    await updateStore(async (store) => {
      const target = store.projects.find((entry) => entry.id === projectId);
      const list = workItems.getWorkItems(target);
      const index = list.findIndex((entry) => entry.id === taskId);
      if (index < 0) return;
      const now = new Date().toISOString();
      const { item, update } = workItems.addWorkItemDecision(list[index], {
        proposal: `Construir antes de estar pronto: falta ${missing.map((entry) => entry.label).join(', ')}`,
        rationale: reason,
        changedBy: 'human',
        status: 'accepted',
        decidedBy: actorUserId,
        decidedAt: now,
        kind: 'design',
        gateOverride: true,
      }, { actorUserId, nowIso: () => now });
      list[index] = item;
      workItems.setWorkItems(target, list);
      appendActivity(store, { projectId, actorUserId, action: 'gate_override', details: { workItemId: taskId, updateId: update.id, missing: missing.map((entry) => entry.id) } });
    });
  }

  /** The task's Change while it is still open (not merged, not rejected). */
  function openChange(task) {
    return task?.change?.status === 'open' ? task.change : null;
  }

  function branchReader(repository, change) {
    return changes.readerFor({ dataDir, repository, change, remoteClient, createLocalReader: workspaceSync.createLocalReader, createRemoteReader: workspaceSync.createRemoteReader });
  }

  /** Saves the task's Change (and anything else on the task) in one store update. */
  async function saveChange(projectId, taskId, patch) {
    let saved = null;
    await updateStore(async (store) => {
      const target = store.projects.find((entry) => entry.id === projectId);
      const list = workItems.getWorkItems(target);
      const index = list.findIndex((entry) => entry.id === taskId);
      if (index < 0) return;
      list[index] = { ...list[index], change: { ...(list[index].change || {}), ...patch, updatedAt: new Date().toISOString() } };
      workItems.setWorkItems(target, list);
      saved = workItems.findWorkItem(target, taskId);
    });
    return saved;
  }

  /** The task's sessions, closed: what one delivered, asked or left is no longer being done by it. */
  const endRuns = (item) => (item.runs || []).map((run) => (run.endedAt ? run : { ...run, endedAt: new Date().toISOString() }));

  /** Adds one note to a task and, when given, moves its status. */
  /** Into (or out of) Claude Code's pile. Queued means ready: the person has said what to do. */
  async function setForClaude(projectId, taskId, actorUserId, on, { note = '', patch = null } = {}) {
    let pile = 0;
    await updateStore(async (store) => {
      const target = store.projects.find((entry) => entry.id === projectId);
      const list = workItems.getWorkItems(target);
      const index = list.findIndex((entry) => entry.id === taskId);
      if (index < 0) return;
      const now = new Date().toISOString();
      const before = list[index];
      const changed = patch ? patch(before, now) : {};
      const status = changed.status || before.status;
      const queued = on && ['planned', 'waiting_review', 'waiting_input', 'blocked'].includes(before.status) ? 'ready' : status;
      list[index] = workItems.addWorkItemUpdate({ ...before, ...(on ? {} : { runs: endRuns(before) }), ...changed, forClaude: on, status: queued, agentStatus: '', updatedAt: now }, note || (on ? 'Na fila do Claude Code (MCP).' : 'Tirada da fila do Claude Code.'), { actorUserId, nowIso: () => now });
      workItems.setWorkItems(target, list);
      appendActivity(store, { projectId, actorUserId, action: 'work_item_updated', details: { workItemId: taskId, forClaude: on } });
      pile = workItems.claudeQueue(list).length;
    });
    return pile;
  }


  // Delivered, asked about or closed: it is a person's turn, so the task is out of Claude's queue.
  const OUT_OF_QUEUE = new Set(['waiting_review', 'waiting_input', 'completed', 'cancelled']);
  async function noteOnTask(projectId, taskId, actorUserId, body, status = '') {
    let saved = null;
    await updateStore(async (store) => {
      const target = store.projects.find((entry) => entry.id === projectId);
      const list = workItems.getWorkItems(target);
      const index = list.findIndex((entry) => entry.id === taskId);
      if (index < 0) return;
      const now = new Date().toISOString();
      // A status set here is the task's state now: the retired runtime's agentStatus goes with it.
      list[index] = workItems.addWorkItemUpdate(status ? { ...list[index], status, agentStatus: '', ...(OUT_OF_QUEUE.has(status) ? { forClaude: false, runs: endRuns(list[index]) } : {}) } : list[index], body, { actorUserId, nowIso: () => now });
      workItems.setWorkItems(target, list);
      saved = workItems.findWorkItem(target, taskId);
      appendActivity(store, { projectId, actorUserId, action: status === 'completed' ? 'task_resolved' : 'work_item_updated', details: { workItemId: taskId, status } });
    });
    return saved;
  }

  /**
   * What the AI decided on its own, on the task as proposed decisions: each waits for a
   * person to accept or reject it (Tarefas, Decisões). Returns how many were recorded.
   */
  async function recordAiDecisions(projectId, taskId, actorUserId, decisions, files = []) {
    // `decisions` come from adrProposals: normalised, the significant ones with their ADR.
    if (!taskId || !decisions?.length) return 0;
    await updateStore(async (store) => {
      const target = store.projects.find((entry) => entry.id === projectId);
      const list = workItems.getWorkItems(target);
      const index = list.findIndex((entry) => entry.id === taskId);
      if (index < 0) return;
      const now = new Date().toISOString();
      let item = list[index];
      for (const entry of decisions) {
        const result = workItems.addWorkItemDecision(item, {
          // What the AI wrote, and what its choice touches.
          artifact: files[0] || entry.affects[0] || '',
          affects: entry.affects,
          proposal: entry.decision,
          rationale: entry.why,
          changedBy: 'agent',
          kind: entry.kind,
          adr: entry.adr || '',
          security: entry.security === true,
          precisa: entry.precisa || '',
          simples: entry.simples || '',
        }, { actorUserId, nowIso: () => now });
        item = result.item;
        appendActivity(store, { projectId, actorUserId, action: 'work_item_decision_proposed', details: { workItemId: taskId, updateId: result.update.id, artifact: result.update.decision.artifact } });
      }
      list[index] = { ...item, status: 'waiting_review', updatedAt: now, updatedBy: actorUserId };
      workItems.setWorkItems(target, list);
    });
    return decisions.length;
  }

  /**
   * The ADR proposals an AI's decisions call for (fosa ch19 p.304–305): one file for each
   * decision that changes the architecture or touches security, written in the same commit
   * as the work it came with. Returns the decisions — normalised, each significant one with
   * its ADR number — and the files. A person rules on each ADR in Decisões.
   */
  async function adrProposals(reader, rawDecisions, { taskId = '', taskTitle = '', written = [] } = {}) {
    const decisions = promptPacks.decisionsOf({ decisions: rawDecisions });
    const significant = decisions.filter(promptPacks.isSignificant);
    if (!significant.length) return { decisions, files: [] };
    const existing = (await reader.listTree('yourlab/decisions/').catch(() => [])).filter((entry) => workspaceFormat.kindOf(entry) === 'decision');
    const today = new Date().toISOString().slice(0, 10);
    const files = [];
    for (const entry of significant) {
      const title = entry.decision.slice(0, 90);
      const { number, path: filePath } = workspaceFormat.nextDecisionPath([...existing, ...files.map((file) => file.path)], title);
      entry.adr = String(number).padStart(4, '0');
      files.push({
        path: filePath,
        content: workspaceFormat.serializeDecision({
          number,
          title,
          status: 'proposed',
          // Security alone is a quality the system must hold: a characteristic.
          kind: entry.kind === 'design' ? 'characteristics' : entry.kind,
          author: 'IA',
          date: today,
          task: taskId,
          context: `Decidido pela IA${taskTitle ? ` na tarefa «${taskTitle}»` : ''}${written.length ? `, ao escrever ${written.join(', ')}` : ''}.${entry.security ? ' Toca na segurança: decide sempre uma pessoa.' : ''}`,
          decision: [entry.decision, entry.why].filter(Boolean).join(' — '),
          consequences: entry.affects.length ? `Toca em: ${entry.affects.join(', ')}.` : '',
        }),
      });
    }
    return { decisions, files };
  }

  /**
   * The fitness functions on a change before it is written (lib/fitness.js): what a person
   * sees above «Escrever», and what refuses a write — from the platform or from the MCP.
   */
  /** Counts the checks that refused a proposal or a write: which rule the AI breaks most (plan I8). */
  async function countRefusals(projectId, report) {
    const ids = [...new Set(report.results.filter((entry) => entry.level === 'error').map((entry) => entry.id))];
    if (!ids.length) return;
    await updateStore(async (store) => {
      const target = store.projects.find((entry) => entry.id === projectId);
      if (!target) return;
      target.checkRefusals = { ...(target.checkRefusals || {}) };
      for (const id of ids) target.checkRefusals[id] = (Number(target.checkRefusals[id]) || 0) + 1;
    });
  }

  async function changeChecks(project, reader, files, rawDecisions) {
    const before = new Map(await Promise.all(files.map(async (file) => [file.path, await reader.readFile(file.path).catch(() => '')])));
    return fitness.checkChange({
      files,
      before,
      snapshot: project.workspace?.snapshot || null,
      decisions: promptPacks.decisionsOf({ decisions: rawDecisions }),
      packages: await fitness.packagesWith(reader),
      exists: fitness.existsWith(reader),
    });
  }

  /** The skills a task needs, from its words and the files it points at or already changed. */
  const skillsFor = (task) => yourlabSkills.forTask({ title: task?.title, description: task?.descriptionMarkdown, paths: [...(task?.sourceRefs || []).filter((ref) => ref.type === 'artifact').map((ref) => String(ref.id)), ...(task?.change?.paths || [])] });

  const MASTER_RULE = 'Siga a skill yourlab-build (ou ler_skill, se não a tem) (regra-mestra, o que vai para a tarefa, como escreve). Vale mais do que a skill: não pare por faltar informação. Procure-a no repositório; o que não estiver lá, decida pelo mais simples que se possa desfazer, diga-o em decisoes e continue; o que só o cliente sabe vai em abrir_questao. Em resumo: código e os artefactos que o descrevem mudam juntos, no mesmo ramo; no fim, concluir_tarefa com `testes` (comando e resultado) e, se nenhum artefacto mudou, `sem_artefactos` (porquê). Não escreva registos de sessão em ficheiros. Sem isto a alteração não se junta.';

  /** The master rule on a Change (lib/trace.js). The small model's own documents are their trace. */
  function traceOf(project, task, changed) {
    if (!task?.change || task.change.origin === 'deepinfra') return { results: [], ran: [] };
    return checkTrace({ files: changed, task: task.id, snapshot: project.workspace?.snapshot || null, record: task.change.record || null });
  }

  /** What the master rule still asks of the task's Change, as it is on its branch now. */
  async function traceMissing(projectId, taskId, repository) {
    const project = await loadProject(projectId);
    const task = workItems.findWorkItem(project, taskId);
    const changed = await changes.files({ dataDir, repository, change: task.change, remoteClient }).catch(() => null);
    const missing = changed ? traceOf(project, task, changed).results.filter((entry) => entry.level === 'error').map((entry) => entry.message) : [];
    // Told while Claude is still there to settle it, not when a person tries to merge.
    const { conflict, files } = await changes.situation({ repository, change: task.change, remoteClient }).catch(() => ({}));
    if (conflict === 'yes') missing.push(`O ramo tem conflitos com ${task.change.base}${files.length ? ` em ${files.join(', ')}` : ''}: traz o ${task.change.base} para dentro deste ramo (git merge origin/${task.change.base}: a cópia aqui já está em dia, não é preciso rede), guarda o que os dois lados queriam, corre os testes e conclui de novo.`);
    return missing;
  }

  /** What the person refused: this piece as it was, and the choices said no to anywhere in the project. */
  const naoQuer = (project, task) => [
    ...(task.change?.status === 'rejected' && task.change.reason ? [`A tentativa anterior desta peça foi rejeitada: ${task.change.reason}`] : []),
    ...workItems.getWorkItems(project).flatMap((item) => (item.updates || []).filter((update) => update.decision?.status === 'rejected').map((update) => `Não quer «${update.decision.proposal}»${update.decision.motivo ? `. Quer: ${update.decision.motivo}` : ''}`)),
  ].slice(-20);

  /** Everything needed to do a task elsewhere (Claude, through the MCP): read here, as «Resolver com IA» reads it. */
  app.get('/api/projects/:projectId/work-items/:workItemId/context', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const project = req.loadedProject;
      const task = workItems.findWorkItem(project, req.params.workItemId);
      if (!task) return res.status(404).json({ message: 'Tarefa não encontrada.' });
      const { repository, reader, artefacts = [], codeFiles = [], scope, change = null } = await taskContext(project, task);
      // Another round: what the person asked for, and what still keeps this one from being merged.
      const review = change ? await changeReview(project, task).catch(() => null) : null;
      return res.json({
        project: { id: project.id, name: project.name, repository: repository ? { fullName: repository.fullName, url: repository.url, defaultBranch: repository.defaultBranch } : null },
        task: { id: task.id, title: task.title, status: task.status, description: task.descriptionMarkdown || '', acceptanceCriteria: task.acceptanceCriteriaMarkdown || '' },
        artefacts,
        code: { mayWriteIn: scope?.prefixes || [], files: codeFiles },
        // The same few lines every AI request starts from (lib/project-context.js).
        context: contextText(project, { task }),
        outline: promptPacks.projectOutline(project.workspace?.snapshot),
        // The engineer's drawing (new pages), and when to stop and ask about it.
        drawing: nova.desenhoDaTarefa(project, task.id) || undefined,
        // How to work, as the admin wrote it on the platform's Claude page: follow it.
        instructions: await claudePrompts.instructionsFor(dataDir, task),
        masterRule: MASTER_RULE,
        // The owner's own words, and what they already said no to: both are worth more than any document.
        pedido: nova.ler(project).ideia || undefined,
        frasesDestaPeca: nova.ler(project).cobertura.filter((entry) => entry.tarefas.includes(task.id)).map((entry) => entry.frase),
        naoQuer: naoQuer(project, task),
        answers: (task.questions || []).filter((entry) => entry.answer).map(({ question, answer }) => ({ question, answer })),
        ...(change ? { previousRound: {
          branch: change.branch, round: change.round, asked: change.request || '',
          toFix: (review?.checks.results || []).filter((entry) => entry.level === 'error').map((entry) => `${entry.file ? `${entry.file}: ` : ''}${entry.message}`),
          blocking: review?.gate.reasons || [],
        } } : {}),
        // Fixed by the engineers (yourlab/versions.md): change only through a decision.
        approved: ArtefactLine.approvedArtefacts(project.workspace?.snapshot),
        // Accepted architecture decisions: follow them; to go against one, propose a new one.
        decisions: promptPacks.acceptedDecisions(project.workspace?.snapshot),
        // What the project has not decided yet: no code while this is not empty (unless authorised).
        notReadyToBuild: buildGate(project, task).missing.map((item) => `${item.id} ${item.label}: ${item.how}`),
        // Decided later on purpose. Code may start, but not as if these were settled: a stand-in, said in decisoes.
        decidedLater: buildGate(project, task).waiting.map((item) => `${item.label}: ${item.when.charAt(0).toLowerCase()}${item.when.slice(1)}. Não a dê por decidida: se a tarefa precisar dela, use uma peça a fingir ou o mais simples que se possa desfazer, diga-o em decisoes e continue.`),
        // The formats are the yourlab skills (yourlab-diagram, -spec, -adr, -phase, -project, -mockup); this is what they cannot know.
        rules: 'Formatos: as skills yourlab-* (e yourlab/GUIDE.md). Código só dentro de mayWriteIn. Ficheiros inteiros. Não mexa em meta.canvas. Antes de entregar, validar. Cada escolha que a tarefa não fixava vai em decisoes, com tipo; as de arquitectura viram ADR proposto (não escreva em yourlab/decisions/).',
        // The skills this task needs (docs/claude-skills-runtime-plan.md): loaded, or fetched with ler_skill.
        skills: { ...yourlabSkills.version(), use: skillsFor(task), how: 'Carrega estas skills (ferramenta Skill) antes de começar. Se não as tens, chama ler_skill para cada uma.' },
        // A diagram the task touches comes with Archify's rules for its type, as «Resolver com IA» gets them.
        archify: Object.fromEntries(artefacts.filter((file) => archifyDiagram.isPath(file.path)).map((file) => {
          const type = archifyDiagram.parse(file.content).type?.id || 'architecture';
          return [file.path, { type, rules: archify.promptNote(type) }];
        })),
      });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /**
   * The readiness gate is asked here, where the code is handed over: a task linked to code
   * waits for the decisions due before code — or a person's reason, kept on the task.
   * False when it answered the request itself.
   */
  async function passGate(project, task, req, res) {
    const { scope } = await taskContext(project, task).catch(() => ({}));
    if (!scope?.prefixes?.length) return true;
    const gate = buildGate(project, task);
    if (gate.open) return true;
    const reason = String(req.body?.override || '').trim().slice(0, 500);
    // A person authorises; an access key (an AI) cannot authorise itself.
    if (!reason || req.auth.viaAccessKey) { res.status(409).json({ message: gateMessage(gate.missing), needsOverride: true, missing: gate.missing }); return false; }
    await recordGateOverride(project.id, task.id, req.auth.user.id, reason, gate.missing);
    return true;
  }

  // Sessions spend the admin's Claude plan: only an admin, signed in, opens one.
  const mayOpenSession = (req) => req.auth.user?.role === 'super_admin' && !req.auth.viaAccessKey;
  const opening = new Set();

  /**
   * Opens a Claude session for a queued task and keeps it on the task, opened or not. The text
   * says only which task: the session reads the rest through the MCP, with its own key.
   */
  /** Lines of what Claude is doing, on the task's last run (registar_progresso, the server's stream). */
  async function addProgress(projectId, taskId, entries, patch = {}) {
    let count = 0;
    await updateStore(async (store) => {
      const target = store.projects.find((entry) => entry.id === projectId);
      const list = workItems.getWorkItems(target);
      const index = list.findIndex((entry) => entry.id === taskId);
      if (index < 0 || !(list[index].runs || []).length) return;
      const now = new Date().toISOString();
      const runs = [...list[index].runs];
      const last = runs[runs.length - 1];
      const progress = [...(last.progress || []), ...entries.map((entry) => ({ at: now, step: String(entry.step || '').slice(0, 80), note: String(entry.note || '').slice(0, 300) }))].slice(-30);
      runs[runs.length - 1] = { ...last, ...patch, progress, lastActivityAt: now };
      count = progress.length;
      list[index] = { ...list[index], runs, updatedAt: now };
      workItems.setWorkItems(target, list);
    });
    return count;
  }

  /** The skills a run used, merged into its last run (Servidor stream, ler_skill, concluir_tarefa). */
  async function noteSkillsUsed(projectId, taskId, names, via) {
    const clean = [...new Set((names || []).map((name) => String(name).replace(/^yourlab:/, '').trim()).filter((name) => yourlabSkills.NAMES.includes(name)))];
    if (!clean.length) return;
    await updateStore(async (store) => {
      const target = store.projects.find((entry) => entry.id === projectId);
      const list = workItems.getWorkItems(target);
      const index = list.findIndex((entry) => entry.id === taskId);
      if (index < 0 || !(list[index].runs || []).length) return;
      const runs = [...list[index].runs];
      const last = runs[runs.length - 1];
      runs[runs.length - 1] = { ...last, skillsUsed: [...new Set([...(last.skillsUsed || []), ...clean])], skillsVia: [...new Set([...(last.skillsVia || []), via])] };
      list[index] = { ...list[index], runs };
      workItems.setWorkItems(target, list);
    });
  }

  /**
   * An artefact written without its skill: a line on the run, so the review sees it. Only for runs that
   * say which skills they used (the Servidor stream, ler_skill, concluir_tarefa) — silence is not proof.
   */
  async function warnSkills(projectId, taskId) {
    const task = workItems.findWorkItem(await loadProject(projectId), taskId);
    const run = (task?.runs || []).slice(-1)[0];
    if (!run || !task.change?.paths?.length) return;
    const needed = [...new Set(task.change.paths.map(yourlabSkills.skillOfPath).filter(Boolean))];
    const used = run.skillsUsed || [];
    const missing = needed.filter((name) => !used.includes(name));
    if (!missing.length) return;
    await addProgress(projectId, taskId, [{ step: 'aviso', note: used.length ? `escreveu artefactos sem a skill ${missing.join(', ')}` : `não disse que skills usou (precisava de ${missing.join(', ')})` }], { skillsMissing: missing });
  }

  /** Servidor mode (lib/claude-runner.js): Claude Code in a container here, one task at a time. */
  const runnerToken = deps.runnerGitToken || (async () => gitSettings.resolveGitToken(dataDir));
  const runner = deps.claudeRunner || claudeRunner.createRunner({
    dataDir,
    accessKeys,
    gitToken: runnerToken,
    // Tests put a fake Docker and a local origin here.
    spawnImpl: deps.runnerSpawn, exec: deps.runnerExec, cloneUrl: deps.runnerCloneUrl,
    onEvent: async (job, line, meta = {}) => {
      if (job.kind === 'test') return;
      await addProgress(job.projectId, job.taskId, [line], meta.sessionId ? { sessionId: meta.sessionId } : {});
    },
    // A skill loaded in the container is kept at once: concluir_tarefa (and its warning) comes before the run ends.
    onSkill: async (job, name) => { if (job.kind !== 'test') await noteSkillsUsed(job.projectId, job.taskId, [name], 'servidor'); },
    onEnd: async (job, outcome) => {
      if (job.kind === 'test') {
        await claudeSessions.failTest(dataDir, job.projectId, job.code, outcome.error || `O Claude correu no servidor mas não chamou confirmar_ligacao. Disse: ${outcome.result.slice(0, 200) || 'nada'}`);
        return;
      }
      const cost = outcome.costUsd ? `$${outcome.costUsd.toFixed(2)}` : '';
      // A person stopped it: nothing failed, and what it had done stays for the next session.
      if (outcome.stopped) { await addProgress(job.projectId, job.taskId, [{ step: 'em pausa', note: cost }], { sessionId: outcome.sessionId, costUsd: outcome.costUsd, paused: true }); return; }
      await addProgress(job.projectId, job.taskId, [{ step: outcome.error ? 'parou' : 'terminou', note: [outcome.error, cost].filter(Boolean).join(' · ') }], { sessionId: outcome.sessionId, costUsd: outcome.costUsd, ...(outcome.ramMb ? { ramMb: outcome.ramMb } : {}), ...(outcome.skillsAvailable?.length ? { skillsAvailable: outcome.skillsAvailable } : {}), ...(outcome.error ? { error: outcome.error } : {}) });
      // Claude ends in concluir_tarefa or perguntar_pessoa; anything else is a run that stopped halfway.
      const task = workItems.findWorkItem(await loadProject(job.projectId), job.taskId);
      if (task && ['ready', 'planned', 'in_progress'].includes(task.status) && task.forClaude) {
        await noteOnTask(job.projectId, job.taskId, job.userId, `O Claude terminou no servidor sem concluir nem perguntar. ${outcome.error || outcome.result.slice(0, 300)}`.trim(), 'failed');
        if (ligadas.has(job.projectId) && DA_CONTA.test(outcome.error)) await pararConstrucao(job.projectId, `O Claude não consegue trabalhar agora: ${outcome.error}`, 'conta');
      }
      empurrar(job.projectId);
    },
  });
  const localReady = () => runner.configured();
  /** Why the server cannot copy a repository ('' when it can): it needs the GitHub account to clone and push. */
  const noGitAccount = () => runnerToken().then(() => '', (error) => error.message);
  const sessionStatus = async (projectId) => claudeSessions.status(dataDir, projectId, { localReady: await localReady() });
  const platformPort = () => Number(deps.port || process.env.PORT) || 3000;

  /** `onde: 'local'`: this run is on the server, whatever the project's own setting says. */
  async function openSession(project, taskId, actorUserId, reason, onde = '') {
    if (opening.has(taskId)) return { error: 'Já está a abrir uma sessão para esta tarefa.' };
    opening.add(taskId);
    try { return await fireSession(project, taskId, actorUserId, reason, onde); } finally { opening.delete(taskId); }
  }

  async function fireSession(project, taskId, actorUserId, reason, onde) {
    // The skills version it ran with: step 5 of the skills plan compares before and after.
    const run = { at: new Date().toISOString(), reason, skills: yourlabSkills.version().version };
    try {
      const task = workItems.findWorkItem(project, taskId);
      const title = task?.title || '';
      const { mode, run: settings } = await sessionStatus(project.id);
      if ((onde || mode) === 'local') {
        const repository = gitRepositories.normalizeProjectRepository(project.repository);
        if (!repository) throw new Error('Este projecto não tem repositório ligado.');
        const branch = openChange(task)?.branch || changes.branchFor(taskId);
        // A change or an answer continues the same conversation; a new start begins a new one.
        const resume = reason === 'start' ? '' : [...(task?.runs || [])].reverse().find((entry) => entry.mode === 'local' && entry.sessionId)?.sessionId || '';
        const { position } = runner.enqueue({ projectId: project.id, taskId, userId: actorUserId, repository, branch, resume, port: platformPort(), settings, text: claudeSessions.taskText(project.id, taskId, title, reason, { branch, skills: skillsFor(task) }), system: await claudePrompts.writingStyle(dataDir) });
        Object.assign(run, { mode: 'local', settings, ...(position > 1 ? { progress: [{ at: run.at, step: 'na fila do servidor', note: `à espera de ${position - 1}` }] } : {}) });
      } else {
        // The cloud session reads the skills from the repository it clones: bring them to the pinned version
        // first. A failure here does not stop the session — ler_skill still serves them over the MCP.
        const repository = gitRepositories.normalizeProjectRepository(project.repository);
        if (repository && !(await skillsCurrent(repository))) {
          // What happened is a line on the run (the run keeps its progress lines, not extra fields).
          let note;
          try { await workspaceIo.writeFiles(dataDir, repository, yourlabSkills.repositoryFiles(), `skills yourlab ${yourlabSkills.version().version} para as sessões do Claude`); note = `skills ${yourlabSkills.version().version} escritas em .claude/skills/`; } catch (error) { note = `não foi possível escrever as skills no repositório (${error.message.slice(0, 160)}): a sessão usa ler_skill`; }
          run.progress = [{ at: new Date().toISOString(), step: 'skills', note }];
        }
        Object.assign(run, await claudeSessions.open(dataDir, project.id, claudeSessions.taskText(project.id, taskId, title, reason, { skills: skillsFor(task) }), { fetchImpl: deps.sessionFetch }));
      }
    } catch (error) {
      run.error = error.message;
    }
    await updateStore(async (store) => {
      const target = store.projects.find((entry) => entry.id === project.id);
      const list = workItems.getWorkItems(target);
      const index = list.findIndex((entry) => entry.id === taskId);
      if (index < 0) return;
      list[index] = workItems.addWorkItemUpdate({ ...list[index], runs: [...(list[index].runs || []), run] }, run.error ? 'A sessão do Claude não abriu.' : 'Sessão do Claude aberta.', { actorUserId });
      workItems.setWorkItems(target, list);
      appendActivity(store, { projectId: project.id, actorUserId, action: run.error ? 'claude_session_failed' : 'claude_session_opened', details: { workItemId: taskId, reason } });
    });
    return run;
  }

  /** After a change or an answer: a session at once when the project has them, else the queue. */
  async function resumeWith(req, project, taskId, reason) {
    if (!mayOpenSession(req)) return null;
    // The next round runs where the last one did: its clone and its conversation are there.
    const last = (workItems.findWorkItem(project, taskId)?.runs || []).slice(-1)[0];
    const wanted = req.body?.onde === 'local' || last?.mode === 'local';
    const cloud = (await sessionStatus(project.id)).ready;
    // Not linked to the cloud, but the server has Claude: there, instead of a queue nobody opens.
    const onde = (wanted || !cloud) && await localReady() ? 'local' : '';
    if (!onde && !cloud) return null;
    return openSession(project, taskId, req.auth.user.id, reason, onde);
  }

  /** «Começar»: the task goes to Claude now, in a session of its own. */
  app.post('/api/projects/:projectId/work-items/:workItemId/claude/run', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    try {
      if (!mayOpenSession(req)) return res.status(403).json({ message: 'Só um administrador, na plataforma, abre sessões.' });
      const project = req.loadedProject;
      const task = workItems.findWorkItem(project, req.params.workItemId);
      if (!task) return res.status(404).json({ message: 'Tarefa não encontrada.' });
      if (['completed', 'cancelled', 'waiting_review', 'waiting_input'].includes(task.status)) return res.status(409).json({ message: 'Esta tarefa não está por começar: veja o estado dela.' });
      const onde = req.body?.onde === 'local' ? 'local' : '';
      if (onde && !(await localReady())) return res.status(409).json({ message: 'O servidor ainda não tem a conta do Claude: cole a chave em Definições, IA.', needsSetup: true });
      if (!onde && !(await sessionStatus(project.id)).ready) return res.status(409).json({ message: 'Ligue primeiro este projecto ao Claude, em Definições, IA.', needsSetup: true });
      const active = taskState.activeRun(task);
      if (active && task.status === 'in_progress' && req.body?.again !== true) return res.status(409).json({ message: 'O Claude já está a trabalhar nesta tarefa.' });
      if (active && task.status !== 'in_progress' && taskState.stateOf(task).label === 'Enviada ao Claude') return res.status(409).json({ message: 'A sessão desta tarefa ainda está a abrir.' });
      if (!(await passGate(project, task, req, res))) return undefined;
      await setForClaude(project.id, task.id, req.auth.user.id, true, { note: 'A enviar ao Claude.', patch: () => ({ status: 'ready' }) });
      const run = await openSession(project, task.id, req.auth.user.id, (task.runs || []).slice(-1)[0]?.paused ? 'continue' : openChange(task) ? 'revise' : 'start', onde);
      return res.status(run.error ? 502 : 200).json({ message: run.error || '', run, task: workItems.findWorkItem(await loadProject(project.id), task.id) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /* ------------------------------------------------------------ the project's link to Claude sessions */

  /** Whether the repository's main branch has the platform in its .mcp.json: without it no session can call back. */
  /** The repository's .claude/skills/ holds the pinned yourlab skills, file for file (cloud sessions read them from the clone). */
  async function skillsCurrent(repository, reader = null) {
    if (!repository) return false;
    try {
      const read = reader || await workspaceSync.pickReader(repository, { remoteClient });
      for (const file of yourlabSkills.repositoryFiles()) if ((await read.readFile(file.path).catch(() => '')) !== file.content) return false;
      return true;
    } catch { return false; }
  }

  /** The repository has the platform's MCP and the current yourlab skills. */
  async function mcpPrepared(repository) {
    if (!repository) return false;
    try {
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      if (!JSON.parse(await reader.readFile('.mcp.json') || '{}').mcpServers?.[claudeSessions.MCP_NAME]) return false;
      return skillsCurrent(repository, reader);
    } catch { return false; }
  }

  /**
   * The two AIs a person chooses between before asking: the small model (DeepInfra) and Claude Code on
   * this server. Whether each can be used now, by whom is asking, and what is missing. No keys.
   */
  app.get('/api/projects/:projectId/ai-engines', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      const credential = await llmProviderSettings.resolveProviderCredential(dataDir, 'deepinfra');
      const server = await runner.status();
      const missing = !repository ? 'Este projecto ainda não tem um repositório ligado.' : '';
      const notLocal = missing || (!server.configured ? 'Falta guardar a conta do Claude no servidor.' : !mayOpenSession(req) ? 'Só um administrador pode usar o Claude no servidor.' : await noGitAccount());
      return res.json({
        deepinfra: { ready: !missing && Boolean(credential), missing: missing || (credential ? '' : 'Falta a chave da DeepInfra.'), model: credential?.model || '' },
        servidor: { ready: !notLocal, missing: notLocal, setup: !missing && !server.configured && mayOpenSession(req), ahead: server.running.length + server.waiting },
      });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.get('/api/projects/:projectId/claude-sessions', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    try {
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      return res.json({ ...(await sessionStatus(req.loadedProject.id)), runner: await runner.status(), instructions: claudeSessions.INSTRUCTIONS, mcp: await mcpPrepared(repository), skills: { ...yourlabSkills.version(), inRepository: await skillsCurrent(repository) }, github: repository?.provider === 'github', repository: repository?.fullName || '' });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** Where the project's tasks run (cloud or the server). */
  app.put('/api/projects/:projectId/claude-sessions/mode', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só na plataforma.' });
    try { return res.json(await claudeSessions.setMode(dataDir, req.loadedProject.id, String(req.body?.mode || ''), { localReady: await localReady() })); } catch (error) { return res.status(400).json({ message: error.message }); }
  });

  /** How the project's Servidor runs are set: model, effort, turns, minutes (claude-sessions setRun). */
  app.put('/api/projects/:projectId/claude-sessions/run', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só na plataforma.' });
    try { return res.json(await claudeSessions.setRun(dataDir, req.loadedProject.id, req.body || {}, { localReady: await localReady() })); } catch (error) { return res.status(400).json({ message: error.message }); }
  });

  /**
   * «Ver o que o Claude recebe»: the exact texts of the project's next session, in the order Claude
   * gets them, built by the same functions that send them. What is read here is what is sent.
   */
  app.get('/api/projects/:projectId/claude-preview', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    try {
      const project = req.loadedProject;
      const tasks = workItems.getWorkItems(project);
      const task = tasks.find((item) => item.forClaude && !OUT_OF_QUEUE.has(item.status)) || tasks.find((item) => item.status === 'ready') || null;
      const { mode } = await sessionStatus(project.id);
      const sections = [
        ...(mode === 'cloud' ? [{ title: 'Colado uma vez em claude.ai', text: claudeSessions.INSTRUCTIONS }] : []),
        { title: task ? `O pedido · ${task.title}` : 'O pedido · (exemplo: ainda não há tarefa na fila)', text: claudeSessions.taskText(project.id, task?.id || 'witem_…', task?.title || 'Título da tarefa', 'start', { skills: task ? skillsFor(task) : ['yourlab-build'] }) },
        { title: 'Ao ligar-se ao MCP', text: await mcpRoutes.instructionsFor(dataDir) },
        { title: 'Com a tarefa (ler_tarefa → instructions)', text: await claudePrompts.instructionsFor(dataDir, task || {}) },
        { title: 'O projecto (ler_tarefa → context)', text: contextText(project, { task }) },
        { title: 'Regra-mestra (ler_tarefa → masterRule)', text: MASTER_RULE },
      ];
      return res.json({ mode, task: task?.id || '', sections });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** The server's Claude login for Servidor mode: whether it is there, and to give it. Never returned. */
  app.get('/api/projects/claude-runner', authMiddleware, requireRole('super_admin'), async (req, res) => res.json(await runner.status()));
  app.put('/api/projects/claude-runner', authMiddleware, requireRole('super_admin'), async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só na plataforma.' });
    try { return res.json(await runner.configure(req.body?.token)); } catch (error) { return res.status(400).json({ message: error.message }); }
  });

  /**
   * ler_skill (MCP): a yourlab skill's text, pinned version, for a Claude that does not have it loaded.
   * With a task, the read is kept on its last run (step 5 of the runtime plan: what was used).
   */
  app.get('/api/projects/claude-skills/:name', authMiddleware, requireRole('super_admin', 'partner'), (req, res) => {
    const skill = yourlabSkills.readSkill(String(req.params.name || '').replace(/^yourlab:/, ''));
    return skill ? res.json(skill) : res.status(404).json({ message: `Não há essa skill. Há: ${yourlabSkills.NAMES.join(', ')}.` });
  });
  app.get('/api/projects/:projectId/work-items/:workItemId/skills/:name', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    const skill = yourlabSkills.readSkill(String(req.params.name || '').replace(/^yourlab:/, ''));
    if (!skill) return res.status(404).json({ message: `Não há essa skill. Há: ${yourlabSkills.NAMES.join(', ')}.` });
    await noteSkillsUsed(req.loadedProject.id, req.params.workItemId, [skill.name], 'ler_skill').catch(() => {});
    return res.json(skill);
  });

  /** «Casos por avaliar»: what people said of Claude's work on this project, by skill (lib/eval-cases.js). */
  app.get('/api/projects/:projectId/eval-candidates', authMiddleware, requireRole('super_admin'), loadProjectForUser, (req, res) => res.json({ candidates: evalCases.candidatesOf(req.loadedProject) }));

  /**
   * «Fazer caso de avaliação»: one candidate becomes an eval case in yourlabpt/yourlab-skills, as a pull
   * request (its CI runs the evals). The case is the task as Claude got it, the files it started from
   * (the main branch's), and the person's reason as what the judge checks.
   */
  app.post('/api/projects/:projectId/work-items/:workItemId/eval-case', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só uma pessoa, na plataforma.' });
    try {
      const project = req.loadedProject;
      const task = workItems.findWorkItem(project, req.params.workItemId);
      const candidate = evalCases.candidatesOf(project).find((entry) => entry.taskId === task?.id && entry.at === req.body?.at);
      if (!task || !candidate) return res.status(404).json({ message: 'Esse motivo já não está nesta tarefa.' });
      const { mainReader, artefacts = [], codeFiles = [], scope } = await taskContext(project, task);
      if (!mainReader) return noRepository(res);
      const files = new Map();
      for (const file of [...artefacts, ...codeFiles]) if (file?.path && typeof file.content === 'string' && file.content) files.set(file.path, file.content);
      for (const filePath of candidate.paths.slice(0, 30)) if (!files.has(filePath)) { const content = await mainReader.readFile(filePath).catch(() => ''); if (content) files.set(filePath, content); }
      const made = evalCases.caseFiles({
        task: { id: task.id, title: task.title, description: task.descriptionMarkdown, acceptanceCriteria: task.acceptanceCriteriaMarkdown, mayWriteIn: scope?.prefixes || [], artefacts: artefacts.map((file) => file.path) },
        candidate,
        files: [...files.entries()].slice(0, 30).map(([path, content]) => ({ path, content: content.slice(0, 40000) })),
      });
      const client = await remoteClient();
      const [owner, name] = (process.env.YOURLAB_SKILLS_REPO || 'yourlabpt/yourlab-skills').split('/');
      const branch = `casos/${made.name}`;
      await client.createBranch(owner, name, branch, 'main');
      for (const file of made.files) await client.writeFile(owner, name, file.path, file.content, { branch, message: `caso: ${made.name}` });
      const pr = await client.createChangeRequest(owner, name, { title: `Caso de avaliação: ${task.title}`.slice(0, 120), head: branch, base: 'main', body: `De ${project.name}, tarefa ${task.id} (${candidate.kind}):\n\n> ${candidate.reason}\n\nO CI corre as avaliações. Antes de juntar: confirme que a skill ${candidate.skill} falha este caso, e mude-a até passar.` });
      return res.json({ url: pr.url, case: made.dir });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** Every linked project's connection, for the Claude page. */
  app.get('/api/projects/claude-connections', authMiddleware, requireRole('super_admin'), async (req, res) => {
    try { return res.json({ connections: await claudeSessions.statuses(dataDir, { localReady: await localReady() }) }); } catch (error) { return res.status(500).json({ message: error.message }); }
  });

  /** «Testar a ligação»: a session that only calls back. */
  app.post('/api/projects/:projectId/claude-sessions/test', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    if (!mayOpenSession(req)) return res.status(403).json({ message: 'Só um administrador, na plataforma, abre sessões.' });
    try {
      const project = req.loadedProject;
      if ((await sessionStatus(project.id)).mode === 'local') {
        // On the server: a run in a clone of the project's repository (proves the login, Git access and
        // the MCP), that only calls back with the repository it sees.
        const repository = gitRepositories.normalizeProjectRepository(project.repository);
        if (!repository) return res.status(409).json({ message: 'Este projecto não tem repositório ligado: ligue um em Definições do projecto → Repositório.' });
        const opener = async (text, code) => { runner.enqueue({ kind: 'test', code, projectId: project.id, taskId: `test-${project.id}`, userId: req.auth.user.id, repository, branch: repository.defaultBranch || 'main', port: platformPort(), text }); return { url: '' }; };
        return res.json(await claudeSessions.startTest(dataDir, project.id, { localReady: true, opener, origin: `http://host.docker.internal:${platformPort()}` }));
      }
      // A session without the .mcp.json cannot answer: say so here, before spending a session on it.
      if (!(await mcpPrepared(gitRepositories.normalizeProjectRepository(req.loadedProject.repository)))) return res.status(409).json({ message: 'O repositório ainda não tem o .mcp.json da plataforma: carregue em «Preparar o repositório» (passo 1) e teste depois.' });
      return res.json(await claudeSessions.startTest(dataDir, req.loadedProject.id, { fetchImpl: deps.sessionFetch, origin: `${req.protocol === 'http' && !/^(localhost|127\.)/.test(req.hostname) ? 'https' : req.protocol}://${req.get('host')}` }));
    } catch (error) {
      return res.status(409).json({ message: error.message });
    }
  });

  /** A test session without the MCP says what it saw. No key: it has none; the test's code stands for it. */
  app.post('/api/projects/claude-sessions/report', async (req, res) => {
    try {
      const known = await claudeSessions.report(dataDir, { code: String(req.body?.codigo || req.body?.code || '').slice(0, 40), mcpJson: req.body?.mcpJson, ping: String(req.body?.ping || '').slice(0, 300) });
      return known ? res.json({ ok: true, next: 'Recebido. A plataforma já mostra o que falta. Termine aqui.' }) : res.status(404).json({ message: 'Esse teste não está à espera.' });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.post('/api/projects/:projectId/claude-sessions/test/cancel', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só na plataforma.' });
    try {
      return res.json(await claudeSessions.cancelTest(dataDir, req.loadedProject.id, { localReady: await localReady() }));
    } catch (error) {
      return res.status(409).json({ message: error.message });
    }
  });

  /** The test's session, through the MCP (confirmar_ligacao). */
  app.post('/api/projects/:projectId/claude-sessions/confirm', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const code = String(req.body?.code || '').trim();
      if (!code) return res.status(400).json({ message: 'Falta o código do teste.' });
      const local = (await sessionStatus(req.loadedProject.id)).mode === 'local';
      // Both modes run in a clone of the repository now: the remote it names is compared in both.
      const skills = typeof req.body?.skills === 'string' ? req.body.skills.split(/[,\s]+/).filter(Boolean) : Array.isArray(req.body?.skills) ? req.body.skills : null;
      const { connection } = await claudeSessions.confirm(dataDir, req.loadedProject.id, { code, repository: req.body?.repository, expected: gitRepositories.normalizeProjectRepository(req.loadedProject.repository)?.fullName || '', localReady: await localReady(), skills });
      return res.json({ connection });
    } catch (error) {
      return res.status(409).json({ message: error.message });
    }
  });

  app.put('/api/projects/:projectId/claude-sessions', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só na plataforma.' });
    try {
      return res.json(await claudeSessions.configure(dataDir, req.loadedProject.id, { url: req.body?.url, token: req.body?.token }));
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.delete('/api/projects/:projectId/claude-sessions', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só na plataforma.' });
    await claudeSessions.remove(dataDir, req.loadedProject.id);
    return res.json({ ready: false });
  });

  /** Writes the platform's MCP into the repository's .mcp.json: the address, never a key. */
  app.post('/api/projects/:projectId/claude-sessions/mcp', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só na plataforma.' });
    try {
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      const host = String(req.get('host') || '');
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host) || /^[\d.]+$/.test(host)) return res.status(409).json({ message: 'Faça isto no endereço público da plataforma: é por ele que a sessão na nuvem lhe chega.' });
      const before = await (await workspaceSync.pickReader(repository, { remoteClient })).readFile('.mcp.json').catch(() => '');
      const { version } = yourlabSkills.version();
      await workspaceIo.writeFiles(dataDir, repository, [{ path: '.mcp.json', content: claudeSessions.mcpFile(before, `https://${host}`) }, ...yourlabSkills.repositoryFiles()], `MCP da plataforma e skills yourlab ${version} para as sessões do Claude`);
      return res.json({ mcp: true });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** «Enviar ao Claude»: the task waits for an admin to open its session. */
  app.post('/api/projects/:projectId/work-items/:workItemId/claude', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    const project = req.loadedProject;
    const task = workItems.findWorkItem(project, req.params.workItemId);
    if (!task) return res.status(404).json({ message: 'Tarefa não encontrada.' });
    if (!(await passGate(project, task, req, res))) return undefined;
    const pile = await setForClaude(project.id, task.id, req.auth.user.id, true);
    return res.json({ queued: pile });
  });

  /** Out of the pile again, untouched. */
  app.delete('/api/projects/:projectId/work-items/:workItemId/claude', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    if (!workItems.findWorkItem(req.loadedProject, req.params.workItemId)) return res.status(404).json({ message: 'Tarefa não encontrada.' });
    await runner.stop(req.params.workItemId);
    // Out of the queue, what was asked of the last round is withdrawn: the Change is for review as it is.
    const pile = await setForClaude(req.loadedProject.id, req.params.workItemId, req.auth.user.id, false, { patch: (item) => (item.change?.status === 'open' ? { change: { ...item.change, request: '' }, status: 'waiting_review' } : {}) });
    return res.json({ queued: pile });
  });

  /** «Pausar»: the session stops now and the task waits. «Continuar» (claude/run) goes on from there. */
  app.post('/api/projects/:projectId/work-items/:workItemId/claude/pause', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Pausar é de uma pessoa.' });
    const task = workItems.findWorkItem(req.loadedProject, req.params.workItemId);
    if (!task) return res.status(404).json({ message: 'Tarefa não encontrada.' });
    const run = taskState.activeRun(task);
    if (!run) return res.status(409).json({ message: 'O Claude não está a trabalhar nesta tarefa.' });
    if (run.mode !== 'local') return res.status(409).json({ message: 'Esta sessão corre na nuvem: pare-a em claude.ai. Aqui só se pára a que corre no servidor.' });
    await runner.stop(task.id);
    await setForClaude(req.loadedProject.id, task.id, req.auth.user.id, false, { note: 'Em pausa. O que estava feito ficou guardado no servidor.', patch: (item, now) => ({ status: 'ready', runs: item.runs.map((entry) => (entry.at === run.at ? { ...entry, paused: true, endedAt: now } : entry)) }) });
    return res.json({ ok: true });
  });

  /** Claude took the task: it reads as being worked on, not as waiting in the queue. */
  /**
   * «registar_progresso»: what Claude is doing now, on the run it is in, so the task shows it in both
   * modes. Kept on the run (the last 30), not as task updates: a step is not news.
   */
  app.post('/api/projects/:projectId/work-items/:workItemId/progress', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    const step = String(req.body?.step || '').trim().slice(0, 80);
    const note = String(req.body?.note || '').trim().slice(0, 300);
    if (!step) return res.status(400).json({ message: 'Diga o passo (ex.: a ler a tarefa, a correr os testes).' });
    const task = workItems.findWorkItem(req.loadedProject, req.params.workItemId);
    if (!task) return res.status(404).json({ message: 'Tarefa não encontrada.' });
    if (!task.forClaude || !(task.runs || []).length) return res.status(409).json({ message: 'Esta tarefa não tem uma sessão do Claude aberta.' });
    const steps = await addProgress(req.loadedProject.id, task.id, [{ step, note }]);
    return res.json({ ok: true, steps });
  });

  app.post('/api/projects/:projectId/work-items/:workItemId/claude/start', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    const task = workItems.findWorkItem(req.loadedProject, req.params.workItemId);
    if (!task) return res.status(404).json({ message: 'Tarefa não encontrada.' });
    if (!task.forClaude || !['planned', 'ready', 'in_progress', 'failed'].includes(task.status)) return res.status(409).json({ message: 'Esta tarefa não está na fila do Claude.' });
    const run = taskState.activeRun(task);
    if (run && !run.startedAt) await claudeSessions.confirm(dataDir, req.loadedProject.id).catch(() => null);
    if (run && !run.startedAt) await setForClaude(req.loadedProject.id, task.id, req.auth.user.id, true, { note: 'O Claude leu a tarefa.', patch: (item, now) => ({ runs: item.runs.map((entry) => (entry.at === run.at ? { ...entry, startedAt: now } : entry)) }) });
    return res.json({ task: await noteOnTask(req.loadedProject.id, task.id, req.auth.user.id, 'O Claude começou.', 'in_progress') });
  });

  /** Claude cannot decide something: the task waits for a person, with the question. */
  const ASK_REASONS = {
    contraria_decisao: 'fazer a tarefa contraria uma decisão aceite ou um artefacto aprovado',
    irreversivel: 'apaga dados, gasta dinheiro, chega a pessoas de fora, ou não se consegue desfazer',
    sem_acesso: 'falta uma chave, uma conta ou um acesso que só uma pessoa dá, e nada mais se pode fazer sem ele',
  };
  const KEEP_GOING = 'Não pare por isto. 1) Procure a resposta no repositório: CLAUDE.md e README, yourlab/ (project.md, canvas.md, questions.md, decisions/, diagrams/), openspec/specs/ e o código. 2) Se não está lá, escolha o mais simples que se possa desfazer, escreva a escolha em `decisoes` com o porquê, e continue: uma pessoa aceita-a ou rejeita-a na revisão. 3) Um facto que só o cliente sabe vai em abrir_questao, fica «por definir» no trabalho, e o resto da tarefa faz-se. Só se pergunta, com `motivo`, quando a tarefa contraria uma decisão aceite (contraria_decisao), o passo não se desfaz (irreversivel), ou falta um acesso e nada mais se pode fazer (sem_acesso).';
  app.post('/api/projects/:projectId/work-items/:workItemId/question', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    const asked = String(req.body?.question || '').replace(/\s*\n\s*/g, ' ').trim().slice(0, 4000);
    // The options apart from the text, whether Claude sent them so or wrote «A) … B) …».
    const read = PerguntaIA.separar(asked, { opcoes: req.body?.options, recomendada: req.body?.recommended });
    const question = [read.contexto, read.pergunta === 'A IA precisa de uma resposta' ? '' : read.pergunta, read.nota].filter(Boolean).join(' ').slice(0, 1500);
    if (!asked) return res.status(400).json({ message: 'Escreva a pergunta.' });
    const task = workItems.findWorkItem(req.loadedProject, req.params.workItemId);
    if (!task) return res.status(404).json({ message: 'Tarefa não encontrada.' });
    if (['completed', 'cancelled'].includes(task.status)) return res.status(409).json({ message: 'A tarefa já está fechada.' });
    if ((task.questions || []).some((entry) => !entry.answer)) return res.status(409).json({ message: 'Já há uma pergunta à espera de resposta nesta tarefa.' });
    // Claude stops a task only for what it cannot settle nor undo. Anything else it settles, says so, and goes on.
    const reason = ASK_REASONS[req.body?.reason] ? req.body.reason : '';
    // Branches and copies are the platform's and Claude's: a person who wants an application cannot answer that.
    if (req.auth.viaAccessKey && /\b(git|merge|rebase|fetch|push|pull|commit|branch|ramos?|conflitos? com|origin\/)/i.test(asked)) return res.status(409).json({ message: `Uma pessoa não sabe responder a isto: é sobre o git. A plataforma já trouxe o que há de novo: origin/… desta cópia está em dia depois de cada concluir_tarefa. Se há conflitos, faça git merge origin/<principal> e acerte-os. Não precisa de rede nem de fazer push: conclua, e a plataforma envia o ramo. ${KEEP_GOING}`, reasons: ASK_REASONS });
    if (req.auth.viaAccessKey && !reason) return res.status(409).json({ message: KEEP_GOING, reasons: ASK_REASONS });
    if (req.auth.viaAccessKey && (task.questions || []).some((entry) => entry.answer === PerguntaIA.SEGUE)) return res.status(409).json({ message: `A pessoa já disse para decidir e seguir. ${KEEP_GOING}` });
    await setForClaude(req.loadedProject.id, task.id, req.auth.user.id, false, { note: `Pergunta do Claude: ${question}`, patch: (item, now) => ({ questions: [...(item.questions || []), { question, options: read.opcoes, recommended: read.recomendada + 1, reason, askedAt: now }] }) });
    const saved = await noteOnTask(req.loadedProject.id, task.id, req.auth.user.id, 'À espera de resposta.', 'waiting_input');
    return res.json({ task: saved });
  });

  /**
   * A person answers: the task goes back to Claude with the answer, and the question stays
   * written in questions.md (the master rule holds for what people settle too).
   */
  app.post('/api/projects/:projectId/work-items/:workItemId/answer', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Responder é de uma pessoa.' });
    const answer = String(req.body?.answer || '').replace(/\s*\n\s*/g, ' ').trim().slice(0, 1500);
    if (!answer) return res.status(400).json({ message: 'Escreva a resposta.' });
    const project = req.loadedProject;
    const task = workItems.findWorkItem(project, req.params.workItemId);
    const asked = (task?.questions || []).find((entry) => !entry.answer);
    if (!asked) return res.status(409).json({ message: 'Não há pergunta por responder nesta tarefa.' });
    const pile = await setForClaude(project.id, task.id, req.auth.user.id, true, {
      note: `Resposta: ${answer}`,
      patch: (item, now) => ({ questions: item.questions.map((entry) => (entry.answer ? entry : { ...entry, answer, answeredAt: now, answeredBy: req.auth.user.id })) }),
    });
    let recorded = false;
    try {
      const repository = gitRepositories.normalizeProjectRepository(project.repository);
      const file = 'yourlab/questions.md';
      const before = await (await workspaceSync.pickReader(repository, { remoteClient })).readFile(file);
      const block = workspaceFormat.serializeQuestions([{ question: asked.question, answer, audience: 'team', notes: `Perguntado pelo Claude na tarefa «${task.title}».` }]);
      await workspaceIo.writeFiles(dataDir, repository, [{ path: file, content: `${before.trimEnd()}${before.trim() ? '\n\n' : ''}${block}` }], 'yourlab: pergunta respondida');
      await readAndStore(project.id, repository, req.auth.user.id, () => ({ action: 'question_answered', details: { workItemId: task.id } }));
      recorded = true;
    } catch { /* the answer is on the task; the file is brought up to date by the session that uses it */ }
    const run = await resumeWith(req, project, task.id, 'answer');
    return res.json({ queued: pile, recorded, run, task: workItems.findWorkItem(await loadProject(project.id), task.id) });
  });

  /** Claude Code's pile, whole: what a person queued, with the details they wrote. */
  app.get('/api/projects/:projectId/claude-queue', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, (req, res) => {
    const tasks = workItems.claudeQueue(workItems.getWorkItems(req.loadedProject)).map((item) => ({
      id: item.id, title: item.title, status: item.status, priority: item.priority || '',
      description: item.descriptionMarkdown || '', acceptance: item.acceptanceCriteriaMarkdown || '',
      artefacts: (item.sourceRefs || []).filter((ref) => ref.type === 'artifact').map((ref) => ref.id),
      ...(openChange(item)?.request ? { asked: openChange(item).request, branch: item.change.branch } : {}),
    }));
    return res.json({ tasks });
  });

  /**
   * Closes a task done outside the platform (Claude in the repository) with what was done.
   * With `branch`, the work is on a branch someone pushed: it becomes the task's Change and
   * waits for review like any other — nothing reaches the main branch without a person.
   */
  app.post('/api/projects/:projectId/work-items/:workItemId/done', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    const summary = String(req.body?.summary || '').trim().slice(0, 2000);
    if (!summary) return res.status(400).json({ message: 'Diga numa frase o que foi feito.' });
    const task = workItems.findWorkItem(req.loadedProject, req.params.workItemId);
    if (!task) return res.status(404).json({ message: 'Tarefa não encontrada.' });
    const branch = String(req.body?.branch || '').trim();
    // What the diff cannot show, kept on the task: the tests, and why no artefact changed.
    const lines = (value) => String(value || '').split('\n').map((line) => line.replace(/^[-*\s]+/, '').trim()).filter(Boolean).slice(0, 12).map((line) => line.slice(0, 300));
    const record = { tests: lines(req.body?.tests), noArtefacts: String(req.body?.noArtefacts || '').trim().slice(0, 500) };
    // The skills Claude says it used: kept on the run, next to the ones the platform saw it load.
    await noteSkillsUsed(req.loadedProject.id, task.id, Array.isArray(req.body?.skills) ? req.body.skills : [], 'concluir_tarefa').catch(() => {});
    if (branch) {
      try {
        // Never a name git could read as an option («-…»), a range («..») or a lock file.
        if (!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,119}$/.test(branch) || branch.includes('..') || branch.endsWith('.lock') || branch.endsWith('/')) return res.status(400).json({ message: 'Nome de ramo inválido.' });
        const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
        if (!repository) return noRepository(res);
        if (branch === repository.defaultBranch) return res.status(400).json({ message: 'Esse é o ramo principal: o trabalho tem de estar num ramo à parte, para ser revisto.' });
        const previous = openChange(task)?.branch === branch ? openChange(task) : null;
        // Servidor mode: Claude committed in the server's clone; the platform pushes it, never Claude.
        if (await runner.hasClone(task.id)) await runner.push(task.id, branch);
        const adopted = await changes.adopt({ repository, task, branch, remoteClient });
        const now = new Date().toISOString();
        await saveChange(req.loadedProject.id, task.id, { ...adopted, pr: adopted.pr || previous?.pr || null, origin: 'branch', round: previous ? previous.round + 1 : 1, status: 'open', reason: '', request: '', openedAt: previous?.openedAt || now, roundAt: now, record, rounds: changes.withRound(previous, { round: previous ? previous.round + 1 : 1, sha: adopted.headSha, at: now }) });
        // The decisions taken along the way wait for a person, as on any other Change; the
        // ones that change the architecture become ADR proposals.
        // Said again in another round, or accepted before: nobody is asked twice.
        const ditas = workItems.getWorkItems(req.loadedProject).flatMap((item) => (item.updates || []).filter((update) => update.decision && update.decision.status !== 'rejected' && (item.id === task.id || update.decision.status === 'accepted')).map((update) => update.decision.proposal));
        const ai = await adrProposals(await workspaceSync.pickReader(repository, { remoteClient }), escolhas.novas(promptPacks.decisionsOf({ decisions: req.body?.decisions }), ditas), { taskId: task.id, taskTitle: task.title, written: adopted.paths.slice(0, 6) });
        if (ai.files.length) {
          await workspaceIo.writeFiles(dataDir, repository, ai.files, `decisões propostas: ${task.title}`.slice(0, 120));
          await readAndStore(req.loadedProject.id, repository, req.auth.user.id, () => ({ action: 'adr_proposed', details: { paths: ai.files.map((file) => file.path), from: task.id } }));
        }
        await recordAiDecisions(req.loadedProject.id, task.id, req.auth.user.id, ai.decisions, adopted.paths);
        const missing = await traceMissing(req.loadedProject.id, task.id, repository);
        await warnSkills(req.loadedProject.id, task.id);
        const saved = await noteOnTask(req.loadedProject.id, task.id, req.auth.user.id, `${req.auth.viaAccessKey ? 'O Claude' : 'Alguém'} trabalhou no ramo ${branch}: ${summary} Reveja a alteração e junte-a, ou rejeite-a.`, 'waiting_review');
        empurrar(req.loadedProject.id);
        return res.json({ task: saved, change: saved?.change || null, adrs: ai.files.map((file) => file.path), missing });
      } catch (error) {
        return res.status(400).json({ message: error.message });
      }
    }
    // Files written through escrever_ficheiros: the Change is already open; this only adds the record.
    if (openChange(task)) {
      await saveChange(req.loadedProject.id, task.id, { record });
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      const missing = repository ? await traceMissing(req.loadedProject.id, task.id, repository) : [];
      await warnSkills(req.loadedProject.id, task.id);
      const saved = await noteOnTask(req.loadedProject.id, task.id, req.auth.user.id, `${req.auth.viaAccessKey ? 'O Claude' : 'Alguém'} concluiu: ${summary}`, 'waiting_review');
      empurrar(req.loadedProject.id);
      return res.json({ task: saved, change: saved?.change || null, missing });
    }
    const via = req.auth.viaAccessKey ? 'pelo Claude' : '';
    const saved = await noteOnTask(req.loadedProject.id, task.id, req.auth.user.id, `Resolvida${via ? ` ${via}` : ''} — ${summary}`, 'completed');
    empurrar(req.loadedProject.id);
    return res.json({ task: saved });
  });

  /**
   * «Resolver com IA»: one DeepInfra call proposes the artefacts that do the task — text,
   * diagrams, documentation — reading the linked code but never writing it. Code is Claude
   * Code's, through the MCP (resolve/apply with an access key). Writes nothing.
   */
  app.post('/api/projects/:projectId/work-items/:workItemId/resolve', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    if (typeof runPack !== 'function') return res.status(503).json({ message: 'A IA não está ligada nesta instalação.' });
    try {
      const project = req.loadedProject;
      const task = workItems.findWorkItem(project, req.params.workItemId);
      if (!task) return res.status(404).json({ message: 'Tarefa não encontrada.' });
      const { repository, reader, artefacts, codeFiles } = await taskContext(project, task);
      if (!repository) return noRepository(res);
      // No code scope: the small model reads the code and writes only artefacts.
      const scope = { prefixes: [] };
      // «Pedir alteração»: the same call, on the Change's branch, with what the person asked for.
      const revision = String(req.body?.feedback || '').trim().slice(0, 1500);
      const outcome = await runPack('resolve_task', { projectId: project.id, snapshot: project.workspace?.snapshot || null, task, artefacts, codeFiles, scope, input: revision ? { revision } : {} });
      if (outcome.error) {
        // The task says it: «Falhou», and why — not only a toast that is gone in seconds.
        await recordAiRun(project.id, req.auth.user.id, { title: 'Resolver tarefa', taskId: task.id, error: outcome.error }).catch(() => null);
        return res.status(outcome.status || 400).json({ message: outcome.error });
      }
      for (const file of outcome.result.files) {
        const before = await reader.readFile(file.path).catch(() => '');
        file.exists = Boolean(before);
        file.diff = promptDiff(before, file.content);
      }
      await recordAiRun(project.id, req.auth.user.id, { title: 'Resolver tarefa', target: outcome.result.files.map((file) => file.path).join(', '), outcome, taskId: task.id });
      const checks = await changeChecks(project, reader, outcome.result.files, outcome.result.decisions || []);
      await countRefusals(project.id, checks);
      return res.json({ checks, files: outcome.result.files, summary: outcome.result.summary, decisions: outcome.result.decisions || [], refused: outcome.result.refused || '', dropped: outcome.dropped, costUsd: outcome.costUsd, model: outcome.model });
    } catch (error) {
      await recordAiRun(req.params.projectId, req.auth.user.id, { title: 'Resolver tarefa', taskId: req.params.workItemId, error: error.message }).catch(() => null);
      return res.status(502).json({ message: error.message });
    }
  });

  /** Writes what a person accepted from «Resolver com IA» and closes the task. */
  app.post('/api/projects/:projectId/work-items/:workItemId/resolve/apply', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const project = req.loadedProject;
      const task = workItems.findWorkItem(project, req.params.workItemId);
      if (!task) return res.status(404).json({ message: 'Tarefa não encontrada.' });
      const { repository, reader, mainReader, scope } = await taskContext(project, task);
      if (!repository) return noRepository(res);
      if (task.status === 'completed' || task.status === 'cancelled') return res.status(409).json({ message: 'A tarefa já está fechada.' });
      const incoming = (Array.isArray(req.body?.files) ? req.body.files : []).map((entry) => ({ path: entry?.path, content: entry?.content }));
      // An AI proposes ADRs; it never accepts one (fosa ch19 p.307–308).
      for (const file of incoming) {
        const problem = workspaceFormat.decisionWriteProblem(String(file.path || ''), await reader.readFile(String(file.path || '')).catch(() => ''), String(file.content ?? ''));
        if (problem) return res.status(422).json({ message: problem });
      }
      // Code only from Claude Code (an access key, the MCP); the platform's own AI writes artefacts.
      const codeAllowed = req.auth.viaAccessKey === true;
      const { result } = promptPacks.PACKS.resolve_task.validate({ files: incoming }, { scope: codeAllowed ? scope : { prefixes: [] } });
      if (!incoming.length || result.files.length !== incoming.length) {
        return res.status(codeAllowed ? 400 : 403).json({ message: codeAllowed
          ? 'Só artefactos do projecto e código dentro das pastas ligadas à tarefa.'
          : 'Aqui só se escrevem artefactos (texto, diagramas, documentação). O código muda pelo Claude Code, com o MCP da plataforma.' });
      }
      // The same gate as a save: a diagram is written only if it can be drawn.
      const refused = archify.checkFiles(result.files);
      if (refused.length) {
        return res.status(422).json({ message: `Não se consegue desenhar:\n${refused.map((entry) => `${entry.path}\n${entry.problems}`).join('\n')}` });
      }
      // No code before the decisions due before code — or a person's recorded override.
      if (result.files.some((file) => !workspaceFormat.isWritablePath(file.path))) {
        const gate = buildGate(project, task);
        if (!gate.open) return res.status(409).json({ message: gateMessage(gate.missing), missing: gate.missing });
      }
      // The fitness functions refuse what breaks an accepted rule — the MCP's writes included.
      const checks = await changeChecks(project, reader, result.files, req.body?.decisions);
      if (checks.errors) { await countRefusals(project.id, checks); return res.status(422).json({ message: fitness.refusal(checks), checks }); }
      // Decisions that change the architecture are ADR proposals, on the main branch: a proposal
      // changes nothing, and it can be ruled on before the work is merged.
      const ai = await adrProposals(mainReader, req.body?.decisions, { taskId: task.id, taskTitle: task.title, written: result.files.map((file) => file.path) });
      const adrs = ai.files.map((file) => file.path);
      if (adrs.length) {
        await workspaceIo.writeFiles(dataDir, repository, ai.files, `decisões propostas: ${task.title}`.slice(0, 120));
        await readAndStore(project.id, repository, req.auth.user.id, () => ({ action: 'adr_proposed', details: { paths: adrs, from: task.id } }));
      }
      // The work goes to the task's Change — its own branch — never to the main branch.
      const previous = openChange(task);
      const round = previous ? previous.round + 1 : 1;
      const opened = await changes.write({ dataDir, repository, task, files: result.files, message: `${task.title} (ronda ${round})`.slice(0, 120), remoteClient, previous });
      const now = new Date().toISOString();
      await saveChange(project.id, task.id, {
        ...opened,
        origin: req.auth.viaAccessKey ? 'mcp' : 'deepinfra',
        round,
        status: 'open',
        reason: '',
        request: '',
        openedAt: previous?.openedAt || now,
        roundAt: now,
        rounds: changes.withRound(previous, { round, sha: opened.headSha, at: now }),
      });
      // The AI's own decisions wait for a person; the Change waits for review either way.
      const { decisions } = ai;
      let saved = await noteOnTask(project.id, task.id, req.auth.user.id, [
        `${req.auth.viaAccessKey ? 'O Claude' : 'A IA'} escreveu no ramo ${opened.branch} (ronda ${round}): ${result.files.map((file) => file.path).join(', ')}. Reveja a alteração e junte-a, peça outra ronda ou rejeite-a.`,
        decisions.length ? `\n${decisions.length === 1 ? 'Uma decisão da IA espera' : `${decisions.length} decisões da IA esperam`} a sua revisão.` : '',
        adrs.length ? `\n${adrs.length === 1 ? 'Uma muda a arquitectura: ficou como ADR proposto' : `${adrs.length} mudam a arquitectura: ficaram como ADRs propostos`} (${adrs.map((file) => file.split('/').pop()).join(', ')}).` : '',
      ].join(''), 'waiting_review');
      if (decisions.length) await recordAiDecisions(project.id, task.id, req.auth.user.id, decisions, result.files.map((file) => file.path));
      saved = workItems.findWorkItem(await loadProject(project.id), task.id) || saved;
      const missing = await traceMissing(project.id, task.id, repository);
      return res.json({ written: result.files.map((file) => file.path), adrs, checks, missing, change: saved?.change || null, task: saved, decisions: decisions.length });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /* ------------------------------------------------------------ closing a phase (plan I7) */

  // ponytail: a task belongs to a phase by its links (the phase file, the phase's requirement
  // files) or a legacy planPhaseId «F<n>»; give tasks an explicit phase if that misses some.
  function phaseTasks(project, phase) {
    const files = new Set([phase.file, ...phase.features.flatMap((feature) => feature.requirements).map((capability) => `openspec/specs/${capability}/spec.md`)]);
    return workItems.getWorkItems(project).filter((task) => (task.sourceRefs || []).some((ref) => ref.type === 'artifact' && files.has(String(ref.id)))
      || [`F${phase.number}`, phase.file].includes(String(task.planPhaseId || '')));
  }

  /**
   * What stands between a phase and its close: open tasks and Changes, decisions waiting,
   * the accepted ADRs' rules broken in the repository, files not approved; and what a person
   * must tick — the phase's close criteria and the manual compliance lines of accepted ADRs.
   */
  async function phaseCloseCheck(project, phasePath) {
    const snapshot = project.workspace?.snapshot || null;
    const phase = (snapshot?.phases || []).find((entry) => entry.file === phasePath);
    if (!phase) throw new Error('Fase não encontrada no repositório.');
    const blockers = [];
    if (phase.status === 'done') blockers.push({ what: phase.title, why: 'Já está fechada.', open: phase.file });
    const line = ArtefactLine.buildLine(snapshot).steps.flatMap((step) => step.files);
    const capabilities = [...new Set(phase.features.flatMap((feature) => feature.requirements))];
    for (const file of [phase.file, ...capabilities.map((capability) => `openspec/specs/${capability}/spec.md`)]) {
      const entry = line.find((state) => state.file === file);
      if (entry?.state !== 'approved') blockers.push({ what: file, why: entry?.why || 'Ainda não aprovado.', open: file });
    }
    const tasks = phaseTasks(project, phase);
    for (const task of tasks) {
      if (!['completed', 'cancelled'].includes(task.status)) {
        blockers.push({ what: task.title, why: task.change?.status === 'open' ? 'Tem uma alteração por juntar ou rejeitar.' : 'Tarefa por concluir.', open: `task:${task.id}` });
      }
      const waiting = (task.updates || []).filter((update) => update.decision?.status === 'proposed' && !update.decision.adr).length;
      if (waiting) blockers.push({ what: task.title, why: `${waiting === 1 ? 'Uma decisão espera' : `${waiting} decisões esperam`} na tarefa.`, open: `task:${task.id}` });
    }
    for (const adr of (snapshot?.decisions || []).filter((entry) => entry.status === 'proposed')) {
      blockers.push({ what: `ADR ${String(adr.number).padStart(4, '0')} ${adr.title}`, why: 'Proposto: aceite-o ou rejeite-o.', open: adr.file });
    }
    const repository = gitRepositories.normalizeProjectRepository(project.repository);
    const rules = await fitness.checkRepository({ snapshot, reader: await workspaceSync.pickReader(repository, { remoteClient }) });
    for (const result of rules.results.filter((entry) => entry.level === 'error')) {
      blockers.push({ what: `${result.file}${result.line ? `:${result.line}` : ''}`, why: result.message, open: result.file });
    }
    const manual = [];
    for (const adr of (snapshot?.decisions || []).filter((entry) => entry.status === 'accepted')) {
      adr.checks.forEach((check, index) => {
        // Rules the platform runs itself, and the placeholder nobody filled in, are not ticked.
        if (/^(boundary|exists)\s/i.test(check) || check.includes(workspaceFormat.MANUAL_PLACEHOLDER)) return;
        manual.push({ id: `adr${adr.number}-${index}`, text: check.replace(/^manual\s*[—-]\s*/i, ''), source: `ADR ${String(adr.number).padStart(4, '0')} ${adr.title}` });
      });
    }
    // The phase's own numbers, to start its «Medição» from (plan I8).
    const numbers = measures.measure({ tasks, snapshot });
    return {
      phase: { file: phase.file, number: phase.number, title: phase.title, status: phase.status },
      measured: measures.sentence(numbers),
      tasks: tasks.length,
      blockers,
      // A snapshot read before close criteria existed has none: it is read again on the next sync.
      criteria: (phase.closeCriteria || []).map((text, index) => ({ id: `c${index}`, text })),
      manual,
    };
  }

  /** The project's numbers (lib/measures.js): Resumo shows them as one line. */
  app.get('/api/projects/:projectId/measures', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    const project = req.loadedProject;
    const numbers = measures.measure({ tasks: workItems.getWorkItems(project), snapshot: project.workspace?.snapshot || null, refusals: project.checkRefusals || {} });
    // This month's AI spend against the project's budget (plan I9).
    numbers.month = { spentUsd: Math.round((await promptRegistry.spentThisMonth(dataDir, project.id)) * 100) / 100, capUsd: Number(project.aiMonthlyCapUsd) || 0 };
    return res.json({ numbers, sentence: measures.sentence(numbers) });
  });

  app.get('/api/projects/:projectId/workspace/phases/close', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      return res.json(await phaseCloseCheck(req.loadedProject, String(req.query?.path || '')));
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /**
   * «Fechar fase»: when nothing blocks and a person ticked every criterion and manual check,
   * the phase becomes «concluída» with its lesson and measurement, and versions.md records
   * the phase file's new version and the project version `fase-NN` — one commit.
   */
  app.post('/api/projects/:projectId/workspace/phases/close', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Fechar uma fase é de uma pessoa.' });
      const project = req.loadedProject;
      const filePath = String(req.body?.path || '');
      const check = await phaseCloseCheck(project, filePath);
      if (check.blockers.length) return res.status(409).json({ message: `A fase ainda não fecha: ${check.blockers.map((entry) => `${entry.what} — ${entry.why}`).join('; ')}`, check });
      const confirmed = new Set((Array.isArray(req.body?.confirmed) ? req.body.confirmed : []).map(String));
      const unticked = [...check.criteria, ...check.manual].filter((entry) => !confirmed.has(entry.id));
      if (unticked.length) return res.status(422).json({ message: `Confirme cada critério e verificação manual: ${unticked.map((entry) => entry.text).join('; ')}`, check });
      const lesson = String(req.body?.lesson || '').trim().slice(0, 2000);
      const measurement = String(req.body?.measurement || '').trim().slice(0, 2000);
      if (!lesson || !measurement) return res.status(400).json({ message: 'Escreva a lição e a medição: é o que esta fase deixa para as próximas.' });

      const repository = gitRepositories.normalizeProjectRepository(project.repository);
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      const content = workspaceFormat.closePhase(await reader.readFile(filePath), { lesson, measurement });
      const existing = await reader.readFile(workspaceFormat.VERSIONS_PATH).catch(() => '');
      const approvals = workspaceFormat.readVersions(workspaceFormat.VERSIONS_PATH, existing, () => {});
      const snapshot = project.workspace?.snapshot || null;
      const who = req.auth.user.name || req.auth.user.email || '';
      const at = `${new Date().toISOString().slice(0, 16)}Z`;
      const number = String(check.phase.number).padStart(2, '0');
      const phaseVersion = Math.max(0, ...approvals.filter((entry) => entry.file === filePath).map((entry) => entry.version)) + 1;
      let versions = workspaceFormat.appendVersion(existing, {
        file: filePath,
        version: phaseVersion,
        sha: workspaceFormat.fileSha(content),
        commit: '',
        at,
        by: who,
        note: 'Fase fechada.',
      });
      // The project as it stood when this increment closed: every approved artefact and its version.
      versions = workspaceFormat.appendVersion(versions, {
        file: `fase-${number}`,
        version: 1,
        sha: snapshot?.contentHash || workspaceFormat.fileSha(versions),
        commit: '',
        at,
        by: who,
        note: `Fase ${check.phase.number} fechada: ${ArtefactLine.approvedArtefacts(snapshot).map((entry) => (entry.startsWith(`${filePath} `) ? `${filePath} v${phaseVersion}` : entry)).join('; ')}`,
      });
      const written = await workspaceIo.writeFiles(dataDir, repository, [{ path: filePath, content }, { path: workspaceFormat.VERSIONS_PATH, content: versions }], `fase ${number} fechada`);
      const workspace = await readAndStore(project.id, repository, req.auth.user.id, () => ({ action: 'phase_closed', details: { path: filePath, lesson, measurement } }));
      return res.json({ closed: filePath, workspace: forViewer(workspace, req.auth.user), git: written.git || null });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /* ------------------------------------------------------------ a Change: review, merge, reject */

  /**
   * Everything a person needs to rule on a Change, and whether it may be merged: the files
   * (before and after), the checks run again now (an ADR may have been accepted since), the
   * client's CI, and the task's decisions still waiting or rejected in this round.
   */
  async function changeReview(project, task) {
    const repository = gitRepositories.normalizeProjectRepository(project.repository);
    const change = task.change;
    const snapshot = project.workspace?.snapshot || null;
    const changed = await changes.files({ dataDir, repository, change, remoteClient });
    const kept = changed.filter((file) => file.after !== '' || file.before === '');
    const reader = change.status === 'open' ? await branchReader(repository, change) : await workspaceSync.pickReader(repository, { remoteClient });
    const mainReader = await workspaceSync.pickReader(repository, { remoteClient });
    const taskDecisions = (task.updates || []).filter((update) => update.decision).map((update) => ({ ...update.decision, at: update.createdAt, id: update.id }));
    const checks = await fitness.checkChange({
      files: kept.map((file) => ({ path: file.path, content: file.after })),
      before: new Map(kept.map((file) => [file.path, file.before])),
      snapshot,
      // A dependency already decided on this task counts as declared.
      decisions: taskDecisions.filter((entry) => entry.status !== 'rejected').map((entry) => ({ kind: entry.kind || 'design' })),
      packages: await fitness.packagesWith(mainReader),
      exists: fitness.existsWith(reader),
    });
    const trace = change.status === 'open' ? traceOf(project, task, changed) : { results: [], ran: [] };
    Object.assign(checks, fitness.summarise([...checks.results, ...trace.results], [...checks.ran, ...trace.ran]));
    const ci = change.status === 'open' ? await changes.ci({ repository, change, remoteClient }) : { state: 'none', url: '' };
    // What only an engineer can judge goes in with the change, accepted by whoever merges it; the rest is asked.
    const porDizer = taskDecisions.filter((entry) => entry.status === 'proposed').map((entry) => ({ ...entry, precisa: escolhas.precisaDe(entry) }));
    const pending = porDizer.filter((entry) => entry.precisa);
    const rejected = taskDecisions.filter((entry) => entry.status === 'rejected' && entry.adr && (!change.roundAt || entry.at >= change.roundAt));
    const where = change.status === 'open' ? await changes.situation({ repository, change, remoteClient }).catch(() => ({})) : {};
    // Text alone cannot break the code: it does not wait for the code's tests. A CI that failed still says so.
    const blocks = blocksOf({
      change, changed: changed.length, errors: checks.results.filter((entry) => entry.level === 'error'), ci,
      waitsForCi: changed.some((file) => !workspaceFormat.isWritablePath(file.path)),
      pending: pending.length, rejected: rejected.map((entry) => entry.proposal), situation: where, repositoryUrl: repository?.url || '',
    });
    const reasons = blocks.filter((entry) => entry.stops).map((entry) => entry.reason);
    return {
      change,
      versao: changes.versionOf(changed),
      files: changed.map((file) => ({ path: file.path, artefact: workspaceFormat.isWritablePath(file.path), status: !file.before ? 'novo' : !file.after ? 'apagado' : 'alterado', diff: promptDiff(file.before, file.after), ...(file.path === CANVAS_FILE ? { before: file.before, after: file.after } : {}) })),
      checks,
      ci,
      // What Claude says of the tests (concluir_tarefa; an older branch's session file): its word, shown as such.
      tests: change.record?.tests?.length ? change.record.tests : workspaceFormat.readWorkspace(changed.filter((file) => file.after && workspaceFormat.kindOf(file.path) === 'session').map((file) => ({ path: file.path, content: file.after }))).sessions.find((entry) => entry.task === task.id)?.tests || [],
      decisions: { pending: pending.length, porque: Object.fromEntries(pending.map((entry) => [entry.id, escolhas.GRUPOS[entry.precisa]])), tecnicas: porDizer.filter((entry) => !entry.precisa).map((entry) => entry.id), rejected: rejected.map((entry) => entry.proposal) },
      gate: { canMerge: !reasons.length, reasons },
      // Each thing in the way, with who can move it; and what the AI would be asked, to read before sending.
      blocks,
      ask: change.status === 'open' ? askFor(blocks, change) : '',
    };
  }

  app.get('/api/projects/:projectId/work-items/:workItemId/change', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const task = workItems.findWorkItem(req.loadedProject, req.params.workItemId);
      if (!task?.change) return res.status(404).json({ message: 'Esta tarefa não tem alteração.' });
      return res.json(await changeReview(req.loadedProject, task));
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** Two rounds of the same Change, side by side: what the last answer to «Pedir alteração» really changed. */
  app.get('/api/projects/:projectId/work-items/:workItemId/change/rounds', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const task = workItems.findWorkItem(req.loadedProject, req.params.workItemId);
      const rounds = task?.change?.rounds || [];
      const at = (n) => rounds.find((entry) => entry.round === Number(n));
      const [from, to] = [at(req.query.de), at(req.query.ate)];
      if (!from || !to) return res.status(404).json({ message: 'Não sei onde ficou essa ronda: só se guardam as rondas entregues depois desta versão da plataforma.' });
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      const files = await changes.between({ repository, change: task.change, from: from.sha, to: to.sha, remoteClient });
      return res.json({ from, to, files: files.map((file) => ({ path: file.path, status: !file.before ? 'novo' : !file.after ? 'apagado' : 'alterado', diff: promptDiff(file.before, file.after) })) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** «Aprovar e juntar»: a signed-in person merges a Change that passes the gate. */
  app.post('/api/projects/:projectId/work-items/:workItemId/change/merge', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Juntar é de uma pessoa: a IA não aprova o seu próprio trabalho.' });
      const project = req.loadedProject;
      const task = workItems.findWorkItem(project, req.params.workItemId);
      if (!task?.change) return res.status(404).json({ message: 'Esta tarefa não tem alteração.' });
      const review = await changeReview(project, task);
      // A person approves what they saw: if the branch moved meanwhile, they look again.
      if (req.body?.versao && req.body.versao !== review.versao) return res.status(409).json({ message: 'A IA mudou isto enquanto estava a ver. Veja a versão nova antes de juntar.', outraVersao: true, review });
      if (!review.gate.canMerge) return res.status(409).json({ message: `Ainda não se junta: ${review.gate.reasons.join(' ')}`, review });
      const repository = gitRepositories.normalizeProjectRepository(project.repository);
      const who = req.auth.user.name || req.auth.user.email || '';
      let merged;
      try {
        merged = await changes.merge({ dataDir, repository, change: task.change, message: `Juntar: ${task.title} (aprovado por ${who})`.slice(0, 160), remoteClient });
      } catch (error) {
        // Kept on the Change: the page says why, and what to do, for as long as the branch is this one.
        await saveChange(project.id, task.id, { tentativa: { kind: error.kind || 'outro', message: error.message, files: error.files || [], sha: task.change.headSha, at: new Date().toISOString() } });
        const now = workItems.findWorkItem(await loadProject(project.id), task.id);
        return res.status(409).json({ message: `Não se juntou: ${error.message}`, review: await changeReview(project, now).catch(() => null) });
      }
      // Merging is the yes to the engineer's choices that came with it: they were listed on the page.
      if (review.decisions.tecnicas.length) await decidirEscolhas(project.id, task.id, review.decisions.tecnicas, true, req.auth.user).catch(() => {});
      const now = new Date().toISOString();
      await saveChange(project.id, task.id, { status: 'merged', tentativa: null, closedAt: now, closedBy: req.auth.user.id, mergedSha: merged.sha });
      const saved = await noteOnTask(project.id, task.id, req.auth.user.id, `Juntada a ${task.change.base} por ${who} (${task.change.round} ronda${task.change.round > 1 ? 's' : ''}).`, 'completed');
      forgetCode(project.id);
      vistas.clear();
      empurrar(project.id);
      const workspace = await readAndStore(project.id, repository, req.auth.user.id, () => ({ action: 'change_merged', details: { workItemId: task.id, branch: task.change.branch, sha: merged.sha } }));
      return res.json({ task: saved, workspace: forViewer(workspace, req.auth.user), aviso: merged.aviso || '' });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** Back to Claude on the same branch, with what to do. The run, or null when no session could be opened. */
  async function anotherRound(req, project, task, request, note, patch = {}) {
    const pile = await setForClaude(project.id, task.id, req.auth.user.id, true, { note, patch: (item) => ({ change: { ...item.change, ...patch, request } }) });
    const run = await resumeWith(req, project, task.id, 'revise');
    return { queued: pile, run, task: workItems.findWorkItem(await loadProject(project.id), task.id) };
  }

  /**
   * Conflicts only in documents: the small AI settles the pieces that clash, and the main branch
   * comes into the task's. Throws when it is not sure, and then it is Claude's: nothing was changed.
   */
  async function settleDocuments(project, task, repository) {
    const said = [];
    const done = await changes.bringUp({
      dataDir, repository, change: task.change,
      resolve: async ({ path: file, text }) => {
        const parts = juntar.separar(text);
        const { input } = novaIA.montar(project, { pedido: 'juntar', ficheiro: file, tarefa: task.title, pedacos: juntar.conflitos(parts) });
        const outcome = await runPack('juntar_versoes', { projectId: project.id, project, snapshot: project.workspace?.snapshot || null, input });
        if (outcome.error) throw new Error(outcome.error);
        const { result } = outcome;
        if (result.duvida || result.mau) throw new Error(result.duvida || result.mau);
        const whole = juntar.compor(parts, result.pedacos.map((piece) => piece.linhas));
        if (file.endsWith('.json')) JSON.parse(whole);
        said.push(result.mudou);
        return whole;
      },
    });
    return { ...done, said: said.filter(Boolean) };
  }

  /**
   * «Resolver com a IA»: whatever the AI can move out of the way, asked in one go. Documents that
   * clash are settled at once by the small AI; the rest goes to Claude, on the same branch, with the
   * request already written. It never merges: the person reads the result and does it.
   */
  app.post('/api/projects/:projectId/work-items/:workItemId/change/desbloquear', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Pedir isto é de uma pessoa.' });
      const project = req.loadedProject;
      const task = workItems.findWorkItem(project, req.params.workItemId);
      if (task?.change?.status !== 'open') return res.status(409).json({ message: 'Não há alteração aberta nesta tarefa.' });
      if (taskState.activeRun(task) || opening.has(task.id)) return res.status(409).json({ message: 'A IA já está a tratar desta mudança: espere que acabe, ou tire a tarefa da fila.' });
      const repository = gitRepositories.normalizeProjectRepository(project.repository);
      if (!repository) return noRepository(res);
      const note = String(req.body?.note || '').trim().slice(0, 1500);
      const review = await changeReview(project, task);
      if (!forAi(review.blocks).length && !note) return res.status(409).json({ message: 'Já não há nada que a IA tenha de resolver.', review });
      return res.json(await unblock(req, project, task, repository, review, note));
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** What the AI can move, moved or asked for: see the route above. `req`: who asked. */
  async function unblock(req, project, task, repository, review, note = '') {
    const mine = forAi(review.blocks);
    let tried = '';
    const [only] = mine;
    if (mine.length === 1 && only.kind === 'conflito' && !note && typeof runPack === 'function' && only.files.length && only.files.every((file) => workspaceFormat.isWritablePath(file))) {
      try {
        const done = await settleDocuments(project, task, repository);
        const now = new Date().toISOString();
        const round = task.change.round + 1;
        await saveChange(project.id, task.id, { headSha: done.sha, round, roundAt: task.change.roundAt, tentativa: null, desbloqueios: (task.change.desbloqueios || 0) + 1, rounds: changes.withRound(task.change, { round, sha: done.sha, at: now }) });
        await noteOnTask(project.id, task.id, req.auth.user.id, `A IA juntou as duas versões de ${done.files.join(', ')}. ${done.said.join(' ')}`.trim());
        const after = await loadProject(project.id);
        const fresh = workItems.findWorkItem(after, task.id);
        return { resolvido: true, disse: done.said, task: fresh, review: await changeReview(after, fresh) };
      } catch (error) { tried = error.message; }
    }
    const request = askFor(mine, task.change, [note, tried && `A IA rápida já tentou juntar as duas versões e parou: ${tried}`].filter(Boolean).join('\n'));
    const sent = await anotherRound(req, project, task, request, `Pedido à IA, para se poder juntar: ${mine.map((block) => block.title).join('; ') || note}.`, { tentativa: null, desbloqueios: (task.change.desbloqueios || 0) + 1 });
    return { ...sent, pedido: request };
  }

  /* ------------------------------------------------------------ building, piece by piece */

  /**
   * «Construir»: a person starts it once, and the platform starts each piece when it can be done
   * (public/nova/construcao.js says which). It repairs what the AI can repair, twice at most, and
   * tries once more what stopped halfway. It never merges and never answers: that is where it waits.
   * Anything it cannot go on with stops the building, and says why, in words, on the page.
   */
  const REPAROS = 2;
  const TIQUE_MS = 45 * 1000;
  const FICHEIRO_LIGADAS = path.join(dataDir, 'construcoes.json');
  const ligadas = new Set((() => { try { return JSON.parse(fs.readFileSync(FICHEIRO_LIGADAS, 'utf8')); } catch { return []; } })());
  const lembrar = (projectId, ligada) => { if (ligadas.has(projectId) === ligada) return; if (ligada) ligadas.add(projectId); else ligadas.delete(projectId); try { fs.writeFileSync(FICHEIRO_LIGADAS, JSON.stringify([...ligadas])); } catch { /* the next restart will not go on by itself */ } };
  /** Changes already looked at and with nothing for the AI to repair, until something is merged. */
  const vistas = new Map();
  const aAvancar = new Map();

  async function guardarConstrucao(projectId, patch) {
    await updateStore(async (store) => {
      const target = store.projects.find((entry) => entry.id === projectId);
      if (!target) return;
      const n = nova.ler(target);
      target.nova = nova.normalizar({ ...n, construcao: { ...n.construcao, ...patch } });
      target.updatedAt = new Date().toISOString();
    });
    if (patch.estado) lembrar(projectId, patch.estado === 'ligada');
  }
  const pararConstrucao = (projectId, motivo, falta = '') => guardarConstrucao(projectId, { estado: 'parada', motivo, falta });

  /** Which Claude the next piece runs on: null when none is linked. */
  async function ondeCorre(projectId) {
    const status = await sessionStatus(projectId);
    const server = await localReady();
    return status.ready && status.mode !== 'local' ? '' : server ? 'local' : status.ready ? '' : null;
  }

  /** What is missing before any piece can start, in words, and where it is put right; null when nothing is. */
  async function faltaLigar(project) {
    if (!gitRepositories.normalizeProjectRepository(project.repository)) return { falta: 'repositorio', message: 'Falta ligar um repositório a este projecto: é onde o código fica.' };
    const onde = await ondeCorre(project.id);
    if (onde === null) return { falta: 'claude', message: 'Falta ligar o Claude a este projecto.' };
    // On the server, the platform copies the repository and sends the branch: without the account every piece would fail the same way.
    const conta = onde === 'local' ? await noGitAccount() : '';
    return conta ? { falta: 'github', message: conta } : null;
  }

  /** The first change waiting for a person that the AI can repair before they look. */
  async function porReparar(project, tarefas) {
    for (const t of tarefas) {
      const task = workItems.findWorkItem(project, t.id);
      if (task?.status !== 'waiting_review' || task.change?.status !== 'open' || task.forClaude || (task.change.desbloqueios || 0) >= REPAROS) continue;
      if (vistas.get(task.id) === task.change.headSha) continue;
      const review = await changeReview(project, task).catch(() => null);
      if (!review) continue;
      const daIa = review.blocks.some((block) => block.who === 'ia');
      if (daIa) return { task, review };
      // The repository's own tests may still fail: look again next time.
      if (!review.blocks.some((block) => block.kind === 'ci-corre') && review.ci.state !== 'pending') vistas.set(task.id, task.change.headSha);
    }
    return null;
  }

  async function darUmPasso(projectId) {
    const project = await loadProject(projectId);
    const c = project ? nova.ler(project).construcao : null;
    if (c?.estado !== 'ligada') { lembrar(projectId, false); return false; }
    const o = Construcao.olhar(c, workItems.getWorkItems(project));
    if (o.acabou) { await guardarConstrucao(projectId, { estado: 'acabada', motivo: '' }); return false; }
    if (o.aFazer.length || o.pecas.some((t) => opening.has(t.id))) return false;
    // As the admin who started it: what they may do is what this may do.
    const eu = { auth: { user: { id: c.porId, role: 'super_admin' }, viaAccessKey: false }, body: {} };
    const repository = gitRepositories.normalizeProjectRepository(project.repository);
    const falta = await faltaLigar(project);
    if (falta) { await pararConstrucao(projectId, falta.message, falta.falta); return false; }
    const onde = await ondeCorre(projectId);
    const presa = await porReparar(project, o.paraVer);
    if (presa) {
      const r = await unblock({ ...eu, body: { onde } }, project, presa.task, repository, presa.review);
      if (r.run?.error) { await pararConstrucao(projectId, r.run.error); return false; }
      return Boolean(r.resolvido);
    }
    if (!o.proxima) return false;
    const task = workItems.findWorkItem(project, o.proxima.id);
    const { scope } = await taskContext(project, task).catch(() => ({}));
    const gate = buildGate(project, task);
    if (scope?.prefixes?.length && !gate.open) {
      if (!c.porque) { await pararConstrucao(projectId, gateMessage(gate.missing), 'decidir'); return false; }
      await recordGateOverride(projectId, task.id, c.porId, c.porque, gate.missing);
    }
    const last = (task.runs || []).slice(-1)[0];
    const reason = openChange(task) ? 'revise' : last && last.mode === 'local' && last.sessionId ? 'continue' : 'start';
    await setForClaude(projectId, task.id, c.porId, true, { note: 'A construção chegou a esta peça.', patch: () => ({ status: 'ready' }) });
    const run = await openSession(await loadProject(projectId), task.id, c.porId, reason, onde);
    if (run.error) await pararConstrucao(projectId, run.error);
    return false;
  }

  /** One step at a time for each project; what happens meanwhile is one more look afterwards. */
  async function avancar(projectId) {
    if (aAvancar.has(projectId)) { aAvancar.set(projectId, true); return; }
    aAvancar.set(projectId, false);
    try {
      for (let i = 0; i < 10; i += 1) {
        const mais = await darUmPasso(projectId);
        if (!mais && !aAvancar.get(projectId)) break;
        aAvancar.set(projectId, false);
      }
    } catch (error) {
      await pararConstrucao(projectId, `A construção parou: ${error.message}`).catch(() => {});
    } finally { aAvancar.delete(projectId); }
  }
  const empurrar = (projectId) => { if (ligadas.has(projectId)) setImmediate(() => { avancar(projectId).catch(() => {}); }); };
  // Sessions in the cloud and the repository's tests end without telling us.
  setInterval(() => { for (const id of ligadas) empurrar(id); }, TIQUE_MS).unref();

  /** An account that ran out, or a login that expired: starting the next piece would only fail too. */
  const DA_CONTA = /usage limit|rate limit|limit reached|credit|billing|expired|unauthori[sz]ed|authentication|invalid.*(token|key)|\b(401|429)\b|login|Docker/i;

  app.post('/api/projects/:projectId/nova/construcao', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Começar a construir é de uma pessoa.' });
      let project = req.loadedProject;
      const daqui = async (aviso) => res.json({ aviso, nova: nova.paraQuemVe(await loadProject(project.id), req.auth.user) });
      if (req.body?.accao === 'pausar') {
        await pararConstrucao(project.id, '');
        return daqui('Em pausa. A peça que está a ser feita acaba, e a seguinte não começa.');
      }
      if (!mayOpenSession(req)) return res.status(403).json({ message: 'Só um administrador começa a construção: gasta a conta do Claude dele.' });
      // The place for the code is made here, private and with the project's name: nobody has to know what a repository is.
      let falta = await faltaLigar(project);
      let criado = null;
      if (falta?.falta === 'repositorio' && typeof deps.criarRepositorio === 'function') {
        criado = await deps.criarRepositorio(project, req.auth.user).catch((error) => { falta = { falta: 'github', message: `Não consegui criar o sítio do código: ${error.message}` }; return null; });
        if (criado) { project = await loadProject(project.id); falta = await faltaLigar(project); }
      }
      if (falta) return res.status(409).json({ ...falta, needsSetup: true });
      const c = nova.ler(project).construcao;
      const abertas = new Set(workItems.getWorkItems(project).filter((t) => !['completed', 'cancelled'].includes(t.status)).map((t) => t.id));
      // In the order it already had, and then the ones the person brings.
      const pedidas = Array.isArray(req.body?.tarefas) ? req.body.tarefas.map(String) : [];
      const tarefas = [...new Set([...c.tarefas, ...pedidas])].filter((id) => c.tarefas.includes(id) || abertas.has(id));
      if (!tarefas.some((id) => abertas.has(id))) return res.status(409).json({ message: 'Não há peças por construir. Divida primeiro o projecto em peças.' });
      const porque = String(req.body?.motivo || '').trim().slice(0, 500) || c.porque;
      await guardarConstrucao(project.id, { estado: 'ligada', tarefas, porId: req.auth.user.id, por: req.auth.user.name || req.auth.user.email || '', em: new Date().toISOString(), motivo: '', falta: '', porque: porque || 'Começou a construir com isto ainda por dizer: uma peça pequena mostra mais do que um documento.' });
      await avancar(project.id);
      return daqui(`A construção começou.${criado ? ` O código fica em ${criado.fullName}, privado.` : ''} Pode sair: avisa em Hoje quando precisar de si.`);
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /* ------------------------------------------------------------ «Experimentar»: the application on a branch */

  const VER_MS = 2 * 60 * 60 * 1000;
  const MAX_VER = 200;
  const aVer = new Map();
  /** Opens the application of a branch: an address that works for two hours, or why it cannot be shown. */
  async function abrirVer(project, ref, res) {
    const repository = gitRepositories.normalizeProjectRepository(project.repository);
    if (!repository) return noRepository(res);
    const ler = (file) => changes.bytesAt({ repository, ref, file, remoteClient });
    const { raiz, porMontar, servidor, comando } = await verApp.encontrar(ler);
    // Opened without what runs behind it, it would look broken. Said before, with how to turn it on and the download.
    if (servidor || raiz === null) {
      const leiame = (await ler('README.md').catch(() => null))?.toString('utf8').slice(0, 6000) || '';
      return res.status(409).json({ semPagina: true, servidor, comando, leiame, message: servidor ? 'Esta aplicação tem um programa a correr por trás (um servidor), e a plataforma só abre páginas.' : porMontar ? 'Esta aplicação tem de ser montada antes de se abrir, e a plataforma só abre páginas prontas.' : 'Esta aplicação não tem um ecrã: é um programa que se corre num computador.' });
    }
    for (const [k, v] of aVer) if (v.ate < Date.now() || aVer.size > MAX_VER) aVer.delete(k);
    const bilhete = crypto.randomBytes(24).toString('base64url');
    aVer.set(bilhete, { projectId: project.id, repository, ref, raiz, ate: Date.now() + VER_MS });
    return res.json({ url: `/api/projects/${encodeURIComponent(project.id)}/ver/${bilhete}/` });
  }
  app.post('/api/projects/:projectId/ver', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const id = String(req.body?.tarefa || '');
      const task = id ? workItems.findWorkItem(req.loadedProject, id) : null;
      if (id && task?.change?.status !== 'open') return res.status(409).json({ message: 'Esta tarefa não tem uma mudança aberta.' });
      return await abrirVer(req.loadedProject, task ? task.change.branch : gitRepositories.normalizeProjectRepository(req.loadedProject.repository)?.defaultBranch || 'main', res);
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });
  /** «Descarregar»: the application as it is on a branch, in one file, for whoever has to run it on a computer. */
  app.get('/api/projects/:projectId/descarregar', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      const task = req.query?.tarefa ? workItems.findWorkItem(req.loadedProject, String(req.query.tarefa)) : null;
      const ref = openChange(task)?.branch || repository.defaultBranch || 'main';
      const nomes = (await changes.nomesAt({ repository, ref, remoteClient })).filter((nome) => !verApp.FECHADO.test(nome));
      if (!nomes.length) return res.status(404).json({ message: 'Ainda não há ficheiros para descarregar.' });
      if (nomes.length > 1500) return res.status(413).json({ message: 'São ficheiros a mais para descarregar daqui. Descarregue no repositório.' });
      const pasta = repository.name;
      const ficheiros = [];
      let total = 0;
      for (let i = 0; i < nomes.length; i += 12) {
        const lidos = await Promise.all(nomes.slice(i, i + 12).map(async (nome) => ({ nome: `${pasta}/${nome}`, bytes: await changes.bytesAt({ repository, ref, file: nome, remoteClient }).catch(() => null) })));
        for (const f of lidos) if (f.bytes) { total += f.bytes.length; ficheiros.push(f); }
        if (total > 60 * 1024 * 1024) return res.status(413).json({ message: 'É grande demais para descarregar daqui. Descarregue no repositório.' });
      }
      return res.set({ 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${pasta}.zip"` }).send(fazerZip(ficheiros));
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** «Mostrar a alguém»: an address anybody can open, without an account, with the application as it is in the project. A person makes it, and turns it off. */
  app.post('/api/projects/:projectId/montra', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Mostrar a aplicação a outros é de uma pessoa.' });
      const ligar = req.body?.ligar !== false;
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (ligar) {
        if (!repository) return noRepository(res);
        const v = await verApp.encontrar((file) => changes.bytesAt({ repository, ref: repository.defaultBranch || 'main', file, remoteClient }));
        if (v.raiz === null || v.servidor) return res.status(409).json({ message: 'Esta aplicação precisa de um servidor, e assim não se consegue mostrar. Publique-a primeiro.' });
      }
      let montra = null;
      await updateStore(async (store) => {
        const target = store.projects.find((entry) => entry.id === req.params.projectId);
        const n = nova.ler(target);
        montra = ligar ? n.montra || { chave: crypto.randomBytes(24).toString('base64url'), em: new Date().toISOString(), por: req.auth.user.name || '' } : null;
        target.nova = nova.normalizar({ ...n, montra });
        appendActivity(store, { projectId: target.id, actorUserId: req.auth.user.id, action: ligar ? 'montra_ligada' : 'montra_desligada', details: {} });
      });
      return res.json({ url: montra ? `/api/projects/${encodeURIComponent(req.params.projectId)}/montra/${montra.chave}/` : '', nova: nova.paraQuemVe(await loadProject(req.params.projectId), req.auth.user) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });
  app.use('/api/projects/:projectId/montra/:chave', async (req, res) => {
    const dizer = (code, texto) => res.status(code).type('html').send(`<!doctype html><meta charset="utf-8"><p style="font:18px system-ui;padding:24px">${texto}</p>`);
    res.set({ 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' });
    try {
      const project = await loadProject(req.params.projectId).catch(() => null);
      const montra = project && !['arquivado', 'lixo'].includes(project.status) ? nova.ler(project).montra : null;
      const dada = Buffer.from(String(req.params.chave));
      const certa = Buffer.from(String(montra?.chave || ''));
      if (!montra || dada.length !== certa.length || !crypto.timingSafeEqual(dada, certa)) return dizer(404, 'Esta ligação já não funciona. Peça outra a quem lha enviou.');
      if (!['GET', 'HEAD'].includes(req.method)) return dizer(405, 'Aqui só se vê a aplicação.');
      const repository = gitRepositories.normalizeProjectRepository(project.repository);
      const ref = repository?.defaultBranch || 'main';
      if (!/^\/app(\/|$)/.test(req.path)) return res.type('html').send(verApp.moldura(String(project.name || 'Aplicação').replace(/[<>&"]/g, ''), montra.chave.slice(0, 12)));
      res.set(verApp.CABECALHOS);
      const ler = (file) => changes.bytesAt({ repository, ref, file, remoteClient });
      const { raiz } = await verApp.encontrar(ler);
      const file = raiz === null ? null : verApp.caminhoDe(raiz, req.path.replace(/^\/app\/?/, '/'));
      const bytes = file ? await ler(file) : null;
      if (!bytes) return dizer(404, 'Este ficheiro não existe na aplicação.');
      const { tipo, corpo } = verApp.responder(file, bytes, `/api/projects/${encodeURIComponent(req.params.projectId)}/montra/${montra.chave}/app/`);
      return res.set('Content-Type', tipo).send(corpo);
    } catch {
      return dizer(500, 'Não consegui abrir a aplicação. Tente outra vez daqui a pouco.');
    }
  });

  // A new tab carries no session: the ticket in the address opens this branch's application, and nothing else (lib/ver-app.js).
  app.use('/api/projects/:projectId/ver/:bilhete', async (req, res) => {
    res.set(verApp.CABECALHOS);
    const v = aVer.get(req.params.bilhete);
    const dizer = (code, texto) => res.status(code).type('html').send(`<!doctype html><meta charset="utf-8"><p>${texto}</p>`);
    if (!v || v.projectId !== req.params.projectId || v.ate < Date.now()) return dizer(403, 'Esta ligação expirou. Volte à plataforma e carregue em «Experimentar».');
    if (!['GET', 'HEAD'].includes(req.method)) return dizer(405, 'Aqui só se vê a aplicação. Não há um servidor por trás.');
    try {
      const file = verApp.caminhoDe(v.raiz, req.path);
      const bytes = file ? await changes.bytesAt({ repository: v.repository, ref: v.ref, file, remoteClient }) : null;
      if (!bytes) return dizer(404, 'Este ficheiro não existe na aplicação.');
      const { tipo, corpo } = verApp.responder(file, bytes, `/api/projects/${encodeURIComponent(v.projectId)}/ver/${req.params.bilhete}/`);
      return res.set('Content-Type', tipo).send(corpo);
    } catch {
      return dizer(500, 'Não consegui ler o repositório.');
    }
  });

  /**
   * «Pedir alteração» on what Claude did: back to its queue with what the person asked, on the
   * same branch. (The small model's documents are revised by the small model: …/resolve.)
   */
  app.post('/api/projects/:projectId/work-items/:workItemId/change/revise', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Pedir uma alteração é de uma pessoa.' });
    const note = String(req.body?.note || '').trim().slice(0, 1500);
    if (!note) return res.status(400).json({ message: 'Escreva o que mudar: é o que o Claude recebe.' });
    const task = workItems.findWorkItem(req.loadedProject, req.params.workItemId);
    if (task?.change?.status !== 'open') return res.status(409).json({ message: 'Não há alteração aberta nesta tarefa.' });
    if (taskState.activeRun(task) || opening.has(task.id)) return res.status(409).json({ message: 'O Claude já está a fazer a alteração que pediu: espere pela ronda, ou tire a tarefa da fila.' });
    return res.json(await anotherRound(req, req.loadedProject, task, note, `Alteração pedida (depois da ronda ${task.change.round}): ${note}`));
  });

  /** «Rejeitar»: the branch and its PR go; the task is ready again, with the reason kept. */
  app.post('/api/projects/:projectId/work-items/:workItemId/change/reject', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Rejeitar uma alteração é de uma pessoa.' });
      const reason = String(req.body?.reason || '').trim().slice(0, 1000);
      if (!reason) return res.status(400).json({ message: 'Diga numa frase porque rejeita: fica na tarefa para a próxima tentativa.' });
      const project = req.loadedProject;
      const task = workItems.findWorkItem(project, req.params.workItemId);
      if (task?.change?.status !== 'open') return res.status(409).json({ message: 'Não há alteração aberta nesta tarefa.' });
      const repository = gitRepositories.normalizeProjectRepository(project.repository);
      await changes.discard({ dataDir, repository, change: task.change, remoteClient });
      await saveChange(project.id, task.id, { status: 'rejected', reason, closedAt: new Date().toISOString(), closedBy: req.auth.user.id });
      const saved = await noteOnTask(project.id, task.id, req.auth.user.id, `Alteração rejeitada: ${reason}`, 'ready');
      empurrar(project.id);
      return res.json({ task: saved });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /**
   * «Não quero esta peça»: it leaves the project for good. The branch goes, the pieces after it stop
   * waiting for it, and the sentence it did says that the person let it go. Works before it is built too.
   */
  app.post('/api/projects/:projectId/work-items/:workItemId/largar', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Tirar uma peça é de uma pessoa.' });
      const project = req.loadedProject;
      const task = workItems.findWorkItem(project, req.params.workItemId);
      if (!task) return res.status(404).json({ message: 'Tarefa não encontrada.' });
      if (['completed', 'cancelled'].includes(task.status)) return res.status(409).json({ message: 'Esta peça já está fechada.' });
      const reason = String(req.body?.reason || '').trim().slice(0, 1000);
      await runner.stop(task.id).catch(() => {});
      const repository = gitRepositories.normalizeProjectRepository(project.repository);
      if (openChange(task) && repository) {
        await changes.discard({ dataDir, repository, change: task.change, remoteClient });
        await saveChange(project.id, task.id, { status: 'rejected', reason: reason || 'A peça saiu do projecto.', closedAt: new Date().toISOString(), closedBy: req.auth.user.id });
      }
      await setForClaude(project.id, task.id, req.auth.user.id, false, {});
      await updateStore(async (store) => {
        const target = store.projects.find((entry) => entry.id === project.id);
        novaPecas.largarPeca(target, task.id, reason);
      });
      const saved = await noteOnTask(project.id, task.id, req.auth.user.id, `Saiu do projecto${reason ? `: ${reason}` : '.'}`, 'cancelled');
      empurrar(project.id);
      return res.json({ task: saved });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** The code as a diagram, and — given a diagram — how the two compare. */
  app.get('/api/projects/:projectId/workspace/code-map', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const project = req.loadedProject;
      const repository = workspaceIo.repositoryOf(project);
      if (!repository) return noRepository(res);
      const entry = await codeMapFor(project, repository, req.query?.refresh === '1');
      let comparison = null;
      const diagramPath = String(req.query?.diagram || '');
      if (diagramPath && /\.(mmd|json)$/.test(diagramPath) && workspaceFormat.isWritablePath(diagramPath)) {
        const content = await workspaceIo.readFile(dataDir, repository, diagramPath);
        const drawn = diagramPath.endsWith('.json') ? archifyDiagram.asFlow(content) : artefactEdit.parseFlowchart(content);
        comparison = codeMap.compare(drawn, entry.map);
      }
      return res.json({ map: entry.map, comparison, readAt: new Date(entry.at).toISOString() });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** The code as an index of its functions, routes and tables (no code in it). */
  app.get('/api/projects/:projectId/workspace/code-index', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const repository = workspaceIo.repositoryOf(req.loadedProject);
      if (!repository) return noRepository(res);
      return res.json(await codeIndexFor(req.loadedProject, repository, req.query?.refresh === '1'));
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /**
   * What no longer matches — the same report `yourlab.js check` prints. Staleness reads
   * git, so it needs the working copy; without one the rest still comes back.
   */
  /**
   * «validar» (MCP): the checks a write would meet, on files not written yet — format, drawing,
   * ADR status, accepted rules, secrets. Writes nothing; the skills tell Claude to run it before delivering.
   */
  app.post('/api/projects/:projectId/workspace/validate', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const files = (Array.isArray(req.body?.files) ? req.body.files : []).slice(0, 12).map((entry) => ({ path: String(entry?.path || ''), content: String(entry?.content ?? '') })).filter((entry) => entry.path);
      if (!files.length) return res.status(400).json({ message: 'Envie os ficheiros: [{ path, content }].' });
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!repository) return noRepository(res);
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      const problems = [];
      for (const file of files) {
        const adr = workspaceFormat.decisionWriteProblem(file.path, await reader.readFile(file.path).catch(() => ''), file.content);
        if (adr) problems.push({ file: file.path, line: 0, level: 'error', message: adr });
      }
      for (const entry of archify.checkFiles(files)) problems.push({ file: entry.path, line: 0, level: 'error', message: `Não se consegue desenhar:\n${entry.problems}` });
      const checks = await changeChecks(req.loadedProject, reader, files, req.body?.decisions);
      for (const entry of checks.results || []) problems.push({ file: entry.file, line: entry.line, level: entry.level, message: entry.message });
      return res.json({ ok: !problems.some((entry) => entry.level === 'error'), problems });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.get('/api/projects/:projectId/workspace/drift', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const project = req.loadedProject;
      const repository = workspaceIo.repositoryOf(project);
      if (!repository) return noRepository(res);
      const snapshot = project.workspace?.snapshot || null;
      const { map } = await codeMapFor(project, repository, req.query?.refresh === '1');
      const modules = map.modules.filter((entry) => entry.files > 0).map((entry) => entry.name);
      const local = workspaceSync.localPathUsable(repository);
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      return res.json({
        local,
        ...(await driftReport({ root: local ? repository.localPath : '', snapshot, modules, knownFolders: map.modules.map((entry) => entry.name) })),
        // The rules of the accepted ADRs, over the whole repository.
        fitness: await fitness.checkRepository({ snapshot, reader }),
      });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /**
   * What each part of the code and each recent change reaches: other parts, documents, the
   * boxes of the canvas. Read from the links, the imports and git — no AI. Recent changes
   * need the working copy; without one the parts still come back, with `local: false`.
   */
  app.get('/api/projects/:projectId/workspace/canvas-impact', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const project = req.loadedProject;
      const repository = workspaceIo.repositoryOf(project);
      if (!repository) return noRepository(res);
      const local = workspaceSync.localPathUsable(repository);
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      const map = await canvasImpact.readImpact({
        snapshot: project.workspace?.snapshot || null,
        index: await codeIndexFor(project, repository, req.query?.refresh === '1'),
        root: local ? repository.localPath : '',
        // The pieces of the Desenho page, not the people and services around it.
        blocks: nova.ler(project).blocos.filter((b) => b.ficheiros.length && !['pessoa', 'externo', 'sistema'].includes(b.tipo)).map((b) => ({ name: b.nome, folders: b.ficheiros })),
        broken: (await fitness.checkRepository({ snapshot: project.workspace?.snapshot, reader })).results,
      });
      return res.json({ map });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** One source file, read-only, for the studio's «código ligado». Never a dotfile. */
  app.get('/api/projects/:projectId/repository/file', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const filePath = String(req.query?.path || '').replace(/^\/+/, '');
      if (!filePath || filePath.split('/').some((part) => !part || part === '..' || part.startsWith('.'))) {
        return res.status(400).json({ message: 'Caminho inválido.' });
      }
      const repository = workspaceIo.repositoryOf(req.loadedProject);
      if (!repository) return noRepository(res);
      const content = await workspaceIo.readFile(dataDir, repository, filePath);
      // Around a function (`line`, `end`) of a file too big to send whole: only those lines.
      const line = Math.max(0, Number(req.query?.line) || 0);
      if (line && content.length > 200000) {
        const first = Math.max(1, line - 60);
        const last = Math.min(Math.max(line, Number(req.query?.end) || line), line + 1500) + 60;
        return res.json({ path: filePath, content: content.split('\n').slice(first - 1, last).join('\n').slice(0, 200000), firstLine: first, truncated: true });
      }
      return res.json({ path: filePath, content: content.slice(0, 200000), truncated: content.length > 200000 });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /* ------------------------------------------------------------ the prompts, as an interface */

  /** One pack, as a person reads it: its blocks, its versions and how each did. */
  const exames = packEvals.criarExames({ dataDir, ...(deps.complete ? { complete: deps.complete } : {}) });
  async function packView(packId, registry, cases = []) {
    const pack = promptPacks.PACKS[packId];
    const entry = registry.packs[packId] || { active: 'base', versions: [] };
    const stats = promptRegistry.statsFor(registry, packId);
    const base = skills.readBody(pack.skill);
    const scores = registry.evals?.[packId] || {};
    const mine = cases.filter((c) => c.packId === packId);
    return {
      // The exam: how many cases there are, and what people corrected that nobody looked at yet.
      exam: { cases: packEvals.casosDaCasa(packId).length + mine.filter((c) => c.estado === 'caso').length, waiting: mine.filter((c) => c.estado === 'novo').length },
      id: packId,
      label: pack.label || packId,
      skill: `skills/${pack.skill}/SKILL.md`,
      active: entry.active || 'base',
      blocks: {
        context: { describe: 'Para que serve o projecto, as metas de qualidade, os limites e as decisões aceites. O que falta também vai, para a IA não o inventar.', maxChars: MAX_CONTEXT_CHARS },
        slice: { label: pack.sliceLabel || 'O projecto (só nomes e títulos):', describe: pack.describe?.slice || '', maxChars: pack.sliceMax || promptPacks.MAX_SLICE_CHARS },
        change: { describe: pack.describe?.change || '' },
        contract: pack.contract,
      },
      versions: [
        { id: 'base', body: base, note: 'O método do repositório', createdAt: '', stats: stats.base || null, exam: scores.base || null },
        ...entry.versions.map((version) => ({ ...version, stats: stats[version.id] || null, exam: scores[version.id] || null })),
      ],
    };
  }

  app.get('/api/projects/prompt-packs', authMiddleware, requireRole('super_admin'), async (req, res) => {
    try {
      const registry = await promptRegistry.read(dataDir);
      const cases = await aiCases.read(dataDir);
      const packs = await Promise.all(Object.keys(promptPacks.PACKS).map((id) => packView(id, registry, cases)));
      return res.json({ packs });
    } catch (error) {
      return res.status(500).json({ message: error.message });
    }
  });

  /** What Claude is told, by moment (lib/claude-prompts.js); saved and activated as the packs are. */
  app.get('/api/projects/claude-prompts', authMiddleware, requireRole('super_admin'), async (req, res) => {
    try {
      const registry = await promptRegistry.read(dataDir);
      return res.json({ prompts: Object.keys(claudePrompts.PROMPTS).map((id) => claudePrompts.view(id, registry)) });
    } catch (error) {
      return res.status(500).json({ message: error.message });
    }
  });
  const isPrompt = (id) => Object.hasOwn(promptPacks.PACKS, id) || Object.hasOwn(claudePrompts.PROMPTS, id);
  const promptView = async (id) => { const registry = await promptRegistry.read(dataDir); return Object.hasOwn(claudePrompts.PROMPTS, id) ? claudePrompts.view(id, registry) : packView(id, registry, await aiCases.read(dataDir)); };

  app.post('/api/projects/prompt-packs/:packId/versions', authMiddleware, requireRole('super_admin'), async (req, res) => {
    try {
      if (!isPrompt(req.params.packId)) return res.status(404).json({ message: 'Pacote desconhecido.' });
      // How Claude works is a person's to change, not Claude's.
      if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só na plataforma.' });
      await promptRegistry.saveVersion(dataDir, req.params.packId, { body: req.body?.body, note: req.body?.note }, req.auth.user.id);
      return res.json({ pack: await promptView(req.params.packId) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.post('/api/projects/prompt-packs/:packId/activate', authMiddleware, requireRole('super_admin'), async (req, res) => {
    try {
      if (!isPrompt(req.params.packId)) return res.status(404).json({ message: 'Pacote desconhecido.' });
      // How Claude works is a person's to change, not Claude's.
      if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só na plataforma.' });
      await promptRegistry.activate(dataDir, req.params.packId, String(req.body?.version || ''));
      return res.json({ pack: await promptView(req.params.packId) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** The exam of a method, and one turn of the loop that makes it better. It costs AI calls: a person asks for it. */
  const soPessoa = (req, res) => { if (!req.auth.viaAccessKey) return true; res.status(403).json({ message: 'Só na plataforma.' }); return false; };
  app.post('/api/projects/prompt-packs/:packId/avaliar', authMiddleware, requireRole('super_admin'), async (req, res) => {
    if (!soPessoa(req, res)) return undefined;
    try {
      const result = await exames.avaliar(req.params.packId, String(req.body?.version || ''));
      return res.json({ result, pack: await promptView(req.params.packId) });
    } catch (error) { return res.status(error.status || 400).json({ message: error.message }); }
  });
  app.post('/api/projects/prompt-packs/:packId/melhorar', authMiddleware, requireRole('super_admin'), async (req, res) => {
    if (!soPessoa(req, res)) return undefined;
    try {
      const result = await exames.melhorar(req.params.packId, req.auth.user.id);
      return res.json({ result, pack: await promptView(req.params.packId) });
    } catch (error) { return res.status(error.status || 400).json({ message: error.message }); }
  });
  /** What people corrected: each waits for a person to say whether it is a case. */
  app.get('/api/projects/ai-cases', authMiddleware, requireRole('super_admin'), async (req, res) => {
    const packId = String(req.query?.pack || '');
    return res.json({ cases: (await aiCases.read(dataDir)).filter((c) => (!packId || c.packId === packId) && c.estado !== 'fora').map(aiCases.view).reverse() });
  });
  app.patch('/api/projects/ai-cases/:caseId', authMiddleware, requireRole('super_admin'), async (req, res) => {
    if (!soPessoa(req, res)) return undefined;
    try { return res.json({ case: aiCases.view(await aiCases.decide(dataDir, req.params.caseId, req.body || {})) }); } catch (error) { return res.status(400).json({ message: error.message }); }
  });

  /** What the person did with an AI answer: written (accepted) or thrown away, and what was wrong with it. */
  app.post('/api/projects/:projectId/ai-runs/:runId/outcome', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const outcome = await promptRegistry.recordOutcome(dataDir, req.params.runId, String(req.body?.outcome || ''), req.params.projectId);
      const learned = await aiCases.learn(dataDir, req.params.runId, { motivo: req.body?.motivo, final: req.body?.final }, req.auth.user.id).catch(() => null);
      return res.json({ outcome, learned: Boolean(learned) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.post('/api/projects/projects/:projectId/work-items/:workItemId/split', authMiddleware, requireRole('super_admin', 'partner'), loadProjectForUser, async (req, res) => {
    try {
      const tasks = (Array.isArray(req.body?.tasks) ? req.body.tasks : [])
        .map((entry) => ({ title: String(entry?.title || '').trim().slice(0, 140), goal: String(entry?.goal || '').trim().slice(0, 400) }))
        .filter((entry) => entry.title);
      if (tasks.length < 2 || tasks.length > 8) return res.status(400).json({ message: 'Uma divisão tem entre 2 e 8 tarefas.' });

      let created = [];
      await updateStore(async (store) => {
        const project = store.projects.find((entry) => entry.id === req.params.projectId);
        if (!project) throw new Error('Projecto não encontrado.');
        const list = workItems.getWorkItems(project);
        const parent = list.find((entry) => entry.id === req.params.workItemId);
        if (!parent) throw new Error('Tarefa não encontrada.');
        if (list.some((entry) => entry.parentTaskId === parent.id)) throw new Error('Esta tarefa já foi dividida.');

        const now = new Date().toISOString();
        const records = promptPacks.splitDrafts(parent, tasks, {
          now,
          actorUserId: req.auth.user.id,
          newId: () => `witem_${crypto.randomUUID()}`,
        }).map((draft) => workItems.normalizeWorkItem(draft, { project, actorUserId: req.auth.user.id, nowIso: () => now }));
        const next = [...records, ...list];
        for (const record of records) {
          workItems.validateHierarchy(record, next);
          workItems.validateDependencies(record, next);
        }
        workItems.setWorkItems(project, next.slice(0, 2000));
        created = records.map((record) => workItems.findWorkItem(project, record.id));
        appendActivity(store, {
          projectId: project.id,
          actorUserId: req.auth.user.id,
          action: 'work_item_split',
          details: { workItemId: parent.id, children: records.map((record) => record.id) },
        });
      });
      return res.json({ children: created });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.post('/api/projects/:projectId/workspace/initialize', authMiddleware, loadProjectForUser, requireProjectManager, async (req, res) => {
    try {
      const project = req.loadedProject;
      const repository = gitRepositories.normalizeProjectRepository(project.repository);
      if (!repository) return noRepository(res);
      // Same rule as saving: the working copy, or commits on the default branch.
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      const existing = new Set([
        ...await reader.listTree(`${workspaceFormat.ROOT}/`),
        ...await reader.listTree(workspaceFormat.SPEC_PREFIX),
      ]);
      // AGENTS.md and CLAUDE.md are written only where there is none.
      for (const pointer of Object.keys(workspaceFormat.POINTERS)) {
        const current = await reader.readFile(pointer).catch(() => '');
        if (current && !workspaceFormat.isFormerPointer(current)) existing.add(pointer);
      }
      // A project that already has code starts from what the survey found in it; one
      // with requirements on the platform takes them along as openspec/specs/.
      const files = workspaceFormat.skeletonFiles(project, { existing, survey: project.repositorySurvey || null, requirements: project.requirements || [] });
      const written = await workspaceIo.writeFiles(dataDir, repository, files, 'yourlab: guia e pasta inicial');
      const workspace = await readAndStore(project.id, repository, req.auth.user.id, () => ({
        action: 'workspace_initialized',
        details: { files: files.map((file) => file.path), source: written.source, fromSurvey: Boolean(project.repositorySurvey) },
      }));
      return res.json({ local: written.source === 'local', written: written.source, git: written.git || null, files: files.map((file) => file.path), workspace: forViewer(workspace, req.auth.user) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.get('/api/projects/:projectId/workspace/mockup-link', authMiddleware, loadProjectForUser, async (req, res) => {
    const screen = String(req.query?.screen || 'index.html');
    if (!SCREEN_NAME.test(screen)) return res.status(400).json({ message: 'Nome de ecrã inválido.' });
    const ticket = signMockupTicket(dataDir, req.params.projectId);
    return res.json({
      url: `/api/projects/${encodeURIComponent(req.params.projectId)}/workspace/mockup/${ticket}/${screen}`,
      expiresInMs: MOCKUP_TICKET_TTL_MS,
    });
  });

  // No session here: an <iframe src> cannot carry one. The ticket in the path grants
  // viewing this project's mockup folder for a while, and nothing else. Being in the
  // path, it survives the relative links between screens.
  app.get('/api/projects/:projectId/workspace/mockup/:ticket/:file', async (req, res) => {
    res.set(RENDER_HEADERS);
    const { projectId, ticket, file } = req.params;
    if (!mockupTicketValid(dataDir, projectId, ticket) || !SCREEN_NAME.test(file)) {
      return res.status(403).send('<!doctype html><meta charset="utf-8"><p>Esta ligação expirou. Volte a abrir o mockup.</p>');
    }
    try {
      const project = await loadProject(projectId);
      const repository = gitRepositories.normalizeProjectRepository(project?.repository);
      if (!repository) return res.status(404).send('<!doctype html><meta charset="utf-8"><p>Sem repositório ligado.</p>');
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      const html = await reader.readFile(`${workspaceFormat.ROOT}/mockup/${file}`);
      if (!html) return res.status(404).send(`<!doctype html><meta charset="utf-8"><p>O ecrã ${file} não existe em yourlab/mockup/.</p>`);
      return res.send(html);
    } catch (error) {
      return res.status(500).send('<!doctype html><meta charset="utf-8"><p>Não foi possível ler o mockup do repositório.</p>');
    }
  });

  /* ---------------------------------------------- presentation links for clients */

  const presentationRoles = requireRole('super_admin', 'partner');

  app.get('/api/projects/:projectId/workspace/presentation-links', authMiddleware, presentationRoles, loadProjectForUser, (req, res) => {
    const project = req.loadedProject;
    return res.json({ links: (project.presentationLinks || []).map((link) => presentationView(dataDir, project.id, link)).reverse() });
  });

  app.post('/api/projects/:projectId/workspace/presentation-links', authMiddleware, presentationRoles, loadProjectForUser, async (req, res) => {
    const project = req.loadedProject;
    if (!gitRepositories.normalizeProjectRepository(project.repository)) return noRepository(res);
    if (!project.workspace?.snapshot?.mockup?.screens?.length) {
      return res.status(409).json({ message: 'Este projecto ainda não tem mockup em yourlab/mockup/. Sincronize o repositório primeiro.' });
    }
    const days = Math.min(PRESENTATION_DAYS_MAX, Math.max(1, Math.round(Number(req.body?.days) || PRESENTATION_DAYS_DEFAULT)));
    const now = Date.now();
    const link = {
      id: crypto.randomBytes(9).toString('base64url'),
      label: String(req.body?.label || '').trim().slice(0, 80) || 'Apresentação',
      createdAt: new Date(now).toISOString(),
      createdBy: req.auth.user.id,
      expiresAt: new Date(now + days * DAY_MS).toISOString(),
      revokedAt: null,
    };
    try {
      await updateStore(async (store) => {
        const target = store.projects.find((entry) => entry.id === project.id);
        if (!target) throw new Error('Projecto não encontrado.');
        target.presentationLinks = [...(target.presentationLinks || []), link];
        appendActivity(store, { projectId: project.id, actorUserId: req.auth.user.id, action: 'presentation_link_created', details: { linkId: link.id, label: link.label, expiresAt: link.expiresAt } });
      });
      return res.status(201).json({ link: presentationView(dataDir, project.id, link, now) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.delete('/api/projects/:projectId/workspace/presentation-links/:linkId', authMiddleware, presentationRoles, loadProjectForUser, async (req, res) => {
    const project = req.loadedProject;
    if (!(project.presentationLinks || []).some((entry) => entry.id === req.params.linkId)) {
      return res.status(404).json({ message: 'Link de apresentação não encontrado.' });
    }
    try {
      let revoked = null;
      await updateStore(async (store) => {
        const target = store.projects.find((entry) => entry.id === project.id);
        if (!target) throw new Error('Projecto não encontrado.');
        revoked = (target.presentationLinks || []).find((entry) => entry.id === req.params.linkId);
        if (revoked && !revoked.revokedAt) revoked.revokedAt = new Date().toISOString();
        appendActivity(store, { projectId: project.id, actorUserId: req.auth.user.id, action: 'presentation_link_revoked', details: { linkId: req.params.linkId } });
      });
      return res.json({ link: presentationView(dataDir, project.id, revoked) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  // No session: the client has no account. The token grants this project's mockup folder,
  // read live from the repository, until the link expires or is turned off. It sits in the
  // path so the relative links between screens keep working. Same sandbox as every mockup.
  const PRESENTATION_HEADERS = { ...RENDER_HEADERS, 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer' };
  const closedPage = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><p style="font:16px system-ui;margin:40px auto;max-width:520px;padding:0 16px">Este link de apresentação expirou ou foi desativado. Peça um novo link a quem o enviou.</p>';

  app.get('/api/projects/:projectId/presentation/:token/:file', async (req, res) => {
    res.set(PRESENTATION_HEADERS);
    const { projectId, token, file } = req.params;
    if (!SCREEN_NAME.test(file)) return res.status(404).send(closedPage);
    try {
      const project = await loadProject(projectId);
      if (!project || !presentationLinkFor(dataDir, project, token)) return res.status(403).send(closedPage);
      const repository = gitRepositories.normalizeProjectRepository(project.repository);
      if (!repository) return res.status(404).send(closedPage);
      const reader = await workspaceSync.pickReader(repository, { remoteClient });
      const html = await reader.readFile(`${workspaceFormat.ROOT}/mockup/${file}`);
      if (!html) return res.status(404).send(`<!doctype html><meta charset="utf-8"><p>O ecrã ${file} não existe.</p>`);
      return res.send(html);
    } catch (error) {
      return res.status(500).send('<!doctype html><meta charset="utf-8"><p>Não foi possível abrir a apresentação. Tente de novo dentro de momentos.</p>');
    }
  });
}

module.exports = {
  registerWorkspaceRoutes, signMockupTicket, mockupTicketValid, MOCKUP_TICKET_TTL_MS,
  signPresentationToken, presentationLinkFor, presentationView, PRESENTATION_DAYS_MAX,
};
