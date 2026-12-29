/**
 * Nova plataforma, um aspecto do Canvas lido por inteiro (dentro da janela de quadro.js): o que ele
 * quer dizer neste projecto, os cinco pontos que uma leitura completa cobre, com as palavras de onde
 * vêm, e o que prende nos outros. O que se espera de cada ponto está em canvas-guia.js; a leitura vem
 * de lib/packs-canvas.js, já conferida. A pontuação é contada aqui, nunca dada pela IA.
 *
 * Um ponto em falta resolve-se onde a resposta vive: no texto da caixa, na resposta do canvas ou em
 * Perguntas. Esta janela não guarda respostas.
 */
/* eslint-disable no-unused-vars, no-undef */
const CG = window.CanvasGuia;
/** Aspectos que a IA está a ler agora, por projecto, e o que correu mal. */
const LC = { aLer: {}, erro: {}, todos: '' };
const chaveLc = (id) => `${S.pid}:${id}`;
const leituraDe = (id) => (S.sub ? null : N().leituras?.[id] || null);
const notaDe = (id) => CG.nota(leituraDe(id) && { ...leituraDe(id), id });

async function lerAspecto(id, { calado = false } = {}) {
  const k = chaveLc(id);
  const { pid } = S;
  if (LC.aLer[k]) return false;
  LC.aLer[k] = true;
  LC.erro[k] = '';
  if (!calado) desenhar();
  try {
    const r = await api(`${Q()}/nova/canvas`, { method: 'POST', body: { accao: 'ler', aspecto: id } });
    if (pid === S.pid) { S.d.nova = r.nova; esquecer('historico'); }
  } catch (e) { LC.erro[k] = e.message; }
  delete LC.aLer[k];
  if (pid === S.pid) desenhar();
  return !LC.erro[k];
}
/** Um a um, para se ver chegar. Pára ao primeiro que a ligação recusar: os outros iam falhar da mesma maneira. */
async function lerTodos() {
  const l = CG.ASPECTOS.filter((a) => !leituraDe(a.id) || leituraDe(a.id).velha);
  const fila = l.length ? l : CG.ASPECTOS;
  const { pid } = S;
  for (const [i, a] of fila.entries()) {
    if (pid !== S.pid) break;
    LC.todos = `A ler ${CG.nome(a.id)}, ${i + 1} de ${fila.length}…`;
    const ok = await lerAspecto(a.id);
    if (!ok && !/ainda não diz nada|servem a qualquer projecto/.test(LC.erro[chaveLc(a.id)])) { avisar(LC.erro[chaveLc(a.id)], null, true); break; }
  }
  LC.todos = '';
  if (pid === S.pid) desenhar();
}

// ---- o que se vê -----------------------------------------------------------------------
/** Cinco bocados, um por ponto ou por degrau. O nome de cada estado está sempre escrito ao lado. */
const barraLc = (l) => `<span class="lc-barra" aria-hidden="true">${l.map((x) => `<i class="lc-${x}"></i>`).join('')}</span>`;
const barraPontos = (id) => barraLc(CG.de(id).pontos.map((p) => leituraDe(id)?.pontos[p.id]?.nivel || 'nada'));
/** Do quadro: uma linha curta no pé de cada caixa. */
const peNota = (id) => { const x = notaDe(id); return x ? `Sabe-se ${x.valor} de 100${leituraDe(id).velha ? ', a reler' : ''}` : ''; };

