/**
 * Nova plataforma, Caderno: os gestos. Arrastar um cartão para uma zona, deslizar o de cima do baralho,
 * puxar um número, mudar um passo de raia, tirar uma seta de um estado. Nenhum gesto é o único caminho: o
 * mesmo faz-se com um toque no cartão, ou com o teclado.
 *
 * Num ecrã de tocar, arrastar começa por ficar com o dedo parado um instante: assim, passar o dedo pela página
 * continua a deslizar a página. O baralho é a excepção, porque ali deslizar é a resposta.
 */
/* eslint-disable no-unused-vars, no-undef */
let mao = null;
let semClique = 0;
const PARADO = 260;
/** O clique que o browser manda no fim de um gesto não é um toque. */
window.addEventListener('click', (ev) => { if (Date.now() < semClique) { ev.stopPropagation(); ev.preventDefault(); } semClique = 0; }, true);

const meio = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
document.addEventListener('pointerdown', (ev) => {
  const t = ev.target;
  if (mao || ev.button || !t.closest?.('.cd') || t.closest('input,select,summary,[data-notar]')) return;
  // Um dedo que começa em cima de um campo por abrir também desliza o cartão.
  if (t.closest('textarea') && (ev.pointerType !== 'touch' || !t.closest('[data-baralho] .carta') || document.activeElement === t)) return;
  const eq = !ehCliente();
  const base = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, toque: ev.pointerType === 'touch', cx: t.closest('[data-cx]')?.dataset.cx || '' };
  const papel = t.closest('[data-papel]');
  if (papel) return pegarPapel(ev, papel, base);
  const num = t.closest('[data-num]');
  if (num) { mao = { ...base, tipo: 'num', el: num }; return; }
  const carta = t.closest('[data-baralho] .carta');
  if (carta && !t.closest('button')) { mao = { ...base, tipo: 'carta', el: carta, topo: window.scrollY }; return; }
  const no = eq && t.closest('[data-vivo] [data-no]');
  const ent = eq && t.closest('[data-fases] [data-ent]');
  const linha1 = t.closest('[data-ordem] > li');
  const passo = eq && !t.closest('.cd-entre') && t.closest('[data-percurso] .ct:not(.aberto)');
  const cx = t.closest('[data-zonas] .ct:not(.aberto),[data-fases] .ct:not(.aberto),.zona-sai > [data-cx]');
  const [tipo, el] = no ? ['no', no] : ent && !t.closest('.cd-ops') ? ['ent', ent] : linha1 ? ['ordem', linha1] : passo ? ['passo', passo] : cx ? ['cx', cx] : [];
  if (!tipo) return;
  mao = { ...base, tipo, el };
  if (base.toque) mao.relogio = setTimeout(() => { if (mao && !mao.anda) comecarMao(); }, PARADO);
});
// Sem isto, o browser desliza a página por baixo do que se está a arrastar.
document.addEventListener('touchmove', (ev) => { if (mao?.anda && ev.cancelable) ev.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', (ev) => { if (mao?.toque && ev.target.closest?.('.cd')) ev.preventDefault(); });

function comecarMao() {
  mao.anda = true;
  document.body.classList.add('a-levar');
  if (['cx', 'ent', 'passo'].includes(mao.tipo)) {
    const r = mao.el.getBoundingClientRect();
    const casa = document.createElement('div');
    casa.className = 'cd cd-mao';
    casa.append(mao.el.cloneNode(true));
    Object.assign(casa.style, { width: `${Math.min(r.width, 380)}px`, left: `${r.left}px`, top: `${r.top}px` });
    document.body.append(casa);
    Object.assign(mao, { casa, dx: mao.x - r.left, dy: mao.y - r.top });
    mao.el.classList.add('levado');
    navigator.vibrate?.(12);
  }
  if (mao.tipo === 'num') { const c = caixaDe(mao.cx); const e = KD.escala(c); mao.escala = e; mao.de = e.de(KD.escolhas(c)[0] || c.plano[0] || c.opcoes[0] || ''); }
  if (mao.tipo === 'ordem') mao.el.classList.add('levado');
  if (mao.tipo === 'no') { const svg = mao.el.ownerSVGElement; const l = document.createElementNS('http://www.w3.org/2000/svg', 'path'); l.setAttribute('class', 'fio puxado'); svg.append(l); mao.linha = l; mao.svg = svg; }
}
/** O cartão antes do qual se larga: o primeiro cujo meio está abaixo do dedo. */
const antesDe = (zona, y, eu) => [...zona.querySelectorAll('.ct[data-cx]')].find((x) => x.dataset.cx !== eu && meio(x.getBoundingClientRect()).y > y)?.dataset.cx || '';
function limparAlvo() { for (const x of document.querySelectorAll('.alvo,.antes-daqui')) x.classList.remove('alvo', 'antes-daqui'); }
function apontar(ev) {
  limparAlvo();
  const por = document.elementFromPoint(ev.clientX, ev.clientY);
  mao.alvo = null;
  if (mao.tipo === 'cx') {
    const z = por?.closest('[data-zona]');
    if (!z) return;
    const antes = z.classList.contains('zona-sai') ? '' : antesDe(z, ev.clientY, mao.cx);
    mao.alvo = { zona: z.dataset.zona, antes };
    z.classList.add('alvo');
    if (antes) z.querySelector(`[data-cx="${CSS.escape(antes)}"]`)?.classList.add('antes-daqui');
  } else if (mao.tipo === 'ent') {
    const z = por?.closest('[data-fase]');
    if (!z || z.dataset.fase === mao.cx) return;
    mao.alvo = { fase: z.dataset.fase };
    z.classList.add('alvo');
  } else if (mao.tipo === 'passo') {
    const sai = por?.closest('.zona-sai');
    if (sai) { mao.alvo = { sai: true }; sai.classList.add('alvo'); return; }
    const g = por?.closest('[data-percurso]');
    if (!g) return;
    const raias = [...g.querySelectorAll('[data-raia]')];
    const raia = raias.find((x) => { const r = x.getBoundingClientRect(); return ev.clientY <= r.bottom + 6; }) || raias.at(-1);
    const seguinte = [...g.querySelectorAll('.ct[data-cx]')].map((x) => [x, meio(x.getBoundingClientRect()).x]).filter(([x]) => x.dataset.cx !== mao.cx).sort((a, b) => a[1] - b[1]).find(([, x]) => x > ev.clientX)?.[0];
    mao.alvo = { quem: raia.dataset.raia, antes: seguinte?.dataset.cx || '', grupo: g.dataset.percurso };
    raia.classList.add('alvo');
    raia.nextElementSibling?.classList.add('alvo');
    seguinte?.classList.add('antes-daqui');
  }
}
window.addEventListener('pointermove', (ev) => {
  if (!mao || ev.pointerId !== mao.id) return;
  const [dx, dy] = [ev.clientX - mao.x, ev.clientY - mao.y];
  if (['risco', 'solta', 'vazio'].includes(mao.tipo)) { moverPapel(ev, dx, dy); return; }
  if (!mao.anda) {
    if (Math.hypot(dx, dy) < 7) return;
    if (mao.tipo === 'num') { if (Math.abs(dy) > Math.abs(dx)) { mao = null; return; } } else if (mao.tipo === 'carta') {
      // Para cima, ou para baixo com a página já descida, é a página que anda. O resto é a resposta.
      const c = caixaDe(mao.cx);
      const g = KD.gestos(c.folha);
      mao.modo = Math.abs(dx) > Math.abs(dy) ? 'lado' : dy > 0 && window.scrollY <= 2 && g.baixo ? 'baixo' : 'pagina';
      mao.gestos = g;
    } else if (mao.toque) { clearTimeout(mao.relogio); mao = null; return; }
    comecarMao();
  }
  if (mao.tipo === 'num') {
    const e = mao.escala;
    const passos = Math.round(dx / (e.numerica ? Math.max(6, 220 / ((e.max - e.min) / e.passo)) : 60));
    mao.valor = e.para(Math.max(e.min, Math.min(e.max, mao.de + passos * e.passo)));
    if (mao.valor) mao.el.textContent = mao.valor;
  } else if (mao.tipo === 'carta') {
    if (mao.modo === 'pagina') { window.scrollTo(0, mao.topo - dy); return; }
    const x = mao.modo === 'lado' ? dx : dx * 0.25;
    const y = mao.modo === 'lado' ? dy * 0.2 : Math.max(0, dy);
    mao.el.style.transform = `translate(${x}px,${y}px) rotate(${x / 26}deg)`;
    mao.lado = mao.modo === 'baixo' ? (dy > 90 ? 'baixo' : '') : dx > 84 && mao.gestos.direita ? 'direita' : dx < -84 && mao.gestos.esquerda ? 'esquerda' : '';
    for (const b of document.querySelectorAll('.dirs .dir')) b.classList.toggle('aceso', Boolean(mao.lado) && b.classList.contains(mao.lado));
  } else if (mao.tipo === 'ordem') {
    const l = [...mao.el.parentElement.children];
    const outro = l.find((x) => x !== mao.el && Math.abs(meio(x.getBoundingClientRect()).y - ev.clientY) < x.offsetHeight / 2);
    if (outro) { if (l.indexOf(outro) > l.indexOf(mao.el)) outro.after(mao.el); else outro.before(mao.el); [...mao.el.parentElement.children].forEach((x, i) => { x.firstElementChild.textContent = i + 1; }); }
  } else if (mao.tipo === 'no') {
    const p = noSvg(mao.svg, ev);
    const b = mao.el.querySelector('rect');
    mao.linha.setAttribute('d', `M${Number(b.getAttribute('x')) + Number(b.getAttribute('width')) / 2} ${Number(b.getAttribute('y')) + Number(b.getAttribute('height')) / 2}L${p.x} ${p.y}`);
    limparAlvo();
    const sobre = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-no]');
    if (sobre && sobre !== mao.el) sobre.classList.add('alvo');
    mao.sobre = sobre && sobre !== mao.el ? sobre.dataset.no : '';
    mao.longe = !sobre;
  } else {
    mao.casa.style.transform = `translate(${dx}px,${dy}px) rotate(1deg)`;
    apontar(ev);
    // Perto da borda do ecrã, a página anda com o cartão.
    const passa = ev.clientY < 70 ? -14 : ev.clientY > window.innerHeight - 70 ? 14 : 0;
    if (passa) window.scrollBy(0, passa);
    const rolo = mao.tipo === 'passo' && mao.el.closest('.cd-rolo');
    if (rolo) { const r = rolo.getBoundingClientRect(); if (ev.clientX > r.right - 50) rolo.scrollLeft += 14; if (ev.clientX < r.left + 150) rolo.scrollLeft -= 14; }
  }
});
const noSvg = (svg, ev) => { const p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
/** Tira do ecrã o que o gesto lá pôs, aconteça o que acontecer. */
function arrumarMao(m) {
  clearTimeout(m.relogio);
  document.body.classList.remove('a-levar');
  m.casa?.remove();
  m.linha?.remove();
  m.el?.classList?.remove('levado');
  limparAlvo();
}
function largarMao(ev, cancelar = false) {
  if (!mao || (ev?.pointerId !== undefined && ev.pointerId !== mao.id)) return;
  const m = mao;
  mao = null;
  if (['risco', 'solta', 'vazio'].includes(m.tipo)) { largarPapel(m, cancelar); return; }
  arrumarMao(m);
  if (!m.anda) return;
  semClique = Date.now() + 80;
  if (cancelar) { pintarFolha(); return; }
  correr(() => {
    if (m.tipo === 'num') { if (m.valor) porValor(m.cx, m.valor); else pintarFolha(); }
    if (m.tipo === 'carta' && m.modo !== 'pagina') { if (m.lado) deslizar(m.lado); else { m.el.style.transition = 'transform .2s'; m.el.style.transform = ''; } }
    if (m.tipo === 'cx' && m.alvo) porNaZona(m.cx, m.alvo.zona, m.alvo.antes);
    if (m.tipo === 'ordem') guardarOrdem([...m.el.parentElement.children].map((x) => x.dataset.cx));
    if (m.tipo === 'passo' && m.alvo) { if (m.alvo.sai) marcarCaixa(m.cx, { marca: 'sai' }); else mexerCaixa(m.cx, { quem: m.alvo.quem === 'Quem?' ? '' : m.alvo.quem, grupo: m.alvo.grupo }, m.alvo.antes); }
    if (m.tipo === 'ent' && m.alvo) passarEntrega(m.cx, m.alvo.fase, m.el.dataset.ent);
    if (m.tipo === 'no') { if (m.sobre) juntarSeta(m.cx, m.el.dataset.no, m.sobre); else if (m.longe) juntarEstado(m.cx, m.el.dataset.no); }
  });
}
window.addEventListener('pointerup', (ev) => largarMao(ev));
window.addEventListener('pointercancel', (ev) => largarMao(ev, true));
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && mao?.anda) { largarMao(null, true); return; }
  const t = ev.target;
  if (ev.isComposing || !t.matches) return;
  if (['Enter', ' '].includes(ev.key) && t.matches('.cd [role=button][data-cd]')) { ev.preventDefault(); t.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); return; }
  const seta = { ArrowRight: 'direita', ArrowLeft: 'esquerda', ArrowDown: 'baixo', ArrowUp: 'cima' }[ev.key];
  if (!seta || ev.metaKey || ev.ctrlKey || ev.altKey || t.matches('textarea,input,select') || document.getElementById('janela')?.open) return;
  // Na lista por ordem, as setas mudam a linha de sítio.
  const li = t.closest('[data-ordem] > li');
  if (li) {
    const l = [...li.parentElement.children].map((x) => x.dataset.cx);
    const [i, j] = [l.indexOf(li.dataset.cx), l.indexOf(li.dataset.cx) + (seta === 'cima' ? -1 : seta === 'baixo' ? 1 : 0)];
    if (i === j || !l[j]) return;
    ev.preventDefault();
    [l[i], l[j]] = [l[j], l[i]];
    guardarOrdem(l);
    document.querySelector(`[data-ordem] > [data-cx="${CSS.escape(li.dataset.cx)}"]`)?.focus();
    return;
  }
  // Num cartão fechado, para os lados muda de zona.
  const cx = t.closest('[data-zonas] .ct');
  if (cx && ['direita', 'esquerda'].includes(seta)) {
    const c = caixaDe(cx.dataset.cx);
    const zs = [...zonasDe(KD.folha(c.folha)), ...(saiDe(KD.folha(c.folha)) ? [saiDe(KD.folha(c.folha))] : [])];
    const z = zs[zs.findIndex((x) => x.tem(c)) + (seta === 'direita' ? 1 : -1)];
    if (!z || (ehCliente() && z.k.startsWith('tipo:'))) return;
    ev.preventDefault();
    porNaZona(c.id, z.k);
    document.querySelector(`[data-cx="${CSS.escape(c.id)}"] [data-cd]`)?.focus();
    return;
  }
  if (document.querySelector('[data-baralho]') && KD.gestos(folhaAgora().id)[seta] && (t === document.body || t.closest('.cd'))) { ev.preventDefault(); correr(() => deslizar(seta)); }
});

