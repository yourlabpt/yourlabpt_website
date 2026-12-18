# Plan: Claude sessions opened from tasks

Draft, 2026-12-17. **Steps 1 and 3 are built (2026-12-17), not deployed; 4 and 5 are not.** How to link a
project: [claude-sessions-setup.md](claude-sessions-setup.md). Section 1 describes the
flow before it. Today's flow was read from the code; the Claude
Code facts come from the official docs, linked at the end.

> **Master rule.** Whatever Claude does, it leaves written in the project: code, requirements and
> decisions always arrive with their artefacts, on the same branch, in the same review. Work
> without its artefacts cannot be merged. Section 4 says how.

> **Revised 2026-12-17, after checking the server (3.7 GB of RAM, 2.6 free; Claude Code asks for 4).**
> The server does not run the work. The platform only asks, and each task
> becomes a **cloud session** on Anthropic's machines, visible on claude.ai and the phone. Where
> sections 2, 5 and 7 speak of a runner with its own clones, this replaces it:
>
> | The platform does | With |
> |---|---|
> | «Começar» on a task | A POST to the API trigger of the project's scheduled task on claude.ai: one new session, on its GitHub repository |
> | «Pedir alteração», an answer | The same: a new session, which reads the branch, the record and what was asked |
> | Follow the session | A link to it on the task. Progress comes from what Claude reports through the MCP |
> | Tests | Claude runs them in the cloud machine; GitHub Actions confirms them on the branch |
>
> **Gained:** almost no load on the server, no unattended commands beside clients' data, no separate
> cost for the machine. Use counts towards your Claude plan. **Lost:** step-by-step logs inside the
> platform (they are on claude.ai), and repositories that are not on GitHub.
>
> **Needed once per project:** a scheduled task with an API trigger; the Claude GitHub App on the repository; the platform's MCP reachable from the cloud (a `.mcp.json` in the
> repository, `yourlabpt.com` allowed and the key kept as a network secret of the cloud environment).
>
> **Tried on the server:** `claude --cloud` refuses to run without a person at the terminal, and a message
> to a session opened by the trigger answered «Session not found». The trigger works. It is a research
> preview: `lib/claude-sessions.js` is the only file that knows it.

## 1. How it works today

```mermaid
flowchart LR
  A[Create project] --> B[Settings: link a repository]
  B --> C[Create yourlab/ folder]
  C --> D[Write and approve: 8 steps, 11 decisions]
  D --> E[Task: add to Claude's queue]
  E --> F[Copy a sentence]
  F --> G[Open Claude Code on the laptop, in the right repository, paste]
  G --> H[Claude works on a branch]
  H --> I[Task: waiting for review]
  I --> J[Person merges or rejects]
```

The second half works: a branch per task, checks, and only a person merges. The confusing parts:

| # | Problem | Where |
|---|---|---|
| 1 | **The platform never starts Claude.** It marks the task and copies a sentence. The person has to know which computer, which folder and which MCP key. | `POST …/work-items/:id/claude` |
| 2 | **Nothing shows that Claude is working.** A queued task reads «ready» until the result arrives. If nobody pastes the sentence, it looks the same. | `setForClaude` |
| 3 | **«Pedir alteração» goes to the wrong AI.** On code Claude wrote, the note is sent to the small documents model, which cannot write code. Claude never sees it. | `task-resolve.js` `changeAction` → `/resolve` |
| 4 | **Claude cannot ask.** An ambiguous task is guessed or left, and the reason is easy to miss. | no MCP tool for it |
| 5 | **A new project is a wall.** It starts with no repository, then no folder, then 11 decisions before the first line of code. Claude helps with none of it unless asked by hand. | `ArtefactLine.readiness` |
| 6 | **Documenting is asked, not checked.** The GUIDE says code and artefacts change together, but a change with code and no artefact merges today. | `lib/fitness.js` `checkChange` |
| 7 | **Decisions get lost.** Only architecture decisions become files (ADRs). A small one stays on the task, outside the repository. With work pushed as a branch, Claude has no field to state any. | `adrProposals`, `concluir_tarefa` |

## 2. Can the platform open the sessions?

