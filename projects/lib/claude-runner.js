/**
 * Servidor mode (docs/claude-two-modes-plan.md, step 3): the platform runs Claude Code itself, one
 * task at a time, in a container on this server, inside a clone of the task's repository.
 *
 * - The container sees only the task's clone and its own ~/.claude (kept per task, so the next
 *   round resumes the same session). Not projects/data, not the Git token.
 * - Claude reaches the platform's MCP on the host, with an access key made for the run and revoked
 *   when it ends. Claude commits; the runner pushes (push()), when concluir_tarefa asks for the branch.
 * - Every stream event becomes a progress line on the task (onEvent); the end goes to onEnd.
 *
 * The server's Claude login is a long-lived token (`claude setup-token`), kept encrypted in
 * claude-runner.secret.json and handed to the container only as an environment variable.
 */
const fs = require('fs/promises');
const path = require('path');
const { spawn, execFile } = require('child_process');
const secretBox = require('./secret-box');
const yourlabSkills = require('./yourlab-skills');

const FILE_NAME = 'claude-runner.secret.json';
// The number goes up when the Dockerfile changes: a server that has the old one builds the new one.
const IMAGE = 'yourlab/claude-runner:2';
const IMAGE_DIR = path.join(__dirname, '..', 'runner');
const MCP_NAME = 'yourlab-sessao';
const LIMITS = { memory: '1500m', cpus: '2', minutes: 30, turns: 80 };

const run = (command, args, options = {}) => new Promise((resolve, reject) => {
  execFile(command, args, { maxBuffer: 16 * 1024 * 1024, ...options }, (error, stdout, stderr) => (error ? reject(new Error(String(stderr || error.message).trim().slice(0, 400))) : resolve(String(stdout))));
});

