/**
 * Trabalho: o que há para fazer, com um próximo passo, e a página de uma mudança.
 *
 * Duas regras. Cada tarefa diz numa frase em que ponto está, e tem um só botão para a fazer andar.
 * E nada acaba num beco: o que prende uma mudança vem do servidor já com quem o resolve
 * (lib/change-blocks.js), e a página põe o botão ao lado.
 */

// ---- em que ponto está cada tarefa -----------------------------------------------------
/** As revisões das mudanças abertas, lidas uma vez por versão: o cartão diz se se pode juntar. */
const TR = { lidas: {}, aLer: false };
const versaoDe = (t) => [t.change?.headSha, t.change?.round, t.change?.updatedAt, t.updatedAt].join('|');
const guardarRevisao = (t, m) => { TR.lidas[t.id] = { versao: versaoDe(t), pode: m.gate.canMerge, presos: lista(m.blocks) }; };
const revisaoDe = (t) => (TR.lidas[t.id]?.versao === versaoDe(t) ? TR.lidas[t.id] : null);
/** Lê o que falta, uma de cada vez, e volta a desenhar no fim. Uma que falhe não pára as outras. */
async function lerRevisoes(l) {
  const faltam = l.filter((t) => t.status === 'waiting_review' && t.change?.status === 'open' && !revisaoDe(t)).slice(0, 8);
  if (!faltam.length || TR.aLer) return;
  TR.aLer = true;
  const { pid } = S;
  for (const t of faltam) {
    try { guardarRevisao(t, await api(`${W(t)}/change`)); } catch { TR.lidas[t.id] = { versao: versaoDe(t), pode: false, presos: [], falhou: true }; }
    if (pid !== S.pid) break;
  }
  TR.aLer = false;
  if (pid === S.pid && S.pag === 'Trabalho' && !S.tarefa && !aEscrever()) desenhar();
}
/** Uma tarefa que espera por uma pessoa: a frase, o botão, e se está presa. */
function esperaDe(t) {
  if (t.status === 'waiting_input') { const q = TaskState.openQuestion(t); return { frase: q?.question ? `A IA pergunta: ${curto(PerguntaIA.separar(q.question).pergunta, 150)}` : 'A IA precisa de uma resposta sua.', botao: 'Responder' }; }
  if (t.status === 'waiting_review' && t.change?.status === 'open') {
    const r = revisaoDe(t);
    if (!r) return { frase: 'A IA acabou. A ver se já se pode juntar…', botao: 'Rever' };
    if (r.falhou) return { frase: 'A IA acabou, mas não consegui ler a mudança.', botao: 'Ver porquê', presa: true };
    if (!r.presos.length) return { frase: 'Está pronta. Veja se é o que queria, e junte ao projecto.', botao: 'Rever e juntar' };
    const ia = r.presos.some((b) => b.who === 'ia');
    return { frase: `${r.presos[0].title}${r.presos.length > 1 ? `, e mais ${conta(r.presos.length - 1, 'coisa', 'coisas')}` : ''}.${ia ? ' A IA resolve, se lhe pedir.' : ''}`, botao: ia ? 'Desbloquear' : 'Tratar disto', presa: true };
  }
  if (t.status === 'waiting_review') return { frase: 'Há um resultado para ler e aprovar.', botao: 'Rever' };
  const e = estadoTarefa(t);
  return { frase: `${e.label}. ${lista(t.runs).at(-1)?.error || 'Pode começar outra vez daqui.'}`, botao: 'Desbloquear', presa: true };
}

