/**
 * The four methods of the page Código (public/nova/plano-codigo.js): the screens, the modules, the technology and
 * the pieces of code. Each one reads the step before it and what the project says, and each thing it brings says
 * which lines it came from. What it cites and is not there is dropped; what comes from nowhere is shown as such.
 */
const PC = require('../public/nova/plano-codigo');

const lista = (v) => (Array.isArray(v) ? v : []);
const linha = (v, max = 300) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const linhas = (v, n = 12, max = 200) => lista(v).map((x) => linha(x, max)).filter(Boolean).slice(0, n);
const chave = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const deTipo = (v, l) => l.find(([k, n]) => k === v || chave(n) === chave(v))?.[0] || '';
const tipos = (l) => l.map(([k, n, d]) => `- ${k}: ${d || n}`).join('\n');

/** The material: every line with a short reference, grouped by what it is. */
const material = (input) => {
  const grupos = new Map();
  for (const f of lista(input.fontes)) { if (!grupos.has(f.nomeTipo)) grupos.set(f.nomeTipo, []); grupos.get(f.nomeTipo).push(`[${f.ref}] ${f.nome}${f.texto && chave(f.texto) !== chave(f.nome) ? `: ${f.texto}` : ''}`); }
  return [`O sistema: ${input.sistema}`, ...[...grupos].map(([n, l]) => `${n}:\n${l.join('\n')}`), input.fora ? `ATENÇÃO: ${input.fora} linhas não couberam aqui, e não as leu. Diga-o em «falta» se fizer diferença.` : ''].filter(Boolean).join('\n\n');
};
const pedido = (input) => [input.mais && `A pessoa quer: ${input.mais}`, input.jaTem && `Já existe, e não se repete (pode apontar para isto pelo código):\n${input.jaTem}`].filter(Boolean).join('\n\n');
/** The references a thing cites, as the ids of the artefacts. */
const fontesDe = (input, vem) => { const de = new Map(lista(input.fontes).map((f) => [f.ref, f])); return [...new Set(lista(vem).map((r) => linha(r, 12).replace(/[[\]]/g, '')))].map((r) => de.get(r)).filter(Boolean).map((f) => ({ id: f.id, h: f.h })); };
const FALTA = '"falta":["<uma pergunta que só uma pessoa pode responder, e que muda isto>?"]';
const perguntas = (v) => linhas(v, 6, 300).filter((x) => x.endsWith('?'));
/** Codes in the answer → ids. What already exists keeps its own; a repeated or empty code still gets one of its own. */
function dono(input, raw, prefixo) {
  const mapa = new Map(Object.entries(input.ids || {}));
  const novos = raw.map((x, i) => { const c = linha(x?.codigo, 12); const id = `${prefixo}${i}`; if (c && !mapa.has(c)) mapa.set(c, id); return id; });
  return { novos, de: (v) => lista(v).map((c) => mapa.get(linha(c, 12))).filter(Boolean) };
}
const semRepetir = (input, l) => { const ha = new Set(lista(input.nomes).map(chave)); return l.filter((x) => { const k = chave(x.nome); if (!k || ha.has(k)) return false; ha.add(k); return true; }); };
/** Something people do, that no screen lets them do: asked again once, by name. */
const porCobrir = (input, l) => { const servidas = new Set([...lista(input.servidas), ...l.flatMap((x) => x.serve.map((s) => s.id))]); return lista(input.fontes).filter((f) => f.caso && !servidas.has(f.id)); };

const comum = { sliceLabel: 'O que o projecto diz:', sliceMax: 130000, changeMax: 60000, slice: ({ input }) => material(input), inputError: ({ input }) => (lista(input?.fontes).length < 2 ? 'O projecto ainda diz pouco. Escreva primeiro o que as pessoas fazem, em Requisitos ou no Caderno.' : '') };