Yes. But **MCP is not what does it**. MCP lets Claude read and write in the platform; it does not
start Claude. Something has to launch the process. The options:

| Option | Starts from a button? | Verdict |
|---|---|---|
| **A. A small runner that launches `claude -p`** on the server | Yes. One process per task, live events, a session id to resume | **Recommended** |
| B. Remote Control (`claude remote-control`) on the server | Not documented. Sessions are opened from claude.ai or the Claude app | Good extra, to take over a session by hand |
| C. Claude cloud scheduled tasks, fired by HTTP | Yes, and it returns a link to the session. Nothing to install | Fallback. Research preview, a setup per project, GitHub only, code runs at Anthropic |
| D. Self-hosted environments | Yes | No: Team and Enterprise plans only |

The runner asks the platform for work over HTTPS, so nothing new is exposed to the internet.

### One session per project, or per task?

Revised 2026-12-17: Claude goes straight to the Linux server, with **one workspace per project and
one session per task inside it**.

| | One long session per project | One session per task (chosen) |
|---|---|---|
| Context | Grows with every task, until it is compacted and loses detail | Only this task |
| Two tasks at once | No | Yes, each on its own branch (one at a time to begin with) |
| A rejected task | Its wrong ideas stay in the conversation | Goes with its session |
| What was learnt before | In the conversation, which only Claude sees | In `yourlab/`, by the master rule, for everyone |

The project's memory is its `yourlab/` folder, not a conversation. A change you ask for, or an answer,
continues the same task's session.

**Talking to a project** is still possible, beside the tasks: `claude remote-control` running in the
project's folder on the server lets you open a session on it from claude.ai or the phone. Good for
exploring; what it changes follows the same rule and goes through a branch. It needs a full login:
the one-year token does not work for it.

## 3. The flow we want

```mermaid
flowchart LR
  A["1 · New project<br/>name, client, notes<br/>(repository and folder created)"] --> B["2 · Plan with Claude<br/>one session drafts everything"]
  B --> C["3 · You approve<br/>documents, decisions, tasks"]
  C --> D["4 · Start<br/>on a task"]
  D --> E["5 · Claude works<br/>own branch, runs the tests,<br/>writes the artefacts"]
  E -->|has a question| F["You answer"] --> E
  E --> K{"Artefacts there?<br/>(checked by the platform)"}
  K -->|no| E
  K -->|yes| G["6 · You review<br/>code and artefacts together"]
  G -->|ask for a change| E
  G -->|merge| H["Done. Next task"]
```

The person does three things: **describe, decide, review**. Two kinds of session only:

- **Plan** — from the notes, drafts objectives, requirements, the context and containers
  diagrams, proposed decisions, data, phase 1 and its tasks. On a branch, reviewed once.
- **Build** — one task, one branch, one session: the code *and* its artefacts.

A task shows one state, always with who has to act (the statuses exist already):

| On screen | Status | Who acts |
|---|---|---|
| Por começar | `planned`, `ready` | You: «Começar» |
| Na fila · 2.ª | `ready` + run queued | Nobody |
| O Claude está a trabalhar · 6 min | `in_progress` | Nobody. Last step shown, «Parar» |
| Precisa de si | `waiting_input` | You: answer the question |
| Para rever | `waiting_review` | You: merge, ask for a change, reject |
| Feita · Falhou | `completed` · `failed` | — · You: the reason, «Tentar de novo» |

## 4. The master rule: work always leaves artefacts

> **Changed 2026-12-18:** no more `yourlab/sessions/` files. They repeated the task and the diff, and Claude wrote one even when there was nothing to do. What the diff cannot show (the tests run, and why no artefact changed) now comes in `concluir_tarefa` (`testes`, `sem_artefactos`) and is kept on the task. Saving a diagram or workflow whose blocks point at no code no longer makes an «Aplicar» task. Older branches' session files still count.

