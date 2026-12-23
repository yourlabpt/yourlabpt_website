/**
 * Nova plataforma, a mesa de desenho: blocos que se juntam, ligam e arrastam, em níveis.
 * O engenheiro desenha primeiro; a comparação com o código vem depois e diz onde leu.
 */
/* eslint-disable no-unused-vars, no-undef */
const LARGURA = 140;
const ALTURA = 66;
const DE_FORA = ['pessoa', 'externo', 'sistema'];
const NOMES_TIPO = { aplicacao: 'Aplicação', gestao: 'Gestão do negócio', base: 'Base comum', pessoa: 'Pessoa', externo: 'Serviço externo', peca: 'Peça', sistema: 'O sistema inteiro' };

const bloco = (id) => N().blocos.find((b) => b.id === id);
/** O bloco em que se está: o do subprojecto, ou aquele em que se entrou. */
const paiAgora = () => S.pai || (S.sub ? N().blocos.find((b) => b.sub === S.sub)?.id || '' : '');
function blocosAgora() {
  const pai = paiAgora();
  if (S.sub && !pai) return [];
  const l = N().blocos.filter((b) => b.pai === pai);
  return pai ? l : l.filter((b) => (S.lente === 'volta' ? DE_FORA.includes(b.tipo) : !DE_FORA.includes(b.tipo)));
}

/** Por quem se está a ver: só muda o desenho das aplicações. */
const olhar = () => (!paiAgora() && !S.sub && S.lente === 'apps' ? N().pessoas.find((p) => p.id === S.pessoa) : null);
/** De borda a borda. Na mesma linha e com blocos pelo meio, dá a volta por baixo. */
function traco(a, b) {
  const ax = a.x + LARGURA / 2; const ay = a.y + ALTURA / 2; const bx = b.x + LARGURA / 2; const by = b.y + ALTURA / 2;
  const dx = bx - ax; const dy = by - ay;
  if (!dx && !dy) return '';
  if (Math.abs(dy) < 40 && Math.abs(dx) > 200) {
    const s = dx > 0 ? 1 : -1;
    const x2 = bx - s * 30;
    return `<path d="M${ax + s * 30} ${a.y + ALTURA + 1}Q${(ax + bx) / 2} ${Math.max(a.y, b.y) + ALTURA + 58} ${x2 - s * 4} ${b.y + ALTURA + 9}" fill="none"/><path d="M${x2} ${b.y + ALTURA + 2}l${-s * 11} 5l${s * 7} 7z" stroke="none"/>`;
  }
  const k = Math.min(dx ? (LARGURA / 2 + 2) / Math.abs(dx) : 9, dy ? (ALTURA / 2 + 2) / Math.abs(dy) : 9);
  const t = Math.hypot(dx, dy); const ux = dx / t; const uy = dy / t;
  const x2 = bx - dx * k; const y2 = by - dy * k;
  const n = (v) => v.toFixed(1);
  return `<path d="M${n(ax + dx * k)} ${n(ay + dy * k)}L${n(x2 - ux * 8)} ${n(y2 - uy * 8)}" fill="none"/><path d="M${n(x2)} ${n(y2)}L${n(x2 - ux * 10 - uy * 5)} ${n(y2 - uy * 10 + ux * 5)}L${n(x2 - ux * 10 + uy * 5)} ${n(y2 - uy * 10 - ux * 5)}z" stroke="none"/>`;
}

function setas(blocos) {
  const ids = new Map(blocos.map((b) => [b.id, b]));
  const l = N().ligacoes.filter((x) => ids.has(x.de) && ids.has(x.para));
  const dele = (x) => x.de === S.sel || x.para === S.sel;
  const g = (ls, c, w) => `<g stroke="${c}" fill="${c}" stroke-width="${w}">${ls.map((x) => traco(ids.get(x.de), ids.get(x.para))).join('')}</g>`;
  if (olhar()) return '';
  return (S.todas ? g(l.filter((x) => !dele(x)), '#b4b4bb', 1.5) : '') + g(l.filter(dele), '#7a5b0c', 2.5);
}

