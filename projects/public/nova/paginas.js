/**
 * Nova plataforma, as onze páginas. Cada uma diz o porquê, o que precisa de ler, o que
 * mostra em «Guiado» (uma coisa de cada vez) e o que mostra em «Tudo» (os separadores).
 * O que cada botão faz está em funcoes.js, ficheiros.js e definicoes.js.
 */
/* eslint-disable no-unused-vars, no-undef */
const ALVO = 60; // linhas de uma vez: o resto procura-se
const conta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const falta = (fonte, nome) => (falhou(fonte) ? cartao(`<h3>Não consegui ler ${h(nome)}</h3><p>${h(falhou(fonte))}</p>${bt('Tentar de novo', async () => { esquecer(fonte); await carregar(); }, 's')}`, 'laranja') : '');
const lixoDe = (tipo, id) => ac('Apagar', () => mudar('apagar', { tipo, id }));
const comTexto = (texto, topo, corpo) => cartao(`<p>${h(texto)}</p>${topo.filter(Boolean).length ? `<div class="fila">${topo.filter(Boolean).map((a, i) => bt(a.nome, a.fn, i ? 's' : 'p')).join('')}</div>` : ''}${corpo}`);

// ---- o que está à espera de uma pessoa -------------------------------------------------
const tarefas = () => lista(S.d.tarefas).filter((t) => aqui(subDe(t.id)));
const tarefasDe = (...estados) => tarefas().filter((t) => estados.includes(t.status));
const pendentes = () => lista(S.d.decisoes?.adrs).filter((a) => a.status === 'proposed');
const propostas = () => lista(S.d.decisoes?.entries).filter((e) => e.status === 'proposed' && e.source !== 'phase' && e.updateId);
const revisoes = (pagina) => N().revisoes.filter((r) => (!pagina || r.pagina === pagina) && aqui(r.sub));
const canvasDe = (sub) => N().canvas[sub] || { emUso: null, rascunho: null, anteriores: [] };
const perguntas = () => (S.sub ? N().perguntas.sub : N().perguntas.projecto);
const respostas = () => (canvasDe(S.sub).rascunho || canvasDe(S.sub).emUso)?.respostas || {};
const porResponder = () => perguntas().filter((q) => !respostas()[q.id]?.texto);
const cicloAgora = () => N().ciclos.find((c) => c.estado === 'em_curso');

/** O que pede uma pessoa, do mais preso ao menos preso. */
function aEspera() {
  const l = [];
  const hoje = new Date().toISOString().slice(0, 10);
  const quer = (tipo) => !lista(N().avisos).includes(tipo);
  if (quer('rever')) for (const t of tarefasDe('waiting_review')) l.push({ id: `e:${t.id}`, nome: `Rever: ${t.title}`, desc: 'A mudança está pronta. Nada entra sem a sua aprovação.', estado: 'Para rever', sub: subDe(t.id), fazer: () => ir({ pag: 'Trabalho', tarefa: t.id, sub: S.sub }), botao: 'Rever a mudança' });
  if (quer('responder')) for (const t of tarefasDe('waiting_input')) l.push({ id: `e:${t.id}`, nome: `Responder: ${t.title}`, desc: 'A IA parou numa pergunta. A tarefa volta logo à fila.', estado: 'Falta responder', sub: subDe(t.id), fazer: () => ir({ pag: 'Trabalho', tarefa: t.id }), botao: 'Ver a pergunta' });
  if (quer('paradas')) for (const t of tarefasDe('failed', 'blocked')) l.push({ id: `e:${t.id}`, nome: `Desbloquear: ${t.title}`, desc: 'Parou e precisa de si.', estado: 'Parada', sub: subDe(t.id), fazer: () => ir({ pag: 'Trabalho', tarefa: t.id }), botao: 'Ver o que aconteceu' });
  if (!S.sub && quer('decidir')) {
    for (const a of pendentes()) l.push({ id: `e:${a.file}`, nome: `Decidir: ${a.title}`, desc: a.decision, estado: 'Falta decidir', fazer: () => ir({ pag: 'Decisões', vista: 'guiado' }), botao: 'Ver a decisão' });
    for (const a of propostas()) l.push({ id: `e:${a.updateId}`, nome: `Decidir: ${curto(a.proposal, 90)}`, desc: a.rationale || a.taskTitle || '', estado: 'Falta decidir', fazer: () => ir({ pag: 'Decisões', vista: 'guiado' }), botao: 'Ver a decisão' });
  }
  if (quer('revisoes')) for (const r of revisoes()) l.push({ id: `e:${r.id}`, nome: `${r.pagina}: ${r.texto}`, desc: r.porque, estado: 'Para rever', sub: r.sub, fazer: () => ir({ pag: r.pagina, sub: r.sub || S.sub }), botao: `Abrir ${r.pagina}`, extra: ac('Já revi, está certo', () => mudar('revisao_fechar', { id: r.id })) });
  if (quer('problemas')) for (const p of N().problemas.filter((x) => x.estado === 'aberto' && aqui(x.sub))) l.push({ id: `e:${p.id}`, nome: `Problema: ${p.titulo}`, desc: p.detalhe, estado: 'Aberto', sub: p.sub, fazer: () => ir({ pag: 'Observar', vista: 'guiado' }), botao: 'Ver o problema' });
  const falta1 = porResponder()[0];
  if (falta1 && quer('canvas')) l.push({ id: 'e:canvas', nome: `Canvas: ${falta1.pergunta}`, desc: `${conta(porResponder().length, 'pergunta', 'perguntas')} por responder.`, estado: 'Falta responder', fazer: () => ir({ pag: 'Canvas', vista: 'guiado' }), botao: 'Responder' });
  return l.filter((x) => !(N().adiamentos?.[x.id] > hoje));
}
const linhasEspera = (l) => linhas(l.map((x) => ({ ...x, accoes: [ac(x.botao, x.fazer), x.extra, ac('Adiar para amanhã', () => mudar('adiar_item', { id: x.id }))] })), 'Nada à sua espera.');

const novoSub = () => janela('Novo subprojecto', [
  { id: 'nome', nome: 'Nome', obrigatorio: true }, { id: 'frase', nome: 'O que faz, numa frase', obrigatorio: true },
  { id: 'pasta', nome: 'Pasta no repositório', ajuda: 'Pode deixar para depois. Exemplo: src/agenda' },
], (v) => mudar('sub_criar', v), { botao: 'Criar', texto: 'Um produto do mesmo projecto, com canvas, desenho e tarefas próprios. O que decidiu no projecto vale aqui também.' });
const editarSub = (s) => janela(s.nome, [{ id: 'nome', nome: 'Nome', valor: s.nome, obrigatorio: true }, { id: 'frase', nome: 'O que faz, numa frase', valor: s.frase }, { id: 'pasta', nome: 'Pasta no repositório', valor: s.pasta }], (v) => mudar('sub_editar', { id: s.id, ...v }));

// ---- canvas ----------------------------------------------------------------------------
const responder = (q, rascunho = null) => {
  const r = rascunho || respostas()[q.id] || {};
  janela(q.pergunta, [
    { id: 'texto', nome: 'A sua resposta', tipo: 'texto', valor: r.texto, obrigatorio: true, ajuda: `Exemplo: ${q.exemplo}` },
    { id: 'prova', nome: 'Isto está provado?', tipo: 'escolha', valor: r.prova || 'por_provar', opcoes: [['por_provar', 'Ainda não: é o que penso'], ['provado', 'Sim: alguém o disse'], ['caiu', 'Não: caiu quando perguntei']] },
    { id: 'quem', nome: 'Quem o disse, e o que disse', valor: r.quem, ajuda: 'Obrigatório se estiver provado.' },
  ], (v) => mudar('canvas_responder', { sub: S.sub, bloco: q.id, ...v }), { texto: rascunho?.nota ? rascunho.nota : canvasDe(S.sub).emUso && !canvasDe(S.sub).rascunho ? 'Cria um rascunho. A versão em uso não muda até o pôr em uso.' : '' });
};
const usarCanvas = () => (canvasDe(S.sub).emUso
  ? janela('Pôr esta versão em uso', [{ id: 'motivo', nome: 'Porque mudou?', obrigatorio: true }], (v) => mudar('canvas_usar', { sub: S.sub, motivo: v.motivo }), { botao: 'Pôr em uso', texto: 'As páginas que dependem do canvas ficam marcadas para rever. As tarefas já começadas acabam na versão antiga.' })
  : mudar('canvas_usar', { sub: S.sub }));
const PROVA = { provado: 'Provado', por_provar: 'Por provar', caiu: 'Caiu, a rever' };
const herdadas = () => (S.sub ? N().perguntas.projecto.filter((q) => (canvasDe('').emUso || canvasDe('').rascunho)?.respostas[q.id]?.texto) : []);

