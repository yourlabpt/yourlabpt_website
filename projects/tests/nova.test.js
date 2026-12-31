/**
 * Nova plataforma: one list of blocks behind every drawing, a canvas that keeps a version
 * in use beside its draft, a trash that gives back exactly what it took, and a comparison
 * with the code that only claims what it read.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const nova = require('../lib/nova');
const codeMap = require('../lib/code-map');

const projecto = (over = {}) => ({ id: 'prj_1', name: 'Loja', projectType: 'interno', ...over });
const fazer = (p, op, args = {}, rev) => nova.aplicar(p, { op, args, rev }, { nome: 'Ana', agora: '2026-12-23T10:00:00.000Z' });

describe('subprojectos', () => {
  it('nasce com um bloco no desenho, e o nome é o mesmo nos dois lados', () => {
    const p = projecto();
    const { id } = fazer(p, 'sub_criar', { nome: 'Agenda', pasta: './src/agenda/' });
    const bloco = p.nova.blocos.find((b) => b.sub === id);
    assert.equal(bloco.nome, 'Agenda');
    assert.deepEqual(bloco.ficheiros, ['src/agenda']);
    fazer(p, 'bloco_editar', { id: bloco.id, nome: 'Calendário' });
    assert.equal(p.nova.subs[0].nome, 'Calendário');
    fazer(p, 'sub_editar', { id, nome: 'Agenda' });
    assert.equal(p.nova.blocos[0].nome, 'Agenda');
  });

  it('vai para o lixo e volta com as etiquetas e o canvas', () => {
    const p = projecto();
    const { id } = fazer(p, 'sub_criar', { nome: 'Agenda' });
    fazer(p, 'etiquetar', { sub: id, ids: ['witem_1'] });
    fazer(p, 'canvas_responder', { sub: id, bloco: 'para', texto: 'O dono' });
    const { anular } = fazer(p, 'sub_apagar', { id });
    assert.equal(p.nova.subs.length, 0);
    assert.deepEqual(p.nova.etiquetas, {});
    fazer(p, 'recuperar', { id: anular });
    assert.equal(p.nova.etiquetas.witem_1, id);
    assert.equal(p.nova.canvas[id].rascunho.respostas.para.texto, 'O dono');
    assert.equal(p.nova.blocos[0].sub, id);
  });
});

describe('o desenho', () => {
  const montar = () => {
    const p = projecto();
    const a = fazer(p, 'bloco_criar', { nome: 'Agenda' }).id;
    const b = fazer(p, 'bloco_criar', { nome: 'Atendimento' }).id;
    const c = fazer(p, 'bloco_criar', { nome: 'Pessoas' }).id;
    return { p, a, b, c };
  };

  it('avisa quando uma ligação fecha um círculo, mesmo passando por outros', () => {
    const { p, a, b, c } = montar();
    assert.equal(fazer(p, 'ligacao_trocar', { de: a, para: b }).circulo, false);
    fazer(p, 'ligacao_trocar', { de: b, para: c });
    assert.equal(fazer(p, 'ligacao_trocar', { de: c, para: a }).circulo, true);
    assert.equal(nova.circulos(p.nova.ligacoes).length, 3);
    fazer(p, 'ligacao_trocar', { de: c, para: a });
    assert.deepEqual(nova.circulos(p.nova.ligacoes), []);
  });

  it('apagar um bloco leva o que está dentro, e recuperar traz tudo', () => {
    const { p, a, b } = montar();
    fazer(p, 'bloco_criar', { nome: 'Leitor', pai: a });
    fazer(p, 'ligacao_trocar', { de: b, para: a });
    const pes = fazer(p, 'pessoa_criar', { nome: 'Dono' }).id;
    fazer(p, 'pessoa_editar', { id: pes, acessos: { [a]: 'gere', inventado: 'x' } });
    assert.deepEqual(p.nova.pessoas[0].acessos, { [a]: 'gere' });
    const antes = JSON.stringify([p.nova.blocos.map((x) => x.id).sort(), p.nova.ligacoes, p.nova.pessoas]);
    const { anular } = fazer(p, 'bloco_apagar', { id: a });
    assert.equal(p.nova.blocos.length, 2);
    assert.equal(p.nova.ligacoes.length, 0);
    fazer(p, 'recuperar', { id: anular });
    assert.equal(JSON.stringify([p.nova.blocos.map((x) => x.id).sort(), p.nova.ligacoes, p.nova.pessoas]), antes);
  });

  it('guarda versões com motivo e volta a uma delas', () => {
    const { p, a, b } = montar();
    fazer(p, 'ligacao_trocar', { de: b, para: a });
    assert.throws(() => fazer(p, 'desenho_guardar', {}), /porque mudou/);
    fazer(p, 'desenho_guardar', { motivo: 'Primeira' });
    fazer(p, 'ligacao_trocar', { de: b, para: a });
    fazer(p, 'bloco_criar', { nome: 'Extra' });
    fazer(p, 'desenho_repor', { v: 1 });
    assert.equal(p.nova.ligacoes.length, 1);
    assert.equal(p.nova.blocos.length, 3);
    assert.equal(p.nova.lixo[0].nome, 'Extra');
  });
});

describe('o canvas', () => {
  it('melhora-se num rascunho, sem mexer na versão em uso', () => {
    const p = projecto();
    fazer(p, 'canvas_responder', { bloco: 'clientes', texto: 'Cabeleireiros' });
    fazer(p, 'canvas_usar');
    fazer(p, 'canvas_responder', { bloco: 'clientes', texto: 'Consultores' });
    assert.equal(p.nova.canvas[''].emUso.respostas.clientes.texto, 'Cabeleireiros');
    assert.throws(() => fazer(p, 'canvas_usar'), /porque mudou/);
    fazer(p, 'canvas_usar', { motivo: 'Uma conversa' });
    assert.equal(p.nova.canvas[''].emUso.v, 2);
    assert.equal(p.nova.canvas[''].anteriores[0].v, 1);
    assert.deepEqual(p.nova.revisoes.map((r) => r.pagina), ['Requisitos', 'Desenho', 'Plano']);
  });

  it('não aceita «provado» sem dizer quem o disse', () => {
    const p = projecto();
    assert.throws(() => fazer(p, 'canvas_responder', { bloco: 'clientes', prova: 'provado' }), /Quem o disse/);
    fazer(p, 'canvas_responder', { bloco: 'clientes', texto: 'x', prova: 'provado', quem: 'A Rita: «perco dois por semana»' });
  });

  it('pergunta coisas diferentes a um projecto de cliente', () => {
    assert.equal(nova.perguntasDe(projecto({ projectType: 'ideia' }), '')[0].id, 'problema');
    assert.equal(nova.perguntasDe(projecto(), 'sub_1').length, 3);
  });
});

describe('ciclos, publicação e lixo', () => {
  it('um ciclo de cada vez, e a lição volta ao canvas', () => {
    const p = projecto();
    const { id } = fazer(p, 'ciclo_criar', { meta: 'Marcar pelo chat' });
    assert.throws(() => fazer(p, 'ciclo_criar', { meta: 'Outra' }), /em curso/);
    assert.throws(() => fazer(p, 'ciclo_fechar', { id }), /aprendeu/);
    fazer(p, 'ciclo_fechar', { id, licao: 'Ninguém marca à noite', cumprida: true });
    assert.equal(p.nova.revisoes[0].pagina, 'Canvas');
  });

  it('não regista produção sem a lista confirmada', () => {
    const p = projecto();
    assert.throws(() => fazer(p, 'publicacao_registar', { versao: '1', ambiente: 'producao' }), /confirmar/);
    const certa = { versao: '1', ambiente: 'producao', confirmacoes: nova.CONFIRMACOES };
    // Pessoas reais: o que ficou por decidir decide-se antes, ou alguém diz porque não.
    assert.throws(() => fazer(p, 'publicacao_registar', certa), /pessoas reais/);
    fazer(p, 'publicacao_registar', { versao: '1', ambiente: 'teste' });
    fazer(p, 'publicacao_registar', { ...certa, porDecidir: 'Só entra a nossa equipa.' });
    assert.equal(p.nova.publicacoes[0].porDecidir, 'Só entra a nossa equipa.');
    fazer(p, 'ponto_guardar', { id: 'seguranca', texto: 'Só a dona entra.' });
    fazer(p, 'ponto_guardar', { id: 'dados', texto: 'Nome e telefone, um ano.' });
    fazer(p, 'publicacao_registar', { ...certa, versao: '2' });
  });

  it('um documento volta à posição e ao subprojecto onde estava', () => {
    const p = projecto({ documents: [{ id: 'a', title: 'A' }, { id: 'b', title: 'B' }, { id: 'c', title: 'C' }] });
    const sub = fazer(p, 'sub_criar', { nome: 'X' }).id;
    fazer(p, 'etiquetar', { sub, ids: ['b'] });
    const { anular } = fazer(p, 'apagar', { tipo: 'documento', id: 'b' });
    assert.deepEqual(p.documents.map((d) => d.id), ['a', 'c']);
    fazer(p, 'recuperar', { id: anular });
    assert.deepEqual(p.documents.map((d) => d.id), ['a', 'b', 'c']);
    assert.equal(p.nova.etiquetas.b, sub);
  });

  it('o que passou de 30 dias no lixo sai na mudança seguinte', () => {
    const p = projecto({ documents: [{ id: 'a', title: 'A' }] });
    nova.aplicar(p, { op: 'apagar', args: { tipo: 'documento', id: 'a' } }, { agora: '2026-10-01T00:00:00.000Z' });
    fazer(p, 'sub_criar', { nome: 'X' });
    assert.equal(p.nova.lixo.length, 0);
  });

  it('recusa escrever por cima do que outra pessoa mudou', () => {
    const p = projecto();
    fazer(p, 'sub_criar', { nome: 'A' }, 0);
    assert.throws(() => fazer(p, 'sub_criar', { nome: 'B' }, 0), (e) => e.status === 409);
    assert.throws(() => fazer(p, 'constructor'), /desconhecida/);
  });
});

describe('o desenho ao lado do código', () => {
  const blocos = [
    { id: 'ag', nome: 'Agenda', tipo: 'aplicacao', ficheiros: ['src/agenda'] },
    { id: 'at', nome: 'Atendimento', tipo: 'aplicacao', ficheiros: ['src/atendimento'] },
    { id: 'tm', nome: 'Horas', tipo: 'base', ficheiros: ['src/agenda/tempo.js'] },
    { id: 'pe', nome: 'Pessoas', tipo: 'gestao', ficheiros: [] },
  ];
  const files = [
    { path: 'src/agenda/index.js', content: "const t = require('./tempo');\nconst a = require('../atendimento');\n" },
    { path: 'src/agenda/tempo.js', content: '' },
    { path: 'src/atendimento/index.js', content: "\nconst t = require('../agenda/tempo');\nconst g = require('../agenda');\nrequire('express');\n" },
  ];
  it('mostra o que falta com o ficheiro e a linha, o que sobra e os círculos', () => {
    const r = nova.comparar(blocos, [{ de: 'at', para: 'ag' }, { de: 'tm', para: 'at' }], files, codeMap);
    assert.equal(r.certas, 1);
    assert.deepEqual(r.sobram, [{ de: 'tm', para: 'at' }]);
    const falta = r.faltam.find((l) => l.de === 'ag' && l.para === 'at');
    assert.deepEqual(falta.onde, [{ ficheiro: 'src/agenda/index.js', linha: 2 }]);
    assert.equal(falta.circulo, true);
    // The longest path wins: tempo.js is its own block, not part of Agenda.
    assert.ok(r.faltam.some((l) => l.de === 'at' && l.para === 'tm'));
    assert.deepEqual(r.semFicheiros, ['pe']);
  });

  it('traz as peças de um diagrama sem repetir as que já existem', () => {
    const p = projecto();
    fazer(p, 'bloco_criar', { nome: 'Agenda' });
    const d = { components: [{ id: 'a', label: 'agenda', type: 'backend', sources: [{ path: 'src/agenda/' }] }, { id: 's', label: 'Stripe', type: 'external' }], connections: [{ from: 'a', to: 's', label: 'cobra' }] };
    assert.match(fazer(p, 'blocos_importar', nova.deArchify(d)).aviso, /1 blocos novos, 1 já/);
    assert.deepEqual(p.nova.blocos[0].ficheiros, ['src/agenda']);
    assert.equal(p.nova.blocos[1].tipo, 'externo');
    assert.equal(p.nova.ligacoes.length, 1);
  });
});

it('um cliente não vê o desenho, o lixo nem o canvas', () => {
  const p = projecto({ members: [{ userId: 'u1', role: 'client' }] });
  fazer(p, 'bloco_criar', { nome: 'Segredo' });
  fazer(p, 'sub_criar', { nome: 'Agenda', pasta: 'src/Segredo' });
  const visto = nova.paraQuemVe(p, { id: 'u1', role: 'client' });
  assert.equal(visto.cliente, true);
  assert.doesNotMatch(JSON.stringify(visto), /Segredo/);
});

it('a deleted task and a deleted requirement come back whole; a task the AI holds does not go', () => {
  const p = projecto();
  p.workItems = [{ id: 'witem_a', title: 'Avisar cedo', descriptionMarkdown: 'Ao fim de duas horas', status: 'planned' }, { id: 'witem_b', title: 'Na fila', status: 'ready', forClaude: true }];
  p.requirements = [{ id: 'FR-001', title: 'Marcar pelo chat' }];
  const t = nova.aplicar(p, { op: 'apagar', args: { tipo: 'tarefa', id: 'witem_a' } }, {});
  const r = nova.aplicar(p, { op: 'apagar', args: { tipo: 'requisito', id: 'FR-001' } }, {});
  assert.equal(p.workItems.length, 1);
  assert.equal(p.requirements.length, 0);
  assert.throws(() => nova.aplicar(p, { op: 'apagar', args: { tipo: 'tarefa', id: 'witem_b' } }, {}), /fila/);
  nova.aplicar(p, { op: 'recuperar', args: { id: t.anular } }, {});
  nova.aplicar(p, { op: 'recuperar', args: { id: r.anular } }, {});
  assert.equal(p.workItems.find((x) => x.id === 'witem_a').descriptionMarkdown, 'Ao fim de duas horas');
  assert.equal(p.workItemTombstones.length, 0);
  assert.equal(p.requirements[0].title, 'Marcar pelo chat');
});

it('a block becomes a subproject instead of being drawn twice', () => {
  const p = projecto();
  const b = nova.aplicar(p, { op: 'bloco_criar', args: { nome: 'Agenda', frase: 'O que tem hora' } }, {});
  const s = nova.aplicar(p, { op: 'sub_criar', args: { nome: 'Agenda', bloco: b.id } }, {});
  assert.equal(p.nova.blocos.length, 1);
  assert.equal(p.nova.blocos[0].sub, s.id);
});

describe('a crítica da IA ao desenho', () => {
  const packs = require('../lib/prompt-packs');
  const desenhado = () => {
    const p = projecto();
    const a = fazer(p, 'bloco_criar', { nome: 'Agenda', frase: 'Guarda as horas' }).id;
    const b = fazer(p, 'bloco_criar', { nome: 'Avisos', frase: 'Avisa o dono' }).id;
    return { p, a, b };
  };

  it('só olha depois de o engenheiro desenhar: blocos, frases e ligações', () => {
    const { p, a, b } = desenhado();
    assert.match(nova.faltaParaCriticar(projecto()), /Desenhe primeiro/);
    assert.match(nova.faltaParaCriticar(p), /Ligue primeiro/);
    fazer(p, 'ligacao_trocar', { de: a, para: b });
    assert.equal(nova.faltaParaCriticar(p), '');
    fazer(p, 'bloco_editar', { id: b, frase: '' });
    assert.match(nova.faltaParaCriticar(p), /«Avisos»/);
  });

  it('deita fora blocos inventados e respostas que não são perguntas', () => {
    const { result, dropped } = packs.PACKS.criticar_desenho.validate({ forte: 'Nomes claros.', perguntas: [
      { tipo: 'circulo', blocos: ['a', 'inventado'], pergunta: 'Quem avisa quem?', porque: 'Os dois ligam-se.' },
      { tipo: 'falta', blocos: ['inventado'], pergunta: 'E isto?', porque: 'x' },
      { tipo: 'falta', blocos: ['a'], pergunta: 'Use uma fila.', porque: 'x' },
    ] }, { input: { ids: ['a', 'b'] } });
    assert.equal(dropped, 2);
    assert.deepEqual(result.perguntas[0].blocos, ['a']);
  });

  it('o que se respondeu fica, vai no pedido seguinte, e nota que o desenho mudou', () => {
    const { p, a, b } = desenhado();
    fazer(p, 'ligacao_trocar', { de: a, para: b });
    const pergunta = { tipo: 'nome', blocos: [a], pergunta: 'O nome chega?', porque: 'Agenda.' };
    nova.aplicar(p, { op: 'criticas_guardar', args: { pai: '', perguntas: [pergunta, pergunta], forte: 'Simples.' } }, { doServidor: true });
    const id = p.nova.criticas[0].id;
    assert.throws(() => fazer(p, 'critica_responder', { id, estado: 'certo' }), /porque está certo/);
    fazer(p, 'critica_responder', { id, estado: 'certo', resposta: 'é o nome que o cliente usa' });
    assert.match(nova.paraCriticar(p), /é o nome que o cliente usa/);
    nova.aplicar(p, { op: 'criticas_guardar', args: { pai: '', perguntas: [] } }, { doServidor: true });
    assert.equal(p.nova.criticas.length, 1);
    const antes = nova.paraQuemVe(p, { id: 'x', role: 'super_admin' });
    assert.equal(antes.impressoes.topo, antes.pareceres.topo.desenho);
    fazer(p, 'bloco_editar', { id: b, x: 400 });
    assert.equal(nova.paraQuemVe(p, { id: 'x', role: 'super_admin' }).impressoes.topo, antes.pareceres.topo.desenho);
    fazer(p, 'bloco_editar', { id: b, nome: 'Recados' });
    assert.notEqual(nova.paraQuemVe(p, { id: 'x', role: 'super_admin' }).impressoes.topo, antes.pareceres.topo.desenho);
  });

  it('a tarefa leva o desenho, e a regra de parar entre aplicações', () => {
    const { p, a } = desenhado();
    assert.deepEqual(Object.keys(nova.desenhoDaTarefa(projecto(), 't1')), ['principios']);
    const sub = fazer(p, 'sub_criar', { nome: 'Agenda', bloco: a }).id;
    fazer(p, 'bloco_criar', { nome: 'Leitor', frase: 'Percebe o texto', pai: a });
    fazer(p, 'etiquetar', { ids: ['t1'], sub });
    const d = nova.desenhoDaTarefa(p, 't1');
    assert.match(d.pecas, /Leitor/);
    assert.match(d.regra, /perguntar_pessoa/);
    assert.equal(nova.desenhoDaTarefa(p, 't2').pecas, undefined);
  });
});

describe('o resto das páginas', () => {
  const packs = require('../lib/prompt-packs');

  it('uma jornada mudada volta a rascunho, e apagada recupera-se', () => {
    const p = projecto();
    const { id } = fazer(p, 'jornada_guardar', { titulo: 'Marcar', quem: 'Cliente', passos: '1. Escreve\n2. Escolhe' });
    assert.deepEqual(p.nova.jornadas[0].passos, ['Escreve', 'Escolhe']);
    fazer(p, 'jornada_aprovar', { id });
    fazer(p, 'jornada_guardar', { id, titulo: 'Marcar', passos: ['Escreve'] });
    assert.equal(p.nova.jornadas[0].estado, 'rascunho');
    const { anular } = fazer(p, 'jornada_apagar', { id });
    fazer(p, 'recuperar', { id: anular });
    assert.equal(p.nova.jornadas.length, 1);
  });

  it('dados de pessoas precisam de um prazo', () => {
    const p = projecto();
    assert.throws(() => fazer(p, 'entidade_guardar', { nome: 'Contacto', guarda: 'Telefone', pessoal: 'sim' }), /quanto tempo/);
  });

  it('repor os requisitos muda o texto e traz os apagados, sem tocar nos do repositório', () => {
    const p = projecto();
    p.requirements = [{ id: 'FR-1', title: 'Antes' }, { id: 'FR-2', title: 'Some' }, { id: 'S-1', title: 'Repo', source: 'openspec' }];
    fazer(p, 'requisitos_guardar', { motivo: 'Primeira' });
    p.requirements = [{ id: 'FR-1', title: 'Depois' }, { id: 'FR-3', title: 'Novo' }, { id: 'S-1', title: 'Repo mudado', source: 'openspec' }];
    fazer(p, 'requisitos_repor', { v: 1 });
    assert.deepEqual(p.requirements.map((r) => r.title), ['Antes', 'Novo', 'Repo mudado', 'Some']);
  });

  it('o cliente só vê e responde ao que lhe mostraram; as acções do servidor não passam pela rota comum', () => {
    const p = projecto();
    p.clarificationQuestions = [{ id: 'q1', question: 'Quem usa?' }, { id: 'q2', question: 'Interna' }];
    p.members = [{ userId: 'c', role: 'client' }];
    fazer(p, 'mostrar_cliente', { id: 'q1', sim: true });
    fazer(p, 'aprovacao_pedir', { titulo: 'Ecrã', texto: 'O primeiro ecrã' });
    const v = nova.paraQuemVe(p, { id: 'c', role: 'client' });
    assert.deepEqual(v.perguntasCliente.map((q) => q.id), ['q1']);
    assert.equal(v.jornadas, undefined);
    assert.throws(() => fazer(p, 'aprovacao_responder', { id: v.aprovacoes[0].id, sim: true }), /desconhecida/);
    const servidor = { nome: 'Rita', doServidor: true };
    assert.throws(() => nova.aplicar(p, { op: 'pergunta_responder', args: { id: 'q2', resposta: 'x' } }, servidor), /não encontrada/);
    nova.aplicar(p, { op: 'aprovacao_responder', args: { id: v.aprovacoes[0].id, sim: true } }, servidor);
    assert.equal(p.nova.aprovacoes[0].quem, 'Rita');
  });

  it('um subprojecto passa a projecto com o que é dele', () => {
    const p = projecto();
    const a = fazer(p, 'sub_criar', { nome: 'Agenda' }).id;
    const raiz = p.nova.blocos.find((b) => b.sub === a).id;
    const outro = fazer(p, 'bloco_criar', { nome: 'Pessoas', frase: 'As fichas' }).id;
    fazer(p, 'ligacao_trocar', { de: raiz, para: outro });
    fazer(p, 'bloco_criar', { nome: 'Leitor', pai: raiz });
    p.requirements = [{ id: 'FR-1', title: 'Dele' }, { id: 'FR-2', title: 'Fica' }];
    fazer(p, 'etiquetar', { ids: ['FR-1'], sub: a });
    const novo = { ...projecto(), id: 'p2', name: 'Agenda' };
    const r = nova.separar(p, novo, a, {});
    assert.match(r.aviso, /usa Pessoas/);
    assert.deepEqual(novo.nova.blocos.map((b) => [b.nome, b.tipo]), [['Leitor', 'aplicacao'], ['Pessoas', 'externo']]);
    assert.deepEqual([novo.requirements[0].id, p.requirements.length], ['FR-1', 1]);
    assert.equal(p.nova.subs[0].arquivado, true);
  });

  it('de um texto só sai o que lá está escrito', () => {
    const { result, dropped } = packs.PACKS.tirar_de_texto.validate({ itens: [
      { onde: 'requisito', titulo: 'Avisar na véspera', citacao: 'avisem-me na VÉSPERA' },
      { onde: 'requisito', titulo: 'Pagar online', citacao: 'querem pagar pela internet' },
    ] }, { input: { texto: 'A dona disse: "Avisem-me na véspera, por favor."' } });
    assert.equal(result.itens.length, 1);
    assert.equal(dropped, 1);
  });

  it('as regras e as perguntas da casa valem em todos os projectos', () => {
    nova.definirCasa({ regras: 'SQLite primeiro.', perguntas: { clientes: { pergunta: 'Quem paga mesmo?' } } });
    const p = projecto();
    p.projectType = 'interno';
    fazer(p, 'bloco_criar', { nome: 'A' });
    assert.equal(nova.perguntasDe(p, '')[0].pergunta, 'Quem paga mesmo?');
    assert.match(nova.desenhoDaTarefa(p, 't').regrasDaCasa, /SQLite/);
    nova.definirCasa({});
    assert.notEqual(nova.perguntasDe(p, '')[0].pergunta, 'Quem paga mesmo?');
  });

  it('ao renumerar requisitos, o subprojecto e as versões acompanham o número novo', () => {
    const p = projecto({ requirements: [{ id: 'FR-01', title: 'A', type: 'functional' }, { id: 'FR-02', title: 'B', type: 'functional' }] });
    const { id } = fazer(p, 'sub_criar', { nome: 'Agenda' });
    fazer(p, 'etiquetar', { sub: id, ids: ['FR-02'] });
    fazer(p, 'requisitos_guardar', { sub: id, motivo: 'Primeira' });
    nova.trocarIds(p, new Map([['FR-01', 'FR-02'], ['FR-02', 'FR-01']]));
    assert.deepEqual(p.nova.etiquetas, { 'FR-01': id });
    assert.equal(p.nova.conjuntos[0].requisitos[0].id, 'FR-01');
  });
});

describe('o modo Guiado', () => {
  const packs = require('../lib/prompt-packs').PACKS;

  it('guarda a proposta da IA até a pessoa responder, e «não sei» não conta como resposta', () => {
    const p = projecto();
    fazer(p, 'canvas_propor', { itens: { clientes: 'Donas de salão.', valor: '' } });
    assert.deepEqual(p.nova.propostas[''], { clientes: 'Donas de salão.' });
    fazer(p, 'canvas_responder', { bloco: 'clientes', texto: 'Donas de salão.', prova: 'perguntar' });
    assert.equal(p.nova.propostas[''].clientes, undefined);
    assert.equal(p.nova.canvas[''].rascunho.respostas.clientes.prova, 'perguntar');
  });

  it('uma decisão espera com as suas opções, e apagada volta inteira', () => {
    const p = projecto();
    assert.throws(() => fazer(p, 'decisao_abrir', { titulo: 'Onde guardar?', opcoes: [{ nome: 'SQLite' }] }), /duas opções/);
    const { id } = fazer(p, 'decisao_abrir', { titulo: 'Onde guardar?', opcoes: [{ nome: 'SQLite', recomendada: true }, { nome: 'Postgres' }] });
    const { anular } = fazer(p, 'decisao_apagar', { id });
    assert.equal(p.nova.abertas.length, 0);
    fazer(p, 'recuperar', { id: anular });
    assert.equal(p.nova.abertas[0].opcoes[0].recomendada, true);
    fazer(p, 'decisao_fechar', { id });
    assert.equal(p.nova.abertas.length, 0);
  });

  it('adia várias de uma vez, e os avisos vistos são de cada pessoa', () => {
    const p = projecto();
    fazer(p, 'adiar_item', { ids: ['a', 'b'] });
    assert.deepEqual(p.nova.adiamentos, { a: '2026-12-24', b: '2026-12-24' });
    nova.aplicar(p, { op: 'avisos_vistos' }, { nome: 'Ana', quemId: 'u1', agora: '2026-12-23T10:00:00.000Z' });
    assert.equal(nova.paraQuemVe(p, { id: 'u1', role: 'super_admin' }).vistos, '2026-12-23T10:00:00.000Z');
    assert.equal(nova.paraQuemVe(p, { id: 'u2', role: 'super_admin' }).vistos, '');
  });

  it('um pedido só aponta para blocos que existem, e uma opção é a recomendada', () => {
    const { result } = packs.preparar_pedido.validate({ titulo: 'Avisar', tamanho: 'enorme', porque: 'Muda uma regra.', onde: ['blc_1', 'inventado'], quando: ['Avisa', ''] }, { input: { blocos: ['blc_1'] } });
    assert.deepEqual([result.tamanho, result.onde, result.quando], ['normal', ['blc_1'], ['Avisa']]);
    const o = packs.opcoes_decisao.validate({ opcoes: [{ nome: 'A', ganha: 'x', custa: 'y' }, { nome: 'B', ganha: 'x', custa: 'y' }], recomendada: 2 }).result.opcoes;
    // «Esperar» vai sempre no fim, com o seu preço.
    assert.deepEqual(o.map((x) => [x.nome, Boolean(x.recomendada), Boolean(x.esperar)]), [['A', false, false], ['B', true, false], ['Esperar', false, true]]);
  });

  it('sem uma página lida hoje, a IA não pode ter a certeza toda', () => {
    const resposta = { certeza: 'alta', falta: 'quantas mensagens saem', opcoes: [{ nome: 'A', ganha: 'x', custa: 'y', fontes: [1, 9] }, { nome: 'B', ganha: 'x', custa: 'y' }], esperar: { ganha: 'nada se gasta', custa: 'fica à mão' }, recomendada: 4 };
    const sem = packs.opcoes_decisao.validate(resposta, { input: {} }).result;
    assert.deepEqual([sem.certeza, sem.pesquisou, sem.opcoes[2].recomendada, sem.opcoes[2].custa], ['media', false, true, 'fica à mão']);
    const com = packs.opcoes_decisao.validate(resposta, { input: { fontes: [{ n: 1, titulo: 'Preços', url: 'https://exemplo.pt', data: '2026-12-01', texto: '…' }] } }).result;
    assert.deepEqual([com.certeza, com.opcoes[0].fontes], ['alta', [{ titulo: 'Preços', url: 'https://exemplo.pt', data: '2026-12-01' }]]);
    assert.equal(packs.opcoes_decisao.validate({ ...resposta, certeza: 'talvez' }, { input: {} }).result.certeza, 'baixa');
  });
});

describe('o editor de diagramas da plataforma antiga, dentro da nova', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const PUB = path.join(__dirname, '..', 'public');
  const html = fs.readFileSync(path.join(PUB, 'nova', 'index.html'), 'utf8');
  const pecas = [...html.matchAll(/data-oficina src="\/projects\/static\/([\w.-]+)\?v=/g)].map((m) => m[1]);

  it('todas as peças existem, e cada uma vem depois das que usa', () => {
    for (const p of pecas) assert.ok(fs.existsSync(path.join(PUB, p)), p);
    const antes = (a, b) => assert.ok(pecas.indexOf(a) >= 0 && pecas.indexOf(a) < pecas.indexOf(b), `${a} antes de ${b}`);
    antes('archify-editor.js', 'diagram-layout.js');
    antes('diagram-layout.js', 'diagram-canvas.js');
    antes('block-explorer.js', 'archify-view.js');
  });

  it('a nova responde em todos os endereços, e a antiga fica em /projects/antiga', () => {
    const api = fs.readFileSync(path.join(__dirname, '..', 'api.js'), 'utf8');
    for (const e of ['/projects', '/projects/nova', '/projects/:projectId/tasks', '/projects/:projectId/tasks/:taskId']) assert.ok(api.includes(`app.get('${e}', serveNova)`), e);
    assert.ok(api.includes("app.get('/projects/antiga', serveProjectsApp)"));
  });
});

describe('trazer o que o repositório já tem', () => {
  it('quem está à volta e o que está dentro não disputam lugar na mesa', () => {
    const p = { id: 'p', name: 'P' };
    nova.aplicar(p, { op: 'blocos_importar', args: { blocos: [{ id: 'a', nome: 'Dono', tipo: 'pessoa' }, { id: 'b', nome: 'App', tipo: 'aplicacao' }], ligacoes: [] } });
    const [x, y] = nova.normalizar(p).blocos.map((b) => [b.x, b.y]);
    assert.deepEqual(x, y);
  });

  const { trazer } = require('../lib/nova-trazer');
  const arq = (file, title, components, connections = [], meta = {}) => ({ file: `yourlab/diagrams/${file}.json`, title, kind: 'architecture', source: JSON.stringify({ schema_version: 1, diagram_type: 'architecture', meta: { title, ...meta }, components, connections }) });
  const snapshot = {
    files: [{ path: 'yourlab/project.md' }], project: { purpose: 'Dá tempo ao dono.', risks: ['Um só servidor'], assumptions: [] },
    diagrams: [
      arq('componentes', 'Componentes do servidor', [{ id: 'ag', type: 'backend', label: 'Agenda', sources: [{ path: 'server/agenda' }] }], [], { parentHref: 'contentores.html' }),
      arq('contexto', 'Contexto', [{ id: 'dono', type: 'external', label: 'Dono' }, { id: 'loja', type: 'backend', label: 'Loja' }, { id: 'pag', type: 'external', label: 'Pagamentos' }], [{ from: 'dono', to: 'loja' }, { from: 'loja', to: 'pag' }]),
      arq('contentores', 'Contentores', [{ id: 'dono', type: 'external', label: 'Dono' }, { id: 'srv', type: 'backend', label: 'Servidor', sources: [{ path: 'server' }] }, { id: 'app', type: 'frontend', label: 'App' }], [{ from: 'dono', to: 'app', label: 'usa' }, { from: 'app', to: 'srv' }]),
      arq('modulos', 'Módulos do código', [{ id: 'x', type: 'backend', label: 'solto' }]),
    ],
    workflows: [{ title: 'Um cliente marca', steps: ['O cliente abre a página (`GET /marcar`) e escolhe; a hora fica guardada.', 'Confirma.'] }],
    questions: [{ question: 'Quem avisa?', audience: 'team', state: 'open', answer: '' }],
  };

  it('enche o desenho por níveis, as jornadas, as perguntas e o canvas, e repetir não duplica', () => {
    const p = projecto();
    const r = trazer(p, snapshot, { nome: 'Ana' });
    const de = (nome) => p.nova.blocos.find((b) => b.nome === nome);
    assert.equal(de('Dono').tipo, 'pessoa');
    assert.equal(de('Pagamentos').tipo, 'externo');
    assert.equal(de('Loja').tipo, 'sistema', 'no contexto, o próprio sistema está no meio');
    assert.equal(de('Agenda').pai, de('Servidor').id);
    assert.equal(p.nova.blocos.filter((b) => b.nome === 'Dono').length, 1);
    assert.deepEqual(r.deixados, ['yourlab/diagrams/modulos.json']);
    assert.deepEqual([p.nova.jornadas[0].quem, p.nova.jornadas[0].passos[0]], ['Cliente', 'Cliente: O cliente abre a página']);
    assert.equal(p.nova.jornadas[0].estado, 'rascunho');
    assert.equal(p.nova.propostas[''].valor, 'Dá tempo ao dono.');
    assert.equal(p.clarificationQuestions.length, 1);
    assert.deepEqual(p.risks, ['Um só servidor']);
    const antes = JSON.stringify([p.nova.blocos.length, p.nova.ligacoes.length, p.nova.jornadas.length, p.clarificationQuestions.length]);
    assert.equal(trazer(p, snapshot, { nome: 'Ana' }).aviso, 'Já estava tudo nas páginas.');
    assert.equal(JSON.stringify([p.nova.blocos.length, p.nova.ligacoes.length, p.nova.jornadas.length, p.clarificationQuestions.length]), antes);
  });

  it('sem leitura do repositório, diz o que falta', () => {
    assert.throws(() => trazer(projecto(), null), /ainda não foi lido/);
  });

  describe('acertar o desenho das páginas com o do repositório', () => {
    const { verAcerto, acertar } = require('../lib/nova-trazer');
    const nomes = (l) => l.map((x) => x.nome).sort();
    const novo = { ...snapshot, diagrams: [
      snapshot.diagrams[1],
      arq('contentores', 'Contentores', [{ id: 'dono', type: 'external', label: 'Dono' }, { id: 'srv', type: 'backend', label: 'Servidor', sublabel: 'um processo', sources: [{ path: 'server/api' }] }, { id: 'app', type: 'frontend', label: 'App' }], [{ from: 'dono', to: 'app' }, { from: 'app', to: 'srv' }]),
      arq('camadas', 'Componentes por camadas', [{ id: 'c1', type: 'backend', label: 'Rotas HTTP', sources: [{ path: 'server/api' }] }], [], { parentHref: 'contentores.html' }),
      arq('componentes', 'Componentes do servidor', [{ id: 'ag', type: 'backend', label: 'Marcações', sources: [{ path: 'server/agenda' }] }, { id: 'no', type: 'backend', label: 'Notas', sources: [{ path: 'server/notas' }] }, { id: 'pag', type: 'external', label: 'Pagamentos' }], [{ from: 'no', to: 'ag' }, { from: 'ag', to: 'pag' }], { parentHref: 'contentores.html', canvas: { part: 'srv', positions: { ag: [10, 20], no: [300, 20] } } }),
    ] };
    const comInventos = () => {
      const p = projecto();
      trazer(p, snapshot, { nome: 'Ana' });
      const srv = p.nova.blocos.find((b) => b.nome === 'Servidor');
      nova.aplicar(p, { op: 'blocos_importar', args: { blocos: [{ id: 'i1', nome: 'Ideia', tipo: 'peca', pai: srv.id }, { id: 'i2', nome: 'Por construir', tipo: 'peca', pai: srv.id }], ligacoes: [{ de: 'i1', para: 'i2' }] } }, { nome: 'Ana' });
      return p;
    };

    it('mostra o que muda sem mudar nada, e o mesmo código com outro nome é o mesmo bloco', () => {
      const p = comInventos(); const antes = JSON.stringify(p.nova);
      const v = verAcerto(p, novo);
      assert.equal(JSON.stringify(p.nova), antes);
      assert.deepEqual([nomes(v.entram), nomes(v.saem), v.mudam.map((x) => [x.nome, x.novo])], [['Notas'], ['Ideia', 'Por construir'], [['Servidor', 'Servidor'], ['Agenda', 'Marcações']]]);
      assert.deepEqual(v.deixados, ['yourlab/diagrams/camadas.json'], 'dois desenhos do mesmo bloco não se misturam: fica o que diz que é dele');
    });
    it('faz o que mostrou: guarda os ids, o que saiu e a versão de antes', () => {
      const p = comInventos();
      const id = (nome) => p.nova.blocos.find((b) => b.nome === nome)?.id;
      const [agenda, fica] = [id('Agenda'), id('Por construir')];
      acertar(p, novo, { nome: 'Ana' }, { ficam: [fica] });
      const srv = p.nova.blocos.find((b) => b.nome === 'Servidor');
      assert.deepEqual([id('Marcações'), id('Ideia'), id('Por construir')], [agenda, undefined, fica]);
      assert.deepEqual([srv.ficheiros, srv.frase], [['server/api'], 'um processo'], 'o código é o que o repositório diz, e não a soma dos dois');
      assert.deepEqual(p.nova.quadros[srv.id].pos, { [agenda]: [10, 20], [id('Notas')]: [300, 20] });
      assert.ok(p.nova.ligacoes.some((l) => l.de === agenda && l.para === id('Pagamentos')), 'quem está à volta é um só, em todos os níveis');
      assert.equal(p.nova.blocos.filter((b) => b.nome === 'Pagamentos').length, 1);
      const v = verAcerto(p, novo);
      assert.deepEqual([v.entram, v.mudam, nomes(v.saem), v.setas], [[], [], ['Por construir'], { entram: 0, saem: 0 }]);
      assert.equal(v.saem[0].guardado, true, 'o que se quis guardar não se volta a perguntar');
      const velha = p.nova.desenhos.find((d) => d.pai === srv.id);
      nova.aplicar(p, { op: 'desenho_repor', args: { pai: srv.id, v: velha.v } }, { nome: 'Ana' });
      assert.deepEqual([Boolean(id('Agenda')), Boolean(id('Ideia')), Boolean(id('Notas'))], [true, true, false], 'volta-se atrás');
    });
    it('não toca num nível que o repositório não desenha, nem sem diagramas', () => {
      const p = comInventos();
      const so = { ...novo, diagrams: novo.diagrams.slice(0, 2) };
      assert.deepEqual(nomes(verAcerto(p, so).saem), []);
      assert.throws(() => verAcerto(p, { files: [] }), /ainda não foi lido/);
      assert.throws(() => verAcerto(p, { diagrams: [{ file: 'yourlab/diagrams/x.json', kind: 'erd', source: '{}' }] }), /nenhum diagrama de níveis/);
    });
  });
});

describe('o desenho no quadro, por níveis C4', () => {
  const C4 = require('../public/nova/c4');
  const Editor = require('../public/archify-editor');
  const Archify = require('../public/archify-diagram');
  const Layout = require('../public/diagram-layout');
  const comDesenho = () => {
    const p = projecto();
    const b = (nome, tipo, extra = {}) => nova.aplicar(p, { op: 'bloco_criar', args: { nome, tipo, ...extra } }).id;
    const ids = { dono: b('Dono', 'pessoa'), banco: b('Banco', 'externo'), app: b('App', 'aplicacao', { forma: 'frontend' }), api: b('API', 'aplicacao', { tecnologia: 'Node' }), dados: b('Base de dados', 'base') };
    ids.agenda = b('Agenda', 'peca', { pai: ids.api });
    for (const [de, para, l] of [['dono', 'app', {}], ['app', 'api', { tipo: 'chama', como: 'HTTPS', frase: 'pede as horas' }], ['api', 'dados', {}], ['api', 'banco', { tipo: 'envia', linha: 'dashed' }], ['agenda', 'dados', {}]]) nova.aplicar(p, { op: 'ligacao_trocar', args: { de: ids[de], para: ids[para], ...l } });
    return { p, ids };
  };
  const passar = (p, onde, mudar, mapa = {}) => {
    const antes = JSON.stringify(C4.paraQuadro(p.nova, onde));
    const args = C4.mudancas(antes, mudar(antes), { n: p.nova, ...onde, mapa, contorno: onde.nome });
    return args && nova.aplicar(p, { op: 'quadro_guardar', args }, { nome: 'Ana', agora: '2026-01-01T00:00:00Z' });
  };
  const apps = { pai: '', lente: 'apps', nome: 'Loja' };

  it('cada nível mostra o que é dele, com o nome que o C4 lhe dá', () => {
    const { p, ids } = comDesenho();
    const contexto = C4.paraQuadro(p.nova, { lente: 'volta', nome: 'Loja' });
    assert.deepEqual(contexto.components.map((c) => c.type), ['system', 'person', 'external']);
    const d = C4.paraQuadro(p.nova, apps);
    assert.deepEqual(d.components.map((c) => c.label), ['App', 'API', 'Base de dados', 'Dono', 'Banco']);
    const legenda = Layout.scene(d, { level: 2, kinds: C4.TIPOS[2] }).nodes.map((n) => n.caption);
    assert.deepEqual(legenda, ['Contentor: Aplicação, ecrã', 'Contentor: Serviço, Node', 'Contentor: Base de dados', 'Pessoa', 'Ferramenta']);
    const dentro = C4.paraQuadro(p.nova, { pai: ids.api, nome: 'API' });
    assert.deepEqual(dentro.components.map((c) => c.label), ['Agenda', 'Base de dados']);
  });

  it('cada linha diz o tipo de relação, dito ou pelo que está em cada ponta', () => {
    const { p } = comDesenho();
    assert.deepEqual(C4.paraQuadro(p.nova, apps).connections.map((l) => l.label), ['[usa]', 'pede as horas [chama e espera resposta · HTTPS]', '[lê e escreve]', '[envia sem esperar]']);
    assert.deepEqual(Archify.readRelation('Guarda [lê e escreve · SQL]'), { text: 'Guarda', kind: 'escreve', how: 'SQL' });
    assert.deepEqual(Archify.readRelation('lê [HTTPS]'), { text: 'lê', kind: '', how: 'HTTPS' });
    assert.equal(Archify.writeRelation({}), '');
  });

  it('sem mudanças não guarda nada; mudar o tipo de uma linha guarda só essa', () => {
    const { p, ids } = comDesenho();
    assert.equal(passar(p, apps, (t) => t), null);
    passar(p, apps, (t) => Editor.edit(t, { op: 'link', index: 1, field: 'label', value: 'pede as horas [lê · HTTPS]' }));
    assert.deepEqual(p.nova.ligacoes.filter((l) => l.tipo).map((l) => l.tipo), ['le', 'envia']);
    assert.equal(p.nova.ligacoes.find((l) => l.de === ids.dono).tipo, '', 'o que se adivinhou não fica escrito');
  });

  it('criar, ligar e arrumar no quadro; tirar um de fora não o apaga; desfazer recupera', () => {
    const { p, ids } = comDesenho();
    const mapa = { fila: 'blc_fila', correio: 'blc_correio' };
    passar(p, apps, (t) => [{ op: 'addPart', label: 'Fila', type: 'messagebus' }, { op: 'addPart', label: 'Correio', type: 'external', free: true }, { op: 'addLink', from: ids.api, to: 'fila' }, { op: 'positions', value: { fila: [10, 20], [ids.api]: [5, 5] } }].reduce(Editor.edit, t), mapa);
    const fila = p.nova.blocos.find((b) => b.id === 'blc_fila');
    assert.deepEqual([fila.nome, fila.forma, fila.tipo, fila.pai], ['Fila', 'messagebus', 'aplicacao', '']);
    assert.equal(p.nova.blocos.find((b) => b.id === 'blc_correio').tipo, 'externo');
    assert.deepEqual(p.nova.quadros.apps.pos.blc_fila, [10, 20]);
    assert.ok(C4.paraQuadro(p.nova, apps).components.some((c) => c.label === 'Correio'), 'fica à vista mesmo sem linha');
    passar(p, apps, (t) => Editor.edit(t, { op: 'removePart', id: ids.banco }));
    assert.ok(p.nova.blocos.some((b) => b.id === ids.banco));
    assert.ok(!C4.paraQuadro(p.nova, apps).components.some((c) => c.id === ids.banco));
    const cheio = JSON.stringify(C4.paraQuadro(p.nova, apps));
    passar(p, apps, (t) => Editor.edit(t, { op: 'removePart', id: ids.api }));
    assert.ok(!p.nova.blocos.some((b) => [ids.api, ids.agenda].includes(b.id)), 'vai com o que tem dentro');
    passar(p, apps, () => cheio);
    assert.ok(p.nova.blocos.some((b) => b.id === ids.agenda), 'volta inteiro');
    assert.deepEqual(p.nova.ligacoes.filter((l) => l.de === ids.api).map((l) => l.para).sort(), [ids.dados, 'blc_fila'].sort(), 'e com as linhas que tinha');
    assert.equal(p.nova.lixo.filter((l) => l.tipo === 'bloco').length, 0);
  });

  it('uma parte nova não herda as linhas de uma que se apagou', () => {
    const { p, ids } = comDesenho();
    const mapa = {};
    const nova1 = (t) => { const r = Editor.edit(t, { op: 'addPart', label: 'Nova parte', type: 'backend' }); for (const c of JSON.parse(r).components) if (!p.nova.blocos.some((b) => b.id === c.id)) mapa[c.id] = 'blc_um'; return r; };
    passar(p, apps, nova1, mapa);
    passar(p, apps, (t) => Editor.edit(t, { op: 'addLink', from: ids.api, to: 'blc_um' }));
    assert.ok(p.nova.ligacoes.some((l) => l.para === 'blc_um'));
    passar(p, apps, (t) => Editor.edit(t, { op: 'removePart', id: 'blc_um' }));
    passar(p, apps, nova1, mapa);
    assert.ok(p.nova.blocos.some((b) => b.id === 'blc_um'));
    assert.ok(!p.nova.ligacoes.some((l) => l.para === 'blc_um' || l.de === 'blc_um'));
  });

  it('o sistema do meio passa a existir com a primeira mudança no contexto', () => {
    const { p, ids } = comDesenho();
    passar(p, { lente: 'volta', nome: 'Loja' }, (t) => Editor.edit(t, { op: 'addLink', from: ids.dono, to: C4.SISTEMA }));
    assert.equal(p.nova.blocos.find((b) => b.id === C4.SISTEMA).tipo, 'sistema');
    assert.ok(p.nova.ligacoes.some((l) => l.para === C4.SISTEMA));
  });
});

it('jornada: o desenho e as linhas dizem o mesmo, e nada se perde a guardar', () => {
  const JQ = require('../public/nova/jornada-quadro');
  const Editor = require('../public/archify-editor');
  const Layout = require('../public/diagram-layout');
  const passos = ['Cliente: escolhe as flores', 'A loja: mostra as horas livres', 'Cliente: escolhe uma hora', 'Estafeta: leva a encomenda'];
  const d = JQ.deTexto({ quem: 'Cliente', passos }, ['A loja']);
  assert.deepEqual(d.raias.map((r) => r.nome), ['Cliente', 'A loja', 'Estafeta']);
  assert.equal(d.passos[1].tipo, 'responde');
  assert.deepEqual(JQ.passosDe(d), passos);
  // To the board and back, with what only the drawing holds.
  Object.assign(d.passos[1], { bloco: 'blc-1', requisitos: ['FR-1'], nota: 'tem pressa', col: 12 });
  const quadro = JSON.stringify(JQ.paraQuadro(d));
  assert.deepEqual(JQ.normalizar(JQ.deQuadro(quadro)), d);
  // More than the six columns of an Archify file, only where the drawing says so.
  assert.equal(JSON.parse(Editor.edit(quadro, { op: 'cell', id: 'passo-1', col: 20 })).nodes[0].col, 20);
  const ficheiro = JSON.parse(quadro); delete ficheiro.meta.canvas.columns;
  assert.equal(JSON.parse(Editor.edit(JSON.stringify(ficheiro), { op: 'cell', id: 'passo-1', col: 20 })).nodes[0].col, 5);
  assert.equal(Layout.scene(JSON.parse(quadro), { kinds: JQ.TIPOS }).nodes[0].caption, 'Alguém faz');
  // What is not whole goes away.
  assert.equal(JQ.normalizar({ raias: [] }), null);
  assert.equal(JQ.normalizar({ raias: [{ id: 'a' }], passos: [{ id: 'x', raia: 'b' }] }).passos.length, 0);
});

it('jornada: desenhar volta a rascunho, e mudar o objectivo não apaga o desenho', () => {
  const JQ = require('../public/nova/jornada-quadro');
  const p = { id: 'p', name: 'Loja', requirements: [] };
  const fazer = (op, args) => nova.aplicar(p, { op, args }, { nome: 'Eu', agora: '2026-12-28T10:00:00.000Z', project: p });
  const { id } = fazer('jornada_guardar', { titulo: 'Encomendar', quem: 'Cliente', passos: 'Cliente: escolhe\nA loja: guarda' });
  const j = () => p.nova.jornadas.find((x) => x.id === id);
  fazer('jornada_aprovar', { id });
  const d = JQ.desenhoDe(j());
  d.passos[0].nota = 'está com pressa';
  fazer('jornada_desenhar', { id, desenho: d });
  assert.equal(j().estado, 'rascunho');
  assert.deepEqual(j().passos, ['Cliente: escolhe', 'A loja: guarda']);
  assert.match(JQ.resumo(j()), /escolhe \(está com pressa\)/);
  fazer('jornada_guardar', { id, titulo: 'Encomendar flores', quem: 'Cliente' });
  assert.equal(j().desenho.passos[0].nota, 'está com pressa');
  fazer('jornada_guardar', { id, titulo: 'Encomendar flores', quem: 'Cliente', passos: 'Cliente: telefona' });
  assert.equal(j().desenho, null);
  const muitos = { raias: [{ id: 'a', nome: 'A' }], passos: Array.from({ length: 41 }, (_, i) => ({ id: `p${i}`, raia: 'a', col: i, nome: 'x' })) };
  assert.throws(() => fazer('jornada_desenhar', { id, desenho: muitos }), /até 40 passos/);
  const vazia = fazer('jornada_guardar', { titulo: 'Outra', quem: 'Cliente', desenho: { raias: [{ id: 'a', nome: 'Cliente' }] } });
  assert.throws(() => fazer('jornada_aprovar', { id: vazia.id }), /Desenhe primeiro/);
});

it('os ficheiros da página partilham um só espaço de nomes: nenhum se declara duas vezes', () => {
  const fs = require('fs');
  const pasta = require('path').join(__dirname, '../public/nova');
  const html = fs.readFileSync(`${pasta}/index.html`, 'utf8');
  const todos = [...html.matchAll(/script src="\/projects\/static\/nova\/([\w.-]+)\?/g)].map((m) => fs.readFileSync(`${pasta}/${m[1]}`, 'utf8')).join('\n;');
  assert.doesNotThrow(() => new (require('vm').Script)(todos));
});

describe('um passo de uma jornada nunca acaba a meio', () => {
  const JQ = require('../public/nova/jornada-quadro');
  const { trazer, completarJornadas } = require('../lib/nova-trazer');
  const comprido = 'O assistente responde a partir do perfil, se o assistente está pago ou em experiência e o canal está em modo automático; senão, guarda a mensagem para o dono.';
  const cortado = 'O assistente responde a partir do perfil, se o assistente está pago ou em experiência e o canal está em…';
  const snapshot = { files: [{ path: 'yourlab/project.md' }], workflows: [{ title: 'Responder', steps: ['O cliente escreve.', comprido] }] };

  it('uma frase curta, o texto inteiro ao lado, e duas acções são dois passos', () => {
    assert.deepEqual(JQ.partir(comprido).map((p) => p.nome), ['O assistente responde a partir do perfil', 'Senão, guarda a mensagem para o dono']);
    assert.match(JQ.partir(comprido)[0].texto, /modo automático$/);
    assert.deepEqual(JQ.partir('A loja lê o pedido, procura a hora e responde ao cliente.').map((p) => p.nome), ['A loja lê o pedido', 'Procura a hora', 'Responde ao cliente']);
    assert.equal(JQ.partir('Escolhe o nome e marca do produto').length, 1);
    assert.equal(JQ.partir('Responde com a hora da entrega ao cliente que está à espera na loja').at(-1).nome, 'Responde com a hora da entrega ao cliente');
    const semFim = JQ.partir(`Mostra ${'a informação do negócio que o dono escreveu no perfil '.repeat(6)}`);
    assert.ok(semFim.every((p) => p.nome.length <= JQ.MAX.nome && !/(…|\s(a|o|de|do|que|no))$/.test(p.nome)) && semFim[0].texto.length > 300);
  });

  it('o quadro mostra os nomes inteiros', () => {
    const nome = 'um nome que alguém escreveu à mão, bem mais comprido do que devia ser para caber numa caixa';
    const d = JQ.normalizar({ raias: [{ id: 'a', nome: 'A' }], passos: [{ id: 'x', raia: 'a', nome }] });
    const cena = require('../public/diagram-layout').scene(JQ.paraQuadro(d), { kinds: JQ.TIPOS });
    assert.equal(cena.nodes[0].lines.join(' '), nome);
  });

  it('trazer e escrever em linhas guardam tudo', () => {
    const p = projecto();
    trazer(p, snapshot, { nome: 'Ana' });
    assert.equal(p.nova.jornadas[0].desenho.passos.length, 3);
    const { id } = fazer(p, 'jornada_guardar', { titulo: 'Outra', quem: 'Dono', passos: `Dono: ${comprido}` });
    const j = p.nova.jornadas.find((x) => x.id === id);
    assert.equal(j.desenho.passos.length, 2);
    assert.ok(![...j.passos, ...p.nova.jornadas[0].passos].some((x) => /…/.test(x)));
    // Too many to split: they stay whole, one each, and none is lost.
    assert.equal(JQ.deTexto({ quem: 'A', passos: Array(30).fill('A loja lê o pedido, guarda a hora e responde ao cliente') }).passos.length, 30);
  });

  it('as que já ficaram a meio completam-se, com ou sem desenho, uma só vez', () => {
    const p = projecto();
    const { id } = fazer(p, 'jornada_guardar', { titulo: 'Responder', quem: 'Cliente', passos: ['O cliente escreve', cortado] });
    p.nova.jornadas[0] = { ...p.nova.jornadas[0], passos: ['O cliente escreve', cortado], desenho: null };
    const mexida = structuredClone(p);
    assert.equal(completarJornadas(p, snapshot), 1);
    assert.equal(p.nova.jornadas[0].passos.length, 3);
    assert.equal(completarJornadas(p, snapshot), 0);
    // One a person already arranged keeps the arrangement.
    const d = { raias: [{ id: 'r', nome: 'Cliente' }, { id: 's', nome: 'Assistente' }], passos: [{ id: 'a', raia: 'r', col: 0, nome: 'O cliente escreve' }, { id: 'b', raia: 's', col: 2, nome: cortado, nota: 'espera', requisitos: ['FR-1'] }, { id: 'c', raia: 'r', col: 3, nome: 'lê' }], ligacoes: [{ de: 'a', para: 'b' }, { de: 'b', para: 'c' }] };
    fazer(mexida, 'jornada_desenhar', { id, desenho: d });
    assert.equal(completarJornadas(mexida, snapshot), 1);
    const x = mexida.nova.jornadas[0].desenho;
    assert.deepEqual(x.passos.map((s) => [s.id, s.raia, s.col]), [['a', 'r', 0], ['b', 's', 2], ['b-1', 's', 3], ['c', 'r', 4]]);
    assert.deepEqual([x.passos[1].nota, x.passos[1].requisitos], ['espera', ['FR-1']]);
    assert.deepEqual(x.ligacoes.map((l) => `${l.de}>${l.para}`), ['a>b', 'b-1>c', 'b>b-1']);
    assert.equal(completarJornadas(mexida, snapshot), 0);
    assert.equal(completarJornadas(projecto(), null), 0);
  });
});
