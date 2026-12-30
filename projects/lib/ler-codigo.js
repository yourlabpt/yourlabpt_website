/**
 * Reading a repository down to its parts, with proof: what the platform does when a person asks to
 * synchronise. The code index in (lib/code-outline.js), facts out: the applications, the parts of
 * each one, who uses whom and how many times, the services outside, and what will make change hard.
 *
 * Three rules keep it true, whatever the repository:
 *   - every file belongs to one part, and to one only;
 *   - an arrow is a count of real uses, never an impression;
 *   - what a person already grouped and named stays, while its files exist and nobody shares them.
 *
 * Pure: no network, no AI, the same answer every time. Names and sentences in plain words come after,
 * from lib/packs-leitura.js, over these same parts.
 */
const Blocos = require('../public/code-blocks');

const lista = (v) => (Array.isArray(v) ? v : []);
const liso = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const base = (p) => String(p).split('/').pop();
const semFim = (p) => base(p).replace(/\.[a-z]+$/i, '');
const pastaDe = (p) => String(p).split('/').slice(0, -1).join('/');
const dentro = (f, p) => p === '' || f === p || f.startsWith(`${p}/`);
/** «article-comments», «ArticleComments» → [article, comments]. */
const palavras = (t) => String(t).replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9\u00C0-\u017F]+/).map(liso).filter(Boolean);
/** «articles», «article»: a mesma coisa. Também «sessões» e «sessão», que ficam com as mesmas cinco letras. */
const raiz = (p) => (p.length > 5 ? p.slice(0, 5) : p.replace(/s$/, ''));

// Palavras que dizem que camada é, e não de que se trata.
const CAMADA = new Set('src source lib libs app apps server client backend frontend api web www public static assets js ts jsx tsx css scss dist core base common shared comum partilhado utils util helpers helper support tools misc config configs configuration settings types typings interfaces constants middleware middlewares controller controllers model models service services servico servicos route routes router routers rota rotas view views handler handlers schema schemas esquema repository repositories store stores dao dto entity entities entidades component components componentes container containers hooks context contexts provider providers layout layouts page pages screen screens ecra ecras module modules modulos modulo feature features domain domains dominio dominios package packages main index start arranque principal init setup db database migrations migration validation validations validator validators serializer serializers template templates i18n locale locales styles style theme form forms admin_static machines reducers actions selectors queries mutations resolvers fragments v1 v2 error errors log logs logger logging seed seeds icon icons svg logo image images img font fonts button modal dialog list item empty skeleton alert create get set use new edit update delete remove add make with sign test tests spec prod dev env plugin plugins extension extensions exception exceptions constant enum enums async catch pick loading opengraph sitemap robots favicon versions unit nullable'.split(' '));
const DE_MODULOS = /^(modulos?|modules?|features?|domains?|dominios?|areas?|ecras?|screens?|pages?|views?|routes?|rotas|apps?|bounded-?contexts?|packages)$/i;
const DO_BROWSER = /^(public|static|client|web|frontend|front|www|ui|site|browser|mobile|ios|android)$/i;
const DO_SERVIDOR = /^(server|servidor|api|backend|back|functions|workers?|worker)$/i;
const GUIOES = /^(scripts?|bin|tools?|ci|hack|ops|devops|deploy|benchmarks?)$/i;
const SACO = /^(lib|libs|src|source|utils?|helpers?|common|shared|support|misc|internal|pkg|js|ts)$/i;
const FORA = /(^|\/)(docs?|examples?|fixtures?|mocks?|__mocks__|stories|storybook|e2e|cypress|playwright|test-utils|generated|vendor|third_party|boilerplates?)\/|\.(config|conf|stories|d)\.[a-z]+$|(^|\/)\.[^/]+$|(^|\/)(Gruntfile|gulpfile|webpack[\w.]*|jest[\w.]*|babel[\w.]*)\.[a-z]+$/i;
const DE_BD = /^(db|database|base-?dados|bd|sqlite-?store|connection|conexao|prisma|data-?source|extensions)$/i;

