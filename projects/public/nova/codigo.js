/**
 * Desenho, nível 4: o código, para se ler. As classes e as funções de cada ficheiro, em qualquer
 * linguagem, com uma frase que diz o que cada uma faz; e o mesmo em diagrama, que se guarda.
 *
 * O que há dentro lê-o o servidor (lib/code-outline.js). A frase vem do comentário que está no código,
 * da IA (lib/code-notes.js) ou de uma pessoa, e diz-se sempre de quem é.
 */
/* eslint-disable no-unused-vars, no-undef */
const COD = { pid: '', b: '', path: '', s: -1, modo: 'ler', nivel: [], pastas: {}, texto: {}, ix: null, raw: null, erro: '', aLer: false, corre: null, casa: null, chave: '' };
const TIPO_CODIGO = { class: 'classe', object: 'objecto', route: 'rota', method: 'método', function: 'função' };
const DE_QUEM = { ia: 'dito pela IA', pessoa: 'escrito à mão' };
const nomeDe = (p) => p.split('/').pop();
const pastaDe = (p) => p.split('/').slice(0, -1).join('/');

/** Lê o código uma vez, e deixa-o pronto a perguntar. */
async function abrirCodigo(outraVez = false) {
  const { pid } = S;
  if (COD.aLer) return;
  Object.assign(COD, { aLer: true, erro: '' });
  if (outraVez) { esquecer('codigo'); COD.texto = {}; }
  try {
    await comQuadro();
    const raw = S.d.codigo || await api(`${Q()}/workspace/code-index${outraVez ? '?refresh=1' : ''}`);
    if (pid === S.pid) { S.d.codigo = raw; Object.assign(COD, { raw, ix: window.CodeBlocks.open(raw) }); }
  } catch (e) { COD.erro = dito(e); }
  COD.aLer = false;
  desenhar();
}
const blocosComCodigo = () => N().blocos.filter((b) => !DE_FORA.includes(b.tipo) && b.ficheiros.length);
const codigoDe = () => { const b = bloco(COD.b); return b ? b.ficheiros.map((path) => ({ path })) : null; };
const estaEm = (path, onde) => !onde || onde.some((x) => { const p = x.path.replace(/^\.?\/+|\/+$/g, ''); return path === p || path.startsWith(`${p}/`); });
const ficheirosAqui = () => COD.ix.files.filter((f) => !f.test && estaEm(f.path, codigoDe()));
/** Por explicar pela IA. `soFalta`: um comentário no código já chega, e não se paga outra vez. */
const semFrase = (f, soFalta = false) => f.symbols.filter((x) => x.o !== 'pessoa' && (x.old || (soFalta ? !x.d : !x.o))).length;

/** Abre o código de um bloco do desenho. É o que faz «Ver o código» em todo o lado. */
async function explorarCodigo(b) {
  if (!b.ficheiros.length) throw new Error('Diga primeiro onde está o código deste bloco.');
  Object.assign(COD, { pid: S.pid, b: b.id, path: '', s: -1, modo: 'ler', nivel: [] });
  S.cg = '';
  await ir({ pag: 'Desenho', sub: '', lente: 'codigo', pai: '', sel: '', comp: null, vista: 'guiado', dq: '' });
}
const abrirFuncao = (path, s = -1) => () => { S.cg = ''; Object.assign(COD, { path, s, modo: 'ler' }); if (s >= 0) lerTextoCodigo(path); if (codigoDe() && !estaEm(path, codigoDe())) COD.b = ''; COD.pastas[pastaDe(path)] = true; desenhar(); (document.querySelector('.cod-linha[aria-expanded=true]') || document.querySelector('.cod-aberto'))?.scrollIntoView({ block: 'nearest' }); };

