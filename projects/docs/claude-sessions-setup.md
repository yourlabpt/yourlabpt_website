# Ligar um projecto às sessões do Claude

Como a plataforma abre sessões do Claude na nuvem, uma por tarefa. Faz-se uma vez por projecto.
Testado em 2026-12-17, no servidor da YourLab, com a conta Claude Pro da YourLab.

**Faz-se tudo a partir da página Claude da plataforma**, que mostra os três passos com os textos
prontos a copiar e marca cada um como feito. Este ficheiro explica o porquê e o que fazer se falhar.

**A chave e o token nunca vão para o repositório**, para este ficheiro ou para uma conversa. Se
acontecer, gere outros (secção «Trocar o token»).

## Como funciona

```mermaid
flowchart LR
  P["Plataforma<br/>«Começar» numa tarefa"] -->|"Fire URL + token"| R["Tarefa agendada<br/>em claude.ai"]
  R --> S["Sessão na nuvem<br/>clona o repositório"]
  S -->|"MCP: lê a tarefa, pergunta, conclui"| P
  S -->|"push de um ramo"| G["GitHub"]
  G -->|"a pessoa revê e junta"| P
```

O trabalho corre nas máquinas da Anthropic e gasta do plano da conta onde a tarefa agendada foi
criada. O servidor da YourLab só faz o pedido. A sessão fala com a plataforma pelo MCP: é a única
forma de ler a tarefa e de dizer que acabou.

Antes de começar: um plano Claude pago (Pro serve) e o repositório do projecto no GitHub.

## Dois modos

Cada projecto escolhe, na página Claude, onde correm as tarefas:

- **Nuvem · claude.ai** — os três passos de baixo. O trabalho corre nas máquinas da Anthropic.
- **Servidor · aqui** — o Claude corre no servidor da YourLab, num contentor (1,5 GB, 2 CPU, 30 min no
  máximo), uma tarefa de cada vez, numa cópia do repositório. Sem `.mcp.json`, sem domínio, sem
  Network secret. Uma alteração ou uma resposta continuam **a mesma** conversa. A plataforma faz o
  push, nunca o Claude.

Para o modo Servidor, uma vez: no servidor, `claude setup-token` com a conta que paga; cole o
resultado (`sk-ant-oat01-…`) em **Servidor**, na página Claude. Depois, em cada projecto, **Servidor ·
aqui** e **Testar**.

## Os três passos

| # | Onde | O quê | Porquê |
|---|---|---|---|
| 1 | Plataforma | **Preparar o repositório** | Escreve no `.mcp.json` o endereço da plataforma (`yourlab-sessao`), sem chave. Sem ele, a sessão não tem as ferramentas. O teste fica bloqueado até isto estar feito. |
| 2 | claude.ai/code/routines | Criar a tarefa agendada, de cima para baixo: **repositório** (só um), **instruções** (copiar da página), **Network access** = Limited + o domínio, **Network secrets** = Bearer + o domínio + a chave `ylk_…` (criada na página), **Trigger → API** | O proxy da Anthropic junta a chave a cada pedido para o domínio: a chave nunca entra na sessão nem no repositório. O domínio tem de estar também em *Allowed domains*. |
| 3 | Plataforma | Colar o **Fire URL** e o **token** → **Guardar e testar** | O teste abre uma sessão que só chama `confirmar_ligacao`. Um ou dois minutos. |

Com **Ligado** a verde, abra uma tarefa e carregue em **Começar**.

## Se o teste falhar

O pedido que a plataforma envia traz as instruções completas: as que se colam em claude.ai só dizem
para o seguir, e uma colagem antiga continua a servir.

Sem o MCP, a sessão faz um `ping` à plataforma e envia o resultado para
`/api/projects/claude-sessions/report`, com o código do teste (sem chave: o código, aleatório e de uma
só vez, faz de credencial e só pode marcar esse teste como falhado). A página Claude deixa de esperar e
diz o passo que falta:

