# Nova plataforma: continuar a partir daqui

Ponto de entrada para quem retoma, pessoa ou IA. Leia este ficheiro, depois `ESPECIFICACAO.md`.

Ramo: `nova-plataforma`. A nova abre em `/projects` (e em `/projects/nova`). A antiga fica em `/projects/antiga` até o dono a dispensar. A nova usa a mesma conta, os mesmos projectos e a mesma sessão.

> **Este repositório é público.** Não escreva aqui nomes de clientes, dados de projectos nem código de repositórios privados.

## Onde está cada coisa

| Ficheiro | O que é |
| --- | --- |
| `projects/lib/nova.js` | O modelo (`project.nova`) e todas as mudanças possíveis (`OPS`). Puro, sem Express |
| `projects/public/nova/c4.js` | O desenho das páginas no quadro de diagramas, e de volta: níveis C4, tipos de relação, o que mudou. Puro, também nos testes |
| `projects/public/nova/jornada-quadro.js` | Uma jornada no quadro de diagramas, e de volta; os passos em linhas; o que falta pensar. Puro, também no servidor e nos testes |
| `projects/public/nova/sequencia.js` | Uma sequência: a árvore, as mudanças, de uma jornada, para o ficheiro e de volta, por palavras, em Mermaid, os casos, o que falta, o confronto com o Desenho e os pedidos. Puro, também no servidor e nos testes |
| `projects/public/nova/sequencias.js` | O quadro das sequências, no Desenho e nas Jornadas, e o que está à volta dele |
| `projects/public/nova/pedir-seq.js` | Pedir ao Claude a partir de uma sequência, e os documentos que faltam |
| `projects/public/nova/frase-clara.js` | O que faz de um requisito uma frase que se percebe: o código que lá está, os termos de quem programa, o que é comprido ou vago. Puro, também no servidor (`lib/fitness.js`) e nos testes |
| `projects/lib/nova-pedido.js`, `projects/public/nova/pedido-texto.js` | A que se pode ligar um pedido, campo a campo, e o texto inteiro que a IA recebe. Puros |
| `projects/lib/nova-documentos.js` | Que documentos o projecto devia ter, quais faltam, e os pedidos que os escrevem |
| `projects/public/nova/caderno.js` | O caderno de decisões: as folhas, o que é uma caixa, o que conta como decidido, o que falta passar, e o que a IA e o cliente lêem. Puro, também no servidor e nos testes |
| `projects/public/nova/decidir.js` | A página Caderno: o que cada toque faz, o que se guarda, a conversa com o cliente, a vista dele, passar para o projecto e imprimir |
| `projects/public/nova/folhas-caderno.js` | Como se vê cada folha: zonas, baralho, tabela, números na frase, percurso, estados, fases. A forma de cada uma está em `ver`, em `caderno.js` |
| `projects/public/nova/maos-caderno.js` | Os gestos: arrastar, deslizar, puxar um número ou uma seta, e as setas do teclado |
| `projects/public/nova/estados.js`, `negocio.js` | Os estados por que uma coisa passa (puro), e Desenho › Negócio |
| `projects/lib/nova-caderno.js`, `packs-caderno.js` | Começar um caderno, a IA que o escreve folha a folha, e o que cada decisão faz ao projecto |
| `projects/public/nova/canvas-guia.js` | O que cada aspecto do canvas quer dizer, os cinco pontos, os cinco degraus, as contas da pontuação e o que é uma frase que serve a qualquer projecto. Puro, também no servidor e nos testes |
| `projects/public/nova/leitura-canvas.js`, `mercado.js` | A leitura dentro da janela de uma caixa, e os concorrentes no mesmo canvas |
| `projects/lib/canvas-leitura.js`, `packs-canvas.js`, `nova-mercado.js` | As fontes de cada aspecto, os dois pedidos à IA com o que recusam, e o que se guarda |
| `projects/public/nova/jornadas.js` | A página das jornadas: o quadro que guarda sozinho e o painel de cada passo |
| `projects/public/nova/requisitos.js` | O editor de requisitos: lista e formulário lado a lado, do repositório e da plataforma |
| `projects/lib/sincronizar.js` | «Sincronizar o repositório» do princípio ao fim, e a proposta à espera de um sim (`data/leituras/`). As rotas estão em `nova-routes.js`, o ecrã em `public/nova/sincronizar.js` |
| `projects/lib/ler-codigo.js` | Do código às partes: aplicações, donos de cada ficheiro, usos contados, serviços de fora, dificuldades. Puro, sem IA |
| `projects/lib/desenho-lido.js` | Do que se leu aos diagramas e a `docs/estado-actual.md`, a partir do que já está desenhado |
| `projects/lib/packs-leitura.js` | O pedido à IA que dá nome às partes novas (`nomear_partes`), e o que se faz com a resposta |
| `projects/scripts/ler-repositorio.js`, `fazer-scan.sh` | A mesma leitura numa pasta qualquer, sem plataforma; num só ficheiro para a skill `yourlab-scan` |
| `projects/lib/nova-trazer.js` | «Trazer para as páginas»: enche Desenho, Jornadas, Perguntas e Canvas com o que já está em `yourlab/`. Puro; repetir não duplica. `verAcerto` e `acertar`: o desenho das páginas passa a ser o do repositório, mostrando antes o que muda |
| `projects/lib/nova-routes.js` | As rotas: ler, mudar, comparar com o código, trazer um diagrama, arquivar ou apagar |
| `projects/public/nova/base.js` | Estado, servidor, janelas, peças de ecrã, `FONTES` (o que se lê de onde) |
| `projects/public/nova/desenho.js` | A mesa de desenho, os níveis, a comparação, os acessos |
| `projects/public/nova/fio.js` | O fio do negócio ao código: os módulos, o que liga cada coisa às outras, e de onde vem cada ligação. Puro, também no servidor (`lib/nova-fio.js`) e nos testes |
| `projects/public/nova/mapa.js` | A página Mapa, a porta para ela (`investigar`), o cartão «Do negócio ao código», confirmar ligações, e o que a procura encontra |
| `projects/public/nova/mesa.js` | A mesa de pedido e o diagrama que volta. O que se pode ligar: `contexto.js`. Da resposta da IA ao ficheiro: `diagrama-ia.js`. Os dois métodos: `lib/packs-mesa.js` |
| `projects/public/nova/estudio.js` | O modo estúdio: a barra, a saída, e o que sobe a ela. As peças marcam-se nas páginas com `em-foco` e `vai-barra` |
| `projects/public/nova/codigo.js` | Desenho, nível 4: o código para se ler, a frase de cada função, e o mesmo em diagrama |
| `projects/lib/code-outline.js`, `code-languages.js` | O código até à função, por linguagem, e o que o comentário diz. Puros |
| `projects/lib/code-notes.js` | O que cada função faz: o que vai à IA, o que se guarda, e quando fica velho |
| `projects/public/nova/guiado.js` | O modo «Guiado» de cada página, e uma mudança do pedido à revisão |
| `projects/public/nova/paginas.js` | `PAGINAS`: as treze páginas e os separadores do modo «Tudo» |
| `projects/lib/nova-registos.js` | Jornadas, dados, versões dos requisitos, aprovações, sinais, avisos |
| `projects/public/nova/fontes.js` | Os números do menu, contados num só sítio; de onde vem cada página; o que não diz o mesmo em dois sítios; o estado agora |
| `projects/public/nova/principios.js` | Um princípio por página, para as pessoas e para a IA. Uma só fonte. Puro |
| `projects/lib/nova-comercial.js`, `projects/public/nova/fases.js` | As fases do plano, a proposta que nasce delas, os pagamentos por fase e as diferenças. O modelo é puro |
| `projects/public/nova/lista-req.js` | Requisitos em Guiado: a lista que se lê, e um requisito aberto |
| `projects/public/nova/icones.js` | Os ícones do menu e da barra |
| `projects/public/nova/hoje.js` | Hoje num projecto e em todos, e «Novo projecto» |
| `projects/public/nova/ecras.js` | A página Ecrãs, e as molduras onde a aplicação corre dentro de uma página |
| `projects/public/nova/rever.js` | Rever uma mudança, do que se vê até ao código |
| `projects/public/nova/conversa.js`, `projects/lib/nova-pagina.js` | «Trabalhar com a IA nesta página»: a conversa, e o que a IA lê e pode mudar em cada uma |
| `projects/public/nova/plano-codigo.js` | O plano do código: os seis passos, o que cada coisa pode precisar, o que falta, o que mudou, e o texto de cada pedido. Puro, também no servidor e nos testes |
| `projects/public/nova/pagina-codigo.js`, `codigo.css` | A página Código. (`codigo.js` é outra coisa: o leitor do código que já existe, no nível 4 do Desenho) |
| `projects/public/nova/ecra-vivo.js`, `projects/lib/ecra-vivo.js`, `projects/lib/ecra-vivo-routes.js` | O ecrã de hoje: ao vivo, a página do repositório ou uma fotografia. Usa-se em Código e em Ecrãs |
| `projects/lib/codigo-lido.js` | Do código que existe para o plano da página Código: ecrãs, módulos, tecnologia e classes, e juntar uma leitura nova à de antes. Puro, sem rede nem IA |
| `projects/lib/nova-codigo.js`, `packs-codigo.js` | O que o projecto diz que pesa no código, os quatro métodos da IA, juntar o que trazem, conferir bibliotecas, mandar pedidos para Trabalho, e os repositórios que o Claude recebe para ler |
| `projects/public/nova/pedido-ia.js`, `quem-responde.js` | Os géneros de pedido, a escolha do modelo, a lista de mudanças ao caderno, e «Que modelo faz o quê» |
| `projects/lib/motores.js`, `llm-call.js` | Que modelo faz que trabalho, e como se fala com cada fornecedor |
| `projects/public/nova/plano-caixas.js` | Ler sem IA as caixas que um plano já numera, e conferir as que faltam |
| `projects/public/nova/promessas.js` | Uma promessa ao lado do que se mede. Puro, também nos testes |
| `projects/lib/nova-ordens.js` | Os pedidos de publicação e o filtro do que o servidor devolve |
| `projects/public/nova/oficina.js` | O que veio da antiga: o editor de diagramas, os ficheiros do repositório, os ecrãs, os requisitos por área, o resultado de uma tarefa |
| `projects/public/nova/diagramas.css` | As cores do editor de diagramas nesta moldura |
| `projects/public/nova/publicar.sh` | Corre no servidor de cada projecto e vai buscar os pedidos |
| `projects/lib/pesquisa.js` | A pesquisa na internet (Tavily) |
| `projects/public/nova/ficheiros.js` | O que vive no repositório: abrir, mudar, versões, decisões, fechar fases, diagramas, código |
| `projects/public/nova/ideias.js` | As perguntas do livro: o texto, o porquê, a página; as ferramentas conhecidas e as etiquetas dos requisitos. Puro, também no servidor e nos testes |
| `projects/public/nova/perguntas.js` | «Porquê?», «Pronto para construir», as decisões que voltam, as regras do projecto, as vistas do Canvas ao lado do quadro, o custo por ciclo |
| `projects/public/nova/padroes.js`, `escrever.js` | «Melhorar com a IA»: a forma que cada texto livre deve ter, e a proposta que a pessoa confirma |
| `projects/public/nova/guia.js` | O guia: cada artefacto, o porquê, como se lê e como se faz. Vai para a página Guia, para cada pedido à IA e para `ler_guia` (MCP). Puro |
| `projects/public/nova/preencher.js`, `pacote-campos.js` | A página Guia, «Preencher o projecto» e a revisão, frase a frase |
| `projects/lib/nova-pacote.js`, `packs-pacote.js` | Os passos que preenchem um projecto, e a pesquisa que vem antes |
| `projects/lib/nova-ia.js` | O que cada botão das páginas manda à IA. Puro: os exames passam pela mesma porta |
| `projects/lib/pack-evals.js`, `ai-cases.js`, `projects/evals/` | Os exames dos métodos da IA, o que as pessoas corrigiram, e a volta que escreve uma versão melhor |
| `projects/lib/packs-desenho.js` | O primeiro desenho da IA, com as regras que tem de cumprir, e o método que melhora métodos |
| `projects/public/nova/pergunta-ia.js` | A pergunta da IA a meio de uma tarefa: o texto de um lado, as opções do outro |
| `projects/lib/nova-ideia.js`, `escolhas.js` | As palavras de quem pediu, frase a frase; e que escolhas da IA são de uma pessoa. Puros |
| `projects/public/nova/ver.js`, `lib/ver-app.js`, `lib/zip.js` | Abrir a aplicação por cima da página, mostrá-la com uma ligação, descarregá-la |
| `projects/public/nova/pecas.js`, `trabalho.js`, `construcao.js` | As peças, a construção, a página de uma peça, e o que vem a seguir |
| `projects/lib/nova-pronto.js` | O que falta para construir, para as páginas e para a porta do Claude. Puro |
| `projects/public/nova/quadro.js`, `quadro.css`, `canvas-model.js` | O quadro do Canvas: as oito caixas, a janela de cada uma, o que uma mudança afecta (`lib/canvas-impact.js`) |
| `projects/public/nova/caixa-pedido.js` | Pedir uma mudança numa caixa ou no canvas inteiro: quem faz (DeepInfra ou Claude no servidor), o antes e o depois, aprovar |
| `projects/public/nova/pedir.js` | O «Pedir» do menu, que leva cada pedido ao seu lugar, e o que a IA está a fazer agora |
| `projects/public/nova/funcoes.js` | O que cada página faz: separar textos, comparar versões, protótipos, fases, quadro, sinais, propostas |
| `projects/public/nova/definicoes.js` | Definições |
| `projects/public/nova/app.js` | Entrar, lista de projectos, menu, endereço, vista do cliente, procurar |
| `projects/tests/nova.test.js`, `nova-perguntas.test.js` | Os testes do modelo; `nova-ordens.test.js` corre o `publicar.sh` verdadeiro; `nova-paginas.test.js` cobre os ecrãs, a revisão, a IA nas páginas, as promessas e as contagens; `nova-comercial.test.js` as fases e a proposta; `principios.test.js` os princípios e as lições |
| `projects/api.js` | Só quatro sítios: registo das rotas, `/projects/nova`, e as listas que escondem o lixo e o arquivado |

