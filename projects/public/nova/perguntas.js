/**
 * Nova plataforma, as perguntas do livro no sítio onde se decide: o «Porquê?» de cada uma, a
 * lista «Pronto para construir», as decisões que voltam, as regras do projecto, e as vistas do
 * Canvas ao lado do quadro. O texto das perguntas está em ideias.js; o que falta para construir
 * vem do servidor (lib/nova-pronto.js), que é o mesmo que o Claude encontra.
 *
 * Três regras: uma pergunta de cada vez, pode sempre continuar-se, e o que se respondeu não volta.
 */
/* eslint-disable no-unused-vars, no-undef */
const ideia = (id) => Ideias.de(id, N().casa?.livro || {});
const pergunta1 = (id) => ideia(id)?.pergunta || '';
/** Uma pergunta que alguém desligou em Definições não aparece em lado nenhum. */
const pergunto = (id) => Boolean(ideia(id)) && !ideia(id).desligada;
const respondida1 = (chave) => Boolean(N().respondidas?.[chave]);
const pq = (id) => (pergunto(id) ? elo('Porquê?', () => verPorque(id)) : '');
const num = (n) => `<span class="conta">${n}</span>`;
const etiqueta = (id) => { const e = Ideias.ETIQUETAS.find((x) => x.id === id); return e ? `<span class="etq etq-${e.grupo}" title="${h(e.diz)}">${h(e.nome)}</span>` : ''; };
const chipPapel = ([id, nome, diz]) => `<span class="etq p-${id}" title="${h(diz)}">${h(nome)}</span>`;

/** Um exemplo tirado do próprio projecto, quando ele já tem com que o dar. */
function exemploNosso(id) {
  const n = N();
  const r = lista(n.regrasTodas)[0];
  const a = lista(n.alertas)[0];
  const ext = n.blocos.find((b) => b.tipo === 'externo');
  const nome = (x) => bloco(x)?.nome || '?';
  if (id === 'regra' && r) return `«${r.texto}» seria verdade mesmo com papel e lápis.`;
  if (id === 'seta' && a) return `«${nome(a.de)}» precisa de «${nome(a.para)}». Trocar um obriga hoje a mexer no outro.`;
  if (id === 'acordar' && n.adiadas[0]) return `«${n.adiadas[0].titulo}» espera por isto: ${n.adiadas[0].sinal}`;
  if (id === 'semecra' && r) return `Um teste que tente partir «${r.texto}», sem abrir nenhum ecrã.`;
  if (id === 'sair' && ext) return `Se amanhã deixar de usar ${ext.nome}, o que perde, e quanto tempo demora a sair?`;
  if (id === 'peso') { const m = maisPreciso(); if (m) return `${conta(m.n, 'bloco precisa', 'blocos precisam')} de «${m.b.nome}».`; }
  return '';
}
function verPorque(id) {
  const i = ideia(id);
  const d = document.getElementById('janela');
  const nosso = exemploNosso(id);
  d.className = '';
  d.oncancel = null;
  d.innerHTML = `<div class="porque"><h2>${h(i.pergunta)}</h2><p>${h(i.porque)}</p><p><b>${nosso ? 'No seu projecto.' : 'Por exemplo.'}</b> ${h(nosso || i.exemplo)}</p><p class="m">${i.livro === 'nossa' ? 'Esta pergunta é desta plataforma, não vem do livro.' : `Clean Architecture, ${h(i.livro)}.`}</p><div class="fila"><button type="button" class="p">Percebi</button><button type="button" class="s">Ver todas as ideias</button></div></div>`;
  d.querySelector('.p').onclick = () => d.close();
  d.querySelector('.s').onclick = () => { d.close(); correr(() => ir({ pag: 'Biblioteca' }).then(() => ir({ tab: 'Ideias do livro' }))); };
  if (!d.open) d.showModal();
}

