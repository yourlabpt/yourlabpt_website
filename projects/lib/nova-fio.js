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

module.exports = { doProjecto, porLigar };
