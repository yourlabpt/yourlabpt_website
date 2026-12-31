/**
 * Nova plataforma, Plano: a semana, as fases e a proposta comercial, na mesma página porque são a mesma
 * lista vista de três distâncias. O que o cliente lê na proposta são as fases do plano; fechar uma fase
 * deixa pedir o pagamento dela; e quando o plano e a proposta aceite deixam de dizer o mesmo, vê-se.
 * O modelo está em lib/nova-comercial.js. Os valores vêm só da proposta, e só para quem gere o projecto.
 */
/* eslint-disable no-unused-vars, no-undef */
const PARTES_PLANO = [['semana', 'Semana'], ['fases', 'Fases'], ['proposta', 'Proposta']];
const irPlano = (parte) => ir({ pag: 'Plano', vista: 'guiado', tarefa: '' }).then(() => { S.pl = parte; window.history.replaceState(null, '', endereco()); return carregar(); });
const fasesPl = () => lista(N().fases);
const NOME_FASE = { por_comecar: ['Por começar', ''], em_curso: ['Em curso', 'ok'], fechada: ['Fechada', 'ok'] };
const nomeDaFase = (f) => `Fase ${f.numero}: ${f.nome}`;
/** As três com que um projecto nasce. São um exemplo, e não um plano. */
const deModelo1 = (l) => l.length === 3 && ['mvp validavel', 'operacao e relatorios', 'integracoes finais'].every((n, i) => l[i].nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === n);
const faseCorrente = () => fasesPl().find((f) => f.estado === 'em_curso') || fasesPl().find((f) => f.estado !== 'fechada') || null;
const pagamentosPor = (estado) => lista(N().pagamentos).filter((m) => m.estado === estado);
const aceite1 = () => Object.entries(N().comercial?.propostas || {}).find(([, p]) => p.estado === 'aceite') || null;

// ---- as fases ------------------------------------------------------------------------------
const naPlataforma = (f) => doProjecto('phases').findIndex((x, i) => (x.id || `F${i + 1}`) === f.chave);
const estadoFase = (f, status) => gravarProjecto({ phases: doProjecto('phases').map((x, i) => (i === naPlataforma(f) ? { ...x, status } : x)) }, status === 'done' ? 'Fechada.' : 'Em curso.');
/** Fechar é dizer que cada critério se viu. No repositório a plataforma mede primeiro o que consegue. */
const fecharFase1 = (f) => (f.deOnde === 'repositorio' ? fecharFase(lista(foto().phases).find((x) => x.file === f.chave))
  : janela(`Fechar «${f.nome}»?`, f.criterios.map((c, i) => ({ id: `c${i}`, nome: c, tipo: 'escolha', opcoes: [['', 'Ainda não vi'], ['1', 'Vi a funcionar']] })), (v) => { if (Object.values(v).some((x) => !x)) throw new Error('Falta ver uma destas a funcionar.'); return estadoFase(f, 'done'); }, { botao: 'Fechar a fase', texto: pagamentoDaFase(f)?.estado === 'por_vir' ? 'Ao fechar, já se pode pedir o pagamento dela.' : '' }));