// ---- pronto para construir -------------------------------------------------------------
const oPronto = () => N().pronto || { agora: [], espera: [], feitas: 0, pronto: true, regras: 0 };
const PONTO = {
  comprar: { titulo: 'Porque não usar uma ferramenta que já existe?', nome: 'O que já procurou, e porque não serve?', ajuda: 'Exemplo: vi duas agendas de salão. Nenhuma deixa a dona bloquear horas pelo telemóvel.' },
  seguranca: { titulo: 'Quem entra, e quem vê o quê?', nome: 'Diga cada tipo de pessoa, o que vê, e onde ficam as chaves', ajuda: 'Exemplo: a dona vê tudo. Cada cliente vê só as suas marcações. As chaves ficam no servidor, fora do código.' },
  dados: { titulo: 'Que dados de pessoas se guardam?', nome: 'O que se guarda, por quanto tempo, e quem apaga', ajuda: 'Exemplo: nome e telefone, até um ano depois da última marcação. Apaga-se sozinho.' },
  limites: { titulo: 'O que mais pesa, e que limites há?', nome: 'As três qualidades que não podem falhar, o dinheiro e o prazo', ajuda: 'Exemplo: nunca duas pessoas à mesma hora, simples no telemóvel, barato de manter. Até 30 euros por mês.' },
};
const responderPonto = (id) => janela(PONTO[id].titulo, [{ id: 'texto', nome: PONTO[id].nome, tipo: 'texto', valor: N().pontos?.[id]?.texto, ajuda: PONTO[id].ajuda, obrigatorio: !N().pontos?.[id] }], (v) => mudar('ponto_guardar', { id, texto: v.texto }), { texto: N().pontos?.[id] ? 'Vai com cada pedido à IA. Vazio: volta a ficar por decidir.' : 'Vai com cada pedido à IA.' });
/** Cada linha leva ao sítio onde se resolve. */
const irPonto = (x) => async () => {
  const a = x.ir;
  if (a.ponto) return responderPonto(a.ponto);
  if (a.alojamento) return mudarAlojamento();
  S.ecra = null;
  if (a.ficheiro) return abrirFicheiro(a.ficheiro, 'Objectivos');
  if (a.pergunta) { const q = N().perguntas.projecto.find((y) => y.id === a.pergunta); await ir({ pag: 'Canvas', sub: '' }); if (q) return responder(q); return undefined; }
  if (a.pag === 'Canvas' && !a.quadro && !a.tab) return ir({ pag: 'Canvas', sub: '', vista: 'guiado' });
  if (a.quadro) return ir({ pag: 'Canvas', vista: 'quadro', cq: a.quadro });
  await ir({ pag: a.pag, sub: '', ...(a.lente ? { lente: a.lente, pai: '', vista: 'guiado' } : {}) });
  return a.tab ? ir({ tab: a.tab }) : undefined;
};
const linhaPonto = (x) => linhaSimples(`<b>${h(x.nome)}</b>`, x.ok ? 'Feito' : x.sinal || x.botao, irPonto(x), x.desc, x.ok ? 'e ok' : x.sinal ? 'm' : 'e av');
function cartaoPronto() {
  const p = oPronto();
  if (S.sub || p.pronto || !pergunto('pronto')) return '';
  const falta1 = p.agora.filter((x) => !x.ok);
  return cartao(`<div class="fila entre"><h2>Pronto para construir</h2><b>${p.feitas} de ${p.agora.length}</b></div><p>${falta1.length === 1 ? 'Falta uma coisa' : `Faltam ${falta1.length} coisas`} para o primeiro ciclo.</p><div class="w">${falta1.map(linhaPonto).join('')}</div><div class="elos">${elo('Ver a lista toda', verPronto)}${pq('pronto')}</div>`);
}
/** O que o repositório já tem escrito, e só espera pelo sim de uma pessoa. */
const esperaSim = () => (ligada() && S.d.pasta ? CM.gate(foto()).filter((x) => x.state === 'approve') : []);
const verPronto = async () => {
  if (ligada()) await ler('pasta');
  abrirEcra('Pronto para construir', () => {
    const p = oPronto();
    const sim = esperaSim();
    return cartao(`<div class="fila entre"><h2>Para o primeiro ciclo</h2><b>${p.feitas} de ${p.agora.length}</b></div><p>${p.pronto ? 'Está tudo. O Claude já pode escrever código.' : 'Com estas cinco coisas, o Claude já pode escrever código. Conta o que escreveu em qualquer página.'}</p><div class="w">${p.agora.map(linhaPonto).join('')}</div>${ligada() ? '' : `<p class="m">Para o Claude escrever, falta também ligar um repositório.</p>${bt('Ligar um repositório', () => { S.ecra = null; return ir({ pag: 'Definições', tab: 'Projecto' }); }, 's')}`}`)
      + cartao(`<h2>Pode esperar</h2><p>Não trava o começo. Cada coisa diz quando chega a altura.</p><div class="w">${p.espera.map(linhaPonto).join('')}</div>${pq('pronto')}`)
      + (sim.length ? cartao(`<h3>Já está escrito no repositório, e só falta o seu sim</h3><div class="w">${sim.map((x) => linhaSimples(`<b>${h(x.label)}</b>`, 'Abrir', () => abrirAlvo(x.open))).join('')}</div>`, 'junto') : '');
  });
};

