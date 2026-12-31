/**
 * Nova plataforma, o Mapa: do negócio ao código, módulo a módulo. A mesma agenda é uma razão, uma
 * jornada, dezoito promessas, uma parte do desenho e uma pasta de código: aqui vêem-se juntas, e
 * cada uma abre as outras.
 *
 * As ligações calcula-as fio.js do que já está escrito. Esta página mostra-as, diz de onde vêm, e
 * pede um «sim» às que são só parecença. O mesmo cartão («Do negócio ao código») aparece em cada
 * requisito, jornada, decisão, ecrã, mudança e função.
 */
/* eslint-disable no-unused-vars, no-undef */
const MP = { modo: 'lista', so: '', memo: null, aLer: false, propostas: [], disseram: '', aPensar: false, casa: null, placa: null, chave: '', marcados: new Set(), inteiras: new Set() };
FONTES.codigo = () => api(`${Q()}/workspace/code-index`);

// ---- juntar --------------------------------------------------------------------------------
/** O fio deste projecto. Só se volta a fazer quando uma das fontes mudou. */
function fioAgora() {
  const de = [S.d.nova, S.d.pasta, S.d.projecto, S.d.tarefas, S.d.mockups, S.d.codigo, S.sub];
  if (MP.memo && de.every((x, i) => x === MP.memo.de[i])) return MP.memo.fio;
  const fio = Fio.fazer(Fio.deProjecto({
    n: N(), snap: foto(), daqui: doProjecto('requirements'), perguntas: lista(N().perguntas?.projecto), regras: N().regrasTodas, tarefas: lista(S.d.tarefas).filter((t) => !t.aiRun),
    ecras: S.d.mockups === undefined ? [] : todosEcras(), indice: S.d.codigo || null, nomeArea: (s) => nomeCapacidade(s.capability),
  }));
  MP.memo = { de, fio };
  return fio;
}
/** Lê o que falta para ligar, sem ninguém esperar por isso, e volta a desenhar se ninguém estiver a escrever. */
async function lerParaFio() {
  if (MP.aLer || !S.pid || ehCliente()) return;
  const { pid } = S;
  const outraVez = () => { if (pid === S.pid && (!aEscrever() || document.activeElement?.dataset?.m === 'busca') && !document.querySelector('dialog[open]')) desenhar(); };
  MP.aLer = true;
  try {
    if (await ler('pasta', 'tarefas', 'mockups')) outraVez();
    if (pid === S.pid && ligada() && await ler('codigo')) outraVez();
  } finally { MP.aLer = false; }
}
const codigoAVir = () => Boolean(ligada()) && S.d.codigo === undefined && !falhou('codigo');
/** O código que o requisito nomeia já foi encontrado? Só se sabe depois de ler o código. */
const temCodigoReq = (r) => Boolean(S.d.codigo) && fioAgora().noCodigo(r.chave);
const guardarFios = (sim, nao = []) => mudar('fios_guardar', { sim: sim.map(({ a, b, porque }) => ({ a, b, porque })), nao: nao.map(({ a, b, porque }) => ({ a, b, porque })) });
const irMapa = (mod = '') => { S.q = ''; return ir({ pag: 'Mapa', mod, tarefa: '' }); };
/** A porta do Mapa: não é uma página de todos os dias, é onde se vai quando se quer saber tudo sobre uma parte. */
function investigar(id = '') {
  const m = id && !porLer('pasta') ? fioAgora().modulo(fioAgora().moduloDe(id)) : null;
  return cartao(`<div class="w">${linhaSimples(`<b>Investigar ${m ? `«${h(m.nome)}» ` : ''}a fundo</b>`, 'Abrir', () => irMapa(m?.id), m ? 'Porque existe, quem o usa, o que promete, e que código o faz' : 'No Mapa: porque existe cada parte, quem a usa, o que promete, e que código a faz')}</div>`, 'junto');
}
/** Uma ponta do módulo, para o ligar a outra coisa: a área, ou a parte quando não há área. */
const pontaDe = (m) => m.areas[0] || m.blocos[0];

