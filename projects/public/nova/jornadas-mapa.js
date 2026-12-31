/**
 * Nova plataforma, os caminhos de cada actor: o mapa dos ecrãs a partir de onde ele começa, com uma linha por cada coisa em
 * que toca. Escolhe-se um caminho e só ele fica à vista, contado clique a clique. Os ecrãs e os cliques são os do plano do
 * código (pagina-codigo.js), que se lê do repositório e dos desenhos; as jornadas são caminhos guardados com um objectivo.
 * O modelo é public/nova/caminhos.js.
 */
/* eslint-disable no-unused-vars, no-undef */
const CJ = window.Caminhos;
const JM = { actor: null, jn: '', dest: '', sel: '', passo: -1, grava: null, abertas: new Set(), todos: false, x: 0, y: 0, lidas: {}, k: '' };
const noMapaJ = () => S.pag === 'Requisitos' && (R1.vista || (todosRequisitos().length ? 'lista' : 'jor')) === 'jor' && !S.jv;
const ecraJm = (id) => oPlano().ecras.find((x) => x.id === id);
const foraJm = () => N().blocos.filter((b) => b.tipo === 'externo' && (!S.sub || b.sub === S.sub)).map((b) => b.nome);
const actoresJm = () => CJ.actores({ jornadas: jornadasUnicas(), ecras: oPlano().ecras.filter((e) => !e.cod?.saiu), pessoas: [...N().pessoas, ...N().blocos.filter((b) => b.tipo === 'pessoa')].map((p) => p.nome), fora: foraJm() });
const dasMaos = (a) => jornadasUnicas().filter((j) => !a.chave || CJ.chaveActor(j.quem) === a.chave);

/** O que é preciso saber antes de desenhar: o código e os desenhos lidos, e na versão de agora. Sem gastar IA. */
function garantirJm() {
  const c = oPlano(); const ks = `${S.pid}/${S.sub}`;
  if (PCOD.aLerCod || N().cliente || ehCliente()) return;
  const velhos = lista(S.d.mockups).filter((m) => { const e = c.ecras.find((x) => x.desenho === m.id); const it = lista(m.iterations).at(-1)?.id; return it && m.status !== 'discarded' && aqui(subDe(m.id)) && e?.desenhoLido !== it; }).map((m) => `${m.id}:${m.iterations.at(-1).id}`).join();
  const k = `${ks}/${velhos}`;
  if ((velhos || (!c.lido && !c.ecras.length)) && !JM.lidas[k]) { JM.lidas[k] = true; ler('mockups', 'pasta').then(() => { if (noMapaJ() && `${S.pid}/${S.sub}` === ks && (velhos || temDeOnde())) lerExistenteCod(true); }); return; }
  sincCod();
}
function mapaJm(a) {
  const js = dasMaos(a).map((j) => ({ ...j, desenho: desenhoAgora(j) }));
  const ecras = oPlano().ecras;
  return a.tipo === 'sistema' || !ecras.some((e) => !e.cod?.saiu && CJ.usa(e, a.chave)) ? CJ.mapaDePassos(js) : CJ.mapaDeEcras(ecras, a.chave);
}
const NIVEL_JM = { curto: ['ok', ''], medio: ['', ''], comprido: ['av', 'É muito para chegar ao objectivo.'] };
const contaJm = (m, n) => (m.tipo === 'passos' ? conta(n + 1, 'passo', 'passos') : conta(n, 'clique', 'cliques'));
const nomeJm = (m, id) => { const x = m.de.get(id) || ecraJm(id); return x ? `${m.tipo === 'ecras' ? `${x.codigo} ` : ''}${x.nome}` : 'um ecrã que já não existe'; };

