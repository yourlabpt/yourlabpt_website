/**
 * Nova plataforma, as doze páginas. Cada uma diz o porquê, o que precisa de ler, o que
 * mostra em «Guiado» (uma coisa de cada vez) e o que mostra em «Tudo» (os separadores).
 * O que cada botão faz está em funcoes.js, ficheiros.js e definicoes.js.
 */
/* eslint-disable no-unused-vars, no-undef */
const ALVO = 60; // linhas de uma vez: o resto procura-se
const conta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const falta = (fonte, nome) => (falhou(fonte) ? cartao(`<h3>Não consegui ler ${h(nome)}</h3><p>${h(falhou(fonte))}</p>${bt('Tentar de novo', async () => { esquecer(fonte); await carregar(); }, 's')}`, 'laranja') : '');
const lixoDe = (tipo, id) => ac('Apagar', () => mudar('apagar', { tipo, id }));
const comTexto = (texto, topo, corpo) => cartao(`<p>${h(texto)}</p>${topo.filter(Boolean).length ? `<div class="fila junta">${topo.filter(Boolean).map((a) => bt(a.nome, a.fn)).join('')}</div>` : ''}${corpo}`, 'completo');

// ---- o que está à espera de uma pessoa -------------------------------------------------
const tarefas = () => lista(S.d.tarefas).filter((t) => aqui(subDe(t.id)));
const tarefasDe = (...estados) => tarefas().filter((t) => estados.includes(t.status));
const pendentes = () => lista(S.d.decisoes?.adrs).filter((a) => a.status === 'proposed');
const propostas = () => lista(S.d.decisoes?.entries).filter((e) => e.status === 'proposed' && e.source !== 'phase' && e.updateId);
const revisoes = (pagina) => N().revisoes.filter((r) => (!pagina || r.pagina === pagina) && aqui(r.sub));
const canvasDe = (sub) => N().canvas[sub] || { emUso: null, rascunho: null, anteriores: [] };
const perguntas = () => (S.sub ? N().perguntas.sub : N().perguntas.projecto);
/** Uma tarefa entra na meta da semana. */
const porNaSemana = (id) => { const c = cicloAgora(); return c ? mudar('ciclo_editar', { id: c.id, tarefas: [...c.tarefas, id] }, { calado: true }) : null; };
const respostas = () => (canvasDe(S.sub).rascunho || canvasDe(S.sub).emUso)?.respostas || {};
const porResponder = () => perguntas().filter((q) => !respostas()[q.id]?.texto && respostas()[q.id]?.prova !== 'perguntar' && !q.depois);
const cicloAgora = () => N().ciclos.find((c) => c.estado === 'em_curso');

/** O que pede uma pessoa, do mais preso ao menos preso. */
function aEspera() {
  const l = [];
  const hoje = new Date().toISOString().slice(0, 10);
  const quer = (tipo) => !lista(N().avisos).includes(tipo);
  if (quer('rever')) for (const t of tarefasDe('waiting_review')) l.push({ id: `e:${t.id}`, nome: `Rever: ${t.title}`, desc: 'A mudança está pronta. Nada entra sem a sua aprovação.', estado: 'Para rever', sub: subDe(t.id), fazer: () => ir({ pag: 'Trabalho', tarefa: t.id, sub: S.sub }), botao: 'Rever' });
  if (quer('rever')) for (const e of ecrasPorVer()) l.push({ id: `e:ec${e.id}`, nome: `Ver o ecrã: ${e.titulo}`, desc: 'Está desenhado. Só se constrói depois de alguém o perceber sem ajuda.', estado: 'Para rever', fazer: () => abrirEcraNo(e.id), botao: 'Ver o ecrã' });
  if (quer('responder')) for (const t of tarefasDe('waiting_input')) l.push({ id: `e:${t.id}`, nome: `Responder: ${t.title}`, desc: 'A IA parou numa pergunta. A tarefa volta logo à fila.', estado: 'Falta responder', sub: subDe(t.id), fazer: () => ir({ pag: 'Trabalho', tarefa: t.id }), botao: 'Ver a pergunta' });
  if (quer('paradas')) for (const t of tarefasDe('failed', 'blocked')) l.push({ id: `e:${t.id}`, nome: `Desbloquear: ${t.title}`, desc: 'Parou e precisa de si.', estado: 'Parada', sub: subDe(t.id), fazer: () => ir({ pag: 'Trabalho', tarefa: t.id }), botao: 'Ver o que aconteceu' });
  if (!S.sub && quer('paradas') && N().construcao?.estado === 'parada' && N().construcao.motivo) l.push({ id: 'e:construcao', nome: 'A construção parou', desc: N().construcao.motivo, estado: 'Parada', fazer: () => ir({ pag: 'Trabalho', tarefa: '', vista: 'guiado' }), botao: 'Ver porquê' });
  if (quer('decidir')) for (const d of lista(N().abertas).filter((x) => aqui(x.sub))) l.push({ id: `e:${d.id}`, nome: `Decidir: ${d.titulo}`, desc: `${d.opcoes.length} opções${d.opcoes.some((o) => o.recomendada) ? ' e uma recomendação' : ''}.`, estado: 'Falta decidir', sub: d.sub, fazer: () => ir({ pag: 'Decisões', vista: 'guiado', ...(d.sub ? { sub: d.sub } : {}) }), botao: 'Decidir' });
  if (!S.sub && quer('decidir')) {
    for (const a of pendentes().filter((x) => !naPeca(x.task) && !daCasa1({ titulo: semMarcas(x.title) }))) l.push({ id: `e:${a.file}`, nome: `Decidir: ${semMarcas(a.title)}`, desc: fraseInteira(a.decision, 200), estado: 'Falta decidir', fazer: () => ir({ pag: 'Decisões', vista: 'guiado' }), botao: 'Decidir' });
    for (const a of propostas().filter((x) => !naPeca(x.workItemId))) l.push({ id: `e:${a.updateId}`, nome: `Decidir: ${fraseInteira(a.proposal, 110)}`, desc: a.rationale || a.taskTitle || '', estado: 'Falta decidir', fazer: () => ir({ pag: 'Decisões', vista: 'guiado' }), botao: 'Decidir' });
  }
  if (!S.sub) for (const m of pagamentosPor('por_pedir')) l.push({ id: `e:pg${m.id}`, nome: `Pedir o pagamento: ${m.nome}`, desc: m.fase ? 'A fase está fechada. O cliente aceitou pagá-la quando fosse entregue.' : `${m.quando}.`, estado: 'Falta pedir', fazer: () => irPlano('proposta'), botao: 'Ver o pagamento' });
  if (quer('revisoes')) for (const r of revisoes()) l.push({ id: `e:${r.id}`, nome: `${r.pagina}: ${r.texto}`, desc: r.porque, estado: 'Para rever', sub: r.sub, fazer: () => ir({ pag: r.pagina, sub: r.sub || S.sub }), botao: `Abrir ${r.pagina}`, extra: ac('Já revi, está certo', () => mudar('revisao_fechar', { id: r.id })) });
  if (quer('problemas')) for (const p of N().problemas.filter((x) => x.estado === 'aberto' && aqui(x.sub))) l.push({ id: `e:${p.id}`, nome: `Problema: ${p.titulo}`, desc: p.detalhe, estado: 'Aberto', sub: p.sub, fazer: () => ir({ pag: 'Observar', vista: 'guiado' }), botao: 'Ver o problema' });
  if (!S.sub && porVer().length && oPacote()?.estado !== 'a_fazer' && quer('canvas')) l.push({ id: 'e:pacote', nome: `Rever o que a IA preparou: ${porVer().length}`, desc: 'São rascunhos. Leia, corrija a frase que estiver errada, e diga o que está certo.', estado: 'Para rever', fazer: () => rever(), botao: 'Continuar a revisão' });
  const porPassar = !S.sub && oCaderno() ? KD.decididasPorPassar(oCaderno()).length : 0;
  if (porPassar) l.push({ id: 'e:caderno', nome: `Passar para o projecto ${conta(porPassar, 'decisão do Caderno', 'decisões do Caderno')}`, desc: 'Já estão decididas. Enquanto não passarem, a IA não as lê quando constrói.', estado: 'Falta passar', fazer: () => ir({ pag: 'Caderno', vista: 'guiado' }), botao: 'Abrir o Caderno' });
  const falta1 = porVer().length ? null : porResponder()[0];
  // Quem já contou o que quer, ou já constrói, não volta atrás para responder a um questionário.
  if (falta1 && quer('canvas') && (S.sub || (!N().ideia && !aConstrucao().pecas.length))) l.push({ id: 'e:canvas', nome: `Responder ao canvas de ${S.sub ? nomeSub(S.sub) : S.d.projecto?.name}`, desc: `${conta(porResponder().length, 'pergunta', 'perguntas')} por responder. A primeira: ${falta1.pergunta}`, estado: 'Falta responder', fazer: () => ir({ pag: 'Canvas', vista: 'guiado' }), botao: 'Começar' });
  return l.filter((x) => !(N().adiamentos?.[x.id] > hoje));
}
const linhasEspera = (l) => linhas(l.map((x) => ({ ...x, accoes: [ac(x.botao, x.fazer), x.extra, ac('Adiar', () => mudar('adiar_item', { id: x.id }))] })), 'Nada à sua espera.');

const novoSub = () => janela('Juntar um subprojecto', [
  { id: 'nome', nome: 'Nome', obrigatorio: true }, { id: 'frase', nome: 'O que faz, numa frase', obrigatorio: true },
  { id: 'pasta', nome: 'Pasta no repositório', ajuda: 'Pode deixar para depois. Exemplo: src/agenda' },
], (v) => mudar('sub_criar', v), { botao: 'Criar', texto: 'Um produto do mesmo projecto, com canvas, desenho e tarefas próprios. O que decidiu no projecto vale aqui também.' });
const editarSub = (s) => janela(s.nome, [{ id: 'nome', nome: 'Nome', valor: s.nome, obrigatorio: true }, { id: 'frase', nome: 'O que faz, numa frase', valor: s.frase }, { id: 'pasta', nome: 'Pasta no repositório', valor: s.pasta }], (v) => mudar('sub_editar', { id: s.id, ...v }));

