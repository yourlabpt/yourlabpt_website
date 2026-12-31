/**
 * Nova plataforma: a página Código. Aqui planeia-se o código antes de o mandar escrever, em seis passos feitos uns dos
 * outros: os ecrãs, a estrutura, a tecnologia, os repositórios, as classes e interfaces, e os pedidos. Cada passo vê-se
 * num desenho e numa lista, diz de que artefactos veio, e avisa quando um deles muda. As contas e o texto dos pedidos
 * estão em plano-codigo.js; as rotas, em lib/nova-codigo.js. As outras páginas ficam como estavam: esta lê delas.
 */
/* eslint-disable no-unused-vars, no-undef */
const PK = window.PlanoCodigo;
const PCOD = { passo: '', sel: '', mais: '', aPensar: '', erro: '', r: null, motor: '', chave: '', dados: null, aLer: false, vao: null, abre: '', filtro: '' };
const oPlano = () => N().codigos?.[S.sub] || PK.vazio();
const fontesCod = () => lista(PCOD.dados?.fontes);
const passoCod = () => PK.PASSOS.find((p) => p.id === PCOD.passo) || PK.PASSOS.find((p) => PK.estado(oPlano(), p.id) !== 'certo' && p.id !== 'repositorios') || PK.PASSOS[0];
/** O que o projecto diz e os pedidos contam-se no servidor: lêem-se outra vez sempre que alguma coisa mudou. */
function lerPlanoCod() {
  const k = `${S.pid}/${S.sub}/${N().rev}`;
  if (PCOD.chave === k || PCOD.aLer) return;
  PCOD.aLer = true;
  const outro = !PCOD.chave.startsWith(`${S.pid}/${S.sub}/`);
  if (outro) Object.assign(PCOD, { dados: null, sel: '', erro: '', r: null, vao: null });
  api(`${Q()}/nova/codigo?sub=${encodeURIComponent(S.sub)}`).then((d) => {
    PCOD.dados = d; PCOD.chave = k;
    // O que estava escolhido já foi, ou já não existe: propõe-se o seguinte.
    if (PCOD.vao && !d.pedidos.some((t) => !t.tarefa && PCOD.vao.has(t.chave))) PCOD.vao = null;
  }, (e) => { PCOD.erro = e.message; PCOD.chave = k; }).finally(() => { PCOD.aLer = false; if (S.pag === 'Código') desenhar(); });
}
const mudarCod = (op, args, calado = false) => mudar(op, { sub: S.sub, ...args }, { calado });
const irPasso = (id) => { Object.assign(PCOD, { passo: id, sel: '', erro: '', r: null, mais: '', filtro: '' }); return ir({ pag: 'Código' }); };
const linhasDe1 = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);

// ---- pedir à IA um passo -------------------------------------------------------------------------------------------
const METODO_COD = { ecras: 'codigo_ecras', estrutura: 'codigo_estrutura', tecnologia: 'codigo_tecnologia', pecas: 'codigo_pecas' };
const DIZ_COD = {
  ecras: ['Dizer que ecrãs existem', 'Procurar os que faltam', 'Lê tudo o que as pessoas fazem, e diz em que ecrã se faz cada coisa.'],
  estrutura: ['Dividir em módulos', 'Procurar os que faltam', 'Parte dos ecrãs e das regras. Diz o que cada módulo faz, e o que não faz.'],
  tecnologia: ['Comparar tecnologias', 'Comparar outra vez', 'Traz duas ou três que servem a este sistema, com o que cada uma ganha e custa. Escolhe você.'],
  pecas: ['Dizer que classes e interfaces se escrevem', 'Fazer as dos módulos que faltam', 'Vai módulo a módulo, de dentro para fora. Com muitos módulos demora uns minutos.'],
};
async function pedirPassoCod(passo) {
  const mais = campoDe('cg-mais');
  Object.assign(PCOD, { aPensar: passo, erro: '', r: null, mais, motor: campoDe('cg-motor') });
  desenhar();
  try {
    const r = await api(`${Q()}/nova/codigo`, { method: 'POST', body: { accao: 'pedir', passo, sub: S.sub, mais, motor: PCOD.motor } });
    S.d.nova = r.nova;
    Object.assign(PCOD, { r, mais: '' });
    avisar(r.aviso);
  } catch (e) { PCOD.erro = e.message; }
  PCOD.aPensar = '';
  esquecer('historico');
  desenhar();
}
function pedirCod(passo, ha) {
  if (!METODO_COD[passo]) return '';
  lerQuemFaz();
  const [primeira, outra, diz] = DIZ_COD[passo];
  if (PCOD.aPensar) return cartao(`<p class="espera" role="status"><b>${PCOD.aPensar === passo ? 'A IA está a ler o projecto…' : 'A IA está noutro passo…'}</b> Pode demorar dois ou três minutos. Pode ir a outra página: o que ela trouxer fica aqui.</p>`);
  return cartao(`<div class="fila cg-pedir">${bt(ha ? outra : primeira, () => pedirPassoCod(passo), ha ? 's' : 'p')}${campoMotor('cg-motor', { metodo: METODO_COD[passo], valor: PCOD.motor })}</div><p class="m">${diz}</p>
<details ${PCOD.mais || PCOD.erro ? 'open' : ''}><summary>Dizer o que quero</summary><label class="campo"><span class="so-leitor">O que quer</span><textarea id="cg-mais" rows="2" placeholder="${{ ecras: 'Exemplo: o dono só usa o telemóvel', estrutura: 'Exemplo: os pagamentos vão ser trocados no próximo ano', tecnologia: 'Exemplo: quero manter tudo em TypeScript', pecas: 'Exemplo: em Reservas falta cancelar' }[passo]}">${h(PCOD.mais)}</textarea></label></details>
${PCOD.erro ? `<div class="alerta" role="alert"><p>${h(PCOD.erro)}</p>${/chave/i.test(PCOD.erro) ? bt('Ligar a IA', () => ir({ pag: 'Definições', tab: 'IA' })) : ''}</div>` : ''}${PCOD.r ? quemRespondeu(PCOD.r) : ''}`);
}

