/**
 * The routes of the new pages (/projects/nova). One read, one write, one comparison.
 *
 *   GET  /api/projects/:projectId/nova            what the pages draw
 *   POST /api/projects/:projectId/nova            { op, args, rev } — one change, see lib/nova.js OPS
 *   GET  /api/projects/:projectId/nova/comparar   the drawing beside the code (?pai=blockId)
 *   POST /api/projects/:projectId/nova/trazer     — fill the pages with what yourlab/ already says
 *   POST /api/projects/:projectId/nova/diagrama   { ficheiro, pai } — bring the blocks of a diagram in
 *   POST /api/projects/:projectId/nova/criticar   { pai } — the AI asks about a drawing already made
 *   POST /api/projects/:projectId/nova/estado     { estado } — active · on_hold · arquivado · lixo
 */
const jornadas = require('../public/nova/jornada-quadro');
const nova = require('./nova');
const { trazer, completarJornadas } = require('./nova-trazer');
const codeMap = require('./code-map');
const workspaceSync = require('./workspace-sync');
const workspaceIo = require('./workspace-io');
const gitRepositories = require('./git-repositories');
const { recordAiRun } = require('./ai-runs');
const fs = require('fs').promises;
const path = require('path');
const dns = require('dns').promises;
const net = require('net');
const workItems = require('./work-items');
const projectAccess = require('./project-access');
const pesquisa = require('./pesquisa');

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

  app.get('/api/projects/:projectId/nova', authMiddleware, loadProjectForUser, async (req, res) => {
    const p = req.loadedProject;
    // Journeys brought in cut short get their text back, once, from the reading of the repository.
    // On a copy first: a visit that repairs nothing writes nothing.
    try {
      if (req.auth.user.role !== 'client' && completarJornadas({ nova: structuredClone(p.nova) }, p.workspace?.snapshot)) {
        const r = await mudar(req, 'nova_jornadas_completadas', (project) => { completarJornadas(project, project.workspace?.snapshot); return { aviso: '' }; });
        return res.json({ nova: r.nova });
      }
    } catch (error) { console.error('Jornadas por completar:', error.message); }
    return res.json({ nova: nova.paraQuemVe(p, req.auth.user) });
  });

  // ---- the house: rules and canvas questions, for every project
  const ficheiroCasa = path.join(dataDir, 'nova-casa.json');
  const lerCasa = fs.readFile(ficheiroCasa, 'utf8').then((t) => nova.definirCasa(JSON.parse(t))).catch(() => null);
  app.get('/api/projects/nova-casa', authMiddleware, interno, async (req, res) => { await lerCasa; return res.json({ casa: nova.verCasa() }); });
  app.put('/api/projects/nova-casa', authMiddleware, requireRole('super_admin'), async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só uma pessoa, na plataforma.' });
    try {
      const guardada = { regras: String(req.body?.regras ?? nova.verCasa().regras), ordem: req.body?.ordem || nova.verCasa().ordem, livro: req.body?.livro || nova.verCasa().livro, perguntas: req.body?.perguntas || Object.fromEntries(Object.values(nova.verCasa().perguntas).flat().filter((q) => q.mudada).map((q) => [q.id, q])) };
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
        const s = n.subs.find((x) => x.id === sub);
        const de = [`Projecto: ${project.name}.`, project.description, s && `Subprojecto: ${s.nome}. ${s.frase}`].filter(Boolean).join(' ');
        input = { modo: pedido, pergunta: q?.pergunta || '', resposta: respostas[q?.id]?.texto || '', canvas: [pedido === 'proposta' ? de : '', canvas].filter(Boolean).join('\n') };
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
        const pergunta = String(req.body?.pergunta || '').trim().slice(0, 400);
        const mais = String(req.body?.mais || '').trim().slice(0, 400);
        // With the search turned on, options come from what is true today. Without it, or if it fails, they still come, and say so.
        const fontes = pergunta.length >= 8 && (await pesquisa.estado(dataDir)).ligada ? await pesquisa.procurar(dataDir, `${pergunta} ${mais}`.trim()).catch(() => []) : [];
        const regras = nova.regrasDe(project).map((r) => `- ${r.texto}`).join('\n');
        input = { pergunta, mais, ...(fontes.length ? { fontes } : {}), projecto: [regras && `Regras do negócio, que nenhuma opção pode partir:\n${regras}`, canvas && `Canvas:\n${canvas}`, nova.paraCriticar(project, ''), n.alojamento.sitio && `Corre em: ${n.alojamento.sitio}.`, nova.verCasa().regras && `Regras da casa:\n${nova.verCasa().regras}`].filter(Boolean).join('\n\n') };
      } else if (pedido === 'pesquisar') {
        pack = 'comparar_fontes';
        const pergunta = String(req.body?.pergunta || '').trim().slice(0, 380);
        if (pergunta.length < 8) throw new Error('Escreva a pergunta a decidir.');
        input = { pergunta, projecto: [n.alojamento.sitio && `Corre em: ${n.alojamento.sitio}.`, nova.verCasa().regras && `Regras da casa:\n${nova.verCasa().regras}`].filter(Boolean).join('\n'), fontes: await pesquisa.procurar(dataDir, pergunta) };
      } else if (pedido === 'rascunho') {
        pack = 'rascunho_pagina';
        const aqui = (x) => !sub || !x.sub || x.sub === sub;
        const req1 = (project.requirements || []).filter((r) => r.type !== 'test_case' && (!sub || n.etiquetas[r.id] === sub)).slice(0, 80).map((r) => `- ${r.title}`).join('\n');
        const tipo = String(req.body?.tipo || '');
        const jaTem = { jornadas: n.jornadas.filter(aqui).map((j) => `- ${j.titulo}`), dados: n.entidades.filter(aqui).map((e) => `- ${e.nome}`), ciclo: n.ciclos.slice(0, 8).map((c) => `- ${c.meta}`), requisitos: [req1] }[tipo] || [];
        input = { tipo, projecto: [canvas && `Canvas:\n${canvas}`, nova.paraCriticar(project, n.blocos.find((b) => sub && b.sub === sub)?.id || ''), n.jornadas.length && `Jornadas:\n${n.jornadas.filter(aqui).slice(0, 10).map(jornadas.resumo).join('\n')}`, tipo !== 'requisitos' && req1 && `Requisitos:\n${req1}`].filter(Boolean).join('\n\n'), jaTem: jaTem.join('\n') };
      } else if (pedido === 'preparar') {
        pack = 'preparar_pedido';
        const raiz = n.blocos.find((b) => sub && b.sub === sub);
        input = { texto: String(req.body?.texto || '').slice(0, 1200), blocos: n.blocos.map((b) => b.id), projecto: [nova.paraCriticar(project, ''), raiz && nova.paraCriticar(project, raiz.id)].filter(Boolean).join('\n\n') };
      } else if (pedido === 'explicar') {
        pack = 'explicar';
        input = { nome: String(req.body?.nome || '').slice(0, 200), texto: String(req.body?.texto || '').slice(0, 14000) };
      } else if (pedido === 'melhorar') {
        pack = 'melhorar_texto';
        const campos = (Array.isArray(req.body?.campos) ? req.body.campos : []).slice(0, 10).map((c) => ({ id: String(c?.id || '').slice(0, 20), nome: String(c?.nome || '').slice(0, 200), ajuda: String(c?.ajuda || '').slice(0, 300), padrao: String(c?.padrao || ''), texto: String(c?.texto || '').trim().slice(0, 3000) })).filter((c) => c.id && c.texto);
        input = { titulo: String(req.body?.titulo || '').slice(0, 200), campos, texto: campos[0]?.texto || '', projecto: [`${project.name}. ${project.description || ''}`.trim(), ...nova.regrasDe(project).slice(0, 12).map((r) => `Regra: ${r.texto}`)].join('\n') };
      } else throw new Error('Pedido desconhecido.');
      const outcome = await runPack(pack, { projectId: project.id, snapshot: project.workspace?.snapshot || null, input });
      if (!outcome.error || (outcome.status || 400) >= 409) await recordAiRun({ updateStore, appendActivity }, project.id, req.auth.user.id, { title: { canvas_ajuda: 'Ajuda no canvas', tirar_de_texto: 'Separar um texto', opcoes_decisao: 'Preparar opções', comparar_fontes: 'Procurar opções actuais', rascunho_pagina: 'Rascunho de uma página', explicar: 'Explicar', preparar_pedido: 'Preparar um pedido', melhorar_texto: 'Melhorar um texto' }[pack], request: input.pergunta || input.nome || input.texto?.slice(0, 200) || '', outcome, error: outcome.error || '' }).catch(() => null);
      if (outcome.error) return res.status(outcome.status || 502).json({ message: outcome.error });
      return res.json({ ...outcome.result, ...(input.fontes ? { fontes: input.fontes.map(({ texto: _, ...f }) => f) } : {}), custoUsd: outcome.costUsd });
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

  app.get('/api/projects/nova-pesquisa', authMiddleware, interno, async (req, res) => res.json(await pesquisa.estado(dataDir)));
  app.put('/api/projects/nova-pesquisa', authMiddleware, requireRole('super_admin'), async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só uma pessoa, na plataforma.' });
    try { return res.json(await pesquisa.guardar(dataDir, req.body?.chave)); } catch (error) { return falhou(res, error); }
  });

  /** The phases written in the repository: their order is in the file names, so moving one renames them. */
  app.post('/api/projects/:projectId/nova/fases', authMiddleware, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const FASE = /^yourlab\/phases\/\d{2}-([a-z0-9-]+\.md)$/;
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      const reader = await leitor(req.loadedProject);
      const ha = (await reader.listTree('yourlab/phases', { limit: 200 })).filter((p) => FASE.test(p)).sort();
      const ordem = (Array.isArray(req.body?.ordem) ? req.body.ordem : []).map(String);
      if (!ordem.length || new Set(ordem).size !== ordem.length || ordem.some((p) => !ha.includes(p))) throw new Error('As fases mudaram entretanto. Leia o repositório de novo.');
      const fora = ha.filter((p) => !ordem.includes(p));
      if (fora.length > 1) throw new Error('Apague uma fase de cada vez.');
      const muda = ordem.map((p, i) => ({ de: p, para: `yourlab/phases/${String(i + 1).padStart(2, '0')}-${p.match(FASE)[1]}` })).filter((x) => x.de !== x.para);
      if (new Set([...ordem.filter((p) => !muda.some((m) => m.de === p)), ...muda.map((m) => m.para)]).size !== ordem.length) throw new Error('Há duas fases com o mesmo nome. Mude o nome de uma primeiro.');
      const files = await Promise.all(muda.map(async (m) => ({ path: m.para, content: await reader.readFile(m.de) })));
      const novos = new Set(muda.map((m) => m.para));
      await workspaceIo.writeFiles(dataDir, repository, files, fora.length ? 'yourlab: fase apagada' : 'yourlab: ordem das fases', { remove: [...fora, ...muda.map((m) => m.de)].filter((p) => !novos.has(p)) });
      const nomes = new Map(muda.map((m) => [m.de, m.para]));
      if (nomes.size) await mudar(req, 'nova_fases', (project) => {
        const l = workItems.getWorkItems(project);
        workItems.setWorkItems(project, l.map((t) => (t.sourceRefs?.some((r) => nomes.has(r.id)) ? { ...t, sourceRefs: t.sourceRefs.map((r) => (nomes.has(r.id) ? { ...r, id: nomes.get(r.id) } : r)) } : t)));
        return {};
      });
      return res.json({ aviso: fora.length ? 'Fase apagada. O texto fica no histórico do repositório.' : 'Ordem guardada no repositório.' });
    } catch (error) { return falhou(res, error); }
  });

  // ---- publishing: a person asks here; the project's server comes for it (lib/nova-ordens.js)
  const vistos = new Map();
  app.get('/api/projects/:projectId/nova/ordens', authMiddleware, interno, loadProjectForUser, (req, res) => res.json({ vistos: Object.fromEntries(['teste', 'producao'].map((a) => [a, vistos.get(`${req.params.projectId}:${a}`) || ''])) }));
  app.post('/api/projects/:projectId/nova/ordens', authMiddleware, loadProjectForUser, requireProjectManager, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Publicar é de uma pessoa, na plataforma.' });
    try {
      const op = req.body?.op === 'cancelar' ? 'ordem_cancelar' : 'ordem_pedir';
      return res.json(await mudar(req, `nova_${op}`, (project) => nova.aplicar(project, { op, args: req.body?.args }, { ...quem(req), doServidor: true })));
    } catch (error) { return falhou(res, error); }
  });
  app.get('/api/projects/:projectId/nova/ordens/seguinte', authMiddleware, loadProjectForUser, requireProjectManager, async (req, res) => {
    try {
      const ambiente = req.query.ambiente === 'producao' ? 'producao' : 'teste';
      vistos.set(`${req.params.projectId}:${ambiente}`, new Date().toISOString());
      res.type('text/plain');
      // Asked every minute: without an order, nothing is written.
      if (!nova.ler(req.loadedProject).ordens.some((o) => o.ambiente === ambiente && o.estado === 'pedida')) return res.send('');
      const { ordem } = await mudar(req, 'nova_ordem_levar', (project) => nova.aplicar(project, { op: 'ordem_levar', args: { ambiente } }, { ...quem(req), doServidor: true }));
      return res.send(ordem ? `${ordem.id} ${ordem.accao} ${ordem.commit}\n` : '');
    } catch (error) { return falhou(res, error); }
  });
  app.post('/api/projects/:projectId/nova/ordens/:ordemId', authMiddleware, loadProjectForUser, requireProjectManager, async (req, res) => {
    try {
      let saida = '';
      if (typeof req.body === 'string') saida = req.body;
      else for await (const parte of req) { saida += parte; if (saida.length > 200000) throw new Error('Texto grande de mais.'); }
      await mudar(req, 'nova_ordem_acabar', (project) => nova.aplicar(project, { op: 'ordem_acabar', args: { id: req.params.ordemId, ok: req.query.ok === '1', commit: String(req.query.commit || ''), saida } }, { ...quem(req), doServidor: true }));
      return res.json({ ok: true });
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

  app.post('/api/projects/:projectId/nova/trazer', authMiddleware, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      return res.json(await mudar(req, 'nova_trazer', (project) => trazer(project, project.workspace?.snapshot, quem(req))));
    } catch (error) {
      return falhou(res, error);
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