// ---- a lista ---------------------------------------------------------------------------
const FAIXAS = [['you', 'Precisa de si', 'Mais nada à sua espera.'], ['ai', 'A IA está a fazer', 'A IA está parada.'], ['todo', 'A seguir', 'Nada por começar.']];
const PESO = { critical: 0, high: 1, medium: 2, low: 3 };
const relerLista = async () => { esquecer('tarefas'); await carregar(); };
const comecar1 = (t) => (t.forClaude ? comecarIA(t, relerLista) : enviarIA(t, relerLista));
const etiquetasTf = (t) => [t.canvasBox && 'Canvas', cicloAgora()?.tarefas.includes(t.id) && 'Esta semana', { critical: 'Urgente', high: 'Prioridade alta' }[t.priority], !S.sub && nomeSub(subDe(t.id))].filter(Boolean).join(' · ');
/** Um cartão: o nome, em que ponto está, e um botão. O resto está lá dentro. */
function cartaoTarefa(t, onde) {
  const e = onde === 'you' ? esperaDe(t) : {};
  const serve = onde === 'todo' && !t.canvasBox ? N().servem?.[t.id] : '';
  const frase = onde === 'you' ? e.frase : onde === 'ai' ? curto(estadoTarefa(t).next.replace(' — ', ', '), 110) : t.status === 'in_progress' ? 'Uma pessoa está a fazer.' : t.forClaude ? 'Está na fila. Falta começar.' : '';
  const tags = etiquetasTf(t);
  return `<article class="tf ${e.presa ? 'presa' : ''}"><button type="button" class="tf-abrir" ${faz(() => abrirTrabalho(t))}><b>${h(curto(t.title, 90))}</b>${frase ? `<span class="${onde === 'ai' ? 'anda' : 'm'}">${h(frase)}</span>` : ''}</button>${serve ? `<p class="m">Serve: ${h(curto(serve, 110))}</p>` : ''}${tags || onde !== 'ai' ? `<div class="fila entre">${onde === 'you' ? bt(e.botao, () => abrirTrabalho(t), 's') : onde === 'todo' && t.status !== 'in_progress' ? (t.canvasBox ? bt('Abrir', () => abrirTrabalho(t), 's') : bt('Começar com a IA', comecar1(t), 's')) : ''}<span class="m">${h(tags)}</span></div>` : ''}</article>`;
}
/** Uma só coisa para fazer agora, a que mais desbloqueia as outras. */
function proximoPasso(voce, ai, todo) {
  const outra = (cls = 's') => bt('Pedir uma mudança', pedirMudanca, cls);
  if (voce[0]) { const t = voce[0]; const e = esperaDe(t); return cartao(`<p class="m">O próximo passo é seu</p><h2>${h(curto(t.title, 140))}</h2><p>${h(e.frase)}</p><div class="fila">${bt(e.botao, () => abrirTrabalho(t), 'p')}${outra()}</div>`, `passo ${e.presa ? 'laranja' : 'ouro'}`); }
  if (ai.length) return cartao(`<h2>A IA está a trabalhar. Não precisa de fazer nada.</h2><p>Pode sair desta página. Quando acabar, ou se tiver uma dúvida, aparece aqui e em Hoje.</p><div class="fila">${bt('Ver o que está a fazer', () => abrirTrabalho(ai[0]), 's')}${outra()}</div>`, 'passo');
  const t = todo.find((x) => !x.canvasBox && x.status !== 'in_progress');
  if (t) return cartao(`<p class="m">Nada à sua espera. A seguir, por esta ordem</p><h2>${h(curto(t.title, 140))}</h2><p>${N().servem?.[t.id] ? `Serve: ${h(curto(N().servem[t.id], 160))}` : 'A IA faz numa cópia à parte, e nada muda até você ver e juntar.'}</p><div class="fila">${bt('Começar com a IA', comecar1(t), 'p')}${outra()}</div>`, 'passo ouro');
  return cartao(`<h2>O que quer mudar no projecto?</h2><p>Escreva numa frase. A IA faz numa cópia à parte, e nada muda até você ver e juntar.</p><div class="fila">${outra('p')}</div>`, 'passo ouro');
}
function guiadoTrabalho() {
  if (S.tarefa === 'nova') return ecraPedir();
  if (S.tarefa) return paginaTarefa();
  const semana = cicloAgora()?.tarefas || [];
  // Numa mesma faixa: primeiro o que está pronto a juntar, depois o desta semana e a prioridade.
  const ordem = (t) => (revisaoDe(t)?.pode && !revisaoDe(t).presos.length ? 0 : 100) + (semana.includes(t.id) ? 0 : 10) + (PESO[t.priority] ?? 4);
  // As peças têm a lista delas, em cima. Nas faixas fica o resto.
  const naLista = new Set(S.sub ? [] : aConstrucao().pecas.map((t) => t.id));
  const de = Object.fromEntries(FAIXAS.map(([k]) => [k, tarefas().filter((t) => TaskState.laneOf(t) === k && !naLista.has(t.id) && !Construcao.eDeModelo(t)).sort((a, b) => ordem(a) - ordem(b))]));
  const emPecas = S.d.tarefas ? cartaoConstrucao(tarefas().filter((t) => !naLista.has(t.id))) : '';
  lerRevisoes([...aConstrucao().paraVer, ...de.you]);
  const feitas = tarefasDe('completed').length;
  const cabem = 6;
  const regras = lista(N().regrasTodas).filter((r) => !S.sub || !r.sub || r.sub === S.sub);
  const outras = FAIXAS.some(([k]) => de[k].length) || S.semana;
  if (emPecas && !outras) return falta('tarefas', 'as tarefas') + emPecas + (feitas ? cartao(linhaSimples('<b>Feitas</b>', feitas, () => verTudo('Feitas')), 'junto') : '');
  const emCima = emPecas ? '' : de.you[0]?.id || (!de.ai.length && de.todo.find((x) => !x.canvasBox && x.status !== 'in_progress')?.id) || '';
  return falta('tarefas', 'as tarefas') + (emPecas || (S.d.tarefas ? proximoPasso(de.you, de.ai, de.todo) : '')) + `<div class="faixas">${FAIXAS.map(([k, nome, vazio]) => {
    const l = de[k].filter((t) => t.id !== emCima);
    return `<section aria-label="${nome}"><h3>${nome}${de[k].length ? ` <small>${de[k].length}</small>` : ''}</h3>${k === 'todo' && l.length && regras.length ? `<p class="m">Nenhuma pode partir: ${h(curto(regras[0].texto, 110))}${regras.length > 1 ? `, e mais ${elo(conta(regras.length - 1, 'regra', 'regras'), () => ir({ pag: 'Canvas', vista: 'quadro', cq: 'regras' }))}` : ''}</p>` : ''}${l.slice(0, cabem).map((t) => cartaoTarefa(t, k)).join('') || `<p class="m">${!S.d.tarefas ? 'A ler…' : de[k].length ? 'É só a que está em cima.' : k === 'you' ? 'Nada à sua espera.' : vazio}</p>`}${l.length > cabem ? elo(`Ver todas, ${de[k].length}`, () => verTudo(k === 'ai' ? 'IA a trabalhar' : 'Tarefas')) : ''}${k === 'todo' ? `${perguntaSemana()}<form data-f="tarefa" class="tf-nova"><input class="i" name="titulo" autocomplete="off" aria-label="Nova tarefa" placeholder="Guardar uma ideia para depois" required /><button class="k" type="submit">Guardar</button></form>` : ''}</section>`;
  }).join('')}</div>${feitas || deModelo().length ? cartao(`${feitas ? linhaSimples('<b>Feitas</b>', feitas, () => verTudo('Feitas')) : ''}${deModelo().length ? linhaSimples('<b>Tarefas de modelo</b>', deModelo().length, () => verTudo('Tarefas'), 'Uma fase inteira cada uma. Não se constroem: trocam-se por peças.') : ''}`, 'junto') : ''}`;
}
/** Uma tarefa acabada de juntar: conta para a meta, ou fica para depois? */
function perguntaSemana() {
  const t = S.semana && cicloAgora() && lista(S.d.tarefas).find((x) => x.id === S.semana && !cicloAgora().tarefas.includes(x.id));
  if (!t) return '';
  const feito = async (sim) => { S.semana = ''; if (sim) await porNaSemana(t.id); desenhar(); };
  return `<div class="alerta calma" role="status"><p class="m">Juntou «${h(curto(t.title, 80))}».</p><h3>É para esta semana?</h3><div class="fila junta">${bt('Sim', () => feito(true))}${bt('Fica para depois', () => feito(false))}</div></div>`;
}
async function juntarTarefa(f) {
  const titulo = f.elements.titulo.value.trim();
  if (!titulo) return;
  const nova = await criarTarefa({ titulo });
  S.semana = nova?.id || '';
  f.reset();
  await carregar();
  document.querySelector('.tf-nova input')?.focus();
}

