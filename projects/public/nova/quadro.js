/**
 * Nova plataforma, o quadro do Canvas: o projecto inteiro em oito caixas (Architecture Inception
 * Canvas, arc42, CC BY-SA 4.0). Uma caixa abre numa janela que se lê de cima para baixo: a ideia, as
 * escolhas e as caixas de dentro. O que falta e o que se escreve à mão têm cada um o seu separador.
 * Ao lado fica o pedido à IA (caixa-pedido.js). Quando há uma proposta à espera do seu sim, a janela
 * mostra só isso, à largura toda, com o antes, o depois e os botões em baixo.
 *
 * É uma vista: não guarda nada de seu. Junta as respostas do canvas, o Desenho, as jornadas, as
 * decisões e o que está em yourlab/ (canvas-model.js), e cada coisa muda-se onde vive. O único
 * texto que se escreve aqui é o de yourlab/canvas.md, com a gravação de qualquer ficheiro.
 * «O que uma mudança afecta» vem do servidor (lib/canvas-impact.js).
 */
/* eslint-disable no-unused-vars, no-undef */
const CM = window.CanvasModel;
/** Onde vai a janela aberta. `aba`: o separador que a pessoa escolheu ('' é o que faz mais falta). `de`: a caixa de fora, quando se desceu a uma de dentro. */
const CX = { id: '', aba: '', ponto: '', de: '', escolhida: '', texto: null, aGravar: false, nota: '', no: '' };

const RISCO = {
  case: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16', func: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', ctx: 'M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14', org: 'M9 3h6v5H9zM3 16h5v5H3zM16 16h5v5h-5zM12 8v4M5.5 16v-4h13v4',
  qual: 'M12 3l2.6 5.6 6 .7-4.4 4.1 1.2 6L12 16.4 6.6 19.4l1.2-6L3.4 9.3l6-.7z', tech: 'M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2', arch: 'M12 3v18M5 5h11l3 2.5L16 10H5zM19 12H8l-3 2.5L8 17h11z', risk: 'M12 4l9 16H3zM12 10v5M12 17.5h.01',
};
const risco = (id) => (RISCO[id] ? `<svg class="cx-risco" viewBox="0 0 24 24" aria-hidden="true"><path d="${RISCO[id]}"></path></svg>` : '');
const nomeCurto = (f) => String(f).replace(/^openspec\/specs\/([^/]+)\/spec\.md$/, '$1').split('/').pop();
const maiuscula = (t) => String(t || '').replace(/^\p{Ll}/u, (l) => l.toUpperCase());

// ---- o que as páginas desta plataforma já dizem ----------------------------------------
/** Que caixa cada pergunta do canvas enche (canvas-guia.js). */
const CAIXA_DE = window.CanvasGuia.RESPOSTAS;
const PRIMEIRAS = ['valor', 'problema', 'promessa', 'essencial', 'parceiros', 'falhar', 'prova', 'custos'];
const frase1 = (t) => (String(t || '').replace(/\s+/g, ' ').trim().match(/^.*?[.!?»](?=\s|$)/) || [String(t || '').trim()])[0];
const bilhete = (title, x = {}) => ({ title, why: '', facts: [], decision: '', open: '', ...x });

/** As escolhas de engenharia que os requisitos já dizem: a tecnologia numa caixa, e o resto na das grandes escolhas. */
const escolhasDaCasa = (id) => todosRequisitos().filter((r) => !['test_case', 'out_of_scope'].includes(r.type) && etiquetaReq(r).grupo === 'engenharia' && (etiquetaReq(r).id === 'tecnologia') === (id === 'tech'));
const bilheteDaEscolha = (r) => bilhete(r.title, { decision: r.shall || r.statement || '', why: r.rationale || '', facts: [nomeServe(rotuloDe(r.chave).serve) && `Serve: ${nomeServe(rotuloDe(r.chave).serve)}`].filter(Boolean), open: r.status === 'draft' ? 'Rascunho, por aprovar.' : '', accao: ['Abrir o requisito', async () => { fecharCaixa(); await ir({ pag: 'Requisitos' }); R1.vista = 'req'; R1.chave = r.chave; desenhar(); }] });

