# yourlab/ — how this project documents itself

This folder is the single source of truth for everything written about this project.
Any person or AI may edit it. The YourLab platform only **reads** it: it re-reads these
files on every sync, the same files always give the same result, and nothing else is
kept anywhere. Follow the shapes below exactly — a file the platform cannot read is
reported back with its path, its line and what to write instead.

The platform rewrites this `GUIDE.md` itself. Do not edit it here.

## The files

```
yourlab/
├── GUIDE.md                 this guide (platform-owned)
├── project.md               what the app is: purpose, client, context, risks
├── ideas.md                 ideas not decided yet
├── questions.md             open questions, and their answers once known
├── phases/NN-name.md        one file per fase, NN = delivery order (01, 02, …)
├── diagrams/name.json       one diagram per file, in Archify's format (older ones: name.mmd, Mermaid)
├── decisions/NNNN-name.md   one architecture decision (ADR) per file, numbered in order
├── database.md              entities and their fields (older; now an `erd` diagram)
├── workflows/name.md        one workflow per file (older; now a `workflow` diagram)
├── sessions/date-name.md    what one task's work left behind, one file per task
├── mockup/name.html         static screens; mockup/index.html is the first one
└── versions.md              approved versions of every artefact (platform-written)
openspec/specs/<capability>/spec.md   requirements, in OpenSpec format
```

Anything else inside `yourlab/` is ignored and reported. File and folder names are
lowercase, with words separated by `-`.

## Rules that apply everywhere

- Write in Portuguese (pt-PT), the way a person speaks. Headings stay exactly as shown.
- A block between two `---` lines at the top of a file holds `key: value` pairs, one per
  line. No nesting, no quotes, no lists inside it.
- A field inside a section is a bullet: `- Chave: valor`.
- Change what is true; delete what stopped being true. Never keep two versions of the
  same fact in two files — each fact has exactly one home, listed below.

## The constitution: code and artefacts change together

**The master rule.** Work always leaves its artefacts. Code, requirements and decisions
arrive with the documents that describe them, on the same branch, in the same review. The
platform checks it and does not merge a Change without them:

| When an AI… | It also writes, on the same branch |
|---|---|
| writes or changes code | the diagram part for it (`sources`), and the workflow or the data when steps, tables or fields changed |
| creates or changes a requirement | `openspec/specs/<capability>/spec.md`, naming the code that does it |
| takes a decision | `decisoes` in the MCP call: the architecture ones become a proposed ADR; every one goes in the session record |
| cannot decide | `perguntar_pessoa`: the task waits, and the question and its answer are kept in `questions.md` |
| finishes a task | its session record, always: `yourlab/sessions/<date>-<task>.md` (below) |

What blocks a merge: no session record for the task; a record that does not say what code
changed; code changed and no artefact, without saying why; a new source file no diagram part
points at; a new table missing from the data; decisions stated and a record that says none.

These files describe the code, and the code does what these files say. Neither is
allowed to drift. Every change, by a person or by any AI, follows the same rules.

**The links.** A part of an Archify diagram points at the folder that implements it with
`"sources": [{ "path": "src/folder" }]` (an older Mermaid node: `%% code: Node = src/folder`);
a workflow does it with `- Código: src/folder`. Those are the only bridge between
drawings and code. Keep them when you edit.

**After you change code** (in the same commit):

1. Find what describes it: search `yourlab/` for the folder you touched —
   `grep -rn "src/folder" yourlab/`.
2. Update each artefact that is no longer true: the workflow's steps, the diagram's
   nodes and arrows, the requirement in `openspec/specs/<capability>/spec.md` (and its
   scenarios when behaviour changed), `database.md` when a table or field changed.
3. A new folder of code gets a part in a diagram with its `sources`. A deleted folder
   loses its part (or its `sources` entry).
4. Something you could not decide goes to `questions.md` as an open question — never a
   guess written as fact.

