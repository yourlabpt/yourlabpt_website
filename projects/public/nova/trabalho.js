/**
 * Trabalho: o que há para fazer, com um próximo passo, e a página de uma mudança.
 *
 * Duas regras. Cada tarefa diz numa frase em que ponto está, e tem um só botão para a fazer andar.
 * E nada acaba num beco: o que prende uma mudança vem do servidor já com quem o resolve
 * (lib/change-blocks.js), e a página põe o botão ao lado.
 */

// ---- em que ponto está cada tarefa -----------------------------------------------------
/** As revisões das mudanças abertas, lidas uma vez por versão: o cartão diz se se pode juntar. */
const TR = { lidas: {}, aLer: false, textos: {}, conteudo: {} };
const versaoDe = (t) => [t.change?.headSha, t.change?.round, t.change?.updatedAt, t.updatedAt].join('|');
/** O que os ficheiros da mudança dizem agora. O que a pessoa viu vale para isto, e não para o que vier depois. */
const conteudoDe = (t) => TR.conteudo[t.id] || versaoDe(t);
const guardarRevisao = (t, m) => { TR.conteudo[t.id] = m.versao; TR.lidas[t.id] = { versao: versaoDe(t), pode: m.gate.canMerge, presos: lista(m.blocks), soTextos: lista(m.files).length > 0 && m.files.every((f) => f.texto) }; };
const revisaoDe = (t) => (TR.lidas[t.id]?.versao === versaoDe(t) ? TR.lidas[t.id] : null);
/** Lê o que falta, três de cada vez, e volta a desenhar no fim. Uma que falhe não pára as outras. */
async function lerRevisoes(l) {
  const faltam = l.filter((t) => t.status === 'waiting_review' && t.change?.status === 'open' && !revisaoDe(t)).slice(0, 8);
  if (!faltam.length || TR.aLer) return;
  TR.aLer = true;
  const { pid } = S;
  // Em Hoje mostra-se o que a primeira promete: o texto do pedido não vem na lista.
  if (S.pag === 'Hoje' && !TR.textos[faltam[0].id]) TR.textos[faltam[0].id] = await api(T(faltam[0])).then((r) => (r.workItem || r.task || r).descriptionMarkdown || '').catch(() => '');
  const fila = [...faltam];
  await Promise.all([0, 1, 2].map(async () => {
    for (let t = fila.shift(); t && pid === S.pid; t = fila.shift()) {
      try { guardarRevisao(t, await api(`${W(t)}/change`)); } catch { TR.lidas[t.id] = { versao: versaoDe(t), pode: false, presos: [], falhou: true }; }
    }
  }));
  TR.aLer = false;
  if (pid === S.pid && ['Trabalho', 'Hoje'].includes(S.pag) && !S.tarefa && !S.ecra && !aEscrever()) desenhar();
}
/** Uma tarefa que espera por uma pessoa: a frase, o botão, e se está presa. */
function esperaDe(t) {
  if (t.status === 'waiting_input') { const q = TaskState.openQuestion(t); return { frase: q?.question ? `A IA pergunta: ${curto(PerguntaIA.separar(q.question).pergunta, 150)}` : 'A IA precisa de uma resposta sua.', botao: 'Responder' }; }
  if (t.status === 'waiting_review' && t.change?.status === 'open') {
    const r = revisaoDe(t);
    if (!r) return { frase: 'A IA acabou. A ver se já se pode juntar…', botao: 'Rever' };
    if (r.falhou) return { frase: 'A IA acabou, mas não consegui ler a mudança.', botao: 'Ver porquê', presa: true };
    if (!r.presos.length && r.soTextos) return { frase: 'Está pronta. Só muda textos: leia-os, e diga se é isto.', botao: 'Ler' };
    if (!r.presos.length) return { frase: 'Está pronta. Abra a aplicação, experimente, e diga se é isto.', botao: 'Experimentar' };
    if (r.presos.every((b) => b.kind === 'decisoes')) return { frase: `Está feita. Antes de juntar, a IA quer saber ${r.presos[0].title.startsWith('Uma') ? 'se uma escolha serve' : 'se umas escolhas servem'}.`, botao: 'Ver e experimentar' };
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
  if (voce[0]) { const t = voce[0]; const e = esperaDe(t); return cartao(`<p class="m">O próximo passo é seu</p><h2>${h(curto(t.title, 140))}</h2><p>${h(e.frase)}</p><div class="fila">${bt(e.botao, () => abrirTrabalho(t), 'p')}${outra()}</div>`, `passo ${e.presa ? 'laranja' : 'foco'}`); }
  if (ai.length) return cartao(`<h2>A IA está a trabalhar. Não precisa de fazer nada.</h2><p>Pode sair desta página. Quando acabar, ou se tiver uma dúvida, aparece aqui e em Hoje.</p><div class="fila">${bt('Ver o que está a fazer', () => abrirTrabalho(ai[0]), 's')}${outra()}</div>`, 'passo');
  const t = todo.find((x) => !x.canvasBox && x.status !== 'in_progress');
  if (t) return cartao(`<p class="m">Nada à sua espera. A seguir, por esta ordem</p><h2>${h(curto(t.title, 140))}</h2><p>${N().servem?.[t.id] ? `Serve: ${h(curto(N().servem[t.id], 160))}` : 'A IA faz numa cópia à parte, e nada muda até você ver e juntar.'}</p><div class="fila">${bt('Começar com a IA', comecar1(t), 'p')}${outra()}</div>`, 'passo foco');
  return cartao(`<h2>O que quer mudar no projecto?</h2><p>Escreva numa frase. A IA faz numa cópia à parte, e nada muda até você ver e juntar.</p><div class="fila">${outra('p')}</div>`, 'passo foco');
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
  const emCima = emPecas ? '' : de.you[0]?.id || (!de.ai.length && de.todo.find((x) => !x.canvasBox && x.status !== 'in_progress')?.id) || '';
  const resto = Object.fromEntries(FAIXAS.map(([k]) => [k, de[k].filter((t) => t.id !== emCima)]));
  // Só aparece uma coluna com alguma coisa dentro: três títulos vazios só fazem dúvidas.
  const cheias = FAIXAS.filter(([k]) => resto[k].length);
  const guardar = cartao(`${perguntaSemana()}<h3>Guardar uma ideia para depois</h3><form data-f="tarefa" class="tf-nova"><input class="i" name="titulo" autocomplete="off" aria-label="A ideia" placeholder="Exemplo: enviar o resumo do dia à dona" required /><button class="s" type="submit">Guardar</button></form>${regras.length ? `<p class="m">Em tudo o que fizer, a IA tem de respeitar ${elo(conta(regras.length, 'regra do negócio', 'regras do negócio'), () => ir({ pag: 'Canvas', vista: 'quadro', cq: 'regras' }))}</p>` : ''}`, 'junto');
  // Uma escolha por fazer pára o trabalho tanto como uma revisão: conta, e diz-se aqui.
  const decidir1 = porLer('decisoes') ? [] : decisoesAEspera();
  const outras = decidir1.length ? cartao(`${linhaSimples(`<b>${conta(decidir1.length, 'escolha espera', 'escolhas esperam')} por si</b>`, 'Decidir', () => ir({ pag: 'Decisões', vista: 'guiado' }), fraseInteira(decidir1[0].titulo, 120), 'e av')}`, 'junto') : '';
  return falta('tarefas', 'as tarefas') + (emPecas || (S.d.tarefas ? proximoPasso(de.you, de.ai, de.todo) : '')) + outras + (cheias.length ? `<div class="faixas n${cheias.length}">${cheias.map(([k, nome]) => {
    const l = resto[k];
    return `<section aria-label="${nome}"><h3>${emPecas && k === 'todo' ? 'Ideias guardadas' : nome} <small>${l.length}</small></h3>${l.slice(0, cabem).map((t) => cartaoTarefa(t, k)).join('')}${l.length > cabem ? elo(`Ver todas, ${l.length}`, () => verTudo(k === 'ai' ? 'IA a trabalhar' : 'Tarefas')) : ''}</section>`;
  }).join('')}</div>` : '') + (S.d.tarefas ? guardar : '') + (feitas || deModelo().length ? cartao(`${feitas ? linhaSimples('<b>Feitas</b>', feitas, () => verTudo('Feitas')) : ''}${deModelo().length ? linhaSimples('<b>Tarefas de modelo</b>', deModelo().length, () => verTudo('Tarefas'), 'Uma fase inteira cada uma. Não se constroem: trocam-se por peças.') : ''}`, 'junto') : '');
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
const pedirOutra = (t, relerT, nota = '') => () => janela('Como quer que fique?', [{ id: 'note', nome: 'O que viu, e o que quer ver em vez disso', tipo: 'texto', valor: nota, obrigatorio: true, ajuda: 'Exemplo: os números aparecem com ponto. Quero vírgula, e duas casas.' }], async (v) => { const r = await api(`${W(t)}/change/revise`, { method: 'POST', body: v }); await relerT(); if (!r.run && S.user.role === 'super_admin') await comecarIA(t, relerT)(); else avisar('A IA vai fazer assim. Volta para aqui quando acabar.'); }, { botao: 'Enviar à IA', rascunho: `outra:${t.id}`, texto: 'A IA muda esta mesma peça. O que já estava bem fica.' });
/** Sai do projecto, e não se volta a fazer: o contrário de pedir de outra maneira. */
const largarPeca = (t) => () => janela('Não quer esta peça?', [{ id: 'reason', nome: 'Porquê?', tipo: 'texto', linhas: 2, padrao: '', ajuda: 'Pode deixar vazio. A IA lê a razão, para não a propor outra vez.' }], async (v) => { await api(`${W(t)}/largar`, { method: 'POST', body: v }); esquecer('tarefas', 'nova', 'decisoes'); Object.assign(S.d, { aberta: null, mudanca: null }); await ler('nova', 'tarefas'); await ir({ pag: 'Trabalho', tarefa: '' }); avisar('Saiu do projecto.'); }, { botao: 'Tirar do projecto', perigo: true, texto: 'O que a IA escreveu para ela deita-se fora, e a IA não a volta a fazer. As outras peças continuam.' });
const lerDeNovo = (t, relerT) => async () => { delete TR.lidas[t.id]; await relerT(); };
async function juntarMudanca(t, relerT) {
  const d = document.getElementById('janela');
  let r;
  try { r = await api(`${W(t)}/change/merge`, { method: 'POST', body: { versao: TR.conteudo[t.id] || '' } }); } catch (e) {
    // Não se juntou: a página passa a dizer porquê, com o que fazer. Não fica um erro numa janela.
    if (!e.dados?.review) throw e;
    d.close();
    S.d.mudanca = { id: t.id, ...e.dados.review };
    if (S.d.aberta?.id === t.id) S.d.aberta.change = e.dados.review.change;
    esquecer('tarefas');
    avisar(e.dados.outraVersao ? e.message : 'Não se juntou. Veja o que a prende, e como se resolve.', null, true);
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
/** Uma escolha que é de uma pessoa: em palavras simples, porque se pergunta, e o que se faz se não servir. */
const decidirEscolha = (t, ids, corpo) => api(`${W(t)}/escolhas`, { method: 'POST', body: { ids, ...corpo } });
const caixaDecisao = (t, u, relerT) => {
  const d = u.decision;
  const aberta = d.status === 'proposed';
  const porque = S.d.mudanca?.decisions?.porque?.[u.id];
  const nao = () => janela('O que quer em vez disso?', [{ id: 'motivo', nome: d.simples || d.proposal, tipo: 'texto', obrigatorio: true, ajuda: 'A IA muda a peça com isto. Só depois se pode juntar.' }], async (v) => { await decidirEscolha(t, [u.id], { accepted: false, motivo: v.motivo }); await relerT(); avisar('A IA vai fazer de outra maneira.'); }, { botao: 'Enviar à IA', rascunho: `escolha:${u.id}` });
  return `<div class="caixa">${aberta && porque ? `<p class="m">${h(porque)}</p>` : ''}<p><b>${h(d.simples || d.proposal)}</b></p>${d.simples ? `<details class="dentro1"><summary>Como a IA o diz</summary><p class="m">${h(d.proposal)} ${h(d.rationale)}</p></details>` : d.rationale ? `<p class="m">${h(d.rationale)}</p>` : ''}${aberta ? `<div class="fila junta">${bt('Pode ser assim', async () => { await decidirEscolha(t, [u.id], { accepted: true }); await relerT(); })}${bt('Quero de outra maneira', nao)}</div>` : `<p class="m">${d.status === 'accepted' ? 'Aceite.' : `Não quis assim.${d.motivo ? ` Pediu: ${h(d.motivo)}` : ''}`}</p>`}</div>`;
};
const QUEM = { ia: ['A IA resolve', ''], pessoa: ['Precisa de si', 'av'], definicoes: ['Precisa de si', 'av'], tentar: ['Tente outra vez', ''], esperar: ['É só esperar', ''], fechar: ['Falta fechar', ''] };
/** Uma coisa que prende a mudança: o que é, porquê, e o que se faz com ela aqui mesmo. */
function linhaPresa(b, t, porLer, relerT) {
  const fora = b.url && /^https?:/.test(b.url) ? `<a class="elo" href="${h(b.url)}" target="_blank" rel="noopener">Ver no repositório</a>` : '';
  const accoes1 = {
    decisoes: `${porLer.map((u) => caixaDecisao(t, u, relerT)).join('')}${porLer.length > 1 ? bt('Podem ser todas assim', async () => { await decidirEscolha(t, porLer.map((u) => u.id), { accepted: true }); await relerT(); }, 's') : ''}`,
    vazia: `<div class="fila junta">${bt('Está feito, fechar a tarefa', fecharTarefa(t), 's')}${bt('Pedir outra mudança', pedirOutra(t, relerT), 's')}</div>`,
    'ci-corre': `<div class="fila junta">${bt('Ver outra vez', lerDeNovo(t, relerT), 's')}</div>`,
  }[b.kind] || (b.who === 'definicoes' ? `<div class="fila junta">${bt('Abrir Definições', () => ir({ pag: 'Definições', tab: 'Projecto', tarefa: '' }), 's')}</div>` : '');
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
  // Só faltam escolhas: não está presa, está à espera de uma resposta.
  if (presos.every((b) => b.kind === 'decisoes')) return cartao(`<h2>${presos[0].title.startsWith('Uma') ? 'Uma escolha é sua' : 'Umas escolhas são suas'}</h2>${linhaPresa(presos[0], t, porLer, relerT).replace(/^<li>[\s\S]*?<\/p>/, '').replace(/<\/li>$/, '')}`, 'decide foco');
  const resolver = (cls) => bt(daIa.length > 1 ? `Resolver as ${daIa.length} com a IA` : 'Resolver com a IA', () => pedirDesbloqueio(t, relerT), cls);
  const principal = fechar ? bt('Fechar a tarefa', () => juntarMudanca(t, relerT), 'p') : daIa.length ? resolver('p') : podeTentar ? `${bt('Tentar juntar outra vez', () => juntarMudanca(t, relerT), 'p')}${talvez ? resolver('s') : ''}` : '';
  return cartao(`<h2>${fechar ? 'Já está no projecto' : podeTentar ? 'Não se juntou' : 'Ainda falta uma coisa para juntar'}</h2><ol class="presos">${presos.map((b) => linhaPresa(b, t, porLer, relerT)).join('')}</ol>
${vezes > 1 && daIa.length ? `<p>A IA já tentou ${vezes} vezes. Se voltar a ficar presa, o mais rápido é começar de novo, a partir do projecto como está hoje.</p>` : ''}
${daIa.length ? '<p class="m">A IA trabalha nesta mesma mudança, à parte do projecto. No fim volta para aqui, e é você quem junta.</p>' : ''}
<div class="fila">${principal}${daIa.length ? bt('Resolver, e dizer como', () => janela('Como quer que se resolva?', [{ id: 'note', nome: 'O que a IA deve ter em conta', tipo: 'texto', obrigatorio: true, ajuda: 'Junta-se ao pedido que a plataforma já escreveu.' }], (v) => pedirDesbloqueio(t, relerT, v.note), { botao: 'Enviar à IA' }), 's') : ''}${vezes > 1 && daIa.length ? bt('Começar de novo', recomecar(t, relerT), 's') : ''}</div>
${fechar ? '' : `<details><summary>Outras saídas</summary>${rv.ask ? `<details class="dentro1"><summary>Ler o que a IA vai receber</summary><p class="dito">${h(rv.ask)}</p>${bt('Copiar, para usar noutra IA', () => copiar(rv.ask, 'Copiado.'))}</details>` : ''}<div class="fila">${podeTentar && daIa.length ? bt('Tentar juntar outra vez', () => juntarMudanca(t, relerT), 's') : ''}${bt('Ver outra vez se já dá', lerDeNovo(t, relerT), 's')}${vezes > 1 && daIa.length ? '' : bt('Começar de novo', recomecar(t, relerT), 's')}</div></details>`}`, `decide ${fechar ? 'verde' : 'laranja'}`);
}

/** O que a IA já fez, onde está agora, e o que falta até voltar para si. */
function passosDaIA(run) {
  const l = lista(run.progress);
  const uma = (nome, texto1, cls, em = '') => `<li class="${cls}"><span class="m">${nome}</span><span>${h(texto1)}${em ? `<br><span class="m">${quandoHora(em)}</span>` : ''}</span></li>`;
  const diz = (x) => [maiuscula(x.step), x.note].filter(Boolean).join(': ');
  return `<ol class="passos-ia">${l.slice(-5, -1).map((x) => uma('Já fez', diz(x), 'ja', x.at)).join('')}${uma('Agora', l.length ? diz(l.at(-1)) : 'A ler o pedido, as regras e o desenho', 'agora', l.at(-1)?.at || run.startedAt)}${uma('A seguir', 'Experimenta, escreve o que mudou, e volta para si', 'depois')}</ol>`;
}
/** Uma tarefa aberta, no passo em que está. */
function paginaTarefa() {
  const t = S.d.aberta?.id === S.tarefa ? S.d.aberta : null;
  if (!t) return cartao(`<p>${S.d.aberta?.erro ? h(S.d.aberta.erro) : 'A abrir a tarefa…'}</p>`);
  const e = estadoTarefa(t);
  const rv = S.d.mudanca?.id === t.id ? S.d.mudanca : null;
  if (rv) guardarRevisao(t, rv);
  const run = TaskState.activeRun(t);
  const relerT = async () => { esquecer('tarefas', 'decisoes'); await relerAberta({ novo: true }); await carregar(); };
  const post = (c, body, aviso) => async () => { await api(`${W(t)}${c}`, { method: 'POST', body }); avisar(aviso); await relerT(); };
  const campos = [{ id: 'title', nome: 'O que quer?', padrao: 'tarefa', valor: t.title, obrigatorio: true }, { id: 'descriptionMarkdown', nome: 'Como se sabe que está pronto?', tipo: 'texto', linhas: 8, valor: t.descriptionMarkdown, obrigatorio: true }, { id: 'complexity', nome: 'Tamanho', tipo: 'escolha', valor: t.complexity, opcoes: TAMANHO }];
  const editar = () => janela('Mudar a tarefa', campos, async (v) => { await api(T(t), { method: 'PATCH', body: v }); await relerT(); });
  const passar = (status) => async () => { await api(T(t), { method: 'PATCH', body: { status } }); await relerT(); };
  const pergunta = lista(t.questions).find((q) => q.question && !q.answer);
  const aRever = t.change?.status === 'open' && !t.forClaude;
  const aConstruir = !aRever && !pergunta && (run || t.forClaude);
  const parou = ['failed', 'blocked'].includes(t.status);
  const pedido = `<details ${aRever || aConstruir ? '' : 'open'}><summary>O pedido</summary>${/^## /.test(t.descriptionMarkdown || '') ? `<div class="cg-texto">${textoCod(t.descriptionMarkdown)}</div>` : `<p class="dito">${h(t.descriptionMarkdown)}</p>`}</details>`;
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
    corpo = cartao(`<h2>${semClaude ? 'Falta ligar o Claude a este projecto' : parada ? (t.status === 'failed' ? 'Parou a meio' : h(e.label)) : run ? 'A IA está a trabalhar. Pode sair.' : 'Está na fila. Falta começar.'}</h2><p>${semClaude ? 'O pedido está guardado e pronto. Assim que o Claude estiver ligado, comece-o aqui.' : parada ? h(razao) : run ? 'Trabalha à parte: nada muda para quem já usa. Se tiver uma dúvida, aparece em Hoje.' : h(e.next)}</p>${run && !parada ? passosDaIA(run) : ''}${sessao}${pediu1 ? `<details ${pediu1.length < 300 ? 'open' : ''}><summary>O que lhe pediu nesta volta</summary><p class="dito">${h(pediu1)}</p></details>` : ''}${pedido}<div class="fila">${run && !parada ? bt('Dizer uma coisa à IA', () => janela('O que quer que a IA saiba?', [{ id: 'bodyMarkdown', nome: 'Numa ou duas frases', tipo: 'texto', linhas: 3, padrao: '', obrigatorio: true }], async (v) => { await api(`${T(t)}/updates`, { method: 'POST', body: v }); avisar('Fica escrito na tarefa. A IA lê-o na próxima vez que a abrir.'); await relerT(); }, { botao: 'Deixar escrito', texto: 'Se for urgente, pare e peça de outra maneira.' }), 's') + bt('Voltar à lista', () => ir({ pag: 'Trabalho', tarefa: '' }), 's') : andar}${run?.mode === 'local' && !parada ? bt('Pausar', post('/claude/pause', {}, 'Em pausa. O que estava feito fica guardado.'), 's') : ''}${bt(pediu1 ? 'Cancelar este pedido' : 'Tirar da fila', async () => { await api(`${W(t)}/claude`, { method: 'DELETE' }); await relerT(); }, 's')}${parada && t.change?.status === 'open' ? bt('Começar de novo', recomecar(t, relerT), 's') : ''}</div>`, `decide ${parada || semClaude ? 'laranja' : ''}`);
  } else {
    const pausa = lista(t.runs).at(-1)?.paused;
    const razao = parou ? lista(t.runs).at(-1)?.error || lista(t.updates).map((u) => u.note || u.bodyMarkdown).filter(Boolean).at(-1) || '' : '';
    corpo = cartao(`<h2>${t.status === 'completed' ? 'Está feita' : parou ? 'Parou a meio' : 'Ainda não começou'}</h2><p>${t.status === 'completed' ? '' : estado(e.label)}${razao ? ` ${h(razao)}` : e.next ? ` ${h(e.next)}` : ''}</p>${t.change?.status === 'rejected' && t.change.reason ? `<p class="m">Rejeitou a tentativa anterior: ${h(t.change.reason)} A IA recebe esta razão.</p>` : ''}${pedido}<div class="fila">${t.status === 'completed' ? bt('Reabrir', passar('ready'), 's') : `${pausa ? bt('Continuar', comecarIA(t, relerT, 'A continuar de onde parou.'), 'p') : bt(parou ? 'Começar outra vez' : 'Começar com a IA', enviarIA(t, relerT), 'p')}${t.change ? '' : bt('Marcar como feita', passar('completed'), 's')}`}${bt('Editar', editar, 's')}${t.status === 'completed' ? '' : bt('Não quero esta peça', largarPeca(t), 'k perigo')}</div>`, `decide ${t.status === 'completed' ? 'verde' : parou ? 'laranja' : ''}`);
  }
  const hist = lista(t.updates).filter((u) => u.note || u.message || u.text || u.bodyMarkdown).slice(-12).reverse();
  const lado = !aRever && !(t.canvasBox || t.status === 'completed') ? cartao(porqueExiste(t, true), 'junto') : '';
  return `<div class="fila entre">${passosMudanca(aRever ? 'Rever' : aConstruir || pergunta ? 'Construir' : t.status === 'completed' ? '' : 'Pedir')}${bt('Voltar a Trabalho', () => ir({ tarefa: '' }))}</div>` + cartaoResultado(t, relerT) + (lado ? `<div class="duas-tf"><div>${corpo}</div><div>${lado}</div></div>` : corpo)
    + cartaoFio(`tarefa:${t.id}`, { junto: true })
    + cartao(`${ligacoesTarefa(t)}${maisDaTarefa(t, relerT)}${hist.length ? `<details><summary>O que já aconteceu</summary>${hist.map((u) => `<p class="m">${h(quando(u.createdAt))}: ${h(u.note || u.message || u.text || u.bodyMarkdown)}</p>`).join('')}</details>` : ''}`);
}
