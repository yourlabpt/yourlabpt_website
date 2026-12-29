# yourlab/ — how this project documents itself

This folder is the single source of truth for everything written about this project.
Any person or AI may edit it. The YourLab platform only **reads** it: it re-reads these
files on every sync, the same files always give the same result, and nothing else is
kept anywhere. Follow the shapes below exactly — a file the platform cannot read is
reported back with its path, its line and what to write instead.

The platform rewrites this `GUIDE.md` itself. Do not edit it here.

## The files

```
yourlab/
├── GUIDE.md                 this guide (platform-owned)
├── project.md               what the app is: purpose, client, context, risks
├── ideas.md                 ideas not decided yet
├── questions.md             open questions, and their answers once known
├── canvas.md                the project on one page, in plain words (optional)
├── phases/NN-name.md        one file per fase, NN = delivery order (01, 02, …)
├── diagrams/name.json       one diagram per file, in Archify's format (older ones: name.mmd, Mermaid)
├── decisions/NNNN-name.md   one architecture decision (ADR) per file, numbered in order
├── database.md              entities and their fields (older; now an `erd` diagram)
├── workflows/name.md        one workflow per file (older; now a `workflow` diagram)
├── sessions/date-name.md    older: what a task left behind; no longer written (it is on the task now)
├── mockup/name.html         static screens; mockup/index.html is the first one
└── versions.md              approved versions of every artefact (platform-written)
openspec/specs/<capability>/spec.md   requirements, in OpenSpec format
```

Anything else inside `yourlab/` is ignored and reported. File and folder names are
lowercase, with words separated by `-`.

## Rules that apply everywhere

- Write in Portuguese (pt-PT), the way a person speaks. Headings stay exactly as shown.
- A block between two `---` lines at the top of a file holds `key: value` pairs, one per
  line. No nesting, no quotes, no lists inside it.
- A field inside a section is a bullet: `- Chave: valor`.
- Change what is true; delete what stopped being true. Never keep two versions of the
  same fact in two files — each fact has exactly one home, listed below.

## The constitution: code and artefacts change together

**The master rule.** Work always leaves its artefacts. Code, requirements and decisions
arrive with the documents that describe them, on the same branch, in the same review. The
platform checks it and does not merge a Change without them:

| When an AI… | It also writes, on the same branch |
|---|---|
| writes or changes code | the diagram part for it (`sources`), and the workflow or the data when steps, tables or fields changed |
| creates or changes a requirement | `openspec/specs/<capability>/spec.md`, naming the code that does it |
| takes a decision | `decisoes` in the MCP call: the architecture ones become a proposed ADR; every one stays on the task |
| does not know something | looks in the repository; then takes the simplest choice that can be undone, says it in `decisoes`, and goes on. A fact only the client knows goes in `abrir_questao` and stays «por definir». `perguntar_pessoa` stops the task, and is only for what goes against an accepted decision, cannot be undone, or needs an access that is missing |
| finishes a task | `concluir_tarefa` with `testes` (command and result) and, when no artefact changed, `sem_artefactos` (why). Kept on the task, not in a file |

What blocks a merge: code changed and no artefact, without saying why; code changed and no word
on the tests; a new source file no diagram part points at; a new table missing from the data.

These files describe the code, and the code does what these files say. Neither is
allowed to drift. Every change, by a person or by any AI, follows the same rules.

**The links.** A part of an Archify diagram points at the folder that implements it with
`"sources": [{ "path": "src/folder" }]` (an older Mermaid node: `%% code: Node = src/folder`);
a workflow does it with `- Código: src/folder`. Those are the only bridge between
drawings and code. Keep them when you edit.

**After you change code** (in the same commit):

1. Find what describes it: search `yourlab/` for the folder you touched —
   `grep -rn "src/folder" yourlab/`.
2. Update each artefact that is no longer true: the workflow's steps, the diagram's
   nodes and arrows, the requirement in `openspec/specs/<capability>/spec.md` (and its
   scenarios when behaviour changed), `database.md` when a table or field changed.
3. A new folder of code gets a part in a diagram with its `sources`. A deleted folder
   loses its part (or its `sources` entry).
4. Something you could not decide goes to `questions.md` as an open question — never a
   guess written as fact.

**After you change an artefact:** change the code in the linked folders in the same
commit, or leave the code alone and say so in the commit message (`yourlab: … — código
por fazer`). The platform turns that into a task.

**Who writes what.** The platform's own AI is a small model: it writes text, small
diagrams and documentation read from the code — never code. Code is written only by
Claude Code, through the MCP below, with the whole repository and the task in front of it.
The flow:

1. A person edits a diagram or a document on the platform and saves it.
2. The save leaves a task with the diff, and the small model writes into it a *plan of
   impact*: which other artefacts and which parts of the code the change touches.
3. The person reviews the task and adds the detail it needs, in words.
4. «Pôr na fila do Claude Code» queues it. When the pile is ready, one prompt hands it all to
   Claude Code: `fila_claude`, then each task in order.
