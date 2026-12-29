/**
 * O pacote que preenche um projecto inteiro: os passos, as frases que se podem mudar em cada
 * coisa, e o que ainda falta uma pessoa dizer. Puro: o mesmo no servidor, no browser e nos testes.
 */
(function factory(root, build) {
  if (typeof module === 'object' && module.exports) module.exports = build();
  else root.Pacote = build();
}(typeof self !== 'undefined' ? self : this, () => {
  const PAPEIS = [['', 'Ainda não sei'], ['regra', 'Regra do negócio'], ['caso', 'Caso de uso'], ['tradutor', 'Tradutor'], ['ferramenta', 'Ferramenta']];
  /** `guia`: que parte do guia explica isto. `campos`: [chave, nome, linhas ou opções]. */
  const PASSOS = [
    { id: 'pesquisa', nome: 'O que se leu', campos: [] },
    { id: 'canvas', nome: 'Canvas', guia: 'canvas', campos: [['texto', 'A resposta', 3]] },
    { id: 'regras', nome: 'Regras', guia: 'regras', campos: [['texto', 'A regra', 2], ['quem', 'Quem pode pedir para a mudar', 1]] },
    { id: 'jornadas', nome: 'Jornadas', guia: 'jornadas', campos: [['quem', 'Quem', 1], ['titulo', 'O que quer conseguir', 1], ['passos', 'Os passos, um por linha', 6], ['falha', 'E se correr mal?', 2]] },
    { id: 'requisitos', nome: 'Requisitos', guia: 'requisitos', campos: [['titulo', 'O que se consegue fazer', 1], ['quando', 'Quando acontece', 1], ['faz', 'O que faz o sistema', 2], ['medida', 'Quanto, ou em quanto tempo', 1], ['teste', 'Como se experimenta, sem abrir o ecrã', 2], ['quem', 'Quem pode pedir para o mudar', 1]] },
    { id: 'desenho', nome: 'Desenho', guia: 'desenho', campos: [['nome', 'Nome', 1], ['frase', 'O que faz, numa frase', 2], ['papel', 'Que papel tem', PAPEIS]] },
    { id: 'dados', nome: 'Dados', guia: 'dados', campos: [['nome', 'O que é', 1], ['guarda', 'O que se guarda', 2], ['prazo', 'Por quanto tempo', 1], ['quemVe', 'Quem vê', 1]] },
    { id: 'pontos', nome: 'Respostas curtas', guia: 'pontos', campos: [['texto', 'A resposta, com o motivo', 3]] },
    { id: 'decisoes', nome: 'Decisões', guia: 'decisoes', campos: [['titulo', 'O que há para decidir', 2], ['sinal', 'Decide-se quando', 2]] },
  ];
  // The work is cut afterwards, from everything that was accepted (lib/nova-pecas.js). Older packages still hold these two.
  const DE_ANTES = [
    { id: 'ciclo', nome: 'Meta da semana', guia: 'ciclo', campos: [['meta', 'O que deve funcionar no fim da semana', 2]] },
    { id: 'tarefas', nome: 'Tarefas', guia: 'tarefas', campos: [['titulo', 'A tarefa', 1], ['faz', 'O que fica diferente', 2], ['pronto', 'Pronto quando, um caso por linha', 4], ['serve', 'Que necessidade serve', 1]] },
  ];
  const PONTOS = { comprar: 'Porque não uma ferramenta que já existe?', seguranca: 'Quem entra, e quem vê o quê?', dados: 'Que dados de pessoas se guardam, e até quando?', limites: 'O que não pode falhar, quanto se pode gastar, e até quando?', alojamento: 'Onde corre?' };
  const passo = (id) => [...PASSOS, ...DE_ANTES].find((p) => p.id === id);
  const lista = (v) => (Array.isArray(v) ? v : []);
  const cheio = (v) => (Array.isArray(v) ? v.length > 0 : Boolean(String(v || '').trim()));

  /** O que falta uma pessoa dizer. `dura`: sem isso não entra. */
  function falta(item) {
    const d = item.dados || {};
    if (item.passo === 'dados' && d.pessoal && !cheio(d.prazo)) return { campo: 'prazo', texto: 'São dados de pessoas: diga por quanto tempo se guardam.', dura: true };
    if (item.passo === 'pontos' && /^falta saber/i.test(String(d.texto || '').trim())) return { campo: 'texto', texto: 'A IA não encontrou a resposta. Responda, ou deixe para depois.', dura: true };
    if (item.passo === 'canvas' && /por definir/i.test(d.texto || '')) return { campo: 'texto', texto: 'Há um valor por definir. Se o sabe, escreva-o.', dura: false };
    return null;
  }
  /** O que uma pessoa tem mesmo de ler: o que a IA adivinhou, acrescentou, ou não encontrou. O resto vem das palavras dela. */
  function atencao(item) {
    const f = falta(item);
    if (f?.dura && item.passo !== 'pontos') return f.texto;
    if (item.fora) return 'A IA acrescentou isto. Não está no que contou.';
    if (item.passo === 'canvas' && cheio(item.assumi)) return `A IA adivinhou: ${item.assumi}`;
    return '';
  }
  /** Só as frases que se mostram para mudar, limpas; o resto fica como estava. */
  function juntar(item, vindo = {}) {
    const d = { ...item.dados };
    for (const [k, , tipo] of passo(item.passo)?.campos || []) {
      if (vindo[k] === undefined) continue;
      if (Array.isArray(tipo)) { if (tipo.some(([v]) => v === vindo[k])) d[k] = vindo[k]; } else if (Array.isArray(d[k]) || ['passos', 'pronto'].includes(k)) d[k] = (Array.isArray(vindo[k]) ? vindo[k] : String(vindo[k]).split('\n')).map((x) => String(x).trim()).filter(Boolean).slice(0, 40);
      else d[k] = String(vindo[k]).trim().slice(0, 2000);
    }
    return d;
  }
  const mudou = (item, dados) => (passo(item.passo)?.campos || []).some(([k]) => JSON.stringify(item.dados?.[k] ?? '') !== JSON.stringify(dados[k] ?? ''));
  const emFrase = (item, dados = item.dados) => (passo(item.passo)?.campos || []).filter(([k]) => cheio(dados[k])).map(([k, nome]) => `${nome}: ${lista(dados[k]).length ? dados[k].join('; ') : dados[k]}`).join('. ');
  return { PASSOS, DE_ANTES, PONTOS, PAPEIS, passo, falta, atencao, juntar, mudou, emFrase };
}));
