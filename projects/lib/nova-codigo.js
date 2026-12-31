/**
 * The page Código on the server: what the project says that has to do with the code, what each step asks the AI, and
 * the requests that leave for Trabalho. The plan itself is public/nova/plano-codigo.js.
 */
const crypto = require('crypto');
const nova = require('./nova');
const novaFio = require('./nova-fio');
const pecas = require('./nova-pecas');
const workItems = require('./work-items');
const PC = require('../public/nova/plano-codigo');
const Caderno = require('../public/nova/caderno');
const Estados = require('../public/nova/estados');
const SQ = require('../public/nova/sequencia');
const JQ = require('../public/nova/jornada-quadro');
const Caminhos = require('../public/nova/caminhos');
const mockupSessions = require('./mockup-sessions');
const codigoLido = require('./codigo-lido');
const ecraVivo = require('./ecra-vivo');

const lista = (v) => (Array.isArray(v) ? v : []);
const texto = (v, max = 400) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const erro = (m) => { throw new Error(m); };
const novoId = (p) => `${p}_${crypto.randomUUID().slice(0, 8)}`;

// ---- what the plan is made from ------------------------------------------------------------------------------
const NOMES = { razao: ['P', 'Porque se faz'], regra: ['G', 'Regra do negócio'], jornada: ['J', 'Jornada'], area: ['A', 'Área de requisitos'], requisito: ['R', 'Requisito'], caixa: ['X', 'Do caderno de decisões'], ecra: ['S', 'Ecrã já desenhado'], bloco: ['B', 'Parte do Desenho'], estado: ['T', 'Por que estados passa'], dados: ['T', 'O que se guarda'], sequencia: ['Q', 'Sequência'], decisao: ['D', 'Decisão tomada'] };
const LUGAR = Object.keys(NOMES);
/** The screens already drawn on the page Ecrãs: the ones being drawn there, and the ones kept in the repository. */
function ecrasDesenhados(project) {
  const n = nova.ler(project);
  const diz = (id) => ({ serve: n.ecras?.[id]?.serve || '', jornada: n.ecras?.[id]?.jornada || '' });
  const daqui = mockupSessions.listSessions(project).filter((m) => m.status !== 'discarded').map((m) => ({ id: m.id, nome: m.title || texto(m.promptText, 60), texto: m.promptText || '', ficheiro: m.approvedPath || '', iteracao: lista(m.iterations).at(-1)?.id || '', ...diz(m.id) }));
  const ha = new Set(daqui.map((x) => x.ficheiro).filter(Boolean));
  const doRepo = lista(project.workspace?.snapshot?.mockup?.screens).filter((x) => !ha.has(`yourlab/mockup/${x.file}`)).map((x) => ({ id: `repo:${x.file}`, nome: x.title || x.file, texto: '', ficheiro: `yourlab/mockup/${x.file}`, ...diz(`repo:${x.file}`) }));
  return [...daqui, ...doRepo].filter((x) => x.nome);
}
/** Everything that can weigh on the code, one line each, with a mark of what it said. `caso`: something people do. */
function fontes(project, sub = '') {
  const n = nova.ler(project);
  const out = [];
  const nomes = new Set();
  const por = (tipo, id, nome, t = '', mais = {}) => {
    const x = { id: `${tipo}:${id}`, tipo, nome: texto(nome, 200), texto: texto(t, 420), nomeTipo: NOMES[tipo][1], ...mais };
    if (!x.nome) return;
    out.push({ ...x, h: PC.marcaDe(x) });
    nomes.add(x.nome.toLowerCase());
  };
  const aqui = (x) => !sub || !x?.sub || x.sub === sub;
  const deSub = (id) => !sub || !n.etiquetas[id] || n.etiquetas[id] === sub;
  const f = novaFio.doProjecto(project);
  // A test has the title of the requirement it tries: by name, only a requirement answers.
  const tipoReq = new Map([...lista(project.requirements).filter((r) => !['test_case', 'out_of_scope'].includes(r.type)).map((r) => [r.title, r]), ...lista(project.requirements).map((r) => [r.id, r])]);
  for (const no of f.nos.values()) {
    if (!['razao', 'regra', 'requisito', 'bloco', 'decisao'].includes(no.tipo) || (no.fora && n.blocos.find((b) => b.id === no.ref)?.tipo === 'pessoa') || !deSub(no.ref)) continue;
    const r = no.tipo === 'requisito' ? tipoReq.get(no.ref) || tipoReq.get(String(no.ref).split('/').pop()) || tipoReq.get(no.nome) : null;
    if (r && ['test_case', 'out_of_scope'].includes(r.type)) continue;
    por(no.tipo, no.ref, no.nome, no.frase, no.tipo === 'requisito' && (!r || r.type === 'functional') ? { caso: true } : {});
  }
  // An area of requirements is the other name of a module: thirty requirements are tied in one go, and not one by one.
  const titulos = lista(project.workspace?.snapshot?.requirements).map((a) => a.title);
  const nomeDaArea = (a) => (a.title && titulos.filter((t) => t === a.title).length === 1 ? a.title : codigoLido.humano(a.capability));
  for (const a of lista(project.workspace?.snapshot?.requirements)) { const l = lista(a.requirements).filter((r) => !['test_case', 'out_of_scope'].includes(r.type)); if (l.length > 1) por('area', a.capability, nomeDaArea(a), l.slice(0, 40).map((r) => r.title).join('; '), { n: l.length }); }
  for (const e of ecrasDesenhados(project).filter((x) => deSub(x.id))) por('ecra', e.id, e.nome, e.texto);
  for (const j of n.jornadas.filter(aqui)) por('jornada', j.id, `${j.titulo}${j.quem ? `, de ${j.quem}` : ''}`, JQ.resumo(j));
  for (const e of n.estados.filter(aqui)) por('estado', e.id, e.nome, Estados.paraLinhas(e.passos).split('\n').join('; '));
  for (const e of n.entidades.filter(aqui)) por('dados', e.id, e.nome, e.guarda);
  for (const s of n.sequencias.filter(aqui)) por('sequencia', s.id, s.titulo, SQ.palavras(s.desenho));
  // The boxes nobody passed to the project yet: what was passed is already a rule or a requirement above.
  const c = n.cadernos[sub];
  for (const x of lista(c?.caixas)) if (!x.foi && x.marca !== 'sai' && x.marca !== 'depois' && !nomes.has(x.titulo.toLowerCase())) por('caixa', x.id, `${x.codigo} ${x.titulo}`, `${Caderno.folha(x.folha).nome}. ${Caderno.emFrase(x)}${Caderno.decidida(x) ? '' : ' (por decidir)'}`, ['casos', 'percurso'].includes(x.folha) ? { caso: true } : {});
  return out.sort((a, b) => LUGAR.indexOf(a.tipo) - LUGAR.indexOf(b.tipo));
}
const MAX_LETRAS = 118000;
/** The same, with a short reference each, and how many did not fit. */
function comRefs(l) {
  const conta = {};
  let letras = 0;
  let fora = 0;
  const out = [];
  for (const f of l) {
    letras += f.nome.length + f.texto.length + 12;
    if (letras > MAX_LETRAS) { fora += 1; continue; }
    const k = NOMES[f.tipo][0];
    conta[k] = (conta[k] || 0) + 1;
    out.push({ ...f, ref: `${k}${conta[k]}` });
  }
  return { fontes: out, fora };
}

