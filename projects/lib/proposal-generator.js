/**
 * Commercial proposal generation: config defaults, the phases, payment milestones, MD/HTML.
 */
const phaseSync = require('./phase-sync');
const comercial = require('./nova-comercial');
const visual = require('./proposta/visual');

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function textOr(value, fallback = '') {
  const v = value === null || value === undefined ? '' : String(value).trim();
  return v || fallback;
}

function numberOr(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeStringArray(value) {
  return ensureArray(value).map((entry) => String(entry || '').trim()).filter(Boolean);
}


function truncateText(value, max = 4000) {
  const text = String(value || '').trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max).trim()}…`;
}

function formatMoney(amount, currency = 'EUR') {
  const n = numberOr(amount, 0);
  try {
    return new Intl.NumberFormat('pt-PT', { style: 'currency', currency: currency || 'EUR' }).format(n);
  } catch {
    return `${n.toFixed(2)} ${currency || 'EUR'}`;
  }
}

function normalizeSummary(summary) {
  return {
    businessContext: textOr(summary?.businessContext),
    goals: normalizeStringArray(summary?.goals),
    scopeInPlainLanguage: textOr(summary?.scopeInPlainLanguage),
    solutionOverview: textOr(summary?.solutionOverview),
  };
}

// YourLab's terms (decided 2026-12-03: 35/35/30, never 40/40/20). A project
// without its own notes or exclusions gets these, so a first proposal is right.
const DEFAULT_INITIAL_PERCENT = 35;
const DEFAULT_FINAL_PERCENT = 30;
const DEFAULT_NOTES = [
  'Até três rondas de revisão; novos requisitos são orçamentados à parte.',
  'O projecto fecha com a aprovação final, ou após 15 dias sem resposta do cliente.',
  'O cliente é dono do sistema e do código; domínio, alojamento e contas ficam em nome do cliente.',
];
const DEFAULT_EXCLUSIONS = [
  'Logótipo, branding, fotografia e vídeo.',
  'Gestão de redes sociais e anúncios.',
  'Manutenção contínua (plano de manutenção opcional, orçamentado à parte).',
];

function normalizeCommercialTermsNonPrice(raw) {
  return {
    validityDays: numberOr(raw?.validityDays, 30),
    warrantyDays: numberOr(raw?.warrantyDays, 30),
    exclusions: normalizeStringArray(raw?.exclusions),
    notes: normalizeStringArray(raw?.notes),
  };
}

function normalizePlanPhases(phases) {
  return ensureArray(phases)
    .map((phase, idx) => ({
      id: String(phase?.id || `F${idx + 1}`).trim(),
      name: String(phase?.name || `Fase ${idx + 1}`).trim(),
      objective: String(phase?.objective || phase?.description || '').trim(),
      durationWeeks: numberOr(phase?.durationWeeks, 0),
      deliverables: normalizeStringArray(phase?.deliverables),
      acceptanceCriteria: normalizeStringArray(phase?.acceptanceCriteria),
      assumptions: normalizeStringArray(phase?.assumptions),
      ...(['active', 'done'].includes(phase?.status) ? { status: phase.status } : {}),
    }))
    .filter((phase) => phase.name);
}

function defaultPlanPhases() {
  return [
    {
      id: 'F1',
      name: 'Fase 1 - MVP validavel',
      objective: 'Criar fluxo principal e validar valor com utilizadores reais.',
      durationWeeks: 3,
      deliverables: ['Fluxo principal operacional', 'Painel de acompanhamento inicial'],
      acceptanceCriteria: ['Fluxo principal testado ponta a ponta'],
      assumptions: ['Escopo controlado para MVP'],
    },
    {
      id: 'F2',
      name: 'Fase 2 - Operacao e relatorios',
      objective: 'Melhorar rastreabilidade, operacao e visibilidade para decisao.',
      durationWeeks: 2,
      deliverables: ['Relatorios principais', 'Refino de requisitos'],
      acceptanceCriteria: ['Indicadores por fase e status'],
      assumptions: ['Feedback da fase 1 ja recolhido'],
    },
    {
      id: 'F3',
      name: 'Fase 3 - Integracoes finais',
      objective: 'Preparar e conectar integracoes de maior valor.',
      durationWeeks: 3,
      deliverables: ['Camada de integracao', 'Testes integrados'],
      acceptanceCriteria: ['Integracoes prioritarias homologadas'],
      assumptions: ['APIs externas disponiveis'],
    },
  ];
}

function buildProposalConfigDefaults(project) {
  // The same phases the plan shows and the AI builds from: the repository's when it has them.
  const fases = comercial.fasesDe(project);
  const phases = (fases.length ? fases : comercial.fasesDe({ phases: defaultPlanPhases() })).map(comercial.paraProposta);

  const commercial = normalizeCommercialTermsNonPrice(project?.commercialTerms);

  return {
    projectName: textOr(project?.name, 'Projeto'),
    clientName: textOr(project?.clientName, 'Cliente'),
    proposalCode: textOr(project?.proposalCode),
    subtitle: textOr(project?.subtitle, 'Proposta comercial'),
    currency: textOr(project?.currency, 'EUR'),
    date: new Date().toISOString().slice(0, 10),
    summary: normalizeSummary(project?.summary),
    customerRequestExcerpt: truncateText(project?.sourceText || project?.summary?.scopeInPlainLanguage, 3500),
    phases,
    initialPercent: DEFAULT_INITIAL_PERCENT,
    finalPercent: DEFAULT_FINAL_PERCENT,
    validityDays: commercial.validityDays,
    warrantyDays: commercial.warrantyDays,
    exclusions: commercial.exclusions.length ? commercial.exclusions : DEFAULT_EXCLUSIONS,
    notes: commercial.notes.length ? commercial.notes : DEFAULT_NOTES,
  };
}

/** What a short proposal says besides its phases: what is in and out, what else is paid, and what is paid otherwise. */
const partesNovas = (raw) => ({
  included: normalizeStringArray(raw?.included).slice(0, 24),
  clientSide: normalizeStringArray(raw?.clientSide).slice(0, 24),
  // Paid whole and at the start (a subscription, a licence): outside the phases and outside what is put off.
  extras: ensureArray(raw?.extras).map((x) => ({ name: textOr(x?.name), amount: Math.max(0, numberOr(x?.amount, 0)), note: textOr(x?.note) })).filter((x) => x.name && x.amount).slice(0, 10),
  // The part of the work the client does not pay in money, and what is received instead of it.
  deferPercent: Math.max(0, Math.min(90, numberOr(raw?.deferPercent, 0))),
  deferName: textOr(raw?.deferName), deferNote: textOr(raw?.deferNote), deferTotal: Math.max(0, numberOr(raw?.deferTotal, 0)),
  // After the launch: so much a month, plus a part of what the product earns; and what is decided some months later.
  maintenanceAmount: Math.max(0, numberOr(raw?.maintenanceAmount, 0)), maintenancePercent: Math.max(0, Math.min(100, numberOr(raw?.maintenancePercent, 0))),
  maintenanceNote: textOr(raw?.maintenanceNote), maintenanceOf: textOr(raw?.maintenanceOf), maintenanceName: textOr(raw?.maintenanceName),
  reviewTitle: textOr(raw?.reviewTitle), reviewItems: normalizeStringArray(raw?.reviewItems).slice(0, 4),
  monthlyCosts: normalizeStringArray(raw?.monthlyCosts).slice(0, 14), monthlyNote: textOr(raw?.monthlyNote),
  openQuestions: normalizeStringArray(raw?.openQuestions).slice(0, 10),
  decided: normalizeStringArray(raw?.decided).slice(0, 10),
  // The part the client buys for: {what it is, what it does}. And how it is made: each phase by dentro, and the modules.
  highlight: textOr(raw?.highlight), highlightItems: normalizeStringArray(raw?.highlightItems).slice(0, 9),
  parts: normalizeStringArray(raw?.parts).slice(0, 40), modules: normalizeStringArray(raw?.modules).slice(0, 24),
  deadline: textOr(raw?.deadline), deadlineMax: textOr(raw?.deadlineMax),
  // Said, and asked of nobody.
  suggestion: textOr(raw?.suggestion),
});

function normalizeProposalConfig(raw, project) {
  const defaults = buildProposalConfigDefaults(project);
  const phases = ensureArray(raw?.phases).length
    ? ensureArray(raw.phases).map((phase, index) => ({
      order: numberOr(phase?.order, index + 1),
      id: textOr(phase?.id, `F${index + 1}`),
      name: textOr(phase?.name, `Fase ${index + 1}`),
      objective: textOr(phase?.objective),
      durationWeeks: numberOr(phase?.durationWeeks, 0),
      amount: Math.max(0, numberOr(phase?.amount, 0)),
      deliverables: normalizeStringArray(phase?.deliverables),
      acceptanceCriteria: normalizeStringArray(phase?.acceptanceCriteria),
      features: normalizeStringArray(phase?.features),
    }))
    : defaults.phases;

  return {
    projectName: textOr(raw?.projectName, defaults.projectName),
    clientName: textOr(raw?.clientName, defaults.clientName),
    proposalCode: textOr(raw?.proposalCode, defaults.proposalCode),
    subtitle: textOr(raw?.subtitle, defaults.subtitle),
    currency: textOr(raw?.currency, defaults.currency),
    date: textOr(raw?.date, defaults.date),
    summary: {
      businessContext: textOr(raw?.summary?.businessContext, defaults.summary.businessContext),
      goals: normalizeStringArray(raw?.summary?.goals?.length ? raw.summary.goals : defaults.summary.goals),
      scopeInPlainLanguage: textOr(raw?.summary?.scopeInPlainLanguage, defaults.summary.scopeInPlainLanguage),
      solutionOverview: textOr(raw?.summary?.solutionOverview, defaults.summary.solutionOverview),
    },
    customerRequestExcerpt: textOr(raw?.customerRequestExcerpt, defaults.customerRequestExcerpt),
    phases,
    // Phases of the plan this proposal says nothing about, on purpose: priced another time.
    ...partesNovas(raw),
    leftOut: ensureArray(raw?.leftOut).map((phase) => ({ id: textOr(phase?.id), name: textOr(phase?.name) })).filter((phase) => phase.id || phase.name).slice(0, 40),
    initialPercent: Math.max(0, Math.min(100, numberOr(raw?.initialPercent, defaults.initialPercent))),
    finalPercent: Math.max(0, Math.min(100, numberOr(raw?.finalPercent, defaults.finalPercent))),
    validityDays: numberOr(raw?.validityDays, defaults.validityDays),
    warrantyDays: numberOr(raw?.warrantyDays, defaults.warrantyDays),
    exclusions: normalizeStringArray(raw?.exclusions?.length ? raw.exclusions : defaults.exclusions),
    notes: normalizeStringArray(raw?.notes?.length ? raw.notes : defaults.notes),
  };
}

function validateProposalConfig(config) {
  const errors = [];
  const phases = ensureArray(config?.phases);
  if (!phases.length) errors.push('Defina pelo menos uma fase.');
  const total = phases.reduce((sum, p) => sum + numberOr(p.amount, 0), 0);
  if (total <= 0) errors.push('Falta o valor de pelo menos uma fase.');
  const initial = numberOr(config?.initialPercent, 0);
  const final = numberOr(config?.finalPercent, 0);
  if (initial + final > 100) errors.push('O que se paga ao começar e no fim não pode passar de 100 %.');
  if (numberOr(config?.deferPercent, 0) > 0 && !textOr(config?.deferName)) errors.push('Diga o que recebe em troca da parte que não se paga em dinheiro.');
  for (const [i, x] of visual.partes(config).entries()) {
    const fase = phases[i];
    const certo = fase && Math.round(numberOr(fase.amount, 0) * (100 - numberOr(config?.deferPercent, 0))) / 100;
    if (x && Math.abs(x.ecras + x.logica + x.dados - certo) > 0.01) errors.push(`Por dentro de «${fase.name}», os valores somam ${x.ecras + x.logica + x.dados}, e a fase custa ${certo}.`);
  }
  if (initial < 0 || final < 0) errors.push('As percentagens não podem ser negativas.');
  const seen = new Set();
  for (const phase of phases) {
    const token = phaseSync.normalizeForCompare(phase.name);
    if (seen.has(token)) errors.push(`Há duas fases com o nome «${phase.name}».`);
    seen.add(token);
  }
  return { valid: !errors.length, errors, total };
}

function computePaymentMilestones(config) {
  const phases = ensureArray(config?.phases);
  const currency = textOr(config?.currency, 'EUR');
  const cent = (n) => Math.round(n * 100) / 100;
  const work = phases.reduce((sum, p) => sum + numberOr(p.amount, 0), 0);
  const deferred = cent(work * Math.max(0, Math.min(90, numberOr(config?.deferPercent, 0))) / 100);
  const extras = cent(ensureArray(config?.extras).reduce((sum, x) => sum + numberOr(x?.amount, 0), 0));
  // What the payments below split is the work paid in money; the extras come whole with the first one.
  const total = cent(work - deferred);
  const initialPercent = numberOr(config?.initialPercent, DEFAULT_INITIAL_PERCENT);
  const finalPercent = numberOr(config?.finalPercent, DEFAULT_FINAL_PERCENT);
  const middlePercent = Math.max(0, 100 - initialPercent - finalPercent);

  const initialAmount = Math.round((total * initialPercent) / 100 * 100) / 100;
  const finalAmount = Math.round((total * finalPercent) / 100 * 100) / 100;
  const middlePool = Math.max(0, Math.round((total * middlePercent) / 100 * 100) / 100);

  const weights = phases.map((p) => {
    const amount = numberOr(p.amount, 0);
    if (amount > 0) return amount;
    return Math.max(numberOr(p.durationWeeks, 0), 1);
  });
  const weightSum = weights.reduce((a, b) => a + b, 0) || phases.length || 1;

  const milestones = [
    {
      key: 'initial',
      label: 'Ao começar',
      trigger: 'Quando a proposta é aceite',
      percent: initialPercent,
      amount: initialAmount,
    },
  ];

  let allocatedMiddle = 0;
  phases.forEach((phase, index) => {
    const share = weightSum ? (weights[index] / weightSum) : (1 / (phases.length || 1));
    let amount = Math.round(middlePool * share * 100) / 100;
    if (index === phases.length - 1) {
      amount = Math.round((middlePool - allocatedMiddle) * 100) / 100;
    }
    allocatedMiddle += amount;
    milestones.push({
      key: `phase_${phase.order || index + 1}`,
      label: `Fase ${phase.order || index + 1}: ${phase.name}`,
      trigger: 'Quando esta fase é entregue e aceite',
      percent: total ? Math.round((amount / total) * 1000) / 10 : 0,
      amount,
      phaseOrder: phase.order || index + 1,
    });
  });

  // «Paid only by what is accepted»: with nothing left for the end, there is no payment at the end.
  if (finalPercent > 0) milestones.push({ key: 'final', label: 'No fim', trigger: 'Com a entrega final aceite', percent: finalPercent, amount: finalAmount });

  const milestoneTotal = milestones.reduce((sum, m) => sum + numberOr(m.amount, 0), 0);
  const roundingDelta = Math.round((total - milestoneTotal) * 100) / 100;
  if (milestones.length && roundingDelta !== 0) {
    milestones[milestones.length - 1].amount = Math.round((milestones[milestones.length - 1].amount + roundingDelta) * 100) / 100;
  }

  const geral = cent(total + extras);
  if (extras) {
    milestones[0].amount = cent(milestones[0].amount + extras);
    for (const m of milestones) m.percent = geral ? Math.round((m.amount / geral) * 1000) / 10 : 0;
  }
  return { total: geral, currency, milestones, initialPercent, finalPercent, middlePercent, work, deferred, extras, full: cent(work + extras) };
}

function renderListMarkdown(items, empty = '') {
  const list = normalizeStringArray(items);
  return list.length ? list.map((item) => `- ${item}`).join('\n') : empty;
}

const semanas = (n) => (Number(n) > 0 ? `${n} ${Number(n) === 1 ? 'semana' : 'semanas'}` : '');
const MAX_FUNCOES = 12;
/** What a phase brings, in the client's words. A proposal written before phases carried this shows what it had. */
const partesDaFase = (phase) => ({
  funcoes: normalizeStringArray(phase.features).slice(0, MAX_FUNCOES),
  mais: Math.max(0, normalizeStringArray(phase.features).length - MAX_FUNCOES),
  entregas: normalizeStringArray(phase.deliverables),
  criterios: normalizeStringArray(phase.acceptanceCriteria),
});
const dataPt = (iso) => { const t = Date.parse(`${iso}T12:00:00Z`); return t ? new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : iso; };
const percentagem = (n) => `${String(n).replace('.', ',')} %`;

// «Cliente» is what stands for a project with nobody written down: then the document names no one.
const paraQuem = (config) => (config.clientName && config.clientName !== 'Cliente' ? `Para ${config.clientName}, ` : '');
const subtitulo = (config) => (config.subtitle === 'Proposta Comercial e Tecnica' ? 'Proposta comercial e técnica' : config.subtitle);

/**
 * The document the client reads. Everything comes from the config kept with the proposal, and not from
 * the project as it is today: what was sent does not change when the plan does.
 */
function renderProposalMarkdown(project, config) {
  const payment = computePaymentMilestones(config);
  const summary = config.summary || {};
  const lines = [`# ${config.projectName}`, '', `**${subtitulo(config)}**`, '', `${paraQuem(config)}${dataPt(config.date)}${config.proposalCode ? `, ${config.proposalCode}` : ''}`, ''];
  const parte = (titulo, corpo) => { if (textOr(corpo)) lines.push(`## ${titulo}`, '', corpo, ''); };
  parte('O problema', summary.businessContext);
  parte('O que vamos fazer', summary.solutionOverview);
  parte('O que quer conseguir', renderListMarkdown(summary.goals));
  parte('O que está incluído', [renderListMarkdown(config.included), summary.scopeInPlainLanguage].filter(Boolean).join('\n\n'));
  parte('O que não está incluído', renderListMarkdown(config.exclusions));
  parte('Fica do lado do cliente', renderListMarkdown(config.clientSide));
  lines.push('## Fases', '');
  for (const phase of config.phases) {
    const x = partesDaFase(phase);
    lines.push(`### Fase ${phase.order}: ${phase.name}`, '');
    if (phase.objective) lines.push(phase.objective, '');
    if (x.funcoes.length) lines.push('**O que passa a conseguir**', '', renderListMarkdown(x.funcoes), ...(x.mais ? [`- E mais ${x.mais}.`] : []), '');
    if (x.entregas.length) lines.push('**O que recebe**', '', renderListMarkdown(x.entregas), '');
    if (x.criterios.length) lines.push('**Fica fechada quando**', '', renderListMarkdown(x.criterios), '');
    lines.push([semanas(phase.durationWeeks), formatMoney(phase.amount, payment.currency)].filter(Boolean).join(', '), '');
  }
  lines.push('## Investimento', '', '| Fase | Duração | Valor |', '| --- | --- | ---: |');
  for (const phase of config.phases) lines.push(`| Fase ${phase.order}: ${phase.name} | ${semanas(phase.durationWeeks) || 'A combinar'} | ${formatMoney(phase.amount, payment.currency)} |`);
  for (const x of ensureArray(config.extras)) lines.push(`| ${x.name} | | ${formatMoney(x.amount, payment.currency)} |`);
  if (payment.deferred) lines.push(`| Em troca de: ${config.deferName} | | −${formatMoney(payment.deferred, payment.currency)} |`);
  lines.push(`| **Total${payment.deferred ? ' em dinheiro' : ''}** | | **${formatMoney(payment.total, payment.currency)}** |`, '', 'Valores sem IVA.', '');
  lines.push('## Quando se paga', '', '| Pagamento | Quando | Valor | Parte |', '| --- | --- | ---: | ---: |');
  for (const m of payment.milestones) lines.push(`| ${m.label} | ${m.trigger} | ${formatMoney(m.amount, payment.currency)} | ${percentagem(m.percent)} |`);
  lines.push('');
  const porDentro = visual.partes(config);
  if (porDentro.some(Boolean)) parte('Por dentro de cada fase', ['| Fase | Ecrãs | Lógica | Base de dados |', '| --- | ---: | --- | --- |', ...porDentro.map((x, i) => (x ? `| ${config.phases[i].name} | ${formatMoney(x.ecras, payment.currency)} | ${formatMoney(x.logica, payment.currency)}. ${x.faz} | ${formatMoney(x.dados, payment.currency)}. ${x.guarda} |` : '')).filter(Boolean)].join('\n'));
  const mods = visual.modulos(config);
  if (mods.length) parte('Os módulos, e como se ligam', renderListMarkdown(mods.map((x) => `${x.nome}: ${x.faz}${x.liga.length ? `. Liga-se a: ${x.liga.join(', ')}` : ''}`)));
  parte('O que paga todos os meses', ensureArray(config.monthlyCosts).length > 1 ? [...config.monthlyCosts.flatMap((l, i) => [`| ${visual.partido(l).join(' | ')} |`, ...(i ? [] : [`|${visual.partido(l).map(() => ' --- |').join('')}`])]), '', textOr(config.monthlyNote)].join('\n') : '');
  const mes = visual.manutencao(config);
  if (mes) parte('Manutenção, depois do lançamento', [`${formatMoney(config.maintenanceAmount, payment.currency)} por mês${config.maintenancePercent ? `, mais ${percentagem(config.maintenancePercent)} ${mes.de}` : ''}. ${textOr(config.maintenanceNote)}`.trim(), ...(mes.exemplos.length ? ['', `| ${mes.nome ? `${mes.nome[0].toUpperCase()}${mes.nome.slice(1)}` : 'Recebeu'} nesse mês | Paga |`, '| ---: | ---: |', ...mes.exemplos.map(([r, v]) => `| ${formatMoney(r, payment.currency)} | ${formatMoney(v, payment.currency)} |`)] : [])].join('\n'));
  parte(textOr(config.reviewTitle) || 'Depois do lançamento', renderListMarkdown(ensureArray(config.reviewItems).map((l) => visual.partido(l).filter(Boolean).join(': '))));
  parte('Já decidido', renderListMarkdown(config.decided));
  parte('Falta decidir', renderListMarkdown(ensureArray(config.openQuestions).map((l) => visual.partido(l).filter(Boolean).join('. '))));
  parte('Condições', renderListMarkdown([`Esta proposta vale ${config.validityDays} dias.`, `Corrigimos erros sem custo durante ${config.warrantyDays} dias depois da entrega.`, ...normalizeStringArray(config.notes)]));
  return { markdown: lines.join('\n'), content: { payment, phases: config.phases } };
}

