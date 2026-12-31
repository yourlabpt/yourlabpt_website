/**
 * Os caminhos: para cada actor, uma pessoa ou não, por onde se anda e em que se toca. Cada linha é um clique, de um ecrã
 * para outro ou dentro do mesmo. Os cliques vêm dos ecrãs do plano do código (public/nova/plano-codigo.js), que se lêem do
 * repositório e dos desenhos: não há uma segunda cópia. Uma jornada é um destes caminhos, com um objectivo; se o ecrã
 * mudar, sabe-se que o caminho se partiu.
 *
 * Um actor que não é uma pessoa (um serviço de fora, um relógio) não vê ecrãs: o mapa dele são os passos das jornadas dele.
 *
 * Puro: o mesmo no browser, no servidor e nos testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.Caminhos = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const lista = (v) => (Array.isArray(v) ? v : []);
  const texto = (v, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const liso = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const MAX = { cliques: 20, bom: 3, muito: 5 };

  // ---- quem anda --------------------------------------------------------------------------------------------------
  /** «Os alunos», «Aluno» e «o aluno» são o mesmo. */
  const chaveActor = (t) => liso(t).replace(/^(o|a|os|as|um|uma) /, '').split(' ').map((p) => (p.length > 4 ? p.replace(/([rz])es$/, '$1').replace(/s$/, '') : p)).join(' ');
  const TODOS = /^(todo|toda a gente|todo o mundo|qualquer|visitante|quem usa|quem entra|utilizador|publico|anonimo)/;
  const partes = (quem) => texto(quem).split(/\s*[,;/+]\s*|\s+(?:e|ou|and|or)\s+/i).map((x) => x.trim()).filter(Boolean);
  const NAO_PESSOA = /\b(sistema|servidor|aplicacao|app|api|webhook|relogio|cron|agendad\w*|automatic\w*|bot|robo|ia|agente|servico|stripe|google|meta|whatsapp|instagram|base de dados|pagamento|email)\b/;
  /** `fora`: os nomes dos serviços de fora e das partes nossas, que o Desenho já conhece. */
  function actores({ jornadas = [], ecras = [], pessoas = [], fora = [] } = {}) {
    const out = new Map();
    const ver = (nome, tipo = '') => {
      const k = chaveActor(nome);
      if (!k || TODOS.test(k)) return null;
      if (!out.has(k)) out.set(k, { chave: k, nome: texto(nome, 80), tipo: '', jornadas: 0, ecras: 0 });
      const a = out.get(k);
      if (tipo) a.tipo = tipo;
      return a;
    };
    for (const j of jornadas) { const a = ver(j.quem, j.actor); if (a) a.jornadas += 1; }
    for (const e of ecras) for (const p of partes(e.quem)) { const a = ver(p); if (a) a.ecras += 1; }
    for (const p of pessoas) { const a = ver(p, 'pessoa'); if (a && !a.nome) a.nome = p; }
    for (const p of fora) { const a = out.get(chaveActor(p)); if (a && !a.tipo) a.tipo = 'sistema'; else if (!a) ver(p, 'sistema'); }
    for (const a of out.values()) if (!a.tipo) a.tipo = NAO_PESSOA.test(a.chave) && !a.ecras ? 'sistema' : 'pessoa';
    const l = [...out.values()].sort((a, b) => Number(a.tipo === 'sistema') - Number(b.tipo === 'sistema') || b.ecras + b.jornadas * 3 - a.ecras - a.jornadas * 3);
    return l.length ? l : [{ chave: '', nome: 'Quem usa', tipo: 'pessoa', jornadas: 0, ecras: ecras.length }];
  }
  /** Um ecrã de que ninguém disse de quem é serve a todos. */
  const usa = (e, actor) => { const l = partes(e.quem).map(chaveActor); return !actor || !l.length || l.some((p) => p === actor || TODOS.test(p) || ` ${p} `.includes(` ${actor} `) || ` ${actor} `.includes(` ${p} `)); };

  // ---- em que se toca ------------------------------------------------------------------------------------------------
  const SEM = new Set(['para', 'como', 'uma', 'com', 'dos', 'das', 'que', 'por', 'pela', 'pelo', 'nova', 'novo', 'ecra', 'pagina', 'abrir', 'abre', 'ver', 'toca']);
  /** As palavras que contam, pelo princípio delas: «pagar» e «pagamento», «reserva» e «reservar». */
  const raizes = (t) => new Set(liso(t).split(' ').filter((p) => p.length > 2 && !SEM.has(p)).map((p) => p.slice(0, 4)));
  const parecido = (a, b) => { const [x, y] = [raizes(a), raizes(b)]; if (!x.size || !y.size) return 0; let n = 0; for (const p of x) if (y.has(p)) n += 1; return n / Math.min(x.size, y.size) * (0.7 + 0.3 * (n / Math.max(x.size, y.size))); };
  /** Tudo em que se toca num ecrã: o que se leu, o que alguém disse, e o que se faz sem sair dele. `para` vazio: fica-se no mesmo. */
  function cliquesDe(e, nomes = new Map()) {
    const out = lista(e.cliques).map((c) => ({ ...c }));
    const ha = new Set(out.map((c) => liso(c.em)));
    const soltas = lista(e.accoes).filter((a) => !ha.has(liso(a)));
    // Uma só saída e uma só coisa para fazer: é ela que leva lá.
    const unica = !out.length && lista(e.vai).length === 1 && soltas.length === 1;
    for (const para of lista(e.vai)) {
      if (out.some((c) => c.para === para)) continue;
      // «Reservar aula» num ecrã de onde se vai para «Reservar Aula»: é esse o botão.
      const boa = soltas.map((a) => [a, parecido(a, nomes.get(para) || '')]).filter(([, n]) => unica || n >= 0.7).sort((a, b) => b[1] - a[1])[0];
      if (boa) soltas.splice(soltas.indexOf(boa[0]), 1);
      out.push({ id: `v:${para}`, em: boa ? boa[0] : '', para, de: 'codigo' });
    }
    for (const a of soltas) out.push({ id: `a:${liso(a).slice(0, 50)}`, em: a, para: '', de: 'ecra' });
    return out;
  }

  // ---- o mapa de um actor ---------------------------------------------------------------------------------------------
  /** A quantos cliques fica cada sítio, e por onde se chega. */
  function medir(nos, inicios) {
    const de = new Map(nos.map((x) => [x.id, x]));
    const longe = new Map(inicios.map((id) => [id, 0])); const por = new Map();
    const fila = [...inicios];
    while (fila.length) { const x = de.get(fila.shift()); for (const c of x.cliques) if (c.para && de.has(c.para) && !longe.has(c.para)) { longe.set(c.para, longe.get(x.id) + 1); por.set(c.para, { ...c, de: x.id }); fila.push(c.para); } }
    return { longe, por };
  }
  const fechar = (nos, inicios, tipo) => { const m = medir(nos, inicios); return { tipo, nos, inicios, de: new Map(nos.map((x) => [x.id, x])), ...m }; };
  function mapaDeEcras(ecras, actor = '') {
    const nomes = new Map(ecras.map((e) => [e.id, e.nome]));
    const l = ecras.filter((e) => !e.cod?.saiu && usa(e, actor));
    const ids = new Set(l.map((e) => e.id));
    // Só se distingue o que está por fazer quando já há alguma coisa feita.
    const ha = ecras.some((e) => e.cod);
    const nos = l.map((e) => ({ id: e.id, codigo: e.codigo, nome: e.nome, tipo: e.tipo, planeado: ha && !e.cod, cliques: cliquesDe(e, nomes).filter((c) => !c.para || ids.has(c.para)) }));
    const chega = new Set(nos.flatMap((x) => x.cliques.map((c) => c.para).filter((p) => p && p !== x.id)));
    let inicios = nos.filter((x) => x.tipo === 'entrada');
    if (!inicios.length) inicios = l.filter((e) => e.caminho === '/');
    if (!inicios.length) inicios = nos.filter((x) => x.tipo === 'painel' && !chega.has(x.id));
    if (!inicios.length) inicios = nos.filter((x) => !chega.has(x.id) && x.cliques.some((c) => c.para)).slice(0, 4);
    if (!inicios.length) inicios = nos.slice(0, 1);
    const ids0 = inicios.map((x) => x.id);
    // De onde não se vê como se chega mas de onde se vai para outros, também se parte: primeiro o que abre mais.
    const soltos = [];
    for (;;) {
      const { longe } = medir(nos, [...ids0, ...soltos]);
      const abre = (x) => [...medir(nos, [x.id]).longe.keys()].filter((id) => !longe.has(id)).length;
      const melhor = nos.filter((x) => !longe.has(x.id)).map((x) => [x.id, abre(x)]).filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1])[0];
      if (!melhor) break;
      soltos.push(melhor[0]);
    }
    return { ...fechar(nos, [...ids0, ...soltos], 'ecras'), soltos: new Set(soltos) };
  }
  /** Sem ecrãs, ou para quem não os vê: os passos desenhados nas jornadas dele, e o que faz andar cada um. */
  function mapaDePassos(jornadas) {
    const nos = jornadas.flatMap((j) => { const d = j.desenho; const raia = new Map(d.raias.map((r) => [r.id, r.nome])); return d.passos.map((p) => ({ id: `${j.id}/${p.id}`, jornada: j.id, codigo: raia.get(p.raia) || '', nome: p.nome, tipo: p.tipo, cliques: d.ligacoes.filter((l) => l.de === p.id).map((l) => ({ id: `${l.de}>${l.para}`, em: l.frase, para: `${j.id}/${l.para}`, de: 'jornada' })) })); });
    const chega = new Set(nos.flatMap((x) => x.cliques.map((c) => c.para)));
    const inicios = nos.filter((x) => !chega.has(x.id)).map((x) => x.id);
    return { ...fechar(nos, inicios.length ? inicios : nos.slice(0, 1).map((x) => x.id), 'passos'), soltos: new Set() };
  }

  // ---- um caminho ------------------------------------------------------------------------------------------------------
  /** O mais curto, de onde se começa (ou de `inicio`) até lá. null: não se chega. */
  function menos(m, destino, inicio = '') {
    const { longe, por } = inicio ? medir(m.nos, [inicio]) : m;
    if (!m.de.has(destino) || (inicio && !m.de.has(inicio)) || !longe.has(destino)) return null;
    const l = [];
    for (let id = destino; por.has(id); id = por.get(id).de) l.unshift(por.get(id));
    return { inicio: l[0]?.de || destino, passos: l, destino };
  }
  /** O que está guardado, visto no mapa de hoje: cada clique ainda lá está? */
  function seguir(m, percurso) {
    const passos = lista(percurso?.passos).map((p) => {
      const l = m.de.get(p.de)?.cliques || [];
      const c = l.find((x) => x.id === p.id && x.para === p.para) || l.find((x) => x.para === p.para && p.em && liso(x.em) === liso(p.em)) || (p.para && l.find((x) => x.para === p.para)) || null;
      return { ...p, ...(c ? { id: c.id, em: c.em || p.em, para: c.para } : { falta: true }) };
    });
    const inicio = percurso?.inicio || passos[0]?.de || '';
    const fim = [...passos].reverse().find((p) => p.para)?.para || inicio;
    return { inicio, passos, destino: fim, partido: passos.find((p) => p.falta) || (!m.de.has(inicio) && inicio ? { de: inicio, em: '', falta: true } : null) };
  }
  /** Uma jornada escrita em passos, procurada no mapa: os ecrãs e os botões de que ela fala, ligados pelo caminho mais curto. */
  function procurar(m, frases) {
    const pontos = [];
    for (const f of frases) {
      const c = m.nos.filter((x) => m.longe.has(x.id)).flatMap((x) => [[x.id, parecido(f, x.nome) + 0.05], ...x.cliques.filter((y) => y.para).map((y) => [y.para, parecido(f, y.em)])]).filter(([, n]) => n >= 0.72).sort((a, b) => b[1] - a[1])[0];
      if (c && pontos.at(-1) !== c[0]) pontos.push(c[0]);
    }
    if (!pontos.length) return null;
    let r = null;
    for (const p of pontos) {
      const t = r ? menos(m, p, r.destino) : menos(m, p);
      if (!t) continue;
      r = r ? { ...r, passos: [...r.passos, ...t.passos], destino: p } : t;
    }
    return r && r.passos.length && r.passos.length <= MAX.cliques ? { ...r, deduzido: true, partido: null } : null;
  }
  function daJornada(m, j) {
    if (m.tipo === 'passos') { const l = m.nos.filter((x) => x.jornada === j.id && m.longe.has(x.id)); const fim = l.filter((x) => x.tipo === 'fim')[0] || l.filter((x) => !x.cliques.length).sort((a, b) => m.longe.get(b.id) - m.longe.get(a.id))[0] || l.at(-1); return fim ? { ...menos(m, fim.id), partido: null } : null; }
    if (lista(j.percurso?.passos).length) return seguir(m, j.percurso);
    return procurar(m, [...lista(j.desenho?.passos).map((p) => p.nome), ...(j.desenho ? [] : lista(j.passos).map((p) => String(p).replace(/^[^:]{2,40}:\s*/, '')))]) || procurar(m, [j.titulo]);
  }

  /** É comprido? E há um mais curto? `atalho`: o clique que, se existisse, mais encurtava. */
  function avaliar(m, c) {
    const n = c.passos.length;
    const curto = c.partido ? null : menos(m, c.destino, c.inicio);
    const melhor = curto && curto.passos.length < n ? curto : null;
    // Entrar não conta como demora: o atalho começa no primeiro sítio depois de lá estar.
    const depois = c.passos.find((p) => p.para && m.de.get(p.para)?.tipo !== 'entrada');
    const i = depois ? c.passos.indexOf(depois) : -1;
    const poupa = i < 0 ? 0 : n - i - 2;
    const daqui = depois?.para;
    return { n, nivel: n <= MAX.bom ? 'curto' : n <= MAX.muito ? 'medio' : 'comprido', melhor, atalho: !c.partido && !melhor && n > MAX.bom && poupa > 0 && daqui !== c.destino && !m.de.get(daqui).cliques.some((x) => x.para === c.destino) ? { de: daqui, para: c.destino, poupa } : null };
  }
  /** Para onde se chega sem haver ainda uma jornada: o mais longe primeiro, que é onde custa. */
  const destinos = (m, jaHa = new Set()) => m.nos.filter((x) => m.longe.get(x.id) > 0 && !jaHa.has(x.id)).sort((a, b) => m.longe.get(b.id) - m.longe.get(a.id) || String(a.nome).localeCompare(b.nome, 'pt'));
  const semCaminho = (m) => m.nos.filter((x) => !m.longe.has(x.id));

  /** O caminho escrito em passos, para o quadro da jornada. `nome(id)`: como se chama o ecrã. */
  function emDesenho(quem, app, percurso, nome) {
    const raias = [{ id: 'raia-1', nome: quem }, { id: 'raia-2', nome: app }];
    const passos = [{ id: 'passo-0', raia: 'raia-1', col: 0, tipo: 'faz', nome: `Abre «${nome(percurso.inicio)}»` }];
    const ps = lista(percurso.passos);
    ps.forEach((p, i) => {
      passos.push({ id: `passo-${i * 2 + 1}`, raia: 'raia-1', col: passos.length, tipo: 'faz', nome: p.em ? `Toca em «${p.em}»` : `Vai para «${nome(p.para)}»` });
      if (p.para) passos.push({ id: `passo-${i * 2 + 2}`, raia: i === ps.length - 1 ? 'raia-1' : 'raia-2', col: passos.length, tipo: i === ps.length - 1 ? 'fim' : 'responde', nome: `${i === ps.length - 1 ? 'Chega a' : 'Mostra'} «${nome(p.para)}»` });
    });
    return { raias, passos: passos.slice(0, 40), ligacoes: passos.slice(1, 40).map((p, i) => ({ de: passos[i].id, para: p.id })) };
  }
  const percurso = (p) => { const l = lista(p?.passos).filter((x) => x && texto(x.de)).slice(0, MAX.cliques).map((x) => ({ de: texto(x.de, 60), id: texto(x.id, 80), para: texto(x.para, 60), em: texto(x.em, 80) })); const inicio = texto(p?.inicio, 60) || l[0]?.de || ''; return inicio && l.length ? { inicio, passos: l } : null; };

  // ---- o desenho ---------------------------------------------------------------------------------------------------------
  /**
   * Uma coluna por cada clique a mais. Dentro de cada caixa, uma linha por cada coisa em que se toca, e é dela que sai a
   * seta. Uma seta para a frente anda sempre uma só coluna, e por isso nunca passa por cima de uma caixa; as que voltam
   * atrás só se desenham quando são do caminho ou do ecrã escolhido, e vão por cima de tudo, numa faixa só delas.
   */
  function cena(m, { caminho = null, sel = '', abertas = new Set() } = {}) {
    const L = { w: 198, cab: 42, linha: 21, vao: 62, sep: 18, max: 6 };
    const noCaminho = new Map(); // «de|id» → os números dos passos em que se toca ali
    if (caminho) caminho.passos.forEach((p, i) => { const k = `${p.de}|${p.id}`; noCaminho.set(k, [...(noCaminho.get(k) || []), i + 1]); });
    const ecrasDo = new Set(caminho ? [caminho.inicio, ...caminho.passos.flatMap((p) => [p.de, p.para])] : []);
    const fundo = Math.max(0, ...m.longe.values());
    const cols = Array.from({ length: fundo + 1 }, (_, i) => ({ nome: i ? (m.tipo === 'passos' ? `Passo ${i + 1}` : `${i} ${i > 1 ? 'cliques' : 'clique'}`) : m.tipo === 'passos' ? 'O que o faz começar' : 'Começa aqui', l: [] }));
    for (const x of m.nos) if (m.longe.has(x.id)) cols[m.longe.get(x.id)].l.push(x);
    const pos = new Map();
    cols.forEach((c, i) => { if (i) { const nota = (x) => { const l = m.nos.flatMap((y) => (m.longe.get(y.id) === i - 1 ? y.cliques.map((q, k) => [q, k, y]) : [])).filter(([q]) => q.para === x.id).map(([, k, y]) => pos.get(y.id) + k / 40); return l.length ? Math.min(...l) * 0.6 + (l.reduce((a, b) => a + b, 0) / l.length) * 0.4 : 1e3; }; c.l = c.l.map((x) => [x, nota(x)]).sort((a, b) => a[1] - b[1]).map(([x]) => x); } c.l.forEach((x, k) => pos.set(x.id, k)); });
    const fora = semCaminho(m);
    for (let i = 0; i < fora.length; i += 8) cols.push({ nome: i ? '' : 'Não encontrei como se chega', fora: true, l: fora.slice(i, i + 8) });
    const caixas = new Map();
    cols.forEach((c, i) => {
      let y = 0;
      for (const x of c.l) {
        const inteira = x.id === sel || abertas.has(x.id) || x.cliques.length <= L.max + 1;
        const l = inteira ? x.cliques : [...x.cliques].sort((a, b) => Number(noCaminho.has(`${x.id}|${b.id}`)) - Number(noCaminho.has(`${x.id}|${a.id}`)) || Number(Boolean(b.para)) - Number(Boolean(a.para))).slice(0, L.max);
        const linhas = l.map((q, k) => ({ ...q, y: y + L.cab + k * L.linha + L.linha / 2, n: noCaminho.get(`${x.id}|${q.id}`) || [], volta: Boolean(q.para) && !(m.longe.get(q.para) === m.longe.get(x.id) + 1) }));
        const mais = x.cliques.length - l.length;
        const h = L.cab + (linhas.length + (mais ? 1 : 0)) * L.linha + (linhas.length ? 6 : 0);
        caixas.set(x.id, { ...x, col: i, y, h, linhas, mais, fora: Boolean(c.fora), noCaminho: ecrasDo.has(x.id) });
        y += h + L.sep;
      }
    });
    // As que voltam, só as que interessam agora, cada uma na sua faixa.
    const voltas = []; const frente = [];
    for (const b of caixas.values()) for (const q of b.linhas) {
      if (!q.para || q.para === b.id) continue;
      const t = caixas.get(q.para); if (!t) continue;
      const s = { de: b.id, para: q.para, id: q.id, n: q.n, viva: q.n.length > 0 || b.id === sel || q.para === sel, vem: q.para === sel && b.id !== sel, por: m.por.get(q.para)?.de === b.id && m.por.get(q.para)?.id === q.id, planeada: q.de === 'pessoa' };
      if (!q.volta && !b.fora) frente.push({ s, b, q, t }); else if (s.viva) voltas.push({ s, b, q, t });
    }
    const alto = 30 + (voltas.some(({ b, t }) => b.col !== t.col) ? voltas.length * 9 + 10 : 0);
    const x0 = 12; const X = (c) => x0 + c * (L.w + L.vao);
    for (const b of caixas.values()) { b.x = X(b.col); b.y += alto; for (const q of b.linhas) q.y += alto; }
    const setas = frente.map(({ s, b, q, t }) => { const [x1, x2] = [b.x + L.w, t.x - 3]; const y2 = t.y + 21; const meio = (x1 + x2) / 2; return { ...s, d: `M${x1} ${q.y}C${meio} ${q.y} ${meio} ${y2} ${x2} ${y2}`, nx: x1 + 13, ny: q.y }; });
    voltas.forEach(({ s, b, q, t }, i) => {
      const x1 = b.x + L.w; const sai = x1 + 13 + (i % 5) * 5;
      if (b.col === t.col) { setas.push({ ...s, volta: true, d: `M${x1} ${q.y}H${sai}V${t.y + 14}H${t.x + L.w + 3}`, nx: x1 + 13, ny: q.y }); return; }
      const cima = 26 + i * 9; const entra = t.x + L.w + 38 + (i % 4) * 5;
      setas.push({ ...s, volta: true, d: `M${x1} ${q.y}H${sai}V${cima}H${entra}V${t.y + 14}H${t.x + L.w + 3}`, nx: x1 + 13, ny: q.y });
    });
    const l = [...caixas.values()];
    return { caixas: l, setas, w: L.w, cab: L.cab, linha: L.linha, colunas: cols.map((c, i) => ({ nome: c.nome, x: X(i), fora: Boolean(c.fora) })), largura: X(cols.length) - (cols.at(-1).fora ? L.vao : 12) + 16, altura: Math.max(80, ...l.map((b) => b.y + b.h)) + 14 };
  }

  return { MAX, liso, chaveActor, actores, usa, parecido, cliquesDe, mapaDeEcras, mapaDePassos, menos, seguir, procurar, daJornada, avaliar, destinos, semCaminho, emDesenho, percurso, cena };
}));
