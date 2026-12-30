/**
 * The two methods of the request table (public/nova/mesa.js): what the person means and which parts of
 * the project it needs; and a diagram made only from the lines the person left in the request, each box
 * saying which lines it came from.
 */
const Contexto = require('../public/nova/contexto');
const DiagramaIA = require('../public/nova/diagrama-ia');

const lista = (v) => (Array.isArray(v) ? v : []);
const umaLinha = (v, max = 300) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
/** What the AI may say the person wants. A block for the project's own drawing is only asked for from there. */
const ESCOLHE = Contexto.SAIDAS.filter((s) => s.id !== 'desenho');

const linhasDe = (l) => l.map((x) => `${x.id} | ${x.tipo ? `${x.tipo} | ` : ''}${x.nome}${x.diz ? ` | ${x.diz}` : ''}`).join('\n');

const perceberPedido = {
  label: 'Perceber o que se pede',
  describe: { slice: 'Os módulos do projecto, e as razões, regras, jornadas, decisões e diagramas que tem.', change: 'A frase que a pessoa escreveu, e onde ela estava.' },
  skill: '_packs/perceber-pedido',
  sliceLabel: 'O projecto:',
  sliceMax: 26000,
  slice: ({ input }) => [
    input.modulos?.length ? `Módulos (id | nome | o que faz e o que promete):\n${linhasDe(input.modulos)}` : 'O projecto ainda não tem módulos.',
    input.itens?.length ? `O resto do projecto (id | o que é | nome | o que diz):\n${linhasDe(input.itens)}` : '',
  ].filter(Boolean).join('\n\n'),
  changeMax: 13000,
  change: ({ input }) => [
    `A pessoa escreveu: ${input.texto}`,
    input.saida ? `Já escolheu o que tem de sair, e isso não se discute: ${input.saida}.` : '',
    input.onde ? `Estava em: ${input.onde}.` : '',
  ].filter(Boolean).join('\n'),
  contract: [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    `{"percebi":"<o que a pessoa quer, numa ou duas frases, por outras palavras>","saida":"<${ESCOLHE.map((s) => s.id).join('|')}>","titulo":"<até oito palavras>","modulos":[{"id":"<id>","porque":"<o que tem a ver com isto>"}],"itens":[{"id":"<id>","porque":"<o que muda no pedido>"}],"perguntas":[{"pergunta":"<uma pergunta>?","opcoes":["<resposta curta>"]}]}`,
    'O que cada `saida` é:',
    ...ESCOLHE.map((s) => `- ${s.id}: ${s.diz}`),
    'No máximo 6 módulos, 10 itens e 2 perguntas.',
  ].join('\n'),
  validate(answer, { input = {} } = {}) {
    let fora = 0;
    const de = (raw, ha, max) => {
      const vistos = new Set();
      return lista(raw).map((x) => ({ y: ha.find((h) => h.id === umaLinha(typeof x === 'string' ? x : x?.id, 12)), porque: umaLinha(x?.porque, 200) }))
        .filter(({ y }) => { const ok = y && !vistos.has(y.id); if (ok) vistos.add(y.id); else fora += 1; return ok; }).slice(0, max).map(({ y, porque }) => ({ id: y.no, nome: y.nome, porque }));
    };
    const r = {
      percebi: umaLinha(answer?.percebi, 500), titulo: umaLinha(answer?.titulo, 90),
      saida: input.saida || (ESCOLHE.some((s) => s.id === answer?.saida) ? answer.saida : ''),
      modulos: de(answer?.modulos, input.modulos || [], 6), itens: de(answer?.itens, input.itens || [], 10),
      perguntas: lista(answer?.perguntas).map((q) => ({ pergunta: umaLinha(q?.pergunta, 200), opcoes: [...new Set(lista(q?.opcoes).map((o) => umaLinha(o, 80)).filter(Boolean))].slice(0, 4) })).filter((q) => q.pergunta.endsWith('?')).slice(0, 2),
    };
    if (!r.saida) fora += 1;
    return { result: { ...r, summary: r.percebi.slice(0, 160) }, dropped: fora + (r.percebi ? 0 : 1) };
  },
  inputError: ({ input }) => (umaLinha(input?.texto).length < 8 ? 'Escreva o que quer, numa frase.' : ''),
};

