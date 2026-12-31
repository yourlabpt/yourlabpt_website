/**
 * Nova plataforma: the state behind the pages at /projects/nova.
 *
 * One model, several views. A block (an application, a piece of one, a person outside) is
 * written once; every drawing, every «Ver como» and every comparison reads the same list.
 * The canvas keeps a version in use and may keep a draft beside it: improving never stops
 * the work, and putting a draft in use says what has to be looked at again.
 *
 * Pure: takes a project, changes `project.nova`, returns what a person should know. Routes
 * are in nova-routes.js; docs/nova/CONTINUAR.md says what is built and what is not.
 */
const crypto = require('crypto');
const { isClientViewer } = require('./project-access');
const workItems = require('./work-items');

const LIXO_DIAS = 30;
const Archify = require('../public/archify-diagram');
const { eDeModelo } = require('../public/nova/construcao');
const C4 = require('../public/nova/c4');
const Ideias = require('../public/nova/ideias');
const PRONTO = require('./nova-pronto');
const FORMAS = ['frontend', 'backend', 'database', 'messagebus', 'cloud', 'security'];
const RELACOES = Archify.RELATIONS.map(([id]) => id);
const TIPOS_BLOCO = ['aplicacao', 'gestao', 'base', 'pessoa', 'externo', 'peca', 'sistema'];
const ESTADOS_CICLO = ['em_curso', 'fechado'];
const TIPOS_CRITICA = ['mistura', 'circulo', 'direccao', 'falta', 'sozinho', 'nome'];
const PAPEIS = C4.PAPEIS.map(([k]) => k);
/** Short answers that are due at a moment of the project (lib/nova-pronto.js). */
const PONTOS = ['comprar', 'seguranca', 'dados', 'limites'];
const PROVAS = ['por_provar', 'provado', 'caiu', 'perguntar'];

/** The canvas questions, in the order they are asked. `sub`: only what is different there. */
const CANVAS = {
  interno: [
    { id: 'clientes', nome: 'Clientes', pergunta: 'Quem paga, e quem usa?', exemplo: 'Num salão, paga a dona e usa quem marca. São duas pessoas, com queixas diferentes.' },
    { id: 'valor', nome: 'Proposta de valor', pergunta: 'Que problema resolve?', exemplo: '«Deixo de perder clientes porque estava a trabalhar quando ligaram.» Diz o efeito, não a função.' },
    { id: 'canais', nome: 'Canais', pergunta: 'Como é que o descobrem?', exemplo: '«Vi o cartão de um colega e perguntei como o fez.»' },
    { id: 'relacao', nome: 'Relação', pergunta: 'Como começa, e porque fica?', exemplo: '«Se me esquecer dela uma semana, avisa-me do que perdi.»' },
    { id: 'receitas', nome: 'Receitas', pergunta: 'Quanto paga hoje para resolver isto?', exemplo: '«Pago a uma pessoa duas tardes por semana só para atender o telefone.» Conte dinheiro e tempo.' },
    { id: 'sucesso', nome: 'Sucesso', pergunta: 'Como sabe que resultou?', exemplo: '«Cinco salões a pagar ao fim de três meses.» Dá para contar.', depois: true },
    { id: 'recursos', nome: 'Recursos', pergunta: 'O que já temos para isto?', exemplo: 'Uma aplicação que já existe, e duas noites por semana.', depois: true },
    { id: 'actividades', nome: 'Actividades', pergunta: 'O que temos de fazer sempre?', exemplo: 'Ouvir clientes, melhorar e apoiar quem usa.', depois: true },
    { id: 'parceiros', nome: 'Parceiros', pergunta: 'De quem dependemos?', exemplo: 'Quem cobra, quem entrega as mensagens, quem nos traz clientes.', depois: true },
    { id: 'custos', nome: 'Custos', pergunta: 'Quanto custa manter um cliente por mês?', exemplo: 'Servidor, mensagens e IA, divididos por cliente.', depois: true },
  ],
  cliente: [
    { id: 'problema', nome: 'Problema', pergunta: 'O que corre mal hoje?', exemplo: '«Marco no papel e esqueço-me de quem pediu para mudar.»' },
    { id: 'quem', nome: 'Quem usa', pergunta: 'Quem vai usar, e em que momento?', exemplo: 'A recepcionista, ao telefone, com pessoas à espera.' },
    { id: 'hoje', nome: 'Como faz hoje', pergunta: 'Como resolve isto agora?', exemplo: 'Uma folha partilhada e muitas mensagens.' },
    { id: 'essencial', nome: 'Essencial', pergunta: 'O que tem de funcionar no primeiro dia?', exemplo: 'Marcar, mudar e desmarcar.' },
    { id: 'desejavel', nome: 'Desejável', pergunta: 'O que seria bom, mas pode esperar?', exemplo: 'Lembretes automáticos na véspera.' },
    { id: 'falhar', nome: 'Não pode falhar', pergunta: 'O que não pode falhar nunca?', exemplo: 'Duas pessoas à mesma hora.' },
    { id: 'sucesso', nome: 'Sucesso', pergunta: 'Como sabe que resultou?', exemplo: 'Menos cinco chamadas por dia, contadas durante um mês.' },
  ],
  sub: [
    { id: 'para', nome: 'Para quem', pergunta: 'Quem vai usar isto?', exemplo: '«Quem me escreve à noite e só eu respondo de manhã.» Diz a pessoa e o momento.' },
    { id: 'promessa', nome: 'Promessa', pergunta: 'O que melhora para essa pessoa?', exemplo: '«Deixo de perder visitas por responder tarde.»' },
    { id: 'prova', nome: 'Prova', pergunta: 'Como vamos saber que funciona?', exemplo: '«Em dez conversas, três acabam em visita.» Dá para contar.' },
  ],
};

/** What a tie may join: a kind and its id. */
const FIO = /^(razao|regra|jornada|area|requisito|ecra|bloco|codigo|dados|decisao|tarefa):.+/;
const texto = (v, max = 4000) => String(v === null || v === undefined ? '' : v).trim().slice(0, max);
const lista = (v) => (Array.isArray(v) ? v : []);
const novoId = (p) => `${p}_${crypto.randomUUID().slice(0, 8)}`;
const numero = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const erro = (m) => { throw new Error(m); };

/** A folder or file, written one way: no leading ./ or /, no trailing /. */
const caminho = (v) => texto(v, 300).replace(/^\.?\/+/, '').replace(/\/+$/, '');

function normalizarBloco(b) {
  if (!b || !texto(b.id)) return null;
  return {
    id: texto(b.id, 60),
    nome: texto(b.nome, 80) || 'Sem nome',
    frase: texto(b.frase, 300),
    tipo: TIPOS_BLOCO.includes(b.tipo) ? b.tipo : 'peca',
    // Como se desenha (C4): serviço, ecrã, base de dados… e com que é feito.
    forma: FORMAS.includes(b.forma) ? b.forma : '',
    tecnologia: texto(b.tecnologia, 80),
    grupo: texto(b.grupo, 60),
    // De fora para dentro: ferramenta, tradutor, caso de uso, regra. Vazio: ninguém o disse.
    papel: PAPEIS.includes(b.papel) ? b.papel : '',
    pai: texto(b.pai, 60),
    sub: texto(b.sub, 60),
    ficheiros: [...new Set(lista(b.ficheiros).map(caminho).filter(Boolean))].slice(0, 40),
    x: Math.max(0, Math.min(4000, Math.round(numero(b.x)))),
    y: Math.max(0, Math.min(4000, Math.round(numero(b.y)))),
  };
}

const normalizarLigacao = (l) => ({ de: l.de, para: l.para, frase: texto(l.frase, 200), tipo: RELACOES.includes(l.tipo) ? l.tipo : '', como: texto(l.como, 80), linha: ['emphasis', 'dashed', 'security'].includes(l.linha) ? l.linha : '' });

function normalizarVersao(v) {
  if (!v || typeof v !== 'object') return null;
  const respostas = {};
  for (const [k, r] of Object.entries(v.respostas || {})) {
    respostas[texto(k, 40)] = { texto: texto(r?.texto), prova: PROVAS.includes(r?.prova) ? r.prova : 'por_provar', quem: texto(r?.quem, 600) };
  }
  return { v: Math.max(1, Math.round(numero(v.v, 1))), respostas, em: texto(v.em, 40), por: texto(v.por, 80), motivo: texto(v.motivo, 400) };
}