// ---- desbloquear -----------------------------------------------------------------------
/** Pede à IA tudo o que ela pode tirar do caminho, de uma vez. */
async function pedirDesbloqueio(t, relerT, note = '') {
  avisar('A IA está a ver o que prende esta mudança…');
  const r = await api(`${W(t)}/change/desbloquear`, { method: 'POST', body: { note } });
  await relerT();
  if (r.resolvido) return avisar(`Resolvido. ${lista(r.disse).join(' ') || 'Confirme como ficou, e junte.'}`);
  if (r.run && !r.run.error) return avisar('Enviado à IA. A mudança volta para aqui quando estiver resolvida.');
  if (S.user.role === 'super_admin') return comecarIA(t, relerT, 'Enviado. A IA está a começar.')();
  return avisar('Ficou na fila da IA. Falta um administrador começar.');
}
/** Deita fora este ramo e pede tudo de novo, a partir do projecto como está hoje. */
const recomecar = (t, relerT) => () => janela('Começar de novo?', [], async () => {
  if (t.change?.status === 'open') await api(`${W(t)}/change/reject`, { method: 'POST', body: { reason: 'Ficou presa. Recomeçada a partir do projecto como está agora.' } });
  await relerT();
  await enviarIA(t, relerT)();
}, { botao: 'Começar de novo', perigo: true, texto: 'O que a IA escreveu nesta mudança deita-se fora, e ela faz o mesmo pedido outra vez, a partir do projecto como está hoje. O pedido fica.' });
const fecharTarefa = (t) => async () => { await api(`${W(t)}/change/reject`, { method: 'POST', body: { reason: 'Não muda nada: já estava no projecto.' } }); await api(T(t), { method: 'PATCH', body: { status: 'completed' } }); esquecer('tarefas'); S.d.aberta = null; S.d.mudanca = null; await ir({ tarefa: '' }); avisar('Fechada.'); };
const pedirOutra = (t, relerT, nota = '') => () => janela('O que tem de mudar?', [{ id: 'note', nome: 'Diga o que está mal e o que espera ver', tipo: 'texto', valor: nota, obrigatorio: true }], async (v) => { const r = await api(`${W(t)}/change/revise`, { method: 'POST', body: v }); await relerT(); if (!r.run && S.user.role === 'super_admin') await comecarIA(t, relerT)(); }, { botao: 'Pedir' });
const lerDeNovo = (t, relerT) => async () => { delete TR.lidas[t.id]; await relerT(); };
async function juntarMudanca(t, relerT) {
  const d = document.getElementById('janela');
  let r;
  try { r = await api(`${W(t)}/change/merge`, { method: 'POST', body: {} }); } catch (e) {
    // Não se juntou: a página passa a dizer porquê, com o que fazer. Não fica um erro numa janela.
    if (!e.dados?.review) throw e;
    d.close();
    S.d.mudanca = { id: t.id, ...e.dados.review };
    if (S.d.aberta?.id === t.id) S.d.aberta.change = e.dados.review.change;
    esquecer('tarefas');
    avisar('Não se juntou. Veja o que a prende, e como se resolve.', null, true);
    await carregar();
    document.querySelector('main')?.scrollIntoView();
    return;
  }
  esquecer('pasta', 'tarefas', 'decisoes');
  Object.assign(S.d, { aberta: null, mudanca: null });
  // O projecto mudou: o que se sabia das outras mudanças pode já não ser verdade.
  TR.lidas = {};
  if (d.open) d.close();
  if (r.aviso) avisar(r.aviso, null, true);
  // A meio de uma construção volta-se às peças: há mais para fazer. Senão, o passo a seguir é publicar.
  if (lista(N().construcao?.tarefas).includes(t.id)) { esquecer('nova'); await ir({ pag: 'Trabalho', tarefa: '' }); if (!r.aviso) avisar('Juntada ao projecto.'); return; }
  await ir({ pag: 'Publicar', tarefa: '' });
  if (!r.aviso) avisar('Juntada. O desenho ainda diz o mesmo que o código?', ['Comparar', () => ir({ pag: 'Desenho' })]);
}
const caixaDecisao = (t, u, relerT) => { const rota1 = (accepted) => async () => { await api(`${P()}/work-items/${encodeURIComponent(t.id)}/decisions/${encodeURIComponent(u.id)}`, { method: 'POST', body: { accepted } }); await relerT(); }; return `<div class="caixa"><p><b>${h(u.decision.proposal)}</b></p>${u.decision.rationale ? `<p class="m">${h(u.decision.rationale)}</p>` : ''}${u.decision.status === 'proposed' ? `<div class="fila junta">${bt('Aceitar', rota1(true))}${bt('Rejeitar', rota1(false))}</div>` : `<p class="m">${u.decision.status === 'accepted' ? 'Aceite.' : 'Rejeitada.'}</p>`}</div>`; };
const QUEM = { ia: ['A IA resolve', ''], pessoa: ['Precisa de si', 'av'], definicoes: ['Precisa de si', 'av'], tentar: ['Tente outra vez', ''], esperar: ['É só esperar', ''], fechar: ['Falta fechar', ''] };
/** Uma coisa que prende a mudança: o que é, porquê, e o que se faz com ela aqui mesmo. */
function linhaPresa(b, t, porLer, relerT) {
  const fora = b.url && /^https?:/.test(b.url) ? `<a class="elo" href="${h(b.url)}" target="_blank" rel="noopener">Ver no repositório</a>` : '';
  const accoes1 = {
    decisoes: `${porLer.map((u) => caixaDecisao(t, u, relerT)).join('')}${porLer.length > 1 ? bt('Aceitar todas', async () => { for (const u of porLer) await api(`${P()}/work-items/${encodeURIComponent(t.id)}/decisions/${encodeURIComponent(u.id)}`, { method: 'POST', body: { accepted: true } }); await relerT(); }, 's') : ''}`,
    vazia: `<div class="fila junta">${bt('Está feito, fechar a tarefa', fecharTarefa(t), 's')}${bt('Pedir outra mudança', pedirOutra(t, relerT), 's')}</div>`,
    'ci-corre': `<div class="fila junta">${bt('Ver outra vez', lerDeNovo(t, relerT), 's')}</div>`,
  }[b.kind] || (b.who === 'definicoes' ? `<div class="fila junta">${bt('Abrir Definições', () => ir({ pag: 'Definições', tarefa: '' }), 's')}</div>` : '');
  const [quem, cls] = QUEM[b.who] || QUEM.pessoa;
  const pormenor = [...lista(b.files), ...lista(b.points)];
  return `<li><div class="fila entre"><b>${h(b.title)}</b><span class="e ${cls}">${quem}</span></div><p>${h(b.text)}</p>${pormenor.length ? `<details ${pormenor.length < 3 ? 'open' : ''}><summary>${lista(b.files).length ? conta(b.files.length, 'ficheiro', 'ficheiros') : 'O que diz'}</summary>${pormenor.map((x) => `<p class="m">${h(x)}</p>`).join('')}</details>` : ''}${fora}${accoes1}</li>`;
}
/** A mudança está presa. Diz o que a prende, e o botão grande tira do caminho tudo o que a IA consegue. */
function cartaoPresa(t, rv, porLer, relerT) {
  const presos = lista(rv.blocks);
  const daIa = presos.filter((b) => b.who === 'ia');
  const podeTentar = rv.gate.canMerge;
  const fechar = presos.some((b) => b.who === 'fechar');
  const vezes = t.change.desbloqueios || 0;
  const talvez = !daIa.length && presos.some((b) => b.ia);
  const resolver = (cls) => bt(daIa.length > 1 ? `Resolver as ${daIa.length} com a IA` : 'Resolver com a IA', () => pedirDesbloqueio(t, relerT), cls);
  const principal = fechar ? bt('Fechar a tarefa', () => juntarMudanca(t, relerT), 'p') : daIa.length ? resolver('p') : podeTentar ? `${bt('Tentar juntar outra vez', () => juntarMudanca(t, relerT), 'p')}${talvez ? resolver('s') : ''}` : '';
  return cartao(`<h2>${fechar ? 'Já está no projecto' : podeTentar ? 'Não se juntou' : 'Ainda não se consegue juntar'}</h2><ol class="presos">${presos.map((b) => linhaPresa(b, t, porLer, relerT)).join('')}</ol>
${vezes > 1 && daIa.length ? `<p>A IA já tentou ${vezes} vezes. Se voltar a ficar presa, o mais rápido é começar de novo, a partir do projecto como está hoje.</p>` : ''}
${daIa.length ? '<p class="m">A IA trabalha nesta mesma mudança, à parte do projecto. No fim volta para aqui, e é você quem junta.</p>' : ''}
<div class="fila">${principal}${daIa.length ? bt('Resolver, e dizer como', () => janela('Como quer que se resolva?', [{ id: 'note', nome: 'O que a IA deve ter em conta', tipo: 'texto', obrigatorio: true, ajuda: 'Junta-se ao pedido que a plataforma já escreveu.' }], (v) => pedirDesbloqueio(t, relerT, v.note), { botao: 'Enviar à IA' }), 's') : ''}${vezes > 1 && daIa.length ? bt('Começar de novo', recomecar(t, relerT), 's') : ''}</div>
${fechar ? '' : `<details><summary>Outras saídas</summary>${rv.ask ? `<details class="dentro1"><summary>Ler o que a IA vai receber</summary><p class="dito">${h(rv.ask)}</p>${bt('Copiar, para usar noutra IA', () => copiar(rv.ask, 'Copiado.'))}</details>` : ''}<div class="fila">${podeTentar && daIa.length ? bt('Tentar juntar outra vez', () => juntarMudanca(t, relerT), 's') : ''}${bt('Ver outra vez se já dá', lerDeNovo(t, relerT), 's')}${bt('Pedir outra mudança', pedirOutra(t, relerT), 's')}${vezes > 1 && daIa.length ? '' : bt('Começar de novo', recomecar(t, relerT), 's')}</div></details>`}`, `decide ${fechar ? 'verde' : 'laranja'}`);
}

