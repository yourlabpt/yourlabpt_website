## A request

What a person reads before the work starts, and what the work starts from. It is not a file: it is shown
in the reply, or kept on the platform's task. Fields with nothing in them are left out.

```text
PEDIDO
Quero que a dona saiba quando alguém desmarca.

Pronto quando:
- Uma cliente desmarca, e a dona recebe um aviso com o nome e a hora.
- A hora volta a ficar livre, como hoje.

Não pode mudar:
- Só se desmarca até à véspera.

Ninguém confirmou, foi assumido:
- O aviso vai para o telemóvel da dona, e não para toda a equipa.

O que o projecto já diz sobre isto:

Porque se faz:
- A dona perde marcações porque a hora fica vazia sem ninguém saber (yourlab/project.md). Porque interessa: o aviso só serve se chegar a tempo de a voltar a ocupar.

Regras que não se podem partir:
- Cada hora é só de uma pessoa (openspec/specs/marcacoes/spec.md). Porque interessa: a hora só fica livre depois de o cancelamento estar guardado.

Partes e código:
- Agenda (src/agenda). Porque interessa: é aqui que se desmarca, e é daqui que sai o aviso.

Envio assim, ou mudo alguma coisa?
```

The fields, in this order: `Porque se faz`, `Regras que não se podem partir`, `O que já se prometeu`,
`Desenhos e percursos`, `Já decidido`, `Como se constrói aqui`, `Partes e código`.
