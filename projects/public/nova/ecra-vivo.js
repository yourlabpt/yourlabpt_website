/**
 * Nova plataforma: um ecrã como a aplicação o mostra hoje. Ao vivo, no endereço onde está publicada; a página dele, tirada
 * do repositório; ou uma fotografia. Usa-se em Código (o que existe) e em Ecrãs (ao lado da próxima versão).
 * No servidor: lib/ecra-vivo.js.
 */
/* eslint-disable no-unused-vars, no-undef */
const EV = { tam: 'tele', modo: {}, site: {}, img: {}, aTirar: false };
const casaPublicada = () => [N().alojamento?.producao, N().alojamento?.teste].find((x) => /^https?:\/\//i.test(x || '')) || '';
const ecrasDeHoje = () => lista(N().codigos?.[S.sub]?.ecras).filter(PK.existe);
const temPaginaSo = (x) => /\.html?$/i.test(x.cod?.fic || '');
const chaveSite = (x) => `${S.pid}/${S.sub}/${x.id}/${x.vivo}/${x.caminho}/${casaPublicada()}`;
/** Pergunta uma vez se o endereço deste ecrã abre, e se deixa mostrar-se aqui dentro. */
function verSite(x) {
  const k = chaveSite(x);
  if (EV.site[k]) return EV.site[k];
  if (!casaPublicada() && !/^https?:/i.test(x.vivo)) return (EV.site[k] = { url: '' });
  EV.site[k] = { aVer: true, url: '' };
  api(`${Q()}/nova/codigo/site`, { method: 'POST', body: { sub: S.sub, ecra: x.id } }).then((r) => { EV.site[k] = r; }, (e) => { EV.site[k] = { url: '', erro: e.message }; }).finally(() => { if (['Código', 'Ecrãs'].includes(S.pag) && !aEscrever()) desenhar(); });
  return EV.site[k];
}
/** O endereço do site só corre aqui dentro se for outro sítio que não esta plataforma. */
const siteAqui = (s) => { try { return Boolean(s.moldura) && new URL(s.url).origin !== window.location.origin; } catch { return false; } };

// ---- as fotografias --------------------------------------------------------------------------------------------------
const chaveFoto = (x, f) => `${S.pid}/${x.id}/${f.id || `${f.fic}@${f.s}`}`;
const htmlFoto = (x, f, nome) => `<img data-foto="${h(chaveFoto(x, f))}" data-q="${h(new URLSearchParams({ sub: S.sub, ecra: x.id, ...(f.id ? { id: f.id } : { fic: f.fic }) }).toString())}" ${EV.img[chaveFoto(x, f)] ? `src="${EV.img[chaveFoto(x, f)]}"` : ''} alt="${h(nome)}" loading="lazy">`;
let filaFotos = 0;
function porFotos() {
  for (const el of document.querySelectorAll('img[data-foto]:not([src])')) {
    if (el.dataset.pedida || filaFotos >= 6) continue;
    el.dataset.pedida = '1'; filaFotos += 1;
    fetch(`${API}${Q()}/nova/codigo/foto?${el.dataset.q}`, { headers: { Authorization: `Bearer ${S.token}` } }).then(async (r) => { if (!r.ok) throw new Error(''); EV.img[el.dataset.foto] = URL.createObjectURL(await r.blob()); for (const y of document.querySelectorAll('img[data-foto]')) if (y.dataset.foto === el.dataset.foto) y.src = EV.img[el.dataset.foto]; })
      .catch(() => { el.closest('.ev-mini,.ev-foto')?.classList.add('sem'); }).finally(() => { filaFotos -= 1; porFotos(); });
  }
}
/** O ficheiro como o servidor o quer: leve, e com o tamanho que as medidas dizem. */
async function lerImagem(ficheiro) {
  const img = await createImageBitmap(ficheiro).catch(() => { throw new Error(`«${ficheiro.name || 'Isto'}» não é uma imagem que se consiga abrir.`); });
  const largo = img.width > img.height;
  const max = largo ? 1600 : 860;
  const k = Math.min(1, max / img.width);
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.min(Math.round(img.height * k), 4000);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, Math.round(img.height * k));
  return { tam: largo ? 'largo' : 'tele', dados: c.toDataURL('image/jpeg', 0.86).split(',')[1] };
}
async function porFotografia(x, ficheiro, { calado = false } = {}) {
  const { tam, dados } = await lerImagem(ficheiro);
  const r = await api(`${Q()}/nova/codigo/fotos`, { method: 'POST', body: { sub: S.sub, ecra: x.id, tam, dados } });
  S.d.nova = r.nova;
  EV.modo[x.id] = 'foto'; if (!calado) { EV.tam = tam; avisar(r.aviso); desenhar(); }
}
/** Escolher ficheiros: um para este ecrã, ou muitos, cada um para o ecrã que o nome diz. */
function escolherImagens(x = null) {
  const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/png,image/jpeg,image/webp', multiple: !x });
  i.onchange = () => correr(() => (x ? porFotografia(x, i.files[0]) : porVarias([...i.files])));
  i.click();
}
async function porVarias(l) {
  const c = oPlano();
  const pares = l.map((f) => ({ f, d: PK.deQuem(f.name, c.ecras) }));
  const boas = pares.filter((p) => p.d);
  const fora = pares.filter((p) => !p.d).map((p) => p.f.name);
  if (!boas.length) throw new Error('Não percebi de que ecrã é cada imagem. O nome do ficheiro começa pelo código do ecrã, como E12.png, ou é o nome dele.');
  for (const [i, { f, d }] of boas.entries()) { avisar(`A guardar ${i + 1} de ${boas.length}…`); await porFotografia(c.ecras.find((e) => e.id === d.id), f, { calado: true }); }
  desenhar();
  avisar(`${conta(boas.length, 'fotografia guardada', 'fotografias guardadas')}.${fora.length ? ` Sem ecrã: ${fora.slice(0, 4).join(', ')}${fora.length > 4 ? ` e mais ${fora.length - 4}` : ''}. O nome tem de começar pelo código, como E12.` : ''}`);
}
async function tirarFotos(ids) {
  if (EV.aTirar) return;
  EV.aTirar = true; avisar('A abrir a aplicação e a fotografar. Pode demorar uns minutos…'); desenhar();
  try {
    const r = await api(`${Q()}/nova/codigo/fotografar`, { method: 'POST', body: { sub: S.sub, ecras: ids } });
    S.d.nova = r.nova; for (const id of ids) EV.modo[id] = '';
    avisar(r.aviso);
  } finally { EV.aTirar = false; if (['Código', 'Ecrãs'].includes(S.pag)) desenhar(); }
}
const pedirFotosIA = (ids) => confirmar('Pedir à IA que fotografe os ecrãs?', 'O Claude põe a aplicação a correr com dados inventados, abre cada ecrã e guarda as imagens no repositório, em yourlab/ecras/. Fica também o programa que as tira, para se repetir. É um pedido em Trabalho: manda começar lá, e nada entra sem o seu sim.', async () => { const r = await api(`${Q()}/nova/codigo`, { method: 'POST', body: { accao: 'pedirFotos', sub: S.sub, ecras: ids } }); S.d.nova = r.nova; esquecer('tarefas', 'historico'); await carregar(); avisar(r.aviso, ['Abrir', () => ir({ pag: 'Trabalho', tarefa: r.id })]); }, 'Criar o pedido');
const dizerCasa = () => janela('Onde está a aplicação publicada?', [{ id: 'producao', nome: 'Endereço', valor: casaPublicada(), padrao: '', ajuda: 'Exemplo: https://app.exemplo.pt. É o mesmo de Publicar.' }], (v) => { if (v.producao && !/^https:\/\/\S+\.\S+/.test(v.producao)) throw new Error('Escreva o endereço inteiro, a começar por https://.'); return mudar('alojamento', { producao: v.producao }); });
const dizerEndereco = (x) => janela(`Onde se abre ${x.nome}`, [{ id: 'vivo', nome: 'Endereço deste ecrã', valor: x.vivo || x.caminho, padrao: '', ajuda: casaPublicada() ? `Depois de ${casaPublicada()}. Exemplo: /app?abrir=agenda` : 'O endereço inteiro, a começar por https://.' }], (v) => { if (v.vivo && !casaPublicada() && !/^https:\/\//.test(v.vivo)) throw new Error('Escreva o endereço inteiro, a começar por https://, ou diga primeiro onde a aplicação está publicada.'); return mudarCod('codigo_guardar', { qual: 'ecras', id: x.id, campos: { vivo: v.vivo === x.caminho ? '' : v.vivo } }, true); });

// ---- o ecrã ----------------------------------------------------------------------------------------------------------------
const DE_FOTO = { mao: 'posta à mão', endereco: 'tirada do endereço publicado', pagina: 'tirada da página do repositório, sem o servidor', repositorio: 'do repositório' };
/** O ecrã de hoje, e com que olhos: ao vivo, a página dele, ou uma fotografia. */
function verEcraHoje(x) {
  const s = verSite(x);
  const f = PK.fotoDe(x, EV.tam);
  const ha = [siteAqui(s) && ['site', 'Ao vivo'], f && ['foto', 'Fotografia'], temPaginaSo(x) && ['pagina', 'Só a página']].filter(Boolean);
  const modo = ha.some(([k]) => k === EV.modo[x.id]) ? EV.modo[x.id] : ha[0]?.[0] || '';
  setTimeout(() => { porMolduras(); porFotos(); }, 0);
  const tele = EV.tam === 'tele';
  const palco = modo === 'site' ? `<div class="ecra ${tele ? 'tele' : ''}" data-ecra="site:${h(s.url)}|${EV.tam}" data-url="${h(s.url)}" data-nome="${h(x.nome)}"><p class="m">A abrir…</p></div>`
    : modo === 'pagina' ? `<div class="ecra ${tele ? 'tele' : ''}" data-ecra="pagina:${h(x.cod.fic)}|${h(x.cod.h)}|${EV.tam}" data-nome="${h(x.nome)}"><p class="m">A abrir…</p></div><p class="m">É a página do repositório, sem o servidor por trás: o que vem de lá não aparece.</p>`
      : modo === 'foto' ? `<div class="ev-foto ${f.tam}">${htmlFoto(x, f, `${x.nome}, como está hoje`)}</div><p class="m">Fotografia ${DE_FOTO[f.de]}, ${quando(f.em)}.${PK.fotoVelha(x, f) ? ' <b class="av1">O código deste ecrã mudou depois disso.</b>' : ''}</p>`
        : `<div class="ev-nada" data-larga="${h(x.id)}"><p><b>${s.aVer ? 'A ver se se consegue abrir…' : 'Este ecrã só aparece com a aplicação a correr.'}</b></p>${s.aVer ? '' : `<p class="m">Não está a carregar: falta uma fotografia dele. Cole-a ou largue-a aqui${ligada() ? ', ou peça-a à IA' : ''}.</p>${ligada() ? `<div class="fila">${bt('Pedir à IA que o fotografe', () => pedirFotosIA([x.id]), 's')}</div>` : ''}`}</div>`;
  const porque = s.url && !siteAqui(s) && !s.aVer ? `<p class="m">${s.erro ? h(s.erro) : s.codigo >= 400 ? `O endereço respondeu ${s.codigo}.` : 'O site não se deixa mostrar dentro de outra página. Abra-o a sério, ou fotografe-o.'}</p>` : '';
  const propria = f?.id && modo === 'foto';
  return `<div class="ev" data-larga="${h(x.id)}"><div class="fila entre">${ha.length > 1 ? `<div class="vistas" role="group" aria-label="Como ver">${ha.map(([k, n]) => `<button type="button" class="t" aria-pressed="${modo === k}" ${faz(() => { EV.modo[x.id] = k; desenhar(); })}>${n}</button>`).join('')}</div>` : `<span class="m">${ha[0]?.[1] || ''}</span>`}<div class="vistas" role="group" aria-label="Tamanho">${[['tele', 'Telemóvel'], ['largo', 'Computador']].map(([k, n]) => `<button type="button" class="t" aria-pressed="${EV.tam === k}" ${faz(() => { EV.tam = k; EC.tele = k === 'tele'; desenhar(); })}>${n}</button>`).join('')}</div></div>
${palco}${porque}<div class="fila junta">${s.url ? `<a class="k" href="${h(s.url)}" target="_blank" rel="noopener">Abrir a sério</a>` : ''}${bt('Juntar uma fotografia', () => escolherImagens(x), modo ? 'k' : 's')}${(s.url && !s.erro) || temPaginaSo(x) ? bt(EV.aTirar ? 'A fotografar…' : 'Fotografar agora', () => tirarFotos([x.id]), 'k', EV.aTirar ? 'disabled' : '') : ''}${bt(s.url ? 'Mudar o endereço' : 'Dizer o endereço', () => dizerEndereco(x))}${propria ? bt('Tirar esta', async () => { const r = await api(`${Q()}/nova/codigo/fotos/tirar`, { method: 'POST', body: { sub: S.sub, ecra: x.id, id: f.id } }); S.d.nova = r.nova; desenhar(); avisar(r.aviso); }) : ''}</div></div>`;
}
/** Todos, pequenos, para se reconhecerem pelo que se vê. `aoTocar(x)`, `diz(x)`: a etiqueta por baixo do nome. */
function galeriaEcras(l, { escolhido = '', aoTocar, diz = () => '' }) {
  setTimeout(porFotos, 0);
  return `<div class="ev-galeria">${l.map((x) => { const f = PK.fotoDe(x, 'tele'); return `<button type="button" class="ev-mini" aria-pressed="${x.id === escolhido}" ${faz(() => aoTocar(x))}><span class="ev-img ${f?.tam || ''}">${f ? htmlFoto(x, f, '') : `<i>${temPaginaSo(x) && PCOD.sinc.fotografias?.aTirar ? 'A fotografar…' : 'Sem fotografia'}</i>`}</span><b>${h(curto(x.nome, 44))}</b><small>${h(x.codigo)}${diz(x) ? ` · ${diz(x)}` : ''}</small></button>`; }).join('')}</div>`;
}
/** De quantos já se vê a cara, e como se arranjam as que faltam. */
function barraFotos(l) {
  const sem = l.filter((x) => !x.fotos.length);
  const velhas = l.filter((x) => { const f = PK.fotoDe(x); return f && PK.fotoVelha(x, f); });
  const abrem = l.filter((x) => temPaginaSo(x) || casaPublicada() && (x.vivo || (x.caminho && !/[:*[\]{}]/.test(x.caminho))));
  const alvo = abrem.filter((x) => sem.includes(x) || velhas.includes(x)).slice(0, 12);
  const correm = sem.filter((x) => !temPaginaSo(x));
  const z = PCOD.sinc.fotografias || {};
  const dir = z.aTirar ? 'A fotografar as páginas que se abrem sozinhas. Aparecem aqui à medida que ficam prontas.' : sem.length ? `Faltam as fotografias de ${sem.length} de ${l.length}.${correm.length ? ` ${correm.length === 1 ? 'Um só aparece' : `${correm.length} só aparecem`} com a aplicação a correr: junte as fotografias, ou peça-as à IA.` : ''}${z.erro ? ` ${h(z.erro)}` : ''}` : velhas.length ? '' : 'Todos têm fotografia, e o código deles não mudou desde então.';
  return `<div class="ev-barra"><p>${dir}${velhas.length ? ` ${velhas.length === 1 ? 'Um mudou' : `${velhas.length} mudaram`} no código depois de fotografado${velhas.length === 1 ? '' : 's'}: ${velhas.slice(0, 5).map((x) => h(x.codigo)).join(', ')}.` : ''}</p>${sem.length || velhas.length ? `<div class="fila junta">${alvo.length ? bt(EV.aTirar ? 'A fotografar…' : `Fotografar ${alvo.length === 1 ? 'o que se consegue abrir' : `os ${alvo.length} que se conseguem abrir`}`, () => tirarFotos(alvo.map((x) => x.id)), 's', EV.aTirar ? 'disabled' : '') : ''}${ligada() ? bt(sem.length === l.length || !sem.length ? 'Pedir à IA que os fotografe' : `Pedir à IA os ${sem.length} que faltam`, () => pedirFotosIA((sem.length ? sem : velhas).map((x) => x.id)), 's') : ''}${bt('Juntar fotografias', () => escolherImagens())}${casaPublicada() ? '' : bt('Dizer onde está publicada', dizerCasa)}</div>` : ''}</div>`;
}
const largarEm = (ev) => ev.target.closest?.('[data-larga]');
document.addEventListener('dragover', (ev) => { const el = largarEm(ev); if (el && [...(ev.dataTransfer?.types || [])].includes('Files')) { ev.preventDefault(); el.classList.add('aqui'); } });
document.addEventListener('dragleave', (ev) => largarEm(ev)?.classList.remove('aqui'));
const imagensDe = (dt) => [...(dt?.files || [])].filter((f) => /^image\//.test(f.type));
const ecraDoPlano = (id) => oPlano().ecras.find((x) => x.id === id);
document.addEventListener('drop', (ev) => { const el = largarEm(ev); const l = imagensDe(ev.dataTransfer); if (!el || !l.length) return; ev.preventDefault(); el.classList.remove('aqui'); correr(() => (l.length > 1 ? porVarias(l) : porFotografia(ecraDoPlano(el.dataset.larga), l[0]))); });
document.addEventListener('paste', (ev) => { if (ev.target.closest?.('input,textarea,dialog')) return; const el = document.querySelector('[data-larga]'); const [f] = imagensDe(ev.clipboardData); if (el && f) { ev.preventDefault(); correr(() => porFotografia(ecraDoPlano(el.dataset.larga), f)); } });