// ---- decisões que voltam ---------------------------------------------------------------
/** O sinal, sem repetir o «quando» de quem o escreveu. */
const sinalDito = (d) => String(d.sinal || '').replace(/^quando\s+/i, '').replace(/^./, (c) => (/^quando\s/i.test(d.sinal) ? c : c.toLowerCase()));
const porAcordar = () => N().adiadas.filter((d) => d.perguntar && aqui(d.sub));
const reabrirAdiada = (d) => async () => { avisar('A IA está a preparar as opções…'); await abrirOpcoes(d.titulo, { adiada: d.id }); };
function cartaoAcordar() {
  const d = porAcordar()[0];
  if (!d || !pergunto('acordar')) return '';
  return cartao(`<p class="m">Uma decisão que adiou</p><h2>${h(d.titulo)}</h2><p>Disse que voltava a isto quando ${h(sinalDito(d).replace(/\.$/, ''))}. Já aconteceu?</p><div class="fila">${bt('Já, decidir agora', reabrirAdiada(d), 's')}${bt('Ainda não', () => mudar('adiada_ainda', { id: d.id }), 's')}${pq('acordar')}</div>`);
}

// ---- o que serve o quê -----------------------------------------------------------------
const rotuloDe = (chave) => N().rotulos?.[chave] || {};
/** Uma promessa com um número (em menos de um segundo, 99% do tempo) é uma qualidade, mesmo que ninguém lhe tenha posto a etiqueta. */
const pareceQualidade = (r) => /(em menos de|menos do que|at[ée]|no m[áa]ximo)\s+\d+([.,]\d+)?\s*(ms|mil[ée]sim\w*|milissegundos?|segundos?)(?!\p{L})|\d+([.,]\d+)?\s*%[^.]*(no ar|dispon|do tempo)/iu.test(`${r.title} ${r.measure || ''}`);
const etiquetaReq = (r) => { const rot = rotuloDe(r.chave || r.id); return Ideias.etiquetaDe(!rot.etiqueta && !['test_case', 'out_of_scope'].includes(r.type) && pareceQualidade(r) ? { ...r, type: 'non_functional' } : r, rot); };
const deNegocio = (r) => r.type !== 'test_case' && etiquetaReq(r).grupo === 'negocio';
/** O que o negócio precisa, para dizer o que serve cada coisa técnica: as regras e os requisitos. */
function necessidades() {
  const ha = new Set(lista(N().regrasTodas).filter((r) => r.requisito).map((r) => r.id));
  return [...lista(N().regrasTodas).filter((r) => aqui(r.sub)).map((r) => [r.id, r.texto]), ...todosRequisitos().filter((r) => deNegocio(r) && !ha.has(r.chave)).map((r) => [r.chave, r.title])];
}
const nomeServe = (id) => (id ? necessidades().find(([k]) => k === id)?.[1] || (/^(reg_|FR|NFR|req_)/.test(id) ? '' : id) : '');
const escolherServe = (valor, fim) => janela(pergunta1('serve'), [{ id: 'serve', nome: 'Serve', tipo: 'escolha', valor, opcoes: [['', 'Ainda não sei'], ...necessidades().map(([, t]) => [t, curto(t, 90)])] }], (v) => fim(v.serve), { texto: necessidades().length ? '' : 'Ainda não há regras nem requisitos. Escreva primeiro o que o negócio precisa.' });