/** O que fazer agora, pela ordem em que se pensa. */
function dica(blocos) {
  const ids = new Set(blocos.map((b) => b.id));
  const l = N().ligacoes.filter((x) => ids.has(x.de) && ids.has(x.para));
  if (S.ligar) return `Escolha o bloco de que «${bloco(S.ligar)?.nome}» precisa para trabalhar.`;
  if (olhar()) return olhar().frase || 'Diga onde esta pessoa entra, em «Mudar acessos».';
  if (!blocos.length) return S.lente === 'volta' && !paiAgora() ? 'Quem usa isto, e de que serviços depende? Junte uma pessoa e um serviço.' : 'Que partes existem? Junte dois ou três blocos. Pode ficar torto.';
  if (criticasAqui().length) return 'Responda à pergunta da IA, em baixo. Os blocos de que fala estão marcados.';
  const sem = blocos.find((b) => !b.frase);
  if (sem) return `Diga numa frase o que faz «${sem.nome}». Se precisar de um «e», talvez sejam dois blocos.`;
  if (blocos.length > 1 && !l.length) return 'Ligue os blocos: quem precisa de quem?';
  const so = blocos.length > 1 && blocos.find((b) => !l.some((x) => x.de === b.id || x.para === b.id));
  if (so) return `«${so.nome}» está sozinho. Falta uma ligação, ou não faz parte?`;
  const c = l.map((x) => [x.de, x.para]).find(([a, b]) => l.some((y) => y.de === b && y.para === a) && !lista(N().criticas).some((k) => k.estado === 'certo' && k.tipo === 'circulo' && k.blocos.includes(a) && k.blocos.includes(b)));
  if (c) return `«${bloco(c[0]).nome}» e «${bloco(c[1]).nome}» precisam um do outro. Mudar um pode partir o outro: o que é que os dois partilham?`;
  if (blocos.every((b) => !b.ficheiros.length) && S.lente !== 'volta') return 'O desenho está de pé. Se já há código, diga em que pasta está cada bloco, para o comparar.';
  if (!N().pareceres?.[paiAgora() || 'topo'] && blocos.length > 1 && S.lente !== 'volta') return 'O desenho está de pé. Peça uma crítica: a IA faz perguntas, e a resposta é sua.';
  return S.lente === 'volta' && !paiAgora() ? 'O desenho está de pé. Passe às aplicações.' : 'O desenho está de pé. Compare-o com o código, ou desça a um bloco.';
}

let arrasto = null;
/** Mover sem voltar a desenhar a página toda: só o bloco e as setas. */
function ligarMesa() {
  const mesa = document.querySelector('.mesa>div');
  if (!mesa) return;
  mesa.addEventListener('pointerdown', (ev) => {
    const el = ev.target.closest('.no');
    if (!el || S.d.nova?.cliente) return;
    const b = bloco(el.dataset.id);
    arrasto = { b, el, cx: ev.clientX, cy: ev.clientY, x: b.x, y: b.y, mexeu: false };
    el.setPointerCapture(ev.pointerId);
  });
  mesa.addEventListener('pointermove', (ev) => {
    if (!arrasto) return;
    const dx = ev.clientX - arrasto.cx; const dy = ev.clientY - arrasto.cy;
    if (!arrasto.mexeu && Math.hypot(dx, dy) < 5) return;
    arrasto.mexeu = true;
    arrasto.b.x = Math.max(0, Math.round(arrasto.x + dx));
    arrasto.b.y = Math.max(0, Math.round(arrasto.y + dy));
    arrasto.el.style.left = `${arrasto.b.x}px`;
    arrasto.el.style.top = `${arrasto.b.y}px`;
    mesa.querySelector('svg').innerHTML = setas(blocosAgora());
  });
  const largar = () => {
    const a = arrasto;
    arrasto = null;
    if (a?.mexeu) correr(() => mudar('bloco_editar', { id: a.b.id, x: a.b.x, y: a.b.y }));
    else if (a) correr(() => escolher(a.b.id));
  };
  mesa.addEventListener('pointerup', largar);
  mesa.addEventListener('pointercancel', () => { arrasto = null; desenhar(); });
  // Com o teclado não há pointerup: Enter e espaço escolhem o bloco.
  mesa.addEventListener('keydown', (ev) => { const el = ev.target.closest('.no'); if (el && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); correr(() => escolher(el.dataset.id)); } });
}
async function escolher(id) {
  if (S.ligar && S.ligar !== id) {
    const de = S.ligar;
    S.ligar = '';
    S.sel = de;
    return mudar('ligacao_trocar', { de, para: id });
  }
  S.ligar = '';
  S.sel = id;
  return desenhar();
}

