/**
 * Nova plataforma, as jornadas: o mesmo quadro do Desenho, com uma raia por pessoa. Desenha-se o
 * que cada uma faz, por ordem, antes de se falar de aplicações. Guarda sozinho. Cada passo da
 * aplicação aponta para o bloco que o faz e para o requisito que nasceu dele.
 */
/* eslint-disable no-unused-vars, no-undef */
const JQ = window.JornadaQuadro;
/** Os nomes que são nossos: num texto em linhas, o que eles fazem é o sistema a responder. */
const nomesNossos = () => [S.d.projecto?.name, ...N().subs.map((s) => s.nome), ...N().blocos.filter((b) => !DE_FORA.includes(b.tipo)).map((b) => b.nome)].filter(Boolean);
const jornadasAqui = () => N().jornadas.filter((j) => aqui(j.sub));
const jornadaAgora = () => jornadasAqui().find((j) => j.id === S.jn) || jornadasAqui()[0] || null;
const desenhoAgora = (j) => JQ.desenhoDe(j, nomesNossos());

/** O que ainda existe: um passo pode apontar para o que já se apagou. */
const existe = () => ({ blocos: new Set(N().blocos.map((b) => b.id)), requisitos: new Set(doProjecto('requirements').map((r) => r.id)) });

/** O quadro aberto. `texto` é o que lá está; `alvo` é o que está guardado. */
let folha = null;
const alvoJornada = (j) => JSON.stringify(JQ.paraQuadro(desenhoAgora(j), j.titulo));
function prepararJornada(j) {
  const alvo = alvoJornada(j);
  if (folha?.id === j.id && folha.pid === S.pid && (folha.alvo === alvo || folha.relogio || folha.aGuardar)) return;
  const casa = folha?.id === j.id && folha.pid === S.pid ? folha.casa : document.createElement('div');
  casa.className = 'casa-quadro';
  folha = { id: j.id, pid: S.pid, casa, alvo, texto: alvo, base: alvo, porMontar: true, relogio: 0, aGuardar: false };
}
function ligarJornada(tinhaFoco = null) {
  const sitio = document.querySelector('[data-jornada]');
  if (!sitio || !folha) return;
  const q = folha;
  sitio.replaceWith(q.casa);
  if (tinhaFoco && q.casa.contains(tinhaFoco)) tinhaFoco.focus({ preventScroll: true });
  if (!q.porMontar) { q.placa?.refresh(); dizerJornada(q); return; }
  q.porMontar = false;
  if (!q.casa.firstChild) q.casa.innerHTML = '<p class="espera">A abrir o quadro…</p>';
  correr(async () => {
    await comQuadro();
    if (q !== folha) return;
    if (!q.casa.querySelector('.dgc')) q.casa.innerHTML = '';
    q.placa = window.DiagramCanvas.mount(q.casa, {
      key: `${q.pid}/${q.id}`, text: q.texto, editable: !N().cliente, tall: true, infoFirst: true, noun: 'Passo', kinds: JQ.TIPOS, starts: 'faz', lanes: 'Quem entra nesta jornada', detail: ['O que a pessoa sente aqui', 'ex.: não sabe se ficou marcado'],
      onChange: (t) => { q.texto = t; clearTimeout(q.relogio); q.relogio = setTimeout(() => correr(() => guardarJornada(q)), 700); dizerJornada(q); },
      panel: (pick) => painelPasso(q, pick),
      onPanel: (ev) => noPainelPasso(q, ev),
    });
    dizerJornada(q);
  });
}
/** O que muda ao lado do quadro sem voltar a desenhar a página: se está guardado, e o que pensar agora. */
function dizerJornada(q) {
  if (q !== folha) return;
  const el = document.querySelector('[data-guardado]');
  if (el) el.textContent = q.relogio || q.aGuardar ? 'A guardar…' : 'Guardado';
  const agora = document.querySelector('[data-dica-jornada]');
  if (!agora) return;
  const f = JQ.falta(JQ.normalizar(JQ.deQuadro(q.texto)) || { raias: [], passos: [], ligacoes: [] }, N().jornadas.find((j) => j.id === q.id), existe());
  agora.textContent = f.texto;
  const ver = document.querySelector('[data-dica-passo]');
  ver.hidden = !f.passo;
  ver.dataset.dicaPasso = f.passo || '';
}
async function guardarJornada(q = folha) {
  if (!q) return;
  clearTimeout(q.relogio);
  q.relogio = 0;
  if (q.texto === q.base) { dizerJornada(q); return; }
  // Um nome a meio, ou uma gravação por acabar: espera-se.
  if (q.aGuardar || (q === folha && q.casa.isConnected && q.casa.querySelector('.dgc-type'))) { q.relogio = setTimeout(() => correr(() => guardarJornada(q)), 700); return; }
  if (S.pid !== q.pid) return;
  const texto = q.texto;
  q.aGuardar = true;
  dizerJornada(q);
  try {
    const r = await mudar('jornada_desenhar', { id: q.id, desenho: JQ.deQuadro(texto) }, { quieto: true });
    q.base = texto;
    if (r.aviso) avisar(r.aviso);
  } catch (e) {
    // O que está no ecrã deixou de ser o que está guardado: volta-se a ler.
    if (q === folha) folha = null;
    desenhar();
    throw e;
  } finally { q.aGuardar = false; }
  if (q !== folha) return;
  const j = N().jornadas.find((x) => x.id === q.id);
  q.alvo = j ? alvoJornada(j) : '';
  dizerJornada(q);
  if (!q.casa.contains(document.activeElement) || document.activeElement.closest('.dgc-stage')) desenhar(); else q.placa?.refresh();
}
/** Antes de fazer outra coisa com a jornada: o que falta guardar vai já. */
async function largarJornada() {
  if (!folha) return;
  document.activeElement?.blur?.();
  while (folha?.aGuardar) await new Promise((ok) => { setTimeout(ok, 60); });
  if (folha?.relogio) await guardarJornada(folha);
}

