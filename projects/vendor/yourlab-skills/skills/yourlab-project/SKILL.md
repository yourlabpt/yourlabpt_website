---
name: yourlab-project
description: Write or change the project's own documents in a YourLab repository - yourlab/project.md (purpose, context, risks, success, the three characteristics, deferred decisions), ideas.md and questions.md. Use when starting a project, after a discovery call or interview notes, when asked for objectives, success measures or architecture characteristics, or when an open question must be written down.
---

# Project, ideas and questions

**Read `format.md` (next to this file) before writing.**

## The one rule here: facts, not guesses

These files hold what the client and the team said. Every sentence must come from the notes, the
task or a person. What nobody said goes to `questions.md` as `Estado: aberta` (`Para: cliente` or
`equipa`) — never into `project.md` as if known. No invented numbers, prices, dates or targets
(YourLab's evidence levels: E0 assumed is never written as fact).

## Checklist (project.md)

- [ ] `## Propósito`: one paragraph — why it exists and for whom.
- [ ] `## Sucesso`: measurable results someone gave; if none was given, leave the section out and ask.
- [ ] `## Características`: **at most 3**, each `Nome: porquê — como se verifica`; `(implícita)` for the ones the client never said (closed budget, 4–6 weeks, the client owns and runs it).
- [ ] `## Adiado`: `Decisão: o que obriga a decidir`.
- [ ] `type` and `stage` from the lists in `format.md`.

## Good and bad

Good: «## Sucesso — 30 marcações por semana feitas sem telefone, ao fim de um mês (dito pela dona, 2026-12-10).»
Bad: «## Sucesso — Aumentar as vendas em 25%.» when nobody said 25%.

## Check

Run `validar` (MCP) on the file.
