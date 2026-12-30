/**
 * Nova plataforma: um projecto que já tem a pasta yourlab/ escrita não começa do zero. Isto lê a
 * última leitura do repositório (project.workspace.snapshot) e enche as páginas com o que lá está:
 * o desenho, as pessoas, as jornadas, as perguntas e a proposta de valor. Sem IA e sem escrever no
 * repositório. Correr outra vez só junta o que falta: nada do que já está nas páginas muda.
 */
const crypto = require('crypto');
const nova = require('./nova');
const JQ = require('../public/nova/jornada-quadro');
const Archify = require('../public/archify-diagram');

const lista = (v) => (Array.isArray(v) ? v : []);
const texto = (v, max = 4000) => String(v === null || v === undefined ? '' : v).trim().slice(0, max);
const chave = (v) => texto(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const base = (f) => String(f).split('/').pop().replace(/\.(json|html)$/, '');
/** Os que, num diagrama, não são do próprio sistema. */
const DE_FORA = new Set(['external', 'person', 'cloud']);
/** Um bloco que no contexto é o próprio sistema: C4 desenha-o no meio, e abre-se no nível seguinte. */
const sistema = (b) => ({ ...b, tipo: 'sistema', forma: '', ficheiros: [] });

/** Os diagramas de arquitectura, com a camada de cada um: 1 à volta, 2 aplicações, 3 peças. */
function arquitecturas(snapshot) {
  return lista(snapshot?.diagrams).filter((d) => d.kind === 'architecture' && /\.json$/.test(d.file)).map((d) => {
    const { diagram } = Archify.parse(d.source);
    return diagram && { file: d.file, titulo: d.title || '', diagrama: diagram, camada: Archify.layerOf(d.file, d.title, 'architecture'), cima: base(diagram.meta?.parentHref || ''), parte: diagram.meta?.canvas?.part || '' };
  }).filter(Boolean).sort((a, b) => a.camada - b.camada);
}

/** Uma pessoa procura o sistema; um serviço é procurado por ele. */
function comPessoas(vindo, diagrama) {
  const fora = new Set(lista(diagrama.components).filter((c) => ['external', 'person'].includes(c.type)).map((c) => c.id));
  for (const b of vindo.blocos) {
    if (!fora.has(b.id)) continue;
    const procura = vindo.ligacoes.some((l) => l.de === b.id);
    const procurado = vindo.ligacoes.some((l) => l.para === b.id);
    b.tipo = procura && !procurado ? 'pessoa' : 'externo';
  }
  return vindo;
}

/** A que bloco pertencem as peças de um diagrama: o que ele diz, o nome no título, ou o mesmo código. */
function donoDe(d, daCamadaDeCima, blocos) {
  const porNome = (nome) => blocos.find((b) => !b.pai && chave(b.nome) === chave(nome));
  const dito = lista(daCamadaDeCima?.diagrama.components).find((c) => c.id === d.parte);
  if (dito) return porNome(dito.label);
  const internos = blocos.filter((b) => !b.pai && !['pessoa', 'externo'].includes(b.tipo));
  const noTitulo = internos.filter((b) => chave(d.titulo).split(/[^a-z0-9]+/).includes(chave(b.nome)));
  if (noTitulo.length === 1) return noTitulo[0];
  const pecas = nova.deArchify(d.diagrama, 'x').blocos.flatMap((b) => b.ficheiros);
  const comum = (b) => pecas.filter((p) => b.ficheiros.some((f) => p === f || p.startsWith(`${f}/`))).length;
  return internos.filter((b) => comum(b)).sort((a, b) => comum(b) - comum(a))[0];
}

/** Um nível é um desenho só. De dois que caem no mesmo bloco fica o que diz que é dele, e depois o que se chama componentes. */
const melhorNivel = (a, b) => Number(Boolean(b.d.parte)) - Number(Boolean(a.d.parte)) || Number(/component|peca/i.test(b.d.file)) - Number(/component|peca/i.test(a.d.file)) || lista(b.d.diagrama.components).filter((c) => lista(c.sources).length).length - lista(a.d.diagrama.components).filter((c) => lista(c.sources).length).length;

/**
 * O desenho inteiro que está escrito no repositório: os blocos, com o de cima, as ligações, onde cada um
 * está, e os níveis que ele cobre. `deixados`: diagramas que não são um nível (camadas, estados, instalação).
 */
function desenhoDoRepo(snapshot) {
  const todas = arquitecturas(snapshot);
  const p = { id: 'repo', name: '' };
  const fazer = (args) => nova.aplicar(p, { op: 'blocos_importar', args }, {});
  const lugares = {}; const niveis = []; const deixados = [];
  const guardarLugares = (d, chaveNivel, pai) => {
    const pos = d.diagrama.meta?.canvas?.positions || {};
    const l = lista(d.diagrama.components).map((c) => [p.nova.blocos.find((b) => b.pai === pai && chave(b.nome) === chave(c.label))?.id, pos[c.id]]).filter(([id, x]) => id && Array.isArray(x));
    if (l.length) lugares[chaveNivel] = { ...lugares[chaveNivel], ...Object.fromEntries(l) };
  };
  const contexto = todas.find((d) => d.camada === 1);
  // O nível das aplicações é um: o que desce do contexto. Onde corre, ou as pastas, são outros desenhos.
  const doMeio = todas.filter((d) => d.camada === 2);
  const aplicacoes = doMeio.find((d) => /contentor|container/i.test(d.file)) || doMeio.find((d) => contexto && d.cima === base(contexto.file)) || doMeio[0];
  if (contexto) {
    const v = comPessoas(nova.deArchify(contexto.diagrama), contexto.diagrama);
    const fora = new Set(lista(contexto.diagrama.components).filter((c) => DE_FORA.has(c.type)).map((c) => c.id));
    fazer({ blocos: v.blocos.map((b) => (fora.has(b.id) ? (b.tipo === 'pessoa' ? b : { ...b, tipo: 'externo' }) : aplicacoes ? sistema(b) : b)), ligacoes: v.ligacoes });
    guardarLugares(contexto, 'volta', '');
    niveis.push({ pai: '', ficheiro: contexto.file, qual: 'contexto', diagrama: contexto.diagrama });
  }
  if (aplicacoes) {
    fazer(comPessoas(nova.deArchify(aplicacoes.diagrama), aplicacoes.diagrama));
    guardarLugares(aplicacoes, 'apps', '');
    niveis.push({ pai: '', ficheiro: aplicacoes.file, qual: 'aplicacoes', diagrama: aplicacoes.diagrama });
  }
  const donos = new Map();
  for (const d of todas.filter((x) => x.camada > 1 && x !== aplicacoes && x !== contexto)) {
    const cima = todas.find((x) => base(x.file) === d.cima);
    const dono = p.nova && cima && (d.camada > 2 || d.parte) && donoDe(d, cima, p.nova.blocos);
    if (dono) donos.set(dono.id, [...(donos.get(dono.id) || []), { d, dono }]); else deixados.push(d.file);
  }
  for (const l of donos.values()) {
    const [{ d, dono }, ...outros] = l.sort(melhorNivel);
    deixados.push(...outros.map((x) => x.d.file));
    const v = nova.deArchify(d.diagrama, dono.id);
    // Quem está à volta, desenhado outra vez dentro de uma parte, é o mesmo bloco que já lá está.
    const topo = new Map(v.blocos.map((b) => [b.id, p.nova.blocos.find((x) => !x.pai && chave(x.nome) === chave(b.nome))?.id]).filter(([, id]) => id));
    const de = (id) => topo.get(id) || id;
    fazer({ blocos: v.blocos.filter((b) => !topo.has(b.id)), ligacoes: v.ligacoes.map((x) => ({ ...x, de: de(x.de), para: de(x.para) })) });
    guardarLugares(d, dono.id, dono.id);
    niveis.push({ pai: dono.id, ficheiro: d.file, qual: 'partes', dono: dono.nome, diagrama: d.diagrama });
  }
  return { blocos: p.nova?.blocos || [], ligacoes: p.nova?.ligacoes || [], lugares, niveis, deixados };
}

/**
 * O que muda para o desenho das páginas passar a ser o do repositório, sem mudar nada. Só nos níveis que o
 * repositório desenha: o que se desenhou à mão noutro nível não entra na conta.
 *   entram  estão no repositório e não aqui · mudam  o mesmo bloco, com outro código ou outra frase
 *   saem    estão aqui e o repositório não os tem · ficam  iguais, ou subprojectos (esses nunca saem)
 */
function verAcerto(project, snapshot) {
  if (!lista(snapshot?.diagrams).length) throw new Error('O repositório ainda não foi lido, ou não tem diagramas.');
  const alvo = desenhoDoRepo(snapshot);
  if (!alvo.blocos.length) throw new Error('O repositório não tem nenhum diagrama de níveis (contexto, contentores ou componentes).');
  const n = nova.ler(project);
  const e = new Map(); // bloco do repositório → o bloco daqui que é o mesmo
  const usados = new Set();
  const deCima = new Map([['', '']]);
  const iguais = (a, b) => a.length > 0 && a.length === b.length && a.every((x) => b.includes(x));
  const mesmo = (a, b) => a === b || (!['pessoa', 'externo', 'sistema'].includes(a) && !['pessoa', 'externo', 'sistema'].includes(b));
  for (const nivel of [...new Set(alvo.blocos.map((b) => b.pai))].sort((a, b) => Number(Boolean(a)) - Number(Boolean(b)))) {
    const aqui = n.blocos.filter((b) => deCima.has(nivel) && b.pai === deCima.get(nivel));
    const vindos = alvo.blocos.filter((b) => b.pai === nivel);
    const casar = (b, x) => { e.set(b.id, x); usados.add(x.id); deCima.set(b.id, x.id); };
    for (const b of vindos) { const x = aqui.find((y) => !usados.has(y.id) && chave(y.nome) === chave(b.nome) && mesmo(y.tipo, b.tipo)); if (x) casar(b, x); }
    // Mudou de nome, e é o mesmo: aponta exactamente para o mesmo código.
    for (const b of vindos) if (!e.has(b.id)) { const x = aqui.filter((y) => !usados.has(y.id) && iguais(y.ficheiros, b.ficheiros)); if (x.length === 1) casar(b, x[0]); }
  }
  const cobertos = new Set(alvo.niveis.map((x) => x.pai).filter((id) => deCima.has(id)).map((id) => deCima.get(id)));
  // Sem desenho das aplicações, o nível de cima só diz quem está à volta.
  const soVolta = !alvo.blocos.some((b) => !b.pai && !['pessoa', 'externo', 'sistema'].includes(b.tipo));
  const nomeDe = (id) => n.blocos.find((b) => b.id === id)?.nome || alvo.blocos.find((b) => b.id === id)?.nome || '';
  const muda = (b, x) => ['nome', 'frase', 'tipo'].some((k) => b[k] !== x[k]) || b.ficheiros.length !== x.ficheiros.length || b.ficheiros.some((f) => !x.ficheiros.includes(f));
  const item = (b) => ({ id: b.id, nome: b.nome, onde: b.pai ? nomeDe(b.pai) : '', semCodigo: !b.ficheiros.length });
  const saem = n.blocos.filter((b) => !usados.has(b.id) && cobertos.has(b.pai) && !b.sub && !(soVolta && !b.pai && !['pessoa', 'externo', 'sistema'].includes(b.tipo)));
  const par = (l, de = (x) => x) => `${de(l.de)}>${de(l.para)}`;
  const daqui = (id) => e.get(id)?.id || id;
  const novas = new Set(alvo.ligacoes.map((l) => par(l, daqui)));
  const noNivel = (id) => usados.has(id);
  return {
    alvo, casados: Object.fromEntries([...e].map(([k, x]) => [k, x.id])), cobertos: [...cobertos],
    entram: alvo.blocos.filter((b) => !e.has(b.id)).map(item),
    mudam: [...e].filter(([k, x]) => muda(alvo.blocos.find((b) => b.id === k), x)).map(([k, x]) => ({ ...item(x), novo: alvo.blocos.find((b) => b.id === k).nome })),
    saem: saem.map((b) => ({ ...item(b), ...(lista(n.soDaqui).includes(b.id) ? { guardado: true } : {}) })),
    iguais: [...e].filter(([k, x]) => !muda(alvo.blocos.find((b) => b.id === k), x)).length,
    setas: { entram: [...novas].filter((k) => !n.ligacoes.some((l) => par(l) === k)).length, saem: n.ligacoes.filter((l) => noNivel(l.de) && noNivel(l.para) && !novas.has(par(l))).length },
    ficheiros: alvo.niveis.map((x) => x.ficheiro), deixados: alvo.deixados,
  };
}

/** Faz o que `verAcerto` mostrou. `ficam`: blocos daqui que a pessoa quis guardar. Cada nível guarda-se antes como versão. */
function acertar(project, snapshot, ctx = {}, { ficam = [] } = {}) {
  const v = verAcerto(project, snapshot);
  const r = nova.aplicar(project, { op: 'desenho_acertar', args: { ...v.alvo, casados: v.casados, cobertos: v.cobertos, ficam: v.saem.map((b) => b.id).filter((id) => ficam.includes(id)), saem: v.saem.map((b) => b.id).filter((id) => !ficam.includes(id)) } }, ctx);
  return { ...r, entraram: v.entram.length, sairam: v.saem.filter((b) => !ficam.includes(b.id)).length };
}

/** Um passo cortado é o princípio de um do repositório, sem o código nem os parênteses. */
const comecaPor = (inteiro, p) => texto(inteiro).replace(/\s*\([^()]*\)/g, '').replace(/`/g, '').replace(/\s+/g, ' ').startsWith(p.replace(/…$/, ''));
/** «O cliente abre a página»: quem começa é o cliente. */
const quemComeca = (passos) => { const m = texto(passos[0]).match(/^(?:O|A|Os|As|Um|Uma)\s+([a-zà-ú]+)/); return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : 'Quem usa'; };

/** Um fluxo do repositório, desenhado: passos curtos, com o texto inteiro de cada um. */
const desenharFluxo = (w, quem = quemComeca(lista(w.steps))) => JQ.deTexto({ quem, passos: lista(w.steps).map((s) => texto(s)).filter(Boolean).map((s) => `${quem.slice(0, 40)}: ${s}`) });

/**
 * As jornadas trazidas antes de 28-12-2026 perderam texto. O que falta está no fluxo de onde vieram:
 * uma em que ninguém mexeu volta a desenhar-se inteira; numa já desenhada, completa-se cada passo no seu sítio.
 * Muda `project.nova` e devolve quantas completou.
 */
function completarJornadas(project, snapshot) {
  const fluxos = lista(snapshot?.workflows);
  const candidatas = lista(project.nova?.jornadas).filter((j) => (j.desenho ? j.desenho.passos.some((p) => !p.texto && /…$/.test(p.nome)) : fluxos.some((w) => chave(w.title) === chave(j.titulo))) || lista(j.passos).some((p) => /…$/.test(p)));
  let feitas = 0;
  for (const j of candidatas) {
    const w = fluxos.find((x) => chave(x.title) === chave(j.titulo));
    if (!w) continue;
    const passos = lista(w.steps).filter((x) => texto(x));
    let d = j.desenho;
    if (!d && j.passos.length === Math.min(12, passos.length) && j.passos.every((p, i) => comecaPor(passos[i], p))) d = desenharFluxo(w, j.quem || undefined);
    else {
      d = JQ.desenhoDe(j);
      for (const p of d.passos.filter((x) => !x.texto && /…$/.test(x.nome))) {
        const inteiro = passos.find((s) => comecaPor(s, p.nome));
        if (inteiro) d = JQ.partirPasso({ ...d, passos: d.passos.map((x) => (x.id === p.id ? { ...x, texto: texto(inteiro) } : x)) }, p.id);
      }
    }
    if (!d || JSON.stringify(d) === JSON.stringify(JQ.desenhoDe(j))) continue;
    Object.assign(j, { desenho: d, passos: JQ.passosDe(d) });
    feitas += 1;
  }
  if (feitas) project.nova.rev = (Number(project.nova.rev) || 0) + 1;
  return feitas;
}

/** O que há para trazer, em números, e o que se faz com isso. Muda `project`; devolve o resumo. */
function trazer(project, snapshot, ctx = {}) {
  if (!lista(snapshot?.files).length) throw new Error('O repositório ainda não foi lido, ou não tem a pasta yourlab/.');
  const agora = ctx.agora || new Date().toISOString();
  const quem = { ...ctx, agora };
  const fazer = (op, args) => nova.aplicar(project, { op, args }, quem);
  const n = () => project.nova || nova.ler(project);
  const antes = nova.ler(project);
  const conta = { blocos: 0, pecas: 0, jornadas: 0, perguntas: 0, propostas: 0 };
  const deixados = [];

  const doRepo = desenhoDoRepo(snapshot);
  deixados.push(...doRepo.deixados);
  if (doRepo.blocos.length) fazer('blocos_importar', { blocos: doRepo.blocos.filter((b) => !b.pai), ligacoes: doRepo.ligacoes });
  for (const { pai } of doRepo.niveis.filter((x) => x.pai)) {
    const dono = doRepo.blocos.find((b) => b.id === pai);
    const aqui = n().blocos.find((b) => !b.pai && chave(b.nome) === chave(dono.nome));
    const [dentro, topo] = [doRepo.blocos.filter((b) => b.pai === pai), new Map(doRepo.blocos.filter((b) => !b.pai).map((b) => [b.id, n().blocos.find((x) => !x.pai && chave(x.nome) === chave(b.nome))?.id]))];
    const de = (id) => topo.get(id) || id;
    if (aqui) fazer('blocos_importar', { blocos: dentro.map((b) => ({ ...b, pai: aqui.id })), ligacoes: doRepo.ligacoes.map((l) => ({ ...l, de: de(l.de), para: de(l.para) })) });
  }
  const novos = n().blocos.filter((b) => !antes.blocos.some((x) => x.id === b.id));
  conta.blocos = novos.filter((b) => !b.pai).length;
  conta.pecas = novos.filter((b) => b.pai).length;

  for (const w of lista(snapshot.workflows)) {
    if (lista(w.steps).filter((x) => texto(x)).length < 2 || n().jornadas.some((j) => chave(j.titulo) === chave(w.title))) continue;
    fazer('jornada_guardar', { titulo: texto(w.title, 160), quem: quemComeca(w.steps), desenho: desenharFluxo(w) });
    conta.jornadas += 1;
  }

  project.clarificationQuestions = lista(project.clarificationQuestions);
  for (const q of lista(snapshot.questions)) {
    if (!texto(q.question) || project.clarificationQuestions.some((x) => chave(x.question) === chave(q.question))) continue;
    project.clarificationQuestions.push({ id: `qst_${crypto.randomUUID()}`, question: texto(q.question, 600), context: 'De yourlab/questions.md', targetRole: q.audience === 'client' ? 'client' : 'partner', status: q.answer ? 'answered' : 'open', answer: texto(q.answer), answeredAt: q.answer ? agora : '', createdAt: agora, updatedAt: agora });
    conta.perguntas += 1;
  }

  const proposito = texto(snapshot.project?.purpose, 1500);
  const pergunta = nova.perguntasDe(project, '').find((q) => ['valor', 'problema'].includes(q.id));
  const c = n().canvas?.[''];
  if (proposito && pergunta && !(c?.rascunho || c?.emUso)?.respostas?.[pergunta.id]?.texto && !n().propostas?.['']?.[pergunta.id]) {
    fazer('canvas_propor', { itens: { [pergunta.id]: proposito } });
    conta.propostas = 1;
  }
  for (const [campo, vindos] of [['risks', snapshot.project?.risks], ['assumptions', snapshot.project?.assumptions]]) {
    if (!lista(project[campo]).length && lista(vindos).length) project[campo] = lista(vindos).map((x) => texto(x, 600));
  }
  fazer('repositorio_trazido');
  const nome = (k, um, muitos) => (conta[k] ? `${conta[k]} ${conta[k] === 1 ? um : muitos}` : '');
  const partes = [nome('blocos', 'bloco', 'blocos'), nome('pecas', 'peça', 'peças'), nome('jornadas', 'jornada', 'jornadas'), nome('perguntas', 'pergunta', 'perguntas'), nome('propostas', 'resposta para o canvas', 'respostas para o canvas')].filter(Boolean);
  return { conta, deixados, aviso: partes.length ? `Trazido do repositório: ${partes.join(', ')}. Está tudo em rascunho.` : 'Já estava tudo nas páginas.' };
}

module.exports = { trazer, desenhoDoRepo, verAcerto, acertar, arquitecturas, completarJornadas };
