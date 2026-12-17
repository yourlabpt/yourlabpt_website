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

const INSTRUCTIONS = [
  'Plataforma de projectos da YourLab. Cada projecto tem um repositório com a pasta yourlab/ (documentos, diagramas Archify em JSON, decisões, fases) e openspec/specs/ (requisitos), e tarefas.',
  '1. Qual projecto: listar_projectos; dentro de um repositório, o projecto é o que tem o mesmo `repositorio` que `git remote get-url origin` (dono/nome). Em todas as ferramentas, `projeto` aceita o id, o nome ou esse dono/nome.',
  '2. Documentos e diagramas, sem git: ler_projecto (os ficheiros e o que está mal; sincronizar=true se alguém fez push) → ler_artefacto yourlab/GUIDE.md (o formato de cada ficheiro, uma vez) → ler_artefacto (traz o sha) → guardar_artefacto (o ficheiro inteiro, com esse sha) → verificar, e corrija o que listar. Cada gravação é um commit no ramo principal e deixa uma tarefa para uma pessoa rever.',
  'REGRA-MESTRA: o trabalho deixa sempre os seus artefactos. Código, requisitos e decisões chegam com a documentação que os descreve, no mesmo ramo, e com o registo da sessão (yourlab/sessions/, caminho e secções em ler_tarefa). Sem isso a plataforma não deixa juntar: `missing`, na resposta, diz o que falta.',
  '3. Código — só o Claude Code o muda: fila_claude (as tarefas que uma pessoa pôs na fila, com o plano de impacto e o detalhe que escreveu) → para cada uma, por ordem: ler_tarefa → comecar_tarefa → escrever_ficheiros (num ramo da tarefa, nunca no principal) ou, trabalhando no repositório local, push de um ramo à parte e concluir_tarefa. Uma tarefa ambígua não se adivinha: perguntar_pessoa, e passe à seguinte; a resposta vem em `answers` quando a tarefa voltar à fila. Se ler_tarefa traz `previousRound`, é outra ronda: faça o que `asked` pede e corrija `toFix`, no mesmo ramo.',
  'Se ler_projecto disser que o guia está desactualizado ou a pasta não existe, actualizar_guia escreve o GUIDE.md actual (e AGENTS.md, CLAUDE.md e a pasta inicial onde faltam).',
  'Os artefactos aprovados foram fixados pelos engenheiros: não os mude para encaixar o seu trabalho; diga-o em decisoes. Código só nas pastas que ler_tarefa indica.',
].join(' ');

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
      afecta: { type: 'array', items: { type: 'string' } },
      tipo: {
        type: 'string',
        enum: ['structure', 'characteristics', 'dependencies', 'interfaces', 'construction', 'design'],
        description: 'structure: muda as peças ou como se ligam · characteristics: mexe numa característica de project.md · dependencies: acrescenta ou troca uma dependência · interfaces: muda um contrato que outros usam · construction: escolhe plataforma, framework ou ferramenta · design: o resto (um nome, um campo). As cinco primeiras viram um ADR proposto, que uma pessoa decide.',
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
    description: 'Grava um artefacto inteiro no ramo principal, como o editor da plataforma: sem git do seu lado. Um ficheiro novo vai sem sha; um existente leva o sha de ler_artefacto, e se alguém gravou entretanto a gravação é recusada (leia de novo e volte a aplicar). Recusa também um diagrama que não se desenha e a mudança do estado ou da decisão de um ADR. Deixa uma tarefa com a diferença, para uma pessoa rever. Não grava GUIDE.md, versions.md nem código.',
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
    description: 'Uma tarefa com tudo o que é preciso para a fazer: como trabalhar (`instructions`: siga-as), descrição, artefactos a que aponta (conteúdo completo), o registo da sessão a preencher, respostas a perguntas suas, o que a pessoa pediu para mudar (`previousRound`), código ligado, onde se pode escrever, o resumo do projecto (com as características a garantir), os artefactos aprovados e as decisões de arquitectura aceites (`decisions`): siga-as; para ir contra uma, proponha outra em `decisoes`.',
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
    name: 'confirmar_ligacao',
    description: 'Só para um teste de ligação pedido pela plataforma: diz que a sessão abriu e chega aqui. Use o código recebido e o repositório onde está.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, codigo: { type: 'string' }, repositorio: { type: 'string', description: 'dono/nome, do git remote' } }, required: ['projeto', 'codigo'] },
    annotations: { destructiveHint: false, idempotentHint: true },
  },
  {
    name: 'perguntar_pessoa',
    description: 'Quando a tarefa não diz algo que muda o resultado e não é seu decidir: uma pergunta, clara, com as opções e a que recomenda. A tarefa sai da fila à espera da resposta e volta com ela. Não pergunte o que o repositório responde.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, tarefa: taskArg, pergunta: { type: 'string' } }, required: ['projeto', 'tarefa', 'pergunta'] },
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
    description: 'Escreve ficheiros inteiros no ramo da tarefa (yourlab/t-…), nunca no ramo principal: a tarefa fica à espera de revisão, e uma pessoa junta, pede outra ronda ou rejeita. Escrever de novo na mesma tarefa acrescenta uma ronda. Antes de escrever, as verificações da plataforma correm: uma regra de um ADR aceite quebrada, um pacote novo sem decisão (tipo dependencies) ou um segredo no código recusam a escrita, com o ficheiro e a linha — corrija e volte a escrever. Só artefactos do projecto e código nas pastas que ler_tarefa indica, até 12 ficheiros por chamada. Com o código vão os artefactos que o descrevem e o registo da sessão (regra-mestra): `missing` diz o que ainda falta; escreva-o noutra chamada. Diga em `decisoes` cada escolha que fez por sua conta: ficam na tarefa para uma pessoa aceitar ou rejeitar, e a tarefa fica em revisão até lá.',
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
    description: 'Para trabalho feito no repositório local: diga o que foi feito e o ramo onde fez push (nunca o principal). O ramo passa a ser a alteração da tarefa, à espera de revisão. O ramo traz também os artefactos e o registo da sessão (regra-mestra): se `missing` não vier vazio, junte o que falta ao mesmo ramo, faça push e conclua de novo. Sem ramo, só regista o resumo (por exemplo, quando não havia nada a mudar).',
    inputSchema: { type: 'object', properties: { projeto: projectArg, tarefa: taskArg, resumo: { type: 'string' }, ramo: { type: 'string', description: 'O ramo com o trabalho, já enviado (push) para o remoto.' }, decisoes: decisionsArg }, required: ['projeto', 'tarefa', 'resumo'] },
  },
];