// ---- abrir uma coisa, para ler --------------------------------------------------------------
const partido = (t) => String(t || '').split(/\n{2,}|\n(?=\s*(?:[-*]|\d+\.)\s)/).map((x) => semMarcas(x)).filter(Boolean).map((x) => `<p>${h(x.replace(/^[-*]\s+/, ''))}</p>`).join('');
const verRazao = (no) => abrirEcra(no.nome, () => {
  const i = S.sub ? -1 : seguidas().findIndex((q) => q.id === no.ref);
  return cartao(`<p class="m">Uma razão do negócio</p><div class="mp-texto">${partido(no.frase)}</div><div class="fila">${bt('Mudar no Canvas', async () => { await ir({ pag: 'Canvas', sub: '', vista: 'guiado' }); if (i >= 0) { S.qn = i; desenhar(); } }, 's')}</div>`, 'foco') + cartaoFio(no.id);
});
const verRegra = (no) => abrirEcra(curto(no.nome, 140), () => cartao(`<p class="m">Uma regra do negócio</p><p class="frase1">${h(no.nome)}</p>${no.frase ? `<p class="m">${h(no.frase)}</p>` : ''}<div class="fila">${bt('Ver todas as regras', () => ir({ pag: 'Canvas', sub: '', tab: 'Sucesso e limites' }), 's')}</div>`, 'foco') + cartaoFio(no.id));
const verJornada = (no) => abrirEcra(no.nome, () => {
  const j = N().jornadas.find((x) => x.id === no.ref);
  if (!j) return cartao('<h2>Já não existe</h2>');
  const d = desenhoAgora(j);
  return cartao(`<div class="fila entre"><p class="m">${h(j.quem)}. ${j.estado === 'aprovada' ? 'Aprovada.' : 'Em rascunho.'}</p>${bt('Mudar', () => abrirJornada(j.id), 's')}</div>${d.passos.length ? `<div class="cd-desenho">${svgPercurso(d)}</div>` : ''}${j.falha ? `<p class="m">Se correr mal: ${h(j.falha)}</p>` : ''}`, 'completo') + cartaoFio(no.id);
});
/** Uma decisão, para ler: o que se decidiu primeiro, e o porquê logo a seguir. */
const verDecisao = (file) => abrirEcra(curto(semMarcas([...lista(foto().decisions), ...lista(S.d.decisoes?.adrs)].find((x) => x.file === file)?.title || nomeFicheiro(file)), 140), () => {
  const a = lista(S.d.decisoes?.adrs).find((x) => x.file === file) || lista(foto().decisions).find((x) => x.file === file);
  if (!a) return cartao('<h2>Já não existe</h2><p>Mudou de nome, ou saiu do repositório.</p>');
  const parte = (t, x) => (partido(x) ? `<h3>${t}</h3><div class="mp-texto">${partido(x)}</div>` : '');
  return cartao(`<h3>O que se decidiu</h3><div class="mp-texto">${partido(a.decision) || '<p class="m">Ainda não está escrito.</p>'}</div>${parte('Porquê', a.context)}${parte('O que se ganha, e o que custa', a.consequences)}<div class="fila">${bt('Abrir o ficheiro', () => abrirFicheiro(file, a.title), 's')}</div>`, 'foco') + cartaoFio(`decisao:${file}`);
});
const verTabela = (no) => abrirEcra(no.nome, () => {
  const t = lista(S.d.codigo?.tables).find((x) => x.name === no.ref);
  const cols = lista(t?.columns).map((c) => (typeof c === 'string' ? c : c.name)).filter(Boolean);
  return cartao(`<p class="m">Uma tabela${t?.file ? `, criada em ${h(t.file)}` : ''}</p>${cols.length ? `<p>Guarda: ${h(cols.join(', '))}.</p>` : ''}`, 'foco') + cartaoFio(no.id);
});
/** Uma função, para ler ali mesmo: o que faz, que promessas cumpre, e o código. Volta-se ao que se estava a ler. */
async function verFuncao(path, s) {
  const antes = S.ecra;
  if (COD.pid !== S.pid) Object.assign(COD, { pid: S.pid, b: '', nivel: [], pastas: {}, texto: {}, ix: null, raw: null, erro: '', chave: '' });
  const f0 = lista(S.d.codigo?.files).find((x) => x.path === path);
  abrirEcra(f0?.symbols[s]?.n || nomeDe(path), () => {
    if (COD.erro) return cartao(`<h2>Não consegui ler o código</h2><p>${h(COD.erro)}</p>`);
    const f = COD.ix?.files.find((x) => x.path === path);
    if (!f) return '<p class="espera">A abrir o código…</p>';
    const x = f.symbols[s];
    const serve = fioDoCodigo(path, x?.n);
    const nele = pecasDoFicheiro(path, x?.n);
    return cartao(`<p class="m">${h(x ? maiuscula(TIPO_CODIGO[x.k] || 'função') : 'Ficheiro')}, em ${h(path)}</p><p class="frase1">${h((x || f).d || nele[0]?.faz || 'Ainda ninguém disse o que faz.')}</p>${quemDisse(x || f)}${serve}${nele.length ? `<dl class="mp-fio"><dt>No plano do código</dt><dd>${nele.map((p) => eloPecaCod(p)).join('')}</dd></dl>` : ''}${x ? vizinhos(f, x, (onde, k) => () => (k >= 0 ? verFuncao(onde, k) : irFuncao(onde))) : ''}<div class="fila">${bt('Abrir no ficheiro inteiro', () => irFuncao(path, s), 's')}</div>`, 'foco') + cartao(`<h3>O código</h3>${x ? linhasDoCodigo(f, x) : ''}`, 'completo');
  });
  if (antes) S.ecra.antes = antes;
  const eu = S.ecra;
  if (!COD.ix) await abrirCodigo();
  if (S.ecra !== eu || !COD.ix || s < 0) return;
  Object.assign(COD, { path, s });
  await lerTextoCodigo(path);
}
async function irFuncao(path, s = -1) {
  Object.assign(COD, { pid: S.pid, b: '', path, s, modo: 'ler', nivel: [], pastas: { [pastaDe(path)]: true } });
  S.cg = '';
  await ir({ pag: 'Desenho', sub: '', lente: 'codigo', pai: '', sel: '', comp: null, vista: 'guiado', dq: '' });
  if (!COD.ix) await abrirCodigo();
  if (s >= 0 && COD.ix) await lerTextoCodigo(path);
  document.querySelector('.cod-linha[aria-expanded=true], .cod-aberto')?.scrollIntoView({ block: 'center' });
}
/** Abre qualquer coisa do projecto, para ler. Voltar volta ao que se estava a ver, mesmo dentro de outra. */
const abrirNo = (id) => async () => {
  const f = fioAgora();
  const no = f.nos.get(id);
  if (!no) throw new Error('Isto já não existe. Recarregue a página.');
  const antes = S.ecra;
  S.busca = '';
  const r = no.tipo === 'requisito' ? todosRequisitos().find((x) => x.chave === no.ref) : null;
  if (no.tipo === 'requisito') { if (!r) throw new Error('Este requisito é de outro subprojecto.'); await verRequisito(r)(); }
  if (no.tipo === 'razao') verRazao(no);
  if (no.tipo === 'regra') verRegra(no);
  if (no.tipo === 'jornada') verJornada(no);
  if (no.tipo === 'decisao') verDecisao(no.ref);
  if (no.tipo === 'dados') verTabela(no);
  if (no.tipo === 'ecra') return abrirEcraNo(no.ref);
  if (no.tipo === 'tarefa') return ir({ pag: 'Trabalho', tarefa: no.ref });
  if (no.tipo === 'codigo') return no.s >= 0 ? verFuncao(no.path, no.s) : irFuncao(no.path);
  if (no.tipo === 'area' || (no.tipo === 'bloco' && f.moduloDe(id))) return irMapa(f.moduloDe(id));
  if (no.tipo === 'bloco') { const b = bloco(no.ref); await ir({ pag: 'Desenho', sub: '', lente: DE_FORA.includes(b?.tipo) ? 'volta' : 'apps' }); return ir({ pai: b?.pai || '', sel: no.ref }); }
  if (antes && S.ecra && S.ecra !== antes) S.ecra.antes = antes;
  return null;
};

