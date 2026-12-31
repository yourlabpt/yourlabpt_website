/** The phases and the proposal are one list: what is promised is what is planned, built and paid for. */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const comercial = require('../lib/nova-comercial');
const nova = require('../lib/nova');
const gerador = require('../lib/proposal-generator');
const { definirCasa } = nova;

const foto = (fases) => ({ snapshot: { phases: fases, requirements: [{ capability: 'marcar', requirements: [{ id: 'FR-1', title: 'Marcar uma hora', type: 'functional' }, { id: 'TC-1', title: 'Teste', type: 'test_case' }, { id: 'NF-1', title: 'Responder depressa', type: 'non_functional' }] }] } });
const F = (n, title, mais = {}) => ({ number: n, file: `yourlab/phases/0${n}-x.md`, title, weeks: 2, status: 'planned', objective: `Fim da ${n}`, deliverables: [`Entrega ${n}`], closeCriteria: ['Alguém usou'], features: [], ...mais });
const projecto = (over = {}) => ({ id: 'p1', name: 'Agenda', clientName: 'Salão', phases: [{ id: 'F1', name: 'Fase 1 - Antiga', durationWeeks: 3 }], workspace: foto([F(1, 'Marcar', { status: 'active', features: [{ title: 'Escolher a hora', requirements: ['marcar'], text: '' }] }), F(2, 'Avisar')]), requirements: [{ id: 'R9', title: 'Enviar um aviso', type: 'functional', phase: 'Fase 2 - Avisar' }], ...over });
const config = (p, valores = [1000, 500]) => { const c = gerador.buildProposalConfigDefaults(p); c.phases = c.phases.map((f, i) => ({ ...f, amount: valores[i] })); return { ...c, payment: gerador.computePaymentMilestones(c) }; };
const pessoa = (p, op, args) => nova.aplicar(p, { op, args }, { nome: 'Ana', quemId: 'u1' });
const ver = (p) => nova.paraQuemVe(p, { id: 'u1', role: 'super_admin' });

describe('as fases', () => {
  it('são as do repositório quando as há, e só senão as da plataforma', () => {
    assert.deepEqual(comercial.fasesDe(projecto()).map((f) => f.nome), ['Marcar', 'Avisar']);
    assert.deepEqual(comercial.fasesDe(projecto({ workspace: null })).map((f) => f.nome), ['Antiga']);
  });
  it('juntam os requisitos do repositório e os da plataforma, sem os testes', () => {
    const [a, b] = comercial.fasesDe(projecto());
    assert.deepEqual(a.requisitos.map((r) => r.id), ['FR-1', 'NF-1']);
    assert.deepEqual(b.requisitos.map((r) => r.id), ['R9']);
  });
});

describe('a proposta', () => {
  it('nasce das fases, em palavras do cliente, sem números de requisitos', () => {
    const { html, markdown } = gerador.renderProposalHtml(projecto(), config(projecto()));
    for (const x of ['Escolher a hora', 'Marcar uma hora', 'Entrega 1', 'Alguém usou', 'Enviar um aviso']) assert.ok(markdown.includes(x), x);
    // The slides are short: the phases by name, and what each one is for.
    for (const x of config(projecto()).phases) assert.ok(html.includes(x.name), x.name);
    assert.ok(!/FR-1|NF-1|Responder depressa|V-cycle/.test(html));
  });
  it('o que se enviou não muda quando o plano muda', () => {
    const p = projecto();
    const c = config(p);
    const antes = gerador.renderProposalHtml(p, c).html;
    p.workspace.snapshot.phases = [];
    assert.equal(gerador.renderProposalHtml(p, gerador.normalizeProposalConfig(c, p)).html, antes);
  });
  it('um nome com código não entra como código', () => {
    const p = projecto({ clientName: '<img src=x onerror=alert(1)>' });
    const { html } = gerador.renderProposalHtml(p, config(p));
    assert.ok(!html.includes('<img src=x') && html.includes('&lt;img src=x'));
  });
  it('guarda o que prometeu, e nunca os valores', () => {
    const p = projecto();
    nova.registarProposta(p, 'g1', config(p, [1234, 777]));
    const texto = JSON.stringify(p.nova.comercial);
    assert.ok(texto.includes('Entrega 1'));
    assert.ok(!/1234|777|amount|valor/.test(texto));
  });
});

