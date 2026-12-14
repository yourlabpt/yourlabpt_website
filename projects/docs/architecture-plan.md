# Building with AI under architecture control — plan

Draft, 2026-12-14. Scope: the projects platform (`website/projects`) and the `yourlab/` folder it reads
in every client repository.

**Objective.** Engineers fix the objectives, the architecture and the decisions; an AI builds from them;
every choice the AI makes comes back as a decision a person rules on; the project grows in small,
versioned increments. The flow must be obvious from one screen.

**Sources.** Page numbers are the `<!-- p.N -->` markers of the ingested text (PDF page index; for
`fosa` the printed page is N − 20). Rule IDs are from `yourlab-engineering/RULES.md`. Only two cards
exist (ARC-01, USE-01, both L0); every other domain has **no card yet** — where this plan relies on a
domain without a card it says *first principles* and the matching study phase will confirm or replace it.

---

## 1. Principles

| # | Principle | Source | What it means here |
|---|---|---|---|
| P1 | Name the few architecture characteristics that matter, explicit (stated by the client) and implicit (never said, always expected). Translate domain concerns: time and budget → simplicity, feasibility; time to market → agility + testability + deployability. Aim for the *least worst* architecture, not the best. | fosa ch5 p.87; ch4 p.83 | Every project states its top 3 before any architecture is drawn. Our commercial promises (4–6 weeks, closed budget, client owns the code) make *simplicity, feasibility, deployability* implicit in every project. |
| P2 | Separate policy (business rules) from detail (database, web, frameworks). Keep detail options open as long as possible; a good architect maximises the decisions **not** made. Coupling to premature decisions is what costs people-hours. | clean-arch ch15 p.120–121; ch17 p.133 | The gate before code asks only for the decisions that shape the system. Details are deferred on purpose and listed as such. |
| P3 | Decide at the *last responsible moment*: enough information to justify, not so late it blocks the team (avoids *Covering Your Assets*). | fosa ch19 p.302 | Each deferred decision names the trigger that will force it. |
| P4 | An architecturally significant decision is one that affects **structure, non-functional characteristics, dependencies, interfaces or construction techniques**. Those are ADRs. | fosa ch19 p.304–305 | The AI tags every decision with one of these five, or *design*. The five go to an ADR a person approves; *design* stays a task decision. |
| P5 | ADR = Title, Status (Proposed / Accepted / Superseded, with links both ways), Context, Decision ("we will…", the *why* over the *how*), Consequences (trade-offs), plus Compliance and Notes (author, approved by, dates). Justify technically **and** for the business (cost, time to market, user satisfaction, strategic positioning). | fosa ch19 p.303, p.305–311 | One file per decision in the client repo. Superseding keeps the history and ends the *Groundhog Day* re-discussions. |
| P6 | One system of record for decisions; people are told *that* a decision affects them and linked to it, never sent the decision itself (*Email-Driven Architecture*). | fosa ch19 p.303–304 | Today AI decisions live only in the platform database. They must land in the repo, next to the code they govern. |
| P7 | Who may approve alone is set by criteria — cost, impact on others, security. | fosa ch19 p.307–308 | The AI never approves its own significant decision. Security-tagged decisions always need a person, even design-level ones. |
| P8 | Every decision says how it is governed: a fitness function — *any mechanism that gives an objective integrity assessment of a characteristic* — automated where possible, manual where not. Atomic (one aspect) or holistic (several); triggered (on a change) or continual. | fosa ch19 p.310; bea ch2 p.25, p.30; fosa ch6 p.102 | ADR Compliance names its check; `yourlab check` runs the automated ones on every sync and every write. |
| P9 | Change is a series of small increments, each passing through a pipeline that runs the checks. | bea ch3 p.41 | A phase is an increment; a task is one small change inside it; nothing is written without the checks. |
| P10 | Architecture and design are one loop, both directions: decisions made while building flow back into the architecture. | fosa ch2 p.45 | Decisions the AI makes while coding are not lost in a diff: they come back, are ruled on, and update the artefacts. |
| P11 | A diagram is reviewable: title, type and scope known, a legend, every element named with its type and technology, every arrow labelled with intent and direction. Diagrams follow C4 levels (context, container, component). | c4 ch18 (checklist); c4 ch10–12 | Archify's validation plus a C4 checklist run on save. |
| P12 | Default shape: a modular monolith web app; SQLite until measured need. A new module needs an ADR answering "why not an existing tool?". | ARC-01, USE-01 (L0) | These two are the starting ADRs of every new project, pre-filled. |
| P13 | Give an AI the right context, architectural constraints and regular clean-up of the code base ("harness"). | genai-fowler ch02 — **only the one-line article summaries are ingested**; the articles themselves are not | Treated as a hint, not a rule. The `agents` source holds only its title (ingestion failed) and AGT has no card: everything about the AI contract below is **first principles** until phase 7. |

