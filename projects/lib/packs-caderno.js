/**
 * The two requests of the caderno (public/nova/caderno.js): to write one sheet of boxes from a plan, and to
 * read what people answered. Neither decides anything: what comes out is boxes waiting for a mark. What the
 * plan does not say word for word is a proposal, and it is the platform that says which (nova-caderno.js), by
 * looking for the quote.
 */
const Caderno = require('../public/nova/caderno');
const Estados = require('../public/nova/estados');
const G = require('../public/nova/canvas-guia');

const linha = (v, max = 400) => String(v || '').replace(/\s+/g, ' ').replace(/\s+[—–]\s+/g, ', ').trim().slice(0, max);
const linhas = (v, n = 8, max = 120) => [...new Set((Array.isArray(v) ? v : []).map((x) => linha(x, max)).filter(Boolean))].slice(0, n);
const COMUM = '"citacao":"<as palavras exactas do plano; vazio se o plano não o diz>","ref":"<a secção ou o marco do plano, se tiver>"';
/** What a box of each sheet has, and how many are enough. `ok`: without this it is not a box. */
const FORMAS = {
  pagina: { max: 9, forma: '{"titulo":"<o código da pergunta, por exemplo C1>","texto":"<a resposta que o plano dá, em uma ou duas frases>"', nota: 'Responda às perguntas que já lá estão, só com o que o plano ou o projecto dizem. Uma pergunta que nenhum dos dois responde fica de fora: a resposta é de uma pessoa.', ok: (x) => /^C\d+$/.test(x.titulo) && x.texto },
  volta: { max: 14, forma: '{"titulo":"<quem ou que serviço>","tipo":"<pessoa|nosso|fora>","texto":"<o que faz aqui, numa frase>","passa":"<o que passa entre isto e a aplicação>"', nota: 'pessoa: quem usa. nosso: uma responsabilidade que é da aplicação e não se compra. fora: um tipo de serviço de outra empresa (vídeo, pagamento, email), sem escolher a marca, a não ser que o plano a diga.' },
  percurso: { max: 14, forma: '{"titulo":"<uma só acção, até oito palavras, começa pelo verbo>","quem":"<quem a faz>","grupo":"<o nome do percurso, igual em todos os passos dele>"', nota: 'A acção mais importante, do princípio ao fim, por ordem. Um percurso só; dois se o plano tiver duas acções centrais.', ok: (x) => x.titulo && x.quem && x.grupo },
  regras: { max: 18, forma: '{"titulo":"<uma frase que valeria mesmo só com papel>","opcoes":["<quem a pode mudar: um papel, ou «a lei»>"]', nota: 'Primeiro as do plano. Depois as que alguém vai perguntar e o plano não diz: quem falta, quem cancela, o que se devolve, quem vê o quê.', ok: (x) => x.titulo && !/\b(sistema|ecr[ãa]|bot[ãa]o|base de dados|aplicação)\b/i.test(x.titulo) },
  versao: { max: 16, forma: '{"titulo":"<o tema, uma ou duas palavras>","texto":"<o que se decidiu para esta versão>"', nota: 'O que só vale agora: dimensão, mercado, acesso, formato, prazo. Nunca uma regra do negócio.', ok: (x) => x.titulo && x.texto },
  numeros: { max: 16, forma: '{"titulo":"<o que se mede ou limita>","opcoes":["<de três a cinco valores possíveis, por ordem>"],"plano":["<o valor que o plano já tem, igual a uma das opções; vazio se não tem>"]', nota: 'Tudo o que é um valor e pode mudar: preços, prazos, limites, durações, antecedências.', ok: (x) => x.titulo && x.opcoes.length > 1 },
  choques: { max: 10, forma: '{"titulo":"<a pergunta, curta>","texto":"<o que uma parte do plano diz>","contra":"<o que outra parte diz, e que não pode ser verdade ao mesmo tempo>","citacao2":"<as palavras exactas dessa outra parte>","opcoes":["<duas ou três saídas, até seis palavras cada>"]', nota: 'Só contradições: duas partes do material que não podem ser as duas verdade, cada uma com as suas palavras exactas. O que falta dizer não é uma contradição: vai para as Perguntas ou para as Decisões em aberto. Se não houver nenhuma, responda {"itens":[]}.', ok: (x) => x.titulo && x.texto && x.contra && x.opcoes.length > 1 },
  estados: { max: 5, forma: '{"titulo":"<uma coisa que muda de estado: uma encomenda, um pagamento>","passos":["<Estado> -> <Estado>: <quem ou o que a faz andar>"]', nota: 'O caminho em que tudo corre bem primeiro, e depois os desvios (expirou, cancelada, recusado).', ok: (x) => x.titulo && x.passos.length > 1 },
  casos: { max: 30, forma: '{"titulo":"<o que a pessoa faz, começa por um verbo, sem falar de botões>","quem":"<quem>","feito":"<como se vê que acabou>","ese":"<a pergunta incómoda: o que acontece se…>"', nota: 'Por pessoa. Todas as pessoas que entram, incluindo quem trata do que corre mal. O «ese» é uma situação concreta que o plano não responde.', ok: (x) => x.titulo && x.quem && x.feito && x.ese },
  falhas: { max: 12, forma: '{"titulo":"<o que acontece, numa frase curta>","opcoes":["<duas ou três coisas que se podem fazer>"]', nota: 'O que vai mesmo acontecer: alguém falta, cai a net, o pagamento falha, dois querem o mesmo.', ok: (x) => x.titulo && x.opcoes.length > 1 },
  acessos: { max: 14, forma: '{"titulo":"<uma coisa que se vê ou se muda>","ve":{"<pessoa>":"<gere|ve|seu|nao>"}', nota: 'Uma linha por coisa, e em cada linha todas as pessoas. Na dúvida, o mínimo: «seu» ou «nao».', ok: (x) => x.titulo && Object.keys(x.ve).length },
  guarda: { max: 12, forma: '{"titulo":"<o que se guarda>","texto":"<o que deixava de funcionar se não se guardasse; vazio se não sabe>","quem":"<de quem são os dados>"', nota: 'Só dados que uma regra ou um caso precisa.' },
  marcos: { max: 9, forma: '{"titulo":"<o nome da fase>","opcoes":["<o que se entrega, até oito palavras>"],"feito":"<a coisa que se abre e se experimenta no fim>"', nota: 'As do plano, por ordem. Sem plano, no máximo quatro.', ok: (x) => x.titulo && x.opcoes.length && x.feito },
  medidas: { max: 6, forma: '{"titulo":"<o número ou a proporção>","texto":"<do quê>"', nota: 'Só as do plano, ou que se consigam contar.', ok: (x) => x.titulo && x.texto },
  depois: { max: 20, forma: '{"titulo":"<o que fica para depois>","grupo":"<o tema>"', nota: 'O que o plano adia, e o que é tentador fazer já e pode esperar.' },
  abertas: { max: 10, forma: '{"titulo":"<a pergunta a decidir>","opcoes":["<duas ou três>"],"pesa":"<o que pesa na escolha, numa frase>","dono":"<quem decide; vazio se não se sabe>"', nota: 'Só o que custa a desfazer.', ok: (x) => /\?$/.test(x.titulo) && x.opcoes.length > 1 },
  perguntas: { max: 12, forma: '{"titulo":"<a pergunta>","dono":"<quem sabe a resposta; vazio se não se sabe>"', nota: 'O que só uma pessoa sabe, e que muda o trabalho.', ok: (x) => /\?$/.test(x.titulo) },
  ferramentas: { max: 10, forma: '{"titulo":"<o tipo de ferramenta, nunca uma marca>","texto":"<o que tem de fazer>","contra":"<o que não pode fazer>","pede":"<os códigos das caixas que o pedem>"', nota: 'A partir das regras e dos casos que ficaram, com os códigos deles.', ok: (x) => x.titulo && x.texto && x.contra },
};
/** One box as the AI wrote it, in the shape the sheet has. */
function ler(folha, x) {
  const c = { titulo: linha(x?.titulo, 300), texto: linha(x?.texto, 600), quem: linha(x?.quem, 80), feito: linha(x?.feito).replace(/^feito quando\s+/i, ''), ese: linha(x?.ese), contra: linha(x?.contra), passa: linha(x?.passa, 160), tipo: linha(x?.tipo, 10), grupo: linha(x?.grupo, 120), pesa: linha(x?.pesa), dono: linha(x?.dono, 80), pede: linha(x?.pede, 120), opcoes: linhas(x?.opcoes, 10), plano: linhas(x?.plano, 3), passos: Estados.deLinhas((Array.isArray(x?.passos) ? x.passos : []).join('\n')), ve: {}, citacao: linha(x?.citacao, 600), citacao2: linha(x?.citacao2, 600), ref: linha(x?.ref, 40), porque: linha(x?.porque) };
  for (const [p, v] of Object.entries(x?.ve && typeof x.ve === 'object' ? x.ve : {})) if (Caderno.VE.some(([k]) => k === v)) c.ve[linha(p, 60)] = v;
  return { ...c, folha };
}
const serve = (folha, c) => (FORMAS[folha].ok || ((x) => x.titulo))(c);
const chave = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const LIGA = new Set('que se com por para dos das uma uns umas nos nas ele ela isto isso este esta quando quem qual quais como onde quanto quantos pode podem deve devem acontece'.split(' '));
const deDentro = (t) => new Set(chave(t).split(' ').filter((p) => p.length > 2 && !LIGA.has(p)));
/** The same thing asked twice, in almost the same words. */
function igual(a, b) {
  const x = deDentro(a); const y = deDentro(b);
  if (!x.size || !y.size) return false;
  const juntas = [...x].filter((p) => y.has(p)).length;
  return juntas / Math.max(x.size, y.size) >= 0.75;
}
/** Sheets that ask: the same question on two of them is asked twice to the client. */
const PERGUNTAM = new Set(['choques', 'abertas', 'perguntas']);
const MAX_MOLDE = 3;
const algarismos = (t) => String(t || '').match(/\d+(?:[.,]\d+)?/g) || [];

