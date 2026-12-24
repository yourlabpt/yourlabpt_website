---
name: yourlab-build
description: How to do a task from the YourLab platform, start to review - the MCP flow (ler_tarefa, concluir_tarefa), the master rule (code changes together with its artefacts), what goes on the task versus in the repository, and when to stop and ask. Use whenever you work on a YourLab project task, write code or artefacts in a repository that has a yourlab/ folder, or are asked to "do the task", "start", "conclude" a platform task.
---

# Building a YourLab task

A YourLab project keeps its code and the documents that describe it (`yourlab/`, `openspec/specs/`)
in one repository. The platform hands you **one task**, checks what you deliver, and a person
reviews and merges it. Do that task, leave it reviewable, and nothing else.

## The flow

1. `ler_tarefa` (projeto, tarefa) — the task, its criteria, the artefacts it points at, the code
   you may change (`code.mayWriteIn`), approved artefacts, accepted decisions, answers to earlier
   questions, and on a later round what the person asked (`previousRound`).
2. `comecar_tarefa`.
3. `registar_progresso` at each step you start (ler, planear, escrever, testar, artefactos), one short note.
4. Do the work on the task's branch (`yourlab/t-…` or `claude/…`), never on the main branch.
5. End in exactly one of:
   - `concluir_tarefa` — `resumo`, `ramo` (if you pushed one), `testes`, `sem_artefactos` (only if code changed and no artefact did), `decisoes`.
   - `perguntar_pessoa` — one question, with the options and the one you recommend. Then stop.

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
Before you conclude a code task, read `yourlab-canvas`: it finds the documents and boxes the change reaches.
Before a design choice, use `yourlab-engineering` if it is installed.

## What goes where

| Where | What |
|---|---|
| **The task** (`concluir_tarefa`) | the summary, the tests you ran and their result, why no artefact changed, your decisions |
| **The repository** | code, and the artefacts that describe it. Nothing else |
| **Nowhere** | session logs, notes to yourself, a file that repeats the task or the diff, a `yourlab/sessions/` file |

A task with nothing to change is done by saying so: `concluir_tarefa` with no branch, no files written.

## Stop and ask (`perguntar_pessoa`) when

- the task gives no way to tell what changes for the person who uses the system, or has no checkable criteria;
- doing it would contradict an accepted decision or change an approved artefact;
- you would have to state a fact about the client or the business that nobody gave you (a price,
  an opening hour, a rule). Never invent one, not even as an example.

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
