/**
 * Nova plataforma, Caderno: como cada folha se vê, e no que se mexe. A resposta é o sítio onde a coisa está:
 * uma regra em «Nunca muda» está decidida por lá estar. Por isso há poucos botões, e cada folha tem a forma
 * do que se decide nela: zonas, uma tabela, números dentro da frase, ou o próprio desenho.
 *
 * Um cartão fechado só se lê; um toque abre-o ali, com o que se pode escrever e as mesmas zonas por palavras.
 * É esse o caminho de quem não arrasta. Os gestos estão em maos-caderno.js, e o que guarda em decidir.js.
 */
/* eslint-disable no-unused-vars, no-undef */
const largoCad = () => matchMedia('(min-width:900px)').matches;
/** Um cartão de cada vez: no telemóvel, e sempre que o cliente está a olhar. */
const emCartoes = () => comCliente() || !largoCad();
/** O que se faz com as mãos em cada forma de folha. Lê-se no «?», e em mais lado nenhum. */
const COMO_CAD = {
  zonas: ['Arraste cada cartão para onde pertence. Um toque abre-o, para escrever por cima ou escolher o sítio.', 'Deslize o cartão: para a direita, para a esquerda ou para baixo. As palavras por baixo fazem o mesmo.'],
  pagina: ['Toque no texto e escreva por cima. A bola ao lado diz que está certo.'], ordem: ['Arraste as linhas até a mais importante ficar em cima. Com o teclado, as setas fazem o mesmo.'],
  volta: ['Arraste cada um para o seu lado. Largue em baixo quem não entra.', 'Toque em quem não está certo. O resto confirma-se de uma vez.'], percurso: ['Arraste um passo para outra pessoa, ou para outra altura. O «+» entre dois passos junta um no meio.', 'Toque num passo para o mudar. O resto confirma-se de uma vez.'],
  numeros: ['Arraste o número para o lado, ou toque-lhe para ver a escala. A palavra a seguir diz quem o pode mudar.'], escolha: ['Toque na resposta que vale, ou escreva outra.'],
  estados: ['Toque numa caixa para lhe mudar o nome, ou numa seta para dizer quem a faz andar. Arraste de uma caixa para outra, ou para o vazio, e nasce uma seta.'], acessos: ['Cada toque muda a casa: gere, vê, só o seu, não.'],
  marcos: ['Arraste uma entrega para outra fase. Um toque abre-a, para a tirar ou mudar de fase.'], perguntas: ['Escreva a resposta por baixo da pergunta.'],
};
const NOME_UMA_VEZ = { pagina: 'O que já está escrito está certo', numeros: 'Os valores do plano estão certos', acessos: 'A tabela está certa', percurso: 'O percurso está certo', volta: 'Está certo assim', estados: 'Os desenhos estão certos', marcos: 'As fases estão certas' };
const nVezes = (n) => (n === 1 ? 'a que' : `as ${n} que`);
const umaVez = (c, f) => { const l = KD.deUmaVez(c, f.id); return l.length ? `<button type="button" class="s cd-certo" data-cd="umavez:">${icone('certo')}${NOME_UMA_VEZ[f.id] || `${l.length === 1 ? 'Fica' : 'Ficam'} ${nVezes(l.length)} já ${l.length === 1 ? 'estava dita' : 'estavam ditas'}`}</button>` : ''; };
const tickCad = (c, m) => `<button type="button" class="cd-tick" data-cd="marca:${m}" aria-pressed="${c.marca === m || (m === 'certo' && c.marca === 'muda')}" aria-label="Está certo: ${h(c.titulo)}">${icone('certo')}</button>`;

/** Uma ideia da IA só é proposta até alguém lhe responder. */
const proposta = (c) => c.de === 'proposta' && !KD.decidida(c);
/** Uma proposta que o plano já trazia não é uma ideia da IA: diz-se de quem é. */
const dizProposta = (c) => (c.noPlano ? 'O plano propõe' : 'Ideia da IA');

