/**
 * The readings of the canvas and the competitors: the shape and the operations (lib/nova.js).
 * `leituras`: the last reading of each aspect, dated, with the mark of what it was made from.
 * `nos` and `concorrentes[].aspectos`: the steps proved for us and for them, in the same shape
 * (public/nova/canvas-guia.js, `degraus`). What a person marked by hand (`mao`) is never written
 * over by the AI.
 */
const G = require('../public/nova/canvas-guia');

const MAX_CONCORRENTES = 6;

module.exports = function mercado({ texto, lista, novoId, erro, achar, paraLixo }) {
  const endereco = (v) => { const t = texto(v, 600); if (!t) return ''; try { const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : ''; } catch { return ''; } };
  const degrausLidos = (id, d) => Object.fromEntries(Object.entries(d || {}).filter(([k, v]) => G.degrau(id, k) && ['tem', 'nao'].includes(v?.estado)).map(([k, v]) => [k, {
    estado: v.estado, prova: texto(v.prova, 300), titulo: texto(v.titulo, 200), url: endereco(v.url), data: texto(v.data, 40), onde: texto(v.onde, 160), mao: v.mao === true, colado: v.colado === true, por: texto(v.por, 80), em: texto(v.em, 40),
  }]));
  const aspectosLidos = (a) => Object.fromEntries(Object.entries(a || {}).filter(([k, v]) => G.de(k) && v).map(([k, v]) => [k, { como: texto(v.como, 300), fontes: lista(v.fontes).slice(0, 3).map((f) => ({ titulo: texto(f?.titulo, 200), url: endereco(f?.url) })), degraus: degrausLidos(k, v.degraus) }]));
  const leitura = (id, l) => ({
    em: texto(l.em, 40), marca: texto(l.marca, 20), run: texto(l.run, 80), sentido: texto(l.sentido, 1400),
    pontos: Object.fromEntries(G.de(id).pontos.map((p) => { const x = l.pontos?.[p.id] || {}; return [p.id, { nivel: G.NIVEIS.includes(x.nivel) ? x.nivel : 'nada', diz: texto(x.diz, 300), cita: texto(x.cita, 300), onde: texto(x.onde, 160), falta: texto(x.falta, 300) }]; })),
    muda: lista(l.muda).filter((m) => G.de(m?.para)).map((m) => ({ para: m.para, porque: texto(m.porque, 300) })).slice(0, 3),
    choques: lista(l.choques).map((c) => ({ diz: texto(c?.diz, 300), onde: lista(c?.onde).map((o) => texto(o, 160)).slice(0, 2) })).filter((c) => c.diz).slice(0, 2),
  });
  const normalizar = (n) => ({
    leituras: Object.fromEntries(Object.entries(n.leituras || {}).filter(([k, l]) => G.de(k) && l?.em).map(([k, l]) => [k, leitura(k, l)])),
    nos: aspectosLidos(n.nos),
    concorrentes: lista(n.concorrentes).map((c) => (c && texto(c.id) ? { id: texto(c.id, 60), nome: texto(c.nome, 80) || 'Sem nome', site: endereco(c.site), faz: texto(c.faz, 200), em: texto(c.em, 40), por: texto(c.por, 80), lido: texto(c.lido, 40), paginas: Math.max(0, Math.round(Number(c.paginas) || 0)), aspectos: aspectosLidos(c.aspectos) } : null)).filter(Boolean).slice(0, MAX_CONCORRENTES),
  });

  /**
   * What was proved now joins what is there. What a person marked or pasted stays; what an earlier
   * search said and this one no longer proves goes. `soma`: a pasted page adds to the others.
   */
  function juntar(antes = {}, lidos = {}, em, soma = false) {
    const out = {};
    for (const a of G.ASPECTOS) {
      const v = antes[a.id] || {}; const l = lidos[a.id];
      const fica = Object.fromEntries(Object.entries(v.degraus || {}).filter(([, d]) => soma || d.mao || d.colado));
      const daMao = Object.fromEntries(Object.entries(fica).filter(([, d]) => d.mao));
      const degraus = { ...fica, ...Object.fromEntries(Object.entries(l?.degraus || {}).map(([k, d]) => [k, { ...d, em }])), ...daMao };
      const como = l?.como || (soma || Object.keys(degraus).length ? v.como || '' : '');
      if (como || Object.keys(degraus).length) out[a.id] = { como, fontes: l?.como ? l.fontes : como ? v.fontes || [] : [], degraus };
    }
    return out;
  }
  /** From lib/nova-routes.js, inside the store's lock. */
  function guardarLeitura(n, r, { marca, run, em }) {
    n.leituras[r.aspecto] = { em, marca, run, sentido: r.sentido, pontos: r.pontos, muda: r.muda, choques: r.choques };
    const v = n.nos[r.aspecto] || { como: '', fontes: [], degraus: {} };
    n.nos[r.aspecto] = { ...v, degraus: { ...Object.fromEntries(r.degraus.map((d) => [d.id, { estado: 'tem', prova: d.prova, onde: d.onde, em }])), ...Object.fromEntries(Object.entries(v.degraus).filter(([, d]) => d.mao)) } };
  }
  function guardarConcorrente(n, id, aspectos, { em, paginas, soma = false }) {
    const c = achar(n.concorrentes, id, 'Concorrente');
    Object.assign(c, { aspectos: juntar(c.aspectos, aspectos, em, soma), lido: em, paginas: paginas + (soma ? c.paginas : 0) });
  }

  const OPS = {
    concorrente_guardar(n, a, ctx) {
      const nome = texto(a.nome, 80) || erro('Escreva o nome do concorrente.');
      if (texto(a.site) && !endereco(a.site)) erro('Este endereço não parece um site. Exemplo: www.exemplo.pt');
      const igual = n.concorrentes.find((c) => c.nome.toLowerCase() === nome.toLowerCase() && c.id !== a.id);
      if (igual) erro('Já está na lista.');
      const campos = { nome, site: endereco(a.site), faz: texto(a.faz, 200) };
      if (a.id) { Object.assign(achar(n.concorrentes, a.id, 'Concorrente'), campos); return { aviso: 'Guardado.' }; }
      if (n.concorrentes.length >= MAX_CONCORRENTES) erro(`Cabem ${MAX_CONCORRENTES} concorrentes. Mais do que isso não se compara: apague um.`);
      const c = { id: novoId('con'), ...campos, em: ctx.agora, por: ctx.nome, lido: '', paginas: 0, aspectos: {} };
      n.concorrentes.push(c);
      return { aviso: `${nome} entrou na comparação.`, id: c.id };
    },
    concorrente_apagar(n, a, ctx) {
      const c = achar(n.concorrentes, a.id, 'Concorrente');
      n.concorrentes = n.concorrentes.filter((x) => x !== c);
      return { aviso: `${c.nome} foi para o lixo.`, anular: paraLixo(n, 'concorrente', c.nome, c, ctx).id };
    },
    /** By hand: we have it, we do not, or nobody knows. About somebody else, always with how it is known. */
    degrau_marcar(n, a, ctx) {
      const d = G.degrau(a.aspecto, a.degrau) || erro('Este degrau não existe.');
      const deQuem = a.quem === 'nos' ? n.nos : achar(n.concorrentes, a.quem, 'Concorrente').aspectos;
      const x = deQuem[a.aspecto] || (deQuem[a.aspecto] = { como: '', fontes: [], degraus: {} });
      const estado = ['tem', 'nao'].includes(a.estado) ? a.estado : '';
      if (!estado) { delete x.degraus[d.id]; return { aviso: '' }; }
      if (a.quem !== 'nos' && texto(a.prova).length < 6) erro('Diga onde o viu, ou o que lhe disseram.');
      if (texto(a.url) && !endereco(a.url)) erro('Este endereço não parece uma página.');
      x.degraus[d.id] = { estado, prova: texto(a.prova, 300), url: endereco(a.url), titulo: '', mao: true, por: ctx.nome, em: ctx.agora };
      return { aviso: '' };
    },
  };
  return { normalizar, OPS, guardarLeitura, guardarConcorrente, LIXO: { concorrente: 'concorrentes' } };
};
