/**
 * Nova plataforma, pedir ao Claude a partir do que está desenhado: uma sequência inteira, um pedido
 * por módulo, e os documentos que faltam ao projecto. Nenhuma IA escreve estes pedidos: saem do
 * desenho (sequencia.js) e da lista do que falta (lib/nova-documentos.js), e lêem-se antes de seguir.
 */
/* eslint-disable no-unused-vars, no-undef */
const DOC_ESTADO = { falta: 'Falta', incompleto: 'Incompleto', certo: 'Está escrito' };
const docsPorFazer = () => lista(N().documentos).filter((d) => d.estado !== 'certo');
/** Os documentos que o código deixou para trás, uma vez cada um. */
const docsVelhos = () => { const v = new Map(); for (const x of lista(S.d.deriva?.stale)) if (!v.has(x.artefact)) v.set(x.artefact, { ficheiro: x.artefact, titulo: x.title || nomeFicheiro(x.artefact), pasta: x.folder || '' }); return [...v.values()]; };

/** `id`: a sequência, ou vazio para pedir só documentos. */
async function pedirDaSequencia(id) {
  await largarSequencia();
  await ler('tarefas', ...(ligada() ? ['pasta'] : []));
  // `mudados`: os pedidos a que uma pessoa mexeu. `fora`: os que tirou. As duas coisas são de cada modo.
  const e = { id, modo: id ? 'tudo' : 'docs', mudados: {}, fora: new Set(), docs: new Set(id ? [] : docsPorFazer().map((d) => d.id)), velhos: false, escrever: true, feitos: null, aFazer: false };
  if (!id) e.velhos = docsVelhos().length > 0;
  const seq = () => sequenciaDe(id);
  const doSeq = () => (e.modo === 'docs' || !seq() ? [] : SQ.pedidos(seq().desenho, { titulo: seq().titulo, modo: e.modo, ficheiros: Object.fromEntries(N().blocos.map((b) => [b.id, b.ficheiros])) }).map((p, i) => ({ ...p, ...(e.mudados[`${e.modo}${i}`] || {}), k: `${e.modo}${i}` })));
  const ficam = () => { const l = doSeq().filter((p) => !e.fora.has(p.k)); return l.map(({ k, parte, ...p }) => p); };
  // Os documentos juntam-se em pedidos no servidor: um por grupo, e um para os que ficaram para trás.
  const nDocs = () => new Set(docsPorFazer().filter((d) => escolhidos().includes(d.id)).map((d) => d.grupo)).size + (e.velhos && docsVelhos().length ? 1 : 0);
  const escolhidos = () => [...e.docs].filter((d) => !(d === 'sequencias' && e.escrever && ficam().length));
  const criar = (comecar) => async () => {
    if (e.aFazer) return;
    const pecas = ficam();
    if (!pecas.length && !nDocs()) throw new Error('Escolha pelo menos um pedido, ou um documento.');
    e.aFazer = true;
    try {
      if (pecas.length && ligada() && e.escrever && noRepositorio(seq()).estado !== 'igual') await escreverSequencia(id);
      const r = await api(`${Q()}/nova/pecas`, { method: 'POST', body: { accao: 'pedidos', ...(pecas.length ? { sequencia: id, pecas } : {}), documentos: escolhidos(), velhos: e.velhos ? docsVelhos() : [] } });
      S.d.nova = r.nova;
      esquecer('tarefas', 'projecto');
      S.ecra = null;
      await ir({ pag: 'Trabalho', vista: 'guiado', tarefa: '' });
      avisar(r.aviso);
      if (comecar) await comecarConstrucao(r.ids);
    } finally { e.aFazer = false; }
  };
  const mudarPedido = (p) => janela(curto(p.titulo, 70), [
    { id: 'titulo', nome: 'Título', valor: p.titulo, obrigatorio: true },
    { id: 'faz', nome: 'O que tem de fazer', tipo: 'texto', linhas: 12, valor: p.faz, obrigatorio: true },
    { id: 'pronto', nome: 'Está pronto quando', tipo: 'texto', linhas: 6, valor: p.pronto.join('\n'), ajuda: 'Um por linha. O Claude prova cada um.' },
  ], (v) => { e.mudados[p.k] = { titulo: v.titulo, faz: v.faz, pronto: v.pronto.split('\n').map((x) => x.trim()).filter(Boolean) }; desenhar(); });
  const marcar = (d) => () => { if (e.docs.has(d.id)) e.docs.delete(d.id); else e.docs.add(d.id); desenhar(); };
  abrirEcra(id ? `Pedir ao Claude: ${seq().titulo}` : 'Pedir os documentos que faltam', () => {
    if (id && !seq()) return cartao('<p>Esta sequência já não existe.</p>');
    const l = doSeq();
    const grave = id && SQ.faltas(seq().desenho).find((x) => x.grave);
    const porAprovar = id && e.modo !== 'docs' && seq().estado !== 'aprovada';
    const dif = id && confrontoDe(seq().desenho, seq().dispensadas);
    const nDif = dif ? dif.semBloco.length + dif.semLigacao.length : 0;
    const nModulos = id ? SQ.ordemDasPartes(seq().desenho).length : 0;
    const modos = !id ? '' : `<nav class="abas" aria-label="Como pedir">${[['tudo', 'Uma mudança só'], ...(nModulos > 1 ? [['partes', 'Uma por módulo']] : []), ['docs', 'Só documentos']].map(([k, t]) => `<button type="button" class="t" aria-pressed="${e.modo === k}" ${faz(() => { e.modo = k; desenhar(); })}>${t}</button>`).join('')}</nav><p class="m">${{ tudo: 'O Claude faz a acção inteira de uma vez. Bom quando é pequena, ou quando as partes já existem.', partes: `${conta(nModulos, 'módulo', 'módulos')}, cada um com os seus testes, e no fim um pedido que os liga. Bom quando ainda está tudo por fazer.`, docs: 'Não muda código. O Claude lê o projecto e escreve o que falta.' }[e.modo]}</p>`;
    const cartoes = l.map((p, i) => { const fora = e.fora.has(p.k); return cartao(`<div class="peca-topo"><span class="num">${i + 1}</span><h3>${h(p.titulo)}</h3></div>${fora ? '<p class="m">Fica de fora.</p>' : `<details ${l.length === 1 ? 'open' : ''}><summary>O que o Claude recebe</summary><pre class="sq-pal">${h(p.faz)}</pre></details><div class="w"><p><b>Está pronto quando</b></p>${filas(p.pronto.map(h))}</div>`}<div class="fila junta">${fora ? '' : bt('Mudar', () => mudarPedido(p))}${l.length > 1 ? bt(fora ? 'Pôr de volta' : 'Tirar', () => { if (fora) e.fora.delete(p.k); else e.fora.add(p.k); desenhar(); }) : ''}</div>`, fora ? 'apagado' : ''); }).join('');
    // A sequência que vai para o repositório já é um dos documentos que faltavam.
    const docs = docsPorFazer().filter((d) => !(d.id === 'sequencias' && e.escrever && ficam().length));
    const velhos = docsVelhos();
    const todos1 = docs.length && docs.every((d) => e.docs.has(d.id));
    const certos = lista(N().documentos).length - docs.length;
    const cartaoDocs = !ligada() ? cartao('<h3>Os documentos do projecto</h3><p>Sem repositório ligado não há onde os escrever.</p>') : S.d.deriva === undefined && !(S.d.falhas || {}).deriva ? cartao('<h3>Os documentos do projecto</h3><p class="m">A ver o que falta…</p>') : cartao(`<div class="fila entre"><h3>Os documentos que faltam</h3>${docs.length > 1 ? bt(todos1 ? 'Nenhum' : 'Todos', () => { e.docs = new Set(todos1 ? [] : docs.map((d) => d.id)); desenhar(); }) : ''}</div>${docs.length || velhos.length ? `<div class="w">${docs.map((d) => linhaVisto(d.nome, e.docs.has(d.id), marcar(d), ['Pedir', DOC_ESTADO[d.estado]], `${d.diz}${d.nota ? ` Agora: ${d.nota}.` : ''}`)).join('')}${velhos.length ? linhaVisto(`${conta(velhos.length, 'documento ficou', 'documentos ficaram')} para trás do código`, e.velhos, () => { e.velhos = !e.velhos; desenhar(); }, ['Pedir', 'Velhos'], velhos.slice(0, 5).map((x) => x.titulo).join(', ')) : ''}</div><p class="m">${certos ? `${conta(certos, 'já está escrito', 'já estão escritos')}. ` : ''}O que o código não mostra e ninguém disse, o Claude deixa como pergunta: não inventa.</p>` : '<p>Não falta nenhum, e nenhum ficou para trás do código.</p>'}`);
    // Pedir outra vez o que ainda está por acabar dá o mesmo trabalho duas vezes: diz-se antes.
    const porAcabar = lista(S.d.tarefas).filter((t) => !['completed', 'cancelled', 'canceled'].includes(t.status) && (id && e.modo !== 'docs' ? seq().tarefas.includes(t.id) : /^(Escrever porque existe o projecto|Desenhar como o projecto é feito|Escrever as fases de entrega|Acertar os documentos)/.test(t.title)));
    const repetidos = porAcabar.length ? cartao(`<p>${porAcabar.length === 1 ? 'Já há um pedido igual por acabar' : `Já há ${porAcabar.length} pedidos destes por acabar`}: ${h(curto(porAcabar[0].title, 80))}${porAcabar.length > 1 ? ', e outros' : ''}. Se criar mais, o trabalho faz-se duas vezes.</p>${bt('Ver em Trabalho', () => { S.ecra = null; return ir({ pag: 'Trabalho', vista: 'guiado' }); }, 's')}`, 'laranja') : '';
    const total = ficam().length + nDocs();
    const presos = grave || porAprovar;
    const antes = porAprovar ? cartao(`<h3>Ainda está em rascunho</h3><p>${grave ? h(grave.texto) : 'O Claude vai segui-la à letra. Leia-a uma última vez.'}</p><div class="fila">${grave ? bt('Voltar à sequência', () => abrirSequencia(id), 'p') : bt('Está certa, aprovar', () => mudar('sequencia_aprovar', { id }), 'p')}</div>`, 'laranja') : nDif && e.modo !== 'docs' ? cartao(`<p>${conta(nDif, 'coisa desta sequência não está', 'coisas desta sequência não estão')} no Desenho. O Claude lê os dois.</p>${bt('Ver e acertar', () => abrirSequencia(id), 's')}`, 'laranja') : '';
    const noRepo = l.length && ligada() && noRepositorio(seq()).estado !== 'igual' ? cartao(linhaVisto('Escrever primeiro a sequência no repositório', e.escrever, () => { e.escrever = !e.escrever; desenhar(); }, ['Sim', 'Não'], 'Fica em yourlab/diagrams, para o código e o desenho andarem juntos.')) : '';
    return `<div class="sq-pedir">${modos}${repetidos}${antes}${cartoes}${noRepo}${cartaoDocs}${cartao(`<div class="fila">${bt(total ? `Criar ${conta(total, 'pedido', 'pedidos')}` : 'Nada escolhido', criar(false), 'p', presos || !total ? 'disabled' : '')}${S.user.role === 'super_admin' && ligada() ? bt('Criar, e começar já', criar(true), 's', presos || !total ? 'disabled' : '') : ''}</div><p class="m">Ficam em Trabalho, por ordem.${nDocs() && ficam().length ? ' Os documentos vão primeiro: o Claude lê-os antes de mexer no código.' : ''} Nada entra no projecto sem o seu sim.</p>`)}</div>`;
  });
  // A comparação com o código demora: a página abre, e completa-se.
  if (ligada() && S.d.deriva === undefined) { await ler('deriva'); if (S.ecra) desenhar(); }
}
const pedirDocumentos = () => pedirDaSequencia('');
/** Em Biblioteca: o que falta escrever, e o botão que o pede. */
function cartaoDocumentos() {
  const l = docsPorFazer();
  if (!ligada() || !lista(N().documentos).length) return '';
  if (!l.length) return cartao('<h3>Os documentos do projecto</h3><p>Estão todos escritos.</p>');
  return cartao(`<h3>Os documentos do projecto</h3><h2>${conta(l.length, 'documento por completar', 'documentos por completar')}</h2><div class="w">${lista(N().documentos).map((d) => `<div class="r"><span>${h(d.nome)}${d.nota ? `<br><span class="m">${h(d.nota)}</span>` : ''}</span><span class="fim"><span class="e ${d.estado === 'certo' ? 'ok' : 'av'}">${DOC_ESTADO[d.estado]}</span></span></div>`).join('')}</div>${bt('Pedir ao Claude os que faltam', () => pedirDocumentos(), 'p')}`);
}