---

## 2. Decisions made before development (the readiness gate)

Code tasks unlock when these exist and are approved. Each has one home in the repo.

| # | Decision | Home | Basis |
|---|---|---|---|
| B1 | Purpose, users, what counts as success (measurable) | `project.md` `## Propósito`, new `## Sucesso` | P1; strategy guide principle 8 (measurement) |
| B2 | Top 3 characteristics, explicit and implicit, each with how it will be checked | `project.md`, new `## Características` | P1, P8 |
| B3 | Constraints: budget, deadline, who owns what, hosting | `project.md` `## Contexto` | P1 |
| B4 | System context (C4 level 1): people, our system, external systems | `diagrams/contexto.json` | P11 |
| B5 | Style and containers (C4 level 2) | `diagrams/contentores.json` + ADR | P4, ARC-01 |
| B6 | Build vs buy, per module | one ADR per module | USE-01 |
| B7 | Data store and the main entities | ADR + `database.md` | ARC-01; DAT no card → first principles |
| B8 | Module boundaries and the dependency rule (policy never imports detail) | ADR with an automated Compliance check | P2, P8; MOD no card |
| B9 | Integrations: one module per external system; sync or async; what happens on failure and on a repeat | ADR per external system | INT no card → first principles |
| B10 | Security baseline: who logs in, who can see what, where secrets live, personal data and RGPD role (controller or processor) | ADR | SEC no card → first principles |
| B11 | Deployment: where it runs, one-command deploy and rollback, backups and a tested restore | ADR | DEL/OPS no card → first principles; strategy guide Q2 target |
| B12 | Requirements and the phase plan for the first increment | `openspec/specs/*`, `phases/01-*.md` | P9 |

**Deferred on purpose** (P2, P3) — listed in `project.md` `## Adiado` with the trigger that forces each:
framework inside a module, libraries, UI component kit, caching, Postgres, queues, scaling, multi-tenant.
When the trigger happens the decision becomes an ADR like any other.

---

## 3. Decisions made during development (guided)

1. **Every AI change carries its decisions** (exists: packs return `decisions`). Each is tagged
   `structure | characteristics | dependencies | interfaces | construction | design` and, if it touches
   B10, `security`.
2. **Significant** (the first five, or security) → an ADR file with status *Proposta*, linked to the
   task. The task waits in review until a person accepts or rejects it. Accepting may supersede an
   older ADR. **Design** → task decision, accepted or rejected in the task review (exists today).
3. **Approved artefacts and accepted ADRs are fixed** in every prompt (exists for artefacts:
   `fixedArtefacts`; extend to ADRs). An AI that needs to change one proposes a superseding ADR.
4. **Checks on every write and sync**: format, links between diagrams and code, drift (exist), plus the
   Compliance checks of accepted ADRs (new). A failing check becomes a task, like drift does now.
5. **Increment close**: a phase is closed when its tasks are done, every decision is ruled on, the
   checks pass and its artefacts are approved. Closing records a version of the whole project in
   `versions.md`.
6. **Lesson**: closing a phase asks for one lesson and one measurement (strategy guide principle 8).

---

## 4. What exists and what is missing

| Need | Today | Missing |
|---|---|---|
| Ordered artefacts with approval and versions | Artefact line, `versions.md`, Aprovar, Versões, *por rever* | Characteristics, success measures and deferred list in Objetivos; a Decisões step |
| Decisions in one system of record | AI decisions are task decisions in the platform DB; Decisões page | ADR files in the repo, statuses, supersede links (P5, P6) |
| Which decisions need a person | All AI decisions wait for review | The significant/design split (P4, P7) |
| Readiness before code | Line says what is next | A gate on code tasks that names what is missing (§2) |
| Governance | `yourlab check`: format, links, unlinked folders, drift | ADR Compliance checks, boundary check (P8) |
| Increments | Phases with status; tasks | Phase close with checks, a project version and a lesson (P9) |
| Readable diagrams | Archify validation | C4 checklist findings (P11) |
| AI contract | Runs recorded, failures on the task, decisions returned, fixed artefacts | Accepted ADRs in context; time and cost per run visible (first principles) |

---

## 5. Implementation plan

Seven increments, each shippable alone, in this order. Each names the files it touches and when it
is done. No new storage: everything lives in the client repo (`yourlab/`) or in the existing store.

### I1 — Objectives that architecture can use

- `lib/workspace-guide.md`: `project.md` gains `## Sucesso` (bullets, each measurable), `## Características`
  (`- Nome: porquê — como se verifica`, at most 3, mark `(implícita)` where the client never said it) and
  `## Adiado` (`- Decisão: o que a força`).
- `lib/workspace-format.js`: parse the three sections; finding when Características has more than 3 or
  a line without "como se verifica".
