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
/** A mesma jornada escrita duas vezes, quase sempre uma daqui e outra trazida do repositório: grupos com o mesmo nome. */
const nomeIgualJ = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const passosDeJ = (j) => lista(j.desenho?.passos).length || lista(j.passos).length;
const jornadasRepetidas = () => Object.values(Object.groupBy ? Object.groupBy(jornadasAqui(), (j) => nomeIgualJ(j.titulo)) : jornadasAqui().reduce((g, j) => { (g[nomeIgualJ(j.titulo)] ||= []).push(j); return g; }, {})).filter((g) => g.length > 1).map((g) => [...g].sort((a, b) => Number(b.estado === 'aprovada') - Number(a.estado === 'aprovada') || passosDeJ(b) - passosDeJ(a)));
/** Uma de cada: das repetidas, a aprovada, ou a que tem mais passos. */
const jornadasUnicas = () => { const amais = new Set(jornadasRepetidas().flatMap((g) => g.slice(1)).map((j) => j.id)); return jornadasAqui().filter((j) => !amais.has(j.id)); };
function cartaoRepetidas() {
  const g = jornadasRepetidas()[0];
  if (!g) return '';
  return cartao(`<h3>«${h(g[0].titulo)}» está escrita ${g.length} vezes</h3><p class="m">Fique com uma. As outras vão para o lixo, de onde se podem recuperar.</p><div class="w">${g.map((j, i) => linhaSimples(`<b>${conta(passosDeJ(j), 'passo', 'passos')}</b>`, 'Ficar com esta', () => confirmar(`Ficar com a de ${conta(passosDeJ(j), 'passo', 'passos')}?`, `${g.length === 2 ? 'A outra vai' : 'As outras vão'} para o lixo.`, async () => { for (const x of g) if (x !== j) await mudar('jornada_apagar', { id: x.id }, { calado: true }); S.jn = j.id; desenhar(); avisar('Ficou uma.'); }, 'Ficar com esta'), `${j.quem || 'Sem pessoa'}. ${j.estado === 'aprovada' ? 'Aprovada' : 'Rascunho'}.${i ? '' : ' A mais completa.'}`)).join('')}</div>`, 'laranja');
}
const jornadaAgora = () => jornadasAqui().find((j) => j.id === S.jn) || jornadasAqui()[0] || null;
const desenhoAgora = (j) => JQ.desenhoDe(j, nomesNossos());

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
      key: `${q.pid}/${q.id}`, text: q.texto, editable: !N().cliente, tall: true, noun: 'Passo', kinds: JQ.TIPOS, starts: 'faz', lanes: 'Quem entra nesta jornada', detail: ['O que a pessoa sente aqui', 'ex.: não sabe se ficou marcado'],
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
  if (agora) agora.textContent = JQ.dica(JQ.normalizar(JQ.deQuadro(q.texto)) || { raias: [], passos: [], ligacoes: [] }, N().jornadas.find((j) => j.id === q.id));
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
  const ids = d.meta.canvas.requirements?.[p.id] || [];
  const reqs = ids.map((id) => doProjecto('requirements').find((r) => r.id === id)).filter(Boolean);
  const blocos = blocosQueFazem();
  const partes = JQ.partir(p.texto || p.label).length;
  return `<section class="bx-sec"><label class="dgc-field"><span>Texto completo</span><textarea class="ios-input dgc-area jq-texto" data-qp="texto" rows="${p.texto ? Math.min(12, 2 + Math.ceil(p.texto.length / 34)) : 2}" placeholder="O que não cabe numa frase curta">${h(p.texto || '')}</textarea></label>
${partes > 1 ? botao('partir', `Partir em ${partes} passos`) : ''}
${escolha('raia', 'Quem', d.lanes.map((r) => [r.id, r.label]), p.lane)}
<div class="dgc-row">${botao('antes', '← Mais cedo', p.col > 0 ? '' : 'disabled')}${botao('depois', 'Mais tarde →')}</div>
${blocos.length ? escolha('bloco', 'Que parte da aplicação ajuda', [['', 'nenhuma, por agora'], ...blocos.map((b) => [b.id, b.pai ? `${bloco(b.pai)?.nome}: ${b.nome}` : b.nome])], blocos.some((b) => b.id === p.bloco) ? p.bloco : '') : ''}
<h4>Requisitos deste passo</h4>${reqs.map((r) => botao('ver', r.title, `data-req="${h(r.id)}"`)).join('') || '<p class="ios-footnote">Ainda nenhum.</p>'}
${botao('requisito', 'Criar requisito deste passo')}${requisitos().some((r) => r.type !== 'test_case' && !ids.includes(r.id)) ? botao('ligar', 'Ligar a um que já existe') : ''}</section>`;
}
function noPainelPasso(q, ev) {
  const el = ev.target.closest('[data-qp]');
  if (!el) return;
  const quer = el.dataset.qp;
  const passo = q.placa.picked()?.item;
  if (ev.type === 'change') {
    if (quer === 'raia') q.placa.apply({ op: 'cell', id: passo.id, lane: JSON.parse(q.texto).lanes.findIndex((r) => r.id === el.value), col: passo.col });
    if (quer === 'texto') q.placa.apply({ op: 'part', id: passo.id, field: 'texto', value: el.value.trim() });
    if (quer === 'bloco') q.placa.apply({ op: 'part', id: passo.id, field: 'bloco', value: el.value });
    return;
  }
  if (ev.type !== 'click' || el.tagName !== 'BUTTON') return;
  if (quer === 'partir') { const j = N().jornadas.find((x) => x.id === q.id); q.placa.replace(JSON.stringify(JQ.paraQuadro(JQ.partirPasso(JQ.normalizar(JQ.deQuadro(q.texto)), passo.id), j?.titulo))); }
  if (quer === 'juntar') q.placa.apply({ op: 'addLane', label: el.dataset.nome });
  if (quer === 'antes' || quer === 'depois') q.placa.apply({ op: 'cell', id: passo.id, col: passo.col + (quer === 'depois' ? 1 : -1) });
  const ligar = (id) => q.placa.apply({ op: 'requirement', id: passo.id, requirement: id });
  if (quer === 'ver') correr(async () => { await largarJornada(); R1.vista = 'req'; R1.chave = el.dataset.req; desenhar(); });
  if (quer === 'requisito') correr(() => requisitoDoPasso(q, passo, ligar));
  if (quer === 'ligar') janela('Ligar a um requisito', [{ id: 'id', nome: 'Requisito', tipo: 'escolha', opcoes: requisitos().filter((r) => r.type !== 'test_case').map((r) => [r.id, curto(r.title, 90)]) }], (v) => { ligar(v.id); return largarJornada(); }, { botao: 'Ligar' });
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
const abrirJornada = async (id) => { await largarJornada(); R1.vista = 'jor'; await ir({ pag: 'Requisitos', vista: 'guiado' }); S.jn = id; const j = N().jornadas.find((x) => x.id === id); Object.assign(JM, { jn: id, dest: '', sel: '', grava: null, actor: j ? CJ.chaveActor(j.quem) : JM.actor }); S.jv = j && !j.passos.length ? 'passos' : ''; desenhar(); };
/** Mudar o objectivo de uma jornada, ou começar outra. Os passos desenham-se. */
const editarJornada = (j, quem = '', actor = '') => janela(j ? j.titulo : 'Nova jornada', [
  { id: 'quem', nome: 'Quem é?', valor: j?.quem || quem, obrigatorio: true, ajuda: 'Um tipo de pessoa, um serviço de fora, um relógio. Exemplo: quem procura casa' },
  { id: 'actor', nome: 'É uma pessoa?', tipo: 'escolha', valor: j?.actor || actor || 'pessoa', opcoes: [['pessoa', 'Sim'], ['sistema', 'Não: um serviço, um relógio ou outro sistema']] },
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

const MODOS_J = [['', 'Caminhos'], ['passos', 'Passos'], ['seq', 'Sequência']];
function jornadasNoQuadro() {
  const l = jornadasAqui();
  const j = jornadaAgora();
  const comJornada = new Set(l.flatMap((x) => [x.quem, ...desenhoAgora(x).raias.map((r) => r.nome)]).map((n) => n.toLowerCase()));
  const esquecidas = quemJaConhecemos().filter((n) => !comJornada.has(n.toLowerCase())).slice(0, 5);
  const quemFalta = esquecidas.length ? cartao(`<h3>Quem ainda não tem jornada</h3><p class="m">Estão no projecto, e ainda ninguém contou o que fazem.</p><div class="fila junta">${esquecidas.map((n) => bt(n, () => editarJornada(null, n), 's')).join('')}</div>`) : '';
  if (!j && !S.jv && (oPlano().ecras.length || temDeOnde())) return caminhosJm() + quemFalta;
  if (!j) return cartao(`<h2>O que faz cada pessoa, passo a passo</h2><p>Escolha uma pessoa e desenhe o que ela faz do princípio ao fim, com quem está à volta. Sem falar de tecnologia.</p><div class="fila">${bt('Desenhar a primeira', () => editarJornada(null), 'p')}${bt('Pedir à IA uma proposta', rascunhoDe('jornadas'), 's')}</div>`) + quemFalta;
  const emSeq = S.jv === 'seq';
  const emMapa = !S.jv;
  if (!emSeq && !emMapa) prepararJornada(j);
  const escolher = `<nav class="abas vai-barra" aria-label="Jornada">${l.map((x) => `<button type="button" class="t" aria-pressed="${x === j}" title="${h(`${x.quem}: ${x.titulo}`)}" ${faz(async () => { await largarJornada(); await largarSequencia(); S.jn = x.id; desenhar(); })}>${h(curto(x.titulo, 34))}</button>`).join('')}<button type="button" class="t" ${faz(() => editarJornada(null))}>+ Nova jornada</button></nav>`;
  const aprovada = j.estado === 'aprovada';
  const modo = `<nav class="abas vai-barra" aria-label="Como ver esta jornada">${MODOS_J.map(([k, t]) => `<button type="button" class="t" aria-pressed="${(S.jv || '') === k}" ${faz(async () => { await largarJornada(); await largarSequencia(); S.jv = k; if (!k) Object.assign(JM, { jn: j?.id || '', dest: '', actor: j ? CJ.chaveActor(j.quem) : JM.actor }); desenhar(); })}>${t}</button>`).join('')}</nav>`;
  if (emMapa) return cartaoRepetidas() + modo + caminhosJm() + quemFalta;
  if (emSeq) return cartaoRepetidas() + modo + escolher + sequenciaDaJornada(j);
  return `${cartaoRepetidas()}${modo}${escolher}<section class="b mesa-c4 em-foco"><div class="fila entre"><div><h2>${h(j.titulo)}</h2><p class="m">${h(j.quem)}. ${aprovada ? 'Aprovada.' : 'Em rascunho.'}${j.falha ? ` Se correr mal: ${h(j.falha)}` : ''}</p></div><span class="fila junta"><span class="m" data-guardado role="status"></span></span></div>
<div data-jornada></div>
<p class="dica"><b>Agora:</b> <span data-dica-jornada>${h(JQ.dica(desenhoAgora(j), j))}</span></p>
<div class="fila">${aprovada ? bt('Ver o desenho', () => ir({ pag: 'Desenho' }), 'p') : bt('Está certo, aprovar', async () => { await largarJornada(); await mudar('jornada_aprovar', { id: j.id }); }, 'p')}${bt('Mudar o objectivo', () => editarJornada(j), 's')}${bt('Pedir outra à IA', rascunhoDe('jornadas'), 's')}${bt('Apagar', async () => { await largarJornada(); await mudar('jornada_apagar', { id: j.id }); })}</div></section>${cartaoFio(`jornada:${j.id}`)}${quemFalta}`;
}
window.addEventListener('beforeunload', (ev) => { if (folha?.relogio || folha?.aGuardar) ev.preventDefault(); });
