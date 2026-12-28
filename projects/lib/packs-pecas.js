/**
 * «Dividir em peças» (docs/nova/ESPECIFICACAO.md, «Do pedido à aplicação»): what the project says,
 * cut into pieces one AI session can build and one person can try in minutes, in the order that
 * shows something working first. Never by layer («a base de dados») nor by phase of work
 * («especificar», «testar»): a piece ends with something somebody can do.
 */
const umaLinha = (v, max = 400) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
const { parecidos } = require('./nova-ideia');
const MAX_PECAS = 10;
/** Work about the work, or one layer of it: nobody can try it when it is done. */
const NAO_E_PECA = /^\s*(preparar|definir|especificar|planear|documentar|analisar|estudar|desenhar|configurar|instalar|testar|validar|implementar m[óo]dulos|criar (a |o )?(base de dados|api|backend|frontend|estrutura|projecto|reposit[óo]rio)|setup)\b/i;

/** What is wrong with a list of pieces, in words the model and a person both read. */
const VAZIA = /\b(em branco|vazi[ao]s?)\b/i;
/** «Verifique se está correcto» is not a case: nobody knows what correct is. */
const VAGO = /\b(est[áa]|estão|ficou|é) (correct|corret|cert|bem\b|ok\b)|funciona (bem|correctamente|corretamente)/i;

function problemasDasPecas({ pecas = [], esquecidos = [], frases = [], fora = [] }) {
  const p = [];
  const [um] = pecas;
  if (um && um.pronto.length && um.pronto.every((c) => VAZIA.test(c))) p.push(`A primeira peça («${um.titulo}») só mostra uma página vazia. Junte-a à seguinte: a primeira já tem de servir para alguma coisa.`);
  if (pecas.length === 1 && (fora.length > 1 || frases.filter((f) => !f.pecas.length && f.fica !== 'contexto').length > 1)) p.push('Só há uma peça, e fica muito por fazer. Divida o pedido inteiro, não só o princípio.');
  for (const [i, x] of pecas.entries()) {
    const igual = pecas.slice(0, i).findIndex((y) => parecidos(`${y.titulo} ${y.faz}`, `${x.titulo} ${x.faz}`) >= 0.85);
    if (igual >= 0) p.push(`A peça ${i + 1} («${x.titulo}») faz o mesmo que a peça ${igual + 1}. Junte as duas.`);
    const vago = x.pronto.find((c) => VAGO.test(c) && !/\d|«/.test(c));
    if (vago) p.push(`Na peça ${i + 1}, «${vago}» não diz o que se vê. Dê um exemplo com valores: o que se escreve, e o que aparece.`);
  }
  const semPeca = frases.filter((f) => !f.pecas.length && !['contexto', 'depois'].includes(f.fica));
  if (semPeca.length) p.push(`A pessoa pediu isto, e nenhuma peça o faz: ${semPeca.map((f) => `«${umaLinha(f.frase, 140)}»`).join('; ')}.`);
  for (const [i, x] of pecas.entries()) {
    if (NAO_E_PECA.test(x.titulo)) p.push(`A peça ${i + 1} («${x.titulo}») é trabalho sobre o trabalho, ou só uma camada. Diga o que uma pessoa passa a conseguir fazer.`);
    if (x.pronto.length < 2) p.push(`A peça ${i + 1} («${x.titulo}») precisa de dois casos que se experimentem.`);
    if (!x.experimentar) p.push(`A peça ${i + 1} («${x.titulo}») não diz como se experimenta.`);
  }
  if (esquecidos.length) p.push(`Estes requisitos não estão em nenhuma peça nem em «fora»: ${esquecidos.join(', ')}.`);
  return p;
}