/** What each kind of diagram is made of, in the words the AI answers with. */
const FORMA = {
  passos: { nome: 'um diagrama de passos', parte: '"nome":"<o que se faz, até seis palavras>","quem":"<quem o faz: uma pessoa ou uma parte>","tipo":"<passo|escolha|fim>"', liga: '"diz":"<vazio, ou a resposta a uma escolha: sim, não>"', regra: 'Uma `escolha` é uma pergunta com duas ou mais saídas, e cada uma diz qual é. O que corre mal também se desenha.' },
  conversa: { nome: 'um diagrama de sequência', parte: '"nome":"<quem fala>","tipo":"<pessoa|ecra|servico|base|externo>"', liga: '"diz":"<o que diz ou pede, até oito palavras>","tipo":"<pede|responde|avisa>"', regra: 'As ligações vão pela ordem em que acontecem. Quem `pede` fica à espera de um `responde`; `avisa` não espera.' },
  partes: { nome: 'um diagrama das partes', parte: '"nome":"<até quatro palavras>","faz":"<o que faz, numa frase curta>","tipo":"<pessoa|ecra|servico|base|externo>"', liga: '"diz":"<para quê, até seis palavras>"', regra: '`de` precisa de `para`. Desenhe só o que serve este pedido, e não o sistema inteiro.' },
  estados: { nome: 'um diagrama de estados', parte: '"nome":"<o estado, até três palavras>","faz":"<o que quer dizer>","tipo":"<inicio|meio|fim|falha>"', liga: '"diz":"<o que a faz mudar, até seis palavras>"', regra: 'Uma só coisa, do princípio ao fim. Cada seta diz o que aconteceu para mudar.' },
  dados: { nome: 'um diagrama dos dados', parte: '"nome":"<a tabela, ou a coisa que se guarda>","campos":[{"nome":"<campo>","tipo":"<texto|número|data|sim ou não>","chave":"<pk|fk|vazio>"}]', liga: '"diz":"<como se liga, até quatro palavras>","tipo":"<um-um|um-muitos|muitos-muitos>"', regra: 'Só os campos que o material diz, ou que a ligação obriga.' },
};
const desenharDiagrama = {
  label: 'Desenhar um diagrama',
  maxTokens: 6000,
  describe: { slice: 'O pedido, tal como a pessoa o leu e aprovou, com as linhas do projecto que escolheu.', change: 'Que diagrama é, e o que ela disse da versão anterior.' },
  skill: '_packs/desenhar-diagrama',
  sliceLabel: 'O pedido, com o que o projecto diz:',
  // The page never sends more than this: it says so before, instead of cutting here.
  sliceMax: Contexto.LIMITE + 2000,
  slice: ({ input }) => input.contexto || '',
  change: ({ input }) => [
    `Desenhe ${FORMA[input.tipo]?.nome || 'o diagrama'}. ${FORMA[input.tipo]?.regra || ''}`,
    input.antes ? `O desenho anterior:\n${input.antes}` : '',
    input.mais ? `A pessoa quer diferente: ${input.mais}\nMude só o que isto pede, e mantenha o resto.` : '',
  ].filter(Boolean).join('\n\n'),
  changeMax: 12000,
  contract: ({ input }) => { const f = FORMA[input?.tipo] || FORMA.passos; return [
    'Responda APENAS com este JSON, sem texto antes ou depois:',
    `{"titulo":"<até oito palavras>","diz":"<o que o diagrama mostra, numa ou duas frases>","partes":[{"chave":"a",${f.parte},"vem":["<referência, como R1>"]}],"ligacoes":[{"de":"<chave>","para":"<chave>",${f.liga}}],"falta":["<uma pergunta que o material não responde>?"]}`,
    `Entre 3 e ${DiagramaIA.MAX.partes} partes. No máximo 5 perguntas em falta.`,
  ].join('\n'); },
  validate(answer, { input = {} } = {}) {
    const refs = Contexto.refsDe(input.contexto);
    const { deitadas, ...d } = DiagramaIA.ler(answer, input.tipo, refs);
    for (const p of [d, ...d.partes, ...d.ligacoes]) for (const k of ['diz', 'faz', 'nome', 'titulo']) if (p[k]) p[k] = Contexto.porNomes(p[k], refs);
    d.falta = d.falta.map((x) => Contexto.porNomes(x, refs));
    const usadas = new Set(d.partes.flatMap((p) => p.vem));
    const result = { ...d, porAcertar: DiagramaIA.problemas(d), semUso: [...refs.keys()].filter((r) => !usadas.has(r)), summary: `${d.partes.length} caixas e ${d.ligacoes.length} ligações, em rascunho.` };
    return { result, dropped: deitadas };
  },
  refusedLabel: 'O diagrama ainda não está certo:',
  recheck: (result) => result.porAcertar.map((x) => `- ${x}`).join('\n'),
  inputError: ({ input }) => (!DiagramaIA.TIPOS[input?.tipo] ? 'Diga que diagrama quer.' : umaLinha(input.contexto).length < 60 ? 'O pedido está quase vazio. Junte alguma coisa do projecto, ou escreva um pouco mais.' : ''),
};

module.exports = { perceberPedido, desenharDiagrama };
