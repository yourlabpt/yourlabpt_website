/**
 * Nova plataforma: que resposta se quer da IA, e quem a dá. Quatro géneros de pedido (responder, propor, corrigir o
 * caderno, pensar a fundo), adivinhados pelas palavras (pedido-ia.js) e mudados com um toque; e o modelo de cada um, que a plataforma
 * escolhe pelo género e a pessoa muda quando quer (lib/motores.js). Diz-se sempre quem respondeu.
 */
/* eslint-disable no-unused-vars, no-undef */
FONTES.quemFaz = () => api('/nova-motores');
const NOME_MOTOR = { rapido: 'Rápido', sonnet: 'Sonnet', opus: 'Opus' };
const motorPronto = (id) => lista(S.d.quemFaz?.motores).find((m) => m.id === id)?.pronto !== false;
const ESFORCO = [['low', 'Baixo'], ['medium', 'Médio'], ['high', 'Alto'], ['xhigh', 'Muito alto'], ['max', 'Máximo']];
const nomeEsforco = (k) => ESFORCO.find(([e]) => e === k)?.[1] || '';
/** A escolha anda numa palavra só, «opus:high»: o que falta é o sugerido (lib/motores.js, lerEscolha). */
const lerEscolha = (v) => { const [motor = '', esforco = ''] = String(v || '').split(':'); return { motor, esforco }; };
const emEscolha = (motor, esforco) => `${motor || ''}${esforco && motor !== 'rapido' ? `:${esforco}` : ''}`;
/** O que a plataforma sugere: o do género do pedido, ou o do método, se a chave dele lá estiver. */
function sugestao({ tipo = '', metodo = '' }) {
  const q = S.d.quemFaz;
  const x = q && (tipo ? lista(q.tipos).find((y) => y.id === tipo) : lista(q.metodos).find((y) => y.id === metodo));
  if (!x) return { motor: '', esforco: '' };
  const quer = x.escolhido || x.de;
  return { motor: motorPronto(quer) || !motorPronto('rapido') ? quer : 'rapido', esforco: x.esforco || x.deEsforco };
}
const opcoesQuem = (l, valor) => l.map(([k, n]) => `<option value="${k}" ${k === valor ? 'selected' : ''}>${h(n)}</option>`).join('');
const opcoesMotor = (sug) => [['', sug ? `${NOME_MOTOR[sug]} (sugerido)` : 'O sugerido'], ...Object.entries(NOME_MOTOR).filter(([k]) => k !== sug).map(([k, n]) => [k, `${n}${motorPronto(k) ? '' : ' (por ligar)'}`])];
const opcoesEsforco = (sug) => [['', sug ? `Esforço ${nomeEsforco(sug).toLowerCase()} (sugerido)` : 'Esforço sugerido'], ...ESFORCO.filter(([k]) => k !== sug).map(([k, n]) => [k, `Esforço ${n.toLowerCase()}`])];
/**
 * Quem responde e quanto pensa, lado a lado, já com o que se sugere. Lê-se com `campoDe(id)`: vazio é o sugerido. O
 * modelo rápido não tem esforço, e por isso não o mostra.
 */
