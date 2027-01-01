# Nova plataforma: o que cada página tem de fazer

A referência é o mockup aprovado (artefacto privado do dono, «Plataforma de projectos: UI nova e actual», página «Plataforma completa») e o «Plano de implementação da plataforma». Este ficheiro resume-os sem dados de projectos. **Um desvio não se faz em silêncio: escreve-se em baixo, em «Desvios», e pergunta-se.**

## Princípios

1. **É um ciclo, não uma linha.** Não há passos numerados nem «feito». Cada página diz por causa de quem muda e o que se revê depois.
2. **Guiado e Tudo.** Guiado mostra uma coisa de cada vez. Tudo mostra os separadores com todas as funções.
3. **Todos os projectos › projecto › subprojecto.** As mesmas páginas em cada nível. O que se decide em cima vale em baixo, e a página diz «vem do projecto».
4. **Versões.** Uma em uso e, ao lado, um rascunho. Tarefas começadas acabam na versão antiga; a plataforma só avisa o que rever.
5. **O engenheiro desenha primeiro.** A IA compara e critica depois. Não se desce a um bloco sem uma frase que diga o que faz.
6. **Uma lista de blocos, muitas vistas.** «Ver como», vistas guardadas e níveis lêem os mesmos blocos.
7. **Clientes e acessos são do projecto inteiro,** porque cada pessoa pode entrar em vários produtos.
8. **Apagar é fácil,** e recupera-se durante 30 dias.
9. **A comparação só afirma o que leu,** com ficheiro e linha.

10. **Diz-se de onde vem.** Cada página tem uma linha «Fonte» com o sítio que manda e a hora a que foi lido. O que está escrito em dois sítios aparece em «As fontes não dizem o mesmo», com o botão que acerta uma pela outra.
11. **A pessoa conhece o negócio, a IA faz o trabalho.** Em cada página a IA diz o que vai ler e o que pode mudar, propõe com o antes e o depois, e nada entra sem o sim.
12. **Uma frase por página, para pessoas e para a IA.** Estão em `public/nova/principios.js`, e só lá. Cada uma traz o porquê, a ordem que a IA cumpre e como se vê que foi cumprida. A pessoa lê-a no cimo da página, no Guia e em Definições. A IA recebe-a com cada pedido (`prompt-packs.js`), cada ecrã que desenha (`mockup-runner.js`), cada tarefa de código (`desenhoDaTarefa`, depois das regras do negócio) e em `ler_guia`.
13. **O que se promete é o que se planeia.** As fases do plano são as da proposta comercial. Ver «A proposta e as fases».

## Páginas

O menu está em quatro grupos: Pensar (Caderno, Canvas, Requisitos, Ecrãs, Desenho, Decisões), Construir (Plano, Trabalho), Usar (Publicar, Observar) e Apoio (Biblioteca, Guia, Definições). Os números do menu são contados num só sítio (`contador()`, em `fontes.js`) e são os mesmos em todas as páginas.

Nenhuma página abre a plataforma antiga. **Falta** é o que o desenho aprovado mostra e ainda não existe.

| Página | Porquê | Feito | Falta |
| --- | --- | --- | --- |
| Todos os projectos | Continuar onde ficou | criar, arquivar, lixo, o que espera por si, procurar | |
| Hoje | O que precisa de si | lista ordenada, adiar para amanhã, escolher avisos, subprojectos (criar, editar, arquivar, apagar, passar a projecto) | |
| Caderno | Decidir com quem conhece o negócio | dezanove folhas, cada uma com a forma do que se decide nela, escritas pela IA a partir de um plano ou à mão, o ecrã inteiro para a conversa com o cliente, a vista do cliente, notas e folha livre, passar para o projecto, pedir à IA que leia as respostas, imprimir | |
| Canvas | Quem precisa, e o que é palpite | o quadro do projecto em oito caixas, cada uma aberta numa janela onde se pede uma mudança, se vê o antes e o depois e se aprova, com o que uma mudança afecta e os pedidos para o Claude Code; nove perguntas com exemplo, prova com pessoa e frase, rascunho e perguntas da IA, ver em grande, exportar, guião da conversa, sucesso e limites, regras, riscos, versões lado a lado | |
| Requisitos | O que se consegue fazer | jornadas desenhadas no quadro, criar, editar, aprovar, importar de um texto, mudar vários, prioridade, fase, dentro de outro, testes, os escritos no repositório, protótipos, versões lado a lado | |
| Ecrãs | Ver e experimentar antes de haver código | por jornada e por situação, uma ou duas propostas, comentar uma parte, pedir uma versão com os comentários, pôr ao lado da aplicação, «A pessoa percebeu sem eu explicar?», aprovar, pedir que se construa, percorrer os do repositório | uma ligação pública para um ecrã por aprovar |
| Desenho | De que peças é feito | negócio (quem está à volta, percursos, estados), mesa, níveis, sequências, acessos, comparar dois tipos de pessoa, vistas, ligações com motivo, dados com prazo, diagramas do repositório, código função a função, código sem lugar no desenho, blocos a partir das pastas, comparar com o código, crítica da IA, versões lado a lado, exportar, apresentar | |
| Decisões | O que é caro desfazer | escrever, preparar opções com a IA, aceitar, rejeitar, substituir, adiar com sinal, verificações, exportar, o que falta para construir, procurar opções actuais com as páginas de onde vêm, explicar por outras palavras | |
| Plano | Partes que se acabam | ciclos com a ordem das tarefas, fases (ordem, requisitos, fechar com lição, mudar a ordem e apagar as do repositório), proposta comercial e pagamentos por fase, cronologia, temas | |
| Trabalho | Nada entra sem ver | pedir, rever, juntar, quadro, mudar várias, comentar, responsável, prioridade, dividir com a IA, copiar instruções, fila, sugestões, pausar e continuar, comparar rondas, pedir só a documentação | |
| Publicar | Nas mãos de quem usa | publicar em teste e produção com confirmações, voltar atrás, ver registos, repor os dados do teste, notas de cada versão, registar à mão, alojamento, pedir aprovação ao cliente | |
| Observar | O que aconteceu | sinais com limites e história, problemas com lição, provar o canvas, medidas e as tarefas que mais custaram | |
| Biblioteca | O que entrou e saiu | «De fora» (documentos e atas com sugestões), pacotes técnicos, o que a IA lê, histórico, lixo de 30 dias. As propostas passaram para Plano, e as ideias do livro para o Guia | |
| Definições | O que se escolhe uma vez | projecto, repositório, pessoas, limite de IA, onde corre o Claude, fornecedores, papéis, instruções com versões, ferramentas, casos de teste, GitHub, Google, utilizadores, regras da casa, perguntas do canvas e a sua ordem, pesquisa na internet, preparar a documentação de um repositório que já tem código, conta | |
| O que o cliente vê | Responder sem aprender a plataforma | meta, versões, aprovar ou pedir mudanças, responder às perguntas que lhe mostram, marcar o caderno que lhe partilharam, documentos | |

### O modo Guiado, página a página

Está em `public/nova/guiado.js`. Cada página mostra uma coisa, com os mesmos cartões, frases e botões do desenho aprovado.

| Página | O que mostra |
| --- | --- |
| Hoje | o estado agora (no ar, em teste, o que a IA faz, se as fontes dizem o mesmo) com «Confirmar agora»; «Primeiro isto», uma coisa só, com o que se deve ver; o resto que espera; o ciclo desta semana e as tarefas dele; o que aconteceu desde a última visita; as fontes que não dizem o mesmo, com os dois lados à vista; os subprojectos |
| Todos os projectos | é o nível de cima da mesma página, com o mesmo menu. Escolhe-se em «Onde está». Os projectos em grupos: esperam por si, a andar, falta um passo para começar, em pausa; e o que há para arrumar (nomes repetidos, ensaios). Cada um diz a versão que está no ar e os seus produtos |
| Canvas | uma pergunta, a proposta da IA e «Está certo», «Mudar», «Não sei»; no fim, o que pensamos agora |
| Requisitos | duas partes. **Requisitos:** o primeiro a que falta um caso, com uma pergunta; a lista em palavras de quem lê, por negócio, promessas e engenharia, com o ponto em que cada um está; e cada um aberto com a frase, os casos, a fase, o ecrã e as mudanças. O editor lado a lado abre-se daqui e está em Tudo. **Jornadas:** o quadro, uma raia por pessoa, com o que falta pensar por baixo |
| Ecrãs | os ecrãs de uma jornada em fila; o escolhido, com a situação, a versão e o tamanho; os comentários; a pergunta que o aprova |
| Desenho | duas partes. Partes: a mesa, a dica «Agora» por baixo, e o bloco escolhido editado ali mesmo. Sequências: quem fala com quem, por ordem |
| Decisões | uma lista do que falta decidir; cada uma abre ali mesmo, com as opções e a recomendada; ao decidir pede-se o motivo. À parte, sem contar como espera, os dois pontos de partida da casa. Por fim as já tomadas, e se o código as cumpre |
| Plano | três partes. **Semana:** a meta, a quem se mostra, e as tarefas, a maior primeiro ou pela ordem da pessoa («Subir»). **Fases:** a de agora, com o que se entrega e quando fecha, e todas por ordem. **Proposta:** a proposta feita das fases, o estado dela, e os pagamentos |
| Trabalho | em cima, o próximo passo, um só, e a lista das peças com o que já está feito; por baixo, as outras tarefas em três faixas: Precisa de si, A IA está a fazer, A seguir. Cada cartão diz numa frase em que ponto está e tem um botão. Uma mudança tem três passos: Pedir, Construir, Rever |
| Publicar | o estado agora; o que vai na próxima versão; o que a plataforma confirmou, e o que só a pessoa pode confirmar; o que já saiu. Ligar o servidor só vem em cima quando já há por onde publicar |
| Observar | o que se prometeu a quem usa, ao lado do que se mede (sem número não há verde; as que ninguém mede ficam dobradas); o que se aprendeu, com um campo para escrever logo; o que está a subir, e a que página voltar em cada caso |

### A proposta e as fases

Está em `public/nova/fases.js`, com o modelo em `lib/nova-comercial.js` (puro) e o documento em `lib/proposal-generator.js`.

- **Uma só lista.** As fases lêem-se de `yourlab/phases/` quando as há, e só senão as da plataforma. A proposta nasce delas: o que se entrega, quando fecha, e os requisitos em palavras do cliente, sem números nem termos de engenharia. Ao fazer a proposta só se escreve o que o plano não sabe: os valores e as palavras ao cliente.
- **O que se enviou não muda.** O documento desenha-se do que ficou guardado com a proposta, e não do plano de hoje.
- **O estado diz-o uma pessoa:** por enviar, enviada, aceite, recusada. Só uma está aceite de cada vez.
- **Um pagamento por fase,** além do que se paga ao começar e no fim. Fechar a fase deixa pedir o pagamento dela, e aparece em Hoje. Depois marca-se pedido e recebido.
- **Quando o plano se afasta do que foi aceite,** vê-se nas duas páginas (Plano e Hoje), com os dois textos lado a lado.
- **Com cada tarefa vai a fase:** o que se prometeu, e o que tem de ser verdade no fim. Assim o Claude constrói o que o cliente aceitou.
- **Os valores ficam só em cada proposta,** e nunca nos dados do projecto. Só os lê quem gere o projecto, na página: uma chave de acesso recebe 403, e a IA não os recebe.

