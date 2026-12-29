/**
 * Git provider configuration and per-project repository binding.
 *
 * Provider settings are super-admin only: they carry a credential that can create
 * repositories. Reading a project's repository follows normal project access.
 */
const gitSettings = require('./git-provider-settings');
const { requireProjectManager } = require('./project-access');
const githubOauth = require('./github-oauth');
const gitRepositories = require('./git-repositories');
const { createGitProviderClient, parseRepositoryRef } = require('./git-provider-client');
const workspaceFormat = require('./workspace-format');
const { normalizeProjectType } = require('./project-payload');

function text(value, fallback = '') {
  const result = value === null || value === undefined ? '' : String(value).trim();
  return result || fallback;
}

function registerGitRoutes(app, deps) {
  const {
    authMiddleware,
    requireRole,
    loadProjectForUser,
    updateStore,
    appendActivity,
    dataDir,
    createProject,
    listProjectIndex,
  } = deps;

  async function clientFromSettings() {
    const settings = await gitSettings.readGitProviderSettings(dataDir);
    const token = await gitSettings.resolveGitToken(dataDir);
    return createGitProviderClient({
      provider: settings.provider,
      apiBaseUrl: settings.apiBaseUrl,
      token,
    });
  }

  app.get('/api/projects/git-provider/settings', authMiddleware, requireRole('super_admin'), async (req, res) => {
    try {
      const settings = await gitSettings.readGitProviderSettings(dataDir);
      return res.json({ settings: gitSettings.publicGitProviderSettings(settings, dataDir) });
    } catch (error) {
      return res.status(500).json({ message: error.message });
    }
  });

  app.patch('/api/projects/git-provider/settings', authMiddleware, requireRole('super_admin'), async (req, res) => {
    try {
      const body = req.body || {};
      const patch = {};
      for (const field of ['provider', 'apiBaseUrl', 'account', 'defaultOwner', 'defaultVisibility', 'repositoryPrefix', 'workspaceRoot']) {
        if (body[field] !== undefined) patch[field] = body[field];
      }
      // Only touch the credential when the caller actually sent the field, so saving
      // other settings never clears a stored token.
      if (body.token !== undefined) patch.token = body.token;
      const settings = await gitSettings.writeGitProviderSettings(dataDir, patch, req.auth?.user?.id || '');
      return res.json({ settings: gitSettings.publicGitProviderSettings(settings, dataDir) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.post('/api/projects/git-provider/verify', authMiddleware, requireRole('super_admin'), async (req, res) => {
    try {
      const client = await clientFromSettings();
      const identity = await client.verify();
      const owners = await client.listOwners().catch(() => []);
      const settings = await gitSettings.markVerified(dataDir, identity.account, req.auth?.user?.id || '');
      return res.json({
        identity,
        owners,
        settings: gitSettings.publicGitProviderSettings(settings, dataDir),
      });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  // --- GitHub OAuth: the platform's own GitHub identity -----------------------

  // Sends the operator to GitHub. The state token is single-use and short-lived.
  app.get('/api/projects/git-provider/oauth/start', authMiddleware, requireRole('super_admin'), (req, res) => {
    if (!githubOauth.isConfigured()) {
      return res.status(503).json({
        message: 'OAuth do GitHub nao configurado. Defina GITHUB_OAUTH_CLIENT_ID e GITHUB_OAUTH_CLIENT_SECRET.',
      });
    }
    const redirectUri = githubOauth.callbackUrlFor(req);
    const state = githubOauth.createState({ userId: req.auth.user.id, redirectUri });
    return res.json({
      url: githubOauth.authorizeUrl({
        clientId: githubOauth.oauthConfig().clientId,
        redirectUri,
        state,
      }),
    });
  });

  // GitHub redirects the browser here. Renders a tiny page rather than JSON, because
  // a human is looking at it — then sends them back to platform settings.
  app.get('/api/projects/git-provider/oauth/callback', async (req, res) => {
    const done = (ok, message) => res
      .status(ok ? 200 : 400)
      .type('html')
      .send(`<!doctype html><meta charset="utf-8"><title>GitHub</title>`
        + `<body style="font-family:system-ui;background:#171717;color:#e6e6e6;padding:40px">`
        + `<p>${ok ? 'Conta GitHub ligada.' : `Nao foi possivel ligar: ${String(message).replace(/[<>]/g, '')}`}</p>`
        + `<p><a style="color:#d4af37" href="/projects?tab=definicoesPlataforma">Voltar as definicoes da plataforma</a></p>`
        + `<script>setTimeout(function(){location.href='/projects?tab=definicoesPlataforma';},1500)</script>`);

    try {
      if (req.query?.error) return done(false, req.query.error_description || req.query.error);
      const pending = githubOauth.consumeState(req.query?.state);
      if (!pending) return done(false, 'pedido expirado ou invalido');

      const { accessToken, scopes } = await githubOauth.exchangeCodeForToken({
        code: String(req.query?.code || ''),
        redirectUri: pending.redirectUri,
      });

      const missing = githubOauth.missingScopes(scopes);
      if (missing.length) return done(false, `faltam permissoes: ${missing.join(', ')}`);

      const settings = await gitSettings.readGitProviderSettings(dataDir);
      const client = createGitProviderClient({
        provider: 'github', apiBaseUrl: settings.apiBaseUrl, token: accessToken,
      });
      const identity = await client.verify();

      await gitSettings.writeGitProviderSettings(dataDir, {
        provider: 'github',
        token: accessToken,
        authMethod: 'oauth',
        scopes,
        connectedAt: new Date().toISOString(),
        account: identity.account,
        accountName: identity.name,
        accountUrl: identity.accountUrl,
      }, pending.userId);
      await gitSettings.markVerified(dataDir, identity.account, pending.userId);
      return done(true);
    } catch (error) {
      return done(false, error.message);
    }
  });

  app.post('/api/projects/git-provider/disconnect', authMiddleware, requireRole('super_admin'), async (req, res) => {
    try {
      // Clearing the token is what disconnects; the account fields go with it so the
      // UI cannot show a connected account with no credential behind it.
      const settings = await gitSettings.writeGitProviderSettings(dataDir, {
        token: '', authMethod: '', scopes: [], connectedAt: '',
        account: '', accountName: '', accountUrl: '',
      }, req.auth?.user?.id || '');
      return res.json({ settings: gitSettings.publicGitProviderSettings(settings, dataDir) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  // Repositories the connected account can use — feeds the project binding picker.
  // Platform-scoped, so no project middleware: it lists the account, not a project.
  app.get('/api/projects/git-provider/repositories', authMiddleware, requireRole('super_admin', 'partner'), async (req, res) => {
    try {
      const client = await clientFromSettings();
      const repositories = await client.listRepositories({ search: req.query?.q || '' });
      return res.json({ repositories });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** What a repository's yourlab/project.md says about itself, or null when it has none. */
  async function readRepositoryProject(client, repo) {
    const content = await client.readFile(repo.owner, repo.name, 'yourlab/project.md', repo.defaultBranch);
    if (!content) return null;
    const project = workspaceFormat.readWorkspace([{ path: 'yourlab/project.md', content }]).project || {};
    return {
      name: text(project.name, repo.name),
      clientName: text(project.client),
      projectType: normalizeProjectType(project.type),
      description: text(project.purpose),
    };
  }

  // Repositories that already document a project (yourlab/project.md on their main branch)
  // but have no project here yet. No provider connected → nothing to suggest.
  app.get('/api/projects/repository-suggestions', authMiddleware, requireRole('super_admin'), async (req, res) => {
    try {
      const settings = await gitSettings.readGitProviderSettings(dataDir);
      if (!settings.token?.data) return res.json({ suggestions: [] });
      const client = await clientFromSettings();
      const linked = new Set((await listProjectIndex()).map((entry) => text(entry.repositoryFullName).toLowerCase()).filter(Boolean));
      const repositories = (await client.listRepositories()).filter((repo) => !linked.has(repo.fullName.toLowerCase()));
      const suggestions = [];
      // ponytail: 8 at a time over at most 100 repos; page the listing if an account outgrows it.
      for (let i = 0; i < repositories.length; i += 8) {
        const batch = repositories.slice(i, i + 8);
        const found = await Promise.all(batch.map((repo) => readRepositoryProject(client, repo).catch(() => null)));
        found.forEach((project, j) => {
          if (project) suggestions.push({ repository: batch[j].fullName, url: batch[j].url, ...project });
        });
      }
      return res.json({ suggestions });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  // One click: the project comes from the repository, linked to it, with whatever it says.
  app.post('/api/projects/projects/from-repository', authMiddleware, requireRole('super_admin'), async (req, res) => {
    try {
      const ref = parseRepositoryRef(req.body?.repository);
      if (!ref) return res.status(400).json({ message: 'Indique o repositorio como "dono/nome".' });
      const settings = await gitSettings.readGitProviderSettings(dataDir);
      const client = await clientFromSettings();
      const remote = await client.getRepository(ref.owner, ref.name);
      const linked = (await listProjectIndex()).some((entry) => text(entry.repositoryFullName).toLowerCase() === remote.fullName.toLowerCase());
      if (linked) return res.status(409).json({ message: 'Este repositorio ja tem um projecto.' });
      const found = (await readRepositoryProject(client, remote)) || { name: remote.name, description: text(remote.description) };
      const repository = gitRepositories.buildProjectRepository(remote, {
        actorUserId: req.auth?.user?.id || '',
        workspaceRoot: settings.workspaceRoot,
      });
      const project = await createProject(found, req.auth.user, { repository });
      return res.json({ project });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  app.get('/api/projects/:projectId/repository', authMiddleware, loadProjectForUser, async (req, res) => {
    try {
      const project = req.loadedProject;
      const repository = gitRepositories.normalizeProjectRepository(project.repository);
      const settings = await gitSettings.readGitProviderSettings(dataDir);
      if (!repository) {
        return res.json({
          repository: null,
          suggestedName: gitRepositories.suggestRepositoryName(project.name, settings.repositoryPrefix),
          defaultOwner: settings.defaultOwner,
          defaultVisibility: settings.defaultVisibility,
          providerReady: Boolean(settings.token?.data),
        });
      }
      // Bindings made before local paths existed have none; offer one rather than
      // leaving the field blank with no hint of what belongs there.
      const suggestedLocalPath = gitRepositories.suggestLocalPath(repository, settings.workspaceRoot);
      if (String(req.query.activity || '') !== 'true') {
        return res.json({ repository, suggestedLocalPath, providerReady: Boolean(settings.token?.data) });
      }
      const client = await clientFromSettings();
      const activity = await gitRepositories.readRepositoryActivity(client, repository);
      return res.json({ repository, suggestedLocalPath, activity, providerReady: true });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  // Attach a repository that already exists. Admin only, also for a partner's own project:
  // the platform's account reaches every client's code, and a link opens it to the project.
  app.post('/api/projects/:projectId/repository/link', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    try {
      const project = req.loadedProject;
      const ref = parseRepositoryRef(req.body?.repository);
      if (!ref) {
        return res.status(400).json({ message: 'Indique o repositorio como "dono/nome" ou o URL completo.' });
      }
      const settings = await gitSettings.readGitProviderSettings(dataDir);
      const client = await clientFromSettings();
      // Reading it back proves the token can actually reach it before we store the link.
      const remote = await client.getRepository(ref.owner, ref.name);
      const repository = gitRepositories.buildProjectRepository(remote, {
        createdByPlatform: false,
        actorUserId: req.auth?.user?.id || '',
        workspaceRoot: settings.workspaceRoot,
      });
      await updateStore(async (store) => {
        const target = store.projects.find((entry) => entry.id === req.params.projectId);
        if (!target) throw new Error('Projeto nao encontrado.');
        target.repository = repository;
        target.updatedAt = new Date().toISOString();
        appendActivity(store, {
          projectId: target.id,
          actorUserId: req.auth.user.id,
          action: 'repository_linked',
          details: { fullName: repository.fullName, url: repository.url },
        });
      });
      return res.json({ repository });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  /** Makes the project's repository and ties it. When the name is taken, the next one free: «padaria», «padaria-2». */
  async function criarRepositorio(project, user, { owner, name, description, visibility } = {}) {
    const settings = await gitSettings.readGitProviderSettings(dataDir);
    const client = await clientFromSettings();
    const base = text(name) || gitRepositories.suggestRepositoryName(project.name, settings.repositoryPrefix);
    const pedir = (nome) => client.createRepository({
      owner: text(owner, settings.defaultOwner), name: nome,
      description: text(description, text(project.description).slice(0, 200)),
      visibility: text(visibility, settings.defaultVisibility), autoInit: true,
    });
    let remote = null;
    for (let n = 1; !remote; n += 1) {
      try { remote = await pedir(n === 1 ? base : `${base}-${n}`); } catch (error) { if (text(name) || n >= 5 || !/exist|taken|422/i.test(error.message)) throw error; }
    }
    const repository = gitRepositories.buildProjectRepository(remote, { createdByPlatform: true, actorUserId: user?.id || '' });
    await updateStore(async (store) => {
      const target = store.projects.find((entry) => entry.id === project.id);
      if (!target) throw new Error('Projeto nao encontrado.');
      target.repository = repository;
      target.updatedAt = new Date().toISOString();
      appendActivity(store, { projectId: target.id, actorUserId: user.id, action: 'repository_created', details: { fullName: repository.fullName, url: repository.url } });
    });
    return repository;
  }

  // Provision a new repository for a project that does not have one.
  app.post('/api/projects/:projectId/repository/create', authMiddleware, loadProjectForUser, requireProjectManager, async (req, res) => {
    try {
      if (gitRepositories.normalizeProjectRepository(req.loadedProject.repository)) {
        return res.status(409).json({ message: 'Este projecto ja tem um repositorio ligado.' });
      }
      return res.status(201).json({ repository: await criarRepositorio(req.loadedProject, req.auth.user, req.body || {}) });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  // The working clone's location on the server. Part of the binding, not a separate
  // concept, so it is edited through the same repository resource. Admin only: it is a
  // path on the server's own disk.
  app.patch('/api/projects/:projectId/repository', authMiddleware, requireRole('super_admin'), loadProjectForUser, async (req, res) => {
    try {
      const current = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!current) return res.status(404).json({ message: 'Nenhum repositorio ligado.' });
      const localPath = text(req.body?.localPath);
      let repository = null;
      await updateStore(async (store) => {
        const target = store.projects.find((entry) => entry.id === req.params.projectId);
        if (!target) throw new Error('Projeto nao encontrado.');
        repository = gitRepositories.normalizeProjectRepository({ ...current, localPath });
        target.repository = repository;
        target.updatedAt = new Date().toISOString();
        appendActivity(store, {
          projectId: target.id,
          actorUserId: req.auth.user.id,
          action: 'repository_local_path_set',
          details: { fullName: repository.fullName, localPath: repository.localPath },
        });
      });
      return res.json({ repository });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  // Detaches the link only. The repository on the provider is never touched.
  app.delete('/api/projects/:projectId/repository', authMiddleware, loadProjectForUser, requireProjectManager, async (req, res) => {
    try {
      const previous = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      if (!previous) return res.status(404).json({ message: 'Nenhum repositorio ligado.' });
      await updateStore(async (store) => {
        const target = store.projects.find((entry) => entry.id === req.params.projectId);
        if (!target) throw new Error('Projeto nao encontrado.');
        target.repository = null;
        target.updatedAt = new Date().toISOString();
        appendActivity(store, {
          projectId: target.id,
          actorUserId: req.auth.user.id,
          action: 'repository_unlinked',
          details: { fullName: previous.fullName },
        });
      });
      return res.json({ unlinked: true, repository: null });
    } catch (error) {
      return res.status(400).json({ message: error.message });
    }
  });

  return { criarRepositorio };
}

module.exports = { registerGitRoutes };
