# Building with AI under architecture control — plan

Draft, 2026-12-14 (rev. 2: the daily tool, Changes, checks, detailed increments). Scope: the projects platform (`website/projects`) and the `yourlab/` folder it reads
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

1. **Every AI change carries its decisions** (exists: packs return `decisions`; the MCP takes
   `decisoes`). Each is tagged `structure | characteristics | dependencies | interfaces |
   construction | design`, plus a `security` flag when it touches B10.
2. **Significant** (one of the five, or security) → an ADR file with status `proposta`, inside the
   same change, linked to the task. The change cannot be merged until a person accepts or rejects it.
   Accepting may supersede an older ADR. **Design** → a task decision, ruled on in the review (exists).
3. **Approved artefacts and accepted ADRs are fixed** in every prompt and in `ler_tarefa` (exists for
   artefacts via `fixedArtefacts`). An AI that needs to change one proposes a superseding ADR.
4. **Checks run on every proposed change**, before anything reaches the main branch (§6), and again
   on sync and in `yourlab check`.
5. **Increment close**: a phase closes when its tasks are done, every decision is ruled on, the checks
   pass and its artefacts are approved. Closing records a version of the whole project.
6. **Lesson**: closing a phase asks for one lesson and one measurement (strategy guide principle 8).

---

## 4. Where the platform stands today (read from the code, 2026-12-14)

| Area | Today | File |
|---|---|---|
| Artefact line, approvals, versions | 7 steps; states missing/draft/approved/changed/review; `versions.md`; Aprovar, Versões | `public/artefact-line.js`, `lib/workspace-format.js` (`readVersions`, `appendVersion`), routes `workspace/approve`, `history`, `version` |
| Reading the repo | `readWorkspace(files)` → snapshot + findings; one reader per kind | `lib/workspace-format.js` |
| AI decisions | Packs return `decisions` (`decisionsOf`: decision, why, affects; max 6). Stored as task decisions (`changedBy: 'agent'`); task → `waiting_review` | `lib/prompt-packs.js`, `recordAiDecisions` in `lib/workspace-routes.js`, `public/decisions-ui.js` |
| AI context | Task + up to 4 linked artefacts + code in the linked folders (`mayWriteIn`) + project outline + approved artefacts | `taskContext` in `lib/workspace-routes.js`; `work-items/:id/context` (MCP `ler_tarefa`) |
| **Writing AI code** | «Resolver com IA» shows a diff; «Escrever» **commits and pushes to the main branch**. MCP `escrever_ficheiros` **commits to the main branch without a diff shown to anyone**. `concluir_tarefa` closes a task done in the repo with a sentence | `lib/workspace-io.js` `writeFiles`; `lib/mcp-routes.js` |
| Gates on a write | Scope (only `mayWriteIn` + artefacts); Archify must draw a diagram | `PACKS.resolve_task.validate`, `archify.checkFiles` |
| Checks | Format, links to missing folders, undrawn folders, artefacts older than their code | `lib/artefact-drift.js`, `bin/yourlab.js check` |
| Code structure | Imports per file, resolved; modules; graph | `lib/code-map.js` (`importsOf`, `resolveImport`, `moduleOf`) |
| Branches and PRs | `createBranch`, `createChangeRequest` exist for GitHub and GitLab — **unused**. No merge, no CI status | `lib/git-provider-client.js` |
| Tests | Tests generated from requirements, then code from tests (`code_from_tests`); nothing runs them | routes `repository/tests`, `repository/code` |
| Phases | `phases/NN-*.md` with Objetivo, Features, Entregáveis; status | `readPhase` |

**The main gap for "control the code the AI produces":** AI code lands on the main branch with no
check beyond scope, no tests run, and — through the MCP — no person seeing it first. Decisions are
recorded, but only in the platform database, and nothing separates the ones that change the
architecture from the small ones.

---

## 5. The daily tool

### 5.1 The unit of work: a Change (*Alteração*)

Everything an AI produces becomes one **Change**: a branch `yourlab/t-<taskId>` with the files, the
decisions it made, the results of the checks, and the review. Nothing reaches the main branch except
by a person merging a Change. Three ways in, one way out:

