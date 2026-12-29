/**
 * Publishing from the platform, without the platform ever entering the server.
 *
 * A person gives an order here (publish, go back, read the log, restore the test data). The
 * project's server asks for it (public/nova/publicar.sh, every minute, with an access key),
 * runs the command written in ITS OWN configuration, and says how it went. Nothing typed on the
 * platform is ever run there: an order is one word of a fixed list and, at most, a commit.
 */
const ACCOES = ['publicar', 'voltar', 'registos', 'repor'];
const ABERTAS = new Set(['pedida', 'a_correr']);
const SEM_RESPOSTA_MS = 60 * 60 * 1000;
const MAX_SAIDA = 12000;
const COMMIT = /^[0-9a-f]{7,40}$/;

/** What a log line may carry that nobody should read here: addresses, phones, keys. */
function limpar(saida) {
  return String(saida || '')
    // eslint-disable-next-line no-control-regex
    .replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '')
    .replace(/\b(Bearer|Basic)\s+[\w.+/=-]{8,}/gi, '$1 [escondido]')
    .replace(/\b([\w-]*(?:pass(?:word)?|secret|token|api[_-]?key|chave)[\w-]*)(["']?\s*[=:]\s*["']?)[^\s"',;]+/gi, '$1$2[escondido]')
    .replace(/\b(?:sk|pk|rk|whsec|ghp|gho|ghs|github_pat|tvly|dgt|xox[abp])[-_][\w-]{10,}/g, '[escondido]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/(?<![\w.:/-])\+?\d[\d ]{7,}\d(?![\w.:/-])/g, (n) => (n.replace(/\D/g, '').length >= 9 ? '[número]' : n))
    .slice(-MAX_SAIDA);
}

module.exports = function ordens(h) {
  const { texto, lista, novoId, erro, achar } = h;

  const ordem = (o) => (o && texto(o.id) && ACCOES.includes(o.accao) ? {
    id: texto(o.id, 60), accao: o.accao, ambiente: o.ambiente === 'producao' ? 'producao' : 'teste', commit: COMMIT.test(o.commit || '') ? o.commit : '',
    versao: texto(o.versao, 40), notas: texto(o.notas), porDecidir: String(o.porDecidir || '').slice(0, 600), confirmacoes: lista(o.confirmacoes).map((c) => texto(c, 200)),
    estado: ['a_correr', 'feita', 'falhou', 'cancelada'].includes(o.estado) ? o.estado : 'pedida', em: texto(o.em, 40), por: texto(o.por, 80), comecou: texto(o.comecou, 40), acabou: texto(o.acabou, 40), saida: String(o.saida || '').slice(-MAX_SAIDA),
  } : null);
  // Only the newest answers keep their text: a log is to be read now, not archived.
  const normalizar = (l) => lista(l).map(ordem).filter(Boolean).slice(0, 30).map((o, i) => (i < 8 ? o : { ...o, saida: '' }));
  const parada = (o, agora) => o.estado === 'a_correr' && Date.parse(agora) - Date.parse(o.comecou || o.em) > SEM_RESPOSTA_MS;

  const DO_SERVIDOR = {
    ordem_pedir(n, a, ctx) {
      if (!ctx.quemId) erro('Publicar é de uma pessoa, na plataforma.');
      if (!ACCOES.includes(a.accao)) erro('Acção desconhecida.');
      const ambiente = a.ambiente === 'producao' ? 'producao' : 'teste';
      if (a.accao === 'repor' && ambiente !== 'teste') erro('Só se repõem os dados do teste. Na produção são de pessoas verdadeiras.');
      for (const o of n.ordens) if (o.ambiente === ambiente && parada(o, ctx.agora)) Object.assign(o, { estado: 'falhou', acabou: ctx.agora, saida: 'O servidor não voltou a responder. Veja nele o que aconteceu.' });
      if (n.ordens.some((o) => o.ambiente === ambiente && ABERTAS.has(o.estado))) erro('Já há um pedido a correr neste ambiente. Espere que acabe, ou cancele-o.');
      if (a.accao === 'publicar') {
        if (!texto(a.versao)) erro('Que versão é esta?');
        if (ambiente === 'producao' && lista(a.confirmacoes).length < h.CONFIRMACOES.length) erro('Falta confirmar a lista antes de publicar.');
        if (ambiente === 'producao') h.pessoasReais?.(n, a, ctx);
      }
      const alvo = a.accao === 'voltar' ? n.publicacoes.find((p) => p.id === a.publicacao && p.ambiente === ambiente && p.commit) || erro('Escolha uma versão que o servidor já tenha publicado.') : null;
      const o = ordem({ id: novoId('ord'), accao: a.accao, ambiente, commit: alvo?.commit, versao: alvo?.versao || a.versao, notas: alvo ? `Volta à versão ${alvo.versao}.` : a.notas, confirmacoes: a.confirmacoes, porDecidir: a.porDecidir, em: ctx.agora, por: ctx.nome });
      n.ordens.unshift(o);
      return { id: o.id, aviso: 'Pedido feito. O servidor pega nele dentro de um minuto.' };
    },
    ordem_cancelar(n, a, ctx) {
      const o = achar(n.ordens, a.id, 'Pedido');
      if (o.estado !== 'pedida' && !parada(o, ctx.agora)) erro('O servidor já começou. Espere pelo fim.');
      Object.assign(o, { estado: 'cancelada', acabou: ctx.agora });
      return { aviso: 'Cancelado. Nada mudou no servidor.' };
    },
    /** The server takes the next order of its environment. One at a time. */
    ordem_levar(n, a, ctx) {
      const o = [...n.ordens].reverse().find((x) => x.ambiente === a.ambiente && x.estado === 'pedida');
      if (o) Object.assign(o, { estado: 'a_correr', comecou: ctx.agora });
      return { ordem: o || null };
    },
    ordem_acabar(n, a, ctx) {
      const o = achar(n.ordens, a.id, 'Pedido');
      if (o.estado !== 'a_correr') erro('Este pedido não estava a correr.');
      Object.assign(o, { estado: a.ok ? 'feita' : 'falhou', acabou: ctx.agora, saida: limpar(a.saida) });
      const commit = COMMIT.test(a.commit || '') ? a.commit : '';
      if (a.ok && ['publicar', 'voltar'].includes(o.accao)) n.publicacoes.unshift({ id: novoId('pub'), versao: o.versao, ambiente: o.ambiente, notas: o.notas, em: ctx.agora, por: o.por, confirmacoes: o.confirmacoes, porDecidir: o.porDecidir, commit: commit || o.commit });
      // A failed publication is a problem to look at, and it should not depend on someone remembering.
      if (!a.ok && o.accao !== 'registos') n.problemas.unshift({ id: novoId('prb'), titulo: `Falhou ao ${o.accao} em ${o.ambiente === 'teste' ? 'teste' : 'produção'}: ${o.versao || 'dados'}`.slice(0, 200), detalhe: o.saida.slice(-1500), sub: '', estado: 'aberto', licao: '', em: ctx.agora });
      return { aviso: '' };
    },
  };
  return { normalizar, DO_SERVIDOR, limpar, ACCOES };
};
