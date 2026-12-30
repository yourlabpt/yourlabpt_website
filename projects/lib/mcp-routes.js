/**
 * The platform's MCP server, for Claude: tasks in, changes out.
 *
 * Streamable HTTP, stateless: every POST /api/projects/mcp is one JSON-RPC message and
 * gets one JSON answer — no session, no SSE, nothing to install on the person's side.
 * Add it in Claude with the platform URL and an access key (Conta → Claude).
 *
 * Each tool calls the platform's own API on loopback with the caller's key, so a tool can
 * do exactly what that person can do in the browser, through the same checks — and
 * nothing here knows about storage.
 * ponytail: loopback HTTP per tool call; call the route handlers in-process if latency matters.
 */
const GUIDE = 'yourlab/GUIDE.md';
const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER_INFO = { name: 'yourlab', version: '1.0.0' };

const fs = require('fs/promises');
const path = require('path');
const promptRegistry = require('./prompt-registry');
const claudePrompts = require('./claude-prompts');
const Guia = require('../public/nova/guia');
const CanvasGuia = require('../public/nova/canvas-guia');
const Principios = require('../public/nova/principios');

// Not editable: the platform refuses to merge without it (lib/trace.js), so Claude is always told.
const MASTER = 'REGRA-MESTRA: o trabalho deixa sempre os seus artefactos. Código, requisitos e decisões chegam com a documentação que os descreve, no mesmo ramo. No fim, concluir_tarefa diz os testes e, se nenhum artefacto mudou, porquê. Não escreva registos de sessão em ficheiros. Sem isso a plataforma não deixa juntar: `missing`, na resposta, diz o que falta.';

/** What a client is told on connecting: the admin's version from the Claude page, then the master rule. */
async function instructionsFor(dataDir) {
  const { body } = await promptRegistry.activeMethod(dataDir, 'claude-mcp', claudePrompts.PROMPTS['claude-mcp'].body);
  return `${body}\n\n## ${claudePrompts.PROMPTS['claude-escrita'].label}\n\n${await claudePrompts.writingStyle(dataDir)}\n\n${MASTER}`;
}

// The task's way in and out: turning one off breaks the sessions, so these stay on.
const CORE = new Set(['listar_projectos', 'ler_tarefa', 'comecar_tarefa', 'registar_progresso', 'confirmar_ligacao', 'perguntar_pessoa', 'concluir_tarefa', 'validar', 'ler_skill']);
const SETTINGS_FILE = 'mcp-tools.json';

async function disabledTools(dataDir) {
  try {
    const parsed = JSON.parse(await fs.readFile(path.join(dataDir, SETTINGS_FILE), 'utf8'));
    return new Set((parsed.disabled || []).filter((name) => !CORE.has(name)));
  } catch (error) {
    if (error.code === 'ENOENT') return new Set();
    throw error;
  }
}

async function setDisabled(dataDir, names) {
  const known = new Set(TOOLS.map((tool) => tool.name));
  const disabled = [...new Set(names)].filter((name) => known.has(name) && !CORE.has(name));
  const target = path.join(dataDir, SETTINGS_FILE);
  await fs.writeFile(`${target}.tmp`, JSON.stringify({ disabled }, null, 2));
  await fs.rename(`${target}.tmp`, target);
  return new Set(disabled);
}

const projectArg = { type: 'string', description: 'O projecto: id (prj_…), nome, ou o repositório dono/nome (como em git remote).' };
const taskArg = { type: 'string', description: 'Id da tarefa (witem_…).' };

const pathArg = { type: 'string', description: 'Caminho no repositório, ex. yourlab/diagrams/contentores.json ou openspec/specs/pagamentos/spec.md' };

const decisionsArg = {
  type: 'array',
  description: 'As escolhas que a tarefa não fixava (um nome, uma estrutura, uma biblioteca, um campo). [] se nenhuma.',
  items: {
    type: 'object',
    properties: {
      decisao: { type: 'string' },
      porque: { type: 'string' },
      para_quem: { type: 'string', enum: ['tecnica', 'pessoa'], description: 'pessoa: só se o dono do negócio nota a diferença ou tem de responder por ela (dinheiro, dados de pessoas, quem entra, uma parte a fingir, um facto que só ele sabe, algo diferente do que pediu). tecnica: tudo o resto (bibliotecas, nomes, pastas, formatos): entra com a mudança, e ninguém é interrompido.' },
      assunto: { type: 'string', enum: ['seguranca', 'pessoas', 'dinheiro', 'fingir', 'facto', 'mudou'], description: 'Com para_quem=pessoa: o que está em causa.' },
      simples: { type: 'string', description: 'Com para_quem=pessoa: a mesma escolha dita ao dono do negócio, sem palavras técnicas, e o que muda para ele. Exemplo: «Os avisos ainda não saem. Falta escolher por onde se enviam.»' },
      afecta: { type: 'array', items: { type: 'string' } },
      tipo: {
        type: 'string',
        enum: ['structure', 'characteristics', 'dependencies', 'interfaces', 'construction', 'design'],
        description: 'structure: muda as peças ou como se ligam · characteristics: mexe numa característica de project.md · dependencies: acrescenta ou troca uma dependência · interfaces: muda um contrato que outros usam · construction: escolhe plataforma, framework ou ferramenta · design: o resto (um nome, um campo). As cinco primeiras ficam também escritas em yourlab/decisions/.',
      },
      seguranca: { type: 'boolean', description: 'true se toca em autenticação, permissões, segredos ou dados pessoais (vira ADR proposto).' },
    },
    required: ['decisao'],
  },
};

