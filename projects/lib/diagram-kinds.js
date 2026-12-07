/**
 * What each diagram in yourlab/diagrams/ is for.
 *
 * A diagram is still plain Mermaid (GUIDE.md). Its type says which question it answers,
 * which rules it keeps and how it starts when created; the same type goes into every AI
 * prompt that touches the file, so a change to a C4 container diagram is asked as one.
 *
 * Types: the C4 model's levels (c4model.com — context, containers, components,
 * deployment, dynamic) plus the supporting kinds Archify routes questions to (workflow,
 * dataflow, lifecycle, class, tree, timeline). Entities stay in database.md: one home.
 *
 * The type is the `%% kind: <id>` line, or read from the first Mermaid statement.
 * Checks are the mechanical half of the C4 diagram review checklist: title, labelled
 * arrows, technology on containers. Everything else is judgement, left to a person.
 */

const COMMON_RULES = [
  'Título na primeira linha, `%% title: …`, a dizer o tipo e o âmbito (ex.: «Contentores do City Pass»).',
  'Mantenha a linha `%% kind:` e todas as linhas `%% code:`.',
  'O mesmo módulo tem o mesmo nome em todos os diagramas.',
  'Cada seta tem um rótulo com a intenção, no sentido da seta. Evite «usa».',
];

// Editor buttons: what each type is made of, one line each.
const FLOW = [['Nó', '  A[Nome]\n'], ['Ligação com texto', '  A -->|texto| B\n'], ['Grupo', '  subgraph Nome\n    A\n  end\n'], ['Base de dados', '  Base[(Base de dados)]\n']];
const CODE = ['Ligação ao código', '%% code: id = pasta\n'];
const REL = ['Seta', '  Rel(de, para, "O que pede ou envia", "Protocolo")\n'];
const CONTAINER = ['Contentor', '  Container(id, "Nome", "Tecnologia", "O que faz")\n'];

