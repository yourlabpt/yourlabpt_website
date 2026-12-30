/**
 * Nova plataforma, a mesa de pedido: um só sítio para pedir seja o que for à IA. A pessoa escreve o que quer; vê o
 * projecto inteiro, módulo a módulo; liga e desliga o que vai; e lê o pedido, palavra por palavra, antes de
 * o enviar. A IA propõe a escolha, mas quem manda é o que está ligado.
 *
 * O que se pode ligar e como se escreve o pedido está em contexto.js. O diagrama que volta, em diagrama-ia.js.
 */
/* eslint-disable no-unused-vars, no-undef */
const ME = { pid: '', texto: '', saida: '', modulos: new Set(), sel: new Set(), porque: {}, percebi: '', perguntas: [], semIA: '', run: '', mao: '', aPensar: false, aFazer: false, procura: '', vista: 'pecas', inteiras: new Set(), de: {}, memo: null, r: null, casa: null, placa: null, chave: '', todosMod: false };
const refAgora = () => Contexto.referir(baseMesa(), ME.sel);

/** Tudo o que há para escolher, uma vez por cada mudança do projecto. */
function baseMesa() {
  const fio = fioAgora();
  if (ME.memo && ME.memo.fio === fio && ME.memo.nova === S.d.nova) return ME.memo.base;
  const desenhos = [
    ...N().sequencias.filter((s) => aqui(s.sub)).map((s) => ({ id: `seq:${s.id}`, nome: s.titulo, texto: SQ.palavras(s.desenho) })),
    ...(S.sub ? [] : lista(foto().diagrams).map((d) => ({ id: d.file, nome: d.title, texto: [d.kindLabel, ...lista(d.parts || d.nodes).map((x) => x.label || x.nome || x).filter((x) => typeof x === 'string').slice(0, 24)].filter(Boolean).join('. ') }))),
  ];
  const base = Contexto.reunir({ fio, blocos: N().blocos, ligacoes: N().ligacoes, desenhos });
  // O formato dos ficheiros traz palavras em inglês. O que se lê é o que se envia: vai em português.
  for (const x of base.itens.values()) if (x.tipo === 'requisito') x.texto = maiuscula(emPortugues(semMarcas(x.texto)));
  ME.memo = { fio, nova: S.d.nova, base };
  return base;
}
const guardarMesa = () => guardarRascunho(`mesa:${S.pid}`, ME.texto ? { texto: ME.texto } : null);

/**
 * Abre a mesa. `saida`: o que tem de sair, se já se sabe. `modulo` ou `itens`: o que já vai ligado.
 * `pai`: o bloco do Desenho onde entram os blocos novos.
 */
async function abrirMesa({ texto = '', saida = '', modulo = '', itens = [], pai = '' } = {}) {
  await largarQuadro();
  await ler('pasta', 'tarefas', 'mockups');
  const fica = ME.pid === S.pid && !texto && !modulo && !itens.length && (!saida || saida === ME.saida);
  if (!fica) Object.assign(ME, { pid: S.pid, texto: texto || rascunhoLocal(`mesa:${S.pid}`).texto || '', modulos: new Set(), sel: new Set(itens), porque: {}, percebi: '', perguntas: [], semIA: '', run: '', mao: '', procura: '', inteiras: new Set(), r: null });
  Object.assign(ME, { saida: saida || (fica ? ME.saida : ''), aPensar: false, aFazer: false, de: { pag: S.pag, pai } });
  if (modulo) { const m = fioAgora().modulo(fioAgora().moduloDe(modulo)) || fioAgora().modulo(modulo); if (m) ligarModulo(m.id, true); }
  setTimeout(lerParaFio, 0);
  abrirEcra('Pedir à IA', ecraMesa);
  document.getElementById('ms-texto')?.focus({ preventScroll: true });
}

