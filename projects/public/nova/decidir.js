/**
 * Nova plataforma, Caderno: as decisões por tomar, folha a folha, sozinho ou com o cliente à frente. O modelo
 * está em caderno.js, a forma de cada folha em folhas-caderno.js, os gestos em maos-caderno.js, e o que uma
 * decisão faz ao projecto em lib/nova-caderno.js. Aqui está a página, e o que se guarda.
 *
 * Decidir vê-se logo e guarda-se atrás: duas pessoas podem marcar o mesmo caderno ao mesmo tempo, cada uma no
 * seu aparelho. Escrever no caderno não muda o projecto: isso é «Passar para o projecto», que se lê antes.
 */
/* eslint-disable no-unused-vars, no-undef */
const KD = window.Caderno;
const CD = { f: '', nota: '', caneta: false, relogio: 0, aCaminho: [], porGuardar: null, aberta: '', carta: '', ent: '', ultima: null, corrente: null, ultimoQuem: '', assim: 0, ia: false, zonas: new Set() };
const veioCliente = () => Boolean(N().cliente);
const comCliente = () => S.reuniao || ehCliente();
const subDoCaderno = () => (S.cadCliente ? S.cadCliente.sub : S.sub);
const oCaderno = () => N().cadernos?.[subDoCaderno()] || null;
const folhaAgora = () => KD.folha(CD.f) || KD.folha('pagina');
const caixaDe = (id) => oCaderno()?.caixas.find((x) => x.id === id);
const COR_QUEM = (c, quem) => { const i = lista(c.personas).findIndex((p) => p.toLowerCase() === String(quem || '').toLowerCase()); return i < 0 ? '' : `cor${(i % 6) + 1}`; };
/** O cliente não tem folhas vazias, nem o que é trabalho da equipa. */
const folhasVisiveis = () => { const c = oCaderno(); return KD.FOLHAS.filter((f) => f.resumo || f.livre || !comCliente() || KD.daFolha(c, f.id).length); };

// ---- guardar ----------------------------------------------------------------------------------
let filaCad = Promise.resolve();
const porAntesCad = (c, x, antes) => { const resto = c.caixas.filter((y) => y !== x); const i = resto.findIndex((y) => y.id === antes); if (i >= 0) resto.splice(i, 0, x); else resto.splice(resto.map((y) => y.folha === x.folha && y.grupo === x.grupo).lastIndexOf(true) + 1 || resto.length, 0, x); c.caixas = resto; };
/** O que já se fez neste aparelho, por cima do que o servidor devolveu. */
function porCimaCad(y) {
  for (const { id, antes, varias, folha, ...muda } of y.varias || [y]) { const x = caixaDe(id); if (!x) continue; Object.assign(x, muda); if (antes !== undefined) porAntesCad(oCaderno(), x, antes); }
}
/** Uma resposta, uma nota, ou o que se mudou numa caixa. Se não ficar guardado, a página volta ao que lá está. */
function gravarCad(op, args) {
  const pid = S.pid;
  const sub = subDoCaderno();
  const cliente = veioCliente();
  const conta1 = op === 'caderno_marcar' || (op === 'caderno_caixa' && args.id);
  if (conta1) CD.aCaminho.push(args);
  const r = filaCad.then(async () => {
    const x = await api(cliente ? `${Q()}/nova/cliente` : `${Q()}/nova`, { method: 'POST', body: { op: cliente ? `${op}_cliente` : op, args: { sub, ...args } } });
    if (S.pid === pid) S.d.nova = x.nova;
    return x;
  }).finally(() => {
    // A resposta a um toque não apaga os toques que vieram depois dele, e que ainda vão a caminho.
    CD.aCaminho = CD.aCaminho.filter((y) => y !== args);
    for (const y of [...CD.aCaminho, ...(CD.porGuardar ? [{ id: CD.porGuardar.id, [CD.porGuardar.k]: CD.porGuardar.v }] : [])]) porCimaCad(y);
  });
  filaCad = r.catch(() => null);
  return r.catch(async (e) => { esquecer('nova'); await ler('nova'); desenhar(); throw e; });
}
const meuNome = () => ({ por: S.user?.name || '', cliente: veioCliente() });
function marcarCaixa(id, muda) {
  if (!caixaDe(id)) return;
  Object.assign(caixaDe(id), muda, meuNome());
  pintarFolha();
  correr(() => gravarCad('caderno_marcar', { id, ...muda }));
}
/** Várias de uma vez: um só gesto, e uma só gravação. */
function marcarVarias(varias) {
  if (!varias.length) return;
  for (const { id, ...muda } of varias) Object.assign(caixaDe(id), muda, meuNome());
  pintarFolha();
  correr(() => gravarCad('caderno_marcar', { varias }));
}
/** Mudar a própria caixa (só a equipa). `antes`: a que fica a seguir a ela; vazio, vai para o fim. */
function mexerCaixa(id, muda, antes) {
  if (ehCliente() || !caixaDe(id)) return;
  const args = { id, ...muda, ...(antes === undefined ? {} : { antes }) };
  porCimaCad(args);
  pintarFolha();
  correr(() => gravarCad('caderno_caixa', args));
}
async function novaCaixa(folha, titulo, mais = {}, muda = null) {
  const { antes, ...campos } = mais;
  const p = folha === 'acessos' ? { ve: Object.fromEntries(KD.pessoasDe(oCaderno()).map((x) => [x, 'nao'])) } : {};
  const r = await gravarCad('caderno_caixa', { folha, titulo, ...p, ...campos, ...(antes === undefined ? {} : { antes }) });
  if (muda) marcarCaixa(r.id, muda); else pintarFolha();
  return r.id;
}

// ---- decidir ------------------------------------------------------------------------------------
const lembrarCad = (c) => { CD.ultima = { id: c.id, marca: c.marca, tipo: c.tipo, resposta: c.resposta }; };
function porNaZona(id, zona, antes) {
  const c = caixaDe(id);
  const [que, v] = [zona.slice(0, zona.indexOf(':')), zona.slice(zona.indexOf(':') + 1)];
  if (que === 'tipo') {
    if (ehCliente()) return;
    if (c.tipo !== v || antes) mexerCaixa(id, { tipo: v }, antes || undefined);
    if (!c.marca || c.marca === 'sai') marcarCaixa(id, { marca: 'fica' });
    return;
  }
  const muda = c.marca !== v;
  if (muda) marcarCaixa(id, { marca: v });
  if (antes && antes !== id && !ehCliente()) mexerCaixa(id, {}, antes);
}
/** O cartão de cima vai para um lado: vê-se sair, e aparece o seguinte. */
function deslizar(lado) {
  const el = document.querySelector('[data-baralho] .carta');
  const c = el && caixaDe(el.dataset.cx);
  const r = c && KD.gestos(c.folha)[lado];
  if (!r) return;
  guardarEscrita();
  const depois = () => { lembrarCad(c); CD.carta = ''; CD.nota = ''; marcarCaixa(c.id, { marca: r[0] }); };
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) { depois(); return; }
  el.style.transition = 'transform .2s ease-in,opacity .2s';
  el.style.transform = lado === 'baixo' ? 'translate(0,60vh)' : `translate(${lado === 'direita' ? 110 : -110}%,0) rotate(${lado === 'direita' ? 12 : -12}deg)`;
  el.style.opacity = '0';
  setTimeout(depois, 190);
}
const porValor = (id, v) => marcarCaixa(id, { escolha: [v], outro: '' });
const guardarOrdem = (ids) => marcarVarias(ids.map((id, i) => ({ id, escolha: [String(i + 1)] })));
function passarEntrega(de, para, texto) {
  const c = oCaderno();
  const [x, y] = [caixaDe(de), caixaDe(para)];
  if (x.opcoes.length === 1) throw new Error('A fase ficava sem nada para entregar. Tire a fase, em vez disso.');
  CD.ent = '';
  x.opcoes = x.opcoes.filter((o) => o !== texto);
  x.escolha = x.escolha.filter((o) => o !== texto);
  y.opcoes = [...y.opcoes, texto];
  if (y.escolha.length) y.escolha = [...y.escolha, texto];
  pintarFolha();
  correr(async () => { await gravarCad('caderno_entrega', { de, para, texto }); pintarFolha(); });
}

