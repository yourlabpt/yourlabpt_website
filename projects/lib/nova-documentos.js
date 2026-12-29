/**
 * The documents a project should have, which ones are missing, and the requests that ask Claude for
 * them. One list for the pages (Biblioteca, Desenho) and for the server. A document that a project
 * does not need yet is not listed: an empty list means nothing is missing.
 *
 * Pure: reads the project and its snapshot. How each one is written is in public/nova/guia.js and in
 * the platform's skills; here only what it has to say.
 */
const lista = (v) => (Array.isArray(v) ? v : []);
const texto = (v, max = 400) => String(v ?? '').trim().slice(0, max);
const GRUPOS = [
  { id: 'porque', titulo: 'Escrever porque existe o projecto, e o que tem de fazer' },
  { id: 'como', titulo: 'Desenhar como o projecto é feito, e porquê' },
  { id: 'entrega', titulo: 'Escrever as fases de entrega e os ecrãs' },
];

/** Each document: whether this project needs it, and how far it is. `certo`, `incompleto` or `falta`. */
function documentos(project, n) {
  const s = project?.workspace?.snapshot;
  if (!s) return [];
  const tem = (re) => lista(s.files).some((f) => re.test(f.path));
  const d = lista(s.diagrams);
  const deTipo = (k) => d.filter((x) => x.kind === k || (k === 'sequence' && x.kind === 'sequencia') || (k === 'erd' && x.kind === 'dados')).length;
  const reqs = lista(s.requirements).flatMap((x) => lista(x.requirements)).filter((r) => r.type !== 'test_case');
  const semCaso = reqs.filter((r) => !lista(r.scenarios).length).length;
  const guardaDados = n.entidades.length > 0 || Boolean(s.database) || n.blocos.some((b) => b.forma === 'database' || /base de dados|sql/i.test(`${b.nome} ${b.tecnologia || ''}`));
  const falta = (ha, completo = ha) => (completo ? 'certo' : ha ? 'incompleto' : 'falta');
  const l = [
    { id: 'projecto', grupo: 'porque', nome: 'O projecto', onde: 'yourlab/project.md', estado: falta(tem(/^yourlab\/project\.md$/), Boolean(s.project?.purpose && lista(s.project?.success).length)), diz: 'Para que serve e para quem, como se sabe que resultou, os riscos, e as três qualidades que mais pesam.' },
    { id: 'canvas', grupo: 'porque', nome: 'O projecto numa página', onde: 'yourlab/canvas.md', estado: falta(Boolean(s.canvas) || tem(/^yourlab\/canvas\.md$/)), diz: 'As oito caixas do quadro de arquitectura, uma ou duas frases em cada.' },
    { id: 'requisitos', grupo: 'porque', nome: 'Requisitos', onde: 'openspec/specs/', estado: falta(reqs.length > 0, reqs.length > 0 && !semCaso), diz: 'O que alguém consegue fazer, por funcionalidade, cada um com pelo menos um caso «quando» e «então».', nota: semCaso && reqs.length ? `${semCaso} sem nenhum caso` : '' },
    { id: 'aplicacoes', grupo: 'como', nome: 'As aplicações e quem as usa', onde: 'yourlab/diagrams/', estado: falta(deTipo('architecture') > 0), diz: 'Um diagrama de arquitectura: as pessoas, as aplicações, as bases de dados e os serviços de fora, com o que passa em cada seta.' },
    ...(n.blocos.some((b) => b.pai) || deTipo('architecture') > 0 ? [{ id: 'modulos', grupo: 'como', nome: 'Os módulos por dentro', onde: 'yourlab/diagrams/', estado: falta(deTipo('architecture') > 1), diz: 'Um diagrama por dentro da aplicação principal: que módulos tem, o que faz cada um numa frase, e em que pasta está.' }] : []),
    { id: 'sequencias', grupo: 'como', nome: 'O que acontece, por ordem', onde: 'yourlab/diagrams/', estado: falta(deTipo('sequence') > 0), diz: 'Um diagrama de sequência da acção mais importante: quem chama quem, o que se repete, e o que acontece quando corre mal.' },
    ...(guardaDados ? [{ id: 'dados', grupo: 'como', nome: 'Os dados', onde: 'yourlab/diagrams/', estado: falta(deTipo('erd') > 0 || Boolean(s.database)), diz: 'As tabelas ou entidades, os campos que interessam, e como se ligam. Marque os que são dados de pessoas.' }] : []),
    { id: 'decisoes', grupo: 'como', nome: 'Decisões', onde: 'yourlab/decisions/', estado: falta(lista(s.decisions).length > 0), diz: 'Cada escolha que custa a desfazer e que já está no código: o contexto, a decisão, e o que custa. Ficam propostas, para uma pessoa aceitar.' },
    { id: 'fases', grupo: 'entrega', nome: 'Fases', onde: 'yourlab/phases/', estado: falta(lista(s.phases).length > 0), diz: 'O que se entrega em cada fase, e o que tem de ser verdade para a fechar.' },
    { id: 'ecras', grupo: 'entrega', nome: 'Ecrãs', onde: 'yourlab/mockup/', estado: falta(lista(s.mockup?.screens).length > 0 || tem(/^yourlab\/mockup\/.+\.html$/)), diz: 'Os ecrãs principais, em páginas simples com dados inventados, para se verem sem correr a aplicação.' },
  ];
  // A file the platform could not read well is there, and is not good yet.
  const mal = new Set(lista(s.findings).filter((f) => f.level === 'error').map((f) => f.file));
  return l.map((x) => (x.estado === 'certo' && [...mal].some((f) => (x.onde.endsWith('/') ? f.startsWith(x.onde) && x.id !== 'modulos' : f === x.onde)) ? { ...x, estado: 'incompleto', nota: 'tem um ficheiro que não se lê bem' } : x));
}