const mudarJm = (o) => { Object.assign(JM, { sel: '', passo: -1, grava: null }, o); desenhar(); };
/** Um toque no mapa: num ecrã, o caminho até ele; num clique, para onde leva. Ao desenhar um caminho, junta-se. */
function tocarJm(que) {
  const [tipo, resto] = [que.slice(0, 4), que.slice(5)];
  const g = JM.grava;
  if (tipo === 'mais') { JM.abertas.add(resto); return desenhar(); }
  if (tipo === 'ecra') {
    if (g) { if (!g.passos.length) { g.inicio = resto; g.onde = resto; return desenhar(); } throw new Error('Toque numa das linhas dentro da caixa onde está: é o clique seguinte.'); }
    const m = mapaJm(actorJm());
    if (JM.sel === resto) return mudarJm({ jn: '', dest: '' });
    // Um ecrã do caminho que está à vista abre-se sem o largar.
    const c = caminhoJm(m)?.c;
    if (c && [c.inicio, ...c.passos.map((p) => p.para)].includes(resto)) { JM.sel = resto; JM.passo = -1; return desenhar(); }
    return mudarJm({ sel: resto, jn: '', dest: resto });
  }
  const [de, id] = [resto.slice(0, resto.indexOf('|')), resto.slice(resto.indexOf('|') + 1)];
  const q = mapaJm(actorJm()).de.get(de)?.cliques.find((x) => x.id === id);
  if (!q) return null;
  if (g) {
    if (de !== g.onde) throw new Error(`O caminho vai em «${ecraJm(g.onde)?.nome}». Toque numa linha dessa caixa.`);
    if (g.passos.length >= CJ.MAX.cliques) throw new Error('São muitos cliques para um só caminho. Divida-o em dois.');
    g.passos.push({ de, id, para: q.para, em: q.em }); if (q.para) g.onde = q.para;
    return desenhar();
  }
  return q.para ? mudarJm({ sel: q.para, jn: '', dest: q.para }) : mudarJm({ sel: de, jn: JM.jn, dest: JM.dest });
}
document.addEventListener('click', (ev) => { const el = ev.target.closest?.('[data-jm]'); if (el) correr(async () => tocarJm(el.dataset.jm)); });
document.addEventListener('keydown', (ev) => { if (['Enter', ' '].includes(ev.key) && ev.target.matches?.('g[data-jm]')) { ev.preventDefault(); correr(async () => tocarJm(ev.target.dataset.jm)); } });
document.addEventListener('scroll', (ev) => { if (ev.target.classList?.contains('jm-mapa')) Object.assign(JM, { x: ev.target.scrollLeft, y: ev.target.scrollTop }); }, true);

const actorJm = () => { const l = actoresJm(); return l.find((a) => a.chave === JM.actor) || l[0]; };
/** O que está escolhido: a jornada, ou o caminho mais curto até um sítio. */
function caminhoJm(m) {
  const j = JM.jn && jornadasAqui().find((x) => x.id === JM.jn);
  const c = JM.grava ? { inicio: JM.grava.inicio, passos: JM.grava.passos, destino: JM.grava.onde } : j ? CJ.daJornada(m, { ...j, desenho: j.percurso ? j.desenho : desenhoAgora(j) }) : JM.dest ? CJ.menos(m, JM.dest) : null;
  return j || c ? { j: JM.grava ? null : j || null, c } : null;
}

