/**
 * The code down to its functions, read from the text — no AI, nothing is run. For each
 * source file: its functions, classes, methods and HTTP routes (with their lines), what each
 * one mentions, what the file imports, the addresses it calls, the requirement ids it cites
 * and the SQL tables it creates. The browser turns it into blocks (public/code-blocks.js).
 *
 * JavaScript, TypeScript and Python are read here; the other languages in lib/code-languages.js.
 * Each function also brings its parameters, what its comment says it does, and a mark of its text,
 * so an explanation written before (lib/code-notes.js) is known to be old when the code changes.
 * ponytail: a scanner, not a parser: functions built at run time are not seen. A real parser
 * (acorn, typescript) when that hides something that matters.
 */
const posix = require('path').posix;
const crypto = require('crypto');
const languages = require('./code-languages');
const { emParalelo } = require('./em-paralelo');
const { resolveImport } = require('./code-map');

const JS = /\.(js|mjs|cjs|ts|tsx|jsx|vue|svelte)$/i;
const PY = /\.py$/i;
const INDEXED = /\.(js|mjs|cjs|ts|tsx|jsx|vue|svelte|html?|py|sql|swift|kts?|java|go|dart|rb|php|cs|c|cc|cpp|cxx|h|hpp|hh|rs|sh|bash)$/i;
const MARKUP = /\.(vue|svelte|html?)$/i;
const TEST = /(^|\/)(tests?|__tests__|e2e|spec)\/|\.(test|spec)\.[a-z]+$|_test\.(go|py|dart)$|(^|\/)(test_[^/]+|conftest)\.py$|Tests?\.(java|kt|cs|swift|php)$/i;
const NAME = '[A-Za-z_$][\\w$]*';
const NOT_A_METHOD = new Set(['if', 'for', 'while', 'switch', 'catch', 'function', 'return', 'with', 'await', 'super', 'typeof', 'new', 'do', 'else']);
const MAX_FILE_CHARS = 1500000;

/* ------------------------------------------------------------ what is code and what is words */

/**
 * The text with strings, comments and regular expressions blanked (same length, same lines),
 * so a brace or a name found in it is really code. `strings` keeps what was written in them.
 */
function mask(text, python = false) {
  const out = text.split('');
  const strings = [];
  const blank = (from, to) => { for (let i = from; i < to; i += 1) if (out[i] !== '\n') out[i] = ' '; };
  const templates = []; // depth of braces inside each open `${`
  let last = ''; // last significant character, to tell a regex from a division
  let word = '';
  let i = 0;
  const template = (start) => {
    let at = start;
    while (at < text.length) {
      if (text[at] === '\\') { at += 2; continue; }
      if (text[at] === '`') return { end: at + 1, open: false };
      if (text[at] === '$' && text[at + 1] === '{') return { end: at + 2, open: true };
      at += 1;
    }
    return { end: at, open: false };
  };
  let pending = null; // the template literal being read, its holes as «*»
  while (i < text.length) {
    const c = text[i];
    const next = text[i + 1];
    if (python ? c === '#' : c === '/' && next === '/') {
      let end = text.indexOf('\n', i); if (end < 0) end = text.length;
      blank(i, end); i = end; continue;
    }
    if (!python && c === '/' && next === '*') {
      let end = text.indexOf('*/', i + 2); end = end < 0 ? text.length : end + 2;
      blank(i, end); i = end; continue;
    }
    if (python && (text.startsWith('"""', i) || text.startsWith("'''", i))) {
      let end = text.indexOf(text.slice(i, i + 3), i + 3); end = end < 0 ? text.length : end + 3;
      strings.push({ at: i, value: text.slice(i + 3, end - 3) });
      blank(i, end); i = end; last = '"'; continue;
    }
    if (c === '"' || c === "'") {
      let end = i + 1;
      while (end < text.length && text[end] !== c && text[end] !== '\n') end += text[end] === '\\' ? 2 : 1;
      strings.push({ at: i, value: text.slice(i + 1, end) });
      blank(i + 1, Math.min(end, text.length)); i = end + 1; last = '"'; word = ''; continue;
    }
    if (!python && (c === '`' || (c === '}' && templates.length && templates[templates.length - 1].depth === 0))) {
      if (c === '}') pending = templates.pop().literal; else pending = { at: i, value: '' };
      const part = template(i + 1);
      pending.value += text.slice(i + 1, part.end - (part.open ? 2 : 1)) + (part.open ? '*' : '');
      blank(i + 1, part.end - (part.open ? 2 : 1));
      if (part.open) { blank(part.end - 2, part.end); if (c === '}') out[i] = ' '; templates.push({ depth: 0, literal: pending }); last = '('; } else { if (c === '}') out[i] = ' '; strings.push(pending); last = '"'; }
      i = part.end; word = ''; continue;
    }
    if (templates.length) { if (c === '{') templates[templates.length - 1].depth += 1; else if (c === '}') templates[templates.length - 1].depth -= 1; }
    if (!python && c === '/' && (!last || '(,=:[!&|?{};+-*%~^<>\n'.includes(last) || /^(return|typeof|case|in|of|delete|void|throw|new|else|do|yield|await)$/.test(word))) {
      let end = i + 1; let set = false;
      while (end < text.length && text[end] !== '\n' && (set || text[end] !== '/')) { if (text[end] === '\\') end += 1; else if (text[end] === '[') set = true; else if (text[end] === ']') set = false; end += 1; }
      if (text[end] === '/') { blank(i, end + 1); i = end + 1; last = '"'; word = ''; continue; }
    }
    if (/[\w$]/.test(c)) { word = /[\w$]/.test(text[i - 1] || '') ? word + c : c; last = c; } else if (c.trim()) { last = c; word = ''; }
    i += 1;
  }
  return { code: out.join(''), strings };
}

/** The position just after the bracket that closes the one at `at`. */
function closing(code, at) {
  const open = code[at]; const close = { '(': ')', '{': '}', '[': ']' }[open];
  let depth = 0;
  for (let i = at; i < code.length; i += 1) {
    if (code[i] === open) depth += 1;
    else if (code[i] === close) { depth -= 1; if (!depth) return i + 1; }
  }
  return code.length;
}

