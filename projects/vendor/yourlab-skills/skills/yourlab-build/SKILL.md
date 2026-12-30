---
name: yourlab-build
description: How to do a task from the YourLab platform, start to review - the MCP flow (ler_tarefa, concluir_tarefa), the master rule (code changes together with its artefacts), what goes on the task versus in the repository, and how to decide and go on when the task does not say something. Use whenever you work on a YourLab project task, write code or artefacts in a repository that has a yourlab/ folder, or are asked to "do the task", "start", "conclude" a platform task.
---

# Building a YourLab task

A YourLab project keeps its code and the documents that describe it (`yourlab/`, `openspec/specs/`)
in one repository. The platform hands you **one task**, checks what you deliver, and a person
reviews and merges it. Do that task, leave it reviewable, and nothing else.

## The flow

1. `ler_tarefa` (projeto, tarefa) — the task, its criteria, the artefacts it points at, the code
   you may change (`code.mayWriteIn`), approved artefacts, accepted decisions, answers to earlier
   questions, and on a later round what the person asked (`previousRound`). Read `drawing` first:
   `regrasDoNegocio` (true always; nothing you do may break one), `serve` (what the task is for),
   `aplicacoes` (who may need whom). `decidedLater` is postponed on purpose: do not settle it.
2. `comecar_tarefa`.
3. `registar_progresso` at each step you start (ler, planear, escrever, testar, artefactos), one short note.
4. Do the work on the task's branch (`yourlab/t-…` or `claude/…`), never on the main branch.
5. End in exactly one of:
   - `concluir_tarefa` — `resumo`, `ramo` (if you pushed one), `testes`, `sem_artefactos` (only if code changed and no artefact did), `decisoes`.
   - `perguntar_pessoa` — only for the three cases below: one short question (`pergunta`), the answers
     to choose from (`opcoes`, two to four, apart from the question), the one you recommend
     (`recomendada`) and why it stops you (`motivo`). Then stop.

If `concluir_tarefa` answers with `missing`, fix it on the same branch and conclude again.

**No MCP connected** (working offline, or in an evaluation): do the same work in the working copy
and end your reply with the same fields as a block, so a person can paste them:

```text
CONCLUIR
resumo: …
testes: …
sem_artefactos: …
decisoes: …
```

or `PERGUNTAR: <the question>` when you would have called `perguntar_pessoa`.

## Where a request comes from

A person writes one sentence. The platform ties it to the project (reasons, rules, requirements, diagrams,
decisions, code), shows them the whole text, and only sends it after their yes. That text is the task's
description: the person's own words come first and rule; what comes under «O que o projecto já diz sobre
isto» is material to read, not extra work to do.

When there is no platform task, only a sentence typed to you, read `yourlab-request` first: you do the
same mapping, show the request, and wait for the yes before writing code.

## The master rule: code and its artefacts change together

| You changed | You also change, on the same branch |
|---|---|
| code | the diagram part that points at that code (`sources`); the data diagram if tables or fields changed; the workflow if steps changed |
| a requirement | its spec in `openspec/specs/<capability>/spec.md` |
| an architecture choice (structure, dependencies, interfaces, a characteristic, how it is built) | say it in `decisoes`; the platform writes the ADR as *proposta* |
| a smaller choice (a name, a field, a library option) | say it in `decisoes`; it stays on the task |

The platform blocks the merge when:

- code changed, no artefact changed, and `sem_artefactos` does not say why;
- code changed and `testes` is empty;
- a new source file has no diagram part pointing at it;
- a new table is missing from the data diagram.

Each artefact has its own skill — read it before writing that file:
`yourlab-diagram` · `yourlab-spec` · `yourlab-adr` · `yourlab-phase` · `yourlab-project` · `yourlab-mockup`.
A requirement you write or change is read by the owner of the business: plain sentences, code on its own line.
Before you conclude a code task, read `yourlab-canvas`: it finds the documents and boxes the change reaches.
Before a design choice, use `yourlab-engineering` if it is installed.

## What goes where

| Where | What |
|---|---|
| **The task** (`concluir_tarefa`) | the summary, the tests you ran and their result, why no artefact changed, your decisions |
| **The repository** | code, and the artefacts that describe it. Nothing else |
| **Nowhere** | session logs, notes to yourself, a file that repeats the task or the diff, a `yourlab/sessions/` file |

A task with nothing to change is done by saying so: `concluir_tarefa` with no branch, no files written.

## When the task does not say something: decide, and go on

A question stops the work until a person has time. Almost everything can be settled without one:

1. **Look for it.** `CLAUDE.md` and `README`, `yourlab/` (`project.md`, `canvas.md`, `questions.md`,
   `decisions/`, `diagrams/`), `openspec/specs/`, the code and its tests. It is usually there.
2. **Not there? Decide.** Take the simplest reading that already helps and can be undone. Put it in
   `decisoes`: what you chose, why, and what would change if the person prefers another. They accept or
   reject it in the review. A vague task gets two to four criteria you write yourself, that can be checked,
   at the top of `resumo`.
3. **A fact only the client knows** (a price, an opening hour, a rule) is never invented, not even as an
   example. Send it with `abrir_questao`, leave it «por definir» in the work, and do everything else.
4. **Something new between applications, or an outside service nobody drew:** do first what does not need
   it. For the rest use a stand-in, behind one border that is changed in one place, and say it in `decisoes`.

Stop with `perguntar_pessoa` only when:

| `motivo` | When |
|---|---|
| `contraria_decisao` | doing the task goes against an accepted decision or an approved artefact |
| `irreversivel` | it deletes data, spends money, reaches people outside, or cannot be undone |
| `sem_acesso` | a key or an account only a person can give is missing, and nothing else can be done without it |

The platform refuses a question without one of these. If a person answers «decide tu», do not ask again.

## The business rules stay inside

- A business rule lives in code that knows no screen, no database and no outside service, with a test
  that runs without them.
- Code that keeps a rule never imports the tool. The code that talks to the tool (the translator) knows both.
- Before you conclude, name in `resumo` the rules the change touches, and the test that shows each still holds.

## Doing the work

- Read before writing: the description, the criteria, the artefacts and the code the task points at.
- Do only what the task asks. What you notice beyond it goes in the summary, not in the code.
- Use what the repository already has. A new dependency is an architecture decision.
- Fix the cause, not the symptom: before changing a function, look at who calls it.
- Leave a test that fails if the change breaks, and run the project's tests. In `testes`, write
  the command and its result; if you ran none, say so and why.
- Code only inside `code.mayWriteIn`. Approved artefacts are fixed: to change one, say it in `decisoes`.
- Never put keys, passwords or client data in code, tests or artefacts.
- Check a file before you deliver it: `validar` (MCP) runs the platform's own checks on it.

## Writing to a person

Everything a person reads from you (summary, questions, progress notes) is in Portuguese (pt-PT),
for someone who did not watch the work:

- Start with the result, in one sentence.
- Then at most five short points: what changed, where, how to confirm it.
- No jargon; a technical term gets half a sentence of explanation.
- Never more than 15 lines.

## Reference

`guide.md` (next to this file) is the full text of the repository's `yourlab/GUIDE.md` general part:
the file tree, the rules for every file, the constitution and the order artefacts are approved in.
Read it when the task touches the structure of `yourlab/` itself.
