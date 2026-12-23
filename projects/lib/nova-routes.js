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
const fs = require('fs').promises;
const path = require('path');
const dns = require('dns').promises;
const net = require('net');
const projectAccess = require('./project-access');

const MAX_LOCAL = 900;
const MAX_REMOTO = 120;
const MAX_CARACTERES = 400000;
const ESTADOS = new Set(['active', 'on_hold', 'arquivado', 'lixo']);
const DIAGRAMA = /^yourlab\/diagrams\/[\w.-]+\.json$/;
const TESTE = /(\.|\/)(test|spec|tests|__tests__)(\.|\/)/;

function registerNovaRoutes(app, deps) {
  const { runPack, authMiddleware, requireRole, loadProjectForUser, requireProjectEditor, requireProjectManager, updateStore, appendActivity, dataDir, textoDoDocumento = async (doc) => doc } = deps;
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
  const quem = (req) => ({ nome: req.auth.user.name || req.auth.user.email || '', quemId: req.auth.viaAccessKey ? '' : req.auth.user.id });
  const falhou = (res, error) => res.status(error.status || 400).json({ message: error.message });

  async function leitor(project) {
    const repository = gitRepositories.normalizeProjectRepository(project.repository);
    if (!repository) { const e = new Error('Este projecto não tem repositório ligado. Ligue um em Definições.'); e.status = 409; throw e; }
    return workspaceSync.pickReader(repository, { remoteClient });
  }

  app.get('/api/projects/:projectId/nova', authMiddleware, loadProjectForUser, (req, res) => res.json({ nova: nova.paraQuemVe(req.loadedProject, req.auth.user) }));

  // ---- the house: rules and canvas questions, for every project
  const ficheiroCasa = path.join(dataDir, 'nova-casa.json');
  const lerCasa = fs.readFile(ficheiroCasa, 'utf8').then((t) => nova.definirCasa(JSON.parse(t))).catch(() => null);
  app.get('/api/projects/nova-casa', authMiddleware, interno, async (req, res) => { await lerCasa; return res.json({ casa: nova.verCasa() }); });
  app.put('/api/projects/nova-casa', authMiddleware, requireRole('super_admin'), async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só uma pessoa, na plataforma.' });
    try {
      const guardada = { regras: String(req.body?.regras ?? nova.verCasa().regras), perguntas: req.body?.perguntas || Object.fromEntries(Object.values(nova.verCasa().perguntas).flat().filter((q) => q.mudada).map((q) => [q.id, q])) };
      const casa = nova.definirCasa(guardada);
      await fs.writeFile(ficheiroCasa, `${JSON.stringify(guardada, null, 2)}\n`);
      return res.json({ casa });
    } catch (error) { return falhou(res, error); }
  });

  /** Help from the AI that writes nothing: it answers, and the person keeps what they want. */
  app.post('/api/projects/:projectId/nova/ia', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const project = req.loadedProject;
      const { pedido } = req.body || {};
      const sub = String(req.body?.sub || '');
      const n = nova.ler(project);
      const respostas = n.canvas[sub]?.rascunho?.respostas || n.canvas[sub]?.emUso?.respostas || {};
      const perguntas = nova.perguntasDe(project, sub);
      const canvas = perguntas.filter((q) => respostas[q.id]?.texto).map((q) => `${q.pergunta} ${respostas[q.id].texto}`).join('\n');
      let pack;
      let input;
      if (pedido === 'aprofundar' || pedido === 'proposta') {
        const q = perguntas.find((x) => x.id === req.body?.pergunta);
        pack = 'canvas_ajuda';
        input = { modo: pedido, pergunta: q?.pergunta || '', resposta: respostas[q?.id]?.texto || '', canvas };
      } else if (pedido === 'texto') {
        pack = 'tirar_de_texto';
        const guardado = (project.documents || []).find((d) => d.id === req.body?.documento);
        const doc = guardado ? await textoDoDocumento(guardado, project.id) : null;
        const ata = (project.meetingMinutes || []).find((m) => m.id === req.body?.ata);
        const jaTem = [...(project.requirements || []).slice(0, 80).map((r) => `- ${r.title}`), ...(project.clarificationQuestions || []).slice(0, 30).map((q) => `- ${q.question}`)].join('\n');
        input = { texto: String(doc ? doc.contentMarkdown || doc.extractedText || '' : ata ? ata.rawText || ata.summary || '' : req.body?.texto || '').slice(0, 24000), so: String(req.body?.so || ''), jaTem };
        if (doc && !input.texto) throw new Error('Não consegui ler o texto deste ficheiro. Cole-o como texto.');
      } else if (pedido === 'opcoes') {
        pack = 'opcoes_decisao';
        input = { pergunta: String(req.body?.pergunta || '').slice(0, 400), projecto: [canvas && `Canvas:\n${canvas}`, nova.paraCriticar(project, ''), n.alojamento.sitio && `Corre em: ${n.alojamento.sitio}.`, nova.verCasa().regras && `Regras da casa:\n${nova.verCasa().regras}`].filter(Boolean).join('\n\n') };
      } else throw new Error('Pedido desconhecido.');
      const outcome = await runPack(pack, { projectId: project.id, snapshot: project.workspace?.snapshot || null, input });
      if (!outcome.error || (outcome.status || 400) >= 409) await recordAiRun({ updateStore, appendActivity }, project.id, req.auth.user.id, { title: { canvas_ajuda: 'Ajuda no canvas', tirar_de_texto: 'Separar um texto', opcoes_decisao: 'Preparar opções' }[pack], request: input.pergunta || '', outcome, error: outcome.error || '' }).catch(() => null);
      if (outcome.error) return res.status(outcome.status || 502).json({ message: outcome.error });
      return res.json({ ...outcome.result, custoUsd: outcome.costUsd });
    } catch (error) { return falhou(res, error); }
  });

  /** What only the client does: approve what was asked, answer what was shown. */
  app.post('/api/projects/:projectId/nova/cliente', authMiddleware, loadProjectForUser, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só uma pessoa responde.' });
    try {
      const { op, args } = req.body || {};
      if (!['aprovacao_responder', 'pergunta_responder'].includes(op)) throw new Error('Acção desconhecida.');
      return res.json(await mudar(req, `nova_${op}`, (project) => nova.aplicar(project, { op, args }, { ...quem(req), doServidor: true })));
    } catch (error) { return falhou(res, error); }
  });

  /** A subproject becomes a project of its own: the new one is created first, empty. */
  app.post('/api/projects/:projectId/nova/separar', authMiddleware, loadProjectForUser, requireProjectManager, async (req, res) => {
    try {
      let r = null;
      await updateStore(async (store) => {
        const origem = store.projects.find((p) => p.id === req.params.projectId);
        const destino = store.projects.find((p) => p.id === String(req.body?.para || ''));
        if (!origem || !destino || origem === destino || !projectAccess.canManageProject(req.auth.user, destino)) throw new Error('Projecto novo não encontrado.');
        r = nova.separar(origem, destino, String(req.body?.sub || ''), quem(req));
        for (const p of [origem, destino]) { p.updatedAt = new Date().toISOString(); appendActivity(store, { actorUserId: req.auth.user.id, projectId: p.id, action: 'nova_separar', details: r }); }
      });
      return res.json(r);
    } catch (error) { return falhou(res, error); }
  });

  // ---- signals: asked of the address now, or sent by the server with an access key
  const privado = (ip) => { const v = ip.replace(/^::ffff:/i, ''); return net.isIPv4(v) ? /^(0|10|127|169\.254|192\.168|192\.0\.0|198\.1[89]|2(2[4-9]|[3-5]\d))\.|^172\.(1[6-9]|2\d|3[01])\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(`${v}.`) : /^(::1?$|f[cd]|fe[89ab])/i.test(v); };
  app.post('/api/projects/:projectId/nova/sinais/ver', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const ambiente = req.body?.ambiente === 'teste' ? 'teste' : 'producao';
      let url;
      try { url = new URL(nova.ler(req.loadedProject).alojamento[ambiente]); } catch { throw new Error('Escreva primeiro o endereço, em Publicar.'); }
      // Only a public https address: the platform does not knock on doors inside its own network.
      if (url.protocol !== 'https:') throw new Error('O endereço tem de começar por https://.');
      const ips = await dns.lookup(url.hostname, { all: true }).catch(() => []);
      if (ips.some((x) => privado(x.address))) throw new Error('Este endereço é da rede interna. Só vejo endereços públicos.');
      const t = Date.now();
      let codigo = 0;
      let erro = ips.length ? '' : 'O endereço não existe.';
      if (!erro) try { const r = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'YourLab-sinais' } }); codigo = r.status; await r.body?.cancel(); } catch (e) { erro = e.name === 'TimeoutError' ? 'Não respondeu em 10 segundos.' : 'Não consegui ligar.'; }
      return res.json(await mudar(req, 'nova_sinal', (project) => nova.aplicar(project, { op: 'sinal_registar', args: { ambiente, demoraMs: Date.now() - t, codigo, erro } }, { ...quem(req), doServidor: true })));
    } catch (error) { return falhou(res, error); }
  });
  app.post('/api/projects/:projectId/nova/sinais', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const args = { ambiente: String(req.body?.ambiente || '') };
      for (const k of ['pedidos', 'erros', 'disco', 'carga']) if (req.body?.[k] !== undefined) { const v = Number(req.body[k]); if (!Number.isFinite(v) || v < 0) throw new Error(`${k} tem de ser um número.`); args[k] = v; }
      if (Object.keys(args).length < 2) throw new Error('Envie pelo menos um número: pedidos, erros, disco ou carga.');
      await mudar(req, 'nova_sinal', (project) => nova.aplicar(project, { op: 'sinal_registar', args }, { ...quem(req), doServidor: true }));
      return res.json({ ok: true });
    } catch (error) { return falhou(res, error); }
  });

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
      return res.json({ ...(await mudar(req, 'nova_criticar', (project) => nova.aplicar(project, { op: 'criticas_guardar', args: { pai, ...outcome.result } }, { ...quem(req), doServidor: true }))), custoUsd: outcome.costUsd });
    } catch (error) {
      return falhou(res, error);
    }
  });

  app.post('/api/projects/:projectId/nova', authMiddleware, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const op = String(req.body?.op || '');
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