```
«Resolver com IA» (DeepInfra) ─┐
MCP escrever_ficheiros (Claude) ├─► Change on yourlab/t-<id> ─► checks ─► review ─► merge │ ask again │ reject
Claude Code pushes a branch    ─┘      (+ PR, CI runs tests)
  and calls concluir_tarefa(ramo)
```

A Change is workflow state, so it lives on the task in the platform store; the branch, the commits and
the PR are in git, where they belong.

```js
task.change = {
  branch: 'yourlab/t-ab12', base: 'main', baseSha, headSha,
  pr: { number, url } | null,               // created when the provider allows it
  origin: 'deepinfra' | 'mcp' | 'branch',
  round: 1,                                  // +1 on each «Pedir alteração»
  files: [{ path, kind: 'artefact' | 'code' | 'test', added, removed }],
  checks: [{ id, level: 'error' | 'warning' | 'ok', message, file, line, source }],
  ci: { state: 'none' | 'pending' | 'success' | 'failure', url } ,
  status: 'open' | 'changes_requested' | 'merged' | 'rejected',
  costUsd, model, createdAt, mergedAt, mergedBy,
}
```

### 5.2 An engineer's day

1. **Hoje** opens on *Para rever*, across projects, most urgent first:
   Changes waiting · ADRs proposed · checks failing on the main branch · artefacts *por rever* · tasks
   that failed. Each line opens the thing itself.
2. **Resumo** of a project: the line (with the gate, §2), the current phase and what blocks its close,
   four counters (Changes waiting, decisions waiting, failing checks, drift).
3. **Work a task**: «Resolver com IA» or «Enviar ao Claude». Either way a Change opens.
4. **Review the Change** (one screen, §5.3): read the decisions first, then the diff, then the checks.
   *Aprovar e juntar*, *Pedir alteração* (one sentence; the AI answers on the same branch, round 2), or
   *Rejeitar* (branch and PR closed, task back to ready, the reason kept).
5. **End of a phase**: *Fechar fase* — the checklist says what is missing; when clear, the project gets
   a version and a lesson.

### 5.3 The review screen

```
┌ Alteração · «Validar cupão no checkout» · ronda 2 · IA (DeepInfra) · 0,04 € ─────────────┐
│ Decisões (2)                          │ Verificações                                     │
│  ● ADR 0007 proposta — Vamos usar     │  ✕ boundary src/domain !-> src/db (ADR 0003)     │
│    zod para validar entradas          │      src/domain/coupon.js:3 importa src/db/...   │
│    construction · [Aceitar][Rejeitar] │  ✓ formato · ✓ Archify · ✓ âmbito · ✓ segredos   │
│  ○ Nome do campo: code_hash  design   │  ! 1 ficheiro de código sem teste alterado       │
│    [Aceitar][Rejeitar]                │  CI: ✓ testes (GitHub Actions)                   │
├───────────────────────────────────────┴──────────────────────────────────────────────────┤
│ Ficheiros (4)  artefactos primeiro, depois código, depois testes                          │
│  yourlab/workflows/checkout.md   +6 −2   [diff]                                           │
│  src/domain/coupon.js            +41 −3  [diff]                                           │
├───────────────────────────────────────────────────────────────────────────────────────────┤
│ [Aprovar e juntar]  (bloqueado: 1 verificação falha, 1 ADR por decidir)                   │
│ [Pedir alteração: ________________________ ]   [Rejeitar]                                 │
└───────────────────────────────────────────────────────────────────────────────────────────┘
```

**Merge is allowed when:** no check at level `error`; CI is `success` or `none` (none is a warning
that says the repo has no CI yet); every significant decision is ruled on (a rejected ADR means
*Pedir alteração*, not merge); the person merging is signed in, not an access key (P7: the AI never
approves its own work).

---

## 6. Checks (fitness functions)

One engine, `lib/fitness.js`, pure: `runChecks({ snapshot, files, before, scope, adrs, settings })`
→ `[{ id, level, message, file, line, source }]`. It runs in four places with the same result:
on a proposed Change, on MCP writes, on sync (main branch), and in `yourlab check`.