// ---- ligar à mão ----------------------------------------------------------------------------
/** Escolher de uma lista o que se liga a `a`. O que se parece mais vem primeiro. */
function escolherLigar(titulo, a, candidatos, texto = '') {
  MP.marcados = new Set();
  S.q = '';
  const antes = S.ecra;
  const ps = Fio.raizes(texto);
  const nota = (c) => Fio.raizes(`${c.nome} ${c.frase || ''}`).filter((p) => ps.includes(p)).length;
  const naOrdem = candidatos.map((c) => [c, nota(c)]).sort((x, y) => y[1] - x[1] || x[0].nome.localeCompare(y[0].nome, 'pt')).map(([c]) => c);
  abrirEcra(titulo, () => {
    const l = naOrdem.filter((c) => passa(c.nome, c.frase || ''));
    const n = MP.marcados.size;
    return cartao(`${naOrdem.length > 8 ? `<input class="i" type="search" data-m="q" value="${h(S.q)}" aria-label="Procurar nesta lista" placeholder="Procurar" />` : ''}<div class="w">${l.slice(0, 40).map((c) => `<label class="marca"><input type="checkbox" ${MP.marcados.has(c.id) ? 'checked' : ''} ${faz(() => { if (MP.marcados.has(c.id)) MP.marcados.delete(c.id); else MP.marcados.add(c.id); desenhar(); })} /> <span><b>${h(curto(semMarcas(c.nome), 140))}</b>${c.frase ? `<br><span class="m">${h(curto(semMarcas(c.frase), 150))}</span>` : ''}</span></label>`).join('') || '<p class="m">Ainda não há nada para ligar aqui.</p>'}</div>${l.length > 40 ? '<p class="m">Mostro 40. Escreva uma palavra para encontrar as outras.</p>' : ''}
<div class="fila">${bt(n ? `Ligar ${n}` : 'Escolha o que quer ligar', async () => { if (!n) throw new Error('Marque primeiro uma linha.'); const sim = [...MP.marcados].map((b) => ({ a, b, porque: '' })); S.q = ''; await guardarFios(sim); S.ecra = antes || null; desenhar(); }, n ? 'p' : 's')}</div>`, 'completo');
  });
  S.ecra.antes = antes;
}
const nosDe = (...tipos) => [...fioAgora().nos.values()].filter((x) => tipos.includes(x.tipo));
function ligarNoModulo(m, tipos) {
  const f = fioAgora();
  const certos = new Set(tipos.flatMap((t) => lista(m.itens[t]).filter((y) => y.de !== 'talvez').map((y) => y.id)));
  const quais = tipos.includes('requisito') && !m.areas.length ? ['area'] : tipos;
  escolherLigar(`O que mais é de «${m.nome}»?`, pontaDe(m), nosDe(...quais).filter((x) => !certos.has(x.id) && !x.fora && !(x.tipo === 'bloco' && (m.blocos.includes(x.id) || blocosDentro(x.ref)))), `${m.nome} ${m.frase} ${lista(m.itens.requisito).map((y) => f.nos.get(y.id).nome).join(' ')}`);
}
const blocosDentro = (id) => N().blocos.some((b) => b.pai === id);
const ligarAoModulo = (no) => escolherLigar(`De que módulo é «${curto(no.nome, 60)}»?`, no.id, fioAgora().modulos.map((m) => ({ id: pontaDe(m), nome: m.nome, frase: m.frase })), `${no.nome} ${no.frase || ''}`);

