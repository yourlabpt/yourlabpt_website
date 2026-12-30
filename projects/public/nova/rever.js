/**
 * Nova plataforma, a revisão de uma mudança, pela ordem em que uma pessoa percebe: o que fica
 * diferente, a escolha que é dela, o que experimentar, as regras que não podem partir, e só então
 * decidir. Os ficheiros, os testes e as escolhas técnicas ficam fechados no fim. No telemóvel são
 * três passos: ver, experimentar, decidir.
 */
/* eslint-disable no-unused-vars, no-undef */
const PASSOS_REVER = ['Ver', 'Experimentar', 'Decidir'];
/** O que se passa a conseguir, nas palavras do pedido: o que vem antes de «Pronto quando». */
const intencaoDe = (t) => { const x = String(t.descriptionMarkdown || '').split(/\n?\s*(Pronto quando|Onde pode mexer|Como experimentar|Se tiver de mudar)/i)[0].trim(); return x && x !== t.title ? x : ''; };
const vistoria = (t) => { const v = N().vistorias?.[t.id]; return v?.versao === conteudoDe(t) ? v : { casos: [], regras: [] }; };
const marcarVisto = (t, campo, texto1) => async () => {
  const v = vistoria(t);
  const l = v[campo].includes(texto1) ? v[campo].filter((x) => x !== texto1) : [...v[campo], texto1];
  await mudar('vistoria_guardar', { tarefa: t.id, versao: conteudoDe(t), casos: v.casos, regras: v.regras, [campo]: l }, { calado: true, quieto: true });
  desenhar();
};
const palavrasDe = (t) => new Set(String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z]{5,}/g) || []);
/** Um teste que fala da mesma coisa que a regra. É a IA que o diz: serve de pista, não de prova. */
const testeDe = (regra, testes) => { const r = palavrasDe(regra); return testes.map(([a]) => a).find((a) => [...palavrasDe(a)].filter((p) => r.has(p)).length >= 2) || ''; };
/** Uma linha que se liga e desliga com um toque, e diz em que estado está. */
const linhaVisto = (texto1, visto, fn, [sim, nao], mais = '') => `<div class="visto1 ${visto ? 'sim' : ''}"><button type="button" role="switch" aria-checked="${visto}" ${faz(fn)}><i aria-hidden="true"></i><span>${h(maiuscula(texto1))}${mais ? `<br><span class="m">${h(mais)}</span>` : ''}</span><b class="e ${visto ? 'ok' : ''}">${visto ? sim : nao}</b></button></div>`;

