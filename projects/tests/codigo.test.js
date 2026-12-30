/**
 * Desenho, nível 4: o código de qualquer linguagem até à função (lib/code-languages.js), o que cada
 * uma faz (lib/code-notes.js), e o que se guarda disso. Sem rede e sem IA.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const outline = require('../lib/code-outline');
const languages = require('../lib/code-languages');
const notes = require('../lib/code-notes');
const { PACKS } = require('../lib/prompt-packs');

const ler = (p, content) => outline.outlineOf(p, content);
const nomes = (f) => f.symbols.map((x) => `${x.p === undefined ? '' : `${f.symbols[x.p].n}.`}${x.n}`);

test('cada linguagem lê-se até à função: as classes, os métodos, e nada do que está em textos ou comentários', () => {
  const casos = {
    'a.swift': ['/// A loja.\nfinal class Loja {\n  init(n: Int) { }\n  // Diz "olá() {".\n  private func ola(_ a: String) -> Bool { return "x { y" == a }\n}\nprotocol P { func nada() }', ['Loja', 'Loja.init', 'Loja.ola', 'P']],
    'a.kt': ['data class Hora(val id: String)\nclass Loja(val b: Base) {\n  fun soma(a: Int): Int = a + 1\n  suspend fun ler(id: String): Hora? {\n    return b.ler(id)\n  }\n}', ['Hora', 'Loja', 'Loja.soma', 'Loja.ler']],
    'A.java': ['public class Conta {\n  public Conta(int n) { }\n  @Override\n  public static List<String> soma(int a) throws X { if (a > 1) { return null; } return fazer(a); }\n  abstract void nada(int x);\n}', ['Conta', 'Conta.Conta', 'Conta.soma']],
    'a.cs': ['namespace N {\n  public class Clientes : Base {\n    public async Task<int> Contar(string q) => await db.Count(q);\n    private void Limpar() { while (true) { } }\n  }\n}', ['Clientes', 'Clientes.Contar', 'Clientes.Limpar']],
    'a.go': ['package main\ntype Loja struct { n int }\nfunc (l *Loja) Guardar(x string) error {\n  return nil\n}\nfunc main() { }', ['Loja', 'Loja.Guardar', 'main']],
    'a.dart': ['class Inicio extends W {\n  Widget build(BuildContext c) {\n    return Text("a() {");\n  }\n  int soma(int a) => a + 1;\n}\nvoid main() => runApp(Inicio());', ['Inicio', 'Inicio.build', 'Inicio.soma', 'main']],
    'a.php': ['<?php\nclass Cliente {\n  # nao() {\n  public function nome(string $x): string { return "a"; }\n}\nfunction ajuda() { }', ['Cliente', 'Cliente.nome', 'ajuda']],
    'a.rs': ["pub struct Loja { n: u32 }\nimpl Loja {\n  pub fn nova<'a>(x: &'a str) -> Self { Loja { n: 1 } }\n}\nfn main() { let c = '{'; }", ['Loja', 'Loja', 'Loja.nova', 'main']],
    'a.cpp': ['#include <a>\nclass Motor { public: void ligar(); };\nvoid Motor::ligar() { if (n) { return; } }\nint main(void) { return 1; }', ['Motor', 'Motor.ligar', 'main']],
    'a.rb': ['class Cliente\n  def nome(a, b = 1)\n    if a then 1 end\n  end\n  def self.x; 1; end\nend', ['Cliente', 'Cliente.nome', 'Cliente.x']],
    'a.sh': ['#!/bin/sh\nlog() {\n  echo "$1 # nao() {"\n}', ['log']],
    'a.sql': ['CREATE VIEW activos AS SELECT 1;\nCREATE FUNCTION soma(a int) RETURNS int AS $$ BEGIN RETURN a; END; $$ LANGUAGE plpgsql;', ['activos', 'soma']],
    'a.html': ['<p>function nao() {}</p>\n<script>\nfunction abrir(id) { return id; }\n</script>', ['abrir']],
    'a.js': ['const api = {\n  async ler(a) { return a; },\n  curto: (x) => x + 1,\n  n: 3,\n};\nfunction g() { const o = { dentro() { return 1; } }; return o; }', ['api', 'api.ler', 'api.curto', 'g']],
    'a.py': ['class Caixa:\n    def __init__(self, a): self.a = a\n    def abrir(self):\n        return 1', ['Caixa', 'Caixa.__init__', 'Caixa.abrir']],
  };
  for (const [p, [texto, espera]] of Object.entries(casos)) assert.deepEqual(nomes(ler(p, texto)), espera, p);
});

test('o que recebe, onde está e o que o comentário diz que faz', () => {
  const [, m] = ler('a.swift', '/// A loja.\nclass Loja {\n  /// Guarda a hora, se estiver livre. Devolve false se não.\n  /// - Parameter hora: a hora\n  @discardableResult\n  func marcar(_ hora: Date,\n              para n: String) -> Bool {\n    return true\n  }\n}').symbols;
  assert.deepEqual([m.a, m.l, m.e, m.d], ['_ hora: Date, para n: String', 6, 9, 'Guarda a hora, se estiver livre. Devolve false se não.']);
  const py = ler('v.py', '"""Limpa ficheiros velhos."""\ndef abrir(a,\n          b=1):\n    """Abre a caixa.\n\n    Mais."""\n    return a\n');
  assert.deepEqual([py.d, py.symbols[0].d, py.symbols[0].a], ['Limpa ficheiros velhos.', 'Abre a caixa.', 'a, b=1']);
  // Um separador, uma ordem para uma ferramenta ou código comentado não são uma explicação.
  for (const c of ['/* ------------ */', '// eslint-disable-next-line', '// return x;']) assert.equal(ler('a.js', `${c}\nfunction a() {\n  return 1;\n}`).symbols[0].d, undefined, c);
  assert.equal(languages.languageOf('x/y.kts'), 'Kotlin');
});

