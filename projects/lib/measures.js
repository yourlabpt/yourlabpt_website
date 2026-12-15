/**
 * How the way of working is doing, in numbers read from what the platform already keeps
 * (plan I8; strategy guide principle 8: every job leaves a measurement). No new storage
 * beyond two counters: the AI cost on each task, and the checks that refused a write.
 *
 * These numbers judge the plan itself: if Changes need many rounds, or the AI's decisions
 * are mostly rejected, or the gate is overridden every time, the flow is what needs work.
 * The four delivery numbers of phase 4 (DORA) extend these when that phase is done.
 */

const median = (values) => {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const round = (value, places = 1) => (value === null ? null : Math.round(value * 10 ** places) / 10 ** places);
const hoursBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 3600000;

/**
 * @param tasks     the tasks to measure (a project's, or a phase's)
 * @param snapshot  the project's snapshot (ADRs), optional
 * @param refusals  { checkId: count } — the checks that refused a write, optional
 */
function measure({ tasks = [], snapshot = null, refusals = {} } = {}) {
  const withChange = tasks.filter((task) => task.change);
  const merged = withChange.filter((task) => task.change.status === 'merged');
  const rejected = withChange.filter((task) => task.change.status === 'rejected');

  const aiDecisions = tasks.flatMap((task) => (task.updates || []).map((update) => update.decision))
    .filter((decision) => decision && decision.changedBy === 'agent');
  const byKind = {};
  for (const decision of aiDecisions) {
    const kind = decision.kind || 'design';
    byKind[kind] = byKind[kind] || { accepted: 0, rejected: 0, proposed: 0 };
    byKind[kind][decision.status] = (byKind[kind][decision.status] || 0) + 1;
  }
  const ruled = aiDecisions.filter((decision) => decision.status !== 'proposed');
  const costs = tasks.map((task) => Number(task.aiCostUsd) || 0);
  const mergedCost = merged.reduce((sum, task) => sum + (Number(task.aiCostUsd) || 0), 0);
  const adrs = snapshot?.decisions || [];

  return {
    changes: {
      total: withChange.length,
      open: withChange.filter((task) => task.change.status === 'open').length,
      merged: merged.length,
      rejected: rejected.length,
      // Rounds a merged Change took: 1 is right first time.
      roundsPerMerge: merged.length ? round(merged.reduce((sum, task) => sum + task.change.round, 0) / merged.length) : null,
      byOrigin: withChange.reduce((acc, task) => ({ ...acc, [task.change.origin]: (acc[task.change.origin] || 0) + 1 }), {}),
      // From the task's creation to its merge: how long the work waits, end to end.
      hoursToMerge: round(median(merged.map((task) => hoursBetween(task.createdAt, task.change.closedAt)))),
    },
    decisions: {
      total: aiDecisions.length,
      accepted: aiDecisions.filter((decision) => decision.status === 'accepted').length,
      rejected: aiDecisions.filter((decision) => decision.status === 'rejected').length,
      waiting: aiDecisions.filter((decision) => decision.status === 'proposed').length,
      acceptedShare: ruled.length ? round(ruled.filter((decision) => decision.status === 'accepted').length / ruled.length, 2) : null,
      byKind,
    },
    adrs: ['proposed', 'accepted', 'rejected', 'superseded'].reduce((acc, status) => ({ ...acc, [status]: adrs.filter((adr) => adr.status === status).length }), {}),
    gateOverrides: tasks.filter((task) => (task.updates || []).some((update) => update.decision?.gateOverride)).length,
    refusals: Object.entries(refusals || {}).map(([id, count]) => ({ id, count: Number(count) || 0 })).filter((entry) => entry.count).sort((a, b) => b.count - a.count),
    cost: {
      totalUsd: round(costs.reduce((sum, value) => sum + value, 0), 4),
      perMergedUsd: merged.length ? round(mergedCost / merged.length, 4) : null,
    },
  };
}

/** The numbers as one sentence, for Resumo and for a phase's «Medição». */
function sentence(numbers) {
  const parts = [];
  const { changes, decisions, cost } = numbers;
  if (changes.total) {
    parts.push(`${changes.merged} alteraç${changes.merged === 1 ? 'ão juntada' : 'ões juntadas'}, ${changes.rejected} rejeitada${changes.rejected === 1 ? '' : 's'}`
      + `${changes.roundsPerMerge !== null ? `, ${String(changes.roundsPerMerge).replace('.', ',')} ronda${changes.roundsPerMerge === 1 ? '' : 's'} em média` : ''}`);
  }
  if (changes.hoursToMerge !== null) parts.push(`da tarefa ao juntar: ${String(changes.hoursToMerge).replace('.', ',')} h (mediana)`);
  if (decisions.acceptedShare !== null) parts.push(`decisões da IA aceites: ${Math.round(decisions.acceptedShare * 100)}% de ${decisions.accepted + decisions.rejected}`);
  // Zero means «not recorded» (Claude through the MCP is paid outside the platform), not «free».
  if (cost.perMergedUsd !== null && cost.totalUsd > 0) parts.push(`custo de IA por alteração juntada: ${cost.perMergedUsd.toFixed(2).replace(".", ",")} $`);
  if (numbers.gateOverrides) parts.push(`${numbers.gateOverrides} tarefa${numbers.gateOverrides === 1 ? '' : 's'} construída${numbers.gateOverrides === 1 ? '' : 's'} antes de estar pronto`);
  if (numbers.refusals.length) parts.push(`verificação que mais recusou: ${numbers.refusals[0].id} (${numbers.refusals[0].count})`);
  const money = (value) => value.toFixed(2).replace('.', ',');
  if (numbers.month && (numbers.month.spentUsd || numbers.month.capUsd)) {
    parts.push(`IA este mês: ${money(numbers.month.spentUsd)} $${numbers.month.capUsd ? ` de ${money(numbers.month.capUsd)} $` : ''}`);
  }
  return parts.join(' · ');
}

module.exports = { measure, sentence, median };
