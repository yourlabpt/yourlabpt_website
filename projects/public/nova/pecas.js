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
/** Corta logo, sem perguntar nada: é o que se segue a dizer que sim ao que a IA escreveu. */
async function proporPecas(corpo = {}) {
  document.getElementById('janela').close();
  abrirEcra('As peças do projecto', () => cartao('<h2>A IA está a cortar o projecto em peças</h2><p>Peças pequenas, por ordem. No fim de cada uma há alguma coisa nova para abrir e experimentar. Demora até um minuto.</p><progress aria-label="A cortar"></progress>', 'ouro'));
  try { await mandarPecas({ accao: 'pedir', ...corpo }); } catch (e) {
    return abrirEcra('As peças do projecto', () => cartao(`<h2>Não consegui cortar o projecto</h2><p>${h(e.message)}</p><div class="fila">${bt('Tentar outra vez', () => proporPecas(corpo), 'p')}${bt('Dizer o que quero primeiro', dividirEmPecas, 's')}</div>`, 'laranja'));
  }
  return verPecas();
}
const dividirEmPecas = () => {
  const p = lista(N().partes);
  return janela('Dividir em peças', [
    { id: 'primeiro', nome: 'O que quer ver a funcionar primeiro?', tipo: 'texto', linhas: 3, ajuda: 'Pode deixar vazio. Exemplo: uma cliente marca uma hora sozinha.' },
    ...(p.length > 1 ? [{ id: 'parte', nome: 'Que parte?', tipo: 'escolha', opcoes: [['', 'O projecto todo'], ...p.map((x) => [x.nome, `${x.nome} (${conta(x.quantos, 'requisito', 'requisitos')})`])], ajuda: 'Num projecto grande, uma parte de cada vez dá peças melhores.' }] : []),
  ], (v) => { proporPecas({ primeiro: v.primeiro, parte: v.parte || '' }); }, { botao: 'Dividir' });
};
/** As peças propostas, abertas para mudar. A cópia de trabalho fica na página até se aceitar. */
function rascunhoPecas() {
  const p = N().pecas;
  if (!p) return null;
  if (S.pecas?.em !== p.em) S.pecas = { em: p.em, trocar: new Set(lista(N().porTrocar).filter((t) => t.modelo).map((t) => t.id)), l: p.pecas.map((x, i) => ({ ...x, k: i + 1 })), k: p.pecas.length, frases: lista(p.frases).map((f) => ({ ...f, pecas: [...lista(f.pecas)] })) };
  return S.pecas;
}
function editarPeca(r, x) {
  janela(x ? 'Mudar a peça' : 'Juntar uma peça', [
    { id: 'titulo', nome: 'O que se passa a conseguir fazer?', padrao: 'tarefa', valor: x?.titulo, obrigatorio: true },
    { id: 'faz', nome: 'O que fica a funcionar?', tipo: 'texto', linhas: 3, valor: x?.faz, obrigatorio: true },
    { id: 'pronto', nome: 'O que vai ver quando estiver pronta?', tipo: 'texto', linhas: 4, valor: lista(x?.pronto).join('\n'), obrigatorio: true, ajuda: 'Um exemplo por linha, com valores: 2 de 0,10 e 1 de 0,20 dão 0,40.' },
    { id: 'experimentar', nome: 'Como se experimenta?', tipo: 'texto', linhas: 3, valor: x?.experimentar, ajuda: 'O que se abre, o que se escreve, onde se carrega.' },
  ], (v) => {
    const novo = { titulo: v.titulo, faz: v.faz, pronto: linhasTexto(v.pronto).map((c) => c.replace(/^[-*]\s*/, '')), experimentar: v.experimentar };
    if (x) Object.assign(x, novo); else r.l.push({ requisitos: [], tamanho: 'pequena', ...novo, k: (r.k += 1) });
    desenhar();
  }, { botao: x ? 'Guardar' : 'Juntar' });
}
const tirarPeca = (r, x) => () => { r.l = r.l.filter((y) => y !== x); for (const f of r.frases) f.pecas = f.pecas.filter((k) => k !== x.k); desenhar(); };
const subirPeca = (r, i) => () => { [r.l[i - 1], r.l[i]] = [r.l[i], r.l[i - 1]]; desenhar(); };
/** Uma frase do pedido que nenhuma peça faz: entra numa, faz-se uma só para ela, ou diz-se que fica. */
const tratarFrase = (r, f) => janela('Onde se faz isto?', [{ id: 'k', nome: f.frase, tipo: 'cartoes', valor: '', opcoes: [...r.l.map((x, i) => [String(x.k), `Na peça ${i + 1}`, x.titulo]), ['nova', 'Numa peça nova', 'A IA faz uma só para isto, no fim.'], ['depois', 'Mais tarde', 'Fica escrito que ficou para depois.'], ['contexto', 'Não é nada para fazer', 'Só explica o negócio.']] }], (v) => {
  if (!v.k) throw new Error('Escolha uma.');
  if (['depois', 'contexto'].includes(v.k)) { f.fica = v.k; desenhar(); return true; }
  if (v.k === 'nova') { r.k += 1; r.l.push({ k: r.k, titulo: curto(f.frase, 110), faz: f.frase, pronto: [f.frase], experimentar: '', requisitos: [], tamanho: 'pequena' }); f.pecas = [r.k]; } else { const x = r.l.find((y) => String(y.k) === v.k); x.pronto = [...lista(x.pronto), f.frase]; f.pecas = [x.k]; }
  desenhar();
  return true;
}, { botao: 'Pôr aí' });
function verPecas() {
  abrirEcra('As peças do projecto', () => {
    const p = N().pecas;
    const r = rascunhoPecas();
    if (!r) return cartao(`<p>Já não há peças por aceitar.</p>${bt('Ver o trabalho', () => ir({ pag: 'Trabalho', tarefa: '' }), 'p')}`);
    const n = (k) => r.l.findIndex((x) => x.k === k) + 1;
    const guardar = (comecar) => async () => {
      const feito = await mandarPecas({ accao: 'criar', trocar: [...r.trocar], pecas: r.l, frases: r.frases.map(({ pecas, fica }) => ({ pecas, fica })) });
      S.pecas = null;
      esquecer('tarefas');
      await ir({ pag: 'Trabalho', tarefa: '', vista: 'guiado' });
      avisar(feito.aviso);
      if (comecar) await comecarConstrucao();
    };
    // Estas duas têm o seu lugar mais abaixo, com um botão.
    const acertar = lista(p.porAcertar).filter((x) => !/^(A pessoa pediu isto|Estes requisitos não estão)/.test(x));
    const semPeca = r.frases.filter((f) => !f.pecas.length && f.fica === 'falta');
    const outras = lista(N().porTrocar);
    const posso = S.user.role === 'super_admin';
    return cartao(`<h2>${conta(r.l.length, 'peça', 'peças')}, por esta ordem</h2><p>A IA faz uma de cada vez. No fim de cada uma, abre a aplicação e experimenta. Leia, mude o que não servir, e comece.</p>${acertar.length ? `<div class="caixa"><p><b>Veja com atenção</b></p>${acertar.map((x) => `<p class="m">${h(x)}</p>`).join('')}</div>` : ''}${p.aMais ? `<p class="m">Ficaram ${p.aMais} requisitos por ler. Acabe estas peças, e divida outra vez.</p>` : ''}`, 'ouro')
      + (semPeca.length ? cartao(`<h2>${conta(semPeca.length, 'coisa que pediu não está', 'coisas que pediu não estão')} em nenhuma peça</h2><div class="w">${semPeca.map((f) => linhaSimples(`«${h(f.frase)}»`, 'Tratar disto', () => tratarFrase(r, f), '', 'e av')).join('')}</div>`, 'laranja') : '')
      + (lista(p.acrescentos).length ? cartao(`<h3>A IA acrescentou, sem lho pedir</h3>${filas(p.acrescentos.map(h))}<p class="m">Se não quiser, tire-o da peça.</p>`) : '')
      + `<div class="pecas-rever">${r.l.map((x, i) => cartao(`<div class="peca-topo"><span class="num">${i + 1}</span><h3>${h(x.titulo)}</h3></div><p>${h(x.faz)}</p><div class="w"><p><b>O que vai ver</b></p>${filas(lista(x.pronto).map(h))}</div>${x.experimentar ? `<p><b>Como se experimenta.</b> ${h(x.experimentar)}</p>` : ''}<div class="fila">${bt('Mudar', () => editarPeca(r, x), 's')}${i ? bt('Fazer antes', subirPeca(r, i)) : ''}${bt('Tirar', tirarPeca(r, x))}</div>`)).join('')}</div>`
      + (r.frases.length ? cartao(`<details><summary>O que pediu, frase a frase</summary><div class="w">${r.frases.map((f) => { const onde = f.pecas.map(n).filter(Boolean).sort((a, b) => a - b); return linhaSimples(h(f.frase), onde.length ? `Peça ${onde.join(', ')}` : f.fica === 'depois' ? 'Fica para depois' : f.fica === 'contexto' ? 'Só explica' : 'Em nenhuma', () => tratarFrase(r, f), f.fica === 'depois' ? f.porque : '', onde.length ? 'e ok' : f.fica === 'falta' ? 'e av' : 'm'); }).join('')}</div></details>`) : '')
      + (lista(p.duvidas).length ? cartao(`<h3>O que a IA não sabe</h3>${filas(p.duvidas.map(h))}<p class="m">Não impede de começar. Se souber, acrescente ao que contou, e a IA lê-o em cada peça.</p>${bt('Acrescentar ao que contei', verIdeia, 's')}`) : '')
      + (lista(p.fora).length ? cartao(`<details><summary>${conta(p.fora.length, 'requisito fica', 'requisitos ficam')} para depois</summary>${linhas(p.fora.map((f) => ({ id: `fo${f.id}`, nome: f.titulo, desc: f.porque })))}</details>`) : '')
      + (outras.length ? cartao(`<h3>Já havia ${conta(outras.length, 'tarefa', 'tarefas')} por começar</h3><p>Tire do caminho as que estas peças já fazem. Ficam canceladas, e podem ler-se.</p>${outras.map((t) => `<label class="marca"><input type="checkbox" ${r.trocar.has(t.id) ? 'checked' : ''} ${faz((ev) => { if (ev.target.checked) r.trocar.add(t.id); else r.trocar.delete(t.id); })} /> ${h(t.titulo)}</label>`).join('')}`) : '')
      + cartao(`<h2>Começar?</h2><p>${posso ? 'A IA começa pela primeira peça. Se ainda não houver um sítio para o código, a plataforma cria-o, privado.' : 'Só um administrador começa a construção, porque gasta a conta do Claude. As peças ficam prontas para ele.'}</p><div class="fila">${posso ? bt('Aceitar e começar a construir', guardar(true), 'p') : ''}${bt(posso ? 'Aceitar, e começar depois' : 'Aceitar as peças', guardar(false), posso ? 's' : 'p')}${bt('Juntar uma peça', () => editarPeca(r), 's')}</div><div class="elos">${elo('Dividir de outra maneira', dividirEmPecas)}${elo('Deitar fora', async () => { await mandarPecas({ accao: 'largar' }); S.pecas = null; S.ecra = null; desenhar(); })}</div>`, 'verde');
  });
}