// ---- escolher ------------------------------------------------------------------------------------
const ligarItem = (id, sim = !ME.sel.has(id)) => { if (sim) ME.sel.add(id); else ME.sel.delete(id); ME.mao = ''; };
function ligarModulo(id, sim = !ME.modulos.has(id)) {
  const base = baseMesa();
  const traz = Contexto.doModulo(base, id, { ps: new Set(Fio.raizes(ME.texto)), max: 30 });
  if (sim) { ME.modulos.add(id); for (const x of traz) ME.sel.add(x); } else {
    ME.modulos.delete(id);
    // O que outro módulo ligado também traz, fica.
    const outros = new Set([...ME.modulos].flatMap((m) => Object.values(base.fio.modulo(m)?.itens || {}).flat().map((x) => x.id)));
    for (const x of Object.values(base.fio.modulo(id)?.itens || {}).flat()) if (!outros.has(x.id)) ME.sel.delete(x.id);
  }
  ME.mao = '';
}
const porRespostaMesa = (r) => {
  const base = baseMesa();
  const mods = lista(r.modulos).map((x) => x.id).filter((id) => base.fio.modulo(id));
  const s = Contexto.sugerir(base, ME.texto, { modulos: mods.length ? mods : r.semIA ? null : [] });
  ME.modulos = new Set(s.modulos);
  ME.sel = new Set([...s.escolhidos, ...lista(r.itens).map((x) => x.id).filter((id) => base.itens.has(id))]);
  ME.porque = Object.fromEntries([...lista(r.modulos), ...lista(r.itens)].map((x) => [x.id, x.porque]));
};
/** A IA diz o que percebeu e escolhe do projecto. Sem ela, escolhe-se pelas ligações e pelas palavras. */
async function perceberMesa() {
  if (ME.texto.trim().length < 8) throw new Error('Escreva o que quer, numa frase.');
  if (pedeSincronizar(ME.texto)) { S.ecra = null; return sincronizar(); }
  const { pid } = S;
  Object.assign(ME, { aPensar: true, semIA: '', percebi: '', perguntas: [], mao: '' });
  guardarMesa();
  desenhar();
  try {
    if (ligada()) await ler('codigo');
    const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'perceber', texto: ME.texto, saida: ME.saida, onde: ME.de.pag, sub: S.sub } });
    if (pid !== S.pid) return;
    porRespostaMesa(r);
    Object.assign(ME, { percebi: r.percebi, titulo: r.titulo, saida: ME.saida || r.saida, perguntas: lista(r.perguntas), run: r.runId });
  } catch (e) {
    if (pid !== S.pid) return;
    porRespostaMesa({ semIA: true });
    ME.semIA = e.message;
  } finally { ME.aPensar = false; }
  desenhar();
  document.getElementById('ms-percebi')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---- o pedido, tal como vai ------------------------------------------------------------------------
const textoDaMesa = () => ME.mao || Contexto.montar({ frase: ME.texto, saida: ME.saida, itens: refAgora(), ligacoes: baseMesa().ligacoes });
/** O mesmo texto, com cada linha do projecto a saber de que peça é: passa-se por cima de uma e acende-se a outra. */
const linhasDoPedido = (t) => t.split('\n').map((l) => { const m = l.match(/^\[([A-Z]\d+)\] /); return m ? `<span class="ms-l" data-ref="${m[1]}"><i>${m[1]}</i>${h(l.slice(m[0].length))}</span>` : l && !/[.:?!]$/.test(l) && Object.values(Contexto.TIPO).some((x) => x.nome === l) ? `<b>${h(l)}</b>` : `<span>${h(l)}</span>`; }).join('\n');
const BOTAO_MESA = { mudanca: 'Continuar', decisao: 'Preparar as opções', depois: 'Guardar para depois' };
function painelMesa() {
  const s = Contexto.saida(ME.saida);
  const t = textoDaMesa();
  const n = ME.sel.size;
  const cheio = t.length / Contexto.LIMITE;
  const falta1 = ME.texto.trim().length < 8 ? 'Escreva primeiro o que quer.' : !s ? 'Diga o que quer que saia.' : cheio > 1 ? 'Não cabe tudo. Desligue alguma coisa.' : '';
  const mudar1 = () => janela('Mudar o pedido à mão', [{ id: 'texto', nome: 'O que a IA vai receber', tipo: 'texto', padrao: '', linhas: 18, valor: t, obrigatorio: true }], (v) => { ME.mao = v.texto === Contexto.montar({ frase: ME.texto, saida: ME.saida, itens: refAgora(), ligacoes: baseMesa().ligacoes }).trim() ? '' : v.texto; desenhar(); }, { botao: 'Ficar assim', texto: 'Se depois ligar ou desligar alguma coisa, o texto monta-se outra vez.' });
  return `<h3>O pedido</h3><p>${!s && !n ? 'Ainda vazio.' : ''}${s ? `<b>${h(s.diagrama ? `Diagrama: ${s.nome.toLowerCase()}` : s.nome)}</b>, com ` : ''}${n ? `${conta(n, 'coisa do projecto', 'coisas do projecto')}.` : s ? 'nada do projecto.' : ''}${ME.mao ? ' <span class="e av">Mudado à mão.</span>' : ''}</p>
<div class="ms-medida" title="${t.length.toLocaleString('pt-PT')} de ${Contexto.LIMITE.toLocaleString('pt-PT')} letras"><i style="width:${Math.min(100, Math.round(cheio * 100))}%" class="${cheio > 1 ? 'mal' : cheio > 0.75 ? 'av' : ''}"></i></div>
<div class="ms-papel" tabindex="0" role="region" aria-label="O pedido inteiro, como a IA o recebe">${ME.texto.trim() || n ? linhasDoPedido(t) : '<span class="m">Escreve-se sozinho, à medida que diz o que quer e liga o que vai. É isto que a IA recebe, palavra por palavra.</span>'}</div>
${falta1 ? `<p class="av1">${falta1}</p>` : ''}<div class="fila">${bt(ME.aFazer ? 'A IA está a trabalhar…' : BOTAO_MESA[ME.saida] || 'Desenhar', enviarMesa, 'p', falta1 || ME.aFazer ? 'disabled' : '')}${['mudanca', 'depois'].includes(ME.saida) ? '' : campoMotor('ms-motor', { metodo: { desenho: 'desenhar', decisao: 'opcoes_decisao' }[ME.saida] || 'desenhar_diagrama', valor: ME.motor || '' })}${ME.saida === 'mudanca' ? '' : bt('Mudar à mão', mudar1, 's')}${ME.mao ? bt('Voltar ao que se montou', () => { ME.mao = ''; desenhar(); }) : ''}</div>
${ME.saida === 'mudanca' ? '<p class="m">No passo seguinte a IA junta como se sabe que está pronto. O pedido final lê-se antes de enviar.</p>' : ''}<div class="elos">${elo('Copiar', async () => { await navigator.clipboard.writeText(t); avisar('Copiado.'); })}${s?.diagrama ? elo('Ver também o método e o formato', verTudoMesa) : ''}</div>`;
}
const corpoDaMesa = (mais = {}) => (ME.saida === 'desenho' ? { pedido: 'desenhar', pai: ME.de.pai || '', sub: S.sub, contexto: textoDaMesa(), motor: ME.motor || '', ...mais } : { pedido: 'diagrama', tipo: ME.saida, sub: S.sub, contexto: textoDaMesa(), motor: ME.motor || '', ...mais });
/** O que sai daqui por inteiro: o pedido, e o que vai com todos (o método, o formato da resposta). */
const verTudoMesa = async () => {
  const { texto } = await api(`${Q()}/nova/ia`, { method: 'POST', body: { ...corpoDaMesa(), soVer: true } });
  const antes = S.ecra;
  abrirEcra('Tudo o que a IA recebe', () => cartao(`<p>O seu pedido está no meio. O resto é igual em todos os pedidos deste género: como se desenha, os princípios, e o formato da resposta. Muda-se em Definições, IA.</p><div class="ms-papel inteiro">${h(texto)}</div>`, 'completo'));
  S.ecra.antes = antes;
  desenhar();
};