// ---- o desenho -------------------------------------------------------------------------------------------------------
const corTipo = { entrada: 'c1', painel: 'c2', lista: 'c3', detalhe: 'c4', formulario: 'c5', passos: 'c5', leitura: 'c6', definicoes: 'c6', janela: 'c6', ecras: 'c4', casos: 'c3', regras: 'c1', dados: 'c5', fora: 'c2', comum: 'c6', arranque: 'c6', pagina: 'c4', componente: 'c4', classe: 'c3', interface: 'c1', funcao: 'c3', tipo: 'c6', tabela: 'c5', rota: 'c2', teste: 'c6', config: 'c6' };
/** Caixas que se tocam, e as setas entre elas. Uma interface desenha-se a tracejado: é uma promessa, e não código que faz. */
function svgCod(l, setas, tipos, rotulo) {
  if (!l.length) return '';
  const c = PK.cena(l, setas);
  const [id, defs] = pontaSvg();
  const perto = PCOD.sel ? new Set([PCOD.sel, ...setas.filter((s) => s.de === PCOD.sel || s.para === PCOD.sel).flatMap((s) => [s.de, s.para])]) : null;
  return `<div class="cd-desenho" data-vivo><svg class="ng cg-svg" style="min-width:${Math.round(Math.min(c.largura, Math.max(c.largura * 0.62, 320)))}px" width="${c.largura}" viewBox="0 0 ${c.largura} ${c.altura}" role="group" aria-label="${h(rotulo)}">${defs}${c.fios.map((s) => `<path class="fio ${s.volta ? 'desvio' : ''} ${s.cumpre ? 'cumpre' : ''} ${PCOD.sel && s.de !== PCOD.sel && s.para !== PCOD.sel ? 'longe' : ''}" d="${s.d}" marker-end="url(#${id})"></path>`).join('')}${c.caixas.map((x) => { const t = partirT(x.nome, 24, 2); return `<g class="${corTipo[x.tipo] || ''} ${x.tipo === 'interface' ? 'promessa' : ''} ${PCOD.sel === x.id ? 'escolhido' : ''} ${perto && !perto.has(x.id) ? 'longe' : ''}" role="button" tabindex="0" data-cg="${h(x.id)}" aria-label="${h(`${x.codigo} ${x.nome}`)}"><title>${h(x.faz)}</title><rect x="${x.x}" y="${x.y}" width="${c.w}" height="${c.h}" rx="10"></rect><text class="dito" x="${x.x + 12}" y="${x.y + 17}">${h(x.codigo)} · ${h(PK.nomeDe(tipos, x.tipo))}</text>${linhasSvg(t, x.x + 12, x.y + (t.length > 1 ? 33 : 38), 'nome', 'start', 16)}</g>`; }).join('')}</svg></div>`;
}
const escolherCod = (id) => { PCOD.sel = PCOD.sel === id ? '' : id; desenhar(); if (PCOD.sel) document.getElementById(`cg-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
document.addEventListener('click', (ev) => { const el = ev.target.closest?.('[data-cg]'); if (el) escolherCod(el.dataset.cg); });
document.addEventListener('keydown', (ev) => { if (['Enter', ' '].includes(ev.key) && ev.target.matches?.('[data-cg]')) { ev.preventDefault(); escolherCod(ev.target.dataset.cg); } });

// ---- uma coisa do plano, aberta e por mudar ----------------------------------------------------------------------------
const cgNomes = (l, ids) => ids.map((x) => l.find((y) => y.id === x)).filter(Boolean).map((y) => `<button type="button" class="cod-ia" data-cg="${h(y.id)}">${h(y.codigo)} ${h(curto(y.nome, 40))}</button>`).join('');
const veioDe = (x) => (x.serve.length ? `<dt>Vem de</dt><dd>${x.serve.map((s) => { const f = fontesCod().find((y) => y.id === s.id); return f ? `<span class="cg-fonte ${s.h && s.h !== f.h ? 'mudou' : ''}"><small>${h(f.nomeTipo)}</small> ${h(curto(f.nome, 130))}</span>` : PCOD.dados ? '<span class="cg-fonte mudou">Uma coisa que já não está no projecto</span>' : ''; }).join('')}</dd>` : '<dt>Vem de</dt><dd class="m">Nada no projecto o pede: é uma ideia de quem planeou.</dd>');
const dds = (l) => l.filter(([, v]) => v && v.length).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
const pts = (l) => (l.length ? `<ul>${l.map((x) => `<li>${h(x)}</li>`).join('')}</ul>` : '');
const CORPO_COD = {
  ecras: (c, x) => dds([['Quem usa', h(x.quem)], ['Mostra', pts(x.mostra)], ['Faz-se nele', pts(x.accoes)], ['Vai para', cgNomes(c.ecras, x.vai)], ['Chega-se de', cgNomes(c.ecras, c.ecras.filter((e) => e.vai.includes(x.id)).map((e) => e.id))], ['Já desenhado', x.desenho ? h(todosEcras().find((e) => e.id === x.desenho)?.titulo || '') : '']]),
  modulos: (c, x) => dds([['Não faz', h(x.naoFaz)], ['Precisa de', cgNomes(c.modulos, x.usa)], ['Precisam dele', cgNomes(c.modulos, c.modulos.filter((m) => m.usa.includes(x.id)).map((m) => m.id))], ['Pasta', h(x.pasta)], ['Serve os ecrãs', h(x.ecras.map((e) => c.ecras.find((y) => y.id === e)?.nome).filter(Boolean).join(', '))], ['Peças', h(c.pecas.filter((p) => p.modulo === x.id).map((p) => p.nome).join(', '))]]),
  pecas: (c, x) => dds([['Ficheiro', x.ficheiro && `<code>${h(x.ficheiro)}</code>`], ['O que oferece', x.metodos.length ? `<ul class="cg-assina">${x.metodos.map((m) => `<li><code>${h(m.assinatura)}</code>${m.faz ? `<span>${h(m.faz)}</span>` : ''}</li>`).join('')}</ul>` : ''], ['Cumpre', cgNomes(c.pecas, [x.cumpre].filter(Boolean))], ['Cumprida por', cgNomes(c.pecas, c.pecas.filter((p) => p.cumpre === x.id).map((p) => p.id))], ['Usa', cgNomes(c.pecas, x.usa)], ['Usada por', cgNomes(c.pecas, c.pecas.filter((p) => p.usa.includes(x.id)).map((p) => p.id))], ['Não faz', h(x.naoFaz)], ['Mostra o ecrã', h(c.ecras.find((e) => e.id === x.ecra)?.nome || '')], ['Vai no pedido', h(lista(PCOD.dados?.pedidos).find((t) => t.pecas.includes(x.id))?.codigo || '')]]),
};
const TIPOS_COD = { ecras: PK.TIPOS_ECRA, modulos: PK.TIPOS_MODULO, pecas: PK.TIPOS_PECA };
function linhaCod(c, qual, x) {
  const aberta = PCOD.sel === x.id;
  return `<div class="cg-l ${aberta ? 'aberta' : ''} ${x.serve.length ? '' : 'solta'}" id="cg-${h(x.id)}"><button type="button" class="cg-topo" data-cg="${h(x.id)}" aria-expanded="${aberta}"><b class="cod">${h(x.codigo)}</b><span><b>${h(x.nome)}</b> <small class="cg-tipo ${corTipo[x.tipo]}">${h(PK.nomeDe(TIPOS_COD[qual], x.tipo))}</small><span class="m">${h(x.faz)}</span></span></button>${aberta ? `<dl>${CORPO_COD[qual](c, x)}${veioDe(x)}</dl><div class="fila junta">${bt('Mudar', () => editarCod(qual, x), 's')}${qual === 'ecras' && !x.desenho ? bt('Desenhar este ecrã', () => desenharEcra({ novo: true, titulo1: x.nome, texto: [x.faz, x.mostra.length && `Mostra: ${x.mostra.join('; ')}.`, x.accoes.length && `Faz-se nele: ${x.accoes.join('; ')}.`].filter(Boolean).join('\n') })) : ''}${bt('Apagar', () => { PCOD.sel = ''; return mudarCod('codigo_apagar', { qual, ids: [x.id] }); })}</div>` : ''}</div>`;
}
const escolhas1 = (l, x) => l.filter((y) => y.id !== x?.id).map((y) => [y.id, `${y.codigo || ''} ${y.nome}`.trim()]);
function editarCod(qual, x = null, antes = {}) {
  const c = oPlano();
  const v0 = x || antes;
  const t = { id: 'tipo', nome: 'Que tipo é?', tipo: 'escolha', valor: v0.tipo, opcoes: TIPOS_COD[qual].map(([k, n]) => [k, n]) };
  const serve = { id: 'serve', nome: 'De onde vem', tipo: 'varios', valor: lista(v0.serve).map((s) => s.id), opcoes: fontesCod().map((f) => [f.id, `${f.nomeTipo}: ${curto(f.nome, 120)}`]), ajuda: 'O que no projecto pede isto. Se mudar, avisa-se aqui.' };
  const p = (id, nome, mais = {}) => ({ id, nome, padrao: '', valor: v0[id] || '', ...mais });
  const l = (id, nome, ajuda) => ({ id, nome, tipo: 'texto', linhas: 3, padrao: '', valor: lista(v0[id]).join('\n'), ajuda });
  const campos = {
    ecras: [p('nome', 'Como se chama?', { obrigatorio: true }), t, p('quem', 'Quem o usa?'), p('faz', 'O que a pessoa consegue ali'), l('mostra', 'O que se vê', 'Uma coisa por linha.'), l('accoes', 'O que se faz nele', 'Uma por linha, a começar por um verbo.'), { id: 'vai', nome: 'Para onde se vai daqui', tipo: 'varios', valor: lista(v0.vai), opcoes: escolhas1(c.ecras, x) }, { id: 'desenho', nome: 'Já está desenhado?', tipo: 'escolha', valor: v0.desenho || '', opcoes: [['', 'Ainda não'], ...todosEcras().map((e) => [e.id, curto(e.titulo, 80)])] }, serve],
    modulos: [p('nome', 'Como se chama?', { obrigatorio: true }), t, p('faz', 'De que é que ele é o único responsável?'), p('naoFaz', 'O que parece dele, e é de outro?'), p('pasta', 'Em que pasta fica o código?', { ajuda: 'Exemplo: src/reservas' }), { id: 'usa', nome: 'De que módulos precisa', tipo: 'varios', valor: lista(v0.usa), opcoes: escolhas1(c.modulos, x) }, { id: 'ecras', nome: 'Que ecrãs serve', tipo: 'varios', valor: lista(v0.ecras), opcoes: escolhas1(c.ecras) }, serve],
    pecas: [p('nome', 'O nome no código', { obrigatorio: true }), t, { id: 'modulo', nome: 'De que módulo?', tipo: 'escolha', valor: v0.modulo || '', opcoes: [['', 'Ainda não sei'], ...escolhas1(c.modulos)] }, p('ficheiro', 'Em que ficheiro?', { ajuda: 'O caminho inteiro, com a extensão.' }), p('faz', 'De que é responsável?'), p('naoFaz', 'O que não faz?'), { id: 'metodos', nome: 'O que oferece aos outros', tipo: 'texto', linhas: 5, padrao: '', valor: lista(v0.metodos).map((m) => `${m.assinatura}${m.faz ? ` // ${m.faz}` : ''}`).join('\n'), ajuda: 'Uma assinatura por linha. Depois de « // », o que faz.' }, { id: 'usa', nome: 'Que peças usa', tipo: 'varios', valor: lista(v0.usa), opcoes: escolhas1(c.pecas, x) }, { id: 'cumpre', nome: 'Que interface cumpre?', tipo: 'escolha', valor: v0.cumpre || '', opcoes: [['', 'Nenhuma'], ...escolhas1(c.pecas.filter((q) => q.tipo === 'interface'), x)] }, { id: 'ecra', nome: 'Que ecrã mostra?', tipo: 'escolha', valor: v0.ecra || '', opcoes: [['', 'Nenhum'], ...escolhas1(c.ecras)] }, serve],
  }[qual];
  janela(x ? `${x.codigo} ${x.nome}` : { ecras: 'Um ecrã', modulos: 'Um módulo', pecas: 'Uma peça de código' }[qual], campos, async (v) => {
    const de = new Map(fontesCod().map((f) => [f.id, f.h]));
    const h0 = new Map(lista(v0.serve).map((s) => [s.id, s.h]));
    const k = { ...v, serve: v.serve.map((id) => ({ id, h: h0.get(id) || de.get(id) || '' })) };
    if (qual === 'ecras') Object.assign(k, { mostra: linhasDe1(v.mostra), accoes: linhasDe1(v.accoes) });
    if (qual === 'pecas') k.metodos = linhasDe1(v.metodos).map((y) => { const [assinatura, ...faz1] = y.split(/\s\/\/\s/); return { assinatura, faz: faz1.join(' ') }; });
    const r = await mudarCod('codigo_guardar', { qual, id: x?.id, campos: k }, true);
    PCOD.sel = r?.id || PCOD.sel;
    desenhar();
  });
}

// ---- cada passo ----------------------------------------------------------------------------------------------------------
const grupoCod = (titulo, l, c, qual, sub = '') => (l.length ? `<div class="cg-grupo"><h3>${h(titulo)} <small>${l.length}</small></h3>${sub ? `<p class="m">${h(sub)}</p>` : ''}${l.map((x) => linhaCod(c, qual, x)).join('')}</div>` : '');
const PASSO_VE = {
  ecras(c) {
    if (!c.ecras.length) return '';
    const quem = [...new Set(c.ecras.map((e) => e.quem || ''))];
    return cartao(`<h3>Por onde se anda</h3>${svgCod(c.ecras, c.ecras.flatMap((e) => e.vai.map((x) => ({ de: e.id, para: x }))), PK.TIPOS_ECRA, 'Os ecrãs, e para onde se vai de cada um')}`, 'em-foco')
      + cartao(quem.map((q) => grupoCod(q || 'Sem dizer de quem', c.ecras.filter((e) => (e.quem || '') === q), c, 'ecras')).join(''));
  },
  estrutura(c) {
    if (!c.modulos.length) return '';
    return cartao(`<h3>Quem precisa de quem</h3>${svgCod(c.modulos, c.modulos.flatMap((m) => m.usa.map((x) => ({ de: m.id, para: x }))), PK.TIPOS_MODULO, 'Os módulos. Cada seta vai de quem precisa para quem é preciso')}<p class="m">As setas vão para as regras. Quem está à direita não conhece quem está à esquerda.</p>`, 'em-foco')
      + cartao(PK.TIPOS_MODULO.map(([k, n, d]) => grupoCod(n, c.modulos.filter((m) => m.tipo === k), c, 'modulos', d)).join(''));
  },
  tecnologia(c) {
    const t = c.tecnologia;
    if (!t.opcoes.length) return '';
    return `${t.porque ? cartao(`<p><b>Porquê.</b> ${h(t.porque)}</p>${t.escolhida && t.por ? `<p class="m">Escolhida por ${h(t.por)}, ${quando(t.em)}.</p>` : ''}`) : ''}<div class="cg-opcoes">${t.opcoes.map((o) => cartao(`<div class="fila entre"><h3>${h(o.nome)}</h3>${o.id === t.escolhida ? '<b class="ok">Escolhida</b>' : o.recomendada ? '<small>A IA recomenda</small>' : ''}</div><p>${h([o.linguagem, o.framework, o.dados].filter(Boolean).join(', '))}</p><dl>${dds([['Ganha', h(o.ganha)], ['Custa', h(o.custa)], ['Como se organiza', h(o.paradigma)], ['Bibliotecas', o.bibliotecas.length ? `<ul>${o.bibliotecas.map((b) => `<li><code>${h(b.pacote || b.nome)}</code>${b.versao ? ` <small>${h(b.versao)}${b.licenca ? `, ${h(b.licenca)}` : ''}</small>` : ''}${b.para ? ` <span class="m">${h(b.para)}</span>` : ''}${b.estado === 'falta' ? ' <b class="av1">não a encontrei</b>' : ''}</li>`).join('')}</ul>` : ''], ['Como se escreve', pts(o.regras)]])}</dl><div class="fila junta">${o.id === t.escolhida ? '' : bt('Escolher esta', () => janela(`Escolher ${o.nome}`, [{ id: 'porque', nome: 'Porquê esta?', padrao: '', valor: o.recomendada ? t.porque : '', ajuda: 'Fica escrito. Daqui a um ano, é o que diz se ainda vale.' }], (v) => mudarCod('codigo_tecnologia', { id: o.id, escolher: true, porque: v.porque }), { botao: 'Escolher', texto: c.pecas.length ? 'As classes já planeadas foram pensadas para a outra. Vai ter de as rever.' : '' }), 'p')}${bt('Mudar', () => editarTec(o))}${o.id === t.escolhida ? '' : bt('Apagar', () => mudarCod('codigo_tecnologia', { id: o.id, apagar: true }))}</div>`, o.id === t.escolhida ? 'cg-sim' : '')).join('')}</div>`;
  },
  repositorios(c) {
    const r = S.d.projecto?.repository;
    return cartao(`<h3>Onde fica o código deste projecto</h3>${r?.name ? `<p><a href="${h(r.url)}" target="_blank" rel="noopener">${h(r.fullName || `${r.owner}/${r.name}`)}</a></p>` : `<p>Ainda não há repositório. Crie um vazio, ou ligue um que já exista. Se não fizer nada, cria-se sozinho quando mandar escrever o primeiro pedido.</p><div class="fila">${bt('Criar um repositório', criarRepoCod, 'p')}${bt('Ligar um que já existe', ligarRepo, 's')}</div>`}
<label class="cg-visto"><input type="checkbox" id="cg-tem" ${c.temCodigo ? 'checked' : ''} /> <span><b>Já lá está código a correr.</b> O primeiro pedido deixa de ser «começar o projecto».</span></label>`)
      + cartao(`<h3>Outros repositórios que ajudam</h3><p>A IA recebe uma cópia só de leitura de cada um, enquanto escreve. Junte só repositórios em que confia.</p>${c.repos.map((x) => `<div class="cg-l aberta"><p><b><a href="${h(x.endereco)}" target="_blank" rel="noopener">${h(x.nome)}</a></b> <small class="cg-tipo c3">${h(PK.nomeDe(PK.USOS, x.uso))}</small></p><p class="m">${h(PK.USOS.find(([k]) => k === x.uso)[2])}</p><dl>${dds([['O quê', h(x.oque)], ['Licença', h(x.licenca) || (x.privado ? 'É vosso' : 'Não se sabe')]])}</dl><div class="fila junta">${bt('Mudar', () => editarRepo(x), 's')}${bt('Tirar', () => mudarCod('codigo_apagar', { qual: 'repos', ids: [x.id] }))}</div></div>`).join('')}<div class="fila">${bt('Escolher da conta', () => escolherRepo('Que repositório ajuda?', async (nome) => { S.ecra = null; await ir({ pag: 'Código' }); editarRepo(null, { endereco: `https://github.com/${nome}`, privado: true }); }), 's')}${bt('Escrever o endereço', () => editarRepo(null), 's')}</div>`);
  },
  pecas(c) {
    if (!c.pecas.length) return '';
    const m = c.modulos.find((x) => x.id === PCOD.filtro);
    const dela = c.pecas.filter((p) => !m || p.modulo === m.id);
    const l = m ? [...dela, ...c.pecas.filter((p) => p.modulo !== m.id && dela.some((q) => PK.precisa(q).includes(p.id) || PK.precisa(p).includes(q.id)))] : dela;
    const setas = l.flatMap((p) => [...p.usa.map((x) => ({ de: p.id, para: x })), ...(p.cumpre ? [{ de: p.id, para: p.cumpre, cumpre: true }] : [])]);
    return cartao(`<div class="fila entre"><h3>Quem usa quem</h3><label class="quem-ia"><span class="so-leitor">Que módulo mostrar</span><select id="cg-filtro">${[['', 'Todos os módulos'], ...c.modulos.map((x) => [x.id, `${x.codigo} ${x.nome}`])].map(([k, n]) => `<option value="${h(k)}" ${k === PCOD.filtro ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></label></div>${svgCod(l, setas, PK.TIPOS_PECA, 'As peças de código, e quem usa quem')}<p class="m">A tracejado, as interfaces: dizem o que se promete, e quem está fora cumpre-as.</p>`, 'em-foco')
      + cartao([...PK.porOrdem(c.modulos).filter((x) => !m || x.id === m.id).map((x) => grupoCod(`${x.codigo} ${x.nome}`, c.pecas.filter((p) => p.modulo === x.id), c, 'pecas', x.naoFaz && `Não faz: ${x.naoFaz}`)), m ? '' : grupoCod('Sem módulo', c.pecas.filter((p) => !p.modulo), c, 'pecas')].join(''));
  },
  pedidos(c) {
    const l = lista(PCOD.dados?.pedidos);
    if (!PCOD.dados) return '<p class="espera">A contar…</p>';
    if (!l.length) return '';
    const porIr = l.filter((t) => !t.tarefa);
    if (!PCOD.vao) PCOD.vao = new Set(porIr.slice(0, 1).map((t) => t.chave));
    const vao = porIr.filter((t) => PCOD.vao.has(t.chave));
    // Vai-se sempre do princípio: o que está antes escreve aquilo de que o seguinte precisa.
    const marcar1 = (t) => { const i = porIr.indexOf(t); const tira = PCOD.vao.has(t.chave); PCOD.vao = new Set(porIr.slice(0, tira ? i : i + 1).map((x) => x.chave)); desenhar(); };
    const um = (t) => { const est = t.tarefa && lista(S.d.tarefas).find((x) => x.id === t.tarefa); const aberta = PCOD.abre === t.chave; return `<div class="cg-l ${aberta ? 'aberta' : ''}"><div class="cg-pedido">${t.tarefa ? `<span class="cg-feito">${icone('certo')}</span>` : `<button type="button" class="tick-ia" role="switch" aria-checked="${PCOD.vao.has(t.chave)}" aria-label="Mandar ${h(t.codigo)}" ${faz(() => marcar1(t))}>${icone('certo')}</button>`}<div><p><b class="cod">${h(t.codigo)}</b> <b>${h(t.titulo)}</b></p><p class="m">${t.pecas.length ? h(t.pecas.map((x) => c.pecas.find((p) => p.id === x)?.nome).join(', ')) : 'Só o que faz a aplicação abrir.'}</p></div><span class="fila junta">${est ? `<small>${h(estadoTarefa1(est))}</small>${bt('Abrir', () => ir({ pag: 'Trabalho', tarefa: t.tarefa }))}` : ''}${bt(aberta ? 'Fechar' : 'Ler', () => { PCOD.abre = aberta ? '' : t.chave; desenhar(); })}</span></div>${aberta ? `<div class="cg-texto">${textoCod(t.texto)}<h4>Pronto quando</h4>${pts(t.pronto)}</div>` : ''}</div>`; };
    return cartao(`<div class="fila entre"><p>${conta(l.length, 'pedido', 'pedidos')}, por ordem. Cada um diz o que escrever, o que não escrever, e de que faz parte.</p><label class="quem-ia"><span class="so-leitor">Por que ordem</span><select id="cg-ordem">${[['ecra', 'Um ecrã de cada vez'], ['modulo', 'Um módulo de cada vez']].map(([k, n]) => `<option value="${k}" ${k === c.ordem ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>${l.map(um).join('')}
${porIr.length ? `<div class="fila">${bt(vao.length ? `Pôr ${conta(vao.length, 'pedido', 'pedidos')} em Trabalho` : 'Escolha os pedidos', () => enviarCod(vao), 'p', vao.length ? '' : 'disabled')}${vao.length < porIr.length ? bt('Escolher todos', () => { PCOD.vao = new Set(porIr.map((t) => t.chave)); desenhar(); }) : ''}</div><p class="m">Em Trabalho manda-se começar. Um espera pelo outro, e nada entra no projecto sem o seu sim.</p>` : '<p><b>Estão todos em Trabalho.</b></p>'}`);
  },
};
/** Os títulos e as listas do pedido, para se ler. O que se envia é o texto, tal e qual. */
const textoCod = (t) => t.split('\n').map((l) => (l.startsWith('## ') ? `<h4>${h(l.slice(3))}</h4>` : `<p class="${/^ {2}/.test(l) ? 'dentro1' : ''}">${h(l.trim())}</p>`)).join('');
const estadoTarefa1 = (t) => (t.status === 'completed' ? 'Feito' : t.status === 'waiting_review' ? 'Para rever' : t.forClaude ? 'A IA tem-no' : 'Por começar');
async function enviarCod(vao) {
  const c = oPlano();
  const por = PK.PASSOS.filter((p) => ['ecras', 'estrutura', 'tecnologia', 'pecas'].includes(p.id) && (PK.estado(c, p.id) !== 'certo'));
  const vai = async () => {
    const r = await api(`${Q()}/nova/codigo`, { method: 'POST', body: { accao: 'enviar', sub: S.sub, chaves: vao.map((t) => t.chave) } });
    S.d.nova = r.nova; PCOD.vao = null;
    esquecer('tarefas', 'historico');
    await carregar();
    avisar(r.aviso);
  };
  if (!por.length) return vai();
  return confirmar('Mandar com passos por confirmar?', `Ainda não disse que está certo: ${por.map((p) => p.nome).join(', ')}. O que lá mudar depois já não muda estes pedidos.`, vai, 'Mandar mesmo assim');
}
const editarTec = (o = null) => janela(o ? o.nome : 'Escrever uma opção', [
  { id: 'nome', nome: 'Que nome lhe dá?', padrao: '', valor: o?.nome || '', obrigatorio: true }, { id: 'linguagem', nome: 'Linguagem', padrao: '', valor: o?.linguagem || '', obrigatorio: true }, { id: 'framework', nome: 'Framework', padrao: '', valor: o?.framework || '' }, { id: 'dados', nome: 'Onde se guarda', padrao: '', valor: o?.dados || '' },
  { id: 'ecossistema', nome: 'De onde se instalam as bibliotecas', tipo: 'escolha', valor: o?.ecossistema || 'npm', opcoes: [['npm', 'npm'], ['pypi', 'PyPI'], ['pub', 'pub.dev'], ['outro', 'Outro sítio']] },
  { id: 'bibliotecas', nome: 'Bibliotecas', tipo: 'texto', linhas: 5, padrao: '', valor: lista(o?.bibliotecas).map((b) => `${b.pacote || b.nome}${b.para ? `: ${b.para}` : ''}`).join('\n'), ajuda: 'Uma por linha: nome, dois pontos, e para que serve.' },
  { id: 'paradigma', nome: 'Como se organiza o código?', tipo: 'texto', linhas: 2, padrao: '', valor: o?.paradigma || '' }, { id: 'regras', nome: 'Como se escreve', tipo: 'texto', linhas: 5, padrao: '', valor: lista(o?.regras).join('\n'), ajuda: 'Uma regra por linha, que se possa verificar.' },
], (v) => mudarCod('codigo_tecnologia', { id: o?.id, campos: { ...v, regras: linhasDe1(v.regras), bibliotecas: linhasDe1(v.bibliotecas).map((x) => { const [p, ...para] = x.split(/:\s+/); const antes = lista(o?.bibliotecas).find((b) => (b.pacote || b.nome) === p); return { ...(antes || { nome: p, pacote: p }), para: para.join(': ') }; }) } }));
const editarRepo = (x, antes = {}) => janela(x ? x.nome : 'Um repositório que ajuda', [
  { id: 'endereco', nome: 'Endereço no GitHub', valor: x?.endereco || antes.endereco || '', padrao: '', obrigatorio: true, ajuda: 'https://github.com/dono/nome' },
  { id: 'uso', nome: 'Para que serve aqui?', tipo: 'cartoes', valor: x?.uso || 'copiar', opcoes: PK.USOS },
  { id: 'oque', nome: 'O quê, exactamente?', tipo: 'texto', linhas: 2, padrao: '', valor: x?.oque || '', ajuda: 'Exemplo: como tratam os erros, em src/errors. Ou: só o cálculo das marés.' },
  { id: 'licenca', nome: 'Que licença tem?', padrao: '', valor: x?.licenca || '', ajuda: 'Está no ficheiro LICENSE. Vazio: não se copia nada de lá.' },
], (v) => { const endereco = v.endereco.replace(/\.git$/, '').replace(/\/+$/, ''); return mudarCod('codigo_guardar', { qual: 'repos', id: x?.id, campos: { ...v, endereco, nome: endereco.split('/').slice(-2).join('/'), privado: x ? x.privado : antes.privado === true } }); });
const criarRepoCod = () => janela('Criar o repositório', [{ id: 'name', nome: 'Como se chama?', padrao: '', valor: '', ajuda: 'Vazio: usa-se o nome do projecto.' }, { id: 'visibility', nome: 'Quem o vê?', tipo: 'escolha', valor: 'private', opcoes: [['private', 'Só quem tem acesso'], ['public', 'Toda a gente']] }], (v) => pedir(`${Q()}/repository/create`, { method: 'POST', body: v }, 'Criado, e ligado a este projecto.', 'projecto', 'pasta'), { botao: 'Criar', texto: 'Fica na sua conta GitHub, só com um README.' });
document.addEventListener('change', (ev) => {
  if (S.pag !== 'Código') return;
  if (ev.target.id === 'cg-filtro') { PCOD.filtro = ev.target.value; PCOD.sel = ''; desenhar(); }
  if (ev.target.id === 'cg-ordem') { PCOD.vao = null; mudarCod('codigo_como', { ordem: ev.target.value }, true); }
  if (ev.target.id === 'cg-tem') { PCOD.vao = null; mudarCod('codigo_como', { temCodigo: ev.target.checked }, true); }
  if (ev.target.id === 'cg-motor') PCOD.motor = ev.target.value;
});

// ---- a página ---------------------------------------------------------------------------------------------------------------
const NOVO_COD = { ecras: ['Juntar um ecrã', () => editarCod('ecras')], estrutura: ['Juntar um módulo', () => editarCod('modulos')], tecnologia: ['Escrever uma opção', () => editarTec()], pecas: ['Juntar uma peça', () => editarCod('pecas', null, { modulo: PCOD.filtro })] };
function avisoMudados(c) {
  if (!PCOD.dados) return '';
  const l = PK.mudados(c, fontesCod());
  if (!l.length) return '';
  return `<section class="b aviso1"><details ${l.length < 4 ? 'open' : ''}><summary>${l.length === 1 ? 'Uma coisa do projecto mudou' : `${l.length} coisas do projecto mudaram`} depois de se planear o código</summary>${l.map((x) => `<div class="cg-mudou"><p>${x.saiu ? 'Uma coisa que já não está no projecto deu origem a isto. Veja se ainda faz falta' : `<b>${h(curto(x.nome, 160))}</b><br>Veja se isto ainda está certo`}: ${x.afecta.slice(0, 8).map((y) => `<button type="button" class="cod-ia" ${faz(() => { Object.assign(PCOD, { passo: PK.PASSO_DE[y.qual], sel: y.id, filtro: '' }); desenhar(); document.getElementById(`cg-${y.id}`)?.scrollIntoView({ block: 'center' }); })}>${h(y.codigo)} ${h(curto(y.nome, 40))}</button>`).join('')}</p>${bt('Já vi, fica como está', () => mudarCod('codigo_revisto', { fonte: x.id, h: x.saiu ? '' : fontesCod().find((f) => f.id === x.id).h }, true))}</div>`).join('')}</details></section>`;
}
function guiadoCodigo() {
  lerPlanoCod();
  const c = oPlano();
  const p = passoCod();
  // No telemóvel os seis passos não cabem: o de agora tem de se ver.
  requestAnimationFrame(() => { const b = document.querySelector('.cg-passos [aria-current]'); if (b) b.parentElement.scrollLeft = b.offsetLeft - b.parentElement.offsetLeft - 40; });
  PCOD.passo = p.id;
  const i = PK.PASSOS.indexOf(p);
  const ha = PK.cheio(c, p.id);
  const mudou = PK.mudouAntes(c, p.id);
  const mal = (ha || p.id === 'repositorios') && (PCOD.dados || p.id !== 'ecras') ? PK.faltas(c, p.id, fontesCod()) : [];
  const duvidas = lista(c.falta[p.id]);
  const nomeP = (k) => PK.PASSOS.find((x) => x.id === k).nome;
  const seguinte = PK.PASSOS[i + 1];
  const est = PK.estado(c, p.id);
  return `<nav class="cg-passos" aria-label="Do sistema ao código">${PK.PASSOS.map((x, k) => { const e = PK.estado(c, x.id); return `<button type="button" ${x.id === p.id ? 'aria-current="step"' : ''} class="${e === 'certo' ? 'certo' : e === 'por ver' ? 'ver' : ''}" ${faz(() => irPasso(x.id))}><i>${e === 'certo' ? icone('certo') : k + 1}</i><span>${x.nome}</span></button>`; }).join('')}</nav>
${avisoMudados(c)}
<div class="cg-cab"><div><h2>${h(p.nome)}</h2><p>${h(p.pergunta)}</p></div>${NOVO_COD[p.id] ? bt(NOVO_COD[p.id][0], NOVO_COD[p.id][1], 's') : ''}</div>
${mudou.length && ha ? `<div class="alerta calma"><p><b>${mudou.map(nomeP).join(' e ')} ${mudou.length > 1 || /s$/.test(nomeP(mudou[0])) ? 'mudaram' : 'mudou'} depois disto.</b> Veja se ainda está certo${METODO_COD[p.id] ? ', ou peça à IA o que falta' : ''}.</p></div>` : ''}
${pedirCod(p.id, ha)}
${p.id === 'pedidos' && !c.pecas.length ? cartao(`<p>Os pedidos saem das classes e interfaces. Ainda não há nenhuma.</p>${bt('Ir às classes e interfaces', () => irPasso('pecas'), 'p')}`) : ''}
${mal.length && p.id !== 'pedidos' ? cartao(`<h3>A acertar</h3><ul class="cg-mal">${mal.map((x) => `<li>${h(x)}</li>`).join('')}</ul>`) : ''}
${duvidas.length ? cartao(`<h3>Só uma pessoa sabe</h3>${duvidas.map((q) => `<div class="fila entre cg-duvida"><p>${h(q)}</p>${bt('Guardar para perguntar', async () => { await api(`${P()}/questions`, { method: 'POST', body: { question: q, context: `Código, ${p.nome}`, status: 'open' } }); esquecer('projecto'); avisar('Está em Canvas, Perguntas.'); await carregar(); })}</div>`).join('')}`) : ''}
${PASSO_VE[p.id](c)}
${(ha || p.id === 'repositorios') && p.id !== 'pedidos' ? `<div class="fila cg-fim">${est === 'certo' ? `<p class="ok"><b>Disse que está certo.</b></p>${bt('Afinal não', () => mudarCod('codigo_certo', { passo: p.id, sim: false }, true))}` : bt(`Está certo, seguir para ${seguinte.nome}`, async () => { await mudarCod('codigo_certo', { passo: p.id }, true); await irPasso(seguinte.id); window.scrollTo(0, 0); }, 'p')}${est === 'certo' ? bt(`Ir para ${seguinte.nome}`, () => irPasso(seguinte.id), 'p') : ''}</div>` : ''}`;
}