// ---- construir -------------------------------------------------------------------------
const DE_LIGAR = ['claude', 'repositorio', 'github'];
const ondeLigar = (falta1) => (falta1 === 'github' ? ['Ligar o GitHub', () => ir({ pag: 'Definições', tab: 'Plataforma', tarefa: '' })] : falta1 === 'repositorio' ? ['Ligar um repositório', () => ir({ pag: 'Definições', tarefa: '' })] : ['Ligar o Claude', () => ir({ pag: 'Definições', tab: 'IA', tarefa: '' })]);
/** Começa, ou continua. O que falta ligar diz-se com o botão que lá leva. */
async function comecarConstrucao(tarefas1 = []) {
  avisar('A preparar tudo para começar…');
  try {
    const r = await api(`${Q()}/nova/construcao`, { method: 'POST', body: { accao: 'comecar', tarefas: tarefas1 } });
    S.d.nova = r.nova;
    esquecer('tarefas', 'projecto');
    await carregar();
    return avisar(r.aviso);
  } catch (e) {
    if (e.dados?.falta) return avisar(e.message, ondeLigar(e.dados.falta), true);
    throw e;
  }
}
const pausarConstrucao = async () => { const r = await api(`${Q()}/nova/construcao`, { method: 'POST', body: { accao: 'pausar' } }); S.d.nova = r.nova; avisar(r.aviso); desenhar(); };

