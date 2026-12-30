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
const comoSeLe = (pag) => () => abrirEcra(`Como se usa: ${pag}`, () => cartaoPrincipio(pag) + Guia.ARTEFACTOS.filter((a) => a.pag === pag).map((a) => cartao(`<h2>${h(a.nome)}</h2>${cartaoGuia(a)}`)).join('') + bt('Ver o guia inteiro', () => ir({ pag: 'Guia', tab: 'Cada artefacto' }), 's'));
/** O princípio de uma página: porque existe, o que a IA tem de fazer por causa dele, e como se vê que foi cumprido. */
const cartaoPrincipio = (nome) => { const p = Principios.PAGINAS[nome]; return p ? cartao(`<p class="m">${h(nome)}, o princípio</p><h2>${h(p.frase)}</h2><p>${h(p.porque)}</p><div class="w"><div class="r"><span><b>O que a IA tem de fazer</b><br>${h(p.ia)}</span></div><div class="r"><span><b>Vê-se que está cumprido quando</b><br>${h(p.prova)}</span></div></div>`, 'completo foco') : ''; };
/** No fim da página, e não no cimo: de onde vem o que se vê, como se usa, e o resto das opções. */
function rodape(pag, tudo = false) {
  const p = PAGINAS[S.pag];
  const nome = FONTE_DE[pag] ? pag : S.pag;
  return `<footer class="rodape">${pag === 'Hoje' ? '' : linhaFonte(nome)}<div class="elos">${Principios.PAGINAS[pag] ? elo('Como se usa esta página', comoSeLe(pag)) : ''}${!tudo && p.guiado && !p.so ? elo('Todas as opções desta página', () => { S.lin = ''; lembrarVista('tudo'); return ir({ vista: 'tudo' }); }) : ''}</div></footer>`;
}
const guiaPrincipios = () => cartao('<h2>Um princípio por página</h2><p>São curtos de propósito. Você lê-os para decidir, e a IA recebe-os em cada pedido, em cada ecrã que desenha e com cada tarefa de código. O que você acrescentar em Definições, Regras da casa, vai a seguir a estes.</p>') + Object.entries(Principios.PAGINAS).map(([n, p]) => cartao(`<h3>${h(n)}</h3><h2>${h(p.frase)}</h2><p>${h(p.porque)}</p><p class="m"><b>A IA:</b> ${h(p.ia)}</p><p class="m"><b>Está cumprido quando:</b> ${h(p.prova)}</p>`)).join('') + cartao(`<h3>Em todo o código</h3>${filas(Principios.CODIGO.map(h))}`) + cartao(`<h3>Em cada ecrã</h3>${filas(Principios.ECRA.map(h))}`);
/** O essencial, antes dos pormenores: o que se repete, quem faz o quê, e que sítio manda em cada facto. */
const guiaVoltas = () => cartao(`<h2>O trabalho anda às voltas</h2><p>Pensa-se, constrói-se, usa-se, e o que se aprende muda o que se pensava. Nada fica fechado: há uma versão em uso, e ao lado um rascunho.</p><div class="voltas">${[['Pensar', 'Quem precisa disto, o que consegue fazer, e como é o ecrã.', ['Canvas', 'Requisitos', 'Ecrãs', 'Desenho', 'Decisões']], ['Construir', 'Uma mudança de cada vez. A IA faz, você vê e junta.', ['Plano', 'Trabalho']], ['Usar', 'Pôr nas mãos das pessoas, e ver o que acontece.', ['Publicar', 'Observar']]].map(([n, t, l]) => `<div><h3>${n}</h3><p>${t}</p>${S.pid ? `<div class="fila junta">${l.map((p) => bt(p, () => ir({ pag: p }))).join('')}</div>` : `<p class="m">${l.join(', ')}</p>`}</div>`).join('')}</div>`, 'completo')
  + cartao(`<h2>Quem faz o quê</h2><div class="tabela"><table><thead><tr><th scope="col">Você</th><th scope="col">A IA</th></tr></thead><tbody>${[['Sabe do negócio, e diz o que é verdade', 'Escreve a primeira versão, e diz o que adivinhou'], ['Desenha as partes', 'Compara com o código, pergunta e critica'], ['Escolhe, e diz porquê', 'Prepara as opções, com o que cada uma custa'], ['Experimenta, e junta ou não', 'Constrói à parte, e volta para si'], ['Publica, e apaga', 'Não publica']].map((x) => `<tr><td>${x[0]}</td><td>${x[1]}</td></tr>`).join('')}</tbody></table></div>`, 'completo')
  + cartao(`<h2>Cada facto tem um só sítio que manda</h2><p>Se dois sítios disserem coisas diferentes, a plataforma avisa em Hoje, e você diz qual está certo.</p><div class="tabela"><table><tbody>${[['O que o negócio precisa', 'O canvas e as regras, na plataforma'], ['O que o sistema tem de fazer', 'Os requisitos: no repositório, quando lá estão'], ['Como é o ecrã', 'O ecrã aprovado, em yourlab/mockup/'], ['Porque se escolheu assim', 'As decisões, em yourlab/decisions/'], ['O que existe mesmo', 'O código, no ramo principal'], ['O que está no ar', 'O servidor, e o registo em Publicar']].map((x) => `<tr><th scope="row">${x[0]}</th><td>${x[1]}</td></tr>`).join('')}</tbody></table></div>`, 'completo')
  + cartao(`<h2>Quando pede uma coisa à IA</h2><p>Ela diz primeiro o que vai ler e o que pode mudar. Depois mostra o que está agora ao lado do que propõe, porquê, e de onde lhe veio a ideia. Se não estiver bem, diga porquê: tenta de outra maneira, e aprende. Quando aceita, fica escrito onde ficou e com que nome, e pode anular.</p>`, 'completo');
