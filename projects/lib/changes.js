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
const { execFile } = require('child_process');
const gitLocal = require('./git-local');

const FALLBACK_IDENTITY = ['-c', 'user.name=YourLab Platform', '-c', 'user.email=platform@yourlabpt.com'];

// Unlike git-local's run, output is kept byte for byte: file contents are compared and shown.
function git(root, args, { timeout = 60000 } = {}) {
  return new Promise((resolve) => {
    execFile('git', args, { cwd: root, timeout, maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, out: String(stdout || ''), err: String(stderr || error?.message || '').trim() });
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
    const baseSha = (await git(root, ['merge-base', base, head])).out.trim();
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
    const head = change.adopted ? ((await hasRemote(root)) ? `origin/${change.branch}` : change.branch) : change.branch;
    if (change.adopted && await hasRemote(root)) await git(root, ['fetch', '--quiet', 'origin', change.branch]);
    const base = (await git(root, ['merge-base', change.base, head])).out.trim() || change.baseSha;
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
 * Merges the Change into its base: through the PR when there is one (the provider keeps the
 * record and runs its rules), else with git on the working copy. Then the branch goes.
 */
async function merge({ dataDir, repository, change, message, remoteClient }) {
  const root = localRoot(repository);
  if (change.pr) {
    const client = await clientOf(remoteClient);
    if (!client) throw new Error('O fornecedor Git não está configurado: não é possível juntar o PR.');
    await client.mergeChangeRequest(repository.owner, repository.name, change.pr.number, { message });
    if (root) await gitLocal.pull(root);
  } else if (root) {
    const pulled = await gitLocal.pull(root);
    if (!pulled.ok) throw new Error(`O repositório local não está actualizado: ${pulled.message}.`);
    const head = change.adopted && await hasRemote(root) ? `origin/${change.branch}` : change.branch;
    if (change.adopted && await hasRemote(root)) await git(root, ['fetch', '--quiet', 'origin', change.branch]);
    const merged = await git(root, [...await identity(root), 'merge', '--no-ff', '-m', message, head]);
    if (!merged.ok) {
      await git(root, ['merge', '--abort']);
      throw new Error(`O ramo ${change.branch} não junta sem conflitos com ${change.base}. Peça uma alteração para o pôr em dia.`);
    }
    if (await hasRemote(root)) {
      const push = await git(root, ['push', '--quiet']);
      if (!push.ok) throw new Error(`Juntado localmente, mas o envio falhou: ${push.err.split('\n')[0]}`);
    }
  } else {
    throw new Error('Sem cópia local nem PR: não há como juntar.');
  }
  const sha = root ? (await git(root, ['rev-parse', 'HEAD'])).out.trim() : '';
  await cleanup({ dataDir, repository, change, remoteClient });
  return { sha };
}

/** Rejects the Change: the PR is closed, the branch and its worktree go. */
async function discard({ dataDir, repository, change, remoteClient }) {
  if (change.pr) {
    const client = await clientOf(remoteClient);
    await client?.closeChangeRequest?.(repository.owner, repository.name, change.pr.number).catch(() => null);
  }
  await cleanup({ dataDir, repository, change, remoteClient, keepRemote: Boolean(change.adopted) });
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

module.exports = { withRound, between, branchFor, worktreeFor, write, adopt, files, ci, merge, discard, readerFor };
