/**
 * Nova plataforma, pedir e acompanhar: um só botão para pedir, em qualquer página, e cada pedido
 * vai para o sítio dele. O texto do projecto fica no Canvas, o código em Trabalho, a escolha em
 * Decisões. Não há aqui um caminho novo: chama o que cada página já fazia.
 */
/* eslint-disable no-unused-vars, no-undef */
const PD = { relogio: 0, porDesenhar: false };

/** `para`: canvas · produto · decisao · tarefa. Sem ele, conforme a página onde se está. */
async function pedirAlgo({ para = '', caixa: qual = '', texto = '' } = {}) {
  // Tudo se pede na mesa (mesa.js), com o projecto à vista. O texto do Canvas tem o seu caminho, caixa a caixa.
  if (para !== 'canvas') return abrirMesa({ texto, saida: { produto: 'mudanca', decisao: 'decisao', tarefa: 'depois' }[para] || (S.pag === 'Decisões' ? 'decisao' : '') });
  const noCanvas = !S.sub;
  if (noCanvas) await ler('tarefas', 'motores');
  const m = S.d.motores || {};
  const falta1 = ligada() ? '' : 'Falta ligar um repositório, em Definições.';
  const prontos = Object.keys(MOTOR).filter((k) => m[k]?.ready);
  const semMotor = noCanvas && !falta1 && !prontos.length;
  janela('O que precisa?', [
    { id: 'texto', nome: 'Diga-o como diria a uma pessoa', tipo: 'texto', padrao: 'pedido', linhas: 6, ajuda: 'O que quer ver a funcionar, para quem, e o que não pode mudar.', valor: texto, obrigatorio: true },
    { id: 'para', nome: 'É sobre quê?', tipo: 'cartoes', dobra: 'É sobre:', valor: para || (S.pag === 'Decisões' ? 'decisao' : S.pag === 'Canvas' && noCanvas && !falta1 && !semMotor ? 'canvas' : 'produto'), opcoes: [
      ['produto', 'O produto', falta1 || 'O Claude muda o código. Acompanha em Trabalho.', falta1],
      ...(noCanvas ? [['canvas', 'O texto do Canvas', falta1 || (semMotor ? 'Falta ligar uma IA, em Definições.' : 'A IA reescreve uma caixa. Aprova no Canvas.'), falta1 || semMotor]] : []),
      ['decisao', 'Uma escolha', 'A IA prepara opções. Decide em Decisões.'],
      ['tarefa', 'Fica para depois', 'Guarda-se em Trabalho, por fazer.'],
    ] },
    ...(noCanvas ? [
      { id: 'caixa', nome: 'Que caixa?', tipo: 'escolha', valor: qual, quando: ['para', 'canvas'], opcoes: [...CM.BLOCKS.map((b) => [b.id, b.name]), [CM.ALL, 'O canvas inteiro']] },
      { id: 'motor', nome: 'Quem faz?', tipo: 'cartoes', valor: prontos.length === 1 ? prontos[0] : '', quando: ['para', 'canvas'], opcoes: Object.entries(MOTOR).map(([k, x]) => [k, x.nome, m[k]?.ready ? x.quando : m[k]?.missing || 'Não consegui ver se está ligado.', !m[k]?.ready]) },
    ] : []),
  ], async (v) => {
    const fechar1 = () => document.getElementById('janela').close();
    if (pedeSincronizar(v.texto)) { fechar1(); return sincronizar(); }
    if (!v.para) throw new Error('Diga sobre o que é.');
    if (v.para === 'decisao') return abrirOpcoes(v.texto);
    if (v.para === 'tarefa') {
      const t = await criarTarefa({ titulo: curto(v.texto, 120), texto: v.texto });
      avisar('Guardada em Trabalho.', ['Abrir', () => abrirTrabalho(t)]);
      return carregar();
    }
    if (v.para === 'canvas') {
      if (!v.motor) throw new Error('Escolha quem faz.');
      if (pontoDe(v.caixa) !== 'pedir') throw new Error('Esta caixa já tem um pedido por acabar. Abra-a no Canvas.');
      Object.assign(px(v.caixa), { texto: v.texto, motor: v.motor });
      fechar1();
      await ir({ pag: 'Canvas', vista: 'quadro' });
      abrirCaixa(v.caixa);
      return enviarPedido(v.caixa);
    }
    S.ped = { ...pedidoVazio(), texto: v.texto };
    fechar1();
    await ir({ pag: 'Trabalho', tarefa: 'nova' });
    return prepararPedido();
  }, { botao: 'Pedir', rascunho: `pedir:${S.pid}` });
}

