/**
 * What a real project (Digitu, 29-12-2026) found wrong in daily use, one test each: a comparison that never ran
 * because two files used the same name, example phases that came back, history lines with no name, a version that
 * could not be recorded truthfully, and questions passed twice.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const nova = require('../lib/nova');
const codeMap = require('../lib/code-map');
const cadernos = require('../lib/nova-caderno');
const proposal = require('../lib/proposal-generator');
const workspaceIo = require('../lib/workspace-io');

const PUBLICO = path.join(__dirname, '..', 'public');
const agora = '2026-12-29T21:00:00.000Z';
const projecto = (over = {}) => ({ id: 'prj_1', name: 'Loja', projectType: 'interno', requirements: [], clarificationQuestions: [], ...over });
const pessoa = (p, op, args = {}) => nova.aplicar(p, { op, args }, { nome: 'Ana', quemId: 'u1', agora, project: p });
const chave = (p, op, args = {}) => nova.aplicar(p, { op, args }, { nome: 'Ana', quemId: '', agora, project: p });

test('no two page scripts declare the same global name: the last one would replace the other in silence', () => {
  const html = fs.readFileSync(path.join(PUBLICO, 'nova/index.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="\/projects\/static\/([^"?]+)/g)].map((m) => m[1]);
  assert.ok(scripts.length > 40);
  const de = new Map();
  const repetidos = [];
  for (const s of scripts) {
    for (const [, nome] of fs.readFileSync(path.join(PUBLICO, s), 'utf8').matchAll(/^(?:async\s+)?(?:function\*?|const|let|var|class)\s+([\w$]+)/gm)) {
      if (de.has(nome) && de.get(nome) !== s) repetidos.push(`${nome}: ${de.get(nome)} e ${s}`);
      de.set(nome, s);
    }
  }
  assert.deepEqual(repetidos, []);
});

test('phases taken out on purpose do not come back; a project that never had a list gets the example', () => {
  assert.deepEqual(proposal.stripBudgetFromProject({ phases: [] }).phases, []);
  assert.equal(proposal.stripBudgetFromProject({}).phases.length, 3);
});

test('the example phases are told apart from a real plan', () => {
  const ver = (phases) => nova.paraQuemVe(projecto({ phases }), { id: 'u1', role: 'super_admin' }).fasesDeModelo;
  assert.equal(ver(proposal.defaultPlanPhases()), true);
  assert.equal(ver([{ id: 'a', name: 'Marcar horas' }]), false);
  assert.equal(ver([]), false);
});

test('reading the repository again writes no nameless line in the history', async () => {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-'));
  fs.mkdirSync(path.join(raiz, 'yourlab'));
  fs.writeFileSync(path.join(raiz, 'yourlab/project.md'), '# Loja\n');
  const store = { projects: [projecto()] };
  const linhas = [];
  const deps = { dataDir: raiz, updateStore: async (fn) => fn(store), appendActivity: (_, l) => linhas.push(l) };
  await workspaceIo.syncProject(deps, 'prj_1', { localPath: raiz }, 'u1', () => null);
  assert.ok(store.projects[0].workspace.snapshot.contentHash);
  assert.deepEqual(linhas, []);
  fs.writeFileSync(path.join(raiz, 'yourlab/project.md'), '# Loja nova\n');
  await workspaceIo.syncProject(deps, 'prj_1', { localPath: raiz }, 'u1', () => ({ action: 'workspace_synced' }));
  assert.equal(linhas[0]?.action, 'workspace_synced');
  fs.rmSync(raiz, { recursive: true, force: true });
});

test('a version that was already live is recorded with its day, and says nothing was confirmed', () => {
  const p = projecto();
  assert.throws(() => pessoa(p, 'publicacao_registar', { ambiente: 'producao', versao: '0.9', confirmacoes: [] }), /Falta confirmar/);
  assert.throws(() => pessoa(p, 'publicacao_registar', { ambiente: 'producao', versao: '0.9', jaEstava: true }), /Desde que dia/);
  assert.throws(() => pessoa(p, 'publicacao_registar', { ambiente: 'producao', versao: '0.9', jaEstava: true, desde: '2027-03-01' }), /Desde que dia/);
  pessoa(p, 'publicacao_registar', { ambiente: 'teste', versao: '1.0' });
  pessoa(p, 'publicacao_registar', { ambiente: 'producao', versao: '0.9', jaEstava: true, desde: '2026-12-24' });
  const l = nova.ler(p).publicacoes;
  assert.deepEqual(l.map((x) => x.versao), ['1.0', '0.9']);
  assert.deepEqual([l[1].em.slice(0, 10), l[1].jaEstava, l[1].confirmacoes], ['2026-12-24', true, []]);
});

test('only a person says that requirements already exist, and can take it back', () => {
  const p = projecto();
  assert.throws(() => chave(p, 'requisitos_existem', { chaves: ['agenda/FR-1'] }), /Só uma pessoa/);
  pessoa(p, 'requisitos_existem', { chaves: ['agenda/FR-1', 'agenda/FR-2'] });
  assert.deepEqual(Object.keys(nova.ler(p).existem), ['agenda/FR-1', 'agenda/FR-2']);
  assert.equal(nova.ler(p).existem['agenda/FR-1'].por, 'Ana');
  pessoa(p, 'requisitos_existem', { chaves: ['agenda/FR-1'], sim: false });
  assert.deepEqual(Object.keys(nova.ler(p).existem), ['agenda/FR-2']);
});

test('a rule decided in the caderno says who decided it, and no longer that the AI proposed it', () => {
  const p = projecto();
  const { id } = pessoa(p, 'regra_guardar', { texto: 'Cada hora é só de uma pessoa', de: 'Proposta da IA' });
  pessoa(p, 'regra_guardar', { id, texto: 'Cada hora é só de uma pessoa', de: 'Caderno, R1' });
  const [r] = nova.paraQuemVe(p, { id: 'u1', role: 'super_admin' }).regrasTodas;
  assert.deepEqual([r.de, r.por], ['Caderno, R1', 'Ana']);
  // Changed by hand afterwards, with no new origin: it keeps the one it had.
  pessoa(p, 'regra_guardar', { id, texto: 'Cada hora é de uma só pessoa' });
  assert.equal(nova.ler(p).regras[0].de, 'Caderno, R1');
});

test('the same open question on two sheets passes to the project once', () => {
  const p = projecto();
  cadernos.comecar(p, { plano: { nome: 'Plano', texto: 'Uma loja.' }, quem: { nome: 'Ana', quemId: 'u1', agora } });
  const caixa = (folha, titulo) => pessoa(p, 'caderno_caixa', { folha, titulo }).id;
  const a = caixa('perguntas', 'Quem pode cancelar a subscrição?');
  const b = caixa('perguntas', 'quem pode cancelar a subscrição');
  const r = cadernos.passar(p, { chaves: [a, b] }, { nome: 'Ana', quemId: 'u1', agora });
  assert.deepEqual(r.falhou, []);
  assert.equal(p.clarificationQuestions.length, 1);
  const foi = nova.ler(p).cadernos[''].caixas.filter((x) => [a, b].includes(x.id)).map((x) => x.foi.id);
  assert.equal(foi[0], foi[1]);
});

test('git is asked once for each path, however many arrows point at it', async () => {
  const { execFileSync } = require('node:child_process');
  const gitLocal = require('../lib/git-local');
  const { driftReport } = require('../lib/artefact-drift');
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'nova-git-'));
  const git = (args, em) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@e.test', ...args], { cwd: raiz, env: { ...process.env, GIT_COMMITTER_DATE: em, GIT_AUTHOR_DATE: em } });
  const escrever = (p, t) => { fs.mkdirSync(path.dirname(path.join(raiz, p)), { recursive: true }); fs.writeFileSync(path.join(raiz, p), t); };
  const parte = (id) => ({ id, type: 'backend', label: id, pos: [0, 0], sources: [{ path: 'src/agenda' }] });
  const source = JSON.stringify({ schema_version: 1, diagram_type: 'architecture', meta: { title: 'Partes' }, components: [parte('a'), parte('b'), parte('c')], connections: [] });
  git(['init', '-q'], '2026-01-01T00:00:00Z');
  escrever('yourlab/diagrams/partes.json', source); escrever('src/agenda/x.js', '1');
  git(['add', '-A'], '2026-01-01T00:00:00Z'); git(['commit', '-qm', 'a'], '2026-01-01T00:00:00Z');
  const snapshot = { diagrams: [{ file: 'yourlab/diagrams/partes.json', title: 'Partes', format: 'archify', source }] };
  const original = gitLocal.lastChange;
  const pedidos = [];
  gitLocal.lastChange = (r, p, ...mais) => { pedidos.push(p); return original(r, p, ...mais); };
  try {
    assert.equal((await driftReport({ root: raiz, snapshot, modules: ['src/agenda'] })).stale.length, 0);
    assert.deepEqual(pedidos.sort(), ['src/agenda', 'yourlab/diagrams/partes.json']);
    // Code changed and not committed yet is the newest thing there is.
    escrever('src/agenda/x.js', '2');
    assert.equal((await driftReport({ root: raiz, snapshot, modules: ['src/agenda'] })).stale.length, 3);
  } finally { gitLocal.lastChange = original; fs.rmSync(raiz, { recursive: true, force: true }); }
});

test('comparing the drawing with the code: a whole does not «need» its own part, and two parts still do', () => {
  const blocos = [{ id: 's', nome: 'Servidor', ficheiros: ['server'], tipo: 'aplicacao' }, { id: 'a', nome: 'Agenda', ficheiros: ['server/agenda'], tipo: 'aplicacao' }, { id: 'c', nome: 'Conta', ficheiros: ['server/conta'], tipo: 'aplicacao' }];
  const files = [{ path: 'server/principal.js', content: "require('./agenda/x')" }, { path: 'server/agenda/x.js', content: "require('../base'); require('../conta/y')" }, { path: 'server/base.js', content: '' }, { path: 'server/conta/y.js', content: '' }];
  const r = nova.comparar(blocos, [], files, codeMap);
  assert.deepEqual(r.faltam.map((l) => [l.de, l.para]), [['a', 'c']]);
});

test('before and after in words: what a person reads, not the code around it', () => {
  const { palavras } = require('../public/nova/antes-depois');
  assert.deepEqual(palavras('openspec/specs/x/spec.md', '- # Backend Specification\n+ # Finanças Specification\n+ <!-- yourlab: id=FR-1 -->'), { antes: ['Backend'], depois: ['Finanças'], mais: 0 });
  assert.deepEqual(palavras('ACOES.md', '+ Última contagem: 3 rotas,\n+ 2 trabalhos.\n+ - Outra coisa').depois, ['Última contagem: 3 rotas, 2 trabalhos.', 'Outra coisa']);
  const code = palavras('public/app.js', "- el.innerHTML = `<p class=\"m x\">Nada por tratar.</p>`;\n+ el.innerHTML = `<p class=\"m x\">Está tudo em dia.</p>`; db.get('SELECT id FROM nota WHERE x'); import x from 'node:fs';");
  assert.deepEqual([code.antes, code.depois], [['Nada por tratar.'], ['Está tudo em dia.']]);
  assert.deepEqual(palavras('lib/a.js', '- const a = 1;\n+ const a = 2;'), { antes: [], depois: [], mais: 0 });
});

test('an open review is not thrown away to be read again: only the tests of the repository are asked while they run', () => {
  const pedir = fs.readFileSync(path.join(PUBLICO, 'nova/pedir.js'), 'utf8');
  assert.doesNotMatch(pedir, /aberta: null/);
  assert.match(pedir, /\/change\/ci/);
});

test('comparar: o que passa pela rede, ou não se leu, não é uma diferença', () => {
  const blocos = [['a', 'app'], ['b', 'server'], ['c', 'scripts'], ['d', 'lib']].map(([id, p]) => ({ id, nome: id, tipo: 'aplicacao', ficheiros: [p] }));
  const ligacoes = [{ de: 'a', para: 'b', frase: 'pede e grava', como: 'JSON /api/loja' }, { de: 'b', para: 'd', frase: 'lê e grava · SQL' }, { de: 'c', para: 'b', frase: 'corre à mão' }, { de: 'd', para: 'b', frase: 'avisa' }];
  const files = [{ path: 'app/x.js', content: '' }, { path: 'server/x.js', content: '' }, { path: 'scripts/x.js', content: '' }, { path: 'lib/x.js', content: '' }];
  const r = nova.comparar(blocos, ligacoes, files, codeMap, { porLer: ['scripts/y.js'] });
  assert.deepEqual(r.pelaRede.map((l) => l.de), ['a', 'b']);
  assert.deepEqual(r.porConfirmar, [{ de: 'c', para: 'b' }]);
  assert.deepEqual(r.sobram, [{ de: 'd', para: 'b' }]);
});

test('um nível onde ninguém disse o código: propõe onde está, sem inventar', () => {
  const blocos = [{ id: '1', nome: 'Agenda', tipo: 'peca' }, { id: '2', nome: 'Finanças do dono', tipo: 'peca' }, { id: '3', nome: 'Arranque', tipo: 'peca' }, { id: '4', nome: 'Stripe', tipo: 'externo' }, { id: '5', nome: 'Voz', tipo: 'peca' }, { id: '6', nome: 'Agenda antiga', tipo: 'peca' }];
  const caminhos = ['public/app/agenda/lista.js', 'public/app/agenda/dia.js', 'public/app/financas.js', 'public/app/financasGraficos.js', 'public/app/main.js', 'server/agenda/rotas.js'];
  const diagramas = [{ titulo: 'App por dentro', blocos: [{ nome: 'Arranque', ficheiros: ['public/app/main.js', 'public/app/apagado.js'] }] }];
  const r = nova.ondeEsta(blocos, { dentro: ['public/app'], caminhos, diagramas });
  assert.deepEqual(r.map((p) => [p.nome, p.ficheiros]), [['Agenda', ['public/app/agenda']], ['Finanças do dono', ['public/app/financas.js', 'public/app/financasGraficos.js']], ['Arranque', ['public/app/main.js']], ['Voz', []], ['Agenda antiga', []]]);
  assert.match(r[2].de, /App por dentro/);
  assert.deepEqual(nova.ondeEsta([], { caminhos }), []);
  assert.deepEqual(nova.ondeEsta([blocos[0]], { caminhos })[0].ficheiros, ['server/agenda', 'public/app/agenda'], 'sem pasta de cima, procura em todo o repositório');
});