/** Como se mostra o antes e o depois desta versão da mudança. Pergunta-se uma vez, e a página espera sem parar o resto. */
function vistaDaMudanca(t) {
  const chave = `${t.id}|${conteudoDe(t)}`;
  TR.vista = TR.vista || {};
  const tem = TR.vista[chave];
  // Os endereços valem duas horas.
  if (tem && Date.now() - tem.em < 100 * 60000) return { chave, ...tem };
  TR.vista[chave] = { em: Date.now() };
  delete EC.url[`vista:antes|${chave}`];
  delete EC.url[`vista:depois|${chave}`];
  api(`${W(t)}/change/vista`, { method: 'POST', body: {} }).catch((e) => ({ tipo: 'erro', message: e.message })).then((r) => { TR.vista[chave] = { em: Date.now(), ...r }; if (S.tarefa === t.id) desenhar(); });
  return { chave, ...TR.vista[chave] };
}
/** O que muda no que se lê, ficheiro a ficheiro: o que lá estava, e o que passa a estar. */
function emPalavras(files) {
  const l = files.map((f) => ({ f, p: AntesDepois.palavras(f.path, f.diff) }));
  const comPalavras = l.filter(({ f, p }) => f.status !== 'apagado' && (p.antes.length || p.depois.length));
  const apagados = l.filter(({ f }) => f.status === 'apagado').map(({ f }) => f.path);
  const mudos = l.filter((x) => !comPalavras.includes(x) && x.f.status !== 'apagado').map(({ f }) => f.path);
  const lado = (nome, frases, vazio) => `<figure><figcaption><b>${nome}</b></figcaption>${frases.length ? `<ul>${frases.map((x) => `<li>${h(curto(x, 320))}</li>`).join('')}</ul>` : `<p class="m">${vazio}</p>`}</figure>`;
  const nome = (f) => (/^openspec\/specs\/([^/]+)\//.test(f.path) ? `Requisitos: ${nomeCapacidade(f.path.split('/')[2])}` : f.texto && f.path.includes('/') ? maiuscula(nomeFicheiro(f.path)) : f.path);
  const um = ({ f, p }) => `<div class="ad"><h3>${h(nome(f))}${f.status === 'novo' ? ' <span class="e">Novo</span>' : ''}</h3><div class="lados dois">${lado('Antes', p.antes, 'Não estava lá nada disto.')}${lado('Depois', p.depois, 'Saiu, e nada ficou no lugar.')}</div>${p.mais ? `<p class="m">E mais ${conta(p.mais, 'frase', 'frases')}. Estão em «Ver por dentro», no fim.</p>` : ''}</div>`;
  const nomes = (x) => h(x.slice(0, 6).join(', ')) + (x.length > 6 ? `, e mais ${x.length - 6}` : '');
  return `${comPalavras.slice(0, 4).map(um).join('')}${comPalavras.length > 4 ? `<details class="dobra"><summary>Ver ${conta(comPalavras.length - 4, 'outro ficheiro', 'outros ficheiros')}</summary>${comPalavras.slice(4, 40).map(um).join('')}</details>` : ''}${apagados.length ? `<p><b>Sai do projecto:</b> ${nomes(apagados)}.</p>` : ''}${mudos.length ? `<p class="m">${comPalavras.length || apagados.length ? 'Também muda' : 'Muda'}, sem frases que se leiam no ecrã: ${nomes(mudos)}. Se tiver dúvidas, pergunte à IA em baixo.</p>` : ''}`;
}

function reverMudanca(t, rv, relerT) {
  const maus = lista(rv.checks?.results).filter((x) => x.level === 'error');
  const testes = lista(rv.tests).map((x) => (typeof x === 'string' ? [x, ''] : [x.name || x.title || x.command, x.result || x.status || '']));
  const { casos, como } = casosDe(t);
  const diffs = () => rv.files.map((f) => `${f.path}\n${f.diff || ''}`).join('\n\n').slice(0, 13000);
  const perguntar = (nome) => async () => {
    avisar('A IA está a ler a mudança…');
    const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'explicar', nome: nome || t.title, texto: `${t.title}\n${t.descriptionMarkdown || ''}\n\n${diffs()}`.slice(0, 13800) } });
    S.explica = { id: t.id, nome, ...r };
    desenhar();
  };
  const x = S.explica?.id === t.id ? S.explica : null;
  const regras = lista(N().regrasTodas).filter((r) => !r.sub || !subDe(t.id) || r.sub === subDe(t.id));
  const escolhas = lista(t.updates).filter((u) => u.decision?.proposal && !u.decision.gateOverride);
  const tecnicas = new Set(lista(rv.decisions?.tecnicas));
  const porDecidir = escolhas.filter((u) => u.decision.status === 'proposed' && !tecnicas.has(u.id));
  const lidas = escolhas.filter((u) => u.decision.status !== 'proposed');
  const daIA = escolhas.filter((u) => tecnicas.has(u.id));
  const partes = N().blocos.filter((b) => b.ficheiros.length);
  const daParte = (p) => partes.filter((b) => b.ficheiros.some((y) => p === y || p.startsWith(`${y.replace(/\/$/, '')}/`))).sort((a, b) => Math.max(...b.ficheiros.map((y) => y.length)) - Math.max(...a.ficheiros.map((y) => y.length)))[0]?.nome;
  const mexeu = [...new Set(rv.files.map((y) => daParte(y.path)).filter(Boolean))];
  const pediu = (String(t.descriptionMarkdown || '').match(/Onde pode mexer: (.+)/) || [])[1] || '';
  const aMais = pediu ? mexeu.filter((n) => !pediu.includes(n)) : [];
  const presos = lista(rv.blocks).filter((b) => b.kind !== 'fechada');
  const presa = presos.length > 0;
  const soEscolhas = presa && presos.every((b) => b.kind === 'decisoes');
  const soDocs = rv.files.length > 0 && rv.files.every((f) => f.texto);
  const naoTestou = !testes.length || testes.every(([a]) => /^(não|nao|sem) /i.test(a));
  const v = vistoria(t);
  const vistos = casos.filter((c) => v.casos.includes(c)).length;
  const regrasVistas = regras.filter((r) => v.regras.includes(r.texto)).length;
  const viu = S.viu?.[t.id] === conteudoDe(t) || vistos > 0;
  const juntar = () => juntarMudanca(t, relerT);
  const outra = pedirOutra(t, relerT);
  const vi = soDocs ? {} : vistaDaMudanca(t);
  const abrir1 = verAplicacao(t, { pagina: vi.pagina || '', botoes: presa ? [['Falta alguma coisa', outra, 's']] : [['Está bem, juntar', juntar, 'p'], ['Fazer de outra maneira', outra, 's']] });
  const passo0 = S.passoRever?.id === t.id ? S.passoRever.n : 0;
  const irPasso = (n) => () => { S.passoRever = { id: t.id, n }; desenhar(); window.scrollTo(0, 0); };
  const ecra1 = todosEcras().find((e) => e.tarefa === t.id);
  const serve = N().servem?.[t.id];
  if (vi.tipo === 'pagina') setTimeout(porMolduras, 0);

  const moldura = (qual, nome) => `<div class="ecra" data-ecra="${h(`vista:${qual}|${vi.chave}`)}" data-url="${h(vi[qual])}" data-nome="${h(nome)}"><p class="m">A abrir…</p></div>`;
  const abrir2 = (nome) => `<div class="fila">${bt(nome, abrir1, viu ? 's' : 'p')}</div>`;
  const semLado = { sem: vi.servidor ? 'Esta aplicação precisa de um servidor, por isso não se abre aqui. Em baixo está o que muda no que se lê. Para a usar, experimente-a no seu computador.' : 'Esta aplicação não tem uma página que se abra aqui. Em baixo está o que muda no que se lê.', igual: 'A página que se abre fica igual: a mudança está noutro sítio. Em baixo está o que muda no que se lê.', erro: `Não consegui abrir a aplicação: ${vi.message || ''}` };
  const naApp = vi.tipo === 'pagina'
    ? `${vi.pagina ? `<p class="m">Mudou a página ${h(vi.pagina)}. É ela que está aberta.</p>` : ''}<div class="lados ${vi.antes ? 'dois' : ''}">${vi.antes ? `<figure><figcaption><b>No projecto agora</b></figcaption>${moldura('antes', 'A aplicação como está no projecto')}</figure>` : ''}<figure><figcaption><b>Com esta mudança</b>${vi.antes ? '' : ' <span class="m">Esta página ainda não existe no projecto.</span>'}</figcaption>${moldura('depois', 'A aplicação com esta mudança')}</figure></div>${abrir2('Abrir em grande')}<details class="dobra"><summary>As palavras que mudam</summary>${emPalavras(rv.files)}</details>`
    : vi.tipo ? `<p>${h(semLado[vi.tipo] || '')}</p>${emPalavras(rv.files)}${vi.tipo === 'igual' ? '' : abrir2(vi.tipo === 'sem' ? 'Experimentar no seu computador' : 'Tentar abrir')}` : '<p class="m">A ver o que muda na aplicação…</p>';
  const diferente = cartao(`<h2>O que fica diferente</h2>${intencaoDe(t) ? `<p>${h(curto(intencaoDe(t), 400))}</p>` : ''}${soDocs ? `<p class="m">Só mudam textos. A aplicação fica igual.</p>${emPalavras(rv.files)}` : naApp}
<p class="m">${serve ? `<b>Serve:</b> «${h(serve)}» ` : elo('Dizer que necessidade serve', () => escolherServe(serve, (s) => mudar('servir', { tarefa: t.id, serve: s }, { calado: true })))}${ecra1 ? ` <b>Ecrã aprovado:</b> ${elo(`«${curto(ecra1.titulo, 60)}»`, () => abrirEcraNo(ecra1.id))}` : ''}</p>`, 'completo');
  // Uma mudança que só tem textos não se experimenta na aplicação, nem pode partir uma regra dela.
  const experimente = casos.length || (como && !soDocs) ? cartao(`<div class="fila entre"><h3>${soDocs ? 'Confirme' : 'Experimente'}</h3>${casos.length ? `<span class="e ${vistos === casos.length ? 'ok' : ''}">${vistos} de ${casos.length} vistos</span>` : ''}</div>${como && !soDocs ? `<p>${h(maiuscula(como))}</p>` : ''}${casos.length ? `<div class="w">${casos.map((c) => linhaVisto(c, v.casos.includes(c), marcarVisto(t, 'casos', c), ['Vi', 'Por ver'])).join('')}</div>` : ''}<p class="m">${maus.length ? 'Há verificações a falhar.' : soDocs ? 'Só mudam textos. Leia-os em cima.' : naoTestou ? 'A IA não experimentou esta mudança: o que você vir é o que conta.' : `A IA diz que experimentou: ${h(curto(testes[0].filter(Boolean).join(', '), 140))}${testes.length > 1 ? `, e mais ${testes.length - 1}` : ''}. O que você vê é que conta.`}</p>`, 'completo') : '';
  const asRegras = regras.length && !soDocs ? cartao(`<div class="fila entre"><h3>As regras do negócio</h3><span class="e ${regrasVistas === regras.length ? 'ok' : ''}">${regrasVistas} de ${regras.length} confirmadas</span></div><p class="m">Experimente partir cada uma. Se conseguir, peça de outra maneira.</p><div class="w">${regras.map((r) => { const te = testeDe(r.texto, testes); return linhaVisto(r.texto, v.regras.includes(r.texto), marcarVisto(t, 'regras', r.texto), ['Mantém-se', 'Por confirmar'], te ? `A IA diz que testou: ${te}.` : 'Nenhum teste fala dela. Só se sabe vendo.'); }).join('')}</div>`, 'completo') : '';
  // Os documentos não são de nenhuma parte do desenho: só o código tem de ter lugar nele.
  const soltos = rv.files.filter((f) => !f.texto && !daParte(f.path)).length;
  const tocou = !soDocs && (mexeu.length || t.canvasBox === undefined) ? cartao(`<h3>Onde mexeu</h3><p>${mexeu.length ? `${h(mexeu.join(', '))}.` : `Em ${conta(soltos, 'ficheiro', 'ficheiros')} de código que nenhuma parte do desenho diz ter.`}${aMais.length ? ` <b class="e av">Não pediu para mexer em ${h(aMais.join(', '))}.</b>` : ''}</p>${mexeu.length ? elo('Ver no desenho', () => ir({ pag: 'Desenho', tarefa: '' })) : elo('Dizer no desenho que pastas são de cada parte', () => ir({ pag: 'Desenho', tab: 'Desenho e código', tarefa: '' }))}`, 'completo') : '';
  const pergunta1 = cartao(`<h3>Perguntar à IA sobre esta mudança</h3><p class="m"><b>Vai ler:</b> o pedido e os ficheiros que mudaram. Só explica: não muda nada.</p>${x ? `<div class="cv-r"><p>${h(x.ideia)}</p>${x.exemplo ? `<p><b>Por exemplo.</b> ${h(x.exemplo)}</p>` : ''}${x.cuidado ? `<p><b>Cuidado.</b> ${h(x.cuidado)}</p>` : ''}${x.pergunta ? `<p class="m"><b>Pergunte-se:</b> ${h(x.pergunta)}</p>` : ''}<div>${naoServe(x, () => { S.explica = null; }, 'Isto não ajudou')}</div></div>` : ''}<div class="fila junta">${bt('Explica-me o que mudou', perguntar(''))}${bt('O que pode correr mal?', perguntar(`O que pode correr mal, para quem usa, com a mudança «${t.title}»`))}${bt('Quem nota a diferença?', perguntar(`Quem nota a diferença, e em que momento, com a mudança «${t.title}»`))}</div><label class="campo">Outra pergunta<textarea id="perguntar-mudanca" rows="2"></textarea></label><div>${bt('Perguntar', () => { const q = campoDe('perguntar-mudanca'); if (q.length < 4) throw new Error('Escreva a pergunta.'); return perguntar(q)(); }, 's')}</div>`, 'conversa');
  const porVer1 = casos.length + (soDocs ? 0 : regras.length);
  const faltaVer = porVer1 - vistos - (soDocs ? 0 : regrasVistas);
  const decidir = cartao(`<h2>${soEscolhas ? 'Falta a sua escolha' : presa ? 'Ainda não se pode juntar' : 'É isto que queria?'}</h2><p>${soEscolhas ? 'Responda primeiro à escolha, em cima. Depois já se pode juntar.' : presa ? `${h(presos[0].title)}. Está em cima o que se pode fazer.` : faltaVer > 0 ? `${faltaVer === 1 ? 'Falta ver uma coisa' : `Faltam ver ${faltaVer} coisas`}. Pode juntar na mesma: fica escrito o que viu.` : porVer1 ? 'Viu tudo. Juntar põe-na no projecto.' : soDocs ? 'Só mudam textos. Leia-os antes de os juntar.' : 'Ninguém escreveu o que experimentar. Veja a aplicação antes de juntar.'}${daIA.length && !presa ? ` Ao juntar, aceita também ${conta(daIA.length, 'escolha técnica', 'escolhas técnicas')} da IA.` : ''}</p>
<div class="fila">${presa ? '' : bt('Está bem, juntar', juntar, 'p')}${bt('Fazer de outra maneira', outra, 's')}${bt('Não quero esta mudança', largarPeca(t), 'k perigo')}</div><p class="m">Quem já usa a aplicação só vê a mudança depois de publicar.</p>`, `decide ${presa ? '' : 'verde'}`);
  const dentro = `<details class="dobra"><summary>Ver por dentro: ficheiros, testes e escolhas técnicas</summary>${cartao(`<div class="w ordem-rever">