- `public/artefact-line.js`: Objetivos is *approved-ready* only with Propósito, Sucesso and Características.
- Template for new projects pre-fills the implicit trio (simplicity, feasibility, deployability).
- Done: a project without characteristics shows the step as incomplete and says which section is missing.

### I2 — ADRs as files in the repo

- New format `yourlab/decisions/NNNN-slug.md`:
  ```markdown
  ---
  status: proposta | aceite | substituída
  kind: structure | characteristics | dependencies | interfaces | construction
  supersedes: 0003
  superseded_by:
  author: IA | nome
  approved_by:
  date: 2026-12-14
  ---
  ## Contexto
  ## Decisão
  ## Consequências
  ## Conformidade
  - Verificação: boundary src/domain !-> src/db      (or: manual — o que se revê)
  ```
- Parser + findings in `lib/workspace-format.js` (status values, supersede links both ways, Decisão
  starts with "Vamos"/"We will" style — warning only). Guide section in `workspace-guide.md`.
- New projects get two proposed ADRs pre-filled from ARC-01 and USE-01.
- `public/decisions-ui.js`: the Decisões page lists ADR files (by status) above task decisions; Aceitar
  writes `status: aceite`, `approved_by`, date, and on a supersede updates both files — one commit.
- Artefact line: new step **Decisões** after Arquitectura; *por rever* when an ADR it depends on is superseded.
- Done: accepting a proposed ADR in the UI produces one commit touching only the ADR files.

### I3 — Significant vs design decisions from the AI

- `lib/prompt-packs.js` `decisionsOf`: keep `kind` (the five + `design`) and `security` flag; the prompt
  explains the five with one line each (P4).
- `lib/workspace-routes.js` `recordAiDecisions`: significant or security → write an ADR `proposta`
  in the same Escrever commit and link it on the task; design → task decision as today.
- `fixedArtefacts` also lists accepted ADRs (title + Decisão line); MCP `ler_tarefa` returns them.
- Done: a resolve that picks a new library lands an ADR `proposta` (construction) and the task waits
  in review; a variable rename does not.

### I4 — The readiness gate

- `public/artefact-line.js`: `readiness(snapshot)` → list of B1–B12 missing, each with the file to open.
- Resumo shows "Pronto para construir" or the missing list. «Resolver com IA» on a code task shows the
  same list and asks for an explicit override, recorded as a design decision on the task (so skipping
  the gate is visible, never silent).
- Done: on a fresh project the gate lists what is missing; after approving them the code task resolves
  without the prompt.

### I5 — Fitness functions from ADR Compliance

- `lib/artefact-drift.js` (or a new `lib/fitness.js` if it grows past one screen): run the `Verificação`
  lines of accepted ADRs. Start with two kinds only:
  `boundary A !-> B` (no file under A imports from B; plain `require`/`import` scan) and
  `exists path` (a folder or file must exist). Anything else is `manual` and appears in the phase close
  checklist.
- `bin/yourlab.js check` prints them; sync turns failures into tasks (same path as drift).
- Done: a code change that imports the database layer from a domain folder fails the check and opens a task.

### I6 — Increments that close

- `phases/NN-*.md` gains `## Critérios de fecho` (bullets) and on close `## Lição` and `## Medição`.
- Fechar fase (button on the phase): checks tasks done, decisions ruled, checks green, artefacts approved;
  lists what blocks; when clear, records `fase-NN` as a project version in `versions.md` and sets
  `status: concluída`.
- Done: closing a phase with an open AI decision is refused with that decision linked.

### I7 — Diagram review and AI run budget

- On save of a C4 diagram: findings for missing title, missing legend, unlabelled arrows, elements
  without type/technology (c4 ch18). Warnings, not blockers.
- AI runs show time and tokens per task; a per-project monthly cap in settings (first principles, AGT
  has no card).
- Done: an unlabelled arrow shows as a finding with its line; the task shows what the run cost.

---

## 6. The flow, as a person sees it

```
Objetivos ─► Requisitos ─► Arquitectura ─► Decisões ─► Dados ─► Workflows ─► Fases ─► [gate] ─► Código
  each step:   AI drafts  ─►  person reviews decisions  ─►  Aprovar (version vN)
  code task:   AI resolves ─► files + decisions ─► design: ruled in task │ significant: ADR proposta
               ─► checks run ─► Aprovar / Rejeitar ─► next task
  phase:       Fechar fase ─► checks + decisions + approvals ─► project version fase-NN + lesson
```

## 7. What this plan does not decide

- The exact fitness-function kinds beyond the two in I5 — wait for phase 2 (MOD) exit.
- Security baseline contents (B10) — phase 3 exit (ASVS L1 checklist).
- Deploy and restore standard (B11) — phase 4/5 exits.
- Agent contract details (evals, budgets) — phase 7; `agents` must be re-ingested first.
