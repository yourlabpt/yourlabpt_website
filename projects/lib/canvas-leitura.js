/**
 * What the project says about one aspect of the canvas, gathered from where each thing lives and
 * numbered, so a reading can point at it. And the mark of that material: when it changes, the
 * reading on the page says it is old. Nothing here is stored twice: a reading keeps its own words
 * and the names of its sources, never the sources.
 */
const crypto = require('crypto');
const G = require('../public/nova/canvas-guia');
const CM = require('../public/nova/canvas-model');
const Caderno = require('../public/nova/caderno');
const jornadas = require('../public/nova/jornada-quadro');
const ArtefactLine = require('../public/artefact-line');
const comercial = require('./nova-comercial');

const lista = (v) => (Array.isArray(v) ? v : []);
const junta = (l) => l.filter(Boolean).join('\n');
const PONTO_DE = { comprar: ['case', 'arch'], seguranca: ['qual'], dados: ['org', 'tech'], limites: ['qual', 'org'] };
const NOME_PONTO = { comprar: 'Porque não usar uma ferramenta que já existe', seguranca: 'Quem entra, e quem vê o quê', dados: 'Que dados de pessoas se guardam', limites: 'O que mais pesa, e que limites há' };

const pontos = (l) => lista(l).map((x) => `- ${x}`).join('\n');
/** The files somebody said yes to, as they are now. */
const aprovados = (snap) => new Set(lista(snap?.files).map((f) => f.path).filter((f) => ArtefactLine.fileState(snap, f)?.state === 'approved'));
/** A box that nobody wrote says how many things there are, or the first sentence of a file: the file itself comes in `doRepositorio`. */
const RESUMO = ['case', 'func', 'org', 'qual', 'habits', 'tech', 'deploy', 'arch', 'strategy', 'blocks', 'risk'];

/**
 * The files of the repository that answer one aspect, whole, each under its own name. The canvas
 * shows their first sentence: enough to look at, too little to read an aspect from (the price is in
 * the second paragraph, and the option left out is under the decision). `[onde, texto, provadas]`.
 */
function doRepositorio(snap, id) {
  const p = snap.project || {};
  const out = [];
  const vai = (...ids) => ids.includes(id);
  const aprovado = aprovados(snap);
  const por = (onde, texto, provadas = []) => out.push([onde, texto, provadas]);
  const objetivos = (nome, texto) => por(`project.md, ${nome}`, texto, aprovado.has('yourlab/project.md') ? [texto] : []);

  if (vai('case')) { objetivos('Propósito', p.purpose); objetivos('Sucesso', pontos(p.success)); }
  if (vai('qual')) objetivos('Características', pontos(lista(p.characteristics).map((c) => `${c.name}: ${c.why}${c.check ? `. Verifica-se: ${c.check}` : ''}`)));
  if (vai('risk')) { objetivos('Riscos', pontos(p.risks)); por('project.md, Assunções: ninguém as confirmou', pontos(p.assumptions)); }
  if (vai('case', 'ctx', 'org', 'tech')) objetivos('Contexto', p.context);
  if (vai('case', 'org')) por('project.md, Assunções: ninguém as confirmou', pontos(p.assumptions));

  if (vai('func')) por('As partes, e para que serve cada uma', pontos(lista(snap.requirements).filter((s) => s.purpose).map((s) => `${s.capability}: ${s.purpose}`)));

  const TEMA = { ctx: ['integracoes'], qual: ['seguranca'], tech: ['entrega', 'dados'] };
  for (const d of lista(snap.decisions).filter((x) => x.status !== 'rejected' && x.status !== 'superseded' && (id === 'arch' || TEMA[id]?.includes(x.topic)))) {
    const aceite = d.status === 'accepted';
    por(`Decisão ${String(d.number).padStart(4, '0')}, ${d.title} (${aceite ? 'aceite' : 'proposta, por aceitar'})`, junta([d.context, `O que se decidiu: ${d.decision}`, d.consequences && `O que se ganha e o que custa: ${d.consequences}`]), aceite ? [d.decision] : []);
  }
  if (vai('arch', 'risk')) por('project.md, Adiado', pontos(lista(p.deferred).map((x) => `${x.decision}: ${x.trigger}`)));
  if (vai('qual')) for (const e of lista(snap.requirements).filter((x) => /transvers|nao-func|non-func|qualidade|quality/i.test(x.capability))) por(`Regras de todo o sistema, ${e.capability}`, pontos(e.requirements.map((r) => String(r.shall || r.title).replace(/^.{0,40}? SHALL (cumprir sempre: )?/, ''))));
  if (vai('tech')) for (const d of lista(snap.diagrams).filter((x) => /implanta|deploy|por-no-ar|infra/i.test(`${x.title} ${x.file}`)).slice(0, 2)) {
    let x; try { x = JSON.parse(d.source); } catch { x = {}; }
    por(`Desenho, ${d.title}`, pontos([...lista(x.components), ...lista(x.nodes)].map((c) => [c.label, c.sublabel, c.explanation].filter(Boolean).join(': '))));
  }
  const fase = lista(snap.phases).find((f) => f.status === 'in_progress');
  if (fase && vai('func', 'org', 'risk')) por(`Fase em curso, ${fase.title}`, junta([fase.objective, pontos(fase.deliverables), lista(fase.closeCriteria).length && `Fecha quando:\n${pontos(fase.closeCriteria)}`]));
  if (vai('case', 'func')) por('Ideias, por decidir', pontos(lista(snap.ideas).filter((i) => i.state !== 'rejected').map((i) => `${i.title}: ${i.text}`)));
  if (vai('risk')) por('Perguntas por responder', pontos(lista(snap.questions).filter((q) => q.state !== 'answered').map((q) => junta([q.question, q.notes]).replace(/\n+/g, ' '))));
  return out.filter(([, t]) => String(t || '').trim());
}

