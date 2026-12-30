/**
 * The thread from the business to the code, on the server: the project as it is stored, handed to
 * the same reader the pages use (public/nova/fio.js). For what the AI reads and is asked.
 */
const Fio = require('../public/nova/fio');
const nova = require('./nova');

const doProjecto = (project, { indice = null } = {}) => Fio.fazer(Fio.deProjecto({
  n: nova.ler(project), snap: project?.workspace?.snapshot || {}, daqui: project?.requirements, perguntas: nova.perguntasDoCanvas(project), regras: nova.regrasDe(project),
  tarefas: project?.workItems, indice,
}));

const corta = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };
const SOLTOS = ['razao', 'regra', 'jornada', 'decisao', 'ecra'];

/** What the AI needs to propose the missing ties: the modules, and what still belongs to none for sure. Short ids: it copies them. */
function porLigar(project, opcoes) {
  const f = doProjecto(project, opcoes);
  const modulos = f.modulos.map((m, i) => ({ id: `M${i + 1}`, no: m.areas[0] || m.blocos[0], nome: m.nome, diz: corta([m.frase, m.itens.requisito.slice(0, 6).map((x) => f.nos.get(x.id).nome).join('; ')].filter(Boolean).join('. Promete: '), 420) }));
  const itens = [];
  for (const t of SOLTOS) for (const no of f.nos.values()) if (no.tipo === t && !f.modulos.some((m) => m.itens[t].some((x) => x.id === no.id && x.de !== 'talvez'))) itens.push({ id: `${{ razao: 'P', regra: 'R', jornada: 'J', decisao: 'D', ecra: 'E' }[t]}${itens.filter((x) => x.no.startsWith(`${t}:`)).length + 1}`, no: no.id, tipo: Fio.nomeTipo(t), nome: corta(no.nome, 160), diz: corta(no.frase, 260) });
  return { modulos: modulos.slice(0, 60), itens: itens.slice(0, 60) };
}

/** The whole project in few words, for the AI to say which parts a request needs. Short ids: it copies them. */
function paraPerceber(project) {
  const f = doProjecto(project);
  const snap = project?.workspace?.snapshot || {};
  const modulos = f.modulos.filter((m) => m.itens.requisito.length || m.frase).slice(0, 60).map((m, i) => ({ id: `M${i + 1}`, no: m.id, nome: m.nome, diz: corta([m.frase, m.itens.requisito.slice(0, 7).map((x) => corta(f.nos.get(x.id).nome, 60)).join('; ')].filter(Boolean).join('. Promete: '), 340) }));
  const itens = [];
  const por = (letra, tipo, l) => l.forEach((x, i) => itens.push({ id: `${letra}${i + 1}`, no: x.id, tipo, nome: corta(x.nome, 130), diz: corta(x.diz, 130) }));
  const de = (t, max) => [...f.nos.values()].filter((x) => x.tipo === t).slice(0, max).map((x) => ({ id: x.id, nome: x.nome, diz: x.frase }));
  por('P', 'razão', de('razao', 14)); por('G', 'regra', de('regra', 30)); por('J', 'jornada', de('jornada', 20)); por('D', 'decisão', de('decisao', 30));
  por('S', 'diagrama', [...nova.ler(project).sequencias.map((s) => ({ id: `desenho:seq:${s.id}`, nome: s.titulo, diz: '' })), ...(snap.diagrams || []).map((d) => ({ id: `desenho:${d.file}`, nome: d.title, diz: d.kindLabel || '' }))].slice(0, 30));
  return { modulos, itens };
}

module.exports = { doProjecto, porLigar, paraPerceber };
