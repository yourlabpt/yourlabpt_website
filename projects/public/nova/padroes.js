/**
 * A forma que cada texto livre deve ter, para se poder confirmar e usar. A pessoa escreve como
 * fala; a IA arruma para esta forma (lib/prompt-packs.js, melhorar_texto); a pessoa confirma.
 * Puro: o mesmo no browser, no servidor e nos testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.Padroes = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const PADROES = {
    livre: { forma: 'Uma ou duas frases curtas e directas, que respondem só ao que se pergunta.', exemplo: 'A dona recebe um aviso logo que alguém desmarca.' },
    regra: { forma: 'Uma só frase, afirmativa e curta, que é sempre verdade, mesmo sem computador. Sem dizer como o programa o faz.', exemplo: 'Cada hora é só de uma pessoa.' },
    pergunta: { forma: 'Uma pergunta que acaba em «?», sobre uma só escolha, e que não traz já a resposta.', exemplo: 'Como avisamos a dona quando alguém desmarca?' },
    perguntaCliente: { forma: 'Uma pergunta aberta, em palavras que uma pessoa sem conhecimentos técnicos percebe, sobre uma só coisa.', exemplo: 'Quando alguém desmarca à última hora, o que faz hoje?' },
    sinal: { forma: 'Um acontecimento que se consegue ver ou contar, a começar por «quando».', exemplo: 'Quando houver mais do que um salão.' },
    canvas: { forma: 'Uma ou duas frases concretas que respondem à pergunta: quem, o que acontece, e quanto, se a pessoa o disse.', exemplo: 'A dona marca no papel, e duas pessoas ficam com a mesma hora.' },
    meta: { forma: 'O que alguém consegue fazer no fim, numa frase, com quem, o quê e onde. Vê-se a funcionar.', exemplo: 'Uma cliente marca uma hora livre pelo telemóvel.' },
    motivo: { forma: 'O motivo da escolha: o que pesou mais, e do que se abdica. Uma ou duas frases.', exemplo: 'A dona já usa o WhatsApp todos os dias. Pagamos por mensagem, mas são poucas.' },
    licao: { forma: 'O que se ficou a saber, e o que se vai fazer de outra maneira.', exemplo: 'As clientes marcam à noite. O lembrete passa a sair de manhã.' },
    facto: { forma: 'O que aconteceu, onde, e quanto custou. Sem culpas nem opiniões.', exemplo: 'Mudar a hora de abertura obrigou a mexer em três sítios.' },
    problema: { forma: 'O que se vê, onde, e desde quando. Sem adivinhar a causa.', exemplo: 'A página de marcar demora dez segundos a abrir, desde ontem.' },
    pedido: { forma: 'O que se quer ver a funcionar, para quem, e o que não pode mudar.', exemplo: 'Avisar a dona ao fim de duas horas sem resposta. Os avisos que já existem ficam iguais.' },
    correccao: { forma: 'O que está mal, onde se vê, e o que se espera ver em vez disso.', exemplo: 'No telemóvel, o botão «Marcar» fica escondido. Tem de se ver sem deslizar.' },
    titulo: { forma: 'O que uma pessoa consegue fazer, a começar por um verbo no infinitivo. Até dez palavras, sem ponto final.', exemplo: 'Marcar uma hora livre pelo telemóvel' },
    tarefa: { forma: 'Uma só mudança, a começar por um verbo no infinitivo. Até doze palavras, sem ponto final.', exemplo: 'Recusar uma hora que já está ocupada' },
    pronto: { forma: 'Um caso por linha. Cada linha diz uma coisa que se vê a funcionar, ou que não pode mudar.', exemplo: 'A segunda pessoa recebe um aviso.\nA primeira marcação fica como estava.' },
    acontece: { forma: 'Só o que faz a acção começar, sem «quando» no princípio e sem dizer o que o sistema faz.', exemplo: 'uma cliente desmarca uma hora' },
    faz: { forma: 'Só o que o sistema faz, a começar por um verbo no infinitivo. Uma só acção, que se consegue testar, com palavras que o dono do negócio usa. Sem «o sistema deve», sem endereços nem nomes de funções.', exemplo: 'avisar a dona no telemóvel' },
    shall: { forma: 'Uma frase inteira com a palavra SHALL em maiúsculas: «O sistema SHALL …». Uma só obrigação, que se consegue testar, com palavras que o dono do negócio usa. Sem endereços, nomes de funções nem ficheiros.', exemplo: 'O sistema SHALL avisar a dona quando uma cliente desmarca.' },
    medida: { forma: 'Quanto, ou em quanto tempo. Só o que a pessoa disse: nunca inventar um número.', exemplo: 'ao fim de duas horas' },
    teste: { forma: 'O que se faz e o que se tem de ver, sem depender de abrir um ecrã.', exemplo: 'Desmarcar uma hora cria um aviso para a dona.' },
    razao: { forma: 'Porque é preciso: o que corre mal sem isto, para quem.', exemplo: 'Sem o aviso, a hora fica vazia e a dona perde dinheiro.' },
    notas: { forma: 'O que mudou para quem usa, em palavras de quem usa. Uma novidade por frase. Sem termos técnicos.', exemplo: 'Já pode desmarcar pelo telemóvel até à véspera.' },
  };
  const de = (id) => PADROES[id] || PADROES.livre;
  /** Campos de texto que não são frases para arrumar: listas de pastas, textos colados, comandos. */
  const SEM_IA = new Set(['ficheiros', 'rawText', 'contentMarkdown', 'c', 'k', 'fases', 'body', 'instructions', 'passos', 'r', 'descriptionMarkdown', 'regras', 'constitution']);
  /** O que cada campo pede, quando não o diz: os mais usados têm sempre o mesmo nome. */
  const POR_CAMPO = { motivo: 'motivo', licao: 'licao', lesson: 'licao', detalhe: 'problema', notas: 'notas', question: 'perguntaCliente', note: 'correccao', m: 'correccao', quando: 'pronto', shall: 'shall', acceptanceCriteria: 'pronto', deliverables: 'pronto' };
  /** O padrão de um campo de janela, ou '' se a IA não o deve arrumar. */
  const doCampo = (c) => (c.padrao !== undefined ? c.padrao : c.tipo === 'texto' && !SEM_IA.has(c.id) ? POR_CAMPO[c.id] || 'livre' : '');
  return { PADROES, de, doCampo };
}));
