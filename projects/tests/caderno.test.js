const test = require('node:test');
const assert = require('node:assert');
const nova = require('../lib/nova');
const Cad = require('../lib/nova-caderno');
const Caderno = require('../public/nova/caderno');
const Estados = require('../public/nova/estados');
const { cadernoFolha, cadernoLer } = require('../lib/packs-caderno');

const EU = { nome: 'Ana', quemId: 'u1', agora: '2026-01-02T10:00:00.000Z' };
const PLANO = 'Uma oficina de bicicletas. O cliente aceita o orçamento antes de se mexer na bicicleta. São 15 dias para levantar.';
const novo = () => { const p = { id: 'p1', name: 'Oficina', requirements: [], phases: [], clarificationQuestions: [] }; Cad.comecar(p, { plano: { nome: 'Plano', texto: PLANO }, quem: EU }); return p; };
const cad = (p, sub = '') => nova.ler(p).cadernos[sub];
const fazer = (p, op, args, quem = EU, doServidor = false) => nova.aplicar(p, { op, args }, { ...quem, doServidor });
const caixa = (p, folha, d) => fazer(p, 'caderno_caixa', { folha, ...d }).id;
const marcar = (p, id, d) => fazer(p, 'caderno_marcar', { id, ...d });
let relogio = 0;
const passar = (p) => Cad.passar(p, { chaves: Caderno.porPassar(cad(p)).map((u) => u.chave) }, { ...EU, agora: new Date(Date.parse(EU.agora) + (relogio += 60000)).toISOString() });

test('the states read back what was written, with the way out of the main line', () => {
  const passos = Estados.deLinhas('Reservada -> Paga: o cliente paga\nPaga → Dada\nReservada -> Expirada: passa uma hora');
  assert.equal(passos.length, 3);
  assert.deepEqual(Estados.deLinhas(Estados.paraLinhas(passos)), passos);
  assert.deepEqual(Estados.cena(passos).caixas.filter((c) => c.desvio).map((c) => c.nome), ['Expirada']);
  assert.match(Estados.mermaid(passos), /stateDiagram/);
});

test('a box is only «from the plan» when its quote is there word for word', () => {
  const p = novo();
  const c = cad(p);
  const n = Cad.juntarCaixas(c, [
    { folha: 'regras', titulo: 'Aceitar antes', citacao: 'O cliente aceita o orçamento antes de se mexer na bicicleta.' },
    { folha: 'regras', titulo: 'Há desconto', citacao: 'Os clientes têm desconto.' },
    { folha: 'regras', titulo: 'aceitar ANTES' },
  ]);
  assert.equal(n, 2);
  assert.deepEqual(c.caixas.filter((x) => x.folha === 'regras').map((x) => [x.codigo, x.de, x.marca]), [['R1', 'plano', ''], ['R2', 'proposta', '']]);
});

test('a quote from far down a long plan is still from the plan', () => {
  const p = novo();
  const c = cad(p);
  c.plano.texto = `${'Uma frase de abertura que enche o princípio. '.repeat(200)}Ninguém paga antes de levantar.`;
  Cad.juntarCaixas(c, [{ folha: 'regras', titulo: 'Pagar no fim', citacao: 'Ninguém paga antes de levantar.' }]);
  assert.equal(c.caixas.find((x) => x.titulo === 'Pagar no fim').de, 'plano');
});

test('«Está certo» on an answer nobody wrote decides nothing', () => {
  const p = novo();
  const x = cad(p).caixas.find((y) => y.folha === 'pagina' && !y.texto);
  marcar(p, x.id, { marca: 'certo' });
  const y = cad(p).caixas.find((z) => z.id === x.id);
  assert.equal(Caderno.decidida(y), false);
  assert.match(Caderno.porDizer(y), /escrever/);
  marcar(p, x.id, { resposta: 'Perde-se tempo' });
  assert.equal(Caderno.decidida(cad(p).caixas.find((z) => z.id === x.id)), true);
});