// ---- confirmar, no fim -----------------------------------------------------------------
const porConfirmar = () => lista(N().cobertura).map((f, i) => ({ ...f, i })).filter((f) => !['contexto', 'depois'].includes(f.fica));
/** O que se pediu ao princípio, frase a frase, com a aplicação aberta ao lado: está lá, ou falta. */
function confirmarPedido() {
  abrirEcra('Está tudo o que pediu?', () => {
    const l = porConfirmar();
    const vistas = l.filter((f) => f.visto).length;
    const depois = lista(N().cobertura).filter((f) => f.fica === 'depois');
    const falta1 = (f) => () => { fecharEcra(); return pedirAlgo({ para: 'produto', texto: `Pedi isto, e ainda não está: ${f.frase}` }); };
    return cartao(`<h2>${vistas === l.length ? 'Está tudo visto' : `${vistas} de ${l.length} confirmadas`}</h2><p>São as suas palavras, do princípio. Abra a aplicação, experimente cada uma, e diga se está lá.</p><div class="barra" role="progressbar" aria-valuenow="${vistas}" aria-valuemin="0" aria-valuemax="${l.length}" aria-label="Confirmadas"><i style="width:${l.length ? Math.round((vistas / l.length) * 100) : 0}%"></i></div>${bt('Abrir a aplicação', verAplicacao(), 'p')}`, vistas === l.length ? 'verde' : 'ouro')
      + cartao(`<div class="w">${l.map((f) => `<div class="confere ${f.visto ? 'visto' : ''}"><p>${h(f.frase)}${f.fica === 'falta' ? '<br><span class="e av">Nenhuma peça o fez</span>' : ''}</p><div class="fila junta">${f.visto ? '<span class="e ok">Está lá</span>' + bt('Afinal não', () => mudar('frase_vista', { i: f.i, visto: false }, { calado: true })) : bt('Está lá', () => mudar('frase_vista', { i: f.i }, { calado: true })) + bt('Falta', falta1(f))}</div></div>`).join('')}</div>`)
      + (depois.length ? cartao(`<h3>Ficou para depois</h3><div class="w">${depois.map((f) => linhaSimples(h(f.frase), 'Pedir agora', falta1(f), f.porque)).join('')}</div>`, 'junto') : '')
      + cartao(`<div class="fila">${bt('Publicar', () => ir({ pag: 'Publicar', tarefa: '' }), vistas === l.length ? 'p' : 's')}${bt('Mostrar a alguém', mostrarAlguem, 's')}${bt('Voltar', fecharEcra, 's')}</div>`);
  });
}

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
  if (N().pecas) return cartao(`<p class="m">O próximo passo é seu</p><h2>A IA dividiu o projecto em ${conta(N().pecas.pecas.length, 'peça', 'peças')}</h2><p>Leia-as, mude o que quiser, e aceite. Depois constrói-as uma a uma.</p><div class="fila">${bt('Ver as peças', verPecas, 'p')}</div>`, 'passo ouro');
  if (!o.pecas.length) {
    // O que já espera por uma pessoa, ou está a andar, vem antes de propor trabalho novo.
    if (resto.some((t) => ['you', 'ai'].includes(TaskState.laneOf(t)))) return '';
    const l = prontasAConstruir(resto);
    const antigas = deModelo().length;
    if (l.length > 1) return cartao(`<p class="m">O próximo passo</p><h2>${l.length} tarefas por começar</h2><p>A IA faz uma de cada vez, e pára em cada uma para você experimentar.</p><div class="fila">${bt(`Construir as ${l.length}, por ordem`, () => comecarConstrucao(l.map((t) => t.id)), 'p')}${temQueDividir() ? bt('Dividir o projecto em peças', dividirEmPecas, 's') : ''}${pedir1}</div>`, 'passo ouro');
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
  const pediu = porConfirmar();
  const porVer1 = pediu.filter((f) => !f.visto).length;
  const pausa = ligada1 ? bt('Pausar', pausarConstrucao, 's') : '';
  const [cls, topo, titulo, texto1, botoes] = o.acabou
    ? ['verde', '', 'As peças estão todas feitas', porVer1 ? 'Falta uma coisa: confirmar, com a aplicação aberta, que está lá tudo o que pediu.' : 'Já pode mostrá-la, ou publicá-la.', `${porVer1 ? bt('Confirmar o que pedi', confirmarPedido, 'p') : bt('Publicar', () => ir({ pag: 'Publicar', tarefa: '' }), 'p')}${abrir1}${bt('Mostrar a alguém', mostrarAlguem, 's')}`]
    : v ? [e.presa ? 'laranja' : 'ouro', 'O próximo passo é seu', v.title, e.frase, `${bt(e.botao, () => abrirTrabalho(v), 'p')}${ligada1 ? pausa : continuar('s')}${abrir1}`]
      : !ligada1 && c.motivo ? ['laranja', '', 'A construção parou', c.motivo, `${DE_LIGAR.includes(c.falta) ? bt(ondeLigar(c.falta)[0], ondeLigar(c.falta)[1], 'p') : ''}${bt('Tentar outra vez', () => comecarConstrucao(), DE_LIGAR.includes(c.falta) ? 's' : 'p')}${abrir1}`]
        : presa ? ['laranja', 'O próximo passo é seu', presa.title, `A IA tentou duas vezes e não acabou. ${lista(presa.runs).at(-1)?.error || 'Veja o que aconteceu, ou mude o pedido.'}`, `${bt('Ver o que aconteceu', () => abrirTrabalho(presa), 'p')}${ligada1 ? pausa : continuar('s')}${abrir1}`]
          : anda ? ['', '', 'A IA está a construir. Não precisa de fazer nada.', `Agora: ${anda.title}. Costuma levar entre cinco e vinte minutos. Pode sair desta página: aparece em Hoje quando precisar de si.`, `${bt('Ver o que está a fazer', () => abrirTrabalho(anda), 's')}${ligada1 ? pausa : continuar('s')}${abrir1}`]
            : ligada1 ? ['', '', 'A começar a peça seguinte', 'Costuma demorar menos de um minuto.', `${pausa}${abrir1}`]
              : ['ouro', 'O próximo passo', o.feitas.length ? 'Continuar a construir' : 'Começar a construir', `A IA faz as peças por ordem. Pára em cada uma para você experimentar, e só entra no projecto o que você juntar.`, `${continuar('p')}${abrir1}`];
  return cartao(`${topo ? `<p class="m">${topo}</p>` : ''}<h2>${h(curto(titulo, 140))}</h2><p>${h(texto1)}</p><div class="fila">${botoes}</div>`, `passo ${cls}`)
    + cartao(`<div class="fila entre"><h3>${o.feitas.length} de ${conta(o.pecas.length, 'peça feita', 'peças feitas')}</h3>${ligada1 ? '<span class="e ok">A construir sozinha</span>' : ''}</div><div class="barra" role="progressbar" aria-valuenow="${o.feitas.length}" aria-valuemin="0" aria-valuemax="${o.pecas.length}" aria-label="Peças feitas"><i style="width:${Math.round((o.feitas.length / o.pecas.length) * 100)}%"></i></div>${listaPecas(o)}<div class="elos">${elo('Pedir uma mudança', pedirMudanca)}${pediu.length && !o.acabou ? elo('O que pediu, e em que peça está', confirmarPedido) : ''}${N().ideia ? elo('O que contou', verIdeia) : ''}${o.feitas.length ? elo('Descarregar a aplicação', descarregarApp()) + elo('Mostrar a alguém', mostrarAlguem) : ''}${lista(N().partes).length ? elo('Dividir o que falta', dividirEmPecas) : ''}${resto.some((t) => prontasAConstruir([t]).length) ? elo('Juntar as outras tarefas à lista', () => comecarConstrucao(prontasAConstruir(resto).map((t) => t.id))) : ''}</div>`, 'completo');
}