// ---- desenhar outra vez só a folha ----------------------------------------------------------------
/** A folha volta a desenhar-se, e o que mudou de sítio vê-se ir para lá. */
function pintarFolha() {
  const casa = document.querySelector('[data-corpo]');
  const c = oCaderno();
  if (!casa || !c) return;
  const onde = new Map([...casa.querySelectorAll('article[data-cx]')].map((x) => [x.dataset.cx, x.getBoundingClientRect()]));
  const a = casa.contains(document.activeElement) ? document.activeElement : null;
  const chaveDe = (el) => ['cd', 'cdv', 'ed', 'nova', 'entrega', 'escala', 'prazo'].filter((k) => el.dataset[k] !== undefined).map((k) => `[data-${k}="${CSS.escape(el.dataset[k])}"]`)[0] || '';
  const foco = a && chaveDe(a) && [a.closest('[data-cx]')?.dataset.cx || '', chaveDe(a), a.selectionStart, a.selectionEnd];
  const nota = document.querySelector('[data-nota]')?.value;
  const escritos = [...casa.querySelectorAll('[data-nova],[data-entrega]')].filter((x) => x.value).map((x) => [chaveDe(x), x.value]);
  const rolos = [...casa.querySelectorAll('.cd-rolo,.cd-desenho')].map((x) => x.scrollLeft);
  casa.innerHTML = umaFolha(c, folhaAgora());
  [...casa.querySelectorAll('.cd-rolo,.cd-desenho')].forEach((x, i) => { x.scrollLeft = rolos[i] || 0; });
  if (nota && document.querySelector('[data-nota]')) document.querySelector('[data-nota]').value = nota;
  for (const [k, v] of escritos) { const x = casa.querySelector(k); if (x) x.value = v; }
  if (foco) { const x = casa.querySelector(`${foco[0] ? `[data-cx="${CSS.escape(foco[0])}"] ` : ''}${foco[1]}`) || casa.querySelector(`[data-cx="${CSS.escape(foco[0])}"] [data-cd]`); x?.focus({ preventScroll: true }); if (x?.matches('textarea') && foco[2] !== undefined) x.setSelectionRange(foco[2], foco[3]); }
  crescerCad();
  dizerCad();
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  for (const x of casa.querySelectorAll('article[data-cx]:not(.carta)')) {
    const [r, de] = [x.getBoundingClientRect(), onde.get(x.dataset.cx)];
    if (de && (Math.abs(de.left - r.left) > 3 || Math.abs(de.top - r.top) > 3)) x.animate([{ transform: `translate(${de.left - r.left}px,${de.top - r.top}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}
/** As contagens, sem voltar a desenhar a página. */
function dizerCad() {
  const c = oCaderno();
  if (!c) return;
  for (const el of document.querySelectorAll('[data-conta]')) { const { total, feitas } = KD.contar(c, el.dataset.conta); el.textContent = !total ? '' : feitas === total ? '✓' : String(total - feitas); el.classList.toggle('feita', total > 0 && feitas === total); }
  const { total, feitas } = KD.contar(c);
  const b = document.querySelector('[data-progresso]');
  if (b) { b.style.width = `${total ? Math.round((feitas / total) * 100) : 0}%`; b.parentElement.setAttribute('aria-valuenow', feitas); }
  const p = document.querySelector('[data-passar]');
  if (p) { const n = KD.decididasPorPassar(c).length; p.hidden = !n; p.textContent = largoCad() ? `Passar ${n} para o projecto` : `Passar ${n}`; p.setAttribute('aria-label', `Passar ${conta(n, 'decisão', 'decisões')} para o projecto`); }
  const s = document.querySelector('[data-seguinte]');
  if (s) { const x = KD.contar(c, folhaAgora().id); s.classList.toggle('p', x.total > 0 && x.feitas === x.total); s.classList.toggle('s', !(x.total > 0 && x.feitas === x.total)); }
}
const assentarCad = () => { dizerCad(); crescerCad(); vigiarCad(); };
const crescerCad = () => { for (const el of document.querySelectorAll('.cd textarea[rows="1"],.cd textarea[data-nota]')) { el.style.height = '0px'; el.style.height = `${el.scrollHeight + 2}px`; } };

// ---- o que cada toque faz ------------------------------------------------------------------------
const abrirCx = (id) => { guardarEscrita(); CD.corrente = null; CD.aberta = CD.aberta === id ? '' : id; CD.nota = ''; pintarFolha(); };
const FAZ_CAD = {
  abrir: (id, v, el, ev) => {
    if (CD.aberta !== id && folhaAgora().id === 'regras' && aTrocar(oCaderno()) && el.closest('.troca')) { marcarCaixa(id, { marca: 'pode' }); return; }
    const noTexto = ev?.detail && ev.target.closest('h3') && matchMedia('(pointer:fine)').matches;
    abrirCx(id);
    const t = document.querySelector(`[data-cx="${CSS.escape(id)}"] .ct-t`);
    if (noTexto && t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
  },
  fechar: () => abrirCx(CD.aberta),
  marca: (id, v) => { const c = caixaDe(id); marcarCaixa(id, { marca: c.marca === v || (v === 'certo' && c.marca === 'muda') ? '' : v }); },
  zona: (id, v) => { const c = caixaDe(id); const z = [...zonasDe(KD.folha(c.folha)), saiDe(KD.folha(c.folha))].find((x) => x?.k === v); if (z.tem(c)) marcarCaixa(id, { marca: '' }); else porNaZona(id, v); },
  umavez: () => { CD.ultima = null; marcarVarias(KD.deUmaVez(oCaderno(), folhaAgora().id)); },
  assim: () => { CD.assim = KD.resumo(oCaderno()).nunca.length; pintarFolha(); },
  desliza: (id, v) => deslizar(v),
  carta: (id) => { CD.carta = id; pintarFolha(); },
  saltar: () => { const el = document.querySelector('[data-baralho] .carta'); const f = folhaAgora(); const vez = new Set(KD.deUmaVez(oCaderno(), f.id).map((x) => x.id)); const l = KD.daFolha(oCaderno(), f.id).filter((x) => !KD.decidida(x) && !vez.has(x.id)); CD.carta = l[(l.findIndex((x) => x.id === el?.dataset.cx) + 1) % l.length]?.id || ''; CD.nota = ''; pintarFolha(); },
  voltar: () => { const u = CD.ultima; CD.ultima = null; if (!u) return; CD.carta = u.id; marcarCaixa(u.id, { marca: u.marca }); },
  escolha: (id, v) => {
    const c = caixaDe(id);
    const f = KD.folha(c.folha);
    const tem = c.escolha.includes(v);
    marcarCaixa(id, { escolha: f.uma ? (tem ? [] : [v]) : tem ? c.escolha.filter((x) => x !== v) : [...c.escolha, v] });
  },
  valor: (id, v) => porValor(id, v),
  ciclo: (id) => { const m = KD.folha('numeros').marcas.map(([k]) => k); const c = caixaDe(id); marcarCaixa(id, { marca: m[(m.indexOf(c.marca) + 1) % m.length] }); },
  quem: (id, v) => {
    const corre = CD.corrente?.id === id;
    guardarEscrita();
    CD.ultimoQuem = v;
    mexerCaixa(id, { quem: v });
    const l = camposDe1(id);
    if (corre) l[l.findIndex((x) => x.dataset.ed === 'quem') + 1]?.focus();
  },
  casa: (id, p) => { const c = caixaDe(id); const l = KD.VE.map(([k]) => k); const ve = { ...c.ve, [p]: c.ve[p] ? l[(l.indexOf(c.ve[p]) + 1) % l.length] : 'gere' }; marcarCaixa(id, { ve, ...(KD.pessoasDe(oCaderno()).every((x) => ve[x]) ? { marca: 'certo' } : {}) }); },
  ordemcerta: () => guardarOrdem(porOrdem(KD.daFolha(oCaderno(), 'qualidades')).map((x) => x.id)),
  no: (id, v) => mexerNo(id, v),
  seta: (id, v) => mexerSeta(id, Number(v)),
  entrega: (id, v) => { const k = `${id}|${v}`; CD.ent = CD.ent === k ? '' : k; pintarFolha(); },
  escolhaent: (id, v) => { const c = caixaDe(id); const antes = c.escolha.length ? c.escolha : c.opcoes; const e = antes.includes(v) ? antes.filter((x) => x !== v) : c.opcoes.filter((x) => antes.includes(x) || x === v); if (!e.length) throw new Error('A fase ficava sem nada para entregar. Tire a fase, em vez disso.'); CD.ent = ''; marcarCaixa(id, { escolha: e.length === c.opcoes.length ? [] : e }); },
  parafase: (id, v) => { const i = v.indexOf('|'); passarEntrega(id, v.slice(0, i), v.slice(i + 1)); },
  depoisdeste: async (id) => {
    const c = caixaDe(id);
    const l = KD.daFolha(oCaderno(), c.folha).filter((x) => x.grupo === c.grupo);
    const n = await novaCaixa(c.folha, 'Passo novo', { quem: c.quem, grupo: c.grupo, antes: l[l.indexOf(c) + 1]?.id || '' });
    CD.aberta = n;
    pintarFolha();
    document.querySelector(`[data-cx="${CSS.escape(n)}"] .ct-t`)?.select();
  },
  notar: (id) => { CD.nota = id; if (caixaDe(id) && !document.querySelector(`.carta[data-cx="${CSS.escape(id)}"]`) && !['choques', 'abertas', 'estados'].includes(caixaDe(id).folha)) CD.aberta = id; pintarFolha(); document.querySelector('[data-nota]')?.focus(); },
  largarnota: () => { CD.nota = ''; pintarFolha(); },
  tipo: (id, v, el) => { for (const x of el.parentElement.querySelectorAll('[data-cd^="tipo:"]')) x.setAttribute('aria-pressed', String(x === el)); },
  privada: (id, v, el) => el.setAttribute('aria-pressed', String(el.getAttribute('aria-pressed') !== 'true')),
  guardarnota: async (id, v, el) => {
    const d = el.closest('[data-notar]');
    const t = d.querySelector('[data-nota]').value.trim();
    if (!t) throw new Error('Escreva a nota.');
    const tipo = d.querySelector('[data-cd^="tipo:"][aria-pressed=true]')?.dataset.cd.slice(5) || 'nota';
    const privada = d.querySelector('[data-cd="privada:"]')?.getAttribute('aria-pressed') === 'true';
    CD.nota = '';
    await gravarCad('caderno_nota', { ...(d.dataset.notar ? { id: d.dataset.notar } : { folha: id ? caixaDe(id).folha : folhaAgora().id, caixa: id || '', ...(CD.sitio || {}) }), texto: t, tipo, ...(veioCliente() ? {} : { privada }) });
    CD.sitio = null;
    pintarFolha();
  },
  apagarnota: async (id, v, el) => { const n = el.closest('[data-notar]').dataset.notar; CD.nota = ''; await gravarCad('caderno_nota_apagar', { id: n }); pintarFolha(); },
  nota: (id, v, el) => { const n = oCaderno().notas.find((x) => x.id === v); if (!n || (veioCliente() && !n.cliente)) return; const d = document.createElement('div'); d.innerHTML = novaNotaDe(n); el.replaceWith(d.firstElementChild); crescerCad(); document.querySelector('[data-nota]')?.focus(); },
  editar: (id) => editarCaixa(caixaDe(id)),
  ordem: async (id, v) => { guardarEscrita(); await gravarCad('caderno_ordem', { id, por: Number(v) }); pintarFolha(); },
  apagar: (id) => { CD.porGuardar = null; clearTimeout(CD.relogio); CD.aberta = ''; CD.corrente = null; return mudar('caderno_caixa_apagar', { sub: S.sub, id }); },
};
document.addEventListener('click', (ev) => {
  const el = ev.target.closest?.('.cd [data-cd]');
  if (el) {
    const i = el.dataset.cd.indexOf(':');
    correr(() => FAZ_CAD[el.dataset.cd.slice(0, i)](el.closest('[data-cx]')?.dataset.cx || '', el.dataset.cd.slice(i + 1), el, ev));
    return;
  }
  // Tocar fora de um cartão aberto fecha-o, e fecha os menus.
  if (CD.aberta && !CD.nota && ev.target.closest?.('.cd') && !ev.target.closest('[data-cx],button,a,textarea,input,summary')) abrirCx(CD.aberta);
  for (const d of document.querySelectorAll('details.cd-pop[open]')) if (!d.contains(ev.target) || ev.target.closest('button')) d.open = false;
});
document.addEventListener('toggle', (ev) => { const el = ev.target; if (el.matches?.('[data-zona-t]')) CD.zonas[el.open ? 'add' : 'delete'](el.dataset.zonaT); if (el.matches?.('[data-ia]')) CD.ia = el.open; }, true);
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && CD.aberta && ev.target.closest?.('.cd') && !document.getElementById('janela')?.open) { const id = CD.aberta; abrirCx(id); document.querySelector(`[data-cx="${CSS.escape(id)}"] [data-cd]`)?.focus(); return; }
  if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing) return;
  if (CD.corrente && ev.target.matches?.('.cd [data-ed]') && ev.target.closest('[data-cx]')?.dataset.cx === CD.corrente.id) { if (ev.target.dataset.ed === 'opcoes' && ev.target.value.trim() && !/\n\s*$/.test(ev.target.value)) return; ev.preventDefault(); seguinteCampo(ev.target); return; }
  // As respostas possíveis são uma por linha: aqui, «Enter» muda de linha.
  if (ev.target.matches?.('.cd [data-ed=opcoes]')) return;
  if (ev.target.matches?.('.cd [data-nova],.cd [data-entrega]')) { ev.preventDefault(); correr(() => juntarEscrito(ev.target, true)); } else if (ev.target.matches?.('.cd .ct-t,.cd [data-cdv=outro],.cd [data-ed]')) { ev.preventDefault(); ev.target.blur(); }
});
/**
 * Quem acabou de escrever o nome de uma caixa continua pelos campos dela: «Enter» passa ao seguinte, e no último volta
 * ao sítio onde se escreve outra. Um campo em branco também se passa com «Enter».
 */
const camposDe1 = (id) => [...document.querySelectorAll(`.cd [data-cx="${CSS.escape(id)}"] [data-ed]`)].filter((x) => x.dataset.ed !== 'titulo');
function seguinteCampo(el) {
  const { id, nova } = CD.corrente;
  const l = camposDe1(id);
  const segue = l[l.indexOf(el) + 1];
  if (segue) { segue.focus(); segue.scrollIntoView({ block: 'nearest' }); return; }
  guardarEscrita();
  Object.assign(CD, { corrente: null, aberta: '', carta: '' });
  pintarFolha();
  document.querySelector(`[data-nova="${CSS.escape(nova)}"]`)?.focus();
}
/** O que se escreveu no fim de uma zona passa a cartão nessa zona. `outra`: quem escreve uma escreve a seguinte. */
async function juntarEscrito(el, outra = false) {
  const t = el.value.trim();
  if (!t || el.dataset.indo) return;
  el.dataset.indo = '1';
  const f = folhaAgora();
  const { nova, entrega } = el.dataset;
  el.value = '';
  if (entrega) { const c = caixaDe(entrega); mexerCaixa(entrega, { opcoes: [...c.opcoes, t] }); if (c.escolha.length) marcarCaixa(entrega, { escolha: [...c.escolha, t] }); } else {
    const [que, v] = [nova.slice(0, nova.indexOf(':')), nova.slice(nova.indexOf(':') + 1)];
    const grupo = que === 'grupo' ? { grupo: v, quem: KD.daFolha(oCaderno(), f.id).filter((x) => x.grupo === v).at(-1)?.quem || '' } : {};
    const passos = f.id === 'estados' ? { passos: [{ de: 'Começa', para: 'Acaba', quando: '' }] } : {};
    const quem1 = f.id === 'casos' && CD.ultimoQuem ? { quem: CD.ultimoQuem } : {};
    await novaCaixa(f.id, t, { ...(que === 'tipo' ? { tipo: v } : {}), ...grupo, ...passos, ...quem1 }, que === 'tipo' ? { marca: 'fica' } : que === 'marca' && v ? { marca: v } : null);
  }
  // As folhas em que o nome não chega: abre-se o cartão, no primeiro campo por escrever.
  if (outra && !entrega && ['casos', 'choques', 'abertas', 'guarda', 'medidas', 'versao', 'ferramentas', 'numeros', 'falhas', 'volta'].includes(f.id)) {
    const c = KD.daFolha(oCaderno(), f.id).findLast((x) => x.titulo === t && x.de === 'nova');
    if (c) {
      Object.assign(CD, { aberta: c.id, carta: c.id, nota: '', corrente: { id: c.id, nova } });
      pintarFolha();
      const l = camposDe1(c.id);
      const para = l.find((x) => !x.value.trim()) || l[0];
      if (para) { para.focus(); para.scrollIntoView({ block: 'nearest' }); return; }
      CD.corrente = null;
    }
  }
  if (outra) document.querySelector(entrega ? `[data-entrega="${CSS.escape(entrega)}"]` : `[data-nova="${CSS.escape(nova)}"]`)?.focus();
}
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (!el.matches?.('.cd textarea')) return;
  el.style.height = '0px'; el.style.height = `${el.scrollHeight + 2}px`;
  const id = el.closest('[data-cx]')?.dataset.cx;
  const k = el.dataset.cdv || el.dataset.ed;
  if (!k || !id) return;
  // Voltar ao que o plano dizia é o mesmo que não ter escrito por cima.
  const v = ['opcoes', 'plano'].includes(k) ? KD.linhasDe(el.value) : el.dataset.por !== undefined && el.value.trim() === el.dataset.por ? '' : el.value;
  if (k === 'quem') CD.ultimoQuem = String(v).trim();
  if (CD.porGuardar && (CD.porGuardar.id !== id || CD.porGuardar.k !== k)) guardarEscrita();
  Object.assign(caixaDe(id), { [k]: v }, folhaAgora().id === 'pagina' && v.trim() ? { marca: 'muda' } : {});
  clearTimeout(CD.relogio);
  CD.porGuardar = { id, k, v, so: Boolean(el.dataset.ed) };
  CD.relogio = setTimeout(guardarEscrita, 900);
});
function guardarEscrita() {
  clearTimeout(CD.relogio);
  const p = CD.porGuardar;
  CD.porGuardar = null;
  if (!p || (p.k === 'titulo' && !p.v.trim())) return;
  correr(async () => { await gravarCad(p.so ? 'caderno_caixa' : 'caderno_marcar', { id: p.id, [p.k]: p.v, ...(!p.so && caixaDe(p.id)?.folha === 'pagina' && p.v.trim() ? { marca: 'muda' } : {}) }); dizerCad(); });
}
document.addEventListener('focusout', (ev) => {
  const el = ev.target;
  if (el.matches?.('.cd [data-nova],.cd [data-entrega]')) { if (el.value.trim() && el.isConnected) correr(() => juntarEscrito(el)); return; }
  if (!el.matches?.('.cd textarea[data-cdv],.cd textarea[data-ed]')) return;
  const id = el.closest('[data-cx]')?.dataset.cx;
  const mudou = Boolean(CD.porGuardar);
  guardarEscrita();
  // Uma resposta pode mudar o cartão de sítio: vê-se quando se sai dele, e não enquanto se escreve.
  if (mudou) setTimeout(() => { if (!mao && document.activeElement?.closest?.('[data-cx]')?.dataset.cx !== id) pintarFolha(); }, 60);
});
window.addEventListener('beforeunload', (ev) => { if (CD.porGuardar) { guardarEscrita(); ev.preventDefault(); } });

/** Mudar uma caixa, ou escrever outra. Os campos são os da folha. */
function editarCaixa(c, folhaId = '') {
  const f = KD.folha(c?.folha || folhaId);
  const k = oCaderno();
  const valor = (x) => (c ? (x === 'passos' ? window.Estados.paraLinhas(c.passos) : Array.isArray(c[x]) ? c[x].join('\n') : c[x]) : x === 'grupo' ? KD.daFolha(k, f.id).at(-1)?.grupo || '' : '');
  const outros = KD.daFolha(k, f.id);
  janela(c ? `${c.codigo}, em «${f.nome}»` : `Outra caixa em «${f.nome}»`, f.campos.map((x) => { const [, tipo] = KD.CAMPOS[x]; return { id: x, nome: KD.nomeCampo(f.id, x), valor: valor(x), obrigatorio: x === 'titulo', ...(Array.isArray(tipo) ? { tipo: 'escolha', opcoes: tipo, valor: valor(x) || tipo[0][0] } : tipo > 1 ? { tipo: 'texto', linhas: tipo } : {}), ...(x === 'quem' && k.personas.length ? { ajuda: `Já entram: ${k.personas.join(', ')}` } : {}) }; }), async (v) => {
    if (f.id === 'estados' && !window.Estados.deLinhas(v.passos).length) throw new Error('Escreva um passo por linha: Reservada -> Paga: o cliente paga');
    const r = await mudar('caderno_caixa', { sub: S.sub, id: c?.id, folha: f.id, ...v, ...(f.id === 'acessos' && !c ? { ve: Object.fromEntries(k.personas.map((p) => [p, 'nao'])) } : {}) }, { calado: true });
    setTimeout(() => document.querySelector(`[data-cx="${CSS.escape(r.id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80);
  }, { botao: c ? 'Guardar' : 'Juntar', texto: '' });
  if (!c) return;
  // Mudar de ordem e apagar são do mesmo sítio, mas não são guardar.
  const pe = document.querySelector('#janela footer .fila') || document.querySelector('#janela footer');
  if (!pe) return;
  const b = (t, fn) => { const x = document.createElement('button'); x.type = 'button'; x.className = 'k'; x.textContent = t; x.onclick = () => { document.getElementById('janela').close(); correr(fn); }; pe.append(x); };
  if (outros.length > 1) { b('↑ Antes', async () => { await gravarCad('caderno_ordem', { id: c.id, por: -1 }); pintarFolha(); }); b('↓ Depois', async () => { await gravarCad('caderno_ordem', { id: c.id, por: 1 }); pintarFolha(); }); }
  b('Apagar', () => mudar('caderno_caixa_apagar', { sub: S.sub, id: c.id }));
}

// ---- a última folha, e a folha livre -----------------------------------------------------------
function resumoCad(c) {
  const r = KD.resumo(c);
  const bloco = (t, sub, l, frase = KD.emFrase) => (!l.length && t !== 'Nunca muda' ? '' : cartao(`<h3>${t}</h3><p class="m">${sub}</p>${l.length ? `<div class="w">${l.map((x) => `<button type="button" class="r" ${faz(() => irFolha(x.folha, x.id))}><span><b class="cod">${h(x.codigo)}</b> ${h(frase(x))}</span></button>`).join('')}</div>` : '<p>Ainda nada.</p>'}`));
  const n = ehCliente() || S.reuniao ? 0 : KD.decididasPorPassar(c).length;
  return `<div class="cd-resumo">${bloco('Nunca muda', 'As regras. No máximo sete.', r.nunca, KD.valor)}${bloco('Fica, e é obrigatório', 'Sem isto, a primeira versão não prova nada.', r.fica)}${bloco('Só nesta versão, e os números', 'Podem mudar depois, sem mexer nas regras.', [...r.versao, ...r.numeros, ...r.escolhido])}${bloco('Sai, ou fica para depois', 'Não se faz agora.', r.fora, (x) => `${x.titulo}${x.marca === 'depois' ? ' (depois)' : ''}`)}${bloco('Por responder', 'O que só alguém sabe.', [...r.perguntar, ...r.semResposta.filter((x) => !r.perguntar.includes(x))], (x) => (KD.porDizer(x) ? `${x.titulo}. ${KD.porDizer(x)}` : x.titulo))}${bloco('Ferramentas a procurar', 'Pela ordem em que podem deitar o plano abaixo.', r.procurar, (x) => x.titulo)}</div>${n ? `<div class="fila">${bt(`Passar ${conta(n, 'decisão', 'decisões')} para o projecto`, passarCad, 'p')}</div>` : ''}`;
}
/** A folha livre: notas que se arrastam, e uma caneta. No telemóvel as notas ficam umas por baixo das outras. */
function livreCad(c) {
  const l = c.notas.filter((n) => n.folha === 'livre' && !n.caixa && !(comCliente() && n.privada));
  const eq = !veioCliente();
  return `<div class="cd-livre-barra fila junta"><button type="button" class="s" data-cl="nota">+ Nota</button>${eq ? `<button type="button" class="k" data-cl="caneta" aria-pressed="${CD.caneta}">${CD.caneta ? 'Parar de riscar' : 'Riscar'}</button>${c.riscos.length ? '<button type="button" class="k" data-cl="desfazer">Desfazer o último risco</button><button type="button" class="k" data-cl="limpar">Limpar os riscos</button>' : ''}` : ''}<span class="m">Toque no papel para escrever. A IA lê as notas, e não os riscos.</span></div>
<div class="cd-papel ${CD.caneta ? 'riscar' : ''}" data-papel><svg aria-hidden="true">${c.riscos.map((r) => `<polyline points="${pontosDe(r)}"></polyline>`).join('')}<polyline data-risco points=""></polyline></svg>${l.map((n) => `<div class="cd-solta" data-solta="${h(n.id)}" style="left:${n.x}%;top:${n.y}px">${notasUma(n)}</div>`).join('')}${CD.nota === 'livre' ? `<div class="cd-solta" style="left:${CD.sitio?.x || 0}%;top:${CD.sitio?.y || 0}px">${novaNotaDe()}</div>` : ''}${l.length || c.riscos.length || CD.nota ? '' : '<p class="m cd-vazio">Toque onde quiser e escreva. Uma ideia, um receio, uma pergunta.</p>'}</div>`;
}
const NO_LIVRE = {
  nota: () => { const l = oCaderno().notas.filter((n) => n.folha === 'livre' && !n.caixa).length; CD.nota = 'livre'; CD.sitio = { x: 3 + (l % 4) * 24, y: 16 + Math.floor(l / 4) * 150 }; desenhar(); document.querySelector('[data-nota]')?.focus(); },
  caneta: () => { CD.caneta = !CD.caneta; desenhar(); },
  desfazer: async () => { await gravarCad('caderno_riscar', { apagar: 'um' }); desenhar(); },
  limpar: () => confirmar('Limpar os riscos?', 'As notas ficam. Os riscos não voltam.', async () => { await gravarCad('caderno_riscar', { apagar: 'tudo' }); desenhar(); }, 'Limpar'),
};
document.addEventListener('click', (ev) => { const b = ev.target.closest?.('[data-cl]'); if (b) correr(() => NO_LIVRE[b.dataset.cl]()); });

// ---- a página -----------------------------------------------------------------------------------------
function umaFolha(c, f) {
  if (f.resumo) return resumoCad(c);
  if (f.livre) return livreCad(c);
  const l = KD.daFolha(c, f.id);
  const soltas = `${c.notas.filter((n) => n.folha === f.id && !n.caixa && !(comCliente() && n.privada)).map(notasUma).join('')}${CD.nota === 'folha' ? novaNotaDe() : ''}`;
  if (!l.length) return `<div class="b"><p>${ehCliente() ? 'Esta folha está vazia.' : 'Esta folha está vazia. Escreva a primeira, ou peça-a à IA.'}</p>${maisNaZona(f.ver === 'volta' ? 'tipo:pessoa' : f.ver === 'percurso' ? 'grupo:' : 'marca:', 'Escrever a primeira…')}${ehCliente() || S.reuniao ? '' : `<div class="fila">${bt('Pedir à IA que a escreva', () => escreverFolhas([f.id]), 's')}</div>`}</div>${soltas}`;
  const ideias = comCliente() ? [] : ideiasCad(c, f.id);
  return `${avisoFolha(c, f)}${VER_CAD[f.ver](c, f, l)}${ideias.length ? `<p class="m cd-ideias">${conta(ideias.length, 'caixa desta folha é ideia', 'caixas desta folha são ideias')} da IA, e não do plano. <button type="button" class="cd-mais" ${faz(() => tirarIdeias(ideias))}>${ideias.length === 1 ? 'Tirá-la' : 'Tirá-las'}</button></p>` : ''}${soltas}`;
}
function avisoFolha(c, f) {
  if (f.id === 'depois') { const n = KD.daFolha(c, 'depois').filter((x) => x.marca === 'fica').length; if (n) return `<p class="cd-falta">Puxou ${conta(n, 'coisa', 'coisas')} para agora. O que sai em troca?</p>`; }
  if (f.id === 'ferramentas' && KD.contar(c, 'regras').feitas < KD.contar(c, 'regras').total) return '<p class="cd-falta">Ainda há regras por decidir. As ferramentas escolhem-se no fim: uma regra que sai leva consigo o que ela pedia.</p>';
  return '';
}
const irFolha = (f, id = '') => { guardarEscrita(); Object.assign(CD, { f, nota: '', caneta: false, aberta: id, carta: id, ent: '', ultima: null }); if (!ehCliente()) window.history.replaceState(null, '', endereco()); desenhar(); if (id) document.querySelector(`[data-cx="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0); };
/** Dentro de um grupo, começa-se pela primeira folha que ainda tem alguma coisa por decidir. */
const primeiraDe = (c, l) => l.find((f) => { const { total, feitas } = KD.contar(c, f.id); return f.letra && feitas < total; }) || l[0];
/** Ao lado, no computador: as partes, e só as folhas da parte em que se está. */
function listaCad(c) {
  const f = folhaAgora();
  const visiveis = folhasVisiveis();
  return `<nav class="cd-lista" aria-label="Folhas do caderno">${KD.GRUPOS.map(([g, t]) => { const l = visiveis.filter((x) => x.g === g); if (!l.length) return ''; const dentro = f.g === g; return l.length === 1 ? `<button type="button" class="g" ${dentro ? 'aria-current="page"' : ''} ${faz(() => irFolha(l[0].id))}>${h(l[0].nome)}</button>` : `<button type="button" class="g" aria-expanded="${dentro}" ${faz(() => irFolha(primeiraDe(c, l).id))}>${t}</button>${dentro ? l.map((x) => `<button type="button" class="f" ${x === f ? 'aria-current="page"' : ''} ${faz(() => irFolha(x.id))}><span>${h(x.nome)}</span>${x.letra ? `<small data-conta="${x.id}"></small>` : ''}</button>`).join('') : ''}`; }).join('')}</nav>`;
}
/** No telemóvel e com o cliente: o nome da folha é também a lista delas. */
function nomeCad(c, f, l) {
  const i = l.indexOf(f);
  const lado = (j, t, nome) => `<button type="button" class="k redondo" aria-label="${nome}" ${l[j] ? faz(() => irFolha(l[j].id)) : 'disabled'}>${t}</button>`;
  return `<div class="cd-nome">${lado(i - 1, '‹', 'Folha anterior')}<label><h1>${h(f.nome)}</h1><select data-folhas aria-label="Escolher a folha">${KD.GRUPOS.map(([g, t]) => `<optgroup label="${t}">${l.filter((x) => x.g === g).map((x) => { const { total, feitas } = KD.contar(c, x.id); return `<option value="${x.id}" ${x === f ? 'selected' : ''}>${h(x.nome)}${total ? (feitas === total ? ' ✓' : ` (${total - feitas})`) : ''}</option>`; }).join('')}</optgroup>`).join('')}</select></label>${lado(i + 1, '›', 'Folha seguinte')}</div>`;
}
document.addEventListener('change', (ev) => { if (ev.target.matches?.('[data-folhas]')) irFolha(ev.target.value); });
matchMedia('(min-width:900px)').addEventListener('change', () => { if (cadernoAVista()) desenhar(); });
const ajudaCad = (c, f) => { const p = Principios.PAGINAS.Caderno; const como = COMO_CAD[f.ver]; return `<details class="cd-pop"><summary class="k redondo" aria-label="Como funciona esta folha">?</summary><div>${como ? `<p><b>${h(emCartoes() && como[1] ? como[1] : como[0])}</b></p>` : ''}<p>A tracejado está o que ainda é só proposta, do plano ou da IA, à espera de um sim.</p>${comCliente() ? '' : `<p>${h(p.frase)} ${h(p.porque)}</p><p class="m">${f.vai ? `O que decidir aqui passa para: ${h(f.vai)}.` : 'Esta folha fica no caderno, e a IA lê-a daqui.'}${c.plano.nome ? ` Escrito a partir de «${h(c.plano.nome)}».` : ''}</p>`}</div></details>`; };
const menuCad = (c, f) => `<details class="cd-pop"><summary class="k redondo" aria-label="Mais opções">${icone('pontos')}</summary><div class="menu">${[
  !largoCad() && ['Abrir com o cliente', comecarReuniao], f.livre || f.resumo ? null : ['Escrever uma nota nesta folha', () => { CD.nota = 'folha'; pintarFolha(); const t = document.querySelector('[data-nota]'); t?.scrollIntoView({ block: 'center' }); t?.focus(); }],
  f.letra && f.id !== 'qualidades' && ['Pedir mais à IA nesta folha', () => pedirMaisCad(f)], c.plano.letras > 0 && ['Conferir com o plano', conferirCad], [c.partilhado ? 'Deixar de partilhar com o cliente' : 'Partilhar com o cliente', () => mudar('caderno_partilhar', { sub: S.sub, sim: !c.partilhado })],
  ['Imprimir, ou guardar em PDF', imprimirCad], ['Trocar o plano', trocarPlano], ['Todas as folhas, notas e conversas', () => ir({ vista: 'tudo' })],
].filter(Boolean).map(([t, fn]) => `<button type="button" ${faz(fn)}>${t}</button>`).join('')}</div></details>`;
/** A IA, fechada numa linha: abre com um toque, e fica aberta enquanto houver resposta por ler. */
function iaCad(c) {
  const r = cv('Caderno');
  const novas = c.caixas.filter((x) => KD.decidida(x) && (!c.leitura || x.em > c.leitura.em)).length + c.notas.filter((n) => !n.lida).length;
  return `<details class="cd-ia" data-ia ${CD.ia || r.r || r.aPensar || r.erro ? 'open' : ''}><summary>Trabalhar com a IA</summary>${cartaoLeitura(c)}${novas ? cartao(`<div class="fila entre"><p>${conta(novas, 'resposta ou nota', 'respostas e notas')} que a IA ainda não leu.</p><span class="fila junta">${campoMotor('cd-ler', { metodo: 'caderno_ler' })}${bt('Pedir-lhe que as leia', lerRespostas, 's')}</span></div>`) : ''}${blocoIA('Caderno')}</details>`;
}
const barraCad = (c) => { const { total, feitas } = KD.contar(c); return `<div class="cd-barra" role="progressbar" aria-label="Decidido" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${feitas}"><i data-progresso style="width:${total ? Math.round((feitas / total) * 100) : 0}%"></i></div>`; };
/** A folha seguinte. Fica a verde quando nesta já não falta nada. */
const segueCad = (c, f, segue) => { const { total, feitas } = KD.contar(c, f.id); return segue ? `<div class="cd-segue"><button type="button" class="${total && feitas === total ? 'p' : 's'}" data-seguinte ${faz(() => irFolha(segue.id))}>${h(segue.nome)} ›</button></div>` : ''; };
/** A página: a folha, e quase mais nada. O que ajuda está no «?», e o que se faz de vez em quando nos três pontos. */
function paginaCaderno(cimo = '') {
  const c = oCaderno();
  const f = folhaAgora();
  const l = folhasVisiveis();
  const largo = largoCad();
  const segue = l[l.indexOf(f) + 1];
  setTimeout(assentarCad, 0);
  return `<div class="cd cd-casa em-foco">${cimo}<div class="cd-topo">${largo ? '' : barraCad(c)}<p class="onde">${h(S.d.projecto.name)}${S.sub ? ` › ${h(nomeSub(S.sub))}` : ''}</p><span><button type="button" class="s" data-passar hidden ${faz(passarCad)}></button>${largo ? bt('Abrir com o cliente', comecarReuniao, 's') : ''}${ajudaCad(c, f)}${menuCad(c, f)}${btEstudio()}</span></div>${largo ? barraCad(c) : ''}
<div class="cd-corpo">${largo ? listaCad(c) : ''}<section class="cd-folha"><header>${largo ? `<h1>${h(f.nome)}</h1>` : nomeCad(c, f, l)}<p>${h(f.pergunta)}</p></header>${aEscreverCad(c)}<div data-corpo>${umaFolha(c, f)}</div>${segueCad(c, f, segue)}${iaCad(c)}</section></div></div>`;
}

// ---- começar, e o que a IA está a fazer ---------------------------------------------------------
const postCad = async (accao, mais = {}) => { const r = await api(`${Q()}/nova/caderno`, { method: 'POST', body: { accao, sub: S.sub, ...mais } }); S.d.nova = r.nova; esquecer('historico', 'projecto'); if (r.aviso) avisar(r.aviso); await carregar(); vigiarCad(); return r; };
const escreverFolhas = (folhas, mais = {}) => postCad('escrever', { folhas, ...(oCaderno()?.escrever ? { so: oCaderno().escrever.so, motor: oCaderno().escrever.motor } : {}), ...mais });
const SO_CAD = [['', 'O que o plano diz, e à parte as ideias da IA'], ['plano', 'Só o que o plano diz']];
/** Pedir mais numa folha: o quê, e a quem. */
const pedirMaisCad = (f) => ler('quemFaz').then(() => janela(`Pedir à IA: ${f.nome}`, [{ id: 'so', nome: 'O que quer', tipo: 'escolha', opcoes: SO_CAD }, { id: 'motor', nome: 'Quem escreve', tipo: 'escolha', opcoes: [['', `Automático${motorDe({ metodo: 'caderno_folha' }) ? `: ${NOME_MOTOR[motorDe({ metodo: 'caderno_folha' })]}` : ''}`], ...Object.entries(NOME_MOTOR)] }], (v) => escreverFolhas([f.id], v), { botao: 'Pedir', texto: 'O que já lá está não muda. O que for ideia dela fica a tracejado, à espera do seu sim.' }));
function comecarCad() {
  const docs = doProjecto('documents');
  lerQuemFaz();
  return cartao(`<h2>Decidir tudo antes de construir, com quem sabe</h2><p>Um plano parece completo até alguém ter de escolher. O caderno transforma-o em caixas para marcar: o que nunca muda, o que fica para depois, e o que acontece se correr mal. Marca-se com o cliente à frente, e cada resposta passa para o sítio certo do projecto.</p>
<label class="campo" for="cd-plano">O plano, a proposta, ou as notas da conversa</label><textarea id="cd-plano" rows="7" placeholder="Cole aqui o texto. Não precisa de estar arrumado."></textarea>
${docs.length ? `<label class="campo">Ou um documento que já está na Biblioteca<select id="cd-doc"><option value="">Nenhum</option>${docs.map((d) => `<option value="${h(d.id)}">${h(nomeDoc(d))}</option>`).join('')}</select></label>` : ''}
<div class="cd-ops"><label class="quem-ia"><span class="so-leitor">O que a IA escreve</span><select id="cd-so">${SO_CAD.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>${campoMotor('cd-motor', { metodo: 'caderno_folha' })}</div>
<div class="fila">${bt('Escrever o caderno com a IA', () => abrirCad(true), 'p')}${bt('Começar só com o que o projecto já diz', () => abrirCad(false), 's')}</div><p class="m">A IA escreve uma folha de cada vez, e demora alguns minutos. Se o plano já numera as caixas (R1, P7…), entram todas com esse código e com as palavras dele, sem passar pela IA. O que é ideia dela fica a tracejado, à espera do seu sim.</p>`);
}
async function abrirCad(ia) {
  const texto = campoDe('cd-plano');
  const documento = document.getElementById('cd-doc')?.value || '';
  await postCad('comecar', { ia, texto, documento, so: campoDe('cd-so'), motor: campoDe('cd-motor') });
}
function aEscreverCad(c) {
  const w = c.escrever;
  if (!w) return '';
  const total = KD.COM_CAIXAS.length - 1;
  const parou = w.estado === 'a_fazer' && Date.now() - Date.parse(w.mexeu || 0) > 14 * 60000;
  if (w.estado === 'a_fazer' && !parou) return cartao(`<div class="fila entre"><p role="status"><b>A IA está a escrever: ${h(KD.folha(w.agora)?.nome || '')}.</b> ${w.faltam.length > 1 ? `Faltam ${w.faltam.length} folhas. ` : ''}Pode ir marcando as que já lá estão.</p>${bt('Parar', () => postCad('parar'))}</div><progress max="${total}" value="${Math.max(0, total - w.faltam.length)}" aria-label="Folhas escritas"></progress>`);
  if (w.estado === 'parado' || parou) return cartao(`<h3>A IA parou a meio</h3><p>${h(w.erro || 'Deixou de responder.')} O que já escreveu ficou.</p><div class="fila">${bt('Continuar', () => escreverFolhas(w.faltam), 'p')}${/chave|liga|saldo|limite/i.test(w.erro) ? bt('Ver a ligação da IA', () => ir({ pag: 'Definições', tab: 'IA' }), 's') : ''}${bt('Fica assim', () => postCad('parar'))}</div>`, 'laranja');
  const mal = w.mal.length ? cartao(`<h3>${conta(w.mal.length, 'folha ficou', 'folhas ficaram')} por escrever</h3>${filas(w.mal.map(h))}<div class="fila">${bt('Tentar outra vez', () => escreverFolhas(KD.COM_CAIXAS.filter((f) => w.mal.some((m) => m.startsWith(f.nome))).map((f) => f.id)), 's')}${bt('Fica assim', () => postCad('parar'))}</div>`, 'laranja') : '';
  // Com tudo certo é uma linha; o que falta, ou não se sabe onde fica, mostra-se logo.
  const q = c.contas || { traz: 0, faltam: [], semFolha: [] };
  const ideias = ideiasCad(c).length;
  if (!q.faltam.length && !q.semFolha.length) return `${mal}<div class="cd-escrito b" role="status"><p><b>O caderno está escrito.</b> ${q.traz ? `Das ${q.traz} caixas que o plano numera, não falta nenhuma.` : ''} ${ideias ? `${conta(ideias, 'é ideia', 'são ideias')} da IA.` : ''}</p><span>${bt('Conferir', conferirCad)}${bt('Fechar', () => postCad('parar'))}</span></div>`;
  return `${mal}${cartao(`<div class="fila entre"><h3>O caderno está escrito</h3>${bt('Fechar', () => postCad('parar'))}</div>${contasCad(c)}`)}`;
}
// ---- o que veio do plano, o que falta, e o que é ideia da IA ----------------------------------------
/** Uma ideia da IA que ninguém decidiu ainda. O que o plano já propunha é do plano. */
const ideiasCad = (c, folha1 = '') => c.caixas.filter((x) => x.de === 'proposta' && !x.noPlano && !KD.decidida(x) && !['pagina', 'qualidades'].includes(x.folha) && (!folha1 || x.folha === folha1));
const tirarIdeias = (l) => confirmar(`Tirar ${l.length === 1 ? 'esta ideia' : `estas ${l.length} ideias`} da IA?`, 'Só saem as que ninguém decidiu. Pode anular logo a seguir.', async () => { await mudar('caderno_varias', { sub: S.sub, mudancas: l.map((x) => ({ faz: 'tira', id: x.id })) }); }, 'Tirar');
/** As contas, por palavras (faz-as o servidor, que é quem tem o plano: public/nova/plano-caixas.js): nada fica de fora, nem entra, sem se dizer. */
function contasCad(c, inteiro = false) {
  const q = c.contas || { traz: 0, faltam: [], semFolha: [], folhas: {} };
  const ideias = ideiasCad(c);
  // Uma que voltou ao caderno já não conta como tirada.
  const tiradas = lista(c.tiradas).filter((k) => !c.caixas.some((x) => x.noPlano === k));
  const doPlano = c.caixas.filter((x) => x.de === 'plano' || x.noPlano).length;
  const nomes = (l) => `${l.slice(0, 14).join(', ')}${l.length > 14 ? ` e mais ${l.length - 14}` : ''}`;
  const porFolha = Object.entries(q.folhas);
  return `${q.traz ? `<p>${q.faltam.length ? `<b>O plano traz ${q.traz} caixas com código, e faltam ${q.faltam.length} no caderno:</b> ${h(nomes(q.faltam))}.` : `<b>As ${q.traz} caixas que o plano numera estão ${tiradas.length ? '' : 'todas '}no caderno</b>${tiradas.length ? `, menos ${tiradas.length === 1 ? 'uma que alguém tirou' : `${tiradas.length} que alguém tirou`}: ${h(nomes(tiradas))}` : ''}.`}</p>${q.faltam.length ? `<div class="fila">${bt('Trazê-las, com as palavras do plano', () => postCad('trazer'), 'p')}</div>` : ''}` : c.plano.letras ? `<p>${conta(doPlano, 'caixa veio', 'caixas vieram')} do plano. Ele não numera as caixas, e por isso não se consegue contar se falta alguma: leia-o ao lado.</p>` : ''}
${q.semFolha.map((x) => `<div class="fila"><p>O plano tem também <b>${h(nomes(x.codigos))}</b>${x.secao ? `, em «${h(curto(x.secao, 80))}»` : ''}, e não se percebe em que folha ficam.</p><label class="quem-ia"><span class="so-leitor">Em que folha fica ${x.letra}</span><select id="cd-letra-${x.letra}">${KD.COM_CAIXAS.filter((f) => !['pagina', 'qualidades'].includes(f.id)).map((f) => `<option value="${f.id}">${h(f.nome)}</option>`).join('')}</select></label>${bt('Pôr nesta folha', () => postCad('trazer', { letra: x.letra, para: campoDe(`cd-letra-${x.letra}`) }), 's')}</div>`).join('')}
${inteiro && porFolha.length ? `<div class="tabela"><table><thead><tr><th scope="col">Folha</th><th scope="col">No plano</th><th scope="col">Faltam</th></tr></thead><tbody>${porFolha.map(([k, x]) => `<tr><th scope="row">${h(KD.folha(k).nome)}</th><td>${x.traz}</td><td>${h(x.faltam.join(', ')) || 'nenhuma'}</td></tr>`).join('')}</tbody></table></div>` : ''}
${ideias.length ? `<p><b>${conta(ideias.length, 'caixa é ideia', 'caixas são ideias')} da IA, e não ${ideias.length === 1 ? 'está' : 'estão'} no plano.</b> Ficam a tracejado, e só contam se lhes disser que sim.</p>${inteiro ? `<div class="w">${ideias.map((x) => linhaSimples(`<b class="cod">${h(x.codigo)}</b> ${h(x.titulo)}`, 'Ver', () => { S.ecra = null; irFolha(x.folha, x.id); }, KD.folha(x.folha).nome)).join('')}</div>` : ''}<div class="fila">${inteiro ? '' : bt('Ver quais são', conferirCad, 's')}${bt('Tirar todas as ideias', () => tirarIdeias(ideias))}</div>` : ''}`;
}
const conferirCad = () => abrirEcra('Conferir com o plano', () => cartao(contasCad(oCaderno(), true)));
function cartaoLeitura(c) {
  const r = c.leitura;
  if (!r || (!r.resumo && !r.conversa.length)) return '';
  const novas = c.caixas.filter((x) => x.de === 'proposta' && x.porque && !KD.decidida(x));
  return cartao(`<details open><summary>O que a IA leu nas respostas, ${h(quandoHora(r.em))}</summary>${r.resumo ? `<p>${h(r.resumo)}</p>` : ''}${novas.length ? `<div class="w">${novas.slice(0, 8).map((x) => linhaSimples(`<b class="cod">${h(x.codigo)}</b> ${h(x.titulo)}`, 'Decidir', () => irFolha(x.folha, x.id), x.porque)).join('')}</div>` : ''}${r.conversa.length ? `<p><b>Para perguntar na próxima conversa</b></p>${filas(r.conversa.map(h))}` : ''}</details>`);
}
const lerRespostas = async () => { avisar('A IA está a ler o caderno inteiro, com as respostas e as notas. Pode demorar uns minutos.'); return postCad('ler', { motor: campoDe('cd-ler') }); };
/** Sem caderno, a página de sempre, com o convite para começar. Com ele, `pagina()` desenha `paginaCaderno`. */
const guiadoCaderno = () => comecarCad();

// ---- com o cliente ------------------------------------------------------------------------------------------
/** O ecrã inteiro para a conversa: uma folha, sem menu nem o que é só da equipa. */
const comecarReuniao = () => {
  const c = oCaderno();
  if (c.sessoes.some((s) => !s.ate)) return entrarReuniao();
  return janela('Abrir com o cliente', [{ id: 'com', nome: 'Com quem?', valor: c.sessoes.at(-1)?.com || S.d.projecto?.clientName || '', ajuda: 'O nome fica ao lado do que se decidir hoje.' }], async (v) => { await mudar('caderno_sessao', { sub: S.sub, com: v.com }, { calado: true, quieto: true }); entrarReuniao(); }, { botao: 'Começar', texto: 'O ecrã fica só com o caderno, para mostrar ou partilhar. As notas só da equipa não aparecem.' });
};
function entrarReuniao() { S.reuniao = true; CD.nota = ''; desenhar(); window.scrollTo(0, 0); }
async function sairReuniao() {
  const s = oCaderno()?.sessoes.find((x) => !x.ate);
  guardarEscrita();
  await filaCad;
  if (s) await mudar('caderno_sessao', { sub: S.sub, acabar: true }, { calado: true, quieto: true });
  S.reuniao = false;
  CD.f = 'decidido';
  CD.aberta = '';
  desenhar();
  const n = s ? oCaderno().caixas.filter((x) => x.sessao === s.id).length : 0;
  avisar(n ? `Decidiram ${conta(n, 'coisa', 'coisas')} nesta conversa. Leia-as em voz alta antes de sair.` : 'Conversa terminada.');
}
function reuniaoCad() {
  const c = oCaderno();
  if (!c) { S.reuniao = false; return ''; }
  const l = folhasVisiveis();
  const f = l.includes(folhaAgora()) ? folhaAgora() : l[0];
  CD.f = f.id;
  const segue = l[l.indexOf(f) + 1];
  const s = c.sessoes.find((x) => !x.ate);
  setTimeout(assentarCad, 0);
  const fim = veioCliente() || !S.reuniao ? bt('Voltar', () => { S.cadCliente = null; desenhar(); }) : bt('Terminar a conversa', sairReuniao);
  return `<main class="cd-reuniao"><div class="dentro cd"><div class="cd-topo"><p class="onde">${h(S.d.projecto?.name || '')}${s?.com && !ehCliente() ? `, com ${h(s.com)}` : ''}</p><span>${fim}${ajudaCad(c, f)}</span></div>${barraCad(c)}<section class="cd-folha"><header>${nomeCad(c, f, l)}<p>${h(f.pergunta)}</p></header><div data-corpo>${umaFolha(c, f)}</div>${segueCad(c, f, segue)}</section></div></main>`;
}

// ---- passar para o projecto ------------------------------------------------------------------------------------
const NOME_ESTADO = { novo: ['Novo', 'ok'], mudou: ['Muda o que lá está', 'av'], tirar: ['Sai do projecto', 'av'] };
function passarCad() {
  const l = KD.porPassar(oCaderno());
  // A mesma pergunta em duas folhas é uma só: mostra-se uma vez, com os dois números, e passa uma vez.
  const igualA = (u) => u.frase.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const decididas0 = new Set(KD.decididasPorPassar(oCaderno()).map((u) => u.chave));
  // O que alguém decidiu vem escolhido. O que ninguém respondeu só passa se se quiser.
  const e = { fora: new Set(l.filter((u) => !decididas0.has(u.chave)).map((u) => u.chave)), falhou: {}, aFazer: false };
  const vai = async () => {
    if (e.aFazer) return;
    e.aFazer = true;
    try {
      const r = await postCad('passar', { chaves: KD.porPassar(oCaderno()).filter((u) => !e.fora.has(u.chave)).map((u) => u.chave) });
      e.falhou = Object.fromEntries(r.falhou.map((x) => [x.chave, x.porque]));
      if (!r.falhou.length) fecharEcra(); else desenhar();
    } finally { e.aFazer = false; }
  };
  abrirEcra('Passar para o projecto', () => {
    const agora = KD.porPassar(oCaderno());
    if (!agora.length) return cartao(`<h2>Está tudo no projecto</h2><p>O que mudar no caderno volta a aparecer aqui.</p>`);
    const decididas = new Set(KD.decididasPorPassar(oCaderno()).map((u) => u.chave));
    const juntas = new Map();
    for (const u of agora.filter((x) => !decididas.has(x.chave))) juntas.set(igualA(u), [...(juntas.get(igualA(u)) || []), u]);
    const abertas = [...juntas.values()];
    const na = abertas.filter((g) => !e.fora.has(g[0].chave)).length;
    const nd = agora.filter((u) => decididas.has(u.chave) && !e.fora.has(u.chave)).length;
    const n = nd + na;
    const passarTodas = () => { const todas = na < abertas.length; for (const g of abertas) for (const u of g) if (todas) e.fora.delete(u.chave); else e.fora.add(u.chave); desenhar(); };
    const linhaG = (g) => linhaVisto(`${g.flatMap((u) => u.codigos).join(', ')}  ${curto(g[0].frase, 170)}`, !e.fora.has(g[0].chave), () => { const sai = !e.fora.has(g[0].chave); for (const u of g) if (sai) e.fora.add(u.chave); else e.fora.delete(u.chave); desenhar(); }, ['Passa', 'Fica no caderno'], e.falhou[g[0].chave] || '');
    const nuncas = agora.filter((u) => u.folha === 'regras' && u.estado !== 'tirar' && !e.fora.has(u.chave) && caixaDe(u.caixas[0]).marca === 'nunca').length;
    const sitios = [...new Set(agora.filter((u) => decididas.has(u.chave)).map((u) => u.vai))];
    const linhaU = (u) => linhaVisto(`${u.codigos.slice(0, 3).join(', ')}${u.codigos.length > 3 ? '…' : ''}  ${curto(u.frase, 170)}`, !e.fora.has(u.chave), () => { if (e.fora.has(u.chave)) e.fora.delete(u.chave); else e.fora.add(u.chave); desenhar(); }, [NOME_ESTADO[u.estado][0], 'Fica de fora'], e.falhou[u.chave] || (u.caixas.length === 1 && caixaDe(u.caixas[0]).marca === 'depois' ? 'Fica para depois, em Decisões adiadas.' : ''));
    const seg = N().pontos?.seguranca?.texto;
    return `<div class="cd-passar"><p class="lead">Cada decisão vai para o sítio do projecto que passa a mandar nela, e é daí que a IA a lê. O que não tem outro sítio, como os números e o que só vale nesta versão, fica no caderno, e a IA lê-o de lá.</p>${sitios.map((t) => cartao(`<h3>${h(t)}</h3>${t === 'Quem entra, e quem vê o quê' && seg && agora.find((u) => u.folha === 'acessos')?.estado === 'novo' ? `<p class="m">Fica em vez do que lá está agora: «${h(curto(seg, 160))}»</p>` : ''}<div class="w">${agora.filter((u) => u.vai === t && decididas.has(u.chave)).map(linhaU).join('')}</div>`)).join('')}${abertas.length ? cartao(`<h3>Ainda por decidir</h3><p class="m">Ninguém respondeu a estas. As que escolher passam como perguntas em aberto. As outras ficam no caderno.</p><div>${bt(na < abertas.length ? 'Escolher todas' : 'Não passar nenhuma', passarTodas)}</div><div class="w">${abertas.map(linhaG).join('')}</div>`) : ''}${nuncas ? cartao(`<p><b>${nuncas === 1 ? 'Uma regra passa' : `${nuncas} regras passam`} como «nunca muda».</b> ${nuncas === 1 ? 'Vai' : 'Vão'} no princípio de cada pedido à IA, e nada ${nuncas === 1 ? 'a' : 'as'} pode partir. Se alguma pode mudar um dia, marque-a no caderno como «Pode mudar».</p>`, 'ouro') : ''}${cartao(`<div class="fila">${bt(n ? `Passar ${[nd ? conta(nd, 'decisão', 'decisões') : '', na ? conta(na, 'pergunta em aberto', 'perguntas em aberto') : ''].filter(Boolean).join(' e ')}` : 'Nada escolhido', vai, 'p', n ? '' : 'disabled')}</div><p class="m">Se mudar de ideias, mude no caderno e passe outra vez: muda a mesma coisa, não cria outra. O que sair vai para o lixo, de onde se pode recuperar.</p>`)}</div>`;
  });
}

// ---- ver o que os outros marcam -------------------------------------------------------------------------------------
let olhoCad = 0;
const cadernoAVista = () => S.pid && (S.reuniao || S.cadCliente || (S.pag === 'Caderno' && !S.ecra)) && oCaderno();
function vigiarCad() { if (!olhoCad && cadernoAVista()) olhoCad = setTimeout(espreitarCad, oCaderno().escrever?.estado === 'a_fazer' ? 4000 : 6000); }
async function espreitarCad() {
  olhoCad = 0;
  const c = cadernoAVista();
  if (!c) return;
  // Com o campo aberto não se troca a folha debaixo dos dedos de quem escreve.
  const escreve = document.activeElement?.matches?.('.cd textarea,.cd input') || document.querySelector('.sobre') || document.getElementById('janela')?.open || mao || CD.porGuardar;
  if (!document.hidden && !escreve && !CD.aCaminho.length) {
    const pid = S.pid;
    const sub = subDoCaderno();
    const r = await api(`${Q()}/nova/caderno?sub=${encodeURIComponent(sub)}&v=${c.v}`).catch(() => null);
    if (r?.caderno && S.pid === pid && cadernoAVista() && (r.caderno.v !== oCaderno().v || r.caderno.escrever?.agora !== c.escrever?.agora || r.caderno.escrever?.estado !== c.escrever?.estado) && !document.activeElement?.matches?.('.cd textarea')) { S.d.nova.cadernos[sub] = r.caderno; desenhar(); }
  }
  vigiarCad();
}

// ---- as outras vistas ----------------------------------------------------------------------------------------------
const semCad = () => comTexto('Ainda não há caderno neste projecto.', [ac('Começar', () => ir({ vista: 'guiado' }))], '');
const tabsCaderno = {
  Folhas: () => { const c = oCaderno(); return !c ? semCad() : comTexto('Todas as folhas, e quanto falta em cada uma.', [ac('Abrir com o cliente', comecarReuniao), ac('Imprimir, ou guardar em PDF', imprimirCad), ac('Pedir à IA as folhas em falta', () => escreverFolhas(KD.COM_CAIXAS.filter((f) => !KD.daFolha(c, f.id).length && !['pagina', 'qualidades'].includes(f.id)).map((f) => f.id))), ac('Apagar o caderno', () => mudar('caderno_apagar', { sub: S.sub }))], linhas(KD.FOLHAS.filter((f) => f.letra).map((f) => { const { total, feitas } = KD.contar(c, f.id); return { id: f.id, nome: f.nome, desc: f.vai ? `Passa para: ${f.vai}` : 'Fica no caderno, e a IA lê-a daqui', estado: !total ? 'Vazia' : feitas === total ? 'Decidida, feito' : `Falta decidir ${total - feitas} de ${total}`, accoes: [ac('Abrir', async () => { await ir({ vista: 'guiado' }); irFolha(f.id); })] }; }))); },
  Notas: () => { const c = oCaderno(); return !c ? semCad() : comTexto('Tudo o que se escreveu à margem. A IA lê-as com as respostas.', [], linhas(c.notas.slice().reverse().map((n) => { const x = caixaDe(n.caixa); return { id: n.id, nome: curto(n.texto, 160), desc: `${n.cliente ? 'O cliente: ' : ''}${n.por}${x ? `, em ${x.codigo}: ${x.titulo}` : n.folha !== 'livre' ? `, em «${KD.folha(n.folha).nome}»` : ''}${n.privada ? '. Só da equipa.' : ''}`, estado: n.lida ? 'Lida pela IA' : 'Por ler', accoes: [ac('Ir lá', async () => { await ir({ vista: 'guiado' }); irFolha(n.folha, n.caixa); }), ac('Apagar', async () => { await gravarCad('caderno_nota_apagar', { id: n.id }); desenhar(); })] }; }), 'Ainda não há notas.')); },
  Conversas: () => { const c = oCaderno(); return !c ? semCad() : comTexto('Cada vez que o abriu com o cliente, e o que se decidiu nessa altura.', [ac('Abrir com o cliente', comecarReuniao)], c.sessoes.slice().reverse().map((s) => { const l = c.caixas.filter((x) => x.sessao === s.id); return cartao(`<h3>${h(quandoHora(s.em))}${s.com ? `, com ${h(s.com)}` : ''}</h3>${l.length ? filas(l.map((x) => `<b class="cod">${h(x.codigo)}</b> ${h(KD.nomeMarca(x) ? `${KD.nomeMarca(x)}: ` : '')}${h(KD.emFrase(x))}`)) : '<p>Nada ficou marcado.</p>'}`); }).join('') || '<p class="m">Ainda não houve nenhuma.</p>'); },
  'O que a IA lê': () => { const c = oCaderno(); return !c ? semCad() : comTexto('O caderno por palavras, com as respostas e as notas. É isto que vai para a IA.', [ac('Copiar', async () => { await navigator.clipboard.writeText(KD.paraIA(c)); avisar('Copiado.'); }), ac('Pedir à IA que leia as respostas', lerRespostas), ac('Trocar o plano', trocarPlano)], cartao(`<pre class="sq-pal">${h(KD.paraIA(c))}</pre>`)); },
};
/** O caderno em papel, para riscar à mão: uma folha de cada vez, sem o que é só da equipa. O que já se marcou vai marcado. */
function imprimirCad() {
  const c = oCaderno();
  const quadrado = (sim, t) => `<span class="q">${sim ? '☒' : '☐'} ${h(t)}</span>`;
  const linhasP = (n) => '<i class="l"></i>'.repeat(n);
  const umaCx = (x) => {
    const f = KD.folha(x.folha);
    const ops = [...new Set([...lista(f.fixas), ...x.opcoes, ...x.escolha])];
    return `<article class="${x.de === 'proposta' ? 'prop' : ''}"><small>${h(x.codigo)} ${x.quem ? `· ${h(x.quem)}` : ''}</small><h3>${h(x.titulo)}</h3>${[x.texto && h(x.texto), x.contra && `<b>${h(KD.nomeCampo(f.id, 'contra'))}</b> ${h(x.contra)}`, x.feito && `<b>${f.id === 'marcos' ? 'Pronto quando' : 'Feito quando'}</b> ${h(x.feito)}`, x.ese && `<b>E se</b> ${h(x.ese.replace(/^e se\s+/i, ''))}`, x.passa && h(x.passa), x.pesa && `O que pesa: ${h(x.pesa)}`].filter(Boolean).map((t) => `<p>${t}</p>`).join('')}${f.vista === 'estados' ? svgEstados(x.passos) : ''}${f.vista === 'acessos' ? Object.entries(x.ve).map(([p, v]) => `<p><b>${h(p)}</b> ${KD.VE.map(([k, t]) => quadrado(k === v, t)).join(' ')}</p>`).join('') : ''}${ops.length ? `<p>${ops.map((o) => quadrado(x.escolha.includes(o), o)).join(' ')}</p>` : ''}${lista(f.marcas).length ? `<p class="mk">${f.marcas.map(([k, t]) => quadrado(x.marca === k, t)).join(' ')}</p>` : ''}${x.resposta ? `<p><b>${h(x.resposta)}</b></p>` : linhasP(x.ese || f.id === 'perguntas' ? 2 : 1)}</article>`;
  };
  const folhas = KD.FOLHAS.filter((f) => f.letra && KD.daFolha(c, f.id).length);
  const w = window.open('', '_blank');
  if (!w) throw new Error('O navegador não deixou abrir a janela para imprimir. Autorize-a e tente outra vez.');
  w.document.write(`<!doctype html><html lang="pt"><meta charset="utf-8"><title>${h(S.d.projecto.name)}, caderno de decisões</title><style>@page{size:A4 landscape;margin:12mm}body{font:10.5pt/1.4 system-ui,sans-serif;color:#111;margin:0}section{break-after:page}h1{font-size:20pt;margin:0 0 2mm}h2{font-size:17pt;margin:0}h3{font-size:11.5pt;margin:1mm 0}p{margin:0 0 1.4mm}header{margin-bottom:5mm}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm}.g.um{grid-template-columns:1fr}article{border:1.2px solid #222;border-radius:2mm;padding:3mm;break-inside:avoid}.prop{border-style:dashed}small{color:#555}.q{white-space:nowrap;margin-right:2.5mm}.l{display:block;height:7mm;border-bottom:1px dotted #888}.p i{height:9mm}svg{max-width:100%;height:auto;min-width:0!important}svg rect{fill:#fff;stroke:#222}svg text{font-size:12px}svg .fio{fill:none;stroke:#222}svg .desvio{stroke-dasharray:5 4}</style><body><section><h1>${h(S.d.projecto.name)}</h1><p>Caderno de decisões, ${new Date().toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' })}.</p><p>Marque uma resposta em cada caixa, ou risque e escreva por cima. A linha a cheio já estava no plano ou no projecto. A tracejada é uma proposta. O código de cada caixa serve para falar dela.</p>${folhas.map((f) => `<p>${h(f.nome)}: ${KD.daFolha(c, f.id).length}</p>`).join('')}</section>${folhas.map((f) => `<section><header><h2>${h(f.nome)}</h2><p>${h(f.pergunta)}</p></header><div class="g ${['estados', 'acessos'].includes(f.id) ? 'um' : ''}">${KD.daFolha(c, f.id).map(umaCx).join('')}</div></section>`).join('')}<div class="p"><h2>Notas</h2>${linhasP(16)}</div></body></html>`);
  w.document.close();
  setTimeout(() => w.print(), 400);
}
const trocarPlano = () => janela('Trocar o plano', [{ id: 'texto', nome: 'O plano novo', tipo: 'texto', linhas: 10, obrigatorio: true }, { id: 'ia', nome: 'E as folhas?', tipo: 'escolha', opcoes: [['', 'Só trocar o texto'], ['1', 'A IA escreve o que o plano novo traz a mais']] }], (v) => postCad('plano', { texto: v.texto, ia: v.ia === '1' }), { texto: 'O que já se decidiu não muda.' });
/** No ecrã do cliente: o convite para decidir. */
const cartoesCadernoCliente = () => Object.entries(N().cadernos || {}).filter(([, c]) => veioCliente() || c.partilhado).map(([sub, c]) => {
  const { total, feitas } = KD.contar(c);
  const abrir = () => { S.cadCliente = { sub }; CD.f = folhasVisiveis()[0].id; desenhar(); window.scrollTo(0, 0); };
  return cartao(`<p class="m">Para decidir consigo</p><h2>${feitas} de ${total} decisões tomadas${sub ? `, em ${h(nomeSub(sub))}` : ''}</h2><p>Marque o que fica, o que espera e o que sai. Escreva o que quiser à margem. Guarda sozinho.</p>${bt('Abrir o caderno', abrir, 'p')}`);
}).join('');
