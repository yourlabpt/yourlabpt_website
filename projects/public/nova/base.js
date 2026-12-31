/**
 * Nova plataforma, base: o estado, o servidor, as janelas e as peças de ecrã.
 * As páginas estão em paginas.js, o desenho em desenho.js, a moldura em app.js.
 */
/* eslint-disable no-unused-vars */
const API = '/api/projects';
const CHAVE = 'requirements_platform_token'; // a mesma sessão da plataforma antiga

const S = {
  token: '', user: null, projectos: [], pid: '', sub: '', pag: 'Hoje', vista: 'guiado', tab: {}, lin: '', busca: '',
  d: {}, // o que se leu deste projecto, por nome
  pai: '', sel: '', lente: 'apps', pessoa: '', comp: null, ecra: null, q: null, saltar: 0, tarefa: '', novo: null,
  qn: null, melhora: false, edita: false, op: 0, dec: '', jn: '', ped: null, explica: null, outraVersao: false, cq: '', semana: '', // onde vai cada página guiada
};
try { S.token = localStorage.getItem(CHAVE) || ''; } catch { /* sem armazenamento */ }

const h = (v) => String(v === null || v === undefined ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lista = (v) => (Array.isArray(v) ? v : []);
const quando = (iso) => {
  const t = Date.parse(iso || '');
  if (!t) return '';
  const dias = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000);
  return dias <= 0 ? 'hoje' : dias === 1 ? 'ontem' : dias < 7 ? `há ${dias} dias` : new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
};
const PRIORIDADE = [['high', 'Alta'], ['medium', 'Média'], ['low', 'Baixa']];
const curto = (t, n = 140) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

// ---- acções: cada botão guarda a sua função enquanto o ecrã existir -------------------
let accoes = [];
const faz = (fn) => { accoes.push(fn); return `data-a="${accoes.length - 1}"`; };
const bt = (nome, fn, cls = 'k', extra = '') => (typeof fn === 'string'
  ? `<a class="${cls}" href="${h(fn)}" ${extra}>${h(nome)}</a>`
  : `<button type="button" class="${cls}" ${faz(fn)} ${extra}>${h(nome)}</button>`);
const ac = (nome, fn, dica = '') => ({ nome, fn, dica });

// ---- servidor --------------------------------------------------------------------------
async function api(caminho, { method = 'GET', body } = {}) {
  const form = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers = { ...(S.token ? { Authorization: `Bearer ${S.token}` } : {}), ...(form ? {} : { 'Content-Type': 'application/json' }), ...(method === 'POST' ? { 'X-Prefer-Async': '1' } : {}) };
  const vai = () => fetch(API + caminho, { method, headers, body: body ? (form ? body : JSON.stringify(body)) : undefined });
  // Uma leitura que não chegou lá tenta-se outra vez. Uma mudança não: podia ficar feita duas vezes.
  const r = await vai().catch((e) => (method === 'GET' ? new Promise((ok) => { setTimeout(ok, 800); }).then(vai) : Promise.reject(e)))
    .catch(() => { throw new Error(method === 'GET' ? 'Não consegui falar com a plataforma. Veja se tem internet, e tente outra vez.' : 'Não consegui falar com a plataforma, e não sei se ficou guardado. Recarregue a página para ver.'); });
  const t = await r.text();
  let j = null;
  try { j = t ? JSON.parse(t) : null; } catch { j = { message: r.status === 404 ? 'Esta página é mais nova do que o servidor. O código foi instalado, e falta reiniciar o serviço.' : 'O servidor não respondeu como devia. Tente outra vez daqui a um minuto.' }; }
  if (r.status === 401 && S.user) { S.user = null; S.token = ''; desenhar(); throw new Error('A sessão terminou. Entre outra vez.'); }
  if (!r.ok) { const e = new Error(j?.message || `Erro ${r.status}`); e.status = r.status; e.dados = j; throw e; }
  if (r.status === 202 && j?.jobId) return esperar(j.jobId);
  return j;
}
/** Um pedido que o servidor acaba mais tarde. */
async function esperar(id) {
  for (let i = 0; i < 300; i += 1) {
    await new Promise((ok) => setTimeout(ok, i < 20 ? 1500 : 4000));
    const j = await api(`/jobs/${encodeURIComponent(id)}`);
    if (j?.status !== 'done') continue;
    if (j.httpStatus >= 400) throw Object.assign(new Error(j.body?.message || `Erro ${j.httpStatus}`), { status: j.httpStatus, dados: j.body });
    return j.body;
  }
  throw new Error('O pedido demorou demasiado. Tente de novo.');
}