// ---- as regras do projecto -------------------------------------------------------------
const escreverRegra = (r = null, antes = {}) => janela(r ? 'Mudar a regra' : 'Uma regra do projecto', [
  { id: 'texto', nome: 'A regra, numa frase', padrao: 'regra', valor: r?.texto || antes.texto, obrigatorio: true, ajuda: 'É sempre verdade, mesmo sem computador. Exemplo: cada hora é só de uma pessoa.' },
  { id: 'quem', nome: pergunta1('quem'), valor: r?.quem || antes.quem, ajuda: 'Uma pessoa, ou um papel. Exemplo: a dona do salão.' },
], (v) => mudar('regra_guardar', { ...v, ...(r ? { id: r.id } : { de: antes.de || 'Escrita aqui', sub: S.sub, chave: antes.chave }) }));
/** Frases já escritas que têm cara de regra, e de que ninguém disse ainda o que são. */
function candidatasRegra() {
  const ja = new Set(lista(N().regrasTodas).map((r) => r.texto.toLowerCase()));
  const doCanvas = perguntas().flatMap((q) => String(respostas()[q.id]?.texto || '').split(/(?<=[.!])\s+|\n/).map((x) => x.trim().replace(/\.$/, '')).filter(Boolean).map((t) => ({ texto: t, de: `Canvas, ${q.nome}`, certa: q.id === 'falhar', ...(q.id === 'falhar' ? { regra: `Nunca pode acontecer: ${t.charAt(0).toLowerCase()}${t.slice(1)}` } : {}) })));
  const doReq = todosRequisitos().filter((r) => !rotuloDe(r.chave).etiqueta && r.type !== 'test_case').map((r) => ({ texto: r.title, de: 'Requisitos', req: r.chave }));
  return [...doCanvas, ...doReq].filter((x) => x.texto.length > 6 && x.texto.length < 220 && (x.certa || Ideias.pareceRegra(x.texto)) && !ja.has(x.texto.toLowerCase()))
    .map((x) => ({ ...x, chave: `regra:${x.texto.slice(0, 120)}` })).filter((x) => !respondida1(x.chave));
}
function cartaoRegra() {
  const c = pergunto('regra') ? candidatasRegra()[0] : null;
  if (!c) return '';
  const naoSei = async () => {
    await mudar('pergunta_fechar', { chave: c.chave, resposta: 'Não sei' }, { calado: true });
    await pedir(`${P()}/questions`, { method: 'POST', body: { question: `«${c.texto}»: é sempre assim, mesmo sem computador?`, context: c.de, status: 'open' } }, 'Guardada em Perguntas, para levar a uma conversa.', 'projecto');
  };
  const sim = () => (c.req
    ? janela('É uma regra do negócio', [{ id: 'quem', nome: pergunta1('quem'), ajuda: 'Uma pessoa, ou um papel. Exemplo: a dona do salão.' }], (v) => mudar('rotulo_guardar', { chave: c.req, etiqueta: 'regra', quem: v.quem }), { texto: c.texto })
    : escreverRegra(null, { ...c, texto: c.regra || c.texto }));
  return cartao(`<div class="q-texto"><p class="m">Escreveu em ${h(c.de)}: «${h(c.texto)}».</p><h2>${h(pergunta1('regra'))}</h2><p>Se sim, é uma regra do negócio. Se não, é uma escolha do programa.</p></div><div class="fila">${bt('É uma regra', sim, 'p')}${bt('É do programa', () => mudar('pergunta_fechar', { chave: c.chave, resposta: 'É do programa' }), 's')}${bt('Não sei', naoSei, 's')}${pq('regra')}</div>`, 'ouro q-faixa');
}
/** Cada regra é uma caixa: a frase primeiro, de quem é, e só em baixo o que se pode fazer. */
function vistaRegras() {
  const l = lista(N().regrasTodas).filter((r) => aqui(r.sub));
  // O que existe por causa de cada regra: requisitos e tarefas.
  const servem = (r) => [...todosRequisitos().filter((x) => rotuloDe(x.chave).serve === r.id).map((x) => [x.title, 'Requisito', async () => { await ir({ pag: 'Requisitos' }); R1.vista = 'req'; R1.chave = x.chave; desenhar(); }]), ...lista(S.d.tarefas).filter((t) => N().servem?.[t.id] === r.texto).map((t) => [t.title, estadoTarefa(t).label, () => ir({ pag: 'Trabalho', tarefa: t.id })])];
  const accoes1 = (r) => (r.requisito
    ? [ac('Abrir o requisito', async () => { await ir({ pag: 'Requisitos' }); R1.vista = 'req'; R1.chave = r.id; desenhar(); }), ac(r.quem ? 'Mudar quem pode pedir' : 'Dizer quem pode pedir', () => janela(r.texto, [{ id: 'quem', nome: pergunta1('quem'), valor: r.quem }], (v) => mudar('rotulo_guardar', { chave: r.id, quem: v.quem })))]
    : [ac('Mudar', () => escreverRegra(r)), ac('Apagar', () => mudar('regra_apagar', { id: r.id }))]);
  const uma = (r) => `<article class="cx cx-goal fixa"><b>${h(r.texto)}</b><span>${r.quem ? `Quem pode pedir para mudar: ${h(r.quem)}.` : 'Falta dizer quem pode pedir para mudar.'}</span>${servem(r).length ? `<div class="cx-itens">${servem(r).slice(0, 6).map(([t, e, fn]) => `<button type="button" class="cx-item" ${faz(fn)}><b>${h(t)}</b><span>${h(e)}</span></button>`).join('')}</div>${servem(r).length > 6 ? `<span class="m">e mais ${servem(r).length - 6}</span>` : ''}` : `<span class="m">${r.requisito ? `É o requisito ${h(String(r.id).split('/').pop())}, que a cumpre.` : 'Ainda nenhum requisito nem tarefa diz que serve esta regra.'}</span>`}<small>${[r.de && (/^Caderno/.test(r.de) ? `Decidida${r.por ? ` por ${h(r.por)}` : ''}, no ${h(r.de.charAt(0).toLowerCase() + r.de.slice(1))}.` : `Veio de ${h(r.de)}.`), !S.sub && h(nomeSub(r.sub))].filter(Boolean).join(' ')}</small><div class="fila junta">${accoes1(r).map((a) => bt(a.nome, a.fn, a.nome === 'Apagar' ? 'k perigo' : 'k')).join('')}</div></article>`;
  return `<div class="cx-larga em-foco">${cartaoRegra()}<p class="m">${l.length ? `${conta(l.length, 'regra', 'regras')} deste projecto. Vão no princípio de cada pedido à IA, e nada as pode partir.` : 'Ainda não há regras. São poucas frases, sempre verdade, mesmo sem computador. É por elas que se começa.'} ${pq('regra')}</p>
<div class="cx-quadro regras">${l.map(uma).join('')}<button type="button" class="cx cx-nova" ${faz(() => escreverRegra())}><b>Escrever uma regra</b><span>Uma frase que seja sempre verdade. Exemplo: cada hora é só de uma pessoa.</span></button></div><div class="fila">${bt('Pedir à IA as que o projecto já diz', rascunhoDe('regras'), 's')}</div></div>`;
}

