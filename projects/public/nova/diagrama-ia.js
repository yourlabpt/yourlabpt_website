/**
 * O diagrama que a IA propõe: do que ela respondeu para o desenho que o quadro sabe mostrar.
 *
 * A IA só diz o que existe e o que se liga, em palavras simples. Onde fica cada caixa, que forma tem e se o
 * ficheiro está certo é daqui: assim não há desenhos que não abrem. Cada caixa diz de que linhas do pedido
 * veio (`vem`); a que não vem de nenhuma fica marcada, para uma pessoa a confirmar.
 *
 * Puro: o mesmo no browser, no servidor e nos testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('./sequencia'));
  else root.DiagramaIA = build(root.Sequencia);
}(typeof self !== 'undefined' ? self : this, (SQ) => {
  const lista = (v) => (Array.isArray(v) ? v : []);
  const linha = (v, max = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().replace(/\.$/, '').slice(0, max);
  const chaveDe = (v) => linha(v, 60).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const MAX = { partes: 18, ligacoes: 40, campos: 14 };
  const TIPOS = {
    passos: { archify: 'workflow', partes: ['passo', 'escolha', 'fim'], ligacoes: [] },
    conversa: { archify: 'sequence', partes: ['pessoa', 'ecra', 'servico', 'base', 'externo'], ligacoes: ['pede', 'responde', 'avisa'] },
    partes: { archify: 'architecture', partes: ['pessoa', 'ecra', 'servico', 'base', 'externo'], ligacoes: [] },
    estados: { archify: 'lifecycle', partes: ['inicio', 'meio', 'fim', 'falha'], ligacoes: [] },
    dados: { archify: 'erd', partes: ['tabela'], ligacoes: ['um-um', 'um-muitos', 'muitos-muitos'] },
  };
  const FORMA = { pessoa: 'external', ecra: 'frontend', servico: 'backend', base: 'database', externo: 'cloud', passo: 'backend', escolha: 'security', fim: 'external', inicio: 'start', meio: 'active', falha: 'failure' };

  /** A resposta da IA, só com o que faz sentido. `refs`: as referências que o pedido trazia. */
  function ler(answer, tipo, refs = new Map()) {
    const T = TIPOS[tipo] || TIPOS.passos;
    const porChave = new Map(); const porNome = new Map(); const partes = [];
    const vemDe = (v) => [...new Set(lista(v).map((r) => String(r).replace(/[[\]\s]/g, '').toUpperCase()).filter((r) => refs.has(r)))].slice(0, 8);
    const crus = lista(answer?.partes);
    for (const x of crus) {
      const nome = linha(x?.nome, 60);
      if (!nome || partes.length >= MAX.partes) continue;
      const dita = linha(x?.chave, 60) || nome;
      if (porNome.has(nome.toLowerCase()) && tipo !== 'passos') { porChave.set(dita, porNome.get(nome.toLowerCase())); continue; }
      let id = chaveDe(nome) || `p${partes.length + 1}`;
      while (partes.some((p) => p.id === id)) id = `${id}-2`;
      const p = { id, nome, faz: linha(x?.faz, 90), tipo: T.partes.includes(x?.tipo) ? x.tipo : T.partes[tipo === 'conversa' || tipo === 'partes' ? 2 : tipo === 'estados' ? 1 : 0], vem: vemDe(x?.vem) };
      if (tipo === 'passos') p.quem = linha(x?.quem, 40) || 'Quem usa';
      if (tipo === 'dados') p.campos = lista(x?.campos).map((c) => ({ nome: linha(c?.nome, 40), tipo: linha(c?.tipo, 24) || 'texto', chave: ['pk', 'fk'].includes(c?.chave) ? c.chave : '' })).filter((c) => c.nome).slice(0, MAX.campos);
      partes.push(p); porChave.set(dita, id); porNome.set(nome.toLowerCase(), id);
    }
    const id = (v) => porChave.get(linha(v, 60)) || porNome.get(linha(v, 60).toLowerCase()) || '';
    const vistas = new Set();
    const cruas = lista(answer?.ligacoes);
    const ligacoes = cruas.map((l) => ({ de: id(l?.de), para: id(l?.para), diz: linha(l?.diz, 80), tipo: T.ligacoes.includes(l?.tipo) ? l.tipo : T.ligacoes[tipo === 'dados' ? 1 : 0] || '' }))
      // Numa conversa a mesma parte pode pedir a mesma coisa duas vezes; nos outros, uma seta chega.
      .filter((l) => l.de && l.para && (tipo === 'conversa' || (l.de !== l.para || tipo === 'estados') && !vistas.has(`${l.de}>${l.para}>${l.diz}`) && vistas.add(`${l.de}>${l.para}>${l.diz}`))).slice(0, MAX.ligacoes);
    const falta = lista(answer?.falta).map((d) => String(d ?? '').replace(/\s+/g, ' ').trim().slice(0, 260)).filter((d) => d.endsWith('?')).slice(0, 5);
    return { tipo, titulo: linha(answer?.titulo, 80) || 'Diagrama', diz: String(answer?.diz ?? '').replace(/\s+/g, ' ').trim().slice(0, 400), partes, ligacoes, falta, deitadas: crus.length - partes.length + cruas.length - ligacoes.length };
  }

  /** O que ainda não está certo, em palavras que a IA e uma pessoa lêem. */
  function problemas(d) {
    const p = [];
    if (d.partes.length < 2) return ['Tem de ter pelo menos duas caixas.'];
    if (!d.ligacoes.length) p.push('Nada está ligado: diga quem se liga a quem.');
    const soltas = d.partes.filter((x) => !d.ligacoes.some((l) => l.de === x.id || l.para === x.id));
    if (d.ligacoes.length) for (const x of soltas) p.push(`«${x.nome}» não está ligada a nada.`);
    const sem = d.partes.filter((x) => !x.vem.length);
    if (sem.length > d.partes.length / 3) p.push(`Não diz de que linhas do pedido vêm: ${sem.map((x) => `«${x.nome}»`).join(', ')}. Ponha em «vem» as referências, ou tire a caixa.`);
    if (d.tipo === 'passos') {
      for (const x of d.partes.filter((y) => y.tipo === 'escolha')) if (d.ligacoes.filter((l) => l.de === x.id).length < 2) p.push(`«${x.nome}» é uma escolha, e só tem uma saída.`);
    }
    if (d.tipo === 'conversa' && d.ligacoes[0]?.tipo === 'responde') p.push('Começa por uma resposta, sem ninguém ter pedido nada.');
    return p;
  }

  /** Em que coluna fica cada caixa: a seguir à última de que depende. Uma seta para trás não conta. */
  function colunas(partes, ligacoes) {
    const ordem = new Map(partes.map((p, i) => [p.id, i]));
    const saem = new Map(partes.map((p) => [p.id, ligacoes.filter((l) => l.de === p.id && l.para !== p.id).map((l) => l.para)]));
    const estado = new Map(); const tras = new Set();
    const ir = (id) => { estado.set(id, 1); for (const x of saem.get(id)) { if (estado.get(x) === 1) tras.add(`${id}>${x}`); else if (!estado.has(x)) ir(x); } estado.set(id, 2); };
    for (const p of [...partes].sort((a, b) => Number(ligacoes.some((l) => l.para === a.id)) - Number(ligacoes.some((l) => l.para === b.id)) || ordem.get(a.id) - ordem.get(b.id))) if (!estado.has(p.id)) ir(p.id);
    const col = new Map(partes.map((p) => [p.id, 0]));
    for (let n = 0; n < partes.length; n += 1) for (const l of ligacoes) if (l.de !== l.para && !tras.has(`${l.de}>${l.para}`)) col.set(l.para, Math.max(col.get(l.para), col.get(l.de) + 1));
    return col;
  }

  /** Só uma conversa: a sequência que as páginas guardam e deixam mudar (sequencia.js). */
  const paraSequencia = (d, { blocos = {} } = {}) => SQ.normalizar({
    partes: d.partes.map((p) => ({ id: p.id, nome: p.nome, tipo: p.tipo, bloco: blocos[p.id] || '' })),
    passos: d.ligacoes.map((l, i) => ({ id: `m${i + 1}`, t: 'msg', de: l.de, para: l.para, texto: l.diz || 'Pede', como: l.tipo, leva: '' })),
  });

  /** O ficheiro do diagrama. `nomes`: o que é cada referência; `ficheiros`: o código que ela traz. */
  function paraArchify(d, { nomes = new Map(), ficheiros = {} } = {}) {
    const T = TIPOS[d.tipo];
    const fontes = (p) => { const l = [...new Set(p.vem.flatMap((r) => lista(ficheiros[r])))].slice(0, 3); return l.length ? { sources: l.map((path) => ({ path, label: 'código' })) } : {}; };
    // De onde veio cada caixa fica com o desenho: daqui a um mês ainda se sabe.
    const vem = Object.fromEntries(d.partes.map((p) => [p.id, p.vem.map((r) => nomes.get(r) || r)]));
    const meta = { title: d.titulo, output: 'diagrama.html', locale: 'pt-PT', quality_profile: 'standard', canvas: { vem } };
    const base = { schema_version: { passos: 2, estados: 3 }[d.tipo] || 1, diagram_type: T.archify, meta };
    if (d.tipo === 'conversa') { const f = SQ.paraFicheiro(paraSequencia(d), d.titulo); f.meta.canvas = { ...(f.meta.canvas || {}), vem }; return f; }
    if (d.tipo === 'passos') {
      const quem = [...new Set(d.partes.map((p) => p.quem))].slice(0, 8);
      const col = colunas(d.partes, d.ligacoes);
      // Duas caixas no mesmo sítio tapavam-se: a segunda passa à coluna seguinte.
      const cheio = new Set();
      const nodes = [...d.partes].sort((a, b) => col.get(a.id) - col.get(b.id)).map((p) => { const lane = `r${Math.max(0, quem.indexOf(p.quem)) + 1}`; let c = col.get(p.id); while (cheio.has(`${lane}:${c}`)) c += 1; cheio.add(`${lane}:${c}`); return { id: p.id, lane, col: c, type: FORMA[p.tipo], label: p.nome, ...(p.faz ? { sublabel: p.faz } : {}), ...fontes(p) }; });
      return { ...base, lanes: quem.map((nome, i) => ({ id: `r${i + 1}`, label: nome })), nodes, edges: d.ligacoes.map((l) => ({ from: l.de, to: l.para, ...(l.diz ? { label: l.diz } : {}) })) };
    }
    if (d.tipo === 'partes') return { ...base, layout: { mode: 'auto' }, components: d.partes.map((p) => ({ id: p.id, type: FORMA[p.tipo], label: p.nome, ...(p.faz ? { sublabel: p.faz } : {}), ...fontes(p) })), connections: d.ligacoes.map((l) => ({ from: l.de, to: l.para, ...(l.diz ? { label: l.diz } : {}) })) };
    if (d.tipo === 'estados') {
      const col = colunas(d.partes, d.ligacoes);
      const caminho = [...d.partes].filter((p) => p.tipo !== 'falha').sort((a, b) => col.get(a.id) - col.get(b.id)).filter((p, i, l) => i === 0 || col.get(p.id) > col.get(l[i - 1].id)).map((p) => p.id);
      return { ...base, mainPath: caminho.length > 1 ? caminho : d.partes.slice(0, 2).map((p) => p.id), states: d.partes.map((p) => ({ id: p.id, type: p.tipo === 'fim' ? 'success' : FORMA[p.tipo], label: p.nome, ...(p.faz ? { sublabel: p.faz } : {}), ...fontes(p) })), transitions: d.ligacoes.map((l) => ({ from: l.de, to: l.para, label: l.diz || 'passa a' })) };
    }
    const porLinha = Math.max(2, Math.ceil(Math.sqrt(d.partes.length)));
    const CARD = { 'um-um': ['one', 'one'], 'um-muitos': ['one', 'many'], 'muitos-muitos': ['many', 'many'] };
    return { ...base, layout: { mode: 'grid' }, entities: d.partes.map((p, i) => ({ id: p.id, label: p.nome, row: Math.floor(i / porLinha), col: i % porLinha, attributes: (p.campos?.length ? p.campos : [{ nome: 'id', tipo: 'texto', chave: 'pk' }]).map((c) => ({ name: c.nome, type: c.tipo, ...(c.chave === 'pk' ? { key: 'pk' } : {}) })), ...fontes(p) })), relationships: d.ligacoes.map((l) => { const [a, b] = CARD[l.tipo]; return { from: l.de, to: l.para, fromCardinality: a, toCardinality: b, ...(l.diz ? { label: l.diz } : {}) }; }) };
  }
  return { TIPOS, MAX, ler, problemas, colunas, paraSequencia, paraArchify, chaveDe };
}));