// ---- ler -------------------------------------------------------------------------------
const quemDisse = (x) => (x.d ? `<small>${x.old ? 'O código mudou depois desta frase' : DE_QUEM[x.o] || 'do comentário no código'}</small>` : '');
const fraseCodigo = (x) => (x.d ? `<span class="cod-faz">${h(x.d)}</span>` : '<span class="cod-faz m">Ainda ninguém disse o que faz.</span>');
/** O texto do ficheiro, ou só as linhas à volta da função quando ele é enorme. */
async function lerTextoCodigo(path) {
  if (COD.texto[path] && !COD.texto[path].truncated) return;
  const f = COD.ix.files.find((x) => x.path === path);
  const x = f?.symbols[COD.s];
  COD.texto[path] = await api(`${Q()}/repository/file?path=${encodeURIComponent(path)}${x ? `&line=${x.l}&end=${x.e}` : ''}`).catch((e) => ({ erro: e.message }));
  desenhar();
}
function linhasDoCodigo(f, x) {
  const t = COD.texto[f.path];
  if (!t) return '<p class="m">A abrir o código…</p>';
  if (t.erro) return `<p class="m">${h(t.erro)}</p>`;
  const de = t.firstLine || 1;
  const l = t.content.split('\n').slice(x.l - de, Math.min(x.e, x.l + 400) - de + 1);
  const recuo = Math.min(...l.filter((y) => y.trim()).map((y) => y.match(/^\s*/)[0].length), 99);
  return `<pre class="cod-texto" tabindex="0">${l.map((y, i) => `<span data-n="${x.l + i}">${h(y.slice(recuo)) || ' '}</span>`).join('')}</pre>${x.e > x.l + 400 ? `<p class="m">Mostro as primeiras 400 linhas de ${x.e - x.l + 1}.</p>` : ''}`;
}
const fontePara = (f, x) => [{ path: f.path, ...(x ? { label: x.k === 'route' ? x.n : `${x.n}()` } : {}) }];
/** Quem chama, e quem é chamado: cada um leva lá. */
function vizinhos(f, x, abrir = abrirFuncao) {
  const { uses, usedBy } = COD.ix.neighbours(fontePara(f, x));
  const chip = (y) => { const g = COD.ix.files.find((z) => z.path === y.path); const s = g ? g.symbols.findIndex((z) => z.n === y.name && z.l === y.line) : -1; return bt(s >= 0 ? `${y.name}${y.path === f.path ? '' : `, em ${nomeDe(y.path)}`}` : nomeDe(y.path), abrir(y.path, s), 'k', `title="${h(y.path)}"`); };
  const l = (t, v) => { const unicos = [...new Map(v.map((y) => [`${y.path}|${y.name}`, y])).values()]; return unicos.length ? `<div class="cod-viz"><b>${t}</b><span class="fila junta">${unicos.slice(0, 12).map(chip).join('')}${unicos.length > 12 ? `<span class="m">e mais ${unicos.length - 12}</span>` : ''}</span></div>` : ''; };
  return l(x ? 'Chama' : 'Usa', uses) + l(x ? 'É chamada por' : 'É usado por', usedBy);
}
const chaveCodigo = (f, s) => { const nome = (i) => { const x = f.symbols[i]; return x.p === undefined ? x.n : `${nome(x.p)}.${x.n}`; }; const eu = nome(s); const n = f.symbols.slice(0, s).filter((_, i) => nome(i) === eu).length; return n ? `${eu}#${n + 1}` : eu; };
/** Junta ao que já se leu o que o servidor acabou de guardar, pela ordem das funções. */
function porFrases(r) {
  const f = COD.raw.files.find((x) => x.path === r.path);
  if (!f) return;
  if (r.d) Object.assign(f, { d: r.d, o: r.o });
  if (r.symbols.length !== f.symbols.length) { COD.velho = true; return; }
  r.symbols.forEach((y, i) => { const x = f.symbols[i]; for (const k of ['d', 'o', 'old', 'c']) if (y[k]) x[k] = y[k]; else delete x[k]; });
  window.BlockExplorer?.forget(S.pid);
}
const corrigirFrase = (f, s) => () => janela(`O que faz «${s < 0 ? nomeDe(f.path) : f.symbols[s].n}»?`, [{ id: 'faz', nome: 'Numa frase, para quem não programa', tipo: 'texto', linhas: 2, padrao: '', valor: (s < 0 ? f : f.symbols[s]).d || '', ajuda: 'Comece por um verbo. Exemplo: guarda a hora, se ainda estiver livre. Em branco volta ao que o código diz.' }], async (v) => {
  const r = await api(`${Q()}/nova/codigo/corrigir`, { method: 'POST', body: { ficheiro: f.path, chave: s < 0 ? '' : chaveCodigo(f, s), faz: v.faz } });
  if (s < 0 && !r.ficheiro.d) delete f.d;
  porFrases(r.ficheiro);
  desenhar();
});
/** Uma função: o nome, o que recebe e o que faz. Aberta, mostra o código e a quem se liga. */
function linhaFuncao(f, s) {
  const x = f.symbols[s];
  const aberta = COD.s === s;
  const dentro = f.symbols.map((y, i) => [y, i]).filter(([y]) => y.p === s);
  const [verbo, ...resto] = x.k === 'route' ? x.n.split(' ') : [];
  return `<div class="cod-f"><button type="button" class="cod-linha" aria-expanded="${aberta}" ${faz(() => { COD.s = aberta ? -1 : s; if (!aberta) lerTextoCodigo(f.path); desenhar(); })}><code>${x.k === 'route' ? `<i>${h(verbo)}</i> ${h(resto.join(' '))}` : `<b>${h(x.n)}</b>${x.a !== undefined ? `<span>(${h(x.a)})</span>` : ''}`}</code>${fraseCodigo(x)}</button>
${aberta ? `<div class="cod-dentro">${x.d ? `<p class="m">${quemDisse(x)}${x.c && x.o ? ` <small>O comentário no código diz: ${h(x.c)}</small>` : ''}</p>` : ''}${fioDoCodigo(f.path, x.n, true)}${vizinhos(f, x)}${linhasDoCodigo(f, x)}<div class="fila">${semFrase({ symbols: [x] }) ? bt('Explicar com a IA', () => explicarFicheiros([f]), 's') : ''}${bt('Corrigir a frase', corrigirFrase(f, s))}${dentro.length ? bt('Ver em diagrama', () => { Object.assign(COD, { modo: 'desenho', nivel: [{ nome: nomeDe(f.path), de: [{ path: f.path }] }, { nome: x.n, de: fontePara(f, x) }] }); desenhar(); }) : ''}${bt('Pedir uma mudança aqui', async () => { const t = await criarTarefa({ titulo: `Mudar ${x.n}`, texto: `${f.path}, linhas ${x.l} a ${x.e}${x.d ? `\n\nHoje: ${x.d}` : ''}` }); ir({ pag: 'Trabalho', tarefa: t.id }); })}</div>${dentro.length ? `<p class="m">Tem dentro</p>${dentro.map(([, i]) => linhaFuncao(f, i)).join('')}` : ''}</div>` : ''}</div>`;
}
/** Um ficheiro aberto: para que serve, as classes com os métodos, as rotas e as funções. */
function ficheiroAberto(f) {
  const de = (fn) => f.symbols.map((x, i) => [x, i]).filter(([x]) => x.p === undefined && fn(x)).map(([, i]) => i);
  const caixas = de((x) => ['class', 'object'].includes(x.k));
  const grupo = (t, l) => (l.length ? `<section class="cod-grupo"><h3>${t}, ${l.length}</h3>${l.map((i) => linhaFuncao(f, i)).join('')}</section>` : '');
  const falta = semFrase(f);
  // Uma função aberta dentro de outra abre também a de fora.
  return cartao(`<div class="fila entre"><div>${bt('‹ Ficheiros', () => { COD.path = ''; COD.s = -1; desenhar(); }, 'k so-tel')}<h2>${h(nomeDe(f.path))}</h2><p class="m">${h([f.path, f.lang, conta(f.lines, 'linha', 'linhas')].filter(Boolean).join(', '))}</p></div></div>
<p class="frase">${f.d ? `${h(f.d)} ${quemDisse(f)}` : 'Ainda ninguém disse para que serve este ficheiro.'}</p>
<div class="fila">${falta ? bt(`Explicar com a IA, ${conta(falta, 'função', 'funções')}`, () => explicarFicheiros([f]), 'p', COD.corre ? 'disabled' : '') : ''}${bt('Ver em diagrama', () => { Object.assign(COD, { modo: 'desenho', nivel: [{ nome: nomeDe(f.path), de: [{ path: f.path }] }] }); desenhar(); }, 's')}${bt('Abrir o ficheiro', () => window.BlockExplorer.openCode({ projectId: S.pid, path: f.path }))}${bt('Corrigir a frase', corrigirFrase(f, -1))}</div>
${fioDoCodigo(f.path)}
${vizinhos(f, null)}
${caixas.map((i) => { const x = f.symbols[i]; const m = f.symbols.map((y, k) => [y, k]).filter(([y]) => y.p === i); return `<section class="cod-classe"><p class="m">${x.k === 'object' ? 'Objecto' : 'Classe'}${m.length ? `, ${conta(m.length, 'função', 'funções')}` : ''}</p>${linhaFuncao(f, i)}${COD.s === i ? '' : m.map(([, k]) => linhaFuncao(f, k)).join('')}</section>`; }).join('')}
${grupo('Rotas', de((x) => x.k === 'route'))}${grupo('Funções', de((x) => ['function', 'method'].includes(x.k)))}
${f.symbols.length ? '' : '<p>Este ficheiro não tem funções nem classes com nome.</p>'}`, 'cod-aberto');
}
function listaDeFicheiros(fs) {
  const pastas = new Map();
  for (const f of fs) pastas.set(pastaDe(f.path), [...(pastas.get(pastaDe(f.path)) || []), f]);
  const outros = lista(COD.raw.paths).filter((p) => estaEm(p, codigoDe()) && !/\.(png|jpe?g|gif|webp|ico|svg|woff2?|ttf|otf|mp[34]|pdf|zip|lock|map|db)$/i.test(p) && !p.split('/').some((x) => x.startsWith('.')));
  return cartao(`<div class="req-grupos">${[...pastas].sort(([a], [b]) => (a < b ? -1 : 1)).map(([p, l]) => { const aberta = COD.pastas[p] ?? fs.length <= 60; return `<button type="button" class="req-grupo" aria-expanded="${aberta}" ${faz(() => { COD.pastas[p] = !aberta; desenhar(); })}><span>${h(p || 'Na raiz')}</span><small>${l.length}</small></button>${aberta ? l.map((f) => `<button type="button" class="req-item cod-item" ${f.path === COD.path ? 'aria-current="true"' : ''} ${faz(abrirFuncao(f.path))}><span><b>${h(nomeDe(f.path))}</b><small>${h(f.d ? curto(f.d, 90) : f.symbols.length ? conta(f.symbols.length, 'função', 'funções') : 'sem funções')}</small></span><small>${f.symbols.length || ''}</small></button>`).join('') : ''}`; }).join('') || '<p>Não há código neste sítio.</p>'}</div>${outros.length ? `<details class="req-mais"><summary>Outros ficheiros: ${outros.length}</summary><div class="w">${outros.slice(0, 200).map((p) => bt(p, () => window.BlockExplorer.openCode({ projectId: S.pid, path: p }))).join('')}</div></details>` : ''}`, 'req-lista cod-lista');
}
/** Procurar pelo nome ou pelo que a frase diz: «quem é que guarda a hora?». */
function achados(fs) {
  const limpo = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const ps = limpo(S.cg).split(/\s+/).filter(Boolean);
  const l = fs.flatMap((f) => f.symbols.map((x, i) => [f, x, i])).filter(([f, x]) => { const t = limpo(`${x.n} ${x.d} ${f.path}`); return ps.every((p) => t.includes(p)); });
  l.sort(([, a], [, b]) => Number(limpo(b.n).includes(ps[0])) - Number(limpo(a.n).includes(ps[0])));
  return cartao(`<h3>${l.length ? conta(l.length, 'encontrada', 'encontradas') : 'Nada com estas palavras'}</h3>${l.slice(0, 60).map(([f, x, i]) => `<div class="cod-f"><button type="button" class="cod-linha" ${faz(abrirFuncao(f.path, i))}><code><b>${h(x.n)}</b><span>${h(TIPO_CODIGO[x.k])}, ${h(f.path)}</span></code>${fraseCodigo(x)}</button></div>`).join('')}${l.length > 60 ? '<p class="m">Mostro 60. Escreva mais uma palavra.</p>' : ''}`);
}