// ---- o caminho, em Hoje ----------------------------------------------------------------
/** Da ideia às pessoas, em cinco passos. Só o passo em que se está tem um botão. */
function oCaminho() {
  const o = aConstrucao();
  const temIdeia = !porComecar() && (requisitos().length > 0 || lista(N().partes).length > 0 || lista(N().regrasTodas).length > 0);
  const alguma = o.pecas.length > 0 || lista(S.d.tarefas).some((t) => t.change?.status === 'merged' || (t.status === 'completed' && t.runs?.length));
  const publicada = N().publicacoes.some((p) => p.ambiente === 'producao');
  const trabalho = () => ir({ pag: 'Trabalho', tarefa: '', vista: 'guiado' });
  const pct = oPacote();
  const escreve = pct?.estado === 'a_fazer' && !pacoteParou();
  if (escreve) seguirPacote();
  return [
    { nome: 'A ideia', ok: temIdeia && !pct, titulo: !pct ? 'Conte o que quer' : escreve ? 'A IA está a escrever o seu projecto' : 'A IA escreveu o projecto. Leia, e diga se está bem.', texto: !pct ? 'Escreva como falaria com um colega. A IA escreve uma primeira versão de tudo, corta em peças e constrói.' : escreve ? `Está em: ${pct.passo === 'pesquisa' ? 'ver como os outros fazem' : nomePasso(pct.passo).toLowerCase()}. Demora poucos minutos, e pode sair daqui.` : 'Só lhe mostra primeiro o que adivinhou ou acrescentou.', botao: !pct ? 'Contar o que quero' : escreve ? 'Ver como vai' : 'Ler o que escreveu', fazer: () => (pct ? rever() : preencher()), calmo: escreve },
    { nome: 'As peças', ok: o.pecas.length > 0, titulo: N().pecas ? 'As peças estão cortadas. Falta o seu sim.' : 'Cortar em peças', texto: N().pecas ? 'Leia-as, mude o que quiser, e comece a construir.' : 'A IA corta o projecto em partes pequenas, que se constroem e experimentam uma a uma.', botao: N().pecas ? 'Ver as peças' : 'Cortar em peças', fazer: () => (N().pecas ? verPecas() : proporPecas()) },
    { nome: 'Construir', ok: o.acabou, titulo: o.paraVer.length ? `${conta(o.paraVer.length, 'peça espera', 'peças esperam')} por si` : N().construcao?.estado === 'ligada' ? 'A IA está a construir' : 'Construir', texto: `${o.feitas.length} de ${conta(o.pecas.length, 'peça feita', 'peças feitas')}.${N().construcao?.motivo && N().construcao.estado !== 'ligada' ? ` Parou: ${N().construcao.motivo}` : o.paraVer.length ? ' Abra, experimente e junte.' : ''}`, botao: o.paraVer.length ? 'Ver e experimentar' : 'Abrir o trabalho', fazer: () => (o.paraVer.length === 1 ? abrirTrabalho(o.paraVer[0]) : trabalho()) },
    { nome: 'Publicar', ok: publicada, titulo: porConfirmar().some((f) => !f.visto) ? 'Está tudo o que pediu?' : 'Pôr nas mãos de quem usa', texto: porConfirmar().some((f) => !f.visto) ? 'As peças estão feitas. Abra a aplicação e confirme, frase a frase, o que pediu ao princípio.' : 'Mostre-a com uma ligação, ou publique-a: primeiro em teste, depois para as pessoas.', botao: porConfirmar().some((f) => !f.visto) ? 'Confirmar o que pedi' : 'Publicar', fazer: () => (porConfirmar().some((f) => !f.visto) ? confirmarPedido() : ir({ pag: 'Publicar' })) },
    { nome: 'Melhorar', ok: false, titulo: 'Já está a ser usada', texto: 'Peça a próxima mudança, ou registe o que correu mal.', botao: 'Pedir uma mudança', fazer: pedirMudanca },
  ].map((p, i, l) => ({ ...p, ok: p.ok || (i === 1 && alguma) || (i === 0 && alguma), agora: false, alguma, i, l }));
}
function cartaoCaminho() {
  if (S.sub || !S.d.tarefas) return '';
  const l = oCaminho();
  const k = Math.max(0, l.findIndex((p) => !p.ok));
  const p = l[k];
  const o = aConstrucao();
  const anda = p.calmo || (p.nome === 'Construir' && N().construcao?.estado === 'ligada' && !o.paraVer.length);
  const jaAbre = o.feitas.length > 0;
  return cartao(`<ol class="caminho" aria-label="Da ideia às pessoas">${l.map((x, i) => `<li class="${i < k ? 'ok' : i === k ? 'agora' : ''}" ${i === k ? 'aria-current="step"' : ''}><span class="num">${i < k ? '✓' : i + 1}</span>${x.nome}</li>`).join('')}</ol><h2>${h(p.titulo)}</h2><p>${h(p.texto)}</p><div class="fila">${bt(p.botao, p.fazer, anda ? 's' : 'p')}${jaAbre ? bt('Abrir a aplicação', verAplicacao(), 's') : ''}${p.nome === 'A ideia' && !oPacote() ? bt('Responder eu, pergunta a pergunta', () => ir({ pag: 'Canvas', vista: 'guiado' }), 's') : ''}</div>`, `passo ${anda ? '' : 'ouro'}`);
}