const irNivel = (lente) => () => ir({ pag: 'Desenho', sub: '', lente, pai: '', sel: '', ligar: '', comp: null, vista: 'guiado' });
function entrar(b) {
  if (!b.frase) throw new Error('Diga primeiro, numa frase, o que faz este bloco. Só depois se desce.');
  const s = N().subs.find((x) => x.id === b.sub);
  if (s && !b.pai) ir({ sub: s.id, pai: '', sel: '', ligar: '', comp: null });
  else ir({ pai: b.id, sel: '', ligar: '', comp: null });
}

const editarBloco = (b) => janela(b.nome, [
  { id: 'nome', nome: 'Nome', valor: b.nome, obrigatorio: true },
  { id: 'frase', nome: 'O que faz, numa frase', valor: b.frase },
  ...(b.pai ? [] : [{ id: 'tipo', nome: 'O que é', tipo: 'escolha', valor: b.tipo, opcoes: Object.entries(NOMES_TIPO).filter(([k]) => k !== 'peca') }]),
  ...(DE_FORA.includes(b.tipo) ? [] : [{ id: 'ficheiros', nome: 'Onde está o código', tipo: 'texto', linhas: 3, valor: b.ficheiros.join('\n'), ajuda: 'Uma pasta ou um ficheiro por linha. Exemplo: src/agenda' }]),
], (v) => mudar('bloco_editar', { id: b.id, ...v, ...(v.ficheiros !== undefined ? { ficheiros: v.ficheiros.split('\n') } : {}) }));

/** Entra logo na mesa. O nome e a frase escrevem-se por baixo, com o bloco à vista. */
const novoBloco = async () => {
  const pai = paiAgora();
  if (S.sub && !pai) throw new Error('Este subprojecto ainda não tem bloco no desenho.');
  const fora = !pai && S.lente === 'volta';
  const r = await mudar('bloco_criar', { nome: 'Novo bloco', pai, tipo: pai ? 'peca' : fora ? 'externo' : 'aplicacao' });
  S.sel = r.id;
  desenhar();
  const el = document.querySelector('[data-m=bnome]');
  el?.focus();
  el?.select();
};
const comecarDoZero = () => { const l = blocosAgora().filter((b) => !b.sub); if (!l.length) throw new Error('Não há blocos para tirar. Os subprojectos apagam-se em Hoje.'); confirmar('Começar este desenho do zero?', `${conta(l.length, 'bloco vai', 'blocos vão')} para o lixo, e podem voltar durante 30 dias.${blocosAgora().some((b) => b.sub) ? ' Os subprojectos ficam.' : ''}`, async () => { S.sel = ''; for (const b of l) await mudar('bloco_apagar', { id: b.id }, { calado: true }); }, 'Começar do zero'); };
const reporDesenho = () => { const d = N().desenhos.find((x) => x.pai === paiAgora()); if (!d) throw new Error('Ainda não guardou nenhuma versão deste desenho. Guarde-a em Tudo, Versões.'); confirmar(`Voltar à versão ${d.v}?`, 'O que juntou depois vai para o lixo.', () => mudar('desenho_repor', { pai: d.pai, v: d.v }), 'Repor'); };
const guardarDesenho = () => janela('Guardar esta versão do desenho', [{ id: 'motivo', nome: 'Porque mudou?', obrigatorio: true }], (v) => mudar('desenho_guardar', { pai: paiAgora(), motivo: v.motivo }));
const guardarVista = (quem = olhar()) => janela('Guardar esta vista', [{ id: 'nome', nome: 'Nome', obrigatorio: true, valor: quem ? `O que vê ${quem.nome}` : '' }], (v) => mudar('vista_criar', { nome: v.nome, pai: paiAgora(), pessoa: quem?.id || '' }), { texto: 'Fica na lista de vistas. Usa os mesmos blocos: mudar um nome muda-o em todas.' });
const novaLigacao = () => { const l = N().blocos.filter((b) => b.pai === paiAgora()).map((b) => [b.id, b.nome]); if (l.length < 2) throw new Error('Desenhe primeiro dois blocos.'); janela('Nova ligação', [{ id: 'de', nome: 'Quem precisa', tipo: 'escolha', opcoes: l }, { id: 'para', nome: 'De quem', tipo: 'escolha', opcoes: l, valor: l[1][0] }, { id: 'frase', nome: 'Para quê?', obrigatorio: true, ajuda: 'Exemplo: ver que horas estão livres' }], (v) => { if (N().ligacoes.some((x) => x.de === v.de && x.para === v.para)) throw new Error('Essa ligação já existe.'); return mudar('ligacao_trocar', v); }, { botao: 'Ligar' }); };
const irComparar = (b = null) => async () => { if (b) entrar(b); await ir({ vista: 'guiado' }); await comparar(); };

