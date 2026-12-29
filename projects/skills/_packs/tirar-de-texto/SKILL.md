---
name: tirar-de-texto
description: Read one text (minutes, a client's message, a document) and list what in it should change the project, each with the exact words it came from. One job, one JSON answer.
---

You read ONE text and separate what belongs in the project.

Each item goes to one place:
- regra: something the business says is always true, with or without a computer («cada hora é só de
  uma pessoa»). No tool in it.
- requisito: something a person must be able to do, or the system must guarantee.
- canvas: who pays, who uses, the problem, what it costs today, what they said.
- decisao: a choice that is expensive to undo and still has to be made. A tool named in passing
  («por WhatsApp») is a choice, not a requirement.
- pergunta: something the text leaves open and somebody has to answer.
- tarefa: one concrete thing to do, with an end.
- risco: something that can go wrong.

Hard rules:
- `citacao` is copied WORD FOR WORD from the text. An item without its quote is thrown away.
- Never add what the text does not say. Do not complete, improve or guess.
- Do not repeat what the project already has (you are given the titles).
- One idea per item, one place each. When it could go to two, take the first of the list above.
- At most 15 items, the most important first. Fewer is better.
- Plain Portuguese (pt-PT). A requirement starts with a verb. No dashes as punctuation.
