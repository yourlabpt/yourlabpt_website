/**
 * From what the code says (lib/ler-codigo.js) to the project's drawings: context, applications, the
 * parts of each one, and which part keeps each promise. And a page that says it all in numbers.
 *
 * A drawing somebody already made is the starting point, not a thing to throw away: ids, names,
 * sentences and links between diagrams stay while the code they speak of exists. What goes in is what
 * the code has and the drawing lacks; what goes out is what the drawing has and the code lost.
 * Nothing here writes: it returns files, and what changes in words a person can say yes to.
 */
const { arquitecturas, desenhoDoRepo } = require('./nova-trazer');
const { idDe } = require('./ler-codigo');
const Fio = require('../public/nova/fio');

const lista = (v) => (Array.isArray(v) ? v : []);
const chave = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const curto = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : s; };
const DE_FORA = new Set(['external', 'person', 'cloud']);
const TIPO = { base: 'database', backend: 'backend', frontend: 'frontend', guioes: 'backend', biblioteca: 'backend' };
const POR_DIZER = /^\d+ (rotas?|tabelas?|ficheiros?)(, \d+ (tabelas?|ficheiros?))?$/;
const fontes = (l) => l.map((path) => ({ path, label: 'código' }));
const doMundo = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;

/** O que já está desenhado, na forma que `lerCodigo` aceita como ponto de partida. */
function jaDesenhado(snapshot) {
  if (!arquitecturas(snapshot || {}).length) return { niveis: [], aplicacoes: [] };
  const { niveis } = desenhoDoRepo(snapshot);
  const apps = niveis.find((n) => n.qual === 'aplicacoes');
  // «12 rotas, 3 tabelas» é o que se escreve enquanto ninguém disse o que a parte é: não conta como dito.
  const parte = (c) => ({ id: c.id, nome: c.label, frase: POR_DIZER.test(c.sublabel || '') ? '' : c.sublabel || '', fontes: lista(c.sources).map((s) => s.path), tipo: c.type === 'database' ? 'base' : /^arranque$/.test(c.id) || /camada de entrada/i.test(c.explanation || '') ? 'arranque' : c.id === 'comum' || /partilhada/i.test(c.explanation || '') ? 'partilhada' : 'modulo', mais: c });
  return { niveis, aplicacoes: lista(apps?.diagrama.components).filter((c) => lista(c.sources).length).map((c) => ({ ...parte(c), partes: lista(niveis.find((n) => n.qual === 'partes' && chave(n.dono) === chave(c.label))?.diagrama.components).filter((x) => lista(x.sources).length).map(parte) })) };
}

/** «liga ao calendário · 29»: a frase, sem o número que muda a cada leitura. */
const semNumero = (t) => String(t || '').replace(/\s*·\s*\d+$/, '');
const comNumero = (t, n) => (n ? `${semNumero(t)} · ${n}` : String(t || ''));

/** As setas que se desenham entre partes: as fortes, e a maior de cada uma. As de que quase todas precisam ficam de fora, e diz-se. */
function setasDe(partes, usos) {
  const ids = new Set(partes.map((p) => p.no)); const dentro = usos.filter((m) => ids.has(m.de) && ids.has(m.para) && m.n);
  const por = new Map(partes.map((p) => [p.no, p]));
  const quantas = new Map(); for (const m of dentro) quantas.set(m.para, (quantas.get(m.para) || 0) + 1);
  const deTodos = partes.length > 5 ? partes.filter((p) => p.tipo !== 'modulo' && (quantas.get(p.no) || 0) >= partes.length * 0.5) : [];
  const fora = new Set(deTodos.map((p) => p.no));
  const l = dentro.filter((m) => !fora.has(m.para) && por.get(m.de).tipo !== 'arranque' && !fora.has(m.de)).sort((a, b) => b.n - a.n);
  const maior = new Set(); const vistas = new Set(); for (const m of l) if (!vistas.has(m.de)) { vistas.add(m.de); maior.add(m); }
  let minimo = 2; const maximo = Math.max(6, Math.round(partes.length * 1.3)); while (l.filter((m) => m.n >= minimo).length > maximo) minimo += 1;
  return { setas: l.filter((m) => m.n >= minimo || maior.has(m)), minimo, deTodos };
}