> **Uma versão da plataforma anterior ao caderno deita fora `cadernos`, `codigos` e `estados`** ao guardar um projecto: lê só o que conhece. Não ponha uma versão antiga a correr sobre os mesmos dados sem uma cópia.

## Como acrescentar uma função

1. Se guarda alguma coisa nova: uma operação em `OPS` (`lib/nova.js`) e um teste. Se a plataforma já o faz, use a rota que existe com `pedir(...)`.
2. Na página, em `paginas.js`: uma linha com `ac('Nome', função)`. Perguntas à pessoa vão numa `janela(...)`.
3. O que ocupa o ecrã todo abre com `abrirEcra(título, desenha)`, e «Voltar» fecha. Mude a tabela da `ESPECIFICACAO.md`.
4. Se é um artefacto novo, explique-o em `guia.js`. Se é um pedido novo à IA, junte-o a `lib/nova-ia.js`, dê-lhe um método em `skills/_packs/` e pelo menos três casos em `evals/`, um deles `guardado`.
5. Ao mexer em `public/nova/`, suba o `?v=` em `public/nova/index.html`.

## Correr e testar

```
cd projects && node --test tests/nova.test.js     # só o modelo
node --test tests/*.test.js                       # tudo
```

Quatro testes já falhavam antes deste ramo e não têm a ver com ele: CityPass agent runtime, digitalizept boilerplates (13×2), digitalizept etapa/resultado (cores), digitalizept lead process (service worker).

