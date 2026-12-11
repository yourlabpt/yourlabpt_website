# Action map: what people and the platform do (for an MCP)

Read from the code on 2026-12-07 (route tables regenerated after the old diagram registry was removed). It has two parts: a review of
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

1. **Two homes for diagrams: resolved.** The old registry's screen (`diagrams-ui.js`),
   its 15 routes, and the two modules only they used (`diagram-context.js`,
   `diagram-renderer.js`) are gone. The `diagramArtifacts` field stays: approved mockups are
   recorded there, and the persona chain fingerprints it. When a project's `yourlab/` folder
   is created, its Mermaid diagrams move in as `yourlab/diagrams/*.mmd`, like phases and
   requirements already do (City Pass has 12; one PlantUML diagram stays in the data). The
   rest of the Linha de Entrega page was retired the next day (item 3). Since 2026-12-09 a
   new diagram is Archify's (`yourlab/diagrams/*.json`, drawn by `vendor/archify`); each
   `.mmd` offers «Converter para Archify». The conversion is by rule, no AI
   (`public/archify-mermaid.js`: flowchart, C4, sequence, state, ER); a type that cannot hold
   the diagram falls back to architecture (`lib/archify.js fromMermaid`). Editing a `.mmd`
   converts it first, and an Archify diagram is edited in a form — parts, links, lanes,
   stages — beside Archify's drawing (`public/archify-editor.js`); the JSON stays one click
   away. The `archify_from_mermaid` AI pack remains for the MCP but the page no longer uses it.
   Diagrams sit in layers (C4 zoom: contexto › contentores › componentes e processos › código
   e dados, `ArchifyDiagram.layerOf`); a strip above each one goes ↑/↓, a part «abre em»
   another diagram (Archify `drilldowns`, double click in the drawing) and a diagram names
   the one above (`meta.parentHref`). Unsaved changes — the AI's or a person's — are drawn as
   Archify's change review (+ ~ −, the rest subdued; `ArchifyDiagram.review`) with the same
   list in words and the AI's decisions; marks never reach the file. «Apresentar» on a
   diagram fills the screen and its «Editar» drawer saves and asks «O que mais muda?».
   Scale (measured on Digitu, 2026-12-11): Archify's automatic layout is what costs — 3 s at
   12 parts, 22 s at 24 on an M4 Pro, past the old 30 s limit on the server. So a diagram is
   drawn once per version and kept on disk (`data/archify-cache/`, by content hash), every
   Archify diagram is drawn in the background after a sync, draws that take longer answer
   as a job (`lib/async-jobs.js`, which now answers on the request when done within 1.5 s),
   and «Fixar as posições» (`archify.freeze`) writes Archify's own layout report into the
   diagram — `pos`, `size`, `labelAt`, `viewBox`, layout `grid` — so it draws in ~0.3 s.
   The reader warns past 10 parts in automatic layout and past 30 parts in any diagram.
2. **Project definition (intake): resolved.** It now sits on *Mais → Intenção*, under the
   mockup, and opens by itself while a required answer is missing. When an Execução is
   refused, the refusal says where to answer.
3. **The Linha de Entrega page: retired (2026-12-08).** Its panel, five modals, three
   modules (`client-portal-ui`, `delivery-os-platform-ui`, `engineering-state-ui`), most of
   `delivery-os-ui.js` (5,539 → 856 lines: only the Execution Workbench that Atas opens is
   left), ~2,400 lines of CSS and 37 routes are gone. The orchestration and engineering-state
   APIs stay: the agent runtime calls them, and the persona chain is on hold, not removed.
4. **Two doors to the same data.** *Mais → Intenção* and *Artefactos → Intenção*.
   *Mais → Editor de requisitos* and *Artefactos → Requisitos*, kept in step by a push to
   `openspec/specs/` 1.5 s after every edit (`lib/workspace-io.js` `schedulePush`). They're
   correct, but a person has to learn two places, and an MCP would have to pick one.
5. **One tap-change leaves two tasks.** There is the review task, plus a completed
   "IA: Editar artefacto" task, because every AI call leaves a task (`lib/ai-runs.js`). That
   holds even when the person discards the proposal. The task is useful as a cost record; as
   a to-do it's noise. Option: once the change is saved, note the edit run on the review task.
6. **The Log is unreadable.** It prints the raw action name and its JSON
   (`public/app.js:3181`). The catalogue in §3 can supply a Portuguese label for each action.
7. **20 changing routes record nothing in the Log.** Among them: batch task edits, `assume-human`, task
   execution settings, prompt-run apply, the agent-job steps. A step an agent takes must be traceable, so every
   route the MCP exposes has to log. The v1 set in §4 already does (`ai.outcome` records to the
   prompt registry).