// ---- as outras vistas do canvas --------------------------------------------------------
const VISTAS_CANVAS = [['', 'Arquitectura'], ['modelo', 'Modelo de negócio'], ['regras', 'Regras do negócio'], ['eng', 'Decisões de engenharia'], ['mercado', 'Concorrentes']];
const abasCanvas = () => `<nav class="abas vai-barra" aria-label="Que canvas ver">${VISTAS_CANVAS.map(([k, t]) => `<button type="button" class="t" aria-pressed="${k === (S.cq || '')}" ${faz(() => { S.lin = ''; return ir({ cq: k }); })}>${t}</button>`).join('')}</nav>`;
/** O que o canvas de um cliente já responde, quando a pergunta do modelo ainda está vazia. */
const PARECIDA = { valor: 'problema', clientes: 'quem' };
const GRELHA_MODELO = { parceiros: 'par', actividades: 'act', recursos: 'rec', valor: 'val', relacao: 'rel', canais: 'can', clientes: 'cli', custos: 'cus', receitas: 'ren' };
function vistaModelo() {
  const c = canvasDe('');
  const r = (c.rascunho || c.emUso)?.respostas || {};
  const l = lista(N().perguntas.modelo);
  const uma = (q) => {
    const t = r[q.id]?.texto;
    const outra = !t && r[PARECIDA[q.id]]?.texto;
    const daIA = !t && !outra && !S.sub ? propostaDe(q) : null;
    return `<button type="button" class="cx cx-goal ${!t && !outra && !daIA ? 'cx-vazia' : r[q.id]?.prova === 'provado' ? 'cx-certa' : 'cx-palpite'}" style="grid-area:${GRELHA_MODELO[q.id]}" ${faz(() => (S.sub ? ir({ sub: '', cq: 'modelo' }) : responder(q, t ? null : outra ? { texto: outra, prova: 'por_provar', nota: 'É o que já escreveu no Canvas. Corrija o que não servir aqui.' } : daIA ? { texto: daIA.texto, prova: 'por_provar', nota: [`É uma proposta da IA. ${daIA.assumi ? `Ela assumiu: ${daIA.assumi}` : 'Corrija o que não for verdade.'}`, daIA.confirmar && `Para confirmar, pergunte: ${daIA.confirmar}`].filter(Boolean).join(' '), proposta: daIA } : null)))}><b>${h(q.nome)}</b><span class="${t ? '' : 'm'}">${h(curto(t || outra || daIA?.texto || q.pergunta, 600))}</span>${t || outra || daIA ? '' : `<span class="m exemplo">Exemplo: ${h(q.exemplo)}</span>`}<small>${h(t ? PROVA[r[q.id].prova] : outra ? 'Já está no Canvas' : daIA ? 'Proposta da IA, por confirmar' : 'Por escrever')}</small></button>`;
  };
  const vazias = l.filter((q) => !r[q.id]?.texto && !r[PARECIDA[q.id]]?.texto && !propostaDe(q));
  return `<div class="cx-larga em-foco"><p class="m">Para quem é dono do negócio: quem paga, que problema resolve, e quanto custa.${S.sub ? ` É o de ${h(S.d.projecto?.name)}.` : ''}</p><div class="cx-quadro modelo">${l.map(uma).join('')}</div>${!S.sub && (c.rascunho || vazias.length) ? `<div class="fila">${c.rascunho ? bt('Pôr esta versão em uso', usarCanvas, 'p') : ''}${vazias.length ? bt('Pedir à IA o que falta', () => proporPara(vazias), 's') : ''}</div>` : ''}</div>`;
}
/** Uma caixa que nomeia uma ferramenta: já está decidido, ou é só um palpite? */
function cartaoPalpite() {
  if (!pergunto('palpite')) return '';
  const ja = [...N().adiadas, ...lista(N().abertas)].map((d) => d.titulo).join(' ').toLowerCase();
  const adrs = lista(S.d.decisoes?.adrs).map((a) => a.title).join(' ').toLowerCase();
  for (const q of perguntas().filter((x) => x.id !== 'hoje')) {
    for (const f of Ideias.ferramentasEm(respostas()[q.id]?.texto, externosDoDesenho())) {
      const chave = `palpite:${f.toLowerCase()}`;
      if (respondida1(chave) || ja.includes(f.toLowerCase()) || adrs.includes(f.toLowerCase())) continue;
      return cartao(`<div class="q-texto"><p class="m">Escreveu «${h(f)}» no Canvas, em ${h(q.nome)}.</p><h2>${h(pergunta1('palpite'))}</h2></div><div class="fila">${bt('É só um palpite', async () => { await adiar(`Usamos ${f}, ou outra coisa?`); }, 'p')}${bt('Já está decidido', () => mudar('pergunta_fechar', { chave, resposta: 'Já está decidido' }), 's')}${bt('Comparar opções', () => prepararOpcoes(`Usamos ${f}, ou outra coisa?`), 's')}${pq('palpite')}</div>`, 'ouro q-faixa');
    }
  }
  return '';
}
const EXEMPLO_ENG = { estrutura: 'As regras não conhecem o ecrã.', codigo: 'Testar as regras sem ecrã.', paradigma: 'As contas não mudam dados.', tecnologia: 'O aviso vai por WhatsApp.' };
/** As grandes escolhas num quadro: uma caixa por tipo, e em baixo o que já se decidiu, onde corre e o que falta. */
function vistaEngenharia() {
  const reqs = todosRequisitos().filter((r) => !['test_case', 'out_of_scope'].includes(r.type) && etiquetaReq(r).grupo === 'engenharia');
  const adrs = lista(S.d.decisoes?.adrs).filter((a) => a.status === 'accepted');
  const abertas = lista(N().abertas).filter((d) => aqui(d.sub));
  const adi = N().adiadas.filter((d) => aqui(d.sub));
  const a = N().alojamento || {};
  const abrirR = (r) => async () => { await ir({ pag: 'Requisitos' }); R1.vista = 'req'; R1.chave = r.chave; desenhar(); };
  const juntar = (e) => async () => { await ir({ pag: 'Requisitos' }); R1.vista = 'req'; novoRequisitoAqui('', { type: 'non_functional' }, { etiqueta: e.id }); };
  const item = (nome, fn, desc = '') => `<button type="button" class="cx-item" ${faz(fn)}><b>${h(nome)}</b>${desc ? `<span>${h(desc)}</span>` : ''}</button>`;
  const caixa1 = (area, cor1, nome, itens, vazio, pe = '') => `<article class="cx cx-${cor1} fixa" style="grid-area:${area}"><b>${h(nome)}${itens.length ? ` ${num(itens.length)}` : ''}</b>${itens.length ? `<div class="cx-itens">${itens.slice(0, area === 'dec' ? 12 : 6).join('')}</div>${itens.length > (area === 'dec' ? 12 : 6) ? `<span class="m">e mais ${itens.length - (area === 'dec' ? 12 : 6)}</span>` : ''}` : `<span class="m">${h(vazio)}</span>`}${pe ? `<div class="fila junta">${pe}</div>` : ''}</article>`;
  const tipos = Ideias.ETIQUETAS.filter((e) => e.grupo === 'engenharia');
  return `<div class="cx-larga em-foco">${cartaoPalpite()}<p class="m">Para quem constrói: as grandes escolhas numa página. Cada uma diz o que serve.</p>
<div class="cx-quadro eng">${tipos.map((e) => caixa1(e.id.slice(0, 3), 'sol', e.nome, reqs.filter((r) => etiquetaReq(r).id === e.id).map((r) => { const s = nomeServe(rotuloDe(r.chave).serve); return item(r.title, abrirR(r), s ? `Serve: ${s}` : 'Falta dizer o que serve.'); }), `${e.diz} Exemplo: ${EXEMPLO_ENG[e.id]}`, bt('Juntar', juntar(e)))).join('')}
${caixa1('dec', 'goal', 'Já decidido', adrs.map((x) => item(x.title, () => abrirFicheiro(x.file, x.title), curto(x.decision, 160))), 'As decisões aceites aparecem aqui, com o motivo.', bt('Ver decisões', () => ir({ pag: 'Decisões' })))}
${caixa1('ond', 'goal', 'Onde corre', a.sitio ? [item(a.sitio, mudarAlojamento, [a.custo, a.motivo].filter(Boolean).join('. '))] : [], 'Que servidor, e quanto custa por mês. Pode esperar até à primeira publicação.', a.sitio ? '' : bt('Escrever a escolha', mudarAlojamento))}
${caixa1('abe', 'ass', 'Em aberto', [...abertas.map((d) => item(d.titulo, () => ir({ pag: 'Decisões', vista: 'guiado', dec: d.id }), 'Para decidir agora.')), ...adi.map((d) => item(d.titulo, () => ir({ pag: 'Decisões', vista: 'guiado' }), `Volta quando ${sinalDito(d)}`))], 'Nada por decidir.', bt('Nova decisão', () => prepararOpcoes()))}</div></div>`;
}