/** O desenho: caixas com uma linha por clique, e as setas a sair delas. */
function svgJm(m, c, legenda) {
  const z = CJ.cena(m, { caminho: c, sel: JM.grava ? JM.grava.onde : JM.sel, abertas: JM.abertas });
  const id = 'jm-ponta';
  const defs = `<defs>${['', '-v', '-a'].map((k) => `<marker id="${id}${k}" class="ponta${k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z"></path></marker>`).join('')}</defs>`;
  const ponta = (s) => (!foco || !s.viva ? '' : s.vem && !s.n.length ? '-a' : '-v');
  const g = JM.grava;
  const foco = Boolean(c && (c.passos.length || g)) || Boolean(JM.sel);
  const perto = new Set([JM.sel, ...z.setas.filter((s) => s.viva).flatMap((s) => [s.de, s.para])]);
  const agora = c?.passos[JM.passo];
  const vivoL = (b) => !foco || b.noCaminho || (JM.sel && perto.has(b.id)) || g?.onde === b.id;
  const corta = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
  const linha = (b, q) => {
    const alvo = q.para && m.de.get(q.para);
    const diz = q.em || (m.tipo === 'passos' ? 'e a seguir' : alvo ? `Ir para ${alvo.nome}` : '');
    const lado = !q.para ? '' : q.volta || b.fora ? `${m.tipo === 'ecras' ? alvo?.codigo || '' : ''} ↩` : '';
    return `<g class="jm-q ${q.n.length ? 'no' : ''} ${q.para ? '' : 'fica'} ${q.de === 'pessoa' ? 'plano' : ''}" role="button" tabindex="0" data-jm="${m.tipo === 'ecras' ? 'clqu' : 'ecra'}:${h(m.tipo === 'ecras' ? `${b.id}|${q.id}` : q.para)}" aria-label="${h(`${diz}${alvo ? `, abre ${alvo.nome}` : ', fica no mesmo ecrã'}`)}"><title>${h(`${diz}${alvo ? ` → ${nomeJm(m, q.para)}` : ' (fica no mesmo ecrã)'}${q.de === 'pessoa' ? '. Está no plano, e ainda não está feito.' : ''}`)}</title><rect x="${b.x + 4}" y="${q.y - z.linha / 2}" width="${z.w - 8}" height="${z.linha}" rx="6"></rect><circle cx="${b.x + 14}" cy="${q.y}" r="2.6"></circle><text x="${b.x + 23}" y="${q.y + 4}">${h(corta(diz, lado ? 19 : 27))}</text>${lado ? `<text class="lado" x="${b.x + z.w - 9}" y="${q.y + 4}" text-anchor="end">${h(lado)}</text>` : ''}</g>`;
  };
  return `<div class="cd-desenho jm-mapa" data-vivo tabindex="-1"><svg class="ng jm-svg ${foco ? 'foco' : ''} ${g ? 'grava' : ''}" width="${z.largura}" height="${z.altura}" viewBox="0 0 ${z.largura} ${z.altura}" role="group" aria-label="${h(legenda)}">${defs}${z.colunas.map((k) => `<text class="cg-col ${k.fora ? 'av' : ''}" x="${k.x}" y="16">${h(k.nome)}</text>`).join('')}
${[...z.setas].sort((a, b) => Number(a.viva) - Number(b.viva) || a.n.length - b.n.length).map((s) => `<path class="fio ${s.n.length ? 'no' : ''} ${agora && s.n.includes(JM.passo + 1) ? 'agora' : ''} ${foco && !s.viva ? 'longe' : ''} ${s.vem ? 'vem' : ''} ${s.por ? '' : 'outra'} ${s.planeada ? 'plano' : ''}" d="${s.d}" marker-end="url(#${id}${ponta(s)})"></path>`).join('')}
${z.caixas.map((b) => `<g class="jm-cx ${b.noCaminho ? 'no' : ''} ${JM.sel === b.id || g?.onde === b.id ? 'escolhido' : ''} ${vivoL(b) ? '' : 'longe'} ${b.planeado && m.tipo === 'ecras' ? 'plano' : ''}"><g class="jm-cab" role="button" tabindex="0" data-jm="ecra:${h(b.id)}" aria-label="${h(`${b.codigo} ${b.nome}`)}"><title>${h(b.nome)}</title><rect x="${b.x}" y="${b.y}" width="${z.w}" height="${b.h}" rx="10"></rect><text class="dito" x="${b.x + 12}" y="${b.y + 16}">${h(corta(m.tipo === 'ecras' ? `${b.codigo}${m.soltos.has(b.id) ? ' · não sei como se chega' : c?.inicio === b.id ? ' · começa aqui' : c?.destino === b.id && c.passos.length ? ' · o objectivo' : ''}` : b.codigo, 30))}</text><text class="nome" x="${b.x + 12}" y="${b.y + 33}">${h(corta(b.nome, 26))}</text></g>${b.linhas.map((q) => linha(b, q)).join('')}${b.mais ? `<g class="jm-q" role="button" tabindex="0" data-jm="mais:${h(b.id)}"><rect x="${b.x + 4}" y="${b.y + z.cab + b.linhas.length * z.linha}" width="${z.w - 8}" height="${z.linha}" rx="6"></rect><text x="${b.x + 23}" y="${b.y + z.cab + b.linhas.length * z.linha + 14}">e mais ${b.mais}</text></g>` : ''}</g>`).join('')}
${z.caixas.flatMap((b) => b.linhas.filter((q) => q.n.length).map((q) => { const t = q.n.join(', '); const w = Math.max(20, 9 + t.length * 7); return `<g class="jm-n ${q.n.includes(JM.passo + 1) ? 'agora' : ''}"><rect x="${b.x + z.w - w / 2}" y="${q.y - 10}" width="${w}" height="20" rx="10"></rect><text x="${b.x + z.w}" y="${q.y + 4.5}" text-anchor="middle">${t}</text></g>`; })).join('')}</svg></div>`;
}