8. **False drift.** Writes to `projects/data/` count as code changes in `projects`, so the
   check flags diagrams as stale after any data save. (This showed up today in
   `yourlab check`.)
9. **Sessions live only in memory** (`sessions` Map in `api.js`), so a restart logs
   everyone out. A browser can live with that. An MCP client can't.

## 2. What a person does, screen by screen

Roles: `super_admin` sees everything. `partner` edits the projects it is a member of. `client` sees
the stage dots, plain summaries and the documents. It never sees money, personas or live
HTML, and it can add questions and documents but never delete.

| Screen | What the person does | Routes | What the platform does next, by itself |
|---|---|---|---|
| **Hoje** (partner/admin) | Sees what waits on them across all projects | `GET /resume` | — |
| **Projetos** | Lists projects, creates one; «Nos seus repositórios» lists repos with `yourlab/project.md` and no project yet, «Adicionar» makes one linked to it (name, client, type, purpose from the file) | `GET/POST /projects`, `GET /repository-suggestions`, `POST /projects/from-repository` | Logs `project_created`; on load, project files missing from the index are put back |
| **Resumo** | Reads the stage, starts/stops an Execução, answers a persona's question | `GET /:id/orchestration`, `POST …/orchestration/start·stop·answer` | Runs the persona chain: each result dispatches the next one, and the chain stops on a question, an empty budget or a repeated failure (`lib/orchestration-driver.js`) |
| **Artefactos** | Opens a file, edits it as text or in the studio, creates one from a template (picking the diagram type), presses Actualizar | `GET /:id/workspace`, `GET/PUT …/workspace/file`, `GET …/workspace/template`, `POST …/workspace/sync`, `POST …/workspace/initialize` | Checks every file against GUIDE.md and the diagram-type rules (findings). On save: writes to the working copy or commits on the default branch, re-reads, and creates a `waiting_review` task with the diff (a file with one already waiting gets the new diff on top of it instead). On Actualizar: pulls `openspec/specs/` into the requirements and writes nothing back |
| **Artefactos → studio** | Taps a part of a diagram and says the change, then accepts or discards. Guardar. Then «Propor alteração» on each artefact the change put in doubt, and «Escrever» for the code | `POST …/packs/edit_artefact` (with `part`, `draft`), `PUT …/workspace/file`, `POST …/packs/impact`, `POST …/packs/code_from_artefact`, `POST …/repository/code-from-artefact`, `POST …/ai-runs/:runId/outcome` | Each AI call is recorded (`ai_run`) on the review task, or as its own task before any save. Writing code commits and tries to push (`code_written`), then runs `sync_back` |
| **Artefactos → AI steps** | Fills artefacts from the code, step by step | `POST …/ai-steps`, `POST …/ai-steps/run`, `GET/POST …/survey` | One task per step (`ai_steps_created`). Saving a step's proposal completes that task |
| **Artefactos → tests and code** | Tests from requirements, code from tests | `POST …/packs/tests_from_artefacts·code_from_tests`, `POST …/repository/tests·code` | `tests_written` / `code_written`, then `sync_back` |
| **Tarefas** | «Resolver com IA» (DeepInfra proposes, a person writes) or «Enviar ao Claude» (MCP) on any open task. Creates, edits and moves tasks, comments, proposes and rules on decisions, splits a task, reviews an agent's output, takes over from an agent | `…/work-items*` (36 routes), `POST …/work-items/:id/split` | A ruled decision is frozen. Accepting one opens the next hop (`nextHop`). Agent runs post their progress to the task feed |
| **Intenção** | Iterates a mockup and gives a verdict; answers the project definition (intake) | `…/mockups*`, `GET/PATCH /:id/intake` | `mockup_session_started`, `mockup_iterated`, `intake_answered` |
| **Editor de requisitos** | CRUD on requirements, the V-cycle hierarchy, renumbering | `…/requirements*` | Pushes the changed specs to `openspec/specs/` 1.5 s after the last edit (`requirements_pushed`) |
| **Decisões** | Reads what was decided since the last visit | `GET /:id/decisions-log` | — (the "seen" mark is kept in `localStorage`) |
| **Documentos** | Uploads, pastes text, downloads | `…/documents*` | `project_document_*` |
| **Perguntas** | Asks, answers and deletes clarification questions | `…/questions*` | `clarification_question_*` |
| **Gerar** | Configures and generates a commercial proposal (defaults 35/35/30; the terms used become the project's `commercialTerms`) or a technical package | `GET …/proposal-config`, `POST …/generate`, `GET/DELETE …/generated/*` | `proposal_bundle_generated` |
| **Atas** | Adds a meeting minute, classifies it, plans the propagation, promotes a decision | `…/meeting-minutes*`, `POST …/decisions/promote`, `POST …/import-requirement-changes` | `meeting_minutes_added`, `meeting_minute_classified`, `requirement_change_set_imported` |
| **Log** | Reads the activity, reverts an audited change | `GET …/activity`, `GET …/audit-log`, `POST …/audit-log/:id/revert` | `audit_reverted` |
| **Definições do projecto** | Name, description, type (ideia · resgate · consolidacao · interno, also asked on Novo projecto), status, language, client, currency, code (each saved when the field is left); risks and assumptions; links or creates the repository, sets the local path, adds members | `PATCH /projects/:id`, `…/repository*`, `…/members*` | `project_updated`, `repository_*`, `project_member_*` |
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

## 4. The MCP (built 2026-12-08)

`POST /api/projects/mcp` (`lib/mcp-routes.js`): Streamable HTTP, stateless, JSON-RPC.
Nothing to install. In Conta → Claude (MCP) → «Criar chave», the page gives the command
for Claude Code:

```
claude mcp add --transport http yourlab https://<host>/api/projects/mcp --header "Authorization: Bearer ylk_…"
```

Each tool calls the existing route over loopback with the person's key, so the MCP has
the same roles and checks as the browser, and no business logic of its own.

| Tool | Route | What it does |
|---|---|---|
| `listar_projectos` | `GET /projects` | id, name, client, type |
| `listar_tarefas` | `GET /projects/:id/work-items` | Open tasks, most important first |
| `ler_tarefa` | `GET /:id/work-items/:wid/context` | The task, the artefacts it points to (full text), the linked code, where code may be written, the project outline, and for an Archify diagram (`.json`) Archify's rules, schema and example for its type |
| `ler_ficheiro` | `GET /:id/repository/file` | One file from the main branch |
| `escrever_ficheiros` | `POST /:id/work-items/:wid/resolve/apply` | Writes whole files (artefacts, or code inside the scope the task's diagram links to), commits, closes the task with a note «Resolvida pelo Claude» |
| `concluir_tarefa` | `POST /:id/work-items/:wid/done` | Closes a task Claude solved in its own checkout, with a one-line summary |

**Different from the proposal it replaces.** The proposal (13 `area.verb` tools, scoped
tokens) became 6 task tools. The loop the person asked for is: a diagram change makes a
task, and the task goes to DeepInfra or to Claude.
- Code writing is in. Claude Code asks before each tool call, and that is the confirmation
  step. The scope is read on the server and never taken from the caller.
- The keys are `lib/access-keys.js`: SHA-256 only, in `data/access-keys.secret.json`
  (gitignored), up to 10 per person, revoked from Conta.
- A key carries its person's whole role, with no scopes. *Ceiling*: a super_admin key can
  call admin routes. Add scopes when a key is given to anyone but the founder.
- A key can't create keys or change the account. Login sessions still live in memory.

**The same task, three ways.** «Resolver com IA» (pack `resolve_task`, DeepInfra) shows
the files as diffs, and «Escrever» calls the same `resolve/apply`. «Enviar ao Claude»
(`POST …/claude`) puts the task in progress and copies the sentence to paste. Or a person
does it by hand. A saved artefact edit leaves one task. Its refs are the file and up to 3
artefacts it puts in doubt, and its text says what to do.

## 5. Every route

The tier says how the MCP treats the route: **read**, **propose** (AI or preview; writes
nothing but a note), **write** (changes project state), **admin** (accounts, providers,
deletes) and **runtime** (the agent runtime's own surface). "Recorded as" lists the
`activity` action(s) the handler writes. **nothing** marks a change the Log doesn't see.

229 routes · read 54 · admin 38 · write 97 · propose 17 · runtime 23 · 20 write routes record nothing in the Log

### Account and access (15)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| read | GET | `/version` | — | — | `api.js:1084` |
| read | GET | `/config` | — | app | `api.js:1100` |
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
| admin | POST | `/projects/:projectId/members` | `project_member_assigned` | app | `api.js:1868` |
| admin | DELETE | `/projects/:projectId/members/:userId` | `project_member_removed` | app | `api.js:1913` |
| admin | POST | `/prompt-packs/:packId/versions` | **nothing** | prompt-packs | `lib/workspace-routes.js:759` |

### Agents and runtime (37)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| runtime | POST | `/agent-connectors/pair` | **nothing** | — | `lib/agent-connector-routes.js:114` |
| runtime | POST | `/agent-connectors/heartbeat` | **nothing** | — | `lib/agent-connector-routes.js:140` |
| runtime | POST | `/agent-connectors/claim` | **nothing** | — | `lib/agent-connector-routes.js:158` |
| runtime | POST | `/agent-connectors/dispatches/:dispatchId/ack` | **nothing** | — | `lib/agent-connector-routes.js:190` |
| runtime | POST | `/agent-connectors/dispatches/:dispatchId/sync` | **nothing** | — | `lib/agent-connector-routes.js:207` |
| runtime | POST | `/agent-connectors/dispatches/:dispatchId/result` | **nothing** | — | `lib/agent-connector-routes.js:247` |
| runtime | GET | `/projects/:projectId/work-items/:workItemId/agent-context` | — | — | `lib/agent-runtime-routes.js:486` |
| runtime | GET | `/projects/:projectId/knowledge-references` | `agent_runtime_bundle_submitted`, `agent_runtime_output_submitted` | — | `lib/agent-runtime-routes.js:501` |
| runtime | POST | `/agent-runs/prepare` | **nothing** | — | `lib/agent-runtime-routes.js:1014` |
| runtime | GET | `/projects/:projectId/work-items/:workItemId/agent-connection/prepare` | `agent_run_dispatched` | — | `lib/agent-runtime-routes.js:1153` |
| runtime | POST | `/agent-runs` | **nothing** | delivery-os, work-items | `lib/agent-runtime-routes.js:1766` |
| runtime | GET | `/agent-runs/:runId/status` | — | — | `lib/agent-runtime-routes.js:1774` |
| runtime | POST | `/agent-runs/:runId/cancel` | (name computed) | — | `lib/agent-runtime-routes.js:2055` |
| runtime | POST | `/agent-runs/:runId/abandon` | `agent_run_force_unlocked` | — | `lib/agent-runtime-routes.js:2139` |
| runtime | POST | `/agent-runs/:runId/pause` | `agent_dispatch_pause_requested` | — | `lib/agent-runtime-routes.js:2234` |
| runtime | POST | `/agent-runs/:runId/finish-partial` | **nothing** | — | `lib/agent-runtime-routes.js:2282` |
| runtime | POST | `/agent-runs/:runId/resume` | **nothing** | — | `lib/agent-runtime-routes.js:2323` |
| runtime | POST | `/agent-runs/:runId/sync-now` | **nothing** | — | `lib/agent-runtime-routes.js:2407` |
| runtime | GET | `/agent-runs/:runId/events/stream` | — | work-items | `lib/agent-runtime-routes.js:2447` |
| admin | DELETE | `/agent-runs/:runId` | `agent_run_dismissed` | delivery-os, work-items | `lib/agent-runtime-routes.js:2487` |
| admin | GET | `/agent-platform/settings` | — | agents-admin, platform-settings | `lib/agent-runtime-routes.js:2545` |
| admin | PATCH | `/agent-platform/settings` | **nothing** | agents-admin, platform-settings | `lib/agent-runtime-routes.js:2561` |
| read | GET | `/agent-platform/personas` | — | agents-admin | `lib/agent-runtime-routes.js:2602` |
| runtime | GET | `/agent-runs/recent` | — | agents-admin | `lib/agent-runtime-routes.js:2627` |
| runtime | GET | `/agent-runs/health` | — | agents-admin, platform-settings, work-items | `lib/agent-runtime-routes.js:2661` |
| runtime | POST | `/agent-runs/:runId/retry` | `agent_dispatch_retry_queued` | — | `lib/agent-runtime-routes.js:2682` |
| write | POST | `/projects/:projectId/agent-jobs` | **nothing** | — | `lib/delivery-os.js:4511` |
| write | POST | `/projects/:projectId/agent-jobs/:jobId/chunks/:index` | **nothing** | delivery-os | `lib/delivery-os.js:4562` |
| write | POST | `/projects/:projectId/agent-jobs/:jobId/refresh-reconcile` | **nothing** | delivery-os | `lib/delivery-os.js:4619` |
| write | POST | `/projects/:projectId/agent-jobs/:jobId/reconcile` | **nothing** | delivery-os | `lib/delivery-os.js:4652` |
| read | GET | `/projects/:projectId/work-items/agent-requests` | — | work-items | `lib/work-items-routes.js:572` |
| read | GET | `/projects/:projectId/work-items/agent-requests/:requestId` | — | work-items | `lib/work-items-routes.js:582` |
| propose | POST | `/projects/:projectId/work-items/agent-requests/plan` | `agent_request_planned` | work-items | `lib/work-items-routes.js:597` |
| write | POST | `/projects/:projectId/work-items/agent-requests/:requestId/approve` | `agent_request_approved` | work-items | `lib/work-items-routes.js:612` |
| write | POST | `/projects/:projectId/work-items/agent-requests/:requestId/revision` | **nothing** | work-items | `lib/work-items-routes.js:626` |
| propose | PATCH | `/projects/:projectId/work-items/agent-requests/:requestId/plan` | **nothing** | work-items | `lib/work-items-routes.js:639` |
| runtime | GET | `/projects/:projectId/work-items/:workItemId/execution-package` | — | work-items | `lib/work-items-routes.js:897` |

### Execução (orchestration) (4)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| read | GET | `/:projectId/orchestration` | — | project-home | `lib/orchestration-routes.js:158` |
| write | POST | `/:projectId/orchestration/start` | `orchestration_started` | — | `lib/orchestration-routes.js:171` |
| write | POST | `/:projectId/orchestration/answer` | (name computed) | — | `lib/orchestration-routes.js:207` |
| write | POST | `/:projectId/orchestration/stop` | `orchestration_stopped` | — | `lib/orchestration-routes.js:235` |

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
| read | GET | `/:projectId/survey` | — | workspace | `lib/survey-routes.js:26` |
| propose | POST | `/:projectId/survey` | `repository_surveyed` | workspace | `lib/survey-routes.js:37` |
| write | POST | `/:projectId/repository/tests` | `tests_written` | workspace | `lib/workspace-routes.js:467` |
| write | POST | `/:projectId/repository/code` | `code_written` | workspace | `lib/workspace-routes.js:504` |
| read | GET | `/:projectId/repository/file` | — | artefact-studio | `lib/workspace-routes.js:677` |
| write | POST | `/:projectId/repository/code-from-artefact` | `code_written` | artefact-studio | `lib/workspace-routes.js:696` |

### Requirements (20)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| read | GET | `/projects/:projectId/requirements` | — | app | `api.js:1603` |
| write | POST | `/projects/:projectId/phases/sync-requirements` | `requirements_phases_synced` | — | `api.js:1772` |
| propose | POST | `/projects/:projectId/build-prompt` | `ai_prompt_generated` | app | `api.js:2632` |
| write | POST | `/projects/:projectId/import-ai` | `ai_requirements_imported` | app | `api.js:2665` |
| write | POST | `/projects/:projectId/import-requirement-changes` | `requirement_change_set_imported` | app, minutes | `api.js:2705` |
| write | POST | `/projects/:projectId/requirements` | `requirement_created` | app | `api.js:2746` |
| write | PATCH | `/projects/:projectId/requirements/batch` | `requirements_batch_updated` | — | `api.js:2796` |
| write | PATCH | `/projects/:projectId/requirements/:requirementId` | `requirement_updated` | app | `api.js:2845` |
| read | GET | `/projects/:projectId/requirements/hierarchy` | — | — | `api.js:2913` |
| admin | POST | `/projects/:projectId/requirements/hierarchy/repair` | `requirement_hierarchy_repaired` | — | `api.js:2954` |
| admin | POST | `/projects/:projectId/requirements/hierarchy/repair/revert` | `requirement_hierarchy_repair_reverted` | — | `api.js:2985` |
| admin | POST | `/projects/:projectId/requirements/hierarchy/drop` | `requirement_hierarchy_dropped` | — | `api.js:3021` |
| write | POST | `/projects/:projectId/requirements/hierarchy/create` | `requirement_hierarchy_created` | — | `api.js:3062` |
| write | POST | `/projects/:projectId/requirements/:requirementId/renumber` | `requirement_renumbered` | — | `api.js:3101` |
| write | POST | `/projects/:projectId/requirements/:requirementId/hierarchy/unlink` | `requirement_hierarchy_unlinked` | — | `api.js:3136` |
| write | PATCH | `/projects/:projectId/requirements/:requirementId/hierarchy` | `requirement_hierarchy_moved` | — | `api.js:3173` |
| admin | DELETE | `/projects/:projectId/requirements/:requirementId` | `requirement_deleted` | app | `api.js:3222` |
| admin | DELETE | `/projects/:projectId/requirements` | `requirements_cleared` | app | `api.js:3278` |
| write | POST | `/projects/:projectId/roadmap/sync-from-phases` | `roadmap_synced_from_phases` | — | `api.js:3489` |
| write | PATCH | `/projects/:projectId/roadmap/phases/:phaseId` | `roadmap_phase_updated` | — | `api.js:3522` |

### Tasks, decisions and questions (33)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| write | POST | `/projects/:projectId/questions` | `clarification_question_created` | app | `api.js:3329` |
| write | PATCH | `/projects/:projectId/questions/:questionId` | `clarification_question_updated` | app | `api.js:3383` |
| admin | DELETE | `/projects/:projectId/questions/:questionId` | `clarification_question_deleted` | app | `api.js:3434` |
| read | GET | `/:projectId/decisions-log` | — | decisions | `lib/epic-routes.js:124` |
| read | GET | `/projects/:projectId/work-items/meta` | — | work-items | `lib/work-items-routes.js:434` |
| read | GET | `/projects/:projectId/work-items` | — | — | `lib/work-items-routes.js:456` |
| read | GET | `/projects/:projectId/work-items/relevant` | — | app | `lib/work-items-routes.js:480` |
| read | GET | `/projects/:projectId/work-items/suggestions` | — | work-items | `lib/work-items-routes.js:491` |
| propose | POST | `/projects/:projectId/work-items/suggestions/evaluate` | `task_suggestions_evaluated` | — | `lib/work-items-routes.js:497` |
| write | POST | `/projects/:projectId/work-items/suggestions/:suggestionId/prepare` | **nothing** | work-items | `lib/work-items-routes.js:515` |
| write | POST | `/projects/:projectId/work-items/suggestions/:suggestionId/dismiss` | **nothing** | work-items | `lib/work-items-routes.js:520` |
| write | PATCH | `/projects/:projectId/work-items/batch` | **nothing** | work-items | `lib/work-items-routes.js:533` |
| write | PATCH | `/projects/:projectId/work-items/automations` | **nothing** | — | `lib/work-items-routes.js:553` |
| write | POST | `/projects/:projectId/work-items/notifications/:notificationId/read` | **nothing** | work-items | `lib/work-items-routes.js:559` |
| read | GET | `/projects/:projectId/work-items/:workItemId` | — | — | `lib/work-items-routes.js:674` |
| write | POST | `/projects/:projectId/work-items` | `work_item_created` | — | `lib/work-items-routes.js:779` |
| write | PATCH | `/projects/:projectId/work-items/:workItemId` | `work_item_updated` | — | `lib/work-items-routes.js:835` |
| propose | POST | `/projects/:projectId/work-items/:workItemId/manual-output/bundle/preview` | **nothing** | work-items | `lib/work-items-routes.js:920` |
| write | POST | `/projects/:projectId/work-items/:workItemId/manual-output/bundle` | `work_item_bundle_submitted` | work-items | `lib/work-items-routes.js:929` |
| write | POST | `/projects/:projectId/work-items/:workItemId/review-bundle` | `work_item_bundle_review_*` | work-items | `lib/work-items-routes.js:953` |
| write | POST | `/projects/:projectId/work-items/:workItemId/execution-settings` | **nothing** | work-items | `lib/work-items-routes.js:1002` |
| propose | POST | `/projects/:projectId/work-items/:workItemId/manual-output/preview` | **nothing** | work-items | `lib/work-items-routes.js:1044` |
| write | POST | `/projects/:projectId/work-items/:workItemId/manual-output` | `work_item_manual_output_submitted` | work-items | `lib/work-items-routes.js:1057` |
| write | POST | `/projects/:projectId/work-items/:workItemId/review` | `work_item_review_*` | delivery-os, work-items | `lib/work-items-routes.js:1099` |
| write | POST | `/projects/:projectId/work-items/:workItemId/assume-human` | **nothing** | work-items | `lib/work-items-routes.js:1234` |
| admin | DELETE | `/projects/:projectId/work-items/:workItemId` | `work_item_deleted` | — | `lib/work-items-routes.js:1252` |
| write | POST | `/projects/:projectId/work-item-tombstones/:tombstoneId/restore` | `work_item_tombstone_restored` | — | `lib/work-items-routes.js:1297` |
| write | POST | `/projects/:projectId/work-items/:workItemId/updates` | `work_item_update_posted` | — | `lib/work-items-routes.js:1319` |
| write | POST | `/projects/:projectId/work-items/:workItemId/decisions` | `work_item_decision_proposed` | — | `lib/work-items-routes.js:1374` |
| write | POST | `/projects/:projectId/work-items/:workItemId/decisions/:updateId` | (name computed) | — | `lib/work-items-routes.js:1420` |
| write | PATCH | `/projects/:projectId/work-items/:workItemId/updates/:updateId` | `work_item_update_edited` | — | `lib/work-items-routes.js:1458` |
| write | POST | `/projects/:projectId/work-items/sync-from-plan` | `work_items_synced_from_plan` | — | `lib/work-items-routes.js:1508` |
| write | POST | `/projects/:projectId/work-items/:workItemId/split` | `work_item_split` | workspace | `lib/workspace-routes.js:789` |

### Intenção, vision, epics, mockups, intake (25)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| propose | POST | `/projects/:projectId/idea-guidance` | **nothing** | — | `api.js:1765` |
| read | GET | `/:projectId/epics` | — | plano | `lib/epic-routes.js:61` |
| write | PATCH | `/:projectId/vision` | `vision_updated` | plano | `lib/epic-routes.js:82` |
| write | POST | `/:projectId/epics` | `epic_created` | plano | `lib/epic-routes.js:133` |
| write | PATCH | `/:projectId/epics/:epicId` | `epic_updated` | plano | `lib/epic-routes.js:160` |
| write | POST | `/:projectId/epics/:epicId/features` | `epic_feature_attached` | — | `lib/epic-routes.js:188` |
| write | POST | `/:projectId/engineering/feature` | (name computed) | app | `lib/engineering-state-routes.js:47` |
| read | GET | `/:projectId/engineering/entities` | — | — | `lib/engineering-state-routes.js:69` |
| read | GET | `/:projectId/engineering/graph` | — | — | `lib/engineering-state-routes.js:88` |
| read | GET | `/:projectId/engineering/change-sets` | — | — | `lib/engineering-state-routes.js:99` |
| write | POST | `/:projectId/engineering/external-references` | `engineering_external_reference_added` | — | `lib/engineering-state-routes.js:104` |
| admin | DELETE | `/:projectId/engineering/external-references/:referenceId` | `engineering_external_reference_removed` | — | `lib/engineering-state-routes.js:144` |
| write | POST | `/:projectId/engineering/change-sets` | `engineering_change_set_proposed` | — | `lib/engineering-state-routes.js:179` |
| write | POST | `/:projectId/engineering/change-sets/:changeSetId/review` | `engineering_change_set_reviewed` | — | `lib/engineering-state-routes.js:220` |
| write | POST | `/:projectId/engineering/change-sets/:changeSetId/apply` | `engineering_change_set_applied` | — | `lib/engineering-state-routes.js:269` |
| read | GET | `/:projectId/engineering/impact` | — | — | `lib/engineering-state-routes.js:320` |
| read | GET | `/:projectId/engineering/diagnostics` | — | — | `lib/engineering-state-routes.js:331` |
| read | GET | `/:projectId/intake` | — | intake | `lib/intake-routes.js:14` |
| write | PATCH | `/:projectId/intake` | `intake_answered` | intake | `lib/intake-routes.js:29` |
| read | GET | `/:projectId/mockups` | — | camada0 | `lib/mockup-routes.js:104` |
| write | POST | `/:projectId/mockups` | `mockup_session_started` | camada0 | `lib/mockup-routes.js:109` |
| propose | POST | `/:projectId/mockups/:sessionId/iterate` | `mockup_iterated`, `ai_run` | camada0 | `lib/mockup-routes.js:145` |
| write | POST | `/:projectId/mockups/:sessionId/verdict` | `mockup_*`, `workspace_file_saved` | camada0 | `lib/mockup-routes.js:222` |
| write | POST | `/:projectId/mockups/:sessionId/:iterationId/ticket` | **nothing** | camada0 | `lib/mockup-routes.js:280` |
| read | GET | `/:projectId/mockups/:sessionId/:iterationId/render` | — | — | `lib/mockup-routes.js:298` |

### Meetings, documents, proposals (26)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| write | POST | `/projects/:projectId/artifacts` | (name computed) | documents | `api.js:1805` |
| write | POST | `/projects/:projectId/source-text` | `project_source_text_updated` | app | `api.js:1943` |
| write | POST | `/projects/:projectId/meeting-minutes` | `meeting_minutes_added` | app, minutes | `api.js:1973` |
| propose | POST | `/projects/:projectId/meeting-minutes/propagation-plan` | **nothing** | minutes | `api.js:2021` |
| propose | POST | `/projects/:projectId/meeting-minutes/propagation-prompt` | `meeting_minute_propagation_prompt` | — | `api.js:2043` |
| propose | POST | `/projects/:projectId/meeting-minutes/:minuteId/classify-prompt` | **nothing** | minutes | `api.js:2103` |
| write | POST | `/projects/:projectId/meeting-minutes/:minuteId/classify` | `meeting_minute_classified` | minutes | `api.js:2120` |
| write | POST | `/projects/:projectId/implementation` | `implementation_updated` | — | `api.js:2161` |
| propose | POST | `/projects/:projectId/build-minutes-prompt` | `minutes_prompt_generated` | app, minutes | `api.js:2224` |
| write | POST | `/projects/:projectId/documents/upload` | `project_document_uploaded` | app | `api.js:2296` |
| read | GET | `/projects/:projectId/documents` | — | — | `api.js:2370` |
| read | GET | `/projects/:projectId/documents/:documentId` | — | — | `api.js:2385` |
| read | GET | `/projects/:projectId/documents/:documentId/download` | — | — | `api.js:2415` |
| write | POST | `/projects/:projectId/documents/text` | `project_document_created` | — | `api.js:2439` |
| write | PATCH | `/projects/:projectId/documents/:documentId` | `project_document_updated` | — | `api.js:2482` |
| read | GET | `/projects/:projectId/prompt-runs/:runId` | — | — | `api.js:2521` |
| write | PATCH | `/projects/:projectId/prompt-runs/:runId` | `prompt_run_updated` | — | `api.js:2558` |
| write | PATCH | `/projects/:projectId/information-entries/:entryId` | `information_entry_updated` | — | `api.js:2597` |
| read | GET | `/projects/:projectId/proposal-config` | — | proposal-configurator | `api.js:3568` |
| read | GET | `/projects/:projectId/generated/:genId/:format` | — | — | `api.js:3576` |
| admin | DELETE | `/projects/:projectId/generated/:genId` | `proposal_bundle_deleted` | — | `api.js:3623` |
| write | POST | `/projects/:projectId/generate` | `proposal_bundle_generated` | app, proposal-configurator | `api.js:3684` |
| write | PATCH | `/projects/:projectId/meeting-minutes/:minuteId` | `meeting_minutes_moved` | app, minutes | `lib/delivery-os.js:4240` |
| write | POST | `/projects/:projectId/prompt-runs` | **nothing** | — | `lib/delivery-os.js:4270` |
| write | POST | `/projects/:projectId/prompt-runs/:runId/apply` | **nothing** | delivery-os | `lib/delivery-os.js:4412` |
| write | POST | `/projects/:projectId/prompt-runs/:runId/alternative` | **nothing** | delivery-os | `lib/delivery-os.js:4478` |

### Projects and overview (27)

| Tier | Method | Route | Recorded as | Screen (UI file) | Code |
|---|---|---|---|---|---|
| read | GET | `/projects` | — | app | `api.js:1069` |
| read | GET | `/projects/:projectId/tasks` | — | — | `api.js:1080` |
| read | GET | `/projects/:projectId/tasks/:taskId` | — | — | `api.js:1081` |
| read | GET | `/projects/:projectId/tasks/requests/:requestId/plan` | — | — | `api.js:1082` |
| read | GET | `/projects` | — | app | `api.js:1418` |
| read | GET | `/resume` | — | resume | `api.js:1430` |
| write | POST | `/projects` | `project_created` | app | `api.js:1448` |
| read | GET | `/projects/:projectId` | — | app | `api.js:1543` |
| write | PATCH | `/projects/:projectId` | `project_updated` | app | `api.js:1653` |
| read | GET | `/projects/:projectId/activity` | — | app | `api.js:3468` |
| write | POST | `/projects/:projectId/decisions/promote` | (name computed) | minutes | `lib/delivery-os-platform.js:379` |
| write | POST | `/projects/:projectId/client-approvals` | (name computed) | work-items | `lib/delivery-os-platform.js:396` |
| write | POST | `/markdown/render` | **nothing** | delivery-os, documents | `lib/delivery-os.js:4042` |
| write | POST | `/projects/:projectId/human-reviews/:reviewId/enrich` | **nothing** | delivery-os | `lib/delivery-os.js:4053` |
| write | POST | `/projects/:projectId/human-reviews/:reviewId/resolve` | `human_review_approved` | delivery-os, work-items | `lib/delivery-os.js:4080` |
| write | POST | `/projects/:projectId/execution-plans` | **nothing** | minutes | `lib/delivery-os.js:4761` |
| read | GET | `/projects/:projectId/execution-plans/:planId/prompt-pack` | — | delivery-os | `lib/delivery-os.js:4826` |
| read | GET | `/projects/:projectId/execution-plans/:planId` | — | minutes | `lib/delivery-os.js:4846` |
| write | POST | `/projects/:projectId/execution-plans/:planId/tasks/:taskId/prompt-run` | **nothing** | — | `lib/delivery-os.js:4853` |
| write | POST | `/projects/:projectId/execution-plans/:planId/tasks/:taskId/submit` | `execution_task_submitted` | — | `lib/delivery-os.js:4921` |
| write | POST | `/projects/:projectId/execution-plans/:planId/tasks/:taskId/revert` | `execution_task_reverted` | — | `lib/delivery-os.js:5087` |
| admin | GET | `/llm-provider/settings` | — | platform-settings | `lib/llm-provider-routes.js:10` |
| admin | PATCH | `/llm-provider/settings/:providerId` | **nothing** | platform-settings | `lib/llm-provider-routes.js:19` |
| admin | POST | `/llm-provider/settings/:providerId/verify` | **nothing** | platform-settings | `lib/llm-provider-routes.js:37` |
| admin | POST | `/llm-provider/settings/:providerId/disconnect` | **nothing** | platform-settings | `lib/llm-provider-routes.js:56` |
| read | GET | `/projects/:projectId/audit-log` | — | — | `lib/project-audit.js:156` |
| write | POST | `/projects/:projectId/audit-log/:auditId/revert` | `audit_reverted` | app | `lib/project-audit.js:161` |