describe('os pagamentos', () => {
  const aceite = () => { const p = projecto(); nova.registarProposta(p, 'g1', config(p)); pessoa(p, 'proposta_estado', { id: 'g1', estado: 'aceite' }); return p; };
  it('fechar uma fase deixa pedir o pagamento dela, e só o dela', () => {
    const p = aceite();
    const estados = () => Object.fromEntries(ver(p).pagamentos.map((m) => [m.id, m.estado]));
    assert.deepEqual(estados(), { initial: 'por_pedir', phase_1: 'por_vir', phase_2: 'por_vir', final: 'por_vir' });
    p.workspace.snapshot.phases[0].status = 'done';
    assert.equal(estados().phase_1, 'por_pedir');
    p.workspace.snapshot.phases[1].status = 'done';
    assert.equal(estados().final, 'por_pedir');
    pessoa(p, 'pagamento_estado', { proposta: 'g1', id: 'phase_1', estado: 'recebido' });
    assert.equal(estados().phase_1, 'recebido');
  });
  it('só uma proposta está aceite, e só uma pessoa o diz', () => {
    const p = aceite();
    nova.registarProposta(p, 'g2', config(p));
    assert.throws(() => nova.aplicar(p, { op: 'proposta_estado', args: { id: 'g2', estado: 'aceite' } }, { nome: 'Claude', quemId: '' }), /uma pessoa/);
    pessoa(p, 'proposta_estado', { id: 'g2', estado: 'aceite' });
    assert.equal(p.nova.comercial.propostas.g1.estado, 'substituida');
  });
  it('diz onde o plano e a proposta aceite deixaram de bater certo', () => {
    const p = aceite();
    assert.deepEqual(ver(p).diferencas, []);
    p.workspace.snapshot.phases[0].weeks = 5;
    p.workspace.snapshot.phases[1].deliverables = [];
    p.workspace.snapshot.phases.push(F(3, 'Relatórios'));
    assert.deepEqual(ver(p).diferencas.map((x) => x.id.split(':')[0]), ['sem', 'ent', 'nova']);
  });
});