// ---- canvas ----------------------------------------------------------------------------
const responder = (q, rascunho = null) => {
  const r = rascunho || respostas()[q.id] || {};
  janela(q.pergunta, [
    { id: 'texto', nome: 'A sua resposta', tipo: 'texto', padrao: 'canvas', valor: r.texto, obrigatorio: true, ajuda: `Exemplo: ${q.exemplo}` },
    { id: 'prova', nome: 'Isto está provado?', tipo: 'escolha', valor: r.prova || 'por_provar', opcoes: [['por_provar', 'Ainda não: é o que penso'], ['provado', 'Sim: alguém o disse'], ['caiu', 'Não: caiu quando perguntei']] },
    { id: 'quem', nome: 'Quem o disse, e o que disse', valor: r.quem, ajuda: 'Obrigatório se estiver provado.' },
  ], (v) => { if (rascunho?.proposta) contarProposta(rascunho.proposta, v.texto.trim()); return mudar('canvas_responder', { sub: S.sub, bloco: q.id, ...v }); }, { texto: rascunho?.nota ? rascunho.nota : canvasDe(S.sub).emUso && !canvasDe(S.sub).rascunho ? 'Cria um rascunho. A versão em uso não muda até o pôr em uso.' : '' });
};
const usarCanvas = () => (canvasDe(S.sub).emUso
  ? janela('Pôr esta versão em uso', [{ id: 'motivo', nome: 'Porque mudou?', obrigatorio: true }], (v) => mudar('canvas_usar', { sub: S.sub, motivo: v.motivo }), { botao: 'Pôr em uso', texto: 'As páginas que dependem do canvas ficam marcadas para rever. As tarefas já começadas acabam na versão antiga.' })
  : mudar('canvas_usar', { sub: S.sub }));
const PROVA = { provado: 'Provado', por_provar: 'Por provar', caiu: 'Caiu, a rever', perguntar: 'Perguntar' };
const herdadas = () => (S.sub ? N().perguntas.projecto.filter((q) => (canvasDe('').emUso || canvasDe('').rascunho)?.respostas[q.id]?.texto) : []);