const plano = (project, sub = '') => nova.ler(project).codigos[sub] || PC.vazio();
/** One change to the plan. A step that changes counts one more, and is no longer «certo» until somebody says so. */
function mexer(project, sub, fn) {
  const n = nova.ler(project);
  const c = n.codigos[sub] || PC.vazio();
  const r = fn(c, n);
  n.codigos[sub] = c;
  n.rev += 1;
  project.nova = nova.normalizar(n);
  return r;
}

// ---- what goes to the AI ---------------------------------------------------------------------------------------
const nomeT = PC.nomeDe;
const cods = (l, ids) => ids.map((x) => l.find((y) => y.id === x)?.codigo).filter(Boolean).join(', ');
const emLinhas = {
  ecras: (c) => c.ecras.map((e) => `${e.codigo} ${e.nome} | ${nomeT(PC.TIPOS_ECRA, e.tipo)}${e.quem ? ` | ${e.quem}` : ''} | ${e.faz}${e.mostra.length ? ` Mostra: ${e.mostra.join('; ')}.` : ''}${e.accoes.length ? ` Faz-se: ${e.accoes.join('; ')}.` : ''}${e.vai.length ? ` Vai para ${cods(c.ecras, e.vai)}.` : ''}`).join('\n'),
  modulos: (c) => c.modulos.map((m) => `${m.codigo} ${m.nome} | ${m.tipo} | ${m.faz}${m.naoFaz ? ` Não faz: ${m.naoFaz}` : ''}${m.usa.length ? ` Usa: ${cods(c.modulos, m.usa)}.` : ' Não usa nenhum.'}${m.ecras.length ? ` Serve os ecrãs ${cods(c.ecras, m.ecras)}.` : ''}`).join('\n'),
  pecas: (c) => c.pecas.map((p) => `${p.codigo} ${p.nome} | ${p.tipo} | ${c.modulos.find((m) => m.id === p.modulo)?.codigo || ''} | ${p.ficheiro}${p.metodos.length ? ` | ${p.metodos.map((x) => x.assinatura).join('; ')}` : ''}`).join('\n'),
  repos: (c) => c.repos.map((r) => `${r.nome} (${r.endereco}): ${nomeT(PC.USOS, r.uso)}. ${r.oque}`).join('\n'),
  tecnologia: (o) => [[o.linguagem, o.framework, o.dados].filter(Boolean).join(', '), o.paradigma, o.bibliotecas.length && `Bibliotecas: ${o.bibliotecas.map((b) => b.pacote || b.nome).join(', ')}`, ...o.regras.map((r) => `- ${r}`)].filter(Boolean).join('\n'),
};
const porCodigo = (l) => Object.fromEntries(l.filter((x) => x.codigo).map((x) => [x.codigo, x.id]));
const sistemaDe = (project, sub) => { const s = nova.ler(project).subs.find((x) => x.id === sub); return [s ? `${s.nome}, parte de ${project.name}` : project.name, s?.frase || project.workspace?.snapshot?.project?.purpose || project.description].filter(Boolean).join('. '); };
/** What this project is already built with, as the drawing says it. */
const codigoDeHoje = (project) => [...new Set(nova.ler(project).blocos.map((b) => b.tecnologia).filter(Boolean))].slice(0, 12).join(', ');
/** The whole plan in words, for the page's own questions to the AI. */
function emTexto(project, sub = '') {
  const c = plano(project, sub);
  const o = PC.escolhida(c);
  return [c.ecras.length && `Ecrãs:\n${emLinhas.ecras(c)}`, c.modulos.length && `Módulos:\n${emLinhas.modulos(c)}`, o && `Com que se escreve:\n${emLinhas.tecnologia(o)}`, c.repos.length && `Outros repositórios:\n${emLinhas.repos(c)}`, c.pecas.length && `Peças de código:\n${emLinhas.pecas(c)}`, c.pecas.length && `Pedidos, por ordem:\n${PC.pedidos(c).map((t) => `${t.codigo} ${t.titulo}`).join('\n')}`, ...['ecras', 'estrutura', 'tecnologia', 'pecas'].flatMap((p) => (PC.cheio(c, p) ? PC.faltas(c, p).map((x) => `Por acertar: ${x}`) : []))].filter(Boolean).join('\n\n');
}
const POR_VEZ = 4;