/** What Claude is doing, from one stream-json event, as a line a person reads; null to skip. */
function progressOf(event) {
  if (event?.type !== 'assistant') return null;
  const use = (event.message?.content || []).find((part) => part.type === 'tool_use');
  if (!use || String(use.name).startsWith('mcp__')) return null; // its own MCP calls report themselves
  const input = use.input || {};
  const file = String(input.file_path || input.path || '').replace(/^\/work\//, '');
  // The words are for whoever waits for the piece, not for an engineer: never a command.
  const comando = String(input.command || '');
  const correr = /\b(test|jest|pytest|vitest|mocha|check)\b/i.test(comando) ? 'a experimentar se funciona' : /\bgit\b/.test(comando) ? 'a guardar o trabalho' : /\b(npm|pip|yarn|pnpm)\b/.test(comando) ? 'a preparar as ferramentas' : /\b(node|python3?|curl)\b/.test(comando) ? 'a correr a aplicação' : 'a ver o projecto';
  const words = {
    Bash: [correr, ''],
    Read: ['a ler', file], Edit: ['a escrever', file], MultiEdit: ['a escrever', file], Write: ['a escrever', file],
    Grep: ['a procurar', String(input.pattern || '')], Glob: ['a procurar', String(input.pattern || '')],
    Skill: ['a ler a skill', String(input.skill || '').replace(/^yourlab:/, '')],
    TodoWrite: ['a planear', ''], WebFetch: ['a ler na web', String(input.url || '')], WebSearch: ['a pesquisar', String(input.query || '')],
  }[use.name] || [`a usar ${use.name}`, ''];
  return { step: words[0], note: words[1].slice(0, 160) };
}

/** MB from the first figure of `docker stats` MemUsage («172.3MiB / 1.465GiB»); 0 if unreadable. */
function memMb(text) {
  const match = /([\d.]+)\s*([KMG]i?B|B)/i.exec(String(text));
  if (!match) return 0;
  const scale = { B: 1 / 1048576, KIB: 1 / 1024, KB: 1 / 1024, MIB: 1, MB: 1, GIB: 1024, GB: 1024 }[match[2].toUpperCase()] || 0;
  return Math.round(Number(match[1]) * scale);
}

function createRunner({ dataDir, accessKeys, onEvent = async () => {}, onEnd = async () => {}, onSkill = async () => {}, spawnImpl = spawn, exec = run, cloneUrl = (repository) => `https://github.com/${repository.fullName}.git`, gitToken = async () => '' }) {
  const root = path.join(dataDir, 'runner');
  const taskDir = (taskId) => path.join(root, taskId.replace(/[^\w-]/g, ''));
  const file = path.join(dataDir, FILE_NAME);
  let chain = Promise.resolve();
  let waiting = 0;
  const running = new Map();
  // Queued or being prepared, by task; and the ones a person stopped before their container was up.
  const pending = new Map();
  const stopped = new Set();

  async function settings() {
    try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
  }
  const configured = async () => Boolean((await settings()).token);
  async function configure(token) {
    const value = String(token || '').trim();
    if (!/^sk-ant-oat01-[\w-]{20,}$/.test(value)) throw new Error('Esse não é o token de `claude setup-token` (começa por sk-ant-oat01-).');
    await fs.writeFile(file, JSON.stringify({ token: secretBox.encryptSecret(dataDir, value), updatedAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
    return status();
  }
  async function status() {
    const saved = await settings();
    return { configured: Boolean(saved.token), updatedAt: saved.updatedAt || '', waiting, running: [...running.keys()] };
  }

  /** Git with the token only on this command line's header: never in .git/config, never in the container. */
  async function git(cwd, args, { auth = false } = {}) {
    const token = auth ? await gitToken() : '';
    const header = token ? ['-c', `http.extraHeader=Authorization: Basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`] : [];
    return exec('git', [...header, ...args], { cwd });
  }

  /** The task's clone on its branch: made on the first round, brought up to date on the next. */
  async function prepare(repository, taskId, branch) {
    const work = path.join(taskDir(taskId), 'work');
    await fs.mkdir(path.join(taskDir(taskId), 'home'), { recursive: true });
    const exists = await fs.stat(path.join(work, '.git')).then(() => true, () => false);
    if (!exists) {
      await git(root, ['clone', '--quiet', '--branch', repository.defaultBranch || 'main', cloneUrl(repository), work], { auth: true });
      // A round that began elsewhere (the small model, another clone) is on the remote: go on from it.
      const begun = await git(work, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`]).then(() => true, () => false);
      await git(work, ['checkout', '--quiet', '--no-track', '-B', branch, ...(begun ? [`refs/remotes/origin/${branch}`] : [])]);
    } else {
      await git(work, ['fetch', '--quiet', 'origin'], { auth: true });
      // Only forward: what Claude left here and has not been pushed is never undone.
      await git(work, ['merge', '--quiet', '--ff-only', `refs/remotes/origin/${branch}`]).catch(() => {});
    }
    await git(work, ['config', 'user.name', 'Claude (YourLab)']);
    await git(work, ['config', 'user.email', 'claude@yourlabpt.com']);
    // What entered the project meanwhile comes in now, when it fits: Claude starts from today, and nobody
    // is asked about git. When it does not fit, the copy stays as it was, and the clash is Claude's to settle.
    if (exists) await git(work, ['merge', '--quiet', '--no-edit', `refs/remotes/origin/${repository.defaultBranch || 'main'}`]).catch(() => git(work, ['merge', '--abort']).catch(() => {}));
    return work;
  }

  /**
   * The other repositories of the plan (lib/nova-codigo.js, reposDaTarefa), one shallow copy each, for Claude to read:
   * they are mounted read only, and without their git. One that cannot be copied is said, and the work goes on.
   */
  async function copiarReferencias(taskId, repos) {
    const casa = path.join(taskDir(taskId), 'ref');
    const falharam = [];
    if (!repos.length) return { casa: '', falharam };
    await fs.mkdir(casa, { recursive: true });
    for (const r of repos) {
      const destino = path.join(casa, r.pasta.replace(/[^\w.-]/g, ''));
      if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(r.url) || path.dirname(destino) !== casa || /^\.+$/.test(path.basename(destino))) { falharam.push(r.url); continue; }
      if (await fs.stat(destino).then(() => true, () => false)) continue;
      const clonar = (auth) => git(root, ['clone', '--quiet', '--depth', '1', '--', `${r.url}.git`, destino], { auth });
      // Ours with the key; somebody else's may refuse it, and open without.
      await clonar(true).catch(() => clonar(false)).then(() => fs.rm(path.join(destino, '.git'), { recursive: true, force: true })).catch(() => falharam.push(r.url));
    }
    return { casa, falharam };
  }

  async function ensureImage() {
    try { await exec('docker', ['image', 'inspect', IMAGE]); } catch { await exec('docker', ['build', '--quiet', '-t', IMAGE, IMAGE_DIR], { timeout: 15 * 60 * 1000 }); }
  }

  /**
   * One run: queued behind the others, then the container. → { sessionId, costUsd, result, error }.
   * job: { projectId, taskId, userId, repository?, branch?, text, resume?, port, system?, settings? }
   */
  function enqueue(job) {
    waiting += 1;
    stopped.delete(job.taskId);
    pending.set(job.taskId, (pending.get(job.taskId) || 0) + 1);
    const position = waiting;
    if (position > 1) onEvent(job, { step: 'na fila do servidor', note: `à espera de ${position - 1} sessão${position > 2 ? 'ões' : ''}` }).catch(() => {});
    const done = chain.then(() => { waiting -= 1; return execute(job); });
    chain = done.catch(() => {});
    return { position, done };
  }

  async function execute(job) {
    if (stopped.has(job.taskId)) return finish(job, { sessionId: job.resume || '', costUsd: 0, result: '', error: '', stopped: true });
    const saved = await settings();
    if (!saved.token) return finish(job, { sessionId: '', costUsd: 0, result: '', error: 'O servidor ainda não tem o login do Claude: cole o token em Definições, IA.' });
    const home = path.join(taskDir(job.taskId), 'home');
    let work;
    let key = null;
    let outcome;
    try {
      await onEvent(job, { step: 'a preparar', note: job.repository ? `cópia de ${job.repository.fullName}, ramo ${job.branch}` : 'teste de ligação' });
      await ensureImage();
      work = job.repository ? await prepare(job.repository, job.taskId, job.branch) : path.join(taskDir(job.taskId), 'work');
      await fs.mkdir(work, { recursive: true });
      await fs.mkdir(home, { recursive: true });
      const ref = await copiarReferencias(job.taskId, job.referencias || []);
      if (ref.falharam.length) await onEvent(job, { step: 'a preparar', note: `não consegui copiar ${ref.falharam.join(', ')}` });
      job = { ...job, ref: ref.casa };
      // The pinned yourlab skills, in the container's ~/.claude/skills: the same ones every Claude reads.
      await yourlabSkills.installInto(home);
      key = await accessKeys.create(dataDir, job.userId, `Servidor · ${job.taskId}`.slice(0, 60));
      const config = { mcpServers: { [MCP_NAME]: { type: 'http', url: `http://host.docker.internal:${job.port}/api/projects/mcp`, headers: { Authorization: `Bearer ${key.key}` } } } };
      await fs.writeFile(path.join(home, 'yourlab-mcp.json'), JSON.stringify(config), { mode: 0o600 });
      outcome = stopped.has(job.taskId) ? { sessionId: job.resume || '', costUsd: 0, result: '', error: '', stopped: true } : await container(job, work, home, saved);
    } catch (error) {
      outcome = { sessionId: '', costUsd: 0, result: '', error: error.message };
    } finally {
      // The key dies with the run, before anyone hears it ended.
      if (key) await accessKeys.revoke(dataDir, job.userId, key.record.id).catch(() => {});
      await fs.rm(path.join(home, 'yourlab-mcp.json'), { force: true }).catch(() => {});
    }
    return finish(job, outcome);
  }

  function container(job, work, home, saved) {
    const name = `yl-${job.taskId.replace(/[^\w-]/g, '')}`.slice(0, 60);
    // The project's settings (claude-sessions runOf); without them, the defaults.
    const runSettings = { model: '', effort: '', turns: LIMITS.turns, minutes: LIMITS.minutes, ...(job.settings || {}) };
    const args = [
      'run', '--rm', '--name', name, '--memory', LIMITS.memory, '--cpus', LIMITS.cpus,
      '--add-host', 'host.docker.internal:host-gateway',
      '-v', `${path.resolve(work)}:/work`, '-v', `${path.resolve(home)}:/home/node/.claude`, ...(job.ref ? ['-v', `${path.resolve(job.ref)}:/ref:ro`] : []), '-w', '/work',
      '-e', 'CLAUDE_CODE_OAUTH_TOKEN', IMAGE,
      'claude', '-p', job.text, '--output-format', 'stream-json', '--verbose',
      ...(runSettings.model ? ['--model', runSettings.model] : []),
      ...(runSettings.effort ? ['--effort', runSettings.effort] : []),
      '--mcp-config', '/home/node/.claude/yourlab-mcp.json', '--strict-mcp-config',
      '--permission-mode', 'bypassPermissions', '--max-turns', String(runSettings.turns),
      ...(job.system ? ['--append-system-prompt', job.system] : []),
      ...(job.resume ? ['--resume', job.resume] : []),
    ];
    return new Promise((resolve) => {
      const child = spawnImpl('docker', args, { env: { ...process.env, CLAUDE_CODE_OAUTH_TOKEN: secretBox.decryptSecret(dataDir, saved.token) } });
      const me = { name, child, stopped: false };
      running.set(job.taskId, me);
      const outcome = { sessionId: job.resume || '', costUsd: 0, result: '', error: '', ramMb: 0, skillsAvailable: [], skillsUsed: [] };
      // ponytail: a 5 s sample misses spikes shorter than that; read the cgroup's memory.peak if they matter.
      const sampler = setInterval(() => {
        exec('docker', ['stats', '--no-stream', '--format', '{{.MemUsage}}', name]).then((text) => { outcome.ramMb = Math.max(outcome.ramMb, memMb(text)); }, () => {});
      }, 5000);
      let buffer = '';
      let stderr = '';
      // ponytail: one store write per line kept to the last 3 s; a run writes tens, not thousands.
      let lastAt = 0;
      const limit = setTimeout(() => { outcome.error = `Passou de ${runSettings.minutes} minutos: parado.`; exec('docker', ['kill', name]).catch(() => {}); }, runSettings.minutes * 60 * 1000);
      child.stdout.on('data', (chunk) => {
        buffer += chunk;
        let index;
        while ((index = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, index).trim();
          buffer = buffer.slice(index + 1);
          if (!line) continue;
          let event;
          try { event = JSON.parse(line); } catch { continue; }
          if (event.type === 'system' && event.session_id) outcome.sessionId = event.session_id;
          // What Claude had (the init event lists its skills) and what it loaded (Skill calls), kept on the run.
          if (event.type === 'system' && event.subtype === 'init') outcome.skillsAvailable = [...new Set((event.skills || []).map((name) => String(name).replace(/^yourlab:/, '')).filter((name) => name.startsWith('yourlab-')))];
          for (const use of event.type === 'assistant' ? (event.message?.content || []).filter((part) => part.type === 'tool_use' && part.name === 'Skill') : []) {
            const name = String(use.input?.skill || '').replace(/^yourlab:/, '');
            if (name && !outcome.skillsUsed.includes(name)) { outcome.skillsUsed.push(name); onSkill(job, name).catch(() => {}); }
          }
          if (event.type === 'result') Object.assign(outcome, { costUsd: Number(event.total_cost_usd) || 0, result: String(event.result || '').slice(0, 2000), error: event.is_error ? String(event.result || event.subtype || 'erro').slice(0, 400) : outcome.error, sessionId: event.session_id || outcome.sessionId });
          const line2 = progressOf(event);
          if (line2 && Date.now() - lastAt > 3000) { lastAt = Date.now(); onEvent(job, line2, { sessionId: outcome.sessionId }).catch(() => {}); }
        }
      });
      child.stderr.on('data', (chunk) => { stderr = (stderr + chunk).slice(-2000); });
      child.on('error', (error) => { outcome.error = error.code === 'ENOENT' ? 'O Docker não está instalado neste servidor.' : error.message; });
      child.on('close', (code) => {
        clearTimeout(limit);
        clearInterval(sampler);
        running.delete(job.taskId);
        if (me.stopped) Object.assign(outcome, { stopped: true, error: '' });
        else if (code && !outcome.error) outcome.error = stderr.trim().split('\n').slice(-2).join(' ').slice(0, 400) || `O contentor saiu com o código ${code}.`;
        resolve(outcome);
      });
    });
  }

  async function finish(job, outcome) {
    const left = (pending.get(job.taskId) || 1) - 1;
    if (left > 0) pending.set(job.taskId, left); else { pending.delete(job.taskId); stopped.delete(job.taskId); }
    await onEnd(job, outcome).catch(() => {});
    return outcome;
  }

  /** «Parar»: the task's container, or its place in the queue. The clone and the conversation stay. */
  async function stop(taskId) {
    if (!pending.has(taskId)) return false;
    stopped.add(taskId);
    const entry = running.get(taskId);
    if (!entry) return true;
    entry.stopped = true;
    await exec('docker', ['kill', entry.name]).catch(() => {});
    return true;
  }

  /** concluir_tarefa named this branch: what Claude left uncommitted is committed, then pushed. */
  async function push(taskId, branch) {
    const work = path.join(taskDir(taskId), 'work');
    if (!(await fs.stat(path.join(work, '.git')).then(() => true, () => false))) return false;
    if ((await git(work, ['status', '--porcelain'])).trim()) {
      await git(work, ['add', '-A']);
      await git(work, ['commit', '--quiet', '-m', 'Claude: trabalho por gravar no fim da sessão']);
    }
    await git(work, ['push', '--quiet', '--force-with-lease', 'origin', `HEAD:refs/heads/${branch}`], { auth: true });
    // After the push, never before: the lease has to compare with what this copy knew. The container cannot reach the repository: what is new there is brought to this copy, for the next look at origin/….
    await git(work, ['fetch', '--quiet', 'origin'], { auth: true }).catch(() => {});
    return true;
  }

  const hasClone = (taskId) => fs.stat(path.join(taskDir(taskId), 'work', '.git')).then(() => true, () => false);

  return { configure, configured, status, enqueue, stop, push, hasClone, ensureImage };
}

module.exports = { createRunner, progressOf, memMb, run, FILE_NAME, IMAGE, LIMITS };