/** Whatever was stored, in the shape the rest reads. Never throws. */
function normalizar(raw) {
  const n = raw && typeof raw === 'object' ? raw : {};
  const subs = lista(n.subs).map((s) => (s && texto(s.id) ? {
    id: texto(s.id, 60), nome: texto(s.nome, 80) || 'Sem nome', frase: texto(s.frase, 300), pasta: caminho(s.pasta), arquivado: s.arquivado === true,
  } : null)).filter(Boolean);
  const blocos = lista(n.blocos).map(normalizarBloco).filter(Boolean);
  const ids = new Set(blocos.map((b) => b.id));
  const vistos = new Set();
  const ligacoes = lista(n.ligacoes).filter((l) => {
    const k = `${l?.de}>${l?.para}`;
    if (!l || l.de === l.para || !ids.has(l.de) || !ids.has(l.para) || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  }).map(normalizarLigacao);
  const canvas = {};
  for (const [k, c] of Object.entries(n.canvas || {})) {
    canvas[texto(k, 60)] = { emUso: normalizarVersao(c?.emUso), rascunho: normalizarVersao(c?.rascunho), anteriores: lista(c?.anteriores).map(normalizarVersao).filter(Boolean).slice(0, 30) };
  }
  return {
    rev: Math.max(0, Math.round(numero(n.rev))),
    subs,
    blocos,
    ligacoes,
    canvas,
    // Onde cada pessoa arrumou os blocos em cada nível, e os de fora que quis ver nele.
    quadros: Object.fromEntries(Object.entries(n.quadros || {}).filter(([k]) => ['volta', 'apps'].includes(k) || ids.has(k)).map(([k, q]) => [k, {
      pos: q?.pos && typeof q.pos === 'object' ? Object.fromEntries(Object.entries(q.pos).filter(([b, p]) => ids.has(b) && Array.isArray(p)).map(([b, p]) => [b, [Math.round(numero(p[0])), Math.round(numero(p[1]))]])) : null,
      fora: lista(q?.fora).filter((b) => ids.has(b)),
    }])),
    // Blocos que alguém quis guardar aqui, sabendo que o repositório não os tem: não se volta a perguntar.
    soDaqui: lista(n.soDaqui).filter((b) => ids.has(b)),
    pessoas: lista(n.pessoas).map((p) => (p && texto(p.id) ? {
      id: texto(p.id, 60), nome: texto(p.nome, 80) || 'Sem nome', frase: texto(p.frase, 300),
      acessos: Object.fromEntries(Object.entries(p.acessos || {}).filter(([b, t]) => ids.has(b) && texto(t)).map(([b, t]) => [b, texto(t, 60)])),
    } : null)).filter(Boolean),
    vistas: lista(n.vistas).map((v) => (v && texto(v.id) ? { id: texto(v.id, 60), nome: texto(v.nome, 80) || 'Sem nome', pai: texto(v.pai, 60), pessoa: texto(v.pessoa, 60) } : null)).filter(Boolean),
    desenhos: lista(n.desenhos).map((d) => (d && d.v ? { v: Math.round(numero(d.v)), pai: texto(d.pai, 60), em: texto(d.em, 40), por: texto(d.por, 80), motivo: texto(d.motivo, 400), blocos: lista(d.blocos).map(normalizarBloco).filter(Boolean), ligacoes: lista(d.ligacoes) } : null)).filter(Boolean).slice(0, 40),
    revisoes: lista(n.revisoes).map((r) => (r && texto(r.id) ? { id: texto(r.id, 60), pagina: texto(r.pagina, 40), sub: texto(r.sub, 60), texto: texto(r.texto, 300), porque: texto(r.porque, 300), em: texto(r.em, 40) } : null)).filter(Boolean),
    ciclos: lista(n.ciclos).map((c) => (c && texto(c.id) ? {
      id: texto(c.id, 60), numero: Math.round(numero(c.numero, 1)), meta: texto(c.meta, 300), ate: texto(c.ate, 20), estado: ESTADOS_CICLO.includes(c.estado) ? c.estado : 'em_curso',
      tarefas: [...new Set(lista(c.tarefas).map((t) => texto(t, 80)).filter(Boolean))], licao: texto(c.licao, 1000), ordem: Boolean(c.ordem), serve: texto(c.serve, 200), mostrar: texto(c.mostrar, 120), custou: texto(c.custou, 1000), cedo: texto(c.cedo, 1000), cumprida: c.cumprida === true, em: texto(c.em, 40), fechadoEm: texto(c.fechadoEm, 40),
    } : null)).filter(Boolean),
    // Quando se trouxe para as páginas o que o repositório já tinha, ou se disse que não.
    trazido: texto(n.trazido, 40),
    problemas: lista(n.problemas).map((p) => (p && texto(p.id) ? { id: texto(p.id, 60), titulo: texto(p.titulo, 200), detalhe: texto(p.detalhe), sub: texto(p.sub, 60), estado: p.estado === 'fechado' ? 'fechado' : 'aberto', licao: texto(p.licao, 1000), falhou: ['regra', 'ferramenta'].includes(p.falhou) ? p.falhou : '', em: texto(p.em, 40) } : null)).filter(Boolean),
    publicacoes: lista(n.publicacoes).map((p) => (p && texto(p.id) ? { id: texto(p.id, 60), versao: texto(p.versao, 40), ambiente: p.ambiente === 'producao' ? 'producao' : 'teste', notas: texto(p.notas), em: texto(p.em, 40), por: texto(p.por, 80), confirmacoes: lista(p.confirmacoes).map((c) => texto(c, 200)), jaEstava: p.jaEstava === true, porDecidir: texto(p.porDecidir, 600), commit: /^[0-9a-f]{7,40}$/.test(p.commit || '') ? p.commit : '' } : null)).filter(Boolean),
    ordens: ordens.normalizar(n.ordens),
    alojamento: { sitio: texto(n.alojamento?.sitio, 200), custo: texto(n.alojamento?.custo, 100), teste: texto(n.alojamento?.teste, 300), producao: texto(n.alojamento?.producao, 300), motivo: texto(n.alojamento?.motivo, 600), programa: texto(n.alojamento?.programa, 200) },
    adiadas: lista(n.adiadas).map((a) => (a && texto(a.id) ? { id: texto(a.id, 60), titulo: texto(a.titulo, 200), sinal: texto(a.sinal, 300), sub: texto(a.sub, 60), perguntar: a.perguntar === true, caro: a.caro === true, em: texto(a.em, 40) } : null)).filter(Boolean),
    // The few rules nothing may break. They go at the top of every request to the AI.
    regras: lista(n.regras).map((r) => (r && texto(r.id) && texto(r.texto) ? { id: texto(r.id, 60), texto: texto(r.texto, 300), quem: texto(r.quem, 160), de: texto(r.de, 80), por: texto(r.por, 80), sub: texto(r.sub, 60), em: texto(r.em, 40) } : null)).filter(Boolean).slice(0, 60),
    // Requirements that were already true when they were written down: the code came first. Said by a person.
    existem: Object.fromEntries(Object.entries(n.existem || {}).filter(([k, v]) => texto(k) && v).slice(0, 4000).map(([k, v]) => [texto(k, 200), { em: texto(v.em, 40), por: texto(v.por, 80) }])),
    // What a requirement is and what it serves, by its id (or capability/id in the repository). The requirement itself is not changed.
    rotulos: Object.fromEntries(Object.entries(n.rotulos || {}).map(([k, v]) => [texto(k, 200), { etiqueta: Ideias.ETIQUETAS.some((e) => e.id === v?.etiqueta) ? v.etiqueta : '', quem: texto(v?.quem, 160), serve: texto(v?.serve, 200) }]).filter(([k, v]) => k && (v.etiqueta || v.quem || v.serve))),
    // What a person tied, or said is not tied, from the business to the code (public/nova/fio.js). What the texts already say is read, not kept.
    fios: lista(n.fios).filter((f) => f && FIO.test(f.a) && FIO.test(f.b) && f.a !== f.b).map((f) => ({ a: texto(f.a, 260), b: texto(f.b, 260), sim: f.sim !== false, porque: texto(f.porque, 240), em: texto(f.em, 40), por: texto(f.por, 80) })).slice(-3000),
    // The need of the business behind a task.
    servem: Object.fromEntries(Object.entries(n.servem || {}).map(([k, v]) => [texto(k, 80), texto(v, 200)]).filter(([k, v]) => k && v)),
    // Questions of the pages already answered, with the answer: they are not asked again.
    respondidas: Object.fromEntries(Object.entries(n.respondidas || {}).filter(([k, v]) => texto(k) && v?.em).slice(-400).map(([k, v]) => [texto(k, 200), { resposta: texto(v.resposta, 600), em: texto(v.em, 40) }])),
    pontos: Object.fromEntries(Object.entries(n.pontos || {}).filter(([k, v]) => PONTOS.includes(k) && texto(v?.texto)).map(([k, v]) => [k, { texto: texto(v.texto, 1000), em: texto(v.em, 40), por: texto(v.por, 80) }])),
    // Which subproject a task, requirement, document… belongs to. The item itself is not changed.
    etiquetas: Object.fromEntries(Object.entries(n.etiquetas || {}).filter(([k, v]) => texto(k) && subs.some((s) => s.id === v))),
    criticas: lista(n.criticas).map((c) => (c && texto(c.id) && texto(c.pergunta) ? {
      id: texto(c.id, 60), pai: texto(c.pai, 60), tipo: TIPOS_CRITICA.includes(c.tipo) ? c.tipo : 'falta', blocos: lista(c.blocos).filter((b) => ids.has(b)), pergunta: texto(c.pergunta, 400), porque: texto(c.porque, 400),
      estado: ['mudei', 'certo'].includes(c.estado) ? c.estado : 'aberta', resposta: texto(c.resposta, 600), em: texto(c.em, 40),
    } : null)).filter(Boolean).slice(0, 60),
    pareceres: Object.fromEntries(Object.entries(n.pareceres || {}).filter(([k, v]) => (k === 'topo' || ids.has(k)) && v?.em).map(([k, v]) => [k, { em: texto(v.em, 40), forte: texto(v.forte, 400), desenho: texto(v.desenho, 40) }])),
    // What the owner told, in their words: every step of the AI reads it (lib/nova-ideia.js).
    ideia: texto(n.ideia, 8000),
    // Each of those sentences, and the pieces that do it. `fica`: why no piece does. `visto`: a person tried it at the end.
    cobertura: lista(n.cobertura).map((c) => ({ frase: texto(c?.frase, 400), tarefas: lista(c?.tarefas).map((t) => texto(t, 80)).filter(Boolean), fica: ['contexto', 'depois', 'falta'].includes(c?.fica) ? c.fica : '', porque: texto(c?.porque, 240), visto: c?.visto === true })).filter((c) => c.frase).slice(0, 60),
    // The address to show the application to somebody without an account.
    montra: n.montra && texto(n.montra.chave) ? { chave: texto(n.montra.chave, 80), em: texto(n.montra.em, 40), por: texto(n.montra.por, 80) } : null,
    // The building, piece by piece (public/nova/construcao.js): the tasks in order, and whether the platform starts them.
    construcao: {
      estado: ['ligada', 'parada', 'acabada'].includes(n.construcao?.estado) ? n.construcao.estado : 'parada', tarefas: [...new Set(lista(n.construcao?.tarefas).map((t) => texto(t, 80)).filter(Boolean))].slice(0, 200),
      porId: texto(n.construcao?.porId, 80), por: texto(n.construcao?.por, 80), em: texto(n.construcao?.em, 40), motivo: texto(n.construcao?.motivo, 400), falta: texto(n.construcao?.falta, 20), porque: texto(n.construcao?.porque, 500),
    },
    // The pieces the AI proposed, until a person takes them or lets them go.
    pecas: n.pecas && lista(n.pecas.pecas).length ? {
      em: texto(n.pecas.em, 40), run: texto(n.pecas.run, 80), parte: texto(n.pecas.parte, 120), aMais: Math.max(0, Math.round(numero(n.pecas.aMais))),
      pecas: lista(n.pecas.pecas).slice(0, 20).map((x) => ({ titulo: texto(x?.titulo, 160), faz: texto(x?.faz, 1000), pronto: lista(x?.pronto).map((c) => texto(c, 300)).filter(Boolean), experimentar: texto(x?.experimentar, 800), requisitos: lista(x?.requisitos).map((r) => texto(r, 80)), precisa: lista(x?.precisa).map((k) => Math.round(numero(k))), tamanho: x?.tamanho === 'normal' ? 'normal' : 'pequena' })),
      fora: lista(n.pecas.fora).map((f) => ({ id: texto(f?.id, 80), titulo: texto(f?.titulo, 200), porque: texto(f?.porque, 240) })).filter((f) => f.id).slice(0, 60), frases: lista(n.pecas.frases).map((f) => ({ frase: texto(f?.frase, 400), pecas: lista(f?.pecas).map((k) => Math.round(numero(k))).filter((k) => k > 0), fica: ['contexto', 'depois', 'falta'].includes(f?.fica) ? f.fica : '', porque: texto(f?.porque, 240) })).filter((f) => f.frase).slice(0, 40), acrescentos: lista(n.pecas.acrescentos).map((d) => texto(d, 300)).filter(Boolean).slice(0, 8), duvidas: lista(n.pecas.duvidas).map((d) => texto(d, 300)).filter(Boolean).slice(0, 5), porAcertar: lista(n.pecas.porAcertar).map((d) => texto(d, 400)).filter(Boolean).slice(0, 8),
    } : null,
    ...registos.normalizar(n),
    // Each canvas aspect as it was last read, and the competitors on the same canvas (lib/nova-mercado.js).
    ...mercado.normalizar(n),
    lixo: lista(n.lixo).filter((l) => l && texto(l.id) && l.item).map((l) => ({ id: texto(l.id, 60), tipo: texto(l.tipo, 40), nome: texto(l.nome, 200), item: l.item, extra: l.extra || null, em: texto(l.em, 40), por: texto(l.por, 80) })),
  };
}

const ler = (project) => normalizar(project?.nova);

/** The questions of a scope: the three of a subproject, or those of the kind of project. */
function perguntasDe(project, sub) {
  if (sub) return comCasa(CANVAS.sub);
  return comCasa(project?.projectType === 'interno' || (!project?.projectType && !project?.clientName) ? CANVAS.interno : CANVAS.cliente);
}

/** The nine questions of the business model, asked in every project. */
const perguntasDoModelo = () => comCasa(CANVAS.interno).filter((q) => q.id !== 'sucesso');

/** Every canvas question of the project, the business model's too, each once. */
const perguntasDoCanvas = (project) => { const l = perguntasDe(project, ''); const ha = new Set(l.map((q) => q.id)); return [...l, ...perguntasDoModelo().filter((q) => !ha.has(q.id))]; };

/** Is there a way from `de` to `para` following the arrows? */
function chega(ligacoes, de, para) {
  const visto = new Set();
  const fila = [de];
  while (fila.length) {
    const x = fila.pop();
    if (x === para) return true;
    if (visto.has(x)) continue;
    visto.add(x);
    for (const l of ligacoes) if (l.de === x) fila.push(l.para);
  }
  return false;
}

/** The pairs of blocks that need each other, directly or through others. */
function circulos(ligacoes) {
  return ligacoes.filter((l) => chega(ligacoes.filter((o) => o !== l), l.para, l.de)).map((l) => [l.de, l.para]);
}

function porRever(n, itens, porque, em, sub = '') {
  for (const [pagina, t] of itens) {
    if (n.revisoes.some((r) => r.pagina === pagina && r.texto === t && r.sub === sub)) continue;
    n.revisoes.push({ id: novoId('rev'), pagina, sub, texto: t, porque, em });
  }
}

function paraLixo(n, tipo, nome, item, ctx, extra = null) {
  const l = { id: novoId('lx'), tipo, nome: texto(nome, 200) || 'Sem nome', item, extra, em: ctx.agora, por: ctx.nome };
  n.lixo.unshift(l);
  return l;
}

/** Arrays of the project itself that go to the trash whole, and where their name is. */
const DO_PROJECTO = {
  documento: ['documents', (d) => d.title || d.originalName || d.fileName],
  ata: ['meetingMinutes', (m) => m.title || m.date],
  pergunta: ['clarificationQuestions', (q) => q.question],
  risco: ['risks', (r) => (typeof r === 'string' ? r : r?.title || r?.text)],
  gerado: ['generated', (g) => g.label || g.mode || 'Documento gerado'],
  requisito: ['requirements', (r) => r.title],
};

const achar = (l, id, nome) => l.find((x) => x.id === id) || erro(`${nome} não encontrado.`);
const subValido = (n, sub) => { if (sub && !n.subs.some((s) => s.id === sub)) erro('Subprojecto não encontrado.'); return sub || ''; };

/** Real people come in with production: who sees what, and what is kept about them, is decided before — or a person says why not. */
function pessoasReais(n, a, ctx) {
  const falta = PRONTO.faltaParaPessoas(ctx.project, n);
  if (falta.length && !texto(a.porDecidir)) erro(`Antes de entrarem pessoas reais, falta decidir: ${falta.map((x) => x.nome.toLowerCase()).join('; ')}. Decida em Publicar, ou diga porque publica assim mesmo.`);
}
const ordens = require('./nova-ordens')({ pessoasReais, texto, lista, novoId, erro, achar, get CONFIRMACOES() { return CONFIRMACOES; } });
/** What a server reports: it happens while people work, so it never makes their next click fail. */
// Two people mark the same caderno at the same time, in a meeting: one never undoes the other's page.
const SEM_REV = new Set(['caderno_marcar', 'caderno_marcar_cliente', 'caderno_nota', 'caderno_nota_cliente', 'caderno_nota_apagar', 'caderno_riscar', 'caderno_ordem', 'sinal_registar', 'ordem_levar', 'ordem_acabar']);
const comercial = require('./nova-comercial');
const SQ = require('../public/nova/sequencia');
const Caderno = require('../public/nova/caderno');
const PlanoCaixas = require('../public/nova/plano-caixas');
const leitura = require('./canvas-leitura');
const Estados = require('../public/nova/estados');
const Principios = require('../public/nova/principios');
const mercado = require('./nova-mercado')({ texto, lista, novoId, erro, achar, paraLixo });
const registos = require('./nova-registos')({ texto, lista, numero, novoId, erro, achar, paraLixo, subValido, porRever });

/** Every change a person can make. Each gets (n, args, ctx) and answers with what to tell them. */
const OPS = {
  ideia_guardar(n, a) { const t = texto(a.texto, 8000); if (t.length < 20) erro('Conte em duas ou três frases o que é o projecto.'); n.ideia = t; return { aviso: 'Guardado. A IA lê estas palavras em todos os passos.' }; },
  /** At the end: a person tried what they had asked for, and says it is there. */
  frase_vista(n, a) { const c = n.cobertura[Math.round(numero(a.i))]; if (!c) erro('Essa frase já não existe.'); c.visto = a.visto !== false; return { aviso: '' }; },
  ...registos.OPS,
  ...mercado.OPS,
  // ---- subprojectos
  sub_criar(n, a) {
    const nome = texto(a.nome, 80) || erro('Dê um nome ao subprojecto.');
    if (n.subs.some((s) => s.nome.toLowerCase() === nome.toLowerCase())) erro('Já existe um subprojecto com esse nome.');
    const s = { id: novoId('sub'), nome, frase: texto(a.frase, 300), pasta: caminho(a.pasta), arquivado: false };
    n.subs.push(s);
    // The same thing, seen from the drawing: the block it grew from, or a new application.
    const origem = n.blocos.find((b) => b.id === a.bloco && !b.pai && !b.sub);
    if (origem) origem.sub = s.id;
    else n.blocos.push(normalizarBloco({ id: novoId('blc'), nome, frase: s.frase, tipo: 'aplicacao', sub: s.id, ficheiros: s.pasta ? [s.pasta] : [], ...lugar(n, '') }));
    return { aviso: `${nome} criado.`, id: s.id };
  },
  sub_editar(n, a) {
    const s = achar(n.subs, a.id, 'Subprojecto');
    if (a.nome !== undefined) s.nome = texto(a.nome, 80) || s.nome;
    if (a.frase !== undefined) s.frase = texto(a.frase, 300);
    if (a.pasta !== undefined) s.pasta = caminho(a.pasta);
    const b = n.blocos.find((x) => x.sub === s.id);
    if (b) { b.nome = s.nome; if (a.frase !== undefined) b.frase = s.frase; }
    return { aviso: 'Guardado.' };
  },
  sub_arquivar(n, a) {
    const s = achar(n.subs, a.id, 'Subprojecto');
    s.arquivado = a.arquivado !== false;
    return { aviso: s.arquivado ? `${s.nome} arquivado.` : `${s.nome} voltou.` };
  },
  sub_apagar(n, a, ctx) {
    const s = achar(n.subs, a.id, 'Subprojecto');
    const b = n.blocos.find((x) => x.sub === s.id);
    const l = paraLixo(n, 'sub', s.nome, s, ctx, { etiquetas: Object.keys(n.etiquetas).filter((k) => n.etiquetas[k] === s.id), canvas: n.canvas[s.id] || null, bloco: b?.id || '' });
    n.subs = n.subs.filter((x) => x !== s);
    if (b) b.sub = '';
    delete n.canvas[s.id];
    for (const k of l.extra.etiquetas) delete n.etiquetas[k];
    return { aviso: `${s.nome} foi para o lixo. As tarefas e os documentos ficam no projecto.`, anular: l.id };
  },
  etiquetar(n, a) {
    const sub = subValido(n, a.sub);
    for (const id of lista(a.ids).map((x) => texto(x, 120)).filter(Boolean)) { if (sub) n.etiquetas[id] = sub; else delete n.etiquetas[id]; }
    return { aviso: 'Guardado.' };
  },

  // ---- desenho
  bloco_criar(n, a) {
    if (a.pai && !n.blocos.some((b) => b.id === a.pai)) erro('O bloco de cima já não existe.');
    const b = normalizarBloco({ ...lugar(n, a.pai || ''), ...a, id: novoId('blc'), nome: a.nome || 'Novo bloco', tipo: a.tipo || (a.pai ? 'peca' : 'aplicacao'), sub: '' });
    n.blocos.push(b);
    return { aviso: '', id: b.id };
  },
  bloco_editar(n, a) {
    const b = achar(n.blocos, a.id, 'Bloco');
    const novo = normalizarBloco({ ...b, ...Object.fromEntries(['nome', 'frase', 'tipo', 'forma', 'tecnologia', 'grupo', 'papel', 'ficheiros', 'x', 'y'].filter((k) => a[k] !== undefined).map((k) => [k, a[k]])) });
    Object.assign(b, novo);
    const s = n.subs.find((x) => x.id === b.sub);
    if (s) { s.nome = b.nome; s.frase = b.frase; }
    return { aviso: '' };
  },
  bloco_apagar(n, a, ctx) {
    const b = achar(n.blocos, a.id, 'Bloco');
    if (b.sub) erro('Este bloco é um subprojecto. Apague-o em Hoje.');
    const dentro = [b];
    for (let i = 0; i < dentro.length; i += 1) dentro.push(...n.blocos.filter((x) => x.pai === dentro[i].id));
    const ids = new Set(dentro.map((x) => x.id));
    const l = paraLixo(n, 'bloco', b.nome, dentro, ctx, { ligacoes: n.ligacoes.filter((x) => ids.has(x.de) || ids.has(x.para)), acessos: n.pessoas.map((p) => [p.id, Object.fromEntries(Object.entries(p.acessos).filter(([k]) => ids.has(k)))]) });
    n.blocos = n.blocos.filter((x) => !ids.has(x.id));
    n.ligacoes = n.ligacoes.filter((x) => !ids.has(x.de) && !ids.has(x.para));
    for (const p of n.pessoas) for (const id of ids) delete p.acessos[id];
    return { aviso: `${b.nome} foi para o lixo.`, anular: l.id };
  },
  /** On if it was off, off if it was on. Says when the new arrow closes a circle. */
  ligacao_trocar(n, a) {
    const de = achar(n.blocos, a.de, 'Bloco');
    const para = achar(n.blocos, a.para, 'Bloco');
    if (de === para) erro('Um bloco não precisa de si próprio.');
    const i = n.ligacoes.findIndex((l) => l.de === de.id && l.para === para.id);
    if (i >= 0) { n.ligacoes.splice(i, 1); return { aviso: `${de.nome} deixou de precisar de ${para.nome}.` }; }
    const circulo = chega(n.ligacoes, para.id, de.id);
    n.ligacoes.push(normalizarLigacao({ ...a, de: de.id, para: para.id }));
    return { aviso: circulo ? `Fez um círculo: ${para.nome} já precisa de ${de.nome}. Mudar um pode partir o outro. Pense no que os dois partilham.` : '', circulo };
  },
  ligacao_editar(n, a) {
    const l = n.ligacoes.find((x) => x.de === a.de && x.para === a.para) || erro('Essa ligação já não existe.');
    Object.assign(l, normalizarLigacao({ ...l, ...Object.fromEntries(['frase', 'tipo', 'como', 'linha'].filter((k) => a[k] !== undefined).map((k) => [k, a[k]])) }));
    return { aviso: '' };
  },
  /**
   * A translator between a rule and a tool. The arrows end up pointing at the rule: the
   * translator knows both sides, and the rule knows nobody (Clean Architecture, p. 161).
   */
  tradutor_meter(n, a) {
    const de = achar(n.blocos, a.de, 'Bloco');
    const para = achar(n.blocos, a.para, 'Bloco');
    const i = n.ligacoes.findIndex((l) => l.de === de.id && l.para === para.id);
    if (i < 0) erro('Essa ligação já não existe.');
    const antes = n.ligacoes[i];
    const b = normalizarBloco({ id: novoId('blc'), nome: a.nome || `Tradutor de ${para.nome}`, frase: a.frase || `Fala com ${para.nome}, para «${de.nome}» não o conhecer.`, tipo: de.pai ? 'peca' : 'aplicacao', forma: 'backend', papel: 'tradutor', pai: de.pai, ...lugar(n, de.pai) });
    n.blocos.push(b);
    n.ligacoes.splice(i, 1, normalizarLigacao({ de: b.id, para: de.id, frase: 'cumpre o que a regra pede' }), normalizarLigacao({ ...antes, de: b.id, para: para.id }));
    // On a board somebody arranged, it goes in the middle of the two.
    const pos = n.quadros[de.pai || 'apps']?.pos;
    if (pos?.[de.id] && pos?.[para.id]) pos[b.id] = [Math.round((pos[de.id][0] + pos[para.id][0]) / 2) + 24, Math.round((pos[de.id][1] + pos[para.id][1]) / 2)];
    return { aviso: `«${b.nome}» fica entre os dois. Se ${para.nome} mudar, só ele muda.`, id: b.id };
  },
  ligacao_virar(n, a) {
    const l = n.ligacoes.find((x) => x.de === a.de && x.para === a.para) || erro('Essa ligação já não existe.');
    if (n.ligacoes.some((x) => x.de === l.para && x.para === l.de)) n.ligacoes = n.ligacoes.filter((x) => x !== l);
    else Object.assign(l, { de: l.para, para: l.de });
    return { aviso: 'A seta aponta agora para a regra.' };
  },

  // ---- as perguntas do livro, no sítio onde se decide (public/nova/ideias.js)
  /** «Está certo assim, porque…», «Deixar assim», «É do programa»: said once, not asked again. */
  pergunta_fechar(n, a, ctx) {
    const chave = texto(a.chave, 200) || erro('Falta a pergunta.');
    if (a.motivo && !texto(a.resposta)) erro('Diga porque está certo assim: é o que fica escrito para quem vier depois.');
    n.respondidas[chave] = { resposta: texto(a.resposta, 600), em: ctx.agora };
    return { aviso: a.motivo ? 'Guardado.' : '' };
  },
  regra_guardar(n, a, ctx) {
    const t = texto(a.texto, 300) || erro('Escreva a regra, numa frase.');
    const antes = a.id && achar(n.regras, a.id, 'Regra');
    if (n.regras.some((r) => r !== antes && r.texto.toLowerCase() === t.toLowerCase())) erro('Essa regra já está escrita.');
    const r = antes || { id: novoId('reg'), de: texto(a.de, 80), sub: subValido(n, a.sub) };
    // A decision taken in the caderno replaces where the rule first came from: it is no longer the AI's guess.
    Object.assign(r, { texto: t, quem: a.quem !== undefined ? texto(a.quem, 160) : r.quem || '', em: ctx.agora, por: ctx.nome, ...(antes && a.de ? { de: texto(a.de, 80) } : {}) });
    if (!antes) n.regras.push(r);
    if (a.chave) n.respondidas[texto(a.chave, 200)] = { resposta: 'É uma regra', em: ctx.agora };
    if (antes) porRever(n, [['Requisitos', 'Os requisitos ainda cumprem esta regra?'], ['Trabalho', 'As tarefas por começar ainda a cumprem?']], `Mudou uma regra do projecto: ${t}`, ctx.agora, r.sub);
    return { id: r.id, aviso: 'É uma regra do projecto. Vai no princípio de cada pedido à IA.' };
  },
  /** «Já existe»: the code had it before the platform did. A person says so, one or a whole area at a time. */
  requisitos_existem(n, a, ctx) {
    if (!ctx.quemId) erro('Só uma pessoa diz o que já está feito.');
    const chaves = [...new Set(lista(a.chaves).map((c) => texto(c, 200)).filter(Boolean))].slice(0, 2000);
    if (!chaves.length) erro('Diga quais.');
    for (const c of chaves) if (a.sim === false) delete n.existem[c]; else n.existem[c] = { em: ctx.agora, por: ctx.nome };
    const quantos = chaves.length === 1 ? 'Um requisito' : `${chaves.length} requisitos`;
    return { aviso: a.sim === false ? `${quantos}: volta a dizer «Por construir».` : `${quantos}: já ${chaves.length === 1 ? 'existe' : 'existem'} no código.` };
  },
  regra_apagar(n, a, ctx) {
    const r = achar(n.regras, a.id, 'Regra');
    n.regras = n.regras.filter((x) => x !== r);
    return { aviso: 'Regra no lixo.', anular: paraLixo(n, 'regra', r.texto, r, ctx).id };
  },
  /** What a requirement is (business or engineering), who may ask to change it, and what it serves. */
  rotulo_guardar(n, a) {
    const chave = texto(a.chave, 200) || erro('Falta o requisito.');
    // Its number or title changed in the repository: what was said of it, and what serves it, follows.
    const antes = texto(a.antes, 200);
    if (antes && antes !== chave && n.rotulos[antes]) {
      n.rotulos[chave] = { ...n.rotulos[antes], ...n.rotulos[chave] };
      delete n.rotulos[antes];
      for (const x of Object.values(n.rotulos)) if (x.serve === antes) x.serve = chave;
    }
    const r = { etiqueta: '', quem: '', serve: '', ...n.rotulos[chave], ...Object.fromEntries(['etiqueta', 'quem', 'serve'].filter((k) => a[k] !== undefined).map((k) => [k, a[k]])) };
    if (r.etiqueta && !Ideias.ETIQUETAS.some((e) => e.id === r.etiqueta)) erro('Etiqueta desconhecida.');
    n.rotulos[chave] = r;
    return { aviso: '' };
  },
  /** Ties between the business, the requirements and the code: `sim` and `nao` are lists of { a, b, porque }. The last word stands. */
  fios_guardar(n, a, ctx) {
    const par = (x) => [x.a, x.b].sort().join('|');
    const novos = [...lista(a.sim).map((x) => ({ ...x, sim: true })), ...lista(a.nao).map((x) => ({ ...x, sim: false }))].filter((x) => FIO.test(x?.a) && FIO.test(x?.b) && x.a !== x.b).slice(0, 500);
    if (!novos.length) erro('Diga o que quer ligar.');
    const pares = new Set(novos.map(par));
    n.fios = [...n.fios.filter((f) => !pares.has(par(f))), ...novos.map((x) => ({ a: texto(x.a, 260), b: texto(x.b, 260), sim: x.sim, porque: texto(x.porque, 240), em: ctx.agora, por: ctx.nome }))];
    const [s, t] = [novos.filter((x) => x.sim).length, novos.filter((x) => !x.sim).length];
    return { aviso: [s && `${s === 1 ? 'Uma ligação guardada' : `${s} ligações guardadas`}.`, t && `${t === 1 ? 'Uma recusada' : `${t} recusadas`}, e não volta${t === 1 ? '' : 'm'} a aparecer.`].filter(Boolean).join(' ') };
  },
  servir(n, a) {
    const id = texto(a.tarefa, 80) || erro('Falta a tarefa.');
    if (texto(a.serve)) n.servem[id] = a.serve; else delete n.servem[id];
    return { aviso: '' };
  },
  /** One of the short answers that are due at a moment: why not buy, who gets in, what is kept. */
  ponto_guardar(n, a, ctx) {
    if (!PONTOS.includes(a.id)) erro('Ponto desconhecido.');
    const t = texto(a.texto, 1000);
    if (t) n.pontos[a.id] = { texto: t, em: ctx.agora, por: ctx.nome }; else delete n.pontos[a.id];
    return { aviso: 'Guardado.' };
  },

  /**
   * What changed on the drawing board of one level, all at once: `criar`, `editar`, `apagar`
   * (blocks), `ligar` (new or changed), `desligar`, and where things sit. A block deleted
   * and brought back by «desfazer» comes back whole from the trash.
   */
  quadro_guardar(n, a, ctx) {
    const pai = texto(a.pai, 60);
    if (pai && !n.blocos.some((b) => b.id === pai)) erro('O bloco de cima já não existe.');
    const mapa = {};
    const recusados = [];
    const de = (id) => mapa[id] || id;
    for (const b of lista(a.criar)) {
      const id = /^[\w-]{3,60}$/.test(b?.id || '') ? b.id : erro('Um bloco veio sem identificação.');
      const noLixo = n.lixo.find((l) => l.tipo === 'bloco' && lista(l.item).some((x) => x.id === id));
      if (noLixo) {
        OPS.recuperar(n, { id: noLixo.id }, ctx);
        // The board says which arrows this level has (`ligar`). The ones from the trash may belong to a part that was deleted on purpose.
        // One that points at something kept off this board stays: the board cannot say it.
        const daqui = (x) => n.blocos.some((y) => y.id === x && y.pai === pai) && !lista(a.fora).includes(x);
        n.ligacoes = n.ligacoes.filter((x) => !((x.de === id && daqui(x.para)) || (x.para === id && daqui(x.de))));
      }
      const deFora = ['pessoa', 'externo', 'sistema'].includes(b.tipo);
      const igual = n.blocos.find((x) => x.id === id) || (deFora && n.blocos.find((x) => !x.pai && x.tipo === b.tipo && x.nome.toLowerCase() === texto(b.nome).toLowerCase()));
      if (igual) { mapa[id] = igual.id; if (igual.id === id) OPS.bloco_editar(n, { ...b, id }, ctx); continue; }
      n.blocos.push(normalizarBloco({ ...b, id, pai: deFora ? '' : pai, sub: '', nome: b.nome || 'Novo bloco' }));
    }
    for (const b of lista(a.editar)) if (n.blocos.some((x) => x.id === de(b.id))) OPS.bloco_editar(n, { ...b, id: de(b.id) }, ctx);
    for (const id of lista(a.apagar)) {
      const b = n.blocos.find((x) => x.id === id);
      if (b?.sub) recusados.push(b.nome); else if (b) OPS.bloco_apagar(n, { id }, ctx);
    }
    for (const l of lista(a.desligar)) n.ligacoes = n.ligacoes.filter((x) => !(x.de === de(l.de) && x.para === de(l.para)));
    for (const l of lista(a.ligar)) {
      const nova1 = normalizarLigacao({ ...l, de: de(l.de), para: de(l.para) });
      if (nova1.de === nova1.para || ![nova1.de, nova1.para].every((id) => n.blocos.some((b) => b.id === id))) continue;
      const antiga = n.ligacoes.find((x) => x.de === nova1.de && x.para === nova1.para);
      if (antiga) Object.assign(antiga, nova1); else n.ligacoes.push(nova1);
    }
    n.quadros[pai || (a.lente === 'volta' ? 'volta' : 'apps')] = {
      pos: a.pos ? Object.fromEntries(Object.entries(a.pos).map(([id, p]) => [de(id), p])) : null, fora: lista(a.fora).map(de),
    };
    return { aviso: recusados.length ? `«${recusados.join('», «')}» é um subprojecto. Apaga-se em Hoje.` : '', mapa, recusados };
  },
  desenho_guardar(n, a, ctx) {
    const pai = texto(a.pai, 60);
    const blocos = n.blocos.filter((b) => b.pai === pai);
    if (!blocos.length) erro('Ainda não há nada desenhado neste nível.');
    const v = Math.max(0, ...n.desenhos.filter((d) => d.pai === pai).map((d) => d.v)) + 1;
    const ids = new Set(blocos.map((b) => b.id));
    n.desenhos.unshift({ v, pai, em: ctx.agora, por: ctx.nome, motivo: texto(a.motivo, 400) || erro('Diga porque mudou.'), blocos: JSON.parse(JSON.stringify(blocos)), ligacoes: n.ligacoes.filter((l) => ids.has(l.de) && ids.has(l.para)) });
    if (v > 1) porRever(n, [['Decisões', 'As decisões ainda servem este desenho?'], ['Trabalho', 'As tarefas por começar ainda fazem sentido?']], `O desenho passou à versão ${v}.`, ctx.agora, n.blocos.find((b) => b.id === pai)?.sub || '');
    return { aviso: `Versão ${v} do desenho em uso. As tarefas já começadas acabam na versão antiga.` };
  },
  desenho_repor(n, a, ctx) {
    const d = n.desenhos.find((x) => x.pai === texto(a.pai, 60) && x.v === numero(a.v)) || erro('Versão não encontrada.');
    const agora = new Set(n.blocos.filter((b) => b.pai === d.pai).map((b) => b.id));
    const antes = new Set(d.blocos.map((b) => b.id));
    const sai = n.blocos.filter((b) => agora.has(b.id) && !antes.has(b.id) && !b.sub);
    if (sai.length) paraLixo(n, 'bloco', sai.map((b) => b.nome).join(', '), sai, ctx, { ligacoes: n.ligacoes.filter((l) => sai.some((b) => b.id === l.de || b.id === l.para)), acessos: [] });
    const fora = new Set(sai.map((b) => b.id));
    n.blocos = [...n.blocos.filter((b) => !fora.has(b.id) && !antes.has(b.id)), ...d.blocos.map((b) => ({ ...b, sub: n.subs.some((s) => s.id === b.sub) ? b.sub : '' }))];
    n.ligacoes = [...n.ligacoes.filter((l) => !fora.has(l.de) && !fora.has(l.para) && !(antes.has(l.de) && antes.has(l.para))), ...d.ligacoes];
    return { aviso: `O desenho voltou à versão ${d.v}.` };
  },
  repositorio_trazido(n, a, ctx) {
    n.trazido = ctx.agora;
    return { aviso: '' };
  },
  /**
   * The drawing becomes the repository's (nova-trazer.js works out what changes, and shows it first). A block
   * that is the same keeps its id, so what points at it stays; one that leaves goes to the trash; and each
   * level is kept as a version before it changes.
   */
  desenho_acertar(n, a, ctx) {
    const mapa = { ...a.casados };
    for (const b of lista(a.blocos)) if (!mapa[b.id]) mapa[b.id] = novoId('blc');
    const antes = new Map(lista(a.cobertos).map((pai) => [pai, n.blocos.filter((b) => b.pai === pai)]).filter(([, l]) => l.length));
    for (const [pai, l] of antes) {
      const ids = new Set(l.map((b) => b.id));
      n.desenhos.unshift({ v: Math.max(0, ...n.desenhos.filter((d) => d.pai === pai).map((d) => d.v)) + 1, pai, em: ctx.agora, por: ctx.nome, motivo: 'Como estava antes de acertar com o repositório.', blocos: JSON.parse(JSON.stringify(l)), ligacoes: n.ligacoes.filter((x) => ids.has(x.de) && ids.has(x.para)) });
    }
    for (const id of lista(a.saem)) { const b = n.blocos.find((x) => x.id === id); if (b && !b.sub) OPS.bloco_apagar(n, { id }, ctx); }
    const doRepo = new Set();
    for (const v of [...lista(a.blocos)].sort((x, y) => Number(Boolean(x.pai)) - Number(Boolean(y.pai)))) {
      const id = mapa[v.id]; doRepo.add(id);
      const b = n.blocos.find((x) => x.id === id);
      const dito = { nome: v.nome, frase: v.frase, tipo: v.tipo, forma: v.forma, ficheiros: v.ficheiros };
      if (b) OPS.bloco_editar(n, { id, ...dito }, ctx); else n.blocos.push(normalizarBloco({ ...v, ...dito, id, sub: '', pai: mapa[v.pai] || '' }));
    }
    n.ligacoes = n.ligacoes.filter((l) => !(doRepo.has(l.de) && doRepo.has(l.para)));
    for (const l of lista(a.ligacoes)) { const [de, para] = [mapa[l.de], mapa[l.para]]; if (de && para && de !== para && !n.ligacoes.some((x) => x.de === de && x.para === para)) n.ligacoes.push(normalizarLigacao({ ...l, de, para })); }
    // Um nível novo arruma-se de novo: as posições antigas eram de outro desenho.
    for (const pai of lista(a.cobertos)) for (const k of pai ? [pai] : ['volta', 'apps']) delete n.quadros[k];
    for (const [k, pos] of Object.entries(a.lugares || {})) n.quadros[mapa[k] || k] = { pos: Object.fromEntries(Object.entries(pos).map(([id, p]) => [mapa[id] || id, p])), fora: [] };
    n.soDaqui = lista(a.ficam).filter((id) => n.blocos.some((b) => b.id === id));
    n.trazido = n.trazido || ctx.agora;
    return { aviso: 'O desenho é agora o do repositório. O de antes está em Versões, e o que saiu está no lixo.' };
  },
  /** Several blocks and arrows at once: from a diagram, or the AI's draft a person said yes to. An arrow may end in a block already here, by its id. */
  blocos_importar(n, a) {
    const vindos = lista(a.blocos).map(normalizarBloco).filter(Boolean);
    let novos = 0;
    const mapa = {};
    for (const b of vindos) {
      const igual = n.blocos.find((x) => x.pai === b.pai && x.nome.toLowerCase() === b.nome.toLowerCase());
      if (igual) {
        mapa[b.id] = igual.id;
        igual.ficheiros = [...new Set([...igual.ficheiros, ...b.ficheiros])];
        if (!igual.frase) igual.frase = b.frase;
        if (!igual.forma) igual.forma = b.forma;
      } else {
        const id = novoId('blc');
        mapa[b.id] = id;
        n.blocos.push({ ...b, id, sub: '', ...lugar(n, b.pai, b.tipo) });
        novos += 1;
      }
    }
    const alvo = (id) => mapa[id] || (n.blocos.some((b) => b.id === id) ? id : '');
    for (const l of lista(a.ligacoes)) {
      const [de, para] = [alvo(l.de), alvo(l.para)];
      if (de && para && de !== para && !n.ligacoes.some((x) => x.de === de && x.para === para)) n.ligacoes.push(normalizarLigacao({ ...l, de, para }));
    }
    return { aviso: `${novos} blocos novos, ${vindos.length - novos} já existiam.` };
  },

  // ---- a crítica da IA, depois de o engenheiro desenhar
  /** Written by the route with what the model asked. What a person answered stays; what was open is replaced. */
  criticas_guardar(n, a, ctx) {
    const pai = texto(a.pai, 60);
    const novas = lista(a.perguntas).slice(0, 5).map((p) => ({ id: novoId('crt'), pai, tipo: p.tipo, blocos: lista(p.blocos), pergunta: p.pergunta, porque: p.porque, estado: 'aberta', resposta: '', em: ctx.agora }));
    n.criticas = [...novas, ...n.criticas.filter((c) => c.pai !== pai || c.estado !== 'aberta')];
    n.pareceres[pai || 'topo'] = { em: ctx.agora, forte: texto(a.forte, 400), desenho: impressao(n, pai) };
    return { aviso: novas.length ? `${novas.length === 1 ? 'Uma pergunta' : `${novas.length} perguntas`} sobre o seu desenho.` : 'Sem perguntas: o desenho está de pé.' };
  },
  critica_responder(n, a) {
    const c = achar(n.criticas, a.id, 'Pergunta');
    c.estado = a.estado === 'mudei' ? 'mudei' : 'certo';
    c.resposta = texto(a.resposta, 600);
    if (c.estado === 'certo' && !c.resposta) erro('Diga porque está certo assim: é o que fica escrito para quem vier depois.');
    return { aviso: 'Guardado.' };
  },

  // ---- pessoas, acessos e vistas
  pessoa_criar(n, a) {
    const p = { id: novoId('pes'), nome: texto(a.nome, 80) || erro('Quem é esta pessoa?'), frase: texto(a.frase, 300), acessos: {} };
    n.pessoas.push(p);
    return { aviso: `${p.nome} criado. Diga agora onde entra.`, id: p.id };
  },
  pessoa_editar(n, a, ctx) {
    const p = achar(n.pessoas, a.id, 'Tipo de pessoa');
    if (a.nome !== undefined) p.nome = texto(a.nome, 80) || p.nome;
    if (a.frase !== undefined) p.frase = texto(a.frase, 300);
    if (a.acessos) {
      const antes = JSON.stringify(p.acessos);
      p.acessos = Object.fromEntries(Object.entries(a.acessos).filter(([b, t]) => n.blocos.some((x) => x.id === b) && texto(t)).map(([b, t]) => [b, texto(t, 60)]));
      if (antes !== '{}' && antes !== JSON.stringify(p.acessos)) porRever(n, [['Requisitos', `Os ecrãs e os testes de «${p.nome}» ainda estão certos?`]], 'Mudou o que esta pessoa alcança.', ctx.agora);
    }
    return { aviso: 'Guardado.' };
  },
  pessoa_apagar(n, a, ctx) {
    const p = achar(n.pessoas, a.id, 'Tipo de pessoa');
    n.pessoas = n.pessoas.filter((x) => x !== p);
    return { aviso: `${p.nome} foi para o lixo.`, anular: paraLixo(n, 'pessoa', p.nome, p, ctx).id };
  },
  vista_criar(n, a) {
    const v = { id: novoId('vis'), nome: texto(a.nome, 80) || erro('Dê um nome à vista.'), pai: texto(a.pai, 60), pessoa: texto(a.pessoa, 60) };
    n.vistas.push(v);
    return { aviso: 'Vista guardada. Usa os mesmos blocos: mudar um nome muda-o em todas.', id: v.id };
  },
  vista_apagar(n, a, ctx) {
    const v = achar(n.vistas, a.id, 'Vista');
    n.vistas = n.vistas.filter((x) => x !== v);
    return { aviso: 'Vista no lixo. Os blocos ficam.', anular: paraLixo(n, 'vista', v.nome, v, ctx).id };
  },

  // ---- canvas, com versões
  canvas_responder(n, a, ctx) {
    const sub = subValido(n, a.sub);
    // The business model view asks the nine questions in every project, whatever its own questions are.
    const q = [...perguntasDe(ctx.project, sub), ...(sub ? [] : CANVAS.interno)].find((x) => x.id === a.bloco) || erro('Pergunta não encontrada.');
    const c = n.canvas[sub] || (n.canvas[sub] = { emUso: null, rascunho: null, anteriores: [] });
    if (!c.rascunho) c.rascunho = { v: (c.emUso?.v || 0) + 1, respostas: JSON.parse(JSON.stringify(c.emUso?.respostas || {})), em: ctx.agora, por: ctx.nome, motivo: '' };
    const antes = c.rascunho.respostas[q.id] || {};
    const prova = PROVAS.includes(a.prova) ? a.prova : antes.prova || 'por_provar';
    const quem = a.quem !== undefined ? texto(a.quem, 600) : antes.quem || '';
    if (prova === 'provado' && !quem) erro('Quem o disse, e o que disse? Sem uma pessoa e uma frase, continua por provar.');
    c.rascunho.respostas[q.id] = { texto: a.texto !== undefined ? texto(a.texto) : antes.texto || '', prova, quem };
    c.rascunho.em = ctx.agora;
    if (n.propostas[sub]) delete n.propostas[sub][q.id];
    return { aviso: '' };
  },
  canvas_usar(n, a, ctx) {
    const sub = subValido(n, a.sub);
    const c = n.canvas[sub];
    if (!c?.rascunho) erro('Não há rascunho para pôr em uso.');
    if (c.emUso && !texto(a.motivo)) erro('Diga porque mudou.');
    const qs = perguntasDe(ctx.project, sub);
    const mudou = qs.filter((q) => (c.emUso?.respostas[q.id]?.texto || '') !== (c.rascunho.respostas[q.id]?.texto || '')).map((q) => q.nome);
    const primeira = !c.emUso;
    if (c.emUso) c.anteriores.unshift(c.emUso);
    c.emUso = { ...c.rascunho, em: ctx.agora, por: ctx.nome, motivo: texto(a.motivo, 400) || 'Primeira versão.' };
    c.rascunho = null;
    if (!primeira && mudou.length) {
      const porque = `Mudou no canvas: ${mudou.join(', ')}.`;
      porRever(n, [['Requisitos', 'Os requisitos ainda servem?'], ['Desenho', 'O desenho ainda serve?'], ['Plano', 'A meta do ciclo ainda faz sentido?']], porque, ctx.agora, sub);
    }
    return { aviso: `Versão ${c.emUso.v} em uso.${!primeira && mudou.length ? ' Há páginas a rever.' : ''} As tarefas já começadas acabam na versão antiga.` };
  },
  canvas_descartar(n, a, ctx) {
    const c = n.canvas[subValido(n, a.sub)];
    if (!c?.rascunho) erro('Não há rascunho.');
    const l = paraLixo(n, 'rascunho', `Rascunho ${c.rascunho.v} do canvas`, c.rascunho, ctx, { sub: a.sub || '' });
    c.rascunho = null;
    return { aviso: 'Rascunho no lixo.', anular: l.id };
  },
  canvas_repor(n, a, ctx) {
    const c = n.canvas[subValido(n, a.sub)];
    const v = [c?.emUso, ...(c?.anteriores || [])].find((x) => x?.v === numero(a.v)) || erro('Versão não encontrada.');
    if (c.rascunho) erro('Já há um rascunho. Ponha-o em uso ou descarte-o primeiro.');
    c.rascunho = { ...JSON.parse(JSON.stringify(v)), v: (c.emUso?.v || 0) + 1, em: ctx.agora, por: ctx.nome, motivo: '' };
    return { aviso: `A versão ${v.v} foi copiada para um rascunho.` };
  },
  revisao_fechar(n, a) {
    const r = achar(n.revisoes, a.id, 'Item');
    n.revisoes = n.revisoes.filter((x) => x !== r);
    return { aviso: 'Revisto.' };
  },

  // ---- ciclos
  ciclo_criar(n, a, ctx) {
    if (n.ciclos.some((c) => c.estado === 'em_curso')) erro('Já há um ciclo em curso. Feche-o primeiro.');
    const c = { id: novoId('cic'), numero: n.ciclos.length + 1, meta: texto(a.meta, 300) || erro('Escreva a meta: o que alguém poderá fazer no fim?'), ate: texto(a.ate, 20), serve: texto(a.serve, 200), mostrar: texto(a.mostrar, 120), estado: 'em_curso', tarefas: lista(a.tarefas).map((t) => texto(t, 80)), licao: '', cumprida: false, em: ctx.agora, fechadoEm: '' };
    n.ciclos.unshift(c);
    return { aviso: `Ciclo ${c.numero} começado.`, id: c.id };
  },
  ciclo_editar(n, a) {
    const c = achar(n.ciclos, a.id, 'Ciclo');
    if (a.meta !== undefined) c.meta = texto(a.meta, 300) || c.meta;
    if (a.ate !== undefined) c.ate = texto(a.ate, 20);
    if (a.serve !== undefined) c.serve = texto(a.serve, 200);
    if (a.mostrar !== undefined) c.mostrar = texto(a.mostrar, 120);
    if (a.ordem !== undefined) c.ordem = Boolean(a.ordem);
    if (a.tarefas) c.tarefas = [...new Set(lista(a.tarefas).map((t) => texto(t, 80)).filter(Boolean))];
    return { aviso: 'Guardado.' };
  },
  ciclo_fechar(n, a, ctx) {
    const c = achar(n.ciclos, a.id, 'Ciclo');
    c.licao = texto(a.licao, 1000) || erro('O que aprendeu neste ciclo?');
    c.cumprida = a.cumprida === true || a.cumprida === 'sim';
    c.custou = texto(a.custou, 1000);
    c.cedo = texto(a.cedo, 1000);
    c.estado = 'fechado';
    c.fechadoEm = ctx.agora;
    if (c.custou) porRever(n, [['Desenho', `Falta uma separação aqui? ${c.custou}`.slice(0, 280)]], `No ciclo ${c.numero}, isto custou mais do que devia.`, ctx.agora);
    if (c.cedo) porRever(n, [['Decisões', `Volta a ficar em aberto? ${c.cedo}`.slice(0, 280)]], `No ciclo ${c.numero}, isto decidiu-se cedo demais.`, ctx.agora);
    // The signals of what was postponed: the answers given here, and the rest asked in Hoje.
    const acordou = new Set(lista(a.acordou));
    const visto = new Set(lista(a.ainda));
    for (const d of n.adiadas) d.perguntar = acordou.has(d.id) || (!visto.has(d.id) && !acordou.size && !visto.size);
    porRever(n, [['Canvas', `Muda alguma coisa? ${c.licao}`.slice(0, 280)]], `O ciclo ${c.numero} acabou.`, ctx.agora);
    return { aviso: `Ciclo ${c.numero} fechado. O que aprendeu está a rever no canvas.` };
  },

  // ---- decisões adiadas
  adiar(n, a, ctx) {
    n.adiadas.unshift({ id: novoId('adi'), titulo: texto(a.titulo, 200) || erro('Que decisão?'), sinal: texto(a.sinal, 300) || erro('O que tem de acontecer para voltar a isto?'), sub: subValido(n, a.sub), caro: a.caro === true || a.caro === 'sim', em: ctx.agora });
    return { aviso: 'Adiada, com um sinal.' };
  },
  /** «Ainda não»: the signal did not show up. It is asked again when a cycle closes or something fails. */
  adiada_ainda(n, a) {
    achar(n.adiadas, a.id, 'Decisão').perguntar = false;
    return { aviso: 'Volto a perguntar quando fechar um ciclo, ou registar um problema.' };
  },
  /** Woken up and opened again: it leaves the ones that wait. */
  adiada_acordar(n, a) {
    const d = achar(n.adiadas, a.id, 'Decisão');
    n.adiadas = n.adiadas.filter((x) => x !== d);
    return { aviso: '' };
  },
  adiada_apagar(n, a, ctx) {
    const d = achar(n.adiadas, a.id, 'Decisão');
    n.adiadas = n.adiadas.filter((x) => x !== d);
    return { aviso: 'No lixo.', anular: paraLixo(n, 'adiada', d.titulo, d, ctx).id };
  },

  // ---- publicar e observar
  alojamento(n, a) {
    n.alojamento = { ...n.alojamento, ...Object.fromEntries(['sitio', 'custo', 'teste', 'producao', 'motivo', 'programa'].filter((k) => a[k] !== undefined).map((k) => [k, a[k]])) };
    return { aviso: 'Guardado.' };
  },
  /** A record of what went out, made by a person. The platform does not deploy by itself yet. */
  publicacao_registar(n, a, ctx) {
    const ambiente = a.ambiente === 'producao' ? 'producao' : 'teste';
    const versao = texto(a.versao, 40) || erro('Que versão saiu?');
    // It was live before anybody wrote it here: nothing is being released, so nothing is confirmed, and that is said.
    const antiga = ambiente === 'producao' && a.jaEstava === true;
    const desde = antiga ? Date.parse(`${texto(a.desde, 10)}T12:00:00Z`) : NaN;
    if (antiga && !(desde <= Date.parse(ctx.agora) + 86400000)) erro('Desde que dia está no ar?');
    if (ambiente === 'producao' && !antiga && lista(a.confirmacoes).length < CONFIRMACOES.length) erro('Falta confirmar a lista antes de publicar.');
    if (ambiente === 'producao' && !antiga) pessoasReais(n, a, ctx);
    const nova1 = { id: novoId('pub'), versao, ambiente, porDecidir: texto(a.porDecidir, 600), notas: texto(a.notas), em: antiga ? new Date(Math.min(desde, Date.parse(ctx.agora))).toISOString() : ctx.agora, por: ctx.nome, confirmacoes: antiga ? [] : lista(a.confirmacoes), jaEstava: antiga };
    // The newest first, by the day it went live: that is what «No ar» reads.
    const sitio = n.publicacoes.findIndex((p) => p.em <= nova1.em);
    n.publicacoes.splice(sitio < 0 ? n.publicacoes.length : sitio, 0, nova1);
    return { aviso: `Versão ${versao} registada em ${ambiente === 'producao' ? 'produção' : 'teste'}.` };
  },
  publicacao_editar(n, a) {
    const p = achar(n.publicacoes, a.id, 'Versão');
    p.notas = texto(a.notas) || erro('Diga o que mudou, para quem usa.');
    return { aviso: 'Notas guardadas.' };
  },
  problema_criar(n, a, ctx) {
    n.problemas.unshift({ id: novoId('prb'), titulo: texto(a.titulo, 200) || erro('O que falhou?'), detalhe: texto(a.detalhe), sub: subValido(n, a.sub), estado: 'aberto', licao: '', em: ctx.agora });
    for (const d of n.adiadas) d.perguntar = true;
    return { aviso: 'Problema registado.' };
  },
  problema_fechar(n, a) {
    const p = achar(n.problemas, a.id, 'Problema');
    p.licao = texto(a.licao, 1000) || erro('O que evita que se repita?');
    p.falhou = a.falhou;
    p.estado = 'fechado';
    return { aviso: 'Fechado, com a lição guardada.' };
  },
  problema_apagar(n, a, ctx) {
    const p = achar(n.problemas, a.id, 'Problema');
    n.problemas = n.problemas.filter((x) => x !== p);
    return { aviso: 'No lixo.', anular: paraLixo(n, 'problema', p.titulo, p, ctx).id };
  },

  // ---- lixo
  apagar(n, a, ctx) {
    if (a.tipo === 'tarefa') {
      const l = workItems.getWorkItems(ctx.project);
      const t = achar(l, a.id, 'Tarefa');
      if (l.some((x) => x.parentTaskId === t.id)) erro('Esta tarefa tem outras dentro. Apague-as primeiro.');
      if (t.forClaude || t.change?.status === 'open') erro('A IA está com esta tarefa. Tire-a da fila, ou rejeite a mudança, e apague depois.');
      const lx = paraLixo(n, 'tarefa', t.title, t, ctx, { etiqueta: n.etiquetas[t.id] || '' });
      // The tombstone stops a sync from planning the same task again; bringing it back lifts it.
      lx.extra.pedra = workItems.addWorkItemTombstone(ctx.project, t, { deletedAt: ctx.agora, deletedBy: ctx.nome, reason: 'lixo' })?.id || '';
      workItems.setWorkItems(ctx.project, l.filter((x) => x.id !== t.id));
      return { aviso: `${lx.nome} foi para o lixo. Pode recuperar durante ${LIXO_DIAS} dias.`, anular: lx.id };
    }
    const [campo, nome] = DO_PROJECTO[a.tipo] || erro('Isto não se apaga daqui.');
    const l = lista(ctx.project[campo]);
    const i = l.findIndex((x, k) => (a.id !== undefined && x?.id === a.id) || (a.id === undefined && k === numero(a.indice, -1)));
    if (i < 0) erro('Já não existe.');
    const lx = paraLixo(n, a.tipo, nome(l[i]), l[i], ctx, { indice: i, etiqueta: n.etiquetas[l[i]?.id] || '' });
    ctx.project[campo] = l.filter((_, k) => k !== i);
    return { aviso: `${lx.nome} foi para o lixo. Pode recuperar durante ${LIXO_DIAS} dias.`, anular: lx.id };
  },
  recuperar(n, a, ctx) {
    const l = achar(n.lixo, a.id, 'Item');
    const x = l.extra || {};
    if (l.tipo === 'tarefa') {
      if (x.pedra) workItems.restoreWorkItemTombstone(ctx.project, x.pedra);
      workItems.setWorkItems(ctx.project, [...workItems.getWorkItems(ctx.project).filter((t) => t.id !== l.item.id), l.item]);
      if (x.etiqueta) n.etiquetas[l.item.id] = x.etiqueta;
    } else if (DO_PROJECTO[l.tipo]) {
      const [campo] = DO_PROJECTO[l.tipo];
      const arr = [...lista(ctx.project[campo])];
      arr.splice(Math.min(numero(x.indice), arr.length), 0, l.item);
      ctx.project[campo] = arr;
      if (x.etiqueta && l.item?.id) n.etiquetas[l.item.id] = x.etiqueta;
    } else if (l.tipo === 'sub') {
      n.subs.push(l.item);
      if (x.canvas) n.canvas[l.item.id] = x.canvas;
      for (const k of lista(x.etiquetas)) n.etiquetas[k] = l.item.id;
      const b = n.blocos.find((y) => y.id === x.bloco);
      if (b) b.sub = l.item.id;
    } else if (l.tipo === 'bloco') {
      n.blocos.push(...lista(l.item).filter((b) => !n.blocos.some((y) => y.id === b.id)));
      n.ligacoes.push(...lista(x.ligacoes));
      for (const [id, ac] of lista(x.acessos)) { const p = n.pessoas.find((y) => y.id === id); if (p) Object.assign(p.acessos, ac); }
    } else if (l.tipo === 'rascunho') {
      const c = n.canvas[x.sub || ''];
      if (!c || c.rascunho) erro('Já há outro rascunho.');
      c.rascunho = l.item;
    } else if (l.tipo === 'codigo') {
      const c = n.codigos[x.codigo || ''] || erro('Este plano já não existe.');
      const { antes, saem, qual } = l.item;
      const ha = new Set(c[qual].map((y) => y.id));
      antes[qual].forEach((y, i) => { if (saem.includes(y.id) && !ha.has(y.id)) c[qual].splice(Math.min(i, c[qual].length), 0, y); });
      // Whoever pointed at them points again; anything else changed since stays as it is now.
      for (const k of ['ecras', 'modulos', 'pecas']) for (const y of c[k]) { const v = lista(antes[k]).find((z) => z.id === y.id); if (!v) continue; for (const campo of ['vai', 'usa', 'ecras']) if (Array.isArray(y[campo])) y[campo] = [...new Set([...y[campo], ...v[campo].filter((z) => saem.includes(z))])]; for (const campo of ['cumpre', 'modulo', 'ecra']) if (y[campo] === '' && saem.includes(v[campo])) y[campo] = v[campo]; }
      c.v[require('../public/nova/plano-codigo').PASSO_DE[qual]] += 1;
    } else if (l.tipo === 'caixas') {
      // Several changes made in one go: every box goes back to what it was, and the new ones leave.
      const c = n.cadernos[x.caderno || ''] || erro('Este caderno já não existe.');
      const antes = new Map(lista(l.item.antes).map((y) => [y.id, y]));
      const juntas = new Set(lista(l.item.juntas));
      c.caixas = c.caixas.filter((y) => !juntas.has(y.id)).map((y) => { const z = antes.get(y.id); antes.delete(y.id); return z || y; });
      for (const z of antes.values()) { const i = c.caixas.findIndex((y) => y.id === l.item.seguinte?.[z.id]); c.caixas.splice(i < 0 ? c.caixas.length : i, 0, z); }
      c.v += 1;
    } else if (l.tipo === 'caixa' || l.tipo === 'caderno') {
      const sub = x.caderno || x.sub || '';
      if (l.tipo === 'caderno') { if (n.cadernos[sub]) erro('Já há outro caderno.'); n.cadernos[sub] = l.item; } else { (n.cadernos[sub] || erro('Este caderno já não existe.')).caixas.push(l.item); n.cadernos[sub].v += 1; }
    } else {
      const onde = { pessoa: 'pessoas', vista: 'vistas', adiada: 'adiadas', problema: 'problemas', regra: 'regras', ...registos.LIXO, ...mercado.LIXO }[l.tipo] || erro('Não sei repor este item.');
      n[onde].push(l.item);
    }
    n.lixo = n.lixo.filter((y) => y !== l);
    return { aviso: `${l.nome} voltou ao sítio onde estava.` };
  },
  apagar_de_vez(n, a) {
    const l = achar(n.lixo, a.id, 'Item');
    n.lixo = n.lixo.filter((x) => x !== l);
    return { aviso: `${l.nome} apagado de vez.` };
  },
};

/** What only a person can confirm before production. */
/** What the drawing of one level says, as a short print: another print means it was changed since. */
function impressao(n, pai) {
  const b = n.blocos.filter((x) => x.pai === pai);
  const ids = new Set(b.map((x) => x.id));
  const dito = JSON.stringify([b.map((x) => [x.id, x.nome, x.frase, x.tipo]), n.ligacoes.filter((l) => ids.has(l.de) && ids.has(l.para)).map((l) => [l.de, l.para])]);
  return crypto.createHash('sha1').update(dito).digest('hex').slice(0, 12);
}

const linhaDoBloco = (b) => `${b.id} · ${b.nome} (${b.tipo}${b.papel ? `, ${C4.nomePapel(b.papel).toLowerCase()}` : ''})${b.frase ? `: ${b.frase}` : ''}`;
/** One level of the drawing in words: the blocks, then who needs whom. */
function nivelEmTexto(n, pai) {
  const b = n.blocos.filter((x) => x.pai === pai);
  const nome = new Map(b.map((x) => [x.id, x.nome]));
  const l = n.ligacoes.filter((x) => nome.has(x.de) && nome.has(x.para));
  return [`Blocos:\n${b.map(linhaDoBloco).join('\n')}`, l.length ? `Ligações (quem precisa de quem):\n${l.map((x) => `${nome.get(x.de)} -> ${nome.get(x.para)}${x.frase ? ` (${x.frase})` : ''}`).join('\n')}` : 'Ligações: nenhuma.'].join('\n\n');
}

/** What is missing before the AI may look: the engineer draws first. Empty when it is ready. */
function faltaParaCriticar(project, pai = '') {
  const n = ler(project);
  const b = n.blocos.filter((x) => x.pai === pai);
  if (b.length < 2) return 'Desenhe primeiro: a crítica só faz sentido com dois blocos ou mais.';
  const sem = b.find((x) => !x.frase);
  if (sem) return `Diga primeiro, numa frase, o que faz «${sem.nome}». A IA critica o que pensou, não pensa por si.`;
  const ids = new Set(b.map((x) => x.id));
  if (!n.ligacoes.some((l) => ids.has(l.de) && ids.has(l.para))) return 'Ligue primeiro os blocos: quem precisa de quem?';
  return '';
}

/** Everything the critic reads: this level, where it sits, what it has to serve, and what was already answered. */
function paraCriticar(project, pai = '') {
  const n = ler(project);
  const bloco = n.blocos.find((b) => b.id === pai);
  const sub = bloco?.sub || '';
  const c = n.canvas[sub]?.emUso?.respostas || n.canvas[sub]?.rascunho?.respostas || {};
  const canvas = perguntasDe(project, sub).filter((q) => c[q.id]?.texto).map((q) => `${q.pergunta} ${c[q.id].texto}`);
  const requisitos = lista(project.requirements).filter((r) => !sub || n.etiquetas[r.id] === sub).slice(0, 60).map((r) => `- ${texto(r.title, 140)}`);
  const respondidas = n.criticas.filter((x) => x.pai === pai && x.estado !== 'aberta').slice(0, 20).map((x) => `- ${x.pergunta} Resposta: ${x.estado === 'mudei' ? 'mudei o desenho' : 'está certo assim'}${x.resposta ? `, ${x.resposta}` : ''}.`);
  return [
    bloco ? `Nível: as peças de «${bloco.nome}»${bloco.frase ? ` (${bloco.frase})` : ''}.` : `Nível: as aplicações de «${project.name}», e quem está à volta.`,
    nivelEmTexto(n, pai),
    canvas.length ? `O que o canvas diz:\n${canvas.join('\n')}` : '',
    requisitos.length ? `Requisitos:\n${requisitos.join('\n')}` : '',
    respondidas.length ? `Já perguntado e respondido (não repita):\n${respondidas.join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
}

const NOME_PONTO = { comprar: 'Porque não uma ferramenta que já existe', seguranca: 'Quem entra, e quem vê o quê', dados: 'Que dados de pessoas se guardam', limites: 'Qualidades e limites' };
/** What comes before everything else in a request: the rules nothing may break, the need behind the task, and what is still open. */
function regrasParaIA(project, n, taskId, sub = '') {
  const regras = PRONTO.regrasDe(project, n).filter((r) => !r.sub || !sub || r.sub === sub).map((r) => `- ${r.texto}`);
  const falta = PRONTO.faltaParaPessoas(project, n);
  const pontos = Object.entries(n.pontos).map(([k, v]) => `${NOME_PONTO[k]}: ${v.texto}`);
  const r = {
    ...(regras.length ? { regrasDoNegocio: `Estas regras são verdade sempre. Nada do que escrever as pode partir. Ponha-as num sítio que não conheça o ecrã, a base de dados nem serviços de fora, com testes que corram sem eles:\n${regras.join('\n')}` } : {}),
    ...(n.servem[taskId] ? { serve: `Esta tarefa existe para: ${n.servem[taskId]}` } : {}),
    ...(pontos.length ? { decidido: pontos.join('\n') } : {}),
    ...(falta.length ? { aindaPorDecidir: `${falta.map((x) => x.nome).join('; ')}. Até lá, use só dados inventados e não ligue pessoas reais.` } : {}),
  };
  return regras.length || n.servem[taskId] || pontos.length || n.blocos.length ? r : null;
}

/**
 * The drawing beside a task, for the AI that writes the code (ler_tarefa). Two rules, as
 * decided: between applications it does what it can, keeps the new thing behind one border and says so
 * in decisoes; between the pieces of one it goes on and says so. It stops only against an accepted decision, or money.
 */
function desenhoDaTarefa(project, taskId) {
  const n = ler(project);
  const sub = n.subs.find((s) => s.id === n.etiquetas[taskId]);
  const fase = comercial.faseDaTarefa(project, lista(project.workItems).find((t) => t.id === taskId));
  const regrasPrimeiro = regrasParaIA(project, n, taskId, sub?.id || '');
  // The house rules, the phase and the principles go with every task, drawn or not. The business rules come first.
  // What was decided with the client and no other place says: numbers, what only holds in this version, what is not done.
  const caderno = n.cadernos[n.etiquetas[taskId] || ''] || n.cadernos[''];
  const decidido = caderno ? Caderno.paraTarefa(caderno) : {};
  // The sequence it was asked from, as it is drawn now: words to follow, and the same in Mermaid.
  const seq = n.sequencias.find((s) => s.tarefas.includes(taskId));
  const antes = { ...(regrasPrimeiro || {}), ...(fase ? { fase } : {}), ...(Object.keys(decidido).length ? { decidido: { ...decidido, manda: 'Foi decidido no caderno, com o cliente. Os números que podem mudar não ficam escritos no meio do código: ficam num sítio só. O que não se faz, não se faz.' } } : {}), ...(n.estados.length ? { estados: n.estados.slice(0, 8).map((e) => ({ nome: e.nome, mermaid: Estados.mermaid(e.passos) })) } : {}), ...(seq ? { sequencia: { titulo: seq.titulo, comeca: seq.comeca, porOrdem: SQ.palavras(seq.desenho), mermaid: SQ.mermaid(seq.desenho), ficheiro: seq.ficheiro || undefined, manda: 'Siga esta ordem, e trate cada moldura (repete, se, se correr mal). Se o código pedir outra ordem, não a troque em silêncio: diga-o em decisoes.' } } : {}), ...(casa.regras ? { regrasDaCasa: casa.regras } : {}) };
  const primeiro = { ...antes, principios: Principios.paraCodigo() };
  if (!n.blocos.length) return primeiro;
  const bloco = sub && n.blocos.find((b) => b.sub === sub.id);
  const dentro = bloco && n.blocos.some((b) => b.pai === bloco.id);
  return {
    ...primeiro,
    aplicacoes: nivelEmTexto(n, ''),
    ...(sub ? { subprojecto: { nome: sub.nome, faz: sub.frase, pasta: sub.pasta } } : {}),
    ...(dentro ? { pecas: nivelEmTexto(n, bloco.id) } : {}),
    regra: 'Este desenho é do engenheiro. Se a tarefa exigir uma ligação nova entre aplicações, uma aplicação nova ou um serviço externo que não está aqui, não pare: faça primeiro o que não depende disso; para o resto use a forma mais simples, atrás de uma fronteira que se troque num só sítio, e diga-o em decisoes (tipo estrutura ou dependencias) para uma pessoa aceitar ou rejeitar na revisão. Só use perguntar_pessoa se contrariar uma decisão aceite ou custar dinheiro. Uma regra do negócio nunca precisa de uma ferramenta: quem fala com a ferramenta é um tradutor. Se só mudar as peças dentro de uma aplicação, siga, e diga-o em decisoes para a pessoa ver na revisão.',
  };
}

/** The house: the rules every project starts from, and the canvas questions as this studio asks them. */
const casa = { regras: '', perguntas: {}, ordem: {}, livro: {} };
function definirCasa(raw = {}) {
  casa.regras = texto(raw.regras, 6000);
  casa.perguntas = {};
  casa.livro = Object.fromEntries(Ideias.IDEIAS.map((i) => [i.id, raw.livro?.[i.id]]).filter(([, v]) => v && (texto(v.pergunta) || texto(v.porque) || v.desligada === true)).map(([k, v]) => [k, { pergunta: texto(v.pergunta, 200), porque: texto(v.porque, 600), desligada: v.desligada === true }]));
  casa.ordem = Object.fromEntries(Object.keys(CANVAS).map((k) => [k, lista(raw.ordem?.[k]).map((id) => texto(id, 60)).filter((id) => CANVAS[k].some((q) => q.id === id))]));
  for (const grupo of Object.values(CANVAS)) {
    for (const q of grupo) {
      const p = raw.perguntas?.[q.id];
      if (p && (texto(p.pergunta) || texto(p.exemplo))) casa.perguntas[q.id] = { pergunta: texto(p.pergunta, 200) || q.pergunta, exemplo: texto(p.exemplo, 400) || q.exemplo };
    }
  }
  return verCasa();
}
const naOrdem = (l) => { const o = Object.entries(CANVAS).find(([, g]) => g === l); const ids = casa.ordem[o?.[0]] || []; return ids.length ? [...l].sort((a, b) => (ids.indexOf(a.id) + 1 || 99) - (ids.indexOf(b.id) + 1 || 99)) : l; };
const comCasa = (l) => naOrdem(l).map((q) => ({ ...q, ...(casa.perguntas[q.id] || {}) }));
const verCasa = () => ({ regras: casa.regras, ordem: casa.ordem, livro: casa.livro, perguntas: Object.fromEntries(Object.entries(CANVAS).map(([k, l]) => [k, comCasa(l).map((q) => ({ id: q.id, nome: q.nome, pergunta: q.pergunta, exemplo: q.exemplo, mudada: Boolean(casa.perguntas[q.id]) }))])) });

/** A subproject leaves: its canvas, drawing, requirements and tasks go to a project of their own. */
function separar(origem, destino, subId, { nome = '', agora = new Date().toISOString() } = {}) {
  const de = ler(origem);
  const para = ler(destino);
  const s = achar(de.subs, subId, 'Subprojecto');
  if (para.blocos.length || para.subs.length) erro('O projecto novo já tem trabalho. Escolha um vazio.');
  const raiz = de.blocos.find((b) => b.sub === s.id);
  const dentro = new Set(raiz ? [raiz.id] : []);
  for (let mudou = true; mudou;) { mudou = false; for (const b of de.blocos) if (b.pai && dentro.has(b.pai) && !dentro.has(b.id)) { dentro.add(b.id); mudou = true; } }
  para.blocos = de.blocos.filter((b) => dentro.has(b.id) && b !== raiz).map((b) => ({ ...b, pai: b.pai === raiz?.id ? '' : b.pai, tipo: b.pai === raiz?.id ? 'aplicacao' : b.tipo }));
  const ids = new Set(para.blocos.map((b) => b.id));
  para.ligacoes = de.ligacoes.filter((l) => ids.has(l.de) && ids.has(l.para));
  const dele = (x) => de.etiquetas[x.id] === s.id;
  for (const campo of ['requirements', 'documents', 'meetingMinutes', 'clarificationQuestions']) {
    destino[campo] = [...lista(destino[campo]), ...lista(origem[campo]).filter((x) => x && dele(x) && x.source !== 'openspec')];
    origem[campo] = lista(origem[campo]).filter((x) => !(x && dele(x) && x.source !== 'openspec'));
  }
  const tarefas = workItems.getWorkItems(origem);
  const vao = tarefas.filter((t) => dele(t) && !t.forClaude && t.change?.status !== 'open');
  workItems.setWorkItems(destino, [...workItems.getWorkItems(destino), ...vao]);
  workItems.setWorkItems(origem, tarefas.filter((t) => !vao.includes(t)));
  // The rules hold in both; what was said of a requirement goes with it.
  para.regras = de.regras.filter((r) => !r.sub || r.sub === s.id).map((r) => ({ ...r, sub: '' }));
  for (const r of lista(destino.requirements)) if (de.rotulos[r.id]) para.rotulos[r.id] = de.rotulos[r.id];
  for (const t of vao) if (de.servem[t.id]) para.servem[t.id] = de.servem[t.id];
  const semSub = (l) => l.filter((x) => x.sub === s.id).map((x) => ({ ...x, sub: '' }));
  for (const k of ['jornadas', 'sequencias', 'estados', 'entidades', 'problemas', 'adiadas', 'abertas']) { para[k] = semSub(de[k]); de[k] = de[k].filter((x) => x.sub !== s.id); }
  if (de.cadernos[s.id]) { para.cadernos[''] = de.cadernos[s.id]; delete de.cadernos[s.id]; }
  if (de.codigos[s.id]) { para.codigos[''] = de.codigos[s.id]; delete de.codigos[s.id]; }
  // What it still uses from where it came: said in the new project, so nobody forgets it.
  const usa = raiz ? de.ligacoes.filter((l) => l.de === raiz.id).map((l) => de.blocos.find((b) => b.id === l.para)?.nome).filter(Boolean) : [];
  usa.forEach((u, i) => para.blocos.push({ id: novoId('blc'), nome: u, frase: `Vem de ${origem.name}`, tipo: 'externo', pai: '', sub: '', ficheiros: [], x: 8 + i * 160, y: 8 }));
  const velho = de.canvas[s.id]?.emUso || de.canvas[s.id]?.rascunho;
  if (velho) porRever(para, [['Canvas', 'As respostas do subprojecto servem para o projecto novo?']], Object.values(velho.respostas).map((r) => r.texto).filter(Boolean).join(' ').slice(0, 300), agora);
  s.arquivado = true;
  de.rev += 1;
  para.rev += 1;
  origem.nova = normalizar(de);
  destino.nova = normalizar(para);
  return { aviso: `${s.nome} é agora um projecto. ${vao.length} tarefas foram com ele.${usa.length ? ` Ainda usa ${usa.join(', ')} de ${origem.name}.` : ''}` };
}

const CONFIRMACOES = ['A cópia de segurança foi reposta, não só feita', 'A versão anterior volta com um comando', 'Nenhuma chave está no código', 'Cada pessoa vê só o que é seu', 'Experimentei no telemóvel, em teste'];

/** The next free place on the board, in rows of five. */
// Quem está à volta e o que está dentro desenham-se em mesas diferentes: não disputam lugar.
function lugar(n, pai, tipo = '') {
  const fora = (t) => ['pessoa', 'externo'].includes(t);
  const usados = n.blocos.filter((b) => b.pai === pai && (!tipo || fora(b.tipo) === fora(tipo)));
  for (let y = 10; y < 2000; y += 110) for (let x = 10; x <= 650; x += 160) if (!usados.some((b) => Math.abs(b.x - x) < 145 && Math.abs(b.y - y) < 72)) return { x, y };
  return { x: 10, y: 10 };
}

/**
 * Apply one change. `rev` is what the person was looking at: when somebody else wrote in
 * between, this refuses instead of writing over them.
 */
function aplicar(project, { op, args = {}, rev }, { nome = '', quemId = '', agora = new Date().toISOString(), doServidor = false } = {}) {
  const n = ler(project);
  const ops = doServidor ? { ...OPS, ...registos.DO_SERVIDOR, ...ordens.DO_SERVIDOR } : OPS;
  if (!Object.prototype.hasOwnProperty.call(ops, op) || (op === 'criticas_guardar' && !doServidor)) erro('Acção desconhecida.');
  if (rev !== undefined && rev !== null && numero(rev, -1) !== n.rev) {
    const e = new Error('Alguém mudou isto entretanto. A página foi actualizada: veja e repita.');
    e.status = 409;
    throw e;
  }
  const r = ops[op](n, args && typeof args === 'object' ? args : {}, { project, nome, quemId, agora }) || {};
  const limite = new Date(Date.parse(agora) - LIXO_DIAS * 86400000).toISOString();
  n.lixo = n.lixo.filter((l) => !l.em || l.em >= limite);
  if (!SEM_REV.has(op)) n.rev += 1;
  project.nova = normalizar(n);
  return r;
}

// ---- o desenho ao lado do código ------------------------------------------------------

/** Which block a file belongs to: the longest path that holds it. */
function blocoDe(blocos, ficheiro) {
  let melhor = null;
  let tamanho = -1;
  for (const b of blocos) {
    for (const p of b.ficheiros) {
      if ((ficheiro === p || ficheiro.startsWith(`${p}/`)) && p.length > tamanho) { melhor = b; tamanho = p.length; }
    }
  }
  return melhor;
}

/**
 * What the code does that the drawing does not say, and the other way round. `files` is
 * [{ path, content }]; imports come from code-map. Says what it could not see: a block
 * with no files, and services that arrive through a shared object, never show here.
 */
/** One block's folder holds the other's: a whole and its part. That is not one needing the other. */
const inclui = (todo, parte) => todo.ficheiros.some((t) => parte.ficheiros.some((p) => p.startsWith(`${t.replace(/\/$/, '')}/`)));
/** An arrow that crosses a network: one file never imports the other, so the files cannot say whether it is there. */
const PELA_REDE = /https?|\bjson\b|\bsql\b|webhook|websocket|\brest\b|\bmcp\b|\bsmtp\b|\/api\b|\bbrowser\b|cloudflare/i;

/**
 * Where the code of each part probably is, for a level where nobody said it yet. First what a diagram of the
 * repository says of a part with the same name; then the folders and files whose name is the part's. Only a
 * suggestion: a person confirms it. `dentro`: the folders of the block above, when it has them.
 */
const raizes = (v) => String(v || '').replace(/([a-z])([A-Z])/g, '$1 $2').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((p) => p.length > 3).map((p) => p.slice(0, 5));
function ondeEsta(blocos, { dentro = [], caminhos = [], diagramas = [] } = {}) {
  const por = (p, x) => p === x || p.startsWith(`${x}/`);
  const meus = dentro.length ? caminhos.filter((p) => dentro.some((x) => por(p, x))) : caminhos;
  // Every folder and file, with the words of its own name. The folders of the block above say nothing about its parts.
  const sitios = new Map();
  for (const p of meus) {
    const partes = p.split('/');
    for (let i = 1; i <= partes.length; i += 1) { const s = partes.slice(0, i).join('/'); if (!dentro.some((x) => por(x, s)) && !sitios.has(s)) sitios.set(s, new Set(raizes(partes[i - 1].replace(/\.\w+$/, '')))); }
  }
  const comuns = new Set([...new Set([...sitios.values()].flatMap((s) => [...s]))].filter((r) => [...sitios.values()].filter((s) => s.has(r)).length > Math.max(12, sitios.size * 0.3)));
  const pecas = blocos.filter((b) => !['pessoa', 'externo', 'sistema'].includes(b.tipo)).map((b) => {
    const nome = b.nome.toLowerCase();
    const dito = diagramas.flatMap((d) => d.blocos.filter((x) => x.nome.toLowerCase() === nome).flatMap((x) => x.ficheiros.map((p) => ({ p, de: d.titulo })))).filter(({ p }) => meus.some((c) => por(c, p)));
    if (dito.length) return { id: b.id, nome: b.nome, ficheiros: [...new Set(dito.map((x) => x.p))].slice(0, 6), de: `o diagrama «${dito[0].de}»` };
    const minhas = raizes(b.nome).filter((r) => !comuns.has(r));
    const achados = [...sitios].filter(([, s]) => minhas.some((r) => s.has(r))).map(([p]) => p).sort((a, z) => a.length - z.length);
    const ficam = achados.filter((p, i) => !achados.slice(0, i).some((x) => por(p, x))).slice(0, 4);
    return { id: b.id, nome: b.nome, ficheiros: ficam, de: ficam.length ? 'o nome' : '' };
  });
  // The same place cannot be two parts: the first that asked for it by name keeps it.
  const tomados = new Set();
  for (const p of pecas) { p.ficheiros = p.ficheiros.filter((x) => !tomados.has(x) && tomados.add(x)); if (!p.ficheiros.length) p.de = ''; }
  return pecas;
}

function comparar(blocos, ligacoes, files, { importsOf, resolveImport }, { porLer = [] } = {}) {
  const existe = new Set(files.map((f) => f.path));
  const ids = new Set(blocos.map((b) => b.id));
  const provas = new Map();
  let ficheirosLidos = 0;
  for (const f of files) {
    const de = blocoDe(blocos, f.path);
    if (!de) continue;
    ficheirosLidos += 1;
    for (const spec of new Set(importsOf(f.path, f.content))) {
      const alvo = resolveImport(f.path, spec);
      if (!alvo) continue;
      const real = [alvo, `${alvo}.js`, `${alvo}.ts`, `${alvo}.tsx`, `${alvo}.mjs`, `${alvo}.py`, `${alvo}/index.js`, `${alvo}/index.ts`].find((p) => existe.has(p)) || alvo;
      const para = blocoDe(blocos, real);
      if (!para || para === de || inclui(de, para) || inclui(para, de)) continue;
      const k = `${de.id}>${para.id}`;
      if (!provas.has(k)) provas.set(k, { de: de.id, para: para.id, vezes: 0, onde: [] });
      const p = provas.get(k);
      p.vezes += 1;
      if (p.onde.length < 5) {
        const linha = f.content.split('\n').findIndex((l) => l.includes(`'${spec}'`) || l.includes(`"${spec}"`)) + 1;
        p.onde.push({ ficheiro: f.path, linha });
      }
    }
  }
  const desenhadas = ligacoes.filter((l) => ids.has(l.de) && ids.has(l.para));
  const temLigacao = (l) => desenhadas.some((d) => d.de === l.de && d.para === l.para);
  const doCodigo = [...provas.values()].sort((a, b) => b.vezes - a.vezes);
  const comFicheiros = new Set(blocos.filter((b) => b.ficheiros.length).map((b) => b.id));
  // What was not seen is only missing when it could have been seen: every file of the block read, and an arrow that a file can show.
  const aMeio = new Set(porLer.map((p) => blocoDe(blocos, p)?.id).filter(Boolean));
  const naoVistas = desenhadas.filter((l) => comFicheiros.has(l.de) && comFicheiros.has(l.para) && !provas.has(`${l.de}>${l.para}`));
  const rede = (l) => PELA_REDE.test(`${l.frase || ''} ${l.como || ''}`);
  return {
    faltam: doCodigo.filter((l) => !temLigacao(l)).map((l) => ({ ...l, circulo: chega([...desenhadas, ...doCodigo], l.para, l.de) })),
    sobram: naoVistas.filter((l) => !rede(l) && !aMeio.has(l.de)).map((l) => ({ de: l.de, para: l.para })),
    pelaRede: naoVistas.filter(rede).map((l) => ({ de: l.de, para: l.para })),
    porConfirmar: naoVistas.filter((l) => !rede(l) && aMeio.has(l.de)).map((l) => ({ de: l.de, para: l.para })),
    certas: desenhadas.filter((l) => provas.has(`${l.de}>${l.para}`)).length,
    circulos: circulos(doCodigo),
    semFicheiros: blocos.filter((b) => !b.ficheiros.length && !['pessoa', 'externo', 'sistema'].includes(b.tipo)).map((b) => b.id),
    ficheirosLidos,
  };
}

/** An Archify architecture diagram, as blocks and arrows to bring in. */
function deArchify(diagrama, pai = '') {
  const tipo = (t) => ({ external: 'externo', person: 'pessoa', system: 'sistema', security: 'base', messagebus: 'base', cloud: 'base', database: 'base' }[t] || (pai ? 'peca' : 'aplicacao'));
  const blocos = lista(diagrama?.components).filter((c) => c?.id && c?.label).map((c) => ({
    id: texto(c.id, 60), nome: c.label, frase: c.sublabel || '', tipo: tipo(c.type), forma: c.type, pai, ficheiros: lista(c.sources).map((s) => s?.path).filter(Boolean),
  }));
  return { blocos, ligacoes: lista(diagrama?.connections).map((c) => { const r = Archify.readRelation(c.label); return { de: c.from, para: c.to, frase: r.text, tipo: r.kind, como: r.how, linha: c.variant || '' }; }) };
}

/** What the pages read. A client never sees the drawing, the costs of it or the trash. */
function paraQuemVe(project, user) {
  const n = ler(project);
  const cliente = isClientViewer(user, project);
  const base = { rev: n.rev, subs: n.subs, cliente };
  if (cliente) {
    // Names only: the folder and the wording are the team's.
    base.subs = n.subs.filter((x) => !x.arquivado).map(({ id, nome }) => ({ id, nome }));
    const c = n.ciclos.find((x) => x.estado === 'em_curso');
    const cadernos = Object.fromEntries(Object.entries(n.cadernos).filter(([, x]) => x.partilhado).map(([k, x]) => [k, Caderno.paraCliente(x)]));
    return { ...base, cadernos, ciclo: c ? { numero: c.numero, meta: c.meta, ate: c.ate } : null, publicacoes: n.publicacoes.filter((p) => p.ambiente === 'producao').map(({ versao, notas, em }) => ({ versao, notas, em })),
      aprovacoes: n.aprovacoes.map(({ id, titulo, texto: t, estado, resposta }) => ({ id, titulo, texto: t, estado, resposta })),
      perguntasCliente: lista(project.clarificationQuestions).filter((q) => n.mostrar.includes(q.id)).map((q) => ({ id: q.id, pergunta: q.question, resposta: q.answer || '' })) };
  }
  // The plan's text is long, and only the AI reads it.
  const cadernos = Object.fromEntries(Object.entries(n.cadernos).map(([k, x]) => [k, { ...x, plano: { nome: x.plano.nome, letras: x.plano.texto.length }, contas: PlanoCaixas.conferir(x) }]));
  // A reading made from words that changed since says so: it is read again, never trusted.
  const leituras = Object.fromEntries(Object.entries(n.leituras).map(([k, l]) => [k, { ...l, velha: leitura.marcaDe(leitura.fontesDe(project, n, k, perguntasDoCanvas(project))) !== l.marca }]));
  return { ...base, ...n, leituras, cadernos, avisos: n.avisos[user?.id] || [], vistos: n.vistos[user?.id] || '', tiposAviso: registos.TIPOS_AVISO, casa: { regras: casa.regras, livro: casa.livro }, fasesDeModelo: comercial.deModelo(comercial.fasesDe({ phases: project?.phases })), pronto: PRONTO.pronto(project, n), regrasTodas: PRONTO.regrasDe(project, n), fases: comercial.fasesDe(project), pagamentos: comercial.pagamentos(n.comercial, comercial.fasesDe(project)), diferencas: comercial.diferencas(n.comercial, comercial.fasesDe(project)), documentos: require('./nova-documentos').documentos(project, n), partes: require('./nova-pecas').partes(project), porTrocar: require('./nova-pecas').porTrocar(project).map((t) => ({ id: t.id, titulo: t.title, modelo: eDeModelo(t) })), alertas: C4.alertas(n), lixo: n.lixo.map(({ item, extra, ...l }) => l), perguntas: { projecto: perguntasDe(project, ''), sub: comCasa(CANVAS.sub), modelo: perguntasDoModelo() }, circulos: circulos(n.ligacoes), confirmacoes: CONFIRMACOES, lixoDias: LIXO_DIAS, impressoes: Object.fromEntries(Object.keys(n.pareceres).map((k) => [k, impressao(n, k === 'topo' ? '' : k)])) };
}

/** Renumbering requirements gives them other ids: what points at them here follows. */
function trocarIds(project, idMap) {
  if (!project?.nova || !idMap?.size) return;
  const n = project.nova;
  const novo = (id) => idMap.get(id) || id;
  n.etiquetas = Object.fromEntries(Object.entries(n.etiquetas || {}).map(([id, sub]) => [novo(id), sub]));
  n.rotulos = Object.fromEntries(Object.entries(n.rotulos || {}).map(([id, v]) => [novo(id), { ...v, serve: novo(v.serve) }]));
  const noFio = (x) => (String(x).startsWith('requisito:') ? `requisito:${novo(x.slice(10))}` : x);
  for (const f of lista(n.fios)) { f.a = noFio(f.a); f.b = noFio(f.b); }
  for (const c of lista(n.conjuntos)) for (const r of lista(c.requisitos)) r.id = novo(r.id);
  for (const j of [...lista(n.jornadas), ...lista(n.conjuntos).flatMap((c) => lista(c.jornadas))]) for (const p of lista(j.desenho?.passos)) p.requisitos = lista(p.requisitos).map(novo);
}

/** The one list before code, for the pages and for the gate Claude meets. */
const pronto = (project) => PRONTO.pronto(project, ler(project));

const regrasDe = (project) => PRONTO.regrasDe(project, ler(project));

/** A proposal was written: keep what it promised, with the state it starts in. */
function registarProposta(project, id, config, agora = new Date().toISOString()) {
  const n = ler(project);
  n.comercial.propostas[id] = comercial.normalizar({ propostas: { [id]: comercial.daConfig(config, agora) } }).propostas[id];
  n.rev += 1;
  project.nova = n;
}

module.exports = { mercado, perguntasDoCanvas, registarProposta, pronto, regrasDe, perguntasDoModelo, PONTOS, trocarIds, OPS, CANVAS, CONFIRMACOES, LIXO_DIAS, normalizar, ler, perguntasDe, chega, circulos, aplicar, blocoDe, comparar, ondeEsta, deArchify, paraQuemVe, faltaParaCriticar, paraCriticar, desenhoDaTarefa, definirCasa, verCasa, separar, TIPOS_CRITICA };
