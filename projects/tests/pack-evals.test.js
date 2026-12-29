/** The exams of the AI's methods: the checks tell a good answer from a bad one, hidden cases stay hidden, and only a person puts a version in use. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const packs = require('../lib/prompt-packs');
const exames = require('../lib/pack-evals');
const registry = require('../lib/prompt-registry');
const aiCases = require('../lib/ai-cases');
const nova = require('../lib/nova');

const pasta = () => fs.mkdtempSync(path.join(os.tmpdir(), 'exame-'));
const todos = () => exames.comExame().flatMap((id) => exames.casosDaCasa(id));

test('every case can be asked, its good answer passes and its bad one does not', () => {
  assert.ok(todos().length >= 30, `${todos().length}`);
  for (const c of todos()) {
    const pack = packs.PACKS[c.packId];
    assert.equal(pack.inputError({ input: c.input }), '', `${c.packId}/${c.id}`);
    assert.deepEqual(exames.verificar(c, pack.validate(c.boa, { input: c.input })), [], `a boa de ${c.packId}/${c.id}`);
    assert.notDeepEqual(exames.verificar(c, pack.validate(c.ma, { input: c.input })), [], `a má de ${c.packId}/${c.id}`);
  }
});

test('every exam keeps some cases hidden', () => {
  for (const id of exames.comExame()) {
    const l = exames.casosDaCasa(id);
    assert.ok(l.some((c) => c.guardado) && l.some((c) => !c.guardado), id);
    assert.equal(new Set(l.map((c) => c.id)).size, l.length, id);
  }
});

test('the prompt of a case carries the method on trial, the rules first and the format last', () => {
  const c = exames.casosDaCasa('desenhar')[0];
  const t = packs.buildInstructions('desenhar', { project: c.project, snapshot: null, input: c.input }, 'MÉTODO À EXPERIÊNCIA, com texto que chegue.');
  assert.ok(t.startsWith('MÉTODO À EXPERIÊNCIA'));
  assert.ok(t.indexOf('Cada hora é só de uma pessoa') > 0 && t.indexOf('Cada hora é só de uma pessoa') < t.indexOf('Responda APENAS'));
  assert.match(t, /Adiado de propósito, não decida: Pagar no momento de marcar/);
});

/** A model that answers well only when the method has the sentence it was missing. */
function modelo(chave, metodoNovo) {
  const vistos = [];
  const complete = async ({ prompt }) => {
    vistos.push(prompt);
    if (prompt.includes('<<<MÉTODO')) return { text: JSON.stringify({ linhas: metodoNovo.split('\n'), mudou: 'Deixa de inventar números.' }), costUsd: 0.001, model: 'm' };
    if (prompt.includes('Critério:')) return { text: '{"cumpre":true,"porque":""}', costUsd: 0.0001, model: 'm' };
    const c = todos().find((x) => prompt.includes(packs.PACKS[x.packId].change({ input: x.input })));
    return { text: JSON.stringify(prompt.startsWith(chave) || !['receitas-sem-numero', 'modelo-custos'].includes(c.id) ? c.boa : c.ma), costUsd: 0.001, model: 'm' };
  };
  return { complete, vistos };
}

test('one turn of the loop: exam, a new method from what failed, the same exam, and a person decides', async () => {
  const dataDir = pasta();
  const novo = `Regra nova.\n${require('../lib/skills').readBody('_packs/canvas-ajuda')}`;
  const { complete, vistos } = modelo('Regra nova.', novo);
  const { avaliar, melhorar } = exames.criarExames({ dataDir, complete });
  const antes = await avaliar('canvas_ajuda');
  assert.deepEqual([antes.version, antes.passou, antes.total, antes.guardado], ['base', 4, 6, { passou: 1, total: 2 }]);
  const r = await melhorar('canvas_ajuda', 'u1');
  assert.deepEqual([r.version, r.depois.passou, r.depois.guardado.passou, r.mudou], ['v1', 6, 2, 'Deixa de inventar números.']);
  const pedido = vistos.find((p) => p.includes('<<<MÉTODO'));
  assert.match(pedido, /Não inventa quanto alguém paga/);
  assert.doesNotMatch(pedido, /AWS|os custos não trazem valores/, 'a hidden case is never shown to the one who writes');
  const reg = await registry.read(dataDir);
  assert.equal(reg.packs.canvas_ajuda.active, 'base', 'nothing goes into use by itself');
  assert.equal(reg.packs.canvas_ajuda.versions[0].byAi, true);
  assert.deepEqual(Object.keys(reg.evals.canvas_ajuda), ['base', 'v1']);
  await registry.activate(dataDir, 'canvas_ajuda', 'v1');
  await assert.rejects(melhorar('canvas_ajuda'), /Todos os casos passam/);
});