const P = () => `/projects/${encodeURIComponent(S.pid)}`;
const Q = () => `/${encodeURIComponent(S.pid)}`;
const N = () => S.d.nova || { subs: [], blocos: [], ligacoes: [], pessoas: [], vistas: [], canvas: {}, ciclos: [], revisoes: [], problemas: [], publicacoes: [], lixo: [], adiadas: [], abertas: [], propostas: {}, vistos: '', etiquetas: {}, desenhos: [], alojamento: {}, jornadas: [], sequencias: [], documentos: [], entidades: [], conjuntos: [], aprovacoes: [], mostrar: [], adiamentos: {}, avisos: [], tiposAviso: [], casa: {}, sinais: { limites: {}, pontos: [] }, ecras: {}, vistorias: {}, fases: [], pagamentos: [], diferencas: [], comercial: { propostas: {} }, ordens: [], circulos: [], confirmacoes: [], regras: [], regrasTodas: [], rotulos: {}, servem: {}, respondidas: {}, pontos: {}, alertas: [], pronto: null, perguntas: { projecto: [], sub: [], modelo: [] } };

const FONTES = {
  projecto: () => api(P()).then((r) => r.project),
  nova: () => api(`${Q()}/nova`).then((r) => r.nova),
  // Também as feitas: contam-se nas peças e na meta da semana. O registo de cada pedido à IA não é uma tarefa.
  tarefas: () => api(`${P()}/work-items?showCompleted=true&limit=500`).then((r) => r.workItems.filter((t) => !(t.aiRun && ['completed', 'cancelled'].includes(t.status)))),
  requisitos: () => api(`${P()}/requirements?limit=500`).then((r) => r.requirements),
  decisoes: () => api(`${Q()}/decisions-log`),
  pasta: () => api(`${Q()}/workspace`),
  impacto: () => api(`${Q()}/workspace/canvas-impact`).then((r) => r.map),
  medidas: () => api(`${Q()}/measures`),
  historico: () => api(`${P()}/activity`),
  intencao: () => api(`${Q()}/intake`),
  temas: () => api(`${Q()}/epics`),
  servidor: () => api(`${Q()}/nova/ordens`),
  propostas: () => api(`${P()}/proposals`),
  mockups: () => api(`${Q()}/mockups`).then((r) => r.sessions),
  sugestoes: () => api(`${P()}/work-items/suggestions`).then((r) => r.suggestions),
  deriva: () => api(`${Q()}/workspace/drift`),
  acerto: () => api(`${Q()}/nova/acerto`),
  leitura: () => api(`${Q()}/nova/sincronizar`).then((r) => r.leitura),
  claude: () => api(`${Q()}/claude-sessions`),
  motores: () => api(`${Q()}/ai-engines`),
  chaves: () => api('/auth/access-keys').then((r) => r.keys),
  utilizadores: () => api('/users').then((r) => r.users),
  git: () => api('/git-provider/settings').then((r) => r.settings),
  modelos: () => api('/llm-provider/settings').then((r) => r.settings),
  google: () => api('/auth/google/settings'),
  pesquisa: () => api('/nova-pesquisa'),
  personas: () => api('/agent-platform/personas'),
  ferramentas: () => api('/mcp-tools').then((r) => r.tools),
  casa: () => api('/nova-casa').then((r) => r.casa),
  instrucoes: () => api('/prompt-packs').then((r) => r.packs),
};
const DO_PROJECTO = ['projecto', 'nova', 'tarefas', 'requisitos', 'decisoes', 'pasta', 'impacto', 'medidas', 'historico', 'mockups', 'sugestoes', 'deriva', 'acerto', 'leitura', 'claude', 'motores', 'intencao', 'temas', 'codigo', 'servidor', 'propostas'];