test('each answer goes to the place that owns it, changes it later, and never makes a second one', () => {
  const p = novo();
  const id = {
    regra: caixa(p, 'regras', { titulo: 'Ninguém paga antes de levantar', opcoes: 'a dona' }),
    pessoa: caixa(p, 'volta', { titulo: 'Mecânico', tipo: 'pessoa', texto: 'Repara', passa: 'o que encontrou' }),
    fora: caixa(p, 'volta', { titulo: 'Pagamentos', tipo: 'fora' }),
    p1: caixa(p, 'percurso', { titulo: 'Deixar a bicicleta', quem: 'Cliente', grupo: 'Reparar' }),
    p2: caixa(p, 'percurso', { titulo: 'Dizer a avaria', quem: 'Mecânico', grupo: 'Reparar' }),
    estado: caixa(p, 'estados', { titulo: 'Uma reparação', passos: 'Recebida -> Pronta: o mecânico' }),
    caso: caixa(p, 'casos', { titulo: 'Deixar uma bicicleta', quem: 'Cliente', feito: 'sai com um número', ese: 'E se não souber a avaria?' }),
    falha: caixa(p, 'falhas', { titulo: 'A peça não chega', opcoes: 'Avisar\nDevolver' }),
    guarda: caixa(p, 'guarda', { titulo: 'Telefone', texto: 'Não se avisava', quem: 'Clientes' }),
    marco: caixa(p, 'marcos', { titulo: 'Receber', opcoes: 'Registar\nOrçar', feito: 'entra uma bicicleta' }),
    aberta: caixa(p, 'abertas', { titulo: 'Tabela ou caso a caso?', opcoes: 'Tabela\nCaso a caso' }),
    pergunta: caixa(p, 'perguntas', { titulo: 'Quantas por semana?' }),
    ferramenta: caixa(p, 'ferramentas', { titulo: 'Mensagens', texto: 'entregar', contra: 'perder' }),
    acesso: caixa(p, 'acessos', { titulo: 'O telefone', ve: { Dona: 'gere', Mecânico: 'nao' } }),
  };
  marcar(p, id.regra, { marca: 'nunca' }); marcar(p, id.pessoa, { marca: 'fica' }); marcar(p, id.fora, { marca: 'depois' });
  marcar(p, id.p1, { marca: 'fica' }); marcar(p, id.p2, { marca: 'fica' }); marcar(p, id.estado, { marca: 'certo' });
  marcar(p, id.caso, { marca: 'fica', resposta: 'Fica «a ver».' }); marcar(p, id.falha, { marca: 'fica', escolha: ['Avisar'] });
  marcar(p, id.guarda, { escolha: ['6 meses'] }); marcar(p, id.marco, { marca: 'fica', escolha: ['Registar'], outro: '2' });
  marcar(p, id.ferramenta, { marca: 'procurar', resposta: 'Uma, Outra' }); marcar(p, id.acesso, { marca: 'certo' });
  assert.deepEqual(passar(p).falhou, []);
  let n = nova.ler(p);
  assert.deepEqual(n.regras.map((r) => [r.texto, r.quem]), [['Ninguém paga antes de levantar', 'ninguém: nunca muda']]);
  assert.ok(n.blocos.some((b) => b.nome === 'Mecânico' && b.tipo === 'pessoa') && n.ligacoes.some((l) => l.frase === 'o que encontrou'));
  assert.ok(!n.blocos.some((b) => b.nome === 'Pagamentos'), 'what waits is not drawn as if it were there');
  assert.ok(n.adiadas.some((d) => /Pagamentos/.test(d.titulo)));
  assert.equal(n.jornadas.length, 1);
  assert.equal(n.estados[0].passos.length, 1);
  assert.equal(p.requirements.length, 2);
  assert.match(p.requirements.map((r) => r.shall).join(' '), /E se não souber a avaria\? Fica «a ver»/);
  assert.equal(n.entidades[0].prazo, '6 meses');
  assert.deepEqual([p.phases.length, p.phases[0].deliverables, p.phases[0].durationWeeks], [1, ['Registar'], 2]);
  assert.equal(n.abertas.length, 2);
  assert.equal(p.clarificationQuestions.length, 1);
  assert.match(n.pontos.seguranca.texto, /Mecânico não vê/);
  assert.equal(Caderno.porPassar(cad(p)).length, 0, 'nothing left to pass');
  // What the plan says and the notebook does not have stays when the phase passes again.
  p.phases[0].objective = 'A bicicleta entra com um número';
  marcar(p, id.marco, { marca: 'fica', escolha: ['Registar', 'Orçar'], outro: '3' });
  assert.deepEqual(passar(p).falhou, []);
  assert.deepEqual([p.phases[0].objective, p.phases[0].deliverables, p.phases[0].durationWeeks], ['A bicicleta entra com um número', ['Registar', 'Orçar'], 3]);
  // Changed: the same things change.
  marcar(p, id.regra, { marca: 'pode', escolha: ['a dona'], resposta: 'Paga-se ao levantar' }); marcar(p, id.pergunta, { resposta: 'Vinte' }); marcar(p, id.aberta, { escolha: ['Tabela'] }); marcar(p, id.p2, { marca: 'sai' });
  assert.deepEqual(Caderno.porPassar(cad(p)).map((u) => u.estado), ['mudou', 'mudou', 'mudou', 'mudou']);
  assert.deepEqual(passar(p).falhou, []);
  n = nova.ler(p);
  assert.deepEqual(n.regras.map((r) => [r.texto, r.quem]), [['Paga-se ao levantar', 'a dona']]);
  assert.equal(n.jornadas.length, 1);
  assert.equal(p.clarificationQuestions[0].answer, 'Vinte');
  assert.equal(n.abertas.length, 1);
  // Out: it leaves the project, to the trash.
  marcar(p, id.regra, { marca: 'sai' }); marcar(p, id.estado, { marca: 'sai' }); marcar(p, id.fora, { marca: 'fica' });
  assert.deepEqual(passar(p).falhou, []);
  n = nova.ler(p);
  assert.deepEqual([n.regras.length, n.estados.length], [0, 0]);
  assert.ok(n.blocos.some((b) => b.nome === 'Pagamentos') && !n.adiadas.some((d) => /Pagamentos/.test(d.titulo)));
});

