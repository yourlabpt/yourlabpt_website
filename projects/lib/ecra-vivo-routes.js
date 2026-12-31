/**
 * The screens as the application shows them today (lib/ecra-vivo.js): where each one is seen, and its pictures.
 *
 *   POST …/nova/codigo/site        { sub, ecra }               is its published address alive, and can it be framed?
 *   GET  …/nova/codigo/foto        ?sub&ecra&id | &fic         one picture
 *   POST …/nova/codigo/fotos       { sub, ecra, tam, dados }   a person puts one there (base64)
 *   POST …/nova/codigo/fotos/tirar { sub, ecra, id }
 *   POST …/nova/codigo/fotografar  { sub, ecras }              the server's browser goes to the published address
 */
const nova = require('./nova');
const codigo = require('./nova-codigo');
const vivo = require('./ecra-vivo');
const changes = require('./changes');
const PC = require('../public/nova/plano-codigo');
const gitRepositories = require('./git-repositories');

function registerEcraVivoRoutes(app, { authMiddleware, interno, loadProjectForUser, requireProjectEditor, dataDir, remoteClient, mudar, quem, falhou, updateStore, fotografar = vivo.fotografar }) {
  const base = '/api/projects/:projectId/nova/codigo';
  const ver = [authMiddleware, interno, loadProjectForUser];
  const mexer = [...ver, requireProjectEditor];
  const oEcra = (project, sub, id) => { const e = codigo.plano(project, String(sub || '')).ecras.find((x) => x.id === id); if (!e) { const m = new Error('Esse ecrã já não está no plano.'); m.status = 404; throw m; } return e; };
  const casaDe = (project) => { const a = nova.ler(project).alojamento; return [a.producao, a.teste].find((x) => /^https?:\/\//i.test(x || '')) || ''; };
  const agora = () => new Date().toISOString();

  /** How to photograph a screen that is a page of the repository, from its files; null when it is not one. */
  async function daPagina(project) {
    const repository = gitRepositories.normalizeProjectRepository(project.repository);
    const sha = repository && await changes.headAt({ repository, remoteClient }).catch(() => '');
    const nomes = sha ? await changes.nomesDoCommit({ repository, sha, remoteClient }).catch(() => new Set()) : new Set();
    const ler = (file) => changes.doCommit({ repository, sha, file, remoteClient }).catch(() => null);
    return async (e) => {
      if (!sha || !/\.html?$/i.test(e.cod?.fic || '')) return null;
      const html = String(await ler(e.cod.fic) || '');
      if (!html || vivo.porMontar(html)) return null;
      const raiz = vivo.raizDaPagina(e.cod.fic, html, (f) => nomes.has(f));
      return { id: e.id, pagina: raiz ? e.cod.fic.slice(raiz.length + 1) : e.cod.fic, ler: (f) => ler(raiz ? `${raiz}/${f}` : f) };
    };
  }
  /**
   * The pages of the repository are photographed by themselves, in the background, when they have no picture or their code
   * changed: whoever opens the page sees them, and does not wait. Once for each reading; without a browser here, it says so.
   */
  const aTirar = new Map(); // project/sub → { sha, a, erro }
  function porEmDia(req, sub) {
    const project = req.loadedProject;
    const k = `${project.id}/${sub}`;
    const c = codigo.plano(project, sub);
    const antes = aTirar.get(k);
    const faltam = c.ecras.filter((e) => PC.existe(e) && /\.html?$/i.test(e.cod.fic) && (!e.fotos.length || (PC.fotoDe(e).de === 'pagina' && PC.fotoVelha(e, PC.fotoDe(e)))));
    if (!faltam.length || !c.lido?.sha || antes?.a || antes?.sha === c.lido.sha) return { aTirar: Boolean(antes?.a), erro: faltam.length ? antes?.erro || '' : '' };
    const estado = { sha: c.lido.sha, a: true, erro: '' };
    aTirar.set(k, estado);
    (async () => {
      const paginas = await daPagina(project);
      const l = (await Promise.all(faltam.slice(0, 24).map(paginas))).filter(Boolean);
      // Four at a time, so that the first ones are seen while the others are taken.
      for (let i = 0; i < l.length; i += 4) {
        const { fotos } = await fotografar(l.slice(i, i + 4));
        const novas = [];
        for (const f of fotos) novas.push({ id: await vivo.guardar(dataDir, project.id, f.bytes), ecra: f.id, tam: f.tam, de: 'pagina' });
        let saem = [];
        await updateStore(async (store) => { const p = store.projects.find((x) => x.id === project.id); if (p) saem = codigo.porFotos(p, sub, novas, { agora: agora(), semRev: true }); });
        await vivo.apagar(dataDir, project.id, saem);
      }
    })().catch((e) => { estado.erro = e.message; }).finally(() => { estado.a = false; });
    return { aTirar: true, erro: '' };
  }

  app.post(`${base}/site`, ...ver, async (req, res) => {
    try {
      const url = vivo.enderecoDe(oEcra(req.loadedProject, req.body?.sub, req.body?.ecra), casaDe(req.loadedProject));
      if (!url) return res.json({ url: '', casa: casaDe(req.loadedProject) });
      const r = await vivo.espreitar(url).catch((e) => ({ url, moldura: false, codigo: 0, erro: e.message }));
      return res.json({ ...r, url, casa: casaDe(req.loadedProject) });
    } catch (error) { return falhou(res, error); }
  });

  app.get(`${base}/foto`, ...ver, async (req, res) => {
    try {
      const e = oEcra(req.loadedProject, req.query.sub, req.query.ecra);
      const f = e.fotos.find((x) => (req.query.fic ? x.fic === req.query.fic : x.id && x.id === req.query.id));
      let bytes = null;
      if (f?.de === 'repositorio' && f.fic.startsWith(`${vivo.PASTA}/`)) {
        const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
        const sha = codigo.plano(req.loadedProject, String(req.query.sub || '')).lido?.sha;
        bytes = repository && (sha ? await changes.doCommit({ repository, sha, file: f.fic, remoteClient }) : await changes.bytesAt({ repository, ref: repository.defaultBranch || 'main', file: f.fic, remoteClient }));
      } else if (f?.id) bytes = await vivo.ler(dataDir, req.loadedProject.id, f.id);
      const tipo = bytes && vivo.tipoDe(bytes);
      if (!tipo) return res.status(404).json({ message: 'Essa fotografia já não existe.' });
      return res.set({ 'Content-Type': tipo, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400' }).send(bytes);
    } catch (error) { return falhou(res, error); }
  });

  app.post(`${base}/fotos`, ...mexer, async (req, res) => {
    try {
      const sub = String(req.body?.sub || '');
      const e = oEcra(req.loadedProject, sub, req.body?.ecra);
      const id = await vivo.guardar(dataDir, req.loadedProject.id, Buffer.from(String(req.body?.dados || ''), 'base64'));
      let saem = [];
      const r = await mudar(req, 'nova_codigo_foto', (project) => { saem = codigo.porFotos(project, sub, [{ id, ecra: e.id, tam: req.body?.tam === 'largo' ? 'largo' : 'tele', de: 'mao' }], { ...quem(req), agora: agora() }); return { aviso: `Fotografia de ${e.codigo} ${e.nome} guardada.` }; });
      await vivo.apagar(dataDir, req.loadedProject.id, saem);
      return res.json(r);
    } catch (error) { return falhou(res, error); }
  });
  app.post(`${base}/fotos/tirar`, ...mexer, async (req, res) => {
    try {
      const sub = String(req.body?.sub || '');
      const e = oEcra(req.loadedProject, sub, req.body?.ecra);
      const id = String(req.body?.id || '');
      if (!e.fotos.some((f) => f.id && f.id === id)) throw new Error('Essa fotografia vem do repositório: tira-se lá.');
      const r = await mudar(req, 'nova_codigo_foto', (project) => { codigo.mexer(project, sub, (c) => { const x = c.ecras.find((y) => y.id === e.id); if (x) x.fotos = x.fotos.filter((f) => f.id !== id); }); return { aviso: 'Fotografia tirada.' }; });
      await vivo.apagar(dataDir, req.loadedProject.id, [id]);
      return res.json(r);
    } catch (error) { return falhou(res, error); }
  });

  app.post(`${base}/fotografar`, ...mexer, async (req, res) => {
    try {
      const sub = String(req.body?.sub || '');
      const casa = casaDe(req.loadedProject);
      const quer = Array.isArray(req.body?.ecras) ? req.body.ecras : [];
      const c = codigo.plano(req.loadedProject, sub);
      const l = [];
      const paginas = await daPagina(req.loadedProject);
      for (const e of c.ecras.filter((x) => (quer.length ? quer.includes(x.id) : x.cod && !x.cod.saiu))) {
        if (l.length >= 12) break;
        const url = vivo.enderecoDe(e, casa);
        const x = url ? { id: e.id, url } : await paginas(e);
        if (x) l.push(x);
      }
      if (!l.length) throw new Error(casa ? 'Nenhum destes ecrãs diz em que endereço se abre, nem é uma página que se abra sozinha.' : 'Estes ecrãs só se vêem com a aplicação a correr. Diga onde está publicada, ou peça à IA que os fotografe.');
      const { fotos, falharam } = await fotografar(l);
      const novas = [];
      for (const f of fotos) novas.push({ id: await vivo.guardar(dataDir, req.loadedProject.id, f.bytes), ecra: f.id, tam: f.tam, de: l.find((x) => x.id === f.id).pagina ? 'pagina' : 'endereco' });
      const nomes = new Map(c.ecras.map((e) => [e.id, `${e.codigo} ${e.nome}`]));
      const n = new Set(novas.map((x) => x.ecra)).size;
      let saem = [];
      const aviso = [n ? `${n === 1 ? 'Um ecrã fotografado' : `${n} ecrãs fotografados`}.` : 'Não consegui fotografar nenhum.', falharam.length && `${nomes.get(falharam[0].id)}: ${falharam[0].porque}${falharam.length > 1 ? ` E mais ${falharam.length - 1}.` : ''}`].filter(Boolean).join(' ');
      const r = novas.length ? await mudar(req, 'nova_codigo_foto', (project) => { saem = codigo.porFotos(project, sub, novas, { ...quem(req), agora: agora() }); return { aviso }; }) : { nova: nova.paraQuemVe(req.loadedProject, req.auth.user), aviso };
      await vivo.apagar(dataDir, req.loadedProject.id, saem);
      return res.json({ ...r, falharam: falharam.map((x) => ({ ...x, nome: nomes.get(x.id) })) });
    } catch (error) { return falhou(res, error); }
  });
  return { porEmDia };
}
module.exports = { registerEcraVivoRoutes };
