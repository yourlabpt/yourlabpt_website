# Action map: what people and the platform do (for an MCP)

Read from the code on 2026-12-07, after commit `3bbd198`. It has two parts: a review of
how the AI-assisted build loop holds together, and a map of every action, by a person or by
the platform itself, with the MCP surface that should come out of it. The route tables at
the end are generated from the source (method, path, what the Log records, which screen
calls it). The screen column is a heuristic: it matches path segments in `public/*.js`.

`docs/platform-map.html` (8 Oct 2026) is the older, visual map. It came before Artefactos,
the prompt packs and the studio, so this file replaces it for anything about the build loop.

## 1. Review: connected, simple, understandable?

### The loop as it runs today

```mermaid
flowchart LR
  P([Person]) -->|"writes or taps + says"| A[Artefact in yourlab/ or openspec/]
  A -->|"Guardar: PUT workspace/file"| R[Review task with the diff]
  R -->|"app: impact pack"| I[What else is now in doubt]
  R -->|"app, if linked to code: code_from_artefact"| C[Code proposal]
  I -->|"Propor alteração"| D[Draft of the other artefact]
  D -->|"person reviews and saves"| A
  C -->|"person: Escrever"| G[(Repository: commit + push)]
  G -->|"app: sync_back"| S[Do the artefacts still say the same?]
  G -->|"app: drift"| A
```

The loop closes. One saved change leaves one review task. The AI runs that follow from it
are noted on that task. Each run proposes something, and nothing reaches code or another
artefact until a person writes it. The rules for each diagram type go into every prompt
that touches that diagram. The `%% code:` lines tie a diagram to folders, and drift flags an
artefact once its code has moved on.

### Fixed in this pass

| What | Where | Fix |
|---|---|---|
| A save made in the studio sent its impact and code proposals off as loose tasks, not as notes on the review task. Artefactos already did this right; the studio didn't. One change produced up to four tasks. | `public/artefact-studio.js` | The studio now passes the review task's id (`studio.savedTaskId`). I checked it in the demo: the review task gets an "IA · Analisar impacto" note and an "IA · Código a partir do artefacto" note. |
| The Log recorded `ai_stepListcreated`, a garbled name. | `lib/workspace-routes.js:571` | Renamed to `ai_steps_created`. |

### Still open, ordered by how much it confuses a person

1. **Two homes for diagrams.** `lib/diagrams.js` keeps its own diagram registry, with versions,
   approve, reject, rollback and render: 15 routes. It sits beside the `yourlab/diagrams/*.mmd`
   files that Artefactos and the studio edit. Its only screen is the old Linha de Entrega, and
   no one can open that page: `app.js:3052` redirects the tab to Resumo. Its code
   (`delivery-os-ui.js`, `diagrams-ui.js`) still loads and still re-renders out of sight from
   four places. Some routes from that era are still live, called from screens people can open:
   `decisions/promote` from Atas, `client-approvals` and `human-reviews/:id/resolve` from
   Tarefas. 33 routes are called only from the hidden screens, and 78 are called from no
   screen at all (heuristic; scripts and tests may still use some). **Decide before the MCP:**
   retire the old registry, or say which half is canonical.
2. **The project definition (intake) can't be reached.** The form renders only inside
   the hidden Linha de Entrega panel (`public/index.html:533`, mounted only from
   `delivery-os-ui.js:5082`). No screen a person can open links to it, yet the platform still
   counts each unanswered required question as a readiness gap for an Execução
   (`lib/orchestration-routes.js:43`). Personas read those answers.
3. **Two doors to the same data.** *Mais → Intenção* and *Artefactos → Intenção*.
   *Mais → Editor de requisitos* and *Artefactos → Requisitos*, kept in step by a push to
   `openspec/specs/` 1.5 s after every edit (`lib/workspace-io.js` `schedulePush`). They're
   correct, but a person has to learn two places, and an MCP would have to pick one.
4. **One tap-change leaves two tasks.** There is the review task, plus a completed
   "IA: Editar artefacto" task, because every AI call leaves a task (`lib/ai-runs.js`). That
   holds even when the person discards the proposal. The task is useful as a cost record; as
   a to-do it's noise. Option: once the change is saved, note the edit run on the review task.
5. **The Log is unreadable.** It prints the raw action name and its JSON
   (`public/app.js:3181`). The catalogue in §3 can supply a Portuguese label for each action.
6. **36 changing routes record nothing in the Log.** Among them: batch task edits, `assume-human`, task
   execution settings, stage approve/patch, snapshots and restore, diagram render/rollback,
   prompt-run apply, integrations sync. A step an agent takes must be traceable, so every
   route the MCP exposes has to log. The v1 set in §4 already does (`ai.outcome` records to the
   prompt registry).
7. **False drift.** Writes to `projects/data/` count as code changes in `projects`, so the
   check flags diagrams as stale after any data save. (This showed up today in
   `yourlab check`.)
8. **Sessions live only in memory** (`sessions` Map in `api.js`), so a restart logs
   everyone out. A browser can live with that. An MCP client can't.

## 2. What a person does, screen by screen

Roles: `super_admin` sees everything. `partner` edits the projects it is a member of. `client` sees
the stage dots, plain summaries and the documents. It never sees money, personas or live
HTML, and it can add questions and documents but never delete.

