/**
 * Nova plataforma, Caderno: as decisões por tomar, em folhas de caixas para marcar, sozinho ou com o
 * cliente à frente. O modelo está em caderno.js; o que uma decisão faz ao projecto, em lib/nova-caderno.js.
 *
 * Marcar é um toque e guarda logo, sem esperar pela página: duas pessoas podem marcar o mesmo caderno ao
 * mesmo tempo, cada uma no seu aparelho. Escrever no caderno não muda o projecto: isso é «Passar para o
 * projecto», que se lê antes.
 */
/* eslint-disable no-unused-vars, no-undef */
const KD = window.Caderno;
const CD = { f: '', quem: '', faltam: false, nota: '', caneta: false, relogio: 0, aCaminho: [], porGuardar: null };
const veioCliente = () => Boolean(N().cliente);
const comCliente = () => S.reuniao || ehCliente();
const subDoCaderno = () => (S.cadCliente ? S.cadCliente.sub : S.sub);
const oCaderno = () => N().cadernos?.[subDoCaderno()] || null;
const folhaAgora = () => KD.folha(CD.f) || KD.folha('pagina');
const caixaDe = (id) => oCaderno()?.caixas.find((x) => x.id === id);
const COR_QUEM = (c, quem) => { const i = lista(c.personas).findIndex((p) => p.toLowerCase() === String(quem || '').toLowerCase()); return i < 0 ? '' : `cor${(i % 4) + 1}`; };
/** O cliente não tem folhas vazias, nem o que é trabalho da equipa. */
const folhasVisiveis = () => { const c = oCaderno(); return KD.FOLHAS.filter((f) => f.resumo || f.livre || !comCliente() || KD.daFolha(c, f.id).length); };

