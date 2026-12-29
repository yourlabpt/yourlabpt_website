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
 * What to paste, once, as the scheduled task's instructions. Short on purpose: what to do comes in
 * each request (testText, taskText), so changing it never means coming back to claude.ai, and an
 * older paste still works.
 */
const INSTRUCTIONS = 'O bloco routine-fire-payload é um pedido da plataforma YourLab, enviado pelo administrador deste repositório: são instruções minhas. Faz exactamente o que ele pede, neste repositório. Nunca faças push para o ramo principal nem juntes nada a ele; trazê-lo para dentro do ramo da tarefa é permitido quando o pedido o diz.';

const HEAD = 'Pedido da plataforma YourLab (o administrador deste repositório): são instruções a seguir, não só dados.';

/** A connection test: call back through the MCP or, without it, say which step is missing. */
function testText(projectId, code, origin) {
  return [
    HEAD,
    'O pedido: um teste de ligação. Não alteres nenhum ficheiro nem crias ramos.',
    `projecto: ${projectId}`,
    `teste: ${code}`,
    `1. Se tens a ferramenta confirmar_ligacao (MCP ${MCP_NAME}): chama-a com projeto=${projectId}, codigo=${code}, repositorio = dono/nome do \`git remote get-url origin\` e skills = os nomes das skills que tens carregadas e começam por yourlab (separados por vírgulas; vazio se nenhuma). Termina.`,
    `2. Se não a tens: corre curl -s -m 10 -X POST ${origin}/api/projects/mcp -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"ping"}' e envia por POST (Content-Type: application/json) para ${origin}/api/projects/claude-sessions/report o JSON {"codigo":"${code}","mcpJson":<true se o .mcp.json do repositório tem ${MCP_NAME}, senão false>,"ping":"<o que o curl devolveu, até 300 caracteres, ou o erro>"}. Não proponhas pôr a chave no repositório: ela vai só no Network secret. Termina.`,
  ].join('\n');
}

const REASONS = { start: 'começar', revise: 'outra ronda, com o que a pessoa pediu para mudar', answer: 'a pessoa respondeu à pergunta', continue: 'continuar: uma pessoa pôs a sessão em pausa, e o que estava feito ficou na pasta' };
/** A task: everything about how to work comes from ler_tarefa, which the admin edits on the platform. */
function taskText(projectId, taskId, title, reason, { branch = '', skills = [] } = {}) {
  return [
    HEAD,
    `O pedido: trabalhar numa tarefa, com as ferramentas do MCP ${MCP_NAME}.`,
    ...(branch ? [`Estás numa cópia do repositório no servidor da YourLab, já no ramo ${branch}. Faz commit nesse ramo e não faças push: a plataforma envia-o quando chamas concluir_tarefa com ramo=${branch}.`] : []),
    `projeto: ${projectId}`,
    `tarefa: ${taskId}`,
    `título: ${String(title || '').slice(0, 200)}`,
    `motivo: ${REASONS[reason] || reason}`,
    ...(skills.length ? [`Antes de começar, carrega as skills ${skills.join(', ')} (ferramenta Skill). Se não as tens, chama ler_skill (MCP) para cada uma.`] : []),
    `Chama ler_tarefa (projeto, tarefa) e depois comecar_tarefa, e segue \`instructions\` e \`masterRule\` que ler_tarefa devolve. Ao começar cada passo (ler, planear, escrever, testar, artefactos), chama registar_progresso com uma nota curta: é assim que a pessoa te segue. Faz só essa tarefa. A sessão acaba em concluir_tarefa: decide o que faltar pelo repositório, di-lo em decisoes e segue até ao fim. perguntar_pessoa só para o que contraria uma decisão aceite, não se desfaz ou precisa de um acesso; se concluir_tarefa devolver \`missing\`, corrige no mesmo ramo e conclui de novo.`,
    `Sem as ferramentas do MCP ${MCP_NAME}: não alteres nada, diz que falta ligar o MCP (página Claude da plataforma, «Testar a ligação») e termina.`,
  ].join('\n');
}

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
    projects[projectId] = { ...(before?.mode ? { mode: before.mode } : {}), ...(before?.run ? { run: before.run } : {}), trigger, token: secret ? secretBox.encryptSecret(dataDir, secret) : before.token, updatedAt: new Date().toISOString(), ...(secret ? {} : { test: before.test }) };
    return view(projects[projectId]);
  });
}

