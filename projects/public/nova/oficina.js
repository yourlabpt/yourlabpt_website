/**
 * Nova plataforma, a oficina: o que a plataforma antiga já fazia bem e aqui se usa na moldura
 * nova. O quadro onde se muda um diagrama à mão, os ficheiros do repositório, os ecrãs, o que
 * mais muda depois de guardar, os requisitos por área, e o resultado de uma tarefa.
 */
/* eslint-disable no-unused-vars, no-undef */

// ---- os ficheiros do quadro de diagramas, lidos só quando são precisos -----------------
// O editor é o da plataforma antiga, sem mudar uma linha. Isto é o que ele espera encontrar à volta.
window.showToast = (t, tipo) => avisar(t, null, tipo === 'error');
window.apiRequest = (caminho, opcoes) => api(caminho, opcoes);
window.IosKit = { escapeHtml: h, icon: () => '', badge: (_, t) => `<span class="m">${h(t)}</span>` };
Object.defineProperty(window, 'state', { get: () => ({ selectedProject: S.d.projecto }) });
const codigoNoGitHub = (p) => { const r = S.d.projecto?.repository; const base = String(r?.url || '').replace(/\.git$/, ''); return /^https:\/\//.test(base) ? `${base}/tree/${encodeURIComponent(r.defaultBranch || 'HEAD')}/${p.split('/').map(encodeURIComponent).join('/')}` : ''; };
const ligarExplorador = () => {
  const ficheiro = (f) => correr(() => abrirFicheiro(f, nomeFicheiro(f)));
  window.BlockExplorer.host = {
    snapshot: foto, canRead: () => Boolean(ligada()), canEdit: () => Boolean(ligada()), titleOf: nomeFicheiro, codeHref: codigoNoGitHub, openArtefact: ficheiro, go: ficheiro,
    linksOf: () => '', stale: () => [], startDiagram: (path, content) => correr(() => abrirQuadro(path, { titulo: 'Diagrama novo', content })),
  };
};
let quadroPronto = null;
const comQuadro = () => {
  // Os endereços vêm do index.html, com a versão certa de cada ficheiro.
  quadroPronto = quadroPronto || [...document.querySelectorAll('script[data-oficina]')].reduce((antes, s) => antes.then(() => new Promise((ok, mau) => {
    const t = document.createElement('script');
    t.src = s.getAttribute('src');
    t.onload = ok;
    t.onerror = () => mau(new Error('O quadro de diagramas não abriu. Verifique a ligação e tente outra vez.'));
    document.head.append(t);
  })), Promise.resolve()).then(ligarExplorador).catch((e) => { quadroPronto = null; throw e; });
  return quadroPronto;
};

// ---- rascunhos por guardar: sair da página não perde o que se escreveu ------------------
const chaveRascunho = (path) => `nova-rascunho:${S.pid}:${path}`;
const lerRascunho = (path) => { try { return localStorage.getItem(chaveRascunho(path)); } catch { return null; } };
const porRascunho = (path, t) => { try { if (t === null) localStorage.removeItem(chaveRascunho(path)); else localStorage.setItem(chaveRascunho(path), t); } catch { /* sem armazenamento: só não sobrevive à página */ } };

/** Diz à plataforma se a resposta da IA serviu. É assim que cada versão das instruções ganha a sua medida. */
const respostaIA = (r, serviu, { motivo = '', final = '' } = {}) => { if (r?.runId) api(`${Q()}/ai-runs/${rota(r.runId)}/outcome`, { method: 'POST', body: { outcome: serviu ? 'accepted' : 'discarded', motivo, final } }).catch(() => null); };
/** «Isto não serve»: o que estava mal fica como caso, para a próxima versão do método não o repetir. */
const naoServe = (r, depois, nome = 'Isto não serve') => (r?.runId ? bt(nome, () => janela('O que estava mal?', [{ id: 'motivo', nome: 'Numa frase', tipo: 'texto', linhas: 2, padrao: '', obrigatorio: true, ajuda: 'Exemplo: inventou um preço. Ou: usa palavras que o cliente não percebe.' }], async (v) => { respostaIA(r, false, v); avisar('Fica guardado, para a IA fazer melhor da próxima vez.'); await depois?.(v.motivo); }, { texto: 'É com isto que os métodos da IA melhoram, em Definições, IA.' })) : '');

const diagramasDoRepo = () => lista(foto().diagrams);
/** Um texto antigo (Mermaid, fluxo em texto, tabela de dados) já como diagrama que se desenha. */
async function paraDiagrama(path, content) {
  await comQuadro();
  if (/\.mmd$/.test(path)) {
    const m = window.ArchifyMermaid.convertBest(content);
    return { path: path.replace(/\.mmd$/, '.json'), content: window.ArchifyDiagram.stringify(m.diagram), notas: lista(m.notes) };
  }
  if (path === 'yourlab/database.md') return { path: 'yourlab/diagrams/base-de-dados.json', content: window.ArchifyDiagram.fromDatabase(lista(foto().database?.entities), 'Base de dados'), notas: [] };
  const w = window.ArtefactEdit.parseWorkflow(content);
  return { path: `yourlab/diagrams/${path.split('/').pop().replace(/\.md$/, '')}.json`, content: window.ArchifyDiagram.fromWorkflow({ title: w.title, steps: w.steps, code: w.code }), notas: [] };
}
const viraDiagrama = (path) => /^yourlab\/diagrams\/.+\.mmd$/.test(path) || /^yourlab\/workflows\/.+\.md$/.test(path) || path === 'yourlab/database.md';

/** O mesmo quadro, só para ler: vê-se o código de cada parte e desce-se ao que está dentro. */
async function quadroParaLer(path, content) {
  await comQuadro();
  const casa = document.createElement('div');
  casa.className = 'casa-quadro';
  casa.montar = () => { if (casa.dataset.feito) return; casa.dataset.feito = '1'; window.ArchifyView.mount(casa, { projectId: S.pid, path, content, tall: true, onDrill: (x) => correr(async () => { const f = x.kind === 'up' ? window.ArchifyDiagram.fileOfHref(JSON.parse(content).meta?.parentHref || '') : x.file; if (!f) throw new Error('Este diagrama não está dentro de outro.'); await abrirFicheiro(f.includes('/') ? f : `yourlab/diagrams/${f}`); }) }); };
  return casa;
}

/**
 * O quadro: arrastar uma parte, puxar uma linha, escrever um nome. Guarda o ficheiro inteiro.
 * `sha` vazio: um diagrama que ainda não existe no repositório. `antes`: o que lá está, quando o que se mostra já é outro.
 */
async function abrirQuadro(path, { titulo = '', content = '', sha = '', antes = null, editar = true, notas = [], fim = null } = {}) {
  await comQuadro();
  const casa = document.createElement('div');
  casa.className = 'casa-quadro';
  const e = { texto: content, guardado: antes ?? (sha ? content : ''), sha, verDif: false };
  const mudou = () => e.texto !== e.guardado;
  const mais = [];
  const outro = async (alvo) => {
    const p = alvo.kind === 'up' ? mais.at(-1) : `yourlab/diagrams/${String(alvo.file).split('/').pop()}`;
    if (!p) throw new Error('Este diagrama não está dentro de outro.');
    if (editar && mudou()) throw new Error('Guarde primeiro o que mudou.');
    await abrirFicheiro(p);
  };
  const montar = () => window.ArchifyView.mount(casa, {
    projectId: S.pid, path, content: e.texto, editable: editar, tall: true, name: titulo || path.split('/').pop(),
    diagrams: diagramasDoRepo().filter((d) => d.file !== path && /\.json$/.test(d.file)).map((d) => ({ href: window.ArchifyDiagram.hrefOf(d.file), label: d.title })),
    onChange: (t) => { const antes = mudou(); e.texto = t; porRascunho(path, t === e.guardado ? null : t); if (antes !== mudou()) desenhar(); },
    onDrill: (x) => correr(() => outro(x)),
  });
  const guardar = async () => {
    const maus = window.ArchifyEditor.problems(e.texto);
    if (maus.length) throw new Error(`O diagrama tem uma parte por acertar. ${maus[0]}`);
    const r = await gravarFicheiro(path, e.texto, e.sha);
    porRascunho(path, null);
    if (fim) return fim(r);
    await abrirFicheiro(path, titulo);
    return depoisDeGuardar(path, r);
  };
  const largar = async () => { porRascunho(path, null); if (sha) await abrirFicheiro(path, titulo); else fecharEcra(); };
  abrirEcra(titulo || 'Diagrama', () => `${notas.length ? cartao(`<p>${notas.map(h).join(' ')}</p>`, 'laranja') : ''}<div class="em-foco"><div data-quadro></div></div>${editar ? cartao(`<p class="m">${mudou() ? 'Há mudanças por guardar.' : 'Arraste uma parte, puxe uma linha de uma para outra, ou carregue duas vezes para juntar.'}</p><div class="fila">${bt('Guardar no repositório', guardar, 'p', mudou() ? '' : 'disabled')}${bt(mudou() ? 'Deitar fora as mudanças' : 'Fechar', () => (mudou() ? confirmar('Deitar fora as mudanças?', 'O diagrama fica como está no repositório.', largar, 'Deitar fora') : largar()), 's')}${mudou() && sha ? bt(e.verDif ? 'Esconder o que mudou' : 'Ver o que mudou', () => { e.verDif = !e.verDif; desenhar(); }, 's') : ''}</div>${e.verDif && mudou() ? verDif(difLinhas(e.guardado, e.texto)) : ''}`) : ''}`);
  S.ecra.depois = () => { const sitio = document.querySelector('[data-quadro]'); if (!sitio) return; sitio.replaceWith(casa); if (!casa.dataset.feito) { casa.dataset.feito = '1'; montar(); } };
  desenhar();
}
/** Um diagrama novo: escolhe-se o que se quer mostrar, e começa-se logo a desenhar. */
const novoNoQuadro = async () => {
  await comQuadro();
  window.DiagramCanvas.create({
    title: 'Novo diagrama',
    onCreate: ({ name, type, blank }) => correr(async () => {
      const t = await api(`${Q()}/workspace/template?kind=diagram&name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}`);
      await abrirQuadro(t.path, { titulo: name, content: blank ? window.ArchifyEditor.edit(t.content, { op: 'clear' }) : t.content });
    }),
  });
};

// ---- depois de guardar: a tarefa que ficou, e o que mais muda ----------------------------
/** Guardar um ficheiro deixa uma tarefa. A IA pode dizer que outras páginas ficam em dúvida. */
function depoisDeGuardar(path, r) {
  if (r?.diff) avisar('Guardado no repositório.', ['O que mais muda?', () => verImpacto(path, r)]);
  return r;
}
async function verImpacto(path, { diff, task }) {
  avisar('A IA está a ver o que mais muda. Pode demorar um minuto.');
  const x = await api(`${Q()}/packs/impact`, { method: 'POST', body: { path, diff, taskId: task?.id || '' } });
  const r = x.result || {};
  const tarefaPara = (nome, porque) => async () => { const t = await criarTarefa({ titulo: `Acertar ${nome}`, texto: `${porque}\n\nPor causa de uma mudança em ${path}.` }); respostaIA(x, true); await ir({ pag: 'Trabalho', tarefa: t.id }); };
  abrirEcra('O que mais muda', () => cartao(`<p>${h(r.summary || 'A IA não vê mais nada afectado.')}</p><p class="m">Nada mudou ainda. Abra cada um e decida.</p>${task?.id ? bt('Abrir a tarefa que ficou', () => ir({ pag: 'Trabalho', tarefa: task.id }), 's') : ''}`)
    + (lista(r.artefacts).length ? cartao(`<h3>Páginas em dúvida</h3>${linhas(r.artefacts.map((a) => ({ id: `ip${a.path}`, nome: nomeFicheiro(a.path), desc: a.why, accoes: [ac('Abrir', () => { respostaIA(x, true); return abrirFicheiro(a.path); }), ac('Criar tarefa', tarefaPara(nomeFicheiro(a.path), a.why))] })))}`) : '')
    + (lista(r.codeAreas).length ? cartao(`<h3>Partes do código</h3>${linhas(r.codeAreas.map((a, i) => ({ id: `ic${i}`, nome: a.area, desc: a.why, accoes: [ac('Criar tarefa', tarefaPara(a.area, a.why))] })))}`) : ''));
}

// ---- os ficheiros do repositório, todos, com o seu estado --------------------------------
const FIXOS = { 'yourlab/project.md': 'Propósito', 'yourlab/ideas.md': 'Ideias', 'yourlab/database.md': 'Dados, em texto', 'yourlab/questions.md': 'Perguntas', 'yourlab/versions.md': 'Versões aprovadas', 'yourlab/GUIDE.md': 'Guia do formato' };
function nomeFicheiro(path) {
  const f = foto();
  const com = [...lista(f.phases), ...lista(f.diagrams), ...lista(f.workflows), ...lista(f.decisions), ...lista(f.sessions)].find((x) => x.file === path);
  if (com?.title) return com.title;
  const ecra = lista(f.mockup?.screens).find((x) => path === `yourlab/mockup/${x.file}`);
  if (ecra) return ecra.title;
  const spec = path.match(/^openspec\/specs\/([^/]+)\/spec\.md$/);
  if (spec) return spec[1].replace(/-/g, ' ');
  return FIXOS[path] || path.split('/').pop().replace(/\.\w+$/, '').replace(/-/g, ' ');
}
const GRUPOS_FICHEIROS = [['Intenção', /^yourlab\/(project|ideas|questions)\.md$/], ['Fases', /^yourlab\/phases\//], ['Requisitos', /^openspec\/specs\//], ['Diagramas e fluxos', /^yourlab\/(diagrams|workflows)\/|^yourlab\/database\.md$/], ['Decisões', /^yourlab\/decisions\//], ['Ecrãs', /^yourlab\/mockup\/.+\.html$/], ['Sessões da IA', /^yourlab\/sessions\//]];
/** O último número aprovado de um ficheiro, se o texto ainda é o mesmo. */
const aprovacaoDe = (f) => { const l = lista(foto().approvals).filter((v) => v.file === f.path); const v = l.at(-1); return !v ? '' : f.sha && v.sha && f.sha !== v.sha ? `Mudou desde a versão ${v.version}, a rever` : `Versão ${v.version}, aprovada`; };
/** O que a IA lê, e o que não consegue ler: um aviso escondido é um texto que ninguém usa. */
function oQueALeLe() {
  const l = avisosDoRepo();
  const por = new Map();
  for (const f of l) { const k = nomeDoAviso(f); por.set(k, [...(por.get(k) || []), f]); }
  const ignorado = (fs) => fs.some((f) => /ignorad|n[ãa]o foi lido|demasiado grande|muito grande/i.test(f.message));
  const w = S.d.pasta?.workspace;
  const topo = !w?.snapshot ? '' : cartao(`<h2>${por.size ? `${conta(por.size, 'ficheiro precisa', 'ficheiros precisam')} de si` : 'A IA lê tudo o que está escrito'}</h2><p>${conta(lista(foto().files).length, 'ficheiro lido', 'ficheiros lidos')} de ${h(S.d.projecto.repository.owner)}/${h(S.d.projecto.repository.name)}, ${quandoHora(w.syncedAt)}.</p>${por.size ? linhas([...por].sort((a, b) => Number(ignorado(b[1])) - Number(ignorado(a[1]))).map(([k, fs]) => ({ id: `av:${k}`, nome: /GUIDE\.md$/.test(k) ? 'O guia da IA é de uma versão antiga' : nomeFicheiro(k), desc: k, estado: ignorado(fs) ? 'A IA não o lê, falta acertar' : `${conta(fs.length, 'aviso', 'avisos')}`, corpo: () => `<div class="w">${fs.slice(0, 8).map((f) => `<p class="m">${f.line ? `Linha ${f.line}. ` : ''}${h(semMarcas(f.message))}</p>`).join('')}${fs.length > 8 ? `<p class="m">E mais ${fs.length - 8}.</p>` : ''}</div>`, accoes: /GUIDE\.md$/.test(k) ? [ac('Actualizar o guia', actualizarGuia)] : [ac('Abrir o ficheiro', () => abrirFicheiro(k, nomeFicheiro(k))), ac('Pedir à IA que o acerte', acertar(`Acertar ${nomeFicheiro(k)}`, `O ficheiro ${k} não está na forma que o yourlab/GUIDE.md pede:\n${fs.map((f) => `- ${f.message}`).join('\n')}\n\nPronto quando:\n- a plataforma lê o ficheiro sem avisos\n- o que ele dizia continua lá\n- nenhum código muda`))] }))) : ''}`, por.size ? 'completo' : 'verde');
  return topo + cartaoDocumentos() + ficheirosRepo();
}
const ficheirosRepo = () => doRepo() || comTexto('Tudo o que está escrito na pasta da documentação. É o que a IA lê.', [ac('Novo ficheiro', novoFicheiroRepo), ac('Trazer para as páginas', trazerDoRepo), ac('Ler o repositório de novo', relerRepo), ac('Ver os ecrãs', () => verEcrasRepo())], `${filtro('nome ou pasta')}${GRUPOS_FICHEIROS.map(([nome, de]) => {
  const l = lista(foto().files).filter((f) => de.test(f.path) && passa(nomeFicheiro(f.path), f.path));
  return l.length ? `<h3>${nome}</h3>${linhas(l.map((f) => ({ id: f.path, nome: nomeFicheiro(f.path), desc: f.path, estado: lerRascunho(f.path) === null ? aprovacaoDe(f) : 'Rascunho por guardar', accoes: [ac('Abrir', () => abrirFicheiro(f.path, nomeFicheiro(f.path)))] })))}` : '';
}).join('') || '<p class="m">Nenhum com essa palavra.</p>'}`);
const novoFicheiroRepo = () => janela('Novo ficheiro', [{ id: 'kind', nome: 'O que é?', tipo: 'escolha', opcoes: [['diagram', 'Um diagrama'], ['phase', 'Uma fase'], ['spec', 'Um grupo de requisitos'], ['mockup', 'Um ecrã'], ['ideas', 'Uma ideia'], ['questions', 'Uma pergunta']] }], (v) => { setTimeout(() => (v.kind === 'diagram' ? correr(novoNoQuadro) : novoFicheiro(v.kind, 'Novo ficheiro', 'Um nome curto.')), 0); }, { botao: 'Continuar' });

// ---- o que já está escrito passa para as páginas ------------------------------------------
/** Há uma pasta yourlab/ e as páginas ainda não sabem dela. */
const porTrazer = () => Boolean(S.pid && !S.sub && ligada() && S.d.nova && !N().trazido && (!N().blocos.length || !N().jornadas.length));
const trazerDoRepo = async () => {
  if (!foto().files) await relerRepo();
  const r = await api(`${Q()}/nova/trazer`, { method: 'POST', body: {} });
  S.d.nova = r.nova;
  esquecer('projecto', 'historico');
  await carregar();
  avisar(r.aviso, ['Ver o desenho', () => ir({ pag: 'Desenho', vista: 'guiado' })]);
};
/** `calmo`: em Hoje, onde o caminho é que manda. */
function cartaoDoRepo(calmo = false) {
  if (!porTrazer() || !['Hoje', 'Canvas', 'Requisitos', 'Desenho'].includes(S.pag) || S.d.pasta === undefined) return '';
  const f = foto();
  const erro = falhou('pasta');
  if (erro || !lista(f.files).length) return cartao(`<h2>O repositório está ligado, mas ainda não foi lido</h2><p>${h(erro || 'Leio os documentos e o código, encontro as partes e quem usa quem, e mostro-lhe tudo antes de guardar seja o que for.')}</p><div class="fila">${bt('Sincronizar o repositório', () => sincronizar(), calmo ? 's' : 'p')}${bt('Começar do zero', () => mudar('repositorio_trazido'), 's')}</div>`, calmo ? '' : 'foco');
  const reqs = lista(f.requirements).reduce((s, x) => s + lista(x.requirements).length, 0);
  const tem = [lista(f.diagrams).length && conta(lista(f.diagrams).length, 'diagrama', 'diagramas'), lista(f.workflows).length && conta(lista(f.workflows).length, 'fluxo', 'fluxos'), reqs && conta(reqs, 'requisito', 'requisitos'), lista(f.phases).length && conta(lista(f.phases).length, 'fase', 'fases'), lista(f.questions).length && conta(lista(f.questions).length, 'pergunta', 'perguntas')].filter(Boolean);
  if (!lista(f.diagrams).length && S.d.leitura === null) return cartao(`<h2>Este repositório ainda não tem desenho</h2><p>Leio o código, encontro as partes e quem usa quem, e mostro-lhe o desenho antes de guardar seja o que for.</p><div class="fila">${bt('Sincronizar o repositório', () => sincronizar(), calmo ? 's' : 'p')}${bt('Começar do zero', () => mudar('repositorio_trazido'), 's')}</div>`, calmo ? '' : 'foco');
  return tem.length ? cartao(`<h2>Este projecto já está escrito no repositório</h2><p>Encontrei ${tem.join(', ')}. Posso encher o Desenho, as Jornadas, as Perguntas e o Canvas a partir daí. Entra tudo em rascunho, e o repositório não muda.</p><div class="fila">${bt('Trazer para as páginas', trazerDoRepo, calmo ? 's' : 'p')}${bt('Ver os ficheiros', () => ir({ pag: 'Biblioteca', tab: 'O que a IA lê' }), 's')}${bt('Começar do zero', () => mudar('repositorio_trazido'), 's')}</div>`, calmo ? '' : 'foco') : '';
}

// ---- o desenho das páginas e o do repositório: um só --------------------------------------
const porSair = (a) => a.saem.filter((x) => !x.guardado);
/** Em que é que os dois diferem; null enquanto não se sabe, ou quando não há com que comparar. */
const difAcerto = () => { const a = S.d.acerto; return a && (a.entram.length || porSair(a).length || a.mudam.length || a.setas.entram || a.setas.saem) ? a : null; };
/** Uma linha em cima do quadro: há dois desenhos, e não dizem o mesmo. */
function linhaAcerto() {
  const a = difAcerto();
  if (!a || S.acertoNao === S.pid || N().cliente) return '';
  const t = [porSair(a).length && `${conta(porSair(a).length, 'bloco daqui não está', 'blocos daqui não estão')} lá`, a.entram.length && `${conta(a.entram.length, 'bloco de lá não está', 'blocos de lá não estão')} aqui`, !porSair(a).length && !a.entram.length && 'os blocos são os mesmos, mas as ligações ou o código de cada um mudaram'].filter(Boolean).join(', e ');
  return `<section class="b" role="status"><h2>Este desenho não é o do repositório</h2><p>${h(t.charAt(0).toUpperCase() + t.slice(1))}.</p><div class="fila">${bt('Ver o que muda', verAcerto, 's')}${bt('Agora não', () => { S.acertoNao = S.pid; desenhar(); })}</div></section>`;
}
/** O que fica, entra e sai, antes de mudar. Um bloco que sai pode ficar: tira-se-lhe o visto. */
async function verAcerto() {
  esquecer('acerto');
  await ler('pasta', 'acerto');
  if (!S.d.acerto) throw new Error(falhou('acerto') || 'Não consegui comparar os dois desenhos.');
  const ficam = new Set(S.d.acerto.saem.filter((x) => x.guardado).map((x) => x.id));
  const grupo = (l, linha) => { const g = new Map(); for (const x of l) g.set(x.onde, [...(g.get(x.onde) || []), x]); return [...g].map(([onde, xs]) => `<h3>${h(onde ? `Dentro de «${onde}»` : 'No nível de cima')}</h3><div class="w">${xs.map(linha).join('')}</div>`).join(''); };
  abrirEcra('Acertar o desenho com o repositório', () => {
    const a = S.d.acerto;
    const nada = !difAcerto();
    const parte = (titulo, frase, l, linha) => (l.length ? cartao(`<h2>${titulo}</h2><p class="m">${frase}</p>${grupo(l, linha)}`) : '');
    const nome = (x) => `<p><b>${h(x.novo || x.nome)}</b>${x.novo && x.novo !== x.nome ? ` <span class="m">aqui chama-se «${h(x.nome)}»</span>` : ''}</p>`;
    return cartao(`<p>${nada ? 'Os dois desenhos dizem o mesmo.' : `Ficam ${conta(a.iguais + a.mudam.length, 'bloco', 'blocos')}, entram ${a.entram.length} e saem ${a.saem.length - ficam.size}. Das ligações, entram ${a.setas.entram} e saem ${a.setas.saem}.`}</p><p class="m">Vem de ${a.ficheiros.map((f) => h(nomeFicheiro(f))).join(', ')}. ${S.d.pasta?.workspace?.syncedAt ? `Repositório lido ${h(quando(S.d.pasta.workspace.syncedAt))}.` : ''}</p><div class="fila">${nada ? '' : bt('Usar o desenho do repositório', async () => {
      const r = await api(`${Q()}/nova/acerto`, { method: 'POST', body: { ficam: [...ficam] } });
      S.d.nova = r.nova;
      mesaAberta = null;
      esquecer('acerto', 'historico');
      fecharEcra();
      await carregar();
      avisar(r.aviso, ['Ver as versões', () => ir({ pag: 'Desenho', vista: 'tudo', tab: 'Versões' })]);
    }, 'p')}${bt('Ler o repositório de novo', async () => { await relerRepo(); esquecer('acerto'); await ler('pasta', 'acerto'); desenhar(); }, 's')}</div>${nada ? '' : '<p class="m">O desenho de agora fica guardado em Versões, e o que sai vai para o lixo: pode voltar atrás. O repositório não muda.</p>'}`)
      + parte('Saem', 'O repositório não os tem. Tire o visto ao que quiser guardar, por exemplo uma parte que ainda vai construir.', a.saem, (x) => `<label class="marca"><input type="checkbox" ${ficam.has(x.id) ? '' : 'checked'} ${faz(() => { if (ficam.has(x.id)) ficam.delete(x.id); else ficam.add(x.id); desenhar(); })}><span><b>${h(x.nome)}</b> <span class="m">${x.semCodigo ? 'sem código' : 'tem código, mas não está no diagrama'}</span></span></label>`)
      + parte('Entram', 'Estão no diagrama do repositório e faltam aqui.', a.entram, nome)
      + parte('Mudam', 'O mesmo bloco, com o código, a frase ou o nome que o repositório diz.', a.mudam, nome)
      + (a.deixados.length ? cartao(`<p class="m">Não são um nível, e ficam em «Outros diagramas»: ${a.deixados.map((f) => h(nomeFicheiro(f))).join(', ')}.</p>`) : '');
  });
}

// ---- ecrãs escritos no repositório -------------------------------------------------------
/** Os ecrãs como estão no repositório, com as ligações entre eles a funcionar. */
async function verEcrasRepo(ficheiro = '') {
  if (!S.d.pasta) await ler('pasta');
  const l = lista(foto().mockup?.screens);
  if (!l.length) throw new Error('Ainda não há ecrãs no repositório. Gere o primeiro em Requisitos, Protótipo.');
  let qual = ficheiro || foto().mockup.entry || l[0].file;
  const { url } = await api(`${Q()}/workspace/mockup-link?screen=${encodeURIComponent(qual)}`);
  const base = url.slice(0, url.lastIndexOf('/') + 1);
  abrirEcra('Os ecrãs', () => cartao(`<div class="fila" role="group" aria-label="Ecrãs">${l.map((x) => bt(x.title, () => { qual = x.file; desenhar(); }, 'k', `aria-pressed="${x.file === qual}"`)).join('')}</div><div class="fila">${bt('Abrir em ecrã inteiro', () => { document.querySelector('.desenhado')?.requestFullscreen?.(); }, 's')}${bt('Editar este ecrã', () => abrirFicheiro(`yourlab/mockup/${qual}`, l.find((x) => x.file === qual)?.title), 's')}</div>`)
    + `<iframe class="desenhado" title="${h(l.find((x) => x.file === qual)?.title)}" src="${h(base + qual)}"></iframe>`);
}

// ---- repositórios da conta: escolher em vez de escrever -----------------------------------
/** Procura nos repositórios da conta GitHub. `fim` recebe «dono/nome». */
async function escolherRepo(titulo, fim, sugestoes = []) {
  let l = null;
  let erro = '';
  const ler1 = async (q) => { l = null; erro = ''; desenhar(); try { l = lista((await api(`/git-provider/repositories?q=${encodeURIComponent(q)}`)).repositories); } catch (e) { erro = e.message; l = []; } desenhar(); };
  const um = (r) => ({ id: `rp${r.fullName}`, nome: r.fullName, desc: r.description || '', estado: r.private ? 'Privado' : 'Público', accoes: [ac('Escolher', () => fim(r.fullName))] });
  abrirEcra(titulo, () => (sugestoes.length ? cartao(`<h3>Já têm a documentação escrita</h3><p>Trazem o nome, o tipo e o que lá estiver.</p>${linhas(sugestoes.map((s) => ({ id: `sg${s.repository}`, nome: s.name || s.repository, desc: s.repository, accoes: [ac('Trazer', () => fim(s.repository))] })))}`, 'foco') : '')
    + cartao(`<label class="campo">Procurar nos repositórios da conta<input class="i" id="procura-repo" type="search" placeholder="Parte do nome" /></label><div class="fila">${bt('Procurar', () => ler1(campoDe('procura-repo')), 's')}${bt('Escrever o nome à mão', () => janela('Dono e nome', [{ id: 'repository', nome: 'Repositório', obrigatorio: true, ajuda: 'Exemplo: a-minha-conta/o-meu-projecto' }], (v) => fim(v.repository), { botao: 'Escolher' }), 's')}</div>${l === null ? '<p class="m">A ler os repositórios…</p>' : erro ? `<p>${h(erro)}</p><p class="m">Pode escrever o nome à mão.</p>` : linhas(l.slice(0, 40).map(um), 'Nenhum com esse nome.')}`));
  await ler1('');
}

const PARTES_SISTEMA = [['Frontend', 'O que se vê: ecrãs'], ['Backend', 'O que trabalha por trás'], ['Database', 'O que se guarda'], ['System', 'O que faz correr'], ['Integrations', 'Ligações a outros serviços']];

// ---- requisitos por área, exportar e arrumar ----------------------------------------------
const AREA = [['modulo', 'Por parte do sistema'], ['capacidade', 'Por funcionalidade'], ['fase', 'Por fase'], ['arvore', 'Dentro uns dos outros']];
function requisitosPorArea() {
  const l = requisitos().filter((r) => passa(r.id, r.title, r.description));
  const como = S.area || 'modulo';
  const fases = new Map([...doProjecto('phases'), ...lista(foto().phases)].map((f) => [f.id || f.file, f.name || f.title]));
  const caps = doProjecto('capabilities');
  const grupo = (r) => (como === 'modulo' ? [PARTES_SISTEMA.find(([k]) => k === r.module)?.[1] || r.module, r.submodule].filter(Boolean).join(', ') || 'Sem parte dita'
    : como === 'fase' ? fases.get(r.phaseId || r.phase) || r.phase || 'Sem fase'
      : r.source === 'openspec' ? String(r.capability || '').replace(/-/g, ' ') : caps.find((c) => lista(c.requirementIds).includes(r.id))?.name || 'Sem funcionalidade');
  let corpo;
  if (como === 'arvore') {
    const ids = new Set(l.map((r) => r.id));
    const ramo = (r, n, visto) => (visto.has(r.id) ? '' : `<div style="padding-left:${n * 22}px">${linha(linhaRequisito(r))}</div>${l.filter((x) => x.parentId === r.id).map((x) => ramo(x, n + 1, new Set([...visto, r.id]))).join('')}`);
    const topo = l.filter((r) => !ids.has(r.parentId));
    const soltos = topo.filter((r) => r.type === 'functional' && r.source !== 'openspec' && !l.some((x) => x.parentId === r.id));
    corpo = `${soltos.length ? `<p class="m">${conta(soltos.length, 'requisito não está dentro', 'requisitos não estão dentro')} do que uma pessoa precisa. Abra-o e escolha «Pôr dentro de outro».</p>` : ''}<div class="w">${topo.slice(0, ALVO).map((r) => ramo(r, 0, new Set())).join('') || '<p class="m">Ainda não há requisitos.</p>'}</div>${topo.length > ALVO ? `<p class="m">Mostro ${ALVO} de ${topo.length}. Procure para encontrar os outros.</p>` : ''}`;
  } else {
    const g = new Map();
    for (const r of l) { const k = grupo(r); g.set(k, [...(g.get(k) || []), r]); }
    corpo = [...g].sort((a, b) => a[0].localeCompare(b[0])).map(([k, x]) => `<details ${x.length < 13 && g.size < 6 ? 'open' : ''}><summary>${h(k)}: ${x.length}${x.some(faltamPartes) ? `, ${x.filter(faltamPartes).length} por acabar` : ''}</summary>${linhas(x.slice(0, ALVO).map(linhaRequisito))}${x.length > ALVO ? `<p class="m">Mostro ${ALVO} de ${x.length}. Procure para encontrar os outros.</p>` : ''}</details>`).join('') || '<p class="m">Ainda não há requisitos.</p>';
  }
  return comTexto('Os mesmos requisitos, arrumados de outra maneira.', [ac('Exportar', exportarRequisitos), ac('Apagar todos', apagarRequisitos)], `<div class="fila" role="group" aria-label="Como arrumar">${AREA.map(([k, t]) => bt(t, () => { S.area = k; desenhar(); }, 'k', `aria-pressed="${k === como}"`)).join('')}</div>${filtro('título ou palavra')}${corpo}`);
}
const exportarRequisitos = () => janela('Exportar os requisitos', [{ id: 'f', nome: 'Formato', tipo: 'escolha', opcoes: [['md', 'Texto, para ler ou enviar'], ['json', 'JSON, para outro programa']] }], (v) => {
  const l = requisitos();
  const nome = `Requisitos ${S.sub ? nomeSub(S.sub) : S.d.projecto.name}`;
  if (v.f === 'json') return guardarNoAparelho(`${nome}.json`, JSON.stringify(l, null, 2), 'application/json');
  return guardarNoAparelho(`${nome}.md`, `# ${nome}\n\n${l.map((r) => `## ${r.id}. ${r.title}\n\n${textoRequisito(r) || ''}\n\nEstado: ${APROVADO.has(r.status) ? 'aprovado' : 'rascunho'}. Prioridade: ${(PRIORIDADE.find(([k]) => k === r.priority) || ['', 'média'])[1].toLowerCase()}.${r.rationale ? `\n\nPorquê: ${r.rationale}` : ''}${r.verification ? `\n\nTeste: ${r.verification}` : ''}`).join('\n\n')}\n`);
}, { botao: 'Exportar' });
const apagarRequisitos = () => {
  const l = requisitos().filter((r) => r.source !== 'openspec');
  if (!l.length) throw new Error('Não há requisitos da plataforma para apagar. Os do repositório apagam-se no ficheiro.');
  janela(`Apagar ${conta(l.length, 'requisito', 'requisitos')}?`, [{ id: 'sim', nome: 'Escreva APAGAR para confirmar', obrigatorio: true }], async (v) => {
    if (v.sim !== 'APAGAR') throw new Error('Escreva APAGAR, em maiúsculas.');
    for (const r of l) await mudar('apagar', { tipo: 'requisito', id: r.id }, { calado: true });
    avisar('Estão no lixo da Biblioteca durante 30 dias.');
  }, { botao: 'Apagar', perigo: true, texto: 'Vão para o lixo. Os que estão escritos no repositório ficam.' });
};

// ---- decisões tomadas em tarefas -----------------------------------------------------------
/** Uma decisão pequena que afinal muda a arquitectura passa a ser escrita, com número, para alguém aceitar. */
function decisoesDeTarefas() {
  const l = lista(S.d.decisoes?.entries).filter((x) => x.source === 'task' && x.status !== 'rejected' && x.status !== 'proposed' && x.updateId && !x.adr);
  const escrever = (body, aviso) => pedir(`${Q()}/workspace/decisions`, { method: 'POST', body }, aviso, 'decisoes', 'pasta');
  return (l.length ? cartao(`<h3>Tomadas dentro de tarefas</h3><p class="m">Se uma delas muda a arquitectura, escreva-a no repositório.</p>${linhas(l.map((x) => ({ id: `dt${x.updateId}`, nome: x.proposal, desc: x.taskTitle, accoes: [ligada() ? ac('Escrever no repositório', () => escrever({ taskId: x.workItemId, updateId: x.updateId }, 'Escrita. Falta aceitá-la.')) : null, ac('Abrir a tarefa', () => ir({ pag: 'Trabalho', tarefa: x.workItemId }))] })))}`) : '')
    + (ligada() && S.d.decisoes && !lista(S.d.decisoes.adrs).length ? cartao(`<h3>Comece por duas decisões</h3><p>Como se divide o código, e como se escrevem as próximas decisões. Ficam propostas: aceite-as ou rejeite-as.</p>${bt('Propor as duas primeiras', () => escrever({ starter: true }, 'Propostas. Decida em «Por decidir».'), 's')}`) : '');
}

// ---- perguntas e atas ----------------------------------------------------------------------
const PARA_QUEM = [['client', 'Ao cliente'], ['partner', 'A quem trabalha connosco'], ['both', 'A ambos']];
const editarPergunta = (q) => janela('Editar a pergunta', [
  { id: 'question', nome: 'O que falta saber?', tipo: 'texto', linhas: 2, valor: q.question, obrigatorio: true }, { id: 'context', nome: 'Porque é preciso saber', tipo: 'texto', linhas: 2, valor: q.context },
  { id: 'targetRole', nome: 'A quem perguntar', tipo: 'escolha', valor: q.targetRole, opcoes: PARA_QUEM }, { id: 'priority', nome: 'Prioridade', tipo: 'escolha', valor: q.priority || 'medium', opcoes: PRIORIDADE },
  { id: 'dueDate', nome: 'Até quando', tipo: 'date', valor: String(q.dueDate || '').slice(0, 10) }, { id: 'linkedRequirementIds', nome: 'Requisitos à espera desta resposta', valor: lista(q.linkedRequirementIds).join(', '), ajuda: 'Os números, separados por vírgulas.' },
], (v) => pedir(`${P()}/questions/${rota(q.id)}`, { method: 'PATCH', body: { ...v, linkedRequirementIds: v.linkedRequirementIds.split(',').map((x) => x.trim()).filter(Boolean) } }, 'Guardada.', 'projecto'));
const descPergunta = (q) => q.answer || [q.context, PARA_QUEM.find(([k]) => k === q.targetRole)?.[1], q.dueDate ? `até ${quando(q.dueDate)}` : ''].filter(Boolean).join('. ');

// ---- tarefas: datas, de onde vem, e o resultado ---------------------------------------------
const datasTarefa = (t, fim) => ac('Mudar as datas', () => janela('Quando se faz?', [{ id: 'scheduledStart', nome: 'Começa', tipo: 'date', valor: String(t.scheduledStart || '').slice(0, 10) }, { id: 'scheduledEnd', nome: 'Acaba', tipo: 'date', valor: String(t.scheduledEnd || '').slice(0, 10) }], async (v) => { if (v.scheduledStart && v.scheduledEnd && v.scheduledEnd < v.scheduledStart) throw new Error('Acaba antes de começar.'); await api(T(t), { method: 'PATCH', body: v }); avisar('Guardado.'); await fim(); }));
/** O que uma pessoa fez, ou o que outra IA respondeu. Numa tarefa de agente, fica à espera de quem a reveja. */
const registarResultado = (t, fim) => ac('Registar resultado', () => janela('Registar o resultado', [{ id: 'r', nome: 'O que ficou feito?', tipo: 'texto', linhas: 8, obrigatorio: true, ajuda: 'Se veio de outra IA, cole a resposta inteira.' }, ...(t.origin === 'agent' ? [] : [{ id: 'feita', nome: 'E a tarefa?', tipo: 'escolha', valor: '1', opcoes: [['1', 'Está feita'], ['', 'Ainda continua']] }])], async (v) => {
  if (t.origin === 'agent') await api(`${T(t)}/manual-output`, { method: 'POST', body: { rawOutput: v.r } });
  else { await api(`${T(t)}/updates`, { method: 'POST', body: { bodyMarkdown: v.r } }); if (v.feita) await api(T(t), { method: 'PATCH', body: { status: 'completed' } }); }
  avisar(t.origin === 'agent' ? 'Registado. Falta rever.' : v.feita ? 'Registado, e a tarefa está feita.' : 'Registado.');
  await fim();
}));
const resultadoDe = (t) => lista(t.attempts).at(-1)?.rawOutput || t.resultSummaryMarkdown || '';
/** O resultado de uma tarefa que não é um ramo de código: lê-se e decide-se aqui. */
function cartaoResultado(t, fim) {
  const r = resultadoDe(t);
  if (!r || t.change?.status === 'open') return '';
  if (t.origin !== 'agent' || t.status !== 'waiting_review') return cartao(`<details><summary>O resultado</summary>${lerMarkdown(r)}</details>`);
  const decidir = (action, aviso) => async (feedbackMarkdown = '') => { await api(`${T(t)}/review`, { method: 'POST', body: { action, feedbackMarkdown } }); avisar(aviso); await fim(); };
  const comMotivo = (titulo, action, aviso) => () => janela(titulo, [{ id: 'm', nome: 'O que está mal, ou o que falta?', tipo: 'texto', obrigatorio: true }], (v) => decidir(action, aviso)(v.m));
  return cartao(`<h2>O resultado está à espera de si</h2>${lerMarkdown(r)}<div class="fila">${bt('Aprovar', () => decidir('approved', 'Aprovado.')(), 'p')}${bt('Pedir alterações', comMotivo('Pedir alterações', 'changes_requested', 'Pedido.'), 's')}${bt('Rejeitar', comMotivo('Rejeitar o resultado', 'rejected', 'Rejeitado.'), 's')}</div>`, 'foco');
}
/** De que requisito, ficheiro ou conversa vem, em que tarefas se divide, e do que depende. */
function ligacoesTarefa(t) {
  const todas = lista(S.d.tarefas);
  const filhas = todas.filter((x) => x.parentTaskId === t.id);
  const mae = todas.find((x) => x.id === t.parentTaskId);
  const antes = todas.filter((x) => lista(t.dependencyTaskIds).includes(x.id));
  const deOnde = lista(t.sourceRefs).filter((r) => r.type === 'artifact' && /\//.test(r.id));
  const l = [...(mae ? [{ x: mae, como: 'Faz parte de' }] : []), ...antes.map((x) => ({ x, como: 'Espera por' })), ...filhas.map((x) => ({ x, como: 'Divide-se em' }))];
  if (!l.length && !deOnde.length) return '';
  return `<details open><summary>Ligações</summary>${linhas([...l.map(({ x, como }) => ({ id: `lg${x.id}`, nome: x.title, desc: como, estado: estadoTarefa(x).label, accoes: [ac('Abrir', () => ir({ pag: 'Trabalho', tarefa: x.id }))] })), ...deOnde.map((r) => ({ id: `lf${r.id}`, nome: r.label || r.id, desc: r.relation === 'impact' ? 'Pode ter de mudar também' : 'Vem deste ficheiro', accoes: [ac('Abrir o ficheiro', async () => { if (!S.d.pasta) await ler('pasta'); return abrirFicheiro(r.id, nomeFicheiro(r.id)); })] }))])}</details>`;
}

// ---- pacote técnico, com escolha ------------------------------------------------------------
const pacoteTecnico = () => janela('Gerar o pacote técnico', [{ id: 'm', nome: 'De que partes?', tipo: 'escolha', opcoes: [['', 'Do sistema inteiro'], ...PARTES_SISTEMA] }, { id: 'dryRun', nome: 'Para quê?', tipo: 'escolha', opcoes: [['', 'Para guardar e enviar'], ['1', 'Só para ver como fica, sem PDF']] }], (v) => pedir(`${P()}/generate`, { method: 'POST', body: { mode: 'technical', dryRun: Boolean(v.dryRun), selectedModules: v.m ? [v.m] : [] } }, 'Pacote pronto.', 'projecto'), { botao: 'Gerar', texto: 'Arquitectura, requisitos e plano, num documento.' });

// ---- o Claude em todos os projectos, e o aspecto ----------------------------------------------
const ligacoesClaude = async () => {
  const c = (await api('/claude-connections')).connections || {};
  abrirEcra('O Claude em cada projecto', () => cartao(linhas(S.projectos.filter((p) => p.status !== 'arquivado').map((p) => { const x = c[p.id]; return { id: `cl${p.id}`, nome: p.name, desc: x?.message || 'Ainda não foi ligado.', estado: x?.state === 'ok' ? 'Ligado' : x ? 'Por ligar, falta testar' : 'Por ligar', accoes: [ac('Abrir a ligação', async () => { await ir({ pid: p.id }); await ir({ pag: 'Definições', tab: 'IA' }); })] }; }))));
};
const TEMAS = [['light', 'Claro'], ['dark', 'Escuro'], ['aparelho', 'Como o aparelho']];
const TEMA = 'nova-tema';
// O desenho aprovado é claro. Só muda para quem o pedir.
const temaEscolhido = () => { try { return localStorage.getItem(TEMA) || 'light'; } catch { return 'light'; } };
const aparelhoEscuro = window.matchMedia('(prefers-color-scheme: dark)');
const aplicarTema = () => { const t = temaEscolhido(); document.documentElement.dataset.theme = t === 'aparelho' ? (aparelhoEscuro.matches ? 'dark' : 'light') : t; };
aparelhoEscuro.addEventListener('change', aplicarTema);
aplicarTema();
const mudarTema = () => janela('Aspecto', [{ id: 't', nome: 'Cores', tipo: 'escolha', valor: temaEscolhido(), opcoes: TEMAS }], (v) => { try { localStorage.setItem(TEMA, v.t); } catch { /* fica só nesta página */ } aplicarTema(); desenhar(); });
