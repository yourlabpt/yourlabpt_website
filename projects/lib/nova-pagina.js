/**
 * «Trabalhar com a IA nesta página»: what the AI reads on each page, and what it may propose to
 * change there. The list of targets comes from the project, never from the AI: an answer that names
 * anything else is thrown away, and the text of «Agora» is the one that is stored. Pure.
 */
const nova = require('./nova');
const comercial = require('./nova-comercial');
const SQ = require('../public/nova/sequencia');
const Caderno = require('../public/nova/caderno');
const Estados = require('../public/nova/estados');

const G = require('../public/nova/canvas-guia');

const lista = (v) => (Array.isArray(v) ? v : []);
const corta = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
const NOVA_REGRA = { id: 'regra:nova', nome: 'Uma regra nova do negócio', agora: '' };
const NOVA_PERGUNTA = { id: 'pergunta:nova', nome: 'Uma pergunta por fazer a alguém', agora: '' };

/** Each page: what it is for the AI, and the blocks of text and targets it takes. */
const PAGINAS = {
  Hoje: { le: ['canvas', 'regras', 'espera', 'ciclo'], alvos: ['pergunta'] },
  Caderno: { le: ['caderno', 'regras'], alvos: ['regras', 'pergunta'] },
  Canvas: { le: ['canvas', 'leituras', 'concorrentes', 'regras', 'perguntas'], alvos: ['canvas', 'regras', 'pergunta'] },
  Requisitos: { le: ['canvas', 'regras', 'requisitos', 'jornadas', 'sequencias'], alvos: ['requisitos', 'regras', 'pergunta'] },
  'Ecrãs': { le: ['requisitos', 'jornadas', 'ecras'], alvos: ['ecras', 'pergunta'] },
  'Código': { le: ['codigo', 'regras', 'requisitos'], alvos: ['pergunta'] },
  // The engineer draws: here the AI compares, asks and explains, and has nothing to write in.
  Desenho: { le: ['desenho', 'estados', 'sequencias', 'regras', 'requisitos'], alvos: [] },
  'Decisões': { le: ['regras', 'decisoes', 'canvas', 'concorrentes'], alvos: ['pergunta'] },
  Plano: { le: ['ciclo', 'fases', 'espera', 'requisitos'], alvos: ['ciclo'] },
  Trabalho: { le: ['espera', 'ciclo', 'regras'], alvos: ['pergunta'] },
  Publicar: { le: ['versoes', 'espera', 'ciclo'], alvos: ['versoes'] },
  Observar: { le: ['problemas', 'requisitos', 'versoes'], alvos: ['problema', 'regras'] },
  Biblioteca: { le: ['documentos', 'regras'], alvos: ['pergunta'] },
  'Definições': { le: ['casa', 'regras'], alvos: ['casa'] },
};
const NOME_LIDO = { codigo: 'o plano do código', caderno: 'o caderno de decisões, com as respostas e as notas', estados: 'os estados por que cada coisa passa', canvas: 'o canvas', leituras: 'o que a leitura de cada aspecto diz que falta', concorrentes: 'o que se provou dos concorrentes', regras: 'as regras do negócio', espera: 'as tarefas por acabar', ciclo: 'a meta da semana', fases: 'as fases, e o que a proposta aceite prometeu', perguntas: 'as perguntas em aberto', requisitos: 'os requisitos', jornadas: 'as jornadas', sequencias: 'as sequências, quem fala com quem por ordem', ecras: 'os ecrãs e os comentários', desenho: 'o desenho', decisoes: 'as decisões', versoes: 'as versões publicadas', problemas: 'os problemas e as lições', documentos: 'os títulos dos documentos', casa: 'as regras da casa' };