const KINDS = [
  {
    id: 'contexto',
    label: 'Contexto (C4 nível 1)',
    question: 'Quem usa o sistema e com que sistemas externos fala.',
    draw: ['C4Context', 'flowchart', 'graph'],
    snippets: [['Pessoa', '  Person(id, "Nome", "O que faz")\n'], ['Sistema externo', '  System_Ext(id, "Nome", "O que faz")\n'], ['Seta', '  Rel(de, para, "O que pede ou envia")\n']],
    rules: [
      'Um só sistema no centro: o nosso. À volta, as pessoas (Person) e os sistemas externos (System_Ext).',
      'Nada de tecnologia nem de módulos internos: isso é dos contentores.',
    ],
    body: `C4Context
  Person(cliente, "Cliente", "Quem usa a aplicação")
  System(sistema, "{title}", "O que o sistema faz, numa frase")
  System_Ext(externo, "Sistema externo", "Com quem o sistema fala")
  Rel(cliente, sistema, "Faz pedidos em")
  Rel(sistema, externo, "Envia dados para")`,
  },
  {
    id: 'contentores',
    label: 'Contentores (C4 nível 2)',
    question: 'As peças que correm separadas (app, API, base de dados) e como falam entre si.',
    draw: ['C4Container', 'flowchart', 'graph'],
    snippets: [CONTAINER, ['Base de dados', '  ContainerDb(id, "Nome", "Tecnologia", "O que guarda")\n'], REL, CODE],
    rules: [
      'Um contentor corre ou guarda dados por si: app web, API, base de dados, fila. Um módulo de código não é um contentor.',
      'Cada contentor diz a tecnologia, no 3.º campo ("Node.js", "SQLite").',
      'Cada seta diz o que passa e por onde (4.º campo: "HTTPS", "SQL").',
      'Cada contentor liga-se à pasta do código com `%% code:`.',
    ],
    body: `C4Container
  Person(utilizador, "Utilizador", "Quem usa a aplicação")
  System_Boundary(sistema, "{title}") {
    Container(web, "Aplicação web", "HTML, JS", "O que o utilizador vê")
    Container(api, "API", "Node.js", "As regras do negócio")
    ContainerDb(base, "Base de dados", "SQLite", "Guarda os dados")
  }
  Rel(utilizador, web, "Abre no browser", "HTTPS")
  Rel(web, api, "Pede e envia dados", "JSON/HTTPS")
  Rel(api, base, "Lê e grava", "SQL")`,
  },
  {
    id: 'componentes',
    label: 'Componentes (C4 nível 3)',
    question: 'Os módulos dentro de um contentor e quem depende de quem.',
    draw: ['C4Component', 'flowchart', 'graph'],
    snippets: [...FLOW, CODE],
    rules: [
      'Um contentor por diagrama. Cada nó é um módulo (uma pasta) e tem a sua linha `%% code:`.',
      'Seta de A para B: A depende de B (chama, importa).',
    ],
    body: `flowchart LR
  rotas["Rotas · recebe os pedidos"] -->|chama| servicos["Serviços · regras do negócio"]
  servicos -->|lê e grava| dados["Dados · acesso à base"]

%% code: rotas = src/routes
%% code: servicos = src/services
%% code: dados = src/db`,
  },
  {
    id: 'implantacao',
    label: 'Implantação (C4)',
    question: 'Onde cada contentor corre: servidor, alojamento, serviços geridos.',
    draw: ['C4Deployment', 'flowchart', 'graph'],
    snippets: [['Máquina', '  Deployment_Node(id, "Nome", "Sistema") {\n  }\n'], CONTAINER, REL],
    rules: [
      'Cada nó de implantação é uma máquina ou serviço real, com o sistema ou o fornecedor.',
      'Dentro dele, os contentores que lá correm, com os nomes do diagrama de contentores.',
      'As setas dizem o protocolo.',
    ],
    body: `C4Deployment
  Deployment_Node(browser, "Browser do cliente", "Chrome, Safari") {
    Container(web, "Aplicação web", "HTML, JS", "O que o utilizador vê")
  }
  Deployment_Node(servidor, "Servidor", "Linux, Docker") {
    Container(api, "API", "Node.js", "As regras do negócio")
    ContainerDb(base, "Base de dados", "SQLite", "Ficheiro no disco")
  }
  Rel(web, api, "Pede e envia dados", "HTTPS")
  Rel(api, base, "Lê e grava", "SQL")`,
  },
  {
    id: 'sequencia',
    label: 'Sequência (C4 dinâmico)',
    question: 'Um pedido a atravessar o sistema, passo a passo, com a resposta e o caminho de erro.',
    draw: ['sequenceDiagram', 'C4Dynamic'],
    snippets: [['Participante', '  participant X as Nome\n'], ['Pedido', '  A->>B: O que pede\n'], ['Resposta', '  B-->>A: O que devolve\n'], ['Caminho de erro', '  alt corre bem\n    B-->>A: Confirmado\n  else falha\n    B-->>A: Erro e motivo\n  end\n']],
    rules: [
      'Um cenário por diagrama; o título diz qual (ex.: «Validar um cupão»).',
      'Os participantes são os contentores ou componentes dos outros diagramas, com os mesmos nomes.',
      'Inclua a resposta e, se existir, o caminho de erro (alt / else).',
    ],
    body: `sequenceDiagram
  actor U as Utilizador
  participant W as Aplicação web
  participant A as API
  participant B as Base de dados
  U->>W: Faz o pedido
  W->>A: Envia os dados
  A->>B: Grava
  alt corre bem
    A-->>W: Confirmado
  else falha
    A-->>W: Erro e motivo
  end
  W-->>U: Mostra o resultado`,
  },
  {
    id: 'fluxo',
    label: 'Fluxo de trabalho',
    question: 'Um processo com decisões: quem faz o quê, por que ordem, e o que acontece em cada caminho.',
    draw: ['flowchart', 'graph'],
    snippets: [['Passo', '  A[O que se faz]\n'], ['Decisão', '  D{Pergunta?}\n  D -->|Sim| A\n  D -->|Não| B\n'], ['Fim', '  F([Fim])\n']],
    rules: [
      'Cada decisão é um losango {Pergunta?} e cada saída tem o rótulo da resposta (-->|Sim|).',
      'Um início e pelo menos um fim.',
      'Passos em linha, sem decisões, são um workflow (yourlab/workflows/), não um diagrama.',
    ],
    body: `flowchart TD
  inicio([Início]) --> passo[Primeiro passo]
  passo --> decisao{Correu bem?}
  decisao -->|Sim| fim([Fim])
  decisao -->|Não| corrigir[Corrigir] --> passo`,
  },
  {
    id: 'dados',
    label: 'Fluxo de dados',
    question: 'De onde vêm os dados, por onde passam e quem os usa (importações, relatórios, integrações).',
    draw: ['flowchart', 'graph'],
    snippets: [['Fonte', '  F[(Fonte)]\n'], ['Transformação', '  T[O que faz aos dados]\n'], ['Seta com dados', '  A -->|que dados passam| B\n']],
    rules: [
      'Nós são fontes, transformações e destinos; cada seta diz que dados passam.',
      'Dados pessoais (RGPD) ficam marcados no rótulo da seta.',
    ],
    body: `flowchart LR
  fonte[(Folha de cálculo)] -->|clientes e moradas · RGPD| importar[Importação]
  importar -->|registos validados| base[(Base de dados)]
  base -->|totais por mês| relatorio[Relatório mensal]`,
  },
  {
    id: 'estados',
    label: 'Estados',
    question: 'Por que estados passa uma coisa (encomenda, pedido, cupão) e o que a faz mudar.',
    draw: ['stateDiagram-v2', 'stateDiagram'],
    snippets: [['Início', '  [*] --> Estado\n'], ['Transição', '  A --> B: evento\n'], ['Fim', '  Estado --> [*]\n']],
    rules: [
      'Uma coisa por diagrama; o título diz qual.',
      'Cada transição diz o evento que a causa (Activo --> Usado: lido no restaurante).',
      'Marque o início [*] e os estados finais.',
    ],
    body: `stateDiagram-v2
  [*] --> Rascunho
  Rascunho --> Activo: publicado
  Activo --> Concluido: terminado
  Activo --> Cancelado: cancelado
  Concluido --> [*]
  Cancelado --> [*]`,
  },
  {
    id: 'classes',
    label: 'Classes',
    question: 'Os tipos do código, os campos que explicam o domínio e como se relacionam.',
    draw: ['classDiagram'],
    snippets: [['Classe', '  class Nome {\n    +campo\n  }\n'], ['Relação', '  A "1" --> "*" B : verbo\n']],
    rules: [
      'Só os campos e métodos que explicam o domínio, não todos.',
      'As tabelas guardadas vivem em database.md; aqui ficam os tipos do código.',
    ],
    body: `classDiagram
  class Cliente {
    +nome
  }
  class Encomenda {
    +estado
    +confirmar()
  }
  Cliente "1" --> "*" Encomenda : faz`,
  },
  {
    id: 'arvore',
    label: 'Árvore',
    question: 'Como uma coisa se divide: funcionalidades, capacidades, módulos.',
    draw: ['mindmap'],
    rules: ['Um só pai por ramo.', 'No máximo três níveis; mais fundo merece outro diagrama.'],
    body: `mindmap
  root(({title}))
    Primeira parte
      Pormenor
    Segunda parte`,
  },
  {
    id: 'cronologia',
    label: 'Cronologia',
    question: 'O que aconteceu quando: entregas, versões, incidentes.',
    draw: ['timeline'],
    snippets: [['Acontecimento', '  AAAA-MM-DD : O que aconteceu\n']],
    rules: [
      'Datas reais, AAAA-MM-DD. Uma data que não se sabe vai para questions.md, nunca inventada.',
      'Um acontecimento por linha.',
    ],
    body: `timeline
  AAAA-MM-DD : Primeira versão entregue
  AAAA-MM-DD : Testes com o cliente`,
  },
  {
    id: 'jornada',
    label: 'Jornada do utilizador',
    question: 'O que uma pessoa faz, passo a passo, e como corre cada passo para ela.',
    draw: ['journey'],
    snippets: [['Secção', '  section Fase\n'], ['Tarefa', '    O que faz: 3: Quem\n']],
    rules: ['Secções são fases da experiência; cada tarefa tem nota de 1 a 5 e quem a faz.'],
    body: `journey
  section Descobrir
    Encontra o serviço: 3: Cliente
  section Usar
    Faz o pedido: 4: Cliente`,
  },
  {
    id: 'entidades',
    label: 'Entidades',
    question: 'As tabelas e as ligações entre elas.',
    draw: ['erDiagram'],
    rules: ['As entidades vivem em yourlab/database.md; o diagrama delas é desenhado a partir de lá.'],
    body: '',
  },
];

