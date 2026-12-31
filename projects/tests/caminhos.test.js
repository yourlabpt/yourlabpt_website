const test = require('node:test');
const assert = require('node:assert/strict');
const CM = require('../public/nova/caminhos');
const PC = require('../public/nova/plano-codigo');
const lido = require('../lib/codigo-lido');
const nova = require('../lib/nova');

const ecra = (id, nome, tipo, vai = [], mais = {}) => PC.FORMAS.ecras({ id, codigo: id.toUpperCase(), nome, tipo, vai, ...mais });
const ESCOLA = () => PC.normalizar({ ecras: [
  ecra('e1', 'Entrar', 'entrada', ['e2', 'e3']),
  ecra('e2', 'Painel do professor', 'painel', ['e4'], { quem: 'Professor' }),
  ecra('e3', 'Painel do aluno', 'painel', [], { quem: 'Aluno', cliques: [{ id: 'c1', em: 'Ver aulas', para: 'e5', de: 'codigo' }], accoes: ['Mudar de língua'] }),
  ecra('e4', 'Publicar aula', 'formulario', ['e2'], { quem: 'Professores' }),
  ecra('e5', 'Lista de aulas', 'lista', ['e6'], { quem: 'os alunos' }),
  ecra('e6', 'Detalhe da aula', 'detalhe', ['e7'], { accoes: ['Reservar aula', 'Partilhar'] }),
  ecra('e7', 'Reservar', 'formulario', ['e8']),
  ecra('e8', 'Pagamento', 'formulario', ['e3']),
  ecra('e9', 'Ajuda', 'leitura', ['e1']),
] }).ecras;

test('os actores: um nome de cada, as pessoas primeiro, e quem não é uma pessoa sabe-se', () => {
  const l = CM.actores({ jornadas: [{ quem: 'O aluno' }, { quem: 'Serviço de pagamentos' }, { quem: 'Turno da noite', actor: 'sistema' }], ecras: ESCOLA(), pessoas: ['Aluno'], fora: ['Mapas'] });
  assert.deepEqual(l.map((a) => [a.nome, a.tipo]), [['O aluno', 'pessoa'], ['Professor', 'pessoa'], ['Serviço de pagamentos', 'sistema'], ['Turno da noite', 'sistema'], ['Mapas', 'sistema']]);
  assert.deepEqual(CM.actores({}).map((a) => a.nome), ['Quem usa']);
});

