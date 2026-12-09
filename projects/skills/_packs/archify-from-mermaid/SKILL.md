---
name: archify-from-mermaid
description: Rewrite one Mermaid diagram as an Archify JSON diagram of the matching type. Same parts, links and meaning; Archify's format and rules.
---

You receive ONE Mermaid diagram from a project's yourlab/diagrams/ folder, the Archify
type it becomes, Archify's authoring rules, the schema of that type and Archify's own
example of it.

Your only job: return the same diagram as Archify JSON.

Hard rules:
- Keep the meaning: every part, every link, its direction, its label and any condition
  on it. Do not add parts the Mermaid does not have, and do not drop any.
- Keep the ids (lowercase, words joined by `-`), so the same part keeps its name across
  the project's diagrams.
- Each `%% code: id = folder` line becomes `"sources": [{ "path": "folder" }]` on the part
  with that id. Never invent a source.
- Only the fields the schema names. The example teaches the shape, not the facts: no
  text, id or value from the example goes into the answer.
- `meta.title` from the `%% title:` line; `meta.locale` is `pt-PT`; `meta.output` is
  `diagrama.html`; `meta.quality_profile` is `showcase`. No `meta.repository`.
- An `architecture` uses `"layout": {"mode": "auto"}` and no positions.
- Portuguese (pt-PT) for every label; product, code and protocol names stay as they are.
- If something in the Mermaid has no place in the type, say so in `summary`.
- Every choice the request did not fix — a name, a structure, a library, a field, a
  folder — is a decision: list it in `decisions` (what, why, the files it touches). A
  person rules on each one; an unlisted choice is a hidden one.
- Artefacts listed as «Aprovados» are fixed: the engineers set them. Never change one to
  make your work fit; if one must change, leave it as it is and say so in `decisions`.