const mudarFase = (f) => (f.deOnde === 'repositorio' ? abrirFicheiro(f.chave, nomeDaFase(f)) : editarFase(naPlataforma(f)));
const novaFase1 = () => (ligada() ? novoFicheiro('phase', 'Nova fase', 'O que se entrega. Exemplo: avisos de contactos') : editarFase());
function pagamentoDaFase(f) {
  const p = aceite1()?.[1];
  const prometida = p && p.fases.find((x) => x.chave === f.chave || x.nome.toLowerCase() === f.nome.toLowerCase());
  return prometida ? lista(N().pagamentos).find((m) => m.fase === prometida.chave) || null : null;
}
const PAGO = { por_vir: ['Por vir', ''], por_pedir: ['Já pode pedir', 'av'], pedido: ['Pedido', ''], recebido: ['Recebido', 'ok'] };
/** O que uma fase traz, e o que falta para o cliente a perceber. */
const faltaNaFase = (f) => [!f.objectivo && 'o que fica a funcionar no fim', !f.entregas.length && 'o que se entrega', !f.criterios.length && 'quando fica fechada', !f.semanas && 'quantas semanas'].filter(Boolean);
const corpoFase = (f) => {
  const falta1 = faltaNaFase(f);
  const pg = pagamentoDaFase(f);
  return `<div class="fase-corpo">${f.objectivo ? `<p>${h(f.objectivo)}</p>` : ''}
${f.entregas.length ? `<div><h4>O que se entrega</h4>${filas(f.entregas.map(h))}</div>` : ''}${f.criterios.length ? `<div><h4>Fica fechada quando</h4>${filas(f.criterios.map(h))}</div>` : ''}
${f.requisitos.length ? `<div><h4>O que alguém passa a conseguir</h4>${filas([...f.requisitos.slice(0, 6).map((r) => h(r.titulo)), ...(f.requisitos.length > 6 ? [`<span class="m">E mais ${f.requisitos.length - 6}.</span>`] : [])])}</div>` : ''}
${falta1.length ? `<p class="m av1">Falta dizer ${h(falta1.join(', ').replace(/, ([^,]*)$/, ' e $1'))}. É isto que o cliente lê.</p>` : ''}
${pg ? `<p class="m">Pagamento desta fase: <b class="e ${PAGO[pg.estado][1]}">${PAGO[pg.estado][0]}</b>. ${elo('Ver a proposta', () => irPlano('proposta'))}</p>` : ''}
<div class="fila junta">${f.estado === 'fechada' ? '' : bt('Fechar a fase', () => fecharFase1(f))}${f.estado === 'por_comecar' && f.deOnde === 'plataforma' ? bt('Começar', () => estadoFase(f, 'active')) : ''}${bt('Mudar', () => mudarFase(f))}${bt('Ver os requisitos', async () => { await ir({ pag: 'Requisitos' }); R1.como = 'fase'; await ir({ tab: 'Requisitos' }); })}</div></div>`;
};
function planoFases() {
  const l = fasesPl();
  const modelo = deModelo1(l) && l[0].deOnde === 'plataforma';
  if (!l.length || modelo) return cartao(`<h2>${modelo ? 'Estas fases vieram com o projecto' : 'Ainda não há fases'}</h2><p>${modelo ? 'São um exemplo. Escreva as suas: cada uma acaba com uma coisa que o cliente abre e usa.' : 'Uma fase são várias semanas que acabam numa entrega: uma coisa que o cliente abre e usa.'} É por elas que a IA constrói, e é com elas que se faz a proposta.</p><div class="fila">${bt(modelo ? 'Acertar a primeira' : 'Escrever a primeira', () => (modelo ? editarFase(0) : novaFase1()), 'p')}${bt('Fazer a proposta', () => irPlano('proposta'), 's')}</div>`, 'foco') + (modelo ? cartao(`<h3>As de exemplo</h3><div class="w">${l.map((f) => linhaSimples(`<b>${h(nomeDaFase(f))}</b>`, 'Mudar', () => editarFase(naPlataforma(f)), f.objectivo)).join('')}</div>`, 'junto') : '');
  const f0 = faseCorrente();
  const abertas = l.filter((f) => f.estado !== 'fechada').length;
  return (f0 ? cartao(`<p class="m">${f0.estado === 'em_curso' ? 'A fase de agora' : 'A próxima fase'}</p><h2>${h(f0.nome)}</h2>${corpoFase(f0)}`, 'foco') : cartao(`<h2>Todas as fases estão fechadas</h2><p>O que se prometeu está entregue. Uma fase nova começa por uma necessidade nova.</p>${bt('Escrever outra fase', novaFase1, 'p')}`, 'verde'))
    + cartao(`<div class="fila entre"><h3>Todas, por ordem</h3>${bt('Nova fase', novaFase1)}</div><div class="w">${l.map((f) => { const aberta = S.fase === f.chave; const [t, c] = NOME_FASE[f.estado]; const diz = [f.semanas && conta(f.semanas, 'semana', 'semanas'), f.requisitos.length && conta(f.requisitos.length, 'requisito', 'requisitos'), faltaNaFase(f).length && 'falta escrever'].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase()); return `<div class="linha"><button type="button" class="r" aria-expanded="${aberta}" ${faz(() => { S.fase = aberta ? '' : f.chave; desenhar(); })}><span><b>${h(nomeDaFase(f))}</b>${diz ? `<br><span class="m">${h(diz)}</span>` : ''}</span><span class="lado e ${c}">${t}</span></button>${aberta ? corpoFase(f) : ''}</div>`; }).join('')}</div><p class="m">${abertas ? `${conta(abertas, 'por fechar', 'por fechar')}. ` : ''}A ordem muda-se em ${elo('Tudo, Fases', () => ir({ tab: 'Fases' }))}.</p>`, 'completo');
}