/** @returns the requests of one step: usually one; the pieces of code go a few modules at a time, from the inside out. */
function perguntas(project, { sub = '', passo = '', mais = '', so = null, ultimo = true } = {}) {
  const c = plano(project, sub);
  const { fontes: f, fora } = comRefs(fontes(project, sub));
  const comum = { sub, sistema: sistemaDe(project, sub), fontes: f, fora, mais: String(mais || '').trim().slice(0, 4000) };
  if (passo === 'ecras') return [{ pack: 'codigo_ecras', input: { ...comum, jaTem: emLinhas.ecras(c), ids: porCodigo(c.ecras), nomes: c.ecras.map((x) => x.nome), servidas: c.ecras.flatMap((e) => e.serve.map((s) => s.id)) } }];
  if (passo === 'estrutura') {
    if (!c.ecras.length) erro('Diga primeiro que ecrãs existem: os módulos saem deles.');
    return [{ pack: 'codigo_estrutura', input: { ...comum, ecras: emLinhas.ecras(c), jaTem: emLinhas.modulos(c), ids: porCodigo(c.modulos), nomes: c.modulos.map((x) => x.nome), idsEcras: porCodigo(c.ecras), listaEcras: c.ecras, listaModulos: c.modulos } }];
  }
  if (passo === 'tecnologia') return [{ pack: 'codigo_tecnologia', input: { ...comum, ecras: emLinhas.ecras(c), modulos: emLinhas.modulos(c), repos: emLinhas.repos(c), codigo: codigoDeHoje(project) } }];
  if (passo === 'pecas') {
    if (!c.modulos.length) erro('Diga primeiro de que módulos é feito.');
    const o = PC.escolhida(c) || erro('Escolha primeiro a tecnologia: sem ela não se sabe como se escreve uma classe.');
    // Only the modules with nothing yet, unless the person said what they want.
    const porFazer = PC.porOrdem(c.modulos).filter((m) => (so ? so.includes(m.id) : mais || !c.pecas.some((p) => p.modulo === m.id)));
    if (!porFazer.length) erro('Todos os módulos já têm peças. Escreva o que quer a mais, ou mude-as à mão.');
    const grupos = [];
    const cada = mais || so ? porFazer.length : POR_VEZ;
    for (let i = 0; i < porFazer.length; i += cada) grupos.push(porFazer.slice(i, i + cada));
    return grupos.map((g, i) => ({ pack: 'codigo_pecas', modulos: g.map((m) => m.id), input: { ...comum, tecnologia: emLinhas.tecnologia(o), linguagem: o.linguagem, ecras: emLinhas.ecras(c), modulos: emLinhas.modulos(c), repos: emLinhas.repos(c), agora: g.map((m) => `${m.codigo} ${m.nome}`).join(', '), jaTem: emLinhas.pecas(c), ids: porCodigo(c.pecas), idsModulos: porCodigo(c.modulos), idsEcras: porCodigo(c.ecras), listaEcras: c.ecras, listaModulos: c.modulos, listaPecas: c.pecas, ultimo: so ? ultimo : i === grupos.length - 1 } }));
  }
  return erro('Não sei que passo é esse.');
}

/** What the AI brought enters the plan: ids of its own, codes that follow, and arrows that point at the right thing. */
function juntar(project, sub, passo, r) {
  return mexer(project, sub, (c) => {
    if (passo === 'tecnologia') {
      const novas = r.opcoes.map((o) => ({ ...o, id: novoId('tec') }));
      // What somebody chose or wrote stays, and the old proposals of the AI leave.
      c.tecnologia.opcoes = [...c.tecnologia.opcoes.filter((o) => o.id === c.tecnologia.escolhida || o.de !== 'ia'), ...novas].slice(-6);
      c.tecnologia.porque = r.porque || c.tecnologia.porque;
      c.falta.tecnologia = r.falta;
      c.v.tecnologia += 1;
      PC.marcarBase(c, 'tecnologia');
      return novas.length;
    }
    const qual = { ecras: 'ecras', estrutura: 'modulos', pecas: 'pecas' }[passo];
    const de = new Map(r[qual].map((x) => [x.id, novoId(qual.slice(0, 3))]));
    const troca = (x) => de.get(x) || x;
    for (const x of r[qual]) {
      if (c[qual].length >= PC.MAX[qual]) break;
      const y = { ...x, id: troca(x.id), codigo: PC.codigoNovo(c, qual), de: 'ia' };
      for (const k of qual === 'ecras' ? ['vai'] : ['usa']) y[k] = lista(x[k]).map(troca);
      if (x.cumpre) y.cumpre = troca(x.cumpre);
      c[qual].push(PC.FORMAS[qual](y));
    }
    for (const m of lista(r.mudam)) { const x = c.pecas.find((p) => p.id === m.id); if (x) x.muda = m.muda; }
    PC.ligarMuda(c);
    c.falta[passo] = passo === 'pecas' ? [...new Set([...lista(c.falta.pecas), ...r.falta])].slice(0, 8) : r.falta;
    c.v[passo] += 1;
    PC.marcarBase(c, passo);
    return r[qual].length + lista(r.mudam).length;
  });
}

// ---- libraries that exist ---------------------------------------------------------------------------------------
const REGISTOS = {
  npm: { url: (p) => `https://registry.npmjs.org/${encodeURIComponent(p).replace('%40', '@')}/latest`, serve: /^(@[a-z0-9~-][\w.~-]*\/)?[a-z0-9~-][\w.~-]*$/i, le: (b) => ({ versao: b.version, licenca: typeof b.license === 'string' ? b.license : b.license?.type }) },
  pypi: { url: (p) => `https://pypi.org/pypi/${encodeURIComponent(p)}/json`, serve: /^[\w.-]+$/, le: (b) => ({ versao: b.info?.version, licenca: b.info?.license_expression || b.info?.license }) },
  pub: { url: (p) => `https://pub.dev/api/packages/${encodeURIComponent(p)}`, serve: /^\w+$/, le: (b) => ({ versao: b.latest?.version, licenca: '' }) },
};
/** Whether each library is where one installs it from: a model writes names that never existed. What could not be asked stays unsaid. */
async function verBibliotecas(o, fetchImpl = fetch) {
  const reg = REGISTOS[o.ecossistema];
  if (!reg) return o;
  const bibliotecas = await Promise.all(o.bibliotecas.map(async (b) => {
    const pacote = b.pacote || b.nome;
    if (!reg.serve.test(pacote)) return { ...b, estado: 'falta' };
    try {
      const r = await fetchImpl(reg.url(pacote), { signal: AbortSignal.timeout(8000) });
      if (r.status === 404) return { ...b, estado: 'falta' };
      if (!r.ok) return b;
      const { versao, licenca } = reg.le(await r.json());
      return { ...b, versao: texto(versao, 40), licenca: texto(licenca, 40), estado: 'existe' };
    } catch { return b; }
  }));
  return { ...o, bibliotecas };
}

