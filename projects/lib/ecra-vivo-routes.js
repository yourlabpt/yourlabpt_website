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
const gitRepositories = require('./git-repositories');

function registerEcraVivoRoutes(app, { authMiddleware, interno, loadProjectForUser, requireProjectEditor, dataDir, remoteClient, mudar, quem, falhou, fotografar = vivo.fotografar }) {
  const base = '/api/projects/:projectId/nova/codigo';
  const ver = [authMiddleware, interno, loadProjectForUser];
  const mexer = [...ver, requireProjectEditor];
  const oEcra = (project, sub, id) => { const e = codigo.plano(project, String(sub || '')).ecras.find((x) => x.id === id); if (!e) { const m = new Error('Esse ecrã já não está no plano.'); m.status = 404; throw m; } return e; };
  const casaDe = (project) => { const a = nova.ler(project).alojamento; return [a.producao, a.teste].find((x) => /^https?:\/\//i.test(x || '')) || ''; };
  const agora = () => new Date().toISOString();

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
        bytes = repository && await changes.bytesAt({ repository, ref: repository.defaultBranch || 'main', file: f.fic, remoteClient });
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
      const repository = gitRepositories.normalizeProjectRepository(req.loadedProject.repository);
      const ref = repository?.defaultBranch || 'main';
      const lidos = new Map(); // the same styles serve many pages
      const doRepo = (file) => { if (!lidos.has(file)) lidos.set(file, changes.bytesAt({ repository, ref, file, remoteClient }).catch(() => null)); return lidos.get(file); };
      const nomes1 = repository && new Set(await changes.nomesAt({ repository, ref, remoteClient }).catch(() => []));
      const l = [];
      for (const e of c.ecras.filter((x) => (quer.length ? quer.includes(x.id) : x.cod && !x.cod.saiu))) {
        if (l.length >= 12) break;
        const url = vivo.enderecoDe(e, casa);
        if (url) { l.push({ id: e.id, url }); continue; }
        if (!repository || !/\.html?$/i.test(e.cod?.fic || '')) continue;
        const html = String(await doRepo(e.cod.fic) || '');
        if (!html || vivo.porMontar(html)) continue;
        const raiz = vivo.raizDaPagina(e.cod.fic, html, (f) => nomes1.has(f));
        l.push({ id: e.id, pagina: raiz ? e.cod.fic.slice(raiz.length + 1) : e.cod.fic, ler: (f) => doRepo(raiz ? `${raiz}/${f}` : f) });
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
}
module.exports = { registerEcraVivoRoutes };