// ---- a escala de um número, e a régua dos prazos -----------------------------------------------------
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (el.matches?.('.cd [data-escala]')) { const cx = el.closest('[data-cx]'); const v = KD.escala(caixaDe(cx.dataset.cx)).para(Number(el.value)); cx.querySelector('[data-num]').textContent = v; el.setAttribute('aria-valuetext', v); }
  if (el.matches?.('.cd [data-prazo]')) el.nextElementSibling.textContent = prazoDe(el);
});
const prazoDe = (el) => { const x = caixaDe(el.closest('[data-cx]').dataset.cx); const { fixas } = KD.folha('guarda'); return [...fixas, ...x.opcoes.filter((o) => !fixas.includes(o))][Number(el.value)]; };
document.addEventListener('change', (ev) => {
  const el = ev.target;
  if (el.matches?.('.cd [data-escala]')) { const { cx } = el.closest('[data-cx]').dataset; porValor(cx, KD.escala(caixaDe(cx)).para(Number(el.value))); }
  if (el.matches?.('.cd [data-prazo]')) marcarCaixa(el.closest('[data-cx]').dataset.cx, { escolha: [prazoDe(el)], outro: '' });
});
// Tocar na régua no sítio onde o botão já está também é responder: aí o browser não diz que mudou.
document.addEventListener('pointerup', (ev) => { const el = ev.target; if (el.matches?.('.cd .por [data-prazo]')) setTimeout(() => { if (el.isConnected && !KD.decidida(caixaDe(el.closest('[data-cx]').dataset.cx))) marcarCaixa(el.closest('[data-cx]').dataset.cx, { escolha: [prazoDe(el)], outro: '' }); }, 0); });

