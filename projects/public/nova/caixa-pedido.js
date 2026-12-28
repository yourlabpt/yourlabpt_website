/**
 * Nova plataforma, pedir uma mudança a partir de uma caixa do Canvas (quadro.js), sem sair dela:
 * a pessoa escreve o que quer, escolhe quem faz, vê o antes e o depois, e aprova.
 *
 * Não há aqui um caminho novo: um pedido é uma tarefa como as outras (com a caixa em `canvasBox`),
 * o trabalho vai para um ramo à parte, e «Aprovar» é o mesmo «Juntar» da página Trabalho.
 *   DeepInfra → work-items/:id/resolve e resolve/apply (só yourlab/canvas.md, e só a caixa pedida)
 *   Claude no servidor → work-items/:id/claude/run com onde=local, ou change/revise noutra ronda
 */
/* eslint-disable no-unused-vars, no-undef */
/** Por caixa: o texto, quem faz, o que está a acontecer aqui e o que correu mal. */
const PX = { caixas: {}, lidas: {} };
const px = (id) => { const k = `${S.pid}:${id}`; return PX.caixas[k] || (PX.caixas[k] = { texto: '', motor: '', aFazer: '', erro: '', outra: false }); };
const MOTOR = {
  deepinfra: { nome: 'DeepInfra, rápido', quando: 'Só reescreve o texto. Cerca de um minuto, pago por pedido.' },
  servidor: { nome: 'Claude no servidor, a fundo', quando: 'Confirma no código. Alguns minutos, e pode sair daqui.' },
};
const nomeCaixa = (id) => (id === CM.ALL ? 'o canvas inteiro' : `«${CM.by(id).name}»`);

/** O pedido ainda aberto desta caixa, se houver: um de cada vez. */
const pedidoDe = (id) => lista(S.d.tarefas).find((t) => t.canvasBox === id && !['completed', 'cancelled'].includes(t.status)) || null;
/** Em que ponto está: pedir · fazer · trabalhar · responder · rever · falhou. */
function pontoDe(id) {
  if (px(id).aFazer) return 'fazer';
  const t = pedidoDe(id);
  if (!t) return 'pedir';
  if (t.askedByClaude) return 'responder';
  if (t.change?.status === 'open' && !t.forClaude) return 'rever';
  if (t.forClaude && TaskState.stateOf(t).tone !== 'failed') return 'trabalhar';
  return 'falhou';
}
const SINAL = { fazer: 'A IA está a escrever', trabalhar: 'O Claude está a trabalhar', responder: 'O Claude tem uma pergunta', rever: 'À espera do seu sim', falhou: 'O pedido não chegou ao fim' };
const sinalDe = (id) => (S.sub ? '' : SINAL[pontoDe(id)] || '');

/** A tarefa inteira e a alteração: a lista só traz o resumo. */
async function lerPedido(id) {
  const t = pedidoDe(id);
  if (!t) return;
  // A ronda conta: uma versão nova não muda a data da tarefa, e nunca se aprova o que não se viu.
  const chave = [t.id, t.updatedAt, t.status, t.change?.status, t.change?.round].join(':');
  const antes = PX.lidas[t.id];
  if (antes?.chave === chave) return;
  const e = { chave, t: antes?.t || null, rv: null, erro: '' };
  PX.lidas[t.id] = e;
  try {
    const r = await api(T(t));
    e.t = r.workItem || r.task || r;
    if (e.t.change?.status === 'open') e.rv = await api(`${W(t)}/change`);
  } catch (x) { e.erro = x.message; }
  if (PX.lidas[t.id] === e) { pintarCaixa(); esperarCI(t, e); }
}
/** O CI acaba sem mudar a tarefa: enquanto corre, e com a janela aberta, volta-se a perguntar. */
function esperarCI(t, e) {
  if (e.rv?.ci.state !== 'pending' || e.rv.gate.canMerge) return;
  setTimeout(async () => {
    if (PX.lidas[t.id] !== e) return;
    if (CX.id !== t.canvasBox) { delete PX.lidas[t.id]; return; } // fechou-se: ao abrir outra vez lê-se de novo
    try { e.rv = await api(`${W(t)}/change`); } catch { /* tenta-se outra vez a seguir */ }
    if (PX.lidas[t.id] === e) { pintarCaixa(); esperarCI(t, e); }
  }, 10000);
}