// ---- enviar --------------------------------------------------------------------------------------------
document.addEventListener('change', (ev) => { if (ev.target.id === 'ms-motor') ME.motor = ev.target.value; });
async function enviarMesa() {
  if (ME.aFazer) return undefined;
  const texto = ME.texto.trim();
  if (ME.saida === 'mudanca') {
    S.ped = { ...pedidoNovo(), texto, daMesa: refAgora().map((x) => ({ id: x.id, campo: Contexto.TIPO[x.tipo].campo, nome: x.nome, texto: x.texto, porque: ME.porque[x.id] || '' })) };
    S.ecra = null;
    guardarRascunho(`mesa:${S.pid}`, null);
    await ir({ pag: 'Trabalho', tarefa: 'nova' });
    return prepararPedido();
  }
  if (ME.saida === 'depois') {
    const t = await criarTarefa({ titulo: ME.titulo || curto(texto, 120), texto: textoDaMesa() });
    S.ecra = null; ME.pid = ''; guardarRascunho(`mesa:${S.pid}`, null);
    avisar('Guardada em Trabalho, com o que ligou.', ['Abrir', () => abrirTrabalho(t)]);
    return carregar();
  }
  ME.aFazer = true;
  desenhar();
  try {
    if (ME.saida === 'decisao') { const c = textoDaMesa(); await abrirOpcoes(texto, { contexto: c, motor: ME.motor || '' }); ME.pid = ''; guardarRascunho(`mesa:${S.pid}`, null); return undefined; }
    if (ME.run) respostaIA({ runId: ME.run }, true, {});
    const refs = Contexto.refsDe(textoDaMesa());
    const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: corpoDaMesa() });
    if (ME.saida === 'desenho') {
      if (!r.blocos.length) throw new Error('A IA não encontrou nada de novo para desenhar com o que ligou. Ligue mais alguma coisa, ou diga melhor o que falta.');
      for (const b of r.blocos) b.porque = Contexto.porNomes(b.porque, refs);
      verPropostaDesenho({ ...r, pai: ME.de.pai || '' });
      S.ecra.antes = { titulo: 'Pedir à IA', desenha: ecraMesa };
      return desenhar();
    }
    return verDiagramaIA(r);
  } finally { ME.aFazer = false; if (S.ecra?.titulo === 'Pedir à IA') desenhar(); }
}

