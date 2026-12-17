# Ligar um projecto às sessões do Claude

Como a plataforma abre sessões do Claude na nuvem, uma por tarefa. Faz-se uma vez por projecto.
Testado em 2026-12-17, no servidor da YourLab, com a conta Claude Pro da YourLab.

| Parte | Estado |
|---|---|
| A. Tarefa agendada com trigger, em claude.ai | Testado: abriu a sessão |
| B. Acesso da sessão à plataforma (MCP) | Prova-se com «Testar a ligação», na página Claude |
| C. Ligar na plataforma | Construído e testado com um Claude falso. Falta o deploy e uma tarefa real |

**Nunca** escreva o token neste ficheiro, numa conversa ou no repositório. Se acontecer, gere outro
(secção D).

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
criada. O servidor da YourLab só faz o pedido.

## A. Em claude.ai: criar a tarefa agendada

Precisa de um plano Claude pago (Pro serve) e do repositório no GitHub.

1. Instale a [app do Claude no GitHub](https://github.com/apps/claude) no repositório do projecto.
2. Entre em [claude.ai/code/routines](https://claude.ai/code/routines) **com a conta que vai pagar o uso**.
3. Crie uma tarefa:
   - **Nome:** `YourLab · <projecto>`
   - **Repositório:** só o deste projecto. Com mais de um, o `.mcp.json` da parte B não é lido.
   - **Instruções:** para o teste, as de baixo. Para trabalhar a sério, as que a plataforma mostra na
     página **Claude**. Colam-se uma só vez.

   ```text
   O bloco routine-fire-payload traz o pedido de uma pessoa, enviado pela plataforma YourLab. Faz o que ele pede, neste repositório.
   ```

   Sem esta referência ao `routine-fire-payload`, o Claude ignora o texto enviado.
4. Em **Edit → Trigger → +**, escolha **API**.
5. Copie o **Fire URL** com o botão do painel. Tem de trazer um id que começa por `trig_`.
6. Clique em **Generate token** e guarde-o num gestor de passwords. Só aparece uma vez.

### Testar a partir do servidor

Não é preciso ter o Claude instalado no servidor. O comando confirma o endereço, pede o token sem o
mostrar e abre uma sessão que só lê:

```bash
read -rp "Cole o Fire URL copiado do painel: " U; ID=$(grep -oE 'trig_[A-Za-z0-9]{10,}' <<< "$U" | head -1); if [ -z "$ID" ]; then echo "Esse endereço não tem o id da tarefa. Copie-o do painel do trigger API."; else read -rsp "Token: " T; echo; curl -sS -X POST "https://api.anthropic.com/v1/claude_code/routines/$ID/fire" -H "Authorization: Bearer $T" -H "anthropic-beta: experimental-cc-routine-2026-04-01" -H "anthropic-version: 2023-06-01" -H "Content-Type: application/json" -d '{"text":"Lê yourlab/GUIDE.md e diz em três linhas para que serve. Não mudes nenhum ficheiro."}'; echo; unset T; fi
```

Resposta certa: traz `claude_code_session_id` e `claude_code_session_url`. A sessão aparece em
[claude.ai/code](https://claude.ai/code).

## B. Dar à sessão acesso à plataforma (MCP)

Sem isto a sessão abre, mas não consegue ler a tarefa nem dizer que acabou.

1. **No repositório:** um `.mcp.json` com o endereço da plataforma e sem chave. O botão **Preparar**, na
   página Claude, escreve-o:

   ```json
   {
     "mcpServers": {
       "yourlab-sessao": { "type": "http", "url": "https://yourlabpt.com/api/projects/mcp" }
     }
   }
   ```

   O nome é diferente de `yourlab` de propósito: esse é o do Claude no seu computador, e um igual no
   repositório passava-lhe à frente.
2. **Na plataforma:** no passo 4 da página **Claude**, **Criar chave para as sessões** (começa por `ylk_`; só
   aparece nesse momento). A chave pode tudo o que a sua conta pode pelo MCP, menos juntar, rejeitar,
   aprovar e responder. Revoga-se em **Conta → Claude**.
3. **Em claude.ai:** edite o ambiente na nuvem que a tarefa agendada usa:
   - **Network access:** acrescente `yourlabpt.com` aos domínios permitidos.
   - **Network secrets → Add secret:** tipo **Bearer**, site `yourlabpt.com`, e a chave `ylk_…` como
     valor. Assim a chave nunca entra na sessão nem no repositório.

## C. Na plataforma

Na página **Claude**, no menu (só administradores), abra o projecto:

1. Cole o Fire URL e o token. O token fica cifrado no servidor e não volta a ser mostrado.
2. Carregue em **Preparar**, que escreve o `.mcp.json` da parte B.
3. Copie as instruções que aparecem e cole-as na tarefa agendada, no lugar das do teste.
4. Carregue em **Testar a ligação**. Abre uma sessão que só responde à plataforma: confirma o trigger, a
   chave, o domínio e se é o repositório certo. Demora um ou dois minutos e gasta um pouco do plano.
5. Com **Ligado** a verde, abra uma tarefa e carregue em **Começar**.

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

## D. Trocar o token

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