// ---- quem faz --------------------------------------------------------------------------
const guardarConta = () => janela('A conta do Claude no servidor', [{ id: 'token', nome: 'Chave', tipo: 'password', obrigatorio: true }], async (v) => { await api('/claude-runner', { method: 'PUT', body: v }); esquecer('motores', 'claude'); await ler('motores'); pintarCaixa(); dizer('Guardada. Já pode escolher o Claude no servidor.'); }, { texto: 'Corra «claude setup-token» no seu computador e cole aqui o que aparece. Faz-se uma vez, e vale para todos os projectos.' });
/** Pergunta sempre quem faz. Só vem escolhido quando há um só que se pode usar. */
function escolherMotor(id) {
  const m = S.d.motores;
  if (!m) { if (falhou('motores')) return `<p class="erro">${h(falhou('motores'))}</p>`; ler('motores').then((leu) => { if (leu) pintarCaixa(); }); return '<p class="m">A ver que IA pode usar…</p>'; }
  const e = px(id);
  const prontos = Object.keys(MOTOR).filter((k) => m[k].ready);
  if (!prontos.includes(e.motor)) e.motor = prontos.length === 1 ? prontos[0] : '';
  return `<fieldset class="cx-motores"><legend>Quem faz?</legend>${Object.entries(MOTOR).map(([k, x]) => `<label class="${m[k].ready ? '' : 'cx-parado'}"><input type="radio" name="cxMotor" id="cxMotor-${k}" value="${k}" ${e.motor === k ? 'checked' : ''} ${m[k].ready ? '' : 'disabled'} /><span><b>${x.nome}</b><span>${m[k].ready ? `${x.quando}${k === 'servidor' && m[k].ahead ? ` Há ${conta(m[k].ahead, 'trabalho', 'trabalhos')} à frente.` : ''}` : h(m[k].missing)}</span></span></label>${k === 'servidor' && m[k].setup ? btCx('Guardar a conta do Claude', guardarConta) : ''}`).join('')}</fieldset>${prontos.length ? '' : btCx('Abrir Definições', () => { fecharCaixa(); return ir({ pag: 'Definições', tab: 'IA' }); }, 's')}`;
}
const podeEnviar = (id) => Boolean(px(id).motor && (px(id).texto.trim().length >= 4 || (id === CM.ALL && pontoDe(id) !== 'rever')));
const botaoEnviar = (id, nome) => `<div class="fila">${btCx(nome, () => enviarPedido(id), 'p', `id="cxEnviar" ${podeEnviar(id) ? '' : 'disabled'}`)}${px(id).outra ? btCx('Cancelar', () => { px(id).outra = false; px(id).texto = ''; pintarCaixa(); }, 's') : ''}</div>`;

// ---- enviar ----------------------------------------------------------------------------
/** O que a DeepInfra escreve: só canvas.md, e do que devolve só entra a caixa pedida. */
async function pelaDeepInfra(id, caminho, nota, base) {
  const r = await api(`${caminho}/resolve`, { method: 'POST', body: nota ? { feedback: nota } : {} });
  const f = lista(r.files).find((x) => x.path === CM.FILE);
  const content = f ? CM.onlyBox(base, f.content, id) : '';
  if (!content) throw new Error(r.summary || r.refused || 'A IA não escreveu nada para esta caixa. Diga o pedido de outra maneira.');
  if (!CM.changedBoxes(base, content).length) throw new Error('A IA devolveu o texto que já lá estava. Diga melhor o que quer ver diferente.');
  await api(`${caminho}/resolve/apply`, { method: 'POST', body: { files: [{ path: CM.FILE, content }], decisions: [] } });
}
async function enviarPedido(id) {
  const e = px(id);
  if (e.aFazer || !podeEnviar(id)) return;
  const { pid } = S;
  const nota = e.texto.trim() || 'Escreve as caixas que faltam e corrige as que já não são verdade.';
  const { motor } = e;
  const aberto = pedidoDe(id);
  const ronda = pontoDe(id) === 'rever' ? PX.lidas[aberto.id]?.rv : null;
  Object.assign(e, { erro: '', aFazer: motor === 'deepinfra' ? 'A DeepInfra está a reescrever. Costuma demorar até um minuto.' : 'A enviar ao Claude no servidor…' });
  pintarCaixa();
  try {
    if (ronda) {
      const c = W(aberto);
      if (motor === 'deepinfra') { const f = ronda.files.find((x) => x.path === CM.FILE); await pelaDeepInfra(id, c, nota, f ? f.after : (await lerFicheiro(CM.FILE)).content || ''); } else {
        const r = await api(`${c}/change/revise`, { method: 'POST', body: { note: nota, onde: 'local' } });
        if (r.run?.error) throw new Error(r.run.error);
      }
    } else {
      const texto = CM.changePrompt(foto(), id, S.d.projecto.name, nota, id === CM.ALL ? undefined : doQuadro(id));
      const base = motor === 'deepinfra' ? (await lerFicheiro(CM.FILE)).content || '' : '';
      if (pid !== S.pid) return;
      if (aberto) await api(T(aberto), { method: 'PATCH', body: { descriptionMarkdown: texto } });
      const t = aberto || await criarTarefa({ titulo: curto(`Canvas: mudar ${nomeCaixa(id)}`, 140), texto, tamanho: 'low', sub: '', refs: [{ type: 'canvas', id }, { type: 'artifact', id: CM.FILE }] });
      const c = `/${encodeURIComponent(pid)}/work-items/${encodeURIComponent(t.id)}`;
      if (motor === 'deepinfra') await pelaDeepInfra(id, c, '', base);
      else await api(`${c}/claude/run`, { method: 'POST', body: { onde: 'local' } });
    }
    Object.assign(e, { texto: '', outra: false, motor: '' });
  } catch (x) { e.erro = x.message; }
  e.aFazer = '';
  if (pid === S.pid) await relerPedidos();
}
async function relerPedidos(...mais) {
  PX.lidas = {};
  esquecer('tarefas', 'motores', 'historico', ...mais);
  await carregar();
}