/** A resposta a um ponto vai para onde vive: o texto da caixa, se há repositório; senão a pergunta do canvas que o enche. */
const RESPONDE = { case: ['valor', 'problema'], func: ['essencial', 'actividades'], ctx: ['parceiros'], org: ['recursos', 'custos'], qual: ['falhar'] };
/** Um só sítio para os dois casos: escreve-se a resposta, ou deixa-se vazio e a pergunta segue para quem souber. */
const responderPonto1 = (id, ponto, pede) => () => {
  const q = lista(RESPONDE[id]).map((k) => perguntas().find((x) => x.id === k)).find(Boolean);
  const sitio = ligada() || q;
  return janela(ponto.nome, [...(sitio ? [{ id: 'texto', nome: pede, tipo: 'texto', linhas: 3, padrao: '', ajuda: `Assim serve, noutro negócio: ${ponto.bom} Se não souber, deixe vazio: a pergunta fica guardada para quem souber.` }] : []), { id: 'context', nome: 'Quem é que sabe?', padrao: '', ...(sitio ? {} : { ajuda: 'A pergunta fica em Perguntas, com este nome.' }) }], async (v) => {
    const t = String(v.texto || '').trim();
    if (!t) {
      await api(`${P()}/questions`, { method: 'POST', body: { question: pede, context: [v.context, `Canvas, ${CG.nome(id)}: ${ponto.nome.toLowerCase()}`].filter(Boolean).join('. '), status: 'open' } });
      esquecer('projecto');
      await carregar();
      dizer('Guardada em Perguntas.');
    } else if (ligada()) {
      px(id).texto = `Junta isto à caixa: ${t}\n(responde a: ${pede})`;
      pintarCaixa();
      const c = document.getElementById('cxPedido');
      c?.scrollIntoView({ block: 'center' });
      c?.focus({ preventScroll: true });
      dizer('A resposta está no pedido, pronta a enviar. Vê o antes e o depois, e só muda com o seu sim.');
    } else {
      await mudar('canvas_responder', { sub: S.sub, bloco: q.id, texto: [respostas()[q.id]?.texto, t].filter(Boolean).join(' ') });
      dizer(`Guardado em «${q.pergunta}».`);
    }
  }, { botao: 'Continuar', ...(sitio ? {} : { texto: pede }) });
};
const jaPerguntado = (t) => doProjecto('clarificationQuestions').some((q) => q.question === t);

function umPonto(id, p) {
  const x = leituraDe(id)?.pontos[p.id];
  const nivel = x?.nivel || '';
  const pede = x?.falta || (nivel ? '' : p.pergunta);
  // Quando a frase já é a citação, lê-la duas vezes não ajuda.
  const igual = x?.diz && CG.corrido(x.diz).includes(CG.corrido(x.cita));
  return `<li class="lc-ponto"><div class="lc-cab"><b>${h(p.nome)}</b>${nivel ? `<span class="lc-nivel lc-${nivel}">${CG.NOME_NIVEL[nivel]}</span>` : ''}</div>
${x?.diz ? `<p>${h(x.diz)}${igual ? ` <span class="lc-onde">${h(x.onde)}</span>` : ''}</p>${igual ? '' : `<p class="m">«${h(x.cita)}» <span class="lc-onde">${h(x.onde)}</span></p>`}` : ''}
${!pede ? '' : jaPerguntado(pede) ? `<p class="m">${h(pede)} <span class="lc-onde">está em Perguntas</span></p>` : btCx(`<span>${h(pede)}</span><span class="lado">Responder</span>`, responderPonto1(id, p, pede), 'r lc-falta')}</li>`;
}
const comoLerAspecto = (id) => { const a = CG.de(id); return `<details class="lc-guia"><summary>O que é este aspecto, e como se lê</summary><div><p>${h(a.eo)}</p><h4>Porque existe</h4><p>${h(a.porque)}</p><h4>Como se lê</h4><p>${h(a.ler)}</p><h4>O que parece resposta e não é</h4>${filas(a.pontos.map((p) => `<b>${h(p.nome)}.</b> ${h(p.vago)}. <span class="lc-bem">Antes assim: ${h(p.bom)}</span>`))}<p class="m">Do Architecture Inception Canvas (arc42, ${h(a.arc)}), por palavras nossas.</p></div></details>`; };

