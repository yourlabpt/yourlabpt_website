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
| Decisões | O que é caro desfazer | escrever, preparar opções com a IA, aceitar, rejeitar, substituir, adiar com sinal, verificações, exportar, o que falta para construir | procurar opções actuais na internet |
| Plano | Partes que se acabam | ciclos, fases (ordem, requisitos, fechar com lição), cronologia, temas | mudar a ordem ou apagar fases escritas no repositório |
| Trabalho | Nada entra sem ver | pedir, rever, juntar, quadro, mudar várias, comentar, responsável, prioridade, dividir com a IA, copiar instruções, fila, sugestões | comparar rondas lado a lado; pausar a meio |
| Publicar | Nas mãos de quem usa | registo de teste e produção com confirmações, alojamento, pedir aprovação ao cliente | publicar e voltar atrás pela plataforma; repor os dados do teste; ver registos do servidor |
| Observar | O que aconteceu | sinais com limites e história, problemas com lição, provar o canvas, medidas | |
| Biblioteca | O que entrou e saiu | documentos (abrir, mudar o nome, separar com a IA), atas com sugestões, propostas e pacotes, histórico, lixo de 30 dias | |
| Definições | O que se escolhe uma vez | projecto, repositório, pessoas, limite de IA, onde corre o Claude, fornecedores, papéis, instruções com versões, ferramentas, casos de teste, GitHub, Google, utilizadores, regras da casa, perguntas do canvas, conta | mudar a ordem das perguntas do canvas |
| O que o cliente vê | Responder sem aprender a plataforma | meta, versões, aprovar ou pedir mudanças, responder às perguntas que lhe mostram, documentos | |

### Porque falta o que falta

- **Procurar na internet:** a plataforma não tem um serviço de pesquisa ligado. A IA diz o que confirmar na fonte.
- **Comparar rondas:** só se guarda o número da ronda. As mudanças de cada uma estão no git.
- **Publicar, voltar atrás, registos e dados do teste:** mexem no servidor. Precisam de uma decisão do dono.
- **Pausar a IA:** o Claude corre até ao limite de voltas ou de minutos. Pode tirar-se a tarefa da fila.
- **Automatismos:** nada muda sozinho, de propósito. A criação automática de tarefas já estava desligada na plataforma antiga.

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
2. **A dica «Agora»** está por cima da mesa, e não por baixo: com muitos blocos ficava fora do ecrã.
3. **A comparação mostra três diferenças de cada vez,** primeiro os círculos directos. Um repositório real deu mais de cem.
4. **Publicar regista, não publica.** Publicar pela plataforma mexe no servidor e precisa de uma decisão.

5. **A visita guiada** é uma lista do que cada página faz, e não um passeio passo a passo.
6. **O pedido de aprovação não envia email.** O cliente vê-o quando entra.

## Por decidir

- A equipa do dono pode ver as conversas dos clientes finais?
- Pessoas diferentes por subprojecto, ou só por projecto?
- Criar o repositório sozinho ao criar um projecto? Hoje pergunta se já existe, e há um botão para criar.
