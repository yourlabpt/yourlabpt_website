/**
 * Os estados por que uma coisa passa: uma reparação, um pagamento, uma encomenda. É um desenho do negócio:
 * cada seta é uma regra, e diz quem a faz andar. Escreve-se em linhas («Paga -> Dada: termina»), e do
 * mesmo texto saem o desenho e o que a IA lê. Puro: browser, servidor e testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.Estados = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const texto = (v, max = 120) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
  const lista = (v) => (Array.isArray(v) ? v : []);
  const igual = (a, b) => texto(a).toLowerCase() === texto(b).toLowerCase();
  /** «Reservada -> Paga: o cliente paga». Uma linha que não se percebe não entra. */
  function deLinhas(t) {
    const nomes = [];
    const nome = (v) => { const n = texto(v, 60); const ja = nomes.find((x) => igual(x, n)); if (!ja && n) nomes.push(n); return ja || n; };
    return String(t || '').split('\n').map((l) => l.match(/^\s*[-*•]?\s*(.+?)\s*(?:-+>|→|=>)\s*([^:]+?)\s*(?::\s*(.*))?$/)).filter(Boolean)
      .map((m) => ({ de: nome(m[1]), para: nome(m[2]), quando: texto(m[3]) })).filter((p) => p.de && p.para && p.de !== p.para).slice(0, 40);
  }
  const normalizar = (l) => lista(l).map((p) => ({ de: texto(p?.de, 60), para: texto(p?.para, 60), quando: texto(p?.quando) })).filter((p) => p.de && p.para && p.de !== p.para).slice(0, 40);
  const paraLinhas = (passos) => lista(passos).map((p) => `${p.de} -> ${p.para}${p.quando ? `: ${p.quando}` : ''}`).join('\n');
  const nomesDe = (passos) => [...new Set(passos.flatMap((p) => [p.de, p.para]))];
  /** O caminho em que tudo corre bem: a primeira saída de cada estado, sem voltar atrás. */
  function caminho(passos) {
    const chega = new Set(passos.map((p) => p.para));
    let x = nomesDe(passos).find((n) => !chega.has(n)) || passos[0]?.de;
    const out = [];
    while (x && !out.includes(x)) { out.push(x); const y = x; x = passos.find((p) => p.de === y && !out.includes(p.para))?.para; }
    return out;
  }
  /** Em cima o caminho; em baixo, por baixo de onde saem, os desvios. */
  function cena(passos) {
    const L = { w: 132, h: 44, sep: 104, topo: 34, baixo: 74 };
    const linha = caminho(passos);
    const sitio = new Map(linha.map((n, i) => [n, { nome: n, x: 14 + i * (L.w + L.sep), y: L.topo, desvio: false }]));
    const ocupado = new Set();
    for (const n of nomesDe(passos)) {
      if (sitio.has(n)) continue;
      const de = passos.find((p) => p.para === n && sitio.has(p.de)) || passos.find((p) => p.de === n && sitio.has(p.para));
      const s = de && (sitio.get(de.de) || sitio.get(de.para));
      let i = s ? Math.round((s.x - 14) / (L.w + L.sep)) : 0;
      let k = 1;
      while (ocupado.has(`${i}/${k}`)) k += 1;
      ocupado.add(`${i}/${k}`);
      sitio.set(n, { nome: n, x: 14 + i * (L.w + L.sep), y: L.topo + k * (L.h + L.baixo), desvio: true });
    }
    const caixas = [...sitio.values()];
    const setas = passos.map((p) => {
      const [a, b] = [sitio.get(p.de), sitio.get(p.para)];
      const cx = a.x + L.w / 2;
      const seguida = !a.desvio && !b.desvio && b.x - a.x === L.w + L.sep;
      if (seguida) return { ...p, d: `M${a.x + L.w} ${a.y + L.h / 2}H${b.x - 3}`, tx: a.x + L.w + L.sep / 2, ty: a.y - 10, desvio: false };
      if (a.x === b.x && b.y > a.y) return { ...p, d: `M${cx} ${a.y + L.h}V${b.y - 3}`, tx: cx + 8, ty: (a.y + L.h + b.y) / 2 + 4, inicio: true, desvio: true };
      if (a.x === b.x) return { ...p, d: `M${cx + 20} ${a.y}V${b.y + L.h + 3}`, tx: cx + 28, ty: (b.y + L.h + a.y) / 2 + 18, inicio: true, desvio: true };
      // Volta atrás, ou salta: por baixo, para não atravessar as caixas.
      const fundo = Math.max(a.y, b.y) + L.h + 26;
      const bx = b.x + L.w / 2 + (b.x < a.x ? 16 : -16);
      return { ...p, d: `M${cx} ${a.y + L.h}V${fundo}H${bx}V${b.y + L.h + 3}`, tx: (cx + bx) / 2, ty: fundo - 6, desvio: true };
    });
    return { caixas, setas, w: L.w, h: L.h, largura: Math.max(...caixas.map((c) => c.x + L.w), 200) + 14, altura: Math.max(...caixas.map((c) => c.y + L.h), 60) + (setas.some((s) => /H.*V/.test(s.d)) ? 48 : 16) };
  }
  function mermaid(passos) {
    const id = new Map(nomesDe(passos).map((n, i) => [n, `E${i + 1}`]));
    const limpo = (t) => t.replace(/[:;#]/g, ',');
    const primeiro = caminho(passos)[0];
    return ['stateDiagram-v2', ...[...id].map(([n, k]) => `  state "${limpo(n)}" as ${k}`), ...(primeiro ? [`  [*] --> ${id.get(primeiro)}`] : []), ...passos.map((p) => `  ${id.get(p.de)} --> ${id.get(p.para)}${p.quando ? ` : ${limpo(p.quando)}` : ''}`)].join('\n');
  }
  /** Uma seta sem dono, ou um estado de onde ninguém sai a meio do caminho. */
  function faltas(passos) {
    const sem = passos.find((p) => !p.quando);
    return sem ? [`Quem faz passar de «${sem.de}» a «${sem.para}»?`] : [];
  }
  return { deLinhas, paraLinhas, normalizar, nomesDe, caminho, cena, mermaid, faltas };
}));