/**
 * @param leitura     o que `lerCodigo` devolveu, com os nomes que a IA ou uma pessoa deu
 * @param snapshot    a última leitura de yourlab/ e openspec/
 * @param nome        o projecto
 * @param pessoas     quem o usa, se já se sabe: [{ nome, frase }]
 * @param frases      { 'app/parte>app/parte': 'o que uma pede à outra' }
 */
function desenhar({ leitura, snapshot = {}, indice = null, nome = 'O sistema', pessoas = [], frases = {}, hoje = '' }) {
  const { niveis } = jaDesenhado(snapshot);
  const nivel = (q) => niveis.find((n) => n.qual === q);
  const existentes = new Set(lista(snapshot.diagrams).map((d) => d.file));
  const ficheiros = []; const porConfirmar = []; const mudou = { entram: [], saem: [], mudam: [], setas: { entram: 0, saem: 0 } };
  const guardar = (path, d) => ficheiros.push({ path, content: `${JSON.stringify(d, null, 2)}\n` });
  const meta = (antes, title, subtitle, mais = {}) => ({ title, subtitle, output: 'diagrama.html', locale: 'pt-PT', quality_profile: 'standard', ...antes, ...mais });
  const registar = (onde, antes, agora) => {
    const a = new Map(lista(antes).map((c) => [c.id, c]));
    for (const c of agora) { const v = a.get(c.id); if (!v) { if (!mudou.entram.some((x) => x.nome === c.label && x.deFora) && !(c.type === 'database' && mudou.entram.some((x) => x.nome === c.label))) mudou.entram.push({ nome: c.label, onde, ...(DE_FORA.has(c.type) ? { deFora: true } : {}) }); } else if (JSON.stringify(lista(v.sources).map((s) => s.path).sort()) !== JSON.stringify(lista(c.sources).map((s) => s.path).sort())) mudou.mudam.push({ nome: c.label, onde, antes: lista(v.sources).map((s) => s.path), agora: lista(c.sources).map((s) => s.path) }); }
    for (const c of a.values()) if (!agora.some((x) => x.id === c.id)) mudou.saem.push({ nome: c.label, onde });
  };
  const contarSetas = (antes, agora) => { const k = (l) => `${l.from}>${l.to}`; const [a, b] = [new Set(lista(antes).map(k)), new Set(agora.map(k))]; for (const x of b) if (!a.has(x)) mudou.setas.entram += 1; for (const x of a) if (!b.has(x)) mudou.setas.saem += 1; };

  // ---- 1. à volta
  const cx = nivel('contexto'); const ap = nivel('aplicacoes');
  const cxComp = lista(cx?.diagrama.components).map((c) => ({ ...c })); const cxLig = lista(cx?.diagrama.connections).map((l) => ({ ...l }));
  const sistema = cxComp.find((c) => !DE_FORA.has(c.type)) || { id: idDe(nome), type: 'backend', label: nome, sublabel: '', sources: fontes(leitura.aplicacoes.filter((a) => a.tipo !== 'guioes').flatMap((a) => a.fontes).slice(0, 4)) };
  if (!cxComp.includes(sistema)) cxComp.push(sistema);
  // Quem o usa não está no código: vem do que já se sabe, e só na primeira vez.
  if (!cx) for (const p of pessoas.length ? pessoas : [{ nome: 'Quem usa', frase: 'por dizer quem é' }]) { const id = idDe(p.nome); cxComp.unshift({ id, type: 'external', label: p.nome, ...(p.frase ? { sublabel: curto(p.frase, 60) } : {}) }); cxLig.push({ from: id, to: sistema.id, label: 'usa · HTTPS' }); }
  const mesmoDeFora = (f, c) => c.id === f.id || c.id === `${f.id}-ext` || chave(c.label) === chave(f.nome) || chave(c.label).split(' ').includes(chave(f.nome)) || (f.id === 'email' && /email|smtp/i.test(`${c.label} ${c.sublabel || ''}`));
  const deFora = new Map(); // serviço → o id que tem no desenho
  for (const f of leitura.fora) {
    const ja = cxComp.find((c) => DE_FORA.has(c.type) && mesmoDeFora(f, c));
    if (ja) { deFora.set(f.id, ja); continue; }
    const c = { id: cxComp.some((x) => x.id === f.id) ? `${f.id}-ext` : f.id, type: 'external', label: f.nome, sublabel: f.frase };
    cxComp.push(c); deFora.set(f.id, c); cxLig.push({ from: sistema.id, to: c.id, label: `${f.liga || f.frase} · HTTPS` });
  }
  registar('À volta', cx?.diagrama.components, cxComp); contarSetas(cx?.diagrama.connections, cxLig);
  const cxFicheiro = cx?.ficheiro || 'yourlab/diagrams/contexto.json';
  guardar(cxFicheiro, { schema_version: 1, diagram_type: 'architecture', ...cx?.diagrama, meta: meta(cx?.diagrama.meta, `Contexto: ${nome}`, 'quem o usa e com que serviços fala'), layout: cx?.diagrama.layout || { mode: 'auto' }, components: cxComp, connections: cxLig });

  // ---- 2. as aplicações
  const apFicheiro = ap?.ficheiro || 'yourlab/diagrams/contentores.json'; const htmlDe = (f) => `${f.split('/').pop().replace(/\.json$/, '')}.html`;
  const antesAp = lista(ap?.diagrama.components);
  // Uma aplicação pequena não precisa de um desenho por dentro; uma que já o tem fica com ele.
  const comPartes = leitura.aplicacoes.filter((a) => a.partes.length >= 3 && (a.tipo === 'backend' || a.partes.filter((p) => p.tipo === 'modulo').length >= 5 || leitura.aplicacoes.length === 1 || niveis.some((x) => x.qual === 'partes' && chave(x.dono) === chave(a.nome))));
  const ficheiroDas = new Map(); const tomados = new Set([...existentes]);
  for (const a of comPartes) { const n = niveis.find((x) => x.qual === 'partes' && chave(x.dono) === chave(a.nome)); let f = n?.ficheiro || (a === comPartes[0] ? 'yourlab/diagrams/componentes.json' : `yourlab/diagrams/componentes-${a.id}.json`); if (!n && tomados.has(f)) f = `yourlab/diagrams/componentes-${a.id}.json`; if (!n && tomados.has(f)) f = `yourlab/diagrams/partes-${a.id}.json`; tomados.add(f); ficheiroDas.set(a.id, f); }
  const daApp = leitura.aplicacoes.map((a) => {
    const v = antesAp.find((c) => c.id === a.id); const f = ficheiroDas.get(a.id);
    const abre = lista(v?.drilldowns); const drill = f && !abre.some((d) => d.href === htmlDe(f)) ? [{ href: htmlDe(f), label: `${a.nome} por dentro` }, ...abre] : abre;
    return { ...v, id: a.id, type: v?.type || TIPO[a.tipo] || 'backend', label: a.nome, sublabel: a.frase || (POR_DIZER.test(v?.sublabel || '') ? '' : v?.sublabel) || (a.rotas ? doMundo(a.rotas, 'rota', 'rotas') : doMundo(a.nFicheiros, 'ficheiro', 'ficheiros')), ...(drill.length ? { drilldowns: drill } : {}), sources: v && a.fontesIguais ? v.sources : fontes(a.fontes.length <= 12 ? a.fontes : a.pastas.filter(Boolean)) };
  });
  // O que o desenho tinha com código que já não existe sai; o que não é código (pessoas, um túnel) fica.
  const vivo = (c) => !lista(c.sources).length || c.sources.some((s) => lista(leitura.caminhos).some((p) => p === s.path || p.startsWith(`${s.path}/`)));
  const comps = [...antesAp.filter((c) => !daApp.some((x) => x.id === c.id) && vivo(c)).map((c) => ({ ...c })), ...daApp];
  comps.sort((a, b) => { const o = (c) => { const i = antesAp.findIndex((x) => x.id === c.id); return i < 0 ? 1000 : i; }; return o(a) - o(b); });
  let bd = comps.find((c) => c.type === 'database');
  if (leitura.base && !bd) { bd = { id: 'base-dados', type: 'database', label: 'Base de dados', sublabel: [leitura.base.motores.join(', '), leitura.base.tabelas && doMundo(leitura.base.tabelas, 'tabela', 'tabelas')].filter(Boolean).join(' · ') || 'guarda os dados', ...(leitura.base.fontes.length ? { sources: fontes(leitura.base.fontes) } : {}) }; comps.push(bd); }
  const lig = lista(ap?.diagrama.connections).map((l) => ({ ...l })).filter((l) => comps.some((c) => c.id === l.from) && comps.some((c) => c.id === l.to));
  const ligar = (from, to, label) => { if (from && to && from !== to && comps.some((c) => c.id === from) && comps.some((c) => c.id === to) && !lig.some((l) => l.from === from && l.to === to)) lig.push({ from, to, label }); };
  const tem = (id) => leitura.aplicacoes.find((a) => a.id === id);
  for (const m of leitura.entreApps) { const [a, b] = [tem(m.de), tem(m.para)]; if (a.tipo === 'frontend' && b.tipo === 'backend' && m.pedidos >= 2) ligar(m.de, m.para, frases[`${m.de}>${m.para}`] || 'pede e grava · JSON'); else if (!ap && m.n >= 3 && b.tipo !== 'frontend' && a.tipo !== 'guioes') ligar(m.de, m.para, frases[`${m.de}>${m.para}`] || `usa o código · ${m.n}`); }
  const servidores = leitura.aplicacoes.filter((a) => a.tipo === 'backend'); const principal = servidores[0] || leitura.aplicacoes[0];
  if (bd && !lig.some((l) => l.to === bd.id)) ligar(principal.id, bd.id, 'lê e grava');
  // Os serviços de fora são os mesmos do contexto, um a um: se já cá está uma caixa para todos, é uma pessoa que a troca.
  const caixaDeTodos = comps.some((c) => DE_FORA.has(c.type) && /servi[cç]os externos|external services/i.test(c.label));
  if (!caixaDeTodos) for (const f of leitura.fora) { const c = deFora.get(f.id); if (!comps.some((x) => x.id === c.id || chave(x.label) === chave(c.label))) { comps.push({ id: c.id, type: 'external', label: c.label, ...(c.sublabel ? { sublabel: c.sublabel } : {}) }); const de = lista(f.de).map((x) => x.split('/')[0]).find((x) => tem(x)?.tipo === 'backend') || principal.id; ligar(de, c.id, `${f.liga || f.frase} · HTTPS`); } }
  if (!ap) for (const c of cxComp.filter((x) => cxLig.some((l) => l.from === x.id && l.to === sistema.id))) { comps.unshift({ ...c }); const alvo = leitura.aplicacoes.filter((a) => a.tipo === 'frontend'); for (const a of (alvo.length ? alvo.slice(0, 1) : [principal])) lig.unshift({ from: c.id, to: a.id, label: 'abre · HTTPS' }); }
  registar('As aplicações', antesAp, comps); contarSetas(ap?.diagrama.connections, lig);
  guardar(apFicheiro, { schema_version: 1, diagram_type: 'architecture', ...ap?.diagrama, meta: meta(ap?.diagrama.meta, `Contentores: ${nome}`, 'o que corre, em que tecnologia, e quem fala com quem', { parentHref: htmlDe(cxFicheiro) }), layout: ap?.diagrama.layout || { mode: 'auto' }, components: comps, connections: lig });

  // ---- 3. as partes de cada aplicação
  const areas = areasDe({ leitura, snapshot, indice });
  for (const a of comPartes) {
    const f = ficheiroDas.get(a.id); const antes = niveis.find((x) => x.qual === 'partes' && x.ficheiro === f)?.diagrama;
    const partes = a.partes.map((p) => ({ ...p, no: `${a.id}/${p.id}` })); const { setas, minimo, deTodos } = setasDe(partes, leitura.usos);
    const deAntes = lista(antes?.connections); const id = (no) => no.split('/').slice(1).join('/');
    const uso = (from, to) => leitura.usos.find((m) => m.de === `${a.id}/${from}` && m.para === `${a.id}/${to}`)?.n || 0;
    // Uma seta desenhada por alguém fica enquanto as duas pontas existirem e o código a mostrar, ou se nunca foi contada.
    const vizinhas = lista(antes?.components).filter((c) => !partes.some((p) => p.id === c.id) && lista(c.sources).length && vivo(c) && !a.caminhos.some((x) => c.sources.some((y) => x === y.path || x.startsWith(`${y.path}/`))));
    const ha = (x) => partes.some((p) => p.id === x) || vizinhas.some((c) => c.id === x);
    const ficam = deAntes.filter((l) => ha(l.from) && ha(l.to) && (uso(l.from, l.to) || !/·\s*\d+$/.test(l.label || ''))).map((l) => ({ ...l, label: /·\s*\d+$/.test(l.label || '') || !l.label ? comNumero(l.label || 'usa', uso(l.from, l.to)) : l.label }));
    // Num desenho que alguém arrumou só entra o que faz falta: uma ligação forte entre dois assuntos.
    const eModulo = (no) => partes.find((p) => p.no === no).tipo === 'modulo';
    const novas = setas.filter((m) => !ficam.some((l) => l.from === id(m.de) && l.to === id(m.para)) && (!antes || (eModulo(m.de) && eModulo(m.para) && (m.n >= Math.max(minimo, 8) || !ficam.some((l) => l.from === id(m.de)))))).map((m) => ({ from: id(m.de), to: id(m.para), label: comNumero(frases[`${m.de}>${m.para}`] || `precisa de ${lista(m.por)[0]?.ficheiro.split('/').pop() || 'código dela'}`, m.n) }));
    for (const l of ficam) if (partes.some((p) => p.id === l.from) && partes.some((p) => p.id === l.to) && !uso(l.from, l.to)) porConfirmar.push({ onde: a.nome, de: partes.find((p) => p.id === l.from).nome, para: partes.find((p) => p.id === l.to).nome });
    const arranque = partes.find((p) => p.tipo === 'arranque'); const primeira = arranque && !ficam.some((l) => l.from === arranque.id) && !antes && partes.find((p) => p.tipo === 'modulo' && uso(arranque.id, p.id));
    const components = partes.map((p) => {
      const ar = areas.filter((x) => x.partes.some((y) => y.no === p.no));
      const explica = [p.tipo === 'partilhada' && 'Partilhada: não é de nenhum assunto em particular.', p.rotas.length && `${doMundo(p.rotas.length, 'rota', 'rotas')}.`, p.tabelas.length && `Dona de ${doMundo(p.tabelas.length, 'tabela', 'tabelas')}: ${p.tabelas.slice(0, 30).join(', ')}.`, `${doMundo(p.nFicheiros, 'ficheiro', 'ficheiros')}, ${p.linhas} linhas.`, ar.length && `Cumpre: ${ar.map((x) => x.nome).join(', ')}.`].filter(Boolean).join(' ');
      const mesmas = p.mais && lista(p.mais.sources).length && p.deAntes && p.fontesDeAntes;
      return { ...p.mais, id: p.id, type: p.mais?.type || TIPO[p.tipo] || 'backend', label: p.nome, sublabel: p.frase || (p.comentario && !/\.(md|js|ts|py)\b|\bcortad|\d{4}-\d\d/.test(p.comentario) ? curto(p.comentario, 80) : [p.rotas.length && doMundo(p.rotas.length, 'rota', 'rotas'), p.tabelas.length && doMundo(p.tabelas.length, 'tabela', 'tabelas'), doMundo(p.nFicheiros, 'ficheiro', 'ficheiros')].filter(Boolean).slice(0, 2).join(', ')), sources: mesmas ? p.mais.sources : fontes(p.fontes.slice(0, 40)), explanation: explica };
    });
    components.push(...vizinhas.map((c) => ({ ...c })));
    const connections = [...ficam, ...novas, ...(primeira ? [{ from: arranque.id, to: primeira.id, label: 'monta e liga tudo' }] : [])];
    registar(a.nome, lista(antes?.components), components); contarSetas(deAntes, connections);
    const nota = `cada seta diz quantos ficheiros de uma usam a outra${deTodos.length ? `; quase todas usam ${deTodos.map((p) => `«${p.nome}»`).join(', ')}, e isso não se desenha` : ''}`;
    guardar(f, { schema_version: 1, diagram_type: 'architecture', ...antes, meta: { ...meta(antes?.meta, `Componentes: ${a.nome}`, nota, { parentHref: antes?.meta?.parentHref || htmlDe(apFicheiro) }), canvas: { ...antes?.meta?.canvas, part: a.id } }, layout: antes?.layout || { mode: 'auto' }, components, connections });
  }

  // ---- 4. do que se promete ao código
  if (areas.length > 1) {
    const usadas = [...new Set(areas.flatMap((x) => x.partes.map((p) => p.no)))]; const parteDe = (no) => { const [a, ...r] = no.split('/'); const app = tem(a); return app?.partes.find((p) => p.id === r.join('/')) || app; };
    const f = 'yourlab/diagrams/areas-e-modulos.json'; const deCima = ficheiroDas.get(comPartes[0]?.id) || apFicheiro; const alto = areas.length * 92;
    guardar(f, { schema_version: 1, diagram_type: 'architecture', meta: { title: 'Do que se promete ao código', subtitle: 'cada área de requisitos, e a parte que a cumpre; o número é de requisitos com o código encontrado', output: 'diagrama.html', locale: 'pt-PT', quality_profile: 'standard', parentHref: htmlDe(deCima), canvas: { positions: { ...Object.fromEntries(areas.map((x, i) => [`a-${x.id}`, [0, i * 92]])), ...Object.fromEntries(usadas.map((no, i) => [`p-${idDe(no)}`, [560, Math.round(i * (alto / usadas.length))]])) } } }, layout: { mode: 'auto' },
      components: [...areas.map((x) => ({ id: `a-${x.id}`, type: 'frontend', label: x.nome, sublabel: `${x.com} de ${doMundo(x.total, 'requisito', 'requisitos')} com código`, sources: [{ path: x.ficheiro, label: 'requisitos' }] })), ...usadas.map((no) => { const p = parteDe(no); return { id: `p-${idDe(no)}`, type: 'backend', label: p.nome, sublabel: p.fontes[0], sources: fontes(p.fontes.slice(0, 1)) }; })],
      connections: areas.flatMap((x) => x.partes.map((p) => ({ from: `a-${x.id}`, to: `p-${idDe(p.no)}`, label: String(p.n) }))) });
  }
  ficheiros.push({ path: 'docs/estado-actual.md', content: emPalavras({ leitura, areas, nome, hoje, ficheiros }) });

  // Só se propõe o que é novo ou mudou mesmo: um número que cresceu um não é uma mudança do desenho.
  const nada = !mudou.entram.length && !mudou.saem.length && !mudou.mudam.length && !mudou.setas.entram && !mudou.setas.saem;
  return { ficheiros, mudou, nada, porConfirmar, areas: areas.map(({ id, nome: n, com, total, partes, sem }) => ({ id, nome: n, com, total, sem, partes: partes.map((p) => ({ ...p, nome: nomeDaParte(leitura, p.no) })) })) };
}
const nomeDaParte = (leitura, no) => { const [a, ...r] = no.split('/'); const app = leitura.aplicacoes.find((x) => x.id === a); return app?.partes.find((p) => p.id === r.join('/'))?.nome || app?.nome || no; };

