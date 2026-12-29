/** Tasks — canonical project work model. */
const crypto = require('crypto');
const taskState = require('../public/task-state');
const { ROLE_MODEL_PROFILES } = require('./execution-plans');

const WORK_ITEMS_SCHEMA_VERSION = 5;
const UNCLASSIFIED_STAGE_ID = 'unclassified';
const ORIGINS = new Set(['human', 'agent', 'platform']);
const EXECUTOR_MODES = new Set(['human', 'agent', 'both']);
const STATUSES = new Set([
  'planned', 'ready', 'in_progress', 'waiting_input', 'waiting_review',
  'completed', 'failed', 'blocked', 'cancelled',
]);
const COMPLEXITIES = new Set(['low', 'medium', 'high']);
const PRIORITIES = new Set(['low', 'medium', 'high', '']);
const STATUS_ALIASES = {
  new: 'planned', todo: 'planned', pending: 'ready',
  active: 'in_progress', running: 'in_progress', executing: 'in_progress',
  pending_review: 'waiting_review', pending_human_review: 'waiting_review',
  paused: 'waiting_input', closed: 'completed', resolved: 'completed',
  done: 'completed', complete: 'completed', canceled: 'cancelled', superseded: 'cancelled',
};

function ensureArray(value) { return Array.isArray(value) ? value : []; }
function textOr(value, fallback = '') {
  const v = value === null || value === undefined ? '' : String(value).trim();
  return v || fallback;
}
// Tasks the old local Agent Runtime planned or ran (retired 2026-12-08): nothing will ever
// pick them up again, so an open one reads as cancelled instead of «Agente a trabalhar» forever.
const RUNTIME_RETIRED_AT = '2026-12-08';
function fromRetiredRuntime(src) {
  return normalizeOrigin(src.origin) === 'agent' && Boolean(textOr(src.agentRequestId))
    && textOr(src.createdAt) !== '' && textOr(src.createdAt) < RUNTIME_RETIRED_AT
    && !['completed', 'cancelled'].includes(textOr(src.status).toLowerCase());
}
function normalizeStatus(raw) {
  const value = textOr(raw, 'planned').toLowerCase();
  return STATUSES.has(value) ? value : (STATUS_ALIASES[value] || 'planned');
}
function normalizeOrigin(raw) {
  const value = textOr(raw, 'human').toLowerCase();
  return ORIGINS.has(value) ? value : 'human';
}
function normalizeExecutorMode(raw, origin = 'human') {
  const value = textOr(raw).toLowerCase();
  return EXECUTOR_MODES.has(value) ? value : (origin === 'agent' ? 'agent' : 'human');
}
function normalizeComplexity(raw) {
  const value = textOr(raw).toLowerCase();
  return COMPLEXITIES.has(value) ? value : '';
}
function normalizePriority(raw) {
  const value = textOr(raw).toLowerCase();
  return PRIORITIES.has(value) ? value : '';
}
const DECISION_STATUSES = new Set(['proposed', 'accepted', 'rejected']);

/**
 * A decision recorded on a task: something changed, it affects something else, and this
 * is what the persona proposes doing about it.
 *
 * It rides on an ordinary update rather than living in a table of its own, so it appears
 * in the same feed, in the same order, next to everything else that happened to this
 * task. A decision nobody sees is not a decision.
 */
function normalizeDecision(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const proposal = textOr(raw.proposal);
  // A decision with nothing proposed decides nothing; it is a note.
  if (!proposal) return null;
  const status = textOr(raw.status, 'proposed');
  return {
    // What moved.
    artifact: textOr(raw.artifact),
    // What is no longer necessarily true because of it.
    affects: ensureArray(raw.affects).map((entry) => textOr(entry)).filter(Boolean),
    proposal,
    rationale: textOr(raw.rationale),
    // Whether the change that triggered this came from a person or from an agent.
    changedBy: raw.changedBy === 'human' ? 'human' : 'agent',
    status: DECISION_STATUSES.has(status) ? status : 'proposed',
    decidedBy: textOr(raw.decidedBy),
    decidedAt: textOr(raw.decidedAt),
    // The kind the AI gave it (fosa ch19 p.304), and the ADR it became, when it became one.
    kind: textOr(raw.kind),
    adr: textOr(raw.adr),
    // Who has to look at it (lib/escolhas.js), the same choice in plain words, and what the person wanted instead.
    precisa: textOr(raw.precisa),
    simples: textOr(raw.simples).slice(0, 400),
    motivo: textOr(raw.motivo).slice(0, 1000),
    ...(raw.security === true ? { security: true } : {}),
    // A person let this task build code before the project was ready (the gate, plan I6).
    gateOverride: raw.gateOverride === true,
  };
}

/** What Claude asked about this task and what a person answered, oldest first. */
function normalizeQuestions(raw) {
  return ensureArray(raw).map((entry) => ({
    question: textOr(entry?.question), options: ensureArray(entry?.options).map((option) => String(option || '').trim().slice(0, 400)).filter(Boolean).slice(0, 6), recommended: Math.max(0, Math.round(Number(entry?.recommended) || 0)), reason: textOr(entry?.reason), askedAt: textOr(entry?.askedAt), answer: textOr(entry?.answer), answeredAt: textOr(entry?.answeredAt), answeredBy: textOr(entry?.answeredBy),
  })).filter((entry) => entry.question).slice(-20);
}

/** The Claude sessions the platform opened for this task, oldest first (lib/claude-sessions.js). */
const RUN_REASONS = new Set(['start', 'revise', 'answer', 'continue']);
function normalizeRuns(raw) {
  return ensureArray(raw).map((entry) => ({
    at: textOr(entry?.at), reason: RUN_REASONS.has(entry?.reason) ? entry.reason : 'start', sessionId: textOr(entry?.sessionId), url: /^https:\/\/claude\.ai\//.test(textOr(entry?.url)) ? textOr(entry.url) : '', startedAt: textOr(entry?.startedAt), endedAt: textOr(entry?.endedAt), error: textOr(entry?.error).slice(0, 400),
    // Stopped by a person who means to go on: the next one continues the same conversation.
    ...(entry?.paused === true ? { paused: true } : {}),
    // Where it ran (cloud or the server) and, on the server, what it cost.
    mode: entry?.mode === 'local' ? 'local' : 'cloud', costUsd: Number(entry?.costUsd) || 0,
    // The server's RAM peak (docker stats) and the yourlab skills version it ran with: compared in the plans' step 5.
    ramMb: Number(entry?.ramMb) || 0, skills: textOr(entry?.skills),
    // On the server, how it was set to run (lib/claude-sessions.js runOf): model, effort, turns, minutes.
    ...(entry?.settings && typeof entry.settings === 'object' ? { settings: { model: textOr(entry.settings.model).slice(0, 40), effort: textOr(entry.settings.effort).slice(0, 10), turns: Number(entry.settings.turns) || 0, minutes: Number(entry.settings.minutes) || 0 } } : {}),
    // Which yourlab skills the run had, loaded, and lacked for what it wrote (docs/claude-skills-runtime-plan.md).
    skillsAvailable: ensureArray(entry?.skillsAvailable).map((name) => textOr(name)).filter(Boolean).slice(0, 20),
    skillsUsed: ensureArray(entry?.skillsUsed).map((name) => textOr(name)).filter(Boolean).slice(0, 20),
    skillsVia: ensureArray(entry?.skillsVia).map((name) => textOr(name)).filter(Boolean).slice(0, 5),
    skillsMissing: ensureArray(entry?.skillsMissing).map((name) => textOr(name)).filter(Boolean).slice(0, 20),
    // What Claude said it was doing (registar_progresso, the server's stream), the last 30.
    lastActivityAt: textOr(entry?.lastActivityAt),
    progress: ensureArray(entry?.progress).map((step) => ({ at: textOr(step?.at), step: textOr(step?.step).slice(0, 80), note: textOr(step?.note).slice(0, 300) })).filter((step) => step.at && step.step).slice(-30),
  })).filter((entry) => entry.at).slice(-20);
}

