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

## Páginas

Nenhuma página abre a plataforma antiga. **Falta** é o que o desenho aprovado mostra e ainda não existe.

| Página | Porquê | Feito | Falta |
| --- | --- | --- | --- |
| Todos os projectos | Continuar onde ficou | criar, arquivar, lixo, o que espera por si, procurar | |
| Hoje | O que precisa de si | lista ordenada, adiar para amanhã, escolher avisos, subprojectos (criar, editar, arquivar, apagar, passar a projecto) | |
| Canvas | Quem precisa, e o que é palpite | nove perguntas com exemplo, prova com pessoa e frase, rascunho e perguntas da IA, ver em grande, exportar, guião da conversa, sucesso e limites, regras, riscos, versões lado a lado | |
| Requisitos | O que se consegue fazer | jornadas, criar, editar, aprovar, importar de um texto, mudar vários, prioridade, fase, dentro de outro, testes, os escritos no repositório, protótipos, versões lado a lado | |
| Desenho | De que peças é feito | mesa, níveis, acessos, comparar dois tipos de pessoa, vistas, ligações com motivo, dados com prazo, diagramas do repositório, código função a função, código sem lugar no desenho, blocos a partir das pastas, comparar com o código, crítica da IA, versões lado a lado, exportar, apresentar | |
| Decisões | O que é caro desfazer | escrever, preparar opções com a IA, aceitar, rejeitar, substituir, adiar com sinal, verificações, exportar, o que falta para construir, procurar opções actuais com as páginas de onde vêm, explicar por outras palavras | |
| Plano | Partes que se acabam | ciclos, fases (ordem, requisitos, fechar com lição, mudar a ordem e apagar as do repositório), cronologia, temas | |
| Trabalho | Nada entra sem ver | pedir, rever, juntar, quadro, mudar várias, comentar, responsável, prioridade, dividir com a IA, copiar instruções, fila, sugestões, pausar e continuar, comparar rondas, pedir só a documentação | |
| Publicar | Nas mãos de quem usa | publicar em teste e produção com confirmações, voltar atrás, ver registos, repor os dados do teste, notas de cada versão, registar à mão, alojamento, pedir aprovação ao cliente | |
| Observar | O que aconteceu | sinais com limites e história, problemas com lição, provar o canvas, medidas e as tarefas que mais custaram | |
| Biblioteca | O que entrou e saiu | documentos (abrir, mudar o nome, separar com a IA), atas com sugestões, propostas e pacotes, histórico, lixo de 30 dias | |
| Definições | O que se escolhe uma vez | projecto, repositório, pessoas, limite de IA, onde corre o Claude, fornecedores, papéis, instruções com versões, ferramentas, casos de teste, GitHub, Google, utilizadores, regras da casa, perguntas do canvas e a sua ordem, pesquisa na internet, preparar a documentação de um repositório que já tem código, conta | |
| O que o cliente vê | Responder sem aprender a plataforma | meta, versões, aprovar ou pedir mudanças, responder às perguntas que lhe mostram, documentos | |

### O modo Guiado, página a página

Está em `public/nova/guiado.js`. Cada página mostra uma coisa, com os mesmos cartões, frases e botões do desenho aprovado.

| Página | O que mostra |
| --- | --- |
| Hoje | o que pede uma pessoa, uma de cada vez, com «Agora não»; por baixo, os subprojectos e em que ponto estão |
| Todos os projectos | é o nível de cima da mesma página, com o mesmo menu. Escolhe-se em «Onde está» |
| Canvas | uma pergunta, a proposta da IA e «Está certo», «Mudar», «Não sei»; no fim, o que pensamos agora |
| Requisitos | a jornada em faixa, quem faz o quê, e o que acontece se correr mal |
| Desenho | a mesa, a dica «Agora» por baixo, e o bloco escolhido editado ali mesmo |
| Decisões | uma pergunta e as opções, com a recomendada; ao decidir pede-se o motivo |
| Plano | a meta da semana |
| Trabalho | a lista desta semana; uma mudança tem três passos: Pedir, Construir, Rever |
| Publicar | o que a plataforma confirmou, e o que só a pessoa pode confirmar |
| Observar | o que está a subir, e a que página voltar em cada caso |

