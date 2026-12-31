/**
 * A Change («Alteração»): what an AI produced for one task, on a branch of its own —
 * `yourlab/t-<task>` — never on the main branch. A person reviews it and merges it, asks for
 * another round on the same branch, or rejects it (plan I5; bea ch3 p.41: small increments
 * through a pipeline that runs the checks).
 *
 * With a working copy on the server, each open Change gets its own `git worktree` under
 * `<data>/changes/`, so two Changes never share a checkout and the main clone stays on the
 * main branch. Without one, the git provider's API does the same on the remote. When the
 * provider is configured, a pull/merge request is opened too, so the client's CI runs on it.
 *
 * The record lives on the task (`task.change`); the branch, commits and PR live in git.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const gitLocal = require('./git-local');

const FALLBACK_IDENTITY = ['-c', 'user.name=YourLab Platform', '-c', 'user.email=platform@yourlabpt.com'];

// Unlike git-local's run, output is kept byte for byte: file contents are compared and shown.
function git(root, args, { timeout = 60000 } = {}) {
  return new Promise((resolve) => {
    execFile('git', args, { cwd: root, timeout, maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, code: error ? error.code ?? -1 : 0, out: String(stdout || ''), err: String(stderr || error?.message || '').trim() });
    });
  });
}

async function identity(root) {
  return (await git(root, ['config', 'user.email'])).out.trim() ? [] : FALLBACK_IDENTITY;
}

/** The branch a task's Change lives on. */
function branchFor(taskId) {
  const short = String(taskId || '').replace(/^witem_/, '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 12) || 'tarefa';
  return `yourlab/t-${short}`;
}

/** Where a Change's worktree is kept: one folder per repository and branch. */
function worktreeFor(dataDir, repository, branch) {
  const repo = String(repository?.fullName || repository?.name || 'repo').replace(/[^a-zA-Z0-9]+/g, '-');
  return path.join(dataDir, 'changes', `${repo}--${branch.replace(/[^a-zA-Z0-9]+/g, '-')}`);
}

function localRoot(repository) {
  return repository?.localPath && gitLocal.isRepo(repository.localPath) ? repository.localPath : '';
}

async function hasRemote(root) {
  return Boolean((await git(root, ['remote'])).out.trim());
}

/** A merge that did not happen, with a `kind` the review turns into a way out (lib/change-blocks.js). */
const stop = (kind, message, more = {}) => Object.assign(new Error(message), { kind, ...more });

/** What git or the provider refused, in one word. The order matters: «was modified, review and try again» is no review rule, and a protected branch also says 403. */
function kindOf(message) {
  const m = String(message || '');
  if (/modified\. (review|try)|was modified|fetch first|non-fast-forward|cannot lock ref/i.test(m)) return 'mudou';
  if (/out of date|not up.to.date|behind the base/i.test(m)) return 'atrasado';
  if (/protected branch|GH006|review|status check|required|approv/i.test(m)) return 'protegido';
  if (/conflict|not mergeable|cannot be merged/i.test(m)) return 'conflito';
  if (/\b(401|403|404)\b|denied|authentication|could not read|permission/i.test(m)) return 'acesso';
  if (/rede|respondeu a tempo|resolve host|unable to access|timed out|connection/i.test(m)) return 'rede';
  return 'outro';
}

const exists = async (root, ref) => (await git(root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])).ok;
const within = async (root, a, b) => (await git(root, ['merge-base', '--is-ancestor', a, b])).ok;

/**
 * Where the main branch really is. A server's copy falls behind, or keeps commits it could not
 * send: comparing or merging against it shows (or loses) other people's work.
 */
async function baseRef(root, base, { fetch = false } = {}) {
  if (!(await hasRemote(root))) return base;
  if (fetch) await git(root, ['fetch', '--quiet', 'origin', base]);
  const remote = `origin/${base}`;
  if (!(await exists(root, remote))) return base;
  return (await exists(root, base)) && await within(root, remote, base) ? base : remote;
}