const BY_ID = new Map(KINDS.map((kind) => [kind.id, kind]));

// The type a first statement implies when the file does not say. Flowcharts are
// processes unless the file says otherwise.
const NATIVE = {
  C4Context: 'contexto',
  C4Container: 'contentores',
  C4Component: 'componentes',
  C4Deployment: 'implantacao',
  C4Dynamic: 'sequencia',
  sequenceDiagram: 'sequencia',
  'stateDiagram-v2': 'estados',
  stateDiagram: 'estados',
  classDiagram: 'classes',
  erDiagram: 'entidades',
  mindmap: 'arvore',
  timeline: 'cronologia',
  journey: 'jornada',
  flowchart: 'fluxo',
  graph: 'fluxo',
};

function linesOf(source) { return String(source || '').split(/\r?\n/); }

function firstKeyword(source) {
  const line = linesOf(source).map((l) => l.trim()).find((l) => l && !l.startsWith('%%')) || '';
  return line.split(/\s/)[0];
}

function declared(source) {
  for (const line of linesOf(source)) {
    const match = line.trim().match(/^%%\s*kind:\s*(\S+)/i);
    if (match) return match[1].toLowerCase();
  }
  return '';
}

/** The type of a diagram: declared, or implied by its first statement. Null for others (gantt, pie…). */
function kindOf(source) {
  return BY_ID.get(declared(source) || NATIVE[firstKeyword(source)]) || null;
}