/** What fits in one request of a page. The caderno has its own limit (public/nova/caderno.js), and the rules go after it. */
const CABE = Caderno.CABE + 12000;
function pagina(project, qual, sub = '') {
  const p = PAGINAS[qual];
  if (!p) throw new Error('Esta página não tem esta ajuda.');
  const n = nova.ler(project);
  const aqui = (x) => !sub || !x.sub || x.sub === sub;
  const c = n.canvas[sub] || {};
  const respostas = (c.rascunho || c.emUso)?.respostas || {};
  const ha = new Set(nova.perguntasDe(project, sub).map((q) => q.id));
  const perguntas = [...nova.perguntasDe(project, sub), ...(sub ? [] : nova.perguntasDoModelo().filter((q) => !ha.has(q.id)))];
  const regras = n.regras.filter(aqui);
  const reqs = lista(project.requirements).filter((r) => r.type !== 'test_case' && (!sub || n.etiquetas[r.id] === sub));
  const doRepo = lista(project.workspace?.snapshot?.requirements).flatMap((s) => lista(s.requirements).map((r) => `${r.title}${n.existem?.[`${s.capability}/${r.id || r.title}`] ? ' (já existe no código)' : ''}`));
  const tarefas = lista(project.workItems).filter((t) => !['completed', 'cancelled'].includes(t.status) && (!sub || n.etiquetas[t.id] === sub));
  const ciclo = n.ciclos.find((x) => x.estado === 'em_curso');
  const casa = nova.verCasa().regras;
  const linhas = (l, fn, max = 60) => l.slice(0, max).map((x) => `- ${fn(x)}`).join('\n');
  const lido = qual === 'Caderno' && n.cadernos[sub] ? Caderno.leituraIA(n.cadernos[sub]) : { texto: '', fora: [] };
  const textos = {
    canvas: () => perguntas.filter((q) => respostas[q.id]?.texto).map((q) => `- ${q.pergunta} ${respostas[q.id].texto} (${{ provado: 'provado', caiu: 'caiu', perguntar: 'por perguntar' }[respostas[q.id].prova] || 'ainda é palpite'})`).join('\n'),
    leituras: () => (sub ? '' : G.ASPECTOS.filter((a) => n.leituras[a.id]).map((a) => { const l = n.leituras[a.id]; return `- ${G.nome(a.id)} (sabe-se ${G.nota({ ...l, id: a.id }).valor} de 100): ${l.sentido} Por responder: ${Object.values(l.pontos).map((x) => x.falta).filter(Boolean).join(' ') || 'nada'}`; }).join('\n').slice(0, 6000)),
    concorrentes: () => (sub ? '' : [...n.concorrentes.map((c) => `- ${c.nome}${c.faz ? `, ${c.faz}` : ''}: ${G.ASPECTOS.flatMap((a) => Object.entries(c.aspectos[a.id]?.degraus || {}).map(([k, d]) => `${G.degrau(a.id, k).nome}: ${d.estado === 'tem' ? 'sim' : 'não'}, «${d.prova}»`)).join('; ') || 'nada provado ainda'}`), ...(n.concorrentes.length ? [`- Eles têm, e nós não: ${G.aFrente(n.nos, n.concorrentes).filter((x) => x.certo).map((x) => `${x.nome} (${x.quem.map((c) => c.nome).join(', ')})`).join('; ') || 'nada marcado'}`] : [])].join('\n').slice(0, 6000)),
    regras: () => linhas(nova.regrasDe(project).filter(aqui), (r) => r.texto),
    espera: () => linhas(tarefas, (t) => `${corta(t.title, 160)} (${{ waiting_review: 'para rever', waiting_input: 'espera uma resposta', failed: 'parou', blocked: 'parou', in_progress: 'em curso' }[t.status] || 'por começar'})`, 40),
    // As mesmas fases da proposta ao cliente. Sem valores: a IA não precisa deles.
    fases: () => { const l = comercial.fasesDe(project); return [linhas(l, (f) => corta(`${f.numero}. ${f.nome} (${{ por_comecar: 'por começar', em_curso: 'em curso', fechada: 'fechada' }[f.estado]}). ${f.objectivo} Entrega: ${f.entregas.join('; ') || 'por dizer'}. Fecha quando: ${f.criterios.join('; ') || 'por dizer'}.`, 700), 20), linhas(comercial.diferencas(n.comercial, l), (d) => `Já não diz o mesmo que a proposta aceite, em ${d.fase}: aceite «${corta(d.proposta, 200)}», plano «${corta(d.plano, 200)}».`, 10)].filter(Boolean).join('\n'); },
    ciclo: () => (ciclo ? `- Meta: ${ciclo.meta}${ciclo.ate ? `, até ${ciclo.ate}` : ''}` : ''),
    perguntas: () => linhas(lista(project.clarificationQuestions).filter((q) => !q.answer), (q) => corta(q.question, 240), 30),
    requisitos: () => linhas([...reqs.map((r) => r.title), ...doRepo], (t) => corta(t, 200), 80),
    jornadas: () => linhas(n.jornadas.filter(aqui), (j) => `${j.titulo}: ${j.passos.join('; ')}`.slice(0, 600), 10),
    codigo: () => { const c = require('./nova-codigo'); return c.emTexto(project, sub); },
    caderno: () => (n.cadernos[sub] ? lido.texto : ''),
    estados: () => n.estados.filter(aqui).map((e) => `${e.nome}:\n${Estados.paraLinhas(e.passos)}`).join('\n\n').slice(0, 4000),
    sequencias: () => n.sequencias.filter(aqui).slice(0, 8).map((s) => `${s.titulo}${s.comeca ? ` (começa quando ${s.comeca})` : ''}:\n${SQ.palavras(s.desenho)}`.slice(0, 2400)).join('\n\n'),
    ecras: () => linhas(Object.values(n.ecras).flatMap((e) => e.notas.filter((x) => !x.tratada)), (x) => `${x.parte ? `${x.parte}: ` : ''}${x.texto}`, 30),
    desenho: () => nova.paraCriticar(project, n.blocos.find((b) => sub && b.sub === sub)?.id || ''),
    decisoes: () => [...n.abertas.filter(aqui).map((d) => `- Em aberto: ${d.titulo} Opções: ${d.opcoes.map((o) => o.nome).join(', ')}`), ...n.adiadas.filter(aqui).map((d) => `- Adiada: ${d.titulo} até ${d.sinal}`), ...lista(project.workspace?.snapshot?.decisions).slice(0, 20).map((d) => `- ${d.status === 'accepted' ? 'Aceite' : 'Escrita'}: ${corta(d.title, 160)}. ${corta(d.decision, 240)}`)].join('\n'),
    versoes: () => linhas(n.publicacoes, (v) => `${v.versao}, ${v.ambiente === 'teste' ? 'em teste' : 'no ar'}: ${corta(v.notas, 200)}`, 8),
    problemas: () => [linhas(n.problemas.filter(aqui), (x) => `${x.titulo}${x.licao ? ` Lição: ${x.licao}` : ' (aberto)'}`, 20), linhas(n.licoes.filter(aqui), (x) => `Aprendido: ${x.texto}`, 20)].filter(Boolean).join('\n'),
    documentos: () => linhas(lista(project.documents), (d) => corta(d.title || d.originalName, 160), 30),
    casa: () => linhas(casa.split('\n').filter((x) => x.trim()), (x) => x.replace(/^[-*]\s*/, ''), 40),
  };
  const alvosDe = {
    canvas: () => perguntas.map((q) => ({ id: `canvas:${q.id}`, nome: `Canvas, ${q.nome}: ${q.pergunta}`, agora: respostas[q.id]?.texto || '' })),
    regras: () => [...regras.map((r) => ({ id: `regra:${r.id}`, nome: 'Uma regra do negócio', agora: r.texto })), NOVA_REGRA],
    requisitos: () => [...reqs.filter((r) => r.source !== 'openspec').slice(0, 60).map((r) => ({ id: `requisito:${r.id}`, nome: 'O título de um requisito', agora: r.title })), { id: 'requisito:novo', nome: 'Um requisito novo, numa frase que começa por um verbo', agora: '' }],
    ciclo: () => [{ id: 'ciclo:meta', nome: ciclo ? 'A meta da semana' : 'A meta de uma semana nova', agora: ciclo?.meta || '' }],
    versoes: () => n.publicacoes.slice(0, 4).map((v) => ({ id: `versao:${v.id}`, nome: `O que mudou na versão ${v.versao}, para quem usa`, agora: v.notas })),
    problema: () => [{ id: 'problema:novo', nome: 'Um problema por registar', agora: '' }],
    ecras: () => lista(project.mockupSessions).filter((m) => m.status !== 'discarded').slice(0, 20).map((m) => ({ id: `ecra:${m.id}`, nome: `Um comentário no ecrã «${corta(m.title || m.promptText, 80)}», para a próxima versão`, agora: '' })),
    pergunta: () => [NOVA_PERGUNTA],
    casa: () => [{ id: 'casa:regra', nome: 'Uma regra da casa, para todos os projectos', agora: '' }],
  };
  // Whole, or it says what stayed out: an answer about half of a page is a wrong answer.
  const partes = p.le.map((k) => [NOME_LIDO[k], textos[k]()]).filter(([, t]) => t);
  const fora = lido.fora.length ? [`${lido.fora.length} caixas do caderno (${lido.fora.slice(0, 12).join(', ')}${lido.fora.length > 12 ? '…' : ''})`] : [];
  let sobra = CABE;
  const texto = partes.map(([nome, t]) => {
    const cabe = t.slice(0, Math.max(0, sobra));
    sobra -= cabe.length + nome.length + 4;
    if (cabe.length < t.length) fora.push(cabe ? `o fim de: ${nome}` : nome);
    return cabe ? `${nome.charAt(0).toUpperCase()}${nome.slice(1)}:\n${cabe}` : '';
  }).filter(Boolean).join('\n\n');
  return {
    pagina: qual,
    le: p.le.map((k) => NOME_LIDO[k]),
    texto,
    fora,
    codigos: qual === 'Caderno' ? lista(n.cadernos[sub]?.caixas).map((x) => x.codigo) : [],
    alvos: p.alvos.flatMap((k) => alvosDe[k]()),
  };
}
module.exports = { pagina, PAGINAS };
