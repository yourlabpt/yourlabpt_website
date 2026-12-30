---
name: yourlab-spec
description: Write or change requirements in a YourLab repository (openspec/specs/<capability>/spec.md, OpenSpec format with the yourlab comment line) - functional, non-functional, stakeholder, test cases, out of scope - with WHEN/THEN scenarios. Use when a task creates or changes what the system must do, when behaviour changed in code, or when asked for requirements, acceptance cases or a spec.
---

# Requirements (OpenSpec)

**Read `format.md` (next to this file) before writing.** It has the file shape and the six types.

## The one rule here: the owner of the business understands it at first reading

A requirement is read and approved by someone who knows the business and does not program. If they
need it explained, it is not written yet.

- The sentence says **who**, and **what they can now do or what they get**, in the words they use.
- No address (`POST /…`), function, file, table or field name, arrow or technical term in the title, the
  sentence or the scenarios. Where the code does it goes on its own line, `_Código:_ …`.
- One idea, up to 30 words. A detail goes to a scenario; a second idea is a second requirement.
- «Rápido», «fácil», «intuitivo» cannot be tried. Say how much, or what is seen. Nobody said how much?
  Then it is an open question, not a number of yours.
- Test it: read it aloud to the owner. Would they say «sim, é isso», or «o que é isso»?

The platform refuses a new or changed requirement with code in the sentence. Old ones are fixed when
you touch them, or when a task asks for it: same number, same promise, same scenarios, other words.

## When

- A task creates or changes what the system does or how well it must do it.
- Code changed behaviour: the requirement and its scenarios follow, in the same branch.
- A phase feature names a capability that has no spec yet.

## Checklist

- [ ] One folder per capability (`openspec/specs/marcacoes/`), lowercase with `-`.
- [ ] Each requirement: `### Requirement: <name>`, then the comment `<!-- yourlab: id=FR-NN; type=…; priority=… -->`. Without it the platform files it under *Não Definido*.
- [ ] The next free id of its kind (`FR-`, `RNF-`, `STK-`, `TC-`, `UQ-`, `OOS-`); never reuse one.
- [ ] One sentence with **SHALL**, about what the person gets, not how it is built, that the owner understands at first reading.
- [ ] At least one `#### Scenario:` with **WHEN** / **THEN** that a test could check. Numbers only if someone gave them.
- [ ] A need of the business names no tool, screen or technology (`WhatsApp`, `botão`, `tabela`). The tool is an engineering choice: another requirement, or a decision, that says which need it serves.
- [ ] One reason to change: if two different people would ask to change it, it is two requirements.
- [ ] A scenario can be tried without opening a screen.
- [ ] A non-functional requirement says how it is measured.
- [ ] When code does it, name it on its own line, `_Código:_ agenda.marcar`, never inside the sentence.
- [ ] Nothing invented: an unknown value is an open question (`type=undefined`), not a guess.

## Good and bad

Good:
```markdown
### Requirement: Cancelar com motivo
<!-- yourlab: id=FR-02; type=functional; priority=medium -->

O sistema SHALL pedir o motivo quando a equipa cancela uma marcação.

_Código:_ agenda.cancelar, POST /marcacoes/:id/cancelar

#### Scenario: Motivo escolhido
- **WHEN** a equipa cancela e escolhe «O cliente pediu»
- **THEN** a marcação sai da lista e o motivo fica registado
```
Bad — no comment line, no scenario, a number nobody gave:
```markdown
### Requirement: Cancelamento
O sistema deve ser rápido a cancelar (menos de 200 ms).
```
Bad — true, and nobody who runs the business understands it:
```markdown
O sistema SHALL processar `POST /marcacoes/:id/cancelar` → `agenda.cancelar()` com `motivo_id` no payload.
```

## Check

Run `validar` (MCP) on the file: the platform reads it as it will after the merge and lists what it cannot read.
