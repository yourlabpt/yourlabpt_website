/**
 * Git on a project's working copy, the few commands the platform needs: know where the
 * clone stands, bring it up to date before touching it, and commit and push what was
 * written. Nothing here resolves a conflict or forces anything: when git says no, the
 * platform says so and stops.
 */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const FALLBACK_IDENTITY = ['-c', 'user.name=YourLab Platform', '-c', 'user.email=platform@yourlabpt.com'];

function run(root, args, { timeout = 60000 } = {}) {
  return new Promise((resolve) => {
    execFile('git', args, { cwd: root, timeout, maxBuffer: 4 * 1024 * 1024 }, (error, stdout, stderr) => {
      resolve({ ok: !error, out: String(stdout || '').trim(), err: String(stderr || error?.message || '').trim() });
    });
  });
}

function isRepo(root) {
  return Boolean(root) && fs.existsSync(path.join(root, '.git'));
}

async function identityArgs(root) {
  const email = await run(root, ['config', 'user.email']);
  return email.out ? [] : FALLBACK_IDENTITY;
}

/** Where the clone stands against its remote. Fetches first, so «behind» is true now. */
async function status(root) {
  if (!isRepo(root)) return null;
  const branch = (await run(root, ['rev-parse', '--abbrev-ref', 'HEAD'])).out || '';
  const remote = (await run(root, ['remote'])).out;
  const hasRemote = Boolean(remote);
  let fetched = false;
  let error = '';
  if (hasRemote) {
    const fetch = await run(root, ['fetch', '--quiet']);
    fetched = fetch.ok;
    if (!fetch.ok) error = fetch.err.split('\n')[0];
  }
  let ahead = 0;
  let behind = 0;
  if (hasRemote && fetched) {
    const counts = await run(root, ['rev-list', '--left-right', '--count', '@{upstream}...HEAD']);
    if (counts.ok) [behind, ahead] = counts.out.split(/\s+/).map(Number);
  }
  const dirty = (await run(root, ['status', '--porcelain'])).out.split('\n').filter(Boolean).map((line) => line.slice(3));
  return { branch, hasRemote, fetched, ahead, behind, dirty, error };
}

/** Brings the clone up to date, fast-forward only. Never merges, never rebases a dirty tree. */
async function pull(root) {
  if (!isRepo(root)) return { ok: true, message: 'Sem git nesta pasta.' };
  if (!(await run(root, ['remote'])).out) return { ok: true, message: 'Sem remoto.' };
  const result = await run(root, ['pull', '--ff-only', '--quiet']);
  if (result.ok) return { ok: true, message: 'Actualizado.' };
  const reason = /not possible to fast-forward|diverg/i.test(result.err) ? 'o ramo local divergiu do remoto'
    : /overwritten by merge|local changes/i.test(result.err) ? 'há alterações locais por guardar nos mesmos ficheiros'
      : /Could not resolve host|unable to access|Connection/i.test(result.err) ? 'sem ligação ao remoto'
        : result.err.split('\n')[0];
  return { ok: false, message: reason };
}

/**
 * Commits the given paths and pushes. A push refused because the remote moved is retried
 * once after a rebase of our commit; a second refusal stays local and is reported.
 */
async function commitAndPush(root, paths, message) {
  if (!isRepo(root)) return { committed: false, pushed: false, message: 'Sem git nesta pasta.' };
  const add = await run(root, ['add', '--', ...paths]);
  if (!add.ok) return { committed: false, pushed: false, message: add.err };
  const staged = await run(root, ['diff', '--cached', '--quiet']);
  if (staged.ok) return { committed: false, pushed: false, message: 'Nada mudou.' };
  const identity = await identityArgs(root);
  const commit = await run(root, [...identity, 'commit', '--quiet', '-m', message]);
  if (!commit.ok) return { committed: false, pushed: false, message: commit.err.split('\n')[0] };
  const sha = (await run(root, ['rev-parse', '--short', 'HEAD'])).out;
  if (!(await run(root, ['remote'])).out) return { committed: true, pushed: false, commit: sha, message: 'Commit feito; sem remoto para enviar.' };
  let push = await run(root, ['push', '--quiet']);
  if (!push.ok) {
    await run(root, [...identity, 'pull', '--rebase', '--quiet']);
    push = await run(root, ['push', '--quiet']);
  }
  return push.ok
    ? { committed: true, pushed: true, commit: sha, message: 'Commit feito e enviado.' }
    : { committed: true, pushed: false, commit: sha, message: `Commit feito; o envio falhou: ${push.err.split('\n')[0]}` };
}

/** Every path with changes not committed yet; a folder git does not know ends in «/». */
async function pendingPaths(root) {
  const { out } = await run(root, ['-c', 'core.quotePath=false', 'status', '--porcelain']);
  return String(out || '').split('\n').flatMap((linha) => linha.replace(/^\s*\S{1,2}\s+/, '').split(' -> ')).map((p) => p.replace(/^"|"$/g, '')).filter(Boolean);
}

