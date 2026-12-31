/**
 * Which model answers a request made on a page. Every method (lib/prompt-packs.js) is one kind of work, and the
 * kind says who does it: to tidy a text, the cheap one; to write from the project, Sonnet; to find what clashes,
 * to weigh a choice or to draw, Opus. A person changes it for one request, or for every request of a method in
 * Definições, IA. Without a key for Claude everything goes on as before, on the cheap one, and says so.
 *
 * Pure, but for reading and writing its own small file (no secrets in it: the keys are in llm-provider-settings).
 */
const fs = require('fs').promises;
const path = require('path');

const FILE_NAME = 'nova-motores.json';
/** Prices in dollars per million tokens, from platform.claude.com on 30-12-2026. The model ids can be changed in Definições. */
const MOTORES = {
  rapido: { id: 'rapido', nome: 'Rápido', fornecedor: 'deepinfra', quando: 'Barato e curto: arrumar uma frase, explicar.' },
  sonnet: { id: 'sonnet', nome: 'Sonnet', fornecedor: 'anthropic', modelo: 'claude-sonnet-5-6', preco: { entra: 2, sai: 10 }, quando: 'Escrever a partir do projecto, copiar um plano, responder.' },
  opus: { id: 'opus', nome: 'Opus', fornecedor: 'anthropic', modelo: 'claude-opus-5-6', preco: { entra: 4, sai: 20 }, quando: 'Pensar: o que choca, o que falta, que escolha fazer.' },
};
const TRABALHOS = {
  arrumar: { nome: 'Arrumar', motor: 'rapido', esforco: 'low' },
  responder: { nome: 'Responder', motor: 'sonnet', esforco: 'low' },
  escrever: { nome: 'Escrever', motor: 'sonnet', esforco: 'medium' },
  pensar: { nome: 'Pensar a fundo', motor: 'opus', esforco: 'high' },
};
/** The kind of work of each method. What is not here writes. */
const DE = {
  melhorar_texto: 'arrumar', explicar: 'arrumar', perguntas_pesquisa: 'arrumar', nomear_partes: 'arrumar',
  trabalhar_pagina: 'responder', perceber_pedido: 'responder', ligar_modulos: 'responder', resumir_pesquisa: 'responder', explicar_codigo: 'responder', caderno_corrigir: 'escrever',
  caderno_ler: 'pensar', opcoes_decisao: 'pensar', comparar_fontes: 'pensar', criticar_desenho: 'pensar', canvas_ler: 'pensar', codigo_ler: 'escrever', codigo_ecras: 'escrever', codigo_estrutura: 'pensar', codigo_tecnologia: 'pensar', codigo_pecas: 'pensar', desenhar: 'pensar', desenhar_diagrama: 'pensar',
  dividir_pecas: 'pensar', split_task: 'pensar', impact: 'pensar', resolve_task: 'pensar', juntar_versoes: 'pensar', melhorar_metodo: 'pensar',
};
const trabalhoDe = (pack) => (TRABALHOS[DE[pack]] ? DE[pack] : 'escrever');

/** What a person can ask for in the box at the end of a page. The words say which one it is; a touch changes it. */
const TIPOS = {
  responder: { nome: 'Responder', trabalho: 'responder' },
  propor: { nome: 'Propor uma mudança', trabalho: 'escrever' },
  corrigir: { nome: 'Corrigir o caderno', trabalho: 'escrever', pagina: 'Caderno' },
  pensar: { nome: 'Pensar a fundo', trabalho: 'pensar' },
};

/** How much Claude thinks before it writes (`output_config.effort`). The cheap one has no such thing. */
const ESFORCOS = { low: 'Baixo', medium: 'Médio', high: 'Alto', xhigh: 'Muito alto', max: 'Máximo' };
/** Two methods are always one of those kinds: what was chosen for the kind is what counts. */
const TIPO_DE = { trabalhar_pagina: 'responder', caderno_corrigir: 'corrigir' };
/**
 * What a person chose, in one word that goes everywhere the model goes: «opus:high», «opus» (the effort that is
 * suggested), «:low» (the model that is suggested), or nothing. What is not known counts as not chosen.
 */
function lerEscolha(v) {
  const [m = '', e = ''] = String(v ?? '').split(':');
  return { motor: Object.hasOwn(MOTORES, m) ? m : '', esforco: Object.hasOwn(ESFORCOS, e) ? e : '' };
}
const emEscolha = (v) => { const { motor, esforco } = lerEscolha(v); return esforco ? `${motor}:${esforco}` : motor; };

