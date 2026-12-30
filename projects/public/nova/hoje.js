/**
 * Nova plataforma, Hoje: num projecto, o que fazer primeiro, o que mais espera, em que volta se está
 * e se as fontes dizem o mesmo; por cima, a mesma página para todos os projectos. Nada se diz antes
 * de se ter lido, e nada fica «feito»: há o que está em uso, o que espera por si, e o que vem a seguir.
 */
/* eslint-disable no-unused-vars, no-undef */

// ---- um projecto ---------------------------------------------------------------------------
/** O que mais prende o trabalho vem primeiro. O caminho só manda quando nada espera. */
function primeiroIsto(l) {
  const a = l[S.saltar % (l.length || 1)];
  if (!a) return '';
  const t = tarefas().find((x) => a.id === `e:${x.id}`);
  const { casos } = casosDe(t && { descriptionMarkdown: TR.textos[t.id] });
  const rever1 = t?.status === 'waiting_review';
  return cartao(`<p class="m">Primeiro isto</p><h2>${h(semMarcas(a.nome))}</h2><p>${h(t ? esperaDe(t).frase : fraseInteira(a.desc, 260))}</p>${rever1 && casos.length ? `<div class="w"><p><b>O que deve ver</b></p>${filas(casos.slice(0, 3).map((c) => h(maiuscula(c))))}</div>` : ''}<div class="fila">${bt(a.botao, a.fazer, 'p')}${rever1 && t.change?.status === 'open' ? bt('Abrir a aplicação', verAplicacao(t), 's') : ''}${l.length > 1 ? bt('Agora não', () => { S.saltar += 1; desenhar(); }, 's') : ''}</div>`, 'passo foco');
}
/** A volta em que o projecto está. O que já existe está em uso e pode mudar: não há passos riscados. */
function cartaoVolta(comBotao) {
  if (S.sub || !S.d.tarefas) return '';
  const l = oCaminho();
  const k = Math.max(0, l.findIndex((p) => !p.ok));
  const o = aConstrucao();
  const p = l[k];
  const anda = p.calmo || (p.nome === 'Construir' && N().construcao?.estado === 'ligada' && !o.paraVer.length);
  const jaAbre = o.feitas.length > 0 || lista(S.d.tarefas).some((t) => t.change?.status === 'merged');
  const c = cicloAgora();
  const onde = { 'A ideia': () => (N().ideia ? verIdeia() : ir({ pag: 'Canvas' })), 'As peças': () => ir({ pag: 'Trabalho', tarefa: '', vista: 'guiado' }), Construir: () => ir({ pag: 'Trabalho', tarefa: '', vista: 'guiado' }), Publicar: () => ir({ pag: 'Publicar' }), Melhorar: () => ir({ pag: 'Observar' }) };
  const diz = { 'A ideia': 'O que contou, e o canvas', 'As peças': o.pecas.length ? conta(o.pecas.length, 'peça', 'peças') : 'O trabalho, cortado em partes que se experimentam', Construir: o.pecas.length ? `${o.feitas.length} de ${conta(o.pecas.length, 'peça no projecto', 'peças no projecto')}` : `${conta(tarefasDe('completed').length, 'mudança no projecto', 'mudanças no projecto')}`, Publicar: N().publicacoes[0] ? `Versão ${N().publicacoes[0].versao}, ${N().publicacoes[0].ambiente === 'teste' ? 'em teste' : 'no ar'}` : 'Primeiro em teste, depois para as pessoas', Melhorar: 'O que se aprende volta ao princípio' };
  const espera = tarefasDe('waiting_review', 'waiting_input').length;
  const st = (x, i) => (i !== k && (i < k || x.ok) ? ['Em uso', ''] : i > k ? ['A seguir', ''] : anda ? ['A IA está a fazer', 'ok'] : espera && x.nome === 'Construir' ? ['Espera por si', 'av'] : ['Agora', 'av']);
  return cartao(`<h3>Este ciclo</h3>${c ? `<p>${h(c.meta)}${c.ate ? ` <span class="m">Até ${h(new Date(`${c.ate}T12:00`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' }))}.</span>` : ''}</p>` : `<p class="m">Ainda não há uma meta para esta semana. ${elo('Escrever uma', () => ir({ pag: 'Plano', vista: 'guiado' }))}</p>`}<div class="w">${l.map((x, i) => { const [t, cls] = st(x, i); return linhaSimples(`<b>${x.nome}</b>`, t, i === k ? x.fazer : onde[x.nome], diz[x.nome], cls ? `e ${cls}` : 'm'); }).join('')}</div>${c && doCiclo(c).some((t) => t.status !== 'completed') ? `<h3>As tarefas desta semana</h3><div class="w">${doCiclo(c).filter((t) => t.status !== 'completed').slice(0, 3).map((t) => linhaSimples(`<b>${h(semMarcas(t.title))}</b>`, estadoTarefa(t).label, () => ir({ pag: 'Trabalho', tarefa: t.id }))).join('')}</div>` : ''}${comBotao || !jaAbre ? '' : `<div class="fila">${bt('Abrir a aplicação', verAplicacao(), 's')}</div>`}`, 'completo');
}
/** O passo seguinte, quando nada espera por uma pessoa. */
function cartaoPasso(maisEsperam = false) {
  if (S.sub || !S.d.tarefas) return '';
  const l = oCaminho();
  const p = l[Math.max(0, l.findIndex((x) => !x.ok))];
  const o = aConstrucao();
  const anda = p.calmo || (p.nome === 'Construir' && N().construcao?.estado === 'ligada' && !o.paraVer.length);
  // «0 de 0 peças» não quer dizer nada: sem peças, constrói-se pedindo uma mudança.
  const semPecas = p.nome === 'Construir' && !o.pecas.length;
  const [titulo, texto1, botao, fazer] = semPecas ? [maisEsperam ? 'Nada urgente' : 'Nada à sua espera', 'Peça a próxima mudança, ou corte o que falta em peças.', 'Pedir uma mudança', pedirMudanca] : [p.titulo, p.texto, p.botao, p.fazer];
  return cartao(`<p class="m">${anda ? 'Não precisa de fazer nada' : 'O próximo passo'}</p><h2>${h(titulo)}</h2><p>${h(texto1)}</p><div class="fila">${bt(botao, fazer, anda ? 's' : 'p')}${semPecas && temQueDividir() ? bt('Cortar em peças', dividirEmPecas, 's') : ''}${o.feitas.length ? bt('Abrir a aplicação', verAplicacao(), 's') : ''}${p.nome === 'A ideia' && !oPacote() ? bt('Responder eu, pergunta a pergunta', () => ir({ pag: 'Canvas', vista: 'guiado' }), 's') : ''}</div>`, `passo ${anda ? '' : 'foco'}`);
}
/** O que os outros, a IA e o servidor fizeram desde a última vez que disse «já vi». */
function cartaoDesde() {
  if (S.sub || porLer('historico')) return '';
  const visto = N().vistos || new Date(Date.now() - 7 * 86400000).toISOString();
  const l = lista(S.d.historico?.activity).filter((a) => a.actorUserId !== S.user?.id || EM_NOME[a.details?.via]).filter((a) => String(a.at || a.createdAt) > visto).sort((a, b) => String(b.at || b.createdAt).localeCompare(String(a.at || a.createdAt)));
  if (!l.length) return '';
  // A mesma coisa muitas vezes seguidas é uma linha, com quantas vezes foi.
  const juntas = l.reduce((g, a) => { const u = g.at(-1); const mesma = u && nomeActo(u.a) === nomeActo(a) && quemFez(u.a) === quemFez(a) && (u.a.details?.workItemId || '') === (a.details?.workItemId || ''); if (mesma) u.n += 1; else g.push({ a, n: 1 }); return g; }, []);
  return cartao(`<div class="fila entre"><h3>Desde a sua última visita</h3>${bt('Já vi', () => mudar('avisos_vistos', {}, { calado: true }))}</div><div class="w">${juntas.slice(0, 4).map(({ a, n }) => { const t = a.details?.workItemId || a.details?.taskId; return linhaSimples(`<b>${h(nomeActo(a))}</b>`, quandoHora(a.at || a.createdAt), () => (t ? ir({ pag: 'Trabalho', tarefa: t }) : ir({ pag: 'Biblioteca', tab: 'Histórico' })), `${quemFez(a)}${n > 1 ? `, ${n} vezes` : ''}`); }).join('')}</div>${juntas.length > 4 ? elo(`Ver ${conta(l.length, 'coisa', 'coisas')}`, () => ir({ tab: 'Desde a última visita' })) : ''}`, 'junto');
}
/** O que esta página mostra, e o número que o menu diz: a mesma lista. «Rever o que a IA preparou» e o canvas de um projecto por começar já são o próximo passo do caminho. */
const esperaEmHoje = () => aEspera().filter((x) => !['e:pacote', ...(porComecar() ? ['e:canvas'] : [])].includes(x.id));
function guiadoHoje() {
  const nada = { nome: 'Nada à espera de si', desc: 'Pode pedir uma mudança, ou voltar a outro subprojecto.', botao: 'Pedir uma mudança', fazer: pedirMudanca };
  const s = N().subs.find((x) => x.id === S.sub);
  const subs = N().subs.filter((x) => !x.arquivado);
  // Antes de ler tudo, não se diz que não há nada.
  if (porLer(...PARA_CONTAR)) return cartao('<h2>A ver o que espera por si…</h2><p class="m">A ler as tarefas, as decisões e os ecrãs.</p>', 'passo') + cartaoEstado() + blocoIA('Hoje');
  if (S.sub) return cartaoAgora(esperaEmHoje(), nada) + cartaoAcordar() + cartao(`<h3>${h(s.nome)}</h3><p>${h(s.frase || 'Falta dizer, numa frase, o que faz.')}</p><p class="m">Estado: ${h(estadoSub(s))}</p>`) + blocoIA('Hoje');
  const l = esperaEmHoje();
  const urgente = l.filter((x) => !/^e:(canvas|rev|rv)/.test(x.id));
  const mais = urgente.length ? l.filter((x) => x !== urgente[S.saltar % urgente.length]) : l;
  const pronto1 = aConstrucao().pecas.length ? '' : cartaoPronto();
  lerRevisoes(tarefasDe('waiting_review'));
  // Primeiro o que pede uma pessoa. O resto está numa linha, e abre-se quando se quer saber.
  return (urgente.length ? primeiroIsto(urgente) : cartaoPasso(mais.length > 0))
    + (mais.length ? cartao(`<h3>Também à sua espera: ${mais.length}</h3><div class="w">${mais.slice(0, 5).map((x) => linhaSimples(`<b>${h(curto(semMarcas(x.nome), 120))}</b>`, x.botao, x.fazer, fraseInteira(x.desc || '', 160))).join('')}</div>${mais.length > 5 ? elo(`Ver as ${l.length}`, () => ir({ vista: 'tudo' })) : ''}`, 'junto') : '')
    + linhaLeitura() + cartaoAcordar() + cartaoDoRepo(true) + cartaoEstado() + blocoIA('Hoje')
    + `<details class="dobra" id="mais-hoje"><summary>Mais sobre este projecto</summary>${cartaoDesde()}${cartaoVolta(!urgente.length)}${cartaoFontes()}${investigar()}${N().ideia ? cartao(`<h3>O que contou</h3><p class="dito">${h(curto(N().ideia, 700))}</p>${bt('Ler e mudar', verIdeia, 's')}`) : ''}${oPacote() ? '' : cartaoPreencher()}${pronto1}${cartao(`<h3>Subprojectos</h3>${subs.length ? `<div class="w">${subs.map((x) => linhaSimples(`<b>${h(x.nome)}</b>`, estadoSub(x), () => ir({ sub: x.id, pag: 'Hoje' }))).join('')}</div>` : '<p class="m">Um projecto simples não precisa deles.</p>'}<div class="elos">${elo('Juntar um subprojecto', novoSub)}</div>`, 'junto')}</details>`;
}

