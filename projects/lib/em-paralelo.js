/**
 * The same work over many items, a few at a time, answers in the order of the items. Reading a repository
 * one file after another took 47 seconds on a real project; all at once would be refused by the Git host.
 */
async function emParalelo(itens, fn, aoMesmoTempo = 8) {
  const saida = new Array(itens.length);
  let proximo = 0;
  await Promise.all(Array.from({ length: Math.min(aoMesmoTempo, itens.length) }, async () => {
    while (proximo < itens.length) { const i = proximo; proximo += 1; saida[i] = await fn(itens[i], i); }
  }));
  return saida;
}
module.exports = { emParalelo };
