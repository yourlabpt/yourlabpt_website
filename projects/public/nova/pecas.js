/**
 * Nova plataforma, do pedido à aplicação: a IA divide o projecto em peças que se experimentam, a
 * pessoa muda-as e aceita-as, e a plataforma constrói-as umas atrás das outras. Só pára no que é de
 * uma pessoa: ver, responder e juntar. Que peça vem a seguir está em construcao.js, e vale o mesmo
 * no servidor. O caminho inteiro, em cinco passos, aparece em Hoje.
 */
/* eslint-disable no-unused-vars, no-undef */
const aConstrucao = () => Construcao.olhar(N().construcao, lista(S.d.tarefas));
const deModelo = () => lista(S.d.tarefas).filter((t) => Construcao.eDeModelo(t) && !['completed', 'cancelled'].includes(t.status));
/** O que já se pode começar sem dividir nada: tarefas pequenas que alguém escreveu. */
const prontasAConstruir = (l) => l.filter((t) => TaskState.laneOf(t) === 'todo' && !t.canvasBox && !Construcao.eDeModelo(t) && t.status !== 'in_progress');
const temQueDividir = () => lista(N().partes).length > 0 || requisitos().length > 0 || lista(N().regrasTodas).length > 0;

// ---- dividir ---------------------------------------------------------------------------
const mandarPecas = async (corpo) => { const r = await api(`${Q()}/nova/pecas`, { method: 'POST', body: corpo }); S.d.nova = r.nova; return r; };
const dividirEmPecas = () => {
  const p = lista(N().partes);
  return janela('Dividir o projecto em peças', [
    { id: 'primeiro', nome: 'O que quer ver a funcionar primeiro?', tipo: 'texto', linhas: 3, ajuda: 'Pode deixar vazio: a IA começa pela regra mais importante. Exemplo: uma cliente marca uma hora sozinha.' },
    ...(p.length > 1 ? [{ id: 'parte', nome: 'Que parte?', tipo: 'escolha', opcoes: [['', 'O projecto todo'], ...p.map((x) => [x.nome, `${x.nome} (${conta(x.quantos, 'requisito', 'requisitos')})`])], ajuda: 'Num projecto grande, uma parte de cada vez dá peças melhores.' }] : []),
  ], async (v) => {
    await mandarPecas({ accao: 'pedir', primeiro: v.primeiro, parte: v.parte || '' });
    document.getElementById('janela').close();
    verPecas();
  }, { botao: 'Dividir', texto: 'A IA lê as regras, o desenho e os requisitos, e propõe peças pequenas por ordem. No fim de cada uma há alguma coisa nova para abrir e experimentar. Demora até um minuto.' });
};
/** As peças propostas, abertas para mudar. A cópia de trabalho fica na página até se aceitar. */
function rascunhoPecas() {
  const p = N().pecas;
  if (!p) return null;
  if (S.pecas?.em !== p.em) S.pecas = { em: p.em, trocar: deModelo().length > 0, l: p.pecas.map((x, i) => ({ ...x, k: i + 1 })), k: p.pecas.length };
  return S.pecas;
}
function editarPeca(r, x) {
  const antes = x ? r.l.slice(0, r.l.indexOf(x)) : r.l;
  janela(x ? 'Mudar a peça' : 'Juntar uma peça', [
    { id: 'titulo', nome: 'O que se passa a conseguir fazer?', padrao: 'tarefa', valor: x?.titulo, obrigatorio: true },
    { id: 'faz', nome: 'O que fica a funcionar?', tipo: 'texto', linhas: 3, valor: x?.faz, obrigatorio: true },
    { id: 'pronto', nome: 'Como se sabe que está pronta?', tipo: 'texto', linhas: 4, valor: lista(x?.pronto).join('\n'), obrigatorio: true, ajuda: 'Um caso por linha: o que se faz, e o que acontece.' },
    { id: 'experimentar', nome: 'Como se experimenta?', tipo: 'texto', linhas: 3, valor: x?.experimentar, ajuda: 'O que se abre, o que se escreve, onde se carrega.' },
    ...antes.map((a) => ({ id: `p:${a.k}`, nome: `Precisa de «${curto(a.titulo, 60)}» antes?`, tipo: 'escolha', valor: lista(x?.precisa).includes(a.k) ? '1' : '', opcoes: [['', 'Não'], ['1', 'Sim']] })),
  ], (v) => {
    const novo = { titulo: v.titulo, faz: v.faz, pronto: linhasTexto(v.pronto).map((c) => c.replace(/^[-*]\s*/, '')), experimentar: v.experimentar, precisa: antes.filter((a) => v[`p:${a.k}`]).map((a) => a.k) };
    if (x) Object.assign(x, novo); else r.l.push({ requisitos: [], tamanho: 'pequena', ...novo, k: (r.k += 1) });
    desenhar();
  }, { botao: x ? 'Guardar' : 'Juntar' });
}
const tirarPeca = (r, x) => () => { r.l = r.l.filter((y) => y !== x); for (const y of r.l) y.precisa = lista(y.precisa).filter((k) => k !== x.k); desenhar(); };
/** Troca com a de cima, se não precisar dela. */
const subirPeca = (r, i) => () => { if (lista(r.l[i].precisa).includes(r.l[i - 1].k)) throw new Error(`Precisa de «${r.l[i - 1].titulo}» antes. Mude a peça primeiro.`); [r.l[i - 1], r.l[i]] = [r.l[i], r.l[i - 1]]; desenhar(); };
function verPecas() {
  abrirEcra('As peças do projecto', () => {
    const p = N().pecas;
    const r = rascunhoPecas();
    if (!r) return cartao(`<p>Já não há peças por aceitar.</p>${bt('Ver o trabalho', () => ir({ pag: 'Trabalho', tarefa: '' }), 'p')}`);
    const n = (k) => r.l.findIndex((x) => x.k === k) + 1;
    const nomes = new Map(todosRequisitos().map((q) => [q.id, q.title]));
    const guardar = (comecar) => async () => {
      const feito = await mandarPecas({ accao: 'criar', trocar: r.trocar, pecas: r.l.map((x) => ({ ...x, precisa: lista(x.precisa).map(n).filter(Boolean) })) });
      S.pecas = null;
      esquecer('tarefas');
      await ir({ pag: 'Trabalho', tarefa: '', vista: 'guiado' });
      avisar(feito.aviso);
      if (comecar) await comecarConstrucao();
    };
    const antigas = deModelo().length;
    return cartao(`<h2>${conta(r.l.length, 'peça', 'peças')}, por esta ordem</h2><p>No fim de cada uma abre a aplicação e experimenta o que está escrito. Leia, mude o que não servir, e aceite.</p>${lista(p.porAcertar).length ? `<div class="caixa"><p><b>Veja com atenção</b></p>${p.porAcertar.map((x) => `<p class="m">${h(x)}</p>`).join('')}</div>` : ''}${p.aMais ? `<p class="m">Ficaram ${p.aMais} requisitos por ler. Acabe estas peças, e divida outra vez.</p>` : ''}`, 'ouro')
      + `<div class="pecas-rever">${r.l.map((x, i) => cartao(`<div class="peca-topo"><span class="num">${i + 1}</span><h3>${h(x.titulo)}</h3></div><p>${h(x.faz)}</p><div class="w"><p><b>Está pronta quando</b></p>${filas(lista(x.pronto).map(h))}</div>${x.experimentar ? `<p><b>Como se experimenta.</b> ${h(x.experimentar)}</p>` : '<p class="av">Falta dizer como se experimenta.</p>'}${lista(x.requisitos).length ? `<p class="m">Cumpre: ${x.requisitos.map((q) => h(nomes.get(q) || q)).join('; ')}</p>` : ''}${lista(x.precisa).length ? `<p class="m">Espera pela peça ${x.precisa.map(n).filter(Boolean).join(' e ')}.</p>` : ''}<div class="fila">${bt('Mudar', () => editarPeca(r, x), 's')}${i ? bt('Fazer antes', subirPeca(r, i)) : ''}${bt('Tirar', tirarPeca(r, x))}</div>`)).join('')}</div>`
      + (lista(p.duvidas).length ? cartao(`<h3>O que a IA não sabe</h3>${filas(p.duvidas.map(h))}<p class="m">Não impede de começar: ela usa o mais simples e diz-lhe na revisão.</p>${bt('Levar para Perguntas', async () => { for (const d of p.duvidas) await api(`${P()}/questions`, { method: 'POST', body: { question: d, context: 'Ao dividir o projecto em peças.', status: 'open' } }); esquecer('projecto'); await ler('projecto'); avisar('Guardadas em Canvas, Perguntas.'); }, 's')}`) : '')
      + (lista(p.fora).length ? cartao(`<details><summary>${conta(p.fora.length, 'requisito fica', 'requisitos ficam')} para depois</summary>${linhas(p.fora.map((f) => ({ id: `fo${f.id}`, nome: f.titulo, desc: f.porque })))}</details>`) : '')
      + (antigas ? cartao(`<h3>${conta(antigas, 'tarefa antiga é', 'tarefas antigas são')} de modelo</h3><p>Dizem «Preparar especificação», «Implementar módulos», «Validar testes». Cada uma é uma fase inteira, e nenhuma se consegue construir nem experimentar.</p><label class="marca"><input type="checkbox" ${r.trocar ? 'checked' : ''} ${faz((ev) => { r.trocar = ev.target.checked; })} /> Tirá-las do caminho. Ficam canceladas, e podem ler-se.</label>`) : '')
      + cartao(`<div class="fila">${bt('Aceitar e começar a construir', guardar(true), 'p')}${bt('Aceitar, e começar depois', guardar(false), 's')}${bt('Juntar uma peça', () => editarPeca(r), 's')}</div><div class="elos">${elo('Dividir de outra maneira', dividirEmPecas)}${elo('Deitar fora', async () => { await mandarPecas({ accao: 'largar' }); S.pecas = null; S.ecra = null; desenhar(); })}</div>`);
  });
}