${daIA.length ? `<details><summary>Escolhas técnicas da IA <span class="e">${daIA.length}</span></summary><p class="m">São de engenharia, e não mudam o que vê. Entram quando juntar.</p>${daIA.map((u) => `<p><b>${h(u.decision.proposal)}</b><br><span class="m">${h(u.decision.rationale)}</span></p>`).join('')}</details>` : ''}
${lidas.length ? `<details><summary>O que já respondeu <span class="e ok">${lidas.length}</span></summary>${lidas.map((u) => caixaDecisao(t, u, relerT)).join('')}</details>` : ''}
${testes.length ? `<details><summary>O que a IA diz que testou <span class="e">${testes.length}</span></summary>${testes.map(([a, b]) => `<div class="r"><span>${h(a)}</span><span class="lado m">${h(b)}</span></div>`).join('')}</details>` : ''}
<details><summary>Os ficheiros <span class="e ${aMais.length ? 'av' : ''}">${rv.files.length}</span></summary>${rv.files.map((f) => `<details class="dentro1"><summary>${h(f.path)}, ${h(f.status)}</summary>${deUnificado(f.diff)}</details>`).join('')}<div class="fila">${lista(t.change.rounds).length > 1 ? bt('Comparar com a versão anterior', () => compararRondas(t)) : ''}${bt('Descarregar', descarregarApp(t))}</div></details></div>`, 'completo')}${t.canvasBox ? '' : cartao(porqueExiste(t, true), 'junto')}</details>`;
  const blocos1 = [diferente, `${presa ? cartaoPresa(t, rv, porDecidir, relerT) : ''}${experimente}${asRegras}${tocou}`, `${pergunta1}${decidir}`];
  // Um passo sem nada dentro salta-se: numa mudança só de textos lê-se, e decide-se.
  const passo = blocos1[passo0] ? passo0 : 2;
  const aviso1 = presa ? `<p class="aviso-rever" role="status"><b>${soEscolhas ? 'Uma escolha é sua.' : `${h(presos[0].title)}.`}</b> ${soEscolhas ? 'Está a seguir ao que fica diferente.' : 'Veja o que fica diferente, e a seguir como se resolve.'}</p>` : '';
  return `${aviso1}<nav class="passos-tel" aria-label="Passos da revisão">${PASSOS_REVER.map((p, i) => [p, i]).filter(([, i]) => blocos1[i]).map(([p, i], k) => `<button type="button" class="t" ${i === passo ? 'aria-current="step"' : ''} ${faz(irPasso(i))}>${k + 1}. ${p}</button>`).join('')}</nav>
${blocos1.map((b, i) => `<div class="pr ${i === passo ? 'agora' : ''}">${b}${i < 2 ? `<div class="seguinte-tel">${bt(i || !blocos1[1] ? 'Seguinte: decidir' : 'Seguinte: experimentar', irPasso(blocos1[i + 1] ? i + 1 : 2), 'p')}</div>` : ''}</div>`).join('')}${dentro}`;
}