### Trabalhar com a IA em cada página

Está em `public/nova/conversa.js`, com o pedido `pagina` em `lib/nova-ia.js` e a lista do que se lê e se pode mudar em `lib/nova-pagina.js`.

- **Antes de perguntar,** a página diz o que a IA vai ler e o que pode mudar.
- **A resposta diz primeiro o que percebeu.** Depois é uma de três: uma resposta, uma proposta (Agora e Proposta lado a lado, porquê, e de onde vem) ou «isto é um pedido», que segue para Trabalho.
- **Os alvos são uma lista fechada, feita pelo código.** Uma proposta para fora da lista deita-se fora, e o texto de «Agora» é o que está guardado, não o que a IA diz.
- **Depois do sim,** diz onde ficou, quem o disse e a que horas, e tem «Anular». **Um não** pede o motivo (Inventou, Falta uma coisa, Está comprido) e segue com ele para outra proposta.
- **Uma correcção que serve para sempre** volta como «Para a próxima», e passa a regra com um toque.
- **No Desenho a lista está vazia:** ali a IA compara, pergunta e explica.

**A caixa onde se escreve** tem uma linha enquanto a pergunta couber nela, e «Enter» envia. À segunda linha abre: mostra o texto todo, colado ou escrito, e «Enter» passa a mudar de linha (envia-se no botão, ou com Ctrl e Enter). Depois da resposta, «Mudar o que escrevi» traz o texto de volta. Cabem 12 000 letras; acima disso diz-se, e nada se corta em silêncio.

### O caderno de decisões

Pedido do Tulio, 29-12-2026: levar para a plataforma, na fase de pensar, um caderno de decisões em papel, para o fazer com o cliente e as respostas preencherem o que já existe.

- **Uma decisão, uma caixa.** Cada caixa tem um código (R4, U2), que serve para falar dela em notas e em conversas, e que nunca se volta a usar. A linha a cheio já estava no plano ou no projecto; a tracejada é uma proposta. A cor da borda é a pessoa. Os casos trazem um «E se»: um «Fica» com o «E se» por responder diz que falta resposta.
- **Começar** com um plano colado, com um documento da Biblioteca, ou só com o que o projecto já diz. A IA escreve uma folha de cada vez e guarda no fim de cada uma; pode ir-se marcando as que já lá estão. Diz-se «do plano» só quando a citação está mesmo no plano, palavra por palavra: quem confirma é a plataforma, e não a IA.
- **Decide-se mexendo na própria coisa** (pedido do Tulio, 29-12-2026: «não baseada só em cliques de botões, mas em interação com os objetos»). A resposta é o sítio onde a coisa está:
  - *zonas* (regras, casos, falhas, âmbito, ferramentas): arrasta-se o cartão para «Nunca muda», «Pode mudar», ou para baixo, para sair. À oitava regra que nunca muda pergunta-se logo qual passa a poder mudar;
  - *números*: estão dentro da frase. Puxam-se para o lado, ou abre-se a escala, com o valor do plano marcado. A palavra a seguir diz quem o muda;
  - *quem vê o quê*: uma tabela, e cada toque muda a casa. Uma pessoa que só entra numa coisa faz uma pergunta;
  - *percurso, estados e fases*: muda-se o desenho. Um passo passa para outra raia, uma entrega para outra fase, e de uma caixa puxa-se uma seta para outra ou para o vazio;
  - *o que mais pesa*: arrastam-se as linhas; *o que se guarda*: uma régua por coisa.
- **Nenhum gesto é o único caminho.** Um toque abre o cartão, com as mesmas zonas por palavras; as setas do teclado mudam de zona e de ordem.
- **No telemóvel, e com o cliente, um cartão de cada vez:** à direita a primeira resposta da folha, à esquerda sai, para baixo a do meio. As palavras por baixo fazem o mesmo, e «Anular» traz o último de volta. O que o plano já dizia não entra no baralho: confirma-se de uma vez. Uma proposta da IA espera sempre por um sim só dela.
- **Escreve-se onde se lê:** por cima do texto do cartão, no fim de uma zona para juntar outro, e no papel da folha livre.
- **A página é a folha.** À vista ficam o nome, a pergunta e a barra. O princípio, os gestos e para onde vai estão no «?»; imprimir, partilhar e trocar o plano, nos três pontos; a IA numa linha no fim. Esta é a única página sem o alternador «Guiado, Tudo» à vista: «Tudo» está nos três pontos.
- **Guarda sozinho.** Várias pessoas marcam ao mesmo tempo, cada uma no seu aparelho; vêem o que as outras marcaram ao fim de poucos segundos.
- **Com o cliente:** «Abrir com o cliente» deixa o ecrã só com o caderno, sem as notas da equipa, e o que se marcar diz em que conversa foi. No fim lê-se «O que ficou decidido». «Partilhar com o cliente» mostra-o na vista dele, onde marca, responde e deixa notas, e mais nada. O texto do plano e as notas só da equipa não saem do servidor para ele.
- **Passar para o projecto** é outro passo, e lê-se antes. O botão conta só o que alguém decidiu; as perguntas sem resposta aparecem à parte e passam em aberto. Cada folha tem um destino, que passa a mandar:

| Folha | Vai para |
| --- | --- |
| O projecto numa página | Canvas |
| Quem está à volta | Desenho, blocos e ligações |
| O percurso | Jornadas |
| Regras do negócio | Regras |
| Os estados por que tudo passa | Desenho, Negócio |
| Casos de uso, Quando corre mal | Requisitos, já aprovados: foi uma pessoa que os marcou |
| Quem vê o quê | Quem entra, e quem vê o quê |
| O que se guarda | Dados, ou uma regra «Não se guarda» |
| As fases | Plano, Fases |
| Depois da primeira versão, e qualquer «Depois» | Decisões adiadas |
| Decisões em aberto, Da regra à ferramenta | Decisões |
| Perguntas | Perguntas |
| O que mais pesa, Só nesta versão, Números, Onde o plano não encaixa, Correu bem se | Ficam no caderno. A IA lê-as daqui, em cada tarefa |

- **Mudar de ideias** muda a mesma coisa no projecto, e não cria outra. O que sai vai para o lixo. Uma jornada mexida no quadro depois de passar não se escreve por cima: diz-se onde a acertar. As fases que vivem no repositório também não.
- **As notas** escrevem-se em qualquer caixa ou na folha livre, que também se risca. **«Pedir à IA que leia as respostas»** lê tudo, diz o que mudou, propõe caixas novas e perguntas para a próxima conversa. Uma caixa nova tem de apontar para uma caixa ou para uma nota; senão deita-se fora.
- **Desenho › Negócio** são os desenhos que se mostram ao cliente: quem está à volta, os percursos e os estados. Os dois primeiros lêem-se dos blocos e das jornadas; só os estados se guardam ali. Partes e Sequências são os de código.

### As sequências

Pedido do Tulio, 29-12-2026: pensar em como as partes se ligam e falam, com ciclos e outros caminhos, e passar isso a pedidos.

- **O mesmo desenho em dois sítios.** Desenho › Sequências tem todas. Numa jornada, «Passos | Sequência» mostra a dela: nasce dos passos, com as setas que voltam atrás em «Repete» e as escolhas em «Se, senão». Depois é livre, e a jornada não muda. Se a jornada mudar, a sequência diz que ficou para trás.
- **O que se desenha.** Partes (pessoa, ecrã, serviço, base, fila, de fora), mensagens (pede e espera, responde, avisa sem esperar), notas, e cinco molduras que cabem umas nas outras: Repete, Se/senão, Só às vezes, Ao mesmo tempo, Se correr mal. Toca-se em quem fala e depois em quem ouve. Com o rato também se arrasta; com o dedo a ordem muda-se nos botões. Tudo se faz pelo teclado.
- **Agora:** diz uma coisa de cada vez. Um ciclo sem fim dito, uma condição por escrever ou uma mensagem sem texto não deixam aprovar.
- **O Desenho ainda não mostra isto:** uma mensagem entre duas partes que não estão ligadas, ou uma parte que lá não está. Junta-se ao Desenho com um botão, ou diz-se que está certo assim. Uma resposta não conta: quem responde não conhece quem perguntou.
- **No repositório** fica em `yourlab/diagrams/seq-….json`, no formato do Archify, com a árvore exacta em `meta.canvas.sequencia`. Se o ficheiro mudar lá, pergunta-se qual está certa, e conta em «As fontes não dizem o mesmo». Uma sequência que já lá esteja pode trazer-se.
- **Pedir ao Claude** só depois de uma pessoa a aprovar. Uma mudança só, ou uma por módulo (quem não depende de ninguém primeiro, e no fim uma que as liga). Cada caminho desenhado é um caso para provar. Lê-se, muda-se ou tira-se cada pedido antes de o criar. A tarefa leva a sequência tal como está na altura (`drawing.sequencia`, por palavras e em Mermaid).
- **Os documentos que faltam** pedem-se no mesmo ecrã, em Desenho › Tudo › Sequências, ou em Biblioteca › O que a IA lê. A lista está em `lib/nova-documentos.js`: só entra o que o projecto precisa. Juntam-se em até três pedidos (porquê, como, entrega), mais um para os que o código deixou para trás. Não deixam mudar código, e o que ninguém disse fica como pergunta. Vão antes dos pedidos de código.
- Nenhuma IA escreve estes pedidos: saem do desenho e da lista.

### Rever uma mudança

Está em `public/nova/rever.js`. A ordem é: o que fica diferente (a aplicação de agora e a da mudança, lado a lado, a funcionar), o que a prende, experimente, as regras do negócio, onde mexeu, perguntar à IA, decidir, e por fim o código. No telemóvel são três passos: Ver, Experimentar, Decidir. O que a pessoa viu guarda-se com o conteúdo que os ficheiros tinham (`versao`, em `change`); uma versão nova começa do zero. Se a IA mudar a mesma mudança enquanto a pessoa a vê, «juntar» não junta: mostra a versão nova. Uma chave de acesso não marca nada disto.

### As perguntas do livro, no sítio onde se decide

Vêm de «Clean Architecture» (Robert C. Martin). O texto de cada uma, com o porquê, um exemplo e a página do livro, está em `public/nova/ideias.js`; o que cada página mostra está em `public/nova/perguntas.js`. Três regras: uma pergunta de cada vez, pode sempre continuar-se, e o que se respondeu não volta (`nova.respondidas`). Ao lado de cada uma há «Porquê?», com um exemplo do próprio projecto quando ele já o tem.

