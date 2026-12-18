#!/usr/bin/env node
/**
 * Step 5 of projects/docs/claude-two-modes-plan.md: Nuvem vs Servidor, from the runs the tasks keep.
 * Usage: node scripts/compare-claude-modes.js [projects/data/projects]
 *
 * Per mode: tasks, runs, median minutes per run (opened → ended), rounds per task, median cost
 * (Servidor only: the cloud does not report it), RAM peak (Servidor only).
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
        rows.push({ project: project.name, task: task.id, mode: run.mode || 'cloud', minutes, costUsd: run.costUsd || 0, ramMb: run.ramMb || 0 });
      }
    }
  }
  return rows;
}

function compare(rows) {
  return ['cloud', 'local'].map((mode) => {
    const mine = rows.filter((row) => row.mode === mode);
    const tasks = new Set(mine.map((row) => row.task));
    return {
      mode: mode === 'local' ? 'Servidor' : 'Nuvem',
      tasks: tasks.size,
      runs: mine.length,
      minutes: median(mine.map((row) => row.minutes)),
      roundsPerTask: tasks.size ? mine.length / tasks.size : null,
      costUsd: mode === 'local' ? median(mine.map((row) => row.costUsd)) : null,
      ramMbPeak: mode === 'local' ? Math.max(0, ...mine.map((row) => row.ramMb)) || null : null,
    };
  });
}

if (require.main === module) {
  const projects = fs.readdirSync(dir).filter((file) => file.endsWith('.json')).map((file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')));
  const fmt = (value, digits = 1) => (value == null ? '—' : Number(value).toFixed(digits));
  console.log('| Modo | Tarefas | Rondas | Min/ronda (mediana) | Rondas/tarefa | Custo/ronda (mediana) | RAM pico |');
  console.log('|---|---|---|---|---|---|---|');
  for (const row of compare(runsIn(projects))) {
    console.log(`| ${row.mode} | ${row.tasks} | ${row.runs} | ${fmt(row.minutes)} | ${fmt(row.roundsPerTask)} | ${row.costUsd == null ? '—' : `$${fmt(row.costUsd, 2)}`} | ${row.ramMbPeak == null ? '—' : `${row.ramMbPeak} MB`} |`);
  }
}

module.exports = { runsIn, compare, median };
