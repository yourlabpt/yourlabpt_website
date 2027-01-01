/**
 * Nova plataforma, os ecrãs: ver e experimentar antes de haver código. Cada ecrã está numa jornada,
 * vê-se ao lado do que a aplicação já tem, recebe comentários por parte, e só se aprova depois de
 * alguém o usar sem explicações. Os que se estão a desenhar vivem na plataforma; o aprovado escreve-se
 * em yourlab/mockup/, no repositório, e é ele que a IA lê quando constrói.
 */
/* eslint-disable no-unused-vars, no-undef */
const EC = { id: '', it: '', jornada: null, modo: 'proposta', tele: null, url: {}, agora: null };
const doEcra = (id) => N().ecras?.[id] || { jornada: '', situacao: '', serve: '', tarefa: '', codigo: '', passou: '', notas: [], prova: null };
/** Todos, numa só lista: os que se desenham aqui, e os que já estão no repositório. */
function todosEcras() {
  const daqui = lista(S.d.mockups).filter((m) => aqui(subDe(m.id)) && m.status !== 'discarded').map((m) => {
    const its = lista(m.iterations);
    const ultima = its.at(-1);
    return { id: m.id, m, its, titulo: m.title || curto(m.promptText, 60) || 'Ecrã sem nome', ficheiro: m.approvedPath, aprovado: Boolean(m.approvedIterationId) && ultima?.id === m.approvedIterationId, vazio: !its.length, ...doEcra(m.id) };
  });
  const escritos = new Set(daqui.map((e) => e.ficheiro).filter(Boolean));
  const doRepo1 = lista(foto().mockup?.screens).filter((x) => !escritos.has(`yourlab/mockup/${x.file}`)).map((x) => ({ id: `repo:${x.file}`, titulo: x.title || x.file, ficheiro: `yourlab/mockup/${x.file}`, repo: x.file, aprovado: true, its: [], ...doEcra(`repo:${x.file}`) }));
  return [...daqui, ...doRepo1];
}
/** Veio já feito: corre como o fizeram, e a IA não o redesenha. */
const trazido = (it) => it?.origem === 'trazido';
const ecrasPorVer = () => todosEcras().filter((e) => !e.repo && !e.vazio && !e.aprovado && veredicto(e.its.at(-1)) !== 'changes');
const estadoEcra = (e) => (e.repo ? ['No repositório', 'ok'] : e.aprovado ? ['Aprovado', 'ok'] : e.vazio ? ['Por desenhar', ''] : e.notas.some((x) => !x.tratada) ? [`${conta(e.notas.filter((x) => !x.tratada).length, 'comentário aberto', 'comentários abertos')}`, 'av'] : ['Falta o seu sim', 'av']);
const abrirEcraNo = async (id) => { Object.assign(EC, { id, it: '' }); await ir({ pag: 'Ecrãs', vista: 'guiado' }); };

/** O endereço de um ecrã para o mostrar aqui. O da plataforma vale um minuto: pede-se de cada vez. */
async function enderecoEcra(e, it) {
  if (e.repo) return `${(await api(`${Q()}/workspace/mockup-link?screen=${encodeURIComponent(e.repo)}`)).url}`;
  const { ticket } = await api(M({ id: e.id }, it, 'ticket'), { method: 'POST', body: {} });
  return `${API}${M({ id: e.id }, it, 'render')}?t=${encodeURIComponent(ticket)}`;
}
/** As molduras ficam na página entre dois desenhos: só mudam quando muda o que mostram. */
function porMolduras() {
  for (const casa of document.querySelectorAll('[data-ecra]')) {
    const chave = casa.dataset.ecra;
    if (casa.dataset.posto === chave) continue;
    casa.dataset.posto = chave;
    const guardada = EC.url[chave];
    if (guardada) { casa.replaceChildren(guardada); casa.classList.toggle('a-abrir', Boolean(guardada.dataset.abre)); continue; }
    const f = document.createElement('iframe');
    f.title = casa.dataset.nome;
    // Um site publicado é outro sítio: precisa do que é dele para funcionar. O resto não tem nada desta plataforma.
    const feito = trazido(lista(S.d.mockups).find((m) => m.id === chave.split('|')[0])?.iterations?.find((x) => x.id === chave.split('|')[1]));
    f.setAttribute('sandbox', feito || /^(app|tarefa|vista|pagina):/.test(chave) ? 'allow-scripts allow-forms allow-modals' : chave.startsWith('site:') ? 'allow-scripts allow-forms allow-modals allow-same-origin' : '');
    if (chave.startsWith('site:')) f.referrerPolicy = 'no-referrer';
    const por = async () => {
      if (casa.dataset.url) return casa.dataset.url;
      if (chave.startsWith('pagina:')) return (await api(`${Q()}/ver`, { method: 'POST', body: { ficheiro: chave.slice(7).split('|')[0] } })).url;
      if (chave.startsWith('app:')) return (await api(`${Q()}/ver`, { method: 'POST', body: {} })).url;
      if (chave.startsWith('tarefa:')) return (await api(`${Q()}/ver`, { method: 'POST', body: { tarefa: chave.slice(7).split('|')[0] } })).url;
      const [id, it] = chave.split('|');
      return enderecoEcra(todosEcras().find((e) => e.id === id), it);
    };
    // Só há uma moldura por ecrã, mesmo que a página se desenhe outra vez a meio. Até abrir, diz-se que está a abrir.
    EC.url[chave] = f; f.dataset.abre = '1';
    const casas = () => [...document.querySelectorAll('[data-ecra]')].filter((x) => x.dataset.ecra === chave);
    const demora = setTimeout(() => { for (const x of casas()) x.classList.add('demora'); }, 9000);
    f.onload = () => { if (!f.getAttribute('src')) return; clearTimeout(demora); delete f.dataset.abre; for (const x of casas()) x.classList.remove('a-abrir', 'demora'); };
    casa.classList.add('a-abrir'); casa.replaceChildren(f);
    por().then((url) => { f.src = url; }).catch((e) => { clearTimeout(demora); delete EC.url[chave]; for (const x of casas()) { x.classList.remove('a-abrir', 'demora'); x.classList.add('vazia'); x.innerHTML = `<p class="m">${h(e.dados?.semPagina ? `${e.message} Abra em grande para saber como se experimenta.` : e.message)}</p>`; } });
  }
}