// ---- construir -------------------------------------------------------------------------
const DE_LIGAR = ['claude', 'repositorio', 'github'];
const ondeLigar = (falta1) => (falta1 === 'github' ? ['Ligar o GitHub', () => ir({ pag: 'Definições', tab: 'Plataforma', tarefa: '' })] : falta1 === 'repositorio' ? ['Ligar um repositório', () => ir({ pag: 'Definições', tarefa: '' })] : ['Ligar o Claude', () => ir({ pag: 'Definições', tab: 'IA', tarefa: '' })]);
/** Começa, ou continua. Se falta decidir alguma coisa, a razão diz-se uma vez e vale para todas as peças. */
async function comecarConstrucao(tarefas1 = []) {
  const mandar = async (motivo = '') => { const r = await api(`${Q()}/nova/construcao`, { method: 'POST', body: { accao: 'comecar', tarefas: tarefas1, motivo } }); S.d.nova = r.nova; esquecer('tarefas'); await carregar(); avisar(r.aviso); };
  try { return await mandar(); } catch (e) {
    if (e.dados?.needsOverride) return janela('Começar já?', [{ id: 'motivo', nome: 'Porque avança assim mesmo?', tipo: 'texto', obrigatorio: true, valor: 'Quero ver a funcionar, e decidir o resto pelo caminho.', ajuda: 'Diz-se uma vez, e fica escrito em cada peça com o seu nome.' }], (v) => mandar(v.motivo), { botao: 'Começar a construir', texto: `${e.message} Pode começar na mesma: a IA usa o mais simples e diz-lhe o que assumiu.` });
    if (e.dados?.falta) return avisar(e.message, ondeLigar(e.dados.falta), true);
    throw e;
  }
}
const pausarConstrucao = async () => { const r = await api(`${Q()}/nova/construcao`, { method: 'POST', body: { accao: 'pausar' } }); S.d.nova = r.nova; avisar(r.aviso); desenhar(); };

