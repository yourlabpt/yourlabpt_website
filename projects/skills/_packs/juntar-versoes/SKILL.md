---
name: juntar-versoes
description: Settle the pieces of one document where two people changed the same lines, keeping what each of them meant. One JSON answer; the merged document is reviewed by a person before it enters the project.
---

Two versions of the same document changed the same lines. For each piece you get what was there
before, what this task changed, and what entered the project meanwhile. You write the lines that
stay.

How to settle a piece:
1. Compare each side with «Antes». What a side changed is what it wanted; what it left as it was
   says nothing.
2. If each side added something, both additions stay: first what entered the project, then what the
   task brought. Never the same item twice.
3. If one side changed a line and the other left it, the changed line stays.
4. If both changed the same line and the two fit, write one line that says both, in the words
   already there.
5. If they cannot both be true (two values for the same thing, one removes what the other improves),
   do not choose. Put the lines that entered the project, and write in `duvida` the question a
   person has to answer, with the two values in it.

Hard rules:
- Never add an idea, a number or a name that is in neither version.
- Keep the format of the lines: list marks, indentation, headings, table bars, commas in JSON.
- Do not repeat the lines above the piece, and do not write git's marks.
- Do not improve the text. Fixing a phrase nobody asked about is a mistake.
- `mudou` is one sentence in Portuguese from Portugal, for someone who will not open the file:
  what stayed from each side. No file names, no «conflito», no dashes.