/** A leitura de uma das oito caixas. Sem leitura mostra-se o que ela vai cobrir, e o botão que a pede. */
function blocoLeitura(id) {
  const a = CG.de(id);
  if (!a || S.sub) return '';
  const k = chaveLc(id);
  const l = leituraDe(id);
  const x = notaDe(id);
  const erro = LC.erro[k] ? `<p class="erro" role="alert">${h(LC.erro[k])}</p>` : '';
  const botao = LC.aLer[k] ? '<p class="lc-espera" role="status">A IA está a ler o que o projecto diz disto. Costuma demorar menos de um minuto.</p>' : btCx(l ? 'Ler outra vez' : 'Ler este aspecto', () => lerAspecto(id), l && !l.velha ? 'k' : 'p');
  if (!l) return `<section class="lc"><h3>O que uma leitura completa responde</h3><p>A IA procura cada resposta no que o projecto já diz, mostra as palavras de onde vem e o que ainda falta.</p>${erro}${botao}<ol class="lc-pontos">${a.pontos.map((p) => umPonto(id, p)).join('')}</ol>${comoLerAspecto(id)}</section>`;
  return `<section class="lc">
${l.velha || LC.aLer[k] || erro ? `<div class="lc-velha">${LC.aLer[k] ? '' : `<p>${l.velha ? 'O projecto mudou depois desta leitura.' : ''}</p>`}${erro}${botao}</div>` : ''}
<h3>O que quer dizer neste projecto</h3><p class="lc-sentido">${h(l.sentido)}</p>
${l.choques.map((c) => `<p class="lc-choque"><b>Não bate certo.</b> ${h(c.diz)} <span class="lc-onde">${c.onde.map(h).join(' e ')}</span></p>`).join('')}
<h3>O que se sabe, ponto a ponto</h3><div class="lc-nota"><p><strong>${x.valor}</strong> de 100</p><div>${barraPontos(id)}<p class="m">${x.fechados === x.de ? 'Os cinco pontos estão respondidos.' : `${x.fechados} de ${x.de} pontos respondidos.`} Lido ${h(quando(l.em))}.</p></div>${l.velha || LC.aLer[k] || erro ? '' : botao}</div>
<ol class="lc-pontos">${a.pontos.map((p) => umPonto(id, p)).join('')}</ol>
${l.muda.length ? `<h3>O que isto prende nos outros</h3><div class="w">${l.muda.map((m) => btCx(`<span><b>${h(CG.nome(m.para))}</b><br>${h(m.porque)}</span><span class="lado m">Abrir</span>`, () => abrirCaixa(m.para), 'r')).join('')}</div>` : ''}
${comoLerAspecto(id)}</section>`;
}

/** Por baixo do quadro: quanto se sabe do projecto, e o que ler a seguir. */
function linhaLeituras() {
  if (S.sub || ehCliente()) return '';
  const g = CG.notaGeral(N().leituras);
  const velhas = CG.ASPECTOS.filter((a) => leituraDe(a.id)?.velha).length;
  const pior = CG.ASPECTOS.filter((a) => leituraDe(a.id)).sort((a, b) => notaDe(a.id).valor - notaDe(b.id).valor)[0];
  const por1 = g.de - g.lidos;
  return cartao(`<div class="lc-geral"><div>${g.lidos ? `<p class="lc-num"><strong>${g.valor}</strong> de 100</p>` : ''}<h2>Quanto se sabe deste projecto</h2><p>${!g.lidos ? 'Leia os oito aspectos: cada um diz o que já está claro, com as palavras de onde vem, e a pergunta que falta fazer.' : `${por1 ? `${por1 === 1 ? 'Falta ler um aspecto' : `Falta ler ${por1} aspectos`}. ` : ''}${velhas ? `${velhas === 1 ? 'Um mudou' : `${velhas} mudaram`} desde a leitura. ` : ''}O que menos se sabe: ${h(CG.nome(pior.id))}.`}</p></div><div class="fila">${LC.todos ? `<p class="lc-espera" role="status">${h(LC.todos)}</p>` : `${por1 || velhas ? bt(g.lidos ? 'Ler o que falta' : 'Ler os oito aspectos', () => lerTodos(), g.lidos ? 's' : 'p') : ''}${pior ? bt(`Abrir ${h(CG.nome(pior.id))}`, () => abrirCaixa(pior.id), 's') : ''}`}</div></div>`, 'junto');
}