/** Cada tarefa abre onde se trata dela: a do canvas na sua caixa, as outras em Trabalho. */
async function abrirTrabalho(t) {
  if (!t.canvasBox || S.sub || ['completed', 'cancelled'].includes(t.status)) return ir({ pag: 'Trabalho', tarefa: t.id });
  await ir({ pag: 'Canvas', vista: 'quadro' });
  return abrirCaixa(t.canvasBox);
}

// ---- acompanhar ------------------------------------------------------------------------
const aCorrer = () => lista(S.d.tarefas).filter((t) => TaskState.laneOf(t) === 'ai');
/** No menu, em todas as páginas: pedir, e o que a IA está a fazer agora. */
const menuPedir = () => { // o botão fica no telemóvel ao pé do polegar (barra, em app.js)
  const l = aCorrer();
  return `<div class="pedir">${bt('Pedir', () => pedirAlgo(), 'p')}${l.length ? `<button type="button" class="n anda" ${faz(() => (l.length === 1 ? abrirTrabalho(l[0]) : ir({ pag: 'Trabalho', tarefa: '', vista: 'guiado' })))}><span>${l.length === 1 ? h(curto(l[0].title, 44)) : `A IA está em ${l.length} tarefas`}</span></button>` : ''}</div>`;
};
const AO_VIVO = ['Hoje', 'Trabalho', 'Decisões'];
const aEscrever = () => /^(TEXTAREA|INPUT|SELECT)$/.test(document.activeElement?.tagName || '') && document.getElementById('app').contains(document.activeElement);

/** Enquanto a IA trabalha, pergunta como vai. Diz quando acaba, e nunca tira o cursor a quem escreve. */
/** Uma alteração aberta que só espera pelo CI: ele acaba sem mudar a tarefa. */
const esperaCI = () => S.pag === 'Trabalho' && S.tarefa && S.d.mudanca?.ci?.state === 'pending' && !S.d.mudanca.gate.canMerge;
function vigiarPedidos() {
  clearTimeout(PD.relogio);
  if (!S.pid || !S.user || ehCliente() || (!aCorrer().length && !PD.porDesenhar && !esperaCI() && N().construcao?.estado !== 'ligada')) return;
  const { pid } = S;
  PD.relogio = setTimeout(async () => {
    const antes = lista(S.d.tarefas);
    const novas = document.hidden ? null : await FONTES.tarefas().catch(() => null);
    if (pid !== S.pid) return;
    // Numa construção é o servidor que começa a peça seguinte, ou que diz porque parou.
    if (novas && N().construcao?.estado === 'ligada') { const n = await FONTES.nova().catch(() => null); if (pid !== S.pid) return; if (n && n.rev >= N().rev && JSON.stringify(n.construcao) !== JSON.stringify(N().construcao)) { S.d.nova = n; PD.porDesenhar = true; } }
    const mudou = novas && JSON.stringify(novas) !== JSON.stringify(antes);
    if (mudou) { S.d.tarefas = novas; PD.porDesenhar = true; avisarAcabadas(antes, novas); }
    const aberta = S.pag === 'Trabalho' && S.tarefa && S.tarefa !== 'nova';
    if (aberta) {
      // Uma tarefa aberta só se lê outra vez se for ela que mudou. Enquanto os testes do repositório correm, pergunta-se só por eles.
      const esta = (l) => JSON.stringify(lista(l).find((t) => t.id === S.tarefa) || null);
      const id = S.tarefa;
      const outra = mudou && esta(novas) !== esta(antes);
      const ci = !outra && esperaCI() && !document.hidden ? await api(`${W({ id })}/change/ci`).catch(() => null) : null;
      if (pid !== S.pid || id !== S.tarefa) return;
      PD.porDesenhar = false;
      if (outra || (ci && ci.state !== 'pending')) await relerAberta({ novo: true }).catch(() => null); else if (mudou) refazerMenu();
      vigiarPedidos();
      return;
    }
    if (!PD.porDesenhar || aEscrever()) { vigiarPedidos(); return; }
    PD.porDesenhar = false;
    if (AO_VIVO.includes(S.pag) || (S.pag === 'Canvas' && S.vista === 'quadro')) desenhar(); else { refazerMenu(); vigiarPedidos(); }
  }, esperaCI() && !aCorrer().length ? 15000 : 6000);
}
/**
 * O que outra pessoa, ou a IA pela ligação dela, mudou enquanto esta página estava aberta. Pergunta de meio em meio
 * minuto, e logo que se volta à página. Nunca mexe no que alguém está a escrever: aí só o menu se acerta.
 */