// ---- the requests -------------------------------------------------------------------------------------------------
const vivo = (project) => new Set(workItems.getWorkItems(project).filter((t) => t.status !== 'cancelled').map((t) => t.id));
/** Each request with its text, as it would leave now. The ones already in Trabalho say in which task. */
function pedidosDe(project, sub = '') {
  const c = plano(project, sub);
  const f = fontes(project, sub);
  const vivas = vivo(project);
  const todos = PC.pedidos(c);
  const sistema = sistemaDe(project, sub);
  return todos.map((t) => ({ ...t, texto: PC.textoPedido(c, t, { fontes: f, sistema, todos }), pronto: PC.prontoQuando(c, t), experimentar: PC.experimentar(c, t), tarefa: c.feitos.find((x) => x.chave === t.chave && !x.fechado && vivas.has(x.tarefa))?.tarefa || '' }));
}
/** The chosen ones become tasks, in the order of the plan. One that is already a task does not go twice. */
function enviar(project, sub, chaves, quem) {
  const c0 = plano(project, sub);
  const todos = pedidosDe(project, sub);
  const vao = todos.filter((t) => !t.tarefa && lista(chaves).includes(t.chave));
  if (!vao.length) erro('Esses pedidos já estão em Trabalho.');
  // Only what a request needs has to go before it: a change to one screen does not wait for the rest of the plan.
  for (const t of vao) { const antes = PC.antesDe(c0, todos, t).filter((y) => !y.tarefa && !vao.includes(y)); if (antes.length) erro(`Antes de ${t.codigo} tem de ir ${antes.map((y) => y.codigo).join(', ')}: escreve coisas de que ele precisa.`); }
  const reqs = new Set(lista(project.requirements).map((r) => r.id));
  const deP = new Map(c0.pecas.map((p) => [p.id, p]));
  const { ids } = pecas.criar(project, vao.map((t) => ({ titulo: t.titulo, faz: t.texto, pronto: t.pronto, experimentar: t.experimentar, tamanho: 'normal', requisitos: [...new Set([...t.pecas.map((x) => deP.get(x)), ...t.ecras.map((x) => c0.ecras.find((e) => e.id === x))].flatMap((x) => lista(x?.serve)).map((s) => s.id).filter((x) => x.startsWith('requisito:') && reqs.has(x.slice(10))).map((x) => x.slice(10)))] })), { ...quem, manter: true });
  // The first one waits for the last task of this plan that is not finished yet.
  const vivas = vivo(project);
  const ultima = c0.feitos.filter((x) => !x.fechado && vivas.has(x.tarefa)).at(-1);
  if (ultima) workItems.setWorkItems(project, workItems.getWorkItems(project).map((t) => (t.id === ids[0] ? { ...t, dependencyTaskIds: [...new Set([...lista(t.dependencyTaskIds), ultima.tarefa])] } : t)));
  mexer(project, sub, (c) => { c.feitos.push(...vao.map((t, i) => ({ chave: t.chave, tarefa: ids[i], pecas: t.pecas }))); PC.marcarBase(c, 'pedidos'); });
  if (sub) for (const id of ids) nova.aplicar(project, { op: 'etiquetar', args: { ids: [id], sub } }, quem);
  return ids;
}
/** The other repositories a task may read: the ones of the plan it came from. */
function reposDaTarefa(project, taskId) {
  const c = Object.values(nova.ler(project).codigos).find((x) => x.feitos.some((f) => f.tarefa === taskId));
  return lista(c?.repos).filter((r) => /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(r.endereco)).map((r) => ({ url: r.endereco, pasta: PC.pastaDoRepo(r) }));
}