| Página | O que pergunta, ou mostra |
| --- | --- |
| Hoje | «Pronto para construir», só com o que falta; e a decisão adiada cujo sinal pode já ter aparecido (depois de fechar um ciclo ou de registar um problema) |
| Canvas | quatro nomes por cima do quadro: Arquitectura (o quadro arc42, igual), Modelo de negócio, Regras do negócio, Decisões de engenharia. «Seria verdade sem computador?» faz de uma frase uma regra do projecto |
| Requisitos | dois grupos, Negócio (regra, caso de uso, qualidade) e Engenharia (estrutura, código, paradigma, tecnologia). Um cartão do negócio que nomeia uma ferramenta propõe separar-se em dois. Quem pode pedir para mudar; e, na engenharia, que necessidade serve |
| Desenho | o papel de cada bloco (regra, caso de uso, tradutor, ferramenta). Uma seta de uma regra para uma ferramenta leva um «!» e pergunta: tradutor no meio, virar, ou está certo porque |
| Decisões | uma tabela (a favor, contra, de onde vem), «Esperar» sempre entre as opções, a certeza e o que falta saber, e quatro maneiras de descobrir: perguntar, pesquisar mais, experimentar as duas, usar uma peça a fingir |
| Plano | o que a meta serve, as tarefas sem semana, e ao fechar: onde custou mais do que devia, o que se decidiu cedo demais, e o sinal de cada decisão adiada |
| Trabalho | em cada tarefa: serve, não pode partir, a IA recebe. Na revisão: primeiro as regras, depois as escolhas da IA, só depois os ficheiros |
| Publicar | o que falta decidir antes da primeira pessoa real. Publicar em produção sem isso pede uma razão, que fica na versão |
| Observar | as rondas com a IA em cada ciclo, e o sinal que abre a decisão por trás dele |
| Biblioteca | «Ideias do livro» |
| Definições | as perguntas podem mudar-se ou desligar-se, em «Regras da casa e perguntas das páginas» |

**Uma só lista antes do código.** `lib/nova-pronto.js` junta as doze decisões do repositório (`public/artefact-line.js`) e o que se escreveu nas páginas em cinco pontos para o primeiro ciclo, mais cinco que podem esperar, cada um com o seu sinal. As páginas e a porta que o Claude encontra (`buildGate`) lêem a mesma lista. «Construir mesmo assim», com a razão, continua. O que espera vai no contexto da tarefa como `decidedLater`: o Claude pergunta, não decide por si.

**As regras vão primeiro.** `desenhoDaTarefa` põe no princípio do que a IA recebe as regras do negócio, o que a tarefa serve, o que já se decidiu e o que ainda está em aberto.

### O guia

`public/nova/guia.js` explica cada artefacto com as mesmas respostas: o que é, porque existe, como se lê, como se faz, um exemplo bom e um mau, e o que perguntar ao rever. Os exemplos são só para as pessoas: a IA já pôs um deles num projecto como se fosse uma regra dele, por isso não os recebe. **É uma só fonte para dois leitores:** as pessoas lêem-no na página Guia e em «Como se lê», no cimo de cada página; a IA recebe a parte do que vai escrever em cada pedido (`GUIA`, em `lib/prompt-packs.js`), e o Claude pede-a com `ler_guia`. Um artefacto novo entra no guia no mesmo ramo; o teste falha se lhe faltar uma resposta ou se apontar para uma página que não existe.

### Preencher o projecto

A pessoa conta o que sabe, e a IA escreve uma primeira versão de tudo, por esta ordem: o que se lê na internet, canvas (com o modelo de negócio), regras, jornadas, requisitos, desenho, dados, respostas curtas e decisões. O trabalho corta-se depois, uma só vez, em peças. Está em `lib/nova-pacote.js`.

1. **Cada passo lê os rascunhos dos anteriores,** numa cópia do projecto que depois se deita fora. Usa os mesmos métodos dos botões de cada página.
2. **Nada entra sem uma pessoa dizer que sim, e lê-se primeiro o que ela tem mesmo de ler:** o que a IA adivinhou, o que acrescentou sem estar no que se contou, e os dados de pessoas sem prazo. O resto está fechado por baixo. Há um só botão no fim: põe tudo no projecto, o canvas em uso, o desenho com a primeira versão, os requisitos aprovados, e segue para as peças. O que a pessoa mudou é o que entra. No canvas, continua «por provar».
3. **O que a IA não sabe, diz.** Uma resposta que começa por «Falta saber» não entra. Um prazo que ninguém disse fica «por definir».
4. **A pesquisa** precisa da chave da Tavily. As perguntas saem sem o nome do projecto nem do cliente (o servidor deita fora as que os levem). Cada facto tem a página de onde vem, e um número que não esteja nessa página é deitado fora. Os factos ficam em `nova.factos` e vão com os pedidos seguintes. Sem a pesquisa, funciona na mesma, e diz que não pesquisou.
5. Corre no servidor, por trás da página, e grava depois de cada passo. Se o servidor reiniciar, «Continuar de onde ficou».

### A IA que melhora

Cada método da IA (`skills/_packs/*/SKILL.md`) tem um exame: os casos de `evals/<método>.json`, só com projectos inventados, e os que nascem das correcções das pessoas.

- **Um caso** é um pedido igual ao de um botão (passa por `lib/nova-ia.js`) e o que uma boa resposta tem de ter. Quase tudo se verifica sem IA: não inventa números, não nomeia ferramentas, as setas apontam para as regras. O que só um leitor sabe dizer (`juiz`) pergunta-se ao modelo, com sim ou não. Cada caso traz uma resposta boa e uma má, e os testes confirmam que o exame as distingue.
- **«Isto não serve»,** em cada resposta da IA, pede numa frase o que estava mal. Mudar uma proposta antes de a usar também conta. Fica em `data/ai-cases.json`, fora do git, à espera de alguém dizer se é sempre assim. Só então é um caso.
- **«Pedir à IA uma versão melhor»,** em Definições › IA › Instruções e métodos, faz o exame, mostra à IA só os casos à vista que falharam, recebe um método novo e faz-lhe o mesmo exame. **Um em cada três casos fica guardado:** a IA nunca o vê. Se só melhora nos outros, decorou.
- **Nada passa a estar em uso sozinho.** A versão nova fica ao lado, e uma pessoa compara e escolhe.
- Os métodos do Claude (as skills `yourlab-*`) têm os seus casos no repositório `yourlab-skills`, e «Guardar como caso» manda para lá.
- Na linha de comandos, com a chave do servidor: `node projects/scripts/avaliar-ia.js` (todos, ou o nome de um método).

### O primeiro desenho da IA

«Pedir à IA um primeiro desenho» propõe blocos, papéis e ligações a partir das regras e do canvas. Antes de uma pessoa o ver, o servidor confirma que nenhuma regra depende de uma ferramenta, que não há círculos nem blocos sozinhos, e que alguém guarda as regras; se não, devolve-o uma vez à IA com o que está mal. A pessoa vê-o inteiro, tira ou muda blocos, e só depois o põe no quadro.

### Escrever, e a IA arruma a frase

Nas janelas onde se escreve texto livre (`janela`, em `base.js`), a pessoa escreve como lhe sair. «Melhorar com a IA» manda o que está escrito, com a forma que cada campo pede (`public/nova/padroes.js`), e mostra uma proposta por baixo de cada um, com o que falta dizer. A pessoa escolhe «Usar esta» ou «Ficar com a minha», e pode voltar atrás. **A IA nunca troca o texto sozinha, e não acrescenta factos:** o que falta vem como pergunta. Também está no editor de requisitos, na meta do Plano e nas respostas do Canvas em Guiado. O método está em `skills/_packs/melhorar-texto/SKILL.md`.

Estas janelas são largas (até 1080 px; no telemóvel, o ecrã todo), o texto cresce com o que se escreve, os botões ficam sempre à vista em baixo, e «Esc» avisa antes de deitar fora o que se escreveu. Um campo novo que seja uma frase diz a sua forma com `padrao: '…'`.

### O Quadro do Canvas

- **As quatro vistas usam a largura toda do ecrã** (até 2400 px). Modelo de negócio, Regras do negócio e Decisões de engenharia são quadros, e não listas, e enchem também a altura. O desenho da Arquitectura é o mesmo, só mais largo.

Está em `public/nova/quadro.js`. É a terceira vista do Canvas, ao lado de Guiado e Tudo, e a que abre quando o projecto já tem alguma coisa escrita. São as oito caixas do Architecture Inception Canvas (arc42).

- **O desenho do quadro é o do canvas arc42,** com as caixas às cores. **Não se muda sem o dono pedir:** a versão em cartões iguais foi experimentada e recusada (24-12-2026).
- **A janela de uma caixa lê-se de cima para baixo,** a pedido do Tulio (28-12-2026; antes eram camadas, uma dentro da outra). Fundo claro, com a cor da caixa só no topo, e três separadores: O que diz, O que falta, Escrever à mão. As setas, no topo e no teclado, passam à caixa ao lado. O tamanho é o mesmo em todos.
- **Ao lado do que se lê está o pedido à IA,** sem perder o que se está a escrever ao mudar de separador. Uma caixa com um pedido aberto diz no quadro em que ponto está.
- **Uma proposta à espera do seu sim ocupa a janela inteira:** o antes e o depois lado a lado, com as palavras que mudaram marcadas, só as escolhas que mudaram, o que a prende, e os botões sempre à vista em baixo. Um só botão principal.
- **Pedir uma mudança:** em cada caixa, ou no canvas inteiro («Reconstruir o canvas com a IA»), a pessoa escreve o que quer mudar. O pedido é uma tarefa, e o texto novo fica num ramo à parte.
- **Quem faz, escolhe a pessoa, de cada vez:** a DeepInfra para reescrever com o que já está escrito (até um minuto, não lê o código), ou o Claude no servidor quando é preciso ir ao código (alguns minutos). Com os dois prontos, nenhum vem escolhido. O que faltar para usar um deles diz-se ali. O servidor não precisa de ser ligado projecto a projecto.
- **Só texto não espera pelo CI:** uma alteração que não toca em código aprova-se logo, mesmo com os testes a correr. Se o CI já falhou, diz-se e não se junta.
- **Nada muda sem o sim:** vê-se o antes e o depois, e depois aprova-se, pede-se outra versão ou recusa-se. Da DeepInfra só se aproveita a caixa pedida.
- **Não guarda nada de seu.** Uma caixa mostra o texto de `yourlab/canvas.md`, se houver; senão, o que as páginas dizem (respostas do canvas, Desenho, jornadas, decisões); senão, o que os ficheiros do repositório dizem. Cada coisa muda-se onde vive.
- **O que uma mudança afecta:** escolhe-se uma parte do código, ou uma alteração já feita, e acendem as caixas com alguma coisa a ver, com os ficheiros a ler. As partes são os blocos do Desenho que dizem onde está o seu código, ou as do desenho do repositório que mais cobre. Conta o uso directo.
- **Num subprojecto,** mostra o que é dele; o resto diz de que projecto vem.