// ---- requisitos ------------------------------------------------------------------------
const requisitos = () => lista(S.d.projecto?.requirements).filter((r) => aqui(subDe(r.id)));
const APROVADO = new Set(['approved', 'planned', 'in_development', 'validated', 'delivered']);
/** O que a plataforma exige para aprovar um requisito: cinco respostas curtas. */
const PARTES = [['condition', 'Quando acontece?', 'Exemplo: um contacto escreve e ninguém responde'], ['shall', 'O que faz o sistema?', 'Exemplo: avisa o consultor no telemóvel'], ['measure', 'Quanto, ou em quanto tempo?', 'Exemplo: ao fim de duas horas'], ['rationale', 'Porque é preciso?', ''], ['verification', 'Como se testa?', 'Exemplo: escrever pelo chat e esperar pelo aviso']];
const faltamPartes = (r) => r.type === 'functional' && PARTES.some(([k]) => !r[k]);
const editarRequisito = (r, aprovar = false) => janela(aprovar ? 'Para aprovar, falta poder testá-lo' : r ? r.title : 'Novo requisito', [
  { id: 'title', nome: 'O que se consegue fazer', valor: r?.title, obrigatorio: true, ajuda: 'Comece por um verbo. Exemplo: marcar uma visita pelo chat' },
  ...(r ? [] : [{ id: 'type', nome: 'Tipo', tipo: 'escolha', opcoes: [['functional', 'O que o sistema faz'], ['non_functional', 'Como o faz: rapidez, segurança, custo'], ['stakeholder', 'O que uma pessoa precisa']] }]),
  ...PARTES.map(([id, nome, ajuda]) => ({ id, nome, ajuda, valor: r?.[id], obrigatorio: aprovar })),
  { id: 'priority', nome: 'Prioridade', tipo: 'escolha', valor: r?.priority || 'medium', opcoes: PRIORIDADE },
], async (v) => {
  const antes = new Set(doProjecto('requirements').map((x) => x.id));
  const x = await api(`${P()}/requirements${r ? `/${encodeURIComponent(r.id)}` : ''}`, { method: r ? 'PATCH' : 'POST', body: aprovar ? { ...v, status: 'approved' } : v });
  const novo = lista(x?.project?.requirements).find((y) => !antes.has(y.id));
  if (!r && S.sub && novo) await mudar('etiquetar', { ids: [novo.id], sub: S.sub }, { calado: true });
  esquecer('projecto');
  avisar(aprovar ? 'Aprovado.' : 'Guardado.');
  await carregar();
}, { botao: aprovar ? 'Aprovar' : 'Guardar', texto: r || aprovar ? '' : 'O que não souber pode ficar em branco. Só é preciso para aprovar.' });
const aprovarRequisito = (r) => (faltamPartes(r) ? editarRequisito(r, true) : pedir(`${P()}/requirements/${encodeURIComponent(r.id)}`, { method: 'PATCH', body: { status: 'approved' } }, 'Aprovado.', 'projecto'));
const textoRequisito = (r) => (PARTES.some(([k]) => r[k]) ? [r.condition && `Quando ${r.condition}`, r.shall, r.measure].filter(Boolean).join(', ') : r.description);
const linhaRequisito = (r) => ({
  id: r.id, nome: r.title, desc: textoRequisito(r) || 'Falta dizer como se sabe que funciona.', sub: subDe(r.id), estado: APROVADO.has(r.status) ? 'Aprovado' : r.source === 'openspec' ? 'No repositório' : 'Rascunho',
  accoes: r.source === 'openspec' ? [ac('Editar no repositório', () => editarNoRepo(r)), ac('Abrir o ficheiro', () => abrirFicheiro(ficheiroDe(r), r.capability)), porNumSub(r.id, r.title), tarefaDe(r)] : [
    ac('Editar', () => editarRequisito(r)),
    APROVADO.has(r.status) ? null : ac('Aprovar', () => aprovarRequisito(r)),
    tarefaDe(r), porNumSub(r.id, r.title), ...maisDoRequisito(r),
    lixoDe('requisito', r.id),
  ],
});
const tarefaDe = (r) => ac('Criar tarefa', async () => { const t = await criarTarefa({ titulo: r.title, texto: `${textoRequisito(r) || r.title}\n\nRequisito: ${r.id}`, sub: subDe(r.id) || S.sub }); ir({ pag: 'Trabalho', tarefa: t.id }); });
const filtro = (nome) => `<label class="campo">Procurar${''}<input class="i" type="search" data-m="q" value="${h(S.q || '')}" placeholder="${h(nome)}" /></label>`;
const passa = (...t) => !S.q || t.join(' ').toLowerCase().includes(S.q.toLowerCase());

// ---- decisões --------------------------------------------------------------------------
const decidirAdr = (a, accepted) => confirmar(accepted ? 'Aceitar esta decisão?' : 'Rejeitar esta decisão?', `${a.title}. Fica escrito no repositório, com o seu nome.`, () => pedir(`${Q()}/workspace/decisions/rule`, { method: 'POST', body: { path: a.file, accepted } }, accepted ? 'Aceite.' : 'Rejeitada.', 'decisoes', 'pasta'), accepted ? 'Aceitar' : 'Rejeitar');
const decidirProposta = (e, accepted) => pedir(`${P()}/work-items/${encodeURIComponent(e.workItemId)}/decisions/${encodeURIComponent(e.updateId)}`, { method: 'POST', body: { accepted } }, accepted ? 'Aceite.' : 'Rejeitada.', 'decisoes', 'tarefas');
const adiar = (titulo = '') => janela('Adiar com um sinal', [{ id: 'titulo', nome: 'Que decisão?', valor: titulo, obrigatorio: true }, { id: 'sinal', nome: 'O que tem de acontecer para voltar a isto?', obrigatorio: true, ajuda: 'Exemplo: quando houver mais do que um servidor' }], (v) => mudar('adiar', { ...v, sub: S.sub }), { botao: 'Adiar' });
const corpoAdr = (a) => `<div class="w" style="display:flex;flex-direction:column;gap:10px">${[['Contexto', a.context], ['Decisão', a.decision], ['O que custa', a.consequences]].filter(([, t]) => t).map(([n, t]) => `<p><b>${n}.</b> ${h(t)}</p>`).join('')}</div>`;

// ---- tarefas ---------------------------------------------------------------------------
const estadoTarefa = (t) => TaskState.stateOf(t);
const TAMANHO = [['low', 'Pequena'], ['medium', 'Média'], ['high', 'Grande']];
const novaTarefa = () => janela('Pedir uma mudança', [
  { id: 'titulo', nome: 'O que quer?', obrigatorio: true, ajuda: 'Exemplo: avisar o consultor ao fim de duas horas' },
  { id: 'texto', nome: 'Como se sabe que está pronto?', tipo: 'texto', obrigatorio: true, ajuda: 'O que se vê a funcionar, e o que não pode mudar.' },
  { id: 'tamanho', nome: 'Tamanho', tipo: 'escolha', valor: 'medium', opcoes: TAMANHO },
], async (v) => { const t = await criarTarefa(v); ir({ pag: 'Trabalho', tarefa: t.id }); }, { botao: 'Criar tarefa' });
const linhaTarefa = (t) => { const e = estadoTarefa(t); return { id: t.id, nome: t.title, desc: e.next, estado: e.label, sub: subDe(t.id), accoes: [ac('Abrir', () => ir({ pag: 'Trabalho', tarefa: t.id })), porNumSub(t.id, t.title), noCiclo(t)] }; };
const noCiclo = (t) => { const c = cicloAgora(); if (!c) return null; const esta = c.tarefas.includes(t.id); return ac(esta ? 'Tirar deste ciclo' : 'Pôr neste ciclo', () => mudar('ciclo_editar', { id: c.id, tarefas: esta ? c.tarefas.filter((x) => x !== t.id) : [...c.tarefas, t.id] })); };
const W = (t) => `${Q()}/work-items/${encodeURIComponent(t.id)}`;

/** Uma tarefa aberta: o que se pediu, e a mudança por rever, com ficheiros e verificações. */
function paginaTarefa() {
  const t = S.d.aberta?.id === S.tarefa ? S.d.aberta : null;
  const voltar = bt('Todas as tarefas', () => ir({ tarefa: '', vista: 'tudo' }), 'k');
  if (!t) return cartao(`${voltar}<p>${S.d.aberta?.erro ? h(S.d.aberta.erro) : 'A abrir a tarefa…'}</p>`);
  const e = estadoTarefa(t);
  const rv = S.d.mudanca?.id === t.id ? S.d.mudanca : null;
  const pergunta = lista(t.questions).find((q) => q.question && !q.answer);
  const relerT = async () => { esquecer('tarefas', 'decisoes'); S.d.aberta = null; S.d.mudanca = null; await abrirTarefa(); await carregar(); };
  const post = (c, body, aviso) => async () => { await api(`${W(t)}${c}`, { method: 'POST', body }); avisar(aviso); await relerT(); };
  const editar = () => janela('Mudar a tarefa', [{ id: 'title', nome: 'O que quer?', valor: t.title, obrigatorio: true }, { id: 'descriptionMarkdown', nome: 'Como se sabe que está pronto?', tipo: 'texto', linhas: 8, valor: t.descriptionMarkdown, obrigatorio: true }, { id: 'complexity', nome: 'Tamanho', tipo: 'escolha', valor: t.complexity, opcoes: TAMANHO }], async (v) => { await api(`${P()}/work-items/${encodeURIComponent(t.id)}`, { method: 'PATCH', body: v }); await relerT(); });
  const mudarEstado = (status) => async () => { await api(`${P()}/work-items/${encodeURIComponent(t.id)}`, { method: 'PATCH', body: { status } }); await relerT(); };
  const cab = cartao(`${voltar}<h2>${h(t.title)}</h2><p>${estado(e.label)}${e.next ? ` ${h(e.next)}` : ''}</p><p style="white-space:pre-wrap">${h(t.descriptionMarkdown)}</p>
<div class="fila">${t.status === 'completed' ? '' : t.forClaude ? `${TaskState.activeRun(t)?.mode === 'local' ? bt('Pausar', post('/claude/pause', {}, 'Em pausa. O que estava feito fica guardado.'), 'p') : TaskState.activeRun(t) ? '' : bt('Começar', mandarClaude(t, '/claude/run', {}, 'A sessão está a abrir.', relerT), 'p')}${bt('Tirar da fila', async () => { await api(`${W(t)}/claude`, { method: 'DELETE' }); await relerT(); }, 's')}` : t.change?.status === 'open' ? '' : lista(t.runs).at(-1)?.paused ? bt('Continuar', mandarClaude(t, '/claude/run', {}, 'A continuar de onde parou.', relerT), 'p') : bt('Pedir à IA', mandarClaude(t, '/claude', {}, 'Na fila do Claude.', relerT), 'p')}${bt('Editar', editar, 's')}${t.change || t.status === 'completed' ? '' : bt('Marcar como feita', mudarEstado('completed'), 's')}${t.status === 'completed' ? bt('Reabrir', mudarEstado('ready'), 's') : ''}${bt('Apagar', async () => { await mudar('apagar', { tipo: 'tarefa', id: t.id }); await ir({ tarefa: '' }); }, 's')}</div>${maisDaTarefa(t, relerT)}`);
  const perg = pergunta ? cartao(`<h2>A IA pergunta</h2><p>${h(pergunta.question)}</p>${lista(pergunta.options).length ? `<p class="m">${lista(pergunta.options).map(h).join(' · ')}</p>` : ''}${bt('Responder', () => janela(pergunta.question, [{ id: 'answer', nome: 'A sua resposta', tipo: 'texto', obrigatorio: true }], async (v) => { await api(`${W(t)}/answer`, { method: 'POST', body: v }); await relerT(); }, { botao: 'Responder' }), 'p')}`, 'ouro') : '';
  let rever = '';
  if (t.change?.status === 'open') {
    if (!rv) rever = cartao(`<h2>A mudança</h2><p>${S.d.mudancaErro ? h(S.d.mudancaErro) : 'A ler os ficheiros e as verificações…'}</p>`);
    else {
      const maus = lista(rv.checks?.results).filter((x) => x.level === 'error');
      rever = cartao(`<h2>${rv.gate.canMerge ? 'Pode entrar, se estiver de acordo' : 'Ainda não pode entrar'}</h2>${rv.gate.reasons.length ? `<p>${rv.gate.reasons.map(h).join(' ')}</p>` : `<p>${conta(rv.files.length, 'ficheiro mudou', 'ficheiros mudaram')} e as verificações passam.</p>`}
<div class="fila">${bt('Aprovar e juntar', () => confirmar('Juntar esta mudança?', 'Entra no ramo principal do repositório.', async () => { await api(`${W(t)}/change/merge`, { method: 'POST', body: {} }); esquecer('pasta'); avisar('Juntada. O desenho ainda diz o mesmo que o código?', ['Comparar', () => ir({ pag: 'Desenho', tarefa: '' })]); await relerT(); }, 'Aprovar e juntar'), 'p', rv.gate.canMerge ? '' : 'disabled')}${bt('Pedir alteração', () => janela('O que tem de mudar?', [{ id: 'note', nome: 'Diga o que está mal e o que espera ver', tipo: 'texto', obrigatorio: true }], async (v) => { await api(`${W(t)}/change/revise`, { method: 'POST', body: v }); await relerT(); }, { botao: 'Pedir' }), 's')}${bt('Rejeitar', () => janela('Rejeitar esta mudança', [{ id: 'reason', nome: 'Porquê?', tipo: 'texto', obrigatorio: true, ajuda: 'Fica na tarefa, para a próxima tentativa.' }], async (v) => { await api(`${W(t)}/change/reject`, { method: 'POST', body: v }); await relerT(); }, { botao: 'Rejeitar', perigo: true }), 's')}</div>`, rv.gate.canMerge ? 'verde' : 'laranja')
        + (maus.length ? cartao(`<h3>O que falhou</h3>${maus.map((x) => `<p class="m">${h([x.file || x.path, x.message || x.title || x.why].filter(Boolean).join(': '))}</p>`).join('')}`) : '')
        + (lista(rv.tests).length ? cartao(`<h3>Testes, nas palavras da IA</h3>${rv.tests.map((x) => `<p class="m">${h(typeof x === 'string' ? x : [x.name || x.title || x.command, x.result || x.status].filter(Boolean).join(': '))}</p>`).join('')}`) : '')
        + (lista(t.change.rounds).length > 1 ? cartao(`<h3>É a ronda ${t.change.round}</h3><p>Veja só o que mudou desde a anterior.</p>${bt('Comparar rondas', () => compararRondas(t), 's')}`) : '')
        + cartao(`<h3>Ficheiros</h3>${rv.files.map((f) => `<details><summary>${h(f.path)}, ${h(f.status)}</summary><pre>${String(f.diff || '').split('\n').map((l) => (l[0] === '+' ? `<span class="mais">${h(l)}</span>` : l[0] === '-' ? `<span class="menos">${h(l)}</span>` : h(l))).join('\n')}</pre></details>`).join('')}`);
    }
  }
  const hist = lista(t.updates).filter((u) => u.note || u.message || u.text || u.bodyMarkdown).slice(-12).reverse();
  return cab + perg + rever + (hist.length ? cartao(`<details><summary>O que já aconteceu</summary>${hist.map((u) => `<p class="m">${h(quando(u.createdAt))}: ${h(u.note || u.message || u.text || u.bodyMarkdown)}</p>`).join('')}</details>`) : '');
}
async function abrirTarefa() {
  const id = S.tarefa;
  if (!id || S.d.aberta?.id === id) return;
  S.d.mudancaErro = '';
  try {
    const r = await api(`${P()}/work-items/${encodeURIComponent(id)}`);
    if (S.tarefa !== id) return;
    S.d.aberta = r.workItem || r.task || r;
  } catch (e) { S.d.aberta = { erro: e.message }; }
  desenhar();
  if (S.d.aberta.change?.status !== 'open') return;
  try { const m = await api(`${Q()}/work-items/${encodeURIComponent(id)}/change`); S.d.mudanca = { id, ...m }; } catch (e) { S.d.mudancaErro = e.message; }
  desenhar();
}