// ---- o painel ao lado do quadro ----------------------------------------------------------
/** Quem o projecto já conhece: os tipos de pessoa e as pessoas do Desenho. */
const quemJaConhecemos = () => { const vistos = new Set(); return [...N().pessoas, ...N().blocos.filter((b) => b.tipo === 'pessoa')].map((p) => p.nome).filter((n) => n && !vistos.has(n.toLowerCase()) && vistos.add(n.toLowerCase())); };
const temRaia = (raias, nome) => raias.some((r) => String(r.label || r.nome).toLowerCase() === nome.toLowerCase());
const blocosQueFazem = () => N().blocos.filter((b) => !DE_FORA.includes(b.tipo));
function painelPasso(q, pick) {
  const d = JSON.parse(q.texto);
  const botao = (k, t, mais = '') => `<button type="button" class="btn tiny" data-qp="${k}" ${mais}>${h(t)}</button>`;
  const escolha = (k, nome, l, valor) => `<label class="dgc-field"><span>${h(nome)}</span><select class="ios-input" data-qp="${k}">${l.map(([v, t]) => `<option value="${h(v)}" ${v === valor ? 'selected' : ''}>${h(t)}</option>`).join('')}</select></label>`;
  if (!pick) {
    const faltam = quemJaConhecemos().filter((n) => !temRaia(d.lanes, n)).slice(0, 6);
    return faltam.length ? `<section class="bx-sec"><p class="ios-footnote"><b>Já estão no projecto.</b> Também entram aqui?</p>${faltam.map((n) => botao('juntar', `+ ${n}`, `data-nome="${h(n)}"`)).join('')}</section>` : '';
  }
  if (pick.kind === 'edge') return '<p class="ios-footnote">Depois de uma escolha, escreva em cada linha o caso: «há hora livre», «não há».</p>';
  const p = pick.item;
  const raia = d.lanes.find((r) => r.id === p.lane)?.label;
  const passo = { nome: p.label, texto: p.texto, bloco: p.bloco, requisitos: d.meta.canvas.requirements?.[p.id] };
  const partes = JQ.partir(p.texto || p.label).length;
  return `${Ligacoes.html(Ligacoes.doPasso(dadosLigacoes(), passo, raia), h, !N().cliente)}<section class="bx-sec"><label class="dgc-field"><span>Texto completo</span><textarea class="ios-input dgc-area jq-texto" data-qp="texto" rows="${p.texto ? Math.min(12, 2 + Math.ceil(p.texto.length / 34)) : 2}" placeholder="O que não cabe numa frase curta">${h(p.texto || '')}</textarea></label>
${partes > 1 ? botao('partir', `Partir em ${partes} passos`) : ''}
${escolha('raia', 'Quem', d.lanes.map((r) => [r.id, r.label]), p.lane)}
<div class="dgc-row">${botao('antes', '← Mais cedo', p.col > 0 ? '' : 'disabled')}${botao('depois', 'Mais tarde →')}</div></section>`;
}
function noPainelPasso(q, ev) {
  const l = ev.type === 'click' && ev.target.closest('[data-lig]');
  if (l) { const p = q.placa.picked()?.item; if (p) correr(() => ligarDoPasso(q, p, l.dataset)); return; }
  const el = ev.target.closest('[data-qp]');
  if (!el) return;
  const quer = el.dataset.qp;
  const passo = q.placa.picked()?.item;
  if (ev.type === 'change') {
    if (quer === 'raia') q.placa.apply({ op: 'cell', id: passo.id, lane: JSON.parse(q.texto).lanes.findIndex((r) => r.id === el.value), col: passo.col });
    if (quer === 'texto') q.placa.apply({ op: 'part', id: passo.id, field: 'texto', value: el.value.trim() });
    return;
  }
  if (ev.type !== 'click' || el.tagName !== 'BUTTON') return;
  if (quer === 'partir') { const j = N().jornadas.find((x) => x.id === q.id); q.placa.replace(JSON.stringify(JQ.paraQuadro(JQ.partirPasso(JQ.normalizar(JQ.deQuadro(q.texto)), passo.id), j?.titulo))); }
  if (quer === 'juntar') q.placa.apply({ op: 'addLane', label: el.dataset.nome });
  if (quer === 'antes' || quer === 'depois') q.placa.apply({ op: 'cell', id: passo.id, col: passo.col + (quer === 'depois' ? 1 : -1) });
}
/** Um botão das ligações de um passo. A ligação fica no passo; `lig` diz o que se faz, `g` a quê. */
function ligarDoPasso(q, passo, { lig, g, id }) {
  const porBloco = (v) => q.placa.apply({ op: 'part', id: passo.id, field: 'bloco', value: v });
  const porReq = (v, on = true) => q.placa.apply({ op: 'requirement', id: passo.id, requirement: v, on });
  const por = g === 'bloco' ? porBloco : porReq;
  if (lig === 'abrir') return abrirLigacao(g, id);
  if (lig === 'tirar') return g === 'bloco' ? porBloco('') : porReq(id, false);
  if (lig === 'criar') return requisitoDoPasso(q, passo, porReq);
  if (lig === 'escolher') {
    const ja = JSON.parse(q.texto).meta.canvas.requirements?.[passo.id] || [];
    const opcoes = g === 'bloco' ? blocosQueFazem().map((b) => [b.id, b.pai ? `${bloco(b.pai)?.nome}: ${b.nome}` : b.nome]) : requisitos().filter((r) => r.type !== 'test_case' && !ja.includes(r.id)).map((r) => [r.id, curto(r.title, 90)]);
    return janela(g === 'bloco' ? 'Que parte da aplicação ajuda?' : 'Ligar a um requisito', [{ id: 'id', nome: g === 'bloco' ? 'Parte' : 'Requisito', tipo: 'escolha', opcoes }], (v) => { por(v.id); return largarJornada(); }, { botao: 'Ligar' });
  }
  if (g === 'pessoa') return largarJornada().then(() => mudar('pessoa_criar', { nome: id }));
  return por(id);
}
/** Um requisito que nasce do que alguém faz: o passo anterior é o «quando», e a jornada é o motivo. */
async function requisitoDoPasso(q, passo, ligar) {
  await largarJornada();
  const d = JSON.parse(q.texto);
  const j = N().jornadas.find((x) => x.id === q.id);
  const quem = (n) => d.lanes.find((r) => r.id === n.lane)?.label || '';
  const antes = d.edges.filter((l) => l.to === passo.id).map((l) => d.nodes.find((n) => n.id === l.from)).filter(Boolean)[0];
  janela('Requisito deste passo', [
    { id: 'title', nome: 'O que se consegue fazer', valor: passo.label, obrigatorio: true },
    { id: 'condition', nome: 'Quando', valor: antes ? `${quem(antes)}: ${antes.label}` : '' },
    { id: 'shall', nome: 'O que faz a aplicação', valor: passo.type === 'responde' ? passo.label : '', obrigatorio: true, ajuda: 'O que muda para esta pessoa. Sem falar de tecnologia.' },
    { id: 'measure', nome: 'Como se mede', ajuda: 'Pode ficar em branco. Exemplo: em menos de um minuto' },
  ], async (v) => {
    const novo = await criarRequisito({ ...v, type: 'functional', rationale: `Da jornada «${j?.titulo || ''}», de ${j?.quem || quem(passo)}.` });
    if (novo) ligar(novo.id);
    await largarJornada();
    avisar('Requisito criado, em rascunho, e ligado a este passo.');
  }, { botao: 'Criar' });
}