### Ler um aspecto do canvas, e a pontuação

Pedido pelo Tulio a 29-12-2026: abrir um aspecto tem de o deixar percebido, neste projecto, sem uma frase que servisse a outro.

- **O que cada aspecto quer dizer está num só ficheiro,** `public/nova/canvas-guia.js`: o que é, porque existe, como se lê, os cinco pontos que uma leitura completa responde, o que prende nos outros e os cinco degraus para comparar negócios. A janela da caixa, a IA, as contas e o `ler_guia` (MCP) lêem todos daí. As ideias vêm do arc42 (capítulos 1, 2, 3, 4, 9, 10 e 11), por palavras nossas.
- **A leitura** (`canvas_ler`) junta o que o projecto já diz, de onde vive (canvas, respostas, regras, requisitos, desenho, decisões, caderno), em fontes numeradas (`lib/canvas-leitura.js`). Devolve o que o aspecto quer dizer aqui, cada ponto com as palavras de onde vem, o que prende nos outros, e o que não bate certo.
- **As fontes são os documentos inteiros**, cada um com o seu nome (`doRepositorio` em `canvas-leitura.js`): as secções do `project.md`, cada decisão com as alternativas que ficaram de fora, o que o desenho explica, as regras de todo o sistema com o texto delas. O resumo que o quadro mostra não chega para ler. Uma decisão por aceitar diz «proposta, por aceitar», e as assunções dizem que ninguém as confirmou.
- **Escrito não é confirmado:** o que está em `canvas.md` só conta como confirmado depois de uma pessoa aprovar o ficheiro.
- **O caderno lê os mesmos documentos**, com as perguntas já respondidas, e sabe se o projecto já está em uso. Uma folha feita com molde não passa: as mesmas respostas em todas as perguntas, o mesmo começo mais de três vezes, a mesma pergunta em duas folhas, um valor «do plano» que o plano não tem, ou um choque sem as palavras das duas partes.
- **Nada genérico chega à página.** Em código (`lib/packs-canvas.js`): uma citação que não está na fonte deita o ponto abaixo; um número que ninguém disse, também; uma frase feita, ou sem uma palavra deste projecto, é deitada fora. A IA é avisada uma vez do que caiu e porquê. Se mesmo assim não sobrar uma leitura, não se guarda, e diz-se.
- **A pontuação é contada por nós.** Cada ponto vale de 0 a 3: não está dito, vago, concreto, confirmado. «Confirmado» só existe quando uma pessoa já o confirmou, decidiu ou aprovou. Um ponto que pede uma quantidade fica vago sem ela. A nota diz **quanto se sabe**, e não se o projecto é bom. Um aspecto por ler não conta como zero.
- **Uma leitura envelhece:** guarda a marca do texto de que foi feita. Se ele mudar, a página diz «a reler».
- **Um ponto em falta é uma linha onde se toca.** Quem sabe, responde, e a resposta vai para o texto da caixa ou para a pergunta do canvas; quem não sabe deixa vazio, e a pergunta fica em Perguntas. A janela não guarda respostas.

### Os concorrentes, no mesmo canvas

Está em `public/nova/mercado.js`, no separador «Concorrentes» do quadro. Até seis.

- **Compara-se com degraus, e não com opiniões.** Cinco por aspecto, iguais para nós e para eles, cada um uma coisa que se prova de fora: o preço está à vista, mostra clientes com nome. Os três estados são «tem», «não tem» e «por saber». O silêncio de uma página nunca é um «não tem».
- **Só entra o que traz as palavras e a página.** A página tem de falar daquele negócio. O tamanho e a boa nota só contam ditos por outros, e nunca pela própria empresa.
- **De onde vem:** três pesquisas por concorrente (a primeira só no site dele), ou o texto de uma página colado por uma pessoa, que não precisa da pesquisa ligada. O nome dele sai para o serviço de pesquisa; o do projecto não.
- **O que uma pessoa marca fica por cima da IA,** e o que se colou não se perde na pesquisa seguinte.
- **O que eles têm e nós não** leva a uma decisão nova, já com a pergunta escrita. O cliente do projecto nunca vê nem as leituras nem os concorrentes.

### Pedir, e acompanhar

Está em `public/nova/pedir.js`. O botão «Pedir» está no menu, em todas as páginas. A pessoa escreve o que precisa e diz sobre o que é, e cada coisa vai para o seu lugar: o produto e «fica para depois» para Trabalho, o texto do Canvas para a caixa, uma escolha para Decisões. O que a IA está a fazer aparece debaixo do botão, e um aviso diz quando há alguma coisa para rever.

### Rascunhos da IA

Jornadas, requisitos, dados e ciclos têm «Pedir um rascunho à IA». Cada item só entra se a pessoa o juntar, e diz de que parte do projecto vem.

### Como se publica

A plataforma não entra em servidores. Guarda um pedido; de minuto a minuto, o servidor pergunta se há algum (`public/nova/publicar.sh`) e corre o comando que está escrito **nele**, num ficheiro só dele. Nada do que se escreve na plataforma é executado. O texto que o servidor devolve passa por um filtro que esconde chaves, emails e telefones: é uma ajuda, não uma garantia.

- Um pedido de cada vez por ambiente. Sem resposta em 60 minutos, conta como falhado.
- Voltar atrás muda o código, não os dados.
- Repor dados só existe no teste.
- Se falhar, abre um problema em Observar.

### O que veio da plataforma antiga, tal como estava

O editor de diagramas não foi refeito: são os mesmos ficheiros (`diagram-canvas.js`, `diagram-layout.js`, `archify-*.js`, `code-blocks.js`, `block-explorer.js`), lidos só quando se abre um diagrama. Traz os dez tipos, o desenho à mão, as diferenças para o código, o que está dentro de cada parte e a exportação. `oficina.js` dá-lhe o que ele espera encontrar à volta.

Da antiga vieram também:

- **Requisitos:** o formulário com os casos linha a linha, e a arrumação por parte do sistema, funcionalidade, fase e «dentro uns dos outros», com exportar e apagar todos.
- **Ficheiros do repositório:** todos, com a versão aprovada, o rascunho guardado no aparelho, ver as diferenças antes de guardar, e «O que mais muda?» depois.
- **Ecrãs do repositório,** com as ligações entre eles a funcionar.
- **Repositórios:** escolher da lista da conta, e trazer os que já têm documentação.
- **Desenho, no quadro de diagramas (mudou a pedido do Tulio, 23-12-2026):** o Desenho usa o editor de diagramas da plataforma antiga (`diagram-canvas.js`), não uma mesa própria. Quatro níveis C4: 1 Contexto, 2 Contentores, 3 Componentes, 4 Código; «Onde corre» fica à parte. Cada bloco diz o que é (pessoa, sistema externo, contentor, componente) e a tecnologia. Cada linha diz o tipo de relação, no próprio texto: `guarda marcações [lê e escreve · SQL]`; vale também nos ficheiros `yourlab/diagrams`. Quando ninguém o disse, a página mostra o que se deduz das pontas, sem o escrever. Guarda sozinho; apagar vai para o lixo e «desfazer» recupera. Uma parte nova não herda as linhas de uma que se apagou. O nível 4 lê-se do código.
- **Requisitos, lado a lado (mudou no mesmo dia):** a página abre no editor: lista arrumada (funcionalidade, tipo, parte, prioridade, fase, estado) e, ao lado, o requisito a escrever-se, com os casos. Serve os do repositório e os da plataforma. O que não se guardou fica em rascunho no ecrã. As jornadas passam para o segundo separador.
- **Trazer para as páginas:** um projecto que já tem `yourlab/` no repositório mostra um cartão em Hoje, Canvas, Requisitos e Desenho. Os diagramas de arquitectura passam a blocos e peças, os fluxos a jornadas, as perguntas a perguntas, e o propósito a uma proposta no Canvas. Entra tudo em rascunho, nada se duplica, e o repositório não muda. O mesmo está em Biblioteca › No repositório.
- **Claude já ligado:** a ligação, as chaves e os endereços guardados na plataforma antiga são os mesmos aqui. Definições › IA mostra o que está guardado e quando se testou; os passos só aparecem abertos quando falta ligar. Se a conta do Claude já está no servidor, outro projecto usa-a com um toque.
- **Tarefas:** datas, registar resultado, rever o resultado de um agente, de onde vem e de que depende.
- **Decisões** tomadas dentro de tarefas, que se podem escrever no repositório; e as duas primeiras de um projecto.
- **Aspecto** claro ou escuro; o cliente muda a sua conta; os endereços antigos abrem a página certa.

O que ficou de fora, porque já não se usava ou tem outra forma: o ciclo de «prompt runs» e pacotes para colar noutra IA (hoje é a fila do Claude e «Separar com a IA»), os agentes por projecto, os dispositivos ligados e o piloto do estado de engenharia. As rotas e os dados continuam lá.

### O que não se fez, e porquê

- **Automatismos:** nada muda sozinho, de propósito.
- **Correr os casos de teste da IA na hora:** correm no repositório das instruções.
- **Comparar modelos de IA:** a página mostra o custo, não a qualidade de cada um.
- **Pausar uma sessão na nuvem:** só se pára em claude.ai. As do servidor pausam-se aqui.

### As suas palavras

O que a pessoa conta ao princípio fica em `project.nova.ideia` e vai, tal e qual, com todos os pedidos: preencher, dividir, preparar um pedido, e cada peça que o Claude faz (`pedido` e `frasesDestaPeca`, em `ler_tarefa`). Vale mais do que qualquer documento que a IA tenha escrito a partir dela.

- `lib/nova-ideia.js` corta-a em frases. Ao dividir, cada frase fica ligada às peças que a fazem, ou diz porque não: só explica, fica para depois, ou **falta**, a laranja, com um botão para a pôr numa peça.
- `project.nova.cobertura` guarda isso. Quando as peças estão feitas, «Está tudo o que pediu?» mostra as mesmas frases, com a aplicação aberta, e a pessoa diz «Está lá» ou «Falta».
- O que a pessoa recusou vai com as peças seguintes (`naoQuer`).

### As escolhas da IA

`lib/escolhas.js` separa-as. As de engenharia (uma biblioteca, um formato, uma pasta) entram com a mudança, numa lista fechada, e aceita-as quem junta, com o seu nome, também no repositório. Pergunta-se só o que toca em pessoas, dinheiro ou segurança, uma parte a fingir, um facto que só o dono sabe, ou uma coisa feita de maneira diferente do que pediu. O Claude diz qual é (`para_quem`, `assunto`, `simples`), e as palavras são a rede: uma parte a fingir nunca entra sem se ver.

Dizer que não é uma ordem: pede-se o que se quer em vez disso, a peça volta à IA, e não se junta antes. Ter ou não um ADR no repositório não muda nada para a pessoa: decide-se num só sítio (`…/escolhas`).

