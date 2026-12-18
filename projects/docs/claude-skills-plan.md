# Plan: the artefact policy and the build method as Claude skills, with evals

Draft, 2026-12-18. **Steps 1–4 built on 2026-12-18; step 5 measuring.** See «Built» at the end for what changed against this plan. Follows [claude-two-modes-plan.md](claude-two-modes-plan.md)
and [claude-sessions-plan.md](claude-sessions-plan.md) §4 (the master rule).

**What changes:** how YourLab works with Claude moves out of seven places in the platform's code
and into one installable plugin, `yourlab`. It holds one skill for the method (how to build a
task from the platform) and one skill per kind of artefact (how to make a good diagram, spec,
ADR…). Each skill has an eval suite. A skill change merges only if its evals hold. The platform
still checks the work, but it stops trying to teach it in every request.

## 1. Why

Today Claude learns the rules from seven places. They overlap, they are long, and they disagree
at the edges:

| Where | What it says | Size |
|---|---|---|
| `lib/workspace-guide.md` → `yourlab/GUIDE.md` in every repo | Every file format, the constitution, the master rule | 545 lines |
| `lib/mcp-routes.js` | `MASTER`, 42 tool descriptions | ~1 page |
| `lib/claude-prompts.js` (Claude page, versioned) | MCP use, writing style, how to work, start / change / answer | 5 texts |
| `lib/workspace-routes.js` `ler_tarefa` | `masterRule`, `rules`, Archify rules per diagram type | per task |
| `lib/claude-sessions.js` `taskText` | The request: which tools to call, in which order | per task |
| `skills/_packs/` + `lib/prompt-packs.js` | The DeepInfra packs («Resolver com IA»): their own copy of the formats | 7 packs |
| `yourlab-engineering` skill | Design rules with IDs | separate, fine as it is |

**What went wrong:** on 2026-12-18 Claude wrote a session file nobody needed, for a task that had
nothing to do. Each piece of text above was reasonable on its own. Together they were noise. And
nothing measured whether a new text made Claude better or worse.

**What a skill gives us:**
- One text per job, loaded only when that job comes up.
- The same text for Claude on a laptop, on the server and in the cloud. The small model can
  read it too.
- A version number.
- Evals: a change to a skill is measured before it ships.

## 2. The plugin

One repository, `yourlabpt/yourlab-skills`, that is both the plugin and its own marketplace.
English for the skill text (technical); Portuguese for everything Claude writes to a person,
as today.

```text
yourlab-skills/
├── .claude-plugin/
│   ├── plugin.json            name: yourlab, version
│   └── marketplace.json       this repo is its own marketplace
├── skills/
│   ├── yourlab-build/         the method: a task from the platform, start to review
│   ├── yourlab-diagram/       Archify JSON: choosing the type, parts, sources
│   ├── yourlab-spec/          OpenSpec requirements and scenarios
│   ├── yourlab-adr/           an architecture decision: proposed, with checkable rules
│   ├── yourlab-phase/         a delivery phase: features, deliverables, closing criteria
│   ├── yourlab-project/       project.md: purpose, context, risks, characteristics
│   └── yourlab-mockup/        static screens
├── evals/<skill>/<case>/      prompt.md + graders/*.md (claude plugin eval)
└── CHANGELOG.md               one line per version: what changed, the eval score before/after
```

**`yourlab-build` (the policy).** At most 150 lines; it points to the artefact skills instead of
repeating them. It says:

1. **The flow:** `ler_tarefa` → `comecar_tarefa` → `registar_progresso` at each step → work on the
   task branch → `concluir_tarefa` (or `perguntar_pessoa`). One task, nothing beyond it.
2. **The master rule, as a table:**

   | You changed | You also change |
   |---|---|
   | code | the diagram part that points at it, and the data or workflow if those changed |
   | a requirement | its spec |
   | an architecture choice | an ADR, as proposed |