// ---- as peças de um cartão ------------------------------------------------------------------------
const chipCad = (k, v, on, plano) => `<button type="button" class="cd-op ${plano ? 'plano' : ''}" data-cd="${k}:${h(v)}" aria-pressed="${on}">${h(v)}</button>`;
function opcoesDe(c) {
  const f = KD.folha(c.folha);
  const l = [...lista(f.fixas), ...c.opcoes.filter((o) => !lista(f.fixas).includes(o))];
  return l.map((o) => chipCad('escolha', o, c.escolha.includes(o), c.plano.includes(o))).join('');
}
/** Um campo só leva o nome por cima quando já tem texto: vazio, o nome está lá dentro. */
const campoCad = (k, v, rotulo, por = 'cdv') => `<label class="cd-campo ${k === 'outro' ? 'curto' : ''}">${v && k !== 'outro' ? `<span>${h(rotulo)}</span>` : ''}<textarea rows="1" data-${por}="${k}" aria-label="${h(rotulo)}" placeholder="${h(rotulo)}${/[.…?]$/.test(rotulo) ? '' : '…'}">${h(v)}</textarea></label>`;
function notasDe(c, id) {
  return c.notas.filter((n) => n.caixa === id && !(comCliente() && n.privada)).map(notasUma).join('');
}
const notasUma = (n) => `<button type="button" class="cd-nota ${n.tipo}" data-cd="nota:${h(n.id)}">${n.tipo === 'nota' ? '' : `<b>${h(KD.TIPOS_NOTA.find(([k]) => k === n.tipo)[1])}</b>`}${n.privada ? ' <i>só da equipa</i>' : ''}<span>${h(n.texto)}</span><small>${n.cliente ? 'O cliente: ' : ''}${h(n.por)}</small></button>`;
/** Uma nota escreve-se ali mesmo. `n`: a que se está a mudar. */
function novaNotaDe(n = null) {
  return `<div class="cd-notar" data-notar="${h(n?.id || '')}"><textarea rows="2" data-nota placeholder="Escreva à vontade. A IA lê as notas com as respostas." aria-label="Nota">${h(n?.texto || '')}</textarea><div class="cd-ops">${KD.TIPOS_NOTA.map(([k, t]) => `<button type="button" class="cd-op" data-cd="tipo:${k}" aria-pressed="${(n?.tipo || 'nota') === k}">${t}</button>`).join('')}${veioCliente() || S.reuniao ? '' : `<button type="button" class="cd-op" data-cd="privada:" aria-pressed="${Boolean(n?.privada)}">Só a equipa vê</button>`}</div><div class="fila junta"><button type="button" class="s" data-cd="guardarnota:">Guardar</button>${n && !veioCliente() ? '<button type="button" class="k" data-cd="apagarnota:">Apagar</button>' : ''}<button type="button" class="k" data-cd="largarnota:">Cancelar</button></div></div>`;
}
/**
 * O que se pode escrever num cartão aberto: os campos da folha, ali mesmo, estejam por decidir ou não. Fica de fora o
 * que o cartão já tem de outra forma: o nome em cima, quem faz um passo, o que uma fase entrega.
 */
const JA_NO_CARTAO = { percurso: ['quem'], marcos: ['opcoes', 'feito'], volta: ['tipo'], estados: ['passos'] };
const camposDoCartao = (f) => f.campos.filter((k) => !['titulo', 'plano', 'opcoes', 'passos', 'tipo'].includes(k) && !lista(JA_NO_CARTAO[f.id]).includes(k));
function camposCad(c, f) {
  const quem = (v) => `<div class="cd-ops cd-quem" role="group" aria-label="Quem">${lista(oCaderno().personas).filter((p) => p.toLowerCase() !== String(v || '').toLowerCase()).map((p) => chipCad('quem', p, false)).join('')}</div>`;
  const campos = camposDoCartao(f).map((k) => `${campoCad(k, c[k], KD.nomeCampo(f.id, k), 'ed')}${k === 'quem' && f.id !== 'guarda' ? quem(c.quem) : ''}`).join('');
  const temOpcoes = f.campos.includes('opcoes') && f.id !== 'marcos';
  return `${campos}${temOpcoes ? `<label class="cd-campo"><span>${h(f.rotuloOpcoes ? `${f.rotuloOpcoes}, um por linha` : KD.nomeCampo(f.id, 'opcoes'))}</span><textarea rows="1" data-ed="opcoes" placeholder="Uma por linha…">${h(c.opcoes.join('\n'))}</textarea></label>` : ''}`;
}
/** Quem não é cliente escreve no próprio cartão. No baralho, só depois de tocar em «Mudar»: ali o cartão desliza. */
const escreveNo = (c, carta = false) => !ehCliente() && (!carta || CD.aberta === c.id);
const SEM_ARRASTAR = ['choques', 'abertas', 'perguntas', 'numeros', 'guarda', 'acessos'];
/** Num cartão aberto, o que serve em qualquer folha: as notas, a ordem de quem não se arrasta, e apagar. */
const peCad = (k, c) => `${notasDe(k, c.id)}${CD.nota === c.id ? novaNotaDe() : `<div class="ct-pe"><button type="button" class="cd-mais" data-cd="notar:">+ Nota</button>${ehCliente() || c.folha === 'pagina' ? '' : `${SEM_ARRASTAR.includes(c.folha) ? '<button type="button" class="cd-mais" data-cd="ordem:-1" aria-label="Pôr antes">↑</button><button type="button" class="cd-mais" data-cd="ordem:1" aria-label="Pôr depois">↓</button>' : ''}<button type="button" class="cd-mais" data-cd="apagar:">Apagar</button>`}<button type="button" class="cd-mais forte" data-cd="fechar:">Pronto</button></div>`}`;
const quantasNotas = (k, c) => { const n = k.notas.filter((x) => x.caixa === c.id && !(comCliente() && x.privada)).length; return n ? `<span class="ct-n">${conta(n, 'nota', 'notas')}</span>` : ''; };
/** O título escreve-se no próprio sítio: por cima do que o plano dizia, ou de vez quando a caixa é nossa. */
function tituloCad(c, f) {
  if (f.porCima && (c.de !== 'nova' || ehCliente())) return `<textarea class="ct-t" rows="1" data-cdv="resposta" data-por="${h(c.titulo)}" aria-label="${h(KD.nomeCampo(f.id, 'titulo'))}">${h(KD.valor(c))}</textarea>${c.resposta && c.resposta !== c.titulo ? `<p class="m"><s>${h(c.titulo)}</s></p>` : ''}`;
  return ehCliente() ? `<h3>${h(c.titulo)}</h3>` : `<textarea class="ct-t" rows="1" data-ed="titulo" aria-label="${h(KD.nomeCampo(f.id, 'titulo'))}">${h(c.titulo)}</textarea>`;
}
const ese = (c) => (c.ese ? `<p class="ct-se"><b>E se</b> ${h(c.ese.replace(/^e se\s+/i, ''))}</p>` : '');
/** O que se lê num cartão além do título. */
const pormenores = (c, f, curtoSim) => [
  c.texto && `<p class="${curtoSim ? 'ct-2' : ''}">${KD.nomeCampo(f.id, 'texto') !== 'Em mais palavras' ? `<b>${h(KD.nomeCampo(f.id, 'texto'))}</b> ` : ''}${h(c.texto)}</p>`,
  c.contra && `<p class="${curtoSim ? 'ct-2' : ''}"><b>${h(KD.nomeCampo(f.id, 'contra'))}</b> ${h(c.contra)}</p>`,
  c.passa && f.id === 'volta' && `<p class="m">${c.tipo === 'pessoa' ? '→' : '←'} ${h(c.passa)}</p>`,
  c.feito && !(curtoSim && c.ese) && `<p class="${curtoSim ? 'ct-2' : ''}"><b>${f.id === 'marcos' ? 'Pronto quando' : 'Feito quando'}</b> ${h(c.feito)}</p>`,
  !curtoSim && c.pesa && `<p class="m">O que pesa: ${h(c.pesa)}</p>`, c.dono && `<p class="m">Quem decide: ${h(c.dono)}</p>`, !curtoSim && c.pede && `<p class="m">Pedem-no: ${h(c.pede)}</p>`,
  !curtoSim && c.porque && c.de === 'proposta' && !comCliente() && `<p class="m">Porquê: ${h(c.porque)}</p>`,
].filter(Boolean).join('');
/** As mesmas zonas, por palavras: o caminho de quem não arrasta. */
const zonasPorPalavras = (c, f) => { const z = zonasDe(f).filter((x) => x.k !== 'marca:'); const s = saiDe(f); return `<div class="cd-marcas" role="group" aria-label="Onde fica ${h(c.codigo)}">${[...z, ...(s ? [s] : [])].filter((x) => !(ehCliente() && x.k.startsWith('tipo:'))).map((x) => `<button type="button" data-cd="zona:${x.k}" aria-pressed="${x.tem(c)}">${h(x.nome)}</button>`).join('')}</div>`; };
/**
 * Um cartão. Fechado, é uma coisa só: lê-se, arrasta-se, ou abre-se com um toque. `carta`: o do baralho, sempre
 * aberto e sem as zonas, que estão por baixo.
 */
