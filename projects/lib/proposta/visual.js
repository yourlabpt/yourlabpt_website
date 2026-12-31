/**
 * The proposal the client sees: a few slides in the look of YourLab's own website, in one HTML file.
 * The same file is read on a phone, shown full screen in a meeting, and saved as PDF (one slide per A4
 * page, lying down).
 *
 * The look is the website's (styles.css, at the root of the repository): black, paper and lime slides,
 * Inter Tight with a second line in Instrument Serif, thin rules, few words. The fonts and the logo go
 * inside the file, so it opens the same without internet. Everything comes from the config kept with the
 * proposal, so what was sent does not change when the plan does.
 * Fonts: Inter Tight and Instrument Serif, SIL Open Font License 1.1.
 */
const fs = require('fs');
const path = require('path');

const lista = (v) => (Array.isArray(v) ? v : []);
const e = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  // A number and what it counts stay on the same line.
  .replace(/(\d) (?=€|%|\d{3}(?!\d))/g, '$1\u00a0');
const lidos = new Map();
/** A file of this folder as it goes inside the document. Missing, the document still reads. */
const dentroDe = (nome, tipo) => { if (!lidos.has(nome)) { let v = ''; try { v = `data:${tipo};base64,${fs.readFileSync(path.join(__dirname, nome)).toString('base64')}`; } catch { v = ''; } lidos.set(nome, v); } return lidos.get(nome); };

/** «3 750 €», and cents only when there are any. */
function dinheiro(n, moeda = 'EUR') {
  const v = Number(n) || 0;
  try { return new Intl.NumberFormat('pt-PT', { style: 'currency', currency: moeda || 'EUR', useGrouping: 'always', minimumFractionDigits: Number.isInteger(v) ? 0 : 2 }).format(v); } catch { return `${v} ${moeda}`; }
}
/** The plan numbers its phases («MVP 3 · Professor»); the proposal numbers them again, so the first number goes. */
const nomeFase = (t) => String(t || '').replace(/^\s*(mvp|depois|fase)\s*\d+\s*[·:\-–]\s*/i, '') || String(t || '');
const partido = (l) => String(l).split('|').map((x) => x.trim());
const porTamanho = (l, n) => { const r = []; for (let i = 0; i < l.length; i += n) r.push(l.slice(i, i + n)); return r; };

const conta = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
const linhas = (l, sinal = '') => `<div class="linhas ${sinal}">${l.map((x) => { const [t, nota] = partido(x); return `<p>${e(t)}${nota ? `<small>${e(nota)}</small>` : ''}</p>`; }).join('')}</div>`;
const numeros = (l) => `<div class="numeros">${l.map(([valor, diz]) => `<div><strong>${e(valor)}</strong><span>${e(diz)}</span></div>`).join('')}</div>`;

/** What the upkeep costs in a month that earned nothing, a little, and a lot. Null when there is none. */
const manutencao = (config) => {
  const [fixo, parte] = [Number(config.maintenanceAmount) || 0, Number(config.maintenancePercent) || 0];
  if (!fixo) return null;
  return { fixo, parte, de: config.maintenanceOf || 'do que receber nesse mês', nome: config.maintenanceName || '', exemplos: parte ? [0, 100, 1000].map((r) => [r, Math.round((fixo + (r * parte) / 100) * 100) / 100]) : [] };
};
const valorDe = (t) => Number(String(t || '').replace(/[€\s]/g, '').replace(',', '.')) || 0;
/** «Ecrãs | lógica | o que faz | dados | o que guarda», one line per phase, in the order of the phases. */
const partes = (config) => { const l = lista(config.parts).map(partido); return l.length ? lista(config.phases).map((_, i) => (l[i] ? { ecras: valorDe(l[i][0]), logica: valorDe(l[i][1]), faz: l[i][2] || '', dados: valorDe(l[i][3]), guarda: l[i][4] || '' } : null)) : []; };
/** «Grupo | Nome | o que faz | a que se liga; e a que mais». A star before the name says it is a main part. */
const modulos = (config) => lista(config.modules).map(partido).filter((x) => x[1]).map(([grupo, nome, faz = '', liga = '']) => ({ grupo, nome: nome.replace(/^\*\s*/, ''), forte: /^\*/.test(nome), faz, liga: liga.split(';').map((y) => y.trim()).filter(Boolean) }));

/**
 * The modules in rows, one row per group, and an arrow from each to the ones it speaks to. Neighbours in
 * a row get a straight arrow. Any other arrow runs in the space between rows, each in its own lane, so no
 * line crosses a card. A group with one module only is a bar as wide as the drawing: what all of them use.
 */
