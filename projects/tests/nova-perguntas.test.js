/** As perguntas do livro no sítio onde se decide: a lista antes do código, as regras, as etiquetas, a seta ao contrário e os sinais. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const nova = require('../lib/nova');
const C4 = require('../public/nova/c4');
const Ideias = require('../public/nova/ideias');

const projecto = (mais = {}) => ({ id: 'p1', name: 'Salão', projectType: 'interno', clientName: '', requirements: [], documents: [], meetingMinutes: [], clarificationQuestions: [], workItems: [], ...mais });
const fazer = (p, op, args = {}) => nova.aplicar(p, { op, args }, { nome: 'Ana', agora: '2026-12-28T10:00:00.000Z' });
const ponto = (p, id) => { const x = nova.pronto(p); return [...x.agora, ...x.espera].find((y) => y.id === id); };

/** Marcações usa o WhatsApp directamente. */
function salao() {
  const p = projecto();
  const app = fazer(p, 'bloco_criar', { nome: 'Marcações', frase: 'guarda as horas', tipo: 'aplicacao' }).id;
  const wa = fazer(p, 'bloco_criar', { nome: 'WhatsApp', tipo: 'externo' }).id;
  const dona = fazer(p, 'bloco_criar', { nome: 'Dona', tipo: 'pessoa' }).id;
  fazer(p, 'ligacao_trocar', { de: app, para: wa, frase: 'avisa a dona' });
  fazer(p, 'ligacao_trocar', { de: dona, para: app });
  return { p, app, wa, dona };
}

describe('pronto para construir', () => {
  it('num projecto vazio faltam as cinco, e cada uma diz onde se resolve', () => {
    const x = nova.pronto(projecto());
    assert.deepEqual([x.feitas, x.agora.length, x.pronto], [0, 5, false]);
    for (const y of [...x.agora, ...x.espera]) assert.ok(y.nome && y.desc && y.ir, y.id);
  });

  it('conta o que se escreveu em qualquer página, até às cinco', () => {
    const { p, app } = salao();
    assert.equal(ponto(p, 'P3').ok, true, 'a pessoa está ligada ao que usa');
    fazer(p, 'canvas_responder', { bloco: 'valor', texto: 'Duas pessoas à mesma hora.' });
    fazer(p, 'canvas_responder', { bloco: 'sucesso', texto: 'Nenhuma em três meses.' });
    assert.match(ponto(p, 'P1').desc, /em uso/);
    fazer(p, 'canvas_usar', {});
    fazer(p, 'ponto_guardar', { id: 'comprar', texto: 'Vimos duas, nenhuma bloqueia horas.' });
    assert.deepEqual([ponto(p, 'P1').ok, ponto(p, 'P2').ok], [true, true]);
    fazer(p, 'bloco_editar', { id: app, papel: 'regra' });
    assert.match(ponto(p, 'P4').desc, /ferramenta/);
    const seta = C4.alertas(nova.ler(p))[0];
    fazer(p, 'tradutor_meter', { de: seta.de, para: seta.para });
    fazer(p, 'desenho_guardar', { motivo: 'primeira' });
    assert.equal(ponto(p, 'P4').ok, true);
    fazer(p, 'regra_guardar', { texto: 'Cada hora é só de uma pessoa', quem: 'a dona' });
    p.requirements = [{ id: 'req_1', title: 'Marcar uma hora', type: 'functional', status: 'approved' }];
    assert.deepEqual([nova.pronto(p).feitas, nova.pronto(p).pronto], [5, true]);
    assert.ok(nova.pronto(p).espera.some((x) => !x.ok), 'o resto pode esperar, e não trava');
  });
});

