/**
 * The other languages, down to the function: Swift, Kotlin, Java, C#, Go, Dart, PHP, Rust, C and C++
 * (whose blocks close with a brace), Ruby (whose blocks close with «end»), shell and SQL. Also the
 * comment above a function, in any language: it is the first thing that says what the function does.
 *
 * Read from the text, nothing is run. Pure: lib/code-outline.js calls it for each file.
 * ponytail: patterns, not a compiler: a declaration split in an unusual way may be missed, never invented.
 */
const LANGUAGES = [
  ['JavaScript', /\.(js|mjs|cjs|jsx)$/i], ['TypeScript', /\.(ts|tsx|mts|cts)$/i], ['Vue', /\.vue$/i], ['Svelte', /\.svelte$/i], ['Python', /\.py$/i], ['Swift', /\.swift$/i], ['Kotlin', /\.kts?$/i],
  ['Java', /\.java$/i], ['C#', /\.cs$/i], ['Go', /\.go$/i], ['Dart', /\.dart$/i], ['PHP', /\.php$/i], ['Rust', /\.rs$/i], ['C', /\.(c|h)$/i], ['C++', /\.(cc|cpp|cxx|hpp|hh)$/i],
  ['Ruby', /\.rb$/i], ['Shell', /\.(sh|bash|zsh)$/i], ['SQL', /\.sql$/i], ['HTML', /\.html?$/i], ['CSS', /\.(css|scss|sass|less)$/i],
];
const languageOf = (path) => LANGUAGES.find(([, re]) => re.test(path))?.[0] || '';
const BRACES = new Set(['Swift', 'Kotlin', 'Java', 'C#', 'Go', 'Dart', 'PHP', 'Rust', 'C', 'C++', 'Shell']);
const HASH = new Set(['PHP', 'Ruby', 'Shell']);
const TRIPLE = new Set(['Swift', 'Kotlin', 'Java', 'C#', 'Dart']);
/** Where a file reaches another by the name of a type, without importing the file. */
const BY_NAME = new Set(['Swift', 'Kotlin', 'Java', 'C#', 'Go', 'Dart', 'PHP', 'Rust', 'C++', 'Ruby']);

