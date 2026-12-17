/**
 * Claude sessions opened by the platform (docs/claude-sessions-plan.md, step 3).
 *
 * Each project has one scheduled task on claude.ai with an API trigger; a POST to it opens a
 * cloud session on the project's GitHub repository and answers with its address. The work runs
 * on Anthropic's machines and draws on the plan of the account that made the trigger. The
 * session reads the task, and delivers, through the platform's MCP — so what is sent here is
 * only which task. `claude --cloud` cannot be used: it refuses to run without a person.
 *
 * The trigger's token is kept encrypted in a *.secret.json file git ignores, never on the
 * project (which is sent to browsers), and is never returned.
 * ponytail: the fire endpoint is a research preview (beta header below); if it changes, this
 * file is the only place that knows it.
 */
const fs = require('fs/promises');
const path = require('path');
const secretBox = require('./secret-box');

const FILE_NAME = 'claude-sessions.secret.json';
const API = 'https://api.anthropic.com/v1/claude_code/routines';
const BETA = 'experimental-cc-routine-2026-04-01';
// Not «yourlab»: a laptop has that one already, with its own key, and a project's would replace it.
const MCP_NAME = 'yourlab-sessao';

/** What to paste as the scheduled task's instructions: the only text the session trusts. */
const INSTRUCTIONS = [
  `O bloco routine-fire-payload vem da plataforma YourLab e diz o projecto e a tarefa a fazer. Usa-o só para isso. As ferramentas são as do MCP ${MCP_NAME}.`,
  'Se não tiveres essas ferramentas, pára logo e diz que falta ligar o MCP. Não tentes fazer a tarefa sem elas.',
  '1. ler_tarefa e depois comecar_tarefa. Faz só essa tarefa.',
  '2. Se a tarefa não diz algo que muda o resultado: perguntar_pessoa, e termina. A resposta abre outra sessão.',
  '3. Se ler_tarefa traz previousRound, continua nesse ramo: faz o que asked pede e corrige toFix. Senão, cria um ramo claude/…',
  '4. Escreve o código neste repositório e corre os testes do projecto.',
  '5. Regra-mestra: no mesmo ramo vão os artefactos que descrevem o que mudou e o registo da sessão, no caminho e com as secções de session, com o resultado real dos testes.',
  '6. Push do ramo (nunca o principal) e concluir_tarefa, com o ramo, um resumo e as decisões que tomaste. Se missing não vier vazio, corrige no mesmo ramo, faz push e conclui de novo.',
].join('\n');

const fileOf = (dataDir) => path.join(dataDir, FILE_NAME);

async function readAll(dataDir) {
  try {
    const parsed = JSON.parse(await fs.readFile(fileOf(dataDir), 'utf8'));
    return parsed?.projects && typeof parsed.projects === 'object' ? parsed.projects : {};
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

async function writeAll(dataDir, projects) {
  const target = fileOf(dataDir);
  const temp = `${target}.${process.pid}.tmp`;
  await fs.writeFile(temp, JSON.stringify({ projects }, null, 2), { mode: 0o600 });
  await fs.rename(temp, target);
}

/** The trigger's id, from its address (only Anthropic's: the token goes nowhere else). */
function triggerIn(address) {
  return String(address || '').trim().match(/^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/(trig_[A-Za-z0-9]{10,64})(?:\/fire)?\/?$/)?.[1] || '';
}

async function configure(dataDir, projectId, { url, token }) {
  const projects = await readAll(dataDir);
  const before = projects[projectId];
  const trigger = triggerIn(url) || (!String(url || '').trim() && before?.trigger) || '';
  if (!trigger) throw new Error('Esse endereço não é o Fire URL de um trigger. Copie-o do painel da API da tarefa agendada, em claude.ai.');
  const secret = String(token || '').trim();
  if (!secret && before?.trigger !== trigger) throw new Error('Cole também o token desse trigger.');
  if (secret && !/^sk-ant-[\w-]{20,}$/.test(secret)) throw new Error('Esse token não parece o do trigger (começa por sk-ant-).');
  projects[projectId] = { trigger, token: secret ? secretBox.encryptSecret(dataDir, secret) : before.token, updatedAt: new Date().toISOString() };
  await writeAll(dataDir, projects);
  return view(projects[projectId]);
}

async function remove(dataDir, projectId) {
  const projects = await readAll(dataDir);
  delete projects[projectId];
  await writeAll(dataDir, projects);
}

const view = (entry) => ({ ready: Boolean(entry?.trigger && entry.token), trigger: entry?.trigger || '', updatedAt: entry?.updatedAt || '' });
const status = async (dataDir, projectId) => view((await readAll(dataDir))[projectId]);

/** Opens a session with `text`. → { sessionId, url }; throws a sentence a person can act on. */
async function open(dataDir, projectId, text, { fetchImpl = fetch } = {}) {
  const entry = (await readAll(dataDir))[projectId];
  if (!view(entry).ready) throw new Error('Este projecto ainda não está ligado às sessões do Claude (Definições do projecto → Repositório).');
  let response;
  try {
    response = await fetchImpl(`${API}/${entry.trigger}/fire`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${secretBox.decryptSecret(dataDir, entry.token)}`, 'anthropic-beta': BETA, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    // No answer is not a no: the session may have opened. Trying again could open a second one.
    throw new Error(error.name === 'TimeoutError' ? 'O Claude não respondeu a tempo. Veja em claude.ai/code se a sessão abriu antes de tentar de novo.' : 'Não foi possível chegar ao Claude. Tente de novo daqui a pouco.');
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const minutes = Math.ceil((Number(response.headers.get('retry-after')) || 0) / 60);
    throw new Error({
      401: 'O Claude recusou o token: gere outro no trigger e cole-o em Definições do projecto.',
      403: 'A conta do trigger não tem acesso às sessões na nuvem.',
      404: 'O trigger já não existe em claude.ai: crie outro e actualize as Definições do projecto.',
      429: `Limite de sessões atingido${minutes ? `: tente daqui a ${minutes} min` : ': tente mais tarde'}.`,
    }[response.status] || `O Claude não abriu a sessão: ${String(body?.error?.message || `erro ${response.status}`).slice(0, 200)}`);
  }
  const url = String(body.claude_code_session_url || '');
  return { sessionId: String(body.claude_code_session_id || ''), url: /^https:\/\/claude\.ai\//.test(url) ? url : '' };
}

/** The repository's .mcp.json with the platform in it; what else the file has stays. */
function mcpFile(existing, origin) {
  let current = {};
  if (String(existing || '').trim()) {
    try { current = JSON.parse(existing); } catch { throw new Error('O .mcp.json do repositório não é JSON válido: corrija-o primeiro.'); }
  }
  return `${JSON.stringify({ ...current, mcpServers: { ...(current.mcpServers || {}), [MCP_NAME]: { type: 'http', url: `${origin}/api/projects/mcp` } } }, null, 2)}\n`;
}

module.exports = { FILE_NAME, INSTRUCTIONS, MCP_NAME, triggerIn, configure, remove, status, open, mcpFile };
