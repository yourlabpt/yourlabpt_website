/**
 * Names and sentences for what the code reader found (lib/ler-codigo.js), one application per
 * request. The AI gets parts that already exist, with their files and their numbers, and says in
 * plain words what they are; it may also sort the files that belong to nobody. It never adds a part
 * without files, moves a file it was not shown, or touches a name a person already gave.
 */
const lista = (v) => (Array.isArray(v) ? v : []);
const umaLinha = (v, max = 400) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
const base = (p) => String(p).split('/').pop();
const MAX_SOLTOS = 70;
/** O que uma frase não pode ser: vazia de sentido, ou o nome de um ficheiro. */
const VAZIA = /^(usa|chama|precisa|depende|comunica|liga)( d[eoa]s?| com| [aoà]s?)?$|\b(relacionad|diversas? fun|v[aá]ri[ao]s? fun|respons[aá]vel por ger|gest[aã]o geral)/i;
const limpa = (v, max) => { const t = umaLinha(v, max + 40).replace(/\.$/, ''); return t.length > max || VAZIA.test(t) || /[\w-]+\.(js|ts|tsx|py|go|rb|php|java)\b|\(\)/.test(t) ? '' : t; };

/** O que falta dizer de uma aplicação; null quando está tudo dito, e então não se pede nada. */
function paraNomear(leitura, app, { frases = {}, sobre = '', areas = [], soltosDe = 10 } = {}) {
  const no = (p) => `${app.id}/${p.id}`;
  const novas = app.partes.filter((p) => !p.deAntes || !p.frase);
  const comum = app.partes.find((p) => /(^|:)comum$/.test(p.chave || p.id) || p.id === 'comum');
  const usadoPor = new Map();
  for (const m of leitura.usos) for (const x of lista(m.por)) usadoPor.set(x.ficheiro, [...(usadoPor.get(x.ficheiro) || []), [m.de, x.n]]);
  const partes = app.partes.map((p, i) => ({ id: `P${i + 1}`, no: no(p), nome: p.nome, novo: novas.includes(p) && !['base', 'arranque'].includes(p.tipo), tipo: p.tipo, ficheiros: p.caminhos.slice(0, 14).map((c) => (app.pastas[0] && c.startsWith(`${app.pastas[0]}/`) ? c.slice(app.pastas[0].length + 1) : c)), quantos: p.nFicheiros, rotas: p.rotas.slice(0, 10), tabelas: p.tabelas.slice(0, 10), diz: umaLinha(p.comentario, 120), frase: p.frase || '' }));
  const curto = new Map(partes.map((p) => [p.no, p.id]));
  // O que ninguém tem: só se pergunta quando são muitos, e nunca pelo que uma pessoa já arrumou.
  const soltos = comum && !comum.deAntes && comum.nFicheiros >= soltosDe ? comum.caminhos.slice(0, MAX_SOLTOS).map((f, i) => ({ id: `F${i + 1}`, ficheiro: f, sobre: umaLinha(leitura.sobre?.[f], 110), por: lista(usadoPor.get(f)).filter(([d]) => curto.has(d)).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([d, n]) => `${curto.get(d)} ${n}`) })) : [];
  const { setasDe } = require('./desenho-lido');
  const setas = setasDe(app.partes.map((p) => ({ ...p, no: no(p) })), leitura.usos).setas.filter((m) => !frases[`${m.de}>${m.para}`] && !lista(app.setasDitas).includes(`${m.de}>${m.para}`)).slice(0, 34).map((m, i) => ({ id: `S${i + 1}`, no: `${m.de}>${m.para}`, de: curto.get(m.de), para: curto.get(m.para), por: lista(m.por).slice(0, 3).map((x) => base(x.ficheiro)) }));
  const hosts = lista(leitura.porDizer).slice(0, 14).map((h, i) => ({ id: `H${i + 1}`, host: h.host, em: h.ficheiros.slice(0, 2) }));
  if (!partes.some((p) => p.novo) && !soltos.length && !setas.length) return null;
  return { app: app.id, nome: app.nome, nova: !app.deAntes, tipo: app.tipo, sobre: umaLinha(sobre, 400), areas: areas.slice(0, 40).map((a) => umaLinha(a, 80)), partes, soltos, setas, hosts };
}

