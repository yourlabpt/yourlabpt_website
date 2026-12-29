/**
 * A pergunta que a IA faz a meio de uma tarefa: o texto de um lado, e as opções do outro, para se
 * escolher com um toque. As opções vêm no pedido (perguntar_pessoa, `opcoes`); numa pergunta
 * antiga, ou escrita de seguida, tiram-se do texto: «A) … B) … Recomendo C».
 * Puro: o mesmo no browser, no servidor e nos testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.PerguntaIA = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const limpo = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const LETRAS = 'ABCDEFGH';
  /** Onde começa cada opção, só se vierem pela ordem: A, B, C… ou 1, 2, 3… Senão, não são opções. */
  function marcas(texto, sinais) {
    const achadas = [];
    let de = 0;
    for (const s of sinais) {
      const m = new RegExp(`(^|[\\s:;.,?])\\(?${s}[).:\\-]\\s+(?=\\S)`, 'g');
      m.lastIndex = de;
      const x = m.exec(texto);
      if (!x) break;
      achadas.push({ inicio: x.index + x[1].length, fim: m.lastIndex });
      de = m.lastIndex;
    }
    return achadas.length > 1 ? achadas : [];
  }
  const RECOMENDA = /(?:^|[\s.;])((?:eu\s+)?(?:recomendo|recomendada|sugiro|a minha recomendação é|prefiro)[:\s]+(?:a\s+|o\s+)?(?:opção\s+)?\(?([A-H1-8])\)?(?=[\s,.;:]|$)[^]*)$/i;

  /** `opcoes`: as que a IA mandou à parte, se mandou. Devolve o contexto, a pergunta curta, as opções e a recomendada (-1: nenhuma). */
  function separar(pergunta, { opcoes = [], recomendada = 0 } = {}) {
    let texto = String(pergunta || '').replace(/[ \t]+/g, ' ').trim();
    let nota = '';
    let boa = Number(recomendada) > 0 ? Number(recomendada) - 1 : -1;
    let lista = (Array.isArray(opcoes) ? opcoes : []).map(limpo).filter(Boolean).slice(0, 6);
    if (!lista.length) {
      const l = marcas(texto, [...LETRAS]).length ? marcas(texto, [...LETRAS]) : marcas(texto, ['1', '2', '3', '4', '5', '6']);
      if (l.length) {
        const partes = l.map((m, i) => texto.slice(m.fim, l[i + 1]?.inicio ?? texto.length).trim());
        const r = partes[partes.length - 1].match(RECOMENDA);
        if (r) {
          partes[partes.length - 1] = partes[partes.length - 1].slice(0, r.index + (r[0].length - r[1].length)).trim();
          const k = LETRAS.indexOf(r[2].toUpperCase());
          boa = k >= 0 ? k : Number(r[2]) - 1;
          // Uma nota cortada a meio não se mostra: a opção marcada já o diz.
          nota = /[.!?]$/.test(limpo(r[1])) ? limpo(r[1]) : '';
        }
        lista = partes.map((p) => limpo(p).replace(/[;,]$/, '')).filter(Boolean);
        texto = texto.slice(0, l[0].inicio).trim();
      }
    }
    if (boa >= lista.length) boa = -1;
    // A última frase que pergunta é o título; o que vem antes explica porquê.
    const frases = limpo(texto).split(/(?<=[.!?:])\s+(?=[\p{Lu}«"(])/u);
    let q = -1;
    frases.forEach((f, i) => { if (/\?$/.test(f)) q = i; });
    const curta = q >= 0 ? frases[q] : limpo(texto).length <= 160 ? limpo(texto) : 'A IA precisa de uma resposta';
    const contexto = q >= 0 ? frases.filter((_, i) => i !== q).join(' ') : curta === limpo(texto) ? '' : limpo(texto);
    return { pergunta: curta, contexto, opcoes: lista, recomendada: boa, nota };
  }

  /** «Decide tu»: a resposta que não deixa a tarefa parada. */
  const SEGUE = 'Decide tu. Lê primeiro o que o repositório já diz, escolhe o mais simples que se possa desfazer, escreve a escolha em decisoes e continua até onde der. O que faltar mesmo saber fica como questão do projecto, sem parar. Não voltes a perguntar nesta tarefa.';
  return { separar, SEGUE };
}));