function cartaoCad(c, { carta = false } = {}) {
  const k = oCaderno();
  const f = KD.folha(c.folha);
  const aberto = carta || CD.aberta === c.id;
  const cls = `ct ${carta ? 'carta' : ''} ${aberto ? 'aberto' : ''} ${proposta(c) ? 'prop' : ''} ${KD.decidida(c) ? '' : 'por'} ${COR_QUEM(k, c.quem)}`;
  const cimo = `<span class="ct-cod"><b class="cod">${h(c.codigo)}</b>${c.quem && f.id !== 'guarda' ? `<span class="quem">${h(c.quem)}</span>` : ''}${proposta(c) ? `<span>${dizProposta(c)}</span>` : ''}${aberto ? '' : quantasNotas(k, c)}</span>`;
  if (!aberto) {
    const e = KD.escolhas(c).join(', ');
    const diz = f.id === 'regras' && e ? `<p class="ct-diz">Só a muda: <b>${h(e)}</b></p>` : f.id === 'falhas' && KD.valor(c) ? (e || c.resposta ? `<p class="ct-diz"><b>${h([e, c.resposta].filter(Boolean).join('. '))}</b></p>` : '<p class="ct-falta">O que se faz?</p>') : '';
    const responde = c.ese ? `${ese(c)}${c.resposta ? `<p class="ct-diz"><b>${h(c.resposta)}</b></p>` : c.marca === 'fica' ? '<p class="ct-falta">Falta responder</p>' : ''}` : f.id === 'medidas' ? (c.resposta ? `<p class="ct-diz">Conta-se: <b>${h(c.resposta)}</b></p>` : c.marca === 'fica' ? '<p class="ct-falta">Como se conta?</p>' : '') : c.resposta && !f.porCima && f.id !== 'falhas' ? `<p class="ct-diz"><b>${h(c.resposta)}</b></p>` : '';
    return `<article class="${cls}" data-cx="${h(c.id)}"><div class="ct-c" role="button" tabindex="0" aria-expanded="false" data-cd="abrir:">${cimo}<h3>${h(KD.valor(c))}</h3>${pormenores(c, f, true)}${diz}${responde}</div>${f.ver === 'volta' && !KD.decidida(c) ? tickCad(c, 'fica') : ''}</article>`;
  }
  const edita = escreveNo(c, carta);
  const temOutro = ['falhas', 'regras', 'abertas', 'choques'].includes(f.id);
  const ops = (c.opcoes.length || temOutro) && !['guarda', 'marcos'].includes(f.id) ? `<div class="cd-ops" role="group" aria-label="${h(f.rotuloOpcoes || 'Respostas')}">${f.rotuloOpcoes ? `<span class="m">${h(f.rotuloOpcoes)}</span>` : ''}${opcoesDe(c)}${temOutro ? campoCad('outro', c.outro, f.id === 'regras' ? 'Outra pessoa' : 'Outra') : ''}</div>` : '';
  const quemE = f.id === 'percurso' && !ehCliente() ? `<div class="cd-ops" role="group" aria-label="Quem faz">${KD.pessoasDoPercurso(k).map((p) => chipCad('quem', p, p === c.quem)).join('')}</div>` : '';
  const responde = f.porCima || ['volta', 'percurso', 'depois', 'marcos', 'qualidades'].includes(f.id) ? '' : campoCad('resposta', c.resposta, f.rotuloResposta || (c.ese ? 'A vossa resposta' : 'Por palavras'));
  const marcos = f.id === 'marcos' ? `${ehCliente() ? '' : campoCad('feito', c.feito, 'Pronto quando', 'ed')}${campoCad('outro', c.outro, 'Semanas')}` : '';
  const comZonas = !carta && !['choques', 'abertas', 'guarda', 'perguntas', 'qualidades', 'numeros', 'pagina', 'acessos', 'estados'].includes(f.id);
  return `<article class="${cls}" data-cx="${h(c.id)}"><div class="ct-c">${cimo}${carta && escreveNo(c) && !edita ? `<h3>${h(KD.valor(c))}</h3>` : tituloCad(c, f)}${edita ? `${camposCad(c, f)}${c.porque && c.de === 'proposta' && !comCliente() ? `<p class="m">Porquê: ${h(c.porque)}</p>` : ''}` : `${pormenores(f.id === 'marcos' ? { ...c, feito: ehCliente() ? c.feito : '' } : c, f, false)}${ese(c)}`}${ops}${quemE}${responde}${marcos}${comZonas ? zonasPorPalavras(c, f) : ''}${f.id === 'percurso' && !ehCliente() ? '<button type="button" class="cd-mais" data-cd="depoisdeste:">+ Um passo a seguir</button>' : ''}${carta && !edita && !CD.nota && !notasDe(k, c.id) ? `<div class="ct-pe"><button type="button" class="cd-mais" data-cd="notar:">+ Nota</button>${ehCliente() ? '' : '<button type="button" class="cd-mais" data-cd="abrir:">Mudar</button>'}</div>` : peCad(k, c)}</div></article>`;
}