describe('uma proposta só para uma parte do plano', () => {
  const { normalizeProposalConfig, computePaymentMilestones } = require('../lib/proposal-generator');
  const c = {};
  const fonte = require('fs').readFileSync(require('path').join(__dirname, '../public/nova/fases.js'), 'utf8');
  require('vm').runInNewContext(`${fonte.slice(fonte.indexOf('const comValor'), fonte.indexOf('/** As condições, uma por fase'))}\nthis.comValor = comValor; this.frase = fraseDeFora;`, c);
  it('as fases sem valor ficam de fora, e as outras contam-se de um em diante', () => {
    const r = JSON.parse(JSON.stringify(c.comValor([{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], (i) => ['', '1250,50', '0'][i])));
    assert.deepEqual(r.phases, [{ id: 'b', name: 'B', amount: 1250.5, order: 1 }]);
    assert.deepEqual(r.leftOut, [{ id: 'a', name: 'A' }, { id: 'c', name: 'C' }]);
    assert.match(c.frase(r.leftOut)[0], /Estas fases ficam para depois.*A; C$/);
    assert.equal(c.frase([]).length, 0);
  });
  it('o que se deixou de fora de propósito não conta como diferença, e uma fase nova conta', () => {
    const p = projecto();
    const todas = config(p);
    const parte = normalizeProposalConfig({ ...todas, phases: todas.phases.slice(0, 1), leftOut: todas.phases.slice(1).map((f) => ({ id: f.id, name: f.name })) }, p);
    nova.registarProposta(p, 'g1', { ...parte, payment: computePaymentMilestones(parte) });
    pessoa(p, 'proposta_estado', { id: 'g1', estado: 'aceite' });
    assert.deepEqual(ver(p).diferencas, []);
    p.workspace.snapshot.phases.push(F(3, 'Relatórios'));
    assert.deepEqual(ver(p).diferencas.map((x) => x.id.split(':')[0]), ['nova']);
  });
});

describe('o que se paga em dinheiro, e o resto', () => {
  const base = { projectName: 'Horta', phases: [{ id: 'a', name: 'MVP 1 · Semear', amount: 1000, durationWeeks: 2 }, { id: 'b', name: 'Colher', amount: 1000, durationWeeks: 1 }], initialPercent: 35, finalPercent: 30 };
  const faz = (x) => { const c = gerador.normalizeProposalConfig({ ...base, ...x }, {}); return { c, v: gerador.validateProposalConfig(c), p: gerador.computePaymentMilestones(c), ...gerador.renderProposalHtml({}, c) }; };
  it('a parte trocada sai do dinheiro, e o que se paga por inteiro entra ao começar', () => {
    const { p } = faz({ deferPercent: 40, deferName: '10 % das vendas', extras: [{ name: 'Domínio', amount: 15 }] });
    assert.deepEqual([p.work, p.deferred, p.extras, p.total, p.full], [2000, 800, 15, 1215, 2015]);
    assert.deepEqual(p.milestones.map((m) => m.amount), [435, 210, 210, 360]);
    assert.equal(p.milestones.reduce((t, m) => t + m.amount, 0), 1215);
  });
  it('sem nada disto, os pagamentos são os de sempre', () => {
    const { p } = faz({});
    assert.deepEqual([p.total, p.milestones.map((m) => m.percent)], [2000, [35, 17.5, 17.5, 30]]);
  });
  it('uma troca sem dizer pelo quê não passa', () => assert.match(faz({ deferPercent: 40 }).v.errors.join(), /em troca/));
  it('mostra lado a lado o que está e o que não está no preço, e cada página só existe se tiver o que dizer', () => {
    const { html, markdown } = faz({ included: ['Agenda'], exclusions: ['Loja'], clientSide: ['Marca'], monthlyCosts: ['Por mês | Valor', 'Servidor | 20 €'], openQuestions: ['Que cor? | Até Maio'] });
    for (const x of ['Incluído no preço', 'Agenda', 'Não incluído', 'Loja', 'Trata o cliente', 'Marca', 'Servidor', 'Que cor?', 'Até Maio']) assert.ok(html.includes(x), x);
    assert.ok(markdown.includes('| Servidor | 20 € |'));
    assert.ok(!html.includes('MVP 1'), 'the plan number goes');
    assert.equal((html.match(/<section class="slide/g) || []).length, 6);
    assert.equal((faz({}).html.match(/<section class="slide/g) || []).length, 5);
  });
  it('sem nada para o fim, paga-se ao assinar e depois só cada entrega aceite', () => {
    const { p, html } = faz({ finalPercent: 0 });
    assert.deepEqual(p.milestones.map((m) => [m.key, m.amount]), [['initial', 700], ['phase_1', 650], ['phase_2', 650]]);
    assert.ok(html.includes('Depois, só o que aceitar.') && !html.includes('Entrega final'));
  });
  it('os valores por dentro de cada fase têm de dar o valor dela', () => {
    const certo = ['100 | 600 | Regar sozinha | 300 | Plantas', '1000 | 0 | | 0 |'];
    assert.equal(faz({ parts: certo }).v.valid, true);
    assert.ok(faz({ parts: certo }).html.includes('Regar sozinha'));
    assert.match(faz({ parts: ['100 | 600 | x | 200 | y', certo[1]] }).v.errors.join(), /Por dentro de «MVP 1 · Semear», os valores somam 900, e a fase custa 1000/);
  });
  it('desenha os módulos, com uma seta por ligação, e no telemóvel diz a que se liga', () => {
    const { html } = faz({ modules: ['Terra | Semear | a | Regar', 'Terra | *Regar | b | Colher; Vender', 'Casa | Vender | c', 'Casa | Colher | d | Vender', 'Dados | Base | todos guardam aqui'] });
    assert.equal((html.match(/marker-end="url\(#seta\)"/g) || []).length, 4);
    assert.ok(html.includes('modulo forte') && html.includes('Liga-se a: Colher, Vender') && html.includes('modulo  faixa'));
  });
  it('a manutenção soma o fixo e a parte do que se recebe', () => {
    const { html } = faz({ maintenanceAmount: 125, maintenancePercent: 2, maintenanceOf: 'da comissão', maintenanceName: 'comissão', reviewTitle: 'Ao 6.º mês.', reviewItems: ['Se parar | Paga-se o resto'] });
    const simples = html.replace(/[\u00a0\u202f]/g, ' ');
    for (const v of ['125 €', '127 €', '145 €', 'mais 2 % da comissão', 'Num mês sem comissão', 'Num mês com 100 € de comissão', 'Paga-se o resto']) assert.ok(simples.includes(v), v);
    assert.ok(!faz({}).html.includes('Manutenção.'));
  });
  it('leva as letras e o logótipo dentro, e não vai buscar nada à internet', () => {
    const { html } = faz({});
    assert.ok(html.includes('font/woff2;base64,') && html.includes('image/png;base64,'));
    assert.ok(!/(src|href)="https?:|url\(https?:/.test(html));
  });
});

describe('o que vai com uma tarefa', () => {
  it('leva a fase e o que o cliente aceitou, sem dinheiro, mesmo sem desenho', () => {
    const p = projecto({ workItems: [{ id: 't1', title: 'Aviso', linkedRequirementIds: ['R9'] }, { id: 't2', title: 'Outra' }] });
    nova.registarProposta(p, 'g1', config(p));
    pessoa(p, 'proposta_estado', { id: 'g1', estado: 'aceite' });
    definirCasa({ regras: 'Escrever em português' });
    const d = nova.desenhoDaTarefa(p, 't1');
    definirCasa({ regras: '' });
    assert.equal(d.fase.nome, 'Fase 2: Avisar');
    assert.deepEqual(d.fase.prometidoAoCliente, ['Entrega 2']);
    assert.equal(d.regrasDaCasa, 'Escrever em português');
    assert.equal(nova.desenhoDaTarefa(p, 't2').fase.nome, 'Fase 1: Marcar');
  });
  it('um cliente não vê fases, pagamentos nem diferenças', () => {
    const v = nova.paraQuemVe(projecto({ memberUserIds: ['c1'] }), { id: 'c1', role: 'client' });
    assert.ok(!('comercial' in v) && !('pagamentos' in v) && !('fases' in v));
  });
});

describe('a página Plano leva as fases à IA', () => {
  it('com as entregas e as diferenças, e nunca com valores', () => {
    const p = projecto();
    nova.registarProposta(p, 'gen_1', config(p));
    pessoa(p, 'proposta_estado', { id: 'gen_1', estado: 'aceite' });
    p.workspace.snapshot.phases[0].deliverables = ['Outra entrega'];
    const t = JSON.stringify(require('../lib/nova-pagina').pagina(p, 'Plano'));
    assert.ok(t.includes('Outra entrega') && t.includes('Entrega 1') && t.includes('proposta aceite'));
    assert.ok(!/1000|amount|500/.test(t));
  });
});
