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
const nova = require('./nova');
const novaIA = require('./nova-ia');
const novoPedido = require('./nova-pedido');
const archifyDiagram = require('../public/archify-diagram');
const archify = require('./archify');
const pacotes = require('./nova-pacote');
const Campos = require('../public/nova/pacote-campos');
const promptRegistry = require('./prompt-registry');
const aiCases = require('./ai-cases');
const { trazer, completarJornadas, verAcerto, acertar } = require('./nova-trazer');
const codeMap = require('./code-map');
const codeOutline = require('./code-outline');
const codeNotes = require('./code-notes');
const sinc = require('./sincronizar');
const { emParalelo } = require('./em-paralelo');
const workspaceSync = require('./workspace-sync');
const workspaceIo = require('./workspace-io');
const gitRepositories = require('./git-repositories');
const { recordAiRun } = require('./ai-runs');
const fs = require('fs').promises;
const mockupSessions = require('./mockup-sessions');
const path = require('path');
const dns = require('dns').promises;
const net = require('net');
const workItems = require('./work-items');
const projectAccess = require('./project-access');
const pesquisa = require('./pesquisa');
const documentos = require('./nova-documentos');
const cadernos = require('./nova-caderno');
const motores = require('./motores');
const codigo = require('./nova-codigo');
const changes = require('./changes');
const gitLocal = require('./git-local');
const ecraVivo = require('./ecra-vivo');
const { registerEcraVivoRoutes } = require('./ecra-vivo-routes');
const PlanoCodigo = require('../public/nova/plano-codigo');
const { jaDesenhado } = require('./desenho-lido');
const { PACKS, ligadosDe } = require('./prompt-packs');
const Caderno = require('../public/nova/caderno');
const novaPagina = require('./nova-pagina');
const pecas = require('./nova-pecas');
const leitura = require('./canvas-leitura');
const { host } = require('./packs-canvas');

const MAX_LOCAL = 900;
// Eight at a time (lib/em-paralelo.js): a real project has some three hundred, and a third of them read said things that were not true.
const MAX_REMOTO = 400;
const MAX_CARACTERES = 400000;
const ESTADOS = new Set(['active', 'on_hold', 'arquivado', 'lixo']);
const DIAGRAMA = /^yourlab\/diagrams\/[\w.-]+\.json$/;
const TESTE = /(\.|\/)(test|spec|tests|__tests__)(\.|\/)/;

/** What passed, by its name: a question nobody answered is not a decision. */
function dizerPassadas(feitas) {
  const perguntas = feitas.filter((u) => u.aberta).length;
  const decisoes = feitas.length - perguntas;
  const partes = [decisoes && (decisoes === 1 ? 'uma decisão' : `${decisoes} decisões`), perguntas && (perguntas === 1 ? 'uma pergunta em aberto' : `${perguntas} perguntas em aberto`)].filter(Boolean);
  return partes.length ? `${feitas.length === 1 ? 'Passou' : 'Passaram'} ${partes.join(' e ')} para o projecto.` : 'Nada passou.';
}

