/**
 * O que cada aspecto do canvas quer dizer, e o que uma leitura completa dele tem de cobrir. Um só
 * sítio para três leitores: a pessoa (a janela de cada caixa), a IA (canvas_ler e canvas_concorrente)
 * e as contas (a pontuação e a comparação com os concorrentes).
 *
 * As ideias vêm do Architecture Inception Canvas (Patrick Roos) e do Architecture Communication
 * Canvas (Gernot Starke), canvas.arc42.org, CC BY-SA 4.0, e dos capítulos do arc42 (docs.arc42.org),
 * ditas por palavras nossas. Os degraus são nossos: o arc42 não compara empresas.
 *
 * Duas medidas, que nunca se misturam:
 *   pontos   o que sabemos deste aspecto do NOSSO projecto. Cada ponto vale 0 a 3: não dito, vago,
 *            concreto, confirmado. É conhecimento, não é qualidade: 100 quer dizer «está tudo dito e
 *            confirmado», e não «está bem».
 *   degraus  até onde um negócio já chegou, visto de fora, com cinco coisas que se podem provar. São
 *            os mesmos para nós e para um concorrente. «Por saber» não é «não tem».
 *
 * Puro: o mesmo no browser (window.CanvasGuia), no servidor e nos testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.CanvasGuia = build();
}(typeof self !== 'undefined' ? self : this, () => {
  /** Pontos que só ficam concretos com uma quantidade, uma data ou um tempo. */
  const CONTA = new Set(['case.dor', 'case.paga', 'case.prova', 'ctx.preco', 'org.gente', 'org.dinheiro', 'org.prazo', 'qual.medida', 'qual.mudanca', 'tech.limite']);
  /** p: [id, nome, a pergunta, o que parece resposta e não é, como é uma boa]. d: [id, o que se prova, `fora` se só vale dito por outros]. */
  const ASPECTOS = [
    {
      id: 'case', arc: 'capítulo 1, Introdução e objectivos',
      eo: 'A razão económica de isto existir: quem ganha o quê, e porque é que alguém paga por isso.',
      porque: 'É por aqui que tudo o resto se mede. Se ninguém da equipa consegue explicar de onde vem o dinheiro ou o ganho, o projecto ainda não está pronto para começar.',
      ler: 'Leia-o como quem vai pagar. Procure a pessoa, o prejuízo que ela tem hoje e o que muda depois. Uma lista de funções não responde a nenhuma das três.',
      pontos: [
        ['quem', 'Quem ganha', 'Que pessoa ganha com isto, e em que momento do dia dela?', '«Pequenas empresas», «os utilizadores»', 'Uma pessoa e uma situação: a dona do salão, a cortar cabelo quando o telefone toca.'],
        ['dor', 'O que perde hoje', 'O que é que essa pessoa perde hoje, e quantas vezes?', '«Perde eficiência»', 'Dinheiro, horas ou clientes, contados: três chamadas perdidas por dia.'],
        ['paga', 'Quem paga', 'Quem paga, quanto, e com que é que compara esse preço?', '«Modelo de subscrição»', 'Quem assina, o valor, e o que já gasta hoje para resolver o mesmo.'],
        ['nao', 'O que não faz', 'O que é que isto não vai fazer, de propósito?', '«Para já não»', 'Um limite que se diz a um cliente sem hesitar: não trata de salários.'],
        ['prova', 'Como se sabe que resultou', 'Que número, e até quando, diz que valeu a pena?', '«Clientes satisfeitos»', 'Uma contagem com data: cinco salões a pagar ao fim de três meses.'],
      ],
      muda: [['qual', 'Quem ganha decide que qualidade fica em primeiro lugar.'], ['func', 'O que a pessoa perde hoje diz que função vem primeiro.'], ['org', 'Quanto se paga diz quanto se pode gastar.']],
      degraus: [
        ['paraquem', 'Diz para quem é, com um tipo de pessoa ou de negócio'],
        ['preco', 'O preço está à vista'],
        ['clientes', 'Mostra clientes com nome'],
        ['ganho', 'Um cliente diz, com um número, o que ganhou'],
        ['tamanho', 'Outros dizem o tamanho: clientes, vendas ou investimento', true],
      ],
    },
    {
      id: 'func', arc: 'capítulo 1.1, Visão dos requisitos',
      eo: 'O que o produto faz por quem o usa, no tamanho de uma caixa de produto: o que estaria escrito na frente.',
      porque: 'Quem chega de novo precisa de perceber em um minuto o que isto faz. E a equipa precisa de saber o que é essencial, para o resto poder esperar.',
      ler: 'Leia cada função como uma promessa a uma pessoa. Se não se sabe quem a usa nem como se vê que correu bem, é uma ideia, e não uma função.',
      pontos: [
        ['essencial', 'O essencial', 'Que três a cinco coisas têm de funcionar no primeiro dia?', 'Uma lista de trinta funções', 'Poucas, por ordem, ditas com um verbo: marcar, mudar, desmarcar.'],
        ['autor', 'Quem faz cada uma', 'Para cada uma dessas coisas, quem a faz, e onde está quando a faz?', '«O sistema permite»', 'A cliente marca, à noite, no telemóvel.'],
        ['resultado', 'Como se vê que correu bem', 'Como é que essa pessoa sabe que resultou?', '«É registado no sistema»', 'Uma coisa que ela vê: a hora sai da lista e chega uma mensagem.'],
        ['falha', 'Quando corre mal', 'Qual é o caso que corre pior, e o que acontece nesse momento?', '«Mostra um erro»', 'Duas pessoas pedem a mesma hora: a segunda vê a seguinte livre.'],
        ['depois', 'O que fica para depois', 'O que é que as pessoas vão pedir, e fica para depois?', '«Melhorias futuras»', 'O nome da coisa, e o que tem de acontecer para voltar a ela.'],
      ],
      muda: [['ctx', 'Cada função que precisa de outro serviço cria uma dependência.'], ['arch', 'O que muda por motivos diferentes pede partes diferentes.'], ['qual', 'A função mais usada é a que tem de ser rápida e não falhar.']],
      degraus: [
        ['inteiro', 'Resolve o trabalho do princípio ao fim, sem outra ferramenta'],
        ['sozinho', 'Experimenta-se sem falar com um vendedor'],
        ['telemovel', 'Usa-se bem no telemóvel'],
        ['oficio', 'Muda conforme o ofício ou o tipo de negócio de quem usa'],
        ['automatico', 'Faz uma parte do trabalho sem ninguém carregar em nada'],
      ],
    },
    {
      id: 'ctx', arc: 'capítulo 3, Contexto e âmbito',
      eo: 'O produto visto de fora, como uma caixa fechada: as pessoas e os sistemas à volta, e o que passa em cada linha.',
      porque: 'É nas ligações com o que não controlamos que os projectos mais falham. E é aqui que se combina o que é nosso e o que não é.',
      ler: 'Siga cada linha e pergunte o que passa nela. Depois pergunte o que acontece no dia em que o outro lado não responde, muda de preço ou fecha.',
      pontos: [
        ['quem', 'Quem lhe toca', 'Que pessoas e que sistemas falam com isto?', '«Integra com terceiros»', 'Os nomes, e de que lado estão: usa-nos, ou precisamos dele.'],
        ['passa', 'O que passa em cada linha', 'Em cada ligação, o que entra e o que sai?', 'Uma linha sem palavras', 'A coisa que viaja: o pedido de hora, o aviso, o pagamento.'],
        ['fronteira', 'Onde acaba o nosso', 'O que é que fica de fora, e quem trata disso?', '«Gestão completa»', 'A factura é feita pelo contabilista. Nós só enviamos os valores.'],
        ['fragil', 'O vizinho mais frágil', 'Qual destes vizinhos pode falhar, mudar de preço ou recusar-nos?', '«Todos são fiáveis»', 'O nome, o motivo, e o que deixa de funcionar nesse dia.'],
        ['preco', 'Quanto custa cada uso', 'Que ligação se paga por utilização, e quanto custa por mês?', '«Custos variáveis»', 'O valor por mensagem, vezes as mensagens de um mês normal.'],
      ],
      muda: [['risk', 'O vizinho mais frágil é o primeiro risco a tratar.'], ['tech', 'Cada vizinho traz as suas regras técnicas.'], ['org', 'O que se paga por uso entra no orçamento.']],
      degraus: [
        ['liga', 'Liga-se a uma ferramenta que o cliente já usa'],
        ['traz', 'Traz o que o cliente já tem noutro lado'],
        ['leva', 'Deixa levar os dados embora'],
        ['aberto', 'Outros programas podem ligar-se a ele'],
        ['outros', 'Outras empresas vendem-no, recomendam-no ou fizeram ligações', true],
      ],
    },
    {
      id: 'org', arc: 'capítulo 2, Restrições',
      eo: 'O que as pessoas, o dinheiro, o tempo, a lei e os contratos já decidiram por nós.',
      porque: 'Uma restrição tira liberdade. Conhecida cedo, molda o plano. Descoberta tarde, deita-o fora. Algumas negoceiam-se, mas só depois de se saber quem as pôs.',
      ler: 'Pergunte a cada limite quem o pôs e o que acontece se for passado. Um limite sem dono costuma ser um hábito, e pode mudar.',
      pontos: [
        ['gente', 'Quem faz', 'Quantas pessoas trabalham nisto, e quantas horas têm por semana?', '«Uma equipa pequena»', 'Nomes ou funções, com horas: uma pessoa, duas noites por semana.'],
        ['dinheiro', 'Quanto há para gastar', 'Quanto se pode gastar para fazer, e quanto por mês depois?', '«O orçamento é limitado»', 'Dois números. Se for um palpite, diz que é.'],
        ['prazo', 'Até quando', 'Que data não pode passar, e o que a prende?', '«O mais rápido possível»', 'Uma data e o motivo: antes da época de casamentos, em Maio.'],
        ['lei', 'Que lei e que contratos', 'Que lei ou contrato se aplica, e o que obriga a fazer?', '«Cumprir o RGPD»', 'O que se faz por causa dela: apagar os contactos ao fim de um ano.'],
        ['decide', 'Quem decide', 'Quem pode dizer sim, quem pode dizer não, e quem o substitui?', '«A direcção»', 'Uma pessoa, e quem fica quando ela não está.'],
      ],
      muda: [['arch', 'Pouca gente pede poucas peças e tecnologia conhecida.'], ['func', 'O prazo diz quanto cabe no primeiro dia.'], ['qual', 'A lei fixa um mínimo que não se negoceia.']],
      degraus: [
        ['empresa', 'Diz quem é a empresa, e em que país está'],
        ['dados', 'Explica o que faz com os dados das pessoas'],
        ['apoio', 'Uma pessoa responde a quem usa, com horário ou prazo'],
        ['equipa', 'Sabe-se quantas pessoas lá trabalham'],
        ['certificado', 'Tem uma certificação ou uma auditoria feita por outros'],
      ],
    },
    {
      id: 'qual', arc: 'capítulos 1.2 e 10, Metas e cenários de qualidade',
      eo: 'O que «bom» quer dizer neste projecto: as três qualidades que mais pesam, por ordem, cada uma com uma situação que se pode medir.',
      porque: 'As qualidades é que decidem a arquitectura, mais do que as funções. E chocam umas com as outras: sem ordem, cada pessoa escolhe a sua.',
      ler: 'Olhe para a ordem antes das palavras. Se tudo está em primeiro, nada está. Depois veja se cada qualidade se pode falhar: o que não se pode falhar não é uma meta.',
      pontos: [
        ['primeira', 'A que vem primeiro', 'Se só puder garantir uma qualidade, qual é, e para quem?', '«Rápido, seguro e fácil»', 'Uma só, com o motivo: nunca duas pessoas à mesma hora, porque a dona perde a cliente.'],
        ['medida', 'Uma situação que se mede', 'Quem faz o quê, em que momento, e dentro de que limite?', '«Boa performance»', 'Uma cena com número: a cliente marca em menos de um minuto, no telemóvel.'],
        ['cede', 'A que cede', 'Que qualidade fica para o fim, de propósito?', '«Todas são importantes»', 'O que se aceita pior: o aviso pode chegar uns minutos depois.'],
        ['mudanca', 'O que tem de ser fácil mudar', 'Que mudança vai ser pedida muitas vezes, e quanto pode demorar?', '«Fácil de manter»', 'Uma mudança e um tempo: um serviço novo em cinco minutos, sem programador.'],
        ['falha', 'O que se aguenta quando falha', 'Quando uma parte falha, o que tem de continuar a funcionar?', '«Alta disponibilidade»', 'O que continua: a dona vê o dia de hoje mesmo sem internet.'],
      ],
      muda: [['arch', 'A primeira qualidade justifica as escolhas mais caras.'], ['risk', 'O que não se mediu ainda é um risco.'], ['func', 'O que cede diz o que se pode simplificar.']],
      degraus: [
        ['nota', 'Quem usa dá-lhe boa nota num sítio independente', true],
        ['numero', 'Promete uma qualidade com um número'],
        ['estado', 'Mostra em público quando falhou, ou se está a funcionar'],
        ['conta', 'Protege a conta com mais do que uma palavra-passe'],
        ['volume', 'Aguenta muito uso, e isso está contado'],
      ],
    },
    {
      id: 'tech', arc: 'capítulos 2 e 7, Restrições e onde corre',
      eo: 'A tecnologia que já não se escolhe: o que outra pessoa, outra plataforma ou o que já existe fixou por nós.',
      porque: 'Separar o que é obrigatório do que é gosto poupa discussões. E o que já está a funcionar tem de continuar enquanto se muda.',
      ler: 'Peça um «porque» a cada linha. Se a resposta for «porque eu prefiro», é uma escolha e pertence às Hipóteses de arquitectura.',
      pontos: [
        ['fixo', 'O que já está fixo', 'Que tecnologia não se pode mudar, e quem a fixou?', '«Tecnologias modernas»', 'O nome, quem mandou, e porquê.'],
        ['existe', 'O que tem de continuar', 'O que já existe e não pode parar enquanto se muda?', '«O sistema antigo»', 'O que é, quem o usa todos os dias, e até quando.'],
        ['onde', 'Onde corre', 'Onde corre, quem o instala, e como se volta atrás?', '«Na cloud»', 'O sítio, a pessoa e o passo para voltar à versão de ontem.'],
        ['aparelho', 'Em que aparelhos', 'Em que aparelhos e com que internet tem de funcionar?', '«Em qualquer dispositivo»', 'O pior caso real: um telemóvel com cinco anos, na cave da loja.'],
        ['limite', 'O limite de outros', 'Que limite de uma plataforma alheia já nos obriga a alguma coisa?', '«Limitações da API»', 'O limite com número, e o que se faz por causa dele.'],
      ],
      muda: [['arch', 'O que está fixo reduz as opções a comparar.'], ['ctx', 'O limite de outros é um acordo com um vizinho.'], ['risk', 'O que só uma pessoa sabe instalar é um risco.']],
      degraus: [
        ['corre', 'Funciona nos aparelhos que os clientes já têm'],
        ['lugar', 'Diz onde ficam guardados os dados'],
        ['pais', 'Funciona na língua, na moeda e com as regras do país do cliente'],
        ['semnet', 'Continua a servir quando a internet falha'],
        ['maquinas', 'Trabalha com máquinas ou programas do ofício: impressora, terminal, contabilidade'],
      ],
    },
    {
      id: 'arch', arc: 'capítulos 4 e 9, Estratégia e decisões',
      eo: 'As poucas apostas que moldam o resto: caras, grandes ou arriscadas de mudar. No princípio são hipóteses, e só ficam decididas quando se provam.',
      porque: 'Uma escolha sem motivo reabre-se todos os anos. Escrita com o motivo e com o preço, quem vier depois sabe se ainda vale.',
      ler: 'Em cada escolha, procure o que se rejeitou. Se não houver uma alternativa séria, não foi uma decisão. Pequenos pormenores não moram aqui.',
      pontos: [
        ['aposta', 'A maior aposta', 'Qual é a escolha que, se estiver errada, obriga a refazer quase tudo?', '«Arquitectura modular»', 'Uma escolha com nome, e o que cairia com ela.'],
        ['motivo', 'Porquê esta', 'Que qualidade ou que limite obrigou a esta escolha?', '«É a melhor prática»', 'Uma ligação a uma meta: porque há uma só pessoa, tudo num programa.'],
        ['outras', 'O que se rejeitou', 'Que alternativa séria ficou de fora, e porquê?', '«Avaliámos várias»', 'O nome da outra, e o que a deitou abaixo.'],
        ['custo', 'O que se aceita perder', 'O que é que fica pior por causa desta escolha?', '«Sem desvantagens»', 'O preço dito: se parar, pára tudo ao mesmo tempo.'],
        ['teste', 'O que a deitaria abaixo', 'Que facto ou que número faria voltar atrás?', '«Se for preciso, muda-se»', 'Um sinal que se vê: mais de cem salões, ou outra equipa.'],
      ],
      muda: [['org', 'Cada escolha pede pessoas que a saibam manter.'], ['risk', 'O que se aceita perder fica escrito como risco.'], ['tech', 'Uma escolha feita passa a ser um limite para as próximas.']],
      degraus: [
        ['distingue', 'Diz em que é diferente dos outros'],
        ['recente', 'Teve uma novidade nos últimos seis meses, com data'],
        ['rumo', 'Diz em público o que vem a seguir'],
        ['copiar', 'Tem algo que custa a copiar: dados, comunidade, patente ou método próprio'],
        ['segundo', 'Já cresceu para um segundo produto, ofício ou país'],
      ],
    },
    {
      id: 'risk', arc: 'capítulo 11, Riscos e dívida técnica',
      eo: 'O que pode correr mal, o que já se sabe que está mal, e o que ainda não se sabe. Cada um com o que se vai fazer.',
      porque: 'Um risco dito a tempo é uma tarefa. Um risco calado é uma surpresa. Quem paga tem o direito de o saber antes.',
      ler: 'Procure o primeiro da lista e veja se tem dono, data e acção. Depois procure o que falta: o que ninguém consegue saber hoje também é um risco.',
      pontos: [
        ['pior', 'O pior deles', 'O que pode acabar com o projecto, e o que o faria acontecer?', '«Atrasos»', 'Um acontecimento e a causa: a Meta fecha a conta, porque se enviam avisos a mais.'],
        ['sinal', 'Como se dá por ele', 'Que sinal aparece primeiro, e quem o vê?', '«Será monitorizado»', 'Uma coisa que se vê e uma pessoa: três clientes a faltar na mesma semana.'],
        ['accao', 'O que se faz já', 'O que se faz agora para o tornar menos provável, e quem o faz?', '«Mitigar»', 'Uma acção com dono e data.'],
        ['aceite', 'O que se aceita', 'Que risco se corre de propósito, e quem disse que sim?', '«Riscos aceitáveis»', 'O risco, a pessoa e o motivo.'],
        ['naosei', 'O que ninguém sabe', 'O que é que gostávamos de saber e ainda não conseguimos?', '«Nada a assinalar»', 'A pergunta, e a forma mais barata de a responder.'],
      ],
      muda: [['org', 'Tratar o pior risco custa tempo, e tem de caber no plano.'], ['arch', 'Um risco grande pode mudar a escolha.'], ['case', 'O que ninguém sabe pode ser se alguém paga.']],
      degraus: [
        ['limites', 'Diz o que não faz, ou para quem não serve'],
        ['sair', 'Diz como se sai: cancelar, prazos e o que se perde'],
        ['anos', 'Está no mercado há três anos ou mais'],
        ['explicou', 'Quando falhou, explicou em público o que aconteceu'],
        ['sozinhos', 'Não depende de um só fornecedor, cliente ou canal'],
      ],
    },
  ].map((a) => ({
    ...a,
    pontos: a.pontos.map(([id, nome, pergunta, vago, bom]) => ({ id, nome, pergunta, vago, bom, conta: CONTA.has(`${a.id}.${id}`) })),
    muda: a.muda.map(([para, como]) => ({ para, como })),
    degraus: a.degraus.map(([id, nome, fora]) => ({ id, nome, fora: fora === true })),
  }));
  const NOMES = { case: 'Caso de negócio', func: 'Visão funcional', ctx: 'Contexto de negócio', org: 'Restrições da organização', qual: 'Metas de qualidade', tech: 'Restrições técnicas', arch: 'Hipóteses de arquitectura', risk: 'Desafios e riscos' };
  const de = (id) => ASPECTOS.find((a) => a.id === id);
  const nome = (id) => NOMES[id] || id;
  const degrau = (id, d) => de(id)?.degraus.find((x) => x.id === d);

  /** Que aspecto cada pergunta do canvas e do modelo de negócio enche. */
  const RESPOSTAS = { valor: 'case', problema: 'case', promessa: 'case', clientes: 'case', quem: 'case', para: 'case', canais: 'case', relacao: 'case', receitas: 'case', hoje: 'case', sucesso: 'case', essencial: 'func', desejavel: 'func', actividades: 'func', parceiros: 'ctx', recursos: 'org', custos: 'org', falhar: 'qual', prova: 'qual' };

  // ---- a pontuação: contas nossas, nunca um número da IA ---------------------------------
  const NIVEIS = ['nada', 'vago', 'concreto', 'confirmado'];
  const NOME_NIVEL = { nada: 'Não está dito', vago: 'Vago', concreto: 'Concreto', confirmado: 'Confirmado' };
  const valor = (nivel) => Math.max(0, NIVEIS.indexOf(nivel));
  /** Quanto sabemos de um aspecto, de 0 a 100, e quantos pontos já estão fechados. */
  function nota(leitura) {
    if (!leitura?.pontos) return null;
    const l = de(leitura.id)?.pontos || [];
    if (!l.length) return null;
    const soma = l.reduce((s, p) => s + valor(leitura.pontos[p.id]?.nivel), 0);
    return { valor: Math.round((100 * soma) / (3 * l.length)), fechados: l.filter((p) => valor(leitura.pontos[p.id]?.nivel) >= 2).length, de: l.length };
  }
  /** A do projecto: a média do que já se leu. O que ainda não se leu diz-se, e não conta como zero. */
  function notaGeral(leituras = {}) {
    const l = ASPECTOS.map((a) => nota(leituras[a.id] && { ...leituras[a.id], id: a.id })).filter(Boolean);
    return { valor: l.length ? Math.round(l.reduce((s, x) => s + x.valor, 0) / l.length) : null, lidos: l.length, de: ASPECTOS.length };
  }

  // ---- os degraus e a comparação ---------------------------------------------------------
  /** `degraus`: { [id]: { estado: 'tem'|'nao' } }. O que falta fica por saber. */
  function avanco(id, degraus = {}) {
    const l = de(id).degraus.map((d) => degraus?.[d.id]?.estado || '');
    const tem = l.filter((x) => x === 'tem').length;
    const nao = l.filter((x) => x === 'nao').length;
    return { tem, nao, porSaber: l.length - tem - nao, de: l.length };
  }
  const total = (aspectos = {}) => ASPECTOS.reduce((s, a) => { const x = avanco(a.id, aspectos[a.id]?.degraus); return { tem: s.tem + x.tem, nao: s.nao + x.nao, porSaber: s.porSaber + x.porSaber, de: s.de + x.de }; }, { tem: 0, nao: 0, porSaber: 0, de: 0 });
  /**
   * O que os outros já têm e nós não, primeiro o que mais deles têm. `certo`: dissemos que não temos;
   * sem isso, nem sabemos se temos, e a primeira coisa a fazer é sabê-lo.
   */
  function aFrente(nos = {}, outros = []) {
    return ASPECTOS.flatMap((a) => a.degraus.map((d) => {
      const quem = outros.filter((o) => o.aspectos?.[a.id]?.degraus?.[d.id]?.estado === 'tem');
      const nosso = nos[a.id]?.degraus?.[d.id]?.estado || '';
      return { aspecto: a.id, degrau: d.id, nome: d.nome, quem, certo: nosso === 'nao', nosso };
    })).filter((x) => x.quem.length && x.nosso !== 'tem').sort((a, b) => b.quem.length - a.quem.length || Number(b.certo) - Number(a.certo));
  }
  /** O que nós temos e nenhum dos outros mostrou. */
  const soNos = (nos = {}, outros = []) => ASPECTOS.flatMap((a) => a.degraus.filter((d) => nos[a.id]?.degraus?.[d.id]?.estado === 'tem' && outros.length && !outros.some((o) => o.aspectos?.[a.id]?.degraus?.[d.id]?.estado === 'tem')).map((d) => ({ aspecto: a.id, degrau: d.id, nome: d.nome })));

  // ---- texto que serve a qualquer projecto não é uma leitura --------------------------------
  const simples = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const palavras = (v) => simples(v).match(/[a-z0-9]+(?:[.,:]\d+)?/g) || [];
  /** Frases que se podem escrever sem ler o projecto. */
  const FEITAS = [
    /\b(e|sao|sera|torna-se) (muito |bastante |tambem )?(importante|fundamental|essencial|crucial|vital|necessari[oa]|relevante) (que|para|ter|definir|garantir|considerar|perceber|compreender|assegurar)\b/, /\bboas praticas\b/, /\bde forma (eficiente|eficaz|simples|clara|segura|integrada|rapida|intuitiva)\b/,
    /\b(garantir|assegurar|melhorar|optimizar|otimizar|potenciar|maximizar) (a|o|os|as) (qualidade|experiencia|eficiencia|sucesso|satisfacao|produtividade|processos?|resultados?)\b/, /\b(solucao|plataforma|ferramenta) (inovadora|robusta|completa|escalavel|moderna|integrada)\b/, /\bvalor acrescentado\b/, /\bmais[- ]valia\b/,
    /\bnecessidades (dos?|das?) (clientes?|utilizadores?|mercado|negocio)\b/, /\b(robust[oa]|escalavel|user[- ]friendly|intuitiv[oa]) e (robust[oa]|escalavel|segur[oa]|facil|eficiente|modern[oa])\b/, /\bestrategia (clara|solida|bem definida)\b/, /\bcaso de negocio (solido|claro|forte)\b/, /\b(diversos|varios|multiplos) (factores|fatores|aspectos|desafios|stakeholders)\b/, /\bnum mercado cada vez mais\b/, /\btransformacao digital\b/, /\bno mundo (actual|atual|de hoje)\b/,
  ];
  const COMUNS = new Set(palavras(`para pelo pela pelos pelas como mais menos quando onde quem qual quais porque este esta estes estas isto isso esse essa aquele aquela muito muita muitos muitas todo toda todos todas cada entre sobre sem com dos das nos nas num numa uma uns umas que nao sim ser sao esta estao foi sera seria pode podem deve devem tem ter ainda ja so tambem depois antes hoje agora aqui ali fica ficam faz fazem fazer feito dizer diz dito saber sabe coisa coisas parte partes pessoa pessoas projecto projeto negocio cliente clientes produto servico sistema empresa equipa trabalho tempo dinheiro forma modo caso exemplo primeiro primeira ultimo ultima outro outra outros outras mesmo mesma mesmos mesmas novo nova novos melhor pior grande pequeno pequena aspecto canvas decisao decisoes risco riscos qualidade funcao funcoes tecnologia tecnica arquitectura escolha escolhas aplicacao plataforma utilizador utilizadores problema problemas solucao valor uso usar usa numero numeros data prazo limite limites`));
  const raizDe = (p) => (/^\d/.test(p) ? p.replace(',', '.') : p.slice(0, 6));
  /** As palavras próprias de um texto: as que não são de todos os dias. */
  const proprias = (t) => new Set(palavras(t).filter((p) => (/\d/.test(p) || p.length > 3) && !COMUNS.has(p)).map(raizDe));
  /** A frase feita que há num texto, com os acentos que lá estavam, ou ''. */
  const feita = (t, material = '') => { const s = String(t || '').normalize('NFC'); const m = FEITAS.map((r) => simples(s).match(r)).find((x) => x && !simples(material).includes(x[0])); return m ? s.slice(m.index, m.index + m[0].length) : ''; };
  /** Porque é que uma frase não diz nada deste projecto; '' quando diz. `material`: o que o projecto (ou a página) diz. */
  function vazio(frase, material) {
    if (palavras(frase).length < 4) return 'É curta de mais para dizer alguma coisa.';
    const f = feita(frase, material);
    if (f) return `«${f}» serve a qualquer projecto.`;
    const la = proprias(material);
    if (![...proprias(frase)].some((p) => la.has(p))) return 'Troque o nome do projecto e a frase continua a servir: não usa nada do que ele diz.';
    return '';
  }
  /** Os números de um texto que não estão no material. */
  const numerosNovos = (texto, material) => { const la = new Set((String(material).match(/\d+(?:[.,:h]\d+)?/g) || []).map((x) => x.replace(',', '.'))); return (String(texto).match(/\d+(?:[.,:h]\d+)?/g) || []).filter((x) => !la.has(x.replace(',', '.'))); };
  /** Diz uma quantidade, em algarismos ou por extenso. */
  const quantifica = (t) => /\d|\b(dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|doze|quinze|vinte|trinta|quarenta|cinquenta|sessenta|noventa|cem|mil|metade|meia|gratis|sozinh[oa]|(uma?|so) (so )?(pessoa|hora|dia|noite|semana|mes|ano|minuto|segundo|vez)|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|natal|pascoa|verao|inverno|outono|primavera|segunda-feira|sabado|domingo|vespera)\b/.test(simples(t));
  const corrido = (v) => simples(v).replace(/[^a-z0-9]+/g, ' ').trim();
  /** A citação está no texto, palavra por palavra. Uma palavra solta não prova nada, salvo se trouxer um número. */
  const citado = (cita, texto) => { const c = corrido(cita); return c.length >= (/\d/.test(c) ? 4 : 9) && ` ${corrido(texto)} `.includes(` ${c} `); };
  /** Só as frases que dizem alguma coisa deste projecto, e porque caíram as outras. */
  function limpar(texto, material) {
    const frases = String(texto || '').replace(/\s+/g, ' ').trim().match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]?/g) || [];
    const fica = []; const fora = [];
    for (const f of frases.map((x) => x.trim()).filter(Boolean)) { const mau = vazio(f, material) || (numerosNovos(f, material).length ? `Traz ${numerosNovos(f, material)[0]}, que ninguém disse.` : ''); if (mau) fora.push({ frase: f, porque: mau }); else fica.push(f); }
    // Uma palavra deste projecto salva uma frase; um texto inteiro precisa de mais do que uma, repetida.
    const la = proprias(material);
    return { texto: fica.join(' '), fora, seu: [...proprias(fica.join(' '))].filter((p) => la.has(p)).length };
  }


  // ---- o que a IA lê ---------------------------------------------------------------------
  // Os bons exemplos ficam de fora: são de outros negócios, e a IA já os pôs num projecto como se fossem dele.
  const paraLer = (id) => { const a = de(id); return `O aspecto: ${nome(id)} (arc42, ${a.arc}).\nO que é: ${a.eo}\nPorque existe: ${a.porque}\nComo se lê: ${a.ler}\n\nOs pontos que uma leitura completa cobre, todos:\n${a.pontos.map((p) => `- ${p.id}: ${p.pergunta} Vago seria: ${p.vago}.${p.conta ? ' Só é concreto com uma quantidade, um tempo ou uma data.' : ''}`).join('\n')}\n\nO que este aspecto costuma prender nos outros:\n${a.muda.map((m) => `- ${m.para} (${nome(m.para)}): ${m.como}`).join('\n')}\n\nOs degraus, para comparar com outros negócios:\n${a.degraus.map((d) => `- ${d.id}: ${d.nome}`).join('\n')}`; };
  const paraComparar = () => ASPECTOS.map((a) => `${a.id} (${nome(a.id)}): ${a.eo}\n${a.degraus.map((d) => `  - ${d.id}: ${d.nome}${d.fora ? ' (só conta se quem o diz não for a própria empresa)' : ''}`).join('\n')}`).join('\n');
  /** O guia inteiro, para o Claude ler de uma vez (ler_guia, no MCP) e para a skill do canvas. */
  const markdown = () => ASPECTOS.map((a) => [`## ${nome(a.id)}`, '', `${a.eo} ${a.porque}`, '', `**Como se lê.** ${a.ler}`, '', '**Uma leitura completa responde a:**', '', ...a.pontos.map((p) => `- **${p.nome}.** ${p.pergunta} Não chega: ${p.vago}.${p.conta ? ' Só conta com uma quantidade, um tempo ou uma data.' : ''}`), '', `**Prende nos outros:** ${a.muda.map((m) => `${nome(m.para)} (${m.como.replace(/\.$/, '').replace(/^./, (l) => l.toLowerCase())})`).join('; ')}.`, '', `**Degraus, para comparar com outros negócios:** ${a.degraus.map((d, i) => `${i + 1}. ${d.nome}${d.fora ? ' (só se for outra pessoa a dizê-lo)' : ''}`).join('; ')}.`].join('\n')).join('\n\n');
  return { ASPECTOS, RESPOSTAS, NIVEIS, NOME_NIVEL, de, nome, degrau, feita, valor, nota, notaGeral, avanco, total, aFrente, soNos, vazio, numerosNovos, quantifica, citado, limpar, proprias, simples, corrido, paraLer, paraComparar, markdown };
}));