// ---- o desenho: a seta ao contrário ----------------------------------------------------
/** O bloco de que mais blocos precisam, neste desenho. */
function maisPreciso(ids = null) {
  const c = new Map();
  for (const l of N().ligacoes) if (!ids || (ids.has(l.de) && ids.has(l.para))) c.set(l.para, (c.get(l.para) || 0) + 1);
  const m = [...c].sort((a, b) => b[1] - a[1])[0];
  return m && m[1] >= 4 && bloco(m[0]) ? { b: bloco(m[0]), n: m[1] } : null;
}
const alertasAqui = () => { if (!pergunto('seta')) return []; const ids = new Set(blocosAgora().map((b) => b.id)); return lista(N().alertas).filter((a) => ids.has(a.de) || ids.has(a.para)); };
function cartaoSeta() {
  const l = alertasAqui();
  const a = l[0];
  if (!a) return '';
  const [de, para] = [bloco(a.de), bloco(a.para)];
  const ferr = a.papelPara === 'ferramenta';
  const refaz = (op) => async () => { await largarQuadro(); await mudar(op, { de: a.de, para: a.para }); };
  return `<div class="alerta" role="status"><h3>Se trocar «${h(para.nome)}», tem de mexer em «${h(de.nome)}»?</h3><p>«${h(de.nome)}» é ${a.papelDe === 'regra' ? 'uma regra' : 'um caso de uso'}, e a seta com «!» diz que depende de ${ferr ? 'uma ferramenta' : 'um tradutor'}.${l.length > 1 ? ` Há mais ${l.length - 1}.` : ''}</p><div class="fila">${ferr ? bt('Pôr um tradutor no meio', refaz('tradutor_meter'), 'p') : bt('Virar a seta', refaz('ligacao_virar'), 'p')}${bt('Está certo assim, porque…', () => janela(`Porque está certo assim?`, [{ id: 'resposta', nome: 'Numa frase', tipo: 'texto', obrigatorio: true, ajuda: 'Fica escrito, e não volto a perguntar.' }], (v) => mudar('pergunta_fechar', { chave: a.chave, motivo: true, resposta: v.resposta }), { texto: `«${de.nome}» precisa de «${para.nome}».` }), 's')}${pq('seta')}</div></div>`;
}

