## decisions/NNNN-name.md

```markdown
---
status: proposta
kind: construção
supersedes: 0002
author: Ana
date: 2026-12-14
---

# 0003. Validar entradas com zod

## Contexto
What forces the decision, and the alternatives considered.

## Decisão
Vamos … — in the active voice, and why: the technical reason and the business one.

## Consequências
What we gain, what we give up, what becomes harder.

## Conformidade
- Verificação: manual — what a person checks, and when
```

- One decision per file. `NNNN` is the next free number; never reuse one.
- `topic` (optional) says which decision due before code this ADR settles: `estilo`
  (style and containers), `comprar` (build or buy), `dados` (data store), `fronteiras`
  (module boundaries), `integracoes` (external systems), `seguranca` (who logs in, who sees
  what, secrets, personal data) or `entrega` (where it runs, deploy, rollback, backups). The
  platform reads it to know whether the project is ready to build (*Pronto para construir*).
- An architecture decision is one that changes the **structure**, a **characteristic**
  (`project.md`), the **dependencies**, the **interfaces**, or **how it is built** (platforms,
  frameworks, tools). `kind`: `estrutura`, `características`, `dependências`, `interfaces`
  or `construção`. Smaller choices stay on the task that made them.
- `status`: `proposta` → `aceite` or `rejeitada`; an accepted one becomes `substituída` when a
  newer one says `supersedes` it. **Write every new ADR as `proposta`.** `status`,
  `approved_by` and `superseded_by` are set by the platform when a person rules in
  *Decisões*; a save or an AI write that changes them is refused.
- Never edit the decision of an accepted ADR to say something else: write a new one that
  supersedes it. The old one stays, so nobody asks the same question again.
- `## Conformidade` says how the decision is checked. Two forms are checked by the
  platform on every change and by `yourlab.js check`, once the ADR is accepted:
  `- Verificação: boundary src/domain !-> src/db` (no file under the first folder imports
  from the second) and `- Verificação: exists docs/runbook.md` (the path must exist). A write
  that breaks one is refused, with the file and line. Anything else is
  `- Verificação: manual — …`, reviewed by a person.

