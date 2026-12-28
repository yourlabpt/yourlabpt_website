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
  return cartao(`<h2>${h(a.nome)}</h2>${a.desc ? `<p>${h(curto(a.desc, 260))}</p>` : ''}<div class="fila">${bt(a.botao, a.fazer, 'p')}${l.length > 1 ? bt('Agora não', () => { S.saltar += 1; desenhar(); }, 's') : ''}</div>`, 'ouro');
}
function guiadoHoje() {
  const nada = { nome: 'Nada à espera de si', desc: S.sub ? 'Pode pedir uma mudança, ou voltar a outro subprojecto.' : 'Pode pedir uma mudança, ou melhorar o canvas.', botao: 'Pedir uma mudança', fazer: pedirMudanca };
  const s = N().subs.find((x) => x.id === S.sub);
  const subs = N().subs.filter((x) => !x.arquivado);
  // Num projecto inteiro manda o caminho: um passo, um botão. O resto que espera vem por baixo, em linhas.
  const pecas = new Set(aConstrucao().paraVer.map((t) => `e:${t.id}`));
  const mais = S.sub ? [] : aEspera().filter((x) => !['e:pacote', ...(porComecar() ? ['e:canvas'] : [])].includes(x.id) && !pecas.has(x.id));
  // Decidir antes do código só pesa enquanto não há código: depois, uma peça diz mais do que uma lista.
  const pronto1 = aConstrucao().pecas.length ? '' : cartaoPronto();
  if (S.sub) return cartaoAgora(aEspera().filter((x) => x.id !== 'e:pacote'), nada) + cartaoAcordar() + cartao(`<h3>${h(s.nome)}</h3><p>${h(s.frase || 'Falta dizer, numa frase, o que faz.')}</p><p class="m">Estado: ${h(estadoSub(s))}</p>`);
  return cartaoCaminho()
    + (mais.length ? cartao(`<h3>Também à sua espera</h3><div class="w">${mais.slice(0, 5).map((x) => linhaSimples(`<b>${h(curto(x.nome, 120))}</b>`, x.botao, x.fazer, curto(x.desc || '', 140))).join('')}</div>${mais.length > 5 ? elo(`Ver as ${mais.length}`, () => ir({ vista: 'tudo' })) : ''}`, 'junto') : '')
    + cartaoAcordar() + cartaoDoRepo(true)
    + `<details class="dobra"><summary>Mais sobre este projecto</summary>${N().ideia ? cartao(`<h3>O que contou</h3><p class="dito">${h(curto(N().ideia, 700))}</p>${bt('Ler e mudar', verIdeia, 's')}`) : ''}${oPacote() ? '' : cartaoPreencher()}${pronto1}${cartao(`<h3>Subprojectos</h3>${subs.length ? `<div class="w">${subs.map((x) => linhaSimples(`<b>${h(x.nome)}</b>`, estadoSub(x), () => ir({ sub: x.id, pag: 'Hoje' }))).join('')}</div>` : '<p class="m">Um projecto simples não precisa deles.</p>'}<div class="elos">${elo('Juntar um subprojecto', novoSub)}</div>`, 'junto')}</details>`;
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
    return cartao(`<h2>O que pensamos agora</h2><div class="w">${perguntas().filter((q) => respondida(q)).map((q) => { const r = respostas()[q.id]; return `<div class="r"><span><b>${h(q.nome)}</b><br>${h(r.texto || q.pergunta)}</span><span class="lado m ${r.prova === 'perguntar' || r.prova === 'caiu' ? 'av' : ''}">${PROVA[r.prova]}</span></div>`; }).join('')}</div><div class="fila">${c.rascunho ? bt('Pôr esta versão em uso', usarCanvas, 'p') : ''}${bt('Ver os requisitos', () => ir({ pag: 'Requisitos' }), c.rascunho ? 's' : 'p')}${bt('Melhorar as respostas', () => { S.qn = 0; S.melhora = true; desenhar(); }, 's')}</div>`) + fim;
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
    ...pendentes().filter((a) => !naPeca(a.task)).map((a) => ({ id: a.file, titulo: a.title, mais: [ac('Ver outras opções', () => prepararOpcoes(a.title)), ac('Explicar', () => explicar(a.title, [a.context, a.decision, a.consequences].filter(Boolean).join('\n\n')))], opcoes: [{ nome: curto(a.decision || a.title, 200), texto: a.consequences || '', boa: true }, { nome: 'Não seguir por aqui', texto: 'Fica rejeitada, com o seu nome. A decisão continua por tomar.' }], decidir: (k) => decidirAdr(a, k === 0) })),
    ...propostas().filter((e) => !naPeca(e.workItemId)).map((e) => ({ id: e.updateId, titulo: `A IA quer: ${curto(e.proposal, 150)}`, opcoes: [{ nome: 'Aceitar', texto: e.rationale || 'Segue como a IA propõe.', boa: true }, { nome: 'Rejeitar', texto: 'A IA tem de encontrar outra maneira.' }], decidir: (k) => decidirProposta(e, k === 0) }))];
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
/** Uma decisão com opções: para que serve, a tabela, a certeza, e só no fim os botões. */
function corpoDecisao(x, op) {
  const { d } = x;
  return `<div class="dec-corpo"><p class="m">${d.serve ? `Serve: ${h(d.serve)} ` : ''}${elo(d.serve ? 'Mudar' : 'Dizer que necessidade serve', () => escolherServe(d.serve, (serve) => mudar('decisao_melhorar', { id: d.id, serve }, { calado: true })))}</p>
${tabelaOpcoes(x, op)}
${d.certeza ? `<div class="certeza"><b>Certeza: ${CERTEZA[d.certeza]}</b>${d.falta ? `<p>Falta saber: ${h(d.falta)}</p>` : ''}${d.pesquisou ? '' : '<p class="m">Sem pesquisa na internet. Confirme preços e datas antes de decidir.</p>'}${pq('certeza')}</div>` : ''}${x.nota ? `<p class="m">${h(x.nota)}</p>` : ''}
${descobertas(d)}${descobrir(d)}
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
/** Uma lista, e a que se abre decide-se ali mesmo. O que espera, e o que já se decidiu, fica em baixo. */
function guiadoDecisoes() {
  const l = porEscolher();
  const x1 = l.find((x) => x.id === S.dec) || (S.dec === null ? null : l[0]);
  const op = S.op || 0;
  const t = tratadas();
  const tomadas = lista(S.d.decisoes?.adrs).filter((a) => a.status !== 'proposed').length;
  const adiadas = N().adiadas.filter((x) => aqui(x.sub)).sort((a, b) => Number(b.perguntar) - Number(a.perguntar));
  const simples = () => `<div class="dec-corpo"><div class="opcoes">${x1.opcoes.map((o, k) => `<button type="button" class="o" aria-pressed="${op === k}" ${faz(() => { S.op = k; desenhar(); })}><b>${h(o.nome)}</b>${o.boa ? ' <span class="m">Recomendado</span>' : ''}${o.texto ? `<br>${h(curto(o.texto, 220))}` : ''}</button>`).join('')}</div><div class="fila">${bt('Decidir', () => x1.decidir(op), 'p')}${lista(x1.mais).map((a) => bt(a.nome, a.fn, 's')).join('')}</div></div>`;
  const primeiras = l.length || tomadas ? '' : porOndeComecar();
  return falta('decisoes', 'as decisões')
    + cartao(`<div class="fila entre"><h2>${l.length ? `${l.length} para decidir agora` : primeiras ? 'Por onde começar' : 'Nada para decidir agora'}</h2>${bt('Nova decisão', () => prepararOpcoes(), 's')}</div>${l.length ? `<div class="w">${l.map((x) => `<div class="linha"><button type="button" class="r" aria-expanded="${x === x1}" ${faz(() => { Object.assign(S, { dec: x === x1 ? null : x.id, op: 0 }); desenhar(); })}><span><b>${h(curto(x.titulo, 120))}</b>${x === x1 ? '' : `<br><span class="m">${h(x.d ? `${conta(x.opcoes.length, 'opção', 'opções')}${x.d.certeza ? `, certeza ${CERTEZA[x.d.certeza]}` : ''}` : x.mais ? 'Escrita no repositório, falta aceitar' : 'Aceitar ou rejeitar')}</span>`}</span><span class="lado m">${x === x1 ? 'Fechar' : 'Abrir'}</span></button>${x === x1 ? (x.d ? corpoDecisao(x, op) : simples()) : ''}</div>`).join('')}</div>` : primeiras}${propostas().length > 1 && !S.sub ? elo(`Aceitar as ${propostas().length} propostas da IA de uma vez`, aceitarPropostas) : ''}`)
    + (adiadas.length ? cartao(`<h2>${adiadas.length === 1 ? '1 pode esperar' : `${adiadas.length} podem esperar`}</h2>${linhas(adiadas.map((d) => ({ id: d.id, nome: d.titulo, desc: `Volta quando ${sinalDito(d)}`, sub: d.sub, estado: d.perguntar ? 'Falta dizer se já aconteceu' : d.caro ? 'Fica mais caro com o tempo' : '', accoes: [ac('Já aconteceu, decidir agora', reabrirAdiada(d)), d.perguntar ? ac('Ainda não', () => mudar('adiada_ainda', { id: d.id })) : null, ac('Mudar o sinal, ou apagar', () => verTudo('Adiadas'))] })))}<div>${pq('acordar')}</div>`, 'junto') : '')
    + (tomadas || t.length ? cartao(`${tomadas ? linhaSimples('<b>Tomadas</b>', tomadas, () => verTudo('Tomadas')) : ''}${t.length ? `<details><summary>A IA já tratou de ${conta(t.length, 'decisão', 'decisões')}</summary>${t.slice(0, 40).map(([a, b]) => `<div class="r"><span>${h(curto(a, 200))}</span><span class="lado m">${b}</span></div>`).join('')}</details>` : ''}`, 'junto') : '');
}

// ---- plano e trabalho ------------------------------------------------------------------
const faseAgora = () => { const f = lista(foto().phases).find((x) => !['done', 'closed'].includes(x.status)); return f ? `Fase ${f.number}: ${f.title}.` : doProjecto('phases')[0] ? `${doProjecto('phases')[0].name}.` : ''; };
const daquiAUmaSemana = () => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const doCiclo = (c) => tarefas().filter((t) => c.tarefas.includes(t.id));
function guiadoPlano() {
  const c = cicloAgora();
  if (!c) return cartao(`<p class="m">${h(`${faseAgora()} Ciclo ${N().ciclos.length + 1}.`.trim())}</p><h2>O que deve funcionar no fim da semana?</h2><textarea id="meta" rows="2" aria-label="Meta do ciclo" placeholder="Uma visita marcada pelo chat aparece na agenda."></textarea><p>Uma coisa que se consiga mostrar a funcionar. Cabem três tarefas: comece pela mais arriscada.</p>${pergunto('juntar') ? `<p class="m">${h(pergunta1('juntar'))} ${pq('juntar')}</p>` : ''}<div class="fila">${bt('Começar o ciclo', async () => { const meta = campoDe('meta'); if (!meta) throw new Error('Escreva a meta: o que alguém poderá fazer no fim?'); await mudar('ciclo_criar', { meta, ate: daquiAUmaSemana() }, { calado: true }); avisar('Ciclo começado. Peça agora a primeira mudança.'); await ir({ pag: 'Trabalho' }); }, 'p')}${btMelhorar(() => [{ sel: '#meta', nome: 'O que deve funcionar no fim da semana?', padrao: 'meta' }], 'A meta da semana')}${bt('Pedir à IA uma proposta', rascunhoDe('ciclo'), 's')}</div>`);
  const l = doCiclo(c);
  const feitas = l.filter((t) => t.status === 'completed').length;
  const acabou = l.length > 0 && feitas === l.length;
  const fora = tarefas().filter((t) => !c.tarefas.includes(t.id) && !t.canvasBox && !['completed', 'cancelled'].includes(t.status));
  return cartao(`<p class="m">${h(`${faseAgora()} Ciclo ${c.numero}${c.ate ? `, até ${new Date(`${c.ate}T12:00`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })}` : ''}.`.trim())}</p><h2>${h(c.meta)}</h2><p>${c.serve ? `Serve: ${h(c.serve)} ` : ''}${elo(c.serve ? 'Mudar' : 'Dizer que necessidade serve', () => escolherServe(c.serve, (serve) => mudar('ciclo_editar', { id: c.id, serve }, { calado: true })))}</p><p>${l.length ? `${feitas} de ${conta(l.length, 'tarefa feita', 'tarefas feitas')}.` : 'Ainda não tem tarefas. Peça a primeira mudança.'}</p><div class="fila">${acabou ? '' : bt(l.length ? 'Ver o trabalho' : 'Pedir uma mudança', () => (l.length ? ir({ pag: 'Trabalho' }) : pedirMudanca()), 'p')}${bt('Fechar o ciclo', () => fecharCiclo(c), acabou ? 'p' : 's')}</div>`)
    + (l.length || fora.length ? cartao(`${l.length ? `<h3>Nesta semana</h3>${linhas(l.map(linhaTarefa))}` : ''}${fora.length ? `<h3>${fora.length === 1 ? 'Uma tarefa ainda não tem semana' : `${fora.length} tarefas ainda não têm semana`}</h3><p class="m">Só conta para a meta o que puser nesta semana.</p>${linhas(fora.slice(0, 12).map((t) => ({ id: `fs${t.id}`, nome: t.title, estado: estadoTarefa(t).label, accoes: [ac('Pôr nesta semana', () => porNaSemana(t.id).then(carregar)), ac('Abrir', () => ir({ pag: 'Trabalho', tarefa: t.id }))] })))}` : ''}`, 'junto') : '');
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
const pedidoNovo = () => ({ serve: '', texto: '', tam: 'pequena', porque: '', titulo: '', onde: [], quando: [], lido: '' });
/** Põe na fila e começa logo. Se a IA ainda não está ligada, fica na fila e diz o que falta. */
const enviarIA = (t, fim) => mandarClaude(t, '/claude', {}, 'Enviado.', async () => { await fim(); if (S.user.role === 'super_admin') await comecarIA(t, fim, 'Enviado. A IA está a começar.')(); });
/** Começa onde o projecto diz. Se ele ainda não diz, no servidor, quando está pronto. */
const comecarIA = (t, fim, aviso = 'A IA está a começar.', outraVez = false) => async () => { await ler('claude', 'motores'); return mandarClaude(t, '/claude/run', S.d.claude?.ready === false && S.d.motores?.servidor.ready ? { onde: 'local', again: outraVez } : { again: outraVez }, aviso, fim)(); };
const pedirMudanca = () => pedirAlgo({ para: 'produto' });
/** A IA lê o pedido e junta o tamanho, onde pode mexer e como se sabe que está pronto. */
async function prepararPedido() {
  const p = S.ped;
  // Escrito uma vez, não se perde: nem se a IA falhar, nem se a página fechar.
  guardarPedido(p);
  avisar('A IA está a ler o pedido e o desenho…');
  try { const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'preparar', texto: p.texto, sub: S.sub } }); Object.assign(p, { run: r.runId, disse: [r.titulo, r.tamanho, ...lista(r.quando)].join('. '), tam: r.tamanho, porque: r.porque, titulo: r.titulo, onde: r.onde, quando: r.quando }); avisar('Leia o que a IA juntou, e corrija o que não servir.'); } catch (e) { avisar(`${e.message} Diga o tamanho, e como se sabe que está pronto.`, null, true); }
  p.lido = p.texto;
  desenhar();
}
function ecraPedir() {
  const p = S.ped || (S.ped = pedidoVazio());
  const t = PEDIDOS[p.tam];
  const pronto = p.lido && p.lido === p.texto;
  const texto = () => { p.texto = campoDe('pedido'); if (p.texto.length < 8) throw new Error('Escreva o que quer mudar, numa frase.'); };
  const enviar = async () => {
    texto();
    if (p.texto !== p.lido) return prepararPedido();
    if (p.tam === 'grande') { const q = p.texto; await ir({ pag: 'Decisões', tarefa: '' }); return prepararOpcoes(q); }
    if (!p.quando.length) return corrigir();
    const nomes = p.onde.map((id) => bloco(id)).filter(Boolean);
    const x = await criarTarefa({ titulo: p.titulo || curto(p.texto, 120), tamanho: t.tamanho, texto: [p.texto, `Pronto quando:\n${p.quando.map((c) => `- ${c}`).join('\n')}`, nomes.length ? `Onde pode mexer: ${nomes.map((b) => `${b.nome}${b.ficheiros.length ? ` (${b.ficheiros.join(', ')})` : ''}`).join('; ')}.` : '', 'Se tiver de mudar o desenho: faça primeiro o resto, use o mais simples que se possa desfazer, e diga-o em decisões.'].filter(Boolean).join('\n\n') });
    const fica = [p.titulo, p.tam, ...p.quando].join('. ');
    if (p.run) respostaIA({ runId: p.run }, true, fica !== p.disse ? { final: fica } : {});
    if (p.serve) await mudar('servir', { tarefa: x.id, serve: p.serve }, { calado: true, quieto: true });
    await porNaSemana(x.id);
    guardarPedido(null);
    S.ped = null;
    await ir({ tarefa: x.id });
    return enviarIA(x, async () => { esquecer('tarefas'); S.d.aberta = null; await carregar(); })();
  };
  const corrigir = () => { p.texto = campoDe('pedido') || p.texto; const bl = N().blocos.filter((b) => !DE_FORA.includes(b.tipo) && (!S.sub ? !b.pai : b.sub === S.sub || b.pai === paiAgora())); janela('O que vai com o pedido', [{ id: 'quando', nome: 'Pronto quando', tipo: 'texto', valor: p.quando.join('\n'), obrigatorio: true, ajuda: 'Um caso por linha. O que se vê a funcionar, e o que não pode mudar.' }, { id: 'serve', nome: 'Que necessidade serve?', tipo: 'escolha', valor: p.serve, opcoes: [['', 'Ainda não sei'], ...necessidades().map(([, t2]) => [t2, curto(t2, 90)])] }, ...bl.slice(0, 14).map((b) => ({ id: `o:${b.id}`, nome: `Pode mexer em ${b.nome}?`, tipo: 'escolha', valor: p.onde.includes(b.id) ? '1' : '', opcoes: [['', 'Não'], ['1', 'Sim']] }))], (v) => { p.serve = v.serve; p.quando = linhasTexto(v.quando).map((x) => x.replace(/^[-*]\s*/, '')); p.onde = Object.keys(v).filter((k) => k.startsWith('o:') && v[k]).map((k) => k.slice(2)); p.lido = p.texto; desenhar(); }); };
  return passosMudanca('Pedir') + cartao(`<h2>O que quer mudar?</h2><div class="fila" role="group" aria-label="Tamanho">${Object.entries(PEDIDOS).map(([k, x]) => `<button type="button" class="s" aria-pressed="${k === p.tam}" ${faz(() => { p.texto = campoDe('pedido'); p.tam = k; p.porque = ''; desenhar(); })}>${x.nome}</button>`).join('')}</div><textarea id="pedido" rows="2" aria-label="Pedido" placeholder="${h(t.exemplo)}">${h(p.texto)}</textarea><p><b>${t.titulo}</b> ${h(p.porque || t.porque)}</p>${bt(pronto ? t.botao : 'Continuar', enviar, 'p')}<details ${pronto ? 'open' : ''}><summary>O que a IA junta ao pedido</summary><div class="r"><span>Que necessidade serve</span><span class="lado m">${h(p.serve || 'Por dizer')}</span></div>${lista(N().regrasTodas).length ? `<div class="r"><span>O que não pode partir</span><span class="lado m">${conta(N().regrasTodas.length, 'regra', 'regras')} do negócio</span></div>` : ''}<div class="r"><span>Onde pode mexer</span><span class="lado m">${h(p.onde.map((id) => bloco(id)?.nome).filter(Boolean).join(', ') || 'Por dizer')}</span></div><div class="r"><span>Pronto quando</span><span class="lado m">${p.quando.map(h).join('<br>') || 'Por dizer'}</span></div><div class="r"><span>Se faltar alguma coisa</span><span class="lado m">A IA procura no repositório, escolhe o mais simples, e diz-lhe na revisão.</span></div>${bt('Corrigir', corrigir)}</details>`);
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
<div class="fila">${bt('Responder', enviar, 'p')}${bt('Decida você, e continue', () => responder1(PerguntaIA.SEGUE), 's')}${btMelhorar(() => [{ sel: '#resposta', nome: p.pergunta, ajuda: p.contexto, padrao: 'livre' }], t.title)}</div><p class="m">«Decida você» manda a IA escolher o mais simples, escrever a escolha nas decisões e acabar a tarefa. Aceita-a ou rejeita-a na revisão.</p>`, 'ouro');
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
const guiadoPublicar = () => publicarAgora() + cartaoPessoas();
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
  if (!l[0].ok) return cartao(`<h2>Falta ligar o servidor de ${nomeAmb(amb)}</h2><p>É ele que vem buscar o pedido e publica. A plataforma não entra nele.</p><div class="fila">${bt('Ligar o servidor', ligarPublicacao, 'p')}${bt('Já publiquei à mão', () => registar(amb), 's')}</div>${onde}`);
  return cartao(`<h2>Pronto para publicar${amb === 'teste' ? ' em teste' : ''}</h2><p>${h(frase)}</p><p><b>Só falta você:</b> ${amb === 'teste' ? 'vai para o teste, com dados inventados. Quer experimentar?' : 'experimentou a mudança no seu telemóvel?'}</p><div class="fila">${bt('Sim, publicar', () => { S.outraVersao = false; return publicarEm(amb); }, 'p')}${bt('Ainda não', () => verTudo('Antes de publicar'), 's')}${amb === 'producao' && ligacao(a.teste) ? bt('Abrir o teste', ligacao(a.teste), 's', 'target="_blank" rel="noopener"') : ''}</div>${onde}`);
}