/** Cada área de requisitos, e em que partes está o código que os requisitos dela nomeiam. */
function areasDe({ leitura, snapshot, indice }) {
  const specs = lista(snapshot?.requirements).filter((s) => lista(s.requirements).length);
  if (!specs.length || !indice) return [];
  const f = Fio.fazer(Fio.deProjecto({ n: { blocos: [], ligacoes: [], fios: [] }, snap: { requirements: specs }, indice }));
  const donos = new Map(leitura.aplicacoes.flatMap((a) => a.partes.length ? a.partes.flatMap((p) => p.caminhos.map((c) => [c, { no: `${a.id}/${p.id}`, tipo: p.tipo }])) : lista(a.caminhos).map((c) => [c, { no: a.id, tipo: 'modulo' }])));
  return specs.map((s) => {
    const n = new Map(); let com = 0; const sem = []; const rs = s.requirements.filter((r) => !['test_case', 'out_of_scope'].includes(r.type));
    for (const r of rs) {
      const cod = lista(f.de(`requisito:${s.capability}/${r.id || r.title}`)?.proprios).filter((x) => x.id.startsWith('codigo:'));
      if (!cod.length) { sem.push(r.title); continue; }
      com += 1; const l = [...new Map(cod.map((x) => donos.get(x.id.slice(7).split('#')[0])).filter(Boolean).map((d) => [d.no, d])).values()];
      const mods = l.filter((d) => d.tipo === 'modulo'); for (const d of mods.length ? mods : l.slice(0, 1)) n.set(d.no, (n.get(d.no) || 0) + 1);
    }
    const o = [...n].sort((a, b) => b[1] - a[1]);
    return { id: idDe(s.capability), nome: /^(backend|frontend|api)$/i.test(s.title || '') ? s.capability.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) : s.title || s.capability, ficheiro: s.file || `openspec/specs/${s.capability}/spec.md`, com, total: rs.length, sem, partes: o.filter(([, x], i) => i === 0 || x >= Math.max(2, o[0][1] * 0.2)).slice(0, 3).map(([no, x]) => ({ no, n: x })) };
  }).filter((x) => x.total);
}