| id | Level | What it checks | Source |
|---|---|---|---|
| `format` | error | The artefacts in the change still parse (`readWorkspace` over the merged file set) | exists |
| `archify` | error | Every diagram in the change draws | exists (`archify.checkFiles`) |
| `scope` | error | Code only inside the task's linked folders; no lockfile, CI or config file | exists (`validate`) |
| `boundary` | error | `boundary A !-> B` lines in accepted ADRs: no file under A imports from B (`code-map.importsOf` + `resolveImport` on the proposed content) | P2, P8 |
| `exists` | error | `exists path` lines in accepted ADRs | P8 |
| `adr-needed` | error | A new dependency in `package.json`, a new top-level folder, or a new external host in code → a `proposta` ADR must be in the change | P4; USE-01 |
| `secrets` | error | Strings shaped like keys or tokens in the diff | first principles (SEC no card) |
| `links` | warning | Diagram/workflow links in the change point at folders that exist | exists (drift `missing`) |
| `size` | warning | More than 8 files or 400 changed lines → suggest «Dividir» | P9; numbers are a starting guess |
| `tests` | warning | Code changed and no test changed | first principles (testing chapters not read yet) |
| `fixed` | warning | An approved artefact or accepted ADR changed without a superseding decision | P5 |
| `c4` | warning | Diagram without title or legend, unlabelled arrow, element without type | P11 |

Manual compliance lines (`- Verificação: manual — …`) are not run; they show in the phase-close
checklist.

---

## 7. Implementation plan

Nine increments. Each ships alone and leaves the platform working. Sizes: S ≈ half a day, M ≈ 1–2
days, L ≈ 3–5 days. Tests are `node:test` files in `tests/`, run with `node --test projects/tests/*.test.js`.

### I1 — Objectives that architecture can use · S

**Done 2026-12-14.**

- **Format** (`lib/workspace-guide.md`, `readProject` in `lib/workspace-format.js`): `project.md` gains
  `## Sucesso` (measurable bullets), `## Características` (`- Nome: porquê — como se verifica`, max 3,
  `(implícita)` marker) and `## Adiado` (`- Decisão: o que a força`). Snapshot fields
  `project.success`, `project.characteristics`, `project.deferred`. Findings: more than 3
  characteristics; a characteristic without "como se verifica".
- **Template** (`templateFor('project')`, `skeletonFiles`): pre-fills the implicit trio — simplicity,
  feasibility, deployability — marked `(implícita)`, to be confirmed.
- **Line** (`public/artefact-line.js`): a step can be *incomplete* (new state, rank between `changed` and
  `draft`) with `missing: ['Sucesso', 'Características']`; Objetivos uses it.
- **AI**: `projectOutline` includes characteristics and deferred decisions.
- **Tests**: `tests/workspace-format.test.js` (parse, findings), `tests/artefact-line.test.js` (incomplete state).
- **Done**: a project without characteristics shows Objetivos incomplete, naming the section.

### I2 — ADRs as files in the repo · M

**Done 2026-12-14.** Kinds are written in Portuguese in the file (`estrutura`, `características`, `dependências`, `interfaces`, `construção`). A task decision linked to an ADR is ruled with it. Task-decision rulings also refuse access keys.

- **Format**: `yourlab/decisions/NNNN-slug.md` — frontmatter `status` (`proposta | aceite | rejeitada |
  substituída`), `kind`, `supersedes`, `superseded_by`, `author`, `approved_by`, `date`, `task`;
  sections `## Contexto`, `## Decisão`, `## Consequências`, `## Conformidade`
  (`- Verificação: boundary A !-> B | exists path | manual — texto`). New `PATHS.decision`, `readDecision`,
  `snapshot.decisions`. Findings: unknown status; supersede link not mirrored; number gap or duplicate;
  `aceite` without `approved_by`.
- **Platform-owned fields**: a person edits Contexto/Decisão/Consequências freely; `status` and
  `approved_by` change only through the platform (`isWritablePath` stays true; the route rejects a save
  that flips status — same idea as `versions.md`).
