/**
 * O caderno de decisões: tudo o que um projecto ainda tem por decidir, em caixas com um código, para
 * uma pessoa marcar, sozinha ou com o cliente à frente. Primeiro as regras, depois os casos de uso, e só no
 * fim as ferramentas.
 *
 * Três ideias que o fazem funcionar, e que nada aqui pode partir:
 *   - o que está no plano e o que é proposta vêem-se diferentes: uma proposta espera por um sim;
 *   - cada caixa pergunta «e se», porque é aí que aparecem as regras que faltam;
 *   - uma resposta não fica no caderno: passa para o sítio do projecto que manda nela (`UNIDADES`).
 *
 * Puro: a forma, o que conta como decidido, o resumo, e o que a IA lê. O que passa para o projecto está em
 * lib/nova-caderno.js.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('./estados'));
  else root.Caderno = build(root.Estados);
}(typeof self !== 'undefined' ? self : this, (Estados) => {
  const lista = (v) => (Array.isArray(v) ? v : []);
  const texto = (v, max = 400) => String(v ?? '').replace(/[ \t]+/g, ' ').trim().slice(0, max);
  const MAX = { caixas: 500, notas: 400, porFolha: 150, riscos: 240, pontos: 400 };

  const FICA = [['fica', 'Fica'], ['depois', 'Depois'], ['sai', 'Sai']];
  const MUDA = [['fica', 'Fica'], ['muda', 'Muda'], ['sai', 'Sai']];
  const GRUPOS = [['todo', 'Ver o todo'], ['regras', 'As regras'], ['casos', 'Os casos'], ['ambito', 'O âmbito'], ['decidir', 'Decidir'], ['livre', 'Folha livre']];
  /**
   * As folhas. `letra`: a do código. `pergunta`: a que se faz a cada caixa. `marcas`: o que se pode responder.
   * `campos`: o que uma pessoa (ou a IA) escreve numa caixa. `vai`: o sítio do projecto que passa a mandar;
   * vazio quer dizer que o caderno é esse sítio, e que a IA o lê daqui.
   */
  const FOLHAS = [
    { id: 'pagina', g: 'todo', letra: 'C', nome: 'O projecto numa página', pergunta: 'O que já não é verdade? Escreva por cima.', marcas: [['certo', 'Está certo'], ['muda', 'Muda']], campos: ['titulo', 'texto'], porCima: true, ver: 'pagina', vai: 'Canvas', nova: false },
    { id: 'qualidades', g: 'todo', letra: 'L', nome: 'O que mais pesa', pergunta: 'Ponha por ordem. Se duas chocarem, qual ganha?', campos: ['titulo', 'texto'], fixas: ['1', '2', '3', '4', '5'], uma: true, ver: 'ordem' },
    { id: 'volta', g: 'todo', letra: 'X', nome: 'Quem está à volta', pergunta: 'Quem não entra? Quem falta? O que é mesmo nosso, e não se compra a ninguém?', marcas: FICA, campos: ['titulo', 'texto', 'tipo', 'passa'], vista: 'volta', ver: 'volta', vai: 'Desenho' },
    { id: 'percurso', g: 'todo', letra: 'J', nome: 'O percurso', pergunta: 'Falta algum passo? Alguém fica à espera sem saber?', marcas: [['fica', 'Fica'], ['sai', 'Sai']], campos: ['titulo', 'quem', 'grupo'], vista: 'percurso', ver: 'percurso', vai: 'Jornadas' },
    { id: 'regras', g: 'regras', letra: 'R', nome: 'Regras do negócio', pergunta: 'Seria sempre assim, mesmo só com papel? No máximo sete que nunca mudam.', marcas: [['nunca', 'Nunca muda'], ['pode', 'Pode mudar'], ['sai', 'Sai']], campos: ['titulo', 'opcoes'], porCima: true, rotuloOpcoes: 'Quem a pode mudar', ver: 'zonas', vai: 'Regras do negócio' },
    { id: 'versao', g: 'regras', letra: 'D', nome: 'O que só vale na primeira versão', pergunta: 'Pode mudar depois? Então não é uma regra do negócio: é uma escolha desta versão.', marcas: MUDA, campos: ['titulo', 'texto'], porCima: true, ver: 'zonas' },
    { id: 'numeros', g: 'regras', letra: 'N', nome: 'Os números que podem mudar', pergunta: 'Que valor? E quem o muda, sem mexer no código?', marcas: [['fixo', 'Fixo'], ['nos', 'Nós mudamos'], ['cada', 'Cada um muda o seu']], campos: ['titulo', 'opcoes', 'plano'], uma: true, ver: 'numeros' },
    { id: 'choques', g: 'regras', letra: 'T', nome: 'Onde o plano não encaixa', pergunta: 'Duas partes do plano que não batem certo. Qual ganha?', campos: ['titulo', 'texto', 'contra', 'opcoes'], uma: true, ver: 'escolha' },
    { id: 'estados', g: 'regras', letra: 'E', nome: 'Os estados por que tudo passa', pergunta: 'Cada seta é uma regra: quem a faz andar?', marcas: [['certo', 'Está certo'], ['sai', 'Sai']], campos: ['titulo', 'passos'], vista: 'estados', ver: 'estados', vai: 'Desenho, Negócio' },
    { id: 'casos', g: 'casos', letra: 'U', nome: 'Casos de uso', pergunta: 'Responda ao «E se»: é aí que aparecem as regras que faltam.', marcas: FICA, campos: ['titulo', 'quem', 'feito', 'ese'], ver: 'zonas', vai: 'Requisitos' },
    { id: 'falhas', g: 'casos', letra: 'F', nome: 'Quando corre mal', pergunta: 'O que se faz? Pode escolher mais do que uma. E já na primeira versão?', marcas: [['fica', 'Já nesta versão'], ['depois', 'Depois']], campos: ['titulo', 'opcoes'], ver: 'zonas', vai: 'Requisitos' },
    { id: 'acessos', g: 'casos', letra: 'V', nome: 'Quem vê o quê', pergunta: 'Qual é a pior coisa que cada um podia ver ou mudar?', marcas: [['certo', 'Está certo']], campos: ['titulo'], vista: 'acessos', ver: 'acessos', vai: 'Quem entra, e quem vê o quê' },
    { id: 'guarda', g: 'casos', letra: 'G', nome: 'O que se guarda', pergunta: 'Se isto não se guardasse, o que deixava de funcionar? Sem resposta, não se guarda.', campos: ['titulo', 'texto', 'quem'], fixas: ['não guardar', '30 dias', '6 meses', '1 ano', 'enquanto há conta'], uma: true, ver: 'escolha', vai: 'Dados' },
    { id: 'marcos', g: 'ambito', letra: 'M', nome: 'As fases', pergunta: 'O que fica em cada uma? E que coisa se abre no fim, para dizer que está pronta?', marcas: MUDA, campos: ['titulo', 'opcoes', 'feito'], todas: true, rotuloOutro: 'Semanas', ver: 'marcos', vai: 'Plano, Fases' },
    { id: 'medidas', g: 'ambito', letra: 'K', nome: 'Correu bem se', pergunta: 'Como se conta? Uma medida que não se consegue contar não serve.', marcas: MUDA, campos: ['titulo', 'texto'], rotuloResposta: 'Como se conta', ver: 'zonas' },
    { id: 'depois', g: 'ambito', letra: 'Z', nome: 'Depois da primeira versão', pergunta: '«Já» quer dizer puxar para agora. Por cada um que puxar, o que sai?', marcas: [['fica', 'Já'], ['depois', 'Depois'], ['sai', 'Sai']], campos: ['titulo', 'grupo'], ver: 'zonas', vai: 'Decisões adiadas' },
    { id: 'abertas', g: 'decidir', letra: 'Q', nome: 'Decisões em aberto', pergunta: 'O que se perdia se fosse decidido daqui a um mês? Se for nada, espere.', campos: ['titulo', 'opcoes', 'pesa', 'dono'], uma: true, rotuloResposta: 'Decidido, e até quando', ver: 'escolha', vai: 'Decisões' },
    { id: 'perguntas', g: 'decidir', letra: 'P', nome: 'Perguntas', pergunta: 'Escreva a primeira ideia, mesmo incompleta.', campos: ['titulo', 'dono'], rotuloResposta: 'A resposta', ver: 'perguntas', vai: 'Perguntas' },
    { id: 'ferramentas', g: 'decidir', letra: 'W', nome: 'Da regra à ferramenta', pergunta: 'Só no fim. Se uma regra saiu, sai também o que ela pedia.', marcas: [['procurar', 'Procurar fora'], ['nosso', 'Fazemos nós'], ['sai', 'Sai']], campos: ['titulo', 'texto', 'contra', 'pede'], rotuloResposta: 'Candidatos a pesquisar', ver: 'zonas', vai: 'Decisões' },
    { id: 'decidido', g: 'decidir', nome: 'O que ficou decidido', pergunta: 'Leia em voz alta. É o que fica valer a partir de hoje.', resumo: true },
    { id: 'livre', g: 'livre', nome: 'Folha livre', pergunta: 'Escreva e desenhe à vontade. Use os códigos das caixas.', livre: true },
  ];
  const folha = (id) => FOLHAS.find((f) => f.id === id);
  const COM_CAIXAS = FOLHAS.filter((f) => f.letra);
  /** O nome de cada campo, para quem escreve. `linhas`: uma por linha. */
  const CAMPOS = {
    titulo: ['O quê', 1], texto: ['Em mais palavras', 3], quem: ['Quem', 1], feito: ['Feito quando', 2], ese: ['E se', 2], contra: ['O que não bate certo', 2], opcoes: ['Respostas possíveis, uma por linha', 4], plano: ['As que o plano já diz, uma por linha', 2],
    passa: ['O que passa por ela', 1], tipo: ['O que é', [['pessoa', 'Uma pessoa'], ['nosso', 'Nosso, e não se compra'], ['fora', 'Um serviço de fora']]], grupo: ['A que grupo pertence', 1], passos: ['Um passo por linha: Reservada -> Paga: o cliente paga', 6], pesa: ['O que pesa', 2], dono: ['Quem decide', 1], pede: ['Que caixas o pedem', 1],
  };
  const NOMES_CAMPO = { ferramentas: { texto: 'Tem de', contra: 'Não pode' }, guarda: { texto: 'Porquê', quem: 'De quem' }, choques: { texto: 'O plano diz' }, marcos: { opcoes: 'O que se entrega, um por linha', feito: 'Pronto quando' }, percurso: { titulo: 'O que faz', grupo: 'Que percurso' }, regras: { titulo: 'A regra' } };
  const nomeCampo = (f, k) => NOMES_CAMPO[f]?.[k] || CAMPOS[k][0];
  const VE = [['gere', 'gere'], ['ve', 'vê'], ['seu', 'só o seu'], ['nao', 'não']];
  const TIPOS_NOTA = [['nota', 'Nota'], ['pergunta', 'Pergunta'], ['risco', 'Risco'], ['ideia', 'Ideia']];

  // ---- a forma ------------------------------------------------------------------------------
  const linhasDe = (v, n = 12, max = 160) => [...new Set((Array.isArray(v) ? v : String(v || '').split('\n')).map((x) => texto(x, max)).filter(Boolean))].slice(0, n);
  function caixa(c) {
    const f = folha(c?.folha);
    if (!f?.letra || !texto(c.id)) return null;
    const ve = c.ve && typeof c.ve === 'object' ? Object.fromEntries(Object.entries(c.ve).filter(([k, v]) => texto(k) && VE.some(([x]) => x === v)).slice(0, 8).map(([k, v]) => [texto(k, 60), v])) : {};
    return {
      id: texto(c.id, 60), folha: f.id, codigo: texto(c.codigo, 8), titulo: texto(c.titulo, 300) || 'Sem nome', texto: texto(c.texto, 900), de: ['plano', 'proposta', 'projecto', 'nova'].includes(c.de) ? c.de : 'nova', ref: texto(c.ref, 60),
      // O código que o plano lhe dá. Quase sempre é também o da caixa; se já havia outra com ele, a caixa tem outro.
      noPlano: texto(c.noPlano, 8),
      quem: texto(c.quem, 80), feito: texto(c.feito), ese: texto(c.ese), contra: texto(c.contra), passa: texto(c.passa, 160), tipo: ['pessoa', 'nosso', 'fora'].includes(c.tipo) ? c.tipo : f.id === 'volta' ? 'fora' : '', grupo: texto(c.grupo, 120), pesa: texto(c.pesa), dono: texto(c.dono, 80), pede: texto(c.pede, 120), alvo: texto(c.alvo, 60), porque: texto(c.porque),
      opcoes: linhasDe(c.opcoes), plano: linhasDe(c.plano), passos: Estados.normalizar(Array.isArray(c.passos) ? c.passos : Estados.deLinhas(c.passos)), ve,
      marca: (f.marcas || []).some(([k]) => k === c.marca) ? c.marca : '', escolha: linhasDe(c.escolha), outro: texto(c.outro, 300), resposta: texto(c.resposta, 2000),
      por: texto(c.por, 80), em: texto(c.em, 40), cliente: c.cliente === true, sessao: texto(c.sessao, 60),
      foi: c.foi?.em ? { em: texto(c.foi.em, 40), id: texto(c.foi.id, 120), tipo: texto(c.foi.tipo, 30), marca: texto(c.foi.marca, 20) } : null,
    };
  }
  const nota = (x) => (x && texto(x.id) && texto(x.texto) ? { id: texto(x.id, 60), folha: folha(x.folha) ? x.folha : 'livre', caixa: texto(x.caixa, 60), texto: String(x.texto).trim().slice(0, 4000), tipo: TIPOS_NOTA.some(([k]) => k === x.tipo) ? x.tipo : 'nota', privada: x.privada === true, x: Math.max(0, Math.min(96, Number(x.x) || 0)), y: Math.max(0, Math.min(4000, Number(x.y) || 0)), por: texto(x.por, 80), cliente: x.cliente === true, em: texto(x.em, 40), lida: x.lida === true } : null);
  const risco = (r) => { const l = lista(r).slice(0, MAX.pontos * 2).map((n) => Math.max(-50, Math.min(9999, Math.round(Number(n) || 0)))); return l.length >= 4 ? l.slice(0, l.length - (l.length % 2)) : null; };
  function normalizar(c) {
    if (!c || typeof c !== 'object' || !texto(c.id)) return null;
    const vistos = new Set();
    return {
      id: texto(c.id, 60), v: Math.max(0, Math.round(Number(c.v) || 0)), em: texto(c.em, 40), por: texto(c.por, 80), partilhado: c.partilhado === true,
      plano: { nome: texto(c.plano?.nome, 160), texto: String(c.plano?.texto || '').slice(0, 60000) },
      personas: linhasDe(c.personas, 6, 60),
      // Os códigos do plano que alguém apagou: não voltam a contar como esquecidos.
      tiradas: linhasDe(c.tiradas, 400, 8),
      // De que folha é uma letra do plano, quando foi uma pessoa a dizê-lo.
      folhasDe: Object.fromEntries(Object.entries(c.folhasDe || {}).filter(([k, v]) => /^[A-Z]$/.test(k) && folha(v)?.letra)),
      caixas: lista(c.caixas).map(caixa).filter((x) => x && !vistos.has(x.id) && vistos.add(x.id)).slice(0, MAX.caixas),
      notas: lista(c.notas).map(nota).filter(Boolean).slice(0, MAX.notas),
      riscos: lista(c.riscos).map(risco).filter(Boolean).slice(-MAX.riscos),
      sessoes: lista(c.sessoes).filter((s) => texto(s?.id)).slice(-40).map((s) => ({ id: texto(s.id, 60), em: texto(s.em, 40), ate: texto(s.ate, 40), com: texto(s.com, 200), por: texto(s.por, 80) })),
      escrever: c.escrever && ['a_fazer', 'pronto', 'parado'].includes(c.escrever.estado) ? { estado: c.escrever.estado, faltam: lista(c.escrever.faltam).filter(folha), agora: folha(c.escrever.agora) ? c.escrever.agora : '', erro: texto(c.escrever.erro), mexeu: texto(c.escrever.mexeu, 40), custoUsd: Math.max(0, Number(c.escrever.custoUsd) || 0), mal: lista(c.escrever.mal).map((x) => texto(x, 200)).slice(0, 20), so: c.escrever.so === 'plano' ? 'plano' : '', motor: texto(c.escrever.motor, 20) } : null,
      leitura: c.leitura?.em ? { em: texto(c.leitura.em, 40), v: Math.round(Number(c.leitura.v) || 0), resumo: texto(c.leitura.resumo, 1200), conversa: linhasDe(c.leitura.conversa, 6, 300) } : null,
    };
  }
  /** O código seguinte de uma folha. Um código nunca se volta a usar: está escrito em notas e em conversas. */
  function codigoNovo(c, f) {
    const { letra } = folha(f);
    const usados = [...c.caixas.map((x) => x.codigo), ...lista(c.notas).flatMap((n) => n.texto.match(/\b[A-Z]\d+\b/g) || [])].filter((x) => x.startsWith(letra)).map((x) => Number(x.slice(1)) || 0);
    return `${letra}${Math.max(0, ...usados) + 1}`;
  }

  // ---- o que conta como decidido -----------------------------------------------------------------
  const valor = (c) => (folha(c.folha).porCima && c.resposta ? c.resposta : c.folha === 'pagina' ? c.texto : c.titulo);
  const escolhas = (c) => [...c.escolha, ...(c.outro && c.folha !== 'marcos' ? [c.outro] : [])];
  function decidida(c) {
    const f = folha(c.folha);
    if (['perguntas'].includes(f.id)) return Boolean(c.resposta);
    if (['choques', 'abertas', 'guarda', 'qualidades'].includes(f.id)) return escolhas(c).length > 0 || Boolean(c.resposta);
    if (f.id === 'numeros') return escolhas(c).length > 0;
    // «Está certo» numa resposta por escrever não decide nada.
    if (f.id === 'pagina') return Boolean(c.marca && valor(c));
    return Boolean(c.marca);
  }
  const daFolha = (c, f) => c.caixas.filter((x) => x.folha === f);
  function contar(c, f) { const l = f ? daFolha(c, f) : c.caixas; return { total: l.length, feitas: l.filter(decidida).length }; }
  /** O que falta dizer numa caixa já marcada: é aqui que as regras que faltam aparecem. */
  function porDizer(c) {
    if (c.ese && c.marca === 'fica' && !c.resposta) return `E se ${semPergunta(c.ese)}? Ainda não tem resposta.`;
    if (c.folha === 'pagina' && c.marca && !valor(c)) return 'Falta escrever a resposta.';
    if (c.folha === 'falhas' && c.marca === 'fica' && !escolhas(c).length) return 'Fica nesta versão, e falta dizer o que se faz.';
    if (c.folha === 'medidas' && c.marca === 'fica' && !c.resposta) return 'Como se conta?';
    return '';
  }
  const semPergunta = (t) => texto(t).replace(/^e se\s+/i, '').replace(/[?.]+$/, '');
  const nomeMarca = (c) => (folha(c.folha).marcas || []).find(([k]) => k === c.marca)?.[1] || '';
  /** O que se decidiu, numa frase que se percebe sem ver a caixa. */
  function emFrase(c) {
    const e = escolhas(c).join(', ');
    switch (c.folha) {
      case 'pagina': return `${c.titulo}: ${valor(c)}`;
      case 'qualidades': return `${e || '?'}. ${c.titulo}`;
      case 'volta': return `${c.titulo}${c.texto ? `: ${c.texto}` : ''}${c.passa ? ` (${c.passa})` : ''}`;
      case 'percurso': return `${c.quem ? `${c.quem}: ` : ''}${c.titulo}`;
      case 'versao': return c.resposta || `${c.titulo}: ${c.texto}`;
      case 'numeros': return `${c.titulo}: ${e || 'por decidir'}${c.marca ? ` (${{ fixo: 'fixo', nos: 'mudamos nós, sem mexer no código', cada: 'cada um muda o seu' }[c.marca]})` : ''}`;
      case 'choques': return `${c.titulo} ${[e, c.resposta].filter(Boolean).join('. ') || 'por decidir'}`;
      case 'estados': return `${c.titulo}: ${Estados.paraLinhas(c.passos).split('\n').join('; ')}`;
      case 'casos': return `${c.quem ? `${c.quem}: ` : ''}${c.titulo}${c.feito ? `. Feito quando ${c.feito}` : ''}${c.ese ? `. E se ${semPergunta(c.ese)}? ${c.resposta || 'Por responder.'}` : c.resposta ? `. ${c.resposta}` : ''}`;
      case 'falhas': return `Se ${c.titulo.charAt(0).toLowerCase()}${c.titulo.slice(1)}: ${[e, c.resposta].filter(Boolean).join('. ') || 'por decidir'}`;
      case 'acessos': return `${c.titulo}: ${Object.entries(c.ve).map(([p, v]) => `${p} ${{ gere: 'gere', ve: 'vê', seu: 'vê só o seu', nao: 'não vê' }[v]}`).join(', ')}`;
      case 'guarda': return `${c.titulo}${c.quem ? ` (${c.quem})` : ''}: ${e || 'por decidir'}${c.texto ? `. ${c.texto}` : ''}`;
      case 'marcos': return `${c.titulo}: ${(c.escolha.length ? c.escolha : c.opcoes).join('; ')}${c.feito ? `. Pronto quando ${c.feito}` : ''}${c.outro ? `. ${c.outro} semanas` : ''}`;
      case 'medidas': return `${c.titulo}${c.texto ? `: ${c.texto}` : ''}${c.resposta ? `. Conta-se assim: ${c.resposta}` : ''}`;
      case 'ferramentas': return `${c.titulo}. Tem de: ${c.texto}. Não pode: ${c.contra}${c.resposta ? `. Candidatos: ${c.resposta}` : ''}`;
      case 'abertas': case 'perguntas': return `${c.titulo} ${[e, c.resposta].filter(Boolean).join('. ') || 'por decidir'}`;
      default: return valor(c);
    }
  }
  /** A última folha: não se escreve, sai das marcas. */
  function resumo(c) {
    const de = (f, m) => daFolha(c, f).filter((x) => m.includes(x.marca));
    return {
      nunca: de('regras', ['nunca']), pode: de('regras', ['pode']),
      fica: [...de('casos', ['fica']), ...de('depois', ['fica']), ...de('falhas', ['fica'])],
      versao: de('versao', ['fica', 'muda']), numeros: daFolha(c, 'numeros').filter(decidida), escolhido: [...daFolha(c, 'choques'), ...daFolha(c, 'abertas')].filter(decidida),
      fora: c.caixas.filter((x) => ['sai', 'depois'].includes(x.marca)),
      perguntar: [...daFolha(c, 'perguntas'), ...daFolha(c, 'abertas'), ...daFolha(c, 'choques')].filter((x) => !decidida(x)),
      procurar: de('ferramentas', ['procurar']), semResposta: c.caixas.filter(porDizer),
      demais: Math.max(0, de('regras', ['nunca']).length - 7),
    };
  }

  // ---- o que passa para o projecto ------------------------------------------------------------------
  const marcaDe = (v) => { let k = 5381; for (const x of JSON.stringify(v)) k = ((k * 33) ^ x.charCodeAt(0)) >>> 0; return k.toString(36); };
  const impressao = (l) => marcaDe([].concat(l).map((c) => [c.titulo, c.texto, c.quem, c.feito, c.ese, c.contra, c.opcoes, c.passos, c.ve, c.tipo, c.passa, c.marca, c.escolha, c.outro, c.resposta]));
  /**
   * Cada coisa que passa, de uma vez: quase sempre uma caixa; um percurso inteiro, e a tabela de quem vê o quê, passam
   * juntos. `estado`: novo, mudou (já lá está, com outro texto), tirar (já lá está, e saiu), ou igual.
   */
  function unidades(c) {
    const out = [];
    const junta = (f, caixas, chave, fora) => {
      const foi = caixas.find((x) => x.foi)?.foi || null;
      if (fora && !foi?.id) return;
      const marca = impressao(caixas);
      const estado = !foi ? 'novo' : foi.marca === marca ? 'igual' : fora ? 'tirar' : 'mudou';
      out.push({ chave, folha: f.id, vai: f.vai, caixas: caixas.map((x) => x.id), codigos: caixas.map((x) => x.codigo), frase: caixas.length > 1 ? (f.id === 'percurso' ? `${caixas[0].grupo || 'O percurso'}: ${conta(caixas.filter((x) => x.marca !== 'sai').length)}` : 'Quem vê o quê, em cada coisa') : emFrase(caixas[0]), estado, marca, foi });
    };
    const conta = (n) => (n === 1 ? '1 passo' : `${n} passos`);
    for (const f of COM_CAIXAS.filter((x) => x.vai)) {
      const l = daFolha(c, f.id);
      if (f.id === 'percurso') {
        for (const g of [...new Set(l.map((x) => x.grupo))]) { const deles = l.filter((x) => x.grupo === g); if (deles.every(decidida) && deles.length) junta(f, deles, `percurso:${g}`, deles.every((x) => x.marca === 'sai')); }
      } else if (f.id === 'acessos') { const certos = l.filter(decidida); if (certos.length) junta(f, certos, 'acessos', false); } else for (const x of l) if (decidida(x) || (f.id === 'abertas' && x.opcoes.length > 1) || f.id === 'perguntas') junta(f, [x], x.id, x.marca === 'sai');
    }
    return out;
  }
  const porPassar = (c) => unidades(c).filter((u) => u.estado !== 'igual');
  /** Das que faltam passar, as que alguém decidiu. As outras são perguntas que ficam registadas em aberto. */
  const decididasPorPassar = (c) => porPassar(c).filter((u) => u.caixas.some((id) => decidida(c.caixas.find((x) => x.id === id))));

  // ---- mexer nas coisas em vez de carregar em botões ---------------------------------------------------
  /** Para onde vai um cartão deslizado: à direita a primeira resposta, à esquerda sai, para baixo a do meio. */
  function gestos(f) {
    const m = folha(f).marcas || [];
    const [a, b] = m.filter(([k]) => k !== 'sai');
    return { direita: a || null, baixo: b || null, esquerda: m.find(([k]) => k === 'sai') || null };
  }
  /** O que uma pessoa confirma de uma vez nesta folha: o que já estava dito. Uma proposta espera sempre por um sim só dela. */
  function deUmaVez(c, f) {
    const { ver, marcas = [] } = folha(f);
    const l = daFolha(c, f).filter((x) => !decidida(x));
    if (f === 'numeros') return l.filter((x) => x.plano[0]).map((x) => ({ id: x.id, escolha: [x.plano[0]] }));
    if (f === 'pagina') return l.filter((x) => valor(x)).map((x) => ({ id: x.id, marca: 'certo' }));
    if (f === 'acessos') { const p = pessoasDe(c); return l.filter((x) => p.every((y) => x.ve[y])).map((x) => ({ id: x.id, marca: 'certo' })); }
    if (['volta', 'percurso', 'estados', 'marcos'].includes(ver)) return l.map((x) => ({ id: x.id, marca: marcas[0][0] }));
    if (['versao', 'casos', 'medidas', 'depois'].includes(f)) return l.filter((x) => ['plano', 'projecto'].includes(x.de)).map((x) => ({ id: x.id, marca: f === 'depois' ? 'depois' : 'fica' }));
    return [];
  }
  /** Quem entra na tabela de quem vê o quê: as pessoas que lá estão, e não quem só aparece num percurso. */
  function pessoasDe(c) {
    const p = [...new Set(daFolha(c, 'acessos').flatMap((x) => Object.keys(x.ve)))];
    return p.length ? p : c.personas;
  }
  /** Uma pergunta da primeira folha a que ainda ninguém respondeu: só essas é que a IA escreve. */
  const porEscrever = (x) => !x.texto && !x.resposta && !x.marca;
  const pessoasDoPercurso = (c) => [...new Set([...daFolha(c, 'percurso').map((x) => x.quem).filter(Boolean), ...c.personas])].slice(0, 8);
  /** Quem só vê uma coisa, e mais nenhuma: ou foi engano, ou alguém tem de dizer porquê. */
  function estranhas(l) {
    if (l.length < 3) return [];
    return [...new Set(l.flatMap((x) => Object.keys(x.ve)))].map((p) => ({ pessoa: p, em: l.filter((x) => ['ve', 'gere'].includes(x.ve[p])), nada: l.filter((x) => x.ve[p] === 'nao').length })).filter((x) => x.em.length === 1 && x.nada === l.length - 1).map((x) => ({ pessoa: x.pessoa, id: x.em[0].id }));
  }
  /**
   * Os valores por onde se arrasta um número. Quando são todos números com a mesma unidade («15 dias», «30 €»),
   * a escala é contínua e passa um pouco dos extremos; senão anda de resposta em resposta.
   */
  function escala(c) {
    const actual = escolhas(c)[0] || '';
    const vistos = [...new Set([...c.opcoes, ...c.plano, actual].filter(Boolean))];
    const m = vistos.map((v) => v.match(/^(\D*)(\d+)(\D*)$/));
    const n = m.map((x) => (x ? Number(x[2]) : NaN));
    if (vistos.length > 1 && m.every((x) => x && x[1] === m[0][1] && x[3] === m[0][3]) && n.every(Number.isSafeInteger)) {
      const [a, b] = [Math.min(...n), Math.max(...n)];
      const passo = [1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 5000, 10000].find((p) => (b - a) / p <= 60 && n.every((x) => (x - a) % p === 0)) || 1;
      const folga = Math.ceil((b - a) / 4 / passo) * passo;
      const min = a - folga < 0 ? a % passo : a - folga;
      return { numerica: true, min, max: b + folga, passo, para: (v) => `${m[0][1]}${v}${m[0][3]}`, de: (t) => Number(String(t).replace(/\D/g, '')) };
    }
    return { numerica: false, min: 0, max: Math.max(0, vistos.length - 1), passo: 1, para: (i) => vistos[i] || '', de: (t) => Math.max(0, vistos.indexOf(t)) };
  }

  // ---- o que a IA lê -----------------------------------------------------------------------------------
  /** Só o que manda, para ir com cada tarefa: o que nenhum outro sítio do projecto diz. */
  function paraTarefa(c) {
    const r = resumo(c);
    const de = (l) => l.map((x) => `${x.codigo}: ${emFrase(x)}`);
    const out = { soNestaVersao: de(r.versao), numerosQuePodemMudar: de(r.numeros), jaEscolhido: de(r.escolhido), naoSeFaz: r.fora.map((x) => `${x.codigo}: ${x.titulo}${x.marca === 'depois' ? ' (depois)' : ''}`).slice(0, 40), oQueMaisPesa: de(daFolha(c, 'qualidades').filter(decidida).sort((a, b) => Number(a.escolha[0]) - Number(b.escolha[0]))), correuBemSe: de(daFolha(c, 'medidas').filter((x) => x.marca === 'fica')) };
    return Object.fromEntries(Object.entries(out).filter(([, l]) => l.length));
  }
  /** O que cabe num pedido à IA. Um caderno cheio anda pelas 60 mil letras: cabe inteiro. */
  const CABE = 110000;
  /**
   * O caderno inteiro em texto, com códigos, marcas, notas e o que falta. `privadas`: as notas só da equipa também.
   * Se não couber, encurta-se primeiro o que ninguém decidiu, e o que mesmo assim ficar de fora vai em `fora`, pelos
   * códigos, e diz-se no próprio texto: quem lê um pedaço tem de saber que é um pedaço.
   */
  function leituraIA(c, { privadas = true, max = CABE } = {}) {
    const ns = (x) => c.notas.filter((n) => n.caixa === x && (privadas || !n.privada)).map((n) => `\n    ${TIPOS_NOTA.find(([k]) => k === n.tipo)[1]}${n.cliente ? ' do cliente' : ''}: ${n.texto.replace(/\n+/g, ' ')}`).join('');
    const uma = (x, curta) => `- ${x.codigo} [${decidida(x) ? nomeMarca(x) || 'decidido' : 'por decidir'}${x.de === 'proposta' ? ', era uma proposta' : ''}${x.cliente ? ', disse o cliente' : ''}] ${curta && !decidida(x) ? x.titulo : `${emFrase(x)}${!decidida(x) && x.folha === 'choques' ? ` O plano diz: ${x.texto}. E também: ${x.contra}.` : ''}${!decidida(x) && x.opcoes.length ? ` Opções: ${x.opcoes.join(' | ')}` : ''}`}${ns(x.id)}`;
    const soltas = c.notas.filter((n) => !c.caixas.some((x) => x.id === n.caixa) && (privadas || !n.privada));
    const fim = [soltas.length && `## Notas soltas\n${soltas.map((n) => `- ${n.cliente ? '(cliente) ' : ''}${n.folha !== 'livre' ? `Em «${folha(n.folha).nome}»: ` : ''}${n.texto.replace(/\n+/g, ' ')}`).join('\n')}`, c.riscos.length && 'Há também um desenho feito à mão na folha livre, que não se consegue ler em texto.'].filter(Boolean).join('\n\n');
    const tudo = (curta, sem = new Set()) => [...COM_CAIXAS.map((f) => { const l = daFolha(c, f.id).filter((x) => !sem.has(x.id)); return l.length ? `## ${f.nome}\n${l.map((x) => uma(x, curta)).join('\n')}` : ''; }), fim].filter(Boolean).join('\n\n');
    let t = tudo(false);
    if (t.length > max) t = tudo(true);
    const sem = new Set();
    // Do fim para o princípio, e só o que ninguém decidiu; o que está decidido sai em último lugar.
    const porSair = [...c.caixas.filter((x) => !decidida(x)).reverse(), ...c.caixas.filter(decidida).reverse()];
    while (t.length > max - 700 && porSair.length && (sem.size || t.length > max)) { let conta1 = 0; while (porSair.length && conta1 < t.length - max + 900) { const x = porSair.shift(); sem.add(x.id); conta1 += uma(x, true).length + 1; } t = tudo(true, sem); }
    const fora = c.caixas.filter((x) => sem.has(x.id)).map((x) => x.codigo);
    return { texto: `${t}${fora.length ? `\n\nATENÇÃO: ${fora.length} caixas não couberam aqui, e não as leu: ${fora.join(', ').slice(0, 500)}. Diga-o se fizer diferença para a resposta.` : ''}`, fora };
  }
  const paraIA = (c, o) => leituraIA(c, o).texto;
  /** O que o cliente pode ver: nada do que é só da equipa. */
  const paraCliente = (c) => ({ ...c, plano: { nome: c.plano.nome, texto: '' }, notas: c.notas.filter((n) => !n.privada), caixas: c.caixas.map(({ foi, porque, ...x }) => ({ ...x, foi: null, porque: '' })), escrever: null, leitura: null });

  return { FOLHAS, GRUPOS, COM_CAIXAS, CAMPOS, VE, TIPOS_NOTA, MAX, folha, nomeCampo, normalizar, caixa, codigoNovo, decidida, contar, daFolha, porDizer, semPergunta, nomeMarca, escolhas, valor, emFrase, resumo, impressao, unidades, porPassar, decididasPorPassar, gestos, deUmaVez, pessoasDe, porEscrever, pessoasDoPercurso, estranhas, escala, paraTarefa, paraIA, leituraIA, CABE, paraCliente, linhasDe };
}));
