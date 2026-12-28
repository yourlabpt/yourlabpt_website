/**
 * Nova plataforma, o guia e «Preencher o projecto»: a IA pesquisa, lê o guia e escreve uma
 * primeira versão de tudo; a pessoa lê, muda uma frase ali mesmo, e diz o que está certo. Nada
 * entra no projecto sem isso. As regras do que falta estão em pacote-campos.js, o resto no
 * servidor (lib/nova-pacote.js). O guia é um só, para as pessoas e para a IA (guia.js).
 */
/* eslint-disable no-unused-vars, no-undef */

// ---- o guia ----------------------------------------------------------------------------
const cartaoGuia = (a) => `<div class="guia"><p><b>O que é.</b> ${h(a.oque)}</p><p><b>Porque existe.</b> ${h(a.porque)}</p><p><b>Como se lê.</b> ${h(a.ler)}</p><p><b>Como se faz.</b> ${h(a.fazer)}</p><div class="bem-mal"><p class="bem"><b>Assim</b>${h(a.bom)}</p><p class="mal"><b>Assim não</b>${h(a.mau)}</p></div><p><b>Ao rever, pergunte:</b> ${h(a.pergunta)}</p><p class="m">Quem o usa a seguir: ${h(a.depois)}.</p></div>`;
const abrirArtefacto = (a) => ir({ pai: '', sel: '', lente: S.lente, ...a.ir }).then(() => (a.ir.tab ? ir({ tab: a.ir.tab }) : null));
/** As partes de uma página, explicadas: abre-se em «Como se lê» no cimo de cada uma. */
const comoSeLe = (pag) => () => abrirEcra(`Como se lê: ${pag}`, () => Guia.ARTEFACTOS.filter((a) => a.pag === pag).map((a) => cartao(`<h2>${h(a.nome)}</h2>${cartaoGuia(a)}`)).join('') + bt('Ver o guia inteiro', () => ir({ pag: 'Guia', tab: 'Cada artefacto' }), 's'));
const eloGuia = (pag) => (Guia.ARTEFACTOS.some((a) => a.pag === pag) && pag !== 'Hoje' ? ` ${elo('Como se lê', comoSeLe(pag))}` : '');
const guiaComecar = () => cartao('<h2>Do princípio ao fim</h2><p>São oito passos. Pode voltar atrás em qualquer um: quando uma página muda, a plataforma diz-lhe que outras deve rever.</p>')
  + Guia.PASSOS.map((p, i) => cartao(`<div class="passo-guia"><span class="num">${i + 1}</span><div><h3>${h(p.nome)}</h3><p>${h(p.texto)}</p>${S.pid ? bt(p.botao, () => (p.accao === 'preencher' ? preencher() : p.accao === 'rever' ? (oPacote() ? rever() : preencher()) : ir(p.ir)), 's') : ''}</div></div>`)).join('');
const guiaArtefactos = () => cartao(`<p>Tudo o que a plataforma guarda, pela ordem em que faz falta. A IA lê este mesmo guia antes de escrever.</p><div class="fila junta">${bt('Descarregar o guia', () => guardarNoAparelho('Guia da plataforma.md', Guia.markdown()))}</div>`)
  + Guia.GRUPOS.map((g) => cartao(`<h2>${h(g)}</h2>${linhas(Guia.ARTEFACTOS.filter((a) => a.grupo === g).map((a) => ({ id: `g:${a.id}`, nome: a.nome, desc: a.oque, corpo: () => cartaoGuia(a), accoes: S.pid || a.pag === 'Definições' ? [ac(`Ir a ${a.pag}`, () => abrirArtefacto(a))] : [] })))}`)).join('');

// ---- preencher o projecto --------------------------------------------------------------
const oPacote = () => N().pacote || null;
const porVer = (passo) => lista(oPacote()?.itens).filter((i) => i.estado === 'novo' && (!passo || i.passo === passo));
const nomePasso = (id) => Pacote.passo(id)?.nome || '';
/** Há mais de oito minutos sem um passo novo: o servidor reiniciou, ou a IA não respondeu. */
const pacoteParou = () => { const p = oPacote(); return p?.estado === 'parado' || (p?.estado === 'a_fazer' && Date.now() - Date.parse(p.mexeu) > 8 * 60000); };
const mandarPacote = async (corpo) => { const r = await api(`${Q()}/nova/pacote`, { method: 'POST', body: corpo }); S.d.nova = r.nova; return r; };
const falhados = () => Object.entries(oPacote()?.feitos || {}).filter(([, v]) => v.erro).map(([k]) => k);

