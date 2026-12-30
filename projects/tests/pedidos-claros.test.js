/** Requirements anybody understands, and a request that is mapped, shown whole, and only then sent. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const F = require('../public/nova/frase-clara');
const Texto = require('../public/nova/pedido-texto');
const pedido = require('../lib/nova-pedido');
const fitness = require('../lib/fitness');
const openspec = require('../lib/openspec-format');
const packs = require('../lib/prompt-packs');
const skills = require('../lib/yourlab-skills');
const { projectos, casosDaCasa } = require('../lib/pack-evals');

const salao = () => projectos().salao_inteiro;
const FICHEIRO = 'openspec/specs/marcacoes/spec.md';
const spec = (...reqs) => `# Marcações Specification\n\n## Requirements\n${reqs.map(([id, titulo, frase, resto = '']) => `\n### Requirement: ${titulo}\n<!-- yourlab: id=${id}; type=functional -->\n\n${frase}\n${resto}`).join('')}`;

test('code in a sentence is seen, and everyday writing is not taken for code', () => {
  for (const t of ['Concluir o perfil (POST …/perfil/concluir)', 'cria um registo (agenda.criar)', 'guarda em `motivo`', 'áudio → texto', 'muda negocio_local', 'chama vozMotor', 'corre derivar()', 'lê config.json', 'executa agenda.cancelar.', 'abre /api/admin/login']) assert.ok(F.codigoEm(t).length, t);
  for (const t of ['A dona recebe um aviso e/ou um email, 24/7.', 'Vê em www.loja.pt ou loja.pt.', 'Vê em loja.pt, no iPhone ou no macOS.', 'Escreve para ana.silva@loja.pt. Depois espera.', 'Marca às 13.30 e paga 3.500,00 €.', 'Abre https://loja.pt/ajuda', 'Pelo WhatsApp, a 10 €/mês', 'O sr. Silva marca. A dona vê.', 'até 30/12/2026']) assert.deepEqual(F.codigoEm(t), [], t);
});

test('what is hard to read is said in plain words, once each, and a good sentence is left alone', () => {
  assert.deepEqual(F.problemas('O sistema SHALL avisar a dona quando uma cliente desmarca.'), []);
  const ids = (t, o) => F.problemas(t, o).map((p) => p.id);
  assert.deepEqual(ids('O sistema SHALL abrir rapidamente a lista.'), ['vaga']);
  assert.deepEqual(ids('O sistema SHALL abrir rapidamente a lista.', { medida: 'em 2 segundos' }), []);
  assert.deepEqual(ids('O sistema SHALL abrir rapidamente a lista, em 2 segundos.'), []);
  assert.deepEqual(ids('O sistema SHALL guardar o token da API.'), ['termo']);
  assert.deepEqual(ids(`O sistema SHALL ${'avisar a dona e '.repeat(9)}acabar.`), ['comprida']);
});

test('brackets with code go to their own line, the promise stays, and code inside the sentence is not hidden', () => {
  const x = F.arrumar({ title: 'Concluir o perfil', shall: 'A Digitu deve deixar o Dono «Concluir o perfil» (POST …/perfil/concluir): preenche o que faltar (se houver).', code: 'src/perfil', scenarios: [{ title: 'a', when: 'carrega em concluir (perfil.concluir)', then: 'vê o perfil' }] });
  assert.equal(x.requisito.shall, 'A Digitu deve deixar o Dono «Concluir o perfil»: preenche o que faltar (se houver).');
  assert.equal(x.requisito.code, 'src/perfil; POST …/perfil/concluir; perfil.concluir');
  assert.equal(x.requisito.scenarios[0].when, 'carrega em concluir');
  assert.deepEqual([x.mudou, x.resta], [true, false]);
  assert.deepEqual([F.arrumar({ shall: 'mudar a sessão: POST /api/admin/login' })].map((y) => [y.mudou, y.resta]), [[false, true]]);
});

test('the line «Código» is kept by the file, and is not part of the sentence', () => {
  const md = spec(['FR-01', 'Cancelar', 'O sistema SHALL pedir o motivo.', '\n_Porque:_ para aprender.\n\n_Código:_ agenda.cancelar, POST /x\n']);
  const [r] = openspec.parseSpec(md).requirements;
  assert.deepEqual([r.shall, r.rationale, r.code], ['O sistema SHALL pedir o motivo.', 'para aprender.', 'agenda.cancelar, POST /x']);
  const outra = openspec.parseSpec(openspec.serializeSpec(openspec.parseSpec(md))).requirements[0];
  assert.deepEqual([outra.shall, outra.code], [r.shall, r.code]);
  assert.equal('code' in openspec.parseSpec(spec(['FR-01', 'A', 'O sistema SHALL x.'])).requirements[0], false);
});

test('an AI cannot deliver a new requirement with code in it; the old ones do not block', async () => {
  const velho = ['FR-01', 'Entrar', 'O sistema SHALL chamar POST /login.'];
  const ver = async (depois, antes) => (await fitness.checkChange({ files: [{ path: FICHEIRO, content: depois }], before: new Map([[FICHEIRO, antes]]) })).results.filter((r) => r.id === 'plain').map((r) => r.level);
  assert.deepEqual(await ver(spec(velho, ['FR-02', 'Sair', 'O sistema SHALL deixar a dona sair.']), spec(velho)), []);
  assert.deepEqual(await ver(spec(velho, ['FR-02', 'Sair', 'O sistema SHALL chamar POST /logout.']), spec(velho)), ['error']);
  assert.deepEqual(await ver(spec(['FR-01', 'Entrar', 'O sistema SHALL chamar POST /entrar.']), spec(velho)), ['error'], 'touched, so it is fixed');
  assert.deepEqual(await ver(spec(['FR-01', 'Entrar', 'O sistema SHALL deixar a dona entrar.', '\n_Código:_ POST /login\n']), spec(velho)), []);
  assert.deepEqual(await ver(spec(['FR-02', 'Abrir', 'O sistema SHALL abrir rapidamente a lista.']), ''), ['warning'], 'what is only vague is for a person');
});

test('requirements read from code come out in plain words, or go back once', () => {
  const pack = packs.PACKS.artefacts_from_code;
  const validar = (shall) => pack.validate({ capability: 'agenda', requirements: [{ title: 'Cancelar', type: 'functional', shall, code: 'src/agenda' }] }, { input: { area: 'src/agenda' } }).result;
  const bom = validar('O sistema SHALL deixar a dona cancelar (agenda.cancelar).');
  assert.equal(pack.recheck(bom), '');
  assert.match(bom.spec, /deixar a dona cancelar\.\n\n_Código:_ src\/agenda; agenda\.cancelar/);
  assert.match(pack.recheck(validar('O sistema SHALL executar agenda.cancelar.')), /Cancelar.*Tem código/);
});

test('a sentence finds what the project says about it, field by field', () => {
  const l = pedido.ligaveis(salao(), { texto: 'Quero que a dona saiba logo quando uma cliente desmarca' });
  assert.deepEqual([...new Set(l.itens.map((x) => x.campo))], Texto.CAMPOS.map((c) => c.id), 'every field has something in a project that is written');
  assert.equal(new Set(l.itens.map((x) => x.id)).size, l.itens.length);
  assert.ok(pedido.sugeridas(l).some((x) => x.nome === 'Desmarcar até à véspera'), 'it works without an AI');
  assert.ok(!pedido.sugeridas(l).some((x) => /fotografias/.test(x.nome)));
  assert.deepEqual(pedido.ligaveis({}, { texto: 'x' }).itens, []);
  // Past what fits, it is counted. A key never goes.
  const p = salao();
  p.workspace.snapshot.requirements[0].requirements.push(...Array.from({ length: 40 }, (_, i) => ({ id: `X-${i}`, title: `Coisa ${i}`, type: 'functional' })));
  p.nova.regras.push({ id: 'r', texto: `token: "${'a1'.repeat(12)}"` });
  const muitos = pedido.ligaveis(p, { texto: 'desmarcar' });
  assert.equal(muitos.fora.requisito, 14);
  assert.match(pedido.emTexto(muitos), /e mais 14/);
  assert.doesNotMatch(pedido.emTexto(muitos), /a1a1a1/);
});

test('the AI picks from a closed list: what it makes up, or cannot justify, is thrown away', () => {
  const c = casosDaCasa('preparar_pedido').find((x) => x.id === 'liga-ao-que-importa');
  const { itens } = c.input.ligaveis;
  const r = pedido.escolhidas([{ id: itens[0].id, porque: 'x' }, { id: itens[0].id, porque: 'outra vez' }, { id: 'Z9', porque: 'x' }, { id: itens[1].id, porque: '' }], itens);
  assert.deepEqual([r.liga.map((x) => x.nome), r.fora], [[itens[0].nome], 3]);
  const prompt = packs.buildInstructions('preparar_pedido', { project: c.project, snapshot: null, input: c.input });
  assert.ok(prompt.includes('O que se pode ligar ao pedido') && prompt.includes(`${itens[0].id} | ${itens[0].nome}`));
});

test('the request is one text: the person’s words first, then what makes it done, then the project by fields', () => {
  const t = Texto.montar({ texto: 'Quero que a dona saiba quando alguém desmarca', quando: ['A dona recebe um aviso.'], naoMuda: ['A hora fica livre.'], onde: ['Marcações (src/agenda)'], adivinhei: ['Só a dona recebe.'], liga: [
    { campo: 'codigo', nome: 'Marcações', texto: 'código em src/agenda', porque: 'É aqui.' }, { campo: 'razao', nome: 'Para que serve', texto: 'A dona não pára.', porque: '' }] });
  assert.ok(t.startsWith('Quero que a dona saiba quando alguém desmarca\n\nPronto quando:\n- A dona recebe um aviso.\n\n'));
  assert.ok(t.indexOf('Porque se faz:') < t.indexOf('Partes e código:'), 'why comes before where');
  assert.match(t, /- Marcações: código em src\/agenda\. Porque interessa: É aqui\./);
  assert.match(t, /- Para que serve: A dona não pára\.\n/);
  assert.match(t, /Ninguém confirmou, foi assumido[^\n]*\n- Só a dona recebe\./);
  assert.doesNotMatch(Texto.montar({ texto: 'Só isto' }), /O que o projecto já diz|Pronto quando/);
  // The project's words do not change what the task is about.
  assert.doesNotMatch(Texto.soPedido(t), /Porque se faz/);
  assert.deepEqual(skills.forTask({ title: 'Avisar', description: Texto.soPedido(t) }), ['yourlab-build']);
});

test('the skills say the same as the platform', () => {
  assert.match(skills.readSkill('yourlab-spec').skill, /_Código:_/);
  assert.match(skills.guideText(), /_Código:_/);
  const { skill, format } = skills.readSkill('yourlab-request');
  assert.match(skill, /No code, no file, no branch before their yes/);
  for (const c of Texto.CAMPOS) assert.ok(skill.includes(c.nome) && format.includes(c.nome), c.nome);
  // What the skill gives as a good requirement passes the check it speaks of.
  const bom = openspec.parseSpec(`## Requirements\n${skills.readSkill('yourlab-spec').skill.split('```markdown')[1].split('```')[0]}`).requirements[0];
  assert.deepEqual([F.doRequisito(bom), bom.code], [[], 'agenda.cancelar, POST /marcacoes/:id/cancelar']);
});

test('the page shows the whole request before the button that sends it', () => {
  const guiado = fs.readFileSync(path.join(__dirname, '..', 'public', 'nova', 'guiado.js'), 'utf8');
  assert.match(guiado, /texto: textoDoPedido\(p\) \}\)/, 'what is kept is what was read');
  const cartao = guiado.slice(guiado.indexOf('function cartaoEnviar'), guiado.indexOf('/** O que um pedido costuma dizer'));
  assert.ok(cartao.indexOf('pedido-inteiro') < cartao.indexOf("bt(t.botao, enviar, 'p')"));
  assert.equal(guiado.split("bt(t.botao, enviar, 'p')").length, 2, 'one button sends');
});
