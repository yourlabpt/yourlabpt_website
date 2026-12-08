const crypto = require('crypto');
const registry = require('./diagram-registry');
const { isSupportedDiagramType, isSupportedNotation } = registry;
const { validateDiagramArtifact } = require('./diagram-validation');
const traceability = require('./diagram-traceability');

const DIAGRAM_STATUSES = ['draft', 'needs_review', 'approved', 'rejected', 'deprecated'];
const GENERATED_BY = ['human', 'ai-agent', 'import'];
const REVIEW_STATUSES = ['pending', 'approved', 'rejected', 'changes_requested'];
const JOB_STATUSES = ['pending', 'awaiting_output', 'completed', 'failed', 'cancelled'];
const ARCHITECTURE_PHASE = 'architecture';

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function textOr(value, fallback = '') {
  return String(value ?? fallback).trim();
}

function nowIso() {
  return new Date().toISOString();
}

function normalizeStringArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map((v) => textOr(v)).filter(Boolean);
  return textOr(value).split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
}

function normalizeDiagramArtifact(record = {}, defaults = {}) {
  const type = textOr(record.type, defaults.type || 'sequence');
  const template = registry.getDiagramType(type);
  return {
    id: textOr(record.id, defaults.id || `diag_${crypto.randomUUID().slice(0, 10)}`),
    projectId: textOr(record.projectId, defaults.projectId),
    title: textOr(record.title, defaults.title || template?.label || 'Diagrama'),
    description: textOr(record.description, defaults.description),
    type,
    notation: textOr(record.notation, defaults.notation || registry.getRecommendedNotation(type)),
    sourceText: textOr(record.sourceText, defaults.sourceText),
    renderedSvg: record.renderedSvg ?? null,
    status: DIAGRAM_STATUSES.includes(record.status) ? record.status : 'draft',
    phase: ARCHITECTURE_PHASE,
    module: record.module != null ? textOr(record.module) || null : (defaults.module ?? null),
    submodule: record.submodule != null ? textOr(record.submodule) || null : (defaults.submodule ?? null),
    version: Math.max(1, Number(record.version) || 1),
    parentArtifactId: textOr(record.parentArtifactId) || null,
    generatedBy: GENERATED_BY.includes(record.generatedBy) ? record.generatedBy : 'human',
    reviewedBy: textOr(record.reviewedBy) || null,
    createdAt: record.createdAt || defaults.createdAt || nowIso(),
    updatedAt: record.updatedAt || defaults.updatedAt || nowIso(),
    approvedAt: record.approvedAt || null,
    linkedRequirementIds: normalizeStringArray(record.linkedRequirementIds),
    linkedApiOperationIds: normalizeStringArray(record.linkedApiOperationIds),
    linkedEntityIds: normalizeStringArray(record.linkedEntityIds),
    linkedRoadmapPhaseIds: normalizeStringArray(record.linkedRoadmapPhaseIds),
    linkedTestIds: normalizeStringArray(record.linkedTestIds),
    validationStatus: ['valid', 'invalid', 'warning', 'not_validated'].includes(record.validationStatus)
      ? record.validationStatus
      : 'not_validated',
    validationErrors: ensureArray(record.validationErrors),
    metadata: record.metadata && typeof record.metadata === 'object' ? record.metadata : {},
  };
}

function normalizeDiagramVersion(record = {}) {
  return {
    id: textOr(record.id, `dver_${crypto.randomUUID().slice(0, 10)}`),
    diagramArtifactId: textOr(record.diagramArtifactId),
    version: Math.max(1, Number(record.version) || 1),
    sourceText: textOr(record.sourceText),
    metadata: record.metadata && typeof record.metadata === 'object' ? record.metadata : {},
    createdAt: record.createdAt || nowIso(),
    createdBy: textOr(record.createdBy),
    changeSummary: textOr(record.changeSummary),
  };
}

function normalizeDiagramReview(record = {}) {
  return {
    id: textOr(record.id, `drev_${crypto.randomUUID().slice(0, 10)}`),
    diagramArtifactId: textOr(record.diagramArtifactId),
    reviewerId: textOr(record.reviewerId),
    status: REVIEW_STATUSES.includes(record.status) ? record.status : 'pending',
    comments: textOr(record.comments),
    createdAt: record.createdAt || nowIso(),
  };
}

function normalizeDiagramGenerationJob(record = {}) {
  return {
    id: textOr(record.id, `djob_${crypto.randomUUID().slice(0, 10)}`),
    projectId: textOr(record.projectId),
    diagramArtifactId: textOr(record.diagramArtifactId) || null,
    requestedDiagramType: textOr(record.requestedDiagramType),
    inputContext: record.inputContext && typeof record.inputContext === 'object' ? record.inputContext : {},
    promptUsed: textOr(record.promptUsed),
    modelOutput: record.modelOutput ?? null,
    status: JOB_STATUSES.includes(record.status) ? record.status : 'pending',
    errors: ensureArray(record.errors),
    createdAt: record.createdAt || nowIso(),
    createdBy: textOr(record.createdBy),
    updatedAt: record.updatedAt || record.createdAt || nowIso(),
  };
}

