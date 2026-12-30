/**
 * Nova plataforma, o modo estúdio: uma coisa só no ecrã. Sai o menu, o cabeçalho e o que está à volta;
 * fica a peça em que se trabalha, do tamanho do ecrã, e uma barra fina para mudar de vista ou de página.
 *
 * Cada página diz qual é a sua peça (`em-foco`) e que botões sobem à barra (`vai-barra`). Uma página sem
 * peça marcada mostra-se inteira, só sem a moldura. Nada muda no que a página faz.
 */
/* eslint-disable no-unused-vars, no-undef */
const btEstudio = () => (S.estudio || ehCliente() ? '' : `<button type="button" class="k bt-estudio" title="Trabalhar só nisto, no ecrã inteiro" ${faz(() => mudarEstudio(true))}>${icone('estudio')}<span>Estúdio</span></button>`);
async function mudarEstudio(sim) {
  S.estudio = sim;
  S.menuAberto = false;
  if (!sim && document.fullscreenElement) await document.exitFullscreen().catch(() => null);
  window.history.replaceState(null, '', endereco());
  window.scrollTo(0, 0);
  desenhar();
}
const ecraInteiro = async () => { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen?.(); };
/** As páginas onde se faz alguma coisa. As outras vêem-se com o menu. */
const DE_ESTUDIO = ['Hoje', 'Caderno', 'Canvas', 'Requisitos', 'Ecrãs', 'Desenho', 'Decisões', 'Plano', 'Trabalho', 'Publicar', 'Observar', 'Mapa', 'Biblioteca'];
function barraEstudio() {
  const nome = S.ecra ? S.ecra.titulo : moduloAberto()?.nome || (S.tarefa && S.d.aberta?.title) || '';
  return `<header class="es-barra"><button type="button" class="k es-sair" title="Sair do estúdio (Esc)" ${faz(() => mudarEstudio(false))}>${icone('fechar')}<span>Sair</span></button>
<label class="so-leitor" for="es-pag">Página</label><select id="es-pag" class="curta" data-m="es-pag" title="${h(S.d.projecto?.name || '')}">${[...new Set([S.pag, ...DE_ESTUDIO])].filter((p) => PAGINAS[p]).sort((a, b) => GRUPOS.indexOf(a) - GRUPOS.indexOf(b)).map((p) => `<option value="${p}" ${p === S.pag ? 'selected' : ''}>${p}</option>`).join('')}</select>${nome ? `<b class="es-nome">${h(curto(semMarcas(nome), 60))}</b>` : ''}
<div class="es-meio" data-es-meio></div><span class="fila junta es-fim">${S.ecra ? '' : bt('Pedir à IA', () => pedirAlgo(), 's')}<button type="button" class="k" aria-label="Ecrã inteiro" title="Ecrã inteiro" ${faz(ecraInteiro)}>${icone('estudio')}</button></span></header>`;
}
const emEstudio = (dentro) => `<div class="quadro estudio">${barraEstudio()}<main><div class="dentro">${dentro}</div></main></div>`;
/** Depois de desenhar: os separadores da página sobem à barra, e a peça fica com o resto do ecrã. */
function arrumarEstudio() {
  const sitio = document.querySelector('[data-es-meio]');
  if (!sitio) return;
  // Só os da página: os que estão dentro da peça são dela.
  for (const x of document.querySelectorAll('.estudio main .vai-barra')) if (!x.closest('.em-foco')) sitio.append(x);
  for (const x of sitio.querySelectorAll('.abas .t[aria-pressed=true]')) x.parentElement.scrollLeft = Math.max(0, x.offsetLeft - 60);
}
document.addEventListener('change', (ev) => { if (ev.target.dataset?.m === 'es-pag') correr(() => ir({ pag: ev.target.value, tarefa: '' })); });
/** «Esc» sai, se não houver nada mais perto para fechar: uma janela, uma caixa escolhida, um texto a meio. */
window.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape' || !S.estudio || ev.defaultPrevented || document.fullscreenElement || document.querySelector('dialog[open]')) return;
  if (ev.target.matches?.('input,textarea,select') || ev.target.closest?.('.dgc,.sq,.cd')) return;
  correr(() => mudarEstudio(false));
});
