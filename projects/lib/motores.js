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
  caderno_ler: 'pensar', opcoes_decisao: 'pensar', comparar_fontes: 'pensar', criticar_desenho: 'pensar', canvas_ler: 'pensar', desenhar: 'pensar', desenhar_diagrama: 'pensar',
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

const limpo = (v, max = 80) => String(v ?? '').trim().slice(0, max);
function normalizar(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const packs = Object.fromEntries(Object.entries(r.packs || {}).filter(([k, v]) => /^[a-z_]{3,40}$/.test(k) && MOTORES[v]));
  const modelos = Object.fromEntries(['sonnet', 'opus'].map((k) => [k, /^claude-[a-z0-9.-]{3,60}$/.test(limpo(r.modelos?.[k])) ? limpo(r.modelos[k]) : MOTORES[k].modelo]));
  return { packs, modelos };
}
async function ler(dataDir) {
  try { return normalizar(JSON.parse(await fs.readFile(path.join(dataDir, FILE_NAME), 'utf8'))); } catch (e) { if (e.code === 'ENOENT' || e instanceof SyntaxError) return normalizar({}); throw e; }
}
async function guardar(dataDir, muda = {}) {
  const antes = await ler(dataDir);
  const packs = { ...antes.packs };
  // «auto» gives the method back to its kind of work.
  for (const [k, v] of Object.entries(muda.packs || {})) if (v === 'auto') delete packs[k]; else packs[k] = v;
  const novo = normalizar({ packs, modelos: { ...antes.modelos, ...(muda.modelos || {}) } });
  await fs.writeFile(path.join(dataDir, FILE_NAME), `${JSON.stringify(novo, null, 2)}\n`);
  return novo;
}

/**
 * Who answers. `pedido`: what the person chose for this one ('' or 'auto': nobody chose). `tipo`: the kind asked for
 * on a page. `ligados`: which providers have a key. What a person chose is never changed behind their back: without
 * the key it is an error that says what to do.
 */
function escolher({ pack, tipo = '', pedido = '', guardado = {}, ligados = {} }) {
  const trabalho = TIPOS[tipo]?.trabalho || trabalhoDe(pack);
  const { esforco } = TRABALHOS[trabalho];
  const quer = MOTORES[pedido] ? pedido : '';
  const da = quer || (!TIPOS[tipo] && MOTORES[guardado.packs?.[pack]] ? guardado.packs[pack] : TRABALHOS[trabalho].motor);
  const m = MOTORES[da];
  const pronto = (id) => ligados[MOTORES[id].fornecedor] !== false;
  const sai = (id, porque) => ({ motor: id, nome: MOTORES[id].nome, modelo: guardado.modelos?.[id] || MOTORES[id].modelo || '', esforco, trabalho, porque });
  if (pronto(da)) return sai(da, quer ? 'escolhido por si' : guardado.packs?.[pack] === da && !TIPOS[tipo] ? 'escolhido em Definições' : TRABALHOS[trabalho].nome.toLowerCase());
  if (quer) return { erro: m.fornecedor === 'anthropic' ? `Para usar o ${m.nome}, ligue primeiro a chave do Claude em Definições, IA, «Fornecedores e chaves».` : 'Falta a chave da DeepInfra. Adicione-a em Definições, IA.', falta: m.fornecedor };
  const outro = m.fornecedor === 'anthropic' ? 'rapido' : 'sonnet';
  // Neither has a key: the first choice goes on, and the call says which key is missing.
  if (!pronto(outro)) return sai(m.fornecedor === 'anthropic' ? 'rapido' : da, TRABALHOS[trabalho].nome.toLowerCase());
  return { ...sai(outro, `o ${m.nome} ainda não está ligado`), emVezDe: da };
}
/** What Definições shows, and what the pages need to say who will answer. No keys, only whether there is one. */
function paraVer(guardado, ligados, nomes = {}) {
  return {
    ligados: { rapido: ligados.deepinfra !== false, claude: ligados.anthropic !== false },
    motores: Object.values(MOTORES).map((m) => ({ id: m.id, nome: m.nome, quando: m.quando, modelo: guardado.modelos[m.id] || '', preco: m.preco || null, pronto: ligados[m.fornecedor] !== false })),
    tipos: Object.entries(TIPOS).map(([id, t]) => ({ id, nome: t.nome, pagina: t.pagina || '', motor: TRABALHOS[t.trabalho].motor })),
    metodos: Object.entries(nomes).map(([id, nome]) => ({ id, nome, trabalho: TRABALHOS[trabalhoDe(id)].nome, de: TRABALHOS[trabalhoDe(id)].motor, escolhido: guardado.packs[id] || '' })),
  };
}
const custo = (modelo, entra, sai, guardado = {}) => {
  const id = ['sonnet', 'opus'].find((k) => (guardado.modelos?.[k] || MOTORES[k].modelo) === modelo) || (/opus/.test(modelo) ? 'opus' : /sonnet/.test(modelo) ? 'sonnet' : '');
  return id ? ((Number(entra) || 0) * MOTORES[id].preco.entra + (Number(sai) || 0) * MOTORES[id].preco.sai) / 1e6 : 0;
};

module.exports = { FILE_NAME, MOTORES, TRABALHOS, TIPOS, DE, trabalhoDe, normalizar, ler, guardar, escolher, custo, paraVer };