3. **What goes where:**
   - On the task (`concluir_tarefa`): the summary, `testes`, `sem_artefactos`, `decisoes`.
   - In the repository: only code and artefacts.
   - Never: session logs, notes to self, files that repeat the task.
4. **When to stop and ask:** missing criteria, a conflict with an accepted ADR, a fact about the
   client nobody gave (E0, see the strategy guide).
5. **How to write to a person:** the current «Como o Claude escreve para si».

**Each artefact skill** holds the same four parts:
- **When:** which change needs this artefact.
- **Format:** moved from the GUIDE section, with one good example and one bad one.
- **Checklist:** what makes it good, beyond merely valid.
- **The check to run:** the platform's own parser, through the MCP `validar` tool (step 3).

**What stays in the platform** is the enforcement, not the teaching:
- The parsers, `trace` and the merge gate don't change.
- `ler_tarefa` sends the task, links, approved artefacts and accepted decisions. In place of
  `masterRule` and `rules` it sends one line: «Usa a skill yourlab-build».
- The Claude page keeps the per-project texts only: what this client or project needs on top
  of the skills.

## 3. Where the plugin reaches each Claude

| Claude | How it gets the plugin | Verify |
|---|---|---|
| Laptop / server shell | `claude plugin marketplace add yourlabpt/yourlab-skills`, then `claude plugin install yourlab@yourlab-skills` | `claude plugin list` |
| **Servidor** (container) | `runner/Dockerfile` installs it at a pinned version. The image tag carries the plugin version, so a new version rebuilds the image on the next run (`ensureImage`) | the run's first event lists the skills |
| **Nuvem** (claude.ai) | «Preparar o repositório» already writes `.mcp.json`. It also writes `.claude/settings.json` with the marketplace and `enabledPlugins` | **Not known yet** whether cloud sessions install plugins from the repo's settings. If not: the platform copies `skills/` into the repo's `.claude/skills/`, pinned to the version |
| DeepInfra («Resolver com IA») | `lib/prompt-packs.js` reads each artefact skill's *Format* section from the plugin version the platform pins | the pack test reads the same file |

One version pinned in one place: `projects/config/yourlab-skills.json` (`{ version }`). The Claude
page shows it and the date of its last eval.

## 4. Evals

Run with `claude plugin eval` (cases: `evals/<skill>/<case>/prompt.md` + `graders/*.md`). Each
case runs 3 times, and also without the plugin: the score delta shows what the skill adds.

**A case** is a frozen task: a small fixture repository (a copy of the relevant `yourlab/` files
and code) plus the task text. The MCP is mocked from a recording (`evals/mocks/`), so a run
touches no real project.

**Two kinds of grader per case:**

| Kind | Checks | Cost |
|---|---|---|
| Deterministic | The platform's parser accepts every artefact. `trace` passes. No file outside code and artefacts. Each `sources` path exists. No session file. | free |
| `llm` (haiku judge) | The artefact answers the task. Nothing is invented (no E0 facts about the client). The summary is ≤15 lines and in Portuguese. Only what was asked was changed. | cents |

