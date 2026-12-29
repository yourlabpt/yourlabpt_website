/**
 * As perguntas do livro (Robert C. Martin, «Clean Architecture»), no sítio onde se decide.
 * Cada uma diz em que página aparece, a ideia por trás, e um exemplo. O texto pode mudar-se em
 * Definições (lib/nova.js, `casa.livro`). Puro: o mesmo no browser, no servidor e nos testes.
 *
 * `livro`: a página do PDF. As que dizem «nossa» não vêm do livro: são desta plataforma.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.Ideias = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const IDEIAS = [
    { id: 'pronto', pag: 'Hoje', ideia: 'Decidir tarde, com mais informação', pergunta: 'O que falta para começar a construir?', livro: 'páginas 120 e 121',
      porque: 'Para começar bastam poucas decisões: para quem é, quem usa, as partes e as regras. O resto decide-se melhor depois, quando se sabe mais.', exemplo: 'Num salão, saber que cada hora é só de uma pessoa é preciso já. Escolher a base de dados pode esperar.' },
    { id: 'acordar', pag: 'Hoje', ideia: 'Adiar não é esquecer', pergunta: 'Esta decisão adiada já deve acordar?', livro: 'página 180',
      porque: 'Uma decisão adiada tem um sinal: o que tem de acontecer para voltar a ela. Se ninguém olhar para o sinal, a decisão chega tarde de mais.', exemplo: '«Que base de dados usar?» pode esperar até haver um segundo salão. Quando ele aparece, já se sabe muito mais.' },
    { id: 'regra', pag: 'Canvas', ideia: 'Uma regra do negócio existe sem computador', pergunta: 'Seria verdade sem computador?', livro: 'página 153',
      porque: 'Se fosse verdade com papel e lápis, é uma regra do negócio. Não deve mudar quando se muda o ecrã ou a base de dados, por isso vem primeiro.', exemplo: 'Um salão com um caderno também dá cada hora a uma só pessoa.' },
    { id: 'palpite', pag: 'Canvas', ideia: 'Um palpite não é uma decisão', pergunta: 'Isto já está decidido, ou é só um palpite?', livro: 'página 121',
      porque: 'Quando se escreve o nome de uma ferramenta no princípio, ela parece decidida, e tudo o resto se arruma à volta dela. Se for só um palpite, diga-o: o desenho fica livre para a trocar.', exemplo: 'Escrever «WhatsApp» no Canvas porque a dona o usa. Pode vir a ser email.' },
    { id: 'quem', pag: 'Requisitos', ideia: 'Uma coisa deve mudar por causa de uma só pessoa', pergunta: 'Quem pode pedir para mudar isto?', livro: 'página 65',
      porque: 'Quando duas pessoas diferentes podem pedir mudanças à mesma parte, uma acaba por partir o que é da outra. Se são duas, separe em dois.', exemplo: 'A dona muda os preços. O contabilista muda o que vai na factura. São duas partes, mesmo que hoje estejam no mesmo ecrã.' },
    { id: 'ferramenta', pag: 'Requisitos', ideia: 'O que o negócio precisa não tem nome de ferramenta', pergunta: 'Isto fala de uma ferramenta. Separamos em dois?', livro: 'página 155',
      porque: 'A necessidade dura anos e a ferramenta troca-se. Escritas na mesma frase, trocar a ferramenta parece mudar o negócio.', exemplo: '«Avisar a dona por WhatsApp» são duas coisas: a dona sabe logo, e o aviso vai por WhatsApp.' },
    { id: 'semecra', pag: 'Requisitos', ideia: 'Testar a regra, e não o ecrã', pergunta: 'Como se verifica sem abrir o ecrã?', livro: 'página 193',
      porque: 'Um ecrã muda muitas vezes, e um teste preso a ele parte-se sem nada estar mal. Um teste da regra só falha quando a regra falha.', exemplo: 'Marcar duas vezes a mesma hora: a segunda é recusada. Não é preciso carregar em nenhum botão para o saber.' },
    { id: 'serve', pag: 'Requisitos', ideia: 'Nada técnico existe sem motivo', pergunta: 'Que necessidade do negócio é que isto serve?', livro: 'nossa',
      porque: 'Uma escolha técnica custa tempo e manutenção. Se não serve nenhuma necessidade, talvez não seja precisa.', exemplo: '«O aviso vai por WhatsApp» serve «a dona sabe logo quando alguém desmarca».' },
    { id: 'seta', pag: 'Desenho', ideia: 'As regras não conhecem as ferramentas', pergunta: 'Se trocar esta ferramenta, tem de mexer na regra?', livro: 'páginas 161 e 162',
      porque: 'As ferramentas podem conhecer as regras. As regras nunca devem conhecer as ferramentas. Um tradutor no meio fala com os dois lados, e é só ele que muda.', exemplo: 'Se o WhatsApp mudar, muda o bloco dos avisos. O que decide se uma hora está livre fica como estava.' },
    { id: 'circulo', pag: 'Desenho', ideia: 'Sem círculos', pergunta: 'O que é que os dois partilham?', livro: 'páginas 98 a 103',
      porque: 'Quando dois blocos precisam um do outro, já não se muda um sem o outro. O que os dois partilham costuma ser um terceiro bloco.', exemplo: 'A agenda e os avisos precisam ambos do contacto da cliente. O contacto pode ser um bloco próprio.' },
    { id: 'juntas', pag: 'Desenho', ideia: 'O que muda junto fica junto', pergunta: 'Estas duas coisas mudam sempre juntas?', livro: 'páginas 94 e 95',
      porque: 'Se mudam sempre juntas, separá-las dá trabalho a dobrar. Se mudam por motivos diferentes, juntas estragam-se uma à outra.', exemplo: 'Marcar e desmarcar mudam juntas. Marcar e facturar não.' },
    { id: 'peso', pag: 'Desenho', ideia: 'Quem é preciso para muitos deve mudar pouco', pergunta: 'Se isto mudar, quantas partes mudam?', livro: 'página 105',
      porque: 'Um bloco de que muitos precisam é caro de mudar. Deve guardar o que é mais certo, e não o que ainda se está a experimentar.', exemplo: 'Se cinco partes usam «Horas», mudar «Horas» obriga a rever as cinco.' },
    { id: 'parede', pag: 'Desenho', ideia: 'Separar tem um custo', pergunta: 'Vale a pena separar já, ou basta guardar o lugar?', livro: 'página 171',
      porque: 'Uma separação completa custa a fazer e a manter. Às vezes chega marcar onde ela ficaria, e fazê-la quando doer.', exemplo: 'Com um só modo de avisar, basta uma função à parte. Com três, já vale um bloco.' },
    { id: 'nomes', pag: 'Desenho', ideia: 'Os nomes dizem o que a aplicação faz', pergunta: 'Quem lê os nomes percebe o que a aplicação faz?', livro: 'páginas 158 a 160',
      porque: 'Quem abre o projecto deve ver um salão, e não uma lista de tecnologias. O nome diz para que serve, e não com que é feito.', exemplo: '«Marcações» diz mais do que «Serviço 1» ou «API».' },
    { id: 'ciclo', pag: 'Decisões', ideia: 'Só se decide o que este ciclo precisa', pergunta: 'Este ciclo precisa disto?', livro: 'página 133',
      porque: 'Uma decisão tomada cedo demais prende todas as que vêm depois. Se o ciclo passa sem ela, espere e escreva o sinal que a acorda.', exemplo: 'Um projecto conhecido começou com ficheiros simples, e nunca chegou a precisar da base de dados.' },
    { id: 'certeza', pag: 'Decisões', ideia: 'Um teste mostra o que está errado', pergunta: 'O que faria esta escolha falhar?', livro: 'páginas 44 e 45',
      porque: 'Nunca se prova que uma escolha está certa. Pode é procurar-se o que a deitaria abaixo, antes de custar caro.', exemplo: 'Se a dona recebe 300 avisos por mês, o preço por mensagem deita abaixo o WhatsApp?' },
    { id: 'esperar', pag: 'Decisões', ideia: 'Esperar também tem preço', pergunta: 'Vai custar muito mais se ficar para depois?', livro: 'página 180',
      porque: 'Quase tudo pode esperar. O que fica caro depois precisa de um lugar guardado já, mesmo que a escolha venha mais tarde.', exemplo: 'Ter várias línguas depois é caro, se os textos estiverem espalhados. Juntá-los num só sítio já guarda o lugar.' },
    { id: 'promessa', pag: 'Decisões', ideia: 'Quem substitui cumpre a mesma promessa', pergunta: 'A nova cumpre a mesma promessa da antiga?', livro: 'páginas 75 a 79',
      porque: 'Trocar uma peça só é seguro se quem a usa não der pela troca. Se a nova faz quase o mesmo, o «quase» aparece como erro noutro sítio.', exemplo: 'O email também avisa. Mas chega em minutos, e não em segundos: ainda serve?' },
    { id: 'sair', pag: 'Decisões', ideia: 'Usar uma ferramenta, sem casar com ela', pergunta: 'Se um dia quiser sair desta ferramenta, consegue?', livro: 'páginas 217 a 219',
      porque: 'Quem faz a ferramenta não promete nada a si. Mantenha-a num canto, para poder sair sem refazer tudo.', exemplo: 'Os contactos das clientes ficam guardados por si, e não só dentro do serviço de mensagens.' },
    { id: 'juntar', pag: 'Plano', ideia: 'Crescer juntando, sem reabrir o que está feito', pergunta: 'Dá para juntar isto sem reabrir o que está feito?', livro: 'página 70',
      porque: 'O que já funciona e não se mexe continua a funcionar. Se cada coisa nova obriga a reabrir as antigas, falta uma separação.', exemplo: 'Juntar o aviso por email não devia obrigar a mexer na agenda.' },
    { id: 'bemfeito', pag: 'Plano', ideia: 'Funcionar é só o primeiro passo', pergunta: 'Funciona, e também ficou bem feito?', livro: 'página 197',
      porque: 'Primeiro faz-se funcionar, depois arruma-se, e só depois se acelera. Quem pára no primeiro passo paga em cada mudança seguinte.', exemplo: 'A marcação já funciona. A regra da hora está num só sítio, ou em três?' },
    { id: 'doeu', pag: 'Plano', ideia: 'Olhar para onde começou a doer', pergunta: 'Onde custou mais do que devia?', livro: 'página 180',
      porque: 'Ninguém vê todos os problemas no início. O custo de cada mudança mostra onde falta uma separação, ou onde há uma a mais.', exemplo: 'Mudar a hora de abertura obrigou a mexer em três sítios. Devia ser um.' },
    { id: 'cedo', pag: 'Plano', ideia: 'Decidir cedo demais', pergunta: 'Decidimos alguma coisa cedo demais?', livro: 'página 133',
      porque: 'Uma escolha feita antes de ser precisa dá trabalho sem dar nada em troca. Reconhecê-la ajuda a esperar na próxima.', exemplo: 'Preparar tudo para dez salões, quando ainda só há um.' },
    { id: 'recebe', pag: 'Trabalho', ideia: 'Receber só o que é preciso', pergunta: 'O que é que a IA precisa mesmo de receber?', livro: 'páginas 80 a 82',
      porque: 'Depender do que não se usa traz problemas de graça. A IA também: com texto a mais, engana-se mais e gasta mais.', exemplo: 'Para recusar uma hora ocupada basta a regra das horas. O desenho dos ecrãs não ajuda.' },
    { id: 'tocou', pag: 'Trabalho', ideia: 'Uma mudança toca só onde deve', pergunta: 'A mudança tocou só onde devia?', livro: 'páginas 70 a 73',
      porque: 'Ficheiros fora do sítio mostram que as partes estão presas umas às outras, ou que a IA fez mais do que lhe pediram.', exemplo: 'Pediu para mudar o texto do aviso, e mudou também a agenda. Porquê?' },
    { id: 'pessoas', pag: 'Publicar', ideia: 'Pessoas reais, decisões tomadas', pergunta: 'Já entram pessoas reais?', livro: 'nossa',
      porque: 'Com dados inventados, um erro não magoa ninguém. Com pessoas reais, quem vê o quê e o que se guarda têm de estar decididos antes.', exemplo: 'Uma cliente não pode ver as marcações das outras.' },
    { id: 'config', pag: 'Publicar', ideia: 'O teste e a produção são o mesmo programa', pergunta: 'Entre o teste e a produção só muda a configuração?', livro: 'página 184',
      porque: 'Se o programa for diferente nos dois sítios, o que se experimentou não é o que as pessoas usam.', exemplo: 'O endereço e as chaves mudam. O código não.' },
    { id: 'caro', pag: 'Observar', ideia: 'Um bom desenho mantém baixo o custo de mudar', pergunta: 'Está a ficar mais caro mudar?', livro: 'páginas 26 e 34',
      porque: 'Se pedidos do mesmo tamanho custam cada vez mais, o problema é a estrutura, e não o pedido. Quanto mais cedo se vê, mais barato é arrumar.', exemplo: 'No primeiro mês, um pedido pequeno acertava à primeira. Agora precisa de três rondas.' },
    { id: 'falhou', pag: 'Observar', ideia: 'Separar a regra da ferramenta', pergunta: 'Falhou a regra, ou só a ferramenta?', livro: 'página 153',
      porque: 'Se falhou a ferramenta, troca-se ou arranja-se a ferramenta. Se falhou a regra, é preciso voltar ao que o negócio quer.', exemplo: 'O aviso não chegou: foi o WhatsApp. Duas pessoas à mesma hora: foi a regra.' },
    { id: 'partilhar', pag: 'Biblioteca', ideia: 'Partilhar só quando há dois', pergunta: 'Isto já serve em dois projectos?', livro: 'páginas 93 a 97',
      porque: 'Uma parte partilhada tem de servir a todos, e fica mais cara de mudar. Com um só projecto, ainda não se sabe o que é comum.', exemplo: 'O envio de avisos vale a pena partilhar quando o segundo projecto o pedir.' },
    { id: 'modelo', pag: 'Definições', ideia: 'Trocar de IA sem mudar o trabalho', pergunta: 'O outro modelo passa nas mesmas verificações?', livro: 'páginas 75 a 79',
      porque: 'Um modelo novo recebe a mesma tarefa e tem de passar nos mesmos testes. Se só este consegue, a tarefa está mal explicada.', exemplo: 'Dê a mesma tarefa pequena aos dois, e compare as rondas até ficar bem.' },
  ];
  const de = (id, casa = {}) => { const i = IDEIAS.find((x) => x.id === id); return i ? { ...i, ...(casa[id]?.pergunta ? { pergunta: casa[id].pergunta } : {}), ...(casa[id]?.porque ? { porque: casa[id].porque } : {}), desligada: casa[id]?.desligada === true } : null; };

  // ---- ler uma frase -------------------------------------------------------------------
  const FERRAMENTAS = ['WhatsApp', 'Telegram', 'Instagram', 'Messenger', 'Facebook', 'Gmail', 'Outlook', 'Google Calendar', 'Google Sheets', 'Excel', 'Notion', 'Slack', 'Zapier', 'n8n', 'Stripe', 'PayPal', 'Twilio', 'SendGrid', 'Resend', 'PostgreSQL', 'Postgres', 'MySQL', 'SQLite', 'MongoDB', 'Redis', 'Firebase', 'Supabase', 'Prisma', 'React', 'Next.js', 'Vue', 'Angular', 'Node.js', 'Express', 'Django', 'Laravel', 'WordPress', 'Wix', 'Shopify', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'Vercel', 'Netlify', 'Hetzner', 'OpenAI', 'ChatGPT', 'DeepInfra', 'ElevenLabs', 'base de dados', 'SQL', 'backend', 'frontend'];
  const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const palavra = (t, flags = 'iu') => new RegExp(`(?<![\\p{L}\\p{N}])${escapar(t)}(?![\\p{L}\\p{N}])`, flags);
  /** As ferramentas de que uma frase fala: as conhecidas, e os serviços externos do desenho. */
  function ferramentasEm(frase, doProjecto = []) {
    const t = String(frase || '');
    const vistas = [];
    for (const f of [...doProjecto, ...FERRAMENTAS]) if (f && f.length > 1 && palavra(f).test(t) && !vistas.some((v) => v.toLowerCase().includes(f.toLowerCase()) || f.toLowerCase().includes(v.toLowerCase()))) vistas.push(f);
    return vistas;
  }
  /** A mesma frase sem a ferramenta: «Avisar a dona por WhatsApp» fica «Avisar a dona». */
  const semFerramenta = (frase, f) => String(frase || '').replace(new RegExp(`\\s*(?:(?:por|via|no|na|em|com|pelo|pela|através d[oea]s?|usando(?: o| a)?)\\s+)?(?<![\\p{L}\\p{N}])${escapar(f)}(?![\\p{L}\\p{N}])`, 'iu'), '').replace(/\s{2,}/g, ' ').trim();
  /** Uma frase com cara de regra: diz o que é sempre, nunca ou só assim. */
  const pareceRegra = (frase) => /(?<!\p{L})(só|nunca|sempre|não pode|não se pode|não podem|no máximo|no mínimo|pelo menos|cada|obrigatóri[oa]|proibid[oa]|apenas)(?!\p{L})/iu.test(String(frase || ''));
  /** Quem pode pedir uma mudança: mais do que uma pessoa na resposta? */
  const maisDeUma = (quem) => /(?<!\p{L})(e|ou)(?!\p{L})|[,;/]/iu.test(String(quem || '').trim());

  // ---- as etiquetas de um requisito -----------------------------------------------------
  const ETIQUETAS = [
    { id: 'regra', nome: 'Regra do negócio', grupo: 'negocio', diz: 'É sempre verdade, mesmo sem computador.' },
    { id: 'caso', nome: 'Caso de uso', grupo: 'negocio', diz: 'O que uma pessoa consegue fazer.' },
    { id: 'qualidade', nome: 'Qualidade', grupo: 'negocio', diz: 'Quão bem tem de funcionar.' },
    { id: 'estrutura', nome: 'Estrutura', grupo: 'engenharia', diz: 'Como se dividem as partes.' },
    { id: 'codigo', nome: 'Código', grupo: 'engenharia', diz: 'Como se escreve o código.' },
    { id: 'paradigma', nome: 'Paradigma', grupo: 'engenharia', diz: 'O estilo de programação, e onde.' },
    { id: 'tecnologia', nome: 'Tecnologia', grupo: 'engenharia', diz: 'A ferramenta escolhida.' },
  ];
  const GRUPOS = { negocio: 'Negócio', engenharia: 'Engenharia' };
  /** A etiqueta de um requisito: a que alguém escolheu, ou a que o tipo dele já diz. */
  const etiquetaDe = (r, rotulo) => ETIQUETAS.find((e) => e.id === rotulo?.etiqueta) || ETIQUETAS.find((e) => e.id === (r?.type === 'non_functional' ? 'qualidade' : 'caso'));

  return { IDEIAS, de, FERRAMENTAS, ferramentasEm, semFerramenta, pareceRegra, maisDeUma, ETIQUETAS, GRUPOS, etiquetaDe };
}));
