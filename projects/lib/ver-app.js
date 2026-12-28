/**
 * «Experimentar»: the application as it is on a branch, opened from the platform, before anyone
 * merges it. Only what a browser runs by itself — a page with its scripts and styles. An application
 * that has to be built or needs a server cannot be shown this way, and the page says so.
 *
 * What it serves is code nobody approved yet, so it never runs as the platform: the answer carries
 * `CSP: sandbox` without `allow-same-origin`, which gives it an origin of its own. It cannot read
 * the platform's session, cookies or storage, nor call its API as the person. Pure but for `ler`.
 */
const path = require('path');

const RAIZES = ['', 'public', 'dist', 'build', 'docs', 'www', 'app', 'web', 'site', 'src', 'frontend', 'client'];
const TIPOS = { '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };
const CABECALHOS = {
  'Content-Security-Policy': 'sandbox allow-scripts allow-forms allow-modals allow-popups',
  // Its own files are another origin to it: fetch() and module scripts need this. Nothing here is secret beyond the ticket in the address.
  'Access-Control-Allow-Origin': '*',
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex',
};
// Without an origin there is no storage. An application that keeps things in the browser still opens: it forgets them on reload.
const MEMORIA = '<script>(function(){function m(){var d={};return{getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}}}["localStorage","sessionStorage"].forEach(function(n){try{window[n].length}catch(e){try{Object.defineProperty(window,n,{value:m(),configurable:true})}catch(x){}}})})()</script>';

/** Files nobody opens from a browser, whatever the ticket says. */
const FECHADO = /(^|\/)(\.git|\.env[^/]*|node_modules|\.claude|\.mcp\.json|[^/]*\.(pem|key|sqlite|db))(\/|$)/i;

/** Where the page to open is, or why there is none. `ler(file)` answers its bytes, or null. */
async function encontrar(ler) {
  let porMontar = false;
  for (const raiz of RAIZES) {
    const bytes = await ler(path.posix.join(raiz, 'index.html'));
    if (!bytes) continue;
    const html = bytes.toString('utf8');
    // A page that asks for its source files (Vite, and others like it) shows nothing until it is built.
    if (/<script[^>]+src=["'][^"']+\.(tsx?|jsx|vue|svelte)["']/i.test(html) || /%PUBLIC_URL%/.test(html)) { porMontar = true; continue; }
    return { raiz };
  }
  return { raiz: null, porMontar };
}

/** The path inside the application a request asks for; null when it leaves it. */
function caminhoDe(raiz, pedido) {
  let dito;
  try { dito = decodeURIComponent(String(pedido || '')); } catch { return null; }
  if (dito.includes('\0') || dito.includes('\\')) return null;
  const limpo = path.posix.normalize(`/${dito}`).slice(1);
  const file = path.posix.join(raiz, !limpo || limpo.endsWith('/') ? `${limpo}index.html` : limpo);
  return FECHADO.test(file) || file.startsWith('..') ? null : file;
}

/** `base`: the address of the application's root. A page that says «/estilo.css» means its own, not the platform's. */
function responder(file, bytes, base) {
  const tipo = TIPOS[path.posix.extname(file).toLowerCase()] || 'application/octet-stream';
  if (!tipo.startsWith('text/html')) return { tipo, corpo: bytes };
  const html = bytes.toString('utf8').replace(/(\s(?:src|href|action)=["'])\/(?!\/)/gi, `$1${base}`);
  return { tipo, corpo: Buffer.from(/<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (x) => `${x}${MEMORIA}`) : `${MEMORIA}${html}`, 'utf8') };
}

module.exports = { encontrar, caminhoDe, responder, CABECALHOS };
