const { withoutClaudeFields } = require('./work-items');

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function getProjectMember(user, project) {
  if (!user || !project) return null;
  return ensureArray(project.members).find((m) => m.userId === user.id) || null;
}

function getProjectMemberRole(user, project) {
  if (!user || !project) return null;
  if (user.role === 'super_admin') return 'super_admin';
  const member = getProjectMember(user, project);
  return member?.role || null;
}

function canAccessProject(user, project) {
  if (!user || !project) return false;
  if (user.role === 'super_admin') return true;
  return Boolean(getProjectMember(user, project));
}

function canEditProject(user, project) {
  if (!user || !project) return false;
  if (user.role === 'super_admin') return true;
  return getProjectMemberRole(user, project) === 'partner';
}

function isClientViewer(user, project) {
  if (!user || !project) return false;
  if (user.role === 'super_admin') return false;
  if (user.role === 'client') return true;
  return getProjectMemberRole(user, project) === 'client';
}

function createRequireProjectEditor() {
  return function requireProjectEditor(req, res, next) {
    if (!req.auth?.user) {
      return res.status(401).json({ message: 'Nao autenticado.' });
    }
    if (!req.loadedProject) {
      return res.status(400).json({ message: 'Projecto nao carregado.' });
    }
    if (canEditProject(req.auth.user, req.loadedProject)) {
      return next();
    }
    return res.status(403).json({ message: 'Sem permissao para alterar este projecto.' });
  };
}

/**
 * Full control of one project: the super admin on every project, a partner on those they
 * created. Being added to somebody else's project gives editing, never this, and losing
 * the partner membership ends it.
 */
function canManageProject(user, project) {
  if (!user || !project) return false;
  if (user.role === 'super_admin') return true;
  return user.role === 'partner'
    && Boolean(project.createdBy) && project.createdBy === user.id
    && getProjectMemberRole(user, project) === 'partner';
}

/** Runs after loadProjectForUser. */
function requireProjectManager(req, res, next) {
  if (!req.auth?.user) {
    return res.status(401).json({ message: 'Nao autenticado.' });
  }
  if (!req.loadedProject) {
    return res.status(400).json({ message: 'Projecto nao carregado.' });
  }
  if (canManageProject(req.auth.user, req.loadedProject)) {
    return next();
  }
  return res.status(403).json({ message: 'Apenas o administrador ou o parceiro que criou o projecto pode fazer isto.' });
}

function canManageWorkItems(user, project) {
  return canEditProject(user, project);
}

function filterWorkItemsForViewer(items, user, project) {
  const list = ensureArray(items);
  if (canManageWorkItems(user, project)) return list;
  const userId = user?.id;
  if (!userId) return [];
  // How the work is done (the sessions, the code's branch, the questions) stays with the team.
  return list.filter((item) => item.clientVisible === true).map((item) => withoutClaudeFields(item));
}

function viewerHasAssignedHumanWorkItems(user, project, items) {
  const userId = user?.id;
  if (!userId) return false;
  return ensureArray(items).some((item) => item.clientVisible === true
    && (item.assigneeUserId === userId || item.approverUserId === userId));
}

function canViewWorkItemsTab(user, project, items) {
  if (!canAccessProject(user, project)) return false;
  if (canManageWorkItems(user, project)) return true;
  return ensureArray(items).some((item) => item.clientVisible === true);
}

function canPostWorkItemUpdate(user, project, item) {
  if (canManageWorkItems(user, project)) return true;
  const userId = user?.id;
  return Boolean(userId && item?.clientVisible === true
    && (item.assigneeUserId === userId || item.approverUserId === userId));
}

function canEditWorkItemUpdate(user, project) {
  return canManageWorkItems(user, project);
}

// A client's nav is Entrega and nothing else — Fases/Gerar/Requisitos/Documentos are
// partner workspaces; what a client receives is the generated proposal, delivered
// outside the tab structure entirely.
// A client sees the project list, a read-only Resumo and their own Conta.
const CLIENT_VISIBLE_TABS = new Set(['projetos', 'projeto', 'conta']);

module.exports = {
  CLIENT_VISIBLE_TABS,
  getProjectMember,
  getProjectMemberRole,
  canAccessProject,
  canEditProject,
  isClientViewer,
  canManageWorkItems,
  canPostWorkItemUpdate,
  canEditWorkItemUpdate,
  canViewWorkItemsTab,
  filterWorkItemsForViewer,
  viewerHasAssignedHumanWorkItems,
  createRequireProjectEditor,
  canManageProject,
  requireProjectManager,
};
