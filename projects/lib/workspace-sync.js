/**
 * Reading a project's yourlab/ folder and OpenSpec specs out of its repository.
 *
 * Two readers with one shape. The server's working copy on disk, when the project has
 * one — fast, exact, and it works with no git provider connected. Otherwise the git
 * provider's API, at the default branch. Both return plain text; workspace-format turns
 * it into the snapshot. Nothing here writes.
 */
const fs = require('fs');
const path = require('path');
const format = require('./workspace-format');

// A repository with more than this under yourlab/ is not being used as the guide says.
const MAX_FILES = 400;
const MAX_SESSIONS = 100;
const READ_PARALLEL = 6;
const SKIP_DIRS = new Set(['node_modules', 'vendor', 'dist', 'build', 'out', 'target', '__pycache__', 'coverage']);

function createLocalReader(root) {
  const base = path.resolve(root);

  /** Refuses anything that would step outside the working copy. */
  const inside = (relative) => {
    const full = path.resolve(base, relative);
    if (full !== base && !full.startsWith(base + path.sep)) throw new Error('Caminho fora do repositório.');
    return full;
  };

  return {
    kind: 'local',
    ref: '',
    async listTree(prefix, { limit = MAX_FILES } = {}) {
      const out = [];
      const walk = async (dir) => {
        let entries;
        try {
          entries = await fs.promises.readdir(dir, { withFileTypes: true });
        } catch {
          return;
        }
        entries.sort((a, b) => (a.name < b.name ? -1 : 1));
        for (const entry of entries) {
          if (out.length >= limit) return;
          // Dotfiles, dependencies and build output are never the project's own files.
          if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) await walk(full);
          else if (entry.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
        }
      };
      await walk(inside(prefix));
      return out;
    },
    async readFile(relative) {
      try {
        return await fs.promises.readFile(inside(relative), 'utf8');
      } catch {
        return '';
      }
    },
    async removeFile(relative) { await fs.promises.rm(inside(relative), { force: true }); },
    async writeFile(relative, content) {
      const full = inside(relative);
      await fs.promises.mkdir(path.dirname(full), { recursive: true });
      await fs.promises.writeFile(full, String(content ?? ''), 'utf8');
      return full;
    },
  };
}

function createRemoteReader(client, repository, ref = '') {
  const branch = ref || repository.defaultBranch;
  // The host sends the whole tree whatever the folder asked for: one reading serves every folder of this reader.
  let arvore = null;
  const tudo = () => { arvore = arvore || Promise.resolve(client.listTree(repository.owner, repository.name, '', branch)).catch((e) => { arvore = null; throw e; }); return arvore; };
  return {
    kind: 'remote',
    ref: branch,
    listTree: async (prefix = '') => (repository.provider === 'gitlab' ? client.listTree(repository.owner, repository.name, prefix, branch) : (await tudo()).filter((p) => p.startsWith(prefix))),
    readFile: async (relative) => (await client.readFile(repository.owner, repository.name, relative, branch)) || '',
  };
}

function localPathUsable(repository) {
  const localPath = repository?.localPath;
  if (!localPath) return false;
  try {
    return fs.statSync(localPath).isDirectory();
  } catch {
    return false;
  }
}

/** The local working copy when there is one; the provider otherwise. */
async function pickReader(repository, { remoteClient, ref = '' } = {}) {
  if (localPathUsable(repository)) return createLocalReader(repository.localPath);
  if (typeof remoteClient !== 'function') {
    throw new Error('Sem cópia local nem ligação ao Git. Ligue a conta em Definições da plataforma.');
  }
  return createRemoteReader(await remoteClient(), repository, ref);
}

async function collectFiles(reader) {
  const listed = [
    // All of them: cut short here, the sessions would push out what sorts after them.
    ...await reader.listTree(`${format.ROOT}/`, { limit: Infinity }),
    ...await reader.listTree(format.SPEC_PREFIX, { limit: Infinity }),
  ];
  const readable = [...new Set(listed.map(String))].filter(format.isReadablePath).sort();
  // One session record per task adds up: the newest are read (their names start with the date),
  // and they never take the place of the other files.
  const old = new Set(readable.filter((entry) => format.kindOf(entry) === 'session').slice(0, -MAX_SESSIONS));
  const paths = readable.filter((entry) => !old.has(entry)).slice(0, MAX_FILES);
  // A remote read is one HTTP call per file: six at a time, not sixty in a row.
  const files = new Array(paths.length);
  let next = 0;
  const worker = async () => {
    while (next < paths.length) {
      const index = next++;
      files[index] = { path: paths[index], content: await reader.readFile(paths[index]) };
    }
  };
  await Promise.all(Array.from({ length: Math.min(READ_PARALLEL, paths.length) }, worker));
  return files;
}

async function syncWorkspace(repository, options = {}) {
  const reader = await pickReader(repository, options);
  const files = await collectFiles(reader);
  return { snapshot: format.readWorkspace(files), source: reader.kind, ref: reader.ref };
}

module.exports = { createLocalReader, createRemoteReader, pickReader, collectFiles, syncWorkspace, localPathUsable, MAX_FILES };