test('a journey drawn on by hand since is not written over', () => {
  const p = novo();
  marcar(p, caixa(p, 'percurso', { titulo: 'Entrar', quem: 'Cliente', grupo: 'Ir' }), { marca: 'fica' });
  passar(p);
  const j = nova.ler(p).jornadas[0];
  fazer(p, 'jornada_guardar', { id: j.id, titulo: j.titulo, quem: j.quem, passos: ['Cliente: Entrar', 'Cliente: Sair'] }, { ...EU, agora: '2027-01-01T00:00:00.000Z' });
  marcar(p, caixa(p, 'percurso', { titulo: 'Pagar', quem: 'Cliente', grupo: 'Ir' }), { marca: 'fica' });
  assert.match(passar(p).falhou[0].porque, /mudada no quadro/);
});

test('what the project already says comes in as boxes, and has nothing to pass until it changes', () => {
  const p = { id: 'p2', name: 'X', requirements: [], phases: [], clarificationQuestions: [] };
  nova.aplicar(p, { op: 'regra_guardar', args: { texto: 'Uma hora é de uma pessoa', quem: 'a dona' } }, EU);
  Cad.comecar(p, { quem: EU });
  assert.equal(cad(p).caixas.filter((c) => c.folha === 'regras').length, 1);
  assert.deepEqual(Caderno.porPassar(cad(p)), []);
});

test('the client marks and writes in what was shared, and nothing else', () => {
  const p = novo();
  const id = caixa(p, 'regras', { titulo: 'Uma regra' });
  const RITA = { nome: 'Rita', quemId: 'c1', agora: EU.agora };
  assert.throws(() => fazer(p, 'caderno_marcar_cliente', { id, marca: 'nunca' }, RITA, true), /não está partilhado/);
  assert.throws(() => fazer(p, 'caderno_marcar_cliente', { id, marca: 'nunca' }, RITA), 'only through the client route');
  const eq = fazer(p, 'caderno_nota', { folha: 'regras', caixa: id, texto: 'Só para nós', privada: true }).id;
  const v = (viewer) => nova.paraQuemVe(p, viewer);
  assert.ok(!JSON.stringify(v({ role: 'client' })).includes('Uma regra'));
  fazer(p, 'caderno_partilhar', { sim: true });
  fazer(p, 'caderno_marcar_cliente', { id, marca: 'nunca' }, RITA, true);
  fazer(p, 'caderno_nota_cliente', { folha: 'regras', caixa: id, texto: 'Falar com a sócia', privada: true }, RITA, true);
  assert.throws(() => fazer(p, 'caderno_nota_cliente', { id: eq, texto: 'x' }, RITA, true), /da equipa/);
  const visto = JSON.stringify(v({ role: 'client' }));
  assert.ok(visto.includes('Uma regra') && visto.includes('Falar com a sócia'));
  assert.ok(!visto.includes('Só para nós') && !visto.includes('São 15 dias'));
  const x = cad(p).caixas.find((c) => c.id === id);
  assert.deepEqual([x.marca, x.por, x.cliente], ['nunca', 'Rita', true]);
  assert.equal(cad(p).notas.find((n) => n.cliente).privada, false, 'a client cannot hide a note from the team');
});

