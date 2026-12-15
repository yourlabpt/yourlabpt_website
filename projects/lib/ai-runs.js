/**
 * Every AI request leaves a performed task, so Tarefas is the one record of what the AI
 * was asked, what it cost and what it answered. Shared by the packs, the AI steps and
 * the Intenção mockup.
 */
const crypto = require('crypto');
const workItems = require('./work-items');

/**
 * Every AI request leaves a performed task. A request made for a task already open (an
 * AI step, a split) is noted on that task instead of opening another one.
 */
/**
 * One AI call, on the task it was for (or a task of its own). A call that failed says why
 * and leaves its task «Falhou»; the next call that works takes the task out of it, so
 * Tarefas, Resumo and Hoje always show where the work actually stands.
 */
async function recordAiRun({ updateStore, appendActivity }, projectId, actorUserId, { title, request = '', target = '', outcome, taskId = '', error = '' }) {
  const failure = String(error || '').replace(/\s+/g, ' ').trim().slice(0, 600);
  const summary = String(outcome?.result?.summary || outcome?.summary || '').slice(0, 400);
  const body = [
    request && `Pedido: ${request}`,
    target && `Alvo: ${target}`,
    failure && `Falhou: ${failure}`,
    !failure && `Modelo: ${outcome?.model || '—'} · custo: $${(Number(outcome?.costUsd) || 0).toFixed(4)}${outcome?.seconds ? ` · ${outcome.seconds} s` : ''}${outcome?.tokens ? ` · ${outcome.tokens} tokens` : ''}`,
    summary && `Resposta: ${summary}`,
    // What the AI chose on its own; recorded as decisions only once the work is written.
    (outcome?.result?.decisions || []).length && `Decisões da IA:\n${outcome.result.decisions.map((entry) => `- ${entry.decision}${entry.why ? ` — ${entry.why}` : ''}`).join('\n')}`,
  ].filter(Boolean).join('\n\n');
  let recorded = null;
  await updateStore(async (store) => {
    const project = store.projects.find((entry) => entry.id === projectId);
    if (!project) return;
    const now = new Date().toISOString();
    const list = workItems.getWorkItems(project);
    const index = taskId ? list.findIndex((entry) => entry.id === taskId) : -1;
    if (index >= 0) {
      const before = list[index];
      // A failure marks the task; a success clears a failure the task still carries.
      const status = failure ? 'failed' : before.status === 'failed' ? 'in_progress' : before.status;
      const aiCostUsd = (Number(before.aiCostUsd) || 0) + (Number(outcome?.costUsd) || 0);
      list[index] = workItems.addWorkItemUpdate({ ...before, status, agentStatus: '', aiCostUsd }, `IA · ${title}\n\n${body}`, { actorUserId, nowIso: () => now });
      recorded = list[index].id;
    } else {
      const record = workItems.normalizeWorkItem({
        id: `witem_${crypto.randomUUID()}`,
        title: `IA: ${title}${target ? ` — ${target.replace(/\/spec\.md$/, '').replace(/\/$/, '').split('/').pop()}` : ''}`,
        descriptionMarkdown: body,
        complexity: 'low',
        status: failure ? 'failed' : 'completed',
        // 'platform', not 'agent': an agent origin brings back the runtime controls.
        origin: 'platform',
        executorMode: 'human',
        deliveryStageId: 'unclassified',
        sourceRefs: [{ type: 'ai_run', id: crypto.randomUUID(), label: target || title }],
        aiCostUsd: Number(outcome?.costUsd) || 0,
        createdAt: now,
        updatedAt: now,
        createdBy: actorUserId,
        updatedBy: actorUserId,
      }, { project, actorUserId, nowIso: () => now });
      list.unshift(record);
      recorded = record.id;
    }
    workItems.setWorkItems(project, list.slice(0, 2000));
    appendActivity(store, { projectId, actorUserId, action: failure ? 'ai_run_failed' : 'ai_run', details: { title, target, costUsd: outcome?.costUsd, model: outcome?.model, workItemId: recorded, ...(failure ? { error: failure } : {}) } });
  });
  return recorded;
}

module.exports = { recordAiRun };
