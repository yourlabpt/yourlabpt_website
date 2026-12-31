/**
 * Commercial proposal generation: config defaults, the phases, payment milestones, MD/HTML.
 */
const phaseSync = require('./phase-sync');
const comercial = require('./nova-comercial');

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

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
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
  const total = phases.reduce((sum, p) => sum + numberOr(p.amount, 0), 0);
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

  milestones.push({
    key: 'final',
    label: 'No fim',
    trigger: 'Com a entrega final aceite',
    percent: finalPercent,
    amount: finalAmount,
  });

  const milestoneTotal = milestones.reduce((sum, m) => sum + numberOr(m.amount, 0), 0);
  const roundingDelta = Math.round((total - milestoneTotal) * 100) / 100;
  if (milestones.length && roundingDelta !== 0) {
    milestones[milestones.length - 1].amount = Math.round((milestones[milestones.length - 1].amount + roundingDelta) * 100) / 100;
  }

  return { total, currency, milestones, initialPercent, finalPercent, middlePercent };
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
  parte('O que está incluído', summary.scopeInPlainLanguage);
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
  lines.push(`| **Total** | | **${formatMoney(payment.total, payment.currency)}** |`, '', 'Valores sem IVA.', '');
  lines.push('## Quando se paga', '', '| Pagamento | Quando | Valor | Parte |', '| --- | --- | ---: | ---: |');
  for (const m of payment.milestones) lines.push(`| ${m.label} | ${m.trigger} | ${formatMoney(m.amount, payment.currency)} | ${percentagem(m.percent)} |`);
  lines.push('');
  parte('O que não está incluído', renderListMarkdown(config.exclusions));
  parte('Condições', renderListMarkdown([`Esta proposta vale ${config.validityDays} dias.`, `Corrigimos erros sem custo durante ${config.warrantyDays} dias depois da entrega.`, ...normalizeStringArray(config.notes)]));
  return { markdown: lines.join('\n'), content: { payment, phases: config.phases } };
}

const CSS_PROPOSTA = `
:root{--tinta:#141414;--claro:#5f636b;--verde:#19563b;--pedra:#f3f2ee;--linha:#e4e3de}
*{box-sizing:border-box}
body{margin:0;background:var(--pedra);color:var(--tinta);font:16px/1.55 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,sans-serif}
main{max-width:820px;margin:0 auto;padding:40px 20px 72px;display:flex;flex-direction:column;gap:18px}
h1,h2,h3,p,ul{margin:0}
header{padding:12px 4px 8px}header p{color:var(--claro)}
h1{font-size:40px;line-height:1.08;letter-spacing:-.03em;margin:6px 0 10px}
section{padding:26px;border-radius:20px;background:#fff}
h2{margin-bottom:14px;font-size:22px;letter-spacing:-.02em}
h3{font-size:20px;letter-spacing:-.01em}h4{margin:18px 0 6px;font-size:14px;color:var(--claro)}
ul{padding:0;list-style:none}li{padding:9px 0;border-top:1px solid var(--linha)}li:first-child{border-top:0}
.fase+.fase{margin-top:28px;padding-top:28px;border-top:1px solid var(--linha)}
.preco{display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;margin-top:18px;padding:14px 16px;border-radius:12px;background:var(--pedra);font-weight:600;font-variant-numeric:tabular-nums}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:12px 12px 12px 0;border-top:1px solid var(--linha);text-align:left;vertical-align:top}tr:first-child>*{border-top:0}th{font-size:14px;color:var(--claro);font-weight:600}
td.n,th.n{padding-right:0;text-align:right;white-space:nowrap}.total td{font-size:20px;font-weight:700;color:var(--verde)}
.m{color:var(--claro);font-size:14px}
.texto{white-space:pre-wrap}
@media(max-width:600px){h1{font-size:31px}section{padding:20px}table,tbody,tr,td{display:block}thead{display:none}td{padding:2px 0;border:0}td.n{text-align:left}tr{padding:12px 0;border-top:1px solid var(--linha)}tr:first-child{border-top:0}}
@media print{body{background:#fff}main{padding:0;max-width:none}section{padding:14px 0;border-radius:0}.fase,tr{break-inside:avoid}}`;

