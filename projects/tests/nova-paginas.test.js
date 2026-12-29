/**
 * What the pages rest on: a screen keeps its notes and who understood it, a review keeps what a
 * person tried on one version, the AI can only touch what the page lists, and a promise is only
 * met with a number.
 */
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs').promises;
const os = require('node:os');
const path = require('node:path');
const nova = require('../lib/nova');
const { pagina, PAGINAS } = require('../lib/nova-pagina');
const { PACKS } = require('../lib/prompt-packs');
const { medir, grandeza } = require('../public/nova/promessas');
const resume = require('../lib/project-resume');
const mockups = require('../lib/mockup-sessions');
const { createSqliteStore } = require('../lib/sqlite-store');

const agora = '2026-12-23T10:00:00.000Z';
const projecto = (over = {}) => ({ id: 'prj_1', name: 'Loja', projectType: 'interno', ...over });
const pessoa = (p, op, args = {}) => nova.aplicar(p, { op, args }, { nome: 'Ana', quemId: 'u1', agora });
const chave = (p, op, args = {}) => nova.aplicar(p, { op, args }, { nome: 'Ana', quemId: '', agora });

describe('ecrãs', () => {
  it('guarda o comentário, e a versão nova trata os que estavam abertos', () => {
    const p = projecto();
    pessoa(p, 'ecra_comentar', { id: 'mk1', parte: 'Botão', texto: 'Quero ver com quem é' });
    pessoa(p, 'ecra_tratadas', { id: 'mk1' });
    const [nota] = nova.ler(p).ecras.mk1.notas;
    assert.deepEqual([nota.parte, nota.texto, nota.quem, nota.tratada], ['Botão', 'Quero ver com quem é', 'Ana', true]);
  });
  it('quem não percebeu diz onde parou, e isso fica por tratar', () => {
    const p = projecto();
    assert.throws(() => pessoa(p, 'ecra_percebeu', { id: 'mk1', sim: 'nao' }), /onde a pessoa parou/);
    pessoa(p, 'ecra_percebeu', { id: 'mk1', sim: 'nao', quem: 'Rita', nota: 'Não viu o botão' });
    const e = nova.ler(p).ecras.mk1;
    assert.equal(e.prova.sim, false);
    assert.equal(e.notas[0].tratada, false);
  });
  it('uma chave de acesso não diz que uma pessoa percebeu, nem que experimentou', () => {
    assert.throws(() => chave(projecto(), 'ecra_percebeu', { id: 'mk1', sim: 'sim' }), /Só uma pessoa/);
    assert.throws(() => chave(projecto(), 'vistoria_guardar', { tarefa: 't1', versao: 'a' }), /Só uma pessoa/);
  });
  it('só liga a uma jornada que existe', () => {
    assert.throws(() => pessoa(projecto(), 'ecra_ligar', { id: 'mk1', jornada: 'j9' }), /Jornada/);
  });
  it('um ecrã aprovado nunca escreve por cima de outro ficheiro', async () => {
    const ha = (...l) => async (f) => l.includes(f);
    const onde = (s, ...l) => mockups.approvedFile(s, 'yourlab/mockup/index.html', ha(...l));
    const s = { id: 'MK_1', title: 'Escolher a hora' };
    assert.equal(await onde(s), 'yourlab/mockup/index.html');
    assert.equal(await onde(s, 'yourlab/mockup/index.html'), 'yourlab/mockup/escolher-a-hora.html');
    assert.equal(await onde(s, 'yourlab/mockup/index.html', 'yourlab/mockup/escolher-a-hora.html'), 'yourlab/mockup/escolher-a-hora-2.html');
    assert.equal(await onde({ ...s, title: '' }, 'yourlab/mockup/index.html'), 'yourlab/mockup/mk-1.html');
    assert.equal(await onde({ ...s, approvedPath: 'yourlab/mockup/a.html' }, 'yourlab/mockup/a.html'), 'yourlab/mockup/a.html');
  });
});

describe('rever', () => {
  it('guarda o que se viu, com a versão em que se viu, e outra versão começa do zero', () => {
    const p = projecto();
    pessoa(p, 'vistoria_guardar', { tarefa: 't1', versao: 'aaa', casos: ['marca', 'marca', ''], regras: ['uma por hora'] });
    assert.deepEqual([nova.ler(p).vistorias.t1.casos, nova.ler(p).vistorias.t1.por], [['marca'], 'Ana']);
    pessoa(p, 'vistoria_guardar', { tarefa: 't1', versao: 'bbb', casos: [] });
    assert.deepEqual([nova.ler(p).vistorias.t1.versao, nova.ler(p).vistorias.t1.regras], ['bbb', []]);
  });
});