/**
 * What one box cannot see and the whole sheet shows: a list made with a stamp. The same answers
 * under every question, «Quem pode mudar…» eight times, the same thing in other words. And two
 * things only the material can say: that two parts of it clash, and what value it has.
 */
function daFolhaInteira(folha, itens, { material, ditas = [] }) {
  const ficam = [];
  const moldes = {};
  const respostas = {};
  const tem = new Set(algarismos(material));
  for (const c of itens) {
    if (folha === 'choques' && !(G.citado(c.citacao, material) && G.citado(c.citacao2, material) && !igual(c.citacao, c.citacao2))) continue;
    if (folha !== 'pagina' && ficam.some((x) => igual(x.titulo, c.titulo) && igual(x.texto || c.texto, c.texto || x.texto))) continue;
    if (PERGUNTAM.has(folha)) {
      if (ditas.some((t) => chave(t) === chave(c.titulo))) continue;
      const molde = chave(c.titulo).split(' ').slice(0, 3).join(' ');
      moldes[molde] = (moldes[molde] || 0) + 1;
      if (moldes[molde] > MAX_MOLDE) continue;
    }
    if (['choques', 'abertas', 'falhas'].includes(folha)) {
      const r = c.opcoes.map(chave).sort().join('/');
      respostas[r] = (respostas[r] || 0) + 1;
      if (respostas[r] > 1) continue;
    }
    // «O plano diz 50 €» only when it does.
    if (folha === 'numeros') c.plano = c.plano.filter((v) => { const n = algarismos(v); return n.length ? n.every((x) => tem.has(x)) : chave(material).includes(chave(v)); });
    if (c.pesa && G.vazio(c.pesa, material)) c.pesa = '';
    ficam.push(c);
  }
  return ficam;
}

