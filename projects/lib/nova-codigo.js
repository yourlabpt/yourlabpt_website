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

const lista = (v) => (Array.isArray(v) ? v : []);
const texto = (v, max = 400) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const erro = (m) => { throw new Error(m); };
const novoId = (p) => `${p}_${crypto.randomUUID().slice(0, 8)}`;

// ---- what the plan is made from ------------------------------------------------------------------------------
const NOMES = { razao: ['P', 'Porque se faz'], regra: ['G', 'Regra do negócio'], jornada: ['J', 'Jornada'], requisito: ['R', 'Requisito'], caixa: ['X', 'Do caderno de decisões'], ecra: ['S', 'Ecrã já desenhado'], bloco: ['B', 'Parte do Desenho'], estado: ['T', 'Por que estados passa'], dados: ['T', 'O que se guarda'], sequencia: ['Q', 'Sequência'], decisao: ['D', 'Decisão tomada'] };
const LUGAR = Object.keys(NOMES);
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
  const tipoReq = new Map([...lista(project.requirements).map((r) => [r.id, r]), ...lista(project.requirements).map((r) => [r.title, r])]);
  for (const no of f.nos.values()) {
    if (!['razao', 'regra', 'requisito', 'ecra', 'bloco', 'decisao'].includes(no.tipo) || no.fora || !deSub(no.ref)) continue;
    const r = no.tipo === 'requisito' ? tipoReq.get(no.ref) || tipoReq.get(no.nome) : null;
    if (r && ['test_case', 'out_of_scope'].includes(r.type)) continue;
    por(no.tipo, no.ref, no.nome, no.frase, no.tipo === 'requisito' && (!r || r.type === 'functional') ? { caso: true } : {});
  }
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
    c.falta[passo] = passo === 'pecas' ? [...new Set([...lista(c.falta.pecas), ...r.falta])].slice(0, 8) : r.falta;
    c.v[passo] += 1;
    PC.marcarBase(c, passo);
    return r[qual].length;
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
  return todos.map((t) => ({ ...t, texto: PC.textoPedido(c, t, { fontes: f, sistema, todos }), pronto: PC.prontoQuando(c, t), experimentar: PC.experimentar(c, t), tarefa: c.feitos.find((x) => x.chave === t.chave && vivas.has(x.tarefa))?.tarefa || '' }));
}
/** The chosen ones become tasks, in the order of the plan. One that is already a task does not go twice. */
function enviar(project, sub, chaves, quem) {
  const c0 = plano(project, sub);
  const todos = pedidosDe(project, sub);
  const vao = todos.filter((t) => !t.tarefa && lista(chaves).includes(t.chave));
  if (!vao.length) erro('Esses pedidos já estão em Trabalho.');
  const antes = todos.filter((t) => !t.tarefa && t.n < vao.at(-1).n && !vao.includes(t));
  if (antes.length) erro(`Antes de ${vao.at(-1).codigo} tem de ir ${antes.map((t) => t.codigo).join(', ')}: escreve coisas de que ele precisa.`);
  const reqs = new Set(lista(project.requirements).map((r) => r.id));
  const deP = new Map(c0.pecas.map((p) => [p.id, p]));
  const { ids } = pecas.criar(project, vao.map((t) => ({ titulo: t.titulo, faz: t.texto, pronto: t.pronto, experimentar: t.experimentar, tamanho: 'normal', requisitos: [...new Set([...t.pecas.map((x) => deP.get(x)), ...t.ecras.map((x) => c0.ecras.find((e) => e.id === x))].flatMap((x) => lista(x?.serve)).map((s) => s.id).filter((x) => x.startsWith('requisito:') && reqs.has(x.slice(10))).map((x) => x.slice(10)))] })), { ...quem, manter: true });
  // The first one waits for the last task of this plan that is not finished yet.
  const vivas = vivo(project);
  const ultima = c0.feitos.filter((x) => vivas.has(x.tarefa)).at(-1);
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

module.exports = { fontes, comRefs, plano, mexer, perguntas, juntar, verBibliotecas, pedidosDe, enviar, reposDaTarefa, sistemaDe, emTexto };