### Arquivar

Um projecto arquivado sai de todas as listas, da procura, de Hoje e das ferramentas do Claude, a construção pára, e a ligação para mostrar deixa de abrir. Vê-se no Arquivo, em Hoje de todos os projectos, onde se arquivam vários de uma vez. Uma pessoa arquivada deixa de entrar no mesmo instante, com a sessão e as chaves, e sai de todas as listas; o que fez fica com o nome dela. Nada se apaga, e tudo volta com um botão. Ninguém se arquiva a si próprio.

### Do pedido à aplicação

O caminho está em Hoje, em cinco passos: A ideia, As peças, Construir, Publicar, Melhorar. Só o passo em que se está tem um botão.

- **Peças** (`lib/packs-pecas.js`, `lib/nova-pecas.js`): a IA corta o projecto em peças. Uma peça acaba com alguma coisa que uma pessoa abre e experimenta. Nunca é uma camada («a base de dados») nem trabalho sobre o trabalho («especificar», «validar testes»): o código recusa-as pelo nome. Cada requisito entra numa peça ou fica de fora com a razão. A pessoa muda, tira, junta e troca a ordem antes de aceitar.
- **Uma peça é uma tarefa como as outras,** com as peças de que precisa (`dependencyTaskIds`), «Pronto quando» e «Como experimentar».
- **Construir** (`public/nova/construcao.js` decide; `avancar`, em `lib/workspace-routes.js`, faz): começa-se uma vez, e o servidor começa cada peça quando pode. Uma peça de cada vez, do princípio até juntar: a seguinte parte sempre da aplicação que a pessoa já experimentou. Uma que pare a meio repete-se uma vez; o que a IA sabe consertar pede-se sozinho, duas vezes no máximo.
- **O que a construção nunca faz:** juntar, responder, ou decidir por uma pessoa. Não pergunta porque se começa sem ter tudo decidido: carregar no botão é a resposta, e fica escrito o que faltava.
- **O repositório** cria-se sozinho quando se começa, privado e com o nome do projecto. **O git** é da plataforma e do Claude: uma pergunta sobre ramos ou conflitos nunca chega a uma pessoa.
- **Uma peça tem três respostas:** «Está bem, juntar», «Fazer de outra maneira» (a mesma peça, com o que se quer) e «Não quero esta peça» (sai, e as que esperavam por ela seguem).
- **Quando não consegue continuar, pára e diz porquê:** falta o Claude ou a conta do GitHub, ou a conta do Claude chegou ao limite. Sobrevive a um reinício do servidor (`construcoes.json`).
- **Experimentar** (`public/nova/ver.js`, `lib/ver-app.js`): abre a aplicação por cima da página, no tamanho de um telemóvel ou de um computador, com o que há para experimentar e os botões de decidir. O que ela guarda fica no navegador da pessoa, e está lá na próxima vez. Se precisa de um servidor, ou não tem ecrã, diz-se isso antes de abrir, com o comando e um ficheiro para descarregar.
- **Mostrar a alguém:** uma ligação para qualquer pessoa abrir a aplicação que está no projecto, sem conta. Faz-se e desliga-se à mão (`nova.montra`). É código que ninguém aprovou: corre com `CSP: sandbox`, numa origem à parte, sem acesso à sessão da plataforma.
- **As tarefas de modelo antigas** («Implementar módulos e dados da Fase 2») não se constroem. A página propõe trocá-las por peças, e ficam canceladas, sem se apagarem.

### Uma mudança presa tem sempre uma saída

Regra: nenhum estado de uma tarefa deixa a pessoa sem um botão que a faça andar. Um botão desligado com uma explicação ao lado não chega.

| O que prende | Quem resolve | O botão |
| --- | --- | --- |
| O projecto mudou no mesmo sítio (conflito) | a IA | Resolver com a IA |
| Uma verificação falha, faltam documentos, os testes do repositório falharam, uma escolha foi rejeitada | a IA | Resolver com a IA, tudo de uma vez |
| Uma escolha da IA que é da pessoa | a pessoa | Pode ser assim, ou Quero de outra maneira, ali mesmo |
| Os testes do repositório ainda correm | o tempo | a página actualiza-se sozinha; Ver outra vez |
| Não muda nada | a pessoa | fechar a tarefa, ou pedir outra mudança |
| Já foi juntada no repositório | a pessoa | Fechar a tarefa |
| O repositório recusou: ramo protegido, chave sem licença, sem rede, outra razão | depende | Tentar juntar outra vez, com o que fazer antes |
| A IA parou, não começou ou não está ligada | a pessoa | Começar outra vez, Ligar o Claude, ou copiar o pedido |

- O servidor diz o que prende, em `blocks` (`lib/change-blocks.js`): cada coisa traz o nome, a frase e quem a resolve. A página só desenha. Uma razão nova junta-se lá, e um teste recusa a que não disser quem resolve.
- Os conflitos vêem-se antes de carregar em «Juntar» (`situation` em `lib/changes.js`). O Claude também os sabe ao entregar, em `missing`, e resolve-os logo.
- «Resolver com a IA» (`change/desbloquear`): se o conflito é só em documentos, a IA rápida junta as duas versões na hora (`juntar_versoes`), e recebe só os pedaços em causa, nunca o ficheiro inteiro. Se tiver dúvidas, ou se houver código, vai para o Claude, no mesmo ramo, com o pedido já escrito. A IA nunca junta: quem junta é uma pessoa.
- Uma recusa fica guardada na mudança (`change.tentativa`) enquanto o ramo for o mesmo.
- Junta-se numa cópia à parte, a partir do ramo principal que está no repositório. Ficheiros soltos ou uma cópia atrasada no servidor já não impedem.
- «Começar de novo» rejeita a mudança e repete o pedido a partir do projecto de hoje. Passa a botão visível quando a IA já tentou duas vezes.

## Níveis do desenho

| Nível | O que mostra | Onde |
| --- | --- | --- |
| À volta | pessoas, serviços externos, o sistema | `tipo` pessoa, externo, sistema |
| Aplicações | produtos, gestão do negócio, base comum | blocos sem `pai`; os subprojectos têm `sub` |
| Onde corre | as mesmas aplicações por pasta do repositório | calculado de `ficheiros` |
| Peças | as responsabilidades de um bloco | blocos com `pai` |
| Código | os ficheiros de um bloco e as suas funções | lido do repositório na altura, em Desenho › Níveis › Ver o código |

A IA não pára quando o desenho não chega (28-12-2026, a pedido do Tulio): faz primeiro o que não depende disso, põe o resto atrás de uma fronteira que se troque num só sítio, e escreve a escolha em decisões, para se aceitar ou rejeitar na revisão. Só pára, com `perguntar_pessoa`, em três casos: a tarefa contraria uma decisão aceite, o passo não se desfaz, ou falta um acesso. O servidor recusa as outras perguntas a uma chave de acesso e diz-lhe como continuar. As opções de uma pergunta escolhem-se com um toque (`public/nova/pergunta-ia.js`), e «Decida você, e continue» manda acabar a tarefa sem voltar a perguntar. A regra vai com cada tarefa (`drawing` em `ler_tarefa`, feito por `nova.desenhoDaTarefa`), com as aplicações e as peças do subprojecto da tarefa.

## A crítica da IA

1. Só aparece depois de haver dois blocos, uma frase em cada um e uma ligação. Antes, o botão diz o que falta.
2. Lê o nível que está aberto, o canvas, os títulos dos requisitos e o que já foi respondido. Não lê código.
3. Devolve até cinco perguntas e uma frase sobre o que está bem. Nunca um desenho nem uma solução (quem desenha é outro método, `desenhar`, quando a pessoa o pede). O que fale de blocos inventados, ou não seja uma pergunta, é deitado fora.
4. Mostra uma de cada vez. A pessoa responde «Já mudei o desenho» ou «Está certo assim, porque…», e o motivo fica escrito. A IA não repete o que já foi respondido.
5. Se o desenho mudar depois, a página diz que a crítica é de um desenho anterior.

O método está em `skills/_packs/criticar-desenho/SKILL.md` e pode ter versões, como os outros. Usa a chave da DeepInfra das Definições e conta para o limite mensal do projecto.

## Aspecto

O da aplicação DIGITU, com as peças do iOS, a pedido do Tulio (29-12-2026). As cores estão só no cimo de `nova.css`, em claro e escuro.

- **Cores.** Fundo de pedra `#f3f2ee`, cartões brancos sem borda, raio 20 e sombra leve; verde `#19563b` para a acção; o cartão do projecto e a barra do telemóvel em verde-tinta `#123628`. A cor só aparece onde quer dizer alguma coisa.
- **Uma acção cheia por cartão de topo.** Tudo o resto é branco com um traço fino.
- **Escolher uma de poucas** é uma calha cinzenta com a escolhida em branco. Sem caixas de selecção em bruto.
- **Linhas agrupadas,** com o nome, o valor e uma seta. Etiquetas pequenas em maiúsculas cinzentas. O que mais importa é o maior.
- **No telemóvel,** barra flutuante em baixo (Hoje, Trabalho, Pedir, Plano, Mais) e folhas que sobem de baixo. Alvos de 44 px.
- **A letra é a do sistema.** Nada se pede à Google.
- Sem listas com pontos, sem travessões, sem painéis de lado. Português de Portugal; «projecto», «Definições».

## Desvios do plano, a confirmar com o dono

1. **Onde se guarda.** O plano propunha `yourlab/blocos.json` e `acessos.json` no repositório de cada projecto. Está em `project.nova`, nos dados da plataforma, para funcionar também sem repositório. Passar para ficheiros depois é um exportador.
2. **A mesa tem altura máxima** e desliza por dentro: um projecto real tem mais blocos do que o exemplo, e a dica «Agora» ficava fora do ecrã.
3. **A comparação mostra três diferenças de cada vez,** primeiro os círculos directos. Um repositório real deu mais de cem.
4. **Publicar é um pedido.** O servidor vem buscá-lo de minuto a minuto, em vez de a plataforma entrar nele. Demora até um minuto a começar.
5. **A visita guiada** é uma lista do que cada página faz, e não um passeio passo a passo.
6. **O pedido de aprovação não envia email.** O cliente vê-o quando entra.

