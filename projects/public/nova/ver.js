/**
 * Nova plataforma, abrir a aplicação: por cima da página, no tamanho de um telemóvel ou de um
 * computador, com o que há para experimentar ao lado do título e os botões de decidir em baixo.
 * O que a aplicação guarda fica neste navegador, e está lá na próxima vez. Quando precisa de um
 * servidor, diz-se isso, como se liga, e dá-se o ficheiro para descarregar.
 */
/* eslint-disable no-unused-vars, no-undef */
const VER = { chave: '', tele: null };
const memoriaVer = (k) => { try { return localStorage.getItem(`ylVer:${k}`) || ''; } catch { return ''; } };
window.addEventListener('message', (ev) => {
  const f = document.querySelector('#ver iframe');
  if (!f || ev.source !== f.contentWindow || typeof ev.data?.ylVer !== 'string' || ev.data.ylVer.length > 2000000) return;
  try { localStorage.setItem(`ylVer:${VER.chave}`, ev.data.ylVer); } catch { /* cheio, ou sem armazenamento */ }
});
/** O que há para experimentar numa peça, tirado do pedido dela. */
const casosDe = (t) => { const x = String(t?.descriptionMarkdown || ''); return { casos: (x.split(/Pronto quando:?/i)[1] || '').split(/\n\s*\n(?=[A-ZÁÉÍÓÚ])/)[0].split('\n').map((y) => y.replace(/^[-*\s]+/, '').trim()).filter(Boolean), como: (x.split(/Como experimentar:?/i)[1] || '').split(/\n\s*\n/)[0].trim() }; };

/** `botoes`: [nome, função, classe], os de decidir, que fecham a janela antes. */
function mostrarAplicacao(url, { titulo, casos = [], como = '', botoes = [], antes = '' }) {
  let d = document.getElementById('ver');
  if (!d) { d = document.createElement('dialog'); d.id = 'ver'; document.body.append(d); }
  VER.chave = S.pid;
  if (VER.tele === null) VER.tele = window.innerWidth > 900;
  const passos = casos.length || como;
  d.innerHTML = `<header><b>${h(titulo)}</b><div class="fila junta">${antes ? '<button type="button" class="k" data-qual="depois" aria-pressed="true">Com esta mudança</button><button type="button" class="k" data-qual="antes" aria-pressed="false">No projecto agora</button>' : ''}${window.innerWidth > 900 ? '<button type="button" class="k" data-v="tele" aria-pressed="false">Telemóvel</button><button type="button" class="k" data-v="largo" aria-pressed="false">Computador</button>' : ''}<button type="button" class="k" data-v="limpar">Começar do zero</button><button type="button" class="s" data-v="fechar">Fechar</button></div></header>
${passos ? `<details ${window.innerWidth > 900 ? 'open' : ''}><summary>O que experimentar</summary>${como ? `<p>${h(como)}</p>` : ''}${casos.length ? `<ul>${casos.map((c) => `<li>${h(c)}</li>`).join('')}</ul>` : ''}</details>` : ''}
<div class="casa-ver"></div>${botoes.length ? `<footer><p class="m">Já experimentou?</p><div class="fila">${botoes.map((b, i) => `<button type="button" class="${b[2]}" data-b="${i}">${h(b[0])}</button>`).join('')}</div></footer>` : ''}`;
  const casa = d.querySelector('.casa-ver');
  let qual = 'depois';
  const por = () => { casa.replaceChildren(); const f = document.createElement('iframe'); f.title = titulo; f.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals allow-popups allow-downloads'); f.name = memoriaVer(VER.chave); f.src = qual === 'antes' ? antes : url; casa.append(f); };
  // O mesmo caso nas duas versões: é assim que se vê a diferença.

  const medida = () => { casa.classList.toggle('tele', VER.tele && window.innerWidth > 900); d.querySelector('[data-v=tele]')?.setAttribute('aria-pressed', VER.tele); d.querySelector('[data-v=largo]')?.setAttribute('aria-pressed', !VER.tele); };
  d.onclick = (ev) => {
    const b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.v === 'fechar') d.close();
    if (b.dataset.qual) { qual = b.dataset.qual; for (const y of d.querySelectorAll('[data-qual]')) y.setAttribute('aria-pressed', y.dataset.qual === qual); por(); }
    if (b.dataset.v === 'limpar') { try { localStorage.removeItem(`ylVer:${VER.chave}`); } catch { /* nada guardado */ } por(); }
    if (['tele', 'largo'].includes(b.dataset.v)) { VER.tele = b.dataset.v === 'tele'; medida(); }
    if (b.dataset.b) { const fn = botoes[Number(b.dataset.b)][1]; d.close(); correr(fn); }
  };
  d.onclose = () => casa.replaceChildren();
  por();
  medida();
  if (!d.open) d.showModal();
}