/** The Change's branch: ours, or the remote's when someone else pushed it or our copy lost it. */
async function headRef(root, change, { fetch = false } = {}) {
  const remote = `origin/${change.branch}`;
  if (!(await hasRemote(root))) return change.branch;
  const here = !change.adopted && await exists(root, `refs/heads/${change.branch}`);
  if (here) return change.branch;
  if (fetch) await git(root, ['fetch', '--quiet', 'origin', change.branch]);
  return remote;
}

/** Work on a commit without touching the server's copy: a worktree of its own, gone at the end. */
async function inWorktree(dataDir, root, ref, fn) {
  const dir = path.join(dataDir, 'changes', `tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  await git(root, ['worktree', 'prune']);
  const added = await git(root, ['worktree', 'add', '--quiet', '--detach', dir, ref]);
  if (!added.ok) throw stop('outro', `Não foi possível abrir ${ref}: ${added.err.split('\n')[0]}`);
  try { return await fn(dir); } finally {
    await git(root, ['worktree', 'remove', '--force', dir]);
    fs.rmSync(dir, { recursive: true, force: true });
    await git(root, ['worktree', 'prune']);
  }
}
const namesOf = (result) => [...new Set(result.out.split('\n').map((x) => x.trim()).filter(Boolean))];
const unmerged = async (dir) => namesOf(await git(dir, ['-c', 'core.quotepath=off', 'diff', '--name-only', '--diff-filter=U']));

/** The provider client, or null when none is configured (a local-only repository still works). */
async function clientOf(remoteClient) {
  try { return remoteClient ? await remoteClient() : null; } catch { return null; }
}

/**
 * Writes `files` to the task's Change: opens the branch the first time, adds a commit on the
 * next rounds. Returns the fields to keep on `task.change`.
 */
async function write({ dataDir, repository, task, files, message, remoteClient, previous = null }) {
  const branch = previous?.branch || branchFor(task.id);
  const base = previous?.base || repository.defaultBranch || 'main';
  const root = localRoot(repository);
  let headSha = '';
  let baseSha = previous?.baseSha || '';
  let source = 'remote';

  if (root) {
    source = 'local';
    const pulled = await gitLocal.pull(root);
    if (!pulled.ok) throw new Error(`O repositório local não está actualizado: ${pulled.message}.`);
    const dir = worktreeFor(dataDir, repository, branch);
    if (!fs.existsSync(path.join(dir, '.git'))) {
      fs.mkdirSync(path.dirname(dir), { recursive: true });
      await git(root, ['worktree', 'prune']);
      // A later round on a server that lost its worktree (a new clone, a cleaned disk) starts from
      // the branch as it was pushed — never again from the base, which would drop earlier rounds.
      if (previous && await hasRemote(root)) await git(root, ['fetch', '--quiet', 'origin', branch]);
      const local = (await git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`])).ok;
      const remote = !local && (await git(root, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`])).ok;
      const added = await git(root, local ? ['worktree', 'add', dir, branch]
        : remote ? ['worktree', 'add', '-b', branch, dir, `origin/${branch}`]
          : ['worktree', 'add', '-b', branch, dir, base]);
      if (!added.ok) throw new Error(`Não foi possível abrir o ramo ${branch}: ${added.err.split('\n')[0]}`);
    }
    if (!baseSha) baseSha = (await git(root, ['rev-parse', base])).out.trim();
    for (const file of files) {
      const full = path.resolve(dir, file.path);
      if (!full.startsWith(path.resolve(dir) + path.sep)) throw new Error(`Caminho fora do repositório: ${file.path}`);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, file.content);
    }
    await git(dir, ['add', '--', ...files.map((file) => file.path)]);
    if (!(await git(dir, ['diff', '--cached', '--quiet'])).ok) {
      const commit = await git(dir, [...await identity(dir), 'commit', '--quiet', '-m', message]);
      if (!commit.ok) throw new Error(`O commit falhou: ${commit.err.split('\n')[0]}`);
    }
    headSha = (await git(dir, ['rev-parse', 'HEAD'])).out.trim();
    if (await hasRemote(root)) {
      const push = await git(dir, ['push', '--quiet', '-u', 'origin', branch]);
      if (!push.ok) throw new Error(`O envio do ramo ${branch} falhou: ${push.err.split('\n')[0]}`);
    }
  } else {
    const client = await clientOf(remoteClient);
    if (!client) throw new Error('Sem cópia local nem fornecedor Git configurado: não há onde abrir a alteração.');
    if (!previous) {
      try { await client.createBranch(repository.owner, repository.name, branch, base); } catch (error) {
        if (!/exist|422|400/i.test(error.message)) throw error;
      }
    }
    for (const file of files) {
      await client.writeFile(repository.owner, repository.name, file.path, file.content, { branch, message: `${message}: ${file.path}` });
    }
    headSha = (await client.branchSha?.(repository.owner, repository.name, branch).catch(() => '')) || '';
  }

  // A pull/merge request lets the client's CI run on it; without a provider, the branch is enough.
  let pr = previous?.pr || null;
  if (!pr && repository.owner && repository.name) {
    const client = await clientOf(remoteClient);
    if (client) {
      pr = await client.createChangeRequest(repository.owner, repository.name, {
        title: `${task.title}`.slice(0, 120),
        body: `Alteração proposta pela IA para a tarefa «${task.title}». Revista e juntada na plataforma YourLab.`,
        head: branch,
        base,
      }).catch(() => null);
    }
  }

  const paths = [...new Set([...(previous?.paths || []), ...files.map((file) => file.path)])];
  return { branch, base, baseSha, headSha, source, pr, paths };
}

/** A Change on a branch someone else pushed (Claude Code working in the repository). */
async function adopt({ repository, task, branch, remoteClient }) {
  const base = repository.defaultBranch || 'main';
  const root = localRoot(repository);
  if (root) {
    if (await hasRemote(root)) await git(root, ['fetch', '--quiet', 'origin', branch]);
    const head = (await hasRemote(root)) ? `origin/${branch}` : branch;
    const headSha = (await git(root, ['rev-parse', '--verify', head])).out.trim();
    if (!headSha) throw new Error(`O ramo ${branch} não existe no repositório.`);
    const baseSha = (await git(root, ['merge-base', await baseRef(root, base, { fetch: true }), head])).out.trim();
    const names = (await git(root, ['diff', '--name-only', baseSha, headSha])).out.split('\n').filter(Boolean);
    return { branch, base, baseSha, headSha, source: 'local', pr: null, paths: names, adopted: true };
  }
  const client = await clientOf(remoteClient);
  if (!client) throw new Error('Sem cópia local nem fornecedor Git configurado.');
  const names = await client.compareFiles(repository.owner, repository.name, base, branch);
  if (!names.length) throw new Error(`O ramo ${branch} não muda nada em relação a ${base}.`);
  const pr = await client.createChangeRequest(repository.owner, repository.name, { title: task.title.slice(0, 120), body: '', head: branch, base }).catch(() => null);
  const headSha = (await client.branchSha?.(repository.owner, repository.name, branch).catch(() => '')) || '';
  return { branch, base, baseSha: '', headSha, source: 'remote', pr, paths: names, adopted: true };
}

/** Every file the Change touches, as it was on the base and as it is on the branch. */
async function files({ dataDir, repository, change, remoteClient }) {
  const root = localRoot(repository);
  if (root) {
    const head = await headRef(root, change, { fetch: true });
    const base = (await git(root, ['merge-base', await baseRef(root, change.base, { fetch: true }), head])).out.trim() || change.baseSha;
    const names = (await git(root, ['diff', '--name-only', base, head])).out.split('\n').filter(Boolean);
    const show = async (ref, file) => { const result = await git(root, ['show', `${ref}:${file}`]); return result.ok ? result.out : ''; };
    return Promise.all(names.map(async (file) => ({ path: file, before: await show(base, file), after: await show(head, file) })));
  }
  const client = await clientOf(remoteClient);
  if (!client) return [];
  const names = await client.compareFiles(repository.owner, repository.name, change.base, change.branch).catch(() => change.paths || []);
  return Promise.all(names.map(async (file) => ({
    path: file,
    before: (await client.readFile(repository.owner, repository.name, file, change.base)) || '',
    after: (await client.readFile(repository.owner, repository.name, file, change.branch)) || '',
  })));
}

/** What a Change holds right now, in a few letters: whoever saw another content did not see this one. */
function versionOf(changed) {
  const hash = crypto.createHash('sha256');
  for (const file of [...changed].sort((a, b) => (a.path < b.path ? -1 : 1))) hash.update(JSON.stringify([file.path, file.before, file.after]));
  return hash.digest('hex').slice(0, 20);
}

/** The rounds of a Change so far, with this one: { round, sha, at, asked }. */
function withRound(previous, { round, sha, at }) {
  return [...(previous?.rounds || []).filter((entry) => entry.round !== round), ...(sha ? [{ round, sha, at, asked: previous?.request || '' }] : [])];
}

/** What changed between two commits of the same Change: every file, before and after. */
async function between({ repository, change, from, to, remoteClient }) {
  const root = localRoot(repository);
  if (root) {
    const has = async (sha) => (await git(root, ['cat-file', '-e', `${sha}^{commit}`])).ok;
    if (await hasRemote(root) && !(await has(from) && await has(to))) await git(root, ['fetch', '--quiet', 'origin', change.branch, from, to]);
    if (!(await has(from)) || !(await has(to))) throw new Error('Uma destas rondas já não está no repositório: o ramo foi reescrito ou apagado.');
    const names = (await git(root, ['diff', '--name-only', from, to])).out.split('\n').filter(Boolean);
    const show = async (ref, file) => { const result = await git(root, ['show', `${ref}:${file}`]); return result.ok ? result.out : ''; };
    return Promise.all(names.map(async (file) => ({ path: file, before: await show(from, file), after: await show(to, file) })));
  }
  const client = await clientOf(remoteClient);
  if (!client) throw new Error('Sem cópia local nem fornecedor Git configurado.');
  const names = await client.compareFiles(repository.owner, repository.name, from, to);
  return Promise.all(names.map(async (file) => ({ path: file, before: (await client.readFile(repository.owner, repository.name, file, from)) || '', after: (await client.readFile(repository.owner, repository.name, file, to)) || '' })));
}

/** The client's CI on the Change: none (no provider or no checks), pending, success or failure. */
async function ci({ repository, change, remoteClient }) {
  if (!change.pr) return { state: 'none', url: '' };
  const client = await clientOf(remoteClient);
  if (!client?.ciStatus) return { state: 'none', url: '' };
  return client.ciStatus(repository.owner, repository.name, change.headSha || change.branch).catch(() => ({ state: 'none', url: '' }));
}

/**
 * Removes the Change's worktree and branch. `keepRemote`: a branch someone else pushed (an
 * adopted Change) is theirs — rejecting it closes the review here, never deletes their work.
 */
async function cleanup({ dataDir, repository, change, remoteClient, keepRemote = false }) {
  const root = localRoot(repository);
  if (root) {
    const dir = worktreeFor(dataDir, repository, change.branch);
    if (fs.existsSync(dir)) await git(root, ['worktree', 'remove', '--force', dir]);
    await git(root, ['worktree', 'prune']);
    if (!change.adopted) await git(root, ['branch', '-D', change.branch]);
    if (!keepRemote && await hasRemote(root)) await git(root, ['push', '--quiet', 'origin', '--delete', change.branch]);
    return;
  }
  if (keepRemote) return;
  const client = await clientOf(remoteClient);
  await client?.deleteBranch?.(repository.owner, repository.name, change.branch).catch(() => null);
}

/**
 * Whether the Change still fits the main branch, asked before a person tries to merge it:
 * { conflict: 'yes' | 'no' | 'unknown', files, merged }. `merged`: it is already in the main
 * branch (someone merged it on the provider), so there is only a task to close here.
 */
async function situation({ repository, change, remoteClient }) {
  const root = localRoot(repository);
  let conflict = 'unknown';
  let names = [];
  let merged = false;
  if (root) {
    const base = await baseRef(root, change.base);
    const head = await headRef(root, change);
    const sha = (await git(root, ['rev-parse', '--verify', '--quiet', head])).out.trim();
    // A branch with nothing of its own is also «inside» the main one: that is not a merge.
    merged = Boolean(sha && change.baseSha && sha !== change.baseSha && await within(root, head, base));
    // git 2.38 or newer; an older one leaves it unknown and the merge itself finds out.
    const tried = await git(root, ['-c', 'core.quotepath=off', 'merge-tree', '--write-tree', '--name-only', '--no-messages', base, head]);
    if (tried.ok) conflict = 'no';
    else if (tried.code === 1 && /^[0-9a-f]{40,64}\n/.test(tried.out)) { conflict = 'yes'; names = namesOf({ out: tried.out.split('\n').slice(1).join('\n') }); }
  }
  if (change.pr && !merged) {
    const client = await clientOf(remoteClient);
    const seen = await client?.changeRequest?.(repository.owner, repository.name, change.pr.number).catch(() => null);
    if (seen?.state === 'merged') merged = true;
    if (conflict === 'unknown' && typeof seen?.mergeable === 'boolean') conflict = seen.mergeable ? 'no' : 'yes';
  }
  return merged ? { conflict: 'no', files: [], merged } : { conflict, files: names, merged };
}

/** The server's copy, brought to where the main branch now is. What it could not do comes back in words. */
async function catchUp(root) {
  const pulled = await gitLocal.pull(root);
  if (pulled.ok) return '';
  // Commits that never left this copy go on top; if they clash, everything stays as it was.
  // One already half done is somebody's: not ours to finish or to undo.
  const half = (await git(root, ['rev-parse', '--git-path', 'rebase-merge'])).out.trim();
  if (fs.existsSync(path.resolve(root, half))) return `Juntada, mas a cópia do servidor tem um rebase a meio: ${pulled.message}.`;
  const rebased = await git(root, [...await identity(root), 'pull', '--rebase', '--quiet']);
  if (rebased.ok) return '';
  await git(root, ['rebase', '--abort']);
  return `Juntada, mas a cópia do servidor não ficou em dia: ${pulled.message}.`;
}

/** With git, away from the server's copy: a copy with loose files, or behind, never stops a merge. */
async function mergeWithGit({ dataDir, root, change, message }) {
  const remote = await hasRemote(root);
  for (let attempt = 1; ; attempt += 1) {
    const base = await baseRef(root, change.base, { fetch: true });
    const head = await headRef(root, change, { fetch: true });
    try {
      const sha = await inWorktree(dataDir, root, base, async (dir) => {
        const merged = await git(dir, [...await identity(root), 'merge', '--no-ff', '-m', message, head]);
        if (!merged.ok) {
          const names = await unmerged(dir);
          if (names.length) throw stop('conflito', `O ramo ${change.branch} não junta sem conflitos com ${change.base}.`, { files: names });
          throw stop('outro', `O git não juntou: ${merged.err.split('\n')[0]}`);
        }
        const now = (await git(dir, ['rev-parse', 'HEAD'])).out.trim();
        if (remote) {
          const push = await git(dir, ['push', '--quiet', 'origin', `HEAD:refs/heads/${change.base}`]);
          if (!push.ok) throw stop(/\[rejected\]/.test(push.err) ? 'mudou' : kindOf(push.err), `O repositório não aceitou: ${push.err.split('\n').find((line) => /error|fatal|remote:/i.test(line)) || push.err.split('\n')[0]}`);
        }
        return now;
      });
      if (remote) return { sha, aviso: await catchUp(root) };
      const onBase = (await git(root, ['symbolic-ref', '--short', 'HEAD'])).out.trim() === change.base;
      const moved = await git(root, onBase ? ['merge', '--ff-only', '--quiet', sha] : ['update-ref', `refs/heads/${change.base}`, sha]);
      if (!moved.ok) throw stop('outro', `A cópia do servidor tem ficheiros por guardar que esta mudança também muda: ${moved.err.split('\n')[0]}`);
      return { sha, aviso: '' };
    } catch (error) {
      // The main branch moved while we merged: once more, on top of what is there now.
      if (error.kind !== 'mudou' || attempt > 2) throw error;
    }
  }
}

/** Through the pull/merge request: the provider keeps the record and runs its own rules. */
async function mergeWithProvider({ client, repository, change, pr, message }) {
  const methods = ['merge', 'squash', 'rebase'];
  for (let attempt = 0, tries = 0; ; tries += 1) {
    try { return await client.mergeChangeRequest(repository.owner, repository.name, pr.number, { message, method: methods[attempt] }); } catch (error) {
      // «Merge commits are not allowed on this repository»: the next way it may allow.
      if (/not allowed on this repository/i.test(error.message) && attempt < methods.length - 1) { attempt += 1; continue; }
      const kind = kindOf(error.message);
      if (kind === 'mudou' && tries < 2) { await new Promise((ok) => setTimeout(ok, 1200)); continue; }
      if (kind === 'atrasado' && client.updateChangeRequest) {
        await client.updateChangeRequest(repository.owner, repository.name, pr.number).catch(() => { throw stop('conflito', `O ramo ${change.branch} está atrás de ${change.base}, e não se actualiza sozinho.`); });
        throw stop('actualizado', `O ramo estava atrás de ${change.base}. A plataforma pô-lo em dia, e o repositório está a repetir as suas verificações.`);
      }
      throw stop(kind, error.message);
    }
  }
}

/**
 * Merges the Change into its base, then the branch goes. A refusal is an error with a `kind`,
 * and leaves both branches as they were.
 */
async function merge({ dataDir, repository, change, message, remoteClient }) {
  const root = localRoot(repository);
  const client = await clientOf(remoteClient);
  let pr = client ? change.pr : null;
  if (pr) {
    const seen = await client.changeRequest?.(repository.owner, repository.name, pr.number).catch(() => null);
    if (seen?.state === 'merged') {
      const aviso = root ? await catchUp(root) : '';
      await cleanup({ dataDir, repository, change, remoteClient });
      return { sha: seen.sha || '', aviso };
    }
    // Closed by someone on the provider: the work is still on its branch.
    if (seen?.state === 'closed') pr = null;
  }
  if (!pr && !root) {
    if (!client) throw stop('acesso', 'A plataforma não tem acesso a este repositório: não há como juntar.');
    pr = await client.createChangeRequest(repository.owner, repository.name, { title: message.slice(0, 120), body: '', head: change.branch, base: change.base }).catch((error) => { throw stop(kindOf(error.message), error.message); });
  }
  let sha = '';
  let aviso = '';
  if (pr) {
    const done = await mergeWithProvider({ client, repository, change, pr, message });
    if (root) aviso = await catchUp(root);
    sha = root ? (await git(root, ['rev-parse', 'HEAD'])).out.trim() : String(done?.sha || '');
  } else ({ sha, aviso } = await mergeWithGit({ dataDir, root, change, message }));
  await cleanup({ dataDir, repository, change, remoteClient });
  return { sha, aviso };
}

/**
 * The main branch, brought into the Change's own (never the other way round). `resolve` settles
 * one conflicting file — `{ path, text }`, with git's marks in it — and returns the whole file.
 * Anything it cannot settle throws, and the branch stays as it was.
 */
async function bringUp({ dataDir, repository, change, resolve }) {
  const root = localRoot(repository);
  if (!root) throw stop('conflito', 'Sem cópia do repositório no servidor, os conflitos resolvem-se no ramo.');
  const remote = await hasRemote(root);
  const base = await baseRef(root, change.base, { fetch: true });
  const head = await headRef(root, change, { fetch: true });
  return inWorktree(dataDir, root, head, async (dir) => {
    const who = await identity(root);
    const merged = await git(dir, [...who, '-c', 'merge.conflictStyle=diff3', 'merge', '--no-ff', '-m', `Trazer ${change.base} para o ramo da tarefa`, base]);
    const names = merged.ok ? [] : await unmerged(dir);
    if (!merged.ok && !names.length) throw stop('outro', `O git não juntou: ${merged.err.split('\n')[0]}`);
    for (const name of names) {
      const full = path.join(dir, name);
      // Deleted on one side: whether it stays is not a matter of joining two texts.
      const both = (await git(dir, ['cat-file', '-e', `:2:${name}`])).ok && (await git(dir, ['cat-file', '-e', `:3:${name}`])).ok;
      if (!both || !fs.existsSync(full)) throw stop('conflito', `«${name}» foi apagado de um dos lados.`, { files: names });
      fs.writeFileSync(full, await resolve({ path: name, text: fs.readFileSync(full, 'utf8') }));
      await git(dir, ['add', '--', name]);
    }
    if (names.length) {
      const commit = await git(dir, [...who, 'commit', '--quiet', '--no-edit']);
      if (!commit.ok) throw stop('outro', `O commit falhou: ${commit.err.split('\n')[0]}`);
    }
    const sha = (await git(dir, ['rev-parse', 'HEAD'])).out.trim();
    if (remote) {
      const push = await git(dir, ['push', '--quiet', 'origin', `HEAD:refs/heads/${change.branch}`]);
      if (!push.ok) throw stop(kindOf(push.err), `O envio do ramo falhou: ${push.err.split('\n')[0]}`);
      await git(root, ['fetch', '--quiet', 'origin', change.branch]);
    }
    if (await exists(root, `refs/heads/${change.branch}`)) {
      const own = worktreeFor(dataDir, repository, change.branch);
      if (fs.existsSync(path.join(own, '.git'))) await git(own, ['merge', '--ff-only', '--quiet', sha]);
      else await git(root, ['update-ref', `refs/heads/${change.branch}`, sha]);
    }
    return { sha, files: names };
  });
}

/** Rejects the Change: the PR is closed, the branch and its worktree go. */
async function discard({ dataDir, repository, change, remoteClient }) {
  if (change.pr) {
    const client = await clientOf(remoteClient);
    await client?.closeChangeRequest?.(repository.owner, repository.name, change.pr.number).catch(() => null);
  }
  await cleanup({ dataDir, repository, change, remoteClient, keepRemote: Boolean(change.adopted) });
}

/** One file of a branch, byte by byte (a picture is not text); null when it is not there. */
async function bytesAt({ repository, ref, file, remoteClient }) {
  const root = localRoot(repository);
  if (root) {
    for (const at of [`origin/${ref}`, ref]) {
      const got = await new Promise((resolve) => { execFile('git', ['show', `${at}:${file}`], { cwd: root, encoding: 'buffer', timeout: 20000, maxBuffer: 16 * 1024 * 1024 }, (error, stdout) => resolve(error ? null : stdout)); });
      if (got) return got;
    }
    return null;
  }
  const client = await clientOf(remoteClient);
  return client ? client.readBytes(repository.owner, repository.name, file, ref) : null;
}

/**
 * The files of one commit never change: each is asked of the provider once, and kept while there is room. For whoever
 * shows an application, that asks for the same thirty files every time a screen is opened. `sha`: a commit, never a branch.
 */
const MAX_GUARDADO = 96 * 1024 * 1024;
const guardados = new Map(); // key → Promise of the bytes; the oldest used leaves first
let ocupado = 0;
function doCommit({ repository, sha, file, remoteClient }) {
  const k = `${repository.owner}/${repository.name}@${sha}:${file}`;
  const ja = guardados.get(k);
  if (ja) { guardados.delete(k); guardados.set(k, ja); return ja.vem; }
  const x = { n: 0, vem: null };
  x.vem = bytesAt({ repository, ref: sha, file, remoteClient }).then((b) => {
    x.n = (b?.length || 0) + 200; ocupado += x.n;
    for (const [k1, y] of guardados) { if (ocupado <= MAX_GUARDADO) break; if (y.n && y !== x) { guardados.delete(k1); ocupado -= y.n; } }
    return b;
  }, (e) => { guardados.delete(k); throw e; });
  guardados.set(k, x);
  return x.vem;
}
const nomesGuardados = new Map();
function nomesDoCommit({ repository, sha, remoteClient }) {
  const k = `${repository.owner}/${repository.name}@${sha}`;
  if (!nomesGuardados.has(k)) {
    if (nomesGuardados.size > 12) nomesGuardados.delete(nomesGuardados.keys().next().value);
    nomesGuardados.set(k, nomesAt({ repository, ref: sha, remoteClient }).then((l) => new Set(l)).catch((e) => { nomesGuardados.delete(k); throw e; }));
  }
  return nomesGuardados.get(k);
}
/** The commit the project is at now, or ''. A working copy is asked after its remote. */
async function headAt({ repository, remoteClient }) {
  const base = repository.defaultBranch || 'main';
  const root = localRoot(repository);
  if (root) { const ref = await baseRef(root, base, { fetch: true }); const r = await git(root, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]); return (r.ok ? r.out : (await git(root, ['rev-parse', 'HEAD'])).out).trim(); }
  const client = await clientOf(remoteClient);
  return client?.branchSha ? client.branchSha(repository.owner, repository.name, base) : '';
}
/** The files under a folder and the mark of what each one says: a file with the same mark did not change. */
async function marcasAt({ repository, prefix, remoteClient }) {
  const base = repository.defaultBranch || 'main';
  const root = localRoot(repository);
  if (root) {
    const r = await git(root, ['-c', 'core.quotepath=off', 'ls-tree', '-r', await baseRef(root, base), '--', prefix]);
    return new Map(r.ok ? r.out.split('\n').filter(Boolean).map((l) => { const [a, p] = l.split('\t'); return [p, a.split(' ')[2]]; }) : []);
  }
  const client = await clientOf(remoteClient);
  return client?.treeMarks ? client.treeMarks(repository.owner, repository.name, prefix, base) : new Map();
}

/** Every file of a branch, by name. */
async function nomesAt({ repository, ref, remoteClient }) {
  const root = localRoot(repository);
  if (root) {
    for (const at of [`origin/${ref}`, ref]) {
      const got = await new Promise((resolve) => { execFile('git', ['ls-tree', '-r', '-z', '--name-only', at], { cwd: root, timeout: 20000, maxBuffer: 16 * 1024 * 1024 }, (error, stdout) => resolve(error ? null : String(stdout).split('\0').filter(Boolean))); });
      if (got) return got;
    }
    return [];
  }
  const client = await clientOf(remoteClient);
  return client ? client.listTree(repository.owner, repository.name, '', ref) : [];
}

/** A reader over the Change's branch: the worktree when local, the provider at the branch otherwise. */
async function readerFor({ dataDir, repository, change, remoteClient, createLocalReader, createRemoteReader }) {
  const root = localRoot(repository);
  if (root) {
    const dir = worktreeFor(dataDir, repository, change.branch);
    return createLocalReader(fs.existsSync(dir) ? dir : root);
  }
  const client = await clientOf(remoteClient);
  return createRemoteReader(client, repository, change.branch);
}

module.exports = { versionOf, withRound, between, branchFor, worktreeFor, write, adopt, files, ci, situation, merge, bringUp, kindOf, discard, readerFor, bytesAt, nomesAt, doCommit, nomesDoCommit, headAt, marcasAt };