// ---- publicar: antes de entrarem pessoas reais -----------------------------------------
const faltaPessoas = () => oPronto().espera.filter((x) => x.pessoas && !x.ok);
function cartaoPessoas() {
  if (S.sub || !pergunto('pessoas')) return '';
  const l = oPronto().espera.filter((x) => x.pessoas);
  if (l.every((x) => x.ok)) return '';
  const volta = antesDePublicar('producao').find((x) => x.id === 'ap2');
  const linha1 = (x) => linhaSimples(`<b>${h(x.nome)}</b>`, x.ok ? 'Feito' : 'Decidir', irPonto(x), x.desc, x.ok ? 'e ok' : 'e av');
  return cartao(`<h2>Antes de entrar a primeira pessoa real</h2><p>No teste pode usar dados inventados. Para pessoas reais, falta decidir:</p><div class="w">${l.map(linha1).join('')}${linhaSimples('<b>Voltar atrás com um só toque</b>', volta?.ok ? 'Feito' : 'Experimentar no teste', () => verTudo('Antes de publicar'), volta?.desc || '', volta?.ok ? 'e ok' : 'm')}</div>${pq('pessoas')}`);
}
/** O campo que só aparece quando se publica para pessoas reais sem ter decidido o que falta. */
const campoPorDecidir = (amb) => (amb === 'producao' && faltaPessoas().length ? [{ id: 'porDecidir', nome: `Falta decidir: ${faltaPessoas().map((x) => x.nome.toLowerCase()).join('; ')}. Porque publica assim mesmo?`, tipo: 'texto', linhas: 2, obrigatorio: true, ajuda: 'Fica escrito na versão, com o seu nome. O melhor é cancelar e decidir primeiro.' }] : []);