// ---- requisitos ------------------------------------------------------------------------
const requisitos = () => lista(S.d.projecto?.requirements).filter((r) => aqui(subDe(r.id)));
const APROVADO = new Set(['approved', 'planned', 'in_development', 'validated', 'delivered']);
/** O que a plataforma exige para aprovar um requisito: cinco respostas curtas. */
const PARTES = [['condition', 'Quando acontece?', 'Exemplo: um contacto escreve e ninguém responde'], ['shall', 'O que faz o sistema?', 'Exemplo: avisa o consultor no telemóvel'], ['measure', 'Quanto, ou em quanto tempo?', 'Exemplo: ao fim de duas horas'], ['rationale', 'Porque é preciso?', ''], ['verification', 'Como se testa, sem abrir o ecrã?', 'Exemplo: desmarcar uma hora cria um aviso']];
const PADRAO_PARTE = { condition: 'acontece', shall: 'faz', measure: 'medida', rationale: 'razao', verification: 'teste' };
const faltamPartes = (r) => r.type === 'functional' && PARTES.some(([k]) => !r[k]);
const editarRequisito = (r, aprovar = false) => janela(aprovar ? 'Para aprovar, falta poder testá-lo' : r ? r.title : 'Novo requisito', [
  { id: 'title', nome: 'O que se consegue fazer', padrao: 'titulo', valor: r?.title, obrigatorio: true, ajuda: 'Comece por um verbo. Exemplo: marcar uma visita pelo chat' },
  ...(r ? [] : [{ id: 'type', nome: 'Tipo', tipo: 'escolha', opcoes: [['functional', 'O que o sistema faz'], ['non_functional', 'Como o faz: rapidez, segurança, custo'], ['stakeholder', 'O que uma pessoa precisa']] }]),
  ...PARTES.map(([id, nome, ajuda]) => ({ id, nome, ajuda, padrao: PADRAO_PARTE[id], valor: r?.[id], obrigatorio: aprovar })),
  { id: 'priority', nome: 'Prioridade', tipo: 'escolha', valor: r?.priority || 'medium', opcoes: PRIORIDADE },
  ...(aprovar ? [] : [{ id: 'module', nome: 'Que parte do sistema?', tipo: 'escolha', valor: r?.module || 'Backend', opcoes: PARTES_SISTEMA }, { id: 'submodule', nome: 'Que área, se ajudar', valor: r?.submodule, ajuda: 'Exemplo: entradas, pagamentos' }]),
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
const tarefaDe = (r) => ac('Criar tarefa', async () => { const t = await criarTarefa({ titulo: r.title, texto: `${textoRequisito(r) || r.title}\n\nRequisito: ${r.id}`, sub: subDe(r.id) || S.sub }); const serve = deNegocio(r) ? r.title : nomeServe(rotuloDe(r.chave || r.id).serve); if (serve) await mudar('servir', { tarefa: t.id, serve }, { calado: true }); ir({ pag: 'Trabalho', tarefa: t.id }); });
const filtro = (nome) => `<label class="campo">Procurar${''}<input class="i" type="search" data-m="q" value="${h(S.q || '')}" placeholder="${h(nome)}" /></label>`;
const passa = (...t) => !S.q || t.join(' ').toLowerCase().includes(S.q.toLowerCase());

// ---- decisões --------------------------------------------------------------------------
const decidirAdr = (a, accepted) => confirmar(accepted ? 'Aceitar esta decisão?' : 'Rejeitar esta decisão?', `${a.title}. Fica escrito no repositório, com o seu nome.`, () => pedir(`${Q()}/workspace/decisions/rule`, { method: 'POST', body: { path: a.file, accepted } }, accepted ? 'Aceite.' : 'Rejeitada.', 'decisoes', 'pasta'), accepted ? 'Aceitar' : 'Rejeitar');
const decidirProposta = (e, accepted) => { const mandar = (motivo = '') => pedir(`${Q()}/work-items/${encodeURIComponent(e.workItemId)}/escolhas`, { method: 'POST', body: { ids: [e.updateId], accepted, motivo } }, accepted ? 'Aceite.' : 'A IA vai fazer de outra maneira.', 'decisoes', 'tarefas'); return accepted ? mandar() : janela('O que quer em vez disso?', [{ id: 'motivo', nome: e.proposal, tipo: 'texto', obrigatorio: true }], (v) => mandar(v.motivo), { botao: 'Enviar à IA' }); };
const adiar = (titulo = '', sinal = '', aberta = '') => janela('Adiar com um sinal', [{ id: 'titulo', nome: 'Que decisão?', padrao: 'pergunta', valor: titulo, obrigatorio: true }, { id: 'sinal', nome: 'O que tem de acontecer para voltar a isto?', padrao: 'sinal', valor: sinal, obrigatorio: true, ajuda: 'Exemplo: quando houver mais do que um servidor. A plataforma volta a perguntar-lhe.' }, ...(pergunto('esperar') ? [{ id: 'caro', nome: pergunta1('esperar'), tipo: 'escolha', opcoes: [['', 'Não, pode esperar'], ['sim', 'Sim, fica mais caro com o tempo']], porque: 'esperar' }] : [])], async (v) => { await mudar('adiar', { ...v, sub: S.sub }); if (aberta) { S.op = 0; await mudar('decisao_fechar', { id: aberta }, { calado: true }); } }, { botao: 'Adiar' });
/** As regras que uma decisão aceite pôs ao código, e se o código as cumpre. Só se diz depois de ler. */
const cumpreSe = (a) => { const f = S.d.deriva?.fitness; if (!f || !lista(a.checks).some((c) => !/^manual/i.test(c))) return ''; const l = lista(f.results).filter((x) => x.level === 'error' && x.source === `ADR ${(a.file.match(/\d{4}/) || [''])[0]}`); return l.length ? 'O código não a cumpre: veja em Verificações.' : 'O código cumpre-a.'; };
const corpoAdr = (a) => `<div class="w" style="display:flex;flex-direction:column;gap:10px">${[['Contexto', a.context], ['Decisão', a.decision], ['O que custa', a.consequences]].filter(([, t]) => t).map(([n, t]) => `<p><b>${n}.</b> ${h(t)}</p>`).join('')}</div>`;

// ---- tarefas ---------------------------------------------------------------------------
const estadoTarefa = (t) => TaskState.stateOf(t);
const TAMANHO = [['low', 'Pequena'], ['medium', 'Média'], ['high', 'Grande']];
const novaTarefa = () => janela('Nova tarefa manual', [
  { id: 'titulo', nome: 'O que quer?', padrao: 'tarefa', obrigatorio: true, ajuda: 'Exemplo: avisar o consultor ao fim de duas horas' },
  { id: 'texto', nome: 'Como se sabe que está pronto?', tipo: 'texto', padrao: 'pronto', obrigatorio: true, ajuda: 'O que se vê a funcionar, e o que não pode mudar.' },
  { id: 'tamanho', nome: 'Tamanho', tipo: 'escolha', valor: 'medium', opcoes: TAMANHO },
  { id: 'serve', nome: pergunta1('serve') || 'O que serve?', tipo: 'escolha', opcoes: [['', 'Ainda não sei'], ...necessidades().map(([, t]) => [t, curto(t, 90)])] },
  ...(cicloAgora() ? [{ id: 'semana', nome: 'É para esta semana?', tipo: 'escolha', opcoes: [['', 'Fica para depois'], ['1', `Sim, conta para «${curto(cicloAgora().meta, 60)}»`]] }] : []),
], async (v) => { const t = await criarTarefa(v); if (v.serve) await mudar('servir', { tarefa: t.id, serve: v.serve }, { calado: true }); if (v.semana) await porNaSemana(t.id); ir({ pag: 'Trabalho', tarefa: t.id }); }, { botao: 'Criar tarefa', texto: 'Para trabalho que faz uma pessoa. Para a IA, use «Pedir uma mudança».' });
const linhaTarefa = (t) => { const e = estadoTarefa(t); return { id: t.id, nome: t.title, desc: e.next, estado: e.label, sub: subDe(t.id), accoes: [ac('Abrir', () => ir({ pag: 'Trabalho', tarefa: t.id })), t.status === 'completed' || t.forClaude || t.change?.status === 'open' ? null : ac('Pedir à IA', mandarClaude(t, '/claude', {}, 'Na fila da IA.', async () => { esquecer('tarefas'); await carregar(); })), ac('Comentar', comentar(t, carregar)), t.status === 'completed' ? null : ac('Copiar instruções', instrucoesTarefa(t)), ac('Mudar responsável', responsavel([t.id], t.assigneeUserId)), ac('Mudar prioridade', prioridadeT([t.id], t.priority)), noCiclo(t), porNumSub(t.id, t.title), S.d.projecto?.clientName ? ac(t.clientVisible ? 'Deixar de mostrar ao cliente' : 'Mostrar ao cliente', () => mudarTarefas([t.id], { clientVisible: !t.clientVisible })) : null, t.forClaude || t.change?.status === 'open' ? null : ac('Apagar', () => mudar('apagar', { tipo: 'tarefa', id: t.id }))] }; };
const noCiclo = (t) => { const c = cicloAgora(); if (!c) return null; const esta = c.tarefas.includes(t.id); return ac(esta ? 'Tirar deste ciclo' : 'Pôr neste ciclo', () => mudar('ciclo_editar', { id: c.id, tarefas: esta ? c.tarefas.filter((x) => x !== t.id) : [...c.tarefas, t.id] })); };
const W = (t) => `${Q()}/work-items/${encodeURIComponent(t.id)}`;

async function abrirTarefa() {
  const id = S.tarefa;
  if (!id || id === 'nova' || S.d.aberta?.id === id) return;
  S.d.mudancaErro = '';
  const mudanca = `${Q()}/work-items/${encodeURIComponent(id)}/change`;
  // A lista já diz se há uma mudança aberta: lêem-se as duas coisas ao mesmo tempo.
  const jaLer = lista(S.d.tarefas).find((t) => t.id === id)?.change?.status === 'open' ? api(mudanca) : null;
  jaLer?.catch(() => null);
  try {
    const r = await api(`${P()}/work-items/${encodeURIComponent(id)}`);
    if (S.tarefa !== id) return;
    S.d.aberta = r.workItem || r.task || r;
  } catch (e) { S.d.aberta = { erro: e.message }; }
  desenhar();
  if (S.d.aberta.change?.status !== 'open') return;
  let m = null;
  let erro = '';
  try { m = await (jaLer || api(mudanca)); } catch (e) { erro = e.message; }
  if (S.tarefa !== id) return;
  Object.assign(S.d, { mudanca: m && { id, ...m }, mudancaErro: erro });
  desenhar();
}
/**
 * Lê outra vez a tarefa que está à vista, sem apagar o que se está a ler: só troca a página se alguma coisa
 * mudou mesmo. `novo`: não serve o que o servidor leu há menos de um minuto.
 */
async function relerAberta({ novo = false } = {}) {
  const id = S.tarefa;
  if (!id || id === 'nova') return;
  if (S.d.aberta?.id !== id) { await abrirTarefa(); return; }
  const caminho = `/work-items/${encodeURIComponent(id)}`;
  const r = await api(`${P()}${caminho}`);
  const t = r.workItem || r.task || r;
  let m = null;
  let erro = '';
  if (t.change?.status === 'open') { try { m = { id, ...await api(`${Q()}${caminho}/change${novo ? '?novo=1' : ''}`) }; } catch (e) { erro = e.message; } }
  if (S.tarefa !== id) return;
  const como = (x) => JSON.stringify([x.aberta, x.mudanca || null, x.mudancaErro || '']);
  const nova1 = { aberta: t, mudanca: m, mudancaErro: erro };
  if (como(nova1) === como(S.d)) return;
  Object.assign(S.d, nova1);
  desenhar();
}

// ---- ciclo, publicar, observar ---------------------------------------------------------
const novoCiclo = (meta = '') => janela('Novo ciclo', [
  { id: 'meta', valor: typeof meta === 'string' ? meta : '', nome: 'O que alguém poderá fazer no fim?', padrao: 'meta', obrigatorio: true, ajuda: 'Uma frase que se consegue mostrar a funcionar.' },
  { id: 'serve', nome: 'Que necessidade serve?', tipo: 'escolha', opcoes: [['', 'Ainda não sei'], ...necessidades().map(([, t]) => [t, curto(t, 90)])] },
  { id: 'ate', nome: 'Até quando', tipo: 'date', ajuda: 'Uma semana é um bom tamanho.' },
  { id: 'juntar', tipo: 'ideia' },
], (v) => mudar('ciclo_criar', v), { botao: 'Começar' });
const fecharCiclo = (c) => janela(`Fechar o ciclo ${c.numero}`, [
  { id: 'cumprida', nome: 'A meta foi cumprida?', tipo: 'escolha', ajuda: pergunto('bemfeito') ? pergunta1('bemfeito') : '', opcoes: [['sim', 'Sim'], ['nao', 'Não']], porque: 'bemfeito' },
  { id: 'licao', nome: 'O que aprendeu?', tipo: 'texto', linhas: 2, obrigatorio: true, ajuda: 'Vai para rever no canvas.' },
  ...(pergunto('doeu') ? [{ id: 'custou', nome: pergunta1('doeu'), tipo: 'texto', padrao: 'facto', linhas: 2, ajuda: 'Vazio, se em nada. Vai para rever no Desenho.', porque: 'doeu' }] : []),
  ...(pergunto('cedo') ? [{ id: 'cedo', nome: pergunta1('cedo'), tipo: 'texto', padrao: 'facto', linhas: 2, ajuda: 'Vazio, se em nada. Vai para rever em Decisões.', porque: 'cedo' }] : []),
  // Os sinais do que se adiou: cada um pergunta-se com as palavras de quem o escreveu.
  ...(pergunto('acordar') ? N().adiadas.slice(0, 8).map((d) => ({ id: `adi:${d.id}`, nome: `«${d.titulo}» volta quando ${sinalDito(d).replace(/\.$/, '')}. Já aconteceu?`, tipo: 'escolha', opcoes: [['', 'Ainda não'], ['1', 'Já aconteceu']] })) : []),
], (v) => { const sinais = Object.keys(v).filter((k) => k.startsWith('adi:')); return mudar('ciclo_fechar', { id: c.id, cumprida: v.cumprida, licao: v.licao, custou: v.custou, cedo: v.cedo, acordou: sinais.filter((k) => v[k]).map((k) => k.slice(4)), ainda: sinais.filter((k) => !v[k]).map((k) => k.slice(4)) }); }, { botao: 'Fechar o ciclo', texto: c.meta });
/** Uma versão que já estava no ar antes de se escrever aqui: diz-se qual é e desde quando, e não se confirma nada. */
const registarAntiga = () => janela('A versão que já está no ar', [
  { id: 'versao', nome: 'Versão', obrigatorio: true, ajuda: 'O nome que lhe dá, ou os primeiros sete caracteres do commit.' },
  { id: 'desde', nome: 'Desde que dia?', tipo: 'date', obrigatorio: true, valor: '' },
  { id: 'notas', nome: 'O que tem, para quem usa', tipo: 'texto' },
], (v) => mudar('publicacao_registar', { ambiente: 'producao', versao: v.versao, notas: v.notas, desde: v.desde, jaEstava: true }), { botao: 'Registar', texto: 'Não é uma publicação nova, por isso não se pedem as confirmações. Fica escrito que não foram feitas.' });
const registar = (ambiente) => janela(ambiente === 'teste' ? 'Registar uma versão em teste' : 'Registar uma versão em produção', [
  { id: 'versao', nome: 'Versão', obrigatorio: true, valor: N().publicacoes.find((p) => p.ambiente === 'teste')?.versao && ambiente === 'producao' ? N().publicacoes.find((p) => p.ambiente === 'teste').versao : '' },
  { id: 'notas', nome: 'O que mudou, para quem usa', tipo: 'texto' },
  ...(ambiente === 'producao' ? N().confirmacoes.map((c, i) => ({ id: `c${i}`, nome: c, tipo: 'escolha', opcoes: [['', 'Ainda não confirmei'], ['1', 'Confirmo']] })) : []),
  ...campoPorDecidir(ambiente),
], (v) => mudar('publicacao_registar', { ambiente, versao: v.versao, notas: v.notas, porDecidir: v.porDecidir, confirmacoes: N().confirmacoes.filter((_, i) => v[`c${i}`]) }), { botao: 'Registar', texto: 'A plataforma guarda o que saiu e quem confirmou.' });
const novoProblema = (titulo = '', detalhe = '') => janela('Registar um problema', [{ id: 'titulo', nome: 'O que falhou?', padrao: 'problema', valor: titulo, obrigatorio: true }, { id: 'detalhe', nome: 'O que se via, e desde quando', tipo: 'texto', valor: detalhe }], (v) => mudar('problema_criar', { ...v, sub: S.sub }), { botao: 'Registar' });
const fecharProblema = (p) => janela('Fechar com uma lição', [{ id: 'licao', nome: 'O que evita que se repita?', tipo: 'texto', obrigatorio: true }, ...(pergunto('falhou') ? [{ id: 'falhou', nome: pergunta1('falhou'), tipo: 'escolha', opcoes: [['', 'Ainda não sei'], ['regra', 'A regra: o que devia ser sempre verdade'], ['ferramenta', 'Só a ferramenta: a regra estava certa']], porque: 'falhou' }] : [])], (v) => mudar('problema_fechar', { id: p.id, licao: v.licao, falhou: v.falhou }), { botao: 'Fechar', texto: p.titulo });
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
    c.rascunho && { id: `v${c.rascunho.v}r`, nome: `Versão ${c.rascunho.v}`, desc: `Mexida ${quando(c.rascunho.em)}, por ${c.rascunho.por}.`, estado: 'Rascunho', accoes: [ac('Pôr em uso', usarCanvas), ac('Continuar o rascunho', () => ir({ vista: 'guiado' })), ac('Ver o que afecta', () => verAfecta('Canvas')), ac('Descartar', () => mudar('canvas_descartar', { sub: S.sub }))] },
    c.emUso && { id: `v${c.emUso.v}u`, nome: `Versão ${c.emUso.v}`, desc: `${c.emUso.motivo} ${quando(c.emUso.em)}, por ${c.emUso.por}.`, estado: revisoes().length ? 'Em uso, para rever' : 'Em uso', accoes: [revisoes().length ? ac('Decidir um a um', umAUm) : null, ac('Ver o que afecta', () => verAfecta('Canvas'))] },
    ...lista(c.anteriores).map((v) => ({ id: `v${v.v}a`, nome: `Versão ${v.v}`, desc: `${v.motivo} ${quando(v.em)}.`, estado: 'Anterior', corpo: () => `<div>${perguntas().filter((q) => v.respostas[q.id]?.texto).map((q) => `<p class="m"><b>${h(q.nome)}.</b> ${h(v.respostas[q.id].texto)}</p>`).join('')}</div>`, accoes: [ac('Comparar versões', compararCanvas), ac('Repor versão', () => mudar('canvas_repor', { sub: S.sub, v: v.v }))] })),
  ].filter(Boolean);
};

