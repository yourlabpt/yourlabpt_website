/**
 * Two versions of the same lines, made into one (lib/changes.js, bringUp). Only the pieces git
 * could not settle go to the AI, never the whole file: what nobody argued about cannot change.
 */
const umaLinha = (v, max = 400) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
const MAX_PEDACOS = 12;
const MAX_TEXTO = 14000;
const MARCA = /^(<{7}|\|{7}|={7}|>{7})( |$)/;

/** A file with git's marks (diff3), as parts: plain text, or { ramo, antes, principal, volta }. */
function separar(texto) {
  const partes = [];
  let solto = [];
  let c = null;
  let onde = '';
  for (const linha of String(texto).split('\n')) {
    if (!c && /^<{7} /.test(linha)) { partes.push(solto); c = { ramo: [], antes: [], principal: [], volta: solto.slice(-4) }; solto = []; onde = 'ramo'; continue; }
    if (c && /^\|{7}( |$)/.test(linha)) { onde = 'antes'; continue; }
    if (c && /^={7}$/.test(linha)) { onde = 'principal'; continue; }
    if (c && /^>{7} /.test(linha)) { partes.push(c); c = null; continue; }
    (c ? c[onde] : solto).push(linha);
  }
  partes.push(solto);
  return c ? [] : partes;
}
const conflitos = (partes) => partes.filter((p) => !Array.isArray(p));
/** The file again, with each piece settled, in order. */
const compor = (partes, resolvidos) => { let i = -1; return partes.flatMap((p) => (Array.isArray(p) ? p : resolvidos[(i += 1)])).join('\n'); };

const bloco = (nome, linhas) => `${nome}:\n${linhas.length ? linhas.join('\n') : '(nada)'}`;
const juntarVersoes = {
  label: 'Juntar duas versões',
  describe: { slice: 'Os pedaços do ficheiro em que as duas versões não concordam, com o que lá estava antes.', change: 'O ficheiro, e o que a tarefa queria mudar.' },
  skill: '_packs/juntar-versoes',
  sliceLabel: 'Os pedaços em que as duas versões mudaram as mesmas linhas:',
  sliceMax: 20000,
  slice: ({ input }) => (input.pedacos || []).map((p, i) => [`PEDAÇO ${i + 1}`, p.volta?.length ? bloco('As linhas logo acima (não as repita)', p.volta) : '', bloco('Antes', p.antes), bloco('A mudança desta tarefa', p.ramo), bloco('O que entrou no projecto', p.principal)].filter(Boolean).join('\n\n')).join('\n\n----\n\n'),
  change: ({ input }) => `Ficheiro: ${input.ficheiro}.\nO que esta tarefa queria: ${umaLinha(input.tarefa, 600)}`,
  contract: ({ input }) => `Responda APENAS com este JSON, sem texto antes ou depois:\n{"pedacos":[{"n":1,"linhas":["<linha 1, tal como fica no ficheiro>","<linha 2>"]}],"mudou":"<uma frase: o que ficou de cada lado>","duvida":"<vazio; ou, se as duas não cabem juntas, a pergunta que uma pessoa tem de responder>"}\n${(input?.pedacos || []).length === 1 ? 'Um pedaço.' : `${(input?.pedacos || []).length} pedaços, todos, por ordem.`}`,
  validate(answer, { input = {} } = {}) {
    const pedidos = input.pedacos || [];
    const vindos = Array.isArray(answer?.pedacos) ? answer.pedacos : [];
    const de = (n) => vindos.find((p) => Number(p?.n) === n);
    const pedacos = pedidos.map((p, i) => ({ n: i + 1, linhas: Array.isArray(de(i + 1)?.linhas) ? de(i + 1).linhas.flatMap((x) => String(x ?? '').replace(/\r/g, '').split('\n')) : null }));
    const duvida = umaLinha(answer?.duvida, 300);
    const falta = pedacos.find((p) => !p.linhas);
    const marca = pedacos.find((p) => p.linhas?.some((x) => MARCA.test(x)));
    // A line both versions still had, or that only one of them wrote, does not vanish without a word.
    const vazio = pedacos.find((p, i) => p.linhas && !p.linhas.join('').trim() && pedidos[i].ramo.join('').trim() && pedidos[i].principal.join('').trim());
    const mau = falta ? `Falta o pedaço ${falta.n}.` : marca ? `O pedaço ${marca.n} ainda traz as marcas do git.` : vazio ? `O pedaço ${vazio.n} ficou vazio, e as duas versões tinham texto.` : '';
    return { result: { pedacos: pedacos.map((p) => ({ ...p, linhas: p.linhas || [] })), mudou: umaLinha(answer?.mudou, 300), duvida, mau, summary: umaLinha(answer?.mudou, 160) }, dropped: mau ? 1 : 0 };
  },
  refusedLabel: 'A resposta não serve:',
  recheck: (result) => (result.duvida ? '' : result.mau),
  inputError: ({ input }) => {
    const l = input?.pedacos || [];
    if (!l.length) return 'Não há nada a juntar neste ficheiro.';
    return l.length > MAX_PEDACOS || JSON.stringify(l).length > MAX_TEXTO ? 'As duas versões são diferentes demais para isto: é trabalho para o Claude.' : '';
  },
};

module.exports = { juntarVersoes, separar, conflitos, compor };