- **Routes** (`lib/workspace-routes.js`): `POST workspace/decisions` (new ADR from a form or a task
  decision), `POST workspace/decisions/:n/rule` (`aceite | rejeitada`; on accept with `supersedes`,
  both files in one commit).
- **UI** (`public/decisions-ui.js`): Decisões page shows ADRs by status (Propostas first), each with its
  supersede chain; task decisions stay below. A task decision gets «Converter em ADR».
- **Line**: new step *Decisões* after Arquitectura; ADRs `proposta` make it `draft`; a superseded ADR
  that a later artefact was approved against puts that artefact *por rever*.
- **Starter ADRs**: `skeletonFiles` writes `0001-monolito-modular.md` (ARC-01) and
  `0002-porque-nao-uma-ferramenta.md` (USE-01) as `proposta`, for new and existing projects
  («Documentação → Criar decisões iniciais»).
- **Tests**: `tests/adr-format.test.js`, route test for rule + supersede (both files, one commit).
- **Done**: accepting an ADR in the UI makes one commit touching only ADR files; the line shows the step.

### I3 — Significant vs design decisions from the AI · S

**Done 2026-12-14.** The platform writes the ADR files itself (the AI is told not to), in the same commit as the work. A security-only decision becomes an ADR of kind `características`.

- `decisionsOf` keeps `kind` (validated against the six) and `security`; unknown kind → `design`.
- Prompt text (`_packs/resolve-task` and the MCP `decisoes` description): the five kinds in one line each
  (P4), "a significant decision is written as an ADR proposta in `files`".
- `recordAiDecisions`: significant → ensure an ADR `proposta` file is in the change (write one from
  the decision if the AI did not), link `task.decisions[].adr = '0007'`; design → as today.
- `taskContext` / `ler_tarefa`: accepted ADRs (number, title, Decisão line, Verificação lines) and the
  project characteristics travel with every task.
- **Tests**: `tests/prompt-packs.test.js` (`decisionsOf` kinds); route test: a decision of kind
  `construction` produces an ADR file in the written set.
- **Done**: a resolve that picks a library yields ADR `proposta` + task in review; a rename does not.

### I4 — The checks engine · M

**Done 2026-12-14.** `lib/fitness.js`: format, boundary, adr-needed, secrets, links, size, fixed on every change; exists and boundary over the repository («Por actualizar», `yourlab check`). Errors refuse the write (resolve/apply — the MCP —, code-from-artefact, code-from-tests). Not done: `tests` (resolve may not write tests, so it would always warn — comes with I5), `c4` (I9), per-project limits (fixed 8 files / 400 lines until I8 measures).

- New `lib/fitness.js` with the table in §6. Pure; reuses `readWorkspace`, `archify.checkFiles`,
  `code-map.importsOf/resolveImport`, `driftReport` pieces.
- Wired into: the resolve route (results come back with the proposal and show above «Escrever»);
  MCP `escrever_ficheiros` (errors refuse the write, with the messages); sync (main-branch results on the
  snapshot, failing ones become tasks like drift); `bin/yourlab.js check` (new section *Verificações*).
- Settings per project (`Definições do projecto`): size limits; `secrets` allow-list.
- **Tests**: `tests/fitness.test.js` — one case per check, pass and fail.
- **Done**: a proposal whose code imports `src/db` from `src/domain` with ADR boundary accepted shows the
  error with file and line, and «Escrever» is disabled.

### I5 — Changes on branches, review and merge · L

**Done 2026-12-14**, with these differences from the text below:
- Proposed ADRs go to the main branch at once (a proposal changes nothing, and the merge gate needs them ruled); only the work goes to the Change's branch.
- «Pedir alteração» is «Resolver com IA» again with the person's sentence (`feedback`), read from the branch; «Escrever» adds the round to the same branch. No separate revise route.
- The review lives in the task editor (Tarefas, Hoje already list tasks waiting for review); no separate *Alterações* page yet.
- `code-from-artefact` and `code-from-tests` (the studio, a person pressing Escrever after reading the diff) still write to the main branch: move them to Changes when the studio gets the review screen.
- PRs and CI status need the provider token; without it the Change is a branch merged with git on the server's clone.