const desenharEcra = (antes = {}) => janela(antes.titulo ? `Outra situação de «${curto(antes.titulo, 60)}»` : 'Desenhar um ecrã', [
  { id: 'title', nome: 'Que ecrã é?', obrigatorio: true, valor: antes.titulo || antes.titulo1 || '', padrao: '', ajuda: 'Exemplo: escolher a hora' },
  { id: 'promptText', nome: 'O que se vê e o que se faz nele?', tipo: 'texto', linhas: 5, valor: antes.texto || '', obrigatorio: true, ajuda: 'Comece pelo que a pessoa quer conseguir, e com que pressa está.' },
  { id: 'situacao', nome: 'Em que situação?', valor: '', padrao: '', ajuda: 'Vazio: quando corre tudo bem. Exemplo: não há horas livres' },
  { id: 'jornada', nome: 'Em que jornada?', tipo: 'escolha', valor: antes.jornada ?? EC.jornada ?? '', opcoes: [['', 'Ainda em nenhuma'], ...N().jornadas.filter((j) => aqui(j.sub)).map((j) => [j.id, j.titulo])] },
  { id: 'serve', nome: 'O que cumpre?', tipo: 'escolha', valor: antes.serve || '', opcoes: [['', 'Ainda não sei'], ...todosRequisitos().filter((r) => !['test_case', 'out_of_scope'].includes(r.type)).map((r) => [r.title, curto(r.title, 90)])] },
  ...(antes.titulo ? [] : [{ id: 'quantos', nome: 'Quantas maneiras quer ver?', tipo: 'cartoes', valor: '1', opcoes: [['1', 'Uma', 'Chega para a maioria.'], ['2', 'Duas, para escolher', 'Uma mais simples, e outra que mostra mais de uma vez. Gasta o dobro.']] }]),
], async (v) => {
  const jeitos = v.quantos === '2' ? [['A, mais simples', 'Faça a versão mais simples: uma decisão de cada vez, e só o que é preciso.'], ['B, tudo à vista', 'Faça a versão que mostra tudo o que ajuda a decidir de uma só vez, sem saltos.']] : [['', '']];
  let primeiro = '';
  for (const [nome, jeito] of jeitos) {
    avisar(nome ? `A desenhar a maneira ${nome[0]}…` : 'A IA está a desenhar. Demora um a três minutos.');
    const r = await api(`${Q()}/mockups`, { method: 'POST', body: { title: nome ? `${v.title} (${nome})` : v.title, promptText: v.promptText } });
    const m = r.session || r;
    await mudar('ecra_ligar', { id: m.id, jornada: v.jornada, situacao: v.situacao, serve: v.serve }, { calado: true, quieto: true });
    if (S.sub) await mudar('etiquetar', { ids: [m.id], sub: S.sub }, { calado: true, quieto: true });
    primeiro = primeiro || m.id;
    await api(`${Q()}/mockups/${rota(m.id)}/iterate`, { method: 'POST', body: { requestText: [v.promptText, v.situacao && `Situação: ${v.situacao}.`, v.serve && `Tem de cumprir: ${v.serve}.`, jeito].filter(Boolean).join('\n') } });
  }
  esquecer('mockups', 'historico');
  document.getElementById('janela').close();
  await ler('mockups');
  await abrirEcraNo(primeiro);
  avisar(jeitos.length > 1 ? 'Estão os dois prontos. Compare-os e fique com um.' : 'Ecrã pronto. Experimente-o.');
}, { botao: 'Desenhar', rascunho: antes.titulo ? '' : `ecra:${S.pid}`, texto: 'É só para ver. Não é código, e nada muda na aplicação.' });
const gerarEcra = () => desenharEcra();
/** Um ecrã feito noutro lado entra como está, e experimenta-se aqui. Com `e`, é a versão seguinte de um que já cá está. */
const trazerEcra = (e = null) => janela(e ? `Outra versão de «${curto(e.titulo, 60)}»` : 'Trazer ecrãs já feitos', [
  { id: 'ficheiro', nome: 'A página', tipo: 'ficheiro', obrigatorio: true, ajuda: 'Um ficheiro .html com tudo lá dentro: o aspecto, as imagens e os botões a funcionar.' },
  ...(e ? [] : [{ id: 'title', nome: 'Que nome lhe damos?', tipo: 'text', valor: '', ajuda: 'Vazio: fica o nome que a página já tem.' }]),
], async (v) => {
  const f = new FormData();
  if (e) f.append('ecra', e.id); else f.append('title', v.title || '');
  f.append('ficheiro', v.ficheiro);
  const r = await api(`${Q()}/mockups/trazer`, { method: 'POST', body: f });
  const abertas = e ? e.notas.filter((x) => !x.tratada) : [];
  if (abertas.length) await mudar('ecra_tratadas', { id: e.id, notas: abertas.map((x) => x.id) }, { calado: true, quieto: true });
  if (!e && EC.jornada) await mudar('ecra_ligar', { id: r.session.id, jornada: EC.jornada }, { calado: true, quieto: true });
  if (!e && S.sub) await mudar('etiquetar', { ids: [r.session.id], sub: S.sub }, { calado: true, quieto: true });
  esquecer('mockups', 'historico');
  document.getElementById('janela').close();
  await ler('mockups');
  await abrirEcraNo(r.session.id);
  avisar(r.aviso);
}, { botao: 'Trazer', texto: 'Entra como está. A IA não lhe mexe, e nada muda na aplicação.' });