test('what is marked in a conversation says in which one', () => {
  const p = novo();
  const id = caixa(p, 'regras', { titulo: 'Uma regra' });
  fazer(p, 'caderno_sessao', { com: 'Rita' });
  marcar(p, id, { marca: 'nunca' });
  fazer(p, 'caderno_sessao', { acabar: true });
  const c = cad(p);
  assert.equal(c.caixas.find((x) => x.id === id).sessao, c.sessoes[0].id);
  assert.ok(c.sessoes[0].ate);
});

test('marking does not disturb whoever has the page open, and a deleted box can come back', () => {
  const p = novo();
  const id = caixa(p, 'regras', { titulo: 'Uma regra' });
  const { rev } = nova.ler(p);
  const { v } = cad(p);
  marcar(p, id, { marca: 'nunca' });
  assert.equal(nova.ler(p).rev, rev);
  assert.ok(cad(p).v > v);
  fazer(p, 'caderno_caixa_apagar', { id });
  assert.ok(!cad(p).caixas.some((x) => x.id === id));
  fazer(p, 'recuperar', { id: nova.ler(p).lixo[0].id });
  assert.equal(cad(p).caixas.find((x) => x.titulo === 'Uma regra').marca, 'nunca');
});

test('Claude gets with each task what the caderno decided and has no other place', () => {
  const p = novo();
  marcar(p, caixa(p, 'numeros', { titulo: 'Dias para levantar', opcoes: '7\n15', plano: '15' }), { escolha: ['15'], marca: 'nos' });
  const c = cad(p);
  assert.match(JSON.stringify(Caderno.paraTarefa(c)), /Dias para levantar/);
  assert.match(Caderno.paraIA(c), /15/);
});

test('a reading only adds boxes that point at what somebody said', () => {
  const input = { caderno: 'x', codigos: ['R1'], notas: 'abrir ao sábado de manhã', respostas: 2 };
  const caso = (porque) => ({ folha: 'casos', titulo: `Fazer ${porque.length}`, quem: 'Dona', feito: 'vê-se', ese: 'E se não?', porque });
  const r = cadernoLer.validate({ resumo: 'Ok', caixas: [caso('R1 obriga a isto'), caso('A nota «abrir ao sábado» pede horas'), caso('Porque é boa ideia'), caso('R9 diz')], conversa: ['Quando?', 'Uma afirmação'] }, { input }).result;
  assert.equal(r.caixas.length, 2);
  assert.deepEqual(r.conversa, ['Quando?']);
  const f = cadernoFolha.validate({ itens: [{ titulo: 'O sistema envia um aviso' }, { titulo: 'Paga-se ao levantar' }] }, { input: { folha: 'regras' } });
  assert.deepEqual(f.result.itens.map((x) => x.titulo), ['Paga-se ao levantar']);
});

test('several answers go in one touch, and a card is dropped before another', () => {
  const p = novo();
  const [a, b, c] = ['Uma', 'Duas', 'Três'].map((titulo) => caixa(p, 'regras', { titulo }));
  fazer(p, 'caderno_marcar', { varias: [{ id: a, marca: 'nunca' }, { id: b, marca: 'pode' }] });
  assert.deepEqual(Caderno.daFolha(cad(p), 'regras').map((x) => x.marca), ['nunca', 'pode', '']);
  fazer(p, 'caderno_caixa', { id: c, antes: a });
  assert.deepEqual(Caderno.daFolha(cad(p), 'regras').map((x) => x.id), [c, a, b]);
  fazer(p, 'caderno_caixa', { id: c, antes: '' });
  assert.deepEqual(Caderno.daFolha(cad(p), 'regras').map((x) => x.id), [a, b, c]);
  assert.equal(Caderno.daFolha(cad(p), 'regras')[0].marca, 'nunca');
});