- **Writing** (`lib/workspace-io.js`): `writeChange(dataDir, repository, task, files, message)` —
  - local working copy: `git worktree add <data>/changes/<taskId> -b yourlab/t-<taskId>` (one worktree
    per open Change, so concurrent Changes never share a checkout), write, commit, push the branch;
  - remote: `createBranch` + `writeFile(..., { branch })` + `createChangeRequest` (both exist).
  `writeFiles` (direct to main) stays only for artefact saves a person makes by hand and for
  `versions.md`/ADR rulings.
- **Merge** (`lib/git-local.js`, `lib/git-provider-client.js`): `mergeBranch` (local: merge into base,
  push, remove worktree and branch); `mergeChangeRequest` (GitHub `PUT /pulls/:n/merge`, GitLab
  `PUT /merge_requests/:iid/merge`); `ciStatus(ref)` (GitHub check-runs + combined status; GitLab pipelines).
- **Routes**: `GET work-items/:id/change` (Change + diff per file + checks + CI), `POST …/change/merge`
  (gate in §5.3, 403 for access keys), `POST …/change/revise` (sentence → resolve pack with the previous
  files and the sentence, same branch, `round + 1`), `POST …/change/reject` (close PR, delete branch,
  task → ready, reason noted).
- **Entry points**: «Escrever» becomes «Abrir alteração»; MCP `escrever_ficheiros` writes a Change (its
  description stops saying "ramo principal"); `concluir_tarefa` accepts `ramo` and opens a Change from a
  branch Claude Code pushed (`compare base...ramo`); without `ramo` it only notes, as today.
- **UI**: new `public/change-ui.js` — the review screen of §5.3, opened from the task, from Hoje and from
  a new *Alterações* entry under Trabalho (list: open, changes requested, merged this week).
- **Store**: `task.change` (§5.1); activity `change_opened | change_revised | change_merged | change_rejected`.
- **Tests**: `tests/change-flow.test.js` with a temporary git repo (bare origin + clone): open → revise →
  merge; reject; merge refused with a failing check; merge refused for an access key.
- **Done**: on a demo repo, a resolved task leaves `main` untouched until *Aprovar e juntar*.

### I6 — The readiness gate · S

**Done 2026-12-14.** ADRs gain an optional `topic` (estilo, comprar, dados, fronteiras, integracoes, seguranca, entrega) so the gate reads them exactly; `estilo` and `comprar` also accept an untagged ADR of kind structure/construction, `fronteiras` any accepted boundary rule. B9 (integrations) is advice, not required. The gate blocks code only: «Resolver com IA» on a task linked to code asks for a reason (a person's, never an access key's), recorded as an accepted decision `gateOverride`; «Escrever» and the MCP refuse code until then. Shown in the line card (Artefactos and Resumo) and sent to Claude in `ler_tarefa` (`notReadyToBuild`).

- `ArtefactLine.readiness(snapshot)` → B1–B12 (§2), each `{ id, label, ok, open: path }`; B5–B11 are
  satisfied by an accepted ADR of the matching `kind`/title or an approved diagram.
- Resumo shows *Pronto para construir* or the missing list. «Resolver com IA» on a code task with the gate
  open asks for an override sentence, recorded as a design decision on the task.
- **Tests**: `tests/artefact-line.test.js` (readiness on an empty and a complete snapshot).
- **Done**: a fresh project lists what is missing; after approving them the prompt disappears.

### I7 — Increments that close · M