| Screen | What the person does | Routes | What the platform does next, by itself |
|---|---|---|---|
| **Hoje** (partner/admin) | Sees what waits on them across all projects | `GET /resume` | — |
| **Projetos** | Lists projects, creates one | `GET/POST /projects` | Logs `project_created` |
| **Resumo** | Reads the stage, starts/stops an Execução, answers a persona's question | `GET /:id/orchestration`, `POST …/orchestration/start·stop·answer` | Runs the persona chain: each result dispatches the next one, and the chain stops on a question, an empty budget or a repeated failure (`lib/orchestration-driver.js`) |
| **Artefactos** | Opens a file, edits it as text or in the studio, creates one from a template (picking the diagram type), presses Actualizar | `GET /:id/workspace`, `GET/PUT …/workspace/file`, `GET …/workspace/template`, `POST …/workspace/sync`, `POST …/workspace/initialize` | Checks every file against GUIDE.md and the diagram-type rules (findings). On save: writes to the working copy or commits on the default branch, re-reads, and creates a `waiting_review` task with the diff. On Actualizar: pulls `openspec/specs/` into the requirements and writes nothing back |
| **Artefactos → studio** | Taps a part of a diagram and says the change, then accepts or discards. Guardar. Then «Propor alteração» on each artefact the change put in doubt, and «Escrever» for the code | `POST …/packs/edit_artefact` (with `part`, `draft`), `PUT …/workspace/file`, `POST …/packs/impact`, `POST …/packs/code_from_artefact`, `POST …/repository/code-from-artefact`, `POST …/ai-runs/:runId/outcome` | Each AI call is recorded (`ai_run`) on the review task, or as its own task before any save. Writing code commits and tries to push (`code_written`), then runs `sync_back` |
| **Artefactos → AI steps** | Fills artefacts from the code, step by step | `POST …/ai-steps`, `POST …/ai-steps/run`, `GET/POST …/survey` | One task per step (`ai_steps_created`). Saving a step's proposal completes that task |
| **Artefactos → tests and code** | Tests from requirements, code from tests | `POST …/packs/tests_from_artefacts·code_from_tests`, `POST …/repository/tests·code` | `tests_written` / `code_written`, then `sync_back` |
| **Tarefas** | Creates, edits and moves tasks, comments, proposes and rules on decisions, splits a task, reviews an agent's output, takes over from an agent | `…/work-items*` (36 routes), `POST …/work-items/:id/split` | A ruled decision is frozen. Accepting one opens the next hop (`nextHop`). Agent runs post their progress to the task feed |
| **Intenção** | Iterates a mockup and gives a verdict | `…/mockups*` | `mockup_session_started`, `mockup_iterated` |
| **Editor de requisitos** | CRUD on requirements, the V-cycle hierarchy, renumbering | `…/requirements*` | Pushes the changed specs to `openspec/specs/` 1.5 s after the last edit (`requirements_pushed`) |
| **Decisões** | Reads what was decided since the last visit | `GET /:id/decisions-log` | — (the "seen" mark is kept in `localStorage`) |
| **Documentos** | Uploads, pastes text, downloads | `…/documents*` | `project_document_*` |
| **Perguntas** | Asks, answers and deletes clarification questions | `…/questions*` | `clarification_question_*` |
| **Gerar** | Configures and generates a commercial proposal or a technical package | `GET …/proposal-config`, `POST …/generate`, `GET/DELETE …/generated/*` | `proposal_bundle_generated` |
| **Atas** | Adds a meeting minute, classifies it, plans the propagation, promotes a decision | `…/meeting-minutes*`, `POST …/decisions/promote`, `POST …/import-requirement-changes` | `meeting_minutes_added`, `meeting_minute_classified`, `requirement_change_set_imported` |
| **Log** | Reads the activity, reverts an audited change | `GET …/activity`, `GET …/audit-log`, `POST …/audit-log/:id/revert` | `audit_reverted` |
| **Definições do projecto** | Links or creates the repository, sets the local path, adds members (the intake form is unreachable, §1.2) | `…/repository*`, `…/members*`, `…/intake` | `repository_*`, `project_member_*`, `intake_answered` |
| **Definições da plataforma** (super admin) | Git provider, LLM provider, Google sign-in, agent platform, users, prompt versions | `/git-provider/*`, `/llm-provider/*`, `/auth/google/settings`, `/agent-platform/settings`, `/users*`, `/prompt-packs/*` | Most of these record nothing |

## 3. What the platform does by itself

| Trigger | What happens | Writes | Logged as |
|---|---|---|---|
| Any AI call (pack, step, mockup) | One model call. The prompt is four blocks: method · cut of the project · the change · the contract | A task, or a note on the `taskId` given; a run in `data/prompt-registry.json` | `ai_run` |
| Person accepts or discards an AI answer | Counted against the prompt version, so a prompt improves on evidence | `prompt-registry.json` | — (registry only) |
| Artefact saved | Write → re-read → review task with the diff | Repository + project | `workspace_file_saved`, `work_item_created` |
| Actualizar / open Artefactos | Reads `yourlab/` and `openspec/`, checks the format, pulls the specs | Project snapshot | `workspace_synced` |
| Requirement edited in the old editor | Debounced push of the changed specs | Repository | `requirements_pushed` |
| Code written | Commit, then push (it warns if the push fails) | Repository | `code_written` / `tests_written` |
| Code newer than an artefact | Drift: «Artefactos mais antigos que o código» | — (computed on read) | — |
| Execução running | The persona chain dispatches, records each result and dispatches the next. It halts on a question, the budget or a repeated failure. It reruns stale personas up to `STALE_RERUN_LIMIT` | Tasks, decisions | `orchestration_*` |
| Runtime (agent connector) | Pairs, heartbeats, claims dispatches, syncs progress, posts results | Agent runs, tasks | `agent_*`, `dispatch*` (the connector routes themselves record nothing) |
| Meeting minute added | Classification and propagation prompts; the Reverse Engineer checks its impact against the latest commit | Tasks, decisions | `meeting_minute_*` |

The nine prompt packs (`lib/prompt-packs.js`), which the MCP's `ai.propose` would expose:

| Pack | Label | Reads | Returns |
|---|---|---|---|
| `edit_artefact` | Editar artefacto | The file (or the unsaved draft), the tapped part, the person's sentence | The file rewritten |
| `impact` | Analisar impacto | One line per project file, and the diff | The files now in doubt, and why |
| `code_from_artefact` | Código a partir do artefacto | A diagram or workflow, and up to 6 files from its linked folders | Code files to review |
| `sync_back` | Os artefactos ainda dizem o mesmo? | The project index and the code diffs | Artefacts that stopped being true |
| `artefact_from_code` | Artefacto a partir do código | The survey facts and the step's files | One artefact |
| `artefacts_from_code` | Requisitos a partir do código | Up to 6 files from one part of the code | Requirements |
| `tests_from_artefacts` | Testes a partir dos requisitos | One capability's requirements, the test tool, the existing tests | Tests |
| `code_from_tests` | Código a partir dos testes | The chosen tests and the code they import | Code |
| `split_task` | Dividir tarefa | One task | Smaller tasks |

## 4. The MCP: proposed shape

**Same rule as the platform, and as the Digitu MCP: read first, then propose, and a person
says yes.** The MCP is a thin layer over the HTTP API that already exists. It holds no
business logic, so it keeps the same roles (`super_admin`, `partner`; `client` read-only),
the same `previousSha` conflict check, and the same review tasks. Every call logs with
`details.via = 'mcp'`, so the Log shows who acted through Claude. Tool names follow
`area.verb`, as in the runtime's catalogue (`lib/agent-tools.js`).

### v1: the build loop, 13 tools