// ---- a página ------------------------------------------------------------------------------
const abrirJornada = async (id) => { await largarJornada(); R1.vista = 'jor'; await ir({ pag: 'Requisitos', vista: 'guiado' }); S.jn = id; desenhar(); };
/** Mudar o objectivo de uma jornada, ou começar outra. Os passos desenham-se. */
const editarJornada = (j, quem = '') => janela(j ? j.titulo : 'Nova jornada', [
  { id: 'quem', nome: 'Quem é?', valor: j?.quem || quem, obrigatorio: true, ajuda: 'Um tipo de pessoa. Exemplo: quem procura casa' },
  { id: 'titulo', nome: 'O que quer conseguir?', valor: j?.titulo, obrigatorio: true, ajuda: 'Exemplo: marcar uma visita sem telefonar' },
  { id: 'falha', nome: 'E se correr mal?', valor: j?.falha, ajuda: 'Exemplo: se a hora já não estiver livre, propõe outra' },
  ...(j ? [] : [{ id: 'passos', nome: 'Já sabe os passos?', tipo: 'texto', linhas: 4, ajuda: 'Pode deixar em branco e desenhar. Ou um por linha: quem, dois pontos, o que faz.' }]),
], async (v) => {
  await largarJornada();
  if (j) return mudar('jornada_guardar', { id: j.id, ...v });
  const vazia = { raias: [{ id: 'raia-1', nome: v.quem }, { id: 'raia-2', nome: S.sub ? nomeSub(S.sub) : 'A aplicação' }], passos: [], ligacoes: [] };
  const r = await mudar('jornada_guardar', { sub: S.sub, ...v, ...(v.passos ? {} : { desenho: vazia }) }, { calado: true });
  return abrirJornada(r.id);
}, { botao: j ? 'Guardar' : 'Desenhar' });