// ---- as ligações, em cada coisa ---------------------------------------------------------------
const DE_ONDE = { dito: 'Ligado por uma pessoa, ou dito no próprio texto', lido: 'Lido do que está escrito', talvez: 'Parece-se. Falta confirmar' };
const tipoNo = (no) => (no.tipo === 'codigo' && /^[A-Z]+ \//.test(no.nome) ? 'Endereço' : maiuscula(Fio.nomeTipo(no.tipo)));
const nomeNo = (no) => (no.tipo === 'codigo' ? no.nome : curto(semMarcas(no.nome), 110));
const eloNo = (y, f) => { const no = f.nos.get(y.id); return no ? `<button type="button" class="mp-elo ${no.tipo === 'codigo' ? 'cod' : ''} ${y.de === 'talvez' ? 'talvez' : ''}" title="${h([DE_ONDE[y.de], y.porque].filter(Boolean).join(': '))}" ${faz(abrirNo(y.id))}>${h(nomeNo(no))}${no.tipo === 'codigo' && no.faz ? `<small>${h(curto(no.faz, 90))}</small>` : ''}</button>` : ''; };
/** O mesmo cartão em todo o lado: de que módulo é, porque existe, quem o faz, e que código o cumpre. */
function cartaoFio(id, { junto = false } = {}) {
  if (!S.pid || ehCliente()) return '';
  setTimeout(lerParaFio, 0);
  const f = fioAgora();
  const x = f.de(id);
  if (!x) return '';
  const mods = x.modulos.map((y) => ({ ...y, m: f.modulo(y.id) })).filter((y) => y.m);
  const linhasF = Fio.TIPOS.map(([t, nome]) => {
    if (t === x.no.tipo) return '';
    // A parte com o nome do módulo já está no cimo do cartão.
    if (t === 'bloco' && !x.proprios.some((y) => y.id.startsWith('bloco:'))) return '';
    const eus = x.proprios.filter((y) => y.id.startsWith(`${t}:`)).sort((a, b) => Number(a.de === 'talvez') - Number(b.de === 'talvez'));
    const seus = eus.length ? eus : x.herdados.filter((y) => y.id.startsWith(`${t}:`) && y.de !== 'talvez');
    if (!seus.length && x.no.tipo === 'requisito' && mods[0] && ((t === 'razao' && mods[0].m.falta.includes('razao')) || (t === 'jornada' && mods[0].m.falta.includes('jornada')))) { const parece = t === 'razao' ? [...mods[0].m.itens.razao, ...mods[0].m.itens.regra] : mods[0].m.itens.jornada; return `<dt>${nome}</dt><dd>${parece.slice(0, 2).map((y) => eloNo(y, f)).join('')}${parece.length ? elo('Parece ser isto. Confirmar', confirmarLigacoes) : elo('Ainda ninguém disse. Ligar', () => ligarNoModulo(mods[0].m, t === 'razao' ? ['razao', 'regra'] : ['jornada']))}</dd>`; }
    if (!seus.length) return t === 'codigo' && x.no.tipo === 'requisito' && codigoAVir() ? `<dt>${nome}</dt><dd class="m">A ler o código…</dd>` : '';
    const max = eus.length ? 6 : 3;
    return `<dt>${nome}</dt><dd>${seus.slice(0, max).map((y) => eloNo(y, f)).join('')}${seus.length > max ? (mods[0] ? elo(`e mais ${seus.length - max}`, () => irMapa(mods[0].id)) : `<span class="m">e mais ${seus.length - max}</span>`) : ''}${eus.length ? '' : '<span class="m">pelo módulo</span>'}</dd>`;
  }).join('');
  const talvez = mods.filter((y) => y.de === 'talvez');
  const chips = mods.map((y) => `<button type="button" class="mp-mod ${y.de === 'talvez' ? 'talvez' : ''}" ${faz(() => irMapa(y.id))}>${h(y.m.nome)}</button>`).join('');
  const pergunta = talvez.length ? `<div class="mp-pergunta"><span>${talvez.length === 1 ? `É mesmo de «${h(talvez[0].m.nome)}»?` : `É de ${h(talvez.map((y) => `«${y.m.nome}»`).join(' e de '))}?`} <span class="m">Pelas palavras, parece.</span></span><span class="fila junta">${bt('Sim', () => guardarFios(talvez.map((y) => ({ a: pontaDe(y.m), b: id, porque: y.porque }))), 's')}${bt('Não', () => guardarFios([], talvez.map((y) => ({ a: pontaDe(y.m), b: id }))))}</span></div>` : '';
  const noPlano = noPlanoDoCodigo(id);
  const podeLigar = !['requisito', 'bloco', 'area', 'codigo', 'dados'].includes(x.no.tipo);
  return cartao(`<div class="fila entre"><h3>Do negócio ao código</h3><span class="fila junta">${chips || '<span class="m">Ainda sem módulo</span>'}</span></div>${pergunta}${linhasF || noPlano ? `<dl class="mp-fio">${linhasF}${noPlano}</dl>` : talvez.length ? '' : '<p class="m">Ainda não está ligado a nada.</p>'}<div class="elos">${mods[0] ? elo(`Investigar «${mods[0].m.nome}» a fundo`, () => irMapa(mods[0].id)) : ''}${podeLigar ? elo('Ligar a um módulo', () => ligarAoModulo(x.no)) : ''}</div>`, `completo ${junto ? 'junto' : ''}`);
}
/** Uma função, para trás: as promessas que a nomeiam, ou o módulo em que está. */
function fioDoCodigo(path, nome = '', soPromessas = false) {
  setTimeout(lerParaFio, 0);
  const f = fioAgora();
  const x = f.doCodigo(path, nome);
  const m = f.modulo(x.modulo);
  if (!x.requisitos.length && (!m || soPromessas)) return '';
  return `<p class="mp-serve"><span class="m">${x.requisitos.length ? 'Cumpre' : 'É de'}</span> ${x.requisitos.slice(0, 4).map((y) => eloNo(y, f)).join('')}${m ? `<button type="button" class="mp-mod" ${faz(() => irMapa(m.id))}>${h(m.nome)}</button>` : ''}</p>`;
}

// ---- confirmar ---------------------------------------------------------------------------------
/** Tudo o que espera por um «sim»: o que se parece, e o que a IA propôs. */
function porConfirmarTudo() {
  const f = fioAgora();
  const chave = (x) => [x.a, x.b].sort().join('|');
  const ja = new Set(N().fios?.map(chave));
  const daIA = MP.propostas.filter((x) => !ja.has(chave(x)) && f.nos.has(x.a) && f.nos.has(x.b)).map((x) => ({ ...x, modulo: f.moduloDe(x.a), ia: true }));
  const vistos = new Set(daIA.map(chave));
  return [...daIA, ...f.porConfirmar.filter((x) => !vistos.has(chave(x)))];
}
const confirmarLigacoes = () => abrirEcra('Confirmar as ligações', () => {
  const f = fioAgora();
  const l = porConfirmarTudo();
  if (!l.length) return cartao(`<h2>Está tudo confirmado</h2><p>${h(MP.disseram || 'As ligações que faltarem fazem-se em cada módulo.')}</p>${bt('Ver o mapa', fecharEcra, 'p')}`, 'verde');
  const grupos = [...l.reduce((m, x) => m.set(x.modulo, [...(m.get(x.modulo) || []), x]), new Map())];
  const uma = (x) => { const no = f.nos.get(x.b); return `<div class="mp-conf"><span><span class="m">${h(no.tipo === 'bloco' ? 'Parte da aplicação que o faz' : maiuscula(Fio.nomeTipo(no.tipo)))}${x.ia ? ', proposto pela IA' : ''}</span><br>${elo(nomeNo(no), abrirNo(x.b))}<br><span class="m">${h(x.ia ? x.porque : no.frase ? curto(semMarcas(no.frase), 170) : maiuscula(x.porque))}</span></span><span class="fila junta">${bt('Sim', () => guardarFios([x]), 's', `aria-label="${h(`Sim, ${nomeNo(no)} é de ${f.modulo(x.modulo)?.nome}`)}"`)}${bt('Não', () => guardarFios([], [x]))}</span></div>`; };
  return cartao(`<h2>${conta(l.length, 'ligação espera', 'ligações esperam')} pelo seu sim</h2><p>Falam das mesmas coisas, ou têm nomes parecidos. Só contam depois de alguém dizer que sim. A um «não», não se volta a perguntar.</p>${MP.disseram ? `<p class="m">${h(MP.disseram)}</p>` : ''}`)
    + grupos.slice(0, 12).map(([mod, xs]) => cartao(`<div class="fila entre"><h3>${h(f.modulo(mod)?.nome || 'Sem módulo')}</h3>${xs.length > 1 ? bt(`Sim às ${xs.length}`, () => guardarFios(xs), 's') : ''}</div>${xs.map(uma).join('')}`, 'junto')).join('')
    + (grupos.length > 12 ? cartao(`<p class="m">E mais ${grupos.length - 12} módulos, depois destes.</p>`, 'junto') : '');
});
/** A IA lê o que ficou por ligar e propõe. Nada se guarda sem um sim. */
async function pedirLigacoes() {
  if (MP.aPensar) return;
  MP.aPensar = true;
  desenhar();
  try {
    const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'ligar' } });
    MP.propostas = lista(r.liga);
    MP.disseram = lista(r.projecto).length ? `A IA diz que são do projecto inteiro, e de nenhum módulo: ${r.projecto.map((x) => `«${curto(x, 60)}»`).join(', ')}.` : '';
    if (!MP.propostas.length) avisar('A IA não encontrou mais ligações.'); else confirmarLigacoes();
  } finally { MP.aPensar = false; desenhar(); }
}