// ---- um caminho, contado ------------------------------------------------------------------------------------------------
const guardarCaminhoJm = (id, c, mais = {}) => mudar('jornada_caminho', { id, sub: S.sub, percurso: { inicio: c.inicio, passos: c.passos.map(({ de, id: i, para, em }) => ({ de, id: i, para, em })) }, ...mais });
const novaDoCaminho = (a, c, m) => janela('Guardar como jornada', [{ id: 'titulo', nome: `O que quer conseguir ${a.nome}?`, valor: m.de.get(c.destino)?.nome || '', obrigatorio: true, padrao: '', ajuda: 'Exemplo: reservar uma aula sem telefonar' }], async (v) => { const r = await guardarCaminhoJm('', c, { titulo: v.titulo, quem: a.nome }); mudarJm({ jn: r.id, dest: '' }); });
const gravarJm = (m, j = null) => { const c = j && caminhoJm(m)?.c; const inicio = c?.inicio && m.de.has(c.inicio) ? c.inicio : m.inicios[0]; mudarJm({ grava: { jn: j?.id || '', inicio, onde: inicio, passos: [] }, jn: j?.id || '', dest: '' }); };
/** Um clique que falta: fica no plano, e no pedido do ecrã se ele já existir. */
const novoClique = (id, para = '') => { const e = ecraJm(id); return janela(`Um clique em ${e.nome}`, [{ id: 'em', nome: 'Em que se toca?', obrigatorio: true, padrao: '', valor: para ? `Ir para ${ecraJm(para)?.nome}` : '', ajuda: 'O que lá se lê. Exemplo: Reservar' }, { id: 'para', nome: 'E abre o quê?', tipo: 'escolha', valor: para, opcoes: [['', 'Nada: fica no mesmo ecrã'], ...oPlano().ecras.filter((x) => x.id !== id && !x.cod?.saiu).map((x) => [x.id, `${x.codigo} ${x.nome}`])] }], (v) => mudarCod('codigo_clique', { ecra: id, ...v })); };
function dizerJm(m, a, { j, c }) {
  if (!c) return `<h2>${h(j.titulo)}</h2><p>${m.tipo === 'passos' ? 'Esta jornada ainda não tem passos.' : 'Não encontrei nos ecrãs o caminho desta jornada. Mostre-o, tocando em cada clique, ou diga que ecrã lhe falta.'}</p><div class="fila">${m.tipo === 'ecras' ? bt('Mostrar o caminho', () => gravarJm(m, j), 'p') : ''}${bt('Ver os passos', () => { S.jn = j.id; S.jv = 'passos'; desenhar(); }, m.tipo === 'ecras' ? 's' : 'p')}</div>`;
  const v = CJ.avaliar(m, c);
  const [cor, frase] = NIVEL_JM[v.nivel];
  const eDele = m.tipo === 'ecras';
  const aindaHa = c.partido?.em && c.partido.para && m.de.get(c.partido.de)?.cliques.some((q) => CJ.liso(q.em) === CJ.liso(c.partido.em));
  const partido = c.partido && (aindaHa ? `Em ${h(nomeJm(m, c.partido.de))}, «${h(c.partido.em)}» já não abre ${h(nomeJm(m, c.partido.para))}.` : c.partido.em || c.partido.para ? `Em ${h(nomeJm(m, c.partido.de))} já não ${c.partido.em ? `há «${h(c.partido.em)}»` : `se vai para ${h(nomeJm(m, c.partido.para))}`}.` : 'O ecrã onde começava já não existe.');
  const outro = c.partido && m.de.has(c.destino) ? CJ.menos(m, c.destino) : null;
  return `<div class="fila entre"><div><h2>${h(j ? j.titulo : `Até ${nomeJm(m, c.destino)}`)}</h2><p class="m">${h(j?.quem || a.nome)}${j ? `. ${j.estado === 'aprovada' ? 'Aprovada.' : 'Em rascunho.'}` : ', pelo caminho mais curto.'}${j?.falha ? ` Se correr mal: ${h(j.falha)}` : ''}</p></div><b class="jm-conta ${c.partido ? 'av' : cor}">${contaJm(m, v.n)}</b></div>
${c.partido ? `<div class="jm-aviso"><p><b>Este caminho partiu-se.</b> ${partido}</p><div class="fila junta">${outro && j ? bt(`Usar o de agora, com ${contaJm(m, outro.passos.length)}`, () => guardarCaminhoJm(j.id, outro), 's') : ''}</div></div>` : ''}
${!c.partido && eDele && v.nivel === 'comprido' ? `<p>${frase}</p>` : ''}
${v.melhor && eDele ? `<div class="jm-aviso"><p><b>Há um caminho mais curto:</b> ${contaJm(m, v.melhor.passos.length)} em vez de ${v.n}.</p>${j ? `<div class="fila junta">${bt('Usar o mais curto', () => guardarCaminhoJm(j.id, v.melhor), 's')}</div>` : ''}</div>` : ''}
${v.atalho && eDele ? `<div class="jm-aviso calmo"><p>Um botão em <b>${h(nomeJm(m, v.atalho.de))}</b> que abra <b>${h(nomeJm(m, v.atalho.para))}</b> poupava ${contaJm(m, v.atalho.poupa)}.</p><div class="fila junta">${bt('Juntar esse clique', () => novoClique(v.atalho.de, v.atalho.para), 's')}</div></div>` : ''}
${c.deduzido ? '<p class="m">Encontrei este caminho a partir dos passos da jornada. Se for este, guarde-o: assim avisa-se quando um ecrã o partir.</p>' : ''}`;
}
/** O caminho em tira: cada ecrã, e em que se toca para passar ao seguinte. */
function tiraJm(m, c) {
  const mini = (id, i, fim) => { const e = m.tipo === 'ecras' ? ecraJm(id) : null; const f = e && PK.fotoDe(e, 'tele'); const x = m.de.get(id); return `<button type="button" class="jm-mini" aria-pressed="${JM.sel === id}" data-jm="ecra:${h(id)}">${f ? `<span class="ev-img ${f.tam}">${htmlFoto(e, f, '')}</span>` : ''}<b>${h(curto(x?.nome || 'Já não existe', 40))}</b><small>${h(x?.codigo || '')}${fim ? ' · chegou' : i === 0 ? ' · começa' : ''}</small></button>`; };
  setTimeout(porFotos, 0);
  return `<div class="jm-tira" role="group" aria-label="O caminho, ecrã a ecrã">${mini(c.inicio, 0, false)}${c.passos.map((p, i) => `<button type="button" class="jm-toque ${p.falta ? 'av' : ''} ${JM.passo === i ? 'agora' : ''}" aria-pressed="${JM.passo === i}" ${faz(() => { JM.passo = JM.passo === i ? -1 : i; JM.sel = ''; desenhar(); })}><i>${i + 1}</i><span>${p.em ? h(curto(p.em, 44)) : m.tipo === 'passos' ? 'e a seguir' : 'passa para'}</span>${p.falta ? '<small>já não existe</small>' : p.para ? '' : '<small>no mesmo ecrã</small>'}</button>${p.para ? mini(p.para, i + 1, i === c.passos.length - 1) : ''}`).join('')}</div>`;
}
/** O ecrã escolhido: quem o usa, em que se toca, e para onde leva. */
function ecraEscolhidoJm(m, a) {
  const e = JM.sel && !JM.grava && m.tipo === 'ecras' && ecraJm(JM.sel);
  if (!e) return '';
  const x = m.de.get(e.id); if (!x) return '';
  const quem = e.quem.split(/\s*[,;]\s*/).filter(Boolean);
  const pessoas = actoresJm().filter((y) => y.tipo === 'pessoa' && y.chave);
  const e1 = (y) => quem.some((q) => CJ.chaveActor(q) === y.chave);
  const chega = m.nos.filter((y) => y.cliques.some((q) => q.para === e.id));
  return cartao(`<div class="fila entre"><h3><span class="cod">${h(e.codigo)}</span> ${h(e.nome)}</h3>${bt('Fechar', () => mudarJm({ jn: JM.jn, dest: JM.jn ? '' : JM.dest }))}</div>${e.faz ? `<p>${h(e.faz)}</p>` : ''}
${pessoas.length > 1 || (pessoas.length && !quem.length) ? `<div class="fila junta"><span class="m">Quem o usa</span>${pessoas.map((y) => `<button type="button" class="t" aria-pressed="${e1(y)}" ${faz(() => mudarCod('codigo_guardar', { qual: 'ecras', id: e.id, campos: { quem: (e1(y) ? quem.filter((q) => CJ.chaveActor(q) !== y.chave) : [...quem, y.nome]).join(', ') } }, true))}>${h(y.nome)}</button>`).join('')}${quem.length ? '' : '<span class="m">Ninguém disse: serve a todos.</span>'}</div>` : ''}
<div class="jm-cliques">${x.cliques.map((q) => `<div class="cg-falta"><p>${q.em ? `<b>${h(q.em)}</b>` : '<span class="m">Passa para</span>'} ${q.para ? `${q.em ? '<span class="m">abre</span> ' : ''}<button type="button" class="cod-ia" data-jm="ecra:${h(q.para)}">${h(nomeJm(m, q.para))}</button>` : '<span class="m">fica no mesmo ecrã</span>'}${q.de === 'pessoa' ? ' <small class="cg-tipo novo">por fazer</small>' : ''}</p>${q.de === 'pessoa' ? bt('Tirar', () => mudarCod('codigo_clique', { ecra: e.id, id: q.id, apagar: true })) : ''}</div>`).join('') || '<p class="m">Ainda não se sabe em que se toca aqui.</p>'}</div>
${chega.length || (m.inicios.includes(e.id) && !m.soltos.has(e.id)) ? '' : m.tipo !== 'ecras' ? '' : `<p class="cd-falta">Não encontrei nenhum clique que traga ${h(a.nome)} aqui.</p>`}
<div class="fila">${bt('+ Um clique', () => novoClique(e.id), 's')}${m.inicios.includes(e.id) && !m.soltos.has(e.id) ? '' : bt('É aqui que se começa', () => mudarCod('codigo_guardar', { qual: 'ecras', id: e.id, campos: { tipo: 'entrada' } }, true))}${bt('Ver em Código', () => ir({ pag: 'Código' }).then(() => { Object.assign(PCOD, { passo: 'ecras', sel: e.id }); desenhar(); document.getElementById(`cg-${e.id}`)?.scrollIntoView({ block: 'center' }); }))}${e.desenho ? bt('Ver o desenho', () => abrirEcraNo(e.desenho)) : ''}</div>`);
}
function barraGravaJm(m) {
  const g = JM.grava; const j = g.jn && jornadasAqui().find((x) => x.id === g.jn);
  const a = actorJm();
  return `<div class="jm-aviso calmo grava" role="status"><p><b>${g.passos.length ? contaJm(m, g.passos.length) : 'Mostre o caminho'}.</b> Está em ${h(nomeJm(m, g.onde))}. ${g.passos.length ? 'Toque no clique seguinte, dentro dessa caixa.' : 'Toque numa linha dentro da caixa. Se começa noutro sítio, toque primeiro no nome dele.'}</p><div class="fila junta">${g.passos.length ? bt('Guardar', async () => { const c = { inicio: g.inicio, passos: g.passos, destino: g.onde }; if (j) { await guardarCaminhoJm(j.id, c); return mudarJm({ jn: j.id }); } return novaDoCaminho(a, c, m); }, 'p') + bt('Desfazer o último', () => { const p = g.passos.pop(); g.onde = p.de; desenhar(); }, 's') : ''}${bt('Falta um clique', () => novoClique(g.onde))}${bt('Deixar', () => mudarJm({ jn: g.jn }))}</div></div>`;
}

