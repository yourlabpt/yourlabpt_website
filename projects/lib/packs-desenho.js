/**
 * Two packs apart from the rest (lib/prompt-packs.js): a first drawing, which has to hold
 * together before a person sees it, and a better method, written from the cases that failed.
 */
const nova = require('./nova');
const C4 = require('../public/nova/c4');

const umaLinha = (v, max = 400) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
const TIPOS = { topo: ['pessoa', 'externo', 'aplicacao', 'base'], pecas: ['peca'] };
const PAPEIS = C4.PAPEIS.map(([k]) => k);
const MAX_BLOCOS = 10;
const MAX_LIGACOES = 18;

/** What is wrong with a proposed drawing, in words the model and a person both read. */
function problemasDoDesenho({ blocos = [], ligacoes = [] }, { ha = [], ligadas = [], nivel = 'topo' } = {}) {
  const todos = [...ha, ...blocos.map((b) => ({ ...b, id: b.chave, pai: nivel === 'pecas' ? 'x' : '' }))];
  const nome = (id) => `«${todos.find((b) => b.id === id)?.nome || id}»`;
  const setas = [...ligadas, ...ligacoes];
  const p = [];
  // Only what this answer brought: the drawing that was there is the person's, and has its own warnings.
  const nova1 = (l) => ligacoes.some((x) => x.de === l.de && x.para === l.para);
  for (const a of C4.alertas({ blocos: todos, ligacoes: setas }).filter(nova1)) p.push(`${nome(a.de)} (${C4.nomePapel(a.papelDe).toLowerCase()}) aponta para ${nome(a.para)} (${C4.nomePapel(a.papelPara).toLowerCase()}). A seta tem de apontar para a regra: quem fala com a ferramenta é um tradutor, e é ele que precisa dos dois.`);
  const voltas = nova.circulos(setas).filter(([de, para]) => nova1({ de, para }));
  if (voltas.length) p.push(`Há um círculo: ${voltas.map(([de, para]) => `${nome(de)} precisa de ${nome(para)}`).join('; ')}. Tire uma das setas.`);
  for (const b of blocos) {
    if (!setas.some((l) => l.de === b.chave || l.para === b.chave)) p.push(`«${b.nome}» não está ligado a nada.`);
    if (/[.;]\s+\S/.test(b.frase)) p.push(`«${b.nome}» faz duas coisas: diga uma só, ou divida-o.`);
  }
  if (blocos.length && !todos.some((b) => b.papel === 'regra')) p.push('Nenhum bloco guarda as regras do negócio (papel: regra).');
  if (blocos.length && nivel === 'topo' && !todos.some((b) => b.tipo === 'pessoa')) p.push('Falta quem usa: uma pessoa ligada ao que ela usa.');
  return p;
}

const desenhar = {
  label: 'Primeiro desenho',
  describe: { slice: 'As regras do negócio, o canvas, os requisitos, as jornadas e o que já está desenhado neste nível.', change: 'O nível a desenhar, e o que já lá está.' },
  skill: '_packs/desenhar',
  sliceLabel: 'O projecto:',
  slice: ({ input }) => input.projecto || '',
  change: ({ input }) => [
    input.nivel === 'pecas' ? `Desenhe as peças de dentro de ${input.dentroDe}. Todos os blocos têm tipo «peca».` : 'Desenhe o primeiro nível: quem usa, as aplicações, onde se guardam os dados, e os serviços de fora que o material já diz que existem.',
    input.ha?.length ? `Já está desenhado (não repita; ligue-se a estes pelo id):\n${input.ha.map((b) => `${b.id}: ${b.nome}${b.papel ? ` (${C4.nomePapel(b.papel).toLowerCase()})` : ''}`).join('\n')}` : 'Ainda não há nada desenhado.',
    input.mais ? `A pessoa recusou o desenho anterior: ${input.mais}` : '',
  ].filter(Boolean).join('\n\n'),
  contract: ({ input }) => [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    `{"blocos":[{"chave":"b1","nome":"<até quatro palavras>","frase":"<o que faz, uma só frase curta>","tipo":"${(TIPOS[input?.nivel] || TIPOS.topo).join('|')}","papel":"<regra|caso|tradutor|ferramenta; vazio numa pessoa>","porque":"<a regra, a resposta ou o requisito de onde vem>"}],`,
    ' "ligacoes":[{"de":"<chave ou id de quem precisa>","para":"<chave ou id de quem é preciso>","frase":"<para quê, até seis palavras>"}],',
    ' "duvidas":["<uma pergunta que uma pessoa tem de responder antes de construir>"]}',
    `Entre 3 e ${MAX_BLOCOS} blocos. No máximo 4 dúvidas.`,
  ].join('\n'),
  validate(answer, { input = {} } = {}) {
    const tipos = TIPOS[input.nivel] || TIPOS.topo;
    const ha = new Map((input.ha || []).map((b) => [b.id, b]));
    const porNome = new Map((input.ha || []).map((b) => [b.nome.toLowerCase(), b.id]));
    const mapa = {};
    const blocos = [];
    const crus = Array.isArray(answer?.blocos) ? answer.blocos : [];
    for (const x of crus) {
      const nome = umaLinha(x?.nome, 80);
      const chave = umaLinha(x?.chave, 40) || nome;
      const ja = porNome.get(nome.toLowerCase());
      if (ja) { mapa[chave] = ja; continue; }
      const b = { nome, frase: umaLinha(x?.frase, 200).replace(/\.$/, ''), tipo: tipos.includes(x?.tipo) ? x.tipo : tipos[tipos.length > 1 ? 2 : 0], papel: PAPEIS.includes(x?.papel) ? x.papel : '', porque: umaLinha(x?.porque) };
      if (b.tipo === 'pessoa') b.papel = '';
      if (['externo', 'base'].includes(b.tipo)) b.papel = 'ferramenta';
      if (!b.nome || !b.frase || !b.porque || blocos.length >= MAX_BLOCOS) continue;
      b.chave = `n${blocos.length + 1}`;
      if (b.tipo === 'base') b.forma = 'database';
      mapa[chave] = b.chave;
      porNome.set(nome.toLowerCase(), b.chave);
      blocos.push(b);
    }
    const existe = (id) => ha.has(id) || blocos.some((b) => b.chave === id);
    const vistas = new Set((input.ligadas || []).map((l) => `${l.de}>${l.para}`));
    const setas = Array.isArray(answer?.ligacoes) ? answer.ligacoes : [];
    const ligacoes = setas.map((l) => ({ de: mapa[umaLinha(l?.de, 60)] || umaLinha(l?.de, 60), para: mapa[umaLinha(l?.para, 60)] || umaLinha(l?.para, 60), frase: umaLinha(l?.frase, 120).replace(/\.$/, '') }))
      .filter((l) => l.de !== l.para && existe(l.de) && existe(l.para) && !vistas.has(`${l.de}>${l.para}`) && vistas.add(`${l.de}>${l.para}`)).slice(0, MAX_LIGACOES);
    const duvidas = (Array.isArray(answer?.duvidas) ? answer.duvidas : []).map((d) => umaLinha(d, 300)).filter((d) => d.endsWith('?')).slice(0, 4);
    const result = { blocos, ligacoes, duvidas };
    // What is still wrong goes with the answer: the person sees it before putting anything on the board.
    result.porAcertar = problemasDoDesenho(result, input);
    result.summary = `${blocos.length} blocos e ${ligacoes.length} ligações, em rascunho.`;
    return { result, dropped: crus.length - blocos.length + setas.length - ligacoes.length };
  },
  refusedLabel: 'O desenho ainda não está certo:',
  recheck: (result) => result.porAcertar.map((x) => `- ${x}`).join('\n'),
  inputError: ({ input }) => (umaLinha(input?.projecto).length < 120 ? 'O projecto ainda diz pouco para se desenhar. Responda primeiro ao Canvas, ou escreva as regras do negócio.' : ''),
};