// ---- ciclo, publicar, observar ---------------------------------------------------------
const novoCiclo = (meta = '') => janela('Novo ciclo', [
  { id: 'meta', valor: typeof meta === 'string' ? meta : '', nome: 'O que alguém poderá fazer no fim?', obrigatorio: true, ajuda: 'Uma frase que se consegue mostrar a funcionar.' },
  { id: 'ate', nome: 'Até quando', tipo: 'date', ajuda: 'Uma semana é um bom tamanho.' },
], (v) => mudar('ciclo_criar', v), { botao: 'Começar' });
const fecharCiclo = (c) => janela(`Fechar o ciclo ${c.numero}`, [
  { id: 'cumprida', nome: 'A meta foi cumprida?', tipo: 'escolha', opcoes: [['sim', 'Sim'], ['nao', 'Não']] },
  { id: 'licao', nome: 'O que aprendeu?', tipo: 'texto', obrigatorio: true, ajuda: 'Vai para rever no canvas.' },
], (v) => mudar('ciclo_fechar', { id: c.id, ...v }), { botao: 'Fechar o ciclo', texto: c.meta });
const registar = (ambiente) => janela(ambiente === 'teste' ? 'Registar uma versão em teste' : 'Registar uma versão em produção', [
  { id: 'versao', nome: 'Versão', obrigatorio: true, valor: N().publicacoes.find((p) => p.ambiente === 'teste')?.versao && ambiente === 'producao' ? N().publicacoes.find((p) => p.ambiente === 'teste').versao : '' },
  { id: 'notas', nome: 'O que mudou, para quem usa', tipo: 'texto' },
  ...(ambiente === 'producao' ? N().confirmacoes.map((c, i) => ({ id: `c${i}`, nome: c, tipo: 'escolha', opcoes: [['', 'Ainda não confirmei'], ['1', 'Confirmo']] })) : []),
], (v) => mudar('publicacao_registar', { ambiente, versao: v.versao, notas: v.notas, confirmacoes: N().confirmacoes.filter((_, i) => v[`c${i}`]) }), { botao: 'Registar', texto: 'A plataforma guarda o que saiu e quem confirmou.' });
const novoProblema = (titulo = '', detalhe = '') => janela('Registar um problema', [{ id: 'titulo', nome: 'O que falhou?', valor: titulo, obrigatorio: true }, { id: 'detalhe', nome: 'O que se via, e desde quando', tipo: 'texto', valor: detalhe }], (v) => mudar('problema_criar', { ...v, sub: S.sub }), { botao: 'Registar' });
const fecharProblema = (p) => janela('Fechar com uma lição', [{ id: 'licao', nome: 'O que evita que se repita?', tipo: 'texto', obrigatorio: true }], (v) => mudar('problema_fechar', { id: p.id, licao: v.licao }), { botao: 'Fechar', texto: p.titulo });
const tarefaProblema = (p) => async () => { const t = await criarTarefa({ titulo: `Corrigir: ${p.titulo}`, texto: p.detalhe || p.titulo, sub: p.sub }); ir({ pag: 'Trabalho', tarefa: t.id }); };

// ---- biblioteca ------------------------------------------------------------------------
const doProjecto = (campo) => lista(S.d.projecto?.[campo]);
const carregarFicheiro = () => janela('Carregar um ficheiro', [{ id: 'document', nome: 'Ficheiro', tipo: 'ficheiro', obrigatorio: true }], async (v) => { const f = new FormData(); f.append('document', v.document); await pedir(`${P()}/documents/upload`, { method: 'POST', body: f }, 'Carregado.', 'projecto'); }, { botao: 'Carregar' });
const colarTexto = () => janela('Colar um texto', [{ id: 'title', nome: 'Título', obrigatorio: true }, { id: 'contentMarkdown', nome: 'Texto', tipo: 'texto', linhas: 10, obrigatorio: true }], (v) => pedir(`${P()}/documents/text`, { method: 'POST', body: { ...v, docType: 'other' } }, 'Guardado.', 'projecto'));
const novaAta = () => janela('Nova ata', [{ id: 'title', nome: 'Com quem falou?', obrigatorio: true }, { id: 'meetingDate', nome: 'Quando', tipo: 'date', valor: new Date().toISOString().slice(0, 10) }, { id: 'rawText', nome: 'O que foi dito', tipo: 'texto', linhas: 10, obrigatorio: true }], (v) => pedir(`${P()}/meeting-minutes`, { method: 'POST', body: v }, 'Ata guardada.', 'projecto'));
async function descarregar(caminho, nome) {
  const r = await fetch(API + caminho, { headers: { Authorization: `Bearer ${S.token}` } });
  if (!r.ok) throw new Error('Não consegui descarregar o ficheiro.');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob());
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// ---- as páginas ------------------------------------------------------------------------
const versoesCanvas = () => {
  const c = canvasDe(S.sub);
  return [
    c.rascunho && { id: `v${c.rascunho.v}r`, nome: `Versão ${c.rascunho.v}`, desc: `Mexida ${quando(c.rascunho.em)}, por ${c.rascunho.por}.`, estado: 'Rascunho', accoes: [ac('Pôr em uso', usarCanvas), ac('Continuar o rascunho', () => ir({ tab: 'Blocos' })), ac('Apagar o rascunho', () => mudar('canvas_descartar', { sub: S.sub }))] },
    c.emUso && { id: `v${c.emUso.v}u`, nome: `Versão ${c.emUso.v}`, desc: `${c.emUso.motivo} ${quando(c.emUso.em)}, por ${c.emUso.por}.`, estado: 'Em uso', accoes: [] },
    ...lista(c.anteriores).map((v) => ({ id: `v${v.v}a`, nome: `Versão ${v.v}`, desc: `${v.motivo} ${quando(v.em)}.`, estado: 'Anterior', corpo: () => `<div>${perguntas().filter((q) => v.respostas[q.id]?.texto).map((q) => `<p class="m"><b>${h(q.nome)}.</b> ${h(v.respostas[q.id].texto)}</p>`).join('')}</div>`, accoes: [ac('Repor versão', () => mudar('canvas_repor', { sub: S.sub, v: v.v }))] })),
  ].filter(Boolean);
};

