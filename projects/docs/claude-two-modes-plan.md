# Plan: Claude in two modes — on the server, or in the cloud

Draft, 2026-12-18. **Steps 1–4 are built; 5 is measuring (2026-12-18): each Servidor run now keeps its RAM peak, and `node scripts/compare-claude-modes.js` on the server prints the table; the 5 + 5 tasks are not run yet.** Checked on the server on 2026-12-18: «Testar» in Servidor mode passed in 32 s, and a real task on `agenda-marcacoes-kaua` ran in 24 s for $0.17, pushed its branch and ended in review, with no step outside the platform. Follows [claude-sessions-plan.md](claude-sessions-plan.md) (cloud mode, built) and
[claude-sessions-setup.md](claude-sessions-setup.md) (how to link a project).

**What changes:** each project picks how its tasks run. **Nuvem** is what exists today. **Servidor**
is new: the platform runs Claude Code itself, in a container on the YourLab server, inside a copy of
the repository. Both modes take the same task, follow the same instructions, report the same
progress and leave the same artefacts in `yourlab/`. The Claude page shows every instruction Claude
gets, including a new one for **how Claude writes to you: short and simple**.

## 1. Why a second mode

Measured on 2026-12-18: one headless `claude -p` run on the server peaked at **172 MB** of RAM and took
3 s, with 2.6 GB free. The model runs at Anthropic either way; locally it is only a Node process
that reads files, runs commands and sends the conversation. The old "4 GB" was Anthropic's
recommended machine, not a session's use.

| | Nuvem (today) | Servidor (new) |
|---|---|---|
| Where the work runs | Anthropic's machine, cloned from GitHub | A container on the YourLab server, in a worktree |
| Setup per project | Scheduled task, trigger, `.mcp.json`, allowed domain, network secret | None: the repository is already linked |
| Reaches the platform | Over the internet, through the proxy | `127.0.0.1`, a one-run key |
| Next round (change, answer) | A new session that re-reads everything | **The same session** (`--resume`): Claude keeps its context |
| Progress | What Claude reports through the MCP | Every step, live, from the stream + what Claude reports |
| Who pays | The claude.ai account of the scheduled task | The account logged in on the server |
| Load on the server | None | One run at a time, capped at 1.5 GB and 2 CPUs |
| Good for | Heavy builds and tests; working from the phone | Everyday tasks; anything needing context across rounds |

## 2. One contract, two ways in

Nothing about *what* Claude does depends on the mode. Both receive the same request
(`taskText`, already in `lib/claude-sessions.js`) and work only through the same MCP tools:

```mermaid
flowchart LR
  T["Task: «Começar»"] --> M{"Project mode"}
  M -->|Nuvem| C["POST to the trigger<br/>session on claude.ai"]
  M -->|Servidor| L["Queue → container<br/>claude -p in a worktree"]
  C -->|"MCP over HTTPS"| P["Platform MCP<br/>ler_tarefa · registar_progresso · concluir_tarefa"]
  L -->|"MCP on 127.0.0.1"| P
  P --> R["Task run: steps, log, artefacts"]
  C -->|"push claude/… branch"| G["GitHub"]
  L -->|"runner pushes yourlab/t-… branch"| G
  G --> V["Review: code + artefacts + session record"]
```

- **Same instructions.** `ler_tarefa` returns `instructions` (the Claude page's texts) and the master
  rule, in both modes.
- **Same artefacts.** The master rule and the `trace` check are unchanged: code arrives with its
  `yourlab/` artefacts and the session record on the same branch, or it cannot be merged.
- **Same review.** Both end in `concluir_tarefa` → «Para rever» → merge, change or reject.

## 3. The instructions, all on the Claude page

Today the page has four texts (how Claude works, start, change, answer) plus the MCP text. Two
additions:

1. **«Como o Claude escreve para si»** — new, versioned like the others, sent in both modes (inside
   `instructions`, and as `--append-system-prompt` in Servidor). Starting text:

   > Escreve para quem não viu o trabalho, em português de Portugal. Começa pelo resultado numa
   > frase. Depois, no máximo cinco pontos curtos: o que mudou, onde, como se confirma. Sem jargão;
   > se um termo técnico for preciso, explica-o em meia frase. Perguntas: uma de cada vez, com as
   > opções e a que recomendas. Nunca mais de 15 linhas.

   It governs everything a person reads: `resumo` in `concluir_tarefa`, questions, progress notes,
   the session record's summary.
2. **«Ver o que o Claude recebe»** — per project and mode, the exact text assembled for the next
   session: request + MCP text + instructions + writing style + master rule. What you read is what
   is sent; nothing hidden in code.

The text pasted at claude.ai stays one fixed line (it only says to follow the request), so editing
here never means going back there.

## 4. Progress, the same in both modes

A new MCP tool, **`registar_progresso`** (`passo`, `nota`): Claude calls it at each step it starts
("a ler a tarefa", "a escrever o diagrama", "a correr os testes — 214 passaram"). In Servidor mode the
runner adds what it sees itself (tool calls, commands, cost, time) from the `stream-json` events.

The task shows one strip, whichever mode:

```text
Bloquear horas na agenda            Servidor · ronda 2 · a correr · 6 min      [Parar]
 ✓ Preparar         worktree yourlab/t-4f2a, a partir de main             4 s
 ● Claude trabalha  «a escrever o diagrama da agenda» · $0.31          3 min   ▸ registo
 ○ Testes · Artefactos · Verificações · Revisão · Juntar
```

In Nuvem the log lines are Claude's own notes plus a link to the session on claude.ai; in Servidor
they are the full stream (secrets masked), kept for the last 20 runs of each task.

## 5. Servidor mode, how a run works

1. «Começar» → the run is queued. **One at a time**; the others wait and say so.
2. The runner updates the platform's clone of the repository (`projects/workspaces/…`, through the
   GitHub connection the platform already has) and makes a worktree on `yourlab/t-…` from `main`.