function registerMcpRoutes(app, { authMiddleware }) {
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
  const decisionsFrom = (args) => (Array.isArray(args.decisoes) ? args.decisoes : []).map((entry) => ({ decision: entry?.decisao, why: entry?.porque, affects: entry?.afecta, kind: entry?.tipo, security: entry?.seguranca === true }));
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
    async confirmar_ligacao(req, args) {
      const id = await projectId(req, args.projeto);
      const { connection } = await callApi(req, 'POST', `/${enc(id)}/claude-sessions/confirm`, { code: args.codigo, repository: args.repositorio });
      return { ...connection, next: 'O teste acabou. Termine aqui.' };
    },
    async perguntar_pessoa(req, args) {
      const id = await projectId(req, args.projeto);
      const { task } = await callApi(req, 'POST', `/${enc(id)}/work-items/${enc(args.tarefa)}/question`, { question: args.pergunta });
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
    async concluir_tarefa(req, args) {
      const id = await projectId(req, args.projeto);
      const result = await callApi(req, 'POST', `/${enc(id)}/work-items/${enc(args.tarefa)}/done`, { summary: args.resumo, branch: args.ramo || '', decisions: decisionsFrom(args) });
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
        instructions: INSTRUCTIONS,
      });
    }
    if (method === 'ping') return reply(id, {});
    if (method === 'tools/list') return reply(id, { tools: TOOLS });
    if (method === 'tools/call') {
      const handler = handlers[params.name];
      if (!handler) return failure(id, -32602, `Ferramenta desconhecida: ${params.name}`);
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

  // Stateless: no server-initiated stream to open, no session to end.
  app.get('/api/projects/mcp', (req, res) => res.status(405).set('Allow', 'POST').end());
  app.delete('/api/projects/mcp', (req, res) => res.status(405).set('Allow', 'POST').end());
}

module.exports = { registerMcpRoutes, TOOLS };
