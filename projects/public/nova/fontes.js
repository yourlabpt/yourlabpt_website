/**
 * Nova plataforma, a verdade à vista: de onde vem o que cada página mostra, se as fontes dizem o
 * mesmo, em que ponto está o projecto agora, e o que espera por si, contado num só sítio.
 *
 * Duas regras. Enquanto não se leu, diz-se «a confirmar», nunca «nada». E uma diferença entre duas
 * fontes não se esconde nem se resolve sozinha: uma pessoa diz qual está certa, e a outra acerta-se.
 */
/* eslint-disable no-unused-vars, no-undef */

// ---- contar, num só sítio ----------------------------------------------------------------
/** O que é preciso ler antes de dizer quantas coisas esperam. Lê-se em todas as páginas. */
const PARA_CONTAR = ['tarefas', 'decisoes', 'mockups'];
const porLer = (...nomes) => nomes.some((n) => S.d[n] === undefined && !falhou(n));
/** O mesmo número em todas as páginas. `null`: ainda se está a ler. */
function contador(p) {
  if (!S.pid || !S.d.nova) return 0;
  if (['Hoje', 'Trabalho', 'Decisões', 'Ecrãs'].includes(p) && porLer(...PARA_CONTAR)) return null;
  if (p === 'Hoje') return esperaEmHoje().length;
  const seus = { Caderno: () => (oCaderno() ? KD.decididasPorPassar(oCaderno()).length : 0), Trabalho: () => tarefasDe('waiting_review', 'waiting_input', 'failed', 'blocked').length, Decisões: () => decisoesAEspera().length, Ecrãs: () => ecrasPorVer().length, Observar: () => N().problemas.filter((x) => x.estado === 'aberto' && aqui(x.sub)).length, Canvas: () => porResponder().length, Plano: () => (S.sub ? 0 : pagamentosPor('por_pedir').length + (lista(N().diferencas).length ? 1 : 0)) };
  return revisoes(p).length + (seus[p] ? seus[p]() : 0);
}

