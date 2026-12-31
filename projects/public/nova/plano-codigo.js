/**
 * O plano do código: do que o sistema é até ao que cada pedido manda escrever. Seis passos, cada um feito do anterior:
 * os ecrãs, a estrutura (os módulos e quem precisa de quem), a tecnologia, os repositórios que ajudam, as peças de
 * código (classes, interfaces, funções, páginas) e os pedidos. Cada coisa diz de que artefactos do projecto veio
 * (`serve`), e por isso sabe-se o que rever quando um deles muda.
 *
 * Os pedidos não os escreve a IA: saem do plano, sempre da mesma maneira. Cada um diz o que escrever, o que não
 * escrever, e de que faz parte.
 *
 * Puro: o mesmo no browser, no servidor e nos testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.PlanoCodigo = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const lista = (v) => (Array.isArray(v) ? v : []);
  const texto = (v, max = 400) => String(v ?? '').replace(/\r/g, '').trim().slice(0, max);
  const linha = (v, max = 300) => texto(String(v ?? '').replace(/\s+/g, ' '), max);
  const linhas = (v, n = 12, max = 200) => (Array.isArray(v) ? v : String(v ?? '').split('\n')).map((x) => linha(x, max)).filter(Boolean).slice(0, n);
  const um = (v, l) => (l.some(([k]) => k === v) ? v : '');

  const PASSOS = [
    { id: 'ecras', nome: 'Ecrãs', pergunta: 'Que ecrãs e páginas existem, de que tipo é cada um, e para onde se vai de cada um?' },
    { id: 'estrutura', nome: 'Estrutura', pergunta: 'De que módulos é feito, o que faz cada um, e quem precisa de quem?' },
    { id: 'tecnologia', nome: 'Tecnologia', pergunta: 'Em que linguagem, com que framework e com que bibliotecas?' },
    { id: 'repositorios', nome: 'Repositórios', pergunta: 'Onde fica o código, e que outros repositórios ajudam a escrevê-lo?' },
    { id: 'pecas', nome: 'Classes e interfaces', pergunta: 'Que classes, interfaces e funções se escrevem, em que ficheiro, e o que não faz cada uma?' },
    { id: 'pedidos', nome: 'Pedidos', pergunta: 'O que se manda escrever em cada pedido, e por que ordem?' },
  ];
  const TIPOS_ECRA = [
    ['entrada', 'Entrada', 'Onde se chega: entrar, criar conta, escolher por onde começar.'], ['painel', 'Painel', 'O que precisa de atenção agora, junto.'],
    ['lista', 'Lista', 'Muitas coisas iguais: procurar, filtrar, escolher uma.'], ['detalhe', 'Detalhe', 'Uma coisa só, com tudo o que se pode fazer com ela.'],
    ['formulario', 'Formulário', 'Escrever ou mudar uma coisa, e gravar.'], ['passos', 'Passo a passo', 'Uma tarefa que se faz por ordem, até ao fim.'],
    ['leitura', 'Página de leitura', 'Só se lê: apresentação, ajuda, condições.'], ['definicoes', 'Definições', 'O que se escolhe uma vez.'], ['janela', 'Janela', 'Abre por cima de outro ecrã, e fecha.'],
  ];
  /** De fora para dentro. `pode`: de que tipos pode precisar. As regras não conhecem ninguém. */
  const TIPOS_MODULO = [
    ['ecras', 'Ecrãs', 'O que se vê e em que se toca.', ['casos', 'comum', 'ecras']], ['casos', 'Casos de uso', 'O que se faz, passo a passo, sem saber como se mostra nem onde se guarda.', ['regras', 'comum', 'casos']],
    ['regras', 'Regras', 'O que é sempre verdade no negócio. Não conhece ecrãs, base de dados nem serviços.', ['comum', 'regras']],
    ['dados', 'Dados', 'Onde e como se guarda. Cumpre o que os casos de uso pedem.', ['regras', 'casos', 'comum', 'dados']], ['fora', 'Ligações a fora', 'Pagamentos, mensagens, mapas: um tradutor por serviço.', ['regras', 'casos', 'comum']],
    ['comum', 'Comum', 'O que todos usam e não sabe nada do negócio.', ['comum']], ['arranque', 'Arranque', 'Junta tudo e põe a correr. É o único que conhece todos.', ['ecras', 'casos', 'regras', 'dados', 'fora', 'comum']],
  ];
  const TIPOS_PECA = [
    ['pagina', 'Página'], ['componente', 'Componente'], ['classe', 'Classe'], ['interface', 'Interface'], ['funcao', 'Função'], ['tipo', 'Tipo de dados'], ['tabela', 'Tabela'], ['rota', 'Rota'], ['teste', 'Teste'], ['config', 'Configuração'],
  ];
  const USOS = [
    ['copiar', 'Ver como está feito', 'A IA lê-o para seguir a mesma maneira de escrever. Não copia ficheiros.'], ['biblioteca', 'Usar como biblioteca', 'O sistema novo depende dele: instala-se, e não se copia.'],
    ['partes', 'Trazer partes do código', 'Trazem-se só as partes que disser, com o aviso de licença.'], ['ferramenta', 'Ferramenta para a IA', 'Geradores, scripts ou regras que a IA usa enquanto escreve.'],
  ];
  const LETRA = { ecras: 'E', modulos: 'M', pecas: 'C', repos: 'K' };
  const MAX = { ecras: 120, modulos: 48, pecas: 500, repos: 12 };
  /** A versão do leitor do código (lib/codigo-lido.js). Sobe quando ele aprende a ler mais uma coisa. 2: em que se toca. */
  const LEITOR = 2;
  const nomeDe = (l, k) => l.find(([x]) => x === k)?.[1] || '';

  // ---- o que se guarda ------------------------------------------------------------------------------------
  /** `h`: a marca do que o artefacto dizia quando se planeou. Se mudou, a coisa está por rever. */
  const serve = (v) => { const ha = new Set(); return lista(v).map((x) => (typeof x === 'string' ? { id: x, h: '' } : { id: texto(x?.id, 160), h: texto(x?.h, 12), ...(x?.auto ? { auto: true } : {}) })).filter((x) => x.id && !ha.has(x.id) && ha.add(x.id)).slice(0, 60); };
  /** Onde está no código, quando já lá está: o ficheiro ou as pastas, a linha, e se entretanto saiu. */
  const cod = (v) => (v && typeof v === 'object' && texto(v.chave) ? { chave: texto(v.chave, 300), fic: texto(v.fic, 300), l: Math.max(0, Math.round(Number(v.l) || 0)), fontes: [...new Set(lista(v.fontes).map((p) => texto(p, 300)).filter(Boolean))].slice(0, 40), n: Math.max(0, Math.round(Number(v.n) || 0)), linhas: Math.max(0, Math.round(Number(v.linhas) || 0)), h: texto(v.h, 12), saiu: v.saiu === true, visto: v.visto === true, dito: v.dito === true } : null);
  const base = (x) => ({ id: texto(x.id, 60), codigo: /^[A-Z]\d{1,3}$/.test(x.codigo) ? x.codigo : '', nome: linha(x.nome, 120) || 'Sem nome', faz: linha(x.faz, 500), serve: serve(x.serve), de: ['ia', 'codigo'].includes(x.de) ? x.de : 'pessoa', cod: cod(x.cod), muda: linha(x.muda, 900) });
  /** As fotografias de um ecrã, como a aplicação o mostra hoje. `h`: o que o código dele dizia quando se tirou. */
  const fotos = (v) => lista(v).map((x) => ({ id: texto(x?.id, 60), tam: x?.tam === 'largo' ? 'largo' : 'tele', de: ['mao', 'endereco', 'pagina', 'repositorio'].includes(x?.de) ? x.de : 'mao', fic: texto(x?.fic, 300), s: texto(x?.s, 64), h: texto(x?.h, 12), em: texto(x?.em, 40), por: linha(x?.por, 80) })).filter((x) => x.id || x.fic).slice(0, 6);
  const ids = (v, n = 40) => [...new Set(lista(v).map((x) => texto(x, 60)).filter(Boolean))].slice(0, n);
  /** Em que se toca num ecrã, e o que isso abre. `para` vazio: fica-se no mesmo. `de`: lido do código ou do desenho, ou dito por alguém. */
  const cliques = (v) => { const ha = new Set(); return lista(v).map((k) => ({ id: texto(k?.id, 80), em: linha(k?.em, 80), para: texto(k?.para, 60), de: ['codigo', 'desenho', 'pessoa'].includes(k?.de) ? k.de : 'pessoa' })).filter((k) => k.id && (k.em || k.para) && !ha.has(k.id) && ha.add(k.id)).slice(0, 40); };
  const FORMAS = {
    ecras: (x) => ({ ...base(x), cliques: cliques(x.cliques), desenhoLido: texto(x.desenhoLido, 80), tipo: um(x.tipo, TIPOS_ECRA) || 'detalhe', quem: linha(x.quem, 80), mostra: linhas(x.mostra), accoes: linhas(x.accoes), vai: ids(x.vai), desenho: texto(x.desenho, 160), caminho: linha(x.caminho, 200), vivo: linha(x.vivo, 400), fotos: fotos(x.fotos), desenhoFic: /^yourlab\/mockup\/[\w.-]+\.html$/.test(x.desenhoFic || '') ? x.desenhoFic : '' }),
    modulos: (x) => ({ ...base(x), tipo: um(x.tipo, TIPOS_MODULO) || 'casos', naoFaz: linha(x.naoFaz, 400), usa: ids(x.usa), ecras: ids(x.ecras, 80), pasta: linha(x.pasta, 160).replace(/^\.?\//, '').replace(/\/$/, '') }),
    pecas: (x) => ({ ...base(x), tipo: um(x.tipo, TIPOS_PECA) || 'classe', modulo: texto(x.modulo, 60), ficheiro: linha(x.ficheiro, 240).replace(/^\.?\//, ''), naoFaz: linha(x.naoFaz, 400), metodos: lista(x.metodos).map((m) => ({ assinatura: linha(m?.assinatura, 220), faz: linha(m?.faz, 240) })).filter((m) => m.assinatura).slice(0, 40), usa: ids(x.usa, 60), cumpre: texto(x.cumpre, 60), ecra: texto(x.ecra, 60) }),
    repos: (x) => ({ ...base(x), endereco: linha(x.endereco, 200), uso: um(x.uso, USOS) || 'copiar', oque: linha(x.oque, 400), licenca: linha(x.licenca, 60), privado: x.privado === true }),
  };
  const biblioteca = (b) => ({ nome: linha(b?.nome, 80), pacote: linha(b?.pacote, 120), para: linha(b?.para, 200), versao: linha(b?.versao, 40), licenca: linha(b?.licenca, 60), estado: ['existe', 'falta'].includes(b?.estado) ? b.estado : '' });
  const opcao = (o) => ({ id: texto(o.id, 60), nome: linha(o.nome, 120) || 'Sem nome', linguagem: linha(o.linguagem, 80), framework: linha(o.framework, 120), dados: linha(o.dados, 120), ecossistema: ['npm', 'pypi', 'pub'].includes(o.ecossistema) ? o.ecossistema : 'outro', bibliotecas: lista(o.bibliotecas).map(biblioteca).filter((b) => b.nome).slice(0, 40), paradigma: linha(o.paradigma, 400), regras: linhas(o.regras, 12, 260), ganha: linha(o.ganha, 400), custa: linha(o.custa, 400), recomendada: o.recomendada === true, de: ['ia', 'codigo'].includes(o.de) ? o.de : 'pessoa' });

  function normalizar(c) {
    if (!c || typeof c !== 'object') return null;
    const out = {};
    for (const k of Object.keys(FORMAS)) { const ha = new Set(); out[k] = lista(c[k]).filter((x) => x && texto(x.id)).map(FORMAS[k]).filter((x) => !ha.has(x.id) && ha.add(x.id)).slice(0, MAX[k]); }
    // Só se aponta para o que existe: apagar uma coisa tira-a de onde era precisa.
    const ha = Object.fromEntries(Object.keys(FORMAS).map((k) => [k, new Set(out[k].map((x) => x.id))]));
    for (const e of out.ecras) {
      e.cliques = e.cliques.filter((k) => !k.para || ha.ecras.has(k.para));
      e.vai = [...new Set([...e.vai, ...e.cliques.map((k) => k.para)])].filter((x) => ha.ecras.has(x) && x !== e.id);
    }
    for (const m of out.modulos) { m.usa = m.usa.filter((x) => ha.modulos.has(x) && x !== m.id); m.ecras = m.ecras.filter((x) => ha.ecras.has(x)); }
    for (const p of out.pecas) { p.usa = p.usa.filter((x) => ha.pecas.has(x) && x !== p.id); if (!ha.pecas.has(p.cumpre) || p.cumpre === p.id) p.cumpre = ''; if (!ha.modulos.has(p.modulo)) p.modulo = ''; if (!ha.ecras.has(p.ecra)) p.ecra = ''; }
    const opcoes = lista(c.tecnologia?.opcoes).filter((o) => o && texto(o.id)).map(opcao).slice(0, 6);
    return {
      ...out,
      tecnologia: { opcoes, escolhida: opcoes.some((o) => o.id === c.tecnologia?.escolhida) ? c.tecnologia.escolhida : '', porque: linha(c.tecnologia?.porque, 600), por: linha(c.tecnologia?.por, 80), em: texto(c.tecnologia?.em, 40) },
      falta: Object.fromEntries(['ecras', 'estrutura', 'tecnologia', 'pecas'].map((k) => [k, linhas(c.falta?.[k], 8, 300)])),
      // Quantas vezes mudou cada passo, e com que versão dos anteriores se fez.
      v: Object.fromEntries(PASSOS.map(({ id }) => [id, Math.max(0, Math.round(Number(c.v?.[id]) || 0))])),
      base: Object.fromEntries(Object.entries(c.base || {}).filter(([k]) => PASSOS.some((p) => p.id === k)).map(([k, x]) => [k, Object.fromEntries(Object.entries(x || {}).map(([a, n]) => [a, Math.round(Number(n) || 0)]))])),
      certo: Object.fromEntries(PASSOS.filter(({ id }) => c.certo?.[id] !== undefined).map(({ id }) => [id, Math.round(Number(c.certo[id]) || 0)])),
      ordem: c.ordem === 'modulo' ? 'modulo' : 'ecra',
      temCodigo: c.temCodigo === true,
      // A última leitura do código que já existe (lib/codigo-lido.js): quando, e o que contou.
      lido: c.lido && typeof c.lido === 'object' ? { em: texto(c.lido.em, 40), sha: texto(c.lido.sha, 64), por: linha(c.lido.por, 80), ...Object.fromEntries(['ficheiros', 'linhas', 'pecasFora', 'testesSoltos', 'modulosFora', 'leitor'].map((k) => [k, Math.max(0, Math.round(Number(c.lido[k]) || 0))])), dificuldades: linhas(c.lido.dificuldades, 10, 400) } : null,
      // O plano escrito no repositório: o que dizia, e quando.
      guardado: c.guardado?.h ? { h: texto(c.guardado.h, 12), em: texto(c.guardado.em, 40), por: linha(c.guardado.por, 80) } : null,
      feitos: lista(c.feitos).map((f) => ({ chave: texto(f?.chave, 80), tarefa: texto(f?.tarefa, 80), pecas: ids(f?.pecas, 60), fechado: f?.fechado === true })).filter((f) => f.chave && f.tarefa).slice(0, 200),
    };
  }
  const vazio = () => normalizar({});
  const liso1 = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  /** De que ecrã é uma imagem, pelo nome: «E12-computador.png», ou o nome do ecrã. → { id, tam } ou null */
  function deQuem(ficheiro, ecras) {
    const nome1 = String(ficheiro).split('/').pop().replace(/\.\w+$/, '');
    const largo = /(^|[^a-z0-9])(computador|desktop|largo|1366|1440|1280|1920)(?![a-z0-9])/i;
    const so = nome1.replace(largo, ' ').replace(/(^|[^a-z0-9])(telem[oó]vel|mobile|tele|390|375|393)(?![a-z0-9])/i, ' ').trim();
    const c1 = so.match(/^E\d+(?=[\W_]|$)/i)?.[0].toUpperCase();
    const e = c1 ? ecras.find((x) => x.codigo === c1) : liso1(so).length > 2 && ecras.find((x) => liso1(x.nome) === liso1(so) || (x.caminho && liso1(x.caminho) === liso1(so)));
    return e ? { id: e.id, tam: largo.test(nome1) ? 'largo' : 'tele' } : null;
  }
  /** A fotografia que se mostra: a mais nova desse tamanho, ou de outro se só houver essa. */
  const fotoDe = (x, tam = 'tele') => { const l = [...lista(x?.fotos)].sort((a, b) => (a.em < b.em ? 1 : -1)); return l.find((y) => y.tam === tam) || l[0] || null; };
  /** O código do ecrã mudou depois de se tirar. */
  const fotoVelha = (x, f) => Boolean(f?.h && x?.cod?.h && f.h !== x.cod.h);
  /** O passo a que pertence cada lista. */
  /** Já está escrito, e a última leitura encontrou-o. */
  const existe = (x) => Boolean(x?.cod && !x.cod.saiu);
  const PASSO_DE = { ecras: 'ecras', modulos: 'estrutura', pecas: 'pecas', repos: 'repositorios' };
  const codigoNovo = (c, qual) => { const l = LETRA[qual]; return `${l}${Math.max(0, ...c[qual].map((x) => Number(x.codigo.slice(1)) || 0)) + 1}`; };
  const escolhida = (c) => c.tecnologia.opcoes.find((o) => o.id === c.tecnologia.escolhida) || null;

  // ---- por que ordem, e de quem precisa -----------------------------------------------------------------------
  /** Primeiro quem não precisa de ninguém. Uma volta não pára: quem sobra vai no fim, pela ordem em que está. */
  function porOrdem(l, usa = (x) => x.usa) {
    const de = new Map(l.map((x) => [x.id, x]));
    const visto = new Set();
    const out = [];
    const vai = (x, caminho) => { if (visto.has(x.id) || caminho.has(x.id)) return; for (const y of usa(x)) if (de.has(y)) vai(de.get(y), new Set([...caminho, x.id])); if (!visto.has(x.id)) { visto.add(x.id); out.push(x); } };
    for (const x of l) vai(x, new Set());
    return out;
  }
  /** As voltas: A precisa de B que precisa de A. Cada uma diz-se uma vez. */
  function voltas(l) {
    const de = new Map(l.map((x) => [x.id, x]));
    const out = [];
    const cor = new Map();
    const vai = (x, pilha) => { cor.set(x.id, 1); for (const y of x.usa) { if (!de.has(y)) continue; if (cor.get(y) === 1) out.push([...pilha.slice(pilha.indexOf(y)), y]); else if (!cor.get(y)) vai(de.get(y), [...pilha, y]); } cor.set(x.id, 2); };
    for (const x of l) if (!cor.get(x.id)) vai(x, [x.id]);
    return out.slice(0, 6);
  }
  /** De que precisa uma peça para existir: o que usa e a interface que cumpre. */
  const precisa = (p) => [...new Set([...p.usa, p.cumpre].filter(Boolean))];

  // ---- o que falta, por palavras ---------------------------------------------------------------------------------
  const nome = (x) => `${x.codigo ? `${x.codigo} ` : ''}«${x.nome}»`;
  const junta = (l, n = 5) => `${l.slice(0, n).map(nome).join(', ')}${l.length > n ? ` e mais ${l.length - n}` : ''}`;
  /** O que não bate certo num passo. `fontes`: o que o projecto diz, para saber o que ainda não tem ecrã. */
  /** O que o projecto pede e nada daqui cumpre. Um requisito está cumprido quando alguém cumpre a área dele. */
  function porLigar(c, fontes) {
    const ha = new Set([...c.ecras, ...c.modulos, ...c.pecas].flatMap((x) => x.serve.map((s) => s.id)));
    return fontes.filter((x) => (x.caso || ['regra', 'jornada', 'area', 'ecra'].includes(x.tipo)) && !ha.has(x.id) && !(x.tipo === 'requisito' && x.id.includes('/') && ha.has(`area:${x.id.slice(10, x.id.lastIndexOf('/'))}`)));
  }
  /** Num sistema que já existe, o que a IA propôs e não está lá: pode ser o que falta, ou outro nome para o que já há. */
  const propostos = (c, qual) => (c.lido ? c[qual].filter((x) => x.de === 'ia' && !x.cod && !c.pecas.some((p) => p.modulo === x.id || p.ecra === x.id)) : []);
  function faltas(c, passo, fontes = []) {
    const f = [];
    const sairam = lista(c[{ ecras: 'ecras', estrutura: 'modulos', pecas: 'pecas' }[passo]]).filter((x) => x.cod?.saiu);
    const props = passo === 'pecas' || !['ecras', 'estrutura'].includes(passo) ? [] : propostos(c, passo === 'ecras' ? 'ecras' : 'modulos');
    if (props.length) f.push(`A IA propôs, e não está no código: ${junta(props, 8)}. Se é outro nome para uma coisa que já existe, abra-a e diga qual. Se não é preciso, tire-a.`);
    if (sairam.length) f.push(`Já não ${sairam.length > 1 ? 'estão' : 'está'} no código: ${junta(sairam)}. Não se mandam escrever outra vez. Apague-os, ou corrija onde estão.`);
    if (passo === 'ecras') {
      if (!c.ecras.length) return ['Ainda não há ecrãs.'];
      const chega = new Set(c.ecras.flatMap((e) => e.vai));
      const sos = c.ecras.filter((e) => !chega.has(e.id) && !e.vai.length);
      if (c.ecras.length > 1 && sos.length) f.push(sos.every(existe) ? `Não encontrei no código como se chega a ${junta(sos)}. Diga-o em «Mudar», ou confirme que ainda se usa.` : `Ninguém chega a ${junta(sos)}, nem sai de lá.`);
      const porChegar = c.ecras.filter((e) => !chega.has(e.id) && !['entrada', 'painel', 'leitura'].includes(e.tipo) && e.vai.length);
      if (porChegar.length) f.push(`Não se diz como se chega a ${junta(porChegar)}.`);
      const semOrigem = c.ecras.filter((e) => !e.serve.length);
      const feitosJa = semOrigem.filter(existe);
      const ideias = semOrigem.filter((e) => !existe(e));
      if (feitosJa.length) f.push(`Já ${feitosJa.length > 1 ? 'existem, e ainda não se disse' : 'existe, e ainda não se disse'} o que os pede: ${junta(feitosJa)}.`);
      if (ideias.length) f.push(`Nada no projecto pede ${junta(ideias)}. Ligue-o ao que o pede, ou tire-o.`);
      const casos = porLigar(c, fontes);
      if (casos.length) f.push(`${casos.length === 1 ? 'Há uma coisa que o projecto pede e ainda não está ligada a' : `Há ${casos.length} coisas que o projecto pede e ainda não estão ligadas a`} nada daqui: ${casos.slice(0, 5).map((x) => `«${x.nome}»`).join(', ')}${casos.length > 5 ? ` e mais ${casos.length - 5}` : ''}.`);
    }
    if (passo === 'estrutura') {
      if (!c.modulos.length) return ['Ainda não há módulos.'];
      const de = new Map(c.modulos.map((m) => [m.id, m]));
      const divida = [];
      for (const m of c.modulos) { const mal = m.usa.map((x) => de.get(x)).filter((y) => !TIPOS_MODULO.find(([k]) => k === m.tipo)[3].includes(y.tipo)); const hoje = mal.filter((y) => existe(m) && existe(y)); for (const y of hoje) { divida.push(`${m.nome} → ${y.nome}`); mal.splice(mal.indexOf(y), 1); } if (mal.length) f.push(`${nome(m)} (${nomeDe(TIPOS_MODULO, m.tipo).toLowerCase()}) não devia conhecer ${junta(mal)} (${nomeDe(TIPOS_MODULO, mal[0].tipo).toLowerCase()}). Ponha uma interface do lado de dentro, e quem está fora que a cumpra.`); }
      // O que o código já faz é um facto, e não um erro do plano: diz-se de uma vez, para se saber onde custa mudar.
      if (divida.length) f.push(`O código de hoje tem ${divida.length === 1 ? 'uma seta' : `${divida.length} setas`} ao contrário do que se aconselha: ${divida.slice(0, 6).join(', ')}${divida.length > 6 ? '…' : ''}. Não é preciso mudar já: evite juntar outras.`);
      const vs = voltas(c.modulos);
      const deHoje = vs.filter((v) => v.every((x) => existe(de.get(x))));
      if (deHoje.length) f.push(`O código de hoje tem ${deHoje.length === 1 ? 'uma volta' : 'voltas'}, em que cada um precisa do outro: ${deHoje.slice(0, 3).map((v) => v.map((x) => de.get(x).nome).join(' → ')).join('; ')}. Mudar um pode partir o outro.`);
      for (const v of vs.filter((x) => !deHoje.includes(x)).slice(0, 4)) f.push(`Andam à volta: ${v.map((x) => de.get(x).nome).join(' → ')}. Um deles tem de deixar de precisar do outro.`);
      const com = new Set(c.modulos.flatMap((m) => m.ecras));
      const sem = c.ecras.filter((e) => !com.has(e.id));
      if (sem.length) f.push(`Nenhum módulo trata de ${junta(sem)}.`);
      const mudos = c.modulos.filter((m) => !m.naoFaz);
      if (mudos.length) f.push(`Falta dizer o que não faz: ${junta(mudos)}.`);
    }
    if (passo === 'tecnologia') {
      const o = escolhida(c);
      if (!o) return [c.tecnologia.opcoes.length ? 'Falta escolher.' : 'Ainda não há opções.'];
      const mas = o.bibliotecas.filter((b) => b.estado === 'falta');
      if (mas.length) f.push(`Não encontrei ${mas.map((b) => `«${b.pacote || b.nome}»`).join(', ')} no sítio das bibliotecas. Confirme o nome, ou tire-a.`);
      if (!o.regras.length) f.push('Falta dizer como se escreve: as regras que o código tem de seguir.');
    }
    if (passo === 'repositorios') {
      const sem = c.repos.filter((r) => ['partes', 'ferramenta'].includes(r.uso) && !r.oque);
      if (sem.length) f.push(`Falta dizer o que se tira de ${junta(sem)}.`);
      const lic = c.repos.filter((r) => r.uso === 'partes' && !r.licenca && !r.privado);
      if (lic.length) f.push(`${junta(lic)} não diz a licença. Sem licença, o código não se pode copiar.`);
    }
    if (passo === 'pecas') {
      if (!c.pecas.length) return ['Ainda não há peças de código.'];
      const de = new Map(c.pecas.map((p) => [p.id, p]));
      const mod = new Map(c.modulos.map((m) => [m.id, m]));
      const semM = c.modulos.filter((m) => !existe(m) && !c.pecas.some((p) => p.modulo === m.id));
      if (semM.length) f.push(`Ainda sem peças: ${junta(semM)}.`);
      const semE = c.ecras.filter((e) => !c.pecas.some((p) => p.ecra === e.id));
      if (semE.length) f.push(`Nenhuma página mostra ${junta(semE)}.`);
      const semF = c.pecas.filter((p) => !p.ficheiro);
      if (semF.length) f.push(`Falta o ficheiro de ${junta(semF)}.`);
      const interf = c.pecas.filter((p) => p.tipo === 'interface' && !existe(p) && !c.pecas.some((q) => q.cumpre === p.id));
      if (interf.length) f.push(`Ninguém cumpre ${junta(interf)}.`);
      for (const p of c.pecas) {
        const m = mod.get(p.modulo);
        if (!m) continue;
        const mal = precisa(p).map((x) => de.get(x)).filter((q) => q.modulo && q.modulo !== p.modulo && !m.usa.includes(q.modulo) && !(existe(p) && existe(q)));
        if (mal.length) f.push(`${nome(p)}, de «${m.nome}», usa ${junta(mal)}, e a estrutura não deixa. Mude a peça, ou a ligação entre os módulos.`);
      }
      for (const v of voltas(c.pecas.filter((p) => !existe(p)).map((p) => ({ ...p, usa: precisa(p) })))) f.push(`Andam à volta: ${v.map((x) => de.get(x).nome).join(' → ')}.`);
      const vistos = new Map();
      for (const p of c.pecas.filter((x) => !existe(x))) { const k = `${p.modulo}/${p.nome.toLowerCase()}`; if (vistos.has(k)) f.push(`${nome(p)} e ${nome(vistos.get(k))} têm o mesmo nome no mesmo módulo.`); else vistos.set(k, p); }
    }
    if (passo === 'pedidos' && !c.pecas.length) return ['Primeiro as classes e interfaces: os pedidos saem delas.'];
    return f.slice(0, 12);
  }
  /** De que passos se fez cada um. */
  const DE_QUEM = { estrutura: ['ecras'], tecnologia: ['ecras', 'estrutura'], pecas: ['ecras', 'estrutura', 'tecnologia'], pedidos: ['pecas', 'tecnologia', 'repositorios'] };
  /** Os passos de trás que mudaram depois deste. */
  const mudouAntes = (c, passo) => (DE_QUEM[passo] || []).filter((k) => c.base[passo] && c.v[k] > (c.base[passo][k] || 0));
  const marcarBase = (c, passo) => { if (DE_QUEM[passo]) c.base[passo] = Object.fromEntries(DE_QUEM[passo].map((k) => [k, c.v[k]])); };
  const cheio = (c, passo) => ({ ecras: c.ecras.length, estrutura: c.modulos.length, tecnologia: c.tecnologia.escolhida, repositorios: c.certo.repositorios !== undefined || c.repos.length, pecas: c.pecas.length, pedidos: c.feitos.length }[passo] ? true : false);
  /** «por fazer», «por ver» (feito, ninguém disse que está certo, ou mudou desde então) ou «certo». */
  const estado = (c, passo) => (!cheio(c, passo) ? 'por fazer' : c.certo[passo] === c.v[passo] && !mudouAntes(c, passo).length ? 'certo' : 'por ver');

  // ---- o que mudou no projecto depois de se planear ---------------------------------------------------------------
  const marca = (t) => { let x = 5381; for (const ch of String(t)) x = ((x * 33) ^ ch.codePointAt(0)) >>> 0; return x.toString(36); };
  const marcaDe = (f) => f.h || marca(`${f.nome}|${f.texto || ''}`);
  /** Cada artefacto que mudou, ou desapareceu, com o que no plano se fez a partir dele. */
  function mudados(c, fontes) {
    const de = new Map(fontes.map((f) => [f.id, f]));
    const out = new Map();
    for (const k of ['ecras', 'modulos', 'pecas']) for (const x of c[k]) for (const s of x.serve) {
      const f = de.get(s.id);
      if (f && (!s.h || s.h === marcaDe(f))) continue;
      if (!out.has(s.id)) out.set(s.id, { id: s.id, nome: f?.nome || '', tipo: f?.tipo || '', saiu: !f, afecta: [] });
      out.get(s.id).afecta.push({ qual: k, id: x.id, codigo: x.codigo, nome: x.nome });
    }
    return [...out.values()];
  }

  /** O que no plano, em qualquer subprojecto, vem de um artefacto: para as outras páginas dizerem que código é o seu. */
  function ligadas(codigos, id) {
    const out = [];
    // Um requisito é também da área em que está escrito, e o módulo que a cumpre é dele.
    const area = id.startsWith('requisito:') && id.includes('/') ? `area:${id.slice(10, id.lastIndexOf('/'))}` : '';
    for (const [sub, c] of Object.entries(codigos || {})) for (const [qual, passo] of [['ecras', 'ecras'], ['modulos', 'estrutura'], ['pecas', 'pecas']]) for (const x of lista(c[qual])) if (x.serve.some((s) => s.id === id || (area && s.id === area)) || (qual === 'ecras' && x.desenho && `ecra:${x.desenho}` === id)) out.push({ sub, passo, qual, id: x.id, codigo: x.codigo, nome: x.nome });
    return out;
  }
  /** O que há por dizer do que já existe: sem frase, ou sem nada no projecto que o peça. */
  /** O que a IA já viu, e não soube dizer, fica para uma pessoa: não se volta a pagar por ele. */
  const porTraduzir = (t) => (String(t || '').match(/\b(the|and|with|from|this|for|of|its|when|every|which|to)\b/gi) || []).length >= 2 && !/\b(que|para|uma?|dos?|das?|não)\b/i.test(t);
  const semNada = (x) => !x.serve.some((s) => !s.id.startsWith('bloco:'));
  const falta1 = { modulos: (x) => !x.faz || x.cod.dito || porTraduzir(x.faz) || semNada(x), ecras: (x) => !x.faz || porTraduzir(x.faz) || semNada(x), pecas: (x) => x.tipo !== 'teste' && (!x.faz || porTraduzir(x.faz)) };
  const porPerceber = (c, { outraVez = false } = {}) => Object.fromEntries(Object.entries(falta1).map(([k, f]) => [k, c[k].filter((x) => existe(x) && (outraVez || !x.cod.visto) && f(x))]));
  /** O que muda numa peça chama muitas vezes uma nova, pelo nome: tem de vir depois dela. */
  function ligarMuda(c) { for (const p of c.pecas) if (existe(p) && p.muda) for (const q of c.pecas) if (!existe(q) && q.id !== p.id && q.nome.length > 3 && !p.usa.includes(q.id) && new RegExp(`(^|[^\\w])${q.nome.replace(/[^\w]/g, '\\$&')}([^\\w]|$)`).test(p.muda)) p.usa.push(q.id); }

  // ---- os pedidos -----------------------------------------------------------------------------------------------
  const MAX_POR_PEDIDO = 9;
  /**
   * O trabalho em pedidos, por ordem. Primeiro o esqueleto (quando ainda não há código), depois um ecrã de cada vez com tudo
   * o que ele precisa e ainda não existe, para haver sempre alguma coisa que se experimenta. O que nenhum ecrã usa vai no fim.
   * Por módulo é a outra ordem: de dentro para fora, para quem prefere acabar uma parte antes de começar outra.
   */
  function pedidos(c) {
    const de = new Map(c.pecas.map((p) => [p.id, p]));
    // O que já está escrito não se pede; pede-se o que nele se quer mudar.
    const mudar = new Set(c.pecas.filter((p) => existe(p) && mudaDe(c, p)).map((p) => p.id));
    const feitas = new Set(c.pecas.filter((p) => p.cod && !mudar.has(p.id)).map((p) => p.id));
    const out = [];
    // Um teste vai com aquilo que experimenta, e quem cumpre uma interface vai com ela: uma interface sozinha não faz nada.
    const companhia = (id) => c.pecas.filter((q) => q.cumpre === id || (q.tipo === 'teste' && q.usa.includes(id)));
    const fecho = (raizes) => {
      const vai = new Set();
      const passou = new Set();
      const por = (p) => { if (!p || vai.has(p.id) || passou.has(p.id)) return; if (feitas.has(p.id)) { passou.add(p.id); if (existe(p)) for (const x of precisa(p)) por(de.get(x)); return; } vai.add(p.id); for (const x of precisa(p)) por(de.get(x)); for (const q of companhia(p.id)) por(q); };
      raizes.forEach(por);
      return porOrdem(c.pecas.filter((p) => vai.has(p.id)), precisa);
    };
    const partir = (chave, titulo, l, mais) => {
      if (!l.length) return;
      const n = Math.ceil(l.length / MAX_POR_PEDIDO);
      const cada = Math.ceil(l.length / n);
      for (let i = 0; i < n; i += 1) {
        const parte = l.slice(i * cada, (i + 1) * cada);
        const ultimo = i === n - 1;
        out.push({ chave: n > 1 ? `${chave}.${i + 1}` : chave, titulo: n > 1 ? `${titulo}, parte ${i + 1} de ${n}` : titulo, pecas: parte.map((p) => p.id), ...mais, mostra: ultimo && mais.ecras.length > 0 });
        parte.forEach((p) => feitas.add(p.id));
      }
    };
    if (!c.temCodigo && c.pecas.length && !c.pecas.some(existe)) {
      const cfg = c.pecas.filter((p) => p.tipo === 'config');
      out.push({ chave: 'arranque', titulo: 'Começar o projecto: a pasta, a tecnologia e o que faz correr', arranque: true, pecas: cfg.map((p) => p.id), ecras: [], mostra: true });
      cfg.forEach((p) => feitas.add(p.id));
    }
    if (c.ordem === 'modulo') for (const m of porOrdem(c.modulos)) partir(`m:${m.id}`, `Módulo ${m.nome}`, porOrdem(c.pecas.filter((p) => p.modulo === m.id && !feitas.has(p.id)), precisa), { ecras: m.tipo === 'ecras' ? m.ecras : [], modulo: m.id });
    // Os ecrãs que mudam vão à frente: uma peça que vários usam fica no pedido de quem a quer mudar.
    else for (const e of ecrasPorOrdem(c).sort((a, b) => Number(existe(b) && Boolean(b.muda)) - Number(existe(a) && Boolean(a.muda)))) partir(`e:${e.id}`, `Ecrã ${e.nome}`, fecho(c.pecas.filter((p) => p.ecra === e.id)), { ecras: [e.id] });
    for (const m of porOrdem(c.modulos)) partir(`r:${m.id}`, `O que falta em ${m.nome}`, porOrdem(c.pecas.filter((p) => p.modulo === m.id && !feitas.has(p.id)), precisa), { ecras: [], modulo: m.id });
    partir('r:', 'Peças sem módulo', c.pecas.filter((p) => !feitas.has(p.id)), { ecras: [] });
    // Um ecrã ou um módulo que se quer mudar, sem se ter dito em que classes; e um ecrã novo de que só há o desenho aprovado.
    const comPagina = new Set(c.pecas.filter((p) => p.tipo === 'pagina' && p.ecra).map((p) => p.ecra));
    for (const e of c.ecras) if (!comPagina.has(e.id) && ((existe(e) && e.muda) || (!e.cod && e.desenhoFic))) out.push({ chave: `x:${e.id}`, titulo: `${existe(e) ? 'Mudar o ecrã' : 'Escrever o ecrã'} ${e.nome}`, pecas: [], ecras: [e.id], alvo: e.id, mostra: true });
    for (const m of c.modulos) if (existe(m) && m.muda) out.push({ chave: `x:${m.id}`, titulo: `Mudar o módulo ${m.nome}`, pecas: [], ecras: [], modulo: m.id, alvo: m.id, mostra: false });
    // Num sistema que já existe, o pedido chama-se pelo que muda, e não pelo ecrã por onde se lá chega.
    const nomes = (l) => `${l.slice(0, 2).map((p) => p.nome).join(' e ')}${l.length > 2 ? ` e mais ${l.length - 2}` : ''}`;
    const chamar = (t) => { const l = t.pecas.map((x) => de.get(x)); const m = l.filter(existe); const n = l.filter((p) => !existe(p)); if (!m.length || t.arranque) return t.titulo; const e = m.length === 1 && m[0].tipo === 'pagina' && c.ecras.find((x) => x.id === m[0].ecra); return `Mudar ${e ? `o ecrã ${e.nome}` : nomes(m)}${n.length ? `, e escrever ${nomes(n)}` : ''}`; };
    return out.map((t, i) => ({ ...t, titulo: chamar(t), n: i + 1, codigo: `T${i + 1}` }));
  }
  /** O que se quer mudar numa coisa que já está escrita: nela, ou no ecrã que ela mostra. */
  const mudaDe = (c, p) => [p.muda, p.tipo === 'pagina' && p.ecra && c.ecras.find((e) => e.id === p.ecra)?.muda].filter(Boolean).join(' ');
  /** O que se quer e o repositório ainda não tem: o que muda no que existe, e o que está por escrever. */
  function porEscrever(c) {
    const l = (qual) => c[qual].map((x) => ({ qual, x, muda: existe(x) && Boolean(x.muda), novo: !x.cod }));
    return [...l('ecras'), ...l('modulos'), ...l('pecas')].filter((y) => y.muda || (y.novo && c.lido));
  }
  /** Que pedidos têm de ir antes deste, por escreverem coisas de que ele precisa. */
  function antesDe(c, todos, t) {
    const dono = new Map(todos.flatMap((y) => y.pecas.map((p) => [p, y])));
    const de = new Map(c.pecas.map((p) => [p.id, p]));
    const vai = new Set(); const vistas = new Set();
    const ver = (id) => { if (vistas.has(id)) return; vistas.add(id); const p = de.get(id); if (!p) return; const y = dono.get(id); if (y && y !== t && !existe(p)) { if (!vai.has(y)) { vai.add(y); y.pecas.forEach(ver); } } precisa(p).forEach(ver); };
    t.pecas.forEach(ver);
    const a = todos.find((y) => y.arranque && y !== t);
    if (a) vai.add(a);
    return todos.filter((y) => vai.has(y) && y.n < t.n);
  }
  /** Por onde se entra, e depois por onde se vai. */
  function ecrasPorOrdem(c) {
    const de = new Map(c.ecras.map((e) => [e.id, e]));
    const chega = new Set(c.ecras.flatMap((e) => e.vai));
    const fila = [...c.ecras.filter((e) => e.tipo === 'entrada'), ...c.ecras.filter((e) => !chega.has(e.id)), ...c.ecras];
    const out = [];
    const visto = new Set();
    const vai = (l) => { const segue = []; for (const e of l) if (!visto.has(e.id)) { visto.add(e.id); out.push(e); segue.push(...e.vai.map((x) => de.get(x))); } if (segue.length) vai(segue); };
    for (const e of fila) vai([e]);
    return out;
  }

  const USO_DITO = {
    copiar: (r) => `Leia como está feito${r.oque ? `: ${r.oque}` : ''}. Siga a mesma maneira de escrever. Não copie ficheiros de lá.`,
    biblioteca: (r) => `É uma dependência: instale-a a partir de ${r.endereco}, e use-a por fora. Não copie código de lá.${r.oque ? ` Serve para: ${r.oque}.` : ''}`,
    partes: (r) => `Pode trazer só isto: ${r.oque || '(ninguém disse o quê: não traga nada)'}. Licença: ${r.licenca || (r.privado ? 'é nosso' : 'não se sabe, e por isso não copie')}. Mantenha o aviso de licença no que trouxer, e diga em que ficheiros ficou.`,
    ferramenta: (r) => `Use de lá: ${r.oque || 'o que o README disser'}. Não o junte ao projecto.`,
  };
  const pastaDoRepo = (r) => r.endereco.replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/[^\w.-]+/g, '-').toLowerCase();

  /** Uma peça, com tudo o que se combinou dela. */
  function peca(c, p, curta = false) {
    const de = new Map(c.pecas.map((x) => [x.id, x]));
    const cab = `${p.codigo} ${nomeDe(TIPOS_PECA, p.tipo).toLowerCase()} ${p.nome}${p.ficheiro ? `, em ${p.ficheiro}${existe(p) && p.cod.l > 1 ? `, linha ${p.cod.l}` : ''}` : ''}`;
    const muda = !curta && existe(p) && mudaDe(c, p);
    if (muda) return `Mudar ${cab}\n  O que muda: ${muda}\n  O resto fica como está: não a escreva de novo.${p.faz ? `\n  Hoje faz: ${p.faz}` : ''}${p.metodos.length ? `\n${p.metodos.slice(0, 14).map((m) => `  · ${m.assinatura}`).join('\n')}` : ''}`;
    if (curta) return `- ${cab}${p.metodos.length ? `: ${p.metodos.slice(0, 12).map((m) => m.assinatura).join('; ')}${p.metodos.length > 12 ? '; …' : ''}` : ''}`;
    return [
      `${cab}\n  Faz: ${p.faz || '(por dizer)'}`,
      p.metodos.length && p.metodos.map((m) => `  · ${m.assinatura}${m.faz ? ` : ${m.faz}` : ''}`).join('\n'),
      p.cumpre && `  Cumpre a interface ${de.get(p.cumpre).nome}`,
      p.usa.length && `  Usa: ${p.usa.map((x) => de.get(x).nome).join(', ')}`,
      p.naoFaz && `  Não faz: ${p.naoFaz}`,
    ].filter(Boolean).join('\n');
  }
  /** O texto inteiro de um pedido. `fontes`: o que o projecto diz; vai só o que obriga alguma coisa destas. */
  function textoPedido(c, t, { fontes = [], sistema = '', todos = pedidos(c) } = {}) {
    const deP = new Map(c.pecas.map((p) => [p.id, p]));
    const deF = new Map(fontes.map((f) => [f.id, f]));
    const minhas = t.pecas.map((x) => deP.get(x)).filter(Boolean);
    const ecras = t.ecras.map((x) => c.ecras.find((e) => e.id === x)).filter(Boolean);
    const mods = c.modulos.filter((m) => (t.arranque ? true : m.id === t.alvo || (t.alvo && m.ecras.includes(t.alvo)) || minhas.some((p) => p.modulo === m.id)));
    const alvo = t.alvo && [...c.ecras, ...c.modulos].find((x) => x.id === t.alvo);
    const comDesenho = ecras.filter((e) => e.desenhoFic && (e.muda || !existe(e)));
    const comFoto = ecras.filter((e) => e.fotos.some((f) => f.de === 'repositorio'));
    const antes = new Set(todos.filter((x) => x.n < t.n).flatMap((x) => x.pecas));
    const usadas = [...new Set(minhas.flatMap(precisa))].filter((x) => (antes.has(x) || existe(deP.get(x))) && !t.pecas.includes(x)).map((x) => deP.get(x));
    const depois = todos.filter((x) => x.n > t.n);
    const mudam = minhas.filter(existe);
    const dependem = c.pecas.filter((q) => existe(q) && !t.pecas.includes(q.id) && precisa(q).some((x) => mudam.some((p) => p.id === x)));
    const o = escolhida(c);
    const nomeE = (id) => c.ecras.find((e) => e.id === id)?.nome;
    const artefactos = [...new Set([...ecras, ...mods.filter(() => !t.arranque), ...minhas].flatMap((x) => x.serve.map((s) => s.id)))].map((x) => deF.get(x)).filter(Boolean);
    const regras = fontes.filter((f) => f.tipo === 'regra' && !artefactos.includes(f));
    const sec = (titulo, l) => { const x = lista(l).filter(Boolean); return x.length ? `## ${titulo}\n${x.join('\n')}` : ''; };
    return [
      sec('De que faz parte', [
        sistema && `- O sistema: ${linha(sistema, 400)}`,
        ...ecras.map((e) => `- O ecrã ${e.codigo} «${e.nome}» (${nomeDe(TIPOS_ECRA, e.tipo).toLowerCase()})${e.quem ? `, de ${e.quem}` : ''}.${e.faz ? ` ${e.faz}` : ''}${e.mostra.length ? ` Mostra: ${e.mostra.join('; ')}.` : ''}${e.accoes.length ? ` Faz-se nele: ${e.accoes.join('; ')}.` : ''}${e.vai.length ? ` Daqui vai-se para: ${e.vai.map(nomeE).join(', ')}.` : ''}`),
        ...mods.map((m) => `- O módulo ${m.codigo} «${m.nome}» (${nomeDe(TIPOS_MODULO, m.tipo).toLowerCase()})${m.pasta ? `, em ${m.pasta}/` : ''}.${m.faz ? ` ${m.faz}` : ''}${m.usa.length ? ` Só pode precisar de: ${m.usa.map((x) => c.modulos.find((y) => y.id === x).nome).join(', ')}.` : ' Não precisa de nenhum outro.'}`),
        `- É o pedido ${t.n} de ${todos.length}.${depois.length ? ` A seguir vem: ${depois.slice(0, 3).map((x) => x.titulo).join('; ')}.` : ''}`,
      ]),
      sec('O que escrever, e só isto', [
        ...(t.arranque ? [
          `- O projecto a correr do zero, com ${[o?.linguagem, o?.framework, o?.dados].filter(Boolean).join(', ') || 'a tecnologia escolhida'}: a configuração, as dependências desta lista e o comando que o abre.`,
          `- Uma pasta por módulo${mods.some((m) => m.pasta) ? `: ${mods.filter((m) => m.pasta).map((m) => `${m.pasta}/`).join(', ')}` : ''}, com um README de duas linhas em cada: o que faz, e o que não faz.`,
          '- O verificador de estilo, o de tipos (se a linguagem o tiver) e um teste que passa, a correr com um só comando.',
          '- Um teste que falha quando um módulo importa outro que não pode, segundo a lista de cima.',
          '- Um README na raiz: como se abre, como se testa, e como estão arrumados os módulos.',
          ...(minhas.length ? minhas.map((p) => peca(c, p)) : []),
        ] : minhas.map((p) => peca(c, p))),
        alvo && existe(alvo) && `- ${ecras.length ? 'O ecrã' : 'O módulo'} ${alvo.codigo} «${alvo.nome}»${alvo.cod.fic || alvo.cod.fontes.length ? `, em ${alvo.cod.fic || alvo.cod.fontes.slice(0, 4).join(', ')}` : ''}. Muda nele: ${alvo.muda}`,
        alvo && !existe(alvo) && `- O ecrã ${alvo.codigo} «${alvo.nome}», novo.${alvo.faz ? ` ${alvo.faz}` : ''}`,
        ...comDesenho.map((e) => `- Como fica «${e.nome}»: o desenho aprovado está em ${e.desenhoFic}, neste repositório. Siga-o no que se vê e na ordem; use as cores, as letras e os componentes que a aplicação já tem. Os dados do desenho são inventados: os do ecrã vêm de onde já vêm.`),
        ...comFoto.map((e) => `- Depois de mudar «${e.nome}», tire outra vez a fotografia dele: ${e.fotos.filter((f) => f.de === 'repositorio').map((f) => f.fic).join(' e ')}. Se lá houver um programa «fotografar», é com ele que se tiram.`),
      ]),
      sec('O que não escrever', [
        ...(t.arranque ? ['- Nenhuma regra do negócio, nenhum ecrã a sério e nenhuma tabela: isso vem nos pedidos seguintes.'] : []),
        ...mods.filter((m) => m.naoFaz && !t.arranque).map((m) => `- Em «${m.nome}»: ${m.naoFaz}`),
        depois.some((x) => x.pecas.length) && !t.arranque && `- Nada do que vem depois: ${depois.flatMap((x) => x.pecas).map((x) => deP.get(x).nome).slice(0, 24).join(', ')}${depois.flatMap((x) => x.pecas).length > 24 ? '…' : ''}. Se precisar de alguma, pare e pergunte.`,
        alvo ? '- Nada além disto. As classes e os ficheiros de que precisar escrevem-se no módulo certo, como os que já lá estão, e no fim diz-se quais foram.' : '- Classes, ficheiros ou bibliotecas que não estejam neste pedido. Se achar que falta uma, diga qual e porquê, e não a escreva.',
      ]),
      sec('O que já existe, e se usa como está', [...usadas.map((p) => peca(c, p, true)), usadas.length && '- Se uma destas não for como aqui se diz, manda o código que lá está: diga a diferença.']),
      dependem.length && sec('Quem já usa o que vai mudar, e não pode partir', [...dependem.slice(0, 20).map((p) => `- ${p.codigo} ${p.nome}${p.ficheiro ? `, em ${p.ficheiro}` : ''}`), dependem.length > 20 && `- (e mais ${dependem.length - 20}: procure quem a chama antes de lhe mexer)`]),
      o && sec('Com que se escreve', [
        `- ${[o.linguagem, o.framework, o.dados].filter(Boolean).join(', ')}`, o.paradigma && `- ${o.paradigma}`,
        o.de === 'codigo' && '- Bibliotecas: as que já estão no projecto. Nenhuma nova sem perguntar.',
        o.de !== 'codigo' && o.bibliotecas.length && `- Bibliotecas, e só estas: ${o.bibliotecas.filter((b) => b.estado !== 'falta').map((b) => `${b.pacote || b.nome}${b.versao ? ` ${b.versao}` : ''}${b.para ? ` (${b.para})` : ''}`).join('; ')}`,
        ...o.regras.map((r) => `- ${r}`),
        '- As setas apontam para as regras: uma regra do negócio não conhece o ecrã, a base de dados nem um serviço de fora.',
      ]),
      c.repos.length && sec('Outros repositórios', c.repos.map((r) => `- ${r.nome}, em /ref/${pastaDoRepo(r)} (só de leitura). ${USO_DITO[r.uso](r)}`)),
      (artefactos.length || regras.length) && sec('O que o projecto diz, e obriga isto', [...artefactos.slice(0, 30).map((f) => `- ${f.nomeTipo || f.tipo}: ${f.nome}${f.texto && f.texto !== f.nome ? `. ${linha(f.texto, 240)}` : ''}`), artefactos.length > 30 && `- (e mais ${artefactos.length - 30}, na plataforma)`, ...regras.slice(0, 12).map((f) => `- Regra de todo o sistema: ${f.nome}`)]),
    ].filter(Boolean).join('\n\n');
  }
  /** Como se sabe que está pronto: o que se vê, e o que uma máquina confirma. */
  function prontoQuando(c, t) {
    const deP = new Map(c.pecas.map((p) => [p.id, p]));
    const ecras = t.ecras.map((x) => c.ecras.find((e) => e.id === x)).filter(Boolean);
    const minhas = t.pecas.map((x) => deP.get(x)).filter(Boolean);
    return [
      ...(t.arranque ? ['Com o comando do README, a aplicação abre e mostra o nome do sistema.'] : []),
      ...(t.mostra ? ecras.filter((e) => existe(e) && !e.muda).map((e) => `«${e.nome}» continua a fazer tudo o que fazia.`) : []),
      ...(t.alvo ? [...c.ecras, ...c.modulos].filter((x) => x.id === t.alvo && existe(x)).map((x) => `${x.nome}: ${x.muda}`) : []),
      ...ecras.filter((e) => e.desenhoFic && (e.muda || !existe(e))).map((e) => `«${e.nome}» vê-se como no desenho aprovado, no telemóvel e no computador.`),
      ...minhas.filter((p) => existe(p) && mudaDe(c, p)).map((p) => `${p.nome}: ${mudaDe(c, p)}`),
      ...(t.mostra ? ecras.filter((e) => !existe(e)).flatMap((e) => [`Abre-se «${e.nome}»${e.mostra.length ? ` e vê-se: ${e.mostra.slice(0, 4).join('; ')}` : ''}.`, ...e.accoes.slice(0, 4).map((a) => `Em «${e.nome}» consegue-se: ${a}.`)]) : []),
      minhas.some((p) => !existe(p)) && `Existem ${minhas.filter((p) => !existe(p)).slice(0, 9).map((p) => p.nome).join(', ')}, nos ficheiros combinados e com as assinaturas combinadas.`,
      !t.arranque && minhas.some((p) => ['classe', 'funcao'].includes(p.tipo) && ['regras', 'casos'].includes(c.modulos.find((m) => m.id === p.modulo)?.tipo)) && 'Cada regra tem um teste que corre sem ecrã e sem base de dados.',
      (minhas.some(existe) || t.alvo) && 'O que já usava o que mudou continua a funcionar, e os testes que já lá estavam passam.',
      'Os testes, o verificador de estilo e o de módulos passam todos.',
    ].filter(Boolean).slice(0, 14).map((x) => linha(x, 290));
  }
  const experimentar = (c, t) => { const e = t.mostra && c.ecras.find((x) => x.id === t.ecras[0]); return e ? `Abra a aplicação em «${e.nome}»${e.accoes.length ? ` e faça isto: ${e.accoes.slice(0, 4).join('; ')}` : ''}. Depois deixe um campo vazio e veja o que ela diz.` : t.arranque ? 'Abra a aplicação: só se vê o nome do sistema. O que conta aqui é estar tudo no sítio.' : 'Aqui ainda não há nada para tocar. Leia os testes: dizem o que passou a ser verdade.'; };

  // ---- os desenhos ------------------------------------------------------------------------------------------------
  /**
   * Caixas em colunas, da esquerda para a direita, por onde se vai. `nos`: [{id, linhas}], `setas`: [{de, para}].
   * Uma seta para trás passa por baixo. Dentro de cada coluna, cada caixa fica à altura de quem aponta para ela.
   */
  function cena(nos, setas, { w = 190, h = 58, vaoX = 84, vaoY = 22 } = {}) {
    const ha = new Set(nos.map((x) => x.id));
    const l = setas.filter((s) => ha.has(s.de) && ha.has(s.para) && s.de !== s.para).map((s) => ({ ...s }));
    const col = new Map();
    // A coluna é o caminho mais comprido desde o princípio, sem contar as setas que fecham uma volta.
    const atras = new Set();
    const cor = new Map();
    const vai = (id) => { cor.set(id, 1); for (const s of l.filter((x) => x.de === id)) { if (cor.get(s.para) === 1) atras.add(s); else if (!cor.get(s.para)) vai(s.para); } cor.set(id, 2); };
    const comeco = nos.filter((x) => !l.some((s) => s.para === x.id));
    for (const x of [...comeco, ...nos]) if (!cor.get(x.id)) vai(x.id);
    for (const x of nos) col.set(x.id, 0);
    for (let i = 0; i < nos.length; i += 1) { let mexeu = false; for (const s of l) if (!atras.has(s) && col.get(s.para) < col.get(s.de) + 1) { col.set(s.para, col.get(s.de) + 1); mexeu = true; } if (!mexeu) break; }
    const n = Math.max(0, ...col.values()) + 1;
    // Uma seta que salta colunas passa por um lugar vazio em cada uma, para não atravessar caixas. As que vão para a mesma caixa vão juntas.
    const passa = new Map();
    const colunas = Array.from({ length: n }, (_, i) => nos.filter((x) => col.get(x.id) === i));
    const troco = l.flatMap((s) => {
      if (atras.has(s) || col.get(s.para) - col.get(s.de) < 2) return [s];
      const pontos = [];
      for (let k = col.get(s.de) + 1; k < col.get(s.para); k += 1) { const id = `>${s.para}/${k}/${s.cumpre ? 1 : 0}`; if (!passa.has(id)) { passa.set(id, true); colunas[k].push({ id, ponte: true }); } pontos.push(id); }
      s = Object.assign(s, { pontos });
      return [s.de, ...pontos].map((de, k) => ({ de, para: [...pontos, s.para][k] }));
    });
    const lugar = new Map();
    const alturas = colunas.map((c, i) => {
      const meio = (x) => { const y = troco.filter((s) => s.para === x.id && lugar.has(s.de)).map((s) => lugar.get(s.de).y); return y.length ? y.reduce((a, b) => a + b, 0) / y.length : 1e6; };
      let y = 8;
      (i ? c.map((x, k) => [x, meio(x), k]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([x]) => x) : c).forEach((x) => { const hx = x.ponte ? 10 : h; lugar.set(x.id, { x: 8 + i * (w + vaoX), y, hx, no: x }); y += hx + vaoY; });
      return y;
    });
    const altura = 8 + Math.max(h + vaoY, ...alturas);
    let baixo = 0;
    const fios = l.map((s) => {
      const [a, b] = [lugar.get(s.de), lugar.get(s.para)];
      const [ay, by] = [a.y + h / 2, b.y + h / 2];
      if (b.x > a.x) {
        const pontos = (s.pontos || []).map((id) => lugar.get(id));
        let d = `M${a.x + w} ${ay}`;
        let [px, py] = [a.x + w, ay];
        const curva = (x, y) => { const mx = (px + x) / 2; d += `C${mx} ${py} ${mx} ${y} ${x} ${y}`; [px, py] = [x, y]; };
        for (const p of pontos) { curva(p.x, p.y + p.hx / 2); px = p.x + w; d += `H${px}`; }
        curva(b.x - 4, by);
        return { ...s, d };
      }
      baixo += 1;
      const y = altura + baixo * 9;
      return { ...s, volta: true, d: `M${a.x + w / 2} ${a.y + h}C${a.x + w / 2} ${y} ${b.x + w / 2} ${y} ${b.x + w / 2} ${b.y + h + 4}` };
    });
    return { caixas: [...lugar.values()].filter((x) => !x.no.ponte).map(({ x, y, no }) => ({ ...no, x, y })), fios, w, h, largura: 16 + n * w + (n - 1) * vaoX, altura: altura + (baixo ? baixo * 9 + 12 : 0) };
  }

  /**
   * Muitos módulos: uma coluna por género, de fora para dentro, e cada um sempre no mesmo sítio. As setas todas juntas
   * não se lêem; quem desenha mostra as de um de cada vez.
   */
  function cenaPorTipo(nos, setas, { grupos = null, w = 178, h = 50, vaoX = 62, vaoY = 12 } = {}) {
    const lugar = new Map();
    let x = 8;
    let alto = 0;
    const titulos = [];
    const MAX = 10;
    for (const [k, n] of grupos || [['arranque', 'Arranque'], ['ecras', 'Ecrãs'], ['casos', 'Casos de uso'], ['regras', 'Regras'], ['dados', 'Dados'], ['fora', 'Ligações a fora'], ['comum', 'Comum']]) {
      const l = nos.filter((y) => y.tipo === k);
      if (!l.length) continue;
      titulos.push({ nome: n, x });
      for (let i = 0; i < l.length; i += MAX) { l.slice(i, i + MAX).forEach((y, j) => { lugar.set(y.id, { x, y: 30 + j * (h + vaoY), no: y }); alto = Math.max(alto, 30 + (j + 1) * (h + vaoY)); }); x += w + (i + MAX < l.length ? 14 : vaoX); }
    }
    const fios = setas.filter((s) => lugar.has(s.de) && lugar.has(s.para) && s.de !== s.para).map((s) => {
      const [a, b] = [lugar.get(s.de), lugar.get(s.para)];
      const [ay, by] = [a.y + h / 2, b.y + h / 2];
      if (b.x > a.x) { const mx = (a.x + w + b.x) / 2; return { ...s, d: `M${a.x + w} ${ay}C${mx} ${ay} ${mx} ${by} ${b.x - 4} ${by}` }; }
      if (b.x < a.x) { const mx = (a.x + b.x + w) / 2; return { ...s, volta: true, d: `M${a.x} ${ay}C${mx} ${ay} ${mx} ${by} ${b.x + w + 4} ${by}` }; }
      return { ...s, d: `M${a.x + w} ${ay}C${a.x + w + 46} ${ay} ${a.x + w + 46} ${by} ${b.x + w + 4} ${by}` };
    });
    return { caixas: [...lugar.values()].map(({ x: cx, y, no }) => ({ ...no, x: cx, y })), fios, titulos, w, h, largura: x - vaoX + 56, altura: alto };
  }

  return { LEITOR, deQuem, fotoDe, fotoVelha, porEscrever, antesDe, marca, cenaPorTipo, PASSOS, TIPOS_ECRA, TIPOS_MODULO, TIPOS_PECA, USOS, LETRA, MAX, FORMAS, PASSO_DE, DE_QUEM, MAX_POR_PEDIDO, nomeDe, normalizar, vazio, opcao, codigoNovo, escolhida, existe, ligarMuda, mudaDe, ligadas, porPerceber, porTraduzir, porOrdem, voltas, precisa, faltas, mudouAntes, marcarBase, cheio, estado, porLigar, propostos, marcaDe, mudados, pedidos, ecrasPorOrdem, pastaDoRepo, textoPedido, prontoQuando, experimentar, cena };
}));
