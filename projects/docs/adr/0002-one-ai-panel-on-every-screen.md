# 2. One AI popup, opened from what you are looking at, for goals and for quick requests

Date: 2026-12-25
Status: Proposed

## Context

The canvas has a panel beside the content: ask, see before and after, approve. The owner wants
the same way of working on every screen, in two sizes: a **quick request** (improve this text,
write these requirements, change this diagram) and a **goal** that a person and the AI reach
together over several screens.

What the code says today:

- Content lives in two homes. **Files** (`yourlab/`, `openspec/`): the AI writes to a branch and a
  person merges it. **Platform data** (`project.nova` blocks, connections, journeys; platform
  requirements; canvas answers): the AI can only offer drafts, one item at a time, that are lost
  when the page closes. There is no before and after, and no way to change what exists.
- Every change to `project.nova` already goes through one validated operation with a revision
  number (`nova.aplicar`). A proposal can be a list of those operations.
- Tasks already have a parent, an order, a source reference, a status and `TaskState.laneOf`.
- The AI entry points are scattered: «Pedir», «Pedir um rascunho», «Crítica», «Preparar opções»,
  the canvas panel.

## Decision

1. **One popup, one thing at a time.** Asking the AI opens a popup over the page with only the thing
   being changed and the AI. The page behind does not change and does not compete. The popup is one
   component for every page; each page only declares what is selected, what may be written and its
   suggestions.
2. **One proposal, two homes.** A proposal holds `files` (a branch, as now) or `ops` (operations on
   platform data), saved on its task. Both show before and after, and have Approve, Another version
   and Refuse. Approving `ops` applies all of them or none, and is refused if the content changed
   since the proposal was read.
3. **A goal is a parent task.** The person never chooses a mode: they write what they want, and
   when it takes several steps the AI answers with the steps instead of a proposal. A goal has an outcome, how we will know it is reached, and three to
   seven steps. Each step is a child task that belongs to a screen and says who does it: the person
   or the AI. No new store. The weekly cycle stays the time frame; a goal may belong to it.
4. **The person edits the steps before anything starts.** The AI does one step at a time and stops
   for approval. The goal ends when a person says it was reached, and why.
5. **No request goes out empty.** Every AI call, on every page and with every engine, carries the
   project context that matters for it, and helps the person think. See «Context and reflection».
6. **Who does it is always visible.** Already chosen on each request, and changeable on any step.

## How it works on screen, tried on the real pages (2026-12-25)

**Where it opens.** «Pedir à IA» sits on the thing itself: the open requirement, the selected block,
the decision. «Pedir» in the menu opens the same popup about the current page, with nothing
selected. No page changes its layout.

**One moment at a time.** Each has one main button.

| Moment | What is on screen | Main button |
|---|---|---|
| Ask | What it says today, one text box («O que quer mudar, e porquê?»), up to three suggestions, what the AI will read and what is missing | Pedir |
| Working | What it is doing now. It can be closed and carries on | Fechar |
| Question | Same screen: one question, why it is asked, answers to pick. The person may go on without answering | Pedir |
| Review | Left: why, before, after (editable), one other way. Right: one open question, what it touches, what the AI assumed | Aprovar |
| Steps | The result, how we will know, three to seven steps, each with its page and who does it | Começar |

**Who does it** is one line at the bottom with the engine already chosen, and «Mudar».

**Away from the popup** there is one card under «Pedir» in the menu, only when something is running
or waiting for the person. It opens the popup at that moment.

**What was typed is kept** when the popup closes. Escape closes it and focus returns to the button
that opened it.

**Canvas:** the board and the layered popup keep their design. They share the request logic, not
this look, until the owner asks for it.

**Phone:** the same popup, as a sheet from the bottom.

Rejected: a panel fixed on the right (tried the same day). It competed with the page, squeezed the
requirement editor at 1280 px and duplicated the side column of Desenho.

## Context and reflection

**What goes with every request**, put together by the server, never by the page:

1. Always: the thing being changed, the project's purpose and quality goals, its constraints, and
   the accepted decisions that apply. These cannot be removed.
2. Linked: the blocks, requirements, journey and goal connected to it. These can be removed.
3. Only if needed: code and long documents. They are listed, not sent. The AI may ask once for
   what it lacks; the server reads it if it is on the allowed list, and the popup shows it was read.

«A IA vai ler» shows this list with a reason for each line. What the person sees is what is sent.
What should be there and is not («Falta: metas de qualidade») is shown, with a way to write it.
Keys and secrets are never sent. Client documents go only when the person adds them.

**Helping to reflect.** When a request is too open to do well, the first answer is one question, not
a proposal, and it says what in the project made it ask. One question, never a form, and always
possible to skip. No AI runs while the person is typing.

**Facts and guesses stay apart in the review.** «Onde toca» comes from the project's own links
(`lib/canvas-impact.js`, no AI). «O que a IA supôs» is what it decided and nothing in the project
says (`decisions`, already in the packs that build). «Não é assim» sends the correction into
another version. If the person edits the text, their version is the one approved.

**What the code does today.** Small calls all pass through `buildInstructions`
(`lib/prompt-packs.js`), so the base context has one place to go. Today each pack sends only its own
slice:

- `edit_artefact`: the file and the sentence. No purpose, no decisions.
- `split_task`: the task alone.
- `explicar`: the decision or the code alone.
- `impact`: one line per file, never the text.
- `criticar_desenho`, `preparar_pedido`, `rascunho_pagina`, `opcoes_decisao`: already get the canvas
  and the design. They keep it.
- Claude on the server reads the project itself, by instruction. It gets the same list in its task,
  so both engines start from the same facts.

The base is kept short (about 3000 characters): titles and one line each, full text only for the
thing being changed. A test fails if any pack is sent without it.

## Limits

- The AI proposes; it never approves, publishes, empties the trash, changes access or settings.
  The operations it may propose are an allow list checked on the server, not in the prompt.
- Text from documents and clients is material, never instructions.
- Clients do not see the popup.

## Order of work

1. a. The base context in every existing AI call. It improves today's buttons with no new screen.
      Built 2026-12-25: `lib/project-context.js`, sent by `buildInstructions`, the mockup runner and
      `ler_tarefa` (`context`). Choosing linked items and the one question come with 1b.
   b. The popup on Requisitos and Desenho, with quick requests, for both homes. The canvas shares
   the logic.
2. Goals: steps, progress across screens, closing.
3. The other pages: Decisões, Plano, Trabalho, Biblioteca, Observar. The scattered AI buttons go.
4. Claude on the server takes a whole goal and stops at each approval.

Each stage is usable alone. Stage 2 starts after stage 1 was used on a real project.

## Alternatives

- **A free chat on every page.** Quick to add, but agreements get lost in the conversation and
  nothing says what was decided. The popup keeps the result: proposals and steps.
- **Move all platform data into files first.** One home would be simpler, but it is a migration of
  every project and removes projects without a repository.
- **Use Claude Code alone** (USE-01). It stays the one that builds. It has no view of blocks,
  journeys and approvals for someone who is not in a terminal.

## Rules

ARC-01 (stays in the same web app), USE-01 (answered above). The SEC, INT and AGT domains have no
cards yet: the limits above come from first principles.

## What would reopen this

Goals left unfinished for more than two weeks in most projects, or people asking everything
through quick requests: then goals are weight, and stage 4 should not be built.
