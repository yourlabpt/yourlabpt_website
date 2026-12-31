/**
 * The page Código, from what already exists. The code index (lib/code-outline.js) and the parts found in it
 * (lib/ler-codigo.js) become the same four things a person plans: screens, modules, technology and pieces of code,
 * so that a project with code starts from what it is, and not from an empty page.
 *
 * Three rules:
 *   - only facts: a screen is an address or a file that shows something, an arrow is a real use, a sentence is a comment
 *     that is in the code. What nobody wrote stays empty, for the AI (codigo_ler) or a person to say;
 *   - reading again changes the facts and never what a person or the AI said about them;
 *   - what was planned and is now in the code stops being planned: it is the same thing, found.
 *
 * Pure: no network, no AI. ponytail: patterns over text, like the index itself: a router built at run time is not seen.
 */
const crypto = require('crypto');
const PC = require('../public/nova/plano-codigo');
const { lerCodigo, idDe, humano } = require('./ler-codigo');

const lista = (v) => (Array.isArray(v) ? v : []);
const base = (p) => String(p).split('/').pop();
const pastaDe = (p) => String(p).split('/').slice(0, -1).join('/');
const semFim = (p) => base(p).replace(/(\.(test|spec|page|component))?\.[a-z]+$/i, '');
const liso = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const novoId = (p) => `${p}_${crypto.randomUUID().slice(0, 8)}`;
/** Dates, plans and tasks in a comment tell its story, and not what the code does. */
const semHistoria = (t) => String(t || '').replace(/\((?:[^()]*\b(?:PLAN|TODO|T\d+|decidido|decided|fase|phase|replaces|§)[^()]*|\d{4}-\d\d-\d\d[^()]*)\)/gi, '').replace(/^\s*(cortad[oa]|movid[oa]|moved|extracted|split) (de|from|out)\b.*$/i, '');
const frase = (t) => { const s = semHistoria(t).replace(/\s+/g, ' ').replace(/ ([.,:;])/g, '$1').replace(/@\w+.*$/, '').trim(); if (/eslint|copyright|license|prettier|ts-(ignore|expect)|coding: ?utf|^!/i.test(s)) return ''; const m = s.match(/^.{8,300}?[.!?](?=\s|$)/); return (m ? m[0] : s).slice(0, 300); };

