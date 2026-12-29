/**
 * «Pronto para construir»: one list, in words anybody reads, for the pages and for the gate
 * that Claude meets before writing code (workspace-routes.js, buildGate).
 *
 * Five points are due before the first cycle. The rest waits, each with the moment it falls
 * due: a decision taken before it is needed ties every one after it. A point counts wherever it
 * was written: on the pages (project.nova) or in the repository (the twelve decisions of
 * public/artefact-line.js, which stay as they were and are only grouped here).
 *
 * Pure: reads a project, says what is missing and where to solve it.
 */
const ArtefactLine = require('../public/artefact-line');
const C4 = require('../public/nova/c4');
const Ideias = require('../public/nova/ideias');

const lista = (v) => (Array.isArray(v) ? v : []);
const APROVADO = new Set(['approved', 'planned', 'in_development', 'validated', 'delivered']);

/** The project's rules, wherever they were written: marked on the canvas, or as a requirement. */
function regrasDe(project, n) {
  const daqui = n.regras.map((r) => ({ id: r.id, texto: r.texto, quem: r.quem, de: r.de, por: r.por, sub: r.sub }));
  const doReq = lista(project?.requirements).filter((r) => n.rotulos[r.id]?.etiqueta === 'regra').map((r) => ({ id: r.id, texto: r.title, quem: n.rotulos[r.id].quem, de: 'Requisitos', requisito: true, sub: n.etiquetas[r.id] || '' }));
  const doRepo = lista(project?.workspace?.snapshot?.requirements).flatMap((s) => lista(s.requirements).map((r) => ({ chave: `${s.capability}/${r.id || r.title}`, r })))
    .filter((x) => n.rotulos[x.chave]?.etiqueta === 'regra').map((x) => ({ id: x.chave, texto: x.r.title, quem: n.rotulos[x.chave].quem, de: 'Requisitos', requisito: true, sub: '' }));
  return [...daqui, ...doReq, ...doRepo];
}