function renderProposalHtml(project, config) {
  const { markdown, content } = renderProposalMarkdown(project, config);
  const { payment } = content;
  const summary = config.summary || {};
  const e = escapeHtml;
  const dinheiro = (n) => e(formatMoney(n, payment.currency));
  const pontos = (l) => `<ul>${l.map((x) => `<li>${e(x)}</li>`).join('')}</ul>`;
  const parte = (titulo, corpo) => (textOr(corpo) ? `<section><h2>${titulo}</h2><p class="texto">${e(corpo)}</p></section>` : '');
  const fases = config.phases.map((phase) => {
    const x = partesDaFase(phase);
    return `<article class="fase"><h3>Fase ${phase.order}: ${e(phase.name)}</h3>${phase.objective ? `<p>${e(phase.objective)}</p>` : ''}
${x.funcoes.length ? `<h4>O que passa a conseguir</h4>${pontos([...x.funcoes, ...(x.mais ? [`E mais ${x.mais}.`] : [])])}` : ''}${x.entregas.length ? `<h4>O que recebe</h4>${pontos(x.entregas)}` : ''}${x.criterios.length ? `<h4>Fica fechada quando</h4>${pontos(x.criterios)}` : ''}
<p class="preco"><span>${e(semanas(phase.durationWeeks) || 'Prazo a combinar')}</span><span>${dinheiro(phase.amount)}</span></p></article>`;
  }).join('');
  const html = `<!DOCTYPE html>
<html lang="pt-PT"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${e(config.projectName)}, proposta comercial</title><style>${CSS_PROPOSTA}</style></head>
<body><main>
<header><p>${e(subtitulo(config))}</p><h1>${e(config.projectName)}</h1><p>${e(paraQuem(config))}${e(dataPt(config.date))}${config.proposalCode ? `, ${e(config.proposalCode)}` : ''}</p></header>
${parte('O problema', summary.businessContext)}${parte('O que vamos fazer', summary.solutionOverview)}${normalizeStringArray(summary.goals).length ? `<section><h2>O que quer conseguir</h2>${pontos(normalizeStringArray(summary.goals))}</section>` : ''}${parte('O que está incluído', summary.scopeInPlainLanguage)}
<section><h2>Fases</h2>${fases}</section>
<section><h2>Investimento</h2><table><tbody>${config.phases.map((phase) => `<tr><td>Fase ${phase.order}: ${e(phase.name)}</td><td>${e(semanas(phase.durationWeeks))}</td><td class="n">${dinheiro(phase.amount)}</td></tr>`).join('')}<tr class="total"><td>Total</td><td></td><td class="n">${dinheiro(payment.total)}</td></tr></tbody></table><p class="m">Valores sem IVA.</p></section>
<section><h2>Quando se paga</h2><table><tbody>${payment.milestones.map((m) => `<tr><td><b>${e(m.label)}</b><br><span class="m">${e(m.trigger)}</span></td><td class="n">${e(percentagem(m.percent))}</td><td class="n">${dinheiro(m.amount)}</td></tr>`).join('')}</tbody></table></section>
${normalizeStringArray(config.exclusions).length ? `<section><h2>O que não está incluído</h2>${pontos(normalizeStringArray(config.exclusions))}</section>` : ''}
<section><h2>Condições</h2>${pontos([`Esta proposta vale ${config.validityDays} dias.`, `Corrigimos erros sem custo durante ${config.warrantyDays} dias depois da entrega.`, ...normalizeStringArray(config.notes)])}</section>
</main></body></html>`;
  return { html, markdown, content, payment };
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
