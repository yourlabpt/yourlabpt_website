/**
 * The routes of the new pages (/projects/nova). One read, one write, one comparison.
 *
 *   GET  /api/projects/:projectId/nova            what the pages draw
 *   POST /api/projects/:projectId/nova            { op, args, rev } — one change, see lib/nova.js OPS
 *   GET  /api/projects/:projectId/nova/comparar   the drawing beside the code (?pai=blockId)
 *   POST /api/projects/:projectId/nova/diagrama   { ficheiro, pai } — bring the blocks of a diagram in
 *   POST /api/projects/:projectId/nova/criticar   { pai } — the AI asks about a drawing already made
 *   POST /api/projects/:projectId/nova/estado     { estado } — active · on_hold · arquivado · lixo
 */
const nova = require('./nova');
const codeMap = require('./code-map');
const workspaceSync = require('./workspace-sync');
const workspaceIo = require('./workspace-io');
const gitRepositories = require('./git-repositories');
const { recordAiRun } = require('./ai-runs');

const MAX_LOCAL = 900;
const MAX_REMOTO = 120;
const MAX_CARACTERES = 400000;
const ESTADOS = new Set(['active', 'on_hold', 'arquivado', 'lixo']);
const DIAGRAMA = /^yourlab\/diagrams\/[\w.-]+\.json$/;
const TESTE = /(\.|\/)(test|spec|tests|__tests__)(\.|\/)/;