const preencher = async () => {
  if (oPacote() && porVer().length) return rever();
  const { ligada: comPesquisa } = await api('/nova-pesquisa').catch(() => ({}));
  const docs = [...doProjecto('documents').map((d) => [d.id, nomeDoc(d)])];
  return janela('Preencher o projecto com a IA', [
    { id: 'contado', nome: 'Conte o que sabe', tipo: 'texto', padrao: '', linhas: 9, valor: oPacote()?.contado || S.d.projecto?.description || '', ajuda: 'Como falaria com um colega: quem precisa, o que corre mal hoje, como faz agora, o que nunca pode acontecer. Pode colar uma conversa inteira.' },
    ...(docs.length ? [{ id: 'documento', nome: 'Ler também um documento', tipo: 'escolha', opcoes: [['', 'Nenhum'], ...docs] }] : []),
    ...(comPesquisa ? [{ id: 'pesquisar', nome: 'Pesquisar na internet primeiro?', tipo: 'escolha', opcoes: [['sim', 'Sim: ver o que já existe, preços e a lei'], ['', 'Não: só com o que contei']], ajuda: 'As perguntas saem sem o nome do projecto nem do cliente.' }] : []),
  ], async (v) => {
    await mandarPacote({ accao: 'comecar', contado: v.contado, documento: v.documento || '', pesquisar: v.pesquisar === 'sim' });
    document.getElementById('janela').close();
    rever();
  }, { botao: 'Começar', texto: `Demora alguns minutos. Escreve um rascunho do canvas, das regras, dos requisitos, do desenho, dos dados, das decisões e das primeiras tarefas. Nada entra sem o seu sim.${comPesquisa ? '' : ' A pesquisa na internet não está ligada: um administrador liga-a em Definições, Plataforma.'}` });
};

/** Enquanto a IA escreve, a página pergunta como vai. O que a pessoa está a escrever não se perde. */
let relogioPacote = null;
function seguirPacote() {
  clearTimeout(relogioPacote);
  if (oPacote()?.estado !== 'a_fazer' || pacoteParou()) return;
  const pid = S.pid;
  relogioPacote = setTimeout(async () => {
    if (S.pid !== pid) return;
    const r = await api(`${Q()}/nova`).catch(() => null);
    if (S.pid !== pid) return;
    const antes = `${oPacote()?.passo}${lista(oPacote()?.itens).length}${oPacote()?.estado}`;
    const nova = r?.nova || r;
    if (nova?.pacote && nova.rev >= N().rev) S.d.nova = nova;
    if (`${oPacote()?.passo}${lista(oPacote()?.itens).length}${oPacote()?.estado}` !== antes && !document.getElementById('janela').open) desenhar();
    seguirPacote();
  }, 3500);
}
const andamento = (p) => {
  const n = Math.max(0, Pacote.PASSOS.findIndex((x) => x.id === p.passo));
  return `<p role="status"><b>A IA está a escrever: ${h(nomePasso(p.passo).toLowerCase())}.</b> Passo ${n + 1} de ${Pacote.PASSOS.length}. Pode ir revendo o que já está, ou fechar a página: ela continua.</p><progress max="${Pacote.PASSOS.length}" value="${n}" aria-label="Andamento"></progress>`;
};

const tituloItem = (i) => (i.passo === 'canvas' ? [...lista(N().perguntas?.projecto), ...lista(N().perguntas?.modelo)].find((q) => q.id === i.dados.id)?.pergunta : i.passo === 'pontos' ? Pacote.PONTOS[i.dados.id] : '') || '';
const idCampo = (i, k) => `pc-${i.id}-${k}`;
/** O que está escrito agora nos campos deste item, na página. */
const lido = (i) => Object.fromEntries(Pacote.passo(i.passo).campos.map(([k]) => [k, document.getElementById(idCampo(i, k))?.value]).filter(([, v]) => v !== undefined));
const valorCampo = (v) => (Array.isArray(v) ? v.join('\n') : String(v ?? ''));