function normalizeProjectDiagramFields(project) {
  project.diagramArtifacts = ensureArray(project.diagramArtifacts).map((d) =>
    normalizeDiagramArtifact({ ...d, projectId: project.id })
  );
  project.diagramVersions = ensureArray(project.diagramVersions).map(normalizeDiagramVersion);
  project.diagramReviews = ensureArray(project.diagramReviews).map(normalizeDiagramReview);
  project.diagramGenerationJobs = ensureArray(project.diagramGenerationJobs).map(normalizeDiagramGenerationJob);

  migrateDocumentsToDiagramArtifacts(project);
  traceability.backfillDiagramRequirementLinks(project);
  traceability.syncRequirementDiagramIds(project);

  return {
    diagramArtifacts: project.diagramArtifacts,
    diagramVersions: project.diagramVersions,
    diagramReviews: project.diagramReviews,
    diagramGenerationJobs: project.diagramGenerationJobs,
  };
}

function migrateDocumentsToDiagramArtifacts(project) {
  const docs = ensureArray(project.documents).filter(
    (d) => d.docType === 'diagram' && textOr(d.deliveryStageId, 'architecture') === ARCHITECTURE_PHASE
  );
  for (const doc of docs) {
    const linked = project.diagramArtifacts.some(
      (a) => a.metadata?.documentId === doc.id || a.metadata?.migratedFromDocumentId === doc.id
    );
    if (linked) continue;
    const notation = textOr(doc.diagramFormat, 'mermaid').toLowerCase();
    const mappedNotation = registry.isSupportedNotation(notation) ? notation : 'mermaid';
    project.diagramArtifacts.push(normalizeDiagramArtifact({
      id: `diag_${crypto.randomUUID().slice(0, 10)}`,
      projectId: project.id,
      title: textOr(doc.title, doc.originalName, 'Diagrama importado'),
      description: 'Migrado de documento da fase de arquitectura',
      type: mappedNotation === 'openapi' ? 'openapi_spec' : 'activity_flow',
      notation: mappedNotation,
      sourceText: textOr(doc.contentMarkdown),
      status: 'needs_review',
      generatedBy: doc.origin === 'ai' ? 'ai-agent' : 'import',
      metadata: { documentId: doc.id, migratedFromDocumentId: doc.id },
      linkedRequirementIds: [],
    }));
  }

  promoteLegacyArchitectureDiagrams(project);
}

function promoteLegacyArchitectureDiagrams(project) {
  if (ensureArray(project.diagramArtifacts).length) return;

  const mermaidMain = textOr(project.technicalApproach?.architectureMermaid);
  if (mermaidMain) {
    project.diagramArtifacts.push(normalizeDiagramArtifact({
      id: `diag_${crypto.randomUUID().slice(0, 10)}`,
      projectId: project.id,
      title: 'Diagrama de arquitectura (legado)',
      description: 'Migrado de technicalApproach.architectureMermaid',
      type: 'c4_container',
      notation: 'mermaid',
      sourceText: mermaidMain,
      status: 'needs_review',
      generatedBy: 'import',
      metadata: { migratedFrom: 'technicalApproach.architectureMermaid' },
    }));
    return;
  }

  const pack = ensureArray(project.artifacts).find((a) => a.type === 'architecture');
  const endpoints = ensureArray(pack?.metadata?.apiEndpoints);
  if (endpoints.length) {
    const lines = ['openapi: "3.0.3"', 'info:', '  title: API Architecture', '  version: "1.0.0"', 'paths:'];
    for (const ep of endpoints) {
      const method = textOr(ep.method, 'get').toLowerCase();
      const path = textOr(ep.path, '/');
      lines.push(`  ${path}:`);
      lines.push(`    ${method}:`);
      lines.push(`      summary: ${JSON.stringify(textOr(ep.description, ep.summary || ''))}`);
    }
    project.diagramArtifacts.push(normalizeDiagramArtifact({
      id: `diag_${crypto.randomUUID().slice(0, 10)}`,
      projectId: project.id,
      title: 'API — pacote de arquitectura (legado)',
      description: 'OpenAPI sintetizado a partir do pacote IA existente',
      type: 'openapi_spec',
      notation: 'openapi',
      sourceText: lines.join('\n'),
      status: 'needs_review',
      generatedBy: 'import',
      metadata: { migratedFrom: 'architecture_pack.apiEndpoints', packId: pack?.id },
    }));
  }
}