/** Abre a aplicação como ela fica com esta mudança, ou como está no projecto. O separador abre-se logo, para o navegador não o travar. */
const verAplicacao = (t = null, passos = '') => async () => {
  const w = window.open('', '_blank');
  if (w) { w.opener = null; w.document.write('<!doctype html><meta charset="utf-8"><title>A abrir</title><p style="font:16px system-ui;padding:24px">A abrir a aplicação…</p>'); }
  try {
    const { url } = await api(`${Q()}/ver`, { method: 'POST', body: t ? { tarefa: t.id } : {} });
    if (w) w.location.replace(url); else avisar('O navegador não deixou abrir outro separador.', ['Abrir', () => window.open(url, '_blank', 'noopener')]);
  } catch (e) {
    w?.close();
    if (!e.dados?.semPagina) throw e;
    janela('Não dá para a abrir daqui', [], () => ir({ pag: 'Publicar', tarefa: '' }), { botao: 'Ir a Publicar', texto: `${e.message} Para a experimentar, publique-a no servidor de teste.${passos ? ` Depois: ${passos}` : ''}` });
  }
};

/** Em que ponto está uma peça, em poucas palavras, e a cor. */
function pontoPeca(t, o) {
  if (t.status === 'completed') return ['Feita', 'ok'];
  if (o.aFazer.some((x) => x.id === t.id)) return [curto(estadoTarefa(t).next.replace(' — ', ', '), 70) || 'A construir', 'anda'];
  if (o.paraVer.includes(t)) return [t.status === 'waiting_input' ? 'Tem uma pergunta para si' : revisaoDe(t)?.presos?.length ? curto(revisaoDe(t).presos[0].title, 60) : 'Pronta para experimentar', 'av'];
  if (o.presas.includes(t)) return ['Parou duas vezes', 'av'];
  const falta1 = o.faltaDe(t);
  if (falta1.length) { const n = falta1.map((x) => o.pecas.findIndex((y) => y.id === x.id) + 1).filter(Boolean); return [n.length ? `Espera pela ${n.join(' e pela ')}` : `Espera por «${curto(falta1[0].title, 40)}»`, '']; }
  return [t.id === o.podem[0]?.id ? 'É a seguir' : 'Por começar', ''];
}
const listaPecas = (o) => `<ol class="pecas">${o.pecas.map((t, i) => { const [x, cls] = pontoPeca(t, o); return `<li class="${t.status === 'completed' ? 'feita' : ''}"><button type="button" ${faz(() => abrirTrabalho(t))}><span class="num">${t.status === 'completed' ? '✓' : i + 1}</span><b>${h(curto(t.title, 110))}</b><span class="${cls === 'anda' ? 'anda' : `e ${cls}`}">${h(x)}</span></button></li>`; }).join('')}</ol>`;
/** A construção: em que ponto vai, o que precisa de si, e a lista das peças. Vazio quando não há nada disto para dizer. */
function cartaoConstrucao(resto) {
  if (S.sub) return '';
  const c = N().construcao || {};
  const o = aConstrucao();
  const pedir1 = bt('Pedir uma mudança', pedirMudanca, 's');
  if (N().pecas) return cartao(`<p class="m">O próximo passo é seu</p><h2>A IA dividiu o projecto em ${conta(N().pecas.pecas.length, 'peça', 'peças')}</h2><p>Leia-as, mude o que quiser, e aceite. Depois constrói-as uma a uma.</p><div class="fila">${bt('Ver as peças', verPecas, 'p')}${pedir1}</div>`, 'passo ouro');
  if (!o.pecas.length) {
    // O que já espera por uma pessoa, ou está a andar, vem antes de propor trabalho novo.
    if (resto.some((t) => ['you', 'ai'].includes(TaskState.laneOf(t)))) return '';
    const l = prontasAConstruir(resto);
    const antigas = deModelo().length;
    if (l.length > 1) return cartao(`<p class="m">O próximo passo</p><h2>${l.length} tarefas por começar</h2><p>A IA pode fazê-las umas atrás das outras. Pára em cada uma para você ver, e não começa outra que dependa dela.</p><div class="fila">${bt(`Construir as ${l.length}, por ordem`, () => comecarConstrucao(l.map((t) => t.id)), 'p')}${temQueDividir() ? bt('Dividir o projecto em peças', dividirEmPecas, 's') : ''}${pedir1}</div>`, 'passo ouro');
    if (l.length || !temQueDividir()) return '';
    return cartao(`<p class="m">O próximo passo</p><h2>Dividir o projecto em peças</h2><p>${antigas ? `As ${antigas} tarefas que aqui estão são de modelo: cada uma é uma fase inteira, e não se consegue construir. A IA troca-as por peças pequenas.` : 'O projecto já diz o que precisa. A IA corta-o em peças pequenas, por ordem, e cada uma acaba com alguma coisa que se abre e experimenta.'}</p><div class="fila">${bt('Dividir em peças', dividirEmPecas, 'p')}${pedir1}</div>`, 'passo ouro');
  }
  const ligada1 = c.estado === 'ligada';
  const v = o.paraVer[0];
  const e = v ? esperaDe(v) : null;
  const presa = o.presas[0];
  const anda = o.aFazer[0];
  const continuar = (cls) => bt(o.feitas.length || o.aFazer.length ? 'Continuar a construir' : 'Começar a construir', () => comecarConstrucao(), cls);
  const abrir1 = o.feitas.length ? bt('Abrir a aplicação', verAplicacao(), 's') : '';
  const pausa = ligada1 ? bt('Pausar', pausarConstrucao, 's') : '';
  const [cls, topo, titulo, texto1, botoes] = o.acabou
    ? ['verde', '', 'As peças estão todas feitas', 'Abra a aplicação e experimente-a do princípio ao fim. Se estiver bem, publique.', `${bt('Publicar', () => ir({ pag: 'Publicar', tarefa: '' }), 'p')}${abrir1}${lista(N().partes).length ? bt('Dividir o que falta', dividirEmPecas, 's') : ''}`]
    : v ? [e.presa ? 'laranja' : 'ouro', 'O próximo passo é seu', v.title, e.frase, `${bt(e.botao, () => abrirTrabalho(v), 'p')}${ligada1 ? pausa : continuar('s')}${abrir1}`]
      : !ligada1 && c.motivo ? ['laranja', '', 'A construção parou', c.motivo, `${DE_LIGAR.includes(c.falta) ? bt(ondeLigar(c.falta)[0], ondeLigar(c.falta)[1], 'p') : ''}${bt('Tentar outra vez', () => comecarConstrucao(), DE_LIGAR.includes(c.falta) ? 's' : 'p')}${abrir1}`]
        : presa ? ['laranja', 'O próximo passo é seu', presa.title, `A IA tentou duas vezes e não acabou. ${lista(presa.runs).at(-1)?.error || 'Veja o que aconteceu, ou mude o pedido.'}`, `${bt('Ver o que aconteceu', () => abrirTrabalho(presa), 'p')}${ligada1 ? pausa : continuar('s')}${abrir1}`]
          : anda ? ['', '', 'A IA está a construir. Não precisa de fazer nada.', `Agora: ${anda.title}. Pode sair desta página: avisa em Hoje quando precisar de si.`, `${bt('Ver o que está a fazer', () => abrirTrabalho(anda), 's')}${ligada1 ? pausa : continuar('s')}${abrir1}`]
            : ligada1 ? ['', '', 'A começar a peça seguinte', 'Costuma demorar menos de um minuto.', `${pausa}${abrir1}`]
              : ['ouro', 'O próximo passo', o.feitas.length ? 'Continuar a construir' : 'Começar a construir', `A IA faz as peças por ordem. Pára em cada uma para você experimentar, e só entra no projecto o que você juntar.`, `${continuar('p')}${abrir1}`];
  return cartao(`${topo ? `<p class="m">${topo}</p>` : ''}<h2>${h(curto(titulo, 140))}</h2><p>${h(texto1)}</p><div class="fila">${botoes}</div>`, `passo ${cls}`)
    + cartao(`<div class="fila entre"><h3>${o.feitas.length} de ${conta(o.pecas.length, 'peça feita', 'peças feitas')}</h3>${ligada1 ? '<span class="e ok">A construir sozinha</span>' : ''}</div><div class="barra" role="progressbar" aria-valuenow="${o.feitas.length}" aria-valuemin="0" aria-valuemax="${o.pecas.length}" aria-label="Peças feitas"><i style="width:${Math.round((o.feitas.length / o.pecas.length) * 100)}%"></i></div>${listaPecas(o)}${o.cheio ? '<p class="m">Há três à sua espera. A IA só começa outra quando vir uma.</p>' : ''}<div class="elos">${elo('Pedir uma mudança', pedirMudanca)}${lista(N().partes).length ? elo('Dividir o que falta', dividirEmPecas) : ''}${resto.some((t) => prontasAConstruir([t]).length) ? elo('Juntar as outras tarefas à lista', () => comecarConstrucao(prontasAConstruir(resto).map((t) => t.id))) : ''}</div>`, 'completo');
}

