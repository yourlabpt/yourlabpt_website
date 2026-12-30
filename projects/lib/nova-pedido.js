/**
 * What a request may be tied to: everything the project already says, one line each, under the
 * field a person knows it by (public/nova/pedido-texto.js, CAMPOS). The person writes one
 * sentence; the AI picks from this closed list and says why (packs preparar_pedido); the person
 * takes out or adds, reads the whole text, and only then sends it.
 *
 * Without an AI the list still works: the lines that speak of the same things are suggested.
 * Pure: project in, lines out. Nothing here is kept.
 */
const nova = require('./nova');
const C4 = require('../public/nova/c4');
const Ideias = require('../public/nova/ideias');
const SQ = require('../public/nova/sequencia');
const jornadas = require('../public/nova/jornada-quadro');
const { CAMPOS } = require('../public/nova/pedido-texto');
const { SECRET_PATTERNS } = require('./fitness');

// Enough to choose from, small enough to read. What does not fit is counted, never dropped in silence.
const MAX = { requisito: 30 };
const MAX_OUTROS = 14;

const lista = (v) => (Array.isArray(v) ? v : []);
const linha = (v, max = 240) => { const t = String(v || '').replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t; };
const VAZIAS = new Set('para pelo pela como quando onde esta este isso mais cada todos todas aplicacao sistema plataforma pessoa cliente quero queria poder deve fazer mudar passar'.split(' '));
/** The words that say what a text is about, cut to their first letters: «marcar» meets «marcações». */
const palavras = (v) => new Set((String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{4,}/g) || []).filter((p) => !VAZIAS.has(p)).map((p) => p.slice(0, 5)));

/**
 * The module a request speaks of, and what is tied to it (lib/nova-fio.js): its reasons, rules, decisions and
 * requirements weigh more, even when they use other words. Names are the lines' own, so nothing new is said.
 */
function doModulo(project, texto) {
  const f = require('./nova-fio').doProjecto(project);
  const pesos = new Map();
  for (const { id } of f.falaDe(texto, 2)) {
    const m = f.modulo(id);
    for (const l of Object.values(m.itens)) for (const x of l) if (x.de !== 'talvez') pesos.set(linha(f.nos.get(x.id).nome, 160).toLowerCase(), x.id.startsWith('requisito:') ? 0.4 : 1.2);
  }
  return pesos;
}

/** Every line of the project, before choosing: { campo, nome, texto }. */
function tudo(project, sub = '') {
  const n = nova.ler(project);
  const snap = project?.workspace?.snapshot || {};
  const aqui = (x) => !sub || !x.sub || x.sub === sub;
  const out = [];
  const por = (campo, nome, texto = '') => { if (linha(nome)) out.push({ campo, nome: linha(nome, 160), texto: linha(texto) }); };

  if (snap.project?.purpose) por('razao', 'Para que serve', snap.project.purpose);
  const canvas = n.canvas[sub] || n.canvas[''] || {};
  const respostas = (canvas.emUso || canvas.rascunho)?.respostas || {};
  for (const q of sub ? nova.perguntasDe(project, sub) : nova.perguntasDoCanvas(project)) if (respostas[q.id]?.texto) por('razao', q.nome, `${respostas[q.id].texto}${respostas[q.id].prova === 'provado' ? '' : ' (palpite, por confirmar)'}`);
  const caso = snap.canvas?.blocks?.case;
  if (caso?.say) por('razao', 'Caso de negócio', caso.say);
  const ciclo = n.ciclos.find((c) => c.estado === 'em_curso');
  if (ciclo) por('razao', 'A meta desta semana', ciclo.meta);

  for (const r of nova.regrasDe(project).filter(aqui)) por('regra', r.texto, r.quem ? `quem a pode mudar é ${r.quem}` : '');

  // The same requirement can be in the repository and on the platform: the repository's says where it is.
  const vistos = new Set();
  const requisito = (r, chave, ficheiro = '') => {
    const titulo = linha(r.title).toLowerCase();
    if (!titulo || vistos.has(titulo) || ['test_case', 'out_of_scope'].includes(r.type)) return;
    vistos.add(titulo);
    const engenharia = Ideias.etiquetaDe(r, n.rotulos[chave]).grupo === 'engenharia';
    por(engenharia ? 'modo' : 'requisito', r.title, [linha(r.shall || r.description, 200), ficheiro && `(${ficheiro})`].filter(Boolean).join(' '));
  };
  if (!sub) for (const s of lista(snap.requirements)) for (const r of lista(s.requirements)) requisito(r, `${s.capability}/${r.id || r.title}`, `openspec/specs/${s.capability}/spec.md`);
  for (const r of lista(project?.requirements).filter((x) => !sub || n.etiquetas[x.id] === sub)) requisito(r, r.id);

  for (const j of n.jornadas.filter(aqui)) por('desenho', `Jornada «${linha(j.titulo, 100)}»`, jornadas.resumo(j));
  for (const s of n.sequencias.filter(aqui)) por('desenho', `Sequência «${linha(s.titulo, 100)}»`, `${s.ficheiro ? `(${s.ficheiro}) ` : ''}${SQ.palavras(s.desenho)}`);
  if (!sub) for (const d of lista(snap.diagrams)) por('desenho', `Diagrama «${linha(d.title, 100)}»`, `${d.kindLabel ? `${d.kindLabel}, em ` : ''}${d.file}`);
  if (!sub) for (const w of lista(snap.workflows)) por('desenho', `Percurso «${linha(w.title, 100)}»`, w.file);

  for (const adr of lista(snap.decisions).filter((x) => x.status === 'accepted')) por('decisao', adr.title, `${String(adr.decision || '').split('\n')[0]}${adr.file ? ` (${adr.file})` : ''}`);
  for (const [id, nome] of [['comprar', 'Porque não uma ferramenta feita'], ['seguranca', 'Quem entra e o que vê'], ['dados', 'Dados de pessoas'], ['limites', 'Limites']]) if (n.pontos[id]?.texto) por('decisao', nome, n.pontos[id].texto);

  for (const c of lista(snap.project?.characteristics)) por('modo', c.name, [c.why, c.check && `verifica-se: ${c.check}`].filter(Boolean).join('; '));
  for (const r of nova.verCasa().regras.split('\n')) por('modo', r);

  const nomes = (ids) => ids.map((id) => n.blocos.find((x) => x.id === id)?.nome).filter(Boolean).slice(0, 4).join(', ');
  // Changing a part may break the ones that need it: who builds has to know which.
  const precisa = (b) => { const l = nomes(n.ligacoes.filter((x) => x.para === b.id).map((x) => x.de)); return l && `é preciso para ${l}`; };
  for (const b of n.blocos.filter((x) => !['pessoa', 'sistema'].includes(x.tipo) && (!sub || !x.sub || x.sub === sub))) {
    por('codigo', b.nome, [b.frase, precisa(b), lista(b.ficheiros).length ? `código em ${b.ficheiros.slice(0, 4).join(', ')}` : b.tipo === 'externo' ? 'serviço de fora' : C4.papelDe(b) ? C4.nomePapel(C4.papelDe(b)).toLowerCase() : ''].filter(Boolean).join('; '));
  }
  return out.filter((x) => !SECRET_PATTERNS.some(([p]) => p.test(`${x.nome} ${x.texto}`)));
}