/** Strings and comments blanked, same length and same lines (see mask in lib/code-outline.js). */
function blankWords(text, language) {
  const out = text.split('');
  const strings = [];
  const blank = (from, to) => { for (let i = from; i < Math.min(to, text.length); i += 1) if (out[i] !== '\n') out[i] = ' '; };
  const until = (mark, from) => { const end = text.indexOf(mark, from); return end < 0 ? text.length : end + mark.length; };
  const slashes = !['Ruby', 'Shell', 'SQL'].includes(language);
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if ((slashes && text.startsWith('//', i)) || (HASH.has(language) && c === '#' && !(language === 'Shell' && /[\w${"]/.test(text[i - 1] || '')) && !text.startsWith('#[', i)) || (language === 'SQL' && text.startsWith('--', i))) { let end = text.indexOf('\n', i); if (end < 0) end = text.length; blank(i, end); i = end; continue; }
    if ((slashes || language === 'SQL') && text.startsWith('/*', i)) { const end = until('*/', i + 2); blank(i, end); i = end; continue; }
    if (language === 'Ruby' && text.startsWith('=begin', i) && (!i || text[i - 1] === '\n')) { const end = until('\n=end', i); blank(i, end); i = end; continue; }
    const triple = TRIPLE.has(language) && ['"""', "'''"].find((mark) => text.startsWith(mark, i));
    if (triple) { const end = until(triple, i + 3); strings.push({ at: i, value: text.slice(i + 3, end - 3) }); blank(i, end); i = end; continue; }
    if (c === '`' && language === 'Go') { const end = until('`', i + 1); strings.push({ at: i, value: text.slice(i + 1, end - 1) }); blank(i, end); i = end; continue; }
    // A Rust lifetime ('a) is not a character.
    if (c === '"' || (c === "'" && !(language === 'Rust' && !/^'(\\.|[^\\])'/.test(text.slice(i, i + 4))))) {
      const lines = ['PHP', 'Shell', 'Ruby', 'SQL', 'Rust'].includes(language);
      let end = i + 1;
      while (end < text.length && text[end] !== c && (lines || text[end] !== '\n')) end += text[end] === '\\' && !(language === 'Shell' && c === "'") ? 2 : 1;
      strings.push({ at: i, value: text.slice(i + 1, end) });
      blank(i + 1, end); i = end + 1; continue;
    }
    i += 1;
  }
  return { code: out.join(''), strings };
}

function closing(code, at) {
  const open = code[at]; const close = { '(': ')', '{': '}', '[': ']' }[open];
  let depth = 0;
  for (let i = at; i < code.length; i += 1) { if (code[i] === open) depth += 1; else if (code[i] === close) { depth -= 1; if (!depth) return i + 1; } }
  return code.length;
}

const WORDS = new Set('if else for foreach while do switch case catch return throw new when guard using lock fixed sizeof typeof assert super this await yield in is as not and or match loop unsafe defer select range synchronized try elseif print echo isset empty array list die exit require include sizeof defined delete operator'.split(' '));
const TYPES = {
  Swift: 'class|struct|enum|protocol|extension|actor', Kotlin: 'class|interface|object', Java: 'class|interface|enum|record', 'C#': 'class|interface|struct|enum|record', Dart: 'class|mixin|extension|enum',
  PHP: 'class|interface|trait|enum', Rust: 'struct|enum|trait|impl|mod', C: 'struct|enum|union', 'C++': 'class|struct|enum|union|namespace',
};
/** The word that opens a function, where the language has one. */
const KEYWORD = {
  Swift: /\bfunc\s+([\w`]+|[-+*/<>=!&|^~%]+)\s*(?:<[^({]*>)?\s*\(|\b(init)[?!]?\s*(?:<[^({]*>)?\(/g,
  Kotlin: /\bfun\s+(?:<[^({]*>\s*)?(?:[\w<>?,. ]+\.)?([\w`]+)\s*\(/g,
  Go: /\bfunc\s*(?:\(\s*\w*\s*\*?\s*([\w]+)[^)]*\)\s*)?(\w+)\s*(?:\[[^\]]*\])?\s*\(/g,
  PHP: /\bfunction\s+&?\s*(\w+)\s*\(/g,
  Rust: /\bfn\s+(\w+)\s*(?:<[^({]*>)?\s*\(/g,
  Shell: /(?:^|\n)[ \t]*(?:function\s+)?([\w:-]+)\s*\(\)\s*(?=\{|\n\s*\{)/g,
};

/** Where the body that follows the parameters ends, or 0 when there is none (a promise, an abstract method). */
function bodyEnd(code, after, language) {
  for (let i = after; i < Math.min(code.length, after + 600); i += 1) {
    const c = code[i];
    if (c === '{') return closing(code, i);
    if (c === ';' || c === '}') return 0;
    if (c === '(' || c === '[') { i = closing(code, i) - 1; continue; }
    if (c === '=' && language === 'Kotlin') { let end = i + 1; let depth = 0; while (end < code.length && !(depth === 0 && code[end] === '\n' && !/^\s*[.?:&|+*]/.test(code.slice(end + 1, end + 80)) && code.slice(i + 1, end).trim())) { if ('({['.includes(code[end])) depth += 1; else if (')}]'.includes(code[end])) { if (!depth) break; depth -= 1; } end += 1; } return end; }
    if (c === '=' && code[i + 1] === '>' && ['Dart', 'C#'].includes(language)) { let end = i + 2; while (end < code.length && code[end] !== ';') { if ('({['.includes(code[end])) end = closing(code, end); else end += 1; } return Math.min(code.length, end + 1); }
    if (c === '=' && !['Rust', 'C++', 'Swift'].includes(language)) return 0;
    if (c === '\n' && /^\s*(?:(?:public|private|internal|open|fileprivate|override|static|abstract|suspend|mutating|@\w+)\s+)*(?:func|fun|fn|var|val|let|case|init|class|struct)\b/.test(code.slice(i, i + 160))) return 0;
  }
  return 0;
}

function braceSymbols(code, language) {
  const found = [];
  const add = (name, kind, from, to, extra = {}) => { if (name && to > from) found.push({ name: name.replace(/`/g, ''), kind, from, to, exported: true, ...extra }); };
  const each = (re, take) => { const pattern = new RegExp(re.source, 'g'); let m; while ((m = pattern.exec(code))) take(m); };
  const lineStart = (at) => { const start = code.lastIndexOf('\n', at - 1) + 1; return start + code.slice(start).match(/^\s*/)[0].length; };
  const hidden = (at) => /\b(private|fileprivate)\b/.test(code.slice(lineStart(at), at));

  if (TYPES[language]) {
    each(new RegExp(`\\b(${TYPES[language]})\\s+(?:class\\s+)?(?:<[^{>]*>\\s*)?(\\w+(?:(?:\\.|::)\\w+)*)`), (m) => {
      const name = m[2];
      if (/^(var|let|func|fun|val|class|constructor|on)$/.test(name) || /[.\w]$/.test(code.slice(0, m.index).slice(-1)) || (language === 'Swift' && m[1] === 'class' && /^(var|func|let)$/.test(name))) return;
      let end = 0; let real = name;
      for (let i = m.index + m[0].length; i < Math.min(code.length, m.index + 900); i += 1) {
        if (code[i] === '{') { end = closing(code, i); if (m[1] === 'impl') { const whose = code.slice(m.index, i).match(/\bfor\s+([\w:]+)/); if (whose) real = whose[1]; } break; }
        if (code[i] === ';' || code[i] === '}' || (code[i] === ')' && !'Kotlin Java C# Dart Rust'.includes(language))) break;
        if (code[i] === '(' || code[i] === '[') { i = closing(code, i) - 1; if (['Kotlin', 'C#', 'Java'].includes(language)) end = i + 1; continue; }
        if (code[i] === '\n' && /^\s*(?:(?:public|private|internal|open|data|sealed|abstract|final|static|override|@\w+)\s+)*(?:fun|val|var|class|interface|object|func|struct|enum|import|let)\b/.test(code.slice(i, i + 160))) break;
      }
      if (end) add(real, 'class', lineStart(m.index), end, { exported: !hidden(m.index), more: m[1] === 'extension' || m[1] === 'impl' });
    });
  }
  if (language === 'Go') each(/\btype\s+(\w+)\s+(?:struct|interface)\s*\{/, (m) => add(m[1], 'class', m.index, closing(code, m.index + m[0].length - 1), { exported: /^[A-Z]/.test(m[1]) }));

  if (KEYWORD[language]) {
    each(KEYWORD[language], (m) => {
      const owner = language === 'Go' ? m[1] || '' : '';
      const name = language === 'Go' ? m[2] : m[1] || m[2];
      const open = language === 'Shell' ? code.indexOf('(', m.index) : m.index + m[0].length - 1;
      const end = bodyEnd(code, closing(code, open), language);
      const from = lineStart(m.index + m[0].search(/\S/));
      if (end) add(name, owner ? 'method' : 'function', from, end, { owner, open, exported: language === 'Go' ? /^[A-Z]/.test(name) : !hidden(m.index) });
    });
    // SwiftUI: «var body: some View { … }» is where the screen is written.
    if (language === 'Swift') each(/\bvar\s+(\w+)\s*:\s*[^={\n]+\{/, (m) => { const open = m.index + m[0].length - 1; const end = closing(code, open); if (code.slice(open, end).split('\n').length > 3 && !/^\{\s*(get|set|willSet|didSet)\b/.test(code.slice(open, open + 60))) add(m[1], 'function', lineStart(m.index), end, { exported: !hidden(m.index) }); });
    return found;
  }
  // Java, C#, Dart, C, C++: «type name(…) {», or a constructor with the name of its class.
  const classes = new Set(found.map((entry) => entry.name));
  each(/(?:^|[;{}\n])[ \t]*((?:(?:@\w+(?:\([^)]*\))?|\[[^\]\n]*\]|[\w:]+(?:\s*<[^;{}()=]*>)?(?:\[\])*[?*&]*|\*+|&+)[ \t\n]*[ \t\n*&]+)*?)(~?[A-Za-z_][\w:.]*)\s*(?:<[^;{}()=]*>)?\s*\(/, (m) => {
    const name = m[2];
    const before = m[1].trim();
    const last = name.split(/::|\./).pop().replace('~', '');
    const words = before.split(/[^\w#]+/).filter(Boolean);
    if (WORDS.has(last) || words.some((word) => WORDS.has(word) && word !== 'operator') || (!before && !classes.has(last) && !classes.has(name.split('.')[0]))) return;
    if (!before && language !== 'C++' && !classes.has(name.split('.')[0])) return;
    const open = m.index + m[0].length - 1;
    const end = bodyEnd(code, closing(code, open), language);
    const from = m.index + m[0].search(/[^\s;{}]/);
    if (end) add(last, 'function', from, end, { open, owner: name.includes('::') ? name.split('::').slice(-2)[0] : '', exported: !/\b(private|protected)\b/.test(before) && !(language === 'Dart' && last.startsWith('_')) && !(/^C/.test(language) && /\bstatic\b/.test(before) && language !== 'C#') });
  });
  return found;
}

/** Ruby: «def» and «class» up to the «end» in the same column. */
function rubySymbols(code) {
  const lines = code.split('\n');
  const starts = []; let pos = 0;
  for (const line of lines) { starts.push(pos); pos += line.length + 1; }
  const found = [];
  lines.forEach((line, at) => {
    const m = line.match(/^(\s*)(def|class|module)\s+(?:self\.)?([\w:]+[?!=]?)/);
    if (!m) return;
    let end = at;
    if (!/\bend\s*$/.test(line)) { end = at + 1; while (end < lines.length && !new RegExp(`^${m[1]}end\\b`).test(lines[end])) end += 1; }
    if (end >= lines.length) return;
    const open = line.indexOf('(');
    found.push({ name: m[3], kind: m[2] === 'def' ? 'function' : 'class', from: starts[at] + m[1].length, to: starts[end] + lines[end].length, exported: true, ...(m[2] === 'def' && open > 0 ? { open: starts[at] + open } : {}) });
  });
  return found;
}

/** SQL: what the database runs by itself. The tables are read apart (tablesOf). */
function sqlSymbols(code, text) {
  const found = [];
  const re = /\bCREATE\s+(?:OR\s+REPLACE\s+)?(FUNCTION|PROCEDURE|TRIGGER|VIEW)\s+(?:IF\s+NOT\s+EXISTS\s+)?["`[]?(?:\w+\.)?(\w+)/gi;
  let m;
  while ((m = re.exec(code))) {
    const rest = text.slice(m.index);
    const quoted = rest.match(/\$(\w*)\$[\s\S]*?\$\1\$[^;]*;?/);
    const next = rest.slice(10).search(/\bCREATE\s+/i);
    const end = quoted && (next < 0 || quoted.index < next + 10) ? quoted.index + quoted[0].length : /^(TRIGGER|PROCEDURE)/i.test(m[1]) && /\bEND\s*;/i.test(rest) ? rest.search(/\bEND\s*;/i) + 4 : (rest.indexOf(';') < 0 ? rest.length : rest.indexOf(';') + 1);
    found.push({ name: m[2], kind: 'function', from: m.index, to: m.index + end, exported: true });
  }
  return found;
}

/** { code, strings, found }: what lib/code-outline.js needs of a file in one of these languages. */
function read(text, language) {
  const { code, strings } = blankWords(text, language);
  const found = BRACES.has(language) ? braceSymbols(code, language) : language === 'Ruby' ? rubySymbols(code) : language === 'SQL' ? sqlSymbols(code, text) : [];
  return { code, strings, found };
}

/** A page's own code: everything but what is between «script» tags blanked, and the files it loads. */
function scriptOf(text, path) {
  const page = /\.html?$/i.test(path);
  const out = text.replace(/[^\n]/g, ' ').split('');
  const loads = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(text))) {
    const src = m[1].match(/\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
    if (src) { if (!/^(?:[a-z]+:)?\/\//i.test(src)) loads.push(src.replace(/[?#].*$/, '')); continue; }
    if (/\btype\s*=\s*["'](?!module|text\/javascript|application\/javascript)/i.test(m[1])) continue;
    const at = m.index + m[0].indexOf('>') + 1;
    for (let i = 0; i < m[2].length; i += 1) out[at + i] = m[2][i];
  }
  return { text: out.join(''), loads: page ? loads : [] };
}

/* ------------------------------------------------------------ what the code says of itself */

const NOISE = /^(?:eslint|prettier|istanbul|@ts-|ts-|tslint|c8 |noqa|type:|pylint|swiftlint|MARK:|TODO|FIXME|global |#region|#endregion|!|ponytail:)/i;
/** The words of a comment: no marks, no tags, no dividers; the first two sentences. */
function words(raw, max = 240) {
  const lines = raw.split('\n').map((line) => line.replace(/^\s*(?:\/\*+|\*+\/|\*(?!\*)|\/{2,}!?|#+|--)?\s?/, '').replace(/\*+\/\s*$/, '').replace(/<\/?[a-z]+[^>]*>/gi, ' ').trim());
  const kept = [];
  for (const line of lines) {
    if (/^@(param|returns?|throws|see|author|since|type|template|example|default)\b|^[-:]\s*(Parameters?|Returns?|Throws)\b|^:(param|return)/i.test(line)) break;
    if (NOISE.test(line) || /^[-=*_#~\s]{3,}$/.test(line)) continue;
    kept.push(line.replace(/^@\w+\s*/, '').replace(/\s@(?:param|returns?|throws|see|author|since|type)\b.*$/, '').replace(/^[-=*#~]{3,}\s*|\s*[-=*#~]{3,}$/g, ''));
  }
  const text = kept.join(' ').replace(/\s+/g, ' ').trim();
  if (text.length < 4 || /[;{}]\s*$/.test(text)) return '';
  const phrases = text.match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*(?:\s|$)/g) || [text];
  const short = phrases.slice(0, 2).join('').trim();
  return short.length > max ? `${short.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : short;
}

/** The comment right above a line (its decorators in between), or the first text of a Python body. */
function commentAbove(lines, at, language = '') {
  if (language === 'Python') {
    let next = at; let open = 0;
    do { open += (lines[next].match(/[([{]/g) || []).length - (lines[next].match(/[)\]}]/g) || []).length; next += 1; } while (open > 0 && next < lines.length && next < at + 30);
    const quote = /:\s*(#.*)?$/.test(lines[next - 1]) && (lines[next] || '').match(/^\s*[rbu]?("""|''')/i)?.[1];
    if (quote) { const body = lines.slice(next, next + 30).join('\n').replace(/^\s*[rbu]?("""|''')/i, ''); return words(body.split(quote)[0].split(/\n\s*\n/)[0]); }
  }
  let end = at - 1;
  while (end >= 0 && /^\s*(@[\w.]+(\(.*\))?|#\[.*\]|\[[A-Z]\w*.*\])\s*$/.test(lines[end])) end -= 1;
  if (end < 0) return '';
  if (/\*\/\s*$/.test(lines[end])) { let start = end; while (start > 0 && !/\/\*/.test(lines[start])) start -= 1; return /^\s*\/\*/.test(lines[start]) ? words(lines.slice(start, end + 1).join('\n')) : ''; }
  const mark = lines[end].match(/^\s*(\/{2,}|#(?!\[|!)|--)/)?.[1]?.[0];
  if (!mark || (mark === '#' && language !== 'Python' && !HASH.has(language)) || (mark === '-' && language !== 'SQL')) return '';
  let start = end;
  while (start > 0 && new RegExp(`^\\s*${mark === '/' ? '\\/\\/' : mark === '#' ? '#(?!!)' : '--'}`).test(lines[start - 1])) start -= 1;
  return words(lines.slice(start, end + 1).join('\n'));
}

/** What the file says it is, at its top: only when it is a note of the file, and not of its first function. */
function commentOfFile(text) {
  const top = text.slice(0, 6000).replace(/^\uFEFF?(?:#!.*\n)?\s*(?:<!doctype[^>]*>\s*)?(?:['"]use strict['"];?\s*)?(?:<\?php\s*)?/i, '');
  const block = top.match(/^\/\*[\s\S]*?\*\/|^<!--[\s\S]*?-->|^("""|''')[\s\S]*?\1/)?.[0];
  if (block) return words(block.replace(/^<!--|-->$/g, '').replace(/^("""|''')|("""|''')$/g, ''));
  const lines = top.split('\n');
  let end = 0;
  while (end < lines.length && /^\s*(\/\/|#(?!include|define|import|if|pragma)|--)/.test(lines[end])) end += 1;
  return end ? words(lines.slice(0, end).join('\n')) : '';
}

module.exports = { LANGUAGES, languageOf, BY_NAME, read, scriptOf, words, commentAbove, commentOfFile, closing };