// ---- todos os projectos ----------------------------------------------------------------------
const ESPERAS = [['paradas', 'parou', 'pararam'], ['responder', 'pergunta', 'perguntas'], ['rever', 'para rever', 'para rever'], ['decidir', 'por decidir', 'por decidir'], ['ecras', 'ecrã para ver', 'ecrãs para ver'], ['revisoes', 'página a rever', 'páginas a rever'], ['receber', 'pagamento por pedir', 'pagamentos por pedir'], ['problemas', 'problema aberto', 'problemas abertos'], ['canvas', 'canvas por responder', 'canvas por responder']];
const somaEspera = (r) => ESPERAS.reduce((s, [k]) => s + (r?.esperam?.[k] || 0), 0) + (r?.porRever ? 1 : 0);
const noAr1 = (r) => (!r.noAr ? '' : [r.noAr.versao ? `No ar: versão ${r.noAr.versao}` : r.noAr.fora ? `Publica-se por ${r.noAr.fora}` : '', r.noAr.respondeu === null ? '' : r.noAr.respondeu ? `respondeu ${quandoHora(r.noAr.vistoEm)}` : `não respondeu ${quandoHora(r.noAr.vistoEm)}`].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase()));
const produtos1 = (r) => (lista(r.produtos).length ? `Produtos: ${r.produtos.map((x) => x.nome).join(', ')}` : '');
const diz1 = (r) => [r.porRever, ...ESPERAS.filter(([k]) => r.esperam?.[k]).map(([k, um, varios]) => conta(r.esperam[k], um, varios))].filter(Boolean).join(', ');
/** «Todos os projectos» é o nível de cima, com a mesma página Hoje. */
function ecraProjectos() {
  const cliente = S.user.role === 'client';
  const acoes = cliente ? '' : `<div class="elos">${elo('Novo projecto', novoProjecto)}${elo('Trazer de um repositório', trazerRepo)}${elo('Arquivar projectos', verArquivo)}${S.user.role === 'super_admin' ? elo('Pessoas', contasPlataforma) : ''}</div>`;
  const res = new Map(lista(S.d.resumo?.projects).map((r) => [r.projectId, r]));
  const de = (p) => res.get(p.id) || {};
  const linhaP = (p, lado, desc0, cls = 'm') => { const desc = [desc0, noAr1(de(p)), produtos1(de(p))].map((x) => String(x || '').replace(/\.$/, '')).filter(Boolean).join('. '); return linhaSimples(`<b>${h(p.name)}</b>${p.clientName ? ` <span class="m">para ${h(p.clientName)}</span>` : ''}`, lado, () => ir({ pid: p.id }), desc, cls); };
  if (cliente) return cartao(`<h3>Projectos</h3><div class="w">${S.projectos.map((p) => linhaP(p, quando(p.updatedAt), '')).join('') || '<p class="m">Ainda não há projectos.</p>'}</div>`, 'junto');
  if (S.d.resumo === undefined) return cartao('<h2>A ver o que espera por si…</h2><p class="m">A ler cada projecto.</p>', 'passo') + cartao(`<h3>Projectos</h3><div class="w">${S.projectos.map((p) => linhaP(p, 'A ler…', '')).join('')}</div>${acoes}`, 'junto');
  const pausa = S.projectos.filter((p) => p.status === 'on_hold');
  const vivos = S.projectos.filter((p) => p.status !== 'on_hold');
  const esperam = vivos.filter((p) => somaEspera(de(p))).sort((a, b) => somaEspera(de(b)) - somaEspera(de(a)));
  const outros = vivos.filter((p) => !esperam.includes(p));
  const andam = outros.filter((p) => de(p).construir?.estado === 'ligada' || de(p).aCorrer);
  const porComecar1 = outros.filter((p) => !andam.includes(p) && res.has(p.id) && !de(p).comecado);
  const resto = outros.filter((p) => !andam.includes(p) && !porComecar1.includes(p));
  const nomes = new Map();
  for (const p of S.projectos) { const k = p.name.trim().toLowerCase(); nomes.set(k, [...(nomes.get(k) || []), p]); }
  const arrumar = [
    ...[...nomes.values()].filter((l) => l.length > 1).map((l) => ({ nome: `«${l[0].name}» aparece ${l.length} vezes`, desc: `Mexidos ${l.map((p) => quando(p.updatedAt)).join(' e ')}. Um deles pode ir para o arquivo.`, lado: 'Escolher', fn: verArquivo })),
    ...S.projectos.filter((p) => /^(teste|test|demo|experi[êe]ncia|novo projecto)\b/i.test(p.name.trim())).map((p) => ({ nome: `«${p.name}» parece um ensaio`, desc: 'Se já não serve, o arquivo tira-o da frente. Nada se apaga.', lado: 'Arquivar', fn: verArquivo })),
    ...S.projectos.filter((p) => de(p).deModelo).map((p) => ({ nome: `${p.name} tem ${conta(de(p).deModelo, 'tarefa de modelo', 'tarefas de modelo')}`, desc: 'Vieram com o projecto. São fases inteiras, e não se constroem.', lado: 'Abrir', fn: () => ir({ pid: p.id, pag: 'Trabalho' }) })),
  ];
  const p0 = esperam[0];
  const t0 = p0 && lista(de(p0).attention)[0];
  const topo = p0 ? cartao(`<p class="m">Primeiro isto, em ${h(p0.name)}</p><h2>${h(t0 ? t0.title : diz1(de(p0)))}</h2><p>${h(t0 ? `${t0.label}. ${somaEspera(de(p0)) > 1 ? `Há mais ${somaEspera(de(p0)) - 1} neste projecto.` : ''}` : 'Espera por uma pessoa.')}</p><div class="fila">${bt(t0 ? 'Abrir' : `Abrir ${curto(p0.name, 40)}`, async () => { await ir({ pid: p0.id }); if (t0) await ir({ pag: 'Trabalho', tarefa: t0.id }); }, 'p')}</div>`, 'passo foco')
    : !S.projectos.length ? cartao(`<h2>Comece o primeiro projecto</h2><p>Conte o que quer, e a IA faz o resto consigo.</p>${bt('Novo projecto', novoProjecto, 'p')}`, 'passo foco')
      : S.d.resumo === null ? cartao(`<h2>Não consegui ver o que espera por si</h2><p>Os projectos estão em baixo, e abrem na mesma.</p>${bt('Tentar outra vez', async () => { S.d.resumo = undefined; desenhar(); await lerResumo(); desenhar(); }, 's')}`, 'laranja')
        : cartao(`<h2>${andam.length ? 'Não precisa de fazer nada' : 'Nada à espera de si'}</h2><p>${andam.length ? `A IA está a trabalhar em ${h(andam.map((p) => p.name).join(' e '))}. Aparece aqui quando precisar de si.` : 'Em nenhum projecto. Confirmado agora.'}</p>`, 'passo');
  const grupo = (nome, l, desc = '') => (l.length ? cartao(`<h3>${nome} <small>${l.length}</small></h3>${desc ? `<p class="m">${desc}</p>` : ''}<div class="w">${l.join('')}</div>`, 'junto') : '');
  return topo
    + grupo('Esperam por si', esperam.map((p) => linhaP(p, String(somaEspera(de(p))), diz1(de(p)), 'e av')))
    + grupo('A IA está a trabalhar', andam.map((p) => { const c = de(p).construir; return linhaP(p, c ? `${c.feitas} de ${conta(c.total, 'peça', 'peças')}` : 'Em curso', '', 'anda'); }))
    + grupo('Falta um passo para começar', porComecar1.map((p) => linhaP(p, 'Contar o que quer', 'Ainda está vazio.')))
    + grupo('Sem nada à espera', resto.map((p) => linhaP(p, quando(p.updatedAt), de(p).hasRepository === false ? 'Ainda não tem repositório.' : '')))
    + grupo('Em pausa', pausa.map((p) => linhaP(p, quando(p.updatedAt), somaEspera(de(p)) ? `Quando voltar: ${diz1(de(p))}.` : '')))
    + grupo('Para arrumar', arrumar.map((x) => linhaSimples(`<b>${h(x.nome)}</b>`, x.lado, x.fn, x.desc)))
    + cartao(acoes, 'junto');
}