/** The method as one text, however the model sent it. */
const textoDoMetodo = (answer) => (Array.isArray(answer?.linhas) ? answer.linhas.map((l) => String(l ?? '')).join('\n') : String(answer?.metodo || '')).trim();
const pedacos = (v) => String(v || '').split(/[\n.!?»«"]+/).map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x.length > 45);

const melhorarMetodo = {
  label: 'Melhorar um método',
  // It works on a method, not on a project: no client's words go out with it.
  semProjecto: true,
  maxTokens: 6000,
  describe: { slice: 'O método de agora, e o formato em que a resposta tem de vir.', change: 'Os casos que falharam: o que se pediu, o que a IA respondeu e o que estava mal.' },
  skill: '_packs/melhorar-metodo',
  sliceLabel: 'O método de agora, e o formato que o código exige (o formato não muda):',
  sliceMax: 20000,
  slice: ({ input }) => `<<<MÉTODO\n${input.metodo}\nMÉTODO>>>\n\n<<<FORMATO\n${input.contrato || ''}\nFORMATO>>>`,
  changeMax: 24000,
  change: ({ input }) => `Para que serve o método: ${input.nome}.\n\nO que correu mal:\n\n${(input.falhas || []).map((f, i) => `Caso ${i + 1}: ${f.nome}\nPediu-se:\n${umaLinha(f.pedido, 1600)}\nA IA respondeu:\n${umaLinha(f.resposta, 1600)}\nEstava mal:\n${(f.falhou || []).map((x) => `- ${x}`).join('\n')}`).join('\n\n')}`,
  contract: 'Responda APENAS com este JSON, sem texto antes ou depois. O método novo inteiro, uma linha do texto por elemento:\n{"linhas":["<linha 1>","<linha 2>"],"mudou":"<uma frase: que regra mudou, e porquê>"}',
  validate(answer, { input = {} } = {}) {
    const metodo = textoDoMetodo(answer).replace(/^---\n[\s\S]*?\n---\n/, '').trim();
    const velho = String(input.metodo || '');
    const vistos = (input.falhas || []).flatMap((f) => [...pedacos(f.pedido), ...pedacos(f.resposta)]);
    const copiou = vistos.find((x) => metodo.replace(/\s+/g, ' ').includes(x) && !velho.replace(/\s+/g, ' ').includes(x));
    const mau = metodo.length < Math.min(200, velho.length / 3) ? 'O método veio vazio ou quase todo cortado: devolva-o inteiro.'
      : metodo.length > Math.max(6000, velho.length * 1.8) ? 'O método cresceu demais: junte regras parecidas, em vez de as somar.'
        : copiou ? `O método copiou o texto de um caso («${copiou.slice(0, 80)}»): escreva a regra geral, sem os nomes nem as frases do caso.`
          : metodo === velho.trim() ? 'O método ficou igual.' : '';
    return { result: { metodo, mudou: umaLinha(answer?.mudou, 300), mau, summary: umaLinha(answer?.mudou, 160) }, dropped: mau ? 1 : 0 };
  },
  refusedLabel: 'O método novo não serve:',
  recheck: (result) => result.mau,
  inputError: ({ input }) => (!input?.falhas?.length ? 'Não há nada a melhorar: todos os casos passam. Junte um caso que tenha corrido mal.' : ''),
};

module.exports = { desenhar, melhorarMetodo, problemasDoDesenho };