describe('as regras do negócio', () => {
  it('vão no princípio do que a IA recebe, com o que a tarefa serve', () => {
    const p = projecto({ workItems: [{ id: 't1', title: 'Marcar' }] });
    assert.deepEqual(Object.keys(nova.desenhoDaTarefa(p, 't1')), ['principios'], 'um projecto vazio só leva os princípios');
    fazer(p, 'regra_guardar', { texto: 'Cada hora é só de uma pessoa' });
    fazer(p, 'servir', { tarefa: 't1', serve: 'Marcar uma hora' });
    const d = nova.desenhoDaTarefa(p, 't1');
    assert.match(d.regrasDoNegocio, /Cada hora é só de uma pessoa/);
    assert.match(d.serve, /Marcar uma hora/);
    assert.equal(Object.keys(d)[0], 'regrasDoNegocio');
  });

  it('não se repetem, e uma apagada volta do lixo', () => {
    const p = projecto();
    const { id } = fazer(p, 'regra_guardar', { texto: 'Só a dona bloqueia horas' });
    assert.throws(() => fazer(p, 'regra_guardar', { texto: 'só a dona bloqueia horas' }), /já está escrita/);
    const { anular } = fazer(p, 'regra_apagar', { id });
    assert.equal(p.nova.regras.length, 0);
    fazer(p, 'recuperar', { id: anular });
    assert.equal(p.nova.regras[0].texto, 'Só a dona bloqueia horas');
  });

  it('um requisito com a etiqueta de regra conta como regra', () => {
    const p = projecto({ requirements: [{ id: 'req_1', title: 'Cada hora é só de uma pessoa', type: 'functional' }] });
    fazer(p, 'rotulo_guardar', { chave: 'req_1', etiqueta: 'regra', quem: 'a dona' });
    assert.deepEqual(nova.regrasDe(p).map((r) => [r.texto, r.quem, r.requisito]), [['Cada hora é só de uma pessoa', 'a dona', true]]);
    assert.throws(() => fazer(p, 'rotulo_guardar', { chave: 'req_1', etiqueta: 'outra' }), /desconhecida/);
  });

  it('um número novo no repositório leva a etiqueta, e quem o serve continua a servi-lo', () => {
    const p = projecto();
    fazer(p, 'rotulo_guardar', { chave: 'agenda/FR-1', etiqueta: 'caso', quem: 'a dona' });
    fazer(p, 'rotulo_guardar', { chave: 'agenda/NFR-1', etiqueta: 'tecnologia', serve: 'agenda/FR-1' });
    fazer(p, 'rotulo_guardar', { chave: 'agenda/FR-9', antes: 'agenda/FR-1' });
    assert.deepEqual(p.nova.rotulos, { 'agenda/NFR-1': { etiqueta: 'tecnologia', quem: '', serve: 'agenda/FR-9' }, 'agenda/FR-9': { etiqueta: 'caso', quem: 'a dona', serve: '' } });
  });
});

describe('a seta ao contrário', () => {
  it('só pergunta quando uma regra precisa de uma ferramenta, e um tradutor resolve', () => {
    const { p, app, wa } = salao();
    assert.equal(C4.alertas(nova.ler(p)).length, 0, 'sem papel dito, não se acusa ninguém');
    fazer(p, 'bloco_editar', { id: app, papel: 'regra' });
    assert.deepEqual(C4.alertas(nova.ler(p)).map((a) => [a.de, a.para]), [[app, wa]]);
    const { id } = fazer(p, 'tradutor_meter', { de: app, para: wa });
    assert.equal(C4.alertas(nova.ler(p)).length, 0);
    const l = p.nova.ligacoes.map((x) => [x.de, x.para]);
    assert.ok(l.some(([a, b]) => a === id && b === app) && l.some(([a, b]) => a === id && b === wa));
  });

  it('«Está certo assim» pede o motivo, e não volta a perguntar', () => {
    const { p, app } = salao();
    fazer(p, 'bloco_editar', { id: app, papel: 'regra' });
    const { chave } = C4.alertas(nova.ler(p))[0];
    assert.throws(() => fazer(p, 'pergunta_fechar', { chave, motivo: true }), /porque/);
    fazer(p, 'pergunta_fechar', { chave, motivo: true, resposta: 'É uma demonstração.' });
    assert.equal(C4.alertas(nova.ler(p)).length, 0);
  });

  it('o papel só vive no ecrã do quadro: guardar o quadro não o muda', () => {
    const { p, app } = salao();
    fazer(p, 'bloco_editar', { id: app, papel: 'regra' });
    const q = C4.paraQuadro(p.nova, { lente: 'apps', nome: 'Salão' });
    assert.equal(q.components.find((c) => c.id === app).caption, 'Regra do negócio');
    assert.ok(q.connections.some((c) => c.alerta));
    const t = JSON.stringify(q);
    assert.equal(C4.mudancas(t, t, { n: p.nova, lente: 'apps', mapa: {}, contorno: 'Salão' }), null);
  });
});