const codigoEcras = {
  ...comum, label: 'Dizer que ecrãs existem', skill: '_packs/codigo-ecras', maxTokens: 12000,
  describe: { slice: 'O que o projecto diz, com uma referência por linha.', change: 'O que a pessoa pediu, e os ecrãs que já existem.' },
  change: ({ input }) => pedido(input) || 'Diga que ecrãs e páginas existem.',
  contract: `Responda APENAS com este JSON, sem texto antes ou depois:\n{"ecras":[{"codigo":"E1","nome":"<até cinco palavras>","tipo":"<${PC.TIPOS_ECRA.map(([k]) => k).join('|')}>","quem":"<quem o usa>","faz":"<o que a pessoa consegue ali, numa frase>","mostra":["<o que se vê>"],"accoes":["<o que se faz, começando por um verbo>"],"vai":["<código de um ecrã a que se chega daqui>"],"vem":["<referências do material, como R4>"]}],${FALTA}}\nOs tipos:\n${tipos(PC.TIPOS_ECRA)}\nNo máximo 40 ecrãs e 5 perguntas.`,
  validate(answer, { input }) {
    const raw = lista(answer?.ecras).slice(0, 40);
    const d = dono(input, raw, 'n');
    const l = semRepetir(input, raw.map((x, i) => ({ id: d.novos[i], nome: linha(x?.nome, 120), tipo: deTipo(x?.tipo, PC.TIPOS_ECRA), quem: linha(x?.quem, 80), faz: linha(x?.faz, 500), mostra: linhas(x?.mostra), accoes: linhas(x?.accoes), vai: d.de(x?.vai), serve: fontesDe(input, x?.vem) }))).filter((x) => x.faz);
    return { result: { ecras: l, falta: perguntas(answer?.falta), porCobrir: porCobrir(input, l).map((f) => `[${f.ref}] ${f.nome}`), summary: `${l.length} ecrãs.` }, dropped: raw.length - l.length };
  },
  refusedLabel: 'Estas coisas que as pessoas fazem ainda não têm ecrã. Junte-as a um que já escreveu, ou faça o que falta, e responda com a lista inteira:',
  recheck: (r) => r.porCobrir.slice(0, 40).join('\n'),
};
const codigoEstrutura = {
  ...comum, label: 'Dizer de que módulos é feito', skill: '_packs/codigo-estrutura', maxTokens: 12000,
  describe: { slice: 'O que o projecto diz, com uma referência por linha.', change: 'Os ecrãs, e os módulos que já existem.' },
  change: ({ input }) => [`Os ecrãs:\n${input.ecras || '(nenhum)'}`, pedido(input)].filter(Boolean).join('\n\n'),
  contract: `Responda APENAS com este JSON, sem texto antes ou depois:\n{"modulos":[{"codigo":"M1","nome":"<até quatro palavras>","tipo":"<${PC.TIPOS_MODULO.map(([k]) => k).join('|')}>","faz":"<de que é que ele é o único responsável>","nao_faz":"<o que parece dele, e é de outro: diga de qual>","usa":["<código de um módulo de que precisa>"],"ecras":["<código de um ecrã que ele serve>"],"vem":["<referências do material>"]}],${FALTA}}\nOs tipos, e de quem cada um pode precisar:\n${PC.TIPOS_MODULO.map(([k, , d, p]) => `- ${k}: ${d} Só pode usar: ${p.join(', ')}.`).join('\n')}\nEntre 3 e 20 módulos, e no máximo 5 perguntas.`,
  validate(answer, { input }) {
    const raw = lista(answer?.modulos).slice(0, 20);
    const d = dono(input, raw, 'n');
    const l = semRepetir(input, raw.map((x, i) => ({ id: d.novos[i], nome: linha(x?.nome, 120), tipo: deTipo(x?.tipo, PC.TIPOS_MODULO), faz: linha(x?.faz, 500), naoFaz: linha(x?.nao_faz, 400), usa: d.de(x?.usa), ecras: lista(x?.ecras).map((c) => input.idsEcras?.[linha(c, 12)]).filter(Boolean), serve: fontesDe(input, x?.vem) }))).filter((x) => x.faz && x.tipo);
    const c = PC.normalizar({ ecras: input.listaEcras, modulos: [...lista(input.listaModulos), ...l] });
    return { result: { modulos: l, falta: perguntas(answer?.falta), mal: PC.faltas(c, 'estrutura'), summary: `${l.length} módulos.` }, dropped: raw.length - l.length };
  },
  refusedLabel: 'Isto não bate certo. Corrija e responda com a lista inteira:',
  recheck: (r) => r.mal.map((x) => `- ${x}`).join('\n'),
};
const codigoTecnologia = {
  ...comum, label: 'Comparar tecnologias', skill: '_packs/codigo-tecnologia', maxTokens: 9000,
  describe: { slice: 'O que o projecto diz, com uma referência por linha.', change: 'Os ecrãs, os módulos, os outros repositórios, e o que já está escolhido.' },
  change: ({ input }) => [`Os ecrãs:\n${input.ecras || '(nenhum)'}`, `Os módulos:\n${input.modulos || '(nenhum)'}`, input.repos && `Outros repositórios que se vão usar:\n${input.repos}`, input.codigo && `Já há código, feito com: ${input.codigo}. Mudar de tecnologia custa: uma das opções é ficar com esta.`, input.mais && `A pessoa quer: ${input.mais}`].filter(Boolean).join('\n\n'),
  contract: 'Responda APENAS com este JSON, sem texto antes ou depois:\n{"opcoes":[{"nome":"<até seis palavras>","linguagem":"<linguagem>","framework":"<framework>","dados":"<onde se guarda; vazio se não guarda nada>","ecossistema":"<npm|pypi|pub|outro>","bibliotecas":[{"nome":"<nome>","pacote":"<o nome exacto com que se instala>","para":"<o que ela evita escrever aqui>"}],"paradigma":"<como se organiza o código, em uma ou duas frases>","regras":["<uma regra de escrita que se possa verificar>"],"ganha":"<o que este sistema ganha com ela>","custa":"<o que custa, e a quem>","recomendada":<true|false>}],"porque":"<porque recomenda essa, a partir do que o projecto diz>",'
    + `${FALTA}}\nDuas ou três opções mesmo diferentes, uma só recomendada, cada uma com quatro a oito regras e no máximo dez bibliotecas.`,
  validate(answer, { input }) {
    const raw = lista(answer?.opcoes).slice(0, 3);
    const l = raw.map((x, i) => PC.opcao({ ...x, id: `n${i}`, de: 'ia' })).filter((o) => o.linguagem && (o.framework || o.paradigma));
    const melhor = l.findIndex((o) => o.recomendada);
    l.forEach((o, i) => { o.recomendada = i === melhor; });
    return { result: { opcoes: l, porque: linha(answer?.porque, 600), falta: perguntas(answer?.falta), summary: `${l.length} opções.` }, dropped: raw.length - l.length + (l.length < 2 ? 1 : 0) };
  },
};
/** What already exists is changed, not written again. */
const mudamDe = (input, v) => { const daqui = new Set(lista(input.listaPecas).filter(PC.existe).map((p) => p.id)); return lista(v).map((x) => ({ id: input.ids?.[linha(x?.codigo, 12)] || '', muda: linha(x?.muda, 900) })).filter((x) => x.muda && daqui.has(x.id)).slice(0, 30); };
const codigoPecas = {
  ...comum, label: 'Dizer que classes e interfaces se escrevem', skill: '_packs/codigo-pecas', maxTokens: 20000,
  describe: { slice: 'O que o projecto diz, com uma referência por linha.', change: 'A tecnologia, os ecrãs, os módulos, e as peças que já existem.' },
  change: ({ input }) => [`Com que se escreve:\n${input.tecnologia}`, `Os ecrãs:\n${input.ecras || '(nenhum)'}`, `Todos os módulos:\n${input.modulos}`, input.repos && `Outros repositórios:\n${input.repos}`, `Escreva agora só as peças destes módulos: ${input.agora}`, pedido(input)].filter(Boolean).join('\n\n'),
  contract: ({ input } = {}) => `Responda APENAS com este JSON, sem texto antes ou depois:\n{"pecas":[{"codigo":"C1","nome":"<o nome no código>","tipo":"<${PC.TIPOS_PECA.map(([k]) => k).join('|')}>","modulo":"<código do módulo>","ficheiro":"<caminho inteiro, com a extensão>","faz":"<de que é responsável, numa frase>","nao_faz":"<o que alguém lhe quereria pôr, e fica noutro sítio>","metodos":[{"assinatura":"<como se escreve em ${linha(input?.linguagem, 40) || 'na linguagem escolhida'}, com os tipos>","faz":"<o que devolve ou muda, e quando falha>"}],"usa":["<códigos das peças de que precisa>"],"cumpre":"<código da interface que implementa, ou vazio>","ecra":"<código do ecrã, só na página que o mostra>","vem":["<referências do material>"]}],"mudam":[{"codigo":"<código de uma peça que já existe>","muda":"<só o que passa a ser diferente nela>"}],${FALTA}}\nNo máximo 60 peças e 5 perguntas. «mudam» fica vazio quando ainda não há código.`,
  validate(answer, { input }) {
    const raw = lista(answer?.pecas).slice(0, 60);
    const d = dono(input, raw, 'n');
    const um = (c, ids) => ids?.[linha(c, 12)] || '';
    const ha = new Set(lista(input.listaPecas).map((p) => `${p.modulo}/${chave(p.nome)}`));
    const l = raw.map((x, i) => ({ id: d.novos[i], nome: linha(x?.nome, 120), tipo: deTipo(x?.tipo, PC.TIPOS_PECA), modulo: um(x?.modulo, input.idsModulos), ficheiro: linha(x?.ficheiro, 240), faz: linha(x?.faz, 500), naoFaz: linha(x?.nao_faz, 400), metodos: lista(x?.metodos).map((m) => ({ assinatura: linha(m?.assinatura, 220), faz: linha(m?.faz, 240) })), usa: d.de(x?.usa), cumpre: d.de([x?.cumpre])[0] || '', ecra: um(x?.ecra, input.idsEcras), serve: fontesDe(input, x?.vem) }))
      .filter((x) => { const k = `${x.modulo}/${chave(x.nome)}`; if (!x.nome || !x.tipo || !x.modulo || !x.faz || ha.has(k)) return false; ha.add(k); return true; });
    const c = PC.normalizar({ ecras: input.listaEcras, modulos: input.listaModulos, pecas: [...lista(input.listaPecas), ...l] });
    // What is still to come in the next groups of modules is not a mistake of this one.
    const mal = PC.faltas(c, 'pecas').filter((x) => !/^(Ainda sem peças|Nenhuma página mostra|Ninguém cumpre)/.test(x) || input.ultimo);
    return { result: { pecas: l, mudam: mudamDe(input, answer?.mudam), falta: perguntas(answer?.falta), mal, summary: `${l.length} peças de código.` }, dropped: raw.length - l.length };
  },
  refusedLabel: 'Isto não bate certo com a estrutura. Corrija e responda com a lista inteira destes módulos:',
  recheck: (r) => r.mal.map((x) => `- ${x}`).join('\n'),
};

