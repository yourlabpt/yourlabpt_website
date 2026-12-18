## project.md

```markdown
---
name: City Pass
client: Impakta
type: ideia
stage: requirements
---

## Propósito
One paragraph: why this app exists and for whom.

## Contexto
What someone joining needs to know: the business, the constraints, what exists already.

## Riscos
- One risk per bullet.

## Assunções
- One assumption per bullet.

## Sucesso
- One measurable result per bullet: what is true, for whom, by when.

## Características
- Simplicidade (implícita): orçamento fechado e primeira versão em 4–6 semanas — cada módulo novo tem uma decisão «porque não uma ferramenta que já existe?»
- Disponibilidade: as reservas chegam a qualquer hora — o site responde 99% do mês, medido por um alerta

## Adiado
- Postgres em vez de SQLite: mais de 20 escritas por segundo, medidas
```

- `type`: `ideia` (new build), `resgate` (rescue an existing codebase), `consolidacao`
  (bring scattered work into one system) or `interno` (YourLab's own tools).
- `stage`: where the project is now — one of `idea`, `discovery`, `requirements`,
  `architecture`, `roadmap`, `implementation`, `validation`, `delivery`, `operations`.
- `## Propósito` is required. The others may be left out, but the step *Objetivos* stays
  *incompleto* — and cannot be approved — until `## Sucesso` and `## Características` exist.
- `## Características`: the qualities the architecture must hold, **at most 3** — the ones that
  weigh most. Each bullet is `Nome: porquê — como se verifica`. Mark `(implícita)` the ones the
  client never said but expects; a new project starts with the three every YourLab project holds
  (closed budget, 4–6 weeks, the client owns and runs it). Confirm, replace or drop them.
- `## Adiado`: decisions left open on purpose, each `Decisão: o que obriga a decidir`. When that
  happens, the decision is taken and written down; until then, nothing depends on it.

## ideas.md

```markdown
## Pagamento com MB Way
- Estado: a explorar
Why it might matter, in a few lines.
```

One `##` section per idea. `Estado`: `nova`, `a explorar`, `aceite` or `rejeitada`.
An accepted idea becomes a feature in a fase; then delete it here.

## questions.md

```markdown
## Quantas pessoas podem usar o mesmo cupão?
- Para: cliente
- Estado: respondida
- Resposta: Até 6 pessoas por cupão.
```

One `##` section per question, the question itself as the heading. `Para`: `cliente`
or `equipa`. `Estado`: `aberta` or `respondida`. An answered question keeps its
`Resposta` — that is how decisions stay traceable.

