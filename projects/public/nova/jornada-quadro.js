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
  const MAX = { raias: 10, passos: 40, ligacoes: 80, colunas: 40, nome: 60, texto: 3000 };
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
      id: p.id, raia: p.raia, col: Math.max(0, Math.min(MAX.colunas - 1, Math.round(Number(p.col) || 0))), tipo: TIPOS.some(([k]) => k === p.tipo) ? p.tipo : 'faz', nome: texto(p.nome, 200) || 'Sem nome', texto: texto(p.texto, MAX.texto), nota: texto(p.nota, 300), bloco: texto(p.bloco, 60),
      requisitos: [...new Set(lista(p.requisitos).map((x) => texto(x, 120)).filter(Boolean))].slice(0, 12),
    }));
    const ids = new Set(passos.map((p) => p.id));
    const ligacoes = lista(d.ligacoes).filter((l) => l && l.de !== l.para && ids.has(l.de) && ids.has(l.para)).slice(0, MAX.ligacoes).map((l) => ({ de: l.de, para: l.para, frase: texto(l.frase, 120), linha: ['emphasis', 'dashed', 'security'].includes(l.linha) ? l.linha : '' }));
    return { raias, passos, ligacoes };
  }

  /** «Quem: o que faz». Sem os dois pontos, o passo é de quem faz a jornada. */
  const lerPasso = (p) => { const m = String(p).match(/^([^:]{2,40}):\s*(.+)$/); return m ? { quem: m[1].trim(), faz: m[2] } : { quem: '', faz: String(p) }; };

  /* ---- um passo é uma acção, numa frase curta; o resto lê-se ao lado, inteiro */

  // ponytail: uma lista de verbos, não um analisador. Um verbo que falte deixa duas acções num passo, com o texto todo; junta-se aqui.
  const VERBOS = new Set('abre aceita acaba acede acrescenta activa actualiza agenda altera anula apaga aparece aprova arquiva arrasta assina associa avisa aguarda bloqueia busca calcula cancela carrega chama chega cobra coloca começa compara confirma confirmam consulta continua converte copia corrige corre cria decide define deixa descarrega desenha devolve digita divide diz edita encontra entra entrega envia escolhe escreve espera explica exporta faz fecha fica filtra gera grava guarda identifica importa imprime indica informa inicia insere instala introduz junta lança lê leva liga limpa localiza manda marca mostra muda notifica obtém ordena paga parte passa pede percebe permite pergunta põe prepara preenche procura propõe publica recebe recolhe recusa regista rejeita remove renova repete repõe responde retira reserva resume rever revê sai selecciona seleciona separa soma sugere telefona tenta termina testa tira toca traz trata troca usa valida vai vê verifica volta vota'.split(' '));
  // Também são nomes («nome e marca»): sozinhos, depois de «e», não chegam para dividir.
  const TAMBEM_NOMES = new Set(['marca', 'agenda', 'busca', 'consulta', 'copia', 'entrega', 'espera', 'junta', 'parte', 'pergunta', 'procura', 'reserva', 'soma', 'troca', 'volta', 'liga', 'cobra', 'usa']);
  const CONDICAO = /^(se|quando|caso|ao|enquanto|sempre que|assim que|depois de|antes de|sem|para|na|no|nas|nos|à|às|a cada|em|de|durante|até)\s/i;
  const DENTRO = /(^|\s)(se|quando|caso|enquanto|que|porque|onde|cujo|cuja|para)\s/i;
  const semParenteses = (t) => { let antes; let s = t; do { antes = s; s = s.replace(/\s*\([^()]*\)/g, ''); } while (s !== antes); return s; };
  /** O que vem a seguir é outra acção? «guarda a hora», «o dono recebe um aviso». */
  function eAccao(t, aSolta = false) {
    // «Sem resposta, o dono recebe um aviso»: a condição vai com a acção que manda.
    const cond = !aSolta && CONDICAO.test(t) && semParenteses(t).indexOf(', ');
    if (cond > 0) return eAccao(semParenteses(t).slice(cond + 2));
    const p = semParenteses(t).toLowerCase().replace(/^(senão|caso contrário|se não),\s+/, '').replace(/^(não|nunca|depois|só)\s+/, '').split(/\s+/).slice(0, 5).map((x) => x.replace(/-(se|lhe|lhes|o|a|os|as|lo|la|me|nos)$/, '').replace(/[.,;:!?»]+$/, ''));
    if (/^(o|a|os|as|um|uma|cada)$/.test(p[0])) return VERBOS.has(p[2]) || VERBOS.has(p[3]) || (p[2] === 'é' && /d[oa]s?$/.test(p[3] || ''));
    return VERBOS.has(p[0]) && !(aSolta && TAMBEM_NOMES.has(p[0]) && !/^(o|a|os|as|um|uma)$/.test(p[1] || ''));
  }
  /** As acções de um texto, por ordem. Nada se perde: o que não é uma acção fica com a anterior. */
  function accoes(t) {
    const partes = [];
    let inicio = 0;
    let fundo = 0;
    for (let i = 0; i < t.length; i += 1) {
      if ('(«"'.includes(t[i]) && !(t[i] === '"' && fundo)) { fundo += 1; continue; }
      if (')»"'.includes(t[i])) { fundo = Math.max(0, fundo - 1); continue; }
      if (fundo) continue;
      const resto = t.slice(i);
      const m = resto.match(/^[.;]\s+(?:(?:e|depois|a seguir),?\s+)?|^,?\s+(?:e\s+)?(?:depois|a seguir|então),?\s+|^,?\s+e\s+|^,\s+/i);
      if (!m) continue;
      const seguinte = resto.slice(m[0].length);
      const actual = semParenteses(t.slice(inicio, i)).split(/[.;]\s+/).pop().trim();
      const frase = /^[.;]/.test(m[0]);
      const virgula = m[0].startsWith(',');
      // Dentro de um «se…» ou de um «que…», o «e» liga condições, não acções.
      const presa = !frase && (/^(senão|caso contrário|se não)$/i.test(actual) || (CONDICAO.test(actual) && !actual.includes(',')) || (!virgula && DENTRO.test(actual.split(',').pop())));
      if (!actual || presa || !eAccao(seguinte, !frase)) continue;
      partes.push(t.slice(inicio, i + (t[i] === '.' ? 1 : 0)).trim());
      i += m[0].length - 1;
      inicio = i + 1;
    }
    partes.push(t.slice(inicio).trim());
    return partes.filter(Boolean);
  }
  const LIGA = 'a|o|as|os|um|uma|e|ou|de|do|da|dos|das|em|no|na|nos|nas|ao|à|aos|às|por|pelo|pela|com|sem|para|que|se|quando|porque|até|entre|sobre|como|mais|a partir|de acordo|por causa|dentro|antes|depois';
  const NEM_VERBO = 'está|estão|é|são|foi|foram|tem|têm|ser|estar|já|não';
  const PENDURADA = new RegExp(`(?:^|[\\s,;:])(?:${LIGA}|${NEM_VERBO})$`, 'i');
  /** Um nome do código («instagram_publicar») fica como é. */
  const comMaiuscula = (t) => (/^\w*_/.test(t) ? t : t[0].toUpperCase() + t.slice(1));
  /** Uma frase curta que acaba onde a ideia acaba: nunca a meio, nunca com reticências. */
  function nomeCurto(t) {
    let s = semParenteses(t).replace(/`/g, '').replace(/\s+/g, ' ').trim().replace(/[\s.,;:…]+$/, '');
    if (s.length <= MAX.nome) return s;
    // «Se já pagou, recebe o recibo»: o passo é receber; a condição lê-se no texto.
    const cond = CONDICAO.test(s) && s.indexOf(', ');
    if (cond > 0 && s.length - cond > 14) { s = s.slice(cond + 2); s = comMaiuscula(s); if (s.length <= MAX.nome) return s; }
    const ate = s.slice(0, MAX.nome + 1);
    const fim = (r) => [...ate.matchAll(r)].map((m) => m.index).filter((i) => i >= 14).pop();
    let corte = [...ate.matchAll(/[.;:](?=\s|$)/g)].map((m) => m.index).find((i) => i >= 5) || fim(/[,;:.—–](?=\s|$)/g) || fim(new RegExp(`\\s(?=(?:${LIGA})\\s)`, 'gi')) || ate.lastIndexOf(' ');
    if (corte <= 0) corte = MAX.nome;
    let nome = s.slice(0, corte).trim();
    while (PENDURADA.test(nome)) nome = nome.replace(PENDURADA, '').trim();
    return nome || s.slice(0, MAX.nome);
  }
  /** Um texto comprido em passos: uma acção cada um, com nome curto e o texto inteiro quando diz mais. */
  function partir(t, dividir = true) {
    const limpo = String(t ?? '').replace(/\s+/g, ' ').trim();
    const maiuscula = /^[A-ZÀ-Ú]/.test(limpo);
    return (dividir ? accoes(limpo) : [limpo]).map((p) => {
      const parte = maiuscula ? comMaiuscula(p) : p;
      const nome = nomeCurto(parte);
      return { nome, texto: nome === parte.replace(/[\s.,;:]+$/, '') ? '' : parte };
    }).filter((p) => p.nome);
  }
  /** O mesmo num passo já desenhado: os que nascem ficam a seguir, e o que vinha depois anda para a frente. */
  function partirPasso(d, id) {
    const p = d.passos.find((x) => x.id === id);
    const partes = p ? partir(p.texto || p.nome) : [];
    if (!p) return d;
    const mais = partes.length - 1;
    const cabe = d.passos.length + mais <= MAX.passos && Math.max(...d.passos.map((x) => x.col)) + mais < MAX.colunas;
    const [primeira, ...outras] = cabe ? partes : partir(p.texto || p.nome, false);
    let n = 0;
    const novos = outras.map((x, i) => { do n += 1; while (d.passos.some((y) => y.id === `${id.slice(0, 70)}-${n}`)); return { ...p, ...x, id: `${id.slice(0, 70)}-${n}`, col: p.col + i + 1, nota: '', requisitos: [] }; });
    const cadeia = [id, ...novos.map((x) => x.id)];
    return normalizar({
      raias: d.raias,
      passos: d.passos.flatMap((x) => (x === p ? [{ ...p, ...primeira }, ...novos] : [{ ...x, col: x.col > p.col ? x.col + novos.length : x.col }])),
      ligacoes: [...d.ligacoes.map((l) => (l.de === id ? { ...l, de: cadeia[cadeia.length - 1] } : l)), ...novos.map((x, i) => ({ de: cadeia[i], para: x.id }))],
    });
  }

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
    const linhas = lista(passos).slice(0, MAX.passos).map((p) => { const x = lerPasso(p); return { quem: x.quem || quem || 'Quem usa', faz: x.faz }; });
    const dividir = linhas.flatMap((x) => partir(x.faz)).length <= MAX.passos;
    const feitos = linhas.flatMap((x) => partir(x.faz, dividir).map((p) => ({ ...p, quem: x.quem })))
      .map((p, i) => ({ id: `passo-${i + 1}`, raia: raia(p.quem), col: i, tipo: nosso.has(chave(p.quem)) ? 'responde' : 'faz', nome: p.nome, texto: p.texto }));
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
    return [`${j.quem}: ${j.titulo}.`, `${(j.desenho ? passosDe({ ...j.desenho, passos: j.desenho.passos.map((p) => ({ ...p, nome: p.texto || p.nome })) }) : j.passos).join('. ')}.`, custos.length && `O que se sabe de quem a vive: ${custos.join('; ')}.`, j.falha && `Se correr mal: ${j.falha}`].filter(Boolean).join(' ');
  }

  function paraQuadro(d, titulo = '') {
    const requisitos = Object.fromEntries(d.passos.filter((p) => p.requisitos?.length).map((p) => [p.id, p.requisitos]));
    return {
      diagram_type: 'workflow',
      meta: { title: titulo || 'Jornada', canvas: { columns: MAX.colunas, ...(Object.keys(requisitos).length ? { requirements: requisitos } : {}) } },
      lanes: d.raias.map((r) => ({ id: r.id, label: r.nome })),
      nodes: d.passos.map((p) => ({ id: p.id, lane: p.raia, col: p.col, type: p.tipo, label: p.nome, ...(p.texto ? { texto: p.texto } : {}), ...(p.nota ? { sublabel: p.nota } : {}), ...(p.bloco ? { bloco: p.bloco } : {}) })),
      edges: d.ligacoes.map((l) => ({ from: l.de, to: l.para, ...(l.frase ? { label: l.frase } : {}), ...(l.linha ? { variant: l.linha } : {}) })),
    };
  }

  /** O que está no quadro, na forma em que se guarda. */
  function deQuadro(t) {
    const d = typeof t === 'string' ? JSON.parse(t) : t;
    const requisitos = d.meta?.canvas?.requirements || {};
    return {
      raias: lista(d.lanes).map((r) => ({ id: r.id, nome: r.label })),
      passos: lista(d.nodes).map((p) => ({ id: p.id, raia: p.lane, col: p.col, tipo: p.type, nome: p.label, texto: p.texto, nota: p.sublabel, bloco: p.bloco, requisitos: requisitos[p.id] })),
      ligacoes: lista(d.edges).map((l) => ({ de: l.from, para: l.to, frase: l.label, linha: l.variant })),
    };
  }

  /** O que falta pensar, uma coisa de cada vez, pela ordem em que se pensa numa pessoa. */
  function falta(d, { falha = '' } = {}, existe = null) {
    const diz = (texto, p = null) => ({ texto, passo: p?.id || '' });
    if (!d.passos.length) return diz('O que faz esta pessoa primeiro? Toque duas vezes na raia dela.');
    const sozinha = d.raias.find((r) => !d.passos.some((p) => p.raia === r.id));
    if (sozinha) return diz(`«${sozinha.nome}» ainda não faz nada. Falta um passo, ou não entra nesta jornada?`);
    const perdeu = existe && d.passos.find((p) => (p.bloco && !existe.blocos.has(p.bloco)) || p.requisitos.some((r) => !existe.requisitos.has(r)));
    if (perdeu) return diz(`«${perdeu.nome}» estava ligado a uma coisa que se apagou. Desligue-a ou escolha outra, em «Ligações».`, perdeu);
    const cortado = d.passos.find((p) => /(…|\.\.\.)$/.test(p.texto || p.nome));
    if (cortado) return diz(`«${cortado.nome}» acaba a meio. Escreva o resto em «Texto completo».`, cortado);
    const solto = d.passos.length > 1 && d.passos.find((p) => !d.ligacoes.some((l) => l.de === p.id || l.para === p.id));
    if (solto) return diz(`«${solto.nome}» está solto. O que acontece antes, e o que acontece depois?`, solto);
    if (d.raias.length < 2) return diz('Quem mais entra nisto? Quem atende, quem prepara, quem fica a saber.');
    if (!d.passos.some((p) => p.tipo === 'custa')) return diz('Onde é que isto custa hoje? Marque um passo como «Onde custa»: é aí que a aplicação pode ajudar.');
    if (!d.passos.some((p) => p.tipo === 'fim')) return diz('Como sabe esta pessoa que conseguiu? Termine com um passo «Conseguiu».');
    const escolha = d.passos.find((p) => p.tipo === 'decide' && d.ligacoes.filter((l) => l.de === p.id).length < 2);
    if (escolha) return diz(`«${escolha.nome}» é uma escolha, e só tem uma saída. O que acontece na outra?`, escolha);
    if (!falha && !d.passos.some((p) => p.tipo === 'decide')) return diz('E se correr mal? Junte uma escolha com dois caminhos, ou diga-o em «Mudar o objectivo».');
    const semBloco = d.passos.find((p) => p.tipo === 'responde' && !p.bloco);
    if (semBloco) return diz(`Que parte da aplicação faz «${semBloco.nome}»? Escolha-a em «Ligações».`, semBloco);
    const semReq = d.passos.find((p) => p.tipo === 'responde' && !p.requisitos.length);
    if (semReq) return diz(`«${semReq.nome}» ainda não é um requisito. Crie-o ou ligue-o em «Ligações».`, semReq);
    return diz('A jornada está de pé. Leia-a em voz alta a quem a vive, e aprove-a.');
  }

  const dica = (...a) => falta(...a).texto;

  /** A mesma história: quem, o que faz e por que ordem. Chegar um bloco para o lado, ou ligá-lo a um requisito, não a muda. */
  function mesmaHistoria(a, b) {
    const conta = (d) => {
      const cols = [...new Set(d.passos.map((p) => p.col))].sort((x, y) => x - y);
      const porId = (x, y) => (x[0] < y[0] ? -1 : 1);
      return JSON.stringify([d.raias.map((r) => [r.id, r.nome]).sort(porId), d.passos.map((p) => [p.id, p.raia, cols.indexOf(p.col), p.tipo, p.nome, p.texto, p.nota]).sort(porId), d.ligacoes.map((l) => [`${l.de}>${l.para}`, l.frase, l.linha]).sort(porId)]);
    };
    return conta(a) === conta(b);
  }

  /** Uma pessoa ou parte mudou de nome: a raia dela vai atrás. */
  function renomear(j, de, para) {
    if (!chave(de) || !texto(para, 80) || de === para) return;
    if (chave(j.quem) === chave(de)) j.quem = para;
    const raias = lista(j.desenho?.raias).filter((r) => chave(r.nome) === chave(de));
    if (!raias.length) return;
    for (const r of raias) r.nome = texto(para, 80);
    j.passos = passosDe(j.desenho);
  }

  return { TIPOS, MAX, normalizar, deTexto, desenhoDe, passosDe, paraQuadro, deQuadro, lerPasso, partir, partirPasso, resumo, falta, dica, mesmaHistoria, renomear };
}));