/** Abre a aplicação como ela fica com esta mudança, ou como está no projecto. */
const verAplicacao = (t = null, { botoes = [], pagina = '' } = {}) => async () => {
  const { casos, como } = casosDe(t);
  avisar('A abrir a aplicação…');
  try {
    const [{ url }, antes] = await Promise.all([api(`${Q()}/ver`, { method: 'POST', body: t ? { tarefa: t.id } : {} }), t ? api(`${Q()}/ver`, { method: 'POST', body: {} }).then((r) => r.url).catch(() => '') : '']);
    document.getElementById('aviso').innerHTML = '';
    if (t) (S.viu = S.viu || {})[t.id] = conteudoDe(t);
    mostrarAplicacao(url + pagina, { titulo: t ? t.title : S.d.projecto?.name || 'A aplicação', casos, como, botoes, antes: antes && antes + pagina });
    if (t) desenhar();
  } catch (e) {
    document.getElementById('aviso').innerHTML = '';
    if (!e.dados?.semPagina) throw e;
    if (t) (S.viu = S.viu || {})[t.id] = conteudoDe(t);
    const x = e.dados;
    const volta = { ecra: S.ecra };
    abrirEcra('Experimentar no seu computador', () => cartao(`<h2>${x.servidor ? 'Esta aplicação corre num computador' : 'Não há uma página para abrir'}</h2><p>${h(e.message)} Descarregue-a e corra-a no seu computador, ou peça a quem o ajuda com isso.</p>${x.comando ? `<div class="caixa"><p><b>Depois de descarregar, na pasta dela:</b></p><p><code>${h(x.comando)}</code></p></div>` : ''}${casos.length || como ? `<div class="w"><p><b>O que experimentar</b></p>${como ? `<p>${h(como)}</p>` : ''}${casos.length ? filas(casos.map(h)) : ''}</div>` : ''}${x.leiame ? `<details ${x.comando ? '' : 'open'}><summary>O que a IA escreveu sobre como se liga</summary><p class="dito">${h(x.leiame)}</p></details>` : ''}<div class="fila">${bt('Descarregar', descarregarApp(t), 'p')}${bt('Voltar', () => { S.ecra = volta.ecra; desenhar(); }, 's')}</div>`, 'foco'));
  }
};
const descarregarApp = (t = null) => async () => {
  avisar('A juntar os ficheiros…');
  const r = await fetch(`${API}${Q()}/descarregar${t ? `?tarefa=${encodeURIComponent(t.id)}` : ''}`, { headers: { Authorization: `Bearer ${S.token}` } });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.message || 'Não consegui juntar os ficheiros.');
  const u = URL.createObjectURL(await r.blob());
  const a = document.createElement('a');
  a.href = u;
  a.download = (r.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'aplicacao.zip';
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 10000);
  avisar('Descarregada.');
};
/** Uma ligação que qualquer pessoa abre, sem conta. Faz-se, copia-se e desliga-se aqui. */
const mostrarAlguem = async () => {
  const ligar1 = async (ligar) => { const r = await api(`${Q()}/montra`, { method: 'POST', body: { ligar } }); S.d.nova = r.nova; return r.url; };
  const comUrl = (url) => janela('Mostrar a aplicação', [{ id: 'u', nome: 'A ligação', valor: `${window.location.origin}${url}` }], async () => { await copiar(`${window.location.origin}${url}`, 'Copiada.'); return true; }, { botao: 'Copiar a ligação', texto: 'Quem a tiver abre a aplicação como está no projecto, sem conta. O que cada pessoa lá escrever fica só no aparelho dela.' });
  if (N().montra) return janela('Já há uma ligação', [{ id: 'que', nome: 'O que quer fazer?', tipo: 'cartoes', valor: 'ver', opcoes: [['ver', 'Ver e copiar a ligação', 'Continua a funcionar.'], ['fechar', 'Desligar', 'Quem a tem deixa de conseguir abrir.']] }], async (v) => { if (v.que === 'fechar') { await ligar1(false); avisar('Desligada.'); desenhar(); return true; } const url = await ligar1(true); setTimeout(() => comUrl(url), 0); return true; }, { botao: 'Continuar' });
  return confirmar('Criar uma ligação para mostrar?', 'Qualquer pessoa que tenha a ligação abre a aplicação, sem conta. Só mostra a aplicação: não mostra o projecto nem o código por juntar. Desliga-se quando quiser.', async () => { const url = await ligar1(true); setTimeout(() => comUrl(url), 0); }, 'Criar a ligação');
};
