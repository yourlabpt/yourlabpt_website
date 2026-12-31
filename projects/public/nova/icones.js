/**
 * Nova plataforma: um só conjunto de ícones, em linha, numa grelha de 24. O mesmo desenho quer dizer
 * a mesma coisa em toda a parte. Estão sempre ao lado do nome: um ícone sozinho obriga a adivinhar.
 */
/* eslint-disable no-unused-vars */
const ICONES = {
  Hoje: 'M4 13h4l1.6 3h4.8L16 13h4|M6.2 5h11.6L20 13v5.5H4V13z',
  Mapa: 'M4 6.500a2 2 0 1 0 4 0 2 2 0 0 0-4 0z|M16 12a2 2 0 1 0 4 0 2 2 0 0 0-4 0z|M4 17.500a2 2 0 1 0 4 0 2 2 0 0 0-4 0z|M8 6.500h3v11H8|M11 12h5',
  Caderno: 'M7 3.500h11.500v17H7z|M4.500 7.500h4|M4.500 12h4|M4.500 16.500h4|M11.500 9.500l1.400 1.400 2.700-2.800|M11.500 15.500h4',
  Canvas: 'M4 5h16v14H4z|M4 10h16|M10 10v9|M15 10v9',
  Requisitos: 'M9 6h11|M9 12h11|M9 18h11|M4 6l1 1 1.8-2|M4 12l1 1 1.8-2|M4 18l1 1 1.8-2',
  Ecrãs: 'M8 3h8a1.6 1.6 0 0 1 1.6 1.6v14.8A1.6 1.6 0 0 1 16 21H8a1.6 1.6 0 0 1-1.6-1.6V4.600A1.600 1.600 0 0 1 8 3z|M11 18h2',
  Desenho: 'M4 4h6v5H4z|M14 15h6v5h-6z|M4 15h6v5H4z|M7 9v6|M10 17.500h4',
  Decisões: 'M12 20v-7|M12 13L6 7|M12 13l6-6|M6 11V7h4|M14 7h4v4',
  Código: 'M8.500 7L3.500 12l5 5|M15.500 7l5 5-5 5|M13.500 5l-3 14',
  Plano: 'M5 6h14v14H5z|M5 10h14|M9 4v3|M15 4v3|M9 14h2|M13 14h2',
  Trabalho: 'M13 3L5 13.500h6L10 21l8.500-10.500H12.500z',
  Publicar: 'M12 15V4|M8 8l4-4 4 4|M5 14v5.500h14V14',
  Observar: 'M4 18l5-6 4 3 7-9|M16 6h4v4',
  Biblioteca: 'M5 4h5v16H5z|M10 4h4v16h-4z|M15.200 5.200l3.600-.9 3.200 14.500-3.600.9z',
  Guia: 'M12 6.500C10 5 7 4.700 4 5v13c3-.3 6 0 8 1.500 2-1.500 5-1.800 8-1.500V5c-3-.3-6 0-8 1.500z|M12 6.500v13',
  Definições: 'M5 7h9|M18 7h1|M5 17h1|M10 17h9|M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4z|M8 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  estudio: 'M4 9V5a1 1 0 0 1 1-1h4|M15 4h4a1 1 0 0 1 1 1v4|M20 15v4a1 1 0 0 1-1 1h-4|M9 20H5a1 1 0 0 1-1-1v-4|M9 12h6', fechar: 'M6 6l12 12|M18 6L6 18',
  mais: 'M12 5v14|M5 12h14', certo: 'M6 12.500l4 4 8.500-9', pontos: 'M6 12h.01|M12 12h.01|M18 12h.01', menu: 'M5 8h14|M5 12h14|M5 16h14', enviar: 'M12 19V6|M6.500 11.500L12 6l5.500 5.500', projectos: 'M4 7.500h6l2 2h8V19H4z',
};
const icone = (nome) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${(ICONES[nome] || ICONES.menu).split('|').map((d) => `<path d="${d}"/>`).join('')}</svg>`;