/**
 * When a path last changed (seconds) and in which commit. Uncommitted or untracked
 * changes count as «now»: they are the newest thing there is.
 */
async function lastChange(root, relative, porCommitar = null) {
  if (!isRepo(root)) return { at: 0, commit: '' };
  // Asked about many paths, the caller reads what is pending once (pendingPaths) and passes it.
  const pending = porCommitar
    ? { out: porCommitar.some((p) => p === relative || p.startsWith(`${relative}/`) || (p.endsWith('/') && relative.startsWith(p))) }
    : await run(root, ['status', '--porcelain', '--', relative]);
  // One fixed «now» for every pending change, so two pending things are never a second apart.
  if (pending.out) return { at: Number.MAX_SAFE_INTEGER, commit: 'por commitar' };
  const result = await run(root, ['log', '-1', '--format=%ct %h', '--', relative]);
  const [at, commit] = result.out.split(' ');
  return { at: Number(at) || 0, commit: commit || '' };
}

/**
 * The clone's origin as a credential-free web address, and HEAD's full SHA — what an
 * Archify diagram pins its `sources` to. Null without git or without an origin.
 */
async function originAndHead(root) {
  if (!isRepo(root)) return null;
  const [origin, head] = await Promise.all([run(root, ['remote', 'get-url', 'origin']), run(root, ['rev-parse', 'HEAD'])]);
  if (!origin.ok || !/^[0-9a-f]{40}$/i.test(head.out)) return null;
  const raw = origin.out.trim();
  const ssh = raw.match(/^(?:ssh:\/\/)?git@([^:/]+)[:/](.+?)(?:\.git)?\/?$/);
  let url = '';
  let host = '';
  if (ssh) {
    host = ssh[1].toLowerCase();
    url = `https://${host}/${ssh[2]}`;
  } else {
    try {
      const parsed = new URL(raw);
      parsed.username = '';
      parsed.password = '';
      host = parsed.hostname.toLowerCase();
      url = `https://${host}${parsed.pathname.replace(/\.git$/, '').replace(/\/$/, '')}`;
    } catch {
      return null;
    }
  }
  const provider = { 'github.com': 'github', 'gitlab.com': 'gitlab', 'gitee.com': 'gitee' }[host] || '';
  return { url, revision: head.out.toLowerCase(), provider, linkMode: provider ? 'web' : 'local-only' };
}

/** The commits that touched one file, newest first (follows renames). */
async function log(root, relative, limit = 50) {
  if (!isRepo(root)) return [];
  const result = await run(root, ['log', '--follow', `-n${Math.min(200, Math.max(1, limit))}`, '--format=%H%x1f%an%x1f%aI%x1f%s', '--', relative]);
  if (!result.ok || !result.out) return [];
  return result.out.split('\n').map((line) => {
    const [sha, author, committedAt, message] = line.split('\x1f');
    return { sha, author, committedAt, message };
  }).filter((entry) => /^[0-9a-f]{40}$/.test(entry.sha));
}

/** One file as it was in one commit; '' when it did not exist there. */
async function show(root, sha, relative) {
  if (!isRepo(root) || !/^[0-9a-f]{7,40}$/i.test(String(sha))) return '';
  const result = await run(root, ['show', `${sha}:${relative}`]);
  return result.ok ? result.out : '';
}

/**
 * The last commits with the files each touched, newest first; what is not committed yet comes
 * first of all, as `now`. A deleted or renamed file is named by where it was too.
 */
async function recentChanges(root, limit = 12) {
  if (!isRepo(root)) return [];
  const out = [];
  const pending = await run(root, ['-c', 'core.quotePath=false', 'status', '--porcelain', '--untracked-files=all']);
  // `run` trims the first line's leading space, so the two status letters may be one.
  const files = pending.out.split('\n').map((line) => line.replace(/^\s*\S{1,2}\s+/, '')).filter(Boolean).flatMap((entry) => entry.split(' -> '));
  if (files.length) out.push({ id: 'now', at: '', title: 'Ainda por gravar no Git', files });
  const result = await run(root, ['-c', 'core.quotePath=false', 'log', `-n${Math.min(50, Math.max(1, limit))}`, '--no-merges', '--name-status', '--format=%x1e%h%x1f%cI%x1f%s']);
  if (!result.ok) return out;
  for (const entry of result.out.split('\x1e').filter((part) => part.trim())) {
    const [head, ...lines] = entry.split('\n');
    const [id, at, title] = head.split('\x1f');
    out.push({ id, at, title, files: [...new Set(lines.filter(Boolean).flatMap((line) => line.split('\t').slice(1)))] });
  }
  return out;
}

module.exports = { isRepo, recentChanges, status, pull, commitAndPush, pendingPaths, lastChange, originAndHead, log, show };