/** A página que diz tudo em números, para quem chega e para a IA. */
function emPalavras({ leitura, areas, nome, hoje, ficheiros }) {
  const c = leitura.contas; const usa = (no, lado) => leitura.usos.filter((m) => m[lado] === no && m.n > 1).sort((a, b) => b.n - a.n).slice(0, 8).map((m) => `${nomeDaParte(leitura, m[lado === 'de' ? 'para' : 'de'])} ${m.n}`).join(', ');
  const out = [`# ${nome}: o estado actual`, '', `Lido do código${hoje ? ` em ${hoje}` : ''}. Os números contam-se no código; não são estimativas. Esta página escreve-se de novo a cada sincronização: não a mude à mão.`, '', `- ${doMundo(c.ficheiros, 'ficheiro', 'ficheiros')} de código, ${c.linhas} linhas, ${doMundo(c.rotas, 'rota', 'rotas')}${c.tabelas ? `, ${doMundo(c.tabelas, 'tabela', 'tabelas')}` : ''}.`, `- ${doMundo(leitura.aplicacoes.length, 'aplicação', 'aplicações')}: ${leitura.aplicacoes.map((a) => a.nome).join(', ')}.`, leitura.fora.length ? `- Serviços de fora: ${leitura.fora.map((f) => f.nome).join(', ')}.` : '', areas.length ? `- ${areas.reduce((n, a) => n + a.total, 0)} requisitos em ${doMundo(areas.length, 'área', 'áreas')}; ${areas.reduce((n, a) => n + a.com, 0)} nomeiam código que existe. Quer dizer que o nome está lá, e não que alguém o experimentou.` : '', `- Diagramas: ${ficheiros.filter((f) => f.path.endsWith('.json')).map((f) => `\`${f.path.split('/').pop()}\``).join(', ')}.`, ''].filter((x, i, l) => x || i === 1 || i === 3 || i === l.length - 1);
  if (leitura.dificuldades.length) out.push('## O que vai custar a mudar', '', ...leitura.dificuldades.map((d) => `- ${d.frase}`), '');
  for (const a of leitura.aplicacoes.filter((x) => x.partes.length >= 3)) {
    out.push(`## ${a.nome}`, '');
    for (const p of [...a.partes].sort((x, y) => Number(y.tipo === 'modulo') - Number(x.tipo === 'modulo') || y.linhas - x.linhas)) {
      const no = `${a.id}/${p.id}`; const ar = areas.filter((x) => x.partes.some((y) => y.no === no));
      out.push(`### ${p.nome}`, '', ...(p.frase ? [`${p.frase.charAt(0).toUpperCase()}${p.frase.slice(1).replace(/\.$/, '')}.`, ''] : []), ...(ar.length ? [`- **Cumpre:** ${ar.map((x) => `${x.nome} (${x.partes.find((y) => y.no === no).n} de ${x.total})`).join(', ')}`] : []), `- **Código:** ${doMundo(p.nFicheiros, 'ficheiro', 'ficheiros')}, ${p.linhas} linhas${p.rotas.length ? `, ${doMundo(p.rotas.length, 'rota', 'rotas')}` : ''}: ${p.fontes.slice(0, 6).map((x) => `\`${x}\``).join(', ')}${p.fontes.length > 6 ? `, e mais ${p.fontes.length - 6}` : ''}`, ...(p.tabelas.length ? [`- **Tabelas:** ${p.tabelas.map((t) => `\`${t}\``).join(', ')}`] : []), ...(usa(no, 'de') ? [`- **Usa:** ${usa(no, 'de')}`] : []), ...(usa(no, 'para') ? [`- **É usada por:** ${usa(no, 'para')}`] : []), '');
    }
  }
  const semCodigo = areas.filter((a) => a.sem.length);
  if (semCodigo.length) out.push('## Requisitos sem código encontrado', '', 'Não nomeiam código, ou nomeiam um que não existe. Escrever no requisito a rota, a função ou a tabela chega para os ligar.', '', ...semCodigo.map((a) => `- **${a.nome}** (${a.sem.length}): ${a.sem.slice(0, 30).join('; ')}`), '');
  return `${out.join('\n').trim()}\n`;
}

module.exports = { jaDesenhado, desenhar, setasDe, areasDe };