function doQuadro(id) {
  const n = N();
  const raiz = S.sub ? n.blocos.find((b) => b.sub === S.sub) : null;
  const cards = [];
  const gaps = [];
  let say = '';
  let flow = null;
  for (const q of perguntas().filter((x) => CAIXA_DE[x.id] === id).sort((a, b) => PRIMEIRAS.includes(b.id) - PRIMEIRAS.includes(a.id))) {
    const r = respostas()[q.id];
    if (r?.texto) {
      if (PRIMEIRAS.includes(q.id)) say = say || frase1(r.texto);
      cards.push(bilhete(q.pergunta, { decision: r.texto, why: r.quem ? `Quem o disse: ${r.quem}` : '', open: r.prova === 'provado' ? '' : `${PROVA[r.prova] || 'Por provar'}.`, accao: ['Mudar a resposta', () => responder(q)] }));
    } else if (!q.depois) gaps.push({ text: `Falta responder: ${q.pergunta}`, fazer: () => responder(q), kind: 'answer' });
  }
  if (id === 'ctx') {
    const nossos = new Set(n.blocos.filter((b) => (raiz ? b.id === raiz.id || b.pai === raiz.id : !DE_FORA.includes(b.tipo))).map((b) => b.id));
    const nome = raiz ? raiz.nome : S.d.projecto?.name;
    const de = (x) => bloco(x)?.nome || '?';
    const linhasF = n.ligacoes.filter((l) => nossos.has(l.de) !== nossos.has(l.para));
    if (linhasF.length) {
      // Quem o usa fica de um lado; os serviços de que precisa, do outro.
      const usa = (l) => { const x = bloco(nossos.has(l.para) ? l.de : l.para); return x?.tipo === 'pessoa' || (nossos.has(l.para) && !linhasF.some((k) => k.para === x?.id)); };
      const into = [...new Set(linhasF.filter(usa).map((l) => de(nossos.has(l.para) ? l.de : l.para)))];
      const out = [...new Set(linhasF.filter((l) => !usa(l)).map((l) => de(nossos.has(l.para) ? l.de : l.para)))].filter((x) => !into.includes(x));
      flow = { name: nome, into, out, lines: linhasF.map((l) => ({ from: nossos.has(l.de) ? nome : de(l.de), to: nossos.has(l.para) ? nome : de(l.para), label: l.frase })) };
      // Um diagrama de contexto mais completo no repositório vale mais do que o que as páginas já têm.
      const deLa = S.sub ? null : CM.flowOf(foto());
      if (deLa && deLa.into.length + deLa.out.length > into.length + out.length) flow = null;
      say = say || [into.length && conta(into.length, 'lado usa-o', 'lados usam-no'), out.length && `depende de ${conta(out.length, 'serviço', 'serviços')} de fora`].filter(Boolean).join(', e ').concat('.');
      say = maiuscula(say);
    }
  }
  const js = n.jornadas.filter((j) => aqui(j.sub));
  if (id === 'runtime') { for (const j of js) cards.push(bilhete(`${j.quem}: ${j.titulo}`, { facts: j.passos, ordered: true, why: j.falha ? `Se correr mal: ${j.falha}` : '', open: j.estado === 'aprovada' ? '' : 'Rascunho, por aprovar.', accao: ['Ver a jornada', () => abrirJornada(j.id)] })); if (js.length) say = `${conta(js.length, 'jornada escrita', 'jornadas escritas')}, passo a passo.`; }
  if (id === 'func') { const rs = requisitos().filter((r) => r.type !== 'test_case' && (!S.sub || subDe(r.id) === S.sub)); if (!say && rs.length) say = `${conta(rs.length, 'requisito', 'requisitos')}: ${curto(rs.slice(0, 3).map((r) => r.title).join(', '), 110)}`; }
  if (id === 'blocks') {
    const bs = n.blocos.filter((b) => (raiz ? b.pai === raiz.id : !b.pai && !DE_FORA.includes(b.tipo)));
    for (const b of bs) { const dentro = n.blocos.filter((x) => x.pai === b.id); cards.push(bilhete(b.nome, { decision: b.frase, facts: [dentro.length && `Tem dentro: ${dentro.map((x) => x.nome).join(', ')}.`, b.ficheiros.length && `Código: ${b.ficheiros.slice(0, 4).join(', ')}`].filter(Boolean), open: b.frase ? '' : 'Falta a frase que diz o que faz.', accao: ['Abrir no Desenho', () => ir({ pag: 'Desenho', sel: b.id })] })); }
    if (bs.length) say = `${conta(bs.length, 'parte', 'partes')}: ${curto(bs.map((b) => b.nome).join(', '), 120)}.`;
  }
  if (id === 'arch') {
    for (const d of lista(n.abertas).filter((x) => aqui(x.sub))) cards.push(bilhete(d.titulo, { facts: d.opcoes.map((o) => `${o.nome}. ${o.ganha || ''}`.trim()), open: 'Falta decidir.', accao: ['Decidir', () => ir({ pag: 'Decisões', vista: 'guiado' })] }));
    const ad = n.adiadas.filter((d) => aqui(d.sub));
    if (ad.length) cards.push(bilhete('Adiadas de propósito', { why: 'Cada uma espera pelo sinal que a acorda.', facts: ad.map((d) => `${d.titulo}: ${d.sinal}`), accao: ['Ver as adiadas', () => ir({ pag: 'Decisões', tab: 'Adiadas' })] }));
    const feitas = escolhasDaCasa(id);
    cards.unshift(...feitas.map(bilheteDaEscolha));
    const porDecidir = lista(n.abertas).filter((x) => aqui(x.sub));
    say = [porDecidir.length && `${porDecidir.length} por decidir: ${porDecidir.map((d) => String(d.titulo).replace(/^que ferramenta para:\s*/i, '').replace(/\?$/, '')).join('; ')}.`, feitas.length && `${conta(feitas.length, 'escolha feita', 'escolhas feitas')}: ${feitas.map((r) => r.title).join('; ')}.`].filter(Boolean).join(' ');
  }
  if (id === 'strategy') { const c = cicloAgora(); if (c) { say = `Agora: ${c.meta}`; cards.push(bilhete(`Ciclo ${c.numero}`, { decision: c.meta, facts: [c.ate && `Até ${c.ate}.`, conta(c.tarefas.length, 'tarefa', 'tarefas')].filter(Boolean), accao: ['Abrir o Plano', () => ir({ pag: 'Plano' })] })); } }
  if (id === 'tech' || id === 'deploy') { const a = n.alojamento || {}; if (a.sitio) { say = `Corre em ${a.sitio}.`; cards.push(bilhete('Onde corre', { decision: a.sitio, why: a.motivo, facts: [a.custo && `Custa ${a.custo} por mês.`].filter(Boolean), accao: ['Mudar', mudarAlojamento] })); } }
  if (id === 'tech') { const l = escolhasDaCasa(id); if (l.length) { say = [say, `${l.map((r) => r.title).join('; ')}.`].filter(Boolean).join(' '); cards.push(...l.map(bilheteDaEscolha)); } }
  if (id === 'risk') {
    const rs = doProjecto('risks').map(textoDe).filter(Boolean);
    const ps = n.problemas.filter((p) => p.estado === 'aberto' && aqui(p.sub));
    if (rs.length && !lista(foto().project?.risks).length) { say = frase1(rs[0]); cards.push(bilhete('Os riscos escritos', { facts: rs, accao: ['Mudar os riscos', () => ir({ pag: 'Canvas', tab: 'Sucesso e limites' })] })); }
    if (ps.length) cards.push(bilhete(conta(ps.length, 'problema aberto', 'problemas abertos'), { facts: ps.map((p) => p.titulo), accao: ['Abrir Observar', () => ir({ pag: 'Observar' })] }));
  }
  if (id === 'habits' && n.casa?.regras) cards.push(bilhete('Regras da casa', { why: 'Valem em todos os projectos.', facts: n.casa.regras.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12) }));
  return { say, cards, gaps, flow };
}

