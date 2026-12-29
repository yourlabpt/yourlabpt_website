/** One sentence per page, read by people on the page and by the AI in every request and every task. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../public/nova/principios');
const { PAGINAS } = require('../lib/nova-pagina');
const nova = require('../lib/nova');
const { PACKS } = require('../lib/prompt-packs');

describe('os princípios', () => {
  it('há um por cada página, com o que a IA faz e como se vê que foi cumprido', () => {
    for (const nome of Object.keys(PAGINAS)) for (const k of ['frase', 'porque', 'ia', 'prova']) assert.ok(P.PAGINAS[nome]?.[k], `${nome}: ${k}`);
    assert.ok(P.PAGINAS.Proposta.ia);
  });
  it('a IA recebe só os das páginas do pedido, e nada quando não há nenhuma', () => {
    const t = P.paraIA(['Plano', 'Plano', 'Outra']);
    assert.ok(t.includes(P.PAGINAS.Plano.frase) && !t.includes(P.PAGINAS.Canvas.frase));
    assert.equal(t.split(P.PAGINAS.Plano.frase).length, 2);
    assert.equal(P.paraIA([]), '');
  });
  it('vão com cada tarefa de código, mesmo sem desenho nenhum', () => {
    const p = { id: 'p1', name: 'Agenda', requirements: [], workItems: [{ id: 't1', title: 'Marcar', status: 'planned' }] };
    const d = nova.desenhoDaTarefa(p, 't1');
    assert.ok(JSON.stringify(d.principios).includes(P.PAGINAS.Trabalho.frase));
  });
});

describe('o que se aprende', () => {
  const projecto = () => ({ id: 'p1', name: 'Agenda', requirements: [], workItems: [] });
  const pessoa = (p, op, args) => nova.aplicar(p, { op, args }, { nome: 'Ana', quemId: 'u1' });
  it('escreve-se numa frase, uma só vez, e a página Observar leva-a à IA', () => {
    const p = projecto();
    pessoa(p, 'licao_guardar', { texto: 'Mostrar antes de sexta' });
    assert.throws(() => pessoa(p, 'licao_guardar', { texto: 'mostrar antes de sexta' }), /já está/);
    assert.throws(() => pessoa(p, 'licao_guardar', { texto: ' ' }), /Escreva/);
    assert.ok(JSON.stringify(require('../lib/nova-pagina').pagina(p, 'Observar')).includes('Mostrar antes de sexta'));
    pessoa(p, 'licao_apagar', { id: nova.ler(p).licoes[0].id });
    assert.equal(nova.ler(p).licoes.length, 0);
  });
  it('a ordem das tarefas da semana fica como a pessoa a pôs', () => {
    const p = projecto();
    pessoa(p, 'ciclo_criar', { meta: 'Marcar sozinha' });
    const { id } = nova.ler(p).ciclos[0];
    pessoa(p, 'ciclo_editar', { id, tarefas: ['b', 'a'], ordem: true });
    assert.deepEqual([nova.ler(p).ciclos[0].tarefas, nova.ler(p).ciclos[0].ordem], [['b', 'a'], true]);
  });
  it('uma correcção que se repete volta como sugestão de regra', () => {
    const r = PACKS.trabalhar_pagina.validate({ entendi: 'x', tipo: 'resposta', texto: 'y', resposta: 'y', aprender: 'Usar sempre o nome do cliente' }, { input: { pagina: 'Hoje', texto: 'z', alvos: [] } }).result;
    assert.equal(r.aprender, 'Usar sempre o nome do cliente');
  });
});