/** Sheets whose boxes are about something that happens here: one that would fit any project wastes the client's time. */
const DAQUI = new Set(['regras', 'casos', 'falhas', 'choques', 'perguntas', 'abertas']);
/** A box nobody would miss: a stock phrase, or not one word of what this project says. A quote of the plan is always from here. */
function deTodos(c, material, propriasDe) {
  const t = [c.titulo, c.texto, c.contra, c.feito, c.ese, c.quem].join(' ');
  return Boolean(G.feita(t, material)) || (material.length > 60 && DAQUI.has(c.folha) && !c.citacao && ![...G.proprias(t)].some((x) => propriasDe.has(x)));
}

const cadernoFolha = {
  label: 'Escrever uma folha do caderno',
  describe: { slice: 'O plano, o que o projecto já diz, e as folhas já escritas.', change: 'Que folha, e o que ela já tem.' },
  skill: '_packs/caderno-folha',
  sliceLabel: 'O plano e o projecto:',
  sliceMax: 78000,
  maxTokens: 8192,
  slice: ({ input }) => [input.plano && `O plano (é o que manda):\n<<<\n${input.plano}\n>>>`, input.documentos && `Os documentos do projecto, cada um com o seu nome. Valem como o plano: cite as palavras deles e ponha o nome em «ref»:\n${input.documentos}`, input.projecto, input.caderno && `As folhas já escritas, com o que se decidiu:\n${input.caderno}`].filter(Boolean).join('\n\n'),
  changeMax: 8000,
  change: ({ input }) => `Escreva a folha «${Caderno.folha(input.folha)?.nome}». ${FORMAS[input.folha]?.nota || ''}\n${input.emUso ? 'Este projecto já está em uso, com pessoas. O que os documentos dizem que existe já foi decidido: não o pergunte outra vez, e não fale de uma primeira versão por fazer. Pergunte o que ainda está em aberto, o que vai mudar, e o que hoje corre mal.\n' : ''}A pergunta que a pessoa vai fazer a cada caixa: ${Caderno.folha(input.folha)?.pergunta}\n${input.folha === 'pagina' ? 'As perguntas, cada uma com o seu código' : 'Já existem, não repita'}:\n${input.jaTem || '(nenhuma)'}`,
  contract: ({ input }) => `Responda APENAS com este JSON, sem texto antes ou depois:\n{"itens":[${FORMAS[input.folha]?.forma || '{'},${COMUM}}]}\nNo máximo ${FORMAS[input.folha]?.max || 5}.`,
  validate(answer, { input }) {
    const raw = Array.isArray(answer?.itens) ? answer.itens : [];
    // The other sheets are read too, but they prove nothing: a proposal there is still a proposal.
    const fontes = [input.plano, input.documentos, input.projecto].filter(Boolean).join('\n');
    const material = [fontes, input.caderno].filter(Boolean).join('\n');
    const daqui = G.proprias(material);
    const boas = raw.map((x) => ler(input.folha, x)).filter((c) => serve(input.folha, c) && !deTodos(c, material, daqui));
    const itens = daFolhaInteira(input.folha, boas, { material: fontes, ditas: input.ditas }).slice(0, FORMAS[input.folha].max);
    return { result: { itens, summary: `${itens.length} caixas para decidir.` }, dropped: raw.length - itens.length };
  },
  inputError: ({ input }) => (!FORMAS[input?.folha] ? 'Folha desconhecida.' : linha(`${input.plano}${input.documentos || ''}${input.projecto}`, 200).length < 60 ? 'Ainda há pouco por onde começar. Junte o plano, ou responda ao canvas.' : ''),
};

