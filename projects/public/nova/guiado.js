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
  return cartaoPreencher() + (aEspera().some((x) => !['e:pacote', ...(porComecar() ? ['e:canvas'] : [])].includes(x.id)) || (!oPacote() && !porComecar()) ? cartaoAgora(aEspera().filter((x) => x.id !== 'e:pacote'), nada) : '') + cartaoPronto() + cartaoAcordar() + (s
    ? cartao(`<h3>${h(s.nome)}</h3><p>${h(s.frase || 'Falta dizer, numa frase, o que faz.')}</p><p class="m">Estado: ${h(estadoSub(s))}</p>`)
    : cartao(`<h3>Subprojectos</h3>${subs.length ? `<div class="w">${subs.map((x) => linhaSimples(`<b>${h(x.nome)}</b>`, estadoSub(x), () => ir({ sub: x.id, pag: 'Hoje' }))).join('')}</div>` : '<p class="m">Um projecto simples não precisa deles.</p>'}${elo('Juntar um subprojecto', novoSub)}`, 'junto'));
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
/** O que espera por uma escolha, todo na mesma forma: uma pergunta e as suas opções. */
function porEscolher() {
  const abertas = lista(N().abertas).filter((d) => aqui(d.sub)).map((d) => {
    // Esperar é sempre uma das opções, mesmo numa decisão preparada antes de o ser.
    const ops = [...d.opcoes, ...(d.opcoes.some((o) => o.esperar) ? [] : [{ nome: 'Esperar', esperar: true, ganha: 'Não custa nada agora, e decide-se com mais informação.', custa: 'Fica por resolver até o sinal aparecer.' }])].sort((a, b) => Number(Boolean(a.esperar)) - Number(Boolean(b.esperar)) || Number(Boolean(b.recomendada)) - Number(Boolean(a.recomendada)));
    return { id: d.id, titulo: d.titulo, d, ops, opcoes: ops, nota: d.confirmar.length ? `Confirme na fonte antes de decidir: ${d.confirmar.join('; ')}.` : '', decidir: (k) => decidirAberta(d, ops[k], ops) };
  });
  if (S.sub) return abertas;
  return [...abertas,
    ...pendentes().map((a) => ({ id: a.file, titulo: a.title, mais: [ac('Ver outras opções', () => prepararOpcoes(a.title)), ac('Explicar', () => explicar(a.title, [a.context, a.decision, a.consequences].filter(Boolean).join('\n\n')))], opcoes: [{ nome: curto(a.decision || a.title, 200), texto: a.consequences || '', boa: true }, { nome: 'Não seguir por aqui', texto: 'Fica rejeitada, com o seu nome. A decisão continua por tomar.' }], decidir: (k) => decidirAdr(a, k === 0) })),
    ...propostas().map((e) => ({ id: e.updateId, titulo: `A IA quer: ${curto(e.proposal, 150)}`, opcoes: [{ nome: 'Aceitar', texto: e.rationale || 'Segue como a IA propõe.', boa: true }, { nome: 'Rejeitar', texto: 'A IA tem de encontrar outra maneira.' }], decidir: (k) => decidirProposta(e, k === 0) }))];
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
const aceitarPropostas = () => { const l = propostas(); janela(`Aceitar ${l.length} propostas da IA?`, [], async () => { try { for (const e of l) await api(`${P()}/work-items/${encodeURIComponent(e.workItemId)}/decisions/${encodeURIComponent(e.updateId)}`, { method: 'POST', body: { accepted: true } }); } finally { esquecer('decisoes', 'tarefas', 'historico'); await carregar(); } avisar('Aceites.'); }, { botao: 'Aceitar todas' }); document.querySelector('#janela h2').insertAdjacentHTML('afterend', filas(l.map((e) => h(e.proposal)))); };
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
/** O trabalho em três faixas: o que espera por uma pessoa, o que a IA está a fazer, e o que falta começar. */
const FAIXAS = [['you', 'À sua espera', 'Nada à sua espera.'], ['ai', 'A IA está a fazer', 'A IA está parada.'], ['todo', 'Por fazer', 'Nada por fazer.']];
const PESO = { critical: 0, high: 1, medium: 2, low: 3 };
const BOTAO = { waiting_review: 'Rever', waiting_input: 'Responder' };
function cartaoTarefa(t, onde) {
  const e = estadoTarefa(t);
  const fim = async () => { esquecer('tarefas'); await carregar(); };
  const tags = [t.canvasBox && 'Canvas', cicloAgora()?.tarefas.includes(t.id) && 'Esta semana', { critical: 'Urgente', high: 'Prioridade alta' }[t.priority], !S.sub && nomeSub(subDe(t.id))].filter(Boolean);
  // Uma sessão parada na fila começa-se com o mesmo botão.
  const botao = onde === 'you' ? bt(BOTAO[t.status] || 'Ver porquê', () => abrirTrabalho(t), 'p') : onde === 'todo' && !t.canvasBox && t.status !== 'in_progress' ? bt('Começar com a IA', t.forClaude ? comecarIA(t, fim) : enviarIA(t, fim), 's') : '';
  return `<article class="tf"><button type="button" class="tf-abrir" ${faz(() => abrirTrabalho(t))}><b>${h(curto(t.title, 90))}</b>${onde === 'todo' && t.status !== 'in_progress' && !t.forClaude ? '' : `<span class="${onde === 'ai' ? 'anda' : 'm'}">${h(onde === 'ai' ? curto(e.next.replace(' — ', ', '), 90) : e.label)}</span>`}</button>${onde === 'todo' && !t.canvasBox ? porqueExiste(t) : ''}${tags.length || botao ? `<div class="fila entre"><span class="m">${tags.map(h).join(' · ')}</span>${botao}</div>` : ''}</article>`;
}
function guiadoTrabalho() {
  if (S.tarefa === 'nova') return ecraPedir();
  if (S.tarefa) return paginaTarefa();
  const semana = cicloAgora()?.tarefas || [];
  const ordem = (t) => (semana.includes(t.id) ? 0 : 10) + (PESO[t.priority] ?? 4);
  const feitas = tarefasDe('completed').length;
  const cabem = 6;
  return falta('tarefas', 'as tarefas') + `<div class="faixas">${FAIXAS.map(([k, nome, vazio]) => {
    const l = tarefas().filter((t) => TaskState.laneOf(t) === k).sort((a, b) => ordem(a) - ordem(b));
    return `<section aria-label="${nome}"><h3>${nome}${l.length ? ` <small>${l.length}</small>` : ''}</h3>${k === 'todo' ? '<form data-f="tarefa" class="tf-nova"><input class="i" name="titulo" autocomplete="off" aria-label="Nova tarefa" placeholder="Juntar uma tarefa" required /><button class="k" type="submit">Juntar</button></form>' : ''}${k === 'todo' ? perguntaSemana() : ''}${l.slice(0, cabem).map((t) => cartaoTarefa(t, k)).join('') || `<p class="m">${S.d.tarefas ? vazio : 'A ler…'}</p>`}${l.length > cabem ? elo(`Ver todas, ${l.length}`, () => verTudo(k === 'ai' ? 'IA a trabalhar' : 'Tarefas')) : ''}</section>`;
  }).join('')}</div>${feitas ? cartao(linhaSimples('<b>Feitas</b>', feitas, () => verTudo('Feitas')), 'junto') : ''}`;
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

// ---- uma mudança: pedir, construir, rever ----------------------------------------------
const passosMudanca = (agora) => `<ol class="etapas" aria-label="Passos da mudança">${['Pedir', 'Construir', 'Rever'].map((x) => `<li ${x === agora ? 'aria-current="step"' : ''}>${x}</li>`).join('')}</ol>`;
const PEDIDOS = {
  pequena: { nome: 'Pequena', titulo: 'Mudança pequena.', porque: 'Não mexe no desenho. A IA faz e você revê.', botao: 'Enviar', exemplo: 'Avisar ao fim de 2 horas, e não de 24.', tamanho: 'low' },
  normal: { nome: 'Normal', titulo: 'Mudança normal.', porque: 'Há um dado novo, ou um ecrã novo. Leia o plano antes de enviar.', botao: 'Aprovar o plano e enviar', exemplo: 'Cada pessoa escolhe ao fim de quantas horas é avisada.', tamanho: 'medium' },
  grande: { nome: 'Grande', titulo: 'Mudança grande.', porque: 'Entra um serviço novo, um custo ou uma ligação nova. Decide-se primeiro no desenho.', botao: 'Decidir primeiro', exemplo: 'Avisar também por email.', tamanho: 'high' },
};
const pedidoVazio = () => ({ serve: '', texto: '', tam: 'pequena', porque: '', titulo: '', onde: [], quando: [], lido: '' });
/** Põe na fila e começa logo. Se a IA ainda não está ligada, fica na fila e diz o que falta. */
const enviarIA = (t, fim) => mandarClaude(t, '/claude', {}, 'Enviado.', async () => { await fim(); if (S.user.role === 'super_admin') await comecarIA(t, fim, 'Enviado. A IA está a começar.')(); });
/** Começa onde o projecto diz. Se ele ainda não diz, no servidor, quando está pronto. */
const comecarIA = (t, fim, aviso = 'A IA está a começar.') => async () => { await ler('claude', 'motores'); return mandarClaude(t, '/claude/run', S.d.claude?.ready === false && S.d.motores?.servidor.ready ? { onde: 'local' } : {}, aviso, fim)(); };
const pedirMudanca = () => pedirAlgo({ para: 'produto' });
/** A IA lê o pedido e junta o tamanho, onde pode mexer e como se sabe que está pronto. */
async function prepararPedido() {
  const p = S.ped;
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
  return cartao(`<p class="m">${h(t.title)}</p><h2>${h(p.pergunta)}</h2>${p.contexto ? `<p>${h(p.contexto)}</p>` : ''}${p.opcoes.length ? `<div class="opcoes" role="group" aria-label="Respostas possíveis">${p.opcoes.map((o, k) => `<button type="button" class="o" aria-pressed="${S.op === k + 1}" ${faz(() => { S.op = S.op === k + 1 ? 0 : k + 1; desenhar(); })}><b>${String.fromCharCode(65 + k)}.</b> ${h(o)}${k === p.recomendada ? ' <span class="m">Recomendada</span>' : ''}</button>`).join('')}</div>` : ''}${p.nota ? `<p class="m">${h(p.nota)}</p>` : ''}
<label class="campo">${p.opcoes.length ? 'Quer acrescentar alguma coisa, ou responder de outra maneira?' : 'A sua resposta'}<textarea id="resposta" rows="3" placeholder="Escreva como lhe sair"></textarea></label>
<div class="fila">${bt('Responder', enviar, 'p')}${bt('Decida você, e continue', () => responder1(PerguntaIA.SEGUE), 's')}${btMelhorar(() => [{ sel: '#resposta', nome: p.pergunta, ajuda: p.contexto, padrao: 'livre' }], t.title)}</div><p class="m">«Decida você» manda a IA escolher o mais simples, escrever a escolha nas decisões e acabar a tarefa. Aceita-a ou rejeita-a na revisão.</p>`, 'ouro');
}
/** Uma tarefa aberta, no passo em que está. */
function paginaTarefa() {
  const t = S.d.aberta?.id === S.tarefa ? S.d.aberta : null;
  if (!t) return cartao(`<p>${S.d.aberta?.erro ? h(S.d.aberta.erro) : 'A abrir a tarefa…'}</p>`);
  const e = estadoTarefa(t);
  const rv = S.d.mudanca?.id === t.id ? S.d.mudanca : null;
  const run = TaskState.activeRun(t);
  const relerT = async () => { esquecer('tarefas', 'decisoes'); S.d.aberta = null; S.d.mudanca = null; await abrirTarefa(); await carregar(); };
  const post = (c, body, aviso) => async () => { await api(`${W(t)}${c}`, { method: 'POST', body }); avisar(aviso); await relerT(); };
  const campos = [{ id: 'title', nome: 'O que quer?', padrao: 'tarefa', valor: t.title, obrigatorio: true }, { id: 'descriptionMarkdown', nome: 'Como se sabe que está pronto?', tipo: 'texto', linhas: 8, valor: t.descriptionMarkdown, obrigatorio: true }, { id: 'complexity', nome: 'Tamanho', tipo: 'escolha', valor: t.complexity, opcoes: TAMANHO }];
  const editar = () => janela('Mudar a tarefa', campos, async (v) => { await api(T(t), { method: 'PATCH', body: v }); await relerT(); });
  const passar = (status) => async () => { await api(T(t), { method: 'PATCH', body: { status } }); await relerT(); };
  const pergunta = lista(t.questions).find((q) => q.question && !q.answer);
  const aRever = t.change?.status === 'open' && !t.forClaude;
  const aConstruir = !aRever && !pergunta && (run || t.forClaude);
  const pedido = `<details ${aRever || aConstruir ? '' : 'open'}><summary>O pedido</summary><p class="dito">${h(t.descriptionMarkdown)}</p></details>`;
  let corpo;
  if (pergunta) {
    corpo = cartaoPergunta(t, pergunta, relerT) + cartao(pedido, 'junto');
  } else if (aRever) {
    corpo = !rv ? cartao(`<h2>${h(t.title)}</h2><p>${S.d.mudancaErro ? h(S.d.mudancaErro) : 'A ler os ficheiros e as verificações…'}</p>`) : reverMudanca(t, rv, relerT, post);
  } else if (aConstruir) {
    const parada = e.tone === 'failed';
    corpo = cartao(`<h2>${run ? (parada ? h(e.label) : 'Pode sair. A IA está a construir.') : parada ? h(e.label) : 'Está na fila da IA'}</h2><p>${run && !parada ? 'Trabalha à parte: nada muda para quem já usa. Se tiver uma dúvida, aparece em Hoje.' : h(e.next)}</p>${run && !parada ? filas((lista(run.progress).length ? run.progress.slice(-6).map((x) => [maiuscula(x.step), x.note].filter(Boolean).join(': ')) : [e.next]).map(h)) : ''}<div class="fila">${run && !parada ? bt('Mostrar quando terminar', () => { avisar('Aparece em Hoje quando estiver pronta.'); return ir({ pag: 'Hoje', tarefa: '' }); }, 'p') : bt('Começar', comecarIA(t, relerT), 'p')}${run?.mode === 'local' ? bt('Pausar', post('/claude/pause', {}, 'Em pausa. O que estava feito fica guardado.'), 's') : ''}${bt('Tirar da fila', async () => { await api(`${W(t)}/claude`, { method: 'DELETE' }); await relerT(); }, 's')}</div><p><b>${h(t.title)}</b></p>${pedido}`);
  } else {
    const pausa = lista(t.runs).at(-1)?.paused;
    corpo = cartao(`<h2>${h(t.title)}</h2><p>${estado(e.label)}${e.next ? ` ${h(e.next)}` : ''}</p>${pedido}<div class="fila">${t.status === 'completed' ? bt('Reabrir', passar('ready'), 's') : `${pausa ? bt('Continuar', comecarIA(t, relerT, 'A continuar de onde parou.'), 'p') : bt('Pedir à IA', enviarIA(t, relerT), 'p')}${t.change ? '' : bt('Marcar como feita', passar('completed'), 's')}`}${bt('Editar', editar, 's')}</div>`, t.status === 'completed' ? 'verde' : '');
  }
  const hist = lista(t.updates).filter((u) => u.note || u.message || u.text || u.bodyMarkdown).slice(-12).reverse();
  return passosMudanca(aRever ? 'Rever' : aConstruir || pergunta ? 'Construir' : t.status === 'completed' ? '' : 'Pedir') + cartaoResultado(t, relerT) + corpo
    + (t.canvasBox || t.status === 'completed' ? '' : cartao(porqueExiste(t, true), 'junto'))
    + cartao(`${ligacoesTarefa(t)}${maisDaTarefa(t, relerT)}${hist.length ? `<details><summary>O que já aconteceu</summary>${hist.map((u) => `<p class="m">${h(quando(u.createdAt))}: ${h(u.note || u.message || u.text || u.bodyMarkdown)}</p>`).join('')}</details>` : ''}`);
}
function reverMudanca(t, rv, relerT, post) {
  const maus = lista(rv.checks?.results).filter((x) => x.level === 'error');
  const testes = lista(rv.tests).map((x) => (typeof x === 'string' ? [x, ''] : [x.name || x.title || x.command, x.result || x.status || '']));
  const experimenta = (String(t.descriptionMarkdown || '').split(/Pronto quando:?/i)[1] || '').split(/\n\s*\n(?=[A-ZÁÉÍÓÚ])/)[0].split('\n').map((x) => x.replace(/^[-*\s]+/, '').trim()).filter(Boolean);
  const juntar = () => confirmar('Juntar esta mudança?', 'Entra no ramo principal do repositório.', async () => { await api(`${W(t)}/change/merge`, { method: 'POST', body: {} }); esquecer('pasta', 'tarefas', 'decisoes'); S.d.aberta = null; S.d.mudanca = null; document.getElementById('janela').close(); await ir({ pag: 'Publicar', tarefa: '' }); avisar('Juntada. O desenho ainda diz o mesmo que o código?', ['Comparar', () => ir({ pag: 'Desenho' })]); }, 'Juntar');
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
  const porLer = escolhas.filter((u) => u.decision.status === 'proposed').length;
  const partes = N().blocos.filter((b) => b.ficheiros.length);
  const daParte = (p) => partes.filter((b) => b.ficheiros.some((y) => p === y || p.startsWith(`${y.replace(/\/$/, '')}/`))).sort((a, b) => Math.max(...b.ficheiros.map((y) => y.length)) - Math.max(...a.ficheiros.map((y) => y.length)))[0]?.nome;
  const mexeu = [...new Set(rv.files.map((y) => daParte(y.path)).filter(Boolean))];
  const pediu = (String(t.descriptionMarkdown || '').match(/Onde pode mexer: (.+)/) || [])[1] || '';
  const aMais = pediu ? mexeu.filter((n) => !pediu.includes(n)) : [];
  const ordem = `<div class="w ordem-rever"><p class="m">Veja por esta ordem:</p>
<details open><summary>1. As regras <span class="e ${maus.length ? 'av' : testes.length ? 'ok' : ''}">${!regras.length ? 'Ainda não há' : maus.length ? 'Há verificações a falhar' : testes.length ? 'A IA diz que os testes passam' : 'Sem testes'}</span></summary>${regras.length ? `${regras.map((r) => `<p>${h(r.texto)}</p>`).join('')}<p class="m">Experimente partir uma. Se conseguir, peça outra mudança.</p>` : `<p>${elo('Escrever a primeira regra do negócio', () => ir({ pag: 'Canvas', vista: 'quadro', cq: 'regras' }))}</p>`}</details>
<details ${porLer ? 'open' : ''}><summary>2. As escolhas da IA <span class="e ${porLer ? 'av' : ''}">${porLer ? `${porLer} para ler` : escolhas.length ? 'Lidas' : 'Nenhuma'}</span></summary>${escolhas.map((u) => `<div class="caixa"><p><b>${h(u.decision.proposal)}</b></p>${u.decision.rationale ? `<p class="m">${h(u.decision.rationale)}</p>` : ''}${u.decision.status === 'proposed' ? `<div class="fila junta">${bt('Aceitar', async () => { await api(`${P()}/work-items/${encodeURIComponent(t.id)}/decisions/${encodeURIComponent(u.id)}`, { method: 'POST', body: { accepted: true } }); await relerT(); })}${bt('Rejeitar', async () => { await api(`${P()}/work-items/${encodeURIComponent(t.id)}/decisions/${encodeURIComponent(u.id)}`, { method: 'POST', body: { accepted: false } }); await relerT(); })}</div>` : `<p class="m">${u.decision.status === 'accepted' ? 'Aceite.' : 'Rejeitada.'}</p>`}</div>`).join('') || '<p class="m">Não escolheu nada sozinha, ou não o disse.</p>'}</details>
<div class="r"><span><b>3. Os ficheiros</b>${mexeu.length ? `<br><span class="m">Mexeu em: ${h(mexeu.join(', '))}.${aMais.length ? ` Não pediu para mexer em ${h(aMais.join(', '))}.` : ''}</span>` : ''}</span><span class="lado ${aMais.length ? 'e av' : 'm'}">${rv.files.length}</span></div>${pergunto('tocou') ? `<p class="m">${h(pergunta1('tocou'))} ${pq('tocou')}</p>` : ''}</div>`;
  return cartao(`<h2>${h(t.title)}</h2><p>${rv.gate.reasons.length ? rv.gate.reasons.map(h).join(' ') : `${conta(rv.files.length, 'ficheiro mudou', 'ficheiros mudaram')}. As verificações passaram${testes.length ? `, e a IA diz que ${testes.length === 1 ? 'o teste passou' : `os ${testes.length} testes passaram`}` : ''}.`}</p>${experimenta.length ? `<p><b>Experimente:</b> ${experimenta.map(h).join('; ')}</p>` : ''}
${ordem}
<div class="fila">${bt('Está bem, juntar', juntar, 'p', rv.gate.canMerge ? '' : 'disabled')}${bt('Pedir outra mudança', () => janela('O que tem de mudar?', [{ id: 'note', nome: 'Diga o que está mal e o que espera ver', tipo: 'texto', obrigatorio: true }], async (v) => { await api(`${W(t)}/change/revise`, { method: 'POST', body: v }); await relerT(); }, { botao: 'Pedir' }), 's')}${bt('Não percebi', naoPercebi, 's')}</div>
${x ? `<div class="caixa"><p>${h(x.ideia)}</p>${x.exemplo ? `<p>${h(x.exemplo)}</p>` : ''}${x.cuidado ? `<p><b>Cuidado.</b> ${h(x.cuidado)}</p>` : ''}</div>` : ''}${maus.length ? `<div class="caixa"><p><b>O que falhou</b></p>${maus.map((y) => `<p class="m">${h([y.file || y.path, y.message || y.title || y.why].filter(Boolean).join(': '))}</p>`).join('')}</div>` : ''}
<details><summary>Código e testes</summary>${rv.files.map((f) => `<details class="dentro1"><summary>${h(f.path)}, ${h(f.status)}</summary>${deUnificado(f.diff)}</details>`).join('')}${testes.map(([a, b]) => `<div class="r"><span>${h(a)}</span><span class="lado m">${h(b)}</span></div>`).join('')}<div class="fila">${lista(t.change.rounds).length > 1 ? bt('Comparar rondas', () => compararRondas(t)) : ''}${bt('Rejeitar', () => janela('Rejeitar esta mudança', [{ id: 'reason', nome: 'Porquê?', tipo: 'texto', obrigatorio: true, ajuda: 'Fica na tarefa, para a próxima tentativa.' }], async (v) => { await api(`${W(t)}/change/reject`, { method: 'POST', body: v }); await relerT(); }, { botao: 'Rejeitar', perigo: true }), 'k perigo')}</div></details>`);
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