// ---- o caminho, em Hoje ----------------------------------------------------------------
/** Da ideia às pessoas, em cinco passos. Só o passo em que se está tem um botão. */
function oCaminho() {
  const o = aConstrucao();
  const temIdeia = !porComecar() && (requisitos().length > 0 || lista(N().partes).length > 0 || lista(N().regrasTodas).length > 0);
  const alguma = o.pecas.length > 0 || lista(S.d.tarefas).some((t) => t.change?.status === 'merged' || (t.status === 'completed' && t.runs?.length));
  const publicada = N().publicacoes.some((p) => p.ambiente === 'producao');
  const trabalho = () => ir({ pag: 'Trabalho', tarefa: '', vista: 'guiado' });
  return [
    { nome: 'A ideia', ok: temIdeia && !oPacote(), titulo: oPacote() ? 'Rever o que a IA escreveu' : 'Conte o que sabe', texto: oPacote() ? 'Leia cada frase, mude o que estiver errado, e diga o que está certo.' : 'Escreva como falaria com um colega. A IA pesquisa e escreve uma primeira versão de tudo.', botao: oPacote() ? 'Continuar a revisão' : 'Contar a ideia', fazer: () => (oPacote() ? rever() : preencher()) },
    { nome: 'As peças', ok: o.pecas.length > 0, titulo: N().pecas ? 'Aceitar as peças' : 'Dividir em peças', texto: N().pecas ? 'A IA já cortou o projecto. Falta o seu sim.' : 'A IA corta o projecto em partes pequenas, que se constroem e experimentam uma a uma.', botao: N().pecas ? 'Ver as peças' : 'Dividir em peças', fazer: () => (N().pecas ? verPecas() : dividirEmPecas()) },
    { nome: 'Construir', ok: o.acabou, titulo: o.paraVer.length ? `${conta(o.paraVer.length, 'peça espera', 'peças esperam')} por si` : N().construcao?.estado === 'ligada' ? 'A IA está a construir' : 'Construir', texto: `${o.feitas.length} de ${conta(o.pecas.length, 'peça feita', 'peças feitas')}.${N().construcao?.motivo && N().construcao.estado !== 'ligada' ? ` Parou: ${N().construcao.motivo}` : o.paraVer.length ? ' Abra, experimente e junte.' : ''}`, botao: o.paraVer.length ? 'Ver e experimentar' : 'Abrir o trabalho', fazer: () => (o.paraVer.length === 1 ? abrirTrabalho(o.paraVer[0]) : trabalho()) },
    { nome: 'Publicar', ok: publicada, titulo: 'Pôr nas mãos de quem usa', texto: 'Primeiro em teste, depois para as pessoas.', botao: 'Publicar', fazer: () => ir({ pag: 'Publicar' }) },
    { nome: 'Melhorar', ok: false, titulo: 'Já está a ser usada', texto: 'Peça a próxima mudança, ou registe o que correu mal.', botao: 'Pedir uma mudança', fazer: pedirMudanca },
  ].map((p, i, l) => ({ ...p, ok: p.ok || (i === 1 && alguma) || (i === 0 && alguma), agora: false, alguma, i, l }));
}
function cartaoCaminho() {
  if (S.sub || !S.d.tarefas) return '';
  const l = oCaminho();
  const k = Math.max(0, l.findIndex((p) => !p.ok));
  const p = l[k];
  const anda = p.nome === 'Construir' && N().construcao?.estado === 'ligada' && !aConstrucao().paraVer.length;
  return cartao(`<ol class="caminho" aria-label="Da ideia às pessoas">${l.map((x, i) => `<li class="${i < k ? 'ok' : i === k ? 'agora' : ''}" ${i === k ? 'aria-current="step"' : ''}><span class="num">${i < k ? '✓' : i + 1}</span>${x.nome}</li>`).join('')}</ol><h2>${h(p.titulo)}</h2><p>${h(p.texto)}</p><div class="fila">${bt(p.botao, p.fazer, anda ? 's' : 'p')}${p.nome === 'A ideia' && !oPacote() ? bt('Responder eu, pergunta a pergunta', () => ir({ pag: 'Canvas', vista: 'guiado' }), 's') : ''}</div>`, `passo ${anda ? '' : 'ouro'}`);
}
