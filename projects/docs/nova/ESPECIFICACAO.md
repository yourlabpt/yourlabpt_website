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

Estado: **feito** funciona na página nova; **abre a antiga** leva à página antiga, no sítio certo; **falta** ainda não existe em lado nenhum.

| Página | Porquê | Feito | Abre a antiga | Falta |
| --- | --- | --- | --- | --- |
| Todos os projectos | Continuar onde ficou | criar, arquivar, lixo, o que espera por si, procurar | | |
| Hoje | O que precisa de si | lista ordenada, subprojectos (criar, editar, arquivar, apagar) | | escolher avisos; adiar um item para amanhã; passar um subprojecto a projecto |
| Canvas | Quem precisa, e o que é palpite | nove perguntas com exemplo, prova com pessoa e frase, versões, perguntas, riscos | guião da conversa com o cliente, sucesso e limites | proposta da IA e aprofundar com a IA dentro da página; comparar duas versões lado a lado; exportar |
| Requisitos | O que se consegue fazer | criar, editar, aprovar (pede o que falta para testar), tarefa, lixo | fases, ordem, testes, importar; gerar ecrãs | jornadas; versões do conjunto |
| Desenho | De que peças é feito | mesa (criar, ligar, arrastar, descer), À volta, Aplicações, Onde corre, peças, acessos, «Ver como», vistas, versões, trazer de um diagrama, comparar com o código, crítica da IA em perguntas | outros diagramas | página de dados (entidades, prazos); exportar e apresentar; ler o código de uma peça função a função |
| Decisões | O que é caro desfazer | aceitar, rejeitar, adiar com sinal, verificar agora | escrever decisão nova, substituir | pesquisar opções actuais dentro da página |
| Plano | Partes que se acabam | ciclos com meta, tarefas do ciclo, fechar com lição | fases, cronologia | temas |
| Trabalho | Nada entra sem ver | pedir, editar, pôr na fila, começar, responder, rever ficheiros e verificações, juntar, pedir alteração, rejeitar, sugestões, lixo | quadro, mais opções da tarefa, fila | comparar rondas lado a lado; mudar várias |
| Publicar | Nas mãos de quem usa | registo de teste e produção com confirmações, alojamento, vista do cliente | pedir aprovação | publicar e voltar atrás pela plataforma |
| Observar | O que aconteceu | problemas com lição, provar o canvas, medidas do trabalho | | sinais lidos do servidor (demora, uso, erros, folga) |
| Biblioteca | O que entrou e saiu | documentos, atas, histórico, lixo de 30 dias | abrir documento, sugestões da ata, gerar propostas, anular | |
| Definições | O que se escolhe uma vez | projecto, repositório (ligar, criar), convidar, arquivar, apagar, chaves, conta | IA, plataforma, papéis, limites | |

## Níveis do desenho

| Nível | O que mostra | Onde |
| --- | --- | --- |
| À volta | pessoas, serviços externos, o sistema | `tipo` pessoa, externo, sistema |
| Aplicações | produtos, gestão do negócio, base comum | blocos sem `pai`; os subprojectos têm `sub` |
| Onde corre | as mesmas aplicações por pasta do repositório | calculado de `ficheiros` |
| Peças | as responsabilidades de um bloco | blocos com `pai` |
| Código | função a função | falta |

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

## Por decidir

- A equipa do dono pode ver as conversas dos clientes finais?
- Pessoas diferentes por subprojecto, ou só por projecto?
- Criar o repositório sozinho ao criar um projecto? Hoje pergunta se já existe, e há um botão para criar.