async function aceitarItens(l) {
  const r = await mandarPacote({ accao: 'aceitar', itens: l.map((i) => ({ id: i.id, dados: lido(i) })) });
  esquecer('projecto', 'tarefas', 'historico');
  S.naoEntrou = Object.fromEntries(lista(r.falhou).map((f) => [f.id, f.porque]));
  await carregar();
  if (lista(r.falhou).length) { avisar(`${r.aviso ? `${r.aviso} ` : ''}${conta(r.falhou.length, 'ficou à espera', 'ficaram à espera')}: ${r.falhou[0].porque}`, null, !r.aviso); document.getElementById(`item-${r.falhou[0].id}`)?.scrollIntoView({ block: 'center' }); } else if (r.aviso) avisar(r.aviso);
}
const tirarItem = (i) => async () => {
  await mandarPacote({ accao: 'tirar', ids: [i.id] });
  desenhar();
  avisar('Tirado. Não entra no projecto.', i.run ? ['Dizer porquê', () => janela('O que estava mal?', [{ id: 'motivo', nome: 'Numa frase', tipo: 'texto', linhas: 2, padrao: '', obrigatorio: true }], async (v) => { respostaIA({ runId: i.run }, false, v); avisar('Fica guardado, para a IA fazer melhor da próxima vez.'); }, { texto: 'É com isto que os métodos da IA melhoram.' })] : null);
};
function cartaoItem(i) {
  const passo = Pacote.passo(i.passo);
  const titulo = tituloItem(i);
  if (i.estado === 'certo') return `<section class="b item feito" id="item-${h(i.id)}"><p>${estado('Juntado')} ${titulo ? `<b>${h(titulo)}</b> ` : ''}${h(curto(valorCampo(i.dados[passo.campos[0][0]]), 200))}</p></section>`;
  const f = Pacote.falta(i);
  const mal = S.naoEntrou?.[i.id] || f?.texto;
  const campo = ([k, nome, tipo]) => {
    if (i.passo === 'desenho' && k === 'papel' && i.dados.tipo === 'pessoa') return '';
    if (i.passo === 'dados' && k === 'prazo' && !i.dados.pessoal) return '';
    const cls = f?.campo === k ? 'campo falta-aqui' : 'campo';
    if (Array.isArray(tipo)) return `<label class="${cls}">${h(nome)}<select id="${idCampo(i, k)}">${tipo.map(([v, n]) => `<option value="${h(v)}" ${v === (i.dados[k] || '') ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></label>`;
    const v = valorCampo(i.dados[k]);
    const sozinho = passo.campos.length === 1 && titulo;
    return `<label class="${cls}">${sozinho ? `<span class="so-leitor">${h(nome)}</span>` : h(nome)}<textarea id="${idCampo(i, k)}" rows="${Math.max(1, Math.min(8, Math.max(v.split('\n').length, Math.ceil(v.length / 90))))}">${h(v)}</textarea></label>`;
  };
  return `<section class="b item ${f?.dura || S.naoEntrou?.[i.id] ? 'laranja' : ''}" id="item-${h(i.id)}">${titulo ? `<h3>${h(titulo)}</h3>` : ''}${mal ? `<p class="falta-dizer">${h(mal)}</p>` : ''}${passo.campos.map(campo).join('')}
<p class="m">${[i.porque && `<b>Vem de:</b> ${h(i.porque)}`, i.assumi && `<b>A IA assumiu:</b> ${h(i.assumi)}`, i.confirmar && `<b>Para confirmar, pergunte:</b> ${h(i.confirmar)}`].filter(Boolean).join('<br>')}</p>
<div class="fila">${bt('Está certo', () => aceitarItens([i]), 'p')}${bt('Tirar', tirarItem(i), 's')}${i.confirmar || f?.dura ? bt('Perguntar a quem sabe', () => janela('Guardar a pergunta', [{ id: 'question', nome: 'A pergunta', tipo: 'texto', linhas: 2, valor: i.confirmar || titulo || f.texto, obrigatorio: true }], (v) => pedir(`${P()}/questions`, { method: 'POST', body: { question: v.question, context: `Da revisão, ${nomePasso(i.passo)}`, status: 'open' } }, 'Guardada em Canvas, Perguntas.', 'projecto')), 's') : ''}</div></section>`;
}
/** O desenho inteiro que a IA propõe, só para ler: em baixo, cada bloco com as suas frases. */
function previaPacote() {
  const casa = document.getElementById('previa');
  if (!casa) return;
  correr(async () => {
    await comQuadro();
    if (!casa.isConnected) return;
    const l = lista(oPacote()?.itens).filter((i) => i.passo === 'desenho' && i.estado === 'novo');
    const real = (id) => { const i = lista(oPacote().itens).find((x) => x.dados.chave === id); return i?.estado === 'certo' ? i.feito : id; };
    const p = { pai: '', blocos: l.map((i) => i.dados), ligacoes: lista(oPacote().ligacoes).map((x) => ({ ...x, de: real(x.de), para: real(x.para) })) };
    window.DiagramCanvas.mount(casa, { key: `pacote-${Date.now()}`, text: JSON.stringify(C4.paraQuadro(comProposta(p), { pai: '', lente: 'apps', nome: 'As partes do sistema' })), editable: false, tall: true, level: 2 });
  });
}
function rever(passo = '') {
  if (passo) S.pct = passo;
  seguirPacote();
  abrirEcra('Rever o que a IA preparou', () => {
    const p = oPacote();
    if (!p) return cartao(`<p>Não há nada por rever.</p>${bt('Preencher o projecto com a IA', preencher, 'p')}`);
    const com = Pacote.PASSOS.filter((x) => (x.id === 'pesquisa' ? lista(N().factos).length : p.itens.some((i) => i.passo === x.id) || p.feitos[x.id]?.erro));
    const faltam = porVer().length;
    const agora = com.find((x) => x.id === S.pct) || com.find((x) => porVer(x.id).length) || com[0];
    const total = p.itens.length;
    const topo = cartao(`${p.estado === 'a_fazer' && !pacoteParou() ? andamento(p) : pacoteParou() ? `<p class="av"><b>Parou a meio.</b> ${h(p.erro || 'A IA deixou de responder.')}</p>${bt('Continuar de onde ficou', async () => { await mandarPacote({ accao: 'continuar' }); seguirPacote(); desenhar(); }, 'p')}` : faltam ? `<p><b>Leu ${total - faltam} de ${total}.</b> Se a frase estiver certa, diga que sim. Se faltar uma palavra, mude-a na caixa. O que ficar por dizer continua marcado.</p>` : ''}${com.length ? `<nav class="abas" aria-label="O que rever">${com.map((x) => { const n = porVer(x.id).length; return `<button type="button" class="t" aria-pressed="${x === agora}" ${faz(() => { S.pct = x.id; S.naoEntrou = {}; desenhar(); window.scrollTo(0, 0); })}>${h(x.nome)}${x.id === 'pesquisa' ? '' : n ? ` <small>${n}</small>` : ' <small class="ok">visto</small>'}</button>`; }).join('')}</nav>` : ''}`);
    const fim = !faltam && p.estado === 'pronto' ? cartao(`<h2>Acabou a revisão</h2><p>${conta(p.itens.filter((i) => i.estado === 'certo').length, 'coisa entrou', 'coisas entraram')} no projecto. O que ainda é palpite confirma-se com quem sabe.</p><div class="fila">${canvasDe('').rascunho ? bt('Pôr o canvas em uso', async () => { await mudar('canvas_usar', { sub: '', motivo: 'Primeira versão, revista' }); }, 's') : ''}${bt('Fechar a revisão', async () => { const r = await mandarPacote({ accao: 'fechar' }); await ir({ pag: 'Hoje' }); avisar(r.aviso); }, 'p')}</div>`, 'verde') : '';
    if (!agora) return topo + fim;
    const passo1 = agora.id;
    const g = agora.guia && Guia.de(agora.guia);
    const dica1 = g ? cartao(`<h2>${h(agora.nome)}</h2><p>${h(g.oque)}</p><p><b>Em cada um, pergunte:</b> ${h(g.pergunta)}</p>${elo('Como se lê e como se faz', () => { const volta = S.ecra; abrirEcra(g.nome, () => cartao(cartaoGuia(g)) + bt('Voltar à revisão', () => { S.ecra = volta; desenhar(); }, 'p')); })}`, 'ouro') : '';
    const f = p.feitos[passo1] || {};
    const aviso1 = f.erro ? cartao(`<h3>Esta parte não saiu</h3><p>${h(f.erro)}</p>${p.estado === 'a_fazer' ? '' : bt('Tentar outra vez', async () => { await mandarPacote({ accao: 'continuar' }); seguirPacote(); desenhar(); }, 's')}`, 'laranja') : f.nota ? cartao(`<p><b>Ainda por acertar:</b> ${h(f.nota)}</p>`, 'laranja') : '';
    if (passo1 === 'pesquisa') return topo + fim + cartao(`<h2>O que se leu na internet</h2><p>Cada frase tem a página de onde vem. É como os outros fazem: não é deste negócio. Abra a página antes de decidir por causa dela.</p>${linhas(N().factos.map((x, k) => ({ id: `ft${k}`, nome: x.facto, desc: '', corpo: () => x.fontes.map((y) => `<p><a href="${h(y.url)}" target="_blank" rel="noopener noreferrer">${h(y.titulo)}</a>${y.data ? `<span class="m">, ${h(quando(y.data) || y.data)}</span>` : ''}</p>`).join(''), accoes: [] })))}`) + aviso1 + `<div class="fila">${seguinte(com, agora)}</div>`;
    if (passo1 === 'desenho') setTimeout(previaPacote, 0);
    const l = p.itens.filter((i) => i.passo === passo1 && i.estado !== 'fora');
    const novos = porVer(passo1);
    // O que a pessoa tem mesmo de dizer vem primeiro.
    const ordem = [...l].sort((a, b) => Number(a.estado === 'certo') - Number(b.estado === 'certo') || Number(Boolean(Pacote.falta(b)?.dura)) - Number(Boolean(Pacote.falta(a)?.dura)));
    return topo + fim + dica1 + aviso1
      + (passo1 === 'desenho' ? cartao(`<h3>O desenho inteiro</h3><p class="m">Uma seta quer dizer «precisa de». As linhas entram sozinhas, quando os dois blocos estiverem certos.</p><div id="previa" class="previa"></div>${p.duvidas.length ? `<h3>Antes de construir, falta saber</h3>${linhas(p.duvidas.map((d, k) => ({ id: `pd${k}`, nome: d, accoes: [ac('Guardar em Perguntas', () => pedir(`${P()}/questions`, { method: 'POST', body: { question: d, context: 'Do desenho proposto pela IA', status: 'open' } }, 'Guardada em Perguntas.', 'projecto'))] })))}` : ''}`) : '')
      + `<div class="itens-rever">${ordem.map(cartaoItem).join('')}</div>`
      + `<div class="fila rodape-rever">${novos.length > 1 ? bt(`Está tudo certo nesta página (${novos.length})`, () => aceitarItens(novos), 'p') : ''}${seguinte(com, agora)}</div>`;
  });
}
const seguinte = (com, agora) => { const x = com[com.indexOf(agora) + 1]; return x ? bt(`Seguinte: ${x.nome}`, () => { S.pct = x.id; S.naoEntrou = {}; desenhar(); window.scrollTo(0, 0); }, 's') : ''; };

/** Em Hoje: por onde começar num projecto novo, ou como vai o que a IA está a escrever. */
const porComecar = () => !S.sub && !oPacote() && !Object.values(respostas()).some((r) => r?.texto) && !N().blocos.length && !requisitos().length;
function cartaoPreencher() {
  if (S.sub) return '';
  const p = oPacote();
  if (p) {
    seguirPacote();
    const n = porVer().length;
    return cartao(`<h2>${p.estado === 'a_fazer' && !pacoteParou() ? 'A IA está a preencher o projecto' : n ? `${conta(n, 'coisa', 'coisas')} da IA por rever` : 'A revisão está feita'}</h2>${p.estado === 'a_fazer' && !pacoteParou() ? andamento(p) : pacoteParou() ? `<p class="av">Parou a meio. ${h(p.erro)}</p>` : `<p>${n ? 'Leia cada frase, mude o que estiver errado, e diga o que está certo. Só entra o que confirmar.' : 'Pode fechá-la.'}</p>`}${bt(n ? 'Continuar a revisão' : 'Abrir', () => rever(), 'p')}`, 'ouro');
  }
  const comecado = !porComecar();
  return cartao(`<h3>${comecado ? 'A IA pode preencher o que falta' : 'Comece por contar o que sabe'}</h3><p>${comecado ? 'Pesquisa, lê o que já escreveu, e faz um rascunho só do que ainda está vazio.' : 'A IA pesquisa, lê o guia e escreve uma primeira versão de tudo. Você lê, corrige as frases, e diz o que está certo.'}</p><div class="fila">${bt('Preencher o projecto com a IA', preencher, comecado ? 's' : 'p')}${comecado ? '' : bt('Responder eu, pergunta a pergunta', () => ir({ pag: 'Canvas', vista: 'guiado' }), 's') + bt('Ler primeiro o guia', () => ir({ pag: 'Guia' }), 's')}</div>`, comecado ? 'junto' : 'ouro');
}
