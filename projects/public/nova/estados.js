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
  /** Um texto em linhas curtas, inteiro: uma palavra só se parte se não couber sozinha. */
  function emLinhas(t, max = 16) {
    const out = [];
    for (const p of texto(t).split(' ').filter(Boolean).flatMap((x) => x.match(new RegExp(`.{1,${max}}`, 'g')))) { const a = out[out.length - 1]; if (a && a.length + p.length + 1 <= max) out[out.length - 1] = `${a} ${p}`; else out.push(p); }
    return out;
  }
  /**
   * Em que coluna e em que linha fica cada estado. Em cima, o caminho; por baixo de cada um, para onde se desvia. O
   * segundo desvio do mesmo estado vai para a coluna do lado, e não para baixo do primeiro.
   */
  function lugares(passos) {
    const sitio = new Map(caminho(passos).map((n, c) => [n, { c, r: 0 }]));
    const cheio = new Set([...sitio.values()].map((p) => `${p.c}/${p.r}`));
    const por = (n, c, r) => { for (let k = 0; ; k += 1) for (const x of k ? [c + k, c - k] : [c]) if (x >= 0 && !cheio.has(`${x}/${r}`)) { cheio.add(`${x}/${r}`); sitio.set(n, { c: x, r }); return; } };
    const fila = [...sitio.keys()];
    const nomes = nomesDe(passos);
    while (sitio.size < nomes.length) {
      while (fila.length) { const n = fila.shift(); const p = sitio.get(n); for (const s of passos) if (s.de === n && !sitio.has(s.para)) { por(s.para, p.c, p.r + 1); fila.push(s.para); } }
      // Quem só sai para um que já está posto fica por baixo dele; quem não toca em ninguém começa uma linha nova.
      const s = passos.find((x) => !sitio.has(x.de) && sitio.has(x.para));
      const n = s ? s.de : nomes.find((x) => !sitio.has(x));
      if (!n) break;
      const p = s ? sitio.get(s.para) : { c: 0, r: Math.max(...[...sitio.values()].map((x) => x.r)) };
      por(n, p.c, p.r + 1); fila.push(n);
    }
    return sitio;
  }
  /**
   * O desenho inteiro. Entre as colunas e entre as linhas há corredores, e cada seta que não vai direita tem uma faixa só
   * dela em cada corredor por onde passa: nenhuma atravessa uma caixa nem anda por cima de outra. O que se diz de uma seta
   * escreve-se ao lado dela, onde não houver nada; se não houver onde, o corredor alarga e desenha-se outra vez.
   */
  function cena(passos, { vazio = '' } = {}) {
    const L = { w: 132, h: 44, sep: 104, baixo: 74, faixa: 13, letra: 6.6, alt: 13 };
    if (!passos.length) return { caixas: [], setas: [], w: L.w, h: L.h, largura: 214, altura: 76 };
    const sitio = lugares(passos);
    const C = Math.max(...[...sitio.values()].map((p) => p.c)) + 1;
    const R = Math.max(...[...sitio.values()].map((p) => p.r)) + 1;
    // Por onde vai cada seta. V[c + 1] é o corredor à direita da coluna c; H[r], o que fica por baixo da linha r.
    const nV = Array(C + 1).fill(0); const nH = Array(R).fill(0);
    // Onde uma seta toca na caixa. A de baixo de uma e a de cima da que vem a seguir dão para o mesmo corredor: contam-se
    // juntas, para nunca calharem no mesmo sítio. O mesmo com os lados.
    const portas = new Map();
    const porta = (k, sentido) => { const l = portas.get(`${k}/${sentido}`) || { n: 0 }; portas.set(`${k}/${sentido}`, l); l.n += 1; const i = l.n; return () => sentido * i * Math.min(20, 58 / l.n); };
    const emBaixo = (n, s) => porta(`h${sitio.get(n).c}/${sitio.get(n).r}`, s);
    const emCima = (n, s) => porta(`h${sitio.get(n).c}/${sitio.get(n).r - 1}`, s);
    const aoLado = (n, s, sentido) => { const p = sitio.get(n); const x = porta(`v${s > 0 ? p.c + 1 : p.c}/${p.r}`, sentido); return () => x() * 0.32; };
    const direitas = new Set();
    const rotas = passos.map((p) => {
      const [a, b] = [sitio.get(p.de), sitio.get(p.para)];
      const par = `${p.de}>${p.para}`; const volta = `${p.para}>${p.de}`;
      const livre = !direitas.has(par) && !direitas.has(volta);
      if (livre && a.r === b.r && b.c === a.c + 1) { direitas.add(par); return { tipo: 'lado' }; }
      if (livre && a.c === b.c && Math.abs(b.r - a.r) === 1) { direitas.add(par); return { tipo: 'baixo' }; }
      const s = b.c === a.c ? 1 : Math.sign(b.c - a.c);
      if (b.r === a.r + 1) return { tipo: 'desce', pa: emBaixo(p.de, s), pb: emCima(p.para, -s), h: [a.r, nH[a.r]++] };
      if (b.r === a.r) return { tipo: 'volta', pa: emBaixo(p.de, s), pb: emBaixo(p.para, -s), h: [a.r, nH[a.r]++] };
      const v = s > 0 ? a.c + 1 : a.c;
      const h2 = b.r > a.r ? b.r - 1 : b.r;
      const sobe = b.r < a.r;
      // Do caminho de cima sai-se por baixo: aos lados está a seta que segue em frente.
      const sai = a.r === 0 ? { pa: emBaixo(p.de, s), h: [0, nH[0]++] } : { lado: s, py: aoLado(p.de, s, sobe ? -1 : 1) };
      return { tipo: 'longe', ...sai, v: [v, nV[v]++], h2: [h2, nH[h2]++], pb: (sobe ? emBaixo : emCima)(p.para, b.c === a.c ? 1 : -s), sobe };
    });
    const textos = passos.map((p) => emLinhas(p.quando || vazio));
    const maisV = Array(C + 1).fill(0); const maisH = Array(R).fill(0);
    // Quanto se afasta cada faixa da anterior, além do normal: é nesse vão que cabe um texto.
    const vaoV = nV.map((n) => Array(n).fill(0)); const vaoH = nH.map((n) => Array(n).fill(0));
    const ate = (l, k) => l.slice(0, k + 1).reduce((x, y) => x + y, 0);
    let melhor = null;
    for (let vez = 0; vez < 90; vez += 1) {
      const largV = nV.map((n, i) => (i === 0 ? (n ? 24 + n * L.faixa : 0) : i === C ? (n ? 24 + n * L.faixa : 0) : Math.max(L.sep, 28 + n * L.faixa)) + maisV[i] + ate(vaoV[i], n));
      const altH = nH.map((n, i) => (i === R - 1 ? (n ? 20 + n * L.faixa : 0) : Math.max(L.baixo, 34 + n * L.faixa)) + maisH[i] + ate(vaoH[i], n));
      const X = []; const Y = [];
      for (let c = 0, x = largV[0]; c < C; c += 1) { X.push(x); x += L.w + largV[c + 1]; }
      for (let r = 0, y = 0; r < R; r += 1) { Y.push(y); y += L.h + altH[r]; }
      const caixaDe = (n) => { const p = sitio.get(n); return { nome: n, x: X[p.c], y: Y[p.r], desvio: p.r > 0 }; };
      const vx = ([i, k]) => (i === 0 ? X[0] - 16 - k * L.faixa - ate(vaoV[i], k) : X[i - 1] + L.w + 16 + k * L.faixa + ate(vaoV[i], k));
      const hy = ([r, k]) => Y[r] + L.h + 17 + k * L.faixa + ate(vaoH[r], k);
      const px = (b, onde) => b.x + L.w / 2 + onde();
      const pontos = passos.map((p, i) => {
        const [a, b, r] = [caixaDe(p.de), caixaDe(p.para), rotas[i]];
        const meio = L.h / 2;
        if (r.tipo === 'lado') return [[a.x + L.w, a.y + meio], [b.x, b.y + meio]];
        if (r.tipo === 'baixo') return b.y > a.y ? [[a.x + L.w / 2, a.y + L.h], [b.x + L.w / 2, b.y]] : [[a.x + L.w / 2, a.y], [b.x + L.w / 2, b.y + L.h]];
        const y1 = r.h && hy(r.h);
        if (r.tipo === 'desce') return [[px(a, r.pa), a.y + L.h], [px(a, r.pa), y1], [px(b, r.pb), y1], [px(b, r.pb), b.y]];
        if (r.tipo === 'volta') return [[px(a, r.pa), a.y + L.h], [px(a, r.pa), y1], [px(b, r.pb), y1], [px(b, r.pb), b.y + L.h]];
        const x = vx(r.v); const y2 = hy(r.h2);
        const fim = r.sobe ? [[px(b, r.pb), y2], [px(b, r.pb), b.y + L.h]] : [[px(b, r.pb), y2], [px(b, r.pb), b.y]];
        if (r.h) return [[px(a, r.pa), a.y + L.h], [px(a, r.pa), y1], [x, y1], [x, y2], ...fim];
        const ys = a.y + meio + r.py();
        return [[r.lado > 0 ? a.x + L.w : a.x, ys], [x, ys], [x, y2], ...fim];
      });
      const caixas = [...sitio.keys()].map(caixaDe);
      const trocos = pontos.map((l) => l.slice(1).map((q, k) => [l[k], q]).filter(([p, q]) => p[0] !== q[0] || p[1] !== q[1]));
      const rect = ([p, q], f = 0) => [Math.min(p[0], q[0]) - f, Math.min(p[1], q[1]) - f, Math.max(p[0], q[0]) + f, Math.max(p[1], q[1]) + f];
      const toca = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
      const obstaculos = [...caixas.map((b) => [b.x - 3, b.y - 3, b.x + L.w + 3, b.y + L.h + 3]), ...trocos.flat().map((t) => rect(t, 2.5))];
      const postos = [];
      let falhou = 0;
      // As mais apertadas escolhem primeiro: uma seta direita só tem o sítio dela.
      const ordem = passos.map((_, i) => i).sort((a, b) => trocos[a].length - trocos[b].length);
      const dito = [];
      for (const i of ordem) {
        const t = textos[i];
        if (!t.length) continue;
        const w = Math.max(...t.map((x) => x.length)) * L.letra; const alt = t.length * L.alt;
        const cand = [];
        for (const [p, q] of [...trocos[i]].sort((a, b) => Math.abs(b[0][0] - b[1][0]) + Math.abs(b[0][1] - b[1][1]) - Math.abs(a[0][0] - a[1][0]) - Math.abs(a[0][1] - a[1][1]))) {
          const deitada = p[1] === q[1];
          for (const k of [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.1, 0.9]) {
            const [x, y] = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
            if (deitada) for (const d of rotas[i].tipo === 'lado' ? [y - 6 - alt, y + 6] : [y - 5 - alt, y + 5]) cand.push([x - w / 2, d]);
            else for (const e of [x + 7, x - 7 - w]) cand.push([e, y - alt / 2]);
          }
        }
        const cabe = cand.find(([x, y]) => { const c = [x, y, x + w, y + alt]; return !obstaculos.some((o) => toca(c, o)) && !postos.some((o) => toca(c, o)); });
        const [x, y] = cabe || cand[0];
        postos.push([x - 4, y - 2, x + w + 4, y + alt + 2]);
        dito[i] = { linhas: t, tx: x + w / 2, ty: y + 10.5, caixa: [x, y, x + w, y + alt] };
        if (!cabe) {
          falhou += 1;
          // Falta espaço: ora se alarga por onde ela passa, ora ao lado de onde sai e de onde chega.
          const r = rotas[i]; const [a, b] = [sitio.get(passos[i].de), sitio.get(passos[i].para)];
          const h1 = r.h2 || r.h;
          if (r.tipo === 'lado') { maisV[a.c + 1] += 24; if (vez % 3 === 2 && a.r) maisH[a.r - 1] += 16; } else if (vez % 3 === 2) { for (const v of new Set(r.v ? [r.v[0], a.c, a.c + 1, b.c, b.c + 1] : [a.c, a.c + 1, b.c, b.c + 1])) if (v > 0 && v < C) maisV[v] += 24; if (r.h) vaoH[r.h[0]][r.h[1]] += 16; } else if (r.v && vez % 3) vaoV[r.v[0]][r.v[1]] += 24; else if (h1) { if (vez % 2) maisH[h1[0]] += 8; const k = h1[1] + (vez % 4 > 1 ? 1 : 0); if (k < nH[h1[0]]) vaoH[h1[0]][k] += 16; else maisH[h1[0]] += 16; } else { const k = Math.min(a.r, b.r); if (nH[k]) vaoH[k][0] += 16; else maisH[k] += 16; }
        }
      }
      if (!melhor || falhou < melhor.falhou) melhor = { falhou, caixas, pontos, dito };
      if (!falhou) break;
    }
    const { caixas, pontos, dito } = melhor;
    const xs = [...caixas.flatMap((b) => [b.x, b.x + L.w]), ...pontos.flat().map((p) => p[0]), ...dito.filter(Boolean).flatMap((d) => [d.caixa[0], d.caixa[2]])];
    const ys = [...caixas.flatMap((b) => [b.y, b.y + L.h]), ...pontos.flat().map((p) => p[1]), ...dito.filter(Boolean).flatMap((d) => [d.caixa[1], d.caixa[3]])];
    const [dx, dy] = [14 - Math.min(...xs), 12 - Math.min(...ys)];
    const n1 = (v) => Math.round(v * 10) / 10;
    const setas = passos.map((p, i) => {
      const l = pontos[i].map(([x, y]) => [n1(x + dx), n1(y + dy)]);
      // A ponta da seta encosta à caixa, sem entrar nela.
      const [q, u] = [l.at(-1), l.at(-2)]; q[0] -= 3 * Math.sign(q[0] - u[0]); q[1] -= 3 * Math.sign(q[1] - u[1]);
      const d = dito[i];
      return { ...p, pontos: l, d: `M${l.map((x) => x.join(' ')).join('L')}`, linhas: d?.linhas || [], tx: d ? n1(d.tx + dx) : 0, ty: d ? n1(d.ty + dy) : 0, caixa: d ? [d.caixa[0] + dx, d.caixa[1] + dy, d.caixa[2] + dx, d.caixa[3] + dy].map(n1) : null, desvio: !(sitio.get(p.de).r === 0 && rotas[i].tipo === 'lado') };
    });
    return { caixas: caixas.map((b) => ({ ...b, x: n1(b.x + dx), y: n1(b.y + dy) })), setas, w: L.w, h: L.h, apertadas: melhor.falhou, largura: Math.ceil(Math.max(...xs) + dx + 14), altura: Math.ceil(Math.max(...ys) + dy + 14) };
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
