---
name: yourlab-scan
description: Read a whole repository down to its parts and draw it as it is today - applications, parts, who uses whom (counted), tables, outside services, which part keeps each requirement, and what will be hard to change. Use when someone says «sincroniza o repositório», «lê o código», asks what the current state or architecture is, says the diagrams are wrong or do not match the code, or brings a repository that has none. Not for changing one diagram after one change (yourlab-diagram).
---

# Scan a repository

The result is a drawing a person can trust, because **every box points at files that exist, every file
has one owner, and every arrow is a count of real uses.** A program counts. You name, check and explain.
Never draw from a README, from folder names alone, or from what such a product usually has.

## 1. Run the reader

**The platform's tools are there** (`sincronizar_repositorio`): call it with the project. It reads,
counts, names what is new and leaves a proposal waiting for a person. Go to step 4. Do not write the
diagrams yourself.

**No platform:** run the scanner that comes with this skill, from the repository's root. It needs only
Node, uses no network and writes nothing unless asked:

```bash
node <this skill>/scripts/scan.js . --perguntas > /tmp/ask.json     # what still needs a name
node <this skill>/scripts/scan.js . --respostas /tmp/names.json      # the report, with your names
node <this skill>/scripts/scan.js . --respostas /tmp/names.json --escrever   # writes, after their yes
```

**Neither is there:** do by hand what it does: list the routes, tables and imports with search; give
each file one owner; count imports between parts. Say that the numbers are yours.

## 2. Name the parts

`/tmp/ask.json` has one entry per application. Answer with `{ "<app>": <answer> }`, in the shape its
`responda` says. Before naming a part, open its main file: the routes say what it does.

- `nome`: what the business calls it, 1 to 5 words, in the language of the requirements. The requirement
  areas are the best source.
- `frase`: what it does for somebody, up to 12 words. Not the technology, not a file name.
- Files nobody owns: give each to the part about the same subject, or that uses it most. A new part
  needs two files or more about one subject. What serves everybody stays where it is.
- An arrow says what one part asks of the other. If the file names do not tell, open them, or leave it out.
- A name a person gave stays. Leave empty what you cannot tell.

## 3. Check before you show

- [ ] No box without files, except people and outside services.
- [ ] The number of routes is close to what the framework says it serves. Far below: some are declared
      in a way the reader misses. Find how, and say how many are missing.
- [ ] Open three arrows at random, one of them the strongest: the use is there.
- [ ] «Ligações que o código não mostra»: open the files. Keep the ones that are true and say why the
      reader cannot see them; propose taking out the others.
- [ ] Each level has one drawing, and the same thing has the same name in all of them.
- [ ] Read again right after writing: nothing changes.

## 4. Tell the person

In their language, short, in this order:
1. What the product is today, in two or three numbers.
2. What in the old drawing was wrong: what leaves, what enters, what points at other code now.
3. What will be hard to change, worst first: two parts that need each other (with the file that ties
   them), a part everything needs, very large files, requirements that name no code.
4. What the reading does not know: business reasons, whether a feature works, code reached through objects
   passed around. «Tem código» means the name exists, not that anybody tried it.
5. The one thing they have to do: say yes, and where.

Then stop. **Nothing is written to the repository before their yes**, and the scan changes no code.

## When the code changes later

Scan again. Names, sentences and links between diagrams stay; only what appeared, moved or vanished is
proposed. If nothing changed, say so in one line.
