#!/usr/bin/env node
/**
 * The platform's repository scan, without the platform: any folder, no network, no AI.
 *
 *   ler-repositorio.js <pasta>                      what the code says, in Markdown
 *   ler-repositorio.js <pasta> --perguntas          what still needs a name, as JSON, for an AI or a person to answer
 *   ler-repositorio.js <pasta> --respostas r.json   the same scan with those names
 *   ... --escrever                                  writes yourlab/diagrams/*.json and docs/estado-actual.md
 *   ... --nome "Produto"                            how to call it (default: the folder)
 *
 * Bundled as skills/yourlab-scan/scripts/scan.js (scripts/fazer-scan.sh).
 */
const fs = require('fs');
const path = require('path');
const { createLocalReader } = require('../lib/workspace-sync');
const { buildCodeIndex } = require('../lib/code-outline');
const { lerCodigo } = require('../lib/ler-codigo');
const { jaDesenhado, desenhar } = require('../lib/desenho-lido');
const { paraNomear, comNomes, nomearPartes } = require('../lib/packs-leitura');
const format = require('../lib/workspace-format');
const { collectFiles } = require('../lib/workspace-sync');

async function main(argv) {
  const val = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : ''; };
  const pasta = path.resolve(argv.find((a, i) => !a.startsWith('--') && !['--respostas', '--nome'].includes(argv[i - 1])) || '.');
  if (!fs.existsSync(pasta)) throw new Error(`Não encontro a pasta ${pasta}.`);
  const reader = createLocalReader(pasta); const indice = await buildCodeIndex(reader);
  const snapshot = format.readWorkspace((await collectFiles(reader)).filter((f) => f.path !== format.GUIDE_PATH)); const ja = jaDesenhado(snapshot);
  let leitura = lerCodigo(indice, { desenhadas: ja.aplicacoes }); let frases = {};
  const areas = (snapshot.requirements || []).map((s) => s.title || s.capability);
  const perguntas = leitura.aplicacoes.filter((a) => a.partes.length >= 3).slice(0, 6).map((a) => paraNomear(leitura, a, { areas, sobre: snapshot.project?.purpose || '' })).filter(Boolean);
  if (argv.includes('--perguntas')) return process.stdout.write(`${JSON.stringify({ metodo: 'SKILL.md, «Name the parts»', responda: nomearPartes.contract, aplicacoes: perguntas }, null, 1)}\n`);
  if (val('--respostas')) {
    const r = JSON.parse(fs.readFileSync(val('--respostas'), 'utf8')); let fora = 0;
    const boas = perguntas.map((input) => { const x = r[input.app]; if (!x) return null; const v = nomearPartes.validate(x, { input }); fora += v.dropped; return { app: input.app, result: v.result }; }).filter(Boolean);
    const nomes = comNomes(leitura, boas); frases = nomes.frases; leitura = lerCodigo(indice, { desenhadas: nomes.desenhadas });
    process.stderr.write(`${boas.length} aplicações com nomes; ${fora} respostas deitadas fora por não servirem.\n`);
  }
  const d = desenhar({ leitura, snapshot, indice, nome: val('--nome') || path.basename(pasta), frases, hoje: new Date().toLocaleDateString('pt-PT') });
  if (argv.includes('--escrever')) { for (const f of d.ficheiros) { const onde = path.join(pasta, f.path); fs.mkdirSync(path.dirname(onde), { recursive: true }); fs.writeFileSync(onde, f.content); } process.stderr.write(`Escrevi ${d.ficheiros.map((f) => f.path).join(', ')}.\n`); }
  const nomes = (l) => l.map((x) => `${x.nome} (${x.onde})`).join(', ') || 'nada';
  return process.stdout.write(`${d.ficheiros.at(-1).content}\n---\n\n## O que muda no desenho\n\n- Entram: ${nomes(d.mudou.entram)}\n- Saem: ${nomes(d.mudou.saem)}\n- Têm outro código: ${nomes(d.mudou.mudam)}\n- Ligações: entram ${d.mudou.setas.entram}, saem ${d.mudou.setas.saem}\n${d.porConfirmar.length ? `- Ligações que o código não mostra, por confirmar: ${d.porConfirmar.map((x) => `${x.de} → ${x.para}`).join(', ')}\n` : ''}`);
}
main(process.argv.slice(2)).catch((e) => { process.stderr.write(`${e.message}\n`); process.exit(1); });
