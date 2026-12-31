/**
 * Nova plataforma: a página Código. Aqui planeia-se o código antes de o mandar escrever, em cinco passos feitos uns dos
 * outros: os ecrãs, a estrutura, a tecnologia, os repositórios, as classes e interfaces. Pede-se à IA em qualquer deles. Cada passo vê-se
 * num desenho e numa lista, diz de que artefactos veio, e avisa quando um deles muda. As contas e o texto dos pedidos
 * estão em plano-codigo.js; as rotas, em lib/nova-codigo.js. As outras páginas ficam como estavam: esta lê delas.
 */
/* eslint-disable no-unused-vars, no-undef */
const PK = window.PlanoCodigo;
const PCOD = { passo: '', sel: '', mais: '', aPensar: '', erro: '', r: null, motor: '', chave: '', dados: null, aLer: false, vao: null, abre: '', filtro: '', acha: '', aLerCod: false, erroLer: '', percebe: null, faltam: 0, aLigar: null, jaLeu: {}, mostra: '', sinc: {} };
const oPlano = () => N().codigos?.[S.sub] || PK.vazio();
/** As páginas que mostram o que está no plano do código, e por isso o querem a par do repositório. */
const vePlano = () => ['Código', 'Ecrãs'].includes(S.pag) || noMapaJ();
const fontesCod = () => lista(PCOD.dados?.fontes);
const passoCod = () => PK.PASSOS.find((p) => p.id === PCOD.passo) || PK.PASSOS.find((p) => PK.estado(oPlano(), p.id) !== 'certo' && p.id !== 'repositorios') || PK.PASSOS[0];
/** O que o projecto diz e os pedidos contam-se no servidor: lêem-se outra vez sempre que alguma coisa mudou. */
function lerPlanoCod() {
  const k = `${S.pid}/${S.sub}/${N().rev}`;
  if (PCOD.chave === k || PCOD.aLer) return;
  PCOD.aLer = true;
  const outro = PCOD.chave && !PCOD.chave.startsWith(`${S.pid}/${S.sub}/`);
  if (outro) Object.assign(PCOD, { dados: null, sel: '', erro: '', r: null, vao: null });
  api(`${Q()}/nova/codigo?sub=${encodeURIComponent(S.sub)}`).then((d) => {
    // A área chama-se aqui como em Requisitos.
    for (const f of d.fontes) if (f.tipo === 'area') f.nome = nomeCapacidade(f.id.slice(5));
    PCOD.dados = d; PCOD.chave = k;
    if (d.trocas) { const c = oPlano(); for (const x of [...c.ecras, ...c.modulos, ...c.pecas]) for (const s of x.serve) if (d.trocas[s.id]) s.id = d.trocas[s.id]; }
    // O que estava escolhido já foi, ou já não existe: propõe-se o seguinte.
    if (PCOD.vao && !d.pedidos.some((t) => !t.tarefa && PCOD.vao.has(t.chave))) PCOD.vao = null;
    // Um plano por começar, num projecto que já tem de onde partir: lê-se logo, sem gastar IA. Uma vez só.
    const ks = `${S.pid}/${S.sub}`; const c = oPlano();
    if (S.pag === 'Código' && !c.lido && !PCOD.jaLeu[ks] && ![c.ecras, c.modulos, c.pecas, c.repos, c.tecnologia.opcoes].some((l) => l.length)) { PCOD.jaLeu[ks] = true; ler('mockups', 'pasta').then(() => { if (S.pag === 'Código' && `${S.pid}/${S.sub}` === ks && temDeOnde()) lerExistenteCod(true); }); }
  }, (e) => { PCOD.erro = e.message; PCOD.chave = k; }).finally(() => { PCOD.aLer = false; if (S.pag === 'Código') desenhar(); });
}
/** A leitura do código corre sozinha: o que se guarda a meio dela espera que acabe, em vez de chocar com ela. */
const mudarCod = async (op, args, calado = false) => { await PCOD.leitura; return mudarJaCod(op, args, calado); };
const mudarJaCod = (op, args, calado) => mudar(op, { sub: S.sub, ...args }, { calado });
const irPasso = (id) => { Object.assign(PCOD, { passo: id, sel: '', erro: '', r: null, mais: '', filtro: '', acha: '', mostra: '' }); return ir({ pag: 'Código' }); };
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
/** A coisa aberta neste passo: é dela que se fala quando se pede. */
const abertaCod = (c) => { for (const qual of ['ecras', 'modulos', 'pecas']) { const x = c[qual].find((y) => y.id === PCOD.sel); if (x) return { qual, x }; } return null; };
/** Os pedidos do plano, contados agora no servidor: o que se acabou de escrever já lá está. */
async function pedidosAgora() { const d = await api(`${Q()}/nova/codigo?sub=${encodeURIComponent(S.sub)}`); for (const f of d.fontes) if (f.tipo === 'area') f.nome = nomeCapacidade(f.id.slice(5)); PCOD.dados = d; PCOD.chave = `${S.pid}/${S.sub}/${N().rev}`; return lista(d.pedidos); }
/** O pedido de uma coisa só, com o que tem de ir antes. Mostra-se inteiro antes de se mandar. */
async function pedidoCod(qual, x) {
  const l = await pedidosAgora();
  const t = l.find((y) => y.alvo === x.id) || l.find((y) => (qual === 'pecas' ? y.pecas.includes(x.id) : qual === 'ecras' ? y.ecras.includes(x.id) || y.pecas.some((id) => oPlano().pecas.find((q) => q.id === id)?.ecra === x.id) : y.modulo === x.id));
  if (!t) throw new Error(qual === 'pecas' ? 'Esta peça já está escrita. Diga o que quer mudar nela.' : `Ainda não se disse que classes fazem «${x.nome}». Diga-o em Classes e interfaces, ou escreva aqui o que quer.`);
  PCOD.mostra = t.chave;
  desenhar();
  document.getElementById('cg-opedido')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
/** Pedir que se faça, em qualquer passo: a mudança numa coisa que existe, ou uma coisa nova, com o projecto à vista. */
async function fazerCod() {
  const texto = campoDe('cg-mais').trim();
  const a = abertaCod(oPlano());
  if (!texto && a && (a.x.muda || !a.x.cod)) return pedidoCod(a.qual, a.x);
  if (!texto) throw new Error('Escreva primeiro o que quer.');
  if (a && PK.existe(a.x)) { await mudarCod('codigo_guardar', { qual: a.qual, id: a.x.id, campos: { muda: texto } }, true); PCOD.mais = ''; return pedidoCod(a.qual, a.x); }
  PCOD.mais = '';
  return abrirMesa({ texto: a ? `${a.x.nome}: ${texto}` : texto, saida: 'mudanca', itens: lista(a?.x.serve).map((s) => s.id).filter((id) => !/^(area|caixa|estado|sequencia):/.test(id)) });
}
function oPedidoCod() {
  const l = lista(PCOD.dados?.pedidos);
  const t = PCOD.mostra && l.find((y) => y.chave === PCOD.mostra);
  if (!t) return '';
  const antes = PK.antesDe(oPlano(), l, t).filter((y) => !y.tarefa);
  const est = t.tarefa && lista(S.d.tarefas).find((x) => x.id === t.tarefa);
  const fechar = () => { PCOD.mostra = ''; desenhar(); };
  return cartao(`<div class="fila entre"><h3>${h(t.titulo)}</h3>${bt('Fechar', fechar)}</div>${t.tarefa ? `<p>Já está em Trabalho${est ? `: ${h(estadoTarefa1(est).toLowerCase())}` : ''}.</p>` : `<p class="m">É isto que a IA recebe.${antes.length ? ` Antes ${antes.length === 1 ? 'vai outro' : `vão outros ${antes.length}`}, de que este precisa: ${antes.map((y) => h(y.titulo)).join('; ')}.` : ''}</p>`}<div class="cg-texto">${textoCod(t.texto)}<h4>Pronto quando</h4>${pts(t.pronto)}</div><div class="fila">${t.tarefa ? bt('Abrir em Trabalho', () => ir({ pag: 'Trabalho', tarefa: t.tarefa }), 'p') : bt(antes.length ? `Mandar os ${antes.length + 1}` : 'Mandar para Trabalho', async () => { await enviarCod([...antes, t]); PCOD.mostra = ''; }, 'p')}</div>${t.tarefa ? '' : '<p class="m">Em Trabalho manda-se começar. Nada entra no projecto sem o seu sim.</p>'}`, 'foco" id="cg-opedido');
}
function pedirCod(passo, ha) {
  const c = oPlano();
  if (PCOD.aPensar) return cartao(`<p class="espera" role="status"><b>${PCOD.aPensar === passo ? 'A IA está a ler o projecto…' : 'A IA está noutro passo…'}</b> Pode demorar dois ou três minutos. Pode ir a outra página: o que ela trouxer fica aqui.</p>`);
  lerQuemFaz();
  const metodo = METODO_COD[passo];
  const a = abertaCod(c);
  // Um sistema a correr não tem «o que falta»: tem o que se quer mudar ou juntar. Sem o dizer, a IA inventa outro nome para o que já há.
  const soDito = Boolean(c.lido) && ha && passo !== 'tecnologia';
  const [primeira, outra, diz] = soDito ? ['', 'Só planear', { ecras: 'Só planear: a IA diz que ecrãs entram, e fica no plano.', estrutura: 'Só planear: a IA diz que módulos entram, e fica no plano.', pecas: 'Só planear: a IA diz que classes entram e o que muda nas que existem.' }[passo]] : DIZ_COD[passo] || ['', '', ''];
  const planear = metodo && !(a && soDito) ? bt(ha ? outra : primeira, () => { if (soDito && !campoDe('cg-mais').trim()) throw new Error('Escreva primeiro o que quer mudar ou juntar.'); return pedirPassoCod(passo); }, ha ? 's' : 'p') : '';
  const exemplo = a ? 'Exemplo: mostrar também o telefone' : { ecras: c.lido ? 'Exemplo: um ecrã para ver os recibos' : 'Exemplo: o dono só usa o telemóvel', estrutura: c.lido ? 'Exemplo: separar os pagamentos das reservas' : 'Exemplo: os pagamentos vão ser trocados no próximo ano', tecnologia: 'Exemplo: passar tudo para TypeScript', repositorios: 'Exemplo: tratar os erros como no outro projecto', pecas: 'Exemplo: quem paga recebe um recibo por email', pedidos: 'Exemplo: corrigir o que falha ao entrar' }[passo];
  const fecha = `${PCOD.erro ? `<div class="alerta" role="alert"><p>${h(PCOD.erro)}</p>${/chave/i.test(PCOD.erro) ? bt('Ligar a IA', () => ir({ pag: 'Definições', tab: 'IA' })) : ''}</div>` : ''}${PCOD.r ? quemRespondeu(PCOD.r) : ''}`;
  const podeFazer = Boolean(c.lido || ha || !metodo);
  return cartao(`<div class="fila entre"><h3>Pedir à IA</h3>${a ? `<span class="cg-sobre">Sobre <b>${h(a.x.codigo)} ${h(curto(a.x.nome, 40))}</b> <button type="button" class="k" aria-label="Pedir sem ser sobre isto" ${faz(() => { PCOD.mais = campoDe('cg-mais'); PCOD.sel = ''; desenhar(); })}>×</button></span>` : ''}</div><label class="campo"><span class="so-leitor">O que quer</span><textarea id="cg-mais" rows="2" placeholder="${h(exemplo)}">${h(PCOD.mais)}</textarea></label>
<div class="fila cg-pedir">${podeFazer ? bt('Pedir que se faça', fazerCod, planear && !ha ? 's' : 'p') : ''}${planear}${planear ? campoMotor('cg-motor', { metodo, valor: PCOD.motor }) : ''}</div><p class="m">${podeFazer ? 'Lê o pedido inteiro antes de ele ir. ' : ''}${planear ? diz : ''}</p>${fecha}`, 'cg-caixa') + oPedidoCod();
}
document.addEventListener('input', (ev) => { if (ev.target.id === 'cg-mais') PCOD.mais = ev.target.value; });

// ---- o que já existe: lê-se, diz-se o que faz, e liga-se ---------------------------------------------------------------
const doCodigo1 = (c) => [...c.ecras, ...c.modulos, ...c.pecas].filter(PK.existe);
/** Há alguma coisa de que partir: um repositório, um desenho ou ecrãs. */
const temDeOnde = () => Boolean(ligada()) || N().blocos.some((b) => (!S.sub || b.sub === S.sub) && b.tipo !== 'pessoa') || todosEcras().length > 0;
function lerExistenteCod(calado = false) { if (!PCOD.aLerCod) PCOD.leitura = lerCodigoJa(calado).catch(() => null); return PCOD.leitura; }
async function lerCodigoJa(calado) {
  const { pid, sub } = S;
  Object.assign(PCOD, { aLerCod: true, erroLer: '' });
  desenhar();
  try {
    const r = await api(`${Q()}/nova/codigo`, { method: 'POST', body: { accao: 'ler', sub } });
    // O leitor do código tem de ver o mesmo que se acabou de ler.
    esquecer('codigo'); Object.assign(COD, { ix: null, raw: null });
    if (pid === S.pid) { S.d.nova = r.nova; if (!calado || r.contas.novos) avisar(r.aviso); }
  } catch (e) { if (pid === S.pid) PCOD.erroLer = e.message; }
  PCOD.aLerCod = false;
  if (pid === S.pid) { esquecer('historico'); PCOD.sinc.em = 0; if (vePlano() && !aEscrever()) desenhar(); }
}
/** De uns poucos de cada vez, até não haver mais ou alguém parar: o que já disse fica. */
async function perceberCod(outraVez = false) {
  const { pid, sub } = S;
  const motor = campoDe('cg-motor-ler');
  const p = { parar: false, faltam: PCOD.faltam, ditos: 0, custo: 0 };
  Object.assign(PCOD, { percebe: p, erroLer: '' });
  desenhar();
  let salta = [];
  try {
    for (let i = 0; i < 30 && !p.parar; i += 1) {
      const r = await api(`${Q()}/nova/codigo`, { method: 'POST', body: { accao: 'perceber', sub, motor, salta, outraVez } });
      if (pid !== S.pid) return;
      if (r.nada) break;
      S.d.nova = r.nova;
      salta = r.passou;
      Object.assign(p, { faltam: r.faltam, ditos: p.ditos + r.ditos, custo: p.custo + (Number(r.custoUsd) || 0), quem: r });
      if (S.pag === 'Código' && !aEscrever() && !document.querySelector('dialog[open]')) desenhar();
      if (!r.faltam) break;
    }
    avisar(`A IA explicou ${conta(p.ditos, 'coisa', 'coisas')}. Leia, e corrija o que não for assim.`);
  } catch (e) { PCOD.erroLer = e.message; }
  PCOD.percebe = null;
  esquecer('historico');
  if (pid === S.pid && S.pag === 'Código') desenhar();
}
/**
 * O repositório muda sem passar por aqui. Com a página aberta pergunta-se de vez em quando em que versão está; se não for a
 * que se leu, lê-se outra vez, sozinho e sem IA. Uma versão que se tentou ler e não ficou não se tenta de novo.
 */
async function sincCod() {
  const z = PCOD.sinc; const k = `${S.pid}/${S.sub}`;
  if (!ligada() || PCOD.aLerCod || z.aVer || !vePlano() || document.hidden) return;
  if (z.k !== k) PCOD.sinc = { k, tentadas: new Set() };
  const y = PCOD.sinc;
  // Enquanto o servidor fotografa, vê-se de perto; depois, de minuto e meio em minuto e meio.
  if (Date.now() - (y.em || 0) < (y.fotografias?.aTirar ? 3500 : 90000)) return;
  Object.assign(y, { aVer: true, em: Date.now() });
  try {
    const r = await api(`${Q()}/nova/codigo`, { method: 'POST', body: { accao: 'sinc', sub: S.sub } });
    if (k !== `${S.pid}/${S.sub}`) return;
    Object.assign(y, r, { erro: '', visto: new Date().toISOString() });
    for (const e of oPlano().ecras) if (r.fotos?.[e.id]) e.fotos = r.fotos[e.id];
    if (r.fotografias?.aTirar) setTimeout(sincCod, 4000);
  } catch (e) { y.erro = e.message; } finally { y.aVer = false; }
  const c = oPlano();
  const nunca = !c.lido && !doCodigo1(c).length && [c.ecras, c.modulos, c.pecas].some((l) => l.length);
  // O que se sabe ler também cresce: uma leitura feita por um leitor mais antigo faz-se outra vez.
  const versao = `${y.sha}/${PK.LEITOR}`;
  if (y.sha && (y.sha !== c.lido?.sha || (c.lido && c.lido.leitor < PK.LEITOR)) && !nunca && !y.tentadas.has(versao)) { y.tentadas.add(versao); await lerExistenteCod(true); y.em = Date.now(); y.lido = oPlano().lido?.sha || ''; }
  if (vePlano() && !aEscrever() && !document.querySelector('dialog[open]')) desenhar();
}
setInterval(() => { if (vePlano()) sincCod(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && vePlano()) sincCod(); });
/** Está tudo no repositório? O que lá está e aqui não, lê-se sozinho; o que está aqui e lá não, diz-se, com o que falta fazer. */
function barraSinc(c) {
  if (!c.lido || !ligada()) return '';
  const y = PCOD.sinc.k === `${S.pid}/${S.sub}` ? PCOD.sinc : {};
  const l = PK.porEscrever(c);
  const deTarefa = (x) => { const p = lista(PCOD.dados?.pedidos).find((t) => t.tarefa && (t.alvo === x.id || t.pecas.includes(x.id) || t.ecras.includes(x.id))); return p && lista(S.d.tarefas).find((t) => t.id === p.tarefa); };
  const uma = ({ qual, x, muda }) => { const t = deTarefa(x); return `<div class="cg-falta"><div><p><button type="button" class="cg-fonte" data-cg="${h(x.id)}"><b class="cod">${h(x.codigo)}</b> ${h(x.nome)}</button></p><p class="m">${muda ? h(curto(x.muda, 160)) : 'Está no plano, e ainda não está escrito.'}</p></div><span class="fila junta">${t ? `<small>${h(estadoTarefa1(t))}</small>${bt('Abrir', () => ir({ pag: 'Trabalho', tarefa: t.id }))}` : `${bt('Pedir à IA', () => { PCOD.sel = x.id; return pedidoCod(qual, x); }, 's')}${muda ? bt('Afinal não', () => mudarCod('codigo_guardar', { qual, id: x.id, campos: { muda: '' } }, true)) : ''}`}</span></div>`; };
  const dito = PCOD.aLerCod ? 'O repositório mudou. A ler a versão nova…' : y.erro ? `Não consegui ver em que versão está o repositório: ${h(y.erro)}` : y.sha && y.sha !== c.lido.sha ? 'O repositório tem uma versão mais nova do que a que aqui se vê.' : `${y.sha ? 'Igual ao repositório' : 'Lido do repositório'}${c.lido.sha ? `, versão <code>${h(c.lido.sha.slice(0, 7))}</code>` : ''}, ${quando(c.lido.em)}.`;
  const igual = !PCOD.aLerCod && !y.erro && (!y.sha || y.sha === c.lido.sha);
  return cartao(`<div class="fila entre"><p role="status" class="cg-sinc ${igual ? 'ok' : 'av'}"><i aria-hidden="true"></i><span>${dito}</span></p>${PCOD.aLerCod ? '' : bt('Ler agora', () => lerExistenteCod())}</div>
${l.length ? `<details ${l.length < 5 ? 'open' : ''}><summary><b>Ainda não ${l.length === 1 ? 'está no repositório: uma mudança' : `estão no repositório: ${l.length} mudanças`}</b></summary>${l.slice(0, 30).map(uma).join('')}${l.length > 30 ? `<p class="m">E mais ${l.length - 30}.</p>` : ''}${l.length > 1 ? `<div class="fila">${bt('Ver os pedidos todos', () => irPasso('pedidos'), 's')}</div>` : ''}</details>` : ''}
${y.plano && y.plano !== 'igual' ? `<div class="cg-falta"><p class="m">${y.plano === 'nunca' ? 'O plano desta página só está na plataforma.' : 'O plano mudou desde que se escreveu no repositório.'} Lá, lê-o quem escreve código sem a abrir.</p>${bt('Guardar o plano no repositório', async () => { const r = await api(`${Q()}/nova/codigo`, { method: 'POST', body: { accao: 'guardar', sub: S.sub } }); S.d.nova = r.nova; PCOD.sinc.plano = 'igual'; PCOD.sinc.em = 0; avisar(r.aviso); desenhar(); }, 's')}</div>` : ''}`, 'cg-lido');
}
const QUAL_COD = { ecras: 'ecras', estrutura: 'modulos', pecas: 'pecas' };
const sairamCod = (c, passo) => lista(c[QUAL_COD[passo]]).filter((x) => x.cod?.saiu);
const porLigarCod = (c) => PK.porLigar(c, fontesCod()).length;
function barraExistente(c) {
  const l = c.lido;
  const repo = Boolean(ligada());
  if (PCOD.aLerCod && l) return '';
  if (PCOD.aLerCod) return cartao(`<p class="espera" role="status"><b>${repo ? 'A ler o código…' : 'A ler o que já há no projecto…'}</b> Ecrãs, módulos, classes e quem usa quem. Não gasta IA.</p>`);
  const mal = PCOD.erroLer ? `<div class="alerta" role="alert"><p>${h(PCOD.erroLer)}</p></div>` : '';
  if (!l && !doCodigo1(c).length && c.feitos.length && repo) return cartao(`<div class="fila entre"><p><b>Este plano já mandou escrever código.</b> Leia-o, para ver o que já existe.</p>${bt('Ler o código', () => lerExistenteCod(), 'p')}</div>${mal}`);
  if (!l && !doCodigo1(c).length) return temDeOnde() || mal ? cartao(`<div class="fila entre"><p><b>${repo ? 'Este projecto já tem um repositório.' : 'Este projecto já tem ecrãs ou um desenho.'}</b> Pode partir do que lá está.</p>${bt(repo ? 'Ler o código que já existe' : 'Trazer para aqui', () => lerExistenteCod(), 'p')}</div>${mal}`) : '';
  const quantos = (f) => f.modulos.length + f.ecras.length + f.pecas.length;
  const porVer = quantos(PK.porPerceber(c));
  // A IA já viu tudo, e há coisas que não soube dizer: pode tentar-se outra vez, com outro modelo.
  const outraVez = !porVer;
  const n = porVer || quantos(PK.porPerceber(c, { outraVez: true }));
  PCOD.faltam = n;
  const v = PCOD.percebe;
  const soltos = [...c.ecras, ...c.modulos].filter((x) => PK.existe(x) && !x.serve.length).length;
  // O que se pediu e já ficou feito só entra no plano quando se volta a ler o código.
  const prontas = c.feitos.filter((x) => !x.fechado && lista(S.d.tarefas).some((t) => t.id === x.tarefa && t.status === 'completed')).length;
  const conta1 = (q) => c[q].filter(PK.existe).length;
  lerQuemFaz();
  return cartao(`<div class="fila entre"><p><b>Do código que já existe:</b> ${conta(conta1('ecras'), 'ecrã', 'ecrãs')}, ${conta(conta1('modulos'), 'módulo', 'módulos')} e ${conta(conta1('pecas'), 'peça', 'peças')}${l && !repo ? `, lidos ${quando(l.em)}` : ''}.</p>${repo && prontas ? bt('Ler outra vez', () => lerExistenteCod(), 'p') : ''}</div>${prontas ? `<p>${prontas === 1 ? 'Um pedido deste plano já está feito' : `${prontas} pedidos deste plano já estão feitos`}. Quando entrar no projecto, passa a contar como código que existe.</p>` : ''}
${v ? `<p class="espera" role="status"><b>A IA está a ler o código…</b> ${v.ditos ? `${conta(v.ditos, 'explicada', 'explicadas')}, faltam ${v.faltam}.` : `São ${v.faltam}.`} O que já disse fica.</p><div class="fila">${bt('Parar aqui', () => { v.parar = true; avisar('Acaba este grupo, e pára.'); })}</div>`
    : n ? `<details class="cg-explicar" ${doCodigo1(c).some((x) => x.cod.visto) ? '' : PCOD.passo === 'ecras' ? 'open' : ''}><summary>${outraVez ? `Ficaram ${n} por explicar ou por ligar` : `Explicar com a IA o que falta (${n})`}</summary><div class="fila cg-pedir">${bt(outraVez ? 'Tentar outra vez' : 'Explicar', () => perceberCod(outraVez), 's')}${campoMotor('cg-motor-ler', { metodo: 'codigo_ler', valor: '' })}</div><p class="m">Diz o que faz cada um em português simples, e liga-o à regra ou ao requisito que cumpre.${outraVez ? ' Com o Sonnet ou o Opus sai melhor do que com o rápido.' : ''}${soltos ? ` ${soltos === 1 ? 'Um ecrã ou módulo ainda não está ligado' : `${soltos} ecrãs e módulos ainda não estão ligados`} a nada do projecto.` : ''}</p></details>` : ''}
${mal}${l && (l.dificuldades.length || l.pecasFora) ? `<details><summary>O que vai custar a mudar</summary>${pts(l.dificuldades)}${l.pecasFora ? `<p class="m">Há mais ${l.pecasFora} peças pequenas que não estão aqui: ficaram as mais usadas. Todas se lêem no Desenho, nível Código.</p>` : ''}${l.testesSoltos ? `<p class="m">${conta(l.testesSoltos, 'ficheiro de testes experimenta', 'ficheiros de testes experimentam')} a aplicação inteira, e não uma peça.</p>` : ''}</details>` : ''}`, 'cg-lido');
}
/** Abre o código de uma peça, para o ler. */
async function verNoCodigo(path, linha = 0) {
  if (COD.pid !== S.pid) Object.assign(COD, { pid: S.pid, b: '', nivel: [], pastas: {}, texto: {}, ix: null, raw: null, erro: '', chave: '' });
  if (!COD.ix) { avisar('A abrir o código…'); await abrirCodigo(); }
  const f = COD.ix?.files.find((x) => x.path === path);
  if (!f) throw new Error(`Não encontrei ${path} no código que se lê aqui.`);
  const s = linha ? f.symbols.findIndex((x) => x.l === linha) : -1;
  // Lê-se por cima da página, com o que a usa e o que ela usa: fechar volta ao mesmo sítio.
  return verFuncao(path, s >= 0 ? s : f.symbols.findIndex((x) => x.p === undefined));
}
/** O que o projecto pede e ainda não está ligado a nada, com um palpite pelo nome. A pessoa confirma, e ligam-se todos de uma vez. */
function ligarTudoCod() {
  const c = oPlano();
  const l = PK.porLigar(c, fontesCod());
  if (!l.length) throw new Error('O que o projecto pede já está todo ligado.');
  const alvos = [...c.ecras, ...c.modulos];
  const raiz = (t) => Fio.raizes(t);
  // Uma palavra que está em todo o lado não aproxima ninguém: vale o que é raro, e mais ainda se estiver no nome.
  const palavras = alvos.map((x) => { const nome = new Set(raiz(x.nome)); return { x, nome, tudo: new Set([...nome, ...raiz(`${x.faz} ${(x.mostra || []).join(' ')} ${(x.accoes || []).join(' ')}`)]) }; });
  const emQuantos = new Map(); for (const p of palavras) for (const r of p.tudo) emQuantos.set(r, (emQuantos.get(r) || 0) + 1);
  const peso = (r) => Math.log((alvos.length + 1) / (emQuantos.get(r) || alvos.length));
  const palpite = (f) => { const a = raiz(f.nome); const n = palavras.map((p) => [p.x, a.reduce((s, r) => s + (p.tudo.has(r) ? peso(r) * (p.nome.has(r) ? 2.5 : 1) : 0), 0) / Math.sqrt(1 + p.tudo.size / 30)]).sort((p, q) => q[1] - p[1]); return n[0]?.[1] >= 2.6 && n[0][1] > (n[1]?.[1] || 0) * 1.15 ? n[0][0].id : ''; };
  const vez = l.slice(0, 14);
  janela('Ligar o que o projecto pede ao que o faz', vez.map((f, i) => ({ id: `f${i}`, nome: `${f.nomeTipo}: ${curto(f.nome, 90)}`, tipo: 'escolha', valor: palpite(f), opcoes: [['', 'Não ligar agora'], ...alvos.map((x) => [x.id, `${x.codigo} ${x.nome}`])] })), (v) => { const pares = vez.map((f, i) => ({ fonte: f.id, h: f.h, id: v[`f${i}`] })).filter((x) => x.id); if (!pares.length) throw new Error('Não escolheu nenhuma ligação.'); return mudarCod('codigo_ligar', { pares }); }, { botao: 'Ligar', texto: `O que já vem escolhido é um palpite pelas palavras: confirme-o. Vazio, é porque não me pareceu nenhum.${l.length > vez.length ? ` São ${l.length}; aqui estão as primeiras ${vez.length}.` : ''}` });
}
/** Dizer de que artefactos vem, sem passar pela janela inteira. */
const ligarCod = (qual, x) => janela(`Ligar ${x.codigo} ${x.nome}`, [{ id: 'serve', nome: 'O que no projecto pede isto, ou o obriga?', tipo: 'varios', valor: x.serve.map((s) => s.id), opcoes: fontesCod().map((f) => [f.id, `${f.nomeTipo}: ${curto(f.nome, 120)}`]) }], (v) => { const de = new Map(fontesCod().map((f) => [f.id, f.h])); const h0 = new Map(x.serve.map((s) => [s.id, s.h])); return mudarCod('codigo_guardar', { qual, id: x.id, campos: { serve: v.serve.map((id) => ({ id, h: h0.get(id) || de.get(id) || '' })) } }, true); }, { botao: 'Ligar' });
const juntarCod = (qual, x) => janela(`${x.nome} já existe`, [{ id: 'em', nome: 'Qual é, no código?', tipo: 'escolha', valor: '', opcoes: [['', 'Escolha'], ...oPlano()[qual].filter(PK.existe).map((y) => [y.id, `${y.codigo} ${y.nome}`])] }], async (v) => { if (!v.em) throw new Error('Escolha qual é.'); PCOD.sel = v.em; return mudarCod('codigo_juntar', { qual, id: x.id, em: v.em }); }, { botao: 'É este', texto: 'O que estava ligado a este passa para o que já existe, e este sai.' });
const mudaCod = (qual, x) => janela(`O que mudar em ${x.nome}`, [{ id: 'muda', nome: 'O que tem de passar a fazer?', tipo: 'texto', linhas: 4, padrao: '', valor: x.muda, ajuda: 'Só o que muda. O resto fica como está. Vazio: não se muda nada.' }], async (v) => { const r = await mudarCod('codigo_guardar', { qual, id: x.id, campos: { muda: v.muda } }, true); if (v.muda) setTimeout(() => correr(() => pedidoCod(qual, x)), 0); return r; }, { botao: 'Ver o pedido', texto: 'A seguir lê o pedido inteiro, com quem já depende disto, e só vai se o mandar.' });
/** Um requisito para o que já está feito e ninguém tinha escrito. Quando se guardar, fica ligado. */
async function requisitoDe(qual, x) {
  PCOD.aLigar = { pid: S.pid, sub: S.sub, qual, id: x.id };
  await ir({ pag: 'Requisitos' });
  R1.vista = 'req';
  novoRequisitoAqui('', { title: x.nome, shall: x.faz || [x.mostra?.length && `mostrar ${x.mostra.join(', ')}`, x.accoes?.length && `deixar ${x.accoes.join(', ').toLowerCase()}`].filter(Boolean).join(', e ') });
}
/** Chamado quando um requisito novo se guarda (requisitos.js). */
async function ligarRequisitoNovo(chave) {
  const a = PCOD.aLigar;
  PCOD.aLigar = null;
  if (!a || a.pid !== S.pid || !chave) return;
  const x = N().codigos?.[a.sub]?.[a.qual]?.find((y) => y.id === a.id);
  if (x) await mudar('codigo_guardar', { sub: a.sub, qual: a.qual, id: x.id, campos: { serve: [...x.serve, { id: `requisito:${chave}`, h: '' }] } }, { calado: true, quieto: true });
}
async function porNoDesenho(m) {
  const r = await mudar('bloco_criar', { nome: m.nome, frase: m.faz, tipo: { dados: 'dados', fora: 'externo' }[m.tipo] || 'aplicacao', ficheiros: m.cod?.fontes?.length ? m.cod.fontes : [m.pasta].filter(Boolean) }, { calado: true, quieto: true });
  await mudarCod('codigo_guardar', { qual: 'modulos', id: m.id, campos: { serve: [...m.serve, { id: `bloco:${r.id}`, h: '' }] } }, true);
  avisar(`«${m.nome}» está no Desenho.`);
}
const semClassesCod = (c) => { const l = [...c.ecras, ...c.modulos].filter((x) => !x.cod); return l.length ? `${l.slice(0, 5).map((x) => `${h(x.codigo)} «${h(x.nome)}»`).join(', ')}${l.length > 5 ? ` e mais ${l.length - 5}` : ''} ${l.length > 1 ? 'estão' : 'está'} no plano, mas ainda não se disse que classes ${l.length > 1 ? 'os fazem' : 'o fazem'}. Diga-o em Classes e interfaces.` : c.lido ? 'Tudo o que está no plano já está no código.' : ''; };
const estadoCod = (x) => (x.cod?.saiu ? '<small class="cg-tipo av">já não está no código</small>' : x.muda ? '<small class="cg-tipo av">vai mudar</small>' : PK.existe(x) ? '' : oPlano().lido ? '<small class="cg-tipo novo">por escrever</small>' : '');
/** As peças do plano que estão num ficheiro, a começar pela que tem este nome, e o ecrã que elas mostram. */
function pecasDoFicheiro(path, nome = '') {
  const l = Object.entries(N().codigos || {}).flatMap(([sub, c]) => c.pecas.filter((p) => PK.existe(p) && p.ficheiro === path).map((p) => ({ ...p, sub, passo: 'pecas', ecraDele: c.ecras.find((e) => e.id === p.ecra) })));
  const minhas = l.filter((p) => p.nome === nome || p.metodos.some((m) => m.assinatura.split('(')[0] === nome));
  return (minhas.length ? minhas : l).slice(0, 4).flatMap((p) => [p, ...(p.ecraDele ? [{ ...p.ecraDele, sub: p.sub, passo: 'ecras' }] : [])]);
}
const abrirNoPlano = (x) => async () => { Object.assign(PCOD, { passo: x.passo, sel: x.id, filtro: x.passo === 'pecas' ? x.modulo || '' : '', acha: '' }); await ir({ pag: 'Código', sub: x.sub }); document.getElementById(`cg-${x.id}`)?.scrollIntoView({ block: 'center' }); };
const eloPecaCod = (x) => `<button type="button" class="mp-elo cod" ${faz(abrirNoPlano(x))}>${h(x.codigo)} ${h(curto(x.nome, 60))}</button>`;
/** O que uma página de um artefacto diz do código: que ecrãs, módulos e classes vieram dele. */
function noPlanoDoCodigo(id) {
  const l = PK.ligadas(N().codigos, id);
  const t = id.startsWith('tarefa:') && Object.entries(N().codigos || {}).flatMap(([sub, c]) => c.feitos.filter((f) => `tarefa:${f.tarefa}` === id).flatMap((f) => f.pecas.map((p) => c.pecas.find((x) => x.id === p)).filter(Boolean).map((p) => ({ sub, passo: 'pecas', id: p.id, codigo: p.codigo, nome: p.nome }))));
  const todos = [...l, ...(t || [])];
  if (!todos.length) return '';
  return `<dt>No plano do código</dt><dd>${todos.slice(0, 8).map(eloPecaCod).join('')}${todos.length > 8 ? `<span class="m">e mais ${todos.length - 8}</span>` : ''}</dd>`;
}

// ---- o desenho -------------------------------------------------------------------------------------------------------
const corTipo = { entrada: 'c1', painel: 'c2', lista: 'c3', detalhe: 'c4', formulario: 'c5', passos: 'c5', leitura: 'c6', definicoes: 'c6', janela: 'c6', ecras: 'c4', casos: 'c3', regras: 'c1', dados: 'c5', fora: 'c2', comum: 'c6', arranque: 'c6', pagina: 'c4', componente: 'c4', classe: 'c3', interface: 'c1', funcao: 'c3', tipo: 'c6', tabela: 'c5', rota: 'c2', teste: 'c6', config: 'c6' };
/** Caixas que se tocam, e as setas entre elas. Uma interface desenha-se a tracejado: é uma promessa, e não código que faz. */
function svgCod(l, setas, tipos, rotulo, atributo = 'data-cg') {
  if (!l.length) return '';
  const c0 = oPlano();
  // Muitos módulos juntos: por género, e as setas de um de cada vez.
  const porTipo = tipos === PK.TIPOS_MODULO ? l.length > 11 : tipos === PK.TIPOS_ECRA && l.length > 14;
  const c = porTipo ? PK.cenaPorTipo(l, setas, tipos === PK.TIPOS_ECRA ? { grupos: tipos } : {}) : PK.cena(l, setas);
  const [id, defs] = pontaSvg();
  const perto = PCOD.sel ? new Set([PCOD.sel, ...setas.filter((s) => s.de === PCOD.sel || s.para === PCOD.sel).flatMap((s) => [s.de, s.para])]) : null;
  return `<div class="cd-desenho" data-vivo><svg class="ng cg-svg ${porTipo ? 'por-tipo' : ''}" style="min-width:${Math.round(Math.min(c.largura, Math.max(c.largura * 0.62, 320)))}px" width="${c.largura}" viewBox="0 0 ${c.largura} ${c.altura}" role="group" aria-label="${h(rotulo)}">${defs}${lista(c.titulos).map((t) => `<text class="cg-col" x="${t.x}" y="16">${h(t.nome)}</text>`).join('')}${c.fios.map((s) => `<path class="fio ${s.volta ? 'desvio' : ''} ${s.cumpre ? 'cumpre' : ''} ${PCOD.sel && s.de !== PCOD.sel && s.para !== PCOD.sel ? 'longe' : ''} ${PCOD.sel && s.para === PCOD.sel ? 'vem' : ''}" d="${s.d}" marker-end="url(#${id})"></path>`).join('')}${c.caixas.map((x) => { const t = partirT(x.nome, porTipo ? 27 : 24, porTipo ? 1 : 2); return `<g class="${corTipo[x.tipo] || ''} ${x.tipo === 'interface' ? 'promessa' : ''} ${c0.lido && !PK.existe(x) ? 'porfazer' : ''} ${x.muda ? 'muda' : ''} ${PCOD.sel === x.id ? 'escolhido' : ''} ${perto && !perto.has(x.id) ? 'longe' : ''}" role="button" tabindex="0" ${atributo}="${h(x.id)}" aria-label="${h(`${x.codigo} ${x.nome}`)}"><title>${h(x.faz)}</title><rect x="${x.x}" y="${x.y}" width="${c.w}" height="${c.h}" rx="10"></rect><text class="dito" x="${x.x + 12}" y="${x.y + 17}">${h(x.codigo)}${porTipo ? '' : ` · ${h(PK.nomeDe(tipos, x.tipo))}`}</text>${linhasSvg(t, x.x + 12, x.y + (t.length > 1 ? 33 : 38), 'nome', 'start', 16)}</g>`; }).join('')}</svg></div>`;
}
const escolherCod = (id) => {
  // Uma coisa de outro passo abre-se lá: do ecrã à classe, da classe ao módulo.
  const c = oPlano(); const qual = ['ecras', 'modulos', 'pecas'].find((k) => c[k].some((x) => x.id === id)); const passo = PK.PASSO_DE[qual];
  if (passo && passo !== PCOD.passo) { Object.assign(PCOD, { passo, sel: id, filtro: qual === 'pecas' ? c.pecas.find((x) => x.id === id).modulo : '', acha: '', erro: '', r: null, mais: '' }); desenhar(); document.getElementById(`cg-${id}`)?.scrollIntoView({ block: 'center' }); return; }
  if (qual === 'pecas' && PCOD.filtro && PCOD.sel !== id) { const m = c.pecas.find((x) => x.id === id).modulo; if (m !== PCOD.filtro) PCOD.filtro = m; }
  PCOD.sel = PCOD.sel === id ? '' : id; desenhar(); if (PCOD.sel) document.getElementById(`cg-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
document.addEventListener('click', (ev) => { const el = ev.target.closest?.('[data-cg]'); if (el) escolherCod(el.dataset.cg); });
const filtrarCod = (id) => { Object.assign(PCOD, { filtro: id, sel: '', acha: '' }); desenhar(); };
document.addEventListener('click', (ev) => { const el = ev.target.closest?.('[data-cgm]'); if (el) filtrarCod(el.dataset.cgm); });
document.addEventListener('keydown', (ev) => { if (['Enter', ' '].includes(ev.key) && ev.target.matches?.('g[data-cgm]')) { ev.preventDefault(); filtrarCod(ev.target.dataset.cgm); } });
document.addEventListener('input', (ev) => { if (ev.target.id !== 'cg-acha') return; PCOD.acha = ev.target.value; const at = ev.target.selectionStart; clearTimeout(PCOD.espera); PCOD.espera = setTimeout(() => { desenhar(); const x = document.getElementById('cg-acha'); if (x) { x.focus(); x.setSelectionRange(at, at); } }, 180); });
document.addEventListener('keydown', (ev) => { if (['Enter', ' '].includes(ev.key) && ev.target.matches?.('[data-cg]')) { ev.preventDefault(); escolherCod(ev.target.dataset.cg); } });

// ---- uma coisa do plano, aberta e por mudar ----------------------------------------------------------------------------
const cgNomes = (l, ids) => ids.map((x) => l.find((y) => y.id === x)).filter(Boolean).map((y) => `<button type="button" class="cod-ia" data-cg="${h(y.id)}">${h(y.codigo)} ${h(curto(y.nome, 40))}</button>`).join('');
/** Abre o artefacto de onde a coisa vem, na página dele. */
const abrirFonte = (f) => async () => {
  if (f.tipo === 'caixa') return ir({ pag: 'Caderno' });
  if (f.tipo === 'area') { await ir({ pag: 'Requisitos' }); R1.vista = 'req'; R1.area = f.id.slice(5); return desenhar(); }
  if (['sequencia', 'estado', 'dados'].includes(f.tipo)) return ir({ pag: 'Desenho' });
  await ler('pasta', 'mockups');
  return abrirNo(f.id)();
};
const veioDe = (x) => (x.serve.length ? `<dt>Vem de</dt><dd>${x.serve.slice(0, PCOD.todas === x.id ? 99 : 8).map((s) => { const f = fontesCod().find((y) => y.id === s.id); return f ? `<button type="button" class="cg-fonte ${s.h && s.h !== f.h ? 'mudou' : ''}" ${faz(abrirFonte(f))}><small>${h(f.nomeTipo)}</small> ${h(curto(f.nome, 130))}</button>` : PCOD.dados ? '<span class="cg-fonte mudou">Uma coisa que já não está no projecto</span>' : ''; }).join('')}${x.serve.length > 8 && PCOD.todas !== x.id ? `<button type="button" class="cg-fonte" ${faz(() => { PCOD.todas = x.id; desenhar(); })}>e mais ${x.serve.length - 8}</button>` : ''}</dd>` : `<dt>Vem de</dt><dd class="m">${PK.existe(x) ? 'Está feito, e ainda ninguém disse que regra ou requisito cumpre.' : 'Nada no projecto o pede: é uma ideia de quem planeou.'}</dd>`);
/** O que lhe vem do módulo em que está: não se diz que é dele, diz-se de quem é. */
function peloModulo(c, qual, x) {
  const m = qual === 'modulos' ? null : c.modulos.find((y) => (qual === 'pecas' ? y.id === x.modulo : y.ecras.includes(x.id)));
  const l = m ? m.serve.filter((s) => !x.serve.some((y) => y.id === s.id)).map((s) => fontesCod().find((f) => f.id === s.id)).filter((f) => f && f.tipo !== 'decisao') : [];
  return l.length ? `<dt>Pelo módulo</dt><dd>${l.slice(0, 4).map((f) => `<button type="button" class="cg-fonte" ${faz(abrirFonte(f))}><small>${h(f.nomeTipo)}</small> ${h(curto(f.nome, 100))}</button>`).join('')}</dd>` : '';
}
const dds = (l) => l.filter(([, v]) => v && v.length).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
/** Várias coisas curtas são etiquetas; frases são linhas, separadas por um traço. Nunca pontos de lista. */
const pts = (l) => (!l.length ? '' : l.every((x) => x.length < 42) ? `<div class="cg-etiquetas">${l.map((x) => `<span>${h(x)}</span>`).join('')}</div>` : `<div class="cg-linhas">${l.map((x) => `<p>${h(x)}</p>`).join('')}</div>`);
/** As peças que um ecrã põe a trabalhar: a página, o que ela chama, e as rotas que lhe respondem. */
function doEcraCod(c, id) {
  const de = new Map(c.pecas.map((p) => [p.id, p]));
  const pag = c.pecas.filter((p) => p.ecra === id);
  const um = pag.flatMap((p) => PK.precisa(p)).map((x) => de.get(x)).filter(Boolean);
  const rotas = um.flatMap((p) => PK.precisa(p)).map((x) => de.get(x)).filter((p) => p?.tipo === 'rota');
  return [...new Set([...pag, ...um, ...rotas].map((p) => p.id))].slice(0, 16);
}
const CORPO_COD = {
  ecras: (c, x) => dds([['Endereço', x.caminho && `<code>${h(x.caminho)}</code>`], ['O que muda', h(x.muda)], ['Quem usa', h(x.quem)], ['Mostra', pts(x.mostra)], ['Faz-se nele', pts(x.accoes)], ['Vai para', cgNomes(c.ecras, x.vai)], ['Chega-se de', cgNomes(c.ecras, c.ecras.filter((e) => e.vai.includes(x.id)).map((e) => e.id))], ['Já desenhado', x.desenho ? `<button type="button" class="cg-fonte" ${faz(() => abrirEcraNo(x.desenho))}>${h(todosEcras().find((e) => e.id === x.desenho)?.titulo || 'Ver o desenho')}</button>` : ''], ['Módulo', cgNomes(c.modulos, c.modulos.filter((m) => m.ecras.includes(x.id)).map((m) => m.id))], ['Código que o faz', cgNomes(c.pecas, doEcraCod(c, x.id))]]),
  modulos: (c, x) => dds([['O que muda', h(x.muda)], ['Não faz', h(x.naoFaz)], ['Precisa de', cgNomes(c.modulos, x.usa)], ['Precisam dele', cgNomes(c.modulos, c.modulos.filter((m) => m.usa.includes(x.id)).map((m) => m.id))], ['Onde está', x.cod?.fontes.length ? `<code>${h(x.cod.fontes.slice(0, 5).join(', '))}</code>${x.cod.fontes.length > 5 ? ` e mais ${x.cod.fontes.length - 5}` : ''} <small class="m">${conta(x.cod.n, 'ficheiro', 'ficheiros')}, ${x.cod.linhas} linhas</small>` : h(x.pasta)], ['Serve os ecrãs', cgNomes(c.ecras, x.ecras)], ['Peças', (() => { const l = c.pecas.filter((p) => p.modulo === x.id); return l.length ? `${cgNomes(c.pecas, l.slice(0, 8).map((p) => p.id))}${l.length > 8 ? `<button type="button" class="cod-ia" ${faz(() => { Object.assign(PCOD, { passo: 'pecas', sel: '', filtro: x.id, acha: '' }); desenhar(); window.scrollTo(0, 0); })}>Ver as ${l.length}</button>` : ''}` : ''; })()]]),
  pecas: (c, x) => dds([['O que muda', h(x.muda)], ['Ficheiro', x.ficheiro && (PK.existe(x) ? `<button type="button" class="cg-fonte" ${faz(() => verNoCodigo(x.ficheiro, x.cod.l))}><code>${h(x.ficheiro)}${x.cod.l > 1 ? `:${x.cod.l}` : ''}</code></button>` : `<code>${h(x.ficheiro)}</code>`)], ['Módulo', cgNomes(c.modulos, [x.modulo].filter(Boolean))], ['O que oferece', x.metodos.length ? `<ul class="cg-assina">${x.metodos.map((m) => `<li><code>${h(m.assinatura)}</code>${m.faz ? `<span>${h(m.faz)}</span>` : ''}</li>`).join('')}</ul>` : ''], ['Cumpre', cgNomes(c.pecas, [x.cumpre].filter(Boolean))], ['Cumprida por', cgNomes(c.pecas, c.pecas.filter((p) => p.cumpre === x.id).map((p) => p.id))], ['Usa', cgNomes(c.pecas, x.usa)], ['Usada por', cgNomes(c.pecas, c.pecas.filter((p) => p.usa.includes(x.id)).map((p) => p.id))], ['Não faz', h(x.naoFaz)], ['Mostra o ecrã', cgNomes(c.ecras, [x.ecra].filter(Boolean))], ['Vai no pedido', h(lista(PCOD.dados?.pedidos).find((t) => t.pecas.includes(x.id))?.codigo || '')]]),
};
const TIPOS_COD = { ecras: PK.TIPOS_ECRA, modulos: PK.TIPOS_MODULO, pecas: PK.TIPOS_PECA };
function linhaCod(c, qual, x) {
  const aberta = PCOD.sel === x.id;
  return `<div class="cg-l ${aberta ? 'aberta' : ''} ${x.serve.length ? '' : 'solta'}" id="cg-${h(x.id)}"><button type="button" class="cg-topo" data-cg="${h(x.id)}" aria-expanded="${aberta}"><b class="cod">${h(x.codigo)}</b><span><b>${h(x.nome)}</b> <small class="cg-tipo ${corTipo[x.tipo]}">${h(PK.nomeDe(TIPOS_COD[qual], x.tipo))}</small>${estadoCod(x)}<span class="m">${h(x.faz) || (PK.existe(x) ? 'Ainda ninguém disse o que faz.' : '')}</span></span></button>${aberta ? `<div class="${qual === 'ecras' && PK.existe(x) ? 'cg-lado' : ''}">${qual === 'ecras' && PK.existe(x) ? verEcraHoje(x) : ''}<dl>${CORPO_COD[qual](c, x)}${veioDe(x)}${peloModulo(c, qual, x)}</dl></div><div class="fila junta">${bt('Mudar', () => editarCod(qual, x), 's')}${bt('Ligar', () => ligarCod(qual, x), x.serve.length ? 'k' : 's')}${PK.existe(x) ? bt(x.muda ? 'Ver o pedido' : 'Pedir uma mudança', () => (x.muda ? pedidoCod(qual, x) : mudaCod(qual, x)), x.muda ? 'p' : 'k') : bt('Pedir à IA', () => pedidoCod(qual, x), 'p')}${qual === 'ecras' && PK.existe(x) ? bt('Desenhar a próxima versão', () => abrirEcraNo(`cod:${x.id}`)) : ''}${qual === 'ecras' && PK.existe(x) ? bt('Ver o código', () => verNoCodigo(x.cod.fic)) : ''}${qual === 'modulos' && !x.serve.some((s) => s.id.startsWith('bloco:')) ? bt('Pôr no Desenho', () => porNoDesenho(x)) : ''}${qual !== 'pecas' && !x.serve.some((s) => s.id.startsWith('requisito:')) ? bt('Escrever o requisito', () => requisitoDe(qual, x)) : ''}${qual === 'ecras' && !x.desenho && !PK.existe(x) ? bt('Desenhar este ecrã', () => desenharEcra({ novo: true, titulo1: x.nome, texto: [x.faz, x.mostra.length && `Mostra: ${x.mostra.join('; ')}.`, x.accoes.length && `Faz-se nele: ${x.accoes.join('; ')}.`].filter(Boolean).join('\n') })) : ''}${qual !== 'pecas' && !x.cod && c[qual].some(PK.existe) ? bt('É um que já existe', () => juntarCod(qual, x)) : ''}${bt('Apagar', () => { PCOD.sel = ''; return mudarCod('codigo_apagar', { qual, ids: [x.id] }); })}</div>` : ''}</div>`;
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
    ecras: [p('nome', 'Como se chama?', { obrigatorio: true }), t, p('caminho', 'Em que endereço?', { ajuda: 'Exemplo: /reservas/:id. Vazio, se não tiver.' }), p('quem', 'Quem o usa?'), p('faz', 'O que a pessoa consegue ali'), l('mostra', 'O que se vê', 'Uma coisa por linha.'), l('accoes', 'O que se faz nele', 'Uma por linha, a começar por um verbo.'), { id: 'vai', nome: 'Para onde se vai daqui', tipo: 'varios', valor: lista(v0.vai), opcoes: escolhas1(c.ecras, x) }, { id: 'desenho', nome: 'Já está desenhado?', tipo: 'escolha', valor: v0.desenho || '', opcoes: [['', 'Ainda não'], ...todosEcras().map((e) => [e.id, curto(e.titulo, 80)])] }, serve],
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
    const hoje = c.ecras.filter(PK.existe);
    return (hoje.length ? cartao(`<h3>Os ecrãs, como estão hoje</h3>${barraFotos(hoje)}${galeriaEcras(hoje, { escolhido: PCOD.sel, aoTocar: (x) => escolherCod(x.id), diz: (x) => (x.muda ? 'vai mudar' : '') })}`) : '') + cartao(`<h3>Por onde se anda</h3>${svgCod(c.ecras, c.ecras.flatMap((e) => e.vai.map((x) => ({ de: e.id, para: x }))), PK.TIPOS_ECRA, 'Os ecrãs, e para onde se vai de cada um')}${c.ecras.length > 14 ? '<p class="m">Toque num ecrã: a verde, para onde se vai dele; a azul, de onde se chega.</p>' : ''}<div class="fila">${bt('Ver os caminhos de cada pessoa', async () => { R1.vista = 'jor'; await ir({ pag: 'Requisitos', vista: 'guiado' }); S.jv = ''; Object.assign(JM, { jn: '', dest: '', sel: '', todos: true }); desenhar(); }, 's')}</div>`, 'em-foco')
      + cartao(quem.map((q) => grupoCod(q || 'Sem dizer de quem', c.ecras.filter((e) => (e.quem || '') === q), c, 'ecras')).join(''));
  },
  estrutura(c) {
    if (!c.modulos.length) return '';
    return cartao(`<h3>Quem precisa de quem</h3>${svgCod(c.modulos, c.modulos.flatMap((m) => m.usa.map((x) => ({ de: m.id, para: x }))), PK.TIPOS_MODULO, 'Os módulos. Cada seta vai de quem precisa para quem é preciso')}<p class="m">${c.modulos.length > 11 ? 'Toque num módulo: a verde, de quem precisa; a tracejado, quem está mais de fora e ele não devia conhecer; a azul, quem precisa dele.' : 'As setas vão para as regras. Quem está à direita não conhece quem está à esquerda.'}</p>${c.lido && ligada() && !c.modulos.some((m) => m.serve.some((s) => s.id.startsWith('bloco:'))) ? `<div class="fila">${bt('Pôr tudo no Desenho', () => ir({ pag: 'Desenho' }), 's', 'title="O Desenho lê o mesmo código e mostra o que vai guardar"')}</div>` : ''}`, 'em-foco')
      + cartao(PK.TIPOS_MODULO.map(([k, n, d]) => grupoCod(n, c.modulos.filter((m) => m.tipo === k), c, 'modulos', d)).join(''));
  },
  tecnologia(c) {
    const t = c.tecnologia;
    if (!t.opcoes.length) return '';
    return `${t.porque ? cartao(`<p><b>Porquê.</b> ${h(t.porque)}</p>${t.escolhida && t.por ? `<p class="m">Escolhida por ${h(t.por)}, ${quando(t.em)}.</p>` : ''}`) : ''}<div class="cg-opcoes">${t.opcoes.map((o) => cartao(`<div class="fila entre"><h3>${h(o.nome)}</h3>${o.id === t.escolhida ? `<b class="ok">${o.de === 'codigo' ? 'Em uso' : 'Escolhida'}</b>` : o.recomendada ? '<small>A IA recomenda</small>' : ''}</div><p>${h([o.linguagem, o.framework, o.dados].filter(Boolean).join(', '))}</p><dl>${dds([['Ganha', h(o.ganha)], ['Custa', h(o.custa)], ['Como se organiza', h(o.paradigma)], ['Bibliotecas', o.bibliotecas.length ? `${o.bibliotecas.length > 10 ? `<details><summary>São ${o.bibliotecas.length}</summary>` : ''}<ul>${o.bibliotecas.map((b) => `<li><code>${h(b.pacote || b.nome)}</code>${b.versao ? ` <small>${h(b.versao)}${b.licenca ? `, ${h(b.licenca)}` : ''}</small>` : ''}${b.para ? ` <span class="m">${h(b.para)}</span>` : ''}${b.estado === 'falta' ? ' <b class="av1">não a encontrei</b>' : ''}</li>`).join('')}</ul>${o.bibliotecas.length > 10 ? '</details>' : ''}` : ''], ['Como se escreve', pts(o.regras)]])}</dl><div class="fila junta">${o.id === t.escolhida ? '' : bt('Escolher esta', () => janela(`Escolher ${o.nome}`, [{ id: 'porque', nome: 'Porquê esta?', padrao: '', valor: o.recomendada ? t.porque : '', ajuda: 'Fica escrito. Daqui a um ano, é o que diz se ainda vale.' }], (v) => mudarCod('codigo_tecnologia', { id: o.id, escolher: true, porque: v.porque }), { botao: 'Escolher', texto: c.pecas.length ? 'As classes já planeadas foram pensadas para a outra. Vai ter de as rever.' : '' }), 'p')}${bt('Mudar', () => editarTec(o))}${o.id === t.escolhida ? '' : bt('Apagar', () => mudarCod('codigo_tecnologia', { id: o.id, apagar: true }))}</div>`, o.id === t.escolhida ? 'cg-sim' : '')).join('')}</div>`;
  },
  repositorios(c) {
    const r = S.d.projecto?.repository;
    return cartao(`<h3>Onde fica o código deste projecto</h3>${r?.name ? `<p><a href="${h(r.url)}" target="_blank" rel="noopener">${h(r.fullName || `${r.owner}/${r.name}`)}</a></p>` : `<p>Ainda não há repositório. Crie um vazio, ou ligue um que já exista. Se não fizer nada, cria-se sozinho quando mandar escrever o primeiro pedido.</p><div class="fila">${bt('Criar um repositório', criarRepoCod, 'p')}${bt('Ligar um que já existe', ligarRepo, 's')}</div>`}
<label class="cg-visto"><input type="checkbox" id="cg-tem" ${c.temCodigo ? 'checked' : ''} /> <span><b>Já lá está código a correr.</b> O primeiro pedido deixa de ser «começar o projecto».</span></label>`)
      + cartao(`<h3>Outros repositórios que ajudam</h3><p>A IA recebe uma cópia só de leitura de cada um, enquanto escreve. Junte só repositórios em que confia.</p>${c.repos.map((x) => `<div class="cg-l aberta"><p><b><a href="${h(x.endereco)}" target="_blank" rel="noopener">${h(x.nome)}</a></b> <small class="cg-tipo c3">${h(PK.nomeDe(PK.USOS, x.uso))}</small></p><p class="m">${h(PK.USOS.find(([k]) => k === x.uso)[2])}</p><dl>${dds([['O quê', h(x.oque)], ['Licença', h(x.licenca) || (x.privado ? 'É vosso' : 'Não se sabe')]])}</dl><div class="fila junta">${bt('Mudar', () => editarRepo(x), 's')}${bt('Tirar', () => mudarCod('codigo_apagar', { qual: 'repos', ids: [x.id] }))}</div></div>`).join('')}<div class="fila">${bt('Escolher da conta', () => escolherRepo('Que repositório ajuda?', async (nome) => { S.ecra = null; await ir({ pag: 'Código' }); editarRepo(null, { endereco: `https://github.com/${nome}`, privado: true }); }), 's')}${bt('Escrever o endereço', () => editarRepo(null), 's')}</div>`);
  },
  pecas(c) {
    if (!c.pecas.length) return '';
    const q = PCOD.acha.trim().toLowerCase();
    const procura = `<input id="cg-acha" class="i" type="search" placeholder="Procurar uma classe, uma função ou um ficheiro" aria-label="Procurar no código planeado" value="${h(PCOD.acha)}" />`;
    const m = c.modulos.find((x) => x.id === PCOD.filtro);
    if (q) { const achei = c.pecas.filter((p) => `${p.codigo} ${p.nome} ${p.ficheiro} ${p.faz} ${p.metodos.map((x) => x.assinatura).join(' ')}`.toLowerCase().includes(q)); return cartao(`${procura}<p class="m">${achei.length ? conta(achei.length, 'peça', 'peças') : 'Nada com essas palavras.'}</p>${achei.slice(0, 60).map((p) => linhaCod(c, 'pecas', p)).join('')}`); }
    // Muitas peças não se lêem num desenho só: escolhe-se primeiro o módulo.
    if (!m && c.pecas.length > 36) return cartao(`${procura}<h3>De que módulo?</h3><p class="m">São ${c.pecas.length} peças. Escolha um módulo, no desenho ou na lista.</p>${svgCod(c.modulos, c.modulos.flatMap((x) => x.usa.map((y) => ({ de: x.id, para: y }))), PK.TIPOS_MODULO, 'Os módulos. Toque num para ver as suas peças', 'data-cgm')}<div class="cg-mods">${[...PK.porOrdem(c.modulos), { id: '', codigo: '', nome: 'Sem módulo' }].map((x) => [x, c.pecas.filter((p) => p.modulo === x.id).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).map(([x, n]) => (x.id ? `<button type="button" class="cod-ia" data-cgm="${h(x.id)}">${h(x.codigo)} ${h(x.nome)} <small>${n}</small></button>` : '')).join('')}</div>${grupoCod('Sem módulo', c.pecas.filter((p) => !p.modulo), c, 'pecas')}`, 'em-foco');
    const dela = c.pecas.filter((p) => !m || p.modulo === m.id);
    // À volta do módulo: quem o usa e de quem precisa. Com muita gente, só os que falam com a peça escolhida.
    const viz = m ? c.pecas.filter((p) => p.modulo !== m.id && p.tipo !== 'teste' && dela.some((y) => PK.precisa(y).includes(p.id) || PK.precisa(p).includes(y.id))) : [];
    const eu = PCOD.sel && c.pecas.find((p) => p.id === PCOD.sel);
    const l = m ? [...dela.filter((p) => dela.length < 40 || p.tipo !== 'teste'), ...(dela.length + viz.length <= 44 ? viz : eu ? viz.filter((p) => PK.precisa(p).includes(eu.id) || PK.precisa(eu).includes(p.id)) : [])] : dela;
    const calados = m && dela.length + viz.length > 44 && !eu ? viz.length : 0;
    const setas = l.flatMap((p) => [...p.usa.map((x) => ({ de: p.id, para: x })), ...(p.cumpre ? [{ de: p.id, para: p.cumpre, cumpre: true }] : [])]);
    return cartao(`${c.pecas.length > 12 ? procura : ''}<div class="fila entre"><h3>Quem usa quem</h3><label class="quem-ia"><span class="so-leitor">Que módulo mostrar</span><select id="cg-filtro">${[['', 'Todos os módulos'], ...c.modulos.map((x) => [x.id, `${x.codigo} ${x.nome}`])].map(([k, n]) => `<option value="${h(k)}" ${k === PCOD.filtro ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></label></div>${svgCod(l, setas, PK.TIPOS_PECA, 'As peças de código, e quem usa quem')}<p class="m">A tracejado, as interfaces: dizem o que se promete, e quem está fora cumpre-as.${calados ? ` Fora deste módulo há ${calados} peças que falam com ele: toque numa peça para ver as suas.` : ''}</p>`, 'em-foco')
      + cartao([...PK.porOrdem(c.modulos).filter((x) => !m || x.id === m.id).map((x) => grupoCod(`${x.codigo} ${x.nome}`, c.pecas.filter((p) => p.modulo === x.id), c, 'pecas', x.naoFaz && `Não faz: ${x.naoFaz}`)), m ? '' : grupoCod('Sem módulo', c.pecas.filter((p) => !p.modulo), c, 'pecas')].join(''));
  },
  pedidos(c) {
    const l = lista(PCOD.dados?.pedidos);
    if (!PCOD.dados) return '<p class="espera">A contar…</p>';
    if (!l.length) return cartao(`<p><b>Não há nada para escrever.</b> ${semClassesCod(c)}</p><p class="m">Escreva em cima o que quer. Para mudar uma coisa que já existe, abra-a primeiro em qualquer passo: o pedido fica a ser sobre ela.</p><div class="fila">${bt('Ir aos ecrãs', () => irPasso('ecras'), 's')}${bt('Ir às classes e interfaces', () => irPasso('pecas'), 's')}</div>`);
    const porIr = l.filter((t) => !t.tarefa);
    if (!PCOD.vao) PCOD.vao = new Set(porIr.slice(0, 1).map((t) => t.chave));
    const vao = porIr.filter((t) => PCOD.vao.has(t.chave));
    // Escolher um traz os que escrevem aquilo de que ele precisa; tirar um tira os que precisavam dele.
    const marcar1 = (t) => { if (PCOD.vao.has(t.chave)) { PCOD.vao.delete(t.chave); for (const y of porIr) if (PCOD.vao.has(y.chave) && PK.antesDe(c, l, y).includes(t)) PCOD.vao.delete(y.chave); } else for (const y of [...PK.antesDe(c, l, t).filter((z) => !z.tarefa), t]) PCOD.vao.add(y.chave); desenhar(); };
    const um = (t) => { const est = t.tarefa && lista(S.d.tarefas).find((x) => x.id === t.tarefa); const aberta = PCOD.abre === t.chave; return `<div class="cg-l ${aberta ? 'aberta' : ''}"><div class="cg-pedido">${t.tarefa ? `<span class="cg-feito">${icone('certo')}</span>` : `<button type="button" class="tick-ia" role="switch" aria-checked="${PCOD.vao.has(t.chave)}" aria-label="Mandar ${h(t.codigo)}" ${faz(() => marcar1(t))}>${icone('certo')}</button>`}<div><p><b class="cod">${h(t.codigo)}</b> <b>${h(t.titulo)}</b></p><p class="m">${t.pecas.length ? h(t.pecas.map((x) => c.pecas.find((p) => p.id === x)?.nome).join(', ')) : 'Só o que faz a aplicação abrir.'}</p></div><span class="fila junta">${est ? `<small>${h(estadoTarefa1(est))}</small>${bt('Abrir', () => ir({ pag: 'Trabalho', tarefa: t.tarefa }))}` : ''}${bt(aberta ? 'Fechar' : 'Ler', () => { PCOD.abre = aberta ? '' : t.chave; desenhar(); })}</span></div>${aberta ? `<div class="cg-texto">${textoCod(t.texto)}<h4>Pronto quando</h4>${pts(t.pronto)}</div>` : ''}</div>`; };
    return cartao(`<div class="fila entre"><p>${conta(l.length, 'pedido', 'pedidos')}, por ordem. Cada um diz o que escrever, o que não escrever, e de que faz parte.</p><label class="quem-ia"><span class="so-leitor">Por que ordem</span><select id="cg-ordem">${[['ecra', 'Um ecrã de cada vez'], ['modulo', 'Um módulo de cada vez']].map(([k, n]) => `<option value="${k}" ${k === c.ordem ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>${l.map(um).join('')}
${porIr.length ? `<div class="fila">${bt(vao.length ? `Pôr ${conta(vao.length, 'pedido', 'pedidos')} em Trabalho` : 'Escolha os pedidos', () => enviarCod(vao), 'p', vao.length ? '' : 'disabled')}${vao.length < porIr.length ? bt('Escolher todos', () => { PCOD.vao = new Set(porIr.map((t) => t.chave)); desenhar(); }) : ''}</div><p class="m">Em Trabalho manda-se começar. Um espera pelo outro, e nada entra no projecto sem o seu sim.</p>` : '<p><b>Estão todos em Trabalho.</b></p>'}`);
  },
};
/** Os títulos e as listas do pedido, para se ler. O que se envia é o texto, tal e qual. */
const textoCod = (t) => t.split('\n').map((l) => (l.startsWith('## ') ? `<h4>${h(l.slice(3))}</h4>` : l.trim() ? `<p class="${/^ {2}/.test(l) ? 'dentro1' : ''}">${h(l.trim().replace(/^[-·•]\s+/, ''))}</p>` : '')).join('');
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
  // Mudar o que já existe não espera por o plano inteiro estar certo.
  if (!por.length || vao.every((t) => t.alvo || t.pecas.every((x) => PK.existe(c.pecas.find((p) => p.id === x))))) return vai();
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
  setTimeout(sincCod, 0);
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
  const porMandar = lista(PCOD.dados?.pedidos).filter((t) => !t.tarefa).length;
  return `<nav class="cg-passos" aria-label="Do sistema ao código">${PK.PASSOS.filter((x) => x.id !== 'pedidos').map((x, k) => { const e = PK.estado(c, x.id); return `<button type="button" ${x.id === p.id ? 'aria-current="step"' : ''} class="${e === 'certo' ? 'certo' : e === 'por ver' ? 'ver' : ''}" ${faz(() => irPasso(x.id))}><i>${e === 'certo' ? icone('certo') : k + 1}</i><span>${x.nome}</span></button>`; }).join('')}<button type="button" class="cg-ir" ${p.id === 'pedidos' ? 'aria-current="page"' : ''} ${faz(() => irPasso('pedidos'))}><span>Pedidos</span>${porMandar ? `<small>${porMandar}</small>` : ''}</button></nav>
${barraSinc(c)}
${barraExistente(c)}
${avisoMudados(c)}
<div class="cg-cab"><div><h2>${h(p.nome)}</h2><p>${h(p.pergunta)}</p></div>${NOVO_COD[p.id] ? bt(NOVO_COD[p.id][0], NOVO_COD[p.id][1], 's') : ''}</div>
${mudou.length && ha ? `<div class="alerta calma"><p><b>${mudou.map(nomeP).join(' e ')} ${mudou.length > 1 || /s$/.test(nomeP(mudou[0])) ? 'mudaram' : 'mudou'} depois disto.</b> Veja se ainda está certo${METODO_COD[p.id] ? ', ou peça à IA o que falta' : ''}.</p></div>` : ''}
${pedirCod(p.id, ha)}
${p.id === 'pedidos' && !c.pecas.length && !lista(PCOD.dados?.pedidos).length ? cartao(`<p>Os pedidos saem das classes e interfaces. Ainda não há nenhuma.</p>${bt('Ir às classes e interfaces', () => irPasso('pecas'), 'p')}`) : ''}
${mal.length && p.id !== 'pedidos' ? cartao(`<details ${c.lido ? '' : 'open'}><summary><b>A acertar</b> <span class="m">${mal.length}</span></summary><div class="cg-linhas cg-mal">${mal.map((x) => `<p>${h(x)}</p>`).join('')}</div>${sairamCod(c, p.id).length ? `<div class="fila">${bt(`Apagar os que saíram (${sairamCod(c, p.id).length})`, () => mudarCod('codigo_apagar', { qual: QUAL_COD[p.id], ids: sairamCod(c, p.id).map((x) => x.id) }), 's')}</div>` : ''}${['ecras', 'estrutura'].includes(p.id) && PK.propostos(c, QUAL_COD[p.id]).length ? `<div class="fila">${bt(`Tirar o que a IA propôs (${PK.propostos(c, QUAL_COD[p.id]).length})`, () => mudarCod('codigo_apagar', { qual: QUAL_COD[p.id], ids: PK.propostos(c, QUAL_COD[p.id]).map((x) => x.id) }), 's')}</div>` : ''}${['ecras', 'estrutura'].includes(p.id) && porLigarCod(c) ? `<div class="fila">${bt(`Ligar o que o projecto pede (${porLigarCod(c)})`, ligarTudoCod, 's')}</div>` : ''}</details>`) : ''}
${duvidas.length ? cartao(`<h3>Só uma pessoa sabe</h3>${duvidas.map((q) => `<div class="fila entre cg-duvida"><p>${h(q)}</p>${bt('Guardar para perguntar', async () => { await api(`${P()}/questions`, { method: 'POST', body: { question: q, context: `Código, ${p.nome}`, status: 'open' } }); esquecer('projecto'); avisar('Está em Canvas, Perguntas.'); await carregar(); })}</div>`).join('')}`) : ''}
${PASSO_VE[p.id](c)}
${(ha || p.id === 'repositorios') && p.id !== 'pedidos' ? `<div class="fila cg-fim">${est === 'certo' ? `<p class="ok"><b>Disse que está certo.</b></p>${bt('Afinal não', () => mudarCod('codigo_certo', { passo: p.id, sim: false }, true))}` : bt(seguinte.id === 'pedidos' ? 'Está certo, ver os pedidos' : `Está certo, seguir para ${seguinte.nome}`, async () => { await mudarCod('codigo_certo', { passo: p.id }, true); await irPasso(seguinte.id); window.scrollTo(0, 0); }, 'p')}${est === 'certo' ? bt(`Ir para ${seguinte.nome}`, () => irPasso(seguinte.id), 'p') : ''}</div>` : ''}`;
}