function desenhoDosModulos(l) {
  const L = 995; const V = 26; const grupos = [...new Set(l.map((x) => x.grupo))].map((g) => l.filter((x) => x.grupo === g));
  const alt = grupos.length > 3 ? 88 : 104; const onde = new Map(); let y = 24; const linhasY = [];
  const faixas = grupos.map(() => 0);
  const idx = (n) => l.find((x) => x.nome.toLowerCase() === n.toLowerCase());
  const linhaDe = (x) => grupos.findIndex((g) => g.includes(x));
  const setas = l.flatMap((a) => a.liga.map(idx).filter((b) => b && b !== a && !(grupos[linhaDe(b)].length === 1)).map((b) => ({ a, b })));
  // How many lanes each space between rows needs, before placing the rows.
  for (const s of setas) { const [i, j] = [linhaDe(s.a), linhaDe(s.b)]; const [ca, cb] = [grupos[i].indexOf(s.a), grupos[j].indexOf(s.b)]; s.recta = i === j && cb === ca + 1; if (!s.recta) { s.vao = j > i ? j - 1 : i; s.pista = faixas[s.vao]++; s.sobe = j <= i; } }
  grupos.forEach((g, i) => { const larg = g.length === 1 ? L : (L - V * (g.length - 1)) / g.length; linhasY.push(y); g.forEach((x, k) => onde.set(x, { x: k * (larg + V), y, w: larg, h: g.length === 1 ? 46 : alt, k, de: g.length })); y += (g.length === 1 ? 46 : alt) + 30 + Math.max(0, faixas[i]) * 11; });
  const portas = new Map(); const porta = (x, lado) => { const c = `${x.nome}|${lado}`; const n = portas.get(c) || 0; portas.set(c, n + 1); return n; };
  const riscos = setas.map((s) => {
    const [a, b] = [onde.get(s.a), onde.get(s.b)];
    if (s.recta) return `M${a.x + a.w} ${a.y + a.h / 2}H${b.x - 3}`;
    const x1 = a.x + a.w * 0.5 + porta(s.a, 'sai') * 16; const x2 = b.x + b.w * (s.sobe ? 0.3 : 0.72) + porta(s.b, 'entra') * 16;
    const fundo = linhasY[s.vao] + (grupos[s.vao].length === 1 ? 46 : alt) + 14 + s.pista * 11;
    return s.sobe ? `M${x1} ${a.y + a.h}V${fundo}H${x2}V${b.y + b.h + 3}` : `M${x1} ${a.y + a.h}V${fundo}H${x2}V${b.y - 3}`;
  });
  const H = Math.round(y - 20);
  return `<div class="modulos" style="height:${H}px"><svg viewBox="0 0 ${L} ${H}" width="${L}" height="${H}" aria-hidden="true"><defs><marker id="seta" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L8 4L0 8z" fill="currentColor"/></marker></defs>${riscos.map((d) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" marker-end="url(#seta)"/>`).join('')}</svg>${grupos.map((g, i) => (g.length > 1 ? `<span class="grupo" style="top:${linhasY[i] - 21}px">${e(g[0].grupo)}</span>` : '')).join('')}${l.map((x) => { const o = onde.get(x); return `<div class="modulo ${x.forte ? 'forte' : ''} ${o.de === 1 ? 'faixa' : ''}" style="left:${o.x}px;top:${o.y}px;width:${o.w}px;height:${o.h}px"><b>${e(x.nome)}</b><span>${e(x.faz)}</span>${x.liga.length ? `<small class="liga">Liga-se a: ${e(x.liga.join(', '))}</small>` : ''}</div>`; }).join('')}</div>`;
}

/** The slides, each {tema, sobre, a, b, corpo}: `b` is the line in italics. One with nothing to say is not made. */
function slides(config, payment, { data = '' } = {}) {
  const s = config.summary || {};
  const moeda = payment.currency;
  const m = (n) => dinheiro(n, moeda);
  const fases = lista(config.phases);
  const adia = Number(config.deferPercent) || 0;
  const semanas = fases.reduce((t, f) => t + (Number(f.durationWeeks) || 0), 0);
  const extras = lista(config.extras);
  const cliente = config.clientName && config.clientName !== 'Cliente' ? config.clientName : '';
  const l = [];
  l.push({ capa: true, tema: 'dark', sobre: ['Proposta', cliente && `Para ${cliente}`, data, config.proposalCode].filter(Boolean).join(' · '), a: config.projectName, b: config.subtitle, corpo: numeros([[m(payment.total), config.deferTotal ? `em dinheiro, e mais ${m(config.deferTotal)} depois. Sem IVA` : adia || config.deferName ? 'em dinheiro, sem IVA' : 'sem IVA'], config.deadline || semanas ? [config.deadline || conta(semanas, 'semana', 'semanas'), config.deadlineMax ? `a partir do contrato, e ${config.deadlineMax} no máximo` : 'até à entrega final'] : null, [conta(fases.length, 'fase', 'fases'), 'cada uma acaba a funcionar']].filter(Boolean)) });
  if (s.businessContext || s.solutionOverview) l.push({ tema: 'accent', sobre: 'O que vamos fazer', a: s.businessContext, b: s.solutionOverview, frase: true, corpo: '' });
  const colunas = [['Incluído no preço', lista(config.included).length ? config.included : fases.map((f) => nomeFase(f.name)), 'sim'], ['Não incluído', lista(config.exclusions), 'nao'], ['Trata o cliente', lista(config.clientSide), 'dele']].filter(([, x]) => x.length);
  l.push({ tema: 'light', cheio: true, sobre: 'O que está no preço', a: 'O que recebe.', b: 'E o que fica de fora.', corpo: `<div class="colunas c${colunas.length}">${colunas.map(([t, x, sinal]) => `<section class="${sinal}"><h3>${e(t)}</h3>${linhas(x, sinal)}</section>`).join('')}</div>` });
  if (config.highlight && lista(config.highlightItems).length) l.push({ tema: 'accent', cheio: true, sobre: 'A parte principal', a: config.highlight, b: 'O que faz.', corpo: `<div class="perguntas tres">${config.highlightItems.map(partido).map(([t, nota], i) => `<div><i>${String(i + 1).padStart(2, '0')}</i><p>${e(t)}${nota ? `<small>${e(nota)}</small>` : ''}</p></div>`).join('')}</div>` });
  let fim = 0;
  const filas = fases.map((f, i) => { fim += Number(f.durationWeeks) || 0; return `<tr><td class="i">${String(i + 1).padStart(2, '0')}</td><td class="forte">${e(nomeFase(f.name))}</td><td class="diz">${e(f.objective)}</td><td class="n q">${fim && f.durationWeeks ? `semana ${fim}` : ''}</td><td class="n forte">${e(m((Number(f.amount) || 0) * (1 - adia / 100)))}</td></tr>`; });
  for (const x of extras) filas.push(`<tr><td class="i">+</td><td class="forte">${e(x.name)}</td><td class="diz">${e(x.note)}</td><td class="n q">ao começar</td><td class="n forte">${e(m(x.amount))}</td></tr>`);
  const grupos = porTamanho(filas, 12);
  grupos.forEach((g, i) => l.push({ tema: 'dark', cheio: true, sobre: `Fases e preço${grupos.length > 1 ? `, ${i + 1} de ${grupos.length}` : ''}`, a: `${conta(fases.length, 'fase', 'fases')}.`, b: 'Cada uma com o seu preço.', corpo: `<table class="fases"><tbody>${g.join('')}${i === grupos.length - 1 ? `<tr class="total"><td class="i"></td><td>Total</td><td class="diz">Sem IVA</td><td class="n q">${semanas ? conta(semanas, 'semana', 'semanas') : ''}</td><td class="n">${e(m(payment.total))}</td></tr>` : ''}</tbody></table>` }));
  const dentro = partes(config);
  if (dentro.some(Boolean)) { const t = (k) => dentro.reduce((n, x) => n + (x ? x[k] : 0), 0); const cel = (v, diz) => `<td class="cel">${v ? `<b>${e(m(v))}</b>` : ''}<span>${e(diz)}</span></td>`; l.push({ tema: 'light', cheio: true, sobre: 'Por dentro de cada fase', a: 'O que se vê, o que pensa', b: 'e o que guarda.', corpo: `<table class="dentros"><thead><tr><th></th><th>Fase</th><th class="n">Ecrãs</th><th>Lógica</th><th>Base de dados</th><th class="n">Total</th></tr></thead><tbody>${dentro.map((x, i) => (x ? `<tr><td class="i">${String(i + 1).padStart(2, '0')}</td><td class="forte">${e(nomeFase(fases[i].name))}</td><td class="n">${e(m(x.ecras))}</td>${cel(x.logica, x.faz)}${cel(x.dados, x.guarda)}<td class="n forte">${e(m(x.ecras + x.logica + x.dados))}</td></tr>` : '')).join('')}<tr class="total"><td></td><td>Total</td><td class="n">${e(m(t('ecras')))}</td><td>${e(m(t('logica')))}</td><td>${e(m(t('dados')))}</td><td class="n">${e(m(t('ecras') + t('logica') + t('dados')))}</td></tr></tbody></table>` }); }
  const mods = modulos(config);
  if (mods.length) l.push({ tema: 'dark', cheio: true, sobre: 'Os módulos', a: conta(mods.length, 'módulo.', 'módulos.'), b: 'E como se ligam.', corpo: desenhoDosModulos(mods) });
  const doMeio = payment.milestones.filter((x) => x.phaseOrder && x.amount);
  const [ini] = payment.milestones;
  const ult = payment.milestones.find((x) => x.key === 'final' && x.amount);
  let ate = 0;
  // A small start is worth saying, and the big payments are marked: they come with the deliveries that matter most.
  const pouco = Number(payment.initialPercent ?? config.initialPercent) <= 20;
  const media = doMeio.reduce((n, x) => n + x.amount, 0) / (doMeio.length || 1);
  const restante = payment.milestones.slice(1).reduce((n, x) => n + x.amount, 0);
  const entregas = doMeio.map((x, i) => { const f = fases[x.phaseOrder - 1] || {}; ate += Number(f.durationWeeks) || 0; return `<div><i>${String(i + 1).padStart(2, '0')}</i><p>${e(nomeFase(f.name))}<small>${f.durationWeeks ? `semana ${ate}` : ''}</small></p><b${x.amount > media * 1.1 ? ' class="alto"' : ''}>${e(m(x.amount))}</b></div>`; });
  l.push({ tema: 'light', cheio: true, sobre: 'Como se paga', a: pouco ? 'Pouco ao assinar.' : 'Paga ao assinar.', b: ult ? 'Depois, à medida que recebe.' : 'Depois, só o que aceitar.', corpo: `<div class="pagar">${ini?.amount ? `<div class="assinar"><strong>${e(m(ini.amount))}</strong><span>no dia em que assina${extras.length ? `. Inclui ${e(m(payment.extras))}: ${e(extras.map((x) => x.name).join(' e '))}` : ''}</span><em>e ${e(m(restante))} ao longo das entregas, cada uma só depois de a aceitar</em></div>` : ''}<div class="entregas">${entregas.join('')}${ult ? `<div><i>+</i><p>Entrega final<small>quando aceita tudo</small></p><b>${e(m(ult.amount))}</b></div>` : ''}</div></div>${config.deferName ? `<div class="troca"><h3>${e(config.deferName)}</h3><p>${e(config.deferNote || `É em troca dos ${m(payment.deferred)} que não paga em dinheiro.`)}</p></div>` : ''}` });
  const mes = manutencao(config);
  if (mes) l.push({ tema: 'accent', cheio: true, sobre: 'Depois do lançamento', a: 'Manutenção.', b: 'Cresce só com o que receber.', corpo: `<div class="pagar"><div class="assinar"><strong>${e(m(mes.fixo))}</strong><span>por mês${config.maintenanceNote ? `. ${e(config.maintenanceNote)}` : ''}</span>${mes.parte ? `<em>mais ${e(String(mes.parte).replace('.', ','))} % ${e(mes.de)}</em>` : ''}</div><div class="entregas uma">${mes.exemplos.map(([r, v]) => `<div><p>${e(r ? `Num mês com ${m(r)}${mes.nome ? ` de ${mes.nome}` : ''}` : `Num mês sem ${mes.nome || 'receber nada'}`)}<small>${r ? `${e(m(mes.fixo))} + ${e(m(v - mes.fixo))}` : 'paga só o valor fixo'}</small></p><b>${e(m(v))}</b></div>`).join('')}</div></div>` });
  if (lista(config.reviewItems).length) l.push({ tema: 'light', cheio: true, sobre: 'O que acontece a seguir', a: config.reviewTitle || 'Depois do lançamento.', b: 'Decidimos se continua.', corpo: `<div class="caminhos">${config.reviewItems.map(partido).map(([t, nota]) => `<div><h3>${e(t)}</h3><p>${e(nota || '')}</p></div>`).join('')}</div>` });
  const [cab, ...resto] = lista(config.monthlyCosts).map(partido);
  if (cab && resto.length) l.push({ tema: 'dark', sobre: 'Custos de todos os meses', a: 'Fora do preço.', b: 'Pagos a quem vende cada serviço.', corpo: `<table class="mes"><thead><tr>${cab.map((x, i) => `<th class="${i ? 'n' : ''}">${e(x)}</th>`).join('')}</tr></thead><tbody>${resto.map((r) => `<tr class="${/^total/i.test(r[0]) ? 'total' : ''}">${cab.map((_, i) => `<td class="${i ? 'n' : 'forte'}">${e(r[i] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table>${config.monthlyNote ? `<p class="nota">${e(config.monthlyNote)}</p>` : ''}` });
  const perguntas = lista(config.openQuestions).map(partido);
  const feitas = lista(config.decided);
  const condicoes = [`Vale ${config.validityDays} dias.`, `Erros corrigidos sem custo durante ${config.warrantyDays} dias.`, ...lista(config.notes)];
  l.push({ tema: 'accent', sobre: 'Para começar', a: perguntas.length ? `${conta(perguntas.length, 'decisão', 'decisões')} por tomar.` : 'Se disser que sim,', b: perguntas.length ? 'Depois começamos.' : 'começamos.', corpo: `${perguntas.length || feitas.length ? `<div class="perguntas">${perguntas.map(([p, q], i) => `<div><i>${String(i + 1).padStart(2, '0')}</i><p>${e(p)}${q ? `<small>${e(q)}</small>` : ''}</p></div>`).join('')}${feitas.length ? `<div class="feitas"><h3>Já decidido</h3>${linhas(feitas, 'sim')}</div>` : ''}</div>` : ''}${config.suggestion ? `<p class="nota sugestao"><b>Uma sugestão, não uma condição.</b> ${e(config.suggestion)}</p>` : ''}<p class="nota fim">${e(condicoes.join(' '))}</p>` });
  return l;
}

const CSS = `
:root{--ink:#0A0A0B;--paper:#ECE9E2;--lime:#D9F24F;--sans:'Inter Tight',system-ui,sans-serif;--serif:'Instrument Serif',Georgia,serif;--s:1}
[data-theme=dark]{--bg:var(--ink);--fg:var(--paper);--muted:#9A9893;--line:#2A2A2D;--btn:var(--ink)}
[data-theme=light]{--bg:var(--paper);--fg:var(--ink);--muted:#5A5853;--line:#CFCAC0;--btn:var(--paper)}
[data-theme=accent]{--bg:var(--lime);--fg:var(--ink);--muted:#3A4118;--line:#A9BD3A;--btn:var(--lime)}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
html{background:#1b1b1d}body{margin:0;padding:24px 0 96px;font-family:var(--sans);-webkit-font-smoothing:antialiased}
h1,h2,h3,p{margin:0}
.slide{zoom:var(--s);width:1123px;height:794px;margin:0 auto 20px;padding:34px 64px 30px;display:flex;flex-direction:column;overflow:hidden;background:var(--bg);color:var(--fg)}
.cima{flex:none;display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:500;letter-spacing:.14em;color:var(--muted);font-variant-numeric:tabular-nums}
.cima img{display:block;height:42px}[data-theme=light] .cima img,[data-theme=accent] .cima img{filter:brightness(0)}
.corpo{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center;padding:18px 0 0}
.capa .corpo{justify-content:flex-end;padding-bottom:18px}
.dentro{zoom:var(--z,1);display:flex;flex-direction:column;gap:30px}
.sobre{display:flex;align-items:center;gap:14px;font-size:13px;font-weight:500;letter-spacing:.18em;text-transform:uppercase;color:var(--muted)}
.sobre::before{content:"";flex:none;width:28px;height:1px;background:currentColor}
h1,h2{font-weight:500;font-size:56px;line-height:1;letter-spacing:-.045em;text-wrap:balance}h1{font-size:104px}
h1 em,h2 em{display:block;font:italic 400 1.06em/1 var(--serif);letter-spacing:-.01em}
.cheio .dentro{gap:22px}.cheio h2{font-size:46px}.cheio h2 em{display:inline;margin-left:.22em}
.frase h2{font-size:58px;line-height:1.06}.frase h2 em{margin-top:26px}
.numeros{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:40px;padding-top:26px;border-top:1px solid var(--line)}
.numeros strong{display:block;font-weight:500;font-size:46px;line-height:1.05;letter-spacing:-.035em;white-space:nowrap}
.numeros span{display:block;margin-top:10px;max-width:270px;font-size:18px;line-height:1.4;color:var(--muted)}
.troca{padding:26px 30px;border-radius:24px;background:var(--lime);color:var(--ink)}.troca h3{font-size:30px;font-weight:500;letter-spacing:-.03em}.troca p{margin-top:10px;font-size:18px;line-height:1.45;color:#3A4118}
.colunas{display:grid;gap:16px;align-items:stretch}.c3{grid-template-columns:1.25fr 1fr 1fr}.c2{grid-template-columns:1.2fr 1fr}
.colunas section{padding:24px 26px 18px;border-radius:24px;border:1px solid var(--line)}
.colunas .sim{background:var(--ink);border-color:var(--ink);color:var(--paper);--line:#2A2A2D;--muted:#9A9893}
.colunas h3{margin-bottom:12px;font-size:23px;font-weight:500;letter-spacing:-.02em}
.linhas p{position:relative;padding:9px 0 9px 28px;border-top:1px solid var(--line);font-size:16.5px;line-height:1.35}
.linhas p::before{position:absolute;left:0;font-weight:600}.linhas.sim p::before{content:"✓";color:var(--lime)}.linhas.nao p::before{content:"✕";color:var(--muted)}.linhas.dele p::before{content:"→";color:var(--muted)}
.perguntas.tres{grid-template-columns:repeat(3,1fr);gap:4px 36px}.cheio .perguntas p{font-size:21px}
.feitas .linhas.sim p::before{color:var(--ink)}.feitas{display:block!important}.feitas h3{margin-bottom:6px;font-size:20px;font-weight:500;letter-spacing:-.015em}.feitas .linhas p{padding-top:7px;padding-bottom:7px;font-size:16.5px;font-weight:400;letter-spacing:0;line-height:1.35}
.sugestao b{color:var(--fg);font-weight:500}
.dentros td,.dentros th{padding-top:8px;padding-bottom:8px;font-size:15.5px;vertical-align:top}.dentros .cel{width:33%}.dentros .cel b{float:left;font-weight:500}.dentros .cel span{display:block;margin-left:58px;color:var(--muted)}.dentros .i{color:var(--muted);font-size:19px}.dentros .total td,.dentros .total td:last-child{font-size:19px;color:var(--fg)}
.modulos{position:relative;width:995px;color:#77756f}.modulos svg{position:absolute;inset:0;overflow:visible}
.grupo{position:absolute;left:0;font-size:12px;font-weight:500;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.modulo{position:absolute;overflow:hidden;padding:12px 16px;border-radius:16px;border:1px solid #3a3a3e;background:#151517;color:var(--fg)}.modulo b{display:block;font-size:18px;font-weight:500;letter-spacing:-.015em}.modulo span{display:block;margin-top:4px;font-size:14.5px;line-height:1.32;color:#b5b2ab}.modulo.forte{background:var(--lime);border-color:var(--lime);color:var(--ink)}.modulo.forte span{color:#3A4118}
.modulo.faixa{display:flex;align-items:center;gap:16px}.modulo.faixa span{margin:0}.liga{display:none}
.pagar{display:grid;grid-template-columns:300px 1fr;gap:40px;align-items:stretch}.assinar{display:flex;flex-direction:column;justify-content:center;padding:26px 28px;border-radius:24px;background:var(--ink);color:var(--paper)}.assinar strong{font-size:44px;font-weight:500;letter-spacing:-.04em;white-space:nowrap}.assinar span{margin-top:8px;font-size:17px;line-height:1.4;color:#9A9893}
.assinar em{margin-top:18px;padding-top:14px;border-top:1px solid #2a2a2d;font-style:normal;font-size:16px;line-height:1.4;color:var(--paper)}.entregas b.alto{padding:2px 12px;margin-right:-12px;border-radius:99px;background:var(--lime);color:var(--ink)}
.entregas{display:grid;grid-template-columns:1fr 1fr;gap:0 36px;align-content:center}.entregas>div{display:flex;align-items:baseline;gap:12px;padding:10px 0;border-top:1px solid var(--line)}.entregas i{flex:none;width:28px;font:italic 400 20px/1 var(--serif);color:var(--muted)}.entregas p{flex:1;font-size:17px;font-weight:500}.entregas small{font-weight:400;margin-top:1px}.entregas b{font-size:19px;font-weight:500;white-space:nowrap;font-variant-numeric:tabular-nums}
.entregas.uma{grid-template-columns:1fr}.entregas.uma>div{padding:18px 0}.entregas.uma p{font-size:22px}.entregas.uma small{font-size:16px}.entregas.uma b{font-size:30px;letter-spacing:-.03em}
.caminhos{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}.caminhos>div{padding:26px 26px 30px;border:1px solid var(--line);border-radius:24px}.caminhos>div:first-child{background:var(--ink);border-color:var(--ink);color:var(--paper)}.caminhos h3{font-size:24px;font-weight:500;letter-spacing:-.02em;line-height:1.2}.caminhos p{margin-top:12px;font-size:18px;line-height:1.45;color:var(--muted)}.caminhos>div:first-child p{color:#B5B2AB}
small{display:block;margin-top:3px;font-size:.88em;color:var(--muted)}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
td,th{padding:10px 0;border-top:1px solid var(--line);text-align:left;font-size:17px;line-height:1.35;vertical-align:baseline}
td+td,th+th{padding-left:22px}th{border-top:0;color:var(--muted);font-size:15px;font-weight:500}
.i{width:34px;font:italic 400 21px/1 var(--serif);color:var(--lime)}.forte{font-weight:500}.diz,.q{color:var(--muted)}.n{text-align:right;white-space:nowrap}
.mes td{padding-top:15px;padding-bottom:15px;font-size:20px}
.total td{padding-top:15px;border-top-color:var(--fg);font-size:23px;font-weight:500;letter-spacing:-.02em}.total .diz,.total .q{font-size:17px;font-weight:400;letter-spacing:0}.total td:last-child,.mes .total .n{color:var(--lime)}
.nota{font-size:16px;line-height:1.5;color:var(--muted)}.fim{padding-top:18px;border-top:1px solid var(--line)}
.perguntas{display:grid;grid-template-columns:1fr 1fr;gap:6px 48px}.perguntas>div{display:flex;gap:18px;padding:18px 0 12px;border-top:1px solid var(--line)}.perguntas i{flex:none;width:32px;font:italic 400 24px/1.1 var(--serif);color:var(--muted)}.perguntas p{font-size:20px;line-height:1.3;font-weight:500;letter-spacing:-.015em}.perguntas small{font-size:16px;font-weight:400;letter-spacing:0;margin-top:6px}
.barra{position:fixed;left:50%;bottom:20px;z-index:5;transform:translateX(-50%);display:flex;align-items:center;gap:6px;padding:6px;border-radius:999px;background:var(--ink);border:1px solid #3a3a3e;box-shadow:0 8px 28px rgba(10,10,11,.45)}
.barra button{min-height:46px;min-width:46px;padding:0 20px;border:0;border-radius:999px;background:transparent;color:var(--paper);font:500 16px var(--sans);cursor:pointer;white-space:nowrap}
.barra button:hover{background:#222225}.barra button:focus-visible{outline:2px solid var(--lime);outline-offset:2px}.barra .p{background:var(--lime);color:var(--ink)}.barra .p:hover{background:#e4f97a}
.barra span{min-width:56px;text-align:center;color:#9A9893;font-size:15px;font-variant-numeric:tabular-nums}
.um-a-um .so-ler,body:not(.um-a-um) .so-mostrar{display:none}
@media screen{
body.um-a-um{padding:0;height:100vh;overflow:hidden;display:grid;place-items:center;background:var(--bg)}
.um-a-um .slide{display:none;margin:0}.um-a-um .slide.agora{display:flex}
.um-a-um .barra{opacity:0;transition:opacity .2s}.um-a-um.mexeu .barra,.um-a-um .barra:focus-within{opacity:1}
}
@media screen and (max-width:700px){
body:not(.medir):not(.um-a-um){padding:0 0 92px}
:is(body:not(.medir):not(.um-a-um)) :is(.slide){zoom:1;width:auto;height:auto;margin:0;padding:22px 22px 40px}
:is(body:not(.medir):not(.um-a-um)) :is(.dentro){zoom:1;gap:24px}
:is(body:not(.medir):not(.um-a-um)) :is(.cima img){height:34px}
:is(body:not(.medir):not(.um-a-um)) :is(.corpo){padding-top:34px}
:is(body:not(.medir):not(.um-a-um)) :is(h2,.cheio h2){font-size:38px}
:is(body:not(.medir):not(.um-a-um)) :is(.cheio h2 em){display:block;margin-left:0}
:is(body:not(.medir):not(.um-a-um)) :is(h1){font-size:58px}
:is(body:not(.medir):not(.um-a-um)) :is(.frase h2){font-size:34px}
:is(body:not(.medir):not(.um-a-um)) :is(.colunas,.perguntas){grid-template-columns:1fr}
:is(body:not(.medir):not(.um-a-um)) :is(.numeros){grid-auto-flow:row;gap:20px}
:is(body:not(.medir):not(.um-a-um)) :is(.numeros strong){font-size:36px}
:is(body:not(.medir):not(.um-a-um)) :is(.fases tr){display:grid;grid-template-columns:34px 1fr auto;padding:12px 0;border-top:1px solid var(--line)}
:is(body:not(.medir):not(.um-a-um)) :is(.fases td){border:0;padding:0}
:is(body:not(.medir):not(.um-a-um)) :is(.fases .diz){grid-row:2;grid-column:2/-1;margin-top:3px;font-size:15px}
:is(body:not(.medir):not(.um-a-um)) :is(.fases .q){display:none}
:is(body:not(.medir):not(.um-a-um)) :is(.perguntas.tres,.pagar,.entregas,.caminhos){grid-template-columns:1fr;gap:0}
:is(body:not(.medir):not(.um-a-um)) :is(.pagar,.caminhos){gap:18px}
:is(body:not(.medir):not(.um-a-um)) :is(.entregas b.alto){margin-right:0}
:is(body:not(.medir):not(.um-a-um)) :is(.modulos){width:auto;height:auto!important;display:grid;gap:10px}
:is(body:not(.medir):not(.um-a-um)) :is(.modulos svg,.grupo,.dentros thead){display:none}
:is(body:not(.medir):not(.um-a-um)) :is(.modulo){position:static;width:auto!important;height:auto!important;display:block}
:is(body:not(.medir):not(.um-a-um)) :is(.liga){display:block;margin-top:6px;color:inherit;opacity:.75;font-size:14px}
:is(body:not(.medir):not(.um-a-um)) :is(.dentros tr){display:grid;grid-template-columns:34px 1fr auto;padding:12px 0;border-top:1px solid var(--line)}
:is(body:not(.medir):not(.um-a-um)) :is(.dentros td){border:0;padding:0;width:auto}
:is(body:not(.medir):not(.um-a-um)) :is(.dentros td:nth-child(3)){display:none}
:is(body:not(.medir):not(.um-a-um)) :is(.dentros td:last-child){grid-row:1;grid-column:3}
:is(body:not(.medir):not(.um-a-um)) :is(.dentros .cel){grid-column:2/-1;margin-top:5px}
:is(body:not(.medir):not(.um-a-um)) :is(.dentros .total td:nth-child(4),.dentros .total td:nth-child(5)){display:none}
:is(body:not(.medir):not(.um-a-um)) :is(.mes td,.mes th){font-size:14px;padding:10px 0 10px 8px}
:is(body:not(.medir):not(.um-a-um)) :is(.mes td:first-child,.mes th:first-child){padding-left:0}
.barra button{padding:0 15px}
}
@page{size:A4 landscape;margin:0}
@media print{html{background:none}body{padding:0;display:block}.barra{display:none}.slide{zoom:1!important;display:flex!important;width:100vw;height:100vh;margin:0;break-after:page;break-inside:avoid}.slide:last-of-type{break-after:auto}}`;

// Runs in the client's browser. Without it the slides still read, one under the other.
const JS = `(function(){var B=document.body,S=[].slice.call(document.querySelectorAll('.slide')),i=0,t;
var conta=document.getElementById('conta');
function cabe(){B.classList.add('medir');var um=B.classList.contains('um-a-um');B.classList.remove('um-a-um');B.style.setProperty('--s',1);S.forEach(function(s){var c=s.querySelector('.corpo'),d=s.querySelector('.dentro'),z=1;d.style.setProperty('--z',1);var cs=getComputedStyle(c),alt=c.getBoundingClientRect().height-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);while(z>.5&&d.getBoundingClientRect().height>alt+.5){z=Math.round((z-.02)*100)/100;d.style.setProperty('--z',z)}});if(um)B.classList.add('um-a-um');B.classList.remove('medir')}
function medida(){var w=innerWidth,h=innerHeight,s=B.classList.contains('um-a-um')?Math.min(w/1123,h/794):Math.min(1.25,(w-40)/1123);B.style.setProperty('--s',Math.max(.2,s))}
function mostra(n){i=Math.max(0,Math.min(S.length-1,n));S.forEach(function(s,k){s.classList.toggle('agora',k===i)});conta.textContent=(i+1)+' / '+S.length;B.dataset.theme=S[i].dataset.theme}
function perto(){var m=0,d=1e9;S.forEach(function(s,k){var a=Math.abs(s.getBoundingClientRect().top);if(a<d){d=a;m=k}});return m}
function apresentar(){mostra(perto());B.classList.add('um-a-um');medida();mexeu();var r=document.documentElement.requestFullscreen;if(r)r.call(document.documentElement).catch(function(){})}
function sair(){if(!B.classList.contains('um-a-um'))return;B.classList.remove('um-a-um');medida();S[i].scrollIntoView();if(document.fullscreenElement)document.exitFullscreen()}
function mexeu(){B.classList.add('mexeu');clearTimeout(t);t=setTimeout(function(){B.classList.remove('mexeu')},2200)}
document.addEventListener('click',function(ev){var b=ev.target.closest('[data-f]');if(b){({apresentar:apresentar,pdf:function(){print()},antes:function(){mostra(i-1)},depois:function(){mostra(i+1)},sair:sair})[b.dataset.f]();return}if(B.classList.contains('um-a-um'))mostra(i+(ev.clientX<innerWidth*.3?-1:1))});
document.addEventListener('keydown',function(ev){if(!B.classList.contains('um-a-um'))return;var k=ev.key;if(ev.target.closest('button')&&(k===' '||k==='Enter'))return;if(k==='ArrowRight'||k==='PageDown'||k===' '||k==='Enter')mostra(i+1);else if(k==='ArrowLeft'||k==='PageUp')mostra(i-1);else if(k==='Home')mostra(0);else if(k==='End')mostra(S.length-1);else if(k==='Escape')sair();else return;ev.preventDefault()});
var x0=null;document.addEventListener('touchstart',function(ev){x0=ev.touches[0].clientX},{passive:true});document.addEventListener('touchend',function(ev){if(x0===null||!B.classList.contains('um-a-um'))return;var d=ev.changedTouches[0].clientX-x0;x0=null;if(Math.abs(d)>50)mostra(i+(d<0?1:-1))});
document.addEventListener('mousemove',mexeu);document.addEventListener('fullscreenchange',function(){if(!document.fullscreenElement)sair();medida()});addEventListener('resize',medida);
mostra(0);cabe();medida();if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){cabe();medida()})})();`;

function html(config, payment, { data = '' } = {}) {
  const l = slides(config, payment, { data });
  const letra = (familia, nome, resto) => (dentroDe(nome, 'font/woff2') ? `@font-face{font-family:'${familia}';src:url(${dentroDe(nome, 'font/woff2')}) format('woff2');font-display:swap;${resto}}` : '');
  const logo = dentroDe('logo.png', 'image/png');
  const um = (s, i) => { const h = s.capa ? 'h1' : 'h2'; return `<section class="slide ${s.capa ? 'capa' : ''} ${s.frase ? 'frase' : ''} ${s.cheio ? 'cheio' : ''}" data-theme="${s.tema}"><div class="cima">${logo ? `<img src="${logo}" alt="YourLab" />` : '<b>YourLab</b>'}<span>${String(i + 1).padStart(2, '0')} / ${String(l.length).padStart(2, '0')}</span></div><div class="corpo"><div class="dentro"><p class="sobre">${e(s.sobre)}</p><${h}>${e(s.a)}${s.b ? `<em>${e(s.b)}</em>` : ''}</${h}>${s.corpo}</div></div></section>`; };
  return `<!DOCTYPE html>
<html lang="pt-PT"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>${e(config.projectName)}, proposta comercial</title><style>${letra('Inter Tight', 'sans.woff2', 'font-weight:100 900')}${letra('Instrument Serif', 'serif.woff2', 'font-style:italic;font-weight:400')}${CSS}</style></head>
<body>${l.map(um).join('\n')}
<nav class="barra" aria-label="Proposta"><button type="button" class="p so-ler" data-f="apresentar">Apresentar</button><button type="button" class="so-ler" data-f="pdf">Guardar em PDF</button><button type="button" class="so-mostrar" data-f="antes" aria-label="Anterior">‹</button><span id="conta" class="so-mostrar" aria-live="polite"></span><button type="button" class="so-mostrar" data-f="depois" aria-label="Seguinte">›</button><button type="button" class="so-mostrar" data-f="sair">Sair</button></nav>
<script>${JS}</script></body></html>`;
}

module.exports = { html, slides, dinheiro, nomeFase, partido, partes, modulos, manutencao };