// ---- decidir ---------------------------------------------------------------------------
/** Uma acção de cada vez, com o motivo à vista se falhar. */
const decidir = (id, aviso, fn, ...reler) => async () => {
  const e = px(id);
  if (e.aFazer) return;
  Object.assign(e, { erro: '', aFazer: aviso });
  pintarCaixa();
  let feito = '';
  try { feito = await fn(); Object.assign(e, { texto: '', outra: false, motor: '' }); } catch (x) { e.erro = x.message; }
  e.aFazer = '';
  await relerPedidos(...reler);
  if (feito) dizer(feito);
};
const aprovar = (id, t) => decidir(id, 'A juntar ao projecto…', async () => { await api(`${W(t)}/change/merge`, { method: 'POST', body: {} }); return 'Aprovado. O canvas já mostra o texto novo.'; }, 'pasta', 'decisoes', 'projecto');
/** O que prende a aprovação e a IA sabe resolver, pedido de uma vez. */
const desbloquear = (id, t) => decidir(id, 'A IA está a resolver…', async () => { const r = await api(`${W(t)}/change/desbloquear`, { method: 'POST', body: {} }); if (r.run?.error) throw new Error(r.run.error); return r.resolvido ? 'Resolvido. Veja como ficou, e aprove.' : r.run ? 'Enviado ao Claude. Volta para aqui quando acabar.' : 'Ficou na fila da IA. Falta começar, em Trabalho.'; });
const fecharPedido = (t) => api(T(t), { method: 'PATCH', body: { status: 'cancelled' } });
const recusar = (id, t) => decidir(id, 'A deitar fora…', async () => { await api(`${W(t)}/change/reject`, { method: 'POST', body: { reason: 'Recusada no quadro do Canvas.' } }); await fecharPedido(t); return 'Recusado. O canvas fica como estava.'; });
const desistir = (id, t) => decidir(id, 'A parar…', async () => { if (t.forClaude) await api(`${W(t)}/claude`, { method: 'DELETE' }); if (t.change?.status === 'open') { await api(`${W(t)}/change/reject`, { method: 'POST', body: { reason: 'Parada no quadro do Canvas.' } }); } await fecharPedido(t); return 'Parado. O canvas fica como estava.'; });

// ---- o que se vê -----------------------------------------------------------------------
const textoDaCaixa = (b) => (b ? `<p class="cx-ideia">${h(maiuscula(b.say))}</p>${b.mean ? `<p>${h(b.mean)}</p>` : ''}${b.cards.map((c) => `<div class="cx-ponto"><b>${h(c.title)}</b>${[c.why, ...c.facts].filter(Boolean).map((x) => `<p>${h(maiuscula(x))}</p>`).join('')}${c.decision ? `<p><b>Decisão:</b> ${h(c.decision)}</p>` : ''}${c.open ? `<p class="cx-aberto">Em aberto: ${h(c.open)}</p>` : ''}</div>`).join('')}` : '<p class="m">Sem texto próprio: mostra o que dizem as páginas e os ficheiros.</p>');
function antesEDepois(rv) {
  const f = rv.files.find((x) => x.path === CM.FILE);
  const outros = rv.files.filter((x) => x.path !== CM.FILE);
  const [antes, depois] = f ? [CM.parse(f.before).blocks, CM.parse(f.after).blocks] : [{}, {}];
  const mudou = f ? CM.changedBoxes(f.before, f.after) : [];
  return `${mudou.map((x) => `<section class="cx-compara"><h4>${h(CM.by(x).name)}</h4><div><div><small>Hoje</small>${antes[x] ? textoDaCaixa(antes[x]) : `<p class="cx-ideia">${h(maiuscula(caixa(x).say) || 'Por escrever')}</p>`}</div><div class="cx-novo"><small>Fica assim</small>${textoDaCaixa(depois[x])}</div></div></section>`).join('')}${outros.length ? `<details><summary>Também ${outros.length === 1 ? 'muda um ficheiro' : `mudam ${outros.length} ficheiros`}</summary>${outros.map((x) => `<h4>${h(x.path)}, ${h(x.status)}</h4>${deUnificado(x.diff)}`).join('')}</details>` : ''}${f || outros.length ? '' : '<p>Esta alteração não muda nenhum ficheiro.</p>'}`;
}