test('what a phase delivers moves to another phase, and keeps being in or out', () => {
  const p = novo();
  const a = caixa(p, 'marcos', { titulo: 'Loja', opcoes: ['Balcão', 'Fila', 'Etiquetas'] });
  const b = caixa(p, 'marcos', { titulo: 'Casa', opcoes: ['Recolha', 'Entrega'] });
  marcar(p, a, { escolha: ['Balcão', 'Fila'] });
  marcar(p, b, { escolha: ['Recolha'] });
  const de = (id) => cad(p).caixas.find((x) => x.id === id);
  fazer(p, 'caderno_entrega', { de: a, para: b, texto: 'Etiquetas' });
  assert.deepEqual([de(a).opcoes, de(a).escolha, de(b).opcoes, de(b).escolha], [['Balcão', 'Fila'], [], ['Recolha', 'Entrega', 'Etiquetas'], ['Recolha']]);
  fazer(p, 'caderno_entrega', { de: a, para: b, texto: 'Fila' });
  assert.deepEqual(de(b).escolha, ['Recolha', 'Fila']);
  assert.throws(() => fazer(p, 'caderno_entrega', { de: a, para: b, texto: 'Balcão' }), /sem nada para entregar/);
});

test('only what was already said is confirmed at once; an idea of the AI waits for its own yes', () => {
  const p = novo();
  const c = cad(p);
  Cad.juntarCaixas(c, [
    { folha: 'casos', titulo: 'Deixa a bicicleta', citacao: 'Uma oficina de bicicletas.' }, { folha: 'casos', titulo: 'Pede uma recolha' },
    { folha: 'numeros', titulo: 'Dias para levantar', opcoes: ['15 dias', '30 dias'], plano: ['15 dias'] }, { folha: 'numeros', titulo: 'Avisos' },
    { folha: 'regras', titulo: 'Aceitar antes', citacao: 'O cliente aceita o orçamento antes de se mexer na bicicleta.' },
    { folha: 'acessos', titulo: 'O orçamento', ve: { Dona: 'gere', Cliente: 'seu' } }, { folha: 'acessos', titulo: 'As contas', ve: { Dona: 'gere' } },
  ]);
  const vez = (f) => Caderno.deUmaVez(c, f).map((x) => c.caixas.find((y) => y.id === x.id).titulo);
  assert.deepEqual([vez('casos'), vez('numeros'), vez('regras'), vez('acessos')], [['Deixa a bicicleta'], ['Dias para levantar'], [], ['O orçamento']]);
  assert.deepEqual(Caderno.deUmaVez(c, 'numeros')[0].escolha, ['15 dias']);
});

test('a swiped card goes where the sheet has an answer for that side', () => {
  assert.deepEqual(Object.values(Caderno.gestos('regras')).map((x) => x?.[0]), ['nunca', 'pode', 'sai']);
  assert.deepEqual(Object.values(Caderno.gestos('falhas')).map((x) => x?.[0]), ['fica', 'depois', undefined]);
  for (const f of Caderno.COM_CAIXAS) for (const r of Object.values(Caderno.gestos(f.id))) if (r) assert.ok(f.marcas.some(([k]) => k === r[0]));
});

test('a number is dragged along its own scale, and words go from answer to answer', () => {
  const e = Caderno.escala(Caderno.caixa({ id: 'a', folha: 'numeros', titulo: 'x', opcoes: ['15 dias', '30 dias', '60 dias'], plano: ['15 dias'] }));
  assert.ok(e.numerica && e.min >= 0 && e.max > 60 && (15 - e.min) % e.passo === 0);
  assert.deepEqual([e.para(45), e.de('30 dias')], ['45 dias', 30]);
  const t = Caderno.escala(Caderno.caixa({ id: 'b', folha: 'numeros', titulo: 'x', opcoes: ['nunca', 'uma vez por ano'] }));
  assert.deepEqual([t.numerica, t.para(1), t.de('nunca')], [false, 'uma vez por ano', 0]);
  assert.equal(Caderno.escala(Caderno.caixa({ id: 'c', folha: 'numeros', titulo: 'x' })).max, 0);
});