const versaoNova = (e, motor) => async (texto) => {
  avisar('A IA está a desenhar a versão nova. Demora um a três minutos.');
  const abertas = e.notas.filter((x) => !x.tratada);
  await api(M({ id: e.id }, 'iterate'), { method: 'POST', body: { requestText: [...abertas.map((x) => `${x.parte ? `Em «${x.parte}»: ` : ''}${x.texto}`), texto].filter(Boolean).join('\n'), ...(motor === undefined ? {} : { motor }) } });
  if (abertas.length) await mudar('ecra_tratadas', { id: e.id, notas: abertas.map((x) => x.id) }, { calado: true, quieto: true });
  EC.it = '';
  esquecer('mockups', 'historico');
  await carregar();
  avisar('Versão nova pronta. Compare com a anterior.');
};
const comentarEcra = (e) => janela('Comentar o ecrã', [{ id: 'parte', nome: 'Em que parte?', padrao: '', ajuda: 'Exemplo: o botão de marcar. Vazio: o ecrã todo.' }, { id: 'texto', nome: 'O que viu, e o que queria ver', tipo: 'texto', linhas: 3, padrao: '', obrigatorio: true }], (v) => mudar('ecra_comentar', { id: e.id, ...v }), { botao: 'Guardar' });
/** Aprovar é dizer que alguém o usou sem ajuda. Sem isso, pode-se na mesma, e fica escrito que não se mostrou. */
const aprovarEcra = (e, it, mostrado) => janela(mostrado ? 'Quem o percebeu sozinho?' : 'Aprovar sem o mostrar a ninguém?', mostrado
  ? [{ id: 'quem', nome: 'Quem experimentou?', obrigatorio: true, padrao: '', ajuda: 'Um nome, ou quem é. Exemplo: uma cliente do salão' }, { id: 'nota', nome: 'Em que ponto parou para pensar?', tipo: 'texto', linhas: 2, padrao: '', ajuda: 'Pode ficar vazio.' }] : [], async (v) => {
  if (mostrado) await mudar('ecra_percebeu', { id: e.id, sim: true, quem: v.quem, nota: v.nota, versao: it }, { calado: true, quieto: true });
  const r = await api(M({ id: e.id }, 'verdict'), { method: 'POST', body: { iterationId: it, verdict: 'approved' } });
  esquecer('mockups', 'pasta', 'historico');
  const c = await passarACodigo(e, r.writtenTo || '');
  await carregar();
  avisar(`Aprovado. ${c.aviso}`, ['Pedir que se faça', () => fazerEcra(c.ecra)]);
}, { botao: 'Aprovar', texto: mostrado ? '' : 'Fica escrito que ninguém o experimentou. Mostrá-lo a uma pessoa demora cinco minutos.' });
const naoPercebeu = (e, it) => janela('Onde é que a pessoa parou?', [{ id: 'quem', nome: 'Quem experimentou?', padrao: '' }, { id: 'nota', nome: 'O que tentou fazer, e o que esperava ver', tipo: 'texto', linhas: 3, padrao: '', obrigatorio: true }], (v) => mudar('ecra_percebeu', { id: e.id, sim: false, versao: it, ...v }), { botao: 'Guardar nos comentários' });
/** O aprovado passa para a página Código: o que muda no ecrã que existe, ou um ecrã novo por escrever. */
const passarACodigo = (e, ficheiro = e.ficheiro || '') => mudar('ecra_para_codigo', { sub: S.sub, id: e.id, nome: e.titulo, ficheiro, muda: [...new Set([...e.its.map((x) => x.requestText), ...e.notas.filter((x) => x.tratada).map((x) => x.texto)].map((x) => String(x || '').replace(/\s+/g, ' ').trim()).filter(Boolean))].join(' Depois: ') || e.m?.promptText || '' }, { calado: true, quieto: true });
const fazerEcra = async (id) => { Object.assign(PCOD, { passo: 'ecras', sel: id, filtro: '', acha: '', mais: '' }); await ir({ pag: 'Código' }); return pedidoCod('ecras', oPlano().ecras.find((x) => x.id === id)); };
/** Do ecrã aprovado ao código: o pedido já vai com o ecrã e com o que ele cumpre. */
const construirEcra = (e) => { S.ecraPedido = e.id; return pedirAlgo({ para: 'produto', texto: `Construir o ecrã aprovado «${e.titulo}»${e.ficheiro ? `, que está em ${e.ficheiro}` : ''}.${e.serve ? ` Tem de cumprir: ${e.serve}.` : ''}` }); };

