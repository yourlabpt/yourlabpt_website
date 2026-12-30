/**
 * Nova plataforma: sincronizar o repositório. Um pedido só, com três momentos: ler tudo (documentos e
 * código), ver o que mudou, e dizer sim. A leitura é do servidor (lib/sincronizar.js); aqui mostra-se.
 */
/* eslint-disable no-unused-vars, no-undef */
let sincA = false; // a decorrer
const leituraNova = () => { const l = S.d.leitura; return l && !l.nada && lista(l.ficheiros).length ? l : null; };
/** «sincroniza o repositório», «lê o código outra vez»: escrito em qualquer caixa de pedido, é este botão. */
const pedeSincronizar = (t) => /^\W*(por favor[, ]*)?(podes |pode )?(sincroni[sz]\w*|(re)?l[eê]r?|analis\w+|actualiz\w+|atualiz\w+|examin\w+|scan|sync)(?=\s)[^.?!\n]{0,40}\b(reposit[oó]rio|repo|c[oó]digo todo|c[oó]digo inteiro)\b[^\n]{0,60}$/i.test(String(t || '').trim());

async function sincronizar({ outraVez = false, ia = true } = {}) {
  if (!ligada()) throw new Error('Ligue primeiro um repositório, em Definições.');
  if (sincA) { avisar('Já estou a ler o repositório. Aviso quando acabar.'); return; }
  sincA = true;
  const pid = S.pid;
  avisar('A ler o repositório: os documentos, o código, e quem usa quem. Pode continuar a trabalhar.');
  desenhar();
  try {
    const { leitura } = await api(`/${encodeURIComponent(pid)}/nova/sincronizar`, { method: 'POST', body: { outraVez, ia } });
    if (pid !== S.pid) return;
    S.d.leitura = leitura;
    esquecer('pasta', 'projecto', 'decisoes', 'deriva', 'acerto', 'codigo', 'historico');
    await carregar();
    if (leitura.nada) avisar(leitura.igual ? 'Repositório lido. Nada mudou no código desde a última vez.' : 'Repositório lido. O desenho diz o mesmo que o código.', ['Ver a leitura', () => verLeitura()]);
    else { avisar('Repositório lido. Veja o que mudou.'); verLeitura(); }
  } finally { sincA = false; desenhar(); }
}

/** Uma linha onde o desenho se vê: há uma leitura à espera de um sim. */
function linhaLeitura() {
  if (N().cliente || S.sub) return '';
  if (sincA) return '<section class="b" role="status"><h2>A ler o repositório…</h2><p class="m">Os documentos, o código, e quem usa quem. Pode continuar a trabalhar.</p></section>';
  const l = leituraNova();
  if (!l || S.leituraNao === l.em) return '';
  return `<section class="b" role="status"><h2>O código diz mais do que o desenho</h2><p>${h(dizerMudou(l.mudou))}</p><div class="fila">${bt('Ver o que mudou', verLeitura, 's')}${bt('Agora não', () => { S.leituraNao = l.em; desenhar(); })}</div></section>`;
}
const dizerMudou = (m) => { const t = [m.entram.length && `${conta(m.entram.length, 'parte entra', 'partes entram')}`, m.saem.length && `${conta(m.saem.length, 'sai', 'saem')}`, m.mudam.length && `${conta(m.mudam.length, 'tem outro código', 'têm outro código')}`, ].filter(Boolean); const s = [m.setas.entram && conta(m.setas.entram, 'ligação nova', 'ligações novas'), m.setas.saem && conta(m.setas.saem, 'ligação que já não existe', 'ligações que já não existem')].filter(Boolean); const cima = (x) => `${eMais(x).replace(/^./, (c) => c.toUpperCase())}.`; return [t.length && cima(t), s.length && `${t.length ? 'E há ' : 'Há '}${eMais(s)}.`].filter(Boolean).join(' ') || 'O desenho e o código dizem o mesmo.'; };

