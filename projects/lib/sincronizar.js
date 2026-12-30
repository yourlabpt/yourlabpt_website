/**
 * «Sincronizar o repositório», whole: the documents and the code are read, the parts are found and
 * counted (lib/ler-codigo.js), the AI names only what is new (lib/packs-leitura.js), and the drawings
 * come out ready (lib/desenho-lido.js). It ends in a proposal: nothing is written until a person says yes.
 *
 * Without the AI, or when it fails, everything still happens: new parts keep the name of their folder.
 * When nothing in the code changed since the last reading, nothing is asked and nothing is spent.
 */
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { lerCodigo, idDe } = require('./ler-codigo');
const { jaDesenhado, desenhar } = require('./desenho-lido');
const { paraNomear, comNomes } = require('./packs-leitura');
const { emParalelo } = require('./em-paralelo');
const nova = require('./nova');

const lista = (v) => (Array.isArray(v) ? v : []);
// Sobe quando a leitura passa a ver mais: uma proposta feita pela versão de antes não serve de desculpa para não ler.
const VERSAO = 1;
const MAX_APPS = 4; // de cada vez, à IA

/** A marca do código e dos desenhos: igual, e não há nada de novo a dizer. */
const marcaDe = (indice, snapshot) => crypto.createHash('sha1').update(JSON.stringify([indice.files.map((f) => [f.path, f.lines, f.symbols.map((s) => s.h)]), lista(snapshot?.diagrams).filter((d) => d.kind === 'architecture').map((d) => d.source), lista(snapshot?.requirements).map((s) => [s.title, lista(s.requirements).length])])).digest('hex').slice(0, 16);

/** Quem usa o produto, se o projecto já o diz. */
const pessoasDe = (project) => { const n = nova.ler(project); const l = [...n.pessoas, ...n.blocos.filter((b) => !b.pai && b.tipo === 'pessoa')].map((p) => ({ nome: p.nome, frase: p.frase })); return l.filter((p, i) => l.findIndex((x) => x.nome.toLowerCase() === p.nome.toLowerCase()) === i).slice(0, 6); };

/**
 * @param pedirIA  (input) => { result, costUsd } | { error }, ou null para não usar a IA
 * @returns a proposta: { marca, ficheiros, mudou, nada, areas, aplicacoes, dificuldades, contas, porConfirmar, ia }
 */
async function sincronizar({ project, indice, snapshot = {}, pedirIA = null, hoje = '' }) {
  const ja = jaDesenhado(snapshot);
  let leitura = lerCodigo(indice, { desenhadas: ja.aplicacoes });
  const ia = { usada: false, pedidos: 0, custoUsd: 0, erro: '', arrumados: 0 }; let frases = {}; let servicos = [];
  if (pedirIA) {
    const ditas = (id) => { const n = ja.niveis.find((x) => x.qual === 'partes' && lista(ja.aplicacoes.find((a) => a.id === id)?.partes).some((p) => lista(x.diagrama.components).some((c) => c === p.mais))); return lista(n?.diagrama.connections).map((l) => `${id}/${l.from}>${id}/${l.to}`); };
    const sobre = [project?.name, project?.description, lista(snapshot.project?.purpose ? [snapshot.project.purpose] : [])[0]].filter(Boolean).join('. ');
    const areas = lista(snapshot.requirements).map((s) => s.title || s.capability).filter((t) => !/^(backend|frontend|api)$/i.test(t));
    const pedidos = leitura.aplicacoes.filter((a) => a.partes.length >= 3).slice(0, MAX_APPS).map((a) => paraNomear(leitura, { ...a, setasDitas: ditas(a.id) }, { sobre, areas })).filter(Boolean);
    const respostas = await emParalelo(pedidos, async (input) => { const r = await Promise.resolve(pedirIA(input)).catch((e) => ({ error: e.message })); return { app: input.app, ...r }; }, 2);
    const boas = respostas.filter((r) => r.result);
    Object.assign(ia, { usada: boas.length > 0, pedidos: pedidos.length, custoUsd: respostas.reduce((n, r) => n + (Number(r.costUsd) || 0), 0), erro: respostas.find((r) => r.error)?.error || '', arrumados: boas.reduce((n, r) => n + r.result.arruma.length + r.result.novas.reduce((m, x) => m + x.ficheiros.length, 0), 0) });
    if (boas.length) {
      const nomes = comNomes(leitura, boas); frases = nomes.frases; servicos = nomes.servicos;
      // Os nomes e os donos novos são o ponto de partida; os números contam-se todos outra vez.
      const hosts = leitura.porDizer;
      leitura = lerCodigo(indice, { desenhadas: nomes.desenhadas });
      for (const s of servicos) if (!leitura.fora.some((f) => f.nome.toLowerCase() === s.nome.toLowerCase())) leitura.fora.push({ id: idDe(s.nome), nome: s.nome, frase: s.frase || 'serviço de fora', prova: lista(hosts.find((h) => h.host === s.host)?.ficheiros), biblioteca: '', de: [] });
    }
  }
  const d = desenhar({ leitura, snapshot, indice, nome: project?.name || 'O sistema', pessoas: pessoasDe(project || {}), frases, hoje });
  const antes = new Map(lista(snapshot.diagrams).map((x) => [x.file, x.source]));
  const igual = (f) => { try { return antes.has(f.path) && JSON.stringify(JSON.parse(antes.get(f.path))) === JSON.stringify(JSON.parse(f.content)); } catch { return false; } };
  return {
    marca: marcaDe(indice, snapshot), ficheiros: d.ficheiros.filter((f) => !igual(f)), mudou: d.mudou, nada: d.nada, areas: d.areas, porConfirmar: d.porConfirmar, dificuldades: leitura.dificuldades, contas: leitura.contas, ia,
    aplicacoes: leitura.aplicacoes.map((a) => ({ id: a.id, nome: a.nome, tipo: a.tipo, ficheiros: a.nFicheiros, linhas: a.linhas, rotas: a.rotas, partes: a.partes.map((p) => ({ nome: p.nome, frase: p.frase, tipo: p.tipo, ficheiros: p.nFicheiros, linhas: p.linhas, rotas: p.rotas.length, tabelas: p.tabelas.length })) })),
    fora: leitura.fora.map(({ nome, frase, prova, biblioteca }) => ({ nome, frase, prova: prova[0] || biblioteca })),
  };
}

// ---- a proposta espera por um sim, fora do projecto: fala de código privado e é grande
const ficheiroDe = (dataDir, id) => path.join(dataDir, 'leituras', `${String(id).replace(/[^\w-]/g, '')}.json`);
const ler = async (dataDir, id) => { try { return JSON.parse(await fs.readFile(ficheiroDe(dataDir, id), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
async function guardar(dataDir, id, dados) { const f = ficheiroDe(dataDir, id); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(`${f}.tmp`, JSON.stringify(dados)); await fs.rename(`${f}.tmp`, f); return dados; }
/** O que as páginas vêem: tudo, menos o texto dos ficheiros. */
const paraVer = (p) => (p ? { ...p, ficheiros: p.ficheiros.map((f) => f.path) } : null);

module.exports = { VERSAO, sincronizar, marcaDe, ler, guardar, paraVer };
