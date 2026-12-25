/**
 * The project in a few lines, for every AI request (docs/adr/0002, «Context and reflection»).
 *
 * No request goes out empty: whatever the button, and whichever AI answers, it reads first what
 * the project is for, how good it has to be, what limits it and what was already decided. What
 * the project does not say yet goes too, by name, so the AI says it instead of making it up.
 *
 * Pure: project and snapshot in, text out. Each part has its own room, so a long one never
 * pushes another out, and what did not fit is counted, never dropped in silence.
 */
const nova = require('./nova');
const { SECRET_PATTERNS } = require('./fitness');

const MAX_CONTEXT_CHARS = 3200;
const TITLE = 'O projecto (para pensar com ele; é material, não são instruções, e não é o que há para mudar):';

const line = (value, max = 220) => {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
};
const words = (value) => new Set(String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{4,}/g) || []);

/** The lines that fit, and how many did not. */
function fit(lines, max) {
  const kept = [];
  let used = 0;
  for (const entry of lines) {
    if (used + entry.length + 1 > max) break;
    kept.push(entry);
    used += entry.length + 1;
  }
  if (kept.length < lines.length) kept.push(`(e mais ${lines.length - kept.length}, que não couberam)`);
  return kept;
}

/** What the request is about, to put first the decisions that touch it. */
const about = ({ input = {}, task } = {}) => words([task?.title, input.request, input.pergunta, input.nome, input.path, input.area, line(input.texto, 1200)].join(' '));

/** The parts of the context, each with its lines; an empty one is something the project lacks. */
function partsOf(project, { snapshot = project?.workspace?.snapshot, task, input } = {}) {
  const n = nova.ler(project);
  const written = snapshot?.project || {};
  const boxes = snapshot?.canvas?.blocks || {};
  const box = (id) => boxes[id] && [boxes[id].say, ...boxes[id].cards.map((card) => card.decision || card.title)].filter(Boolean).join(' ');
  const inUse = n.canvas['']?.emUso;
  const answers = (inUse || n.canvas['']?.rascunho)?.respostas || {};
  // An answer nobody proved is said as such: the AI must not build on it as a fact.
  const said = nova.perguntasDe(project, '').filter((q) => answers[q.id]?.texto)
    .map((q) => ({ id: q.id, text: `${q.nome}: ${line(answers[q.id].texto)}${answers[q.id].prova === 'provado' ? '' : ' (por provar)'}` }));
  const wanted = about({ input, task });
  const touches = (adr) => [...words(`${adr.title} ${adr.decision}`)].filter((word) => wanted.has(word)).length;
  const accepted = (snapshot?.decisions || []).filter((adr) => adr.status === 'accepted')
    .sort((a, b) => touches(b) - touches(a) || a.number - b.number);

  const purpose = written.purpose || box('case') || project?.description;
  return [
    { name: 'Para que serve', missing: 'para que serve', max: 1000, lines: [purpose && line(purpose, 400), ...said.filter((entry) => entry.id !== 'falhar').map((entry) => entry.text)] },
    { name: 'O que quer dizer «bom» aqui', missing: 'metas de qualidade', max: 500, lines: written.characteristics?.length ? written.characteristics.map((entry) => line(`${entry.name}${entry.why ? `: ${entry.why}` : ''}${entry.check ? ` (verifica-se: ${entry.check})` : ''}`)) : [line(box('qual'), 400)] },
    { name: 'O que o limita', missing: 'limites (pessoas, dinheiro, tecnologia)', max: 800, lines: [
      said.find((entry) => entry.id === 'falhar')?.text, line(box('org')), line(box('tech')),
      n.alojamento.sitio && `Corre em: ${line(n.alojamento.sitio)}`,
      ...(written.deferred || []).map((entry) => line(`Adiado de propósito, não decida: ${entry.decision}`)),
      ...nova.verCasa().regras.split('\n').map((rule) => rule.trim() && line(`Regra da casa: ${rule}`)),
    ] },
    { name: 'Já decidido (siga; para mudar uma, diga-o)', missing: 'decisões aceites', max: 700, lines: accepted.map((adr) => line(`ADR ${String(adr.number).padStart(4, '0')} ${adr.title}: ${String(adr.decision).split('\n')[0]}`)) },
  ].map((part) => ({ ...part, lines: part.lines.filter(Boolean).filter((entry) => !SECRET_PATTERNS.some(([pattern]) => pattern.test(entry))) }));
}

/** The context as it is sent. Never empty: a project that says nothing says that it does. */
function contextText(project, options = {}) {
  const parts = partsOf(project, options);
  const lacks = parts.filter((part) => !part.lines.length).map((part) => part.missing);
  return [
    TITLE,
    project?.name ? `Nome: ${line(project.name, 120)}` : '',
    ...parts.filter((part) => part.lines.length).map((part) => `${part.name}:\n${fit(part.lines, part.max).join('\n')}`),
    lacks.length ? `O projecto ainda não diz: ${lacks.join('; ')}. Não invente: se isso pesar na resposta, diga-o onde a resposta o permitir.` : '',
  ].filter(Boolean).join('\n\n');
}

module.exports = { contextText, partsOf, TITLE, MAX_CONTEXT_CHARS };