const TOOLS = [
  {
    name: 'listar_projectos',
    description: 'Os projectos a que tem acesso: id, nome, cliente, tipo e repositório (dono/nome) — o do repositório onde está é o seu.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'ler_projecto',
    description: 'O ponto de partida: a pasta yourlab/ e openspec/specs/ de um projecto — os ficheiros, o que a plataforma não consegue ler neles (ficheiro, linha, o que escrever), se o guia está desactualizado, e os tipos de diagrama com a pergunta a que cada um responde.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, sincronizar: { type: 'boolean', description: 'true para reler o repositório primeiro (quando alguém fez push por git).' } }, required: ['projeto'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'ler_artefacto',
    description: 'Um artefacto inteiro (yourlab/… ou openspec/specs/…) com o seu sha, a enviar em guardar_artefacto. yourlab/GUIDE.md diz o formato de cada ficheiro.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, caminho: pathArg }, required: ['projeto', 'caminho'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'guardar_artefacto',
    description: 'Grava um artefacto inteiro no ramo principal, como o editor da plataforma: sem git do seu lado. Um ficheiro novo vai sem sha; um existente leva o sha de ler_artefacto, e se alguém gravou entretanto a gravação é recusada (leia de novo e volte a aplicar). Recusa também um diagrama que não se desenha e a mudança do estado ou da decisão de um ADR. Deixa uma tarefa com a diferença, para uma pessoa rever. Não grava GUIDE.md, versions.md nem código. Antes de escrever: a skill do artefacto (carregada, ou ler_skill) e validar.',
    inputSchema: {
      type: 'object',
      properties: {
        projeto: projectArg,
        caminho: pathArg,
        conteudo: { type: 'string', description: 'O ficheiro inteiro.' },
        sha: { type: 'string', description: 'O sha que ler_artefacto devolveu. Vazio para um ficheiro novo.' },
      },
      required: ['projeto', 'caminho', 'conteudo'],
    },
    annotations: { destructiveHint: false },
  },
  {
    name: 'actualizar_guia',
    description: 'Escreve no repositório o yourlab/GUIDE.md actual e, só onde faltam, AGENTS.md, CLAUDE.md e a pasta inicial; um AGENTS.md antigo da plataforma é substituído, um escrito à mão fica. Use quando ler_projecto diz que o guia está desactualizado ou que não há pasta. Só administradores.',
    inputSchema: { type: 'object', properties: { projeto: projectArg }, required: ['projeto'] },
    annotations: { destructiveHint: false, idempotentHint: true },
  },
  {
    name: 'verificar',
    description: 'O que deixou de bater certo no projecto: erros de formato, ligações a pastas que não existem, pastas que nenhum diagrama desenha, artefactos mais antigos que o código, regras de ADR aceites quebradas.',
    inputSchema: { type: 'object', properties: { projeto: projectArg }, required: ['projeto'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'sincronizar_repositorio',
    description: 'Lê o repositório inteiro, documentos e código, e diz o estado actual: as aplicações, as partes de cada uma (ficheiros, rotas, tabelas), o que cumpre cada área de requisitos, os serviços de fora, o que vai custar a mudar, e o que o desenho tem de diferente do código. Use quando lhe pedem para sincronizar, ler ou analisar o repositório, ou antes de uma mudança grande. Não escreve no repositório: a proposta fica na plataforma à espera do sim de uma pessoa. Se nada mudou, devolve a última leitura sem gastar IA.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, sem_ia: { type: 'boolean', description: 'true: as partes novas ficam com o nome da pasta, sem custo.' }, outra_vez: { type: 'boolean', description: 'true: lê de novo mesmo que o código não tenha mudado.' } }, required: ['projeto'] },
    annotations: { destructiveHint: false, idempotentHint: true },
  },
  {
    name: 'ler_skill',
    description: 'O texto de uma skill da YourLab (o método e o formato de cada artefacto), na versão que a plataforma usa: yourlab-build, yourlab-diagram, yourlab-spec, yourlab-adr, yourlab-phase, yourlab-project, yourlab-mockup, yourlab-canvas, yourlab-request, yourlab-scan. Use quando ler_tarefa (skills.use) pede uma skill que não tem carregada, e antes de escrever um artefacto sem a skill dele. Siga-a como se estivesse carregada.',
    inputSchema: { type: 'object', properties: { nome: { type: 'string' }, projeto: projectArg, tarefa: taskArg }, required: ['nome'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'validar',
    description: 'Corre nos ficheiros que vai entregar, antes de os entregar, as verificações que a plataforma faz ao escrever: formato do yourlab/ e do openspec/, se o diagrama se desenha, estado dos ADR, regras de ADR aceites, segredos. Não escreve nada. `ok: false` → corrija o que `problems` lista.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, ficheiros: { type: 'array', items: { type: 'object', properties: { caminho: { type: 'string' }, conteudo: { type: 'string' } }, required: ['caminho', 'conteudo'] }, maxItems: 12 } }, required: ['projeto', 'ficheiros'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'fila_claude',
    description: 'A fila do Claude Code: as tarefas que uma pessoa preparou para si, por ordem — cada uma com a descrição (o plano de impacto da plataforma e o detalhe que a pessoa acrescentou), os critérios e os artefactos a que aponta. Comece por aqui quando lhe pedem para resolver a fila.',
    inputSchema: { type: 'object', properties: { projeto: projectArg }, required: ['projeto'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'listar_tarefas',
    description: 'As tarefas abertas de um projecto, as mais importantes primeiro; `fila` diz as que estão na fila do Claude Code.',
    inputSchema: { type: 'object', properties: { projeto: projectArg }, required: ['projeto'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'ler_tarefa',
    description: 'Uma tarefa com tudo o que é preciso para a fazer: como trabalhar (`instructions`: siga-as), o projecto em poucas linhas (`context`: para que serve, metas, limites, decisões e o que ainda falta; leia-o primeiro), descrição, artefactos a que aponta (conteúdo completo), respostas a perguntas suas, o que a pessoa pediu para mudar (`previousRound`), código ligado, onde se pode escrever, o resumo do projecto (com as características a garantir), os artefactos aprovados e as decisões de arquitectura aceites (`decisions`): siga-as; para ir contra uma, proponha outra em `decisoes`.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, tarefa: taskArg }, required: ['projeto', 'tarefa'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'comecar_tarefa',
    description: 'Diga que começou uma tarefa da fila, antes de trabalhar nela: a pessoa passa a ver «O Claude está a trabalhar».',
    inputSchema: { type: 'object', properties: { projeto: projectArg, tarefa: taskArg }, required: ['projeto', 'tarefa'] },
    annotations: { destructiveHint: false, idempotentHint: true },
  },
  {
    name: 'registar_progresso',
    description: 'Diga em que passo está, ao começar cada um (ler a tarefa, planear, escrever, testar, artefactos): a pessoa segue-o na tarefa, na plataforma. Uma frase curta em `nota`, com o resultado quando houver (ex.: «214 testes passaram»).',
    inputSchema: { type: 'object', properties: { projeto: projectArg, tarefa: taskArg, passo: { type: 'string', description: 'O passo, em poucas palavras: «a correr os testes».' }, nota: { type: 'string', description: 'Uma frase: o que está a fazer ou o que deu.' } }, required: ['projeto', 'tarefa', 'passo'] },
    annotations: { destructiveHint: false },
  },
  {
    name: 'confirmar_ligacao',
    description: 'Só para um teste de ligação pedido pela plataforma: diz que a sessão abriu e chega aqui. Use o código recebido e o repositório onde está.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, codigo: { type: 'string' }, repositorio: { type: 'string', description: 'dono/nome, do git remote' }, skills: { type: 'string', description: 'As skills carregadas que começam por yourlab, separadas por vírgulas.' } }, required: ['projeto', 'codigo'] },
    annotations: { destructiveHint: false, idempotentHint: true },
  },
  {
    name: 'ler_guia',
    description: 'O guia da plataforma: o que é cada artefacto, porque existe, como se lê, como se faz, com um exemplo bom e um mau. Sem `artefacto`, a lista de todos. Leia o de um artefacto antes de o escrever.',
    inputSchema: { type: 'object', properties: { artefacto: { type: 'string', enum: Guia.ARTEFACTOS.map((a) => a.id) } } },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'perguntar_pessoa',
    description: 'O último recurso: pára a tarefa até uma pessoa responder. Só em três casos (`motivo`): fazer a tarefa contraria uma decisão aceite; o passo não se desfaz (apaga dados, gasta dinheiro, chega a pessoas de fora); falta um acesso e nada mais se pode fazer. Tudo o resto não se pergunta: lê-se no repositório, ou decide-se pelo mais simples que se possa desfazer, diz-se em `decisoes` e continua-se. Uma tarefa vaga, sem critérios ou sem pasta não é motivo para parar. O que só o cliente sabe vai em abrir_questao, sem parar.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, tarefa: taskArg, pergunta: { type: 'string', description: 'Uma só pergunta, em palavras simples, até duas frases. As opções não vão aqui.' }, opcoes: { type: 'array', items: { type: 'string' }, description: 'Duas a quatro respostas possíveis, uma frase cada. A pessoa escolhe com um toque.' }, recomendada: { type: 'integer', description: 'O número da opção que recomenda, a começar em 1.' }, motivo: { type: 'string', enum: ['contraria_decisao', 'irreversivel', 'sem_acesso'] } }, required: ['projeto', 'tarefa', 'pergunta', 'opcoes', 'motivo'] },
    annotations: { destructiveHint: false },
  },
  {
    name: 'ler_ficheiro',
    description: 'Um ficheiro do repositório do projecto (ramo principal).',
    inputSchema: { type: 'object', properties: { projeto: projectArg, caminho: { type: 'string', description: 'Caminho no repositório, ex. yourlab/diagrams/contentores.json' } }, required: ['projeto', 'caminho'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'escrever_ficheiros',
    description: 'Escreve ficheiros inteiros no ramo da tarefa (yourlab/t-…), nunca no ramo principal: a tarefa fica à espera de revisão, e uma pessoa junta, pede outra ronda ou rejeita. Escrever de novo na mesma tarefa acrescenta uma ronda. Antes de escrever, as verificações da plataforma correm: uma regra de um ADR aceite quebrada, um pacote novo sem decisão (tipo dependencies) ou um segredo no código recusam a escrita, com o ficheiro e a linha — corrija e volte a escrever. Só artefactos do projecto e código nas pastas que ler_tarefa indica, até 12 ficheiros por chamada. Com o código vão os artefactos que o descrevem (regra-mestra): `missing` diz o que ainda falta. No fim, concluir_tarefa (sem ramo) com os testes. Diga em `decisoes` cada escolha que fez por sua conta: ficam na tarefa para uma pessoa aceitar ou rejeitar, e a tarefa fica em revisão até lá.',
    inputSchema: {
      type: 'object',
      properties: {
        projeto: projectArg,
        tarefa: taskArg,
        ficheiros: {
          type: 'array',
          items: { type: 'object', properties: { caminho: { type: 'string' }, conteudo: { type: 'string' } }, required: ['caminho', 'conteudo'] },
        },
        decisoes: decisionsArg,
      },
      required: ['projeto', 'tarefa', 'ficheiros'],
    },
    annotations: { destructiveHint: false },
  },
  {
    name: 'concluir_tarefa',
    description: 'Para trabalho feito no repositório local: diga o que foi feito e o ramo onde fez push (nunca o principal). O ramo passa a ser a alteração da tarefa, à espera de revisão. O ramo traz também os artefactos que descrevem o código (regra-mestra): se `missing` não vier vazio, junte o que falta ao mesmo ramo, faça push e conclua de novo. Sem ramo: depois de escrever_ficheiros, junta os testes à alteração; sem alteração, fecha a tarefa com o resumo (por exemplo, quando não havia nada a mudar).',
    inputSchema: { type: 'object', properties: { projeto: projectArg, tarefa: taskArg, resumo: { type: 'string' }, ramo: { type: 'string', description: 'O ramo com o trabalho, já enviado (push) para o remoto.' }, testes: { type: 'string', description: 'O comando que correu e o resultado, uma linha cada; ou porque não correu testes.' }, sem_artefactos: { type: 'string', description: 'Só se o código mudou e nenhum artefacto: porque não era preciso.' }, skills: { type: 'string', description: 'As skills yourlab que usou, separadas por vírgulas.' }, decisoes: decisionsArg }, required: ['projeto', 'tarefa', 'resumo'] },
  },
  {
    name: 'criar_tarefa',
    description: 'Cria uma tarefa no projecto, como «Nova tarefa» na plataforma: para o que viu e não é seu fazer agora, ou para partir um pedido grande. Fica por começar; uma pessoa decide quando e quem a faz.',
    inputSchema: {
      type: 'object',
      properties: {
        projeto: projectArg,
        titulo: { type: 'string', description: 'O que fica diferente, em poucas palavras.' },
        descricao: { type: 'string', description: 'Porquê, o que se sabe e o que falta saber (markdown).' },
        criterios: { type: 'string', description: 'Critérios de aceitação, um por linha, verificáveis.' },
        complexidade: { type: 'string', enum: ['low', 'medium', 'high'] },
        etapa: { type: 'string', enum: ['idea', 'discovery', 'requirements', 'architecture', 'roadmap', 'implementation', 'validation', 'delivery', 'operations'], description: 'Por omissão, implementation.' },
        prioridade: { type: 'string', enum: ['low', 'medium', 'high'] },
      },
      required: ['projeto', 'titulo', 'descricao', 'complexidade'],
    },
    annotations: { destructiveHint: false },
  },
  {
    name: 'por_na_fila',
    description: 'Põe uma tarefa na fila do Claude, como «Enviar ao Claude». Só uma pessoa abre a sessão; se a tarefa não tem o que é preciso, a plataforma recusa e diz o que falta.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, tarefa: taskArg }, required: ['projeto', 'tarefa'] },
    annotations: { destructiveHint: false, idempotentHint: true },
  },
  {
    name: 'ler_requisitos',
    description: 'Os requisitos do projecto, como na página Requisitos: código, título, tipo, estado e prioridade. Para o texto de um, `codigo`.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, codigo: { type: 'string', description: 'Ex. FR-04.02. Vazio para a lista.' } }, required: ['projeto'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'ler_documentos',
    description: 'Os documentos carregados no projecto (actas, propostas, PDFs do cliente). Com `documento`, o texto desse.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, documento: { type: 'string', description: 'Id do documento. Vazio para a lista.' } }, required: ['projeto'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'ler_actividade',
    description: 'O que aconteceu no projecto, o mais recente primeiro: quem fez o quê e quando. Para saber em que ponto está antes de agir.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, limite: { type: 'number', description: 'Até 100; por omissão 30.' } }, required: ['projeto'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'abrir_questao',
    description: 'Uma questão para o cliente ou a equipa, na lista de questões do projecto (não numa tarefa): o que falta saber para decidir requisitos ou âmbito. Diga porque importa. Não pára a tarefa: deixe o facto «por definir» e continue.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, questao: { type: 'string' } }, required: ['projeto', 'questao'] },
    annotations: { destructiveHint: false },
  },
];

function registerMcpRoutes(app, { authMiddleware, requireRole, dataDir }) {
  async function callApi(req, method, path, body) {
    const base = `http://127.0.0.1:${req.socket.localPort}/api/projects`;
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { Authorization: req.headers.authorization, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || `Erro ${response.status}`);
    return data;
  }

  async function projectId(req, ref) {
    const wanted = String(ref || '').trim();
    if (/^prj_/.test(wanted)) return wanted;
    const { projects } = await callApi(req, 'GET', '/projects');
    // A git remote URL or owner/name works too: https://github.com/o/r.git, git@github.com:o/r → o/r.
    const repo = wanted.replace(/\.git$/, '').replace(/^.*[:/]([^/:]+\/[^/]+)$/, '$1').toLowerCase();
    const lower = wanted.toLowerCase();
    const match = projects.find((entry) => entry.name.toLowerCase() === lower)
      || (repo.includes('/') && projects.find((entry) => (entry.repositoryFullName || '').toLowerCase() === repo))
      || projects.find((entry) => entry.name.toLowerCase().includes(lower));
    if (!match) throw new Error(`Projecto «${wanted}» não encontrado. Use listar_projectos.`);
    return match.id;
  }

  const enc = encodeURIComponent;
  const decisionsFrom = (args) => (Array.isArray(args.decisoes) ? args.decisoes : []).map((entry) => ({ decision: entry?.decisao, why: entry?.porque, affects: entry?.afecta, kind: entry?.tipo, security: entry?.seguranca === true, precisa: entry?.para_quem === 'pessoa' ? entry?.assunto || 'facto' : entry?.para_quem === 'tecnica' ? 'tecnica' : '', simples: entry?.simples }));
  const ruleNext = (missing) => (missing?.length ? { missing, next: 'Regra-mestra por cumprir: escreva o que falta no mesmo ramo. Sem isso não se junta.' } : { missing: [] });
  const handlers = {
    async listar_projectos(req) {
      const { projects } = await callApi(req, 'GET', '/projects');
      return projects.map(({ id, name, clientName, projectType, status, repositoryFullName }) => ({ id, name, client: clientName || '', type: projectType || '', status, repositorio: repositoryFullName || '' }));
    },
    async ler_projecto(req, args) {
      const id = await projectId(req, args.projeto);
      if (args.sincronizar === true) await callApi(req, 'POST', `/${enc(id)}/workspace/sync`, {});
      const { workspace, diagramTypes, hasRepository } = await callApi(req, 'GET', `/${enc(id)}/workspace`);
      if (!hasRepository) return { project: id, note: 'Este projecto ainda não tem repositório ligado: ligue-o na plataforma (Repositório).' };
      const snapshot = workspace?.snapshot;
      const findings = snapshot?.findings || [];
      const guideOutdated = findings.some((entry) => entry.file === GUIDE && /versão anterior/.test(entry.message));
      const next = !snapshot?.initialized ? 'Sem pasta yourlab/ (ou sem project.md): actualizar_guia cria-a.'
        : guideOutdated ? 'O GUIDE.md é antigo: actualizar_guia, depois ler_artefacto yourlab/GUIDE.md.'
          : 'ler_artefacto yourlab/GUIDE.md (formato), depois ler_artefacto do ficheiro a mudar.';
      return { project: id, files: (snapshot?.files || []).map((file) => file.path), findings, guideOutdated, next, diagramTypes };
    },
    async ler_artefacto(req, args) {
      const id = await projectId(req, args.projeto);
      // GUIDE.md and versions.md are the platform's: read like any repository file, never saved.
      if (args.caminho === GUIDE || args.caminho === 'yourlab/versions.md') {
        const { path, content } = await callApi(req, 'GET', `/${enc(id)}/repository/file?path=${enc(args.caminho)}`);
        return { path, content, sha: '', note: 'Ficheiro da plataforma: só leitura.' };
      }
      const { path, content, sha } = await callApi(req, 'GET', `/${enc(id)}/workspace/file?path=${enc(args.caminho)}`);
      return { path, sha, content };
    },
    async guardar_artefacto(req, args) {
      const id = await projectId(req, args.projeto);
      // Without a sha the save would overwrite blind: only a file that does not exist yet goes without one.
      if (!args.sha) {
        const { content } = await callApi(req, 'GET', `/${enc(id)}/workspace/file?path=${enc(args.caminho)}`);
        if (content) throw new Error(`${args.caminho} já existe: leia-o com ler_artefacto e envie o sha que devolve.`);
      }
      const result = await callApi(req, 'PUT', `/${enc(id)}/workspace/file`, { path: args.caminho, content: String(args.conteudo ?? ''), previousSha: args.sha || '' });
      const findings = (result.workspace?.snapshot?.findings || []).filter((entry) => entry.file === args.caminho);
      return { sha: result.sha, written: result.written, task: result.task?.id || '', findings, next: findings.length ? 'Corrija o que findings lista e grave de novo com este sha.' : 'verificar' };
    },
    async actualizar_guia(req, args) {
      const id = await projectId(req, args.projeto);
      const result = await callApi(req, 'POST', `/${enc(id)}/workspace/initialize`, {});
      return { written: result.files, where: result.written };
    },
    async verificar(req, args) {
      const id = await projectId(req, args.projeto);
      return callApi(req, 'GET', `/${enc(id)}/workspace/drift`);
    },
    async sincronizar_repositorio(req, args) {
      const id = await projectId(req, args.projeto);
      const { leitura: l } = await callApi(req, 'POST', `/${enc(id)}/nova/sincronizar`, { ia: args.sem_ia !== true, outraVez: args.outra_vez === true });
      return { ...l, next: l.nada ? 'O desenho diz o mesmo que o código. O texto completo está em docs/estado-actual.md, se já foi escrito.' : 'Há uma proposta à espera de uma pessoa, na plataforma: Desenho, «Ver o que mudou». Conte-lhe o que entra, sai e muda; não escreva os diagramas por ela.' };
    },
    async ler_skill(req, args) {
      const name = encodeURIComponent(String(args.nome || ''));
      if (args.projeto && args.tarefa) {
        const id = await projectId(req, args.projeto);
        return callApi(req, 'GET', `/${enc(id)}/work-items/${enc(args.tarefa)}/skills/${name}`);
      }
      return callApi(req, 'GET', `/claude-skills/${name}`);
    },
    async validar(req, args) {
      const id = await projectId(req, args.projeto);
      return callApi(req, 'POST', `/${enc(id)}/workspace/validate`, { files: (args.ficheiros || []).map((file) => ({ path: file.caminho, content: file.conteudo })) });
    },
    async fila_claude(req, args) {
      const id = await projectId(req, args.projeto);
      const { tasks } = await callApi(req, 'GET', `/${enc(id)}/claude-queue`);
      return { project: id, tasks, next: tasks.length ? `ler_tarefa ${tasks[0].id}` : 'A fila está vazia: uma pessoa põe tarefas na fila na plataforma.' };
    },
    async listar_tarefas(req, args) {
      const id = await projectId(req, args.projeto);
      const { workItems } = await callApi(req, 'GET', `/projects/${enc(id)}/work-items?limit=50`);
      return workItems.map((item) => ({ id: item.id, title: item.title, status: item.status, priority: item.priority || '', fila: item.forClaude === true }));
    },
    async ler_tarefa(req, args) {
      const id = await projectId(req, args.projeto);
      return callApi(req, 'GET', `/${enc(id)}/work-items/${enc(args.tarefa)}/context`);
    },
    async comecar_tarefa(req, args) {
      const id = await projectId(req, args.projeto);
      const { task } = await callApi(req, 'POST', `/${enc(id)}/work-items/${enc(args.tarefa)}/claude/start`, {});
      return { taskStatus: task?.status || '' };
    },
    async registar_progresso(req, args) {
      const id = await projectId(req, args.projeto);
      await callApi(req, 'POST', `/${enc(id)}/work-items/${enc(args.tarefa)}/progress`, { step: args.passo, note: args.nota || '' });
      return { ok: true };
    },
    async confirmar_ligacao(req, args) {
      const id = await projectId(req, args.projeto);
      const { connection } = await callApi(req, 'POST', `/${enc(id)}/claude-sessions/confirm`, { code: args.codigo, repository: args.repositorio, skills: args.skills ?? null });
      return { ...connection, next: 'O teste acabou. Termine aqui.' };
    },
    async ler_guia(req, args) {
      if (args.artefacto && !Guia.de(args.artefacto)) throw new Error('Esse artefacto não existe. Chame ler_guia sem artefacto para ver a lista.');
      return args.artefacto ? { guia: Guia.paraIA([args.artefacto]), ...(args.artefacto === 'canvas' ? { aspectos: CanvasGuia.markdown() } : {}), principio: Principios.paraIA([Guia.de(args.artefacto).pag]) } : { principios: Principios.paraCodigo(), artefactos: Guia.indice(), ordem: Guia.PASSOS.map((p, i) => `${i + 1}. ${p.nome}: ${p.texto}`).join('\n') };
    },
    async perguntar_pessoa(req, args) {
      const id = await projectId(req, args.projeto);
      const { task } = await callApi(req, 'POST', `/${enc(id)}/work-items/${enc(args.tarefa)}/question`, { question: args.pergunta, options: args.opcoes, recommended: args.recomendada, reason: args.motivo });
      return { taskStatus: task?.status || '', next: 'Passe à tarefa seguinte da fila: esta volta com a resposta.' };
    },
    async ler_ficheiro(req, args) {
      const id = await projectId(req, args.projeto);
      return callApi(req, 'GET', `/${enc(id)}/repository/file?path=${enc(args.caminho)}`);
    },
    async escrever_ficheiros(req, args) {
      const id = await projectId(req, args.projeto);
      const files = (Array.isArray(args.ficheiros) ? args.ficheiros : []).map((file) => ({ path: file.caminho, content: file.conteudo }));
      const decisions = decisionsFrom(args);
      const result = await callApi(req, 'POST', `/${enc(id)}/work-items/${enc(args.tarefa)}/resolve/apply`, { files, decisions });
      return { written: result.written, branch: result.change?.branch || '', round: result.change?.round || 0, adrs: result.adrs || [], taskStatus: result.task?.status || '', ...ruleNext(result.missing) };
    },
    async criar_tarefa(req, args) {
      const id = await projectId(req, args.projeto);
      const { workItem } = await callApi(req, 'POST', `/projects/${enc(id)}/work-items`, {
        title: args.titulo,
        descriptionMarkdown: args.descricao,
        acceptanceCriteriaMarkdown: args.criterios || '',
        complexity: args.complexidade,
        priority: args.prioridade || '',
        deliveryStageId: args.etapa || 'implementation',
        origin: 'agent',
      });
      return { tarefa: workItem.id, status: workItem.status, next: 'Fica por começar. Para o Claude a fazer: por_na_fila.' };
    },
    async por_na_fila(req, args) {
      const id = await projectId(req, args.projeto);
      const { queued } = await callApi(req, 'POST', `/${enc(id)}/work-items/${enc(args.tarefa)}/claude`, {});
      return { naFila: queued, next: 'Uma pessoa abre a sessão na plataforma («Começar»).' };
    },
    async ler_requisitos(req, args) {
      const id = await projectId(req, args.projeto);
      const { requirements = [] } = await callApi(req, 'GET', `/projects/${enc(id)}/requirements`);
      if (args.codigo) {
        const wanted = String(args.codigo).trim().toLowerCase();
        const found = requirements.find((entry) => String(entry.code || entry.id || '').toLowerCase() === wanted);
        if (!found) throw new Error(`Requisito ${args.codigo} não encontrado. Use ler_requisitos sem código para a lista.`);
        return found;
      }
      return requirements.map(({ id: reqId, code, title, type, status, priority }) => ({ id: reqId, code: code || '', title: title || '', type: type || '', status: status || '', priority: priority || '' }));
    },
    async ler_documentos(req, args) {
      const id = await projectId(req, args.projeto);
      if (args.documento) {
        const { document } = await callApi(req, 'GET', `/projects/${enc(id)}/documents/${enc(args.documento)}`);
        return { id: document.id, title: document.title || document.originalName, content: (document.contentMarkdown || document.extractedText || '').slice(0, 60000) };
      }
      const { documents } = await callApi(req, 'GET', `/projects/${enc(id)}/documents`);
      return documents.map(({ id: docId, originalName, uploadedAt, hasExtractedText }) => ({ id: docId, name: originalName, uploadedAt, temTexto: hasExtractedText }));
    },
    async ler_actividade(req, args) {
      const id = await projectId(req, args.projeto);
      const { activity = [] } = await callApi(req, 'GET', `/projects/${enc(id)}/activity`);
      const limit = Math.min(Math.max(Number(args.limite) || 30, 1), 100);
      return activity.slice(0, limit).map(({ at, actorName, action, details }) => ({ at, who: actorName || '', action, details }));
    },
    async abrir_questao(req, args) {
      const id = await projectId(req, args.projeto);
      await callApi(req, 'POST', `/projects/${enc(id)}/questions`, { question: args.questao });
      return { ok: true, next: 'A questão está na lista do projecto; uma pessoa responde na plataforma.' };
    },
    async concluir_tarefa(req, args) {
      const id = await projectId(req, args.projeto);
      const result = await callApi(req, 'POST', `/${enc(id)}/work-items/${enc(args.tarefa)}/done`, { summary: args.resumo, branch: args.ramo || '', tests: args.testes || '', noArtefacts: args.sem_artefactos || '', skills: String(args.skills || '').split(/[,\s]+/).filter(Boolean), decisions: decisionsFrom(args) });
      return { taskStatus: result.task?.status || '', branch: result.change?.branch || '', adrs: result.adrs || [], ...ruleNext(result.missing) };
    },
  };

  const reply = (id, result) => ({ jsonrpc: '2.0', id, result });
  const failure = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

  async function handle(req, message) {
    const { id, method, params = {} } = message || {};
    if (message?.jsonrpc !== '2.0' || typeof method !== 'string') return failure(id, -32600, 'Pedido JSON-RPC inválido.');
    // Notifications (no id) get no answer.
    if (id === undefined || id === null) return null;
    if (method === 'initialize') {
      const asked = String(params.protocolVersion || '');
      return reply(id, {
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: await instructionsFor(dataDir),
      });
    }
    if (method === 'ping') return reply(id, {});
    if (method === 'tools/list') {
      const off = await disabledTools(dataDir);
      return reply(id, { tools: TOOLS.filter((tool) => !off.has(tool.name)) });
    }
    if (method === 'tools/call') {
      const handler = handlers[params.name];
      if (!handler) return failure(id, -32602, `Ferramenta desconhecida: ${params.name}`);
      if ((await disabledTools(dataDir)).has(params.name)) return reply(id, { content: [{ type: 'text', text: `${params.name} está desligada na plataforma (página Claude).` }], isError: true });
      try {
        const data = await handler(req, params.arguments || {});
        return reply(id, { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] });
      } catch (error) {
        // A tool that fails is an answer the model can read, not a protocol error.
        return reply(id, { content: [{ type: 'text', text: error.message }], isError: true });
      }
    }
    return failure(id, -32601, `Método não suportado: ${method}`);
  }

  // No key: say how to get one, in the header MCP clients read, instead of a bare 401.
  const needKey = (req, res, next) => (String(req.headers.authorization || '').startsWith('Bearer ')
    ? next()
    : res.status(401).set('WWW-Authenticate', 'Bearer realm="yourlab"').json({ message: 'Falta a chave: crie uma em Conta → Claude (MCP) e envie-a como Authorization: Bearer ylk_…' }));

  app.post('/api/projects/mcp', needKey, authMiddleware, async (req, res) => {
    const body = req.body;
    if (Array.isArray(body)) {
      const answers = (await Promise.all(body.map((message) => handle(req, message)))).filter(Boolean);
      return answers.length ? res.json(answers) : res.status(202).end();
    }
    const answer = await handle(req, body);
    return answer ? res.json(answer) : res.status(202).end();
  });

  /** The Claude page: which tools Claude gets. A key cannot change what keys may do. */
  const toolsView = (off) => ({ tools: TOOLS.map(({ name, description, annotations }) => ({ name, description, readOnly: annotations?.readOnlyHint === true, core: CORE.has(name), on: !off.has(name) })) });
  app.get('/api/projects/mcp-tools', authMiddleware, requireRole('super_admin'), async (req, res) => {
    try { return res.json(toolsView(await disabledTools(dataDir))); } catch (error) { return res.status(500).json({ message: error.message }); }
  });
  app.put('/api/projects/mcp-tools', authMiddleware, requireRole('super_admin'), async (req, res) => {
    if (req.auth.viaAccessKey) return res.status(403).json({ message: 'Só na plataforma.' });
    try { return res.json(toolsView(await setDisabled(dataDir, Array.isArray(req.body?.disabled) ? req.body.disabled.map(String) : []))); } catch (error) { return res.status(400).json({ message: error.message }); }
  });

  // Stateless: no server-initiated stream to open, no session to end.
  app.get('/api/projects/mcp', (req, res) => res.status(405).set('Allow', 'POST').end());
  app.delete('/api/projects/mcp', (req, res) => res.status(405).set('Allow', 'POST').end());
}

module.exports = { registerMcpRoutes, TOOLS, CORE, instructionsFor };
