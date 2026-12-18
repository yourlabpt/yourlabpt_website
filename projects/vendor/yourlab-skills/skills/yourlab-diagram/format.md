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