// ---- observar: quanto custa mudar ------------------------------------------------------
/** As rondas com a IA em cada ciclo: pedidos do mesmo tamanho não deviam custar cada vez mais. */
function rondasPorCiclo() {
  return [...N().ciclos].sort((a, b) => a.numero - b.numero).map((c) => {
    const l = lista(S.d.tarefas).filter((t) => c.tarefas.includes(t.id) && t.change?.round && t.change.status !== 'rejected');
    return { c, n: l.length, rondas: l.reduce((s, t) => s + (Number(t.change.round) || 1), 0) };
  }).filter((x) => x.n);
}
function cartaoCusto() {
  const l = rondasPorCiclo();
  if (S.sub || !pergunto('caro')) return '';
  const ultimo = N().ciclos.find((c) => c.estado === 'fechado' && c.custou);
  const doeu = ultimo ? `<p><b>No ciclo ${ultimo.numero} custou mais do que devia:</b> ${h(ultimo.custou)}</p>` : '';
  if (l.length < 2) return doeu ? cartao(`<h3>Onde custou mudar</h3>${doeu}<div>${pq('doeu')}</div>`) : '';
  const media = (x) => x.rondas / x.n;
  const u = l[l.length - 1];
  const antes = l.slice(0, -1).reduce((s, x) => s + x.rondas, 0) / l.slice(0, -1).reduce((s, x) => s + x.n, 0);
  const pior = media(u) >= antes * 1.4 && media(u) - antes >= 0.4;
  return cartao(`<h2>${pior ? 'Está a ficar mais caro mudar' : 'Mudar custa o mesmo que antes'}</h2><p>${pior ? 'Cada pedido precisa de mais rondas com a IA do que nos ciclos anteriores.' : 'Os pedidos não precisam de mais rondas com a IA do que nos ciclos anteriores.'}</p><div class="w">${l.slice(-4).map((x) => linhaSimples(`<b>Ciclo ${x.c.numero}</b>`, conta(x.rondas, 'ronda', 'rondas'), () => (x.c.estado === 'fechado' ? verCiclo(x.c) : ir({ pag: 'Plano' })), conta(x.n, 'pedido', 'pedidos'), pior && x === u ? 'e av' : 'm')).join('')}</div>${doeu}<div class="fila">${pior ? bt('Ver onde custou', () => verOndeCustou(u.c), 's') : ''}${pq('caro')}</div>`, pior ? 'laranja' : '');
}
const verOndeCustou = (c) => abrirEcra(`Onde custou o ciclo ${c.numero}`, () => { const l = lista(S.d.tarefas).filter((t) => c.tarefas.includes(t.id) && t.change?.round).sort((a, b) => b.change.round - a.change.round); return cartao(`<p>Comece pela primeira. Tocou em partes que não devia? Falta uma separação no desenho?</p>${linhas(l.map((t) => ({ id: `oc${t.id}`, nome: t.title, desc: c.custou && l[0] === t ? `Disse ao fechar o ciclo: ${c.custou}` : '', estado: conta(t.change.round, 'ronda', 'rondas'), accoes: [ac('Abrir', () => { S.ecra = null; return ir({ pag: 'Trabalho', tarefa: t.id }); })] })))}<div class="fila">${bt('Abrir o Desenho', () => { S.ecra = null; return ir({ pag: 'Desenho' }); }, 's')}${bt('Decidir o que mudar', () => prepararOpcoes('Como separar o que hoje muda junto?'), 's')}</div>`); });
/** A decisão que está por trás de um sinal, se houver uma. */
function decisaoSobre(palavras) {
  const tem = (t) => palavras.some((p) => p && String(t || '').toLowerCase().includes(p.toLowerCase()));
  const ab = lista(N().abertas).find((d) => aqui(d.sub) && tem(d.titulo));
  if (ab) return { titulo: ab.titulo, abrir: () => ir({ pag: 'Decisões', vista: 'guiado', dec: ab.id }) };
  const ad = N().adiadas.find((d) => aqui(d.sub) && tem(`${d.titulo} ${d.sinal}`));
  if (ad) return { titulo: ad.titulo, abrir: async () => { await ir({ pag: 'Decisões' }); await ir({ tab: 'Adiadas' }); S.lin = ad.id; desenhar(); } };
  const a = lista(S.d.decisoes?.adrs).find((x) => x.status === 'accepted' && tem(x.title));
  return a ? { titulo: a.title, abrir: async () => { await ir({ pag: 'Decisões' }); await ir({ tab: 'Tomadas' }); S.lin = a.file; desenhar(); } } : null;
}

// ---- biblioteca: as ideias, para ler com calma -----------------------------------------
const ideiasDoLivro = () => comTexto('As ideias por trás das perguntas. Cada uma diz em que página aparece.', [S.user?.role === 'super_admin' ? ac('Mudar as perguntas', daCasa) : null], PAGINAS_IDEIAS().map(([pag, l]) => `<h3>${h(pag)}</h3>${linhas(l.map((i) => ({ id: `id:${i.id}`, nome: i.ideia, desc: `«${i.pergunta}»`, estado: i.desligada ? 'Desligada' : '', corpo: () => `<div class="ideia"><p>${h(i.porque)}</p><p><b>${exemploNosso(i.id) ? 'No seu projecto.' : 'Por exemplo.'}</b> ${h(exemploNosso(i.id) || i.exemplo)}</p><p class="m">${i.livro === 'nossa' ? 'Desta plataforma, não vem do livro.' : `Clean Architecture, ${h(i.livro)}.`}</p></div>`, accoes: [ac(`Abrir ${i.pag}`, () => ir({ pag: i.pag }))] })))}`).join(''));
const PAGINAS_IDEIAS = () => { const m = new Map(); for (const x of Ideias.IDEIAS) { const i = ideia(x.id); m.set(i.pag, [...(m.get(i.pag) || []), i]); } return [...m]; };