// ---- zonas -------------------------------------------------------------------------------------------
function zonasDe(f) {
  if (f.ver === 'volta') return [['pessoa', 'Quem usa'], ['nosso', S.d.projecto?.name || 'A aplicação'], ['fora', 'De fora']].map(([t, nome]) => ({ k: `tipo:${t}`, nome, tem: (c) => c.tipo === t && c.marca !== 'sai' }));
  if (f.ver === 'marcos' || f.ver === 'percurso') return [{ k: 'marca:fica', nome: 'Fica', tem: (c) => ['fica', 'muda'].includes(c.marca) }];
  return [{ k: 'marca:', nome: 'Por decidir', tem: (c) => !c.marca }, ...lista(f.marcas).filter(([m]) => m !== 'sai').map(([m, nome]) => ({ k: `marca:${m}`, nome, tem: (c) => c.marca === m }))];
}
const saiDe = (f) => (lista(f.marcas).some(([m]) => m === 'sai') ? { k: 'marca:sai', nome: 'Sai', tem: (c) => c.marca === 'sai' } : null);
const contaZona = (z, n) => (z.k === 'marca:nunca' ? `${n} de 7` : n || '');
/** Escrever no fim de uma zona junta-lhe um cartão. */
const maisNaZona = (zona, dizer = 'Escrever outra…') => (ehCliente() ? '' : `<textarea class="ct-mais" rows="1" data-nova="${h(zona)}" placeholder="${h(dizer)}" aria-label="${h(dizer)}"></textarea>`);
function saiCad(f, l) {
  const s = saiDe(f);
  const dela = s ? l.filter(s.tem) : [];
  if (!s || (emCartoes() && !dela.length)) return '';
  const aberta = dela.find((c) => c.id === CD.aberta);
  return `<section class="zona-sai ${dela.length ? '' : 'vazia'}" data-zona="marca:sai" aria-label="O que sai"><h3>${dela.length ? 'Sai' : 'Largue aqui o que sai'}</h3>${dela.filter((c) => c !== aberta).map((c) => `<span data-cx="${h(c.id)}"><button type="button" class="cd-op" data-cd="abrir:"><s>${h(curto(KD.valor(c), 70))}</s></button></span>`).join('')}${aberta ? cartaoCad(aberta) : ''}</section>`;
}
function zonasCad(c, f, l) {
  const zs = zonasDe(f).map((z) => ({ ...z, l: l.filter(z.tem) })).filter((z) => z.k !== 'marca:' || z.l.length);
  const troca = f.id === 'regras' && aTrocar(c);
  return `${f.ver === 'volta' && umaVez(c, f) ? `<div class="fila">${umaVez(c, f)}</div>` : ''}<div class="zonas" data-zonas style="--n:${zs.length}">${zs.map((z) => `<section class="zona ${z.k === 'marca:' ? 'por' : ''} ${troca && z.k === 'marca:nunca' ? 'troca' : ''}" data-zona="${z.k}" aria-label="${h(z.nome)}"><header><h3>${h(z.nome)}</h3><span class="m">${contaZona(z, z.l.length)}</span></header>${z.k === 'marca:' ? umaVez(c, f) : ''}${troca && z.k === 'marca:nunca' ? trocaCad(c) : ''}${z.l.map((x) => cartaoCad(x)).join('')}${maisNaZona(z.k, f.ver === 'volta' ? 'Escrever outro…' : 'Escrever outra…')}</section>`).join('')}</div>${saiCad(f, l)}`;
}
/** Mais de sete regras que nunca mudam: escolhe-se logo a que sai, com as oito à vista. */
const aTrocar = (c) => { const { demais, nunca } = KD.resumo(c); return demais > 0 && CD.assim < nunca.length; };
const trocaCad = (c) => `<div class="cd-falta"><p>Já são ${KD.resumo(c).nunca.length}, e com mais de sete ninguém as sabe de cor. Toque na que pode mudar.</p><button type="button" class="cd-mais" data-cd="assim:">Ficam todas</button></div>`;