/** Uma caixa pronta a desenhar. Num subprojecto, o que é dele; o resto diz que vem do projecto. */
function caixa(id) {
  const seu = doQuadro(id);
  if (!S.sub) return CM.block(foto(), id, seu);
  const cima = CM.block(foto(), id);
  return { ...cima, say: seu.say || cima.say, mean: seu.say ? '' : cima.mean, cards: seu.cards, gaps: seu.gaps, flow: seu.flow, docs: [], written: false, vem: !seu.say && Boolean(cima.say) };
}

// ---- a mudança escolhida em cima -------------------------------------------------------
const efeito = () => (S.sub ? null : CM.effectOf(S.d.impacto, CX.escolhida));
const COR_NIVEL = { stop: 'cx-parar', high: 'cx-alto', medium: 'cx-medio', low: 'cx-baixo' };
const nivel = (n) => `<span class="cx-nivel ${COR_NIVEL[n]}">${CM.LEVELS[n][0]}</span>`;
function marcaDe(ef, id) {
  if (!ef) return null;
  const x = ef.boxes[id];
  if (!x) return ['cx-fora', 'Não é afectada'];
  if (x.check.length) return ['cx-toca', `${conta(x.check.length, 'coisa', 'coisas')} a ver`];
  return ['', x.general?.length ? 'Só os desenhos gerais' : 'Já actualizada com ela'];
}
function faixaMudanca() {
  if (S.sub || !ligada()) return '';
  const m = S.d.impacto;
  if (!m) return `<p class="m">${falhou('impacto') ? `Não consegui ler o código: ${h(falhou('impacto'))}` : 'A ler o código, para mostrar o que uma mudança afecta…'}</p>`;
  if (!m.parts.length && !m.changes.length) return `<p class="m">Ainda não se vê o que uma mudança afecta: falta dizer, no ${elo('Desenho', () => ir({ pag: 'Desenho' }))}, em que pasta está o código de cada parte.</p>`;
  const ef = efeito();
  const op = (v, t) => `<option value="${h(v)}" ${CX.escolhida === v ? 'selected' : ''}>${h(curto(t, 90))}</option>`;
  return `<div class="cx-mudanca"><label for="cxMudanca">O que uma mudança afecta</label><select id="cxMudanca"><option value="">Escolha uma parte ou uma alteração</option>${m.parts.length ? `<optgroup label="Se mudar esta parte">${m.parts.map((p) => op(`part:${p.name}`, p.name)).join('')}</optgroup>` : ''}${m.changes.length ? `<optgroup label="Alterações já feitas">${m.changes.map((c) => op(`edit:${c.id}`, `${c.at ? `${c.at.slice(8, 10)}/${c.at.slice(5, 7)} ` : ''}${c.title}`)).join('')}</optgroup>` : ''}</select>${ef ? `<p role="status">${nivel(ef.level)} ${h(ef.why[0])}</p>${bt('Porquê, e o que ver', () => abrirCaixa('impacto'), 'p')}` : ''}</div>`;
}

// ---- o quadro --------------------------------------------------------------------------
const correnteDe = (f) => (f ? `<span class="cx-corrente"><span>${f.into.slice(0, 7).map((x) => `<i>${h(x)}</i>`).join('')}</span><em class="${f.into.length ? '' : 'cx-sem-de'} ${f.out.length ? '' : 'cx-sem-para'}">${h(f.name)}</em><span>${f.out.slice(0, 7).map((x) => `<i>${h(x)}</i>`).join('')}</span></span>` : '');
function umaCaixa(id) {
  const d = caixa(id);
  const m = marcaDe(efeito(), id);
  const falta1 = d.gaps.length + (S.sub ? 0 : CM.inside(id).reduce((s, x) => s + CM.gapsOf(foto(), x.id).filter((g) => g.kind !== 'write').length, 0));
  const sinal = sinalDe(id) || CM.inside(id).map((x) => sinalDe(x.id)).find(Boolean) || '';
  const vazia = !d.say && !d.flow?.name;
  const lido = !m && !sinal ? peNota(id) : '';
  const pe = m ? m[1] : sinal ? sinal : d.vem ? `Vem de ${S.d.projecto?.name}` : lido ? `${lido}${falta1 ? `, ${falta1} por resolver` : ''}` : falta1 ? `${falta1} por resolver` : d.say ? 'Nada por resolver' : 'Por escrever';
  return `<button type="button" class="cx cx-${d.tone} ${m ? m[0] : sinal ? 'cx-pede' : ''} ${vazia ? 'cx-vazia' : falta1 ? 'cx-palpite' : 'cx-certa'}" style="grid-area:${id}" data-caixa="${id}" ${faz(() => abrirCaixa(id))}>${risco(id)}<b>${h(d.name)}</b><span class="${d.say ? '' : 'm'}">${h(curto(semMarcas(d.say || d.question), 220))}</span>${correnteDe(d.flow)}<small>${h(pe)}</small></button>`;
}
function quadroCanvas() {
  if (S.cq) return abasCanvas() + { modelo: vistaModelo, regras: vistaRegras, eng: vistaEngenharia, mercado: vistaMercado }[S.cq]();
  const p = porResponder();
  const pr = oPronto();
  return `${abasCanvas()}<div class="cx-pagina em-foco">${faixaMudanca()}<div class="cx-quadro">${CM.boxes().map((b) => umaCaixa(b.id)).join('')}</div>
<div class="cx-legenda">${Object.entries(CM.TONES).map(([t, x]) => `<span class="cx-${t}">${h(x)}</span>`).join('')}<span class="st st-certa">Nada por resolver</span><span class="st st-palpite">Com coisas por resolver</span><span class="st st-vazia">Por escrever</span></div></div>
${linhaLeituras()}
${ligada() && !S.sub ? cartao(linhaSimples('<b>Pedir à IA para o canvas inteiro</b>', sinalDe(CM.ALL), () => abrirCaixa(CM.ALL), 'Escrever o que falta, ou rever tudo'), 'junto') : ''}
${p.length ? cartao(`<h3>${conta(p.length, 'pergunta', 'perguntas')} por responder</h3><p>A primeira: ${h(p[0].pergunta)}</p>${bt('Responder', () => { S.qn = null; return ir({ vista: 'guiado' }); }, 's')}`, 'junto') : ''}
${cartao(`${S.sub ? '' : linhaSimples('<b>Pronto para construir</b>', pr.pronto ? 'Está tudo' : `${pr.feitas} de ${pr.agora.length}`, verPronto)}${linhaSimples('<b>Do quadro ao código</b>', 'Cada caixa e o que destranca', verCaminho)}${ligada() && !S.sub ? `<div class="fila junta cx-comandos">${bt('Copiar o pedido para escrever o que falta', () => copiarPedido('escrever'))}${lista(foto().files).some((f) => f.path === CM.FILE) ? bt('Abrir canvas.md', () => abrirFicheiro(CM.FILE, 'Canvas')) : ''}${bt('Ler o código outra vez', relerImpacto)}</div>` : ''}`, 'junto')}`;
}
/** Lê o impacto depois de a página estar no ecrã: demora, e o quadro não espera por ele. */
async function relerImpacto() { await relerRepo(); esquecer('impacto'); S.d.impacto = (await api(`${Q()}/workspace/canvas-impact?refresh=1`)).map; desenhar(); }
let aLerImpacto = '';
function depoisDoQuadro() {
  vigiarPedidos();
  if (S.pag === 'Canvas' && S.vista === 'quadro' && S.pid && !S.sub && S.user?.role !== 'client' && ligada() && foto().files && S.d.impacto === undefined && !falhou('impacto') && aLerImpacto !== S.pid) {
    aLerImpacto = S.pid;
    ler('impacto').then(() => { aLerImpacto = ''; if (S.pag === 'Canvas') desenhar(); });
  }
  pintarCaixa();
}

