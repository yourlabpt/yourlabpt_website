/**
 * Nova plataforma, os concorrentes no mesmo canvas. Cada um tem os oito aspectos, e em cada aspecto
 * cinco degraus: coisas que se podem provar, vistas de fora (canvas-guia.js). Compara-se degrau a
 * degrau, e nunca com uma nota de opinião. O que ninguém provou fica «por saber», que não é um «não».
 *
 * A IA lê páginas da internet, ou um texto colado, e só entra o que traz as palavras e a página
 * (lib/packs-canvas.js). O que uma pessoa marca à mão fica por cima do que a IA disser.
 */
/* eslint-disable no-unused-vars, no-undef */
const MC = { quem: '', aLer: {}, erro: {} };
const concorrentes = () => lista(N().concorrentes);
const NOS = { id: 'nos', nome: 'Nós' };
const aspectosDe = (id) => (id === 'nos' ? N().nos || {} : concorrentes().find((c) => c.id === id)?.aspectos || {});
const degrausDe = (id, aspecto) => aspectosDe(id)[aspecto]?.degraus || {};
const ESTADO_D = { tem: 'Tem', nao: 'Não tem', '': 'Por saber' };
const barraDegraus = (quem, a) => barraLc(CG.de(a).degraus.map((d) => ({ tem: 'confirmado', nao: 'nao' }[degrausDe(quem, a)[d.id]?.estado] || 'nada')));
const contaDegraus = (quem, a) => { const x = CG.avanco(a, degrausDe(quem, a)); return `${x.tem} de ${x.de}${x.porSaber ? `<small>${x.porSaber} por saber</small>` : ''}`; };
const diaDe = (t) => { const m = String(t || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m ? `${m[3]}/${m[2]}/${m[1]}` : ''; };
const siteCurto = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const fonte1 = (d) => (d.url ? `<a href="${h(d.url)}" target="_blank" rel="noopener noreferrer">${h(d.titulo || siteCurto(d.url))}</a>` : h(d.onde || (d.mao ? d.por : '')));

// ---- juntar, ler, mudar ----------------------------------------------------------------
const camposConc = (c = {}) => [{ id: 'nome', nome: 'Que negócio é?', valor: c.nome, obrigatorio: true, ajuda: 'O nome como as pessoas o dizem' }, { id: 'site', nome: 'O site', valor: c.site, ajuda: 'Ajuda a não o confundir com outro com o mesmo nome' }, { id: 'faz', nome: 'O que faz, em poucas palavras', valor: c.faz, ajuda: 'Exemplo: agenda para salões' }];
const juntarConcorrente = () => janela('Juntar um concorrente', camposConc(), async (v) => {
  const r = await mudar('concorrente_guardar', v, { calado: true });
  MC.quem = r.id;
  desenhar();
  if (S.d.pesquisa?.ligada) await lerConcorrente(r.id);
}, { botao: S.d.pesquisa?.ligada ? 'Juntar e procurar' : 'Juntar', texto: 'Vale também quem resolve o problema de outra maneira: uma folha de papel, uma pessoa contratada ou um programa grande.' });
const mudarConcorrente = (c) => janela(c.nome, camposConc(c), (v) => mudar('concorrente_guardar', { id: c.id, ...v }));

async function lerConcorrente(id, mais = {}) {
  const { pid } = S;
  if (MC.aLer[id]) return;
  MC.aLer[id] = true;
  MC.erro[id] = '';
  desenhar();
  try {
    const r = await api(`${Q()}/nova/canvas`, { method: 'POST', body: { accao: 'concorrente', id, ...mais } });
    if (pid === S.pid) { S.d.nova = r.nova; esquecer('historico'); avisar(r.aviso); }
  } catch (e) { MC.erro[id] = e.message; }
  delete MC.aLer[id];
  if (pid === S.pid) desenhar();
}
const colarPagina = (c) => janela(`O que diz uma página de ${c.nome}`, [{ id: 'texto', nome: 'O texto da página', tipo: 'texto', linhas: 9, obrigatorio: true, padrao: '', ajuda: 'Os preços, as opiniões ou a página inicial. Só entra o que ela provar.' }, { id: 'url', nome: 'O endereço dela', valor: c.site }], (v) => { lerConcorrente(c.id, v); }, { botao: 'Ler' });

/** Marcar à mão. De nós, um toque chega; de outro negócio, diz-se sempre como se soube. */
const marcarDegrau = (quem, aspecto, d) => {
  const x = degrausDe(quem.id, aspecto)[d.id] || {};
  return janela(`${quem.nome}: ${d.nome}`, [{ id: 'estado', nome: 'O que se sabe', tipo: 'escolha', valor: x.estado || 'tem', opcoes: [['tem', 'Tem'], ['nao', 'Não tem'], ['', 'Por saber']] }, { id: 'prova', nome: 'Onde o viu, ou o que lhe disseram', valor: x.prova, padrao: '' }, { id: 'url', nome: 'O endereço da página, se houver', valor: x.url }], (v) => mudar('degrau_marcar', { quem: quem.id, aspecto, degrau: d.id, ...v }));
};
const nosDegrau = (aspecto, d, estado) => mudar('degrau_marcar', { quem: 'nos', aspecto, degrau: d.id, estado }, { calado: true });

// ---- um aspecto, todos lado a lado ------------------------------------------------------
function verAspecto(id) {
  const ordem = CG.ASPECTOS.map((a) => a.id);
  abrirEcra(CG.nome(id), () => {
    const a = CG.de(id);
    const cs = concorrentes();
    const i = ordem.indexOf(id);
    const dito = (c, d) => { const x = degrausDe(c.id, id)[d.id]; return `<li class="mc-dito"><div class="mc-quem"><b>${h(c.nome)}</b><button type="button" class="mc-marca" ${faz(() => marcarDegrau(c, id, d))} aria-label="${h(c.nome)}: ${ESTADO_D[x?.estado || '']}. Mudar"><span class="lc-nivel lc-${x?.estado === 'tem' ? 'confirmado' : x?.estado === 'nao' ? 'nao' : 'nada'}">${ESTADO_D[x?.estado || '']}</span></button></div>${x?.prova ? `<p>«${h(x.prova)}» <span class="lc-onde">${fonte1(x)}${diaDe(x.data) ? `, ${diaDe(x.data)}` : ''}</span></p>` : ''}</li>`; };
    const nosso = (d) => { const x = degrausDe('nos', id)[d.id]; return `<li class="mc-dito mc-nos"><div class="mc-quem"><b>Nós</b><div class="vistas" role="group" aria-label="Nós: ${h(d.nome)}">${[['tem', 'Temos'], ['nao', 'Não temos'], ['', 'Por saber']].map(([k, t]) => `<button type="button" class="t" aria-pressed="${k === (x?.estado || '')}" ${faz(() => nosDegrau(id, d, k))}>${t}</button>`).join('')}</div></div>${x?.prova ? `<p>«${h(x.prova)}» <span class="lc-onde">${fonte1(x)}</span></p>` : ''}</li>`; };
    const comos = cs.filter((c) => c.aspectos[id]?.como);
    return cartao(`<p>${h(a.eo)}</p>${comos.length ? `<h3>Como cada um o faz</h3><ul class="mc-comos">${comos.map((c) => `<li><b>${h(c.nome)}.</b> ${h(c.aspectos[id].como)} <span class="lc-onde">${c.aspectos[id].fontes.map(fonte1).join(', ')}</span></li>`).join('')}</ul>` : ''}`)
      + a.degraus.map((d) => cartao(`<h3>${h(d.nome)}</h3>${d.fora ? '<p class="m">Só conta quando é outra pessoa a dizê-lo.</p>' : ''}<ul class="mc-ditos">${nosso(d)}${cs.map((c) => dito(c, d)).join('')}</ul>`)).join('')
      + `<div class="fila entre">${i > 0 ? bt(`‹ ${h(CG.nome(ordem[i - 1]))}`, () => verAspecto(ordem[i - 1]), 's') : '<span></span>'}${i < ordem.length - 1 ? bt(`${h(CG.nome(ordem[i + 1]))} ›`, () => verAspecto(ordem[i + 1]), 's') : ''}</div>`;
  });
}

// ---- o canvas de um concorrente: o mesmo quadro, com o que se provou dele -----------------
function quadroDe(c) {
  const t = CG.total(c.aspectos);
  const uma = (a) => { const x = c.aspectos[a.id]; const b = CM.by(a.id); return `<button type="button" class="cx cx-${b.tone} ${x ? '' : 'cx-vazia'}" style="grid-area:${a.id}" ${faz(() => verAspecto(a.id))}>${risco(a.id)}<b>${h(b.name)}</b><span class="${x?.como ? '' : 'm'}">${h(x?.como || (x ? 'Nenhuma página diz como o faz.' : 'Nenhuma página fala disto.'))}</span><small class="mc-pe">${barraDegraus(c.id, a.id)}<span>${CG.avanco(a.id, x?.degraus).tem} de 5</span></small></button>`; };
  const lida = c.lido ? `Lido ${quando(c.lido)}, em ${conta(c.paginas, 'página', 'páginas')}. ${t.tem} degraus provados, ${t.porSaber} por saber.` : 'Ainda não se leu nada sobre este negócio.';
  const liga = S.d.pesquisa?.ligada;
  return `${cartao(`<div class="fila entre"><div><h2>${h(c.nome)}</h2><p>${[c.faz && h(c.faz), c.site && `<a href="${h(c.site)}" target="_blank" rel="noopener noreferrer">${h(siteCurto(c.site))}</a>`].filter(Boolean).join(' · ')}</p></div><div class="fila">${bt('Mudar', () => mudarConcorrente(c), 'k')}${bt('Apagar', async () => { MC.quem = ''; await mudar('concorrente_apagar', { id: c.id }); }, 'k')}</div></div><p class="m">${lida}</p>${MC.erro[c.id] ? `<p class="erro" role="alert">${h(MC.erro[c.id])}</p>` : ''}${MC.aLer[c.id] ? '<p class="lc-espera" role="status">A ler o que se diz deste negócio. Demora cerca de um minuto, e pode sair daqui.</p>' : `<div class="fila">${liga ? bt(c.lido ? 'Procurar outra vez' : 'Procurar na internet', () => lerConcorrente(c.id), c.lido ? 's' : 'p') : ''}${bt('Colar o texto de uma página', () => colarPagina(c), liga || c.lido ? 's' : 'p')}</div>${liga ? '<p class="m">O nome dele sai para um serviço de pesquisa. O do seu projecto não.</p>' : `<p class="m">Com a pesquisa na internet ligada, a IA procura sozinha. ${S.user?.role === 'super_admin' ? elo('Ligar a pesquisa', () => ir({ pag: 'Definições', tab: 'Plataforma' })) : 'Um administrador liga-a em Definições.'}</p>`}`}`)}<div class="cx-quadro">${CG.ASPECTOS.map(uma).join('')}</div>`;
}

// ---- a comparação -----------------------------------------------------------------------
/** Um degrau que os outros têm e nós não vira uma decisão: fazer igual, fazer diferente, ou não ir por aí. */
const levarADecidir = (x) => prepararOpcoes(`Queremos isto também: ${x.nome.charAt(0).toLowerCase()}${x.nome.slice(1)}?`);
function linhaFrente(x) {
  const quem = x.quem.map((c) => c.nome).join(', ');
  const p = x.quem[0].aspectos[x.aspecto].degraus[x.degrau];
  return `<li class="mc-frente"><button type="button" class="mc-abre" ${faz(() => verAspecto(x.aspecto))}><b>${h(x.nome)}</b><span>${h(quem)}: «${h(curto(p.prova, 130))}»</span></button><div class="fila">${x.certo ? bt('Decidir', () => levarADecidir(x), 'k') : `${bt('Temos', () => nosDegrau(x.aspecto, { id: x.degrau }, 'tem'), 'k')}${bt('Não temos', () => nosDegrau(x.aspecto, { id: x.degrau }, 'nao'), 'k')}`}</div></li>`;
}
function comparacao() {
  const cs = concorrentes();
  const todos = [NOS, ...cs];
  const frente = CG.aFrente(N().nos, cs);
  const certos = frente.filter((x) => x.certo);
  const porDizer1 = frente.filter((x) => !x.certo);
  const so = CG.soNos(N().nos, cs);
  const lidos = cs.some((c) => Object.keys(c.aspectos).length);
  // Um aspecto de que ninguém sabe nada não ocupa uma linha: diz-se numa frase, e abre-se de lá.
  const sabe = (a) => todos.some((c) => Object.keys(degrausDe(c.id, a.id)).length);
  const mudos = CG.ASPECTOS.filter((a) => !sabe(a));
  const tabela = `<div class="mc-tabela" style="--n:${todos.length}" role="group" aria-label="Comparação por aspecto"><div class="mc-linha mc-topo" aria-hidden="true"><span></span>${todos.map((c) => `<b>${h(c.nome)}</b>`).join('')}</div>${CG.ASPECTOS.filter(sabe).map((a) => `<button type="button" class="mc-linha" ${faz(() => verAspecto(a.id))}><b>${h(CG.nome(a.id))}</b>${todos.map((c) => `<span class="mc-cel ${c.id === 'nos' ? 'mc-nos' : ''}"><em>${h(c.nome)}</em>${barraDegraus(c.id, a.id)}<span class="mc-n">${contaDegraus(c.id, a.id)}</span></span>`).join('')}</button>`).join('')}</div>`;
  return `${lidos ? `${certos.length ? cartao(`<h2>O que eles já têm, e nós não</h2><ul class="mc-lista">${certos.slice(0, 6).map(linhaFrente).join('')}</ul>${certos.length > 6 ? `<p class="m">E mais ${certos.length - 6}, em cada aspecto.</p>` : ''}`) : ''}
${porDizer1.length ? cartao(`<h2>${certos.length ? 'E isto, temos?' : 'Eles têm isto. E nós?'}</h2><p>Diga o que já temos. O que faltar passa para a lista do que eles fazem melhor.</p><ul class="mc-lista">${porDizer1.slice(0, certos.length ? 3 : 5).map(linhaFrente).join('')}</ul>`) : ''}` : ''}
${cartao(`<h2>Até onde cada um chegou</h2><p>Cinco degraus por aspecto, cada um com a sua prova. Toque numa linha para ver quem tem o quê.</p>${mudos.length < CG.ASPECTOS.length ? tabela : ''}${mudos.length ? `<p class="mc-mudos">${mudos.length < CG.ASPECTOS.length ? 'Ainda nada provado, de ninguém, em' : 'Ainda não há nada provado em nenhum aspecto. Pode marcar à mão em'}: ${mudos.map((a) => elo(CG.nome(a.id), () => verAspecto(a.id))).join(', ')}.</p>` : ''}<p class="mc-chave m"><span>${barraLc(['confirmado'])} Provado</span><span>${barraLc(['nao'])} Não tem</span><span>${barraLc(['nada'])} Por saber</span></p>`)}
${so.length ? cartao(`<h2>O que só nós mostramos</h2><ul class="cx-filas">${so.slice(0, 6).map((x) => `<li>${h(x.nome)} <span class="m">${h(CG.nome(x.aspecto))}</span></li>`).join('')}</ul><p class="m">Nos outros está por saber, ou não têm. Confirme antes de o dizer a um cliente.</p>`) : ''}`;
}
function vistaMercado() {
  if (S.d.pesquisa === undefined && !falhou('pesquisa')) ler('pesquisa').then((leu) => { if (leu) desenhar(); });
  const cs = concorrentes();
  if (!cs.length) return `<div class="cx-larga em-foco">${cartao(`<h2>Quem resolve hoje o mesmo problema?</h2><p>Junte até seis negócios. Cada um fica no mesmo canvas que o seu, e vê-se em que aspectos já vão mais longe, sempre com as palavras e a página que o provam.</p>${bt('Juntar um concorrente', juntarConcorrente, 'p')}`)}</div>`;
  const c = cs.find((x) => x.id === MC.quem);
  const tab = (id, nome) => `<button type="button" class="t" aria-pressed="${id === (c?.id || '')}" ${faz(() => { MC.quem = id; desenhar(); })}>${h(nome)}${MC.aLer[id] ? ' …' : ''}</button>`;
  return `<div class="cx-larga mc em-foco"><div class="fila entre"><nav class="abas" aria-label="Que negócio ver">${tab('', 'Comparar')}${cs.map((x) => tab(x.id, x.nome)).join('')}</nav>${cs.length < 6 ? bt('Juntar outro', juntarConcorrente, 's') : ''}</div>${c ? quadroDe(c) : comparacao()}</div>`;
}
