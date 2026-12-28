/**
 * What keeps a Change from being merged, and the way out of each thing. Nothing here may be a
 * dead end: every block says who can move it — the AI (`ia`), the person, here (`pessoa`), the
 * settings (`definicoes`), trying again (`tentar`), closing the task (`fechar`) or time (`esperar`).
 *
 * Pure: facts in, blocks out. The route (…/change) reads the facts, the page draws the buttons.
 */
const curto = (v, max) => { const t = String(v || '').replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max - 1)}…` : t; };

/** A refused attempt to merge, by its kind (lib/changes.js, kindOf). */
const TENTATIVA = {
  conflito: { who: 'ia', title: 'O repositório diz que há conflitos', text: 'O ramo principal mudou nos mesmos sítios que esta mudança. A IA traz essas mudanças para aqui e acerta as duas.' },
  protegido: { who: 'pessoa', title: 'O repositório pede mais uma aprovação', text: 'O ramo principal está protegido por uma regra do repositório, que a plataforma não pode saltar. Aprove lá, e tente outra vez.' },
  acesso: { who: 'definicoes', title: 'A plataforma não tem licença para juntar', text: 'A chave do repositório falta, acabou ou não deixa escrever. Troque-a em Definições, e tente outra vez.' },
  rede: { who: 'tentar', title: 'Não se conseguiu falar com o repositório', text: 'Costuma passar. Nada ficou a meio.' },
  mudou: { who: 'tentar', title: 'O ramo principal mudou enquanto se juntava', text: 'Alguém juntou outra coisa ao mesmo tempo. Nada ficou a meio.' },
  actualizado: { who: 'tentar', title: 'A mudança foi posta em dia', text: 'Estava atrás do ramo principal. O repositório repete agora as suas verificações: espere um pouco e tente outra vez.' },
  outro: { who: 'tentar', ia: true, title: 'O repositório não aceitou', text: 'Tente outra vez. Se voltar a falhar, a IA vê o que se passa.' },
};

/**
 * @param f { change, changed (how many files), errors [{ id, file, message }], ci, waitsForCi,
 *            pending, rejected [text], situation { conflict, files, merged }, repositoryUrl }
 * @returns blocks: [{ kind, who, stops, title, text, points, files, url, reason }] — `reason` is the
 *          sentence for whoever only reads (the MCP, a refused merge).
 */
function blocksOf(f) {
  const { change, errors = [], ci = { state: 'none' }, rejected = [], situation = {} } = f;
  const base = change.base || 'main';
  const l = [];
  const put = (kind, who, title, text, reason, more = {}) => l.push({ kind, who, stops: true, title, text, points: [], files: [], url: '', reason, ...more });
  if (change.status !== 'open') { put('fechada', 'nada', change.status === 'merged' ? 'Já foi juntada' : 'Foi rejeitada', '', change.status === 'merged' ? 'Já foi juntada.' : 'Foi rejeitada.'); return l; }
  // Merged on the provider: there is nothing left to judge here, only a task to close.
  if (situation.merged) { put('juntada-fora', 'fechar', 'Já está no ramo principal', 'Alguém a juntou directamente no repositório. Falta só fechar a tarefa.', 'Já está no ramo principal: feche a tarefa.', { stops: false }); return l; }
  if (change.request) put('pedido', 'esperar', 'A IA está a tratar do que pediu', 'Volta para aqui quando acabar.', 'Pediu uma alteração: espere pela próxima ronda, ou tire a tarefa da fila.');
  if (!f.changed) put('vazia', 'pessoa', 'Esta mudança não muda nada', 'O que ela trazia já está no projecto, ou a IA não escreveu nada.', 'A alteração não muda nada em relação ao ramo principal.');
  if (situation.conflict === 'yes') {
    const n = (situation.files || []).length;
    put('conflito', 'ia', n > 1 ? `O projecto mudou no mesmo sítio, em ${n} ficheiros` : 'O projecto mudou no mesmo sítio', 'Enquanto esta mudança esperava, entrou outra que mexe nas mesmas linhas. A IA acerta as duas, sem perder nenhuma.', `O ramo tem conflitos com ${base}${n ? `, em ${situation.files.slice(0, 6).join(', ')}` : ''}.`, { files: situation.files || [] });
  }
  const checks = errors.filter((e) => e.id !== 'trace');
  const trace = errors.filter((e) => e.id === 'trace');
  const points = (list) => list.map((e) => curto([e.file, e.message].filter(Boolean).join(': '), 400));
  if (checks.length) put('verificacoes', 'ia', checks.length === 1 ? 'Uma verificação falha' : `${checks.length} verificações falham`, 'São as regras que o projecto pôs ao código e aos documentos.', `${checks.length === 1 ? 'Uma verificação falha' : `${checks.length} verificações falham`}.`, { points: points(checks) });
  if (trace.length) put('artefactos', 'ia', 'Faltam documentos', 'O trabalho tem de trazer escrito o que mudou, para o desenho e os requisitos continuarem a dizer a verdade.', 'Falta o que a regra-mestra pede: o trabalho tem de trazer os seus artefactos (veja as verificações).', { points: points(trace) });
  if (ci.state === 'failure') put('ci-falhou', 'ia', 'Os testes do repositório falharam', 'Correm sozinhos no repositório, a cada mudança.', 'O CI falhou.', { url: ci.url || '' });
  if (ci.state === 'pending' && f.waitsForCi) put('ci-corre', 'esperar', 'Os testes do repositório ainda estão a correr', 'Esta página actualiza-se sozinha quando acabarem.', 'O CI ainda está a correr.', { url: ci.url || '' });
  if (f.pending) put('decisoes', 'pessoa', f.pending === 1 ? 'Uma escolha da IA espera por si' : `${f.pending} escolhas da IA esperam por si`, 'Leia e diga se servem.', `${f.pending === 1 ? 'Uma decisão espera' : `${f.pending} decisões esperam`} que alguém a${f.pending > 1 ? 's' : ''} aceite ou rejeite.`);
  if (rejected.length) put('rejeitada', 'ia', rejected.length === 1 ? 'Rejeitou uma escolha que o código usa' : `Rejeitou ${rejected.length} escolhas que o código usa`, 'A IA tem de a tirar, e fazer de outra maneira.', rejected.map((x) => `A decisão «${x}» foi rejeitada: peça uma alteração sem ela.`).join(' '), { points: rejected.map((x) => curto(x, 400)) });
  // The last «Juntar» that was refused, while the branch is still the same one. It never stops another try.
  const t = change.tentativa;
  if (t && t.sha === change.headSha && !l.some((b) => b.kind === 'conflito' || (t.kind === 'actualizado' && b.kind === 'ci-corre'))) {
    const k = TENTATIVA[t.kind] || TENTATIVA.outro;
    l.unshift({ kind: `juntar-${t.kind}`, stops: false, points: t.message ? [curto(t.message, 400)] : [], files: t.files || [], url: change.pr?.url || f.repositoryUrl || '', reason: '', at: t.at || '', ...k });
  }
  return l;
}

const PEDE = {
  conflito: (b, { branch, base }) => [
    `O ramo ${branch} tem conflitos com ${base}${b.files.length ? `, em: ${b.files.slice(0, 20).join(', ')}` : ''}.`,
    `Traz o ${base} para dentro deste ramo: git fetch origin (se não houver rede, o origin/${base} desta cópia já está em dia) e git merge origin/${base}. É permitido e é o que se pede; o que nunca se faz é o contrário.`,
    `Em cada conflito, lê porque mudou cada lado (git log -p origin/${base} -- <ficheiro>) e guarda o que os dois queriam. Se não couberem os dois, fica a regra do negócio, e diz em decisoes o que saiu.`,
    'Não uses rebase nem push forçado. Corre os testes depois, e acaba o commit do merge.',
  ],
  verificacoes: (b) => ['Estas verificações falham. Corrige a causa, sem desligar a verificação:', ...b.points.map((x) => `- ${x}`)],
  artefactos: (b) => ['Faltam estes artefactos, no mesmo ramo:', ...b.points.map((x) => `- ${x}`)],
  'ci-falhou': (b) => [`Os testes do repositório (CI) falharam${b.url ? `: ${b.url}` : ''}. Corre-os aqui, encontra o que falha e corrige a causa. Não apagues nem saltes testes.`],
  rejeitada: (b) => ['A pessoa rejeitou estas decisões. Tira-as do trabalho e resolve de outra maneira:', ...b.points.map((x) => `- ${x}`)],
};
PEDE['juntar-conflito'] = PEDE.conflito;
PEDE['juntar-outro'] = (b, { base }) => [`O repositório recusou juntar este ramo a ${base}, a dizer: ${b.points[0] || 'nada'}`, 'Vê o que no ramo o causa e corrige-o. Se a causa não está no ramo, diz no resumo o que uma pessoa tem de fazer, e onde.'];

/** What the AI can take on: the ones it moves, and the refusals nobody understood. */
const forAi = (blocks) => blocks.filter((b) => b.who === 'ia' || b.ia);

/** The request that goes to Claude, ready to send. The person may read it first, and add to it. */
function askFor(blocks, { branch, base }, note = '') {
  const parts = forAi(blocks).filter((b) => PEDE[b.kind]).map((b) => PEDE[b.kind](b, { branch, base: base || 'main' }).join('\n'));
  if (!parts.length && !note) return '';
  return [parts.length ? 'Esta mudança não se consegue juntar. Resolve o que a prende, neste mesmo ramo, e nada além disso.' : '', ...parts.map((x, i) => (parts.length > 1 ? `${i + 1}. ${x}` : x)), note ? `A pessoa acrescentou: ${note}` : ''].filter(Boolean).join('\n\n').slice(0, 6000);
}

module.exports = { blocksOf, askFor, forAi };
