/**
 * Nova plataforma, a moldura: entrar, escolher o nível, o menu, e o endereço de cada página.
 */
/* eslint-disable no-unused-vars, no-undef */
const GRUPOS = Object.keys(PAGINAS);

function endereco() {
  const q = new URLSearchParams();
  if (S.pid) q.set('projecto', S.pid);
  if (S.pid) for (const k of ['pag', 'sub', 'tarefa', 'pai']) if (S[k] && !(k === 'pag' && S[k] === 'Hoje')) q.set(k, S[k]);
  if (S.pid && S.vista === 'tudo') { q.set('vista', 'tudo'); if (S.tab[S.pag]) q.set('tab', S.tab[S.pag]); }
  if (S.pid && S.pag === 'Desenho' && S.lente !== 'apps') q.set('lente', S.lente);
  return `/projects/nova${q.size ? `?${q}` : ''}`;
}
function doEndereco() {
  const q = new URLSearchParams(window.location.search);
  const pid = q.get('projecto') || '';
  if (pid !== S.pid) limparProjecto();
  Object.assign(S, { pid, pag: PAGINAS[q.get('pag')] ? q.get('pag') : 'Hoje', sub: q.get('sub') || '', tarefa: q.get('tarefa') || '', pai: q.get('pai') || '', vista: q.get('vista') === 'tudo' ? 'tudo' : 'guiado', lente: ['volta', 'corre'].includes(q.get('lente')) ? q.get('lente') : 'apps', lin: '', sel: '', ligar: '', comp: null });
  if (q.get('tab')) S.tab[S.pag] = q.get('tab');
}
function limparProjecto() {
  esquecer(...DO_PROJECTO);
  Object.assign(S.d, { aberta: null, mudanca: null });
  Object.assign(S, { sub: '', pai: '', sel: '', ligar: '', comp: null, pessoa: '', tarefa: '', lin: '', q: '', saltar: 0, comoCliente: false });
}

/** Ir a outro sítio. O que não se diz fica, menos o que só fazia sentido na página de onde se sai. */
function ir(p) {
  S.ecra = null;
  if (p.pid !== undefined && p.pid !== S.pid) { limparProjecto(); S.pag = 'Hoje'; S.vista = 'guiado'; }
  S.busca = '';
  if (p.pag && p.pag !== S.pag) Object.assign(S, { tarefa: '', lin: '', q: '', vista: 'guiado', ligar: '', sel: '', comp: null });
  if (p.sub !== undefined && p.sub !== S.sub) Object.assign(S, { pai: '', sel: '', ligar: '', comp: null, lin: '', saltar: 0, tarefa: '' });
  const { tab, ...resto } = p;
  Object.assign(S, resto);
  if (tab) { S.tab[S.pag] = tab; S.vista = 'tudo'; }
  if (p.tarefa) S.d.aberta = null;
  const u = endereco();
  if (u !== window.location.pathname + window.location.search) window.history.pushState(null, '', u);
  window.scrollTo(0, 0);
  return carregar();
}
window.addEventListener('popstate', () => { S.ecra = null; doEndereco(); carregar(); });

const lerProjectos = async () => { S.projectos = (await api('/projects')).projects; };

/** Desenha com o que já se sabe, lê o que falta, volta a desenhar. */
async function carregar() {
  desenhar();
  if (!S.user || !S.pid) return;
  const p = PAGINAS[S.pag];
  const t = S.vista === 'tudo' || !p.guiado ? FONTES_TAB[`${S.pag}/${separador()}`] || [] : [];
  const precisa = [...p.fontes, ...t].filter((n) => S.user.role !== 'client' || ['projecto', 'nova'].includes(n));
  if (await ler(...precisa)) desenhar();
  if (S.tarefa && S.pag === 'Trabalho') await abrirTarefa();
}

