# Plan: the yourlab skills at work in every request

Draft, 2026-12-21. **Built 2026-12-21** — see «Built» at the end. Follows [claude-skills-plan.md](claude-skills-plan.md), which
built the skills and showed in evals that they work (0.95 with, 0.45 without). This plan makes sure
they are **loaded and used when real requests run**, and that the platform can prove it.

## 1. Where it stands (checked 2026-12-21)

| Where a request runs | Gets the skills? | Evidence |
|---|---|---|
| **Servidor** (container per task) | Yes, copied to `~/.claude/skills` each run | One test run after the deploy has them in its home. **Not yet shown that `claude -p` loads them or that Claude calls them**: no real task has run since |
| **Nuvem** (claude.ai routine) | **No.** Only if «Preparar o repositório» was clicked after 2026-12-18 | `agenda-marcacoes-kaua` has no `.claude/`; `digitalizemeunegocio` has `.claude/` without skills |
| **Any other Claude on the MCP** (this Mac, the server's shell, claude.ai chat with the connector) | **No.** Only if the plugin is installed there | Not installed on the Mac or on the server's shell |
| **Artefact edits through the MCP** (`guardar_artefacto`, no task) | Nothing points to the skills | `claude-mcp` text and the tool descriptions don't name them |
| **DeepInfra** («Resolver com IA») | The formats, yes (GUIDE.md built from the skills); the checklists, no | `lib/yourlab-skills.js` |

**What can go wrong:**
- `ler_tarefa` says «Siga a skill yourlab-build». A Claude without it reads a name and nothing else.
- A repository copy can fall behind the pinned version.
- Nothing records whether a run used a skill.

## 2. The idea

**The MCP carries the skills.** Every request already goes through the platform's MCP, so the skills
travel with it:

- **`ler_tarefa` says which skills this task needs**, worked out from its artefacts, code folders and
  title, with the version.
- **A new tool, `ler_skill`,** returns a skill's text (SKILL.md and its format) to any Claude that
  doesn't have it loaded.
- **Files on disk stay the fast path:** the container, the repository and the plugin. The MCP is the
  floor, so no request runs without the skills, whoever the client is.

**The platform records what was used:**
- each run keeps the skills Claude loaded (the `Skill` tool calls in the Servidor stream; on Nuvem,
  `ler_skill` calls and a field Claude reports in `concluir_tarefa`);
- the version it saw;
- the task shows it.

## 3. Steps

| # | What | Size | Done when |
|---|---|---|---|
| **1. Prove Servidor** | Run one of the 5 queued `[Servidor]` tasks. Read the stream: `Skill` tool calls, which skills. If `claude -p` does not load `~/.claude/skills`, mount the copy where it does (or pass `--plugin-dir` with the pinned copy laid out as a plugin) | S | A real Servidor run shows `yourlab:yourlab-build` (and the artefact skill it needed) in its stream |
| **2. Skills by task** | `ler_tarefa` returns `skills: { version, use: [...] }`: always `yourlab-build`, plus the artefact skill per path it points at (`lib/eval-cases.js` `skillOf` already maps paths → skills), plus the ones in `mayWriteIn`'s linked artefacts. The request text (`taskText`) names them: «Carrega yourlab-build e yourlab-diagram antes de começar» | S | The «Ver o que o Claude recebe» preview lists the skills for each task |
| **3. `ler_skill` on the MCP** | New core tool: `ler_skill(nome)` returns SKILL.md + format.md of the pinned version. `ler_tarefa`'s line becomes: «Se não tens a skill carregada, chama ler_skill». The `claude-mcp` text and `guardar_artefacto`'s description say: before writing an artefact, its skill (loaded, or `ler_skill`), then `validar` | S | A Claude with no plugin, on the MCP, completes the `nothing-to-do` and `code-with-artefacts` cases by calling `ler_skill` (new eval arm: plugin off, MCP mock with `ler_skill`) |
| **4. Nuvem stays current** | At «Começar» in Nuvem, the platform compares the repository's `.claude/skills/` with the pinned version. Missing or older → it writes the current copy in the same commit style as «Preparar o repositório», then fires. The Claude page shows per project «skills: 0.1.0 ✓ / desactualizadas» | S | Starting a Nuvem task on `agenda-marcacoes-kaua` leaves `.claude/skills/` at the pinned version, with no click on the Claude page |
| **5. Record what was used** | Servidor: `progressOf` already sees `Skill` tool calls → keep `run.skillsUsed` (names) and `run.skills` (version, already kept). Nuvem/other: count `ler_skill` calls per run, and `concluir_tarefa` gets `skills` (the ones it used). The task's «Sessões do Claude» line shows them; a run that wrote an artefact without its skill gets a warning line («escreveu um diagrama sem a skill yourlab-diagram») | S | The 5 `[Servidor]` and 5 `[Nuvem]` agenda tasks each show the skills they used |
| **6. «Testar» checks the skills** | The connection test asks Claude to list the yourlab skills it has (`confirmar_ligacao` gets `skills`). Missing ones turn the test amber with the fix («Preparar o repositório» for Nuvem; rebuild for Servidor) | S | «Testar» on agenda (both modes) is green only with all seven skills present |
| **7. Every Claude YourLab uses** | On the Mac and the server's shell: `claude plugin marketplace add yourlabpt/yourlab-skills` + `claude plugin install yourlab@yourlab-skills` (the server needs read access to the private repo). claude.ai chat: add the plugin at claude.ai/customize/plugins. «Ligar outro Claude» on the Claude page shows these two commands next to the MCP one | S | `claude plugin list` shows `yourlab` on both machines |
| **8. Measure in production** | Extend `scripts/compare-claude-modes.js`: per skills version and per «skill used / not used», share merged in the first round and `trace` failures. «Casos por avaliar» already turns reasons into cases | S | After the 10 agenda tasks: a table of with-skill vs without-skill runs |

Step 1 comes first and decides step 5's Servidor part. Steps 2 and 3 make every other path work even
where steps 4 and 7 haven't run.

## 4. Decisions taken here (change them if you disagree)

- **The MCP is the guarantee; files on disk are the fast path.** A Claude may lack the plugin; it never
  lacks the MCP, or it cannot do a task at all.
- **Nuvem updates itself at «Começar»** rather than asking for a click: it is the platform's own file in
  the repository, like `.mcp.json`, and one decision fewer for you.
- **Skills used are recorded from what Claude did** (tool calls) wherever possible, and from what it says
  only where the platform cannot see (Nuvem).
- **One pinned version** (`projects/vendor/yourlab-skills/VERSION.json`) for every path; a new skills
  version reaches the container on the next run, repositories on the next «Começar», and the MCP at once.

## 5. Not known yet

- Whether `claude -p` loads skills from `~/.claude/skills` in headless mode inside the container (step 1).
- Whether a claude.ai cloud session started by a routine loads `.claude/skills/` from a repository it
  clones (the docs say cloud sessions do; a routine is a cloud session) — confirmed by step 6's test.
- Whether the server can read the private `yourlab-skills` repository for `claude plugin install` (step 7);
  if not, install from the vendored copy with `--plugin-dir`.

## Built (2026-12-21)

1. **Servidor proven:** in the real `yourlab/claude-runner` image, headless `claude -p` lists all seven
   `yourlab-*` skills in its init event, from `~/.claude/skills` (what the runner already does); `--plugin-dir`
   works too and was not needed.
2. **Skills per task:** `ler_tarefa` returns `skills.use` (`lib/yourlab-skills.js` `forTask`: the method + the
   artefact skill of every path the task points at or changed + what its words ask for); the request text names them.
3. **`ler_skill`** (core MCP tool, `GET /api/projects/claude-skills/:name`, or per task to keep the read).
   `masterRule`, the `claude-mcp` text and `guardar_artefacto` point to it, with `validar`.
4. **Nuvem:** «Começar» compares `.claude/skills/` with the pinned copy, file for file, and writes it when it
   differs (a `skills` line on the run says so; a failure does not stop the session). The Claude page shows
   «no repositório ✓ / desactualizadas».
5. **Recorded:** `run.skillsAvailable` (init event), `run.skillsUsed` (Servidor `Skill` calls, `ler_skill`,
   `concluir_tarefa.skills`), `run.skillsMissing` with an «aviso» line when an artefact was written without its
   skill. The task's session line shows them.
6. **«Testar»:** the test session reports its yourlab skills; missing ones give the amber state «Sem as skills»
   with the fix per mode.
7. **Install:** the vendored copy carries `.claude-plugin/` (installable as a local marketplace); «Ligar outro
   Claude» shows the commands.
8. **Measure:** `scripts/compare-claude-modes.js` adds a table by skills used / not used.

## Review (2026-12-21, after the build)

Each step's «Done when» from §3, checked:

| # | Done when | State |
|---|---|---|
| 1 | A real Servidor run shows the skills in its stream | **Half.** The image's headless `claude -p` lists all seven at init; no queued `[Servidor]` task has run since, so no `Skill` call is on record yet |
| 2 | «Ver o que o Claude recebe» lists the skills per task | Built (`forTask`, tests in `change.test.js`) |
| 3 | A Claude with no plugin completes `nothing-to-do` and `code-with-artefacts` by calling `ler_skill` | **Proven.** `yourlab-skills/mcp-floor/` (eval-only plugin: a stand-in for `ler_skill`, no skills), 3 runs per arm: **0.98** with `ler_skill`, 0.64 with nothing; `ler_skill yourlab-build` called in 6/6 runs; `code-with-artefacts` 1.00 ×3 against 0.40–0.60. In CI with the main suite |
| 4 | Starting a Nuvem task on `agenda-marcacoes-kaua` leaves `.claude/skills/` pinned | Built; waits on the first Nuvem «Começar» |
| 5 | The 5 + 5 agenda tasks each show the skills they used | Built; waits on those 10 runs |
| 6 | «Testar» green only with all seven skills | Built; not yet clicked on agenda in both modes |
| 7 | `claude plugin list` shows `yourlab` on the Mac and the server | **Not done:** install commands only shown, not run |
| 8 | A with-skill vs without-skill table after the 10 agenda tasks | Script built; waits on the runs |

**Left, in order:** run the 10 queued agenda tasks (5 Servidor, 5 Nuvem) — that closes 1, 4, 5 and 8 at once;
«Testar» on agenda in both modes (6); install the plugin on the Mac and the server (7); add the
`CLAUDE_CODE_OAUTH_TOKEN` secret on yourlab-skills so CI runs the suite and the floor.

Unrelated to this work: 3 failing unit tests in digitalizept (`lead process — instruções e demo`,
`no-image boilerplates`, `etapa + resultado tags`); the skills commits do not touch those files.