test('sem importar ficheiros, uma classe de outro ficheiro encontra-se pelo nome; duas com o mesmo nome, não', () => {
  const ix = outline.codeIndex([{ path: 'Loja.swift', content: 'class Loja {\n  func ler() { }\n}' }, { path: 'Ecra.swift', content: 'struct Ecra {\n  func abrir() { Loja() }\n}\nextension Loja { }' }, { path: 'x.kt', content: 'class Loja { }' }]);
  assert.ok(ix.files[1].imports.some((i) => i.to === 0) || nomes(ix.files[1]).includes('Loja'));
  const um = outline.codeIndex([{ path: 'a.swift', content: 'class Loja { }' }, { path: 'c.swift', content: 'func a() { Loja() }' }]);
  assert.deepEqual(um.files[1].imports, [{ to: 0, names: { Loja: 'Loja' } }]);
  const dois = outline.codeIndex([{ path: 'a.swift', content: 'class Loja { }' }, { path: 'b.swift', content: 'class Loja { }' }, { path: 'c.swift', content: 'func a() { Loja() }' }]);
  assert.deepEqual(dois.files[2].imports, []);
});

test('uma página diz que ficheiros carrega', () => {
  const ix = outline.codeIndex([{ path: 'web/index.html', content: '<script src="js/app.js?v=3"></script><script src="/web/js/b.js"></script><script src="https://x.pt/c.js"></script>' }, { path: 'web/js/app.js', content: 'function a() {\n}' }, { path: 'web/js/b.js', content: '' }]);
  assert.deepEqual(ix.files[0].imports.map((i) => i.to), [1, 2]);
});