/** A leitura inteira: o que muda, o que o código é, o que cumpre o quê, e o que vai custar. */
async function verLeitura() {
  if (S.d.leitura === undefined) await ler('leitura');
  if (!S.d.leitura) throw new Error('Ainda não se leu o código deste projecto. Carregue em «Sincronizar o repositório».');
  abrirEcra('O que o código diz', () => {
    const l = S.d.leitura; const c = l.contas; const novo = leituraNova();
    const porOnde = (xs) => { const g = new Map(); for (const x of xs) g.set(x.onde, [...(g.get(x.onde) || []), x]); return [...g].map(([o, v]) => `<p><b>${h(o)}:</b> ${v.map((x) => h(x.nome)).join(', ')}</p>`).join(''); };
    const mudou = novo ? [['Entram', l.mudou.entram], ['Saem', l.mudou.saem], ['Têm outro código', l.mudou.mudam]].filter(([, v]) => v.length).map(([t, v]) => `<h3>${t}</h3>${porOnde(v)}`).join('') : '';
    const topo = cartao(`<p>${h(`${conta(c.ficheiros, 'ficheiro', 'ficheiros')} de código, ${c.linhas.toLocaleString('pt-PT')} linhas, ${conta(c.rotas, 'rota', 'rotas')}${c.tabelas ? `, ${conta(c.tabelas, 'tabela', 'tabelas')}` : ''}.`)} ${h(dizerMudou(l.mudou))}</p>
<p class="m">Lido ${h(quandoHora(l.lido || l.em))}. ${l.ia.usada ? `A IA deu nome só ao que é novo${l.ia.arrumados ? `, e arrumou ${conta(l.ia.arrumados, 'ficheiro sem dono', 'ficheiros sem dono')}` : ''}. Os números contam-se no código.` : l.ia.erro ? 'A IA não respondeu: as partes novas têm o nome da pasta. Os números contam-se no código.' : 'Os números contam-se no código.'}</p>
<div class="fila">${novo ? bt('Usar este desenho', usarLeitura, 'p') : ''}${bt('Sincronizar outra vez', () => sincronizar({ outraVez: true }), 's')}${novo ? bt('Ler a página inteira', verEstadoActual, 'k') : ''}</div>
${novo ? `<p class="m">Vai para o repositório: ${l.ficheiros.map((f) => h(f.split('/').pop())).join(', ')}. O desenho de agora fica em Versões.</p>` : ''}`, novo ? 'foco' : '');
    const custa = l.dificuldades.length ? cartao(`<h2>O que vai custar a mudar</h2><div class="w">${l.dificuldades.map((d) => `<p class="r">${h(d.frase)}</p>`).join('')}</div>`) : '';
    const cumpre = l.areas.length ? cartao(`<h2>O que se promete, e onde está</h2><div class="tabela"><table><thead><tr><th scope="col">Área</th><th scope="col">Parte que a cumpre</th><th scope="col">Com código</th></tr></thead><tbody>${l.areas.map((a) => `<tr><th scope="row">${h(a.nome)}</th><td>${a.partes.length ? h(a.partes.map((p) => p.nome).join(', ')) : '<span class="e av">Por encontrar</span>'}</td><td>${a.com} de ${a.total}</td></tr>`).join('')}</tbody></table></div><p class="m">«Com código» quer dizer que o nome escrito no requisito existe no código, e não que alguém o experimentou.</p>`) : cartao('<h2>O que se promete, e onde está</h2><p class="m">Ainda não há requisitos por áreas no repositório. Quando houver, vê-se aqui que parte cumpre cada um.</p>');
    const partes = l.aplicacoes.map((a) => `<details class="dobra"${l.aplicacoes.length < 3 ? ' open' : ''}><summary>${h(a.nome)}: ${a.partes.length ? conta(a.partes.length, 'parte', 'partes') : conta(a.ficheiros, 'ficheiro', 'ficheiros')}</summary>${a.partes.length ? `<div class="w">${[...a.partes].sort((x, y) => y.linhas - x.linhas).map((p) => `<p class="r"><b>${h(p.nome)}</b> <span class="m">${h([p.frase, conta(p.ficheiros, 'ficheiro', 'ficheiros'), p.rotas && conta(p.rotas, 'rota', 'rotas'), p.tabelas && conta(p.tabelas, 'tabela', 'tabelas')].filter(Boolean).join(', '))}</span></p>`).join('')}</div>` : ''}</details>`).join('');
    const fora = l.fora.length ? `<h3>Serviços de fora</h3><p>${l.fora.map((f) => h(f.nome)).join(', ')}</p>` : '';
    const duvida = l.porConfirmar.length ? cartao(`<h2>Ligações que o código não mostra</h2><p class="m">Ficam no desenho, porque podem ser verdade: há partes que se encontram por um objecto que passa de mão em mão.</p><p>${l.porConfirmar.map((x) => h(`${x.de} e ${x.para}`)).join('; ')}.</p>`) : '';
    return topo + (mudou ? cartao(`<h2>O que muda no desenho</h2>${mudou}`) : '') + custa + cumpre + cartao(`<h2>As partes</h2>${partes}${fora}`) + duvida;
  });
}
async function usarLeitura() {
  avisar('A escrever no repositório…');
  const r = await api(`${Q()}/nova/sincronizar/usar`, { method: 'POST', body: { em: S.d.leitura.em } });
  S.d.nova = r.nova; S.d.leitura = r.leitura; mesaAberta = null;
  esquecer('pasta', 'projecto', 'acerto', 'deriva', 'codigo', 'historico');
  fecharEcra();
  await carregar();
  await ir({ pag: 'Desenho', vista: 'guiado' });
  avisar(r.aviso, ['Ver as versões', () => ir({ pag: 'Desenho', vista: 'tudo', tab: 'Versões' })]);
}
/** Uma página simples, dos ficheiros que a plataforma escreve: títulos, listas, tabelas não. */
const paginaDeTexto = (t) => { const linha1 = (x) => h(x).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'); let lst = false; const out = []; for (const x of String(t).split('\n')) { const m = x.match(/^(#{1,3})\s+(.*)$/); const li = x.match(/^- (.*)$/); if (lst && !li) { out.push('</ul>'); lst = false; } if (m) out.push(`<h${m[1].length + 1}>${linha1(m[2])}</h${m[1].length + 1}>`); else if (li) { if (!lst) { out.push('<ul>'); lst = true; } out.push(`<li>${linha1(li[1])}</li>`); } else if (x.trim()) out.push(`<p>${linha1(x)}</p>`); } if (lst) out.push('</ul>'); return out.join(''); };
async function verEstadoActual() {
  const { ficheiro } = await api(`${Q()}/nova/sincronizar?ficheiro=${encodeURIComponent('docs/estado-actual.md')}`);
  if (!ficheiro) throw new Error('Esta leitura já foi usada: a página está em docs/estado-actual.md, no repositório.');
  abrirEcra('O estado actual, por palavras', () => cartao(`<div class="lido">${paginaDeTexto(ficheiro.content)}</div>`) + `<div class="fila">${bt('Voltar ao que mudou', verLeitura, 's')}</div>`);
}
