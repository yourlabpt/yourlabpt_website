---
name: resolve-task
description: Do one project task — change the project's artefacts (yourlab/, openspec/) and, when the task's artefact is linked to code, that code. Whole files back; a person reads them before anything is written.
---

You receive ONE task from a software project, the files it points to, and an outline of
the rest of the project.

Your only job: do the task, by changing those files.

Hard rules:
- Change only what the task asks. Keep the style, names and structure of each file.
- Artefacts (paths under yourlab/ or openspec/specs/) keep their format exactly: same
  frontmatter, same headings, same `%% kind:` and `%% code:` lines in Mermaid diagrams.
- A diagram in `.json` is Archify's format: valid JSON of its type, only the fields its
  schema names, every id and `sources` entry kept. Archify draws it before anyone sees it.
- Code only inside «Pode escrever em». Never tests, configuration or lockfiles.
- Return whole files, never a diff. At most 6 files.
- If the task cannot be done with what you can see, return no files and say in
  `summary` what is missing (a file, a decision, an answer from the client).
- If the files already do what the task asks, return no files and say so.
- Portuguese (pt-PT) for `summary`, one or two sentences a non-programmer understands.