// ---- pedir à IA que diga o que cada função faz -------------------------------------------
const pedirTudo = (fs) => { const l = fs.filter((f) => semFrase(f, true)); const n = l.reduce((s, f) => s + semFrase(f, true), 0); return confirmar(`Explicar ${conta(n, 'função', 'funções')}?`, `Estão em ${conta(l.length, 'ficheiro', 'ficheiros')}. As que já têm um comentário ficam com ele. O código das outras vai para a IA que a plataforma já usa, e conta no gasto de IA deste projecto.${n > 500 ? ' São muitas: pode escolher antes uma parte em «De que parte».' : ''} Pode parar a meio: o que já foi dito fica.`, () => { explicarFicheiros(l, true); }, 'Explicar'); };
async function explicarFicheiros(l, soFalta = false) {
  if (COD.corre) throw new Error('A IA já está a explicar. Espere que acabe, ou pare-a.');
  const { pid } = S;
  const eu = { feitos: 0, total: l.length, custo: 0, erro: '', parar: false, falhas: 0, agora: '' };
  COD.corre = eu;
  const vista = () => { if (pid === S.pid && S.pag === 'Desenho' && S.lente === 'codigo' && !document.querySelector('dialog[open]')) desenhar(); };
  vista();
  let proximo = 0;
  const um = async () => {
    while (proximo < l.length && !eu.parar && pid === S.pid) {
      const f = l[proximo]; proximo += 1;
      eu.agora = nomeDe(f.path);
      try {
        for (let faltam = 1; faltam && !eu.parar && pid === S.pid;) {
          const r = await api(`/${encodeURIComponent(pid)}/nova/codigo/explicar`, { method: 'POST', body: { ficheiro: f.path, soFalta } });
          if (pid !== S.pid) return;
          eu.custo += Number(r.custoUsd) || 0;
          porFrases(r.ficheiro);
          faltam = r.disse ? r.faltam : 0;
          vista();
        }
        eu.falhas = 0;
      } catch (e) {
        // Sem chave, sem dinheiro ou sem permissão não vale a pena continuar; uma resposta estragada, sim.
        eu.erro = `${nomeDe(f.path)}: ${dito(e)}`; eu.falhas += 1;
        if ([400, 401, 402, 403, 409].includes(e.status) || eu.falhas > 2) eu.parar = true;
      }
      eu.feitos += 1;
      vista();
    }
  };
  await Promise.all([um(), um(), um()]);
  if (COD.corre === eu) COD.corre = null;
  if (pid !== S.pid) return;
  if (eu.erro) avisar(`Não expliquei tudo. ${eu.erro}`, null, true); else avisar(eu.parar ? 'Parei. O que já foi dito fica.' : `Pronto.${eu.custo ? ` Custou ${eu.custo < 0.01 ? 'menos de um cêntimo' : `${eu.custo.toFixed(2).replace('.', ',')} $`}.` : ''}`);
  if (COD.velho) { COD.velho = false; await abrirCodigo(true); } else vista();
}
const progresso = () => { const c = COD.corre; return c ? `<div class="alerta calma" role="status"><p><b>A IA está a ler ${h(c.agora)}.</b> ${c.total > 1 ? `${c.feitos} de ${c.total} ficheiros.` : ''}</p>${c.total > 1 ? `<progress max="${c.total}" value="${c.feitos}"></progress>` : ''}<div class="fila">${bt(c.parar ? 'A parar…' : 'Parar', () => { c.parar = true; desenhar(); }, 's', c.parar ? 'disabled' : '')}</div></div>` : ''; };

