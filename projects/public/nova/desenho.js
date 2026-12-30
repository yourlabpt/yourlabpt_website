/**
 * Nova plataforma, o desenho: os quatro níveis C4, no quadro de diagramas da plataforma
 * (public/diagram-canvas.js). O quadro muda o desenho das páginas, e guarda sozinho; c4.js
 * traduz de um para o outro. O engenheiro desenha primeiro; a comparação com o código vem
 * depois e diz onde leu.
 */
/* eslint-disable no-unused-vars, no-undef */
const { DE_FORA } = C4;
const NOMES_TIPO = { aplicacao: 'Aplicação', gestao: 'Gestão do negócio', base: 'Base comum', pessoa: 'Pessoa', externo: 'Serviço externo', peca: 'Peça', sistema: 'O sistema inteiro' };

const bloco = (id) => N().blocos.find((b) => b.id === id);
/** O bloco em que se está: o do subprojecto, ou aquele em que se entrou. */
const paiAgora = () => S.pai || (S.sub ? N().blocos.find((b) => b.sub === S.sub)?.id || '' : '');
function blocosAgora() {
  const pai = paiAgora();
  if (S.sub && !pai) return [];
  const l = N().blocos.filter((b) => b.pai === pai);
  return pai ? l : l.filter((b) => (S.lente === 'volta' ? DE_FORA.includes(b.tipo) : !DE_FORA.includes(b.tipo)));
}

/** Por quem se está a ver: só muda o desenho das aplicações. */
const olhar = () => (!paiAgora() && !S.sub && S.lente === 'apps' ? N().pessoas.find((p) => p.id === S.pessoa) : null);
/** O que fazer agora, pela ordem em que se pensa. */
function dica(blocos) {
  const ids = new Set(blocos.map((b) => b.id));
  const l = N().ligacoes.filter((x) => ids.has(x.de) && ids.has(x.para));
  if (olhar()) return olhar().frase || 'Diga onde esta pessoa entra, em «Mudar acessos».';
  if (!blocos.length) return S.lente === 'volta' && !paiAgora() ? 'Quem usa isto, e de que serviços depende? Junte uma pessoa e um serviço.' : 'Que partes existem? Toque duas vezes no quadro para criar a primeira.';
  if (criticasAqui().length) return 'Responda à pergunta da IA, em baixo. Os blocos de que fala estão marcados.';
  const sem = blocos.find((b) => !b.frase);
  if (sem) return `Diga numa frase o que faz «${sem.nome}». Se precisar de um «e», talvez sejam dois blocos${pergunto('juntas') ? `: ${pergunta1('juntas').charAt(0).toLowerCase()}${pergunta1('juntas').slice(1)}` : '.'}`;
  if (blocos.length > 1 && !l.length) return 'Ligue os blocos: quem precisa de quem?';
  const so = blocos.length > 1 && blocos.find((b) => !l.some((x) => x.de === b.id || x.para === b.id));
  if (so) return `«${so.nome}» está sozinho. Falta uma ligação, ou não faz parte?`;
  const c = l.map((x) => [x.de, x.para]).find(([a, b]) => l.some((y) => y.de === b && y.para === a) && !lista(N().criticas).some((k) => k.estado === 'certo' && k.tipo === 'circulo' && k.blocos.includes(a) && k.blocos.includes(b)));
  if (c) return `«${bloco(c[0]).nome}» e «${bloco(c[1]).nome}» precisam um do outro. Mudar um pode partir o outro: o que é que os dois partilham?`;
  if (blocos.length > 1 && (S.lente !== 'volta' || paiAgora())) {
    const comPeso = pergunto('peso') && maisPreciso(ids);
    if (pergunto('seta') && !N().blocos.some((b) => b.papel === 'regra')) return 'Que bloco guarda as regras do negócio? Toque nele, e diga que papel tem.';
    if (comPeso && C4.papelDe(comPeso.b) !== 'regra') return `${comPeso.n} blocos precisam de «${comPeso.b.nome}». ${pergunta1('peso')} Convém que mude pouco.`;
  }
  if (S.lente === 'volta' && !paiAgora() && pergunto('parede')) { const e = blocos.find((b) => b.tipo === 'externo' && !b.frase); if (e) return `«${e.nome}» vem de fora. ${pergunta1('parede')}`; }
  if (blocos.every((b) => !b.ficheiros.length) && S.lente !== 'volta') return 'O desenho está de pé. Se já há código, diga em que pasta está cada bloco, para o comparar.';
  if (!N().pareceres?.[paiAgora() || 'topo'] && blocos.length > 1 && S.lente !== 'volta') return 'O desenho está de pé. Peça uma crítica: a IA faz perguntas, e a resposta é sua.';
  return S.lente === 'volta' && !paiAgora() ? 'O desenho está de pé. Passe às aplicações.' : 'O desenho está de pé. Compare-o com o código, ou desça a um bloco.';
}

