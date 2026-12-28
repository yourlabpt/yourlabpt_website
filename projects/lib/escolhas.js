/**
 * The choices the AI made on its own, sorted by who has to look at them. A shop owner cannot judge
 * «CommonJS ou módulos ES»: that goes in with the change, in a closed list, accepted by whoever
 * merges it. What touches people, money, safety, something pretended, or a fact only they know is
 * asked, in plain words. The AI says which (`precisa`); the words are the safety net. Pure.
 */
const { parecidos, semAcento } = require('./nova-ideia');

const GRUPOS = {
  seguranca: 'Toca em quem entra e no que cada um vê',
  pessoas: 'Mexe com dados de pessoas',
  dinheiro: 'Pode custar dinheiro',
  fingir: 'Há uma parte a fingir',
  facto: 'É um facto que só você sabe',
  mudou: 'Fez diferente do que pediu',
};
const PALAVRAS = [
  ['fingir', /\b(a fingir|finge|fingid|simulad|de mentira|mock|stub|placeholder|dados de exemplo|inventad)/],
  ['seguranca', /\b(palavra.?passe|password|pin\b|login|sess(ao|oes)\b|autentica|permiss|segredo|token|chave de acesso|encripta|hash)/],
  ['pessoas', /\b(dados pessoais|rgpd|telefones?|telemoveis|moradas?|emails?|nomes? d[eo]s? clientes?|apaga(r|m)? (os )?dados)/],
  ['dinheiro', /(€|\b(euros?|pag(o|a|ar|amentos?)|mensalidade|subscri|custa|preco))/],
];
/** Why a person has to look, or '' when it is an engineer's choice that goes in with the change. */
function precisaDe(d) {
  if (!d) return '';
  if (GRUPOS[d.precisa]) return d.precisa;
  if (d.security === true) return 'seguranca';
  const t = semAcento(`${d.proposal || d.decision || ''}`);
  const achada = PALAVRAS.find(([, re]) => re.test(t));
  // The AI said it is technical: its word stands, except on what may never go in unseen.
  if (achada && (d.precisa !== 'tecnica' || ['fingir', 'seguranca'].includes(achada[0]))) return achada[0];
  return '';
}
/** The new ones only: said twice on the same piece, or accepted before anywhere in the project, is not asked again. */
function novas(vindas, jaDitas) {
  const l = [];
  for (const v of vindas) {
    const texto = v.decision || v.proposal || '';
    if (!jaDitas.some((x) => parecidos(x, texto) >= 0.8) && !l.some((x) => parecidos(x.decision || x.proposal, texto) >= 0.8)) l.push(v);
  }
  return l;
}
module.exports = { GRUPOS, precisaDe, novas };