// ---- o mesmo, em diagrama ----------------------------------------------------------------
const nivelAgora = () => { const b = bloco(COD.b); const base = { nome: b?.nome || 'Todo o código', de: codigoDe() || [...new Set(ficheirosAqui().map((f) => f.path.split('/')[0]))].map((path) => ({ path })) }; return [base, ...COD.nivel]; };
/** As caixas de cada classe juntas, três por linha, e as funções soltas por baixo. */
function porClasses(d, grupos) {
  const nos = new Map(window.DiagramLayout.scene(d).nodes.map((n) => [n.id, n]));
  const soltas = d.components.map((c) => c.id).filter((id) => !grupos.some((g) => g.ids.includes(id)));
  const sitio = {};
  let y = 0;
  for (const ids of [...grupos.map((g) => g.ids), soltas]) {
    for (let i = 0; i < ids.length; i += 3) {
      const fila = ids.slice(i, i + 3);
      fila.forEach((id, x) => { sitio[id] = [x * 300, y]; });
      y += Math.max(...fila.map((id) => nos.get(id)?.h || 60)) + 46;
    }
    y += 60;
  }
  d.meta.canvas = { ...d.meta.canvas, positions: sitio };
}
/** O diagrama de um nível, com a frase de cada parte dentro da caixa. */
function diagramaAgora(guardar = false) {
  const l = nivelAgora();
  const [fonte] = l.at(-1).de;
  // Um ficheiro com classes cabe inteiro num só desenho: cada classe à volta das suas funções.
  const feito = (l.at(-1).de.length === 1 && !fonte.label && COD.ix.document(fonte.path)) || COD.ix.inside(l.at(-1).de);
  const d = COD.ix.toDiagram(feito, { title: l.map((x) => x.nome).join(' · ').slice(0, 120), keep: guardar, whole: true });
  if (feito.groups) porClasses(d, feito.groups);
  return { l, feito, d };
}
function emDiagrama() {
  const { l, feito } = diagramaAgora();
  const b = bloco(COD.b);
  const partes = feito.parts.filter((p) => !p.more);
  const porDizer = feito.level === 'functions' && partes.some((p) => !p.said);
  const f = COD.ix.files.find((x) => x.path === l.at(-1).de[0]?.path);
  return cartao(`<nav class="fila junta migalhas" aria-label="Onde está">${l.map((x, i) => (i === l.length - 1 ? `<b>${h(x.nome)}</b>` : `${bt(x.nome, () => { COD.nivel = COD.nivel.slice(0, i); desenhar(); })}<span>›</span>`)).join('')}</nav>
${partes.length ? '<div data-cg-quadro></div>' : '<p>Aqui dentro já não há partes: é o código.</p>'}
<p class="dica">${feito.hidden ? `${feito.hidden} menos ligadas estão juntas numa só caixa. ` : ''}Toque numa caixa para ver o que faz. Toque duas vezes, ou na seta, para a abrir por dentro.</p>
<div class="fila">${partes.length ? bt('Guardar como diagrama do projecto', guardarDoCodigo, 'p') : ''}${porDizer && f ? bt('Explicar com a IA', () => explicarFicheiros([f]), 's', COD.corre ? 'disabled' : '') : ''}${b && !b.pai && partes.length && feito.level !== 'functions' ? bt(`Pôr estas partes no nível 3 de ${b.nome}`, () => pecasDoCodigo(b, l.at(-1).de), 's') : ''}</div>`, 'mesa-c4 em-foco');
}
/** Põe o quadro no sítio, depois de a página se desenhar. */
function ligarCodigo() {
  const sitio = document.querySelector('[data-cg-quadro]');
  if (!sitio) return;
  const { l, feito, d } = diagramaAgora();
  const texto = window.ArchifyDiagram.stringify(d);
  COD.casa = COD.casa || Object.assign(document.createElement('div'), { className: 'casa-quadro' });
  sitio.replaceWith(COD.casa);
  const chave = `${S.pid}|${COD.b}|${l.map((x) => x.nome).join('|')}`;
  if (COD.chave === chave + texto) { COD.placa?.refresh(); return; }
  COD.chave = chave + texto;
  const parte = (id) => feito.parts.find((p) => p.id === id);
  const lugar = (p) => { const [x] = COD.ix.places(p.sources); const f = COD.ix.files.find((y) => y.path === x?.path); return f ? [f, x.line ? f.symbols.findIndex((y) => y.l === x.line && y.n === x.name) : -1] : null; };
  const entrarNele = (id) => { const p = parte(id); COD.nivel = [...COD.nivel, { nome: p.label, de: p.sources }]; desenhar(); };
  COD.placa = window.DiagramCanvas.mount(COD.casa, {
    key: `codigo:${chave}`, text: texto, tall: true,
    opens: (id) => Boolean(parte(id)?.opens), onInside: entrarNele,
    onOpen: (id) => { const x = lugar(parte(id)); if (x) abrirFuncao(x[0].path, x[1])(); },
    panel: (pick, v) => {
      if (!pick) return `<p class="ios-footnote">${conta(feito.parts.length, 'parte', 'partes')}, ${conta(feito.links.length, 'ligação', 'ligações')}, lidas do código.</p>`;
      if (pick.kind === 'edge') { const x = v.diagram.connections[pick.index]; const [a, b] = [parte(x.from), parte(x.to)]; const y = COD.ix.between(a.sources, b.sources); return `<h3>${h(a.label)} usa ${h(b.label)}</h3><p class="ios-footnote">${conta(y.count, 'vez', 'vezes')}${y.names.length ? `: ${h(y.names.slice(0, 20).join(', '))}` : ''}</p>`; }
      const p = parte(pick.id);
      return `<h3>${h(p.label)}</h3><p>${h(p.said || 'Ainda ninguém disse o que faz.')}</p><p class="ios-footnote">${h(p.what)}, ${h(p.size)}</p>${lugar(p) ? `<button type="button" class="btn tiny" data-cgp="ler">Ler o código</button>` : ''}${p.opens ? '<button type="button" class="btn tiny" data-cgp="dentro">Abrir por dentro</button>' : ''}`;
    },
    onPanel: (ev, v) => { const b = ev.type === 'click' && ev.target.closest('[data-cgp]'); if (!b) return; if (b.dataset.cgp === 'dentro') entrarNele(v.pick.id); else { const x = lugar(parte(v.pick.id)); abrirFuncao(x[0].path, x[1])(); } },
  });
}
/** O nível que está à vista passa a ser um ficheiro do projecto. Se já lá estava, mostra-se o que mudou. */
async function guardarDoCodigo() {
  const { l, d } = diagramaAgora(true);
  const nome = l.map((x) => x.nome).join('-').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);
  const path = `yourlab/diagrams/codigo-${nome}.json`;
  const antes = await lerFicheiro(path).catch(() => null);
  const ha = Boolean(antes?.content);
  await abrirQuadro(path, { titulo: d.meta.title, content: window.ArchifyDiagram.stringify(d), sha: ha ? antes.sha : '', antes: ha ? antes.content : '', notas: [ha ? 'Este diagrama já existia. Guardar troca-o por este, lido agora do código.' : 'Lido do código, com o que cada parte faz. Pode arrumá-lo e mudar os nomes antes de guardar.'] });
}
/** As pastas e os ficheiros de uma aplicação passam a peças dela, com a frase e as ligações que o código mostra. */
async function pecasDoCodigo(b, de = b.ficheiros.map((path) => ({ path }))) {
  if (!COD.ix || COD.raw !== S.d.codigo) await abrirCodigo();
  if (!COD.ix) throw new Error(COD.erro || 'Não consegui ler o código.');
  const feito = COD.ix.inside(de);
  const partes = feito.parts.filter((p) => !p.more);
  if (!partes.length) throw new Error(`Não encontrei código em ${b.ficheiros.join(', ')}.`);
  const nome = (p) => (/\.\w+$/.test(p.label) ? p.label.replace(/\.\w+$/, '') : p.label);
  return confirmar(`Criar ${conta(partes.length, 'peça', 'peças')} em «${b.nome}»?`, `${partes.map(nome).join(', ')}. Vêm com a pasta, com as ligações que o código mostra e com a frase de quem já a tem. Uma pasta nem sempre é uma peça: junte e mude os nomes à vontade.`, async () => {
    const ids = new Set(partes.map((p) => p.id));
    await mudar('blocos_importar', { blocos: partes.map((p) => ({ id: p.id, nome: nome(p), frase: curto(p.said, 200), tipo: 'peca', pai: b.id, ficheiros: p.sources.map((x) => x.path) })), ligacoes: feito.links.filter((x) => ids.has(x.from) && ids.has(x.to)).map((x) => ({ de: x.from, para: x.to, frase: x.label.replace(' · ', ' ') || 'usa o código', tipo: 'importa' })) });
    document.getElementById('janela').close();
    await ir({ pag: 'Desenho', sub: '', lente: 'apps', pai: b.id, sel: '', comp: null, vista: 'guiado' });
  }, 'Criar');
}