function registerNovaRoutes(app, deps) {
  const { runPack, authMiddleware, requireRole, loadProjectForUser, requireProjectEditor, requireProjectManager, updateStore, appendActivity, dataDir } = deps;
  const remoteClient = () => workspaceIo.remoteClient(dataDir);
  const interno = requireRole('super_admin', 'partner');

  /** The same lock and the same project for every write; answers what the pages draw next. */
  async function mudar(req, accao, mutator) {
    let resposta = null;
    await updateStore(async (store) => {
      const project = store.projects.find((entry) => entry.id === req.params.projectId);
      if (!project) throw new Error('Projeto nao encontrado.');
      const r = await mutator(project);
      project.updatedAt = new Date().toISOString();
      appendActivity(store, { actorUserId: req.auth.user.id, projectId: project.id, action: accao, details: { aviso: r?.aviso || '' } });
      resposta = { ...r, nova: nova.paraQuemVe(project, req.auth.user) };
    });
    return resposta;
  }
  const quem = (req) => ({ nome: req.auth.user.name || req.auth.user.email || '' });
  const falhou = (res, error) => res.status(error.status || 400).json({ message: error.message });

  async function leitor(project) {
    const repository = gitRepositories.normalizeProjectRepository(project.repository);
    if (!repository) { const e = new Error('Este projecto não tem repositório ligado. Ligue um em Definições.'); e.status = 409; throw e; }
    return workspaceSync.pickReader(repository, { remoteClient });
  }

  app.get('/api/projects/:projectId/nova', authMiddleware, loadProjectForUser, (req, res) => res.json({ nova: nova.paraQuemVe(req.loadedProject, req.auth.user) }));

  /** The AI looks at a drawing a person already made, and asks. It never draws. */
  app.post('/api/projects/:projectId/nova/criticar', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const pai = String(req.body?.pai || '');
      const falta = nova.faltaParaCriticar(req.loadedProject, pai);
      if (falta) return res.status(409).json({ message: falta });
      const blocos = nova.ler(req.loadedProject).blocos.filter((b) => b.pai === pai);
      const nome = blocos.length && pai ? nova.ler(req.loadedProject).blocos.find((b) => b.id === pai)?.nome : 'as aplicações';
      const outcome = await runPack('criticar_desenho', { projectId: req.params.projectId, snapshot: req.loadedProject.workspace?.snapshot || null, input: { desenho: nova.paraCriticar(req.loadedProject, pai), ids: blocos.map((b) => b.id) } });
      await recordAiRun({ updateStore, appendActivity }, req.params.projectId, req.auth.user.id, { title: 'Crítica ao desenho', target: nome, outcome, error: outcome.error || '' }).catch(() => null);
      if (outcome.error) return res.status(outcome.status || 502).json({ message: outcome.error });
      return res.json({ ...(await mudar(req, 'nova_criticar', (project) => nova.aplicar(project, { op: 'criticas_guardar', args: { pai, ...outcome.result } }, quem(req)))), custoUsd: outcome.costUsd });
    } catch (error) {
      return falhou(res, error);
    }
  });

  app.post('/api/projects/:projectId/nova', authMiddleware, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const op = String(req.body?.op || '');
      if (op === 'criticas_guardar') throw new Error('Acção desconhecida.');
      return res.json(await mudar(req, `nova_${op.slice(0, 40)}`, (project) => nova.aplicar(project, { op, args: req.body?.args, rev: req.body?.rev }, quem(req))));
    } catch (error) {
      return falhou(res, error);
    }
  });

  app.get('/api/projects/:projectId/nova/comparar', authMiddleware, interno, loadProjectForUser, async (req, res) => {
    try {
      const n = nova.ler(req.loadedProject);
      const pai = String(req.query?.pai || '');
      const blocos = n.blocos.filter((b) => b.pai === pai);
      const prefixos = [...new Set(blocos.flatMap((b) => b.ficheiros))];
      if (!prefixos.length) return res.status(409).json({ message: 'Nenhum bloco deste nível diz onde está o seu código. Escolha um bloco e escreva a pasta ou o ficheiro.' });
      const reader = await leitor(req.loadedProject);
      const tecto = reader.kind === 'local' ? MAX_LOCAL : MAX_REMOTO;
      const todos = (await reader.listTree('', { limit: 20000 })).filter((p) => codeMap.SOURCE.test(p) && !TESTE.test(p) && prefixos.some((x) => p === x || p.startsWith(`${x}/`)));
      const files = [];
      for (const path of todos.slice(0, tecto)) files.push({ path, content: String(await reader.readFile(path).catch(() => '')).slice(0, MAX_CARACTERES) });
      const semCodigo = prefixos.filter((x) => !todos.some((p) => p === x || p.startsWith(`${x}/`)));
      return res.json({ ...nova.comparar(blocos, n.ligacoes, files, codeMap), incompleta: todos.length > tecto, total: todos.length, semCodigo });
    } catch (error) {
      return falhou(res, error);
    }
  });

  app.post('/api/projects/:projectId/nova/diagrama', authMiddleware, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const ficheiro = String(req.body?.ficheiro || '');
      if (!DIAGRAMA.test(ficheiro)) throw new Error('Escolha um diagrama da pasta yourlab/diagrams.');
      const reader = await leitor(req.loadedProject);
      const diagrama = JSON.parse(await reader.readFile(ficheiro));
      const vindo = nova.deArchify(diagrama, String(req.body?.pai || ''));
      if (!vindo.blocos.length) throw new Error('Este diagrama não tem peças para trazer.');
      return res.json(await mudar(req, 'nova_diagrama', (project) => nova.aplicar(project, { op: 'blocos_importar', args: vindo }, quem(req))));
    } catch (error) {
      return falhou(res, error instanceof SyntaxError ? new Error('O ficheiro não é um diagrama que se consiga ler.') : error);
    }
  });

  app.post('/api/projects/:projectId/nova/estado', authMiddleware, loadProjectForUser, requireProjectManager, async (req, res) => {
    try {
      const estado = String(req.body?.estado || '');
      if (!ESTADOS.has(estado)) throw new Error('Estado desconhecido.');
      const aviso = { active: 'Projecto activo.', on_hold: 'Projecto em pausa.', arquivado: 'Projecto arquivado.', lixo: 'Projecto no lixo. O repositório não foi tocado.' }[estado];
      return res.json(await mudar(req, 'nova_estado', (project) => { project.status = estado; return { aviso }; }));
    } catch (error) {
      return falhou(res, error);
    }
  });
}

module.exports = { registerNovaRoutes };