| Tool | Tier | Route | Why it is in v1 |
|---|---|---|---|
| `projects.list` | read | `GET /projects`, `GET /resume` | Where to work, and what waits |
| `artefacts.list` | read | `GET /:id/workspace` | Files, types, findings, and the diagram types with their purpose |
| `artefact.read` | read | `GET /:id/workspace/file` | The text, plus the `sha` needed to save |
| `tasks.list` / `task.read` | read | `GET …/work-items`, `GET …/work-items/:id` | The review queue |
| `decisions.read` | read | `GET /:id/decisions-log` | What changed and was ruled on |
| `drift.read` | read | `GET /:id/workspace/drift` | Artefacts older than their code |
| `repo.read` | read | `GET /:id/repository/file`, `GET /:id/workspace/code-map` | The code behind a diagram |
| `ai.propose` | propose | `POST /:id/packs/:packId` | One of the nine packs. Writes nothing except the run's note |
| `ai.outcome` | write (registry only) | `POST /:id/ai-runs/:runId/outcome` | Accepted or discarded: the prompt learns |
| `artefact.save` | write | `PUT /:id/workspace/file` (with `previousSha`) | Leaves a review task, so it never bypasses a person |
| `task.comment` | write | `POST …/work-items/:id/updates` | Notes on the review task |
| `decision.rule` | write | `POST …/work-items/:id/decisions/:updateId` | Only when the person says so in the chat. Frozen afterwards |

Resources: `GUIDE.md` (the format of every artefact) and the table of diagram types
(`diagramKinds.guideTable()`), so the client writes valid files on the first try.

### Held back from v1

Writing code to the repository (`repository/code`, `code-from-artefact`, `tests`) commits
and pushes. Add it once v1 has been used for real and an explicit confirmation step exists.
Execução start/stop/answer, mockups, intake, meetings, proposals and documents come later,
as they're needed. **Never in the MCP:** the admin tier (users, members, providers,
settings, prompt versions, deletes) and the runtime tier (the runtime has its own connector
token).

### Needed before building it

1. **A durable personal token.** Today's sessions live in memory. Store the token hashed in
   `platform.db`, scoped read, propose or write, and revocable from Conta.
2. **One answer to §1.1 (two diagram homes) and §1.3 (two doors).** The MCP exposes only
   `yourlab/` and `openspec/` files, never the old registry or the old editor.
3. **Where it runs.** A `/api/projects/mcp` route on the same server (Streamable HTTP), like
   Digitu's `…/mcp`. Each tool calls the existing route over loopback with the person's
   token. Record the choice as an ADR with USE-01 ("why not let the client call the HTTP
   API directly?" Because typed tools, scoped auth and discovery are what make it safe for
   an agent).

## 5. Every route

