/**
 * Access keys: how something that is not a browser (the platform's MCP, in Claude) acts
 * as a person. A key is shown once when created; only its SHA-256 is kept, in a
 * *.secret.json file that git ignores. A key carries its person's role — nothing more —
 * and is revoked from Conta.
 *
 * Login sessions live in memory and die with the process, so they cannot serve a client
 * that runs for weeks. That is the only reason keys exist.
 */
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');

const FILE_NAME = 'access-keys.secret.json';
const PREFIX = 'ylk_';
const MAX_PER_USER = 10;
// Writing lastUsedAt on every request would rewrite the file per API call.
const TOUCH_EVERY_MS = 60 * 60 * 1000;

const hashOf = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');
const fileOf = (dataDir) => path.join(dataDir, FILE_NAME);

async function readAll(dataDir) {
  try {
    const parsed = JSON.parse(await fs.readFile(fileOf(dataDir), 'utf8'));
    return Array.isArray(parsed?.keys) ? parsed.keys : [];
  } catch {
    return [];
  }
}

async function writeAll(dataDir, keys) {
  const target = fileOf(dataDir);
  const temp = `${target}.${process.pid}.tmp`;
  await fs.writeFile(temp, JSON.stringify({ keys }, null, 2), { mode: 0o600 });
  await fs.rename(temp, target);
}

const publicView = ({ id, label, createdAt, lastUsedAt }) => ({ id, label, createdAt, lastUsedAt: lastUsedAt || '' });

async function list(dataDir, userId) {
  return (await readAll(dataDir)).filter((entry) => entry.userId === userId).map(publicView);
}

async function create(dataDir, userId, label = '') {
  const keys = await readAll(dataDir);
  if (keys.filter((entry) => entry.userId === userId).length >= MAX_PER_USER) {
    throw new Error(`No máximo ${MAX_PER_USER} chaves por pessoa. Revogue uma que já não use.`);
  }
  const key = `${PREFIX}${crypto.randomBytes(32).toString('base64url')}`;
  const record = {
    id: `key_${crypto.randomUUID()}`,
    userId,
    label: String(label || '').trim().slice(0, 60) || 'Claude',
    hash: hashOf(key),
    createdAt: new Date().toISOString(),
    lastUsedAt: '',
  };
  await writeAll(dataDir, [...keys, record]);
  return { key, record: publicView(record) };
}

async function revoke(dataDir, userId, id) {
  const keys = await readAll(dataDir);
  const kept = keys.filter((entry) => !(entry.userId === userId && entry.id === id));
  if (kept.length === keys.length) return false;
  await writeAll(dataDir, kept);
  return true;
}

/** The user id a key belongs to, or '' — never which part was wrong. */
async function verify(dataDir, key) {
  if (!String(key || '').startsWith(PREFIX)) return '';
  const keys = await readAll(dataDir);
  const wanted = Buffer.from(hashOf(key), 'hex');
  const match = keys.find((entry) => {
    const stored = Buffer.from(String(entry.hash || ''), 'hex');
    return stored.length === wanted.length && crypto.timingSafeEqual(stored, wanted);
  });
  if (!match) return '';
  if (Date.now() - Date.parse(match.lastUsedAt || 0) > TOUCH_EVERY_MS) {
    match.lastUsedAt = new Date().toISOString();
    await writeAll(dataDir, keys).catch(() => {});
  }
  return match.userId;
}

const isAccessKey = (token) => String(token || '').startsWith(PREFIX);

module.exports = { list, create, revoke, verify, isAccessKey, FILE_NAME };