test('the table has who is in it, and asks about the one who only gets into one thing', () => {
  const p = novo();
  const c = cad(p);
  Cad.juntarCaixas(c, [['O orçamento', 'nao'], ['As peças', 've'], ['As contas', 'nao']].map(([titulo, v]) => ({ folha: 'acessos', titulo, ve: { Dona: 'gere', Aprendiz: v } })));
  Cad.juntarCaixas(c, [{ folha: 'percurso', titulo: 'Avisa', quem: 'O sistema', grupo: 'Deixar' }]);
  assert.deepEqual(Caderno.pessoasDe(c), ['Dona', 'Aprendiz']);
  assert.deepEqual(Caderno.estranhas(Caderno.daFolha(c, 'acessos')).map((x) => [x.pessoa, c.caixas.find((y) => y.id === x.id).titulo]), [['Aprendiz', 'As peças']]);
});

test('a step marked as one step is one step in the journey, whatever its words', () => {
  const p = novo();
  for (const [quem, titulo] of [['Cliente', 'Chega à loja e deixa a bicicleta'], ['Dona', 'Vê, escreve o orçamento e telefona']]) marcar(p, caixa(p, 'percurso', { quem, titulo, grupo: 'Deixar' }), { marca: 'fica' });
  passar(p);
  const d = nova.ler(p).jornadas[0].desenho;
  assert.deepEqual(d.passos.map((x) => [d.raias.find((r) => r.id === x.raia).nome, x.nome]), [['Cliente', 'Chega à loja e deixa a bicicleta'], ['Dona', 'Vê, escreve o orçamento e telefona']]);
  assert.equal(d.ligacoes.length, 1);
});

test('the AI answers the questions of the first page that nobody answered, and only those', async () => {
  const p = novo();
  const c1 = cad(p).caixas.filter((x) => x.folha === 'pagina');
  marcar(p, c1[1].id, { marca: 'muda', resposta: 'A dona.' });
  Cad.pedirFolhas(p, '', ['pagina']);
  let pedido = null;
  await Cad.escrever({
    projectId: 'p1',
    gravar: async (fn) => fn(p),
    runPack: async (pack, { input }) => { pedido = input; return { result: { itens: [{ titulo: 'C1', texto: 'Perde-se a conta às bicicletas.', citacao: '' }, { titulo: 'C2', texto: 'Outra pessoa.' }, { titulo: 'C99', texto: 'Nada.' }] } }; },
  });
  const agora = cad(p).caixas.filter((x) => x.folha === 'pagina');
  assert.match(pedido.jaTem, /C1:/);
  assert.doesNotMatch(pedido.jaTem, /C2:/);
  assert.equal(agora.length, c1.length);
  assert.deepEqual([agora[0].texto, agora[0].de, agora[1].texto, agora[1].resposta], ['Perde-se a conta às bicicletas.', 'proposta', '', 'A dona.']);
  assert.ok(cadernoFolha.validate({ itens: [{ titulo: 'C1', texto: 'Sim.' }, { titulo: 'Outra', texto: 'Sim.' }] }, { input: { folha: 'pagina' } }).result.itens.length === 1);
});

test('the phases a new project is born with are not decisions', () => {
  const p = { id: 'p1', name: 'Oficina', requirements: [], clarificationQuestions: [], phases: ['Fase 1 - MVP validavel', 'Fase 2 - Operacao e relatorios', 'Fase 3 - Integracoes finais'].map((name, i) => ({ id: `F${i}`, name, deliverables: ['x'] })) };
  Cad.comecar(p, { plano: {}, quem: EU });
  assert.equal(Caderno.daFolha(cad(p), 'marcos').length, 0);
});

test('the client may answer several at once, and still changes nothing but answers', () => {
  const p = novo();
  const [a, b] = ['Uma', 'Duas'].map((titulo) => caixa(p, 'casos', { titulo }));
  const cliente = (args) => fazer(p, 'caderno_marcar_cliente', args, { nome: 'Rui', quemId: 'c1', agora: EU.agora }, true);
  assert.throws(() => cliente({ varias: [{ id: a, marca: 'fica' }] }), /não está partilhado/);
  fazer(p, 'caderno_partilhar', { sim: true });
  cliente({ varias: [{ id: a, marca: 'fica', titulo: 'Outra coisa' }, { id: b, marca: 'sai' }] });
  assert.deepEqual(Caderno.daFolha(cad(p), 'casos').map((x) => [x.titulo, x.marca, x.cliente]), [['Uma', 'fica', true], ['Duas', 'sai', true]]);
});

