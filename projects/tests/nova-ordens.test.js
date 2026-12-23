/**
 * Publishing: a person asks, the project's server comes for it and runs its own command.
 * The script is the real one, run by bash against a real HTTP server.
 */
const { test, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { EventEmitter } = require('events');
const express = require('../../server/node_modules/express');
const nova = require('../lib/nova');
const ordens = require('../lib/nova-ordens');
const pesquisa = require('../lib/pesquisa');
const { createRunner } = require('../lib/claude-runner');
const { registerNovaRoutes } = require('../lib/nova-routes');

const { limpar } = ordens({ texto: String, lista: (x) => x || [], CONFIRMACOES: [] });
const pasta = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ordens-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const pedir = (p, op, args = {}, extra = {}) => nova.aplicar(p, { op, args }, { nome: 'Ana', quemId: 'u1', agora: '2026-12-23T10:00:00.000Z', doServidor: true, ...extra });

describe('ordens de publicação', () => {
  it('uma chave não publica, a produção exige a lista, e o teste é o único que se repõe', () => {
    const p = { id: 'p1', name: 'Loja' };
    assert.throws(() => pedir(p, 'ordem_pedir', { accao: 'publicar', ambiente: 'teste', versao: '1' }, { quemId: '' }), /pessoa/);
    assert.throws(() => pedir(p, 'ordem_pedir', { accao: 'publicar', ambiente: 'teste', versao: '1' }, { doServidor: false }), /desconhecida/);
    assert.throws(() => pedir(p, 'ordem_pedir', { accao: 'publicar', ambiente: 'producao', versao: '1' }), /confirmar a lista/);
    assert.throws(() => pedir(p, 'ordem_pedir', { accao: 'repor', ambiente: 'producao' }), /dados do teste/);
    assert.throws(() => pedir(p, 'ordem_pedir', { accao: 'rm -rf', ambiente: 'teste' }), /desconhecida/);
    assert.throws(() => pedir(p, 'ordem_pedir', { accao: 'voltar', ambiente: 'teste', publicacao: 'x' }), /já tenha publicado/);
  });

  it('um de cada vez; o que corre bem fica registado, e o que falha abre um problema', () => {
    const p = { id: 'p1', name: 'Loja' };
    const { id } = pedir(p, 'ordem_pedir', { accao: 'publicar', ambiente: 'teste', versao: '1.0', notas: 'Agenda.' });
    assert.throws(() => pedir(p, 'ordem_pedir', { accao: 'registos', ambiente: 'teste' }), /Já há um pedido/);
    const rev = p.nova.rev;
    assert.equal(pedir(p, 'ordem_levar', { ambiente: 'teste' }).ordem.id, id);
    assert.equal(pedir(p, 'ordem_levar', { ambiente: 'teste' }).ordem, null);
    pedir(p, 'ordem_acabar', { id, ok: true, commit: 'abc1234def', saida: 'feito' });
    assert.equal(p.nova.rev, rev, 'o servidor não estraga o clique de quem está a trabalhar');
    assert.deepEqual([p.nova.publicacoes[0].versao, p.nova.publicacoes[0].commit, p.nova.publicacoes[0].por], ['1.0', 'abc1234def', 'Ana']);
    const volta = pedir(p, 'ordem_pedir', { accao: 'voltar', ambiente: 'teste', publicacao: p.nova.publicacoes[0].id });
    assert.equal(pedir(p, 'ordem_levar', { ambiente: 'teste' }).ordem.commit, 'abc1234def');
    pedir(p, 'ordem_acabar', { id: volta.id, ok: false, saida: 'não arrancou' });
    assert.match(p.nova.problemas[0].titulo, /Falhou ao voltar/);
    assert.equal(p.nova.publicacoes.length, 1);
  });

  it('um servidor que se calou não prende o seguinte', () => {
    const p = { id: 'p1', name: 'Loja' };
    pedir(p, 'ordem_pedir', { accao: 'registos', ambiente: 'teste' });
    pedir(p, 'ordem_levar', { ambiente: 'teste' });
    pedir(p, 'ordem_pedir', { accao: 'registos', ambiente: 'teste' }, { agora: '2026-12-23T12:00:00.000Z' });
    assert.equal(p.nova.ordens[1].estado, 'falhou');
  });

  it('os registos chegam sem chaves, emails nem telefones', () => {
    const t = limpar('10:22 GET /agenda/2026-12-23 200\nAuthorization: Bearer abcdefgh12345678\nSTRIPE_SECRET=sk_live_abcdefghijklmnop\nana@example.com ligou de 912 345 678 e +351912345678');
    assert.match(t, /GET \/agenda\/2026-12-23 200/);
    for (const x of ['abcdefgh12345678', 'sk_live', 'ana@', '912 345 678', '351912345678']) assert.ok(!t.includes(x), x);
  });
});

test('o guião do servidor corre o comando que está no servidor, e mais nada', async (t) => {
  const dir = pasta(t);
  const projecto = { id: 'p1', name: 'Loja' };
  const store = { projects: [projecto] };
  const segue = (req, res, next) => next();
  const app = express();
  app.use(express.json());
  registerNovaRoutes(app, {
    runPack: async () => ({}), dataDir: dir, appendActivity: () => {}, updateStore: async (fn) => fn(store),
    authMiddleware: (req, res, next) => { const chave = req.get('authorization') === 'Bearer chave-do-servidor'; if (!chave && req.get('x-pessoa') !== '1') return res.status(401).end(); req.auth = { user: { id: 'u1', name: 'Ana', role: 'super_admin' }, viaAccessKey: chave }; return next(); },
    requireRole: () => segue, requireProjectEditor: segue, requireProjectManager: segue, loadProjectForUser: (req, res, next) => { req.loadedProject = projecto; next(); },
  });
  const s = app.listen(0); t.after(() => s.close());
  const base = `http://127.0.0.1:${s.address().port}/api/projects/p1/nova`;
  const pessoa = async (body) => { const r = await fetch(`${base}/ordens`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-pessoa': '1' }, body: JSON.stringify(body) }); return { status: r.status, ...(await r.json()) }; };
  assert.equal((await fetch(`${base}/ordens`, { method: 'POST', headers: { Authorization: 'Bearer chave-do-servidor', 'Content-Type': 'application/json' }, body: '{"args":{"accao":"publicar","ambiente":"teste","versao":"1"}}' })).status, 403);

  const conf = path.join(dir, 'publicar.conf');
  fs.writeFileSync(conf, `ENDERECO='${base}'\nCHAVE='chave-do-servidor'\nAMBIENTE='teste'\nPASTA='${dir}'\nPUBLICAR='echo publicado por \$COMMIT ; echo x >> ${dir}/vezes'\nVOLTAR='echo voltei a \$COMMIT'\nREGISTOS='echo erro; exit 3'\n`, { mode: 0o600 });
  const correr = () => new Promise((ok) => { execFile('bash', [path.join(__dirname, '../public/nova/publicar.sh'), conf], { env: { ...process.env, TMPDIR: dir, no_proxy: '127.0.0.1' } }, (e, out, err) => ok({ codigo: e ? e.code : 0, err })); });

  assert.equal((await correr()).codigo, 0, 'sem pedidos, não faz nada');
  assert.equal(projecto.nova, undefined, 'e perguntar não escreve nada');
  assert.equal((await pessoa({ args: { accao: 'publicar', ambiente: 'teste', versao: '1.0; rm -rf /', notas: '$(touch mau)' } })).status, 200);
  const r = await correr();
  assert.deepEqual([r.codigo, projecto.nova.ordens[0].estado], [0, 'feita'], r.err);
  assert.equal(fs.readFileSync(path.join(dir, 'vezes'), 'utf8'), 'x\n');
  assert.ok(!fs.existsSync(path.join(dir, 'mau')));
  await correr();
  assert.equal(fs.readFileSync(path.join(dir, 'vezes'), 'utf8'), 'x\n', 'cada pedido corre uma vez');
  await pessoa({ args: { accao: 'registos', ambiente: 'teste' } });
  await correr();
  assert.deepEqual([projecto.nova.ordens[0].estado, projecto.nova.ordens[0].saida.trim()], ['falhou', 'erro']);
  await pessoa({ args: { accao: 'repor', ambiente: 'teste' } });
  await correr();
  assert.match(projecto.nova.ordens[0].saida, /Falta escrever o comando «repor»/);
  fs.chmodSync(conf, 0o644);
  assert.equal((await correr()).codigo, 1, 'com a chave à vista, recusa');
});

test('pausar pára a sessão e o que ainda está na fila, sem contar como falha', async (t) => {
  const dir = pasta(t);
  const fins = [];
  const filhos = [];
  const spawnImpl = () => { const c = new EventEmitter(); c.stdout = new EventEmitter(); c.stderr = new EventEmitter(); filhos.push(c); return c; };
  const exec = async (cmd, args) => { if (args[0] === 'kill') setImmediate(() => filhos.at(-1).emit('close', 137)); return ''; };
  const runner = createRunner({ dataDir: dir, spawnImpl, exec, accessKeys: { create: async () => ({ key: 'k', record: { id: 'i' } }), revoke: async () => {} }, onEnd: async (job, o) => { fins.push([job.taskId, Boolean(o.stopped), o.error, o.sessionId]); } });
  await runner.configure(`sk-ant-oat01-${'a'.repeat(30)}`);
  const um = runner.enqueue({ taskId: 'a', projectId: 'p', userId: 'u', port: 1, text: 'x' });
  const dois = runner.enqueue({ taskId: 'b', projectId: 'p', userId: 'u', port: 1, text: 'x' });
  while (!filhos.length) await new Promise((ok) => setTimeout(ok, 10));
  filhos[0].stdout.emit('data', `${JSON.stringify({ type: 'system', session_id: 'cse_1' })}\n`);
  assert.equal(await runner.stop('b'), true);
  assert.equal(await runner.stop('a'), true);
  await Promise.all([um.done, dois.done]);
  assert.deepEqual(fins, [['a', true, '', 'cse_1'], ['b', true, '', '']]);
  assert.equal(filhos.length, 1, 'a que estava na fila nunca começou');
  assert.equal(await runner.stop('a'), false);
});

test('a pesquisa só sai com chave, guarda-a cifrada, e traz a data de cada página', async (t) => {
  const dir = pasta(t);
  await assert.rejects(pesquisa.procurar(dir, 'x'), /por ligar/);
  await assert.rejects(pesquisa.guardar(dir, 'abc'), /tvly-/);
  await pesquisa.guardar(dir, 'tvly-abcdefghijklmnop');
  assert.ok(!fs.readFileSync(path.join(dir, 'search-provider.secret.json'), 'utf8').includes('abcdefghijklmnop'));
  let pedido;
  const r = await pesquisa.procurar(dir, 'SQLite ou Postgres?', { fetchImpl: async (url, o) => { pedido = { url, ...o }; return new Response(JSON.stringify({ results: [{ title: 'A', url: 'https://a.pt', content: 'x', published_date: '2026-12-01' }, { title: 'B', url: 'javascript:1' }] })); } });
  assert.equal(pedido.headers.Authorization, 'Bearer tvly-abcdefghijklmnop');
  assert.deepEqual(r, [{ n: 1, titulo: 'A', url: 'https://a.pt', texto: 'x', data: '2026-12-01' }]);
});