> **Nunca ensaie com um clone ligado ao repositório verdadeiro.** Guardar uma decisão, uma fase, ou aprovar um requisito faz commit e push no ramo principal. Aponte `origin` para um repositório local (`git clone --bare`) antes de arrancar, e arranque sem `GH_TOKEN`.

Para experimentar sem tocar nos dados: copie a pasta do repositório para outro sítio, apague `projects/data`, e arranque lá:

```
cd server && npm install
REQ_PLATFORM_SUPER_ADMIN_EMAIL=eu@example.com REQ_PLATFORM_SUPER_ADMIN_PASSWORD=uma-qualquer PORT=3911 node server.js
```

## Estado

- [x] Modelo, rotas e testes
- [x] As onze páginas, com Guiado e Tudo, em computador e telemóvel
- [x] Subprojectos em todas as páginas
- [x] Mesa de desenho, níveis, «Ver como», vistas e versões
- [x] Comparar com o código, experimentado num repositório real
- [x] Canvas com versões e o que rever; ciclos; decisões adiadas; lixo de 30 dias
- [x] Rever e juntar mudanças da IA (as rotas são as que já existiam; falta experimentar com uma mudança verdadeira)
- [x] Crítica da IA ao desenho, em perguntas, e o desenho enviado com cada tarefa (experimentada com um modelo simulado; falta com o verdadeiro)
- [x] Nenhuma página abre a plataforma antiga
- [x] Cada página posta ao lado do desenho aprovado e corrigida (o modo Guiado foi refeito)
- [x] As funções que faltavam da antiga passaram para a nova, com o editor de diagramas reutilizado
- [ ] O dono confere a nova
- [x] O que estava em «Falta» na tabela da `ESPECIFICACAO.md`: publicar, pesquisar, pausar, comparar rondas, ordenar fases e perguntas
- [ ] Publicar num servidor verdadeiro (ensaiado com comandos inventados)
- [ ] Pesquisar com uma chave verdadeira da Tavily (ensaiado com respostas simuladas)

