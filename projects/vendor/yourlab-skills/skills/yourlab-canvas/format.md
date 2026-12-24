## canvas.md

```markdown
# Canvas

## Caso de negócio
O tempo do dono fica para o negócio. A aplicação trata da parte digital.

Não vende um site nem um robô: devolve tempo a quem tem um negócio pequeno.

### Vender o objectivo, não o produto
Os produtos mudam; o que o dono quer, não.
- Facto: há quatro objectivos, e cada ferramenta serve um deles.
- Decisão: uma funcionalidade nova tem de caber num só objectivo.
- Em aberto: quantas horas por semana se devolvem a um dono?
```

The project on one page, in plain words. Optional: a box with no section shows what its artefacts say.

- One `##` section per box, with these names: `Caso de negócio`, `Visão funcional`, `Contexto de negócio`,
  `Restrições da organização`, `Metas de qualidade`, `Restrições técnicas`, `Hipóteses de arquitectura`,
  `Desafios e riscos`; and the smaller ones inside them: `Palavras`, `Fluxos` (Visão funcional), `Operação`
  (Restrições da organização), `Hábitos` (Metas de qualidade), `Onde corre` (Restrições técnicas),
  `Estratégia`, `Partes` (Hipóteses de arquitectura).
- The first paragraph is the idea: one sentence, under 160 characters, the only one seen on the board.
  The paragraphs after it say why it matters.
- `###` is one choice or one thing worth knowing: a line on why it matters, then `- Facto:` (as many as
  needed), `- Decisão:` and `- Em aberto:` (one each, both optional).
- It retells, it does not decide: every fact here lives in an artefact, and changes there first. When
  that artefact changes, correct the box in the same commit.
- Never write here whether something is approved or missing: the platform reads that from the files.