// ---- o ecrã de hoje, e a próxima versão ---------------------------------------------------------------------------
/** O que se está a desenhar para um ecrã que existe. Depois de feito e lido do código, deixa de ser a próxima versão. */
const proximaDe = (x, l = todosEcras()) => l.filter((e) => !e.repo && (e.codigo === x.id || x.desenho === e.id) && !(e.passou && !x.muda) && !(e.aprovado && !e.passou && !e.codigo)).at(0) || null;
const estadoProposta = (x, e) => (!e ? '' : e.aprovado ? (e.passou ? 'aprovada, por fazer' : 'aprovada') : e.vazio ? 'por desenhar' : veredicto(e.its.at(-1)) === 'changes' ? 'a mudar' : 'falta o seu sim');
async function desenharProxima(x) {
  const texto = campoDe('ec-muda').trim();
  if (texto.length < 6) throw new Error('Escreva primeiro o que quer que mude neste ecrã.');
  const motor = campoDe('ec-motor');
  EC.aDesenhar = x.id; desenhar();
  avisar('A IA está a desenhar a próxima versão, a partir do ecrã de hoje. Demora um a três minutos…');
  try {
    const r = await api(`${Q()}/mockups`, { method: 'POST', body: { title: x.nome, promptText: texto } });
    const m = r.session || r;
    const req = x.serve.find((s) => s.id.startsWith('requisito:'));
    await mudar('ecra_ligar', { id: m.id, codigo: x.id, serve: req ? todosRequisitos().find((q) => `requisito:${q.id}` === req.id || req.id.endsWith(`/${q.id}`))?.title || '' : '' }, { calado: true, quieto: true });
    if (S.sub) await mudar('etiquetar', { ids: [m.id], sub: S.sub }, { calado: true, quieto: true });
    await api(M({ id: m.id }, 'iterate'), { method: 'POST', body: { requestText: texto, motor } });
    EC.muda = ''; EC.it = '';
  } finally { EC.aDesenhar = ''; esquecer('mockups', 'historico'); await carregar(); }
  avisar('Está desenhada. Compare com o ecrã de hoje.');
}
const cartaoComentarios = (e, abertas) => cartao(`<div class="fila entre"><h3>Comentários no ecrã</h3>${bt('Comentar', () => comentarEcra(e))}</div>${e.notas.length ? `<div class="w">${[...abertas, ...e.notas.filter((x) => x.tratada)].map((x) => `<div class="r"><span>${x.parte ? `<b>${h(x.parte)}.</b> ` : ''}${h(x.texto)}<br><span class="m">${h(x.quem)}, ${quandoHora(x.em)}</span></span><span class="lado ${x.tratada ? 'm' : 'e av'}">${x.tratada ? 'Tratado' : 'Aberto'}</span></div>`).join('')}</div>` : '<p class="m">Diga o que mudava, parte a parte. Vai tudo junto com a próxima versão.</p>'}${trazido(e.its.at(-1)) ? `<div class="fila">${bt('Trazer outra versão', () => trazerEcra(e), 's')}</div>` : e.vazio || (e.aprovado && !abertas.length) ? '' : `<div class="fila">${bt(abertas.length ? `Pedir uma versão com ${abertas.length === 1 ? 'este comentário' : `estes ${abertas.length} comentários`}` : 'Pedir outra versão', () => (abertas.length ? versaoNova(e)('') : janela('O que tem de mudar?', [{ id: 't', nome: 'Numa frase', tipo: 'texto', padrao: '', obrigatorio: true }], (v) => { setTimeout(() => correr(() => versaoNova(e)(v.t)), 0); }, { botao: 'Pedir' })), 's')}</div>`}`, 'completo');
const cartaoSim = (e, it) => cartao(`<h2>A pessoa percebeu sem eu explicar?</h2><p>Mostre o ecrã a alguém que não o viu nascer. Peça-lhe que faça uma coisa, e não ajude.</p>${e.prova && !e.prova.sim ? `<p class="m">Da última vez parou: ${h(e.prova.nota)}</p>` : ''}<div class="fila">${bt('Percebeu, aprovar', () => aprovarEcra(e, it.id, true), 'p')}${bt('Não percebeu', () => naoPercebeu(e, it.id), 's')}${bt('Deitar fora', descartarEcra(e), 'k perigo')}</div>${elo('Aprovar sem o mostrar a ninguém', () => aprovarEcra(e, it.id, false))}<p class="m">Aprovada, passa para Código, para ser feita. Aprovar não muda a aplicação.</p>`, 'foco');
/** O aprovado: já está em Código, ou falta passá-lo. */
function cartaoAprovado(e, x = null) {
  const y = x || oPlano().ecras.find((z) => z.id === e.codigo);
  const prova = e.prova?.sim ? `${h(maiuscula(e.prova.quem))} percebeu-o sem ajuda, ${quandoHora(e.prova.em)}.` : 'Ninguém de fora o experimentou ainda.';
  const onde = e.ficheiro ? ` Está em ${h(e.ficheiro)}, e é o que a IA lê.` : '';
  return cartao(`<h2>${e.passou && y ? `Aprovado, e em Código como ${h(y.codigo)}` : 'Aprovado'}</h2><p>${prova}${onde}</p><div class="fila">${e.passou && y ? bt('Pedir que se faça', () => fazerEcra(y.id), 'p') : bt('Passar para Código', async () => { const r = await passarACodigo(e); await carregar(); avisar(r.aviso, ['Pedir que se faça', () => fazerEcra(r.ecra)]); }, 'p')}${bt('Ainda quero mudar', () => comentarEcra(e), 's')}</div>`, 'verde');
}
function umEcraDeHoje(x) {
  const e = proximaDe(x);
  const it = e && (e.its.find((y) => y.id === EC.it) || e.its.at(-1));
  const abertas = e ? e.notas.filter((y) => !y.tratada) : [];
  setTimeout(porMolduras, 0);
  lerQuemFaz();
  const pedir1 = EC.aDesenhar === x.id ? '<p class="espera" role="status"><b>A IA está a desenhar…</b> Pode ir a outra página: o desenho fica aqui.</p>'
    : `<div class="ec-muda"><p><b>O que quer que mude?</b> A IA parte do ecrã de hoje, e muda só o que disser. Vê-se antes de haver código.</p><label class="campo"><span class="so-leitor">O que quer que mude</span><textarea id="ec-muda" rows="4" placeholder="Exemplo: pôr o próximo cliente em cima, e o resto do dia por baixo">${h(EC.muda || '')}</textarea></label><div class="fila">${bt('Desenhar a próxima versão', () => desenharProxima(x), 'p')}${campoMotor('ec-motor', { metodo: 'desenhar_ecra', valor: '' })}</div></div>`;
  const direita = !e || e.vazio ? pedir1 : `<div class="ecra ${EV.tam === 'tele' ? 'tele' : ''}" data-ecra="${h(`${e.id}|${it.id}`)}" data-nome="${h(`${x.nome}, próxima versão`)}"><p class="m">A abrir…</p></div>${e.its.length > 1 ? `<div class="fila junta">${e.its.map((y, i) => bt(`Versão ${i + 1}`, () => { EC.it = y.id; desenhar(); }, 'k', `aria-pressed="${y.id === it.id}"`)).join('')}</div>` : ''}`;
  return cartao(`<div class="fila entre"><h2>${h(x.nome)} <small class="cg-tipo ${corTipo[x.tipo]}">${h(PK.nomeDe(PK.TIPOS_ECRA, x.tipo))}</small></h2>${bt(`Abrir em Código, ${x.codigo}`, abrirNoPlano({ passo: 'ecras', id: x.id, sub: S.sub }))}</div>${x.faz ? `<p>${h(x.faz)}</p>` : ''}
<div class="lados dois ec-dois"><figure><figcaption><b>Hoje, na aplicação</b></figcaption>${verEcraHoje(x)}</figure><figure><figcaption><b>Próxima versão</b>${e && !e.vazio ? `<span class="e ${e.aprovado ? 'ok' : 'av'}">${h(maiuscula(estadoProposta(x, e)))}</span>` : ''}</figcaption>${direita}</figure></div>`, 'completo em-foco')
    + (e && !e.vazio ? cartaoComentarios(e, abertas) + (e.aprovado ? cartaoAprovado(e, x) : cartaoSim(e, it)) + cartaoFio(`ecra:${e.id}`) : '');
}
document.addEventListener('input', (ev) => { if (ev.target.id === 'ec-muda') EC.muda = ev.target.value; });

