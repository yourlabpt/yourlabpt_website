/**
 * Nova plataforma, o modo «Guiado»: uma coisa de cada vez em cada página, tal como no
 * desenho aprovado. O modo «Tudo» está em paginas.js. A referência é docs/nova/ESPECIFICACAO.md.
 */
/* eslint-disable no-unused-vars, no-undef */
const elo = (nome, fn) => `<button type="button" class="elo" ${faz(fn)}>${h(nome)}</button>`;
const campoDe = (id) => String(document.getElementById(id)?.value || '').trim();
const verTudo = (tab) => ir(tab ? { tab } : { vista: 'tudo' });
/** Uma linha que se abre com um toque, sem acções por baixo. */
const linhaSimples = (nome, lado, fn, desc = '', cls = '') => `<button type="button" class="r" ${faz(fn)}><span>${nome}${desc ? `<br><span class="m">${h(desc)}</span>` : ''}</span><span class="lado ${cls || 'm'}">${h(lado)}</span></button>`;

// ---- hoje ------------------------------------------------------------------------------
/** Em que ponto está um subprojecto, na frase que mais pede uma pessoa. */
function estadoSub(s) {
  const dele = lista(S.d.tarefas).filter((t) => subDe(t.id) === s.id);
  const rever = dele.filter((t) => t.status === 'waiting_review').length;
  if (rever) return rever === 1 ? 'Uma mudança para rever' : `${rever} mudanças para rever`;
  if (dele.some((t) => t.status === 'waiting_input')) return 'Uma pergunta à espera';
  if (lista(N().abertas).some((d) => d.sub === s.id)) return 'Uma decisão à espera';
  if (N().problemas.some((p) => p.sub === s.id && p.estado === 'aberto')) return 'Um problema aberto';
  if (!canvasDe(s.id).emUso) return canvasDe(s.id).rascunho ? 'Canvas em rascunho' : 'Sem canvas';
  return dele.some((t) => ['in_progress', 'ready', 'planned'].includes(t.status)) ? 'Em curso' : 'Sem trabalho à espera';
}
function cartaoAgora(l, nada) {
  const a = l.length ? l[S.saltar % l.length] : nada;
  return cartao(`<h2>${h(a.nome)}</h2>${a.desc ? `<p>${h(curto(a.desc, 260))}</p>` : ''}<div class="fila">${bt(a.botao, a.fazer, 'p')}${l.length > 1 ? bt('Agora não', () => { S.saltar += 1; desenhar(); }, 's') : ''}</div>`, 'foco');
}

// ---- canvas ----------------------------------------------------------------------------
/** As perguntas de agora: as que podem esperar ficam em Tudo. */
const seguidas = () => perguntas().filter((q) => !q.depois);
const respondida = (q) => Boolean(respostas()[q.id]?.texto) || respostas()[q.id]?.prova === 'perguntar';
const qAgora = () => { const l = seguidas(); if (S.qn !== null && S.qn !== undefined) return S.qn; const i = l.findIndex((q) => !respondida(q)); return i < 0 ? l.length : i; };
const passarQ = (i) => { S.edita = false; const l = seguidas(); S.qn = S.melhora ? i + 1 : (() => { const k = l.findIndex((q) => !respondida(q)); return k < 0 ? l.length : k; })(); if (S.qn >= l.length) S.melhora = false; desenhar(); };
/** Uma proposta para cada pergunta sem resposta. Ficam guardadas até alguém dizer se estão certas. */
const proporTodas = async () => proporPara(perguntas());
const proporPara = async (todas) => {
  const l = todas.filter((q) => !respondida(q) && !lerProposta(q));
  if (!l.length) throw new Error('Já há uma resposta ou uma proposta em todas.');
  avisar('A IA está a escrever as propostas…');
  const feitas = await Promise.all(l.map((q) => api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'proposta', pergunta: q.id, sub: S.sub } }).then((r) => [q.id, { texto: r.rascunho, assumi: r.assumi, confirmar: r.confirmar, run: r.runId }]).catch((e) => [q.id, '', e.message])));
  const boas = feitas.filter(([, t]) => t?.texto);
  if (!boas.length) throw new Error(feitas[0][2] || 'A IA não conseguiu propor nada. Responda à primeira pergunta e tente outra vez.');
  await mudar('canvas_propor', { sub: S.sub, itens: Object.fromEntries(boas.map(([k, t]) => [k, t])) }, { calado: true });
  avisar(`${conta(boas.length, 'proposta', 'propostas')}. São palpites: corrija o que não for verdade.`);
};
const propostaDe = (q) => { const p = N().propostas?.[S.sub]?.[q.id]; return typeof p === 'string' ? { texto: p } : p || null; };
const lerProposta = (q) => propostaDe(q)?.texto || '';
/** O que a IA adivinhou, e a pergunta que o confirma: lê-se antes de dizer que está certo. */
const notaProposta = (p) => (p ? `${p.assumi ? `<p class="m"><b>A IA assumiu:</b> ${h(p.assumi)}</p>` : ''}${p.confirmar ? `<p class="m"><b>Para confirmar, pergunte:</b> ${h(p.confirmar)}</p>` : ''}` : '');
/** O que a pessoa fez à proposta: usou-a, mudou-a (e a versão dela ensina), ou deitou-a fora. */
const contarProposta = (p, final) => { if (p?.run) respostaIA({ runId: p.run }, true, final && final !== p.texto ? { final } : {}); };
function guiadoCanvas() {
  const l = seguidas();
  const i = qAgora();
  const c = canvasDe(S.sub);
  const fim = S.sub ? `<p class="m">O que está no canvas de ${h(S.d.projecto?.name)} vale aqui também. Só se responde ao que é diferente.</p>` : '';
  if (i >= l.length) {
    return cartao(`<h2>O que pensamos agora</h2><div class="w">${perguntas().filter((q) => respondida(q)).map((q) => { const r = respostas()[q.id]; return `<div class="r"><span>${r.texto && !S.sub ? elo(q.nome, abrirNo(`razao:${q.id}`)) : `<b>${h(q.nome)}</b>`}<br>${h(r.texto || q.pergunta)}</span><span class="lado m ${r.prova === 'perguntar' || r.prova === 'caiu' ? 'av' : ''}">${PROVA[r.prova]}</span></div>`; }).join('')}</div><div class="fila">${c.rascunho ? bt('Pôr esta versão em uso', usarCanvas, 'p') : ''}${bt('Ver os requisitos', () => ir({ pag: 'Requisitos' }), c.rascunho ? 's' : 'p')}${bt('Melhorar as respostas', () => { S.qn = 0; S.melhora = true; desenhar(); }, 's')}</div>`) + fim;
  }
  const q = l[i];
  const r = respostas()[q.id] || {};
  const daIA = r.texto ? null : propostaDe(q);
  const prop = daIA?.texto || '';
  const t = r.texto || prop;
  const guardar = (texto, prova) => mudar('canvas_responder', { sub: S.sub, bloco: q.id, texto, ...(prova ? { prova } : {}) }, { calado: true });
  const certo = async () => { if (!r.texto) { contarProposta(daIA); await guardar(prop, 'por_provar'); } passarQ(i); };
  const naoSei = async () => {
    await guardar(t, 'perguntar');
    if (!doProjecto('clarificationQuestions').some((x) => x.question === q.pergunta && !x.answer && aqui(subDe(x.id)))) await pedir(`${P()}/questions`, { method: 'POST', body: { question: q.pergunta, context: `Canvas, ${q.nome}. Exemplo: ${q.exemplo}`, status: 'open' } }, 'Guardada em Perguntas, para levar a uma conversa.', 'projecto');
    passarQ(i);
  };
  const escrever = async () => { const v = campoDe('resposta'); if (!v) throw new Error('Escreva a sua resposta.'); contarProposta(daIA, v); await guardar(v, r.prova === 'provado' && v === r.texto ? 'provado' : 'por_provar'); passarQ(i); };
  const caixa = S.edita || !t
    ? `<textarea id="resposta" rows="3" aria-label="A sua resposta">${h(t)}</textarea><div class="fila">${bt('Guardar', escrever, 'p')}${btMelhorar(() => [{ sel: '#resposta', nome: q.pergunta, ajuda: `Exemplo: ${q.exemplo}`, padrao: 'canvas' }], `Canvas, ${q.nome}`)}${t ? '' : `${bt('Pedir à IA uma proposta', proporTodas, 's')}${bt('Não sei', naoSei, 's')}`}</div>`
    : `<div class="caixa"><p class="m">${r.texto ? 'A sua resposta' : 'Proposta, por confirmar'}</p><p>${h(t)}</p>${notaProposta(daIA)}</div><div class="fila">${bt('Está certo', certo, 'p')}${bt('Mudar', () => { S.edita = true; desenhar(); document.getElementById('resposta')?.focus(); }, 's')}${bt('Não sei', naoSei, 's')}${daIA?.run ? naoServe({ runId: daIA.run }, () => mudar('canvas_propor', { sub: S.sub, itens: { [q.id]: null } }, { calado: true })) : ''}</div>`;
  return cartao(`<p class="m">Pergunta ${i + 1} de ${l.length}</p><h2>${h(q.pergunta)}</h2>${caixa}<details><summary>Ver um exemplo</summary><p>${h(q.exemplo)}</p></details>`) + (!S.sub && !oPacote() && !Object.values(respostas()).some((x) => x?.texto) ? elo('Contar tudo de uma vez, e a IA preenche o projecto', preencher) : '') + fim;
}

// ---- requisitos ------------------------------------------------------------------------
const { lerPasso } = window.JornadaQuadro;
const SETA = '<svg class="seta" width="24" height="12" viewBox="0 0 24 12" aria-hidden="true"><path d="M0 6H17" stroke="#55555b" stroke-width="1.5"></path><path d="M16 1.5v9L23 6z" fill="#55555b"></path></svg>';
const faixa = (j) => `<div class="faixa">${j.passos.map((p, k) => { const x = lerPasso(p); const nosso = /^(o sistema|a aplicação|a plataforma)$/i.test(x.quem) || [S.d.projecto?.name, ...N().subs.map((s) => s.nome)].some((n) => n && x.quem.toLowerCase() === n.toLowerCase()); return `${k ? SETA : ''}<div class="x ${nosso ? 'nosso' : ''}">${x.quem ? `<b>${h(x.quem)}</b>` : ''}<span>${h(x.faz)}</span></div>`; }).join('')}</div>`;