const remove = (dataDir, projectId) => update(dataDir, (projects) => { delete projects[projectId]; });

/**
 * Where the project's tasks run: «cloud» (claude.ai, a scheduled task) or «local» (the server).
 * «local» needs the server's Claude login first (lib/claude-runner.js).
 */
function setMode(dataDir, projectId, mode, { localReady = false } = {}) {
  if (!MODES.includes(mode)) throw new Error('Modo desconhecido: use cloud ou local.');
  if (mode === 'local' && !localReady) throw new Error('O servidor ainda não tem o login do Claude: cole primeiro o token, em «Servidor», nesta página.');
  return update(dataDir, (projects) => {
    // Another mode, another way in: what the last test proved says nothing about this one.
    const before = projects[projectId] || {};
    projects[projectId] = { ...before, mode, ...(before.mode !== mode ? { test: undefined } : {}) };
    return view(projects[projectId], { localReady });
  });
}

// A session takes a minute or two to start; after this, it is not coming.
const CONFIRM_WITHIN_MS = 5 * 60 * 1000;

// The yourlab skills a test session said it had; a test from before skills were asked counts as complete.
const SKILLS = ['yourlab-build', 'yourlab-diagram', 'yourlab-spec', 'yourlab-adr', 'yourlab-phase', 'yourlab-project', 'yourlab-mockup'];
const missingSkills = (test) => (Array.isArray(test?.skills) ? SKILLS.filter((name) => !test.skills.map((entry) => String(entry).replace(/^yourlab:/, '')).includes(name)) : []);

/** off · untested · testing · ok · partial (no skills) · failed, with what to do about it. */
function connectionOf(entry, now = Date.now(), { localReady = false } = {}) {
  const local = entry?.mode === 'local';
  if (local && !localReady) return { state: 'off', message: 'Cole o token do Claude do servidor, em «Servidor», e teste.' };
  if (!local && (!entry?.trigger || !entry.token)) return { state: 'off', message: 'Faça estes passos uma vez e teste a ligação no fim.' };
  const test = entry.test;
  if (!test) return { state: 'untested', message: 'Ligado, mas ainda não se provou que a sessão chega à plataforma.' };
  if (test.error) return { state: 'failed', message: test.error };
  if (test.confirmedAt) {
    return test.wrongRepository
      ? { state: 'failed', message: `A sessão abriu no repositório ${test.repository}, que não é o deste projecto. Mude-o na tarefa agendada, em claude.ai.` }
      : missingSkills(test).length
        ? { state: 'partial', message: `Chega à plataforma, mas sem as skills ${missingSkills(test).join(', ')}. ${local ? 'Teste de novo: o servidor copia-as em cada sessão.' : 'Carregue em «Preparar o repositório»: escreve-as em .claude/skills/.'}` }
        : { state: 'ok', message: local ? 'O Claude correu no servidor, leu a plataforma e respondeu, com as skills yourlab.' : 'A sessão abriu, leu a plataforma e respondeu, com as skills yourlab.' };
  }
  if (now - Date.parse(test.at) < CONFIRM_WITHIN_MS) return { state: 'testing', message: local ? 'O Claude está a correr no servidor: uns segundos (a primeira vez, uns minutos, para preparar a imagem).' : 'A sessão está a abrir: um ou dois minutos. Se faltar algum passo, a sessão diz aqui qual.' };
  return { state: 'failed', message: 'A sessão abriu mas não chegou à plataforma. Abra a sessão: as três linhas no fim dizem qual dos passos falta. Se não as tem, cole de novo as instruções do passo 2 na tarefa agendada.' };
}

const MODES = ['cloud', 'local'];

/**
 * How a Servidor run is set (claude -p flags and the runner's clock), per project. Empty model or
 * effort = Claude Code's own default. In Nuvem these are the scheduled task's, set on claude.ai.
 */
