/**
 * The owner's own words, kept and followed to the end. Every step of the AI reads them, and each
 * sentence is tied to the pieces that do it: a fact that no piece does shows on the page, instead of
 * disappearing between two steps (docs/nova/ESPECIFICACAO.md, «As suas palavras»). Pure.
 */
const MAX_FRASES = 40;
const semAcento = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const VAZIAS = new Set('para com sem que uma uns umas dos das nos nas pelo pela por como mais muito esta este isso isto ele ela eles elas quando onde tem ter ser sao foi estao cada todos todas tudo seu sua seus suas nao sim so ja ou se ao aos as os um de do da no na em e o a'.split(' '));
/** The words that carry meaning, cut to their beginning so «reserva», «reservas» and «reservar» meet. */
const palavras = (v) => [...new Set(semAcento(v).split(/[^a-z0-9]+/).filter((p) => p.length > 2 && !VAZIAS.has(p)).map((p) => (/^\d/.test(p) ? p : p.slice(0, 6))))];

/** The text in sentences, in order. A line is a sentence; so is what a full stop ends. A decimal point is not one. */
function frases(texto) {
  return String(texto || '').replace(/\r/g, '').split(/\n+|(?<=[.!?;])\s+(?=[A-ZÀ-Ú0-9«"])/)
    .map((f) => f.replace(/^[-*•\d.)\s]+(?=[A-Za-zÀ-ú«"])/, '').replace(/\s+/g, ' ').trim().slice(0, 400))
    .filter((f) => palavras(f).length > 1).slice(0, MAX_FRASES);
}
const comum = (a, b) => { const x = new Set(a); return b.filter((p) => x.has(p)).length; };
/** Is this said in the text? Most of its words are in one sentence of it, or in two together. */
function estaDito(dito, texto) {
  const p = palavras(dito);
  if (!p.length) return false;
  return comum(palavras(texto), p) / p.length >= 0.6;
}
/** The sentence something most likely comes from; '' when none is close. */
function deOnde(dito, l) {
  const p = palavras(dito);
  let melhor = '';
  let pontos = 1;
  for (const f of l) { const n = comum(palavras(f), p); if (n > pontos) { pontos = n; melhor = f; } }
  return melhor;
}
/** How much two texts say the same, from 0 to 1. */
function parecidos(a, b) {
  const [x, y] = [palavras(a), palavras(b)];
  return x.length && y.length ? comum(x, y) / Math.min(x.length, y.length) : 0;
}
module.exports = { frases, estaDito, deOnde, parecidos, palavras, semAcento };