const JS = 'function marcar(h) {\n  return h;\n}\n// Apaga uma marcação.\nfunction apagar(id) {\n  return id;\n}\n';
test('as frases: guardam-se por função, ficam velhas quando o código muda, e o que uma pessoa escreve fica', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codigo-'));
  const f = ler('src/a.js', JS);
  const vao = notes.batch(f, JS, notes.pending(f));
  assert.deepEqual(vao.map((x) => [x.n, x.nome, x.comentario]), [[1, 'marcar', ''], [2, 'apagar', 'Apaga uma marcação.']]);
  assert.match(vao[0].codigo, /return h/);
  assert.deepEqual(notes.pending(f, null, { missing: true }).map((x) => x.key), ['marcar'], 'um comentário no código já chega');
  await Promise.all([
    notes.keep(dir, 'prj_1', f, vao, { ficheiro: 'Trata das marcações.', itens: [{ n: 1, faz: 'Guarda a hora.' }, { n: 2, faz: 'Apaga a marcação.' }, { n: 9, faz: 'Não existe.' }] }),
    notes.correct(dir, 'prj_1', f, 'apagar', 'Tira a marcação da agenda.'),
  ]);
  const g = notes.joinFile(f, (await notes.read(dir, 'prj_1'))['src/a.js']);
  assert.deepEqual([g.d, g.symbols[0].d, g.symbols[0].o, g.symbols[1].d, g.symbols[1].o, g.symbols[1].c], ['Trata das marcações.', 'Guarda a hora.', 'ia', 'Tira a marcação da agenda.', 'pessoa', 'Apaga uma marcação.']);
  assert.equal(f.symbols[0].d, undefined, 'o que se leu do código não muda');
  // Só espaços: a frase serve. Código novo: fica velha, e volta a pedir-se; a da pessoa não.
  const nota = (await notes.read(dir, 'prj_1'))['src/a.js'];
  assert.equal(notes.pending(ler('src/a.js', JS.replace('  return h', '    return h')), nota).length, 0);
  const novo = ler('src/a.js', JS.replaceAll('return', 'return !'));
  assert.deepEqual(notes.pending(novo, nota).map((x) => x.key), ['marcar']);
  assert.equal(notes.joinFile(novo, nota).symbols[0].old, 1);
  await assert.rejects(notes.correct(dir, 'prj_1', f, 'sumiu', 'x'), /já não está/);
  await notes.correct(dir, 'prj_1', f, 'apagar', '');
  assert.equal(notes.joinFile(f, (await notes.read(dir, 'prj_1'))['src/a.js']).symbols[1].d, 'Apaga uma marcação.', 'em branco volta ao que o código diz');
  assert.deepEqual(await notes.read(dir, '../fora'), {});
});

test('um ficheiro enorme vai em vários pedidos, e duas funções com o mesmo nome não se confundem', () => {
  const grande = Array.from({ length: 60 }, (_, i) => `function f${i}() {\n  return ${i};\n}`).join('\n');
  const f = ler('g.js', grande);
  const vao = notes.batch(f, grande, notes.pending(f));
  assert.ok(vao.length > 5 && vao.length < 60);
  assert.deepEqual(notes.keysOf([{ n: 'a' }, { n: 'b', p: 0 }, { n: 'b', p: 0 }]), ['a', 'a.b', 'a.b#2']);
});

test('a resposta da IA: só os números pedidos, uma vez cada, em frases', () => {
  const input = { funcoes: [{ n: 1 }, { n: 2 }, { n: 3 }] };
  const { result, dropped } = PACKS.explicar_codigo.validate({ ficheiro: 'Trata da agenda', itens: [{ n: 1, faz: 'Guarda a `hora`' }, { n: 1, faz: 'Outra vez.' }, { n: '2', faz: 'Apaga a hora.' }, { n: 7, faz: 'Inventada.' }] }, { input });
  assert.deepEqual(result.itens, [{ n: 1, faz: 'Guarda a hora.' }, { n: 2, faz: 'Apaga a hora.' }]);
  assert.deepEqual([result.ficheiro, dropped], ['Trata da agenda.', 1]);
});

test('o registo dos pedidos à IA lê-se inteiro, mesmo enquanto outro pedido o escreve', async () => {
  const registry = require('../lib/prompt-registry');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'registo-'));
  await registry.recordRun(dir, { packId: 'explicar_codigo', version: 'base', projectId: 'p'.repeat(4000) });
  let aEscrever = true;
  const escritas = Promise.all(Array.from({ length: 40 }, () => registry.recordRun(dir, { packId: 'explicar_codigo', version: 'base', projectId: 'p'.repeat(4000) }))).finally(() => { aEscrever = false; });
  while (aEscrever) await registry.activeMethod(dir, 'explicar_codigo', 'base');
  await escritas;
});
