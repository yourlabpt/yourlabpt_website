/**
 * O modo estúdio e a largura das sequências: o desenho usa o ecrã que há, e cada página tem uma peça
 * que se pode pôr sozinha no ecrã. Corre as contas a sério, com o resto da página a fingir.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'nova', f), 'utf8');
const linha = (f, inicio) => { const t = ler(f).split('\n').find((l) => l.startsWith(inicio)); assert.ok(t, `${f}: ${inicio}`); return t; };

describe('a sequência usa a largura toda', () => {
  const c = {};
  vm.runInNewContext(`${linha('sequencias.js', 'const escalaDe')}\n${linha('sequencias.js', 'const colunaDe')}\nthis.escala = escalaDe; this.coluna = colunaDe;`, c);
  const q = (largura, partes) => ({ casa: { clientWidth: largura }, d: { partes: Array(partes).fill({}) } });
  const usada = (x) => (c.coluna(x) * x.d.partes.length + 64) * c.escala(x);
  for (const largura of [1009, 1312, 1546, 1866, 2506]) for (const partes of [2, 4, 5]) {
    it(`${partes} participantes em ${largura} px não deixam lados vazios nem saem do ecrã`, () => {
      const u = usada(q(largura, partes));
      assert.ok(u <= largura && u > largura * 0.98, String(u));
    });
  }
  it('com muita gente, a coluna não encolhe até deixar de se ler: rola para o lado', () => { assert.equal(c.coluna(q(1009, 12)), 168); assert.ok(usada(q(1009, 12)) > 1009); });
  it('no telemóvel cabem duas colunas', () => { assert.equal(c.coluna(q(356, 4)), 140); });
  it('num ecrã maior as letras crescem com o desenho', () => { assert.ok(c.escala(q(2506, 4)) > c.escala(q(1546, 4)) && c.escala(q(1546, 4)) > c.escala(q(1009, 4))); });
});

/** Corre a barra do estúdio com o estado que se quiser. */
function correr(estado) {
  const paginas = ler('paginas.js');
  const PAGINAS = Object.fromEntries([...paginas.slice(paginas.indexOf('const PAGINAS = {')).matchAll(/^ {2}([\p{L}]+): \{\n {4}g: '/gmu)].map(([, p]) => [p, {}]));
  const ouvem = {}, accoes = [];
  const c = {
    PAGINAS, GRUPOS: Object.keys(PAGINAS), S: { pid: 'p', pag: 'Hoje', d: { projecto: { name: 'Loja' } }, ...estado }, ehCliente: () => Boolean(estado.cliente), moduloAberto: () => null, h: String, curto: (x) => x, semMarcas: (x) => x, icone: () => '', bt: (t) => `<button>${t}</button>`,
    faz: (f) => { accoes.push(f); return ''; }, correr: (f) => f(), ir: (x) => { c.foi = x; }, pedirAlgo: () => {}, desenhar: () => { c.desenhou = true; }, endereco: () => '/x',
    document: { addEventListener: (t, f) => { ouvem[t] = f; }, querySelector: () => null, querySelectorAll: () => [] },
    window: { addEventListener: (t, f) => { ouvem[t] = f; }, scrollTo() {}, history: { replaceState() {} } },
  };
  vm.runInNewContext(`${ler('estudio.js')}\nthis.barra = barraEstudio; this.bt1 = btEstudio; this.de = DE_ESTUDIO;`, c);
  return { c, ouvem, accoes, PAGINAS };
}

describe('o estúdio', () => {
  it('todas as páginas que mostra existem', () => { const { c, PAGINAS } = correr({}); for (const p of c.de) assert.ok(PAGINAS[p], p); });
  it('a barra tem a saída, a página aberta e o pedido à IA', () => {
    const t = correr({ pag: 'Desenho', estudio: true }).c.barra();
    assert.match(t, /Sair/); assert.match(t, /<option value="Desenho" selected>/); assert.match(t, /Pedir à IA/);
  });
  it('a página aberta aparece sempre na lista, mesmo que não seja das de trabalho', () => {
    const { PAGINAS, c } = correr({});
    const outra = Object.keys(PAGINAS).find((p) => !c.de.includes(p));
    if (outra) assert.match(correr({ pag: outra, estudio: true }).c.barra(), new RegExp(`value="${outra}" selected`));
  });
  it('o cliente não tem estúdio, e quem já lá está não vê o botão', () => {
    assert.equal(correr({ cliente: true }).c.bt1(), ''); assert.equal(correr({ estudio: true }).c.bt1(), ''); assert.match(correr({}).c.bt1(), /Estúdio/);
  });
  it('Esc sai, mas não a meio de um texto nem com uma peça do desenho escolhida', async () => {
    const alvo = (m, d) => ({ matches: () => m, closest: () => d });
    for (const [t, sai] of [[alvo(true, null), false], [alvo(false, {}), false], [alvo(false, null), true]]) {
      const { c, ouvem } = correr({ estudio: true });
      ouvem.keydown({ key: 'Escape', target: t }); await null;
      assert.equal(c.S.estudio, !sai);
    }
  });
  it('fica no endereço, para se poder partilhar e recarregar', () => {
    const app = ler('app.js');
    assert.match(app, /q\.set\('estudio', '1'\)/); assert.match(app, /S\.estudio = Boolean\(pid\) && q\.get\('estudio'\) === '1'/);
  });
  it('as páginas de trabalho dizem qual é a sua peça', () => {
    for (const f of ['desenho', 'sequencias', 'codigo', 'jornadas', 'requisitos', 'quadro', 'perguntas', 'mercado', 'ecras', 'decidir', 'mapa', 'mesa', 'oficina']) assert.match(ler(`${f}.js`), /em-foco/, f);
  });
  it('o programa está na página', () => { assert.match(ler('index.html'), /estudio\.js\?v=\d+/); });
});