const PAGINAS = {
  Hoje: {
    g: '', porque: 'O que precisa de si, pela ordem certa.', fontes: ['projecto', 'nova', 'tarefas', 'decisoes', 'historico', 'leitura'],
    guiado: guiadoHoje,
    tabs: {
      'À espera de si': () => comTexto('Junta tudo o que parou à espera de uma pessoa.', [aEspera().length ? ac('Marcar tudo como visto', () => mudar('adiar_item', { ids: aEspera().map((x) => x.id) })) : null], linhasEspera(aEspera())),
      Subprojectos: () => comTexto(`Onde está cada produto de ${S.d.projecto?.name || 'este projecto'}.`, [ac('Juntar subprojecto', novoSub)], linhas(N().subs.map((s) => ({
        id: s.id, nome: s.nome, desc: s.frase, estado: s.arquivado ? 'Arquivado' : estadoSub(s),
        accoes: [ac('Entrar', () => ir({ sub: s.id, pag: 'Hoje' })), ac('Editar', () => editarSub(s)), ac('Mudar para projecto', () => separarSub(s)), ac(s.arquivado ? 'Voltar a usar' : 'Arquivar', () => mudar('sub_arquivar', { id: s.id, arquivado: !s.arquivado })), ac('Apagar', () => mudar('sub_apagar', { id: s.id }))],
      })), 'Ainda não há subprojectos. Pode criá-los aqui, ou no Desenho, a partir de um bloco.')),
      'Desde a última visita': avisos,
    },
  },
  Mapa: {
    g: 'Investigar', so: true, porque: 'Para investigar a fundo: do porquê ao código, módulo a módulo.', fontes: ['projecto', 'nova', 'pasta', 'tarefas', 'mockups'],
    guiado: paginaMapa, tabs: {},
  },
  Caderno: {
    g: 'Pensar', porque: 'As decisões por tomar, em caixas para marcar, com quem conhece o negócio.', fontes: ['projecto', 'nova'],
    guiado: guiadoCaderno,
    tabs: tabsCaderno,
  },
  Canvas: {
    g: 'Pensar', porque: 'Quem precisa disto, e o que ainda é palpite.', fontes: ['projecto', 'nova'],
    quadro: quadroCanvas, fontesQuadro: ['pasta', 'decisoes', 'tarefas'], guiado: guiadoCanvas,
    tabs: {
      Blocos: () => comTexto('O negócio numa página. Cada bloco diz se é facto ou palpite.', [ac('Pedir à IA uma proposta', proporTodas), ac('Ver em grande', canvasGrande), ac('Exportar', () => guardarNoAparelho(`Canvas ${S.d.projecto.name}.md`, canvasTexto()))], linhas(perguntas().map((q) => { const r = respostas()[q.id] || {}; return { id: q.id, nome: q.nome, desc: r.texto || q.pergunta, estado: r.texto || r.prova === 'perguntar' ? PROVA[r.prova] : q.depois ? 'Mais tarde' : 'Falta responder', corpo: () => `<p class="m">${h(r.quem ? `Quem o disse: ${r.quem}` : `Exemplo: ${q.exemplo}`)}</p>`, accoes: [ac(r.texto ? 'Editar' : 'Responder', () => responder(q)), r.texto ? ac('Aprofundar com a IA', aprofundar(q)) : ac('Pedir à IA uma proposta', propor(q)), r.texto && r.prova !== 'provado' ? ac('Marcar como provado', () => responder(q, { ...r, prova: 'provado', nota: 'Escreva quem o disse, e a frase exacta.' })) : null, ac('Versões', () => ir({ tab: 'Versões' }))] }; })))
        + (herdadas().length ? cartao(`<h3>Vem de ${h(S.d.projecto?.name)}</h3>${linhas(herdadas().map((q) => { const r = (canvasDe('').emUso || canvasDe('').rascunho).respostas[q.id]; return { id: `h:${q.id}`, nome: q.nome, desc: r.texto, estado: PROVA[r.prova], accoes: [ac('Mudar no projecto', () => ir({ sub: '', tab: 'Blocos' }))] }; }))}`) : ''),
      Perguntas: () => comTexto('O que ainda não sabemos, e a quem perguntar.', [ac('Nova pergunta', () => janela('Nova pergunta', [{ id: 'question', nome: 'O que falta saber?', padrao: 'perguntaCliente', obrigatorio: true }, { id: 'context', nome: 'A quem perguntar, e porquê' }], async (v) => { await pedir(`${P()}/questions`, { method: 'POST', body: { ...v, status: 'open' } }, 'Guardada.', 'projecto'); })), ac('Preparar conversa com o cliente', prepararConversa)], linhas(doProjecto('clarificationQuestions').filter((q) => aqui(subDe(q.id))).map((q) => ({ id: q.id, nome: q.question, desc: descPergunta(q), estado: q.answer ? 'Respondida, feito' : 'Falta responder', sub: subDe(q.id), accoes: [ac('Editar', () => editarPergunta(q)), ac('Responder', () => janela(q.question, [{ id: 'answer', nome: 'Resposta', tipo: 'texto', valor: q.answer, obrigatorio: true }], (v) => pedir(`${P()}/questions/${encodeURIComponent(q.id)}`, { method: 'PATCH', body: { ...v, status: 'answered' } }, 'Guardada.', 'projecto'))), ac('Reescrever para o cliente', () => reescrever(q)), S.d.projecto?.clientName ? ac(N().mostrar.includes(q.id) ? 'Deixar de mostrar ao cliente' : 'Mostrar ao cliente', () => mudar('mostrar_cliente', { id: q.id, sim: !N().mostrar.includes(q.id) })) : null, porNumSub(q.id, q.question), lixoDe('pergunta', q.id)] })), 'Nenhuma pergunta em aberto.')),
      'Sucesso e limites': limites,
      Versões: () => comTexto('Melhorar não pára o trabalho: o ciclo continua na versão em uso.', [ac('Começar um rascunho', () => { S.melhora = true; return ir({ vista: 'guiado' }).then(() => { S.qn = 0; desenhar(); }); }), ac('Comparar versões', compararCanvas)], linhas(versoesCanvas(), 'Responda à primeira pergunta para começar a versão 1.')),
    },
  },
  Requisitos: {
    g: 'Pensar', porque: 'O que cada pessoa consegue fazer, sem falar de tecnologia.', fontes: ['projecto', 'nova', 'mockups', 'pasta', 'tarefas'],
    guiado: requisitosGuiado,
    tabs: {
      Jornadas: jornadas,
      Requisitos: editorRequisitos,
      'Por área': requisitosPorArea,
      Versões: versoesReq,
    },
  },
  Ecrãs: {
    g: 'Pensar', porque: 'Ver e experimentar antes de haver código.', fontes: ['projecto', 'nova', 'mockups', 'pasta', 'tarefas'],
    guiado: guiadoEcras,
    tabs: { Todos: listaEcras },
  },
  Desenho: {
    g: 'Pensar', porque: 'De que peças é feito, do sistema inteiro até ao código.', fontes: ['projecto', 'nova', 'pasta', 'acerto', 'leitura'],
    guiado: mesa,
    tabs: {
      Níveis: () => comTexto('Do sistema inteiro ao código. Cada aplicação desce até às suas peças.', [ac('Desenhar', () => ir({ vista: 'guiado' })), ac('Comparar com o código', irComparar()), ac('Apresentar', apresentar), ac('Exportar', exportarDesenho)], linhas([
        ...(S.sub ? [] : [{ id: 'n1', nome: 'Nível 1, contexto', desc: 'Pessoas e sistemas externos.', estado: N().blocos.some((b) => !b.pai && DE_FORA.includes(b.tipo)) ? '' : 'Falta desenhar', accoes: [ac('Desenhar', irNivel('volta'))] }, { id: 'n2', nome: 'Nível 2, aplicações', desc: 'As aplicações, os serviços e as bases de dados.', estado: N().blocos.some((b) => !b.pai && !DE_FORA.includes(b.tipo)) ? '' : 'Falta desenhar', accoes: [ac('Desenhar', irNivel('apps'))] }, { id: 'n3', nome: 'Onde corre', desc: 'As mesmas aplicações, vistas pelas pastas do código.', accoes: [ac('Ver', irNivel('corre'))] }]),
        ...N().blocos.filter((b) => !DE_FORA.includes(b.tipo) && (!S.sub || b.sub === S.sub || b.pai === N().blocos.find((x) => x.sub === S.sub)?.id)).map((b) => { const n = N().blocos.filter((x) => x.pai === b.id).length; return { id: b.id, nome: `Nível 3, peças de ${b.nome}`, desc: n ? conta(n, 'peça', 'peças') : b.frase || 'Sem frase.', estado: n ? '' : 'Por desenhar', sub: b.sub, accoes: [ac('Desenhar', () => { entrar(b); ir({ vista: 'guiado' }); }), n ? ac('Comparar com o código', irComparar(b)) : null, ac('Ver o código', () => explorarCodigo(b)), n ? ac('Versões', () => ir({ tab: 'Versões' })) : null] }; }),
      ])),
      Acessos: () => comTexto('Quem entra em quê. É uma regra do projecto inteiro, não de cada produto.', [ac('Novo tipo de pessoa', novaPessoa), ac('Comparar dois tipos', compararPessoas)], linhas(N().pessoas.map((p) => ({ id: p.id, nome: p.nome, desc: p.frase, estado: Object.keys(p.acessos).length ? `Entra em ${Object.keys(p.acessos).length}` : 'Falta dizer onde entra', corpo: () => `<p class="m">${Object.entries(p.acessos).map(([b, t]) => `${h(bloco(b)?.nome)}: ${h(t)}`).join('. ') || 'Ainda não entra em nada.'}</p>`, accoes: [ac('Ver no desenho', () => { ir({ sub: '', lente: 'apps', pai: '', vista: 'guiado', pessoa: p.id }); }), ac('Mudar acessos', () => editarAcessos(p)), ac('Ver a jornada', () => ir({ pag: 'Requisitos', tab: 'Jornadas' })), ac('Apagar', () => mudar('pessoa_apagar', { id: p.id }))] })), 'Ainda não há tipos de pessoa. Um tipo por cada maneira diferente de entrar.')),
      Vistas: () => comTexto('Desenhos diferentes dos mesmos blocos. Mudar um nome muda-o em todos.', [ac('Nova vista', () => guardarVista())], linhas(N().vistas.map((v) => ({ id: v.id, nome: v.nome, desc: v.pai ? `Peças de ${bloco(v.pai)?.nome || '?'}` : `Aplicações${v.pessoa ? `, como ${N().pessoas.find((p) => p.id === v.pessoa)?.nome || '?'}` : ''}`, accoes: [ac('Abrir', () => ir({ sub: '', lente: 'apps', pai: v.pai, vista: 'guiado', pessoa: v.pessoa })), ac('Apagar', () => mudar('vista_apagar', { id: v.id }))] })), 'Nas Aplicações, escolha «Ver como» e guarde a vista.')),
      Ligações: () => { const ids = new Set(N().blocos.filter((b) => !S.sub || b.sub === S.sub || b.pai === paiAgora()).map((b) => b.id)); return comTexto('Quem depende de quem, e o que se passa quando corre.', [ac('Nova ligação', novaLigacao)], linhas(N().ligacoes.filter((l) => ids.has(l.de) || ids.has(l.para)).map((l) => ({ id: `${l.de}>${l.para}`, nome: `${bloco(l.de)?.nome} precisa de ${bloco(l.para)?.nome}`, desc: [l.frase, dizerRelacao(l)].filter(Boolean).join('. Tipo: '), estado: N().circulos.some(([a, b]) => a === l.de && b === l.para) ? 'Num círculo' : '', accoes: [ac('Editar', () => editarLigacao(l)), ac('Inverter', async () => { await mudar('ligacao_trocar', { de: l.de, para: l.para }, { calado: true }); await mudar('ligacao_trocar', { ...l, de: l.para, para: l.de }); }), ac('Apagar', () => mudar('ligacao_trocar', { de: l.de, para: l.para }))] })), 'Ainda não há ligações.')); },
      Sequências: separadorSequencias,
      Dados: dados,
      'Outros diagramas': () => doRepo() || comTexto('Só quando os níveis e as sequências não chegam: estados, dados, fluxos.', [ac('Pedir um diagrama à IA', () => abrirMesa({ saida: 'passos' })), ac('Novo diagrama', novoNoQuadro)], linhas(lista(S.d.pasta?.workspace?.snapshot?.diagrams).map((d) => ({ id: d.file, nome: d.title, desc: d.file, estado: d.kindLabel, accoes: [ac('Abrir', () => abrirFicheiro(d.file, d.title))] })), 'Não há diagramas no repositório.')),
      'Desenho e código': () => comTexto('Avisa quando deixam de dizer o mesmo.', [ac('Sincronizar o repositório', () => sincronizar()), ac('Ver a última leitura do código', verLeitura), ac('Acertar com o repositório', verAcerto), ac('Criar desenho a partir do código', desenhoDoCodigo), ac('Comparar com o código', irComparar()), ac('Pasta sem lugar no desenho', semLugar), ac('Trazer de um diagrama', trazerDiagrama), ac('Trazer tudo o que está escrito', trazerDoRepo)], `<p class="m">${S.d.pasta?.workspace?.syncedAt ? `Repositório lido ${h(quando(S.d.pasta.workspace.syncedAt))}.` : 'O repositório ainda não foi lido.'}</p>`),
      Versões: () => comTexto('Melhorar não pára o trabalho: o ciclo continua na versão em uso.', [ac('Guardar como versão', guardarDesenho), ac('Comparar versões', compararDesenhos(paiAgora()))], linhas(N().desenhos.filter((d) => !S.sub || d.pai === paiAgora()).map((d, i, l) => ({ id: `d${d.pai}${d.v}`, nome: `${d.pai ? `Peças de ${bloco(d.pai)?.nome || '?'}` : 'Aplicações'}, versão ${d.v}`, desc: `${d.motivo} ${quando(d.em)}, por ${d.por}.`, estado: l.findIndex((x) => x.pai === d.pai) === i ? 'Em uso' : 'Anterior', accoes: [ac('Comparar versões', compararDesenhos(d.pai)), ac('Repor versão', () => confirmar(`Voltar à versão ${d.v}?`, 'Os blocos que ela não tem vão para o lixo.', () => mudar('desenho_repor', { pai: d.pai, v: d.v }), 'Repor'))] })), 'Ainda não guardou nenhuma versão.')),
    },
  },
  Decisões: {
    g: 'Pensar', porque: 'O que é caro desfazer, com o motivo escrito.', fontes: ['projecto', 'nova', 'decisoes', 'tarefas'],
    guiado: guiadoDecisoes,
    tabs: {
      'Por decidir': () => falta('decisoes', 'as decisões') + comTexto('A IA prepara as opções. Escolhe uma pessoa.', [ac('Nova decisão', () => prepararOpcoes()), ac('Escrever à mão', () => novaDecisao()), ac('Ver o que falta para construir', verPronto)], linhas([...lista(N().abertas).filter((d) => aqui(d.sub)).map((d) => ({ id: d.id, nome: d.titulo, desc: d.opcoes.some((o) => o.recomendada) ? `Recomendado: ${d.opcoes.find((o) => o.recomendada).nome}` : d.opcoes.map((o) => o.nome).join(' ou '), sub: d.sub, estado: 'Falta decidir', accoes: [ac('Decidir', () => ir({ vista: 'guiado' })), ac('Explicar', () => explicar(d.titulo, d.opcoes.map((o) => `${o.nome}. Ganha: ${o.ganha} Custa: ${o.custa}`).join('\n\n'))), ac('Pesquisar opções actuais', () => pesquisarOpcoes(d.titulo)), ac('Adiar com um sinal', () => adiar(d.titulo, d.sinal, d.id)), ac('Apagar', () => mudar('decisao_apagar', { id: d.id }))] })), ...pendentes().map((a) => ({ id: a.file, nome: semMarcas(a.title), desc: fraseInteira(a.decision, 200), estado: 'Falta decidir', corpo: () => corpoAdr(a), accoes: [ac('Aceitar', () => decidirAdr(a, true)), ac('Rejeitar', () => decidirAdr(a, false)), ac('Explicar', () => explicar(a.title, [a.context, a.decision, a.consequences].filter(Boolean).join('\n\n'))), ac('Preparar outras opções', () => prepararOpcoes(a.title)), ac('Pesquisar opções actuais', () => pesquisarOpcoes(a.title)), ac('Abrir o ficheiro', () => abrirFicheiro(a.file, a.title)), ac('Adiar com um sinal', () => adiar(a.title))] })), ...propostas().map((e) => ({ id: e.updateId, nome: e.proposal, estado: 'Falta decidir', accoes: [ac('Aceitar', () => decidirProposta(e, true)), ac('Rejeitar', () => decidirProposta(e, false))] }))], 'Nada por decidir.')),
      Tomadas: () => comTexto('Ficam escritas, com o motivo.', [ac('Exportar', exportarDecisoes)], linhas(lista(S.d.decisoes?.adrs).filter((a) => a.status !== 'proposed').map((a) => ({ id: a.file, nome: semMarcas(a.title), desc: `${fraseInteira(a.decision, 200)}${a.status === 'accepted' ? ` ${cumpreSe(a)}` : ''}`, estado: { accepted: 'Aceite', rejected: 'Rejeitada', superseded: 'Substituída' }[a.status] || '', corpo: () => corpoAdr(a), accoes: [ac('Reabrir', () => prepararOpcoes(a.title)), ac('Explicar', () => explicar(a.title, [a.context, a.decision, a.consequences].filter(Boolean).join('\n\n'))), ac('Substituir por outra', () => novaDecisao({ titulo: a.title }, a)), ac('Abrir o ficheiro', () => abrirFicheiro(a.file, a.title))] })), 'Ainda não há decisões no repositório.')) + decisoesDeTarefas(),
      Adiadas: () => comTexto('Esperam de propósito, com o sinal que as acorda.', [ac('Nova decisão', () => prepararOpcoes()), ac('Adiar uma decisão', () => adiar())], linhas(N().adiadas.filter((d) => aqui(d.sub)).map((d) => ({ id: d.id, nome: d.titulo, desc: `Volta quando ${sinalDito(d)}`, sub: d.sub, estado: d.caro ? 'Fica mais caro com o tempo' : '', accoes: [ac('Decidir', reabrirAdiada(d)), ac('Mudar o sinal', () => janela(d.titulo, [{ id: 'sinal', nome: 'O que tem de acontecer para voltar a isto?', padrao: 'sinal', valor: d.sinal, obrigatorio: true }], async (v) => { await mudar('adiada_apagar', { id: d.id }, { calado: true }); await mudar('adiar', { titulo: d.titulo, sinal: v.sinal, sub: d.sub }, { calado: true }); })), ac('Pesquisar opções actuais', () => pesquisarOpcoes(d.titulo)), ac('Apagar', () => mudar('adiada_apagar', { id: d.id }))] })), 'Nenhuma decisão adiada.')),
      Verificações: () => falta('deriva', 'as verificações') + comTexto('As regras das decisões aceites, confirmadas no repositório.', [ac('Nova verificação', novaVerificacao), ac('Verificar agora', verificarDecisoes)], S.d.deriva === undefined ? '<p class="m">Carregue em «Verificar agora».</p>' : linhas([...lista(S.d.deriva?.fitness?.results).map((x, i) => ({ id: `f${i}`, nome: x.title || x.rule || x.message, desc: [x.file || x.path, x.message].filter(Boolean).join(': '), estado: x.level === 'error' ? 'Falhou' : 'Aviso', accoes: [ac('Criar tarefa', async () => { const t = await criarTarefa({ titulo: `Corrigir: ${curto(x.title || x.message, 90)}`, texto: [x.file || x.path, x.message].filter(Boolean).join('\n') }); ir({ pag: 'Trabalho', tarefa: t.id }); })] }))], 'Tudo passa.')),
    },
  },
  Código: {
    g: 'Construir', so: true, porque: 'Do que o sistema é até ao que se manda escrever: os ecrãs, a estrutura, a tecnologia, as classes e os pedidos.', fontes: ['projecto', 'nova', 'mockups', 'pasta', 'tarefas'],
    guiado: guiadoCodigo, tabs: {},
  },
  Plano: {
    g: 'Construir', porque: 'A ordem do trabalho, em partes que se conseguem acabar.', fontes: ['projecto', 'nova', 'tarefas', 'pasta'],
    guiado: guiadoPlanoInteiro,
    tabs: {
      Ciclo: () => comTexto('Uma meta por semana.', [!cicloAgora() && ac('Novo ciclo', novoCiclo), !cicloAgora() && ac('Pedir à IA uma proposta', rascunhoDe('ciclo'))], linhas(N().ciclos.map((c) => ({ id: c.id, nome: `Ciclo ${c.numero}: ${c.meta}`, desc: c.licao ? `Aprendeu: ${c.licao}` : c.ate ? `Até ${c.ate}` : '', estado: c.estado === 'em_curso' ? 'Em curso' : c.cumprida ? 'Meta cumprida' : 'Meta falhada', accoes: c.estado === 'em_curso' ? [ac('Mudar a meta ou o prazo', () => janela(`Ciclo ${c.numero}`, [{ id: 'meta', nome: 'Meta', padrao: 'meta', valor: c.meta, obrigatorio: true }, { id: 'ate', nome: 'Até quando', tipo: 'date', valor: c.ate }], (v) => mudar('ciclo_editar', { id: c.id, ...v }))), ac('Fechar o ciclo', () => fecharCiclo(c))] : [ac('Ver o resultado', () => verCiclo(c))] })), 'Ainda não há ciclos.')),
      Fases: fases,
      Cronologia: cronologia,
      Temas: temas,
    },
  },
  Trabalho: {
    g: 'Construir', porque: 'Uma mudança de cada vez. Nada entra no projecto sem você ver, e o que ficar preso resolve-se aqui.', fontes: ['projecto', 'nova', 'tarefas'],
    guiado: guiadoTrabalho,
    tabs: {
      Tarefas: () => { const l = tarefas().filter((t) => passa(t.title) && !['completed', 'cancelled'].includes(t.status)); return falta('tarefas', 'as tarefas') + comTexto('Tudo o que há para fazer, por pessoas ou pela IA.', [ac('Pedir uma mudança', pedirMudanca), ac('Nova tarefa manual', novaTarefa), ac('Ver em quadro', quadro), ac('Mudar várias', mudarVariasT)], `${tarefas().length > 12 ? filtro('título') : ''}${linhas(l.slice(0, ALVO).map(linhaTarefa), 'Nada por fazer.')}`); },
      'IA a trabalhar': () => comTexto('O que está a correr agora, e o que está na fila.', [ac('Ver a fila', verFila)], linhas(tarefas().filter((t) => t.forClaude && t.status !== 'completed').map((t) => { const x = linhaTarefa(t); return { ...x, accoes: [x.accoes[0], TaskState.activeRun(t)?.mode === 'local' ? ac('Pausar', () => pedir(`${W(t)}/claude/pause`, { method: 'POST', body: {} }, 'Em pausa. O que estava feito fica guardado.', 'tarefas')) : null, ac('Tirar da fila', () => pedir(`${W(t)}/claude`, { method: 'DELETE' }, 'Saiu da fila.', 'tarefas'))] }; }), 'A IA não tem trabalho neste momento.')),
      'Para rever': () => comTexto('Decisões primeiro, depois ficheiros, depois testes.', [], linhas(tarefasDe('waiting_review').map(linhaTarefa), 'Nada para rever.')),
      'Sugestões da IA': () => falta('sugestoes', 'as sugestões') + comTexto('Só entram se aceitar.', [ac('Actualizar sugestões', () => pedir(`${P()}/work-items/suggestions/evaluate`, { method: 'POST', body: {} }, 'Procurei.', 'sugestoes'))], S.d.sugestoes === undefined ? '' : linhas(lista(S.d.sugestoes).filter((s) => s.status === 'proposed').map((s) => ({ id: s.id, nome: s.proposedTask?.title || s.title, desc: s.reason || s.proposedTask?.descriptionMarkdown, estado: 'Sugestão', accoes: [ac('Aceitar', async () => { const x = await api(`${P()}/work-items/suggestions/${encodeURIComponent(s.id)}/prepare`, { method: 'POST', body: {} }); await pedir(`${P()}/work-items`, { method: 'POST', body: { complexity: 'medium', deliveryStageId: 'implementation', ...x.draft, descriptionMarkdown: x.draft.descriptionMarkdown || x.draft.title } }, 'Tarefa criada.', 'tarefas', 'sugestoes'); }), ac('Ignorar', () => pedir(`${P()}/work-items/suggestions/${encodeURIComponent(s.id)}/dismiss`, { method: 'POST', body: {} }, 'Ignorada.', 'sugestoes'))] })), 'Sem sugestões.')),
      Feitas: () => comTexto('O que já acabou.', [], linhas(tarefasDe('completed').slice(0, ALVO).map(linhaTarefa), 'Ainda nada.')),
    },
  },
  Publicar: {
    g: 'Usar', porque: 'Pôr nas mãos de quem usa, sempre com volta atrás.', fontes: ['projecto', 'nova', 'servidor', 'tarefas'],
    guiado: guiadoPublicar,
    tabs: {
      Ambientes: ambientes,
      'Antes de publicar': verAntes,
      'Aprovação do cliente': aprovacoes,
      Versões: () => comTexto('O que saiu, quando, e o que mudou.', [], linhas(N().publicacoes.map((p) => ({ id: p.id, nome: p.versao, desc: `${p.notas} ${quando(p.em)}, por ${p.por}.`, estado: p.jaEstava ? 'Já estava no ar' : p.ambiente === 'teste' ? 'Teste' : 'Produção', accoes: [ac('Escrever as notas', () => notasVersao(p)), comCommit(p.ambiente).includes(p) ? ac('Voltar a esta versão', () => voltarA(p)) : null] })), 'Ainda não saiu nenhuma versão.')),
      Alojamento: () => comTexto('Onde corre, e quanto custa.', [ac('Comparar opções', () => pesquisarOpcoes('Onde alojar uma aplicação web pequena na Europa, e quanto custa por mês'))], linhas([{ id: 'al1', nome: N().alojamento?.sitio || 'Ainda não escolheu', desc: [N().alojamento?.custo, N().alojamento?.motivo].filter(Boolean).join('. '), estado: N().alojamento?.sitio ? 'Escolhido, em uso' : 'Falta escolher', accoes: [ac(N().alojamento?.sitio ? 'Mudar' : 'Escrever a escolha', mudarAlojamento)] }, ...['teste', 'producao'].map((k) => ({ id: `al${k}`, nome: `Endereço ${k === 'teste' ? 'do teste' : 'da produção'}`, desc: N().alojamento?.[k] || 'Por escrever.', estado: ligacao(N().alojamento?.[k]) ? 'Definido, feito' : 'Falta', accoes: [ligacao(N().alojamento?.[k]) && ac('Abrir a aplicação', ligacao(N().alojamento[k])), ac('Editar', mudarAlojamento)] }))])),
    },
  },
  Observar: {
    g: 'Usar', porque: 'Ver o que aconteceu, e saber a que página voltar.', fontes: ['projecto', 'nova', 'medidas', 'tarefas', 'decisoes', 'pasta'],
    guiado: guiadoObservar,
    tabs: {
      Sinais: sinais,
      Problemas: () => comTexto('O que falhou, e o que fazer para não repetir.', [ac('Registar problema', () => novoProblema())], linhas(N().problemas.filter((p) => aqui(p.sub)).map((p) => ({ id: p.id, nome: p.titulo, desc: p.licao ? `Lição: ${p.licao}` : p.detalhe, estado: p.estado === 'aberto' ? 'Aberto' : 'Fechado', sub: p.sub, accoes: [...(p.estado === 'aberto' ? [ac('Criar tarefa', tarefaProblema(p)), ac('Fechar com uma lição', () => fecharProblema(p))] : []), ac('Apagar', () => mudar('problema_apagar', { id: p.id }))] })), 'Nenhum problema registado.')),
      Aprender: () => comTexto('O que ficou provado volta ao canvas.', [ac('Registar conversa', novaAta)], linhas(perguntas().filter((q) => respostas()[q.id]?.texto).map((q) => ({ id: q.id, nome: respostas()[q.id].texto, desc: respostas()[q.id].quem || q.nome, estado: PROVA[respostas()[q.id].prova], accoes: [ac('Provado', () => responder(q, { ...respostas()[q.id], prova: 'provado', nota: 'Quem o disse, e a frase exacta. O canvas passa a mostrar a prova.' })), ac('Caiu', () => responder(q, { ...respostas()[q.id], prova: 'caiu', nota: 'O que ouviu em vez disto? Escreva a resposta nova, ou quem a deitou abaixo.' })), ac('Ainda não sei', () => mudar('canvas_responder', { sub: S.sub, bloco: q.id, prova: 'perguntar' }))] })), 'Responda primeiro ao canvas.')),
      Medidas: () => { const m = S.d.medidas?.numbers; return falta('medidas', 'as medidas') + (m ? comTexto('Como corre o trabalho, não só o sistema.', [ac('Exportar', () => guardarNoAparelho(`Medidas ${S.d.projecto.name}.csv`, `Medida;Valor\n${[['Mudanças juntadas', m.changes.merged], ['Mudanças entregues', m.changes.total], ['Rondas até juntar', m.changes.roundsPerMerge ?? ''], ['Horas até juntar', m.changes.hoursToMerge ?? ''], ['Decisões à espera', m.decisions.waiting], ['Custo de IA este mês, em dólares', Number(m.month.spentUsd || 0).toFixed(2)]].map((x) => x.join(';')).join('\n')}\n`, 'text/csv')), ac('Definir limite', condicoes)], linhas([
        { id: 'm1', nome: 'Mudanças juntadas', estado: `${m.changes.merged} de ${m.changes.total}` }, { id: 'm2', nome: 'Rondas até juntar', estado: m.changes.roundsPerMerge ?? 'Sem dados' }, { id: 'm3', nome: 'Horas até juntar', estado: m.changes.hoursToMerge ?? 'Sem dados' },
        { id: 'm4', nome: 'Decisões à espera', estado: m.decisions.waiting }, { id: 'm5', nome: 'Custo de IA este mês', estado: `${Number(m.month.spentUsd || 0).toFixed(2)} USD${m.month.capUsd ? ` de ${m.month.capUsd}` : ''}` },
      ].map((x) => ({ ...x, estado: String(x.estado), accoes: [] })))) : '') + custoPorTarefa(); },
    },
  },
  Biblioteca: {
    g: 'Apoio', porque: 'O que entrou, o que saiu e o que apagou.', fontes: ['projecto', 'nova', 'historico'],
    tabs: {
      'De fora': () => comTexto('Documentos. A IA lê-os quando precisa.', [ac('Carregar ficheiro', carregarFicheiro), ac('Colar texto', colarTexto)], linhas(doProjecto('documents').filter((d) => aqui(subDe(d.id))).map((d) => ({ id: d.id, nome: d.title || d.originalName || d.fileName, desc: quando(d.uploadedAt || d.createdAt), sub: subDe(d.id), accoes: [ac('Abrir', abrirDocumento(d)), ac('Descarregar', () => descarregarDoc(d)), ac('Criar requisitos daqui', () => separarTexto({ documento: d.id, so: 'requisito' }, `Requisitos em «${nomeDoc(d)}»`)), ac('Mudar o nome', mudarNome(`${P()}/documents/${rota(d.id)}`, nomeDoc(d))), porNumSub(d.id, d.title || d.originalName), lixoDe('documento', d.id)] })), 'Ainda não há documentos.')) + comTexto('Conversas. Uma conversa pode mudar o projecto. Você decide o quê.', [ac('Nova ata', novaAta)], linhas(doProjecto('meetingMinutes').filter((m) => aqui(subDe(m.id))).map((m) => ({ id: m.id, nome: m.title || m.date, desc: m.summary || m.rawText, estado: quando(m.meetingDate || m.date || m.createdAt), sub: subDe(m.id), corpo: () => `<p class="m" style="white-space:pre-wrap">${h(m.rawText)}</p>`, accoes: [ac('Ver sugestões', () => separarTexto({ ata: m.id }, `O que mudou com «${m.title || m.date}»`)), ac('Mudar o nome', mudarNome(`${P()}/meeting-minutes/${rota(m.id)}`, m.title)), porNumSub(m.id, m.title), lixoDe('ata', m.id)] })), 'Ainda não há atas.')),
      Pacotes: () => comTexto('Documentos técnicos feitos a partir do projecto. As propostas estão em Plano, Proposta.', [ac('Gerar pacote técnico', pacoteTecnico), ac('Ver as propostas', () => irPlano('proposta'))], linhas(doProjecto('generated').filter((g) => g.mode === 'technical').map((g) => ({ id: g.id, nome: g.label || 'Pacote técnico', desc: quando(g.generatedAt || g.createdAt || g.at), accoes: [ac('Abrir', abrirGerado(g)), lixoDe('gerado', g.id)] })), 'Ainda não gerou nenhum.')),
      'O que a IA lê': oQueALeLe,
      Histórico: () => falta('historico', 'o histórico') + comTexto('Quem mudou o quê. Quase tudo se pode anular.', [], `<div class="fila"><div class="vistas" role="group" aria-label="Quem fez">${[['', 'Todos'], ['pessoa', 'Pessoas'], ['ia', 'A IA'], ['servidor', 'O servidor']].map(([k, t]) => `<button type="button" class="t" aria-pressed="${(S.quemFez || '') === k}" ${faz(() => { S.quemFez = k; desenhar(); })}>${t}</button>`).join('')}</div></div>${filtro('acção ou pessoa')}${linhas([...lista(S.d.historico?.activity), ...lista(S.d.historico?.auditLog)].sort((a, b) => String(b.at || b.createdAt).localeCompare(String(a.at || a.createdAt))).filter((a) => (!S.quemFez || tipoDeQuem(a) === S.quemFez) && passa(nomeActo(a), quemFez(a))).slice(0, ALVO).map((a, i) => ({ id: `h${i}`, nome: nomeActo(a), desc: `${quemFez(a)}, ${quandoHora(a.at || a.createdAt)}`, corpo: a.metadata || a.details ? () => verDiferenca(a) : null, accoes: a.snapshotId && !a.revertedAt ? [ac('Anular', () => pedir(`${P()}/audit-log/${encodeURIComponent(a.id)}/revert`, { method: 'POST', body: {} }, 'Anulado.', 'projecto'))] : [] })), S.d.historico === undefined ? 'A ler…' : S.quemFez || S.q ? 'Nada com isso.' : 'Ainda não aconteceu nada neste projecto.')}`),
      Lixo: () => comTexto(`Fica ${N().lixoDias || 30} dias.`, [N().lixo.length ? ac('Esvaziar o lixo', () => confirmar('Esvaziar o lixo?', 'Não se pode anular.', async () => { for (const l of [...N().lixo]) await mudar('apagar_de_vez', { id: l.id }, { calado: true }); }, 'Apagar tudo')) : null], linhas(N().lixo.map((l) => ({ id: l.id, nome: l.nome, desc: `Apagado ${quando(l.em)}, por ${l.por}.`, accoes: [ac('Recuperar', () => mudar('recuperar', { id: l.id })), ac('Apagar de vez', () => confirmar(`Apagar «${l.nome}» de vez?`, 'Não se pode anular.', () => mudar('apagar_de_vez', { id: l.id })))] })), 'O lixo está vazio.')),
    },
  },
  Guia: {
    g: 'Apoio', porque: 'Como usar a plataforma, e o que é cada coisa que ela guarda.', fontes: ['projecto', 'nova'],
    tabs: { 'As voltas do trabalho': guiaVoltas, 'Por onde começar': guiaComecar, 'Os princípios': guiaPrincipios, 'Cada artefacto': guiaArtefactos, ...(typeof ideiasDoLivro === 'function' ? { 'Ideias do livro': ideiasDoLivro } : {}) },
  },
  Definições: {
    g: 'Apoio', porque: 'O que se escolhe uma vez. O subprojecto usa o que vem de cima.', fontes: ['projecto', 'nova'],
    tabs: {
      'Regras da casa': regrasDaCasa,
      Projecto: () => comTexto('Quem é, onde está o código e quem entra.', [], linhas([
        { id: 'p1', nome: 'Nome, tipo e cliente', desc: `${S.d.projecto?.name}, ${S.d.projecto?.clientName ? `projecto para ${S.d.projecto.clientName}` : 'projecto interno'}.`, accoes: [ac('Editar', editarProjecto)] },
        { id: 'p2', nome: 'Repositório', desc: S.d.projecto?.repository?.name ? `${S.d.projecto.repository.owner}/${S.d.projecto.repository.name}` : 'Sem código, a comparação e as decisões escritas não funcionam.', estado: S.d.projecto?.repository?.name ? 'Ligado' : 'Falta ligar', accoes: [ac(ligada() ? 'Ligar outro' : 'Escolher um que já existe', ligarRepo), ligada() ? ac('Preparar a documentação', prepararRepo) : null, ligada() ? ac('Pasta no servidor', pastaRepo) : null, ligada() ? ac('Desligar', desligarRepo) : null, S.d.projecto?.repository?.name ? null : ac('Criar um novo', () => janela('Criar um repositório', [{ id: 'name', nome: 'Nome', obrigatorio: true, ajuda: 'Só letras, números e hífens. Exemplo: agenda-do-salao' }], (v) => pedir(`${Q()}/repository/create`, { method: 'POST', body: { name: v.name, visibility: 'private' } }, 'Criado e ligado.', 'projecto', 'pasta'), { botao: 'Criar', texto: 'Fica privado, na conta GitHub da plataforma.' }))] },
        ...N().subs.map((s) => ({ id: s.id, nome: `Pasta de ${s.nome}`, desc: s.pasta || 'Falta dizer onde está o código.', estado: s.pasta ? '' : 'Falta', accoes: [ac('Mudar', () => editarSub(s))] })),
        { id: 'p3', nome: 'Pessoas', desc: `${conta(doProjecto('members').length, 'pessoa', 'pessoas')} além dos administradores.`, accoes: [ac('Convidar', convidar), ac('Mudar papel ou retirar', gerirPessoas), S.d.projecto?.clientName ? ac('Ver como o cliente', () => { S.comoCliente = true; desenhar(); }) : null] },
        { id: 'p4', nome: 'Limite de IA, idioma e moeda', desc: `${S.d.projecto?.aiMonthlyCapUsd ? `Até ${S.d.projecto.aiMonthlyCapUsd} dólares por mês.` : 'Sem limite de IA.'} Nada muda sozinho: a IA só trabalha quando alguém pede.`, accoes: [ac('Editar', condicoes)] },
        { id: 'p5', nome: 'Arquivar ou apagar', desc: 'O repositório nunca é apagado.', accoes: [ac('Arquivar', () => estadoProjecto('arquivado', 'Sai de todas as listas, da procura e de Hoje, e a IA deixa de trabalhar nele. Fica no Arquivo, em Hoje, e pode voltar quando quiser.')), ac('Apagar o projecto', () => estadoProjecto('lixo', 'Vai para o lixo do Arquivo, em Hoje. O repositório não é apagado.'))] },
      ])),
      IA: () => (S.pid ? falta('claude', 'a ligação ao Claude') : '') + comTexto(S.pid ? 'Quem trabalha, com que modelo e com que cuidado.' : 'O que vale em todos os projectos. Onde corre o Claude escolhe-se em cada um.', [], linhas([
        ...(!S.pid ? [] : [{ id: 'i1', nome: 'Onde corre o Claude', desc: S.d.claude?.connection?.message, estado: aLer1('claude') || (S.d.claude?.ready ? 'Ligado' : 'Por ligar'), accoes: [ac('Ligar, mudar ou testar', ligarClaude), ac('Ver o que a IA recebe', oQueRecebe)] },
        { id: 'i2', nome: 'Quanto pode trabalhar de cada vez', desc: S.d.claude?.run ? `${S.d.claude.run.turns || 0} voltas, ${S.d.claude.run.minutes || 0} minutos.` : aLer1('claude'), accoes: [ac('Editar', quantoTrabalha)] },
        { id: 'i9', nome: 'A IA começa a mudança seguinte sozinha?', desc: N().construcao?.estado === 'ligada' ? 'Sim, enquanto houver peças por fazer. Pára em cada uma para você ver.' : 'Não. Só começa quando alguém carrega em «Começar».', estado: N().construcao?.estado === 'ligada' ? 'Ligado' : 'Desligado', accoes: [ac(N().construcao?.estado === 'ligada' ? 'Pausar' : 'Ver as peças por fazer', () => (N().construcao?.estado === 'ligada' ? pausarConstrucao() : ir({ pag: 'Trabalho', tarefa: '', vista: 'guiado' })))] }]),
        { id: 'i3', nome: 'Fornecedores e chaves', desc: Object.values(S.d.modelos?.providers || {}).filter((p) => p.ready).map((p) => p.label).join(', ') || (aLer1('modelos') || 'Nenhum ligado.'), accoes: [ac('Abrir', fornecedores)] },
        { id: 'i10', nome: 'Que modelo faz o quê', desc: aLer1('quemFaz') || `Rápido, Sonnet ou Opus, conforme o trabalho. ${S.d.quemFaz?.ligados?.claude ? 'O Sonnet e o Opus estão ligados.' : 'O Sonnet e o Opus ainda não têm chave: por agora responde sempre o rápido.'}`, accoes: [ac('Abrir', quemFazOQue)] },
        { id: 'i4', nome: 'Papéis da IA', desc: aLer1('personas') || lista(S.d.personas?.personas).map((p) => p.label).join(', '), accoes: [ac('Editar', papeis)] },
        { id: 'i5', nome: 'Instruções e métodos', desc: aLer1('instrucoes') || conta(lista(S.d.instrucoes).length, 'instrução, com versões', 'instruções, com versões'), accoes: [ac('Editar', instrucoes)] },
        ...(S.user?.role === 'super_admin' ? [{ id: 'i8', nome: 'O Claude nos outros projectos', desc: 'Onde está ligado, e onde falta.', accoes: [ac('Abrir', ligacoesClaude)] }] : []),
        !S.pid ? null : { id: 'i7', nome: 'Casos para testar a IA', desc: 'O que pediu para corrigir, guardado como teste.', accoes: [ac('Abrir', casosIA)] },
        { id: 'i6', nome: 'Ferramentas permitidas', desc: aLer1('ferramentas') || `${lista(S.d.ferramentas).filter((t) => t.on).length} de ${lista(S.d.ferramentas).length} ligadas.`, accoes: [ac('Editar', ferramentas)] },
      ].filter(Boolean))),
      Plataforma: () => (S.user?.role === 'super_admin' ? comTexto('Vale para todos os projectos.', [], linhas([
        { id: 'a1', nome: 'Conta GitHub', desc: S.d.git?.accountName || S.d.git?.account || 'Para criar e ligar repositórios.', estado: aLer1('git') || (S.d.git?.hasToken ? 'Ligado' : 'Por ligar'), accoes: [ac('Abrir', contaGit)] },
        { id: 'a2', nome: 'Entrada com Google', desc: lista(S.d.google?.allowedDomains).join(', ') || 'Que domínios podem entrar.', estado: aLer1('google') || (S.d.google?.clientId ? 'Ligado' : 'Por ligar'), accoes: [ac('Configurar', entradaGoogle)] },
        { id: 'a5', nome: 'Pesquisa na internet', desc: 'Para decisões que dependem do que é verdade hoje.', estado: aLer1('pesquisa') || (S.d.pesquisa?.ligada ? 'Ligada' : 'Por ligar'), accoes: [ac('Configurar', ligarPesquisa)] },
        { id: 'a3', nome: 'Pessoas', desc: aLer1('utilizadores') || `${conta(lista(S.d.utilizadores).length, 'pessoa com conta', 'pessoas com conta')}. Criar, mudar ou arquivar.`, accoes: [ac('Abrir', contasPlataforma)] },
        { id: 'a4', nome: 'Regras da casa e perguntas das páginas', desc: N().casa?.regras || 'O que vai com cada tarefa, e o que cada página pergunta.', accoes: [ac('Abrir', daCasa)] },
      ])) : comTexto('Só o administrador muda isto.', [], '')),
      'A minha conta': () => comTexto('Só você vê.', [], linhas([
        { id: 'c1', nome: 'Nome, email e password', desc: `${S.user?.name}, ${S.user?.email}`, accoes: [ac('Editar', mudarConta), ac('Mudar a password', mudarPassword)] },
        ...(S.user?.role === 'client' ? [] : [{ id: 'c2', nome: 'Chaves para ligar o Claude', desc: 'As que já criou continuam a funcionar. Cada chave tem o acesso da sua conta.', estado: conta(lista(S.d.chaves).length, 'chave', 'chaves'), accoes: [ac('Criar chave', () => janela('Criar uma chave', [{ id: 'label', nome: 'Para quê?', obrigatorio: true }], async (v) => { const r = await api('/auth/access-keys', { method: 'POST', body: v }); esquecer('chaves'); await carregar(); setTimeout(() => janela('Copie agora', [{ id: 'k', nome: 'A chave. Só aparece uma vez', valor: r.key }, { id: 'c', nome: 'Ou o comando, para o Claude Code no seu computador', tipo: 'texto', valor: `claude mcp add --scope user --transport http yourlab ${window.location.origin}/api/projects/mcp --header "Authorization: Bearer ${r.key}"` }], () => true, { botao: 'Já copiei' }), 0); }, { botao: 'Criar' })), ...lista(S.d.chaves).map((k) => ac(`Revogar ${k.label}`, () => confirmar(`Revogar «${k.label}»?`, 'O que usa esta chave deixa de entrar.', () => pedir(`/auth/access-keys/${encodeURIComponent(k.id)}`, { method: 'DELETE' }, 'Revogada.', 'chaves'), 'Revogar')))] }]),
        { id: 'c4', nome: 'Avisos', desc: 'O que aparece na sua página Hoje.', accoes: [S.pid && !N().cliente ? ac('Escolher avisos', escolherAvisos) : null] },
        ...(S.user?.role === 'client' ? [] : [{ id: 'c7', nome: 'Uma IA vai usar esta sessão por mim', desc: S.user?.assistente ? 'Ligado: o que se faz aqui fica escrito como feito pela IA, em seu nome.' : 'Ligue antes de a deixar mexer no seu browser. O histórico passa a dizer o que foi ela e o que foi você.', estado: S.user?.assistente ? 'Ligado' : '', accoes: [ac(S.user?.assistente ? 'Voltei a ser eu' : 'Ligar', () => mudarAssistente(!S.user?.assistente))] }]),
        { id: 'c6', nome: 'Aspecto', desc: TEMAS.find(([k]) => k === temaEscolhido())?.[1], accoes: [ac('Mudar', mudarTema)] },
        { id: 'c5', nome: 'Visita guiada', desc: 'Mostra para que serve cada página.', accoes: [ac('Começar', visita)] },
        { id: 'c3', nome: 'Terminar sessão', desc: 'Neste aparelho.', accoes: [ac('Sair', sair)] },
      ])),
    },
  },
};
/** Enquanto não se leu, diz-se isso: «Por ligar» só quando se sabe. */
const aLer1 = (fonte) => (S.d[fonte] === undefined ? (falhou(fonte) ? 'Não consegui ler' : 'A ler…') : '');
/** O que só se lê quando se abre esse separador. */
const FONTES_TAB = { 'Canvas/Sucesso e limites': ['intencao'], 'Plano/Temas': ['temas'], 'Desenho/Dados': [], 'Trabalho/Sugestões da IA': ['sugestoes'], 'Biblioteca/O que a IA lê': ['pasta'], 'Definições/IA': ['claude', 'modelos', 'quemFaz', 'personas', 'ferramentas', 'instrucoes'], 'Definições/Regras da casa': ['casa'], 'Decisões/Tomadas': ['deriva'], 'Hoje/Desde a última visita': ['historico'], 'Definições/Plataforma': ['pesquisa', 'git', 'google', 'utilizadores'], 'Definições/A minha conta': ['chaves'] };

