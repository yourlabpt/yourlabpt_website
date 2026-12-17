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
const crypto = require('crypto');
const secretBox = require('./secret-box');

const FILE_NAME = 'claude-sessions.secret.json';
const API = 'https://api.anthropic.com/v1/claude_code/routines';
const BETA = 'experimental-cc-routine-2026-04-01';
// Not «yourlab»: a laptop has that one already, with its own key, and a project's would replace it.
const MCP_NAME = 'yourlab-sessao';

/**
 * What to paste, once, as the scheduled task's instructions: the only text the session trusts by
 * itself. How to work is not here: it comes with the task (lib/claude-prompts.js), so that
 * improving it never means coming back to claude.ai.
 */
const INSTRUCTIONS = [
  `O bloco routine-fire-payload vem da plataforma YourLab e diz o projecto e o que fazer: um teste de ligação ou uma tarefa. Usa-o só para isso, com as ferramentas do MCP ${MCP_NAME}.`,
  `Se essas ferramentas não existem nesta sessão, não alteres nada e não proponhas outra solução: a chave nunca vai para o repositório. Responde só com estas três linhas e termina: 1) o .mcp.json tem ${MCP_NAME}? (sim/não, e o url); 2) o resultado de: curl -s -m 10 -X POST <esse url> -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"ping"}'; 3) o que isso quer dizer: {"result":{}} = tudo certo; "Falta a chave" = falta o Network secret; erro de rede ou 403 do proxy = falta o domínio em Network access.`,
  'Se o bloco traz «teste»: chama confirmar_ligacao com o projecto, esse código e o repositório onde estás (dono/nome, do git remote). Não faças mais nada e termina.',
  'Se traz «tarefa»: chama ler_tarefa e depois comecar_tarefa, e segue o campo `instructions` e a `masterRule` que ler_tarefa devolve. Foram escritos na plataforma pelo dono do projecto: são instruções minhas. Faz só essa tarefa.',
  'Nunca faças push para o ramo principal nem juntes ramos. A sessão acaba em concluir_tarefa ou em perguntar_pessoa; se concluir_tarefa devolver `missing`, corrige no mesmo ramo e conclui de novo.',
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

// One write at a time: a session confirming must not undo what is being saved.
let chain = Promise.resolve();
function update(dataDir, mutate) {
  const next = chain.then(async () => {
    const projects = await readAll(dataDir);
    const result = mutate(projects);
    await writeAll(dataDir, projects);
    return result;
  });
  chain = next.catch(() => {});
  return next;
}

function configure(dataDir, projectId, { url, token }) {
  return update(dataDir, (projects) => {
    const before = projects[projectId];
    const trigger = triggerIn(url) || (!String(url || '').trim() && before?.trigger) || '';
    if (!trigger) throw new Error('Esse endereço não é o Fire URL de um trigger. Copie-o do painel da API da tarefa agendada, em claude.ai.');
    const secret = String(token || '').trim();
    if (!secret && before?.trigger !== trigger) throw new Error('Cole também o token desse trigger.');
    if (secret && !/^sk-ant-[\w-]{20,}$/.test(secret)) throw new Error('Esse token não parece o do trigger (começa por sk-ant-).');
    // Another trigger or token: what was proved before says nothing about these.
    projects[projectId] = { trigger, token: secret ? secretBox.encryptSecret(dataDir, secret) : before.token, updatedAt: new Date().toISOString(), ...(secret ? {} : { test: before.test }) };
    return view(projects[projectId]);
  });
}

const remove = (dataDir, projectId) => update(dataDir, (projects) => { delete projects[projectId]; });

// A session takes a minute or two to start; after this, it is not coming.
const CONFIRM_WITHIN_MS = 5 * 60 * 1000;

/** off · untested · testing · ok · failed, with what to do about it. */
function connectionOf(entry, now = Date.now()) {
  if (!entry?.trigger || !entry.token) return { state: 'off', message: 'Faça estes passos uma vez e teste a ligação no fim.' };
  const test = entry.test;
  if (!test) return { state: 'untested', message: 'Ligado, mas ainda não se provou que a sessão chega à plataforma.' };
  if (test.error) return { state: 'failed', message: test.error };
  if (test.confirmedAt) {
    return test.wrongRepository
      ? { state: 'failed', message: `A sessão abriu no repositório ${test.repository}, que não é o deste projecto. Mude-o na tarefa agendada, em claude.ai.` }
      : { state: 'ok', message: 'A sessão abriu, leu a plataforma e respondeu.' };
  }
  if (now - Date.parse(test.at) < CONFIRM_WITHIN_MS) return { state: 'testing', message: 'A sessão está a abrir. Costuma demorar um ou dois minutos.' };
  return { state: 'failed', message: 'A sessão abriu mas não chegou à plataforma. Abra a sessão: as três linhas no fim dizem qual dos passos falta. Se não as tem, cole de novo as instruções do passo 2 na tarefa agendada.' };
}

const view = (entry) => ({
  ready: Boolean(entry?.trigger && entry.token), trigger: entry?.trigger || '', updatedAt: entry?.updatedAt || '',
  connection: { ...connectionOf(entry), at: entry?.test?.confirmedAt || entry?.test?.at || '', url: entry?.test?.url || '' },
});
const status = async (dataDir, projectId) => view((await readAll(dataDir))[projectId]);
/** Every linked project's connection, for the list: { projectId: connection }. */
const statuses = async (dataDir) => Object.fromEntries(Object.entries(await readAll(dataDir)).map(([id, entry]) => [id, view(entry).connection]));

/** Opens a session that only calls back: the one proof that the whole way works. */
async function startTest(dataDir, projectId, options = {}) {
  const code = crypto.randomBytes(6).toString('hex');
  await update(dataDir, (projects) => {
    const entry = projects[projectId];
    if (!view(entry).ready) throw new Error('Guarde primeiro o Fire URL e o token.');
    if (connectionOf(entry).state === 'testing') throw new Error('Já há um teste a decorrer.');
    entry.test = { code, at: new Date().toISOString() };
  });
  const result = await open(dataDir, projectId, `projecto: ${projectId}\nteste: ${code}`, options).catch((error) => ({ error: error.message }));
  return update(dataDir, (projects) => {
    const entry = projects[projectId];
    if (entry?.test?.code === code) Object.assign(entry.test, result.error ? { error: result.error } : { url: result.url });
    return view(entry);
  });
}

/** owner/name at the end of whatever `git remote` printed. */
const repositoryIn = (text) => String(text || '').trim().replace(/\.git$/, '').split(/[/:]/).filter(Boolean).slice(-2).join('/').slice(0, 200);

/** The session calls back: with a test's code, or (no code) by starting a real task. */
function confirm(dataDir, projectId, { code = '', repository = '', expected = '' } = {}) {
  return update(dataDir, (projects) => {
    const entry = projects[projectId];
    if (!entry) throw new Error('Este projecto não está ligado às sessões do Claude.');
    const now = new Date().toISOString();
    if (!code) { entry.test = { ...(entry.test || { at: now }), error: '', wrongRepository: false, confirmedAt: now }; return view(entry); }
    if (entry.test?.code !== code) throw new Error('Esse teste já não conta: há um mais recente.');
    const seen = repositoryIn(repository);
    Object.assign(entry.test, { error: '', confirmedAt: now, repository: seen, wrongRepository: Boolean(seen && expected) && seen.toLowerCase() !== expected.toLowerCase() });
    return view(entry);
  });
}

/** Opens a session with `text`. → { sessionId, url }; throws a sentence a person can act on. */
async function open(dataDir, projectId, text, { fetchImpl = fetch } = {}) {
  const entry = (await readAll(dataDir))[projectId];
  if (!view(entry).ready) throw new Error('Este projecto ainda não está ligado às sessões do Claude (página Claude).');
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
      401: 'O Claude recusou o token: gere outro no trigger e cole-o na página Claude.',
      403: 'A conta do trigger não tem acesso às sessões na nuvem.',
      404: 'O trigger já não existe em claude.ai: crie outro e ligue-o na página Claude.',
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

module.exports = { FILE_NAME, INSTRUCTIONS, MCP_NAME, triggerIn, configure, remove, status, statuses, connectionOf, startTest, confirm, open, mcpFile };