// ---- um cartão de cada vez --------------------------------------------------------------------------------
function baralhoCad(c, f, l) {
  const vez = new Set(KD.deUmaVez(c, f.id).map((x) => x.id));
  const g = KD.gestos(f.id);
  const monte = l.filter((x) => !KD.decidida(x) && !vez.has(x.id));
  const carta = l.find((x) => x.id === CD.carta && !KD.decidida(x)) || monte[0];
  const lado = (s, seta, r) => (r ? `<button type="button" class="dir ${s}" data-cd="desliza:${s}">${seta}<span>${h(r[1])}</span></button>` : '');
  const u = CD.ultima && caixaDe(CD.ultima.id)?.folha === f.id ? CD.ultima : null;
  const troca = f.id === 'regras' && aTrocar(c);
  const zs = [...zonasDe(f).filter((z) => z.k !== 'marca:')].map((z) => ({ ...z, l: l.filter(z.tem).filter((x) => x !== carta && !(f.ver === 'volta' && vez.has(x.id))) })).filter((z) => z.l.length);
  const topo = carta ? `<div class="baralho" data-baralho>${monte.length > 1 ? '<i class="atras"></i>' : ''}${cartaoCad(carta, { carta: true })}<div class="dirs">${lado('esquerda', '←', g.esquerda)}${lado('baixo', '↓', g.baixo)}${lado('direita', '→', g.direita)}</div></div>` : '';
  const deles = l.filter((x) => vez.has(x.id) && x !== carta);
  const feito = !carta && deles.length ? `<section class="b cd-uma"><h3>${NOME_UMA_VEZ[f.id] ? 'Continua certo?' : 'O plano já dizia estas. Continuam certas?'}</h3><p class="m">Toque na que já não é assim.</p><div class="w">${deles.map((x) => `<div data-cx="${h(x.id)}"><button type="button" class="r" data-cd="carta:"><span>${x.quem ? `<b class="${COR_QUEM(c, x.quem)} quem">${h(x.quem)}</b> ` : ''}${h(KD.valor(x))}</span></button></div>`).join('')}</div>${umaVez(c, f)}</section>` : '';
  const pe = carta || u ? `<div class="cd-conta"><span class="m">${carta ? (monte.length > 1 ? `Faltam ${monte.length}` : 'É a última') : 'Está tudo decidido nesta folha.'}</span>${u ? `<button type="button" class="cd-mais" data-cd="voltar:">Anular</button>` : ''}${carta && monte.length > 1 ? '<button type="button" class="cd-mais" data-cd="saltar:">Ver outra primeiro</button>' : ''}</div>` : '';
  const listas = `${troca ? trocaCad(c) : ''}${zs.map((z) => `<details class="zona-t ${troca && z.k === 'marca:nunca' ? 'troca' : ''}" data-zona-t="${h(z.k)}" ${!carta || (troca && z.k === 'marca:nunca') || CD.zonas.has(z.k) ? 'open' : ''}><summary>${h(z.nome)} <span class="m">${contaZona(z, z.l.length)}</span></summary>${z.l.map((x) => cartaoCad(x)).join('')}</details>`).join('')}${saiCad(f, l)}${carta ? '' : maisNaZona(f.ver === 'volta' ? 'tipo:pessoa' : 'marca:', 'Falta alguma? Escreva-a…')}`;
  return `<div class="cd-dois ${carta || feito ? '' : 'um'}"><div>${topo}${feito}${pe}</div><div class="cd-listas">${listas}</div></div>`;
}