const codigoLer = {
  ...comum, label: 'Perceber o código que já existe', skill: '_packs/codigo-ler', maxTokens: 9000,
  describe: { slice: 'O que o projecto diz, com uma referência por linha.', change: 'O que se encontrou no código: as pastas, as palavras dos ecrãs, ou as linhas de cada peça.' },
  inputError: ({ input }) => (lista(input?.itens).length ? '' : 'Não há nada por explicar.'),
  change: ({ input }) => `${{ modulos: 'Módulos', ecras: 'Ecrãs', pecas: 'Peças de código' }[input.qual]} que já existem, por explicar:\n\n${lista(input.itens).map((x) => `### ${x.codigo} ${x.nome} (${x.tipo})${x.faz ? `\n${x.dito ? 'O comentário que está no código' : 'Já se sabe que faz'}: ${x.faz}` : ''}\n${x.factos}`).join('\n\n')}`,
  contract: ({ input } = {}) => `Responda APENAS com este JSON, sem texto antes ou depois:\n{"itens":[{"codigo":"<o código dado>",${input?.qual === 'pecas' ? '' : '"nome":"<como lhe chama quem usa o sistema, até cinco palavras>",'}"faz":"<o que faz, numa frase>"${input?.qual === 'ecras' ? ',"quem":"<quem o usa; vazio se não se percebe>"' : ',"nao_faz":"<o que parece dele, e o código mostra que é de outro; vazio se não se percebe>"'},"vem":["<referência da linha do projecto que isto cumpre>"]}]}\nUm por cada um dos que recebeu, pela mesma ordem. Se o código não chega para saber o que faz, deixe «faz» vazio.`,
  validate(answer, { input }) {
    const de = new Map(lista(input.itens).map((x) => [x.codigo, x]));
    const raw = lista(answer?.itens);
    const ha = new Set();
    const l = [];
    for (const x of raw) {
      const eu = de.get(String(x?.codigo || '').match(/[A-Z]\d{1,3}/)?.[0] || '');
      if (!eu || ha.has(eu.id)) continue;
      ha.add(eu.id);
      const y = { id: eu.id, codigo: eu.codigo, nome: linha(x.nome, 80), faz: linha(x.faz, 400), naoFaz: linha(x.nao_faz, 300), quem: linha(x.quem, 80), serve: fontesDe(input, x.vem) };
      if (y.faz || y.serve.length) l.push(y);
    }
    return { result: { itens: l, vistos: [...ha], summary: `${l.length} explicados.` }, dropped: raw.filter((x) => !de.has(String(x?.codigo || '').match(/[A-Z]\d{1,3}/)?.[0] || '')).length };
  },
};

module.exports = { codigoLer, codigoEcras, codigoEstrutura, codigoTecnologia, codigoPecas };