**After you change an artefact:** change the code in the linked folders in the same
commit, or leave the code alone and say so in the commit message (`yourlab: … — código
por fazer`). The platform turns that into a task.

**Who writes what.** The platform's own AI is a small model: it writes text, small
diagrams and documentation read from the code — never code. Code is written only by
Claude Code, through the MCP below, with the whole repository and the task in front of it.
The flow:

1. A person edits a diagram or a document on the platform and saves it.
2. The save leaves a task with the diff, and the small model writes into it a *plan of
   impact*: which other artefacts and which parts of the code the change touches.
3. The person reviews the task and adds the detail it needs, in words.
4. «Pôr na fila do Claude Code» queues it. When the pile is ready, one prompt hands it all to
   Claude Code: `fila_claude`, then each task in order.
5. Claude writes each task's code and artefacts on the task's branch; a person reviews and
   merges, or asks for a change: the task goes back to the queue with the note, same branch.

**Through the MCP, not git.** When the YourLab MCP is connected (server `yourlab`, added
in Claude with the platform URL and an access key from Conta → Claude), every document and
diagram here is changed through it — no clone, no commit, no push:

| Tool | Does |
|---|---|
| `listar_projectos` | the projects you can reach, with their id and repository (`owner/name`) |
| `ler_projecto` | where to start: the files of `yourlab/` and `openspec/specs/`, what the platform cannot read in them, whether this guide is outdated, the diagram types (`sincronizar: true` re-reads the repository after a push) |
| `ler_artefacto` | one file, whole, with its `sha` |
| `guardar_artefacto` | one file, whole, in place of the old one — send the `sha` you read |
| `actualizar_guia` | writes the current `GUIDE.md`, and `AGENTS.md`, `CLAUDE.md` and the starting folder where missing |
| `verificar` | what no longer matches: format, links to code, stale artefacts, broken ADR rules |
| `fila_claude` | the tasks a person queued for Claude Code, with their plan and detail |
| `comecar_tarefa` · `perguntar_pessoa` | say a task started; ask a person what the task does not say |
| `listar_tarefas` · `ler_tarefa` · `escrever_ficheiros` · `concluir_tarefa` | code, and changes that touch code, through a task |

Every tool takes `projeto`: the id, the name, or the repository as `git remote` gives it —
so inside a working copy, the project is the one whose repository is this one. The loop: `ler_projecto` → `ler_artefacto` → edit → `guardar_artefacto` → `verificar`, and
fix what it lists. A save is refused, with the reason, when the file mistakes the format, a
diagram cannot be drawn, an accepted ADR's `status` or decision is changed, or someone
saved the file after your read (read it again, re-apply, save). A save commits to the main
branch the way the platform's own editor does, and leaves one task with the diff and what
it puts in doubt: a person reviews it there, and approves the new version. `GUIDE.md` and
`versions.md` are the platform's and cannot be saved. Code is never written this way.

**Size of a change.** One-artefact changes go through the platform or the MCP; code, small or big, through Claude Code. Bigger
changes — a refactor, many modules at once — are done locally (by a person or a local AI)
on a working copy, following the rules above, then pushed; the next sync reads them.

**No code an AI writes reaches the main branch on its own.** The platform writes an AI's
code to the task's branch, `yourlab/t-<task>` (a *Change*), and opens a pull request when it
can. A person reviews it — the files, the checks, the CI, the decisions — and merges it, asks
for another round on the same branch, or rejects it. An AI working in a local copy does the
same: it pushes a branch of its own (never the main one) and names it when it closes the
task. Proposed ADRs and artefact saves are the exception: they go to the main branch at once,
because a proposal or a document changes no running code, and a person rules on each from
its task.

**Before you commit,** if the YourLab command is available, run it on the repository:
`node <platform>/bin/yourlab.js check .` — it lists format errors, links to folders that
do not exist, folders nobody drew, and artefacts whose code changed after them. Fix
what it lists, or say in the commit message why not.

**Commit messages.** Artefact-only commits start with `yourlab:`. Code commits name the
artefacts they updated, or say `artefactos por actualizar` when they did not.