// ---- what already exists ---------------------------------------------------------------------------------------------
const liso = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const DE_FORA = ['pessoa', 'externo', 'sistema'];
const dentro = (f, p) => f === p || f.startsWith(`${p}/`);
/** Where a module is in the repository: the folders that were found, or the one a person wrote. */
const pastasDe = (m) => (m.cod?.fontes?.length ? m.cod.fontes : [m.pasta].filter(Boolean));
/** The pictures kept in yourlab/ecras/, each on its screen. One that did not change stays as it was. */
function fotosDoRepositorio(c, imagens, agora) {
  const donos = new Map([...imagens].filter(([f]) => /\.(png|jpe?g|webp)$/i.test(f)).map(([f, s]) => [f, { ...ecraVivo.deQuem(f, c.ecras), s }]).filter(([, d]) => d.id));
  for (const e of c.ecras) {
    const antes = new Map(lista(e.fotos).filter((f) => f.de === 'repositorio').map((f) => [f.fic, f]));
    e.fotos = [...lista(e.fotos).filter((f) => f.de !== 'repositorio'), ...[...donos].filter(([, d]) => d.id === e.id).map(([fic, d]) => { const a = antes.get(fic); return a && a.s === d.s ? a : { id: '', tam: d.tam, de: 'repositorio', fic, s: d.s, h: e.cod?.h || '', em: agora, por: '' }; })].slice(-6);
  }
}
/** New pictures of screens, put there by a person or taken here. The one of the same size leaves. → ids of the files to delete */
/** `semRev`: taken by the platform itself. It is nobody's change, and must not clash with what a person is saving. */
function porFotos(project, sub, novas, { agora, nome = '', semRev = false }) {
  const { rev } = nova.ler(project);
  const saem1 = mexer(project, sub, (c) => {
    const saem = [];
    for (const f of novas) {
      const e = c.ecras.find((x) => x.id === f.ecra);
      if (!e) { saem.push(f.id); continue; }
      const iguais = e.fotos.filter((x) => x.de !== 'repositorio' && x.tam === f.tam);
      saem.push(...iguais.map((x) => x.id));
      e.fotos = [...e.fotos.filter((x) => !iguais.includes(x)), { id: f.id, tam: f.tam, de: f.de, fic: '', s: '', h: e.cod?.h || '', em: agora, por: nome }];
    }
    return saem.filter(Boolean);
  });
  if (semRev) project.nova.rev = rev;
  return saem1;
}
/** One task: run the application and photograph the screens, with a program that stays and can be run again. */
function pedirFotos(project, sub, ids, quem) {
  const c = plano(project, sub);
  const l = c.ecras.filter((e) => PC.existe(e) && (!lista(ids).length || ids.includes(e.id)));
  if (!l.length) erro('Ainda não há ecrãs lidos do código.');
  const faz = [
    '## O que fazer', 'Pôr a aplicação a correr aqui, com dados de demonstração inventados, e fotografar os ecrãs desta lista como uma pessoa os vê.',
    'Se o projecto já tiver um programa que fotografa ou percorre os ecrãs (procure «fotograf», «screenshot», «playwright» nos comandos), parta dele. Senão, escreva um em yourlab/ecras/fotografar.mjs, que se corre com um só comando e arranca o que for preciso.',
    'O navegador está em $CHROME_PATH, e aqui dentro só arranca com --no-sandbox. Use-o com a biblioteca que o projecto já tiver, ou com playwright-core, sem a juntar às dependências da aplicação.',
    '## Os ficheiros', 'Cada ecrã dá duas imagens em yourlab/ecras/: a do telemóvel (390 de largo), com o código do ecrã por nome, como E1.png; e a do computador (1366 de largo), como E1-computador.png. Só o que se vê ao abrir, sem percorrer a página. Imagens leves: até 300 KB cada uma.',
    '## Os ecrãs', ...l.map((e) => `${e.codigo} «${e.nome}»${e.caminho ? `, no endereço ${e.caminho}` : ''}${e.cod.fic ? `, escrito em ${e.cod.fic}` : ''}.${e.faz ? ` ${texto(e.faz, 140)}` : ''}`),
    '## O que não fazer', 'Não mude a aplicação para a fotografar. Não use contas, chaves nem dados de pessoas a sério, e não fale com serviços de fora: finja-os. Entre com a conta de demonstração antes de fotografar: se em vez do ecrã aparecer o de entrar, essa imagem não serve. Se não conseguir chegar a um ecrã, deixe-o sem imagem e diga porquê no fim.',
  ].join('\n');
  const { ids: feitas } = pecas.criar(project, [{ titulo: l.length === 1 ? `Fotografar o ecrã ${l[0].nome}` : `Fotografar os ${l.length} ecrãs, como estão hoje`, faz, pronto: ['Há em yourlab/ecras/ uma imagem de telemóvel e uma de computador de cada ecrã a que se conseguiu chegar.', 'O programa que as tira corre outra vez com um só comando, escrito no cimo dele.', 'Está escrito que ecrãs ficaram de fora, e porquê.', 'Nada na aplicação mudou.'], experimentar: 'Abra três das imagens e confirme que são os ecrãs que dizem ser.', tamanho: 'normal', requisitos: [] }], { ...quem, manter: true });
  if (sub) nova.aplicar(project, { op: 'etiquetar', args: { ids: feitas, sub } }, quem);
  return feitas[0];
}
/** The plan as a file of the repository, for whoever writes code without the platform. */
const FICHEIRO_PLANO = 'yourlab/codigo.md';
function paraFicheiro(project, sub = '') {
  const s = nova.ler(project).subs.find((x) => x.id === sub);
  const c = plano(project, sub);
  const muda = PC.porEscrever(c).map(({ x, muda: m }) => `${x.codigo} ${x.nome}: ${m ? x.muda : 'por escrever'}`);
  return { path: s ? FICHEIRO_PLANO.replace('.md', `-${codigoLido.idDe(s.nome)}.md`) : FICHEIRO_PLANO, content: `# O plano do código${s ? `: ${s.nome}` : ''}\n\nEscrito pela plataforma, na página Código. Mude-o lá: aqui volta a ser escrito por cima.\n\n${muda.length ? `Ainda não está no código:\n${muda.join('\n')}\n\n` : ''}${emTexto(project, sub)}\n` };
}

/**
 * Everything the project already has, into the plan: the code (when there is a repository), the screens that are drawn,
 * and the parts of the drawing. `indice` and `textos` come from the repository; without them only the platform is read.
 * Ties are made where something says so: the same folder, a requirement that names the function, a screen with the same name.
 */
