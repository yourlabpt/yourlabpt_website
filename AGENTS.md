# Agents

This repository documents itself in `yourlab/` (requirements in `openspec/specs/`).
Before changing anything, read `yourlab/GUIDE.md`: it says what each file holds and
how diagrams are drawn (Archify JSON in `yourlab/diagrams/*.json`).

With the YourLab MCP connected (server `yourlab`), change documents through it, not
through git: `ler_projecto` → `ler_artefacto` → `guardar_artefacto` (one whole file, with
the `sha` you read) → `verificar`. Code goes through a task: `ler_tarefa` →
`escrever_ficheiros`. The platform commits, checks the format and leaves each change
for a person to review.

Without the MCP: after changing code, update the artefacts linked to it in the same
commit («The constitution» in the GUIDE) and run `node <platform>/bin/yourlab.js check .`.
