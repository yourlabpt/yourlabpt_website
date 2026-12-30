/**
 * Nova plataforma, Requisitos em Guiado: uma lista que se lê, em vez de um formulário. Cada linha diz o
 * que alguém consegue fazer e em que ponto está; por cima, o primeiro a que falta um caso. Abre-se um
 * para ver a frase, os casos, o ecrã e as mudanças que o servem. Escreve-se no editor (requisitos.js),
 * que continua lado a lado, aqui e em Tudo.
 */
/* eslint-disable no-unused-vars, no-undef */
const GRUPOS_LISTA = [['negocio', 'Do negócio', ['Do negócio']], ['promessas', 'Promessas', ['Promessas: quão bem funciona']], ['engenharia', 'Engenharia', ['De engenharia', 'De tecnologia']], ['resto', 'Fora e testes', ['Testes, e o que fica de fora']]];
const grupoLista = (r) => GRUPOS_LISTA.find(([, , nomes]) => nomes.includes(grupoDe(r, 'etiqueta')))?.[0] || 'negocio';
const tarefasDoReq = (r) => lista(S.d.tarefas).filter((t) => t.status !== 'cancelled' && r.id && (lista(t.linkedRequirementIds).includes(r.id) || String(t.descriptionMarkdown || t.description || '').includes(r.id) || N().servem?.[t.id] === r.title));
/** Em que ponto está, pelo que se vê e não pelo que alguém escreveu: falta um caso, está a construir-se, ou já entrou. */
function pontoReq(r) {
  if (['test_case', 'out_of_scope'].includes(r.type)) return ['', 'm'];
  if (faltaNoRequisito(r, soCampos(r))) return [r.repo ? 'Falta um caso' : 'Falta dizer mais', 'e av'];
  const t = tarefasDoReq(r);
  if (t.some((x) => ['waiting_review', 'waiting_input'].includes(x.status))) return ['Espera por si', 'e av'];
  if (t.some((x) => !['completed', 'draft', 'todo', 'backlog'].includes(x.status))) return ['A construir', 'm'];
  if (t.some((x) => x.change?.status === 'merged' || x.status === 'completed')) return ['No projecto', 'e ok'];
  if (N().existem?.[r.chave]) return ['Já existe', 'e ok'];
  if (temCodigoReq(r)) return ['Tem código', 'e ok'];
  if (r.repo) return ['Por construir', 'm'];
  return APROVADO.has(r.status) ? ['Aprovado', 'e ok'] : ['Por aprovar', 'm'];
}
/** Nos ficheiros, a frase traz as palavras do formato («When…, the system SHALL»). Para ler, diz-se em português. */
const emPortugues = (t) => t.replace(/^(When|While|If|Where)\s+/i, (x) => ({ when: 'Quando ', while: 'Enquanto ', if: 'Se ', where: 'Onde ' }[x.trim().toLowerCase()])).replace(/(^|,\s*(?:then\s+)?)the system shall\s+/i, (x, antes) => (antes ? ', o sistema deve ' : 'O sistema deve ')).replace(/\bSHALL NOT\b/g, 'não deve').replace(/\bSHALL\b/g, 'deve');
const fraseReq = (r) => maiuscula(emPortugues(semMarcas(r.repo ? r.shall || r.description : textoRequisito(r) || r.shall || '')));
const escreverReqAqui = (r) => { S.ecra = null; R1.vista = 'req'; R1.chave = r.chave; desenhar(); };
/** Um requisito, para ler e decidir. Uma acção principal, a que faz sentido agora. */
const verRequisito = (r0) => () => abrirEcra(curto(semMarcas(r0.title), 140), () => {
  const r = todosRequisitos().find((x) => x.chave === r0.chave);
  if (!r) return cartao('<h2>Já não existe</h2><p>Foi apagado, ou mudou de nome no repositório.</p>');
  const casos = r.repo ? lista(r.scenarios).filter((c) => c.when || c.then).map((c) => `<b>Quando</b> ${h(semMarcas(c.when))}, <b>então</b> ${h(semMarcas(c.then))}`) : [r.verification && h(r.verification), r.measure && `Quanto: ${h(r.measure)}`].filter(Boolean);
  const falta1 = faltaNoRequisito(r, soCampos(r));
  const t = tarefasDoReq(r);
  const ecras1 = porLer('mockups') ? [] : todosEcras().filter((e) => e.serve === r.title);
  const f = fasesPl().find((x) => x.requisitos.some((y) => y.id === r.id && r.id));
  const [ponto, cls] = pontoReq(r);
  const aberta = t.find((x) => x.status !== 'completed');
  const principal = falta1 ? [r.repo ? 'Escrever o caso que falta' : 'Escrever o que falta', () => escreverReqAqui(r)] : !r.repo && r.type === 'functional' && !APROVADO.has(r.status) ? ['Aprovar', async () => { await aprovarRequisito(r); S.ecra = null; desenhar(); }] : aberta ? ['Ver a mudança', () => ir({ pag: 'Trabalho', tarefa: aberta.id })] : N().existem?.[r.chave] || ponto === 'Tem código' ? ['Pedir uma mudança', () => tarefaDe(r).fn()] : ['Pedir que se construa', () => tarefaDe(r).fn()];
  return cartao(`<div class="fila entre"><p class="m">${h([grupoDe(r, 'etiqueta'), grupoDe(r, 'capacidade')].filter((x) => x && x !== 'Só na plataforma').join(', '))}</p><span class="${cls}">${ponto}</span></div><p class="frase1">${h(fraseReq(r) || r.title)}</p>${r.rationale ? `<p class="m">Porque: ${h(semMarcas(r.rationale))}</p>` : ''}${falta1 ? `<p class="av1">${h(falta1)}</p>` : ''}${falaDeCodigo(r) ? `<p class="av1">Tem código na frase. ${elo('Escrever de maneira que se perceba', () => escreverReqAqui(r))}</p>` : ''}<div class="fila">${bt(principal[0], principal[1], 'p')}${falta1 ? '' : bt('Mudar a frase', () => escreverReqAqui(r), 's')}${porConstruir(r) ? bt('Já existe no código', () => dizerQueExistem([r]), 's') : ponto === 'Já existe' ? bt('Afinal ainda não existe', () => dizerQueExistem([r], false), 's') : ''}</div>`, 'foco')
    + cartaoFio(`requisito:${r.chave}`)
    + cartao(`<h3>Está certo quando</h3>${casos.length ? filas(casos) : '<p class="m">Ainda não há nenhum caso. Sem um, ninguém consegue dizer se está pronto.</p>'}`, 'completo')
    + cartao(`<h3>A seguir</h3><div class="w">${f ? linhaSimples(`<b>${h(nomeDaFase(f))}</b>`, NOME_FASE[f.estado][0], () => { S.fase = f.chave; return irPlano('fases'); }, 'A fase em que se entrega') : ''}${ecras1.length ? '' : linhaSimples('<b>Desenhar o ecrã</b>', '', () => desenharEcra({ serve: r.title, novo: true }), 'Vê-se antes de se construir')}</div>`, 'junto')
    + cartao(`<div class="fila junta">${bt('Pedir outra mudança', () => tarefaDe(r).fn())}${r.repo ? bt('Abrir o ficheiro', () => abrirFicheiro(ficheiroDe(r), nomeCapacidade(r.capability))) : bt('Ver testes', () => verTestes(r))}${bt('Apagar', () => apagarRequisito(r), 'k perigo')}</div><p class="m">${r.repo ? `${h(r.id || '')} em ${h(ficheiroDe(r))}, no repositório.` : `${h(r.id || '')}, na plataforma.`}</p>`, 'junto');
});
/** «Já existe»: o código veio antes da plataforma, e só uma pessoa o sabe dizer. Um de cada vez, ou a área que se está a ver. */
const dizerQueExistem = (l, sim = true) => mudar('requisitos_existem', { chaves: l.map((r) => r.chave), sim });
const porConstruir = (r) => r.repo && pontoReq(r)[0] === 'Por construir';
function cartaoJaExistem(l, area) {
  const falta1 = l.filter(porConstruir);
  if (falta1.length < 2 || S.q) return '';
  const onde = area ? `em «${area}»` : 'nesta lista';
  return cartao(`<h3>${falta1.length} ${onde} dizem «Por construir». Já existem?</h3><p class="m">A plataforma só sabe o que se construiu a partir dela. Se o código já os cumpre, diga-o aqui. ${area ? '' : 'Se não tem a certeza de todos, escolha primeiro uma área.'}</p>${bt(`Sim, estes ${falta1.length} já existem`, () => confirmar(`Marcar ${falta1.length} como já existentes?`, `Os ${falta1.length} requisitos ${onde} passam a dizer «Já existe», com o seu nome. Pode voltar atrás em cada um.`, () => dizerQueExistem(falta1), 'Já existem'), 's')}`, 'junto');
}
/** Requisitos que falam de código: quem tem de os aprovar não os percebe. A IA reescreve uma área de cada vez, e vê-se o antes e o depois. */
const falaDeCodigo = (r) => !['test_case', 'out_of_scope'].includes(r.type) && FraseClara.temCodigo(r);
function cartaoPorTraduzir(l, area) {
  const mal = l.filter((r) => r.repo && falaDeCodigo(r));
  if (!mal.length || S.q) return '';
  const porArea = [...mal.reduce((m, r) => m.set(r.capability, [...(m.get(r.capability) || []), r]), new Map())].sort((a, b) => b[1].length - a[1].length);
  const [cap, seus] = porArea[0];
  const nome = nomeCapacidade(cap);
  const pedir1 = () => pedirAlgo({ para: 'produto', texto: `Reescrever os requisitos de «${nome}» (${ficheiroDe(seus[0])}) em frases que o dono do negócio perceba à primeira. O que cada um promete fica igual: o mesmo número, o mesmo tipo e os mesmos casos. Os endereços, as funções e os ficheiros passam para a linha «Código» de cada um. Nenhum código da aplicação muda.` });
  return cartao(`<h3>${conta(mal.length, 'requisito fala', 'requisitos falam')} de código${area ? ` em «${h(area)}»` : ''}</h3><p>Quem conhece o negócio não os percebe, e por isso não os pode aprovar. A IA reescreve uma área de cada vez, e você vê o antes e o depois.</p><p class="m">Por exemplo: ${h(curto(fraseReq(seus[0]) || seus[0].title, 200))}</p><div class="fila">${bt(`Pedir que reescreva «${curto(nome, 34)}», ${seus.length}`, pedir1, 's')}</div>`, 'junto');
}
const QUANTOS_REQ = 25;
function listaRequisitos() {
  const todos = todosRequisitos();
  if (!todos.length) return editorRequisitos();
  const por = Object.fromEntries(GRUPOS_LISTA.map(([k]) => [k, todos.filter((r) => grupoLista(r) === k)]));
  const g = por[R1.grupo]?.length ? R1.grupo : GRUPOS_LISTA.find(([k]) => por[k].length)[0];
  const areas = [...new Set(por[g].map((r) => grupoDe(r, 'capacidade')))].sort((a, b) => a.localeCompare(b, 'pt'));
  const area = areas.includes(R1.area) ? R1.area : '';
  const l = por[g].filter((r) => (!area || grupoDe(r, 'capacidade') === area) && passa(r.id, r.title, r.shall, r.description, r.capability));
  const seFalta = (r) => Boolean(faltaNoRequisito(r, soCampos(r))) && !['test_case', 'out_of_scope'].includes(r.type);
  const semCaso = todos.filter(seFalta);
  const prontos = aprovaveis();
  const vistos = S.q ? l.length : (R1.quantos || 1) * QUANTOS_REQ;
  // O que falta vem primeiro; depois, a ordem em que está escrito.
  const naOrdem = [...l].sort((a, b) => Number(seFalta(b)) - Number(seFalta(a)));
  const topo = semCaso.length ? cartao(`<p class="m">${semCaso.length === 1 ? 'A um ainda falta como se vê que está certo' : `A ${semCaso.length} ainda falta como se vê que estão certos`}</p><h2>${h(curto(semMarcas(semCaso[0].title), 160))}</h2><p>Como é que alguém vê, na aplicação, que isto funciona?</p><div class="fila">${bt('Responder', () => escreverReqAqui(semCaso[0]), 'p')}${prontos.length ? bt(prontos.length === 1 ? 'Aprovar o que já se pode testar' : `Aprovar os ${prontos.length} que já se podem testar`, aprovarOsQueConferem, 's') : ''}</div>`, 'foco')
    : prontos.length ? cartao(`<h2>${prontos.length === 1 ? 'Um já se pode aprovar' : `${prontos.length} já se podem aprovar`}</h2><p>Dizem o que alguém consegue fazer, e como se vê que consegue.</p>${bt('Ler e aprovar', aprovarOsQueConferem, 'p')}`, 'foco') : '';
  // Trezentas linhas seguidas não se lêem: primeiro escolhe-se a área.
  const porArea = !area && !S.q && areas.length > 3 && por[g].length > 40;
  const linhaArea = (a) => { const seus = por[g].filter((r) => grupoDe(r, 'capacidade') === a); const n = seus.filter(seFalta).length; return linhaSimples(`<b>${h(a)}</b>`, conta(seus.length, 'requisito', 'requisitos'), () => { Object.assign(R1, { area: a, quantos: 1 }); desenhar(); }, curto(seus.slice(0, 3).map((r) => semMarcas(r.title).replace(/\.$/, '')).join('. '), 130) + (n ? `. A ${n} falta um caso` : '')); };
  const arrumar = cartaoPorTraduzir(l, area) + cartaoJaExistem(l, area);
  const pontaArea = area && l[0]?.capability ? `area:${l[0].capability}` : '';
  return topo + cartao(`<div class="fila entre"><div class="${GRUPOS_LISTA.filter(([k]) => por[k].length).length > 1 ? 'abas' : ''}" role="group" aria-label="Que requisitos">${GRUPOS_LISTA.filter(([k]) => por[k].length).length < 2 ? `<h3>${conta(area ? l.length : por[g].length, 'requisito', 'requisitos')}</h3>` : GRUPOS_LISTA.filter(([k]) => por[k].length).map(([k, n]) => `<button type="button" class="t" aria-pressed="${k === g}" ${faz(() => { Object.assign(R1, { grupo: k, area: '', quantos: 1 }); desenhar(); })}>${n} <small class="so-n">${por[k].length}</small></button>`).join('')}</div>${bt('Novo', () => { R1.vista = 'req'; novoRequisitoAqui(''); })}</div>
<div class="req-linha"><label class="so-leitor" for="rq-procura">Procurar requisitos</label><input class="i" id="rq-procura" type="search" data-m="q" value="${h(S.q || '')}" placeholder="Procurar" />${areas.length > 1 && !porArea ? `<label class="so-leitor" for="rq-area">Área</label><select id="rq-area" data-rq-area>${[['', 'Todas as áreas'], ...areas.map((a) => [a, a])].map(([v, n]) => `<option value="${h(v)}" ${v === area ? 'selected' : ''}>${h(curto(n, 60))}</option>`).join('')}</select>` : ''}</div>
${area ? `<div>${bt('‹ Todas as áreas', () => { Object.assign(R1, { area: '', quantos: 1 }); desenhar(); })}</div>` : ''}<div class="w">${porArea ? areas.map(linhaArea).join('') : naOrdem.slice(0, vistos).map((r) => { const [t, c] = pontoReq(r); const f = fraseReq(r); return linhaSimples(`<b>${h(semMarcas(r.title))}</b>`, t, verRequisito(r), f && f.toLowerCase() !== r.title.toLowerCase() ? fraseInteira(f, 150) : '', c); }).join('') || '<p class="m">Nenhum com essa palavra.</p>'}</div>${!porArea && naOrdem.length > vistos ? bt(`Ver mais ${Math.min(QUANTOS_REQ, naOrdem.length - vistos)} de ${naOrdem.length - vistos}`, () => { R1.quantos = (R1.quantos || 1) + 1; desenhar(); }, 's') : ''}`, 'completo')
    + (arrumar ? `<details class="dobra" id="rq-arrumar"><summary>Para arrumar nestes requisitos</summary>${arrumar}</details>` : '')
    + (area ? investigar(pontaArea) : '')
    + `<details class="dobra" id="rq-mais"><summary>Escrever, pedir à IA, ou importar</summary>${cartao(`<div class="w">${linhaSimples('<b>Escrever em pormenor</b>', '', () => { R1.vista = 'req'; desenhar(); }, 'O editor, com os números, o tipo e os casos lado a lado')}${linhaSimples('<b>Pedir à IA uma proposta</b>', '', rascunhoDe('requisitos'), 'A partir do canvas e das jornadas. Junta só o que quiser')}${linhaSimples('<b>Importar de um texto</b>', '', importarTexto('requisito'), 'Uma ata, um email ou um documento do cliente')}</div>`, 'junto')}</details>`;
}
document.addEventListener('change', (ev) => { if (ev.target.matches?.('[data-rq-area]')) { Object.assign(R1, { area: ev.target.value, quantos: 1 }); desenhar(); } });