/** Os serviços que se reconhecem pelo endereço ou pela biblioteca. O resto é a IA que diz, ou ninguém. */
const SERVICOS = [
  ['stripe', 'Stripe', 'pagamentos', /(^|\.)stripe\.com$/, /^stripe$|^@stripe\//], ['paypal', 'PayPal', 'pagamentos', /(^|\.)paypal\.com$/, /paypal/], ['invoicexpress', 'InvoiceXpress', 'faturas certificadas', /invoicexpress/, /invoicexpress/],
  ['meta', 'Meta', 'Facebook, Instagram, WhatsApp', /^(graph|api)\.(facebook|instagram)\.com$|^graph\.facebook\.com$|whatsapp/, /whatsapp|facebook/], ['telegram', 'Telegram', 'mensagens', /^api\.telegram\.org$/, /telegram|telegraf/],
  ['google', 'Google', 'contas e serviços Google', /(^|\.)googleapis\.com$|^accounts\.google\.com$/, /^googleapis$|^google-auth-library$|^@google-cloud\//], ['microsoft', 'Microsoft', 'contas e serviços Microsoft', /^(login\.microsoftonline|graph\.microsoft)\.com$/, /^@azure\/|msal/],
  ['modelos-ia', 'Modelos de IA', 'respostas e textos', /^api\.(openai|anthropic|deepinfra|mistral|groq|cohere)\.(com|ai)$|openrouter\.ai$|^generativelanguage\.googleapis\.com$/, /^openai$|^@anthropic-ai\/|^anthropic$|langchain|^@ai-sdk\//],
  ['email', 'Servidor de email', 'envio de emails', /(^|\.)(sendgrid|mailgun|postmarkapp|resend|brevo)\.(com|net)$/, /^nodemailer$|sendgrid|mailgun|^resend$|flask-mail/i], ['twilio', 'Twilio', 'SMS e chamadas', /twilio\.com$/, /^twilio$/],
  ['aws', 'AWS', 'ficheiros e serviços na nuvem', /amazonaws\.com$/, /^aws-sdk$|^@aws-sdk\/|^boto3$/], ['cloudflare', 'Cloudflare', 'rede e domínios', /^api\.cloudflare\.com$/, /^cloudflare$|wrangler/], ['openprovider', 'Openprovider', 'registo de domínios', /openprovider/, /openprovider/],
  ['github', 'GitHub', 'repositórios', /^api\.github\.com$/, /^@octokit\//], ['gitlab', 'GitLab', 'repositórios', /^gitlab\.com$/, /^@gitbeaker\//], ['slack', 'Slack', 'mensagens da equipa', /^(api|hooks)\.slack\.com$/, /^@slack\//], ['shopify', 'Shopify', 'loja', /shopify\.com$/, /shopify/],
  ['auth0', 'Auth0', 'entrada na conta', /auth0\.com$/, /auth0/], ['firebase', 'Firebase', 'dados e contas', /firebase(io|app)?\.(com|google\.com)$/, /^firebase(-admin)?$/], ['supabase', 'Supabase', 'dados e contas', /supabase\.co$/, /^@supabase\//], ['sentry', 'Sentry', 'erros', /sentry\.io$/, /sentry/], ['maps', 'Mapas', 'moradas e mapas', /openstreetmap\.org$|mapbox\.com$/, /mapbox|leaflet/],
];
const BASES = [['PostgreSQL', /^pg$|psycopg|postgres|^asyncpg$/], ['SQLite', /sqlite/], ['MongoDB', /^mongo(ose|db)$|pymongo/], ['MySQL', /mysql/], ['Prisma', /prisma/], ['Redis', /redis/], ['SQL', /sequelize|typeorm|knex|sqlalchemy|sqlmodel|drizzle|gorm/i], ['ficheiros JSON', /^lowdb$/]];
// Endereços que o código escreve sem lá ir: esquemas, ajuda, exemplos.
const HOST_VAZIO = /(^|\.)(example\.(com|org)|(x|twitter|linkedin|github|youtube|vercel|herokuapp)\.com|flask\.pocoo\.org|golang\.org|w3\.org|schema\.org|localhost|json-schema\.org|npmjs\.(com|org)|mozilla\.org|wikipedia\.org|fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com|jsdelivr\.net|unpkg\.com|googletagmanager\.com|opensource\.org|creativecommons\.org)$|^(docs?|developers?|support|help|www|blog|console|dashboard|cdn)\./;

/** O código do projecto: sem testes, configuração, exemplos nem declarações. */
const conta = (f) => !f.test && !FORA.test(f.path) && (f.symbols.length > 0 || f.imports.length > 0 || /\.(html?|vue|svelte)$/i.test(f.path) || lista(f.adr).length > 0 || f.lines > 20);
const rotasDe = (f) => f.symbols.filter((s) => s.k === 'route');
const paginaDe = (f) => /\.(html?|vue|svelte|tsx|jsx)$/i.test(f.path);

// ---- as aplicações: o que corre ou se abre separado ---------------------------------------
/** Em que aplicação está um ficheiro: a pasta que diz que é do servidor, do browser ou dos guiões; senão, a de cima. */
function casaDe(p, { embrulhos, proprias }) {
  const s = p.split('/').slice(0, -1);
  for (let i = 0; i < Math.min(3, s.length); i += 1) if (DO_BROWSER.test(s[i]) || DO_SERVIDOR.test(s[i]) || GUIOES.test(s[i])) return s.slice(0, i + 1).join('/');
  if (!s.length) return '';
  if (embrulhos.has(s[0]) && s.length > 1) return s.slice(0, 2).join('/');
  return proprias.has(s[0]) && proprias.size > 1 ? s[0] : '';
}
function aplicacoes(indice, ficheiros) {
  const cima = new Set(ficheiros.filter((f) => f.path.includes('/')).map((f) => f.path.split('/')[0]));
  const embrulhos = new Set([...cima].filter((c) => /^(apps|packages|services|servicos|projects)$/i.test(c) && new Set(ficheiros.filter((f) => f.path.startsWith(`${c}/`) && f.path.split('/').length > 2).map((f) => f.path.split('/')[1])).size > 1));
  // Uma pasta de cima só é outra aplicação se se abre (tem uma página), se responde, ou se diz do que precisa.
  const propria = (c) => lista(indice.manifests).some((m) => pastaDe(m.path) === c) || ficheiros.some((f) => f.path.startsWith(`${c}/`) && (/\.html?$/i.test(f.path) || rotasDe(f).length));
  const op = { embrulhos, proprias: new Set([...cima].filter(propria)) };
  // «projects/api.js» com «projects/lib»: a pasta é um projecto inteiro, e não um embrulho de vários.
  for (const c of [...embrulhos]) if (ficheiros.some((f) => f.path.split('/').length === 2 && f.path.startsWith(`${c}/`) && rotasDe(f).length)) embrulhos.delete(c);
  const g = new Map();
  for (const f of ficheiros) { const c = casaDe(f.path, op); if (!g.has(c)) g.set(c, []); g.get(c).push(f); }
  const l = [...g].map(([pasta, fs]) => {
    const rotas = fs.reduce((n, f) => n + rotasDe(f).length, 0);
    const paginas = fs.filter(paginaDe).length;
    const nome = base(pasta);
    const tipo = GUIOES.test(nome) ? 'guioes' : DO_BROWSER.test(nome) && !rotas ? 'frontend' : rotas ? 'backend' : (paginas >= Math.max(1, fs.length * 0.12) || fs.some((f) => /\.html?$/i.test(f.path) && pastaDe(f.path) === pasta)) ? 'frontend' : DO_SERVIDOR.test(nome) ? 'backend' : 'biblioteca';
    return { pastas: [pasta], ficheiros: fs, rotas, paginas, tipo };
  });
  // Uma pasta ao lado que só serve o servidor («config/», «utils/») é dele, e não outra aplicação.
  const deQuem = new Map(); l.forEach((a, i) => a.ficheiros.forEach((f) => deQuem.set(f.path, i)));
  const paiDe = (i) => { const n = new Map(); l.forEach((a, j) => { if (j !== i) for (const f of a.ficheiros) for (const x of f.imports) if (deQuem.get(indice.files[x.to]?.path) === i) n.set(j, (n.get(j) || 0) + 1); }); const o = [...n].sort((x, y) => Number(l[y[0]].tipo === 'backend') - Number(l[x[0]].tipo === 'backend') || y[1] - x[1])[0]; return o ? o[0] : -1; };
  l.forEach((a, i) => { if (a.tipo !== 'biblioteca') return; const p = paiDe(i); if (p >= 0 && l[p].tipo !== 'guioes') { a.vaiPara = p; } });
  for (const a of l) if (a.vaiPara !== undefined) { let p = a.vaiPara; for (let i = 0; i < 5 && l[p].vaiPara !== undefined; i += 1) p = l[p].vaiPara; if (l[p] !== a) { l[p].ficheiros.push(...a.ficheiros); l[p].pastas.push(...a.pastas); a.fora = true; } }
  const fica = l.filter((a) => !a.fora && (a.rotas || a.ficheiros.length > 2 || a.ficheiros.some((f) => f.lines > 80 || /\.html?$/i.test(f.path))));
  // Vinte páginas soltas não se lêem num desenho: as pequenas, que não falam com ninguém, são uma caixa só.
  const pequenas = fica.filter((a) => a.tipo === 'frontend' && a.ficheiros.length <= 7 && !a.ficheiros.some((f) => lista(f.http).length > 1));
  if (fica.length > 12 && pequenas.length > 3) { for (const a of pequenas) fica.splice(fica.indexOf(a), 1); fica.push({ pastas: pequenas.flatMap((a) => a.pastas), ficheiros: pequenas.flatMap((a) => a.ficheiros), rotas: 0, paginas: pequenas.length, tipo: 'frontend', nome: 'Outras páginas' }); }
  return fica.sort((a, b) => ['backend', 'frontend', 'biblioteca', 'guioes'].indexOf(a.tipo) - ['backend', 'frontend', 'biblioteca', 'guioes'].indexOf(b.tipo) || b.ficheiros.length - a.ficheiros.length);
}

// ---- as partes de uma aplicação -------------------------------------------------------------
/** A pasta onde cada subpasta é um assunto: «modulos/», «features/», «ecras/». null quando a casa se divide por camadas. */
function pastaDosModulos(fs) {
  const filhos = new Map();
  for (const f of fs) { const s = f.path.split('/').slice(0, -1); for (let i = 1; i <= s.length; i += 1) { const pai = s.slice(0, i - 1).join('/'); if (!filhos.has(pai)) filhos.set(pai, new Map()); const m = filhos.get(pai); m.set(s[i - 1], (m.get(s[i - 1]) || 0) + 1); } }
  let melhor = null;
  for (const [pai, m] of filhos) {
    const nomes = [...m.keys()].filter((n) => !CAMADA.has(liso(n)) && !GUIOES.test(n) && !/^[[(_.@]/.test(n));
    // «articles/views.py», «user/views.py»: subpastas com os mesmos ficheiros são módulos, seja qual for o nome da de cima.
    const dentroDe = new Map(nomes.map((n) => [n, new Set(fs.filter((f) => pastaDe(f.path) === (pai ? `${pai}/${n}` : n)).map((f) => semFim(f.path)))])); const vezes = new Map(); for (const x of dentroDe.values()) for (const y of x) vezes.set(y, (vezes.get(y) || 0) + 1);
    const dito = DE_MODULOS.test(base(pai)) || [...vezes.values()].filter((n) => n >= Math.max(3, nomes.length * 0.6)).length >= 2 || (nomes.length === 2 && [...vezes.values()].filter((n) => n === 2).length >= 3);
    if (nomes.length < (dito ? (nomes.length === 2 && !DE_MODULOS.test(base(pai)) ? 2 : 3) : 4) || (!dito && nomes.length < m.size * 0.6) || SACO.test(base(pai)) && nomes.length < 5) continue;
    const cobre = nomes.reduce((n, x) => n + m.get(x), 0) / fs.length;
    const nota = nomes.length * (dito ? 3 : 1) * (0.3 + cobre);
    if (!melhor || nota > melhor.nota) melhor = { pasta: pai, nomes, nota };
  }
  return melhor;
}

/** Os ficheiros de cada parte, em poucas palavras: uma pasta inteira quando é toda dela. */
function fontesDe(ficheiros, todos, parte = 1) {
  const seus = new Set(ficheiros.map((f) => f.path)); const saida = [];
  const pastas = [...new Set(ficheiros.flatMap((f) => { const s = f.path.split('/').slice(0, -1); return s.map((_, i) => s.slice(0, i + 1).join('/')); }))].sort((a, b) => a.split('/').length - b.split('/').length || (a < b ? -1 : 1));
  const cobertas = [];
  for (const p of pastas) { if (cobertas.some((c) => dentro(p, c))) continue; const l = todos.filter((f) => dentro(f.path, p)); if (l.length && (parte === 1 ? l.every((f) => seus.has(f.path)) : l.filter((f) => seus.has(f.path)).length >= l.length * parte)) { cobertas.push(p); saida.push(p); } }
  for (const f of ficheiros) if (!cobertas.some((c) => dentro(f.path, c))) saida.push(f.path);
  // Quarenta ficheiros um a um ninguém os lê: a pasta que é quase toda dela diz o mesmo, e quem lá tem um ficheiro seu di-lo pelo nome.
  return parte === 1 && saida.length > 30 ? fontesDe(ficheiros, todos, 0.7) : saida;
}

/** `semente`: [{ id, nome, frase, fontes, ... }] do desenho que já existe. Serve se cada ficheiro tiver lá um só dono. */
function semearDe(semente, fs) {
  // Uma parte de outra aplicação, desenhada aqui para se ver a ligação, não conta para esta.
  const l = lista(semente).filter((s) => lista(s.fontes).length && !s.deOutra);
  if (l.length < 2) return null;
  // Duas caixas que apontam para a mesma pasta: o desenho não diz de quem é o código, e volta a fazer-se. Os nomes ainda servem.
  const vezes = new Map(); for (const s of l) for (const x of new Set(s.fontes)) vezes.set(x, (vezes.get(x) || 0) + 1);
  if ([...vezes].filter(([x, n]) => n > 1 && fs.some((f) => dentro(f.path, x))).length > 1) return null;
  const donos = new Map(); let repetidos = 0; let mortos = 0;
  for (const s of l) if (!s.fontes.some((x) => fs.some((f) => dentro(f.path, x)))) mortos += 1;
  for (const f of fs) {
    const quem = l.map((s) => [s, Math.max(0, ...s.fontes.filter((x) => dentro(f.path, x)).map((x) => x.length + 1))]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
    if (!quem.length) continue;
    if (quem[1] && quem[1][1] === quem[0][1]) repetidos += 1;
    donos.set(f.path, quem[0][0]);
  }
  const usada = new Set(donos.values()).size; const linhas = (l) => l.reduce((n, f) => n + f.lines, 0);
  return (donos.size >= fs.length * 0.7 || linhas(fs.filter((f) => donos.has(f.path))) >= linhas(fs) * 0.6) && repetidos <= fs.length * 0.05 && mortos <= Math.max(1, l.length * 0.15) && usada >= 2 ? donos : null;
}

function partesDe(app, indice, todos, semente) {
  const fs = app.ficheiros; const noIndice = new Map(indice.files.map((f, i) => [i, f]));
  const partes = new Map(); const dono = new Map();
  const doNome = (chave) => (partes.has(`s:${chave}`) ? `s:${chave}` : chave); // «comum» de um desenho que já o tem é esse
  const parte = (c, dados) => { const chave = doNome(c); if (!partes.has(chave)) partes.set(chave, { chave, tipo: 'modulo', ...dados }); return chave; };
  const dar = (f, chave) => dono.set(f.path, chave);
  const usos = new Map(fs.map((f) => [f.path, []])); // ficheiro → quem o usa, da mesma aplicação
  for (const f of fs) for (const x of f.imports) { const t = noIndice.get(x.to); if (t && usos.has(t.path) && t.path !== f.path) usos.get(t.path).push(f.path); }

  const semeada = semearDe(semente, fs);
  // As migrações são da base de dados, seja qual for o assunto que tenham no nome.
  if (!semeada) for (const f of fs) if (/(^|\/)(migrations?|prisma|alembic)\//i.test(f.path)) dar(f, parte('base-dados', { nome: 'Base de dados', tipo: 'base', id: 'base-dados' }));
  let modulos = null;
  if (semeada) {
    for (const [p, s] of semeada) dono.set(p, parte(`s:${s.id}`, { nome: s.nome, frase: s.frase, id: s.id, deAntes: true, tipo: s.tipo || 'modulo' }));
    modulos = pastaDosModulos(fs);
    // Uma pasta nova onde cada subpasta é um assunto é uma parte nova.
    if (modulos) for (const f of fs) if (!dono.has(f.path)) { const r = f.path.slice(modulos.pasta ? modulos.pasta.length + 1 : 0).split('/'); if (dentro(f.path, modulos.pasta) && r.length > 1 && modulos.nomes.includes(r[0])) dar(f, parte(`m:${r[0]}`, { nome: r[0] })); }
  } else {
    modulos = pastaDosModulos(fs);
    if (modulos) for (const f of fs) { const r = f.path.slice(modulos.pasta ? modulos.pasta.length + 1 : 0).split('/'); if (!dono.has(f.path) && dentro(f.path, modulos.pasta) && r.length > 1 && modulos.nomes.includes(r[0])) dar(f, parte(`m:${r[0]}`, { nome: r[0] })); }
    else {
      // Dividida por camadas («controllers/user», «models/user»), ou tudo na mesma pasta («nova-ia», «nova-pedido»): o assunto está no nome.
      const familia = new Map();
      for (const f of fs) if (!dono.has(f.path)) { const t = palavras(semFim(f.path)).filter((p) => !CAMADA.has(p) && !/^\d+$/.test(p) && p.length > 2); if (t.length) { const k = raiz(t[0]); if (!familia.has(k)) familia.set(k, { nomes: [], fs: [] }); familia.get(k).nomes.push(t[0]); familia.get(k).fs.push(f); } }
      const minimo = fs.length > 60 ? 3 : 2;
      for (const [k, x] of [...familia].sort((a, b) => b[1].fs.length - a[1].fs.length)) if (x.fs.length >= minimo || x.fs.some((f) => rotasDe(f).length > 1)) for (const f of x.fs) dar(f, parte(`f:${k}`, { nome: x.nomes.sort((a, b) => a.length - b.length)[0] }));
    }
  }
  // Quem abre a base de dados, e quem liga tudo ao arrancar.
  for (const f of fs) if ((!dono.has(f.path) && DE_BD.test(semFim(f.path))) && (indice.tables.some((t) => t.file === f.path) || usos.get(f.path).length > 2)) dar(f, parte('base-dados', { nome: 'Base de dados', tipo: 'base', id: 'base-dados' }));
  const donoDoUso = (f) => { const n = new Map(); for (const q of usos.get(f.path)) { const d = dono.get(q); if (d) n.set(d, (n.get(d) || 0) + 1); } return [...n].sort((a, b) => b[1] - a[1]); };
  for (const f of fs) if (!dono.has(f.path) && !usos.get(f.path).length && (new Set(f.imports.map((x) => dono.get(noIndice.get(x.to)?.path)).filter(Boolean)).size > 2 || /^(server|index|main|app|api|principal|manage|wsgi|autoapp|start)$/i.test(semFim(f.path)) && f.path.split('/').length <= (app.pastas[0] ? app.pastas[0].split('/').length : 0) + 2)) dar(f, parte('arranque', { nome: 'Arranque', tipo: 'arranque', id: 'arranque' }));
  if (modulos && app.tipo === 'backend') for (const f of fs) if (!dono.has(f.path) && pastaDe(f.path) === modulos.pasta) dar(f, parte('arranque', { nome: 'Arranque', tipo: 'arranque', id: 'arranque' }));

  // O resto: pelo assunto escrito no caminho, do mais perto ao mais longe.
  const porNome = new Map(); for (const [k, p] of partes) if (p.tipo === 'modulo') for (const w of palavras(p.nome).concat(p.deAntes ? palavras(p.id) : [])) if (w.length > 2 && !CAMADA.has(w)) porNome.set(raiz(w), porNome.has(raiz(w)) && porNome.get(raiz(w)) !== k ? '' : k);
  for (const f of fs) if (!dono.has(f.path)) {
    const s = f.path.slice((app.pastas.find((p) => dentro(f.path, p)) || '').length).split('/').filter(Boolean); const niveis = [palavras(semFim(f.path)), ...s.slice(0, -1).reverse().map(palavras)];
    for (const ws of niveis) { const achou = ws.filter((w) => !CAMADA.has(w)).map((w) => porNome.get(raiz(w))).find(Boolean); if (achou) { dar(f, achou); break; } }
  }
  // Uma pasta ao lado dos módulos, com nome próprio («nucleo/», «servicos/»), é uma parte partilhada.
  const topo = (f) => { const p = app.pastas.find((x) => dentro(f.path, x)) || ''; const r = f.path.slice(p ? p.length + 1 : 0).split('/'); return r.length > 1 ? [p, r[0]] : null; };
  const porPasta = new Map(); for (const f of fs) if (!dono.has(f.path)) { const t = topo(f); if (t && !SACO.test(t[1])) { const k = [...t].filter(Boolean).join('/'); if (!porPasta.has(k)) porPasta.set(k, []); porPasta.get(k).push(f); } }
  for (const [k, l] of porPasta) if (l.length >= 3) for (const f of l) dar(f, parte(`p:${k}`, { nome: base(k), tipo: 'partilhada' }));
  // Uma biblioteca é de quem mais a usa; se ninguém a usa mais do que os outros, é de todos.
  for (let volta = 0; volta < 4; volta += 1) for (const f of fs) if (!dono.has(f.path)) { const u = donoDoUso(f).filter(([k]) => k !== 'arranque'); const total = u.reduce((n, [, x]) => n + x, 0); if (total && u[0][1] >= total * 0.6 && partes.get(u[0][0]).tipo !== 'base') dar(f, u[0][0]); }
  const soltos = fs.filter((f) => !dono.has(f.path)); const sub = new Map(); for (const f of soltos) { const p = pastaDe(f.path); if (!SACO.test(base(p)) && !CAMADA.has(liso(base(p)))) sub.set(p, [...(sub.get(p) || []), f]); }
  for (const [p, l] of sub) if (l.length >= 3) for (const f of l) dar(f, parte(`p:${p}`, { nome: base(p), tipo: 'partilhada' }));
  // Um ou dois ficheiros novos não fazem uma parte nova num desenho que já existe: são de quem mais os usa.
  if (semeada) { const l = fs.filter((f) => !dono.has(f.path)); if (l.length < 3 || l.length < fs.length * 0.03) for (const f of l) { const u = donoDoUso(f)[0]?.[0] || [...partes.values()].find((p) => p.tipo === 'partilhada')?.chave; if (u) dar(f, u); } }
  for (const f of fs) if (!dono.has(f.path)) dar(f, parte('comum', { nome: 'Comum', tipo: 'partilhada', id: 'comum' }));

  // Um nível lê-se de uma vez: as partes mais pequenas, que ninguém pôs lá, juntam-se ao comum.
  const doTamanho = () => { const n = new Map(); for (const k of dono.values()) n.set(k, (n.get(k) || 0) + 1); return n; };
  for (let n = doTamanho(); n.size > 22;) { const alvo = [...n].filter(([k]) => !partes.get(k).deAntes && !['comum', 'arranque', 'base-dados'].includes(k) && !(modulos && k.startsWith('m:'))).sort((a, b) => a[1] - b[1])[0]; if (!alvo) break; parte('comum', { nome: 'Comum', tipo: 'partilhada', id: 'comum' }); for (const [f, k] of dono) if (k === alvo[0]) dono.set(f, doNome('comum')); n = doTamanho(); }
  const l = [...partes.values()].map((p) => ({ ...p, ficheiros: fs.filter((f) => dono.get(f.path) === p.chave) })).filter((p) => p.ficheiros.length);
  return l.map((p) => ({ ...p, fontes: fontesDe(p.ficheiros, todos) }));
}

// ---- o que cada parte é, em factos -----------------------------------------------------------
const frasePrimeira = (t) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); const m = s.match(/^.{12,140}?[.:;](?=\s|$)/); return (m ? m[0].slice(0, -1) : s.length <= 110 ? s : '').replace(/^[\w./-]+\s*(\([^)]*\))?\s*[:—-]\s*/, ''); };
const humano = (n) => { const t = String(n).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_.]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const idDe = (t) => liso(t).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'parte';

/**
 * Lê tudo. `semente(app)`: as partes que já estavam desenhadas nessa aplicação; `nomes`: aplicações já desenhadas.
 * @returns {{ aplicacoes, fora, base, matriz, dificuldades, contas }}
 */
function lerCodigo(indice, { desenhadas = [] } = {}) {
  const ficheiros = indice.files.filter(conta);
  if (!ficheiros.length) throw new Error('Não encontrei código neste repositório que saiba ler.');
  const cobre = (fontes, l) => { const a = new Set(l.map((f) => f.path)); const b = ficheiros.filter((f) => fontes.some((x) => dentro(f.path, x))).map((f) => f.path); const comuns = b.filter((p) => a.has(p)).length; return comuns / Math.max(1, new Set([...a, ...b]).size); };
  const parecida = (l, onde, minimo = 0.5) => { const [m] = onde.filter((d) => lista(d.fontes).length).map((d) => [d, cobre(d.fontes, l)]).sort((a, b) => b[1] - a[1]); return m && m[1] >= minimo ? m[0] : null; };
  const ids = new Set(); const unico = (id) => { let x = id; for (let i = 2; ids.has(x); i += 1) x = `${id}-${i}`; ids.add(x); return x; };
  const usadas = new Set();
  const apps = aplicacoes(indice, ficheiros).map((a) => {
    const antes = parecida(a.ficheiros, desenhadas.filter((d) => !usadas.has(d.id)), 0.45); if (antes) usadas.add(antes.id);
    const nome = a.nome ? a.nome : a.pastas[0] ? humano(base(a.pastas[0])) : a.tipo === 'backend' ? 'Servidor' : a.tipo === 'frontend' ? 'Aplicação' : 'Código';
    return { ...a, id: unico(antes?.id || idDe(nome)), nome: antes?.nome || nome, frase: antes?.frase || '', deAntes: Boolean(antes), antes };
  });
  const parteDe = new Map(); // ficheiro → parte
  for (const a of apps) {
    const grande = a.tipo !== 'guioes' && a.nome !== 'Outras páginas' && a.ficheiros.length >= 6;
    for (const x of lista(a.antes?.partes)) x.deOutra = x.fontes.length > 0 && !a.ficheiros.some((f) => x.fontes.some((y) => dentro(f.path, y))) && ficheiros.some((f) => x.fontes.some((y) => dentro(f.path, y)));
    const l = grande ? partesDe(a, indice, ficheiros, a.antes?.partes) : [];
    const antesDe = lista(a.antes?.partes).filter((x) => !x.deOutra); const jaUsadas = new Set(l.filter((p) => p.deAntes).map((p) => p.id));
    a.partes = (l.length >= 3 ? l : []).map((p) => {
      // As partes de sempre, mesmo quando o desenho antigo não serve, guardam o nome se forem as mesmas.
      const velha = p.deAntes ? antesDe.find((x) => x.id === p.id) : parecida(p.ficheiros, antesDe.filter((x) => !jaUsadas.has(x.id)), 0.5); if (velha) jaUsadas.add(velha.id);
      const rotas = p.ficheiros.flatMap((f) => rotasDe(f).map((s) => s.n));
      const tabelas = indice.tables.filter((t) => p.ficheiros.some((f) => f.path === t.file)).map((t) => t.name);
      const d = p.ficheiros.filter((f) => f.d && !/\.sql$/.test(f.path) && !/coding|utf-?8|eslint|copyright|license/i.test(f.d)).sort((x, y) => rotasDe(y).length - rotasDe(x).length || x.path.split('/').length - y.path.split('/').length || y.lines - x.lines)[0]?.d;
      return { ...p, id: velha?.id || p.id || `${idDe(p.nome)}`, nome: velha?.nome || (p.deAntes || p.id ? p.nome : humano(p.nome)), frase: velha?.frase || p.frase || '', comentario: frasePrimeira(d), deAntes: Boolean(velha), mais: velha?.mais || null, linhas: p.ficheiros.reduce((n, f) => n + f.lines, 0), rotas, tabelas };
    });
    const meus = new Set(); for (const p of a.partes) { let id = p.id; for (let i = 2; meus.has(id); i += 1) id = `${p.id}-${i}`; p.id = id; meus.add(id); for (const f of p.ficheiros) parteDe.set(f.path, `${a.id}/${id}`); }
    for (const f of a.ficheiros) if (!parteDe.has(f.path)) parteDe.set(f.path, a.id);
  }

  // ---- quem usa quem: cada ficheiro que chama outro conta uma vez
  const matriz = new Map(); const somar = (de, para, por, tipo) => { if (!de || !para || de === para) return; const k = `${de}>${para}`; if (!matriz.has(k)) matriz.set(k, { de, para, n: 0, pedidos: 0, por: new Map() }); const m = matriz.get(k); m[tipo] += 1; if (tipo === 'n') m.por.set(por, (m.por.get(por) || 0) + 1); };
  const vistos = new Set(ficheiros.map((f) => f.path));
  for (const f of ficheiros) {
    for (const x of f.imports) { const t = indice.files[x.to]; if (t && vistos.has(t.path)) somar(parteDe.get(f.path), parteDe.get(t.path), t.path, 'n'); }
    const chamou = new Set(); for (const c of lista(f.http)) { const t = indice.files[c.f]; const k = `${c.f}:${c.l}`; if (t && vistos.has(t.path) && !chamou.has(k)) { chamou.add(k); somar(parteDe.get(f.path), parteDe.get(t.path), t.path, 'pedidos'); } }
  }
  const usos = [...matriz.values()].map((m) => ({ ...m, por: [...m.por].sort((a, b) => b[1] - a[1]).map(([p, n]) => ({ ficheiro: p, n })) }));
  const appDe = (id) => id.split('/')[0];
  const entreApps = new Map(); for (const m of usos) { const [a, b] = [appDe(m.de), appDe(m.para)]; if (a !== b) { const k = `${a}>${b}`; const x = entreApps.get(k) || { de: a, para: b, n: 0, pedidos: 0 }; x.n += m.n; x.pedidos += m.pedidos; entreApps.set(k, x); } }

  // ---- à volta: serviços de fora e a base de dados
  const deps = lista(indice.manifests).flatMap((m) => m.deps); const doServidor = ficheiros.filter((f) => apps.find((a) => a.id === appDe(parteDe.get(f.path) || ''))?.tipo !== 'guioes');
  const hosts = new Map(); for (const f of doServidor) for (const h of lista(f.hosts)) if (!HOST_VAZIO.test(h)) hosts.set(h, [...(hosts.get(h) || []), f.path]);
  const fora = SERVICOS.map(([id, nome, frase, h, d]) => { const l = [...hosts].filter(([x]) => h.test(x)); const dep = deps.find((x) => d.test(x)); return (l.length || dep) && { id, nome, frase, prova: l.length ? l.flatMap(([, fs]) => fs).slice(0, 4) : [], biblioteca: dep || '', de: [...new Set(l.flatMap(([, fs]) => fs).map((p) => parteDe.get(p)))].filter(Boolean) }; }).filter(Boolean);
  const porDizer = [...hosts].filter(([x]) => !SERVICOS.some(([, , , h]) => h.test(x))).map(([host, fs]) => ({ host, ficheiros: [...new Set(fs)].slice(0, 3) })).slice(0, 20);
  const motores = BASES.filter(([, d]) => deps.some((x) => d.test(x))).map(([n]) => n).filter((n, _, t) => n !== 'SQL' || t.length === 1);
  const ficheirosBd = ficheiros.filter((f) => DE_BD.test(semFim(f.path)) || indice.tables.some((t) => t.file === f.path)).sort((a, b) => Number(DE_BD.test(semFim(b.path))) - Number(DE_BD.test(semFim(a.path))) || lista(b.tables).length - lista(a.tables).length);
  const bd = indice.tables.length || motores.length ? { nome: 'Base de dados', motores, tabelas: indice.tables.length, fontes: ficheirosBd.slice(0, 1).map((f) => f.path) } : null;

  return { sobre: Object.fromEntries(ficheiros.filter((f) => f.d).map((f) => [f.path, f.d])), caminhos: indice.files.map((f) => f.path).concat(lista(indice.paths)), aplicacoes: apps.map(({ antes, ficheiros: fs, partes, ...a }) => ({ ...a, fontesAntes: antes ? antes.fontes : null, fontes: fontesDe(fs, ficheiros), caminhos: fs.map((f) => f.path), fontesIguais: Boolean(antes) && lista(antes.fontes).every((x) => ficheiros.some((f) => dentro(f.path, x))) && cobre(antes.fontes, fs) > 0.6, nFicheiros: fs.length, linhas: fs.reduce((n, f) => n + f.lines, 0), partes: partes.map(({ ficheiros: pf, chave, ...p }) => ({ ...p, caminhos: pf.map((f) => f.path), nFicheiros: pf.length, fontesDeAntes: Boolean(p.mais) && [...pf].every((f) => lista(p.mais.sources).some((x) => dentro(f.path, x.path))) && lista(p.mais.sources).every((x) => ficheiros.some((f) => dentro(f.path, x.path))) })) })), usos, entreApps: [...entreApps.values()], fora, porDizer, base: bd, dificuldades: dificuldades({ apps, usos, ficheiros, indice }), contas: { ficheiros: ficheiros.length, linhas: ficheiros.reduce((n, f) => n + f.lines, 0), rotas: ficheiros.reduce((n, f) => n + rotasDe(f).length, 0), tabelas: indice.tables.length, cortado: Boolean(indice.truncated) } };
}

// ---- o que vai custar a mudar ------------------------------------------------------------------
function dificuldades({ apps, usos, ficheiros, indice }) {
  const l = []; const nome = new Map(apps.flatMap((a) => a.partes.map((p) => [`${a.id}/${p.id}`, p]))); const n = new Map(usos.map((m) => [`${m.de}>${m.para}`, m]));
  const serve = (k) => nome.has(k) && !['arranque', 'base'].includes(nome.get(k).tipo) && !/(^|:)comum$/.test(nome.get(k).chave);
  const circulos = usos.filter((m) => serve(m.de) && serve(m.para)).map((m) => ({ m, v: n.get(`${m.para}>${m.de}`) })).filter(({ m, v }) => v && m.n >= 2 && v.n >= 2 && (m.n > v.n || (m.n === v.n && m.de < m.para))).sort((a, b) => b.v.n - a.v.n);
  for (const { m, v } of circulos.slice(0, 5)) l.push({ tipo: 'circulo', partes: [m.de, m.para], numeros: [m.n, v.n], ficheiro: v.por[0]?.ficheiro || '', frase: `«${nome.get(m.de).nome}» e «${nome.get(m.para).nome}» precisam um do outro: ${m.n} usos num sentido e ${v.n} no outro. Mudar um pode partir o outro. O que mais os prende é ${v.por[0]?.ficheiro}.` });
  const deQuantos = new Map(); for (const m of usos) if (serve(m.para) && nome.has(m.de) && m.n) deQuantos.set(m.para, (deQuantos.get(m.para) || 0) + 1);
  const centros = apps.flatMap((a) => a.partes.map((p) => { const k = `${a.id}/${p.id}`; return { k, p, de: a.partes.length, quantos: deQuantos.get(k) || 0, precisa: usos.filter((m) => m.de === k && serve(m.para) && m.n).length }; })).filter((x) => serve(x.k) && x.de > 5 && x.quantos >= x.de * 0.6 && x.precisa >= 4).sort((a, b) => b.quantos + b.precisa - a.quantos - a.precisa);
  if (centros.length) l.push({ tipo: 'centro', partes: centros.map((x) => x.k), numeros: [centros[0].quantos, centros[0].precisa], frase: `${centros.length === 1 ? `«${centros[0].p.nome}» está` : `${centros.slice(0, 4).map((x) => `«${x.p.nome}»`).join(', ')} estão`} no meio de tudo: quase todas as partes ${centros.length === 1 ? 'precisam dela, e ela precisa' : 'precisam delas, e elas precisam'} de muitas outras. Uma mudança aí sente-se em quase todo o lado.` });
  const grandes = ficheiros.filter((f) => f.lines > 1000).sort((a, b) => b.lines - a.lines);
  if (grandes.length) l.push({ tipo: 'grandes', partes: [], numeros: [grandes.length, grandes[0].lines], ficheiro: grandes[0].path, frase: `${grandes.length === 1 ? 'Um ficheiro passa' : `${grandes.length} ficheiros passam`} as mil linhas. O maior é ${grandes[0].path}, com ${grandes[0].lines}.` });
  const testes = indice.files.filter((f) => f.test); const testados = new Set(testes.flatMap((f) => f.imports.map((x) => indice.files[x.to]?.path)));
  const sem = apps.flatMap((a) => a.partes.filter((p) => a.tipo === 'backend' && p.tipo === 'modulo' && p.linhas > 300 && !p.ficheiros.some((f) => testados.has(f.path))).map((p) => [`${a.id}/${p.id}`, p]));
  if (testes.length && sem.length) l.push({ tipo: 'sem-testes', partes: sem.map(([k]) => k), numeros: [sem.length], frase: `${sem.length === 1 ? 'Uma parte do servidor não tem nenhum teste que a chame directamente' : `${sem.length} partes do servidor não têm nenhum teste que as chame directamente`}: ${sem.slice(0, 5).map(([, p]) => p.nome).join(', ')}${sem.length > 5 ? ', e outras' : ''}.` });
  if (!testes.length) l.push({ tipo: 'sem-testes', partes: [], numeros: [0], frase: 'Não encontrei testes neste repositório.' });
  if (lista(indice.copies).length) l.push({ tipo: 'copias', partes: [], numeros: [indice.copies.length], ficheiro: indice.copies[0], frase: `Há ${indice.copies.length} cópias deixadas pelo computador, como ${indice.copies[0]}. Não se leram.` });
  if (indice.truncated) l.push({ tipo: 'cortado', partes: [], numeros: [], frase: 'O repositório é grande demais para se ler inteiro por aqui: ficou código por ler, e estes números são por baixo.' });
  return l;
}

module.exports = { lerCodigo, aplicacoes, pastaDosModulos, fontesDe, idDe, humano, SERVICOS, Blocos };