### Rascunhos da IA

Jornadas, requisitos, dados e ciclos têm «Pedir um rascunho à IA». Cada item só entra se a pessoa o juntar, e diz de que parte do projecto vem.

### Como se publica

A plataforma não entra em servidores. Guarda um pedido; de minuto a minuto, o servidor pergunta se há algum (`public/nova/publicar.sh`) e corre o comando que está escrito **nele**, num ficheiro só dele. Nada do que se escreve na plataforma é executado. O texto que o servidor devolve passa por um filtro que esconde chaves, emails e telefones: é uma ajuda, não uma garantia.

- Um pedido de cada vez por ambiente. Sem resposta em 60 minutos, conta como falhado.
- Voltar atrás muda o código, não os dados.
- Repor dados só existe no teste.
- Se falhar, abre um problema em Observar.

### O que não se fez, e porquê

- **Automatismos:** nada muda sozinho, de propósito.
- **Correr os casos de teste da IA na hora:** correm no repositório das instruções.
- **Comparar modelos de IA:** a página mostra o custo, não a qualidade de cada um.
- **Pausar uma sessão na nuvem:** só se pára em claude.ai. As do servidor pausam-se aqui.

## Níveis do desenho

| Nível | O que mostra | Onde |
| --- | --- | --- |
| À volta | pessoas, serviços externos, o sistema | `tipo` pessoa, externo, sistema |
| Aplicações | produtos, gestão do negócio, base comum | blocos sem `pai`; os subprojectos têm `sub` |
| Onde corre | as mesmas aplicações por pasta do repositório | calculado de `ficheiros` |
| Peças | as responsabilidades de um bloco | blocos com `pai` |
| Código | os ficheiros de um bloco e as suas funções | lido do repositório na altura, em Desenho › Níveis › Ver o código |

Nos dois primeiros níveis a IA pára e pergunta quando o desenho não chega. Nas peças, só avisa na revisão. A regra vai com cada tarefa (`drawing` em `ler_tarefa`, feito por `nova.desenhoDaTarefa`), com as aplicações e as peças do subprojecto da tarefa.

## A crítica da IA

1. Só aparece depois de haver dois blocos, uma frase em cada um e uma ligação. Antes, o botão diz o que falta.
2. Lê o nível que está aberto, o canvas, os títulos dos requisitos e o que já foi respondido. Não lê código.
3. Devolve até cinco perguntas e uma frase sobre o que está bem. Nunca um desenho nem uma solução. O que fale de blocos inventados, ou não seja uma pergunta, é deitado fora.
4. Mostra uma de cada vez. A pessoa responde «Já mudei o desenho» ou «Está certo assim, porque…», e o motivo fica escrito. A IA não repete o que já foi respondido.
5. Se o desenho mudar depois, a página diz que a crítica é de um desenho anterior.

O método está em `skills/_packs/criticar-desenho/SKILL.md` e pode ter versões, como os outros. Usa a chave da DeepInfra das Definições e conta para o limite mensal do projecto.

## Aspecto

Fundo `#f2f2f7`, cartões brancos com raio 12, destaque `#f4ebcd`, principal `#d4af37`, secundário `#e9e9ee`, ligações `#7a5b0c`, texto claro `#55555b`, certo `#1f7a36`, aviso `#92400e`. Inter. Alvos de 44 px. Sem listas com pontos, sem caixas de selecção em bruto, sem travessões na interface. Português de Portugal; «projecto», «Definições».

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
10. **«Juntar imagem» em Protótipo** e **«Registar resultado» de uma tarefa** não existem: carrega-se a imagem em Documentos, e o resultado escreve-se num comentário.
11. **Botões a mais do que no desenho,** onde o trabalho real os pede: «Pôr esta versão em uso», «Fechar o ciclo», «Pausar», «Tirar da fila», «Mais sobre este bloco» e o separador «Feitas».

## Por decidir

- A equipa do dono pode ver as conversas dos clientes finais?
- Pessoas diferentes por subprojecto, ou só por projecto?
- Criar o repositório sozinho ao criar um projecto? Hoje pergunta se já existe, e há um botão para criar.