// ---- escrever em cima do desenho ---------------------------------------------------------------------------
/** Um campo por cima de uma caixa ou de uma seta. «Enter» ou sair guarda; «Esc» deixa como estava. */
function escreverSobre(no, valor, guardar, accoesDele = []) {
  const casa = no.closest('.cd-desenho');
  casa.querySelector('.sobre')?.remove();
  const [r, c] = [no.getBoundingClientRect(), casa.getBoundingClientRect()];
  const larg = Math.max(r.width + 16, 170);
  const el = document.createElement('div');
  el.className = 'sobre';
  Object.assign(el.style, { left: `${Math.max(4, r.left - c.left + casa.scrollLeft + r.width / 2 - larg / 2)}px`, top: `${r.top - c.top + casa.scrollTop - 6}px`, width: `${larg}px` });
  el.innerHTML = `<textarea rows="1" aria-label="Escrever no desenho">${h(valor)}</textarea><div class="cd-ops">${accoesDele.map(([t], i) => `<button type="button" class="cd-op" data-i="${i}">${h(t)}</button>`).join('')}</div>`;
  casa.append(el);
  const t = el.querySelector('textarea');
  let feito = false;
  const fim = (v) => { if (feito) return; feito = true; el.remove(); if (v !== null && v.trim() && v.trim() !== valor) correr(() => guardar(v.trim())); };
  const crescer1 = () => { t.style.height = '0px'; t.style.height = `${t.scrollHeight + 2}px`; };
  t.oninput = crescer1;
  crescer1();
  t.onkeydown = (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); fim(t.value); } if (ev.key === 'Escape') { ev.stopPropagation(); fim(null); } };
  t.onblur = () => setTimeout(() => fim(t.value), 120);
  el.onpointerdown = (ev) => { if (ev.target.matches('button')) ev.preventDefault(); };
  el.onclick = (ev) => { const i = ev.target.dataset?.i; if (i === undefined) return; const v = t.value.trim(); feito = true; el.remove(); correr(() => accoesDele[i][1](v && v !== valor ? v : '')); };
  t.focus();
  t.select();
}
const setasDe = (id) => caixaDe(id).passos.map((p) => ({ ...p }));
const nomeLivre = (l) => { const n = ES.nomesDe(l); let i = 1; while (n.includes(`Estado novo${i > 1 ? ` ${i}` : ''}`)) i += 1; return `Estado novo${i > 1 ? ` ${i}` : ''}`; };
const guardarPassos = (id, passos) => mexerCaixa(id, { passos });
const noDe = (id, nome) => document.querySelector(`[data-cx="${CSS.escape(id)}"] [data-no="${CSS.escape(nome)}"]`);
const setaDe = (id, i) => document.querySelector(`[data-cx="${CSS.escape(id)}"] [data-seta="${i}"]`);
function juntarSeta(id, de, para) {
  const l = setasDe(id);
  let i = l.findIndex((p) => p.de === de && p.para === para);
  if (i < 0) { l.push({ de, para, quando: '' }); i = l.length - 1; guardarPassos(id, l); }
  mexerSeta(id, i);
}
function juntarEstado(id, de) { const l = setasDe(id); const n = nomeLivre(l); l.push({ de, para: n, quando: '' }); guardarPassos(id, l); mexerNo(id, n); }
function mexerNo(id, nome) {
  const no = noDe(id, nome);
  if (!no) return;
  const mudar1 = (l, novo) => { if (novo !== nome && ES.nomesDe(l).includes(novo)) throw new Error(`Já há uma caixa com o nome «${novo}».`); return l.map((p) => ({ ...p, de: p.de === nome ? novo : p.de, para: p.para === nome ? novo : p.para })); };
  const tirar = () => {
    const l = setasDe(id);
    const [ent, sai] = [l.filter((p) => p.para === nome), l.filter((p) => p.de === nome)];
    const resto = l.filter((p) => p.de !== nome && p.para !== nome);
    // O caminho não se parte: quem vinha antes passa a ligar a quem vinha depois.
    if (ent.length === 1 && sai.length && ent[0].de !== sai[0].para && !resto.some((p) => p.de === ent[0].de && p.para === sai[0].para)) resto.splice(l.indexOf(ent[0]), 0, { de: ent[0].de, para: sai[0].para, quando: ent[0].quando });
    if (!resto.length) throw new Error('Um desenho precisa de pelo menos duas caixas. Para o tirar, apague-o em «Escrever as linhas».');
    guardarPassos(id, resto);
  };
  escreverSobre(no, nome, (v) => guardarPassos(id, mudar1(setasDe(id), v)), [['+ A seguir', (v) => { if (v) guardarPassos(id, mudar1(setasDe(id), v)); juntarEstado(id, v || nome); }], ['Tirar', tirar]]);
}
function mexerSeta(id, i) {
  const no = setaDe(id, i);
  const p = caixaDe(id).passos[i];
  if (!no || !p) return;
  const dizer = (v) => { const l = setasDe(id); l[i].quando = v; guardarPassos(id, l); };
  escreverSobre(no, p.quando, dizer, [['+ Pelo meio', (v) => { const l = setasDe(id); const n = nomeLivre(l); l.splice(i, 1, { de: p.de, para: n, quando: v || p.quando }, { de: n, para: p.para, quando: '' }); guardarPassos(id, l); mexerNo(id, n); }], ['Tirar a seta', () => { const l = setasDe(id); if (l.length === 1) throw new Error('É a única seta deste desenho.'); l.splice(i, 1); guardarPassos(id, l); }]]);
}