/** A página: quem, os caminhos dele, e o mapa. */
function caminhosJm() {
  setTimeout(garantirJm, 0);
  const l = actoresJm(); const a = actorJm();
  const k = `${S.pid}/${S.sub}/${a.chave}`;
  if (JM.k !== k) Object.assign(JM, { k, x: 0, y: 0, abertas: new Set(), grava: null, sel: '', dest: '', passo: -1, ...(jornadasAqui().some((j) => j.id === JM.jn && CJ.chaveActor(j.quem) === a.chave) ? {} : { jn: '' }) });
  const m = mapaJm(a);
  const js = dasMaos(a).map((j) => { const c = CJ.daJornada(m, { ...j, desenho: j.percurso ? j.desenho : desenhoAgora(j) }); return { j, c, v: c && CJ.avaliar(m, c) }; });
  if (!JM.jn && !JM.dest && !JM.sel && !JM.grava && !JM.todos && js.length) { JM.jn = (js.find((x) => x.c) || js[0]).j.id; }
  const jaHa = new Set(js.map((x) => x.c?.destino).filter(Boolean));
  const outros = m.tipo === 'ecras' ? CJ.destinos(m, jaHa) : [];
  const sem = CJ.semCaminho(m);
  const aba = (x) => `<button type="button" class="t" aria-pressed="${x.chave === a.chave}" ${faz(() => mudarJm({ actor: x.chave, jn: '', dest: '', todos: false }))}>${h(x.nome)}${x.tipo === 'sistema' ? ' <small>não é uma pessoa</small>' : ''}</button>`;
  const abas = `<nav class="abas vai-barra em-foco-topo" aria-label="De quem é o caminho">${l.map(aba).join('')}<button type="button" class="t" ${faz(() => editarJornada(null))}>+ Outro actor</button></nav>`;
  const lin = (nome, n, cor, posta, fn, sub = '') => `<button type="button" class="jm-l" aria-pressed="${posta}" ${faz(fn)}><span>${h(nome)}${sub ? `<small>${sub}</small>` : ''}</span><b class="${cor}">${n}</b></button>`;
  const corDe = (n) => (n > CJ.MAX.muito ? 'av' : n <= CJ.MAX.bom ? 'ok' : '');
  const lado = `<div class="jm-lista">${m.nos.length ? lin('O mapa todo', m.nos.length, '', !JM.jn && !JM.dest && !JM.grava, () => mudarJm({ jn: '', dest: '', todos: true })) : ''}
${js.length ? `<h4>Jornadas</h4>${js.map(({ j, c, v }) => lin(j.titulo, c ? v.n + (m.tipo === 'passos' ? 1 : 0) : '?', !c || c.partido ? 'av' : corDe(v.n), JM.jn === j.id && !JM.grava, () => mudarJm({ jn: j.id, dest: '' }), !c ? 'falta o caminho' : c.partido ? 'partiu-se' : v.melhor && m.tipo === 'ecras' ? `há um com ${v.melhor.passos.length}` : '')).join('')}` : ''}
${outros.length ? `<h4>Onde mais se chega</h4>${outros.map((x) => lin(x.nome, m.longe.get(x.id), corDe(m.longe.get(x.id)), !JM.jn && JM.dest === x.id, () => mudarJm({ sel: x.id, jn: '', dest: x.id }))).join('')}` : ''}
${sem.length && m.tipo === 'ecras' ? `<h4>Sem caminho</h4>${sem.map((x) => lin(x.nome, '–', 'av', JM.sel === x.id, () => mudarJm({ sel: x.id, jn: '', dest: x.id }))).join('')}` : ''}</div>`;
  const e = caminhoJm(m);
  const nada = !m.nos.length;
  if (nada) return abas + cartao(PCOD.aLerCod ? '<p class="espera" role="status"><b>A ler os ecrãs e os cliques…</b> Não gasta IA.</p>' : `<h2>Ainda não se sabe o que faz ${h(a.nome)}</h2><p>${a.tipo === 'sistema' ? 'Escreva os passos: o que o faz começar, o que faz, e quem fica a saber.' : 'Os caminhos fazem-se dos ecrãs. Desenhe o primeiro, ligue o repositório, ou escreva os passos.'}</p><div class="fila">${bt('Escrever os passos', () => editarJornada(null, a.nome, a.tipo), 'p')}${a.tipo === 'sistema' ? '' : bt('Desenhar um ecrã', gerarEcra, 's')}${bt('Pedir à IA uma proposta', rascunhoDe('jornadas'), 's')}</div>`);
  setTimeout(() => { const el = document.querySelector('.jm-mapa'); if (el) { el.scrollLeft = JM.x; el.scrollTop = JM.y; } }, 0);
  const j = e?.j;
  const mapa = svgJm(m, e?.c, `Por onde anda ${a.nome}, e em que toca`);
  const longos = [...js.filter((x) => x.v && !x.c.partido && x.v.n > CJ.MAX.muito), ...outros.filter((x) => m.longe.get(x.id) > CJ.MAX.muito)].length;
  const resumo = `<h2>${h(a.nome)}: por onde anda</h2><p>${m.tipo === 'ecras' ? `${conta(m.nos.length, 'ecrã', 'ecrãs')} e ${conta(m.nos.reduce((n, x) => n + x.cliques.length, 0), 'clique', 'cliques')}.${Math.max(0, ...m.longe.values()) ? ` O mais longe fica a ${contaJm(m, Math.max(...m.longe.values()))}.` : ''}${m.soltos.size ? ` ${m.soltos.size === 1 ? 'De um' : `De ${m.soltos.size}`} não se vê no código como se chega: ${m.soltos.size === 1 ? `abra-o, e diga se é onde ${h(a.nome)} começa, ou que botão o abre` : `abra-os, e diga se é onde ${h(a.nome)} começa, ou que botão os abre`}.` : ''}${longos ? ` ${longos === 1 ? 'Há um objectivo que pede' : `Há ${longos} objectivos que pedem`} mais de ${CJ.MAX.muito}.` : ''}` : 'Cada caixa é um passo, e cada linha o que o faz andar.'}</p>`;
  const acoes = e?.c && !JM.grava ? `<div class="fila">${j ? (m.tipo === 'ecras' ? `${e.c.deduzido ? bt('É este, guardar', () => guardarCaminhoJm(j.id, e.c), 'p') : ''}${!e.c.deduzido && !e.c.partido && j.estado !== 'aprovada' ? bt('Está certo, aprovar', () => mudar('jornada_aprovar', { id: j.id }), 'p') : ''}${bt('Mostrar outro caminho', () => gravarJm(m, j), 's')}` : '') + bt('Ver os passos', () => { S.jn = j.id; S.jv = 'passos'; desenhar(); }, 's') : e.c.passos.length ? bt('Guardar como jornada', () => novaDoCaminho(a, e.c, m), 'p') : ''}</div>` : '';
  const topo = JM.grava ? barraGravaJm(m) : e ? (e.c && !e.c.passos.length && !j ? `<h2>${h(nomeJm(m, e.c.destino))}</h2><p class="m">É por aqui que ${h(a.nome)} começa.</p>` : dizerJm(m, a, e)) : JM.dest ? `<h2>${h(nomeJm(m, JM.dest))}</h2><p>Não encontrei como ${h(a.nome)} chega aqui. Diga em que ecrã está o botão que o abre.</p>` : resumo;
  return `${abas}<div class="jm">${cartao(`${lado}<div class="fila">${m.tipo === 'ecras' ? bt('Mostrar um caminho', () => gravarJm(m), 's') : ''}${bt(a.tipo === 'sistema' ? 'Escrever outro' : 'Escrever passos', () => editarJornada(null, a.nome, a.tipo))}</div>`, 'jm-lado')}<section class="b em-foco jm-mesa">${PCOD.aLerCod ? '<p class="espera" role="status">A ler a versão de agora dos ecrãs…</p>' : ''}${topo}${e?.c?.passos.length ? tiraJm(m, e.c) : ''}${acoes}${mapa}<p class="m">${JM.grava ? '' : m.tipo === 'ecras' ? 'Cada linha dentro de uma caixa é um clique. Toque num ecrã para ver o caminho até ele. Com ↩, volta atrás; sem seta, fica no mesmo ecrã.' : 'Toque numa caixa para ver o caminho até ela.'}</p></section></div>${ecraEscolhidoJm(m, a)}`;
}
