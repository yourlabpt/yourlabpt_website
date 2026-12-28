#!/usr/bin/env node
/**
 * The exams of the AI's methods, from the command line, with the server's own key.
 *
 *   node projects/scripts/avaliar-ia.js                 every method, the version in use
 *   node projects/scripts/avaliar-ia.js desenhar        one method
 *   node projects/scripts/avaliar-ia.js desenhar base   one version of it
 *
 * The scores show up in Definições › IA › Instruções e métodos. PROJECTS_DATA_DIR says where the
 * data is, when it is not projects/data. It changes no version.
 */
const path = require('path');
const { criarExames, comExame } = require('../lib/pack-evals');

const dataDir = process.env.PROJECTS_DATA_DIR || path.join(__dirname, '..', 'data');
const [qual, version] = process.argv.slice(2);
(async () => {
  const { avaliar } = criarExames({ dataDir });
  let custo = 0;
  let maus = 0;
  for (const id of qual ? [qual] : comExame()) {
    const r = await avaliar(id, version);
    custo += r.custoUsd;
    console.log(`${id} (${r.version}, ${r.model}): ${r.passou} de ${r.total}, guardados ${r.guardado.passou} de ${r.guardado.total}`);
    for (const c of r.casos.filter((x) => !x.ok)) { maus += 1; console.log(`  falhou: ${c.nome}${c.guardado ? ' [guardado]' : ''}\n    ${c.falhou.join('\n    ')}`); }
  }
  console.log(`\n${maus ? `${maus} casos falharam.` : 'Passaram todos.'} Custou ${custo.toFixed(4)} $.`);
})().catch((error) => { console.error(error.message); process.exitCode = 1; });