// ---- cada forma ----------------------------------------------------------------------------------------------
const VER_CAD = {
  zonas: (c, f, l) => (emCartoes() ? baralhoCad(c, f, l) : zonasCad(c, f, l)),
  volta: (c, f, l) => (emCartoes() ? baralhoCad(c, f, l) : zonasCad(c, f, l)),
  pagina: (c, f, l) => `<div class="b cd-pagina">${l.map((x) => `<div class="pg ${KD.decidida(x) ? '' : 'por'} ${proposta(x) && x.texto ? 'prop' : ''}" data-cx="${h(x.id)}">${tickCad(x, 'certo')}<div><button type="button" class="pg-q" data-cd="abrir:" aria-expanded="${CD.aberta === x.id}">${h(x.titulo)}${quantasNotas(c, x)}</button><textarea rows="1" data-cdv="resposta" data-por="${h(x.texto)}" aria-label="${h(x.titulo)}" placeholder="Escreva a resposta…">${h(KD.valor(x))}</textarea>${CD.aberta === x.id ? peCad(c, x) : ''}</div></div>`).join('')}</div>${umaVez(c, f)}`,
  ordem: (c, f, l) => { const o = porOrdem(l); return `<ol class="cd-ordem ${l.some(KD.decidida) ? '' : 'por'}" data-ordem>${o.map((x, i) => `<li data-cx="${h(x.id)}" tabindex="0" aria-label="${i + 1}. ${h(x.titulo)}. As setas mudam a ordem."><b>${i + 1}</b><span><b>${h(x.titulo)}</b><br><span class="m">${h(x.texto)}</span></span><i class="pegar" aria-hidden="true"></i></li>`).join('')}</ol>${l.every(KD.decidida) ? '' : '<button type="button" class="s cd-certo" data-cd="ordemcerta:">A ordem está certa</button>'}`; },
  percurso: (c, f, l) => (emCartoes() ? passosEmLista(c, f, l) : percursoCad(c, f, l)),
  numeros: (c, f, l) => `<div class="b cd-numeros">${l.map((x) => numeroCad(c, x)).join('')}${maisNaZona('marca:', 'Outro número que pode mudar…')}</div>${umaVez(c, f)}`,
  escolha: (c, f, l) => (f.id === 'guarda' ? prazosCad(c, l) : escolhaCad(c, f, l)),
  estados: (c, f, l) => l.map((x) => `<section class="b cd-estado ${KD.decidida(x) ? '' : 'por'} ${x.marca === 'sai' ? 'fora' : ''}" data-cx="${h(x.id)}"><div class="fila entre">${ehCliente() ? `<h3>${h(x.titulo)}</h3>` : `<textarea class="ct-t" rows="1" data-ed="titulo" aria-label="O que muda de estado">${h(x.titulo)}</textarea>`}${tickCad(x, 'certo')}</div><div class="cd-desenho" ${ehCliente() ? '' : 'data-vivo'}>${svgEstados(x.passos, !ehCliente())}</div>${notasDe(c, x.id)}${CD.nota === x.id ? novaNotaDe() : `<div class="ct-pe"><button type="button" class="cd-mais" data-cd="notar:">+ Nota</button>${ehCliente() ? '' : '<button type="button" class="cd-mais" data-cd="editar:">Escrever as linhas</button>'}</div>`}</section>`).join('') + maisNaZona('marca:', 'Outra coisa que muda de estado…'),
  acessos: (c, f, l) => tabelaCad(c, f, l),
  marcos: (c, f, l) => fasesCad(c, f, l),
  perguntas: (c, f, l) => `<div class="b cd-pagina">${l.map((x) => `<div class="pg ${KD.decidida(x) ? '' : 'por'}" data-cx="${h(x.id)}"><span class="cd-tick" aria-hidden="true">${KD.decidida(x) ? icone('certo') : ''}</span><div><button type="button" class="pg-q" data-cd="abrir:" aria-expanded="${CD.aberta === x.id}"><b class="cod">${h(x.codigo)}</b> ${h(x.titulo)}${x.dono ? ` <span class="m">${h(x.dono)}</span>` : ''}${quantasNotas(c, x)}</button><textarea rows="1" data-cdv="resposta" aria-label="Resposta: ${h(x.titulo)}" placeholder="A primeira ideia, mesmo incompleta…">${h(x.resposta)}</textarea>${CD.aberta === x.id ? `${ehCliente() ? '' : `<div class="largo">${campoCad('titulo', x.titulo, 'A pergunta', 'ed')}${camposCad(x, f)}</div>`}${peCad(c, x)}` : ''}</div></div>`).join('')}${maisNaZona('marca:', 'Outra pergunta…')}</div>`,
};
const porOrdem = (l) => { const n = (x) => Number(x.escolha[0]) || 99; return l.map((x, i) => [x, i]).sort((a, b) => n(a[0]) - n(b[0]) || a[1] - b[1]).map(([x]) => x); };

/** Um percurso em raias: quem faz, da esquerda para a direita. Um passo largado noutra raia muda de mãos. */
function percursoCad(c, f, l) {
  const vivos = l.filter((x) => x.marca !== 'sai');
  const grupos = [...new Set(l.map((x) => x.grupo))];
  return `${grupos.map((g) => {
    const deles = vivos.filter((x) => x.grupo === g);
    const raias = [...new Set(deles.map((x) => x.quem || 'Quem?'))];
    const cols = deles.map((x) => (CD.aberta === x.id ? '320px' : '154px')).join(' ');
    return `<section class="b cd-raias" data-percurso="${h(g)}">${grupos.length > 1 || g ? `<h3>${h(g || 'O percurso')}</h3>` : ''}<div class="cd-rolo"><div class="cd-grelha" style="grid-template-columns:104px ${cols} 150px">${raias.map((q, i) => `<b class="cd-raia ${COR_QUEM(c, q)}" data-raia="${h(q)}" style="grid-row:${i + 1}">${h(q)}</b><i class="cd-trilho" style="grid-row:${i + 1}"></i>`).join('')}${deles.map((x, i) => `<div class="cd-passo" style="grid-row:${raias.indexOf(x.quem || 'Quem?') + 1};grid-column:${i + 2}">${cartaoCad(x)}${ehCliente() || i === deles.length - 1 ? '' : `<button type="button" class="cd-entre" data-cx="${h(x.id)}" data-cd="depoisdeste:" aria-label="Juntar um passo a seguir a «${h(x.titulo)}»">+</button>`}</div>`).join('')}<div style="grid-row:${raias.indexOf(deles.at(-1)?.quem || 'Quem?') + 1 || 1};grid-column:${deles.length + 2}">${maisNaZona(`grupo:${g}`, 'E depois…')}</div></div></div></section>`;
  }).join('')}${umaVez(c, f)}${saiCad(f, l)}`;
}
/** O mesmo percurso, de cima para baixo. */
function passosEmLista(c, f, l) {
  const grupos = [...new Set(l.map((x) => x.grupo))];
  return `${grupos.map((g) => `<section class="cd-fio">${grupos.length > 1 || g ? `<h3>${h(g || 'O percurso')}</h3>` : ''}${l.filter((x) => x.grupo === g && x.marca !== 'sai').map((x) => cartaoCad(x)).join('')}${maisNaZona(`grupo:${g}`, 'E depois…')}</section>`).join('')}${umaVez(c, f)}${saiCad(f, l)}`;
}