const dividirPecas = {
  label: 'Dividir em peças',
  maxTokens: 6000,
  describe: { slice: 'As regras, o desenho, as jornadas e os requisitos que ainda não estão feitos.', change: 'O que a pessoa quer ver primeiro, e o que já está feito ou pedido.' },
  skill: '_packs/dividir-pecas',
  sliceLabel: 'O projecto:',
  sliceMax: 26000,
  slice: ({ input }) => [input.frases?.length && `O que a pessoa pediu, pelas palavras dela, frase a frase. É o que manda: se os requisitos disserem menos, vale isto.\n${input.frases.map((f) => `${f.n}. ${f.frase}`).join('\n')}`, input.projecto, `Requisitos por construir:\n${(input.requisitos || []).map((r) => `${r.id}: ${r.texto}`).join('\n') || '(nenhum escrito: use as regras, as jornadas e as respostas)'}`].filter(Boolean).join('\n\n'),
  change: ({ input }) => [
    input.primeiro ? `A pessoa quer ver a funcionar primeiro: ${input.primeiro}` : 'A pessoa não disse o que quer ver primeiro: comece pelo que prova a regra mais importante.',
    input.parte ? `Só esta parte do projecto: ${input.parte}.` : '',
    input.temCodigo ? 'Já há código. A primeira peça parte do que existe.' : 'Ainda não há código nenhum. A primeira peça cria só o que precisa para se abrir e experimentar.',
    input.feito?.length ? `Já está feito ou pedido (não repita):\n${input.feito.map((x) => `- ${x}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n'),
  contract: ({ input } = {}) => [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    '{"pecas":[{"titulo":"<o que se passa a conseguir fazer, até dez palavras>","faz":"<o que fica a funcionar, em uma ou duas frases>","pronto":["<caso que se experimenta: o que se faz e o que acontece>"],"experimentar":"<os passos, para uma pessoa que não programa: abra, escreva, carregue, veja>","requisitos":["<id>"],"precisa":[<números das peças que têm de estar prontas antes>],"tamanho":"<pequena|normal>"}],',
    ...(input?.frases?.length ? [' "frases":[{"n":<número da frase do pedido>,"pecas":[<números das peças que a fazem>],"fica":"<só se nenhuma peça a faz: contexto|depois>","porque":"<se fica para depois, uma frase>"}],', ' "acrescentei":["<o que pôs nas peças e a pessoa não pediu>"],'] : []),
    ' "fora":[{"id":"<id do requisito que fica para depois>","porque":"<uma frase>"}],',
    ' "duvidas":["<uma pergunta que só uma pessoa pode responder>"]}',
    `Entre 1 e ${MAX_PECAS} peças, por ordem. No máximo 3 dúvidas.`,
    ...(input?.frases?.length ? ['Em `frases`, todas as frases, uma vez cada. «contexto» é o que só explica o negócio e não pede nada.'] : []),
  ].join('\n'),
  validate(answer, { input = {} } = {}) {
    const ha = new Set((input.requisitos || []).map((r) => r.id));
    const cruas = Array.isArray(answer?.pecas) ? answer.pecas : [];
    const novo = new Map();
    const pecas = [];
    cruas.forEach((x, i) => {
      const peca = {
        titulo: umaLinha(x?.titulo, 120).replace(/\.$/, ''), faz: umaLinha(x?.faz, 600),
        pronto: (Array.isArray(x?.pronto) ? x.pronto : []).map((c) => umaLinha(c, 260)).filter(Boolean).slice(0, 5),
        experimentar: umaLinha(x?.experimentar, 500), tamanho: x?.tamanho === 'normal' ? 'normal' : 'pequena',
        requisitos: [...new Set((Array.isArray(x?.requisitos) ? x.requisitos : []).map((r) => umaLinha(r, 80)).filter((r) => ha.has(r)))],
        // Only on a piece that comes before: a circle would never start.
        precisa: [...new Set((Array.isArray(x?.precisa) ? x.precisa : []).map((n) => novo.get(Number(n))).filter(Boolean))],
      };
      if (!peca.titulo || !peca.faz || pecas.length >= MAX_PECAS) return;
      pecas.push(peca);
      novo.set(i + 1, pecas.length);
    });
    const usados = new Set(pecas.flatMap((x) => x.requisitos));
    const fora = (Array.isArray(answer?.fora) ? answer.fora : []).map((f) => ({ id: umaLinha(f?.id, 80), porque: umaLinha(f?.porque, 240) })).filter((f, i, l) => ha.has(f.id) && !usados.has(f.id) && l.findIndex((x) => x.id === f.id) === i);
    const ditos = new Set([...usados, ...fora.map((f) => f.id)]);
    const esquecidos = [...ha].filter((id) => !ditos.has(id));
    const ditas = new Map((Array.isArray(answer?.frases) ? answer.frases : []).map((f) => [Number(f?.n), f]));
    const frases = (input.frases || []).map(({ n, frase }) => {
      const f = ditas.get(n);
      const nas = [...new Set((Array.isArray(f?.pecas) ? f.pecas : []).map((k) => novo.get(Number(k))).filter(Boolean))];
      const fica = String(f?.fica || '').toLowerCase();
      return { frase, pecas: nas, fica: nas.length ? '' : ['contexto', 'depois'].includes(fica) ? fica : 'falta', porque: umaLinha(f?.porque, 240) };
    });
    const acrescentos = (Array.isArray(answer?.acrescentei) ? answer.acrescentei : []).map((x) => umaLinha(x, 240)).filter(Boolean).slice(0, 6);
    const duvidas = (Array.isArray(answer?.duvidas) ? answer.duvidas : []).map((d) => umaLinha(d, 300)).filter((d) => d.endsWith('?')).slice(0, 3);
    const result = { pecas, fora, esquecidos, frases, acrescentos, duvidas };
    result.porAcertar = problemasDasPecas(result);
    result.summary = `${pecas.length} peças, por ordem.`;
    return { result, dropped: cruas.length - pecas.length };
  },
  refusedLabel: 'As peças ainda não estão certas:',
  recheck: (result) => result.porAcertar.map((x) => `- ${x}`).join('\n'),
  inputError: ({ input }) => (!(input?.requisitos || []).length && !(input?.frases || []).length && umaLinha(input?.projecto).length < 160 ? 'O projecto ainda diz pouco para se dividir. Preencha-o primeiro com a IA, em Hoje, ou escreva os requisitos.' : ''),
};

module.exports = { dividirPecas, problemasDasPecas, NAO_E_PECA };
