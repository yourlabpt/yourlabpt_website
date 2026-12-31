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
  'Content-Security-Policy': 'sandbox allow-scripts allow-forms allow-modals allow-popups allow-downloads',
  // Its own files are another origin to it: fetch() and module scripts need this. Nothing here is secret beyond the ticket in the address.
  'Access-Control-Allow-Origin': '*',
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex',
};
// Without an origin there is no storage of its own. What the application keeps goes to the window that holds it:
// `window.name` survives a reload, and whoever framed it (public/nova/pecas.js, the page of «Mostrar») keeps a copy
// for the next time. So a shopping list is still there tomorrow, as it will be when it is published.
const MEMORIA = `<script>(function(){var M='yl-ver:';var t={};try{if(String(window.name).indexOf(M)===0)t=JSON.parse(window.name.slice(M.length))||{}}catch(e){}
function guardar(){try{var s=M+JSON.stringify(t);window.name=s;if(window.parent!==window)window.parent.postMessage({ylVer:s},'*')}catch(e){}}
function m(n){var d=t[n]&&typeof t[n]==='object'?t[n]:(t[n]={});var x={getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[String(k)]=String(v);guardar()},removeItem:function(k){delete d[String(k)];guardar()},clear:function(){for(var k in d)delete d[k];guardar()},key:function(i){return Object.keys(d)[i]||null},get length(){return Object.keys(d).length}};
return new Proxy(x,{get:function(o,k){return k in o?o[k]:d[k]},set:function(o,k,v){x.setItem(k,v);return true},deleteProperty:function(o,k){x.removeItem(k);return true}})}
["localStorage","sessionStorage"].forEach(function(n){try{window[n].length}catch(e){try{Object.defineProperty(window,n,{value:m(n),configurable:true})}catch(x){}}})})()</script>`;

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
    return { raiz, ...await precisaDeServidor(ler, raiz, html) };
  }
  return { raiz: null, porMontar, ...await precisaDeServidor(ler, '', '') };
}

/**
 * Does something have to be running behind it? Then the page alone would open and do nothing, which is
 * worse than saying so. `comando`: how it starts, when the project says it.
 */
async function precisaDeServidor(ler, raiz, html) {
  const texto = async (file) => { const b = await ler(file).catch(() => null); return b ? b.toString('utf8') : ''; };
  let pacote = null;
  try { pacote = JSON.parse(await texto('package.json')); } catch { /* there is none, or nobody can read it */ }
  const comeca = String(pacote?.scripts?.start || '');
  const deps = Object.keys(pacote?.dependencies || {});
  const servidor = /\b(node|tsx|nodemon|next|python3?|uvicorn|flask|gunicorn)\b/.test(comeca) && !/\b(serve|http-server|live-server|vite)\b/.test(comeca)
    || deps.some((d) => /^(express|fastify|koa|hono|next|better-sqlite3|pg|mysql2|@nestjs\/core)$/.test(d));
  // «demo»: the same application with invented data, which is what somebody trying it needs.
  if (servidor) return { servidor: true, comando: pacote?.scripts?.demo ? 'npm install && npm run demo' : comeca ? 'npm install && npm start' : 'npm install' };
  // Its own script asks an /api/ of its own: there is a server, whatever it is written in.
  const guioes = [...html.matchAll(/<script[^>]+src=["']([^"':]+\.m?js)["']/gi)].map((x) => x[1].replace(/^[./]+/, '')).slice(0, 6);
  for (const g of guioes) if (/fetch\(\s*[`"']\/?api\//.test(await texto(path.posix.join(raiz, g)))) return { servidor: true, comando: '' };
  return { servidor: false, comando: '' };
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
  // The same for the pictures and the letters a style asks for.
  const nosEstilos = (t) => t.replace(/(url\(\s*["']?)\/(?!\/)/gi, `$1${base}`);
  if (tipo.startsWith('text/css')) return { tipo, corpo: Buffer.from(nosEstilos(bytes.toString('utf8')), 'utf8') };
  // And for a script that brings another one from the root.
  const nosModulos = (t) => t.replace(/(\b(?:from|import)\s*\(?\s*["'])\/(?!\/)/g, `$1${base}`);
  if (tipo.startsWith('text/javascript')) return { tipo, corpo: Buffer.from(nosModulos(bytes.toString('utf8')), 'utf8') };
  if (!tipo.startsWith('text/html')) return { tipo, corpo: bytes };
  const html = nosModulos(nosEstilos(bytes.toString('utf8').replace(/(\s(?:src|href|action)=["'])\/(?!\/)/gi, `$1${base}`)));
  return { tipo, corpo: Buffer.from(/<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (x) => `${x}${MEMORIA}`) : `${MEMORIA}${html}`, 'utf8') };
}

/** The page around the application of «Mostrar»: it keeps what the application keeps, and says what this is. */
const moldura = (nome, chave) => `<!doctype html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${nome}</title><style>html,body{margin:0;height:100%}iframe{display:block;width:100%;height:100%;border:0}</style></head><body><script>(function(){var C=${JSON.stringify(`ylVer:${chave}`)};var f=document.createElement('iframe');f.title=${JSON.stringify(nome).replace(/</g, '\\u003c')};f.setAttribute('sandbox','allow-scripts allow-forms allow-modals allow-popups allow-downloads');try{f.name=localStorage.getItem(C)||''}catch(e){}f.src=location.pathname.replace(/\\/?$/,'/')+'app/';document.body.appendChild(f);addEventListener('message',function(ev){if(ev.source!==f.contentWindow||!ev.data||typeof ev.data.ylVer!=='string'||ev.data.ylVer.length>2000000)return;try{localStorage.setItem(C,ev.data.ylVer)}catch(e){}})})()</script></body></html>`;

/** The files of a change that the open page would load: none, and before and after look the same. */
const daPagina = (raiz, nomes) => nomes.filter((n) => (!raiz || n.startsWith(`${raiz}/`)) && !FECHADO.test(n) && !/(^|\/)(tests?|__tests__|yourlab|openspec)\/|\.(test|spec)\.|(^|\/)package(-lock)?\.json$/i.test(n) && TIPOS[path.posix.extname(n).toLowerCase()] && !/\.(txt|csv)$/i.test(n));
/** The page to open: the one the change touches, or the first one. */
const paginaDe = (raiz, nomes) => { const html = daPagina(raiz, nomes).filter((n) => /\.html?$/i.test(n)).map((n) => (raiz ? n.slice(raiz.length + 1) : n)); return !html.length || html.includes('index.html') ? '' : html[0]; };

module.exports = { daPagina, paginaDe, FECHADO, moldura, encontrar, caminhoDe, responder, CABECALHOS };
