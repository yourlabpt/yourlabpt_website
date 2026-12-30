---
name: yourlab-request
description: Turn a sentence a person typed («quero que a dona saiba quando alguém desmarca») into a full request before any code - map it to the project's business reasons, rules, requirements, diagrams, decisions, way of building and code, show the whole request, and wait for their yes. Use when someone asks for a change in a repository with a yourlab/ or openspec/ folder and there is no platform task yet. Not for a task that comes from ler_tarefa (the person already read and sent that one), nor for a question or a one-word fix.
---

# From a sentence to a request

The person writes how they speak. You find what the project already says about it, put the two together,
and show them exactly what will be built from. **No code, no file, no branch before their yes.**

**Read `format.md` (next to this file) for the shape of the request.**

## 1. Keep their sentence

It goes first, word for word. It rules over everything you add. If it could mean two things, take the
smaller reading that already helps, and say which one you took.

## 2. Map it, field by field

Read before you map. Look in every place; keep only what changes how THIS is built.

| Field | Where it lives |
|---|---|
| Porque se faz | `yourlab/project.md` (Propósito, Sucesso), `yourlab/canvas.md` (Caso de negócio) |
| Regras que não se podem partir | `yourlab/project.md`, `yourlab/canvas.md`, requirements that say «só», «nunca», «sempre» |
| O que já se prometeu | `openspec/specs/*/spec.md` |
| Desenhos e percursos | `yourlab/diagrams/*`, `yourlab/workflows/*`, `yourlab/mockup/*` |
| Já decidido | `yourlab/decisions/*` with `status: aceite` |
| Como se constrói aqui | `## Características` in `project.md`, `CLAUDE.md`, `AGENTS.md`, requirements about structure, paradigm or technology |
| Partes e código | the `sources` of the diagram parts, then the code itself: who calls it, which tests cover it |

For each line write why it matters **in this request**. The test: if you would build the same without
reading that line, leave it out. Three to eight lines are usually enough. A field with nothing stays
out; if the project should have said it and does not, say so in one line. Never fill it with a guess.

## 3. Say what makes it done, and what you assumed

- Two to four cases a person can try. One says what must not change; when a rule is near, one tries to break it.
- What nobody said and you had to assume, each on its own line. Never hide one.
- Never invent a price, an hour, a limit or a date.

## 4. Show it and stop

Show the whole request in the shape of `format.md`, in Portuguese (pt-PT) the person understands: no
addresses or function names outside «Partes e código». End with one question: «Envio assim, ou mudo
alguma coisa?». Then stop.

- **Yes** → build it with `yourlab-build`, from that text and nothing else.
- **A correction** → change the request, show it again, wait again.
- «Faz já» said together with the sentence is a yes to the obvious, not to what you assumed: with nothing
  assumed and no rule touched, show the request and go on. Otherwise stop here.

## Check before showing

- [ ] Their sentence is first, unchanged.
- [ ] Every line points at something that exists (open the file; do not trust a name).
- [ ] Each line says why it matters here.
- [ ] The cases can be tried, and one protects what exists.
- [ ] No file was written.