function assertArchitecturePhase(phase) {
  if (textOr(phase, ARCHITECTURE_PHASE) !== ARCHITECTURE_PHASE) {
    throw new Error('Diagramas só podem existir na fase de arquitectura.');
  }
}

function createDiagramVersion(project, diagram, userId, changeSummary, sourceOverride) {
  project.diagramVersions = ensureArray(project.diagramVersions);
  const version = normalizeDiagramVersion({
    diagramArtifactId: diagram.id,
    version: diagram.version,
    sourceText: sourceOverride ?? diagram.sourceText,
    metadata: { ...diagram.metadata, notation: diagram.notation, type: diagram.type },
    createdBy: userId,
    changeSummary: textOr(changeSummary, `Versão ${diagram.version}`),
  });
  project.diagramVersions.unshift(version);
  return version;
}

function applyValidationToDiagram(project, diagram, { strictTraceability = false } = {}) {
  const result = validateDiagramArtifact(project, diagram, { strictTraceability });
  diagram.validationStatus = result.validationStatus;
  diagram.validationErrors = [...result.errors, ...result.warnings];
  diagram.updatedAt = nowIso();
  return result;
}

function createDiagramArtifact(project, body, userId) {
  assertArchitecturePhase(body.phase);
  const diagram = normalizeDiagramArtifact({
    ...body,
    projectId: project.id,
    phase: ARCHITECTURE_PHASE,
    generatedBy: body.generatedBy || 'human',
    status: body.status || 'draft',
    createdAt: nowIso(),
    updatedAt: nowIso(),
  });
  if (!registry.isSupportedDiagramType(diagram.type)) {
    throw new Error(`Tipo de diagrama não suportado: ${diagram.type}`);
  }
  if (!registry.isSupportedNotation(diagram.notation)) {
    throw new Error(`Notação não suportada: ${diagram.notation}`);
  }
  applyValidationToDiagram(project, diagram);
  traceability.ensureDiagramRequirementLinks(project, diagram, {
    requirementIds: body.linkedRequirementIds,
    capabilityId: body.capabilityId,
    moduleTag: body.module,
  });
  project.diagramArtifacts = ensureArray(project.diagramArtifacts);
  project.diagramArtifacts.unshift(diagram);
  createDiagramVersion(project, diagram, userId, 'Versão inicial');
  traceability.syncRequirementDiagramIds(project);
  return diagram;
}

function createDiagramArtifactsFromLegacyPack(project, parsed, userId, moduleTag, { skipIfDiagramArtifacts = false } = {}) {
  const created = [];
  const sources = [];
  const mermaidMain = textOr(parsed.architectureMermaid || parsed.mermaid);
  if (mermaidMain && !skipIfDiagramArtifacts) {
    sources.push({ title: `Diagrama — ${moduleTag}`, content: mermaidMain, type: 'c4_container', notation: 'mermaid' });
  }
  for (const d of ensureArray(parsed.diagrams)) {
    const content = textOr(d.content || d.source || d.body);
    if (!content) continue;
    const notation = textOr(d.format || d.notation, 'mermaid').toLowerCase();
    sources.push({
      title: textOr(d.title || d.name, 'Diagrama'),
      content,
      type: textOr(d.diagramType || d.type, 'activity_flow'),
      notation: isSupportedNotation(notation) ? notation : 'mermaid',
    });
  }

  const { createPhaseDiagramDocument } = require('./phase-content');
  project.documents = ensureArray(project.documents);
  for (const src of sources) {
    project.documents.push(createPhaseDiagramDocument({
      title: src.title,
      contentMarkdown: src.content,
      diagramFormat: src.notation,
      deliveryStageId: ARCHITECTURE_PHASE,
      origin: 'ai',
      userId,
    }));
    const diagramType = isSupportedDiagramType(src.type) ? src.type : 'activity_flow';
    try {
      const diagram = createDiagramArtifact(project, {
        title: src.title,
        description: 'Gerado a partir do pacote de arquitectura (legado)',
        type: diagramType,
        notation: src.notation,
        sourceText: src.content,
        module: moduleTag,
        status: 'needs_review',
        generatedBy: 'ai-agent',
        capabilityId: null,
      }, userId);
      created.push(diagram);
    } catch (_err) {
      /* skip */
    }
  }

  if (mermaidMain && !project.technicalApproach?.architectureMermaid) {
    project.technicalApproach = project.technicalApproach || {};
    project.technicalApproach.architectureMermaid = mermaidMain;
  }
  return created;
}

module.exports = {
  ARCHITECTURE_PHASE,
  normalizeDiagramArtifact,
  normalizeDiagramVersion,
  normalizeProjectDiagramFields,
  createDiagramArtifact,
  createDiagramArtifactsFromLegacyPack,
};
