/**
 * O antes e o depois de uma mudança, em palavras. Uma aplicação que precisa de um servidor não se abre
 * aqui, e mostrar duas vezes a mesma página (ou o mesmo aviso) não diz nada a ninguém: tira-se de cada
 * ficheiro o que uma pessoa leria nele. Puro: linhas de uma diferença («- » e «+ ») entram, frases saem.
 */
(function (raiz, fazer) { if (typeof module === 'object' && module.exports) module.exports = fazer(); else raiz.AntesDepois = fazer(); }(typeof self !== 'undefined' ? self : this, () => {
  const MAX = 14;
  const ESCRITA = /\.(md|txt|markdown)$/i;
  const limpa = (s) => s.replace(/^(#\s.*?)\s+Specification\s*$/, '$1').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*(#{1,6}|[-*+]|\d+\.|>)\s+/, '').replace(/\*\*|__|`/g, '').replace(/\s*\|\s*/g, ' · ').replace(/^(\s|·)+|(\s|·)+$/g, '').replace(/\s+/g, ' ');
  const eFrase = (s) => /\p{L}{2,}/u.test(s) && !/^[\s·:-]+$/.test(s);
  /** Uma frase partida em duas linhas do ficheiro é uma só frase. */
  const inteiras = (linhas) => linhas.reduce((l, x) => {
    if (l.length && /\p{L}|\d/u.test(x) && !/^\s*([#>|*+<-]|\d+\.\s)/.test(x) && !/^\s*[#|<]|[.!?:|>]\s*$/.test(l.at(-1)) && l.at(-1).trim()) return [...l.slice(0, -1), `${l.at(-1)} ${x.trim()}`];
    return [...l, x];
  }, []);
  /** O que se lê numa linha de código: o texto entre etiquetas, e as frases entre aspas. */
  function doCodigo(linha) {
    const fora = [];
    for (const [, x] of linha.matchAll(/>([^<>{}]{3,})</g)) fora.push(x);
    for (const m of linha.matchAll(/'((?:[^'\\]|\\.){4,})'|"((?:[^"\\]|\\.){4,})"|`((?:[^`\\]|\\.){4,})`/g)) fora.push(...(m[1] || m[2] || m[3]).split(/\$\{[^}]*\}|<[^>]*>/));
    // Uma frase tem mais do que uma palavra, ou começa por maiúscula com acento de gente: um nome de classe não.
    return fora.map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => (/\p{L}{2,}\s+\p{L}/u.test(x) || (/[>`]/.test(linha) && /^\p{Lu}\p{Ll}+[,.:!?…]?$/u.test(x))) && !/[;={}[\]\\]|=>|\/\/|^\W|^(select|insert|update|delete|create|alter|from|where)\b/i.test(x) && !/^[a-z0-9_\s-]*[_-]{1,2}[a-z0-9_\s-]*$/.test(x));
  }
  /** @returns { antes: [frase], depois: [frase], mais: quantas ficaram de fora } */
  function palavras(path, diff) {
    const escrita = ESCRITA.test(path);
    const linhas = (sinal) => String(diff || '').split('\n').filter((l) => l.startsWith(`${sinal} `)).map((l) => l.slice(2));
    const lado = (sinal) => [...new Set(escrita ? inteiras(linhas(sinal)).map(limpa).filter(eFrase) : linhas(sinal).flatMap(doCodigo))];
    const a = lado('-');
    const b = lado('+');
    const antes = a.filter((x) => !b.includes(x));
    const depois = b.filter((x) => !a.includes(x));
    return { antes: antes.slice(0, MAX), depois: depois.slice(0, MAX), mais: Math.max(0, antes.length - MAX) + Math.max(0, depois.length - MAX) };
  }
  return { palavras, ESCRITA };
}));