const DIZ_QUEM = { '': 'quem o muda?', fixo: 'e não muda', nos: 'e mudamo-lo nós', cada: 'e cada um muda o seu' };
/** Um número dentro da frase. Arrasta-se para o lado; um toque abre a escala, com o do plano marcado. */
function numeroCad(k, c) {
  const v = KD.escolhas(c)[0] || '';
  const mostra = v || c.plano[0] || c.opcoes[0] || '';
  const aberto = CD.aberta === c.id;
  const e = KD.escala(c);
  const pos = (t) => (e.max === e.min ? 0 : ((e.de(t) - e.min) / (e.max - e.min)) * 100);
  const marcas = e.max === e.min ? [] : [...new Set([...c.opcoes, ...c.plano])].filter((t) => !e.numerica || e.de(t) >= e.min);
  return `<div class="num ${v ? '' : 'por'} ${proposta(c) ? 'prop' : ''}" data-cx="${h(c.id)}"><p>${h(c.titulo.replace(/[.:?]$/, ''))}: <button type="button" class="num-v ${v ? '' : 'por'}" data-num data-cd="abrir:" aria-expanded="${aberto}" aria-label="${h(c.titulo)}: ${h(mostra || 'sem valor')}">${h(mostra || 'que valor?')}</button>, <button type="button" class="palavra ${c.marca ? '' : 'por'}" data-cd="ciclo:">${DIZ_QUEM[c.marca]}</button>.${quantasNotas(k, c)}</p>${aberto ? `<div class="num-e">${e.max > e.min ? `<div class="escala"><input type="range" data-escala min="${e.min}" max="${e.max}" step="${e.passo}" value="${e.de(mostra)}" aria-label="${h(c.titulo)}" aria-valuetext="${h(mostra)}">${marcas.map((t) => `<button type="button" class="esc ${c.plano.includes(t) ? 'plano' : ''}" style="--x:${(pos(t) / 100).toFixed(3)}" data-cd="valor:${h(t)}">${h(curto(t, 22))}${c.plano.includes(t) ? '<small>no plano</small>' : ''}</button>`).join('')}</div>` : ''}${campoCad('outro', c.outro, 'Outro valor')}${ehCliente() ? '' : `${campoCad('titulo', c.titulo, 'O quê', 'ed')}${camposCad(c, KD.folha('numeros'))}`}${peCad(k, c)}</div>` : ''}</div>`;
}
/** Quanto tempo se guarda cada coisa: a mesma régua para todas. */
function prazosCad(c, l) {
  const f = KD.folha('guarda');
  return `<div class="b cd-prazos"><div class="regua" aria-hidden="true"><span></span><div>${f.fixas.map((t) => `<span>${h(t)}</span>`).join('')}</div></div>${l.map((x) => {
    const passos = [...f.fixas, ...x.opcoes.filter((o) => !f.fixas.includes(o))];
    const v = KD.escolhas(x)[0] || '';
    const i = passos.indexOf(v);
    const p = passos.indexOf(x.plano[0]);
    return `<div class="prazo ${KD.decidida(x) ? '' : 'por'}" data-cx="${h(x.id)}"><button type="button" class="pg-q" data-cd="abrir:" aria-expanded="${CD.aberta === x.id}"><b>${h(x.titulo)}</b>${x.quem ? ` <span class="m">${h(x.quem)}</span>` : ''}${quantasNotas(c, x)}</button><div><input type="range" data-prazo min="0" max="${passos.length - 1}" step="1" value="${Math.max(0, i >= 0 ? i : p)}" aria-label="Quanto tempo se guarda: ${h(x.titulo)}" aria-valuetext="${h(v || 'por decidir')}"><output>${h(v || 'por decidir')}</output></div>${CD.aberta === x.id ? `<div class="largo">${ehCliente() ? (x.texto ? `<p>${h(x.texto)}</p>` : '') : `${campoCad('titulo', x.titulo, 'O que se guarda', 'ed')}${camposCad(x, f)}`}${campoCad('outro', x.outro, 'Outro prazo')}${campoCad('resposta', x.resposta, 'Por palavras')}${peCad(c, x)}</div>` : ''}</div>`;
  }).join('')}${maisNaZona('marca:', 'Outra coisa que se guarda…')}</div>`;
}
/** Uma escolha entre poucas respostas: a que vale fica, e o cartão encolhe para uma linha. */
function escolhaCad(c, f, l) {
  const por = l.filter((x) => !KD.decidida(x));
  const feitas = l.filter(KD.decidida);
  return `${por.length ? `<div class="cd-caixas">${por.map((x) => { const edita = CD.aberta === x.id && escreveNo(x); return `<article class="ct por escolhe ${edita ? 'aberto' : ''} ${x.de === 'proposta' ? 'prop' : ''}" data-cx="${h(x.id)}"><div class="ct-c"><span class="ct-cod"><b class="cod">${h(x.codigo)}</b>${x.de === 'proposta' ? `<span>${dizProposta(x)}</span>` : ''}</span>${edita ? `${tituloCad(x, f)}${camposCad(x, f)}` : `<h3>${h(x.titulo)}</h3>${pormenores(x, f, false)}`}<div class="cd-ops" role="group" aria-label="Respostas">${opcoesDe(x)}${campoCad('outro', x.outro, x.opcoes.length ? 'Outra' : 'A resposta')}</div>${edita ? peCad(c, x) : `${notasDe(c, x.id)}${CD.nota === x.id ? novaNotaDe() : `<div class="ct-pe"><button type="button" class="cd-mais" data-cd="notar:">+ Nota</button>${ehCliente() ? '' : '<button type="button" class="cd-mais" data-cd="abrir:">Mudar</button>'}</div>`}`}</div></article>`; }).join('')}</div>` : ''}${feitas.length ? `<div class="b cd-feitas"><h3>Decidido</h3>${feitas.map((x) => (CD.aberta === x.id ? cartaoCad(x) : `<div data-cx="${h(x.id)}"><button type="button" class="r" data-cd="abrir:"><span>${h(x.titulo)}<br><b>${h([KD.escolhas(x).join(', '), x.resposta].filter(Boolean).join('. '))}</b></span></button></div>`)).join('')}</div>` : ''}${maisNaZona('marca:', 'Outra decisão por tomar…')}`;
}
/** Quem vê o quê, numa só tabela. Uma casa que não se parece com as outras faz uma pergunta. */
function tabelaCad(c, f, l) {
  const p = KD.pessoasDe(c);
  const raras = KD.estranhas(l);
  const nome = Object.fromEntries(KD.VE);
  return `<div class="b cd-tabela" style="--p:${p.length}"><div class="lin cab" aria-hidden="true"><span></span>${p.map((x) => `<b class="${COR_QUEM(c, x)}">${h(x)}</b>`).join('')}</div>${l.map((x) => `<div class="lin ${KD.decidida(x) ? '' : 'por'}" data-cx="${h(x.id)}"><button type="button" class="pg-q" data-cd="abrir:" aria-expanded="${CD.aberta === x.id}">${h(x.titulo)}${quantasNotas(c, x)}</button>${p.map((y) => { const v = x.ve[y] || ''; const rara = raras.some((r) => r.pessoa === y && r.id === x.id); return `<button type="button" class="casa v-${v || 'x'} ${rara ? 'rara' : ''}" data-cd="casa:${h(y)}" aria-label="${h(y)}, ${h(x.titulo)}: ${nome[v] || 'por dizer'}">${nome[v] || '?'}</button>`; }).join('')}${CD.aberta === x.id ? `<div class="largo">${ehCliente() ? '' : `<textarea class="ct-t" rows="1" data-ed="titulo" aria-label="A coisa">${h(x.titulo)}</textarea>`}${peCad(c, x)}</div>` : ''}</div>`).join('')}${maisNaZona('marca:', 'Outra coisa que se vê ou se muda…')}</div>${raras.map((r) => { const x = l.find((y) => y.id === r.id); return `<p class="cd-falta">${h(r.pessoa)} só entra em «${h(x.titulo)}», e em mais nada. É mesmo assim?</p>`; }).join('')}${umaVez(c, f)}`;
}
/** As fases lado a lado, com o que se entrega em cada uma. */
function fasesCad(c, f, l) {
  const vivas = l.filter((x) => x.marca !== 'sai');
  return `<div class="zonas fases" data-fases style="--n:${Math.min(4, Math.max(1, vivas.length))}">${vivas.map((x) => {
    const dentro = (o) => !x.escolha.length || x.escolha.includes(o);
    return `<section class="zona" data-fase="${h(x.id)}">${cartaoCad(x)}<div data-cx="${h(x.id)}" class="entregas">${x.opcoes.map((o) => { const chave1 = `${x.id}|${o}`; return `<div class="ent ${dentro(o) ? '' : 'fora'}" data-ent="${h(o)}"><div role="button" tabindex="0" class="ent-t" data-cd="entrega:${h(o)}" aria-expanded="${CD.ent === chave1}">${h(o)}</div>${CD.ent === chave1 ? `<div class="cd-ops"><button type="button" class="cd-op" data-cd="escolhaent:${h(o)}">${dentro(o) ? 'Não se faz' : 'Volta a entrar'}</button>${ehCliente() ? '' : vivas.filter((y) => y !== x).map((y) => `<button type="button" class="cd-op" data-cd="parafase:${h(`${y.id}|${o}`)}">Para «${h(curto(y.titulo, 34))}»</button>`).join('')}</div>` : ''}</div>`; }).join('')}${ehCliente() ? '' : `<textarea class="ct-mais" rows="1" data-entrega="${h(x.id)}" placeholder="Outra entrega…" aria-label="Outra entrega em ${h(x.titulo)}"></textarea>`}</div></section>`;
  }).join('')}</div>${umaVez(c, f)}${saiCad(f, l)}`;
}
