/**
 * Nova plataforma: que resposta se quer da IA, e quem a dá. Quatro géneros de pedido (responder, propor, corrigir o
 * caderno, pensar a fundo), adivinhados pelas palavras (pedido-ia.js) e mudados com um toque; e o modelo de cada um, que a plataforma
 * escolhe pelo género e a pessoa muda quando quer (lib/motores.js). Diz-se sempre quem respondeu.
 */
/* eslint-disable no-unused-vars, no-undef */
FONTES.quemFaz = () => api('/nova-motores');
const NOME_MOTOR = { rapido: 'Rápido', sonnet: 'Sonnet', opus: 'Opus' };
const motorPronto = (id) => lista(S.d.quemFaz?.motores).find((m) => m.id === id)?.pronto !== false;
/** Quem responde se ninguém escolher: o do género do pedido, ou o do método, se a chave dele lá estiver. */
function motorDe({ tipo = '', metodo = '' }) {
  const q = S.d.quemFaz;
  if (!q) return '';
  const m = lista(q.metodos).find((x) => x.id === metodo);
  const quer = tipo ? lista(q.tipos).find((x) => x.id === tipo)?.motor : m?.escolhido || m?.de;
  if (!quer) return '';
  return motorPronto(quer) ? quer : motorPronto('rapido') ? 'rapido' : quer;
}
/** A escolha do modelo, numa lista só. `id`: o do campo; lê-se com `campoDe(id)`. Vazio: a plataforma escolhe. */
function campoMotor(id, { tipo = '', metodo = '', valor = '' } = {}) {
  const auto = motorDe({ tipo, metodo });
  return `<label class="quem-ia"><span class="so-leitor">Que modelo responde</span><select id="${id}" data-motor data-tipo1="${tipo}" data-metodo="${metodo}">${[['', `Automático${auto ? `: ${NOME_MOTOR[auto]}` : ''}`], ...Object.entries(NOME_MOTOR).map(([k, n]) => [k, `${n}${motorPronto(k) ? '' : ', por ligar'}`])].map(([k, n]) => `<option value="${k}" ${k === valor ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></label>`;
}
/** Lê uma vez quem está ligado, e escreve-o no que já está no ecrã, sem mexer no que se está a escrever. */
function lerQuemFaz() {
  if (S.d.quemFaz !== undefined || falhou('quemFaz') || lerQuemFaz.aLer || ehCliente()) return;
  lerQuemFaz.aLer = true;
  ler('quemFaz').then(() => { lerQuemFaz.aLer = false; pintarTipos(); });
}
const dolares = (v) => (v > 0 && v < 0.001 ? 'menos de 0,001 $' : `${Number(v || 0).toFixed(3).replace('.', ',')} $`);
const ligarClaudeAPI = () => { const p = S.d.modelos?.providers?.anthropic; if (S.user?.role !== 'super_admin') throw new Error('Peça ao administrador que ligue o Claude, em Definições, IA.'); return p ? fornecedores() : ler('modelos').then(fornecedores); };
/** Por baixo de cada resposta: quem a deu, quanto custou, e o que ficou por ler. */
function quemRespondeu(r, outraVez = null) {
  if (!r?.quem) return '';
  const { nome, motor, emVezDe } = r.quem;
  return `<p class="m quem-foi">Respondeu o ${h(nome === 'Rápido' ? 'modelo rápido' : nome)}${r.custoUsd ? `, por ${dolares(r.custoUsd)}` : ''}.${emVezDe ? ` Este género de pedido é para o ${h(emVezDe)}, que ainda não está ligado.` : ''}</p>${lista(r.fora).length ? `<p class="cd-falta">Não coube tudo. A IA não leu: ${h(r.fora.join('; '))}.</p>` : ''}${emVezDe || (outraVez && motor !== 'opus') ? `<div class="fila junta">${emVezDe && S.user?.role === 'super_admin' ? bt(`Ligar o ${emVezDe}`, ligarClaudeAPI) : ''}${outraVez && motor !== 'opus' && motorPronto('opus') ? bt('Pedir o mesmo ao Opus', outraVez) : ''}</div>` : ''}`;
}

// ---- os géneros, por baixo de onde se escreve ------------------------------------------------------
/** O género em que se está: o que a pessoa tocou, ou o que as palavras dizem. */
const tipoAgora = (pag, texto = '') => cv(pag).tipo || PedidoIA.tipoDe(texto, pag);
function tiposIA(pag, texto = '') {
  const c = cv(pag);
  const t = tipoAgora(pag, texto);
  const um = PedidoIA.TIPOS.find(([k]) => k === t);
  return `<div class="tipos-ia" data-tipos="${h(pag)}"><div class="cd-ops" role="radiogroup" aria-label="Que resposta quer">${PedidoIA.tiposDe(pag).map(([k, n]) => `<button type="button" class="cd-op" role="radio" data-tipo-ia="${k}" aria-checked="${k === t}">${n}</button>`).join('')}${campoMotor(`mo-${pag.toLowerCase().replace(/[^a-z]/g, '')}`, { tipo: t, valor: c.motor || '' })}</div><p class="m">${h(um[2])}</p></div>`;
}
function pintarTipos() {
  // Onde se escolhe o modelo fora das perguntas, muda só o nome de quem responde sozinho.
  for (const el of document.querySelectorAll('select[data-motor]')) if (!el.closest('[data-tipos]')) { const antes = el.value; const x = document.createElement('div'); x.innerHTML = campoMotor(el.id, { tipo: el.dataset.tipo1, metodo: el.dataset.metodo }); el.innerHTML = x.querySelector('select').innerHTML; el.value = antes; }
  for (const el of document.querySelectorAll('[data-tipos]')) {
    const foco = el.contains(document.activeElement) ? document.activeElement.dataset.tipoIa || 'motor' : '';
    el.outerHTML = tiposIA(el.dataset.tipos, el.closest('.conversa')?.querySelector('[data-enviar]')?.value || '');
    if (foco) document.querySelector(foco === 'motor' ? '[data-tipos] [data-motor]' : `[data-tipo-ia="${foco}"]`)?.focus();
  }
}
document.addEventListener('click', (ev) => {
  const el = ev.target.closest?.('[data-tipo-ia]');
  if (!el) return;
  cv(el.closest('[data-tipos]').dataset.tipos).tipo = el.dataset.tipoIa;
  pintarTipos();
});
document.addEventListener('change', (ev) => { if (ev.target.matches?.('[data-tipos] [data-motor]')) cv(ev.target.closest('[data-tipos]').dataset.tipos).motor = ev.target.value; });
document.addEventListener('input', (ev) => {
  const casa = ev.target.matches?.('.conversa [data-enviar]') && ev.target.closest('.conversa').querySelector('[data-tipos]');
  if (!casa || cv(casa.dataset.tipos).tipo) return;
  if (casa.querySelector('[aria-checked=true]')?.dataset.tipoIa !== PedidoIA.tipoDe(ev.target.value, casa.dataset.tipos)) pintarTipos();
});

// ---- as respostas que são uma lista ------------------------------------------------------------------
/** O que se encontrou ao pensar a fundo: cada ponto leva ao sítio, e o que fazer passa a pedido com um toque. */
function pontosIA(pag, r) {
  const irA = (o) => { const x = pag === 'Caderno' && oCaderno()?.caixas.find((y) => y.codigo === o); return x ? `<button type="button" class="cod-ia" title="${h(curto(x.titulo, 120))}" ${faz(() => irFolha(x.folha, x.id))}>${h(o)}</button>` : `<span class="cod-ia">${h(curto(o, 60))}</span>`; };
  return `<ol class="pontos-ia">${r.pontos.map((p) => `<li><p>${h(p.diz)}</p>${p.faca ? `<p class="m"><b>A seguir.</b> ${h(p.faca)}</p>` : ''}<div class="fila junta">${p.onde.map(irA).join('')}${pag === 'Caderno' && p.faca ? bt('Escrever isto no caderno', () => { CV.de[cvChave(pag)] = { texto: `${p.faca}${p.onde.length ? ` (${p.onde.join(', ')})` : ''}`, tipo: 'corrigir' }; desenhar(); document.querySelector('.conversa [data-enviar]')?.focus(); }) : ''}</div></li>`).join('')}</ol>`;
}
/** As mudanças que a IA propõe ao caderno, uma a uma, com o antes e o depois. Só entra o que ficar escolhido. */
const FAZ_IA = { muda: 'Muda', junta: 'Junta', tira: 'Tira' };
function mudancasIA(pag, c) {
  const { r } = c;
  c.sem = c.sem || new Set();
  const vao = r.mudancas.filter((m, i) => !c.sem.has(i));
  const uma = (m, i) => {
    const on = !c.sem.has(i);
    const x = m.id && caixaDe(m.id);
    return `<li class="${on ? '' : 'sem'}"><button type="button" class="tick-ia" role="switch" aria-checked="${on}" aria-label="${FAZ_IA[m.faz]} ${h(m.codigo || m.titulo)}" ${faz(() => { if (on) c.sem.add(i); else c.sem.delete(i); desenhar(); })}>${icone('certo')}</button><div><p><b>${FAZ_IA[m.faz]}${m.codigo ? ` ${h(m.codigo)}` : ''}</b> <span class="m">${h(m.ondeNome)}</span></p>${m.faz === 'tira' ? `<p><s>${h(m.titulo)}</s></p>` : `${m.faz === 'muda' && m.campos.titulo === undefined ? `<p class="m">${h(curto(m.titulo, 140))}</p>` : ''}<dl>${m.linhas.map((l) => `<dt>${h(l.nome)}</dt><dd>${l.antes ? `<s>${h(l.antes)}</s> ` : ''}<span>${h(l.depois || 'vazio')}</span></dd>`).join('')}</dl>`}${m.decide ? '<p class="m">Isto decide a caixa: confirme que foi o que disse.</p>' : ''}${m.faz !== 'junta' && !x ? '<p class="cd-falta">Esta caixa já não está no caderno.</p>' : ''}</div></li>`;
  };
  const escrever1 = async () => {
    const x = await gravarCad('caderno_varias', { mudancas: vao.map(({ faz: fz, id, folha, campos }) => ({ faz: fz, id, folha, campos })) });
    c.feito = { onde: `no caderno: ${conta(vao.length, 'mudança', 'mudanças')}`, anular: () => mudar('recuperar', { id: x.anular }, { calado: true, quieto: true }) };
    respostaIA(r, true);
    esquecer('historico');
    await carregar();
  };
  return `${r.mudancas.length ? `<ol class="mudancas-ia">${r.mudancas.map(uma).join('')}</ol>` : '<p>Não encontrei nada para mudar no caderno com isto.</p>'}${lista(r.naoFiz).length ? `<p><b>Ficou por fazer</b></p>${filas(r.naoFiz.map(h))}` : ''}${r.mudancas.length ? `<div class="fila">${bt(vao.length ? `Escrever ${conta(vao.length, 'mudança', 'mudanças')}` : 'Nada escolhido', escrever1, 'p', vao.length ? '' : 'disabled')}${r.mudancas.length > 1 ? bt(vao.length ? 'Nenhuma' : 'Todas', () => { if (vao.length) r.mudancas.forEach((m, i) => c.sem.add(i)); else c.sem.clear(); desenhar(); }) : ''}</div>` : ''}`;
}

// ---- Definições: que modelo faz o quê ------------------------------------------------------------------
const quemFazOQue = () => abrirEcra('Que modelo faz o quê', () => {
  const q = S.d.quemFaz;
  if (!q) { lerQuemFaz(); return '<p class="espera">A ler…</p>'; }
  const chefe = S.user?.role === 'super_admin';
  const gravar = async (muda) => { S.d.quemFaz = await api('/nova-motores', { method: 'PUT', body: muda }); avisar('Guardado. Vale a partir do próximo pedido.'); desenhar(); };
  const mudar1 = (x) => janela(x.nome, [{ id: 'm', nome: 'Que modelo', tipo: 'escolha', valor: x.escolhido || 'auto', opcoes: [['auto', `Automático: ${NOME_MOTOR[x.de]}`], ...Object.entries(NOME_MOTOR)] }], (v) => gravar({ packs: { [x.id]: v.m } }), { texto: 'Em cada pedido pode sempre escolher outro.' });
  const grupos = [...new Set(q.metodos.map((x) => x.trabalho))];
  return `${cartao(`<h3>Os modelos</h3>${linhas(q.motores.map((m) => ({ id: `mo${m.id}`, nome: `${m.nome}${m.modelo ? ` (${m.modelo})` : ''}`, desc: `${m.quando}${m.preco ? ` ${m.preco.entra} $ por milhão de tokens lidos, ${m.preco.sai} $ escritos.` : ''}`, estado: m.pronto ? 'Ligado' : 'Por ligar', accoes: !chefe ? [] : [ac(m.pronto ? 'A chave' : 'Ligar', ligarClaudeAPI), m.modelo ? ac('Trocar o modelo', () => janela(m.nome, [{ id: 'v', nome: 'O nome do modelo na API do Claude', valor: m.modelo, obrigatorio: true }], (v) => gravar({ modelos: { [m.id]: v.v } }), { texto: 'Quando sair uma versão nova, escreve-se aqui.' })) : null].filter(Boolean) })))}<p class="m">O Sonnet e o Opus pagam-se por uso, com uma chave da API do Claude. É uma conta à parte da subscrição que escreve o código.</p>`)}${grupos.map((g) => cartao(`<h3>${h(g)}</h3>${linhas(q.metodos.filter((x) => x.trabalho === g).map((x) => ({ id: `me${x.id}`, nome: x.nome, desc: x.escolhido ? 'Escolhido por si.' : '', estado: NOME_MOTOR[x.escolhido || x.de], accoes: chefe ? [ac('Mudar', () => mudar1(x))] : [] })))}`)).join('')}`;
});