// ---- o quadro -------------------------------------------------------------------------
/** O quadro que está aberto: `texto` é o que lá está, `base` o que já se guardou. */
let mesaAberta = null;
const contornoDe = (pai) => (pai ? bloco(pai)?.nome : S.d.projecto?.name) || 'O nosso sistema';
const chaveQuadro = () => `${S.pid}/${paiAgora() || S.lente}/${olhar()?.id || ''}`;
const alvoQuadro = () => JSON.stringify(C4.paraQuadro(N(), { pai: paiAgora(), lente: S.lente, nome: contornoDe(paiAgora()), acessos: olhar()?.acessos || null }));
/** Prepara o quadro do nível em que se está. Se outra pessoa (ou outro botão) o mudou, volta a lê-lo. */
function prepararQuadro() {
  const chave = chaveQuadro();
  const alvo = alvoQuadro();
  if (mesaAberta?.chave === chave && (mesaAberta.alvo === alvo || mesaAberta.relogio || mesaAberta.aGuardar)) return;
  const casa = mesaAberta?.chave === chave ? mesaAberta.casa : document.createElement('div');
  casa.className = 'casa-quadro';
  mesaAberta = { chave, casa, alvo, texto: alvo, base: alvo, mapa: {}, pid: S.pid, pai: paiAgora(), lente: S.lente, contorno: contornoDe(paiAgora()), ler: Boolean(olhar()), porMontar: true, relogio: 0, aGuardar: false };
}
/** Põe o quadro no sítio, depois de a página se desenhar. É sempre o mesmo elemento: não se perde o zoom nem o que se escreve. */
function ligarMesa(tinhaFoco = null) {
  const sitio = document.querySelector('[data-mesa]');
  if (!sitio || !mesaAberta) return;
  sitio.replaceWith(mesaAberta.casa);
  if (tinhaFoco && mesaAberta.casa.contains(tinhaFoco)) tinhaFoco.focus({ preventScroll: true });
  if (!mesaAberta.porMontar) { if (mesaAberta.placa && mesaAberta.acesos !== acesos(mesaAberta).join()) montarQuadro(mesaAberta); else mesaAberta.placa?.refresh(); return; }
  const q = mesaAberta;
  q.porMontar = false;
  if (!q.casa.firstChild) q.casa.innerHTML = '<p class="espera">A abrir o quadro…</p>';
  const primeira = !window.DiagramCanvas;
  correr(async () => {
    await comQuadro();
    if (q !== mesaAberta) return;
    if (!q.casa.querySelector('.dgc')) q.casa.innerHTML = '';
    montarQuadro(q);
    if (primeira) desenhar();
  });
}
/** Os blocos de que a IA está a perguntar, com os ids do quadro. */
const noQuadroId = (q, id) => Object.keys(q.mapa).find((k) => q.mapa[k] === id) || id;
const acesos = (q) => (criticasAqui()[0]?.blocos || []).map((id) => noQuadroId(q, id));
function montarQuadro(q) {
  q.acesos = acesos(q).join();
  const nivel = C4.nivelDe(q);
  const eu = (id) => bloco(q.mapa[id] || id);
  q.placa = window.DiagramCanvas.mount(q.casa, {
    key: q.chave, text: q.texto, editable: !q.ler && !N().cliente, tall: true, level: nivel, noun: ['', 'Pessoa ou sistema', 'Aplicação', 'Peça'][nivel], kinds: C4.TIPOS[nivel], marks: acesos(q),
    name: contornoDe(q.pai),
    onChange: (t) => { q.texto = t; clearTimeout(q.relogio); q.relogio = setTimeout(() => correr(() => guardarQuadro(q)), 700); dizerGuardado(q); },
    onPart: (x) => { S.sel = x.kind === 'node' ? q.mapa[x.id] || x.id : ''; },
    opens: (id) => id === C4.SISTEMA || eu(id)?.tipo === 'sistema' || Boolean(eu(id)) && !DE_FORA.includes(eu(id).tipo),
    onInside: (id) => correr(() => descer(eu(id) || { tipo: 'sistema' })),
    panel: (pick) => painelBloco(pick?.kind === 'node' ? eu(pick.id) : null, pick),
    onPanel: (ev) => { const b = ev.type === 'click' && ev.target.closest('[data-qb]'); const x = b && bloco(S.sel); if (x) correr(() => { const [o, v] = b.dataset.qb.split(':'); return NO_PAINEL[o](x, v); }); },
  });
  dizerGuardado(q);
}
const dizerGuardado = (q) => { const el = document.querySelector('[data-guardado]'); if (el && q === mesaAberta) el.textContent = q.relogio || q.aGuardar ? 'A guardar…' : 'Guardado'; };
/** Guarda o que mudou no quadro, sem voltar a desenhar o que se está a escrever. */
async function guardarQuadro(q = mesaAberta) {
  if (!q || q.ler || q.texto === q.base) { if (q) { clearTimeout(q.relogio); q.relogio = 0; dizerGuardado(q); } return; }
  clearTimeout(q.relogio);
  q.relogio = 0;
  // Um nome a meio: espera-se que se acabe de escrever, para não guardar «Nova parte».
  if (q.casa.querySelector('.dgc-type') || q.aGuardar) { q.relogio = setTimeout(() => correr(() => guardarQuadro(q)), 700); return; }
  if (S.pid !== q.pid) return;
  const texto = q.texto;
  // Um bloco novo ganha aqui o id que fica para sempre; o quadro continua com o seu.
  for (const c of JSON.parse(texto).components) if (!q.mapa[c.id] && !bloco(c.id) && !/^blc_/.test(c.id)) q.mapa[c.id] = `blc_${crypto.randomUUID().slice(0, 8)}`;
  const args = C4.mudancas(q.base, texto, { n: N(), pai: q.pai, lente: q.lente, mapa: q.mapa, contorno: q.contorno });
  q.aGuardar = true;
  const setas = JSON.stringify(N().alertas);
  dizerGuardado(q);
  try {
    if (args) {
      const r = await mudar('quadro_guardar', args, { quieto: true });
      for (const [de, para] of Object.entries(r.mapa || {})) for (const [k, v] of Object.entries(q.mapa)) if (v === de) q.mapa[k] = para;
      if (r.recusados?.length) { avisar(r.aviso); q.refazer = true; }
      if (JSON.stringify(N().alertas) !== setas) q.refazer = true; // o «!» na seta aparece, ou sai
    }
    q.base = texto;
  } catch (e) {
    mesaAberta = null;
    desenhar();
    throw e;
  } finally { q.aGuardar = false; }
  if (q !== mesaAberta) return;
  q.alvo = q.refazer ? '' : alvoQuadro();
  q.refazer = false;
  dizerGuardado(q);
  if (!q.casa.contains(document.activeElement) || document.activeElement.closest('.dgc-stage')) desenhar(); else q.placa?.refresh();
}
/** Antes de sair do nível: o que falta guardar vai já. */
const largarQuadro = async () => { if (mesaAberta?.relogio) { document.activeElement?.blur?.(); await guardarQuadro(mesaAberta); } };