/** Uma tarefa aberta, no passo em que está. */
function paginaTarefa() {
  const t = S.d.aberta?.id === S.tarefa ? S.d.aberta : null;
  if (!t) return cartao(`<p>${S.d.aberta?.erro ? h(S.d.aberta.erro) : 'A abrir a tarefa…'}</p>`);
  const e = estadoTarefa(t);
  const rv = S.d.mudanca?.id === t.id ? S.d.mudanca : null;
  if (rv) guardarRevisao(t, rv);
  const run = TaskState.activeRun(t);
  const relerT = async () => { esquecer('tarefas', 'decisoes'); S.d.aberta = null; S.d.mudanca = null; await abrirTarefa(); await carregar(); };
  const post = (c, body, aviso) => async () => { await api(`${W(t)}${c}`, { method: 'POST', body }); avisar(aviso); await relerT(); };
  const campos = [{ id: 'title', nome: 'O que quer?', padrao: 'tarefa', valor: t.title, obrigatorio: true }, { id: 'descriptionMarkdown', nome: 'Como se sabe que está pronto?', tipo: 'texto', linhas: 8, valor: t.descriptionMarkdown, obrigatorio: true }, { id: 'complexity', nome: 'Tamanho', tipo: 'escolha', valor: t.complexity, opcoes: TAMANHO }];
  const editar = () => janela('Mudar a tarefa', campos, async (v) => { await api(T(t), { method: 'PATCH', body: v }); await relerT(); });
  const passar = (status) => async () => { await api(T(t), { method: 'PATCH', body: { status } }); await relerT(); };
  const pergunta = lista(t.questions).find((q) => q.question && !q.answer);
  const aRever = t.change?.status === 'open' && !t.forClaude;
  const aConstruir = !aRever && !pergunta && (run || t.forClaude);
  const parou = ['failed', 'blocked'].includes(t.status);
  const pedido = `<details ${aRever || aConstruir ? '' : 'open'}><summary>O pedido</summary><p class="dito">${h(t.descriptionMarkdown)}</p></details>`;
  let corpo;
  if (pergunta) {
    corpo = cartaoPergunta(t, pergunta, relerT) + cartao(pedido, 'junto');
  } else if (aRever) {
    corpo = rv ? reverMudanca(t, rv, relerT)
      : !S.d.mudancaErro ? cartao('<h2>A ver se já se pode juntar…</h2><p>A ler os ficheiros e as verificações.</p>')
        : cartao(`<h2>Não consegui ler esta mudança</h2><p>${h(S.d.mudancaErro)}</p><div class="fila">${bt('Tentar outra vez', lerDeNovo(t, relerT), 'p')}${bt('Pedir à IA que veja', pedirOutra(t, relerT, `A plataforma não consegue ler esta mudança, e diz: ${S.d.mudancaErro} Vê o que se passa no ramo e corrige.`), 's')}${bt('Começar de novo', recomecar(t, relerT), 's')}</div>`, 'laranja');
  } else if (aConstruir) {
    const parada = e.tone === 'failed';
    const ultima = lista(t.runs).at(-1);
    const razao = parada ? ultima?.error || (t.status === 'failed' ? lista(t.updates).map((u) => u.note || u.bodyMarkdown).filter(Boolean).at(-1) : '') || e.next : '';
    // Parou, ou nunca chegou a começar: o botão grande põe-a a andar outra vez, sem perguntar porquê.
    // Se nem o servidor nem a nuvem têm o Claude ligado, começar só dava um erro: diz-se já, e o que fazer.
    const parado1 = !run || parada;
    if (parado1 && S.user.role === 'super_admin') ler('claude', 'motores').then((leu) => { if (leu && S.tarefa === t.id) desenhar(); });
    const semClaude = parado1 && S.d.claude?.ready === false && S.d.motores?.servidor.ready === false;
    const pediu1 = t.change?.status === 'open' && t.change.request;
    const andar = semClaude ? `${bt('Ligar o Claude', () => ir({ pag: 'Definições', tab: 'IA', tarefa: '' }), 'p')}${bt('Copiar o pedido, para usar noutra IA', pediu1 ? () => copiar(`${t.title}\n\n${pediu1}`, 'Copiado.') : instrucoesTarefa(t), 's')}` : bt(parada ? 'Começar outra vez' : 'Começar', comecarIA(t, relerT, 'A IA está a começar.', parada), 'p');
    const sessao = ultima?.url && /^https:/.test(ultima.url) ? `<a class="elo" href="${h(ultima.url)}" target="_blank" rel="noopener">Abrir a sessão do Claude</a>` : '';
    corpo = cartao(`<h2>${semClaude ? 'Falta ligar o Claude a este projecto' : parada ? (t.status === 'failed' ? 'Parou a meio' : h(e.label)) : run ? 'Pode sair. A IA está a trabalhar.' : 'Está na fila. Falta começar.'}</h2><p>${semClaude ? 'O pedido está guardado e pronto. Assim que o Claude estiver ligado, comece-o aqui.' : parada ? h(razao) : run ? 'Trabalha à parte: nada muda para quem já usa. Se tiver uma dúvida, aparece em Hoje.' : h(e.next)}</p>${run && !parada ? filas((lista(run.progress).length ? run.progress.slice(-6).map((x) => [maiuscula(x.step), x.note].filter(Boolean).join(': ')) : [e.next]).map(h)) : ''}${sessao}${pediu1 ? `<details ${pediu1.length < 300 ? 'open' : ''}><summary>O que lhe pediu nesta volta</summary><p class="dito">${h(pediu1)}</p></details>` : ''}${pedido}<div class="fila">${run && !parada ? bt('Avisar quando terminar', () => { avisar('Aparece em Hoje e em Trabalho quando estiver pronta.'); return ir({ pag: 'Trabalho', tarefa: '' }); }, 'p') : andar}${run?.mode === 'local' && !parada ? bt('Pausar', post('/claude/pause', {}, 'Em pausa. O que estava feito fica guardado.'), 's') : ''}${bt(pediu1 ? 'Cancelar este pedido' : 'Tirar da fila', async () => { await api(`${W(t)}/claude`, { method: 'DELETE' }); await relerT(); }, 's')}${parada && t.change?.status === 'open' ? bt('Começar de novo', recomecar(t, relerT), 's') : ''}</div>`, `decide ${parada || semClaude ? 'laranja' : ''}`);
  } else {
    const pausa = lista(t.runs).at(-1)?.paused;
    const razao = parou ? lista(t.runs).at(-1)?.error || lista(t.updates).map((u) => u.note || u.bodyMarkdown).filter(Boolean).at(-1) || '' : '';
    corpo = cartao(`<h2>${t.status === 'completed' ? 'Está feita' : parou ? 'Parou a meio' : 'Ainda não começou'}</h2><p>${t.status === 'completed' ? '' : estado(e.label)}${razao ? ` ${h(razao)}` : e.next ? ` ${h(e.next)}` : ''}</p>${t.change?.status === 'rejected' && t.change.reason ? `<p class="m">Rejeitou a tentativa anterior: ${h(t.change.reason)} A IA recebe esta razão.</p>` : ''}${pedido}<div class="fila">${t.status === 'completed' ? bt('Reabrir', passar('ready'), 's') : `${pausa ? bt('Continuar', comecarIA(t, relerT, 'A continuar de onde parou.'), 'p') : bt(parou ? 'Começar outra vez' : 'Começar com a IA', enviarIA(t, relerT), 'p')}${t.change ? '' : bt('Marcar como feita', passar('completed'), 's')}`}${bt('Editar', editar, 's')}</div>`, `decide ${t.status === 'completed' ? 'verde' : parou ? 'laranja' : ''}`);
  }
  const hist = lista(t.updates).filter((u) => u.note || u.message || u.text || u.bodyMarkdown).slice(-12).reverse();
  const lado = !aRever && !(t.canvasBox || t.status === 'completed') ? cartao(porqueExiste(t, true), 'junto') : '';
  return `<div class="fila entre">${passosMudanca(aRever ? 'Rever' : aConstruir || pergunta ? 'Construir' : t.status === 'completed' ? '' : 'Pedir')}${bt('Voltar a Trabalho', () => ir({ tarefa: '' }))}</div>` + cartaoResultado(t, relerT) + (lado ? `<div class="duas-tf"><div>${corpo}</div><div>${lado}</div></div>` : corpo)
    + cartao(`${ligacoesTarefa(t)}${maisDaTarefa(t, relerT)}${hist.length ? `<details><summary>O que já aconteceu</summary>${hist.map((u) => `<p class="m">${h(quando(u.createdAt))}: ${h(u.note || u.message || u.text || u.bodyMarkdown)}</p>`).join('')}</details>` : ''}`);
}