// ---- as decisões antes do código, e o caminho ------------------------------------------
/** Abre o que falta no sítio certo desta plataforma. */
function abrirAlvo(alvo) {
  fecharCaixa();
  if (alvo === '@group:decision' || /^yourlab\/decisions\//.test(alvo)) return pendentes().length || alvo[0] !== '@' ? ir({ pag: 'Decisões', vista: 'guiado' }) : ir({ pag: 'Decisões', tab: 'Por decidir' });
  if (alvo === '@group:diagram') return ir({ pag: 'Desenho' });
  if (alvo === '@group:spec') return ir({ pag: 'Requisitos' });
  return abrirFicheiro(alvo, nomeCurto(alvo));
}

const PASSOS_DE = { case: ['objetivos'], qual: ['objetivos', 'requisitos'], org: ['objetivos'], risk: ['objetivos'], tech: ['decisoes', 'arquitectura'], ctx: ['arquitectura', 'decisoes'], func: ['requisitos', 'mockup'], arch: ['decisoes'], words: [], runtime: ['workflows'], running: [], habits: ['requisitos'], deploy: ['arquitectura', 'decisoes'], strategy: ['fases'], blocks: ['arquitectura', 'dados'] };
const PASSO_DA_PORTA = { B1: ['objetivos'], B2: ['objetivos'], B3: ['objetivos'], B4: ['arquitectura'], B5: ['arquitectura', 'decisoes'], B6: ['decisoes'], B7: ['dados'], B8: ['decisoes'], B9: ['decisoes'], B10: ['decisoes'], B11: ['decisoes'], B12: ['requisitos', 'fases'] };
function verCaminho() {
  CX.no = '';
  abrirEcra('Do quadro ao código', () => cartao('<p>Cada caixa, o passo que alimenta e a decisão que destranca. Toque num nome para seguir as suas linhas.</p><svg id="cxCaminho" role="img" aria-label="Linhas das caixas para os passos e as decisões antes do código"></svg>'));
  S.ecra.depois = desenharCaminho;
  desenharCaminho();
}
function desenharCaminho() {
  const svg = document.getElementById('cxCaminho');
  const L = svg?.clientWidth;
  if (!L) return;
  const passos = window.ArtefactLine.buildLine(foto()).steps;
  const portas = CM.gate(foto());
  const alto = 34; const topo = 34; const A = topo + alto * CM.BLOCKS.length; const largo = L > 620;
  const w = [Math.min(220, L * 0.34), Math.min(150, L * 0.28), largo ? 200 : 44];
  const x = [0, (w[0] + L - w[2] - w[1]) / 2, L - w[2]];
  const y = (quantos, i) => topo + ((i + 0.5) * alto * CM.BLOCKS.length) / quantos - 2;
  const fios = [];
  CM.BLOCKS.forEach((b, i) => PASSOS_DE[b.id].forEach((k) => { const s = passos.findIndex((p) => p.key === k); fios.push({ a: `b${i}`, z: `s${s}`, d: [w[0], y(CM.BLOCKS.length, i), x[1], y(passos.length, s)] }); }));
  portas.forEach((p, i) => PASSO_DA_PORTA[p.id].forEach((k) => { const s = passos.findIndex((q) => q.key === k); fios.push({ a: `s${s}`, z: `g${i}`, d: [x[1] + w[1], y(passos.length, s), x[2], y(portas.length, i)] }); }));
  const acesos = new Set(CX.no ? [CX.no] : []);
  const atras = (id) => fios.filter((f) => f.z === id).forEach((f) => { acesos.add(f.a); atras(f.a); });
  const adiante = (id) => fios.filter((f) => f.a === id).forEach((f) => { acesos.add(f.z); adiante(f.z); });
  if (CX.no) { atras(CX.no); adiante(CX.no); }
  const apagado = (...ids) => (CX.no && !ids.every((i) => acesos.has(i)) ? 'cx-apagado' : '');
  // O nome inteiro continua no que um leitor de ecrã diz.
  const cabe = (t, espaco) => (t.length * 7.4 > espaco ? `${t.slice(0, Math.max(3, Math.floor(espaco / 7.4) - 1)).trimEnd()}…` : t);
  const no = (id, c, em, t, cls = '') => `<g class="${cls} ${apagado(id)}" data-no="${id}" tabindex="0" role="button" aria-label="${h(t)}"><rect x="${x[c]}" y="${em - 14}" width="${w[c]}" height="28" rx="9"></rect><text x="${x[c] + 10}" y="${em + 5}">${h(c === 2 && !largo ? t.split(' ')[0] : cabe(t, w[c] - 16))}</text></g>`;
  svg.setAttribute('viewBox', `0 0 ${L} ${A}`);
  svg.style.height = `${A}px`;
  svg.innerHTML = [['Caixa', 0], ['Passo', x[1]], [largo ? 'Decisão antes do código' : 'Dec.', x[2]]].map(([t, em]) => `<text class="cx-topo" x="${em}" y="14">${t}</text>`).join('')
    + fios.map((f) => { const [a, b, c, d] = f.d; const m = (a + c) / 2; return `<path class="${CX.no ? apagado(f.a, f.z) || 'cx-aceso' : ''}" d="M${a} ${b}C${m} ${b} ${m} ${d} ${c} ${d}"></path>`; }).join('')
    + CM.BLOCKS.map((b, i) => no(`b${i}`, 0, y(CM.BLOCKS.length, i), b.name, `cx-${b.tone || CM.by(b.inside).tone}`)).join('')
    + passos.map((p, i) => no(`s${i}`, 1, y(passos.length, i), p.label, p.state === 'approved' ? 'cx-feito' : '')).join('')
    + portas.map((p, i) => no(`g${i}`, 2, y(portas.length, i), `${p.id} ${p.label}`, p.ok ? 'cx-feito' : '')).join('');
}

// ---- a janela de uma caixa -------------------------------------------------
const janelaCx = () => document.getElementById('caixa');
let accoesCx = [];
/** Como `faz`, para os botões desta janela: a página por baixo volta a desenhar-se sem os perder. */
const fazCx = (fn) => { accoesCx.push(fn); return `data-cx="${accoesCx.length - 1}"`; };
const btCx = (t, fn, cls = 'k', extra = '') => `<button type="button" class="${cls}" ${fazCx(fn)} ${extra}>${t}</button>`;
const eloCx = (t, fn) => btCx(h(t), fn, 'elo');
const filas = (l) => `<ul class="cx-filas">${l.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const sair1 = (fn) => () => { fecharCaixa(); return fn(); };

const cartaEscolha = (c) => `<details class="cx-carta" name="cxCarta"><summary><b>${h(c.title)}</b>${c.decision ? `<span>${h(maiuscula(c.decision))}</span>` : ''}</summary><div>${c.why ? `<h4>Porque importa</h4><p>${h(c.why)}</p>` : ''}${c.facts.length ? `<h4>${c.ordered ? 'Passo a passo' : 'O que se sabe'}</h4><${c.ordered ? 'ol' : 'ul'} class="cx-filas">${c.facts.map((f) => `<li>${h(maiuscula(f))}</li>`).join('')}</${c.ordered ? 'ol' : 'ul'}>` : ''}${c.open ? `<h4>Em aberto</h4><p class="cx-aberto">${h(maiuscula(c.open))}</p>` : ''}${c.accao ? eloCx(c.accao[0], sair1(c.accao[1])) : c.file ? eloCx(`Abrir ${nomeCurto(c.file)}`, () => abrirAlvo(c.file)) : ''}</div></details>`;

function ficheirosDe(x) {
  const l = x.check.map((f) => (/^(yourlab|openspec)\/\S+$/.test(f) ? eloCx(nomeCurto(f), () => { fecharCaixa(); return abrirFicheiro(f, nomeCurto(f)); }) : h(f)));
  if (x.general?.length) l.push(`<span class="m">Só se mudar a forma: ${x.general.map((f) => h(nomeCurto(f))).join(', ')}</span>`);
  if (x.updated) l.push(`<span class="m">${conta(x.updated, 'documento já mudou', 'documentos já mudaram')} com ela</span>`);
  return filas(l);
}

const chaveTexto = (id) => `canvas.md#${id}`;
const dicas = (id, t) => { const l = CM.hints(id, t); return l.length ? `<h4 class="av">O que corrigir</h4>${filas(l.map(h))}` : ''; };
function abaEscrever(b) {
  if (!ligada()) return `<p>As frases do quadro ficam num ficheiro do repositório, e este projecto ainda não tem um. As respostas às perguntas do canvas já aparecem aqui.</p><div class="fila">${btCx('Responder às perguntas', sair1(() => ir({ vista: 'guiado' })), 'p')}${btCx('Ligar um repositório', sair1(() => ir({ pag: 'Definições', tab: 'Projecto' })), 's')}</div>`;
  const e = CX.texto?.id === b.id ? CX.texto : null;
  return `<div class="cx-duas"><div class="cx-texto"><label class="campo" for="cxTexto">O texto desta caixa</label><textarea id="cxTexto" rows="14" placeholder="Uma frase simples: é a que se lê no quadro.&#10;&#10;Porque importa.&#10;&#10;### Uma escolha&#10;Porque se fez.&#10;- Facto: …&#10;- Decisão: …&#10;- Em aberto: …" ${e?.pronto ? '' : 'disabled'}>${h(e?.texto || '')}</textarea><div id="cxDicas">${dicas(b.id, e?.texto)}</div><div class="fila">${btCx(CX.aGravar ? 'A guardar…' : 'Guardar', gravarTexto, 'p', `id="cxGuardar" ${e?.pronto && !CX.aGravar && e.texto.trim() !== e.antes ? '' : 'disabled'}`)}</div><p class="m">Fica gravado em ${CM.FILE}. Se apagar tudo, a caixa volta a mostrar o que as páginas dizem.</p></div><div class="cx-texto"><h3>Responda a isto</h3>${filas(b.ask.map(h))}<h3>Um exemplo</h3><p class="dito">${h(b.eg)}</p><details><summary>O que cabe aqui, e o que não</summary><dl class="cx-ajuda"><dt>Cabe aqui</dt><dd>${h(b.belongs)}</dd><dt>Vai para outro lado</dt><dd>${h(b.elsewhere)}</dd><dt>Erro fácil</dt><dd>${h(b.trap)}</dd><dt>Faça antes assim</dt><dd>${h(b.instead)}</dd></dl></details></div></div>`;
}

/** Tudo o que a caixa diz, seguido, como uma página: a frase, o que quer dizer neste projecto (leitura-canvas.js), as escolhas e o que tem dentro. */
function abaLer(b) {
  const d = caixa(b.id);
  const dentro = CM.inside(b.id);
  return `${d.say ? `<p class="cx-grande">${h(maiuscula(d.say))}</p>${d.mean ? `<p>${h(d.mean)}</p>` : ''}${d.flow ? filas(d.flow.lines.map((x) => `<b>${h(x.from)}</b> → <b>${h(x.to)}</b>${x.label ? `: ${h(x.label)}` : ''}`)) : ''}${d.vem ? `<p class="m">Vem de ${h(S.d.projecto?.name)}. O que for diferente aqui, responda no canvas deste subprojecto.</p>` : ''}`
    : `<p class="cx-grande">Ainda não está escrito.</p>${blocoLeitura(b.id) ? '' : `<p>Responda a isto, ou peça à IA uma primeira versão:</p>${filas(b.ask.map(h))}`}`}
${blocoLeitura(b.id)}
${d.cards.length ? `<h3>As escolhas</h3><div>${d.cards.map(cartaEscolha).join('')}</div>` : ''}
${dentro.length ? `<h3>Dentro desta caixa</h3><div class="cx-dentro">${dentro.map((x) => { const y = caixa(x.id); return btCx(`<b>${h(x.name)}</b><span class="${y.say ? '' : 'm'}">${h(curto(y.say || x.question, 160))}</span>`, () => abrirCaixa(x.id, { de: b.id }), `cx cx-${b.tone}`, `data-dentro="${x.id}"`); }).join('')}</div>` : ''}`;
}
function abaFalta(b) {
  const d = caixa(b.id);
  return `${d.gaps.length ? `<h3>${d.gaps.length === 1 ? 'Falta uma coisa' : `Faltam ${d.gaps.length} coisas`}</h3><div class="w">${d.gaps.map((g) => (g.fazer || g.open ? btCx(`<span>${h(g.text)}</span><span class="lado m">Abrir</span>`, g.fazer || (() => abrirAlvo(g.open)), 'r') : `<div class="r"><span>${h(g.text)}</span></div>`)).join('')}</div>` : '<p class="cx-grande">Nada em falta nesta caixa.</p>'}${d.docs.length ? `<h3>De onde vem o texto</h3><div class="elos">${d.docs.slice(0, 12).map((f) => eloCx(nomeCurto(f), () => { fecharCaixa(); return abrirFicheiro(f, nomeCurto(f)); })).join('')}${d.docs.length > 12 ? `<span class="m">e mais ${d.docs.length - 12}</span>` : ''}</div>` : ''}<div class="fila cx-fim">${d.gaps.length ? btCx('Criar uma tarefa com isto', () => tarefaDoPedido('corrigir'), 's') : ''}${btCx('Copiar para o Claude Code', () => copiarPedido('corrigir'), 's')}</div>`;
}
function abaMudanca(id) {
  const ef = efeito();
  return `<p class="cx-grande">${h(marcaDe(ef, id)[1])}.</p><p>${h(ef.title)}</p>${ficheirosDe(ef.boxes[id])}`;
}
/** O que uma mudança no código afecta: lê-se seguido, do tamanho ao que fazer. */
function lerImpacto() {
  const ef = efeito();
  const l = CM.boxes().filter((b) => ef.boxes[b.id]?.check.length || ef.boxes[b.id]?.general?.length);
  return `<p class="cx-grande">${nivel(ef.level)} ${h(CM.LEVELS[ef.level][1])}</p>${filas(ef.why.map(h))}
<h3>Até onde chega</h3>${ef.reaches.length ? `<p>Estas partes usam-na directamente. Experimente-as depois da mudança.</p><div class="cx-nomes">${ef.reaches.map((x) => `<span>${h(x)}</span>`).join('')}</div>` : '<p>Nenhuma outra parte importa este código.</p>'}
<h3>O que ler</h3>${l.length ? l.map((b) => `<h4 class="cx-etiqueta cx-${b.tone}">${h(b.name)}</h4>${ficheirosDe(ef.boxes[b.id])}`).join('') : '<p>Nenhum documento ligado está à espera.</p>'}
<h3>O que fazer</h3><ol class="cx-filas"><li>Leia o que está na lista. Uma ligação quer dizer «veja aqui», não quer dizer «está errado».</li><li>Corrija o que deixou de ser verdade, na mesma alteração que o código.</li><li>Corra os testes, e leia o código outra vez.</li></ol><p class="m">Conta só o uso directo, a um passo de distância.${S.d.impacto.truncated ? ' O repositório é grande: nem todos os ficheiros foram lidos.' : ''}${S.d.impacto.local ? '' : ' Sem cópia do código no servidor, as alterações já feitas não aparecem.'}</p><div class="fila cx-fim">${btCx('Criar uma tarefa com isto', () => tarefaDoPedido('impacto'), 'p')}${btCx('Copiar para o Claude Code', () => copiarPedido('impacto'), 's')}</div>`;
}
/** Os separadores de uma caixa: [chave, nome, quantos]. O que espera por si vem primeiro. */
function abasDaCaixa(b) {
  const faltam = caixa(b.id).gaps.length;
  return [
    !S.sub && pontoDe(b.id) === 'rever' && ['rever', 'À espera do seu sim', ''],
    efeito()?.boxes[b.id] && ['mudanca', 'Esta mudança', ''],
    ['ler', 'O que diz', ''],
    ['falta', 'O que falta', faltam || ''],
    !S.sub && ['escrever', 'Escrever à mão', ''],
  ].filter(Boolean);
}
const vizinha = (passo1) => { if (['impacto', CM.ALL].includes(CX.id) || CX.de) return null; const l = CM.boxes(); return l[l.findIndex((b) => b.id === CX.id) + passo1] || null; };

function pintarCaixa() {
  const d = janelaCx();
  if (!d) return;
  const serve = CX.id && S.pid && S.pag === 'Canvas' && S.vista === 'quadro' && !S.ecra && !ehCliente();
  // A página está a ler outra vez (acabou de se guardar): a janela fica como está até haver com que a desenhar.
  if (serve && (!S.d.nova || !S.d.projecto || !S.d.pasta && ligada() && !falhou('pasta') || !S.d.tarefas && !falhou('tarefas'))) return;
  if (!serve || (CX.id === 'impacto' && !efeito())) { if (d.open) d.close(); CX.id = ''; return; }
  const tudo = CX.id === CM.ALL;
  const b = CM.by(CX.id) || null;
  const ef = b || tudo ? null : efeito();
  const ponto = S.sub || ef ? '' : pontoDe(CX.id);
  // Chegou uma proposta, ou decidiu-se: volta-se ao que faz mais falta. Nunca se tira a página a quem está a escrever à mão.
  if (CX.ponto !== ponto && CX.aba !== 'escrever') CX.aba = '';
  CX.ponto = ponto;
  const abas = b ? abasDaCaixa(b) : [];
  const aba = tudo ? (ponto === 'rever' ? 'rever' : 'pedir') : ef ? 'impacto' : (abas.find(([k]) => k === CX.aba) || abas[0])[0];
  const onde = `${CX.id}:${aba}`;
  const mesma = d.dataset.onde === onde;
  const rolado = mesma ? d.querySelector('.cx-rolar')?.scrollTop || 0 : 0;
  const abertas = mesma ? [...d.querySelectorAll('.cx-carta')].map((x) => x.open) : [];
  // O pedido fica ao lado enquanto se lê: não se perde o sítio, nem o que se está a escrever.
  const roladoIA = d.dataset.onde?.startsWith(`${CX.id}:`) ? d.querySelector('.cx-ia')?.scrollTop || 0 : 0;
  const foco = d.contains(document.activeElement) ? document.activeElement.id : '';
  const cursor = /^(cxTexto|cxPedido)$/.test(foco) ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  accoesCx = [];
  const rever = aba === 'rever' ? painelRever(CX.id) : null;
  const lado = ponto && ponto !== 'rever' && ['ler', 'falta', 'mudanca'].includes(aba) ? painelPedido(CX.id, caixa(b.id).gaps.length) : '';
  const corpo = rever ? rever.corpo : aba === 'pedir' ? painelPedido(CX.id) : aba === 'impacto' ? lerImpacto() : { ler: abaLer, falta: abaFalta, escrever: abaEscrever, mudanca: () => abaMudanca(b.id) }[aba](b);
  const cima = CX.de ? CM.by(CX.de) : null;
  const [antes, depois] = [vizinha(-1), vizinha(1)];
  const passar = (v, sinal, nome) => (v ? btCx(sinal, () => abrirCaixa(v.id), 'k', `aria-label="${nome}: ${h(v.name)}" title="${h(v.name)}"`) : '');
  d.className = `cx-${b ? b.tone || CM.by(b.inside).tone : 'liso'}${b || rever ? ' cx-largo' : ''}`;
  d.innerHTML = `<header>${cima ? btCx(`‹ ${h(cima.name)}`, subirCaixa, 'k cx-subir') : ''}${b ? risco(b.id) : ''}<div><h2 id="cxTitulo">${h(tudo ? 'O canvas inteiro' : b ? b.name : ef.title)}</h2><p>${h(tudo ? 'Todas as caixas de uma vez' : b ? b.question : ef.kind === 'part' ? 'Antes de a mudar' : ef.id === 'now' ? 'Ainda por gravar no Git' : `Alteração ${ef.id}`)}</p></div>${lado ? btCx('Pedir à IA', () => { const c = document.getElementById('cxPedido'); janelaCx().querySelector('.cx-ia').scrollIntoView({ block: 'start' }); c?.focus({ preventScroll: true }); }, 'p cx-saltar') : ''}${passar(antes, '‹', 'Caixa anterior')}${passar(depois, '›', 'Caixa seguinte')}${btCx('×', fecharCaixa, 'k cx-fechar', 'aria-label="Fechar"')}</header>${abas.length ? `<div class="cx-abas" role="group" aria-label="O que ver nesta caixa">${abas.map(([k, nome, n]) => btCx(`${nome}${n ? ` <small>${n}</small>` : ''}`, () => irAba(k), 'cx-aba', `data-aba="${k}" aria-pressed="${k === aba}"`)).join('')}</div>` : ''}<p class="cx-nota" role="status">${h(CX.nota)}</p><div class="cx-meio ${lado ? 'cx-par' : ''}"><div class="cx-rolar cx-corpo ${aba === 'ler' || aba === 'falta' ? '' : `cx-de-${aba}`}" tabindex="-1">${corpo}</div>${lado ? `<aside class="cx-ia" aria-label="Pedir à IA">${lado}</aside>` : ''}</div>${rever?.botoes ? `<footer>${rever.botoes}</footer>` : ''}`;
  d.dataset.onde = onde;
  if (!d.open) d.showModal();
  d.querySelector('.cx-rolar').scrollTop = rolado;
  if (lado) d.querySelector('.cx-ia').scrollTop = roladoIA;
  d.querySelectorAll('.cx-carta').forEach((x, i) => { x.open = Boolean(abertas[i]); });
  if (aba === 'escrever' && document.getElementById('cxTexto')) lerTexto(b.id);
  const alvo = foco && document.getElementById(foco);
  if (alvo && !alvo.disabled) { alvo.focus({ preventScroll: true }); if (cursor) alvo.setSelectionRange(...cursor); }
}
function abrirCaixa(id, { de = '' } = {}) {
  Object.assign(CX, { id, de, aba: '', ponto: '', nota: '', texto: CX.texto?.id === id ? CX.texto : null });
  pintarCaixa();
  janelaCx().querySelector('.cx-rolar')?.focus({ preventScroll: true });
}
function fecharCaixa() {
  const foco1 = CX.de || CX.id;
  Object.assign(CX, { id: '', de: '', aba: '', nota: '', texto: null });
  if (janelaCx()?.open) janelaCx().close();
  document.querySelector(`[data-caixa="${foco1}"]`)?.focus({ preventScroll: true });
}
function irAba(k) { CX.aba = k; CX.nota = ''; pintarCaixa(); janelaCx().querySelector(`[data-aba="${k}"]`)?.focus({ preventScroll: true }); }
function subirCaixa() { const [c, dentro] = [CX.de, CX.id]; abrirCaixa(c); janelaCx().querySelector(`[data-dentro="${dentro}"]`)?.focus(); }
const passarCaixa = (n) => { const v = vizinha(n); if (v) abrirCaixa(v.id); };

/** Um aviso fica por baixo de uma janela aberta: aqui diz-se dentro dela. */
const dizer = (t) => { CX.nota = t; const n = janelaCx()?.querySelector('.cx-nota'); if (n) n.textContent = t; };

// ---- escrever em yourlab/canvas.md -----------------------------------------------------
async function lerTexto(id) {
  if (CX.texto?.id === id) return;
  const e = { id, texto: '', antes: '', tudo: '', sha: '', pronto: false };
  CX.texto = e;
  try {
    const f = await lerFicheiro(CM.FILE);
    const antes = CM.bodyOf(f.content, id);
    const guardado = lerRascunho(chaveTexto(id));
    Object.assign(e, { tudo: f.content || '', sha: f.sha || '', antes, texto: guardado === null ? antes : guardado, pronto: true });
    if (guardado !== null && guardado.trim() !== antes) CX.nota = 'Tem um rascunho por guardar nesta caixa.';
  } catch (x) { dizer(x.message); return; }
  if (CX.texto === e) pintarCaixa();
}
async function gravarTexto() {
  const e = CX.texto;
  if (!e?.pronto || CX.aGravar) return;
  CX.aGravar = true;
  pintarCaixa();
  try {
    await gravarFicheiro(CM.FILE, CM.withBody(e.tudo, e.id, e.texto), e.sha);
    porRascunho(chaveTexto(e.id), null);
    Object.assign(CX, { texto: null, aba: 'ler', nota: 'Guardado no repositório.' });
  } catch (x) { CX.nota = x.message; }
  CX.aGravar = false;
  pintarCaixa();
}

// ---- os pedidos para o Claude Code -----------------------------------------------------
const textoPedido = (tipo) => (tipo === 'impacto' ? CM.impactPrompt(efeito(), S.d.projecto.name) : tipo === 'escrever' ? CM.writePrompt(S.d.projecto.name) : CM.fixPrompt(foto(), CX.id, S.d.projecto.name, doQuadro(CX.id)));
async function copiarPedido(tipo) {
  const t = textoPedido(tipo);
  try { await copiar(t, 'Copiado. Cole-o no Claude Code.'); dizer('Copiado. Cole-o no Claude Code.'); } catch {
    // Sem área de transferência: o próprio texto, já escolhido.
    if (!CX.id) { abrirEcra('O pedido', () => cartao(`<p>Copie este texto e cole-o no Claude Code.</p><pre>${h(t)}</pre>`)); return; }
    janelaCx().querySelector('.cx-copia')?.remove();
    janelaCx().querySelector('.cx-fim').insertAdjacentHTML('afterend', '<textarea class="cx-copia" rows="8" readonly aria-label="O pedido, para copiar"></textarea>');
    const c = janelaCx().querySelector('.cx-copia');
    c.value = t;
    c.focus();
    c.select();
  }
}
async function tarefaDoPedido(tipo) {
  const ef = tipo === 'impacto' ? efeito() : null;
  const t = await criarTarefa({ titulo: curto(ef ? `Ver o impacto: ${ef.name}` : `Canvas: corrigir «${CM.by(CX.id).name}»`, 140), texto: textoPedido(tipo) });
  await ler('tarefas');
  desenhar();
  dizer('Tarefa criada. Está em Trabalho, à sua espera.');
  return t;
}

document.addEventListener('click', (ev) => {
  const d = janelaCx();
  const no = ev.target.closest?.('[data-no]');
  if (no) { CX.no = CX.no === no.dataset.no ? '' : no.dataset.no; desenharCaminho(); return; }
  if (!d?.open || !d.contains(ev.target)) return;
  if (ev.target === d && ev.detail) { const r = d.getBoundingClientRect(); if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) fecharCaixa(); return; }
  const el = ev.target.closest('[data-cx]');
  const fn = el && !el.disabled ? accoesCx[Number(el.dataset.cx)] : null;
  if (fn) (async () => { try { await fn(ev); } catch (e) { if (d.open) dizer(e.message); else avisar(e.message, null, true); } })();
});
document.addEventListener('change', (ev) => { if (ev.target.id === 'cxMudanca') { CX.escolhida = ev.target.value; desenhar(); document.getElementById('cxMudanca')?.focus(); } });
document.addEventListener('input', (ev) => {
  if (ev.target.id !== 'cxTexto' || !CX.texto) return;
  CX.texto.texto = ev.target.value;
  const igual = CX.texto.texto.trim() === CX.texto.antes;
  porRascunho(chaveTexto(CX.texto.id), igual ? null : CX.texto.texto);
  document.getElementById('cxDicas').innerHTML = dicas(CX.texto.id, CX.texto.texto);
  document.getElementById('cxGuardar').disabled = igual;
});
// Escape sobe uma caixa, ou fecha. O Chrome só deixa recusar um «cancel» seguido: por isso ouve-se a tecla.
const sairUmNivel = (ev) => { ev.preventDefault(); if (CX.de) subirCaixa(); else fecharCaixa(); };
document.addEventListener('cancel', (ev) => { if (ev.target === janelaCx()) sairUmNivel(ev); }, true);
document.addEventListener('close', (ev) => { if (ev.target === janelaCx() && CX.id && !ev.target.open) fecharCaixa(); }, true);
document.addEventListener('keydown', (ev) => {
  const no = ev.target.closest?.('[data-no]');
  if (no && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); const id = no.dataset.no; CX.no = CX.no === id ? '' : id; desenharCaminho(); document.querySelector(`[data-no="${id}"]`)?.focus(); return; }
  if (!janelaCx()?.open || document.getElementById('janela').open) return;
  if (ev.key === 'Escape') { sairUmNivel(ev); return; }
  if (/^(TEXTAREA|SELECT|INPUT)$/.test(ev.target.tagName) || ev.metaKey || ev.ctrlKey || ev.altKey || ev.shiftKey) return;
  if (ev.key === 'ArrowRight') { ev.preventDefault(); passarCaixa(1); }
  if (ev.key === 'ArrowLeft') { ev.preventDefault(); passarCaixa(-1); }
});
window.addEventListener('resize', () => requestAnimationFrame(desenharCaminho));
