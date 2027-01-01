/**
 * Nova plataforma, a moldura: entrar, escolher o nível, o menu, e o endereço de cada página.
 */
/* eslint-disable no-unused-vars, no-undef */
const GRUPOS = Object.keys(PAGINAS);

function endereco() {
  const q = new URLSearchParams();
  if (S.pid) q.set('projecto', S.pid);
  else if (S.pag === 'Definições') { q.set('pag', S.pag); if (S.tab[S.pag]) q.set('tab', S.tab[S.pag]); }
  if (S.pid) for (const k of ['pag', 'sub', 'tarefa', 'pai']) if (S[k] && !(k === 'pag' && S[k] === 'Hoje')) q.set(k, S[k]);
  if (S.pid && S.vista !== 'guiado') { q.set('vista', S.vista); if (S.vista === 'tudo' && S.tab[S.pag]) q.set('tab', S.tab[S.pag]); }
  if (S.pid && S.pag === 'Desenho' && S.lente !== 'apps') q.set('lente', S.lente);
  if (S.pid && S.pag === 'Desenho' && S.vista === 'guiado' && S.dq) q.set('ver', S.dq);
  if (S.pid && S.pag === 'Canvas' && S.vista === 'quadro' && S.cq) q.set('ver', S.cq);
  if (S.pid && S.pag === 'Mapa' && S.mod) q.set('ver', S.mod);
  if (S.pid && S.pag === 'Caderno' && S.vista === 'guiado' && CD.f) q.set('ver', CD.f);
  if (S.pid && S.pag === 'Código' && PCOD.passo) q.set('ver', PCOD.passo);
  if (S.pid && S.pag === 'Plano' && S.vista === 'guiado' && S.pl && S.pl !== 'semana') q.set('ver', S.pl);
  if (S.pid && S.estudio) q.set('estudio', '1');
  return `/projects${q.size ? `?${q}` : ''}`;
}
/** Os endereços da plataforma antiga, em mensagens e marcadores, abrem a página certa desta. */
/** Separadores que mudaram de nome: um marcador antigo abre o sítio certo. */
const NOME_NOVO = { 'Biblioteca/No repositório': 'O que a IA lê', 'Hoje/Avisos': 'Desde a última visita', 'Biblioteca/Propostas e pacotes': 'Pacotes', 'Biblioteca/Documentos': 'De fora', 'Biblioteca/Atas': 'De fora', 'Biblioteca/Ideias do livro': ['Guia', 'Ideias do livro'], 'Requisitos/Protótipo': ['Ecrãs', 'Todos'] };
const DE_ANTES = { hoje: ['Hoje'], projetos: ['Hoje'], projeto: ['Hoje'], plano: ['Biblioteca', 'O que a IA lê'], tarefas: ['Trabalho'], camada0: ['Canvas', 'Sucesso e limites'], requisitos: ['Requisitos', 'Requisitos'], decisoes: ['Decisões'], documentos: ['Biblioteca', 'De fora'], perguntas: ['Canvas', 'Perguntas'], gerar: ['Biblioteca', 'Pacotes'], atas: ['Biblioteca', 'De fora'], atividade: ['Biblioteca', 'Histórico'], agentes: ['Definições', 'IA'], conta: ['Definições', 'A minha conta'], definicoesPlataforma: ['Definições', 'Plataforma'], definicoes: ['Definições', 'Projecto'] };
function enderecoDeAntes(q) {
  const t = window.location.pathname.match(/^\/projects\/([^/]+)\/tasks(?:\/(?!requests\/)([^/]+))?/);
  const antes = DE_ANTES[q.get('tab')];
  if (!t && !antes && !q.get('project') && !q.get('projectId')) return q;
  const [pag, tab] = t ? ['Trabalho'] : antes || ['Hoje'];
  const de = { projecto: t ? decodeURIComponent(t[1]) : q.get('project') || q.get('projectId') || '', pag, tarefa: t?.[2] ? decodeURIComponent(t[2]) : '', ...(tab ? { vista: 'tudo', tab } : {}) };
  return new URLSearchParams(Object.entries(de).filter(([, v]) => v));
}
function doEndereco() {
  const q = enderecoDeAntes(new URLSearchParams(window.location.search));
  const pid = q.get('projecto') || '';
  if (pid !== S.pid) limparProjecto();
  Object.assign(S, { pid, pag: PAGINAS[q.get('pag')] ? q.get('pag') : 'Hoje', sub: q.get('sub') || '', tarefa: q.get('tarefa') || '', pai: q.get('pai') || '', vista: q.get('vista') === 'tudo' ? 'tudo' : q.get('vista') === 'quadro' && PAGINAS[q.get('pag')]?.quadro ? 'quadro' : 'guiado', dq: q.get('pag') === 'Desenho' && ['seq', 'neg'].includes(q.get('ver')) ? q.get('ver') : '', cq: VISTAS_CANVAS.some(([k]) => k === q.get('ver')) ? q.get('ver') : '', pl: ['fases', 'proposta'].includes(q.get('ver')) ? q.get('ver') : '', lente: ['volta', 'pecas', 'codigo', 'corre'].includes(q.get('lente')) ? q.get('lente') : 'apps', lin: '', sel: '', comp: null, reuniao: false, mod: q.get('pag') === 'Mapa' ? q.get('ver') || '' : '' });
  S.estudio = Boolean(pid) && q.get('estudio') === '1';
  PCOD.passo = q.get('pag') === 'Código' && PK.PASSOS.some((p) => p.id === q.get('ver')) ? q.get('ver') : '';
  CD.f = q.get('pag') === 'Caderno' && KD.folha(q.get('ver')) ? q.get('ver') : '';
  if (q.get('tab')) { const n = NOME_NOVO[`${S.pag}/${q.get('tab')}`]; if (Array.isArray(n)) { [S.pag] = n; S.tab[S.pag] = n[1]; } else S.tab[S.pag] = n || q.get('tab'); }
}
function limparProjecto() {
  esquecer(...DO_PROJECTO);
  Object.assign(S.d, { aberta: null, mudanca: null });
  Object.assign(S, { sub: '', pai: '', sel: '', comp: null, pessoa: '', tarefa: '', lin: '', q: '', saltar: 0, comoCliente: false, cq: '', dq: '', sq: '', jv: '', semana: '', reuniao: false, cadCliente: null, cg: '', mod: '' });
  Object.assign(MP, { so: '', memo: null, propostas: [], disseram: '', modo: 'lista' });
  Object.assign(CD, { f: '', quem: '', faltam: false, nota: '', caneta: false });
  S.d.prontoVelho = false;
}