function jornadasNoQuadro() {
  const l = jornadasAqui();
  const j = jornadaAgora();
  const comJornada = new Set(l.flatMap((x) => [x.quem, ...desenhoAgora(x).raias.map((r) => r.nome)]).map((n) => n.toLowerCase()));
  const esquecidas = quemJaConhecemos().filter((n) => !comJornada.has(n.toLowerCase())).slice(0, 5);
  const quemFalta = esquecidas.length ? cartao(`<h3>Quem ainda não tem jornada</h3><p class="m">Estão no projecto, e ainda ninguém contou o que fazem.</p><div class="fila junta">${esquecidas.map((n) => bt(n, () => editarJornada(null, n), 's')).join('')}</div>`) : '';
  if (!j) return cartao(`<h2>O que faz cada pessoa, passo a passo</h2><p>Escolha uma pessoa e desenhe o que ela faz do princípio ao fim, com quem está à volta. Sem falar de tecnologia.</p><div class="fila">${bt('Desenhar a primeira', () => editarJornada(null), 'p')}${bt('Pedir à IA uma proposta', rascunhoDe('jornadas'), 's')}</div>`) + quemFalta;
  prepararJornada(j);
  const escolher = `<nav class="abas" aria-label="Jornada">${l.map((x) => `<button type="button" class="t" aria-pressed="${x === j}" title="${h(`${x.quem}: ${x.titulo}`)}" ${faz(async () => { await largarJornada(); S.jn = x.id; desenhar(); })}>${h(curto(x.titulo, 34))}</button>`).join('')}<button type="button" class="t" ${faz(() => editarJornada(null))}>+ Nova jornada</button></nav>`;
  const aprovada = j.estado === 'aprovada';
  return `${escolher}<section class="b mesa-c4"><div class="fila entre"><div><h2>${h(j.titulo)}</h2><p class="m">${h(j.quem)}. ${aprovada ? 'Aprovada.' : 'Em rascunho.'}${j.falha ? ` Se correr mal: ${h(j.falha)}` : ''}</p></div><span class="fila junta"><span class="m" data-guardado role="status"></span></span></div>
<div data-jornada></div>
<p class="dica"><b>Agora:</b> <span data-dica-jornada>${h(JQ.falta(desenhoAgora(j), j, existe()).texto)}</span> <button type="button" class="k" data-dica-passo hidden ${faz(() => folha?.placa?.focusOn({ kind: 'node', id: document.querySelector('[data-dica-passo]').dataset.dicaPasso }))}>Abrir o passo</button></p>
<div class="fila">${aprovada ? bt('Ver o desenho', () => ir({ pag: 'Desenho' }), 'p') : bt('Está certo, aprovar', async () => { await largarJornada(); await mudar('jornada_aprovar', { id: j.id }); }, 'p')}${bt('Mudar o objectivo', () => editarJornada(j), 's')}${bt('Pedir outra à IA', rascunhoDe('jornadas'), 's')}${bt('Apagar', async () => { await largarJornada(); await mudar('jornada_apagar', { id: j.id }); })}</div></section>${quemFalta}`;
}
window.addEventListener('beforeunload', (ev) => { if (folha?.relogio || folha?.aGuardar) ev.preventDefault(); });
