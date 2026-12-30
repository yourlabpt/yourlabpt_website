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
const COMUM = '"codigo":"<o código que o plano lhe dá, por exemplo R4; vazio se não tem>","citacao":"<as palavras exactas do plano; vazio se o plano não o diz>","ref":"<a secção ou o marco do plano, se tiver>"';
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
  const c = { titulo: linha(x?.titulo, 300), texto: linha(x?.texto, 600), quem: linha(x?.quem, 80), feito: linha(x?.feito).replace(/^feito quando\s+/i, ''), ese: linha(x?.ese), contra: linha(x?.contra), passa: linha(x?.passa, 160), tipo: linha(x?.tipo, 10), grupo: linha(x?.grupo, 120), pesa: linha(x?.pesa), dono: linha(x?.dono, 80), pede: linha(x?.pede, 120), opcoes: linhas(x?.opcoes, 10), plano: linhas(x?.plano, 3), passos: Estados.deLinhas((Array.isArray(x?.passos) ? x.passos : []).join('\n')), ve: {}, citacao: linha(x?.citacao, 600), citacao2: linha(x?.citacao2, 600), ref: linha(x?.ref, 40), codigo: linha(x?.codigo, 8), porque: linha(x?.porque) };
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
function daFolhaInteira(folha, itens, { material, ditas = [], codigos = new Set() }) {
  const ficam = [];
  const moldes = {};
  const respostas = {};
  const tem = new Set(algarismos(material));
  for (const c of itens) {
    // What the plan wrote with a code is not judged by its words: it is there, and it comes.
    if (codigos.has(c.codigo)) { ficam.push(c); continue; }
    if (folha === 'choques' && !(G.citado(c.citacao, material) && G.citado(c.citacao2, material) && !igual(c.citacao, c.citacao2))) continue;
    if (folha !== 'pagina' && ficam.some((x) => igual(x.titulo, c.titulo) && igual(x.texto || c.texto, c.texto || x.texto))) continue;
    // The same for what it wrote without one, as long as the quote is really there: only what is the AI's own is weighed.
    const doPlano = folha !== 'choques' && G.citado(c.citacao, material);
    if (PERGUNTAM.has(folha) && !doPlano) {
      if (ditas.some((t) => chave(t) === chave(c.titulo))) continue;
      const molde = chave(c.titulo).split(' ').slice(0, 3).join(' ');
      moldes[molde] = (moldes[molde] || 0) + 1;
      if (moldes[molde] > MAX_MOLDE) continue;
    }
    if (['choques', 'abertas', 'falhas'].includes(folha) && !doPlano) {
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

const lista = (v) => (Array.isArray(v) ? v : []);
/** How many boxes one answer may bring: all the ones the plan has, always. */
const maximo = (input) => Math.max(lista(input.entradas).length, input.soIdeias ? 5 : input.so === 'plano' && input.folha !== 'pagina' ? 45 : FORMAS[input.folha]?.max || 5);
const cadernoFolha = {
  label: 'Escrever uma folha do caderno',
  describe: { slice: 'O plano, o que o projecto já diz, e as folhas já escritas.', change: 'Que folha, e o que ela já tem.' },
  skill: '_packs/caderno-folha',
  sliceLabel: 'O plano e o projecto:',
  sliceMax: 160000,
  maxTokens: 12000,
  slice: ({ input }) => [input.plano && `O plano (é o que manda):\n<<<\n${input.plano}\n>>>`, input.documentos && `Os documentos do projecto, cada um com o seu nome. Valem como o plano: cite as palavras deles e ponha o nome em «ref»:\n${input.documentos}`, input.projecto, input.caderno && `As folhas já escritas, com o que se decidiu:\n${input.caderno}`].filter(Boolean).join('\n\n'),
  changeMax: 24000,
  change: ({ input }) => {
    const f = Caderno.folha(input.folha);
    const cabeca = `Escreva a folha «${f?.nome}». ${FORMAS[input.folha]?.nota || ''}`;
    // The plan already wrote these: the work is to put each one in its fields, not to have ideas.
    if (lista(input.entradas).length) return `${cabeca}\nO plano já traz estas caixas, cada uma com o seu código. Traga TODAS, uma a uma, sem juntar duas numa e sem deixar nenhuma de fora: o mesmo código em «codigo», e as palavras do plano em cada campo. Um campo que o plano não diz fica vazio: não o invente, nem mesmo uma razão que pareça certa. Não junte outras caixas.\n${input.entradas.map((e) => `${e.codigo}${e.secao ? ` [${e.secao}]` : ''}: ${e.corpo}`).join('\n')}`;
    const vao = lista(input.jaVao).map((x) => `- ${x.codigo ? `${x.codigo}: ` : ''}${x.titulo}`).join('\n');
    const quanto = input.confere ? 'Já se escreveram as caixas em baixo. Leia o plano outra vez, só para esta folha: o que lá está dito e ainda não tem caixa? Traga só isso, com a citação exacta. Se não falta nada, responda {"itens":[]}. Nenhuma ideia sua.'
      : input.so === 'plano' ? 'Só o que o plano diz: cada caixa com a citação exacta. Traga tudo o que lá está para esta folha, mesmo que sejam muitas. O que ele não diz fica de fora, e uma folha vazia é uma boa resposta.'
        : input.soIdeias ? 'O que o plano diz para esta folha já entrou, e está em baixo. Junte só o que falta mesmo e que alguém vai perguntar: no máximo cinco, sem citação. Se não falta nada, responda {"itens":[]}.'
          : 'Primeiro tudo o que o plano diz para esta folha, com a citação exacta. Depois, à parte e sem citação, o que alguém vai perguntar e ele não responde: no máximo cinco.';
    return `${cabeca}\n${quanto}\n${input.emUso ? 'Este projecto já está em uso, com pessoas. O que os documentos dizem que existe já foi decidido: não o pergunte outra vez, e não fale de uma primeira versão por fazer. Pergunte o que ainda está em aberto, o que vai mudar, e o que hoje corre mal.\n' : ''}A pergunta que a pessoa vai fazer a cada caixa: ${f?.pergunta}\n${input.folha === 'pagina' ? 'As perguntas, cada uma com o seu código. Uma que o plano não responde fica de fora: não a responda com outra coisa parecida' : 'Já existem, não repita'}:\n${[input.jaTem, vao].filter(Boolean).join('\n') || 'nenhuma'}`;
  },
  contract: ({ input }) => `Responda APENAS com este JSON, sem texto antes ou depois:\n{"itens":[${FORMAS[input.folha]?.forma || '{'},${COMUM}}]}\nNo máximo ${maximo(input)}.`,
  validate(answer, { input }) {
    const raw = Array.isArray(answer?.itens) ? answer.itens : [];
    // The other sheets are read too, but they prove nothing: a proposal there is still a proposal.
    const fontes = [input.plano, input.documentos, input.projecto].filter(Boolean).join('\n');
    const material = [fontes, input.caderno].filter(Boolean).join('\n');
    const daqui = G.proprias(material);
    const codigos = new Set(lista(input.entradas).map((e) => e.codigo));
    const boas = raw.map((x) => ler(input.folha, x)).filter((c) => (codigos.has(c.codigo) ? c.titulo : serve(input.folha, c) && !deTodos(c, material, daqui)));
    const itens = daFolhaInteira(input.folha, boas, { material: fontes, ditas: input.ditas, codigos }).slice(0, maximo(input));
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
  sliceMax: 160000,
  maxTokens: 12000,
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

/** What a person asked to have changed, box by box. Marks and answers are theirs: only the ones they said go in. */
const DECIDE = ['marca', 'escolha', 'resposta'];
const nomeCampoDe = (f, k) => ({ marca: 'Marca', escolha: f.rotuloOpcoes || 'Resposta escolhida', resposta: f.rotuloResposta || 'Resposta' }[k] || Caderno.nomeCampo(f.id, k));
const emTexto = (f, k, v) => (k === 'marca' ? (f.marcas || []).find(([m]) => m === v)?.[1] || 'Por decidir' : k === 'passos' ? Estados.paraLinhas(Estados.normalizar(v)).split('\n').join('; ') : k === 'tipo' ? Caderno.CAMPOS.tipo[1].find(([t]) => t === v)?.[1] || '' : Array.isArray(v) ? v.join('; ') : String(v || ''));
/** One field as it was asked for, in the shape the box keeps. `undefined`: this sheet has no such field, or no such answer. */
function campoPedido(f, k, v, opcoes) {
  if (k === 'marca') { const t = chave(v); return !t || t === 'por decidir' ? '' : (f.marcas || []).find(([m, nome]) => m === v || chave(nome) === t)?.[0]; }
  if (k === 'escolha') { const pode = [...(f.fixas || []), ...opcoes]; const l = linhas(v, 12).map((x) => pode.find((o) => chave(o) === chave(x))); return pode.length && l.every(Boolean) ? (f.uma ? l.slice(0, 1) : l) : undefined; }
  if (k === 'resposta') return linha(v, 2000);
  if (!f.campos.includes(k)) return undefined;
  if (k === 'tipo') return Caderno.CAMPOS.tipo[1].find(([t, nome]) => t === v || chave(nome) === chave(v))?.[0];
  if (k === 'passos') { const p = Estados.deLinhas((Array.isArray(v) ? v : String(v || '').split('\n')).join('\n')); return p.length ? p : undefined; }
  return ['opcoes', 'plano'].includes(k) ? linhas(v, 12) : linha(v, 900);
}
const cadernoCorrigir = {
  label: 'Corrigir o caderno',
  describe: { slice: 'O caderno inteiro, com os códigos, os campos de cada folha e o plano.', change: 'O que a pessoa quer mudar, pelas palavras dela.' },
  skill: '_packs/caderno-corrigir',
  sliceLabel: 'O caderno:',
  sliceMax: 200000,
  maxTokens: 16000,
  slice: ({ input }) => [input.caderno, `As folhas, e os campos que cada caixa tem (id da folha | nome | campos | marcas):\n${Caderno.COM_CAIXAS.map((f) => `${f.id} | ${f.nome} | ${f.campos.join(', ')} | ${(f.marcas || []).map(([, t]) => t).join(', ') || 'sem marcas'}${f.fixas ? ` | escolhas: ${f.fixas.join(', ')}` : ''}`).join('\n')}`, input.plano && `O plano de onde veio:\n<<<\n${input.plano}\n>>>`].filter(Boolean).join('\n\n'),
  changeMax: 14000,
  change: ({ input }) => `A pessoa está na folha «${Caderno.folha(input.folha)?.nome || 'o caderno'}» e pede:\n${input.texto}${input.recusada ? `\nJá propôs isto, e a pessoa não quis: ${input.recusada}\nPorquê: ${input.motivo || 'não disse'}` : ''}`,
  contract: 'Responda APENAS com este JSON, sem texto antes ou depois:\n{"entendi":"<o que a pessoa quer, numa frase>","mudancas":[{"faz":"<muda|junta|tira>","codigo":"<o código da caixa; vazio quando junta>","folha":"<o id da folha, só quando junta>","campos":{"<campo>":"<como fica, inteiro>"},"porque":"<as palavras da pessoa, ou do plano, que o pedem>"}],"nao_fiz":["<o que não deu para fazer, e o que falta saber>"]}\nEm «campos» pode também pôr «marca», «escolha» e «resposta», mas só quando a pessoa disse o que se decidiu. No máximo 80 mudanças.',
  validate(answer, { input }) {
    const raw = lista(answer?.mudancas);
    const caixas = new Map(lista(input.caixas).map((c) => [c.codigo, c]));
    const tocadas = new Set();
    const novas = new Set(lista(input.caixas).map((c) => `${c.folha}/${chave(c.titulo)}`));
    const mudancas = [];
    for (const x of raw.slice(0, 80)) {
      const faz = ['muda', 'junta', 'tira'].includes(x?.faz) ? x.faz : '';
      const c = caixas.get(linha(x?.codigo, 8));
      const f = Caderno.folha(faz === 'junta' ? linha(x?.folha, 20) : c?.folha);
      if (!faz || !f?.letra || (faz !== 'junta' && (!c || tocadas.has(c.codigo)))) continue;
      const pedidos = Object.entries(x?.campos && typeof x.campos === 'object' ? x.campos : {});
      const opcoes = pedidos.find(([k]) => k === 'opcoes') ? linhas(pedidos.find(([k]) => k === 'opcoes')[1], 12) : c?.opcoes || [];
      const campos = {};
      for (const [k, v] of pedidos) {
        const novo = campoPedido(f, k, v, opcoes);
        if (novo === undefined || (k === 'titulo' && !novo) || (c && JSON.stringify(c[k] ?? '') === JSON.stringify(novo))) continue;
        campos[k] = novo;
      }
      if (faz === 'muda' && !Object.keys(campos).length) continue;
      if (faz === 'junta') { const k = `${f.id}/${chave(campos.titulo)}`; if (!campos.titulo || novas.has(k) || (f.nova === false)) continue; novas.add(k); }
      if (c) tocadas.add(c.codigo);
      mudancas.push({ faz, codigo: c?.codigo || '', id: c?.id || '', folha: f.id, ondeNome: f.nome, titulo: c?.titulo || campos.titulo, campos: faz === 'tira' ? {} : campos, linhas: faz === 'tira' ? [] : Object.keys(campos).map((k) => ({ nome: nomeCampoDe(f, k), antes: c ? emTexto(f, k, c[k]) : '', depois: emTexto(f, k, campos[k]) })), decide: Object.keys(campos).some((k) => DECIDE.includes(k)), porque: linha(x?.porque, 300) });
    }
    const naoFiz = linhas(answer?.nao_fiz, 8, 300);
    if (raw.length > mudancas.length) naoFiz.push(`${raw.length - mudancas.length === 1 ? 'Uma mudança não entrou' : `${raw.length - mudancas.length} mudanças não entraram`}: a caixa não existe, já estava assim, ou a folha não tem esse campo.`);
    return { result: { entendi: linha(answer?.entendi, 300), tipo: 'caderno', mudancas, naoFiz, summary: `${mudancas.length} mudanças propostas ao caderno.` }, dropped: raw.length - mudancas.length };
  },
  inputError: ({ input }) => (linha(input?.texto).length < 4 ? 'Escreva o que quer mudar.' : !lista(input?.caixas).length ? 'Este caderno ainda não tem caixas.' : ''),
};

module.exports = { cadernoFolha, cadernoLer, cadernoCorrigir, FORMAS };