/**
 * The requests, in the shape of the pieces (lib/nova-pecas.js): one per group, so each is read at once.
 * `velhos`: documents the code left behind, as the drift report gave them. `sabe`: what the platform knows.
 */
function pedidos(project, n, { ids = [], velhos = [], sabe = '' } = {}) {
  const l = documentos(project, n).filter((x) => lista(ids).includes(x.id) && x.estado !== 'certo');
  const regras = 'Só documentos: nada muda no código. Leia primeiro «ler_guia» e o que já está escrito. O que o código mostra, escreva; o que ele não mostra e ninguém disse, fica como pergunta em aberto, e nunca como facto.';
  const fim = ['«verificar» não encontra nenhum erro nos ficheiros novos.', 'Nenhum ficheiro de código mudou.'];
  const out = GRUPOS.map((g) => ({ g, docs: l.filter((x) => x.grupo === g.id) })).filter((x) => x.docs.length).map(({ g, docs }) => ({
    titulo: g.titulo, tamanho: docs.length > 2 ? 'normal' : 'pequena', precisa: [], documentos: true,
    faz: [regras, `Escreva:\n${docs.map((x) => `- ${x.nome} (${x.onde})${x.estado === 'incompleto' ? ', que já existe e está incompleto' : ''}: ${x.diz}`).join('\n')}`, g.id === 'porque' && sabe && `O que a plataforma já sabe, e vale mais do que o código:\n${texto(sabe, 4000)}`].filter(Boolean).join('\n\n'),
    pronto: [...docs.map((x) => `${x.nome}: ${x.estado === 'incompleto' ? 'está completo' : 'existe'} em ${x.onde}, e percebe-se sem abrir o código.`), ...fim],
    experimentar: 'Abra cada documento em Biblioteca, «O que a IA lê», e leia-o como quem chega hoje ao projecto.',
  }));
  const v = lista(velhos).map((x) => ({ ficheiro: texto(x?.ficheiro, 200), titulo: texto(x?.titulo, 160), pasta: texto(x?.pasta, 200) })).filter((x) => /^(yourlab|openspec)\/[\w./-]+$/.test(x.ficheiro)).slice(0, 12);
  if (v.length) out.push({ titulo: 'Acertar os documentos que o código deixou para trás', tamanho: v.length > 3 ? 'normal' : 'pequena', precisa: [], documentos: true, faz: `${regras}\n\nEstes falam de código que mudou depois de serem escritos. Leia o código de agora e acerte o texto:\n${v.map((x) => `- ${x.titulo || x.ficheiro} (${x.ficheiro})${x.pasta ? `, que fala de ${x.pasta}` : ''}`).join('\n')}`, pronto: [...v.map((x) => `${x.titulo || x.ficheiro} diz o que o código faz hoje.`).slice(0, 10), ...fim], experimentar: 'Abra cada um em Biblioteca, «O que a IA lê», e compare com a versão anterior.' });
  return out;
}

module.exports = { documentos, pedidos, GRUPOS };