const O_QUE_E = { modulo: 'um assunto', partilhada: 'partilhada', base: 'abre a base de dados', arranque: 'liga tudo ao arrancar' };
const nomearPartes = {
  label: 'Dar nome às partes do código',
  describe: { slice: 'As partes que a leitura do código encontrou numa aplicação: os ficheiros, as rotas e as tabelas de cada uma, os ficheiros sem dono, e quem usa quem.', change: 'O nome da aplicação.' },
  skill: '_packs/nomear-partes',
  sliceLabel: 'O que a leitura do código encontrou:',
  sliceMax: 36000,
  slice: ({ input }) => [
    input.sobre && `O produto: ${input.sobre}`,
    lista(input.areas).length && `Como o negócio chama às coisas (áreas de requisitos): ${input.areas.join('; ')}`,
    `Partes de «${input.nome}» (id | nome de agora | o que é | ficheiros | rotas | tabelas | o que o código diz):\n${lista(input.partes).map((p) => [p.id, `${p.nome}${p.novo ? '' : ' [já tem nome, não mude]'}`, O_QUE_E[p.tipo] || '', `${p.quantos}: ${p.ficheiros.join(', ')}${p.quantos > p.ficheiros.length ? '…' : ''}`, p.rotas.join(', '), p.tabelas.join(', '), p.diz].join(' | ')).join('\n')}`,
    lista(input.soltos).length && `Ficheiros sem dono (id | ficheiro | o que diz | quem o usa, e quantas vezes):\n${lista(input.soltos).map((f) => [f.id, f.ficheiro, f.sobre, f.por.join(', ')].join(' | ')).join('\n')}`,
    lista(input.setas).length && `Ligações por dizer (id | de → para | os ficheiros que uma usa da outra):\n${lista(input.setas).map((s) => `${s.id} | ${s.de} → ${s.para} | ${s.por.join(', ')}`).join('\n')}`,
    lista(input.hosts).length && `Endereços de fora por reconhecer (id | endereço | onde):\n${lista(input.hosts).map((h) => `${h.id} | ${h.host} | ${h.em.join(', ')}`).join('\n')}`,
  ].filter(Boolean).join('\n\n'),
  change: ({ input }) => `Diga o que são as ${lista(input.partes).filter((p) => p.novo).length} partes sem nome próprio de «${input.nome}»${lista(input.soltos).length ? `, arrume os ${lista(input.soltos).length} ficheiros sem dono` : ''}${lista(input.setas).length ? ` e diga o que passa em cada uma das ${lista(input.setas).length} ligações` : ''}.`,
  contract: 'Responda APENAS com este JSON, sem texto antes ou depois:\n{"aplicacao":{"nome":"<só se o nome de agora for o de uma pasta>","frase":"<o que é, até 10 palavras>"},"partes":[{"id":"<P…>","nome":"<até 5 palavras>","frase":"<o que faz por alguém, até 12 palavras>"}],"arruma":[{"ficheiro":"<F…>","parte":"<P…>"}],"novas":[{"nome":"<até 5 palavras>","frase":"<até 12 palavras>","ficheiros":["<F…>","<F…>"]}],"setas":[{"id":"<S…>","frase":"<o que uma pede à outra, até 7 palavras>"}],"fora":[{"id":"<H…>","nome":"<o serviço>","frase":"<para que serve aqui, até 6 palavras>"}]}',
  maxTokens: 9000,
  validate(answer, { input }) {
    let fora = 0; const partes = []; const nomes = new Set(input.partes.filter((p) => !p.novo).map((p) => umaLinha(p.nome).toLowerCase()));
    const por = (l, id) => l.find((x) => x.id === String(id || '').trim());
    for (const x of lista(answer?.partes)) {
      const p = por(input.partes, x?.id); const nome = limpa(x?.nome, 48); const frase = limpa(x?.frase, 110);
      if (!p || !p.novo || partes.some((y) => y.id === p.id) || (!nome && !frase)) { fora += 1; continue; }
      // Dois nomes iguais no mesmo desenho não se distinguem: o segundo fica com o que tinha.
      const livre = nome && !nomes.has(nome.toLowerCase()); if (livre) nomes.add(nome.toLowerCase());
      if (!livre && !frase) { fora += 1; continue; }
      partes.push({ id: p.id, no: p.no, nome: livre ? nome : p.nome, frase });
    }
    const dados = new Set(); const arruma = []; const novas = [];
    for (const x of lista(answer?.novas)) {
      const fs = [...new Set(lista(x?.ficheiros).map((f) => por(input.soltos, f)).filter((f) => f && !dados.has(f.id)))]; const nome = limpa(x?.nome, 48);
      if (fs.length < 2 || !nome || nomes.has(nome.toLowerCase()) || novas.length >= 6) { fora += 1; continue; }
      nomes.add(nome.toLowerCase()); for (const f of fs) dados.add(f.id); novas.push({ nome, frase: limpa(x?.frase, 110), ficheiros: fs.map((f) => f.ficheiro) });
    }
    for (const x of lista(answer?.arruma)) {
      const f = por(input.soltos, x?.ficheiro); const p = por(input.partes, x?.parte);
      if (!f || !p || dados.has(f.id) || ['base', 'arranque'].includes(p.tipo)) { fora += 1; continue; }
      dados.add(f.id); arruma.push({ ficheiro: f.ficheiro, no: p.no });
    }
    const setas = []; for (const x of lista(answer?.setas)) { const s = por(input.setas, x?.id); const frase = limpa(x?.frase, 60); if (!s || !frase || setas.some((y) => y.no === s.no)) { fora += 1; continue; } setas.push({ no: s.no, frase: frase.charAt(0).toLowerCase() + frase.slice(1) }); }
    const servicos = []; for (const x of lista(answer?.fora)) { const h = por(input.hosts, x?.id); const nome = limpa(x?.nome, 40); if (!h || !nome || servicos.some((y) => y.nome === nome)) continue; servicos.push({ host: h.host, nome, frase: limpa(x?.frase, 60) }); }
    const aplicacao = { nome: input.nova ? limpa(answer?.aplicacao?.nome, 40) : '', frase: input.nova ? limpa(answer?.aplicacao?.frase, 90) : '' };
    return { result: { aplicacao, partes, arruma, novas, setas, fora: servicos, summary: `${partes.length} partes com nome${dados.size ? `, ${dados.size} ficheiros arrumados` : ''}.` }, dropped: fora };
  },
  inputError: ({ input }) => (!lista(input?.partes).length ? 'Ainda não há partes para nomear: leia primeiro o código.' : ''),
};