/** Com que vista abre uma página: o quadro inteiro, quando a página o tem e já há o que lá pôr; senão, uma coisa de cada vez. */
const VISTAS = 'nova_vistas';
const vistasDaqui = () => { try { return JSON.parse(localStorage.getItem(VISTAS) || '{}') || {}; } catch { return {}; } };
/** Quem escolhe «Tudo» numa página volta a encontrá-la assim. Uma ligação que pede uma vista continua a mandar. */
const lembrarVista = (k) => { try { localStorage.setItem(VISTAS, JSON.stringify({ ...vistasDaqui(), [S.pag]: k })); } catch { /* sem armazenamento */ } };
const comeca = (pag) => { const v = vistasDaqui()[pag]; return v && PAGINAS[pag].guiado && (v !== 'quadro' || PAGINAS[pag].quadro) ? v : comecaPor(pag); };
const comecaPor = (pag) => (PAGINAS[pag].quadro && (!S.d.nova || N().blocos.length || ligada() || Object.values(canvasDe(S.sub).emUso?.respostas || canvasDe(S.sub).rascunho?.respostas || {}).some((r) => r.texto)) ? 'quadro' : 'guiado');

/** Ir a outro sítio. O que não se diz fica, menos o que só fazia sentido na página de onde se sai. */
function ir(p) {
  // O que falta guardar no quadro vai já, antes de se mudar de sítio.
  if (typeof mesaAberta !== 'undefined' && mesaAberta?.relogio) guardarQuadro(mesaAberta).catch((e) => avisar(e.message, null, true));
  if (mesaSeq?.relogio) guardarSequencia(mesaSeq).catch((e) => avisar(e.message, null, true));
  if (folha?.relogio) guardarJornada(folha).catch((e) => avisar(e.message, null, true));
  if (CD.porGuardar) guardarEscrita();
  S.ecra = null;
  if (p.pid !== undefined && p.pid !== S.pid) { limparProjecto(); S.pag = p.pag || 'Hoje'; S.vista = 'guiado'; }
  S.busca = '';
  if ((p.pag && p.pag !== S.pag) || (p.sub !== undefined && p.sub !== S.sub) || p.tarefa !== undefined) Object.assign(S, { qn: null, melhora: false, edita: false, op: 0, dec: '', jn: '', explica: null, outraVersao: false });
  if (p.pag || p.pid !== undefined) S.menuAberto = false;
  if (p.pag && p.pag !== S.pag) Object.assign(S, { tarefa: '', lin: '', q: '', vista: comeca(p.pag), sel: '', comp: null, cq: '' });
  if (p.sub !== undefined && p.sub !== S.sub) Object.assign(S, { pai: '', sel: '', comp: null, lin: '', saltar: 0, tarefa: '' });
  if (p.pag) S.mod = '';
  const { tab, ...resto } = p;
  Object.assign(S, resto);
  if (tab) { S.tab[S.pag] = tab; S.vista = 'tudo'; }
  if (p.tarefa) S.d.aberta = null;
  const u = endereco();
  if (u !== window.location.pathname + window.location.search) window.history.pushState(null, '', u);
  window.scrollTo(0, 0);
  return carregar();
}
window.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && S.menuAberto) abrirMenu(false)(); });
window.addEventListener('popstate', () => { S.ecra = null; doEndereco(); carregar(); });

const lerProjectos = async () => { S.projectos = (await api('/projects')).projects; };

/** Desenha com o que já se sabe, lê o que falta, volta a desenhar. */
async function carregar() {
  desenhar();
  if (!S.user) return;
  if (!S.pid) { if (S.pag === 'Hoje' && S.user.role !== 'client') { lerResumo().then(() => { if (!S.pid && !S.ecra) desenhar(); vigiarResumo(); }); } if (S.pag === 'Definições' && await ler(...(FONTES_TAB[`Definições/${separador()}`] || []).filter((n) => !DO_PROJECTO.includes(n)))) desenhar(); return; }
  const p = PAGINAS[S.pag];
  const t = S.vista === 'quadro' ? p.fontesQuadro : S.vista === 'tudo' || !p.guiado ? FONTES_TAB[`${S.pag}/${separador()}`] || [] : [];
  const precisa = [...p.fontes, ...t].filter((n) => S.user.role !== 'client' || ['projecto', 'nova'].includes(n));
  if (await ler(...precisa)) desenhar();
  // Em Hoje e em Publicar diz-se se as fontes batem certo: lê-se a última leitura do repositório, sem o ir ler outra vez.
  if (S.user.role !== 'client' && !ehCliente() && ligada() && (porTrazer() || ['Hoje', 'Publicar'].includes(S.pag)) && await ler('pasta')) desenhar();
  contarPronto();
  if (S.tarefa && S.pag === 'Trabalho') await abrirTarefa();
  // O menu diz o mesmo em todas as páginas: o que espera por si, e o que a IA está a fazer.
  if (S.user.role !== 'client' && !ehCliente() && await ler(...PARA_CONTAR)) { if (['Hoje', 'Trabalho'].includes(S.pag) && !aEscrever()) desenhar(); else refazerMenu(); vigiarPedidos(); vigiarFora(); }
}