/** O que o quadro não sabe de um bloco: com quem fala, o código, e para onde se vai a partir dele. */
function painelBloco(b, pick) {
  if (!pick) return '';
  if (pick.kind === 'edge') return '<p class="ios-footnote">O tipo de relação diz como as duas partes se falam. Aparece na linha, entre parênteses.</p>';
  if (!b) return '<p class="ios-footnote">A guardar…</p>';
  const nomes = (l) => l.map((id) => bloco(id)?.nome).filter(Boolean).map(h).join(', ');
  const usa = nomes(N().ligacoes.filter((l) => l.de === b.id).map((l) => l.para));
  const usado = nomes(N().ligacoes.filter((l) => l.para === b.id).map((l) => l.de));
  const botao = (k, t) => `<button type="button" class="btn tiny" data-qb="${k}">${h(t)}</button>`;
  const fora = DE_FORA.includes(b.tipo);
  const dentro = N().blocos.filter((x) => x.pai === b.id).length;
  const papel = C4.papelDe(b);
  const papeis = b.tipo === 'sistema' || b.tipo === 'pessoa' ? '' : `<section class="bx-sec bx-papel"><p class="ios-footnote"><b>Que papel tem?</b></p><div class="papeis">${C4.PAPEIS.slice().reverse().map(([k, n, diz]) => `<button type="button" class="btn tiny p-${k}" data-qb="papel:${k}" aria-pressed="${papel === k}" title="${h(diz)}">${h(n)}</button>`).join('')}</div></section>`;
  const f = fioAgora();
  const m = f.modulo(f.moduloDe(`bloco:${b.id}`));
  const nomes1 = (t, max = 3) => { const l = m.itens[t].filter((y) => y.de !== 'talvez'); return l.length ? `<p class="ios-footnote"><b>${Fio.TIPOS.find(([k]) => k === t)[1]}</b> ${l.slice(0, max).map((y) => h(curto(semMarcas(f.nos.get(y.id).nome), 80))).join('; ')}${l.length > max ? `; e mais ${l.length - max}` : ''}</p>` : ''; };
  const porque = m ? `<section class="bx-sec">${['razao', 'regra', 'jornada', 'requisito', 'decisao'].map((t) => nomes1(t)).join('') || '<p class="ios-footnote">Ainda ninguém disse para que serve.</p>'}${botao('modulo', 'Ver do porquê ao código')}</section>` : '';
  return `${porque}${papeis}<section class="bx-sec">${usa ? `<p class="ios-footnote"><b>Precisa de</b> ${usa}</p>` : ''}${usado ? `<p class="ios-footnote"><b>É preciso para</b> ${usado}</p>` : ''}${fora ? '' : `<p class="ios-footnote"><b>Código</b> ${h(b.ficheiros.join(', ') || 'por dizer')}</p>`}
${b.tipo === 'sistema' ? botao('dentro', 'Ver as aplicações') : fora ? '' : `${botao('dentro', dentro ? `Ver por dentro: ${conta(dentro, 'peça', 'peças')}` : 'Desenhar por dentro')}${b.ficheiros.length ? botao('codigo', 'Ver o código (nível 4)') : ''}${botao('pastas', b.ficheiros.length ? 'Mudar onde está o código' : 'Dizer onde está o código')}`}
${!b.pai && !b.sub && b.tipo === 'aplicacao' ? botao('sub', 'Tornar subprojecto') : ''}</section>`;
}
const NO_PAINEL = {
  modulo: async (b) => { await largarQuadro(); return irMapa(fioAgora().moduloDe(`bloco:${b.id}`)); },
  papel: async (b, papel) => { await largarQuadro(); return mudar('bloco_editar', { id: b.id, papel }, { calado: true }); },
  dentro: (b) => descer(b),
  codigo: (b) => explorarCodigo(b),
  pastas: (b) => janela(b.nome, [{ id: 'ficheiros', nome: 'Onde está o código', tipo: 'texto', linhas: 4, valor: b.ficheiros.join('\n'), ajuda: 'Uma pasta ou um ficheiro por linha. Exemplo: src/agenda' }], (v) => mudar('bloco_editar', { id: b.id, ficheiros: v.ficheiros.split('\n') })),
  sub: (b) => tornarSub(b),
};
/** Um nível abaixo: do sistema aos contentores, de um contentor aos seus componentes. */
async function descer(b) {
  if (b.tipo === 'sistema') return irNivel('apps')();
  await largarQuadro();
  return entrar(b);
}
const irNivel = (lente) => async () => { await largarQuadro(); return ir({ pag: 'Desenho', sub: '', lente, pai: '', sel: '', comp: null, vista: 'guiado' }); };
function entrar(b) {
  // Só se desce a um bloco depois de dizer, numa frase, o que faz: por dentro ninguém o vai adivinhar.
  if (!b.frase && !DE_FORA.includes(b.tipo) && !N().blocos.some((x) => x.pai === b.id)) return janela(`O que faz «${b.nome}»?`, [{ id: 'frase', nome: 'Numa frase, para quem não o conhece', padrao: 'livre', obrigatorio: true, ajuda: 'Exemplo: guarda as horas, e não deixa marcar duas vezes a mesma.' }], async (v) => { await mudar('bloco_editar', { id: b.id, frase: v.frase }, { calado: true }); document.getElementById('janela').close(); entrar(bloco(b.id)); }, { botao: 'Guardar e descer', texto: 'Se não couber numa frase, talvez sejam dois.' });
  const s = N().subs.find((x) => x.id === b.sub);
  if (s && !b.pai) ir({ sub: s.id, pai: '', sel: '', comp: null });
  else ir({ pai: b.id, sel: '', comp: null });
}

const editarBloco = (b) => janela(b.nome, [
  { id: 'nome', nome: 'Nome', valor: b.nome, obrigatorio: true },
  { id: 'frase', nome: 'O que faz, numa frase', valor: b.frase },
  { id: 'tecnologia', nome: 'Com que é feito', valor: b.tecnologia, ajuda: 'Exemplo: Node e Express' },
  ...(b.pai ? [] : [{ id: 'tipo', nome: 'O que é', tipo: 'escolha', valor: b.tipo, opcoes: Object.entries(NOMES_TIPO).filter(([k]) => k !== 'peca') }]),
  ...(DE_FORA.includes(b.tipo) ? [] : [{ id: 'ficheiros', nome: 'Onde está o código', tipo: 'texto', linhas: 3, valor: b.ficheiros.join('\n'), ajuda: 'Uma pasta ou um ficheiro por linha. Exemplo: src/agenda' }]),
], (v) => mudar('bloco_editar', { id: b.id, ...v, ...(v.ficheiros !== undefined ? { ficheiros: v.ficheiros.split('\n') } : {}) }));