function guiadoEcras() {
  const todos = todosEcras();
  if (porLer('mockups')) return '<p class="espera">A ler os ecrãs…</p>';
  setTimeout(sincCod, 0);
  const hoje = ecrasDeHoje();
  const daHoje = new Map(hoje.map((x) => [x.id, proximaDe(x, todos)]));
  const presos = new Set([...daHoje.values()].filter(Boolean).map((e) => e.id));
  // O que já se fez, ou é o desenho de um ecrã que existe, vê-se nele: aqui ficam os que ainda não têm código.
  const l = hoje.length ? todos.filter((e) => !presos.has(e.id) && !hoje.some((x) => x.id === e.codigo || x.desenho === e.id)) : todos;
  const x = hoje.find((y) => `cod:${y.id}` === EC.id || (EC.id && (daHoje.get(y.id)?.id === EC.id || y.desenho === EC.id))) || (hoje.length && !l.some((e) => e.id === EC.id) ? hoje.find((y) => daHoje.get(y.id) && !daHoje.get(y.id).aprovado) || hoje.find((y) => y.fotos.length) || hoje.find(temPaginaSo) || hoje[0] : null);
  const topo = hoje.length ? cartao(`<h3>Os ecrãs de hoje <small>${hoje.length}</small></h3><p class="m">Lidos do código. Toque num, para o ver e desenhar a próxima versão.</p>${barraFotos(hoje)}${galeriaEcras(hoje, { escolhido: x?.id || '', aoTocar: (y) => { Object.assign(EC, { id: `cod:${y.id}`, it: '', muda: '' }); desenhar(); document.querySelector('.ec-dois')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, diz: (y) => h(estadoProposta(y, daHoje.get(y.id)) || (y.muda ? 'vai mudar' : '')) })}`, 'completo')
    : ligada() && !oPlano().lido ? cartao(`<div class="fila entre"><p>${PCOD.aLerCod ? '<b>A ler os ecrãs que a aplicação já tem…</b>' : '<b>Esta aplicação já tem código.</b> Os ecrãs dela podem vir para aqui, para desenhar a próxima versão de cada um.'}</p>${PCOD.aLerCod ? '' : bt('Trazer os ecrãs que já existem', () => lerExistenteCod(), 'p')}</div>`) : '';
  const novos = hoje.length ? (l.length ? '' : cartao(`<div class="fila entre"><p><b>Falta um ecrã que ainda não existe?</b> Desenhe-o; aprovado, passa para Código como novo.</p><span class="fila junta">${bt('Desenhar um ecrã novo', gerarEcra, 's')}${bt('Trazer já feito', () => trazerEcra(), 'k')}</span></div>`)) : '';
  if (x) { EC.id = `cod:${x.id}`; return topo + umEcraDeHoje(x) + novos + (l.length ? cartao(`<h3>Novos, ainda sem código</h3><div class="w">${l.map((e) => linhaSimples(`<b>${h(e.titulo)}</b>`, 'Abrir', () => { Object.assign(EC, { id: e.id, it: '' }); desenhar(); window.scrollTo(0, 0); }, estadoEcra(e)[0])).join('')}</div><div class="fila">${bt('Desenhar outro', gerarEcra, 's')}${bt('Trazer já feito', () => trazerEcra(), 'k')}</div>`, 'completo') : ''); }
  return topo + ecrasPorFazer(l);
}
function ecrasPorFazer(l) {
  const jornadas1 = jornadasUnicas();
  if (!l.length) {
    // Por onde começar: o que as pessoas fazem, passo a passo; senão, o que o negócio pede.
    const deReq = todosRequisitos().filter((r) => deNegocio(r) && r.type === 'functional').slice(0, 6).map((r) => [r.title, 'Um requisito', { serve: r.title }]);
    const deJor = jornadas1.slice(0, 6).map((x) => [x.titulo, `Uma jornada${x.quem ? ` de ${x.quem}` : ''}`, { jornada: x.id }]);
    const inicio = deJor.length ? deJor : deReq;
    return falta('mockups', 'os ecrãs') + cartao(`<h2>Ainda não há ecrãs</h2><p>Mudar um desenho custa minutos. Mudar código custa dias. Desenhe primeiro o ecrã que mais pessoas vão usar.</p><div class="fila">${bt('Desenhar o primeiro ecrã', gerarEcra, 'p')}${bt('Trazer ecrãs já feitos', () => trazerEcra(), 's')}${jornadas1.length ? '' : bt('Escrever primeiro uma jornada', () => { R1.vista = 'jor'; return ir({ pag: 'Requisitos' }); }, 's')}</div>`, 'foco')
      + (inicio.length ? cartao(`<h3>Por onde começar</h3><div class="w">${inicio.map(([t, d1, antes]) => linhaSimples(`<b>${h(curto(semMarcas(t), 120))}</b>`, 'Desenhar', () => desenharEcra({ ...antes, novo: true, titulo1: curto(semMarcas(t), 80) }), d1)).join('')}</div>`, 'junto') : '');
  }
  const e = l.find((x) => x.id === EC.id) || ecrasPorVer()[0] || l[0];
  EC.id = e.id;
  const naJornada = EC.jornada === null ? e.jornada : EC.jornada;
  const faixa1 = l.filter((x) => x.jornada === naJornada || x.id === e.id);
  const it = e.its.find((x) => x.id === EC.it) || e.its.at(-1);
  const irmas = l.filter((x) => x.titulo.toLowerCase() === e.titulo.toLowerCase());
  const temApp = ligada() || lista(S.d.tarefas).some((t) => t.change?.status === 'merged');
  const modo = temApp ? EC.modo : 'proposta';
  setTimeout(porMolduras, 0);
  const abertas = e.notas.filter((x) => !x.tratada);
  const j = jornadas1.find((x) => x.id === naJornada);
  const veio = trazido(it);
  const tele = EC.tele ?? !veio;
  const moldura = (chave, nome) => `<div class="ecra ${tele ? 'tele' : ''} ${veio ? 'alto' : ''}" data-ecra="${h(chave)}" data-nome="${h(nome)}"><p class="m">A abrir…</p></div>`;
  const chaveE = e.repo ? `${e.id}|` : `${e.id}|${it?.id}`;
  return cartao(`<div class="fila entre"><h3>${j ? h(j.titulo) : 'Ecrãs que ainda não estão numa jornada'}</h3>${jornadas1.length ? `<label class="so-leitor" for="ec-jn">Jornada</label><select id="ec-jn" class="curta" data-m="jornada-ecras">${[['', 'Sem jornada'], ...jornadas1.map((x) => [x.id, x.titulo])].map(([k, t]) => `<option value="${h(k)}" ${k === naJornada ? 'selected' : ''}>${h(curto(t, 60))}</option>`).join('')}</select>` : ''}</div>
<ol class="tira" aria-label="Os ecrãs, pela ordem em que se vêem">${faixa1.map((x, i) => { const [t, c] = estadoEcra(x); return `<li><button type="button" aria-pressed="${x.id === e.id}" ${faz(() => { Object.assign(EC, { id: x.id, it: '', jornada: x.jornada }); desenhar(); })}><b>${i + 1}. ${h(curto(x.titulo, 60))}</b>${x.situacao ? `<span class="m">${h(x.situacao)}</span>` : ''}<span class="e ${c}">${h(t)}</span></button></li>`; }).join('')}<li>${bt('Desenhar outro', gerarEcra, 's')}</li><li>${bt('Trazer já feito', () => trazerEcra(), 's')}</li></ol>`, 'completo')
    + cartao(`<div class="fila entre"><h2>${h(e.titulo)}</h2><div class="vistas" role="group" aria-label="Tamanho">${[[true, 'Telemóvel'], [false, 'Computador']].map(([k, t]) => `<button type="button" class="t" aria-pressed="${tele === k}" ${faz(() => { EC.tele = k; desenhar(); })}>${t}</button>`).join('')}</div></div>
${irmas.length > 1 || !(e.repo || veio) ? `<div class="fila junta"><span class="m">Situação</span>${irmas.map((x) => bt(x.situacao || 'Corre tudo bem', () => { Object.assign(EC, { id: x.id, it: '' }); desenhar(); }, 'k', `aria-pressed="${x.id === e.id}"`)).join('')}${e.repo || veio ? '' : elo('Ver outra situação', () => desenharEcra({ ...e, texto: e.m?.promptText }))}</div>` : ''}
${e.vazio ? '<p>Este ecrã ainda não tem nenhuma versão.</p>' : `${temApp ? `<div class="abas" role="group" aria-label="O que comparar">${[['lados', 'Lado a lado'], ['agora', 'Como está'], ['proposta', 'Proposta']].map(([k, t]) => `<button type="button" class="t" aria-pressed="${modo === k}" ${faz(() => { EC.modo = k; desenhar(); })}>${t}</button>`).join('')}</div>` : ''}<div class="lados ${modo === 'lados' ? 'dois' : ''}">${modo === 'proposta' ? '' : `<figure><figcaption><b>A aplicação, como está no projecto</b></figcaption>${moldura(`app:${S.d.projecto?.updatedAt || ''}`, 'A aplicação como está')}</figure>`}${modo === 'agora' ? '' : `<figure><figcaption><b>${e.repo ? 'Escrito no repositório' : e.aprovado ? 'Aprovado' : 'Proposta'}</b>${e.its.length > 1 ? `<span class="fila junta">${e.its.map((x, i) => bt(`Versão ${i + 1}`, () => { EC.it = x.id; desenhar(); }, 'k', `aria-pressed="${x.id === it.id}"`)).join('')}</span>` : ''}</figcaption>${moldura(chaveE, e.titulo)}</figure>`}</div>
<div class="fila junta">${bt('Abrir em tamanho real', async () => { const w = window.open('', '_blank'); const url = await enderecoEcra(e, it?.id); if (w) { w.opener = null; w.location = url; } else window.location.href = url; })}${e.repo ? bt('Editar o ficheiro', () => abrirFicheiro(e.ficheiro, e.titulo)) : ''}</div>`}
<p class="m">${e.serve ? `<b>Cumpre:</b> «${h(e.serve)}» ` : ''}${elo(e.serve ? 'Mudar' : 'Dizer o que cumpre, e em que jornada está', () => ligarEcra(e))}</p>`, 'completo em-foco')
    + cartaoFio(`ecra:${e.id}`)
    + (e.repo ? '' : cartaoComentarios(e, abertas))
    + (e.repo ? '' : e.aprovado && !lista(S.d.tarefas).some((t) => t.id === e.tarefa) ? cartaoAprovado(e) : e.aprovado ? cartao(`<h2>Aprovado. Já se pode construir</h2><p>${e.prova?.sim ? `${h(maiuscula(e.prova.quem))} percebeu-o sem ajuda, ${quandoHora(e.prova.em)}.` : 'Ninguém de fora o experimentou ainda.'}${e.ficheiro ? ` Está em ${h(e.ficheiro)}, e é o que a IA lê.` : ''}</p><div class="fila">${e.tarefa && lista(S.d.tarefas).some((t) => t.id === e.tarefa) ? bt('Abrir a mudança que o constrói', () => ir({ pag: 'Trabalho', tarefa: e.tarefa }), 'p') : bt('Pedir que se construa', () => construirEcra(e), 'p')}${bt('Ainda quero mudar', () => comentarEcra(e), 's')}</div>`, 'verde')
      : e.vazio ? cartao(`<div class="fila">${bt('Desenhar agora', () => versaoNova(e)(e.m?.promptText || ''), 'p')}${bt('Deitar fora', descartarEcra(e), 'k perigo')}</div>`)
        : cartaoSim(e, it));
}
const descartarEcra = (e) => () => confirmar(`Deitar fora «${curto(e.titulo, 60)}»?`, 'Sai desta página. O que já está no repositório não muda.', async () => { const it = e.its.at(-1); if (it) await api(M({ id: e.id }, 'verdict'), { method: 'POST', body: { iterationId: it.id, verdict: 'discarded' } }); EC.id = ''; esquecer('mockups'); await carregar(); avisar('Deitado fora.'); }, 'Deitar fora');
const ligarEcra = (e) => janela(e.titulo, [{ id: 'serve', nome: 'O que cumpre?', tipo: 'escolha', valor: e.serve, opcoes: [['', 'Ainda não sei'], ...todosRequisitos().filter((r) => !['test_case', 'out_of_scope'].includes(r.type)).map((r) => [r.title, curto(r.title, 90)])] }, { id: 'jornada', nome: 'Em que jornada está?', tipo: 'escolha', valor: e.jornada, opcoes: [['', 'Em nenhuma'], ...N().jornadas.map((j) => [j.id, j.titulo])] }, { id: 'situacao', nome: 'Em que situação?', valor: e.situacao, padrao: '', ajuda: 'Vazio: quando corre tudo bem.' }], (v) => { EC.jornada = null; return mudar('ecra_ligar', { id: e.id, ...v }, { calado: true }); });
/** Todos os ecrãs em lista, com o que já se fazia no separador Protótipo. */
const listaEcras = () => comTexto('Todos, os que se desenham aqui e os do repositório.', [ac('Desenhar um ecrã', gerarEcra), ligada() ? ac('Percorrer os do repositório', () => verEcrasRepo()) : null], linhas(todosEcras().map((e) => ({ id: e.id, nome: e.titulo, desc: [e.situacao, N().jornadas.find((j) => j.id === e.jornada)?.titulo, e.repo ? e.ficheiro : conta(e.its.length, 'versão', 'versões')].filter(Boolean).join('. '), estado: estadoEcra(e)[0], accoes: [ac('Abrir', () => abrirEcraNo(e.id)), ac('Dizer o que cumpre', () => ligarEcra(e)), e.repo ? ac('Editar o ficheiro', () => abrirFicheiro(e.ficheiro, e.titulo)) : ac('Ver as versões', () => abrirMockup(e.id)), e.repo ? null : porNumSub(e.id, e.titulo)] })), 'Ainda não há ecrãs.'));
