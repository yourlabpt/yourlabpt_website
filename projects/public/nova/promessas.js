/**
 * As promessas do projecto (quão depressa, quanto tempo no ar, quantos erros) ao lado do que se
 * mede. Só diz «Cumpre» com um número medido em produção. Sem números não há verde nem vermelho:
 * diz-se que ninguém mede, e o que falta para medir. Pura: serve a página e os testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.Promessas = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const semAcento = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const numero = (t) => Number(String(t).replace(',', '.'));
  const vezes = { ms: 1, milissegundo: 1, milesimo: 1, s: 1000, segundo: 1000, minuto: 60000 };
  const emTempo = (ms) => (ms < 1000 ? `${Math.round(ms)} milésimos de segundo` : `${(ms / 1000).toFixed(1).replace('.', ',').replace(',0', '')} ${ms === 1000 ? 'segundo' : 'segundos'}`);

  /** Que número da produção responde a esta promessa, e com que limite. Nulo: nenhum dos que se medem. */
  function grandeza(r) {
    const t = semAcento([r.title, r.shall, r.measure, r.description].filter(Boolean).join('. '));
    const tempo = t.match(/(\d+(?:[.,]\d+)?)\s*(ms|milissegundo|milesimo|segundo|minuto|s)(?:s|\b)/);
    if (tempo && /respond|demora|rapid|lent|abr|mostra|carreg|segundo/.test(t)) return { que: 'demoraMs', limite: numero(tempo[1]) * vezes[tempo[2]] };
    const parte = t.match(/(\d+(?:[.,]\d+)?)\s*%/);
    if (parte && /no ar|abert|disponiv|disponib|funciona|do tempo|por mes/.test(t)) return { que: 'noAr', limite: numero(parte[1]) };
    if (/\berros?\b/.test(t) && /\d/.test(t)) return { que: 'erros', limite: numero((t.match(/\d+(?:[.,]\d+)?/) || ['0'])[0]) };
    return null;
  }

  /** @returns {{ estado: 'cumpre'|'falha'|'medir'|'sem', agora: string, como: string }} */
  function medir(r, pontos = [], { ligado = false, agora = Date.now() } = {}) {
    const g = grandeza(r);
    if (!g) return { estado: 'sem', agora: 'Ninguém a mede', como: 'Nenhum dos números que a plataforma recebe responde a isto. Só se sabe experimentando.' };
    const prod = pontos.filter((p) => p.ambiente !== 'teste');
    if (g.que === 'noAr') {
      const l = prod.filter((p) => (p.codigo || p.erro) && agora - Date.parse(p.em) < 30 * 86400000);
      if (l.length < 10) return { estado: ligado ? 'medir' : 'sem', agora: ligado ? `A medir: ${l.length} de 10 vezes` : 'Sem ligação', como: ligado ? 'Conta as vezes em que o endereço respondeu, nos últimos 30 dias. Com menos de dez, não diz nada.' : 'Falta o endereço da produção, em Publicar.' };
      const v = (l.filter((p) => !p.erro && p.codigo < 500).length / l.length) * 100;
      return { estado: v >= g.limite ? 'cumpre' : 'falha', agora: `${v.toFixed(1).replace('.', ',').replace(',0', '')} %`, como: `Respondeu em ${l.filter((p) => !p.erro && p.codigo < 500).length} das ${l.length} vezes que se abriu, em 30 dias.` };
    }
    const p = prod.find((y) => y[g.que] !== undefined && !y.erro);
    if (!p) return { estado: ligado ? 'medir' : 'sem', agora: ligado ? 'A medir' : 'Sem ligação', como: ligado ? 'Ainda não chegou nenhum número.' : g.que === 'demoraMs' ? 'Falta o endereço da produção, em Publicar.' : 'O servidor ainda não envia os erros.' };
    const v = Number(p[g.que]);
    return { estado: v <= g.limite ? 'cumpre' : 'falha', agora: g.que === 'demoraMs' ? emTempo(v) : `${v} ${v === 1 ? 'erro' : 'erros'}`, como: g.que === 'demoraMs' ? 'A última vez que se abriu a produção.' : 'O que o servidor enviou da última vez.' };
  }
  return { grandeza, medir, emTempo };
}));