const comecarDoZero = () => { const l = blocosAgora().filter((b) => !b.sub); if (!l.length) throw new Error('Não há blocos para tirar. Os subprojectos apagam-se em Hoje.'); confirmar('Começar este desenho do zero?', `${conta(l.length, 'bloco vai', 'blocos vão')} para o lixo, e podem voltar durante 30 dias.${blocosAgora().some((b) => b.sub) ? ' Os subprojectos ficam.' : ''}`, async () => { S.sel = ''; for (const b of l) await mudar('bloco_apagar', { id: b.id }, { calado: true }); }, 'Começar do zero'); };
const reporDesenho = () => { const d = N().desenhos.find((x) => x.pai === paiAgora()); if (!d) throw new Error('Ainda não guardou nenhuma versão deste desenho. Guarde-a em «Comparar, criticar, e versões», debaixo do desenho.'); confirmar(`Voltar à versão ${d.v}?`, 'O que juntou depois vai para o lixo.', () => mudar('desenho_repor', { pai: d.pai, v: d.v }), 'Repor'); };
const guardarDesenho = () => janela('Guardar esta versão do desenho', [{ id: 'motivo', nome: 'Porque mudou?', obrigatorio: true }, { id: 'nomes', tipo: 'ideia' }, { id: 'juntas', tipo: 'ideia' }], (v) => mudar('desenho_guardar', { pai: paiAgora(), motivo: v.motivo }));
const guardarVista = (quem = olhar()) => janela('Guardar esta vista', [{ id: 'nome', nome: 'Nome', obrigatorio: true, valor: quem ? `O que vê ${quem.nome}` : '' }], (v) => mudar('vista_criar', { nome: v.nome, pai: paiAgora(), pessoa: quem?.id || '' }), { texto: 'Fica na lista de vistas. Usa os mesmos blocos: mudar um nome muda-o em todas.' });
const RELACOES = [['usa', 'usa'], ['chama', 'chama e espera resposta'], ['envia', 'envia sem esperar'], ['avisa', 'avisa quando acontece'], ['le', 'lê'], ['escreve', 'lê e escreve'], ['autentica', 'dá ou confirma acesso'], ['importa', 'usa o código de'], ['publica', 'mostra ou publica']];
const camposRelacao = (l) => [{ id: 'tipo', nome: 'Que tipo de relação é?', tipo: 'escolha', valor: l.tipo || 'usa', opcoes: RELACOES }, { id: 'frase', nome: 'Para quê?', valor: l.frase, obrigatorio: true, ajuda: 'Exemplo: ver que horas estão livres' }, { id: 'como', nome: 'Como?', valor: l.como, ajuda: 'Exemplo: HTTPS, SQL. Pode ficar em branco.' }];
const dizerRelacao = (l) => [RELACOES.find(([k]) => k === C4.tipoDe(l, bloco(l.de), bloco(l.para)))?.[1], l.como].filter(Boolean).join(', ');
const novaLigacao = () => { const l = N().blocos.filter((b) => b.pai === paiAgora()).map((b) => [b.id, b.nome]); if (l.length < 2) throw new Error('Desenhe primeiro dois blocos.'); janela('Nova ligação', [{ id: 'de', nome: 'Quem precisa', tipo: 'escolha', opcoes: l }, { id: 'para', nome: 'De quem', tipo: 'escolha', opcoes: l, valor: l[1][0] }, ...camposRelacao({})], (v) => { if (N().ligacoes.some((x) => x.de === v.de && x.para === v.para)) throw new Error('Essa ligação já existe.'); return mudar('ligacao_trocar', v); }, { botao: 'Ligar' }); };
const irComparar = (b = null) => async () => { if (b) entrar(b); await ir({ vista: 'guiado' }); await comparar(); };

// ---- o primeiro desenho da IA: vê-se inteiro, tira-se o que não serve, e só depois entra ----
/** O desenho proposto junto ao que já existe, na forma que o quadro lê. */
function comProposta(p) {
  const pai = p.pai;
  const vai = new Set(p.blocos.filter((b) => !b.fora).map((b) => b.chave));
  return { ...N(), quadros: {}, blocos: [...N().blocos, ...p.blocos.filter((b) => !b.fora).map((b) => ({ ...b, id: b.chave, pai, ficheiros: [], tecnologia: '', grupo: '', sub: '' }))],
    ligacoes: [...N().ligacoes, ...p.ligacoes.filter((l) => (vai.has(l.de) || bloco(l.de)) && (vai.has(l.para) || bloco(l.para))).map((l) => ({ ...l, tipo: '', como: '', linha: '' }))] };
}
/** Antes de a IA desenhar, vê-se o que ela vai usar, e escolhe-se (mesa.js). */
const pedirDesenho = () => { const b = bloco(paiAgora()); return abrirMesa({ saida: 'desenho', pai: paiAgora(), modulo: b ? `bloco:${b.id}` : '', texto: b ? `Desenha as peças de dentro de «${b.nome}».` : N().blocos.length ? 'Desenha o que falta no projecto.' : 'Desenha as partes do projecto: quem usa, as aplicações, os dados e os serviços de fora.' }); };
const outroDesenho = (mais) => { ME.texto = `${ME.texto.trim()} O desenho anterior não servia: ${mais}`; ME.mao = ''; S.ecra = null; abrirEcra('Pedir à IA', ecraMesa); };
function verPropostaDesenho(p) {
  const onde1 = p.pai ? `Dentro de ${bloco(p.pai)?.nome}` : 'As partes do sistema';
  const nome = (id) => p.blocos.find((b) => b.chave === id)?.nome || bloco(id)?.nome || '?';
  const ficam = () => p.blocos.filter((b) => !b.fora);
  const previa = async () => {
    const casa = document.getElementById('previa');
    if (!casa) return;
    await comQuadro();
    if (!casa.isConnected) return;
    window.DiagramCanvas.mount(casa, { key: `proposta-${Date.now()}`, text: JSON.stringify(C4.paraQuadro(comProposta(p), { pai: p.pai, lente: 'apps', nome: onde1 })), editable: false, tall: true, level: p.pai ? 3 : 2 });
  };
  const mudarBloco = (b) => janela(b.nome, [{ id: 'nome', nome: 'Nome', valor: b.nome, obrigatorio: true }, { id: 'frase', nome: 'O que faz, numa frase', valor: b.frase, obrigatorio: true }, ...(b.tipo === 'pessoa' ? [] : [{ id: 'papel', nome: 'Que papel tem?', tipo: 'escolha', valor: b.papel, opcoes: [['', 'Ainda não sei'], ...C4.PAPEIS.slice().reverse().map(([k, n]) => [k, n])] }])], (v) => { Object.assign(b, v, { mudado: true }); desenhar(); });
  const por = async () => {
    const vai = new Set(ficam().map((b) => b.chave));
    if (!vai.size) throw new Error('Tirou os blocos todos. Peça outro desenho, ou volte atrás.');
    const mexeu = p.blocos.filter((b) => b.fora).map((b) => `Tirou «${b.nome}».`).concat(ficam().filter((b) => b.mudado).map((b) => `Ficou «${b.nome}: ${b.frase}».`)).join(' ');
    respostaIA(p, true, mexeu ? { final: mexeu } : {});
    await mudar('blocos_importar', { blocos: ficam().map((b) => ({ id: b.chave, nome: b.nome, frase: b.frase, tipo: b.tipo, papel: b.papel, forma: b.forma, pai: p.pai })), ligacoes: p.ligacoes.filter((l) => (vai.has(l.de) || bloco(l.de)) && (vai.has(l.para) || bloco(l.para))) }, { calado: true });
    S.ecra = null;
    await ir({ pag: 'Desenho', vista: 'guiado', ...(p.pai ? {} : { lente: 'apps' }) });
    avisar('Está no quadro. Mude o que quiser: agora o desenho é seu.');
  };
  abrirEcra('O desenho que a IA propõe', () => {
    setTimeout(() => correr(previa), 0);
    return cartao(`<p>${h(onde1)}. Nada entrou ainda. Leia o desenho, tire o que não serve, e só depois o ponha no quadro.</p>${p.porAcertar.length ? `<p class="av"><b>Ainda por acertar:</b> ${p.porAcertar.map(h).join(' ')}</p>` : ''}<div id="previa" class="previa"></div>`)
      + cartao(`<h3>${conta(ficam().length, 'bloco', 'blocos')}, e de onde vem cada um</h3>${linhas(p.blocos.map((b) => ({ id: `pd${b.chave}`, nome: b.nome, desc: `${b.frase}.`, estado: b.fora ? 'Não entra' : b.tipo === 'pessoa' ? 'Pessoa' : C4.nomePapel(b.papel) || 'Falta dizer o papel', corpo: () => `<p class="m">Vem de: ${h(b.porque)}</p><p class="m">${h(p.ligacoes.filter((l) => l.de === b.chave).map((l) => `Precisa de ${nome(l.para)}${l.frase ? `: ${l.frase}` : ''}`).join('. ') || 'Não precisa de nenhum outro.')}</p>`, accoes: [ac('Mudar', () => mudarBloco(b)), ac(b.fora ? 'Voltar a pôr' : 'Tirar', () => { b.fora = !b.fora; desenhar(); })] })))}`)
      + (p.duvidas.length ? cartao(`<h3>Antes de construir, falta saber</h3>${linhas(p.duvidas.map((d, i) => ({ id: `dv${i}`, nome: d, accoes: [ac('Guardar em Perguntas', async () => { await pedir(`${P()}/questions`, { method: 'POST', body: { question: d, context: 'Do desenho proposto pela IA', status: 'open' } }, 'Guardada em Perguntas.', 'projecto'); }), ac('Preparar a decisão', () => prepararOpcoes(d))] })))}`, 'foco') : '')
      + `<div class="fila">${bt('Pôr no meu desenho', por, 'p')}${naoServe(p, outroDesenho, 'Não serve, pedir outro')}</div>`;
  });
}

