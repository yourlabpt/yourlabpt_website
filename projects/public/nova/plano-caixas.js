/**
 * As caixas que um plano já traz escritas: «R4 A aula acontece…», «P7 (M1). Publica…». Um plano que já tem
 * códigos não se resume: cada um tem de aparecer no caderno, com o código e as palavras dele. Aqui lêem-se
 * os códigos sem IA, diz-se a que folha pertence cada família, e o que falta. É por aqui que nenhuma se perde.
 * Puro: o mesmo no browser, no servidor e nos testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.PlanoCaixas = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const liso = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const LINHA = /^\s*(?:[-*•]\s+)?(?:\*\*)?([A-Z])(\d{1,3})(?:\*\*)?(?=$|[\s.:)(,·-])[\s.:)·-]*(.*)$/;
  /** «R3 R4 · S1 a S9»: uma lista de códigos fala deles, não é nenhum deles. */
  const soCodigos = (t) => /^[A-Z]\d{1,3}\b/.test(t) || /^(?:a|e|ou|até)\s+[A-Z]?\d{1,3}\b/.test(t);
  const titulo = (l) => { const t = l.trim().replace(/^#+\s*|\*\*/g, ''); return t && t.length <= 160 && !/[.;,]$/.test(t) ? t : ''; };

  /**
   * As entradas, pela ordem do plano: código, o texto dela, e a secção em que está. Uma família são três ou mais
   * códigos da mesma letra: menos do que isso é uma referência solta («ver o M1»).
   */
  function ler(plano) {
    const linhas = String(plano || '').split(/\r?\n/);
    const entradas = [];
    let secao = '';
    let vazia = true;
    let agora = null;
    for (const l of linhas) {
      const m = l.match(LINHA);
      if (m && !soCodigos(m[3])) {
        agora = { codigo: `${m[1]}${Number(m[2])}`, letra: m[1], n: Number(m[2]), corpo: m[3].trim(), secao };
        entradas.push(agora);
      } else if (!l.trim()) agora = agora && !agora.corpo ? agora : null;
      else if (vazia && titulo(l) && (/^#/.test(l.trim()) || !agora)) { secao = titulo(l); agora = null; } else if (agora) agora.corpo = `${agora.corpo} ${l.trim()}`.trim();
      vazia = !l.trim();
    }
    // O mesmo código duas vezes (a lista e um resumo dela): fica o que diz mais.
    const por = new Map();
    for (const e of entradas) if (e.corpo && (!por.has(e.codigo) || por.get(e.codigo).corpo.length < e.corpo.length)) por.set(e.codigo, { ...e, secao: por.get(e.codigo)?.secao || e.secao });
    const l = [...por.values()];
    const conta = {};
    for (const e of l) conta[e.letra] = (conta[e.letra] || 0) + 1;
    return l.filter((e) => conta[e.letra] >= 3).map((e) => ({ ...e, proposta: /\(\s*propost[ao]\b|^propost[ao]\b/i.test(e.corpo) }));
  }

  /** Que folha é a de cada secção, pelas palavras dela. A ordem conta: «quando corre mal» vem antes de «casos». */
  const FOLHA = [
    ['falhas', /corre(r)? mal|falhas?\b|imprevist/], ['choques', /encaixa|contradi|nao bate|choca|conflit/], ['acessos', /quem ve|acessos?\b|permiss/], ['guarda', /se guarda|dados pessoais|retenc/],
    ['numeros', /numeros|valores que/], ['versao', /so vale|primeira versao|decisoes do mvp|no teste\b|desta versao/], ['regras', /regras? do negocio|^regras\b|as regras/], ['casos', /casos? de uso|historias/],
    ['medidas', /correu bem|sucesso|medidas|metricas|indicadores/], ['depois', /depois d|mais tarde|futuro|adiad/], ['marcos', /marcos|fases|etapas/], ['abertas', /em aberto|por decidir|decisoes/],
    ['perguntas', /pergunta|questoes/], ['ferramentas', /ferramenta|fornecedor/], ['estados', /estados?\b/], ['percurso', /percurso|jornada/], ['volta', /a volta|envolvid|partes interessadas/],
  ];
  const folhaDaSecao = (s) => { const t = liso(s); return t ? FOLHA.find(([, r]) => r.test(t))?.[0] || '' : ''; };
  /**
   * A folha de cada letra. Primeiro pela secção onde está; sem secção que se perceba, pela folha onde a IA pôs as
   * primeiras. `caixas`: as que já estão no caderno. `postas`: o que uma pessoa disse, e manda.
   */
  function familias(entradas, caixas = [], postas = {}) {
    const f = {};
    for (const e of entradas) f[e.letra] = f[e.letra] || { letra: e.letra, entradas: [], folha: '' };
    for (const e of entradas) f[e.letra].entradas.push(e);
    for (const x of Object.values(f)) {
      const votos = {};
      for (const e of x.entradas) { const k = folhaDaSecao(e.secao); if (k) votos[k] = (votos[k] || 0) + 1; }
      if (!Object.keys(votos).length) for (const c of caixas) if (x.entradas.some((e) => e.codigo === c.noPlano || (e.codigo === c.codigo && parecido(e.corpo, c.titulo) >= 0.6))) votos[c.folha] = (votos[c.folha] || 0) + 1;
      x.folha = postas[x.letra] || Object.entries(votos).sort((a, b) => b[1] - a[1])[0]?.[0] || '';
    }
    return Object.values(f);
  }

  // ---- as palavras do plano ------------------------------------------------------------------------
  const LIGA = new Set('que com por para dos das uma uns umas nos nas pelo pela pelos pelas ele ela eles elas seu sua seus suas isto isso este esta esse essa aos mais sem mas nao ser esta sao tem ter foi quando feito'.split(' '));
  const raiz = (p) => (/\d/.test(p) ? p : p.slice(0, 5));
  const palavras = (t) => liso(t).split(' ').filter((p) => (p.length > 2 || /\d/.test(p)) && !LIGA.has(p));
  /** Que parte do que se escreveu está mesmo no texto de onde diz que veio: 1 é tudo. */
  function parecido(fonte, escrito) {
    const l = palavras(escrito);
    if (!l.length) return liso(escrito) && liso(fonte).includes(liso(escrito)) ? 1 : l.length ? 0 : liso(escrito) ? 0 : 1;
    const ha = new Set(palavras(fonte).map(raiz));
    return l.filter((p) => ha.has(raiz(p))).length / l.length;
  }
  // ---- uma entrada, nos campos da folha dela --------------------------------------------------------------
  const frase = (t) => String(t || '').replace(/\s+/g, ' ').trim().replace(/[.;,]$/, '');
  const separa = (t, r = /\s*;\s*/) => frase(t).split(r).map(frase).filter(Boolean);
  /** «DONO DO TERRENO» lê-se «Dono do terreno». */
  const calmo = (t) => { const x = frase(t); const y = x === x.toUpperCase() ? x.toLowerCase() : x; return y.charAt(0).toUpperCase() + y.slice(1); };
  /** De quem são os casos: diz-se no nome da secção, ou entre parênteses. */
  function pessoaDaSecao(s) {
    const p = String(s || '').match(/\(\s*quem:\s*([^)]+)\)/i);
    if (p) return calmo(p[1]);
    const m = String(s || '').replace(/\([^)]*\)/g, '').match(/casos? de uso\s+(?:d[oae]s?|n[oa]s?)\s+(.+)$/i);
    return m && !/^neg[oó]cio$/i.test(m[1].trim()) ? calmo(m[1]) : '';
  }
  /** Tira um pedaço marcado («Feito quando …», «Tem de: …») e devolve o que lá está; o resto fica. */
  const MARCAS = 'uma parte:|a outra:|sa[ií]das:|feito quando|e se\\b|pronto quando|de quem:|no plano:|tem de:|n[aã]o pode:|decide:|quem decide:|op[cç][oõ]es:|o que pesa:|quem sabe:';
  function tirar(estado, marca) {
    const m = estado.t.match(new RegExp(`(^|[.;?!:]\\s+|\\s)(?:${marca})\\s*([\\s\\S]*?)(?=(?:[.;?!]\\s+)(?:${MARCAS})|$)`, 'i'));
    if (!m) return '';
    estado.t = `${estado.t.slice(0, m.index)}${m[1].trim() ? `${m[1].trim()} ` : ' '}${estado.t.slice(m.index + m[0].length)}`.trim();
    return frase(m[2]);
  }
  /**
   * As palavras do plano nos campos da caixa, sem mudar nenhuma. `sobra`: o que não se soube onde pôr; se houver,
   * vale a pena a IA arrumar. `limpa`: a entrada é uma só coisa (num PDF em colunas vêm três misturadas).
   */
  function emCampos(folha, e) {
    const c = { codigo: e.codigo, folha };
    const limpa = e.corpo.length <= 700 && !new RegExp(`(^|\\s)${e.letra}\\d{1,3}(\\s|$)`).test(e.corpo.slice(0, 160)) && !/\)\s*\(.*\)\s*\(/.test(e.corpo);
    const inicio = e.corpo.match(/^\(([^)]{1,60})\)\s*[:.]?\s*/);
    const st = { t: inicio ? e.corpo.slice(inicio[0].length) : e.corpo };
    const ref = inicio ? inicio[1] : '';
    const quemMuda = String(e.secao || '').match(/\(\s*quem (?:a |as )?pode mudar:\s*([^)]+)\)/i);
    if (folha === 'regras') return { ...c, titulo: st.t.replace(/\s+/g, ' ').trim().replace(/\.$/, ''), ref, opcoes: quemMuda ? separa(quemMuda[1], /\s*,\s*/) : [], sobra: '', limpa };
    if (folha === 'casos') { c.feito = tirar(st, 'feito quando'); const s = st.t.match(/(?:^|[.\s])e se\s+([^?]*)\?/i); if (s) { c.ese = `${frase(s[1])}?`; st.t = st.t.replace(s[0], ' ').trim(); } c.quem = pessoaDaSecao(e.secao); }
    if (folha === 'choques') { c.opcoes = separa(tirar(st, 'sa[ií]das:')); c.contra = tirar(st, 'a outra:'); c.texto = tirar(st, 'uma parte:'); }
    if (folha === 'guarda') { c.quem = tirar(st, 'de quem:'); }
    if (folha === 'marcos') c.feito = tirar(st, 'pronto quando');
    if (folha === 'ferramentas') { c.contra = tirar(st, 'n[aã]o pode:'); c.texto = tirar(st, 'tem de:'); }
    if (folha === 'abertas') { c.pesa = tirar(st, 'o que pesa:'); c.opcoes = separa(tirar(st, 'op[cç][oõ]es:')); c.dono = tirar(st, '(?:quem )?decide:'); }
    if (folha === 'perguntas') c.dono = tirar(st, 'quem sabe:');
    if (folha === 'numeros') { const p = tirar(st, 'no plano:'); c.plano = p ? [p] : []; st.t = st.t.replace(/\.?\s*O plano n[aã]o diz\.?\s*$/i, ''); }
    // O nome: até ao ponto, ou até aos dois pontos quando o que se segue é o que ela diz.
    let nome = ''; let resto = '';
    const [q] = st.t.match(/^[^.?]{3,280}\?/) || [''];
    if (q) { nome = q; resto = st.t.slice(q.length); } else {
      const i = folha === 'guarda' ? st.t.search(/\.(\s|$)/) : st.t.search(/[.:](\s|$)/);
      nome = i < 0 ? st.t : st.t.slice(0, i); resto = i < 0 ? '' : st.t.slice(i + 1);
    }
    const r = nome.match(/\s*\(([^)]{1,60})\)\s*$/);
    c.ref = ref || (r ? r[1] : '');
    c.titulo = frase(r ? nome.slice(0, r.index) : nome);
    resto = frase(resto);
    if (['falhas', 'marcos'].includes(folha)) { c.opcoes = separa(resto); resto = ''; }
    if (folha === 'numeros') { c.opcoes = separa(resto, /\s*[,;]\s+/); for (const p of c.plano) if (!c.opcoes.includes(p)) c.opcoes.push(p); resto = ''; }
    if (['versao', 'medidas', 'guarda', 'volta'].includes(folha)) { c.texto = resto; resto = ''; }
    if (folha === 'ferramentas' && r) { c.pede = r[1]; c.ref = ref; }
    return { ...c, sobra: resto, limpa: limpa && Boolean(c.titulo) };
  }
  /** O que se perdia se a IA não respondesse: a caixa com tudo o que o plano diz, mesmo sem saber onde fica cada pedaço. */
  const inteira = (folha, e) => { const { sobra, limpa, ...c } = emCampos(folha, e); return { ...c, texto: [c.texto, sobra].filter(Boolean).join('. ') }; };
  /**
   * Uma caixa que a IA arrumou a partir de uma entrada: o que lá não está escrito sai. Uma razão que o plano não
   * dá não se inventa: fica por dizer.
   */
  function soOQueDiz(c, fonte, { min = 0.6, campos = ['texto', 'contra', 'feito', 'ese', 'passa', 'pesa', 'opcoes', 'plano'] } = {}) {
    const fora = [];
    const r = { ...c };
    for (const k of campos) if (typeof r[k] === 'string' && r[k] && parecido(fonte, r[k]) < min) { fora.push(k); r[k] = ''; }
    for (const k of campos) if (Array.isArray(r[k])) { const l = r[k].filter((o) => parecido(fonte, o) >= min); if (l.length < r[k].length) fora.push(k); r[k] = l; }
    return { caixa: r, fora };
  }

  /**
   * As entradas que o caderno já tem: as que trouxe, e as que alguém escreveu à mão com as mesmas palavras, com
   * este código ou com outro. As que alguém apagou contam como vistas: não voltam sozinhas.
   */
  function jaLa(familia, c) {
    const ha = new Set([...c.caixas.map((x) => x.noPlano).filter(Boolean), ...(c.tiradas || [])]);
    const livres = c.caixas.filter((x) => !x.noPlano && x.folha === familia.folha);
    for (const e of familia.entradas) if (!ha.has(e.codigo) && livres.some((x) => parecido(e.corpo, x.titulo) >= (x.codigo === e.codigo ? 0.6 : 0.9) && (x.codigo === e.codigo || parecido(x.titulo, inteira(familia.folha, e).titulo) >= 0.9))) ha.add(e.codigo);
    return ha;
  }
  const familiasDe = (c) => familias(ler(c.plano?.texto), c.caixas, c.folhasDe);
  /** O que o plano traz para uma folha, e o que falta no caderno `c`. */
  function daFolha(c, folha) {
    const f = familiasDe(c).filter((x) => x.folha === folha);
    return { traz: f.flatMap((x) => x.entradas), faltam: f.flatMap((x) => { const ha = jaLa(x, c); return x.entradas.filter((e) => !ha.has(e.codigo)); }) };
  }
  /** O caderno inteiro: quantas o plano traz com código, as que faltam, e as famílias que não se sabe de que folha são. */
  function conferir(c) {
    const out = { traz: 0, faltam: [], semFolha: [], folhas: {} };
    for (const x of familiasDe(c)) {
      if (!x.folha) { out.semFolha.push({ letra: x.letra, quantas: x.entradas.length, secao: x.entradas[0].secao, codigos: x.entradas.map((e) => e.codigo) }); continue; }
      const ha = jaLa(x, c);
      const f = out.folhas[x.folha] = out.folhas[x.folha] || { traz: 0, faltam: [] };
      for (const e of x.entradas) { f.traz += 1; out.traz += 1; if (!ha.has(e.codigo)) { f.faltam.push(e.codigo); out.faltam.push(e.codigo); } }
    }
    return out;
  }
  return { ler, familias, folhaDaSecao, parecido, emCampos, inteira, soOQueDiz, daFolha, conferir };
}));
