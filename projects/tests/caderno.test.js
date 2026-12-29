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