// ---- um projecto novo --------------------------------------------------------------------------
/** O que uma boa conversa costuma dizer. Mostra-se enquanto se escreve, e nunca impede de continuar. */
const CONTADO = [
  ['Quem vai usar', /\b(clientes?|don[oa]s?|equipa|recepcion\w+|gestor\w*|alunos?|pais|m[ée]dic\w+|visitantes?|vendedor\w*|t[ée]cnic\w+|empregad\w+|pessoas? que|quem)\b/i],
  ['O que corre mal hoje', /\b(hoje|agora|perd\w+|esque[cç]\w+|demora\w*|erros?|problema|papel|caderno|folha|excel|telefon\w+|[àa] m[ãa]o)\b/i],
  ['O que tem de fazer', /\b(marcar|ver|avisar|guardar|pedir|pagar|receber|enviar|mudar|escolher|registar|procurar|precis\w+|quero|tem de|deve)\b/i],
  ['O que nunca pode acontecer', /\b(nunca|n[ãa]o pode\w*|sem que|proibid\w+|jamais)\b/i],
  ['Números', /\d|\b(duas?|dois|tr[êe]s|quatro|cinco|seis|sete|oito|nove|dez|doze|vinte|cem)\b/i],
];
const linhaContado = (t) => CONTADO.map(([nome, re]) => { const ok = re.test(t || ''); return `<span class="${ok ? 'sim' : ''}"><b>${nome}</b> ${ok ? 'Dito' : 'Falta'}</span>`; }).join('');
document.addEventListener('input', (ev) => { if (ev.target.id === 'np-contado') { const x = document.getElementById('np-dito'); if (x) x.innerHTML = linhaContado(ev.target.value); } if (/^np-/.test(ev.target.id || '')) guardarRascunho('projecto', { contado: campoDe('np-contado'), name: campoDe('np-nome'), clientName: campoDe('np-cliente') }); });
/** Um projecto começa por uma conversa: o que se quer, para quem, e o nome. O resto escreve-o a IA. */
const novoProjecto = () => abrirEcra('Novo projecto', () => {
  const g = rascunhoLocal('projecto');
  const criar = async () => {
    const [contado, name, clientName] = [campoDe('np-contado'), campoDe('np-nome'), campoDe('np-cliente')];
    if (!name) throw new Error('Dê-lhe um nome. Pode mudar depois.');
    if (contado && contado.length < 30) throw new Error('Conte um pouco mais: duas ou três frases chegam.');
    const r = await api('/projects', { method: 'POST', body: { name, clientName, projectType: clientName ? 'ideia' : 'interno' } });
    guardarRascunho('projecto', null);
    await lerProjectos();
    await ir({ pid: r.project?.id || r.id });
    if (contado) return mandarPreencher({ contado, pesquisar: await temPesquisa() });
    return avisar('Projecto criado. Conte agora o que quer.');
  };
  return `<ol class="etapas" aria-label="O que vai acontecer"><li aria-current="step">1. Conte o que quer</li><li>2. Leia o que a IA adivinhou</li><li>3. Veja as peças, e comece</li></ol>`
    + cartao(`<h2>Conte o que quer</h2><p>Como falaria com um colega. A IA escreve uma primeira versão de tudo, e mostra-lha antes de entrar.</p><textarea id="np-contado" rows="9" aria-label="O que quer" placeholder="Num salão com três cadeiras, a dona perde marcações porque está a cortar cabelo quando o telefone toca…">${h(g.contado)}</textarea><div class="dito1" id="np-dito" aria-live="polite">${linhaContado(g.contado)}</div><p class="m">O que faltar não impede de começar. A IA pergunta-lhe, ou diz que adivinhou.</p><div class="req-linha"><label class="campo">Como se chama?<input class="i" id="np-nome" autocomplete="off" value="${h(g.name)}" /></label><label class="campo">É para um cliente? Quem?<input class="i" id="np-cliente" autocomplete="off" placeholder="Vazio: é para si" value="${h(g.clientName)}" /></label></div><div class="fila">${bt('Criar e começar', criar, 'p')}${bt('Cancelar', fecharEcra, 's')}</div>`, 'completo foco')
    + cartao(`<h3>Já tem código?</h3><p>Então o projecto já diz muito de si. A plataforma lê o repositório, e a IA parte do que lá está.</p>${bt('Trazer de um repositório', trazerRepo, 's')}`);
});
