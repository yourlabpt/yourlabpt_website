/**
 * Nova plataforma, escrever à vontade: a pessoa escreve como fala, a IA arruma a frase para a
 * forma de que aquele campo precisa (padroes.js), e a pessoa confirma. A IA nunca troca o texto
 * sozinha: mostra a proposta por baixo, e o que falta dizer.
 */
/* eslint-disable no-unused-vars, no-undef */
const podeMelhorar = () => Boolean(S.pid) && !ehCliente();
const escreveu = (el) => String(el?.value || '').trim();

/** `campos`: [{ el, nome, ajuda, padrao }]. Pede tudo de uma vez, e mostra cada proposta no sítio dela. */
async function melhorarTextos(campos, titulo, botao) {
  const l = campos.filter((c) => c.el && escreveu(c.el));
  if (!l.length) throw new Error('Escreva primeiro, como lhe sair. Depois a IA arruma.');
  const antes = botao?.textContent;
  if (botao) { botao.disabled = true; botao.textContent = 'A IA está a arrumar…'; }
  try {
    const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'melhorar', titulo, campos: l.map((c, i) => ({ id: String(i), nome: c.nome, ajuda: c.ajuda || '', padrao: c.padrao, texto: escreveu(c.el) })) } });
    l.forEach((c, i) => { if (c.el.isConnected) mostrarProposta(c.el, lista(r.itens).find((x) => x.id === String(i)), r); });
    document.querySelector('.proposta')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } finally { if (botao) { botao.disabled = false; botao.textContent = antes; } }
}
/** A proposta por baixo do campo: usar, ficar com a sua, ou voltar atrás depois de usar. */
function mostrarProposta(el, x, run) {
  const casa = el.closest('label') || el;
  casa.parentElement.querySelectorAll(':scope > .proposta').forEach((p) => { if (p.previousElementSibling === casa) p.remove(); });
  if (!x) return;
  const minha = el.value;
  const igual = x.proposta === escreveu(el);
  casa.insertAdjacentHTML('afterend', `<div class="proposta ${igual ? 'calma' : ''}" role="status">${igual ? '<p><b>Já está bem escrito.</b></p>' : `<p class="m">A IA propõe</p><p class="dito">${h(x.proposta)}</p>`}${x.falta ? `<p class="falta-dizer"><b>Falta dizer:</b> ${h(x.falta)}</p>` : ''}${igual ? '' : '<div class="fila junta"><button type="button" class="k usar">Usar esta</button><button type="button" class="k ficar">Ficar com a minha</button></div>'}</div>`);
  const p = casa.nextElementSibling;
  const por = (t) => { el.value = t; el.dispatchEvent(new Event('input', { bubbles: true })); };
  // Ficar com a sua é uma resposta; dizer porquê é o que ensina, e nunca é obrigatório.
  p.querySelector('.ficar')?.addEventListener('click', () => {
    respostaIA(run, false);
    p.classList.add('calma');
    p.innerHTML = '<label class="campo">Ficou com a sua. O que estava mal na da IA?<input class="i" type="text" placeholder="Pode deixar em branco"></label><div class="fila junta"><button type="button" class="k">Guardar</button></div>';
    const dizer = () => { const motivo = p.querySelector('input').value.trim(); if (motivo) respostaIA(run, false, { motivo }); p.remove(); el.focus(); };
    p.querySelector('button').addEventListener('click', dizer);
    p.querySelector('input').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); dizer(); } });
  });
  p.querySelector('.usar')?.addEventListener('click', () => {
    respostaIA(run, true);
    por(x.proposta);
    p.classList.add('calma');
    p.innerHTML = `<p>Usou a proposta da IA. Pode mudá-la à vontade.</p>${x.falta ? `<p class="falta-dizer"><b>Falta dizer:</b> ${h(x.falta)}</p>` : ''}<div class="fila junta"><button type="button" class="k">Voltar à minha</button></div>`;
    p.querySelector('button').addEventListener('click', () => { por(minha); p.remove(); el.focus(); });
    el.focus();
  });
}
/** O mesmo, para o texto de uma página: `campos` com o selector de cada um. */
const btMelhorar = (campos, titulo) => (podeMelhorar() ? bt('Melhorar com a IA', (ev) => melhorarTextos(campos().map((c) => ({ ...c, el: document.querySelector(c.sel) })), typeof titulo === 'function' ? titulo() : titulo, ev?.target?.closest('button')), 's') : '');