const CASOS = [['Pedem uma coisa nova', 'Canvas'], ['Está lento', 'Decisões'], ['Um fornecedor mudou preços ou regras', 'Decisões'], ['O código e o desenho não batem certo', 'Desenho', 'Desenho e código'], ['Uma biblioteca tem uma falha de segurança', 'Trabalho'], ['Funciona, mas ninguém usa', 'Canvas']];
function guiadoObservar() {
  const p = N().problemas.find((x) => x.estado === 'aberto' && aqui(x.sub));
  const mau = S.sub ? null : sinaisMaus()[0];
  const topo = p ? cartao(`<h2>${h(p.titulo)}</h2><p>${h(curto(p.detalhe || `Aberto ${quando(p.em)}.`, 260))}</p>${bt('Ver o que aconteceu', async () => { S.lin = ''; await ir({ tab: 'Problemas' }); S.lin = p.id; desenhar(); }, 'p')}`, 'laranja')
    : mau ? cartao(`<h2>${h(mau.nome)}: acima do limite</h2><p>${h(mau.desc)}</p>${bt('Ver o que aconteceu', () => verTudo('Sinais'), 'p')}`, 'laranja')
      : cartao(`<h2>Nada a subir</h2><p>${N().sinais.pontos.length ? 'O último sinal está dentro dos limites que escolheu.' : 'Ainda não há sinais. Escreva em Publicar o endereço da aplicação, para a ver daqui.'}</p><div class="fila">${bt('Ver os sinais', () => verTudo('Sinais'), 'p')}${bt('Registar um problema', () => novoProblema(), 's')}</div>`, 'verde');
  // Cada sinal abre a decisão que está por trás dele, quando há uma.
  const atras = { 'Está lento': ['lent', 'demora', 'rápid', 'servidor', 'aloja', 'base de dados', 'guardam os dados'], 'Um fornecedor mudou preços ou regras': [...externosDoDesenho(), 'fornecedor', 'preço'] };
  return topo + cartaoCusto() + cartao(`<h3>${p || mau ? 'Aconteceu outra coisa?' : 'Aconteceu alguma coisa?'}</h3><div class="w">${CASOS.map(([nome, pag, tab]) => { const d = atras[nome] && decisaoSobre(atras[nome]); return linhaSimples(h(nome), d ? `abrir «${curto(d.titulo, 46)}»` : `voltar a ${pag}`, d ? d.abrir : () => ir(tab ? { pag, tab } : { pag })); }).join('')}</div>`, 'junto');
}