/** The answers and the notes, read together: what they imply that nobody has decided yet. */
const cadernoLer = {
  label: 'Ler as respostas do caderno',
  describe: { slice: 'O caderno inteiro: cada caixa com a sua marca, a resposta e as notas.', change: 'O pedido fixo: o que mudou, o que choca, e o que falta decidir.' },
  skill: '_packs/caderno-ler',
  sliceLabel: 'O caderno, com o que as pessoas responderam:',
  sliceMax: 40000,
  maxTokens: 8192,
  slice: ({ input }) => input.caderno,
  change: ({ input }) => `Leia as respostas e as notas${input.desde ? `. A última leitura foi em ${input.desde}: comece pelo que é novo` : ''}. Diga o que elas obrigam a decidir a seguir.`,
  contract: `Responda APENAS com este JSON, sem texto antes ou depois:\n{"resumo":"<o que ficou decidido e o que mudou, até três frases>","caixas":[{"folha":"<${Object.keys(FORMAS).filter((k) => k !== 'pagina').join('|')}>","porque":"<os códigos das caixas ou a nota que o obrigam, e a razão, numa frase>", <e os campos dessa folha>}],"conversa":["<uma pergunta para fazer ao cliente na próxima conversa>"]}\nNo máximo 12 caixas e 5 perguntas. Os campos de cada folha:\n${Object.entries(FORMAS).filter(([k]) => k !== 'pagina').map(([k, f]) => `${k}: ${f.forma}}`).join('\n')}`,
  validate(answer, { input }) {
    const raw = Array.isArray(answer?.caixas) ? answer.caixas : [];
    const ha = new Set(input.codigos);
    // A new box has to point at what a person said: a code that is there, or the words of a note.
    const notas = String(input.notas || '').toLowerCase();
    const temOrigem = (c) => (c.porque.match(/\b[A-Z]\d+\b/g) || []).some((x) => ha.has(x)) || (c.porque.match(/«([^»]{6,})»/g) || []).some((q) => notas.includes(q.slice(1, -1).toLowerCase()));
    const daqui = G.proprias(input.caderno);
    const caixas = raw.filter((x) => FORMAS[x?.folha] && x.folha !== 'pagina').map((x) => ler(x.folha, x)).filter((c) => serve(c.folha, c) && !deTodos(c, input.caderno, daqui) && c.porque && temOrigem(c)).slice(0, 12);
    return { result: { resumo: linha(answer?.resumo, 1000), caixas, conversa: linhas(answer?.conversa, 5, 300).filter((q) => q.endsWith('?')), summary: `${caixas.length} caixas novas.` }, dropped: raw.length - caixas.length };
  },
  inputError: ({ input }) => (input?.respostas ? '' : 'Ainda não há respostas nem notas para ler. Marque algumas caixas primeiro.'),
};

module.exports = { cadernoFolha, cadernoLer, FORMAS };