const TIPO_CRITICA = { mistura: 'Duas coisas num bloco?', circulo: 'Um círculo', direccao: 'Quem depende de quem', falta: 'Falta alguma coisa?', sozinho: 'Um bloco sozinho', nome: 'O nome diz o que faz?' };
const criticasAqui = (estadoC = 'aberta') => lista(N().criticas).filter((c) => c.pai === paiAgora() && (estadoC === 'aberta') === (c.estado === 'aberta'));
/** O engenheiro já desenhou: agora a IA pergunta. Não desenha nem dá a resposta. */
async function criticar() {
  await largarQuadro();
  avisar('A IA está a ler o seu desenho…');
  const r = await api(`${Q()}/nova/criticar`, { method: 'POST', body: { pai: paiAgora() } });
  S.d.nova = r.nova;
  S.runCrit = r.runId;
  esquecer('historico', 'tarefas', 'medidas');
  avisar(r.aviso);
  await carregar();
  document.querySelector('.parecer')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
/** Uma pergunta de cada vez, com os blocos de que fala acesos na mesa. */
function parecer() {
  const p = N().pareceres?.[paiAgora() || 'topo'];
  if (!p) return '';
  const abertas = criticasAqui();
  const dadas = criticasAqui('respondida');
  const mudou = N().impressoes?.[paiAgora() || 'topo'] !== p.desenho;
  const c = abertas[0];
  const historia = dadas.length ? `<details><summary>${conta(dadas.length, 'pergunta já respondida', 'perguntas já respondidas')}</summary>${dadas.map((x) => `<p class="m"><b>${h(x.pergunta)}</b> ${x.estado === 'mudei' ? 'Mudou o desenho' : 'Está certo assim'}${x.resposta ? `: ${h(x.resposta)}` : '.'}</p>`).join('')}</details>` : '';
  if (!c) return cartao(`<h3>${mudou ? 'O desenho mudou desde a última crítica' : 'Sem perguntas por responder'}</h3>${p.forte ? `<p>O que está bem: ${h(p.forte)}</p>` : ''}${mudou ? bt('Pedir outra crítica', criticar, 's') : ''}${historia}`, `parecer ${mudou ? '' : 'verde'}`);
  const nomes = c.blocos.map((id) => bloco(id)).filter(Boolean);
  return cartao(`<p class="m">A IA pergunta, ${abertas.length === 1 ? 'só falta esta' : `faltam ${abertas.length}`}. ${h(TIPO_CRITICA[c.tipo] || '')}</p><h2>${h(c.pergunta)}</h2><p>Porque pergunta: ${h(c.porque)}</p>
<div class="fila">${nomes.map((b) => bt(`Ver ${b.nome}`, () => { mesaAberta?.placa?.focusOn({ kind: 'node', id: noQuadroId(mesaAberta, b.id) }); mesaAberta?.casa.scrollIntoView({ block: 'center' }); })).join('')}</div>
<div class="fila">${bt('Já mudei o desenho', () => janela('O que mudou?', [{ id: 'resposta', nome: 'Numa frase', ajuda: 'Pode deixar em branco.' }], (v) => { respostaIA({ runId: S.runCrit }, true); return mudar('critica_responder', { id: c.id, estado: 'mudei', resposta: v.resposta }); }), 'p')}${bt('Está certo assim, porque…', () => janela(c.pergunta, [{ id: 'resposta', nome: 'Porque está certo assim?', tipo: 'texto', obrigatorio: true, ajuda: 'Fica escrito. A IA não volta a perguntar o mesmo.' }], (v) => mudar('critica_responder', { id: c.id, estado: 'certo', resposta: v.resposta })), 's')}${naoServe({ runId: S.runCrit }, (motivo) => mudar('critica_responder', { id: c.id, estado: 'certo', resposta: `A pergunta não ajudava: ${motivo}` }, { calado: true }), 'Esta pergunta não ajuda')}</div>${historia}`, 'ouro parecer');
}

async function comparar() {
  await largarQuadro();
  avisar('A ler o código…');
  const r = await api(`${Q()}/nova/comparar?pai=${encodeURIComponent(paiAgora())}`);
  if (r.porDizer) return dizerOndeEsta(r.porDizer);
  S.comp = { pai: paiAgora(), ...r };
  avisar(`Li ${S.comp.ficheirosLidos} ficheiros.`);
  desenhar();
}

/** Neste nível ninguém disse onde está o código. A plataforma propõe, a pessoa confirma, e a comparação segue. */
function dizerOndeEsta({ pecas, dentro }) {
  const cima = bloco(paiAgora());
  const nome = cima ? `«${cima.nome}»` : 'este desenho';
  if (!pecas.length) {
    if (cima && !dentro.length) return janela(`Onde está o código de ${nome}?`, [{ id: 'f', nome: 'Pastas ou ficheiros, um por linha', tipo: 'texto', linhas: 3, padrao: '', obrigatorio: true, ajuda: 'Exemplo: src/agenda' }], async (v) => { await mudar('bloco_editar', { id: cima.id, ficheiros: linhasTexto(v.f) }, { calado: true }); return desenhoDoCodigo(); }, { botao: 'Continuar', texto: 'Ainda não há peças aqui dentro para comparar. Com a pasta, a plataforma propõe-as.' });
    avisar(`Ainda não há peças dentro de ${nome} para comparar. Pode criá-las a partir das pastas.`);
    return desenhoDoCodigo();
  }
  const achou = pecas.filter((p) => p.ficheiros.length).length;
  return janela(`Onde está o código de ${nome}?`, pecas.map((p) => ({ id: `f:${p.id}`, nome: p.nome, tipo: 'texto', linhas: 2, padrao: '', valor: p.ficheiros.join('\n'), ajuda: p.de ? (p.de === 'o nome' ? 'Sugeri pelo nome. Confirme.' : `Vem d${p.de}. Confirme.`) : 'Não encontrei nada com este nome. Pode ficar em branco.' })), async (v) => {
    const ditos = pecas.map((p) => ({ id: p.id, ficheiros: linhasTexto(v[`f:${p.id}`]) })).filter((p) => p.ficheiros.length);
    if (!ditos.length) throw new Error('Diga pelo menos onde está o código de uma peça.');
    for (const p of ditos) await mudar('bloco_editar', p, { calado: true });
    // Se a leitura falhar, a janela fica aberta e diz porquê.
    return comparar();
  }, { botao: 'Guardar e comparar', texto: `${achou ? `Encontrei um sítio provável para ${achou} de ${pecas.length}.` : 'Os nomes das peças não aparecem nos nomes dos ficheiros.'} Uma pasta ou um ficheiro por linha.${dentro.length ? ` ${cima.nome} está em ${dentro.slice(0, 3).join(', ')}.` : ''}` });
}

const onde = (o) => lista(o).map((x) => `${x.ficheiro}${x.linha ? `, linha ${x.linha}` : ''}`).join('\n');
function diferencas() {
  const c = S.comp;
  if (!c || c.pai !== paiAgora()) return '';
  const nome = (id) => bloco(id)?.nome || '?';
  const resolvida = (l) => N().ligacoes.some((x) => x.de === l.de && x.para === l.para);
  const faltam = c.faltam.filter((l) => !resolvida(l) && !l.fechada);
  const sobram = c.sobram.filter((l) => resolvida(l) && !l.fechada);
  const tarefa = (l, titulo, texto) => async () => {
    await criarTarefa({ titulo, texto });
    l.fechada = true;
    avisar('Tarefa criada em Trabalho.');
    desenhar();
  };
  const nota = [
    `${c.certas} ${c.certas === 1 ? 'ligação do desenho vê-se' : 'ligações do desenho vêem-se'} no código.`,
    lista(c.pelaRede).length ? `${lista(c.pelaRede).length === 1 ? 'Uma passa' : `${c.pelaRede.length} passam`} pela rede ou pela base de dados, e isso não se vê nos ficheiros: não conta como diferença.` : '',
    c.incompleta ? `Só li ${c.ficheirosLidos} de ${c.total} ficheiros${lista(c.porConfirmar).length ? `, e por isso não digo nada de ${conta(c.porConfirmar.length, 'ligação', 'ligações')}` : ''}.` : '',
    c.semFicheiros.length ? `Não comparei ${c.semFicheiros.map(nome).join(', ')}: falta dizer onde está o código.` : '',
    c.semCodigo.length ? `Não encontrei ${c.semCodigo.join(', ')}.` : '',
    'Só vejo o que um ficheiro importa de outro. Serviços passados por um objecto comum não aparecem aqui.',
  ].filter(Boolean).join(' ');
  const aMais = (l) => cartao(`<h3>${h(nome(l.de))} usa ${h(nome(l.para))}, e o desenho não o diz</h3>${l.circulo ? `<p>É um círculo: ${h(nome(l.para))} também precisa de ${h(nome(l.de))}${directo(l) ? '' : ', por outros blocos'}. Mudar um pode partir o outro.</p>` : ''}<p class="m">No código: ${h(onde(l.onde).split('\n').slice(0, 2).join('; '))}${l.vezes > 2 ? `, e mais ${l.vezes - 2}` : ''}</p><div class="fila junta">${bt('Mudar o código', tarefa(l, `Tirar a dependência de ${nome(l.de)} para ${nome(l.para)}`, `O desenho diz que «${nome(l.de)}» não precisa de «${nome(l.para)}», mas o código usa-o:\n\n${onde(l.onde)}\n\nPronto quando: a comparação já não mostra esta ligação, e os testes passam.`), 's')}${bt('Juntar ao meu desenho', () => mudar('ligacao_trocar', { de: l.de, para: l.para }), 's')}</div>`);
  const aMenos = (l) => cartao(`<h3>O desenho diz que ${h(nome(l.de))} precisa de ${h(nome(l.para))}, e não o encontrei no código</h3><div class="fila">${bt('Tirar do desenho', () => mudar('ligacao_trocar', { de: l.de, para: l.para }), 's')}${bt('Falta no código', tarefa(l, `Ligar ${nome(l.de)} a ${nome(l.para)}`, `O desenho prevê que «${nome(l.de)}» use «${nome(l.para)}», e isso ainda não existe no código.`), 's')}${bt('Está certo assim', () => { l.fechada = true; desenhar(); }, 's')}</div>`);
  // Um círculo pesa mais do que uma ligação que só falta escrever. Ninguém revê cem de uma vez.
  const directo = (l) => [...c.faltam, ...N().ligacoes].some((x) => x.de === l.para && x.para === l.de);
  const peso = (l) => (directo(l) ? 0 : l.circulo ? 1 : 2);
  const todas = [...faltam.sort((a, b) => peso(a) - peso(b)), ...sobram];
  const mostra = c.mostra || 3;
  return cartao(`<h3>${faltam.length + sobram.length ? `${conta(faltam.length + sobram.length, 'diferença', 'diferenças')}. Quem tem razão?` : 'O desenho e o código dizem o mesmo'}</h3><p class="m">${h(nota)}</p>`)
    + todas.slice(0, mostra).map((l) => (l.onde ? aMais(l) : aMenos(l))).join('')
    + (todas.length > mostra ? cartao(`<p>Mostrei as ${mostra} que mais pesam. Resolva estas primeiro.</p>${bt(`Ver mais ${Math.min(10, todas.length - mostra)}`, () => { c.mostra = mostra + 10; desenhar(); }, 's')}`) : '');
}

/** As mesmas aplicações, pelas pastas onde está o seu código. */
function ondeCorre() {
  const cabeca = '<h2>Onde corre cada aplicação</h2><p>O que há de cada aplicação em cada parte do código?</p>';
  const apps = N().blocos.filter((b) => !b.pai && b.ficheiros.length && !DE_FORA.includes(b.tipo));
  if (!apps.length) return cartao(`${cabeca}<p class="m">Aparece quando cada aplicação disser em que pastas está o seu código. Diga-o no bloco, em «Mais sobre este bloco».</p>${bt('Ir às aplicações', irNivel('apps'), 'p')}`);
  // Quando está tudo na mesma pasta, a linha útil é a de baixo.
  const n = new Set(apps.flatMap((b) => b.ficheiros.map((f) => f.split('/')[0]))).size > 1 ? 1 : 2;
  const chave = (f) => f.split('/').slice(0, n).join('/');
  const pastas = [...new Set(apps.flatMap((b) => b.ficheiros.map(chave)))].sort();
  return cartao(`${cabeca}<div class="tabela"><table><thead><tr><th scope="col">Onde</th>${apps.map((b) => `<th scope="col">${h(b.nome)}</th>`).join('')}</tr></thead><tbody>${pastas.map((p) => `<tr><th scope="row">${h(p)}</th>${apps.map((b) => `<td>${b.ficheiros.filter((f) => chave(f) === p).map((f) => h(f.split('/').slice(n).join('/') || 'tudo')).join('<br>') || 'nada'}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p>A mesma aplicação aparece em vários sítios. Por isso há duas vistas: uma diz o que ela faz, a outra diz onde está.</p>`);
}

/** Contentores para escolher (nível 3). O nível 4 tem a sua página: codigo.js. */
function escolherBloco() {
  const l = N().blocos.filter((b) => !DE_FORA.includes(b.tipo) && !b.pai);
  return cartao(`<h2>Que aplicação quer abrir?</h2>${l.length ? `<div class="grande">${l.map((b) => { const n = N().blocos.filter((x) => x.pai === b.id).length; return `<button type="button" class="o" ${faz(() => entrar(b))}><b>${h(b.nome)}</b><br><span class="m">${h(n ? conta(n, 'peça', 'peças') : 'Por desenhar')}</span></button>`; }).join('')}</div>` : `<p>Desenhe primeiro as aplicações, no nível 2.</p>${bt('Ir ao nível 2', irNivel('apps'), 'p')}`}`);
}
/** Os diagramas do repositório que são deste nível: abrem no mesmo quadro. */
function doRepositorio(nivel) {
  if (S.sub || !window.ArchifyDiagram) return '';
  const l = diagramasDoRepo().filter((d) => window.ArchifyDiagram.layerOf(d.file, d.title, d.kind) === nivel);
  return cartao(`<details ><summary>Diagramas do repositório neste nível: ${l.length}</summary><p class="m">Ficheiros em yourlab/diagrams. Abrem no mesmo quadro, e guardam-se no repositório.</p><div class="fila junta">${l.map((d) => bt(d.title, () => abrirFicheiro(d.file, d.title))).join('')}${bt('Novo diagrama', novoNoQuadro, 's')}</div></details>`);
}
const LEGENDA = [['', 'usa, chama ou lê'], ['forte', 'lê e escreve'], ['trac', 'envia ou avisa, sem esperar'], ['seg', 'dá ou confirma acesso']];

function mesa() {
  return trilhoDesenho() + (S.dq === 'neg' ? negocioNoDesenho() : S.dq === 'seq' ? sequenciasNoQuadro() : (linhaLeitura() || linhaAcerto()) + mesaPartes());
}
function mesaPartes() {
  const pai = paiAgora();
  const nivel = C4.nivelDe({ pai, lente: S.lente });
  const topo = !pai && !S.sub;
  const quem = olhar();
  const passos = [];
  for (let b = bloco(pai); b; b = bloco(b.pai)) passos.unshift(b);
  const escolhido = bloco(S.sel);
  // Do nível 2, carregar em «Componentes» abre logo o contentor que estiver escolhido.
  const irA = (x) => async () => { await largarQuadro(); if (x.n === 3 && nivel === 2 && escolhido && !escolhido.pai && !DE_FORA.includes(escolhido.tipo)) return entrar(escolhido); if (x.n === 4 && escolhido?.ficheiros?.length) return explorarCodigo(escolhido); return irNivel(x.lente)(); };
  const corre = topo && S.lente === 'corre';
  const barra = `<nav class="niveis vai-barra" aria-label="Nível C4">${C4.NIVEIS.map((x) => `<button type="button" aria-pressed="${!corre && x.n === nivel}" title="Nível ${x.n}${x.c4 ? `, ${x.c4}` : ''}" ${faz(irA(x))}>${x.nome}</button>`).join('')}</nav>${passos.length ? `<nav class="fila junta migalhas vai-barra" aria-label="Onde está">${bt(S.d.projecto?.name || 'Sistema', irNivel('volta'))}<span>›</span>${bt('Aplicações', irNivel('apps'))}${passos.map((b, i) => `<span>›</span>${i === passos.length - 1 ? `<b>${h(b.nome)}</b>` : bt(b.nome, () => (b.sub && !b.pai ? ir({ sub: b.sub, pai: '', sel: '', comp: null }) : ir({ pai: b.id, sel: '', comp: null })))}`).join('')}</nav>` : ''}`;
  if (corre) return `${barra}<div>${bt('‹ Voltar às aplicações', irNivel('apps'))}</div>${ondeCorre()}`;
  if (!pai && nivel > 2) return barra + (nivel === 4 ? paginaCodigo() : escolherBloco()) + doRepositorio(nivel);
  prepararQuadro();
  const volta = nivel === 1;
  const blocos = blocosAgora();
  const raiz = S.sub && N().blocos.find((b) => b.sub === S.sub);
  const pes = N().pessoas.find((p) => p.id === S.pessoa);
  const verComo = !volta && N().pessoas.length && (topo || pai === raiz?.id) ? `<label class="fila">Ver como <select data-m="pessoa" class="curta"><option value="">quem constrói (tudo)</option>${N().pessoas.map((p) => `<option value="${h(p.id)}" ${p.id === S.pessoa ? 'selected' : ''}>${h(p.nome)}</option>`).join('')}</select></label>${quem ? bt('Guardar esta vista', () => guardarVista()) : ''}` : '';
  const semBloco = S.sub && !pai;
  // Ver e mexer são dois momentos: as ferramentas só aparecem a quem vem desenhar, ou quando ainda não há nada desenhado.
  const semNada = !blocos.some((b) => !DE_FORA.includes(b.tipo));
  const podeMexer = !quem && !N().cliente;
  const mexer = podeMexer && (S.mexer || semNada);
  return `${barra}${semBloco ? cartao('<p>Este subprojecto ainda não aparece no desenho do projecto.</p>') : `<section class="b mesa-c4 em-foco ${mexer ? '' : 'so-ver'}"><div class="fila entre"><div><h2>${h(volta ? S.d.projecto?.name : pai ? bloco(pai).nome : `Dentro de ${S.d.projecto?.name}`)}</h2><p class="m">${h(C4.NIVEIS[nivel - 1].pergunta)}</p></div><span class="fila junta">${mexer ? verComo : ''}${raiz && pes ? `<b>${h(pes.nome)}: ${h(pes.acessos[raiz.id] || 'não entra')}</b>` : ''}<span class="m" data-guardado role="status" ${mexer ? '' : 'hidden'}></span>${mexer || N().cliente || S.estudio ? '' : bt('Pedir um diagrama', () => abrirMesa({ saida: 'partes', modulo: pai ? `bloco:${pai}` : '' }), 's')}${podeMexer && !semNada ? bt(mexer ? 'Acabar' : 'Editar', () => { S.mexer = !mexer; desenhar(); }, mexer ? 'p' : 's') : ''}</span></div>
${volta && !pai ? '' : cartaoSeta()}
<div data-mesa></div>
${mexer ? `<p class="dica"><b>Agora:</b> ${h(dica(blocos))}</p>` : ''}
${semNada ? `<div class="fila">${bt('Pedir à IA um primeiro desenho', pedirDesenho, 'p')}</div>` : ''}
<details class="dentro1" id="ds-le"><summary>Como se lê</summary>${volta && !pai ? '' : `<div class="fila legenda papeis-leg" aria-label="O papel de cada bloco">${C4.PAPEIS.slice().reverse().map(chipPapel).join('')}</div>`}
<div class="fila legenda" aria-label="O que diz cada linha">${LEGENDA.map(([k, t]) => `<span><i class="${k}"></i>${t}</span>`).join('')}</div></details>
<details class="dentro1" id="ds-mais"><summary>Comparar, criticar, e versões</summary><div class="fila">${volta ? '' : `${bt('Comparar com o código', comparar, 's')}${bt('Pedir uma crítica à IA', criticar, 's')}`}${semNada ? '' : bt('Pedir à IA o que falta desenhar', pedirDesenho, 's')}${topo ? bt('Ver onde corre cada aplicação', irNivel('corre'), 's') : ''}${bt('Guardar como versão', guardarDesenho, 's')}${bt('Repor versão', reporDesenho)}${bt('Começar do zero', comecarDoZero)}</div></details></section>`}${volta ? '' : parecer()}${diferencas()}${doRepositorio(nivel)}${investigar(pai ? `bloco:${pai}` : '')}`;
}

const tornarSub = (b) => confirmar(`Tornar «${b.nome}» um subprojecto?`, 'Passa a ter canvas, desenho e tarefas próprios. Usa o que é decidido no projecto.', async () => {
  await mudar('sub_criar', { nome: b.nome, frase: b.frase, pasta: b.ficheiros[0] || '', bloco: b.id });
}, 'Tornar subprojecto');

async function trazerDiagrama() {
  await ler('pasta');
  const f = lista(S.d.pasta?.workspace?.snapshot?.files).map((x) => x.path || x).filter((x) => /^yourlab\/diagrams\/[\w.-]+\.json$/.test(x));
  if (!f.length) throw new Error(falhou('pasta') || 'Não há diagramas na pasta yourlab/diagrams. Ligue o repositório em Definições e leia-o de novo.');
  janela('Trazer os blocos de um diagrama', [{ id: 'ficheiro', nome: 'Diagrama', tipo: 'escolha', opcoes: f.map((x) => [x, x.split('/').pop().replace('.json', '')]) }], async (v) => {
    const r = await api(`${Q()}/nova/diagrama`, { method: 'POST', body: { ficheiro: v.ficheiro, pai: paiAgora() } });
    S.d.nova = r.nova;
    avisar(r.aviso);
    desenhar();
  }, { botao: 'Trazer', texto: 'Os blocos com o mesmo nome não se repetem: juntam os ficheiros que faltarem.' });
}

// ---- pessoas e acessos -----------------------------------------------------------------
const novaPessoa = () => janela('Novo tipo de pessoa', [
  { id: 'nome', nome: 'Quem é', obrigatorio: true, ajuda: 'Um tipo, não um nome. Exemplo: cliente do salão' },
  { id: 'frase', nome: 'Como entra, e para quê' },
], async (v) => { const r = await mudar('pessoa_criar', v); setTimeout(() => editarAcessos(N().pessoas.find((p) => p.id === r.id)), 0); }, { botao: 'Criar' });
const editarAcessos = (p) => janela(`O que pode fazer ${p.nome}?`, [
  { id: 'nome', nome: 'Nome', valor: p.nome, obrigatorio: true }, { id: 'frase', nome: 'Como entra, e para quê', valor: p.frase },
  ...N().blocos.filter((b) => !b.pai && !DE_FORA.includes(b.tipo)).map((b) => ({ id: `a:${b.id}`, nome: b.nome, valor: p.acessos[b.id] || '', ajuda: 'Uma ou duas palavras: gere, vê, só o seu. Vazio: não entra.' })),
], (v) => mudar('pessoa_editar', { id: p.id, nome: v.nome, frase: v.frase, acessos: Object.fromEntries(Object.entries(v).filter(([k]) => k.startsWith('a:')).map(([k, t]) => [k.slice(2), t])) }));