function lerExistente(project, sub, { indice = null, textos = new Map(), desenhadas = [], sha = '', imagens = new Map(), desenhos = new Map(), quem }) {
  const n0 = nova.ler(project);
  const blocos = n0.blocos.filter((x) => !sub || x.sub === sub);
  let lido = null;
  if (indice) {
    let ix = indice;
    if (sub) {
      const pastas = blocos.flatMap((b) => b.ficheiros);
      if (!pastas.length) erro('Este subprojecto ainda não diz onde está o seu código. Diga-o no Desenho, num bloco dele.');
      // The rest stays in the index, empty, so that the arrows still point at the right place.
      ix = { ...indice, files: indice.files.map((f) => (pastas.some((p) => dentro(f.path, p)) ? f : { path: f.path, lines: 0, symbols: [], imports: [], test: false })), tables: indice.tables.filter((t) => pastas.some((p) => dentro(t.file, p))) };
    }
    lido = codigoLido.ler(ix, textos, { desenhadas });
  }
  const tarefas = new Map(workItems.getWorkItems(project).map((t) => [t.id, t]));
  const f = novaFio.doProjecto(project, { indice });
  const marca = new Map(fontes(project, sub).map((x) => [x.id, x.h]));
  // The ties found by reading are found again each time; with the mark they had, so that a change since then is still told.
  const eram = new Map();
  const liga = (y, ids) => { const ha = new Set(y.serve.map((s) => s.id)); for (const id of ids) if (marca.has(id) && !ha.has(id) && y.serve.length < 60) { ha.add(id); y.serve.push({ id, h: eram.get(`${y.id}|${id}`) || marca.get(id), auto: true }); } };
  return mexer(project, sub, (c) => {
    const quantas = () => [...c.ecras, ...c.modulos, ...c.pecas].reduce((n, x) => n + x.serve.length, 0);
    const havia = quantas();
    for (const x of [...c.ecras, ...c.modulos, ...c.pecas]) { for (const s of x.serve) if (s.auto) eram.set(`${x.id}|${s.id}`, s.h); x.serve = x.serve.filter((s) => !s.auto); }
    // What already had ties keeps the ones it has: somebody may have taken one away.
    const antes = new Set([...c.ecras, ...c.modulos, ...c.pecas].filter((x) => x.serve.length).map((x) => x.id));
    // What was asked and is finished is closed: if it is in the code it is found below, and if it is not it can be asked again.
    for (const x of c.feitos) if (!x.fechado && tarefas.get(x.tarefa)?.status === 'completed') { x.fechado = true; for (const p of c.pecas) if (x.pecas.includes(p.id) && p.cod) { p.muda = ''; const e = c.ecras.find((k) => k.id === p.ecra); if (e && p.tipo === 'pagina') e.muda = ''; } const y = x.chave.startsWith('x:') && [...c.ecras, ...c.modulos].find((k) => k.id === x.chave.slice(2)); if (y?.cod) y.muda = ''; }
    const r = lido ? codigoLido.juntarLido(c, lido, { em: quem.agora, por: quem.nome }) : { novos: 0, escritos: 0, sairam: 0 };
    if (c.lido && sha) c.lido.sha = sha;
    if (lido) for (const e of c.ecras) if (PC.existe(e) && textos.has(e.cod.fic)) e.cod.h = PC.marca(textos.get(e.cod.fic));
    fotosDoRepositorio(c, imagens, quem.agora);
    const vezes = c.v.ecras + c.v.estrutura;
    // The screens somebody drew.
    for (const e of ecrasDesenhados(project)) {
      if (sub && n0.etiquetas[e.id] !== sub) continue;
      let y = c.ecras.find((x) => x.desenho === e.id) || c.ecras.find((x) => !x.desenho && liso(x.nome) === liso(e.nome));
      if (!y) { if (c.ecras.length >= PC.MAX.ecras) break; y = PC.FORMAS.ecras({ id: novoId('ecr'), codigo: PC.codigoNovo(c, 'ecras'), nome: e.nome, de: 'pessoa' }); c.ecras.push(y); r.novos += 1; c.v.ecras += 1; }
      y.desenho = e.id;
      // What somebody asked the drawing to be is not what the screen does.
      if (y.faz && e.texto && y.faz === texto(e.texto, 300)) y.faz = '';
      if (!antes.has(y.id)) liga(y, [`ecra:${e.id}`, `requisito:${e.serve}`, `jornada:${e.jornada}`]);
    }
    // What one presses on a drawn screen, by the words that are there: the one with the name of another screen opens it.
    for (const y of c.ecras) {
      const d = y.desenho && desenhos.get(y.desenho);
      if (!d) continue;
      const alvo = (q) => { const f1 = String(q.link).split(/[?#]/)[0].split('/').pop().replace(/\.html?$/, ''); const l = c.ecras.filter((x) => x !== y && !x.cod?.saiu); return l.find((x) => f1.length > 2 && liso(x.nome) === liso(f1)) || l.map((x) => [x, Caminhos.parecido(q.em, x.nome)]).filter(([, k]) => k >= 0.8).sort((a, b) => b[1] - a[1])[0]?.[0]; };
      codigoLido.porCliques(y, codigoLido.cliquesDoTexto(d.html, { tudo: true }).filter((q) => q.em).slice(0, 14).map((q) => ({ em: q.em, para: alvo(q)?.id || '' })), 'desenho');
      y.desenhoLido = d.versao;
    }
    // The parts of the drawing: the ones with code are the modules that were just found; the others are still to write.
    const comPecas = new Set(blocos.map((b) => b.pai).filter(Boolean));
    const doBloco = new Map();
    const folhas = blocos.filter((x) => !comPecas.has(x.id) && x.tipo !== 'pessoa');
    // Of all the parts of the drawing that touch a module, one is that module: the one with the same folder or the same name,
    // and not the one that only has a file in there (the tables of every module belong to the database too).
    const parecenca = (m, b) => {
      const meus = pastasDe(m);
      let n = liso(m.nome) === liso(b.nome) ? 60 : 0;
      for (const p of meus) n += Math.max(0, ...b.ficheiros.map((q) => (p === q ? 40 : dentro(p, q) ? 12 + q.length / 10 : dentro(q, p) ? 1 : 0)));
      return n;
    };
    const melhor = new Map(c.modulos.filter((m) => m.cod && !m.cod.saiu).map((m) => [m.id, folhas.map((b) => [b, parecenca(m, b)]).sort((x, y) => y[1] - x[1])[0]]).filter(([, x]) => x && x[1] >= 10).map(([id, x]) => [id, x[0]]));
    const errada = new Set(); // modules that were tied to the wrong part by an earlier reading
    for (const m of c.modulos) { const b = melhor.get(m.id); const tem = m.serve.filter((s) => s.id.startsWith('bloco:')); if (b && tem.length === 1 && tem[0].id !== `bloco:${b.id}`) { const antigo = folhas.find((x) => `bloco:${x.id}` === tem[0].id); if (!antigo || parecenca(m, antigo) < parecenca(m, b)) { m.serve = m.serve.filter((s) => s !== tem[0]); errada.add(m.id); } } }
    for (const b of folhas) {
      let l = c.modulos.filter((m) => m.serve.some((s) => s.id === `bloco:${b.id}`));
      l = [...new Set([...l, ...c.modulos.filter((m) => melhor.get(m.id) === b)])];
      if (!l.length) l = c.modulos.filter((m) => liso(m.nome) === liso(b.nome));
      if (!l.length && !(lido && (b.ficheiros.length || DE_FORA.includes(b.tipo))) && c.modulos.length < PC.MAX.modulos) {
        const t = `${b.tipo} ${b.nome}`;
        const m = PC.FORMAS.modulos({ id: novoId('mod'), codigo: PC.codigoNovo(c, 'modulos'), nome: b.nome, faz: b.frase, tipo: DE_FORA.includes(b.tipo) ? 'fora' : /base|dados|data/i.test(t) ? 'dados' : /app|site|web|ecr/i.test(t) ? 'ecras' : 'casos', pasta: b.ficheiros[0] || '', de: 'pessoa' });
        c.modulos.push(m); l = [m]; r.novos += 1; c.v.estrutura += 1;
      }
      doBloco.set(b.id, l);
      const x = f.modulo(f.moduloDe(`bloco:${b.id}`));
      for (const m of l) {
        if (!m.faz) m.faz = b.frase;
        // The same part, in the drawing and here: that is a fact, whatever else somebody tied.
        if (!m.serve.some((s) => s.id.startsWith('bloco:'))) liga(m, [`bloco:${b.id}`]);
        if (antes.has(m.id) && !errada.has(m.id)) { if (x && !m.serve.some((s) => s.id.startsWith('area:'))) liga(m, lista(x.areas)); continue; }
        if (x) liga(m, lista(x.areas));
        if (x) for (const t of ['regra', ...(x.areas?.length ? [] : ['requisito']), 'jornada', 'decisao', 'razao']) liga(m, x.itens[t].filter((k) => k.de !== 'talvez').map((k) => k.id));
      }
    }
    for (const g of n0.ligacoes) for (const a of doBloco.get(g.de) || []) for (const b of doBloco.get(g.para) || []) if (a !== b && !a.cod && !a.usa.includes(b.id)) a.usa.push(b.id);
    // A requirement that names a function, an address or a table is about that piece, and the piece about it.
    if (indice) {
      const numeros = new Map([...f.nos.values()].filter((x) => x.tipo === 'requisito').map((x) => [String(x.ref).split('/').pop(), x.id]));
      const citam = new Map(indice.files.filter((x) => lista(x.cites).length).map((x) => [x.path, x.cites.map(([k]) => numeros.get(k)).filter(Boolean)]));
      for (const p of c.pecas) if (PC.existe(p) && !antes.has(p.id)) liga(p, [...[p.nome, ...lista(p.metodos).map((m) => m.assinatura.split('(')[0])].flatMap((k) => f.doCodigo(p.ficheiro, k).requisitos.map((x) => x.id)), ...lista(citam.get(p.ficheiro))]);
      // A screen keeps the requirements that name the addresses it calls: its own file, and the ones made only for it.
      const lugar = new Map(indice.files.map((x, i) => [x.path, i]));
      const deQuantos = new Map(); for (const e of c.ecras) for (const x of lista(indice.files[lugar.get(e.cod?.fic)]?.imports)) deQuantos.set(x.to, (deQuantos.get(x.to) || 0) + 1);
      for (const e of c.ecras) {
        const eu = indice.files[lugar.get(e.cod?.fic)];
        if (!eu || e.serve.some((s) => /^(requisito|area):/.test(s.id))) continue;
        const seus = [eu, ...lista(eu.imports).filter((x) => deQuantos.get(x.to) === 1 && !indice.files[x.to]?.test).map((x) => indice.files[x.to])];
        const vezes1 = new Map();
        for (const x of seus) for (const h1 of lista(x.http)) { const f1 = indice.files[h1.f]; for (const q of f.doCodigo(f1.path, f1.symbols[h1.t]?.n || '').requisitos) vezes1.set(q.id, (vezes1.get(q.id) || 0) + 1); }
        liga(e, [...vezes1].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([id]) => id));
      }
      for (const e of c.ecras) if (!antes.has(e.id)) liga(e, c.pecas.filter((p) => p.ecra === e.id).flatMap((p) => p.serve.map((s) => s.id)));
    }
    if (c.v.ecras + c.v.estrutura !== vezes) for (const k of ['estrutura', 'tecnologia', 'pecas']) PC.marcarBase(c, k);
    return { ...r, ligadas: Math.max(0, quantas() - havia), ecras: c.ecras.length, modulos: c.modulos.length, pecas: c.pecas.length };
  });
}

const POR_LER = { modulos: 24, ecras: 30, pecas: 34 };
/** The next things nobody has explained yet, as the AI reads them. `ficheiro(caminho)`: its text, or ''. null when there is nothing left. */
async function porPerceber(project, sub, ficheiro, { salta = [], outraVez = false } = {}) {
  const c = plano(project, sub);
  const falta = PC.porPerceber(c, { outraVez });
  const fora = new Set(salta);
  const qual = ['modulos', 'ecras', 'pecas'].find((k) => falta[k].some((x) => !fora.has(x.id)));
  if (!qual) return null;
  // The pieces most things depend on come first: if a person stops, the important ones are said.
  const peso = new Map(); for (const p of c.pecas) for (const x of PC.precisa(p)) peso.set(x, (peso.get(x) || 0) + 1);
  const l = falta[qual].filter((x) => !fora.has(x.id)).sort((a, b) => (peso.get(b.id) || 0) - (peso.get(a.id) || 0)).slice(0, POR_LER[qual]);
  // The areas stand for their requirements: a short list is read with more care than a long one.
  const todas = fontes(project, sub);
  const comArea = new Set(todas.filter((x) => x.tipo === 'area').map((x) => x.id.slice(5)));
  const { fontes: fs, fora: naoCoube } = comRefs(todas.filter((x) => !(x.tipo === 'requisito' && comArea.has(x.id.slice(10, x.id.lastIndexOf('/')))) && !['bloco', 'decisao'].includes(x.tipo)));
  const nomes = (ids, k) => ids.map((x) => c[k].find((y) => y.id === x)?.nome).filter(Boolean);
  const trecho = async (p) => { const t = String(await Promise.resolve(ficheiro(p.ficheiro)).catch(() => '') || '').split('\n'); const de = Math.max(0, (p.cod?.l || 1) - 1); return t.slice(de, de + 45).join('\n').slice(0, 1500); };
  const factos = {
    modulos: (m) => {
      const ps = c.pecas.filter((p) => p.modulo === m.id);
      const rotas = ps.filter((p) => p.tipo === 'rota').flatMap((p) => p.metodos.map((x) => x.assinatura)).slice(0, 20);
      return [`Pastas: ${pastasDe(m).slice(0, 6).join(', ')}`, ps.length && `Tem: ${ps.slice(0, 24).map((p) => `${p.nome}${p.faz ? ` (${p.faz.slice(0, 70)})` : ''}`).join('; ')}`, rotas.length && `Responde a: ${rotas.join('; ')}`, m.usa.length && `Usa: ${nomes(m.usa, 'modulos').join(', ')}`, m.ecras.length && `Mostra: ${nomes(m.ecras, 'ecras').join(', ')}`];
    },
    ecras: (e) => [e.caminho && `Endereço: ${e.caminho}`, e.mostra.length && `Lê-se: ${e.mostra.join('; ')}`, e.accoes.length && `Botões: ${e.accoes.join('; ')}`, e.vai.length && `Vai para: ${nomes(e.vai, 'ecras').join(', ')}`, `Ficheiro: ${e.cod.fic}`],
    pecas: async (p) => [`Ficheiro: ${p.ficheiro}`, await trecho(p)],
  }[qual];
  const itens = await Promise.all(l.map(async (x) => ({ id: x.id, codigo: x.codigo, nome: x.nome, tipo: x.tipo, faz: x.faz, dito: Boolean(x.cod?.dito) || PC.porTraduzir(x.faz), factos: (await factos(x)).filter(Boolean).join('\n') })));
  return { qual, ids: l.map((x) => x.id), pack: 'codigo_ler', input: { sub, sistema: sistemaDe(project, sub), fontes: fs, fora: naoCoube, qual, itens } };
}
/** Only what was empty is filled: a comment in the code, or a person, said it better. */
function juntarPercebido(project, sub, qual, result, vistos = []) {
  return mexer(project, sub, (c) => {
    let n = 0;
    const respondeu = new Set(lista(result.vistos).length ? result.vistos : result.itens.map((x) => x.id));
    for (const x of c[qual]) if (x.cod && vistos.includes(x.id) && respondeu.has(x.id)) x.cod.visto = true;
    const retrato = (x) => JSON.stringify([x.faz, x.naoFaz, x.serve.length, x.nome, x.quem]);
    for (const r of result.itens) {
      const x = c[qual].find((y) => y.id === r.id);
      if (!x) continue;
      const era = retrato(x);
      // A comment in the code is for who writes it. What the AI read there, in plain words, is better; a person's words stay.
      if (r.faz && (!x.faz || x.cod?.dito || PC.porTraduzir(x.faz))) { x.faz = r.faz; if (x.cod) x.cod.dito = false; }
      if (qual !== 'ecras' && !x.naoFaz) x.naoFaz = r.naoFaz;
      // A folder's name is not what people call it; a class keeps the name it has in the code.
      if (qual !== 'pecas' && r.nome && x.de === 'codigo') x.nome = r.nome;
      if (qual === 'ecras' && !x.quem) x.quem = r.quem;
      if (!x.serve.some((s) => !s.id.startsWith('bloco:'))) x.serve = [...x.serve, ...r.serve.filter((s) => !x.serve.some((y) => y.id === s.id))];
      if (era !== retrato(x)) n += 1;
    }
    if (n) { c.v[PC.PASSO_DE[qual]] += 1; for (const k of ['estrutura', 'tecnologia', 'pecas']) PC.marcarBase(c, k); }
    return n;
  });
}

/**
 * A requirement written here is called by its title until the repository gives it a number, and then by the number: what was
 * tied to it follows. @returns { «requisito:área/título»: «requisito:área/FR-12» } of the ties that have to change.
 */
function trocasDeNumero(project, sub) {
  const f = fontes(project, sub);
  const ha = new Set(f.map((x) => x.id));
  const novo = new Map(f.filter((x) => x.tipo === 'requisito' && x.id.includes('/')).map((x) => [`${x.id.slice(0, x.id.lastIndexOf('/'))}/${x.nome}`, x.id]));
  const c = plano(project, sub);
  return Object.fromEntries([...c.ecras, ...c.modulos, ...c.pecas].flatMap((x) => x.serve).filter((s) => !ha.has(s.id) && novo.has(s.id)).map((s) => [s.id, novo.get(s.id)]));
}
/** Without counting as a change of the plan: it is the same tie, by its new name. */
function trocarNumeros(project, sub, trocas) {
  const n = nova.ler(project);
  const c = n.codigos[sub];
  if (!c) return;
  for (const x of [...c.ecras, ...c.modulos, ...c.pecas]) for (const s of x.serve) if (trocas[s.id]) s.id = trocas[s.id];
  project.nova = nova.normalizar(n);
}

module.exports = { porFotos, pedirFotos, paraFicheiro, trocasDeNumero, trocarNumeros, ecrasDesenhados, lerExistente, porPerceber, juntarPercebido, fontes, comRefs, plano, mexer, perguntas, juntar, verBibliotecas, pedidosDe, enviar, reposDaTarefa, sistemaDe, emTexto };
