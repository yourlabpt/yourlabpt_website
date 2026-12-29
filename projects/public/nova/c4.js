/**
 * O desenho das páginas (blocos e ligações, lib/nova.js) no quadro de diagramas, e de volta.
 * Puro: o mesmo no browser e nos testes. `paraQuadro` faz o diagrama de um nível C4;
 * `mudancas` diz o que mudou entre dois textos do quadro, no formato de «quadro_guardar».
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('../archify-diagram'));
  else root.C4 = build(null);
}(typeof self !== 'undefined' ? self : this, (emNode) => {
  const Archify = () => emNode || window.ArchifyDiagram;
  const FORA = { pessoa: 'person', externo: 'external', sistema: 'system' };
  const DE_FORA = Object.keys(FORA);
  const SISTEMA = 'blc_sistema'; // o do meio, no contexto, enquanto ninguém o desenhou
  const PARTES = [['frontend', 'Aplicação, ecrã'], ['backend', 'Serviço'], ['database', 'Base de dados'], ['messagebus', 'Fila de mensagens'], ['cloud', 'Infra'], ['security', 'Segurança']];
  const TIPOS = {
    1: [['person', 'Pessoa'], ['external', 'Sistema externo'], ['system', 'O nosso sistema']],
    2: [...PARTES, ['person', 'Pessoa'], ['external', 'Sistema externo']],
    3: [...PARTES, ['external', 'Sistema externo']],
  };
  const NIVEIS = [
    { n: 1, lente: 'volta', nome: 'Contexto', c4: '', pergunta: 'Quem usa o sistema, e com que outros sistemas fala?' },
    { n: 2, lente: 'apps', nome: 'Aplicações', c4: 'contentores', pergunta: 'Que aplicações, serviços e bases de dados correm, e como falam entre si?' },
    { n: 3, lente: 'pecas', nome: 'Peças', c4: 'componentes', pergunta: 'De que partes é feita uma aplicação? Uma responsabilidade por parte.' },
    { n: 4, lente: 'codigo', nome: 'Código', c4: 'lido do repositório', pergunta: 'Que ficheiros e funções fazem uma peça?' },
  ];
  /** O papel de um bloco, de fora para dentro: as setas só podem apontar para dentro. */
  const PAPEIS = [['ferramenta', 'Ferramenta', 'Vem de fora, e pode trocar-se'], ['tradutor', 'Tradutor', 'Fala entre o lado de dentro e o de fora'], ['caso', 'Caso de uso', 'Faz os passos de uma acção'], ['regra', 'Regra do negócio', 'Guarda o que tem de ser sempre verdade']];
  const nomePapel = (p) => PAPEIS.find(([k]) => k === p)?.[1] || '';
  const FORMA_PAPEL = { database: 'ferramenta', messagebus: 'ferramenta', cloud: 'ferramenta', frontend: 'tradutor' };
  /** O que alguém disse; senão, o que o tipo do bloco já mostra. Vazio: ainda ninguém o disse. */
  const papelDe = (b) => (!b || ['pessoa', 'sistema'].includes(b.tipo) ? '' : b.papel || (b.tipo === 'externo' ? 'ferramenta' : FORMA_PAPEL[formaDe(b)] || ''));
  const dentro = (p) => PAPEIS.findIndex(([k]) => k === p);
  const chaveSeta = (l) => `seta:${l.de}>${l.para}`;
  /** As setas que apontam para fora: uma regra, ou um caso de uso, que precisa de uma ferramenta. */
  function alertas(n) {
    const por = new Map(n.blocos.map((b) => [b.id, b]));
    return n.ligacoes.map((l) => ({ de: l.de, para: l.para, frase: l.frase || '', chave: chaveSeta(l), papelDe: papelDe(por.get(l.de)), papelPara: papelDe(por.get(l.para)) }))
      .filter((l) => l.papelPara && dentro(l.papelDe) >= 2 && dentro(l.papelPara) < dentro(l.papelDe) && !n.respondidas?.[l.chave]);
  }
  const nivelDe = ({ pai, lente }) => (pai ? 3 : NIVEIS.find((x) => x.lente === lente)?.n || 2);

  const formaDe = (b) => FORA[b.tipo] || b.forma || (/base de dados|\bsql|postgres|database/i.test(b.nome) ? 'database' : 'backend');
  /** O que uma ligação faz, quando ainda ninguém o disse: pelo que está em cada ponta. */
  function tipoDe(l, de, para) {
    if (l.tipo) return l.tipo;
    if (l.como) return '';
    if (para && formaDe(para) === 'database') return 'escreve';
    if (para && formaDe(para) === 'messagebus') return 'envia';
    if (de?.tipo === 'pessoa' || para?.tipo === 'pessoa') return 'usa';
    return de?.pai && para?.pai ? 'importa' : 'usa';
  }

  /** Os blocos deste nível, e os de fora que falam com eles (ou que alguém quis ver aqui). */
  function doNivel(n, { pai = '', lente = 'apps' }) {
    const deCima = (b) => !b.pai && DE_FORA.includes(b.tipo);
    const proprios = n.blocos.filter((b) => (pai ? b.pai === pai : !b.pai && (lente === 'volta') === deCima(b)));
    const ids = new Set(proprios.map((b) => b.id));
    if (!pai && lente === 'volta') return { proprios, vizinhos: [] };
    const fora = new Set(n.quadros?.[pai || 'apps']?.fora || []);
    for (const l of n.ligacoes) { if (ids.has(l.de)) fora.add(l.para); if (ids.has(l.para)) fora.add(l.de); }
    return { proprios, vizinhos: n.blocos.filter((b) => fora.has(b.id) && !ids.has(b.id) && b.id !== pai && b.tipo !== 'sistema' && (pai || deCima(b))) };
  }

  /** O diagrama de um nível. `contorno`: o nome da caixa à volta do que é deste nível. */
  function paraQuadro(n, { pai = '', lente = 'apps', nome = '', acessos = null } = {}) {
    let { proprios, vizinhos } = doNivel(n, { pai, lente });
    if (!pai && lente === 'volta' && !proprios.some((b) => b.tipo === 'sistema')) proprios = [{ id: SISTEMA, nome: nome || 'O nosso sistema', frase: '', tipo: 'sistema', ficheiros: [] }, ...proprios];
    // «Ver como» uma pessoa: só o que ela alcança, com o que lá pode fazer.
    if (acessos) { proprios = proprios.filter((b) => acessos[b.id]); vizinhos = []; }
    const todos = [...proprios, ...vizinhos];
    const por = new Map(todos.map((b) => [b.id, b]));
    const dono = (b) => (b.pai && b.pai !== pai ? n.blocos.find((x) => x.id === b.pai)?.nome : '');
    const components = todos.map((b) => {
      const c = { id: b.id, type: formaDe(b), label: b.nome };
      const frase = acessos ? acessos[b.id] : b.frase || (dono(b) && `Em ${dono(b)}`);
      if (frase) c.sublabel = frase;
      if (b.tecnologia) c.tech = b.tecnologia;
      // Só no ecrã: `ler` não olha para isto, e por isso não se guarda no desenho.
      const papel = b.papel || (b.tipo === 'externo' && lente !== 'volta' ? 'ferramenta' : '');
      if (papel && !acessos) { c.caption = [nomePapel(papel), b.tecnologia].filter(Boolean).join(', '); c.papel = papel; }
      if (b.ficheiros?.length) c.sources = b.ficheiros.map((path) => ({ path }));
      return c;
    });
    const mal = new Set(alertas(n).map((l) => l.chave));
    const connections = n.ligacoes.filter((l) => por.has(l.de) && por.has(l.para)).map((l) => {
      const tipo = tipoDe(l, por.get(l.de), por.get(l.para));
      const linha = l.linha || (l.tipo ? '' : Archify().RELATIONS.find(([id]) => id === tipo)?.[2]);
      return { from: l.de, to: l.para, label: Archify().writeRelation({ text: l.frase, kind: tipo, how: l.como }), ...(linha && linha !== 'default' ? { variant: linha } : {}), ...(mal.has(chaveSeta(l)) ? { alerta: true } : {}) };
    });
    const grupos = new Map();
    for (const b of proprios) if (b.grupo) grupos.set(b.grupo, [...(grupos.get(b.grupo) || []), b.id]);
    if (!grupos.size && vizinhos.length && proprios.length) grupos.set(nome || 'O nosso sistema', proprios.map((b) => b.id));
    const guardado = n.quadros?.[pai || (lente === 'volta' ? 'volta' : 'apps')]?.pos;
    return {
      diagram_type: 'architecture',
      meta: { title: nome || 'Desenho', ...(guardado && Object.keys(guardado).length && !acessos ? { canvas: { positions: guardado } } : {}) },
      components, connections, ...(grupos.size ? { boundaries: [...grupos].map(([label, wraps]) => ({ kind: 'region', label, wraps })) } : {}),
    };
  }

  /** O que o texto do quadro diz, com os ids das páginas. */
  function ler(texto, { mapa = {}, contorno = '' } = {}) {
    const d = typeof texto === 'string' ? JSON.parse(texto) : texto;
    const id = (x) => mapa[x] || x;
    const grupo = {};
    for (const g of d.boundaries || []) if (g.label !== contorno) for (const w of g.wraps || []) grupo[id(w)] = g.label;
    const blocos = new Map((d.components || []).map((c) => [id(c.id), { id: id(c.id), nome: c.label || '', frase: c.sublabel || '', type: c.type, tecnologia: c.tech || '', grupo: grupo[id(c.id)] || '', ficheiros: (c.sources || []).map((s) => s.path) }]));
    const ligacoes = new Map();
    for (const l of d.connections || []) {
      const r = Archify().readRelation(l.label);
      const k = `${id(l.from)}>${id(l.to)}`;
      const antes = ligacoes.get(k);
      ligacoes.set(k, { de: id(l.from), para: id(l.to), frase: [antes?.frase, r.text].filter(Boolean).join('; '), tipo: r.kind || antes?.tipo || '', como: r.how || antes?.como || '', linha: l.variant || '' });
    }
    const pos = d.meta?.canvas?.positions ? Object.fromEntries(Object.entries(d.meta.canvas.positions).map(([k, v]) => [id(k), v])) : null;
    return { blocos, ligacoes, pos };
  }

  const TIPO = { person: 'pessoa', external: 'externo', system: 'sistema' };
  /** Um tipo do quadro, no que as páginas guardam. */
  const doTipo = (type, pai, antes = '') => (TIPO[type] ? { tipo: TIPO[type], forma: '' } : { tipo: antes && !DE_FORA.includes(antes) ? antes : pai ? 'peca' : 'aplicacao', forma: type });
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /** O que mudou no quadro entre `antes` e `depois`; null quando nada mudou. */
  function mudancas(antes, depois, { n, pai = '', lente = 'apps', mapa = {}, contorno = '' }) {
    const a = ler(antes, { mapa, contorno });
    const d = ler(depois, { mapa, contorno });
    const existe = (id) => n.blocos.find((b) => b.id === id);
    const proprio = (id) => { const b = existe(id); return b && (pai ? b.pai === pai : !b.pai && (lente === 'volta') === DE_FORA.includes(b.tipo)); };
    const r = { pai, lente, criar: [], editar: [], apagar: [], ligar: [], desligar: [] };
    for (const [id, b] of d.blocos) {
      const v = a.blocos.get(id);
      const { type, ...resto } = b;
      if (!v) r.criar.push({ ...resto, ...doTipo(type, pai) });
      else {
        const muda = {};
        for (const k of ['nome', 'frase', 'tecnologia', 'grupo']) if (v[k] !== b[k]) muda[k] = b[k];
        if (v.type !== type) Object.assign(muda, doTipo(type, pai, existe(id)?.tipo));
        if (Object.keys(muda).length) r.editar.push({ id, ...muda });
      }
    }
    // Um bloco de fora sai deste desenho; só um deste nível vai para o lixo.
    for (const id of a.blocos.keys()) if (!d.blocos.has(id) && proprio(id)) r.apagar.push(id);
    for (const [k, l] of d.ligacoes) if (!igual(l, a.ligacoes.get(k))) r.ligar.push(l);
    for (const [k, l] of a.ligacoes) if (!d.ligacoes.has(k)) r.desligar.push({ de: l.de, para: l.para });
    const mexeu = ['criar', 'editar', 'apagar', 'ligar', 'desligar'].some((k) => r[k].length) || !igual(a.pos, d.pos) || [...a.blocos.keys()].some((id) => !d.blocos.has(id));
    if (!mexeu) return null;
    // O sistema do meio ainda só existia no desenho: com a primeira mudança passa a existir.
    const meio = d.blocos.get(SISTEMA);
    if (meio && !existe(SISTEMA) && !r.criar.some((b) => b.id === SISTEMA)) { const { type, ...resto } = meio; r.criar.unshift({ ...resto, ...doTipo(type, '') }); r.editar = r.editar.filter((b) => b.id !== SISTEMA); }
    r.pos = d.pos;
    r.fora = [...d.blocos.keys()].filter((id) => (existe(id) ? !proprio(id) : Boolean(TIPO[d.blocos.get(id).type]) && lente !== 'volta'));
    return r;
  }

  return { PAPEIS, papelDe, nomePapel, alertas, chaveSeta, NIVEIS, TIPOS, DE_FORA, SISTEMA, nivelDe, formaDe, tipoDe, doNivel, paraQuadro, ler, mudancas };
}));