- [x] As perguntas do livro em todas as páginas (28-12-2026), experimentadas numa cópia com respostas da IA simuladas
- [x] Perguntas da IA com opções para escolher, guia, «Preencher o projecto», primeiro desenho, exames dos métodos (28-12-2026), experimentados numa cópia com um modelo a fingir
- [x] Trabalho refeito com um próximo passo, e saída para tudo o que prende uma mudança (28-12-2026). Experimentado numa cópia com conflitos de git verdadeiros, um ramo protegido e uma IA a fingir. Falta com o GitHub e o Claude verdadeiros
- [x] Peças, construção seguida e «Experimentar» (28-12-2026). Ensaiado do princípio ao fim numa cópia, com um Claude a fingir que escreve num repositório local. Falta com o Claude e o GitHub verdadeiros, e com uma aplicação que precise de servidor
- [x] O caminho refeito depois de construir três aplicações na plataforma verdadeira (28-12-2026): contar, ler, cortar, construir, experimentar e confirmar, sem becos. Ensaiado do princípio ao fim numa cópia, com uma IA e um Claude a fingir. Falta com os verdadeiros, e criar o repositório no GitHub verdadeiro ao começar
- [x] Arquivar projectos e pessoas (28-12-2026)
- [x] As páginas refeitas pelo novo desenho (29-12-2026): fonte e estado em cada uma, Ecrãs, rever pela ordem do que se vê, e a IA em cada página. Ensaiado numa cópia, em computador, telemóvel e tema escuro, com uma IA a fingir. Falta com a chave verdadeira e com projectos verdadeiros
- [x] O aspecto da DIGITU com peças do iOS, um princípio por página, os requisitos numa lista que se lê, e as fases ligadas à proposta e aos pagamentos (29-12-2026). Ensaiado numa cópia, em computador, telemóvel e tema escuro. Falta com projectos verdadeiros
- [x] A leitura de cada aspecto do canvas, com pontuação, e os concorrentes no mesmo canvas (29-12-2026). Ensaiado numa cópia, em computador, telemóvel e tema escuro, com uma IA a fingir. Falta com a chave verdadeira da DeepInfra e com a pesquisa ligada
- [x] Requisitos em frases que se percebem, e o pedido montado e lido por inteiro antes de se enviar (30-12-2026). Ensaiado numa cópia, em computador e telemóvel, com uma IA a fingir e sem IA. Falta com a chave verdadeira: `node projects/scripts/avaliar-ia.js preparar_pedido`, `rascunho_pagina` e `melhorar_texto`
- [x] O nível 4 para se ler, em todas as linguagens, e em diagrama (30-12-2026). Ensaiado numa cópia com ficheiros de quinze linguagens e uma IA a fingir. Falta com a chave verdadeira: `node projects/scripts/avaliar-ia.js explicar_codigo`
- [x] Sincronizar lê também o código, em qualquer repositório, com a IA a dar nome só ao que é novo (30-12-2026). Ensaiado em oito repositórios de quatro linguagens, e numa cópia com uma IA a fingir. Falta com a chave verdadeira: `node projects/scripts/avaliar-ia.js nomear_partes`
- [x] Acertar o desenho com o repositório, as áreas ligadas pelo código e não pelo nome, e o quadro com a largura toda (30-12-2026). Ensaiado com os diagramas verdadeiros da Digitu, numa cópia. Falta carregar em «Usar o desenho do repositório» no servidor
- [x] O Mapa, as ligações do negócio ao código em todas as páginas, a procura em tudo, e o menu de quatro entradas (30-12-2026). Ensaiado numa cópia com 21 áreas e 315 requisitos, e uma IA a fingir. Uma versão anterior da plataforma deita fora `nova.fios` ao gravar: não volte atrás no servidor sem guardar os dados. Visto depois na Digitu verdadeira: um módulo é sempre uma só área, mesmo quando duas são feitas pela mesma parte, e uma função abre-se ali mesmo. Conferiram-se 70 requisitos de 21 áreas contra o código: as rotas montadas por partes (`rota('post', '/x', …)`, `${base}/x`) passaram a ler-se em `lib/code-outline.js`. Falta com a chave verdadeira: `node projects/scripts/avaliar-ia.js ligar_modulos`
- [x] Menos à primeira vista: três páginas no menu, o Mapa como investigação, e o cimo das páginas só com o nome e uma frase (30-12-2026). `tests/nova-simples.test.js` corre o menu e diz se alguma página se perdeu
- [x] A mesa de pedido: a frase, o projecto para ligar e desligar, o pedido inteiro ao lado, e diagramas em que cada caixa diz de onde veio (30-12-2026). Ensaiada com uma IA a fingir; os exames dos dois métodos (`perceber_pedido`, `desenhar_diagrama`) ainda não correram com a chave a sério
- [x] As sequências na largura toda, e o modo estúdio em todas as páginas (30-12-2026). Visto de 1366 a 2560 px, no telemóvel e no tema escuro
- [x] O Caderno copia o plano inteiro, corrige-se no cartão, e escolhe-se entre o rápido, o Sonnet e o Opus (30-12-2026). Ensaiado com uma IA a fingir. **Falta:** correr os exames com a chave do Claude (`node projects/scripts/avaliar-ia.js caderno_corrigir --motor sonnet`, e também `caderno_folha` e `trabalhar_pagina`), e ler PDF e Word digitalizados, que ainda não dão texto
- [x] Ecrã de hoje, próxima versão, e Código a par do repositório (31-12-2026). **Falta:** ver a imagem do Claude com o Chromium (`projects/runner/Dockerfile`) a montar-se no servidor, e pedir-lhe as primeiras fotografias.
- [x] Página Código: ecrãs, estrutura, tecnologia, repositórios, classes e pedidos (31-12-2026). Ensaiada com uma IA a fingir. **Falta:** correr os exames `codigo_*` com a chave do Claude, e um primeiro pedido escrito a sério com um repositório em `/ref`.
- [ ] Os exames com a chave verdadeira: `node projects/scripts/avaliar-ia.js`, e afinar os métodos que passem menos casos
- [ ] As opções com pesquisa verdadeira, e uma revisão com uma mudança verdadeira

