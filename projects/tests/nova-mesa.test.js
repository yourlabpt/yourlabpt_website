/**
 * A mesa de pedido: o que se pode ligar, o que se propõe a quem escreve uma frase, e a promessa que interessa:
 * o que a pessoa lê é, palavra por palavra, o que a IA recebe, e cada caixa do diagrama diz de onde veio.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Fio = require('../public/nova/fio');
const Contexto = require('../public/nova/contexto');
const DiagramaIA = require('../public/nova/diagrama-ia');
const { montar } = require('../lib/nova-ia');
const { PACKS, buildInstructions } = require('../lib/prompt-packs');
const editor = require('../public/archify-editor');
const archify = require('../lib/archify');

const req = (id, title, shall = '') => ({ id, title, shall, type: 'functional', scenarios: [] });
const snap = { requirements: [
  { capability: 'agenda', title: 'Agenda', requirements: [req('A-1', 'Marcar uma hora', 'Quando a pessoa escolhe uma hora, fica marcada (`POST /api/agenda`)'), req('A-2', 'Desmarcar', 'Quando a pessoa desiste, a hora fica livre'), req('A-3', 'Avisar na véspera', 'Na véspera, a pessoa recebe um aviso')] },
  { capability: 'financas', title: 'Finanças', requirements: [req('F-1', 'Ver o que falta receber', 'O dono vê o que cada um deve')] },
] };
const nova = { blocos: [{ id: 'b1', nome: 'Agenda', frase: 'guarda as horas', tipo: 'peca', pai: 's', ficheiros: ['server/agenda.js'] }, { id: 'b2', nome: 'Finanças', frase: 'soma o dinheiro', tipo: 'peca', pai: 's', ficheiros: ['server/financas.js'] }], ligacoes: [{ de: 'b2', para: 'b1', frase: 'pergunta quem veio' }], jornadas: [], regras: [{ id: 'r1', texto: 'Cada hora é só de uma pessoa', quem: 'o dono' }], canvas: {}, rotulos: {}, fios: [] };
const base = () => Contexto.reunir({ fio: Fio.fazer(Fio.deProjecto({ n: nova, snap })), blocos: nova.blocos, ligacoes: nova.ligacoes, desenhos: [{ id: 'seq:1', nome: 'Marcar pela página', texto: 'Cliente pede a hora' }] });
const modAgenda = (b) => b.fio.modulos.find((m) => m.nome === 'Agenda').id;

describe('o que se pode ligar', () => {
  it('junta tudo o que o projecto diz, cada coisa com o seu tipo', () => {
    const tipos = new Set([...base().itens.values()].map((x) => x.tipo));
    for (const t of ['regra', 'requisito', 'bloco', 'desenho']) assert.ok(tipos.has(t), t);
  });
  it('uma frase liga o módulo de que fala, e a regra que vale para todos', () => {
    const b = base();
    const s = Contexto.sugerir(b, 'o que acontece quando alguém desmarca uma hora na agenda', { modulos: [modAgenda(b)] });
    assert.ok([...s.escolhidos].some((id) => b.itens.get(id).nome === 'Desmarcar'));
    assert.ok(s.escolhidos.has('regra:r1'));
    assert.ok(![...s.escolhidos].some((id) => b.itens.get(id).nome === 'Ver o que falta receber'));
  });
  it('sem módulo nenhum, é o projecto inteiro por alto, e nunca as promessas todas', () => {
    const b = base();
    const s = Contexto.sugerir(b, 'xpto', { modulos: [] });
    assert.ok(s.escolhidos.has('bloco:b1') && s.escolhidos.has('bloco:b2'));
    assert.ok(![...s.escolhidos].some((id) => id.startsWith('requisito:')));
  });
});

describe('o pedido', () => {
  const b = base();
  const escolhidos = new Set(['regra:r1', 'bloco:b1', 'bloco:b2', 'requisito:agenda/A-1']);
  const itens = Contexto.referir(b, escolhidos);
  const texto = Contexto.montar({ frase: 'mostra-me como se marca uma hora', saida: 'passos', itens, ligacoes: b.ligacoes });
  it('leva as palavras da pessoa primeiro, e uma referência em cada linha', () => {
    assert.match(texto, /^O que a pessoa pediu:\nmostra-me como se marca uma hora\n/);
    assert.match(texto, /\[G1\] Cada hora é só de uma pessoa/);
    assert.match(texto, /\[R1\] Marcar uma hora: /);
    assert.match(texto, /\[B2\] precisa de \[B1\]: pergunta quem veio/);
  });
  it('o que se desligou não vai, nem as ligações a isso', () => {
    const so = Contexto.montar({ frase: 'x', saida: 'passos', itens: Contexto.referir(b, new Set(['bloco:b2'])), ligacoes: b.ligacoes });
    assert.doesNotMatch(so, /Agenda|precisa de/);
  });
  it('o que se lê é o que a IA recebe, sem um corte', () => {
    const comprido = `${texto}\n\n${'Uma nota escrita à mão. '.repeat(1500)}`.trim().slice(0, Contexto.LIMITE);
    for (const [t, corpo] of [[texto, { pedido: 'diagrama', tipo: 'passos' }], [comprido, { pedido: 'diagrama', tipo: 'conversa' }]]) {
      const { pack, input } = montar({ id: 'p', name: 'Salão', nova }, { ...corpo, contexto: t });
      assert.equal(pack, 'desenhar_diagrama');
      assert.ok(buildInstructions(pack, { project: null, input }, 'método').includes(t));
    }
  });
  it('acima do que cabe, ou com uma chave lá dentro, recusa-se e diz-se porquê', () => {
    const pede = (contexto) => () => montar({ id: 'p', name: 'Salão', nova }, { pedido: 'diagrama', tipo: 'passos', contexto });
    assert.throws(pede('a'.repeat(Contexto.LIMITE + 1)), /Desligue o que não for preciso/);
    assert.throws(pede(`${texto}\nsk_live_${'a1'.repeat(12)}`), /parece ter uma chave/);
  });
  it('o desenho do projecto e as opções também usam só o que a pessoa escolheu', () => {
    const p = { id: 'p', name: 'Salão', nova };
    assert.equal(montar(p, { pedido: 'desenhar', pai: '', contexto: texto }).input.projecto, texto);
    assert.equal(montar(p, { pedido: 'opcoes', pergunta: 'Que calendário?', contexto: texto }).input.projecto, texto);
  });
  it('as referências lêem-se do texto, mesmo mudado à mão', () => {
    const refs = Contexto.refsDe(`${texto}\n[R9] Uma linha minha: escrita agora`);
    assert.equal(refs.get('R9'), 'Uma linha minha');
    assert.equal(refs.get('G1'), 'Cada hora é só de uma pessoa');
    assert.equal(Contexto.porNomes('Porque [R9] manda', refs), 'Porque «Uma linha minha» manda');
  });
});

describe('o que a IA percebeu', () => {
  const { pack, input } = montar({ id: 'p', name: 'Salão', nova, workspace: { snapshot: snap } }, { pedido: 'perceber', texto: 'como se marca uma hora na agenda' });
  it('escolhe só do que existe, e devolve o módulo que a página conhece', () => {
    const m = input.modulos.find((x) => x.nome === 'Agenda');
    const { result, dropped } = PACKS[pack].validate({ percebi: 'Ver como se marca.', saida: 'passos', modulos: [{ id: m.id, porque: 'x' }, { id: 'M99' }], itens: [{ id: 'G1', porque: 'manda' }], perguntas: [{ pergunta: 'Pela página?', opcoes: ['Sim', 'Sim', 'Não'] }, { pergunta: 'Isto não é pergunta' }] }, { input });
    assert.deepEqual(result.modulos.map((x) => x.nome), ['Agenda']);
    assert.ok(base().fio.modulo(result.modulos[0].id));
    assert.deepEqual(result.itens.map((x) => x.id), ['regra:r1']);
    assert.deepEqual(result.perguntas, [{ pergunta: 'Pela página?', opcoes: ['Sim', 'Não'] }]);
    assert.equal(dropped, 1);
  });
  it('o que a pessoa já escolheu não muda', () => {
    const { result } = PACKS[pack].validate({ percebi: 'x', saida: 'dados' }, { input: { ...input, saida: 'conversa' } });
    assert.equal(result.saida, 'conversa');
  });
});

describe('o diagrama que volta', () => {
  const refs = new Map([['R1', 'Marcar uma hora'], ['B1', 'Agenda']]);
  const partes = [{ chave: 'a', nome: 'Escolhe a hora', quem: 'Cliente', tipo: 'passo', vem: ['r1', '[B1]', 'Z9'] }, { chave: 'b', nome: 'Está livre?', quem: 'Agenda', tipo: 'escolha', vem: ['B1'] }, { chave: 'c', nome: 'Fica dela', quem: 'Agenda', tipo: 'fim', vem: ['R1'] }, { chave: 'd', nome: 'Mostra outras', quem: 'Agenda', tipo: 'passo', vem: [] }];
  const ligacoes = [{ de: 'a', para: 'b' }, { de: 'b', para: 'c', diz: 'sim' }, { de: 'b', para: 'd', diz: 'não' }, { de: 'd', para: 'a' }, { de: 'a', para: 'nada' }];
  it('cada caixa diz de onde veio, e uma referência inventada não conta', () => {
    const d = DiagramaIA.ler({ titulo: 'Marcar', partes, ligacoes }, 'passos', refs);
    assert.deepEqual(d.partes.map((p) => p.vem), [['R1', 'B1'], ['B1'], ['R1'], []]);
    assert.equal(d.ligacoes.length, 4);
    assert.equal(d.deitadas, 1);
    assert.deepEqual(DiagramaIA.problemas(d), []);
  });
  it('com quase tudo sem origem, volta para trás', () => {
    const d = DiagramaIA.ler({ partes: partes.map((p) => ({ ...p, vem: [] })), ligacoes }, 'passos', refs);
    assert.match(DiagramaIA.problemas(d).join(' '), /Não diz de que linhas/);
  });
  it('uma escolha com uma só saída, e uma caixa solta, dizem-se', () => {
    const d = DiagramaIA.ler({ partes, ligacoes: ligacoes.slice(0, 2) }, 'passos', refs);
    assert.match(DiagramaIA.problemas(d).join(' '), /só tem uma saída/);
    assert.match(DiagramaIA.problemas(d).join(' '), /«Mostra outras» não está ligada/);
  });
  it('num ciclo, as colunas continuam a andar para a frente', () => {
    const d = DiagramaIA.ler({ partes, ligacoes }, 'passos', refs);
    const c = DiagramaIA.colunas(d.partes, d.ligacoes);
    assert.deepEqual(d.partes.map((p) => c.get(p.id)), [0, 1, 2, 2]);
  });
  const outros = {
    passos: { partes, ligacoes },
    conversa: { partes: [{ chave: 'a', nome: 'Cliente', tipo: 'pessoa', vem: ['R1'] }, { chave: 'b', nome: 'Agenda', tipo: 'servico', vem: ['B1'] }], ligacoes: [{ de: 'a', para: 'b', diz: 'está livre?', tipo: 'pede' }, { de: 'b', para: 'a', diz: 'está', tipo: 'responde' }] },
    partes: { partes: [{ chave: 'a', nome: 'Página', tipo: 'ecra', vem: ['R1'] }, { chave: 'b', nome: 'Agenda', faz: 'guarda as horas', tipo: 'servico', vem: ['B1'] }], ligacoes: [{ de: 'a', para: 'b', diz: 'pede as horas' }] },
    estados: { partes: [{ chave: 'a', nome: 'Pedida', tipo: 'inicio', vem: ['R1'] }, { chave: 'b', nome: 'Feita', tipo: 'fim', vem: ['R1'] }, { chave: 'c', nome: 'Desmarcada', tipo: 'falha', vem: ['R1'] }], ligacoes: [{ de: 'a', para: 'b', diz: 'a pessoa vem' }, { de: 'a', para: 'c', diz: 'desiste' }] },
    dados: { partes: [{ chave: 'a', nome: 'cliente', campos: [{ nome: 'id', chave: 'pk' }], vem: ['R1'] }, { chave: 'b', nome: 'marcacao', campos: [], vem: ['B1'] }], ligacoes: [{ de: 'a', para: 'b', tipo: 'um-muitos', diz: 'faz' }] },
  };
  for (const [tipo, r] of Object.entries(outros)) {
    it(`«${tipo}» dá um ficheiro que se abre e se muda, com a origem lá dentro`, async () => {
      const d = DiagramaIA.ler({ titulo: `Um de ${tipo}`, ...r }, tipo, refs);
      const f = DiagramaIA.paraArchify(d, { nomes: refs, ficheiros: { B1: ['server/agenda.js'] } });
      assert.deepEqual(editor.problems(JSON.stringify(f)), []);
      assert.deepEqual(f.meta.canvas.vem[d.partes[1].id], [refs.get(d.partes[1].vem[0])]);
      if (tipo !== 'passos') { const o = await archify.render(JSON.stringify(f)); assert.ok(o.ok, JSON.stringify(o.diagnostics)); }
      if (tipo === 'partes') assert.deepEqual(f.components[1].sources, [{ path: 'server/agenda.js', label: 'código' }]);
    });
  }
});