5. Claude writes each task's code and artefacts on the task's branch; a person reviews and
   merges, or asks for a change: the task goes back to the queue with the note, same branch.

**Through the MCP, not git.** When the YourLab MCP is connected (server `yourlab`, added
in Claude with the platform URL and an access key from Conta → Claude), every document and
diagram here is changed through it — no clone, no commit, no push:

| Tool | Does |
|---|---|
| `listar_projectos` | the projects you can reach, with their id and repository (`owner/name`) |
| `ler_projecto` | where to start: the files of `yourlab/` and `openspec/specs/`, what the platform cannot read in them, whether this guide is outdated, the diagram types (`sincronizar: true` re-reads the repository after a push) |
| `ler_artefacto` | one file, whole, with its `sha` |
| `guardar_artefacto` | one file, whole, in place of the old one — send the `sha` you read |
| `actualizar_guia` | writes the current `GUIDE.md`, and `AGENTS.md`, `CLAUDE.md` and the starting folder where missing |
| `verificar` | what no longer matches: format, links to code, stale artefacts, broken ADR rules |
| `fila_claude` | the tasks a person queued for Claude Code, with their plan and detail |
| `ler_guia` | what each artefact is, why it exists, how to read it and how to write it |
| `comecar_tarefa` · `perguntar_pessoa` | say a task started; stop it for a person, only when it cannot go on (see above) |
| `listar_tarefas` · `ler_tarefa` · `escrever_ficheiros` · `concluir_tarefa` | code, and changes that touch code, through a task |

Every tool takes `projeto`: the id, the name, or the repository as `git remote` gives it —
so inside a working copy, the project is the one whose repository is this one. The loop: `ler_projecto` → `ler_artefacto` → edit → `guardar_artefacto` → `verificar`, and
fix what it lists. A save is refused, with the reason, when the file mistakes the format, a
diagram cannot be drawn, an accepted ADR's `status` or decision is changed, or someone
saved the file after your read (read it again, re-apply, save). A save commits to the main
branch the way the platform's own editor does, and leaves one task with the diff and what
it puts in doubt: a person reviews it there, and approves the new version. `GUIDE.md` and
`versions.md` are the platform's and cannot be saved. Code is never written this way.

**Size of a change.** One-artefact changes go through the platform or the MCP; code, small or big, through Claude Code. Bigger
changes — a refactor, many modules at once — are done locally (by a person or a local AI)
on a working copy, following the rules above, then pushed; the next sync reads them.

**No code an AI writes reaches the main branch on its own.** The platform writes an AI's
code to the task's branch, `yourlab/t-<task>` (a *Change*), and opens a pull request when it
can. A person reviews it — the files, the checks, the CI, the decisions — and merges it, asks
for another round on the same branch, or rejects it. An AI working in a local copy does the
same: it pushes a branch of its own (never the main one) and names it when it closes the
task. Proposed ADRs and artefact saves are the exception: they go to the main branch at once,
because a proposal or a document changes no running code, and a person rules on each from
its task.

**Before you commit,** if the YourLab command is available, run it on the repository:
`node <platform>/bin/yourlab.js check .` — it lists format errors, links to folders that
do not exist, folders nobody drew, and artefacts whose code changed after them. Fix
what it lists, or say in the commit message why not.

**Commit messages.** Artefact-only commits start with `yourlab:`. Code commits name the
artefacts they updated, or say `artefactos por actualizar` when they did not.

## The line: objectives first, code last

Engineers set the objectives and the architecture; an AI builds from what they approved.
So the artefacts are written in an order, and each step is reviewed and approved before
the next one leans on it:

1. **Objetivos** — `project.md` (purpose, success, the 3 characteristics, what is deferred)
2. **Requisitos** — `openspec/specs/*/spec.md`
3. **Arquitectura** — `diagrams/*` that answer how the system is built
4. **Decisões** — `decisions/*` (the architecture decisions, ruled on one by one)
5. **Dados** — `diagrams/*.json` of type `erd` or `dataflow` (or the older `database.md`)
6. **Workflows** — `diagrams/*.json` of type `workflow` or `lifecycle` (or the older `workflows/*.md`)
7. **Fases** — `phases/*`
8. **Mockup** — `mockup/*`
9. **Código** — built from the approved steps

**Versions.** Every save is a git commit: that is the revision history. An *approved
version* (v1, v2, …) is one revision a person fixed, recorded as a row of
`versions.md` (artefact, version, content hash, commit, date, who, note). The platform
writes that file when someone presses «Aprovar»; never edit it by hand.

**States.** A file is *incompleto* while a section the step needs is missing (it says which); a *rascunho* until approved; *aprovado* while its text is an
approved version; *alterado* once edited after its approval (the change waits for a new
approval); *por rever* when an earlier step was approved again or changed after it.

**For an AI:** approved artefacts are fixed. Build from them; never change one to make
your work fit. When one must change, leave it and say so as a decision — what, why,
which files — and a person rules on it. Every choice the request did not fix is a
decision too: list them all with your change.