// ---- a página ------------------------------------------------------------------------------------
const FALTA_MOD = { razao: 'o porquê', jornada: 'quem o usa', requisito: 'o que promete', bloco: 'onde está o código' };
const eMais = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0] || '');
function linhaMod(m) {
  const n = m.itens.requisito.length;
  const diz = m.frase || m.itens.requisito.slice(0, 2).map((y) => semMarcas(fioAgora().nos.get(y.id).nome)).join('. ');
  return linhaSimples(`<b>${h(m.nome)}</b>`, n ? conta(n, 'promessa', 'promessas') : 'Sem promessas', () => irMapa(m.id), [maiuscula(curto(semMarcas(diz), 110)), m.falta.length ? `Falta ${eMais(m.falta.map((k) => FALTA_MOD[k]))}` : ''].filter(Boolean).map((x) => x.replace(/\.$/, '')).join('. '), m.falta.length ? 'm' : 'e ok');
}
/** Dentro de um módulo, a página tem o nome dele. */
const moduloAberto = () => { if (S.pag !== 'Mapa' || !S.mod || porLer('pasta')) return null; const f = fioAgora(); return f.modulo(S.mod) || f.modulo(f.moduloDe(S.mod)); };
function paginaMapa() {
  setTimeout(lerParaFio, 0);
  if (porLer('pasta')) return '<p class="espera">A juntar o que está escrito…</p>';
  const f = fioAgora();
  const aberto = moduloAberto();
  if (aberto) return paginaModulo(aberto, f);
  const com = f.modulos.filter((m) => m.areas.length || m.itens.requisito.length);
  const l0 = com.length ? com : f.modulos;
  const sem = com.length ? f.modulos.filter((m) => !com.includes(m)) : [];
  if (!l0.length) return cartao(`<h2>Ainda não há o que ligar</h2><p>O mapa nasce dos requisitos, por área, e das partes do Desenho. Comece por um dos dois.</p><div class="fila">${bt('Escrever requisitos', () => ir({ pag: 'Requisitos' }), 'p')}${bt('Desenhar as partes', () => ir({ pag: 'Desenho' }), 's')}</div>`, 'foco');
  const l = (MP.so ? l0.filter((m) => m.falta.includes(MP.so)) : l0).filter((m) => passa(m.nome, m.frase, ...m.itens.requisito.map((y) => f.nos.get(y.id)?.nome)));
  const espera = porConfirmarTudo().length;
  const inteiros = l0.filter((m) => !m.falta.length).length;
  const faltam = l0.some((m) => m.falta.some((k) => ['razao', 'jornada'].includes(k)));
  const passo = (k, nome, valor, sub) => `<button type="button" class="mp-passo" aria-pressed="${MP.so === k}" ${k ? faz(() => { MP.so = MP.so === k ? '' : k; MP.modo = 'lista'; desenhar(); }) : 'disabled'}><span class="m">${nome}</span><b>${valor}</b><span class="m">${sub}</span></button>`;
  const tem = (k) => l0.filter((m) => !m.falta.includes(k)).length;
  const cobertura = cartao(`<h2>${inteiros === l0.length ? 'Tudo vai do porquê ao código' : `${inteiros} de ${conta(l0.length, 'módulo vai', 'módulos vão')} do porquê ao código`}</h2>
<div class="mp-passos">${passo('razao', 'Porquê', tem('razao'), `de ${l0.length} módulos`)}${passo('jornada', 'Quem usa', tem('jornada'), `de ${l0.length} módulos`)}${passo('requisito', 'O que promete', f.contas.requisitos, 'promessas')}${passo('bloco', 'Código', ligada() ? (codigoAVir() ? '…' : f.contas.noCodigo) : 'Por ligar', !ligada() ? 'falta o repositório' : codigoAVir() ? 'a ler o código, uns segundos' : 'promessas com o código encontrado')}</div>
<div class="fila">${espera ? bt(`Confirmar ${conta(espera, 'ligação', 'ligações')}`, confirmarLigacoes, 's') : ''}${faltam ? bt(MP.aPensar ? 'A IA está a ler…' : 'Pedir à IA as que faltam', pedirLigacoes, 's', MP.aPensar ? 'disabled' : '') : ''}</div>`, 'completo');
  const modo = (k, t) => `<button type="button" class="t" aria-pressed="${MP.modo === k}" ${faz(() => { MP.modo = k; desenhar(); })}>${t}</button>`;
  const cab = `<div class="fila entre"><h3>${MP.so ? `Falta dizer ${FALTA_MOD[MP.so]}` : 'Os módulos'} <small>${l.length}</small></h3><div class="vistas" role="group" aria-label="Como ver">${modo('lista', 'Lista')}${modo('desenho', 'Diagrama')}</div></div>`;
  const procura = l0.length > 6 ? `<label class="so-leitor" for="mp-q">O que quer investigar?</label><input class="i" id="mp-q" type="search" data-m="q" value="${h(S.q || '')}" placeholder="O que quer investigar? Por exemplo: agenda, pagamentos" />` : '';
  return falta('pasta', 'o repositório')
    + (MP.modo === 'desenho' ? cartao(`${cab}<div data-mapa-quadro style="width:100%"><p class="m">A desenhar…</p></div><p class="dica">Uma seta diz que um módulo precisa do outro. Toque duas vezes num para o abrir.</p>`, 'mesa-c4 em-foco') + cobertura
      : cartao(`${procura}${cab}<div class="w">${l.map(linhaMod).join('') || `<p class="m">${S.q ? 'Nenhum módulo fala disso. Em «Procurar», no menu, encontra também funções e decisões.' : 'Não falta em nenhum.'}</p>`}</div>${MP.so ? elo('Ver todos', () => { MP.so = ''; desenhar(); }) : ''}`, 'junto')
        + cobertura + (sem.length && !MP.so && !S.q ? `<details class="dobra"><summary>${conta(sem.length, 'parte do desenho', 'partes do desenho')} sem nenhuma promessa escrita</summary>${cartao(`<p class="m">Existem no código ou no desenho, e nenhum requisito diz para que servem.</p><div class="w">${sem.map(linhaMod).join('')}</div>`, 'junto')}</details>` : ''));
}
/** Um módulo: quatro colunas, do porquê ao código. Tocar numa coisa abre-a; passar por cima mostra a que se liga. */
function paginaModulo(m, f) {
  const todos = Object.values(m.itens).flat().map((y) => y.id);
  const indice = new Map(todos.map((id, i) => [id, i]));
  const atados = (id) => lista(f.de(id)?.proprios).map((y) => indice.get(y.id)).filter((i) => i !== undefined).join(',');
  const sugestao = (y) => f.porConfirmar.find((p) => p.modulo === m.id && p.b === y.id) || { a: pontaDe(m), b: y.id, porque: y.porque };
  const peca = (y, varios) => {
    const no = f.nos.get(y.id);
    const talvez = y.de === 'talvez';
    return `<div class="mp-peca ${talvez ? 'talvez' : ''}" data-fio="${indice.get(y.id)}" data-ata="${atados(y.id)}"><button type="button" title="${h([DE_ONDE[y.de], y.porque].filter(Boolean).join(': '))}" ${faz(abrirNo(y.id))}>${varios ? `<small>${h(tipoNo(no))}</small>` : ''}<b class="${no.tipo === 'codigo' || no.tipo === 'dados' ? 'cod' : ''}">${h(nomeNo(no))}</b>${no.tipo === 'codigo' && no.faz ? `<span>${h(curto(no.faz, 100))}</span>` : ''}</button>${talvez ? `<span class="mp-sn"><span class="m">É daqui?</span>${bt('Sim', () => guardarFios([sugestao(y)]), 'k')}${bt('Não', () => guardarFios([], [sugestao(y)]), 'k')}</span>` : ''}</div>`;
  };
  const coluna = (nome, tipos, vazio, ligar) => {
    const l = tipos.flatMap((t) => m.itens[t]);
    const tudo1 = MP.inteiras.has(`${m.id}${nome}`);
    const max = tudo1 ? 999 : 7;
    return `<section class="mp-col"><h3>${nome}${l.length ? ` <small>${l.length}</small>` : ''}</h3>${l.slice(0, max).map((y) => peca(y, tipos.length > 1)).join('') || `<p class="m">${vazio}</p>`}${l.length > max ? elo(`Ver os ${l.length}`, () => { MP.inteiras.add(`${m.id}${nome}`); desenhar(); }) : ''}${ligar ? elo(l.length ? 'Ligar mais' : 'Ligar', () => ligarNoModulo(m, ligar)) : ''}</section>`;
  };
  const vizinho = (t, ids) => (ids.length ? `<p class="mp-viz"><span class="m">${t}</span> ${ids.map((id) => `<button type="button" class="mp-mod" ${faz(() => irMapa(id))}>${h(f.modulo(id).nome)}</button>`).join('')}</p>` : '');
  const b = m.blocos.map((id) => bloco(id.slice(6))).filter((x) => x?.ficheiros.length);
  const n = m.itens.requisito.length;
  const outros = (t, nome) => (m.itens[t].length ? cartao(`<h3>${nome} <small>${m.itens[t].length}</small></h3><div class="mp-lista">${m.itens[t].slice(0, 8).map((y) => peca(y, false)).join('')}</div>`, 'junto') : '');
  const pedirAqui = () => abrirMesa({ modulo: m.id });
  return `<div class="fila entre mp-topo"><div>${bt('‹ Todos os módulos', () => irMapa())}<p class="m">${n ? `${conta(n, 'promessa', 'promessas')}${S.d.codigo ? `, ${m.noCodigo} com o código encontrado` : ''}.` : 'Nenhuma promessa escrita.'}${m.falta.length ? ` Falta ${h(eMais(m.falta.map((k) => FALTA_MOD[k])))}.` : ''}</p></div><div class="fila">${bt('Pedir à IA sobre isto', pedirAqui, 'p')}${b.length ? bt('Ler o código', () => explorarCodigo(b[0]), 's') : ''}</div></div>
<div class="mp-cols em-foco">${coluna('Porquê', ['razao', 'regra'], 'Ninguém disse ainda porque existe.', ['razao', 'regra'])}${coluna('Quem usa', ['jornada', 'ecra'], 'Nenhuma jornada passa por aqui.', ['jornada', 'ecra'])}${coluna('O que promete', ['requisito'], 'Nenhum requisito.', m.areas.length ? null : ['requisito'])}${coluna('Como é feito', ['bloco', 'dados', 'codigo'], codigoAVir() ? 'A ler o código…' : 'Ninguém disse onde está o código.', ['bloco'])}</div>
${vizinho('Precisa de', m.precisa)}${vizinho('É preciso para', m.serve)}
${outros('decisao', 'Decisões que o governam')}${outros('tarefa', 'Mudanças')}`;
}
/** Passar por cima de uma coisa acende aquilo a que ela se liga. */
const acender = (ev) => {
  const x = ev.target.closest?.('[data-fio]');
  const casa = document.querySelector('.mp-cols');
  if (!casa) return;
  const ids = x ? new Set([x.dataset.fio, ...x.dataset.ata.split(',').filter(Boolean)]) : new Set();
  casa.classList.toggle('com', ids.size > 1);
  for (const y of casa.querySelectorAll('[data-fio]')) y.classList.toggle('aceso', ids.has(y.dataset.fio) || (x && y.dataset.ata.split(',').includes(x.dataset.fio)));
};
document.addEventListener('mouseover', acender);
document.addEventListener('focusin', acender);