/**
 * As respostas, postas em cima da leitura: o ponto de partida da leitura seguinte, que volta a contar tudo.
 * @param respostas  [{ app, result }]
 */
function comNomes(leitura, respostas) {
  const de = new Map(respostas.map((r) => [r.app, r.result])); const frases = {}; const servicos = [];
  const desenhadas = leitura.aplicacoes.map((a) => {
    const r = de.get(a.id); const partes = a.partes.map((p) => ({ id: p.id, nome: p.nome, frase: p.frase, tipo: p.tipo, mais: p.mais, fontes: [...p.caminhos] }));
    if (r) {
      for (const x of r.partes) { const p = partes.find((y) => `${a.id}/${y.id}` === x.no); if (p) { p.nome = x.nome; p.frase = x.frase || p.frase; } }
      for (const x of r.novas) { const id = require('./ler-codigo').idDe(x.nome); for (const p of partes) p.fontes = p.fontes.filter((f) => !x.ficheiros.includes(f)); partes.push({ id: partes.some((p) => p.id === id) ? `${id}-2` : id, nome: x.nome, frase: x.frase, tipo: 'modulo', mais: null, fontes: [...x.ficheiros] }); }
      for (const x of r.arruma) { const p = partes.find((y) => `${a.id}/${y.id}` === x.no); if (!p) continue; for (const y of partes) y.fontes = y.fontes.filter((f) => f !== x.ficheiro); p.fontes.push(x.ficheiro); }
      for (const s of r.setas) frases[s.no] = s.frase;
      servicos.push(...r.fora);
    }
    return { id: a.id, nome: r?.aplicacao.nome || a.nome, frase: r?.aplicacao.frase || a.frase, fontes: a.fontesAntes || a.fontes, partes: partes.filter((p) => p.fontes.length) };
  });
  return { desenhadas, frases, servicos };
}

module.exports = { nomearPartes, paraNomear, comNomes };
