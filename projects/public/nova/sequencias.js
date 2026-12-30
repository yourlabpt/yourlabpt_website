/**
 * Nova plataforma, as sequências: quem fala com quem, por ordem, e o que se repete, o que depende e o
 * que corre mal. O mesmo quadro no Desenho e nas Jornadas. A lógica está em sequencia.js; aqui só se
 * mostra e se mexe. Guarda sozinho, como os outros quadros.
 *
 * Uma mensagem faz-se tocando em quem fala e depois em quem ouve, à altura em que acontece. Com o
 * rato também se arrasta: de uma linha para outra, e para cima e para baixo.
 */
/* eslint-disable no-unused-vars, no-undef */
const SQ = window.Sequencia;
const sequenciasAqui = () => N().sequencias.filter((s) => aqui(s.sub));
const sequenciaDe = (id) => N().sequencias.find((s) => s.id === id);
const marcaJornada = (j) => SQ.marcaDaJornada(desenhoAgora(j));

// ---- o quadro ------------------------------------------------------------------------------
/** O quadro aberto. `d`: o que lá está. `base`: o que já se guardou. `sel`: o passo ou a parte. `de`: quem começou a falar. */
let mesaSeq = null;
function prepararSequencia(s) {
  const alvo = JSON.stringify(s.desenho);
  const m = mesaSeq?.id === s.id && mesaSeq.pid === S.pid ? mesaSeq : null;
  if (m && (m.alvo === alvo || m.relogio || m.aGuardar)) return;
  const casa = m?.casa || document.createElement('div');
  casa.className = 'sq';
  mesaSeq = { id: s.id, pid: S.pid, casa, d: JSON.parse(alvo), alvo, base: alvo, sel: m?.sel || '', ate: '', de: '', passado: [], futuro: [], ultimo: '', relogio: 0, aGuardar: false, porMontar: !m };
  if (m) mesaSeq.novo = true;
}
function ligarSequencia(tinhaFoco = null) {
  const sitio = document.querySelector('[data-sequencia]');
  if (!sitio || !mesaSeq) return;
  const q = mesaSeq;
  sitio.replaceWith(q.casa);
  if (q.porMontar) { q.casa.innerHTML = '<div class="sq-barra"></div><div class="sq-palco" tabindex="-1"></div><div class="sq-baixo"></div>'; ligarEventosSeq(q.casa); }
  if (q.porMontar || q.novo || q.largo !== colunaDe(q)) pintarSeq(q, !(tinhaFoco && q.casa.contains(tinhaFoco)));
  Object.assign(q, { porMontar: false, novo: false });
  olhoSeq.disconnect();
  olhoSeq.observe(q.casa);
  const palco = q.casa.querySelector('.sq-palco');
  if (q.rolo) [palco.scrollLeft, palco.scrollTop] = q.rolo;
  if (tinhaFoco && q.casa.contains(tinhaFoco)) tinhaFoco.focus({ preventScroll: true });
  dizerSeq(q);
}
/** Num quadro largo a letra cresce: lê-se de longe, e o espaço não fica vazio. */
const escalaDe = (q) => { const w = q.casa.clientWidth || 900; return w >= 2000 ? 1.3 : w >= 1500 ? 1.18 : w >= 1200 ? 1.08 : 1; };
/** As colunas enchem o quadro, de um lado ao outro. No telemóvel vêem-se duas e meia, e percebe-se que há mais. */
const colunaDe = (q) => { const w = (q.casa.clientWidth || 900) / escalaDe(q); return Math.floor(Math.max(w < 600 ? 140 : 168, (w - 64) / Math.max(1, q.d.partes.length))); };
/** Se o espaço mudar (a janela, o menu, o estúdio), o desenho volta a enchê-lo. */
const olhoSeq = new ResizeObserver(() => { const q = mesaSeq; if (q && !q.porMontar && q.casa.isConnected && q.largo !== colunaDe(q)) pintarSeq(q, false); });
const eParte = (q, id) => q.d.partes.find((p) => p.id === id);
const passoDe = (q, id) => SQ.todos(q.d).find((e) => e.x.id === id);
const idNovo = (p) => `${p}${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;

function mexerSeq(q, op, { barra = true } = {}) {
  if (N().cliente) return false;
  const novo = SQ.mudar(q.d, op);
  if (novo === q.d || JSON.stringify(novo) === JSON.stringify(q.d)) return false;
  // Escrever uma palavra inteira anula-se de uma vez, e não letra a letra.
  const qual = ['mudar', 'quando', 'parte_mudar'].includes(op.op) ? `${op.op}/${op.id || op.parte}/${op.ramo ?? ''}/${Object.keys(op).filter((k) => !['op', 'id', 'parte'].includes(k)).join()}` : '';
  if (!qual || qual !== q.ultimo) { q.passado.push(q.d); if (q.passado.length > 100) q.passado.shift(); }
  Object.assign(q, { ultimo: qual, futuro: [], d: novo });
  porGuardarSeq(q);
  pintarSeq(q, barra);
  return true;
}
function voltarSeq(q, de, para) {
  if (!q[de].length) return;
  q[para].push(q.d);
  q.d = q[de].pop();
  Object.assign(q, { ultimo: '', de: '' });
  porGuardarSeq(q);
  pintarSeq(q);
}
function porGuardarSeq(q) { clearTimeout(q.relogio); q.relogio = setTimeout(() => correr(() => guardarSequencia(q)), 700); }
async function guardarSequencia(q = mesaSeq) {
  if (!q) return;
  clearTimeout(q.relogio);
  q.relogio = 0;
  const texto = JSON.stringify(q.d);
  if (texto === q.base || S.pid !== q.pid) { dizerSeq(q); return; }
  if (q.aGuardar) { porGuardarSeq(q); return; }
  q.aGuardar = true;
  dizerSeq(q);
  try {
    const r = await mudar('sequencia_desenhar', { id: q.id, desenho: q.d }, { quieto: true });
    q.base = texto;
    if (r.aviso) avisar(r.aviso);
  } catch (e) {
    if (q === mesaSeq) mesaSeq = null;
    desenhar();
    throw e;
  } finally { q.aGuardar = false; }
  if (q !== mesaSeq) return;
  q.alvo = JSON.stringify(sequenciaDe(q.id)?.desenho || null);
  if (q.casa.contains(document.activeElement) && document.activeElement.matches('input,select,textarea')) { q.pendente = true; dizerSeq(q); } else desenhar();
}
async function largarSequencia() {
  if (!mesaSeq) return;
  while (mesaSeq?.aGuardar) await new Promise((ok) => { setTimeout(ok, 60); });
  if (mesaSeq?.relogio) await guardarSequencia(mesaSeq);
}
window.addEventListener('beforeunload', (ev) => { if (mesaSeq?.relogio || mesaSeq?.aGuardar) ev.preventDefault(); });

// ---- pintar ---------------------------------------------------------------------------------
const NOME_TIPO_PARTE = Object.fromEntries(SQ.TIPOS_PARTE);
const seta = (p) => (p === 'avisa' ? 'url(#sq-aberta)' : p === 'responde' ? 'url(#sq-aberta)' : 'url(#sq-cheia)');
function pintarSeq(q, barra = true) {
  const palco = q.casa.querySelector('.sq-palco');
  if (!palco) return;
  q.largo = colunaDe(q);
  q.escala = escalaDe(q);
  const c = SQ.cena(q.d, { col: q.largo });
  q.cena = c;
  const partes = q.d.partes;
  const linhasT = (l, x, y, cls, ancora = 'middle') => l.map((t, i) => `<text class="${cls}" x="${x}" y="${y + i * 16}" text-anchor="${ancora}">${h(t)}</text>`).join('');
  const curtoEm = (t, w) => curto(t, Math.max(8, Math.floor(w / 7.4)));
  const cabecas = partes.map((p) => { const x = c.x.get(p.id); const w = Math.min(q.largo - 18, 260); return `<g class="sq-parte ${q.sel === p.id ? 'sel' : ''} ${q.de === p.id ? 'fala' : ''}" data-parte="${h(p.id)}" tabindex="0" role="button" aria-label="${h(`${p.nome}, ${NOME_TIPO_PARTE[p.tipo]}`)}"><rect x="${x - w / 2}" y="6" width="${w}" height="${c.cabeca - 14}" rx="${p.tipo === 'pessoa' ? 24 : 12}"></rect><text class="nome" x="${x}" y="${28}" text-anchor="middle">${h(curtoEm(p.nome, w - 16))}</text><text class="tipo" x="${x}" y="${44}" text-anchor="middle">${h(p.bloco || p.tipo !== 'servico' ? NOME_TIPO_PARTE[p.tipo] : 'fora do Desenho')}</text></g>`; }).join('');
  const vidas = partes.map((p) => { const x = c.x.get(p.id); return `<g class="sq-vida ${q.de === p.id ? 'fala' : ''}" data-vida="${h(p.id)}"><rect x="${x - q.largo / 2 + 6}" y="${c.cabeca}" width="${q.largo - 12}" height="${c.altura - c.cabeca}"></rect><line x1="${x}" y1="${c.cabeca}" x2="${x}" y2="${c.altura}"></line></g>`; }).join('');
  const molduras = c.molduras.map((m) => { const f = SQ.moldura(m.p.t); return `<g class="sq-moldura ${m.p.t} ${q.sel === m.p.id ? 'sel' : ''}"><rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" rx="12"></rect>${m.ramos.map((r) => `${r.k ? `<line x1="${m.x}" y1="${r.y}" x2="${m.x + m.w}" y2="${r.y}"></line>` : ''}<g data-passo="${h(m.p.id)}" data-ramo="${r.k}" ${r.k ? '' : `tabindex="0" role="button" aria-label="${h(`${f.nome} ${r.quando}`)}"`}>${r.k ? `<rect class="agarra" x="${m.x}" y="${r.y}" width="${m.w}" height="30"></rect>` : `<path class="agarra" d="M${m.x} ${r.y + 30}v-18a12 12 0 0 1 12-12h${m.w - 24}a12 12 0 0 1 12 12v18z"></path>`}<text x="${m.x + 14}" y="${r.y + 21}"><tspan class="rot">${h(r.k ? (m.p.t === 'junto' ? 'E também' : 'Senão') : f.nome)}</tspan><tspan dx="7" class="${r.quando ? '' : 'falta'}">${h(r.quando ? curtoEm(r.quando, m.w - 130) : r.k && m.p.t === 'se' ? '' : 'escreva quando')}</tspan></text></g>${r.vazio ? `<text class="vazio" x="${m.x + 14}" y="${r.vazio + 18}">Vazio. Ponha aqui uma mensagem.</text>` : ''}`).join('')}</g>`; }).join('');
  let n = 0;
  const passos = c.linhas.map((l) => {
    const p = l.p;
    const cls = `sq-passo ${p.t} ${p.como || ''} ${q.sel === p.id ? 'sel' : ''} ${q.ate === p.id ? 'ate' : ''}`;
    if (l.nota) { const w = Math.min(300, Math.max(...l.texto.map((t) => t.length)) * 7.4 + 28); const x = Math.max(10, Math.min(c.largura - w - 10, l.a - w / 2)); return `<g class="${cls}" data-passo="${h(p.id)}" tabindex="0" role="button" aria-label="${h(`Nota: ${p.texto}`)}"><rect class="papel" x="${x}" y="${l.topo + 5}" width="${w}" height="${l.alto - 10}" rx="8"></rect>${linhasT(l.texto, x + 14, l.topo + 27, 'txt', 'start')}</g>`; }
    n += 1;
    const quem = SQ.nomeDe(q.d);
    const base = l.topo + 17;
    const [e, d] = [Math.min(l.a, l.b), Math.max(l.a, l.b)];
    const meio = (l.a + l.b) / 2;
    const larg = l.so ? 210 : d - e;
    const traco = l.so ? `<path class="fio" d="M${l.a} ${l.y}h34v20h-32" marker-end="${seta(p.como)}"></path>` : `<path class="fio" d="M${l.a} ${l.y}H${l.b + (l.a < l.b ? -2 : 2)}" marker-end="${seta(p.como)}"></path>`;
    // Em cima da linha de uma parte não se lê: por trás do texto vai um fundo.
    const larguraT = Math.max(...l.texto.map((t) => t.length)) * 7.3 + 22;
    const tx = l.so ? l.a + 14 : meio;
    return `<g class="${cls}" data-passo="${h(p.id)}" tabindex="0" role="button" aria-label="${h(`${n}. ${SQ.frase(p, quem)}`)}"><rect class="agarra" x="${l.so ? l.a - 12 : e}" y="${l.topo + 2}" width="${larg}" height="${l.alto - 2}" rx="8"></rect>${l.so || d - e > q.largo + 2 ? `<rect class="tras" x="${l.so ? tx - 4 : tx - larguraT / 2}" y="${l.topo + 4}" width="${larguraT}" height="${l.texto.length * 16 + 2}" rx="5"></rect>` : ''}${linhasT(l.texto.map((t, i) => (i ? t : `${n}. ${t}`)), tx, base, 'txt', l.so ? 'start' : 'middle')}${traco}</g>`;
  }).join('');
  const defs = '<defs><marker id="sq-cheia" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"></path></marker><marker id="sq-aberta" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path class="so" d="M1 1L9 5L1 9"></path></marker></defs>';
  const [sl, st] = [palco.scrollLeft, palco.scrollTop];
  const foco = document.activeElement?.closest?.('.sq-palco') ? document.activeElement.dataset.passo || document.activeElement.dataset.parte : '';
  palco.innerHTML = partes.length ? `<div class="sq-folha ${q.de ? 'a-ligar' : ''}" style="width:${Math.floor(c.largura * q.escala)}px"><svg class="sq-topo" width="${Math.floor(c.largura * q.escala)}" height="${c.cabeca * q.escala}" viewBox="0 0 ${c.largura} ${c.cabeca}">${cabecas}</svg><svg class="sq-corpo" width="${Math.floor(c.largura * q.escala)}" height="${(c.altura - c.cabeca) * q.escala}" viewBox="0 ${c.cabeca} ${c.largura} ${c.altura - c.cabeca}">${defs}${vidas}${molduras}${passos}<g data-fantasma></g></svg></div>` : '<p class="sq-nada">Junte em baixo quem entra nisto. Depois toque em quem fala, e em quem ouve.</p>';
  [palco.scrollLeft, palco.scrollTop] = [sl, st];
  if (foco) palco.querySelector(`[data-passo="${CSS.escape(foco)}"][tabindex],[data-parte="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  if (barra) { q.casa.querySelector('.sq-barra').innerHTML = barraSeq(q); q.casa.querySelector('.sq-baixo').innerHTML = baixoSeq(q); }
  dizerSeq(q);
}
const bq = (k, t, cls = 's', mais = '') => `<button type="button" class="${cls}" data-sq="${k}" ${mais}>${h(t)}</button>`;
function barraSeq(q) {
  if (N().cliente) return '';
  if (q.de) return `<span class="sq-diz">Fala <b>${h(eParte(q, q.de)?.nome)}</b>. Toque em quem ouve. Em si próprio: fá-lo sozinho.</span>${bq('largar', 'Cancelar', 'k')}`;
  const tem = q.d.partes.length > 1;
  const sel = passoDe(q, q.sel);
  return `${bq('msg', '+ Mensagem', 's', tem ? '' : 'disabled')}<span class="sq-grupo" role="group" aria-label="${sel ? 'À volta do que escolheu' : 'Juntar uma moldura'}">${SQ.MOLDURAS.map((m) => bq(`moldura:${m.t}`, m.botao, 'k', `title="${h(m.ajuda)}" ${tem ? '' : 'disabled'}`)).join('')}${bq('nota', 'Nota', 'k', tem ? '' : 'disabled')}</span><span class="sq-fim">${q.passado.length ? bq('anular', 'Anular', 'k') : ''}${q.futuro.length ? bq('refazer', 'Refazer', 'k') : ''}</span>`;
}
/** Quem o projecto já conhece, e ainda não entra aqui. */
function porEntrar(q) {
  const ha = new Set(q.d.partes.flatMap((p) => [p.bloco, p.nome.toLowerCase()]));
  const blocos = N().blocos.filter((b) => b.tipo !== 'sistema' && !ha.has(b.id) && !ha.has(b.nome.toLowerCase()));
  const pessoas = N().pessoas.filter((p) => !ha.has(p.nome.toLowerCase()) && !blocos.some((b) => b.nome.toLowerCase() === p.nome.toLowerCase()));
  return { blocos, pessoas };
}
/** O que se escolheu, para mudar. Sem nada escolhido: quem mais pode entrar, e como se lê. */
function baixoSeq(q) {
  if (N().cliente) return '';
  const escolha = (k, l, valor, nome) => `<label class="campo"><b>${h(nome)}</b><select data-sqv="${k}">${l.map(([v, t]) => `<option value="${h(v)}" ${v === valor ? 'selected' : ''}>${h(t)}</option>`).join('')}</select></label>`;
  const campo = (k, valor, nome, dica = '', mais = '') => `<label class="campo"><b>${h(nome)}</b><input class="i" data-sqv="${k}" value="${h(valor)}" placeholder="${h(dica)}" ${mais} /></label>`;
  const ordem = `${bq('mover:-1', '↑ Antes', 'k')}${bq('mover:1', '↓ Depois', 'k')}`;
  const p = eParte(q, q.sel);
  if (p) {
    const i = q.d.partes.indexOf(p);
    const nomes = N().blocos.filter((b) => b.tipo !== 'sistema');
    return `<div class="sq-campos">${campo('nome', p.nome, 'Parte')}${escolha('tipo', SQ.TIPOS_PARTE, p.tipo, 'O que é')}${escolha('bloco', [['', 'Não está no Desenho'], ...nomes.map((b) => [b.id, b.pai ? `${bloco(b.pai)?.nome}: ${b.nome}` : b.nome])], nomes.some((b) => b.id === p.bloco) ? p.bloco : '', 'No Desenho')}</div><div class="fila">${bq('falar', 'Uma mensagem daqui', 's')}${bq('ordem:-1', '← Para trás', 'k', i ? '' : 'disabled')}${bq('ordem:1', 'Para a frente →', 'k', i < q.d.partes.length - 1 ? '' : 'disabled')}${bq('parte_apagar', 'Tirar daqui', 'k')}${bq('fechar', 'Pronto', 'k')}</div>`;
  }
  const e = passoDe(q, q.sel);
  const x = e?.x;
  if (x?.t === 'msg') {
    const quem = q.d.partes.map((y) => [y.id, y.nome]);
    return `<div class="sq-campos">${campo('texto', x.texto === 'Sem texto' ? '' : x.texto, 'O que diz', 'ex.: pede as horas livres')}${escolha('de', quem, x.de, 'De')}${escolha('para', quem, x.para, 'Para')}</div><div class="sq-campos"><div class="campo"><b>Como</b><div class="abas" role="group" aria-label="Como fala">${SQ.COMO.map(([k, t]) => `<button type="button" class="t" data-sq="como:${k}" aria-pressed="${x.como === k}">${h(t)}</button>`).join('')}</div></div>${campo('leva', x.leva, 'O que leva', 'ex.: o dia e o serviço')}</div><div class="fila">${x.de !== x.para && x.como !== 'responde' ? bq('responder', 'Juntar a resposta', 's') : ''}${ordem}${x.de === x.para ? '' : bq('inverter', '⇄ Trocar', 'k')}${bq('apagar', 'Apagar', 'k')}${bq('fechar', 'Pronto', 'k')}</div>`;
  }
  if (x?.t === 'nota') return `<div class="sq-campos">${campo('texto', x.texto, 'Nota')}${escolha('sobre', [['', 'De todos'], ...q.d.partes.map((y) => [y.id, y.nome])], x.sobre, 'Sobre')}</div><div class="fila">${ordem}${bq('apagar', 'Apagar', 'k')}${bq('fechar', 'Pronto', 'k')}</div>`;
  if (x) {
    const m = SQ.moldura(x.t);
    const rotulo = (k) => (k ? (x.t === 'junto' ? 'E também' : 'Senão, se') : { repete: 'Repete', se: 'Se', talvez: 'Só se', junto: 'Ao mesmo tempo', falha: 'Se' }[x.t]);
    return `<p class="m">${h(m.nome)}. ${h(m.ajuda)}.</p><div class="sq-campos">${x.ramos.map((r, k) => `<div class="sq-ramo">${campo(`quando:${k}`, r.quando, rotulo(k), k ? (x.t === 'se' ? 'em branco: em todos os outros casos' : '') : `ex.: ${m.dica}`)}${k >= m.ramos ? bq(`ramo_apagar:${k}`, 'Tirar', 'k') : ''}</div>`).join('')}${escolha('t', SQ.MOLDURAS.map((y) => [y.t, y.botao]), x.t, 'Tipo')}</div><div class="fila">${e.l[e.i + 1] ? bq('puxar', 'Pôr dentro o passo a seguir', 's') : ''}${m.mais ? bq('ramo', '+ Outro caminho', 'k') : ''}${ordem}${bq('abrir', 'Tirar só a moldura', 'k')}${bq('apagar', 'Apagar com o que tem', 'k')}${bq('fechar', 'Pronto', 'k')}</div>`;
  }
  const { blocos, pessoas } = porEntrar(q);
  const cheio = q.d.partes.length >= SQ.MAX.partes;
  const chips = cheio ? '' : [...pessoas.slice(0, 5).map((y) => bq('entra', `+ ${y.nome}`, 's', `data-nome="${h(y.nome)}" data-tipo="pessoa"`)), ...blocos.slice(0, 9).map((b) => bq('entra', `+ ${b.nome}`, 's', `data-bloco="${h(b.id)}"`))].join('');
  return `<p class="m"><b>Quem entra nisto?</b>${blocos.length > 9 ? ' Os outros blocos estão em «Outra parte».' : ''}</p><div class="fila junta">${chips}${cheio ? '<span class="m">Já são muitas partes. Duas sequências lêem-se melhor do que uma.</span>' : bq('outra', '+ Outra parte', 'k')}</div>${SQ.mensagens(q.d).length ? '<div class="sq-legenda"><span><i class="pede"></i>pede, e espera</span><span><i class="responde"></i>responde</span><span><i class="avisa"></i>avisa, sem esperar</span></div>' : ''}`;
}

// ---- mexer ------------------------------------------------------------------------------------
const escolherSeq = (q, id) => { Object.assign(q, { sel: id, ate: '', de: '', ultimo: '' }); pintarSeq(q); };
const focarSeq = (q, k) => { const i = q.casa.querySelector(`[data-sqv="${k}"]`); i?.focus({ preventScroll: true }); i?.select?.(); i?.scrollIntoView({ block: 'nearest' }); };
/** Onde nasce o que é novo: depois do que está escolhido, ou no fim. */
const depoisDe = (q) => { const e = passoDe(q, q.sel); if (!e) return {}; if (e.x.ramos) { const r = e.x.ramos.findIndex((y) => !y.passos.length); return r >= 0 ? { em: e.x.id, ramo: r, i: 0 } : { ...ondeEsta(e), i: e.i + 1 }; } return { ...ondeEsta(e), i: e.i + 1 }; };
const ondeEsta = (e) => { const pai = e.pais[e.pais.length - 1]; return pai ? { em: pai.x.id, ramo: pai.ramo } : {}; };
function novaMensagem(q, de, para, onde, como = 'pede') {
  const novo = idNovo('m');
  Object.assign(q, { de: '', ate: '' });
  if (!mexerSeq(q, { op: 'msg', novo, de, para, onde, como }, { barra: false })) return pintarSeq(q);
  escolherSeq(q, novo);
  return focarSeq(q, 'texto');
}
/** Tocar numa parte: a primeira fala, a segunda ouve. */
function tocarVida(q, id, y) {
  if (N().cliente) return;
  if (!q.de) { Object.assign(q, { de: id, sel: '', ate: '' }); pintarSeq(q); return; }
  novaMensagem(q, q.de, id, SQ.sitioEm(q.cena, y));
}
const alturaEm = (q, ev) => { const r = q.casa.querySelector('.sq-corpo').getBoundingClientRect(); return (ev.clientY - r.top) / q.escala + q.cena.cabeca; };
const vidaEm = (q, ev) => { const x = (ev.clientX - q.casa.querySelector('.sq-corpo').getBoundingClientRect().left) / q.escala; return [...q.cena.x].reduce((m, [id, v]) => (!m || Math.abs(v - x) < Math.abs(m[1] - x) ? [id, v] : m), null)?.[0]; };

const NO_QUADRO_SEQ = {
  largar: (q) => { q.de = ''; pintarSeq(q); },
  fechar: (q) => escolherSeq(q, ''),
  anular: (q) => voltarSeq(q, 'passado', 'futuro'),
  refazer: (q) => voltarSeq(q, 'futuro', 'passado'),
  msg: (q) => {
    const antes = passoDe(q, q.sel)?.x || SQ.mensagens(q.d).pop();
    const p = q.d.partes;
    const de = antes?.t === 'msg' ? antes.para : p[0].id;
    novaMensagem(q, de, (p.find((y) => y.id !== de && y.id !== antes?.de) || p.find((y) => y.id !== de)).id, depoisDe(q));
  },
  falar: (q) => { Object.assign(q, { de: q.sel, sel: '' }); pintarSeq(q); },
  moldura: (q, t) => {
    const novo = idNovo('b');
    const onde = depoisDe(q);
    const feito = passoDe(q, q.sel) ? mexerSeq(q, { op: 'envolver', id: q.sel, ate: q.ate || undefined, t, novo }, { barra: false }) : mexerSeq(q, { op: 'moldura', t, novo, onde }, { barra: false });
    if (!feito) { avisar(q.ate ? 'Escolha passos seguidos, no mesmo sítio.' : `Não cabem mais de ${SQ.MAX.fundo} molduras umas dentro das outras.`); return; }
    escolherSeq(q, novo);
    focarSeq(q, 'quando:0');
  },
  nota: (q) => { const novo = idNovo('n'); const e = passoDe(q, q.sel); mexerSeq(q, { op: 'nota', novo, texto: 'Uma nota', sobre: e?.x.para || '', onde: depoisDe(q) }, { barra: false }); escolherSeq(q, novo); focarSeq(q, 'texto'); },
  como: (q, v) => mexerSeq(q, { op: 'mudar', id: q.sel, como: v }),
  responder: (q) => { const e = passoDe(q, q.sel); novaMensagem(q, e.x.para, e.x.de, { ...ondeEsta(e), i: e.i + 1 }, 'responde'); },
  mover: (q, v) => mexerSeq(q, { op: 'mover', id: q.sel, por: Number(v) }),
  inverter: (q) => mexerSeq(q, { op: 'inverter', id: q.sel }),
  apagar: (q) => { const id = q.sel; q.sel = ''; mexerSeq(q, { op: 'apagar', id }); },
  abrir: (q) => { const id = q.sel; q.sel = ''; mexerSeq(q, { op: 'abrir', id }); },
  ramo: (q) => { const n = passoDe(q, q.sel).x.ramos.length; mexerSeq(q, { op: 'ramo', id: q.sel }); focarSeq(q, `quando:${n}`); },
  ramo_apagar: (q, v) => mexerSeq(q, { op: 'ramo_apagar', id: q.sel, ramo: Number(v) }),
  puxar: (q) => { const e = passoDe(q, q.sel); mexerSeq(q, { op: 'levar', id: e.l[e.i + 1].id, onde: { em: e.x.id, ramo: e.x.ramos.length - 1 } }); },
  ordem: (q, v) => mexerSeq(q, { op: 'parte_ordem', parte: q.sel, por: Number(v) }),
  parte_apagar: (q) => {
    const id = q.sel;
    const n = SQ.mensagens(q.d).filter((x) => x.de === id || x.para === id).length;
    q.sel = '';
    mexerSeq(q, { op: 'parte_apagar', parte: id });
    if (n) avisar(`Saiu, e com ela ${conta(n, 'mensagem', 'mensagens')}. «Anular» traz tudo de volta.`);
  },
  entra: (q, v, el) => { const b = bloco(el.dataset.bloco); const p = b ? SQ.parteDe(b) : { nome: el.dataset.nome, tipo: el.dataset.tipo }; mexerSeq(q, { op: 'parte_criar', nome: p.nome, tipo: p.tipo, bloco: b?.id || '', novo: b && !eParte(q, b.id) ? b.id : idNovo('p') }); },
  outra: (q) => {
    const { blocos } = porEntrar(q);
    janela('Outra parte', [
      ...(blocos.length ? [{ id: 'bloco', nome: 'Já está no Desenho?', tipo: 'escolha', opcoes: [['', 'Não, é nova'], ...blocos.map((b) => [b.id, b.pai ? `${bloco(b.pai)?.nome}: ${b.nome}` : b.nome])] }] : []),
      { id: 'nome', nome: 'Nome', ajuda: 'Só se for nova. Exemplo: Fila de avisos' },
      { id: 'tipo', nome: 'O que é', tipo: 'escolha', valor: 'servico', opcoes: SQ.TIPOS_PARTE },
    ], (v) => {
      const b = bloco(v.bloco);
      if (!b && !v.nome) throw new Error('Diga o nome, ou escolha uma que já exista.');
      const p = b ? SQ.parteDe(b) : v;
      mexerSeq(q, { op: 'parte_criar', nome: p.nome, tipo: p.tipo, bloco: b?.id || '', novo: idNovo('p') });
    }, { botao: 'Juntar' });
  },
};
function ligarEventosSeq(casa) {
  const agora = () => (mesaSeq?.casa === casa ? mesaSeq : null);
  let pega = null;
  let calar = false;
  casa.addEventListener('click', (ev) => {
    const q = agora();
    if (!q) return;
    const b = ev.target.closest('[data-sq]');
    if (b) { const [k, v] = b.dataset.sq.split(':'); correr(() => NO_QUADRO_SEQ[k](q, v, b)); return; }
    if (calar) { calar = false; return; }
    const passo = ev.target.closest('[data-passo]');
    const vida = ev.target.closest('[data-vida]');
    const parte = ev.target.closest('[data-parte]');
    // A meio de uma mensagem, tocar em qualquer lado é dizer quem ouve.
    if (q.de && (passo || vida)) { tocarVida(q, vidaEm(q, ev), alturaEm(q, ev)); return; }
    if (q.de && parte) { novaMensagem(q, q.de, parte.dataset.parte, {}); return; }
    if (passo) {
      const id = passo.dataset.passo;
      if (ev.shiftKey && q.sel && passoDe(q, q.sel) && id !== q.sel) { q.ate = id; pintarSeq(q); return; }
      escolherSeq(q, id);
      return;
    }
    if (parte) { escolherSeq(q, parte.dataset.parte); return; }
    if (vida) { if (q.sel) escolherSeq(q, ''); else tocarVida(q, vida.dataset.vida, alturaEm(q, ev)); }
  });
  casa.addEventListener('dblclick', (ev) => { const q = agora(); if (q && ev.target.closest('[data-passo],[data-parte]')) focarSeq(q, ev.target.closest('[data-parte]') ? 'nome' : passoDe(q, q.sel)?.x.ramos ? `quando:${ev.target.closest('[data-ramo]')?.dataset.ramo || 0}` : 'texto'); });
  // Com o dedo, arrastar é andar no quadro: a ordem muda-se nos botões. Com o rato, arrasta-se.
  casa.addEventListener('pointerdown', (ev) => {
    const q = agora();
    if (!q || ev.pointerType === 'touch' || ev.button || N().cliente || q.de) return;
    const passo = ev.target.closest('.sq-corpo [data-passo]');
    const vida = ev.target.closest('.sq-corpo [data-vida]');
    if (passo || vida) pega = { q, x: ev.clientX, y: ev.clientY, passo: passo?.dataset.passo, vida: vida?.dataset.vida, y0: alturaEm(q, ev), anda: false };
  });
  window.addEventListener('pointermove', (ev) => {
    if (!pega || pega.q !== mesaSeq) return;
    if (!pega.anda && Math.hypot(ev.clientX - pega.x, ev.clientY - pega.y) < 7) return;
    pega.anda = true;
    ev.preventDefault();
    const { q } = pega;
    const y = alturaEm(q, ev);
    const f = q.casa.querySelector('[data-fantasma]');
    q.casa.classList.add('a-arrastar');
    if (pega.vida) {
      const para = vidaEm(q, ev);
      Object.assign(pega, { para });
      f.innerHTML = `<path class="sq-linha" d="M${q.cena.x.get(pega.vida)} ${pega.y0}H${q.cena.x.get(para)}" marker-end="url(#sq-cheia)"></path>`;
    } else {
      pega.onde = SQ.sitioEm(q.cena, y);
      f.innerHTML = `<path class="sq-linha" d="M${10 + pega.onde.fundo * 9} ${pega.onde.y}H${q.cena.largura - 10 - pega.onde.fundo * 9}"></path>`;
    }
    const palco = q.casa.querySelector('.sq-palco');
    const r = palco.getBoundingClientRect();
    if (ev.clientY > r.bottom - 36) palco.scrollTop += 12; else if (ev.clientY < r.top + 90) palco.scrollTop -= 12;
  });
  window.addEventListener('pointerup', () => {
    if (!pega) return;
    const { q, anda, vida, para, passo, onde, y0 } = pega;
    pega = null;
    if (!anda || q !== mesaSeq) return;
    calar = true;
    setTimeout(() => { calar = false; }, 0);
    q.casa.classList.remove('a-arrastar');
    if (vida) { if (para === vida) pintarSeq(q); else novaMensagem(q, vida, para, SQ.sitioEm(q.cena, y0)); return; }
    q.sel = passo;
    if (!onde || !mexerSeq(q, { op: 'levar', id: passo, onde })) pintarSeq(q);
  });
  casa.addEventListener('input', (ev) => {
    const q = agora();
    const k = ev.target.dataset.sqv;
    if (!q || !k || ev.target.tagName !== 'INPUT') return;
    const [o, v] = k.split(':');
    const valor = ev.target.value;
    if (eParte(q, q.sel)) mexerSeq(q, { op: 'parte_mudar', parte: q.sel, [o]: valor }, { barra: false });
    else if (o === 'quando') mexerSeq(q, { op: 'quando', id: q.sel, ramo: Number(v), valor }, { barra: false });
    // Uma nota sem texto deixava de existir a meio da escrita.
    else if (valor.trim() || o === 'leva' || passoDe(q, q.sel)?.x.t === 'msg') mexerSeq(q, { op: 'mudar', id: q.sel, [o]: valor }, { barra: false });
  });
  casa.addEventListener('change', (ev) => {
    const q = agora();
    const k = ev.target.dataset.sqv;
    if (!q || !k || ev.target.tagName !== 'SELECT') return;
    if (eParte(q, q.sel)) mexerSeq(q, { op: 'parte_mudar', parte: q.sel, [k]: ev.target.value });
    else if (k === 't') mexerSeq(q, { op: 'tipo', id: q.sel, t: ev.target.value });
    else mexerSeq(q, { op: 'mudar', id: q.sel, [k]: ev.target.value });
  });
  casa.addEventListener('focusout', () => { const q = agora(); if (q) setTimeout(() => { if (q === mesaSeq && !q.relogio && !q.aGuardar && !q.casa.contains(document.activeElement) && q.pendente) { q.pendente = false; desenhar(); } }, 0); });
  casa.addEventListener('scroll', (ev) => { const q = agora(); if (q && ev.target.classList?.contains('sq-palco') && ev.target.isConnected) q.rolo = [ev.target.scrollLeft, ev.target.scrollTop]; }, true);
  casa.addEventListener('keydown', (ev) => {
    const q = agora();
    if (!q) return;
    const escreve = ev.target.matches('input,select,textarea');
    const c = ev.ctrlKey || ev.metaKey;
    if (ev.key === 'Escape') { ev.preventDefault(); if (q.de) NO_QUADRO_SEQ.largar(q); else escolherSeq(q, ''); q.casa.querySelector('.sq-palco').focus({ preventScroll: true }); return; }
    if (ev.key === 'Enter' && escreve && ev.target.tagName === 'INPUT') { ev.preventDefault(); const id = q.sel; ev.target.blur(); q.casa.querySelector(`[data-passo="${CSS.escape(id)}"][tabindex]`)?.focus({ preventScroll: true }); return; }
    if (escreve || !ev.target.closest('.sq-palco')) return;
    if (c && ev.key.toLowerCase() === 'z') { ev.preventDefault(); NO_QUADRO_SEQ[ev.shiftKey ? 'refazer' : 'anular'](q); return; }
    if (c && ev.key.toLowerCase() === 'y') { ev.preventDefault(); NO_QUADRO_SEQ.refazer(q); return; }
    const alvo = ev.target.dataset.passo || ev.target.dataset.parte;
    if (alvo && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); if (q.de && ev.target.dataset.parte) novaMensagem(q, q.de, alvo, {}); else { escolherSeq(q, alvo); focarSeq(q, ev.target.dataset.parte ? 'nome' : passoDe(q, alvo)?.x.ramos ? 'quando:0' : 'texto'); } return; }
    if (!passoDe(q, q.sel)) return;
    if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); NO_QUADRO_SEQ.apagar(q); }
    if (ev.altKey && ['ArrowUp', 'ArrowDown'].includes(ev.key)) { ev.preventDefault(); NO_QUADRO_SEQ.mover(q, ev.key === 'ArrowUp' ? -1 : 1); }
  });
}

// ---- à volta do quadro ----------------------------------------------------------------------
/** O que muda com cada traço, sem voltar a desenhar a página: se está guardado, o que pensar, e o que não bate certo. */
function dizerSeq(q) {
  if (q !== mesaSeq) return;
  const g = document.querySelector('[data-guardado]');
  if (g) g.textContent = q.relogio || q.aGuardar ? 'A guardar…' : 'Guardado';
  const f = SQ.faltas(q.d);
  const a = document.querySelector('[data-agora-seq]');
  if (a) a.innerHTML = f.length ? `<b>Agora:</b> ${h(f[0].texto)}${f[0].id ? ` ${bt('Mostrar', () => mostrarNaSeq(q, f[0].id))}` : ''}${f.length > 1 ? ` <span class="m">E mais ${f.length - 1}.</span>` : ''}` : '<b>Agora:</b> A sequência está de pé. Leia-a em voz alta, de cima para baixo: se alguma linha não se percebe, falta-lhe uma palavra.';
  const c = document.querySelector('[data-confronto]');
  if (c) c.innerHTML = cartaoConfronto(q);
  const p = document.querySelector('[data-palavras]');
  if (p) p.innerHTML = porPalavras(q);
}
function mostrarNaSeq(q, id) {
  escolherSeq(q, id);
  q.casa.querySelector(`[data-passo="${CSS.escape(id)}"],[data-parte="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
}
function confrontoDe(d, dispensadas = []) {
  const c = SQ.confronto(d, N().blocos.filter((b) => b.tipo !== 'sistema'), N().ligacoes);
  const fora = new Set(dispensadas);
  return { semBloco: c.semBloco.filter((x) => !fora.has(`p:${x.nome}`)), semLigacao: c.semLigacao.filter((x) => !fora.has(`${x.de}>${x.para}`)) };
}
/** O Desenho e a sequência contam a mesma história? Onde não contam, decide uma pessoa. */
function cartaoConfronto(q) {
  const s = sequenciaDe(q.id);
  if (!s || !SQ.mensagens(q.d).length) return '';
  const { semBloco, semLigacao } = confrontoDe(q.d, s.dispensadas);
  if (!semBloco.length && !semLigacao.length) return N().blocos.length ? '<p class="m">O Desenho e esta sequência dizem o mesmo.</p>' : '';
  const antes = (fn) => async () => { await largarSequencia(); await fn(); };
  const assim = (chave) => bt('Está certo assim', antes(() => mudar('sequencia_dispensar', { id: s.id, chave }, { calado: true })));
  const daParte = (parte, id) => { mexerSeq(q, { op: 'parte_mudar', parte, bloco: id }); return guardarSequencia(q); };
  const l1 = semLigacao.slice(0, 5).map((x) => `<div class="sq-dif"><p><b>${h(x.nomeDe)}</b> fala com <b>${h(x.nomePara)}</b> («${h(x.frase)}»). No Desenho ${x.aoContrario ? 'a seta vai ao contrário' : 'não estão ligados'}.</p><div class="fila junta">${bt('Juntar ao Desenho', antes(async () => { const r = await mudar('ligacao_trocar', { de: x.de, para: x.para, frase: x.frase, tipo: x.tipo }, { calado: true }); if (r.aviso) avisar(r.aviso); }), 's')}${assim(`${x.de}>${x.para}`)}</div></div>`);
  const l2 = semBloco.slice(0, 5).map((x) => `<div class="sq-dif"><p><b>${h(x.nome)}</b> não está no Desenho${x.igual ? ', mas há lá um bloco com este nome' : ''}.</p><div class="fila junta">${x.igual ? bt('É esse', () => daParte(x.parte, x.igual), 's') : bt('Criar no Desenho', antes(async () => { const r = await mudar('bloco_criar', { nome: x.nome, tipo: ['pessoa', 'externo'].includes(x.tipo) ? x.tipo : 'aplicacao', forma: { base: 'database', fila: 'messagebus', ecra: 'frontend' }[x.tipo] || undefined }, { calado: true, quieto: true }); await daParte(x.parte, r.id); desenhar(); }), 's')}${x.igual || !N().blocos.length ? '' : bt('É um que já lá está', () => janela(`Qual é «${x.nome}»?`, [{ id: 'b', nome: 'No Desenho', tipo: 'escolha', opcoes: N().blocos.filter((b) => b.tipo !== 'sistema').map((b) => [b.id, b.pai ? `${bloco(b.pai)?.nome}: ${b.nome}` : b.nome]) }], (v) => daParte(x.parte, v.b), { botao: 'É este' }))}${assim(`p:${x.nome}`)}</div></div>`);
  const n = semBloco.length + semLigacao.length;
  return cartao(`<h3>O Desenho ainda não mostra isto</h3><p class="m">${conta(n, 'diferença', 'diferenças')}. Um dos dois está errado: diga qual.</p>${[...l1, ...l2].join('')}`, 'laranja');
}
function porPalavras(q) {
  if (!SQ.mensagens(q.d).length) return '';
  const casos = SQ.caminhos(q.d);
  const copiar = async () => { await navigator.clipboard.writeText(SQ.mermaid(q.d)); avisar('Copiado, em Mermaid. O GitHub e o Claude desenham-no.'); };
  return `<details><summary>Por palavras, como o Claude a lê</summary><pre class="sq-pal">${h(SQ.palavras(q.d))}</pre>${bt('Copiar em Mermaid', copiar)}</details>${casos.length ? `<details><summary>${conta(casos.length, 'caso para provar', 'casos para provar')}</summary>${filas(casos.map((c) => h(SQ.caso(c))))}</details>` : ''}`;
}

// ---- o repositório -----------------------------------------------------------------------------
const ficheiroSeq = (s) => lista(foto()?.diagrams).find((d) => d.file === s.ficheiro);
const deTexto = (t) => { try { return SQ.deFicheiro(JSON.parse(t)); } catch { return null; } };
/** Onde está escrita, e se o que lá está ainda é isto. */
function noRepositorio(s) {
  if (!s.ficheiro) return { estado: 'so', diz: 'Só na plataforma' };
  const la = ficheiroSeq(s);
  if (S.d.pasta && la && deTexto(la.source) && SQ.impressao(deTexto(la.source)) !== s.escrita) return { estado: 'outro', diz: 'O ficheiro mudou no repositório' };
  if (S.d.pasta && !porLer('pasta') && foto()?.files && !lista(foto().files).some((f) => f.path === s.ficheiro)) return { estado: 'so', diz: 'O ficheiro já não está no repositório' };
  return SQ.impressao(s.desenho) === s.escrita ? { estado: 'igual', diz: 'No repositório' } : { estado: 'mudou', diz: 'Mudou depois de escrita no repositório' };
}
/** Escreve no ramo principal, como os outros documentos. O nome fica o mesmo enquanto ela viver. */
async function escreverSequencia(id) {
  await largarSequencia();
  if (!S.d.pasta) await ler('pasta');
  const s = sequenciaDe(id);
  const outras = new Set(N().sequencias.filter((x) => x.id !== id).map((x) => x.ficheiro));
  let path = s.ficheiro || SQ.ficheiroDe(s.titulo);
  const ha = (f) => outras.has(f) || (!s.ficheiro && lista(foto()?.files).some((x) => x.path === f));
  for (let i = 2; ha(path); i += 1) path = SQ.ficheiroDe(s.titulo).replace(/\.json$/, `-${i}.json`);
  const ja = lista(foto()?.files).some((x) => x.path === path) ? await lerFicheiro(path) : null;
  const conteudo = `${JSON.stringify(SQ.paraFicheiro(s.desenho, s.titulo, { ficheiros: Object.fromEntries(N().blocos.map((b) => [b.id, b.ficheiros])) }), null, 2)}\n`;
  if (ja?.content !== conteudo) await gravarFicheiro(path, conteudo, ja?.sha || '');
  await mudar('sequencia_escrita', { id, ficheiro: path }, { calado: true });
}
const trazerSequencia = (d) => async () => {
  const desenho = deTexto(d.source);
  if (!desenho) throw new Error('Este ficheiro não se consegue ler como sequência.');
  const r = await mudar('sequencia_guardar', { sub: S.sub, titulo: d.title, desenho, ficheiro: d.file }, { calado: true, quieto: true });
  await mudar('sequencia_escrita', { id: r.id, ficheiro: d.file }, { calado: true });
  return abrirSequencia(r.id);
};
const sequenciasDoRepo = () => { const ha = new Set(N().sequencias.map((s) => s.ficheiro)); return lista(foto()?.diagrams).filter((d) => d.format !== 'mermaid' && !ha.has(d.file) && /sequence|sequ[eê]ncia/i.test(`${d.kind} ${d.kindLabel}`)); };

// ---- a página -----------------------------------------------------------------------------------
async function abrirSequencia(id) {
  await largarSequencia();
  S.ecra = null;
  const s = sequenciaDe(id);
  if (s?.sub && S.sub && s.sub !== S.sub) await ir({ sub: s.sub });
  if (S.pag !== 'Desenho' || S.vista !== 'guiado') await ir({ pag: 'Desenho', vista: 'guiado' });
  Object.assign(S, { dq: 'seq', sq: id });
  window.history.replaceState(null, '', endereco());
  desenhar();
}
const novaSequencia = (jornada = '') => {
  const js = jornadasAqui().filter((j) => desenhoAgora(j).passos.length);
  janela('Nova sequência', [
    { id: 'titulo', nome: 'O que acontece?', obrigatorio: true, valor: N().jornadas.find((j) => j.id === jornada)?.titulo || '', ajuda: 'Uma acção, do princípio ao fim. Exemplo: marcar uma hora' },
    { id: 'comeca', nome: 'O que a faz começar?', ajuda: 'Exemplo: a cliente carrega em «Marcar»' },
    ...(js.length ? [{ id: 'jornada', nome: 'Começar de onde?', tipo: 'escolha', valor: jornada, opcoes: [['', 'De uma folha em branco'], ...js.map((j) => [j.id, `Da jornada «${curto(j.titulo, 60)}»`])] }] : []),
  ], async (v) => {
    await largarSequencia();
    const j = N().jornadas.find((x) => x.id === v.jornada);
    const r = await mudar('sequencia_guardar', { sub: S.sub, titulo: v.titulo, comeca: v.comeca, ...(j ? daJornada(j) : {}) }, { calado: true, quieto: true });
    return abrirSequencia(r.id);
  }, { botao: 'Desenhar' });
};
const daJornada = (j) => ({ jornada: j.id, jornadaEra: marcaJornada(j), desenho: SQ.deJornada(desenhoAgora(j), N().blocos.filter((b) => b.tipo !== 'sistema')) });
const deJornadaJa = (j) => async () => { await largarJornada(); await mudar('sequencia_guardar', { sub: j.sub, titulo: j.titulo, ...daJornada(j) }, { calado: true }); };

/** O quadro e o que está à volta dele. O mesmo no Desenho e nas Jornadas. */
function blocoSequencia(s) {
  prepararSequencia(s);
  const aprovada = s.estado === 'aprovada';
  const j = N().jornadas.find((x) => x.id === s.jornada);
  const velha = j && s.jornadaEra && s.jornadaEra !== marcaJornada(j);
  const repo = noRepositorio(s);
  const pedidas = s.tarefas.length;
  const aviso1 = velha ? cartao(`<h3>A jornada mudou depois desta sequência</h3><p>Veja se ainda contam a mesma história.</p><div class="fila">${bt('Fazer de novo a partir da jornada', () => confirmar('Fazer a sequência de novo?', 'O que desenhou aqui à mão perde-se: volta a nascer da jornada.', async () => { await largarSequencia(); await mudar('sequencia_guardar', { id: s.id, ...daJornada(j) }, { calado: true }); }, 'Fazer de novo'), 's')}${bt('Continua certa', () => mudar('sequencia_guardar', { id: s.id, jornadaEra: marcaJornada(j) }, { calado: true }))}</div>`, 'laranja') : '';
  const aviso2 = repo.estado === 'outro' ? cartao(`<h3>O ficheiro mudou no repositório</h3><p>Alguém, ou a IA, escreveu outra sequência em ${h(s.ficheiro)}. Qual está certa?</p><div class="fila">${bt('A do repositório', async () => { const desenho = deTexto(ficheiroSeq(s).source); await largarSequencia(); await mudar('sequencia_guardar', { id: s.id, desenho }, { calado: true, quieto: true }); await mudar('sequencia_escrita', { id: s.id, ficheiro: s.ficheiro }, { calado: true }); }, 's')}${bt('A que está aqui: escrever por cima', () => escreverSequencia(s.id), 's')}</div>`, 'laranja') : '';
  return `${aviso1}${aviso2}<section class="b mesa-c4 mesa-sq em-foco"><div class="fila entre"><div><h2>${h(s.titulo)}</h2><p class="m">${s.comeca ? `Começa quando ${h(s.comeca.charAt(0).toLowerCase() + s.comeca.slice(1))}. ` : ''}${aprovada ? 'Aprovada.' : 'Em rascunho.'}${ligada() ? ` ${h(repo.diz)}.` : ''}</p></div><span class="m" data-guardado role="status"></span></div>
<div data-sequencia></div>
<p class="dica" data-agora-seq></p>
<div class="fila">${aprovada ? bt('Pedir ao Claude', () => pedirDaSequencia(s.id), 'p') : bt('Está certa, aprovar', async () => { await largarSequencia(); await mudar('sequencia_aprovar', { id: s.id }); }, 'p')}${ligada() && ['so', 'mudou'].includes(repo.estado) ? bt('Guardar no repositório', () => escreverSequencia(s.id), 's') : ''}${bt('Mudar o nome', () => janela(s.titulo, [{ id: 'titulo', nome: 'O que acontece?', valor: s.titulo, obrigatorio: true }, { id: 'comeca', nome: 'O que a faz começar?', valor: s.comeca }], async (v) => { await largarSequencia(); await mudar('sequencia_guardar', { id: s.id, ...v }, { calado: true }); }))}${bt('Apagar', async () => { await largarSequencia(); mesaSeq = null; await mudar('sequencia_apagar', { id: s.id }); })}</div>
${pedidas ? `<div class="w">${linhaSimples(`${conta(pedidas, 'pedido saiu', 'pedidos saíram')} daqui`, 'Ver em Trabalho', () => ir({ pag: 'Trabalho' }))}</div>` : ''}
<div class="sq-pals" data-palavras></div></section><div data-confronto></div>`;
}
const trilhoDesenho = () => `<nav class="abas vai-barra" aria-label="O que desenhar">${[['neg', 'Negócio'], ['', 'Partes'], ['seq', 'Sequências']].map(([k, t]) => `<button type="button" class="t" aria-pressed="${(S.dq || '') === k}" ${faz(async () => { await largarQuadro(); await largarSequencia(); S.dq = k; window.history.replaceState(null, '', endereco()); desenhar(); })}>${t}${k === 'seq' && sequenciasAqui().length ? ` <small class="so-n">${sequenciasAqui().length}</small>` : ''}</button>`).join('')}</nav>`;
function sequenciasNoQuadro() {
  const l = sequenciasAqui();
  const s = l.find((x) => x.id === S.sq) || l[0];
  const repo = sequenciasDoRepo();
  const js = jornadasAqui().filter((j) => desenhoAgora(j).passos.length && !l.some((x) => x.jornada === j.id));
  const outras = repo.length ? cartao(`<h3>Já desenhadas no repositório</h3><div class="w">${repo.slice(0, 6).map((d) => linhaSimples(h(d.title), 'Trazer', trazerSequencia(d), d.file)).join('')}</div>`) : '';
  if (!s) return cartao(`<h2>Quem fala com quem, e por que ordem</h2><p>As partes dizem de que é feito. A sequência diz o que se passa quando corre: quem pede, quem responde, o que se repete, e o que acontece quando corre mal.</p><p class="m">Comece pela acção mais importante. Cada caminho que desenhar é um caso que o Claude tem de provar.</p><div class="fila">${bt('Desenhar a primeira', () => novaSequencia(), 'p')}${js.slice(0, 3).map((j) => bt(`Da jornada «${curto(j.titulo, 36)}»`, () => novaSequencia(j.id), 's')).join('')}</div>`) + outras;
  return `<nav class="abas vai-barra" aria-label="Sequência">${l.map((x) => `<button type="button" class="t" aria-pressed="${x === s}" title="${h(x.titulo)}" ${faz(async () => { await largarSequencia(); S.sq = x.id; desenhar(); })}>${h(curto(x.titulo, 34))}</button>`).join('')}<button type="button" class="t" ${faz(() => novaSequencia())}>+ Nova sequência</button></nav>${blocoSequencia(s)}${outras}`;
}
/** Dentro de uma jornada: os passos, ou a mesma história com ciclos e escolhas. */
function sequenciaDaJornada(j) {
  const s = N().sequencias.find((x) => x.jornada === j.id);
  if (s) return blocoSequencia(s);
  const d = desenhoAgora(j);
  return cartao(`<h2>${h(j.titulo)}, em sequência</h2><p>A mesma história, com quem fala com quem. Aqui cabem as voltas («repete até haver hora»), as escolhas, o que acontece ao mesmo tempo e o que corre mal.</p>${d.passos.length ? `<p class="m">Nasce dos ${d.passos.length} passos que já desenhou. Depois muda-se à vontade: a jornada fica como está.</p>${bt('Fazer a partir dos passos', deJornadaJa(j), 'p')}` : '<p class="m">Desenhe primeiro os passos desta pessoa.</p>'}`);
}
const separadorSequencias = () => comTexto('Quem fala com quem, por ordem. O mesmo desenho aparece no Desenho e nas Jornadas.', [ac('Nova sequência', () => novaSequencia()), ...(N().sequencias.length ? [] : [ac('Pedir documentos em falta', () => pedirDocumentos())])], linhas([
  ...sequenciasAqui().map((s) => { const c = confrontoDe(s.desenho, s.dispensadas); const n = c.semBloco.length + c.semLigacao.length; return { id: s.id, nome: s.titulo, desc: `${conta(s.desenho.partes.length, 'parte', 'partes')}, ${conta(SQ.mensagens(s.desenho).length, 'mensagem', 'mensagens')}. ${noRepositorio(s).diz}.${n ? ` ${conta(n, 'diferença', 'diferenças')} com o Desenho.` : ''}`, estado: s.estado === 'aprovada' ? 'Aprovada' : 'Rascunho', sub: s.sub, accoes: [ac('Abrir', () => abrirSequencia(s.id)), ac('Pedir ao Claude', () => pedirDaSequencia(s.id))] }; }),
  ...sequenciasDoRepo().map((d) => ({ id: d.file, nome: d.title, desc: d.file, estado: 'Só no repositório', accoes: [ac('Trazer', trazerSequencia(d)), ac('Abrir o ficheiro', () => abrirFicheiro(d.file, d.title))] })),
], 'Ainda não há nenhuma. Comece pela acção mais importante do projecto.'));