| A página diz | Falta |
|---|---|
| não encontrou o `.mcp.json` | Passo 1, ou a tarefa agendada tem mais de um repositório |
| a plataforma responde, mas o MCP não carregou | Só um repositório na tarefa agendada, e fora de um projecto do claude.ai |
| Falta a chave | O *Network secret* (Bearer, com o domínio certo) |
| a sessão não chega à plataforma | O domínio em *Network access → Allowed domains* |
| abriu noutro repositório | Mude o repositório na tarefa agendada |

Se nada chega em 5 minutos (o domínio está bloqueado e o relatório também), o teste falha sozinho;
**Cancelar** pára-o antes. Abra a sessão pela ligação na página para ver o que ela fez.

### Melhorar o que o Claude recebe

Na mesma página estão quatro textos, que valem para todos os projectos: como o Claude trabalha (vai
sempre), começar uma tarefa, fazer uma alteração pedida e continuar depois de uma resposta. Cada
**Guardar** faz uma versão nova, que vale a partir da sessão seguinte, e pode voltar a qualquer uma.
Não é preciso voltar a claude.ai. A regra-mestra vai sempre e não se edita.

### O que o Claude pode fazer pelo MCP

Na página **Claude**, em **Ferramentas do MCP**, liga-se ou desliga-se cada ferramenta para todos os
Claudes com chave. As do caminho de uma tarefa (ler, começar, perguntar, concluir, testar a ligação)
ficam sempre ligadas. Além das tarefas e dos artefactos, o Claude pode ler requisitos, documentos e a
actividade do projecto, criar tarefas, pô-las na fila e abrir questões para o cliente.

O texto **Como usar o MCP da plataforma** é o que qualquer Claude recebe ao ligar-se; edita-se e tem
versões como os outros. A regra-mestra é sempre acrescentada no fim.

### Ligar outro Claude (computador ou servidor)

Em **Ligar outro Claude**, **Criar uma chave e pô-la no comando** dá o comando a correr uma vez no
terminal onde está o Claude Code (por exemplo, o servidor da YourLab):

```bash
claude mcp add --transport http --scope user yourlab https://yourlabpt.com/api/projects/mcp --header "Authorization: Bearer ylk_…"
```

`claude mcp list` confirma. Esse Claude usa as mesmas ferramentas e instruções das sessões na nuvem.

## Trocar o token

Faça-o logo que o token apareça onde não devia.

1. Em claude.ai, na tarefa agendada: **Edit**, painel da API, **Regenerate**. O antigo deixa de
   funcionar nesse momento.
2. Cole o novo na página Claude e teste de novo.

## O que se tentou e não serve

| Tentativa | O que aconteceu |
|---|---|
| Correr o trabalho no servidor (`claude -p`) | O servidor tem 3,7 GB de RAM; o Claude Code pede 4 |
| `claude --cloud "<tarefa>"` chamado por um programa | `Error: --cloud requires an interactive terminal` |
| Continuar a mesma sessão: `claude -p "<texto>" --cloud <id>` | `Session not found`, com os ids `cse_…` e `session_…`. Por isso cada ronda abre uma sessão nova |

## Erros vistos

| Mensagem | Causa |
|---|---|
| `claude: command not found` depois de instalar | Falta `~/.local/bin` no PATH: `echo 'export PATH="$HOME/.local/bin:$PATH"' >> ~/.bashrc && source ~/.bashrc` |
| `404 page not found` | O Fire URL estava incompleto, sem o `trig_…` |
| `invalid routine ID` | Foi colado um exemplo, não o endereço do painel |
| `--cloud cannot be combined with --print` | O id da sessão estava vazio |

## Limites

- 30 sessões por hora em cada tarefa agendada, 100 por hora na conta toda.
- O uso conta para o plano. Esgotado, as sessões novas são recusadas até renovar, a não ser que
  a conta tenha créditos de uso ligados.
- O pedido por HTTP está em pré-visualização: a Anthropic pode mudá-lo.

Fontes: [tarefas agendadas e trigger API](https://code.claude.com/docs/en/routines) ·
[ambientes e segredos](https://code.claude.com/docs/en/cloud-environments) ·
[sessões na nuvem](https://code.claude.com/docs/en/claude-code-on-the-web) ·
[plano](claude-sessions-plan.md)