| When Claude… | It writes, on the same branch |
|---|---|
| writes or changes **code** | The diagram block for that code (its `sources`), and the workflow or `database.md` if steps, tables or fields changed |
| creates or changes a **requirement** | `openspec/specs/<area>/spec.md`, with its scenarios, naming the code that does it |
| makes an **architecture decision** | `yourlab/decisions/NNNN-….md`, always as *proposta*: you accept or reject it. (The platform writes it, on the main branch at once: a proposal changes nothing) |
| makes a **small decision** (a name, a field, a library option) | The session record (below) |
| **does not know** | `yourlab/questions.md`, and the task asks you |
| finishes **any session** | Its record: `yourlab/sessions/<date>-<task>.md` |

**The session record is new**, and it is what makes the rule checkable: one short file per task,
always. It says what was asked, what changed in the code, which artefacts changed (or why none
had to), each decision and its reason, the requirements covered, and the tests that ran. One file
per task, not one shared log, so two branches never conflict. A later round updates the same file.

**Enforced in three places**, so it does not depend on Claude remembering:

1. **Told:** the task prompt, the MCP instructions and the GUIDE all open with this rule.
2. **Before the session ends:** the runner checks the branch. Something missing sends Claude back
   to the same session to write it.
3. **At the merge:** a new check, `trace`, blocks «Aprovar e juntar». It covers any Claude, also one
   on a laptop. It fails when there is code and no session record, code that no block covers, a new
   table missing from the documents, or a decision in the record with no file when it needs one.

Because code and artefacts share a branch, rejecting one rejects the other: they cannot drift apart.
An approved document that Claude updates shows as changed and waits for your approval again.

**What it cannot do:** the platform can check that the artefacts are there and point at real code. It
cannot check that they say the truth. That is what your review is for, so the review shows the
artefacts first and the code after.

## 5. How a run works

1. «Começar» creates a run on the task. The readiness gate is asked here, as today.
2. The runner claims it (one at a time), makes a worktree of its own clone on `yourlab/t-…`, and
   launches `claude -p` there with the platform's MCP, streamed output, no permission prompts, a
   list of allowed commands, a time limit and a spending cap.
3. Each event updates the task's run (section 6): step, minutes, estimated cost, session id.
4. Claude ends in one of three ways: work committed with its artefacts, a question (`pedir_esclarecimento`, a new
   MCP tool), or an error.
5. The runner checks the master rule, then pushes the branch (never Claude) and calls the existing
   `done` route, with the decisions. The same checks and review follow.
6. An answer or «Pedir alteração» resumes the **same session**, so Claude keeps the context.

## 6. What the task shows: the run, like GitHub Actions

Opening a task shows its run, live. Each step has a state, a time and a log that opens:

```text
Bloquear horas na agenda                          Ronda 2 · a correr · 6 min   [Parar]

 ✓ Preparar          ramo yourlab/t-4f2a, a partir de main            4 s
 ✓ Claude trabalha   3 ficheiros · $0.42                          4 min 10   ▸ registo
 ✓ Testes            npm test · 214 passaram                           38 s   ▸ registo
 ✓ Artefactos        regra-mestra cumprida · 3 actualizados             1 s
 ● Verificações      fronteiras, segredos, tamanho…
 ○ CI do repositório GitHub Actions
 ○ Revisão           você
 ○ Juntar

 Produzido nesta tarefa
   Código       server/agenda/calendario.js (+38 −4) · 2 outros        ver diferenças
   Artefactos   Diagrama «Agenda» · Requisito FR-04.02 · database.md   ver antes e depois
   Decisões     ADR 0007 proposta: guardar bloqueios como registos     aceitar · rejeitar
   Sessão       yourlab/sessions/2026-12-20-bloquear-horas.md          abrir

 Rondas   2 a correr · 1 «falta o fim de semana» (você pediu alteração)
```

- **The steps are the platform's, not Claude's word.** The runner runs the tests, the artefact
  check and the other checks itself. «214 passaram» is what the command returned.
- **A step that fails stops the run** and says why. Tests, artefacts and checks go back to Claude by
  themselves, twice at most; then the task becomes «Precisa de si». «Repetir» runs it again.
- **«Produzido nesta tarefa»** comes from the branch, so it is always what is really there: code,
  artefacts, decisions, requirements, each one click from its file, diagram or diff. It stays on the
  task after the merge, as the history of how that piece came to be.