7. **As propostas do canvas pedem-se,** num botão que escreve todas de uma vez. No desenho já lá estão. A IA não gasta sem alguém pedir.
8. **Os três tamanhos de um pedido** são uma escolha (Pequena, Normal, Grande), que a IA preenche depois de ler a frase. No desenho eram exemplos já escritos.
9. **Decidir pede o motivo** e escreve a decisão no repositório. Sem repositório ligado não se decide: escolhe-se e adia-se.
10. **«Juntar imagem» em Protótipo** não existe: carrega-se a imagem em Documentos.
11. **Botões a mais do que no desenho,** onde o trabalho real os pede: «Pôr esta versão em uso», «Fechar o ciclo», «Pausar», «Tirar da fila», «Mais sobre este bloco» e o separador «Feitas».
12. **O Canvas tem três vistas,** e não duas: o Quadro mostra o projecto inteiro, a pedido do Tulio (24-12-2026). As perguntas, a prova e as versões ficam como estavam. O texto das caixas está em `yourlab/canvas.md`, e não em `project.nova`, para o Claude Code o ler e corrigir na mesma alteração que o código.
13. **Trabalho em três faixas, Decisões numa lista, e um «Pedir» no menu,** a pedido do Tulio (24-12-2026). No desenho, Trabalho era a lista da semana e Decisões mostrava uma pergunta de cada vez.
14. **As jornadas são um diagrama,** a pedido do Tulio (28-12-2026). No desenho eram uma faixa de texto. Usam o quadro do Desenho (USE-01: nada de novo para desenhar), com uma raia por pessoa ou sistema. Cada passo diz quem, o que sente, que parte da aplicação ajuda e que requisitos nasceram dele. Guarda-se o desenho em `jornada.desenho`; as linhas «Quem: o que faz» lêem-se dele, e são o que o Canvas, as versões e a IA continuam a usar. Até 40 passos e 10 raias. Um passo é uma acção, numa frase curta, e nunca acaba a meio: o texto inteiro fica ao lado, em «Texto completo» (o bloco mostra ≡), e duas acções são dois passos. As jornadas que a importação cortava completam-se sozinhas, a partir do repositório, quando se abre o projecto. Mudar o desenho de uma jornada aprovada devolve-a a rascunho.
16. **A IA também desenha,** a pedido do Tulio (28-12-2026). A regra era o engenheiro desenhar primeiro. Continua a poder; e a crítica continua a só fazer perguntas. O que a IA desenha é uma proposta, e cada bloco diz de onde vem.
15. **O código começa com cinco pontos, e não doze,** a pedido do Tulio (28-12-2026). Os outros não desapareceram: esperam, cada um com o momento em que têm de estar decididos.
16. **As etiquetas e o que um requisito serve ficam em `project.nova.rotulos`,** ao lado do requisito e não no ficheiro do repositório: mudar uma etiqueta não faz um commit. Se o número ou o título mudar, vão atrás.
17. **«Está a ficar mais caro mudar» compara rondas por pedido,** com o último ciclo contra os anteriores. Precisa de dois ciclos com mudanças da IA.

18. **O novo desenho das páginas** (artefacto «Fábrica de software YourLab: novo desenho», pedido pelo Tulio a 28-12-2026) está feito, com estas diferenças:
    - o Canvas fica com as cores do arc42 (ver «O Quadro do Canvas»). O estado de cada caixa está na borda: inteira e simples, com coisas por resolver, ou a tracejado por escrever;
    - não há ligação pública para um ecrã por aprovar: a que existe dura um minuto e só serve a página. Mostra-se no próprio telemóvel;
    - em Projectos, os subprojectos aparecem numa frase, e não dobrados debaixo de cada projecto;
    - «Anular» existe para o que a IA propôs. Acertar duas fontes que não dizem o mesmo faz-se com uma confirmação antes, e desfaz-se no repositório ou no Histórico;
    - um requisito abre na página, com «Voltar», e não numa janela por cima;
    - escolher entre duas versões de um ecrã faz-se em Ecrãs, e não ao criar o projecto;
    - as partes e os acessos do Desenho continuam em `project.nova` (ver o ponto 1).
19. **O primeiro ecrã aprovado é `yourlab/mockup/index.html`, e cada um dos outros tem o seu ficheiro.** Antes, cada aprovação escrevia por cima da anterior.
20. **As sequências têm quadro próprio** (`sequencias.js`), e não o dos diagramas: esse desenha uma sequência, mas não deixa mexer em ciclos nem em escolhas. Guardam-se em `project.nova.sequencias` e vão para o repositório quando uma pessoa quer, porque lá cada gravação é um commit no ramo principal.
21. **Um pedido por módulo não corre ao lado dos outros:** a construção faz uma peça de cada vez, por ordem.
22. **O caderno vive na plataforma, e não no repositório.** O que se decide passa para o sítio que já existia, e é esse que vai para os ficheiros. Os riscos feitos à mão na folha livre ficam para as pessoas: a IA lê as notas, e não o desenho.
23. **O «E se» fica no caso de uso, e não no passo do percurso.** Um caso não diz a que passo pertence, e adivinhá-lo punha perguntas no sítio errado.
24. **O caderno não tem gesto para apagar uma caixa de vez.** Largar em «Sai» guarda-a riscada, porque também é uma decisão. Apagar está em «Mudar tudo».
25. **Não há uma nota para um concorrente.** Pediu-se «saber até onde já chegaram»: a resposta são os degraus provados e quantos estão por saber. Uma nota escondia que não se sabe quase nada de um deles.
26. **Um requisito é uma frase que o dono do negócio percebe à primeira,** a pedido do Tulio (30-12-2026). Os endereços, as funções e os ficheiros vão numa linha à parte, `_Código:_`. Há dois pesos: código dentro da frase trava uma mudança da IA; uma palavra técnica, uma frase comprida ou um «rápido» só avisam. Os que já lá estavam não travam nada: a página de Requisitos diz quantos são, e pede à IA que reescreva uma área de cada vez.
27. **O pedido lê-se por inteiro antes de se enviar,** a pedido do Tulio (30-12-2026). A pessoa escreve uma frase. A IA liga-a ao que o projecto já diz, por esta ordem: porque se faz, regras, o que já se prometeu, desenhos, já decidido, como se constrói aqui, partes e código. Só escolhe de uma lista fechada (`lib/nova-pedido.js`), e cada linha diz o que muda neste pedido. Tira-se, junta-se, ou muda-se o texto à mão. O que se lê é o que se guarda na tarefa e o que a IA recebe, palavra por palavra. Sem IA, o pedido monta-se na mesma, com as linhas que falam das mesmas coisas.
28. **«Comparar com o código» já não pára quando ninguém disse onde ele está** (30-12-2026). A plataforma propõe a pasta de cada peça, pelo diagrama do repositório ou pelo nome, e a pessoa confirma. Sem peças desenhadas, oferece criá-las a partir das pastas. Uma ligação que passa pela rede ou pela base de dados não se vê nos ficheiros: conta-se à parte, e não como diferença. Uma peça lida a meio não acusa ligações em falta.
29. **O nível 4 lê-se,** a pedido do Tulio (30-12-2026). O código abre-se numa página, em qualquer linguagem: os ficheiros, as classes, as funções, o que cada uma recebe, quem a chama e uma frase com o que faz. A frase é a do comentário, a da IA ou a de uma pessoa, e diz-se sempre de quem é. Quando o código muda, fica marcada como velha. O mesmo vê-se em diagrama, com as frases dentro das caixas, e guarda-se no repositório ou passa a peças do nível 3. As frases ficam no servidor (`data/codigo/`), e nunca neste repositório.
30. **Uma página nova, o Mapa, e um menu de quatro entradas,** a pedido do Tulio (30-12-2026): «demasiadas opções e demasiados sítios», e as ligações do negócio ao código como o principal. A área dos requisitos e a parte da aplicação com o mesmo nome são um só **módulo**, e tudo o resto se liga por ele.
    - **O que se liga:** razões, regras, jornadas, requisitos, ecrãs, partes, código, tabelas, decisões e mudanças. A plataforma lê as ligações do que já está escrito (`public/nova/fio.js`) e guarda só o que uma pessoa disse (`nova.fios`).
    - **De onde vem cada uma:** dita por alguém, lida de um nome escrito no texto, ou só parecida. Uma parecida pede um «sim», e nunca conta como certa. A um «não», não se volta a perguntar. A IA também propõe, com a mesma regra.
    - **O mesmo cartão em todo o lado:** «Do negócio ao código» aparece no requisito, na jornada, na decisão, no ecrã, na mudança, na parte do desenho e na função.
    - **Menu:** Hoje, Mapa, Trabalho e Publicar ficam à vista. As outras páginas estão em «Todas as páginas», e nada se apagou. Saíram as linhas «Muda por causa de» e «Ao mudar, reveja», que só ligavam páginas a páginas.
    - **Procurar** encontra tudo, incluindo funções e decisões, e abre para ler em vez de abrir um formulário.
    - Um requisito cujo código foi encontrado diz «Tem código», e não «Por construir». Quer dizer que o nome escrito existe no código, e não que alguém o experimentou.
31. **O desenho das páginas pode passar a ser o do repositório,** a pedido do Tulio (30-12-2026): «diagramas errados, que não se relacionam com o código». Havia dois desenhos: o das páginas, antigo e com ideias misturadas com peças, e o dos ficheiros. Trazer só juntava.
    - **Acertar com o repositório** mostra o que entra, muda e sai, nível a nível, e só muda com o sim. Um bloco que é o mesmo guarda o seu id, e o que aponta para ele. O que sai vai para o lixo, e cada nível fica antes em Versões. Tira-se o visto ao que se quer guardar.
    - Um nível é um desenho só. De dois diagramas do mesmo bloco fica o que diz que é dele (`meta.canvas.part`), e o outro vai para «Outros diagramas». Quem está à volta é o mesmo bloco em todos os níveis.
    - **A área e a parte ligam-se pelo código,** e só depois pelo nome: a parte de uma área é aquela que tem o código que os requisitos nomeiam. Um ecrã é da área cujos endereços chama.
    - **O leitor de código** lê uma rota com vários endereços, e o que um módulo recebe pelo objecto `ctx`.
    - Num espaço estreito, o painel do quadro passa para baixo do desenho.
32. **Sincronizar o repositório lê também o código,** a pedido do Tulio (30-12-2026): o que se fez à mão numa aplicação verdadeira passa a ser um pedido normal, em qualquer repositório. Carrega-se em «Sincronizar», escreve-se «sincroniza o repositório» numa caixa de pedido, ou pede-se ao Claude (`sincronizar_repositorio`).
    - **Primeiro conta-se, depois dá-se nome.** Um programa encontra as aplicações e as partes: cada ficheiro tem um só dono, e cada seta é o número de ficheiros de uma parte que usam a outra. A IA só diz, em português, o que são as partes novas, e arruma os ficheiros sem dono. Não acrescenta partes, não muda números, e não muda um nome que uma pessoa já deu.
    - **Sem IA também se faz:** as partes novas ficam com o nome da pasta, e da próxima vez volta-se a perguntar.
    - **Nada se escreve sem um sim.** Mostra o que entra, sai e muda, o que vai custar a mudar, e que parte cumpre cada área de requisitos. Com o sim, escreve os diagramas e `docs/estado-actual.md` num só gesto, e o Desenho das páginas passa a ser esse. Se alguém mudou um diagrama entretanto, recusa.
    - **O que já está desenhado é o ponto de partida.** Nomes, frases e ligações entre diagramas ficam enquanto o código existir. Uma ligação que o código não mostra fica, e diz-se que está por confirmar. Ler duas vezes seguidas não muda nada, e não gasta nada.
    - **Lê** JavaScript, TypeScript, Python e as outras linguagens do leitor: rotas de Express, Flask, FastAPI, Go, Java, C# e PHP. Não lê ainda as rotas de Django, Rails nem as que o Next.js tira do nome dos ficheiros.
