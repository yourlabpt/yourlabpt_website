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
const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER_INFO = { name: 'yourlab', version: '1.0.0' };

const INSTRUCTIONS = [
  'Plataforma de projectos da YourLab. Cada projecto tem tarefas e um repositório com a pasta yourlab/ (artefactos: diagramas, fases, requisitos em openspec/specs/).',
  'Para resolver uma tarefa: ler_tarefa (traz a tarefa, os artefactos e o código ligado, e onde se pode escrever) → faça a alteração →',
  'escrever_ficheiros (a plataforma escreve no repositório e fecha a tarefa) ou, se alterou o repositório local você mesmo, concluir_tarefa com um resumo.',
  'Artefactos mantêm o formato de yourlab/GUIDE.md. Código só nas pastas que ler_tarefa indica.',
  'Os artefactos aprovados (ler_tarefa → approved) foram fixados pelos engenheiros: não os mude; se um tiver de mudar, diga-o em decisoes.',
].join(' ');

const projectArg = { type: 'string', description: 'Id do projecto (prj_…) ou o nome, como em listar_projectos.' };
const taskArg = { type: 'string', description: 'Id da tarefa (witem_…).' };

const TOOLS = [
  {
    name: 'listar_projectos',
    description: 'Os projectos a que tem acesso: id, nome, cliente, tipo.',
    inputSchema: { type: 'object', properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'listar_tarefas',
    description: 'As tarefas abertas de um projecto, as mais importantes primeiro.',
    inputSchema: { type: 'object', properties: { projeto: projectArg }, required: ['projeto'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'ler_tarefa',
    description: 'Uma tarefa com tudo o que é preciso para a fazer: descrição, artefactos a que aponta (conteúdo completo), código ligado, onde se pode escrever e o resumo do projecto.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, tarefa: taskArg }, required: ['projeto', 'tarefa'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'ler_ficheiro',
    description: 'Um ficheiro do repositório do projecto (ramo principal).',
    inputSchema: { type: 'object', properties: { projeto: projectArg, caminho: { type: 'string', description: 'Caminho no repositório, ex. yourlab/diagrams/contentores.json' } }, required: ['projeto', 'caminho'] },
    annotations: { readOnlyHint: true },
  },
  {
    name: 'escrever_ficheiros',
    description: 'Escreve ficheiros inteiros no repositório (commit no ramo principal) e fecha a tarefa. Só artefactos do projecto e código nas pastas que ler_tarefa indica. Diga em `decisoes` cada escolha que fez por sua conta: ficam na tarefa para uma pessoa aceitar ou rejeitar, e a tarefa fica em revisão até lá.',
    inputSchema: {
      type: 'object',
      properties: {
        projeto: projectArg,
        tarefa: taskArg,
        ficheiros: {
          type: 'array',
          items: { type: 'object', properties: { caminho: { type: 'string' }, conteudo: { type: 'string' } }, required: ['caminho', 'conteudo'] },
        },
        decisoes: {
          type: 'array',
          description: 'As escolhas que a tarefa não fixava (um nome, uma estrutura, uma biblioteca, um campo). [] se nenhuma.',
          items: { type: 'object', properties: { decisao: { type: 'string' }, porque: { type: 'string' }, afecta: { type: 'array', items: { type: 'string' } } }, required: ['decisao'] },
        },
      },
      required: ['projeto', 'tarefa', 'ficheiros'],
    },
    annotations: { destructiveHint: false },
  },
  {
    name: 'concluir_tarefa',
    description: 'Fecha uma tarefa que resolveu directamente no repositório, com uma frase sobre o que foi feito.',
    inputSchema: { type: 'object', properties: { projeto: projectArg, tarefa: taskArg, resumo: { type: 'string' } }, required: ['projeto', 'tarefa', 'resumo'] },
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
    const match = projects.find((entry) => entry.name.toLowerCase() === wanted.toLowerCase())
      || projects.find((entry) => entry.name.toLowerCase().includes(wanted.toLowerCase()));
    if (!match) throw new Error(`Projecto «${wanted}» não encontrado. Use listar_projectos.`);
    return match.id;
  }

  const enc = encodeURIComponent;
  const handlers = {
    async listar_projectos(req) {
      const { projects } = await callApi(req, 'GET', '/projects');
      return projects.map(({ id, name, clientName, projectType, status }) => ({ id, name, client: clientName || '', type: projectType || '', status }));
    },
    async listar_tarefas(req, args) {
      const id = await projectId(req, args.projeto);
      const { workItems } = await callApi(req, 'GET', `/projects/${enc(id)}/work-items?limit=50`);
      return workItems.map((item) => ({ id: item.id, title: item.title, status: item.status, priority: item.priority || '' }));
    },
    async ler_tarefa(req, args) {
      const id = await projectId(req, args.projeto);
      return callApi(req, 'GET', `/${enc(id)}/work-items/${enc(args.tarefa)}/context`);
    },
    async ler_ficheiro(req, args) {
      const id = await projectId(req, args.projeto);
      return callApi(req, 'GET', `/${enc(id)}/repository/file?path=${enc(args.caminho)}`);
    },
    async escrever_ficheiros(req, args) {
      const id = await projectId(req, args.projeto);
      const files = (Array.isArray(args.ficheiros) ? args.ficheiros : []).map((file) => ({ path: file.caminho, content: file.conteudo }));
      const decisions = (Array.isArray(args.decisoes) ? args.decisoes : []).map((entry) => ({ decision: entry?.decisao, why: entry?.porque, affects: entry?.afecta }));
      const result = await callApi(req, 'POST', `/${enc(id)}/work-items/${enc(args.tarefa)}/resolve/apply`, { files, decisions });
      return { written: result.written, taskStatus: result.task?.status || '' };
    },
    async concluir_tarefa(req, args) {
      const id = await projectId(req, args.projeto);
      const result = await callApi(req, 'POST', `/${enc(id)}/work-items/${enc(args.tarefa)}/done`, { summary: args.resumo });
      return { taskStatus: result.task?.status || '' };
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

  app.post('/api/projects/mcp', authMiddleware, async (req, res) => {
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