// ---- a sheet made with a stamp ---------------------------------------------------------------------
// Each of these came from a real notebook the AI wrote with the same mistakes, told here about a laundry.
const LAVANDARIA = '[project.md, Contexto]\nA lavagem custa 8 € por saco. Aceitam-se 40 sacos por dia. Não há recolha em casa.\n\n[Fase em curso, Hotéis]\nA carrinha recolhe em casa dos clientes, e os hotéis deixam a roupa todos os dias.';
const folhaDe = (folha, itens, mais = {}) => cadernoFolha.validate({ itens }, { input: { folha, plano: '', projecto: '', documentos: LAVANDARIA, ...mais } }).result.itens;

test('a clash is two parts of the material, each with its words: what is missing is not a clash', () => {
  const bom = { titulo: 'Recolhe-se a roupa em casa?', texto: 'Não há recolha em casa.', contra: 'A carrinha recolhe em casa dos clientes.', citacao: 'Não há recolha em casa', citacao2: 'A carrinha recolhe em casa dos clientes', opcoes: ['Só aos hotéis', 'A todos'] };
  assert.equal(folhaDe('choques', [bom]).length, 1);
  assert.equal(folhaDe('choques', [{ ...bom, contra: 'O plano não diz quem recolhe a roupa.', citacao2: '' }]).length, 0);
  assert.equal(folhaDe('choques', [{ ...bom, citacao2: bom.citacao }]).length, 0, 'the same words twice');
});

test('a value is the plan\'s only when the plan has it', () => {
  const [a, b] = folhaDe('numeros', [{ titulo: 'Sacos por dia', opcoes: ['40', '60'], plano: ['40'] }, { titulo: 'Clientes da lavandaria', opcoes: ['500', '1000'], plano: ['1000'] }]);
  assert.deepEqual([a.plano, b.plano], [['40'], []]);
});

test('the same answers everywhere, the same beginning, and a question of another sheet do not reach the client', () => {
  const iguais = ['Suspender', 'Limitar', 'Avisar'];
  assert.equal(folhaDe('abertas', [{ titulo: 'E se a carrinha avaria com a roupa dos hotéis?', opcoes: iguais }, { titulo: 'E se um saco de roupa se perde?', opcoes: iguais }]).length, 1);
  const quem = ['o preço do saco', 'a hora da carrinha', 'a roupa dos hotéis', 'os sacos por dia', 'a recolha em casa'].map((x) => ({ titulo: `Quem pode mudar ${x}?` }));
  assert.equal(folhaDe('perguntas', quem).length, 3);
  assert.equal(folhaDe('perguntas', quem.slice(0, 2), { ditas: ['Quem pode mudar o preço do saco?'] }).length, 1);
});

test('with the project in use, the AI reads its documents and is told what is live', () => {
  const montar = require('../lib/nova-ia').montar;
  const p = JSON.parse(JSON.stringify(require('../evals/_projectos.json').lavandaria_em_uso));
  p.id = 'p'; p.nova = nova.normalizar(p.nova);
  const { input } = montar(p, { pedido: 'caderno_folha', folha: 'abertas', sub: '' });
  assert.ok(input.emUso);
  assert.match(input.documentos, /a lavagem custa 8 €/);
  assert.match(input.documentos, /Quanto tempo se guarda a roupa que ninguém vem buscar\? 60 dias/);
  assert.match(cadernoFolha.change({ input }), /já está em uso/);
});