The tier says how the MCP treats the route: **read**, **propose** (AI or preview; writes
nothing but a note), **write** (changes project state), **admin** (accounts, providers,
deletes) and **runtime** (the agent runtime's own surface). "Recorded as" lists the
`activity` action(s) the handler writes. **nothing** marks a change the Log doesn't see.

281 routes · read 72 · write 128 · admin 39 · runtime 23 · propose 19 · 36 write routes record nothing in the Log

### Account and access (20)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| read | GET | `/config/gate-outcomes` | — | — | `lib/delivery-os-platform.js:769` |
| read | GET | `/version` | — | — | `api.js:1084` |
| read | GET | `/config` | — | app, delivery-os | `api.js:1100` |
| admin | POST | `/auth/login` | **nothing** | app | `api.js:1158` |
| admin | POST | `/auth/logout` | **nothing** | app | `api.js:1190` |
| read | GET | `/auth/me` | — | account, app | `api.js:1195` |
| write | PATCH | `/auth/me` | `own_account_updated` | account, app | `api.js:1205` |
| admin | POST | `/auth/google` | (name computed) | google-signin | `api.js:1241` |
| admin | GET | `/auth/google/settings` | — | google-signin | `api.js:1267` |
| admin | PUT | `/auth/google/settings` | **nothing** | google-signin | `api.js:1271` |
| admin | GET | `/users` | — | app | `api.js:1280` |
| admin | POST | `/users` | `user_created` | app | `api.js:1285` |
| admin | PATCH | `/users/:userId` | `user_updated` | app | `api.js:1334` |
| admin | POST | `/projects/:projectId/members` | `project_member_assigned` | app | `api.js:2040` |
| admin | DELETE | `/projects/:projectId/members/:userId` | `project_member_removed` | app | `api.js:2085` |
| write | POST | `/projects/:projectId/diagrams/:diagramId/versions` | **nothing** | — | `lib/diagrams.js:727` |
| read | GET | `/projects/:projectId/diagrams/:diagramId/versions/compare` | — | — | `lib/diagrams.js:745` |
| read | GET | `/config/delivery-os` | — | — | `lib/delivery-os.js:4239` |
| admin | POST | `/prompt-packs/:packId/versions` | **nothing** | prompt-packs | `lib/workspace-routes.js:759` |
| read | GET | `/projects/:projectId/work-items/stage-transitions/config` | — | delivery-os | `lib/work-items-routes.js:584` |

### Agents and runtime (37)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| runtime | GET | `/projects/:projectId/work-items/:workItemId/agent-context` | — | — | `lib/agent-runtime-routes.js:486` |
| runtime | GET | `/projects/:projectId/knowledge-references` | `agent_runtime_bundle_submitted`, `agent_runtime_output_submitted` | — | `lib/agent-runtime-routes.js:501` |
| runtime | POST | `/agent-runs/prepare` | **nothing** | delivery-os | `lib/agent-runtime-routes.js:1014` |
| runtime | GET | `/projects/:projectId/work-items/:workItemId/agent-connection/prepare` | `agent_run_dispatched` | — | `lib/agent-runtime-routes.js:1153` |
| runtime | POST | `/agent-runs` | **nothing** | delivery-os, work-items | `lib/agent-runtime-routes.js:1766` |
| runtime | GET | `/agent-runs/:runId/status` | — | delivery-os | `lib/agent-runtime-routes.js:1774` |
| runtime | POST | `/agent-runs/:runId/cancel` | (name computed) | delivery-os | `lib/agent-runtime-routes.js:2055` |
| runtime | POST | `/agent-runs/:runId/abandon` | `agent_run_force_unlocked` | — | `lib/agent-runtime-routes.js:2139` |
| runtime | POST | `/agent-runs/:runId/pause` | `agent_dispatch_pause_requested` | — | `lib/agent-runtime-routes.js:2234` |
| runtime | POST | `/agent-runs/:runId/finish-partial` | **nothing** | — | `lib/agent-runtime-routes.js:2282` |
| runtime | POST | `/agent-runs/:runId/resume` | **nothing** | delivery-os | `lib/agent-runtime-routes.js:2323` |
| runtime | POST | `/agent-runs/:runId/sync-now` | **nothing** | — | `lib/agent-runtime-routes.js:2407` |
| runtime | GET | `/agent-runs/:runId/events/stream` | — | work-items | `lib/agent-runtime-routes.js:2447` |
| admin | DELETE | `/agent-runs/:runId` | `agent_run_dismissed` | delivery-os, work-items | `lib/agent-runtime-routes.js:2487` |
| admin | GET | `/agent-platform/settings` | — | agents-admin, platform-settings | `lib/agent-runtime-routes.js:2545` |
| admin | PATCH | `/agent-platform/settings` | **nothing** | agents-admin, platform-settings | `lib/agent-runtime-routes.js:2561` |
| read | GET | `/agent-platform/personas` | — | agents-admin | `lib/agent-runtime-routes.js:2602` |
| runtime | GET | `/agent-runs/recent` | — | agents-admin | `lib/agent-runtime-routes.js:2627` |
| runtime | GET | `/agent-runs/health` | — | agents-admin, delivery-os, platform-settings, work-items | `lib/agent-runtime-routes.js:2661` |
| runtime | POST | `/agent-runs/:runId/retry` | `agent_dispatch_retry_queued` | delivery-os | `lib/agent-runtime-routes.js:2682` |
| runtime | POST | `/agent-connectors/pair` | **nothing** | — | `lib/agent-connector-routes.js:114` |
| runtime | POST | `/agent-connectors/heartbeat` | **nothing** | — | `lib/agent-connector-routes.js:140` |
| runtime | POST | `/agent-connectors/claim` | **nothing** | — | `lib/agent-connector-routes.js:158` |
| runtime | POST | `/agent-connectors/dispatches/:dispatchId/ack` | **nothing** | — | `lib/agent-connector-routes.js:190` |
| runtime | POST | `/agent-connectors/dispatches/:dispatchId/sync` | **nothing** | — | `lib/agent-connector-routes.js:207` |
| runtime | POST | `/agent-connectors/dispatches/:dispatchId/result` | **nothing** | — | `lib/agent-connector-routes.js:247` |
| write | POST | `/projects/:projectId/agent-jobs` | **nothing** | delivery-os | `lib/delivery-os.js:4958` |
| write | POST | `/projects/:projectId/agent-jobs/:jobId/chunks/:index` | **nothing** | delivery-os | `lib/delivery-os.js:5009` |
| write | POST | `/projects/:projectId/agent-jobs/:jobId/refresh-reconcile` | **nothing** | delivery-os | `lib/delivery-os.js:5066` |
| write | POST | `/projects/:projectId/agent-jobs/:jobId/reconcile` | **nothing** | delivery-os | `lib/delivery-os.js:5099` |
| read | GET | `/projects/:projectId/work-items/agent-requests` | — | work-items | `lib/work-items-routes.js:574` |
| read | GET | `/projects/:projectId/work-items/agent-requests/:requestId` | — | work-items | `lib/work-items-routes.js:639` |
| propose | POST | `/projects/:projectId/work-items/agent-requests/plan` | `agent_request_planned` | work-items | `lib/work-items-routes.js:654` |
| write | POST | `/projects/:projectId/work-items/agent-requests/:requestId/approve` | `agent_request_approved` | work-items | `lib/work-items-routes.js:669` |
| write | POST | `/projects/:projectId/work-items/agent-requests/:requestId/revision` | **nothing** | work-items | `lib/work-items-routes.js:683` |
| propose | PATCH | `/projects/:projectId/work-items/agent-requests/:requestId/plan` | **nothing** | work-items | `lib/work-items-routes.js:696` |
| runtime | GET | `/projects/:projectId/work-items/:workItemId/execution-package` | — | work-items | `lib/work-items-routes.js:954` |

### Execução (orchestration) (4)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| read | GET | `/:projectId/orchestration` | — | client-portal, project-home | `lib/orchestration-routes.js:158` |
| write | POST | `/:projectId/orchestration/start` | `orchestration_started` | client-portal | `lib/orchestration-routes.js:171` |
| write | POST | `/:projectId/orchestration/answer` | (name computed) | client-portal | `lib/orchestration-routes.js:207` |
| write | POST | `/:projectId/orchestration/stop` | `orchestration_stopped` | client-portal | `lib/orchestration-routes.js:235` |

### Artefacts, workspace and AI packs (18)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| read | GET | `/:projectId/workspace` | — | workspace | `lib/workspace-routes.js:172` |
| write | POST | `/:projectId/workspace/sync` | `workspace_synced` | workspace | `lib/workspace-routes.js:184` |
| read | GET | `/:projectId/workspace/file` | — | workspace | `lib/workspace-routes.js:199` |
| propose | POST | `/:projectId/workspace/spec-edit` | **nothing** | workspace | `lib/workspace-routes.js:223` |
| propose | POST | `/:projectId/workspace/preview` | **nothing** | workspace | `lib/workspace-routes.js:258` |
| read | GET | `/:projectId/workspace/template` | — | workspace | `lib/workspace-routes.js:267` |
| write | PUT | `/:projectId/workspace/file` | `workspace_file_saved`, `work_item_created` | workspace | `lib/workspace-routes.js:283` |
| propose | POST | `/:projectId/packs/:packId` | `ai_run` | — | `lib/workspace-routes.js:367` |
| write | POST | `/:projectId/ai-steps` | `ai_steps_created` | workspace | `lib/workspace-routes.js:539` |
| propose | POST | `/:projectId/ai-steps/run` | `ai_run` | workspace | `lib/workspace-routes.js:581` |
| read | GET | `/:projectId/workspace/code-map` | — | — | `lib/workspace-routes.js:636` |
| read | GET | `/:projectId/workspace/drift` | — | workspace | `lib/workspace-routes.js:658` |
| read | GET | `/prompt-packs` | — | prompt-packs | `lib/workspace-routes.js:749` |
| admin | POST | `/prompt-packs/:packId/activate` | **nothing** | prompt-packs | `lib/workspace-routes.js:769` |
| write | POST | `/:projectId/ai-runs/:runId/outcome` | (prompt registry) | workspace | `lib/workspace-routes.js:780` |
| write | POST | `/:projectId/workspace/initialize` | `workspace_initialized` | workspace | `lib/workspace-routes.js:831` |
| read | GET | `/:projectId/workspace/mockup-link` | — | workspace | `lib/workspace-routes.js:860` |
| read | GET | `/:projectId/workspace/mockup/:ticket/:file` | — | — | `lib/workspace-routes.js:873` |

### Code and repository (24)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| read | GET | `/:projectId/openspec` | — | — | `lib/openspec-routes.js:50` |
| write | POST | `/:projectId/openspec/initialize` | `openspec_initialized` | — | `lib/openspec-routes.js:63` |
| write | POST | `/:projectId/openspec/push` | `openspec_pushed` | — | `lib/openspec-routes.js:88` |
| write | POST | `/:projectId/openspec/pull` | `openspec_pulled` | — | `lib/openspec-routes.js:114` |
| write | POST | `/:projectId/openspec/changes` | `openspec_change_proposed` | — | `lib/openspec-routes.js:178` |
| read | GET | `/:projectId/openspec/preview` | — | — | `lib/openspec-routes.js:215` |
| admin | GET | `/git-provider/settings` | — | platform-settings | `lib/git-routes.js:37` |
| admin | PATCH | `/git-provider/settings` | **nothing** | platform-settings | `lib/git-routes.js:46` |
| admin | POST | `/git-provider/verify` | **nothing** | platform-settings | `lib/git-routes.js:63` |
| admin | GET | `/git-provider/oauth/start` | — | platform-settings | `lib/git-routes.js:82` |
| admin | GET | `/git-provider/oauth/callback` | — | — | `lib/git-routes.js:101` |
| admin | POST | `/git-provider/disconnect` | **nothing** | platform-settings | `lib/git-routes.js:147` |
| admin | GET | `/git-provider/repositories` | — | project-repository | `lib/git-routes.js:163` |
| read | GET | `/:projectId/repository` | — | project-repository | `lib/git-routes.js:173` |
| admin | POST | `/:projectId/repository/link` | `repository_linked` | project-repository | `lib/git-routes.js:202` |
| admin | POST | `/:projectId/repository/create` | `repository_created` | project-repository | `lib/git-routes.js:237` |
| write | PATCH | `/:projectId/repository` | `repository_local_path_set` | project-repository | `lib/git-routes.js:277` |
| admin | DELETE | `/:projectId/repository` | `repository_unlinked` | project-repository | `lib/git-routes.js:303` |
| read | GET | `/:projectId/survey` | — | client-portal, workspace | `lib/survey-routes.js:26` |
| propose | POST | `/:projectId/survey` | `repository_surveyed` | client-portal, workspace | `lib/survey-routes.js:37` |
| write | POST | `/:projectId/repository/tests` | `tests_written` | workspace | `lib/workspace-routes.js:467` |
| write | POST | `/:projectId/repository/code` | `code_written` | workspace | `lib/workspace-routes.js:504` |
| read | GET | `/:projectId/repository/file` | — | artefact-studio | `lib/workspace-routes.js:677` |
| write | POST | `/:projectId/repository/code-from-artefact` | `code_written` | artefact-studio | `lib/workspace-routes.js:696` |

### Requirements (26)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| read | GET | `/projects/:projectId/requirements` | — | app | `api.js:1603` |
| write | POST | `/projects/:projectId/phases/sync-requirements` | `requirements_phases_synced` | — | `api.js:1772` |
| read | GET | `/projects/:projectId/trace-map` | — | delivery-os | `api.js:1805` |
| write | POST | `/projects/:projectId/trace-links` | `project_trace_link_upserted` | delivery-os | `api.js:1923` |
| propose | POST | `/projects/:projectId/impact-report` | `project_impact_report_generated` | delivery-os | `api.js:1980` |
| propose | POST | `/projects/:projectId/build-prompt` | `ai_prompt_generated` | app | `api.js:2804` |
| write | POST | `/projects/:projectId/import-ai` | `ai_requirements_imported` | app | `api.js:2837` |
| write | POST | `/projects/:projectId/import-requirement-changes` | `requirement_change_set_imported` | app, minutes | `api.js:2877` |
| write | POST | `/projects/:projectId/requirements` | `requirement_created` | app | `api.js:2918` |
| write | PATCH | `/projects/:projectId/requirements/batch` | `requirements_batch_updated` | — | `api.js:2968` |
| write | PATCH | `/projects/:projectId/requirements/:requirementId` | `requirement_updated` | app | `api.js:3017` |
| read | GET | `/projects/:projectId/requirements/hierarchy` | — | delivery-os | `api.js:3085` |
| admin | POST | `/projects/:projectId/requirements/hierarchy/repair` | `requirement_hierarchy_repaired` | — | `api.js:3126` |
| admin | POST | `/projects/:projectId/requirements/hierarchy/repair/revert` | `requirement_hierarchy_repair_reverted` | — | `api.js:3157` |
| admin | POST | `/projects/:projectId/requirements/hierarchy/drop` | `requirement_hierarchy_dropped` | — | `api.js:3193` |
| write | POST | `/projects/:projectId/requirements/hierarchy/create` | `requirement_hierarchy_created` | — | `api.js:3234` |
| write | POST | `/projects/:projectId/requirements/:requirementId/renumber` | `requirement_renumbered` | — | `api.js:3273` |
| write | POST | `/projects/:projectId/requirements/:requirementId/hierarchy/unlink` | `requirement_hierarchy_unlinked` | — | `api.js:3308` |
| write | PATCH | `/projects/:projectId/requirements/:requirementId/hierarchy` | `requirement_hierarchy_moved` | delivery-os | `api.js:3345` |
| admin | DELETE | `/projects/:projectId/requirements/:requirementId` | `requirement_deleted` | app | `api.js:3394` |
| admin | DELETE | `/projects/:projectId/requirements` | `requirements_cleared` | app | `api.js:3450` |
| write | POST | `/projects/:projectId/roadmap/sync-from-phases` | `roadmap_synced_from_phases` | delivery-os | `api.js:3661` |
| write | PATCH | `/projects/:projectId/roadmap/phases/:phaseId` | `roadmap_phase_updated` | delivery-os | `api.js:3694` |
| write | POST | `/projects/:projectId/diagrams/:diagramId/link-requirements` | `diagram_requirements_linked` | — | `lib/diagrams.js:600` |
| write | POST | `/projects/:projectId/trace-links/sync` | **nothing** | delivery-os | `lib/delivery-os.js:4617` |
| read | GET | `/projects/:projectId/impact-reports/:reportId/markdown` | — | delivery-os | `lib/delivery-os.js:5224` |

### Tasks, decisions and questions (36)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| write | POST | `/projects/:projectId/questions` | `clarification_question_created` | app | `api.js:3501` |
| write | PATCH | `/projects/:projectId/questions/:questionId` | `clarification_question_updated` | app | `api.js:3555` |
| admin | DELETE | `/projects/:projectId/questions/:questionId` | `clarification_question_deleted` | app | `api.js:3606` |
| read | GET | `/:projectId/decisions-log` | — | decisions | `lib/epic-routes.js:124` |
| write | POST | `/projects/:projectId/work-items/:workItemId/split` | `work_item_split` | workspace | `lib/workspace-routes.js:789` |
| read | GET | `/projects/:projectId/work-items/meta` | — | work-items | `lib/work-items-routes.js:436` |
| read | GET | `/projects/:projectId/work-items` | — | client-portal, delivery-os | `lib/work-items-routes.js:458` |
| read | GET | `/projects/:projectId/work-items/relevant` | — | app, delivery-os | `lib/work-items-routes.js:482` |
| read | GET | `/projects/:projectId/work-items/suggestions` | — | work-items | `lib/work-items-routes.js:493` |
| propose | POST | `/projects/:projectId/work-items/suggestions/evaluate` | `task_suggestions_evaluated` | — | `lib/work-items-routes.js:499` |
| write | POST | `/projects/:projectId/work-items/suggestions/:suggestionId/prepare` | **nothing** | work-items | `lib/work-items-routes.js:517` |
| write | POST | `/projects/:projectId/work-items/suggestions/:suggestionId/dismiss` | **nothing** | work-items | `lib/work-items-routes.js:522` |
| write | PATCH | `/projects/:projectId/work-items/batch` | **nothing** | work-items | `lib/work-items-routes.js:535` |
| write | PATCH | `/projects/:projectId/work-items/automations` | **nothing** | — | `lib/work-items-routes.js:555` |
| write | POST | `/projects/:projectId/work-items/notifications/:notificationId/read` | **nothing** | work-items | `lib/work-items-routes.js:561` |
| propose | POST | `/projects/:projectId/work-items/stage-transitions/preview` | **nothing** | delivery-os | `lib/work-items-routes.js:590` |
| write | POST | `/projects/:projectId/work-items/stage-transitions/requests` | `stage_transition_request_created` | delivery-os | `lib/work-items-routes.js:597` |
| write | POST | `/projects/:projectId/work-items/idea-augment/requests` | `idea_augment_request_created` | delivery-os | `lib/work-items-routes.js:611` |
| read | GET | `/projects/:projectId/work-items/:workItemId` | — | client-portal, delivery-os | `lib/work-items-routes.js:731` |
| write | POST | `/projects/:projectId/work-items` | `work_item_created` | client-portal, delivery-os | `lib/work-items-routes.js:836` |
| write | PATCH | `/projects/:projectId/work-items/:workItemId` | `work_item_updated` | client-portal, delivery-os | `lib/work-items-routes.js:892` |
| propose | POST | `/projects/:projectId/work-items/:workItemId/manual-output/bundle/preview` | **nothing** | work-items | `lib/work-items-routes.js:977` |
| write | POST | `/projects/:projectId/work-items/:workItemId/manual-output/bundle` | `work_item_bundle_submitted` | work-items | `lib/work-items-routes.js:986` |
| write | POST | `/projects/:projectId/work-items/:workItemId/review-bundle` | `work_item_bundle_review_*` | work-items | `lib/work-items-routes.js:1010` |
| write | POST | `/projects/:projectId/work-items/:workItemId/execution-settings` | **nothing** | work-items | `lib/work-items-routes.js:1059` |
| propose | POST | `/projects/:projectId/work-items/:workItemId/manual-output/preview` | **nothing** | work-items | `lib/work-items-routes.js:1101` |
| write | POST | `/projects/:projectId/work-items/:workItemId/manual-output` | `work_item_manual_output_submitted` | work-items | `lib/work-items-routes.js:1114` |
| write | POST | `/projects/:projectId/work-items/:workItemId/review` | `work_item_review_*` | delivery-os, work-items | `lib/work-items-routes.js:1156` |
| write | POST | `/projects/:projectId/work-items/:workItemId/assume-human` | **nothing** | work-items | `lib/work-items-routes.js:1291` |
| admin | DELETE | `/projects/:projectId/work-items/:workItemId` | `work_item_deleted` | client-portal, delivery-os | `lib/work-items-routes.js:1309` |
| write | POST | `/projects/:projectId/work-item-tombstones/:tombstoneId/restore` | `work_item_tombstone_restored` | — | `lib/work-items-routes.js:1354` |
| write | POST | `/projects/:projectId/work-items/:workItemId/updates` | `work_item_update_posted` | — | `lib/work-items-routes.js:1376` |
| write | POST | `/projects/:projectId/work-items/:workItemId/decisions` | `work_item_decision_proposed` | — | `lib/work-items-routes.js:1431` |
| write | POST | `/projects/:projectId/work-items/:workItemId/decisions/:updateId` | (name computed) | — | `lib/work-items-routes.js:1477` |
| write | PATCH | `/projects/:projectId/work-items/:workItemId/updates/:updateId` | `work_item_update_edited` | — | `lib/work-items-routes.js:1515` |
| write | POST | `/projects/:projectId/work-items/sync-from-plan` | `work_items_synced_from_plan` | — | `lib/work-items-routes.js:1565` |

### Intenção, vision, epics, mockups, intake (25)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| write | POST | `/:projectId/engineering/feature` | (name computed) | app | `lib/engineering-state-routes.js:47` |
| read | GET | `/:projectId/engineering/entities` | — | — | `lib/engineering-state-routes.js:69` |
| read | GET | `/:projectId/engineering/graph` | — | engineering-state | `lib/engineering-state-routes.js:88` |
| read | GET | `/:projectId/engineering/change-sets` | — | engineering-state | `lib/engineering-state-routes.js:99` |
| write | POST | `/:projectId/engineering/external-references` | `engineering_external_reference_added` | — | `lib/engineering-state-routes.js:104` |
| admin | DELETE | `/:projectId/engineering/external-references/:referenceId` | `engineering_external_reference_removed` | — | `lib/engineering-state-routes.js:144` |
| write | POST | `/:projectId/engineering/change-sets` | `engineering_change_set_proposed` | engineering-state | `lib/engineering-state-routes.js:179` |
| write | POST | `/:projectId/engineering/change-sets/:changeSetId/review` | `engineering_change_set_reviewed` | engineering-state | `lib/engineering-state-routes.js:220` |
| write | POST | `/:projectId/engineering/change-sets/:changeSetId/apply` | `engineering_change_set_applied` | engineering-state | `lib/engineering-state-routes.js:269` |
| read | GET | `/:projectId/engineering/impact` | — | — | `lib/engineering-state-routes.js:320` |
| read | GET | `/:projectId/engineering/diagnostics` | — | engineering-state | `lib/engineering-state-routes.js:331` |
| propose | POST | `/projects/:projectId/idea-guidance` | **nothing** | — | `api.js:1765` |
| read | GET | `/:projectId/epics` | — | plano | `lib/epic-routes.js:61` |
| write | PATCH | `/:projectId/vision` | `vision_updated` | plano | `lib/epic-routes.js:82` |
| write | POST | `/:projectId/epics` | `epic_created` | plano | `lib/epic-routes.js:133` |
| write | PATCH | `/:projectId/epics/:epicId` | `epic_updated` | plano | `lib/epic-routes.js:160` |
| write | POST | `/:projectId/epics/:epicId/features` | `epic_feature_attached` | — | `lib/epic-routes.js:188` |
| read | GET | `/:projectId/mockups` | — | camada0 | `lib/mockup-routes.js:104` |
| write | POST | `/:projectId/mockups` | `mockup_session_started` | camada0 | `lib/mockup-routes.js:109` |
| propose | POST | `/:projectId/mockups/:sessionId/iterate` | `mockup_iterated`, `ai_run` | camada0 | `lib/mockup-routes.js:145` |
| write | POST | `/:projectId/mockups/:sessionId/verdict` | `mockup_*`, `workspace_file_saved` | camada0 | `lib/mockup-routes.js:222` |
| write | POST | `/:projectId/mockups/:sessionId/:iterationId/ticket` | **nothing** | camada0 | `lib/mockup-routes.js:280` |
| read | GET | `/:projectId/mockups/:sessionId/:iterationId/render` | — | — | `lib/mockup-routes.js:298` |
| read | GET | `/:projectId/intake` | — | intake | `lib/intake-routes.js:14` |
| write | PATCH | `/:projectId/intake` | `intake_answered` | intake | `lib/intake-routes.js:29` |

### Meetings, documents, proposals (27)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| write | POST | `/projects/:projectId/artifacts` | (name computed) | delivery-os, documents | `api.js:1860` |
| write | POST | `/projects/:projectId/source-text` | `project_source_text_updated` | app | `api.js:2115` |
| write | POST | `/projects/:projectId/meeting-minutes` | `meeting_minutes_added` | app, minutes | `api.js:2145` |
| propose | POST | `/projects/:projectId/meeting-minutes/propagation-plan` | **nothing** | minutes | `api.js:2193` |
| propose | POST | `/projects/:projectId/meeting-minutes/propagation-prompt` | `meeting_minute_propagation_prompt` | — | `api.js:2215` |
| propose | POST | `/projects/:projectId/meeting-minutes/:minuteId/classify-prompt` | **nothing** | minutes | `api.js:2275` |
| write | POST | `/projects/:projectId/meeting-minutes/:minuteId/classify` | `meeting_minute_classified` | minutes | `api.js:2292` |
| write | POST | `/projects/:projectId/implementation` | `implementation_updated` | delivery-os | `api.js:2333` |
| propose | POST | `/projects/:projectId/build-minutes-prompt` | `minutes_prompt_generated` | app, minutes | `api.js:2396` |
| write | POST | `/projects/:projectId/documents/upload` | `project_document_uploaded` | app | `api.js:2468` |
| read | GET | `/projects/:projectId/documents` | — | — | `api.js:2542` |
| read | GET | `/projects/:projectId/documents/:documentId` | — | — | `api.js:2557` |
| read | GET | `/projects/:projectId/documents/:documentId/download` | — | — | `api.js:2587` |
| write | POST | `/projects/:projectId/documents/text` | `project_document_created` | — | `api.js:2611` |
| write | PATCH | `/projects/:projectId/documents/:documentId` | `project_document_updated` | — | `api.js:2654` |
| read | GET | `/projects/:projectId/prompt-runs/:runId` | — | delivery-os | `api.js:2693` |
| write | PATCH | `/projects/:projectId/prompt-runs/:runId` | `prompt_run_updated` | delivery-os | `api.js:2730` |
| write | PATCH | `/projects/:projectId/information-entries/:entryId` | `information_entry_updated` | — | `api.js:2769` |
| read | GET | `/projects/:projectId/proposal-config` | — | proposal-configurator | `api.js:3740` |
| read | GET | `/projects/:projectId/generated/:genId/:format` | — | — | `api.js:3748` |
| admin | DELETE | `/projects/:projectId/generated/:genId` | `proposal_bundle_deleted` | — | `api.js:3795` |
| write | POST | `/projects/:projectId/generate` | `proposal_bundle_generated` | app, proposal-configurator | `api.js:3856` |
| write | POST | `/projects/:projectId/diagrams/generate` | **nothing** | — | `lib/diagrams.js:774` |
| write | PATCH | `/projects/:projectId/meeting-minutes/:minuteId` | `meeting_minutes_moved` | app, minutes | `lib/delivery-os.js:4687` |
| write | POST | `/projects/:projectId/prompt-runs` | **nothing** | delivery-os | `lib/delivery-os.js:4717` |
| write | POST | `/projects/:projectId/prompt-runs/:runId/apply` | **nothing** | delivery-os | `lib/delivery-os.js:4859` |
| write | POST | `/projects/:projectId/prompt-runs/:runId/alternative` | **nothing** | delivery-os | `lib/delivery-os.js:4925` |

### Projects and overview (64)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| read | GET | `/projects/:projectId/decisions` | — | — | `lib/delivery-os-platform.js:448` |
| write | POST | `/projects/:projectId/decisions` | (name computed) | — | `lib/delivery-os-platform.js:453` |
| write | PATCH | `/projects/:projectId/decisions/:decisionId` | **nothing** | — | `lib/delivery-os-platform.js:472` |
| admin | DELETE | `/projects/:projectId/decisions/:decisionId` | **nothing** | — | `lib/delivery-os-platform.js:504` |
| write | POST | `/projects/:projectId/decisions/promote` | (name computed) | minutes | `lib/delivery-os-platform.js:519` |
| read | GET | `/projects/:projectId/since-last-visit` | — | — | `lib/delivery-os-platform.js:536` |
| write | POST | `/projects/:projectId/record-visit` | **nothing** | — | `lib/delivery-os-platform.js:541` |
| read | GET | `/projects/:projectId/flow-health` | — | delivery-os-platform | `lib/delivery-os-platform.js:556` |
| write | POST | `/projects/:projectId/gate-check` | **nothing** | delivery-os-platform | `lib/delivery-os-platform.js:560` |
| read | GET | `/projects/:projectId/change-requests` | — | delivery-os-platform | `lib/delivery-os-platform.js:589` |
| write | POST | `/projects/:projectId/change-requests` | (name computed) | delivery-os-platform | `lib/delivery-os-platform.js:593` |
| write | PATCH | `/projects/:projectId/change-requests/:crId` | **nothing** | delivery-os-platform | `lib/delivery-os-platform.js:613` |
| read | GET | `/projects/:projectId/client-portal` | — | client-portal | `lib/delivery-os-platform.js:643` |
| write | PATCH | `/projects/:projectId/stages/:stageId/summary` | (name computed) | — | `lib/delivery-os-platform.js:650` |
| write | POST | `/projects/:projectId/client-approvals` | (name computed) | work-items | `lib/delivery-os-platform.js:674` |
| read | GET | `/projects/:projectId/integrations` | — | — | `lib/delivery-os-platform.js:723` |
| write | POST | `/projects/:projectId/integrations/mappings` | **nothing** | — | `lib/delivery-os-platform.js:731` |
| write | POST | `/projects/:projectId/integrations/sync` | **nothing** | delivery-os-platform | `lib/delivery-os-platform.js:749` |
| read | GET | `/projects` | — | app | `api.js:1069` |
| read | GET | `/projects/:projectId/tasks` | — | — | `api.js:1080` |
| read | GET | `/projects/:projectId/tasks/:taskId` | — | — | `api.js:1081` |
| read | GET | `/projects/:projectId/tasks/requests/:requestId/plan` | — | — | `api.js:1082` |
| read | GET | `/projects` | — | app | `api.js:1418` |
| read | GET | `/resume` | — | delivery-os, resume | `api.js:1430` |
| write | POST | `/projects` | `project_created` | app | `api.js:1448` |
| read | GET | `/projects/:projectId` | — | app | `api.js:1543` |
| write | PATCH | `/projects/:projectId` | `project_updated` | app | `api.js:1653` |
| read | GET | `/projects/:projectId/activity` | — | app | `api.js:3640` |
| read | GET | `/diagrams/registry` | — | diagrams | `lib/diagrams.js:544` |
| read | GET | `/projects/:projectId/diagrams` | — | diagrams | `lib/diagrams.js:552` |
| write | POST | `/projects/:projectId/diagrams` | `diagram_created` | diagrams | `lib/diagrams.js:564` |
| read | GET | `/projects/:projectId/diagrams/:diagramId` | — | diagrams | `lib/diagrams.js:589` |
| write | PATCH | `/projects/:projectId/diagrams/:diagramId` | `diagram_updated` | diagrams | `lib/diagrams.js:632` |
| write | POST | `/projects/:projectId/diagrams/:diagramId/validate` | **nothing** | — | `lib/diagrams.js:662` |
| write | POST | `/projects/:projectId/diagrams/:diagramId/render` | **nothing** | — | `lib/diagrams.js:681` |
| write | POST | `/projects/:projectId/diagrams/:diagramId/approve` | `diagram_approved` | — | `lib/diagrams.js:693` |
| write | POST | `/projects/:projectId/diagrams/:diagramId/reject` | `diagram_rejected` | — | `lib/diagrams.js:710` |
| write | POST | `/projects/:projectId/diagrams/:diagramId/rollback` | **nothing** | — | `lib/diagrams.js:759` |
| write | POST | `/projects/:projectId/diagrams/jobs/:jobId/import` | `diagram_ai_imported` | — | `lib/diagrams.js:815` |
| admin | GET | `/llm-provider/settings` | — | platform-settings | `lib/llm-provider-routes.js:10` |
| admin | PATCH | `/llm-provider/settings/:providerId` | **nothing** | platform-settings | `lib/llm-provider-routes.js:19` |
| admin | POST | `/llm-provider/settings/:providerId/verify` | **nothing** | platform-settings | `lib/llm-provider-routes.js:37` |
| admin | POST | `/llm-provider/settings/:providerId/disconnect` | **nothing** | platform-settings | `lib/llm-provider-routes.js:56` |
| write | POST | `/markdown/render` | **nothing** | delivery-os, documents | `lib/delivery-os.js:4228` |
| read | GET | `/projects/:projectId/capabilities` | — | — | `lib/delivery-os.js:4255` |
| write | POST | `/projects/:projectId/capabilities` | `capabilities_updated` | — | `lib/delivery-os.js:4263` |
| write | POST | `/projects/:projectId/add-information` | `information_added` | delivery-os | `lib/delivery-os.js:4283` |
| read | GET | `/projects/:projectId/human-reviews` | — | — | `lib/delivery-os.js:4339` |
| write | POST | `/projects/:projectId/human-reviews/:reviewId/enrich` | **nothing** | delivery-os | `lib/delivery-os.js:4344` |
| write | POST | `/projects/:projectId/human-reviews/:reviewId/resolve` | `human_review_approved` | delivery-os, work-items | `lib/delivery-os.js:4371` |
| write | POST | `/projects/:projectId/stages/:stageId/approve` | **nothing** | — | `lib/delivery-os.js:4531` |
| write | PATCH | `/projects/:projectId/stages/:stageId` | **nothing** | — | `lib/delivery-os.js:4560` |
| write | POST | `/projects/:projectId/snapshots` | **nothing** | — | `lib/delivery-os.js:4577` |
| write | POST | `/projects/:projectId/snapshots/:snapshotId/restore` | **nothing** | delivery-os | `lib/delivery-os.js:4597` |
| write | POST | `/projects/:projectId/relink-phases` | `phase_links_reapplied` | delivery-os | `lib/delivery-os.js:4637` |
| read | GET | `/projects/:projectId/onion/:nodeType/:nodeId` | — | — | `lib/delivery-os.js:5206` |
| write | POST | `/projects/:projectId/execution-plans` | **nothing** | delivery-os, minutes | `lib/delivery-os.js:5235` |
| read | GET | `/projects/:projectId/execution-plans/:planId/prompt-pack` | — | delivery-os | `lib/delivery-os.js:5300` |
| read | GET | `/projects/:projectId/execution-plans/:planId` | — | delivery-os, minutes | `lib/delivery-os.js:5320` |
| write | POST | `/projects/:projectId/execution-plans/:planId/tasks/:taskId/prompt-run` | **nothing** | — | `lib/delivery-os.js:5327` |
| write | POST | `/projects/:projectId/execution-plans/:planId/tasks/:taskId/submit` | `execution_task_submitted` | — | `lib/delivery-os.js:5395` |
| write | POST | `/projects/:projectId/execution-plans/:planId/tasks/:taskId/revert` | `execution_task_reverted` | — | `lib/delivery-os.js:5561` |
| read | GET | `/projects/:projectId/audit-log` | — | — | `lib/project-audit.js:156` |
| write | POST | `/projects/:projectId/audit-log/:auditId/revert` | `audit_reverted` | app | `lib/project-audit.js:161` |
