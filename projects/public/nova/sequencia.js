/**
 * Uma sequência: quem fala com quem, por ordem, e o que muda pelo caminho (repete, se, talvez, ao mesmo
 * tempo, se correr mal). É o lado que se move do Desenho, e o das Jornadas quando uma linha de passos
 * não chega.
 *
 * Guarda-se em árvore: um passo é uma mensagem, uma nota, ou uma moldura com ramos que têm passos
 * dentro. Da árvore sai tudo o resto, sem adivinhar: o desenho (`cena`), o texto que se lê e que o
 * Claude recebe (`palavras`, `mermaid`), o ficheiro do repositório (`paraFicheiro`), os casos que
 * provam cada caminho (`caminhos`) e os pedidos de código (`pedidos`).
 *
 * Puro: o mesmo no browser, no servidor e nos testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.Sequencia = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const lista = (v) => (Array.isArray(v) ? v : []);
  const texto = (v, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const chave = (v) => texto(v, 200).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const ID = /^[\w-]{1,80}$/;
  const MAX = { partes: 14, passos: 160, fundo: 5, ramos: 6 };

  const TIPOS_PARTE = [['pessoa', 'Pessoa'], ['ecra', 'Ecrã'], ['servico', 'Serviço, módulo'], ['base', 'Base de dados'], ['fila', 'Fila'], ['externo', 'Serviço de fora']];
  /** Como se fala. `espera`: quem pede fica parado até à resposta, e por isso tem de haver uma. */
  const COMO = [['pede', 'Pede, e espera'], ['responde', 'Responde'], ['avisa', 'Avisa, sem esperar']];
  /** As molduras. `ramos`: com quantos nasce, e se pode ter mais. */
  const MOLDURAS = [
    { t: 'repete', nome: 'Repete', botao: 'Repetir', ajuda: 'Acontece mais do que uma vez', dica: 'até haver uma hora livre', mermaid: 'loop', ramos: 1 },
    { t: 'se', nome: 'Se', botao: 'Se, senão', ajuda: 'Só um dos caminhos acontece', dica: 'há hora livre', mermaid: 'alt', ramos: 2, mais: true },
    { t: 'talvez', nome: 'Só se', botao: 'Só às vezes', ajuda: 'Pode não acontecer, e o resto continua', dica: 'deixou o telefone', mermaid: 'opt', ramos: 1 },
    { t: 'junto', nome: 'Ao mesmo tempo', botao: 'Ao mesmo tempo', ajuda: 'Nenhum espera pelo outro', dica: 'avisar a dona', mermaid: 'par', ramos: 2, mais: true },
    { t: 'falha', nome: 'Se correr mal', botao: 'Se correr mal', ajuda: 'Acontece em vez do resto, e acaba ali', dica: 'o pagamento é recusado', mermaid: 'break', ramos: 1 },
  ];
  const moldura = (t) => MOLDURAS.find((m) => m.t === t) || null;

  // ---- a forma -----------------------------------------------------------------------------
  /** O que se guarda, na sua forma. Uma mensagem sem uma das pontas sai; uma moldura vazia fica, para se encher. */
  function normalizar(s) {
    if (!s || typeof s !== 'object') return null;
    const vistosP = new Set();
    const partes = lista(s.partes).filter((p) => ID.test(p?.id || '') && !vistosP.has(p.id) && vistosP.add(p.id)).slice(0, MAX.partes)
      .map((p) => ({ id: p.id, nome: texto(p.nome, 80) || 'Sem nome', tipo: TIPOS_PARTE.some(([k]) => k === p.tipo) ? p.tipo : 'servico', bloco: texto(p.bloco, 80) }));
    const ha = new Set(partes.map((p) => p.id));
    const ids = new Set();
    let n = 0;
    const passos = (l, fundo) => lista(l).map((x) => {
      if (!x || !ID.test(x.id || '') || ids.has(x.id) || n >= MAX.passos) return null;
      const m = moldura(x.t);
      if (m) {
        if (fundo >= MAX.fundo) return null;
        ids.add(x.id); n += 1;
        const ramos = lista(x.ramos).slice(0, m.mais ? MAX.ramos : m.ramos).map((r) => ({ quando: texto(r?.quando, 160), passos: passos(r?.passos, fundo + 1) }));
        while (ramos.length < m.ramos) ramos.push({ quando: '', passos: [] });
        return { id: x.id, t: m.t, ramos };
      }
      if (x.t === 'nota') { if (!texto(x.texto)) return null; ids.add(x.id); n += 1; return { id: x.id, t: 'nota', texto: texto(x.texto, 300), sobre: ha.has(x.sobre) ? x.sobre : '' }; }
      if (!ha.has(x.de) || !ha.has(x.para)) return null;
      ids.add(x.id); n += 1;
      return { id: x.id, t: 'msg', de: x.de, para: x.para, texto: texto(x.texto, 200) || 'Sem texto', como: COMO.some(([k]) => k === x.como) ? x.como : 'pede', leva: texto(x.leva, 300) };
    }).filter(Boolean);
    return { partes, passos: passos(s.passos, 0) };
  }

  // ---- andar na árvore -----------------------------------------------------------------------
  /** Cada passo, com a lista onde está, o sítio nela e o caminho de molduras até lá. */
  function todos(s) {
    const out = [];
    const andar = (l, pais) => l.forEach((x, i) => { out.push({ x, l, i, pais }); lista(x.ramos).forEach((r, k) => andar(r.passos, [...pais, { x, ramo: k }])); });
    andar(s.passos, []);
    return out;
  }
  const mensagens = (s) => todos(s).filter(({ x }) => x.t === 'msg').map(({ x }) => x);
  const novoId = (s, p) => { const ha = new Set([...todos(s).map(({ x }) => x.id), ...s.partes.map((x) => x.id)]); let n = ha.size + 1; while (ha.has(`${p}${n}`)) n += 1; return `${p}${n}`; };
  const cadeia = (s, id) => todos(s).find((e) => e.x.id === id) || null;
  /** A lista de passos de um sítio: o princípio, ou o ramo de uma moldura. */
  const listaEm = (s, onde) => (!onde?.em ? s.passos : cadeia(s, onde.em)?.x.ramos?.[onde.ramo || 0]?.passos || null);

  /**
   * Uma mudança, sem tocar no que veio. O que não é possível devolve o mesmo objecto.
   * Um sítio é `{ em, ramo, i }`: a moldura (vazio: o princípio), o ramo dela, e antes de que passo.
   */
  function mudar(s0, op) {
    const s = JSON.parse(JSON.stringify(s0));
    const e = op.id ? cadeia(s, op.id) : null;
    const parte = op.parte ? s.partes.find((p) => p.id === op.parte) : null;
    const por = (x, onde) => { const l = listaEm(s, onde); if (!l) return false; l.splice(Math.max(0, Math.min(l.length, onde?.i ?? l.length)), 0, x); return true; };
    switch (op.op) {
      case 'parte_criar': {
        if (s.partes.length >= MAX.partes) return s0;
        s.partes.splice(op.i ?? s.partes.length, 0, { id: op.novo || novoId(s, 'p'), nome: texto(op.nome, 80) || 'Nova parte', tipo: op.tipo || 'servico', bloco: op.bloco || '' });
        break;
      }
      case 'parte_mudar': if (!parte) return s0; for (const k of ['nome', 'tipo', 'bloco']) if (op[k] !== undefined) parte[k] = op[k]; break;
      case 'parte_ordem': { if (!parte) return s0; const i = s.partes.indexOf(parte); const para = Math.max(0, Math.min(s.partes.length - 1, i + (op.por || 0))); if (para === i) return s0; s.partes.splice(i, 1); s.partes.splice(para, 0, parte); break; }
      case 'parte_apagar': s.partes = s.partes.filter((p) => p.id !== op.parte); break; // as mensagens dela caem em `normalizar`
      case 'msg': {
        if (![op.de, op.para].every((id) => s.partes.some((p) => p.id === id))) return s0;
        if (!por({ id: op.novo || novoId(s, 'm'), t: 'msg', de: op.de, para: op.para, texto: texto(op.texto) || 'Sem texto', como: op.como || 'pede', leva: '' }, op.onde)) return s0;
        break;
      }
      case 'nota': if (!por({ id: op.novo || novoId(s, 'n'), t: 'nota', texto: texto(op.texto, 300) || 'Uma nota', sobre: op.sobre || '' }, op.onde)) return s0; break;
      case 'mudar': if (!e) return s0; for (const k of ['texto', 'de', 'para', 'como', 'leva', 'sobre']) if (op[k] !== undefined) e.x[k] = op[k]; break;
      case 'inverter': if (e?.x.t !== 'msg') return s0; [e.x.de, e.x.para] = [e.x.para, e.x.de]; break;
      case 'apagar': if (!e) return s0; e.l.splice(e.i, 1); break;
      case 'mover': {
        // Um passo de cada vez, para dentro e para fora das molduras, como se lê de cima para baixo.
        if (!e) return s0;
        const { x, l, i, pais } = e;
        const abaixo = op.por > 0;
        const viz = l[i + (abaixo ? 1 : -1)];
        l.splice(i, 1);
        if (viz?.ramos && x.t !== viz.t) { const r = abaixo ? viz.ramos[0] : viz.ramos[viz.ramos.length - 1]; r.passos.splice(abaixo ? 0 : r.passos.length, 0, x); break; }
        if (viz?.ramos) { l.splice(i + (abaixo ? 1 : -1), 0, x); break; }
        if (viz) { l.splice(i + (abaixo ? 1 : -1), 0, x); break; }
        const pai = pais[pais.length - 1];
        if (!pai) return s0;
        const outro = pai.x.ramos[pai.ramo + (abaixo ? 1 : -1)];
        if (outro) { outro.passos.splice(abaixo ? 0 : outro.passos.length, 0, x); break; }
        const c = cadeia(s, pai.x.id);
        c.l.splice(c.i + (abaixo ? 1 : 0), 0, x);
        break;
      }
      case 'levar': {
        // Largar num sítio qualquer. Uma moldura não entra em si própria.
        if (!e || (op.onde?.em && (op.onde.em === op.id || cadeia(s, op.onde.em)?.pais.some((p) => p.x.id === op.id)))) return s0;
        const destino = listaEm(s, op.onde);
        if (!destino) return s0;
        let i = op.onde.i ?? destino.length;
        if (destino === e.l && i > e.i) i -= 1;
        e.l.splice(e.i, 1);
        destino.splice(Math.max(0, Math.min(destino.length, i)), 0, e.x);
        break;
      }
      case 'envolver': {
        // De um passo até outro da mesma lista, os dois incluídos.
        const m = moldura(op.t);
        const a = e;
        const b = op.ate ? cadeia(s, op.ate) : e;
        if (!m || !a || !b || a.l !== b.l || a.pais.length >= MAX.fundo) return s0;
        const [i, j] = [Math.min(a.i, b.i), Math.max(a.i, b.i)];
        const dentro = a.l.splice(i, j - i + 1);
        a.l.splice(i, 0, { id: op.novo || novoId(s, 'b'), t: m.t, ramos: Array.from({ length: m.ramos }, (_, k) => ({ quando: k ? '' : texto(op.quando, 160), passos: k ? [] : dentro })) });
        break;
      }
      case 'moldura': {
        const m = moldura(op.t);
        if (!m || !por({ id: op.novo || novoId(s, 'b'), t: m.t, ramos: Array.from({ length: m.ramos }, () => ({ quando: '', passos: [] })) }, op.onde)) return s0;
        break;
      }
      case 'tipo': {
        const m = moldura(op.t);
        if (!e?.x.ramos || !m) return s0;
        // Um caminho a menos não perde passos: juntam-se ao último que fica.
        const sobra = m.mais ? [] : e.x.ramos.splice(m.ramos);
        for (const r of sobra) e.x.ramos[e.x.ramos.length - 1].passos.push(...r.passos);
        while (e.x.ramos.length < m.ramos) e.x.ramos.push({ quando: '', passos: [] });
        e.x.t = m.t;
        break;
      }
      case 'quando': if (!e?.x.ramos?.[op.ramo || 0]) return s0; e.x.ramos[op.ramo || 0].quando = texto(op.valor, 160); break;
      case 'ramo': if (!moldura(e?.x.t)?.mais || e.x.ramos.length >= MAX.ramos) return s0; e.x.ramos.push({ quando: '', passos: [] }); break;
      case 'ramo_apagar': { if (!e?.x.ramos || e.x.ramos.length <= moldura(e.x.t).ramos) return s0; const [r] = e.x.ramos.splice(op.ramo, 1); e.x.ramos[Math.max(0, op.ramo - 1)].passos.push(...r.passos); break; }
      case 'abrir': if (!e?.x.ramos) return s0; e.l.splice(e.i, 1, ...e.x.ramos.flatMap((r) => r.passos)); break; // tira a moldura, e deixa o que tinha dentro
      default: return s0;
    }
    return normalizar(s);
  }

  // ---- de onde nasce -------------------------------------------------------------------------
  const TIPO_DO_BLOCO = (b) => (b.tipo === 'pessoa' ? 'pessoa' : b.tipo === 'externo' ? 'externo' : { database: 'base', messagebus: 'fila', frontend: 'ecra' }[b.forma] || (/base de dados|\bsql|postgres|database/i.test(b.nome) ? 'base' : 'servico'));
  const parteDe = (b, id = b.id) => ({ id: ID.test(id) ? id : 'p1', nome: b.nome, tipo: TIPO_DO_BLOCO(b), bloco: b.id });

  /**
   * De uma jornada desenhada (jornada-quadro.js): cada passo é uma mensagem de quem o faz para quem
   * faz o seguinte; uma escolha dá um «se» com as saídas dela; uma seta que volta atrás dá um «repete».
   * Um passo que já diz que parte da aplicação o faz passa a ser dessa parte, e não de «a aplicação».
   */
  function deJornada(d, blocos = []) {
    const raia = new Map(d.raias.map((r, i) => [r.id, { ...r, i }]));
    const passo = new Map(d.passos.map((p) => [p.id, p]));
    const porNome = new Map(blocos.map((b) => [chave(b.nome), b]));
    const partes = [];
    const parte = (p) => {
      const b = blocos.find((x) => x.id === p.bloco) || (p.bloco ? null : porNome.get(chave(raia.get(p.raia).nome)));
      const id = b ? b.id : p.raia;
      if (!partes.some((x) => x.id === id)) partes.push(b ? parteDe(b) : { id, nome: raia.get(p.raia).nome, tipo: d.passos.some((x) => x.raia === p.raia && x.tipo === 'responde') ? 'servico' : 'pessoa', bloco: '' });
      return id;
    };
    const ordem = [...d.passos].sort((a, b) => a.col - b.col || raia.get(a.raia).i - raia.get(b.raia).i);
    const lugar = new Map(ordem.map((p, i) => [p.id, i]));
    ordem.forEach(parte); // pela ordem em que aparecem, da esquerda para a direita
    const saidas = new Map(ordem.map((p) => [p.id, []]));
    for (const l of d.ligacoes) saidas.get(l.de)?.push(l);
    // As setas que voltam atrás: as que chegam a um passo por onde já se passou para aqui chegar.
    const volta = new Set();
    const cor = new Map();
    const procurar = (id) => { cor.set(id, 1); for (const l of saidas.get(id)) { if (cor.get(l.para) === 1) volta.add(l); else if (!cor.has(l.para)) procurar(l.para); } cor.set(id, 2); };
    const entradas = new Set(d.ligacoes.map((l) => l.para));
    const inicios = ordem.filter((p) => !entradas.has(p.id));
    for (const p of [...inicios, ...ordem]) if (!cor.has(p.id)) procurar(p.id);
    const emFrente = (id) => saidas.get(id).filter((l) => !volta.has(l));
    /** Tudo a que se chega em frente, com ele incluído. */
    const alcance = (id) => { const v = new Set(); const f = [id]; while (f.length) { const x = f.pop(); if (v.has(x)) continue; v.add(x); for (const l of emFrente(x)) f.push(l.para); } return v; };
    /** O primeiro passo a que todas as saídas chegam: é onde os caminhos se voltam a juntar. */
    const juncao = (ids) => { const c = ids.map(alcance); return ordem.map((p) => p.id).find((id) => c.every((v) => v.has(id))) || ''; };
    /** O corpo de um ciclo: o que está entre o princípio e quem volta para lá. */
    const corpo = (cabeca) => { const v = new Set([cabeca]); for (const l of volta) if (l.para === cabeca) for (const p of ordem) if (alcance(cabeca).has(p.id) && alcance(p.id).has(l.de)) v.add(p.id); return v; };
    const cabecas = new Set([...volta].map((l) => l.para));
    const escolha = (p, saida) => (saida ? (/[?!.]$/.test(p.nome) ? `${p.nome} ${saida}` : `${p.nome}: ${saida}`) : p.nome);
    let n = 0;
    const id = (p) => { n += 1; return `${p}${n}`; };
    const feitos = new Set();
    // `vem`: quem decidiu mesmo antes. Se é outra parte que faz o que se segue, alguém tem de lho pedir.
    const seguir = (de, ate, dentro, aberto, vem = '') => {
      const out = [];
      let decidiu = vem;
      let x = de;
      while (x && x !== ate && (!dentro || dentro.has(x)) && !feitos.has(x)) {
        const p = passo.get(x);
        if (cabecas.has(x) && !aberto.has(x)) {
          const c = corpo(x);
          const setas = [...volta].filter((l) => l.para === x);
          const quem = passo.get(setas[0].de);
          const quando = quem.tipo === 'decide' ? escolha(quem, setas[0].frase) : setas[0].frase;
          const passos1 = seguir(x, '', c, new Set([...aberto, x]));
          out.push({ id: id('b'), t: 'repete', ramos: [{ quando, passos: passos1 }] });
          const fora = [...new Set([...c].flatMap((y) => emFrente(y).map((l) => l.para)).filter((y) => !c.has(y)))];
          x = fora.sort((a, b) => lugar.get(a) - lugar.get(b))[0] || '';
          decidiu = quem.tipo === 'decide' ? parte(quem) : '';
          continue;
        }
        feitos.add(x);
        const frente = emFrente(x).filter((l) => !dentro || dentro.has(l.para));
        const eu = parte(p);
        if (p.tipo !== 'decide' || !emFrente(x).length) {
          const seguinte = frente[0] ? passo.get(frente[0].para) : null;
          const para = seguinte ? parte(seguinte) : eu;
          const dest = partes.find((y) => y.id === para);
          const minha = partes.find((y) => y.id === eu);
          if (decidiu && decidiu !== eu && minha.tipo !== 'pessoa') out.push({ id: id('m'), t: 'msg', de: decidiu, para: eu, texto: p.nome, como: 'pede', leva: p.texto || '' });
          else out.push({ id: id('m'), t: 'msg', de: eu, para, texto: p.nome, como: para === eu ? 'pede' : dest.tipo !== 'pessoa' ? 'pede' : minha.tipo === 'pessoa' ? 'avisa' : 'responde', leva: p.texto || '' });
          decidiu = '';
          if (p.nota) out.push({ id: id('n'), t: 'nota', texto: p.nota, sobre: eu });
        }
        if (frente.length < 2) {
          // Uma escolha dentro de um ciclo com a outra saída lá fora: só se segue uma delas.
          if (p.tipo === 'decide' && frente.length === 1 && emFrente(x).length + [...volta].filter((l) => l.de === x).length > 1 && !aberto.has(frente[0].para) && frente[0].frase) {
            const resto = seguir(frente[0].para, ate, dentro, aberto, eu);
            if (resto.length) out.push({ id: id('b'), t: 'talvez', ramos: [{ quando: escolha(p, frente[0].frase), passos: resto }] });
            return out;
          }
          x = frente[0]?.para || '';
          if (p.tipo === 'decide') decidiu = eu;
          continue;
        }
        const j = juncao(frente.map((l) => l.para));
        out.push({ id: id('b'), t: p.tipo === 'decide' ? 'se' : 'junto', ramos: frente.map((l, k) => ({ quando: p.tipo === 'decide' ? (k ? l.frase || 'não' : escolha(p, l.frase || 'sim')) : l.frase || passo.get(l.para).nome, passos: seguir(l.para, j, dentro, aberto, p.tipo === 'decide' ? eu : '') })) });
        x = j;
      }
      return out;
    };
    const passos = [];
    for (const p of [...inicios, ...ordem]) if (!feitos.has(p.id)) passos.push(...seguir(p.id, '', null, new Set()));
    return normalizar({ partes, passos });
  }

  // ---- do repositório, e para lá -----------------------------------------------------------------
  const TIPO_FICHEIRO = { pessoa: 'external', ecra: 'frontend', servico: 'backend', base: 'database', fila: 'messagebus', externo: 'external' };
  const VARIANTE = { responde: 'return', avisa: 'dashed' };
  const nomeRamo = (m, r, k) => (m.t === 'se' ? (k ? `Senão${r.quando ? `, ${r.quando}` : ''}` : `Se ${r.quando || '…'}`) : `${m.nome}${r.quando ? `: ${r.quando}` : ''}`);

  /**
   * O ficheiro que fica em yourlab/diagrams/: uma sequência do Archify, que qualquer pessoa abre, com as
   * molduras em segmentos. A árvore exacta vai em `meta.canvas`, que é nosso e o Archify não lê.
   */
  function paraFicheiro(s, titulo, { ficheiros = {} } = {}) {
    let y = 160;
    const messages = [];
    const segments = [];
    const andar = (l) => {
      for (const x of l) {
        if (x.t === 'msg') { messages.push({ id: x.id, from: x.de, to: x.para, y, label: x.texto, ...(VARIANTE[x.como] ? { variant: VARIANTE[x.como] } : {}) }); y += 44; }
        const m = moldura(x.t);
        if (!m) continue;
        x.ramos.forEach((r, k) => { const de = y - 22; andar(r.passos); if (y - 22 > de) segments.push({ from: de, to: y - 22, label: nomeRamo(m, r, k) }); });
      }
    };
    andar(s.passos);
    return {
      schema_version: 1, diagram_type: 'sequence',
      meta: { title: titulo || 'Sequência', output: `${ficheiroDe(titulo).split('/').pop().replace(/\.json$/, '')}.html`, canvas: { sequencia: { partes: s.partes, passos: s.passos } } },
      participants: s.partes.map((p) => ({ id: idFicheiro(p.id), type: TIPO_FICHEIRO[p.tipo], label: p.nome, ...(lista(ficheiros[p.bloco]).length ? { sources: ficheiros[p.bloco].map((path) => ({ path })) } : {}) })),
      messages: messages.map((m) => ({ ...m, from: idFicheiro(m.from), to: idFicheiro(m.to) })),
      ...(segments.length ? { segments } : {}),
    };
  }
  // O formato do Archify quer um nome que comece por letra, em minúsculas.
  const idFicheiro = (id) => { const t = chave(id).replace(/[^a-z0-9_-]+/g, '-'); return /^[a-z]/.test(t) ? t : `p-${t}`; };
  const ficheiroDe = (titulo) => `yourlab/diagrams/seq-${chave(titulo).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '') || 'sequencia'}.json`;

  /** De um ficheiro de sequência. Com a nossa árvore, se ainda diz o mesmo; senão, pelas mensagens e pelos segmentos. */
  function deFicheiro(d) {
    if (d?.diagram_type !== 'sequence') return null;
    const minha = d.meta?.canvas?.sequencia && normalizar(d.meta.canvas.sequencia);
    const mensagens1 = lista(d.messages).filter((m) => m?.from && m?.to).map((m, i) => ({ ...m, i })).sort((a, b) => (Number(a.y) || 0) - (Number(b.y) || 0) || a.i - b.i);
    if (minha) {
      const agora = mensagens(minha).map((m) => `${idFicheiro(m.de)}>${idFicheiro(m.para)}:${m.texto}`).join('|');
      if (agora === mensagens1.map((m) => `${m.from}>${m.to}:${m.label}`).join('|')) return minha;
    }
    const DE = { external: 'pessoa', frontend: 'ecra', database: 'base', messagebus: 'fila' };
    const partes = lista(d.participants).map((p) => ({ id: p.id, nome: p.label, tipo: DE[p.type] || 'servico' }));
    let n = 0;
    const ler = (t) => {
      const f = texto(t, 160);
      const m = [[/^(repete|loop|enquanto|para cada)\b[:,\s]*/i, 'repete'], [/^(se correr mal|break|falha)\b[:,\s]*/i, 'falha'], [/^(ao mesmo tempo|par|em paralelo)\b[:,\s]*/i, 'junto'], [/^(só se|opt|opcional)\b[:,\s]*/i, 'talvez'], [/^(senão|else|caso contrário)\b[:,\s]*/i, 'senao'], [/^(se|alt|if)\b[:,\s]*/i, 'se']].find(([re]) => re.test(f));
      return m ? { t: m[1], quando: f.replace(m[0], '') } : { t: 'talvez', quando: f };
    };
    // Um segmento contém o que está dentro dele, e outros segmentos mais pequenos.
    const segs = lista(d.segments).map((s) => ({ de: Number(s.from) || 0, ate: Number(s.to) || 0, ...ler(s.label) })).sort((a, b) => a.de - b.de || b.ate - a.ate);
    const montar = (msgs, meus) => {
      const out = [];
      let resto = msgs;
      let s = meus;
      while (resto.length) {
        const y = Number(resto[0].y) || 0;
        const g = s.find((x) => x.de <= y && y <= x.ate);
        if (!g) { const m = resto[0]; resto = resto.slice(1); n += 1; out.push({ id: `m${n}`, t: 'msg', de: m.from, para: m.to, texto: m.label, como: { return: 'responde', dashed: 'avisa' }[m.variant] || 'pede' }); continue; }
        const dentro = resto.filter((m) => (Number(m.y) || 0) >= g.de && (Number(m.y) || 0) <= g.ate);
        resto = resto.filter((m) => !dentro.includes(m));
        s = s.filter((x) => x !== g);
        const ramo = { quando: g.quando, passos: montar(dentro, s.filter((x) => x.de >= g.de && x.ate <= g.ate)) };
        s = s.filter((x) => !(x.de >= g.de && x.ate <= g.ate));
        const antes = out[out.length - 1];
        if (antes && ((g.t === 'senao' && antes.t === 'se') || (g.t === 'junto' && antes.t === 'junto'))) { if (antes.ramos.length === 2 && !antes.ramos[1].passos.length && !antes.ramos[1].quando) antes.ramos[1] = ramo; else antes.ramos.push(ramo); continue; }
        n += 1;
        const t = g.t === 'senao' ? 'talvez' : g.t;
        out.push({ id: `b${n}`, t, ramos: ['se', 'junto'].includes(t) ? [ramo, { quando: '', passos: [] }] : [ramo] });
      }
      return out;
    };
    return normalizar({ partes, passos: montar(mensagens1, segs) });
  }

  // ---- para ler ------------------------------------------------------------------------------
  const nomeDe = (s) => { const m = new Map(s.partes.map((p) => [p.id, p.nome])); return (id) => m.get(id) || '?'; };
  const frase = (x, nome) => (x.de === x.para ? `${nome(x.de)}: ${x.texto}` : `${nome(x.de)} → ${nome(x.para)}: ${x.texto}${{ pede: '', responde: ' (resposta)', avisa: ' (sem esperar)' }[x.como]}`);
  /** Uma mensagem dentro de uma frase: o que se diz, e de quem. */
  const dita = (x, nome) => `«${x.texto}», de ${nome(x.de)}${x.de === x.para ? '' : ` para ${nome(x.para)}`}`;
  /** Em linhas numeradas, com o que está dentro de cada moldura mais para dentro. É o que a IA lê. */
  function palavras(s) {
    const nome = nomeDe(s);
    const out = [];
    let n = 0;
    const andar = (l, fundo) => {
      const margem = '   '.repeat(fundo);
      for (const x of l) {
        if (x.t === 'msg') { n += 1; out.push(`${margem}${n}. ${frase(x, nome)}${x.leva ? ` (leva: ${x.leva})` : ''}`); continue; }
        if (x.t === 'nota') { out.push(`${margem}Nota${x.sobre ? ` sobre ${nome(x.sobre)}` : ''}: ${x.texto}`); continue; }
        const m = moldura(x.t);
        x.ramos.forEach((r, k) => { out.push(`${margem}${nomeRamo(m, r, k)}`); if (r.passos.length) andar(r.passos, fundo + 1); else out.push(`${margem}   (nada)`); });
      }
    };
    andar(s.passos, 0);
    return out.join('\n');
  }
  /** O mesmo em Mermaid, que o Claude, o GitHub e a maior parte das ferramentas desenham. */
  function mermaid(s) {
    const limpo = (t) => String(t).replace(/[;#]/g, ',').replace(/\n/g, ' ');
    const alias = new Map(s.partes.map((p, i) => [p.id, `P${i + 1}`]));
    const out = ['sequenceDiagram', ...s.partes.map((p) => `  ${p.tipo === 'pessoa' ? 'actor' : 'participant'} ${alias.get(p.id)} as ${limpo(p.nome)}`)];
    const SETA = { pede: '->>', responde: '-->>', avisa: '-)' };
    const andar = (l, m) => {
      for (const x of l) {
        if (x.t === 'msg') out.push(`${m}${alias.get(x.de)}${SETA[x.como]}${alias.get(x.para)}: ${limpo(x.texto)}`);
        else if (x.t === 'nota') out.push(`${m}Note over ${alias.get(x.sobre || s.partes[0].id)}: ${limpo(x.texto)}`);
        else {
          const f = moldura(x.t);
          x.ramos.forEach((r, k) => { out.push(`${m}${k ? (x.t === 'junto' ? 'and' : 'else') : f.mermaid} ${limpo(r.quando)}`.trimEnd()); andar(r.passos, `${m}  `); });
          out.push(`${m}end`);
        }
      }
    };
    andar(s.passos, '  ');
    return out.join('\n');
  }

  // ---- os caminhos -----------------------------------------------------------------------------
  /**
   * O que se tem de ver a funcionar. Não são todas as combinações, que crescem sem fim: é o caminho em
   * que tudo corre bem, e mais um por cada saída que ele não percorre.
   */
  function caminhos(s) {
    const nome = nomeDe(s);
    const fim = (l) => { const x = l.filter((y) => y.t === 'msg'); return x.length ? `acaba com ${dita(x[x.length - 1], nome)}` : ''; };
    const plano = (l) => l.flatMap((x) => (x.t === 'msg' ? [x] : x.ramos ? (x.t === 'falha' || x.t === 'talvez' ? [] : x.t === 'junto' ? x.ramos.flatMap((r) => plano(r.passos)) : plano(x.ramos[0].passos)) : []));
    const bem = plano(s.passos);
    const out = bem.length ? [{ id: 'bem', nome: 'Corre tudo bem', quando: '', entao: `começa com ${dita(bem[0], nome)}, e ${fim(bem)}`, partes: [...new Set(bem.flatMap((x) => [x.de, x.para]))] }] : [];
    for (const { x, pais } of todos(s)) {
      if (!x.ramos) continue;
      const antes = pais.map((p) => p.x.ramos[p.ramo].quando).filter(Boolean);
      const partesDe = (l) => [...new Set(plano(l).flatMap((y) => [y.de, y.para]))];
      const junta = (r, k, quando, senao) => out.push({ id: `${x.id}-${k}`, nome: quando, quando: [...antes, quando].join(', e '), entao: fim(plano(r.passos)) || senao, partes: partesDe(r.passos) });
      if (x.t === 'se') x.ramos.forEach((r, k) => { if (k) junta(r, k, r.quando ? `${r.quando}` : `não se dá «${x.ramos[0].quando || 'a condição'}»`, 'nada mais acontece, e quem pediu fica a saber'); });
      if (x.t === 'talvez') { junta(x.ramos[0], 0, x.ramos[0].quando || 'acontece o que está em «Só se»', ''); out.push({ id: `${x.id}-sem`, nome: `sem «${x.ramos[0].quando || 'isso'}»`, quando: [...antes, `não se dá «${x.ramos[0].quando || 'isso'}»`].join(', e '), entao: 'o resto continua na mesma, sem erro', partes: partesDe(x.ramos[0].passos) }); }
      if (x.t === 'falha') junta(x.ramos[0], 0, x.ramos[0].quando || 'corre mal', 'pára ali, e quem pediu fica a saber');
      if (x.t === 'repete') out.push({ id: `${x.id}-0`, nome: `repetir: ${x.ramos[0].quando || 'sem fim dito'}`, ciclo: x.ramos[0].quando || 'sem fim dito', antes: antes.join(', e '), quando: `repete: ${x.ramos[0].quando || 'sem fim dito'}`, entao: 'funciona à primeira, funciona à terceira, e acaba sempre', partes: partesDe(x.ramos[0].passos) });
    }
    return out.filter((c) => c.entao);
  }

  // ---- o que falta pensar ------------------------------------------------------------------------
  /** Uma coisa de cada vez, a que mais custa descobrir depois. `id`: o passo ou a parte a que se refere. */
  function faltas(s) {
    const nome = nomeDe(s);
    const out = [];
    const junta = (id, t, grave = false) => out.push({ id, texto: t, grave });
    if (s.partes.length < 2) junta('', 'Quem entra nisto? Junte pelo menos duas partes.', true);
    else if (!mensagens(s).length) junta('', 'Quem começa? Toque na linha dessa parte, e depois na linha de quem recebe.', true);
    for (const { x, l, i } of todos(s)) {
      const m = moldura(x.t);
      if (m) {
        const vazio = x.ramos.findIndex((r) => !r.passos.length);
        if (x.t === 'repete' && !x.ramos[0].quando) junta(x.id, 'Repete até quando? Um ciclo sem fim dito é um ciclo que nunca acaba.', true);
        else if (x.t === 'se' && !x.ramos[0].quando) junta(x.id, 'Se o quê? Escreva a condição do primeiro caminho.', true);
        else if (['talvez', 'falha'].includes(x.t) && !x.ramos[0].quando) junta(x.id, x.t === 'falha' ? 'O que é que corre mal? Escreva-o na moldura.' : 'Só se o quê? Escreva a condição.', true);
        if (vazio === 0) junta(x.id, `A moldura «${m.nome}» está vazia. Arraste para lá uma mensagem, ou apague-a.`);
        else if (vazio > 0 && x.t === 'se') junta(x.id, 'E senão, o que acontece? Se for nada, use «Só às vezes».');
        continue;
      }
      if (x.t !== 'msg') continue;
      if (x.texto === 'Sem texto') junta(x.id, `O que diz ${nome(x.de)} a ${nome(x.para)}? Escreva-o na mensagem.`, true);
    }
    // Quem pede fica à espera. A resposta pode vir em qualquer sítio mais abaixo.
    const l = mensagens(s);
    const tipo = new Map(s.partes.map((p) => [p.id, p.tipo]));
    l.forEach((x, i) => { if (x.como === 'pede' && x.de !== x.para && !['pessoa', 'base'].includes(tipo.get(x.para)) && !l.slice(i + 1).some((y) => y.de === x.para && y.para === x.de)) junta(x.id, `${nome(x.de)} pede e fica à espera de ${nome(x.para)}. O que lhe responde? Se não precisa de esperar, mude para «Avisa».`); });
    const temFalha = todos(s).some(({ x }) => x.t === 'falha' || x.t === 'se');
    const fora = l.find((x) => tipo.get(x.para) === 'externo');
    if (fora && !temFalha) junta(fora.id, `E se ${nome(fora.para)} não responder? É um serviço de fora: junte um «Se correr mal».`);
    else if (l.length > 2 && !temFalha) junta('', 'E se correr mal? Escolha a mensagem que pode falhar, e junte um «Se correr mal».');
    for (const p of s.partes) if (l.length && !l.some((x) => x.de === p.id || x.para === p.id)) junta(p.id, `«${p.nome}» não fala com ninguém. Falta uma mensagem, ou não entra aqui?`);
    return out;
  }

  /**
   * O Desenho diz quem conhece quem; a sequência diz quem fala com quem. Quando não batem certo, um dos
   * dois está errado: uma mensagem entre duas partes que não estão ligadas, ou uma parte que lá não está.
   */
  function confronto(s, blocos, ligacoes) {
    const por = new Map(blocos.map((b) => [b.id, b]));
    const acima = (id) => { const l = []; for (let b = por.get(id); b; b = por.get(b.pai)) l.push(b.id); return l; };
    const parte = new Map(s.partes.map((p) => [p.id, p]));
    const semBloco = s.partes.filter((p) => !por.has(p.bloco)).map((p) => ({ parte: p.id, nome: p.nome, tipo: p.tipo, igual: blocos.find((b) => chave(b.nome) === chave(p.nome))?.id || '' }));
    const vistos = new Set();
    const semLigacao = [];
    for (const x of mensagens(s)) {
      // Uma resposta não precisa de ligação: quem responde não conhece quem perguntou.
      if (x.como === 'responde') continue;
      const [a, b] = [por.get(parte.get(x.de).bloco), por.get(parte.get(x.para).bloco)];
      if (!a || !b || a === b || vistos.has(`${a.id}>${b.id}`)) continue;
      const [ca, cb] = [acima(a.id), acima(b.id)];
      if (ca.includes(b.id) || cb.includes(a.id)) continue; // uma peça dentro da outra
      vistos.add(`${a.id}>${b.id}`);
      if (!ligacoes.some((l) => ca.includes(l.de) && cb.includes(l.para))) semLigacao.push({ de: a.id, para: b.id, nomeDe: a.nome, nomePara: b.nome, frase: x.texto, tipo: x.como === 'avisa' ? 'avisa' : 'chama', aoContrario: ligacoes.some((l) => cb.includes(l.de) && ca.includes(l.para)) });
    }
    return { semBloco, semLigacao };
  }

  // ---- os pedidos --------------------------------------------------------------------------------
  const deCodigo = (p) => !['pessoa', 'externo'].includes(p.tipo);
  const caso = (c) => (c.id === 'bem' ? `Corre tudo bem: ${c.entao}` : c.ciclo ? `${c.antes ? `Se ${c.antes}, o` : 'O'} ciclo «${c.ciclo}» ${c.entao}` : `Se ${c.quando}: ${c.entao}`).replace(/\.?$/, '.');
  /** O que cabe a uma parte: o que recebe, o que tem de fazer sozinha, o que pede, a quem responde. */
  function contrato(s, id) {
    const nome = nomeDe(s);
    const l = mensagens(s);
    const f = (x, quem) => `${quem}: ${x.texto}${x.leva ? ` (leva: ${x.leva})` : ''}`;
    return {
      recebe: l.filter((x) => x.para === id && x.de !== id && x.como !== 'responde').map((x) => f(x, `de ${nome(x.de)}`)),
      faz: l.filter((x) => x.para === id && x.de === id).map((x) => x.texto),
      pede: l.filter((x) => x.de === id && x.para !== id && x.como !== 'responde').map((x) => f(x, `a ${nome(x.para)}`)),
      responde: l.filter((x) => x.de === id && x.para !== id && x.como === 'responde').map((x) => f(x, `a ${nome(x.para)}`)),
    };
  }
  /** Quem não depende de ninguém vem primeiro: quem o chama já o encontra feito. Num círculo, manda a ordem do desenho. */
  function ordemDasPartes(s) {
    const nossas = s.partes.filter(deCodigo);
    const precisa = new Map(nossas.map((p) => [p.id, new Set(mensagens(s).filter((x) => x.de === p.id && x.para !== p.id && x.como !== 'responde' && nossas.some((y) => y.id === x.para)).map((x) => x.para))]));
    const out = [];
    while (out.length < nossas.length) {
      const faltam = nossas.filter((p) => !out.includes(p));
      out.push(faltam.find((p) => [...precisa.get(p.id)].every((y) => out.some((z) => z.id === y))) || faltam[faltam.length - 1]);
    }
    return out;
  }
  /**
   * Os pedidos ao Claude, na forma das peças (lib/nova-pecas.js). `modo` «tudo»: uma mudança com a
   * sequência inteira. «partes»: uma por módulo, com o que lhe cabe, e uma no fim que as liga. Só diz o
   * que está desenhado: não acrescenta nada por conta própria.
   */
  function pedidos(s, { titulo = 'Sequência', modo = 'tudo', ficheiros = {} } = {}) {
    const casos = caminhos(s);
    const nossas = ordemDasPartes(s);
    const pastas = (p) => lista(ficheiros[p.bloco]);
    const comeco = mensagens(s)[0];
    const experimentar = comeco ? `Comece por: ${frase(comeco, nomeDe(s))}. Depois provoque cada caso, um de cada vez.` : '';
    const inteira = `A sequência completa, por ordem:\n${palavras(s)}`;
    if (modo !== 'partes' || nossas.length < 2) {
      return [{
        titulo: texto(titulo, 150), tamanho: nossas.length > 2 || casos.length > 4 ? 'normal' : 'pequena', precisa: [],
        faz: `Pôr a funcionar «${titulo}», tal como está desenhado.\n\n${inteira}${nossas.some((p) => pastas(p).length) ? `\n\nOnde mexe:\n${nossas.filter((p) => pastas(p).length).map((p) => `- ${p.nome}: ${pastas(p).join(', ')}`).join('\n')}` : ''}`,
        pronto: casos.map(caso), experimentar,
      }];
    }
    const out = nossas.map((p) => {
      const c = contrato(s, p.id);
      const bloco = (t, l) => (l.length ? `${t}\n${l.map((x) => `- ${x}`).join('\n')}` : '');
      const meus = casos.filter((x) => x.id !== 'bem' && x.partes.includes(p.id));
      return {
        titulo: texto(`${p.nome}: a sua parte em «${titulo}»`, 150), tamanho: 'pequena', precisa: [], parte: p.id,
        faz: [`Só o módulo «${p.nome}»${pastas(p).length ? `, em ${pastas(p).join(', ')}` : ''}. O que estiver do outro lado e ainda não existir fica a fingir nos testes, e diz-se.`, bloco('Recebe:', c.recebe), bloco('Faz sozinho:', c.faz), bloco('Pede ou avisa:', c.pede), bloco('Responde:', c.responde)].filter(Boolean).join('\n\n'),
        pronto: [`Há um teste por cada coisa que ${p.nome} recebe, e passa sem os outros módulos a correr.`, ...meus.map(caso)],
        experimentar: 'Corra os testes deste módulo. Ainda não há nada para ver no ecrã.',
      };
    });
    out.push({ titulo: texto(`Ligar tudo: ${titulo}`, 150), tamanho: 'normal', precisa: out.map((_, i) => i + 1), faz: `Ligar as partes já feitas, pela ordem desenhada, e tirar o que ficou a fingir.\n\n${inteira}`, pronto: casos.map(caso), experimentar });
    return out;
  }

  // ---- o desenho -----------------------------------------------------------------------------------
  const L = { col: 184, cabeca: 62, linha: 50, sozinho: 58, nota: 44, topoMoldura: 40, fundoMoldura: 14, ramo: 34, vazio: 34, margem: 30 };
  const partir = (t, max) => { const out = ['']; for (const p of String(t).split(' ')) { const a = out[out.length - 1]; if (a && a.length + p.length + 1 > max) out.push(p); else out[out.length - 1] = a ? `${a} ${p}` : p; } return out.length > 3 ? [...out.slice(0, 2), `${out[2]}…`] : out; };
  /**
   * Onde fica cada coisa. `linhas`: o que se vê de cima para baixo. `sitios`: onde se pode largar um
   * passo, com a altura de cada um: é por eles que se sabe onde cai o que se arrasta.
   */
  function cena(s, { col = L.col } = {}) {
    const x = new Map(s.partes.map((p, i) => [p.id, L.margem + col * i + col / 2]));
    const largura = L.margem * 2 + col * Math.max(1, s.partes.length);
    const linhas = [];
    const molduras = [];
    const sitios = [];
    let y = L.cabeca + 26;
    const andar = (l, em, ramo, fundo) => {
      l.forEach((p, i) => {
        sitios.push({ em, ramo, i, y, fundo });
        if (p.t === 'msg') {
          const [a, b] = [x.get(p.de), x.get(p.para)];
          const so = p.de === p.para;
          const texto1 = partir(p.texto, so ? 24 : Math.max(14, Math.floor((Math.abs(a - b) - 24) / 7)));
          const alto = (so ? L.sozinho : L.linha) + (texto1.length - 1) * 16;
          linhas.push({ p, y: y + alto - (so ? 34 : 12), topo: y, alto, a, b, so, texto: texto1, fundo });
          y += alto;
        } else if (p.t === 'nota') {
          const texto1 = partir(p.texto, 40);
          const alto = L.nota + (texto1.length - 1) * 16;
          linhas.push({ p, y, topo: y, alto, a: x.get(p.sobre) || largura / 2, nota: true, texto: texto1, fundo });
          y += alto;
        } else {
          const m = { p, y: y + 6, x: 8 + fundo * 9, w: largura - 16 - fundo * 18, ramos: [], fundo };
          molduras.push(m);
          y += 6;
          p.ramos.forEach((r, k) => {
            m.ramos.push({ y, k, quando: r.quando });
            y += k ? L.ramo : L.topoMoldura;
            if (r.passos.length) andar(r.passos, p.id, k, fundo + 1);
            else { sitios.push({ em: p.id, ramo: k, i: 0, y, fundo: fundo + 1 }); m.ramos[k].vazio = y; y += L.vazio; }
          });
          y += L.fundoMoldura;
          m.h = y - m.y;
          y += 6;
        }
      });
      sitios.push({ em, ramo, i: l.length, y, fundo });
    };
    andar(s.passos, '', 0, 0);
    return { x, largura, altura: Math.max(y + 60, 320), linhas, molduras, sitios, cabeca: L.cabeca, fim: y };
  }
  /** O sítio mais perto de uma altura. Com dois iguais, o de dentro: quem larga na moldura quer lá dentro. */
  const sitioEm = (c, y) => c.sitios.reduce((m, s) => { const d = Math.abs(s.y - y) - s.fundo * 0.5; return !m || d < m.d ? { ...s, d } : m; }, null);

  /** O que muda quando a árvore muda, em poucas letras: para saber se o ficheiro escrito ainda é este. */
  const marca = (v) => { let h1 = 5381; for (const c of JSON.stringify(v)) h1 = ((h1 * 33) ^ c.charCodeAt(0)) >>> 0; return h1.toString(36); };
  const impressao = (s) => marca([s.partes.map((p) => [p.id, p.nome, p.tipo]), s.passos]);
  /** O mesmo para o desenho de uma jornada, sem os lugares: mudar uma caixa de sítio não a torna outra. */
  const marcaDaJornada = (d) => marca([d.raias.map((r) => [r.id, r.nome]), d.passos.map((p) => [p.id, p.raia, p.nome, p.tipo, p.bloco || '']), d.ligacoes.map((l) => [l.de, l.para, l.frase || ''])]);

  return { marcaDaJornada, TIPOS_PARTE, COMO, MOLDURAS, MAX, moldura, normalizar, todos, mensagens, mudar, parteDe, deJornada, paraFicheiro, ficheiroDe, deFicheiro, palavras, mermaid, caminhos, faltas, confronto, contrato, ordemDasPartes, pedidos, caso, cena, sitioEm, nomeRamo, impressao, frase, nomeDe, listaEm };
}));
