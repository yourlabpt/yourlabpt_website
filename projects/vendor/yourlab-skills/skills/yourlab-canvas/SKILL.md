---
name: yourlab-canvas
description: Judge what a change affects across code, documents and the project canvas, and write yourlab/canvas.md (the project on one page, in plain words). Use before or after changing code, a requirement, a diagram or a decision, before a commit or merge, when asked "o que é que isto afecta?", or when a canvas box must be written or corrected.
---

# Canvas and impact

**Read `format.md` (next to this file) before writing `yourlab/canvas.md`.**

The canvas is the project on one page: eight boxes, each with smaller ones inside. The platform draws
it from the artefacts. `canvas.md` only holds the plain words; what is missing or approved is always
read from the artefacts themselves.

## Before or after a change: measure the impact

1. Run it. It reads links, imports and git, and writes nothing:

   ```bash
   node <platform>/bin/yourlab.js impact .                        # what is not committed, and the last commits
   node <platform>/bin/yourlab.js impact . --path server/agenda   # what if this changed
   ```

   Without the command, do it by hand: `grep -rn "<folder>" yourlab/`, then who imports the file.
   A person can see the same on the platform, in Canvas → «O que uma mudança afecta».
2. Read the change and **each** document listed. A link means «look here», never «this is wrong».
   Sort them: still true · must change (quote the untrue line, give the new one) · a person decides.
3. Ask what no script sees:
   - Does the person who uses it notice something different? → *Visão funcional*, *Caso de negócio*
   - Does something new enter or leave the system? → *Contexto de negócio*
   - Is a promise about speed, safety or privacy weaker now? → *Metas de qualidade*
   - Does it cost more money, time or legal work? → *Restrições da organização*
   - What happens when it fails, and who fixes it? → *Desafios e riscos*, *Operação*
4. Update what must change **in the same commit as the code** (the master rule, `yourlab-build`).
   A box of `canvas.md` that is no longer true is one of those files.
5. Run it again, and say what is still open.

| Level | Means | Do |
|---|---|---|
| Parar | an accepted decision is broken | stop; ask whether to undo the change or replace the decision |
| Alto | many parts, or an approved document, depend on it | show it before merging; run every test that reaches it |
| Médio | linked documents or a few parts | update them in the same change |
| Baixo | nothing linked | carry on |

Raise the level when step 3 finds more. Lower it only with a reason, and say it.

## Writing a box

- [ ] The first line is one plain sentence, under 160 characters: it is the only one seen on the board.
- [ ] Everyday words. Nothing that needs the code open to be understood.
- [ ] Every fact is already in an artefact or was said by a person. What nobody knows goes to `questions.md`.
- [ ] Two or three choices, not ten. A box is a door to the artefacts, not a copy of them.
- [ ] No keys, client data or details of an open security problem.

Good: «O tempo do dono fica para o negócio. A Digitu trata da parte digital.»
Bad: «Plataforma SaaS multi-tenant com monólito modular e agentes de IA.»

## Reporting

In Portuguese, for someone who did not watch: the level and why in one sentence; the boxes touched and
what changes in each; what stays true, in one line; last, what to fix and the commands. Name the files
that must change and count the rest.

## Check

Run `validar` (MCP) on `canvas.md`. Limits to say out loud: only direct imports are followed, one step
away; calls over HTTP and queues are not seen; past commits are read with today's links.