## A seguir, por esta ordem

1. O dono experimenta com um projecto real e confirma os desvios da `ESPECIFICACAO.md`.
2. Experimentar «Rever e juntar» com uma mudança real do Claude.
3. Pedir uma crítica com a chave verdadeira da DeepInfra e ler as perguntas: se derem a resposta ou forem vagas, afinar o método em `skills/_packs/criticar-desenho/SKILL.md`.
4. Correr os exames com a chave verdadeira (`node projects/scripts/avaliar-ia.js canvas_ler`, `canvas_concorrente`, `caderno_folha`) e afinar os métodos com o que falhar. O primeiro caderno escrito por uma IA verdadeira já deu três exames novos.
   Experimentar também: opções para decidir, separar uma ata, rascunho do canvas, protótipo. Foram experimentadas só com respostas simuladas.
5. **Depois de o dono conferir:** apagam-se as páginas antigas (`public/index.html` e os seus scripts). **Não apague** os que estão em `data-oficina` no `public/nova/index.html`, nem `task-state.js`: a nova usa-os. As rotas do servidor também ficam.
6. Ligar um servidor: Publicar › Ambientes › «Ligar o servidor» tem os três passos. Comece pelo teste e por «Ver registos», que não muda nada.
7. Ligar a pesquisa: Definições › Plataforma › «Pesquisa na internet».