const CHANGE_STATUSES = new Set(['open', 'merged', 'rejected']);
/**
 * The task's Change (lib/changes.js): the branch the AI's work is on, its rounds, its PR, and
 * where it ended. Null when the task never had one.
 */
function normalizeChange(raw) {
  if (!raw || typeof raw !== 'object' || !textOr(raw.branch)) return null;
  const pr = raw.pr && Number(raw.pr.number) ? { number: Number(raw.pr.number), url: textOr(raw.pr.url) } : null;
  return {
    branch: textOr(raw.branch),
    base: textOr(raw.base, 'main'),
    baseSha: textOr(raw.baseSha),
    headSha: textOr(raw.headSha),
    source: textOr(raw.source),
    origin: ['deepinfra', 'mcp', 'branch'].includes(raw.origin) ? raw.origin : 'deepinfra',
    adopted: raw.adopted === true,
    round: Math.max(1, Number(raw.round) || 1),
    paths: ensureArray(raw.paths).map((entry) => textOr(entry)).filter(Boolean).slice(0, 200),
    pr,
    status: CHANGE_STATUSES.has(raw.status) ? raw.status : 'open',
    reason: textOr(raw.reason),
    // What the person asked to change, until the next round answers it («Pedir alteração»).
    request: textOr(raw.request),
    // What the diff cannot show, from concluir_tarefa: the tests run, and why no artefact changed.
    record: raw.record && typeof raw.record === 'object'
      ? { tests: ensureArray(raw.record.tests).map((entry) => textOr(entry)).filter(Boolean).slice(0, 12), noArtefacts: textOr(raw.record.noArtefacts) }
      : null,
    // The last «Juntar» the repository refused, and how many times the AI was asked to unblock it.
    tentativa: raw.tentativa && textOr(raw.tentativa.kind)
      ? { kind: textOr(raw.tentativa.kind), message: textOr(raw.tentativa.message).slice(0, 600), files: ensureArray(raw.tentativa.files).map((entry) => textOr(entry)).filter(Boolean).slice(0, 40), sha: textOr(raw.tentativa.sha), at: textOr(raw.tentativa.at) }
      : null,
    desbloqueios: Math.max(0, Number(raw.desbloqueios) || 0),
    costUsd: Number(raw.costUsd) || 0,
    openedAt: textOr(raw.openedAt),
    roundAt: textOr(raw.roundAt),
    // Where each round left the branch, so two of them can be put side by side.
    rounds: ensureArray(raw.rounds).filter((r) => Number(r?.round) && /^[0-9a-f]{7,40}$/.test(r?.sha || '')).map((r) => ({ round: Number(r.round), sha: r.sha, at: textOr(r.at), asked: textOr(r.asked).slice(0, 600) })).slice(-20),
    updatedAt: textOr(raw.updatedAt),
    closedAt: textOr(raw.closedAt),
    closedBy: textOr(raw.closedBy),
    mergedSha: textOr(raw.mergedSha),
  };
}