function campoMotor(id, { tipo = '', metodo = '', valor = '' } = {}) {
  const sug = sugestao({ tipo, metodo });
  // Escolher o que já se sugere é não ter escolhido.
  const v = lerEscolha(valor);
  const motor = v.motor === sug.motor ? '' : v.motor;
  const esforco = v.esforco === sug.esforco ? '' : v.esforco;
  const semEsforco = (motor || sug.motor) === 'rapido';
  return `<span class="quem-ia" data-quem data-tipo1="${tipo}" data-metodo="${metodo}"><input type="hidden" id="${id}" data-motor value="${h(valor)}"><select data-qual="motor" aria-label="Que modelo responde" class="${motor ? 'mudou' : ''}">${opcoesQuem(opcoesMotor(sug.motor), motor)}</select>${semEsforco ? '' : `<select data-qual="esforco" aria-label="Quanto pensa antes de responder" title="Mais esforço pensa mais, demora mais e custa mais." class="${esforco ? 'mudou' : ''}">${opcoesQuem(opcoesEsforco(sug.esforco), esforco)}</select>`}${motor || esforco ? '<button type="button" class="cd-mais" data-sugerido>Voltar ao sugerido</button>' : ''}</span>`;
}
/** Muda a escolha num sítio, escreve-a no campo e avisa quem o ouve, sem perder o foco. */
function porEscolha(casa, valor, foco = 'motor') {
  const id = casa.querySelector('[data-motor]').id;
  casa.outerHTML = campoMotor(id, { tipo: casa.dataset.tipo1, metodo: casa.dataset.metodo, valor });
  const campo = document.getElementById(id);
  campo.dispatchEvent(new Event('change', { bubbles: true }));
  campo.closest('[data-quem]').querySelector(`[data-qual=${foco}]`)?.focus();
}
document.addEventListener('change', (ev) => {
  const casa = ev.target.matches?.('[data-qual]') && ev.target.closest('[data-quem]');
  if (!casa) return;
  const antes = lerEscolha(casa.querySelector('[data-motor]').value);
  porEscolha(casa, ev.target.dataset.qual === 'motor' ? emEscolha(ev.target.value, antes.esforco) : emEscolha(antes.motor, ev.target.value), ev.target.dataset.qual);
});
document.addEventListener('click', (ev) => { const el = ev.target.closest?.('[data-sugerido]'); if (el) porEscolha(el.closest('[data-quem]'), ''); });
/** O mesmo, dentro de uma janela: dois campos, que se juntam com `daJanela(v)`. */
const camposMotor = (de, valor = '') => { const v = lerEscolha(valor); return [{ id: 'motor', nome: 'Modelo', tipo: 'escolha', valor: v.motor === de.motor ? '' : v.motor, opcoes: opcoesMotor(de.motor) }, { id: 'esforco', nome: 'Esforço (o Rápido não usa)', tipo: 'escolha', valor: v.esforco === de.esforco ? '' : v.esforco, opcoes: opcoesEsforco(de.esforco) }]; };
const daJanela = (v) => emEscolha(v.motor, v.esforco);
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
  const { nome, motor, emVezDe, esforco } = r.quem;
  return `<p class="m quem-foi">Respondeu o ${h(nome === 'Rápido' ? 'modelo rápido' : nome)}${esforco ? `, com esforço ${h(esforco.toLowerCase())}` : ''}${r.custoUsd ? `, por ${dolares(r.custoUsd)}` : ''}.${emVezDe ? ` Este género de pedido é para o ${h(emVezDe)}, que ainda não está ligado.` : ''}</p>${lista(r.fora).length ? `<p class="cd-falta">Não coube tudo. A IA não leu: ${h(r.fora.join('; '))}.</p>` : ''}${emVezDe || (outraVez && motor !== 'opus') ? `<div class="fila junta">${emVezDe && S.user?.role === 'super_admin' ? bt(`Ligar o ${emVezDe}`, ligarClaudeAPI) : ''}${outraVez && motor !== 'opus' && motorPronto('opus') ? bt('Pedir o mesmo ao Opus', outraVez) : ''}</div>` : ''}`;
}