let relogioFora = 0;
let foraEm = 0;
function vigiarFora() { clearTimeout(relogioFora); foraEm = foraEm || Date.now(); relogioFora = setTimeout(verFora, 30000); }
async function verFora() {
  clearTimeout(relogioFora);
  if (!S.pid || !S.user || ehCliente() || !S.d.nova || !S.d.tarefas) return;
  const { pid } = S;
  const parado = document.hidden || S.ecra || S.reuniao || aEscrever() || document.querySelector('dialog[open]');
  if (!parado) {
    foraEm = Date.now();
    const [nova1, tarefas1, decisoes1] = await Promise.all([FONTES.nova(), FONTES.tarefas(), FONTES.decisoes()].map((x) => x.catch(() => null)));
    if (pid !== S.pid) return;
    const outra = (a, b) => a && JSON.stringify(a) !== JSON.stringify(b);
    const mudou = (nova1 && nova1.rev > N().rev) || outra(tarefas1, S.d.tarefas) || outra(decisoes1, S.d.decisoes);
    if (mudou && !aEscrever() && !document.querySelector('dialog[open]')) {
      if (nova1 && nova1.rev >= N().rev) S.d.nova = nova1;
      if (tarefas1) S.d.tarefas = tarefas1;
      if (decisoes1) S.d.decisoes = decisoes1;
      delete S.d.historico;
      if (['Hoje', 'Trabalho', 'Decisões', 'Requisitos', 'Plano', 'Publicar', 'Observar'].includes(S.pag) && !S.tarefa) { await ler(...PAGINAS[S.pag].fontes); if (pid === S.pid && !aEscrever()) desenhar(); } else refazerMenu();
    }
  }
  vigiarFora();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - foraEm > 10000) correr(verFora); });
const refazerMenu = () => { const n = document.querySelector('nav.menu'); if (n && !n.contains(document.activeElement)) n.outerHTML = menu(); const b = document.querySelector('nav.atalhos1'); if (b) { b.nextElementSibling?.remove(); b.outerHTML = barra(); } const t = document.querySelector('.topo-tel'); if (t) t.outerHTML = topoTel(); };
function avisarAcabadas(antes, novas) {
  const corria = new Set(antes.filter((t) => TaskState.laneOf(t) === 'ai').map((t) => t.id));
  const t = novas.find((x) => corria.has(x.id) && TaskState.laneOf(x) === 'you');
  if (t && t.id !== S.tarefa && !(CX.id && CX.id === t.canvasBox)) avisar(`${TaskState.stateOf(t).label}: ${curto(t.title, 70)}`, ['Abrir', () => { fecharCaixa(); return abrirTrabalho(t); }]);
}
