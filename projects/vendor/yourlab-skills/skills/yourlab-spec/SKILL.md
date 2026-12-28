---
name: yourlab-spec
description: Write or change requirements in a YourLab repository (openspec/specs/<capability>/spec.md, OpenSpec format with the yourlab comment line) - functional, non-functional, stakeholder, test cases, out of scope - with WHEN/THEN scenarios. Use when a task creates or changes what the system must do, when behaviour changed in code, or when asked for requirements, acceptance cases or a spec.
---

# Requirements (OpenSpec)

**Read `format.md` (next to this file) before writing.** It has the file shape and the six types.

## When

- A task creates or changes what the system does or how well it must do it.
- Code changed behaviour: the requirement and its scenarios follow, in the same branch.
- A phase feature names a capability that has no spec yet.

## Checklist

- [ ] One folder per capability (`openspec/specs/marcacoes/`), lowercase with `-`.
- [ ] Each requirement: `### Requirement: <name>`, then the comment `<!-- yourlab: id=FR-NN; type=…; priority=… -->`. Without it the platform files it under *Não Definido*.
- [ ] The next free id of its kind (`FR-`, `RNF-`, `STK-`, `TC-`, `UQ-`, `OOS-`); never reuse one.
- [ ] One sentence with **SHALL**, about what the person gets, not how it is built.
- [ ] At least one `#### Scenario:` with **WHEN** / **THEN** that a test could check. Numbers only if someone gave them.
- [ ] A need of the business names no tool, screen or technology (`WhatsApp`, `botão`, `tabela`). The tool is an engineering choice: another requirement, or a decision, that says which need it serves.
- [ ] One reason to change: if two different people would ask to change it, it is two requirements.
- [ ] A scenario can be tried without opening a screen.
- [ ] A non-functional requirement says how it is measured.
- [ ] When code does it, name the code in backticks (`agenda.marcar`) so the platform links them.
- [ ] Nothing invented: an unknown value is an open question (`type=undefined`), not a guess.

## Good and bad

Good:
```markdown
### Requirement: Cancelar com motivo
<!-- yourlab: id=FR-02; type=functional; priority=medium -->

O sistema SHALL pedir o motivo quando a equipa cancela uma marcação (`agenda.cancelar`).

#### Scenario: Motivo escolhido
- **WHEN** a equipa cancela e escolhe «O cliente pediu»
- **THEN** a marcação sai da lista e o motivo fica registado
```
Bad — no comment line, no scenario, a number nobody gave:
```markdown
### Requirement: Cancelamento
O sistema deve ser rápido a cancelar (menos de 200 ms).
```

## Check

Run `validar` (MCP) on the file: the platform reads it as it will after the merge and lists what it cannot read.