test('a method that copies a case, shrinks or grows too much is refused', () => {
  const pack = packs.PACKS.melhorar_metodo;
  const metodo = 'Regra um. '.repeat(60);
  const frase = 'Na última semana, quantas chamadas devolveu depois de fechar a porta do salão';
  const input = { metodo, falhas: [{ nome: 'x', pedido: frase, resposta: 'y', falhou: ['z'] }] };
  const mau = (texto) => pack.validate({ linhas: [texto] }, { input }).result.mau;
  assert.match(mau(`${metodo} ${frase}.`), /copiou/);
  assert.match(mau('curto'), /cortado/);
  assert.match(mau('a b. '.repeat(3000)), /cresceu/);
  assert.match(mau(metodo), /igual/);
  assert.equal(mau(`${metodo} Mais uma regra geral.`), '');
  assert.doesNotMatch(packs.buildInstructions('melhorar_metodo', { input }), /O projecto \(para pensar com ele/, 'no project goes with it');
});

test('what a person corrects becomes a case only when a person says so', async () => {
  const dataDir = pasta();
  const c = exames.casosDaCasa('canvas_ajuda')[0];
  const run = packs.createPackRunner({ dataDir, remember: aiCases.remember, complete: async () => ({ text: JSON.stringify(c.ma), model: 'm' }) });
  const { runId } = await run('canvas_ajuda', { projectId: 'p1', project: c.project, input: c.input });
  assert.equal(await aiCases.learn(dataDir, runId, {}), null, 'a plain no teaches nothing');
  const novo = await aiCases.learn(dataDir, runId, { motivo: 'Inventou um preço.' }, 'u1');
  assert.equal((await exames.casosDe(dataDir, 'canvas_ajuda')).length, 6, 'it waits');
  await aiCases.decide(dataDir, novo.id, { estado: 'caso' });
  const casos = await exames.casosDe(dataDir, 'canvas_ajuda');
  assert.equal(casos.length, 7);
  const prompts = [];
  await exames.examinar({ packId: 'canvas_ajuda', metodo: 'OUTRO MÉTODO.', casos: [casos[6]], dataDir, complete: async ({ prompt }) => { prompts.push(prompt); return { text: JSON.stringify(prompt.includes('Critério') ? { cumpre: true } : c.boa) }; } });
  assert.ok(prompts[0].startsWith('OUTRO MÉTODO.') && prompts[0].includes('Quanto paga hoje para resolver isto?'), 'the same request, with another method');
  assert.match(prompts[1], /Inventou um preço/);
  assert.equal('rest' in aiCases.view(novo), false);
  await assert.rejects(aiCases.decide(dataDir, 'cas_x', { estado: 'caso' }), /não encontrado/);
  // A key pasted by mistake is never written down.
  aiCases.remember('run_x', { packId: 'explicar', input: {}, rest: `token: "${'a1'.repeat(12)}"`, result: {} });
  assert.equal(await aiCases.learn(dataDir, 'run_x', { motivo: 'x' }), null);
});

test('the files that keep clients\' words are out of git', () => {
  const ignora = fs.readFileSync(path.join(__dirname, '..', '..', '.gitignore'), 'utf8');
  for (const f of [aiCases.FILE_NAME, registry.FILE_NAME]) assert.ok(ignora.includes(`projects/data/${f}`), f);
});

test('a first drawing holds together before anybody sees it, and goes on the board in one go', async () => {
  const pack = packs.PACKS.desenhar;
  const c = exames.casosDaCasa('desenhar').find((x) => x.id === 'oficina-continua');
  const { result } = pack.validate(c.boa, { input: c.input });
  assert.deepEqual(result.porAcertar, []);
  const maus = pack.validate(c.ma, { input: c.input }).result.porAcertar.join('\n');
  assert.match(maus, /tradutor/);
  // Names already drawn, unknown ids and a person with a role do not get through.
  const r = pack.validate({ blocos: [{ chave: 'z', nome: 'Reparações', frase: 'x', tipo: 'aplicacao', papel: 'regra', porque: 'x' }, { chave: 'p', nome: 'Vizinho', frase: 'pergunta', tipo: 'pessoa', papel: 'regra', porque: 'x' }], ligacoes: [{ de: 'p', para: 'z' }, { de: 'p', para: 'inventado' }] }, { input: c.input }).result;
  assert.deepEqual([r.blocos.map((b) => [b.nome, b.papel]), r.ligacoes.map((l) => l.para)], [[['Vizinho', '']], ['b1']]);
  const project = c.project;
  nova.aplicar(project, { op: 'blocos_importar', args: { blocos: result.blocos.map((b) => ({ ...b, id: b.chave, pai: '' })), ligacoes: result.ligacoes } }, { nome: 'Ana' });
  const n = nova.ler(project);
  assert.deepEqual([n.blocos.length, n.ligacoes.length, n.blocos.find((b) => b.nome === 'Página da reparação').papel], [4, 3, 'tradutor']);
  // Two rounds at most: the first answer is wrong, the second is right.
  let vez = 0;
  const run = packs.createPackRunner({ dataDir: pasta(), complete: async ({ prompt }) => { vez += 1; if (vez === 2) assert.match(prompt, /O desenho ainda não está certo:/); return { text: JSON.stringify(vez === 1 ? c.ma : c.boa) }; } });
  const feito = await run('desenhar', { project, input: c.input });
  assert.deepEqual([vez, feito.result.repaired, feito.result.porAcertar], [2, true, []]);
});