/** The list the AI and the person choose from: what speaks of the request first, each with a short id. */
function ligaveis(project, { sub = '', texto = '' } = {}) {
  const alvo = palavras(texto);
  const linhas = tudo(project, sub).map((x, i) => ({ ...x, i, tem: palavras(`${x.nome} ${x.texto}`) }));
  // A word that is everywhere («dona», in a salon) says little; one that few lines have says what this is about.
  const perto = sub || !texto ? new Map() : doModulo(project, texto);
  const valor = new Map([...alvo].map((p) => [p, linhas.filter((x) => x.tem.has(p)).length]).map(([p, em]) => [p, em ? Math.log((linhas.length + 1) / em) : 0]));
  const l = linhas.map(({ tem, ...x }) => ({ ...x, peso: [...tem].reduce((s, p) => s + (valor.get(p) || 0), 0) + (perto.get(x.nome.toLowerCase().replace(/^(jornada|sequência|diagrama|percurso) «(.*)»$/, '$2')) || 0) }));
  const itens = [];
  const fora = {};
  for (const c of CAMPOS) {
    const seus = l.filter((x) => x.campo === c.id).sort((a, b) => b.peso - a.peso || a.i - b.i);
    const max = MAX[c.id] || MAX_OUTROS;
    seus.slice(0, max).forEach(({ i, ...x }, k) => itens.push({ id: `${c.letra}${k + 1}`, ...x }));
    if (seus.length > max) fora[c.id] = seus.length - max;
  }
  return { itens, fora };
}

/** The closed list, as the AI reads it. */
function emTexto({ itens, fora }) {
  return CAMPOS.map((c) => {
    const seus = itens.filter((x) => x.campo === c.id);
    return seus.length ? `${c.nome}:\n${seus.map((x) => `${x.id} | ${x.nome}${x.texto ? ` | ${linha(x.texto, 150)}` : ''}`).join('\n')}${fora[c.id] ? `\n(e mais ${fora[c.id]}, que falam de outras coisas)` : ''}` : '';
  }).filter(Boolean).join('\n\n');
}

/** What the AI chose, back to whole lines. An id that is not on the list, or has no reason, is thrown away. */
function escolhidas(resposta, itens) {
  const raw = lista(resposta);
  const vistos = new Set();
  const liga = raw.map((x) => ({ x: itens.find((y) => y.id === String(x?.id || '').trim()), porque: linha(x?.porque) }))
    .filter(({ x, porque }) => x && porque && !vistos.has(x.id) && vistos.add(x.id)).slice(0, 12)
    .map(({ x, porque }) => ({ id: x.id, campo: x.campo, nome: x.nome, texto: x.texto, porque }));
  return { liga, fora: raw.length - liga.length };
}

/** Without an AI: at most two per field, and only what shares with the request a word that few other lines have. */
const sugeridas = ({ itens }) => CAMPOS.flatMap((c) => itens.filter((x) => x.campo === c.id && x.peso >= 1).slice(0, 2)).map(({ id, campo, nome, texto }) => ({ id, campo, nome, texto, porque: '' }));

module.exports = { ligaveis, emTexto, escolhidas, sugeridas };