// ---- a folha livre: notas que se arrastam, uma caneta, e escrever onde se toca ----------------------------------
function pegarPapel(ev, papel, base) {
  const r = papel.getBoundingClientRect();
  if (CD.caneta && !veioCliente()) { ev.preventDefault(); mao = { ...base, tipo: 'risco', risco: [Math.round(ev.clientX - r.left), Math.round(ev.clientY - r.top)], papel }; return; }
  const s = ev.target.closest('[data-solta]');
  if (s && !base.toque && !veioCliente()) { mao = { ...base, tipo: 'solta', el: s, papel, l: s.offsetLeft, t: s.offsetTop }; return; }
  if (!s && !ev.target.closest('button')) mao = { ...base, tipo: 'vazio', papel };
}
function moverPapel(ev, dx, dy) {
  const r = mao.papel.getBoundingClientRect();
  if (mao.tipo === 'risco') {
    const [x, y] = [Math.round(ev.clientX - r.left), Math.round(ev.clientY - r.top)];
    const n = mao.risco.length;
    if (Math.hypot(x - mao.risco[n - 2], y - mao.risco[n - 1]) > 4 && n < 780) { mao.risco.push(x, y); mao.papel.querySelector('[data-risco]').setAttribute('points', pontosDe(mao.risco)); }
    return;
  }
  if (!mao.anda && Math.hypot(dx, dy) < 6) return;
  mao.anda = true;
  if (mao.tipo !== 'solta') return;
  mao.el.style.left = `${Math.max(0, Math.min(92, ((mao.l + dx) / r.width) * 100))}%`;
  mao.el.style.top = `${Math.max(0, mao.t + dy)}px`;
}
function largarPapel(m, cancelar) {
  if (cancelar) return;
  if (m.risco?.length >= 4) correr(async () => { await gravarCad('caderno_riscar', { risco: m.risco }); desenhar(); });
  if (m.tipo === 'solta' && m.anda) { semClique = Date.now() + 80; correr(() => gravarCad('caderno_nota', { id: m.el.dataset.solta, x: parseFloat(m.el.style.left), y: Math.round(parseFloat(m.el.style.top)) })); }
  if (m.tipo === 'vazio' && !m.anda) {
    if (CD.nota === 'livre' && document.querySelector('[data-nota]')?.value.trim()) return;
    const r = m.papel.getBoundingClientRect();
    CD.nota = 'livre';
    CD.sitio = { x: Math.max(0, Math.min(76, Math.round(((m.x - r.left) / r.width) * 100))), y: Math.max(0, Math.round(m.y - r.top - 14)) };
    desenhar();
    document.querySelector('[data-nota]')?.focus();
  }
}
const pontosDe = (r) => { let s = ''; for (let i = 0; i < r.length; i += 2) s += `${r[i]},${r[i + 1]} `; return s; };
