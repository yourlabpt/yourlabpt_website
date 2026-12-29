/**
 * Search on the internet, for a decision that depends on what is true today. One provider
 * (Tavily: it answers with the text and the date of each page), one key, kept encrypted.
 * Without the key nothing leaves the platform, and the page says how to turn it on.
 */
const fs = require('fs').promises;
const path = require('path');
const secretBox = require('./secret-box');

const FICHEIRO = 'search-provider.secret.json';
const ENDERECO = 'https://api.tavily.com/search';

async function ler(dataDir) {
  try { return JSON.parse(await fs.readFile(path.join(dataDir, FICHEIRO), 'utf8')); } catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
}
const estado = async (dataDir) => { const s = await ler(dataDir); return { ligada: Boolean(s.chave), em: s.em || '' }; };

async function guardar(dataDir, chave) {
  const c = String(chave || '').trim();
  if (c && !/^tvly-[\w-]{10,}$/.test(c)) throw new Error('A chave da Tavily começa por tvly-.');
  if (!c) await fs.rm(path.join(dataDir, FICHEIRO), { force: true });
  else await fs.writeFile(path.join(dataDir, FICHEIRO), JSON.stringify({ chave: secretBox.encryptSecret(dataDir, c), em: new Date().toISOString() }), { mode: 0o600 });
  return estado(dataDir);
}

/** `sitios`: only pages of these addresses. */
async function procurar(dataDir, pergunta, { fetchImpl = fetch, sitios = [] } = {}) {
  const s = await ler(dataDir);
  if (!s.chave) { const e = new Error('A pesquisa na internet está por ligar. Um administrador liga-a em Definições, Plataforma.'); e.status = 409; throw e; }
  let r;
  try {
    r = await fetchImpl(ENDERECO, { method: 'POST', signal: AbortSignal.timeout(30000), headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secretBox.decryptSecret(dataDir, s.chave)}` }, body: JSON.stringify({ query: String(pergunta).slice(0, 380), max_results: 8, search_depth: 'basic', ...(sitios.length ? { include_domains: sitios } : {}) }) });
  } catch { throw new Error('O serviço de pesquisa não respondeu. Tente daqui a pouco.'); }
  if (r.status === 401) throw new Error('A Tavily recusou a chave. Troque-a em Definições, Plataforma.');
  if (r.status === 432 || r.status === 433 || r.status === 429) throw new Error('A conta da Tavily chegou ao limite.');
  if (!r.ok) throw new Error(`O serviço de pesquisa respondeu ${r.status}.`);
  const j = await r.json();
  return (Array.isArray(j?.results) ? j.results : []).filter((x) => /^https?:\/\//.test(x?.url || '')).slice(0, 8)
    .map((x, i) => ({ n: i + 1, titulo: String(x.title || x.url).slice(0, 200), url: String(x.url).slice(0, 600), texto: String(x.content || '').replace(/\s+/g, ' ').slice(0, 1500), data: String(x.published_date || '').slice(0, 40) }));
}
module.exports = { estado, guardar, procurar };