/** Lê o que falta. Uma fonte que falha guarda o motivo: a página diz qual foi e porquê. */
async function ler(...nomes) {
  const pid = S.pid;
  const falta = nomes.filter((n) => S.d[n] === undefined && !(S.d.falhas || {})[n]);
  await Promise.all(falta.map(async (n) => {
    try {
      const v = await FONTES[n]();
      if (!DO_PROJECTO.includes(n) || pid === S.pid) S.d[n] = v === undefined ? null : v;
    } catch (e) {
      if (!DO_PROJECTO.includes(n) || pid === S.pid) S.d.falhas = { ...(S.d.falhas || {}), [n]: e.message };
    }
  }));
  return falta.length > 0;
}
const esquecer = (...nomes) => {
  // O que falta para construir conta-se no servidor, com o projecto e o repositório: se um deles mudou, volta-se a contar.
  if (S.d.nova && nomes.some((n) => ['projecto', 'pasta'].includes(n))) S.d.prontoVelho = true;
  if (nomes.includes('nova')) S.d.prontoVelho = false;
  for (const n of nomes) { delete S.d[n]; if (S.d.falhas) delete S.d.falhas[n]; }
};

/** Uma mudança no modelo novo. Se alguém escreveu entretanto, mostra o que lá está agora. */
let filaMudar = Promise.resolve();
/** Uma de cada vez: sair de um campo e carregar logo num botão são duas mudanças seguidas. */
const mudar = (op, args, opcoes) => { const pid = S.pid; const { rev } = N(); const r = filaMudar.then(() => (pid === S.pid ? mudarJa(op, args, opcoes)
  // Saiu-se do projecto com uma mudança na fila: vai para o projecto onde foi feita.
  : api(`/${encodeURIComponent(pid)}/nova`, { method: 'POST', body: { op, args, rev } }))); filaMudar = r.catch(() => null); return r; };
async function mudarJa(op, args = {}, { calado = false, quieto = false } = {}) {
  try {
    const r = await api(`${Q()}/nova`, { method: 'POST', body: { op, args, rev: N().rev } });
    S.d.nova = r.nova;
    if (['apagar', 'recuperar'].includes(op)) esquecer('projecto', 'tarefas');
    esquecer('historico');
    if (quieto) return r; // quem chamou desenha o que precisar
    if (r.aviso && !calado) avisar(r.aviso, r.anular ? ['Anular', () => mudar('recuperar', { id: r.anular })] : null);
    await carregar();
    return r;
  } catch (e) {
    if (e.status === 409) { esquecer('nova'); await carregar(); }
    throw e;
  }
}
/** Uma acção da plataforma que já existia: chama, diz o resultado e volta a ler. */
async function pedir(caminho, opcoes, aviso, ...reler) {
  const r = await api(caminho, opcoes);
  esquecer('historico', ...reler);
  if (aviso) avisar(aviso);
  await carregar();
  return r;
}

// ---- aviso e janelas -------------------------------------------------------------------
let relogio = 0;
let aCorrerAviso = '';
function avisar(t, accao = null, mau = false) {
  const el = document.getElementById('aviso');
  el.innerHTML = `<div class="${mau ? 'mau' : ''}"><span>${h(t)}</span><button type="button" class="k">${h(accao ? accao[0] : 'Fechar')}</button></div>`;
  el.querySelector('button').onclick = () => { el.innerHTML = ''; if (accao) correr(accao[1]); };
  clearTimeout(relogio);
  relogio = setTimeout(() => { el.innerHTML = ''; }, accao || mau ? 12000 : /…$/.test(t) ? 120000 : 6000);
  aCorrerAviso = /…$/.test(t) && !accao ? t : '';
}
/** «A ler o código…» fica até acabar o que se estava a fazer, e sai logo a seguir. */
function largarAviso(meu) { if (meu && aCorrerAviso === meu) { aCorrerAviso = ''; document.getElementById('aviso').innerHTML = ''; } }
async function correr(fn, ev) {
  const antes = aCorrerAviso;
  try { await fn(ev); } catch (e) { avisar(dito(e), null, true); }
  if (aCorrerAviso !== antes) largarAviso(aCorrerAviso);
}
/** Um engano do programa não se mostra em inglês a quem o usa: diz-se o que fazer, e o resto fica na consola. */
function dito(e) {
  if (!(e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError)) return e.message;
  console.error(e);
  return 'Esta parte falhou, e não foi nada que fizesse. Recarregue a página. Se acontecer outra vez, diga à equipa o que estava a fazer.';
}