/** A revisão: à esquerda o que se decide, à direita o que se lê, por ordem: regras, escolhas, ficheiros. */
function reverMudanca(t, rv, relerT) {
  const maus = lista(rv.checks?.results).filter((x) => x.level === 'error');
  const testes = lista(rv.tests).map((x) => (typeof x === 'string' ? [x, ''] : [x.name || x.title || x.command, x.result || x.status || '']));
  const comoSe = (String(t.descriptionMarkdown || '').split(/Como experimentar:?/i)[1] || '').split(/\n\s*\n/)[0].trim();
  const experimenta = (String(t.descriptionMarkdown || '').split(/Pronto quando:?/i)[1] || '').split(/\n\s*\n(?=[A-ZÁÉÍÓÚ])/)[0].split('\n').map((x) => x.replace(/^[-*\s]+/, '').trim()).filter(Boolean);
  const juntar = () => janela('Juntar ao projecto?', [], () => juntarMudanca(t, relerT), { botao: 'Juntar', texto: 'A mudança entra no ramo principal do repositório. Não publica nada: isso faz-se em Publicar.' });
  const naoPercebi = async () => {
    avisar('A IA está a ler a mudança…');
    const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'explicar', nome: t.title, texto: rv.files.map((f) => `${f.path}\n${f.diff || ''}`).join('\n\n').slice(0, 13000) } });
    S.explica = { id: t.id, ...r };
    desenhar();
  };
  const x = S.explica?.id === t.id ? S.explica : null;
  // Por esta ordem: as regras, o que a IA escolheu sozinha, e só depois os ficheiros.
  const regras = lista(N().regrasTodas);
  const escolhas = lista(t.updates).filter((u) => u.decision?.proposal && !u.decision.gateOverride);
  const porDecidir = escolhas.filter((u) => u.decision.status === 'proposed');
  const porLer = porDecidir.length;
  const partes = N().blocos.filter((b) => b.ficheiros.length);
  const daParte = (p) => partes.filter((b) => b.ficheiros.some((y) => p === y || p.startsWith(`${y.replace(/\/$/, '')}/`))).sort((a, b) => Math.max(...b.ficheiros.map((y) => y.length)) - Math.max(...a.ficheiros.map((y) => y.length)))[0]?.nome;
  const mexeu = [...new Set(rv.files.map((y) => daParte(y.path)).filter(Boolean))];
  const pediu = (String(t.descriptionMarkdown || '').match(/Onde pode mexer: (.+)/) || [])[1] || '';
  const aMais = pediu ? mexeu.filter((n) => !pediu.includes(n)) : [];
  const presa = lista(rv.blocks).filter((b) => b.kind !== 'fechada').length > 0;
  const ordem = cartao(`<h3>O que ver, por esta ordem</h3><div class="w ordem-rever">
<details open><summary>1. As regras <span class="e ${maus.length ? 'av' : testes.length ? 'ok' : ''}">${!regras.length ? 'Ainda não há' : maus.length ? 'Há verificações a falhar' : testes.length ? 'A IA diz que os testes passam' : 'Sem testes'}</span></summary>${regras.length ? `${regras.map((r) => `<p>${h(r.texto)}</p>`).join('')}<p class="m">Experimente partir uma. Se conseguir, peça outra mudança.</p>` : `<p>${elo('Escrever a primeira regra do negócio', () => ir({ pag: 'Canvas', vista: 'quadro', cq: 'regras' }))}</p>`}</details>
<details><summary>2. As escolhas da IA <span class="e ${porLer ? 'av' : ''}">${porLer ? `${porLer} para ler` : escolhas.length ? 'Lidas' : 'Nenhuma'}</span></summary>${porLer ? '<p class="m">Estão no cartão da decisão, com os botões.</p>' : ''}${escolhas.filter((u) => !porDecidir.includes(u)).map((u) => caixaDecisao(t, u, relerT)).join('') || (porLer ? '' : '<p class="m">Não escolheu nada sozinha, ou não o disse.</p>')}</details>
<details><summary>3. Os ficheiros <span class="e ${aMais.length ? 'av' : ''}">${conta(rv.files.length, 'mudou', 'mudaram')}</span></summary>${mexeu.length ? `<p>Mexeu em: ${h(mexeu.join(', '))}.${aMais.length ? ` <b>Não pediu para mexer em ${h(aMais.join(', '))}.</b>` : ''}</p>` : ''}${rv.files.map((f) => `<details class="dentro1"><summary>${h(f.path)}, ${h(f.status)}</summary>${deUnificado(f.diff)}</details>`).join('')}${testes.map(([a, b]) => `<div class="r"><span>${h(a)}</span><span class="lado m">${h(b)}</span></div>`).join('')}${lista(t.change.rounds).length > 1 ? `<div class="fila">${bt('Comparar com a versão anterior', () => compararRondas(t))}</div>` : ''}</details></div>${pergunto('tocou') ? `<p class="m">${h(pergunta1('tocou'))} ${pq('tocou')}</p>` : ''}
${x ? `<div class="caixa"><p>${h(x.ideia)}</p>${x.exemplo ? `<p>${h(x.exemplo)}</p>` : ''}${x.cuidado ? `<p><b>Cuidado.</b> ${h(x.cuidado)}</p>` : ''}</div>` : ''}<div class="fila">${presa ? bt('Abrir e experimentar', verAplicacao(t, comoSe), 's') : ''}${bt('Não percebi, explique', naoPercebi, 's')}${bt('Rejeitar esta mudança', () => janela('Rejeitar esta mudança', [{ id: 'reason', nome: 'Porquê?', tipo: 'texto', obrigatorio: true, ajuda: 'Fica na tarefa, para a próxima tentativa.' }], async (v) => { await api(`${W(t)}/change/reject`, { method: 'POST', body: v }); await relerT(); }, { botao: 'Rejeitar', perigo: true }), 'k perigo')}</div>`);
  const pronta = () => cartao(`<h2>Está pronta a juntar</h2><p>${conta(rv.files.length, 'ficheiro mudou', 'ficheiros mudaram')}. As verificações passaram${testes.length ? `, e a IA diz que ${testes.length === 1 ? 'o teste passou' : `os ${testes.length} testes passaram`}` : ''}.</p>${experimenta.length ? `<div class="w"><p><b>Antes de juntar, confirme:</b></p>${filas(experimenta.map(h))}</div>` : ''}${comoSe ? `<p><b>Como experimentar:</b> ${h(comoSe)}</p>` : ''}<p class="m">Juntar põe a mudança no projecto. Quem já usa só a vê depois de publicar.</p><div class="fila">${bt('Está bem, juntar', juntar, 'p')}${bt('Abrir e experimentar', verAplicacao(t, comoSe), 's')}${bt('Pedir outra mudança', pedirOutra(t, relerT), 's')}</div>`, 'decide verde');
  return `<div class="duas-tf"><div>${presa ? cartaoPresa(t, rv, porDecidir, relerT) : pronta()}</div><div>${ordem}${t.canvasBox ? '' : cartao(porqueExiste(t, true), 'junto')}</div></div>`;
}
