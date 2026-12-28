/**
 * Building an application piece by piece: which one is next, and what it is waiting for. The same
 * answer on the page and on the server, which starts them (lib/workspace-routes.js, `avancar`).
 *
 * One session at a time: two at once would write over each other. A piece waits only for the ones
 * it needs, so a review a person has not made yet does not stop the pieces that do not depend on it;
 * but not for ever, because what nobody looks at piles up (MAX_POR_VER). Pure.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build(require('../task-state'));
  else root.Construcao = build(root.TaskState);
}(typeof self !== 'undefined' ? self : this, (TaskState) => {
  const MAX_POR_VER = 3;
  const TENTATIVAS = 2;
  const lista = (v) => (Array.isArray(v) ? v : []);
  const acabada = (t) => ['completed', 'cancelled'].includes(t.status);

  /** The old generated tasks: one for each phase and kind of work («Implementar módulos e dados da Fase 2»). Nobody can build those. */
  const eDeModelo = (t) => /^(preparar especifica[çc][ãa]o funcional|implementar m[óo]dulos e dados|validar testes e crit[ée]rios)/i.test(String(t?.title || ''));

  /** Sessions this piece had since it last delivered: after two that led nowhere, a person looks. */
  const tentativas = (t) => (t.quantasSessoes !== undefined ? t.quantasSessoes : lista(t.runs).filter((r) => !r.paused && (!t.change?.roundAt || r.at > t.change.roundAt)).length);

  /** @param construcao { tarefas: [ids, in order] }  @param tarefas every task of the project */
  function olhar(construcao, tarefas, now = Date.now()) {
    const por = new Map(lista(tarefas).map((t) => [t.id, t]));
    const pecas = lista(construcao?.tarefas).map((id) => por.get(id)).filter((t) => t && t.status !== 'cancelled');
    const faixa = (t) => TaskState.laneOf(t, now);
    const faltaDe = (t) => lista(t.dependencyTaskIds).map((id) => por.get(id)).filter((x) => x && !acabada(x));
    const aFazer = lista(tarefas).filter((t) => faixa(t) === 'ai');
    const paraVer = pecas.filter((t) => ['waiting_review', 'waiting_input'].includes(t.status));
    // Stopped halfway: tried again once by itself, and then it is a person's.
    const caiu = (t) => !acabada(t) && !paraVer.includes(t) && faixa(t) === 'you';
    const presas = pecas.filter((t) => caiu(t) && tentativas(t) >= TENTATIVAS);
    // Somebody is doing it by hand.
    const aMao = (t) => t.status === 'in_progress' && !t.forClaude;
    const podem = pecas.filter((t) => !acabada(t) && faixa(t) !== 'ai' && !paraVer.includes(t) && !presas.includes(t) && !aMao(t) && !faltaDe(t).length);
    const cheio = paraVer.length >= MAX_POR_VER;
    return {
      pecas, feitas: pecas.filter((t) => t.status === 'completed'), aFazer, paraVer, presas, podem, cheio, faltaDe,
      proxima: !aFazer.length && !cheio ? podem[0] || null : null,
      acabou: pecas.length > 0 && pecas.every((t) => t.status === 'completed'),
    };
  }
  return { olhar, tentativas, eDeModelo, MAX_POR_VER, TENTATIVAS };
}));