/**
 * Uma pergunta numa janela. `campos`: { id, nome, ajuda, tipo, valor, opcoes, obrigatorio }.
 * `fim` recebe os valores; se falhar, a janela fica aberta com o motivo.
 */
const linhaCaso = (c = {}) => `<div class="caso"><input class="i" aria-label="Nome do caso" placeholder="Nome" value="${h(c.title)}" /><input class="i" aria-label="Quando acontece" placeholder="Quando…" value="${h(c.when)}" /><input class="i" aria-label="O que se vê" placeholder="Então…" value="${h(c.then)}" /><button type="button" class="k" data-menos-caso aria-label="Retirar este caso">×</button></div>`;
/** O que se escreveu e ainda não seguiu: fica neste aparelho até seguir. Uma página que fecha não o leva. */
const RASC = 'nova_rascunho:';
const rascunhoLocal = (k) => { try { return JSON.parse(localStorage.getItem(RASC + k) || 'null') || {}; } catch { return {}; } };
const guardarRascunho = (k, v) => { try { if (v && Object.values(v).some(Boolean)) localStorage.setItem(RASC + k, JSON.stringify(v)); else localStorage.removeItem(RASC + k); } catch { /* sem armazenamento */ } };
/** `rascunho`: o nome com que se guarda o que se vai escrevendo. */
function janela(titulo, campos, fim, { botao = 'Guardar', texto = '', perigo = false, rascunho = '' } = {}) {
  if (rascunho) { const tinha = rascunhoLocal(rascunho); campos = campos.map((c) => (tinha[c.id] && c.tipo !== 'password' ? { ...c, valor: tinha[c.id] } : c)); }
  const d = document.getElementById('janela');
  const padrao = (c) => Padroes.doCampo(c);
  const arrumar = podeMelhorar() ? campos.filter(padrao) : [];
  const campo = (c) => {
    const at = `name="${h(c.id)}" ${c.obrigatorio ? 'required' : ''}`;
    // Uma frase escreve-se num campo que cresce com ela; «Enter» guarda, como numa linha só.
    const frase = padrao(c) && !c.tipo;
    const dentro = frase ? `<textarea ${at} rows="2" data-frase>${h(c.valor)}</textarea>`
      : c.tipo === 'texto' ? `<textarea ${at} rows="${Math.max(3, c.linhas || 5)}">${h(c.valor)}</textarea>`
      : c.tipo === 'escolha' ? `<select ${at}>${c.opcoes.map(([v, n]) => `<option value="${h(v)}" ${String(v) === String(c.valor ?? '') ? 'selected' : ''}>${h(n)}</option>`).join('')}</select>`
        : c.tipo === 'cartoes' ? `<div class="cx-motores">${c.opcoes.map(([v, n, x, parado]) => `<label class="${parado ? 'cx-parado' : ''}"><input type="radio" name="${h(c.id)}" value="${h(v)}" ${v === c.valor && !parado ? 'checked' : ''} ${parado ? 'disabled' : ''} /><span><b>${h(n)}</b><span>${h(x)}</span></span></label>`).join('')}</div>`
        : c.tipo === 'casos' ? `<div class="casos" data-casos="${h(c.id)}">${lista(c.valor).map(linhaCaso).join('')}</div><button type="button" class="k" data-mais-caso>Juntar um caso</button>`
        // Várias de uma lista: as escolhidas em cima, e uma procura quando são muitas.
        : c.tipo === 'varios' ? `<div class="varios" data-varios="${h(c.id)}">${c.opcoes.length > 10 ? '<input class="i" type="search" data-acha placeholder="Procurar" aria-label="Procurar na lista" />' : ''}<div class="varios-l">${[...c.opcoes].sort((a, b) => Number(lista(c.valor).includes(b[0])) - Number(lista(c.valor).includes(a[0]))).map(([v, n]) => `<label><input type="checkbox" value="${h(v)}" ${lista(c.valor).includes(v) ? 'checked' : ''} /> <span>${h(n)}</span></label>`).join('') || '<p class="m">Ainda não há nenhum.</p>'}</div></div>`
        : c.tipo === 'ficheiro' ? `<input class="i" type="file" ${at} />`
          : `<input class="i" type="${c.tipo || 'text'}" ${at} value="${h(c.valor)}" ${c.tipo === 'password' ? 'autocomplete="new-password"' : ''} />`;
    // Uma pergunta para pensar, sem resposta obrigatória, e o porquê de um campo: abrem-se ali, para não se perder o que se escreveu.
    const porque = c.porque && pergunto(c.porque) ? `<details class="pq"><summary>Porquê?</summary><p>${h(ideia(c.porque).porque)}</p></details>` : '';
    if (c.tipo === 'ideia') return pergunto(c.id) ? `<div class="casa inteira"><details class="pq pensar"><summary>${h(ideia(c.id).pergunta)}</summary><p>${h(ideia(c.id).porque)}</p></details></div>` : '';
    const so = c.quando ? `data-quando="${h(c.quando.join('='))}"` : '';
    const inteira = frase || ['texto', 'casos', 'cartoes', 'varios', 'ficheiro'].includes(c.tipo) ? 'inteira' : '';
    // Uma escolha que quase sempre é a mesma diz-se numa linha, e só se abre para a mudar.
    const escolhida = c.dobra && c.opcoes.find(([v, , , parado]) => v === c.valor && !parado);
    if (escolhida) return `<div class="casa inteira" ${so}><details class="escolha1"><summary>${h(c.dobra)} <b data-escolhida>${h(escolhida[1])}</b></summary><div class="campo" role="group" aria-label="${h(c.nome)}">${dentro}</div></details></div>`;
    if (['casos', 'cartoes', 'varios'].includes(c.tipo)) return `<div class="casa inteira" ${so}><div class="campo" role="group" aria-label="${h(c.nome)}">${h(c.nome)}${dentro}</div></div>`;
    return `<div class="casa ${inteira}" ${so}><label class="campo">${h(c.nome)}${c.ajuda ? `<small>${h(c.ajuda)}</small>` : ''}${dentro}</label>${porque}</div>`;
  };
  const escreve = campos.some((c) => padrao(c) || c.tipo === 'texto');
  d.className = escreve ? 'larga' : '';
  d.innerHTML = `<form><header><h2>${h(titulo)}</h2>${texto ? `<p>${h(texto)}</p>` : ''}</header><div class="campos">${campos.map(campo).join('')}</div><footer><p class="erro" role="alert" hidden></p>${arrumar.length ? '<p class="m">Escreva como lhe sair. A IA arruma a frase, e você confirma antes de guardar.</p>' : ''}<div class="fila"><button class="p" type="submit">${h(botao)}</button>${arrumar.length ? '<button class="s melhorar" type="button">Melhorar com a IA</button>' : ''}<button class="s largar" type="button">Cancelar</button></div></footer></form>`;
  const f = d.querySelector('form');
  const er = f.querySelector('.erro');
  const dizerErro = (t) => { er.textContent = t; er.hidden = !t; };
  f.querySelector('.largar').onclick = () => d.close();
  f.querySelector('.melhorar')?.addEventListener('click', async (ev) => {
    dizerErro('');
    try { await melhorarTextos(arrumar.map((c) => ({ el: f.elements[c.id], nome: c.nome, ajuda: c.ajuda, padrao: padrao(c) })).filter((c) => c.el && !c.el.closest('[hidden]')), titulo, ev.currentTarget); } catch (e) { dizerErro(e.message); }
  });
  // «Esc» fecha sem perguntar só quando não há nada escrito a perder.
  const escrito = () => JSON.stringify([...new FormData(f)].map(([k, x]) => [k, typeof x === 'string' ? x : x.name]));
  const inicio = escrito();
  let avisado = false;
  d.oncancel = (ev) => { if (escreve && !rascunho && !avisado && escrito() !== inicio) { ev.preventDefault(); avisado = true; dizerErro('Tem texto por guardar. Carregue outra vez em Esc para sair sem o guardar.'); } };
  f.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing && ev.target.matches('textarea') && (ev.ctrlKey || ev.metaKey || (ev.target.matches('[data-frase]') && !ev.shiftKey))) { ev.preventDefault(); f.requestSubmit(); } });
  // Um campo que só faz sentido com certa escolha aparece com ela.
  const acertar = () => { for (const x of f.querySelectorAll('[data-quando]')) { const [k, v] = x.dataset.quando.split('='); x.hidden = new FormData(f).get(k) !== v; } };
  if (rascunho) f.addEventListener('input', () => guardarRascunho(rascunho, Object.fromEntries([...new FormData(f)].filter(([k, x]) => typeof x === 'string' && f.elements[k]?.matches?.('textarea,input:not([type=password])')))));
  f.addEventListener('change', acertar);
  f.addEventListener('input', (ev) => { if (!ev.target.matches('[data-acha]')) return; const q = ev.target.value.trim().toLowerCase(); for (const l of ev.target.closest('[data-varios]').querySelectorAll('label')) l.hidden = Boolean(q) && !l.textContent.toLowerCase().includes(q); });
  f.addEventListener('change', (ev) => { const d1 = ev.target.closest('.escolha1'); if (d1 && ev.target.checked) d1.querySelector('[data-escolhida]').textContent = ev.target.closest('label').querySelector('b').textContent; });
  acertar();
  f.addEventListener('click', (ev) => { if (ev.target.matches('[data-mais-caso]')) { const casa = ev.target.previousElementSibling; casa.insertAdjacentHTML('beforeend', linhaCaso()); casa.lastElementChild.querySelector('input').focus(); } if (ev.target.matches('[data-menos-caso]')) ev.target.closest('.caso').remove(); });
  if (perigo) f.querySelector('.p').classList.add('perigo');
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const b = f.querySelector('.p');
    b.disabled = true;
    dizerErro('');
    try {
      const v = Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, typeof x === 'string' ? x.trim() : x]));
      for (const el of f.querySelectorAll('[data-frase]')) if (typeof v[el.name] === 'string') v[el.name] = v[el.name].replace(/\s*\n\s*/g, ' ');
      for (const casa of f.querySelectorAll('[data-casos]')) v[casa.dataset.casos] = [...casa.querySelectorAll('.caso')].map((x) => { const [title, when, then] = [...x.querySelectorAll('input')].map((y) => y.value.trim()); return { title, when, then }; }).filter((x) => x.title || x.when || x.then);
      for (const casa of f.querySelectorAll('[data-varios]')) v[casa.dataset.varios] = [...casa.querySelectorAll('input[type=checkbox]:checked')].map((x) => x.value);
      const r = await fim(v);
      if (rascunho) guardarRascunho(rascunho, null);
      if (r !== false && f.isConnected) d.close();
    } catch (e) { dizerErro(dito(e)); }
    b.disabled = false;
  };
  if (!d.open) d.showModal();
  // O cursor vai para o primeiro campo, e não para a zona que desliza.
  if (escreve) f.querySelector('.campos textarea, .campos input:not([type=radio]), .campos select')?.focus();
}
/** Só fica a vermelho o que tira alguma coisa. Aceitar, repor ou criar é um botão como os outros. */
const TIRA = /^(Apagar|Tirar|Retirar|Deitar|Desligar|Esvaziar|Revogar|Arquivar|Limpar|Começar do zero|Rejeitar)/;
const confirmar = (titulo, texto, fim, botao = 'Apagar') => janela(titulo, [], fim, { botao, texto, perigo: TIRA.test(botao) });