/** O que falta para construir, contado outra vez, sem ninguém esperar por isso. */
async function contarPronto() {
  if (!S.d.prontoVelho || !S.d.nova || ehCliente()) return;
  S.d.prontoVelho = false;
  const pid = S.pid;
  const nova = await FONTES.nova().catch(() => null);
  if (!nova || pid !== S.pid || !S.d.nova || nova.rev < N().rev || JSON.stringify([nova.pronto, nova.regrasTodas]) === JSON.stringify([N().pronto, N().regrasTodas])) return;
  S.d.nova = nova;
  if (!aEscrever()) desenhar();
}

/** Os separadores que fazem sentido aqui: sem projecto, só os que valem para todos; num subprojecto, sem a lista deles. */
const separadores = () => Object.keys(PAGINAS[S.pag].tabs).filter((t) => (S.pid || S.pag === 'Guia' ? !(S.sub && t === 'Subprojectos') : t === 'A minha conta' || (['Regras da casa', 'IA', 'Plataforma'].includes(t) && S.user?.role === 'super_admin')));
const separador = () => { const l = separadores(); return l.includes(S.tab[S.pag]) ? S.tab[S.pag] : l[0]; };

// ---- ecrãs -----------------------------------------------------------------------------
function ecraEntrar() {
  return `<div class="entrada"><div class="marca">${LOGO}</div><h1 style="font-size:26px">Entrar</h1><form data-f="entrar"><label class="campo">Email<input class="i" name="email" type="email" autocomplete="username" required /></label><label class="campo">Password<input class="i" name="password" type="password" autocomplete="current-password" required /></label><p class="e av" role="alert" hidden></p><button class="p" type="submit">Entrar</button><div id="google"></div></form></div>`;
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

/** O que cada projecto pede a uma pessoa, e o que a IA está a fazer nele. */
const lerResumo = async () => { S.d.resumo = await api('/resume').catch(() => S.d.resumo || null); };
let relogioResumo = 0;
function vigiarResumo() {
  clearTimeout(relogioResumo);
  if (S.pid || !S.user || S.user.role === 'client' || S.pag !== 'Hoje') return;
  relogioResumo = setTimeout(async () => { if (S.pid) return; const antes = JSON.stringify(S.d.resumo?.projects); if (!document.hidden) await lerResumo(); if (!S.pid && !S.ecra && JSON.stringify(S.d.resumo?.projects) !== antes && !document.getElementById('janela').open) desenhar(); vigiarResumo(); }, 15000);
}
/** Tirar da frente os projectos que já não interessam, vários de uma vez, e ir buscar os que se guardaram. */
async function verArquivo() {
  const lerArq = async () => { S.arquivo = (await api('/projects?lixo=1')).projects.filter((p) => ['arquivado', 'lixo'].includes(p.status)); };
  const passar = async (l, estado1, aviso) => { for (const id of l) await api(`/${encodeURIComponent(id)}/nova/estado`, { method: 'POST', body: { estado: estado1 } }); await Promise.all([lerProjectos(), lerArq()]); S.marcados.clear(); desenhar(); avisar(aviso); };
  S.marcados = new Set();
  await lerArq();
  abrirEcra('Arquivo', () => {
    const arq = S.arquivo.filter((p) => p.status === 'arquivado');
    const lixo = S.arquivo.filter((p) => p.status === 'lixo');
    const n = S.marcados.size;
    return cartao(`<h2>Arquivar projectos</h2><p>Um projecto arquivado sai de todas as listas, da procura e de Hoje, e a IA deixa de trabalhar nele. Nada se apaga, nem o repositório.</p><div class="w">${S.projectos.map((p) => `<label class="marca"><input type="checkbox" ${S.marcados.has(p.id) ? 'checked' : ''} ${faz(() => { if (S.marcados.has(p.id)) S.marcados.delete(p.id); else S.marcados.add(p.id); desenhar(); })} /> <span>${h(p.name)}${p.clientName ? ` <span class="m">para ${h(p.clientName)}</span>` : ''}</span></label>`).join('') || '<p class="m">Não há projectos por arquivar.</p>'}</div>${bt(n ? `Arquivar ${conta(n, 'projecto', 'projectos')}` : 'Escolha o que quer arquivar', () => { if (!n) throw new Error('Escolha primeiro um projecto.'); return passar([...S.marcados], 'arquivado', 'Arquivado.'); }, n ? 'p' : 's')}`)
      + cartao(`<h3>No arquivo</h3>${linhas(arq.map((p) => ({ id: p.id, nome: p.name, desc: p.clientName ? `Para ${p.clientName}` : '', accoes: [ac('Trazer de volta', () => passar([p.id], 'active', `${p.name} voltou à lista.`)), ac('Abrir, sem o trazer', () => ir({ pid: p.id })), ac('Pôr no lixo', () => passar([p.id], 'lixo', 'No lixo. O repositório não foi tocado.'))] })), 'Vazio.')}`)
      + (lixo.length ? cartao(`<h3>No lixo</h3>${linhas(lixo.map((p) => ({ id: `lx${p.id}`, nome: p.name, accoes: [ac('Recuperar', () => passar([p.id], 'active', `${p.name} voltou à lista.`))] })))}`) : '');
  });
}
/** Um projecto que já existe no GitHub, com o nome e o que lá estiver escrito. */
const trazerRepo = async () => {
  const trazer = async (repository) => {
    const r = await api('/projects/from-repository', { method: 'POST', body: { repository } });
    await lerProjectos();
    await ir({ pid: r.project.id });
    avisar('Trazido. Veja no Desenho o que o código já tem, em «Criar desenho a partir do código».');
  };
  avisar('A ler os repositórios da conta…');
  const s = await api('/repository-suggestions').then((r) => lista(r.suggestions)).catch(() => []);
  return escolherRepo('Trazer de um repositório', trazer, s);
};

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
${cartao(c ? `<h2>Agora: ${h(c.meta)}</h2>${c.ate ? `<p>Até ${h(new Date(`${c.ate}T12:00`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' }))}.</p>` : ''}` : '<h2>A preparar o próximo passo</h2>', 'foco')}
${cartoesCadernoCliente()}
${cartao(`<h3>O que já pode usar</h3>${linhas(pubs.map((p) => ({ id: p.em, nome: `Versão ${p.versao}`, desc: `${p.notas} ${quando(p.em)}.`, accoes: [] })), 'Ainda nada.')}`)}
${pedidos.map((a) => cartao(`<p class="m">Pedimos a sua aprovação</p><h2>${h(a.titulo)}</h2><p style="white-space:pre-wrap">${h(a.texto)}</p>${veio ? `<div class="fila">${bt('Aprovar', () => responderCliente('aprovacao_responder', a.id, a.titulo, true), 'p')}${bt('Ainda não, falta mudar', () => responderCliente('aprovacao_responder', a.id, a.titulo, false), 's')}</div>` : '<p class="m">É aqui que o cliente responde.</p>'}`, 'foco')).join('')}
${pergs.length ? cartao(`<h3>Perguntas para si</h3>${linhas(pergs.map((q) => ({ id: q.id, nome: q.pergunta, desc: q.resposta, estado: q.resposta ? 'Respondida, feito' : 'Falta responder', accoes: veio ? [ac(q.resposta ? 'Mudar a resposta' : 'Responder', () => responderCliente('pergunta_responder', q.id, q.pergunta, false))] : [] })))}`) : ''}
${docs.length ? cartao(`<h3>Documentos</h3>${linhas(docs.map((d) => ({ id: d.id, nome: nomeDoc(d), desc: quando(d.uploadedAt || d.createdAt), accoes: [ac('Descarregar', () => descarregarDoc(d))] })))}`) : ''}
${dadas.length ? cartao(`<h3>O que já respondeu</h3>${linhas(dadas.map((a) => ({ id: a.id, nome: a.titulo, desc: a.resposta, estado: a.estado === 'aprovada' ? 'Aprovado' : 'Pediu mudanças', accoes: [] })))}`) : ''}`;
}

/** A marca da YourLab com «Projectos» no lugar da segunda linha: uma peça só. */
const LOGO = '<img src="/projects/static/nova/logo-projectos.png" alt="YourLab Projectos" />';
const marca = () => `<button type="button" class="marca" title="Todos os projectos" ${faz(() => ir({ pid: '', pag: 'Hoje' }))}>${LOGO}</button>`;
/** O que se diz debaixo do nome do projecto: o que espera por si, ou o que a IA faz. */
function estadoCurto() {
  if (!S.pid) return conta(S.projectos.length, 'projecto', 'projectos');
  const n = contador('Hoje');
  if (n === null) return 'A ler…';
  if (n) return `${n} à sua espera`;
  return aCorrer().length ? 'A IA está a trabalhar' : 'Nada à sua espera';
}
/** O que se usa todos os dias está sempre à vista. As outras páginas abrem-se quando são precisas; fechadas, vê-se só aquela em que se está. */
const DE_SEMPRE = ['Hoje', 'Código', 'Trabalho', 'Publicar'];
const PAGS = 'nova_paginas2';
/** No telemóvel, os de todos os dias já estão na barra: «Mais» abre logo os outros. */
const paginasAbertas = () => { if (S.pagsAbertas === undefined) { try { S.pagsAbertas = localStorage.getItem(PAGS) === '1'; } catch { S.pagsAbertas = false; } } return S.pagsAbertas || Boolean(S.menuAberto); };
const lembrarPaginas = (sim) => { S.pagsAbertas = sim; try { localStorage.setItem(PAGS, sim ? '1' : ''); } catch { /* sem armazenamento */ } };
const abrirMenu = (sim) => () => { S.menuAberto = sim; desenhar(); if (sim) document.querySelector('nav.menu .n')?.focus({ preventScroll: true }); };
function menu() {
  const item = (p) => { const n = contador(p); return `<button type="button" class="n" ${S.pag === p ? 'aria-current="page"' : ''} ${n ? `aria-label="${p}, ${n} à sua espera"` : ''} ${faz(() => { S.menuAberto = false; return ir({ pag: p, tarefa: '' }); })}>${icone(!S.pid && p === 'Hoje' ? 'projectos' : p)}<span>${!S.pid && p === 'Hoje' ? 'Projectos' : p}</span>${n === null ? '<small aria-label="a contar">…</small>' : n ? `<small class="${p === 'Hoje' ? 'conta1' : ''}">${n}</small>` : ''}</button>`; };
  const grupo = (g) => { const l = GRUPOS.filter((p) => PAGINAS[p].g === g && !DE_SEMPRE.includes(p) && (S.pid || ['Guia', 'Definições'].includes(p))); return l.length ? `<div class="grupo" role="group" aria-label="${g || 'Hoje'}">${g ? `<p>${g}</p>` : ''}${l.map(item).join('')}</div>` : ''; };
  const subs = N().subs.filter((s) => !s.arquivado || s.id === S.sub);
  const nome = S.pid ? nomeSub(S.sub) || S.d.projecto?.name || '…' : 'Todos os projectos';
  return `<nav class="menu ${S.menuAberto ? 'aberto' : ''}" aria-label="Plataforma">${marca()}<div class="sitio"><b>${h(curto(nome, 60))}</b><span>${h(S.sub ? S.d.projecto?.name : estadoCurto())}</span><select data-m="nivel" aria-label="Onde está: mudar de projecto"><option value="*">Todos os projectos</option>${[...S.projectos, ...(S.pid && S.d.projecto && !S.projectos.some((p) => p.id === S.pid) ? [{ id: S.pid, name: `${S.d.projecto.name} (arquivado)` }] : [])].map((p) => `<option value="p:${h(p.id)}" ${p.id === S.pid && !S.sub ? 'selected' : ''}>${h(p.name)}</option>${p.id === S.pid ? subs.map((s) => `<option value="${h(s.id)}" ${s.id === S.sub ? 'selected' : ''}>› ${h(s.nome)}</option>`).join('') : ''}`).join('')}</select></div>${S.pid ? `${menuPedir()}<div class="procura"><input class="i" type="search" data-m="busca" value="${h(S.busca)}" aria-label="Procurar uma função ou um item" placeholder="Procurar" /></div>` : ''}<div class="lista">${S.pid ? `<div class="grupo" role="group" aria-label="Todos os dias">${DE_SEMPRE.map(item).join('')}</div><button type="button" class="n mais-pag" aria-expanded="${paginasAbertas()}" ${faz(() => { lembrarPaginas(!paginasAbertas()); desenhar(); })}><span>Todas as páginas</span></button>${paginasAbertas() ? ['Pensar', 'Construir', 'Usar', 'Investigar', 'Apoio'].map(grupo).join('') : DE_SEMPRE.includes(S.pag) ? '' : item(S.pag)}` : `<div class="grupo">${item('Hoje')}</div>${grupo('Apoio')}`}</div></nav>`;
}
/** No telemóvel: em que projecto se está, no cimo, e os sítios de todos os dias ao pé do polegar. */
const topoTel = () => `<button type="button" class="topo-tel" aria-label="Mudar de projecto ou de página" ${faz(abrirMenu(true))}><b>${h(S.pid ? nomeSub(S.sub) || S.d.projecto?.name || '…' : 'YourLab Projectos')}</b><span>${h(estadoCurto())}</span></button>`;
function barra() {
  const b = (p, ic, nome, fn, cls = '') => { const n = p ? contador(p) : 0; return `<button type="button" class="${cls}" ${p && S.pag === p && !S.menuAberto ? 'aria-current="page"' : ''} ${n ? `aria-label="${nome}, ${n} à sua espera"` : ''} ${faz(fn)}>${icone(ic)}<span>${nome}</span>${n ? `<small>${n}</small>` : ''}</button>`; };
  const vai = (p) => () => { S.menuAberto = false; return ir({ pag: p, tarefa: '' }); };
  return `<nav class="atalhos1" aria-label="Atalhos">${S.pid ? b('Hoje', 'Hoje', 'Hoje', vai('Hoje')) + b('Trabalho', 'Trabalho', 'Trabalho', vai('Trabalho')) + b('', 'mais', 'Pedir', () => pedirAlgo(), 'mais1') + b('Publicar', 'Publicar', 'Publicar', vai('Publicar')) : b('Hoje', 'projectos', 'Projectos', vai('Hoje')) + b('', 'mais', 'Novo', novoProjecto, 'mais1') + b('Definições', 'Definições', 'Definições', vai('Definições'))}${b('', 'menu', S.menuAberto ? 'Fechar' : 'Mais', abrirMenu(!S.menuAberto))}</nav><button type="button" class="menu-fundo ${S.menuAberto ? 'aberto' : ''}" aria-label="Fechar o menu" tabindex="-1" ${faz(abrirMenu(false))}></button>`;
}
/** A página inteira, com o que a rodeia. */
/** Enquanto uma IA usa esta sessão, vê-se em todas as páginas, e o que se faz fica escrito como feito por ela. */
const mudarAssistente = async (ligado) => { const r = await api('/auth/assistente', { method: 'POST', body: { ligado } }); S.user = { ...S.user, assistente: r.assistente }; desenhar(); avisar(r.assistente ? 'A partir de agora, o que se fizer aqui fica escrito como feito pela IA.' : 'Voltou a ser você.'); };
const faixaAssistente = () => (S.user?.assistente ? `<div class="alerta calma" role="status"><p><b>Uma IA está a usar esta sessão em seu nome.</b> O que ela fizer fica assinalado no histórico.</p><div class="fila junta">${bt('Voltei a ser eu', () => mudarAssistente(false), 's')}</div></div>` : '');
const moldura1 = (dentro) => (S.estudio && S.pid ? emEstudio(`${faixaAssistente()}${dentro}`) : `<div class="quadro">${menu()}<main><div class="dentro">${topoTel()}${faixaAssistente()}${dentro}</div></main>${barra()}</div>`);
/** A versão em uso das três páginas que têm versões. */
function versaoEmUso() {
  if (!S.pid || !['Canvas', 'Requisitos', 'Desenho'].includes(S.pag)) return '';
  const v = S.pag === 'Canvas' ? canvasDe(S.sub).emUso?.v : S.pag === 'Requisitos' ? conjuntos()[0]?.v : N().desenhos.find((d) => d.pai === paiAgora())?.v;
  return v ? `, versão ${v} em uso` : S.pag === 'Canvas' && canvasDe(S.sub).rascunho ? ', em rascunho' : '';
}

/** O que se procura: primeiro as coisas deste projecto, com o módulo de cada uma; no fim, as páginas da plataforma. */
function encontrados() {
  setTimeout(lerParaFio, 0);
  const t = Fio.liso(S.busca).trim();
  const l = acharNoFio(S.busca);
  const pags = [];
  for (const [p, x] of Object.entries(PAGINAS)) {
    if (Fio.liso(p).includes(t)) pags.push([p, x.porque, () => ir({ pag: p })]);
    for (const tb of Object.keys(x.tabs)) if (tb !== p && Fio.liso(tb).includes(t)) pags.push([`${p}, ${tb}`, '', async () => { await ir({ pag: p }); await ir({ tab: tb }); }]);
  }
  const nomeT = (x) => (x.tipo === 'modulo' ? 'Módulo' : maiuscula(Fio.nomeTipo(x.tipo)));
  const quantas = S.buscaTudo === S.busca ? 200 : 14;
  return cartao(`<h2>${conta(l.length, 'resultado', 'resultados')} para «${h(S.busca)}»</h2><div class="w">${l.slice(0, quantas).map((x) => linhaSimples(`<b>${h(curto(x.nome, 130))}</b>`, nomeT(x), x.fn, [x.tipo === 'modulo' ? '' : x.mod(), curto(x.tipo === 'codigo' ? x.desc : maiuscula(emPortugues(semMarcas(x.desc))), 120)].filter(Boolean).join('. '))).join('') || '<p class="m">Nada com essas palavras neste projecto.</p>'}</div>${l.length > quantas ? elo(`Ver ${l.length > 200 ? 'os primeiros 200' : `os ${l.length}`}`, () => { S.buscaTudo = S.busca; desenhar(); }) : ''}${codigoAVir() ? '<p class="m">A ler o código, para procurar também nas funções…</p>' : ''}`)
    + (pags.length ? cartao(`<h3>Páginas da plataforma</h3><div class="w">${pags.slice(0, 8).map(([n, d, fn]) => linhaSimples(`<b>${h(n)}</b>`, 'Abrir', () => { S.busca = ''; return fn(); }, d)).join('')}</div>`, 'junto') : '');
}

const cabeca = (onde, titulo, lead, lado = '', mais = '') => `<header class="topo"><div><p class="onde">${h(onde)}</p><h1>${h(titulo)}</h1><p class="lead">${h(lead)}${mais}</p></div>${lado}</header>`;
const abas = () => `<nav class="abas" aria-label="Separadores">${separadores().map((t) => `<button type="button" class="t" aria-pressed="${t === separador()}" ${faz(() => { S.lin = ''; S.q = ''; return ir({ tab: t, tarefa: '' }); })}>${t}</button>`).join('')}</nav>`;
/** Sem projecto escolhido: Hoje de todos, e o que vale para todos. */
function paginaTodos() {
  if (S.ecra) return `<header class="topo"><div>${bt(S.ecra.antes ? `‹ ${curto(S.ecra.antes.titulo, 44)}` : `‹ Voltar a ${S.pag}`, fecharEcra)}<h1 class="menor">${h(S.ecra.titulo)}</h1></div></header>${S.ecra.desenha()}`;
  if (S.pag === 'Definições') return cabeca('YourLab', 'Definições', 'O que vale para todos os projectos.') + abas() + PAGINAS.Definições.tabs[separador()]();
  if (S.pag === 'Guia' && S.user.role !== 'client') return cabeca('YourLab', 'Guia', PAGINAS.Guia.porque) + abas() + PAGINAS.Guia.tabs[separador()]();
  return cabeca('YourLab', 'Projectos', S.user.role === 'client' ? 'Escolha um projecto para ver em que ponto está.' : 'Tudo o que espera por si, em todos os projectos.') + ecraProjectos();
}
function pagina() {
  const p = PAGINAS[S.pag];
  if (!S.d.nova || !S.d.projecto) return falta('nova', 'este projecto') || falta('projecto', 'este projecto') || '<p class="espera">A abrir…</p>';
  if (S.busca) return encontrados();
  if (S.ecra) return `<header class="topo volta"><div>${bt(S.ecra.antes ? `‹ ${curto(S.ecra.antes.titulo, 44)}` : `‹ Voltar a ${moduloAberto()?.nome || S.pag}`, fecharEcra)}<h1 class="menor">${h(S.ecra.titulo)}</h1></div>${btEstudio()}</header>${S.ecra.desenha()}`;
  const mudanca = S.pag === 'Trabalho' && Boolean(S.tarefa);
  const noQuadro = Boolean(p.quadro) && S.vista === 'quadro';
  const tudo = !mudanca && !p.so && (S.vista === 'tudo' || !p.guiado);
  const guardado = ['arquivado', 'lixo'].includes(S.d.projecto.status) ? cartao(`<h2>Este projecto está ${S.d.projecto.status === 'lixo' ? 'no lixo' : 'arquivado'}</h2><p>Pode lê-lo. Para trabalhar nele, traga-o de volta.</p>${bt('Trazer de volta', async () => { await api(`${Q()}/nova/estado`, { method: 'POST', body: { estado: 'active' } }); await lerProjectos(); esquecer('projecto', 'nova'); await carregar(); avisar('Está outra vez na lista.'); }, 'p')}`, 'laranja') : '';
  if (S.pag === 'Caderno' && !tudo && oCaderno()) return paginaCaderno(guardado);
  const rev = revisoes(S.pag);
  const ronda = S.d.aberta?.id === S.tarefa ? S.d.aberta.change?.round : 0;
  const lead = !mudanca ? p.porque : S.tarefa === 'nova' ? 'Escreva numa frase. A IA trata do resto do pedido.' : `Uma mudança${S.sub || subDe(S.tarefa) ? ` em ${nomeSub(S.sub || subDe(S.tarefa))}` : ''}${ronda > 1 ? `, versão ${ronda}` : ''}. Nada entra no projecto sem o seu sim.`;
  const mod = moduloAberto();
  return `${cabeca(`${S.d.projecto.name}${S.sub ? ` › ${nomeSub(S.sub)}` : ''}${mod ? ' › Mapa' : ''}${versaoEmUso()}`, mod ? mod.nome : mudanca ? (S.tarefa !== 'nova' && S.d.aberta?.title) || 'Uma mudança' : S.pag, mod ? maiuscula(semMarcas(mod.frase)) : lead, `<div class="fila junta topo-lado">${mudanca || p.so || !p.guiado ? '' : tudo ? bt('‹ Voltar ao essencial', () => { S.lin = ''; lembrarVista('guiado'); return ir({ vista: 'guiado' }); }) : p.quadro ? `<div class="vistas vai-barra" role="group" aria-label="Vista">${[['quadro', 'Quadro'], ['guiado', 'Guiado']].map(([k, t]) => `<button type="button" class="t" aria-pressed="${k === (noQuadro ? 'quadro' : 'guiado')}" ${faz(() => { S.lin = ''; lembrarVista(k); return ir({ vista: k }); })}>${t}</button>`).join('')}</div>` : ''}${btEstudio()}</div>`, mudanca || tudo ? '' : lidoDoRepo(S.pag))}
${guardado}${mudanca || S.pag === 'Mapa' || (S.pag === 'Hoje' && !tudo && !S.sub) ? '' : cartaoDoRepo()}${noQuadro ? p.quadro() : tudo ? abas() + p.tabs[separador()]() : p.guiado()}
${mudanca || S.pag === 'Hoje' ? '' : blocoIA(S.pag)}
${rev.length && S.pag !== 'Hoje' && !mudanca ? cartao(`<details ${tudo ? '' : 'open'}><summary>A rever aqui, porque outra página mudou: ${rev.length}</summary>${linhas(rev.map((r) => ({ id: r.id, nome: r.texto, desc: r.porque, sub: r.sub, accoes: [ac('Já revi, está certo', () => mudar('revisao_fechar', { id: r.id }))] })))}</details>`) : ''}
${mudanca ? '' : rodape(S.pag === 'Plano' && S.pl === 'proposta' && !tudo ? 'Proposta' : S.pag, tudo)}`;
}

/**
 * Acerta a página que está à vista com a nova, em vez de a deitar fora: uma aplicação aberta numa moldura recomeça do
 * princípio sempre que sai da página, e perdia-se o que alguém estava a experimentar. O que se abriu continua aberto.
 */
function acertarPagina(a, b) {
  // A moldura fica como está, e só muda de tamanho.
  if (a.dataset?.ecra && a.dataset.ecra === b.dataset?.ecra) { for (const c of ['tele', 'alto']) a.classList.toggle(c, b.classList.contains(c)); return; }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(name === 'open' && a.tagName === 'DETAILS')) a.removeAttribute(name);
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value && !(name === 'open' && a.tagName === 'DETAILS')) a.setAttribute(name, value);
  const tem = (x) => x.nodeType === 1 && (x.matches('[data-ecra]') || x.querySelector('[data-ecra]'));
  const igual = (x, y) => x.nodeType === y.nodeType && x.nodeName === y.nodeName && Boolean(tem(x)) === Boolean(tem(y));
  let x = a.firstChild;
  for (const y of [...b.childNodes]) {
    // Uma moldura espera pelo seu lugar: o que vier antes entra antes dela, e o que já não existe sai.
    while (x && tem(y) && !tem(x)) { const fora = x; x = x.nextSibling; fora.remove(); }
    if (!x || (tem(x) && !tem(y))) { a.insertBefore(y, x); continue; }
    const depois = x.nextSibling;
    if (!igual(x, y)) x.replaceWith(y); else if (x.nodeType === 1) acertarPagina(x, y); else if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue;
    x = depois;
  }
  while (x) { const fora = x; x = x.nextSibling; fora.remove(); }
}
function desenhar() {
  // O quadro sai e volta a entrar: quem estava a escrever nele continua no mesmo sítio.
  const noQuadro = document.activeElement?.closest?.('.casa-quadro,.sq') ? document.activeElement : null;
  // O que se está a escrever não se perde quando a página se volta a desenhar.
  const escrito = [...document.querySelectorAll('#app textarea[id]')].map((x) => [x.id, x.value, x.defaultValue]).filter(([, a, b]) => a !== b);
  accoes = [];
  const el = document.getElementById('app');
  // O que se abriu continua aberto, enquanto se está na mesma página.
  const sitio1 = [S.pid, S.sub, S.pag, S.tarefa].join('|');
  const abertas1 = S.sitio1 === sitio1 ? [...el.querySelectorAll('details[id][open]')].map((x) => x.id) : [];
  S.sitio1 = sitio1;
  const campo = ['q', 'busca', 'cg'].includes(document.activeElement?.dataset?.m) ? document.activeElement.dataset.m : '';
  const foco = campo ? document.activeElement.selectionStart : null;
  // Nem o sítio onde se estava a escrever.
  const aEscrever = document.activeElement?.matches?.('#app textarea[id]') ? document.activeElement : null;
  const cursor = aEscrever && [aEscrever.id, aEscrever.selectionStart, aEscrever.selectionEnd];
  let html;
  if (!S.user) html = ecraEntrar();
  else if (!S.pid) html = S.user.role === 'client' ? `<main><div class="dentro">${marca()}${paginaTodos()}<div class="fila">${S.pag === 'Definições' ? bt('Voltar aos projectos', () => ir({ pag: 'Hoje' })) : bt('A minha conta', () => ir({ pag: 'Definições' }))}${bt('Sair', sair)}</div></div></main>` : moldura1(paginaTodos());
  else if (S.d.nova && S.d.projecto && ((S.reuniao && oCaderno()) || (S.cadCliente && ehCliente()))) html = reuniaoCad();
  else if (ehCliente()) html = `<main><div class="dentro">${marca()}${S.d.nova && S.d.projecto ? ecraCliente() : '<p class="espera">A abrir…</p>'}<div class="fila">${bt('Todos os projectos', () => ir({ pid: '' }))}</div></div></main>`;
  else html = moldura1(pagina());
  if (el.querySelector('[data-ecra] iframe')) { const nova1 = document.createElement('template'); nova1.innerHTML = `<div>${html}</div>`; acertarPagina(el, Object.assign(nova1.content.firstChild, { id: el.id, className: el.className })); } else el.innerHTML = html;
  if (S.estudio) arrumarEstudio();
  for (const id of abertas1) { const x = document.getElementById(id); if (x) x.open = true; }
  for (const [id, v, antes] of escrito) { const x = document.getElementById(id); if (x && x.defaultValue === antes) x.value = v; }
  crescerTodos();
  if (cursor) { const x = document.getElementById(cursor[0]); x?.focus({ preventScroll: true }); x?.setSelectionRange(cursor[1], cursor[2]); }
  for (const x of el.querySelectorAll('.abas .t[aria-pressed=true]')) x.parentElement.scrollLeft = Math.max(0, x.offsetLeft - x.parentElement.offsetLeft - 60);
  document.title = S.pid && S.d.projecto ? `${S.pag}, ${S.d.projecto.name}` : 'Projectos, YourLab';
  if (foco !== null) { const i = el.querySelector(`[data-m=${campo}]`); if (i) { i.focus(); i.setSelectionRange(foco, foco); } }
  ligarMesa(noQuadro);
  ligarJornada(noQuadro);
  ligarSequencia(noQuadro);
  ligarCodigo();
  ligarMapa();
  S.ecra?.depois?.();
  depoisDoQuadro();
}

document.addEventListener('click', (ev) => {
  const el = ev.target.closest('[data-a]');
  if (!el || !document.getElementById('app').contains(el)) return;
  const fn = accoes[Number(el.dataset.a)];
  if (!fn) return;
  if (el.disabled) return;
  correr(async () => { el.disabled = true; try { await fn(ev); } finally { el.disabled = false; } });
});
document.addEventListener('submit', (ev) => { if (ev.target.dataset.f === 'entrar') { ev.preventDefault(); entrar1(ev.target); } if (ev.target.dataset.f === 'tarefa') { ev.preventDefault(); correr(() => juntarTarefa(ev.target)); } });
document.addEventListener('input', (ev) => { const { m } = ev.target.dataset; if (['q', 'busca', 'cg'].includes(m)) { S[m] = ev.target.value; desenhar(); } });
document.addEventListener('change', (ev) => {
  const { m } = ev.target.dataset;
  const { value } = ev.target;
  if (m === 'nivel') correr(() => (value === '*' ? ir({ pid: '', pag: 'Hoje' }) : value.startsWith('p:') ? (value.slice(2) === S.pid ? ir({ sub: '' }) : ir({ pid: value.slice(2) })) : ir({ sub: value })));
  if (m === 'cg-bloco') { Object.assign(COD, { b: value, path: '', s: -1, nivel: [] }); desenhar(); }
  if (m === 'pessoa') { S.pessoa = ev.target.value; desenhar(); }
  if (m === 'jornada-ecras') { const l = todosEcras().filter((e) => e.jornada === value); Object.assign(EC, { jornada: value, ...(l[0] ? { id: l[0].id, it: '' } : {}) }); desenhar(); }
  if (m === 'quem-fez') { S.quemFez = value; desenhar(); }
});

async function arrancar() {
  if (S.token) {
    try { S.user = (await api('/auth/me')).user; } catch { S.user = null; }
  }
  if (S.user) {
    await lerProjectos();
  }
  doEndereco();
  await carregar();
}
arrancar();