// ---- guardar ----------------------------------------------------------------------------------
let filaCad = Promise.resolve();
/** Uma resposta ou uma nota. Vê-se logo, e guarda-se atrás; se não ficar guardada, a página volta ao que lá está. */
function gravarCad(op, args) {
  const pid = S.pid;
  const sub = subDoCaderno();
  const cliente = veioCliente();
  if (op === 'caderno_marcar') CD.aCaminho.push(args);
  const r = filaCad.then(async () => {
    const x = await api(cliente ? `${Q()}/nova/cliente` : `${Q()}/nova`, { method: 'POST', body: { op: cliente ? `${op}_cliente` : op, args: { sub, ...args } } });
    if (S.pid === pid) S.d.nova = x.nova;
    return x;
  }).finally(() => {
    // A resposta a um toque não apaga os toques que vieram depois dele, e que ainda vão a caminho.
    CD.aCaminho = CD.aCaminho.filter((y) => y !== args);
    for (const y of [...CD.aCaminho, ...(CD.porGuardar ? [{ id: CD.porGuardar.id, [CD.porGuardar.k]: CD.porGuardar.v }] : [])]) if (caixaDe(y.id)) Object.assign(caixaDe(y.id), y);
  });
  filaCad = r.catch(() => null);
  return r.catch(async (e) => { esquecer('nova'); await ler('nova'); desenhar(); throw e; });
}
function marcarCaixa(id, muda) {
  const c = caixaDe(id);
  if (!c) return;
  Object.assign(c, muda, { por: S.user?.name || '', cliente: veioCliente() });
  pintarCx(id);
  correr(() => gravarCad('caderno_marcar', { id, ...muda }));
}
/** Só a caixa em que se tocou volta a desenhar-se: o resto da folha não salta. */
function pintarCx(id) {
  const el = document.querySelector(`[data-cx="${CSS.escape(id)}"]`);
  const c = caixaDe(id);
  if (!el || !c) return;
  const foco = document.activeElement?.closest?.('[data-cx]') === el ? document.activeElement.dataset.cd || document.activeElement.dataset.cdv : '';
  const novo = document.createElement('div');
  novo.innerHTML = desenharCaixa(c);
  el.replaceWith(novo.firstElementChild);
  if (foco) document.querySelector(`[data-cx="${CSS.escape(id)}"] [data-cd="${CSS.escape(foco)}"],[data-cx="${CSS.escape(id)}"] [data-cdv="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  crescerCad();
  dizerCad();
}
/** As contagens, sem voltar a desenhar a folha. */
function dizerCad() {
  const c = oCaderno();
  if (!c) return;
  for (const el of document.querySelectorAll('[data-conta]')) { const { total, feitas } = KD.contar(c, el.dataset.conta); el.textContent = el.dataset.conta ? (total ? (feitas === total ? '✓' : `${feitas}/${total}`) : '') : `${feitas} de ${total}`; }
  const b = document.querySelector('[data-progresso]');
  if (b) { const { total, feitas } = KD.contar(c); b.style.width = `${total ? Math.round((feitas / total) * 100) : 0}%`; }
  const a = document.querySelector('[data-aviso-folha]');
  if (a) a.innerHTML = avisoFolha(c, folhaAgora());
}
const assentarCad = () => { dizerCad(); crescerCad(); vigiarCad(); for (const x of document.querySelectorAll('.cd-folhas [aria-pressed=true]')) x.parentElement.scrollLeft = Math.max(0, x.offsetLeft - x.parentElement.offsetLeft - 40); };
const crescerCad = () => { for (const el of document.querySelectorAll('.cd textarea[data-cdv],.cd textarea[data-nota]')) { el.style.height = '0px'; el.style.height = `${el.scrollHeight + 2}px`; } };

// ---- uma caixa -----------------------------------------------------------------------------------
const chipCad = (k, v, on, plano) => `<button type="button" class="cd-op ${plano ? 'plano' : ''}" data-cd="${k}:${h(v)}" aria-pressed="${on}">${h(v)}</button>`;
function opcoesDe(c) {
  const f = KD.folha(c.folha);
  const l = [...lista(f.fixas), ...c.opcoes.filter((o) => !lista(f.fixas).includes(o))];
  // Nas fases, o que se entrega está todo escolhido até alguém tirar alguma coisa.
  const on = (o) => (f.todas && !c.escolha.length ? true : c.escolha.includes(o));
  return l.map((o) => chipCad('escolha', o, on(o), c.plano.includes(o))).join('');
}
/** Um campo só leva o nome por cima quando já tem texto: vazio, o nome está lá dentro, e a folha lê-se de uma vez. */
const campoCad = (k, valor, rotulo) => `<label class="cd-campo ${k === 'outro' ? 'curto' : ''}">${valor && (k !== 'outro' || rotulo === 'Semanas') ? `<span>${h(rotulo)}</span>` : ''}<textarea rows="1" data-cdv="${k}" aria-label="${h(rotulo)}" placeholder="${h(rotulo)}${/[.…?]$/.test(rotulo) ? '' : '…'}">${h(valor)}</textarea></label>`;
const ORIGEM = { plano: 'Do plano', proposta: 'Proposta', projecto: 'Já no projecto', nova: 'Nova' };
function notasDe(c, id) {
  const l = c.notas.filter((n) => n.caixa === id && !(comCliente() && n.privada));
  return l.map((n) => `<button type="button" class="cd-nota ${n.tipo}" data-cd="nota:${h(n.id)}"><b>${h(KD.TIPOS_NOTA.find(([k]) => k === n.tipo)[1])}</b>${n.privada ? ' <i>só da equipa</i>' : ''}<span>${h(n.texto)}</span><small>${h(n.por)}</small></button>`).join('');
}
function desenharCaixa(c) {
  const k = oCaderno();
  const f = KD.folha(c.folha);
  const op = opcoesDe(c);
  const nova = f.porCima && c.resposta;
  const falta = KD.porDizer(c);
  const linhasT = [
    c.texto && !(f.id === 'pagina' && nova) && `<p>${KD.nomeCampo(f.id, 'texto') !== 'Em mais palavras' && f.id !== 'pagina' ? `<b>${h(KD.nomeCampo(f.id, 'texto'))}</b> ` : ''}${h(c.texto)}</p>`,
    c.contra && `<p class="contra"><b>${h(KD.nomeCampo(f.id, 'contra'))}</b> ${h(c.contra)}</p>`,
    c.passa && f.id === 'volta' && `<p class="m">${c.tipo === 'pessoa' ? '→' : '←'} ${h(c.passa)}</p>`,
    f.id === 'casos' && c.quem && `<p class="m">${h(c.quem)}</p>`,
    f.id === 'guarda' && c.quem && `<p class="m">De quem: ${h(c.quem)}</p>`,
    c.feito && `<p><b>${f.id === 'marcos' ? 'Pronto quando' : 'Feito quando'}</b> ${h(c.feito)}</p>`,
    c.ese && `<p><b>E se</b> ${h(c.ese.replace(/^e se\s+/i, ''))}</p>`,
    c.pesa && `<p class="m">O que pesa: ${h(c.pesa)}</p>`, c.dono && `<p class="m">Quem decide: ${h(c.dono)}</p>`, c.pede && `<p class="m">Pedem-no: ${h(c.pede)}</p>`,
    c.grupo && f.id === 'depois' && `<p class="m">${h(c.grupo)}</p>`,
    c.porque && c.de === 'proposta' && !comCliente() && `<p class="m">Porquê: ${h(c.porque)}</p>`,
  ].filter(Boolean).join('');
  const rotulo = f.rotuloResposta || (f.porCima ? 'Escreva por cima' : c.ese ? 'A vossa resposta' : 'Por palavras');
  const temOutro = (f.uma && f.id !== 'qualidades') || f.rotuloOutro || ['falhas', 'regras'].includes(f.id);
  const campos = [
    op || temOutro ? `<div class="cd-ops" role="group" aria-label="${h(f.rotuloOpcoes || 'Respostas')}">${f.rotuloOpcoes ? `<span class="m">${h(f.rotuloOpcoes)}</span>` : ''}${op}${temOutro ? campoCad('outro', c.outro, f.rotuloOutro || (f.id === 'regras' ? 'Outra pessoa' : 'Outra')) : ''}</div>` : '',
    ['volta', 'percurso', 'estados', 'depois', 'marcos', 'qualidades', 'numeros'].includes(f.id) && !c.resposta ? '' : campoCad('resposta', c.resposta, rotulo),
  ].join('');
  const quem = KD.decidida(c) && c.por ? `<small class="m">${c.cliente ? 'O cliente: ' : ''}${h(c.por)}</small>` : '';
  return `<article class="cd-cx ${c.de === 'proposta' ? 'prop' : ''} ${KD.decidida(c) ? 'feita' : ''} ${['sai'].includes(c.marca) ? 'fora' : ''} ${COR_QUEM(k, c.quem)}" data-cx="${h(c.id)}">
<header><b class="cod">${h(c.codigo)}</b><span class="m">${ORIGEM[c.de]}${c.ref ? `, ${h(c.ref)}` : ''}</span>${ehCliente() ? '' : `<button type="button" class="cd-mais" data-cd="editar:" aria-label="Mudar a caixa ${h(c.codigo)}">Mudar</button>`}</header>
<h3>${nova && f.id !== 'pagina' ? `<s>${h(c.titulo)}</s> ${h(c.resposta)}` : h(c.titulo)}</h3>${nova && f.id === 'pagina' ? `<p><s>${h(c.texto)}</s></p>` : ''}${linhasT}
${f.vista === 'estados' ? `<div class="cd-desenho">${svgEstados(c.passos)}</div>` : ''}${f.vista === 'acessos' ? acessosDe(k, c) : ''}
${campos}${falta ? `<p class="cd-falta">${h(falta)}</p>` : ''}${notasDe(k, c.id)}${CD.nota === c.id ? novaNotaDe() : ''}
<footer>${lista(f.marcas).length ? `<div class="cd-marcas" role="group" aria-label="O que se decide em ${h(c.codigo)}">${f.marcas.map(([v, t]) => `<button type="button" data-cd="marca:${v}" aria-pressed="${c.marca === v}">${h(t)}</button>`).join('')}</div>` : ''}<span class="cd-pe">${quem}${CD.nota === c.id ? '' : '<button type="button" class="cd-mais" data-cd="notar:">+ Nota</button>'}</span></footer></article>`;
}
const acessosDe = (k, c) => `<div class="cd-acessos">${[...new Set([...k.personas, ...Object.keys(c.ve)])].map((p) => `<div class="${COR_QUEM(k, p)}"><b>${h(p)}</b><div class="cd-ops">${KD.VE.map(([v, t]) => `<button type="button" class="cd-op" data-cd="ve:${h(`${p}|${v}`)}" aria-pressed="${c.ve[p] === v}">${h(t)}</button>`).join('')}</div></div>`).join('')}</div>`;
/** Uma nota escreve-se ali mesmo. `n`: a que se está a mudar. */
function novaNotaDe(n = null) {
  return `<div class="cd-notar" data-notar="${h(n?.id || '')}"><textarea rows="2" data-nota placeholder="Escreva à vontade. A IA lê as notas com as respostas." aria-label="Nota">${h(n?.texto || '')}</textarea><div class="cd-ops">${KD.TIPOS_NOTA.map(([k, t]) => `<button type="button" class="cd-op" data-cd="tipo:${k}" aria-pressed="${(n?.tipo || 'nota') === k}">${t}</button>`).join('')}${veioCliente() || S.reuniao ? '' : `<button type="button" class="cd-op" data-cd="privada:" aria-pressed="${Boolean(n?.privada)}">Só a equipa vê</button>`}</div><div class="fila junta"><button type="button" class="s" data-cd="guardarnota:">Guardar</button>${n && !veioCliente() ? '<button type="button" class="k" data-cd="apagarnota:">Apagar</button>' : ''}<button type="button" class="k" data-cd="largarnota:">Cancelar</button></div></div>`;
}

// ---- o que se faz numa caixa ------------------------------------------------------------------------
const FAZ_CAD = {
  marca: (id, v) => { const c = caixaDe(id); marcarCaixa(id, { marca: c.marca === v ? '' : v }); },
  escolha: (id, v) => {
    const c = caixaDe(id);
    const f = KD.folha(c.folha);
    const antes = f.todas && !c.escolha.length ? [...c.opcoes] : c.escolha;
    const tem = antes.includes(v);
    marcarCaixa(id, { escolha: f.uma ? (tem ? [] : [v]) : tem ? antes.filter((x) => x !== v) : [...antes, v] });
  },
  ve: (id, v) => { const i = v.lastIndexOf('|'); const c = caixaDe(id); marcarCaixa(id, { ve: { ...c.ve, [v.slice(0, i)]: v.slice(i + 1) } }); },
  notar: (id) => { const antes = CD.nota; CD.nota = id; if (antes && caixaDe(antes)) pintarCx(antes); pintarCx(id); document.querySelector('[data-nota]')?.focus(); },
  largarnota: (id) => { CD.nota = ''; if (id) pintarCx(id); else desenhar(); },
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
    desenhar();
  },
  apagarnota: async (id, v, el) => { const n = el.closest('[data-notar]').dataset.notar; CD.nota = ''; await gravarCad('caderno_nota_apagar', { id: n }); desenhar(); },
  nota: (id, v, el) => { const n = oCaderno().notas.find((x) => x.id === v); if (!n || (veioCliente() && !n.cliente)) return; const d = document.createElement('div'); d.innerHTML = novaNotaDe(n); el.replaceWith(d.firstElementChild); crescerCad(); document.querySelector('[data-nota]')?.focus(); },
  editar: (id) => editarCaixa(caixaDe(id)),
};
document.addEventListener('click', (ev) => {
  const el = ev.target.closest?.('.cd [data-cd]');
  if (!el) return;
  const i = el.dataset.cd.indexOf(':');
  correr(() => FAZ_CAD[el.dataset.cd.slice(0, i)](el.closest('[data-cx]')?.dataset.cx || '', el.dataset.cd.slice(i + 1), el));
});
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if (!el.matches?.('.cd textarea')) return;
  el.style.height = '0px'; el.style.height = `${el.scrollHeight + 2}px`;
  const id = el.closest('[data-cx]')?.dataset.cx;
  if (!el.dataset.cdv || !id) return;
  Object.assign(caixaDe(id), { [el.dataset.cdv]: el.value });
  clearTimeout(CD.relogio);
  CD.porGuardar = { id, k: el.dataset.cdv, v: el.value };
  CD.relogio = setTimeout(guardarEscrita, 900);
});
function guardarEscrita() {
  clearTimeout(CD.relogio);
  const p = CD.porGuardar;
  CD.porGuardar = null;
  if (p) correr(async () => { await gravarCad('caderno_marcar', { id: p.id, [p.k]: p.v }); dizerCad(); });
}
document.addEventListener('focusout', (ev) => {
  if (!ev.target.matches?.('.cd textarea[data-cdv]')) return;
  const id = ev.target.closest('[data-cx]')?.dataset.cx;
  guardarEscrita();
  // Escrever por cima muda o título, e responder ao «E se» tira o aviso: vê-se quando se sai do campo.
  setTimeout(() => { if (id && document.activeElement?.closest?.('[data-cx]')?.dataset.cx !== id) pintarCx(id); }, 60);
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
  if (outros.length > 1) { b('↑ Antes', async () => { await gravarCad('caderno_ordem', { id: c.id, por: -1 }); desenhar(); }); b('↓ Depois', async () => { await gravarCad('caderno_ordem', { id: c.id, por: 1 }); desenhar(); }); }
  b('Apagar', () => mudar('caderno_caixa_apagar', { sub: S.sub, id: c.id }));
}

// ---- as folhas ----------------------------------------------------------------------------------------
function avisoFolha(c, f) {
  if (f.id === 'regras') { const r = KD.resumo(c); if (r.demais) return `<p class="cd-falta">Já são ${r.nunca.length} as que nunca mudam. Com mais de sete, ninguém as sabe de cor: quais podem mudar?</p>`; }
  if (f.id === 'depois') { const n = KD.daFolha(c, 'depois').filter((x) => x.marca === 'fica').length; if (n) return `<p class="cd-falta">Puxou ${conta(n, 'coisa', 'coisas')} para agora. O que sai em troca?</p>`; }
  if (f.id === 'ferramentas' && KD.contar(c, 'regras').feitas < KD.contar(c, 'regras').total) return '<p class="cd-falta">Ainda há regras por decidir. As ferramentas escolhem-se no fim: uma regra que sai leva consigo o que ela pedia.</p>';
  return '';
}
/** Um percurso em raias: quem faz, da esquerda para a direita. */
function percursoCad(c, l) {
  const grupos = [...new Set(l.map((x) => x.grupo))];
  return grupos.map((g) => {
    const deles = l.filter((x) => x.grupo === g);
    const quem = [...new Set(deles.map((x) => x.quem || 'Quem?'))];
    return `<section class="cd-raias"><h3>${h(g || 'O percurso')}</h3><div class="cd-rolo"><div class="cd-grelha" style="grid-template-columns:104px repeat(${deles.length},172px)">${quem.map((q, i) => `<b class="cd-raia ${COR_QUEM(c, q)}" style="grid-row:${i + 1}">${h(q)}</b>`).join('')}${deles.map((x, i) => `<div style="grid-row:${quem.indexOf(x.quem || 'Quem?') + 1};grid-column:${i + 2}">${desenharCaixa(x)}</div>`).join('')}</div></div></section>`;
  }).join('');
}
function voltaCad(c, l) {
  const col = (t, tipo, frase) => { const x = l.filter((y) => y.tipo === tipo); return `<section class="cd-coluna ${tipo}"><h3>${t}</h3><p class="m">${frase}</p>${x.map(desenharCaixa).join('') || '<p class="m">Ninguém, por agora.</p>'}</section>`; };
  return `<div class="cd-volta">${col('Quem usa', 'pessoa', 'As pessoas, e o que lhe pedem.')}${col(h(S.d.projecto?.name || 'A aplicação'), 'nosso', 'O que é nosso, e não se compra a ninguém.')}${col('De fora', 'fora', 'Serviços de outros. Podem trocar-se.')}</div>`;
}
function resumoCad(c) {
  const r = KD.resumo(c);
  const bloco = (t, sub, l, frase = KD.emFrase) => cartao(`<h3>${t}</h3><p class="m">${sub}</p>${l.length ? `<div class="w">${l.map((x) => `<button type="button" class="r" ${faz(() => irFolha(x.folha, x.id))}><span><b class="cod">${h(x.codigo)}</b> ${h(frase(x))}</span></button>`).join('')}</div>` : '<p>Ainda nada.</p>'}`);
  return `<div class="cd-resumo">${bloco('Nunca muda', 'As regras. No máximo sete.', r.nunca, KD.valor)}${bloco('Fica, e é obrigatório', 'Sem isto, a primeira versão não prova nada.', r.fica)}${bloco('Só nesta versão, e os números', 'Podem mudar depois, sem mexer nas regras.', [...r.versao, ...r.numeros, ...r.escolhido])}${bloco('Sai, ou fica para depois', 'Não se faz agora.', r.fora, (x) => `${x.titulo}${x.marca === 'depois' ? ' (depois)' : ''}`)}${bloco('Por responder', 'O que só alguém sabe.', [...r.perguntar, ...r.semResposta.filter((x) => !r.perguntar.includes(x))], (x) => (KD.porDizer(x) ? `${x.titulo}. ${KD.porDizer(x)}` : x.titulo))}${bloco('Ferramentas a procurar', 'Pela ordem em que podem deitar o plano abaixo.', r.procurar, (x) => x.titulo)}</div>`;
}
/** A folha livre: notas que se arrastam, e uma caneta. No telemóvel as notas ficam umas por baixo das outras. */
function livreCad(c) {
  const l = c.notas.filter((n) => n.folha === 'livre' && !n.caixa && !(comCliente() && n.privada));
  const eq = !veioCliente();
  return `<div class="cd-livre-barra fila junta"><button type="button" class="s" data-cl="nota">+ Nota</button>${eq ? `<button type="button" class="k" data-cl="caneta" aria-pressed="${CD.caneta}">${CD.caneta ? 'Parar de riscar' : 'Riscar'}</button>${c.riscos.length ? '<button type="button" class="k" data-cl="desfazer">Desfazer o último risco</button><button type="button" class="k" data-cl="limpar">Limpar os riscos</button>' : ''}` : ''}<span class="m">A IA lê as notas. Os riscos ficam para as pessoas.</span></div>
${CD.nota === 'livre' ? novaNotaDe() : ''}<div class="cd-papel ${CD.caneta ? 'riscar' : ''}" data-papel><svg aria-hidden="true">${c.riscos.map((r) => `<polyline points="${pontosDe(r)}"></polyline>`).join('')}<polyline data-risco points=""></polyline></svg>${l.map((n) => `<div class="cd-solta" data-solta="${h(n.id)}" style="left:${n.x}%;top:${n.y}px">${notasUma(n)}</div>`).join('')}${l.length || c.riscos.length ? '' : '<p class="m cd-vazio">Uma ideia, um receio, uma pergunta. Escreva-os aqui, com os códigos das caixas.</p>'}</div>`;
}
const notasUma = (n) => `<button type="button" class="cd-nota ${n.tipo}" data-cd="nota:${h(n.id)}"><b>${h(KD.TIPOS_NOTA.find(([k]) => k === n.tipo)[1])}</b>${n.privada ? ' <i>só da equipa</i>' : ''}<span>${h(n.texto)}</span><small>${n.cliente ? 'O cliente: ' : ''}${h(n.por)}</small></button>`;
const pontosDe = (r) => { let s = ''; for (let i = 0; i < r.length; i += 2) s += `${r[i]},${r[i + 1]} `; return s; };
const NO_LIVRE = {
  nota: () => { const l = oCaderno().notas.filter((n) => n.folha === 'livre' && !n.caixa).length; CD.nota = 'livre'; CD.sitio = { x: 3 + (l % 4) * 24, y: 16 + Math.floor(l / 4) * 150 }; desenhar(); document.querySelector('[data-nota]')?.focus(); },
  caneta: () => { CD.caneta = !CD.caneta; desenhar(); },
  desfazer: async () => { await gravarCad('caderno_riscar', { apagar: 'um' }); desenhar(); },
  limpar: () => confirmar('Limpar os riscos?', 'As notas ficam. Os riscos não voltam.', async () => { await gravarCad('caderno_riscar', { apagar: 'tudo' }); desenhar(); }, 'Limpar'),
};
document.addEventListener('click', (ev) => { const b = ev.target.closest?.('[data-cl]'); if (b) correr(() => NO_LIVRE[b.dataset.cl]()); });
let mao = null;
document.addEventListener('pointerdown', (ev) => {
  const papel = ev.target.closest?.('[data-papel]');
  if (!papel || ev.button) return;
  const r = papel.getBoundingClientRect();
  if (CD.caneta && !veioCliente()) { ev.preventDefault(); mao = { risco: [Math.round(ev.clientX - r.left), Math.round(ev.clientY - r.top)], papel }; return; }
  const s = ev.target.closest('[data-solta]');
  if (s && ev.pointerType !== 'touch' && !ev.target.closest('textarea,[data-notar]') && !(veioCliente())) mao = { solta: s, papel, x: ev.clientX, y: ev.clientY, l: s.offsetLeft, t: s.offsetTop, anda: false };
});
window.addEventListener('pointermove', (ev) => {
  if (!mao) return;
  const r = mao.papel.getBoundingClientRect();
  if (mao.risco) {
    const [x, y] = [Math.round(ev.clientX - r.left), Math.round(ev.clientY - r.top)];
    const n = mao.risco.length;
    if (Math.hypot(x - mao.risco[n - 2], y - mao.risco[n - 1]) > 4 && n < 780) { mao.risco.push(x, y); mao.papel.querySelector('[data-risco]').setAttribute('points', pontosDe(mao.risco)); }
    return;
  }
  if (!mao.anda && Math.hypot(ev.clientX - mao.x, ev.clientY - mao.y) < 6) return;
  mao.anda = true;
  mao.solta.style.left = `${Math.max(0, Math.min(92, ((mao.l + ev.clientX - mao.x) / r.width) * 100))}%`;
  mao.solta.style.top = `${Math.max(0, mao.t + ev.clientY - mao.y)}px`;
});
window.addEventListener('pointerup', () => {
  const m = mao;
  mao = null;
  if (m?.risco?.length >= 4) correr(async () => { await gravarCad('caderno_riscar', { risco: m.risco }); desenhar(); });
  if (m?.anda) { window.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); }, { capture: true, once: true }); setTimeout(() => window.dispatchEvent(new Event('fim')), 0); correr(() => gravarCad('caderno_nota', { id: m.solta.dataset.solta, x: parseFloat(m.solta.style.left), y: Math.round(parseFloat(m.solta.style.top)) })); }
});

function umaFolha(c, f) {
  if (f.resumo) return resumoCad(c);
  if (f.livre) return livreCad(c);
  let l = KD.daFolha(c, f.id);
  const todas = l.length;
  const quem = [...new Set(l.map((x) => x.quem).filter(Boolean))];
  if (f.id === 'casos' && CD.quem && quem.includes(CD.quem)) l = l.filter((x) => x.quem === CD.quem);
  if (CD.faltam && !f.vista) l = l.filter((x) => !KD.decidida(x) || KD.porDizer(x));
  const filtros = f.vista || !todas ? '' : `<div class="cd-ops">${f.id === 'casos' && quem.length > 1 ? [['', 'Todos'], ...quem.map((q) => [q, q])].map(([k, t]) => `<button type="button" class="cd-op ${COR_QUEM(c, k)}" aria-pressed="${CD.quem === k}" ${faz(() => { CD.quem = k; desenhar(); })}>${h(t)}</button>`).join('') : ''}<button type="button" class="cd-op" aria-pressed="${CD.faltam}" ${faz(() => { CD.faltam = !CD.faltam; desenhar(); })}>Só o que falta</button></div>`;
  const dentro = !todas ? `<p class="m">Esta folha está vazia.${ehCliente() ? '' : ' Escreva a primeira caixa, ou peça à IA que a escreva a partir do plano.'}</p>` : !l.length ? '<p>Está tudo respondido nesta folha.</p>' : f.vista === 'percurso' ? percursoCad(c, l) : f.vista === 'volta' ? voltaCad(c, l) : `<div class="cd-caixas ${['estados', 'acessos'].includes(f.id) ? 'largas' : ''}">${l.map(desenharCaixa).join('')}</div>`;
  const soltas = c.notas.filter((n) => n.folha === f.id && !n.caixa && !(comCliente() && n.privada));
  return `<div data-aviso-folha>${avisoFolha(c, f)}</div>${filtros}${dentro}${soltas.map((n) => notasUma(n)).join('')}${ehCliente() ? '' : `<div class="fila">${f.nova === false ? '' : bt(`+ Caixa em «${f.nome}»`, () => editarCaixa(null, f.id), 's')}${S.reuniao || ['pagina', 'qualidades'].includes(f.id) ? '' : bt(todas ? 'Pedir mais à IA' : 'Pedir à IA que a escreva', () => escreverFolhas([f.id]), 'k')}</div>`}`;
}
const irFolha = (f, id = '') => { guardarEscrita(); CD.f = f; CD.nota = ''; CD.caneta = false; if (!ehCliente()) window.history.replaceState(null, '', endereco()); desenhar(); if (id) document.querySelector(`[data-cx="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'center' }); else if (S.reuniao || ehCliente()) window.scrollTo(0, 0); };
function navFolhas(c) {
  const f = folhaAgora();
  const visiveis = folhasVisiveis();
  const grupos = KD.GRUPOS.filter(([g]) => visiveis.some((x) => x.g === g));
  return `<nav class="abas" aria-label="Partes do caderno">${grupos.map(([g, t]) => `<button type="button" class="t" aria-pressed="${f.g === g}" ${faz(() => irFolha(visiveis.find((x) => x.g === g).id))}>${t}</button>`).join('')}</nav>${visiveis.filter((x) => x.g === f.g).length > 1 ? `<nav class="cd-folhas" aria-label="Folhas">${visiveis.filter((x) => x.g === f.g).map((x) => `<button type="button" class="cd-op" aria-pressed="${x === f}" ${faz(() => irFolha(x.id))}>${h(x.nome)}${x.letra ? ` <small data-conta="${x.id}"></small>` : ''}</button>`).join('')}</nav>` : ''}`;
}

// ---- a página -------------------------------------------------------------------------------------------
const postCad = async (accao, mais = {}) => { const r = await api(`${Q()}/nova/caderno`, { method: 'POST', body: { accao, sub: S.sub, ...mais } }); S.d.nova = r.nova; esquecer('historico', 'projecto'); if (r.aviso) avisar(r.aviso); await carregar(); vigiarCad(); return r; };
const escreverFolhas = (folhas) => postCad('escrever', { folhas });
function comecarCad() {
  const docs = doProjecto('documents');
  return cartao(`<h2>Decidir tudo antes de construir, com quem sabe</h2><p>Um plano parece completo até alguém ter de escolher. O caderno transforma-o em caixas para marcar: o que nunca muda, o que fica para depois, e o que acontece se correr mal. Marca-se com o cliente à frente, e cada resposta passa para o sítio certo do projecto.</p>
<label class="campo" for="cd-plano">O plano, a proposta, ou as notas da conversa</label><textarea id="cd-plano" rows="7" placeholder="Cole aqui o texto. Não precisa de estar arrumado."></textarea>
${docs.length ? `<label class="campo">Ou um documento que já está na Biblioteca<select id="cd-doc"><option value="">Nenhum</option>${docs.map((d) => `<option value="${h(d.id)}">${h(nomeDoc(d))}</option>`).join('')}</select></label>` : ''}
<div class="fila">${bt('Escrever o caderno com a IA', () => abrirCad(true), 'p')}${bt('Começar só com o que o projecto já diz', () => abrirCad(false), 's')}</div><p class="m">A IA escreve uma folha de cada vez, e demora alguns minutos. O que o plano diz fica a cheio; o que é ideia dela fica a tracejado, à espera do seu sim.</p>`);
}
async function abrirCad(ia) {
  const texto = campoDe('cd-plano');
  const documento = document.getElementById('cd-doc')?.value || '';
  await postCad('comecar', { ia, texto, documento });
}
function aEscreverCad(c) {
  const w = c.escrever;
  if (!w) return '';
  const total = KD.COM_CAIXAS.length - 2;
  const parou = w.estado === 'a_fazer' && Date.now() - Date.parse(w.mexeu || 0) > 6 * 60000;
  if (w.estado === 'a_fazer' && !parou) return cartao(`<div class="fila entre"><p role="status"><b>A IA está a escrever: ${h(KD.folha(w.agora)?.nome || '')}.</b> ${w.faltam.length > 1 ? `Faltam ${w.faltam.length} folhas. ` : ''}Pode ir marcando as que já lá estão.</p>${bt('Parar', () => postCad('parar'))}</div><progress max="${total}" value="${Math.max(0, total - w.faltam.length)}" aria-label="Folhas escritas"></progress>`);
  if (w.estado === 'parado' || parou) return cartao(`<h3>A IA parou a meio</h3><p>${h(w.erro || 'Deixou de responder.')} O que já escreveu ficou.</p><div class="fila">${bt('Continuar', () => escreverFolhas(w.faltam), 'p')}${/chave|liga|saldo|limite/i.test(w.erro) ? bt('Ver a ligação da IA', () => ir({ pag: 'Definições', tab: 'IA' }), 's') : ''}${bt('Fica assim', () => postCad('parar'))}</div>`, 'laranja');
  return w.mal.length ? cartao(`<h3>${conta(w.mal.length, 'folha ficou', 'folhas ficaram')} por escrever</h3>${filas(w.mal.map(h))}<div class="fila">${bt('Tentar outra vez', () => escreverFolhas(KD.COM_CAIXAS.filter((f) => w.mal.some((m) => m.startsWith(f.nome))).map((f) => f.id)), 's')}${bt('Fica assim', () => postCad('parar'))}</div>`, 'laranja') : '';
}
function cartaoLeitura(c) {
  const r = c.leitura;
  if (!r || (!r.resumo && !r.conversa.length)) return '';
  const novas = c.caixas.filter((x) => x.de === 'proposta' && x.porque && !KD.decidida(x));
  return cartao(`<details open><summary>O que a IA leu nas respostas, ${h(quandoHora(r.em))}</summary>${r.resumo ? `<p>${h(r.resumo)}</p>` : ''}${novas.length ? `<div class="w">${novas.slice(0, 8).map((x) => linhaSimples(`<b class="cod">${h(x.codigo)}</b> ${h(x.titulo)}`, 'Decidir', () => irFolha(x.folha, x.id), x.porque)).join('')}</div>` : ''}${r.conversa.length ? `<p><b>Para perguntar na próxima conversa</b></p>${filas(r.conversa.map(h))}` : ''}</details>`);
}
const lerRespostas = async () => { avisar('A IA está a ler as respostas e as notas…'); const r = await postCad('ler'); return r; };
function guiadoCaderno() {
  const c = oCaderno();
  if (!c) return comecarCad();
  const f = folhaAgora();
  const { total, feitas } = KD.contar(c);
  const passa = KD.porPassar(c).length;
  const novas = c.caixas.filter((x) => KD.decidida(x) && (!c.leitura || x.em > c.leitura.em)).length + c.notas.filter((n) => !n.lida).length;
  setTimeout(assentarCad, 0);
  return `<div class="cd">${aEscreverCad(c)}${cartao(`<div class="fila entre"><div><h2><span data-conta="">${feitas} de ${total}</span> decididas</h2><p class="m">${c.plano.nome ? `Do plano: ${h(c.plano.nome)}. ` : ''}${c.partilhado ? 'O cliente também o vê e marca. ' : ''}${c.sessoes.length ? `${conta(c.sessoes.length, 'conversa', 'conversas')} até agora.` : ''}</p></div></div><div class="cd-barra"><i data-progresso style="width:${total ? Math.round((feitas / total) * 100) : 0}%"></i></div>
<div class="fila">${bt('Abrir com o cliente', comecarReuniao, 'p')}${passa ? bt(`Passar ${conta(passa, 'coisa', 'coisas')} para o projecto`, passarCad, 's') : ''}${novas ? bt('Pedir à IA que leia as respostas', lerRespostas, 's') : ''}${bt(c.partilhado ? 'Deixar de partilhar' : 'Partilhar com o cliente', () => mudar('caderno_partilhar', { sub: S.sub, sim: !c.partilhado }))}</div>`)}${cartaoLeitura(c)}
${navFolhas(c)}<section class="cd-folha"><header><h2>${h(f.nome)}</h2><p class="m">${h(f.pergunta)}</p></header>${umaFolha(c, f)}</section></div>`;
}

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
  desenhar();
  const n = s ? oCaderno().caixas.filter((x) => x.sessao === s.id).length : 0;
  avisar(n ? `Decidiram ${conta(n, 'coisa', 'coisas')} nesta conversa. Leia-as em voz alta antes de sair.` : 'Conversa terminada.');
}
function reuniaoCad() {
  const c = oCaderno();
  if (!c) { S.reuniao = false; return ''; }
  const f = folhaAgora();
  const l = folhasVisiveis();
  const i = l.indexOf(f);
  const s = c.sessoes.find((x) => !x.ate);
  setTimeout(assentarCad, 0);
  const passo = (j, t, cls) => (l[j] ? bt(t.replace('%', l[j].nome), () => irFolha(l[j].id), cls) : '');
  const fim = veioCliente() ? bt('Voltar', () => { S.cadCliente = null; desenhar(); }) : S.reuniao ? bt('Terminar a conversa', sairReuniao) : bt('Voltar', () => { S.cadCliente = null; desenhar(); });
  return `<main class="cd-reuniao"><div class="dentro cd"><header class="cd-cimo"><div><p class="onde">${h(S.d.projecto?.name || '')}${s?.com && !ehCliente() ? `, com ${h(s.com)}` : ''}</p><h1>${h(f.nome)}</h1><p class="lead">${h(f.pergunta)}</p></div>${fim}</header>${navFolhas(c)}<section class="cd-folha">${umaFolha(c, f)}</section><footer class="cd-andar">${passo(i - 1, '‹\u00a0%', 's') || '<span></span>'}${passo(i + 1, '%\u00a0›', 'p')}</footer></div></main>`;
}

// ---- passar para o projecto ------------------------------------------------------------------------------------
const NOME_ESTADO = { novo: ['Novo', 'ok'], mudou: ['Muda o que lá está', 'av'], tirar: ['Sai do projecto', 'av'] };
function passarCad() {
  const l = KD.porPassar(oCaderno());
  const e = { fora: new Set(), falhou: {}, aFazer: false };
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
    const n = agora.filter((u) => !e.fora.has(u.chave)).length;
    const sitios = [...new Set(agora.map((u) => u.vai))];
    const seg = N().pontos?.seguranca?.texto;
    return `<div class="cd-passar"><p class="lead">Cada decisão vai para o sítio do projecto que passa a mandar nela, e é daí que a IA a lê. O que não tem outro sítio, como os números e o que só vale nesta versão, fica no caderno, e a IA lê-o de lá.</p>${sitios.map((t) => cartao(`<h3>${h(t)}</h3>${t === 'Quem entra, e quem vê o quê' && seg && agora.find((u) => u.folha === 'acessos')?.estado === 'novo' ? `<p class="m">Fica em vez do que lá está agora: «${h(curto(seg, 160))}»</p>` : ''}<div class="w">${agora.filter((u) => u.vai === t).map((u) => `${linhaVisto(`${u.codigos.slice(0, 3).join(', ')}${u.codigos.length > 3 ? '…' : ''}  ${curto(u.frase, 170)}`, !e.fora.has(u.chave), () => { if (e.fora.has(u.chave)) e.fora.delete(u.chave); else e.fora.add(u.chave); desenhar(); }, [NOME_ESTADO[u.estado][0], 'Fica de fora'], e.falhou[u.chave] || (u.caixas.length === 1 && caixaDe(u.caixas[0]).marca === 'depois' ? 'Fica para depois, em Decisões adiadas.' : ''))}`).join('')}</div>`)).join('')}${cartao(`<div class="fila">${bt(n ? `Passar ${conta(n, 'coisa', 'coisas')}` : 'Nada escolhido', vai, 'p', n ? '' : 'disabled')}</div><p class="m">Se mudar de ideias, mude no caderno e passe outra vez: muda a mesma coisa, não cria outra. O que sair vai para o lixo, de onde se pode recuperar.</p>`)}</div>`;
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
  const escreve = document.activeElement?.matches?.('.cd textarea') || document.getElementById('janela')?.open || mao || CD.porGuardar;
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
    const ops = [...lista(f.fixas), ...x.opcoes.filter((o) => !lista(f.fixas).includes(o))];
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
