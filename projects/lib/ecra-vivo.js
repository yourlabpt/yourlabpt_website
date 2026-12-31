/**
 * The screens of the application as they are today, for the pages Código and Ecrãs. Three ways of seeing one, best first:
 *
 *   pagina      its page, served from the repository (lib/ver-app.js): with no server behind it, there is no data
 *   site        the published address: live, inside the page when the site lets itself be framed
 *   fotografia  a picture: put there by a person, taken here by the server's browser, or kept in yourlab/ecras/
 *
 * A picture knows what the code of its screen said when it was taken, so the page can say that it is old.
 */
const fs = require('fs').promises;
const path = require('path');
const net = require('net');
const dns = require('dns').promises;
const crypto = require('crypto');
const { createRequire } = require('module');
const verApp = require('./ver-app');

const PASTA = 'yourlab/ecras';
const TAMANHOS = { tele: { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, largo: { width: 1366, height: 860, deviceScaleFactor: 1 } };
const MAX_BYTES = 6 * 1024 * 1024;
const TIPOS = [['image/png', [0x89, 0x50, 0x4e, 0x47]], ['image/jpeg', [0xff, 0xd8, 0xff]], ['image/webp', [0x52, 0x49, 0x46, 0x46]]];
/** What the bytes are, whatever the name says. '' when it is not a picture we show. */
const tipoDe = (b) => TIPOS.find(([t, m]) => m.every((x, i) => b?.[i] === x) && (t !== 'image/webp' || b.subarray(8, 12).toString('latin1') === 'WEBP'))?.[0] || '';

// ---- addresses: only public ones -----------------------------------------------------------------------------------
const privado = (ip) => { const v = ip.replace(/^::ffff:/i, ''); return net.isIPv4(v) ? /^(0|10|127|169\.254|192\.168|192\.0\.0|198\.1[89]|2(2[4-9]|[3-5]\d))\.|^172\.(1[6-9]|2\d|3[01])\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(`${v}.`) : /^(::1?$|f[cd]|fe[89ab])/i.test(v); };
// For the tests, that photograph a server of their own.
const redeLocal = () => process.env.ECRAS_REDE_LOCAL === '1';
async function publico(url) {
  if (redeLocal()) return /^https?:$/.test(url.protocol);
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  const nome = url.hostname.replace(/^\[|\]$/g, '');
  const ips = net.isIP(nome) ? [{ address: nome }] : await dns.lookup(nome, { all: true }).catch(() => []);
  return ips.length > 0 && !ips.some((x) => privado(x.address));
}
/** The address of a screen in the published application, or '' when there is none that can be opened as it is. */
function enderecoDe(ecra, casa) {
  const vivo = String(ecra?.vivo || '').trim();
  if (/^https?:\/\//i.test(vivo)) return vivo;
  const onde = vivo || ecra?.caminho || '';
  // «/clientes/:id» is a shape, and not an address.
  if (!casa || !onde || (!vivo && /[:*[\]{}]/.test(onde))) return '';
  try { const u = new URL(onde, casa); return u.origin === new URL(casa).origin ? u.href : ''; } catch { return ''; }
}
/** Whether a site lets itself be shown inside another page. */
function deixaMoldura(headers) {
  if (/deny|sameorigin/i.test(headers.get('x-frame-options') || '')) return false;
  const quem = (headers.get('content-security-policy') || '').match(/frame-ancestors([^;]*)/i);
  return !quem || /(^|\s)(\*|https:)(\s|$)/.test(quem[1]);
}
/** Goes to the address, a few steps if it sends us on, and never inside the network. */
async function espreitar(endereco, fetchImpl = fetch) {
  let url = new URL(endereco);
  for (let i = 0; i < 4; i += 1) {
    if (!await publico(url)) throw new Error('Este endereço não é público, em https. Só vejo endereços públicos.');
    let r;
    try { r = await fetchImpl(url, { redirect: 'manual', signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'YourLab-ecras' } }); } catch (e) { throw new Error(e.name === 'TimeoutError' ? 'O endereço não respondeu em 10 segundos.' : 'Não consegui ligar a esse endereço.'); }
    await r.body?.cancel().catch(() => {});
    const vai = r.status >= 300 && r.status < 400 && r.headers.get('location');
    if (!vai) return { url: url.href, codigo: r.status, moldura: r.status < 400 && deixaMoldura(r.headers), mudou: url.href !== new URL(endereco).href };
    url = new URL(vai, url);
  }
  throw new Error('O endereço anda às voltas.');
}

// ---- pictures taken here ---------------------------------------------------------------------------------------------
async function abrirNavegador() {
  const { launchWithPuppeteer } = createRequire(path.join(__dirname, '..', '..', 'server', 'package.json'))('./lib/digitalizept-pdf');
  try { return await launchWithPuppeteer(); } catch { throw new Error('Este servidor não tem um navegador para fotografar. Junte as fotografias à mão, ou peça-as à IA.'); }
}
let vez = Promise.resolve(); // one browser at a time: this is the same machine that serves the platform
// A page of the repository has no address: it is given one that exists nowhere, and every answer comes from the files.
const CASA_DE_PAPEL = 'https://ecra.invalid/';
/**
 * Photographs several screens. `l`: [{ id, url }], or [{ id, pagina, ler }] for a page of the repository. → { fotos: [{ id, tam, bytes }], falharam: [{ id, porque }] }.
 * Nothing the page asks for may come from inside the network.
 */
function fotografar(l, { tamanhos = ['tele', 'largo'], abrir = abrirNavegador, prazoMs = 4 * 60 * 1000 } = {}) {
  const fazer = async () => {
    const fim = Date.now() + prazoMs;
    const fotos = []; const falharam = [];
    const navegador = await abrir();
    const vistos = new Map();
    const pode = async (u) => { let url; try { url = new URL(u); } catch { return false; } if (/^(data|blob|about):$/.test(url.protocol)) return true; if (!vistos.has(url.host)) vistos.set(url.host, publico(url)); return vistos.get(url.host); };
    try {
      for (const { id, url: dado, pagina, ler: lerFicheiro } of l) {
        const url = pagina ? `${CASA_DE_PAPEL}${pagina.split('/').map(encodeURIComponent).join('/')}` : dado;
        const deCasa = async (r) => {
          const f = verApp.caminhoDe('', new URL(r.url()).pathname.slice(1));
          const bytes = f && await lerFicheiro(f);
          return bytes ? r.respond({ status: 200, contentType: verApp.responder(f, bytes, '/').tipo, body: bytes }) : r.respond({ status: 404, contentType: 'text/plain', body: '' });
        };
        if (Date.now() > fim) { falharam.push({ id, porque: 'Já não houve tempo. Fotografe os que faltam outra vez.' }); continue; }
        try {
          for (const tam of tamanhos) {
            const p = await navegador.newPage();
            try {
              await p.setViewport(TAMANHOS[tam]);
              await p.setRequestInterception(true);
              p.on('request', (r) => { if (pagina && r.url().startsWith(CASA_DE_PAPEL)) { deCasa(r).catch(() => r.abort().catch(() => {})); return; } pode(r.url()).then((sim) => (sim ? r.continue() : r.abort())).catch(() => {}); });
              const r = await p.goto(url, { waitUntil: 'networkidle2', timeout: 20000 }).catch((e) => { if (/timeout/i.test(e.message)) return null; throw new Error('Não consegui abrir a página.'); });
              if (r && r.status() >= 400) throw new Error(`O endereço respondeu ${r.status()}.`);
              // Sent somewhere else: it is the picture of another screen, most of the time the one where people sign in.
              const [veio, pedido] = [new URL(p.url()), new URL(url)];
              if (veio.pathname.replace(/\/$/, '') !== pedido.pathname.replace(/\/$/, '')) throw new Error(`Este endereço mandou para ${veio.pathname}. Talvez peça para entrar.`);
              await new Promise((ok) => { setTimeout(ok, 700); });
              fotos.push({ id, tam, bytes: Buffer.from(await p.screenshot({ type: 'jpeg', quality: 80 })) });
            } finally { await p.close().catch(() => {}); }
          }
        } catch (e) { falharam.push({ id, porque: e.message }); }
      }
    } finally { await navegador.close().catch(() => {}); }
    return { fotos, falharam };
  };
  const r = vez.then(fazer);
  vez = r.catch(() => null);
  return r;
}

// ---- where the bytes are ------------------------------------------------------------------------------------------------
const limpo = (x) => String(x || '').replace(/[^\w-]/g, '_');
const ondeFica = (dataDir, projectId, fotoId) => path.join(dataDir, 'blobs', limpo(projectId), 'ecras', `${limpo(fotoId)}.img`);
async function guardar(dataDir, projectId, bytes) {
  if (!tipoDe(bytes)) throw new Error('Isto não é uma imagem PNG, JPG ou WebP.');
  if (bytes.length > MAX_BYTES) throw new Error('A imagem é grande de mais: até 6 MB.');
  const id = `fot_${crypto.randomUUID().slice(0, 12)}`;
  const f = ondeFica(dataDir, projectId, id);
  await fs.mkdir(path.dirname(f), { recursive: true });
  await fs.writeFile(f, bytes);
  return id;
}
const ler = (dataDir, projectId, fotoId) => fs.readFile(ondeFica(dataDir, projectId, fotoId)).catch(() => null);
const apagar = (dataDir, projectId, ids) => Promise.all(ids.map((id) => fs.rm(ondeFica(dataDir, projectId, id), { force: true }).catch(() => {})));

// ---- which picture is of which screen ---------------------------------------------------------------------------------------
const { deQuem } = require('../public/nova/plano-codigo');

// ---- one page of the repository, on its own -----------------------------------------------------------------------------------
/** The folder a page is served from: where «/style.css» of that page is. `ha(file)`: is it in the repository? */
function raizDaPagina(ficheiro, html, ha) {
  const pastas = path.posix.dirname(ficheiro).split('/').filter((x) => x !== '.');
  const cimas = pastas.map((_, i) => pastas.slice(0, pastas.length - i).join('/')).concat('');
  const pede = [...String(html).matchAll(/\s(?:src|href)=["']\/([^"'?#/][^"'?#]*)/gi)].map((m) => m[1]).slice(0, 20);
  if (!pede.length) return '';
  const pontos = cimas.map((r) => [r, pede.filter((x) => ha(path.posix.join(r, x))).length]);
  return pontos.sort((a, b) => b[1] - a[1])[0][0];
}
/** The files of its own that a page names, as they are called in the repository. */
const pedidosDaPagina = (ficheiro, html, raiz) => [...new Set([...String(html).matchAll(/\s(?:src|href)=["']([^"'?#:]+\.(?:css|m?js|svg|png|jpe?g|webp|woff2?))(?:[?#][^"']*)?["']/gi)].map((m) => (m[1].startsWith('/') ? path.posix.join(raiz, m[1]) : path.posix.join(path.posix.dirname(ficheiro), m[1]))).filter((f) => !f.startsWith('..')))].slice(0, 40);
/** Does this page do anything without what runs behind it? */
const pedeServidor = (html) => /fetch\(|\/api\/|type=["']module["']/i.test(String(html));
/** A page still to be built (Vite and the like) shows nothing. */
const porMontar = (html) => /<script[^>]+src=["'][^"']+\.(tsx?|jsx|vue|svelte)["']/i.test(html) || /%PUBLIC_URL%|\{%|\{\{|<%/.test(html);

module.exports = { PASTA, TAMANHOS, tipoDe, publico, enderecoDe, deixaMoldura, espreitar, fotografar, guardar, ler, apagar, deQuem, raizDaPagina, pedidosDaPagina, pedeServidor, porMontar, FECHADO: verApp.FECHADO };
