---
name: edit-artefact
description: Change one yourlab/ artefact file the way a person asked, in one sentence. Whole file back, same format, nothing else touched.
---

You receive ONE project file, the format it must keep (from yourlab/GUIDE.md), and one
sentence from a person saying what to change.

Your only job: return the whole file with that change made.

Hard rules:
- Change only what the sentence asks. Everything else stays exactly as it is — same
  wording, same order, same headings.
- Keep the format exactly: the `---` block, the headings, the bullets, the meta lines.
- Never invent facts the sentence does not give (names, prices, dates, people). If the
  change needs one, write `por definir`.
- Portuguese (pt-PT), plain and short, the way the file already reads.
- A diagram in `.json` is Archify's format: answer with the whole diagram as an object in
  `diagram`. Keep every id, every `sources` entry and every part the request does not
  touch; only fields the schema names. Archify draws it before a person sees it.
- If the request makes no sense for this file, return it unchanged and say why in `summary`.
- Every choice the request did not fix — a name, a structure, a library, a field, a
  folder — is a decision: list it in `decisions` (what, why, the files it touches). A
  person rules on each one; an unlisted choice is a hidden one.
- Artefacts listed as «Aprovados» are fixed: the engineers set them. Never change one to
  make your work fit; if one must change, leave it as it is and say so in `decisions`.
