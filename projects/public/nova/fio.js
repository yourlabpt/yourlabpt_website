/**
 * O fio do negócio ao código: tudo o que o projecto já escreveu, e o que liga cada coisa às outras.
 *
 * A peça do meio é o módulo («Agenda», «Finanças»): a área dos requisitos e a parte da aplicação que a
 * cumpre são a mesma coisa com dois nomes. Ligada essa vez, cada requisito sabe que código o faz, e
 * cada função sabe que promessa cumpre e porquê.
 *
 * Cada ligação diz de onde vem, e nunca se finge certeza:
 *   dito   uma pessoa ligou-as, ou o próprio item o diz (o passo de uma jornada, o requisito de um ecrã)
 *   lido   está escrito: o requisito nomeia o endereço, a função ou a tabela que o código tem
 *   talvez falam das mesmas coisas, ou têm o mesmo nome. Espera por um «sim»
 *
 * Puro: o mesmo no browser, no servidor (lib/nova-fio.js) e nos testes. Não guarda nada.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.Fio = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const lista = (v) => (Array.isArray(v) ? v : []);
  const DE_FORA = ['pessoa', 'externo', 'sistema'];
  const FORCA = { dito: 3, lido: 2, talvez: 1 };
  /** Os tipos, pela ordem em que se lêem: do porquê ao código. */
  const TIPOS = [
    ['razao', 'Porquê', 'razão do negócio', 'razões do negócio'], ['regra', 'Regras', 'regra', 'regras'], ['jornada', 'Quem faz', 'jornada', 'jornadas'], ['requisito', 'O que promete', 'requisito', 'requisitos'],
    ['ecra', 'Onde se vê', 'ecrã', 'ecrãs'], ['bloco', 'Que parte o faz', 'parte', 'partes'], ['codigo', 'Código', 'função', 'funções'], ['dados', 'Dados', 'tabela', 'tabelas'],
    ['decisao', 'Decisões', 'decisão', 'decisões'], ['tarefa', 'Mudanças', 'mudança', 'mudanças'],
  ];
  const PASTA = (p) => String(p || '').replace(/^\.?\/+|\/+$/g, '');
  const dentro = (ficheiro, pastas) => pastas.some((x) => ficheiro === x || ficheiro.startsWith(`${x}/`));

  // ---- palavras -----------------------------------------------------------------------------
  const VAZIAS = new Set('para pelo pela pelos pelas como quando onde esta este estas estes isso mais menos cada todos todas aplicacao sistema plataforma pessoa pessoas quero queria poder deve fazer mudar passar sobre entre depois antes ainda nunca sempre qualquer outro outra outros outras digital servidor modulo parte partes quem qual quais porque tambem apenas seus suas dele dela deles delas seja sejam sido foram estar estao pode podem podia ficar fica quer dizer diz tem ter tudo nada algo muito pouco novo nova novos novas mesmo mesma numa num uma umas uns sem com seu sua the and with'.split(' '));
  const liso = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/cc(?=[aeo])/g, 'c');
  /** «marcar» encontra «marcações»: as primeiras cinco letras. */
  const raizes = (t) => [...new Set((liso(t).replace(/([a-z])([A-Z])/g, '$1 $2').match(/[a-z]{4,}/g) || []).filter((p) => !VAZIAS.has(p)).map((p) => p.slice(0, 5)))];
  const nomeIgual = (a, b) => (liso(a).trim() !== '' && liso(a).trim() === liso(b).trim()) || (raizes(a).length > 0 && raizes(a).sort().join() === raizes(b).sort().join());

  // ---- o código que um texto nomeia -----------------------------------------------------------
  const segmentos = (a) => String(a).split(/[?#]/)[0].split('/').filter(Boolean).map((p) => (/^[:{*]|\*/.test(p) ? '*' : p.replace(/[.,;:!?]+$/, '')));
  /** O fim de um endereço é o outro? Um nome que varia (:id) serve de qualquer um. */
  function acaba(inteiro, fim) {
    if (!fim.length || fim.length > inteiro.length) return false;
    const cauda = inteiro.slice(inteiro.length - fim.length);
    // «…/calendario/bloquear» não é «/cartoes/:id/bloquear»: um nome que varia só serve depois de outro que bate certo.
    if (cauda[0] === '*' && fim[0] !== '*') return false;
    return cauda.every((p, i) => p === fim[i] || p === '*' || fim[i] === '*') && fim.some((p, i) => p !== '*' && p === cauda[i]);
  }
  /** Endereços, funções, tabelas e trabalhos escritos num texto. «…/perfil» é o fim de um endereço. */
  function nomeados(texto) {
    const t = String(texto || '');
    const rotas = [];
    for (const m of t.matchAll(/\b(GET|POST|PUT|PATCH|DELETE|ALL)\s+(…|\.\.\.)?((?:\/[\w:{}*.-]+)+)/g)) rotas.push({ metodo: m[1], partes: segmentos(m[3]), inteira: !m[2] });
    const nomes = new Set();
    for (const m of t.matchAll(/(?<![\w/@.-])([a-z][a-z0-9]*(?:[_.][a-z0-9A-Z]+)+)(?:\(\))?(?![\w@/])/g)) if (!/\.(js|ts|css|html|json|md|pt|com|org|net|io|eu)$/i.test(m[1])) nomes.add(m[1]);
    for (const m of t.matchAll(/→\s*([a-z]\w{3,})\b/g)) nomes.add(m[1]);
    for (const m of t.matchAll(/(?<![\w/@.-])([a-z]{2,}\w*[A-Z]\w+)(?:\(\))?/g)) nomes.add(m[1]);
    for (const m of t.matchAll(/\b([A-Za-z_]\w{2,})\(\)/g)) nomes.add(m[1]);
    // Uma palavra só, entre plicas, pode ser uma função ou uma tabela: só conta se existir uma com esse nome.
    const citados = [...new Set([...t.matchAll(/`([a-z_]\w{2,})`/gi)].map((m) => m[1]).filter((x) => !nomes.has(x)))];
    const ficheiros = [...new Set([...t.matchAll(/(?<![\w@])((?:[\w.-]+\/)+[\w.-]+)/g)].map((m) => PASTA(m[1].replace(/[.,;:)]+$/, ''))).filter((p) => !/^https?:/.test(p)))];
    return { rotas, nomes: [...nomes], citados, ficheiros };
  }

  /** Onde cada nome está no código. Lê-se uma vez; responde-se muitas. */
  function lerIndice(indice) {
    if (!indice?.files) return null;
    const rotas = []; const funcoes = new Map(); const nomes = new Map();
    const por = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
    indice.files.forEach((f) => {
      if (f.test) return;
      lista(f.symbols).forEach((x, s) => {
        if (x.k === 'route') { const [metodo, a = ''] = x.n.split(' '); rotas.push({ metodo, partes: segmentos(a), path: f.path, s, nome: x.n, linha: x.l, certa: 2 }); } else por(funcoes, x.n, { path: f.path, s, nome: x.n, linha: x.l });
      });
      for (const [a, linha, s] of lista(f.adr)) rotas.push({ metodo: '', partes: segmentos(a), path: f.path, s, nome: s >= 0 ? f.symbols[s].n : a, linha, certa: 1 });
      for (const [n, linha] of Object.entries(f.names || {})) por(nomes, n, { path: f.path, s: lista(f.symbols).findIndex((x) => x.l <= linha && linha <= x.e), nome: n, linha });
    });
    /** O que as reticências de «…/notas» escondem: o começo que mais endereços têm em comum. */
    const inicio = (x, r) => x.partes.slice(0, x.partes.length - r.partes.length).join('/');
    let base = '';
    const aprender = (textos) => {
      const conta = new Map();
      for (const t of textos) for (const r of nomeados(t).rotas) if (!r.inteira) for (const x of rotas) if (x.certa === 2 && x.metodo === r.metodo && acaba(x.partes, r.partes)) conta.set(inicio(x, r), (conta.get(inicio(x, r)) || 0) + 1);
      const [melhor] = [...conta].sort((a, b) => b[1] - a[1]);
      base = melhor?.[1] >= 3 ? melhor[0] : '';
    };
    const tabelas = new Map(lista(indice.tables).map((t) => [t.name.toLowerCase(), t]));
    const daqui = new Map(indice.files.map((f) => [f.path, f]));
    // A pasta de cima que declara mais de metade das rotas é a do servidor.
    const contaCasa = new Map(); for (const r of rotas) if (r.certa === 2 && r.path.includes('/')) { const p = `${r.path.split('/')[0]}/`; contaCasa.set(p, (contaCasa.get(p) || 0) + 1); }
    const [melhorCasa] = [...contaCasa].sort((x, y) => y[1] - x[1]);
    const casa = melhorCasa && melhorCasa[1] > rotas.filter((r) => r.certa === 2).length / 2 ? melhorCasa[0] : '';
    /** `pastas`: onde é mais provável estar. Um endereço que podia ser de muitos sítios não prova nada. */
    function procurar(texto, pastas = []) {
      const { rotas: rs, nomes: ns, citados } = nomeados(texto);
      const achados = new Map(); const dados = new Set();
      const juntar = (l, dito, max = 3) => {
        const perto = l.filter((x) => dentro(x.path, pastas));
        // Um nome escrito em dois sítios é o do lado onde estão as rotas: o outro é um guião, ou o ecrã que o mostra.
        const emCasa = l.filter((x) => casa && x.path.startsWith(casa));
        const ficam = perto.length ? perto : emCasa.length ? emCasa : l;
        if (!ficam.length || ficam.length > max) return;
        for (const x of ficam) { const k = `${x.path}#${x.s >= 0 ? x.s : `l${x.linha}`}`; if (!achados.has(k)) achados.set(k, { path: x.path, s: x.s, nome: x.s >= 0 ? daqui.get(x.path).symbols[x.s].n : x.nome, linha: x.linha, dito }); }
      };
      for (const r of rs) {
        const dito = `${r.metodo} ${r.inteira ? '' : '…'}/${r.partes.join('/').replace(/\*/g, ':id')}`;
        const servem = rotas.filter((x) => (!x.metodo || x.metodo === r.metodo || r.metodo === 'ALL' || ['ALL', 'USE'].includes(x.metodo)) && (acaba(x.partes, r.partes) || (r.inteira && x.partes.length > 1 && acaba(r.partes, x.partes))));
        // Uma rota declarada vale mais do que um endereço escrito; a mais parecida, mais do que as outras.
        const declaradas = servem.filter((x) => x.certa === 2);
        const l = declaradas.length ? declaradas : servem;
        const curta = Math.min(...l.map((x) => Math.abs(x.partes.length - r.partes.length)));
        const mesmos = l.filter((x) => Math.abs(x.partes.length - r.partes.length) === curta);
        // «…/horario» escrito assim vale mais do que «…/:id», que também o apanhava.
        const falhas = (x) => { const c = x.partes.slice(-r.partes.length); return r.partes.slice(-c.length).filter((p, i) => p !== c[i]).length; };
        const menos = Math.min(...mesmos.map(falhas));
        const certos = mesmos.filter((x) => falhas(x) === menos);
        // «…/notas» é o fim de muitos endereços. Fora das pastas do módulo, só serve se começar como os outros começam.
        const alheio = (x) => !r.inteira && r.partes.filter((p) => p !== '*').length < 2 && base && inicio(x, r) !== base && !dentro(x.path, pastas);
        juntar(certos.filter((x) => !alheio(x)), dito, declaradas.length ? 3 : 2);
      }
      for (const n of ns) {
        if (tabelas.has(n.toLowerCase())) { dados.add(tabelas.get(n.toLowerCase()).name); continue; }
        const ultimo = n.split('.').pop();
        juntar(funcoes.get(n) || nomes.get(n) || (n.includes('.') ? (funcoes.get(ultimo) || []) : []), n);
      }
      for (const n of citados) if (tabelas.has(n.toLowerCase())) dados.add(tabelas.get(n.toLowerCase()).name); 
      return { codigo: [...achados.values()], dados: [...dados] };
    }
    return { procurar, aprender, tabelas, casa, ficheiros: indice.files };
  }

  // ---- o fio ----------------------------------------------------------------------------------
  const idReq = (r) => `requisito:${r.chave}`;
  const par = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

  /**
   * `m`: { razoes, regras, jornadas, areas, requisitos, ecras, blocos, ligacoes, decisoes, tarefas, servem, fios, indice }.
   * Cada item: { id, nome, texto }. Um requisito traz { chave, area, tudo }: `tudo` é o texto inteiro, com os casos.
   */
  function fazer(m) {
    const nos = new Map(); const liga = new Map();
    const no = (tipo, id, nome, frase = '', mais = {}) => { nos.set(`${tipo}:${id}`, { id: `${tipo}:${id}`, tipo, ref: id, nome: String(nome || '').trim() || 'Sem nome', frase, ...mais }); };
    const fios = new Map(lista(m.fios).map((f) => [par(f.a, f.b), f]));
    const ligar = (a, b, de, porque = '') => {
      if (a === b || !nos.has(a) || !nos.has(b)) return;
      const k = par(a, b); const dito = fios.get(k);
      if (dito && !dito.sim && de !== 'dito') return;
      const antes = liga.get(k);
      if (!antes || FORCA[de] > FORCA[antes.de]) liga.set(k, { a, b, de, porque });
    };

    for (const x of lista(m.razoes)) no('razao', x.id, x.nome, x.texto);
    for (const x of lista(m.regras)) no('regra', x.id, x.nome, x.texto);
    for (const x of lista(m.jornadas)) no('jornada', x.id, x.nome, x.texto);
    for (const x of lista(m.areas)) no('area', x.id, x.nome);
    for (const r of lista(m.requisitos)) no('requisito', r.chave, r.nome, r.texto);
    for (const x of lista(m.ecras)) no('ecra', x.id, x.nome, x.texto);
    for (const x of lista(m.blocos)) no('bloco', x.id, x.nome, x.frase, { fora: DE_FORA.includes(x.tipo) });
    for (const x of lista(m.decisoes)) no('decisao', x.id, x.nome, x.texto);
    for (const x of lista(m.tarefas)) no('tarefa', x.id, x.nome, x.texto);

    // O que alguém disse vem primeiro.
    for (const f of lista(m.fios)) if (f.sim) ligar(f.a, f.b, 'dito', f.porque);
    for (const r of lista(m.requisitos)) if (r.area) ligar(idReq(r), `area:${r.area}`, 'dito', 'está escrito nesta área');
    const porTitulo = new Map(lista(m.requisitos).map((r) => [liso(r.nome), idReq(r)]));
    const porNumero = new Map(lista(m.requisitos).filter((r) => r.numero).map((r) => [r.numero, idReq(r)]));
    const reqDe = (x) => porNumero.get(x) || (nos.has(`requisito:${x}`) ? `requisito:${x}` : porTitulo.get(liso(x)));
    for (const x of lista(m.ecras)) { if (x.serve && reqDe(x.serve)) ligar(`ecra:${x.id}`, reqDe(x.serve), 'dito', 'o ecrã foi desenhado para ele'); if (x.jornada) ligar(`ecra:${x.id}`, `jornada:${x.jornada}`, 'dito', 'faz parte dela'); }
    for (const j of lista(m.jornadas)) for (const p of lista(j.passos)) { if (p.bloco) ligar(`jornada:${j.id}`, `bloco:${p.bloco}`, 'dito', `no passo «${p.nome}»`); for (const r of lista(p.requisitos)) if (reqDe(r)) ligar(`jornada:${j.id}`, reqDe(r), 'dito', `no passo «${p.nome}»`); }
    for (const r of lista(m.requisitos)) if (r.serve) for (const t of ['razao', 'regra', 'requisito']) { const alvo = t === 'requisito' ? reqDe(r.serve) : `${t}:${r.serve}`; if (alvo) ligar(idReq(r), alvo, 'dito', 'serve-a'); }
    for (const t of lista(m.tarefas)) { for (const r of lista(t.requisitos)) if (reqDe(r)) ligar(`tarefa:${t.id}`, reqDe(r), 'dito', 'foi pedida para ele'); if (t.serve && reqDe(t.serve)) ligar(`tarefa:${t.id}`, reqDe(t.serve), 'dito', 'serve-o'); }

    // ---- que partes da aplicação podem ser um módulo: as que têm código e não têm peças dentro
    const blocos = lista(m.blocos).filter((b) => !DE_FORA.includes(b.tipo));
    const comPecas = new Set(blocos.map((b) => b.pai).filter(Boolean));
    const folhas = blocos.filter((b) => !comPecas.has(b.id));
    const pastasDe = (b) => lista(b.ficheiros).map(PASTA).filter(Boolean);
    const indice = lerIndice(m.indice);

    /** Em que partes está o código que os requisitos de uma área nomeiam: [[parte, quantos requisitos]], e o total que nomeia algum. */
    const folhaDe = (path) => folhas.map((b) => [b, Math.max(0, ...pastasDe(b).filter((p) => dentro(path, [p])).map((p) => p.length))]).filter(([, n]) => n).sort((p, q) => q[1] - p[1])[0]?.[0];
    if (indice) indice.aprender(lista(m.requisitos).map((r) => r.tudo || ''));
    const provaDaArea = (a) => {
      const conta = new Map(); let total = 0;
      if (indice) for (const r of lista(m.requisitos)) if (r.area === a.id) {
        const partes = new Set(indice.procurar(r.tudo || `${r.nome} ${r.texto}`, []).codigo.slice(0, 6).map((x) => folhaDe(x.path)).filter(Boolean));
        if (partes.size) total += 1;
        for (const b of partes) conta.set(b, (conta.get(b) || 0) + 1);
      }
      return { l: [...conta].sort((x, y) => y[1] - x[1]), total };
    };

    // ---- a área e a parte com o mesmo nome são o mesmo módulo
    const quantas = new Map(); for (const b of folhas) for (const r of raizes(b.nome)) quantas.set(r, (quantas.get(r) || 0) + 1);
    const blocosDaArea = new Map();
    for (const a of lista(m.areas)) {
      const ditos = lista(m.fios).filter((f) => f.sim && [f.a, f.b].includes(`area:${a.id}`)).map((f) => (f.a.startsWith('bloco:') ? f.a : f.b)).filter((x) => x.startsWith('bloco:') && nos.has(x));
      const iguais = folhas.filter((b) => nomeIgual(a.nome, b.nome));
      let seus = iguais.map((b) => [b, 'lido', 'têm o mesmo nome']);
      // O código que os requisitos nomeiam diz que parte os cumpre, mesmo quando outra (um ecrã) tem o mesmo nome.
      if (!ditos.length) {
        const { l, total } = provaDaArea(a);
        const chega = l.filter(([b, n], i) => n >= Math.max(2, total * (seus.length ? 0.6 : 0.4)) && (i === 0 || n >= l[0][1] * 0.6) && !seus.some(([x]) => x === b)).slice(0, 2);
        seus.push(...chega.map(([b, n]) => [b, n >= total * 0.6 ? 'lido' : 'talvez', `${n} dos ${total} requisitos dela com código nomeiam código desta parte`]));
      }
      if (!seus.length && !ditos.length) {
        const ra = raizes(a.nome);
        const notas = folhas.map((b) => { const rb = raizes(b.nome); const comuns = ra.filter((r) => rb.includes(r) && quantas.get(r) <= 2); return [b, comuns.length / Math.max(1, Math.min(ra.length, rb.length))]; }).filter(([, n]) => n >= 0.34).sort((x, y) => y[1] - x[1]);
        seus = notas.filter(([, n]) => n >= notas[0][1] * 0.9).slice(0, 2).map(([b]) => [b, 'talvez', 'os nomes parecem-se']);
      }
      for (const [b, de, porque] of seus) ligar(`area:${a.id}`, `bloco:${b.id}`, de, porque);
      blocosDaArea.set(a.id, []);
    }
    const vizinhos = (id, tipo, minimo = 'talvez') => { const l = []; for (const x of liga.values()) { const o = x.a === id ? x.b : x.b === id ? x.a : ''; if (o && (!tipo || o.startsWith(`${tipo}:`)) && FORCA[x.de] >= FORCA[minimo]) l.push({ ...x, id: o }); } return l; };
    for (const a of lista(m.areas)) blocosDaArea.set(a.id, vizinhos(`area:${a.id}`, 'bloco').map((x) => blocos.find((b) => b.id === x.id.slice(6))).filter(Boolean));
    // Um ecrã é do módulo cujos endereços chama: «Redes» na aplicação e o gestor de redes no servidor são a mesma promessa.
    if (indice) {
      const comArea = new Set([...blocosDaArea.values()].flat().map((b) => b.id));
      const deQuem = new Map(); const parteDe = indice.ficheiros.map((f) => (f.test ? null : folhaDe(f.path)));
      indice.ficheiros.forEach((f, i) => { const eu = parteDe[i]; if (eu && !comArea.has(eu.id) && !(indice.casa && f.path.startsWith(indice.casa))) for (const c of lista(f.http)) { const x = parteDe[c.f]; if (x && x !== eu) { if (!deQuem.has(eu)) deQuem.set(eu, new Map()); deQuem.get(eu).set(x, (deQuem.get(eu).get(x) || 0) + 1); } } });
      for (const [b, l] of deQuem) {
        const total = [...l.values()].reduce((x, n) => x + n, 0); const [[x, n]] = [...l].sort((p, q) => q[1] - p[1]);
        if (n < 10 || n < total * 0.7) continue;
        const area = lista(m.areas).filter((a) => blocosDaArea.get(a.id).includes(x)).map((a) => [a, vizinhos(`area:${a.id}`, 'requisito', 'dito').length]).sort((p, q) => q[1] - p[1])[0]?.[0];
        if (area) { ligar(`area:${area.id}`, `bloco:${b.id}`, 'lido', `${n} dos ${total} pedidos que faz são a «${x.nome}»`); blocosDaArea.get(area.id).push(b); }
      }
    }

    // ---- cada requisito, no código que ele próprio nomeia
    const codigo = new Map(); // id do nó → { path, s, nome, linha }
    const comCodigo = new Map(); // requisito → quantos sítios
    if (indice) {
      for (const r of lista(m.requisitos)) {
        const pastas = lista(blocosDaArea.get(r.area)).flatMap(pastasDe);
        const { codigo: c, dados } = indice.procurar(r.tudo || `${r.nome} ${r.texto}`, pastas);
        for (const x of c.slice(0, 6)) {
          const id = `codigo:${x.path}#${x.s >= 0 ? x.nome : `l${x.linha}`}`;
          if (!nos.has(id)) { no('codigo', id.slice(7), x.nome, x.path, { path: x.path, s: x.s, linha: x.linha, faz: x.s >= 0 ? indice.ficheiros.find((f) => f.path === x.path)?.symbols[x.s]?.d || '' : '' }); codigo.set(id, x); }
          ligar(idReq(r), id, 'lido', `o requisito diz «${x.dito}»`);
        }
        if (c.length) comCodigo.set(idReq(r), c.length);
        for (const t of dados) { if (!nos.has(`dados:${t}`)) no('dados', t, t); ligar(idReq(r), `dados:${t}`, 'lido', 'o requisito fala nela'); }
      }
    }

    // ---- os módulos: um por área, com as partes que a fazem. Duas áreas nunca se juntam numa: podem é ter a mesma parte.
    const modulos = new Map(); const moduloDe = new Map();
    const modulo = (id) => { const x = { id, nome: nos.get(id).nome, frase: '', areas: [], blocos: [], itens: {}, precisa: new Set(), serve: new Set() }; modulos.set(id, x); return x; };
    const doBloco = new Map(); // parte → os módulos que ela faz, com a força da ligação
    for (const a of lista(m.areas)) {
      const x = modulo(`area:${a.id}`); x.areas.push(x.id); moduloDe.set(x.id, x.id);
      for (const e of vizinhos(x.id, 'bloco')) if (folhas.some((b) => `bloco:${b.id}` === e.id)) { x.blocos.push(e.id); doBloco.set(e.id, [...(doBloco.get(e.id) || []), { id: x.id, de: e.de, porque: e.porque }]); }
    }
    for (const b of folhas) {
      const id = `bloco:${b.id}`; const l = doBloco.get(id);
      if (l) { l.sort((p, q) => FORCA[q.de] - FORCA[p.de]); moduloDe.set(id, l[0].id); } else { modulo(id).blocos.push(id); moduloDe.set(id, id); doBloco.set(id, [{ id, de: 'dito' }]); }
    }
    const pastasDoBloco = (id) => pastasDe(blocos.find((y) => `bloco:${y.id}` === id));
    for (const x of modulos.values()) {
      x.frase = x.blocos.map((b) => nos.get(b).frase).find(Boolean) || '';
      x.pastas = [...new Set(x.blocos.flatMap(pastasDoBloco))];
    }
    for (const r of lista(m.requisitos)) if (r.area && moduloDe.has(`area:${r.area}`)) moduloDe.set(idReq(r), moduloDe.get(`area:${r.area}`));

    // ---- o resto encontra o seu módulo: pelo que diz, pelo código que nomeia, e só depois pelas palavras
    const vocab = new Map([...modulos.values()].map((x) => {
      const v = new Map(); const soma = (t, p) => { for (const r of raizes(t)) v.set(r, Math.max(v.get(r) || 0, p)); };
      soma(x.nome, 3); for (const b of x.blocos) if (moduloDe.get(b) === x.id) { soma(nos.get(b).nome, 3); soma(nos.get(b).frase, 1.5); }
      const conta = new Map(); const seus = lista(m.requisitos).filter((r) => moduloDe.get(idReq(r)) === x.id);
      for (const r of seus) for (const p of raizes(r.nome)) conta.set(p, (conta.get(p) || 0) + 1);
      for (const [p, n] of conta) if (n >= 2 || seus.length < 6) v.set(p, Math.max(v.get(p) || 0, 1 + Math.min(1, n / 6)));
      return [x.id, v];
    }));
    const raro = (p) => { let n = 0; for (const v of vocab.values()) if (v.has(p)) n += 1; return n ? 3 * Math.log((modulos.size + 1) / n) / Math.log(modulos.size + 1) : 0; };
    const pesos = new Map(); const peso = (p) => { if (!pesos.has(p)) pesos.set(p, raro(p)); return pesos.get(p); };
    /** Os módulos de que um texto fala, do mais certo ao menos. */
    function falaDe(texto, max = 2) {
      const ps = raizes(texto);
      const l = [...vocab].map(([id, v]) => [id, ps.reduce((s, p) => s + (v.get(p) || 0) * peso(p), 0), ps.filter((p) => v.has(p)).length]).filter(([, n]) => n >= 3.5).sort((a, b) => b[1] - a[1]);
      return l.filter(([, n]) => n >= l[0][1] * 0.75).slice(0, max).map(([id, nota]) => ({ id, nota }));
    }
    const doModulo = new Map([...modulos.keys()].map((id) => [id, new Map()])); // módulo → item → { de, porque }
    const pertence = (mod, id, de, porque) => {
      if (!mod || !modulos.has(mod)) return;
      const f = [...modulos.get(mod).areas, ...modulos.get(mod).blocos].map((x) => fios.get(par(x, id))).find(Boolean);
      if (f && !f.sim) return;
      const l = doModulo.get(mod); const antes = l.get(id);
      if (!antes || FORCA[de] > FORCA[antes.de]) l.set(id, { id, de, porque });
    };
    for (const r of lista(m.requisitos)) pertence(moduloDe.get(idReq(r)), idReq(r), 'dito', 'está nesta área');
    for (const x of liga.values()) for (const [eu, outro] of [[x.a, x.b], [x.b, x.a]]) {
      if (/^(area|bloco|requisito):/.test(outro)) continue;
      // Pela parte, a ligação não é mais certa do que a da própria parte ao módulo.
      if (doBloco.has(eu)) for (const y of doBloco.get(eu)) pertence(y.id, outro, FORCA[y.de] < FORCA[x.de] ? y.de : x.de, x.porque);
      else if (moduloDe.has(eu)) pertence(moduloDe.get(eu), outro, x.de, eu.startsWith('requisito:') ? `por causa de «${nos.get(eu).nome}»` : x.porque);
    }
    // Um requisito escrito na plataforma não tem área: é do módulo de que fala.
    for (const r of lista(m.requisitos)) if (!r.area) { const [y] = falaDe(r.tudo || r.nome, 1); if (y) { moduloDe.set(idReq(r), y.id); pertence(y.id, idReq(r), 'talvez', 'falam das mesmas coisas'); } }
    const temCerto = (id) => [...doModulo.values()].some((l) => l.has(id) && l.get(id).de !== 'talvez');
    for (const [tipo, l] of [['decisao', m.decisoes], ['tarefa', m.tarefas], ['jornada', m.jornadas], ['regra', m.regras], ['razao', m.razoes], ['ecra', m.ecras]]) for (const x of lista(l)) {
      const id = `${tipo}:${x.id}`;
      if (temCerto(id)) continue;
      const tudo = `${x.nome} ${x.tudo || x.texto || ''}`;
      if (['decisao', 'tarefa'].includes(tipo)) {
        const fs = nomeados(tudo).ficheiros;
        for (const [b, l1] of doBloco) { const f = fs.find((p) => dentro(p, pastasDoBloco(b))); if (f) for (const y of l1) pertence(y.id, id, y.de === 'talvez' ? 'talvez' : 'lido', `fala de ${f}`); }
        if (temCerto(id)) continue;
      }
      for (const y of falaDe(tudo, tipo === 'razao' ? 3 : 2)) pertence(y.id, id, 'talvez', 'falam das mesmas coisas');
    }

    // ---- um módulo precisa de outro quando uma parte precisa de outra
    for (const l of lista(m.ligacoes)) {
      const [de, para] = [moduloDe.get(`bloco:${l.de}`), moduloDe.get(`bloco:${l.para}`)];
      if (de && para && de !== para) { modulos.get(de).precisa.add(para); modulos.get(para).serve.add(de); }
    }
    for (const x of modulos.values()) {
      const l = [...doModulo.get(x.id).values()];
      x.itens = Object.fromEntries(TIPOS.map(([t]) => [t, t === 'bloco' ? x.blocos.map((id) => { const e = x.areas.map((a) => liga.get(par(a, id))).filter(Boolean).sort((a, b) => FORCA[b.de] - FORCA[a.de])[0]; return { id, de: e?.de || 'dito', porque: e?.porque || '' }; }) : l.filter((y) => y.id.startsWith(`${t}:`)).sort((a, b) => FORCA[b.de] - FORCA[a.de])]));
      x.precisa = [...x.precisa]; x.serve = [...x.serve];
      x.noCodigo = x.itens.requisito.filter((y) => comCodigo.has(y.id)).length;
      // O que falta a um módulo para se ir do porquê ao código sem buracos.
      const certos = (t) => x.itens[t].filter((y) => y.de !== 'talvez').length;
      x.falta = [!certos('razao') && !certos('regra') && 'razao', !certos('jornada') && 'jornada', !x.itens.requisito.length && 'requisito', !x.pastas.length && !x.noCodigo && 'bloco'].filter(Boolean);
    }
    const ordem = [...modulos.values()].sort((a, b) => b.itens.requisito.length - a.itens.requisito.length || a.nome.localeCompare(b.nome, 'pt'));

    /** Tudo o que se liga a uma coisa: o que é dela, e o que lhe vem do módulo. */
    function de(id) {
      const eu = nos.get(id); if (!eu) return null;
      const proprios = vizinhos(id).filter((x) => !x.id.startsWith('area:'));
      const mods = eu.tipo === 'requisito' ? [moduloDe.get(id)].filter(Boolean).map((k) => ({ id: k, de: 'dito' })) : ['area', 'bloco'].includes(eu.tipo) ? [moduloDe.get(id)].filter(Boolean).map((k) => ({ id: k, de: 'dito' })) : [...doModulo].filter(([, l]) => l.has(id)).map(([k, l]) => ({ id: k, de: l.get(id).de, porque: l.get(id).porque }));
      const vistos = new Set([id, ...proprios.map((x) => x.id)]);
      const herdados = [];
      if (!['bloco', 'area'].includes(eu.tipo)) for (const x of mods) for (const [t] of TIPOS) if (!['codigo', 'dados', 'requisito', 'tarefa'].includes(t) && t !== eu.tipo) for (const y of modulos.get(x.id).itens[t]) if (!vistos.has(y.id)) { vistos.add(y.id); herdados.push({ ...y, modulo: x.id }); }
      return { no: eu, modulos: mods, proprios, herdados };
    }
    /** O caminho de uma função, para trás: que requisitos a nomeiam, ou de que módulo é o ficheiro dela. */
    function doCodigo(path, nome = '') {
      const id = `codigo:${path}#${nome}`;
      const [b] = folhas.map((x) => [x.id, Math.max(0, ...pastasDe(x).filter((p) => dentro(path, [p])).map((p) => p.length))]).filter(([, n]) => n).sort((p, q) => q[1] - p[1])[0] || [];
      return { requisitos: nos.has(id) ? vizinhos(id, 'requisito') : [], modulo: b ? moduloDe.get(`bloco:${b}`) : '' };
    }
    const porConfirmar = ordem.flatMap((x) => [
      ...x.itens.bloco.filter((y) => y.de === 'talvez').flatMap((y) => x.areas.map((a) => liga.get(par(a, y.id))).filter((e) => e?.de === 'talvez').map((e) => ({ modulo: x.id, a: e.a.startsWith('area:') ? e.a : e.b, b: y.id, porque: e.porque }))),
      ...['razao', 'regra', 'jornada', 'decisao', 'ecra'].flatMap((t) => x.itens[t].filter((y) => y.de === 'talvez').map((y) => ({ modulo: x.id, a: x.areas[0] || x.blocos[0], b: y.id, porque: y.porque }))),
    ]);
    return { nos, modulos: ordem, modulo: (id) => modulos.get(id) || null, moduloDe: (id) => moduloDe.get(id) || '', de, doCodigo, falaDe, porConfirmar, noCodigo: (chave) => comCodigo.has(`requisito:${chave}`), leu: Boolean(indice), contas: { requisitos: lista(m.requisitos).length, noCodigo: comCodigo.size } };
  }

  /**
   * O projecto tal como está guardado, na forma que `fazer` lê. O browser e o servidor passam por aqui.
   * `n`: project.nova já lido; `snap`: o que se leu do repositório; `perguntas`: as do canvas.
   */
  function deProjecto({ n = {}, snap = {}, daqui = [], perguntas = [], regras = null, tarefas = [], ecras = [], indice = null, nomeArea = (s) => s.title || s.capability }) {
    const c = n.canvas?.[''] || {}; const respostas = (c.emUso || c.rascunho)?.respostas || {};
    const casos = (r) => lista(r.scenarios).map((x) => `${x.when || ''} ${x.then || ''}`).join(' ');
    const tudo = (r) => [r.title, r.condition, r.shall, r.description, r.code, r.verification, casos(r)].filter(Boolean).join(' ');
    const rot = (k) => n.rotulos?.[k] || {};
    const fora = (r) => ['test_case', 'out_of_scope'].includes(r.type);
    const jornadas = [...lista(n.jornadas)].sort((a, b) => lista(b.desenho?.passos).length - lista(a.desenho?.passos).length).filter((j, i, l) => l.findIndex((x) => liso(x.titulo).trim() === liso(j.titulo).trim()) === i);
    const caso = snap?.canvas?.blocks?.case?.say;
    return {
      razoes: [...(caso ? [{ id: 'caso', nome: 'Caso de negócio', texto: caso }] : []), ...perguntas.filter((q) => respostas[q.id]?.texto).map((q) => ({ id: q.id, nome: q.nome, texto: respostas[q.id].texto }))],
      regras: lista(regras || n.regras).filter((r) => !r.requisito).map((r) => ({ id: r.id, nome: r.texto, texto: r.quem ? `Quem a pode mudar: ${r.quem}` : '' })),
      jornadas: jornadas.map((j) => ({ id: j.id, nome: j.titulo, texto: [j.quem, ...lista(j.desenho?.passos).map((p) => p.nome), ...(j.desenho ? [] : lista(j.passos).map(String))].filter(Boolean).join('. '), passos: lista(j.desenho?.passos) })),
      areas: lista(snap?.requirements).filter((s) => lista(s.requirements).length).map((s) => ({ id: s.capability, nome: nomeArea(s) })),
      requisitos: [
        ...lista(snap?.requirements).flatMap((s) => lista(s.requirements).filter((r) => !fora(r)).map((r) => ({ chave: `${s.capability}/${r.id || r.title}`, numero: r.id || '', area: s.capability, nome: r.title, texto: r.shall || r.description || '', tudo: tudo(r), serve: rot(`${s.capability}/${r.id || r.title}`).serve || '' }))),
        ...lista(daqui).filter((r) => r.source !== 'openspec' && !fora(r)).map((r) => ({ chave: r.id, numero: r.id, area: '', nome: r.title, texto: r.shall || r.description || '', tudo: tudo(r), serve: rot(r.id).serve || '' })),
      ],
      ecras: lista(ecras).map((e) => ({ id: e.id, nome: e.titulo, texto: '', serve: e.serve || '', jornada: e.jornada || '' })),
      blocos: lista(n.blocos), ligacoes: lista(n.ligacoes),
      decisoes: lista(snap?.decisions).filter((d) => !['proposed', 'rejected', 'superseded'].includes(d.status)).map((d) => ({ id: d.file, nome: String(d.title || '').replace(/^\d+\.\s*/, ''), texto: String(d.decision || '').split('\n')[0], tudo: Object.values(d).flat().filter((x) => typeof x === 'string' || typeof x === 'object').map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ') })),
      tarefas: lista(tarefas).filter((t) => t.status !== 'cancelled').map((t) => ({ id: t.id, nome: t.title, texto: '', tudo: `${t.title} ${t.descriptionMarkdown || t.description || ''}`, requisitos: lista(t.linkedRequirementIds), serve: n.servem?.[t.id] || '' })),
      fios: lista(n.fios), indice,
    };
  }

  const nomeTipo = (t, n = 1) => { const x = TIPOS.find(([k]) => k === t); return x ? x[n === 1 ? 2 : 3] : t; };
  return { TIPOS, liso, nomeTipo, nomeados, raizes, nomeIgual, fazer, deProjecto };
}));