// ---- a mesa ----------------------------------------------------------------------------------------------
/** Um desenho pequeno de cada diagrama: escolhe-se pelo que se vê. */
const MINI = {
  passos: '<rect x="2" y="9" width="13" height="8" rx="2"/><path d="M15 13h6"/><path d="m27 7 6 6-6 6-6-6z"/><path d="M33 13h6"/><rect x="39" y="9" width="13" height="8" rx="2"/>',
  conversa: '<path d="M8 3v21M27 3v21M46 3v21" stroke-dasharray="2 2"/><path d="M8 8h19m-3-2 3 2-3 2M27 14h19m-3-2 3 2-3 2M27 20H8m3-2-3 2 3 2"/>',
  partes: '<rect x="20" y="2" width="14" height="8" rx="2"/><rect x="4" y="16" width="14" height="8" rx="2"/><rect x="36" y="16" width="14" height="8" rx="2"/><path d="M23 10l-9 6M31 10l9 6"/>',
  estados: '<circle cx="7" cy="13" r="3.500" fill="currentColor"/><path d="M11 13h6"/><rect x="17" y="8" width="17" height="10" rx="5"/><path d="M34 13h6"/><circle cx="45" cy="13" r="4.500"/>',
  dados: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M3 10h18M3 16h18"/><rect x="33" y="4" width="18" height="18" rx="2"/><path d="M33 10h18M33 16h18M21 13h12"/>',
  desenho: '<rect x="3" y="3" width="48" height="20" rx="3" stroke-dasharray="3 2"/><rect x="9" y="9" width="13" height="8" rx="2"/><path d="M22 13h9"/><rect x="31" y="9" width="13" height="8" rx="2"/>',
};
const mini = (k) => (MINI[k] ? `<svg viewBox="0 0 54 26" width="54" height="26" fill="none" stroke="currentColor" stroke-width="1.600" aria-hidden="true">${MINI[k]}</svg>` : '');
function saidasMesa() {
  const uma = (s) => `<button type="button" class="ms-sai ${s.diagrama ? 'com' : ''}" aria-pressed="${ME.saida === s.id}" ${faz(() => { ME.saida = ME.saida === s.id ? '' : s.id; ME.mao = ''; desenhar(); })}>${mini(s.id)}<span><b>${s.nome}</b><small>${s.pergunta}</small></span></button>`;
  const l = Contexto.SAIDAS.filter((s) => s.id !== 'desenho' || ME.de.pag === 'Desenho' || ME.saida === 'desenho');
  return `<div class="ms-sais"><p class="m">Um diagrama</p><div>${l.filter((s) => s.diagrama).map(uma).join('')}</div><p class="m">Ou outra coisa</p><div>${l.filter((s) => !s.diagrama).map(uma).join('')}</div></div>`;
}
function cartaoFrase() {
  const s = Contexto.saida(ME.saida);
  const responder1 = (q, o) => () => { ME.texto = `${ME.texto.trim().replace(/([^.!?])$/, '$1.')} ${q.pergunta.replace(/\?$/, '')}: ${o}.`; ME.perguntas = ME.perguntas.filter((x) => x !== q); ME.mao = ''; guardarMesa(); desenhar(); };
  const percebi = ME.percebi || ME.semIA ? `<div class="ms-percebi" id="ms-percebi" role="status"><p>${ME.percebi ? `<b>Percebi assim.</b> ${h(ME.percebi)}` : `<b>Escolhi pelas ligações do projecto.</b> ${h(ME.semIA)} Veja se está certo.`}</p>${ME.perguntas.map((q) => `<div class="ms-perg"><span>${h(q.pergunta)}</span><span class="fila junta">${q.opcoes.map((o) => bt(o, responder1(q, o), 's')).join('')}${bt('Tanto faz', () => { ME.perguntas = ME.perguntas.filter((x) => x !== q); desenhar(); })}</span></div>`).join('')}</div>` : '';
  return cartao(`<h2>O que quer que a IA faça?</h2><textarea id="ms-texto" rows="3" aria-label="O que quer que a IA faça" placeholder="Diga-o como diria a uma pessoa. Exemplo: mostra-me o que acontece quando um cliente marca uma hora que já está ocupada.">${h(ME.texto)}</textarea>
<div class="fila">${bt(ME.aPensar ? 'A ler o projecto…' : ME.percebi || ME.semIA ? 'Perceber outra vez' : 'Escolher o que é preciso', perceberMesa, ME.percebi || ME.semIA ? 's' : 'p', ME.aPensar ? 'disabled' : '')}<span class="m">A IA diz o que percebeu e liga o que faz falta. Também pode ligar tudo à mão, em baixo.</span></div>
${ME.aPensar ? '<progress aria-label="A ler o projecto"></progress>' : ''}${percebi}<details class="dentro1 ms-que" id="ms-que"><summary><span>O que sai: <b>${s ? h(s.diagrama ? `diagrama, ${s.nome.toLowerCase()}` : s.nome.toLowerCase()) : 'a IA escolhe'}</b></span></summary>${saidasMesa()}</details>`, 'completo foco');
}
/** Os módulos, como peças que se ligam. O traço em baixo diz de que é feito cada um. */
function cartaoModulos() {
  const base = baseMesa();
  const comReq = base.fio.modulos.filter((m) => m.itens.requisito.length);
  const todos = comReq.length ? base.fio.modulos : base.fio.modulos.filter((m) => m.blocos.length);
  if (!todos.length) return cartao(`<h3>O projecto</h3><p>Ainda não há módulos: nascem dos requisitos e das partes do Desenho. Escreva o pedido na mesma, ou comece por aí.</p>${bt('Escrever requisitos', () => ir({ pag: 'Requisitos' }), 's')}`, 'junto');
  const l = comReq.length && !ME.todosMod ? todos.filter((m) => m.itens.requisito.length || ME.modulos.has(m.id)) : todos;
  const perto = new Set([...ME.modulos].flatMap((id) => { const m = base.fio.modulo(id); return m ? [...m.precisa, ...m.serve] : []; }).filter((id) => !ME.modulos.has(id)));
  const PARTES_T = [['razao', 'ms-t1'], ['regra', 'ms-t1'], ['jornada', 'ms-t2'], ['ecra', 'ms-t2'], ['requisito', 'ms-t3'], ['bloco', 'ms-t4'], ['dados', 'ms-t4'], ['codigo', 'ms-t4'], ['decisao', 'ms-t5']];
  const peca = (m) => {
    const vao = Object.values(m.itens).flat().filter((x) => ME.sel.has(x.id)).length;
    const conta1 = PARTES_T.map(([t, c]) => [c, m.itens[t].filter((x) => x.de !== 'talvez').length]).reduce((a, [c, n]) => ({ ...a, [c]: (a[c] || 0) + n }), {});
    return `<button type="button" class="ms-mod ${perto.has(m.id) ? 'perto' : ''}" aria-pressed="${ME.modulos.has(m.id)}" title="${h(ME.porque[m.id] || m.frase || '')}" ${faz(() => { ligarModulo(m.id); desenhar(); })}><b>${h(m.nome)}</b><small>${ME.modulos.has(m.id) ? `${vao} ligadas` : perto.has(m.id) ? 'liga-se ao que escolheu' : conta(m.itens.requisito.length, 'promessa', 'promessas')}</small><i class="ms-traco">${Object.entries(conta1).filter(([, n]) => n).map(([c, n]) => `<i class="${c}" style="flex:${Math.sqrt(n).toFixed(2)}"></i>`).join('')}</i></button>`;
  };
  const modo = (k, t) => `<button type="button" class="t" aria-pressed="${ME.vista === k}" ${faz(() => { ME.vista = k; desenhar(); })}>${t}</button>`;
  const cab = `<div class="fila entre"><h3>O projecto <small>${l.length}</small></h3><div class="vistas" role="group" aria-label="Como ver o projecto">${modo('pecas', 'Peças')}${modo('diagrama', 'Diagrama')}</div></div>`;
  if (ME.vista === 'diagrama') return cartao(`${cab}<div data-mesa-mapa style="width:100%"><p class="m">A desenhar…</p></div><p class="m">Toque num módulo para o ver, e duas vezes para o ligar ou desligar.</p>`, 'mesa-c4');
  return cartao(`${cab}<p class="m">Toque num módulo para o ligar: vem com ele o porquê, quem usa, o que promete e o código.</p><div class="ms-mods">${l.map(peca).join('')}</div><div class="ms-leg m"><span><i class="ms-t1"></i>Porquê</span><span><i class="ms-t2"></i>Quem usa</span><span><i class="ms-t3"></i>O que promete</span><span><i class="ms-t4"></i>Como é feito</span><span><i class="ms-t5"></i>Decidido</span></div>${todos.length > l.length ? elo(`Ver também ${conta(todos.length - l.length, 'parte sem promessas', 'partes sem promessas')}`, () => { ME.todosMod = true; desenhar(); }) : ''}`, 'completo');
}
/** Tudo o que vai, e o que podia ir: colunas do porquê ao código, com cada peça ligada ou desligada. */
function cartaoArtefactos() {
  const base = baseMesa();
  const refs = new Map(refAgora().map((x) => [x.id, x.ref]));
  const daqui = new Set([...ME.modulos].flatMap((id) => Object.values(base.fio.modulo(id)?.itens || {}).flat().map((x) => x.id)));
  const ps = Fio.liso(ME.procura).split(/\s+/).filter(Boolean);
  const bate = (x) => { const t = Fio.liso(`${x.nome} ${x.texto}`); return ps.every((p) => t.includes(p)); };
  const candidatos = [...base.itens.values()].filter((x) => (ps.length ? bate(x) : ME.sel.has(x.id) || daqui.has(x.id) || (['razao', 'regra'].includes(x.tipo) && !x.modulos.some((m) => m.de !== 'talvez')) || x.modulos.some((m) => ME.modulos.has(m.id))));
  const espreitar = (id) => async () => { const antes = S.ecra; await abrirNo(id)(); if (S.ecra && S.ecra !== antes) { S.ecra.antes = antes; desenhar(); } };
  const peca = (x) => { const on = ME.sel.has(x.id); return `<div class="ms-peca ${on ? 'on' : ''}" ${on ? `data-ref="${refs.get(x.id)}"` : ''}><button type="button" role="switch" aria-checked="${on}" ${faz(() => { ligarItem(x.id); desenhar(); })}><i class="ms-visto" aria-hidden="true"></i><span><small>${Contexto.TIPO[x.tipo].um}${on ? ` ${refs.get(x.id)}` : ''}</small><b class="${['codigo', 'dados'].includes(x.tipo) ? 'cod' : ''}">${h(curto(semMarcas(x.nome), 110))}</b>${ME.porque[x.id] ? `<em>${h(ME.porque[x.id])}</em>` : ''}</span></button>${x.tipo === 'desenho' ? '' : `<button type="button" class="ms-ver" aria-label="Ler ${h(curto(x.nome, 60))}" ${faz(espreitar(x.id))}>Ler</button>`}</div>`; };
  const coluna = (g) => {
    const l = candidatos.filter((x) => g.tipos.includes(x.tipo)).sort((a, b) => Number(ME.sel.has(b.id)) - Number(ME.sel.has(a.id)) || g.tipos.indexOf(a.tipo) - g.tipos.indexOf(b.tipo));
    const vao = l.filter((x) => ME.sel.has(x.id)).length;
    const max = ME.inteiras.has(g.id) ? 999 : Math.max(6, Math.min(vao, 9));
    const todas = (sim) => () => { for (const x of l) ligarItem(x.id, sim); desenhar(); };
    return `<section class="ms-col"><h3>${g.nome} <small>${l.length ? `${vao} de ${l.length}` : ''}</small></h3>${l.length > 1 ? `<div class="elos">${vao < l.length ? elo('Todas', todas(true)) : ''}${vao ? elo('Nenhuma', todas(false)) : ''}</div>` : ''}${l.slice(0, max).map(peca).join('') || `<p class="m">${ps.length ? 'Nada com essas palavras.' : ME.modulos.size ? 'O projecto ainda não diz nada disto aqui.' : 'Ligue um módulo, ou procure.'}</p>`}${l.length > max ? elo(`Ver as ${l.length}`, () => { ME.inteiras.add(g.id); desenhar(); }) : ''}</section>`;
  };
  return cartao(`<div class="fila entre"><h3>O que vai com o pedido</h3>${ME.sel.size ? bt('Desligar tudo', () => { ME.sel.clear(); ME.modulos.clear(); ME.mao = ''; desenhar(); }) : ''}</div><label class="so-leitor" for="ms-procura">Procurar em todo o projecto</label><input class="i" id="ms-procura" type="search" value="${h(ME.procura)}" placeholder="Procurar em todo o projecto, para juntar mais alguma coisa" /><div class="ms-cols">${Contexto.GRUPOS.map(coluna).join('')}</div>`, 'completo');
}
function ecraMesa() {
  if (porLer('pasta')) return '<p class="espera">A juntar o projecto…</p>';
  lerQuemFaz();
  setTimeout(() => { ligarMesaMapa(); vigiarSalto(); }, 0);
  return `<div class="ms em-foco"><div class="ms-esq">${cartaoFrase()}${cartaoModulos()}${cartaoArtefactos()}</div><aside class="ms-dir" id="ms-dir"><section class="b" data-ms-painel aria-label="O pedido">${painelMesa()}</section></aside></div><button type="button" class="ms-salto" ${faz(() => document.getElementById('ms-dir')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))}>Ver o pedido <small>${ME.sel.size}</small></button>`;
}
/** No telemóvel, o botão que leva ao pedido sai da frente quando já se está nele. */
let olhoMesa = null;
function vigiarSalto() {
  olhoMesa?.disconnect();
  const [salto, sitio] = [document.querySelector('.ms-salto'), document.getElementById('ms-dir')];
  if (!salto || !sitio || !window.IntersectionObserver) return;
  olhoMesa = new IntersectionObserver(([x]) => { salto.hidden = x.isIntersecting; });
  olhoMesa.observe(sitio);
}
/** Escrever não volta a desenhar a página: só o pedido, ao lado. */
let relogioMesa = 0;
document.addEventListener('input', (ev) => {
  if (ev.target.id === 'ms-texto') { ME.texto = ev.target.value; ME.mao = ''; guardarMesa(); clearTimeout(relogioMesa); relogioMesa = setTimeout(() => { const x = document.querySelector('[data-ms-painel]'); if (x) x.innerHTML = painelMesa(); }, 250); }
  if (ev.target.id === 'ms-procura') { ME.procura = ev.target.value; clearTimeout(relogioMesa); relogioMesa = setTimeout(() => { desenhar(); const x = document.getElementById('ms-procura'); x?.focus({ preventScroll: true }); x?.setSelectionRange(ME.procura.length, ME.procura.length); }, 250); }
});
document.addEventListener('keydown', (ev) => { if (ev.target.id === 'ms-texto' && ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); correr(perceberMesa); } });
/** Passar por cima de uma peça acende a linha dela no pedido, e ao contrário. */
const acenderMesa = (ev) => {
  const casa = document.querySelector('.ms');
  if (!casa) return;
  const r = ev.target.closest?.('[data-ref]')?.dataset.ref || '';
  if (casa.dataset.aceso === r) return;
  casa.dataset.aceso = r;
  for (const x of casa.querySelectorAll('[data-ref]')) x.classList.toggle('aceso', Boolean(r) && x.dataset.ref === r);
  const papel = casa.querySelector('.ms-papel');
  const l = r && ev.target.closest('.ms-peca') && papel?.querySelector(`[data-ref="${r}"]`);
  if (l) papel.scrollTop = l.offsetTop - papel.offsetTop - papel.clientHeight / 3;
};
document.addEventListener('mouseover', acenderMesa);
document.addEventListener('focusin', acenderMesa);
/** O mesmo projecto em diagrama: os módulos e de que precisam, com os que vão no pedido acesos. */
function ligarMesaMapa() {
  const sitio = document.querySelector('[data-mesa-mapa]');
  if (!sitio) return;
  if (!window.DiagramCanvas) { comQuadro().then(() => { if (document.querySelector('[data-mesa-mapa]')) desenhar(); }).catch((e) => avisar(e.message, null, true)); return; }
  const d = desenhoDosModulos(sitio.clientWidth || 600);
  ME.casa = ME.casa || Object.assign(document.createElement('div'), { className: 'casa-quadro mp-quadro' });
  ME.casa.style.height = `${d.altura}px`;
  sitio.replaceWith(ME.casa);
  const acesos1 = d.l.map((m, i) => (ME.modulos.has(m.id) ? `m${i}` : '')).filter(Boolean);
  const mod = (x) => d.l[Number(String(x).slice(1))];
  const trocar = (x) => { ligarModulo(mod(x).id); desenhar(); };
  ME.placa = window.DiagramCanvas.mount(ME.casa, {
    key: `mesa:${S.pid}:${d.colunas}`, text: d.texto, marks: acesos1, opens: () => true, onInside: trocar, onOpen: trocar,
    panel: (pick) => { const m = pick?.kind === 'node' && mod(pick.id); return m ? `<h3>${h(m.nome)}</h3><p>${h(m.frase || '')}</p><p class="ios-footnote">${conta(m.itens.requisito.length, 'promessa', 'promessas')}</p><button type="button" class="btn tiny" data-mesa-troca>${ME.modulos.has(m.id) ? 'Tirar do pedido' : 'Juntar ao pedido'}</button>` : `<p class="ios-footnote">${ME.modulos.size ? `${conta(ME.modulos.size, 'módulo vai', 'módulos vão')} no pedido.` : 'Nenhum módulo vai ainda no pedido.'} Toque num para o juntar.</p>`; },
    onPanel: (ev, v) => { if (ev.type === 'click' && ev.target.closest('[data-mesa-troca]')) trocar(v.pick.id); },
  });
}