// ---- o diagrama dos módulos -------------------------------------------------------------------------
/** O desenho dos módulos, para a largura que houver: serve o Mapa e a mesa de pedido. */
function desenhoDosModulos(largura) {
  const f = fioAgora();
  // Só os que têm promessas, ou que outros precisam: o resto era uma nuvem de caixas soltas.
  // Aquilo de que quase todos precisam (a base de dados) não se desenha: tapava as outras setas. Diz-se ao lado.
  const deTodos = f.modulos.filter((m) => m.serve.length > 7 && m.serve.length > f.modulos.length * 0.35);
  const ligados = f.modulos.filter((m) => !deTodos.includes(m) && (m.itens.requisito.length || m.precisa.length || m.serve.length));
  const comPromessas = ligados.filter((m) => m.itens.requisito.length);
  // Com muitos, ficam só os que prometem alguma coisa: quarenta caixas de uma vez não se lêem.
  const l = ligados.length > 24 && comPromessas.length > 3 ? comPromessas : ligados;
  // Quem precisa dos outros em cima, aquilo de que todos precisam em baixo. Tantas colunas quantas se lêem, e a altura que for precisa.
  l.sort((a, b) => (b.precisa.length - b.serve.length) - (a.precisa.length - a.serve.length));
  const id = (m) => `m${l.indexOf(m)}`;
  const colunas = Math.max(1, Math.min(6, Math.floor(largura / 210), l.length));
  const sitios = Object.fromEntries(l.map((m, i) => [id(m), [(i % colunas) * 250, Math.floor(i / colunas) * 128]]));
  const d = {
    schema_version: 1, diagram_type: 'architecture', meta: { title: 'Os módulos, e de que precisam', output: 'diagrama.html', locale: 'pt-PT', quality_profile: 'standard', canvas: { whole: true, positions: sitios } }, layout: { mode: 'auto' },
    components: l.map((m) => ({ id: id(m), type: 'backend', label: m.nome, sublabel: curto(semMarcas(m.frase), 30), caption: m.itens.requisito.length ? conta(m.itens.requisito.length, 'promessa', 'promessas') : 'sem promessas' })),
    connections: l.flatMap((m) => m.precisa.map((x) => f.modulo(x)).filter((x) => l.includes(x)).map((x) => ({ from: id(m), to: id(x) }))),
  };
  const altura = Math.round(Math.ceil(l.length / colunas) * 128 * Math.min(1.1, (largura - 56) / (colunas * 250 - 40))) + 300;
  return { texto: window.ArchifyDiagram.stringify(d), l, ligados, deTodos, colunas, altura };
}
function ligarMapa() {
  const sitio = document.querySelector('[data-mapa-quadro]');
  if (!sitio) return;
  if (!window.DiagramCanvas) { comQuadro().then(() => { if (document.querySelector('[data-mapa-quadro]')) desenhar(); }).catch((e) => avisar(e.message, null, true)); return; }
  const { texto, l, ligados, deTodos, colunas, altura } = desenhoDosModulos(sitio.clientWidth || 600);
  MP.casa = MP.casa || Object.assign(document.createElement('div'), { className: 'casa-quadro mp-quadro' });
  MP.casa.style.height = `${altura}px`;
  sitio.replaceWith(MP.casa);
  if (MP.chave === S.pid + texto) { MP.placa?.refresh(); return; }
  MP.chave = S.pid + texto;
  const mod = (x) => l[Number(String(x).slice(1))];
  MP.placa = window.DiagramCanvas.mount(MP.casa, {
    key: `mapa:${S.pid}:${colunas}`, text: texto,
    opens: () => true, onInside: (x) => irMapa(mod(x).id), onOpen: (x) => irMapa(mod(x).id),
    panel: (pick) => {
      if (pick?.kind !== 'node') return `<p class="ios-footnote">${conta(l.length, 'módulo', 'módulos')}. As setas vêm das ligações entre as partes, no Desenho.${l.length < ligados.length ? ` As ${ligados.length - l.length} partes sem promessas não se mostram.` : ''}</p>${deTodos.length ? `<p class="ios-footnote"><b>Quase todos precisam também de</b> ${h(eMais(deTodos.map((x) => x.nome)))}. Essas setas não se mostram, para se verem as outras.</p>` : ''}`;
      const m = mod(pick.id);
      return `<h3>${h(m.nome)}</h3><p>${h(m.frase || '')}</p><p class="ios-footnote">${conta(m.itens.requisito.length, 'promessa', 'promessas')}, ${m.noCodigo} com o código encontrado.${m.falta.length ? ` Falta ${h(eMais(m.falta.map((k) => FALTA_MOD[k])))}.` : ''}</p><button type="button" class="btn tiny" data-mapa="abrir">Abrir o módulo</button>`;
    },
    onPanel: (ev, v) => { if (ev.type === 'click' && ev.target.closest('[data-mapa]')) irMapa(mod(v.pick.id).id); },
  });
}

