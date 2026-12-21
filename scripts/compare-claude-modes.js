#!/usr/bin/env node
/**
 * Step 5 of projects/docs/claude-two-modes-plan.md: Nuvem vs Servidor, from the runs the tasks keep.
 * Usage: node scripts/compare-claude-modes.js [projects/data/projects]
 *
 * Per mode: tasks, runs, median minutes per run (opened → ended), rounds per task, median cost
 * (Servidor only: the cloud does not report it), RAM peak (Servidor only); and of the reviewed
 * Changes, the share merged in the first round and the share rejected (claude-skills-plan.md, step 5).
 */
const fs = require('fs');
const path = require('path');

const dir = process.argv[2] || path.join(__dirname, '..', 'projects', 'data', 'projects');
const median = (values) => {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** Every finished run, with its task and mode, from the projects' JSON. */
function runsIn(projects) {
  const rows = [];
  for (const project of projects) {
    for (const task of project.workItems || []) {
      for (const run of task.runs || []) {
        if (!run.endedAt || run.error) continue;
        const minutes = (Date.parse(run.endedAt) - Date.parse(run.at)) / 60000;
        rows.push({ project: project.name, task: task.id, mode: run.mode || 'cloud', minutes, costUsd: run.costUsd || 0, ramMb: run.ramMb || 0, change: task.change || null, skillsUsed: (run.skillsUsed || []).length > 0, skillsMissing: (run.skillsMissing || []).length > 0 });
      }
    }
  }
  return rows;
}

function compare(rows) {
  return ['cloud', 'local'].map((mode) => {
    const mine = rows.filter((row) => row.mode === mode);
    const tasks = new Set(mine.map((row) => row.task));
    // Reviewed Changes of those tasks: merged or rejected, once per task.
    const reviewed = [...new Map(mine.filter((row) => ['merged', 'rejected'].includes(row.change?.status)).map((row) => [row.task, row.change])).values()];
    const share = (count) => (reviewed.length ? count / reviewed.length : null);
    return {
      mode: mode === 'local' ? 'Servidor' : 'Nuvem',
      tasks: tasks.size,
      runs: mine.length,
      minutes: median(mine.map((row) => row.minutes)),
      roundsPerTask: tasks.size ? mine.length / tasks.size : null,
      costUsd: mode === 'local' ? median(mine.map((row) => row.costUsd)) : null,
      ramMbPeak: mode === 'local' ? Math.max(0, ...mine.map((row) => row.ramMb)) || null : null,
      reviewed: reviewed.length,
      mergedFirstRound: share(reviewed.filter((change) => change.status === 'merged' && Number(change.round) === 1).length),
      rejected: share(reviewed.filter((change) => change.status === 'rejected').length),
    };
  });
}

if (require.main === module) {
  const projects = fs.readdirSync(dir).filter((file) => file.endsWith('.json')).map((file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')));
  const fmt = (value, digits = 1) => (value == null ? '—' : Number(value).toFixed(digits));
  const pct = (value) => (value == null ? '—' : `${Math.round(value * 100)}%`);
  console.log('| Modo | Tarefas | Rondas | Min/ronda (mediana) | Rondas/tarefa | Custo/ronda (mediana) | RAM pico | Revistas | Juntas à 1.ª ronda | Rejeitadas |');
  console.log('|---|---|---|---|---|---|---|---|---|---|');
  const rows = runsIn(projects);
  for (const row of compare(rows)) {
    console.log(`| ${row.mode} | ${row.tasks} | ${row.runs} | ${fmt(row.minutes)} | ${fmt(row.roundsPerTask)} | ${row.costUsd == null ? '—' : `$${fmt(row.costUsd, 2)}`} | ${row.ramMbPeak == null ? '—' : `${row.ramMbPeak} MB`} | ${row.reviewed} | ${pct(row.mergedFirstRound)} | ${pct(row.rejected)} |`);
  }  console.log('');
  console.log('| Skills | Rondas | Com aviso de skill em falta | Revistas | Juntas à 1.ª ronda | Rejeitadas |');
  console.log('|---|---|---|---|---|---|');
  for (const row of bySkills(rows)) console.log(`| ${row.skills} | ${row.runs} | ${row.warned} | ${row.reviewed} | ${pct(row.mergedFirstRound)} | ${pct(row.rejected)} |`);

}

/** The same reviewed-Change shares, split by whether the run used the yourlab skills (claude-skills-runtime-plan.md, step 8). */
function bySkills(rows) {
  return [true, false].map((used) => {
    const mine = rows.filter((row) => row.skillsUsed === used);
    const reviewed = [...new Map(mine.filter((row) => ['merged', 'rejected'].includes(row.change?.status)).map((row) => [row.task, row.change])).values()];
    const share = (count) => (reviewed.length ? count / reviewed.length : null);
    return {
      skills: used ? 'Com skills' : 'Sem skills',
      runs: mine.length,
      warned: mine.filter((row) => row.skillsMissing).length,
      reviewed: reviewed.length,
      mergedFirstRound: share(reviewed.filter((change) => change.status === 'merged' && Number(change.round) === 1).length),
      rejected: share(reviewed.filter((change) => change.status === 'rejected').length),
    };
  });
}

module.exports = { runsIn, compare, bySkills, median };