// ---- o diagrama que voltou --------------------------------------------------------------------------------------
const CHIP_VEM = (nome, id) => `<button type="button" class="mp-mod" ${faz(async () => { if (!id || /^desenho:/.test(id)) return; const antes = S.ecra; await abrirNo(id)(); if (S.ecra && S.ecra !== antes) { S.ecra.antes = antes; desenhar(); } })}>${h(curto(semMarcas(nome), 70))}</button>`;
/** O que a IA desenhou, com a origem de cada caixa. Nada se guarda sem um sim, e o que ela deduziu está marcado. */
function verDiagramaIA(r) {
  const pedido = { contexto: textoDaMesa(), itens: refAgora(), saida: ME.saida };
  const nomes = Contexto.refsDe(pedido.contexto);
  const item = new Map(pedido.itens.map((x) => [x.ref, x]));
  const ficheiros = Object.fromEntries(pedido.itens.map((x) => [x.ref, x.ficheiros]));
  const e = { d: r, run: r.runId, aFazer: false, certas: new Set() };
  const texto = () => JSON.stringify(DiagramaIA.paraArchify(e.d, { nomes, ficheiros }), null, 2);
  const outra = async (mais) => {
    e.aFazer = true; desenhar();
    try { const n = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'diagrama', tipo: pedido.saida, sub: S.sub, contexto: pedido.contexto, motor: ME.motor || '', mais, antes: { titulo: e.d.titulo, partes: e.d.partes.map((p) => ({ ...p, chave: p.id })), ligacoes: e.d.ligacoes } } }); Object.assign(e, { d: n, run: n.runId }); avisar('Outra versão. Veja se é isto.'); } finally { e.aFazer = false; desenhar(); }
  };
  const tirar = (p) => () => { e.d = { ...e.d, partes: e.d.partes.filter((x) => x !== p), ligacoes: e.d.ligacoes.filter((l) => l.de !== p.id && l.para !== p.id) }; desenhar(); };
  const mudarP = (p) => () => janela(p.nome, [{ id: 'nome', nome: 'Nome', valor: p.nome, obrigatorio: true }, ...(p.faz !== undefined && e.d.tipo !== 'conversa' ? [{ id: 'faz', nome: 'O que faz, numa frase', valor: p.faz }] : [])], (v) => { e.d = { ...e.d, partes: e.d.partes.map((x) => (x === p ? { ...p, ...v } : x)) }; desenhar(); });
  const guardar = async () => {
    respostaIA({ runId: e.run }, true, {});
    guardarRascunho(`mesa:${S.pid}`, null);
    if (e.d.tipo === 'conversa') {
      const blocos = Object.fromEntries(e.d.partes.map((p) => [p.id, p.vem.map((x) => item.get(x)).find((x) => x?.tipo === 'bloco')?.id.slice(6) || '']));
      const s = await mudar('sequencia_guardar', { sub: S.sub, titulo: e.d.titulo, desenho: DiagramaIA.paraSequencia(e.d, { blocos }) }, { calado: true, quieto: true });
      ME.pid = ''; S.ecra = null;
      await ir({ pag: 'Desenho', vista: 'guiado' });
      S.dq = 'seq';
      avisar('Guardada em Desenho, Sequências. Pode mudá-la à mão.');
      return abrirSequencia(s.id);
    }
    if (!ligada()) throw new Error('Este diagrama guarda-se no repositório, e o projecto ainda não tem um. Ligue-o em Definições, ou guarde a imagem com o botão PNG do quadro.');
    const nome = DiagramaIA.chaveDe(e.d.titulo) || 'diagrama';
    const ha = new Set(lista(foto().files).map((f) => f.path));
    let path = `yourlab/diagrams/${nome}.json`;
    for (let i = 2; ha.has(path); i += 1) path = `yourlab/diagrams/${nome}-${i}.json`;
    const antes = S.ecra;
    await abrirQuadro(path, { titulo: e.d.titulo, content: `${texto()}\n` });
    S.ecra.antes = antes;
    return desenhar();
  };
  const previa = async () => {
    const casa = document.getElementById('ms-previa');
    if (!casa) return;
    await comQuadro();
    if (!casa.isConnected) return;
    window.DiagramCanvas.mount(casa, { key: `mesa-previa:${e.run}`, text: texto(), editable: false, tall: true, readable: true, marks: e.d.partes.filter((p) => !p.vem.length && !e.certas.has(p.id)).map((p) => p.id),
      panel: (pick) => { const p = pick?.kind === 'node' && e.d.partes.find((x) => x.id === pick.id); return p ? `<h3>${h(p.nome)}</h3>${p.faz ? `<p>${h(p.faz)}</p>` : ''}<p class="ios-footnote"><b>Vem de</b></p>${p.vem.length ? `<ul>${p.vem.map((x) => `<li>${h(curto(semMarcas(nomes.get(x) || x), 90))}</li>`).join('')}</ul>` : '<p class="ios-footnote">De nada do que ligou. A IA deduziu esta caixa.</p>'}` : '<p class="ios-footnote">Toque numa caixa para ver de onde veio.</p>'; } });
  };
  abrirEcra('O diagrama que a IA propõe', () => {
    setTimeout(() => correr(previa), 0);
    const { d } = e;
    const semVem = d.partes.filter((p) => !p.vem.length && !e.certas.has(p.id));
    const linhaP = (p) => `<div class="ms-vem"><div><b>${h(p.nome)}</b>${p.faz ? `<span class="m">${h(p.faz)}</span>` : ''}<span class="fila junta">${p.vem.length ? p.vem.map((x) => CHIP_VEM(nomes.get(x) || x, item.get(x)?.id)).join('') : e.certas.has(p.id) ? '<span class="m">Confirmada por si.</span>' : '<span class="e av">A IA deduziu esta. Está certa?</span>'}</span></div><span class="fila junta">${!p.vem.length && !e.certas.has(p.id) ? bt('Está certa', () => { e.certas.add(p.id); desenhar(); }, 's') : ''}${bt('Mudar', mudarP(p))}${bt('Tirar', tirar(p))}</span></div>`;
    const naoUsou = lista(d.semUso).map((x) => nomes.get(x)).filter(Boolean);
    return cartao(`<h2>${h(d.titulo)}</h2><p>${h(d.diz)}</p>${lista(d.porAcertar).length ? `<p class="av1"><b>Ainda por acertar:</b> ${d.porAcertar.map(h).join(' ')}</p>` : ''}${e.aFazer ? '<p role="status"><b>A IA está a fazer outra versão…</b></p><progress aria-label="A desenhar"></progress>' : ''}<div id="ms-previa" class="previa casa-quadro mp-quadro"></div>
<div class="fila">${bt(d.tipo === 'conversa' ? 'Guardar nas Sequências' : 'Guardar', guardar, 'p', e.aFazer ? 'disabled' : '')}${bt('Pedir diferente', () => janela('O que muda?', [{ id: 'mais', nome: 'O que não está como quer?', tipo: 'texto', padrao: '', linhas: 4, obrigatorio: true }], (v) => { setTimeout(() => correr(() => outra(v.mais)), 0); }, { botao: 'Fazer outra versão', texto: 'O pedido e o que ligou ficam iguais. A IA muda só o que disser.' }), 's', e.aFazer ? 'disabled' : '')}</div>`, 'mesa-c4')
      + (d.falta.length ? cartao(`<h3>O projecto não diz</h3><p class="m">Responda, e a IA acerta o diagrama. Ou guarde para perguntar a alguém.</p>${d.falta.map((q) => `<div class="ms-vem"><div><b>${h(q)}</b></div><span class="fila junta">${bt('Responder', () => janela(q, [{ id: 'r', nome: 'A resposta', tipo: 'texto', padrao: '', linhas: 3, obrigatorio: true }], (v) => { setTimeout(() => correr(() => outra(`${q} ${v.r}`)), 0); }, { botao: 'Responder' }), 's')}${bt('Guardar em Perguntas', async () => { await pedir(`${P()}/questions`, { method: 'POST', body: { question: q, context: `Do diagrama «${d.titulo}»`, status: 'open' } }, 'Guardada em Perguntas.', 'projecto'); e.d = { ...e.d, falta: e.d.falta.filter((x) => x !== q) }; desenhar(); })}</span></div>`).join('')}`, 'completo') : '')
      + cartao(`<h3>De onde vem cada caixa <small>${d.partes.length - semVem.length} de ${d.partes.length}</small></h3>${d.partes.map(linhaP).join('')}${naoUsou.length ? `<details class="dentro1" id="ms-nao"><summary>${conta(naoUsou.length, 'coisa que ligou e não se usou', 'coisas que ligou e não se usaram')}</summary>${filas(naoUsou.map((x) => h(curto(semMarcas(x), 110))))}</details>` : ''}`, 'completo');
  });
  S.ecra.antes = { titulo: 'Pedir à IA', desenha: ecraMesa };
  desenhar();
}