// ---- procurar ----------------------------------------------------------------------------------------
/** Procura em tudo o que o projecto tem, e no código. Todas as palavras têm de lá estar; o nome vale mais. */
function acharNoFio(texto0) {
  const texto = Fio.liso(texto0).trim();
  const f = fioAgora();
  const ps = Fio.liso(texto).split(/\s+/).filter(Boolean);
  if (!ps.length) return [];
  const nota = (nome, resto = '') => { const n = Fio.liso(nome); const t = `${n} ${Fio.liso(resto)}`; const em = (x, p) => (x.includes(p) ? 1 : p.length > 5 && x.includes(p.slice(0, 5)) ? 0.5 : 0); return !ps.every((p) => em(t, p)) ? 0 : ps.every((p) => em(n, p)) ? (n.startsWith(ps[0]) ? 3 : 1 + Math.min(...ps.map((p) => em(n, p)))) : Math.min(...ps.map((p) => em(t, p))); };
  // «marcar» também encontra «marcação»: vale menos do que a palavra inteira.
  const l = [];
  for (const m of f.modulos) { const n = nota(m.nome, m.frase); if (n) l.push({ tipo: 'modulo', nome: m.nome, desc: m.frase, nota: n + 1, fn: () => { S.busca = ''; return irMapa(m.id); } }); }
  const nomeMod = (id) => { const x = f.de(id)?.modulos?.[0]; return x ? f.modulo(x.id)?.nome || '' : ''; };
  for (const no of f.nos.values()) if (!['area', 'codigo'].includes(no.tipo)) { const n = nota(no.nome, `${no.frase || ''} ${no.tipo === 'requisito' ? no.ref : ''}`); if (n) l.push({ tipo: no.tipo, id: no.id, nome: nomeNo(no), desc: no.tipo === 'tarefa' ? '' : no.frase, nota: n, fn: abrirNo(no.id) }); }
  for (const x of lista(S.d.codigo?.files)) if (!x.test) lista(x.symbols).forEach((s, i) => { const n = nota(s.n, s.d); if (n) l.push({ tipo: 'codigo', nome: s.n, desc: s.d || x.path, nota: n, fn: () => { S.busca = ''; return verFuncao(x.path, i); } }); });
  // As funções vêm depois das coisas do projecto, a não ser que se tenha escrito um nome de código.
  const nomeDeCodigo = /[_./]|[a-z][A-Z]/.test(texto0) ? 0 : 5;
  return l.sort((a, b) => (b.nota - (b.tipo === 'codigo' ? nomeDeCodigo : 0)) - (a.nota - (a.tipo === 'codigo' ? nomeDeCodigo : 0))).map((x) => ({ ...x, mod: () => (x.id ? nomeMod(x.id) : '') }));
}