// ---- decisões --------------------------------------------------------------------------
/** O que veio com uma peça por juntar decide-se na página dessa peça, e só uma vez. */
const naPeca = (id) => Boolean(id) && lista(S.d.tarefas).some((t) => t.id === id && t.change?.status === 'open');
/** O que espera por uma escolha, todo na mesma forma: uma pergunta e as suas opções. */
function porEscolher() {
  const abertas = lista(N().abertas).filter((d) => aqui(d.sub)).map((d) => {
    // Esperar é sempre uma das opções, mesmo numa decisão preparada antes de o ser.
    const ops = [...d.opcoes, ...(d.opcoes.some((o) => o.esperar) ? [] : [{ nome: 'Esperar', esperar: true, ganha: 'Não custa nada agora, e decide-se com mais informação.', custa: 'Fica por resolver até o sinal aparecer.' }])].sort((a, b) => Number(Boolean(a.esperar)) - Number(Boolean(b.esperar)) || Number(Boolean(b.recomendada)) - Number(Boolean(a.recomendada)));
    return { id: d.id, titulo: d.titulo, d, ops, opcoes: ops, nota: d.confirmar.length ? `Confirme na fonte antes de decidir: ${d.confirmar.join('; ')}.` : '', decidir: (k) => decidirAberta(d, ops[k], ops) };
  });
  if (S.sub) return abertas;
  return [...abertas,
    ...pendentes().filter((a) => !naPeca(a.task)).map((a) => ({ id: a.file, titulo: semMarcas(a.title), porque: fraseInteira(a.context, 260), mais: [ac('Ver outras opções', () => prepararOpcoes(a.title)), ac('Explicar', () => explicar(a.title, [a.context, a.decision, a.consequences].filter(Boolean).join('\n\n')))], opcoes: [{ nome: fraseInteira(a.decision || a.title, 220), texto: fraseInteira(a.consequences || '', 260), boa: true }, { nome: 'Não seguir por aqui', texto: 'Fica rejeitada, com o seu nome. A decisão continua por tomar.' }], decidir: (k) => decidirAdr(a, k === 0) })),
    ...propostas().filter((e) => !naPeca(e.workItemId)).map((e) => ({ id: e.updateId, titulo: `A IA quer: ${fraseInteira(e.proposal, 160)}`, opcoes: [{ nome: 'Aceitar', texto: e.rationale || 'Segue como a IA propõe.', boa: true }, { nome: 'Rejeitar', texto: 'A IA tem de encontrar outra maneira.' }], decidir: (k) => decidirProposta(e, k === 0) }))];
}
/** Escolher, com o motivo. «Esperar» é uma escolha como as outras: pede um sinal. */
function decidirAberta(d, o, ops) {
  if (o.esperar) return adiar(d.titulo, d.sinal, d.id);
  const ferr = pergunto('sair') && Ideias.ferramentasEm(`${o.nome} ${o.ganha}`, externosDoDesenho())[0];
  return janela('Porque escolhe esta?', [
    { id: 'motivo', nome: 'O motivo, numa ou duas frases', tipo: 'texto', obrigatorio: true, ajuda: 'É o que vai ler quem um dia a quiser mudar.' },
    ...(d.certeza === 'baixa' && pergunto('certeza') ? [{ id: 'falhar', nome: pergunta1('certeza'), tipo: 'texto', linhas: 2, ajuda: 'A certeza é baixa. Diga o que o faria mudar de ideias.', porque: 'certeza' }] : []),
    ...(ferr ? [{ id: 'sair', nome: pergunta1('sair'), tipo: 'texto', linhas: 2, ajuda: `O que teria de mexer para deixar ${ferr}. Pode ficar vazio.`, porque: 'sair' }] : []),
  ], (v) => gravarDecisao(d, o, ops, [v.motivo, v.falhar && `O que faria esta escolha falhar: ${v.falhar}`, v.sair && `Para sair desta ferramenta: ${v.sair}`].filter(Boolean).join('\n\n')), { botao: 'Decidir', texto: o.nome });
}
/** A escolha de uma pessoa: escreve-se no repositório e fica aceite, com o motivo. */
async function gravarDecisao(d, o, ops, motivo) {
  const path = await escreverDecisao({ titulo: o.nome, kind: 'estrutura', contexto: [d.titulo, d.serve && `Serve: ${d.serve}.`, `Opções vistas:\n${ops.filter((x) => !x.esperar).map((x) => `- ${x.nome}. A favor: ${x.ganha} Contra: ${x.custa}`).join('\n')}`, d.certeza && `Certeza quando se decidiu: ${CERTEZA[d.certeza]}.`, lista(o.fontes).length && `Lido em: ${o.fontes.map((x) => `${x.url}${x.data ? ` (${x.data})` : ''}`).join(', ')}`].filter(Boolean).join('\n\n'), decisao: `${o.nome}. ${motivo}`, custa: `${o.ganha} ${o.custa}` });
  await api(`${Q()}/workspace/decisions/rule`, { method: 'POST', body: { path, accepted: true } });
  respostaIA({ runId: S.runDec?.[d.id] }, true);
  await mudar('decisao_fechar', { id: d.id }, { calado: true });
  S.op = 0;
  esquecer('decisoes', 'pasta');
  avisar('Decidido. Fica escrito no repositório, com o motivo.');
  await carregar();
}
const tratadas = () => [...lista(S.d.decisoes?.entries).filter((e) => e.status === 'accepted' && e.source !== 'phase').map((e) => [e.proposal, 'fácil de mudar']), ...linhasTexto(N().casa?.regras).map((t) => [t.replace(/^[-*#]+\s*/, ''), 'regra da casa'])];
/** As propostas pequenas da IA, todas de uma vez: lêem-se na mesma janela onde se aceitam. */
const aceitarPropostas = () => { const l = propostas(); janela(`Aceitar ${l.length} propostas da IA?`, [], async () => { try { for (const id of new Set(l.map((e) => e.workItemId))) await api(`${Q()}/work-items/${encodeURIComponent(id)}/escolhas`, { method: 'POST', body: { ids: l.filter((e) => e.workItemId === id).map((e) => e.updateId), accepted: true } }); } finally { esquecer('decisoes', 'tarefas', 'historico'); await carregar(); } avisar('Aceites.'); }, { botao: 'Aceitar todas' }); document.querySelector('#janela h2').insertAdjacentHTML('afterend', filas(l.map((e) => h(e.proposal)))); };
const CERTEZA = { alta: 'alta', media: 'média', baixa: 'baixa' };
const paginaFonte = (x) => `<a href="${h(x.url)}" target="_blank" rel="noopener noreferrer">${h(curto(x.titulo || x.url, 60))}</a>${x.data ? `<br><span class="m">${h(quando(x.data) || x.data)}</span>` : ''}`;
/** O que é bom de um lado, o que é mau do outro, e de onde se sabe. */
function tabelaOpcoes(d, op) {
  const escolher = (k) => faz(() => { S.op = k; desenhar(); });
  return `<table class="tb-dec"><thead><tr><th scope="col">Opção</th><th scope="col">A favor</th><th scope="col">Contra</th><th scope="col">De onde vem</th></tr></thead><tbody>${d.ops.map((o, k) => `<tr class="${op === k ? 'sel' : ''}" ${escolher(k)}><th scope="row"><button type="button" class="escolha" aria-pressed="${op === k}" ${escolher(k)}>${h(o.nome)}</button>${o.recomendada ? '<span class="m">Recomendado</span>' : ''}</th><td data-t="A favor">${h(o.ganha)}</td><td data-t="Contra">${h(o.custa)}${o.quando ? `<br><span class="m">Serve quando: ${h(o.quando)}</span>` : ''}</td><td data-t="De onde vem">${o.esperar ? '<span class="m">É sempre uma opção</span>' : lista(o.fontes).length ? o.fontes.slice(0, 3).map(paginaFonte).join('<br>') : '<span class="m">Do que a IA sabe, sem página que o confirme</span>'}</td></tr>`).join('')}</tbody></table>`;
}
/** O que se foi saber por causa desta decisão: as perguntas feitas, e os testes pedidos. */
function descobertas(d) {
  const p = lista(d.perguntas).map((id) => doProjecto('clarificationQuestions').find((q) => q.id === id)).filter(Boolean);
  const t = lista(d.tarefas).map((id) => lista(S.d.tarefas).find((x) => x.id === id)).filter(Boolean);
  if (!p.length && !t.length) return '';
  return `<div class="w">${p.map((q) => linhaSimples(`<b>Perguntou:</b> ${h(curto(q.question, 160))}`, q.answer ? 'Respondida' : 'Ainda sem resposta', () => ir({ pag: 'Canvas' }).then(() => ir({ tab: 'Perguntas' })), q.answer, q.answer ? 'e ok' : 'm')).join('')}${t.map((x) => linhaSimples(`<b>Experimenta:</b> ${h(curto(x.title, 120))}`, estadoTarefa(x).label, () => ir({ pag: 'Trabalho', tarefa: x.id }))).join('')}</div>`;
}
/** Quatro maneiras de ter mais certeza, sem decidir às cegas. */
function descobrir(d) {
  const [a, b] = d.opcoes.filter((o) => !o.esperar);
  const cliente = S.d.projecto?.clientName;
  const perguntar = () => janela(cliente ? 'Perguntar ao cliente' : 'Perguntar a quem sabe', [{ id: 'question', nome: 'A pergunta, em palavras simples', tipo: 'texto', linhas: 3, valor: d.falta || d.titulo, obrigatorio: true }], async (v) => {
    const antes = new Set(doProjecto('clarificationQuestions').map((q) => q.id));
    const r = await api(`${P()}/questions`, { method: 'POST', body: { question: v.question, context: `Para decidir: ${d.titulo}`, status: 'open' } });
    const q = lista(r?.project?.clarificationQuestions).find((x) => !antes.has(x.id));
    if (q) await mudar('decisao_melhorar', { id: d.id, pergunta: q.id }, { calado: true, quieto: true });
    if (q && cliente) await mudar('mostrar_cliente', { id: q.id, sim: true }, { calado: true, quieto: true });
    esquecer('projecto', 'historico');
    avisar(cliente ? 'O cliente já a vê na página dele. A resposta aparece aqui.' : 'Guardada em Canvas, Perguntas. A resposta aparece aqui.');
    await carregar();
  }, { botao: 'Guardar a pergunta', texto: 'A resposta volta a esta decisão.' });
  const pesquisar = () => janela('Pesquisar mais', [{ id: 'mais', nome: 'O que falta saber?', tipo: 'texto', linhas: 2, valor: d.falta, obrigatorio: true }], async (v) => {
    const { inclina, ...o } = await pedirOpcoes(d.titulo, v.mais);
    (S.runDec = S.runDec || {})[d.id] = o.runId;
    await mudar('decisao_melhorar', { id: d.id, ...o }, { calado: true });
    avisar(o.pesquisou ? inclina || 'A tabela tem o que se encontrou hoje.' : 'A pesquisa na internet não está ligada, ou não encontrou nada. A IA pensou outra vez com o que sabe.');
  }, { botao: 'Pesquisar', texto: 'A pergunta sai para a internet. Não escreva nomes de clientes nem segredos.' });
  const experimentar = () => janela('Experimentar as duas', [{ id: 'ver', nome: 'O que quer comparar?', tipo: 'texto', linhas: 2, valor: d.falta, obrigatorio: true, ajuda: 'Exemplo: quanto demora o aviso a chegar' }], async (v) => {
    const t = await criarTarefa({ titulo: curto(`Experimentar: ${a.nome}, ou ${b.nome}`, 120), tamanho: 'low', texto: `Para decidir: ${d.titulo}\n\nFaça duas experiências muito pequenas, uma com cada opção, numa pasta à parte. Não ligue nada ao resto do código.\n1. ${a.nome}\n2. ${b.nome}\n\nO que comparar: ${v.ver}\n\nPronto quando:\n- as duas correm, com dados inventados\n- há uma tabela com o que se mediu em cada uma\n- diz qual das duas se portou melhor, e onde falhou cada uma`, sub: d.sub });
    await mudar('servir', { tarefa: t.id, serve: d.serve || d.titulo }, { calado: true, quieto: true });
    await mudar('decisao_melhorar', { id: d.id, tarefa: t.id }, { calado: true });
    avisar('A tarefa está em Trabalho.', ['Abrir', () => ir({ pag: 'Trabalho', tarefa: t.id })]);
  }, { botao: 'Criar a tarefa', texto: 'A IA faz dois testes pequenos, e você compara.' });
  const fingir = () => janela('Usar uma peça a fingir', [{ id: 'faz', nome: 'O que tem de parecer que funciona?', tipo: 'texto', linhas: 2, obrigatorio: true, ajuda: 'Exemplo: o aviso à dona aparece num ficheiro, em vez de sair por mensagem' }, { id: 'sinal', nome: 'O que tem de acontecer para decidir a sério?', padrao: 'sinal', valor: d.sinal, obrigatorio: true }], async (v) => {
    const t = await criarTarefa({ titulo: curto(`Peça a fingir: ${d.titulo}`, 120), tamanho: 'low', texto: `Ainda não se decidiu: ${d.titulo}\n\nPor agora, use uma peça a fingir: ${v.faz}\n\nPronto quando:\n- a aplicação funciona do princípio ao fim com a peça a fingir\n- a peça está atrás de uma fronteira clara: trocá-la pela verdadeira só mexe num sítio\n- nada nas regras do negócio sabe que ela é a fingir`, sub: d.sub });
    if (d.serve) await mudar('servir', { tarefa: t.id, serve: d.serve }, { calado: true, quieto: true });
    S.op = 0;
    await mudar('adiar', { titulo: d.titulo, sinal: v.sinal, sub: d.sub }, { calado: true, quieto: true });
    await mudar('decisao_fechar', { id: d.id }, { calado: true });
    avisar('A decisão espera pelo sinal, e a peça a fingir está em Trabalho.', ['Abrir', () => ir({ pag: 'Trabalho', tarefa: t.id })]);
  }, { botao: 'Criar a tarefa e adiar', texto: 'Continua já, e decide quando souber mais.' });
  return `<p><b>Não tem a certeza? Descubra assim:</b></p><div class="fila junta">${bt(cliente ? 'Perguntar ao cliente' : 'Perguntar a quem sabe', perguntar)}${bt('Pesquisar mais', pesquisar)}${a && b ? bt('Experimentar as duas', experimentar) : ''}${bt('Usar uma peça a fingir', fingir)}</div>`;
}
/** O que acontece enquanto ninguém escolhe. Esperar também tem um preço, e diz-se. */
const seNaoDecidir = (d = null) => `<p class="m"><b>Se não decidir agora.</b> Fica aqui à espera, e a IA segue com o mais simples que se possa desfazer.${d?.sinal ? ` Se puder esperar até ${h(sinalDito(d).replace(/\.$/, ''))}, adie com esse sinal.` : ''}</p>`;
/** Uma decisão com opções: para que serve, a tabela, a certeza, e só no fim os botões. */
function corpoDecisao(x, op) {
  const { d } = x;
  return `<div class="dec-corpo"><p class="m">${d.serve ? `Serve: ${h(d.serve)} ` : ''}${elo(d.serve ? 'Mudar' : 'Dizer que necessidade serve', () => escolherServe(d.serve, (serve) => mudar('decisao_melhorar', { id: d.id, serve }, { calado: true })))}</p>
${tabelaOpcoes(x, op)}
${d.certeza ? `<div class="certeza"><b>Certeza: ${CERTEZA[d.certeza]}</b>${d.falta ? `<p>Falta saber: ${h(d.falta)}</p>` : ''}${d.pesquisou ? '' : '<p class="m">Sem pesquisa na internet. Confirme preços e datas antes de decidir.</p>'}${pq('certeza')}</div>` : ''}${x.nota ? `<p class="m">${h(x.nota)}</p>` : ''}
${descobertas(d)}${descobrir(d)}${seNaoDecidir(d)}
<div class="fila">${bt(x.ops[op]?.esperar ? 'Esperar por um sinal' : 'Decidir', () => x.decidir(op), 'p')}${x.ops[op]?.esperar ? '' : bt('Adiar com um sinal', () => adiar(d.titulo, d.sinal, d.id), 's')}${bt('Explicar', () => explicar(d.titulo, d.opcoes.map((o) => `${o.nome}. Ganha: ${o.ganha} Custa: ${o.custa}`).join('\n\n')), 's')}${naoServe({ runId: S.runDec?.[d.id] }, async (motivo) => { avisar('A IA está a preparar outras…'); const { inclina, ...o } = await pedirOpcoes(d.titulo, `As opções anteriores não serviram: ${motivo}`); (S.runDec = S.runDec || {})[d.id] = o.runId; await mudar('decisao_melhorar', { id: d.id, ...o }, { calado: true }); }, 'Nenhuma serve, pedir outras')}</div></div>`;
}
/** Num projecto sem decisões: por onde começar, e o que o desenho já pede. */
function porOndeComecar() {
  const ja = [...N().adiadas, ...lista(N().abertas)].map((d) => d.titulo.toLowerCase());
  const feito = (id) => [...oPronto().agora, ...oPronto().espera].find((x) => x.id === id)?.ok;
  const l = [
    [feito('P2'), 'Usamos uma ferramenta que já existe, ou construímos?', 'Agora: é a primeira de todas.'],
    ...N().blocos.filter((b) => b.tipo === 'externo' && aqui(b.sub)).slice(0, 4).map((b) => [false, `Como nos ligamos a ${b.nome}, e com que se troca?`, 'O Desenho tem este serviço de fora.']),
    [false, 'Onde se guardam os dados?', 'Costuma poder esperar até haver dados a sério.'],
    [feito('E1'), 'Como entram as pessoas, e quem vê o quê?', 'Antes da primeira pessoa real.'],
    [feito('E3'), 'Onde corre, e quanto custa por mês?', 'Antes da primeira publicação.'],
  ].filter(([ok, t]) => !ok && !ja.includes(t.toLowerCase()));
  return l.length ? `<p>Estas são as primeiras a tomar. As que não são para já, adie com um sinal.</p><div class="w">${l.map(([, t, q]) => linhaSimples(`<b>${h(t)}</b>`, 'Abrir', () => prepararOpcoes(t), q)).join('')}</div>` : '';
}
/** As duas com que qualquer projecto nasce: são da casa, e não deste negócio. Vêm no fim. */
/** As da casa são um ponto de partida: não contam como trabalho à espera, em página nenhuma. */
const decisoesAEspera = () => porEscolher().filter((x) => !daCasa1(x));
const daCasa1 = (x) => /^(Monólito modular, SQLite até medir|Porque não uma ferramenta que já existe\?)$/.test(x.titulo);
/** Uma lista, e a que se abre decide-se ali mesmo. O que espera, e o que já se decidiu, fica em baixo. */
/** Uma decisão tomada só vale enquanto o código a cumpre. Diz-se o que a plataforma confirmou, e o que ninguém confirma. */
const verificarDecisoes = async () => { avisar('A confirmar no código…'); esquecer('deriva'); await ler('deriva'); desenhar(); avisar(falhou('deriva') ? `Não consegui confirmar: ${S.d.falhas.deriva}` : 'Confirmado no código.', null, Boolean(falhou('deriva'))); };
function cartaoCumpridas() {
  const l = lista(S.d.decisoes?.adrs).filter((a) => a.status === 'accepted');
  if (!l.length) return '';
  const diz = (a) => { const f = S.d.deriva ? cumpreSe(a) : ''; return !S.d.deriva ? ['Por verificar', 'm'] : /não a cumpre/.test(f) ? ['Não se cumpre', 'e av'] : f ? ['Cumpre-se', 'e ok'] : ['Sem verificação', 'm']; };
  const naOrdem = [...l].sort((a, b) => Number(diz(b)[0] === 'Não se cumpre') - Number(diz(a)[0] === 'Não se cumpre'));
  return cartao(`<div class="fila entre"><h3>Já tomadas, e a ser cumpridas?</h3>${bt('Verificar agora', verificarDecisoes)}</div><div class="w">${naOrdem.slice(0, 5).map((a) => { const [t, c] = diz(a); return linhaSimples(`<b>${h(curto(semMarcas(a.title), 120))}</b>`, t, () => (t === 'Não se cumpre' ? verTudo('Verificações') : verDecisao(a.file)), fraseInteira(a.decision, 130), c); }).join('')}</div>`, 'junto');
}
function guiadoDecisoes() {
  const todas = porEscolher();
  const l = todas.filter((x) => !daCasa1(x));
  // As da casa são um ponto de partida: não contam como trabalho à espera.
  const casa1 = todas.filter(daCasa1);
  const x1 = todas.find((x) => x.id === S.dec) || (S.dec === null ? null : l[0]);
  const op = S.op || 0;
  const t = tratadas();
  const tomadas = lista(S.d.decisoes?.adrs).filter((a) => a.status !== 'proposed').length;
  const adiadas = N().adiadas.filter((x) => aqui(x.sub)).sort((a, b) => Number(b.perguntar) - Number(a.perguntar));
  const simples = () => `<div class="dec-corpo">${x1.porque ? `<p>${h(x1.porque)}</p>` : ''}<div class="opcoes">${x1.opcoes.map((o, k) => `<button type="button" class="o" aria-pressed="${op === k}" ${faz(() => { S.op = k; desenhar(); })}><b>${h(o.nome)}</b>${o.boa ? ' <span class="m">Recomendado</span>' : ''}${o.texto ? `<br>${h(o.texto)}` : ''}</button>`).join('')}</div>${seNaoDecidir()}<div class="fila">${bt('Decidir', () => x1.decidir(op), 'p')}${lista(x1.mais).map((a) => bt(a.nome, a.fn, 's')).join('')}</div></div>`;
  const primeiras = l.length || tomadas ? '' : porOndeComecar();
  const uma = (x) => `<div class="linha"><button type="button" class="r" aria-expanded="${x === x1}" ${faz(() => { Object.assign(S, { dec: x === x1 ? null : x.id, op: 0 }); desenhar(); })}><span><b>${h(curto(x.titulo, 120))}</b>${x === x1 ? '' : `<br><span class="m">${h(x.d ? `${conta(x.opcoes.length, 'opção', 'opções')}${x.d.certeza ? `, certeza ${CERTEZA[x.d.certeza]}` : ''}` : daCasa1(x) ? 'Aceite, ou diga porque é diferente aqui' : x.mais ? 'Escrita no repositório, falta aceitar' : 'Aceitar ou rejeitar')}</span>`}</span><span class="lado m">${x === x1 ? 'Fechar' : 'Abrir'}</span></button>${x === x1 ? (x.d ? corpoDecisao(x, op) : simples()) : ''}</div>`;
  return falta('decisoes', 'as decisões')
    + cartao(`<div class="fila entre"><h2>${l.length ? `${l.length} para decidir agora` : primeiras ? 'Por onde começar' : 'Nada para decidir agora'}</h2>${bt('Nova decisão', () => prepararOpcoes(), 's')}</div>${l.length ? `<div class="w">${l.map(uma).join('')}</div>` : primeiras}${propostas().length > 1 && !S.sub ? elo(`Aceitar as ${propostas().length} propostas da IA de uma vez`, aceitarPropostas) : ''}`)
    + (adiadas.length ? cartao(`<h2>${adiadas.length === 1 ? '1 pode esperar' : `${adiadas.length} podem esperar`}</h2>${linhas(adiadas.map((d) => ({ id: d.id, nome: d.titulo, desc: `Volta quando ${sinalDito(d)}`, sub: d.sub, estado: d.perguntar ? 'Falta dizer se já aconteceu' : d.caro ? 'Fica mais caro com o tempo' : '', accoes: [ac('Já aconteceu, decidir agora', reabrirAdiada(d)), d.perguntar ? ac('Ainda não', () => mudar('adiada_ainda', { id: d.id })) : null, ac('Mudar o sinal, ou apagar', () => verTudo('Adiadas'))] })))}<div>${pq('acordar')}</div>`, 'junto') : '')
    + (casa1.length ? cartao(`<h3>Pontos de partida da casa</h3><p class="m">Valem em todos os projectos, até alguém dizer que aqui é diferente. Não esperam por si.</p><div class="w">${casa1.map(uma).join('')}</div>`, 'completo') : '')
    + cartaoCumpridas()
    + (tomadas || t.length ? cartao(`${tomadas ? linhaSimples('<b>Todas as tomadas</b>', tomadas, () => verTudo('Tomadas')) : ''}${t.length ? `<details><summary>A IA já tratou de ${conta(t.length, 'decisão', 'decisões')}</summary>${t.slice(0, 40).map(([a, b]) => `<div class="r"><span>${h(curto(a, 200))}</span><span class="lado m">${b}</span></div>`).join('')}</details>` : ''}`, 'junto') : '');
}

// ---- plano e trabalho ------------------------------------------------------------------
const faseAgora = () => { const f = lista(foto().phases).find((x) => !['done', 'closed'].includes(x.status)); return f ? `Fase ${f.number}: ${f.title}.` : doProjecto('phases')[0] ? `${doProjecto('phases')[0].name}.` : ''; };
const daquiAUmaSemana = () => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const doCiclo = (c) => tarefas().filter((t) => c.tarefas.includes(t.id));
function guiadoPlano() {
  const c = cicloAgora();
  if (!c) return cartao(`<p class="m">${h(`${faseAgora()} Ciclo ${N().ciclos.length + 1}.`.trim())}</p><h2>O que deve funcionar no fim da semana?</h2><textarea id="meta" rows="2" aria-label="Meta do ciclo" placeholder="Uma visita marcada pelo chat aparece na agenda."></textarea><label class="campo">A quem vai mostrar isto na sexta?<input class="i" id="mostrar" autocomplete="off" placeholder="Um nome chega. Se não houver ninguém, a meta é para si." /></label><p>Uma coisa que se consiga mostrar a funcionar. Cabem três tarefas: comece pela mais arriscada.</p>${pergunto('juntar') ? `<p class="m">${h(pergunta1('juntar'))} ${pq('juntar')}</p>` : ''}<div class="fila">${bt('Começar o ciclo', async () => { const meta = campoDe('meta'); if (!meta) throw new Error('Escreva a meta: o que alguém poderá fazer no fim?'); await mudar('ciclo_criar', { meta, ate: daquiAUmaSemana(), mostrar: campoDe('mostrar') }, { calado: true }); avisar('Ciclo começado. Peça agora a primeira mudança.'); await ir({ pag: 'Trabalho' }); }, 'p')}${btMelhorar(() => [{ sel: '#meta', nome: 'O que deve funcionar no fim da semana?', padrao: 'meta' }], 'A meta da semana')}${bt('Pedir à IA uma proposta', rascunhoDe('ciclo'), 's')}</div>`);
  // Primeiro o que falta, e do que falta o maior: se correr mal, ainda há semana.
  const peso = { high: 0, medium: 1, low: 2 };
  const l = doCiclo(c).sort((a, b) => Number(a.status === 'completed') - Number(b.status === 'completed') || (c.ordem ? c.tarefas.indexOf(a.id) - c.tarefas.indexOf(b.id) : (peso[a.complexity] ?? 1) - (peso[b.complexity] ?? 1)));
  const subir = (i) => () => { const o = l.map((t) => t.id); [o[i - 1], o[i]] = [o[i], o[i - 1]]; return mudar('ciclo_editar', { id: c.id, tarefas: [...o, ...c.tarefas.filter((x) => !o.includes(x))], ordem: true }, { calado: true }); };
  const feitas = l.filter((t) => t.status === 'completed').length;
  const acabou = l.length > 0 && feitas === l.length;
  const fora = tarefas().filter((t) => !c.tarefas.includes(t.id) && !t.canvasBox && !['completed', 'cancelled'].includes(t.status));
  return cartao(`<p class="m">${h(`${faseAgora()} Ciclo ${c.numero}${c.ate ? `, até ${new Date(`${c.ate}T12:00`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })}` : ''}.`.trim())}</p><h2>${h(c.meta)}</h2><p>${c.mostrar ? `Vai mostrá-la a <b>${h(c.mostrar)}</b>. ` : ''}${elo(c.mostrar ? 'Mudar a quem' : 'Dizer a quem a vai mostrar', () => janela('A quem vai mostrar isto?', [{ id: 'mostrar', nome: 'Um nome, ou quem é', valor: c.mostrar, padrao: '' }], (v) => mudar('ciclo_editar', { id: c.id, mostrar: v.mostrar }, { calado: true }), { texto: 'Uma meta que alguém vai ver acaba-se. O que essa pessoa disser vale mais do que a nossa opinião.' }))} ${c.serve ? `Serve: ${h(c.serve)} ` : ''}${elo(c.serve ? 'Mudar' : 'Dizer que necessidade serve', () => escolherServe(c.serve, (serve) => mudar('ciclo_editar', { id: c.id, serve }, { calado: true })))}</p><p>${l.length ? `${feitas} de ${conta(l.length, 'tarefa feita', 'tarefas feitas')}.` : 'Ainda não tem tarefas. Peça a primeira mudança.'}</p><div class="fila">${acabou ? '' : bt(l.length ? 'Ver o trabalho' : 'Pedir uma mudança', () => (l.length ? ir({ pag: 'Trabalho' }) : pedirMudanca()), 'p')}${bt('Fechar o ciclo', () => fecharCiclo(c), acabou ? 'p' : 's')}</div>`)
    + (l.length || fora.length ? cartao(`${l.length ? `<h3>Nesta semana, ${c.ordem ? 'pela sua ordem' : 'a maior primeiro'}</h3>${l.length > 3 ? `<p class="m">São ${l.length}. Com mais de três, é raro acabarem todas: ponha para depois as que não servem a meta.</p>` : ''}${linhas(l.map((t, i) => { const x = linhaTarefa(t); return i && t.status !== 'completed' ? { ...x, accoes: [ac('Subir', subir(i)), ...x.accoes] } : x; }))}` : ''}${fora.length ? `<h3>${fora.length === 1 ? 'Uma tarefa ainda não tem semana' : `${fora.length} tarefas ainda não têm semana`}</h3><p class="m">Só conta para a meta o que puser nesta semana.</p>${linhas(fora.slice(0, 12).map((t) => ({ id: `fs${t.id}`, nome: t.title, estado: estadoTarefa(t).label, accoes: [ac('Pôr nesta semana', () => porNaSemana(t.id).then(carregar)), ac('Abrir', () => ir({ pag: 'Trabalho', tarefa: t.id }))] })))}` : ''}`, 'junto') : '');
}
/** Porque existe uma tarefa, o que não pode partir, e o que a IA vai ler por causa dela. */
function porqueExiste(t, inteiro = false) {
  const regras = lista(N().regrasTodas).filter((r) => !r.sub || !subDe(t.id) || r.sub === subDe(t.id));
  const reqs = todosRequisitos().filter((r) => r.id && (lista(t.linkedRequirementIds).includes(r.id) || String(t.descriptionMarkdown || t.description || '').includes(r.id)));
  const serve = N().servem?.[t.id];
  const recebe = [regras.length && conta(regras.length, 'regra', 'regras'), reqs.length && conta(reqs.length, 'requisito', 'requisitos'), N().blocos.length && `o desenho, com ${conta(N().blocos.filter((b) => !b.pai).length, 'parte', 'partes')}`].filter(Boolean);
  const mudarServe = () => escolherServe(serve, (v) => mudar('servir', { tarefa: t.id, serve: v }, { calado: true }));
  const partes = [
    ['Serve', serve ? `${h(serve)}${inteiro ? ` ${elo('Mudar', mudarServe)}` : ''}` : elo('Dizer que necessidade serve', mudarServe)],
    regras.length ? ['Não pode partir', inteiro ? regras.map((r) => h(r.texto)).join('<br>') : `${h(curto(regras[0].texto, 90))}${regras.length > 1 ? `, e mais ${conta(regras.length - 1, 'regra', 'regras')}` : ''}`] : inteiro ? ['Não pode partir', elo('Ainda não há regras do negócio. Escrever a primeira', () => ir({ pag: 'Canvas', vista: 'quadro', cq: 'regras' }))] : null,
    recebe.length ? ['A IA recebe', `${h(recebe.length > 1 ? `${recebe.slice(0, -1).join(', ')} e ${recebe[recebe.length - 1]}` : recebe[0])}${inteiro ? ` ${pq('recebe')}` : ''}`] : null,
  ].filter(Boolean);
  return `<dl class="porque-tf">${partes.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
}
// ---- uma mudança: pedir, construir, rever ----------------------------------------------
const passosMudanca = (agora) => `<ol class="etapas" aria-label="Passos da mudança">${['Pedir', 'Construir', 'Rever'].map((x) => `<li ${x === agora ? 'aria-current="step"' : ''}>${x}</li>`).join('')}</ol>`;
const PEDIDOS = {
  pequena: { nome: 'Pequena', titulo: 'Mudança pequena.', porque: 'Não mexe no desenho. A IA faz e você revê.', botao: 'Enviar', exemplo: 'Avisar ao fim de 2 horas, e não de 24.', tamanho: 'low' },
  normal: { nome: 'Normal', titulo: 'Mudança normal.', porque: 'Há um dado novo, ou um ecrã novo. Leia o plano antes de enviar.', botao: 'Aprovar o plano e enviar', exemplo: 'Cada pessoa escolhe ao fim de quantas horas é avisada.', tamanho: 'medium' },
  grande: { nome: 'Grande', titulo: 'Mudança grande.', porque: 'Entra um serviço novo, um custo ou uma ligação nova. Decide-se primeiro no desenho.', botao: 'Decidir primeiro', exemplo: 'Avisar também por email.', tamanho: 'high' },
};
const pedidoVazio = () => ({ ...pedidoNovo(), ...rascunhoLocal(`mudanca:${S.pid}`) });
const guardarPedido = (p) => guardarRascunho(`mudanca:${S.pid}`, p && p.texto ? { texto: p.texto, serve: p.serve } : null);
const pedidoNovo = () => ({ serve: '', texto: '', tam: 'pequena', porque: '', titulo: '', onde: [], quando: [], adivinhei: [], naoMuda: [], liga: [], ligaveis: [], semIA: '', mao: '', lido: '' });
/** Põe na fila e começa logo. Se a IA ainda não está ligada, fica na fila e diz o que falta. */
const enviarIA = (t, fim) => mandarClaude(t, '/claude', {}, 'Enviado.', async () => { await fim(); if (S.user.role === 'super_admin') await comecarIA(t, fim, 'Enviado. A IA está a começar.')(); });
/** Começa onde o projecto diz. Se ele ainda não diz, no servidor, quando está pronto. */
const comecarIA = (t, fim, aviso = 'A IA está a começar.', outraVez = false) => async () => { await ler('claude', 'motores'); return mandarClaude(t, '/claude/run', S.d.claude?.ready === false && S.d.motores?.servidor.ready ? { onde: 'local', again: outraVez } : { again: outraVez }, aviso, fim)(); };
const pedirMudanca = () => pedirAlgo({ para: 'produto' });
/** A IA lê o pedido, liga-o ao que o projecto já diz, e junta o tamanho, onde pode mexer e como se sabe que está pronto. */
async function prepararPedido() {
  const p = S.ped;
  // Escrito uma vez, não se perde: nem se a IA falhar, nem se a página fechar.
  guardarPedido(p);
  avisar('A IA está a ler o pedido e o que o projecto já diz…');
  Object.assign(p, { mao: '', semIA: '' });
  try { const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'preparar', texto: p.texto, sub: S.sub } }); Object.assign(p, { run: r.runId, disse: [r.titulo, r.tamanho, ...lista(r.quando)].join('. '), tam: r.tamanho, porque: r.porque, titulo: r.titulo, onde: r.onde, quando: r.quando, adivinhei: lista(r.adivinhei), naoMuda: lista(r.naoMuda), liga: lista(r.liga), ligaveis: lista(r.ligaveis) }); avisar('Leia o que a IA juntou, e corrija o que não servir.'); } catch (e) {
    // Sem a IA, o pedido monta-se na mesma: juntam-se as linhas do projecto que falam das mesmas coisas, e a pessoa acaba.
    const l = await api(`${Q()}/nova/ligaveis`, { method: 'POST', body: { texto: p.texto, sub: S.sub } }).catch(() => null);
    Object.assign(p, { run: '', semIA: e.message, liga: lista(l?.sugeridas), ligaveis: lista(l?.itens) });
    avisar(`${e.message} Diga o tamanho, e como se sabe que está pronto.`, null, true);
  }
  // O que a pessoa ligou na mesa manda. A IA só junta o porquê de cada linha, e o que ela tirou não volta.
  if (p.daMesa) {
    const deles = new Map(p.liga.map((x) => [Fio.liso(x.nome), x]));
    p.liga = p.daMesa.map((x) => ({ ...x, porque: x.porque || deles.get(Fio.liso(x.nome))?.porque || '' }));
    const ja = new Set(p.liga.map((x) => Fio.liso(x.nome)));
    p.ligaveis = [...p.liga, ...p.ligaveis.filter((x) => !ja.has(Fio.liso(x.nome)))];
  }
  p.lido = p.texto;
  desenhar();
}
/** O pedido inteiro, como se guarda na tarefa e como a IA o recebe. O que se mudou à mão manda. */
const textoDoPedido = (p) => p.mao || PedidoTexto.montar({
  texto: p.texto, quando: p.quando, naoMuda: p.naoMuda, adivinhei: p.adivinhei, liga: p.liga,
  onde: p.onde.map((id) => bloco(id)).filter(Boolean).map((b) => `${b.nome}${b.ficheiros.length ? ` (${b.ficheiros.join(', ')})` : ''}`),
  ecra: todosEcras().find((e) => e.id === S.ecraPedido)?.ficheiro || '',
});
/** O que vai com o pedido, campo a campo: tira-se, junta-se, e vê-se porque lá está. */
function cartaoLigado(p) {
  const g = PedidoTexto.grupos(p.liga);
  const tirar = (x) => () => { p.liga = p.liga.filter((y) => y !== x); p.mao = ''; desenhar(); };
  const livres = p.ligaveis.filter((x) => !p.liga.some((y) => y.id === x.id));
  const juntar = (campo) => () => {
    const l = livres.filter((x) => x.campo === campo.id);
    janela(`Juntar: ${campo.nome.toLowerCase()}`, [{ id: 'qual', nome: 'Qual?', tipo: 'escolha', valor: l[0].id, opcoes: l.map((x) => [x.id, curto(x.nome, 90)]) }, { id: 'porque', nome: 'O que muda neste pedido?', padrao: '', ajuda: 'Pode deixar em branco.' }], (v) => { p.liga = [...p.liga, { ...l.find((x) => x.id === v.qual), porque: v.porque }]; p.mao = ''; desenhar(); }, { botao: 'Juntar' });
  };
  const faltam = PedidoTexto.CAMPOS.filter((c) => livres.some((x) => x.campo === c.id));
  const vazios = PedidoTexto.CAMPOS.filter((c) => !p.liga.some((x) => x.campo === c.id) && !p.ligaveis.some((x) => x.campo === c.id));
  // Já se escolheu na mesa: aqui só se diz quanto vai, e abre-se para confirmar.
  if (p.daMesa) return cartao(`<details id="pd-ligado"><summary><span><b>${conta(p.liga.length, 'coisa do projecto vai', 'coisas do projecto vão')} com o pedido</b> <span class="m">${h(g.map((c) => c.nome.toLowerCase()).join('; '))}</span></span></summary>${g.length ? `<div class="ligado">${g.map((c) => `<section><h4>${h(c.nome)}</h4>${c.itens.map((x) => `<div class="ligado-l"><div><b>${h(x.nome)}</b>${x.porque ? `<span>${h(x.porque)}</span>` : ''}</div>${bt('×', tirar(x), 'k', `aria-label="Tirar ${h(curto(x.nome, 60))}"`)}</div>`).join('')}</section>`).join('')}</div>` : ''}</details><div class="elos">${elo('Mudar o que vai, na mesa', () => abrirMesa({ texto: p.texto, saida: 'mudanca', itens: p.liga.map((x) => x.id) }))}</div>`, 'completo');
  return cartao(`<p class="m">${p.daMesa ? 'O que ligou na mesa' : p.semIA ? 'A IA não respondeu. Isto fala das mesmas coisas que o seu pedido' : 'O que a IA foi buscar ao projecto'}</p><h2>A que é que isto se liga</h2>${g.length ? `<div class="ligado">${g.map((c) => `<section><h4>${h(c.nome)}</h4>${c.itens.map((x) => `<div class="ligado-l"><div><b>${h(x.nome)}</b>${x.porque ? `<span>${h(x.porque)}</span>` : ''}${x.texto ? `<small>${h(curto(x.texto, 200))}</small>` : ''}</div>${bt('×', tirar(x), 'k', `aria-label="Tirar ${h(curto(x.nome, 60))}"`)}</div>`).join('')}</section>`).join('')}</div>` : '<p>A nada, por agora. A IA só recebe a sua frase e o que vai com todos os pedidos deste projecto.</p>'}
${faltam.length ? `<details class="dentro1"><summary>Juntar mais alguma coisa</summary><div class="fila junta">${faltam.map((c) => bt(c.nome, juntar(c))).join('')}</div></details>` : ''}${vazios.length ? `<p class="m">O projecto ainda não diz nada sobre: ${h(vazios.map((c) => c.nome.toLowerCase()).join('; '))}.</p>` : ''}`, 'completo');
}
/** O texto final. Lê-se antes de enviar, e é este que se envia. */
function cartaoEnviar(p, t, enviar) {
  const texto = textoDoPedido(p);
  const mudar1 = () => janela('Mudar o pedido à mão', [{ id: 'texto', nome: 'O que a IA vai receber', tipo: 'texto', padrao: '', linhas: 16, valor: texto, obrigatorio: true }], (v) => { p.mao = v.texto === textoDoPedido({ ...p, mao: '' }).trim() ? '' : v.texto; desenhar(); }, { botao: 'Ficar assim', texto: 'Se depois mudar alguma coisa em cima, o texto monta-se outra vez.' });
  const copiar = async () => { await navigator.clipboard.writeText(texto); avisar('Copiado.'); };
  return cartao(`<p class="m">É isto que se envia, palavra por palavra</p><h2>O pedido</h2>${p.quando.length ? '' : '<p class="av1">Falta dizer como se sabe que está pronto. É por aí que a IA sabe quando acabou.</p>'}<div class="pedido-inteiro dito" tabindex="0" role="region" aria-label="O pedido inteiro">${h(texto)}</div><p class="m">Com ele vão também as regras, as decisões e o desenho do projecto, como em todos os pedidos.${p.mao ? ' Este texto foi mudado à mão.' : ''}</p>
<div class="fila">${bt(t.botao, enviar, 'p')}${bt('Mudar à mão', mudar1, 's')}${p.mao ? bt('Voltar ao que se montou', () => { p.mao = ''; desenhar(); }, 's') : ''}${bt('Copiar', copiar)}</div>`, 'completo foco');
}
/** O que um pedido costuma dizer. É só uma ajuda para quem escreve: nunca impede de continuar. */
const DITO = [
  ['Para quem', (t) => N().pessoas.some((p) => t.includes(p.nome.toLowerCase())) || /\b(clientes?|don[oa]s?|equipa|quem|pessoas?|colegas?|recepcion\w+|gestor\w*|administrador\w*|visitantes?|eu|n[óo]s)\b/.test(t)],
  ['O que passa a acontecer', (t) => t.split(/\s+/).length > 5],
  ['O que não pode acontecer', (t) => /\b(n[ãa]o|nunca|sem|s[óo]|excepto|menos)\b/.test(t)],
];
const linhaDito = (t) => DITO.map(([nome, fn]) => { const ok = fn(String(t || '').toLowerCase()); return `<span class="${ok ? 'sim' : ''}"><b>${nome}</b> ${ok ? 'Dito' : 'Falta'}</span>`; }).join('');
document.addEventListener('input', (ev) => { if (ev.target.id === 'pedido') { const x = document.getElementById('dito'); if (x) x.innerHTML = linhaDito(ev.target.value); } });
function ecraPedir() {
  const p = S.ped || (S.ped = pedidoVazio());
  const t = PEDIDOS[p.tam];
  const pronto = p.lido && p.lido === p.texto;
  const texto = () => { p.texto = campoDe('pedido'); if (p.texto.length < 8) throw new Error('Escreva o que quer mudar, numa frase.'); };
  const ecra1 = todosEcras().find((e) => e.id === S.ecraPedido);
  const enviar = async () => {
    texto();
    if (p.texto !== p.lido) return prepararPedido();
    if (p.tam === 'grande') { const q = p.texto; await ir({ pag: 'Decisões', tarefa: '' }); return prepararOpcoes(q); }
    if (!p.quando.length) return corrigir();
    const x = await criarTarefa({ titulo: p.titulo || curto(p.texto, 120), tamanho: t.tamanho, texto: textoDoPedido(p) });
    const fica = [p.titulo, p.tam, ...p.quando].join('. ');
    if (p.run) respostaIA({ runId: p.run }, true, fica !== p.disse ? { final: fica } : {});
    if (p.serve || ecra1?.serve) await mudar('servir', { tarefa: x.id, serve: p.serve || ecra1.serve }, { calado: true, quieto: true });
    if (ecra1) await mudar('ecra_ligar', { id: ecra1.id, tarefa: x.id }, { calado: true, quieto: true });
    S.ecraPedido = '';
    await porNaSemana(x.id);
    guardarPedido(null);
    S.ped = null;
    await ir({ tarefa: x.id });
    return enviarIA(x, async () => { esquecer('tarefas'); S.d.aberta = null; await carregar(); })();
  };
  const corrigir = () => { p.texto = campoDe('pedido') || p.texto; const bl = N().blocos.filter((b) => !DE_FORA.includes(b.tipo) && (!S.sub ? !b.pai : b.sub === S.sub || b.pai === paiAgora())); janela('O que vai com o pedido', [{ id: 'quando', nome: 'Está pronto quando', tipo: 'texto', valor: p.quando.join('\n'), obrigatorio: true, ajuda: 'Um caso por linha. O que se vê a funcionar.' }, { id: 'naoMuda', nome: 'Não pode mudar', tipo: 'texto', padrao: '', linhas: 3, valor: lista(p.naoMuda).join('\n'), ajuda: 'Uma coisa por linha.' }, { id: 'serve', nome: 'Que necessidade serve?', tipo: 'escolha', valor: p.serve, opcoes: [['', 'Ainda não sei'], ...necessidades().map(([, t2]) => [t2, curto(t2, 90)])] }, ...bl.slice(0, 14).map((b) => ({ id: `o:${b.id}`, nome: `Pode mexer em ${b.nome}?`, tipo: 'escolha', valor: p.onde.includes(b.id) ? '1' : '', opcoes: [['', 'Não'], ['1', 'Sim']] }))], (v) => { const l = (x) => linhasTexto(x).map((y) => y.replace(/^[-*]\s*/, '')); p.serve = v.serve; p.quando = l(v.quando); p.naoMuda = l(v.naoMuda); p.onde = Object.keys(v).filter((k) => k.startsWith('o:') && v[k]).map((k) => k.slice(2)); p.lido = p.texto; p.mao = ''; desenhar(); }); };
  const semAdivinha = (i) => () => { const x = p.adivinhei[i]; janela('Como é, então?', [{ id: 'certo', nome: `A IA assumiu: ${x}`, tipo: 'texto', linhas: 2, padrao: '', obrigatorio: true }], (v) => { p.adivinhei = p.adivinhei.filter((_, k) => k !== i); p.texto = `${p.texto} ${v.certo}`; p.lido = p.texto; if (!p.quando.includes(v.certo)) p.quando = [...p.quando, v.certo]; p.mao = ''; guardarPedido(p); desenhar(); }, { botao: 'É assim' }); };
  const onde1 = p.onde.map((id) => bloco(id)?.nome).filter(Boolean);
  const fica = [...lista(p.naoMuda), ...(lista(N().regrasTodas).length ? [`${conta(N().regrasTodas.length, 'regra do negócio', 'regras do negócio')}, que nada pode partir`] : [])];
  const grupo = (nome, l, vazio) => `<div><h4>${nome}</h4>${l.length ? filas(l.map(h)) : `<p class="m">${vazio}</p>`}</div>`;
  return passosMudanca('Pedir')
    + cartao(`<h2>O que quer mudar?</h2><textarea id="pedido" rows="3" aria-label="Pedido" placeholder="${h(t.exemplo)}">${h(p.texto)}</textarea><div class="dito1" id="dito" aria-live="polite">${linhaDito(p.texto)}</div>${pronto ? '' : `<div class="fila">${bt('Preparar o pedido', enviar, 'p')}${btMelhorar(() => [{ sel: '#pedido', nome: 'O que quer mudar?', padrao: 'pedido' }], 'Um pedido')}</div><p class="m">A IA liga a sua frase ao que o projecto já diz, e mostra-lhe o pedido inteiro. Só se envia quando disser que sim.</p>`}`, 'completo')
    + (pronto ? cartao(`<p class="m">Foi isto que a IA percebeu</p><h2>${h(p.titulo || curto(p.texto, 120))}</h2><p><b>${t.titulo}</b> ${h(p.porque || t.porque)}</p><div class="percebi">${grupo('Vai mexer em', onde1, 'Ainda por dizer. A IA diz onde mexeu, na revisão.')}${grupo('Não vai mexer em', fica, 'Diga o que tem de ficar igual.')}${grupo('Está pronto quando', p.quando, 'Falta dizer.')}</div>${p.serve ? `<p class="m"><b>Serve:</b> ${h(p.serve)}</p>` : ''}${lista(p.adivinhei).length ? `<div class="alerta calma"><p><b>Isto a IA adivinhou.</b> Ninguém lho disse: confirme antes de ela começar.</p>${p.adivinhei.map((x, i) => `<div class="fila entre"><span>${h(x)}</span><span class="fila junta">${bt('Está certo', () => { p.adivinhei = p.adivinhei.filter((_, k) => k !== i); if (!p.quando.includes(x)) p.quando = [...p.quando, x]; p.mao = ''; desenhar(); })}${bt('Não é assim', semAdivinha(i))}</span></div>`).join('')}</div>` : ''}
${ecra1 ? `<p><b>Vai seguir o ecrã aprovado</b> «${h(ecra1.titulo)}». ${elo('Tirar', () => { S.ecraPedido = ''; p.mao = ''; desenhar(); })}</p>` : p.tam === 'normal' ? `<div class="caixa"><p><b>Primeiro o ecrã, depois o código.</b> Se isto muda o que alguém vê, desenhe-o antes: corrigir um desenho custa minutos.</p><div class="fila junta">${bt('Desenhar primeiro o ecrã', () => { S.ped = p; guardarPedido(p); return desenharEcra({ texto: p.texto }); })}${todosEcras().filter((e) => e.aprovado && !e.tarefa).slice(0, 3).map((e) => bt(`Usar «${curto(e.titulo, 34)}»`, () => { S.ecraPedido = e.id; p.mao = ''; desenhar(); })).join('')}</div></div>` : ''}
<div class="fila">${bt('Corrigir o que percebeu', corrigir, 's')}</div><details class="dentro1"><summary>O tamanho não é este?</summary><div class="fila junta" role="group" aria-label="Tamanho">${Object.entries(PEDIDOS).map(([k, x]) => bt(x.nome, () => { p.tam = k; p.porque = ''; desenhar(); }, 'k', `aria-pressed="${k === p.tam}"`)).join('')}</div></details>`, 'completo') + cartaoLigado(p) + cartaoEnviar(p, t, enviar) : '');
}

/** A IA parou numa pergunta: escolhe-se com um toque, escreve-se, ou manda-se seguir. */
function cartaoPergunta(t, q, relerT) {
  const p = PerguntaIA.separar(q.question, { opcoes: q.options, recomendada: q.recommended });
  const responder1 = async (answer) => { await api(`${W(t)}/answer`, { method: 'POST', body: { answer } }); S.op = 0; avisar('Enviada. A IA continua com a sua resposta.'); await relerT(); };
  const enviar = () => {
    const escrita = campoDe('resposta');
    const k = (S.op || 0) - 1;
    const opcao = p.opcoes[k];
    if (!escrita && !opcao) throw new Error(p.opcoes.length ? 'Escolha uma opção, ou escreva a resposta.' : 'Escreva a resposta, ou deixe a IA decidir.');
    return responder1([opcao && `Opção ${String.fromCharCode(65 + k)}: ${opcao}`, escrita].filter(Boolean).join(' '));
  };
  return cartao(`<h2>${h(p.pergunta)}</h2>${p.contexto ? `<p>${h(p.contexto)}</p>` : ''}${p.opcoes.length ? `<div class="opcoes" role="group" aria-label="Respostas possíveis">${p.opcoes.map((o, k) => `<button type="button" class="o" aria-pressed="${S.op === k + 1}" ${faz(() => { S.op = S.op === k + 1 ? 0 : k + 1; desenhar(); })}><b>${String.fromCharCode(65 + k)}.</b> ${h(o)}${k === p.recomendada ? ' <span class="m">Recomendada</span>' : ''}</button>`).join('')}</div>` : ''}${p.nota ? `<p class="m">${h(p.nota)}</p>` : ''}
<label class="campo">${p.opcoes.length ? 'Quer acrescentar alguma coisa, ou responder de outra maneira?' : 'A sua resposta'}<textarea id="resposta" rows="3" placeholder="Escreva como lhe sair"></textarea></label>
<div class="fila">${bt('Responder', enviar, 'p')}${bt('Decida você, e continue', () => responder1(PerguntaIA.SEGUE), 's')}${btMelhorar(() => [{ sel: '#resposta', nome: p.pergunta, ajuda: p.contexto, padrao: 'livre' }], t.title)}</div><p class="m">«Decida você» manda a IA escolher o mais simples, escrever a escolha nas decisões e acabar a tarefa. Aceita-a ou rejeita-a na revisão.</p>`, 'foco');
}
// ---- publicar e observar ---------------------------------------------------------------
/** O que a plataforma confirma sozinha, e o que só uma pessoa pode confirmar. */
function antesDePublicar(amb) {
  return [
    { id: 'ap1', nome: 'O servidor responde', ok: Boolean(ligadoServidor(amb)), sim: 'o servidor responde', desc: ligadoServidor(amb) ? 'Perguntou por pedidos há menos de três minutos.' : 'Ainda não perguntou por pedidos.', accoes: [ac('Ligar o servidor', ligarPublicacao)] },
    { id: 'ap2', nome: 'Há uma versão para onde voltar', ok: comCommit(amb).length > 0 || N().publicacoes.some((p) => p.ambiente === amb && p.commit), sim: 'há volta atrás', desc: 'Conta a partir da segunda versão publicada por aqui.', accoes: [ac('Ver as versões', () => verTudo('Versões'))] },
    { id: 'ap3', nome: 'Nenhuma mudança à espera de revisão', ok: !lista(S.d.tarefas).some((t) => t.status === 'waiting_review'), sim: 'não há mudanças por rever', desc: 'O que não foi juntado não sai.', accoes: [ac('Ver o que está para rever', () => ir({ pag: 'Trabalho', tab: 'Para rever' }))] },
  ];
}
const verAntes = () => comTexto('A plataforma confirma o que consegue. O resto é consigo.', [ac('Verificar agora', async () => { esquecer('servidor', 'tarefas'); await ler('servidor', 'tarefas'); avisar('Verificado.'); desenhar(); })], linhas([...antesDePublicar('producao').map((x) => ({ ...x, estado: x.ok ? 'Passa' : 'Falta' })), ...N().confirmacoes.map((c, i) => ({ id: `cf${i}`, nome: c, desc: 'Só uma pessoa pode confirmar. Pergunta-se em cada publicação.', estado: 'Falta confirmar', accoes: [] }))]));
/** O que entrou no projecto depois da última versão: é o que a próxima leva. */
function cartaoProxima() {
  const u = N().publicacoes[0];
  const l = tarefas().filter((t) => t.change?.status === 'merged' && (!u || String(t.change.closedAt || t.updatedAt || '') > u.em));
  if (porLer('tarefas') || !l.length) return '';
  return cartao(`<h3>O que vai na próxima versão</h3><p class="m">${u ? `Juntado depois da versão ${h(u.versao)}.` : 'Ainda não saiu nenhuma.'} Ao publicar, diga-o para quem usa.</p><div class="w">${l.slice(0, 12).map((t) => linhaSimples(`<b>${h(curto(t.title, 110))}</b>`, 'Abrir', () => ir({ pag: 'Trabalho', tarefa: t.id }), N().servem?.[t.id] ? `Serve: ${N().servem[t.id]}` : '')).join('')}</div>`, 'junto');
}
/** Pela ordem em que se pensa: o que sai, se está pronto, e o que já saiu. Ligar o servidor é a última coisa, quando ainda falta. */
function guiadoPublicar() {
  const pronto1 = ordemAberta() || N().alojamento?.programa || antesDePublicar('teste')[0].ok || antesDePublicar('producao')[0].ok;
  const pubs = N().publicacoes;
  const versoes1 = pubs.length ? cartao(`<h3>O que já saiu</h3><div class="w">${pubs.slice(0, 4).map((p) => linhaSimples(`<b>Versão ${h(p.versao)}</b>`, p.ambiente === 'teste' ? 'Em teste' : 'No ar', () => verTudo('Versões'), `${quandoHora(p.em)}${p.notas ? `. ${curto(p.notas, 110)}` : ''}`)).join('')}</div>`, 'junto') : '';
  return cartaoEstado() + (pronto1 ? publicarAgora() + cartaoProxima() : cartaoProxima()) + versoes1 + (pronto1 ? '' : publicarAgora()) + cartaoPessoas();
}
function publicarAgora() {
  const pubs = N().publicacoes;
  const teste = pubs.find((p) => p.ambiente === 'teste');
  const prod = pubs.find((p) => p.ambiente === 'producao');
  const o = ordemAberta();
  vigiar();
  if (o) return cartao(`<h2>${o.estado === 'pedida' ? 'À espera do servidor' : 'O servidor está a trabalhar'}</h2><p>${ACCAO[o.accao]}${o.versao ? `, versão ${h(o.versao)}` : ''}, em ${nomeAmb(o.ambiente)}. ${ligadoServidor(o.ambiente) ? 'Esta página actualiza-se sozinha.' : 'Ainda não vi o servidor a perguntar por pedidos.'}</p><div class="fila">${ligadoServidor(o.ambiente) ? '' : bt('Ligar o servidor', ligarPublicacao, 'p')}${o.estado === 'pedida' ? bt('Cancelar', () => darOrdem({ id: o.id }, 'cancelar'), 's') : ''}</div>`);
  const mau = N().ordens[0]?.estado === 'falhou' ? N().ordens[0] : null;
  if (mau) return cartao(`<h2>Falhou: ${ACCAO[mau.accao].toLowerCase()}${mau.accao === 'repor' ? '' : ` em ${nomeAmb(mau.ambiente)}`}</h2><p>Confirme se o que estava no ar continua a funcionar, antes de tentar outra vez.</p><div class="fila">${bt('Ver o que aconteceu', () => ir({ pag: 'Observar', tab: 'Problemas' }), 'p')}${bt('Tentar outra vez', () => (mau.accao === 'publicar' ? publicarEm(mau.ambiente) : ir({ tab: 'Ambientes' })), 's')}</div>${mau.saida ? `<details><summary>O que o servidor disse</summary><pre>${h(mau.saida)}</pre></details>` : ''}`, 'laranja');
  if (prod && (!teste || prod.em >= teste.em) && !S.outraVersao) {
    const antes = comCommit('producao')[0];
    return cartao(`<h2>Publicado</h2><p>A versão ${h(prod.versao)} está em produção, desde ${h(quando(prod.em))}. Se registar um problema, aparece em Hoje.</p><div class="fila">${bt('Voltar a Hoje', () => ir({ pag: 'Hoje' }), 'p')}${antes ? bt('Voltar à versão anterior', () => voltarA(antes), 's') : ''}${bt('Publicar outra versão', () => { S.outraVersao = true; desenhar(); }, 's')}</div>`, 'verde');
  }
  const amb = teste && (!prod || teste.em > prod.em) && !S.outraVersao ? 'producao' : 'teste';
  const l = antesDePublicar(amb);
  const sim = l.filter((x) => x.ok).map((x) => x.sim);
  const a = N().alojamento || {};
  const onde = `<details><summary>Onde vai correr</summary><p>${a.sitio ? `${h(a.sitio)}${a.custo ? `, ${h(a.custo)}` : ''}. ${h(a.motivo || '')}` : 'Ainda não escolheu. O mais simples que chega é um servidor na Europa.'}</p><div class="fila">${bt(a.sitio ? 'Mudar' : 'Escrever a escolha', mudarAlojamento)}${bt('Comparar outras opções', () => pesquisarOpcoes('Onde alojar uma aplicação web pequena na Europa, e quanto custa por mês'))}</div></details>`;
  const frase = sim.length ? `A plataforma já confirmou: ${sim.join(', ').replace(/, ([^,]*)$/, ' e $1')}.` : 'A plataforma ainda não conseguiu confirmar nada.';
  // Há projectos que se publicam por um programa deles: aqui só se regista o que saiu.
  if (a.programa && !l[0].ok) return cartao(`<h2>Este projecto publica-se por ${h(a.programa)}</h2><p>A plataforma não o publica. Depois de publicar lá, registe aqui a versão, para o «No ar» dizer a verdade.</p><div class="fila">${N().publicacoes.some((p) => p.ambiente === 'producao') ? bt('Registar o que está no ar', () => registar('producao'), 'p') : `${bt('Dizer que versão já está no ar', registarAntiga, 'p')}${bt('Registar uma que saiu agora', () => registar('producao'), 's')}`}${bt('Registar o que está em teste', () => registar('teste'), 's')}${bt('Publicar antes por aqui', ligarPublicacao, 's')}</div>${onde}`, 'foco');
  if (!l[0].ok) return cartao(`<h2>Falta ligar o servidor de ${nomeAmb(amb)}</h2><p>É ele que vem buscar o pedido e publica. A plataforma não entra nele.</p><div class="fila">${bt('Ligar o servidor', ligarPublicacao, 'p')}${bt('Já publiquei à mão', () => registar(amb), 's')}${bt('Publica-se por outro programa', () => janela('Que programa publica este projecto?', [{ id: 'programa', nome: 'O nome dele', obrigatorio: true, padrao: '', ajuda: 'Exemplo: o painel do próprio servidor' }], (v) => mudar('alojamento', v), { texto: 'A plataforma deixa de pedir para ligar o servidor, e passa a perguntar o que saiu.' }), 's')}</div>${onde}`);
  return cartao(`<h2>Pronto para publicar${amb === 'teste' ? ' em teste' : ''}</h2><p>${h(frase)}</p><p><b>Só falta você:</b> ${amb === 'teste' ? 'vai para o teste, com dados inventados. Quer experimentar?' : 'experimentou a mudança no seu telemóvel?'}</p><div class="fila">${bt('Sim, publicar', () => { S.outraVersao = false; return publicarEm(amb); }, 'p')}${bt('Ainda não', () => verTudo('Antes de publicar'), 's')}${amb === 'producao' && ligacao(a.teste) ? bt('Abrir o teste', ligacao(a.teste), 's', 'target="_blank" rel="noopener"') : ''}</div>${onde}`);
}

const CASOS = [['Pedem uma coisa nova', 'Canvas'], ['Está lento', 'Decisões'], ['Um fornecedor mudou preços ou regras', 'Decisões'], ['O código e o desenho não batem certo', 'Desenho', 'Desenho e código'], ['Uma biblioteca tem uma falha de segurança', 'Trabalho'], ['Funciona, mas ninguém usa', 'Canvas']];
const ESTADO_PROMESSA = { cumpre: ['Cumpre', 'ok'], falha: ['Não cumpre', 'av'], medir: ['A medir', ''], sem: ['Sem ligação', ''] };
/** O que se prometeu a quem usa, ao lado do que se mede. Cinzento quer dizer que não se sabe. */
function cartaoPromessas() {
  const l = todosRequisitos().filter((r) => etiquetaReq(r).id === 'qualidade' && !['test_case', 'out_of_scope'].includes(r.type));
  const ligado = Boolean(ligacao(N().alojamento?.producao));
  if (!l.length) return cartao(`<h3>O que se prometeu a quem usa</h3><p>Ainda não há promessas escritas: em quanto tempo responde, quanto tempo está no ar, quantos erros se aceitam.</p>${bt('Escrever a primeira', async () => { await ir({ pag: 'Requisitos' }); R1.vista = 'req'; novoRequisitoAqui('', { type: 'non_functional' }, { etiqueta: 'qualidade' }); }, 's')}`, 'completo');
  const uma = (r) => { const m = Promessas.medir(r, N().sinais.pontos, { ligado }); const [t, cls] = ESTADO_PROMESSA[m.estado]; return linhaSimples(`<b>${h(r.title)}</b>`, m.estado === 'sem' ? m.agora : `${t}${m.estado === 'medir' ? '' : `: ${m.agora}`}`, async () => { await ir({ pag: 'Requisitos' }); R1.vista = 'req'; R1.chave = r.chave || r.id; desenhar(); }, `${r.measure ? `${r.measure}. ` : ''}${m.como}`, cls ? `e ${cls}` : 'm'); };
  const medidas = l.filter((r) => Promessas.medir(r, N().sinais.pontos, { ligado }).estado !== 'sem');
  const sem = l.filter((r) => !medidas.includes(r));
  return cartao(`<h3>O que se prometeu a quem usa</h3>${medidas.length ? `<div class="w promessas">${medidas.slice(0, 12).map(uma).join('')}</div>` : '<p>Nenhuma se consegue medir ainda. Escreva uma com um número: em quanto tempo responde, ou quanto tempo está no ar.</p>'}${sem.length ? `<details class="w"><summary>${conta(sem.length, 'promessa que ninguém mede', 'promessas que ninguém mede')}</summary><div class="w promessas">${sem.slice(0, 30).map(uma).join('')}</div></details>` : ''}<p class="m">Cinzento quer dizer que não se sabe. Só fica verde com um número medido.</p>`, 'completo');
}
/** As lições das semanas e dos problemas. As que se repetem passam a regra, e a IA lê-as sempre. */
function cartaoLicoes() {
  const casa = String(N().casa?.regras || '').toLowerCase();
  const l = [...N().problemas.filter((p) => p.licao && aqui(p.sub)).map((p) => [p.licao, `Do problema «${curto(p.titulo, 60)}»`]), ...N().ciclos.filter((c) => c.licao).map((c) => [c.licao, `Da semana ${c.numero}`]), ...lista(N().licoes).filter((x) => aqui(x.sub)).map((x) => [x.texto, `Escrita ${quando(x.em)}, por ${x.por}`])].slice(0, 12);
  const guardar = async () => { const t = campoDe('licao1'); if (!t) throw new Error('Escreva o que aprendeu, numa frase.'); await mudar('licao_guardar', { texto: t, sub: S.sub }); };
  const tornar = (t) => () => janela('Que regra é?', [{ id: 'texto', nome: 'A regra, numa frase', padrao: 'regra', valor: t, obrigatorio: true }, { id: 'onde', nome: 'Onde vale?', tipo: 'cartoes', valor: 'negocio', opcoes: [['negocio', 'Neste projecto', 'É uma regra do negócio. Nada a pode partir.'], ...(S.user.role === 'super_admin' ? [['casa', 'Em todos os projectos', 'É uma regra da casa: vai com cada tarefa da IA.']] : [])] }], async (v) => {
    if (v.onde !== 'casa') return mudar('regra_guardar', { texto: v.texto, de: 'Uma lição', sub: S.sub });
    const { casa: c } = await api('/nova-casa');
    await api('/nova-casa', { method: 'PUT', body: { regras: [c.regras, v.texto].filter(Boolean).join('\n') } });
    esquecer('nova', 'casa');
    avisar('É uma regra da casa.');
    return carregar();
  }, { botao: 'Tornar regra' });
  return cartao(`<h3>O que aprendemos</h3><div class="enviar1"><label class="so-leitor" for="licao1">O que aprendeu?</label><input class="i" id="licao1" autocomplete="off" placeholder="Uma coisa que da próxima vez faria diferente" />${bt('Guardar', guardar, 's')}</div><div class="w">${l.map(([t, de]) => { const ja = casa.includes(t.toLowerCase()) || lista(N().regrasTodas).some((r) => r.texto.toLowerCase() === t.toLowerCase()); return ja ? `<div class="r"><span><b>${h(t)}</b><br><span class="m">${h(de)}</span></span><span class="lado e ok">Já é regra</span></div>` : linhaSimples(`<b>${h(t)}</b>`, 'Tornar regra', tornar(t), de); }).join('')}</div>`, 'junto');
}
/** Uma resposta certa não prova que está bem: diz-se quantas vezes se mediu, e desde quando. */
function dizMedido() {
  const l = N().sinais.pontos;
  const n = l.length;
  return `<h2>${n < 10 ? (n === 1 ? 'Respondeu na única vez que se mediu' : `Respondeu das ${n} vezes que se mediu`) : 'Está dentro dos limites'}</h2><p>${n < 10 ? 'Ainda é pouco para dizer que está sempre bem. ' : `Em ${n} medições, desde ${quando(l.at(-1).em)}. `}A última foi ${quandoHora(l[0].em)}.</p>`;
}
function guiadoObservar() {
  const p = N().problemas.find((x) => x.estado === 'aberto' && aqui(x.sub));
  const mau = S.sub ? null : sinaisMaus()[0];
  const topo = p ? cartao(`<h2>${h(p.titulo)}</h2><p>${h(curto(p.detalhe || `Aberto ${quando(p.em)}.`, 260))}</p>${bt('Ver o que aconteceu', async () => { S.lin = ''; await ir({ tab: 'Problemas' }); S.lin = p.id; desenhar(); }, 'p')}`, 'laranja')
    : mau ? cartao(`<h2>${h(mau.nome)}: acima do limite</h2><p>${h(mau.desc)}</p>${bt('Ver o que aconteceu', () => verTudo('Sinais'), 'p')}`, 'laranja')
      : N().sinais.pontos.length ? cartao(`${dizMedido()}<div class="fila">${bt('Ver os sinais', () => verTudo('Sinais'), 'p')}${bt('Registar um problema', () => novoProblema(), 's')}</div>`, 'verde')
        // Sem números não se sabe se está bem: nem verde, nem vermelho.
        : cartao(`<h2>Ninguém está a medir</h2><p>Não se sabe se está tudo bem. ${ligacao(N().alojamento?.producao) ? 'O endereço já está escrito: falta abri-lo.' : 'Escreva em Publicar o endereço da aplicação, para a ver daqui.'}</p><div class="fila">${ligacao(N().alojamento?.producao) ? bt('Abrir a produção agora', verAgora('producao'), 'p') : bt('Escrever o endereço', mudarAlojamento, 'p')}${bt('Registar um problema', () => novoProblema(), 's')}</div>`);
  // Cada sinal abre a decisão que está por trás dele, quando há uma.
  const atras = { 'Está lento': ['lent', 'demora', 'rápid', 'servidor', 'aloja', 'base de dados', 'guardam os dados'], 'Um fornecedor mudou preços ou regras': [...externosDoDesenho(), 'fornecedor', 'preço'] };
  return topo + cartaoPromessas() + cartaoCusto() + cartaoLicoes() + cartao(`<h3>${p || mau ? 'Aconteceu outra coisa?' : 'Aconteceu alguma coisa?'}</h3><div class="w">${CASOS.map(([nome, pag, tab]) => { const d = atras[nome] && decisaoSobre(atras[nome]); return linhaSimples(h(nome), d ? `abrir «${curto(d.titulo, 46)}»` : `voltar a ${pag}`, d ? d.abrir : () => ir(tab ? { pag, tab } : { pag })); }).join('')}</div>`, 'junto');
}