// ---- a proposta ----------------------------------------------------------------------------
const NOME_PROPOSTA = { rascunho: ['Por enviar', ''], enviada: ['Enviada', 'av'], aceite: ['Aceite', 'ok'], recusada: ['Recusada', ''], substituida: ['Substituída', ''] };
const dinheiro = (n, moeda = 'EUR') => { try { return new Intl.NumberFormat('pt-PT', { style: 'currency', currency: moeda }).format(Number(n) || 0); } catch { return `${n} ${moeda}`; } };
const propostasFeitas = () => lista(S.d.propostas?.proposals);
const porEstado1 = (id, estado) => async () => { await mudar('proposta_estado', { id, estado }); };
/** As fases com valor entram na proposta, por ordem; as outras ficam para outra vez, e sabe-se quais. */
const comValor = (f, valor) => {
  const todas = f.map((x, i) => ({ ...x, amount: Number(String(valor(i) || '').replace(',', '.')) || 0 }));
  return { phases: todas.filter((x) => x.amount > 0).map((x, i) => ({ ...x, order: i + 1 })), leftOut: todas.filter((x) => !(x.amount > 0)).map((x) => ({ id: x.id, name: x.name })) };
};
/** «Nome | valor | explicação», um por linha. Uma linha sem valor não se perde calada: diz-se qual é. */
const extrasDe = (t) => linhasTexto(t).map((x) => { const [name, valor, note = ''] = x.split('|').map((y) => y.trim()); const amount = Number(String(valor || '').replace(/[€\s]/g, '').replace(',', '.')) || 0; if (!amount) throw new Error(`Falta o valor de «${name}».`); return { name, amount, note }; });
/** O cliente lê o que ficou de fora, com o nome que a fase tem no plano. */
const fraseDeFora = (fora) => (fora.length ? [`${fora.length === 1 ? 'Esta fase fica' : 'Estas fases ficam'} para depois, com orçamento próprio: ${fora.map((x) => x.name).join('; ')}`] : []);
/** As condições, uma por fase, com o que ela já diz. O que se escreve aqui é só o que o plano não sabe: valores e palavras ao cliente. */
const gerarProposta = async () => {
  const { config: c, last } = await api(`${P()}/proposal-config`);
  const u = last || {};
  const f = lista(c.phases);
  const s = { ...(c.summary || {}), ...Object.fromEntries(Object.entries(u.summary || {}).filter(([, v]) => lista(v).length || (typeof v === 'string' && v))) };
  const ideia = N().ideia || '';
  const antes = (x) => lista(u.phases).find((y) => y.id === x.id)?.amount || '';
  const emLinhas = (v) => lista(v).join('\n');
  const semFora = (v) => lista(v).filter((x) => !/^Est(a fase fica|as fases ficam) para depois, com orçamento próprio/.test(x));
  janela('Fazer a proposta', [
    ...f.map((x, i) => ({ id: `v${i}`, nome: `Fase ${i + 1}: ${x.name}`, tipo: 'number', valor: x.amount || antes(x), ajuda: `Valor em ${c.currency}, sem IVA. ${x.durationWeeks ? `${conta(x.durationWeeks, 'semana', 'semanas')}, ` : ''}${conta(lista(x.deliverables).length, 'entrega', 'entregas')}.` })),
    { id: 'subtitle', nome: 'O projecto, em quatro palavras', valor: u.subtitle && u.subtitle !== 'Proposta comercial' ? u.subtitle : '', ajuda: 'Aparece na capa. Exemplo: A loja na internet.' },
    { id: 'businessContext', nome: 'O problema do cliente, numa frase', tipo: 'texto', linhas: 2, valor: s.businessContext || ideia.slice(0, 160), obrigatorio: true }, { id: 'solutionOverview', nome: 'O que vamos fazer por ele, numa frase', tipo: 'texto', linhas: 2, valor: s.solutionOverview, obrigatorio: true },
    { id: 'included', nome: 'O que está incluído no preço, um por linha', tipo: 'texto', linhas: 4, valor: emLinhas(u.included), ajuda: 'Vazio: aparecem os nomes das fases.' },
    { id: 'exclusions', nome: 'O que não está incluído, um por linha', tipo: 'texto', linhas: 4, valor: emLinhas(semFora(last ? u.exclusions : c.exclusions)) },
    { id: 'clientSide', nome: 'O que trata o cliente, um por linha', tipo: 'texto', linhas: 3, valor: emLinhas(u.clientSide) },
    { id: 'deadline', nome: 'Em quanto tempo', valor: u.deadline, ajuda: 'Exemplo: 3 meses. Vazio: somam-se as semanas das fases.' }, { id: 'deadlineMax', nome: 'E no máximo', valor: u.deadlineMax, ajuda: 'Exemplo: 6 meses' },
    { id: 'highlight', nome: 'A parte principal', valor: u.highlight, ajuda: 'O que o cliente mais quer. Exemplo: A sala de aula. Vazio: não há essa página.' }, { id: 'highlightItems', nome: 'O que essa parte faz, um por linha', tipo: 'texto', linhas: 3, valor: emLinhas(u.highlightItems), ajuda: 'O que faz | mais uma frase curta' },
    { id: 'parts', nome: 'Os valores por dentro de cada fase, uma por linha', tipo: 'texto', linhas: 4, valor: emLinhas(u.parts), ajuda: 'Pela ordem das fases: ecrãs | lógica | o que faz | base de dados | o que guarda. Exemplo: 60 | 110 | Convites e papéis | 80 | Pessoas. A soma tem de dar o valor da fase.' },
    { id: 'modules', nome: 'Os módulos e as ligações, um por linha', tipo: 'texto', linhas: 4, valor: emLinhas(u.modules), ajuda: 'Grupo | Nome | o que faz | a que se liga; e a que mais. Um * antes do nome destaca-o. Três ou quatro por grupo.' },
    { id: 'extras', nome: 'Pago por inteiro ao começar, um por linha', tipo: 'texto', linhas: 2, valor: lista(u.extras).map((x) => [x.name, x.amount, x.note].filter(Boolean).join(' | ')).join('\n'), ajuda: 'Nome | valor | explicação. Exemplo: Domínio | 15 | um ano' },
    { id: 'deferPercent', nome: 'Que parte do trabalho não se paga em dinheiro (%)', tipo: 'number', valor: u.deferPercent || '', ajuda: 'Quando recebe outra coisa em troca, como uma parte das vendas. Vazio: paga-se tudo.' },
    { id: 'deferName', nome: 'O que recebe em troca', valor: u.deferName, ajuda: 'Exemplo: 10 % das vendas, até somar 2 000 €' }, { id: 'deferNote', nome: 'Como funciona essa troca', tipo: 'texto', linhas: 2, valor: u.deferNote }, { id: 'deferTotal', nome: 'Quanto soma essa troca, ao todo (€)', tipo: 'number', valor: u.deferTotal || '' },
    { id: 'maintenanceAmount', nome: 'Manutenção por mês, depois do lançamento (€)', tipo: 'number', valor: u.maintenanceAmount || '', ajuda: 'Vazio: não há essa página.' }, { id: 'maintenancePercent', nome: 'Mais que parte do que receber (%)', tipo: 'number', valor: u.maintenancePercent || '' },
    { id: 'maintenanceOf', nome: 'Parte de quê', valor: u.maintenanceOf, ajuda: 'Exemplo: da comissão bruta desse mês' }, { id: 'maintenanceName', nome: 'Numa palavra', valor: u.maintenanceName, ajuda: 'Exemplo: comissão. Dá «Num mês com 100 € de comissão».' }, { id: 'maintenanceNote', nome: 'O que inclui, e até quando', valor: u.maintenanceNote },
    { id: 'reviewTitle', nome: 'Quando se decide se continua', valor: u.reviewTitle, ajuda: 'Exemplo: Ao 6.º mês.' }, { id: 'reviewItems', nome: 'O que pode acontecer nessa altura, um por linha', tipo: 'texto', linhas: 3, valor: emLinhas(u.reviewItems), ajuda: 'O caso | o que se faz' },
    { id: 'monthlyCosts', nome: 'Custos que o cliente paga todos os meses, um por linha', tipo: 'texto', linhas: 4, valor: emLinhas(u.monthlyCosts), ajuda: 'A primeira linha dá os títulos. Exemplo: Por mês | Valor. Depois: Servidor | 20 €' }, { id: 'monthlyNote', nome: 'Como se fizeram essas contas', valor: u.monthlyNote },
    { id: 'openQuestions', nome: 'O que falta decidir, um por linha', tipo: 'texto', linhas: 3, valor: emLinhas(u.openQuestions), ajuda: 'Pergunta | até quando' },
    { id: 'decided', nome: 'O que já está decidido, um por linha', tipo: 'texto', linhas: 2, valor: emLinhas(u.decided) }, { id: 'suggestion', nome: 'Uma sugestão, que não é condição', tipo: 'texto', linhas: 2, valor: u.suggestion },
    { id: 'initialPercent', nome: 'Quanto paga ao começar (%)', tipo: 'number', valor: u.initialPercent ?? c.initialPercent }, { id: 'finalPercent', nome: 'Quanto paga no fim (%)', tipo: 'number', valor: u.finalPercent ?? c.finalPercent, ajuda: 'Com 0, paga ao assinar e depois só cada fase que aceitar.' }, { id: 'validityDays', nome: 'Dias em que a proposta vale', tipo: 'number', valor: u.validityDays || c.validityDays }, { id: 'warrantyDays', nome: 'Dias a corrigir erros sem custo', tipo: 'number', valor: u.warrantyDays ?? c.warrantyDays },
    { id: 'notes', nome: 'Outras condições, uma por linha', tipo: 'texto', valor: emLinhas(last ? u.notes : c.notes) },
  ], async (v) => {
    const { phases, leftOut } = comValor(f, (i) => v[`v${i}`]);
    if (!phases.length) throw new Error('Diga o valor de pelo menos uma fase.');
    const n = Object.fromEntries(['initialPercent', 'finalPercent', 'validityDays', 'warrantyDays', 'deferPercent'].map((k) => [k, Number(v[k]) || 0]));
    const l = Object.fromEntries(['included', 'clientSide', 'monthlyCosts', 'openQuestions', 'notes', 'highlightItems', 'parts', 'modules', 'decided', 'reviewItems'].map((k) => [k, linhasTexto(v[k])]));
    esquecer('propostas', 'nova');
    await pedir(`${P()}/generate`, { method: 'POST', body: { mode: 'commercial', proposalConfig: { ...c, ...n, ...l, phases, leftOut, subtitle: v.subtitle || c.subtitle, extras: extrasDe(v.extras), deferName: v.deferName, deferNote: v.deferNote, monthlyNote: v.monthlyNote, ...Object.fromEntries(['deadline', 'deadlineMax', 'highlight', 'suggestion', 'maintenanceOf', 'maintenanceName', 'maintenanceNote', 'reviewTitle', 'deferTotal', 'maintenanceAmount', 'maintenancePercent'].map((k) => [k, v[k] || ''])), summary: { ...s, goals: [], scopeInPlainLanguage: '', businessContext: v.businessContext, solutionOverview: v.solutionOverview }, exclusions: [...linhasTexto(v.exclusions), ...fraseDeFora(leftOut)] } } }, 'Proposta pronta. Leia-a antes de a enviar.', 'projecto', 'propostas', 'nova');
    if (S.pag === 'Plano') await irPlano('proposta');
  }, { botao: 'Fazer a proposta', texto: 'Poucas palavras: são páginas para mostrar ao cliente, e cada uma só existe se a preencher. Começa pela última que fez. Uma fase sem valor fica fora desta proposta, e a proposta di-lo.' });
};
function linhaProposta(g) {
  const p = N().comercial?.propostas?.[g.id];
  const [t, c] = NOME_PROPOSTA[p?.estado || 'rascunho'];
  const e = p?.estado || 'rascunho';
  return { id: g.id, nome: `${dinheiro(g.total, g.currency)}, ${conta(g.phases.length, 'fase', 'fases')}`, desc: `Feita ${quandoHora(g.at)}.${p?.por && e !== 'rascunho' ? ` ${t} ${quando(p.em)}, por ${p.por}.` : ''}`, estado: '', lado: t, cls: c,
    accoes: [ac('Ler', abrirGerado({ id: g.id, label: 'Proposta' })), ['rascunho'].includes(e) ? ac('Já a enviei', porEstado1(g.id, 'enviada')) : null, ['rascunho', 'enviada', 'recusada'].includes(e) ? ac('Foi aceite', porEstado1(g.id, 'aceite')) : null, e === 'enviada' ? ac('Foi recusada', porEstado1(g.id, 'recusada')) : null, e === 'aceite' ? ac('Afinal não foi aceite', () => confirmar('Deixar de contar como aceite?', 'Os pagamentos deixam de se seguir por ela. O que já marcou como recebido fica guardado.', porEstado1(g.id, 'enviada'), 'Sim, tirar')) : null, e === 'aceite' ? null : ac('Apagar', () => confirmar('Apagar esta proposta?', 'O documento apaga-se de vez.', () => pedir(`${P()}/generated/${rota(g.id)}`, { method: 'DELETE' }, 'Apagada.', 'projecto', 'propostas', 'nova')))] };
}
function cartaoPagamentos(g) {
  const l = lista(N().pagamentos);
  const valor = (m) => g.milestones.find((x) => x.key === m.id)?.amount || 0;
  const soma = (x) => x.reduce((s, m) => s + valor(m), 0);
  const marcar = (m, estado) => () => mudar('pagamento_estado', { proposta: m.proposta, id: m.id, estado });
  const botao = { por_pedir: ['Já o pedi', 'pedido'], pedido: ['Já o recebi', 'recebido'] };
  return cartao(`<h3>Os pagamentos seguem as fases</h3><p class="saldo"><b>${dinheiro(soma(l.filter((m) => m.estado === 'recebido')), g.currency)}</b> <span class="m">recebidos de ${dinheiro(g.total, g.currency)}</span></p><div class="w">${l.map((m) => { const [t, c] = PAGO[m.estado]; const b = botao[m.estado]; return `<div class="r pagar"><span><b>${h(m.nome)}</b><br><span class="m">${m.estado === 'por_vir' ? `${h(m.quando)}.` : m.em && m.estado !== 'por_pedir' ? `${t} ${quando(m.em)}, por ${h(m.por)}.` : 'A fase está entregue: já pode pedir.'}</span></span><span class="lado"><b>${dinheiro(valor(m), g.currency)}</b><br><span class="e ${c}">${t}</span></span>${b ? bt(b[0], marcar(m, b[1])) : m.estado === 'recebido' ? bt('Anular', marcar(m, '')) : ''}</div>`; }).join('')}</div>`, 'completo');
}
/** O plano e o que o cliente aceitou, lado a lado, onde já não dizem o mesmo. */
const cartaoDiferencas = () => { const l = lista(N().diferencas); return l.length ? cartao(`<h3>O plano e a proposta aceite não dizem o mesmo</h3><p>O cliente está à espera do que aceitou. Acerte a fase, ou combine com ele e faça outra proposta.</p>${l.slice(0, 6).map((x) => `<div class="diverge"><p><b>${h(x.fase)}</b></p><div class="cv-lados"><div><span class="m">A proposta aceite</span><p>${h(x.proposta)}</p></div><div><span class="m">O plano, agora</span><p>${h(x.plano)}</p></div></div>${fasesPl().some((f) => f.chave === x.chave) ? `<div class="fila junta">${bt('Acertar a fase', () => mudarFase(fasesPl().find((f) => f.chave === x.chave)))}</div>` : ''}</div>`).join('')}<div class="fila">${bt('Fazer outra proposta', gerarProposta, 's')}</div>`, 'laranja') : ''; };
function planoProposta() {
  if (porLer('propostas')) return '<p class="espera">A ler as propostas…</p>';
  if (falhou('propostas')) return cartao(`<h2>As propostas são de quem gere o projecto</h2><p>${h(falhou('propostas'))}</p>`);
  const l = propostasFeitas();
  const fs = fasesPl();
  const falta1 = fs.filter((f) => faltaNaFase(f).length);
  const oQueDiz = cartao(`<h3>O que o cliente vai ler</h3><div class="w">${fs.map((f) => linhaSimples(`<b>${h(nomeDaFase(f))}</b>`, faltaNaFase(f).length ? 'Falta escrever' : f.semanas ? conta(f.semanas, 'semana', 'semanas') : '', () => { S.fase = f.chave; return irPlano('fases'); }, faltaNaFase(f).length ? `Falta dizer ${faltaNaFase(f).join(', ').replace(/, ([^,]*)$/, ' e $1')}.` : f.entregas.join('. '), faltaNaFase(f).length ? 'e av' : 'm')).join('')}</div>`, 'junto');
  if (!l.length) return cartao(`<h2>A proposta sai das fases</h2><p>${fs.length ? `As mesmas ${conta(fs.length, 'fase', 'fases')} do plano, com os requisitos de cada uma em palavras do cliente. O que ele aceitar é o que a IA constrói, e cada fase fechada deixa pedir o pagamento dela.` : 'Escreva primeiro as fases: é delas que a proposta nasce.'}</p>${falta1.length && !deModelo1(fs) ? `<p class="m av1">${falta1.length === 1 ? 'Uma fase ainda não diz' : `${falta1.length} fases ainda não dizem`} tudo o que o cliente precisa de ler.</p>` : ''}<div class="fila">${fs.length && !deModelo1(fs) ? (falta1.length ? bt('Acertar as fases', () => irPlano('fases'), 'p') + bt('Fazer a proposta assim', gerarProposta, 's') : bt('Fazer a proposta', gerarProposta, 'p')) : bt('Escrever as fases', () => irPlano('fases'), 'p')}</div>`, 'foco') + (fs.length ? oQueDiz : '');
  const a = aceite1();
  const ga = a && l.find((g) => g.id === a[0]);
  const g0 = ga || l[0];
  const e0 = N().comercial?.propostas?.[g0.id]?.estado || 'rascunho';
  const topo = ga ? '' : cartao(`<p class="m">${e0 === 'enviada' ? 'À espera do cliente' : e0 === 'recusada' ? 'Foi recusada' : 'Pronta, por enviar'}</p><h2>${dinheiro(g0.total, g0.currency)}</h2><p>${conta(g0.phases.length, 'fase', 'fases')}. Vale ${conta(g0.validityDays, 'dia', 'dias')}. ${e0 === 'rascunho' ? 'Leia-a como se fosse o cliente, e só depois a envie.' : e0 === 'enviada' ? 'Quando ele responder, diga aqui.' : 'Pode mudar as fases ou os valores, e fazer outra.'}</p><div class="fila">${e0 === 'recusada' ? bt('Fazer outra', gerarProposta, 'p') : e0 === 'enviada' ? bt('Foi aceite', porEstado1(g0.id, 'aceite'), 'p') : bt('Ler a proposta', abrirGerado({ id: g0.id, label: 'Proposta' }), 'p')}${e0 === 'rascunho' ? bt('Já a enviei', porEstado1(g0.id, 'enviada'), 's') : bt('Ler', abrirGerado({ id: g0.id, label: 'Proposta' }), 's')}</div>`, 'foco');
  return cartaoDiferencas() + (ga ? cartaoPagamentos(ga) : topo)
    + cartao(`<div class="fila entre"><h3>As propostas</h3>${bt('Fazer outra', gerarProposta)}</div><div class="w">${l.map((g) => { const x = linhaProposta(g); const aberta = S.lin === x.id; return `<div class="linha"><button type="button" class="r" aria-expanded="${aberta}" ${faz(() => { S.lin = aberta ? '' : x.id; desenhar(); })}><span><b>${h(x.nome)}</b><br><span class="m">${h(x.desc)}</span></span><span class="lado e ${x.cls}">${h(x.lado)}</span></button>${aberta ? `<div class="accoes">${x.accoes.filter(Boolean).map((y) => bt(y.nome, y.fn, /^Apagar/.test(y.nome) ? 'k perigo' : 'k')).join('')}</div>` : ''}</div>`; }).join('')}</div>`, 'completo') + oQueDiz;
}

// ---- a página ------------------------------------------------------------------------------
function guiadoPlanoInteiro() {
  const parte = S.sub ? 'semana' : S.pl || 'semana';
  if (parte === 'proposta' && porLer('propostas')) ler('propostas').then((leu) => { if (leu && S.pag === 'Plano') { if (S.d.propostas?.registou) { esquecer('nova'); carregar(); } else desenhar(); } });
  const trilho = S.sub ? '' : `<nav class="abas" aria-label="Que parte do plano">${PARTES_PLANO.map(([k, t]) => { const n = k === 'proposta' ? pagamentosPor('por_pedir').length + (lista(N().diferencas).length ? 1 : 0) : 0; return `<button type="button" class="t" aria-pressed="${k === parte}" ${faz(() => irPlano(k))}>${t}${n ? ` <small>${n}</small>` : ''}</button>`; }).join('')}</nav>`;
  return trilho + (parte === 'fases' ? planoFases() : parte === 'proposta' ? planoProposta() : guiadoPlano());
}