// ---- os géneros, por baixo de onde se escreve ------------------------------------------------------
/** O género em que se está: o que a pessoa tocou, ou o que as palavras dizem. */
const tipoAgora = (pag, texto = '') => cv(pag).tipo || PedidoIA.tipoDe(texto, pag);
function tiposIA(pag, texto = '') {
  const c = cv(pag);
  const t = tipoAgora(pag, texto);
  const um = PedidoIA.TIPOS.find(([k]) => k === t);
  return `<div class="tipos-ia" data-tipos="${h(pag)}"><div class="cd-ops" role="radiogroup" aria-label="Que resposta quer">${PedidoIA.tiposDe(pag).map(([k, n]) => `<button type="button" class="cd-op" role="radio" data-tipo-ia="${k}" aria-checked="${k === t}">${n}</button>`).join('')}</div>${campoMotor(`mo-${pag.toLowerCase().replace(/[^a-z]/g, '')}`, { tipo: t, valor: c.motor || '' })}<p class="m">${h(um[2])}</p></div>`;
}
function pintarTipos() {
  // Onde se escolhe o modelo fora das perguntas, muda só o nome de quem responde sozinho.
  for (const el of document.querySelectorAll('[data-quem]')) if (!el.closest('[data-tipos]')) { const x = el.querySelector('[data-motor]'); el.outerHTML = campoMotor(x.id, { tipo: el.dataset.tipo1, metodo: el.dataset.metodo, valor: x.value }); }
  for (const el of document.querySelectorAll('[data-tipos]')) {
    const foco = el.contains(document.activeElement) ? document.activeElement.dataset.tipoIa || document.activeElement.dataset.qual || '' : '';
    el.outerHTML = tiposIA(el.dataset.tipos, el.closest('.conversa')?.querySelector('[data-enviar]')?.value || '');
    if (foco) document.querySelector(['motor', 'esforco'].includes(foco) ? `[data-tipos] [data-qual=${foco}]` : `[data-tipo-ia="${foco}"]`)?.focus();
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
  const mudar1 = (x, onde) => janela(x.nome, camposMotor({ motor: x.de, esforco: x.deEsforco }, emEscolha(x.escolhido, x.esforco)), (v) => gravar({ [onde]: { [x.id]: daJanela(v) } }), { texto: 'Passa a ser o sugerido. Em cada pedido pode sempre escolher outro.' });
  const linha1 = (onde) => (x) => { const m = x.escolhido || x.de; return { id: `${onde}${x.id}`, nome: x.nome, desc: x.escolhido || x.esforco ? 'Escolhido por si.' : '', estado: `${NOME_MOTOR[m]}${m === 'rapido' ? '' : `, ${nomeEsforco(x.esforco || x.deEsforco).toLowerCase()}`}`, accoes: chefe ? [ac('Mudar', () => mudar1(x, onde))] : [] }; };
  const grupos = [...new Set(q.metodos.map((x) => x.trabalho))];
  return `${cartao(`<h3>Os modelos</h3>${linhas(q.motores.map((m) => ({ id: `mo${m.id}`, nome: `${m.nome}${m.modelo ? ` (${m.modelo})` : ''}`, desc: `${m.quando}${m.preco ? ` ${m.preco.entra} $ por milhão de tokens lidos, ${m.preco.sai} $ escritos.` : ''}`, estado: m.pronto ? 'Ligado' : 'Por ligar', accoes: !chefe ? [] : [ac(m.pronto ? 'A chave' : 'Ligar', ligarClaudeAPI), m.modelo ? ac('Trocar o modelo', () => janela(m.nome, [{ id: 'v', nome: 'O nome do modelo na API do Claude', valor: m.modelo, obrigatorio: true }], (v) => gravar({ modelos: { [m.id]: v.v } }), { texto: 'Quando sair uma versão nova, escreve-se aqui.' })) : null].filter(Boolean) })))}<p class="m">O Sonnet e o Opus pagam-se por uso, com uma chave da API do Claude. É uma conta à parte da subscrição que escreve o código.</p>`)}${cartao(`<h3>O que se pede numa página</h3>${linhas(q.tipos.map(linha1('tipos')))}<p class="m">O esforço é quanto o Claude pensa antes de responder. Mais esforço demora mais e custa mais.</p>`)}${grupos.map((g) => cartao(`<h3>${h(g)}</h3>${linhas(q.metodos.filter((x) => x.trabalho === g).map(linha1('packs')))}`)).join('')}`;
});
