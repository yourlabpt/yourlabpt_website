---
name: yourlab-diagram
description: Write or change a diagram in a YourLab repository (yourlab/diagrams/*.json, Archify format) - architecture, workflow, sequence, dataflow, lifecycle, erd and the other types - including linking parts to code with sources. Use when code changed and its diagram part must follow, when a task asks for a diagram, a workflow, a data model or tables, or when a .json under yourlab/diagrams/ is edited.
---

# Diagrams (Archify JSON)

**Read `format.md` (next to this file) before writing.** It has the ten types, the JSON shape, the
rules, and the older forms (`.mmd`, `database.md`, `workflows/*.md`).

## When

- Code changed: the part whose `sources` covers that code must still be true; a new folder gets a part.
- Tables or fields changed: the `erd` diagram (or the older `database.md`).
- Steps of a process changed: its `workflow` diagram.
- A task asks for a diagram: choose the type by the question it answers (table in `format.md`).

## Checklist

- [ ] The type answers one question; the title says it. Up to about a dozen parts — bigger goes in layers (`drilldowns`).
- [ ] `schema_version`: 1, except `workflow` (2) and `lifecycle` (3). `meta.locale: "pt-PT"`.
- [ ] Every part has a `type` the schema knows (`backend`, `frontend`, `database`, `cloud`, `security`, `messagebus`, `external`); a `workflow` node also has `lane` and `col`.
- [ ] Every line has a `label` that says what passes along it (never «usa»).
- [ ] Every part that is code has `sources` with real paths (check they exist); keep existing `sources`, ids and `meta.canvas` when editing.
- [ ] Same part, same `id` and name in every diagram.
- [ ] In an `architecture`, arrows point at the business rules: `A → B` means «A needs B». The part that keeps a rule never points at a database, an outside service or a screen. In front of each outside tool there is one part that translates, and it is the one that knows both. No circles.
- [ ] Nothing invented: only parts, steps and tables the task, the code or the person gave.
- [ ] No positions on a new architecture (`"layout": {"mode": "auto"}`); never touch `meta.canvas` positions.

## Good and bad

Good — a step linked to its code, a labelled line:
```json
{ "id": "marcar", "lane": "cliente", "col": 1, "type": "backend", "label": "Marca a hora", "sources": [{ "path": "src/agenda/marcar.js" }] }
{ "from": "marcar", "to": "lista", "label": "marcação guardada" }
```
Bad — no type, no label, a path that does not exist, a part nobody asked for:
```json
{ "id": "marcar", "label": "Marcar", "sources": [{ "path": "src/booking" }] }
{ "from": "marcar", "to": "pagamentos" }
```

## Check

Run `validar` (MCP) on the file: it runs the same check the platform runs before saving and
lists what cannot be drawn, with how to fix it. Fix everything it lists.