function pronto(project, n) {
  const snap = project?.workspace?.snapshot || null;
  const portas = ArtefactLine.readiness(snap);
  const ok = Object.fromEntries(portas.items.map((i) => [i.id, i.ok]));
  const c = n.canvas[''] || {};
  const tem = (v, ...ids) => ids.some((id) => String(v?.respostas?.[id]?.texto || '').trim());
  const ponto = (id) => Boolean(n.pontos[id]?.texto);
  const repo = Boolean(snap?.files?.length);

  // 1. Para quê, e como se sabe que resultou.
  const para = (v) => tem(v, 'valor', 'problema');
  const resultou = (v) => tem(v, 'sucesso');
  const p1 = ok.B1 || (para(c.emUso) && resultou(c.emUso));
  const noRepo1 = snap?.project?.purpose && snap.project.success?.length;
  const d1 = p1 ? (ok.B1 ? 'Está aprovado no repositório.' : 'Está no Canvas.')
    : para(c.rascunho) && resultou(c.rascunho) ? 'Está escrito. Falta pôr o Canvas em uso.'
      : noRepo1 ? 'Está escrito no repositório. Falta o seu sim.'
        : !para(c.emUso) && !para(c.rascunho) ? 'Falta dizer que problema resolve.' : 'Falta dizer como se sabe que resultou.';
  const ir1 = noRepo1 && !p1 && !(para(c.rascunho) && resultou(c.rascunho)) ? { ficheiro: 'yourlab/project.md' } : { pag: 'Canvas', pergunta: para(c.rascunho) || para(c.emUso) ? 'sucesso' : '' };

  // 2. Porque não uma ferramenta que já existe.
  const p2 = ok.B6 || ponto('comprar');

  // 3. Quem usa, e com que sistemas fala.
  const topo = n.blocos.filter((b) => !b.pai);
  const pessoas = topo.filter((b) => b.tipo === 'pessoa');
  const ligada = (b) => n.ligacoes.some((l) => l.de === b.id || l.para === b.id);
  const p3 = ok.B4 || (pessoas.length > 0 && pessoas.some(ligada));
  const d3 = p3 ? 'Está no Desenho, nível 1.' : pessoas.length ? 'Ligue a pessoa ao que ela usa.' : 'Falta desenhar quem usa, e os serviços de fora.';

  // 4. As partes, e quem não pode depender de quem.
  const apps = topo.filter((b) => !C4.DE_FORA.includes(b.tipo));
  const sem = apps.find((b) => !b.frase);
  const setas = C4.alertas(n);
  const comRegra = n.blocos.some((b) => b.papel === 'regra');
  const p4 = (ok.B5 && ok.B8) || (apps.length > 0 && !sem && comRegra && !setas.length && n.desenhos.some((d) => !d.pai));
  const d4 = p4 ? 'O desenho está aprovado.' : !apps.length ? 'Falta desenhar as partes, no nível 2.' : sem ? `Falta dizer, numa frase, o que faz «${sem.nome}».`
    : !comRegra ? 'Falta dizer que bloco guarda as regras do negócio.' : setas.length ? 'Há uma regra a depender de uma ferramenta.' : 'Falta o seu sim: guarde o desenho como versão.';

  // 5. As regras e os requisitos do primeiro ciclo.
  const regras = regrasDe(project, n);
  const daqui = lista(project?.requirements).filter((r) => r.type !== 'test_case' && r.source !== 'openspec');
  const specs = ArtefactLine.buildLine(snap).steps.find((s) => s.key === 'requisitos')?.files || [];
  const reqOk = daqui.some((r) => APROVADO.has(r.status)) || specs.some((f) => f.state === 'approved' || f.state === 'review');
  const p5 = ok.B12 || (reqOk && regras.length > 0);
  const d5 = p5 ? 'Estão aprovados.' : !regras.length ? 'Falta marcar a primeira regra do negócio.' : daqui.length || specs.length ? 'Falta aprovar pelo menos um requisito.' : 'Falta escrever o primeiro requisito.';

  const agora = [
    { id: 'P1', nome: 'Porque existe, e como se sabe que resultou', ok: p1, desc: d1, botao: ir1.ficheiro ? 'Abrir o ficheiro' : 'Ir ao Canvas', ir: ir1, portas: ['B1'] },
    { id: 'P2', nome: 'Porque não usar uma ferramenta que já existe', ok: p2, desc: p2 ? (n.pontos.comprar?.texto || 'Está decidido no repositório.') : 'Falta dizer o que já procurou, e porque não serve.', botao: 'Responder', ir: { ponto: 'comprar' }, portas: ['B6'] },
    { id: 'P3', nome: 'Quem usa, e com que sistemas fala', ok: p3, desc: d3, botao: 'Ir ao Desenho', ir: { pag: 'Desenho', lente: 'volta' }, portas: ['B4'] },
    { id: 'P4', nome: 'As partes, e quem não pode depender de quem', ok: p4, desc: d4, botao: 'Ir ao Desenho', ir: { pag: 'Desenho', lente: 'apps' }, portas: ['B5', 'B8'] },
    { id: 'P5', nome: 'As regras e os requisitos do primeiro ciclo', ok: p5, desc: d5, botao: regras.length ? 'Ir aos Requisitos' : 'Ir às regras', ir: regras.length ? { pag: 'Requisitos' } : { pag: 'Canvas', quadro: 'regras' }, portas: ['B12'] },
  ].map((x) => ({ ...x, ok: Boolean(x.ok) }));

  const externos = topo.filter((b) => b.tipo === 'externo');
  const espera = [
    { id: 'E1', nome: 'Quem entra, e quem vê o quê', sinal: 'Antes da primeira pessoa real', ok: ok.B10 || ponto('seguranca'), desc: n.pontos.seguranca?.texto || (ok.B10 ? 'Está decidido no repositório.' : 'Quem entra, o que cada um vê, e onde ficam as chaves.'), ir: { ponto: 'seguranca' }, pessoas: true, portas: ['B10'] },
    { id: 'E2', nome: 'Que dados de pessoas se guardam, e por quanto tempo', sinal: 'Antes da primeira pessoa real', ok: ok.B7 || ponto('dados') || n.entidades.some((e) => e.estado === 'aprovada'), desc: n.pontos.dados?.texto || (ok.B7 ? 'Está decidido no repositório.' : n.entidades.length ? 'Estão escritos em Desenho, Dados. Falta aprová-los.' : 'O que se guarda, por quanto tempo e quem vê.'), ir: n.entidades.length ? { pag: 'Desenho', tab: 'Dados' } : { ponto: 'dados' }, pessoas: true, portas: ['B7'] },
    { id: 'E3', nome: 'Onde corre, e como se volta atrás', sinal: 'Antes da primeira publicação', ok: ok.B11 || Boolean(n.alojamento.sitio), desc: n.alojamento.sitio || (ok.B11 ? 'Está decidido no repositório.' : 'Que servidor, quanto custa, e as cópias de segurança.'), ir: { alojamento: true }, portas: ['B11'] },
    { id: 'E4', nome: 'Cada serviço de fora', sinal: 'Quando um ciclo precisar dele', ok: ok.B9 || (externos.length === 0 && !repo), desc: externos.length ? `Hoje: ${externos.map((b) => b.nome).join(', ')}.` : 'Ainda não há nenhum no desenho.', ir: { pag: 'Decisões' }, portas: ['B9'] },
    { id: 'E5', nome: 'As três qualidades que mais pesam, e os limites', sinal: 'Antes da primeira escolha técnica cara', ok: (ok.B2 && ok.B3) || ponto('limites'), desc: n.pontos.limites?.texto || 'O que não pode falhar, quanto se pode gastar e até quando.', ir: { ponto: 'limites' }, portas: ['B2', 'B3'] },
  ].map((x) => ({ ...x, ok: Boolean(x.ok) }));

  const faltam = agora.filter((x) => !x.ok);
  return { agora, espera, feitas: agora.length - faltam.length, pronto: !faltam.length, regras: regras.length };
}

/** What still has to be decided before real people use it. Empty when nothing is missing. */
const faltaParaPessoas = (project, n) => pronto(project, n).espera.filter((x) => x.pessoas && !x.ok);

module.exports = { pronto, regrasDe, faltaParaPessoas, APROVADO, Ideias };