// ---- peças de ecrã ---------------------------------------------------------------------
const AMARELO = /falta|rever|espera|falh|aberto|parad|rascunho|proposta|c[ií]rculo|sem frase/i;
const VERDE = /feit|aprovad|ligad|em uso|passa|aceite|cumprid|provado|conclu|juntad/i;
const cor = (e) => (/por provar|n[aã]o ligad|por ligar/i.test(e || '') ? '' : AMARELO.test(e || '') ? 'av' : VERDE.test(e || '') ? 'ok' : '');
const estado = (e) => (e ? `<span class="e ${cor(e)}">${h(e)}</span>` : '');
const nomeSub = (id) => N().subs.find((s) => s.id === id)?.nome || '';
const subDe = (id) => N().etiquetas[id] || '';
/** Está neste nível? No projecto vê-se tudo; num subprojecto, o que é dele e o que vem de cima. */
const aqui = (sub) => !S.sub || !sub || sub === S.sub;

/** Uma linha que abre as suas acções. `x`: { id, nome, desc, estado, sub, accoes, corpo }. */
function linha(x) {
  const aberta = S.lin === x.id;
  const de = S.sub ? (x.sub ? '' : x.sub === undefined ? '' : `vem de ${S.d.projecto?.name}`) : nomeSub(x.sub);
  const dentro = `<span><b>${h(x.nome)}</b>${x.desc ? `<br><span class="m">${h(curto(x.desc))}</span>` : ''}</span><span class="fim">${estado(x.estado)}${de ? `${x.estado ? '<br>' : ''}<span class="m">${h(de)}</span>` : ''}</span>`;
  // Sem nada para fazer nem para ler, uma linha não finge que abre.
  if (!lista(x.accoes).some(Boolean) && !x.corpo) return `<div class="linha"><div class="r">${dentro}</div></div>`;
  // Com uma só coisa para fazer, um toque chega. Apagar e retirar continuam a mostrar primeiro o botão.
  const [so, outra] = lista(x.accoes).filter(Boolean);
  if (so && !outra && !x.corpo && !x.abrir && !/^(Apagar|Retirar|Rejeitar|Revogar|Tirar|Marcar)/.test(so.nome)) return typeof so.fn === 'string' ? `<div class="linha"><a class="r" href="${h(so.fn)}" target="_blank" rel="noopener">${dentro}</a></div>` : `<div class="linha"><button type="button" class="r um" aria-label="${h(`${so.nome}: ${x.nome}`)}" ${faz(so.fn)}>${dentro}</button></div>`;
  return `<div class="linha"><button type="button" class="r" aria-expanded="${aberta}" ${faz(() => { S.lin = aberta ? '' : x.id; if (!aberta && x.abrir) x.abrir(); desenhar(); })}>${dentro}</button>${aberta ? `${x.corpo ? `<div class="accoes">${x.corpo()}</div>` : ''}<div class="accoes">${lista(x.accoes).filter(Boolean).map((a) => bt(a.nome, a.fn, /^(Apagar|Retirar|Rejeitar|Revogar)/.test(a.nome) ? 'k perigo' : 'k', a.dica ? `title="${h(a.dica)}"` : '')).join('')}</div>` : ''}</div>`;
}
const linhas = (l, vazio = 'Ainda não há nada aqui.') => `<div class="w">${l.length ? l.sort((a, b) => (S.sub ? Number(b.sub === S.sub) - Number(a.sub === S.sub) : 0)).map(linha).join('') : `<p class="m">${h(vazio)}</p>`}</div>`;
const cartao = (dentro, cls = '') => `<section class="b ${cls}">${dentro}</section>`;
const falhou = (fonte) => (S.d.falhas || {})[fonte] || '';

/** Pôr um item da plataforma antiga dentro de um subprojecto. */
const porNumSub = (id, nome) => (N().subs.length ? ac('Pôr num subprojecto', () => janela(`A que subprojecto pertence «${curto(nome, 60)}»?`, [{ id: 'sub', nome: 'Subprojecto', tipo: 'escolha', valor: subDe(id), opcoes: [['', 'Ao projecto inteiro'], ...N().subs.map((s) => [s.id, s.nome])] }], (v) => mudar('etiquetar', { ids: [id], sub: v.sub }))) : null);
/** Uma tarefa nova, já no subprojecto certo. */
async function criarTarefa({ titulo, texto, tamanho = 'medium', sub = S.sub, refs = [] }) {
  const r = await api(`${P()}/work-items`, { method: 'POST', body: { title: titulo, descriptionMarkdown: texto || titulo, complexity: tamanho, deliveryStageId: 'implementation', status: 'planned', sourceRefs: refs } });
  if (sub) await mudar('etiquetar', { ids: [r.workItem.id], sub }, { calado: true });
  esquecer('tarefas');
  return r.workItem;
}