33. **O Mapa sai do menu, e cada página mostra primeiro o essencial,** a pedido do Tulio (30-12-2026): «parece-me um pouco complexo», e o Mapa «não deve estar em evidência, mas ser uma investigação a fundo». Corrige o ponto 30.
    - **Menu:** Hoje, Trabalho e Publicar. As outras páginas estão em «Todas as páginas», que começa fechado; numa delas, vê-se só o nome dessa. No telemóvel: Hoje, Trabalho, Pedir, Publicar e Mais, e «Mais» mostra logo todas.
    - **O Mapa é onde se vai investigar.** Está no grupo «Investigar» e abre-se de onde nasce a dúvida: «Investigar … a fundo», no Desenho, numa área de requisitos, no cartão «Do negócio ao código» e em Hoje. Começa por perguntar o que se quer investigar; quanto está ligado vem depois.
    - **O cimo de cada página é o nome e uma frase.** O princípio, a fonte e «Todas as opções desta página» (o antigo «Tudo») passaram para o fim. Quando se está em todas as opções, há «Voltar ao essencial». No Desenho e nos Requisitos, «Sincronizar» fica ao lado do título.
    - **Hoje** começa pelo que pede uma pessoa. O estado é uma linha que se abre. A volta, a última visita e as fontes estão em «Mais sobre este projecto»; se as fontes não disserem o mesmo, a linha do estado di-lo.
    - **No Desenho, ver e mexer são dois momentos:** as ferramentas aparecem com «Editar». Sem nada desenhado, estão logo lá. A legenda e as versões abrem-se debaixo do desenho. «Onde corre» passou para lá. Num telemóvel, o quadro abre na parte com mais ligações.
    - **Nos Requisitos,** com mais de quarenta, escolhe-se primeiro a área.
    - **Em «Pedir»,** a escolha «É sobre» diz-se numa linha, e só se abre para a mudar.
    - Nada se apagou: tudo o que saiu da vista está a um toque. O que se abre continua aberto enquanto se está na página.
34. **Tudo se pede numa mesa, com o projecto à vista,** a pedido do Tulio (30-12-2026): «mostra-me o pedido antes, todos os artefactos usados, e deixa-me escolher». Antes, pedir um diagrama ia logo à IA, com as regras, o canvas e pouco mais. (`public/nova/mesa.js`, `contexto.js`, `diagrama-ia.js`, `lib/packs-mesa.js`)
    - **A pessoa diz o que quer; a IA diz o que percebeu,** escolhe o que sai (passos, conversa, partes, estados, dados, uma mudança, uma escolha) e liga do projecto o que faz falta. Se duas leituras davam coisas diferentes, pergunta, com respostas para tocar. Sem IA, escolhe-se pelas ligações do Mapa.
    - **O projecto inteiro liga-se e desliga-se:** os módulos, em peças ou em diagrama, e dentro deles as razões, regras, jornadas, ecrãs, requisitos, partes, tabelas, funções, decisões e diagramas. Também se procura em tudo.
    - **O pedido escreve-se ao lado, à medida que se escolhe,** e é palavra por palavra o que a IA recebe. Pode mudar-se à mão. Cabem 40 000 letras; acima disso não se corta, pede-se para desligar. Uma linha que pareça uma chave trava o envio. O método e o formato, que são iguais em todos, também se podem ler.
    - **Cada caixa do diagrama diz de que linhas veio.** A que não veio de nenhuma fica marcada, e pede um «está certa». O que o projecto não diz vem em perguntas, que se respondem ali. Pede-se outra versão dizendo só o que muda.
    - **Onde fica:** a conversa, nas Sequências; os outros, em `yourlab/diagrams/`, com a origem de cada caixa em `meta.canvas.vem`. Só depois de um «Guardar».
    - Uma mudança no produto parte da mesma mesa, e segue para o passo de confirmar que já existia. O texto do Canvas continua a pedir-se em cada caixa.

35. **Os desenhos usam o ecrã todo, e cada página tem um estúdio,** a pedido do Tulio (30-12-2026). (`public/nova/estudio.js`, `sequencias.js`)
    - **Uma sequência enche a largura que há.** As colunas repartem-na toda, e a partir de 1200 px as letras e as setas crescem com ela. Com muita gente, a coluna não desce de 168 px: rola para o lado. Mudar o tamanho da janela volta a desenhar.
    - **O estúdio mostra uma coisa só:** sai o menu, o cabeçalho e o que está à volta; fica a peça em que se trabalha, até ao fundo do ecrã, e uma barra com a saída, a página, as vistas dela, «Pedir à IA» e o ecrã inteiro. Cada página diz qual é a sua peça (`em-foco`) e que botões sobem à barra (`vai-barra`). A que não tem peça fica ao centro, sem a moldura.
    - Nos Requisitos, a peça é o editor: a lista ao lado, um requisito aberto. No telemóvel e em ecrãs baixos, a frase de ajuda sai para o desenho ficar maior.
    - **«Esc» sai,** menos a meio de um texto ou com uma peça do desenho escolhida. O estúdio fica no endereço (`estudio=1`): recarregar ou partilhar abre-o igual. O cliente não o tem.
    - Um pedido que falha na mesa de pedido diz-se ali, e já não deixa uma tarefa para desbloquear em Hoje.

36. **O Caderno copia o plano inteiro, corrige-se no cartão, e escolhe-se quem responde,** a pedido do Tulio (30-12-2026). (`public/nova/plano-caixas.js`, `pedido-ia.js`, `quem-responde.js`, `lib/motores.js`)
    - **Um plano que já numera as caixas não passa pela IA.** Cada «R4 …», «P7 …» entra com o código e com as palavras dele, campo a campo, mesmo sem chave de IA. A IA só arruma o que não se percebeu, e o que ela não trouxer entra na mesma como está escrito. Uma família são três ou mais códigos da mesma letra; a folha sai do nome da secção, e se não se perceber pergunta-se.
    - **O que o plano não diz não entra como se o dissesse.** Numa caixa do plano, um campo cujas palavras lá não estão fica vazio. As ideias da IA pedem-se à parte, dizem «Ideia da IA», contam-se, e tiram-se de uma vez. Ao começar, escolhe-se se as quer.
    - **«Conferir com o plano»** diz, folha a folha, quantas o plano traz e quais faltam. Num plano sem códigos não se consegue contar, e diz-se. Esse lê-se duas vezes, e à segunda só entra o que tem citação.
    - **A IA lê o Caderno inteiro** (até 110 mil letras; um cheio anda pelas 60 mil). Se não couber, o texto e a página dizem que caixas ficaram de fora.
    - **Corrige-se no próprio cartão,** decidido ou não: todos os campos da folha, as respostas possíveis, a ordem e apagar. Escrever um caso: o nome, «Enter», e «Enter» passa de campo em campo até voltar a onde se escreve outro. Também em «Por decidir».
    - **Quatro géneros de pedido:** responder, propor um texto, corrigir o caderno, pensar a fundo. As palavras escolhem, um toque muda. «Corrigir» transforma um texto corrido numa lista de mudanças com o antes e o depois; entram as que ficarem escolhidas, todas ou nenhuma, e um «Anular» repõe tudo (`caderno_varias`). «Pensar a fundo» traz pontos, cada um com os códigos onde está e o que fazer.
    - **Quem responde:** o rápido (DeepInfra) arruma e explica, o Sonnet escreve e responde, o Opus pensa. Muda-se em cada pedido, na mesa de pedido, ao começar o caderno, e por método em Definições, IA, «Que modelo faz o quê». Diz-se sempre quem respondeu e quanto custou. Sem a chave do Claude responde o rápido, e diz-se; se alguém escolheu o Sonnet ou o Opus, não se troca sem dizer.
    - **O modelo e o esforço escolhem-se lado a lado** (31-12-2026), já com o que se sugere para esse género de pedido. Muda-se um sem mexer no outro, o que se mudou fica marcado, e «Voltar ao sugerido» desfaz. O esforço vai de baixo a máximo; o rápido não o tem. Em Definições muda-se o que é sugerido, por género e por método. A escolha anda numa palavra só, «opus:high» (`lerEscolha`).
    - O Sonnet e o Opus pedem uma chave da API do Claude (`sk-ant-api…`), paga por uso. A subscrição que escreve o código não serve aqui.
37. **A página Código: do sistema ao que se manda escrever,** a pedido do Tulio (31-12-2026). É uma página nova; nenhuma das que já havia mudou nem perdeu nada. (`public/nova/plano-codigo.js`, `pagina-codigo.js`, `codigo.css`, `lib/nova-codigo.js`, `lib/packs-codigo.js`)
    - **Seis passos, feitos uns dos outros:** ecrãs, estrutura, tecnologia, repositórios, classes e interfaces, pedidos. Cada um tem um desenho em que se toca, uma lista que se muda à mão, o que está por acertar e o que só uma pessoa sabe. «Está certo» vale enquanto esse passo, e os de que ele saiu, não mudarem.
    - **Cada ecrã, módulo e peça diz de que artefacto vem.** Se uma regra, um requisito ou uma caixa do Caderno mudar depois, a página diz o quê e o que isso toca (`mudados`).
    - **As setas vão para as regras.** Cada tipo de módulo só pode precisar de alguns outros (`TIPOS_MODULO`), e uma peça só usa o que o seu módulo deixa. O que não cumpre aparece em «A acertar», e a IA é chamada uma vez a corrigir.
    - **A tecnologia:** a IA põe duas ou três opções lado a lado, uma pessoa escolhe e escreve porquê. O nome de cada biblioteca confere-se no npm, no PyPI ou no pub.dev, com a versão e a licença.
    - **Os pedidos não são escritos pela IA:** montam-se do plano, sempre da mesma maneira (`pedidos`, `textoPedido`). Dizem de que fazem parte, o que escrever e só isso, o que não escrever, o que já existe, com que se escreve e o que o projecto obriga. Vão para Trabalho por ordem, cada um à espera do anterior.
    - **Outros repositórios,** só do GitHub: o Claude recebe uma cópia sem histórico em `/ref/<pasta>`, só de leitura. Servem de exemplo, de biblioteca, de partes a aproveitar ou de ferramenta.
    - **Parte do que já existe** (31-12-2026). Num projecto com repositório, ecrãs ou desenho, a página enche-se à primeira vez que se abre, sem gastar IA (`lib/codigo-lido.js`): os endereços a que o código responde e o que neles se lê, os módulos, a tecnologia em uso com as versões, as classes, interfaces e rotas com as assinaturas, e quem usa quem, do botão à rota que lhe responde. Só factos: o que ninguém escreveu fica por dizer.
    - **«Explicar com a IA»** lê as linhas de cada coisa e diz o que faz, o que não faz e que requisito ou regra cumpre (`codigo_ler`). Enche só o que estava vazio, uns poucos de cada vez, e não volta a perguntar pelo que já viu.
    - **Ler outra vez** muda os factos e nunca as frases nem as ligações. O que se planeou e já lá está passa a existir. O que saiu do código sai do plano, a não ser que alguém tenha dito alguma coisa dele.
    - **As ligações que a leitura faz** refazem-se em cada leitura; as de uma pessoa nunca se mexem. Um ecrã liga-se aos requisitos que nomeiam os endereços que ele chama; um módulo, à sua parte do Desenho e à sua área de requisitos, que vale por todos os requisitos dela.
    - **Num sistema que já corre não se pergunta «o que falta»:** diz-se o que se quer juntar. O que a IA propôs e não está no código tira-se de uma vez, ou diz-se que é outro nome para uma coisa que já existe (`codigo_juntar`).
    - **O que existe não se manda escrever.** «Pedir uma mudança», ou dizer o que se quer por palavras, põe no pedido só o que muda, e quem já depende disso.
    - **Tudo se liga:** à mão numa coisa, várias de uma vez com um palpite pelo nome, ou escrevendo o requisito que faltava. De um ecrã vai-se às classes, da classe ao código, ao módulo e ao requisito, e as páginas dos requisitos, dos ecrãs, do Desenho e das tarefas dizem que código é o seu (`ligadas`).