## The line: objectives first, code last

Engineers set the objectives and the architecture; an AI builds from what they approved.
So the artefacts are written in an order, and each step is reviewed and approved before
the next one leans on it:

1. **Objetivos** — `project.md` (purpose, success, the 3 characteristics, what is deferred)
2. **Requisitos** — `openspec/specs/*/spec.md`
3. **Arquitectura** — `diagrams/*` that answer how the system is built
4. **Decisões** — `decisions/*` (the architecture decisions, ruled on one by one)
5. **Dados** — `diagrams/*.json` of type `erd` or `dataflow` (or the older `database.md`)
6. **Workflows** — `diagrams/*.json` of type `workflow` or `lifecycle` (or the older `workflows/*.md`)
7. **Fases** — `phases/*`
8. **Mockup** — `mockup/*`
9. **Código** — built from the approved steps

**Versions.** Every save is a git commit: that is the revision history. An *approved
version* (v1, v2, …) is one revision a person fixed, recorded as a row of
`versions.md` (artefact, version, content hash, commit, date, who, note). The platform
writes that file when someone presses «Aprovar»; never edit it by hand.

**States.** A file is *incompleto* while a section the step needs is missing (it says which); a *rascunho* until approved; *aprovado* while its text is an
approved version; *alterado* once edited after its approval (the change waits for a new
approval); *por rever* when an earlier step was approved again or changed after it.

**For an AI:** approved artefacts are fixed. Build from them; never change one to make
your work fit. When one must change, leave it and say so as a decision — what, why,
which files — and a person rules on it. Every choice the request did not fix is a
decision too: list them all with your change.

## project.md

```markdown
---
name: City Pass
client: Impakta
type: ideia
stage: requirements
---

## Propósito
One paragraph: why this app exists and for whom.

## Contexto
What someone joining needs to know: the business, the constraints, what exists already.

## Riscos
- One risk per bullet.

## Assunções
- One assumption per bullet.

## Sucesso
- One measurable result per bullet: what is true, for whom, by when.

## Características
- Simplicidade (implícita): orçamento fechado e primeira versão em 4–6 semanas — cada módulo novo tem uma decisão «porque não uma ferramenta que já existe?»
- Disponibilidade: as reservas chegam a qualquer hora — o site responde 99% do mês, medido por um alerta

## Adiado
- Postgres em vez de SQLite: mais de 20 escritas por segundo, medidas
```

