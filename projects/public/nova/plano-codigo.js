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
  const MAX = { ecras: 80, modulos: 40, pecas: 400, repos: 12 };
  const nomeDe = (l, k) => l.find(([x]) => x === k)?.[1] || '';

  // ---- o que se guarda ------------------------------------------------------------------------------------
  /** `h`: a marca do que o artefacto dizia quando se planeou. Se mudou, a coisa está por rever. */
  const serve = (v) => { const ha = new Set(); return lista(v).map((x) => (typeof x === 'string' ? { id: x, h: '' } : { id: texto(x?.id, 160), h: texto(x?.h, 12) })).filter((x) => x.id && !ha.has(x.id) && ha.add(x.id)).slice(0, 24); };
  const base = (x) => ({ id: texto(x.id, 60), codigo: /^[A-Z]\d{1,3}$/.test(x.codigo) ? x.codigo : '', nome: linha(x.nome, 120) || 'Sem nome', faz: linha(x.faz, 500), serve: serve(x.serve), de: x.de === 'ia' ? 'ia' : 'pessoa' });
  const ids = (v, n = 40) => [...new Set(lista(v).map((x) => texto(x, 60)).filter(Boolean))].slice(0, n);
  const FORMAS = {
    ecras: (x) => ({ ...base(x), tipo: um(x.tipo, TIPOS_ECRA) || 'detalhe', quem: linha(x.quem, 80), mostra: linhas(x.mostra), accoes: linhas(x.accoes), vai: ids(x.vai), desenho: texto(x.desenho, 80) }),
    modulos: (x) => ({ ...base(x), tipo: um(x.tipo, TIPOS_MODULO) || 'casos', naoFaz: linha(x.naoFaz, 400), usa: ids(x.usa), ecras: ids(x.ecras, 80), pasta: linha(x.pasta, 160).replace(/^\.?\//, '').replace(/\/$/, '') }),
    pecas: (x) => ({ ...base(x), tipo: um(x.tipo, TIPOS_PECA) || 'classe', modulo: texto(x.modulo, 60), ficheiro: linha(x.ficheiro, 240).replace(/^\.?\//, ''), naoFaz: linha(x.naoFaz, 400), metodos: lista(x.metodos).map((m) => ({ assinatura: linha(m?.assinatura, 220), faz: linha(m?.faz, 240) })).filter((m) => m.assinatura).slice(0, 14), usa: ids(x.usa), cumpre: texto(x.cumpre, 60), ecra: texto(x.ecra, 60) }),
    repos: (x) => ({ ...base(x), endereco: linha(x.endereco, 200), uso: um(x.uso, USOS) || 'copiar', oque: linha(x.oque, 400), licenca: linha(x.licenca, 60), privado: x.privado === true }),
  };
  const biblioteca = (b) => ({ nome: linha(b?.nome, 80), pacote: linha(b?.pacote, 120), para: linha(b?.para, 200), versao: linha(b?.versao, 40), licenca: linha(b?.licenca, 60), estado: ['existe', 'falta'].includes(b?.estado) ? b.estado : '' });
  const opcao = (o) => ({ id: texto(o.id, 60), nome: linha(o.nome, 120) || 'Sem nome', linguagem: linha(o.linguagem, 80), framework: linha(o.framework, 120), dados: linha(o.dados, 120), ecossistema: ['npm', 'pypi', 'pub'].includes(o.ecossistema) ? o.ecossistema : 'outro', bibliotecas: lista(o.bibliotecas).map(biblioteca).filter((b) => b.nome).slice(0, 16), paradigma: linha(o.paradigma, 400), regras: linhas(o.regras, 12, 260), ganha: linha(o.ganha, 400), custa: linha(o.custa, 400), recomendada: o.recomendada === true, de: o.de === 'ia' ? 'ia' : 'pessoa' });

  function normalizar(c) {
    if (!c || typeof c !== 'object') return null;
    const out = {};
    for (const k of Object.keys(FORMAS)) { const ha = new Set(); out[k] = lista(c[k]).filter((x) => x && texto(x.id)).map(FORMAS[k]).filter((x) => !ha.has(x.id) && ha.add(x.id)).slice(0, MAX[k]); }
    // Só se aponta para o que existe: apagar uma coisa tira-a de onde era precisa.
    const ha = Object.fromEntries(Object.keys(FORMAS).map((k) => [k, new Set(out[k].map((x) => x.id))]));
    for (const e of out.ecras) e.vai = e.vai.filter((x) => ha.ecras.has(x) && x !== e.id);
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
      feitos: lista(c.feitos).map((f) => ({ chave: texto(f?.chave, 80), tarefa: texto(f?.tarefa, 80), pecas: ids(f?.pecas, 60) })).filter((f) => f.chave && f.tarefa).slice(0, 200),
    };
  }
  const vazio = () => normalizar({});
  /** O passo a que pertence cada lista. */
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
  function faltas(c, passo, fontes = []) {
    const f = [];
    if (passo === 'ecras') {
      if (!c.ecras.length) return ['Ainda não há ecrãs.'];
      const chega = new Set(c.ecras.flatMap((e) => e.vai));
      const sos = c.ecras.filter((e) => !chega.has(e.id) && !e.vai.length);
      if (c.ecras.length > 1 && sos.length) f.push(`Ninguém chega a ${junta(sos)}, nem sai de lá.`);
      const porChegar = c.ecras.filter((e) => !chega.has(e.id) && !['entrada', 'painel', 'leitura'].includes(e.tipo) && e.vai.length);
      if (porChegar.length) f.push(`Não se diz como se chega a ${junta(porChegar)}.`);
      const semOrigem = c.ecras.filter((e) => !e.serve.length);
      if (semOrigem.length) f.push(`Nada no projecto pede ${junta(semOrigem)}. Ligue-o ao que o pede, ou tire-o.`);
      const servidos = new Set(c.ecras.flatMap((e) => e.serve.map((s) => s.id)));
      const casos = fontes.filter((x) => x.caso && !servidos.has(x.id));
      if (casos.length) f.push(`${casos.length === 1 ? 'Há uma coisa que as pessoas fazem e ainda não tem' : `Há ${casos.length} coisas que as pessoas fazem e ainda não têm`} ecrã: ${casos.slice(0, 5).map((x) => `«${x.nome}»`).join(', ')}${casos.length > 5 ? ` e mais ${casos.length - 5}` : ''}.`);
    }
    if (passo === 'estrutura') {
      if (!c.modulos.length) return ['Ainda não há módulos.'];
      const de = new Map(c.modulos.map((m) => [m.id, m]));
      for (const m of c.modulos) { const mal = m.usa.map((x) => de.get(x)).filter((y) => !TIPOS_MODULO.find(([k]) => k === m.tipo)[3].includes(y.tipo)); if (mal.length) f.push(`${nome(m)} (${nomeDe(TIPOS_MODULO, m.tipo).toLowerCase()}) não devia conhecer ${junta(mal)} (${nomeDe(TIPOS_MODULO, mal[0].tipo).toLowerCase()}). Ponha uma interface do lado de dentro, e quem está fora que a cumpra.`); }
      for (const v of voltas(c.modulos)) f.push(`Andam à volta: ${v.map((x) => de.get(x).nome).join(' → ')}. Um deles tem de deixar de precisar do outro.`);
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
      const semM = c.modulos.filter((m) => !c.pecas.some((p) => p.modulo === m.id));
      if (semM.length) f.push(`Ainda sem peças: ${junta(semM)}.`);
      const semE = c.ecras.filter((e) => !c.pecas.some((p) => p.ecra === e.id));
      if (semE.length) f.push(`Nenhuma página mostra ${junta(semE)}.`);
      const semF = c.pecas.filter((p) => !p.ficheiro);
      if (semF.length) f.push(`Falta o ficheiro de ${junta(semF)}.`);
      const interf = c.pecas.filter((p) => p.tipo === 'interface' && !c.pecas.some((q) => q.cumpre === p.id));
      if (interf.length) f.push(`Ninguém cumpre ${junta(interf)}.`);
      for (const p of c.pecas) {
        const m = mod.get(p.modulo);
        if (!m) continue;
        const mal = precisa(p).map((x) => de.get(x)).filter((q) => q.modulo && q.modulo !== p.modulo && !m.usa.includes(q.modulo));
        if (mal.length) f.push(`${nome(p)}, de «${m.nome}», usa ${junta(mal)}, e a estrutura não deixa. Mude a peça, ou a ligação entre os módulos.`);
      }
      for (const v of voltas(c.pecas.map((p) => ({ ...p, usa: precisa(p) })))) f.push(`Andam à volta: ${v.map((x) => de.get(x).nome).join(' → ')}.`);
      const vistos = new Map();
      for (const p of c.pecas) { const k = `${p.modulo}/${p.nome.toLowerCase()}`; if (vistos.has(k)) f.push(`${nome(p)} e ${nome(vistos.get(k))} têm o mesmo nome no mesmo módulo.`); else vistos.set(k, p); }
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
  const marcaDe = (f) => marca(`${f.nome}|${f.texto || ''}`);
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

  // ---- os pedidos -----------------------------------------------------------------------------------------------
  const MAX_POR_PEDIDO = 9;
  /**
   * O trabalho em pedidos, por ordem. Primeiro o esqueleto (quando ainda não há código), depois um ecrã de cada vez com tudo
   * o que ele precisa e ainda não existe, para haver sempre alguma coisa que se experimenta. O que nenhum ecrã usa vai no fim.
   * Por módulo é a outra ordem: de dentro para fora, para quem prefere acabar uma parte antes de começar outra.
   */
  function pedidos(c) {
    const de = new Map(c.pecas.map((p) => [p.id, p]));
    const feitas = new Set();
    const out = [];
    // Um teste vai com aquilo que experimenta, e quem cumpre uma interface vai com ela: uma interface sozinha não faz nada.
    const companhia = (id) => c.pecas.filter((q) => q.cumpre === id || (q.tipo === 'teste' && q.usa.includes(id)));
    const fecho = (raizes) => {
      const vai = new Set();
      const por = (p) => { if (!p || vai.has(p.id) || feitas.has(p.id)) return; vai.add(p.id); for (const x of precisa(p)) por(de.get(x)); for (const q of companhia(p.id)) por(q); };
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
    if (!c.temCodigo && c.pecas.length) {
      const cfg = c.pecas.filter((p) => p.tipo === 'config');
      out.push({ chave: 'arranque', titulo: 'Começar o projecto: a pasta, a tecnologia e o que faz correr', arranque: true, pecas: cfg.map((p) => p.id), ecras: [], mostra: true });
      cfg.forEach((p) => feitas.add(p.id));
    }
    if (c.ordem === 'modulo') for (const m of porOrdem(c.modulos)) partir(`m:${m.id}`, `Módulo ${m.nome}`, porOrdem(c.pecas.filter((p) => p.modulo === m.id && !feitas.has(p.id)), precisa), { ecras: m.tipo === 'ecras' ? m.ecras : [], modulo: m.id });
    else for (const e of ecrasPorOrdem(c)) partir(`e:${e.id}`, `Ecrã ${e.nome}`, fecho(c.pecas.filter((p) => p.ecra === e.id)), { ecras: [e.id] });
    for (const m of porOrdem(c.modulos)) partir(`r:${m.id}`, `O que falta em ${m.nome}`, porOrdem(c.pecas.filter((p) => p.modulo === m.id && !feitas.has(p.id)), precisa), { ecras: [], modulo: m.id });
    partir('r:', 'Peças sem módulo', c.pecas.filter((p) => !feitas.has(p.id)), { ecras: [] });
    return out.map((t, i) => ({ ...t, n: i + 1, codigo: `T${i + 1}` }));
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
    const cab = `${p.codigo} ${nomeDe(TIPOS_PECA, p.tipo).toLowerCase()} ${p.nome}${p.ficheiro ? `, em ${p.ficheiro}` : ''}`;
    if (curta) return `- ${cab}${p.metodos.length ? `: ${p.metodos.map((m) => m.assinatura).join('; ')}` : ''}`;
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
    const mods = c.modulos.filter((m) => (t.arranque ? true : minhas.some((p) => p.modulo === m.id)));
    const antes = new Set(todos.filter((x) => x.n < t.n).flatMap((x) => x.pecas));
    const usadas = [...new Set(minhas.flatMap(precisa))].filter((x) => antes.has(x) && !t.pecas.includes(x)).map((x) => deP.get(x));
    const depois = todos.filter((x) => x.n > t.n);
    const o = escolhida(c);
    const nomeE = (id) => c.ecras.find((e) => e.id === id)?.nome;
    const artefactos = [...new Set([...ecras, ...mods.filter(() => !t.arranque), ...minhas].flatMap((x) => x.serve.map((s) => s.id)))].map((x) => deF.get(x)).filter(Boolean);
    const regras = fontes.filter((f) => f.tipo === 'regra' && !artefactos.includes(f));
    const sec = (titulo, l) => { const x = lista(l).filter(Boolean); return x.length ? `## ${titulo}\n${x.join('\n')}` : ''; };
    return [
      sec('De que faz parte', [
        sistema && `- O sistema: ${linha(sistema, 400)}`,
        ...ecras.map((e) => `- O ecrã ${e.codigo} «${e.nome}» (${nomeDe(TIPOS_ECRA, e.tipo).toLowerCase()})${e.quem ? `, de ${e.quem}` : ''}. ${e.faz}${e.mostra.length ? ` Mostra: ${e.mostra.join('; ')}.` : ''}${e.accoes.length ? ` Faz-se nele: ${e.accoes.join('; ')}.` : ''}${e.vai.length ? ` Daqui vai-se para: ${e.vai.map(nomeE).join(', ')}.` : ''}`),
        ...mods.map((m) => `- O módulo ${m.codigo} «${m.nome}» (${nomeDe(TIPOS_MODULO, m.tipo).toLowerCase()})${m.pasta ? `, em ${m.pasta}/` : ''}. ${m.faz}${m.usa.length ? ` Só pode precisar de: ${m.usa.map((x) => c.modulos.find((y) => y.id === x).nome).join(', ')}.` : ' Não precisa de nenhum outro.'}`),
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
      ]),
      sec('O que não escrever', [
        ...(t.arranque ? ['- Nenhuma regra do negócio, nenhum ecrã a sério e nenhuma tabela: isso vem nos pedidos seguintes.'] : []),
        ...mods.filter((m) => m.naoFaz && !t.arranque).map((m) => `- Em «${m.nome}»: ${m.naoFaz}`),
        depois.length && !t.arranque && `- Nada do que vem depois: ${depois.flatMap((x) => x.pecas).map((x) => deP.get(x).nome).slice(0, 24).join(', ')}${depois.flatMap((x) => x.pecas).length > 24 ? '…' : ''}. Se precisar de alguma, pare e pergunte.`,
        '- Classes, ficheiros ou bibliotecas que não estejam neste pedido. Se achar que falta uma, diga qual e porquê, e não a escreva.',
      ]),
      sec('O que já existe, e se usa como está', [...usadas.map((p) => peca(c, p, true)), usadas.length && '- Se uma destas não for como aqui se diz, manda o código que lá está: diga a diferença.']),
      o && sec('Com que se escreve', [
        `- ${[o.linguagem, o.framework, o.dados].filter(Boolean).join(', ')}`, o.paradigma && `- ${o.paradigma}`,
        o.bibliotecas.length && `- Bibliotecas, e só estas: ${o.bibliotecas.filter((b) => b.estado !== 'falta').map((b) => `${b.pacote || b.nome}${b.versao ? ` ${b.versao}` : ''}${b.para ? ` (${b.para})` : ''}`).join('; ')}`,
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
      ...(t.mostra ? ecras.flatMap((e) => [`Abre-se «${e.nome}»${e.mostra.length ? ` e vê-se: ${e.mostra.slice(0, 4).join('; ')}` : ''}.`, ...e.accoes.slice(0, 4).map((a) => `Em «${e.nome}» consegue-se: ${a}.`)]) : []),
      minhas.length && `Existem ${minhas.slice(0, 9).map((p) => p.nome).join(', ')}, nos ficheiros combinados e com as assinaturas combinadas.`,
      !t.arranque && minhas.some((p) => ['classe', 'funcao'].includes(p.tipo) && ['regras', 'casos'].includes(c.modulos.find((m) => m.id === p.modulo)?.tipo)) && 'Cada regra tem um teste que corre sem ecrã e sem base de dados.',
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

  return { PASSOS, TIPOS_ECRA, TIPOS_MODULO, TIPOS_PECA, USOS, LETRA, MAX, FORMAS, PASSO_DE, DE_QUEM, MAX_POR_PEDIDO, nomeDe, normalizar, vazio, opcao, codigoNovo, escolhida, porOrdem, voltas, precisa, faltas, mudouAntes, marcarBase, cheio, estado, marcaDe, mudados, pedidos, ecrasPorOrdem, pastaDoRepo, textoPedido, prontoQuando, experimentar, cena };
}));