const TIPO_CRITICA = { mistura: 'Duas coisas num bloco?', circulo: 'Um círculo', direccao: 'Quem depende de quem', falta: 'Falta alguma coisa?', sozinho: 'Um bloco sozinho', nome: 'O nome diz o que faz?' };
const criticasAqui = (estadoC = 'aberta') => lista(N().criticas).filter((c) => c.pai === paiAgora() && (estadoC === 'aberta') === (c.estado === 'aberta'));
/** O engenheiro já desenhou: agora a IA pergunta. Não desenha nem dá a resposta. */
async function criticar() {
  avisar('A IA está a ler o seu desenho…');
  const r = await api(`${Q()}/nova/criticar`, { method: 'POST', body: { pai: paiAgora() } });
  S.d.nova = r.nova;
  esquecer('historico', 'tarefas', 'medidas');
  avisar(r.aviso);
  await carregar();
  document.querySelector('.parecer')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
/** Uma pergunta de cada vez, com os blocos de que fala acesos na mesa. */
function parecer() {
  const p = N().pareceres?.[paiAgora() || 'topo'];
  if (!p) return '';
  const abertas = criticasAqui();
  const dadas = criticasAqui('respondida');
  const mudou = N().impressoes?.[paiAgora() || 'topo'] !== p.desenho;
  const c = abertas[0];
  const historia = dadas.length ? `<details><summary>${conta(dadas.length, 'pergunta já respondida', 'perguntas já respondidas')}</summary>${dadas.map((x) => `<p class="m"><b>${h(x.pergunta)}</b> ${x.estado === 'mudei' ? 'Mudou o desenho' : 'Está certo assim'}${x.resposta ? `: ${h(x.resposta)}` : '.'}</p>`).join('')}</details>` : '';
  if (!c) return cartao(`<h3>${mudou ? 'O desenho mudou desde a última crítica' : 'Sem perguntas por responder'}</h3>${p.forte ? `<p>O que está bem: ${h(p.forte)}</p>` : ''}${mudou ? bt('Pedir outra crítica', criticar, 's') : ''}${historia}`, `parecer ${mudou ? '' : 'verde'}`);
  const nomes = c.blocos.map((id) => bloco(id)).filter(Boolean);
  return cartao(`<p class="m">A IA pergunta, ${abertas.length === 1 ? 'só falta esta' : `faltam ${abertas.length}`}. ${h(TIPO_CRITICA[c.tipo] || '')}</p><h2>${h(c.pergunta)}</h2><p>Porque pergunta: ${h(c.porque)}</p>
<div class="fila">${nomes.map((b) => bt(`Ver ${b.nome}`, () => { S.sel = b.id; desenhar(); document.querySelector('.mesa')?.scrollIntoView({ block: 'center' }); })).join('')}</div>
<div class="fila">${bt('Já mudei o desenho', () => janela('O que mudou?', [{ id: 'resposta', nome: 'Numa frase', ajuda: 'Pode deixar em branco.' }], (v) => mudar('critica_responder', { id: c.id, estado: 'mudei', resposta: v.resposta })), 'p')}${bt('Está certo assim, porque…', () => janela(c.pergunta, [{ id: 'resposta', nome: 'Porque está certo assim?', tipo: 'texto', obrigatorio: true, ajuda: 'Fica escrito. A IA não volta a perguntar o mesmo.' }], (v) => mudar('critica_responder', { id: c.id, estado: 'certo', resposta: v.resposta })), 's')}</div>${historia}`, 'ouro parecer');
}

async function comparar() {
  avisar('A ler o código…');
  S.comp = { pai: paiAgora(), ...(await api(`${Q()}/nova/comparar?pai=${encodeURIComponent(paiAgora())}`)) };
  avisar(`Li ${S.comp.ficheirosLidos} ficheiros.`);
  desenhar();
}

const onde = (o) => lista(o).map((x) => `${x.ficheiro}${x.linha ? `, linha ${x.linha}` : ''}`).join('\n');
function diferencas() {
  const c = S.comp;
  if (!c || c.pai !== paiAgora()) return '';
  const nome = (id) => bloco(id)?.nome || '?';
  const resolvida = (l) => N().ligacoes.some((x) => x.de === l.de && x.para === l.para);
  const faltam = c.faltam.filter((l) => !resolvida(l) && !l.fechada);
  const sobram = c.sobram.filter((l) => resolvida(l) && !l.fechada);
  const tarefa = (l, titulo, texto) => async () => {
    await criarTarefa({ titulo, texto });
    l.fechada = true;
    avisar('Tarefa criada em Trabalho.');
    desenhar();
  };
  const nota = [
    `${c.certas} ${c.certas === 1 ? 'ligação do desenho está' : 'ligações do desenho estão'} no código.`,
    c.incompleta ? `Só li ${c.ficheirosLidos} de ${c.total} ficheiros.` : '',
    c.semFicheiros.length ? `Não comparei ${c.semFicheiros.map(nome).join(', ')}: falta dizer onde está o código.` : '',
    c.semCodigo.length ? `Não encontrei ${c.semCodigo.join(', ')}.` : '',
    'Só vejo o que um ficheiro importa de outro. Serviços passados por um objecto comum não aparecem aqui.',
  ].filter(Boolean).join(' ');
  const aMais = (l) => cartao(`<h3>${h(nome(l.de))} usa ${h(nome(l.para))}, e o desenho não o diz</h3>${l.circulo ? `<p>É um círculo: ${h(nome(l.para))} também precisa de ${h(nome(l.de))}${directo(l) ? '' : ', por outros blocos'}. Mudar um pode partir o outro.</p>` : ''}<p class="m">No código: ${h(onde(l.onde).split('\n').slice(0, 2).join('; '))}${l.vezes > 2 ? `, e mais ${l.vezes - 2}` : ''}</p><div class="fila junta">${bt('Mudar o código', tarefa(l, `Tirar a dependência de ${nome(l.de)} para ${nome(l.para)}`, `O desenho diz que «${nome(l.de)}» não precisa de «${nome(l.para)}», mas o código usa-o:\n\n${onde(l.onde)}\n\nPronto quando: a comparação já não mostra esta ligação, e os testes passam.`), 's')}${bt('Juntar ao meu desenho', () => mudar('ligacao_trocar', { de: l.de, para: l.para }), 's')}</div>`);
  const aMenos = (l) => cartao(`<h3>O desenho diz que ${h(nome(l.de))} precisa de ${h(nome(l.para))}, e não o encontrei no código</h3><div class="fila">${bt('Tirar do desenho', () => mudar('ligacao_trocar', { de: l.de, para: l.para }), 's')}${bt('Falta no código', tarefa(l, `Ligar ${nome(l.de)} a ${nome(l.para)}`, `O desenho prevê que «${nome(l.de)}» use «${nome(l.para)}», e isso ainda não existe no código.`), 's')}${bt('Está certo assim', () => { l.fechada = true; desenhar(); }, 's')}</div>`);
  // Um círculo pesa mais do que uma ligação que só falta escrever. Ninguém revê cem de uma vez.
  const directo = (l) => [...c.faltam, ...N().ligacoes].some((x) => x.de === l.para && x.para === l.de);
  const peso = (l) => (directo(l) ? 0 : l.circulo ? 1 : 2);
  const todas = [...faltam.sort((a, b) => peso(a) - peso(b)), ...sobram];
  const mostra = c.mostra || 3;
  return cartao(`<h3>${faltam.length + sobram.length ? `${faltam.length + sobram.length} diferenças. Quem tem razão?` : 'O desenho e o código dizem o mesmo'}</h3><p class="m">${h(nota)}</p>`)
    + todas.slice(0, mostra).map((l) => (l.onde ? aMais(l) : aMenos(l))).join('')
    + (todas.length > mostra ? cartao(`<p>Mostrei as ${mostra} que mais pesam. Resolva estas primeiro.</p>${bt(`Ver mais ${Math.min(10, todas.length - mostra)}`, () => { c.mostra = mostra + 10; desenhar(); }, 's')}`) : '');
}

/** As mesmas aplicações, pelas pastas onde está o seu código. */
function ondeCorre() {
  const cabeca = '<h2>Onde corre cada aplicação</h2><p>O que há de cada aplicação em cada parte do código?</p>';
  const apps = N().blocos.filter((b) => !b.pai && b.ficheiros.length && !DE_FORA.includes(b.tipo));
  if (!apps.length) return cartao(`${cabeca}<p class="m">Aparece quando cada aplicação disser em que pastas está o seu código. Diga-o no bloco, em «Mais sobre este bloco».</p>${bt('Ir às aplicações', irNivel('apps'), 'p')}`);
  // Quando está tudo na mesma pasta, a linha útil é a de baixo.
  const n = new Set(apps.flatMap((b) => b.ficheiros.map((f) => f.split('/')[0]))).size > 1 ? 1 : 2;
  const chave = (f) => f.split('/').slice(0, n).join('/');
  const pastas = [...new Set(apps.flatMap((b) => b.ficheiros.map(chave)))].sort();
  return cartao(`${cabeca}<div class="tabela"><table><thead><tr><th scope="col">Onde</th>${apps.map((b) => `<th scope="col">${h(b.nome)}</th>`).join('')}</tr></thead><tbody>${pastas.map((p) => `<tr><th scope="row">${h(p)}</th>${apps.map((b) => `<td>${b.ficheiros.filter((f) => chave(f) === p).map((f) => h(f.split('/').slice(n).join('/') || 'tudo')).join('<br>') || 'nada'}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p>A mesma aplicação aparece em vários sítios. Por isso há duas vistas: uma diz o que ela faz, a outra diz onde está.</p>`);
}

function mesa() {
  const pai = paiAgora();
  const blocos = blocosAgora();
  if (!blocos.some((b) => b.id === S.sel)) S.sel = (blocos.find((b) => b.tipo === 'sistema') || blocos[0])?.id || '';
  const topo = !pai && !S.sub;
  const quem = olhar();
  const passos = [];
  for (let b = bloco(pai); b; b = bloco(b.pai)) passos.unshift(b);
  const nivel = `<nav class="abas" aria-label="Nível">${[['volta', 'À volta'], ['apps', 'Aplicações'], ['corre', 'Onde corre']].map(([k, t]) => `<button type="button" class="t" aria-pressed="${topo && S.lente === k}" ${faz(irNivel(k))}>${t}</button>`).join('')}${passos.map((b, i) => `<button type="button" class="t" aria-pressed="${i === passos.length - 1}" ${faz(() => (b.sub && !b.pai ? ir({ sub: b.sub, pai: '', sel: '', comp: null }) : ir({ pai: b.id, sel: '', comp: null })))}>› ${h(b.nome)}</button>`).join('')}</nav>`;
  if (topo && S.lente === 'corre') return nivel + ondeCorre();
  const volta = topo && S.lente === 'volta';
  const titulo = pai ? `As peças de ${bloco(pai).nome}` : volta ? `À volta de ${S.d.projecto?.name || 'tudo'}` : `As aplicações de ${S.d.projecto?.name || 'este projecto'}`;
  const pergunta = pai ? 'Que responsabilidades tem? Uma por bloco.' : volta ? 'Quem a usa, e de quem depende?' : 'Que aplicações há, e o que partilham?';
  const alto = Math.max(370, ...blocos.map((b) => b.y + ALTURA + 60));
  const largo = Math.max(800, ...blocos.map((b) => b.x + LARGURA + 10));
  const sel = bloco(S.sel);
  const nomes = (l) => l.map((id) => bloco(id)?.nome).filter(Boolean).map(h).join(', ') || 'nada';
  const raiz = S.sub && N().blocos.find((b) => b.sub === S.sub);
  const pes = N().pessoas.find((p) => p.id === S.pessoa);
  const verComo = !volta && (topo || pai === raiz?.id) ? `<div class="fila"><label class="fila" style="font-weight:600">Ver como <select data-m="pessoa" class="curta"><option value="">quem constrói (tudo)</option>${N().pessoas.map((p) => `<option value="${h(p.id)}" ${p.id === S.pessoa ? 'selected' : ''}>${h(p.nome)}</option>`).join('')}</select></label>${bt('Guardar esta vista', () => guardarVista())}</div>${raiz && pes ? `<p><b>${h(pes.nome)} em ${h(raiz.nome)}: ${h(pes.acessos[raiz.id] || 'não entra')}.</b></p>` : ''}` : '';
  const perguntados = new Set(criticasAqui()[0]?.blocos || []);
  const no = (b) => {
    const acesso = quem ? quem.acessos[b.id] || '' : null;
    return `<button type="button" class="no ${b.tipo} ${b.frase ? '' : 'sem'} ${acesso === '' ? 'fora' : ''} ${perguntados.has(b.id) ? 'perguntado' : ''}" data-id="${h(b.id)}" aria-pressed="${b.id === S.sel || b.id === S.ligar}" style="left:${b.x}px;top:${b.y}px">${h(b.nome)}${acesso === null ? '' : `<small>${h(acesso || 'não entra')}</small>`}</button>`;
  };
  const deFora = sel && DE_FORA.includes(sel.tipo);
  const detalhe = sel ? `<div class="w bloco"><div class="fila"><label class="m estica1">Nome<input class="i" data-m="bnome" value="${h(sel.nome)}" /></label><label class="m estica3">O que faz, numa frase<input class="i" data-m="bfrase" value="${h(sel.frase)}" /></label></div><p><b>Precisa de:</b> ${nomes(N().ligacoes.filter((l) => l.de === sel.id).map((l) => l.para))}. <b>É preciso para:</b> ${nomes(N().ligacoes.filter((l) => l.para === sel.id).map((l) => l.de))}.</p><div class="fila junta">${deFora ? (sel.tipo === 'sistema' ? bt('Ver as aplicações', irNivel('apps'), 'p') : '') : sel.pai && sel.ficheiros.length ? bt(`Ver o código: ${sel.ficheiros[0].split('/').slice(-2).join('/')}`, () => verCodigo(sel), 'p') : bt(`Entrar em ${sel.nome}`, () => entrar(sel), 'p')}${sel.sub ? '' : bt('Apagar bloco', () => { S.sel = ''; return mudar('bloco_apagar', { id: sel.id }); }, 's')}</div><details><summary>Mais sobre este bloco</summary><p class="m">${h(NOMES_TIPO[sel.tipo] || '')}.${deFora ? '' : ` Código: ${h(sel.ficheiros.join(', ') || 'por dizer')}.`}</p><div class="fila junta">${bt(deFora ? 'Mudar o que é' : 'Mudar o que é, e onde está o código', () => editarBloco(sel))}${!deFora && sel.pai && sel.ficheiros.length ? bt(`Entrar em ${sel.nome}`, () => entrar(sel)) : ''}${!deFora && !sel.pai && sel.ficheiros.length ? bt('Ver o código', () => verCodigo(sel)) : ''}${!sel.pai && !sel.sub && sel.tipo === 'aplicacao' ? bt('Tornar subprojecto', () => tornarSub(sel)) : ''}</div></details></div>` : '';
  const semBloco = S.sub && !pai;
  return `${nivel}${cartao(`<h2>${h(titulo)}</h2><p>${pergunta}</p>${verComo}
<div class="fila junta">${bt('Novo bloco', novoBloco)}${bt(S.ligar ? 'Cancelar a ligação' : 'Ligar a outro bloco', () => { if (!S.ligar && !S.sel) throw new Error('Escolha primeiro um bloco.'); S.ligar = S.ligar ? '' : S.sel; desenhar(); }, 'k', `aria-pressed="${Boolean(S.ligar)}"`)}${bt(S.todas ? 'Só as deste bloco' : 'Ver todas as ligações', () => { S.todas = !S.todas; desenhar(); })}${bt('Começar do zero', comecarDoZero)}${bt('Repor', reporDesenho)}</div>
<div class="mesa" data-de="${h(`${S.pid}/${pai}/${S.lente}`)}"><div style="height:${alto}px;width:${largo}px"><svg width="${largo}" height="${alto}" aria-hidden="true">${setas(blocos)}</svg>${blocos.map(no).join('')}${blocos.length ? '' : '<p class="vazia">Pense primeiro: que partes existem? Junte o primeiro bloco.</p>'}</div></div>
<p class="dica"><b>Agora:</b> ${h(semBloco ? 'Este subprojecto ainda não aparece no desenho do projecto.' : dica(blocos))}</p>${detalhe}
<div class="fila">${volta ? bt('Passar às aplicações', irNivel('apps'), 'p') : `${bt('Comparar com o código', comparar, S.comp ? 's' : 'p')}${bt('Pedir uma crítica à IA', criticar, 's')}`}</div>`)}${volta ? '' : parecer()}${diferencas()}`;
}

const tornarSub = (b) => confirmar(`Tornar «${b.nome}» um subprojecto?`, 'Passa a ter canvas, desenho e tarefas próprios. Usa o que é decidido no projecto.', async () => {
  await mudar('sub_criar', { nome: b.nome, frase: b.frase, pasta: b.ficheiros[0] || '', bloco: b.id });
}, 'Tornar subprojecto');

async function trazerDiagrama() {
  await ler('pasta');
  const f = lista(S.d.pasta?.workspace?.snapshot?.files).map((x) => x.path || x).filter((x) => /^yourlab\/diagrams\/[\w.-]+\.json$/.test(x));
  if (!f.length) throw new Error(falhou('pasta') || 'Não há diagramas na pasta yourlab/diagrams. Ligue o repositório em Definições e leia-o de novo.');
  janela('Trazer os blocos de um diagrama', [{ id: 'ficheiro', nome: 'Diagrama', tipo: 'escolha', opcoes: f.map((x) => [x, x.split('/').pop().replace('.json', '')]) }], async (v) => {
    const r = await api(`${Q()}/nova/diagrama`, { method: 'POST', body: { ficheiro: v.ficheiro, pai: paiAgora() } });
    S.d.nova = r.nova;
    avisar(r.aviso);
    desenhar();
  }, { botao: 'Trazer', texto: 'Os blocos com o mesmo nome não se repetem: juntam os ficheiros que faltarem.' });
}

// ---- pessoas e acessos -----------------------------------------------------------------
const novaPessoa = () => janela('Novo tipo de pessoa', [
  { id: 'nome', nome: 'Quem é', obrigatorio: true, ajuda: 'Um tipo, não um nome. Exemplo: cliente do salão' },
  { id: 'frase', nome: 'Como entra, e para quê' },
], async (v) => { const r = await mudar('pessoa_criar', v); setTimeout(() => editarAcessos(N().pessoas.find((p) => p.id === r.id)), 0); }, { botao: 'Criar' });
const editarAcessos = (p) => janela(`O que pode fazer ${p.nome}?`, [
  { id: 'nome', nome: 'Nome', valor: p.nome, obrigatorio: true }, { id: 'frase', nome: 'Como entra, e para quê', valor: p.frase },
  ...N().blocos.filter((b) => !b.pai && !DE_FORA.includes(b.tipo)).map((b) => ({ id: `a:${b.id}`, nome: b.nome, valor: p.acessos[b.id] || '', ajuda: 'Uma ou duas palavras: gere, vê, só o seu. Vazio: não entra.' })),
], (v) => mudar('pessoa_editar', { id: p.id, nome: v.nome, frase: v.frase, acessos: Object.fromEntries(Object.entries(v).filter(([k]) => k.startsWith('a:')).map(([k, t]) => [k.slice(2), t])) }));