38. **Sem pontos de lista,** a pedido do Tulio (31-12-2026). Várias coisas curtas são etiquetas; frases são linhas separadas por um traço. As listas numeradas ficam, porque a ordem conta. (`nova.css`, `pts` em `pagina-codigo.js`)
39. **O ecrã de hoje e a próxima versão, e Código sempre a par do repositório,** a pedido do Tulio (31-12-2026). (`public/nova/ecra-vivo.js`, `ecras.js`, `pagina-codigo.js`, `lib/ecra-vivo.js`, `lib/ecra-vivo-routes.js`)
    - **Em Código, cada ecrã vê-se como está hoje.** Ao vivo, no endereço publicado (o de Publicar), quando o site deixa que o mostrem dentro de outra página; a página dele, servida do repositório sem o servidor por trás; ou uma fotografia. O endereço de um ecrã escreve-se no próprio ecrã, quando o código não o diz.
    - **As fotografias** põem-se à mão (escolher, colar, largar, ou muitas de uma vez, pelo nome do ficheiro), tira-as o navegador do servidor (endereços públicos em https, e páginas do repositório), ou pede-se à IA que ponha a aplicação a correr com dados inventados e as guarde em `yourlab/ecras/` (`E12.png`, `E12-computador.png`). Quando o código do ecrã muda depois da fotografia, diz-se.
    - **Não se espera para ver.** As páginas do repositório fotografam-se sozinhas, por trás, quando se abre Código ou Ecrãs, e outra vez quando o código delas muda. Os ficheiros de um commit pedem-se ao GitHub uma vez só (`doCommit`). Uma moldura que ainda não abriu diz-o, e um ecrã que só existe com a aplicação a correr diz que lhe falta a fotografia.
    - **Uma página mostrada aqui não tem origem própria,** e por isso pede os seus programas como «null»: o servidor deixa-os passar só nesses endereços (`VE_APLICACAO`, em `server/server.js`).
    - **Em Ecrãs parte-se do que existe.** Ao lado do ecrã de hoje desenha-se a próxima versão, a partir do código dele. Aprovada, passa sozinha para Código: o que muda no ecrã, com o desenho em `yourlab/mockup/`, ou um ecrã novo por escrever (`ecra_para_codigo`). Feita e lida do código, volta a ser o ecrã de hoje.
    - **Um ecrã já feito entra como está.** «Trazer ecrãs já feitos» recebe uma página `.html` com tudo lá dentro, e mostra-a a funcionar, com os seus botões. Não passa pela IA: a versão seguinte traz-se do sítio onde se fez, e pede outro sim. A página corre fechada: não lê nada desta plataforma, e não fala com mais ninguém. O que a IA desenha continua a mostrar-se sem guiões.
    - **Código lê-se sozinho.** Com a página aberta pergunta-se em que versão está o repositório (`sinc`), e se mudou lê-se outra vez, sem IA. O que está na plataforma e ainda não está no repositório diz-se no cimo, com «Pedir à IA» em cada coisa. O plano também se escreve no repositório (`yourlab/codigo.md`), quando uma pessoa manda.
    - **Pede-se em qualquer passo.** Os pedidos deixaram de ser o sexto passo: são um botão ao lado. A caixa «Pedir à IA» fala da coisa que está aberta, e mostra o pedido inteiro antes de ele ir. Um pedido vai sozinho, com os que escrevem aquilo de que precisa, e não com todos os que estão antes na lista.
    - **Uma leitura do disco de cada vez.** Depois de o servidor arrancar, dois pedidos ao mesmo tempo podiam pôr uma cópia antiga do projecto por cima do que se acabava de gravar. Há agora um só projecto em memória (`split-store.js`, `api.js`).
40. **Os estados desenham-se sem nada por cima de nada,** a pedido do Tulio (31-12-2026). O segundo desvio do mesmo estado vai para a coluna do lado. Cada seta que não vai direita tem uma faixa só dela entre as caixas, e o que se diz dela escreve-se inteiro onde não houver nada: se não couber, o espaço alarga. (`cena`, em `public/nova/estados.js`)
41. **As jornadas são caminhos de cliques, por actor,** a pedido do Tulio (31-12-2026). (`public/nova/caminhos.js`, `jornadas-mapa.js`)
    - **Primeiro escolhe-se quem anda.** Uma pessoa, ou não: um serviço de fora, um relógio. De uma pessoa vêem-se os ecrãs que usa, em colunas: onde começa, a um clique, a dois. De quem não é uma pessoa, os passos das jornadas dele.
    - **Cada linha é um clique.** Dentro de cada ecrã está tudo em que se toca, e a seta sai dessa linha. O que não sai do ecrã também lá está. As setas que voltam atrás só se desenham quando interessam, por cima das caixas e nunca através delas.
    - **Onde não se vê como se chega, diz-se.** Um ecrã de onde se vai para outros e a que nada leva também é um princípio, com essa marca, até alguém dizer que se começa ali ou que botão o abre.
    - **Um caminho de cada vez.** Escolhe-se uma jornada, ou toca-se num ecrã, e só esse caminho fica à vista, numerado, no mapa e numa tira com as fotografias.
    - **Diz-se o que é comprido.** Conta-se cada clique; passando de cinco, avisa-se. Diz-se se há um caminho mais curto, e que botão poupava mais.
    - **Não há uma segunda cópia.** Os cliques são os do plano do código (`cliques` em cada ecrã): lêem-se do código (o texto do botão e o que ele abre) e dos ecrãs desenhados, sem IA, e outra vez quando mudam. Um clique que uma pessoa junta entra no pedido desse ecrã, e sai de lá quando o código já o tem.
    - **Uma jornada guarda o seu caminho** (`percurso`). Se um ecrã deixar de ter aquele botão, a jornada diz que se partiu, e onde. Os passos de uma jornada feita no mapa escrevem-se sozinhos; os que alguém desenhou não se mexem. Uma jornada antiga procura-se no mapa pelos passos dela, e uma pessoa confirma.

## Por decidir

- As partes, as ligações e os acessos do Desenho passam para ficheiros do repositório? Hoje são a única coisa do desenho que a IA lê da plataforma e não de lá.

- A equipa do dono pode ver as conversas dos clientes finais?
- Pessoas diferentes por subprojecto, ou só por projecto?
- Criar o repositório sozinho ao criar um projecto? Hoje pergunta se já existe, e há um botão para criar.
42. **Uma proposta pode ser só de uma parte do plano,** a pedido do Tulio (31-12-2026). Em «Fazer a proposta», uma fase sem valor fica de fora. A proposta diz ao cliente quais ficaram para depois, com orçamento próprio. Quando ele aceita, essas fases não aparecem como diferenças entre o plano e a proposta; uma fase escrita depois aparece. Mudar uma fase em Plano, Fases mostra logo o que se mudou.
43. **O quadro do Canvas mostra as escolhas de engenharia,** a pedido do Tulio (31-12-2026). «Restrições técnicas» diz a tecnologia que os requisitos já fixam. «Hipóteses de arquitectura» diz as outras escolhas (estrutura, código e paradigma) e o que está por decidir. O quadro não guarda uma cópia: lê os requisitos com etiqueta de engenharia e as decisões abertas.
44. **Passar uma fase do Caderno outra vez não apaga o que o Plano já diz dela** (31-12-2026): o que se entrega no fim e as semanas ficam, se o Caderno não os tiver.
45. **A proposta que o cliente vê são poucas páginas, com o desenho do site,** a pedido do Tulio (31-12-2026). (`lib/proposta/visual.js`)
    - **O desenho é o de `styles.css`, na raiz.** Páginas pretas, cor de papel e lima, Inter Tight com uma linha em Instrument Serif, e poucas palavras. As letras e o logótipo vão dentro do ficheiro: abre igual sem internet.
    - **Um ficheiro serve para tudo.** Lê-se no telemóvel, mostra-se em ecrã inteiro («Apresentar»: setas, toque ou clique) e guarda-se em PDF, uma página A4 deitada por ecrã. O que não couber numa página encolhe até caber.
    - **O preço diz o que inclui.** Três colunas: incluído, não incluído, e o que trata o cliente. Os custos de todos os meses têm página própria, e diz-se que estão fora do preço.
    - **Pode haver uma parte que não se paga em dinheiro,** em troca de outra coisa, e coisas pagas por inteiro ao começar. As contas dos pagamentos seguem as duas (`computePaymentMilestones`).
    - **Por dentro.** Se se disserem, há mais três páginas: a parte principal e o que faz; os valores de cada fase em ecrãs, lógica e base de dados (a soma tem de dar o valor da fase, ou a proposta não se faz); e os módulos desenhados, com uma seta por ligação.
    - **Paga ao assinar, e depois só o que aceita.** Com 0 % para o fim, não há pagamento final. A página dos pagamentos diz cada valor e quando, e destaca os maiores.
    - **Depois do lançamento.** A manutenção tem um valor fixo por mês e, se se quiser, uma parte do que o cliente receber: a página faz as contas de três exemplos. Outra página diz quando se decide se o projecto continua, e o que acontece em cada caso.
    - **Prazo com meta e máximo,** o que já está decidido, e uma sugestão que se diz e não se exige.
    - **A proposta seguinte começa pela última,** com os mesmos valores e textos. O texto completo, com requisitos e entregas, continua em «Descarregar em texto».
    - Na plataforma, o documento corre numa origem só dele: mostra-se e imprime-se, e não lê nada da plataforma.