const PAGINAS = {
  Hoje: {
    g: '', porque: 'O que precisa de si, pela ordem certa.', fontes: ['projecto', 'nova', 'tarefas', 'decisoes'],
    guiado: () => {
      const l = aEspera();
      if (!l.length) return cartao(`<h2>Nada à sua espera</h2><p>${cicloAgora() ? `O ciclo ${cicloAgora().numero} continua: ${h(cicloAgora().meta)}` : 'Pode escolher a meta do próximo ciclo.'}</p>${cicloAgora() ? bt('Ver o trabalho', () => ir({ pag: 'Trabalho' }), 'p') : bt('Novo ciclo', novoCiclo, 'p')}`, 'verde');
      const [a, ...resto] = l;
      return cartao(`<h2>${h(a.nome)}</h2>${a.desc ? `<p>${h(curto(a.desc, 260))}</p>` : ''}<div class="fila">${bt(a.botao, a.fazer, 'p')}${a.extra ? bt(a.extra.nome, a.extra.fn, 's') : ''}${bt('Adiar para amanhã', () => mudar('adiar_item', { id: a.id }), 's')}</div>`, 'ouro')
        + (resto.length ? cartao(`<details><summary>Mais ${resto.length} à espera</summary>${linhasEspera(resto)}</details>`) : '');
    },
    tabs: {
      'À espera de si': () => comTexto('Tudo o que parou à espera de uma pessoa.', [ac('Escolher avisos', escolherAvisos)], linhasEspera(aEspera())),
      Subprojectos: () => comTexto(`Os produtos dentro de ${S.d.projecto?.name || 'este projecto'}. Um projecto simples não precisa deles.`, [ac('Novo subprojecto', novoSub)], linhas(N().subs.map((s) => ({
        id: s.id, nome: s.nome, desc: s.frase, estado: s.arquivado ? 'Arquivado' : canvasDe(s.id).emUso ? 'Canvas em uso' : 'Falta o canvas',
        accoes: [ac('Entrar', () => ir({ sub: s.id, pag: 'Hoje' })), ac('Editar', () => editarSub(s)), ac('Passar a projecto', () => separarSub(s)), ac(s.arquivado ? 'Voltar a usar' : 'Arquivar', () => mudar('sub_arquivar', { id: s.id, arquivado: !s.arquivado })), ac('Apagar', () => mudar('sub_apagar', { id: s.id }))],
      })), 'Ainda não há subprojectos. Pode criá-los aqui, ou no Desenho, a partir de um bloco.')),
    },
  },
  Canvas: {
    g: 'Porquê', porque: 'Quem precisa disto, e o que ainda é palpite.', fontes: ['projecto', 'nova'], vem: ['Observar'], vai: ['Requisitos', 'Plano'],
    guiado: () => {
      const falta1 = porResponder();
      const c = canvasDe(S.sub);
      const q = falta1[S.saltar % (falta1.length || 1)];
      if (q) return cartao(`<p class="m">${h(q.nome)}. ${falta1.length === 1 ? 'Só falta esta' : `Faltam ${falta1.length}`}.</p><h2>${h(q.pergunta)}</h2><p>Exemplo: ${h(q.exemplo)}</p><div class="fila">${bt('Responder', () => responder(q), 'p')}${falta1.length > 1 ? bt('Ainda não sei, mostrar outra', () => { S.saltar += 1; desenhar(); }, 's') : ''}${bt('Pedir um rascunho à IA', propor(q), 's')}</div>`, 'ouro');
      const porProvar = perguntas().filter((x) => respostas()[x.id]?.prova !== 'provado');
      return (c.rascunho ? cartao(`<h2>O rascunho ${c.rascunho.v} está completo</h2><p>${c.emUso ? 'Ponha-o em uso para passar a valer. O trabalho em curso não pára.' : 'Ponha-o em uso: é a primeira versão, e pode sempre mudá-la.'}</p>${bt('Pôr em uso', usarCanvas, 'p')}`, 'ouro') : '')
        + (porProvar.length ? cartao(`<h2>O que é mais arriscado estar errado?</h2><p>${conta(porProvar.length, 'resposta ainda é palpite', 'respostas ainda são palpite')}. Comece por: ${h(porProvar[0].nome.toLowerCase())}.</p><p>«${h(respostas()[porProvar[0].id].texto)}»</p><div class="fila">${bt('Já o provei', () => responder(porProvar[0]), 's')}${bt('Ir aos requisitos', () => ir({ pag: 'Requisitos' }), 's')}</div>`) : cartao(`<h2>Tudo provado</h2><p>Cada resposta tem uma pessoa e uma frase por trás.</p>${bt('Ir aos requisitos', () => ir({ pag: 'Requisitos' }), 'p')}`, 'verde'));
    },
    tabs: {
      Blocos: () => comTexto('Cada resposta diz se é facto ou palpite. Mudar uma cria um rascunho.', [canvasDe(S.sub).rascunho && ac('Pôr o rascunho em uso', usarCanvas), ac('Ver em grande', canvasGrande), ac('Exportar', () => guardarNoAparelho(`Canvas ${S.d.projecto.name}.md`, canvasTexto()))], linhas(perguntas().map((q) => { const r = respostas()[q.id] || {}; return { id: q.id, nome: q.nome, desc: r.texto || q.pergunta, estado: r.texto ? PROVA[r.prova] : 'Falta responder', corpo: () => `<p class="m">${h(r.quem ? `Quem o disse: ${r.quem}` : `Exemplo: ${q.exemplo}`)}</p>`, accoes: [ac(r.texto ? 'Editar' : 'Responder', () => responder(q)), r.texto ? ac('Aprofundar com a IA', aprofundar(q)) : ac('Pedir um rascunho à IA', propor(q)), r.texto && r.prova !== 'provado' ? ac('Marcar como provado', () => responder(q, { ...r, prova: 'provado', nota: 'Escreva quem o disse, e a frase exacta.' })) : null] }; })))
        + (herdadas().length ? cartao(`<h3>Vem de ${h(S.d.projecto?.name)}</h3>${linhas(herdadas().map((q) => { const r = (canvasDe('').emUso || canvasDe('').rascunho).respostas[q.id]; return { id: `h:${q.id}`, nome: q.nome, desc: r.texto, estado: PROVA[r.prova], accoes: [ac('Mudar no projecto', () => ir({ sub: '', tab: 'Blocos' }))] }; }))}`) : ''),
      Perguntas: () => comTexto('O que ainda não sabemos, e a quem perguntar.', [ac('Nova pergunta', () => janela('Nova pergunta', [{ id: 'question', nome: 'O que falta saber?', obrigatorio: true }, { id: 'context', nome: 'A quem perguntar, e porquê' }], async (v) => { await pedir(`${P()}/questions`, { method: 'POST', body: { ...v, status: 'open' } }, 'Guardada.', 'projecto'); })), ac('Preparar conversa', prepararConversa)], linhas(doProjecto('clarificationQuestions').filter((q) => aqui(subDe(q.id))).map((q) => ({ id: q.id, nome: q.question, desc: q.answer || q.context, estado: q.answer ? 'Respondida, feito' : 'Falta responder', sub: subDe(q.id), accoes: [ac('Responder', () => janela(q.question, [{ id: 'answer', nome: 'Resposta', tipo: 'texto', valor: q.answer, obrigatorio: true }], (v) => pedir(`${P()}/questions/${encodeURIComponent(q.id)}`, { method: 'PATCH', body: { ...v, status: 'answered' } }, 'Guardada.', 'projecto'))), ac('Reescrever para o cliente', () => reescrever(q)), S.d.projecto?.clientName ? ac(N().mostrar.includes(q.id) ? 'Deixar de mostrar ao cliente' : 'Mostrar ao cliente', () => mudar('mostrar_cliente', { id: q.id, sim: !N().mostrar.includes(q.id) })) : null, porNumSub(q.id, q.question), lixoDe('pergunta', q.id)] })), 'Nenhuma pergunta em aberto.')),
      'Sucesso e limites': limites,
      Versões: () => comTexto('Melhorar não pára o trabalho: continua na versão em uso.', [ac('Comparar versões', compararCanvas)], linhas(versoesCanvas(), 'Responda à primeira pergunta para começar a versão 1.')),
    },
  },
  Requisitos: {
    g: 'O quê', porque: 'O que cada pessoa consegue fazer, sem falar de tecnologia.', fontes: ['projecto', 'nova', 'mockups'], vem: ['Canvas', 'Observar'], vai: ['Desenho', 'Trabalho'],
    guiado: () => {
      const l = requisitos();
      if (!l.length) return cartao(`<h2>O que é a primeira coisa que alguém consegue fazer?</h2><p>Escreva-a como a diria a quem vai usar. «Marcar uma visita pelo chat», e não «endpoint de marcações».</p>${bt('Escrever o primeiro', () => editarRequisito(null), 'p')}`, 'ouro');
      const r = l.find((x) => !APROVADO.has(x.status) && x.status !== 'excluded' && x.source !== 'openspec');
      if (r) return cartao(`<p class="m">Rascunho, por aprovar.</p><h2>${h(r.title)}</h2><p>${h(curto(textoRequisito(r) || 'Falta dizer como se sabe que funciona.', 400))}</p><p>Alguém consegue testar isto e dizer «funciona» ou «não funciona»?</p><div class="fila">${bt('Sim, aprovar', () => aprovarRequisito(r), 'p')}${bt('Ainda não, editar', () => editarRequisito(r), 's')}</div>`, 'ouro');
      return cartao(`<h2>${conta(l.length, 'requisito escrito', 'requisitos escritos')}</h2><p>O desenho responde ao que está aqui?</p><div class="fila">${bt('Ir ao desenho', () => ir({ pag: 'Desenho' }), 'p')}${bt('Novo requisito', () => editarRequisito(null), 's')}</div>`, 'verde');
    },
    tabs: {
      Jornadas: jornadas,
      Requisitos: () => { const l = requisitos().filter((r) => r.type !== 'test_case' && passa(r.id, r.title, r.description)); return comTexto('Cada linha pode ser testada.', [ac('Novo requisito', () => editarRequisito(null)), ac('Importar de um texto', importarTexto('requisito')), ac('Pedir um rascunho à IA', rascunhoDe('requisitos')), ac('Mudar vários', mudarVarios)], `${requisitos().length > 12 ? filtro('título ou palavra') : ''}${linhas(l.slice(0, ALVO).map(linhaRequisito), S.q ? 'Nenhum com essa palavra.' : 'Ainda não há requisitos.')}${l.length > ALVO ? `<p class="m">Mostro ${ALVO} de ${l.length}. Procure para encontrar os outros.</p>` : ''}`); },
      Protótipo: () => comTexto('Ver o ecrã antes de haver código.', [ac('Gerar o primeiro ecrã', gerarEcra)], linhas(lista(S.d.mockups).map((m) => ({ id: m.id, nome: m.title || curto(m.promptText, 80) || 'Ecrã', desc: `${conta(lista(m.iterations).length, 'versão', 'versões')}.`, estado: /approved|accepted/.test(m.status) ? 'Aprovado' : 'Para rever', accoes: [ac('Abrir', () => abrirMockup(m.id))] })), 'Ainda não há ecrãs.')),
      Versões: versoesReq,
    },
  },
  Desenho: {
    g: 'Como', porque: 'De que peças é feito, do sistema inteiro até ao código.', fontes: ['projecto', 'nova', 'pasta'], vem: ['Requisitos', 'Trabalho'], vai: ['Decisões', 'Trabalho'],
    guiado: mesa,
    tabs: {
      Níveis: () => comTexto('Do sistema inteiro às peças de cada bloco. O código lê-se a partir de uma peça.', [ac('Desenhar', () => ir({ vista: 'guiado' })), ac('Apresentar', apresentar), ac('Exportar', exportarDesenho)], linhas([
        ...(S.sub ? [] : [{ id: 'n1', nome: `À volta de ${S.d.projecto?.name}`, desc: 'Pessoas e serviços externos.', estado: N().blocos.some((b) => !b.pai && DE_FORA.includes(b.tipo)) ? '' : 'Falta desenhar', accoes: [ac('Desenhar', irNivel('volta'))] }, { id: 'n2', nome: 'Aplicações', desc: 'Os produtos, o que gere o negócio e a base comum.', estado: N().blocos.some((b) => !b.pai && !DE_FORA.includes(b.tipo)) ? '' : 'Falta desenhar', accoes: [ac('Desenhar', irNivel('apps'))] }, { id: 'n3', nome: 'Onde corre', desc: 'As mesmas aplicações, vistas pelas pastas do código.', accoes: [ac('Ver', irNivel('corre'))] }]),
        ...N().blocos.filter((b) => !DE_FORA.includes(b.tipo) && (!S.sub || b.sub === S.sub || b.pai === N().blocos.find((x) => x.sub === S.sub)?.id)).map((b) => { const n = N().blocos.filter((x) => x.pai === b.id).length; return { id: b.id, nome: `Peças de ${b.nome}`, desc: n ? conta(n, 'peça', 'peças') : b.frase || 'Sem frase.', estado: n ? '' : 'Por desenhar', sub: b.sub, accoes: [ac('Desenhar', () => { entrar(b); ir({ vista: 'guiado' }); }), ac('Ver o código', () => verCodigo(b))] }; }),
      ])),
      Acessos: () => comTexto('Quem entra em quê. É uma regra do projecto inteiro, não de cada produto.', [ac('Novo tipo de pessoa', novaPessoa), ac('Comparar dois tipos', compararPessoas)], linhas(N().pessoas.map((p) => ({ id: p.id, nome: p.nome, desc: p.frase, estado: Object.keys(p.acessos).length ? `Entra em ${Object.keys(p.acessos).length}` : 'Falta dizer onde entra', corpo: () => `<p class="m">${Object.entries(p.acessos).map(([b, t]) => `${h(bloco(b)?.nome)}: ${h(t)}`).join('. ') || 'Ainda não entra em nada.'}</p>`, accoes: [ac('Ver no desenho', () => { ir({ sub: '', lente: 'apps', pai: '', vista: 'guiado', pessoa: p.id }); }), ac('Mudar acessos', () => editarAcessos(p)), ac('Apagar', () => mudar('pessoa_apagar', { id: p.id }))] })), 'Ainda não há tipos de pessoa. Um tipo por cada maneira diferente de entrar.')),
      Vistas: () => comTexto('Desenhos diferentes dos mesmos blocos. Mudar um nome muda-o em todos.', [], linhas(N().vistas.map((v) => ({ id: v.id, nome: v.nome, desc: v.pai ? `Peças de ${bloco(v.pai)?.nome || '?'}` : `Aplicações${v.pessoa ? `, como ${N().pessoas.find((p) => p.id === v.pessoa)?.nome || '?'}` : ''}`, accoes: [ac('Abrir', () => ir({ sub: '', lente: 'apps', pai: v.pai, vista: 'guiado', pessoa: v.pessoa })), ac('Apagar', () => mudar('vista_apagar', { id: v.id }))] })), 'Nas Aplicações, escolha «Ver como» e guarde a vista.')),
      Ligações: () => { const ids = new Set(N().blocos.filter((b) => !S.sub || b.sub === S.sub || b.pai === paiAgora()).map((b) => b.id)); return comTexto('Quem precisa de quem.', [ac('Desenhar', () => ir({ vista: 'guiado' }))], linhas(N().ligacoes.filter((l) => ids.has(l.de) || ids.has(l.para)).map((l) => ({ id: `${l.de}>${l.para}`, nome: `${bloco(l.de)?.nome} precisa de ${bloco(l.para)?.nome}`, desc: l.frase, estado: N().circulos.some(([a, b]) => a === l.de && b === l.para) ? 'Num círculo' : '', accoes: [ac('Editar', () => editarLigacao(l)), ac('Inverter', async () => { await mudar('ligacao_trocar', { de: l.de, para: l.para }, { calado: true }); await mudar('ligacao_trocar', { de: l.para, para: l.de, frase: l.frase }); }), ac('Apagar', () => mudar('ligacao_trocar', { de: l.de, para: l.para }))] })), 'Ainda não há ligações.')); },
      Dados: dados,
      Diagramas: () => doRepo() || comTexto('Só quando os níveis não chegam: sequências, estados, dados.', [ac('Novo diagrama', novoDiagrama)], linhas(lista(S.d.pasta?.workspace?.snapshot?.diagrams).map((d) => ({ id: d.file, nome: d.title, desc: d.file, estado: d.kindLabel, accoes: [ac('Abrir', () => abrirFicheiro(d.file, d.title))] })), 'Não há diagramas no repositório.')),
      'Desenho e código': () => comTexto('Avisa quando deixam de dizer o mesmo.', [ac('Comparar com o código', async () => { ir({ vista: 'guiado' }); await comparar(); }), ac('Código sem lugar no desenho', semLugar), ac('Criar blocos a partir das pastas', desenhoDoCodigo), ac('Ler o repositório de novo', relerRepo)], `<p class="m">${S.d.pasta?.workspace?.syncedAt ? `Repositório lido ${h(quando(S.d.pasta.workspace.syncedAt))}.` : 'O repositório ainda não foi lido.'}</p>`),
      Versões: () => comTexto('Guarde uma versão quando o desenho mudar de ideia, com o motivo.', [ac('Comparar versões', compararDesenhos(paiAgora()))], linhas(N().desenhos.filter((d) => !S.sub || d.pai === paiAgora()).map((d, i, l) => ({ id: `d${d.pai}${d.v}`, nome: `${d.pai ? `Peças de ${bloco(d.pai)?.nome || '?'}` : 'Aplicações'}, versão ${d.v}`, desc: `${d.motivo} ${quando(d.em)}, por ${d.por}.`, estado: l.findIndex((x) => x.pai === d.pai) === i ? 'Em uso' : 'Anterior', accoes: [ac('Comparar versões', compararDesenhos(d.pai)), ac('Repor versão', () => confirmar(`Voltar à versão ${d.v}?`, 'Os blocos que ela não tem vão para o lixo.', () => mudar('desenho_repor', { pai: d.pai, v: d.v }), 'Repor'))] })), 'Ainda não guardou nenhuma versão.')),
    },
  },
  Decisões: {
    g: 'Como', porque: 'O que é caro desfazer, com o motivo escrito.', fontes: ['projecto', 'nova', 'decisoes'], vem: ['Desenho', 'Observar'], vai: ['Desenho', 'Trabalho'],
    guiado: () => {
      const a = pendentes()[0];
      if (a) return cartao(`<h2>${h(a.title)}</h2>${corpoAdr(a)}<div class="fila">${bt('Aceitar', () => decidirAdr(a, true), 'p')}${bt('Rejeitar', () => decidirAdr(a, false), 's')}${bt('Adiar com um sinal', () => adiar(a.title), 's')}</div>`, 'ouro');
      const e = propostas()[0];
      if (e) return cartao(`<p class="m">A IA propõe</p><h2>${h(e.proposal)}</h2><p>${h(e.rationale || '')}</p><div class="fila">${bt('Aceitar', () => decidirProposta(e, true), 'p')}${bt('Rejeitar', () => decidirProposta(e, false), 's')}</div>`, 'ouro');
      return cartao(`<h2>Nada por decidir</h2><p>Escreva uma decisão quando for caro voltar atrás: a base de dados, onde corre, como se dividem as peças.</p><div class="fila">${bt('Preparar opções com a IA', () => prepararOpcoes(), 'p')}${bt('Escrever uma decisão', () => novaDecisao(), 's')}${bt('Adiar uma decisão', () => adiar(), 's')}</div>`, 'verde');
    },
    tabs: {
      'Por decidir': () => falta('decisoes', 'as decisões') + comTexto('A IA prepara as opções. Escolhe uma pessoa.', [ac('Nova decisão', () => novaDecisao()), ac('Preparar opções com a IA', () => prepararOpcoes()), ac('Procurar opções actuais', () => pesquisarOpcoes()), ac('Ver o que falta para construir', faltaParaConstruir)], linhas([...pendentes().map((a) => ({ id: a.file, nome: a.title, desc: a.decision, estado: 'Falta decidir', corpo: () => corpoAdr(a), accoes: [ac('Aceitar', () => decidirAdr(a, true)), ac('Rejeitar', () => decidirAdr(a, false)), ac('Explicar', () => explicar(a.title, [a.context, a.decision, a.consequences].filter(Boolean).join('\n\n'))), ac('Preparar outras opções', () => prepararOpcoes(a.title)), ac('Procurar opções actuais', () => pesquisarOpcoes(a.title)), ac('Abrir o ficheiro', () => abrirFicheiro(a.file, a.title)), ac('Adiar com um sinal', () => adiar(a.title))] })), ...propostas().map((e) => ({ id: e.updateId, nome: e.proposal, estado: 'Falta decidir', accoes: [ac('Aceitar', () => decidirProposta(e, true)), ac('Rejeitar', () => decidirProposta(e, false))] }))], 'Nada por decidir.')),
      Tomadas: () => comTexto('Ficam escritas, com o motivo.', [ac('Exportar', exportarDecisoes)], linhas(lista(S.d.decisoes?.adrs).filter((a) => a.status !== 'proposed').map((a) => ({ id: a.file, nome: a.title, desc: a.decision, estado: { accepted: 'Aceite', rejected: 'Rejeitada', superseded: 'Substituída' }[a.status] || '', corpo: () => corpoAdr(a), accoes: [ac('Explicar', () => explicar(a.title, [a.context, a.decision, a.consequences].filter(Boolean).join('\n\n'))), ac('Substituir por outra', () => novaDecisao({ titulo: a.title }, a)), ac('Abrir o ficheiro', () => abrirFicheiro(a.file, a.title))] })), 'Ainda não há decisões no repositório.')),
      Adiadas: () => comTexto('Esperam de propósito, com o sinal que as acorda.', [ac('Adiar uma decisão', () => adiar())], linhas(N().adiadas.filter((d) => aqui(d.sub)).map((d) => ({ id: d.id, nome: d.titulo, desc: `Volta quando: ${d.sinal}`, sub: d.sub, accoes: [ac('Decidir agora', () => novaDecisao({ titulo: d.titulo, contexto: `Estava adiada até: ${d.sinal}` })), ac('Preparar opções com a IA', () => prepararOpcoes(d.titulo)), ac('Procurar opções actuais', () => pesquisarOpcoes(d.titulo)), ac('Apagar', () => mudar('adiada_apagar', { id: d.id }))] })), 'Nenhuma decisão adiada.')),
      Verificações: () => falta('deriva', 'as verificações') + comTexto('As regras das decisões aceites, confirmadas no repositório.', [ac('Nova verificação', novaVerificacao), ac('Verificar agora', async () => { esquecer('deriva'); await ler('deriva'); desenhar(); })], S.d.deriva === undefined ? '<p class="m">Carregue em «Verificar agora».</p>' : linhas([...lista(S.d.deriva?.fitness?.results).map((x, i) => ({ id: `f${i}`, nome: x.title || x.rule || x.message, desc: [x.file || x.path, x.message].filter(Boolean).join(': '), estado: x.level === 'error' ? 'Falhou' : 'Aviso', accoes: [ac('Criar tarefa', async () => { const t = await criarTarefa({ titulo: `Corrigir: ${curto(x.title || x.message, 90)}`, texto: [x.file || x.path, x.message].filter(Boolean).join('\n') }); ir({ pag: 'Trabalho', tarefa: t.id }); })] }))], 'Tudo passa.')),
    },
  },
  Plano: {
    g: 'Construir', porque: 'A ordem do trabalho, em partes que se conseguem acabar.', fontes: ['projecto', 'nova', 'tarefas', 'pasta'], vem: ['Canvas', 'Requisitos'], vai: ['Trabalho'],
    guiado: () => {
      const c = cicloAgora();
      if (!c) return cartao(`<h2>O que alguém poderá fazer no fim desta semana?</h2><p>Um ciclo tem uma meta que se mostra a funcionar. Se não couber numa semana, corte.</p>${bt('Começar um ciclo', novoCiclo, 'p')}`, 'ouro');
      const l = lista(S.d.tarefas).filter((t) => c.tarefas.includes(t.id));
      const feitas = l.filter((t) => t.status === 'completed').length;
      return cartao(`<p class="m">Ciclo ${c.numero}${c.ate ? `, até ${new Date(`${c.ate}T12:00`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })}` : ''}</p><h2>${h(c.meta)}</h2><p>${l.length ? `${feitas} de ${conta(l.length, 'tarefa feita', 'tarefas feitas')}.` : 'Ainda não tem tarefas. Escolha-as em Trabalho, ou crie uma.'}</p><div class="fila">${l.length && feitas === l.length ? bt('Fechar o ciclo', () => fecharCiclo(c), 'p') : bt('Ver o trabalho', () => ir({ pag: 'Trabalho', vista: l.length ? 'guiado' : 'tudo' }), 'p')}${l.length && feitas === l.length ? '' : bt('Fechar o ciclo', () => fecharCiclo(c), 's')}</div>`, 'ouro') + (l.length ? cartao(linhas(l.map(linhaTarefa))) : '');
    },
    tabs: {
      Ciclos: () => comTexto('Uma meta de cada vez. No fim, o que aprendeu volta ao canvas.', [!cicloAgora() && ac('Novo ciclo', novoCiclo), !cicloAgora() && ac('Pedir metas à IA', rascunhoDe('ciclo'))], linhas(N().ciclos.map((c) => ({ id: c.id, nome: `Ciclo ${c.numero}: ${c.meta}`, desc: c.licao ? `Aprendeu: ${c.licao}` : c.ate ? `Até ${c.ate}` : '', estado: c.estado === 'em_curso' ? 'Em curso' : c.cumprida ? 'Meta cumprida' : 'Meta falhada', accoes: c.estado === 'em_curso' ? [ac('Mudar a meta ou o prazo', () => janela(`Ciclo ${c.numero}`, [{ id: 'meta', nome: 'Meta', valor: c.meta, obrigatorio: true }, { id: 'ate', nome: 'Até quando', tipo: 'date', valor: c.ate }], (v) => mudar('ciclo_editar', { id: c.id, ...v }))), ac('Fechar o ciclo', () => fecharCiclo(c))] : [] })), 'Ainda não há ciclos.')),
      Fases: fases,
      Cronologia: cronologia,
      Temas: temas,
    },
  },
  Trabalho: {
    g: 'Construir', porque: 'Uma mudança de cada vez, e nada entra sem você ver.', fontes: ['projecto', 'nova', 'tarefas'], vem: ['Plano', 'Decisões'], vai: ['Desenho', 'Publicar'],
    guiado: () => {
      if (S.tarefa) return paginaTarefa();
      const abertas = tarefas().filter((t) => !['completed', 'cancelled'].includes(t.status));
      const c = cicloAgora();
      const peso = (t) => ['waiting_review', 'waiting_input', 'failed', 'blocked', 'in_progress', 'ready', 'planned'].indexOf(t.status) + (c && !c.tarefas.includes(t.id) ? 0.5 : 0);
      const [t, ...resto] = abertas.sort((a, b) => peso(a) - peso(b));
      if (!t) return cartao(`<h2>O que quer mudar?</h2><p>Peça uma coisa de cada vez, e diga como sabe que ficou pronta.</p>${bt('Pedir uma mudança', novaTarefa, 'p')}`, 'ouro');
      const e = estadoTarefa(t);
      return cartao(`<p>${estado(e.label)}</p><h2>${h(t.title)}</h2>${e.next ? `<p>${h(e.next)}</p>` : ''}<div class="fila">${bt('Abrir', () => ir({ tarefa: t.id }), 'p')}${bt('Pedir outra mudança', novaTarefa, 's')}</div>`, 'ouro') + (resto.length ? cartao(`<h3>A seguir</h3>${linhas(resto.slice(0, 5).map(linhaTarefa))}`) : '');
    },
    tabs: {
      Tarefas: () => { if (S.tarefa) return paginaTarefa(); const l = tarefas().filter((t) => passa(t.title) && !['completed', 'cancelled'].includes(t.status)); return falta('tarefas', 'as tarefas') + comTexto('O que há para fazer, por pessoas ou pela IA.', [ac('Pedir uma mudança', novaTarefa), ac('Ver em quadro', quadro), ac('Mudar várias', mudarVariasT)], `${tarefas().length > 12 ? filtro('título') : ''}${linhas(l.slice(0, ALVO).map(linhaTarefa), 'Nada por fazer.')}`); },
      'Para rever': () => comTexto('Primeiro o que decide, depois os ficheiros, depois os testes.', [], linhas(tarefasDe('waiting_review').map(linhaTarefa), 'Nada para rever.')),
      'IA a trabalhar': () => comTexto('O que está na fila e o que está a correr.', [ac('Ver a fila', verFila)], linhas(tarefas().filter((t) => t.forClaude && t.status !== 'completed').map(linhaTarefa), 'A IA não tem trabalho neste momento.')),
      Sugestões: () => falta('sugestoes', 'as sugestões') + comTexto('Só entram se aceitar.', [ac('Procurar sugestões', () => pedir(`${P()}/work-items/suggestions/evaluate`, { method: 'POST', body: {} }, 'Procurei.', 'sugestoes'))], S.d.sugestoes === undefined ? '' : linhas(lista(S.d.sugestoes).filter((s) => s.status === 'proposed').map((s) => ({ id: s.id, nome: s.proposedTask?.title || s.title, desc: s.reason || s.proposedTask?.descriptionMarkdown, estado: 'Sugestão', accoes: [ac('Aceitar', async () => { const x = await api(`${P()}/work-items/suggestions/${encodeURIComponent(s.id)}/prepare`, { method: 'POST', body: {} }); await pedir(`${P()}/work-items`, { method: 'POST', body: { complexity: 'medium', deliveryStageId: 'implementation', ...x.draft, descriptionMarkdown: x.draft.descriptionMarkdown || x.draft.title } }, 'Tarefa criada.', 'tarefas', 'sugestoes'); }), ac('Ignorar', () => pedir(`${P()}/work-items/suggestions/${encodeURIComponent(s.id)}/dismiss`, { method: 'POST', body: {} }, 'Ignorada.', 'sugestoes'))] })), 'Sem sugestões.')),
      Feitas: () => comTexto('O que já acabou.', [], linhas(tarefasDe('completed').slice(0, ALVO).map(linhaTarefa), 'Ainda nada.')),
    },
  },
  Publicar: {
    g: 'Resultado', porque: 'Pôr nas mãos de quem usa, sempre com volta atrás.', fontes: ['projecto', 'nova', 'servidor'], vem: ['Trabalho'], vai: ['Observar'],
    guiado: () => {
      const a = N().alojamento || {};
      const teste = N().publicacoes.find((p) => p.ambiente === 'teste');
      const prod = N().publicacoes.find((p) => p.ambiente === 'producao');
      const o = ordemAberta();
      vigiar();
      if (o) return cartao(`<h2>${o.estado === 'pedida' ? 'À espera do servidor' : 'O servidor está a trabalhar'}</h2><p>${ACCAO[o.accao]}${o.versao ? `, versão ${h(o.versao)}` : ''}, em ${nomeAmb(o.ambiente)}. ${ligadoServidor(o.ambiente) ? 'Esta página actualiza-se sozinha.' : 'Ainda não vi o servidor a perguntar por pedidos.'}</p><div class="fila">${ligadoServidor(o.ambiente) ? '' : bt('Ligar o servidor', ligarPublicacao, 'p')}${o.estado === 'pedida' ? bt('Cancelar', () => darOrdem({ id: o.id }, 'cancelar'), 's') : ''}</div>`, 'ouro');
      const mau = N().ordens[0]?.estado === 'falhou' ? N().ordens[0] : null;
      if (mau) return cartao(`<h2>Falhou: ${ACCAO[mau.accao].toLowerCase()} em ${nomeAmb(mau.ambiente)}</h2><p>O que estava no ar ${mau.accao === 'publicar' ? 'pode ter ficado como estava. Confirme-o' : 'não mudou por este pedido. Confirme-o'} antes de tentar outra vez.</p>${mau.saida ? `<details><summary>O que o servidor disse</summary><pre>${h(mau.saida)}</pre></details>` : ''}<div class="fila">${bt('Ver os ambientes', () => ir({ tab: 'Ambientes' }), 'p')}${bt('Ver os problemas', () => ir({ pag: 'Observar' }), 's')}</div>`, 'laranja');
      if (!a.sitio) return cartao(`<h2>Onde vai correr?</h2><p>Escolha o mais simples que chega. Mudar depois é possível, e custa mais quanto mais serviços usar.</p>${bt('Escrever a escolha', mudarAlojamento, 'p')}`, 'ouro');
      if (!teste || (prod && prod.em > teste.em)) return cartao(`<h2>Primeiro em teste</h2><p>Publique a versão nova com dados inventados e experimente-a no telemóvel.</p><div class="fila">${bt('Publicar em teste', () => publicarEm('teste'), 'p')}${a.teste ? bt('Abrir o teste', ligacao(a.teste), 's', 'target="_blank" rel="noopener"') : ''}</div>`, 'ouro');
      return cartao(`<h2>A versão ${h(teste.versao)} está em teste. Pode ir para produção?</h2><p>${N().confirmacoes.map(h).join('. ')}.</p><div class="fila">${bt('Confirmar e publicar', () => publicarEm('producao'), 'p')}${a.teste ? bt('Abrir o teste', ligacao(a.teste), 's', 'target="_blank" rel="noopener"') : ''}</div>`, 'ouro');
    },
    tabs: {
      Ambientes: ambientes,
      Versões: () => comTexto('O que saiu, quando, e o que mudou.', [], linhas(N().publicacoes.map((p) => ({ id: p.id, nome: p.versao, desc: `${p.notas} ${quando(p.em)}, por ${p.por}.`, estado: p.ambiente === 'teste' ? 'Teste' : 'Produção', accoes: [ac('Escrever as notas', () => notasVersao(p)), comCommit(p.ambiente).includes(p) ? ac('Voltar a esta versão', () => voltarA(p)) : null] })), 'Ainda não saiu nenhuma versão.')),
      Alojamento: () => comTexto('Onde corre, quanto custa e porquê.', [ac('Mudar', mudarAlojamento)], `<p>${N().alojamento?.sitio ? `${h(N().alojamento.sitio)}${N().alojamento.custo ? `, ${h(N().alojamento.custo)}` : ''}. ${h(N().alojamento.motivo || '')}` : 'Ainda não escolheu.'}</p>`),
      'Aprovação do cliente': aprovacoes,
    },
  },
  Observar: {
    g: 'Resultado', porque: 'Ver o que aconteceu, e saber a que página voltar.', fontes: ['projecto', 'nova', 'medidas', 'tarefas'], vem: ['Publicar'], vai: ['Canvas', 'Requisitos', 'Trabalho'],
    guiado: () => {
      const p = N().problemas.find((x) => x.estado === 'aberto' && aqui(x.sub));
      if (p) return cartao(`<h2>${h(p.titulo)}</h2><p>${h(p.detalhe)}</p><p>Primeiro volte ao que funcionava. Depois procure a causa, e escreva o que evita que se repita.</p><div class="fila">${bt('Criar tarefa', tarefaProblema(p), 'p')}${bt('Fechar com uma lição', () => fecharProblema(p), 's')}</div>`, 'laranja');
      const q = perguntas().find((x) => respostas()[x.id]?.texto && respostas()[x.id].prova !== 'provado');
      return cartao(`<h2>${q ? `Já sabe se isto é verdade?` : 'O que viu nas mãos de quem usa?'}</h2><p>${q ? `«${h(respostas()[q.id].texto)}»` : 'Registe o que falhou, ou o que mudou de ideia.'}</p><div class="fila">${q ? bt('Escrever o que ouvi', () => responder(q), 'p') : ''}${bt('Registar um problema', () => novoProblema(), q ? 's' : 'p')}</div>`, 'ouro');
    },
    tabs: {
      Problemas: () => comTexto('O que falhou, e o que fazer para não repetir.', [ac('Registar problema', () => novoProblema())], linhas(N().problemas.filter((p) => aqui(p.sub)).map((p) => ({ id: p.id, nome: p.titulo, desc: p.licao ? `Lição: ${p.licao}` : p.detalhe, estado: p.estado === 'aberto' ? 'Aberto' : 'Fechado', sub: p.sub, accoes: [...(p.estado === 'aberto' ? [ac('Criar tarefa', tarefaProblema(p)), ac('Fechar com uma lição', () => fecharProblema(p))] : []), ac('Apagar', () => mudar('problema_apagar', { id: p.id }))] })), 'Nenhum problema registado.')),
      Aprender: () => comTexto('Cada palpite do canvas espera por uma pessoa e uma frase.', [ac('Registar conversa', novaAta), ac('Preparar conversa', prepararConversa)], linhas(perguntas().filter((q) => respostas()[q.id]?.texto).map((q) => ({ id: q.id, nome: respostas()[q.id].texto, desc: respostas()[q.id].quem || q.nome, estado: PROVA[respostas()[q.id].prova], accoes: [ac('Escrever o que ouvi', () => responder(q))] })), 'Responda primeiro ao canvas.')),
      Medidas: () => { const m = S.d.medidas?.numbers; return falta('medidas', 'as medidas') + (m ? comTexto('Como corre o trabalho.', [ac('Definir o limite de IA', condicoes)], linhas([
        { id: 'm1', nome: 'Mudanças juntadas', estado: `${m.changes.merged} de ${m.changes.total}` }, { id: 'm2', nome: 'Rondas até juntar', estado: m.changes.roundsPerMerge ?? 'Sem dados' }, { id: 'm3', nome: 'Horas até juntar', estado: m.changes.hoursToMerge ?? 'Sem dados' },
        { id: 'm4', nome: 'Decisões à espera', estado: m.decisions.waiting }, { id: 'm5', nome: 'Custo de IA este mês', estado: `${Number(m.month.spentUsd || 0).toFixed(2)} USD${m.month.capUsd ? ` de ${m.month.capUsd}` : ''}` },
      ].map((x) => ({ ...x, estado: String(x.estado), accoes: [] })))) : '') + custoPorTarefa(); },
      Sinais: sinais,
    },
  },
  Biblioteca: {
    g: 'Apoio', porque: 'O que entrou, o que saiu e o que apagou.', fontes: ['projecto', 'nova', 'historico'],
    tabs: {
      Documentos: () => comTexto('A IA lê-os quando precisa.', [ac('Carregar ficheiro', carregarFicheiro), ac('Colar texto', colarTexto)], linhas(doProjecto('documents').filter((d) => aqui(subDe(d.id))).map((d) => ({ id: d.id, nome: d.title || d.originalName || d.fileName, desc: quando(d.uploadedAt || d.createdAt), sub: subDe(d.id), accoes: [ac('Abrir', abrirDocumento(d)), ac('Descarregar', () => descarregarDoc(d)), ac('Criar requisitos daqui', () => separarTexto({ documento: d.id, so: 'requisito' }, `Requisitos em «${nomeDoc(d)}»`)), ac('Mudar o nome', mudarNome(`${P()}/documents/${rota(d.id)}`, nomeDoc(d))), porNumSub(d.id, d.title || d.originalName), lixoDe('documento', d.id)] })), 'Ainda não há documentos.')),
      Atas: () => comTexto('Uma conversa pode mudar o projecto. Você decide o quê.', [ac('Nova ata', novaAta)], linhas(doProjecto('meetingMinutes').filter((m) => aqui(subDe(m.id))).map((m) => ({ id: m.id, nome: m.title || m.date, desc: m.summary || m.rawText, estado: quando(m.meetingDate || m.date || m.createdAt), sub: subDe(m.id), corpo: () => `<p class="m" style="white-space:pre-wrap">${h(m.rawText)}</p>`, accoes: [ac('Ver sugestões', () => separarTexto({ ata: m.id }, `O que mudou com «${m.title || m.date}»`)), ac('Mudar o nome', mudarNome(`${P()}/meeting-minutes/${rota(m.id)}`, m.title)), porNumSub(m.id, m.title), lixoDe('ata', m.id)] })), 'Ainda não há atas.')),
      'Propostas e pacotes': () => comTexto('Documentos feitos a partir do projecto.', [ac('Gerar proposta', gerarProposta), ac('Gerar pacote técnico', () => pedir(`${P()}/generate`, { method: 'POST', body: { mode: 'technical' } }, 'Pacote pronto.', 'projecto'))], linhas(doProjecto('generated').map((g) => ({ id: g.id, nome: g.label || (g.mode === 'technical' ? 'Pacote técnico' : 'Proposta'), desc: quando(g.createdAt || g.at), accoes: [ac('Abrir', abrirGerado(g)), lixoDe('gerado', g.id)] })), 'Ainda não gerou nada.')),
      Histórico: () => falta('historico', 'o histórico') + comTexto('Quem mudou o quê.', [], linhas([...lista(S.d.historico?.activity), ...lista(S.d.historico?.auditLog)].sort((a, b) => String(b.at || b.createdAt).localeCompare(String(a.at || a.createdAt))).slice(0, ALVO).map((a, i) => ({ id: `h${i}`, nome: a.details?.aviso || a.summary || String(a.action || '').replace(/_/g, ' '), desc: `${a.actorName || ''}, ${quando(a.at || a.createdAt)}`, corpo: a.metadata || a.details ? () => verDiferenca(a) : null, accoes: a.snapshotId && !a.revertedAt ? [ac('Anular', () => pedir(`${P()}/audit-log/${encodeURIComponent(a.id)}/revert`, { method: 'POST', body: {} }, 'Anulado.', 'projecto'))] : [] })))),
      Lixo: () => comTexto(`Fica ${N().lixoDias || 30} dias.`, [N().lixo.length ? ac('Esvaziar o lixo', () => confirmar('Esvaziar o lixo?', 'Não se pode anular.', async () => { for (const l of [...N().lixo]) await mudar('apagar_de_vez', { id: l.id }, { calado: true }); }, 'Apagar tudo')) : null], linhas(N().lixo.map((l) => ({ id: l.id, nome: l.nome, desc: `Apagado ${quando(l.em)}, por ${l.por}.`, accoes: [ac('Recuperar', () => mudar('recuperar', { id: l.id })), ac('Apagar de vez', () => confirmar(`Apagar «${l.nome}» de vez?`, 'Não se pode anular.', () => mudar('apagar_de_vez', { id: l.id })))] })), 'O lixo está vazio.')),
    },
  },
  Definições: {
    g: 'Apoio', porque: 'O que se escolhe uma vez. O subprojecto usa o que vem de cima.', fontes: ['projecto', 'nova'],
    tabs: {
      Projecto: () => comTexto('Quem é, onde está o código e quem entra.', [], linhas([
        { id: 'p1', nome: 'Nome, tipo e cliente', desc: `${S.d.projecto?.name}, ${S.d.projecto?.clientName ? `projecto para ${S.d.projecto.clientName}` : 'projecto interno'}.`, accoes: [ac('Editar', editarProjecto)] },
        { id: 'p2', nome: 'Repositório', desc: S.d.projecto?.repository?.name ? `${S.d.projecto.repository.owner}/${S.d.projecto.repository.name}` : 'Sem código, a comparação e as decisões escritas não funcionam.', estado: S.d.projecto?.repository?.name ? 'Ligado' : 'Falta ligar', accoes: [ac(ligada() ? 'Ligar outro' : 'Ligar pelo nome', ligarRepo), ligada() ? ac('Preparar a documentação', prepararRepo) : null, ligada() ? ac('Pasta no servidor', pastaRepo) : null, ligada() ? ac('Desligar', desligarRepo) : null, S.d.projecto?.repository?.name ? null : ac('Criar um novo', () => janela('Criar um repositório', [{ id: 'name', nome: 'Nome', obrigatorio: true, ajuda: 'Só letras, números e hífens. Exemplo: agenda-do-salao' }], (v) => pedir(`${Q()}/repository/create`, { method: 'POST', body: { name: v.name, visibility: 'private' } }, 'Criado e ligado.', 'projecto', 'pasta'), { botao: 'Criar', texto: 'Fica privado, na conta GitHub da plataforma.' }))] },
        ...N().subs.map((s) => ({ id: s.id, nome: `Pasta de ${s.nome}`, desc: s.pasta || 'Falta dizer onde está o código.', estado: s.pasta ? '' : 'Falta', accoes: [ac('Mudar', () => editarSub(s))] })),
        { id: 'p3', nome: 'Pessoas', desc: `${conta(doProjecto('members').length, 'pessoa', 'pessoas')} além dos administradores.`, accoes: [ac('Convidar', convidar), ac('Mudar papel ou retirar', gerirPessoas), S.d.projecto?.clientName ? ac('Ver como o cliente', () => { S.comoCliente = true; desenhar(); }) : null] },
        { id: 'p4', nome: 'Limite de IA, idioma e moeda', desc: `${S.d.projecto?.aiMonthlyCapUsd ? `Até ${S.d.projecto.aiMonthlyCapUsd} dólares por mês.` : 'Sem limite de IA.'} Nada muda sozinho: a IA só trabalha quando alguém pede.`, accoes: [ac('Editar', condicoes)] },
        { id: 'p5', nome: 'Arquivar ou apagar', desc: 'O repositório nunca é apagado.', accoes: [ac('Arquivar', () => estadoProjecto('arquivado', 'Sai das listas. Pode voltar quando quiser.')), ac('Apagar o projecto', () => estadoProjecto('lixo', 'Vai para o lixo. Recupera-o na lista de projectos.'))] },
      ])),
      IA: () => falta('claude', 'a ligação ao Claude') + comTexto('Quem trabalha, com que modelo e com que cuidado.', [], linhas([
        { id: 'i1', nome: 'Onde corre o Claude', desc: S.d.claude?.connection?.message, estado: S.d.claude?.ready ? 'Ligado' : 'Por ligar', accoes: [ac('Ligar, mudar ou testar', ligarClaude), ac('Ver o que a IA recebe', oQueRecebe)] },
        { id: 'i2', nome: 'Quanto pode trabalhar de cada vez', desc: S.d.claude?.run ? `${S.d.claude.run.turns || 0} voltas, ${S.d.claude.run.minutes || 0} minutos.` : '', accoes: [ac('Editar', quantoTrabalha)] },
        { id: 'i3', nome: 'Fornecedores e chaves', desc: Object.values(S.d.modelos?.providers || {}).filter((p) => p.ready).map((p) => p.label).join(', ') || 'Nenhum ligado.', accoes: [ac('Abrir', fornecedores)] },
        { id: 'i4', nome: 'Papéis da IA', desc: lista(S.d.personas?.personas).map((p) => p.label).join(', '), accoes: [ac('Editar', papeis)] },
        { id: 'i5', nome: 'Instruções e métodos', desc: conta(lista(S.d.instrucoes).length, 'instrução, com versões', 'instruções, com versões'), accoes: [ac('Editar', instrucoes)] },
        { id: 'i7', nome: 'Casos para testar a IA', desc: 'O que pediu para corrigir, guardado como teste.', accoes: [ac('Abrir', casosIA)] },
        { id: 'i6', nome: 'Ferramentas permitidas', desc: `${lista(S.d.ferramentas).filter((t) => t.on).length} de ${lista(S.d.ferramentas).length} ligadas.`, accoes: [ac('Editar', ferramentas)] },
      ])),
      Plataforma: () => (S.user?.role === 'super_admin' ? comTexto('Vale para todos os projectos.', [], linhas([
        { id: 'a1', nome: 'Conta GitHub', desc: S.d.git?.accountName || S.d.git?.account || 'Para criar e ligar repositórios.', estado: S.d.git?.hasToken ? 'Ligado' : 'Por ligar', accoes: [ac('Abrir', contaGit)] },
        { id: 'a2', nome: 'Entrada com Google', desc: lista(S.d.google?.allowedDomains).join(', ') || 'Que domínios podem entrar.', estado: S.d.google?.clientId ? 'Ligado' : 'Por ligar', accoes: [ac('Configurar', entradaGoogle)] },
        { id: 'a5', nome: 'Pesquisa na internet', desc: 'Para decisões que dependem do que é verdade hoje.', estado: S.d.pesquisa?.ligada ? 'Ligada' : 'Por ligar', accoes: [ac('Configurar', ligarPesquisa)] },
        { id: 'a3', nome: 'Utilizadores', desc: conta(lista(S.d.utilizadores).length, 'conta', 'contas'), corpo: () => `<p class="m">${lista(S.d.utilizadores).map((u) => `${h(u.name)}, ${h({ super_admin: 'administrador', partner: 'parceiro', client: 'cliente' }[u.role] || u.role)}`).join('. ')}</p>`, accoes: [ac('Gerir', contasPlataforma)] },
        { id: 'a4', nome: 'Regras da casa e perguntas do canvas', desc: N().casa?.regras || 'O que entra em cada projecto novo.', accoes: [ac('Abrir', daCasa)] },
      ])) : comTexto('Só o administrador muda isto.', [], '')),
      'A minha conta': () => comTexto('Só você vê.', [], linhas([
        { id: 'c1', nome: 'Nome, email e password', desc: `${S.user?.name}, ${S.user?.email}`, accoes: [ac('Editar', mudarConta), ac('Mudar a password', mudarPassword)] },
        ...(S.user?.role === 'client' ? [] : [{ id: 'c2', nome: 'Chaves para ligar o Claude', desc: 'Cada chave tem o acesso da sua conta.', estado: conta(lista(S.d.chaves).length, 'chave', 'chaves'), accoes: [ac('Criar chave', () => janela('Criar uma chave', [{ id: 'label', nome: 'Para quê?', obrigatorio: true }], async (v) => { const r = await api('/auth/access-keys', { method: 'POST', body: v }); esquecer('chaves'); await carregar(); setTimeout(() => janela('Copie a chave agora', [{ id: 'k', nome: 'Só aparece uma vez', valor: r.key }], () => true, { botao: 'Já copiei' }), 0); }, { botao: 'Criar' })), ...lista(S.d.chaves).map((k) => ac(`Revogar ${k.label}`, () => confirmar(`Revogar «${k.label}»?`, 'O que usa esta chave deixa de entrar.', () => pedir(`/auth/access-keys/${encodeURIComponent(k.id)}`, { method: 'DELETE' }, 'Revogada.', 'chaves'), 'Revogar')))] }]),
        { id: 'c4', nome: 'Avisos', desc: 'O que aparece na sua página Hoje.', accoes: [S.pid && !N().cliente ? ac('Escolher avisos', escolherAvisos) : null] },
        { id: 'c5', nome: 'Para que serve cada página', accoes: [ac('Ver', visita)] },
        { id: 'c3', nome: 'Terminar sessão', desc: 'Neste aparelho.', accoes: [ac('Sair', sair)] },
      ])),
    },
  },
};
/** O que só se lê quando se abre esse separador. */
const FONTES_TAB = { 'Canvas/Sucesso e limites': ['intencao'], 'Plano/Temas': ['temas'], 'Desenho/Dados': [], 'Trabalho/Sugestões': ['sugestoes'], 'Definições/IA': ['claude', 'modelos', 'personas', 'ferramentas', 'instrucoes'], 'Definições/Plataforma': ['pesquisa', 'git', 'google', 'utilizadores'], 'Definições/A minha conta': ['chaves'] };

