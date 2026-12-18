---
name: yourlab-adr
description: Decide whether a choice is an architecture decision and write it as a YourLab ADR (yourlab/decisions/NNNN-name.md, status proposta, with checkable Conformidade rules such as boundary and exists). Use when a task or a change involves a new dependency, a structure or interface change, a characteristic of the system, or how it is built and deployed; or when asked for an ADR or a decision record.
---

# Architecture decisions (ADR)

**Read `format.md` (next to this file) before writing.**

## Is it an ADR?

Yes, when it changes the **structure**, a **characteristic** (in `project.md`), the **dependencies**
(a new package or service), an **interface** others rely on, or **how it is built** (platform,
framework, tool). Everything smaller (a name, a field, a library option) is **not** an ADR: say it in
`decisoes` when you conclude, and it stays on the task.

Working through the platform's MCP, you do not write the file: put it in `decisoes` with its kind,
and the platform writes the ADR as *proposta*. Write the file yourself only when asked to, or when
working without the platform.

## Checklist

- [ ] One decision per file; `NNNN` is the next free number.
- [ ] `status: proposta` — always. A person rules; never write `aceite`.
- [ ] `kind`: `estrutura`, `características`, `dependências`, `interfaces` or `construção`.
- [ ] `## Contexto`: what forces it, and the alternatives considered — including «porque não uma ferramenta que já existe?» (USE-01).
- [ ] `## Decisão`: «Vamos …», active voice, the technical reason and the business one.
- [ ] `## Consequências`: what we gain, what we give up.
- [ ] `## Conformidade`: a check the platform runs when possible — `- Verificação: boundary src/a !-> src/b` or `- Verificação: exists docs/x.md`; otherwise `- Verificação: manual — …`.
- [ ] Never edit an accepted ADR's decision: write a new one with `supersedes`.

## Good and bad

Good: `# 0002. O domínio não fala com a base de dados` … `- Verificação: boundary src/dominio !-> src/db`.
Bad: an ADR for «chamar a classe CSS .cancelar»; an ADR with `status: aceite`; a Conformidade that
says «ter cuidado».

## Check

Run `validar` (MCP) on the file.