const guiaComecar = () => cartao('<h2>Do princípio ao fim</h2><p>São oito passos, da ideia à aplicação aberta. A IA escreve e constrói. O seu trabalho é contar bem, experimentar, e dizer o que não está como quer.</p>')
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

/** Começa a escrever, e fica-se a ver como vai. */
async function mandarPreencher({ contado, documento = '', pesquisar = false }) {
  await mandarPacote({ accao: 'comecar', contado, documento, pesquisar });
  document.getElementById('janela').close();
  rever();
}
const temPesquisa = () => api('/nova-pesquisa').then((r) => Boolean(r.ligada)).catch(() => false);
const preencher = async () => {
  if (oPacote()) return rever();
  const comPesquisa = await temPesquisa();
  const docs = [...doProjecto('documents').map((d) => [d.id, nomeDoc(d)])];
  return janela('Conte o que quer', [
    { id: 'contado', nome: 'Como falaria com um colega', tipo: 'texto', padrao: '', linhas: 9, valor: N().ideia || S.d.projecto?.description || '', obrigatorio: !docs.length, ajuda: 'Quem precisa, o que corre mal hoje, o que tem de fazer, o que nunca pode acontecer. Os números contam: quantas mesas, quantas horas, que limites.' },
    ...(docs.length ? [{ id: 'documento', nome: 'Ler também um documento', tipo: 'escolha', opcoes: [['', 'Nenhum'], ...docs] }] : []),
  ], (v) => mandarPreencher({ ...v, pesquisar: comPesquisa }), { botao: 'Começar', rascunho: `contar:${S.pid}`, texto: `A IA escreve uma primeira versão de tudo em poucos minutos.${comPesquisa ? ' Primeiro vê na internet como os outros fazem, sem dizer o seu nome nem o do cliente.' : ''} Nada entra sem o seu sim.` });
};
/** As palavras de quem pediu: guardadas, e lidas pela IA em todos os passos. */
const verIdeia = () => janela('O que contou', [{ id: 'texto', nome: 'A IA lê isto em cada passo, e em cada peça', tipo: 'texto', linhas: 10, padrao: '', valor: N().ideia, obrigatorio: true }], (v) => mudar('ideia_guardar', v), { texto: 'Se mudar alguma coisa aqui, vale para as peças que ainda não começaram.' });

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
  return `<p role="status"><b>${p.passo === 'pesquisa' ? 'A IA está a ver como os outros fazem.' : `A IA está a escrever: ${h(nomePasso(p.passo).toLowerCase())}.`}</b> Passo ${n + 1} de ${Pacote.PASSOS.length}. Demora poucos minutos. Pode fechar a página: ela continua.</p><progress max="${Pacote.PASSOS.length}" value="${n}" aria-label="Andamento"></progress>`;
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
  const mal = S.naoEntrou?.[i.id] || Pacote.atencao(i) || f?.texto;
  // O que está por preencher e não faz falta fica fechado: menos caixas para ler.
  const principal = ([k], n) => n === 0 || f?.campo === k || ['faz', 'frase', 'guarda', 'passos', 'sinal'].includes(k);
  const campo = ([k, nome, tipo]) => {
    if (i.passo === 'desenho' && k === 'papel' && i.dados.tipo === 'pessoa') return '';
    if (i.passo === 'dados' && k === 'prazo' && !i.dados.pessoal) return '';
    const cls = f?.campo === k ? 'campo falta-aqui' : 'campo';
    if (Array.isArray(tipo)) return `<label class="${cls}">${h(nome)}<select id="${idCampo(i, k)}">${tipo.map(([v, n]) => `<option value="${h(v)}" ${v === (i.dados[k] || '') ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></label>`;
    const v = valorCampo(i.dados[k]);
    const sozinho = passo.campos.length === 1 && titulo;
    return `<label class="${cls}">${sozinho ? `<span class="so-leitor">${h(nome)}</span>` : h(nome)}<textarea id="${idCampo(i, k)}" rows="${Math.max(1, Math.min(8, Math.max(v.split('\n').length, Math.ceil(v.length / 90))))}">${h(v)}</textarea></label>`;
  };
  return `<section class="b item ${f?.dura || S.naoEntrou?.[i.id] ? 'laranja' : ''}" id="item-${h(i.id)}">${titulo ? `<h3>${h(titulo)}</h3>` : ''}${mal ? `<p class="falta-dizer">${h(mal)}</p>` : ''}${passo.campos.filter(principal).map(campo).join('')}${passo.campos.every(principal) ? '' : `<details class="dentro1"><summary>Os pormenores</summary>${passo.campos.filter((c) => !principal(c)).map(campo).join('')}</details>`}
<p class="m">${[i.porque && !i.fora && `<b>Vem de:</b> ${h(i.porque)}`, i.confirmar && `<b>Para confirmar, pergunte:</b> ${h(i.confirmar)}`].filter(Boolean).join('<br>')}</p>
<div class="fila">${bt('Está certo', () => aceitarItens([i]), 's')}${bt('Tirar', tirarItem(i), 's')}${i.confirmar || f?.dura ? bt('Perguntar a quem sabe', () => janela('Guardar a pergunta', [{ id: 'question', nome: 'A pergunta', tipo: 'texto', linhas: 2, valor: i.confirmar || titulo || f.texto, obrigatorio: true }], (v) => pedir(`${P()}/questions`, { method: 'POST', body: { question: v.question, context: `Da revisão, ${nomePasso(i.passo)}`, status: 'open' } }, 'Guardada em Canvas, Perguntas.', 'projecto')), 's') : ''}</div></section>`;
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
/** O que está escrito nas caixas passa para os itens, antes de a página se voltar a desenhar. */
const guardarEscrito = () => { for (const i of porVer()) if (document.getElementById(`item-${i.id}`)) i.dados = Pacote.juntar(i, lido(i)); };
const tituloCurto = (i) => { const [k] = Pacote.passo(i.passo).campos[0]; return tituloItem(i) || valorCampo(i.dados[k]); };
/** O sim a tudo: entra, o canvas fica em uso, o desenho com a primeira versão, e segue-se logo para as peças. */
async function aceitarTudo() {
  guardarEscrito();
  const semResposta = porVer().filter((i) => i.passo === 'pontos' && Pacote.falta(i)?.dura);
  if (semResposta.length) await mandarPacote({ accao: 'tirar', ids: semResposta.map((i) => i.id) });
  for (const i of porVer('dados')) if (i.dados.pessoal && !String(i.dados.prazo || '').trim()) i.dados.prazo = 'por definir';
  const l = porVer();
  if (l.length) {
    const r = await mandarPacote({ accao: 'aceitar', itens: l.map((i) => ({ id: i.id, dados: Object.fromEntries(Pacote.passo(i.passo).campos.map(([k]) => [k, i.dados[k]])) })) });
    S.naoEntrou = Object.fromEntries(lista(r.falhou).map((f) => [f.id, f.porque]));
    if (porVer().length) { esquecer('projecto', 'historico'); await carregar(); return avisar(`${conta(porVer().length, 'coisa não entrou', 'coisas não entraram')}. Diga o que falta, ou tire-as: ${lista(r.falhou)[0]?.porque || ''}`, null, true); }
  }
  await mandarPacote({ accao: 'fechar' });
  S.pct = '';
  esquecer('projecto', 'tarefas', 'historico', 'requisitos');
  await ler('projecto', 'tarefas');
  return proporPecas();
}
function rever(passo = '') {
  S.pct = passo;
  seguirPacote();
  abrirEcra('O que a IA escreveu', () => {
    const p = oPacote();
    if (!p) return cartao(`<p>Já não há nada por ler.</p>${bt('Contar o que quero', preencher, 'p')}`);
    const com = [...Pacote.PASSOS, ...Pacote.DE_ANTES].filter((x) => (x.id === 'pesquisa' ? lista(N().factos).length : p.itens.some((i) => i.passo === x.id && i.estado !== 'fora') || p.feitos[x.id]?.erro));
    if (p.estado === 'a_fazer' && !pacoteParou()) {
      return cartao(`<h2>A IA está a escrever o seu projecto</h2>${andamento(p)}${com.length ? filas(com.map((x) => `${h(x.nome)}: ${x.id === 'pesquisa' ? conta(N().factos.length, 'coisa lida', 'coisas lidas') : conta(p.itens.filter((i) => i.passo === x.id).length, 'frase', 'frases')}`)) : ''}<p class="m">A seguir mostra-lhe só o que adivinhou ou acrescentou. O resto vem das suas palavras, e pode lê-lo se quiser.</p>`, 'foco');
    }
    const parou1 = pacoteParou() ? cartao(`<h2>Parou a meio</h2><p>${h(p.erro || 'A IA deixou de responder.')} O que já estava escrito está guardado.</p>${bt('Continuar de onde ficou', async () => { await mandarPacote({ accao: 'continuar' }); seguirPacote(); desenhar(); }, 'p')}`, 'laranja') : '';
    const falhas1 = pacoteParou() ? [] : com.filter((x) => p.feitos[x.id]?.erro);
    // O modelo de negócio é quase todo palpite, e não muda o que se constrói: lê-se em baixo, com o resto.
    const doModelo = new Set(lista(N().perguntas?.modelo).map((q) => q.id));
    const atencao = porVer().filter((i) => S.naoEntrou?.[i.id] || (Pacote.atencao(i) && !(i.passo === 'canvas' && doModelo.has(i.dados.id))));
    const quietas = (id) => p.itens.filter((i) => i.passo === id && i.estado !== 'fora' && !atencao.includes(i));
    const abrirGrupo = (id) => { guardarEscrito(); S.pct = S.pct === id ? '' : id; desenhar(); };
    if (S.pct === 'desenho') setTimeout(previaPacote, 0);
    const grupo = (x) => {
      const aberto = S.pct === x.id;
      const l = x.id === 'pesquisa' ? [] : quietas(x.id);
      if (x.id !== 'pesquisa' && !l.length) return '';
      const g = x.guia && Guia.de(x.guia);
      const dentro = !aberto ? '' : x.id === 'pesquisa'
        ? `<p class="m">É como os outros fazem: não é deste negócio. Cada frase tem a página de onde vem.</p>${linhas(N().factos.map((y, k) => ({ id: `ft${k}`, nome: y.facto, desc: '', corpo: () => y.fontes.map((z) => `<p><a href="${h(z.url)}" target="_blank" rel="noopener noreferrer">${h(z.titulo)}</a>${z.data ? `<span class="m">, ${h(quando(z.data) || z.data)}</span>` : ''}</p>`).join(''), accoes: [] })))}`
        : `${g ? `<p class="m">${h(g.oque)} Pergunte: ${h(g.pergunta)}</p>` : ''}${x.id === 'desenho' ? '<div id="previa" class="previa"></div>' : ''}<div class="itens-rever">${l.map(cartaoItem).join('')}</div>`;
      const primeiras = x.id === 'pesquisa' ? conta(N().factos.length, 'coisa lida', 'coisas lidas') : l.slice(0, 2).map((i) => curto(tituloCurto(i), 60)).join('; ');
      return `<div class="linha"><button type="button" class="r" aria-expanded="${aberto}" ${faz(() => abrirGrupo(x.id))}><span><b>${h(x.nome)}</b>${aberto ? '' : `<br><span class="m">${h(primeiras)}</span>`}</span><span class="fim"><span class="m">${x.id === 'pesquisa' ? '' : `${l.length} `}${aberto ? 'Fechar' : 'Ler'}</span></span></button>${dentro ? `<div class="grupo-rever">${dentro}</div>` : ''}</div>`;
    };
    const total = porVer().length;
    return parou1
      + (atencao.length ? cartao(`<h2>${conta(atencao.length, 'coisa para ler', 'coisas para ler')} com atenção</h2><p>É o que a IA adivinhou, ou acrescentou por conta dela. Mude a frase na caixa, ou tire. O que estiver bem, deixe estar.</p>`, 'foco') + `<div class="itens-rever">${atencao.map(cartaoItem).join('')}</div>`
        : cartao('<h2>A IA não adivinhou nada de importante</h2><p>Tudo o que escreveu vem do que contou.</p>', 'verde'))
      + (falhas1.length ? cartao(`<h3>${falhas1.map((x) => h(x.nome)).join(', ')}: esta parte não saiu</h3><p>${h(p.feitos[falhas1[0].id].erro)}</p>${bt('Tentar outra vez', async () => { guardarEscrito(); await mandarPacote({ accao: 'continuar' }); seguirPacote(); desenhar(); }, 's')}`, 'laranja') : '')
      + (p.duvidas.length ? cartao(`<h3>O que a IA não conseguiu saber</h3>${filas(p.duvidas.map(h))}<p class="m">Não impede de começar. Se souber a resposta, escreva-a em «O que contou».</p>${bt('Acrescentar ao que contei', verIdeia, 's')}`) : '')
      + cartao(`<h3>O resto vem do que contou</h3><p class="m">Não precisa de ler tudo. Abra só o que lhe interessar.</p><div class="w">${com.map(grupo).join('')}</div>`, 'junto')
      + cartao(`<h2>Está bem assim?</h2><p>${total ? `Entram ${total} no projecto, e a IA corta-o logo em peças para construir.` : 'Já está tudo no projecto. Falta cortá-lo em peças para construir.'} Pode mudar qualquer frase depois.</p><div class="fila">${bt('Está bem, continuar', aceitarTudo, 'p')}${bt('Contar outra vez, e deitar isto fora', () => confirmar('Deitar fora o que a IA escreveu?', 'O que já aceitou fica. O que contou também fica, para o mudar.', async () => { await mandarPacote({ accao: 'largar' }); setTimeout(() => correr(preencher), 0); }, 'Deitar fora'), 's')}</div>`, 'verde');
  });
}

/** Em Hoje: por onde começar num projecto novo, ou como vai o que a IA está a escrever. */
const porComecar = () => !S.sub && !oPacote() && !Object.values(respostas()).some((r) => r?.texto) && !N().blocos.length && !requisitos().length;
function cartaoPreencher() {
  if (S.sub || oPacote() || porComecar()) return '';
  return cartao(`<h3>A IA pode preencher o que falta</h3><p>Lê o que já escreveu, e faz um rascunho só do que ainda está vazio.</p><div class="fila">${bt('Preencher o que falta', preencher, 's')}</div>`, 'junto');
}