/** The slides the client sees (proposta/visual.js), and the same words as text. */
function renderProposalHtml(project, config) {
  const { markdown, content } = renderProposalMarkdown(project, config);
  const { payment } = content;
  return { html: visual.html({ ...config, subtitle: subtitulo(config) }, payment, { data: dataPt(config.date) }), markdown, content, payment };
}

async function writeCommercialProposalBundle({ project, config, outputDir, slug }) {
  const { html, markdown, content, payment } = renderProposalHtml(project, config);
  const fs = require('fs').promises;
  const path = require('path');

  const markdownPath = path.join(outputDir, `${slug}_proposta_completa.md`);

  await fs.writeFile(markdownPath, markdown, 'utf-8');

  return {
    markdownPath,
    html,
    payment,
    content,
  };
}

function stripBudgetFromProject(project) {
  if (!project || typeof project !== 'object') return project;
  delete project.hourlyRate;
  delete project.targetBudgetMin;
  delete project.targetBudgetMax;
  if (project.proposal && typeof project.proposal === 'object') {
    project.proposal = {
      ...project.proposal,
      totalValue: 0,
      phases: ensureArray(project.proposal.phases).map((p) => ({ ...p, value: 0 })),
    };
  }
  // Emptied on purpose stays empty (the repository's phases count then); never had a list gets the example.
  project.phases = Array.isArray(project.phases) ? normalizePlanPhases(project.phases) : defaultPlanPhases();
  return project;
}

module.exports = {
  buildProposalConfigDefaults,
  normalizeProposalConfig,
  validateProposalConfig,
  computePaymentMilestones,
  renderProposalMarkdown,
  renderProposalHtml,
  writeCommercialProposalBundle,
  normalizePlanPhases,
  defaultPlanPhases,
  stripBudgetFromProject,
  normalizeCommercialTermsNonPrice,
};