- **The repository's own CI** (GitHub Actions or GitLab) is one of the steps. The platform already
  reads its state for the review; it does not replace it.
- The same strip of steps, small, shows on the task's card in the list.

Already there: files, diffs, checks, decisions, CI state, rounds. New: the run with its steps and
logs. Logs stay on the platform's server, with secrets masked, for the last runs of each task; the
repository keeps only the session record.

Not included: deploying after the merge. It would be one more step of the same strip, once a
project has a one-command deploy with a way back.

## 7. Safety and cost

**Safety.** This is an AI running commands unattended, so:

- Its own Linux user (or container), with no access to the platform's data, its `.env` or other
  clients' repositories. CPU and memory limits, so the site never starves again.
- Claude never holds the Git token. Access keys already cannot merge, reject or approve; the
  runner's key should go further and open only the task it is running.
- `claude -p` also runs the hooks and MCP servers a repository declares. A change to `.claude/`
  or `.mcp.json` is flagged in the review.

**Who pays.**

- Tasks you start can use your Claude plan, through a one-year token (`claude setup-token`).
  Today that draws on the plan's normal limits. Anthropic announced a change to this and paused
  it in June, so it can move.
- Tasks partners start should use an API key. The plan's limits assume one person's ordinary use,
  and Anthropic does not allow routing other people's requests through a personal plan.
- So: only the admin starts runs until an API key with a monthly cap exists.

## 8. Steps

| Step | What | Size | Done when |
|---|---|---|---|
| **1. Master rule and review loop** | The session record as a file type, the `trace` check, decisions in `concluir_tarefa`, the rule in the GUIDE and the MCP. «Pedir alteração» on Claude's work returns the task to Claude with the note. `pedir_esclarecimento`. One state per task, with who acts. Useful even without a runner. | M | Code without its artefacts cannot be merged; a task goes back and forth twice without rewriting its description |
| **2. Cloud session from the server, by hand** | Install, log in, GitHub App, one `claude --cloud` with no terminal attached. Then the MCP from the cloud. No code to write. | S | The session appears on claude.ai, its id comes back to the command line, and it reads a task through the MCP |
| **3. The button** | «Começar» sends the task and keeps the session's id and link; «Pedir alteração» and answers go to that session; the run on the task: steps, what was produced, rounds. Admin only. | M | 5 real tasks started from the platform: at least 3 merged within 2 rounds, all with their artefacts; one started from the phone |
| **4. New project** | Repository and folder created with the project. «Planear com o Claude». Approve the plan in one screen. | M | From notes to a first task ready to start, without opening Settings |
| **5. Clean up** | Remove what this replaces: the copied sentence and what is left of the old agent runtime (about 7,000 lines in `lib/agent-*` and `lib/orchestration-*`, after checking what is still called). | S | One way to start work |

Step 2 is the cheap test: it shows whether the platform can open sessions before any code is written.
If step 3 fails its test, stop there: the queue and the copied sentence still work.

## 9. Not known yet

- The cost and time of a typical task. Step 3 measures both.
- The command that runs each project's tests. Proposal: one line in `yourlab/project.md`; without it, the
  step says «sem testes» instead of passing.
- How strict `trace` should be on a tiny fix (a typo, a colour). Proposal: the session record is always
  required; the diagram only when a file or folder is new.
- Whether 11 decisions before code fits small work, such as a 390 € site. Proposal: a shorter list
  for small projects, decided in step 4.

## Sources

- [Run Claude Code programmatically](https://code.claude.com/docs/en/headless) ·
  [Authentication](https://code.claude.com/docs/en/authentication) ·
  [System requirements](https://code.claude.com/docs/en/setup)
- [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance) ·
  [Agent SDK with your plan](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan)
- [Cloud sessions](https://code.claude.com/docs/en/claude-code-on-the-web) ·
  [Cloud environments](https://code.claude.com/docs/en/cloud-environments) ·
  [Remote Control](https://code.claude.com/docs/en/remote-control) ·
  [Scheduled tasks](https://code.claude.com/docs/en/routines) ·
  [Self-hosted environments](https://code.claude.com/docs/en/self-hosted-environments)