- `type`: `ideia` (new build), `resgate` (rescue an existing codebase), `consolidacao`
  (bring scattered work into one system) or `interno` (YourLab's own tools).
- `stage`: where the project is now — one of `idea`, `discovery`, `requirements`,
  `architecture`, `roadmap`, `implementation`, `validation`, `delivery`, `operations`.
- `## Propósito` is required. The others may be left out, but the step *Objetivos* stays
  *incompleto* — and cannot be approved — until `## Sucesso` and `## Características` exist.
- `## Características`: the qualities the architecture must hold, **at most 3** — the ones that
  weigh most. Each bullet is `Nome: porquê — como se verifica`. Mark `(implícita)` the ones the
  client never said but expects; a new project starts with the three every YourLab project holds
  (closed budget, 4–6 weeks, the client owns and runs it). Confirm, replace or drop them.
- `## Adiado`: decisions left open on purpose, each `Decisão: o que obriga a decidir`. When that
  happens, the decision is taken and written down; until then, nothing depends on it.

## ideas.md

```markdown
## Pagamento com MB Way
- Estado: a explorar
Why it might matter, in a few lines.
```

One `##` section per idea. `Estado`: `nova`, `a explorar`, `aceite` or `rejeitada`.
An accepted idea becomes a feature in a fase; then delete it here.

## questions.md

```markdown
## Quantas pessoas podem usar o mesmo cupão?
- Para: cliente
- Estado: respondida
- Resposta: Até 6 pessoas por cupão.
```

One `##` section per question, the question itself as the heading. `Para`: `cliente`
or `equipa`. `Estado`: `aberta` or `respondida`. An answered question keeps its
`Resposta` — that is how decisions stay traceable.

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

## sessions/date-name.md

What one task's work left behind: one file per task, updated by its later rounds. `ler_tarefa`
gives the path and this same skeleton. Every section is there and filled in.

```
---
task: witem_4f2a…
date: 2026-12-17
---

# Bloquear horas na agenda

## Pedido
O dono bloqueia horas de um dia, e deixam de se oferecer a clientes.

## Código
- `src/agenda/calendario.js` — `bloquear()`, nova

## Artefactos
- `yourlab/diagrams/agenda.json` — o bloco «Calendário» aponta para o ficheiro

## Decisões
- Um bloqueio é um registo na agenda, não uma tabela nova — usa o que já existe

## Requisitos
- FR-04.02

## Testes
- npm test — 214 passam
```

Nothing to say in a section is said: `- Nenhum: porquê` (`- Não corridos: porquê` for the tests).

## diagrams/name.json

One diagram per file, written in [Archify](https://github.com/tt-a1i/archify)'s JSON
format and drawn by the platform, which also edits it by hand: drag a part, pull a line to
another, double-click to create. Archify's own page is an optional view. Each file is one of Archify's ten types, chosen by
the question the diagram answers:

**Three sections, one board.** Architecture, data and workflows are all diagrams here, drawn
and edited the same way and linked to the code and the requirements the same way. The type
says which section a diagram is listed in:

- **Dados** — `erd` (the tables) and `dataflow` (where the data goes).
- **Workflows** — `workflow` (a process, or how a person uses the app: one lane per actor,
  e.g. «Utilizador» and «Aplicação») and `lifecycle` (the states of a thing).
- **Arquitectura** — every other type.

| diagram_type | Responde a |
|---|---|
| `architecture` | De que peças o sistema é feito, onde corre cada uma e como falam entre si. Os níveis do C4 (contexto, contentores, componentes, implantação) são todos `architecture`: o título diz qual. |
| `workflow` | Um processo passo a passo: quem faz o quê, as decisões e as aprovações. |
| `sequence` | Uma conversa entre peças ao longo do tempo: o pedido, as respostas e os retornos. |
| `dataflow` | Por onde passam os dados (ou o dinheiro, ou os documentos), de onde vêm e quem os usa. |
| `lifecycle` | Os estados por que algo passa (uma encomenda, um pedido) e o que o faz mudar. |
| `erd` | As tabelas, os campos, as chaves e como se relacionam. |
| `class` | Os tipos do código, os seus membros e as relações entre eles. |
| `tree` | O que contém o quê, cada coisa com um só pai. |
| `timeline` | Quando cada coisa aconteceu. |
| `waterfall` | Para onde foi o tempo de um pedido, passo a passo. |

```json
{
  "schema_version": 1,
  "diagram_type": "architecture",
  "meta": { "title": "Contentores do City Pass", "output": "diagrama.html", "locale": "pt-PT", "quality_profile": "showcase" },
  "layout": { "mode": "auto" },
  "components": [
    { "id": "api", "type": "backend", "label": "API", "sublabel": "Node.js · as regras do negócio", "sources": [{ "path": "src/api" }] },
    { "id": "base", "type": "database", "label": "Base de dados", "sublabel": "SQLite", "sources": [{ "path": "src/db" }] }
  ],
  "connections": [{ "from": "api", "to": "base", "label": "lê e grava · SQL" }]
}
```

**Rules** (Archify's authoring defaults, in short):

- The file must pass Archify's schema for its type: no field the schema does not name.
  Before saving the platform checks the JSON, the ids, the types and that every line joins
  parts that exist, and says what to fix.
- `schema_version` is 1, except `lifecycle` (3) and `workflow` (2).
- A new `architecture` uses `"layout": {"mode": "auto"}` and leaves positions out:
  the platform places the parts.
- Every line between parts says what passes along it (`label`): the action, the
  protocol, the direction. Avoid «usa».
- The same part has the same `id` and name in every diagram.
- `sources` links a part to the repository: a folder or a file, relative to the root.
  Keep these when you edit: they are how the platform shows a part's code, verifies that
  it still exists, and writes code changes from a diagram change. Do not write
  `meta.repository`: the platform pins it to the clone's commit when it draws.
- Write in Portuguese (`meta.locale: "pt-PT"`); keep product, code and protocol names as
  they are.

**Size.** A diagram is read in one look: up to about a dozen parts. A bigger system is
drawn in layers — `contexto` → `contentores` → one diagram per container or area — and a
part opens the layer below it with `"drilldowns": [{ "href": "name.html", "label": "…" }]`
(the other diagram's file name, with `.html`); the diagram below names the one above with
`"meta": { "parentHref": "name.html" }`. Architecture, workflow, sequence, dataflow and
lifecycle diagrams take both.

**Positions.** Leave them out: the platform places the parts. When a person drags one, every
part's place is kept in `"meta": { "canvas": { "positions": { "id": [x, y] } } }`. Keep that
field when you edit; a new part left out of it is placed below the others. Remove it to
have everything placed again. (`canvas` is the platform's: Archify never sees it. Older files
may have Archify's fixed `pos` and `size` on each part; they are honoured.)

**Down to the code.** A part says which code it is in `sources`: folders, files, or one function
of a file (`{ "path": "src/agenda.js", "label": "criar()" }`) or route (`"label": "POST /api/x"`).
The platform reads the code to its functions and shows each block from the inside, level by
level, and marks where the drawing and the code disagree: code that does not exist, a line the
code does not show or has the other way round, code no block covers, fields a table lacks.
List all of a block's code, or its lines cannot be checked. A diagram of what is inside a part
says so itself: `"meta": { "parentHref": "componentes.html", "canvas": { "part": "agenda", "of":
[{ "path": "src/agenda" }] } }`. Keep `canvas` when you edit.

**Requirements.** A part says which requirements it carries in
`"meta": { "canvas": { "requirements": { "id": ["FR-01", "FR-03"] } } }` — on the board, «+ ligar
um requisito» in the part's panel. A step of a workflow, a table of an ERD and a box of an
architecture are tied to requirements the same way; keep the field when you edit.

A requirement reaches its function when its text names the code in backticks: `agenda.criar`
(file and function), `POST …/agenda/bloquear` (a route by its end), or when the code cites its
id in a comment (`// FR-04.02`). Write requirements and code this way.

## diagrams/name.mmd (older diagrams)

Diagrams written before Archify stay readable as Mermaid; the platform offers to
convert each one. A new diagram is a `.json`.

Plain Mermaid, nothing else. The first line names the diagram; the second says its type:

```
%% title: Contentores do City Pass
%% kind: contentores
C4Container
  Container(api, "API", "Node.js", "As regras do negócio")
  ContainerDb(base, "Base de dados", "SQLite", "Guarda os dados")
  Rel(api, base, "Lê e grava", "SQL")

%% code: api = src/api
%% code: base = src/db
```

A `%% code: Node = folder` line links a node to the folder of the repository that
implements it. Keep these lines when you edit the diagram: they are how the platform
shows a node's code and writes code changes from a diagram change. One line per node.

**Types.** Each diagram answers one question. Without `%% kind:` the type is read from
the first statement (a `flowchart` is a `fluxo`). The C4 levels come first: draw
`contexto` and `contentores` for every project; `componentes`, `implantacao` and
`sequencia` only where they help someone.

| kind | Responde a | Desenha-se com |
|---|---|---|
| `contexto` | Quem usa o sistema e com que sistemas externos fala. | C4Context, flowchart, graph |
| `contentores` | As peças que correm separadas (app, API, base de dados) e como falam entre si. | C4Container, flowchart, graph |
| `componentes` | Os módulos dentro de um contentor e quem depende de quem. | C4Component, flowchart, graph |
| `implantacao` | Onde cada contentor corre: servidor, alojamento, serviços geridos. | C4Deployment, flowchart, graph |
| `sequencia` | Um pedido a atravessar o sistema, passo a passo, com a resposta e o caminho de erro. | sequenceDiagram, C4Dynamic |
| `fluxo` | Um processo com decisões: quem faz o quê, por que ordem, e o que acontece em cada caminho. | flowchart, graph |
| `dados` | De onde vêm os dados, por onde passam e quem os usa (importações, relatórios, integrações). | flowchart, graph |
| `estados` | Por que estados passa uma coisa (encomenda, pedido, cupão) e o que a faz mudar. | stateDiagram-v2, stateDiagram |
| `classes` | Os tipos do código, os campos que explicam o domínio e como se relacionam. | classDiagram |
| `arvore` | Como uma coisa se divide: funcionalidades, capacidades, módulos. | mindmap |
| `cronologia` | O que aconteceu quando: entregas, versões, incidentes. | timeline |
| `jornada` | O que uma pessoa faz, passo a passo, e como corre cada passo para ela. | journey |
| `entidades` | As tabelas e as ligações entre elas. | erDiagram |

**Checks** (the C4 review checklist, the part a machine can read): every diagram has a
title; every C4 arrow (`Rel`) has a label; every `Container` and `Component` names its
technology. Entities are drawn as an `erd` Archify diagram (or the older `database.md`).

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

## database.md

```markdown
## Entidade: Cupão
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid | |
| codigo | texto | único, gerado na compra |
Anything else about the entity, in prose.
```

One `## Entidade: Name` section per entity, with one table of its fields. This is the older
form: on the platform, «Converter para diagrama» turns it into `diagrams/base-de-dados.json`
(type `erd`; `id` is the key, a field `<tabela>_id` points at that table). New data models
are drawn as diagrams.

## workflows/name.md

```markdown
# Validar um cupão no restaurante
1. O parceiro lê o QR code.
2. A plataforma confirma que o cupão está activo.
3. O cupão fica marcado como usado.
```

A `#` title, then numbered steps. Prose around them is kept.

`- Código: src/auth, src/routes` (one line, under the title) links the workflow to the
folders that implement it, the same way `%% code:` does for a diagram node. This is the older
form: «Converter para diagrama» turns it into `diagrams/<name>.json` (type `workflow`, one
part per step, each linked to those folders — refine per step). New workflows are diagrams.

## mockup/*.html

- Each file is one static screen, self-contained: styles in a `<style>` block, images as
  inline SVG or `data:` URIs.
- Scripts do not run and nothing is loaded from the internet — the platform shows the
  mockup in a sandbox. Screens link to each other with `<a href="other.html">`.
- `index.html` is the first screen. Give each screen a `<title>`.
- When the mockup changes, replace the files. The platform always shows what is here now.

## openspec/specs/<capability>/spec.md

Requirements, in the OpenSpec format. The comment line is what tells the platform which
kind of requirement it is — without it the requirement shows up under **Não Definido**:

```markdown
## Requirements
### Requirement: Iniciar sessão
<!-- yourlab: id=FR-01; type=functional; module=Backend; priority=high -->

The system SHALL let a client sign in with email and password.

#### Scenario: Password certa
- **WHEN** the client submits a correct email and password
- **THEN** the client sees their coupons
```

`type` is one of:

| type | Means |
|---|---|
| `stakeholder` | what someone needs (STK) |
| `functional` | what the app does (FR) |
| `non_functional` | how well it must do it — speed, security, limits (RNF) |
| `test_case` | an acceptance case (TC) |
| `undefined` | not decided yet (UQ) |
| `out_of_scope` | deliberately not doing it (OOS) |

`module` and `priority` are optional. Scenarios under a requirement are its acceptance
cases — they are what tests get written from.

One folder per capability, and a fase's features point at those folder names.
