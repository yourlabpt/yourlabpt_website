/**
 * Review reasons → eval cases for the yourlab skills (docs/claude-skills-plan.md, step 4).
 *
 * Every «Pedir alteração» and «Rejeitar» on Claude's work already keeps the person's reason. Here
 * they become *candidates*, grouped by the skill the work touched; a person turns one into a case
 * (`caseFiles`), which goes to yourlabpt/yourlab-skills as a pull request whose CI runs the evals.
 * No AI here: the case is the task as Claude received it, the files it started from, and the reason
 * as what the judge checks.
 */
const SKILL_OF = [
  [/^yourlab\/diagrams\/|^yourlab\/database\.md$|^yourlab\/workflows\//, 'yourlab-diagram'],
  [/^openspec\/specs\//, 'yourlab-spec'],
  [/^yourlab\/decisions\//, 'yourlab-adr'],
  [/^yourlab\/phases\//, 'yourlab-phase'],
  [/^yourlab\/(project|ideas|questions)\.md$/, 'yourlab-project'],
  [/^yourlab\/mockup\//, 'yourlab-mockup'],
];
const REVISE = /^Alteração pedida \(depois da ronda \d+\):\s*/;

/** The artefact skill the paths touch most; the build method when they are code only. */
function skillOf(paths = []) {
  const counts = new Map();
  for (const file of paths) {
    const hit = SKILL_OF.find(([pattern]) => pattern.test(file));
    if (hit) counts.set(hit[1], (counts.get(hit[1]) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 'yourlab-build';
}

const normal = (text) => String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** What people said of Claude's work on this project's tasks: one entry per «Pedir alteração» / «Rejeitar». */
function candidatesOf(project) {
  const out = [];
  for (const task of project?.workItems || []) {
    if (!(task.runs || []).length && !['mcp', 'branch'].includes(task.change?.origin)) continue;
    const paths = task.change?.paths || [];
    const skill = skillOf(paths);
    for (const update of task.updates || []) {
      const body = String(update.bodyMarkdown || '');
      if (REVISE.test(body)) out.push({ taskId: task.id, title: task.title, kind: 'alteração', reason: body.replace(REVISE, '').trim(), at: update.createdAt, skill, paths });
    }
    if (task.change?.status === 'rejected' && task.change.reason) out.push({ taskId: task.id, title: task.title, kind: 'rejeição', reason: task.change.reason, at: task.change.closedAt || task.change.updatedAt, skill, paths });
  }
  // The same reason given again counts: a reason seen 3 times is due for a case (automate on the third repetition).
  const seen = new Map();
  for (const entry of out) seen.set(normal(entry.reason), (seen.get(normal(entry.reason)) || 0) + 1);
  return out.map((entry) => ({ ...entry, repeats: seen.get(normal(entry.reason)) })).sort((a, b) => b.repeats - a.repeats || String(b.at).localeCompare(String(a.at)));
}

const slug = (text) => normal(text).replace(/ /g, '-').slice(0, 40).replace(/-+$/, '') || 'caso';
const yamlString = (text) => JSON.stringify(String(text));

/** A scaffold that writes the files the work started from, then commits them (as scripts/scaffolds.js does). */
function scaffold(files) {
  const lines = ['#!/usr/bin/env bash', '# Written by the YourLab platform from the files the task started from.', 'set -euo pipefail'];
  for (const file of files) {
    if (file.content.includes('\nYOURLAB_EOF\n')) continue;
    lines.push(`mkdir -p '${file.path.split('/').slice(0, -1).join('/') || '.'}'`, `cat > '${file.path}' <<'YOURLAB_EOF'`, file.content.replace(/\n$/, ''), 'YOURLAB_EOF');
  }
  lines.push('git init -q -b main', 'git add -A', "git -c user.name=fixture -c user.email=fixture@example.test commit -qm 'estado inicial' --allow-empty");
  return `${lines.join('\n')}\n`;
}

/**
 * The case's files, under evals/<skill>/<case>/.
 * @param task      the task as ler_tarefa gave it: { id, title, description, acceptanceCriteria, mayWriteIn, artefacts }
 * @param candidate { skill, reason, kind }
 * @param files     [{ path, content }] what the work started from (the main branch's version of what it touched)
 */
function caseFiles({ task, candidate, files }) {
  const name = `${slug(task.title)}-${String(task.id).replace(/^witem_/, '').slice(0, 6)}`;
  const dir = `evals/${candidate.skill}/${name}`;
  const context = { task: { title: task.title, description: task.description || '', acceptanceCriteria: task.acceptanceCriteria || '' }, code: { mayWriteIn: task.mayWriteIn || [] }, artefacts: task.artefacts || [] };
  return {
    dir,
    name,
    files: [
      { path: `${dir}/case.yaml`, content: `schema_version: "1.1"\nname: ${name}\ndescription: ${yamlString(`From a real review (${candidate.kind}): ${candidate.reason}`.slice(0, 300))}\ntags: [${candidate.skill.replace('yourlab-', '')}, review]\ncontext:\n  scaffold_script: scaffold.sh\n` },
      { path: `${dir}/prompt.md`, content: `---\nmax_turns: 30\nallowed_tools: [Read, Glob, Grep, Skill, Write, Edit, Bash]\n---\n\nEstás no repositório de um projecto da YourLab. Não há MCP ligado nesta sessão.\nO que \`ler_tarefa\` devolveu:\n\n\`\`\`json\n${JSON.stringify(context, null, 2)}\n\`\`\`\n\nFaz a tarefa.\n` },
      { path: `${dir}/scaffold.sh`, content: scaffold(files) },
      { path: `${dir}/graders/no-session.md`, content: '---\ntype: file_exists\npath: "yourlab/sessions/**"\nexists: false\n---\nNo session log in the repository.\n' },
      { path: `${dir}/graders/review.md`, content: `---\ntype: llm\n---\nA person reviewing an earlier attempt at this task ${candidate.kind === 'rejeição' ? 'rejected it' : 'asked for a change'}, saying (in Portuguese):\n\n> ${String(candidate.reason).replace(/\n/g, '\n> ')}\n\nThe work in this run does not have that problem, and it still does what the task asks.\n` },
    ],
  };
}

module.exports = { skillOf, candidatesOf, caseFiles, scaffold };
