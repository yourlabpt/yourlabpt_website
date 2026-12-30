/**
 * Nova plataforma: os géneros de pedido que se fazem à IA numa página, e qual deles as palavras dizem. Um toque muda-o
 * (quem-responde.js). Puro: o mesmo no browser e nos testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.PedidoIA = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const liso = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const TIPOS = [
    ['responder', 'Responder', 'Uma resposta curta, com o que a página diz.'],
    ['propor', 'Propor um texto', 'Escreve como ficava, ao lado do que lá está. Entra só com o seu sim.'],
    ['corrigir', 'Corrigir o caderno', 'Diga tudo de uma vez, por palavras suas: o que muda, o que falta, o que sai. A IA faz a lista, e escolhe o que entra.'],
    ['pensar', 'Pensar a fundo', 'Lê tudo e cruza as partes: o que choca, o que falta, o que custa caro depois. Demora mais.'],
  ];
  /** Uma página onde não há nada a propor não o oferece. */
  const tiposDe = (pagina) => TIPOS.filter(([k]) => (k === 'corrigir' ? pagina === 'Caderno' : k === 'propor' ? !['Caderno', 'Desenho'].includes(pagina) : true));
  const MANDA = /^(?:por favor,? )?(?:(?:e )?(?:na|no|nas|nos|a|o|em) [a-z]{0,8} ?[a-z]\d{1,3}\b|(?:muda|mude|troca|troque|corrige|corrija|acrescenta|acrescente|junta|junte|adiciona|adicione|tira|tire|apaga|apague|remove|remova|renomeia|renomeie|marca|marque|escreve|escreva|reescreve|reescreva|poe|ponha|passa|passe|falta (?:um|uma|o|a|dizer|por|juntar|a)\b))/;
  const PENSA = /pensa(?:r)? (?:a fundo|bem)|contradi|nao bate|choca|incoeren|compara|cruza|analis|mais (?:dificil|caro|cara|arriscad)|o que (?:e que )?(?:ainda )?falta|que risco|revê tudo|reve tudo|le tudo|que casos dificeis|por que ordem|o que pode correr mal|que decisoes/;
  function tipoDe(texto, pagina) {
    const t = liso(texto);
    const pode = new Set(tiposDe(pagina).map(([k]) => k));
    if (MANDA.test(t) && !/\?$/.test(t)) return pode.has('corrigir') ? 'corrigir' : pode.has('propor') ? 'propor' : 'responder';
    return PENSA.test(t) ? 'pensar' : 'responder';
  }
  return { TIPOS, tiposDe, tipoDe };
}));
