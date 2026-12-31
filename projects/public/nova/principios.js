/**
 * Os princípios: uma frase por página, porque existe, o que a IA tem de fazer por causa dela, e como se vê
 * que foi cumprida. Uma só fonte para dois leitores: as pessoas lêem-na no cimo de cada página e no Guia;
 * a IA recebe-a em cada pedido (lib/prompt-packs.js), em cada ecrã que desenha (lib/mockup-runner.js), e o
 * Claude com cada tarefa (lib/nova.js, desenhoDaTarefa) e em «ler_guia». Mudar aqui muda para todos.
 *
 * Puro: o mesmo no browser, no servidor e nos testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.Principios = build();
}(typeof self !== 'undefined' ? self : this, () => {
  /** `ia`: uma ordem que se pode verificar, e não um desejo. `prova`: o que uma pessoa olha para saber. */
  const PAGINAS = {
    Hoje: { frase: 'Primeiro o que só uma pessoa pode fazer.', porque: 'A IA trabalha sozinha até precisar de si. Se tudo parecer urgente, o que está mesmo parado passa despercebido.', ia: 'Diga uma coisa de cada vez, e porque é que é a primeira. Não ponha à espera de uma pessoa o que a IA consegue resolver.', prova: 'O que está em cima desbloqueia o trabalho, se o fizer agora.' },
    Caderno: { frase: 'Quem conhece o negócio decide, e cada decisão fica num só sítio.', porque: 'O que se decide numa conversa e não se escreve decide-se outra vez, de outra maneira, por quem não lá estava.', ia: 'Traga perguntas que se respondem em segundos, e nunca a resposta. Separe sempre o que o plano diz, com as palavras dele, do que é ideia sua. Pergunte «e se» em cada caso. Quando duas respostas não puderem ser as duas verdade, diga-o antes de tudo o resto.', prova: 'Alguém que não esteve na conversa lê a última folha e sabe o que se vai fazer, e o que não.' },
    Canvas: { frase: 'Primeiro o problema, depois a solução.', porque: 'Construir a coisa errada custa mais do que construir mal.', ia: 'Descreva uma pessoa, um momento e o que lhe corre mal. Marque como palpite tudo o que ninguém confirmou. Nunca invente um número, um preço ou um nome.', prova: 'Cada resposta diz quem a confirmou, ou diz que é palpite.' },
    Requisitos: { frase: 'Diz-se o que alguém consegue, e como se vê que consegue.', porque: 'O que não se consegue experimentar também não se consegue dar por pronto.', ia: 'Escreva uma acção de uma pessoa, numa frase que o dono do negócio perceba à primeira, sem nomes de ferramentas, endereços nem funções. Junte sempre um caso em que corre bem e um em que corre mal, cada um com «quando» e «então».', prova: 'Outra pessoa lê o caso e consegue fazê-lo na aplicação.' },
    Ecrãs: { frase: 'Vê-se antes de se construir.', porque: 'Mudar um desenho custa minutos. Mudar código custa dias.', ia: 'Desenhe um ecrã com uma só acção principal e dados inventados que pareçam verdadeiros. Mostre também o vazio e o erro. Só há código para um ecrã aprovado, e o código segue-o.', prova: 'Alguém que não o viu nascer usa-o sem ajuda.' },
    Desenho: { frase: 'O que muda muito depende do que muda pouco.', porque: 'Assim, trocar um ecrã, uma base de dados ou um serviço não obriga a mexer nas regras do negócio.', ia: 'As setas apontam para as regras. Uma regra nunca conhece o ecrã, a base de dados nem um serviço de fora: quem fala com eles é um tradutor. Sem círculos.', prova: 'Consegue dizer o que cada parte faz numa frase, sem usar «e».' },
    Código: { frase: 'Primeiro o que se vê, depois como se divide, e só no fim o que se escreve.', porque: 'Código pedido sem se dizer de que faz parte fica bem escrito e no sítio errado.', ia: 'Cada peça tem um só dono e diz o que não faz. As setas vão para as regras. Escreva só o que o pedido lista, com as assinaturas combinadas, e pergunte quando faltar uma peça em vez de a inventar.', prova: 'Escolha uma classe ao acaso: sabe que ecrã a usa, que regra a obriga e em que pedido se escreve?' },
    Decisões: { frase: 'Decide-se tarde o que é caro, e escreve-se porquê.', porque: 'Uma escolha feita cedo de mais decide-se com menos informação. Sem o motivo escrito, ninguém sabe se ainda vale.', ia: 'Traga pelo menos duas opções, com o que se ganha, o que se perde e como se sai. Diga de onde sabe. Nunca escolha por uma pessoa o que custa dinheiro ou não se desfaz.', prova: 'Daqui a seis meses, alguém percebe porque foi assim.' },
    Plano: { frase: 'Uma meta que se consiga mostrar a alguém.', porque: 'O que se mostra acaba-se. O que só se descreve fica sempre quase pronto.', ia: 'Corte o trabalho em partes que uma pessoa abre e experimenta, e nunca em camadas. Comece pela mais arriscada. Uma fase diz o que se entrega e quando fica fechada.', prova: 'No fim da semana há uma coisa nova para abrir.' },
    Proposta: { frase: 'O que se promete é o que se planeia, e o que se planeia é o que se constrói.', porque: 'Quando a proposta e o plano são duas listas, o cliente paga por uma e recebe a outra.', ia: 'As entregas da fase são uma promessa: não as tire nem as troque. Se uma não couber, faça o resto e diga-o. Não fale de valores.', prova: 'Cada fase da proposta existe no plano, com as mesmas entregas.' },
    Trabalho: { frase: 'Uma mudança pequena de cada vez, e nada entra sem ser visto.', porque: 'Uma mudança pequena lê-se em minutos. Dez juntas aprovam-se sem ler.', ia: 'Faça só o que o pedido diz. Escreva primeiro o teste que falha, depois o código. No fim diga o que mudou, o que adivinhou e o que não conseguiu confirmar.', prova: 'Vê o antes e o depois, e consegue experimentar os casos.' },
    Publicar: { frase: 'Só vai para as pessoas o que alguém experimentou, e volta-se sempre atrás.', porque: 'Um erro que se desfaz num minuto é um susto. Um que não se desfaz é uma perda.', ia: 'Nunca publique sozinha. Uma mudança nos dados tem de funcionar com a versão de antes. Escreva a nota para quem usa, e não para quem programa.', prova: 'Sabe que versão está no ar, e qual é a anterior.' },
    Observar: { frase: 'Sem um número, diz-se «não se sabe».', porque: '«Está tudo bem» sem ninguém a medir é o pior aviso que se pode ter.', ia: 'Diga de onde vem cada número e de quando é. Não dê por cumprido o que não se mede. Um erro que apareceu na produção passa a teste.', prova: 'Cada promessa mostra o número de agora, ou diz que ninguém a mede.' },
    Biblioteca: { frase: 'Cada facto tem um só sítio que manda.', porque: 'Dois textos que dizem coisas diferentes fazem a IA escolher um ao acaso.', ia: 'Antes de escrever, procure onde esse facto já está, e mude-o lá. Se encontrar dois que se contradizem, diga quais são e pare aí.', prova: 'Mudar um facto obriga a mexer num só ficheiro.' },
    Definições: { frase: 'O que se corrige duas vezes passa a regra.', porque: 'A IA não se lembra da conversa de ontem. Lembra-se do que está escrito.', ia: 'Leia as regras da casa antes de começar. Se uma impedir o que lhe pediram, diga qual é, em vez de a contornar.', prova: 'O mesmo erro não volta a aparecer.' },
  };
  /** Valem para qualquer código, em qualquer projecto. */
  const CODIGO = [
    'Uma regra do negócio não conhece o ecrã, a base de dados nem serviços de fora, e tem testes que correm sem eles.',
    'Cada facto vive num só sítio. Antes de criar, procure o que já existe e use-o.',
    'O mais simples que resolve. Nada para o caso de um dia fazer falta.',
    'Tudo o que pode falhar tem uma resposta para a pessoa: o que aconteceu, e o que pode fazer.',
    'Nada a fingir em silêncio. Se uma parte é a fingir, vê-se no ecrã e diz-se em decisoes.',
    'O que se apaga ou se envia pede um sim, ou pode desfazer-se.',
    'Dados de pessoas: só os que são precisos, e nunca em registos, endereços ou exemplos.',
  ];
  /** Valem para qualquer ecrã. */
  const ECRA = [
    'Uma só acção principal em cada ecrã. As outras são discretas.',
    'O que mais importa é o maior, e está em cima.',
    'A cor só aparece quando quer dizer alguma coisa. O resto é neutro, sem gradientes.',
    'As palavras são as de quem usa. Um botão diz o que acontece quando se carrega nele.',
    'Pouco de cada vez: o que falta está a um toque, e nunca num painel de lado.',
    'Funciona num telemóvel de 390 pontos, com alvos de pelo menos 44.',
    'O vazio diz por onde começar. A espera diz o que se está a fazer. O erro diz como se sai.',
  ];
  const ordem = (nome) => { const p = PAGINAS[nome]; return p ? `${p.frase} ${p.ia}` : ''; };
  /** O que vai com um pedido à IA sobre estas páginas. */
  const paraIA = (nomes) => { const l = [...new Set(nomes || [])].map(ordem).filter(Boolean); return l.length ? `Os princípios que tem de cumprir, sem excepção:\n${l.map((x) => `- ${x}`).join('\n')}` : ''; };
  /** O que o Claude recebe com cada tarefa de código. */
  const paraCodigo = () => [
    'Cumpra estes princípios. Se um não puder ser cumprido, faça o resto e diga em decisoes qual foi e porquê.',
    'No trabalho:', ...['Trabalho', 'Ecrãs', 'Desenho', 'Publicar'].map((n) => `- ${ordem(n)}`),
    'No código:', ...CODIGO.map((x) => `- ${x}`),
    'Em cada ecrã:', ...ECRA.map((x) => `- ${x}`),
  ].join('\n');
  const paraEcra = () => `Cada ecrã cumpre estes princípios:\n${ECRA.map((x) => `- ${x}`).join('\n')}`;
  const markdown = () => ['## Os princípios', '', ...Object.entries(PAGINAS).flatMap(([n, p]) => [`### ${n}: ${p.frase}`, '', p.porque, '', `**A IA:** ${p.ia}`, '', `**Vê-se que está cumprido quando:** ${p.prova}`, '']), '### Em todo o código', '', ...CODIGO.map((x) => `- ${x}`), '', '### Em cada ecrã', '', ...ECRA.map((x) => `- ${x}`), ''].join('\n');
  return { PAGINAS, CODIGO, ECRA, paraIA, paraCodigo, paraEcra, markdown };
}));