function normalizeUpdate(raw, options = {}) {
  const decision = normalizeDecision(raw?.decision);
  // A decision always reads as its proposal when no separate body was written, so the
  // timeline never shows an empty entry.
  const bodyMarkdown = textOr(raw?.bodyMarkdown || raw?.body) || (decision ? decision.proposal : '');
  if (!bodyMarkdown) return null;
  const now = options.nowIso ? options.nowIso() : new Date().toISOString();
  const actor = textOr(options.actorUserId);
  return {
    id: textOr(raw?.id, `wup_${crypto.randomUUID()}`), bodyMarkdown,
    kind: decision ? 'decision' : 'note',
    ...(decision ? { decision } : {}),
    createdAt: textOr(raw?.createdAt, now), updatedAt: textOr(raw?.updatedAt, now),
    createdBy: textOr(raw?.createdBy, actor), updatedBy: textOr(raw?.updatedBy, actor),
  };
}
function normalizeUpdates(list, options = {}) {
  return ensureArray(list).map((entry) => normalizeUpdate(entry, options)).filter(Boolean);
}
function normalizeExternalRefs(raw) {
  return ensureArray(raw).map((ref) => {
    const source = textOr(ref?.source);
    if (!source) return null;
    return { source, planId: textOr(ref?.planId), taskId: textOr(ref?.taskId), jobId: textOr(ref?.jobId), promptRunId: textOr(ref?.promptRunId) };
  }).filter(Boolean);
}
function normalizeSourceRefs(raw, requirementIds = []) {
  const refs = ensureArray(raw).map((ref) => {
    const type = textOr(ref?.type || ref?.source).toLowerCase();
    const id = textOr(ref?.id || ref?.taskId || ref?.jobId || ref?.planId);
    if (!type || !id) return null;
    return { type, id, label: textOr(ref?.label), relation: textOr(ref?.relation, 'origin') };
  }).filter(Boolean);
  ensureArray(requirementIds).map(String).filter(Boolean).forEach((id) => {
    if (!refs.some((ref) => ref.type === 'requirement' && ref.id === id)) refs.push({ type: 'requirement', id, label: '', relation: 'origin' });
  });
  const seen = new Set();
  return refs.filter((ref) => {
    const key = `${ref.type}:${ref.id}:${ref.relation}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function normalizeDependencyIds(raw) {
  return [...new Set(ensureArray(raw).map(String).map((value) => value.trim()).filter(Boolean))];
}
function normalizeExpectedOutputs(raw) {
  return ensureArray(raw).map((entry, index) => {
    const src = entry && typeof entry === 'object' ? entry : { label: entry };
    const label = textOr(src.label || src.title || src.kind, `Resultado ${index + 1}`);
    return {
      id: textOr(src.id, `out_${crypto.randomUUID()}`),
      kind: textOr(src.kind || src.type, 'artifact'), label,
      schemaVersion: textOr(src.schemaVersion), targetType: textOr(src.targetType),
      targetId: textOr(src.targetId), applyMode: textOr(src.applyMode, 'review'),
      required: src.required !== false, status: textOr(src.status, 'expected'),
      artifactId: textOr(src.artifactId), summaryMarkdown: textOr(src.summaryMarkdown),
    };
  });
}
function normalizeExecutionPackage(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  if (!Object.keys(src).length) return null;
  return {
    version: Math.max(1, Number(src.version) || 1),
    objective: textOr(src.objective), instructions: textOr(src.instructions || src.prompt),
    contextMarkdown: textOr(src.contextMarkdown), outputFormat: textOr(src.outputFormat || src.outputSchema),
    acceptanceCriteriaMarkdown: textOr(src.acceptanceCriteriaMarkdown),
    createdAt: textOr(src.createdAt), createdBy: textOr(src.createdBy),
    fingerprint: textOr(src.fingerprint), previousFingerprint: textOr(src.previousFingerprint),
    previousTaskId: textOr(src.previousTaskId), promptDiff: textOr(src.promptDiff),
  };
}
function normalizeAttempt(raw, options = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const now = options.nowIso ? options.nowIso() : new Date().toISOString();
  return {
    id: textOr(src.id, `attempt_${crypto.randomUUID()}`),
    number: Math.max(1, Number(src.number) || 1), source: textOr(src.source, 'runtime'),
    status: textOr(src.status, 'planned'), agentJobId: textOr(src.agentJobId),
    promptRunId: textOr(src.promptRunId), submittedBy: textOr(src.submittedBy),
    feedbackMarkdown: textOr(src.feedbackMarkdown),
    rawOutput: src.rawOutput === null || src.rawOutput === undefined ? '' : String(src.rawOutput),
    resultSummaryMarkdown: textOr(src.resultSummaryMarkdown),
    createdAt: textOr(src.createdAt, now), startedAt: textOr(src.startedAt),
    completedAt: textOr(src.completedAt), updatedAt: textOr(src.updatedAt, now),
    connectionState: textOr(src.connectionState), selectedAgentId: textOr(src.selectedAgentId),
    contextSnapshotHash: textOr(src.contextSnapshotHash), packageVersion: Math.max(1, Number(src.packageVersion) || 1),
    idempotencyKey: textOr(src.idempotencyKey), requiredSkills: normalizeStringList(src.requiredSkills),
    requiredMcpTools: normalizeStringList(src.requiredMcpTools), executionSettings: normalizeExecutionSettings(src.executionSettings),
  };
}
function normalizeTaskActivity(raw, options = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const message = textOr(src.message || src.summary);
  if (!message) return null;
  const now = options.nowIso ? options.nowIso() : new Date().toISOString();
  return {
    id: textOr(src.id, `tevt_${crypto.randomUUID()}`), type: textOr(src.type, 'update'),
    message, actorType: textOr(src.actorType, 'human'), actorId: textOr(src.actorId),
    visibility: textOr(src.visibility, 'project'), createdAt: textOr(src.createdAt, now),
    metadata: src.metadata && typeof src.metadata === 'object' ? src.metadata : {},
  };
}
function normalizeStringList(raw) {
  return [...new Set(ensureArray(raw).map(String).map((entry) => entry.trim()).filter(Boolean))];
}
function normalizeLimitPolicy(raw, defaults = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const mode = src.mode === 'limited' ? 'limited' : (src.mode === 'unlimited' ? 'unlimited' : defaults.mode || 'unlimited');
  const maxTokens = Math.max(0, Number(src.maxTokens ?? defaults.maxTokens) || 0);
  return { mode, ...(mode === 'limited' ? { maxTokens } : {}) };
}
function normalizeExecutionSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const legacyTokenMode = src.tokenBudgetMode === 'limited' ? 'limited' : 'unlimited';
  const tokenPolicy = {
    local: normalizeLimitPolicy(src.tokenPolicy?.local, {
      mode: legacyTokenMode,
      maxTokens: src.maxTokens,
    }),
    external: normalizeLimitPolicy(src.tokenPolicy?.external, {
      mode: src.externalTokenBudgetMode === 'unlimited' ? 'unlimited' : 'limited',
      maxTokens: src.externalMaxTokens || src.maxTokens || 120000,
    }),
  };
  const maxWallClockMinutes = Math.max(
    0,
    Number(src.timePolicy?.maxWallClockMinutes ?? src.maxWallClockMinutes) || 0
  );
  const timeLimitEnforced = (
    src.timePolicy?.enforced === true || src.timeLimitEnabled === true
  ) && maxWallClockMinutes > 0;
  const timeMode = timeLimitEnforced ? 'limited' : 'unlimited';
  const planningWaveSize = Math.max(1, Number(src.planningWaveSize || src.maxSubtasks) || 8);
  const checkpointIntervalSeconds = Math.max(
    10,
    Math.min(3600, Number(src.checkpointPolicy?.intervalSeconds ?? src.checkpointIntervalSeconds) || 30)
  );
  const maxCost = Math.max(0, Number(src.costPolicy?.maxCost ?? src.maxCost) || 0);
  return {
    schemaVersion: 2,
    version: Math.max(1, Number(src.version) || 1), agentId: textOr(src.agentId),
    modelProfileId: textOr(src.modelProfileId, 'medium'),
    // The engine routing chose for this run. Empty means nothing chose, and the runtime
    // falls back to its own tier table — which is a different, weaker guarantee, so the
    // two are not the same value and this one is not derived from the profile.
    llmOptionId: textOr(src.llmOptionId),
    targetInputTokens: Math.max(0, Number(src.targetInputTokens) || 0),
    targetOutputTokens: Math.max(0, Number(src.targetOutputTokens) || 0),
    tokenPolicy,
    tokenBudgetMode: tokenPolicy.local.mode === 'limited' ? 'limited' : 'auto',
    externalTokenBudgetMode: tokenPolicy.external.mode,
    externalMaxTokens: tokenPolicy.external.mode === 'limited' ? tokenPolicy.external.maxTokens : 0,
    costPolicy: {
      mode: src.costPolicy?.mode === 'limited' || maxCost > 0 ? 'limited' : 'unlimited',
      maxCost,
      // Agent spend is USD: model pricing is quoted USD per 1M tokens, and this cap is
      // compared against the Execução's `maxCostUsd`. The commercial side of the
      // business is euros and stays euros — this field is not that.
      currency: textOr(src.costPolicy?.currency, 'USD'),
      onLimit: 'checkpoint_pause',
    },
    timePolicy: {
      mode: timeMode,
      enforced: timeLimitEnforced,
      ...(timeMode === 'limited' ? { maxWallClockMinutes } : {}),
      onLimit: 'best_effort_review',
    },
    checkpointPolicy: {
      intervalSeconds: checkpointIntervalSeconds,
      onStep: src.checkpointPolicy?.onStep !== false,
      beforeSideEffect: src.checkpointPolicy?.beforeSideEffect !== false,
    },
    resumePolicy: {
      autoOnRestart: src.resumePolicy?.autoOnRestart !== false,
      autoOnReconnect: src.resumePolicy?.autoOnReconnect !== false,
      autoAfterWindow: src.resumePolicy?.autoAfterWindow === true,
      requireApprovalForRisk: src.resumePolicy?.requireApprovalForRisk !== false,
    },
    reviewPolicy: {
      subtask: src.reviewPolicy?.subtask === 'blocking' || src.pauseForSubtaskReview === true
        ? 'blocking'
        : 'non_blocking',
      parent: 'required',
    },
    pauseForSubtaskReview: src.reviewPolicy?.subtask === 'blocking'
      || src.pauseForSubtaskReview === true,
    goalPolicy: {
      checkEverySteps: Math.max(1, Math.min(10, Number(src.goalPolicy?.checkEverySteps || src.goalCheckInterval) || 3)),
      maxNoProgressIterations: Math.max(1, Math.min(20, Number(src.goalPolicy?.maxNoProgressIterations) || 3)),
      stopWhenAcceptanceSatisfied: src.goalPolicy?.stopWhenAcceptanceSatisfied !== false,
    },
    // The same table as `ROLE_MODEL_PROFILES`, and it used to be written out again
    // here — two copies of one mapping, free to drift apart. Imported now, so routing
    // and the dispatch payload can only ever say the same thing.
    providerRouting: src.providerRouting && typeof src.providerRouting === 'object'
      ? src.providerRouting
      : { ...ROLE_MODEL_PROFILES },
    planningWaveSize,
    maxTotalSteps: Math.max(0, Number(src.maxTotalSteps) || 0),
    goalCheckInterval: Math.max(1, Math.min(10, Number(src.goalCheckInterval) || 3)),
    maxTokens: tokenPolicy.local.mode === 'limited' ? tokenPolicy.local.maxTokens : 0,
    maxWallClockMinutes: timeMode === 'limited' ? maxWallClockMinutes : 0,
    timeLimitEnabled: timeLimitEnforced,
    maxSubtasks: planningWaveSize,
    enableWebSearch: src.enableWebSearch !== false,
    allowedMcpTools: normalizeStringList(src.allowedMcpTools),
  };
}
function stableKeysForWorkItem(item) {
  if (!item) return [];
  // A regenerated item gets a fresh uuid, so an id-only key lets a deleted item come
  // back on the next regeneration. `stableTaskKey` is what survives that — but its
  // values ('step_1', 'framing') are only unique *within* a plan or an epic, so it is
  // scoped before use. Unscoped it would tombstone every 'step_1' in the project.
  const scope = textOr(item.parentTaskId) || textOr(item.epicId);
  const stable = textOr(item.stableTaskKey);
  return [...new Set([
    item.id ? `work_item:${item.id}` : '',
    scope && stable ? `stable:${scope}:${stable}` : '',
    ...ensureArray(item.sourceRefs).map((ref) => `source:${sourceRefKey(ref)}`),
    ...ensureArray(item.externalRefs).map((ref) => `external:${externalRefKey(ref)}`),
  ].filter((key) => key && !key.endsWith(':')))];
}
function normalizeWorkItemTombstone(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const keys = normalizeStringList(src.keys);
  if (!keys.length) return null;
  return {
    id: textOr(src.id, `wtomb_${crypto.randomUUID()}`),
    workItemId: textOr(src.workItemId),
    keys,
    title: textOr(src.title),
    deletedAt: textOr(src.deletedAt, new Date().toISOString()),
    deletedBy: textOr(src.deletedBy),
    reason: textOr(src.reason),
  };
}
function getWorkItemTombstones(project) {
  return ensureArray(project?.workItemTombstones)
    .map(normalizeWorkItemTombstone)
    .filter(Boolean);
}
function isWorkItemTombstoned(project, item) {
  const keys = new Set(stableKeysForWorkItem(item));
  return keys.size > 0 && getWorkItemTombstones(project)
    .some((tombstone) => tombstone.keys.some((key) => keys.has(key)));
}
function addWorkItemTombstone(project, item, options = {}) {
  const tombstone = normalizeWorkItemTombstone({
    workItemId: item?.id,
    keys: stableKeysForWorkItem(item),
    title: item?.title,
    deletedAt: options.deletedAt,
    deletedBy: options.deletedBy,
    reason: options.reason,
  });
  if (!tombstone) return null;
  const current = getWorkItemTombstones(project)
    .filter((entry) => !entry.keys.some((key) => tombstone.keys.includes(key)));
  project.workItemTombstones = [tombstone, ...current].slice(0, 5000);
  return tombstone;
}
function restoreWorkItemTombstone(project, tombstoneId) {
  const before = getWorkItemTombstones(project);
  const restored = before.find((entry) => entry.id === tombstoneId) || null;
  project.workItemTombstones = before.filter((entry) => entry.id !== tombstoneId);
  return restored;
}
function syncDenormalizedAgentFields(item) {
  const planRef = ensureArray(item.externalRefs).find((ref) => ref.source === 'execution_plan');
  const jobRef = ensureArray(item.externalRefs).find((ref) => ref.source === 'agent_job');
  if (planRef) {
    item.executionPlanId = planRef.planId || item.executionPlanId || '';
    item.executionPlanTaskId = planRef.taskId || item.executionPlanTaskId || '';
  }
  if (jobRef) item.agentJobId = jobRef.jobId || item.agentJobId || '';
  return item;
}
function normalizeWorkItem(raw, options = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const actor = textOr(options.actorUserId);
  const now = options.nowIso ? options.nowIso() : new Date().toISOString();
  const origin = normalizeOrigin(src.origin);
  const linkedRequirementIds = ensureArray(src.linkedRequirementIds).map(String).filter(Boolean);
  const externalRefs = normalizeExternalRefs(src.externalRefs);
  const legacyRefs = externalRefs.map((ref) => {
    if (ref.source === 'execution_plan' && ref.planId && ref.taskId) return { type: 'execution_plan_task', id: `${ref.planId}:${ref.taskId}` };
    if (ref.source === 'agent_job' && ref.jobId) return { type: 'agent_job', id: ref.jobId };
    return null;
  }).filter(Boolean);
  const item = syncDenormalizedAgentFields({
    id: textOr(src.id, `witem_${crypto.randomUUID()}`), origin,
    executorMode: normalizeExecutorMode(src.executorMode, origin),
    title: textOr(src.title), descriptionMarkdown: textOr(src.descriptionMarkdown || src.description),
    acceptanceCriteriaMarkdown: textOr(src.acceptanceCriteriaMarkdown), complexity: normalizeComplexity(src.complexity),
    status: fromRetiredRuntime(src) ? 'cancelled' : normalizeStatus(src.status), priority: normalizePriority(src.priority),
    assigneeUserId: textOr(src.assigneeUserId), approverUserId: textOr(src.approverUserId),
    agentId: textOr(src.agentId || src.agentType), deliveryStageId: textOr(src.deliveryStageId || src.stageId, UNCLASSIFIED_STAGE_ID),
    planPhaseId: textOr(src.planPhaseId || src.roadmapPhaseId), parentTaskId: textOr(src.parentTaskId),
    // Which Camada 2 slice this belongs to. A coordination item carrying one is a
    // Feature (Camada 3); its children are the tasks (Camada 4).
    epicId: textOr(src.epicId),
    taskRole: ['coordination', 'execution'].includes(textOr(src.taskRole)) ? textOr(src.taskRole) : 'execution',
    stableTaskKey: textOr(src.stableTaskKey), previousTaskId: textOr(src.previousTaskId),
    requiredSkills: normalizeStringList(src.requiredSkills), requiredMcpTools: normalizeStringList(src.requiredMcpTools),
    executionSettings: normalizeExecutionSettings(src.executionSettings),
    linkedRequirementIds, sourceRefs: normalizeSourceRefs([...ensureArray(src.sourceRefs), ...legacyRefs], linkedRequirementIds),
    clientVisible: src.clientVisible === true, scheduledStart: textOr(src.scheduledStart), scheduledEnd: textOr(src.scheduledEnd),
    dependencyTaskIds: normalizeDependencyIds(src.dependencyTaskIds || src.dependsOn),
    agentRequestId: textOr(src.agentRequestId), reviewRequired: src.reviewRequired === true,
    // In the pile a person sends to Claude Code (the MCP's fila_claude).
    forClaude: src.forClaude === true,
    expectedOutputs: normalizeExpectedOutputs(src.expectedOutputs),
    executionPackage: normalizeExecutionPackage(src.executionPackage),
    attempts: ensureArray(src.attempts).map((attempt) => normalizeAttempt(attempt, options)),
    taskActivity: ensureArray(src.taskActivity).map((event) => normalizeTaskActivity(event, options)).filter(Boolean).slice(-300),
    currentAction: textOr(src.currentAction), lastMilestone: textOr(src.lastMilestone),
    nextTaskId: textOr(src.nextTaskId), outputArtifactRefs: normalizeSourceRefs(src.outputArtifactRefs),
    progressCurrent: Math.max(0, Number(src.progressCurrent ?? src.completedSubtasks) || 0),
    progressTotal: Math.max(0, Number(src.progressTotal ?? src.totalSubtasks) || 0),
    externalRefs, agentType: textOr(src.agentType), executionPlanId: textOr(src.executionPlanId),
    // Repository write scope for code-writing agents: which module this task owns and
    // the paths it may touch. Without these a scoped agent is refused the commit.
    moduleName: textOr(src.moduleName || src.module),
    // Why this task exists when it is a reconciliation: what moved, what that puts in
    // doubt, and the policy rule. Carried so the persona is briefed with it, and so the
    // task can still explain itself long after the run.
    reconcile: src.reconcile && typeof src.reconcile === 'object' ? {
      artifact: textOr(src.reconcile.artifact),
      sourceArtifact: textOr(src.reconcile.sourceArtifact),
      direction: textOr(src.reconcile.direction),
      rule: textOr(src.reconcile.rule),
    } : null,
    repositoryPaths: [...new Set(ensureArray(src.repositoryPaths)
      .map((entry) => textOr(entry))
      .filter(Boolean))],
    executionPlanTaskId: textOr(src.executionPlanTaskId), agentJobId: textOr(src.agentJobId), promptRunId: textOr(src.promptRunId),
    agentStatus: textOr(src.agentStatus), resultSummaryMarkdown: textOr(src.resultSummaryMarkdown),
    automationRuleId: textOr(src.automationRuleId), updates: normalizeUpdates(src.updates, options),
    change: normalizeChange(src.change),
    questions: normalizeQuestions(src.questions),
    runs: normalizeRuns(src.runs),
    // What the AI calls for this task cost, summed (plan I8).
    aiCostUsd: Math.max(0, Number(src.aiCostUsd) || 0),
    createdAt: textOr(src.createdAt, now), updatedAt: textOr(src.updatedAt, now),
    createdBy: textOr(src.createdBy, actor), updatedBy: textOr(src.updatedBy, actor),
  });
  if (options.project?.requirements?.length) {
    const valid = new Set(ensureArray(options.project.requirements).map((entry) => String(entry.id)));
    item.linkedRequirementIds = item.linkedRequirementIds.filter((id) => valid.has(id));
  }
  return item;
}
function isTerminalStatus(status) { return ['completed', 'cancelled'].includes(normalizeStatus(status)); }

const RUNNING_AGENT_STATUSES = new Set([
  'dispatching', 'queued', 'claimed', 'running', 'planning', 'researching',
  'executing', 'verifying', 'replanning', 'goal_setting', 'goal_check', 'self_review',
  'pausing', 'cancel_requested', 'reconnecting',
]);

const PAUSED_AGENT_STATUSES = new Set([
  'paused', 'waiting_input', 'budget_exhausted', 'connection_lost',
]);

const REVIEW_AGENT_STATUSES = new Set([
  'waiting_review', 'pending_human_review',
]);

/**
 * What a task shows as its state. The task's own status wins: it is what a person, the
 * platform or «Resolver com IA» last set. The old runtime's agentStatus is read only
 * while the task itself says nothing more (planned or ready) — never over a closed,
 * failed or reviewed task, or a long-retired «failed» would stay on it forever.
 */
function executionStatusChip(item, agentExecution = null) {
  const raw = textOr(agentExecution?.status || item?.agentStatus).toLowerCase();
  const status = normalizeStatus(item?.status);
  const chip = ({ label, tone }) => ({ label, tone });
  if (!['ready', 'planned'].includes(status) || item?.forClaude) return chip(taskState.stateOf({ ...item, status }));
  if (REVIEW_AGENT_STATUSES.has(raw)) return chip(taskState.stateOf({ status: 'waiting_review' }));
  if (PAUSED_AGENT_STATUSES.has(raw)) return { label: 'Em pausa', tone: 'paused' };
  if (RUNNING_AGENT_STATUSES.has(raw)) return chip(taskState.stateOf({ status: 'in_progress' }));
  if (raw === 'failed' || raw === 'blocked') return chip(taskState.stateOf({ status: raw }));
  return chip(taskState.stateOf({ ...item, status }));
}

function buildOrchestrationProjection(item, context = {}) {
  const children = ensureArray(context.children);
  const agentRequest = context.agentRequest || null;
  const agentExecution = context.agentExecution || null;
  const runtimeReachable = context.runtimeReachable !== false;
  const runtimeBlockingReason = textOr(context.runtimeBlockingReason);
  const isCoordination = item?.taskRole === 'coordination';
  const isAgentSurface = isCoordination
    || item?.origin === 'agent'
    || item?.executorMode === 'agent'
    || item?.executorMode === 'both';
  const settings = normalizeExecutionSettings(item?.executionSettings || {});
  const statusChip = executionStatusChip(item, agentExecution);
  const currentRunId = textOr(agentExecution?.runId, item?.agentJobId, item?.promptRunId);
  const rawAgentStatus = textOr(agentExecution?.status || item?.agentStatus).toLowerCase();
  const promotesToParent = Boolean(
    !isCoordination
    && item?.parentTaskId
    && settings.reviewPolicy?.subtask !== 'blocking',
  );
  const scope = isCoordination || promotesToParent ? 'tree' : 'task';

  const base = {
    availableAction: 'none',
    label: '',
    blockingReason: null,
    targetWorkItemId: item?.id || '',
    currentRunId,
    respectsPauseForSubtaskReview: settings.pauseForSubtaskReview === true,
    statusChip,
    scope,
  };

  if (!item?.id || !isAgentSurface) return base;

  if (!runtimeReachable) {
    return {
      ...base,
      blockingReason: runtimeBlockingReason || 'Agent Runtime indisponível.',
    };
  }

  if (['awaiting_approval', 'revision_requested'].includes(textOr(agentRequest?.status))) {
    return {
      ...base,
      availableAction: 'approve_plan',
      label: 'Rever e aprovar plano',
      targetWorkItemId: item.id,
    };
  }

  const status = normalizeStatus(item.status);
  if (isTerminalStatus(status)) return base;

  if (
    REVIEW_AGENT_STATUSES.has(rawAgentStatus)
    || status === 'waiting_review'
    || (isCoordination && children.some((child) => child.status === 'waiting_review'))
  ) {
    const reviewChild = children.find((child) => child.status === 'waiting_review');
    return {
      ...base,
      availableAction: 'review_results',
      label: 'Rever resultados',
      targetWorkItemId: reviewChild?.id || item.id,
    };
  }

  if (
    RUNNING_AGENT_STATUSES.has(rawAgentStatus)
    || (status === 'in_progress' && currentRunId)
  ) {
    return {
      ...base,
      availableAction: 'open_execution',
      label: 'Ver execução',
      targetWorkItemId: item.id,
    };
  }

  const needsResume = PAUSED_AGENT_STATUSES.has(rawAgentStatus)
    || ['waiting_input', 'failed', 'blocked'].includes(status)
    || ['failed', 'blocked', 'budget_exhausted', 'connection_lost', 'cancelled'].includes(rawAgentStatus);

  if (needsResume && currentRunId) {
    return {
      ...base,
      availableAction: 'resume',
      label: 'Retomar do checkpoint',
      targetWorkItemId: item.id,
    };
  }

  const hasReadyChild = children.some((child) => child.status === 'ready');
  const canStart = status === 'ready' || (isCoordination && hasReadyChild);

  if (canStart || (needsResume && !currentRunId)) {
    let label = 'Conectar agente';
    if (isCoordination) label = 'Conectar agente e executar plano';
    else if (promotesToParent || scope === 'tree') label = 'Executar plano completo';

    let blockingReason = null;
    if (isCoordination && !hasReadyChild && status !== 'ready') {
      blockingReason = 'Não existe uma subtarefa pronta. Reveja dependências ou resultados pendentes.';
    } else if (!isCoordination && status !== 'ready' && !needsResume) {
      blockingReason = 'A tarefa ainda não está pronta para execução.';
    }

    return {
      ...base,
      availableAction: blockingReason ? 'none' : 'connect_and_run',
      label: blockingReason ? '' : label,
      blockingReason,
      targetWorkItemId: item.id,
      scope,
    };
  }

  return {
    ...base,
    blockingReason: 'Nenhuma ação de execução disponível neste estado.',
  };
}
function deriveContainerStatus(children) {
  const list = ensureArray(children);
  if (!list.length || list.every((item) => item.status === 'planned')) return 'planned';
  if (list.some((item) => item.status === 'waiting_input')) return 'waiting_input';
  if (list.some((item) => item.status === 'waiting_review')) return 'waiting_review';
  if (list.some((item) => item.status === 'failed')) return 'failed';
  if (list.some((item) => item.status === 'blocked')) return 'blocked';
  if (list.every((item) => isTerminalStatus(item.status))) return list.some((item) => item.status === 'cancelled') ? 'cancelled' : 'completed';
  if (list.some((item) => item.status === 'in_progress' || isTerminalStatus(item.status))) return 'in_progress';
  return 'ready';
}
function executionDrivenStatus(item) {
  if (!item.agentJobId) return '';
  const status = textOr(item.agentStatus).toLowerCase();
  if (['paused', 'waiting_input', 'waiting_approval', 'budget_exhausted'].includes(status)) {
    return 'waiting_input';
  }
  if (['waiting_review', 'pending_human_review', 'self_review'].includes(status)) {
    return 'waiting_review';
  }
  if (['failed', 'blocked'].includes(status)) return 'failed';
  if (['cancelled', 'canceled'].includes(status)) return 'cancelled';
  if (
    ['dispatching', 'queued', 'claimed', 'running', 'planning', 'researching',
      'executing', 'verifying', 'replanning', 'goal_setting', 'goal_check']
      .includes(status)
  ) {
    return 'in_progress';
  }
  return '';
}
function deriveParentStatuses(items) {
  const list = ensureArray(items).map((item) => ({ ...item }));
  const children = new Map();
  list.forEach((item) => {
    if (!item.parentTaskId) return;
    if (!children.has(item.parentTaskId)) children.set(item.parentTaskId, []);
    children.get(item.parentTaskId).push(item);
  });
  // Deepest first. A parent is derived from its children's *derived* status, so at
  // three levels or more (Epic → Feature → Task) plain array order would compute the
  // grandparent from a child that has not been updated yet — the same input would then
  // settle on a different answer depending on how the list happened to be ordered.
  const byId = new Map(list.map((item) => [item.id, item]));
  const depthOf = (item) => {
    let depth = 0;
    let cursor = item;
    const seen = new Set();
    while (cursor?.parentTaskId && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      cursor = byId.get(cursor.parentTaskId);
      if (!cursor) break;
      depth += 1;
    }
    return depth;
  };
  [...list].sort((a, b) => depthOf(b) - depthOf(a)).forEach((item) => {
    const descendants = children.get(item.id) || [];
    if (item.executorMode === 'both' || descendants.length) {
      item.status = item.taskRole === 'coordination'
        ? deriveContainerStatus(descendants)
        : executionDrivenStatus(item) || deriveContainerStatus(descendants);
      item.childTaskCount = descendants.length;
      item.completedChildTaskCount = descendants.filter((child) => isTerminalStatus(child.status)).length;
    }
  });
  return list;
}
function normalizeWorkItems(list, options = {}) { return deriveParentStatuses(ensureArray(list).map((entry) => normalizeWorkItem(entry, options))); }
function getWorkItems(project) { return normalizeWorkItems(project?.workItems, { project }); }
function setWorkItems(project, items) {
  const next = normalizeWorkItems(items, { project });
  // The project's ETag and the server's payload cache key on updatedAt: a task change that
  // leaves it alone is served as «304 not modified» and every other page keeps the old task.
  if (JSON.stringify(next) !== JSON.stringify(project.workItems || [])) project.updatedAt = new Date().toISOString();
  project.workItems = next;
  return project.workItems;
}
function findWorkItem(project, id) { return getWorkItems(project).find((item) => item.id === id) || null; }
function sourceRefKey(ref) { return ref ? `${textOr(ref.type)}:${textOr(ref.id)}` : ''; }
function findBySourceRef(items, ref) {
  const key = sourceRefKey(ref);
  return key ? ensureArray(items).find((item) => ensureArray(item.sourceRefs).some((candidate) => sourceRefKey(candidate) === key)) || null : null;
}
function externalRefKey(ref) {
  if (!ref) return '';
  if (ref.source === 'execution_plan') return `execution_plan:${ref.planId}:${ref.taskId}`;
  if (ref.source === 'agent_job') return `agent_job:${ref.jobId}`;
  return `${ref.source}:${ref.planId || ''}:${ref.taskId || ''}:${ref.jobId || ''}`;
}
function findByExternalRef(items, ref) {
  const key = externalRefKey(ref);
  return key ? ensureArray(items).find((item) => ensureArray(item.externalRefs).some((candidate) => externalRefKey(candidate) === key)) || null : null;
}
function toSlimCard(item) {
  if (!item?.id) return null;
  const keys = ['id', 'origin', 'executorMode', 'title', 'status', 'complexity', 'priority', 'assigneeUserId', 'approverUserId', 'agentId', 'deliveryStageId', 'planPhaseId', 'parentTaskId', 'taskRole', 'stableTaskKey', 'clientVisible', 'scheduledStart', 'scheduledEnd', 'agentStatus', 'agentType', 'agentRequestId', 'reviewRequired', 'forClaude', 'currentAction', 'lastMilestone', 'nextTaskId', 'progressCurrent', 'progressTotal', 'updatedAt', 'childTaskCount', 'completedChildTaskCount'];
  const card = Object.fromEntries(keys.map((key) => [key, item[key] ?? '']));
  // Enough of the Change and the questions for the card's state (public/task-state.js).
  card.change = item.change ? { status: item.change.status, request: item.change.request, round: item.change.round } : null;
  card.runs = normalizeRuns(item.runs).slice(-1);
  // Sessions since it last delivered (public/nova/construcao.js): the card only carries the last one.
  card.quantasSessoes = normalizeRuns(item.runs).filter((run) => !run.paused && (!item.change?.roundAt || run.at > item.change.roundAt)).length;
  // The canvas box this task was asked from (public/nova/caixa-pedido.js).
  card.canvasBox = ensureArray(item.sourceRefs).find((ref) => ref.type === 'canvas')?.id || '';
  // The record of an AI call, not something to do: the pages leave it out.
  card.aiRun = ensureArray(item.sourceRefs).some((ref) => ref.type === 'ai_run' || ref.type === 'ai_step');
  card.askedByClaude = Boolean(taskState.openQuestion(item));
  card.linkedRequirementCount = ensureArray(item.linkedRequirementIds).length;
  card.dependencyTaskIds = normalizeDependencyIds(item.dependencyTaskIds);
  card.expectedOutputCount = ensureArray(item.expectedOutputs).length;
  card.requiresAttention = ['waiting_input', 'waiting_review', 'failed', 'blocked'].includes(item.status);
  return card;
}
const IMPACT_HEADING = '## Plano de impacto (IA · rever)';
/**
 * The impact plan the small model wrote after a save, as a section of the task: what else to
 * look at and why. A new plan replaces the last one; whatever the person wrote stays.
 */
function withImpactPlan(markdown, plan = {}) {
  const lines = [
    IMPACT_HEADING,
    plan.summary ? String(plan.summary) : '',
    (plan.artefacts || []).length ? `### Artefactos a rever\n${plan.artefacts.map((entry) => `- \`${entry.path}\` — ${entry.why}`).join('\n')}` : '',
    (plan.codeAreas || []).length ? `### Código a mudar\n${plan.codeAreas.map((entry) => `- ${entry.area} — ${entry.why}`).join('\n')}` : '',
    !(plan.artefacts || []).length && !(plan.codeAreas || []).length ? 'Nada mais parece afectado.' : '',
  ].filter(Boolean).join('\n\n');
  const text = String(markdown || '');
  const at = text.indexOf(IMPACT_HEADING);
  if (at < 0) return `${text.replace(/\s*$/, '')}${text.trim() ? '\n\n' : ''}${lines}\n`;
  // The section runs to the next heading of the same level (or the end).
  const next = text.slice(at + IMPACT_HEADING.length).search(/\n## /);
  const end = next < 0 ? text.length : at + IMPACT_HEADING.length + next;
  return `${text.slice(0, at)}${lines}${text.slice(end).replace(/^\s*/, next < 0 ? '\n' : '\n\n')}`;
}

/** Claude Code's pile: tasks a person queued that are still to do (not in review, not closed). */
function claudeQueue(items) {
  // A task with a session of its own is being done: another Claude does not take it too.
  return ensureArray(items).filter((item) => item?.forClaude && !taskState.activeRun(item) && ['planned', 'ready', 'in_progress', 'failed'].includes(item.status));
}
function toSlimCards(items) { return ensureArray(items).map(toSlimCard).filter(Boolean); }
function computeMetaCounts(items) {
  const list = ensureArray(items);
  return {
    total: list.length,
    open: list.filter((item) => !isTerminalStatus(item.status)).length,
    attention: list.filter((item) => ['waiting_input', 'waiting_review', 'failed', 'blocked'].includes(item.status)).length,
    waitingReview: list.filter((item) => item.status === 'waiting_review').length,
    inProgress: list.filter((item) => item.status === 'in_progress').length,
    human: list.filter((item) => item.executorMode === 'human').length,
    agent: list.filter((item) => item.executorMode === 'agent').length,
    both: list.filter((item) => item.executorMode === 'both').length,
  };
}
function validateWorkItemForCreate(body) {
  const missing = [];
  if (!textOr(body?.title)) missing.push('title');
  if (!textOr(body?.descriptionMarkdown || body?.description)) missing.push('descriptionMarkdown');
  if (!normalizeComplexity(body?.complexity)) missing.push('complexity');
  if (!textOr(body?.deliveryStageId || body?.stageId)) missing.push('deliveryStageId');
  if (missing.length) throw new Error(`Campos obrigatorios em falta: ${missing.join(', ')}.`);
}
/** Set only by their own routes (lib/workspace-routes.js): the queue, the Change, the questions and the sessions. */
const CLAUDE_FIELDS = ['forClaude', 'change', 'questions', 'runs'];
const withoutClaudeFields = (item) => Object.fromEntries(Object.entries(item || {}).filter(([key]) => !CLAUDE_FIELDS.includes(key)));
function validateWorkItemForUpdate(patch, existing) {
  const merged = { ...existing, ...withoutClaudeFields(patch) };
  if (!textOr(merged.title)) throw new Error('O titulo nao pode estar vazio.');
  if (!textOr(merged.descriptionMarkdown)) throw new Error('A descricao nao pode estar vazia.');
  if (!normalizeComplexity(merged.complexity)) throw new Error('A complexidade e obrigatoria.');
  if (!textOr(merged.deliveryStageId)) throw new Error('A etapa e obrigatoria.');
  if (patch?.origin !== undefined && normalizeOrigin(patch.origin) !== existing.origin) throw new Error('Nao e permitido alterar a origem da tarefa.');
  return merged;
}
function validateHierarchy(item, items) {
  if (!item.parentTaskId) return;
  if (item.parentTaskId === item.id) throw new Error('Uma tarefa nao pode ser subtarefa de si propria.');
  const byId = new Map(ensureArray(items).map((entry) => [entry.id, entry]));
  if (!byId.has(item.parentTaskId)) throw new Error('A tarefa-pai nao existe neste projecto.');
  const seen = new Set([item.id]);
  let cursor = byId.get(item.parentTaskId);
  while (cursor) {
    if (seen.has(cursor.id)) throw new Error('A hierarquia de tarefas nao pode conter ciclos.');
    seen.add(cursor.id);
    cursor = cursor.parentTaskId ? byId.get(cursor.parentTaskId) : null;
  }
}
function validateDependencies(item, items) {
  const byId = new Map(ensureArray(items).map((entry) => [entry.id, entry]));
  for (const dependencyId of normalizeDependencyIds(item.dependencyTaskIds)) {
    if (dependencyId === item.id) throw new Error('Uma tarefa nao pode depender de si propria.');
    if (!byId.has(dependencyId)) throw new Error('Uma dependencia da tarefa nao existe neste projecto.');
  }
  const visiting = new Set();
  const visited = new Set();
  function visit(id) {
    if (visiting.has(id)) throw new Error('As dependencias das tarefas nao podem conter ciclos.');
    if (visited.has(id)) return;
    visiting.add(id);
    const current = byId.get(id);
    normalizeDependencyIds(current?.dependencyTaskIds).forEach(visit);
    visiting.delete(id);
    visited.add(id);
  }
  visit(item.id);
}
function priorityRank(item) {
  const ranks = { waiting_input: 0, waiting_review: 1, failed: 2, blocked: 2, in_progress: 3, ready: 4, planned: 5, completed: 6, cancelled: 7 };
  if (!isTerminalStatus(item?.status) && ensureArray(item?.sourceRefs).some((ref) => ['review', 'approval'].includes(ref.type))) return 1;
  return ranks[normalizeStatus(item?.status)] ?? 5;
}
function sortPrioritized(items) {
  const priorities = { high: 0, medium: 1, low: 2, '': 3 };
  return [...ensureArray(items)].sort((a, b) => {
    const status = priorityRank(a) - priorityRank(b);
    if (status) return status;
    const priority = (priorities[a.priority] ?? 3) - (priorities[b.priority] ?? 3);
    if (priority) return priority;
    const ad = a.scheduledEnd ? new Date(a.scheduledEnd).getTime() : Number.MAX_SAFE_INTEGER;
    const bd = b.scheduledEnd ? new Date(b.scheduledEnd).getTime() : Number.MAX_SAFE_INTEGER;
    return ad - bd || String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
  });
}
function filterByTransitionFromStage(items, fromStageId, agentRequests = []) {
  const prefix = `${textOr(fromStageId)}->`;
  const requestIds = new Set(ensureArray(agentRequests)
    .filter((request) => textOr(request.transitionKey).startsWith(prefix))
    .map((request) => request.id));
  return ensureArray(items).filter((item) => item.agentRequestId && requestIds.has(item.agentRequestId));
}

function relevantWorkItems(items, options = {}) {
  const stage = textOr(options.deliveryStageId || options.stageId);
  const transitionFromStageId = textOr(options.transitionFromStageId);
  const phase = textOr(options.planPhaseId);
  const limit = Math.max(1, Math.min(Number(options.limit) || 4, 20));
  let list = ensureArray(items);
  if (transitionFromStageId) {
    list = filterByTransitionFromStage(list, transitionFromStageId, options.agentRequests);
  } else {
    list = list.filter((item) => (!stage || item.deliveryStageId === stage) && (!phase || item.planPhaseId === phase));
  }
  if (phase && transitionFromStageId) {
    list = list.filter((item) => !phase || item.planPhaseId === phase);
  }
  const visibleParentIds = new Set(list.filter((item) => item.taskRole === 'coordination').map((item) => item.id));
  list = list.filter((item) => !item.parentTaskId || !visibleParentIds.has(item.parentTaskId));
  const open = list.filter((item) => !isTerminalStatus(item.status));
  if (open.length) list = open;
  return sortPrioritized(list).slice(0, limit);
}
function migrateProjectWorkItems(project) {
  if (!project || typeof project !== 'object') return { changed: false, workItems: [] };
  const oldVersion = Number(project.workItemsSchemaVersion || 0);
  const before = JSON.stringify({
    workItems: ensureArray(project.workItems),
    tombstones: ensureArray(project.workItemTombstones),
  });
  project.workItems = normalizeWorkItems(project.workItems, { project });
  project.workItemTombstones = getWorkItemTombstones(project);
  project.workItemsSchemaVersion = WORK_ITEMS_SCHEMA_VERSION;
  const after = JSON.stringify({
    workItems: project.workItems,
    tombstones: project.workItemTombstones,
  });
  return { changed: oldVersion !== WORK_ITEMS_SCHEMA_VERSION || before !== after, workItems: project.workItems };
}
function addWorkItemUpdate(item, bodyMarkdown, options = {}) {
  const update = normalizeUpdate({ bodyMarkdown }, options);
  if (!update) throw new Error('A actualizacao nao pode estar vazia.');
  return { ...item, updates: [...ensureArray(item.updates), update] };
}

function addWorkItemDecision(item, decision, options = {}) {
  const update = normalizeUpdate({ decision, bodyMarkdown: options.bodyMarkdown }, options);
  if (!update?.decision) throw new Error('Uma decisao precisa de dizer o que propoe.');
  return { item: { ...item, updates: [...ensureArray(item.updates), update] }, update };
}
function patchWorkItemUpdate(item, id, bodyMarkdown, options = {}) {
  const body = textOr(bodyMarkdown); if (!body) throw new Error('A actualizacao nao pode estar vazia.');
  let found = false; const now = options.nowIso ? options.nowIso() : new Date().toISOString();
  const updates = ensureArray(item.updates).map((entry) => {
    if (entry.id !== id) return entry; found = true;
    // A decision you already ruled on is a record of what was agreed. Letting its text
    // change afterwards would mean the thing you accepted is not the thing that stands.
    if (entry.decision && entry.decision.status !== 'proposed') {
      throw new Error('Esta decisao ja foi decidida e nao pode ser reescrita. Registe uma nova.');
    }
    return { ...entry, bodyMarkdown: body, updatedAt: now, updatedBy: textOr(options.actorUserId, entry.updatedBy) };
  });
  if (!found) throw new Error('Actualizacao nao encontrada.');
  return { ...item, updates };
}

/**
 * Rules on a proposed decision. This is the moment the human keeps control of the
 * chain: nothing a persona proposes about an earlier phase counts until it is accepted.
 */
function decideWorkItemUpdate(item, id, { accepted, actorUserId = '', nowIso, viaAdr = false, motivo = '' } = {}) {
  const now = nowIso ? nowIso() : new Date().toISOString();
  let found = null;
  const updates = ensureArray(item.updates).map((entry) => {
    if (entry.id !== id) return entry;
    if (!entry.decision) throw new Error('Esta actualizacao nao e uma decisao.');
    if (entry.decision.status !== 'proposed') {
      throw new Error('Esta decisao ja foi decidida.');
    }
    // Once it is an ADR, it is ruled there (and this one with it).
    if (entry.decision.adr && !viaAdr) throw new Error(`Esta escolha está também escrita no repositório (${entry.decision.adr}): decida-a na página da peça.`);
    found = {
      ...entry,
      updatedAt: now,
      updatedBy: textOr(actorUserId, entry.updatedBy),
      decision: {
        ...entry.decision,
        status: accepted === false ? 'rejected' : 'accepted',
        decidedBy: textOr(actorUserId),
        decidedAt: now,
        motivo: textOr(motivo).slice(0, 1000),
      },
    };
    return found;
  });
  if (!found) throw new Error('Decisao nao encontrada.');
  return { item: { ...item, updates }, update: found };
}

/** Decisions still waiting on a person, oldest first. */
function pendingDecisions(item) {
  return ensureArray(item?.updates).filter((entry) => entry.decision?.status === 'proposed');
}
function findWorkItemUpdate(item, id) { return ensureArray(item?.updates).find((entry) => entry.id === id) || null; }

function resolveLinkedAgentJob(project, item) {
  if (!item) return null;
  const jobs = ensureArray(project?.agentJobs);
  const agentJobId = textOr(item.agentJobId);
  if (agentJobId) {
    return jobs.find((job) => job.id === agentJobId) || null;
  }
  const promptRunId = textOr(item.promptRunId);
  if (promptRunId) {
    return jobs.find((job) => job.promptRunId === promptRunId || job.id === promptRunId) || null;
  }
  return null;
}

function isAgentExecutionLinked(item, agentExecution = null) {
  if (!item || !agentExecution?.runId) return false;
  const runId = textOr(agentExecution.runId);
  return runId === textOr(item.agentJobId) || runId === textOr(item.promptRunId);
}

module.exports = {
  claudeQueue,
  withImpactPlan,
  WORK_ITEMS_SCHEMA_VERSION, UNCLASSIFIED_STAGE_ID, ORIGINS, EXECUTOR_MODES, STATUSES, COMPLEXITIES,
  normalizeWorkItem, normalizeWorkItems, normalizeSourceRefs, normalizeUpdate, normalizeUpdates,
  getWorkItems, setWorkItems, findWorkItem, findBySourceRef, sourceRefKey, findByExternalRef, externalRefKey,
  toSlimCard, toSlimCards, computeMetaCounts, validateWorkItemForCreate, validateWorkItemForUpdate, withoutClaudeFields,
  validateHierarchy, validateDependencies, filterByTransitionFromStage, relevantWorkItems, sortPrioritized, priorityRank,
  addWorkItemDecision, decideWorkItemUpdate, normalizeDecision, pendingDecisions,
  isTerminalStatus, deriveContainerStatus, deriveParentStatuses, normalizeStatus,
  buildOrchestrationProjection, executionStatusChip, resolveLinkedAgentJob, isAgentExecutionLinked,
  normalizeExecutionSettings,
  stableKeysForWorkItem, normalizeWorkItemTombstone, getWorkItemTombstones,
  isWorkItemTombstoned, addWorkItemTombstone, restoreWorkItemTombstone,
  migrateProjectWorkItems, addWorkItemUpdate, patchWorkItemUpdate, findWorkItemUpdate, textOr, ensureArray,
};