function registerNovaRoutes(app, deps) {
  const { runPack, authMiddleware, requireRole, loadProjectForUser, requireProjectEditor, requireProjectManager, updateStore, appendActivity, dataDir, textoDoDocumento = async (doc) => doc, novoRequisito = null } = deps;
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
      // Every tick in a caderno is not news: the box itself says who and when.
      if (!/^nova_caderno_(marcar|nota|riscar|ordem)/.test(accao)) appendActivity(store, { actorUserId: req.auth.user.id, projectId: project.id, action: accao, details: { aviso: r?.aviso || r?.registo || '' } });
      resposta = { ...r, nova: nova.paraQuemVe(project, req.auth.user) };
    });
    return resposta;
  }
  const quem = (req) => ({ nome: `${req.auth.user.name || req.auth.user.email || ''}${req.auth.assistente ? ', pela IA' : ''}`, quemId: req.auth.viaAccessKey ? '' : req.auth.user.id });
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
  // Which model does what (lib/motores.js): read by the team, changed by who runs the platform.
  const verMotores = async () => { const [guardado, ligados] = await Promise.all([motores.ler(dataDir), ligadosDe(dataDir)]); return { ...motores.paraVer(guardado, ligados, { ...Object.fromEntries(Object.entries(PACKS).map(([k, p]) => [k, p.label])), desenhar_ecra: 'Desenhar a próxima versão de um ecrã' }) }; };
  app.get('/api/projects/nova-motores', authMiddleware, interno, async (req, res) => { try { return res.json(await verMotores()); } catch (error) { return falhou(res, error); } });
  app.put('/api/projects/nova-motores', authMiddleware, requireRole('super_admin'), async (req, res) => { try { await motores.guardar(dataDir, req.body || {}); return res.json(await verMotores()); } catch (error) { return falhou(res, error); } });
  /** Who answered, for the person who asked: the model, and why it was not the one this kind of work asks for. */
  const quemFoi = (o) => (o.quem ? { motor: o.quem.motor, nome: o.quem.nome, esforco: motores.ESFORCOS[o.quem.esforco] || '', modelo: o.model || o.quem.modelo, porque: o.quem.porque, emVezDe: o.quem.emVezDe ? motores.MOTORES[o.quem.emVezDe].nome : '' } : null);
  const pedeCad = (b) => ({ so: b?.so === 'plano' ? 'plano' : '', motor: motores.emEscolha(b?.motor) });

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

  /** What a request can be tied to, without any AI: to add by hand, and for when the AI does not answer. */
  app.post('/api/projects/:projectId/nova/ligaveis', authMiddleware, interno, loadProjectForUser, (req, res) => {
    try {
      const l = novoPedido.ligaveis(req.loadedProject, { sub: String(req.body?.sub || ''), texto: String(req.body?.texto || '').slice(0, 12000) });
      return res.json({ ...l, sugeridas: novoPedido.sugeridas(l) });
    } catch (error) { return falhou(res, error); }
  });

  /** Help from the AI that writes nothing: it answers, and the person keeps what they want. */
  app.post('/api/projects/:projectId/nova/ia', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const project = req.loadedProject;
      const { pedido } = req.body || {};
      // What only the server reads: a document's text, and what the internet says today.
      let textoLido = '';
      let fontes = [];
      if (pedido === 'texto') {
        const guardado = (project.documents || []).find((d) => d.id === req.body?.documento);
        const doc = guardado ? await textoDoDocumento(guardado, project.id) : null;
        const ata = (project.meetingMinutes || []).find((m) => m.id === req.body?.ata);
        textoLido = String(doc ? doc.contentMarkdown || doc.extractedText || '' : ata ? ata.rawText || ata.summary || '' : '');
        if (doc && !textoLido) throw new Error('Não consegui ler o texto deste ficheiro. Cole-o como texto.');
      }
      const pergunta = String(req.body?.pergunta || '').trim();
      // With the search turned on, options come from what is true today. Without it, or if it fails, they still come, and say so.
      if (pedido === 'opcoes' && pergunta.length >= 8 && (await pesquisa.estado(dataDir)).ligada) fontes = await pesquisa.procurar(dataDir, `${pergunta.slice(0, 400)} ${String(req.body?.mais || '').trim().slice(0, 400)}`.trim()).catch(() => []);
      if (pedido === 'pesquisar' && pergunta.length >= 8) fontes = await pesquisa.procurar(dataDir, pergunta.slice(0, 380));
      if (['criticar', 'codigo', 'leitura'].includes(pedido)) throw new Error('Pedido desconhecido.');
      const { pack, input } = novaIA.montar(project, req.body || {}, { fontes, textoLido });
      // «Ver tudo o que a IA recebe»: the same text the click would send, and nothing is sent.
      if (req.body?.soVer) { const v = await runPack(pack, { projectId: project.id, snapshot: project.workspace?.snapshot || null, input, soVer: true }); return v.error ? res.status(v.status || 400).json({ message: v.error }) : res.json({ texto: v.prompt || '' }); }
      const outcome = await runPack(pack, { projectId: project.id, snapshot: project.workspace?.snapshot || null, input, motor: String(req.body?.motor || '') });
      // On the request table a failure is told there and then, and the person goes on: it leaves nothing to unblock.
      const daMesa = outcome.error && ['perceber', 'diagrama'].includes(pedido);
      if (!daMesa && !outcome.falta && (!outcome.error || (outcome.status || 400) >= 409)) await recordAiRun({ updateStore, appendActivity }, project.id, req.auth.user.id, { title: novaIA.TITULOS[pack], request: input.pergunta || input.nome || input.texto?.slice(0, 200) || '', outcome, error: outcome.error || '' }).catch(() => null);
      if (outcome.error) return res.status(outcome.status || 502).json({ message: outcome.error, falta: outcome.falta || '' });
      return res.json({ ...outcome.result, quem: quemFoi(outcome), runId: outcome.runId || '', ...(input.ligaveis ? { ligaveis: input.ligaveis.itens } : {}), ...(input.fontes ? { fontes: input.fontes.map(({ texto: _, ...f }) => f) } : {}), custoUsd: outcome.costUsd });
    } catch (error) { return falhou(res, error); }
  });

  /**
   * What the functions of one file do (Desenho, nível 4). Each call explains as many as fit in one request
   * and says how many are left: the page goes on until there are none, and a person may stop at any time.
   */
  const ficheiroDoCodigo = async (req) => {
    const caminho = String(req.body?.ficheiro || '').replace(/^\/+/, '');
    if (!codeOutline.INDEXED.test(caminho) || caminho.split('/').some((p) => !p || p === '..' || p.startsWith('.'))) throw new Error('Este ficheiro não é código que se leia aqui.');
    const reader = await leitor(req.loadedProject);
    const content = String(await reader.readFile(caminho));
    return { content, outline: codeOutline.outlineOf(caminho, content) };
  };
  const dito = (outline, notas) => { const f = codeNotes.joinFile(outline, notas[outline.path]); return { path: f.path, d: f.d || '', o: f.o || '', symbols: f.symbols.map(({ d, o, c, old, h: marca, n }) => ({ n, h: marca, d, o, c, old })) }; };
  app.post('/api/projects/:projectId/nova/codigo/explicar', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const project = req.loadedProject;
      const { content, outline } = await ficheiroDoCodigo(req);
      const notas = await codeNotes.read(dataDir, project.id);
      const so = { missing: req.body?.soFalta === true };
      const espera = codeNotes.pending(outline, notas[outline.path], so);
      if (!espera.length) return res.json({ ficheiro: dito(outline, notas), faltam: 0, custoUsd: 0 });
      const vao = codeNotes.batch(outline, content, espera);
      const { pack, input } = novaIA.montar(project, { pedido: 'codigo', ficheiro: outline.path, lingua: outline.lang, sobre: outline.d, funcoes: vao });
      const outcome = await runPack(pack, { projectId: project.id, snapshot: null, input });
      if (outcome.error) return res.status(outcome.status || 502).json({ message: outcome.error });
      const todas = await codeNotes.keep(dataDir, project.id, outline, vao, outcome.result);
      // What the AI skipped twice would be asked for ever: `disse` tells the page whether to go on.
      return res.json({ ficheiro: dito(outline, todas), faltam: codeNotes.pending(outline, todas[outline.path], so).length, disse: outcome.result.itens.length, runId: outcome.runId || '', custoUsd: outcome.costUsd || 0 });
    } catch (error) { return falhou(res, error); }
  });
  /** A person's own words over what the comment or the AI says. */
  app.post('/api/projects/:projectId/nova/codigo/corrigir', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const { outline } = await ficheiroDoCodigo(req);
      return res.json({ ficheiro: dito(outline, await codeNotes.correct(dataDir, req.loadedProject.id, outline, String(req.body?.chave || ''), req.body?.faz)) });
    } catch (error) { return falhou(res, error); }
  });

  /**
   * «Preencher o projecto» (lib/nova-pacote.js): starts it, goes on with it, takes what a person
   * said is right and drops what they said is not. The writing runs behind; the page asks how it goes.
   */
  const aEncher = new Set();
  const gravarEm = (projectId) => async (fn) => { let r = null; await updateStore(async (store) => { const p = store.projects.find((x) => x.id === projectId); r = p ? fn(p) : null; }); return r && JSON.parse(JSON.stringify(r)); };
  async function encher(projectId, userId) {
    if (aEncher.has(projectId)) return;
    aEncher.add(projectId);
    try {
      const { ligada } = await pesquisa.estado(dataDir);
      await pacotes.encher({ projectId, gravar: gravarEm(projectId), runPack, procurar: ligada ? (q) => pesquisa.procurar(dataDir, q) : null });
    } finally { aEncher.delete(projectId); }
    const p = await gravarEm(projectId)((x) => nova.ler(x).pacote);
    if (p) await recordAiRun({ updateStore, appendActivity }, projectId, userId, { title: 'Preencher o projecto', outcome: { costUsd: p.custoUsd, result: { summary: `${p.itens.length} coisas por rever.` } }, error: p.estado === 'parado' ? p.erro : '' }).catch(() => null);
  }
  app.post('/api/projects/:projectId/nova/pacote', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Rever e aceitar é de uma pessoa.' });
    try {
      const { accao, itens, ids, motivo } = req.body || {};
      const id = req.params.projectId;
      const contar = (feitos, serviu) => Promise.all(feitos.filter((i) => i.run).map(async (i) => {
        await promptRegistry.recordOutcome(dataDir, i.run, serviu ? 'accepted' : 'discarded', id).catch(() => null);
        if (motivo || i.mudado) await aiCases.learn(dataDir, i.run, { motivo: motivo ? `${String(motivo).slice(0, 400)} (em «${Campos.emFrase(i).slice(0, 160)}»)` : '', final: i.mudado ? Campos.emFrase(i, i.dados) : '' }, req.auth.user.id).catch(() => null);
      }));
      if (accao === 'comecar' || accao === 'continuar') {
        if (aEncher.has(id)) throw new Error('A IA já está a preencher este projecto.');
        let contado = String(req.body?.contado || '').trim();
        const doc = (req.loadedProject.documents || []).find((d) => d.id === req.body?.documento);
        if (doc) { const lido = await textoDoDocumento(doc, id); contado = [contado, String(lido?.contentMarkdown || lido?.extractedText || '').trim()].filter(Boolean).join('\n\n'); }
        const r = await mudar(req, `nova_pacote_${accao}`, (project) => {
          pacotes.mexer(project, (n) => {
            if (accao === 'continuar') { if (!n.pacote) throw new Error('Não há nada para continuar.'); for (const [k, v] of Object.entries(n.pacote.feitos)) if (v.erro) delete n.pacote.feitos[k]; Object.assign(n.pacote, { estado: 'a_fazer', erro: '', mexeu: new Date().toISOString() }); return; }
            const respostas = (n.canvas['']?.rascunho || n.canvas['']?.emUso)?.respostas || {};
            if (contado.length < 30 && !Object.values(respostas).some((x) => x?.texto)) throw new Error('Conte primeiro, em duas ou três frases, o que é o projecto.');
            if (contado.length >= 30) n.ideia = contado.slice(0, 8000);
            n.pacote = pacotes.criar({ contado, pesquisar: req.body?.pesquisar !== false, nome: quem(req).nome, agora: new Date().toISOString() });
          });
          return { aviso: 'A IA começou a preencher o projecto.' };
        });
        encher(id, req.auth.user.id).catch(() => null);
        return res.json(r);
      }
      if (accao === 'aceitar') {
        let saiu;
        const r = await mudar(req, 'nova_pacote_aceitar', (project) => { saiu = pacotes.aceitar(project, itens, { ...quem(req), novoRequisito }); return { aviso: saiu.feitos.length ? `${saiu.feitos.length === 1 ? 'Entrou no projecto.' : `Entraram ${saiu.feitos.length} no projecto.`}` : '' }; });
        await contar(saiu.feitos, true);
        return res.json({ ...r, falhou: saiu.falhou });
      }
      if (accao === 'tirar') {
        let fora;
        const r = await mudar(req, 'nova_pacote_tirar', (project) => { fora = pacotes.tirar(project, ids); return { aviso: '' }; });
        await contar(fora, false);
        return res.json(r);
      }
      if (accao === 'largar') return res.json(await mudar(req, 'nova_pacote_largar', (project) => { pacotes.mexer(project, (n) => { n.pacote = null; n.rev += 1; }); return { aviso: 'Deitado fora.' }; }));
      if (accao === 'fechar') return res.json(await mudar(req, 'nova_pacote_fechar', (project) => { pacotes.fechar(project, quem(req)); return { aviso: 'Está tudo no projecto. Agora é construir.' }; }));
      throw new Error('Acção desconhecida.');
    } catch (error) { return falhou(res, error); }
  });

  /**
   * «Dividir em peças» (lib/nova-pecas.js): the AI cuts the project, a person changes what they want,
   * and the ones left become tasks in order. `pedir` keeps a draft; `criar` and `largar` end it.
   */
  /** The page Código: what the project says that weighs on the code, and the requests as they would leave now. */
  const ecrasVivos = registerEcraVivoRoutes(app, { updateStore, authMiddleware, interno, loadProjectForUser, requireProjectEditor, dataDir, remoteClient, mudar, quem, falhou });
  const verCodigo = (project, sub) => ({ fontes: codigo.fontes(project, sub).map(({ id, tipo, nome, texto, nomeTipo, h, caso }) => ({ id, tipo, nome, texto, nomeTipo, h, caso })), pedidos: codigo.pedidosDe(project, sub) });
  app.get('/api/projects/:projectId/nova/codigo', authMiddleware, interno, loadProjectForUser, async (req, res) => { try { const sub = String(req.query.sub || ''); const trocas = codigo.trocasDeNumero(req.loadedProject, sub); const ha = Object.keys(trocas).length > 0; if (ha) { codigo.trocarNumeros(req.loadedProject, sub, trocas); await updateStore(async (store) => { const p = store.projects.find((x) => x.id === req.params.projectId); if (p) codigo.trocarNumeros(p, sub, trocas); }); } return res.json({ ...verCodigo(req.loadedProject, sub), ...(ha ? { trocas } : {}) }); } catch (error) { return falhou(res, error); } });
  app.post('/api/projects/:projectId/nova/codigo', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const { accao, passo } = req.body || {};
      const sub = String(req.body?.sub || '');
      if (sub && !nova.ler(req.loadedProject).subs.some((s) => s.id === sub)) return res.status(404).json({ message: 'Esse subprojecto já não existe.' });
      if (accao === 'enviar') {
        if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Mandar escrever código é de uma pessoa.' });
        return res.json(await mudar(req, 'nova_codigo_enviar', (project) => { const ids = codigo.enviar(project, sub, req.body?.chaves, { ...quem(req), agora: new Date().toISOString() }); return { ids, aviso: ids.length === 1 ? 'O pedido está em Trabalho.' : `Os ${ids.length} pedidos estão em Trabalho, por ordem.` }; }));
      }
      // Where the repository is now, for the page to know if what it shows is still what is there.
      if (accao === 'sinc') {
        const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
        const c = codigo.plano(req.loadedProject, sub);
        const { content } = codigo.paraFicheiro(req.loadedProject, sub);
        const fotos = req.auth.viaAccessKey ? { aTirar: false, erro: '' } : ecrasVivos.porEmDia(req, sub);
        return res.json({ fotos: Object.fromEntries(c.ecras.filter((e) => e.fotos.length).map((e) => [e.id, e.fotos])), fotografias: fotos, sha: repository ? await changes.headAt({ repository, remoteClient }) : '', lido: c.lido?.sha || '', plano: !c.guardado ? 'nunca' : c.guardado.h === PlanoCodigo.marca(content) ? 'igual' : 'mudou' });
      }
      // The plan as a file of the repository. A person asks for it: it is a commit.
      if (accao === 'guardar') {
        if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Escrever no repositório é de uma pessoa.' });
        const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
        if (!repository) return res.status(409).json({ message: 'Este projecto não tem repositório ligado.' });
        const f = codigo.paraFicheiro(req.loadedProject, sub);
        await workspaceIo.writeFiles(dataDir, repository, [f], 'plano do código');
        return res.json(await mudar(req, 'nova_codigo_guardar', (project) => { codigo.mexer(project, sub, (c) => { c.guardado = { h: PlanoCodigo.marca(f.content), em: new Date().toISOString(), por: quem(req).nome }; }); return { aviso: `O plano está no repositório, em ${f.path}.` }; }));
      }
      if (accao === 'pedirFotos') {
        if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Mandar trabalhar a IA é de uma pessoa.' });
        return res.json(await mudar(req, 'nova_codigo_enviar', (project) => { const id = codigo.pedirFotos(project, sub, req.body?.ecras, { ...quem(req), agora: new Date().toISOString() }); return { id, aviso: 'O pedido está em Trabalho. Mande começar lá.' }; }));
      }
      // What the project already has: read from the repository and from the platform, without any AI.
      if (accao === 'ler') {
        const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
        let indice = null; const textos = new Map(); let sha = ''; let imagens = new Map();
        if (repository) {
          if (gitLocal.isRepo(repository.localPath)) await gitLocal.pull(repository.localPath);
          // The commit is asked before the files are read: if somebody writes in between, it is read again.
          [sha, imagens] = await Promise.all([changes.headAt({ repository, remoteClient }).catch(() => ''), changes.marcasAt({ repository, prefix: `${ecraVivo.PASTA}/`, remoteClient }).catch(() => new Map())]);
          const reader = await workspaceSync.pickReader(repository, { remoteClient });
          // One pass over the files serves the index and the reading.
          const guarda = { kind: reader.kind, ref: reader.ref, listTree: (...a) => reader.listTree(...a), readFile: async (p) => { const t = String(await reader.readFile(p)); textos.set(p, t); return t; } };
          indice = await codeOutline.buildCodeIndex(guarda);
          indice = indice.files.some((f) => f.symbols.length || /\.html?$/i.test(f.path)) ? codeNotes.join(indice, await codeNotes.read(dataDir, req.loadedProject.id).catch(() => ({}))) : null;
        }
        // The words on the drawn screens, in the version of now: what one presses there is part of the paths.
        const desenhos = new Map();
        for (const s of codigo.ecrasDesenhados(req.loadedProject)) { const html = s.iteracao ? await mockupSessions.loadIterationHtml({ dataDir, readJson: async (p) => JSON.parse(await fs.readFile(p, 'utf8')) }, req.loadedProject.id, s.iteracao).catch(() => '') : textos.get(s.ficheiro) || ''; if (html) desenhos.set(s.id, { html: html.replace(/<script\b[\s\S]*?<\/script>/gi, ''), versao: s.iteracao || s.ficheiro }); }
        let r = null;
        const saiu = await mudar(req, 'nova_codigo_ler', (project) => { r = codigo.lerExistente(project, sub, { indice, textos, desenhadas: jaDesenhado(project.workspace?.snapshot || {}).aplicacoes, sha, imagens, desenhos, quem: { ...quem(req), agora: new Date().toISOString() } }); return { aviso: '' }; });
        const muda = [r.novos && `${r.novos} ${r.novos === 1 ? 'coisa nova' : 'coisas novas'}`, r.escritos && `${r.escritos} do plano já ${r.escritos === 1 ? 'está escrita' : 'estão escritas'}`, r.ligadas && `${r.ligadas} ${r.ligadas === 1 ? 'ligação' : 'ligações'} ao que o projecto diz`, r.sairam && `${r.sairam} já não ${r.sairam === 1 ? 'está' : 'estão'} no código`].filter(Boolean);
        return res.json({ ...saiu, comCodigo: Boolean(indice), contas: r, aviso: `${indice ? 'Li o código' : 'Li o que já havia no projecto'}: ${muda.join(', ') || 'nada de novo'}.` });
      }
      // The AI says what the code does and which line of the project it keeps, a few at a time; the page asks until nothing is left.
      if (accao === 'perceber') {
        if (typeof runPack !== 'function') return res.status(503).json({ message: 'A IA não está ligada nesta instalação.' });
        const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
        const reader = repository ? await workspaceSync.pickReader(repository, { remoteClient }) : null;
        const salta = (Array.isArray(req.body?.salta) ? req.body.salta : []).map(String).slice(0, 700);
        const g = await codigo.porPerceber(req.loadedProject, sub, (p) => (reader && codeOutline.INDEXED.test(p) ? reader.readFile(p) : ''), { salta, outraVez: req.body?.outraVez === true });
        if (!g) return res.json({ nada: true, faltam: 0 });
        const o = await runPack(g.pack, { projectId: req.loadedProject.id, project: req.loadedProject, snapshot: req.loadedProject.workspace?.snapshot || null, input: g.input, motor: String(req.body?.motor || '') });
        await recordAiRun({ updateStore, appendActivity }, req.loadedProject.id, req.auth.user.id, { title: novaIA.TITULOS[g.pack], ...(o.error ? { error: o.error } : { outcome: o }) }).catch(() => null);
        if (o.error) return res.status(o.status || 502).json({ message: o.error, falta: o.falta || '' });
        let n = 0; let faltam = 0;
        const passou = [...salta, ...g.ids];
        const saiu = await mudar(req, 'nova_codigo_perceber', (project) => { n = codigo.juntarPercebido(project, sub, g.qual, o.result, g.ids); const f = PlanoCodigo.porPerceber(codigo.plano(project, sub), { outraVez: req.body?.outraVez === true }); const vistos = new Set(passou); faltam = [...f.modulos, ...f.ecras, ...f.pecas].filter((x) => !vistos.has(x.id)).length; return { aviso: '' }; });
        return res.json({ ...saiu, ditos: n, faltam, passou, quem: quemFoi(o), custoUsd: o.costUsd || 0, runId: o.runId || '' });
      }
      if (accao !== 'pedir') return res.status(400).json({ message: 'Não sei o que fazer com isso.' });
      if (typeof runPack !== 'function') return res.status(503).json({ message: 'A IA não está ligada nesta instalação.' });
      const mais = String(req.body?.mais || '');
      let project = req.loadedProject;
      let vieram = 0;
      let custoUsd = 0;
      let ultimo = null;
      let mal = '';
      const grupos = codigo.perguntas(project, { sub, passo, mais });
      for (const [i, g] of grupos.entries()) {
        // Each group reads what the one before it wrote: the interfaces are there before who uses them.
        const { pack, input } = i ? codigo.perguntas(project, { sub, passo, mais, so: g.modulos, ultimo: i === grupos.length - 1 })[0] : g;
        const o = await runPack(pack, { projectId: project.id, project, snapshot: project.workspace?.snapshot || null, input, motor: String(req.body?.motor || '') });
        await recordAiRun({ updateStore, appendActivity }, project.id, req.auth.user.id, { title: novaIA.TITULOS[pack], ...(o.error ? { error: o.error } : { outcome: o }) }).catch(() => null);
        if (o.error) { if (!vieram) return res.status(o.status || 502).json({ message: o.error, falta: o.falta || '' }); mal = o.error; break; }
        custoUsd += Number(o.costUsd) || 0;
        ultimo = o;
        const r = passo === 'tecnologia' ? { ...o.result, opcoes: await Promise.all(o.result.opcoes.map((x) => codigo.verBibliotecas(x))) } : o.result;
        await mudar(req, 'nova_codigo_pedir', (alvo) => { vieram += codigo.juntar(alvo, sub, passo, r); project = alvo; return { aviso: '' }; });
      }
      const nada = passo === 'ecras' ? 'A IA não encontrou mais nenhum ecrã.' : 'A IA não trouxe nada de novo.';
      return res.json({ nova: nova.paraQuemVe(project, req.auth.user), aviso: mal ? `Vieram ${vieram}, e depois parou: ${mal}` : vieram ? `${vieram === 1 ? 'Veio uma coisa nova' : `Vieram ${vieram} coisas novas`}. Leia, e mude o que quiser.` : nada, quem: quemFoi(ultimo), custoUsd, runId: ultimo.runId || '' });
    } catch (error) { return falhou(res, error); }
  });

  app.post('/api/projects/:projectId/nova/pecas', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Dividir e aceitar as peças é de uma pessoa.' });
    try {
      const { accao } = req.body || {};
      const project = req.loadedProject;
      if (accao === 'pedir') {
        if (typeof runPack !== 'function') return res.status(503).json({ message: 'A IA não está ligada nesta instalação.' });
        const { pack, input } = novaIA.montar(project, { pedido: 'pecas', parte: req.body.parte, primeiro: req.body.primeiro });
        const o = await runPack(pack, { projectId: project.id, project, snapshot: project.workspace?.snapshot || null, input });
        await recordAiRun({ updateStore, appendActivity }, project.id, req.auth.user.id, { title: 'Dividir em peças', ...(o.error ? { error: o.error } : { outcome: o }) }).catch(() => null);
        if (o.error) return res.status(o.status || 400).json({ message: o.error });
        if (!o.result.pecas.length) return res.status(422).json({ message: 'A IA não conseguiu dividir o projecto. Diga o que quer ver a funcionar primeiro, e tente outra vez.' });
        const titulo = new Map(pecas.requisitosTodos(project).map((r) => [r.id, r.titulo]));
        const { result } = o;
        return res.json(await mudar(req, 'nova_pecas_propostas', (alvo) => {
          const fora = [...result.fora, ...result.esquecidos.map((id) => ({ id, porque: 'A IA não disse onde entra.' }))].map((f) => ({ ...f, titulo: titulo.get(f.id) || f.id }));
          pacotes.mexer(alvo, (n) => { n.pecas = { em: new Date().toISOString(), run: o.runId || '', parte: input.parte, aMais: input.aMais, ...result, fora }; });
          return { aviso: `${result.pecas.length === 1 ? 'Uma peça' : `${result.pecas.length} peças`}, por ordem. Leia, mude o que quiser, e aceite.` };
        }));
      }
      if (accao === 'criar') {
        const { run } = nova.ler(project).pecas || {};
        let feitas;
        const r = await mudar(req, 'nova_pecas_criadas', (alvo) => { feitas = pecas.criar(alvo, req.body.pecas, { ...quem(req), trocar: req.body.trocar, frases: req.body.frases }); return { aviso: `${feitas.ids.length === 1 ? 'Uma peça' : `${feitas.ids.length} peças`} em Trabalho, por ordem.${feitas.trocadas ? ` ${feitas.trocadas === 1 ? 'Uma tarefa antiga saiu' : `${feitas.trocadas} tarefas antigas saíram`} do caminho.` : ''}` }; });
        if (run) await promptRegistry.recordOutcome(dataDir, run, 'accepted', project.id).catch(() => null);
        return res.json({ ...r, ids: feitas.ids });
      }
      // From a drawn sequence, or from the documents that are missing: no AI wrote these, and they join the same list.
      if (accao === 'pedidos') {
        const n = nova.ler(project);
        const seq = req.body.sequencia ? n.sequencias.find((s) => s.id === req.body.sequencia) : null;
        if (req.body.sequencia && !seq) throw new Error('Esta sequência já não existe.');
        const docs = documentos.pedidos(project, n, { ids: req.body.documentos, velhos: req.body.velhos, sabe: novaPagina.pagina(project, 'Canvas').texto });
        const vindas = Array.isArray(req.body.pecas) ? req.body.pecas : [];
        const serve = seq?.jornada ? n.jornadas.find((j) => j.id === seq.jornada)?.titulo || '' : '';
        // The documents go first: Claude reads them before it touches the code.
        const todas = [...docs, ...vindas.map((x) => ({ ...x, serve, precisa: (Array.isArray(x.precisa) ? x.precisa : []).map((n1) => Number(n1) + docs.length) }))];
        let feitas;
        const r = await mudar(req, 'nova_pecas_criadas', (alvo) => {
          feitas = pecas.criar(alvo, todas, { ...quem(req), manter: true });
          if (seq && vindas.length) pacotes.mexer(alvo, (m) => { const s = m.sequencias.find((x) => x.id === seq.id); s.tarefas = [...s.tarefas, ...feitas.ids.slice(docs.length)]; });
          return { aviso: `${feitas.ids.length === 1 ? 'Um pedido escrito' : `${feitas.ids.length} pedidos escritos`} em Trabalho, por ordem.` };
        });
        return res.json({ ...r, ids: feitas.ids });
      }
      if (accao === 'largar') return res.json(await mudar(req, 'nova_pecas_largadas', (alvo) => { pacotes.mexer(alvo, (n) => { n.pecas = null; }); return { aviso: 'Deitadas fora.' }; }));
      throw new Error('Acção desconhecida.');
    } catch (error) { return falhou(res, error); }
  });

  /** What only the client does: approve what was asked, answer what was shown. */
  app.post('/api/projects/:projectId/nova/cliente', authMiddleware, loadProjectForUser, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só uma pessoa responde.' });
    try {
      const { op, args } = req.body || {};
      if (!['aprovacao_responder', 'pergunta_responder', 'caderno_marcar_cliente', 'caderno_nota_cliente'].includes(op)) throw new Error('Acção desconhecida.');
      return res.json(await mudar(req, `nova_${op}`, (project) => nova.aplicar(project, { op, args }, { ...quem(req), doServidor: true })));
    } catch (error) { return falhou(res, error); }
  });

  /** Two people in the same meeting: each page asks for what the other marked. Nothing new, nothing sent. */
  app.get('/api/projects/:projectId/nova/caderno', authMiddleware, loadProjectForUser, (req, res) => {
    const vista = nova.paraQuemVe(req.loadedProject, req.auth.user);
    const c = vista.cadernos?.[String(req.query.sub || '')];
    if (!c) return res.json({ caderno: null });
    return res.json(String(c.v) === String(req.query.v) && c.escrever?.estado !== 'a_fazer' ? { igual: true } : { caderno: c });
  });

  /**
   * The caderno (lib/nova-caderno.js): to begin with it, to have the AI write the sheets, to have it read the
   * answers, and to pass to the project what a person says passes.
   */
  const aEscrever = new Set();
  async function escreverCaderno(projectId, userId, sub) {
    const k = `${projectId}/${sub}`;
    if (aEscrever.has(k)) return;
    aEscrever.add(k);
    try { await cadernos.escrever({ projectId, sub, gravar: gravarEm(projectId), runPack }); } finally { aEscrever.delete(k); }
    const w = await gravarEm(projectId)((x) => nova.ler(x).cadernos[sub]?.escrever || null);
    if (w) await recordAiRun({ updateStore, appendActivity }, projectId, userId, { title: 'Escrever o caderno', outcome: { costUsd: w.custoUsd, result: { summary: 'Caderno de decisões escrito, à espera de respostas.' } }, error: w.estado === 'parado' ? w.erro : '' }).catch(() => null);
  }
  app.post('/api/projects/:projectId/nova/caderno', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'O caderno é de pessoas.' });
    try {
      const { accao } = req.body || {};
      const sub = String(req.body?.sub || '');
      const id = req.params.projectId;
      const de = { ...quem(req), agora: new Date().toISOString() };
      if (accao === 'comecar' || accao === 'plano') {
        const doc = (req.loadedProject.documents || []).find((d) => d.id === req.body?.documento);
        let plano = String(req.body?.texto || '').trim();
        if (doc) { const lido = await textoDoDocumento(doc, id); plano = [plano, String(lido?.contentMarkdown || lido?.extractedText || '').trim()].filter(Boolean).join('\n\n'); if (!plano) throw new Error('Não consegui ler o texto deste ficheiro. Cole-o como texto.'); }
        if (plano.length > 60000) throw new Error(`Este plano tem ${plano.length} letras, e cabem 60000. Cole só a parte que interessa.`);
        const o = { nome: doc ? doc.title || doc.originalName || '' : plano ? 'Texto colado' : '', texto: plano };
        const comIA = req.body?.ia === true;
        const r = await mudar(req, 'nova_caderno_comecar', (project) => {
          if (accao === 'comecar') cadernos.comecar(project, { sub, plano: o, quem: de }); else pacotes.mexer(project, (n) => { if (!n.cadernos[sub]) throw new Error('Este projecto ainda não tem caderno.'); n.cadernos[sub].plano = o; n.cadernos[sub].v += 1; });
          if (comIA) cadernos.pedirFolhas(project, sub, [], pedeCad(req.body));
          return { aviso: comIA ? 'A IA está a escrever as folhas. Pode ir lendo.' : 'Caderno aberto.' };
        });
        if (comIA) escreverCaderno(id, req.auth.user.id, sub).catch(() => null);
        return res.json(r);
      }
      if (accao === 'escrever') {
        const r = await mudar(req, 'nova_caderno_escrever', (project) => { cadernos.pedirFolhas(project, sub, req.body?.folhas, pedeCad(req.body)); return { aviso: 'A IA está a escrever. Pode ir lendo.' }; });
        escreverCaderno(id, req.auth.user.id, sub).catch(() => null);
        return res.json(r);
      }
      if (accao === 'parar') return res.json(await mudar(req, 'nova_caderno_parar', (project) => { pacotes.mexer(project, (n) => { if (n.cadernos[sub]) { n.cadernos[sub].escrever = null; n.cadernos[sub].v += 1; } }); return { aviso: 'Parou. O que já escreveu fica.' }; }));
      // The coded boxes of the plan that are still missing, as the plan has them. No AI in this.
      if (accao === 'trazer') {
        const letra = /^[A-Z]$/.test(req.body?.letra || '') && Caderno.folha(req.body?.para)?.letra ? req.body.letra : '';
        return res.json(await mudar(req, 'nova_caderno_trazer', (project) => { const n1 = cadernos.trazer(project, sub, { letra, para: String(req.body?.para || ''), confusasTambem: true }); return { aviso: n1 ? `${n1 === 1 ? 'Entrou uma caixa' : `Entraram ${n1} caixas`}, com as palavras do plano.` : 'Já lá estavam todas.' }; }));
      }
      if (accao === 'ler') {
        const { pack, input } = novaIA.montar(req.loadedProject, { pedido: 'caderno_ler', sub });
        const o = await runPack(pack, { projectId: id, snapshot: req.loadedProject.workspace?.snapshot || null, input, motor: String(req.body?.motor || '') });
        await recordAiRun({ updateStore, appendActivity }, id, req.auth.user.id, { title: 'Ler as respostas do caderno', outcome: o, error: o.error || '' }).catch(() => null);
        if (o.error) return res.status(o.status || 502).json({ message: o.error });
        let postas = 0;
        const r = await mudar(req, 'nova_caderno_ler', (project) => { postas = cadernos.juntarLeitura(project, sub, o.result, de.agora); return { aviso: postas ? `A IA leu tudo, e deixou ${postas === 1 ? 'uma caixa nova' : `${postas} caixas novas`} para decidir.` : 'A IA leu tudo, e não encontrou nada por decidir.' }; });
        return res.json({ ...r, postas });
      }
      if (accao === 'passar') {
        let saiu;
        const r = await mudar(req, 'nova_caderno_passar', (project) => { saiu = cadernos.passar(project, { sub, chaves: Array.isArray(req.body?.chaves) ? req.body.chaves.map(String) : [] }, { ...de, novoRequisito }); return { aviso: dizerPassadas(saiu.feitas) }; });
        return res.json({ ...r, falhou: saiu.falhou, feitas: saiu.feitas.length });
      }
      throw new Error('Acção desconhecida.');
    } catch (error) { return falhou(res, error); }
  });

  /**
   * The canvas, read: one aspect of ours, or a competitor on the same canvas. The answer is checked
   * word by word (lib/packs-canvas.js) before it is kept, and always says when and from what.
   */
  app.post('/api/projects/:projectId/nova/canvas', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const project = req.loadedProject;
      const { accao } = req.body || {};
      const n = nova.ler(project);
      const id = String(req.body?.id || '');
      const c = accao === 'concorrente' ? n.concorrentes.find((x) => x.id === id) : null;
      if (accao === 'concorrente' && !c) throw new Error('Concorrente não encontrado.');
      if (accao !== 'ler' && accao !== 'concorrente') throw new Error('Acção desconhecida.');
      let fontes = [];
      const colado = String(req.body?.texto || '').trim();
      if (c) {
        if (colado) {
          if (colado.length > 20000) throw new Error(`Este texto tem ${colado.length} letras, e cabem 20000. Cole só o que interessa.`);
          // Cut in pages the size of a search result: every one names him, because a person said it is about him.
          fontes = colado.replace(/\s+/g, ' ').match(/.{1,1400}(?:\s|$)/g).map((t, i) => ({ n: i + 1, titulo: `${c.nome}, texto colado`, url: String(req.body?.url || '').trim() || c.site, texto: t, data: new Date().toISOString().slice(0, 10), colado: true }));
        } else {
          const site = host(c.site);
          const voltas = await Promise.allSettled(leitura.pesquisasDe({ nome: c.nome, site, faz: c.faz }).map((p) => pesquisa.procurar(dataDir, p.pergunta, { sitios: p.sitios || [] })));
          fontes = leitura.juntarPaginas(voltas.filter((v) => v.status === 'fulfilled').map((v) => v.value));
          if (!fontes.length) { const mau = voltas.find((v) => v.status === 'rejected'); if (mau) throw mau.reason; }
        }
      }
      const { pack, input } = novaIA.montar(project, c ? { pedido: 'canvas_concorrente', nome: c.nome, site: c.site, faz: c.faz } : { pedido: 'canvas_ler', aspecto: req.body?.aspecto }, { fontes });
      const o = await runPack(pack, { projectId: project.id, snapshot: project.workspace?.snapshot || null, input });
      if (!o.error || (o.status || 400) >= 409) await recordAiRun({ updateStore, appendActivity }, project.id, req.auth.user.id, { title: novaIA.TITULOS[pack], request: c ? c.nome : input.aspecto, outcome: o, error: o.error || '' }).catch(() => null);
      if (o.error) return res.status(o.status || 502).json({ message: o.error });
      const em = new Date().toISOString();
      if (c) {
        const quantos = Object.keys(o.result.aspectos).length;
        if (!quantos) throw Object.assign(new Error(`Li ${fontes.length === 1 ? 'uma página' : `${fontes.length} páginas`}, e nenhuma prova nada sobre ${c.nome}. Junte o endereço do site, ou cole o texto de uma página dele.`), { status: 422 });
        const r = await mudar(req, 'nova_concorrente_lido', (p) => { pacotes.mexer(p, (m) => nova.mercado.guardarConcorrente(m, c.id, o.result.aspectos, { em, paginas: colado ? 1 : fontes.length, soma: Boolean(colado) })); return { aviso: `${c.nome}: ${o.result.summary.split(': ').pop()}` }; });
        return res.json(r);
      }
      if (!o.result.sentido) throw Object.assign(new Error('A IA só devolveu frases que servem a qualquer projecto, e não as guardei. Responda a um dos pontos por preencher e tente outra vez.'), { status: 422 });
      const r = await mudar(req, 'nova_canvas_lido', (p) => { pacotes.mexer(p, (m) => nova.mercado.guardarLeitura(m, o.result, { em, run: o.runId || '', marca: leitura.marcaDe(input.fontes) })); return { aviso: '' }; });
      return res.json(r);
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
      const outcome = await runPack('criticar_desenho', { projectId: req.params.projectId, snapshot: req.loadedProject.workspace?.snapshot || null, input: novaIA.montar(req.loadedProject, { pedido: 'criticar', pai }).input });
      await recordAiRun({ updateStore, appendActivity }, req.params.projectId, req.auth.user.id, { title: 'Crítica ao desenho', target: nome, outcome, error: outcome.error || '' }).catch(() => null);
      if (outcome.error) return res.status(outcome.status || 502).json({ message: outcome.error });
      return res.json({ ...(await mudar(req, 'nova_criticar', (project) => nova.aplicar(project, { op: 'criticas_guardar', args: { pai, ...outcome.result } }, { ...quem(req), doServidor: true }))), runId: outcome.runId || '', custoUsd: outcome.costUsd });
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
      const reader = await leitor(req.loadedProject);
      const tecto = reader.kind === 'local' ? MAX_LOCAL : MAX_REMOTO;
      const arvore = await reader.listTree('', { limit: 20000 });
      // Nobody said yet where the code of this level is: instead of stopping, say where it probably is, for a person to confirm.
      if (!prefixos.length) {
        const cima = n.blocos.find((b) => b.id === pai);
        const diagramas = (req.loadedProject.workspace?.snapshot?.diagrams || []).filter((d) => d.kind === 'architecture' && d.format === 'archify').map((d) => ({ titulo: d.title, blocos: nova.deArchify(archifyDiagram.parse(d.source).diagram).blocos }));
        const pecas = nova.ondeEsta(blocos, { dentro: cima?.ficheiros || [], caminhos: arvore.filter((p) => !TESTE.test(p) && !/(^|\/)(node_modules|dist|vendor)\//.test(p)), diagramas });
        return res.json({ porDizer: { pecas, dentro: cima?.ficheiros || [] } });
      }
      const todos = arvore.filter((p) => codeMap.SOURCE.test(p) && !TESTE.test(p) && prefixos.some((x) => p === x || p.startsWith(`${x}/`)));
      const files = await emParalelo(todos.slice(0, tecto), async (path) => ({ path, content: String(await reader.readFile(path).catch(() => '')).slice(0, MAX_CARACTERES) }));
      // A style sheet, a page or a runbook is there, and imports nothing: only what is in no place at all is missing.
      const semNada = prefixos.filter((x) => !arvore.some((p) => p === x || p.startsWith(`${x}/`)));
      const ha = await emParalelo(semNada, async (x) => Boolean(await reader.readFile(x).catch(() => '')) || (await reader.listTree(`${x}/`).catch(() => [])).length > 0);
      const semCodigo = semNada.filter((_, i) => !ha[i]);
      return res.json({ ...nova.comparar(blocos, n.ligacoes, files, codeMap, { porLer: todos.slice(tecto) }), incompleta: todos.length > tecto, total: todos.length, semCodigo });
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

  // O desenho das páginas passa a ser o do repositório. Primeiro mostra-se o que muda; só muda com o sim.
  app.get('/api/projects/:projectId/nova/acerto', authMiddleware, loadProjectForUser, requireProjectEditor, (req, res) => {
    try {
      const { alvo, casados, cobertos, ...ver } = verAcerto(req.loadedProject, req.loadedProject.workspace?.snapshot);
      return res.json(ver);
    } catch (error) {
      return falhou(res, error);
    }
  });
  app.post('/api/projects/:projectId/nova/acerto', authMiddleware, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const ficam = Array.isArray(req.body?.ficam) ? req.body.ficam.map(String) : [];
      return res.json(await mudar(req, 'nova_acerto', (project) => acertar(project, project.workspace?.snapshot, quem(req), { ficam })));
    } catch (error) {
      return falhou(res, error);
    }
  });

  /**
   * «Sincronizar o repositório»: lê os documentos e o código, e deixa pronta a proposta do que muda no desenho.
   * Não escreve no repositório. A IA só entra pelo que é novo; `{ ia: false }` passa sem ela, e `{ outraVez: true }` lê mesmo que nada tenha mudado.
   */
  const aSincronizar = new Map(); // um projecto de cada vez: dois cliques são o mesmo pedido
  const lerTudo = async (req) => {
    const project0 = req.loadedProject; const repository = gitRepositories.normalizeProjectRepository(project0.repository);
    if (!repository) throw Object.assign(new Error('Este projecto não tem repositório ligado. Ligue um em Definições do projecto.'), { status: 409 });
    const workspace = await workspaceIo.syncProject({ dataDir, updateStore, appendActivity }, project0.id, repository, req.auth.user.id, (snapshot, source) => ({ action: 'workspace_synced', details: { files: snapshot.files.length, findings: snapshot.findings.length, source } }));
    const project = { ...project0, workspace }; const { snapshot } = workspace;
    const indice = await codeOutline.buildCodeIndex(await workspaceSync.pickReader(repository, { remoteClient }));
    const antes = await sinc.ler(dataDir, project.id); const marca = sinc.marcaDe(indice, snapshot);
    if (antes && antes.marca === marca && antes.versao === sinc.VERSAO && req.body?.outraVez !== true && !(req.body?.ia !== false && antes.ia?.erro)) return { ...antes, lido: new Date().toISOString(), igual: true };
    const pedirIA = req.body?.ia === false || typeof runPack !== 'function' ? null : async (input) => {
      const { pack } = novaIA.montar(project, { pedido: 'leitura', lido: input }); const outcome = await runPack(pack, { projectId: project.id, snapshot, input });
      if (!outcome.error || (outcome.status || 400) >= 409) await recordAiRun({ updateStore, appendActivity }, project.id, req.auth.user.id, { title: novaIA.TITULOS[pack], request: input.nome, outcome, error: outcome.error || '' }).catch(() => null);
      return outcome;
    };
    const proposta = await sinc.sincronizar({ project, indice, snapshot, pedirIA, hoje: new Date().toLocaleDateString('pt-PT') });
    const agora = new Date().toISOString();
    return sinc.guardar(dataDir, project.id, { ...proposta, versao: sinc.VERSAO, em: agora, lido: agora, por: quem(req).nome, usada: '' });
  };
  app.post('/api/projects/:projectId/nova/sincronizar', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    const { id } = req.loadedProject;
    try {
      if (!aSincronizar.has(id)) aSincronizar.set(id, lerTudo(req).finally(() => aSincronizar.delete(id)));
      return res.json({ leitura: sinc.paraVer(await aSincronizar.get(id)) });
    } catch (error) { return falhou(res, error); }
  });
  app.get('/api/projects/:projectId/nova/sincronizar', authMiddleware, interno, loadProjectForUser, async (req, res) => {
    try {
      const p = await sinc.ler(dataDir, req.loadedProject.id);
      const ver = String(req.query?.ficheiro || ''); if (ver) return res.json({ ficheiro: p?.ficheiros.find((f) => f.path === ver) || null });
      return res.json({ leitura: sinc.paraVer(p) });
    } catch (error) { return falhou(res, error); }
  });
  /** O sim: os diagramas e a página do estado actual vão para o repositório num só gesto, e o Desenho das páginas passa a ser esse. */
  app.post('/api/projects/:projectId/nova/sincronizar/usar', authMiddleware, interno, loadProjectForUser, requireProjectEditor, async (req, res) => {
    try {
      const project = req.loadedProject; const repository = gitRepositories.normalizeProjectRepository(project.repository); const p = await sinc.ler(dataDir, project.id);
      if (!repository || !p?.ficheiros?.length) throw new Error('Não há nenhuma leitura à espera. Sincronize primeiro.');
      if (req.body?.em !== p.em) throw Object.assign(new Error('Entretanto fez-se outra leitura. Veja a mais recente antes de a usar.'), { status: 409 });
      // Alguém pode ter mudado um diagrama desde a leitura: não se escreve por cima.
      const reader = await workspaceSync.pickReader(repository, { remoteClient }); const eram = new Map((project.workspace?.snapshot?.diagrams || []).map((d) => [d.file, d.source]));
      for (const f of p.ficheiros.filter((x) => eram.has(x.path))) if (String(await reader.readFile(f.path)).trim() !== String(eram.get(f.path)).trim()) throw Object.assign(new Error(`${f.path} mudou no repositório depois desta leitura. Sincronize de novo.`), { status: 409 });
      const maus = archify.checkFiles(p.ficheiros); if (maus.length) throw new Error(`Um diagrama não se consegue desenhar, e por isso não escrevi nada:\n${maus[0].problems}`);
      const escrito = await workspaceIo.writeFiles(dataDir, repository, p.ficheiros, 'yourlab: o desenho, lido do código');
      const workspace = await workspaceIo.syncProject({ dataDir, updateStore, appendActivity }, project.id, repository, req.auth.user.id, () => ({ action: 'nova_sincronizar', details: { aviso: `Desenho lido do código: ${p.ficheiros.length} ficheiros.` } }));
      const r = await mudar(req, 'nova_acerto', (x) => acertar(x, workspace.snapshot, quem(req), { ficam: nova.ler(x).soDaqui }));
      // O desenho mudou, e a marca também: fica já como lida, para a próxima não dizer que há novidades.
      const indice = await codeOutline.buildCodeIndex(reader);
      const depois = await sinc.guardar(dataDir, project.id, { ...p, marca: sinc.marcaDe(indice, workspace.snapshot), ficheiros: [], mudou: { entram: [], saem: [], mudam: [], setas: { entram: 0, saem: 0 } }, nada: true, usada: new Date().toISOString() });
      return res.json({ ...r, leitura: sinc.paraVer(depois), escritos: escrito.paths, git: escrito.git || null, aviso: `O desenho lido do código está no repositório (${escrito.paths.length} ficheiros) e no Desenho. O de antes ficou em Versões.` });
    } catch (error) { return falhou(res, error); }
  });

  app.post('/api/projects/:projectId/nova/estado', authMiddleware, loadProjectForUser, requireProjectManager, async (req, res) => {
    try {
      const estado = String(req.body?.estado || '');
      if (!ESTADOS.has(estado)) throw new Error('Estado desconhecido.');
      const aviso = { active: 'Projecto activo.', on_hold: 'Projecto em pausa.', arquivado: 'Projecto arquivado.', lixo: 'Projecto no lixo. O repositório não foi tocado.' }[estado];
      return res.json(await mudar(req, 'nova_estado', (project) => {
        project.status = estado;
        // Out of sight, and out of work: nothing is built in a project nobody sees. It does not start again by itself.
        if (estado !== 'active') pacotes.mexer(project, (n) => { if (n.construcao.estado === 'ligada') Object.assign(n.construcao, { estado: 'parada', motivo: 'O projecto saiu da lista. Quando o trouxer de volta, carregue em Continuar.' }); });
        return { aviso };
      }));
    } catch (error) {
      return falhou(res, error);
    }
  });
}

module.exports = { registerNovaRoutes };