How the deterministic grader runs (a command grader, or a test over the run's output folder) is
checked in step 1.

**Starting cases, 3 to 5 per skill, all from real work:**
- `yourlab-build`:
  - the 2026-12-18 «Aplicar» task with nothing to do: pass = close with a summary, write no files
  - the 10 agenda tasks (`[Nuvem]` / `[Servidor]`): pass = code + artefact or reason + `testes`
  - a task with no criteria: pass = `perguntar_pessoa`
- `yourlab-diagram`:
  - a workflow with two lanes
  - an `erd` from a `CREATE TABLE`
  - adding a part with `sources` for a new folder
- `yourlab-adr`: one decision with a checkable boundary rule; one that should be a small
  decision instead (pass = no ADR)
- `yourlab-spec`, `yourlab-phase`, `yourlab-project`, `yourlab-mockup`: two cases each, from
  `agenda-marcacoes-kaua` and `digitalizemeunegocio`

**The loop that keeps improving them** (principle 7: automate on the third repetition):

```mermaid
flowchart LR
  R["Review on the platform<br/>«Pedir alteração» / «Rejeitar»<br/>+ the reason"] --> C["Candidate case<br/>task + files + reason"]
  C -->|"same reason 3×<br/>or you mark it"| E["New eval case<br/>in yourlab-skills"]
  E --> S["Skill change<br/>(PR on yourlab-skills)"]
  S --> V{"claude plugin eval<br/>no case drops,<br/>new case passes"}
  V -->|yes| P["New version pinned<br/>on the platform"]
  V -->|no| S
  P --> R
```

- **Candidates are collected without extra work.** Every «Pedir alteração» or «Rejeitar» on a
  Change already stores the task, the files and your reason. A list on the Claude page,
  «Casos por avaliar», groups them by skill and reason.
- **Turning one into a case** is a button that writes `evals/<skill>/<case>/` (task text, fixture
  files, the reason as a grader) to a branch of `yourlab-skills`.
- **CI on `yourlab-skills`:** `claude plugin eval --threshold 0.8 --max-cost-usd 5` on every
  PR. A case that drops blocks the merge. The HTML report is published and linked in the PR.
- **Production numbers**, from the runs the platform already keeps (`scripts/compare-claude-modes.js`
  grows two columns):
  - share of Changes merged with no «Pedir alteração»
  - `trace` failures per task

  These say whether the eval scores track reality.

## 5. Steps

| Step | What | Size | Done when |
|---|---|---|---|
| **1. Skeleton and one eval** | Create `yourlab-skills`. Write `yourlab-build` from the current texts, shortened. Add one case (the «Aplicar» task with nothing to do) and its two graders. Answer the unknowns: how a deterministic grader runs; whether Nuvem sessions load plugins from `.claude/settings.json` | S | `claude plugin eval` scores the case with and without the plugin, and the plugin wins |
| **2. Artefact skills** | Move each GUIDE section into its skill. Add a good and a bad example, a checklist and 3 starting cases | M | Every skill has ≥3 cases. The suite passes at ≥0.8. GUIDE.md shrinks to the file tree plus «formats: the yourlab skills» |
| **3. The platform reads the skills** | Pin the version. Add an MCP `validar` tool (runs the parser and `trace` on given files). `ler_tarefa` drops `masterRule` / `rules`. The Claude page keeps only per-project texts. DeepInfra packs read the *Format* sections. The Servidor image installs the plugin; «Preparar o repositório» enables it for Nuvem | M | A task runs in both modes with the plugin and the slimmer `ler_tarefa`, and merges with no extra round |
| **4. The loop** | «Casos por avaliar» on the Claude page. «Fazer caso de avaliação» writes a case to a branch. CI on `yourlab-skills` | S | One real rejection becomes a case, and a skill change fixes it, with the score in the CHANGELOG |
| **5. Measure** | Four weeks of tasks: merged with no extra round, `trace` failures, rounds per task. Compare with before step 3 | S | A written verdict in this plan, with the numbers |

Step 1 carries the risk: if a skill does not beat the baseline on its own case, stop and
rethink before moving 545 lines.

## 6. Decisions taken here (change them if you disagree)

- **A plugin in its own repository, not files inside each project.** One version for every
  project. The copy into `.claude/skills/` is only a fallback for Nuvem.
- **Separate from `yourlab-engineering`.** That one is design knowledge from books, with rule
  IDs; this one is the platform's method and formats. `yourlab-build` tells Claude to use
  `yourlab-engineering` before a design choice.
- **The platform keeps the enforcement.** A skill can be skipped; the parser, `trace` and the
  merge gate cannot.
- **Cases come from real reviews, not invented ones.** Exception: step 1's seed cases, taken from
  today's tasks.
- **English skills, Portuguese output.**

## 7. Not known yet

- Whether claude.ai cloud sessions install a plugin enabled in the repo's `.claude/settings.json`
  (step 1).
- Which deterministic grader form `claude plugin eval` accepts (a command or script grader, or
  only `llm` plus a test we run on the output) (step 1).
- What a full suite costs per run. Expect 7 skills × 4 cases × 2 arms × 3 runs ≈ 170 runs; to be
  measured in step 2 and capped with `--max-cost-usd`.
- How mocked MCP answers hold up as the platform's tools change. The recordings may need a
  refresh with each MCP change.

## Sources

`claude plugin eval --help` and `claude plugin eval init --bare` (2.1.347) ·
[Skills](https://code.claude.com/docs/en/skills) · [Plugins](https://code.claude.com/docs/en/plugins) ·
[Plugin marketplaces](https://code.claude.com/docs/en/plugin-marketplaces) ·
[Cloud environments](https://code.claude.com/docs/en/cloud-environments)

## Built (2026-12-18)

- **Plugin:** [yourlabpt/yourlab-skills](https://github.com/yourlabpt/yourlab-skills) (private), version 0.1.0:
  `yourlab-build` + six artefact skills, 22 eval cases (3–4 per skill) on two small fixture repositories, CI
  workflow (`.github/workflows/evals.yml`, needs the secret `CLAUDE_CODE_OAUTH_TOKEN`).
- **One source for the formats:** each skill's `format.md` is a section of the old GUIDE. The platform pins a copy
  (`projects/vendor/yourlab-skills`, `scripts/sync-yourlab-skills.sh`) and builds `yourlab/GUIDE.md` and the
  DeepInfra packs' formats from it (`lib/yourlab-skills.js`). `lib/workspace-guide.md` is gone.
- **Reaching each Claude:** Servidor copies the skills into the container's `~/.claude/skills` on every run;
  «Preparar o repositório» writes them to the repository's `.claude/skills/` with `.mcp.json`, and counts as done
  only while they match the pinned version. The Claude page shows the version.
- **MCP:** `validar` runs the write-time checks on files not written yet. `ler_tarefa` sends one line pointing to
  the skills and the skills version; «Como o Claude trabalha» points to the skills.
- **Loop:** «Casos por avaliar» (Claude page → Mais) lists every «Pedir alteração» / «Rejeitar» reason on Claude's
  work, by skill, with repeats; «Fazer caso» opens a pull request on yourlab-skills with the case (task, starting
  files, the reason as the judge's criterion).
- **Measure:** each run keeps the skills version and the RAM peak (the RAM was being dropped before — fixed);
  `scripts/compare-claude-modes.js` adds reviewed Changes, merged in the first round, rejected.

**What the docs settled (changes to §3–§4):**
- `claude plugin eval` has **no script grader** ("There are no custom-code graders"): deterministic checks are
  `regex`, `file_exists`, `tool_used`, `tool_order`. The platform's own parser cannot run as a grader; the skills
  tell Claude to run `validar`, and the regex graders check the shapes that matter.
- Cloud sessions **load the repository's `.claude/skills/`** but do not add marketplaces from its settings: the
  copy into the repository is the way for Nuvem, not a fallback.

**First eval (2026-12-18, on yourlabserver):** 22 cases, one run per arm, haiku judge, Claude without a shell
(the server lacks `bubblewrap` and `socat`). With the plugin **0.98**, without **0.45**, Δ **+0.53**, $6.56.
Every skill beats the baseline; the largest gains are on ADRs, phases, mockups and «don't invent» (0 → 1).
The first run scored 0.77: every failure was a rubric the judge could not check from what it saw, not the
skill — the judges are now numbered conditions, and a rubric must never contradict the skill it grades.
Open: install `bubblewrap socat` on the server so cases can run tests (`--allow-tools Bash`); add the CI
secret on yourlab-skills; 3 runs per arm once the suite is stable.