/** Where an expression ends: at `;`, or a line end, with nothing left open. */
function expressionEnd(code, at) {
  let depth = 0;
  for (let i = at; i < code.length; i += 1) {
    if ('([{'.includes(code[i])) depth += 1;
    else if (')]}'.includes(code[i])) { if (!depth) return i; depth -= 1; } else if (!depth && (code[i] === ';' || code[i] === ',')) return i;
    else if (!depth && code[i] === '\n' && !/^\s*[.?:&|+*/-]/.test(code.slice(i + 1, i + 120)) && code.slice(at, i).trim()) return i;
  }
  return code.length;
}

/* ------------------------------------------------------------ JavaScript and TypeScript */

function bodyAfterParams(code, parenAt) {
  const after = closing(code, parenAt);
  const gap = code.slice(after, after + 400);
  const brace = gap.match(/^\s*(?::[^{;=]+)?\{/);
  return brace ? { start: after + brace[0].length - 1, end: closing(code, after + brace[0].length - 1) } : null;
}

/** «const api = { criar(x) {…}, ler: async () => … }»: the object, as a class is, and its functions. */
function objectMembers(code, each, add) {
  each(`(?:\\b(?:const|let|var)\\s+(${NAME})\\s*(?::[^=\\n]+)?|\\bmodule\\.exports\\s*|\\bexport\\s+default\\s*|\\b(?:window|self|root|globalThis)\\.(${NAME})\\s*)=?\\s*(?:Object\\.freeze\\(\\s*)?\\{`, (m) => {
    const open = m.index + m[0].length - 1;
    const end = closing(code, open);
    const inside = [];
    const member = new RegExp(`\\s*(?:async\\s+)?\\*?\\s*(?:(${NAME})\\s*(\\()|(${NAME})\\s*:\\s*(?:async\\b\\s*)?(?:function\\b\\s*\\*?\\s*(?:${NAME})?\\s*(\\()|(\\()|(${NAME})\\s*=>))`, 'y');
    let at = open + 1;
    while (at < end - 1) {
      member.lastIndex = at;
      const hit = member.exec(code);
      const next = expressionEnd(code, at);
      if (hit && !NOT_A_METHOD.has(hit[1])) {
        const paren = hit[2] || hit[4] || hit[5] ? member.lastIndex - 1 : -1;
        const body = hit[2] || hit[4] ? bodyAfterParams(code, paren) : (hit[6] || /^\s*(?::[^=;{]+)?=>/.test(code.slice(closing(code, paren), closing(code, paren) + 200))) ? { end: Math.min(next, end - 1) } : null;
        if (body) inside.push([hit[1] || hit[3], at + hit[0].search(/\S/), body.end, paren]);
      }
      // expressionEnd stops at a line end too; a member goes on to its comma.
      at = Math.max(next, inside.at(-1)?.[2] || 0);
      while (at < end - 1 && code[at] !== ',') at = '([{'.includes(code[at]) ? closing(code, at) : at + 1;
      at += 1;
    }
    if (!inside.length) return;
    if (m[1] || m[2]) add(m[1] || m[2], 'object', m.index, end, /\bexport\s+$/.test(code.slice(Math.max(0, m.index - 12), m.index)));
    for (const [name, from, to, paren] of inside) add(name, 'member', from, to, !m[1] && !m[2], paren);
  });
}

const HTTP = /^(get|post|put|patch|delete)$/i;
/** What stands between the commas of a call, as [from, to] in the file. */
function argumentsOf(code, open) {
  const end = closing(code, open) - 1; const out = [];
  let from = open + 1;
  for (let i = from; i <= end; i += 1) {
    if (i < end && '([{'.includes(code[i])) { i = closing(code, i) - 1; continue; }
    if (i === end || code[i] === ',') { if (i > from || out.length) out.push([from, i]); from = i + 1; }
  }
  return out;
}
/**
 * Routes whose address is put together: `${base}/x`, «app.get(base, …)», and the helper that spares the repetition,
 * «const rota = (metodo, caminho, fazer) => app[metodo](`${base}${caminho}`, …)» with «rota('post', '/x', …)» below.
 * The base is a constant of the file, or what the function that declares the routes is called with.
 */
function routesByName(code, text, literals, found, each, add) {
  const word = ([from, to]) => { const start = from + text.slice(from, to).search(/\S/); return literals.has(start) && !/\$\{/.test(text.slice(start, to)) ? literals.get(start) : undefined; };
  const functions = found.filter((entry) => entry.kind === 'function' && entry.open >= 0);
  const inside = (pos) => functions.filter((entry) => entry.from <= pos && pos < entry.to).sort((a, b) => b.from - a.from);
  const parameters = (entry) => argumentsOf(code, entry.open).map((range) => text.slice(...range).trim().replace(/[:=][\s\S]*$/, '').trim());
  const calls = new Map();
  const callsOf = (name) => {
    if (!calls.has(name)) { const list = []; each(`(?<![.\\w$])${name.replace(/\$/g, '\\$')}\\(`, (m) => { if (!/\bfunction\s*\*?\s*$/.test(code.slice(Math.max(0, m.index - 14), m.index))) list.push({ from: m.index, open: m.index + m[0].length - 1 }); }); calls.set(name, list); }
    return calls.get(name);
  };
  const constants = [];
  each(`\\b(?:const|let|var)\\s+(${NAME})\\s*=\\s*(?=['"\`])`, (m) => { const value = literals.get(m.index + m[0].length); if (/^\//.test(value || '')) constants.push([m[1], m.index, value]); });
  /** The values a name can have here. */
  const valuesOf = (name, pos) => {
    const own = constants.filter(([n, from]) => n === name && from < pos).at(-1);
    if (own) return [own[2]];
    for (const entry of inside(pos)) { const n = parameters(entry).indexOf(name); if (n >= 0) return [...new Set(callsOf(entry.name).map((call) => argumentsOf(code, call.open)[n]).map((range) => range && word(range)).filter((value) => /^\//.test(value || '')))].slice(0, 3); }
    return [];
  };
  /** The addresses an expression gives, or [] when it cannot be known. `given`: what the parameters are worth. */
  const read = (raw, pos, given = {}) => {
    const parts = /^`[^`]*`$/.test(raw) ? raw.slice(1, -1).split(/(\$\{[^}]*\})/) : raw.split('+').map((part) => part.trim()).map((part) => (/^(['"]).*\1$/.test(part) ? part.slice(1, -1) : `\${${part}}`));
    let out = [''];
    for (const part of parts) {
      const name = part.match(/^\$\{\s*([\w$]+)\s*\}$/)?.[1];
      const values = !/^\$\{/.test(part) ? [part] : name in given ? [given[name]] : name ? valuesOf(name, pos) : [];
      if (!values.length && !out[0]) return [];
      out = out.flatMap((before) => (values.length ? values : [':x']).map((value) => before + value));
    }
    return out.filter((address) => /^\/[\w/:.*{}-]*$/.test(address)).map((address) => (address.length > 1 ? address.replace(/\/+$/, '') : address));
  };
  const put = (method, address, from, to) => { const name = `${method.toUpperCase()} ${address}`; if (!found.some((entry) => entry.kind === 'route' && entry.name === name && entry.from === from)) add(name, 'route', from, to, true); };
  each(`\\b(${NAME})(?:\\.(get|post|put|patch|delete)|\\[(${NAME})\\])\\(`, (m) => {
    const open = m.index + m[0].length - 1;
    const args = argumentsOf(code, open);
    if (args.length < 2) return;
    const raw = text.slice(...args[0]).trim();
    if (/^(['"])/.test(raw) || /^`\//.test(raw) || !/^`\$\{[\w$\s]+\}|^[\w$]+(\s*\+\s*['"][^'"]*['"])?$/.test(raw)) return;
    if (!/=>|\bfunction\b/.test(code.slice(open, closing(code, open))) && !/^(app|router|rotas?|server|api)$/i.test(m[1])) return;
    const helper = inside(m.index)[0];
    const names = helper ? parameters(helper) : [];
    const how = names.indexOf(m[3]);
    const where = names.findIndex((name) => new RegExp(`(^|[^\\w$])${name.replace(/[^\w$]/g, '') || '\\b\\B'}($|[^\\w$])`).test(raw));
    // A helper called again and again: each call is a route, and that is where it says what it does.
    if (where >= 0 && (how >= 0 || (m[2] && callsOf(helper.name).length > 2))) {
      for (const call of callsOf(helper.name)) {
        const given = argumentsOf(code, call.open);
        const method = how >= 0 ? given[how] && word(given[how]) : m[2];
        const path = given[where] && word(given[where]);
        if (method && HTTP.test(method) && path !== undefined) for (const address of read(raw, m.index, { [names[where]]: path })) put(method, address, call.from, closing(code, call.open));
      }
      return;
    }
    if (m[2]) for (const address of read(raw, m.index)) put(m[2], address, m.index, closing(code, open));
  });
}

function jsSymbols(code, text, strings) {
  const found = [];
  const each = (pattern, take) => { const re = new RegExp(pattern, 'g'); let m; while ((m = re.exec(code))) take(m); };
  const add = (name, kind, from, to, exported = false, open = -1) => { if (to > from) found.push({ name, kind, from, to, exported, open }); };
  const isExported = (at) => /\bexport\s+(?:default\s+)?(?:async\s+)?$/.test(code.slice(Math.max(0, at - 40), at));

  each(`\\b(?:async\\s+)?function\\s*\\*?\\s*(${NAME})\\s*(?:<[^(]*>)?\\(`, (m) => {
    const body = bodyAfterParams(code, m.index + m[0].length - 1);
    if (body) add(m[1], 'function', m.index, body.end, isExported(m.index), m.index + m[0].length - 1);
  });
  // const x = (…) => …, const x = function (…) {…}, exports.x = …, thing.x = …
  each(`(?:\\b(?:const|let|var)\\s+(${NAME})\\s*(?::[^=\\n]+)?|\\b(?:module\\.)?(?:exports|${NAME})\\.(${NAME})\\s*)=(?![=>])\\s*(?:async\\b\\s*)?`, (m) => {
    const at = m.index + m[0].length;
    const name = m[1] || m[2];
    const rest = code.slice(at, at + 60);
    let body = null; let open = -1;
    // «module.exports = function montar()» is montar, already found by its own name.
    if (name === 'exports' && new RegExp(`^function\\s*\\*?\\s*${NAME}`).test(rest)) return;
    const fn = rest.match(new RegExp(`^function\\s*\\*?\\s*(?:${NAME})?\\s*\\(`));
    if (fn) { open = at + fn[0].length - 1; body = bodyAfterParams(code, open); } else {
      let after = -1;
      if (code[at] === '(') { open = at; after = closing(code, at); }
      else { const single = rest.match(new RegExp(`^${NAME}(?=\\s*=>)`)); if (single) after = at + single[0].length; }
      const arrow = after > 0 && code.slice(after, after + 200).match(/^\s*(?::[^=;{]+)?=>\s*/);
      if (arrow) { const start = after + arrow[0].length; body = { end: code[start] === '{' ? closing(code, start) : expressionEnd(code, start) }; }
    }
    if (body) add(name, 'function', m.index, body.end, isExported(m.index) || /exports\.$/.test(code.slice(m.index, m.index + m[0].indexOf(name))), open);
  });
  objectMembers(code, each, add);
  each(`\\bclass\\s+(${NAME})[^{;()]*\\{`, (m) => {
    const open = m.index + m[0].length - 1;
    const end = closing(code, open);
    add(m[1], 'class', m.index, end, isExported(m.index));
    const method = new RegExp(`(?:^|[;}\\n])\\s*(?:(?:static|async|get|set|public|private|protected|readonly|override)\\s+)*\\*?\\s*#?(${NAME})\\s*(?:<[^(]*>)?\\(`, 'g');
    method.lastIndex = open + 1;
    let hit;
    while ((hit = method.exec(code)) && hit.index < end) {
      const paren = hit.index + hit[0].length - 1;
      const body = NOT_A_METHOD.has(hit[1]) ? null : bodyAfterParams(code, paren);
      if (!body) continue;
      add(hit[1], 'method', hit.index + hit[0].search(/\S(?=[^;}\n]*$)/), body.end, false, paren);
      method.lastIndex = body.end - 1;
    }
  });
  // app.post('/x', …): a route is where the outside comes in, so it is a block of its own.
  const at = new Map(strings.map((entry) => [entry.at, entry.value]));
  each(`\\b(${NAME})\\.(get|post|put|patch|delete)\\(\\s*(?=['"\`])`, (m) => {
    const open = m.index + m[0].indexOf('(');
    const address = at.get(m.index + m[0].length);
    if (!address || !/^\//.test(address)) return;
    const end = closing(code, open);
    if (!/=>|\bfunction\b/.test(code.slice(open, end)) && !/^(app|router|rotas?|server)$/i.test(m[1])) return;
    add(`${m[2].toUpperCase()} ${address}`, 'route', m.index, end, true);
  });
  // app.get(['/x', '/x/:id'], …): one route for each address it answers.
  each(`\\b(${NAME})\\.(get|post|put|patch|delete)\\(\\s*\\[`, (m) => {
    const open = m.index + m[0].indexOf('(');
    const list = m.index + m[0].length - 1;
    const end = closing(code, open);
    if (!/=>|\bfunction\b/.test(code.slice(open, end)) && !/^(app|router|rotas?|server)$/i.test(m[1])) return;
    const last = closing(code, list);
    const addresses = strings.filter((entry) => entry.at > list && entry.at < last && /^\/[\w/:.*{}-]*$/.test(entry.value)).map((entry) => (entry.value.length > 1 ? entry.value.replace(/\/+$/, '') : entry.value));
    // Each starts where it is written, and all end together: they are the same code.
    [...new Set(addresses)].forEach((address, n) => add(`${m[2].toUpperCase()} ${address}`, 'route', m.index + n, end, true));
  });
  // router.route('/x').get(ver).post(guardar): one address, one route for each verb of the chain.
  each(`\\b${NAME}\\s*\\.route\\(\\s*(?=['"\`])`, (m) => {
    const address = at.get(m.index + m[0].length); let end = closing(code, m.index + m[0].indexOf('(')); let n = 0;
    if (!address || !/^\/[\w/:.*{}-]*$/.test(address)) return;
    for (let link; (link = code.slice(end, end + 200).match(/^\s*\.(get|post|put|patch|delete|all)\(/)); n += 1) {
      const from = end + link[0].search(/\./); end = closing(code, end + link[0].length - 1);
      if (link[1] !== 'all') add(`${link[1].toUpperCase()} ${address}`, 'route', from, end, true);
    }
  });
  routesByName(code, text, at, found, each, add);
  // module.exports = { a, b: c } and export { a, b as c }
  const out = new Set();
  each('\\b(?:module\\.exports\\s*=|export)\\s*\\{', (m) => {
    const open = m.index + m[0].length - 1;
    for (const word of code.slice(open, closing(code, open)).match(new RegExp(NAME, 'g')) || []) out.add(word);
  });
  each(`\\bmodule\\.exports\\s*=\\s*(?:async\\s+)?(?:function\\s+)?(${NAME})`, (m) => out.add(m[1]));
  for (const entry of found) if (out.has(entry.name)) entry.exported = true;
  return { found, exports: [...out] };
}

/** Go, Java, Kotlin, C#, PHP, Ruby: «r.GET("/x", …)», «@GetMapping("/x")», «[HttpGet("x")]», «Route::get('/x', …)». */
function routesElsewhere(code, strings) {
  const said = new Map(strings.map((entry) => [entry.at, entry.value])); const out = [];
  for (const m of code.matchAll(/(?:\b\w+\.|\bRoute::|@|\[Http)(GET|POST|PUT|PATCH|DELETE|Get|Post|Put|Patch|Delete|get|post|put|patch|delete)(?:Mapping)?\(\s*(?:value\s*=\s*|path\s*=\s*)?/g)) {
    const mark = /^[@[]/.test(m[0]); const value = said.get(m.index + m[0].length);
    if (value === undefined || !(mark ? /^[\w/:.*{}-]*$/ : /^\/[\w/:.*{}-]*$/).test(value) || (mark && /^@/.test(m[0]) && !/Mapping/.test(m[0]))) continue;
    // «r.GET» is a route whoever r is; «x.get» only when x is what routes are hung on.
    if (!mark && !/^Route::/.test(m[0]) && m[1] !== m[1].toUpperCase() && !/^(r|router|app|group|engine|api|routes?|mux|e|g|s|srv|server|v\d)\./i.test(m[0])) continue;
    const open = m.index + m[0].indexOf('(');
    out.push({ name: `${m[1].toUpperCase()} /${value.replace(/^\/|\/$/g, '')}`, kind: 'route', from: m.index + (mark ? 1 : 0), to: closing(code, open), exported: true, open: -1 });
  }
  return out;
}

/** Which names of which files this one uses: { spec, names: { local: imported | '*' } }. */
function jsImports(code, text) {
  const out = [];
  const real = (at) => code[at] === text[at] && code[at].trim();
  const pairs = (body, sep) => Object.fromEntries(body.split(',').map((entry) => entry.trim().replace(/\s*=.*$/, '').split(sep).map((word) => word.trim())).filter(([name]) => new RegExp(`^${NAME}$`).test(name)).map(([name, local]) => [local && new RegExp(`^${NAME}$`).test(local) ? local : name, name]));
  let m;
  const bound = new Set();
  const req = new RegExp(`\\b(?:const|let|var)\\s+(?:(${NAME})|\\{([^}]*)\\})\\s*=\\s*require\\s*\\(\\s*['"]([^'"]+)['"]\\s*\\)(?:\\.(${NAME}))?`, 'g');
  while ((m = req.exec(text))) if (real(m.index)) { bound.add(text.indexOf('require', m.index)); out.push({ spec: m[3], names: m[1] ? { [m[1]]: m[4] || '*' } : pairs(m[2], ':') }); }
  const esm = new RegExp(`\\b(?:import|export)\\s+(?:type\\s+)?([^'"\`;]*?)\\s*\\bfrom\\s*['"]([^'"]+)['"]`, 'g');
  while ((m = esm.exec(text))) {
    if (!real(m.index)) continue;
    const names = {};
    const braces = m[1].match(/\{([^}]*)\}/);
    if (braces) Object.assign(names, pairs(braces[1], /\s+as\s+/));
    const all = m[1].match(new RegExp(`\\*\\s*as\\s+(${NAME})`));
    if (all) names[all[1]] = '*';
    const main = m[1].replace(/\{[^}]*\}/, '').match(new RegExp(`^\\s*(${NAME})`));
    if (main) names[main[1]] = '*';
    out.push({ spec: m[2], names });
  }
  const bare = /\b(?:require|import)\s*\(?\s*['"]([^'"]+)['"]/g;
  while ((m = bare.exec(text))) if (real(m.index) && !bound.has(m.index)) out.push({ spec: m[1], names: {} });
  return out;
}

/* ------------------------------------------------------------ Python */

function pySymbols(code, text = code, strings = []) {
  const lines = code.split('\n');
  const starts = []; let pos = 0;
  for (const line of lines) { starts.push(pos); pos += line.length + 1; }
  const found = [];
  lines.forEach((line, at) => {
    const m = line.match(/^(\s*)(?:async\s+)?(def|class)\s+(\w+)/);
    const open = m && m[2] === 'def' ? code.indexOf('(', starts[at]) : -1;
    if (!m) return;
    let end = at + 1;
    while (end < lines.length && (!lines[end].trim() || lines[end].match(/^\s*/)[0].length > m[1].length)) end += 1;
    while (end > at + 1 && !lines[end - 1].trim()) end -= 1;
    found.push({ name: m[3], kind: m[2] === 'class' ? 'class' : 'function', from: starts[at] + m[1].length, to: end < lines.length ? starts[end] - 1 : code.length, exported: !m[3].startsWith('_'), open });
  });
  // @app.route('/x', methods=['POST']) and @router.post('/x'): the route is the function below.
  const said = new Map(strings.map((entry) => [entry.at, entry.value]));
  const routes = [];
  for (const m of code.matchAll(/^[ \t]*@[\w.]+\.(route|get|post|put|patch|delete)\(\s*/gm)) {
    const address = said.get(m.index + m[0].length); const open = m.index + m[0].lastIndexOf('(');
    const below = found.find((entry) => entry.kind === 'function' && entry.from > m.index);
    if (address === undefined || !/^\/?[\w/:.*{}<>-]*$/.test(address) || !below || /\n\s*(class|def)\s/.test(code.slice(m.index, below.from - 1).replace(/\n\s*async\s+def\s*$/, ''))) continue;
    const end = closing(code, open); const methods = m[1] !== 'route' ? [m[1]] : strings.filter((entry) => entry.at > open && entry.at < end && /^(GET|POST|PUT|PATCH|DELETE)$/i.test(entry.value)).map((entry) => entry.value);
    const path = `/${address.replace(/^\/|\/$/g, '').replace(/<(?:\w+:)?(\w+)>|\{(\w+)(?::[^}]*)?\}/g, (_, a, b) => `:${a || b}`)}`;
    (methods.length ? methods : ['get']).forEach((method, n) => routes.push({ name: `${method.toUpperCase()} ${path}`, kind: 'route', from: m.index + m[0].search(/@/) + n, to: below.to, exported: true, open: -1 }));
  }
  return { found: [...found, ...routes], exports: [] };
}

function pyImports(code) {
  const out = [];
  let m;
  const from = /^[ \t]*from\s+([.\w]+)\s+import\s+\(?([^)\n]+)/gm;
  while ((m = from.exec(code))) out.push({ spec: m[1], names: Object.fromEntries(m[2].split(',').map((entry) => entry.trim().split(/\s+as\s+/)).filter(([name]) => /^\w+$/.test(name)).map(([name, local]) => [local || name, name])) });
  const plain = /^[ \t]*import\s+([\w.]+)(?:\s+as\s+(\w+))?/gm;
  while ((m = plain.exec(code))) out.push({ spec: m[1], names: { [m[2] || m[1].split('.').pop()]: '*' } });
  return out;
}

/* ------------------------------------------------------------ SQL tables */

/** The tables the text creates, with their columns; ALTER and «column helpers» add to them. */
function tablesOf(text, lineAt) {
  const out = [];
  const create = /\bCREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`[]?(?:\w+\.)?(\w+)["`\]]?\s*\(/gi;
  let m;
  while ((m = create.exec(text))) {
    const open = m.index + m[0].length - 1;
    const body = text.slice(open + 1, closing(text, open) - 1).replace(/--[^\n]*/g, '');
    const columns = []; let depth = 0; let piece = '';
    for (const c of `${body},`) {
      if (c === '(') depth += 1; else if (c === ')') depth -= 1;
      if (c === ',' && !depth) {
        const word = piece.trim().match(/^["`[]?(\w+)["`\]]?/)?.[1] || '';
        if (word && !/^(primary|foreign|unique|check|constraint|index|key)$/i.test(word)) columns.push(word);
        piece = '';
      } else piece += c;
    }
    if (columns.length) out.push({ name: m[1], columns, line: lineAt(m.index) });
  }
  // SQLAlchemy: a class that says its table, and its columns.
  for (const model of text.matchAll(/^([ \t]+)__tablename__\s*=\s*['"](\w+)['"]/gm)) {
    const rest = text.slice(model.index); const until = rest.slice(1).search(/^\S/m); const body = until < 0 ? rest : rest.slice(0, until + 1);
    const columns = [...body.matchAll(/^[ \t]+(\w+)\s*(?::[^=\n]+)?=\s*(?:\w+\.)?(?:Column|mapped_column|reference_col)\(/gm)].map((one) => one[1]);
    if (columns.length && !out.some((one) => one.name === model[2])) out.push({ name: model[2], columns, line: lineAt(model.index) });
  }
  const added = [];
  const alter = /\bALTER\s+TABLE\s+["`]?(\w+)["`]?\s+ADD\s+(?:COLUMN\s+)?(?:IF\s+NOT\s+EXISTS\s+)?["`]?(\w+)/gi;
  while ((m = alter.exec(text))) added.push([m[1], m[2]]);
  // ensureColumn(db, 'tabela', 'coluna', 'TEXT …'), and ['tabela', 'coluna', 'TEXT …'] in a list.
  const helper = /['"](\w+)['"]\s*,\s*['"](\w+)['"]\s*,\s*['"`](?:TEXT|INTEGER|REAL|BLOB|NUMERIC|VARCHAR|BOOLEAN|TIMESTAMP|DATE|JSONB?|BIGINT)\b/gi;
  while ((m = helper.exec(text))) added.push([m[1], m[2]]);
  return { tables: out, added };
}

/* ------------------------------------------------------------ one file */

/** The object through which a program hands its shared pieces around. */
const HANDS = /^(ctx|context|contexto|deps|services|servicos)$/;

/** A short mark of a text: the same while nothing but spaces changes. */
const markOf = (text) => crypto.createHash('sha1').update(text.replace(/\s+/g, ' ').trim()).digest('base64').slice(0, 8);

function outlineOf(path, content) {
  const text = String(content || '').slice(0, MAX_FILE_CHARS);
  const breaks = [];
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) breaks.push(i);
  const lineAt = (pos) => { let low = 0; let high = breaks.length; while (low < high) { const mid = (low + high) >> 1; if (breaks[mid] < pos) low = mid + 1; else high = mid; } return low + 1; };
  const out = { path, lines: breaks.length + (text.endsWith('\n') ? 0 : 1), symbols: [], imports: [], test: TEST.test(path) };
  const sql = /__tablename__|CREATE\s+TABLE|ALTER\s+TABLE|['"]\s*,\s*['"`](?:TEXT|INTEGER)/i.test(text) ? tablesOf(text, lineAt) : { tables: [], added: [] };
  if (sql.tables.length) out.tables = sql.tables;
  if (sql.added.length) out.addedColumns = sql.added;
  const cites = new Map();
  for (const m of text.matchAll(/\b[A-Z]{2,6}-\d+(?:\.\d+)*\b/g)) if (!cites.has(m[0])) cites.set(m[0], lineAt(m.index));
  if (cites.size) out.cites = [...cites].slice(0, 200);
  const language = languages.languageOf(path);
  if (language) out.lang = language;
  const about = languages.commentOfFile(text);
  if (about) out.d = about;
  const js = JS.test(path) || MARKUP.test(path);
  const python = PY.test(path);
  if (!js && !python && !language) return out;

  // A page's code is what is in its «script» tags.
  const page = MARKUP.test(path) ? languages.scriptOf(text, path) : { text, loads: [] };
  const other = js || python ? null : languages.read(text, language);
  const { code, strings } = other || mask(page.text, python);
  const { found, exports } = other ? { found: [...other.found, ...routesElsewhere(code, strings)], exports: [] } : js ? jsSymbols(code, page.text, strings) : pySymbols(code, page.text, strings);
  // The same thing caught by two patterns, or a name declared twice: the wider one stays.
  // One-line helpers inside a function are its details, not pieces of it.
  // What is inside a class or an object is always a piece of it.
  const around = [];
  const symbols = found.sort((a, b) => a.from - b.from || b.to - a.to).filter((entry, at, all) => !at || entry.from !== all[at - 1].from)
    .filter((entry) => {
      while (around.length && around[around.length - 1].to <= entry.from) around.pop();
      const home = around[around.length - 1];
      const piece = !home || home.kind === 'class' || home.kind === 'object';
      const kept = entry.kind === 'object' ? !home : entry.kind === 'member' ? piece : piece || entry.kind !== 'function' || lineAt(entry.from) !== lineAt(entry.to - 1);
      if (kept) around.push(entry);
      return kept;
    });
  const stack = [];
  symbols.forEach((entry, at) => {
    while (stack.length && symbols[stack[stack.length - 1]].to <= entry.from) stack.pop();
    entry.parent = stack.length ? stack[stack.length - 1] : -1;
    // Two addresses of one route are neighbours, not one inside the other.
    while (entry.kind === 'route' && entry.parent >= 0 && symbols[entry.parent].kind === 'route' && symbols[entry.parent].to === entry.to) entry.parent = symbols[entry.parent].parent;
    // A function right inside a class is one of its methods, in every language.
    if (entry.kind === 'member' || (entry.kind === 'function' && entry.parent >= 0 && symbols[entry.parent].kind === 'class')) entry.kind = 'method';
    stack.push(at);
  });
  // Go and C++ write a method away from its type: it goes under it all the same.
  symbols.forEach((entry, at) => { const type = entry.owner && entry.parent < 0 ? symbols.findIndex((one) => one.kind === 'class' && one.name === entry.owner) : -1; if (type >= 0 && type < at) { entry.parent = type; entry.kind = 'method'; } });
  out.imports = other ? [] : (js ? jsImports(code, page.text) : pyImports(code)).filter((entry) => js ? /^[.@~]/.test(entry.spec) : true);
  for (const spec of page.loads) out.imports.push({ spec: spec.startsWith('/') ? `./${posix.relative(posix.dirname(path), spec.slice(1))}` : `./${spec.replace(/^\.\//, '')}`, names: {} });
  if (exports.length) out.exports = exports;

  // What each symbol mentions, of the names that can mean something: its file's and its imports'.
  const known = new Set(symbols.map((entry) => entry.name));
  const namespaces = new Set();
  for (const entry of out.imports) for (const [local, imported] of Object.entries(entry.names)) { known.add(local); if (imported === '*') namespaces.add(local); }
  // A type of another file, called by its name: which file it is, only the whole repository knows (joined).
  const far = languages.BY_NAME.has(language) ? new Set() : null;
  // «ctx.avisarDono(…)»: what the server hands to a module instead of being required by it.
  const handed = js ? new Set() : null;
  const uses = symbols.map(() => new Set());
  const loose = new Set();
  const globals = new Set(); const globalUses = new Set();
  const token = new RegExp(`(\\.\\s*)?(${NAME})(?:\\s*\\??\\.\\s*(${NAME}))?`, 'g');
  let m; let next = 0; const open = [];
  while ((m = token.exec(code))) {
    while (next < symbols.length && symbols[next].from <= m.index) { open.push(next); next += 1; }
    while (open.length && symbols[open[open.length - 1]].to <= m.index) open.pop();
    if (/^(window|self|root|globalThis|global)$/.test(m[2]) && m[3]) {
      const after = code.slice(m.index + m[0].length, m.index + m[0].length + 6);
      if (/^\s*=(?!=)/.test(after)) globals.add(m[3]); else globalUses.add(m[3]);
      continue;
    }
    // `this.x()` is the class's own method; any other `.x` belongs to something unknown.
    const own = m[2] === 'this' && m[3] && known.has(m[3]) ? m[3] : '';
    if (handed && !m[1] && m[3] && HANDS.test(m[2]) && !namespaces.has(m[2]) && !known.has(m[3]) && m[3].length > 4 && /^\s*\(/.test(code.slice(m.index + m[0].length, m.index + m[0].length + 3))) {
      handed.add(m[3]);
      (open.length ? uses[open[open.length - 1]] : loose).add(m[3]);
      continue;
    }
    const away = far && !m[1] && !known.has(m[2]) && (/^[A-Z]\w{2,}/.test(m[2]) || /^\s*\(/.test(code.slice(m.index + m[0].length, m.index + m[0].length + 3)) && !m[3] && m[2].length > 3);
    if (!own && (m[1] || !known.has(m[2])) && !away) continue;
    if (away) far.add(m[2]);
    const at = open.length ? open[open.length - 1] : -1;
    if (at >= 0 && symbols[at].name === (own || m[2]) && m.index < symbols[at].from + 60 && !uses[at].size && symbols[at].parent < 0) continue;
    const word = own || ((namespaces.has(m[2]) || away) && m[3] ? `${m[2]}.${m[3]}` : m[2]);
    (at >= 0 ? uses[at] : loose).add(word);
  }
  if (far?.size) out.far = [...far];
  if (handed?.size) out.handed = [...handed];
  const lines = text.split('\n');
  const params = (entry) => { if (!(entry.open >= 0)) return ''; const raw = text.slice(entry.open + 1, closing(code, entry.open) - 1).replace(/\s+/g, ' ').trim(); return raw.length > 90 ? `${raw.slice(0, 89)}…` : raw; };
  out.symbols = symbols.map((entry, at) => ({
    n: entry.name, k: entry.kind, l: lineAt(entry.from), e: lineAt(entry.to - 1), h: markOf(text.slice(entry.from, entry.to)), ...(entry.open >= 0 ? { a: params(entry) } : {}), ...(entry.more ? { m: 1 } : {}),
    ...((said) => (said ? { d: said } : {}))(languages.commentAbove(lines, lineAt(entry.from) - 1, language)), ...(entry.exported ? { x: 1 } : {}), ...(entry.parent >= 0 ? { p: entry.parent } : {}), ...(uses[at].size ? { u: [...uses[at]] } : {}),
  }));
  if (out.d && out.symbols.length && out.symbols[0].d === out.d && !/^\s*(?:\/\*[\s\S]*?\*\/|(?:(?:\/\/|#)[^\n]*\n)+)\s*\n/.test(text.replace(/^#!.*\n/, ''))) delete out.d;
  if (loose.size) out.uses = [...loose];
  if (globals.size) out.globals = [...globals];
  if (globalUses.size) out.globalUses = [...globalUses];
  // Addresses: «/api/x/*/y», kept only when a route answers them (codeIndex).
  out.addresses = strings.filter((entry) => /^[\w*:.-]*(\/[\w*:.-]+)+\/?(\?.*)?$/.test(entry.value) && !/^\.|\.(js|css|png|jpe?g|svg|html|json|md|webp|ico)(\?|$)/i.test(entry.value))
    .map((entry) => { const line = lineAt(entry.at); let at = -1; symbols.forEach((symbol, n) => { if (symbol.from <= entry.at && entry.at < symbol.to) at = n; }); return { v: entry.value.replace(/\?.*$/, ''), l: line, s: at }; });
  // Whom it talks to outside: «https://api.stripe.com/v1» is api.stripe.com.
  const hosts = new Set();
  for (const entry of strings) for (const m of String(entry.value).matchAll(/https?:\/\/((?:[a-z0-9-]+\.)+[a-z]{2,})/gi)) if (hosts.size < 40) hosts.add(m[1].toLowerCase());
  if (hosts.size && !out.test) out.hosts = [...hosts];
  // The names a text about the business can quote: «backup_diario», «agenda.criar», a table. First line where each is written.
  const names = {};
  const quoted = (value, line) => { for (const word of value.match(/\b[a-z][a-z0-9]*(?:[_.][a-z0-9]+)+\b/g) || []) if (!names[word] && !/\.(js|css|html|json|md|png|jpe?g|svg|webp|pt|com|org|net|io|eu)$/.test(word) && Object.keys(names).length < 150) names[word] = line; };
  for (const entry of strings) if (entry.value.length < 4000) quoted(entry.value, lineAt(entry.at));
  if (Object.keys(names).length) out.names = names;
  return out;
}

/* ------------------------------------------------------------ the repository */

const segments = (address) => address.replace(/^[a-z]+:\/\/[^/]+/i, '').split('/').filter(Boolean).map((part) => (/^[:*]|\*/.test(part) ? '*' : part));

/** Whether a called address is this route: whole, or its last two or more parts. */
function answers(route, address) {
  if (address.length > route.length || !address.length) return false;
  const tail = route.slice(route.length - address.length);
  const same = tail.every((part, at) => part === address[at] || part === '*' || (address[at] === '*' && at === 0));
  const words = address.filter((part, at) => part !== '*' && tail[at] === part).length;
  return same && words > 0 && (address.length === route.length || words > 1);
}

const ENDINGS = ['', '.js', '.ts', '.tsx', '.jsx', '.mjs', '.cjs', '.vue', '.svelte', '.py', '/index.js', '/index.ts', '/index.tsx', '/__init__.py'];

/** Pure: the files' text in, one small index out (imports and addresses already resolved). */
function codeIndex(files, options) { return joined(files.map((file) => outlineOf(file.path, file.content)), options); }

function joined(outlines, { paths = [], truncated = false, copies = [] } = {}) {
  const known = new Map(outlines.map((entry, at) => [entry.path, at]));
  const routes = [];
  outlines.forEach((entry, f) => entry.symbols.forEach((symbol, s) => { if (symbol.k === 'route') { const [method, address] = symbol.n.split(' '); routes.push({ f, s, method, parts: segments(address) }); } }));
  // Swift, Kotlin, Java…: a name only one file declares is that file's.
  const declared = new Map();
  outlines.forEach((entry, f) => { if (languages.BY_NAME.has(entry.lang) && !entry.test) for (const symbol of entry.symbols) if (symbol.p === undefined && symbol.k !== 'method' && !symbol.m) declared.set(symbol.n, declared.has(symbol.n) && declared.get(symbol.n) !== f ? -1 : f); });
  // What is handed around: the one file that has a function with that name. Two files with it, and nothing is said.
  const shared = new Map(); const wanted = new Set(outlines.flatMap((entry) => (entry.test ? [] : entry.handed || [])));
  if (wanted.size) outlines.forEach((entry, f) => { if (!entry.test && JS.test(entry.path)) for (const symbol of entry.symbols) if (wanted.has(symbol.n) && symbol.k !== 'route') shared.set(symbol.n, shared.has(symbol.n) && shared.get(symbol.n) !== f ? -1 : f); });
  const tables = []; const added = [];
  for (const entry of outlines) {
    const near = new Map();
    if (entry.handed) {
      const lost = new Set();
      for (const name of entry.handed) { const f = shared.get(name); if (f >= 0 && outlines[f] !== entry) near.set(name, f); else lost.add(name); }
      const keep = (list) => list.filter((use) => !lost.has(use));
      for (const symbol of entry.symbols) if (symbol.u) { symbol.u = keep(symbol.u); if (!symbol.u.length) delete symbol.u; }
      if (entry.uses) { entry.uses = keep(entry.uses); if (!entry.uses.length) delete entry.uses; }
      delete entry.handed;
    }
    for (const name of entry.far || []) { const f = declared.get(name); if (f >= 0 && outlines[f] !== entry && outlines[f].lang === entry.lang) near.set(name, f); }
    if (entry.far) {
      const own = new Set(entry.symbols.map((symbol) => symbol.n));
      const keep = (list) => list.filter((use) => own.has(use) || own.has(use.split('.')[0]) || near.has(use.split('.')[0]));
      for (const symbol of entry.symbols) if (symbol.u) { symbol.u = keep(symbol.u); if (!symbol.u.length) delete symbol.u; }
      if (entry.uses) { entry.uses = keep(entry.uses); if (!entry.uses.length) delete entry.uses; }
      delete entry.far;
    }
    entry.imports = entry.imports.map(({ spec, names }) => {
      let target = resolveImport(entry.path, spec);
      let ending = target && ENDINGS.find((suffix) => known.has(`${target}${suffix}`));
      // «from app.core import x» and «@/ui/button» start at the app's own folder, which may be inside another: «backend/app/core».
      if (target && ending === undefined && !/^\./.test(spec)) for (let dir = posix.dirname(entry.path); dir && dir !== '.' && ending === undefined; dir = posix.dirname(dir)) {
        ending = ENDINGS.find((suffix) => known.has(`${dir}/${target}${suffix}`));
        if (ending !== undefined) target = `${dir}/${target}`;
      }
      return ending === undefined || ending === '' && !known.has(target) ? null : { to: known.get(`${target}${ending}`), names };
    }).filter((item) => item && item.to !== undefined);
    for (const [name, to] of near) { const had = entry.imports.find((item) => item.to === to); if (had) had.names[name] = name; else entry.imports.push({ to, names: { [name]: name } }); }
    const calls = [];
    for (const { v, l, s } of entry.addresses || []) {
      const parts = segments(v);
      for (const route of routes) if (outlines[route.f] !== entry && answers(route.parts, parts) && !calls.some((call) => call.f === route.f && call.t === route.s && call.s === s)) calls.push({ f: route.f, t: route.s, l, s });
    }
    if (calls.length) entry.http = calls;
    // An address written in the code, whoever answers it: a table of routes has no «app.get» to read.
    const written = (entry.addresses || []).filter(({ v }) => segments(v).some((part) => part !== '*')).slice(0, 300).map(({ v, l, s }) => [v, l, s]);
    if (written.length && !entry.test) entry.adr = written;
    if (entry.test) delete entry.names;
    delete entry.addresses;
    if (!entry.test) for (const table of entry.tables || []) tables.push({ ...table, file: entry.path });
    if (!entry.test) added.push(...(entry.addedColumns || []));
    delete entry.tables; delete entry.addedColumns;
  }
  for (const [name, column] of added) for (const table of tables) if (table.name.toLowerCase() === name.toLowerCase() && !table.columns.includes(column)) table.columns.push(column);
  return { files: outlines, tables, paths: paths.filter((path) => !known.has(path)), truncated, copies };
}

/** Reads the repository, one file at a time so the server keeps answering, through the project's reader (working copy or Git host). */
async function buildCodeIndex(reader) {
  const local = reader.kind === 'local';
  const all = (await reader.listTree('', { limit: 20000 })).map(String).filter((path) => !/(^|\/)(node_modules|vendor|dist|build|out|target|\.[^/]+|__pycache__|coverage)\//.test(path) && !/^(yourlab|openspec)\//.test(path));
  // «server 2.js» beside «server.js»: copies a Mac or a sync tool leaves, not the project's code.
  const names = new Set(all);
  const copies = all.filter((path) => INDEXED.test(path) && / \d+(\.[a-z.]+)$/i.test(path) && names.has(path.replace(/ \d+(\.[a-z.]+)$/i, '$1')));
  const sources = all.filter((path) => INDEXED.test(path) && !/\.min\.[a-z]+$/.test(path) && !copies.includes(path));
  // Over a Git host each file is one call; tests come last, they are the least needed.
  const limit = local ? 2000 : 600;
  const wanted = sources.sort((a, b) => TEST.test(a) - TEST.test(b) || (a < b ? -1 : 1)).slice(0, limit);
  const outlines = await emParalelo(wanted, async (path) => { const outline = outlineOf(path, await Promise.resolve(reader.readFile(path)).catch(() => '')); await new Promise(setImmediate); return outline; });
  const manifests = await emParalelo(all.filter((path) => MANIFEST.test(path)).slice(0, 12), async (path) => manifestOf(path, await Promise.resolve(reader.readFile(path)).catch(() => '')));
  return { ...joined(outlines, { paths: all, truncated: sources.length > wanted.length, copies }), manifests: manifests.filter((entry) => entry.deps.length) };
}

/** What a folder says it needs: package.json, requirements.txt… Names only. */
const MANIFEST = /(^|\/)(package\.json|requirements[\w-]*\.txt|pyproject\.toml|Pipfile|go\.mod|Gemfile|composer\.json|Cargo\.toml|pubspec\.yaml)$/;
function manifestOf(path, content) {
  const text = String(content || '');
  if (/\.json$/.test(path)) {
    try { const json = JSON.parse(text); return { path, deps: Object.keys({ ...json.dependencies, ...json.require }), dev: Object.keys(json.devDependencies || {}) }; } catch { return { path, deps: [] }; }
  }
  const pattern = /requirements|Pipfile/.test(path) ? /^\s*([A-Za-z][\w.-]*)/gm : /go\.mod$/.test(path) ? /^\s*(?:require\s+)?([\w.-]+\.[\w./-]+)\s+v/gm : /Gemfile$/.test(path) ? /^\s*gem\s+['"]([\w-]+)/gm : /^\s*['"]?([A-Za-z][\w-]*)['"]?(?:\[[\w,-]+\])?\s*(?:=|:|[<>~^!]|['",]|$)/gm;
  return { path, deps: [...new Set([...text.matchAll(pattern)].map((m) => m[1]))].slice(0, 200) };
}

module.exports = { INDEXED, manifestOf, markOf, mask, outlineOf, codeIndex, buildCodeIndex, answers, segments };