## Pôr no servidor

1. Reveja o ramo e junte-o a `master`.
2. No servidor, **com os dados do servidor protegidos**:

```
KEEP_SERVER_DATA=1 ./scripts/deploy-pull.sh
```

Sem `KEEP_SERVER_DATA=1`, o script repõe os ficheiros de `projects/data` que estão no repositório por cima dos do servidor. A nova plataforma guarda o seu trabalho nesses ficheiros, por isso perdia-se (fica uma cópia ao lado, em `yourlab-deploy-backups`).

3. Abra `/projects`. Não há migração: `project.nova` nasce vazio na primeira mudança.

Voltar atrás: `git revert` da junção e o mesmo comando. A antiga ignora `project.nova`.

**Cuidado ao voltar a uma versão de antes de 29-12-2026:** não conhece as leituras do canvas, os concorrentes nem as sequências, e a primeira mudança que lá se fizer num projecto apaga-os desse projecto. As sequências que estiverem no repositório ficam lá.

**Cuidado ao voltar a uma versão de antes de 28-12-2026:** ela não conhece as regras, as etiquetas, os papéis dos blocos nem a certeza das decisões, e a primeira mudança que lá se fizer num projecto apaga-os desse projecto. O resto fica.

## Defeitos da plataforma corrigidos pelo caminho