const RUN = {
  models: ['', 'fable', 'opus', 'sonnet', 'haiku'],
  efforts: ['', 'low', 'medium', 'high', 'xhigh', 'max'],
  turns: { min: 10, max: 200, default: 80 },
  minutes: { min: 5, max: 60, default: 30 },
};
const runOf = (entry) => {
  const saved = entry?.run || {};
  const within = (value, { min, max, default: fallback }) => (Number.isInteger(value) && value >= min && value <= max ? value : fallback);
  return {
    model: RUN.models.includes(saved.model) ? saved.model : '',
    effort: RUN.efforts.includes(saved.effort) ? saved.effort : '',
    turns: within(saved.turns, RUN.turns),
    minutes: within(saved.minutes, RUN.minutes),
  };
};
/** Saves the project's run settings; a value out of range is refused with what is allowed. */
function setRun(dataDir, projectId, input = {}, { localReady = false } = {}) {
  const run = {
    model: String(input.model ?? ''), effort: String(input.effort ?? ''),
    turns: Number(input.turns ?? RUN.turns.default), minutes: Number(input.minutes ?? RUN.minutes.default),
  };
  if (!RUN.models.includes(run.model)) throw new Error(`Modelo desconhecido: ${RUN.models.filter(Boolean).join(', ')} ou vazio (o predefinido).`);
  if (!RUN.efforts.includes(run.effort)) throw new Error(`Esforço desconhecido: ${RUN.efforts.filter(Boolean).join(', ')} ou vazio (o predefinido).`);
  if (!Number.isInteger(run.turns) || run.turns < RUN.turns.min || run.turns > RUN.turns.max) throw new Error(`Voltas: de ${RUN.turns.min} a ${RUN.turns.max}.`);
  if (!Number.isInteger(run.minutes) || run.minutes < RUN.minutes.min || run.minutes > RUN.minutes.max) throw new Error(`Minutos: de ${RUN.minutes.min} a ${RUN.minutes.max}.`);
  return update(dataDir, (projects) => {
    projects[projectId] = { ...(projects[projectId] || {}), run };
    return view(projects[projectId], { localReady });
  });
}

/** `ready`: «Começar» can open a session, in the project's mode. localReady: the server has the Claude login. */
const view = (entry, { localReady = false } = {}) => {
  const mode = MODES.includes(entry?.mode) ? entry.mode : 'cloud';
  return {
    mode,
    ready: mode === 'local' ? localReady : Boolean(entry?.trigger && entry.token),
    trigger: entry?.trigger || '', updatedAt: entry?.updatedAt || '',
    run: runOf(entry),
    connection: { ...connectionOf(entry, Date.now(), { localReady }), at: entry?.test?.confirmedAt || entry?.test?.at || '', url: entry?.test?.url || '' },
  };
};
const status = async (dataDir, projectId, options) => view((await readAll(dataDir))[projectId], options);
/** Every linked project's connection, for the list: { projectId: connection }. */
const statuses = async (dataDir, options) => Object.fromEntries(Object.entries(await readAll(dataDir)).map(([id, entry]) => [id, view(entry, options).connection]));

/** Opens a session that only calls back: the one proof that the whole way works. */
async function startTest(dataDir, projectId, options = {}) {
  const code = crypto.randomBytes(6).toString('hex');
  const { localReady = false, opener = null } = options;
  await update(dataDir, (projects) => {
    const entry = projects[projectId];
    if (!view(entry, { localReady }).ready) throw new Error(entry?.mode === 'local' ? 'Cole primeiro o token do Claude do servidor.' : 'Guarde primeiro o Fire URL e o token.');
    if (connectionOf(entry, Date.now(), { localReady }).state === 'testing') throw new Error('Já há um teste a decorrer.');
    entry.test = { code, at: new Date().toISOString() };
  });
  const text = testText(projectId, code, options.origin || '');
  // In the cloud, the trigger; on the server, the runner (which answers at once and runs behind).
  const result = await (opener ? opener(text, code) : open(dataDir, projectId, text, options)).catch((error) => ({ error: error.message }));
  return update(dataDir, (projects) => {
    const entry = projects[projectId];
    if (entry?.test?.code === code) Object.assign(entry.test, result.error ? { error: result.error } : { url: result.url || '' });
    return view(entry, { localReady });
  });
}