const ligacao = (u) => (/^https?:\/\//.test(u || '') ? u : '');
const mudarAlojamento = () => { const a = N().alojamento || {}; janela('Onde corre', [{ id: 'sitio', nome: 'Onde', valor: a.sitio, obrigatorio: true, ajuda: 'Exemplo: um servidor na Europa' }, { id: 'custo', nome: 'Quanto custa por mês', valor: a.custo }, { id: 'motivo', nome: 'Porquê este?', valor: a.motivo }, { id: 'teste', nome: 'Endereço do teste', valor: a.teste, ajuda: 'https://…' }, { id: 'producao', nome: 'Endereço da produção', valor: a.producao, ajuda: 'https://…' }], (v) => mudar('alojamento', v)); };
const editarProjecto = () => { const p = S.d.projecto; janela('O projecto', [{ id: 'name', nome: 'Nome', valor: p.name, obrigatorio: true }, { id: 'clientName', nome: 'Cliente', valor: p.clientName, ajuda: 'Vazio: é um projecto interno.' }, { id: 'description', nome: 'O que é, numa frase', valor: p.description }], (v) => pedir(P(), { method: 'PATCH', body: { ...v, projectType: v.clientName ? (p.projectType === 'interno' ? 'ideia' : p.projectType) : 'interno' } }, 'Guardado.', 'projecto').then(lerProjectos)); };
const estadoProjecto = (e, texto) => confirmar(e === 'lixo' ? `Apagar ${S.d.projecto.name}?` : `Arquivar ${S.d.projecto.name}?`, texto, async () => { await api(`${Q()}/nova/estado`, { method: 'POST', body: { estado: e } }); await lerProjectos(); ir({ pid: '' }); }, e === 'lixo' ? 'Apagar' : 'Arquivar');
const convidar = () => janela('Convidar para este projecto', [{ id: 'email', nome: 'Email', tipo: 'email', obrigatorio: true, ajuda: 'A pessoa já tem de ter conta na plataforma.' }, { id: 'role', nome: 'O que pode fazer', tipo: 'escolha', opcoes: [['client', 'Cliente: vê o que está pronto e responde'], ['partner', 'Parceiro: trabalha no projecto']] }], (v) => pedir(`${P()}/members`, { method: 'POST', body: v }, 'Já tem acesso.', 'projecto'), { botao: 'Convidar' });
