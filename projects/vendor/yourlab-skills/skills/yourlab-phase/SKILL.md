---
name: yourlab-phase
description: Write or change a delivery phase of a YourLab project (yourlab/phases/NN-name.md) - objective, features linked to OpenSpec capabilities, deliverables and verifiable closing criteria. Use when planning or splitting delivery, when a task asks for a phase, a roadmap or an increment, or when asked to close a phase.
---

# Phases (fases)

**Read `format.md` (next to this file) before writing.**

## Checklist

- [ ] File name gives the order: `01-…`, `02-…`. Front matter: `title`, `weeks` (a whole number), `status: planeada`.
- [ ] `## Objetivo`: what is true for the client when it is delivered — one or two sentences.
- [ ] Each feature is a `###` under `## Features`, with `- Requisitos:` naming existing capability folders of `openspec/specs/` (or say which spec is missing).
- [ ] `## Critérios de fecho`: each one verifiable by a person — who does what, and what they see. No numbers nobody gave.
- [ ] Never set `status: concluída` or write `## Lição` / `## Medição`: a phase closes on the platform («Fechar fase»), which checks its tasks and writes those.
- [ ] Fit YourLab's promise: a first usable version in 4–6 weeks.

## Good and bad

Good criterion: «A equipa vê as marcações do dia no telemóvel e cancela uma, com o motivo.»
Bad criterion: «Sistema robusto e escalável.» — nobody can tick it.

## Check

Run `validar` (MCP) on the file.