describe('trabalhar com a IA numa página', () => {
  it('todas as páginas se lêem num projecto vazio, e o desenho não tem onde escrever', () => {
    for (const nome of Object.keys(PAGINAS)) assert.ok(Array.isArray(pagina(projecto(), nome).alvos), nome);
    assert.deepEqual(pagina(projecto(), 'Desenho').alvos, []);
    assert.throws(() => pagina(projecto(), 'Outra'), /não tem esta ajuda/);
  });
  it('um requisito que vive no repositório não é alvo: muda-se lá', () => {
    const p = projecto({ requirements: [{ id: 'r1', title: 'Marcar', type: 'functional' }, { id: 'r2', title: 'Pagar', type: 'functional', source: 'openspec' }] });
    const ids = pagina(p, 'Requisitos').alvos.map((a) => a.id);
    assert.ok(ids.includes('requisito:r1'));
    assert.ok(!ids.includes('requisito:r2'));
  });
  it('um texto colado chega inteiro à IA, e um que não cabe diz-se em vez de se cortar', () => {
    const { montar } = require('../lib/nova-ia');
    const longo = `${'Uma linha colada de uma conversa.\n'.repeat(300)}o fim`;
    const { pack, input } = montar(projecto(), { pedido: 'pagina', pagina: 'Plano', texto: longo });
    assert.equal(input.texto, longo);
    assert.match(PACKS[pack].change({ input }), /o fim$/);
    assert.ok(PACKS[pack].changeMax > 12000 && PACKS.preparar_pedido.changeMax > 12000);
    assert.throws(() => montar(projecto(), { pedido: 'pagina', pagina: 'Plano', texto: 'a'.repeat(12001) }), /cabem 12000/);
  });
  it('só passa uma proposta para um alvo da lista, com o texto de agora que está guardado', () => {
    const input = { pagina: 'Plano', texto: 'muda a meta', alvos: [{ id: 'ciclo:meta', nome: 'A meta', agora: 'Marcar sozinha' }] };
    const ver = (a) => PACKS.trabalhar_pagina.validate({ entendi: 'x', ...a }, { input }).result;
    const boa = ver({ tipo: 'proposta', alvo: 'ciclo:meta', depois: 'Marcar e receber aviso', agora: 'inventado' });
    assert.deepEqual([boa.tipo, boa.agora], ['proposta', 'Marcar sozinha']);
    assert.equal(ver({ tipo: 'proposta', alvo: 'regra:nova', depois: 'Outra coisa' }).tipo, 'resposta');
    assert.equal(ver({ tipo: 'proposta', alvo: 'ciclo:meta', depois: 'Marcar sozinha' }).tipo, 'resposta');
  });
});

describe('promessas', () => {
  const rapida = { title: 'Responder em menos de 1 segundo' };
  const aberta = { title: 'Ter a agenda aberta 99% do tempo' };
  it('percebe que número responde a cada uma', () => {
    assert.deepEqual(grandeza(rapida), { que: 'demoraMs', limite: 1000 });
    assert.deepEqual(grandeza(aberta), { que: 'noAr', limite: 99 });
    assert.equal(grandeza({ title: 'Ser fácil de usar' }), null);
  });
  it('sem números não cumpre nem falha', () => {
    assert.equal(medir(rapida, []).estado, 'sem');
    assert.equal(medir(rapida, [], { ligado: true }).estado, 'medir');
    assert.equal(medir(aberta, [{ ambiente: 'producao', codigo: 200, em: agora }], { ligado: true, agora: Date.parse(agora) }).estado, 'medir');
  });
  it('com números, diz a verdade, e o ambiente de teste não conta', () => {
    assert.equal(medir(rapida, [{ ambiente: 'producao', demoraMs: 400, em: agora }]).estado, 'cumpre');
    assert.equal(medir(rapida, [{ ambiente: 'producao', demoraMs: 1800, em: agora }]).estado, 'falha');
    assert.equal(medir(rapida, [{ ambiente: 'teste', demoraMs: 400, em: agora }]).estado, 'sem');
    const dez = Array.from({ length: 10 }, (_, i) => ({ ambiente: 'producao', codigo: i ? 200 : 502, em: agora }));
    assert.equal(medir(aberta, dez, { ligado: true, agora: Date.parse(agora) }).estado, 'falha');
  });
});

describe('o que espera, em todos os projectos', () => {
  const tarefa = (id, status) => ({ id, title: id, status, executorMode: 'agent' });
  it('conta cada coisa uma vez, e o que se deixou para amanhã não conta hoje', () => {
    const p = projecto({ workItems: [tarefa('a', 'waiting_review'), tarefa('b', 'waiting_review'), tarefa('c', 'waiting_input'), tarefa('d', 'failed')] });
    assert.deepEqual(['rever', 'responder', 'paradas'].map((k) => resume.summarizeProject(p).esperam[k]), [2, 1, 1]);
    p.nova = { adiamentos: { 'e:a': '2999-01-01' } };
    assert.equal(resume.summarizeProject(p).esperam.rever, 1);
  });
  it('um projecto vazio não pede respostas: falta começar', () => {
    const r = resume.summarizeProject(projecto());
    assert.equal(r.comecado, false);
    assert.equal(Object.values(r.esperam).reduce((s, x) => s + x, 0), 0);
  });
});

describe('histórico de um projecto', () => {
  let dir;
  before(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'yl-hist-')); });
  after(() => fs.rm(dir, { recursive: true, force: true }));
  it('lê o do projecto, mesmo quando os outros mexeram muito depois', () => {
    const store = createSqliteStore({ dataDir: dir });
    const acto = (id, projectId, at) => store.appendActivity({ id, at, actorUserId: 'u1', projectId, action: 'x', details: {} });
    acto('a1', 'p1', '2026-01-01T00:00:00.000Z');
    for (let i = 0; i < 20; i += 1) acto(`b${i}`, 'p2', '2026-02-01T00:00:00.000Z');
    assert.deepEqual(store.getActivity(5, 'p1').map((a) => a.id), ['a1']);
    assert.equal(store.getActivity(5).length, 5);
    store.close?.();
  });
});
