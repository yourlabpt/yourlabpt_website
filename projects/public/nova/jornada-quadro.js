/**
 * Uma jornada no quadro de diagramas, e de volta: uma raia por pessoa ou sistema, os passos por
 * ordem, as ligações entre eles. Puro: o mesmo no browser, no servidor (lib/nova-registos.js) e nos
 * testes. O desenho é o que se guarda; `passos` («Quem: o que faz») lê-se dele, e é o que o canvas,
 * a IA e os requisitos continuam a ler.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.JornadaQuadro = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const TIPOS = [['faz', 'Alguém faz'], ['responde', 'O sistema responde'], ['decide', 'Escolha'], ['espera', 'Espera'], ['custa', 'Onde custa'], ['fim', 'Conseguiu']];
  const MAX = { raias: 10, passos: 40, ligacoes: 80, colunas: 40 };
  const texto = (v, max) => String(v === null || v === undefined ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
  const lista = (v) => (Array.isArray(v) ? v : []);
  const chave = (v) => texto(v, 200).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const ID = /^[\w-]{1,80}$/;

  /** O que se guarda, na sua forma. O que não encaixa sai: um passo sem raia, uma ligação sem ponta. */
  function normalizar(d) {
    if (!d || typeof d !== 'object') return null;
    const raias = lista(d.raias).filter((r) => ID.test(r?.id || '')).slice(0, MAX.raias).map((r) => ({ id: r.id, nome: texto(r.nome, 80) || 'Sem nome' }));
    if (!raias.length) return null;
    const vistos = new Set();
    const passos = lista(d.passos).filter((p) => ID.test(p?.id || '') && raias.some((r) => r.id === p.raia) && !vistos.has(p.id) && vistos.add(p.id)).slice(0, MAX.passos).map((p) => ({
      id: p.id, raia: p.raia, col: Math.max(0, Math.min(MAX.colunas - 1, Math.round(Number(p.col) || 0))), tipo: TIPOS.some(([k]) => k === p.tipo) ? p.tipo : 'faz', nome: texto(p.nome, 200) || 'Sem nome', nota: texto(p.nota, 300), bloco: texto(p.bloco, 60),
      requisitos: [...new Set(lista(p.requisitos).map((x) => texto(x, 120)).filter(Boolean))].slice(0, 12),
    }));
    const ids = new Set(passos.map((p) => p.id));
    const ligacoes = lista(d.ligacoes).filter((l) => l && l.de !== l.para && ids.has(l.de) && ids.has(l.para)).slice(0, MAX.ligacoes).map((l) => ({ de: l.de, para: l.para, frase: texto(l.frase, 120), linha: ['emphasis', 'dashed', 'security'].includes(l.linha) ? l.linha : '' }));
    return { raias, passos, ligacoes };
  }

  /** «Quem: o que faz». Sem os dois pontos, o passo é de quem faz a jornada. */
  const lerPasso = (p) => { const m = String(p).match(/^([^:]{2,40}):\s*(.+)$/); return m ? { quem: m[1].trim(), faz: m[2] } : { quem: '', faz: String(p) }; };

  /** Uma jornada escrita em linhas, já desenhada: uma raia por quem aparece, um passo por coluna. */
  function deTexto({ quem = '', passos = [] } = {}, nossos = []) {
    const raias = [];
    const nosso = new Set(['o sistema', 'a aplicacao', 'a plataforma', ...nossos.map(chave)]);
    const raia = (nome) => {
      const ha = raias.find((r) => chave(r.nome) === chave(nome));
      if (ha) return ha.id;
      // A última raia recebe quem já não cabe, e o passo continua a dizer quem é.
      if (raias.length === MAX.raias) return raias[MAX.raias - 1].id;
      raias.push({ id: `raia-${raias.length + 1}`, nome });
      return raias[raias.length - 1].id;
    };
    raia(quem || 'Quem usa');
    const feitos = lista(passos).slice(0, MAX.passos).map((p, i) => {
      const x = lerPasso(p);
      const nome = x.quem || quem || 'Quem usa';
      return { id: `passo-${i + 1}`, raia: raia(nome), col: i, tipo: nosso.has(chave(nome)) ? 'responde' : 'faz', nome: x.faz };
    });
    return normalizar({ raias, passos: feitos, ligacoes: feitos.slice(1).map((p, i) => ({ de: feitos[i].id, para: p.id })) });
  }
  const desenhoDe = (j, nossos) => j.desenho || deTexto(j, nossos);

  /** Os passos em linhas, da esquerda para a direita e de cima para baixo: como se lê o quadro. */
  function passosDe(d) {
    const altura = new Map(d.raias.map((r, i) => [r.id, i]));
    const nome = new Map(d.raias.map((r) => [r.id, r.nome]));
    return d.passos.map((p, i) => ({ p, i })).sort((a, b) => a.p.col - b.p.col || altura.get(a.p.raia) - altura.get(b.p.raia) || a.i - b.i).map(({ p }) => `${nome.get(p.raia).slice(0, 40)}: ${p.nome}`);
  }

  /** Uma jornada em texto, para a IA: os passos, e o que se soube de cada um (onde custa, o que se sente). */
  function resumo(j) {
    const custos = lista(j.desenho?.passos).filter((p) => p.tipo === 'custa' || p.nota).map((p) => `${p.nome}${p.nota ? ` (${p.nota})` : ''}${p.tipo === 'custa' ? ', é onde custa' : ''}`);
    return [`${j.quem}: ${j.titulo}.`, `${j.passos.join('. ')}.`, custos.length && `O que se sabe de quem a vive: ${custos.join('; ')}.`, j.falha && `Se correr mal: ${j.falha}`].filter(Boolean).join(' ');
  }

  function paraQuadro(d, titulo = '') {
    const requisitos = Object.fromEntries(d.passos.filter((p) => p.requisitos?.length).map((p) => [p.id, p.requisitos]));
    return {
      diagram_type: 'workflow',
      meta: { title: titulo || 'Jornada', canvas: { columns: MAX.colunas, ...(Object.keys(requisitos).length ? { requirements: requisitos } : {}) } },
      lanes: d.raias.map((r) => ({ id: r.id, label: r.nome })),
      nodes: d.passos.map((p) => ({ id: p.id, lane: p.raia, col: p.col, type: p.tipo, label: p.nome, ...(p.nota ? { sublabel: p.nota } : {}), ...(p.bloco ? { bloco: p.bloco } : {}) })),
      edges: d.ligacoes.map((l) => ({ from: l.de, to: l.para, ...(l.frase ? { label: l.frase } : {}), ...(l.linha ? { variant: l.linha } : {}) })),
    };
  }

  /** O que está no quadro, na forma em que se guarda. */
  function deQuadro(t) {
    const d = typeof t === 'string' ? JSON.parse(t) : t;
    const requisitos = d.meta?.canvas?.requirements || {};
    return {
      raias: lista(d.lanes).map((r) => ({ id: r.id, nome: r.label })),
      passos: lista(d.nodes).map((p) => ({ id: p.id, raia: p.lane, col: p.col, tipo: p.type, nome: p.label, nota: p.sublabel, bloco: p.bloco, requisitos: requisitos[p.id] })),
      ligacoes: lista(d.edges).map((l) => ({ de: l.from, para: l.to, frase: l.label, linha: l.variant })),
    };
  }

  /** O que falta pensar, uma coisa de cada vez, pela ordem em que se pensa numa pessoa. */
  function dica(d, { falha = '' } = {}) {
    if (!d.passos.length) return 'O que faz esta pessoa primeiro? Toque duas vezes na raia dela.';
    const sozinha = d.raias.find((r) => !d.passos.some((p) => p.raia === r.id));
    if (sozinha) return `«${sozinha.nome}» ainda não faz nada. Falta um passo, ou não entra nesta jornada?`;
    const solto = d.passos.length > 1 && d.passos.find((p) => !d.ligacoes.some((l) => l.de === p.id || l.para === p.id));
    if (solto) return `«${solto.nome}» está solto. O que acontece antes, e o que acontece depois?`;
    if (d.raias.length < 2) return 'Quem mais entra nisto? Quem atende, quem prepara, quem fica a saber.';
    if (!d.passos.some((p) => p.tipo === 'custa')) return 'Onde é que isto custa hoje? Marque um passo como «Onde custa»: é aí que a aplicação pode ajudar.';
    if (!d.passos.some((p) => p.tipo === 'fim')) return 'Como sabe esta pessoa que conseguiu? Termine com um passo «Conseguiu».';
    const escolha = d.passos.find((p) => p.tipo === 'decide' && d.ligacoes.filter((l) => l.de === p.id).length < 2);
    if (escolha) return `«${escolha.nome}» é uma escolha, e só tem uma saída. O que acontece na outra?`;
    if (!falha && !d.passos.some((p) => p.tipo === 'decide')) return 'E se correr mal? Junte uma escolha com dois caminhos, ou diga-o em «Mudar o objectivo».';
    const semBloco = d.passos.find((p) => p.tipo === 'responde' && !p.bloco);
    if (semBloco) return `Que parte da aplicação faz «${semBloco.nome}»? Escolha-a ao lado.`;
    const semReq = d.passos.find((p) => p.tipo === 'responde' && !p.requisitos.length);
    if (semReq) return `«${semReq.nome}» ainda não é um requisito. Crie-o a partir do passo.`;
    return 'A jornada está de pé. Leia-a em voz alta a quem a vive, e aprove-a.';
  }

  return { TIPOS, MAX, normalizar, deTexto, desenhoDe, passosDe, paraQuadro, deQuadro, lerPasso, resumo, dica };
}));
