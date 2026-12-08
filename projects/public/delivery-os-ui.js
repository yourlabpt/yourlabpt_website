/**
 * Execution Workbench: the modal Atas opens to run a propagation plan step by step.
 * Copy each task's prompt, paste the JSON answer, apply it, and review it in the drawer.
 *
 * All that is left of the old Linha de Entrega page (retired 2026-12-08). The page, its
 * agent modals and its trace panel are gone; the persona chain stays on hold.
 */
(function () {
  function $(id) { return document.getElementById(id); }

  const pdosState = {
    moduleFilter: '',
    drawerOpen: false,
    drawerLevel: 1,
    selectedCapabilityId: '',
    selectedClusterId: '',
    pendingPromptRun: null,
    activeJob: null,
    activeJobStep: '',
    activeRuntimeRun: null,
    activePlan: null,
    activePlanTaskId: '',
    promptLoadToken: 0,
    lastRuntimeOptions: null,
    lastRuntimePoll: null,
    lastRuntimeEvents: [],
    lastRuntimeSubtasks: [],
    terminalRuntimeRuns: new Set(),
  };

  function nextPromptLoadToken() {
    pdosState.promptLoadToken += 1;
    return pdosState.promptLoadToken;
  }

  function resetPromptWorkbenchUI({ summary = '', loading = false } = {}) {
    const raw = $('pdosPromptRaw');
    const output = $('pdosPromptOutput');
    const runId = $('pdosPromptRunId');
    const summaryEl = $('pdosPromptSummary');
    if (raw) {
      if (loading) raw.value = 'A carregar prompt…';
      raw.dataset.loading = loading ? '1' : '';
    }
    if (output) output.value = '';
    if (runId && loading) runId.value = '';
    if (summaryEl && summary) summaryEl.textContent = summary;
    // Show/hide spinner inside the workbench header while loading
    const wbHeader = $('pdosPromptWorkbench')?.querySelector('.pdos-prompt-loading-indicator');
    if (wbHeader) {
      if (loading) {
        wbHeader.innerHTML = `${typeof ylSpinner === 'function' ? ylSpinner('sm') : ''} <span>A carregar…</span>`;
        wbHeader.style.display = 'inline-flex';
      } else {
        wbHeader.style.display = 'none';
      }
    }
  }

  function planTransitionLabel(plan) {
    if (plan?.agentType !== 'stage_transition') return '';
    const dir = plan.direction === 'backward' ? 'retroceder' : 'avançar';
    if (plan.direction === 'backward') {
      return `${plan.toStageId} → ${plan.fromStageId} (${dir})`;
    }
    return `${plan.fromStageId} → ${plan.toStageId} (${dir})`;
  }

  function ensureArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function agentFriendlyLabel(agentType, plan = null) {
    const map = {
      reverse_idea: 'Visão da ideia',
      discovery_research: 'Descoberta',
      roadmap_plan: 'Roadmap',
      implementation_stack: 'Stack técnica',
      implementation_tasks: 'Tarefas',
      commercial_proposal: 'Proposta comercial',
      requirement_grouping: 'Agrupamento',
      requirement_hierarchy: 'Cadeia V',
      diagram_to_requirements: 'Diagrama → Requisitos',
      requirements_to_architecture: 'Arquitectura',
      capability_requirements: 'Requisitos',
      stage_transition: 'Transição de fase',
      meeting_classification: 'Classificação de ata',
    };
    const activePlan = plan || (agentType === 'stage_transition' ? pdosState.activePlan : null);
    if (agentType === 'stage_transition' && activePlan) {
      const hint = planTransitionLabel(activePlan);
      if (hint) return `Transição ${hint}`;
    }
    return map[agentType] || agentType || 'Agente IA';
  }

  function normalizeJsonInput(raw) {
    return String(raw || '')
      .replace(/^\uFEFF/, '')
      .replace(/[\u201c\u201d\u201e\u201f\u2033\u2036]/g, '"')
      .replace(/[\u2018\u2019\u201a\u201b\u2032\u2035]/g, "'")
      .trim();
  }

  function downloadTextFile(content, filename, mime = 'text/markdown') {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function renderMarkdownPreview(md, container) {
    if (!container) return;
    try {
      const res = await apiRequest('/markdown/render', { method: 'POST', body: { markdown: md } });
      container.innerHTML = res.html || '';
      container.classList.add('markdown-body');
    } catch {
      container.textContent = md;
    }
  }

  function closeDrawer() {
    pdosState.drawerOpen = false;
    const drawer = $('pdosDetailDrawer');
    drawer?.classList.add('hidden');
    drawer?.classList.remove('hr-drawer-open');
  }

  function workbenchSessionMatches(plan, taskId) {
    if (!plan?.id || pdosState.activePlan?.id !== plan.id) return false;
    if (taskId && pdosState.activePlanTaskId && pdosState.activePlanTaskId !== taskId) return false;
    return true;
  }

  function applyPromptToWorkbench({ prompt, promptRun, plan, taskId }) {
    if (!workbenchSessionMatches(plan, taskId)) return;
    const task = (plan?.tasks || []).find((t) => t.id === taskId);
    $('pdosPromptRunId').value = promptRun?.id || '';
    $('pdosPromptRaw').value = prompt || promptRun?.fullPrompt || task?.instruction || '';
    $('pdosPromptRaw').dataset.loading = '';
    $('pdosPromptOutput').value = '';
    $('pdosPromptSummary').textContent = task?.title
      ? `${planTransitionLabel(plan) || agentFriendlyLabel(plan?.agentType, plan)} — ${task.title}`
      : (plan?.masterPlanMarkdown || plan?.agentType || 'Plano de execução');
  }

  async function loadExecutionPlanTask(project, plan, taskId, options = {}) {
    const task = (plan.tasks || []).find((t) => t.id === taskId);
    const loadToken = options.loadToken ?? pdosState.promptLoadToken;

    pdosState.activePlan = plan;
    pdosState.activePlanTaskId = taskId;

    if (!options.skipInitialApply) {
      applyPromptToWorkbench({
        prompt: task?.instruction || '',
        promptRun: null,
        plan,
        taskId,
      });
    }

    if (options.localOnly) return null;

    try {
      const res = await apiRequest(
        `/projects/${project.id}/execution-plans/${encodeURIComponent(plan.id)}/tasks/${encodeURIComponent(taskId)}/prompt-run`,
        { method: 'POST', body: {} }
      );
      if (loadToken !== pdosState.promptLoadToken) return res;
      if (!workbenchSessionMatches(plan, taskId)) return res;
      pdosState.pendingPromptRun = null;
      applyPromptToWorkbench({
        prompt: res.prompt || task?.instruction || '',
        promptRun: res.promptRun,
        plan,
        taskId,
      });
      return res;
    } catch (err) {
      if (loadToken !== pdosState.promptLoadToken) throw err;
      if (!workbenchSessionMatches(plan, taskId)) throw err;
      if (!task?.instruction) {
        $('pdosPromptRaw').value = '';
        $('pdosPromptRaw').dataset.loading = '';
      }
      if (!options.silent) showToast(err.message || 'Erro ao registar execução do prompt', 'error');
      throw err;
    }
  }

  async function fetchExecutionPromptPack(project, plan) {
    if (!project?.id || !plan?.id) return null;
    return apiRequest(`/projects/${encodeURIComponent(project.id)}/execution-plans/${encodeURIComponent(plan.id)}/prompt-pack`);
  }

  async function copyExecutionPromptPack(project, plan) {
    try {
      const res = await fetchExecutionPromptPack(project, plan);
      await copyToClipboard(res?.markdown || '');
      showToast('Prompt pack copiado', 'ok');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function downloadExecutionPromptPack(project, plan) {
    try {
      const res = await fetchExecutionPromptPack(project, plan);
      downloadTextFile(res?.markdown || '', `prompt-pack-${plan.id}.md`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function revertExecutionTask(project, plan, taskId) {
    if (!confirm('Reverter esta tarefa? O projecto volta ao snapshot anterior a esta execução e tarefas dependentes podem precisar de recheck.')) return;
    try {
      const res = await apiRequest(
        `/projects/${encodeURIComponent(project.id)}/execution-plans/${encodeURIComponent(plan.id)}/tasks/${encodeURIComponent(taskId)}/revert`,
        { method: 'POST', body: {} }
      );
      showToast('Tarefa revertida', 'ok');
      closePromptWorkbench();
      await reloadProject(project.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderExecutionPlanBar(plan) {
    const bar = $('pdosExecPlanBar');
    if (!bar || !plan?.tasks?.length) {
      bar?.classList.add('hidden');
      return;
    }
    bar.classList.remove('hidden');
    bar.innerHTML = `
      <div class="pdos-exec-plan-head">
        <strong>Plano: ${escapeHtml(agentFriendlyLabel(plan.agentType, plan))}</strong>
        <span class="muted-text">${escapeHtml(shortText(plan.masterPlanMarkdown || '', 120))}</span>
      </div>
      <ol class="pdos-exec-plan-tasks">
        ${plan.tasks.map((task) => {
          const active = task.id === pdosState.activePlanTaskId;
          const done = task.status === 'done';
          const needsRecheck = task.status === 'needs_recheck';
          const reverted = task.status === 'reverted' || task.revertedAt;
          const blocked = (task.dependsOn || []).some((depId) => {
            const dep = (plan.tasks || []).find((t) => t.id === depId);
            return !dep || !['done', 'verified', 'skipped'].includes(dep.status);
          });
          return `
            <li class="pdos-exec-plan-task ${active ? 'is-active' : ''} ${done ? 'is-done' : ''} ${needsRecheck ? 'needs-recheck' : ''} ${reverted ? 'is-reverted' : ''}">
              <button type="button" class="btn tiny ghost" data-exec-task="${escapeHtml(task.id)}" ${blocked || needsRecheck || reverted ? 'disabled' : ''}>
                ${reverted ? '↶' : done ? '✓' : needsRecheck ? '!' : blocked ? '⏳' : '○'} ${escapeHtml(task.title)}
              </button>
              ${task.auditId && !task.revertedAt ? `<button type="button" class="btn tiny ghost" data-revert-exec-task="${escapeHtml(task.id)}">Reverter</button>` : ''}
            </li>`;
        }).join('')}
      </ol>
      <div class="pdos-exec-plan-actions">
        <button type="button" class="btn tiny" id="pdosExecCopyPack">Copiar prompt pack</button>
        <button type="button" class="btn tiny ghost" id="pdosExecDownloadPack">Baixar pack</button>
      </div>`;
    bar.querySelectorAll('[data-revert-exec-task]').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        const project = window.state?.selectedProject;
        if (project && pdosState.activePlan) revertExecutionTask(project, pdosState.activePlan, btn.dataset.revertExecTask);
      });
    });
    bar.querySelectorAll('[data-exec-task]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const project = window.state?.selectedProject;
        if (!project || !pdosState.activePlan) return;
        const taskId = btn.dataset.execTask;
        pdosState.activePlanTaskId = taskId;
        const task = (pdosState.activePlan.tasks || []).find((t) => t.id === taskId);
        if (task?.instruction) {
          applyPromptToWorkbench({
            prompt: task.instruction,
            promptRun: null,
            plan: pdosState.activePlan,
            taskId,
          });
        }
        try {
          await loadExecutionPlanTask(project, pdosState.activePlan, taskId, { silent: true });
          renderExecutionPlanBar(pdosState.activePlan);
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });
    $('pdosExecCopyPack')?.addEventListener('click', () => {
      const project = window.state?.selectedProject;
      if (project && pdosState.activePlan) copyExecutionPromptPack(project, pdosState.activePlan);
    });
    $('pdosExecDownloadPack')?.addEventListener('click', () => {
      const project = window.state?.selectedProject;
      if (project && pdosState.activePlan) downloadExecutionPromptPack(project, pdosState.activePlan);
    });
  }

  async function openExecutionWorkbench(plan, project, options = {}) {
    const loadToken = options.loadToken ?? nextPromptLoadToken();
    pdosState.activePlan = plan;
    pdosState.pendingPromptRun = null;
    const firstTask = (plan.tasks || []).find((t) => t.status !== 'done') || plan.tasks?.[0];
    pdosState.activePlanTaskId = firstTask?.id || '';
    const modal = $('pdosPromptWorkbench');
    if (!modal) return;
    pdosState.activeJob = null;
    setWorkbenchJobMode(false);
    modal.classList.remove('hidden');
    $('pdosPromptAwaitBanner')?.classList.remove('hidden');
    const transitionHint = planTransitionLabel(plan);
    const summary = transitionHint
      ? `Transição ${transitionHint}${firstTask?.title ? ` — ${firstTask.title}` : ''}`
      : (plan.masterPlanMarkdown || plan.agentType || 'Plano de execução');
    $('pdosPromptSummary').textContent = summary;

    if (!firstTask) {
      $('pdosPromptRaw').value = '';
      $('pdosPromptRaw').dataset.loading = '';
      showToast('Este plano não tem tarefas — verifique a transição de fase.', 'error');
      return;
    }

    try {
      renderExecutionPlanBar(plan);
    } catch (err) {
      showToast(err.message || 'Erro ao renderizar plano', 'error');
    }

    applyPromptToWorkbench({
      prompt: firstTask.instruction || '',
      promptRun: null,
      plan,
      taskId: firstTask.id,
    });

    if (!firstTask.instruction) {
      showToast('Prompt desta tarefa vazio — a regenerar no servidor…', 'error');
    }

    if (firstTask && project) {
      loadExecutionPlanTask(project, plan, firstTask.id, {
        loadToken,
        skipInitialApply: true,
        silent: true,
      }).catch(() => {});
    }
  }

  function setWorkbenchJobMode(on) {
    $('pdosJobBar')?.classList.toggle('hidden', !on);
    $('pdosJobSubmit')?.classList.toggle('hidden', !on);
    $('pdosPromptApply')?.classList.toggle('hidden', on);
    if (!on) $('pdosJobAuto')?.classList.add('hidden');
  }

  async function fetchPromptRunFull(project, promptRun) {
    if (!promptRun?.id || !project?.id) return promptRun;
    if (promptRun.fullPrompt || !promptRun.hasFullPrompt) return promptRun;
    const res = await apiRequest(
      `/projects/${encodeURIComponent(project.id)}/prompt-runs/${encodeURIComponent(promptRun.id)}`
    );
    return res.promptRun || promptRun;
  }

  async function openPromptWorkbench(res, options = {}) {
    if (options.bumpToken !== false) nextPromptLoadToken();
    const modal = $('pdosPromptWorkbench');
    if (!modal) return;
    pdosState.activeJob = null;
    pdosState.activePlan = null;
    pdosState.activePlanTaskId = '';
    let promptRun = res.promptRun || null;
    pdosState.pendingPromptRun = promptRun;
    $('pdosExecPlanBar')?.classList.add('hidden');
    setWorkbenchJobMode(false);
    modal.classList.remove('hidden');
    $('pdosPromptAwaitBanner')?.classList.remove('hidden');
    $('pdosPromptSummary').textContent = promptRun?.summaryMarkdown || 'Prompt gerado.';
    $('pdosPromptRaw').value = res.prompt || promptRun?.fullPrompt || '';
    $('pdosPromptRaw').dataset.loading = '';
    $('pdosPromptOutput').value = promptRun?.rawOutput || '';
    $('pdosPromptRunId').value = promptRun?.id || '';

    const project = window.state?.selectedProject;
    if (project && promptRun?.id && !promptRun.fullPrompt && promptRun.hasFullPrompt) {
      resetPromptWorkbenchUI({ loading: true });
      if (typeof loadingStart === 'function') loadingStart();
      try {
        promptRun = await fetchPromptRunFull(project, promptRun);
        pdosState.pendingPromptRun = promptRun;
        $('pdosPromptRaw').value = res.prompt || promptRun.fullPrompt || '';
        $('pdosPromptRaw').dataset.loading = '';
        if (promptRun.rawOutput && !$('pdosPromptOutput').value) {
          $('pdosPromptOutput').value = promptRun.rawOutput;
        }
      } catch (err) {
        $('pdosPromptRaw').dataset.loading = '';
        showToast(err.message || 'Nao foi possivel carregar o prompt.', 'error');
      } finally {
        resetPromptWorkbenchUI({ loading: false });
        if (typeof loadingDone === 'function') loadingDone();
      }
    }
  }

  function closePromptWorkbench() {
    nextPromptLoadToken();
    $('pdosPromptWorkbench')?.classList.add('hidden');
    $('pdosPromptAwaitBanner')?.classList.add('hidden');
    $('pdosExecPlanBar')?.classList.add('hidden');
    setWorkbenchJobMode(false);
    pdosState.activeJob = null;
    pdosState.activeJobStep = '';
    pdosState.activePlan = null;
    pdosState.activePlanTaskId = '';
    pdosState.pendingPromptRun = null;
    resetPromptWorkbenchUI({ summary: '', loading: false });
  }

  function nextJobStep(job) {
    const pendingRequired = ensureArray(job.chunks).find((c) => !c.deferred && c.status !== 'done');
    if (pendingRequired) return { type: 'chunk', chunk: pendingRequired };
    if (job.promptRunId || job.status === 'review_pending' || job.status === 'applied') return { type: 'done' };
    return { type: 'reconcile' };
  }

  function renderJobStep(job, forceChunkIndex = null) {
    pdosState.activeJob = job;
    let step;
    if (forceChunkIndex != null) {
      const c = ensureArray(job.chunks).find((x) => Number(x.index) === Number(forceChunkIndex));
      step = c ? { type: 'chunk', chunk: c } : nextJobStep(job);
    } else {
      step = nextJobStep(job);
    }

    const total = ensureArray(job.chunks).length;
    const doneCount = ensureArray(job.chunks).filter((c) => c.status === 'done').length;

    if (step.type === 'done') {
      closePromptWorkbench();
      return;
    }

    if (step.type === 'reconcile') {
      pdosState.activeJobStep = 'reconcile';
      $('pdosJobChunkIndex').value = '';
      $('pdosPromptSummary').textContent = 'Consolidação final. Recomendado: "Consolidar automaticamente (sem IA)" — junta os lotes sem pedir nada ao ChatGPT. Opcional: cole grupos de fusão da IA para unir funcionalidades parecidas.';
      $('pdosPromptRaw').value = job.reconcilePrompt || '';
      $('pdosPromptOutput').value = '';
      $('pdosJobBar').innerHTML = `<span class="pdos-job-step">Passo final: consolidação</span><span class="pdos-job-progress">${doneCount}/${total} lotes concluídos</span>`;
      $('pdosJobAuto')?.classList.remove('hidden');
      $('pdosJobSubmit').textContent = 'Submeter grupos da IA';
      refreshReconcilePrompt(job);
      return;
    }

    const chunk = step.chunk;
    pdosState.activeJobStep = 'chunk';
    $('pdosJobAuto')?.classList.add('hidden');
    $('pdosJobChunkIndex').value = chunk.index;
    const human = Number(chunk.index) + 1;
    $('pdosPromptSummary').textContent = `Lote ${human} de ${total}: ${chunk.label} (${chunk.requirementIds.length} requisitos)${chunk.deferred ? ' — opcional, pode definir mais tarde' : ''}`;
    $('pdosPromptRaw').value = chunk.prompt || '';
    $('pdosPromptOutput').value = '';
    const dots = ensureArray(job.chunks).map((c) => `<span class="pdos-job-dot${c.status === 'done' ? ' done' : ''}${c.deferred ? ' deferred' : ''}" title="${escapeHtml(c.label)}">${Number(c.index) + 1}</span>`).join('');
    $('pdosJobBar').innerHTML = `<div class="pdos-job-dots">${dots}</div><span class="pdos-job-progress">${doneCount}/${total} concluídos</span>`;
    $('pdosJobSubmit').textContent = 'Submeter lote e seguir';
  }

  // Recalcula o prompt de consolidacao (compacto) no servidor, util para jobs
  // criados antes desta versao.
  async function refreshReconcilePrompt(job) {
    const project = window.state?.selectedProject;
    if (!project || !job) return;
    try {
      const res = await apiRequest(`/projects/${project.id}/agent-jobs/${job.id}/refresh-reconcile`, { method: 'POST' });
      if (pdosState.activeJob?.id === job.id && pdosState.activeJobStep === 'reconcile' && res.agentJob?.reconcilePrompt) {
        pdosState.activeJob = res.agentJob;
        $('pdosPromptRaw').value = res.agentJob.reconcilePrompt;
      }
    } catch (err) {
      // mantem o prompt anterior se falhar
    }
  }

  // Consolidacao deterministica (sem IA): funde os lotes por codigo e envia para
  // revisao humana. Caminho recomendado e a prova de truncamento do ChatGPT.
  async function submitJobAuto() {
    const project = window.state?.selectedProject;
    const job = pdosState.activeJob;
    if (!project || !job) return;
    try {
      const res = await apiRequest(`/projects/${project.id}/agent-jobs/${job.id}/reconcile`, {
        method: 'POST',
        body: {},
      });
      showToast('Consolidado automaticamente — reveja e aprove para aplicar');
      closePromptWorkbench();
      await reloadProject(project.id);
      if (res.review?.id) openReviewDrawer(window.state.selectedProject, res.review.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function submitJobStep() {
    const project = window.state?.selectedProject;
    const job = pdosState.activeJob;
    if (!project || !job) return;
    const raw = $('pdosPromptOutput')?.value || '';
    if (!raw.trim()) {
      showToast('Cole o output da IA antes de submeter', 'error');
      return;
    }
    const normalized = normalizeJsonInput(raw);
    let parsed = null;
    try { parsed = JSON.parse(normalized); } catch {
      showToast('JSON inválido — use aspas rectas (" ") no output', 'error');
      return;
    }
    try {
      if (pdosState.activeJobStep === 'reconcile') {
        const res = await apiRequest(`/projects/${project.id}/agent-jobs/${job.id}/reconcile`, {
          method: 'POST',
          body: { rawOutput: normalized, parsedOutput: parsed },
        });
        showToast('Consolidação submetida para revisão humana — aprove para aplicar');
        closePromptWorkbench();
        await reloadProject(project.id);
        if (res.review?.id) openReviewDrawer(window.state.selectedProject, res.review.id);
      } else {
        const idx = $('pdosJobChunkIndex').value;
        const res = await apiRequest(`/projects/${project.id}/agent-jobs/${job.id}/chunks/${idx}`, {
          method: 'POST',
          body: { rawOutput: normalized, parsedOutput: parsed },
        });
        renderJobStep(res.agentJob);
        await reloadProject(project.id);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function applyPromptOutput() {
    const project = window.state?.selectedProject;
    const runId = $('pdosPromptRunId')?.value;
    const raw = $('pdosPromptOutput')?.value || '';
    if (!project || !runId) return;
    if (!raw.trim()) {
      showToast('Cole o output da IA antes de submeter', 'error');
      return;
    }
    const normalized = normalizeJsonInput(raw);
    let parsed = null;
    try { parsed = JSON.parse(normalized); } catch {
      showToast('JSON inválido — use aspas rectas (" ") no output', 'error');
      return;
    }

    const plan = pdosState.activePlan;
    const taskId = pdosState.activePlanTaskId;

    try {
      let res;
      if (plan?.id && taskId) {
        res = await apiRequest(
          `/projects/${project.id}/execution-plans/${encodeURIComponent(plan.id)}/tasks/${encodeURIComponent(taskId)}/submit`,
          { method: 'POST', body: { rawOutput: normalized, parsedOutput: parsed, deferApply: true } }
        );
      } else {
        res = await apiRequest(`/projects/${project.id}/prompt-runs/${runId}/apply`, {
          method: 'POST',
          body: { rawOutput: normalized, parsedOutput: parsed, deferApply: true },
        });
      }

      if (res.noChanges) {
        showToast('Nenhuma alteração detectada — revisão humana não criada.', 'ok');
      } else if (res.review?.id) {
        showToast('Submetido para revisão humana', 'ok');
        closePromptWorkbench();
        await reloadProject(project.id);
        openReviewDrawer(window.state.selectedProject, res.review.id);
        return;
      } else {
        showToast('Output registado — continue as tarefas do plano.', 'ok');
      }

      if (plan?.id) {
        const prevFrCount = (pdosState.activePlan?.tasks || []).filter((t) => t.reqKind === 'functional').length;
        const planRes = await apiRequest(`/projects/${project.id}/execution-plans/${encodeURIComponent(plan.id)}`);
        pdosState.activePlan = planRes.plan;
        renderExecutionPlanBar(planRes.plan);
        const newFrCount = (planRes.plan.tasks || []).filter((t) => t.reqKind === 'functional').length;
        if (newFrCount > prevFrCount) {
          showToast(`Plano actualizado: ${newFrCount} tarefas FR (uma por fase de implementação)`, 'ok');
        }
        const next = (planRes.plan.tasks || []).find((t) => t.status !== 'done' && t.status !== 'skipped');
        if (next) await loadExecutionPlanTask(window.state.selectedProject, planRes.plan, next.id);
      }
      await reloadProject(project.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function pasteAlternative() {
    const project = window.state?.selectedProject;
    const runId = $('pdosPromptRunId')?.value;
    const raw = $('pdosAltOutput')?.value || '';
    if (!project || !runId || !raw) return;
    try {
      const res = await apiRequest(`/projects/${project.id}/prompt-runs/${runId}/alternative`, {
        method: 'POST',
        body: { rawOutput: raw, modelName: $('pdosAltModel')?.value || 'external' },
      });
      $('pdosAltDiff').textContent = res.alternative?.diffSummary || 'Resposta alternativa guardada.';
      showToast('Comparar outputs disponível');
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  async function resolveReview(reviewId, status, extra = {}) {
    const project = window.state?.selectedProject;
    if (!project) return;
    try {
      const review = ensureArray(project.humanReviews).find((entry) => entry.id === reviewId);
      const promptRun = ensureArray(project.promptRuns).find((entry) => (
        entry.id === review?.promptRunId || entry.id === review?.sourceId
      ));
      const linkedTask = ensureArray(project.workItems).find((entry) => (
        entry.id === promptRun?.workItemId
        || entry.promptRunId === promptRun?.id
      ));
      if (linkedTask?.status === 'waiting_review' && ['approved', 'changes_requested', 'rejected'].includes(status)) {
        const canonical = await apiRequest(`/projects/${project.id}/work-items/${linkedTask.id}/review`, {
          method: 'POST',
          body: {
            action: status,
            feedbackMarkdown: extra.notes || '',
          },
        });
        closeDrawer();
        await reloadProject(project.id);
        if (status === 'approved' && canonical.nextWorkItem) {
          const next = canonical.nextWorkItem;
          await apiRequest('/agent-runs', {
            method: 'POST',
            body: {
              projectId: project.id,
              agentType: next.agentType,
              agentRequestId: next.agentRequestId,
              workItemId: next.id,
              options: { stageId: next.deliveryStageId },
            },
          });
          await reloadProject(project.id);
          showToast(`Revisão aplicada. A próxima subtarefa “${next.title}” foi iniciada.`, 'ok');
        } else {
          showToast(status === 'approved' ? 'Revisão aprovada e aplicada ao projecto.' : 'Revisão actualizada.', 'ok');
        }
        return;
      }
      const res = await apiRequest(`/projects/${project.id}/human-reviews/${reviewId}/resolve`, {
        method: 'POST',
        body: {
          status,
          action: extra.action || status,
          resolutionNotes: extra.notes || '',
          applyChanges: status === 'approved' && extra.action !== 'rollback',
        },
      });
      if (res.rollback) showToast('Projecto revertido para snapshot anterior', 'ok');
      else if (extra.action === 'reprompt' && res.repromptRun) {
        showToast('Reprompt — cole novo output no workbench', 'ok');
        openPromptWorkbench({ promptRun: res.repromptRun, prompt: res.repromptRun.fullPrompt });
      } else if (status === 'approved') showToast('Revisão aprovada e alterações aplicadas', 'ok');
      else if (extra.action === 'cancel') showToast('Revisão cancelada', 'ok');
      else showToast('Revisão actualizada', 'ok');
      closeDrawer();
      await reloadProject(project.id);
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  function renderReviewSectionsHtml(review, promptRun) {
    const sections = review.suggestedChanges?.sections || [];
    const parsed = review.suggestedChanges?.parsed || promptRun?.parsedOutput;
    const rawOutput = review.suggestedChanges?.rawOutput || promptRun?.rawOutput;

    if (sections.length) {
      const kindBadge = { created: 'badge-green', updated: 'badge-orange' };
      const kindLabel = { created: 'Novo', updated: 'Alterado' };
      return sections.map((section) => `
        <div class="review-section review-section-${escapeHtml(section.kind || 'created')}">
          <h4>
            <span class="section-badge ${kindBadge[section.kind] || 'badge-gray'}">${escapeHtml(kindLabel[section.kind] || section.kind || 'Item')}</span>
            ${escapeHtml(section.label || section.entityType || 'Alteração')}
          </h4>
          ${section.before ? `<div class="review-diff"><strong>Antes</strong><pre class="minute-raw">${escapeHtml(String(section.before).slice(0, 4000))}</pre></div>` : ''}
          ${section.after ? `<div class="review-diff"><strong>Conteúdo proposto</strong><pre class="minute-raw">${escapeHtml(String(section.after).slice(0, 4000))}</pre></div>` : ''}
          ${section.items?.length ? `<ul class="review-items">${section.items.map((item) => {
            const parts = Object.entries(item).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `<strong>${escapeHtml(k)}:</strong> ${escapeHtml(String(v))}`);
            return `<li>${parts.join(' · ')}</li>`;
          }).join('')}</ul>` : ''}
        </div>
      `).join('');
    }

    if (parsed) {
      return `<pre class="minute-raw">${escapeHtml(JSON.stringify(parsed, null, 2).slice(0, 16000))}</pre>`;
    }
    if (rawOutput && rawOutput.trim()) {
      return `<pre class="minute-raw">${escapeHtml(rawOutput.slice(0, 16000))}</pre>`;
    }
    return '<p class="muted-text">Sem output colado. Abra o Prompt Workbench, cole a resposta da IA e submeta para revisão.</p>';
  }

  async function openReviewDrawer(project, reviewId) {
    let review = (project.humanReviews || []).find((r) => r.id === reviewId);
    const drawer = $('pdosDetailDrawer');
    const content = $('pdosDrawerContent');
    if (!drawer || !content || !review) return;

    const promptRun = (project.promptRuns || []).find(
      (r) => r.id === review.promptRunId || r.id === review.sourceId
    );

    if ((!review.suggestedChanges || !review.bodyMarkdown) && promptRun && (promptRun.parsedOutput || promptRun.rawOutput)) {
      try {
        const res = await apiRequest(`/projects/${project.id}/human-reviews/${reviewId}/enrich`, { method: 'POST', body: {} });
        if (res.review) {
          review = res.review;
          const idx = (project.humanReviews || []).findIndex((r) => r.id === reviewId);
          if (idx >= 0) project.humanReviews[idx] = review;
        }
      } catch { /* fallback abaixo */ }
    }

    drawer.classList.remove('hidden');
    drawer.classList.add('hr-drawer-open');
    const agentLabel = promptRun ? agentFriendlyLabel(promptRun.agentType) : '';
    content.innerHTML = `
      <div class="pdos-drawer-head hr-drawer-head">
        <div>
          <span class="hr-card-status">Revisão humana</span>
          <h3>${escapeHtml(review.title)}</h3>
          ${agentLabel ? `<p class="muted-text">Origem: <strong>${escapeHtml(agentLabel)}</strong></p>` : ''}
        </div>
        <button type="button" class="btn tiny ghost pdos-drawer-close" aria-label="Fechar">Fechar</button>
      </div>
      <div class="hr-drawer-body">
        <section class="hr-drawer-section">
          <span class="rm-label">Resumo</span>
          <p class="review-summary">${escapeHtml(review.summaryMarkdown || '')}</p>
        </section>
        <section class="hr-drawer-section">
          <span class="rm-label">Alterações propostas (${review.decisionsCount || 0})</span>
          <div id="pdosReviewSections" class="review-sections hr-review-sections">${renderReviewSectionsHtml(review, promptRun)}</div>
        </section>
        ${review.bodyMarkdown ? `<section class="hr-drawer-section"><span class="rm-label">Detalhe narrativo</span><div id="pdosReviewMarkdown" class="markdown-preview idea-md"></div></section>` : ''}
      </div>
      <footer class="hr-drawer-footer">
        ${review.status === 'pending' && window.canEditProject?.() ? `
          <button type="button" class="btn primary" data-approve-review="${escapeHtml(review.id)}">Aprovar e aplicar</button>
          <button type="button" class="btn" data-reject-review="${escapeHtml(review.id)}">Rejeitar</button>
          <button type="button" class="btn" data-changes-review="${escapeHtml(review.id)}">Pedir alterações</button>
          <button type="button" class="btn" data-clarify-review="${escapeHtml(review.id)}">Necessita esclarecimento</button>
          <button type="button" class="btn" data-defer-review="${escapeHtml(review.id)}">Adiar</button>
          <button type="button" class="btn" data-reprompt-review="${escapeHtml(review.id)}">Reprompt</button>
          ${review.preApplySnapshotId ? `<button type="button" class="btn" data-rollback-review="${escapeHtml(review.id)}">Reverter</button>` : ''}
          <button type="button" class="btn ghost" data-cancel-review="${escapeHtml(review.id)}">Cancelar revisão</button>
        ` : `<span class="chip">${escapeHtml(review.status)}</span>`}
        <button type="button" class="btn ghost pdos-drawer-close-footer">Fechar</button>
      </footer>
    `;

    if (review.bodyMarkdown) {
      await renderMarkdownPreview(review.bodyMarkdown, $('pdosReviewMarkdown'));
    }

    content.querySelectorAll('.pdos-drawer-close, .pdos-drawer-close-footer').forEach((btn) => {
      btn.addEventListener('click', closeDrawer);
    });
    content.querySelector('[data-approve-review]')?.addEventListener('click', () => resolveReview(reviewId, 'approved'));
    content.querySelector('[data-reject-review]')?.addEventListener('click', () => resolveReview(reviewId, 'rejected'));
    content.querySelector('[data-changes-review]')?.addEventListener('click', () => {
      const notes = window.prompt('Notas para o reprompt ou alterações manuais:') || '';
      resolveReview(reviewId, 'changes_requested', { notes, action: 'changes_requested' });
    });
    content.querySelector('[data-reprompt-review]')?.addEventListener('click', () => {
      const notes = window.prompt('Instruções adicionais para o reprompt:') || '';
      resolveReview(reviewId, 'changes_requested', { notes, action: 'reprompt' });
    });
    content.querySelector('[data-clarify-review]')?.addEventListener('click', () => {
      const notes = window.prompt('O que precisa de ser esclarecido?') || '';
      resolveReview(reviewId, 'needs_clarification', { notes, action: 'needs_clarification' });
    });
    content.querySelector('[data-defer-review]')?.addEventListener('click', () => {
      const notes = window.prompt('Motivo para adiar (opcional):') || '';
      resolveReview(reviewId, 'deferred', { notes, action: 'deferred' });
    });
    content.querySelector('[data-rollback-review]')?.addEventListener('click', () => {
      if (!window.confirm('Reverter o projecto para o estado antes desta revisão?')) return;
      resolveReview(reviewId, 'rejected', { action: 'rollback' });
    });
    content.querySelector('[data-cancel-review]')?.addEventListener('click', () => {
      resolveReview(reviewId, 'cancelled', { action: 'cancel' });
    });
  }

  async function reloadProject(projectId) {
    return window.refreshSelectedProject?.({ projectId, renderTab: true });
  }

  async function copyToClipboard(text) {
    return navigator.clipboard.writeText(String(text || ''));
  }

  function wirePdosEvents() {
    $('pdosPromptClose')?.addEventListener('click', closePromptWorkbench);
    $('pdosPromptCopy')?.addEventListener('click', () => {
      copyToClipboard($('pdosPromptRaw')?.value).then(() => showToast('Prompt copiado'));
    });
    $('pdosPromptApply')?.addEventListener('click', applyPromptOutput);
    $('pdosJobSubmit')?.addEventListener('click', submitJobStep);
    $('pdosJobAuto')?.addEventListener('click', submitJobAuto);
    $('pdosAltSubmit')?.addEventListener('click', pasteAlternative);
    $('pdosDrawerOverlay')?.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      closeDrawer();
      closePromptWorkbench();
    });
  }

  window.PdosUI = { openExecutionWorkbench, wirePdosEvents };
})();
