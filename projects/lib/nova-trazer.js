/**
 * Nova plataforma: um projecto que já tem a pasta yourlab/ escrita não começa do zero. Isto lê a
 * última leitura do repositório (project.workspace.snapshot) e enche as páginas com o que lá está:
 * o desenho, as pessoas, as jornadas, as perguntas e a proposta de valor. Sem IA e sem escrever no
 * repositório. Correr outra vez só junta o que falta: nada do que já está nas páginas muda.
 */
const crypto = require('crypto');
const nova = require('./nova');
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

/** Um passo escrito para engenheiros, na sua primeira frase e sem o código. */
const passo = (t) => {
  const limpo = texto(t).replace(/\s*\([^()]*\)/g, '').replace(/`/g, '').replace(/\s+/g, ' ');
  const primeira = limpo.split(/(?<=[a-zà-ú»)])[;:.](?=\s|$)/)[0].trim();
  // O texto inteiro continua no ficheiro: aqui cabe numa caixa.
  return primeira.length > 110 ? `${primeira.slice(0, 109).replace(/[\s,;]+\S*$/, '')}…` : primeira;
};
/** «O cliente abre a página»: quem começa é o cliente. */
const quemComeca = (passos) => { const m = texto(passos[0]).match(/^(?:O|A|Os|As|Um|Uma)\s+([a-zà-ú]+)/); return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : 'Quem usa'; };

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

  const todas = arquitecturas(snapshot);
  const contexto = todas.find((d) => d.camada === 1);
  const aplicacoes = todas.filter((d) => d.camada === 2);
  if (contexto) {
    const v = comPessoas(nova.deArchify(contexto.diagrama), contexto.diagrama);
    const fora = new Set(lista(contexto.diagrama.components).filter((c) => DE_FORA.has(c.type)).map((c) => c.id));
    fazer('blocos_importar', { blocos: v.blocos.map((b) => (fora.has(b.id) ? (b.tipo === 'pessoa' ? b : { ...b, tipo: 'externo' }) : aplicacoes.length ? sistema(b) : b)), ligacoes: v.ligacoes });
  }
  for (const d of aplicacoes) fazer('blocos_importar', comPessoas(nova.deArchify(d.diagrama), d.diagrama));
  for (const d of todas.filter((x) => x.camada > 2)) {
    // Sem dizer de onde vem, é um desenho solto (ou gerado): fica em «Outros diagramas».
    const cima = todas.find((x) => base(x.file) === d.cima);
    const dono = cima && donoDe(d, cima, n().blocos);
    if (!dono) { deixados.push(d.file); continue; }
    fazer('blocos_importar', nova.deArchify(d.diagrama, dono.id));
  }
  const novos = n().blocos.filter((b) => !antes.blocos.some((x) => x.id === b.id));
  conta.blocos = novos.filter((b) => !b.pai).length;
  conta.pecas = novos.filter((b) => b.pai).length;

  for (const w of lista(snapshot.workflows)) {
    const passos = lista(w.steps).map(passo).filter(Boolean).slice(0, 12);
    if (passos.length < 2 || n().jornadas.some((j) => chave(j.titulo) === chave(w.title))) continue;
    fazer('jornada_guardar', { titulo: texto(w.title, 160), quem: quemComeca(w.steps), passos });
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

module.exports = { trazer, arquitecturas, passo };
