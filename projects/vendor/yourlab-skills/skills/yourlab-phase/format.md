## phases/NN-name.md

```markdown
---
title: MVP, fundação e identidade visual
weeks: 6
status: planeada
---

## Objetivo
What is true for the client when this fase is delivered.

## Features

### Conta e login
- Requisitos: authentication
What the feature does, in two or three lines.

### Compra de plano
- Requisitos: payments, coupons

## Entregáveis
- App do cliente com o fluxo base

## Critérios de fecho
- 30 lojas conseguem validar um cupão no telemóvel
```

- The file name gives the order: `01-mvp.md`, `02-mapa-e-roteiros.md`.
- `weeks`: a whole number. `status`: `planeada`, `em curso` or `concluída`.
- Each feature is a `###` under `## Features`. `Requisitos` lists the OpenSpec
  capabilities (the folder names under `openspec/specs/`) that hold its requirements,
  separated by commas.
- Fases are the only way work is grouped. There are no epics, layers or levels.
- A fase is an increment: it closes on the platform («Fechar fase»), not by editing
  `status`. Closing checks that its tasks are done, its Changes merged or rejected, every
  decision ruled, the accepted ADRs' rules hold, its files approved, and that a person ticked
  each `## Critérios de fecho` and each manual compliance line. Then the platform sets
  `status: concluída`, appends `## Lição` and `## Medição` (what was learnt, what was
  measured), and records a project version `fase-NN` in `versions.md` — one commit.