- O texto de um documento colado ou carregado não se lia depois de guardado, e mudar o nome gravava-o vazio. O que ainda está no ficheiro do documento volta a aparecer.
- As datas da cronologia não ficavam guardadas.
- O limite de IA do projecto guardava-se, mas não se via.
- Ao renumerar requisitos, perdia-se o subprojecto de cada um.
- O histórico de um projecto lia as últimas 400 acções de todos os projectos, e depois escolhia as dele: num projecto parado aparecia vazio.
- Os números do menu mudavam de página para página, conforme o que cada uma já tinha lido.
- Aprovar um segundo ecrã escrevia por cima do primeiro.

- **Uma linha «- Nome: texto» escrita por uma pessoa desaparecia ao ler** o Contexto, uma decisão ou uma fase: era tomada por um campo. Perdiam-se assim preços e as alternativas das decisões.
- O «para que serve» de cada parte dos requisitos voltava a «Por definir.» a cada gravação feita na plataforma.
- O nome de cada parte dos requisitos («Cartão digital») era trocado por «Backend» no ficheiro, a cada gravação. Os que já foram trocados não voltam sozinhos: estão no histórico do Git.
- Sem cópia local, «verificar» dizia que não existiam scripts, manuais e ficheiros fora das pastas de código.
- As fases de modelo contavam como plano quando já havia uma quarta.
- Uma pergunta respondida em `questions.md` continuava por responder no caderno.
- Depois de instalar sem reiniciar, a página nova falava com o servidor antigo, e o erro não dizia porquê. Agora a página di-lo, `/api/projects/version` traz o que está mesmo a correr (`running`), e o script de instalação avisa quando não é o mesmo.

## O que foi apagado neste ramo

`projects/data/platform 2.db-shm` e `platform 2.db-wal`: sobras de uma cópia da base de dados que nenhum código lê. As páginas antigas **não** foram apagadas, porque falta o dono conferir a nova. Os `.pre-hybrid.bak` também ficam: o código de reparação usa-os.