test('cada actor só anda pelos ecrãs dele, e sabe-se a quantos cliques fica cada um', () => {
  const m = CM.mapaDeEcras(ESCOLA(), 'aluno');
  assert.ok(!m.de.has('e2') && !m.de.has('e4'));
  assert.deepEqual(['e1', 'e3', 'e5', 'e6', 'e7', 'e8'].map((id) => m.longe.get(id)), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(CM.semCaminho(m).map((x) => x.id), ['e9']);
  assert.deepEqual(CM.menos(m, 'e8').passos.map((p) => p.para), ['e3', 'e5', 'e6', 'e7', 'e8']);
  assert.equal(CM.menos(m, 'e9'), null);
  const daAula = m.de.get('e6').cliques;
  assert.deepEqual(daAula.map((c) => [c.em, c.para]), [['Reservar aula', 'e7'], ['Partilhar', '']], 'o botão que tem o nome do ecrã é o que o abre; o outro fica no mesmo');
});

test('quando não se vê como se chega, parte-se do ecrã que abre mais, e diz-se', () => {
  const l = PC.normalizar({ ecras: [ecra('a', 'Entrar', 'entrada'), ecra('b', 'Área', 'painel', ['c', 'd']), ecra('c', 'Agenda', 'detalhe', ['b']), ecra('d', 'Conversas', 'detalhe'), ecra('e', 'Sozinho', 'detalhe')] }).ecras;
  const m = CM.mapaDeEcras(l);
  assert.deepEqual([m.inicios, [...m.soltos], CM.semCaminho(m).map((x) => x.id)], [['a', 'b'], ['b'], ['e']]);
});

test('um caminho comprido diz-se, com o clique que mais o encurtava', () => {
  const m = CM.mapaDeEcras(ESCOLA(), 'aluno');
  const v = CM.avaliar(m, CM.menos(m, 'e8'));
  assert.deepEqual([v.n, v.nivel, v.melhor, v.atalho], [5, 'medio', null, { de: 'e3', para: 'e8', poupa: 3 }]);
  const volta = { inicio: 'e1', destino: 'e5', passos: [...CM.menos(m, 'e8').passos, { de: 'e8', id: 'v:e3', para: 'e3' }, { de: 'e3', id: 'c1', para: 'e5' }] };
  assert.deepEqual([CM.avaliar(m, volta).nivel, CM.avaliar(m, volta).melhor.passos.length], ['comprido', 2]);
});

test('uma jornada escrita em passos encontra-se no mapa; uma guardada sabe quando se partiu', () => {
  const m = CM.mapaDeEcras(ESCOLA(), 'aluno');
  const c = CM.daJornada(m, { titulo: 'Pagar uma aula', passos: ['Aluno: procura na lista de aulas', 'Aluno: reserva', 'Aluno: faz o pagamento'], desenho: null });
  assert.equal(c.deduzido, true);
  assert.deepEqual(c.passos.map((p) => p.para), ['e3', 'e5', 'e6', 'e7', 'e8']);
  const guardado = CM.percurso(c);
  assert.equal(CM.seguir(m, guardado).partido, null);
  const depois = ESCOLA(); depois.find((e) => e.id === 'e5').vai = [];
  const p = CM.seguir(CM.mapaDeEcras(depois, 'aluno'), guardado);
  assert.deepEqual([p.partido.de, p.partido.para, p.destino], ['e5', 'e6', 'e8']);
});

test('quem não é uma pessoa anda pelos passos das jornadas dele', () => {
  const desenho = { raias: [{ id: 'a', nome: 'Banco' }, { id: 'b', nome: 'A aplicação' }], passos: [{ id: 'p1', raia: 'a', nome: 'Recebe o pagamento', tipo: 'faz' }, { id: 'p2', raia: 'a', nome: 'Avisa', tipo: 'faz' }, { id: 'p3', raia: 'b', nome: 'Marca como paga', tipo: 'fim' }], ligacoes: [{ de: 'p1', para: 'p2', frase: 'correu bem' }, { de: 'p2', para: 'p3', frase: '' }] };
  const m = CM.mapaDePassos([{ id: 'j', desenho }]);
  assert.deepEqual(CM.daJornada(m, { id: 'j' }).passos.map((p) => p.em), ['correu bem', '']);
});

test('o mapa: as setas para a frente andam uma coluna, e nenhuma linha atravessa uma caixa', () => {
  let x = 11; const ao = (n) => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor((x / 2147483648) * n); };
  for (let k = 0; k < 150; k += 1) {
    const n = 2 + ao(24);
    const l = PC.normalizar({ ecras: Array.from({ length: n }, (_, i) => ecra(`e${i}`, `Ecrã ${i}`, i ? 'detalhe' : 'entrada', Array.from({ length: ao(5) }, () => `e${ao(n)}`), { accoes: ['Gravar', 'Apagar'].slice(ao(3)) })) }).ecras;
    const m = CM.mapaDeEcras(l);
    const c = CM.menos(m, `e${ao(n)}`);
    const z = CM.cena(m, { caminho: c, sel: `e${ao(n)}` });
    assert.equal(z.caixas.length, n);
    for (const [i, a] of z.caixas.entries()) for (const b of z.caixas.slice(i + 1)) assert.ok(a.col !== b.col || a.y + a.h <= b.y || b.y + b.h <= a.y);
    for (const s of z.setas) {
      const [de, para] = [z.caixas.find((b) => b.id === s.de), z.caixas.find((b) => b.id === s.para)];
      if (!s.volta) { assert.equal(para.col, de.col + 1); continue; }
      const pts = []; let [px, py] = s.d.match(/^M([\d.]+) ([\d.]+)/).slice(1).map(Number);
      for (const [, q, v] of s.d.slice(1).matchAll(/([HV])([\d.]+)/g)) { const a = [px, py]; if (q === 'H') px = Number(v); else py = Number(v); pts.push([a, [px, py]]); }
      for (const [a, b] of pts) for (const cx of z.caixas) assert.ok(!(Math.min(a[0], b[0]) < cx.x + z.w - 1 && Math.max(a[0], b[0]) > cx.x + 1 && Math.min(a[1], b[1]) < cx.y + cx.h - 1 && Math.max(a[1], b[1]) > cx.y + 1), `${s.d} por cima de ${cx.id}`);
    }
    if (c) assert.equal(new Set(z.caixas.flatMap((b) => b.linhas.flatMap((q) => q.n))).size, c.passos.length, 'todos os cliques do caminho estão numerados');
  }
});