const SUGESTOES = (id, faltas) => (id === CM.ALL ? [['Escrever o que falta', 'Escreve as caixas que ainda não têm texto. Não mudes as outras.'], ['Rever tudo', 'Relê todas as caixas e corrige as que já não são verdade.']] : [
  ['Mais simples', 'Diz isto em palavras mais simples, para quem não é técnico.'],
  ['Mais curto', 'Encurta: fica só o essencial.'],
  ...(faltas ? [['Tratar do que falta', 'Trata do que está em falta nesta caixa. O que não se sabe fica em aberto.']] : []),
]);
/** O pedido, no ponto em que está. `faltas`: quantas coisas a caixa tem por resolver. */
function painelPedido(id, faltas = 0) {
  const e = px(id);
  const ponto = pontoDe(id);
  const erro = e.erro ? `<p class="erro" role="alert">${h(e.erro)}</p>` : '';
  const campo = (rotulo, exemplo) => `<label class="campo" for="cxPedido">${rotulo}</label><textarea id="cxPedido" rows="3" placeholder="${h(exemplo)}">${h(e.texto)}</textarea>`;
  if (ponto === 'fazer') return `<div class="cx-pedido cx-anda" role="status"><h3>${h(e.aFazer)}</h3><p>Nada muda no projecto sem o seu sim.</p></div>`;
  if (ponto === 'pedir' || ponto === 'falhou') {
    if (!ligada()) return `<div class="cx-pedido"><h3>Pedir uma mudança</h3><p>A IA escreve no repositório do projecto, e este ainda não tem um.</p>${btCx('Ligar um repositório', sair1(() => ir({ pag: 'Definições' })), 'p')}</div>`;
    const t = ponto === 'falhou' ? pedidoDe(id) : null;
    if (t) { lerPedido(id); const inteira = PX.lidas[t.id]?.t; if (inteira && e.retomada !== t.id) { e.retomada = t.id; e.texto = e.texto || CM.askedOf(inteira.descriptionMarkdown); } }
    const razao = t && !e.erro ? lista(t.runs).at(-1)?.error || lista(PX.lidas[t.id]?.t?.updates).filter((u) => u.note).at(-1)?.note || '' : '';
    return `<div class="cx-pedido"><h3>${t ? 'O pedido não chegou ao fim' : id === CM.ALL ? 'O que quer reconstruir?' : 'Pedir uma mudança'}</h3>${razao ? `<p class="erro">${h(razao)}</p>` : ''}${erro}${campo(id === CM.ALL ? 'Diga o que quer, ou deixe vazio para escrever o que falta' : 'O que quer mudar nesta caixa?', id === CM.ALL ? 'O projecto agora também vende a hotéis.' : 'Escreva como diria a uma pessoa.')}<div class="fila cx-sugestoes">${SUGESTOES(id, faltas).map(([n, x]) => btCx(n, () => { e.texto = x; pintarCaixa(); document.getElementById('cxPedido')?.focus(); })).join('')}</div>${escolherMotor(id)}${botaoEnviar(id, t ? 'Tentar outra vez' : id === CM.ALL ? 'Reconstruir' : 'Reconstruir esta caixa')}${t ? btCx('Desistir deste pedido', desistir(id, t), 'elo') : '<p class="m">Vê primeiro como fica, e só depois aprova.</p>'}</div>`;
  }
  const t = pedidoDe(id);
  lerPedido(id);
  const lida = PX.lidas[t.id];
  const pediu = CM.askedOf(lida?.t?.descriptionMarkdown);
  const dito = pediu ? `<p class="m">Pediu: ${h(curto(pediu, 240))}</p>` : '';
  if (ponto === 'trabalhar') {
    const passos = lista(lida?.t?.runs).at(-1)?.progress || [];
    return `<div class="cx-pedido cx-anda" role="status"><h3>${h(TaskState.stateOf(t).label)}</h3>${dito}${passos.length ? filas(passos.slice(-4).map((x) => h([maiuscula(x.step), x.note].filter(Boolean).join(': ')))) : `<p>${h(TaskState.stateOf(t).next)}</p>`}<p class="m">Pode fechar esta janela. O quadro avisa quando houver que aprovar.</p>${erro}<div class="fila">${btCx('Parar', desistir(id, t), 's')}</div></div>`;
  }
  if (ponto === 'responder') {
    const q = lista(lida?.t?.questions).find((x) => x.question && !x.answer);
    const p = PerguntaIA.separar(q?.question || 'O Claude tem uma pergunta.', { opcoes: q?.options, recomendada: q?.recommended });
    const mandar = (answer) => decidir(id, 'A enviar a resposta…', async () => { const r = await api(`${W(t)}/answer`, { method: 'POST', body: { answer } }); if (r.run?.error) throw new Error(r.run.error); return 'Enviada. O Claude continua com a sua resposta.'; })();
    const inteira = (k) => `Opção ${String.fromCharCode(65 + k)}: ${p.opcoes[k]}`;
    return `<div class="cx-pedido"><h3>${h(p.pergunta)}</h3>${p.contexto ? `<p>${h(p.contexto)}</p>` : ''}${dito}${erro}${p.opcoes.length ? `<div class="opcoes" role="group" aria-label="Respostas possíveis">${p.opcoes.map((o, k) => btCx(`<b>${String.fromCharCode(65 + k)}.</b> ${h(o)}${k === p.recomendada ? ' <span class="m">Recomendada</span>' : ''}`, () => { px(id).texto = px(id).texto === inteira(k) ? '' : inteira(k); pintarCaixa(); }, 'o', `aria-pressed="${e.texto.startsWith(inteira(k))}"`)).join('')}</div>` : ''}${campo('A sua resposta', '')}<div class="fila">${btCx('Responder', async () => { const answer = px(id).texto.trim(); if (!answer) throw new Error(p.opcoes.length ? 'Escolha uma opção, ou escreva a resposta.' : 'Escreva a resposta.'); await mandar(answer); }, 'p')}${btCx('Decida você, e continue', () => mandar(PerguntaIA.SEGUE), 's')}${btCx('Parar', desistir(id, t), 's')}</div></div>`;
  }
  const rv = lida?.rv;
  if (!rv) return `<div class="cx-pedido"><h3>À espera do seu sim</h3>${lida?.erro ? `<p class="erro">${h(lida.erro)}</p>${btCx('Ler outra vez', () => { delete PX.lidas[t.id]; pintarCaixa(); }, 's')}` : '<p>A ler o antes e o depois…</p>'}</div>`;
  const presos = lista(rv.blocks);
  const daIa = presos.some((b) => b.who === 'ia');
  return `<div class="cx-pedido cx-rever"><h3>Fica bem assim?${rv.change.round > 1 ? ` Versão ${rv.change.round}` : ''}</h3>${dito}${antesEDepois(rv)}${presos.length ? `<div class="cx-presa">${presos.map((b) => `<p><b>${h(b.title)}.</b> ${h(b.text)}</p>`).join('')}${btCx('Ver tudo o que a prende', sair1(() => ir({ pag: 'Trabalho', tarefa: t.id })), 'elo')}</div>` : ''}${erro}${e.outra ? `${campo('O que falta mudar?', 'A primeira frase ainda está comprida.')}${escolherMotor(id)}${botaoEnviar(id, 'Pedir outra versão')}` : `<div class="fila">${daIa ? btCx('Resolver com a IA', desbloquear(id, t), 'p') : rv.gate.canMerge ? btCx(presos.length ? 'Tentar aprovar outra vez' : 'Aprovar', aprovar(id, t), 'p') : btCx('Tratar do que falta', sair1(() => ir({ pag: 'Trabalho', tarefa: t.id })), 'p')}${btCx('Pedir outra versão', () => { e.outra = true; e.texto = ''; pintarCaixa(); document.getElementById('cxPedido')?.focus(); }, 's')}${btCx('Recusar', recusar(id, t), 's')}</div>`}</div>`;
}

document.addEventListener('input', (ev) => {
  if (!CX.id || !janelaCx()?.contains(ev.target)) return;
  if (ev.target.id === 'cxPedido') px(CX.id).texto = ev.target.value;
  else if (ev.target.name === 'cxMotor') px(CX.id).motor = ev.target.value;
  else return;
  const b = document.getElementById('cxEnviar');
  if (b) b.disabled = !podeEnviar(CX.id);
});