/** O que se vê num desenho de estados: nada por cima de nada. */
function choques(c) {
  const toca = (a, b, f = 0) => a[0] < b[2] - f && a[2] > b[0] + f && a[1] < b[3] - f && a[3] > b[1] + f;
  const caixas = c.caixas.map((b) => [b.x, b.y, b.x + c.w, b.y + c.h]);
  const trocos = c.setas.flatMap((s, i) => s.pontos.slice(1).map((q, k) => { const p = s.pontos[k]; return { i, deitada: p[1] === q[1], r: [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])] }; }));
  const ditos = c.setas.map((s) => s.caixa).filter(Boolean);
  const out = [];
  for (const [i, a] of caixas.entries()) for (const b of caixas.slice(i + 1)) if (toca(a, b)) out.push('caixa em caixa');
  for (const t of trocos) for (const b of caixas) if (toca([t.r[0] - 0.5, t.r[1] - 0.5, t.r[2] + 0.5, t.r[3] + 0.5], b, 1)) out.push(`a seta ${t.i} atravessa uma caixa`);
  for (const [k, t] of trocos.entries()) for (const u of trocos.slice(k + 1)) if (t.i !== u.i && t.deitada === u.deitada && toca([t.r[0] - 1, t.r[1] - 1, t.r[2] + 1, t.r[3] + 1], [u.r[0] - 1, u.r[1] - 1, u.r[2] + 1, u.r[3] + 1], 0.5)) out.push(`a seta ${t.i} anda por cima da ${u.i}`);
  for (const [i, a] of ditos.entries()) { for (const b of [...caixas, ...ditos.slice(i + 1)]) if (toca(a, b)) out.push('texto tapado'); for (const t of trocos) if (toca(a, [t.r[0] - 1, t.r[1] - 1, t.r[2] + 1, t.r[3] + 1])) out.push('seta por cima de um texto'); }
  return out;
}
const AULA = 'Rascunho -> Publicada: professor publica\nPublicada -> Reservada: aluno reserva\nReservada -> Paga: aluno paga\nPaga -> A decorrer: chega a hora\nA decorrer -> Dada: termina\nReservada -> Expirou: não pagou a tempo\nPaga -> Cancelada: por quem? até quando?\nA decorrer -> Interrompida: falhou a net\nInterrompida -> A decorrer, devolve tempo: Recuperada\nInterrompida -> A recuperar: Falhou a aplicação\nA recuperar -> A decorrer: recuperada a aula, mesmo link\nA recuperar -> Interrompida pela App: falhou A recuperação\nInterrompida pela App -> Remarcada: Sugere nova marcação\nInterrompida pela App -> Cancelada: Não aceitou nova marcação, extorno ao aluno do valor pago';

test('os estados desenham-se sem uma seta, uma caixa ou um texto por cima de outro', () => {
  const c = Estados.cena(Estados.deLinhas(AULA));
  assert.deepEqual(choques(c), []);
  const de = (n) => c.caixas.find((b) => b.nome === n);
  assert.equal(de('Interrompida').y, de('Cancelada').y);
  assert.notEqual(de('A recuperar').x, de('A decorrer, devolve tempo').x, 'dois desvios do mesmo estado ficam lado a lado');
  assert.equal(c.setas.at(-1).linhas.join(' '), 'Não aceitou nova marcação, extorno ao aluno do valor pago', 'o texto não se corta');
  // Uma seta ainda sem dono também precisa de lugar para a pergunta.
  assert.equal(Estados.cena(Estados.deLinhas('A -> B'), { vazio: 'Quem?' }).setas[0].linhas[0], 'Quem?');
});

test('nem com desenhos ao acaso, cheios de voltas', () => {
  let x = 7; const ao = (n) => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor((x / 2147483648) * n); };
  const PAL = ['o cliente paga', 'passou o prazo', 'falhou', 'alguém da equipa confirma que está tudo certo', '', 'desistiu', 'volta a tentar mais tarde'];
  const maus = [];
  for (let k = 0; k < 400; k += 1) {
    const n = 3 + ao(9); const l = [];
    for (let i = 1; i < n; i += 1) l.push({ de: `Estado ${ao(i)}`, para: `Estado ${i}`, quando: PAL[ao(7)] });
    for (let i = 0; i < ao(6); i += 1) l.push({ de: `Estado ${ao(n)}`, para: `Estado ${ao(n)}`, quando: PAL[ao(7)] });
    const p = Estados.normalizar(l);
    const m = choques(Estados.cena(p));
    if (m.length) maus.push([k, p.length, [...new Set(m)].join(', ')]);
  }
  assert.deepEqual(maus.slice(0, 8), [], `${maus.length} de 400`);
});