const separador = () => { const l = Object.keys(PAGINAS[S.pag].tabs); return l.includes(S.tab[S.pag]) ? S.tab[S.pag] : l[0]; };

// ---- ecrãs -----------------------------------------------------------------------------
function ecraEntrar() {
  return `<div class="entrada"><h1 style="font-size:26px">Entrar</h1><form data-f="entrar"><label class="campo">Email<input class="i" name="email" type="email" autocomplete="username" required /></label><label class="campo">Password<input class="i" name="password" type="password" autocomplete="current-password" required /></label><p class="e av" role="alert" hidden></p><button class="p" type="submit">Entrar</button><div id="google"></div></form></div>`;
}
/** O botão da Google, quando a plataforma o tem ligado. Sem ele, entra-se com email e password. */
async function botaoGoogle() {
  const id = (await api('/config').catch(() => null))?.googleSignIn?.clientId;
  if (!id || !document.getElementById('google')) return;
  if (!window.google?.accounts?.id) await new Promise((ok) => { const t = document.createElement('script'); t.src = 'https://accounts.google.com/gsi/client'; t.async = true; t.onload = ok; t.onerror = ok; document.head.append(t); });
  const sitio = document.getElementById('google');
  if (!window.google?.accounts?.id || !sitio) return;
  window.google.accounts.id.initialize({ client_id: id, ux_mode: 'popup', auto_select: false, callback: (r) => correr(async () => { await comSessao(await api('/auth/google', { method: 'POST', body: { credential: r.credential } })); }) });
  window.google.accounts.id.renderButton(sitio, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', locale: 'pt-PT', width: Math.min(360, sitio.clientWidth || 360) });
}
async function comSessao(r) {
  S.token = r.token;
  try { localStorage.setItem(CHAVE, r.token); } catch { /* fica só nesta página */ }
  await arrancar();
}
async function entrar1(f) {
  const v = Object.fromEntries(new FormData(f));
  const er = f.querySelector('[role=alert]');
  try {
    await comSessao(await api('/auth/login', { method: 'POST', body: v }));
  } catch (e) { er.textContent = e.message; er.hidden = false; }
}
async function sair() {
  await api('/auth/logout', { method: 'POST', body: {} }).catch(() => null);
  try { localStorage.removeItem(CHAVE); } catch { /* nada a apagar */ }
  S.token = '';
  S.user = null;
  S.d = {};
  desenhar();
}

const ehCliente = () => S.user?.role === 'client' || S.d.nova?.cliente || S.comoCliente;

/** Criar um projecto: três perguntas, e entra logo no canvas. */
const novoProjecto = () => janela('Novo projecto', [
  { id: 'name', nome: 'Como se chama?', obrigatorio: true, ajuda: 'Pode mudar depois.' },
  { id: 'projectType', nome: 'Para quem é?', tipo: 'escolha', opcoes: [['interno', 'Para nós: projecto interno'], ['ideia', 'Para um cliente: ainda é uma ideia'], ['consolidacao', 'Para um cliente: já existe e precisa de arrumação'], ['resgate', 'Para um cliente: está parado ou com problemas']] },
  { id: 'clientName', nome: 'Nome do cliente', ajuda: 'Só se for para um cliente.' },
  { id: 'repository', nome: 'Já há código no GitHub?', ajuda: 'Dono e nome, como a-minha-conta/o-meu-projecto. Vazio: liga-o mais tarde, em Definições.' },
], async (v) => {
  if (v.projectType !== 'interno' && !v.clientName) throw new Error('Falta o nome do cliente.');
  const { repository, ...corpo } = v;
  if (corpo.projectType === 'interno') corpo.clientName = '';
  const r = await api('/projects', { method: 'POST', body: corpo });
  await lerProjectos();
  const id = r.project?.id || r.id;
  let erro = '';
  if (repository) try { await api(`/${encodeURIComponent(id)}/repository/link`, { method: 'POST', body: { repository } }); } catch (e) { erro = e.message; }
  document.getElementById('janela').close();
  await ir({ pid: id });
  await ir({ pag: 'Canvas' });
  avisar(erro ? `Projecto criado, mas o repositório não ficou ligado: ${erro}` : 'Projecto criado. Comece pela primeira pergunta.', null, Boolean(erro));
}, { botao: 'Criar e responder à primeira pergunta' });

function ecraProjectos() {
  const l = S.projectos.filter((p) => passa(p.name, p.clientName));
  const res = new Map(lista(S.d.resumo?.projects).map((r) => [r.projectId, r]));
  const nota = (p) => { const r = res.get(p.id); const n = (r?.awaitingReview || 0) + (r?.failed || 0); return n ? `${n} à sua espera` : ''; };
  const vivos = l.filter((p) => p.status !== 'arquivado').sort((a, b) => Number(Boolean(nota(b))) - Number(Boolean(nota(a))));
  const arq = l.filter((p) => p.status === 'arquivado');
  const it = (p) => ({ id: p.id, nome: p.name, desc: `${p.clientName ? `Projecto para ${p.clientName}` : 'Projecto interno'}. ${quando(p.updatedAt)}`, estado: nota(p) || (p.status === 'on_hold' ? 'Em pausa' : ''), accoes: [ac('Abrir', () => ir({ pid: p.id })), S.user.role === 'client' ? null : p.status === 'arquivado' ? ac('Voltar a usar', async () => { await api(`/${encodeURIComponent(p.id)}/nova/estado`, { method: 'POST', body: { estado: 'active' } }); await lerProjectos(); desenhar(); }) : ac('Arquivar', async () => { await api(`/${encodeURIComponent(p.id)}/nova/estado`, { method: 'POST', body: { estado: 'arquivado' } }); await lerProjectos(); desenhar(); })] });
  return `<header class="topo"><div><p class="onde">YourLab</p><h1>Os seus projectos</h1><p class="lead">Escolha um para continuar onde ficou.</p></div>${S.user.role === 'client' ? '' : bt('Novo projecto', novoProjecto, 'p')}</header>
${cartao(`${S.projectos.length > 8 ? filtro('nome ou cliente') : ''}<div class="w">${vivos.map((p) => `<div class="linha"><button type="button" class="r" ${faz(() => ir({ pid: p.id }))}><span><b>${h(p.name)}</b><br><span class="m">${h(it(p).desc)}</span></span><span class="fim">${estado(it(p).estado ? `${it(p).estado}` : '')}</span></button></div>`).join('') || '<p class="m">Ainda não há projectos.</p>'}</div>`)}
${arq.length ? cartao(`<details><summary>${conta(arq.length, 'arquivado', 'arquivados')}</summary>${linhas(arq.map(it))}</details>`) : ''}
${S.user.role === 'client' ? '' : `<p>${bt('Projectos no lixo', async () => { S.lixoP = (await api('/projects?lixo=1')).projects.filter((p) => p.status === 'lixo'); desenhar(); })}</p>${S.lixoP ? cartao(linhas(S.lixoP.map((p) => ({ id: p.id, nome: p.name, accoes: [ac('Recuperar', async () => { await api(`/${encodeURIComponent(p.id)}/nova/estado`, { method: 'POST', body: { estado: 'active' } }); S.lixoP = null; await lerProjectos(); desenhar(); })] })), 'O lixo está vazio.')) : ''}`}`;
}

/** O que o cliente vê: a meta, o que já saiu, e onde responder. */
function ecraCliente() {
  const n = N();
  const c = n.cliente ? n.ciclo : cicloAgora();
  const pubs = n.publicacoes.filter((p) => !p.ambiente || p.ambiente === 'producao');
  const veio = Boolean(n.cliente);
  const pedidos = lista(n.aprovacoes).filter((a) => a.estado === 'pedida');
  const dadas = lista(n.aprovacoes).filter((a) => a.estado !== 'pedida');
  const pergs = veio ? lista(n.perguntasCliente) : doProjecto('clarificationQuestions').filter((q) => n.mostrar.includes(q.id)).map((q) => ({ id: q.id, pergunta: q.question, resposta: q.answer }));
  const docs = doProjecto('documents');
  return `<header class="topo"><div><p class="onde">${h(S.d.projecto?.clientName || '')}</p><h1>${h(S.d.projecto?.name || 'O projecto')}</h1><p class="lead">Em que ponto está, em palavras simples.</p></div>${S.comoCliente ? bt('Voltar à sua vista', () => { S.comoCliente = false; desenhar(); }, 's') : ''}</header>
${cartao(c ? `<h2>Agora: ${h(c.meta)}</h2>${c.ate ? `<p>Até ${h(new Date(`${c.ate}T12:00`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' }))}.</p>` : ''}` : '<h2>A preparar o próximo passo</h2>', 'ouro')}
${cartao(`<h3>O que já pode usar</h3>${linhas(pubs.map((p) => ({ id: p.em, nome: `Versão ${p.versao}`, desc: `${p.notas} ${quando(p.em)}.`, accoes: [] })), 'Ainda nada.')}`)}
${pedidos.map((a) => cartao(`<p class="m">Pedimos a sua aprovação</p><h2>${h(a.titulo)}</h2><p style="white-space:pre-wrap">${h(a.texto)}</p>${veio ? `<div class="fila">${bt('Aprovar', () => responderCliente('aprovacao_responder', a.id, a.titulo, true), 'p')}${bt('Ainda não, falta mudar', () => responderCliente('aprovacao_responder', a.id, a.titulo, false), 's')}</div>` : '<p class="m">É aqui que o cliente responde.</p>'}`, 'ouro')).join('')}
${pergs.length ? cartao(`<h3>Perguntas para si</h3>${linhas(pergs.map((q) => ({ id: q.id, nome: q.pergunta, desc: q.resposta, estado: q.resposta ? 'Respondida, feito' : 'Falta responder', accoes: veio ? [ac(q.resposta ? 'Mudar a resposta' : 'Responder', () => responderCliente('pergunta_responder', q.id, q.pergunta, false))] : [] })))}`) : ''}
${docs.length ? cartao(`<h3>Documentos</h3>${linhas(docs.map((d) => ({ id: d.id, nome: nomeDoc(d), desc: quando(d.uploadedAt || d.createdAt), accoes: [ac('Descarregar', () => descarregarDoc(d))] })))}`) : ''}
${dadas.length ? cartao(`<h3>O que já respondeu</h3>${linhas(dadas.map((a) => ({ id: a.id, nome: a.titulo, desc: a.resposta, estado: a.estado === 'aprovada' ? 'Aprovado' : 'Pediu mudanças', accoes: [] })))}`) : ''}`;
}

function menu() {
  const porRever = (p) => revisoes(p).length;
  const n = (p) => { const k = porRever(p) + (p === 'Trabalho' ? tarefasDe('waiting_review', 'waiting_input').length : 0) + (p === 'Decisões' && !S.sub ? pendentes().length + propostas().length : 0); return k ? `<small class="agora">${k} a rever</small>` : ''; };
  let g = null;
  const itens = GRUPOS.map((p) => { const sep = g !== null && PAGINAS[p].g !== g ? '<hr />' : ''; g = PAGINAS[p].g; return `${sep}<button type="button" class="n" ${S.pag === p ? 'aria-current="page"' : ''} ${faz(() => ir({ pag: p, tarefa: '' }))}>${p}${n(p)}</button>`; }).join('');
  const subs = N().subs.filter((s) => !s.arquivado || s.id === S.sub);
  return `<nav class="menu" aria-label="Páginas"><button type="button" class="n" ${faz(() => ir({ pid: '' }))}>‹ Todos os projectos</button><label>Está em<select data-m="nivel"><option value="">${h(S.d.projecto?.name || '…')}${subs.length ? ' (tudo)' : ''}</option>${subs.map((s) => `<option value="${h(s.id)}" ${s.id === S.sub ? 'selected' : ''}>› ${h(s.nome)}</option>`).join('')}<option value="+">+ Novo subprojecto</option></select></label><label>Procurar<input class="i" type="search" data-m="busca" value="${h(S.busca)}" placeholder="função, tarefa, bloco" /></label><div class="lista">${itens}</div></nav>`;
}

/** O que se procura: uma função da plataforma, ou uma coisa deste projecto. */
function encontrados() {
  const t = S.busca.toLowerCase();
  const tem = (...x) => x.join(' ').toLowerCase().includes(t);
  const abrir = (p) => ac('Abrir', () => { S.busca = ''; return ir(p); });
  const l = [];
  for (const [p, x] of Object.entries(PAGINAS)) {
    if (tem(p, x.porque)) l.push({ id: `b:${p}`, nome: p, desc: x.porque, accoes: [abrir({ pag: p })] });
    for (const tb of Object.keys(x.tabs)) if (tem(tb) && tb !== p) l.push({ id: `b:${p}/${tb}`, nome: `${p}, ${tb}`, accoes: [ac('Abrir', async () => { S.busca = ''; await ir({ pag: p }); await ir({ tab: tb }); })] });
  }
  for (const x of tarefas()) if (tem(x.title)) l.push({ id: `b:${x.id}`, nome: x.title, estado: 'Tarefa', accoes: [abrir({ pag: 'Trabalho', tarefa: x.id })] });
  for (const b of N().blocos) if (tem(b.nome, b.frase)) l.push({ id: `b:${b.id}`, nome: b.nome, desc: b.frase, estado: 'Bloco', accoes: [ac('Abrir', async () => { S.busca = ''; await ir({ pag: 'Desenho', sub: '', lente: DE_FORA.includes(b.tipo) ? 'volta' : 'apps' }); await ir({ pai: b.pai, sel: b.id }); })] });
  for (const r of requisitos()) if (tem(r.id, r.title)) l.push({ id: `b:${r.id}`, nome: r.title, estado: 'Requisito', accoes: [ac('Abrir', async () => { S.busca = ''; await ir({ pag: 'Requisitos' }); S.q = r.id; await ir({ tab: 'Requisitos' }); })] });
  return cartao(`<h2>${conta(l.length, 'resultado', 'resultados')}</h2>${linhas(l.slice(0, 40), 'Nada com essa palavra.')}`);
}

function pagina() {
  const p = PAGINAS[S.pag];
  if (!S.d.nova || !S.d.projecto) return falta('nova', 'este projecto') || falta('projecto', 'este projecto') || '<p class="espera">A abrir…</p>';
  if (S.busca) return encontrados();
  if (S.ecra) return `<header class="topo"><div>${bt(`‹ Voltar a ${S.pag}`, fecharEcra)}<h1 class="menor">${h(S.ecra.titulo)}</h1></div></header>${S.ecra.desenha()}`;
  const tudo = S.vista === 'tudo' || !p.guiado;
  const rev = revisoes(S.pag);
  const relacao = (t, l) => (l ? `<span class="fila"><span class="m">${t}</span>${l.map((x) => bt(x, () => ir({ pag: x }), 'k')).join('')}</span>` : '');
  return `<header class="topo"><div><p class="onde">${h(S.d.projecto.name)}${S.sub ? ` › ${h(nomeSub(S.sub))}` : ''}</p><h1>${S.pag}</h1><p class="lead">${h(p.porque)}</p></div>${p.guiado ? `<div class="vistas" role="group" aria-label="Como quer ver">${[['guiado', 'Guiado'], ['tudo', 'Tudo']].map(([k, t]) => `<button type="button" class="t" aria-pressed="${tudo === (k === 'tudo')}" ${faz(() => ir({ vista: k }))}>${t}</button>`).join('')}</div>` : ''}</header>
${rev.length && S.pag !== 'Hoje' ? cartao(`<h3>A rever aqui</h3>${linhas(rev.map((r) => ({ id: r.id, nome: r.texto, desc: r.porque, sub: r.sub, accoes: [ac('Já revi, está certo', () => mudar('revisao_fechar', { id: r.id }))] })))}`, 'laranja') : ''}
${tudo ? `<nav class="abas" aria-label="Separadores">${Object.keys(p.tabs).map((t) => `<button type="button" class="t" aria-pressed="${t === separador()}" ${faz(() => { S.lin = ''; S.q = ''; return ir({ tab: t, tarefa: '' }); })}>${t}</button>`).join('')}</nav>${p.tabs[separador()]()}` : p.guiado()}
${p.vem ? `<div class="relacoes">${relacao('Muda por causa de', p.vem)}${relacao('Ao mudar, reveja', p.vai)}</div>` : ''}`;
}

function desenhar() {
  accoes = [];
  const el = document.getElementById('app');
  const campo = ['q', 'busca'].includes(document.activeElement?.dataset?.m) ? document.activeElement.dataset.m : '';
  const foco = campo ? document.activeElement.selectionStart : null;
  const focado = document.activeElement?.dataset?.id;
  let html;
  if (!S.user) html = ecraEntrar();
  else if (!S.pid) html = `<main><div class="dentro">${ecraProjectos()}<div class="fila">${bt('Plataforma antiga', '/projects')}${bt('Sair', sair)}</div></div></main>`;
  else if (ehCliente()) html = `<main><div class="dentro">${S.d.nova && S.d.projecto ? ecraCliente() : '<p class="espera">A abrir…</p>'}<div class="fila">${bt('Todos os projectos', () => ir({ pid: '' }))}</div></div></main>`;
  else html = `<div class="quadro">${menu()}<main><div class="dentro">${pagina()}</div></main></div>`;
  el.innerHTML = html;
  document.title = S.pid && S.d.projecto ? `${S.pag}, ${S.d.projecto.name}` : 'Projectos, YourLab';
  if (foco !== null) { const i = el.querySelector(`[data-m=${campo}]`); if (i) { i.focus(); i.setSelectionRange(foco, foco); } }
  if (focado) el.querySelector(`.no[data-id="${CSS.escape(focado)}"]`)?.focus();
  ligarMesa();
}

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el || !document.getElementById('app').contains(el)) return;
  const fn = accoes[Number(el.dataset.a)];
  if (!fn) return;
  if (el.disabled) return;
  correr(async () => { el.disabled = true; try { await fn(ev); } finally { el.disabled = false; } });
});
document.addEventListener('submit', (ev) => { if (ev.target.dataset.f === 'entrar') { ev.preventDefault(); entrar1(ev.target); } });
document.addEventListener('input', (ev) => { const { m } = ev.target.dataset; if (m === 'q' || m === 'busca') { S[m] = ev.target.value; desenhar(); } });
document.addEventListener('change', (ev) => {
  const { m } = ev.target.dataset;
  if (m === 'nivel') { if (ev.target.value === '+') { desenhar(); novoSub(); } else correr(() => ir({ sub: ev.target.value })); }
  if (m === 'pessoa') { S.pessoa = ev.target.value; desenhar(); }
});

async function arrancar() {
  if (S.token) {
    try { S.user = (await api('/auth/me')).user; } catch { S.user = null; }
  }
  if (S.user) {
    await lerProjectos();
    if (S.user.role !== 'client') api('/resume').then((r) => { S.d.resumo = r; if (!S.pid) desenhar(); }).catch(() => null);
  }
  doEndereco();
  await carregar();
}
arrancar();