describe('as decisões que voltam', () => {
  it('um problema acorda-as, e um ciclo fechado só as que alguém disse', () => {
    const p = projecto();
    fazer(p, 'adiar', { titulo: 'Que base de dados?', sinal: 'mais do que um salão' });
    fazer(p, 'adiar', { titulo: 'Que email?', sinal: 'mil clientes' });
    const [email, base] = p.nova.adiadas;
    assert.equal(base.perguntar, false);
    fazer(p, 'problema_criar', { titulo: 'Está lento' });
    assert.ok(p.nova.adiadas.every((d) => d.perguntar));
    fazer(p, 'adiada_ainda', { id: base.id });
    const { id } = fazer(p, 'ciclo_criar', { meta: 'Marcar' });
    fazer(p, 'ciclo_fechar', { id, licao: 'à noite', custou: 'a hora de abertura', cedo: 'o email', acordou: [base.id], ainda: [email.id] });
    assert.deepEqual(p.nova.adiadas.map((d) => d.perguntar), [false, true]);
    assert.deepEqual(p.nova.revisoes.map((r) => r.pagina).sort(), ['Canvas', 'Decisões', 'Desenho']);
    fazer(p, 'adiada_acordar', { id: base.id });
    assert.equal(p.nova.adiadas.length, 1);
  });

  it('procurar mais muda as opções, e guarda o que se perguntou', () => {
    const p = projecto();
    const { id } = fazer(p, 'decisao_abrir', { titulo: 'Como avisar?', certeza: 'baixa', falta: 'quantas mensagens', opcoes: [{ nome: 'WhatsApp', ganha: 'a', custa: 'b' }, { nome: 'Esperar', esperar: true, ganha: 'a', custa: 'b' }] });
    fazer(p, 'decisao_melhorar', { id, pergunta: 'qst_1' });
    fazer(p, 'decisao_melhorar', { id, certeza: 'alta', opcoes: [{ nome: 'Email', ganha: 'a', custa: 'b', fontes: [{ titulo: 'x', url: 'javascript:alert(1)' }, { titulo: 'y', url: 'https://exemplo.pt' }] }, { nome: 'Esperar', esperar: true, ganha: 'a', custa: 'b' }] });
    const [d] = p.nova.abertas;
    assert.deepEqual([d.certeza, d.falta, d.perguntas, d.opcoes[0].nome, d.opcoes[0].fontes.length, d.opcoes[1].esperar], ['alta', 'quantas mensagens', ['qst_1'], 'Email', 1, true]);
  });
});