3. It creates a **one-run access key** that can only reach this task, and starts:

   ```bash
   docker run --rm --memory=1500m --cpus=2 --network=bridge \
     --add-host=host.docker.internal:host-gateway \
     -v <worktree>:/work -w /work -e CLAUDE_CODE_OAUTH_TOKEN \
     yourlab/claude-runner \
     claude -p "<taskText>" --output-format stream-json --verbose \
       --mcp-config '{"mcpServers":{"yourlab-sessao":{"type":"http","url":"http://host.docker.internal:<port>/api/projects/mcp","headers":{"Authorization":"Bearer <one-run key>"}}}}' \
       --append-system-prompt "<writing style>" \
       --permission-mode acceptEdits --allowedTools "<list>" --max-turns 80
   ```

4. Each event updates the run (step, last action, minutes, cost, session id).
5. When Claude ends: the runner checks the master rule, **pushes the branch itself** (Claude never
   holds the Git token), and calls the existing `done` route. Same checks, same review.
6. «Pedir alteração» or an answer → `claude -p "<what changed>" --resume <session id>` in the same
   worktree: same context, same branch.
7. Limits: 30 min per run, `--max-turns 80`, a monthly cap per project; past it, the run stops and
   the task says «Precisa de si».

**Isolation.** The container sees only the worktree. Not the platform's `projects/data`, its `.env`,
other clients' repositories or the Git token. The key expires when the run ends. The image is
small (Node + Claude Code + git); repositories with heavier needs use Nuvem.

**Login.** One Claude account for the server, given once on the Claude page as a long-lived token
(`claude setup-token`), encrypted like the trigger token. Today that is the server's other email
account. Tasks started by partners stay admin-only until an API key with a monthly cap exists
(a personal plan is for one person's own use).

## 6. Setup, per mode, on the Claude page

| | Nuvem | Servidor |
|---|---|---|
| Once for the platform | — | Choose «Servidor · aqui», run `claude setup-token` on the server, paste, «Guardar e testar». The image builds on the first run |
| Per project | The three steps that exist today | Choose «Servidor». Nothing else |
| Test | «Testar a ligação» (a session that calls back) | «Testar» runs a one-turn session in the container, in a clone of the repository: login, Git access and MCP, in ~30 s |
| Switch mode | Per project, any time; a running task finishes where it started |

## 7. Steps

| Step | What | Size | Done when |
|---|---|---|---|
| **1. Instructions in one place** | «Como o Claude escreve para si», «Ver o que o Claude recebe», mode field per project (Nuvem by default) | S | The page shows the exact text of the next session, and summaries come back in ≤15 lines |
| **2. Progress in both modes** | `registar_progresso`; the run strip on the task reads from it | S | A cloud task shows its steps on the platform, not only on claude.ai |
| **3. Servidor runner** | Queue, worktree, one-run key, container, stream → run, push by runner, `--resume` for rounds, limits | M | 3 real tasks on `agenda-marcacoes-kaua` merged, each with its artefacts, one with 2 rounds in the same session |
| **4. Setup and test for Servidor** ✓ | Token inside «Servidor · aqui» on the Claude page; the image builds itself on the first run (no button: 46 s, the run says «a preparar»); «Testar» runs in a clone of the repository, so it proves login, Git access and MCP | S | A new project runs a task in Servidor mode with no step outside the platform |
| **5. Compare** | 5 tasks per mode: time, cost, rounds, RAM peak. `node scripts/compare-claude-modes.js` reads them from the tasks' runs (cost only in Servidor: the cloud does not report it; both modes draw on a plan, so it is the API-equivalent) | S | A written choice of default mode, with the numbers |

Step 3 is the only one with real risk. If a run starves the site (RAM or CPU), lower the container
limits before anything else; if it still does, Servidor stays off and Nuvem is the only mode.

## 8. Decisions taken here (change them if you disagree)

- **Docker, not a second Linux user**, for isolation: already installed, one flag for memory and CPU,
  nothing of the platform visible.
- **One run at a time** on the server. More only after step 5 shows the RAM.
- **The runner pushes, never Claude.** Same as the master rule: the platform checks before it ships.
- **Nuvem stays the default** until step 5 says otherwise.
- **English for code and this plan; Portuguese for everything Claude writes to a person.**

## 9. Not known yet

- The RAM of a real task (reading code, running `npm test`), not a one-line prompt. Step 3 measures it.
- Whether `--resume` keeps working after the container is recreated: the session lives in
  `~/.claude` of the container, so it must be a volume. Checked in step 3.
- How the server's plan limits hold with several tasks a day. Step 5 says.

## Sources

[Headless mode](https://code.claude.com/docs/en/headless) ·
[Authentication / setup-token](https://code.claude.com/docs/en/authentication) ·
[MCP config](https://code.claude.com/docs/en/mcp) ·
[Routines](https://code.claude.com/docs/en/routines) ·
[Cloud environments](https://code.claude.com/docs/en/cloud-environments)
