/**
 * Every revision of one artefact, from git: the working copy when there is one, the Git
 * host otherwise. Git is the record — the platform keeps no copy of its own. An approved
 * version (yourlab/versions.md) is one of these revisions, marked.
 */
const gitLocal = require('./git-local');
const workspaceSync = require('./workspace-sync');

function useLocal(repository) {
  return workspaceSync.localPathUsable(repository) && gitLocal.isRepo(repository.localPath);
}

/** Newest first: { sha, author, committedAt, message }. */
async function history(repository, filePath, { remoteClient, limit = 50 } = {}) {
  if (useLocal(repository)) return gitLocal.log(repository.localPath, filePath, limit);
  if (typeof remoteClient !== 'function') return [];
  const client = await remoteClient();
  const commits = await client.listCommits(repository.owner, repository.name, { branch: repository.defaultBranch, limit, path: filePath });
  return commits.map(({ sha, author, committedAt, message }) => ({ sha, author, committedAt, message }));
}

/** The file as it was in commit `sha`. */
async function versionAt(repository, filePath, sha, { remoteClient } = {}) {
  if (!/^[0-9a-f]{7,40}$/i.test(String(sha || ''))) throw new Error('Versão desconhecida.');
  if (useLocal(repository)) return gitLocal.show(repository.localPath, sha, filePath);
  if (typeof remoteClient !== 'function') return '';
  const client = await remoteClient();
  return (await client.readFile(repository.owner, repository.name, filePath, sha)) || '';
}

module.exports = { history, versionAt };
