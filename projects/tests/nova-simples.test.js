/**
 * O que se vê à primeira: poucos sítios de todos os dias, o Mapa como investigação e não como menu, e
 * nenhuma página perdida pelo caminho. Corre o menu a sério, com o resto da página a fingir.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ler = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', 'nova', f), 'utf8');
const app = ler('app.js');
const paginas = ler('paginas.js');
/** O nome e o grupo de cada página, tal como estão escritos. */
const PAGINAS = Object.fromEntries([...paginas.slice(paginas.indexOf('const PAGINAS = {')).matchAll(/^ {2}([\p{L}]+): \{\n {4}g: '([^']*)'/gmu)].map(([, p, g]) => [p, { g }]));

/** Corre só o menu e a barra do telemóvel, com o estado que se quiser. */
function correrMenu(estado, guardado = {}) {
  const parte = app.slice(app.indexOf('/** O que se usa todos os dias'), app.indexOf('/** A página inteira, com o que a rodeia. */'));
  const c = {
    PAGINAS, GRUPOS: Object.keys(PAGINAS), S: { pid: 'p', sub: '', d: { projecto: { name: 'Loja' } }, projectos: [], busca: '', ...estado },
    N: () => ({ subs: [] }), h: String, faz: () => '', icone: () => '', contador: () => 0, curto: (x) => x, marca: () => '', menuPedir: () => '', estadoCurto: () => '', nomeSub: () => '', desenhar: () => {}, ir: () => {}, pedirAlgo: () => {}, novoProjecto: () => {},
    localStorage: { getItem: (k) => guardado[k] || null, setItem: (k, v) => { guardado[k] = v; } }, document: { querySelector: () => null },
  };
  vm.runInNewContext(`${parte}\nthis.r = { menu: menu(), barra: barra() };`, c);
  const nomes = (t) => [...t.matchAll(/<span>([^<]+)<\/span><\/button>|<span>([^<]+)<\/span>(?=<small)/g)].map((m) => m[1] || m[2]);
  return { menu: nomes(c.r.menu), barra: nomes(c.r.barra) };
}

describe('o que se vê à primeira', () => {
  it('leu todas as páginas', () => { assert.ok(Object.keys(PAGINAS).length >= 15, Object.keys(PAGINAS).join()); });
  it('no menu ficam só os sítios de todos os dias, e o Mapa não é um deles', () => {
    assert.deepEqual(correrMenu({ pag: 'Hoje' }).menu, ['Hoje', 'Código', 'Trabalho', 'Publicar', 'Todas as páginas']);
  });
  it('noutra página, vê-se essa, e não a lista inteira', () => {
    assert.deepEqual(correrMenu({ pag: 'Mapa' }).menu, ['Hoje', 'Código', 'Trabalho', 'Publicar', 'Todas as páginas', 'Mapa']);
  });
  it('aberto, tem todas as páginas, cada uma uma só vez', () => {
    const { menu } = correrMenu({ pag: 'Hoje' }, { nova_paginas2: '1' });
    assert.deepEqual(menu.filter((x) => x !== 'Todas as páginas').sort(), Object.keys(PAGINAS).sort());
  });
  it('no telemóvel, «Mais» mostra logo todas', () => {
    const { menu } = correrMenu({ pag: 'Hoje', menuAberto: true });
    assert.ok(menu.includes('Mapa') && menu.includes('Requisitos'));
  });
  it('a barra do telemóvel tem os mesmos sítios, com «Pedir» ao meio', () => {
    assert.deepEqual(correrMenu({ pag: 'Hoje' }).barra, ['Hoje', 'Trabalho', 'Pedir', 'Publicar', 'Mais']);
  });
  it('o Mapa está em «Investigar», e chega-se lá do desenho, dos requisitos e de Hoje', () => {
    assert.equal(PAGINAS.Mapa.g, 'Investigar');
    for (const f of ['desenho.js', 'lista-req.js', 'hoje.js']) assert.match(ler(f), /investigar\(/, f);
  });
  it('o cimo da página não volta a ter o princípio e a fonte: estão no fim', () => {
    assert.doesNotMatch(app, /linhaPrincipio/);
    assert.match(app, /rodape\(/);
  });
});