const ligacao = (u) => (/^https?:\/\//.test(u || '') ? u : '');
const mudarAlojamento = () => { const a = N().alojamento || {}; janela('Onde corre', [{ id: 'sitio', nome: 'Onde', valor: a.sitio, obrigatorio: true, ajuda: 'Exemplo: um servidor na Europa' }, { id: 'custo', nome: 'Quanto custa por mês', valor: a.custo }, { id: 'motivo', nome: 'Porquê este?', valor: a.motivo }, { id: 'teste', nome: 'Endereço do teste', valor: a.teste, ajuda: 'https://…' }, { id: 'producao', nome: 'Endereço da produção', valor: a.producao, ajuda: 'https://…' }], (v) => mudar('alojamento', v)); };
const editarProjecto = () => { const p = S.d.projecto; janela('O projecto', [{ id: 'name', nome: 'Nome', valor: p.name, obrigatorio: true }, { id: 'clientName', nome: 'Cliente', valor: p.clientName, ajuda: 'Vazio: é um projecto interno.' }, { id: 'description', nome: 'O que é, numa frase', valor: p.description }], (v) => pedir(P(), { method: 'PATCH', body: { ...v, projectType: v.clientName ? (p.projectType === 'interno' ? 'ideia' : p.projectType) : 'interno' } }, 'Guardado.', 'projecto').then(lerProjectos)); };
const estadoProjecto = (e, texto) => confirmar(e === 'lixo' ? `Apagar ${S.d.projecto.name}?` : `Arquivar ${S.d.projecto.name}?`, texto, async () => { await api(`${Q()}/nova/estado`, { method: 'POST', body: { estado: e } }); await lerProjectos(); ir({ pid: '' }); }, e === 'lixo' ? 'Apagar' : 'Arquivar');
const convidar = () => janela('Convidar para este projecto', [{ id: 'email', nome: 'Email', tipo: 'email', obrigatorio: true, ajuda: 'A pessoa já tem de ter conta na plataforma.' }, { id: 'role', nome: 'O que pode fazer', tipo: 'escolha', opcoes: [['client', 'Cliente: vê o que está pronto e responde'], ['partner', 'Parceiro: trabalha no projecto']] }], (v) => pedir(`${P()}/members`, { method: 'POST', body: v }, 'Já tem acesso.', 'projecto'), { botao: 'Convidar' });