/** `n`: the state as lib/nova.js reads it. `perguntas`: the canvas questions of the project. */
function fontesDe(project, n, id, perguntas = []) {
  const out = [];
  /** `provadas`: the parts a person already confirmed, decided or approved. */
  const por = (onde, texto, provadas = []) => { const t = String(texto || '').trim(); if (t) out.push({ n: out.length + 1, onde, texto: t, provadas: provadas.filter(Boolean).map(String) }); };
  const snap = project.workspace?.snapshot || {};
  const vai = (...ids) => ids.includes(id);

  for (const b of [CM.by(id), ...CM.inside(id)]) {
    const x = CM.block(snap, b.id);
    if (!x.written && RESUMO.includes(b.id)) continue;
    const cartas = x.cards.map((c) => junta([[c.title, c.decision].filter(Boolean).join(': '), c.why, ...lista(c.facts), c.open && `Em aberto: ${c.open}`]));
    // Written is not confirmed: an AI writes canvas.md too. It counts when a person approved the file.
    const certas = x.written ? (aprovados(snap).has(CM.FILE) ? x.cards.flatMap((c) => [...lista(c.facts), c.decision]) : []) : x.cards.filter((c) => c.file && !c.open && /decisions\//.test(c.file)).map((c) => c.decision);
    por(x.written ? `Canvas, ${b.name}` : `${b.name}, no repositório`, junta([x.say, x.mean, ...cartas, x.flow && x.flow.lines.map((l) => `${l.from} → ${l.to}: ${l.label}`).join('\n')]), certas);
  }
  for (const d of doRepositorio(snap, id)) por(...d);
  const respostas = n.canvas['']?.rascunho?.respostas || n.canvas['']?.emUso?.respostas || {};
  for (const q of perguntas.filter((x) => G.RESPOSTAS[x.id] === id && respostas[x.id]?.texto)) {
    const r = respostas[q.id];
    por(`Canvas, «${q.pergunta}»`, junta([r.texto, r.quem && `Quem o disse: ${r.quem}`]), r.prova === 'provado' ? [r.texto] : []);
  }
  if (vai('case', 'func', 'qual', 'org', 'risk')) por('Regras do negócio', n.regras.map((r) => `${r.texto}${r.quem ? ` (quem o disse: ${r.quem})` : ''}`).join('\n'), n.regras.filter((r) => r.quem).map((r) => r.texto));
  if (vai('func')) {
    const rs = lista(project.requirements).filter((r) => r.type !== 'test_case').slice(0, 60);
    por('Requisitos', rs.map((r) => r.title).join('\n'), rs.filter((r) => r.status === 'approved').map((r) => r.title));
    por('Jornadas', n.jornadas.slice(0, 10).map(jornadas.resumo).join('\n'), n.jornadas.filter((j) => j.estado === 'aprovada').flatMap((j) => j.passos));
  }
  if (vai('ctx', 'arch')) {
    const nome = (b) => n.blocos.find((x) => x.id === b)?.nome;
    por('Desenho', junta([...n.blocos.filter((b) => !b.pai).map((b) => `${b.nome}: ${b.frase}`), ...n.ligacoes.filter((l) => nome(l.de) && nome(l.para)).map((l) => `${nome(l.de)} → ${nome(l.para)}: ${l.frase}`)]).slice(0, 3500));
  }
  if (vai('tech', 'org') && n.alojamento.sitio) por('Publicar, onde corre', junta([`Corre em: ${n.alojamento.sitio}.`, n.alojamento.motivo, n.alojamento.custo && `Custa ${n.alojamento.custo} por mês.`]), [`Corre em: ${n.alojamento.sitio}.`, n.alojamento.custo && `Custa ${n.alojamento.custo} por mês.`]);
  if (vai('arch', 'risk')) {
    por('Decisões por tomar', n.abertas.map((d) => `${d.titulo} Opções: ${d.opcoes.map((o) => `${o.nome} (${o.ganha}; ${o.custa})`).join(' | ')}`).join('\n'));
    por('Decisões adiadas de propósito', n.adiadas.map((d) => `${d.titulo} Volta quando: ${d.sinal}`).join('\n'), n.adiadas.map((d) => d.sinal));
  }
  if (vai('risk')) {
    por('Riscos escritos', lista(project.risks).map((r) => (typeof r === 'string' ? r : junta([r?.title, r?.text, r?.mitigation]))).join('\n'));
    por('Observar, problemas', n.problemas.map((p) => `${p.titulo} ${p.licao ? `Aprendeu-se: ${p.licao}` : ''}`).join('\n'), n.problemas.map((p) => p.titulo));
  }
  for (const [k, p] of Object.entries(n.pontos)) if (PONTO_DE[k]?.includes(id)) por(NOME_PONTO[k], p.texto, [p.texto]);
  if (vai('org')) por('Fases', comercial.fasesDe(project).filter((f) => !comercial.faseDeModelo(f.nome)).slice(0, 8).map((f) => `Fase ${f.numero}: ${f.nome}${f.semanas ? `, ${f.semanas} semanas` : ''}. ${f.objectivo}`).join('\n'));
  if (vai('case', 'ctx', 'risk', 'org')) por('O que se leu na internet', n.factos.slice(0, 20).map((f) => f.facto).join('\n'), n.factos.map((f) => f.facto));
  const c = n.cadernos[''];
  if (c) por('Caderno de decisões', c.caixas.filter(Caderno.decidida).map((x) => `${x.codigo} ${Caderno.nomeMarca(x) || 'decidido'}: ${Caderno.emFrase(x)}`).join('\n').slice(0, 3500), c.caixas.filter(Caderno.decidida).map(Caderno.emFrase));
  por('O que a pessoa contou', n.ideia || n.pacote?.contado);
  por('A descrição do projecto', project.description);
  const outros = G.ASPECTOS.filter((a) => a.id !== id).map((a) => { const s = CM.block(snap, a.id).say || perguntas.filter((q) => G.RESPOSTAS[q.id] === a.id && respostas[q.id]?.texto).map((q) => `${q.pergunta} ${respostas[q.id].texto}`)[0]; return s && !/^\d/.test(s) ? `${G.nome(a.id)}: ${s}` : ''; });
  por('Os outros aspectos, numa frase', junta(outros));
  return out;
}

/**
 * The files of the repository, each once, for whoever reads the whole project and not one aspect
 * (the caderno): with the questions somebody already answered, so that nobody asks them again.
 */
function documentos(snap, { max = 26000, cada = 2600 } = {}) {
  if (!snap) return '';
  const vistos = new Map();
  for (const id of ['case', 'org', 'qual', 'risk', 'func', 'ctx', 'tech', 'arch']) for (const [onde, texto] of doRepositorio(snap, id)) if (!vistos.has(onde)) vistos.set(onde, String(texto).slice(0, cada));
  const respondidas = lista(snap.questions).filter((q) => q.state === 'answered').map((q) => `${q.question} ${q.answer}`);
  if (respondidas.length) vistos.set('Perguntas já respondidas', pontos(respondidas).slice(0, cada));
  return [...vistos].map(([onde, texto]) => `[${onde}]\n${texto}`).join('\n\n').slice(0, max);
}
/** Is it being used already? What is live is not asked as if it were about to be built. */
const emUso = (snap) => ['validation', 'delivery', 'operations'].includes(snap?.project?.stage);

/** What the reading was made from. Another text, another mark. */
const marcaDe = (fontes) => crypto.createHash('sha1').update(fontes.map((f) => `${f.onde}\n${f.texto}\n${f.provadas.join('\n')}`).join('\n\n')).digest('hex').slice(0, 12);

/** The three searches that cover the eight aspects of one competitor. The first stays on its own site. */
const pesquisasDe = ({ nome, site, faz }) => [
  { pergunta: `${nome} preços funcionalidades para quem é`, ...(site ? { sitios: [site] } : {}) },
  { pergunta: `${nome} ${faz || ''} avaliações clientes opiniões queixas número de clientes`.replace(/\s+/g, ' ') },
  { pergunta: `${nome} ${faz || ''} integrações dados RGPD novidades estado do serviço cancelar`.replace(/\s+/g, ' ') },
];
/** The pages of every search in one list, each once, numbered again. */
const juntarPaginas = (listas, max = 16) => { const vistas = new Set(); return listas.flat().filter((f) => { const k = f.url.replace(/[#?].*$/, '').replace(/\/$/, ''); return !vistas.has(k) && vistas.add(k); }).slice(0, max).map((f, i) => ({ ...f, n: i + 1 })); };

module.exports = { fontesDe, documentos, emUso, marcaDe, pesquisasDe, juntarPaginas };
