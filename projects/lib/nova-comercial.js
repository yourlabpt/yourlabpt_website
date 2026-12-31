/**
 * The delivery phases and the commercial proposal, joined: one list of phases feeds the plan, the
 * work and what the client signs. The proposal keeps what it promised, phase by phase; closing a
 * phase makes its payment due; and when the plan and the accepted proposal stop saying the same, both are shown.
 *
 * No money here. Amounts live only in the proposal's own file, as decided (proposal-generator.js,
 * stripBudgetFromProject), so nothing the AI or the client's page reads carries them. Pure.
 */
const lista = (v) => (Array.isArray(v) ? v : []);
const texto = (v, max = 400) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const semAcento = (t) => texto(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** «Fase 2 - Relatórios» and «Relatórios» are the same phase. */
const nomeCurto = (t) => texto(t, 160).replace(/^\s*fase\s*\d+\s*[-–·:.]\s*/i, '') || texto(t, 160);
/** The three phases every project was born with, still in their first words (proposal-generator.js, defaultPlanPhases): an example, and nobody's plan. */
const MODELO = new Set(['mvp validavel', 'operacao e relatorios', 'integracoes finais']);
const faseDeModelo = (nome) => MODELO.has(nomeIgual(nome));
const deModelo = (fases) => fases.length === 3 && fases.every((f) => faseDeModelo(f.nome));
const nomeIgual = (t) => semAcento(nomeCurto(t)).replace(/[^a-z0-9]+/g, ' ').trim();

const ESTADOS = ['rascunho', 'enviada', 'aceite', 'recusada', 'substituida'];
const PARA_CLIENTE = new Set(['functional', 'stakeholder', 'undefined', '']);

/**
 * The phases that count: those in the repository when there are any (it is what the AI builds from),
 * else the ones kept in the platform. Never both.
 */
function fasesDe(project) {
  const foto = project?.workspace?.snapshot || {};
  const specs = new Map(lista(foto.requirements).map((s) => [s.capability, s]));
  const meus = lista(project?.requirements).filter((r) => r.type !== 'test_case' && r.type !== 'out_of_scope');
  const da = (nomes) => { const n = new Set(nomes.filter(Boolean).map(nomeIgual)); return meus.filter((r) => r.phase && n.has(nomeIgual(r.phase))).map((r) => ({ id: r.id, titulo: texto(r.title, 200), tipo: r.type || '' })); };
  if (lista(foto.phases).length) {
    return foto.phases.map((f) => {
      const caps = [...new Set(lista(f.features).flatMap((x) => lista(x.requirements)))];
      const doRepo = caps.flatMap((c) => lista(specs.get(c)?.requirements)).filter((r) => r.type !== 'test_case' && r.type !== 'out_of_scope').map((r) => ({ id: r.id, titulo: texto(r.title, 200), tipo: r.type || '' }));
      const ja = new Set(doRepo.map((r) => r.id));
      return {
        chave: f.file, numero: f.number, nome: nomeCurto(f.title), objectivo: texto(f.objective, 600), semanas: Number(f.weeks) || 0,
        entregas: lista(f.deliverables).map((x) => texto(x)), criterios: lista(f.closeCriteria).map((x) => texto(x)),
        estado: f.status === 'done' || f.status === 'closed' ? 'fechada' : f.status === 'active' || f.status === 'in_progress' ? 'em_curso' : 'por_comecar',
        funcoes: lista(f.features).map((x) => ({ titulo: texto(x.title, 200), texto: texto(x.text, 400) })),
        requisitos: [...doRepo, ...da([f.title, `Fase ${f.number}`]).filter((r) => !ja.has(r.id))], deOnde: 'repositorio',
      };
    });
  }
  return lista(project?.phases).map((f, i) => ({
    chave: texto(f.id, 120) || `F${i + 1}`, numero: i + 1, nome: nomeCurto(f.name), objectivo: texto(f.objective || f.description, 600), semanas: Number(f.durationWeeks) || 0,
    entregas: lista(f.deliverables).map((x) => texto(x)), criterios: lista(f.acceptanceCriteria).map((x) => texto(x)),
    estado: f.status === 'done' || f.status === 'closed' ? 'fechada' : f.status === 'active' ? 'em_curso' : 'por_comecar',
    funcoes: [], requisitos: da([f.name, f.id, `Fase ${i + 1}`]), deOnde: 'plataforma',
  }));
}

/** A phase as the proposal carries it: in the client's words, without numbers of requirements or test cases. */
const paraProposta = (f, i) => ({
  order: i + 1, id: f.chave, name: f.nome, objective: f.objectivo, durationWeeks: f.semanas, amount: 0,
  deliverables: f.entregas, acceptanceCriteria: f.criterios,
  features: [...f.funcoes.map((x) => x.titulo), ...f.requisitos.filter((r) => PARA_CLIENTE.has(r.tipo)).map((r) => r.titulo)].filter((x, k, l) => x && l.findIndex((y) => semAcento(y) === semAcento(x)) === k).slice(0, 40),
});

/** What is kept of a proposal, without money: its state, what each phase promised, and the payments by name. */
function normalizar(c) {
  return {
    propostas: Object.fromEntries(Object.entries(c?.propostas || {}).filter(([k, p]) => texto(k) && p).slice(-40).map(([k, p]) => [texto(k, 80), {
      estado: ESTADOS.includes(p.estado) ? p.estado : 'rascunho', feita: texto(p.feita, 40), em: texto(p.em, 40), por: texto(p.por, 80), nota: texto(p.nota, 600),
      fases: lista(p.fases).slice(0, 40).map((f) => ({ chave: texto(f.chave, 160), nome: texto(f.nome, 160), semanas: Math.max(0, Number(f.semanas) || 0), entregas: lista(f.entregas).map((x) => texto(x)).filter(Boolean).slice(0, 30) })),
      deFora: lista(p.deFora).slice(0, 40).map((f) => ({ chave: texto(f?.chave, 160), nome: texto(f?.nome, 160) })).filter((f) => f.chave || f.nome),
      marcos: lista(p.marcos).slice(0, 44).map((m) => ({ id: texto(m.id, 40), nome: texto(m.nome, 200), quando: texto(m.quando, 200), fase: texto(m.fase, 160), estado: ['pedido', 'recebido'].includes(m.estado) ? m.estado : '', em: texto(m.em, 40), por: texto(m.por, 80) })),
    }])),
  };
}

/** The proposal just written, from its own config: the promise, kept. */
function daConfig(config, agora) {
  const fases = lista(config?.phases);
  return {
    estado: 'rascunho', feita: agora, em: agora, por: '', nota: '',
    fases: fases.map((f) => ({ chave: f.id, nome: f.name, semanas: f.durationWeeks, entregas: lista(f.deliverables) })),
    deFora: lista(config?.leftOut).map((f) => ({ chave: f.id, nome: f.name })),
    marcos: lista(config?.payment?.milestones).map((m) => ({ id: m.key, nome: m.label, quando: m.trigger, fase: m.phaseOrder ? fases[m.phaseOrder - 1]?.id || '' : '', estado: '' })),
  };
}

const aceite = (comercial) => { const [id, p] = Object.entries(comercial?.propostas || {}).find(([, x]) => x.estado === 'aceite') || []; return p ? { id, ...p } : null; };
const acharFase = (fases, chave, nome) => fases.find((f) => f.chave === chave) || fases.find((f) => nomeIgual(f.nome) === nomeIgual(nome)) || null;

/** Each payment of the accepted proposal, and whether it can be asked for now. */
function pagamentos(comercial, fases) {
  const p = aceite(comercial);
  if (!p) return [];
  const deles = p.fases.map((f) => acharFase(fases, f.chave, f.nome));
  const tudo = deles.length > 0 && deles.every((f) => f?.estado === 'fechada');
  return p.marcos.map((m) => {
    const prometida = p.fases.find((f) => f.chave === m.fase);
    const f = prometida && acharFase(fases, prometida.chave, prometida.nome);
    const chegou = m.fase ? f?.estado === 'fechada' : /final/i.test(m.id) ? tudo : true;
    return { ...m, proposta: p.id, estado: m.estado || (chegou ? 'por_pedir' : 'por_vir') };
  });
}

/** Where the plan and the accepted proposal stopped saying the same. */
function diferencas(comercial, fases) {
  const p = aceite(comercial);
  if (!p) return [];
  const l = [];
  const usadas = new Set();
  for (const f of p.fases) {
    const agora = acharFase(fases, f.chave, f.nome);
    if (!agora) { l.push({ id: `sai:${f.chave}`, fase: f.nome, proposta: `Promete a fase «${f.nome}».`, plano: 'Essa fase já não está no plano.' }); continue; }
    usadas.add(agora.chave);
    if (f.semanas && agora.semanas && f.semanas !== agora.semanas) l.push({ id: `sem:${f.chave}`, fase: agora.nome, chave: agora.chave, proposta: `${f.semanas} ${f.semanas === 1 ? 'semana' : 'semanas'}.`, plano: `${agora.semanas} ${agora.semanas === 1 ? 'semana' : 'semanas'}.` });
    const tem = new Set(agora.entregas.map(semAcento));
    const falta = f.entregas.filter((x) => !tem.has(semAcento(x)));
    if (falta.length) l.push({ id: `ent:${f.chave}`, fase: agora.nome, chave: agora.chave, proposta: `Promete: ${falta.join('; ')}.`, plano: agora.entregas.length ? `Diz: ${agora.entregas.join('; ')}.` : 'Não diz o que se entrega.' });
  }
  // Left out of the proposal on purpose: the client was told, so it is not a difference.
  for (const x of lista(p.deFora)) { const f = acharFase(fases, x.chave, x.nome); if (f) usadas.add(f.chave); }
  for (const f of fases) if (!usadas.has(f.chave)) l.push({ id: `nova:${f.chave}`, fase: f.nome, chave: f.chave, proposta: 'Não fala desta fase.', plano: `Tem a fase «${f.nome}».` });
  return l;
}

/** The phase a task belongs to: by the requirements it answers, else the one being worked on now. */
function faseDaTarefa(project, tarefa) {
  const fases = fasesDe(project);
  if (!fases.length) return null;
  const ids = new Set(lista(tarefa?.linkedRequirementIds));
  const directa = ids.size ? fases.find((f) => f.requisitos.some((r) => ids.has(r.id))) : null;
  const f = directa || fases.find((x) => x.estado === 'em_curso') || fases.find((x) => x.estado !== 'fechada');
  if (!f || (!directa && project?.workspace?.snapshot?.phases === undefined && deModelo(fases))) return null;
  const p = aceite(project?.nova?.comercial);
  const prometida = p?.fases.find((x) => x.chave === f.chave || nomeIgual(x.nome) === nomeIgual(f.nome));
  return {
    nome: `Fase ${f.numero}: ${f.nome}`, certeza: directa ? 'A tarefa responde a requisitos desta fase.' : f.estado === 'em_curso' ? 'É a fase em curso.' : 'É a primeira por fechar.', entregaNoFim: f.objectivo,
    ...(f.entregas.length ? { entregas: f.entregas } : {}), ...(f.criterios.length ? { fechaQuando: f.criterios } : {}),
    ...(prometida ? { prometidoAoCliente: prometida.entregas.length ? prometida.entregas : [prometida.nome], regra: 'O cliente aceitou uma proposta com isto. Não tire nem troque uma entrega: se não couber, faça o resto e diga-o em decisoes.' } : {}),
  };
}

module.exports = { faseDeModelo, deModelo, ESTADOS, fasesDe, paraProposta, normalizar, daConfig, aceite, pagamentos, diferencas, faseDaTarefa, nomeIgual };