**Done 2026-12-15.** Routes `GET|POST workspace/phases/close`. A task belongs to a phase by its links (phase file, the phase's requirement files) or a legacy `planPhaseId` «F<n>». Blockers: open tasks (and their open Changes), task decisions waiting, any proposed ADR, the accepted ADRs' rules broken, the phase file and its requirement files not approved. A person ticks each close criterion and each manual compliance line (the unfilled placeholder is skipped), writes the lesson and the measurement; the platform writes status, `## Lição`, `## Medição`, the phase's new version and the project version `fase-NN` in one commit. Access keys get 403.

- `phases/NN-*.md` gains `## Critérios de fecho`; on close the platform appends `## Lição` and `## Medição`
  (written by the person in the close dialog).
- `POST phases/:n/close`: checks tasks done, Changes merged or rejected, decisions ruled, main-branch
  checks green, the phase's artefacts approved, manual compliance lines ticked. Refuses with the list;
  when clear, writes `status: concluída` and a `fase-NN` row in `versions.md` (project version = the
  approved version of every artefact at that commit), one commit.
- **Tests**: close refused with an open decision; close writes both files.
- **Done**: closing a phase with an open Change is refused with the Change linked.

### I8 — Measurement · S

**Done 2026-12-15.** `lib/measures.js`, route `GET /measures`. Two new counters: `task.aiCostUsd` (summed by every AI call on the task) and `project.checkRefusals` (each check that refused a proposal or a write). Resumo shows one line («Como corre»); the phase close panel shows the phase's own numbers and «Usar na medição». Cost is shown only when some was recorded: Claude through the MCP is paid outside the platform.

Per project, from the store (no new storage): Changes opened / merged / rejected, rounds per merged
Change, decisions accepted vs rejected by kind, checks that failed most, AI cost per merged Change,
time from task ready to merge. Shown on Resumo as one line, and per phase in *Medição*. These numbers
are how the plan itself is judged (strategy guide principle 8). The delivery numbers of phase 4
(DORA) replace or extend these when that phase is done.

### I9 — Diagram review and AI budget · S

**Done 2026-12-15.** C4 review on Archify architecture diagrams as warnings (hidden legend, unnamed part, unlabelled arrow; on a diagram titled «Contentores», parts without a sublabel and arrows without a technology), in the file's findings and as the `c4` check on a change. Every pack call records seconds and tokens; `aiMonthlyCapUsd` per project (Definições do projecto) stops calls once the calendar month's spend reaches it (402, with the reason); Resumo shows «IA este mês: X $ de Y $». The cap covers the platform's own calls (packs); Claude through the MCP is paid outside it.

- `c4` check (§6) on save, as warnings in the studio.
- AI runs record time and tokens (cost exists); a monthly cap per project in settings; over the cap,
  AI buttons say so instead of calling.

### Order and why

I1 → I2 → I3 give the vocabulary (characteristics, ADRs, kinds). I4 makes it checkable and closes the
MCP hole at once (errors refuse writes). I5 is the largest and the core of "control": nothing on main
without a person. I6–I9 build on those. After I5 the platform's own repo should use it for its own
changes (dogfooding).

---

## 8. Risks and choices made here

| Risk | Choice |
|---|---|
| Running a client's tests on the platform server would run untrusted code | Tests run only in the client repo's CI; the platform reads the status. `yourlab.js init` will offer a CI workflow file once phase 4 defines it |
| Concurrent Changes on one local clone | One `git worktree` per open Change under the data dir; removed on merge or reject |
| GitLab and GitHub differ | Both already in `git-provider-client.js`; merge and CI status added for both, tested against GitHub first |
| ADR status edited by hand to self-approve | Status and `approved_by` only change through the rule route; a save that flips them is refused |
| Gate too strict for small fixes | Override with a sentence, recorded; never silent |
| Check numbers (8 files, 400 lines) are guesses | Per-project settings; revisit with I8 data |

## 9. The flow, end to end

```
Objetivos ─► Requisitos ─► Arquitectura ─► Decisões ─► Dados ─► Workflows ─► Fases ─► [gate] ─► Código
  each step:  AI drafts ─► person reviews ─► Aprovar (vN)
  each task:  AI (DeepInfra or Claude) ─► Change on a branch ─► checks + CI
              ─► review: ADRs proposed │ design decisions │ diff
              ─► Aprovar e juntar │ Pedir alteração (round n+1) │ Rejeitar
  each phase: Fechar fase ─► all merged, ruled, green, approved ─► project version + lesson + measures
```

## 10. Not decided here

- Fitness-function kinds beyond those in §6 — phase 2 (MOD) exit.
- Security baseline (B10) and the contents of the `secrets` check — phase 3 exit (ASVS L1).
- The CI workflow template, deploy and restore standard (B11) — phases 4–5.
- The agent contract (evals, budgets beyond I9) — phase 7; `agents` must be re-ingested first.