const limpo = (v, max = 80) => String(v ?? '').trim().slice(0, max);
function normalizar(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const escolhas = (o, serve) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => serve(k)).map(([k, v]) => [k, emEscolha(v)]).filter(([, v]) => v));
  const packs = escolhas(r.packs, (k) => /^[a-z_]{3,40}$/.test(k) && !TIPO_DE[k]);
  const tipos = escolhas(r.tipos, (k) => Boolean(TIPOS[k]));
  const modelos = Object.fromEntries(['sonnet', 'opus'].map((k) => [k, /^claude-[a-z0-9.-]{3,60}$/.test(limpo(r.modelos?.[k])) ? limpo(r.modelos[k]) : MOTORES[k].modelo]));
  return { packs, tipos, modelos };
}
async function ler(dataDir) {
  try { return normalizar(JSON.parse(await fs.readFile(path.join(dataDir, FILE_NAME), 'utf8'))); } catch (e) { if (e.code === 'ENOENT' || e instanceof SyntaxError) return normalizar({}); throw e; }
}
async function guardar(dataDir, muda = {}) {
  const antes = await ler(dataDir);
  // An empty choice gives it back to what the platform suggests.
  const novo = normalizar({ packs: { ...antes.packs, ...(muda.packs || {}) }, tipos: { ...antes.tipos, ...(muda.tipos || {}) }, modelos: { ...antes.modelos, ...(muda.modelos || {}) } });
  await fs.writeFile(path.join(dataDir, FILE_NAME), `${JSON.stringify(novo, null, 2)}\n`);
  return novo;
}

/**
 * Who answers. `pedido`: what the person chose for this one (see lerEscolha). `tipo`: the kind asked for
 * on a page. `ligados`: which providers have a key. What a person chose is never changed behind their back: without
 * the key it is an error that says what to do.
 */
function escolher({ pack, tipo = '', pedido = '', guardado = {}, ligados = {} }) {
  const genero = TIPOS[tipo] ? tipo : TIPO_DE[pack] || '';
  const trabalho = TIPOS[genero]?.trabalho || trabalhoDe(pack);
  const dito = lerEscolha(pedido);
  const casa = lerEscolha(genero ? guardado.tipos?.[genero] : guardado.packs?.[pack]);
  const quer = dito.motor;
  const da = quer || casa.motor || TRABALHOS[trabalho].motor;
  const esforco = dito.esforco || casa.esforco || TRABALHOS[trabalho].esforco;
  const m = MOTORES[da];
  const pronto = (id) => ligados[MOTORES[id].fornecedor] !== false;
  const sai = (id, porque) => ({ motor: id, nome: MOTORES[id].nome, modelo: guardado.modelos?.[id] || MOTORES[id].modelo || '', esforco: MOTORES[id].fornecedor === 'anthropic' ? esforco : '', trabalho, porque });
  if (pronto(da)) return sai(da, quer ? 'escolhido por si' : casa.motor ? 'escolhido em Definições' : TRABALHOS[trabalho].nome.toLowerCase());
  if (quer) return { erro: m.fornecedor === 'anthropic' ? `Para usar o ${m.nome}, ligue primeiro a chave do Claude em Definições, IA, «Fornecedores e chaves».` : 'Falta a chave da DeepInfra. Adicione-a em Definições, IA.', falta: m.fornecedor };
  const outro = m.fornecedor === 'anthropic' ? 'rapido' : 'sonnet';
  // Neither has a key: the first choice goes on, and the call says which key is missing.
  if (!pronto(outro)) return sai(m.fornecedor === 'anthropic' ? 'rapido' : da, TRABALHOS[trabalho].nome.toLowerCase());
  return { ...sai(outro, `o ${m.nome} ainda não está ligado`), emVezDe: da };
}
/** What Definições shows, and what the pages need to say who will answer. No keys, only whether there is one. */
function paraVer(guardado, ligados, nomes = {}) {
  // `de`, `deEsforco`: what is suggested. `escolhido`, `esforco`: what somebody put in its place, or nothing.
  const um = (trabalho, escolha) => { const e = lerEscolha(escolha); return { trabalho: TRABALHOS[trabalho].nome, de: TRABALHOS[trabalho].motor, deEsforco: TRABALHOS[trabalho].esforco, escolhido: e.motor, esforco: e.esforco }; };
  return {
    esforcos: Object.entries(ESFORCOS),
    ligados: { rapido: ligados.deepinfra !== false, claude: ligados.anthropic !== false },
    motores: Object.values(MOTORES).map((m) => ({ id: m.id, nome: m.nome, quando: m.quando, modelo: guardado.modelos[m.id] || '', preco: m.preco || null, pronto: ligados[m.fornecedor] !== false })),
    tipos: Object.entries(TIPOS).map(([id, t]) => ({ id, nome: t.nome, pagina: t.pagina || '', ...um(t.trabalho, guardado.tipos?.[id]) })),
    metodos: Object.entries(nomes).filter(([id]) => !TIPO_DE[id]).map(([id, nome]) => ({ id, nome, ...um(trabalhoDe(id), guardado.packs[id]) })),
  };
}
const custo = (modelo, entra, sai, guardado = {}) => {
  const id = ['sonnet', 'opus'].find((k) => (guardado.modelos?.[k] || MOTORES[k].modelo) === modelo) || (/opus/.test(modelo) ? 'opus' : /sonnet/.test(modelo) ? 'sonnet' : '');
  return id ? ((Number(entra) || 0) * MOTORES[id].preco.entra + (Number(sai) || 0) * MOTORES[id].preco.sai) / 1e6 : 0;
};

module.exports = { FILE_NAME, MOTORES, TRABALHOS, TIPOS, ESFORCOS, DE, trabalhoDe, lerEscolha, emEscolha, normalizar, ler, guardar, escolher, custo, paraVer };