// ---- the screens ---------------------------------------------------------------------------------------------
const VISTA = /\.(tsx|jsx|vue|svelte|js|ts|html?)$/i;
const temDep = (indice, re) => lista(indice.manifests).some((m) => [...m.deps, ...lista(m.dev)].some((d) => re.test(d)));
/** «app/(shop)/product/[handle]» → «/product/:handle». */
const enderecoDe = (pasta) => `/${pasta.split('/').filter((x) => x && !/^\(.*\)$|^@|^_/.test(x)).map((x) => x.replace(/^\[\[?\.{0,3}([^\]]+)\]\]?$/, ':$1').replace(/^\$(.*)$/, ':$1')).filter((x) => x !== 'index').join('/')}`;
const EMBRULHO = /^(React|Fragment|Suspense|Layout|\w*(Layout|Provider|Boundary|Guard|Wrapper|Route|Routes|Router|Switch|Outlet|Navigate|Redirect|Suspense|Loader|Protected|RequireAuth|Private|Bar|Header|Footer|Snackbar|Toaster?|Menu|Nav))$/;
const partesDoEndereco = (v) => String(v).replace(/^https?:\/\/[^/]+/, '').replace(/[?#].*$/, '').replace(/\$\{[^}]*\}/g, ':x').replace(/\([^)]*\)\??/g, '').replace(/\*+$/, '').split('/').filter(Boolean).map((p) => (/^[:{[$<]|^\*/.test(p) ? '*' : p));
const mesmoSitio = (a, b) => a.length === b.length && a.every((p, i) => p === b[i] || p === '*' || b[i] === '*');

/** Every address the code shows something at, or every file that is a page when there are no addresses. */
function ecrasDoCodigo(indice, textos) {
  const out = [];
  const daqui = new Map(indice.files.map((f, i) => [f.path, i]));
  const serve = indice.files.filter((f) => !f.test && !/(^|\/)(node_modules|e2e|cypress|tests?|__tests__|stories|emails?|email-templates|examples?|docs?|coverage|fixtures|boilerplates?)\//i.test(f.path) && !/\.(stories|test|spec|d)\.\w+$/i.test(f.path));
  const por = (x) => { if (!x.ficheiro) return; const k = x.caminho || x.ficheiro; if (!out.some((y) => (y.caminho || y.ficheiro) === k)) out.push(x); };
  const next = temDep(indice, /^next$/); const nuxt = temDep(indice, /^nuxt/); const kit = temDep(indice, /^@sveltejs\/kit$/); const remix = temDep(indice, /^@remix-run\//); const expo = temDep(indice, /^expo-router$/);
  // A page that is a file.
  for (const f of serve) {
    const p = f.path;
    const m = next && p.match(/(?:^|\/)app\/((?:.+\/)?)page\.(?:tsx|jsx|js|ts)$/) || kit && p.match(/(?:^|\/)routes\/((?:.+\/)?)\+page\.svelte$/);
    if (m) { por({ caminho: enderecoDe(m[1]), ficheiro: p }); continue; }
    const n = (next || nuxt) && p.match(/(?:^|\/)pages\/(.+)\.(?:tsx|jsx|js|vue)$/) || remix && p.match(/(?:^|\/)app\/routes\/(.+)\.(?:tsx|jsx)$/) || expo && p.match(/(?:^|\/)app\/(.+)\.(?:tsx|jsx)$/);
    if (n && !/(^|\/)(api\/|_app|_document|_error|_layout|\+not-found)/.test(n[1])) { por({ caminho: enderecoDe(remix ? n[1].replace(/\./g, '/') : n[1]), ficheiro: p }); continue; }
    const t = textos.get(p) || '';
    const r = t.match(/createFileRoute\(\s*['"`]([^'"`]+)['"`]/);
    if (r && !/(^|\/)(_layout|__root)$/.test(r[1])) por({ caminho: enderecoDe(r[1]), ficheiro: p, simbolo: t.match(/\bcomponent\s*:\s*(\w+)/)?.[1] || '' });
  }
  // A page that is a line in a table of addresses.
  const doNome = (f, nome) => { for (const x of f.imports) if (x.names[nome]) return { f: indice.files[x.to], s: ['*', 'default'].includes(x.names[nome]) ? nome : x.names[nome] }; return f.symbols.some((s) => s.n === nome) ? { f, s: nome } : null; };
  const porCaminho = (f, spec) => { const alvo = `${pastaDe(f.path)}/${spec}`.split('/').reduce((l, p) => (p === '..' ? l.slice(0, -1) : p === '.' || !p ? l : [...l, p]), []).join('/'); const k = ['', '.tsx', '.jsx', '.vue', '.ts', '.js', '.svelte', '/index.tsx', '/index.js', '/index.vue'].map((e) => alvo + e).find((x) => daqui.has(x)) || indice.files.find((x) => VISTA.test(x.path) && x.path.replace(/\.\w+$/, '').endsWith(spec.replace(/^[@~./]+/, '').replace(/\.\w+$/, '')))?.path; return k ? { f: indice.files[daqui.get(k)], s: '' } : null; };
  for (const f of serve) {
    const t = textos.get(f.path) || '';
    if (/<\w*Route\b/.test(t)) {
      const l = [...t.matchAll(/<(\w*Route)\b/g)];
      l.forEach((m, i) => {
        const troco = t.slice(m.index, Math.min(l[i + 1]?.index ?? t.length, m.index + 900)).split(new RegExp(`</${m[1]}>`))[0];
        const c = troco.match(/\bpath=\{?\s*["'`]([^"'`]*)["'`]/) || (/^<\w+\s+index\b/.test(troco) ? ['', '/'] : null);
        if (!c) return;
        const nomes = [...troco.matchAll(/<([A-Z]\w+)|component=\{(\w+)\}/g)].map((x) => x[1] || x[2]).filter((x) => x !== m[1] && !EMBRULHO.test(x));
        const alvo = nomes.map((n) => doNome(f, n)).filter(Boolean).at(-1);
        if (alvo?.f) por({ caminho: `/${c[1].replace(/^\//, '').replace(/\/?\([^)]*\)\??/g, '').replace(/\*$/, '')}`, ficheiro: alvo.f.path, simbolo: alvo.s, guarda: /private|protected|auth/i.test(m[1]) || /<(Private|Protected|RequireAuth)/.test(troco) });
      });
    }
    if (/\bpath\s*:\s*['"`]/.test(t) && /\b(component|element|loadComponent|Component)\s*:/.test(t)) {
      const l = [...t.matchAll(/\bpath\s*:\s*['"`]([^'"`]*)['"`]/g)];
      l.forEach((m, i) => {
        const troco = t.slice(m.index, Math.min(l[i + 1]?.index ?? t.length, m.index + 700));
        const c = troco.match(/\b(?:component|Component|element|loadComponent)\s*:\s*(?:(?:\(\)\s*=>\s*)?import\(\s*['"`]([^'"`]+)['"`]|<\s*([A-Z]\w+)|([A-Z]\w+))/);
        if (!c) return;
        const alvo = c[1] ? porCaminho(f, c[1]) : doNome(f, c[2] || c[3]);
        if (alvo?.f && m[1] !== '**' && m[1] !== '*') por({ caminho: `/${m[1].replace(/^\//, '')}`, ficheiro: alvo.f.path, simbolo: alvo.s });
      });
    }
    // Phones: a screen is a type, and has no address.
    if (/\.swift$/.test(f.path)) for (const m of t.matchAll(/\bstruct\s+(\w*(?:View|Screen|Page|Ecra))\s*:\s*(?:some\s+)?View\b/g)) if (/(View|Screen|Page|Ecra)\.swift$/.test(base(f.path)) && semFim(f.path) === m[1]) por({ ficheiro: f.path, simbolo: m[1] });
    if (/\.kt$/.test(f.path)) for (const m of t.matchAll(/\bclass\s+(\w+(?:Activity|Fragment))\b|@Composable\s+(?:\w+\s+)*fun\s+(\w+Screen)\b/g)) por({ ficheiro: f.path, simbolo: m[1] || m[2] });
    if (/\.dart$/.test(f.path)) for (const m of t.matchAll(/\bclass\s+(\w+(?:Page|Screen))\s+extends\s+\w*Widget/g)) por({ ficheiro: f.path, simbolo: m[1] });
  }
  // No addresses on that side: the files in a folder that says it holds screens, and the pages that open by themselves.
  const raizes = new Set(out.map((x) => x.ficheiro.split('/')[0]));
  for (const f of serve) {
    if (out.some((x) => x.ficheiro === f.path)) continue;
    const pasta = f.path.split('/').slice(0, -1);
    const deEcras = pasta.findIndex((p) => /^(ecras?|screens?|paginas?|pages|views|vistas)$/i.test(p));
    const t = textos.get(f.path) || '';
    if (/\.html?$/i.test(f.path)) {
      // The empty page an application starts from shows nothing by itself.
      if (/<div\s+id=["'](root|app|__next|__nuxt|svelte)["']/.test(t) && !/<h1/i.test(t)) continue;
      if (/<(body|main|form|section|h1|extends|block)\b|\{%\s*(extends|block)/i.test(t) && !/^(_|base|layout|partial)/i.test(base(f.path)) && !(out.some((x) => x.caminho) && /^(index|app)\.html$/i.test(base(f.path)) && raizes.has(f.path.split('/')[0]))) por({ ficheiro: f.path });
    } else if (deEcras >= 0 && VISTA.test(f.path) && !raizes.has(f.path.split('/')[0]) && !/(^|[/_-])(index|utils?|helpers?|types?|styles?|constants?|comum|common|shared)\.\w+$/i.test(f.path) && (pasta.length - deEcras < 3) && (/\.(tsx|jsx|vue|svelte)$/i.test(f.path) || /innerHTML|createElement|\.append(Child)?\(|<\w+[^>]*>/.test(t))) por({ ficheiro: f.path });
  }
  return out;
}

const limpo = (t) => String(t).replace(/<[^>]+>/g, ' ').replace(/\{\{?[^}]*\}?\}|\$\{[^}]*\}/g, ' ').replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim();
const ditoCurto = (t) => t.length > 2 && t.length < 60 && /\p{L}{2}/u.test(t) && !/[={}<>;@]|=>|\/\/|^\W|[,(]$/.test(t);
const unicos = (l, n) => { const ha = new Set(); return l.map((x) => limpo(x).replace(/\s*:$/, '')).filter((x) => ditoCurto(x) && !ha.has(liso(x)) && ha.add(liso(x))).slice(0, n); };
/** What one reads on a screen, and what can be pressed there: the words the code itself shows. */
function palavrasDe(t) {
  return {
    titulos: unicos([...t.matchAll(/<(?:h[1-3]|title|Typography|CardTitle|DialogTitle|Text)\b[^>]*>([\s\S]{1,160}?)<\//g)].map((m) => m[1]).concat([...t.matchAll(/\b(?:navigationTitle|Text)\(\s*"([^"\\]{2,60})"/g)].map((m) => m[1]), [...t.matchAll(/\bh[1-3]\(\s*['"`]([^'"`\n]{2,60})['"`]/g), ...t.matchAll(/\b(?:el|h|create\w*)\(\s*['"](?:h[1-3]|legend)['"]\s*,[^,()]*,\s*['"`]([^'"`\n]{2,60})['"`]/g)].map((m) => m[1])), 6),
    campos: unicos([...t.matchAll(/\b(?:label|placeholder|aria-label)=\{?["'`]([^"'`]{2,60})["'`]/g)].map((m) => m[1]).concat([...t.matchAll(/\b(?:placeholder|rotulo)\s*:\s*['"`]([^'"`\n]{2,60})['"`]/g)].map((m) => m[1]), [...t.matchAll(/<(?:label|FormLabel|InputLabel|Label)\b[^>]*>([\s\S]{1,120}?)<\//g)].map((m) => m[1])), 8),
    botoes: unicos([...t.matchAll(/<(?:button|\w*Button|IonButton)\b(?:[^>"'{]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\})*>([\s\S]{1,200}?)<\/(?:button|\w*Button)>/g)].map((m) => m[1]).concat([...t.matchAll(/<input[^>]*type=["']submit["'][^>]*value=["']([^"']+)/g)].map((m) => m[1]), [...t.matchAll(/\bButton\(\s*"([^"\\]{2,40})"/g)].map((m) => m[1]), [...t.matchAll(/\b[bB]utton\(\s*\{[^{}\n]*?\blabel\s*:\s*['"`]([^'"`\n]{2,40})['"`]/g), ...t.matchAll(/\bel\(\s*['"]button['"]\s*,[^,()]*,\s*['"`]([^'"`\n]{2,40})['"`]/g)].map((m) => m[1])), 8),
    entradas: (t.match(/<(?:input|textarea|select|\w*Input|TextField|Field|FormField)\b/g) || []).length,
    links: [...t.matchAll(/\b(?:href|to|routerLink|action)=\{?\s*["'`]([^"'`]+)["'`]/g), ...t.matchAll(/\b(?:navigate|push|replace|redirect|goto|navigateTo|linkTo)\(\s*(?:\{\s*(?:to|pathname)\s*:\s*)?["'`]([^"'`]+)["'`]/g), ...t.matchAll(/\blocation(?:\.href)?\s*=\s*["'`]([^"'`]+)["'`]/g), ...t.matchAll(/\b(?:to|pathname)\s*:\s*["'`](\/[^"'`]*)["'`]/g)].map((m) => m[1]).filter((v) => !/^(https?:|mailto:|tel:|#|data:|javascript:)/.test(v)),
  };
}
const ONDE = /\b(?:href|to|routerLink|action)=\{?\s*["'`]([^"'`]+)["'`]|\b(?:navigate|push|replace|redirect|goto|navigateTo|linkTo)\(\s*(?:\{\s*(?:to|pathname)\s*:\s*)?["'`]([^"'`]+)["'`]|\blocation(?:\.href)?\s*=\s*["'`]([^"'`]+)["'`]/;
const LEVA = /\b(?:href|to|routerLink|action|on[A-Z]\w*|onclick|@click|v-on:click|\(click\))=/;
/**
 * What one presses and where it leads: the words on the button beside the address it opens. A handler that is only a name is
 * looked up in the same text. `tudo`: also the ones that lead nowhere (a drawing has no addresses, only words).
 */
function cliquesDoTexto(t, { tudo = false } = {}) {
  const out = []; const ha = new Set();
  for (const m of t.matchAll(/<([A-Za-z][\w.]*)\b((?:[^<>"'{]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*)>/g)) {
    const [inteiro, tag, attrs] = m;
    const botao = /^(a|button)$/i.test(tag) || /Button|Link/.test(tag);
    if (/^(form|img|link|script|svg|path|use|div|section|main|body)$/i.test(tag) && !LEVA.test(attrs)) continue;
    if (!LEVA.test(attrs) && !(tudo && botao)) continue;
    let o = attrs.match(ONDE);
    if (!o) { const n = attrs.match(/\bon[A-Z]\w*=\{\s*(?:\(\)\s*=>\s*)?(\w+)\s*(?:\(\s*\))?\s*\}/)?.[1]; const i = n ? t.search(new RegExp(`(?:function\\s+${n}\\b|\\b(?:const|let|var)\\s+${n}\\s*=)`)) : -1; if (i >= 0) { const corpo = t.slice(i, i + 700); const fim = corpo.slice(8).search(/\n\s{0,2}(?:const|let|var|function|return|export)\b/); o = corpo.slice(0, fim > 0 ? fim + 8 : 700).match(ONDE); } }
    const link = o ? o[1] || o[2] || o[3] || '' : '';
    if (!link && !tudo) continue;
    const dentro = attrs.trim().endsWith('/') ? '' : t.slice(m.index + inteiro.length, m.index + inteiro.length + 600).split(new RegExp(`</${tag.replace('.', '\\.')}>`))[0];
    const em = [limpo(dentro), attrs.match(/\b(?:title|label|aria-label|text)=\{?["'`]([^"'`]{2,60})["'`]/)?.[1] || ''].map((x) => x.replace(/^[^\p{L}\d]+|[\s→›»>]+$/gu, '')).find(ditoCurto) || '';
    const k = `${liso(em)}|${link}`;
    if ((!em && !link) || /^(form)$/i.test(tag) || ha.has(k)) continue;
    ha.add(k); out.push({ em, link });
  }
  return out.slice(0, 60);
}
function tipoDoEcra(x, p) {
  const n = liso(`${x.caminho || ''} ${x.simbolo || ''} ${semFim(x.ficheiro)}`);
  const c = partesDoEndereco(x.caminho || '');
  if (/\b(login|signin|sign in|signup|sign up|register|registo|entrar|recover|reset|forgot|password|auth|onboarding|welcome)\b/.test(n) || /(login|signin|signup)/.test(n)) return 'entrada';
  if (/\b(settings|preferences|profile|account|definicoes|conta|perfil)\b/.test(n)) return 'definicoes';
  if (/\b(checkout|wizard|steps?)\b/.test(n)) return 'passos';
  if (/\b(new|create|edit|add|novo|nova|criar|editar)\b/.test(n) || p.entradas > 3) return 'formulario';
  if (/\b(about|terms|privacy|faq|help|sobre|ajuda|not found|404)\b/.test(n)) return 'leitura';
  if (c.at(-1) === '*') return 'detalhe';
  if (/\b(dashboard|admin|home|painel|overview|index)\b/.test(n) || x.caminho === '/') return 'painel';
  if (/\b(list|search|lista|procurar)\b|s$/.test(liso(c.at(-1) || semFim(x.ficheiro)))) return 'lista';
  return 'detalhe';
}
const nomeDoEcra = (x, p) => {
  if (x.simbolo && x.simbolo !== 'default') { const n = humano(x.simbolo.replace(/(Container|Page|Screen|View|Activity|Fragment|Component)$/, '')); if (n) return n; }
  const c = String(x.caminho || '').split('/').filter((q) => q && !/^[:*]/.test(q));
  if (c.length) return humano(`${c.slice(-2).join(' ')}${/\/:[^/]+$/.test(x.caminho) ? ' (um)' : ''}`);
  if (x.caminho === '/') return 'Início';
  // «ecras/redes/editor.js»: the folder says of what, the file says which.
  const daPasta = x.ficheiro.match(/(?:^|\/)(?:ecras?|screens?|paginas?|pages|views|vistas)\/([^/]+)\/([^/]+)\.\w+$/i);
  if (daPasta && !/\.html?$/i.test(x.ficheiro)) return liso(daPasta[1]) === liso(semFim(x.ficheiro)) ? humano(daPasta[1]) : `${humano(daPasta[1])}: ${humano(semFim(x.ficheiro)).toLowerCase()}`;
  return p.titulos[0] && !/^(index|main|page)$/i.test(semFim(x.ficheiro)) ? humano(semFim(x.ficheiro)) : p.titulos[0] || humano(semFim(x.ficheiro));
};

/**
 * «Object.assign(rs, { abrirPost, vistaCalendario })»: a file that gives its functions to an object everybody has, instead of
 * exporting them. name → the file that gives it, when only one does.
 */
function partilhadas(indice, textos) {
  const de = new Map();
  for (const f of indice.files) { if (f.test) continue; for (const m of (textos.get(f.path) || '').matchAll(/Object\.assign\(\s*[\w.]+\s*,\s*\{([^{}]{3,4000})\}\s*\)/g)) for (const p of m[1].split(',')) { const n = p.trim().split(/\s*:/)[0]; if (/^[A-Za-z_]\w{3,}$/.test(n)) de.set(n, de.has(n) && de.get(n) !== f.path ? '' : f.path); } }
  for (const [n, f] of de) if (!f) de.delete(n);
  return de;
}
/** The ones a text calls: [name, file]. */
function chamadas(t, dadas) { const out = new Map(); if (dadas.size) for (const m of t.matchAll(/\.\s*([A-Za-z_]\w{3,})\s*(?=\()/g)) if (dadas.has(m[1])) out.set(m[1], dadas.get(m[1])); return [...out]; }

function lerEcras(indice, textos) {
  const l = ecrasDoCodigo(indice, textos).slice(0, PC.MAX.ecras);
  const daqui = new Map(indice.files.map((f) => [f.path, f]));
  const pagina = new Set(l.map((x) => x.ficheiro));
  // What the page shows is often in the files it is made of. One that most pages share is the frame, and not the page.
  const feitoDe = l.map((x) => { const vistos = new Set([x.ficheiro]); let onda = [x.ficheiro]; for (let i = 0; i < 4; i += 1) { onda = onda.flatMap((p) => lista(daqui.get(p)?.imports).map((y) => indice.files[y.to]?.path)).filter((p) => p && VISTA.test(p) && !pagina.has(p) && !vistos.has(p)).slice(0, 24); onda.forEach((p) => vistos.add(p)); } return [...vistos]; });
  const conta = new Map(); for (const fs of feitoDe) for (const p of fs) conta.set(p, (conta.get(p) || 0) + 1);
  const moldura = (p) => !pagina.has(p) && l.length > 3 && conta.get(p) > l.length * 0.5;
  const ditos = l.map((x, i) => palavrasDe(feitoDe[i].filter((p) => !moldura(p)).map((p) => textos.get(p) || '').join('\n')));
  const sitios = l.map((x) => (x.caminho ? partesDoEndereco(x.caminho) : null));
  const alvoDe = (v, i) => {
    const p = partesDoEndereco(v);
    if (/^\//.test(v) || /\$\{|:/.test(v)) { const c = sitios.map((s, k) => [s, k]).filter(([s]) => s && mesmoSitio(s, p)).sort((a, b) => b[0].filter((q, j) => q === p[j]).length - a[0].filter((q, j) => q === p[j]).length)[0]; if (c) return c[1]; }
    const f = l.findIndex((x, k) => k !== i && base(x.ficheiro).toLowerCase() === String(v).split(/[?#]/)[0].split('/').pop().toLowerCase());
    return f;
  };
  const vai = ditos.map((d, i) => [...new Set(d.links.map((v) => alvoDe(v, i)))].filter((k) => k >= 0 && k !== i));
  // The words one presses, beside the screen they open.
  const toca = l.map((x, i) => { const ha = new Set(); return feitoDe[i].filter((p) => !moldura(p)).flatMap((p) => cliquesDoTexto(textos.get(p) || '')).filter((q) => q.em && !/^(https?:|mailto:|tel:|#|data:|javascript:)/.test(q.link)).map((q) => ({ em: q.em, k: alvoDe(q.link, i) })).filter((q) => q.k >= 0 && q.k !== i && !ha.has(`${liso(q.em)}|${q.k}`) && ha.add(`${liso(q.em)}|${q.k}`)).slice(0, 24); });
  // On a phone one screen opens another by its name.
  l.forEach((x, i) => { if (!x.caminho && x.simbolo) { const t = textos.get(x.ficheiro) || ''; l.forEach((y, k) => { if (k !== i && y.simbolo && new RegExp(`\\b${y.simbolo}\\b`).test(t) && !vai[i].includes(k)) vai[i].push(k); }); } });
  // Screens that share one object open each other by calling a function the other one gave it.
  const dadas = partilhadas(indice, textos);
  l.forEach((x, i) => { if (x.caminho) return; for (const [n, f] of chamadas(textos.get(x.ficheiro) || '', dadas)) { if (f.split('/')[0] !== x.ficheiro.split('/')[0] || !/^(render|abrir|abre|mostrar|ver|ir|show|open|go|navigate|vista|ecra)/i.test(n)) continue; const k = l.findIndex((y) => y.ficheiro === f); if (k >= 0 && k !== i && !vai[i].includes(k)) vai[i].push(k); } });
  // The menu is in the frame: it leaves from where one starts.
  const quadro = palavrasDe(indice.files.filter((f) => !f.test && VISTA.test(f.path) && (moldura(f.path) || /(^|\/)(layout|_layout|navbar|nav|sidebar|side-?bar|header|menu|nav-?drawer|app|main)\b[^/]*\.\w+$|Nav[A-Z]\w*\.\w+$/i.test(f.path)) && !pagina.has(f.path)).map((f) => textos.get(f.path) || '').join('\n'));
  const inicio = Math.max(0, l.findIndex((x) => x.caminho === '/'));
  for (const v of quadro.links) { const k = alvoDe(v, inicio); if (k >= 0 && k !== inicio && l.length && !vai[inicio].includes(k)) vai[inicio].push(k); }
  const nomes = l.map((x, i) => nomeDoEcra(x, ditos[i]));
  // The same component at two addresses is two screens: each is called by its address.
  nomes.forEach((n, i) => { if (l[i].caminho && l[i].caminho !== '/' && nomes.indexOf(n) !== i) nomes[i] = nomeDoEcra({ ...l[i], simbolo: '' }, ditos[i]); });
  return l.map((x, i) => ({
    chave: x.caminho || x.ficheiro, caminho: x.caminho || '', ficheiro: x.ficheiro, simbolo: x.simbolo || '', nome: nomes[i], tipo: tipoDoEcra(x, ditos[i]), quem: /(^|\/)admin/i.test(x.caminho || x.ficheiro) ? 'Quem administra' : '',
    faz: frase(daqui.get(x.ficheiro)?.d), mostra: [...ditos[i].titulos, ...ditos[i].campos].slice(0, 8), accoes: ditos[i].botoes, vai: vai[i].map((k) => l[k].caminho || l[k].ficheiro), cliques: toca[i].map((q) => ({ em: q.em, para: l[q.k].caminho || l[q.k].ficheiro })),
  }));
}

// ---- the modules -----------------------------------------------------------------------------------------------
const TIPO_APP = { frontend: 'ecras', biblioteca: 'comum', guioes: 'comum' };
function tipoDoModulo(app, p, ficheiros) {
  if (p.tipo === 'base') return 'dados';
  if (p.tipo === 'arranque') return 'arranque';
  const n = liso(`${p.id} ${p.nome}`);
  if (/\b(models?|repositor\w*|stores?|dados|database|db|persistence|entities)\b/.test(n)) return 'dados';
  if (/\b(integrations?|integracoes|clients?|gateways?|adapters?)\b/.test(n) && ficheiros.some((f) => lista(f.hosts).length)) return 'fora';
  if (p.tipo === 'partilhada') return 'comum';
  if (TIPO_APP[app.tipo]) return TIPO_APP[app.tipo];
  if (/\b(domain|dominio|rules|regras|policies)\b/.test(n)) return 'regras';
  return 'casos';
}
function lerModulos(indice, leitura) {
  const daqui = new Map(indice.files.map((f) => [f.path, f]));
  const out = [];
  for (const a of leitura.aplicacoes) {
    const l = a.partes.length ? a.partes.map((p) => ({ p, chave: `${a.id}/${p.id}` })) : [{ p: { ...a, tipo: 'modulo', rotas: [], tabelas: [] }, chave: a.id }];
    for (const { p, chave } of l) out.push({ chave, app: a.id, nome: p.nome, appNome: a.nome, tipo: tipoDoModulo(a, p, p.caminhos.map((x) => daqui.get(x)).filter(Boolean)), faz: p.frase || frase(p.comentario), dito: !p.frase, fontes: p.fontes, caminhos: p.caminhos, n: p.nFicheiros, linhas: p.linhas, rotas: lista(p.rotas).length, tabelas: lista(p.tabelas) });
  }
  const vezes = new Map(); for (const m of out) vezes.set(liso(m.nome), (vezes.get(liso(m.nome)) || 0) + 1);
  for (const m of out) if (vezes.get(liso(m.nome)) > 1 && m.nome !== m.appNome) m.nome = `${m.nome} (${m.appNome})`;
  const fica = [...out].sort((a, b) => b.linhas - a.linhas).slice(0, PC.MAX.modulos);
  const l = out.filter((m) => fica.includes(m));
  const ha = new Set(l.map((m) => m.chave));
  for (const m of l) m.usa = leitura.usos.filter((u) => u.de === m.chave && ha.has(u.para) && u.n + u.pedidos > 0).map((u) => u.para);
  return { modulos: l, deFora: out.length - l.length };
}

// ---- the pieces of code -----------------------------------------------------------------------------------------
const MAX_PECAS = 260;
// What the application wrote while it ran, one folder per customer, and the pages it gives out as models, are not its code.
const DE_CORRER = /(^|\/)([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{20,}|[0-9a-f]{24,})(\/|$)/i;
const GERADO = /\.(gen|generated|min|pb)\.|(^|\/)(generated|__generated__|migrations?|alembic)\//i;
const DO_FRAMEWORK = /^(generateMetadata|generateStaticParams|generateViewport|getServerSideProps|getStaticProps|getStaticPaths|middleware|loader|action|meta|links)$/;
const MAX_JUNTAS = 6; // more than this in one file is one piece, with all of them inside
const declarada = (t, x) => (t.split('\n').slice(x.l - 1, x.l + 1).join(' '));
function lerPecas(indice, textos, { modulos, ecras }) {
  const files = indice.files;
  const doModulo = new Map(); for (const m of modulos) for (const p of m.caminhos) doModulo.set(p, m.chave);
  // A small file with only tables is nobody's part: it is of the folder it is in.
  for (const x of indice.tables) if (!doModulo.has(x.file)) { const m = modulos.find((y) => y.caminhos.some((p) => pastaDe(p) === pastaDe(x.file))); if (m) doModulo.set(x.file, m.chave); }
  const paginas = new Map(ecras.map((e) => [e.ficheiro, e]));
  // Who uses each symbol from another file: what nobody uses from outside is a detail of its file.
  const usado = new Map();
  const conta = (f, n) => usado.set(`${f}#${n}`, (usado.get(`${f}#${n}`) || 0) + 1);
  files.forEach((f) => { if (!f.test) for (const x of f.imports) for (const n of new Set(Object.entries(x.names).map(([aqui, la]) => (['*', 'default'].includes(la) ? aqui : la)))) conta(x.to, n); });
  const pecas = []; const dono = new Map(); // «file#symbol» → piece
  const cumprem = new Map();
  files.forEach((f) => { const t = textos.get(f.path) || ''; for (const m of t.matchAll(/\bclass\s+(\w+)(?:<[^>]*>)?(?:\s+extends\s+[\w.<>, ]+?)?\s+implements\s+(\w+)/g)) cumprem.set(`${f.path}#${m[1]}`, m[2]); if (/\.(swift|kt|cs)$/.test(f.path)) for (const m of t.matchAll(/\b(?:class|struct|actor)\s+(\w+)[^{\n]*?:\s*(\w+)/g)) cumprem.set(`${f.path}#${m[1]}`, m[2]); });
  const cumpridas = new Set(cumprem.values());
  let testesSoltos = 0;
  files.forEach((f, fi) => {
    if (GERADO.test(f.path)) return;
    const modulo = doModulo.get(f.path) || '';
    if (f.test) { if (f.symbols.length || f.imports.length) pecas.push({ fi, chave: `${f.path}#:teste`, nome: base(f.path), tipo: 'teste', ficheiro: f.path, linha: 1, metodos: [], faz: frase(f.d), nota: 0, modulo: '', sy: null }); return; }
    if (!modulo) return;
    const t = textos.get(f.path) || '';
    const nova = (x) => { const p = { fi, ficheiro: f.path, modulo, metodos: [], faz: '', linha: 1, ...x }; pecas.push(p); return p; };
    const meu = (p, l) => l.forEach((x) => dono.set(`${fi}#${x.n}`, p));
    const topo = f.symbols.filter((x) => x.p === undefined);
    const filhos = (x) => { const i = f.symbols.indexOf(x); return f.symbols.filter((y) => y.p === i && y.k === 'method' && !/^[_#]/.test(y.n) && !/\bprivate\b|\bfileprivate\b/.test(declarada(t, y).split(y.n)[0])); };
    const ass = (y) => ({ assinatura: `${y.n}(${y.a || ''})`, faz: frase(y.d) });
    const e = paginas.get(f.path);
    let pagina = null;
    if (e) {
      const s = topo.find((x) => x.n === e.simbolo) || topo.find((x) => x.x && /^[A-Z]/.test(x.n) && x.k !== 'object') || topo.find((x) => /^[A-Z]/.test(x.n));
      pagina = nova({ chave: `${f.path}#${s?.n || 'pagina'}`, nome: s?.n || base(f.path), tipo: 'pagina', linha: s?.l || 1, faz: frase(s?.d || f.d), ecra: e.chave, nota: 1000, sy: s });
      if (s) meu(pagina, [s]);
    }
    // A file that hands its functions to a shared object offers those, and not the one that installs them.
    const deu = [...new Set([...t.matchAll(/Object\.assign\(\s*[\w.]+\s*,\s*\{([^{}]{3,4000})\}\s*\)/g)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s*:/)[0])))].map((n) => { const x = f.symbols.find((y) => y.n === n && y.k !== 'route'); if (x) return x; const m = /^\w+$/.test(n) && t.match(new RegExp(`\\bfunction\\s+${n}\\s*\\(([^)]*)\\)`)); return m ? { n, a: m[1].replace(/\s+/g, ' ').trim(), k: 'function', l: t.slice(0, m.index).split('\n').length } : null; }).filter(Boolean);
    if (deu.length > 1) { const p = pagina || nova({ chave: `${f.path}#*`, nome: semFim(f.path), tipo: 'funcao', linha: deu[0].l, faz: frase(f.d), nota: 300 + deu.length, sy: deu }); p.metodos = deu.slice(0, 40).map(ass); if (!p.faz) p.faz = frase(f.d); meu(p, [...topo.filter((x) => x.k !== 'route' && x.k !== 'class'), ...deu]); if (p === pagina) p.sy = null; }
    const rotas = f.symbols.filter((x) => x.k === 'route');
    if (rotas.length) nova({ chave: `${f.path}#:rotas`, nome: `Rotas de ${humano(semFim(f.path).replace(/[-_.]?(rotas?|routes?|router|controllers?|views|urls|api)$/i, '') || base(pastaDe(f.path)) || semFim(f.path)).toLowerCase()}`, tipo: 'rota', linha: rotas[0].l, metodos: rotas.map((x) => ({ assinatura: x.n, faz: frase(x.d) })), faz: frase(f.d), nota: 900, sy: 'rotas' });
    for (const x of topo.filter((y) => y.k === 'class' && !dono.has(`${fi}#${y.n}`))) {
      const linhaD = declarada(t, x).split('{')[0];
      const tipo = /\b(interface|protocol|trait)\b/.test(linhaD) ? 'interface' : /\b(enum|struct|record|data class)\b/.test(linhaD) && !filhos(x).length ? 'tipo' : /\((Protocol|ABC|Interface)\)/.test(linhaD) ? 'interface' : 'classe';
      const p = nova({ chave: `${f.path}#${x.n}`, nome: x.n, tipo, linha: x.l, metodos: filhos(x).map(ass), faz: frase(x.d), nota: 500 + (usado.get(`${fi}#${x.n}`) || 0), sy: x, cumpreNome: cumprem.get(`${f.path}#${x.n}`) || '' });
      meu(p, [x]);
    }
    const deFora = topo.filter((x) => ['function', 'object'].includes(x.k) && !DO_FRAMEWORK.test(x.n) && !dono.has(`${fi}#${x.n}`) && (x.x || usado.get(`${fi}#${x.n}`)));
    const vistas = deFora.filter((x) => /\.(tsx|jsx)$/i.test(f.path) && /^[A-Z][a-z]/.test(x.n));
    const outras = deFora.filter((x) => !vistas.includes(x));
    if (vistas.length > 4) meu(nova({ chave: `${f.path}#:componentes`, nome: humano(semFim(f.path)), tipo: 'componente', linha: vistas[0].l, metodos: vistas.map(ass), faz: frase(f.d), nota: 200, sy: vistas }), vistas);
    else for (const x of vistas) meu(nova({ chave: `${f.path}#${x.n}`, nome: x.n, tipo: 'componente', linha: x.l, metodos: x.a ? [ass(x)] : [], faz: frase(x.d), nota: 100 + (usado.get(`${fi}#${x.n}`) || 0) * 3, sy: x }), [x]);
    if (outras.length > MAX_JUNTAS) meu(nova({ chave: `${f.path}#*`, nome: semFim(f.path), tipo: 'funcao', linha: outras[0].l, metodos: outras.slice(0, 40).map(ass), faz: frase(f.d), nota: 300 + outras.length, sy: outras }), outras);
    else for (const x of outras) meu(nova({ chave: `${f.path}#${x.n}`, nome: x.n, tipo: x.k === 'object' ? 'classe' : 'funcao', linha: x.l, metodos: x.k === 'object' ? filhos(x).map(ass) : [ass(x)], faz: frase(x.d || (topo.length === 1 ? f.d : '')), nota: 60 + (usado.get(`${fi}#${x.n}`) || 0) * 6, sy: x }), [x]);
    if (/\.vue$|\.svelte$/i.test(f.path) && !e) meu(nova({ chave: `${f.path}#:componente`, nome: semFim(f.path), tipo: 'componente', faz: frase(f.d), nota: 100, sy: null }), []);
    // Types and interfaces of TypeScript, that the index leaves out: they are what one module promises another.
    if (/\.tsx?$/.test(f.path)) {
      const l = [...t.matchAll(/^export\s+(?:default\s+)?(?:declare\s+)?(interface|type|enum)\s+(\w+)/gm)].map((m) => ({ k: m[1], n: m[2], l: t.slice(0, m.index).split('\n').length }));
      const promessas = l.filter((x) => x.k === 'interface' && (cumpridas.has(x.n) || /^I[A-Z]/.test(x.n)));
      for (const x of promessas) meu(nova({ chave: `${f.path}#${x.n}`, nome: x.n, tipo: 'interface', linha: x.l, nota: 600, sy: null }), [x]);
      const resto = l.filter((x) => !promessas.includes(x));
      const dizLinha = (x) => ({ assinatura: `${x.k} ${x.n}`, faz: '' });
      if (resto.length > 2) meu(nova({ chave: `${f.path}#:tipos`, nome: /types?|models?|interfaces?/i.test(semFim(f.path)) ? semFim(f.path) : `Tipos de ${semFim(f.path)}`, tipo: 'tipo', linha: resto[0].l, metodos: resto.slice(0, 40).map(dizLinha), nota: 80 + resto.length, sy: null }), resto);
      else for (const x of resto.filter((y) => usado.get(`${fi}#${y.n}`))) meu(nova({ chave: `${f.path}#${x.n}`, nome: x.n, tipo: 'tipo', linha: x.l, nota: 40 + (usado.get(`${fi}#${x.n}`) || 0) * 3, sy: null }), [x]);
    }
    // A file nothing imports by name (a page's script, a tool) is still code somebody has to know about.
    if (!pecas.some((p) => p.fi === fi) && (topo.length || f.lines > 20) && !/\.(html?|css|scss|sql|sh)$/i.test(f.path)) { const l = topo.filter((x) => x.k !== 'route'); meu(nova({ chave: `${f.path}#*`, nome: semFim(f.path), tipo: 'funcao', metodos: l.filter((x) => x.k === 'function').slice(0, 40).map(ass), faz: frase(f.d), nota: 30 + Math.min(20, l.length), sy: l }), l); }
  });
  // Five tables made in one place are one piece, with all of them inside.
  const tabelas = new Map(); // name → piece
  const porFicheiro = new Map(); for (const x of indice.tables) if (doModulo.has(x.file)) porFicheiro.set(x.file, [...(porFicheiro.get(x.file) || []), x]);
  for (const [file, l] of porFicheiro) if (l.length > 4) { const p = { fi: files.findIndex((f) => f.path === file), chave: `${file}#:tabelas`, nome: `Tabelas de ${humano(base(pastaDe(file)) || semFim(file)).toLowerCase()}`, tipo: 'tabela', ficheiro: file, linha: l[0].line || 1, metodos: l.slice(0, 40).map((x) => ({ assinatura: `${x.name}(${x.columns.slice(0, 8).join(', ')}${x.columns.length > 8 ? '…' : ''})`, faz: '' })), faz: '', nota: 700, modulo: doModulo.get(file), sy: null }; pecas.push(p); for (const x of l) tabelas.set(x.name.toLowerCase(), p); }
  for (const x of indice.tables) { const fi = files.findIndex((f) => f.path === x.file); if (tabelas.has(x.name.toLowerCase())) continue; if (fi >= 0 && doModulo.has(x.file) && !dono.has(`${fi}#${x.name}`)) pecas.push({ fi, chave: `${x.file}#tabela:${x.name}`, nome: x.name, tipo: 'tabela', ficheiro: x.file, linha: x.line || 1, metodos: [], faz: x.columns.length ? `Guarda: ${x.columns.slice(0, 14).join(', ')}${x.columns.length > 14 ? '…' : ''}.` : '', nota: 700, modulo: doModulo.get(x.file), sy: null }); if (fi >= 0 && pecas.at(-1)?.nome === x.name) tabelas.set(x.name.toLowerCase(), pecas.at(-1)); }

  // Who uses whom, from the words each one mentions.
  const doFicheiro = new Map(); for (const p of pecas) if (p.tipo !== 'teste') { if (!doFicheiro.has(p.fi)) doFicheiro.set(p.fi, []); doFicheiro.get(p.fi).push(p); }
  const de = (fi, n) => dono.get(`${fi}#${n}`);
  const dadas = partilhadas(indice, textos);
  const porCaminho = new Map(files.map((f, i) => [f.path, i]));
  for (const p of pecas) {
    const f = files[p.fi]; const usa = new Set();
    const nomes = new Map(); for (const x of f.imports) for (const [aqui, la] of Object.entries(x.names)) nomes.set(aqui, { to: x.to, la });
    const dentro = (raiz) => { const i = f.symbols.indexOf(raiz); const s = new Set([i]); f.symbols.forEach((y, k) => { if (s.has(y.p)) s.add(k); }); return [...s].filter((k) => k >= 0).map((k) => f.symbols[k]); };
    const seus = p.sy === 'rotas' ? f.symbols.filter((x) => x.k === 'route') : Array.isArray(p.sy) ? p.sy.flatMap(dentro) : p.sy ? dentro(p.sy) : [];
    const palavras = new Set(seus.flatMap((x) => lista(x.u)));
    const so = (doFicheiro.get(p.fi) || []).length === 1;
    if (so || p.sy === 'rotas') lista(f.uses).forEach((x) => palavras.add(x));
    for (const u of palavras) { const [a, b] = u.split('.'); const im = nomes.get(a); const alvo = im ? de(im.to, im.la === '*' ? b : im.la) || (['default', '*'].includes(im.la) ? de(im.to, a) || (doFicheiro.get(im.to) || [])[0] : null) : de(p.fi, a); if (alvo && alvo !== p) usa.add(alvo); }
    if (p.tipo === 'teste') for (const x of f.imports) for (const la of Object.values(x.names)) { const alvo = de(x.to, la) || (doFicheiro.get(x.to) || [])[0]; if (alvo) usa.add(alvo); }
    if (so && !usa.size) for (const x of f.imports) { const alvo = (doFicheiro.get(x.to) || [])[0]; if (alvo && alvo !== p) usa.add(alvo); }
    // A screen that asks an address uses the route that answers it.
    const linhas = seus.length ? seus.map((x) => [x.l, x.e]) : [[0, 1e9]];
    for (const c of lista(f.http)) if (linhas.some(([x, y]) => c.l >= x && c.l <= y)) { const alvo = (doFicheiro.get(c.f) || []).find((q) => q.tipo === 'rota'); if (alvo && alvo !== p) usa.add(alvo); }
    // What is called through the shared object, and the tables its queries name.
    if (p.tipo !== 'tabela' && p.tipo !== 'teste') {
      const t = textos.get(p.ficheiro) || '';
      const seu = so || !seus.length ? t : (() => { const ls = t.split('\n'); return seus.filter((x) => x.p === undefined || x.k === 'route').map((x) => ls.slice(x.l - 1, x.e).join('\n')).join('\n'); })();
      for (const [n, f1] of chamadas(seu, dadas)) if (f1 !== p.ficheiro && f1.split('/')[0] === p.ficheiro.split('/')[0]) { const fi = porCaminho.get(f1); const alvo = de(fi, n) || (doFicheiro.get(fi) || [])[0]; if (alvo) usa.add(alvo); }
      if (tabelas.size) for (const m of seu.matchAll(/\b(?:FROM|INTO|UPDATE|JOIN|TABLE)\s+["'`]?([A-Za-z_]\w*)/g)) { const alvo = tabelas.get(m[1].toLowerCase()); if (alvo && alvo !== p) usa.add(alvo); }
    }
    p.usaP = usa;
    if (p.cumpreNome) p.cumpreP = pecas.find((q) => q.tipo === 'interface' && q.nome === p.cumpreNome) || null;
  }
  for (const p of pecas) if (p.tipo === 'teste') { const alvo = [...p.usaP][0]; p.modulo = alvo?.modulo || ''; p.nota = 45; if (!p.usaP.size) testesSoltos += 1; }
  // A test that goes through the whole application belongs to no piece: it is counted, and not listed.
  const contam = pecas.filter((p) => p.tipo !== 'teste' || p.usaP.size);

  // Too many to read is the same as none: the most used of each module stay, and it is said how many did not.
  const porNota = [...contam].sort((a, b) => b.nota - a.nota);
  const ficam = new Set(porNota.slice(0, MAX_PECAS));
  for (const m of modulos) for (const p of porNota.filter((x) => x.modulo === m.chave).slice(0, 2)) ficam.add(p);
  const l = contam.filter((p) => ficam.has(p));
  return {
    pecas: l.map((p) => ({ chave: p.chave, nome: p.nome, tipo: p.tipo, modulo: p.modulo, ficheiro: p.ficheiro, linha: p.linha, faz: p.faz, metodos: p.metodos, ecra: p.ecra || '', usa: [...p.usaP].filter((x) => ficam.has(x)).map((x) => x.chave), cumpre: p.cumpreP && ficam.has(p.cumpreP) ? p.cumpreP.chave : '' })),
    deFora: contam.length - l.length, testesSoltos,
  };
}

// ---- the technology ----------------------------------------------------------------------------------------------
const FRAMEWORKS = [[/^next$/, 'Next.js'], [/^nuxt/, 'Nuxt'], [/^@sveltejs\/kit$/, 'SvelteKit'], [/^@remix-run\/react$/, 'Remix'], [/^@angular\/core$/, 'Angular'], [/^expo$/, 'Expo'], [/^react-native$/, 'React Native'], [/^@nestjs\/core$/, 'NestJS'], [/^react$/, 'React'], [/^vue$/, 'Vue'], [/^svelte$/, 'Svelte'], [/^express$/, 'Express'], [/^fastify$/, 'Fastify'], [/^koa$/, 'Koa'], [/^hono$/, 'Hono'], [/^django$/i, 'Django'], [/^fastapi$/i, 'FastAPI'], [/^flask$/i, 'Flask'], [/^rails$/, 'Rails'], [/^laravel\/framework$/, 'Laravel'], [/gin-gonic\/gin$/, 'Gin'], [/^flutter$/, 'Flutter'], [/^actix-web$/, 'Actix']];
const DISPENSA = /^(@types\/|eslint|@eslint|prettier|typescript$|@typescript-eslint|babel|@babel|husky|lint-staged|nodemon|ts-node|concurrently|cross-env|rimraf|python$|php$|ext-|sdk$|flutter$|toolchain|name$|requires-python$|dependencies$|dev$|dev-dependencies$|packages$|members$|url$|verify_ssl$|build-|hatch|setuptools|wheel$|version$|description$|authors?$|readme$|license)/i;
const CABIDES = new Set(['Next.js', 'Nuxt', 'SvelteKit', 'Remix', 'Expo', 'React Native']);
function lerTecnologia(indice, textos, leitura) {
  const linhas = new Map(); for (const f of indice.files) if (f.lang && !['HTML', 'CSS', 'Shell', 'SQL'].includes(f.lang)) linhas.set(f.lang, (linhas.get(f.lang) || 0) + f.lines);
  const total = [...linhas.values()].reduce((a, b) => a + b, 0);
  const linguas = [...linhas].filter(([, n]) => n > total * 0.08).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  if (!linguas.length) return null;
  const deps = [...new Set(lista(indice.manifests).flatMap((m) => m.deps))];
  let fw = FRAMEWORKS.filter(([re]) => deps.some((d) => re.test(d))).map(([, n]) => n);
  if (fw.some((x) => CABIDES.has(x))) fw = fw.filter((x) => !['React', 'Vue', 'Svelte'].includes(x));
  if ([...textos].some(([p, t]) => /\.swift$/.test(p) && /^import SwiftUI/m.test(t))) fw.push('SwiftUI');
  const versoes = new Map(); for (const m of lista(indice.manifests)) if (/\.json$/.test(m.path)) { try { const j = JSON.parse(textos.get(m.path) || '{}'); for (const [k, v] of Object.entries({ ...j.dependencies, ...j.require })) if (!versoes.has(k)) versoes.set(k, String(v).replace(/^[\^~>=v ]+/, '')); } catch { /* a manifest that does not parse says nothing */ } }
  const caminhos = [...lista(indice.paths), ...indice.files.map((f) => f.path)];
  const ha = (re) => caminhos.some((p) => re.test(p));
  const todas = [...new Set(lista(indice.manifests).flatMap((m) => [...m.deps, ...lista(m.dev)]))];
  const testa = [['vitest', 'Vitest'], ['jest', 'Jest'], ['cypress', 'Cypress'], ['@playwright/test', 'Playwright'], ['pytest', 'pytest'], ['mocha', 'Mocha']].filter(([k]) => todas.includes(k)).map(([, n]) => n);
  const classes = indice.files.filter((f) => !f.test).reduce((n, f) => n + f.symbols.filter((x) => x.k === 'class').length, 0);
  const funcoes = indice.files.filter((f) => !f.test).reduce((n, f) => n + f.symbols.filter((x) => x.k === 'function' && x.p === undefined).length, 0);
  const manif = lista(indice.manifests).map((m) => m.path);
  const eco = manif.some((p) => /package\.json$/.test(p)) ? 'npm' : manif.some((p) => /requirements|pyproject|Pipfile/.test(p)) ? 'pypi' : manif.some((p) => /pubspec/.test(p)) ? 'pub' : 'outro';
  return {
    nome: `O que já lá está: ${[fw[0], linguas[0]].filter(Boolean).join(', ')}`, linguagem: linguas.join(', '), framework: [...new Set(fw)].slice(0, 5).join(', '), dados: leitura.base ? leitura.base.motores.join(', ') || (leitura.base.tabelas ? 'SQL' : '') : '', ecossistema: eco,
    bibliotecas: deps.filter((d) => !DISPENSA.test(d) && !FRAMEWORKS.some(([re]) => re.test(d))).slice(0, 40).map((d) => ({ nome: d, pacote: d, versao: versoes.get(d) || '', para: '', estado: 'existe' })),
    paradigma: classes > funcoes ? `Escrito sobretudo com classes: ${classes}, e ${funcoes} funções soltas.` : `Escrito sobretudo com funções: ${funcoes}, e ${classes} classes.`,
    regras: [ha(/(^|\/)(\.?eslint\w*(\.config)?\.\w+|\.eslintrc)$/) && 'Passa o ESLint que já está no projecto.', ha(/(^|\/)(\.prettierrc[\w.]*|prettier\.config\.\w+)$/) && 'Formata-se com o Prettier que já está no projecto.', ha(/(^|\/)biome\.jsonc?$/) && 'Passa o Biome que já está no projecto.', [...textos].some(([p, t]) => /pyproject\.toml$/.test(p) && /\[tool\.ruff/.test(t)) && 'Passa o Ruff que já está no projecto.', ha(/(^|\/)tsconfig[\w.]*\.json$/) && 'Os tipos passam no TypeScript, com a configuração do projecto.', testa.length && `Os testes escrevem-se com ${testa.join(' e ')}.`, 'Segue a maneira de escrever dos ficheiros ao lado: nomes, pastas e tratamento de erros.'].filter(Boolean),
  };
}

// ---- everything, and into the plan ----------------------------------------------------------------------------------
/** `textos`: the text of each file read (Map). `desenhadas`: the applications already in the drawing (lib/desenho-lido.js). */
function ler(indice0, textos = new Map(), { desenhadas = [] } = {}) {
  // «Lista.cy.tsx» tries the list, and is not part of it.
  // The index points at files by their place: one that does not count stays there, empty.
  const vazio = (f) => ({ path: `.fora/${f.path}`, lines: 0, symbols: [], imports: [], test: true });
  const indice = { ...indice0, tables: indice0.tables.filter((t) => !DE_CORRER.test(t.file)), files: indice0.files.map((f) => (DE_CORRER.test(f.path) ? vazio(f) : (/\.(cy|e2e|stories)\.\w+$/i.test(f.path) && !f.test ? { ...f, test: true } : f))) };
  const leitura = lerCodigo(indice, { desenhadas });
  const ecras = lerEcras(indice, textos);
  const m = lerModulos(indice, leitura);
  const p = lerPecas(indice, textos, { modulos: m.modulos, ecras });
  const doFicheiro = new Map(m.modulos.flatMap((x) => x.caminhos.map((c) => [c, x])));
  for (const x of m.modulos) x.ecras = [];
  for (const e of ecras) doFicheiro.get(e.ficheiro)?.ecras.push(e.chave);
  return { ecras, modulos: m.modulos.map(({ caminhos, ...x }) => x), pecas: p.pecas, tecnologia: lerTecnologia(indice, textos, leitura), dificuldades: leitura.dificuldades.map((d) => d.frase), contas: { ficheiros: indice.files.length, linhas: indice.files.reduce((n, f) => n + f.lines, 0), pecasFora: p.deFora, testesSoltos: p.testesSoltos, modulosFora: m.deFora } };
}

/** The clicks read from one place take the place of the ones read from there before. One a person had asked for and is now there is no longer asked. */
function porCliques(y, novos, de) {
  const igual = (a, b) => liso(a.em) === liso(b.em) && a.para === b.para;
  const lidos = novos.map((q) => ({ id: `${de[0]}:${PC.marca(`${liso(q.em)}|${q.para}`)}`, em: q.em, para: q.para, de }));
  y.cliques = [...lidos, ...lista(y.cliques).filter((q) => q.de !== de && !lidos.some((z) => igual(z, q)))].slice(0, 40);
}

/**
 * Puts a reading into a plan. What was there keeps its words, its ties and its code; only the facts change.
 * @returns how much is new, how much was planned and is now written, and how much left the code.
 */
function juntarLido(c, lido, { em = '', por = '' } = {}) {
  const r = { novos: 0, escritos: 0, sairam: 0, primeira: !c.lido };
  const mapas = {};
  const entra = (qual, l, { igual, forma }) => {
    const mapa = new Map(); mapas[qual] = mapa;
    const tomados = new Set();
    for (const x of l) {
      if (mapa.has(x.chave)) continue; // two things with the same name in one file: the first
      let y = c[qual].find((z) => z.cod?.chave === x.chave && !tomados.has(z.id));
      if (!y) { y = c[qual].find((z) => !z.cod && !tomados.has(z.id) && igual(z, x)); if (y) r.escritos += 1; }
      if (!y) { if (c[qual].length >= PC.MAX[qual]) continue; y = { id: novoId(qual.slice(0, 3)), codigo: PC.codigoNovo(c, qual), nome: x.nome, tipo: x.tipo, faz: x.faz, de: 'codigo', serve: [] }; c[qual].push(y); r.novos += 1; }
      if (!y.faz) y.faz = x.faz;
      y.cod = { chave: x.chave, visto: y.cod?.visto === true, dito: x.dito !== false && Boolean(x.faz) && y.faz === x.faz, ...forma(x) };
      tomados.add(y.id); mapa.set(x.chave, y.id);
    }
    // What left the code leaves the plan too, unless somebody said something about it: then it is a person who decides.
    c[qual] = c[qual].filter((y) => { if (!y.cod || tomados.has(y.id)) return true; if (!y.cod.saiu) r.sairam += 1; y.cod.saiu = true; return y.de !== 'codigo' || y.serve.some((s) => !s.auto) || Boolean(y.muda) || Boolean(y.naoFaz); });
  };
  const semEspaco = (t) => liso(t).replace(/ /g, '');
  entra('ecras', lido.ecras, { igual: (z, x) => (z.caminho && z.caminho === x.caminho) || semEspaco(z.nome) === semEspaco(x.nome), forma: (x) => ({ fic: x.ficheiro }) });
  entra('modulos', lido.modulos, { igual: (z, x) => (z.pasta && x.fontes.some((f) => f === z.pasta || f.startsWith(`${z.pasta}/`))) || semEspaco(z.nome) === semEspaco(x.nome), forma: (x) => ({ fontes: x.fontes, n: x.n, linhas: x.linhas }) });
  entra('pecas', lido.pecas, { igual: (z, x) => z.nome === x.nome && (!z.ficheiro || z.ficheiro === x.ficheiro || base(z.ficheiro) === base(x.ficheiro)), forma: (x) => ({ fic: x.ficheiro, l: x.linha }) });
  const deId = (qual, id) => c[qual].find((x) => x.id === id);
  const troca = (qual, l) => lista(l).map((k) => mapas[qual].get(k)).filter(Boolean);
  // What a person tied to something that is not written yet is a plan, and stays.
  const porFazer = (qual, l) => lista(l).filter((id) => { const y = deId(qual, id); return y && !y.cod; });
  for (const x of lido.ecras) { const y = deId('ecras', mapas.ecras.get(x.chave)); if (!y) continue; y.caminho = x.caminho; y.vai = [...new Set([...troca('ecras', x.vai), ...lista(y.vai)])]; if (!lista(y.mostra).length) y.mostra = x.mostra; if (!lista(y.accoes).length) y.accoes = x.accoes; if (!y.quem) y.quem = x.quem; porCliques(y, lista(x.cliques).map((q) => ({ em: q.em, para: mapas.ecras.get(q.para) || '' })).filter((q) => q.para), 'codigo'); }
  for (const x of lido.modulos) { const y = deId('modulos', mapas.modulos.get(x.chave)); if (!y) continue; y.usa = [...new Set([...troca('modulos', x.usa), ...porFazer('modulos', y.usa)])]; y.ecras = [...new Set([...troca('ecras', x.ecras), ...lista(y.ecras)])]; if (!y.pasta) y.pasta = x.fontes.find((f) => !/\.\w+$/.test(f)) || pastaDe(x.fontes[0] || ''); }
  for (const x of lido.pecas) { const y = deId('pecas', mapas.pecas.get(x.chave)); if (!y) continue; Object.assign(y, { ficheiro: x.ficheiro, metodos: x.metodos.length ? x.metodos.map((m) => ({ ...m, faz: m.faz || lista(y.metodos).find((k) => k.assinatura.split('(')[0] === m.assinatura.split('(')[0])?.faz || '' })) : lista(y.metodos) }); const mod = mapas.modulos.get(x.modulo); if (mod) y.modulo = mod; y.usa = [...new Set([...troca('pecas', x.usa), ...porFazer('pecas', y.usa)])]; if (x.cumpre) y.cumpre = mapas.pecas.get(x.cumpre) || ''; if (x.ecra) y.ecra = mapas.ecras.get(x.ecra) || y.ecra || ''; }
  // The technology in use is one option more, and the chosen one unless a person already chose.
  if (lido.tecnologia) {
    const t = c.tecnologia; const antes = t.opcoes.find((o) => o.de === 'codigo');
    const o = PC.opcao({ ...lido.tecnologia, id: antes?.id || novoId('tec'), de: 'codigo', ...(antes ? { nome: antes.nome, regras: [...new Set([...antes.regras, ...lido.tecnologia.regras])], paradigma: antes.paradigma || lido.tecnologia.paradigma } : {}) });
    if (antes) o.bibliotecas = o.bibliotecas.map((b) => ({ ...b, para: b.para || antes.bibliotecas.find((k) => k.pacote === b.pacote)?.para || '' }));
    t.opcoes = antes ? t.opcoes.map((x) => (x === antes ? o : x)) : [o, ...t.opcoes].slice(0, 6);
    if (!t.escolhida) { t.escolhida = o.id; t.porque = t.porque || 'É com isto que o código está escrito.'; t.por = por; t.em = em; }
  }
  if (lido.pecas.length) c.temCodigo = true;
  const mexeu = r.novos || r.escritos || r.sairam;
  if (mexeu || !c.lido) for (const k of ['ecras', 'estrutura', 'tecnologia', 'pecas']) { c.v[k] += 1; }
  if (mexeu || !c.lido) for (const k of ['estrutura', 'tecnologia', 'pecas']) PC.marcarBase(c, k);
  c.lido = { em, por, leitor: PC.LEITOR, ...lido.contas, dificuldades: lido.dificuldades };
  return r;
}

module.exports = { ler, juntarLido, porCliques, cliquesDoTexto, ecrasDoCodigo, lerEcras, palavrasDe, idDe, humano };
