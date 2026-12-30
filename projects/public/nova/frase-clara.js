/**
 * Uma frase que se percebe à primeira. Um requisito lê-se por quem conhece o negócio, e não por quem
 * programa: os endereços, os nomes de funções e os ficheiros vão para a linha «Código», por baixo.
 *
 * Dois pesos. `codigo`: há código na frase, e isso vê-se sem dúvida (um endereço, `agenda.criar`, um
 * ficheiro). A IA não o pode entregar assim (lib/fitness.js, lib/prompt-packs.js). `aviso`: talvez se
 * perceba mal (comprida, um termo técnico, «rápido» sem dizer quanto). Uma pessoa lê e decide.
 *
 * Puro: o mesmo no browser, no servidor e nos testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.FraseClara = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const MAX_PALAVRAS = 30;
  const VERBO = 'GET|POST|PUT|PATCH|DELETE';
  // Cada um só apanha o que não se escreve numa conversa. «e/ou», «24/7» e «loja.pt» não são código.
  const CODIGO = [
    new RegExp(`\\b(?:${VERBO})\\s+(?:…|\\.\\.\\.)?/[^\\s),;»]*`, 'g'),
    /`[^`\n]+`/g,
    /(?<![\p{L}\p{N}/:.])(?:…|\.\.\.)?\/[a-z][\w:-]*(?:\/[\w:-]+)+/gu,
    /(?<![\w@/.])[a-z_][\w-]*\.(?:js|mjs|ts|tsx|jsx|json|sql|css|html|py|ya?ml|env|md)\b/g,
    /(?<![\w@/.])[a-z_]\w{2,}\.[a-z_]\w+(?:\(\))?(?![\w@]|\.\w)/g,
    /(?<![\w@/.])[a-z][a-z0-9]*_[a-z0-9_]+\b/g,
    /(?<![\w@/.])[a-z]{2,}\d*[A-Z][a-z]\w*(?:\(\))?/g,
    /\b[A-Za-z_]\w*\(\)/g,
    /→|=>|(?<=\s)->(?=\s)/g,
  ];
  const SITIO = /\.(?:pt|com|eu|org|net|io|app|br|es|dev)$/i;
  const NOMES = new Set(['macOS', 'watchOS', 'tvOS', 'eFatura', 'eBay']);
  /** O que na frase é código, tal como lá está. */
  function codigoEm(frase) {
    const t = String(frase || '').normalize('NFC');
    const vistos = [];
    for (const re of CODIGO) for (const [bruto] of t.matchAll(re)) { const x = bruto.replace(/[.:]+$/, ''); if (!SITIO.test(x) && !NOMES.has(x) && !vistos.some((v) => v.includes(x))) vistos.push(x); }
    return vistos;
  }

  /** Termos que só quem programa usa, e o que se diz em vez deles. */
  const TERMOS = [
    ['endpoint', 'diga o que a pessoa faz'], ['API', 'diga o que se pede, e a quem'], ['backend', 'diga «a aplicação»'], ['frontend', 'diga «o ecrã»'],
    ['webhook', 'diga quem avisa quem'], ['token', 'diga «a chave» ou «a sessão»'], ['JSON', 'diga o que se guarda'], ['payload', 'diga o que se envia'],
    ['cache', 'diga o que fica guardado, e até quando'], ['query', 'diga o que se procura'], ['timeout', 'diga ao fim de quanto tempo desiste'],
    ['middleware', 'diga o que se verifica'], ['CRUD', 'diga criar, ver, mudar ou apagar'], ['cron', 'diga a que horas acontece'], ['slug', 'diga «o endereço»'],
    ['sandbox', 'diga «o ambiente de testes»'], ['deploy', 'diga «publicar»'], ['request', 'diga «o pedido»'], ['parsing', 'diga «ler»'], ['null', 'diga «vazio»'], ['boolean', 'diga «sim ou não»'],
  ];
  const palavra = (t) => new RegExp(`(?<![\\p{L}\\p{N}])${t}s?(?![\\p{L}\\p{N}])`, t === t.toUpperCase() ? 'u' : 'iu');
  const VAGAS = /(?<!\p{L})(rápid[oa]s?|rapidamente|depressa|fácil|fáceis|facilmente|intuitiv[oa]s?|eficientes?|eficientemente|robust[oa]s?|amigáve(?:l|is)|adequad[oa]s?|adequadamente|se possível|sempre que possível)(?!\p{L})/iu;

  /** O que há a dizer de uma frase. `medida`: já se disse quanto noutro sítio. */
  function problemas(frase, { medida = '', comprida = true } = {}) {
    const t = String(frase || '').trim();
    if (!t) return [];
    const out = [];
    const cod = codigoEm(t);
    if (cod.length) out.push({ id: 'codigo', codigo: true, trechos: cod, texto: `Tem código: ${cod.slice(0, 3).join(', ')}. Diga o que a pessoa consegue, e passe isto para «Código».` });
    const limpa = semCodigo(t).frase;
    for (const [termo, antes] of TERMOS) if (palavra(termo).test(limpa)) { out.push({ id: 'termo', trechos: [termo], texto: `«${termo}» é uma palavra de quem programa: ${antes}.` }); break; }
    const n = limpa.split(/\s+/).filter(Boolean).length;
    if (comprida && n > MAX_PALAVRAS) out.push({ id: 'comprida', texto: `Tem ${n} palavras. Parta-a em duas, ou passe um pormenor para um caso.` });
    const vaga = t.match(VAGAS);
    if (vaga && !medida && !/\d/.test(t)) out.push({ id: 'vaga', trechos: [vaga[0]], texto: `«${vaga[0]}» não se consegue experimentar. Diga quanto, ou o que se vê.` });
    return out;
  }

  /** A mesma frase sem o código, e o código à parte. Um parêntese que só existe por causa dele sai inteiro. */
  function semCodigo(frase) {
    const codigo = [];
    let t = String(frase || '').normalize('NFC').replace(/\s*\(([^()]*(?:\(\)[^()]*)*)\)/g, (tudo, dentro) => { if (!codigoEm(dentro).length) return tudo; codigo.push(dentro.replace(/`/g, '').trim()); return ''; });
    // O que sobra fora de parênteses faz parte da frase: só uma pessoa, ou a IA, a sabe dizer de outra maneira.
    t = t.replace(/\s+([,.;:])/g, '$1').replace(/\s{2,}/g, ' ').trim();
    return { frase: t, codigo };
  }

  const junta = (a, b) => [...new Set([...String(a || '').split(/\s*;\s*/), ...b].map((x) => x.trim()).filter(Boolean))].join('; ');
  const RE_SITIO = { title: 'No título', shall: 'Na frase', condition: 'Em «quando»', when: 'Num caso', then: 'Num caso' };
  /** Um requisito inteiro: o título, a frase e os casos. Os casos só se medem pelo código. */
  function doRequisito(r = {}) {
    const de = (campo, frase, op) => problemas(frase, op).map((p) => ({ ...p, campo, onde: RE_SITIO[campo] }));
    const casos = (Array.isArray(r.scenarios) ? r.scenarios : []).flatMap((c) => ['when', 'then'].flatMap((k) => de(k, c?.[k], { comprida: false, medida: 'x' })));
    return [...de('title', r.title, { medida: r.measure, comprida: false }), ...de('condition', r.condition, { medida: 'x' }), ...de('shall', r.shall, { medida: r.measure }), ...casos.filter((p) => p.codigo)];
  }
  const temCodigo = (r) => doRequisito(r).some((p) => p.codigo);
  /** Passa para `code` o que está entre parênteses. Diz se ainda ficou código na frase. */
  function arrumar(r) {
    const code = [];
    const lava = (t) => { const x = semCodigo(t); code.push(...x.codigo); return x.frase; };
    const novo = { ...r, title: lava(r.title), shall: lava(r.shall), scenarios: (Array.isArray(r.scenarios) ? r.scenarios : []).map((c) => ({ ...c, when: lava(c.when), then: lava(c.then) })) };
    novo.code = junta(r.code, code);
    return { requisito: novo, mudou: code.length > 0, resta: temCodigo(novo) };
  }

  /** A regra, escrita uma vez: vai para a IA, para o Guia e para quem lê. */
  const REGRA = 'Cada requisito é uma frase que o dono do negócio percebe à primeira: quem, e o que passa a conseguir, com as palavras dele. Sem endereços (POST /…), nomes de funções, ficheiros, tabelas nem setas: isso vai na linha «Código». Até 30 palavras. Sem «rápido» nem «fácil»: diga quanto, ou o que se vê.';
  return { problemas, codigoEm, semCodigo, doRequisito, temCodigo, arrumar, REGRA, MAX_PALAVRAS };
}));