test('lê-se do código em que se toca e o que isso abre', () => {
  const t = `
const irPagar = () => { gravar(); navigate('/pagar'); };
const fechar = () => { setAberto(false); };
return <div className="x"><Link to="/aulas" className={cx({ a: 1 })}>Ver aulas</Link>
<Button variant="ok" onClick={() => navigate(\`/aulas/\${id}/reservar\`)}><Icon name="ok" /> Reservar</Button>
<button onClick={irPagar}>Pagar agora</button><button onClick={fechar}>Fechar</button><IconButton aria-label="Perfil" href="/perfil" /></div>`;
  assert.deepEqual(lido.cliquesDoTexto(t).map((c) => [c.em, c.link]), [['Ver aulas', '/aulas'], ['Reservar', '/aulas/${id}/reservar'], ['Pagar agora', '/pagar'], ['Perfil', '/perfil']]);
  assert.deepEqual(lido.cliquesDoTexto('<a href="#">Entrar</a><button class="b">Criar conta →</button><p>Olá</p>', { tudo: true }).map((c) => c.em), ['Entrar', 'Criar conta']);
});

// ---- o que se guarda
const projecto = () => { const p = { id: 'p', name: 'Escola', requirements: [] }; const n = nova.ler(p); n.codigos[''] = { ecras: ESCOLA() }; p.nova = n; return p; };
const faz = (p, op, args) => nova.aplicar(p, { op, args }, { nome: 'Rui', agora: '2026-12-31T16:00:00.000Z' });

test('um caminho do mapa passa a jornada, com os passos escritos; quem a desenha à mão fica com o desenho', () => {
  const p = projecto();
  const c = CM.menos(CM.mapaDeEcras(ESCOLA(), 'aluno'), 'e5');
  const { id } = faz(p, 'jornada_caminho', { titulo: 'Escolher uma aula', quem: 'Aluno', percurso: c });
  let j = nova.ler(p).jornadas.find((x) => x.id === id);
  assert.equal(j.doMapa, true);
  assert.deepEqual(j.passos.map((x) => x.replace(/^[^:]+: /, '')), ['Abre «Entrar»', 'Vai para «Painel do aluno»', 'Mostra «Painel do aluno»', 'Toca em «Ver aulas»', 'Chega a «Lista de aulas»']);
  faz(p, 'jornada_caminho', { id, percurso: CM.menos(CM.mapaDeEcras(ESCOLA(), 'aluno'), 'e6') });
  j = nova.ler(p).jornadas.find((x) => x.id === id);
  assert.match(j.passos.at(-1), /Chega a «Detalhe da aula»/);
  const desenho = { ...j.desenho, passos: j.desenho.passos.slice(0, 2), ligacoes: [] };
  faz(p, 'jornada_desenhar', { id, desenho });
  faz(p, 'jornada_caminho', { id, percurso: c });
  j = nova.ler(p).jornadas.find((x) => x.id === id);
  assert.deepEqual([j.doMapa, j.passos.length, j.percurso.passos.length], [false, 2, 2]);
  assert.throws(() => faz(p, 'jornada_caminho', { id, percurso: { inicio: 'e1', passos: [{ de: 'e1', id: 'x', para: 'nao-ha' }] } }), /já não existe/);
});

test('um clique que falta fica no plano e no pedido do ecrã, e sai dos dois', () => {
  const p = projecto();
  nova.ler(p);
  p.nova.codigos[''].ecras.find((e) => e.id === 'e3').cod = { chave: '/aluno', fic: 'a.jsx' };
  const { id } = faz(p, 'codigo_clique', { ecra: 'e3', em: 'Pagar', para: 'e8' });
  const e = () => nova.ler(p).codigos[''].ecras.find((x) => x.id === 'e3');
  assert.deepEqual([e().vai.includes('e8'), e().muda], [true, 'Juntar «Pagar», que abre E8 Pagamento.']);
  assert.throws(() => faz(p, 'codigo_clique', { ecra: 'e3', em: 'pagar', para: 'e8' }), /já lá está/);
  faz(p, 'codigo_clique', { ecra: 'e3', id, apagar: true });
  assert.deepEqual([e().vai.includes('e8'), e().muda, e().cliques.length], [false, '', 1]);
  assert.throws(() => faz(p, 'codigo_clique', { ecra: 'e3', id: 'c1', apagar: true }), /Peça a mudança/);
});

test('quando o código passa a ter o clique que se pediu, deixa de ser um pedido', () => {
  const y = { cliques: [{ id: 'q', em: 'Pagar', para: 'e8', de: 'pessoa' }, { id: 'c:1', em: 'Antigo', para: 'e1', de: 'codigo' }] };
  lido.porCliques(y, [{ em: 'pagar', para: 'e8' }], 'codigo');
  assert.deepEqual(y.cliques.map((c) => [c.em, c.de]), [['pagar', 'codigo']]);
});