// ---- datas e nomes -------------------------------------------------------------------------
const horaDe = (iso) => { const t = Date.parse(iso || ''); return t ? new Date(t).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }) : ''; };
/** «hoje às 10:12», «ontem às 9:40», «há 3 dias»: a hora só interessa no que é recente. */
const quandoHora = (iso) => { const q = quando(iso); return ['hoje', 'ontem'].includes(q) ? `${q} às ${horaDe(iso)}` : q; };
/** O texto dos ficheiros traz marcas de código. Numa frase para ler, saem. */
const semMarcas = (t) => String(t || '').replace(/```[\s\S]*?```/g, ' ').replace(/`([^`]*)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/^#+\s*/gm, '').replace(/\s+/g, ' ').trim();
/** Uma frase inteira que caiba: corta-se no fim de uma frase, e não a meio de uma palavra. */
const fraseInteira = (t, n = 180) => {
  const s = semMarcas(t);
  if (s.length <= n) return s;
  const fim = s.slice(0, n).match(/^[\s\S]*[.!?](?=\s|$)/);
  return fim && fim[0].length > 40 ? fim[0] : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`;
};
/** Quem fez: uma pessoa, a IA, ou o servidor. Uma chave trabalha em nome de alguém, mas não é essa pessoa. */
const DA_IA = /^(code_written|task_resolved|adr_proposed|work_item_decision_proposed|change_opened|ai_run|ai_run_failed)/;
const DO_SERVIDOR = /^nova_(ordem_levar|ordem_acabar|sinal)$/;
/** Feito por uma IA em nome da pessoa: com uma chave, ou no browser dela. */
const EM_NOME = { chave: 'com a chave', assistente: 'no browser' };
const tipoDeQuem = (a) => (DO_SERVIDOR.test(a.action || '') ? 'servidor' : EM_NOME[a.details?.via] || DA_IA.test(a.action || '') ? 'ia' : 'pessoa');
const quemFez = (a) => ({ servidor: 'O servidor', ia: EM_NOME[a.details?.via] ? `Claude${a.actorName ? `, ${EM_NOME[a.details.via]} de ${a.actorName}` : ''}` : `A IA${a.actorName ? `, a pedido de ${a.actorName}` : ''}`, pessoa: a.actorName || 'Sem pessoa registada' }[tipoDeQuem(a)]);

// ---- as fontes dizem o mesmo? ----------------------------------------------------------------
const nomeDoAviso = (f) => f.file || f.path || '';
const avisosDoRepo = () => lista(foto().findings);
const guiaVelho = () => avisosDoRepo().some((f) => /GUIDE\.md$/.test(nomeDoAviso(f)));
const actualizarGuia = async () => { await pedir(`${Q()}/workspace/initialize`, { method: 'POST', body: {} }, 'Guia actualizado no repositório.', 'pasta', 'projecto'); };
/** Uma diferença que se acerta com trabalho: fica escrita como tarefa, e nada começa sozinho. */
const acertar = (titulo, texto1) => async () => { const t = await criarTarefa({ titulo: curto(titulo, 120), texto: texto1, tamanho: 'low' }); await ir({ pag: 'Trabalho', tarefa: t.id }); avisar('Escrita em Trabalho. Comece-a quando quiser.'); };
/**
 * O que duas fontes dizem de maneira diferente. Cada uma diz onde está escrito, e que fazer se uma
 * ou a outra estiver certa. `sei`: se já se comparou com o código, o que custa uma leitura.
 */
const soFasesDoRepo = () => confirmar('Ficar só com as do repositório?', `Saem da plataforma: ${doProjecto('phases').map((x) => x.name).join(', ')}. As do repositório não mudam.`, () => gravarProjecto({ phases: [] }, 'Há uma só lista de fases, a do repositório.'), 'Tirar as da plataforma');
function divergencias() {
  if (S.sub || !ligada()) return [];
  const l = [];
  const f = foto();
  for (const a of lista(f.approvals).filter((v, i, t) => t.findLastIndex((x) => x.file === v.file) === i)) {
    const x = lista(f.files).find((y) => y.path === a.file);
    if (x?.sha && a.sha && x.sha !== a.sha) l.push({ id: `ap:${a.file}`, nome: `«${nomeFicheiro(a.file)}» mudou desde que o aprovou`, desc: `Aprovou a versão ${a.version}. O que está no repositório agora é outro texto.`, dizem: [['O que aprovou', `A versão ${a.version}${a.at ? `, ${quando(a.at)}` : ''}.`], ['O repositório, agora', 'Outro texto no mesmo ficheiro.']], lados: [['O texto de agora está certo', async () => { await pedir(`${Q()}/workspace/approve`, { method: 'POST', body: { path: a.file } }, 'Aprovado como está.', 'pasta'); }], ['Ver o que mudou', () => abrirFicheiro(a.file, nomeFicheiro(a.file))]] });
  }
  // As três fases de exemplo, com que um projecto nasce, não são plano de ninguém: não discordam de nada.
  if (doProjecto('phases').length && !N().fasesDeModelo && lista(f.phases).length) l.push({ id: 'fases', nome: 'As fases estão escritas em dois sítios', desc: `${conta(doProjecto('phases').length, 'fase', 'fases')} na plataforma e ${conta(lista(f.phases).length, 'fase', 'fases')} no repositório. A IA lê as do repositório.`, dizem: [['Na plataforma', doProjecto('phases').map((x) => x.name).join('. ')], ['No repositório', lista(f.phases).map((x) => x.title).join('. ')]], lados: [['Mandam as do repositório', soFasesDoRepo], ['Ver as duas listas', () => ir({ pag: 'Plano', tab: 'Fases' })]] });
  const d = S.d.deriva;
  for (const x of lista(d?.missing).slice(0, 6)) l.push({ id: `ms:${x.artefact}${x.folder}`, nome: `O desenho fala de «${x.what}», e esse código não existe`, desc: `«${x.title}» diz que está em ${x.folder}. Essa pasta não está no repositório.`, dizem: [['O desenho', `«${x.what}» está em ${x.folder}.`], ['O código', `Não há nenhuma pasta ${x.folder}.`]], lados: [['O código está certo: tirar do desenho', () => abrirFicheiro(x.artefact, x.title)], ['O desenho está certo: falta construir', acertar(`Construir «${x.what}»`, `O desenho «${x.title}» (${x.artefact}) diz que «${x.what}» está em ${x.folder}, e essa pasta ainda não existe.\n\nPronto quando:\n- a pasta existe, e faz o que o desenho diz\n- o resto continua a funcionar`)]] });
  // Um documento que ficou para trás em cinco pastas é uma coisa para tratar, e não cinco.
  const porDoc = new Map();
  for (const x of lista(d?.stale)) { const k = x.artefact || x.file; const g = porDoc.get(k) || { ...x, pastas: [] }; if (x.folder && !g.pastas.includes(x.folder)) g.pastas.push(x.folder); porDoc.set(k, g); }
  for (const [ficheiro, x] of [...porDoc].slice(0, 6)) { const nome = x.title || nomeFicheiro(ficheiro); const onde = x.pastas.length ? `${x.pastas.slice(0, 3).join(', ')}${x.pastas.length > 3 ? `, e mais ${x.pastas.length - 3}` : ''}` : 'O que ele descreve'; l.push({ id: `st:${ficheiro}`, nome: `«${nome}» ficou para trás`, desc: `Mudou depois de isto ser escrito: ${onde}.`, dizem: [['O texto', 'Fala do código como ele era.'], ['O código', `Mudou depois: ${onde}.`]], lados: [['O código está certo: acertar o texto', acertar(`Acertar «${nome}» com o código`, `O documento ${ficheiro} fala de ${x.pastas.join(', ') || 'código que mudou'}, e o código mudou depois.\n\nPronto quando:\n- o documento diz o que o código faz hoje\n- nenhum código muda`)], ['Ainda está certo: ver', () => abrirFicheiro(ficheiro, x.title)]] }); }
  if (lista(d?.undrawn).length) l.push({ id: 'undrawn', nome: `${conta(d.undrawn.length, 'pasta do código não está', 'pastas do código não estão')} no desenho`, desc: `${d.undrawn.slice(0, 5).map((x) => x.name || x).join(', ')}${d.undrawn.length > 5 ? `, e mais ${d.undrawn.length - 5}` : ''}.`, lados: [['Pôr no desenho', () => ir({ pag: 'Desenho', tab: 'Desenho e código' })], ['Ver as pastas', () => semLugar()]] });
  for (const x of lista(d?.fitness?.results).filter((y) => y.level === 'error').slice(0, 4)) l.push({ id: `ft:${x.title}${x.file || ''}`, nome: 'O código não cumpre uma decisão aceite', desc: '', dizem: [['A decisão aceite', semMarcas(x.title || x.rule || '')], ['O código', semMarcas(x.message || 'Não a cumpre.')]], lados: [['A decisão está certa: corrigir o código', acertar(`Cumprir a decisão: ${x.title || x.message}`, `${x.message || x.title}\n${x.file || x.path || ''}\n\nPronto quando:\n- a verificação passa\n- o resto continua a funcionar`)], ['Rever a decisão', () => ir({ pag: 'Decisões', tab: 'Verificações' })]] });
  if (lista(N().diferencas).length) l.push({ id: 'proposta', nome: 'O plano e a proposta aceite não dizem o mesmo', desc: '', dizem: [['A proposta aceite', `${N().diferencas[0].fase}: ${N().diferencas[0].proposta}`], ['O plano, agora', N().diferencas[0].plano]], lados: [['Ver e acertar', () => irPlano('proposta')]] });
  for (const s of N().sequencias.filter((x) => x.ficheiro && noRepositorio(x).estado === 'outro').slice(0, 4)) l.push({ id: `sq:${s.id}`, nome: `A sequência «${s.titulo}» não é a que está no repositório`, desc: `Alguém mudou ${s.ficheiro} depois de a escrever aqui.`, lados: [['Ver as duas', () => abrirSequencia(s.id)]] });
  if (guiaVelho()) l.push({ id: 'guia', nome: 'O guia do repositório é de uma versão antiga', desc: 'É por ele que a IA sabe como escrever cada documento.', lados: [['Actualizar o guia', actualizarGuia]] });
  return l;
}
/** Os ficheiros que a plataforma não leu, ou leu mal: a IA também não os lê bem. */
const porLerBem = () => avisosDoRepo().filter((f) => !/GUIDE\.md$/.test(nomeDoAviso(f)));
function cartaoFontes(quantas = 3) {
  const l = divergencias();
  const maus = porLerBem().length;
  if (!l.length && !maus) return '';
  const uma = (x) => `<div class="diverge"><p><b>${h(x.nome)}</b></p>${x.dizem ? `<div class="cv-lados">${x.dizem.map(([a, b]) => `<div><span class="m">${h(a)}</span><p>${h(curto(b, 260))}</p></div>`).join('')}</div>` : `<p class="m">${h(x.desc)}</p>`}<div class="fila junta">${x.lados.map(([t, fn]) => bt(t, fn)).join('')}</div></div>`;
  return cartao(`<h3>${l.length ? 'As fontes não dizem o mesmo' : 'Há textos que a IA não lê bem'}</h3>${l.length ? '<p class="m">Diga qual está certa. A outra acerta-se.</p>' : ''}${l.slice(0, quantas).map(uma).join('')}${l.length > quantas ? elo(`Ver as ${l.length}`, () => abrirEcra('As fontes não dizem o mesmo', () => cartaoFontes(99) || cartao('<h2>Dizem o mesmo</h2>', 'verde'))) : ''}${maus ? linhaSimples(`<b>${conta(maus, 'aviso', 'avisos')} nos ficheiros do repositório</b>`, 'Ver', () => ir({ pag: 'Biblioteca', tab: 'O que a IA lê' }), 'Ficheiros que não se lêem, ou se lêem só em parte.') : ''}`, 'completo');
}

// ---- o estado agora -------------------------------------------------------------------------
const CONFIRMOU = 'nova_confirmado';
const confirmacoesDaqui = () => { try { return JSON.parse(localStorage.getItem(CONFIRMOU) || '{}') || {}; } catch { return {}; } };
/** A hora a que se confirmou, se foi hoje: sobrevive a recarregar a página. */
const confirmado = () => { const x = confirmacoesDaqui()[S.pid]?.em; return x && new Date(x).toDateString() === new Date().toDateString() ? x : ''; };
/** Vai mesmo ver: lê o repositório, compara o desenho com o código, e abre o endereço se houver um. */
async function confirmarAgora() {
  S.aConfirmar = true;
  desenhar();
  try { await confirmarTudo(); } finally { S.aConfirmar = false; desenhar(); }
}
async function confirmarTudo() {
  const falhas = [];
  if (ligada()) await api(`${Q()}/workspace/sync`, { method: 'POST', body: {} }).catch((e) => falhas.push(e.message));
  if (/^https:/.test(N().alojamento?.producao || '')) await api(`${Q()}/nova/sinais/ver`, { method: 'POST', body: { ambiente: 'producao' } }).catch((e) => falhas.push(e.message));
  esquecer('nova', 'tarefas', 'decisoes', 'pasta', 'deriva', 'servidor', 'projecto', 'mockups');
  await ler('nova', 'projecto', 'tarefas', 'decisoes', 'servidor', 'mockups', ...(ligada() || !S.d.projecto ? ['pasta', 'deriva'] : []));
  try { localStorage.setItem(CONFIRMOU, JSON.stringify({ ...confirmacoesDaqui(), [S.pid]: { em: new Date().toISOString(), comparou: Boolean(S.d.deriva), n: divergencias().length } })); } catch { /* sem armazenamento */ }
  desenhar();
  avisar(falhas.length ? `Confirmado em parte: ${falhas[0]}` : 'Confirmado.', null, falhas.length > 0);
}
function cartaoEstado() {
  if (S.sub) return '';
  const pubs = N().publicacoes;
  const prod = pubs.find((p) => p.ambiente === 'producao');
  const teste = pubs.find((p) => p.ambiente === 'teste');
  const fora = N().alojamento?.programa;
  const sinal = N().sinais.pontos.find((p) => p.ambiente === 'producao' && (p.codigo || p.erro));
  const corre = aCorrer();
  const l = divergencias();
  const naoSei = ['A confirmar…', '', ''];
  const cel = (nome, [valor, sub, cls], fn) => `<button type="button" class="cel" ${faz(fn)}><span class="m">${nome}</span><b class="${cls ? `e ${cls}` : ''}">${h(valor)}</b><span class="m">${h(sub)}</span></button>`;
  const fontesMal = ligada() && !porLer('pasta') && l.length;
  const frase = [prod ? `No ar: versão ${h(prod.versao)}` : fora ? 'Publica-se por fora' : tarefasDe('completed').length || ligada() ? 'Falta dizer onde está publicado' : 'Ainda não há nada no ar', porLer('tarefas') ? '' : corre.length ? 'A IA está a trabalhar' : 'A IA está à espera de um pedido', fontesMal ? `<b class="e av">As fontes não dizem o mesmo, em ${conta(l.length, 'coisa', 'coisas')}</b>` : ''].filter(Boolean).join('. ');
  return `<details class="b estado" id="estado-agora"><summary><span><b>Estado agora</b> <span class="m">${frase}.</span></span></summary><div class="fila entre"><span class="fila junta"><span class="m">${confirmado() ? `Confirmado às ${horaDe(confirmado())}` : S.aConfirmar ? '' : 'Ainda não confirmado hoje'}</span>${S.aConfirmar ? '<span class="m" role="status">A ler o repositório e o código. Pode levar um minuto…</span>' : bt('Confirmar agora', confirmarAgora)}</span></div>
<div class="cels">${cel('No ar', prod ? [`Versão ${prod.versao}`, `${prod.jaEstava ? `Desde ${quando(prod.em)}, sem as confirmações` : quandoHora(prod.em)}${sinal ? (sinal.erro ? `. ${sinal.erro}` : `. Respondeu ${quandoHora(sinal.em)}`) : ''}`, sinal?.erro ? 'av' : ''] : fora ? ['Publica-se por fora', fora, ''] : sinal && !sinal.erro ? ['Responde', `O endereço abriu ${quandoHora(sinal.em)}`, 'ok'] : tarefasDe('completed').length || ligada() ? ['Não sei', 'Diga onde está publicado', 'av'] : ['Ainda nada', 'Ainda não se construiu nada', ''], () => ir({ pag: 'Publicar' }))}
${cel('Em teste', teste ? [`Versão ${teste.versao}`, prod && prod.em >= teste.em ? 'Já está no ar' : quandoHora(teste.em), ''] : ['Ainda nada', '', ''], () => ir({ pag: 'Publicar' }))}
${cel('A IA está a fazer', porLer('tarefas') ? naoSei : corre.length ? [corre.length === 1 ? curto(corre[0].title, 60) : `${corre.length} coisas`, curto(estadoTarefa(corre[0]).next.replace(' — ', ', '), 70), ''] : ['Nada', 'Está à espera de um pedido', ''], () => ir({ pag: 'Trabalho', tarefa: '', vista: 'guiado' }))}
${cel('As fontes dizem o mesmo?', !ligada() ? ['Só há uma', 'Está tudo na plataforma', ''] : porLer('pasta') ? naoSei : l.length ? [`Não, em ${conta(l.length, 'coisa', 'coisas')}`, S.d.deriva ? 'Diga qual está certa' : 'E ainda falta comparar com o código', 'av'] : S.d.deriva ? ['Sim', 'O desenho, os textos e o código', 'ok'] : confirmado() && confirmacoesDaqui()[S.pid].comparou ? [confirmacoesDaqui()[S.pid].n ? `Não, em ${conta(confirmacoesDaqui()[S.pid].n, 'coisa', 'coisas')}` : 'Sim', `Comparado às ${horaDe(confirmado())}. Toque para ler outra vez`, confirmacoesDaqui()[S.pid].n ? 'av' : 'ok'] : ['Por comparar com o código', 'Os textos dizem o mesmo', ''], () => (l.length ? abrirEcra('As fontes não dizem o mesmo', () => cartaoFontes(99) || cartao('<h2>Dizem o mesmo</h2>', 'verde')) : confirmarAgora()))}</div>
<details><summary>De onde vem isto?</summary>${[['No ar, e em teste', pubs.length ? `Do que se registou em Publicar${prod?.por ? `, por ${prod.por}` : ''}. ${sinal ? 'O endereço foi aberto pela plataforma.' : 'A plataforma ainda não abriu o endereço para confirmar.'}` : 'Do que se regista em Publicar. Ainda não há nada.'], ['A IA', 'Das tarefas, e do que o Claude diz a cada passo.'], ['As fontes', ligada() ? `Do repositório ${S.d.projecto.repository.owner}/${S.d.projecto.repository.name}, lido ${quandoHora(S.d.pasta?.workspace?.syncedAt) || 'ainda nenhuma vez'}.` : 'Não há repositório ligado.']].map(([a, b]) => `<p class="m"><b>${a}.</b> ${h(b)}</p>`).join('')}</details></details>`;
}

// ---- a fonte de cada página -------------------------------------------------------------------
/** Que sítio manda no que se vê. O que está em dois sítios diz-se, com os dois números. */
const FONTE_DE = {
  Caderno: () => 'Na plataforma. Depois de passar para o projecto, manda o sítio para onde cada decisão foi.',
  Canvas: () => (lista(foto().files).some((f) => f.path === 'yourlab/canvas.md') ? 'As respostas, na plataforma. O texto das caixas, em yourlab/canvas.md.' : ligada() ? 'As respostas, na plataforma. O que elas não dizem, lê-se dos ficheiros do repositório.' : 'Na plataforma.'),
  Requisitos: () => { const l = todosRequisitos(); const r = l.filter((x) => x.repo).length; return [r && `${r} em openspec/specs/, no repositório`, (l.length - r || !r) && `${l.length - r}${r ? ' só' : ''} na plataforma`].filter(Boolean).join(', e ').concat('.'); },
  Ecrãs: () => `Os aprovados, em yourlab/mockup/${ligada() ? ', no repositório' : ' quando houver repositório'}. Os que se estão a desenhar, na plataforma.`,
  Desenho: () => 'As partes e as ligações, na plataforma. O nível 4 lê-se do código.',
  Decisões: () => `${ligada() ? 'As tomadas, em yourlab/decisions/, no repositório. ' : ''}As que esperam opções, na plataforma.`,
  Plano: () => `A meta da semana, na plataforma. As fases, ${lista(foto().phases).length ? 'em yourlab/phases/, no repositório' : 'na plataforma'}.`,
  Trabalho: () => `As tarefas, na plataforma. O código${ligada() ? `, no ramo de cada mudança em ${S.d.projecto.repository.owner}/${S.d.projecto.repository.name}` : ' ainda não tem repositório'}.`,
  Publicar: () => (N().alojamento?.programa ? `Publica-se por ${N().alojamento.programa}. Aqui regista-se o que saiu.` : 'O que saiu, no registo da plataforma e no que o servidor respondeu.'),
  Observar: () => 'Os números que o servidor envia, e o que a plataforma vê quando abre o endereço.',
  Biblioteca: () => `Os documentos, na plataforma.${ligada() ? ' O que a IA lê, no repositório.' : ''}`,
};
/** Onde o que se vê é o do repositório, diz-se de quando é, ao lado do título, e lê-se outra vez dali. */
function lidoDoRepo(pag) {
  if (!ligada() || !['Requisitos', 'Desenho'].includes(pag)) return '';
  const em = S.d.pasta?.workspace?.syncedAt;
  return ` <span class="lido">${em ? `Lido do repositório ${h(quandoHora(em))}. ` : falhou('pasta') ? 'Não consegui ler o repositório agora. ' : S.d.pasta ? 'O repositório ainda não foi lido. ' : ''}${elo(sincA ? 'A ler…' : 'Sincronizar', () => sincronizar())}</span>`;
}
function linhaFonte(pag) {
  if (!FONTE_DE[pag]) return '';
  const w = S.d.pasta?.workspace;
  const usaRepo = ligada() && ['Canvas', 'Ecrãs', 'Decisões', 'Plano', 'Biblioteca'].includes(pag);
  const lido = !usaRepo ? '' : w?.syncedAt ? ` Lido ${quandoHora(w.syncedAt)}.` : falhou('pasta') ? ' Não consegui ler o repositório agora.' : S.d.pasta ? ' O repositório ainda não foi lido.' : '';
  return `<p class="fonte"><b>Fonte.</b> ${h(FONTE_DE[pag]())}${h(lido)}${usaRepo ? ` ${elo(sincA ? 'A ler…' : 'Sincronizar', () => sincronizar())}` : ''}</p>`;
}