describe('as ideias do livro', () => {
  it('cada uma tem a pergunta, o porquê, um exemplo e uma página da plataforma', () => {
    const paginas = ['Hoje', 'Canvas', 'Requisitos', 'Desenho', 'Decisões', 'Plano', 'Trabalho', 'Publicar', 'Observar', 'Biblioteca', 'Definições'];
    assert.equal(new Set(Ideias.IDEIAS.map((i) => i.id)).size, Ideias.IDEIAS.length);
    for (const i of Ideias.IDEIAS) {
      assert.ok(i.ideia && i.pergunta.endsWith('?') && i.porque && i.exemplo && i.livro && paginas.includes(i.pag), i.id);
      assert.doesNotMatch(`${i.ideia}${i.pergunta}${i.porque}${i.exemplo}`, /[—•]/, i.id);
    }
  });

  it('as que as páginas usam existem mesmo', () => {
    const pasta = path.join(__dirname, '..', 'public', 'nova');
    const codigo = fs.readdirSync(pasta).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(pasta, f), 'utf8')).join('\n');
    const usadas = [...codigo.matchAll(/(?:\bpq|pergunto|pergunta1|ideia)\('(\w+)'\)|porque: '(\w+)'|id: '(\w+)', tipo: 'ideia'/g)].map((m) => m[1] || m[2] || m[3]);
    assert.ok(usadas.length > 30);
    for (const id of usadas) assert.ok(Ideias.de(id), id);
  });

  it('uma ferramenta na frase, e a frase sem ela', () => {
    assert.deepEqual(Ideias.ferramentasEm('Avisar a dona por WhatsApp'), ['WhatsApp']);
    assert.equal(Ideias.semFerramenta('Avisar a dona por WhatsApp', 'WhatsApp'), 'Avisar a dona');
    assert.deepEqual(Ideias.ferramentasEm('Marcar uma hora livre'), []);
    assert.ok(Ideias.pareceRegra('Cada hora é só de uma pessoa'));
    assert.ok(!Ideias.pareceRegra('Marcar uma hora'));
  });

  it('a casa muda uma pergunta, ou desliga-a', () => {
    nova.definirCasa({ livro: { regra: { pergunta: 'E com papel?' }, caro: { desligada: true }, inventada: { pergunta: 'x' } } });
    const { livro } = nova.verCasa();
    assert.deepEqual(Object.keys(livro).sort(), ['caro', 'regra']);
    assert.equal(Ideias.de('regra', livro).pergunta, 'E com papel?');
    assert.equal(Ideias.de('caro', livro).desligada, true);
    nova.definirCasa({});
  });
});

describe('melhorar um texto com a IA', () => {
  const { PACKS } = require('../lib/prompt-packs');
  const Padroes = require('../public/nova/padroes');
  const pack = PACKS.melhorar_texto;
  const input = { titulo: 'Uma regra', projecto: 'Salão.', campos: [{ id: '0', nome: 'A regra', padrao: 'regra', texto: 'nao pode haver 2 pessoas na msm hora' }, { id: '1', nome: 'Pronto quando', padrao: 'pronto', texto: 'avisa\nfica igual' }] };

  it('leva a forma de cada campo, e o texto da pessoa separado das instruções', () => {
    const t = pack.change({ input });
    assert.ok(t.includes(Padroes.PADROES.regra.forma) && t.includes(Padroes.PADROES.pronto.forma));
    assert.match(t, /<<<\nnao pode haver 2 pessoas na msm hora\n>>>/);
    assert.ok(pack.inputError({ input: { campos: [] } }));
  });

  it('só devolve campos que se pediram, uma vez cada, e guarda as linhas', () => {
    const { result } = pack.validate({ itens: [{ id: 0, proposta: ' Cada hora  é só de uma pessoa. ', falta: '' }, { id: '0', proposta: 'outra' }, { id: '7', proposta: 'inventado' }, { id: 'Campo 1', proposta: 'Avisa.\n\nFica igual.', falta: 'Quem é avisado?' }] }, { input });
    assert.deepEqual(result.itens, [{ id: '0', proposta: 'Cada hora é só de uma pessoa.', falta: '' }, { id: '1', proposta: 'Avisa.\nFica igual.', falta: 'Quem é avisado?' }]);
    assert.deepEqual(pack.validate(null, { input }).result.itens, []);
  });

  it('os padrões que as janelas usam existem, e uma lista de pastas não se arruma', () => {
    const pasta = path.join(__dirname, '..', 'public', 'nova');
    const codigo = fs.readdirSync(pasta).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(pasta, f), 'utf8')).join('\n');
    const usados = [...codigo.matchAll(/padrao: '(\w+)'/g)].map((m) => m[1]);
    assert.ok(usados.length > 15);
    for (const u of usados) assert.ok(Padroes.PADROES[u], u);
    assert.equal(Padroes.doCampo({ id: 'ficheiros', tipo: 'texto' }), '');
    assert.equal(Padroes.doCampo({ id: 'versao' }), '');
    assert.equal(Padroes.doCampo({ id: 'motivo', tipo: 'texto' }), 'motivo');
  });
});