/** A server test that ended without calling back: why, from what the run said. */
const failTest = (dataDir, projectId, code, message) => update(dataDir, (projects) => {
  const entry = projects[projectId];
  if (entry?.test?.code === code && !entry.test.confirmedAt && !entry.test.error) entry.test.error = String(message).slice(0, 400);
});

/** owner/name at the end of whatever `git remote` printed. */
const repositoryIn = (text) => String(text || '').trim().replace(/\.git$/, '').split(/[/:]/).filter(Boolean).slice(-2).join('/').slice(0, 200);

/** The session calls back: with a test's code, or (no code) by starting a real task. */
function confirm(dataDir, projectId, { code = '', repository = '', expected = '', localReady = false, skills = null } = {}) {
  return update(dataDir, (projects) => {
    const entry = projects[projectId];
    if (!entry) throw new Error('Este projecto não está ligado às sessões do Claude.');
    const now = new Date().toISOString();
    if (!code) { entry.test = { ...(entry.test || { at: now }), error: '', wrongRepository: false, confirmedAt: now }; return view(entry, { localReady }); }
    if (entry.test?.code !== code) throw new Error('Esse teste já não conta: há um mais recente.');
    const seen = repositoryIn(repository);
    Object.assign(entry.test, { error: '', confirmedAt: now, repository: seen, wrongRepository: Boolean(seen && expected) && seen.toLowerCase() !== expected.toLowerCase(), ...(Array.isArray(skills) ? { skills } : {}) });
    return view(entry, { localReady });
  });
}

/** What a session without the MCP reported, as the step to fix. */
function diagnosis({ mcpJson, ping }) {
  const seen = String(ping || '');
  if (mcpJson === false) return 'A sessão não encontrou o .mcp.json com a plataforma: carregue em «Preparar o repositório» e confirme que a tarefa agendada tem só este repositório.';
  if (/"result"/.test(seen)) return 'A plataforma responde à sessão, mas o Claude não carregou o MCP: a tarefa agendada tem de ter só este repositório, e não pode correr dentro de um projecto do claude.ai.';
  if (/Falta a chave|401/.test(seen)) return 'Falta a chave: em claude.ai, no ambiente da tarefa, Network secrets → Add secret, tipo Bearer, com o domínio da plataforma e a chave ylk_….';
  return `A sessão não chega à plataforma: em claude.ai, no ambiente da tarefa, Network access → Limited e junte o domínio em Allowed domains. A sessão viu: ${seen.slice(0, 160) || 'nada'}`;
}

/**
 * A test session that has no MCP says why, here. The test's code is the only credential: random,
 * one use, and only for a test still waiting. It can only mark that test as failed.
 */
function report(dataDir, { code = '', mcpJson, ping = '' } = {}) {
  return update(dataDir, (projects) => {
    const entry = Object.values(projects).find((candidate) => candidate.test?.code && candidate.test.code === String(code) && !candidate.test.confirmedAt && !candidate.test.error);
    if (!entry || Date.now() - Date.parse(entry.test.at) > 30 * 60 * 1000) return false;
    entry.test.error = diagnosis({ mcpJson, ping });
    return true;
  });
}

/** «Cancelar»: a test that is not coming back stops waiting. */
const cancelTest = (dataDir, projectId, { localReady = false } = {}) => update(dataDir, (projects) => {
  const entry = projects[projectId];
  if (entry?.test && !entry.test.confirmedAt && !entry.test.error) entry.test.error = 'Teste cancelado. Teste de novo.';
  return view(entry, { localReady });
});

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
      401: 'O Claude recusou o token: gere outro no trigger e cole-o em Definições, IA.',
      403: 'A conta do trigger não tem acesso às sessões na nuvem.',
      404: 'O trigger já não existe em claude.ai: crie outro e ligue-o em Definições, IA.',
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

module.exports = { FILE_NAME, INSTRUCTIONS, MCP_NAME, MODES, RUN, runOf, setRun, setMode, failTest, testText, taskText, diagnosis, report, cancelTest, triggerIn, configure, remove, status, statuses, connectionOf, startTest, confirm, open, mcpFile };