// ---- a página ----------------------------------------------------------------------------
function paginaCodigo() {
  if (COD.pid !== S.pid) Object.assign(COD, { pid: S.pid, b: '', path: '', s: -1, modo: 'ler', nivel: [], pastas: {}, texto: {}, ix: null, raw: null, erro: '', chave: '' });
  if (!ligada()) return cartao(`<h2>Falta ligar o código</h2><p>Ligue o repositório deste projecto, e aqui vê as classes e as funções dele.</p>${bt('Ligar em Definições', () => ir({ pag: 'Definições', tab: 'Projecto' }), 'p')}`);
  if (COD.erro) return cartao(`<h2>Não consegui ler o código</h2><p>${h(COD.erro)}</p>${bt('Tentar outra vez', () => abrirCodigo(true), 'p')}`);
  if (!COD.ix || COD.raw !== S.d.codigo) { if (!COD.aLer) setTimeout(() => abrirCodigo(), 0); return cartao('<p class="espera">A ler o código do repositório. Num projecto grande leva uns segundos.</p>'); }
  const fs = ficheirosAqui();
  const n = fs.reduce((s, f) => s + f.symbols.length, 0);
  const falta = fs.reduce((s, f) => s + semFrase(f, true), 0);
  const porLingua = [...fs.reduce((m, f) => m.set(f.lang || 'outra', (m.get(f.lang || 'outra') || 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
  const f = fs.find((x) => x.path === COD.path);
  const modo = (k, t) => `<button type="button" class="t" aria-pressed="${COD.modo === k}" ${faz(() => { COD.modo = k; if (k === 'desenho' && !COD.nivel.length && f) COD.nivel = [{ nome: nomeDe(f.path), de: [{ path: f.path }] }]; desenhar(); })}>${t}</button>`;
  return `${cartao(`<div class="fila entre"><div><h2>O que faz o código</h2><p class="m">${conta(fs.length, 'ficheiro', 'ficheiros')}, ${conta(n, 'classe ou função', 'classes e funções')}. ${porLingua.map(([l, c]) => `${h(l)} ${c}`).join(', ')}.${COD.raw.truncated ? ' O repositório é maior: li os primeiros.' : ''}</p></div><div class="vistas" role="group" aria-label="Como ver">${modo('ler', 'Ler')}${modo('desenho', 'Diagrama')}</div></div>
<div class="fila cod-topo"><label class="campo">De que parte<select class="i" data-m="cg-bloco"><option value="">Todo o código</option>${blocosComCodigo().map((b) => `<option value="${h(b.id)}" ${b.id === COD.b ? 'selected' : ''}>${h(b.pai ? `${bloco(b.pai)?.nome} › ${b.nome}` : b.nome)}</option>`).join('')}</select></label><label class="campo">Procurar uma função<input class="i" type="search" data-m="cg" value="${h(S.cg || '')}" placeholder="Um nome, ou o que ela faz" /></label></div>
${COD.corre ? progresso() : `<div class="fila">${falta ? bt(`Explicar com a IA o que falta, ${falta}`, () => pedirTudo(fs), COD.b ? 'p' : 's') : ''}${bt('Ler o código de novo', () => { avisar('A ler o código…'); return abrirCodigo(true); }, 'k')}</div>`}`, 'completo em-foco-topo')}
${COD.modo === 'desenho' ? emDiagrama() : S.cg ? achados(fs) : `<div class="reqs cod em-foco ${f ? 'com-aberto' : ''}">${listaDeFicheiros(fs)}${f ? ficheiroAberto(f) : cartao('<h2>Escolha um ficheiro</h2><p>Vê as classes e as funções dele, com o que cada uma faz. Toque numa função para ler o código, e ver quem a chama.</p>')}</div>`}`;
}
