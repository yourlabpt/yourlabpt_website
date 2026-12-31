/**
 * Nova plataforma: o que cada página guarda além do desenho e do canvas. Jornadas, dados,
 * versões dos requisitos, aprovações do cliente, sinais do servidor e o que cada pessoa quer ver.
 *
 * Recebe as ferramentas de lib/nova.js (`h`) e devolve a forma e as operações, para o modelo
 * continuar a ser um só: uma revisão, um lixo, um sítio que escreve.
 */
const JQ = require('../public/nova/jornada-quadro');

const TIPOS_AVISO = ['rever', 'responder', 'paradas', 'decidir', 'revisoes', 'problemas', 'canvas'];
const PARTES = ['title', 'condition', 'shall', 'measure', 'rationale', 'verification', 'priority'];
const MAX_PONTOS = 300;

const Campos = require('../public/nova/pacote-campos');
const comercial = require('./nova-comercial');
const SQ = require('../public/nova/sequencia');
const Caderno = require('../public/nova/caderno');
const Estados = require('../public/nova/estados');
const PlanoCodigo = require('../public/nova/plano-codigo');
const Caminhos = require('../public/nova/caminhos');

module.exports = function registos(h) {
  const { texto, lista, numero, novoId, erro, achar, paraLixo, subValido, porRever } = h;

  const oCodigo = (n, sub) => { const k = subValido(n, sub) || ''; if (!n.codigos[k]) n.codigos[k] = PlanoCodigo.vazio(); return n.codigos[k]; };
  const jornada = (j) => (j && texto(j.id) ? { id: texto(j.id, 60), sub: texto(j.sub, 60), titulo: texto(j.titulo, 160) || 'Sem nome', quem: texto(j.quem, 160), passos: lista(j.passos).map((p) => texto(p, 300)).filter(Boolean).slice(0, JQ.MAX.passos), falha: texto(j.falha, 300), desenho: JQ.normalizar(j.desenho), estado: j.estado === 'aprovada' ? 'aprovada' : 'rascunho', em: texto(j.em, 40), actor: ['pessoa', 'sistema'].includes(j.actor) ? j.actor : '', percurso: Caminhos.percurso(j.percurso), doMapa: j.doMapa === true && Boolean(Caminhos.percurso(j.percurso)) } : null);
  const ponto = (p) => (p && texto(p.em) ? Object.fromEntries(Object.entries({ em: texto(p.em, 40), ambiente: p.ambiente === 'teste' ? 'teste' : 'producao', demoraMs: p.demoraMs, codigo: p.codigo, erro: p.erro ? texto(p.erro, 200) : undefined, pedidos: p.pedidos, erros: p.erros, disco: p.disco, carga: p.carga }).filter(([, v]) => v !== undefined && v !== null && v !== '')) : null);

  function normalizar(n) {
    return {
      jornadas: lista(n.jornadas).map(jornada).filter(Boolean),
      // The decisions still to take, to mark with the client (public/nova/caderno.js). One per level.
      cadernos: Object.fromEntries(Object.entries(n.cadernos || {}).map(([sub, c]) => [sub === '' ? '' : texto(sub, 60), Caderno.normalizar(c)]).filter(([, c]) => c)),
      // How the code is planned, from the screens to the requests (public/nova/plano-codigo.js). One per level.
      codigos: Object.fromEntries(Object.entries(n.codigos || {}).map(([sub, c]) => [sub === '' ? '' : texto(sub, 60), PlanoCodigo.normalizar(c)]).filter(([, c]) => c)),
      // What a lesson, an order or a payment goes through. A business drawing: every arrow says who moves it.
      estados: lista(n.estados).map((e) => (e && texto(e.id) ? { id: texto(e.id, 60), sub: texto(e.sub, 60), nome: texto(e.nome, 160) || 'Sem nome', passos: Estados.normalizar(e.passos), em: texto(e.em, 40), por: texto(e.por, 80) } : null)).filter(Boolean).slice(0, 40),
      sequencias: lista(n.sequencias).map(sequencia).filter(Boolean).slice(0, 60),
      entidades: lista(n.entidades).map((e) => (e && texto(e.id) ? { id: texto(e.id, 60), sub: texto(e.sub, 60), nome: texto(e.nome, 80) || 'Sem nome', guarda: texto(e.guarda, 600), pessoal: e.pessoal === true, prazo: texto(e.prazo, 120), quemVe: texto(e.quemVe, 200), estado: e.estado === 'aprovada' ? 'aprovada' : 'rascunho' } : null)).filter(Boolean),
      conjuntos: lista(n.conjuntos).map((c) => (c && c.v ? { v: Math.round(numero(c.v)), sub: texto(c.sub, 60), em: texto(c.em, 40), por: texto(c.por, 80), motivo: texto(c.motivo, 400), requisitos: lista(c.requisitos).filter((r) => r && texto(r.id)), jornadas: lista(c.jornadas).map(jornada).filter(Boolean) } : null)).filter(Boolean).slice(0, 20),
      aprovacoes: lista(n.aprovacoes).map((a) => (a && texto(a.id) ? { id: texto(a.id, 60), titulo: texto(a.titulo, 200), texto: texto(a.texto), estado: ['aprovada', 'recusada'].includes(a.estado) ? a.estado : 'pedida', em: texto(a.em, 40), por: texto(a.por, 80), quem: texto(a.quem, 80), resposta: texto(a.resposta, 1000), respondidaEm: texto(a.respondidaEm, 40) } : null)).filter(Boolean),
      // Questions a person chose to show the client. Nothing reaches a client without this.
      mostrar: [...new Set(lista(n.mostrar).map((x) => texto(x, 80)).filter(Boolean))],
      adiamentos: Object.fromEntries(Object.entries(n.adiamentos || {}).filter(([k, v]) => texto(k) && texto(v))),
      avisos: Object.fromEntries(Object.entries(n.avisos || {}).map(([u, l]) => [u, lista(l).filter((x) => TIPOS_AVISO.includes(x))])),
      // When each person last said «já vi» to what happened without them.
      vistos: Object.fromEntries(Object.entries(n.vistos || {}).filter(([k, v]) => texto(k) && texto(v)).map(([k, v]) => [k, texto(v, 40)])),
      // What the AI proposes for a canvas question, until a person says it is right, changes it or does not know.
      propostas: Object.fromEntries(Object.entries(n.propostas || {}).map(([sub, l]) => [texto(sub, 60), Object.fromEntries(Object.entries(l || {}).map(([k, v]) => [texto(k, 40), propostaLida(v)]).filter(([k, v]) => k && v))])),
      // The first version of everything, written by the AI and waiting for a person to read it (lib/nova-pacote.js).
      pacote: n.pacote && texto(n.pacote.id) ? {
        id: texto(n.pacote.id, 60), em: texto(n.pacote.em, 40), por: texto(n.pacote.por, 80), contado: texto(n.pacote.contado, 6000), pesquisar: n.pacote.pesquisar === true,
        estado: ['a_fazer', 'pronto', 'parado'].includes(n.pacote.estado) ? n.pacote.estado : 'parado', passo: texto(n.pacote.passo, 20), mexeu: texto(n.pacote.mexeu, 40), erro: texto(n.pacote.erro, 400), custoUsd: Math.max(0, numero(n.pacote.custoUsd)),
        feitos: Object.fromEntries(Object.entries(n.pacote.feitos || {}).map(([k, v]) => [texto(k, 20), { erro: texto(v?.erro, 400), nota: texto(v?.nota, 600) }])),
        itens: lista(n.pacote.itens).filter((i) => i && texto(i.id) && Campos.passo(i.passo) && i.dados && typeof i.dados === 'object').slice(0, 160).map((i) => ({ id: texto(i.id, 60), passo: i.passo, dados: i.dados, porque: texto(i.porque, 400), assumi: texto(i.assumi, 400), confirmar: texto(i.confirmar, 300), run: texto(i.run, 60), feito: texto(i.feito, 80), fora: i.fora === true, estado: ['novo', 'certo', 'fora'].includes(i.estado) ? i.estado : 'novo' })),
        ligacoes: lista(n.pacote.ligacoes).slice(0, 60).map((l) => ({ de: texto(l?.de, 80), para: texto(l?.para, 80), frase: texto(l?.frase, 200) })),
        duvidas: lista(n.pacote.duvidas).map((d) => texto(d, 300)).filter(Boolean).slice(0, 10),
      } : null,
      // What was read on the internet, each fact with its page: it goes with every request to the AI.
      factos: lista(n.factos).map((f) => (f && texto(f.facto) ? { facto: texto(f.facto, 300), tema: texto(f.tema, 20), em: texto(f.em, 40), fontes: lista(f.fontes).filter((x) => /^https?:\/\//.test(x?.url || '')).slice(0, 3).map((x) => ({ titulo: texto(x.titulo, 200), url: texto(x.url, 600), data: texto(x.data, 40) })) } : null)).filter(Boolean).slice(0, 24),
      // Decisions with their options prepared, waiting for a person to choose one.
      abertas: lista(n.abertas).map((d) => (d && texto(d.id) ? { id: texto(d.id, 60), sub: texto(d.sub, 60), titulo: texto(d.titulo, 200) || 'Sem nome', sinal: texto(d.sinal, 300), confirmar: lista(d.confirmar).map((x) => texto(x, 200)).filter(Boolean).slice(0, 6), opcoes: lista(d.opcoes).map((o) => (o && texto(o.nome) ? { nome: texto(o.nome, 160), ganha: texto(o.ganha, 600), custa: texto(o.custa, 600), quando: texto(o.quando, 400), recomendada: o.recomendada === true, esperar: o.esperar === true, fontes: lista(o.fontes).filter((f) => /^https?:\/\//.test(f?.url || '')).slice(0, 4).map((f) => ({ titulo: texto(f.titulo, 200), url: texto(f.url, 600), data: texto(f.data, 40) })) } : null)).filter(Boolean).slice(0, 5),
        // How sure the AI is, what is missing to be surer, what this serves, and what was asked or tried because of it.
        certeza: ['alta', 'media', 'baixa'].includes(d.certeza) ? d.certeza : '', falta: texto(d.falta, 400), serve: texto(d.serve, 200), pesquisou: d.pesquisou === true, perguntas: lista(d.perguntas).map((x) => texto(x, 80)).filter(Boolean).slice(0, 12), tarefas: lista(d.tarefas).map((x) => texto(x, 80)).filter(Boolean).slice(0, 12), em: texto(d.em, 40) } : null)).filter(Boolean),
      sinais: {
        limites: { demoraMs: Math.max(0, numero(n.sinais?.limites?.demoraMs, 1000)), erros: Math.max(0, numero(n.sinais?.limites?.erros, 1)), disco: Math.max(0, numero(n.sinais?.limites?.disco, 80)) },
        pontos: lista(n.sinais?.pontos).map(ponto).filter(Boolean).slice(0, MAX_PONTOS),
      },
      // Each screen, by its id (a session) or its file (`repo:index.html`): where it belongs, what was said of it, who understood it.
      ecras: Object.fromEntries(Object.entries(n.ecras || {}).filter(([k, e]) => texto(k) && e && typeof e === 'object').slice(-200).map(([k, e]) => [texto(k, 120), ecra(e)])),
      // The proposals made from the phases: their state, what each phase promised, and the payments by name. No amounts.
      comercial: comercial.normalizar(n.comercial),
      // O que se aprendeu, numa frase, sem ser de uma semana nem de um problema.
      licoes: lista(n.licoes).map((x) => (x && texto(x.texto) ? { id: texto(x.id, 60), texto: texto(x.texto, 400), sub: texto(x.sub, 60), por: texto(x.por, 80), em: texto(x.em, 40) } : null)).filter(Boolean).slice(0, 100),
      // What a person ticked while trying a change, for that version of it only.
      vistorias: Object.fromEntries(Object.entries(n.vistorias || {}).filter(([k, v]) => texto(k) && v?.versao).slice(-60).map(([k, v]) => [texto(k, 80), { versao: texto(v.versao, 200), casos: lista(v.casos).map((x) => texto(x, 300)).filter(Boolean).slice(0, 40), regras: lista(v.regras).map((x) => texto(x, 300)).filter(Boolean).slice(0, 40), por: texto(v.por, 80), em: texto(v.em, 40) }])),
    };
  }
  const ecra = (e = {}) => ({
    jornada: texto(e.jornada, 60), situacao: texto(e.situacao, 200), serve: texto(e.serve, 200), tarefa: texto(e.tarefa, 80),
    // The screen of the plan of the code this is the next version of, and when it was passed there, approved.
    codigo: texto(e.codigo, 60), passou: texto(e.passou, 40),
    notas: lista(e.notas).map((x) => (x && texto(x.id) && texto(x.texto) ? { id: texto(x.id, 60), parte: texto(x.parte, 80), texto: texto(x.texto, 600), quem: texto(x.quem, 80), em: texto(x.em, 40), tratada: x.tratada === true } : null)).filter(Boolean).slice(0, 60),
    prova: e.prova?.em ? { sim: e.prova.sim === true, quem: texto(e.prova.quem, 120), nota: texto(e.prova.nota, 600), versao: texto(e.prova.versao, 120), por: texto(e.prova.por, 80), em: texto(e.prova.em, 40) } : null,
  });
  /** Who talks to whom, in order. `ficheiro` and `escrita`: where it is in the repository, and which drawing went there. */
  const sequencia = (s) => {
    if (!s || !texto(s.id)) return null;
    return { id: texto(s.id, 60), sub: texto(s.sub, 60), titulo: texto(s.titulo, 160) || 'Sem nome', comeca: texto(s.comeca, 300), jornada: texto(s.jornada, 60), jornadaEra: texto(s.jornadaEra, 40), estado: s.estado === 'aprovada' ? 'aprovada' : 'rascunho', ficheiro: /^yourlab\/diagrams\/[a-z0-9-]+\.json$/.test(s.ficheiro || '') ? s.ficheiro : '', escrita: texto(s.escrita, 20), tarefas: lista(s.tarefas).map((x) => texto(x, 80)).filter(Boolean).slice(-60), dispensadas: lista(s.dispensadas).map((x) => texto(x, 140)).filter(Boolean).slice(0, 60), em: texto(s.em, 40), por: texto(s.por, 80), desenho: SQ.normalizar(s.desenho) || { partes: [], passos: [] } };
  };
  const ecraDe = (n, id) => (n.ecras[id] = n.ecras[id] || ecra());

  /** A draft answer waiting for a yes: its text, or the text with what the AI guessed and which run wrote it. */
  const propostaLida = (v) => (v && typeof v === 'object' ? (texto(v.texto) ? { texto: texto(v.texto), assumi: texto(v.assumi, 400), confirmar: texto(v.confirmar, 300), run: texto(v.run, 60) } : null) : texto(v) || null);
  const guardarOuCriar = (l, id, nome, novo) => { if (id) return achar(l, id, nome); l.unshift(novo); return novo; };

  /** Refused, never cut in silence: a drawing that loses steps on saving is worse than an error. */
  const lerDesenho = (d) => {
    if (lista(d?.passos).length > JQ.MAX.passos) erro(`Uma jornada leva até ${JQ.MAX.passos} passos. Divida-a em duas.`);
    if (lista(d?.raias).length > JQ.MAX.raias) erro(`Uma jornada leva até ${JQ.MAX.raias} pessoas ou sistemas. Divida-a em duas.`);
    return JQ.normalizar(d) || erro('A jornada precisa de alguém: junte uma pessoa.');
  };

  const OPS = {
    jornada_guardar(n, a, ctx) {
      if (!texto(a.titulo)) erro('O que quer essa pessoa conseguir?');
      const antes = a.id && achar(n.jornadas, a.id, 'Jornada');
      let passos = a.passos === undefined && antes ? antes.passos : lista(typeof a.passos === 'string' ? a.passos.split('\n') : a.passos).map((p) => texto(String(p).replace(/^\s*\d+[.)]\s*/, ''), JQ.MAX.texto)).filter(Boolean);
      // Steps written as lines are drawn again; the same lines keep the drawing a person made.
      let desenho = antes && JSON.stringify(passos) === JSON.stringify(antes.passos) ? antes.desenho : null;
      // A long line becomes short steps, each with its whole text beside it: nothing is cut.
      if (!a.desenho && !desenho && passos.some((p) => JQ.lerPasso(p).faz.length > JQ.MAX.nome)) {
        const nossos = [ctx.project?.name, ...n.subs.map((s) => s.nome), ...n.blocos.filter((b) => !['pessoa', 'externo'].includes(b.tipo)).map((b) => b.nome)].filter(Boolean);
        desenho = JQ.deTexto({ quem: texto(a.quem, 160), passos }, nossos);
        passos = JQ.passosDe(desenho);
      }
      if (a.desenho) { desenho = lerDesenho(a.desenho); passos = JQ.passosDe(desenho); } else if (!passos.length) erro('Escreva pelo menos um passo.');
      const j = guardarOuCriar(n.jornadas, a.id, 'Jornada', { id: novoId('jor'), sub: subValido(n, a.sub) });
      // What was approved and then changed is a draft again: someone has to look at it.
      Object.assign(j, { titulo: a.titulo, quem: a.quem, passos, desenho, falha: a.falha !== undefined ? a.falha : j.falha, estado: 'rascunho', em: ctx.agora });
      if (a.actor !== undefined) j.actor = a.actor === 'sistema' ? 'sistema' : 'pessoa';
      return { id: j.id, aviso: 'Jornada guardada, em rascunho.' };
    },
    /**
     * A journey as a path of clicks on the map of the screens (public/nova/caminhos.js). One that was born from the map has its
     * steps written from it, and they follow it; one that somebody drew keeps the drawing, and only gains the path.
     */
    jornada_caminho(n, a, ctx) {
      const antes = a.id && achar(n.jornadas, a.id, 'Jornada');
      const sub = antes ? antes.sub : subValido(n, a.sub) || '';
      if (antes && a.percurso === null) { Object.assign(antes, { percurso: null, doMapa: false }); return { id: antes.id, aviso: 'O caminho volta a ler-se dos passos.' }; }
      const p = Caminhos.percurso(a.percurso) || erro('Falta escolher pelo menos um clique.');
      const ecras = new Map((n.codigos[sub]?.ecras || []).map((e) => [e.id, e]));
      const perdido = [p.inicio, ...p.passos.flatMap((x) => [x.de, x.para])].find((id) => id && !ecras.has(id));
      if (perdido) erro('Um dos ecrãs deste caminho já não existe. Escolha-o outra vez.');
      if (!antes && !texto(a.titulo)) erro('O que quer conseguir quem faz isto?');
      const j = antes || guardarOuCriar(n.jornadas, '', 'Jornada', { id: novoId('jor'), sub });
      if (!antes) Object.assign(j, { titulo: texto(a.titulo, 160), quem: texto(a.quem, 160) || 'Quem usa', falha: '', passos: [], desenho: null, actor: 'pessoa' });
      const nosso = n.subs.find((s) => s.id === sub)?.nome || ctx.project?.name || 'A aplicação';
      if (!antes || antes.doMapa || !antes.passos.length) { const desenho = JQ.normalizar(Caminhos.emDesenho(j.quem, nosso, p, (id) => ecras.get(id)?.nome || 'outro ecrã')); Object.assign(j, { desenho, passos: JQ.passosDe(desenho), doMapa: true }); }
      Object.assign(j, { percurso: p, estado: 'rascunho', em: ctx.agora });
      return { id: j.id, aviso: antes ? 'Caminho guardado.' : 'Jornada guardada, em rascunho.' };
    },
    /** The board of a journey, as it is now. Its lines of text follow the drawing. */
    jornada_desenhar(n, a, ctx) {
      const j = achar(n.jornadas, a.id, 'Jornada');
      const desenho = lerDesenho(a.desenho);
      if (JSON.stringify(desenho) === JSON.stringify(j.desenho)) return { aviso: '' };
      const era = j.estado;
      // Somebody drew it by hand: from now on the steps are theirs, and the path stays beside them.
      Object.assign(j, { desenho, passos: JQ.passosDe(desenho), estado: 'rascunho', em: ctx.agora, doMapa: false });
      return { aviso: era === 'aprovada' ? 'Mudou: a jornada volta a rascunho.' : '' };
    },
    jornada_aprovar(n, a, ctx) {
      const j = achar(n.jornadas, a.id, 'Jornada');
      if (!j.passos.length) erro('Desenhe primeiro o que acontece.');
      j.estado = 'aprovada';
      porRever(n, [['Desenho', 'O desenho responde a esta jornada?']], `Jornada aprovada: ${j.titulo}.`, ctx.agora, j.sub);
      return { aviso: 'Aprovada.' };
    },
    jornada_apagar(n, a, ctx) {
      const j = achar(n.jornadas, a.id, 'Jornada');
      n.jornadas = n.jornadas.filter((x) => x !== j);
      return { aviso: 'Jornada no lixo.', anular: paraLixo(n, 'jornada', j.titulo, j, ctx).id };
    },

    sequencia_guardar(n, a, ctx) {
      if (!texto(a.titulo) && !a.id) erro('O que é que acontece? Dê-lhe um nome.');
      const s = guardarOuCriar(n.sequencias, a.id, 'Sequência', { id: novoId('seq'), sub: subValido(n, a.sub), tarefas: [], dispensadas: [], estado: 'rascunho', desenho: { partes: [], passos: [] } });
      for (const k of ['titulo', 'comeca', 'jornada', 'jornadaEra', 'ficheiro', 'escrita']) if (a[k] !== undefined) s[k] = a[k];
      if (a.desenho) s.desenho = SQ.normalizar(a.desenho) || erro('Esta sequência não se consegue ler.');
      Object.assign(s, { em: ctx.agora, por: ctx.nome });
      return { id: s.id, aviso: a.id ? 'Guardado.' : '' };
    },
    sequencia_desenhar(n, a, ctx) {
      const s = achar(n.sequencias, a.id, 'Sequência');
      const desenho = SQ.normalizar(a.desenho) || erro('Esta sequência não se consegue ler.');
      if (JSON.stringify(desenho) === JSON.stringify(s.desenho)) return { aviso: '' };
      const era = s.estado;
      Object.assign(s, { desenho, estado: 'rascunho', em: ctx.agora, por: ctx.nome });
      return { aviso: era === 'aprovada' ? 'Mudou: a sequência volta a rascunho.' : '' };
    },
    sequencia_aprovar(n, a, ctx) {
      if (!ctx.quemId) erro('Aprovar é de uma pessoa.');
      const s = achar(n.sequencias, a.id, 'Sequência');
      const grave = SQ.faltas(s.desenho).find((x) => x.grave);
      if (grave) erro(grave.texto);
      s.estado = 'aprovada';
      return { aviso: 'Aprovada. Já se pode pedir a partir dela.' };
    },
    /** Which file it went to, and which drawing it was: so a later change shows. */
    sequencia_escrita(n, a) {
      const s = achar(n.sequencias, a.id, 'Sequência');
      Object.assign(s, { ficheiro: a.ficheiro, escrita: SQ.impressao(s.desenho) });
      return { aviso: '' };
    },
    /** A difference with the drawing that a person says is fine as it is. */
    sequencia_dispensar(n, a) {
      const s = achar(n.sequencias, a.id, 'Sequência');
      s.dispensadas = [...new Set([...s.dispensadas, texto(a.chave, 140)])];
      return { aviso: 'Fica assim.' };
    },
    sequencia_apagar(n, a, ctx) {
      const s = achar(n.sequencias, a.id, 'Sequência');
      n.sequencias = n.sequencias.filter((x) => x !== s);
      return { aviso: 'Sequência no lixo.', anular: paraLixo(n, 'sequencia', s.titulo, s, ctx).id };
    },

    estado_guardar(n, a, ctx) {
      if (!texto(a.nome)) erro('Que coisa é que muda de estado?');
      const passos = Array.isArray(a.passos) ? Estados.normalizar(a.passos) : Estados.deLinhas(a.passos);
      if (!passos.length) erro('Escreva pelo menos um passo: Reservada -> Paga: o cliente paga');
      const e = guardarOuCriar(n.estados, a.id, 'Desenho', { id: novoId('est'), sub: subValido(n, a.sub) });
      Object.assign(e, { nome: a.nome, passos, em: ctx.agora, por: ctx.nome });
      return { id: e.id, aviso: 'Guardado.' };
    },
    estado_apagar(n, a, ctx) {
      const e = achar(n.estados, a.id, 'Desenho');
      n.estados = n.estados.filter((x) => x !== e);
      return { aviso: 'No lixo.', anular: paraLixo(n, 'estado', e.nome, e, ctx).id };
    },

    // ---- the caderno: marking and writing in it. What passes to the project is in lib/nova-caderno.js.
    caderno_caixa(n, a, ctx) {
      const c = oCaderno(n, a.sub);
      const antes = a.id ? achar(c.caixas, a.id, 'Caixa') : null;
      const f = Caderno.folha(antes?.folha || a.folha);
      if (!f?.letra) erro('Folha desconhecida.');
      if (!texto(a.titulo ?? antes?.titulo)) erro('Escreva o que é, numa frase.');
      if (!antes && c.caixas.length >= Caderno.MAX.caixas) erro('Este caderno está cheio. Apague o que já não serve.');
      const mudado = Object.fromEntries([...f.campos, 've'].filter((k) => a[k] !== undefined).map((k) => [k, a[k]]));
      const nova = Caderno.caixa({ ...(antes || { id: novoId('cx'), folha: f.id, codigo: Caderno.codigoNovo(c, f.id), de: 'nova', em: ctx.agora, por: ctx.nome }), ...mudado });
      if (antes) c.caixas[c.caixas.indexOf(antes)] = nova; else c.caixas.push(nova);
      // Dropped between two others: `antes` is the one it comes before, or nothing for the end of its group.
      if (a.antes !== undefined) porAntes(c, nova, texto(a.antes));
      c.v += 1;
      return { id: nova.id, codigo: nova.codigo, aviso: '', registo: `Caderno, ${nova.codigo} ${antes ? 'mudou' : 'escrita'}: ${texto(nova.titulo, 120)}` };
    },
    caderno_caixa_apagar(n, a, ctx) {
      const c = oCaderno(n, a.sub);
      const x = achar(c.caixas, a.id, 'Caixa');
      c.caixas = c.caixas.filter((y) => y !== x);
      if (x.noPlano) c.tiradas = [...(c.tiradas || []), x.noPlano];
      c.v += 1;
      return { aviso: `${x.codigo} saiu do caderno.`, anular: paraLixo(n, 'caixa', `${x.codigo}: ${x.titulo}`, x, ctx, { caderno: texto(a.sub) }).id };
    },
    /**
     * Several changes read and ticked by a person, all or none: what the AI proposed to correct (packs-caderno.js),
     * or the ideas of the AI thrown out in one go. One «Anular» puts everything back.
     */
    caderno_varias(n, a, ctx) {
      const c = oCaderno(n, a.sub);
      const l = lista(a.mudancas).slice(0, Caderno.MAX.caixas);
      if (!l.length) erro('Não escolheu nenhuma mudança.');
      const antes = [];
      const juntas = [];
      const seguinte = {};
      let nova = [...c.caixas];
      const sessao = c.sessoes.find((s) => !s.ate)?.id || '';
      for (const m of l) {
        const x = m.faz === 'junta' ? null : achar(nova, m.id, 'Caixa');
        if (x) antes.push(x);
        if (m.faz === 'tira') { seguinte[x.id] = nova[nova.indexOf(x) + 1]?.id || ''; nova = nova.filter((y) => y !== x); continue; }
        const f = Caderno.folha(x?.folha || m.folha);
        if (!f?.letra) erro('Folha desconhecida.');
        const k = Object.fromEntries([...f.campos, 've', 'marca', 'escolha', 'outro', 'resposta'].filter((y) => m.campos?.[y] !== undefined).map((y) => [y, m.campos[y]]));
        if (k.titulo !== undefined && !texto(k.titulo)) erro('Uma caixa não pode ficar sem nome.');
        if (!x && !texto(k.titulo)) erro('Escreva o que é, numa frase.');
        if (!x && nova.length >= Caderno.MAX.caixas) erro('Este caderno está cheio. Apague o que já não serve.');
        const decide = ['marca', 'escolha', 'outro', 'resposta', 've'].some((y) => k[y] !== undefined);
        const y = Caderno.caixa({ ...(x || { id: novoId('cx'), folha: f.id, codigo: Caderno.codigoNovo({ ...c, caixas: nova }, f.id), de: 'nova' }), ...k, ...(decide || !x ? { por: ctx.nome, em: ctx.agora, cliente: false, sessao: decide ? sessao : '' } : {}) });
        if (x) nova[nova.indexOf(x)] = y; else { juntas.push(y.id); const i = nova.map((z) => z.folha).lastIndexOf(f.id); nova.splice(i < 0 ? nova.length : i + 1, 0, y); }
      }
      c.caixas = nova;
      const tira = l.filter((m) => m.faz === 'tira').map((m) => antes.find((x) => x.id === m.id)?.noPlano).filter(Boolean);
      if (tira.length) c.tiradas = [...(c.tiradas || []), ...tira];
      c.v += 1;
      const lixo = paraLixo(n, 'caixas', `${l.length === 1 ? 'Uma mudança' : `${l.length} mudanças`} no caderno`, { antes, juntas, seguinte }, ctx, { caderno: texto(a.sub) });
      return { aviso: `${l.length === 1 ? 'Uma mudança escrita' : `${l.length} mudanças escritas`} no caderno.`, anular: lixo.id, registo: `Caderno: ${l.length} mudanças de uma vez` };
    },
    // ---- o plano do código
    codigo_guardar(n, a) {
      const qual = PlanoCodigo.PASSO_DE[a.qual] ? a.qual : erro('Não sei o que é isso.');
      const c = oCodigo(n, a.sub);
      const x = a.id ? achar(c[qual], a.id, 'Isto') : null;
      const campos = a.campos && typeof a.campos === 'object' ? a.campos : {};
      if (campos.nome !== undefined ? !texto(campos.nome) : !x) erro('Falta o nome.');
      if (qual === 'repos' && campos.endereco !== undefined && !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(campos.endereco)) erro('Escreva o endereço inteiro do repositório, como https://github.com/dono/nome.');
      if (!x && c[qual].length >= PlanoCodigo.MAX[qual]) erro('Já não cabem mais aqui.');
      const y = PlanoCodigo.FORMAS[qual]({ ...(x || { id: novoId(qual.slice(0, 3)), codigo: PlanoCodigo.codigoNovo(c, qual) }), ...campos, id: x?.id || undefined, codigo: x?.codigo || PlanoCodigo.codigoNovo(c, qual) });
      if (!x) y.id = novoId(qual.slice(0, 3));
      if (x) c[qual][c[qual].indexOf(x)] = y; else c[qual].push(y);
      if (qual === 'pecas') PlanoCodigo.ligarMuda(c);
      // Dizer de onde vem não muda o que se planeou.
      if (!x || Object.keys(campos).some((k) => k !== 'serve')) c.v[PlanoCodigo.PASSO_DE[qual]] += 1;
      return { id: y.id, aviso: '', registo: `Código: ${y.codigo} ${y.nome}` };
    },
    /**
     * One click more on a screen, said by a person. If the screen is already written, this is something it has to change: it
     * goes to the request of that screen, in the same words, and leaves it if the click is taken away.
     */
    codigo_clique(n, a) {
      const c = oCodigo(n, a.sub);
      const e = achar(c.ecras, a.ecra, 'Ecrã');
      const dito = (k) => { const t = k.para && c.ecras.find((x) => x.id === k.para); return `Juntar «${k.em || `Ir para ${t?.nome}`}»${t ? `, que abre ${t.codigo} ${t.nome}` : ', sem sair do ecrã'}.`; };
      const semIsso = (k) => e.muda.replace(dito(k), '').replace(/\s+/g, ' ').trim();
      if (a.apagar) {
        const k = achar(e.cliques, a.id, 'Clique');
        if (k.de !== 'pessoa') erro('Este clique está no código ou no desenho. Peça a mudança do ecrã para o tirar.');
        e.muda = semIsso(k); e.cliques = e.cliques.filter((x) => x !== k); if (!e.cliques.some((x) => x.para === k.para)) e.vai = e.vai.filter((x) => x !== k.para);
        c.v.ecras += 1;
        return { aviso: 'Clique tirado.' };
      }
      const k = { id: novoId('clq'), em: texto(a.em, 80), para: texto(a.para, 60), de: 'pessoa' };
      if (k.para) achar(c.ecras, k.para, 'O ecrã para onde vai');
      if (!k.em) erro('Em que é que se toca? Escreva o que lá se lê.');
      if (e.cliques.length >= 40) erro('Já não cabem mais cliques neste ecrã.');
      if (e.cliques.some((x) => Caminhos.liso(x.em) === Caminhos.liso(k.em) && x.para === k.para)) erro('Esse clique já lá está.');
      e.cliques.push(k); if (k.para && k.para !== e.id && !e.vai.includes(k.para)) e.vai.push(k.para);
      const pede = PlanoCodigo.existe(e);
      if (pede) e.muda = `${e.muda} ${dito(k)}`.trim();
      c.v.ecras += 1;
      return { id: k.id, aviso: pede ? 'Fica no plano, e no pedido deste ecrã.' : 'Clique guardado.' };
    },
    /** Out go one or several, and everything that pointed at them stops pointing. «Anular» brings back both. */
    codigo_apagar(n, a, ctx) {
      const qual = PlanoCodigo.PASSO_DE[a.qual] ? a.qual : erro('Não sei o que é isso.');
      const c = oCodigo(n, a.sub);
      const l = lista(a.ids).map((id) => achar(c[qual], id, 'Isto'));
      if (!l.length) erro('Não escolheu nada.');
      const lixo = paraLixo(n, 'codigo', l.length === 1 ? `${l[0].codigo} ${l[0].nome}` : `${l.length} do plano do código`, { antes: JSON.parse(JSON.stringify({ ecras: c.ecras, modulos: c.modulos, pecas: c.pecas, repos: c.repos })), saem: l.map((x) => x.id), qual }, ctx, { codigo: texto(a.sub) });
      c[qual] = c[qual].filter((x) => !l.includes(x));
      c.v[PlanoCodigo.PASSO_DE[qual]] += 1;
      return { aviso: l.length === 1 ? `${l[0].codigo} saiu do plano.` : `Saíram ${l.length}.`, anular: lixo.id };
    },
    codigo_tecnologia(n, a, ctx) {
      const c = oCodigo(n, a.sub);
      const t = c.tecnologia;
      if (a.apagar) { achar(t.opcoes, a.id, 'Opção'); t.opcoes = t.opcoes.filter((o) => o.id !== a.id); if (t.escolhida === a.id) t.escolhida = ''; c.v.tecnologia += 1; return { aviso: 'Opção tirada.' }; }
      const x = a.id ? achar(t.opcoes, a.id, 'Opção') : null;
      let id = x?.id;
      if (a.campos) {
        const y = PlanoCodigo.opcao({ ...(x || { id: novoId('tec') }), ...a.campos, id: x?.id || novoId('tec') });
        if (!y.linguagem) erro('Falta a linguagem.');
        if (x) t.opcoes[t.opcoes.indexOf(x)] = y; else t.opcoes = [...t.opcoes, y].slice(-6);
        id = y.id;
      }
      if (a.escolher) { t.escolhida = id; if (a.porque !== undefined) t.porque = texto(a.porque, 600); t.por = ctx.nome; t.em = ctx.agora; PlanoCodigo.marcarBase(c, 'tecnologia'); }
      c.v.tecnologia += 1;
      return { id, aviso: a.escolher ? `Escolhida: ${t.opcoes.find((o) => o.id === id).nome}.` : 'Guardado.' };
    },
    /** «Está certo»: this step, as it is now, made from the ones before as they are now. */
    codigo_certo(n, a) {
      const c = oCodigo(n, a.sub);
      if (!PlanoCodigo.PASSOS.some((p) => p.id === a.passo)) erro('Não sei que passo é esse.');
      if (a.sim === false) delete c.certo[a.passo]; else { c.certo[a.passo] = c.v[a.passo]; PlanoCodigo.marcarBase(c, a.passo); }
      return { aviso: '' };
    },
    /** Várias ligações de uma vez: o ecrã, o módulo ou a peça, e o que no projecto o pede. */
    codigo_ligar(n, a) {
      const c = oCodigo(n, a.sub);
      let conta = 0;
      for (const p of lista(a.pares).slice(0, 200)) {
        const qual = ['ecras', 'modulos', 'pecas'].find((k) => c[k].some((x) => x.id === p?.id));
        const x = qual && c[qual].find((y) => y.id === p.id);
        const id = texto(p?.fonte, 160);
        if (!x || !id || x.serve.some((s) => s.id === id) || x.serve.length >= 24) continue;
        x.serve.push({ id, h: texto(p.h, 12) });
        conta += 1;
      }
      return { aviso: conta ? `${conta === 1 ? 'Uma ligação feita' : `${conta} ligações feitas`}.` : 'Já estavam ligados.' };
    },
    /** «É um que já existe»: o que se planeou era outro nome para uma coisa que o código já tem. As ligações passam para ela. */
    codigo_juntar(n, a, ctx) {
      const qual = ['ecras', 'modulos'].includes(a.qual) ? a.qual : erro('Não sei o que é isso.');
      const c = oCodigo(n, a.sub);
      const x = achar(c[qual], a.id, 'Isto');
      const y = achar(c[qual], a.em, 'O que já existe');
      if (x === y) erro('São a mesma coisa.');
      const lixo = paraLixo(n, 'codigo', `${x.codigo} ${x.nome}`, { antes: JSON.parse(JSON.stringify({ ecras: c.ecras, modulos: c.modulos, pecas: c.pecas, repos: c.repos })), saem: [x.id], qual }, ctx, { codigo: texto(a.sub) });
      for (const s of x.serve) if (!y.serve.some((z) => z.id === s.id) && y.serve.length < 60) y.serve.push(s);
      if (qual === 'ecras' && !y.desenho) y.desenho = x.desenho;
      for (const k of ['ecras', 'modulos', 'pecas']) for (const z of c[k]) { for (const campo of ['vai', 'usa', 'ecras']) if (Array.isArray(z[campo]) && z[campo].includes(x.id)) z[campo] = [...new Set(z[campo].map((v) => (v === x.id ? y.id : v)))].filter((v) => v !== z.id); for (const q of z.cliques || []) if (q.para === x.id) q.para = y.id; if (z.modulo === x.id) z.modulo = y.id; if (z.ecra === x.id) z.ecra = y.id; }
      for (const j of n.jornadas) if (qual === 'ecras' && j.percurso) for (const q of [j.percurso, ...j.percurso.passos]) for (const k of ['inicio', 'de', 'para']) if (q[k] === x.id) q[k] = y.id;
      c[qual] = c[qual].filter((z) => z !== x);
      return { id: y.id, aviso: `${x.nome} passou a ser ${y.codigo} ${y.nome}.`, anular: lixo.id };
    },
    codigo_como(n, a) {
      const c = oCodigo(n, a.sub);
      if (a.ordem !== undefined) c.ordem = a.ordem === 'modulo' ? 'modulo' : 'ecra';
      if (a.temCodigo !== undefined) c.temCodigo = a.temCodigo === true;
      return { aviso: '' };
    },
    /** An artefact changed and somebody looked at what was planned from it: it is still right, with what it says now. */
    codigo_revisto(n, a) {
      const c = oCodigo(n, a.sub);
      for (const k of ['ecras', 'modulos', 'pecas']) for (const x of c[k]) x.serve = x.serve.map((s) => (s.id === a.fonte ? (a.h ? { id: s.id, h: texto(a.h, 12) } : null) : s)).filter(Boolean);
      return { aviso: 'Fica como está, já visto.' };
    },
    caderno_ordem(n, a) {
      const c = oCaderno(n, a.sub);
      const x = achar(c.caixas, a.id, 'Caixa');
      const l = c.caixas.filter((y) => y.folha === x.folha && y.grupo === x.grupo);
      const viz = l[l.indexOf(x) + (a.por > 0 ? 1 : -1)];
      if (viz) { const [i, j] = [c.caixas.indexOf(x), c.caixas.indexOf(viz)]; [c.caixas[i], c.caixas[j]] = [viz, x]; c.v += 1; }
      return { aviso: '' };
    },
    /** Something a phase delivers goes to another phase, and keeps being chosen if it was. */
    caderno_entrega(n, a) {
      const c = oCaderno(n, a.sub);
      const [x, y] = [achar(c.caixas, a.de, 'Fase'), achar(c.caixas, a.para, 'Fase')];
      const t = texto(a.texto);
      if (x.folha !== 'marcos' || y.folha !== 'marcos') erro('Só se muda de fase o que se entrega numa fase.');
      if (!x.opcoes.includes(t)) erro('Isto já não está nessa fase.');
      if (x.opcoes.length === 1) erro('A fase ficava sem nada para entregar. Tire a fase, em vez disso.');
      if (y.opcoes.length >= 12) erro('Essa fase já tem doze entregas. Divida-a em duas.');
      const ia = !x.escolha.length || x.escolha.includes(t);
      const tudo = (z) => (z.escolha.length ? z.escolha : z.opcoes);
      const [ex, ey] = [tudo(x).filter((o) => o !== t), tudo(y)];
      x.opcoes = x.opcoes.filter((o) => o !== t);
      x.escolha = ex.length === x.opcoes.length ? [] : ex;
      if (!y.opcoes.includes(t)) y.opcoes = [...y.opcoes, t];
      const fica = ia ? [...new Set([...ey, t])] : ey;
      y.escolha = fica.length === y.opcoes.length ? [] : fica;
      c.v += 1;
      return { aviso: '' };
    },
    caderno_marcar: (n, a, ctx) => marcar(n, a, ctx, false),
    caderno_nota: (n, a, ctx) => anotar(n, a, ctx, false),
    caderno_nota_apagar(n, a) {
      const c = oCaderno(n, a.sub);
      achar(c.notas, a.id, 'Nota');
      c.notas = c.notas.filter((x) => x.id !== a.id);
      c.v += 1;
      return { aviso: '' };
    },
    caderno_riscar(n, a) {
      const c = oCaderno(n, a.sub);
      c.riscos = a.apagar === 'tudo' ? [] : a.apagar ? c.riscos.slice(0, -1) : [...c.riscos, a.risco];
      c.v += 1;
      return { aviso: '' };
    },
    /** A conversation with the client: what is marked during it says so. */
    caderno_sessao(n, a, ctx) {
      const c = oCaderno(n, a.sub);
      const aberta = c.sessoes.find((s) => !s.ate);
      if (a.acabar) { if (aberta) aberta.ate = ctx.agora; } else if (!aberta) c.sessoes.push({ id: novoId('ses'), em: ctx.agora, ate: '', com: a.com, por: ctx.nome });
      c.v += 1;
      return { aviso: '', id: aberta?.id || '' };
    },
    caderno_partilhar(n, a) {
      const c = oCaderno(n, a.sub);
      c.partilhado = a.sim === true;
      c.v += 1;
      return { aviso: c.partilhado ? 'O cliente já pode abrir o caderno, marcar e deixar notas.' : 'O cliente deixou de ver o caderno.' };
    },
    caderno_apagar(n, a, ctx) {
      const c = oCaderno(n, a.sub);
      const sub = texto(a.sub);
      delete n.cadernos[sub];
      delete n.codigos[sub];
      return { aviso: 'Caderno no lixo. O que já passou para o projecto fica.', anular: paraLixo(n, 'caderno', 'Caderno de decisões', c, ctx, { sub }).id };
    },

    entidade_guardar(n, a) {
      if (!texto(a.nome) || !texto(a.guarda)) erro('Diga o que é, e o que se guarda.');
      const pessoal = a.pessoal === true || a.pessoal === 'sim';
      if (pessoal && !texto(a.prazo)) erro('São dados de pessoas: diga por quanto tempo se guardam.');
      const e = guardarOuCriar(n.entidades, a.id, 'Entidade', { id: novoId('ent'), sub: subValido(n, a.sub) });
      Object.assign(e, { nome: a.nome, guarda: a.guarda, pessoal, prazo: a.prazo, quemVe: a.quemVe, estado: a.estado === 'aprovada' ? 'aprovada' : 'rascunho' });
      return { id: e.id, aviso: 'Guardado.' };
    },
    entidade_apagar(n, a, ctx) {
      const e = achar(n.entidades, a.id, 'Entidade');
      n.entidades = n.entidades.filter((x) => x !== e);
      return { aviso: 'No lixo.', anular: paraLixo(n, 'entidade', e.nome, e, ctx).id };
    },

    /** Takes a picture of the requirements and journeys of this level, to compare or go back to. */
    requisitos_guardar(n, a, ctx) {
      const sub = subValido(n, a.sub);
      if (!texto(a.motivo)) erro('Diga porque mudou.');
      const requisitos = lista(ctx.project.requirements).filter((r) => (n.etiquetas[r.id] || '') === sub || !sub).map((r) => ({ id: r.id, type: r.type, status: r.status, source: r.source === 'openspec' ? 'openspec' : '', ...Object.fromEntries(PARTES.map((k) => [k, texto(r[k], 800)])) }));
      const jornadas = n.jornadas.filter((j) => j.sub === sub || !sub);
      if (!requisitos.length && !jornadas.length) erro('Ainda não há requisitos para guardar.');
      const v = Math.max(0, ...n.conjuntos.filter((c) => c.sub === sub).map((c) => c.v)) + 1;
      n.conjuntos.unshift({ v, sub, em: ctx.agora, por: ctx.nome, motivo: a.motivo, requisitos, jornadas: JSON.parse(JSON.stringify(jornadas)) });
      return { aviso: `Versão ${v} dos requisitos guardada.` };
    },
    /** Back to an earlier text. What lives in the repository is not touched: there, git keeps the versions. */
    requisitos_repor(n, a, ctx) {
      const sub = subValido(n, a.sub);
      const c = n.conjuntos.find((x) => x.sub === sub && x.v === Math.round(numero(a.v))) || erro('Versão não encontrada.');
      const agora = new Map(lista(ctx.project.requirements).map((r) => [r.id, r]));
      let mudados = 0;
      for (const r of c.requisitos.filter((x) => x.source !== 'openspec')) {
        const actual = agora.get(r.id);
        const campos = Object.fromEntries([...PARTES, 'type', 'status'].map((k) => [k, r[k]]));
        if (actual) Object.assign(actual, campos, { updatedAt: ctx.agora });
        else {
          ctx.project.requirements = [...lista(ctx.project.requirements), { id: r.id, ...campos, createdAt: ctx.agora, updatedAt: ctx.agora }];
          if (sub) n.etiquetas[r.id] = sub;
        }
        mudados += 1;
      }
      n.jornadas = [...n.jornadas.filter((j) => sub && j.sub !== sub), ...c.jornadas];
      return { aviso: `${mudados} requisitos voltaram à versão ${c.v}. O que foi criado depois ficou.` };
    },

    adiar_item(n, a, ctx) {
      const ids = (Array.isArray(a.ids) ? a.ids : [a.id]).map((x) => texto(x, 120)).filter(Boolean);
      if (!ids.length) erro('Falta o item.');
      const amanha = new Date(Date.parse(ctx.agora) + 86400000).toISOString().slice(0, 10);
      for (const id of ids) n.adiamentos[id] = amanha;
      for (const [k, v] of Object.entries(n.adiamentos)) if (v < ctx.agora.slice(0, 10)) delete n.adiamentos[k];
      return { aviso: 'Volta amanhã.' };
    },
    avisos_vistos(n, a, ctx) {
      if (!ctx.quemId) erro('Só uma pessoa marca os seus avisos.');
      n.vistos[ctx.quemId] = ctx.agora;
      return { aviso: 'Visto. Nada foi apagado.' };
    },
    canvas_propor(n, a, ctx) {
      const sub = subValido(n, a.sub);
      // `null` throws one away: the person said it does not serve.
      n.propostas[sub] = Object.fromEntries(Object.entries({ ...(n.propostas[sub] || {}), ...(a.itens || {}) }).filter(([, v]) => propostaLida(v)));
      return { aviso: '' };
    },
    decisao_abrir(n, a, ctx) {
      const d = { id: novoId('dec'), sub: subValido(n, a.sub), titulo: texto(a.titulo, 200) || erro('Que decisão?'), sinal: a.sinal, confirmar: a.confirmar, opcoes: lista(a.opcoes), certeza: a.certeza, falta: a.falta, serve: a.serve, pesquisou: a.pesquisou, perguntas: a.perguntas, tarefas: a.tarefas, em: ctx.agora };
      if (d.opcoes.length < 2) erro('Uma decisão precisa de duas opções.');
      n.abertas = [d, ...n.abertas.filter((x) => x.id !== a.id)];
      return { aviso: '', id: d.id };
    },
    /** The same decision after looking further: its options are new, its questions and tests stay. */
    decisao_melhorar(n, a, ctx) {
      const d = achar(n.abertas, a.id, 'Decisão');
      if (a.opcoes !== undefined && lista(a.opcoes).length < 2) erro('Uma decisão precisa de duas opções.');
      Object.assign(d, Object.fromEntries(['opcoes', 'sinal', 'confirmar', 'certeza', 'falta', 'serve', 'pesquisou'].filter((k) => a[k] !== undefined).map((k) => [k, a[k]])), { em: ctx.agora });
      if (a.pergunta) d.perguntas = [...d.perguntas, a.pergunta];
      if (a.tarefa) d.tarefas = [...d.tarefas, a.tarefa];
      return { aviso: '' };
    },
    decisao_fechar(n, a) {
      n.abertas = n.abertas.filter((x) => x.id !== a.id);
      return { aviso: '' };
    },
    decisao_apagar(n, a, ctx) {
      const d = achar(n.abertas, a.id, 'Decisão');
      n.abertas = n.abertas.filter((x) => x !== d);
      return { aviso: 'No lixo.', anular: paraLixo(n, 'aberta', d.titulo, d, ctx).id };
    },
    avisos_escolher(n, a, ctx) {
      if (!ctx.quemId) erro('Só uma pessoa escolhe os seus avisos.');
      n.avisos[ctx.quemId] = lista(a.escondidos).filter((x) => TIPOS_AVISO.includes(x));
      return { aviso: 'Guardado. Só muda a sua página Hoje.' };
    },

    aprovacao_pedir(n, a, ctx) {
      if (!texto(a.titulo) || !texto(a.texto)) erro('Diga o que o cliente aprova, em palavras simples.');
      n.aprovacoes.unshift({ id: novoId('apr'), titulo: a.titulo, texto: a.texto, estado: 'pedida', em: ctx.agora, por: ctx.nome });
      return { aviso: 'O cliente vê o pedido quando entrar.' };
    },
    aprovacao_retirar(n, a, ctx) {
      const x = achar(n.aprovacoes, a.id, 'Pedido');
      if (x.estado !== 'pedida') erro('Já foi respondido: fica no registo.');
      n.aprovacoes = n.aprovacoes.filter((y) => y !== x);
      return { aviso: 'Pedido retirado.', anular: paraLixo(n, 'aprovacao', x.titulo, x, ctx).id };
    },
    mostrar_cliente(n, a) {
      const id = texto(a.id, 80);
      n.mostrar = a.sim ? [...new Set([...n.mostrar, id])] : n.mostrar.filter((x) => x !== id);
      return { aviso: a.sim ? 'O cliente passa a ver esta pergunta.' : 'O cliente deixou de a ver.' };
    },

    // ---- os ecrãs: a que jornada pertencem, o que se disse deles, e quem os percebeu
    ecra_ligar(n, a) {
      const id = texto(a.id, 120) || erro('Que ecrã?');
      const e = ecraDe(n, id);
      if (a.jornada !== undefined) { if (a.jornada && !n.jornadas.some((j) => j.id === a.jornada)) erro('Jornada não encontrada.'); e.jornada = texto(a.jornada, 60); }
      for (const k of ['situacao', 'serve', 'tarefa', 'codigo']) if (a[k] !== undefined) e[k] = texto(a[k], 200);
      return { aviso: 'Guardado.' };
    },
    /** An approved screen goes to the page Código: what changes in the one that exists, or one more to write. */
    ecra_para_codigo(n, a, ctx) {
      const id = texto(a.id, 120) || erro('Que ecrã?');
      const e = ecraDe(n, id);
      const c = oCodigo(n, a.sub);
      const nome = texto(a.nome, 120) || erro('Falta o nome do ecrã.');
      const mesmo = (x) => x.nome.trim().toLowerCase() === nome.trim().toLowerCase();
      let x = c.ecras.find((y) => y.id === e.codigo) || c.ecras.find((y) => y.desenho === id) || c.ecras.find(mesmo);
      if (!x) {
        if (c.ecras.length >= PlanoCodigo.MAX.ecras) erro('Já não cabem mais ecrãs no plano.');
        x = PlanoCodigo.FORMAS.ecras({ id: novoId('ecr'), codigo: PlanoCodigo.codigoNovo(c, 'ecras'), nome, faz: texto(a.muda, 480), de: 'pessoa' });
        c.ecras.push(x);
      }
      Object.assign(x, { desenho: id, desenhoFic: texto(a.ficheiro, 300) });
      if (PlanoCodigo.existe(x)) x.muda = texto(`Passa a ser como o desenho aprovado.${a.muda ? ` ${texto(a.muda, 800)}` : ''}`, 900);
      e.codigo = x.id; e.passou = ctx.agora;
      c.v.ecras += 1;
      return { ecra: x.id, aviso: `Está em Código: ${x.codigo} ${x.nome}.` };
    },
    /** A note on one part of a screen. The next version the AI makes answers the open ones. */
    ecra_comentar(n, a, ctx) {
      const e = ecraDe(n, texto(a.id, 120) || erro('Que ecrã?'));
      if (e.notas.length >= 40) erro('Já há muitos comentários neste ecrã. Trate primeiro dos que estão abertos.');
      e.notas.push({ id: novoId('nt'), parte: texto(a.parte, 80), texto: texto(a.texto, 600) || erro('Escreva o que viu.'), quem: ctx.nome, em: ctx.agora, tratada: false });
      return { aviso: 'Guardado. Vai com a próxima versão que pedir.' };
    },
    ecra_tratadas(n, a) {
      const e = ecraDe(n, texto(a.id, 120) || erro('Que ecrã?'));
      const quais = new Set(lista(a.notas));
      for (const x of e.notas) if (!quais.size || quais.has(x.id)) x.tratada = a.tratada !== false;
      return { aviso: '' };
    },
    /** Somebody who did not see it being made used it, and nobody explained: that is what approves a screen. */
    ecra_percebeu(n, a, ctx) {
      if (!ctx.quemId) erro('Só uma pessoa diz que percebeu.');
      const e = ecraDe(n, texto(a.id, 120) || erro('Que ecrã?'));
      const sim = a.sim === true || a.sim === 'sim';
      if (!sim && !texto(a.nota)) erro('Diga onde a pessoa parou.');
      e.prova = { sim, quem: texto(a.quem, 120), nota: texto(a.nota, 600), versao: texto(a.versao, 120), por: ctx.nome, em: ctx.agora };
      if (!sim) e.notas.push({ id: novoId('nt'), parte: '', texto: texto(a.nota, 600), quem: texto(a.quem, 80) || ctx.nome, em: ctx.agora, tratada: false });
      return { aviso: sim ? '' : 'Guardado nos comentários do ecrã.' };
    },
    licao_guardar(n, a, ctx) {
      const frase = texto(a.texto, 400) || erro('Escreva o que aprendeu, numa frase.');
      if (n.licoes.some((x) => x.texto.toLowerCase() === frase.toLowerCase())) erro('Essa já está escrita.');
      n.licoes.unshift({ id: novoId('lic'), texto: frase, sub: subValido(n, a.sub), por: ctx.nome, em: ctx.agora });
      return { aviso: 'Guardado. Se se repetir, torne-o uma regra.' };
    },
    licao_apagar(n, a) {
      const antes = n.licoes.length;
      n.licoes = n.licoes.filter((x) => x.id !== a.id);
      if (n.licoes.length === antes) erro('Lição não encontrada.');
      return { aviso: 'Apagada.' };
    },
    /** Sent, accepted, refused: a person says it. One proposal is accepted at a time; the one before gives way. */
    proposta_estado(n, a, ctx) {
      if (!ctx.quemId) erro('O estado de uma proposta é uma pessoa que o diz.');
      const p = n.comercial.propostas[texto(a.id, 80)] || erro('Proposta não encontrada.');
      if (!['rascunho', 'enviada', 'aceite', 'recusada'].includes(a.estado)) erro('Diga em que ponto está a proposta.');
      if (a.estado === 'aceite') for (const x of Object.values(n.comercial.propostas)) if (x !== p && x.estado === 'aceite') x.estado = 'substituida';
      Object.assign(p, { estado: a.estado, em: ctx.agora, por: ctx.nome, nota: a.nota === undefined ? p.nota : texto(a.nota, 600) });
      return { aviso: { rascunho: 'Voltou a rascunho.', enviada: 'Marcada como enviada.', aceite: 'Aceite. As fases e os pagamentos seguem esta proposta.', recusada: 'Fica guardada como recusada.' }[a.estado] };
    },
    pagamento_estado(n, a, ctx) {
      if (!ctx.quemId) erro('Um pagamento é uma pessoa que o confirma.');
      const p = n.comercial.propostas[texto(a.proposta, 80)] || erro('Proposta não encontrada.');
      if (p.estado !== 'aceite') erro('Só se pede um pagamento de uma proposta aceite.');
      const m = p.marcos.find((x) => x.id === a.id) || erro('Pagamento não encontrado.');
      Object.assign(m, { estado: ['pedido', 'recebido'].includes(a.estado) ? a.estado : '', em: ctx.agora, por: ctx.nome });
      return { aviso: { pedido: 'Marcado como pedido.', recebido: 'Recebido.' }[m.estado] || 'Voltou ao que estava.' };
    },
    /** What a person tried and saw on one version of a change. Another version starts from nothing. */
    vistoria_guardar(n, a, ctx) {
      if (!ctx.quemId) erro('Só uma pessoa experimenta por si.');
      const tarefa = texto(a.tarefa, 80) || erro('Falta a tarefa.');
      const curtas = (l) => [...new Set(lista(l).map((x) => texto(x, 300)).filter(Boolean))].slice(0, 40);
      n.vistorias[tarefa] = { versao: texto(a.versao, 200), casos: curtas(a.casos), regras: curtas(a.regras), por: ctx.nome, em: ctx.agora };
      return { aviso: '' };
    },

    sinais_limites(n, a) {
      n.sinais.limites = { demoraMs: numero(a.demoraMs, 1000), erros: numero(a.erros, 1), disco: numero(a.disco, 80) };
      return { aviso: 'Limites guardados.' };
    },
  };

  /** Written only by the routes: a client's answer, and what the server or the check measured. */
  const oCaderno = (n, sub) => n.cadernos[texto(sub)] || erro('Este projecto ainda não tem caderno.');
  function porAntes(c, x, antes) {
    const resto = c.caixas.filter((y) => y !== x);
    const i = antes ? resto.findIndex((y) => y.id === antes && y.folha === x.folha) : -1;
    const fim = resto.map((y) => y.folha === x.folha && y.grupo === x.grupo).lastIndexOf(true) + 1 || resto.length;
    resto.splice(i >= 0 ? i : fim, 0, x);
    c.caixas = resto;
  }
  /** One answer in one box, or several at once (`varias`). The last one to speak wins, and the box says who it was. */
  function marcar(n, a, ctx, cliente) {
    const c = oCaderno(n, a.sub);
    if (cliente && !c.partilhado) erro('Este caderno não está partilhado consigo.');
    if (Array.isArray(a.varias)) { for (const y of a.varias.slice(0, Caderno.MAX.porFolha)) marcar(n, { ...y, varias: null, sub: a.sub }, ctx, cliente); return { aviso: '' }; }
    const x = achar(c.caixas, a.id, 'Caixa');
    const nova = Caderno.caixa({ ...x, ...Object.fromEntries(['marca', 'escolha', 'outro', 'resposta', 've'].filter((k) => a[k] !== undefined).map((k) => [k, a[k]])) });
    if (JSON.stringify(nova) === JSON.stringify(x)) return { aviso: '' };
    Object.assign(nova, { por: ctx.nome, em: ctx.agora, cliente, sessao: c.sessoes.find((s) => !s.ate)?.id || '' });
    c.caixas[c.caixas.indexOf(x)] = nova;
    c.v += 1;
    return { aviso: '' };
  }
  function anotar(n, a, ctx, cliente) {
    const c = oCaderno(n, a.sub);
    if (cliente && !c.partilhado) erro('Este caderno não está partilhado consigo.');
    const antes = a.id ? achar(c.notas, a.id, 'Nota') : null;
    if (cliente && antes && !antes.cliente) erro('Esta nota é da equipa.');
    if (!antes && !texto(a.texto)) erro('Escreva a nota.');
    if (!antes && c.notas.length >= Caderno.MAX.notas) erro('Já são muitas notas. Apague as que já não servem.');
    const campos = Object.fromEntries(['texto', 'tipo', 'x', 'y', ...(cliente ? [] : ['privada'])].filter((k) => a[k] !== undefined).map((k) => [k, a[k]]));
    const nova = { ...(antes || { id: novoId('nt'), folha: a.folha, caixa: a.caixa, por: ctx.nome, cliente, em: ctx.agora }), ...campos, ...(a.texto !== undefined ? { lida: false } : {}) };
    if (antes) c.notas[c.notas.indexOf(antes)] = nova; else c.notas.push(nova);
    c.v += 1;
    return { id: nova.id, aviso: '' };
  }
  const DO_SERVIDOR = {
    // What the client may do in a caderno the team shared: answer, and leave notes. Nothing else.
    caderno_marcar_cliente: (n, a, ctx) => marcar(n, a, ctx, true),
    caderno_nota_cliente: (n, a, ctx) => anotar(n, a, ctx, true),
    aprovacao_responder(n, a, ctx) {
      const x = achar(n.aprovacoes, a.id, 'Pedido');
      if (x.estado !== 'pedida') erro('Este pedido já foi respondido.');
      if (!a.sim && !texto(a.resposta)) erro('Diga o que falta mudar.');
      Object.assign(x, { estado: a.sim ? 'aprovada' : 'recusada', quem: ctx.nome, resposta: a.resposta, respondidaEm: ctx.agora });
      return { aviso: a.sim ? 'Aprovado. Obrigado.' : 'Enviado à equipa.' };
    },
    pergunta_responder(n, a, ctx) {
      if (!n.mostrar.includes(a.id)) erro('Pergunta não encontrada.');
      const q = lista(ctx.project.clarificationQuestions).find((x) => x.id === a.id) || erro('Pergunta não encontrada.');
      if (!texto(a.resposta)) erro('Escreva a resposta.');
      Object.assign(q, { answer: texto(a.resposta), status: 'answered', updatedAt: ctx.agora });
      return { aviso: 'Obrigado. A equipa já vê a resposta.' };
    },
    sinal_registar(n, a, ctx) {
      const p = ponto({ ...a, em: ctx.agora });
      n.sinais.pontos.unshift(p);
      return { aviso: '', ponto: p };
    },
  };

  return { normalizar, OPS, DO_SERVIDOR, LIXO: { jornada: 'jornadas', sequencia: 'sequencias', estado: 'estados', entidade: 'entidades', aprovacao: 'aprovacoes', aberta: 'abertas' }, TIPOS_AVISO };
};
