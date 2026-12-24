/**
 * The canvas: the whole project on one page, in eight boxes, each with smaller ones inside
 * (the Architecture Inception Canvas, canvas.arc42.org, CC BY-SA 4.0, opened like an onion).
 *
 * It is a view, not another document. What a box says comes from, in this order:
 *   1. its section in yourlab/canvas.md, when someone wrote it in plain words;
 *   2. what the pages of the platform hold (`own`, put together in quadro.js: the canvas answers,
 *      the drawing, the journeys, the open decisions);
 *   3. otherwise, what the artefacts themselves say (project.md, the diagrams, the ADRs).
 * What is missing is always read live from the artefacts and the readiness gate
 * (artefact-line.js), never from canvas.md: a text cannot say «approved» for a file that is not.
 *
 * Pure: snapshot in, boxes out — the same in the browser (window.CanvasModel), the server
 * (lib/canvas-impact.js, lib/workspace-format.js) and the tests.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('../artefact-line'));
  else root.CanvasModel = build(root.ArtefactLine);
}(typeof self !== 'undefined' ? self : this, (ArtefactLine) => {
  const FILE = 'yourlab/canvas.md';
  /** Not a box: a change asked for the whole canvas. */
  const ALL = 'tudo';

  /**
   * The blocks. `box`: one of the eight on the board; the others live inside `inside`.
   * `ring` groups them for the guided reading. belongs/elsewhere/trap/instead is the help shown while writing.
   */
  const BLOCKS = [
    { id: 'case', name: 'Caso de negócio', box: true, tone: 'goal', ring: 0, question: 'Porque merece existir?', ask: ['Numa frase: quem ganha o quê?', 'O que é que não vai fazer, de propósito?', 'Quem pode dizer sim ou não?'], belongs: 'Quem ganha o quê, em poucas linhas.', elsewhere: 'Listas de funcionalidades: Requisitos.', trap: 'Falar de tecnologia antes de dizer quem ajuda.', instead: 'Escreva de forma que um estranho perceba em dez segundos.', eg: 'Quem escreve documentação recebe um relatório das ligações partidas.\n\nNão altera os ficheiros de ninguém.' },
    { id: 'func', name: 'Visão funcional', box: true, tone: 'goal', ring: 2, question: 'O que tem de fazer?', ask: ['Três a cinco coisas que tem de fazer.', 'Para cada uma: quem a faz, e como sabe que resultou?'], belongs: 'Três a cinco acções, nas palavras de quem usa.', elsewhere: 'A lista completa: Requisitos.', trap: 'Trinta funcionalidades sem ordem.', instead: 'Imagine o produto numa caixa. Escreva o que estaria na frente.', eg: 'Verifica muitas páginas de uma vez e escreve um só relatório.\n\nSugere a correcção quando encontra uma ligação parecida.' },
    { id: 'ctx', name: 'Contexto de negócio', box: true, tone: 'goal', ring: 1, question: 'Com quem e com que sistemas fala?', ask: ['Que pessoas e que sistemas lhe tocam?', 'Em cada linha que sai: o que passa, como, e quem paga?'], belongs: 'O que está fora, e o que passa de um lado para o outro.', elsewhere: 'O que está dentro: Partes.', trap: 'Caixas ligadas por linhas sem palavras.', instead: 'Dê palavras a cada seta: o que passa, e como.', eg: 'Um autor, uma compilação, alguns ficheiros e a internet.\n\nA internet é o único vizinho que ninguém controla.' },
    { id: 'org', name: 'Restrições da organização', box: true, tone: 'goal', ring: 1, question: 'O que limitam as pessoas, o dinheiro e a lei?', ask: ['Quantas pessoas, quantas horas, quanto dinheiro?', 'O que tem de estar pronto, até quando, e quem decide?', 'Que leis ou contratos se aplicam?'], belongs: 'Pessoas, tempo, dinheiro, lei e contratos.', elsewhere: 'Tecnologia: Restrições técnicas.', trap: 'Toda a gente sabe que o orçamento é curto, mas ninguém escreve o número.', instead: 'Escreva o número. Se for um palpite, diga que é.', eg: 'Uma pessoa, no tempo livre.\n\nLicença aberta, por isso cada dependência tem de a permitir.' },
    { id: 'qual', name: 'Metas de qualidade', box: true, tone: 'goal', ring: 0, question: 'O que quer dizer «bom» aqui?', ask: ['Ordene as três qualidades que mais pesam. Qual fica para o fim, de propósito?', 'Para cada uma, uma situação medível: quem faz o quê, e dentro de que limite?'], belongs: 'Qualidades por ordem, cada uma com um número.', elsewhere: 'Como lá chegar: Estratégia.', trap: 'Tudo é prioridade máxima, e «rápido» não tem número.', instead: 'Só um primeiro lugar. Um limite que se meça com um relógio ou uma contagem.', eg: 'Primeiro, encontrar todas as ligações partidas.\n\nUm ficheiro de 100 kB verifica-se em menos de 10 segundos.' },
    { id: 'tech', name: 'Restrições técnicas', box: true, tone: 'goal', ring: 1, question: 'Que tecnologia já está decidida?', ask: ['O que já está fixo: linguagem, servidor, plataformas de outros?', 'O que já existe e tem de continuar a funcionar?'], belongs: 'O que outra pessoa ou plataforma já fixou.', elsewhere: 'O que escolheu: Decisões.', trap: 'Limites sem razão, que ninguém se atreve a questionar.', instead: 'Junte «porque…» a cada um, e quem o fixou.', eg: 'Corre em Windows, Linux e macOS, porque os autores usam os três.' },
    { id: 'arch', name: 'Hipóteses de arquitectura', box: true, tone: 'sol', ring: 3, question: 'Que grandes escolhas, e porquê?', ask: ['Escreva cada escolha assim: porque…, escolhemos…, e aceitamos…', 'Que opções rejeitou, e porquê?'], belongs: 'As poucas escolhas que custam a mudar.', elsewhere: 'Cada decisão completa: um ADR em Decisões.', trap: 'Regista-se só a escolha, e reabre-se todos os anos.', instead: 'Porque…, escolhemos…, em vez de…, e aceitamos…', eg: 'Ler HTML com uma biblioteca que já existe.\n\nEscrever outra não vale o tempo, e esta não traz mais nenhuma.' },
    { id: 'risk', name: 'Desafios e riscos', box: true, tone: 'ass', ring: 3, question: 'O que nos pode magoar?', ask: ['Os cinco piores riscos: o que acontece, com que probabilidade, o que se faz?', 'Onde é que as regras e a realidade não coincidem?'], belongs: 'O que pode correr mal, e o que se faz.', elsewhere: 'Erros pequenos: Tarefas.', trap: 'Uma lista de preocupações sem acção.', instead: 'Para cada um: o que acontece, com que probabilidade, e o que vai fazer.', eg: 'Uma rede lenta parece uma ligação partida.\n\nRepete-se o pedido antes de dar o alarme.' },
    { id: 'words', name: 'Palavras', inside: 'func', ring: 0, question: 'Queremos dizer a mesma coisa?', ask: ['Que cinco palavras causam confusão? Defina cada uma numa linha.'], belongs: 'Palavras que as pessoas trocam.', elsewhere: 'Palavras que todos conhecem: em lado nenhum.', trap: 'Duas pessoas usam a mesma palavra para coisas diferentes.', instead: 'Use no código os mesmos nomes que usa a falar.', eg: 'Achado: um problema, como uma imagem em falta.' },
    { id: 'runtime', name: 'Fluxos', inside: 'func', ring: 2, question: 'O que acontece, e por que ordem?', ask: ['Que dois ou três fluxos é essencial perceber?', 'Onde é que o caminho se divide, e o que decide?'], belongs: 'Dois ou três fluxos que surpreendem.', elsewhere: 'Os que o código mostra bem: o código.', trap: 'Descrever todos, até os óbvios.', instead: 'Escolha os que surpreenderam a última pessoa que chegou.', eg: 'Um só ciclo pergunta a cada verificador, à vez.' },
    { id: 'running', name: 'Operação', inside: 'org', ring: 2, question: 'De quem é, e o que se faz quando pára?', ask: ['Quem é o responsável, e quem o substitui?', 'As três falhas mais prováveis: como se nota, o que se faz primeiro?'], belongs: 'Responsáveis, alarmes e primeiros passos.', elsewhere: 'O manual longo: um ficheiro próprio, ligado daqui.', trap: 'Todos acham que a responsabilidade é de outro.', instead: 'Um nome por parte, um substituto, e a primeira coisa a fazer.', eg: 'Uma pessoa publica versões. Ninguém a substitui: é um risco.' },
    { id: 'habits', name: 'Hábitos', inside: 'qual', ring: 2, question: 'O que se faz igual em todo o lado?', ask: ['Como se tratam erros, registos, segurança e nomes?', 'Que dados nunca se escrevem num registo?'], belongs: 'Uma regra que pelo menos duas partes seguem.', elsewhere: 'A regra de uma só parte: junto do código dela.', trap: 'A mesma regra explicada em vários sítios, sempre um pouco diferente.', instead: 'Escreva-a aqui uma vez, e ligue para aqui.', eg: 'Cada verificador novo preenche um só passo do mesmo molde.' },
    { id: 'deploy', name: 'Onde corre', inside: 'tech', ring: 2, question: 'Onde corre cada parte, e como lá chega?', ask: ['Onde corre cada parte, e quem a instala?', 'Como se publica uma versão, e como se volta atrás?'], belongs: 'Onde corre cada parte, e como chega lá.', elsewhere: 'Configurações completas: os ficheiros do servidor.', trap: 'Fica esquecido até à primeira falha.', instead: 'Escreva como se publica e como se volta atrás.', eg: 'Corre dentro da compilação de cada projecto, sem servidor.' },
    { id: 'strategy', name: 'Estratégia', inside: 'arch', ring: 2, question: 'Qual é a grande ideia?', ask: ['Que ideia molda tudo o resto?', 'Qual é o passo mais pequeno que já melhora alguma coisa?'], belongs: 'A grande ideia, em três frases.', elsewhere: 'Razões e opções: Decisões.', trap: 'Escrevê-la primeiro, e ficar preso.', instead: 'Deixe para depois das decisões. Resuma-as em quatro linhas.', eg: 'Um molde fixo com um só passo em aberto.' },
    { id: 'blocks', name: 'Partes', inside: 'arch', ring: 2, question: 'De que é feito?', ask: ['Diga as partes principais, uma frase cada, com a pasta do código.', 'O que esconde cada parte das outras?'], belongs: 'Três a sete partes, uma frase cada.', elsewhere: 'Classes, métodos e tabelas: o código.', trap: 'Copiar classes, que ficam erradas na mudança seguinte.', instead: 'Pare nas partes que uma pessoa sabe dizer pelo nome.', eg: 'Um núcleo que pensa e uma extensão que o liga à compilação.' },
  ];
  const RINGS = [['Porque existe', 'Para quem é, e o que quer dizer «bom»'], ['O que a limita', 'O que não pode mudar, e no que toca'], ['Como se constrói', 'O que faz, as partes e onde correm'], ['O que se decidiu', 'As escolhas, e o que pode correr mal']];
  const TONES = { goal: 'Objectivos: o que tem de fazer?', sol: 'Solução: como lá se chega?', ass: 'Avaliação: como está a situação?' };
  const by = (id) => BLOCKS.find((block) => block.id === id);
  const boxes = () => BLOCKS.filter((block) => block.box);
  const inside = (id) => BLOCKS.filter((block) => block.inside === id);
  /** The order of the guided reading: ring by ring. */
  const reading = () => RINGS.flatMap((_, ring) => BLOCKS.filter((block) => block.ring === ring));

  /* ------------------------------------------------------------ yourlab/canvas.md */

  const key = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const NAMES = new Map(BLOCKS.map((block) => [key(block.name), block.id]));
  const FIELD = /^\s*[-*]\s+(Facto|Decis[aã]o|Em aberto):\s*(.*)$/i;

  /** The file cut into its `## ` sections, fences respected. */
  function sections(content) {
    const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
    const out = [];
    let fenced = false;
    lines.forEach((line, index) => {
      if (line.startsWith('```')) fenced = !fenced;
      if (!fenced && /^## /.test(line)) out.push({ title: line.slice(3).trim(), from: index, to: lines.length });
      if (out.length > 1 && out[out.length - 1].from === index) out[out.length - 2].to = index;
    });
    return { lines, out };
  }

  function readBlock(lines, offset, note) {
    const paragraphs = [];
    const cards = [];
    let card = null;
    let open = false;
    lines.forEach((line, index) => {
      if (/^### /.test(line)) { card = { title: line.slice(4).trim(), why: '', facts: [], decision: '', open: '' }; cards.push(card); open = false; return; }
      if (!line.trim()) { open = false; return; }
      if (/^\s*<!--.*-->\s*$/.test(line)) return;
      const field = line.match(FIELD);
      if (field && card) {
        const what = key(field[1]);
        if (what === 'facto') card.facts.push(field[2].trim());
        else card[what === 'decisao' ? 'decision' : 'open'] = field[2].trim();
        return;
      }
      if (card) { card.why = `${card.why} ${line.trim()}`.trim(); return; }
      if (field) { note(offset + index + 1, `«${field[1]}» fica dentro de uma escolha: escreva primeiro uma linha ### com o nome dela.`); return; }
      if (open) paragraphs[paragraphs.length - 1] += ` ${line.trim()}`; else { paragraphs.push(line.trim()); open = true; }
    });
    return { say: paragraphs[0] || '', mean: paragraphs.slice(1).join(' '), cards };
  }

  /** `{ blocks: { case: { say, mean, cards } } }`; what cannot be read goes to `note(line, message)`. */
  function parse(content, note = () => {}) {
    const { lines, out } = sections(content);
    const blocks = {};
    for (const section of out) {
      const id = NAMES.get(key(section.title));
      if (!id) { note(section.from + 1, `«${section.title}» não é uma caixa do canvas. As caixas: ${BLOCKS.map((block) => block.name).join(', ')}.`); continue; }
      if (blocks[id]) { note(section.from + 1, `«${section.title}» está duas vezes: junte as duas.`); continue; }
      const read = readBlock(lines.slice(section.from + 1, section.to), section.from + 1, note);
      if (read.say || read.cards.length) blocks[id] = read;
    }
    return { blocks };
  }

  const bounds = (content, id) => { const { lines, out } = sections(content); return { lines, section: out.find((entry) => NAMES.get(key(entry.title)) === id) || null }; };

  /** The text of one box as it is in the file, to edit. */
  function bodyOf(content, id) {
    const { lines, section } = bounds(content, id);
    return section ? lines.slice(section.from + 1, section.to).join('\n').trim() : '';
  }

  /** The file with one box's text replaced (removed when empty); the rest untouched, in the canvas's order. */
  function withBody(content, id, body) {
    const text = String(body || '').replace(/\r\n/g, '\n').trim()
      // A `## ` typed inside a box would cut the file in two: it is a choice.
      .replace(/^## /gm, '### ');
    const block = text ? [`## ${by(id).name}`, '', ...text.split('\n'), ''] : [];
    const { lines, section } = bounds(content, id);
    let next;
    if (section) next = [...lines.slice(0, section.from), ...block, ...lines.slice(section.to)];
    else {
      const order = BLOCKS.map((entry) => entry.id);
      const after = sections(content).out.find((entry) => order.indexOf(NAMES.get(key(entry.title))) > order.indexOf(id));
      const base = lines.join('\n').trim() ? lines : ['# Canvas', ''];
      const at = after ? after.from : base.length;
      const before = base.slice(0, at);
      if (before.length && before[before.length - 1].trim()) before.push('');
      next = [...before, ...block, ...base.slice(at)];
    }
    return `${next.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
  }

  /* ------------------------------------------------------------ which box each artefact belongs to */

  const TOPIC = { estilo: ['arch', 'B5'], comprar: ['arch', 'B6'], dados: ['arch', 'B7'], fronteiras: ['arch', 'B8'], integracoes: ['ctx', 'B9'], seguranca: ['qual', 'B10'], entrega: ['tech', 'B11'] };
  const isContext = (diagram) => /contexto?\b|context/i.test(`${diagram?.title} ${diagram?.file}`);
  const isDeploy = (diagram) => /implanta|deploy|por-no-ar|infra/i.test(`${diagram?.title} ${diagram?.file}`);
  const isCross = (file) => /transvers|nao-func|non-func|qualidade|quality/i.test(file);

  /** The box or boxes a file speaks for, the block inside it, and the gate decisions it holds up. */
  function placeOf(file, snap) {
    if (file === 'yourlab/project.md') return { boxes: ['case', 'qual', 'org', 'risk'], block: 'case', gates: ['B1', 'B2', 'B3'] };
    if (file === 'yourlab/questions.md') return { boxes: ['risk'], block: 'risk', gates: [] };
    if (/^openspec\/specs\//.test(file)) return isCross(file) ? { boxes: ['qual'], block: 'habits', gates: ['B12'] } : { boxes: ['func'], block: 'func', gates: ['B12'] };
    if (/^yourlab\/decisions\//.test(file)) {
      const [box, gate] = TOPIC[(snap?.decisions || []).find((entry) => entry.file === file)?.topic] || ['arch', ''];
      return { boxes: [...new Set(['arch', box])], block: 'arch', gates: gate ? [gate] : [] };
    }
    if (/^yourlab\/diagrams\//.test(file)) {
      const diagram = (snap?.diagrams || []).find((entry) => entry.file === file);
      const section = ArtefactLine.sectionOf(diagram?.kind);
      if (section === 'workflows') return { boxes: ['func'], block: 'runtime', gates: [] };
      if (section === 'dados') return { boxes: ['arch'], block: 'blocks', gates: ['B7'] };
      if (isContext(diagram)) return { boxes: ['ctx'], block: 'ctx', gates: ['B4'] };
      if (isDeploy(diagram)) return { boxes: ['tech'], block: 'deploy', gates: ['B11'] };
      if (diagram?.kind === 'timeline') return { boxes: ['arch'], block: 'strategy', gates: [] };
      if (diagram?.kind === 'sequence') return { boxes: ['func'], block: 'runtime', gates: [] };
      return { boxes: ['arch'], block: 'blocks', gates: ['B5'] };
    }
    if (file === 'yourlab/database.md') return { boxes: ['arch'], block: 'blocks', gates: ['B7'] };
    if (/^yourlab\/(workflows|mockup)\//.test(file)) return { boxes: ['func'], block: 'runtime', gates: [] };
    if (/^yourlab\/phases\//.test(file)) return { boxes: ['arch'], block: 'strategy', gates: ['B12'] };
    if (file === 'yourlab/ideas.md') return { boxes: ['case'], block: 'case', gates: [] };
    return { boxes: [], block: '', gates: [] };
  }

  /** The files behind one block. A box also lists what the blocks inside it lean on only through them. */
  function docsOf(snap, id) {
    const block = by(id);
    const files = (snap?.files || []).map((entry) => entry.path);
    if (['org', 'qual', 'risk'].includes(id)) return files.filter((file) => file === 'yourlab/project.md' || (placeOf(file, snap).boxes.includes(id) && placeOf(file, snap).block === id));
    return files.filter((file) => { const place = placeOf(file, snap); return place.block === id || (block.box && place.boxes.includes(id) && !by(place.block)?.inside); });
  }

  /* ------------------------------------------------------------ what a box says without canvas.md */

  const first = (text) => (String(text || '').replace(/\s+/g, ' ').trim().match(/^.*?[.!?](?=\s|$)/) || [String(text || '').replace(/\s+/g, ' ').trim()])[0];
  const rest = (text) => String(text || '').replace(/\s+/g, ' ').trim().slice(first(text).length).trim();
  const some = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const card = (title, why, facts = [], decision = '', open = '', extra = {}) => ({ title, why, facts: facts.filter(Boolean), decision, open, ...extra });

  /** Who is on each side of the system, from the context diagram: the part with most lines is the system. */
  function flowOf(snap) {
    const diagram = (snap?.diagrams || []).find(isContext);
    let read;
    try { read = JSON.parse(diagram?.source || ''); } catch { return null; }
    const names = new Map((read.components || []).map((part) => [part.id, part.label || part.id]));
    const lines = (read.connections || []).filter((line) => names.has(line.from) && names.has(line.to));
    if (!lines.length) return null;
    const count = {};
    for (const line of lines) for (const end of [line.from, line.to]) count[end] = (count[end] || 0) + 1;
    const main = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
    const into = [...new Set(lines.filter((line) => line.to === main).map((line) => line.from))];
    const out = [...new Set(lines.filter((line) => line.from === main).map((line) => line.to))].filter((end) => !into.includes(end));
    return { name: names.get(main), into: into.map((end) => names.get(end)), out: out.map((end) => names.get(end)), lines: lines.map((line) => ({ from: names.get(line.from), to: names.get(line.to), label: line.label || '' })), file: diagram.file };
  }

  const STATUS = { proposed: 'Proposta: falta aceitá-la ou rejeitá-la.', rejected: 'Foi rejeitada.', superseded: 'Foi substituída por outra.' };
  const adrCard = (adr) => card(adr.title, first(adr.context), [first(adr.consequences)], first(adr.decision), STATUS[adr.status] || '', { file: adr.file });
  const flowCard = (flow) => card(flow.title, '', flow.steps || [], '', '', { ordered: true, file: flow.file });

  function derived(snap, id) {
    const project = snap?.project || {};
    const adrs = (snap?.decisions || []).filter((adr) => adr.status !== 'rejected' && adr.status !== 'superseded');
    const drawn = (pick) => (snap?.diagrams || []).filter(pick);
    const open = (snap?.questions || []).filter((question) => question.state !== 'answered');
    const names = (list) => list.map((entry) => entry.title).join(', ');
    const empty = { say: '', mean: '', cards: [] };
    if (id === 'case') return { say: first(project.purpose), mean: rest(project.purpose), cards: project.success?.length ? [card('O que conta como sucesso', 'É com isto que se sabe se valeu a pena.', project.success)] : [] };
    if (id === 'func') {
      const specs = (snap?.requirements || []).filter((spec) => !isCross(spec.capability));
      const total = specs.reduce((sum, spec) => sum + spec.requirements.length, 0);
      if (!specs.length) return empty;
      return { say: `${some(total, 'requisito', 'requisitos')} em ${some(specs.length, 'parte', 'partes')}.`, mean: '', cards: specs.slice(0, 12).map((spec) => card(spec.title || spec.capability, '', spec.requirements.slice(0, 5).map((entry) => entry.title), some(spec.requirements.length, 'requisito', 'requisitos'), '', { file: `openspec/specs/${spec.capability}/spec.md` })) };
    }
    if (id === 'ctx') {
      const flow = flowOf(snap);
      return flow ? { say: `${some(flow.into.length, 'lado usa', 'lados usam')} ${flow.name}, e ${flow.name} depende de ${some(flow.out.length, 'serviço', 'serviços')} de fora.`, mean: '', cards: adrs.filter((adr) => adr.topic === 'integracoes').map(adrCard) } : empty;
    }
    if (id === 'org') return { say: first(project.context), mean: rest(project.context).slice(0, 700), cards: [] };
    if (id === 'qual') {
      const list = project.characteristics || [];
      return list.length ? { say: `Primeiro ${list.map((entry) => entry.name.toLowerCase()).join(', depois ')}.`, mean: '', cards: list.map((entry) => card(entry.name, entry.why, [], entry.check, entry.check ? '' : 'Falta dizer como se verifica.')) } : empty;
    }
    if (id === 'tech' || id === 'deploy') {
      const files = drawn((diagram) => isDeploy(diagram) && ArtefactLine.sectionOf(diagram.kind) === 'arquitectura');
      const own = adrs.filter((adr) => adr.topic === 'entrega');
      if (id === 'tech') return own.length ? { say: first(own[0].decision), mean: '', cards: own.map(adrCard) } : empty;
      return files.length || own.length ? { say: files.length ? `Desenhado em: ${names(files)}.` : first(own[0].decision), mean: '', cards: own.map(adrCard) } : empty;
    }
    if (id === 'arch') return adrs.length ? { say: first(adrs[0].decision), mean: '', cards: adrs.map(adrCard) } : empty;
    if (id === 'risk') return project.risks?.length || open.length ? {
      say: first(project.risks?.[0]) || `${some(open.length, 'pergunta', 'perguntas')} por responder.`, mean: '',
      cards: [project.risks?.length && card('Os riscos escritos', '', project.risks), open.length && card(`${some(open.length, 'pergunta', 'perguntas')} por responder`, 'Uma pergunta em aberto é uma decisão à espera.', open.map((question) => question.question), '', '', { file: 'yourlab/questions.md' }), project.assumptions?.length && card('O que se está a assumir', 'Se deixar de ser verdade, muda o plano.', project.assumptions)].filter(Boolean),
    } : empty;
    if (id === 'runtime') {
      const text = snap?.workflows || [];
      const flows = drawn((diagram) => ArtefactLine.sectionOf(diagram.kind) === 'workflows' || diagram.kind === 'sequence');
      return text.length || flows.length ? { say: `${some(text.length + flows.length, 'fluxo escrito', 'fluxos escritos')}: ${names([...text, ...flows]).slice(0, 150)}.`, mean: '', cards: text.map(flowCard) } : empty;
    }
    if (id === 'habits') {
      const spec = (snap?.requirements || []).find((entry) => isCross(entry.capability));
      return spec ? { say: `${some(spec.requirements.length, 'regra vale', 'regras valem')} para tudo.`, mean: '', cards: [card(spec.title, '', spec.requirements.slice(0, 12).map((entry) => entry.title), '', '', { file: `openspec/specs/${spec.capability}/spec.md` })] } : empty;
    }
    if (id === 'strategy') {
      const phases = snap?.phases || [];
      const now = phases.find((phase) => phase.status === 'in_progress') || phases[0];
      return phases.length ? { say: `Agora: ${now.title}.`, mean: first(now.objective || ''), cards: [...phases.map((phase) => card(phase.title, first(phase.objective || ''), (phase.features || []).map((feature) => feature.title), '', '', { file: phase.file })), ...(project.deferred?.length ? [card('Decisões adiadas de propósito', 'Cada uma tem o que obriga a decidir.', project.deferred.map((entry) => `${entry.decision}: ${entry.trigger}`))] : [])] } : empty;
    }
    if (id === 'blocks') {
      const files = drawn((diagram) => placeOf(diagram.file, snap).block === 'blocks' && ArtefactLine.sectionOf(diagram.kind) === 'arquitectura');
      return files.length ? { say: `${some(files.length, 'desenho mostra', 'desenhos mostram')} as partes.`, mean: '', cards: files.map((diagram) => card(diagram.title, '', [], '', '', { file: diagram.file })) } : empty;
    }
    return empty;
  }

  /* ------------------------------------------------------------ what is missing */

  const GATE_BLOCK = { B1: 'case', B2: 'qual', B3: 'org', B4: 'ctx', B5: 'arch', B6: 'arch', B7: 'blocks', B8: 'arch', B9: 'ctx', B10: 'qual', B11: 'tech', B12: 'func' };

  /** The gate, with what each missing decision waits for: a text (`write`) or only a yes (`approve`). */
  function gate(snap) {
    const project = snap?.project || {};
    const adr = (topic) => (snap?.decisions || []).find((entry) => entry.topic === topic && entry.status === 'proposed');
    const diagrams = snap?.diagrams || [];
    const drawnParts = diagrams.find((diagram) => /contentor|container/i.test(`${diagram.title} ${diagram.file}`)) || diagrams.find((diagram) => placeOf(diagram.file, snap).gates.includes('B5'));
    const data = (snap?.files || []).find((entry) => placeOf(entry.path, snap).gates.includes('B7') && !/decisions\//.test(entry.path));
    const has = {
      B1: project.purpose && project.success?.length ? 'yourlab/project.md' : '', B2: project.characteristics?.length ? 'yourlab/project.md' : '', B3: project.context ? 'yourlab/project.md' : '',
      B4: diagrams.find(isContext)?.file, B5: adr('estilo') ? adr('estilo').file : diagrams.length && (snap?.decisions || []).some((entry) => entry.topic === 'estilo') ? drawnParts?.file : '',
      B6: adr('comprar')?.file, B7: data?.path, B8: adr('fronteiras')?.file, B9: adr('integracoes')?.file, B10: adr('seguranca')?.file, B11: adr('entrega')?.file,
      B12: snap?.requirements?.length && snap?.phases?.length ? (snap.phases.find((phase) => phase.status === 'in_progress') || snap.phases[0]).file : '',
    };
    // project.md is approved whole: while a section it needs is missing, «Contexto» waits too.
    const whole = project.success?.length && project.characteristics?.length;
    return ArtefactLine.readiness(snap).items.map((item) => ({
      ...item, block: GATE_BLOCK[item.id],
      how: item.id === 'B3' && has.B3 && !whole ? 'Está escrito. Aprova-se com o resto dos Objetivos, que ainda têm secções em falta.' : item.how,
      state: item.ok ? 'ok' : has[item.id] && (item.id !== 'B3' || whole) ? 'approve' : 'write',
      open: item.ok ? item.open : has[item.id] || item.open,
    }));
  }

  /** What to fix in one block: the gate decisions it holds up, and its files that wait for a look. */
  function gapsOf(snap, id) {
    const out = gate(snap).filter((item) => item.block === id && item.state !== 'ok' && (item.required || item.state === 'approve'))
      .map((item) => ({ text: item.state === 'approve' ? `${item.label}: está escrito, falta aprovar ou aceitar.` : `${item.label}: ${item.how}`, open: item.open, kind: item.state, gate: item.id }));
    const files = ArtefactLine.buildLine(snap).steps.flatMap((step) => step.files);
    for (const file of docsOf(snap, id)) {
      const entry = files.find((item) => item.file === file);
      if (entry && (entry.state === 'review' || entry.state === 'changed')) out.push({ text: entry.why, open: file, kind: 'review' });
    }
    const block = by(id);
    if (block.inside && !derived(snap, id).say && !snap?.canvas?.blocks?.[id]) out.push({ text: `Ninguém escreveu isto ainda: ${block.question.toLowerCase()}`, open: '', kind: 'write' });
    return out;
  }

  /** One block, ready to draw. `own`: { say, cards, flow, gaps } from the platform's pages. */
  function block(snap, id, own = {}) {
    const text = snap?.canvas?.blocks?.[id];
    const base = derived(snap, id);
    return {
      ...by(id),
      say: text?.say || own.say || base.say, mean: text ? text.mean : own.say ? '' : base.mean, cards: [...(text?.cards?.length ? text.cards : base.cards), ...(own.cards || [])],
      written: Boolean(text), docs: docsOf(snap, id), gaps: [...(own.gaps || []), ...gapsOf(snap, id).filter((gap) => gap.open || !own.say)], flow: id === 'ctx' ? own.flow || flowOf(snap) : null,
    };
  }

  /* ------------------------------------------------------------ a nudge while writing, not a judgement */

  function hints(id, text) {
    const value = String(text || '');
    const out = [];
    const has = (pattern) => pattern.test(value);
    if (!value.trim()) return out;
    if (id === 'qual' && !/\d/.test(value)) out.push('Ainda sem número. Como é que se verifica?');
    if (id === 'tech' && !has(/porque|pois|por causa|para que/i)) out.push('Diga porque existe cada limite, ou quem o fixou.');
    if (id === 'arch') {
      if (!has(/porque|pois|por causa/i)) out.push('Falta a razão: porque…');
      if (!has(/aceit|custo|mas |preço/i)) out.push('Falta o preço: e aceitamos…');
    }
    if (id === 'risk' && !has(/vamos|plano|evitar|reduz|aceit|copia|cópia|testa/i)) out.push('Diga o que vai fazer quanto a cada risco.');
    if (id === 'running' && !has(/respons|dono|substitu|quem /i)) out.push('Diga o nome do responsável, e de quem o substitui.');
    if (id === 'strategy' && value.split(/[.!?\n]+/).filter((part) => part.trim()).length > 6) out.push('Mais de seis frases. Fique com a ideia, e leve as razões para as decisões.');
    if (id === 'blocks' && !has(/[\w-]+\/|https?:/)) out.push('Junte a pasta do código de cada parte, como src/pedidos/.');
    const lead = value.trim().split(/\n\s*\n/)[0];
    if (!lead.startsWith('#') && lead.length > 160) out.push('A primeira frase tem mais de 160 caracteres. Encurte-a: é a única que se lê no quadro.');
    if (/^(###|- )/.test(value.trim())) out.push('Comece por uma frase simples: é ela que aparece no quadro.');
    return out;
  }

  /* ------------------------------------------------------------ the prompts */

  const RULES = '- Lê primeiro yourlab/GUIDE.md e segue os formatos dele.\n- Confirma cada ponto no código antes de mudar um ficheiro.\n- Escreve só o que os ficheiros mostram ou o que eu confirmar. O que ninguém sabe vai para yourlab/questions.md.\n- Não aproves nada e não mudes o estado de uma decisão: isso faço eu.';
  const list = (items, none) => (items.length ? items.map((item) => `- ${item}`).join('\n') : `- ${none}`);

  function fixPrompt(snap, id, projectName, own) {
    const data = block(snap, id, own);
    const open = data.cards.map((entry) => entry.open).filter(Boolean);
    return `No repositório de ${projectName}, melhora os documentos da caixa «${data.name}» do canvas.\n\nO que corrigir:\n${list(data.gaps.map((gap) => gap.text), 'nada em falta')}\n\nEm aberto (pergunta-me antes de escrever uma resposta):\n${list(open, 'nada')}\n\nFicheiros: ${data.docs.join(', ') || 'ainda nenhum, propõe um'}\n\nRegras:\n${RULES}`;
  }

  function writePrompt(projectName, id = '') {
    const only = id ? by(id) : null;
    return `No repositório de ${projectName}, escreve ${only ? `a caixa «${only.name}»` : 'as caixas que faltam'} em ${FILE}, no formato do GUIDE.md (secção canvas.md).\n\n${only ? `Responde a estas perguntas:\n${list(only.ask, '')}\n\nFica de fora: ${only.elsewhere}` : `As caixas: ${BLOCKS.map((entry) => entry.name).join(', ')}.`}\n\nComo se escreve:\n- Primeiro uma frase simples, com menos de 160 caracteres: é a que se lê no quadro.\n- Depois, porque importa, em uma ou duas frases.\n- Depois, duas ou três escolhas (###), com os factos, a decisão e o que está em aberto.\n- Palavras do dia-a-dia. Nada que só faça sentido com o código aberto.\n\nRegras:\n${RULES}`;
  }

  const FORMAT = `Formato de ${FILE}:\n# Canvas\n\n## <nome da caixa>\n<a ideia: uma frase simples, com menos de 160 caracteres>\n\n<porque importa, em uma ou duas frases>\n\n### <uma escolha, ou uma coisa que vale a pena saber>\n<porque importa>\n- Facto: <um por linha, os que forem precisos>\n- Decisão: <no máximo uma>\n- Em aberto: <no máximo uma>`;
  const ASKED = 'O que a pessoa pediu:';

  /**
   * What goes with a change asked from a box (or from the whole canvas, id «tudo»). It stands alone:
   * the small model has no GUIDE.md and no code, only this and the files the task points to.
   */
  function changePrompt(snap, id, projectName, pedido, own) {
    const only = id === ALL ? null : by(id);
    const shown = (entry, extra) => {
      const data = block(snap, entry.id, extra);
      const cards = data.cards.map((item) => `- ${[item.title, item.decision, item.why, ...(item.facts || []), item.open && `Em aberto: ${item.open}`].filter(Boolean).join('. ')}`);
      return [`${entry.name} (${entry.question})`, data.say || '(por escrever)', data.mean, ...cards, ...data.gaps.map((gap) => `- Em falta: ${gap.text}`)].filter(Boolean).join('\n');
    };
    const now = only ? shown(only, own) : BLOCKS.map((entry) => shown(entry)).join('\n\n');
    return `${ASKED}\n${String(pedido).trim()}\n\n---\nReescreve ${only ? `só a caixa «${only.name}»` : 'as caixas que o pedido toca'} em ${FILE}, no projecto ${projectName}. As outras secções do ficheiro ficam iguais, letra por letra. Se o ficheiro ainda não existe, cria-o.\n\nO que ${only ? 'a caixa mostra' : 'o canvas mostra'} hoje:\n${now}\n${only ? `\nCabe aqui: ${only.belongs}\nVai para outro lado: ${only.elsewhere}\n` : `\nAs caixas: ${BLOCKS.map((entry) => entry.name).join(', ')}.\n`}\n${FORMAT}\n\nRegras:\n- Palavras do dia-a-dia, em português de Portugal.\n- Só o que está escrito aqui, nos ficheiros do projecto ou no pedido. O que ninguém sabe fica como «Em aberto», nunca inventado.\n- Não digas que alguma coisa está aprovada, nem mudes o estado de uma decisão.\n- Não mudes código.`;
  }
  /** The person's own words, back from a task's description. */
  const askedOf = (text) => (String(text || '').startsWith(ASKED) ? String(text).slice(ASKED.length).split('\n\n---\n')[0].trim() : '');

  /**
   * What the small model may change: asked for one box, only that box is taken from its answer.
   * '' when the answer has nothing for it.
   */
  function onlyBox(before, after, id) {
    if (id === ALL) return Object.keys(parse(after).blocks).length ? after : '';
    const body = bodyOf(after, id);
    return body ? withBody(before, id, body) : '';
  }
  /** The boxes whose text differs between two versions of the file, in the canvas's order. */
  const changedBoxes = (before, after) => BLOCKS.map((entry) => entry.id).filter((id) => bodyOf(before, id) !== bodyOf(after, id));

  /** `effect` is what effectOf returns. */
  function impactPrompt(effect, projectName) {
    const docs = Object.entries(effect.boxes).flatMap(([id, entry]) => entry.check.map((what) => `${what} (${by(id).name})`));
    const what = effect.kind === 'part' ? `Vou mudar «${effect.name}» no repositório de ${projectName} (${effect.paths.join(', ')}).`
      : effect.id === 'now' ? `Há alterações por gravar no repositório de ${projectName}.` : `O commit ${effect.id} de ${projectName} pode ter deixado documentos por actualizar.`;
    return `${what}\n\nMede primeiro o impacto, sem mudar nada:\n${list(docs, 'nenhum documento está ligado directamente')}\n- Partes que a usam: ${effect.reaches.join(', ') || 'nenhuma'}\n\nLê estes documentos, compara-os com ${effect.kind === 'part' ? 'o código de hoje' : 'a alteração'}, e diz-me por esta ordem:\n1. O que deixa de ser verdade, com o texto novo.\n2. O que fica como está.\n3. O que tenho de decidir.\n\nRegras:\n- Uma ligação quer dizer «vê aqui», não quer dizer «está errado». Lê antes de o dizer.\n- Muda o código e os documentos no mesmo commit, e só depois de eu concordar.\n- Não aproves nada e não mudes o estado de uma decisão.`;
  }

  /* ------------------------------------------------------------ the effect of a part or a change (lib/canvas-impact.js) */

  const LEVELS = { stop: ['Parar', 'Quebra uma decisão aceite. Resolva isso antes de tudo.'], high: ['Alto', 'Muitas partes, ou um documento aprovado, dependem disto. Veja antes de juntar.'], medium: ['Médio', 'Algumas coisas podem deixar de ser verdade. Veja-as na mesma alteração.'], low: ['Baixo', 'Nada do que está ligado depende disto.'] };
  const LEVEL_ORDER = ['stop', 'high', 'medium', 'low'];

  function effectOf(map, picked) {
    if (!map || !picked) return null;
    const [kind, value] = [picked.slice(0, 5), picked.slice(5)];
    if (kind === 'part:') {
      const part = map.parts.find((entry) => entry.name === value);
      if (!part) return null;
      // A drawing most parts share says little about one of them.
      const shared = {};
      for (const entry of map.parts) for (const doc of new Set(Object.values(entry.boxes).flat())) shared[doc] = (shared[doc] || 0) + 1;
      const general = (doc) => map.parts.length > 3 && shared[doc] > map.parts.length / 2;
      const found = Object.fromEntries(Object.entries(part.boxes).map(([id, docs]) => [id, { check: docs.filter((doc) => !general(doc)), general: docs.filter(general), updated: 0 }]));
      const count = Object.values(found).reduce((sum, entry) => sum + entry.check.length, 0);
      const uses = part.reaches.length;
      return {
        kind: 'part', name: part.name, title: `Se mudar «${part.name}»`, id: '', paths: part.paths, reaches: part.reaches, boxes: found, gates: part.gates,
        level: uses > 3 ? 'high' : uses || count ? 'medium' : 'low',
        why: [uses ? `${some(uses, 'outra parte usa-a', 'outras partes usam-na')} directamente.` : 'Nenhuma outra parte a usa directamente.', count ? `${some(count, 'documento descreve-a', 'documentos descrevem-na')}.` : 'Só os desenhos gerais a mostram.', `${some(part.tests, 'ficheiro de testes chega', 'ficheiros de testes chegam')} a ela.`],
      };
    }
    const change = kind === 'edit:' ? map.changes.find((entry) => entry.id === value) : null;
    return change ? { kind: 'change', name: change.title, title: change.title, id: change.id, at: change.at, paths: [], reaches: change.reaches, boxes: change.boxes, gates: change.gates, level: change.level, why: change.why } : null;
  }

  return { FILE, ALL, BLOCKS, RINGS, TONES, LEVELS, LEVEL_ORDER, by, boxes, inside, reading, parse, bodyOf, withBody, placeOf, docsOf, flowOf, derived, gate, gapsOf, block, hints, fixPrompt, writePrompt, impactPrompt, changePrompt, askedOf, onlyBox, changedBoxes, effectOf };
}));