/** The comma-separated arguments of `Name(a, "b, c", d)`, quotes removed. */
function argsOf(text) {
  const args = [''];
  let quoted = false;
  for (const ch of text) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) args.push('');
    else args[args.length - 1] += ch;
  }
  return args.map((arg) => arg.trim());
}

const C4_CALL = /^\s*([A-Za-z_]+)\s*\((.*)\)\s*\{?\s*$/;

/** What a reader would miss, as { line, level, message }. Never blocks a save. */
function check(source) {
  const out = [];
  const lines = linesOf(source);
  const add = (line, level, message) => out.push({ line, level, message });
  const name = declared(source);
  if (name && !BY_ID.has(name)) add(1, 'warning', `Tipo «${name}» desconhecido. Use um de: ${KINDS.map((k) => k.id).join(', ')}.`);
  const kind = kindOf(source);

  // Two lines run together (an edit or an AI answer lost a line break) break the code links.
  lines.forEach((text, index) => {
    if ((text.match(/%%/g) || []).length > 1) add(index + 1, 'warning', 'Duas linhas juntas numa só: separe cada `%%` na sua linha.');
  });

  const hasTitle = lines.some((l) => /^\s*%%\s*title:\s*\S/i.test(l) || /^\s*title\s+\S/.test(l));
  if (!hasTitle) add(1, 'warning', 'Sem título: escreva `%% title: …` na primeira linha, com o tipo e o âmbito.');
  if (!kind) return out;

  const keyword = firstKeyword(source);
  if (!kind.draw.includes(keyword)) add(1, 'warning', `Um diagrama de ${kind.label} desenha-se com ${kind.draw.join(' ou ')}, não ${keyword || 'nada'}.`);
  if (kind.id === 'entidades') add(1, 'warning', kind.rules[0]);
  if (kind.id === 'estados' && !lines.some((l) => l.includes('[*]'))) add(1, 'info', 'Sem início: marque o estado inicial com [*] --> Estado.');
  if (kind.id === 'componentes' && !lines.some((l) => /^\s*%%\s*code:/.test(l))) add(1, 'info', 'Ligue cada módulo à sua pasta com `%% code: Nó = pasta`.');

  // C4 notation: every relationship labelled, every container and component with its technology.
  lines.forEach((text, index) => {
    const call = text.match(C4_CALL);
    if (!call) return;
    const [, fn, rest] = call;
    const args = argsOf(rest);
    if (/^(Bi)?Rel(_[A-Za-z]+)?$/.test(fn) && !args[2]) add(index + 1, 'warning', `Seta ${args[0]} → ${args[1]} sem rótulo: diga o que passa ou o que pede.`);
    if (fn === 'RelIndex' && !args[3]) add(index + 1, 'warning', `Passo ${args[0]} sem rótulo.`);
    if (/^(Container|Component)(Db|Queue)?(_Ext)?$/.test(fn) && !args[2]) add(index + 1, 'warning', `${args[1] || args[0]} sem tecnologia: escreva-a no 3.º campo.`);
  });
  return out;
}

/** A new diagram of this type, ready to edit. */
function template(id, title) {
  const kind = BY_ID.get(id);
  if (!kind) throw new Error(`Tipo de diagrama desconhecido: ${id}.`);
  if (!kind.body) throw new Error(kind.rules[0]);
  return `%% title: ${title}\n%% kind: ${kind.id}\n${kind.body.replace(/\{title\}/g, title.replace(/"/g, "'"))}\n`;
}

/** The type and its rules, for the prompt of any AI job that reads or writes this diagram. */
function promptNote(source) {
  const kind = kindOf(source);
  if (!kind) return `Regras de qualquer diagrama:\n${COMMON_RULES.map((r) => `- ${r}`).join('\n')}`;
  return [
    `Este diagrama é do tipo «${kind.label}» (\`%% kind: ${kind.id}\`): ${kind.question}`,
    'Regras deste tipo:',
    ...[...kind.rules, ...COMMON_RULES].map((r) => `- ${r}`),
  ].join('\n');
}

/** `Tipo: … — …` for a diagram, '' for anything else (a workflow, a gantt). */
function oneLine(source) {
  const kind = kindOf(source);
  return kind ? `Tipo: ${kind.label} — ${kind.question}` : '';
}

/** For pickers: id, label and the question each type answers. */
function list() {
  return KINDS.filter((kind) => kind.body).map(({ id, label, question, snippets = [] }) => ({ id, label, question, snippets }));
}

/** The GUIDE.md table, so the guide never drifts from this file. */
function guideTable() {
  return [
    '| kind | Responde a | Desenha-se com |',
    '|---|---|---|',
    ...KINDS.map((kind) => `| \`${kind.id}\` | ${kind.question} | ${kind.draw.join(', ')} |`),
  ].join('\n');
}

module.exports = { KINDS, kindOf, check, template, promptNote, oneLine, list, guideTable };
