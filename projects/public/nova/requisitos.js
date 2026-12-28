/**
 * Nova plataforma, o editor de requisitos: a lista à esquerda, o requisito aberto à direita, a
 * escrever-se ali mesmo. Serve os que estão no repositório (openspec/specs, um commit por
 * mudança) e os da plataforma. O que se escreve fica em rascunho neste ecrã até se guardar.
 */
/* eslint-disable no-unused-vars, no-undef */
const R1 = { abertos: {}, chave: '', como: '', tipo: '', rasc: {}, vista: '' };

const SIGLA = { functional: 'FR', non_functional: 'NFR', stakeholder: 'STK', test_case: 'TC', out_of_scope: 'Fora', undefined: '?' };
const NOME_TIPO = Object.fromEntries(TIPO_REQUISITO);
/** As formas de escrever um requisito: a mesma frase, com o que a faz acontecer dito à parte. */
const FORMAS_FRASE = [
  ['', 'Texto livre', '', (r) => `${r}.`],
  ['ubiquitous', 'Sempre', '', (r) => `O sistema deve sempre ${r}.`],
  ['event', 'Quando acontece alguma coisa', 'Quando…', (r, g) => `Quando ${g}, o sistema deve ${r}.`],
  ['state', 'Enquanto dura uma situação', 'Enquanto…', (r, g) => `Enquanto ${g}, o sistema deve ${r}.`],
  ['unwanted', 'Se correr mal', 'Se…', (r, g) => `Se ${g}, então o sistema deve ${r}.`],
  ['optional', 'Só onde estiver incluído', 'Onde…', (r, g) => `Onde ${g} estiver incluída, o sistema deve ${r}.`],
];
const ESTADO_REQ = [['draft', 'Rascunho'], ['approved', 'Aprovado'], ['planned', 'Planeado'], ['in_development', 'Em construção'], ['validated', 'Validado'], ['delivered', 'Entregue']];

/** Todos os requisitos deste nível, com uma chave que diz de onde vêm. */
function todosRequisitos() {
  const repo = lista(foto().requirements).flatMap((s) => lista(s.requirements).map((r) => ({ ...r, capability: s.capability, repo: true, chave: `${s.capability}/${r.id || r.title}` })));
  return [...repo, ...requisitos().filter((r) => r.source !== 'openspec').map((r) => ({ ...r, repo: false, chave: r.id }))].filter((r) => aqui(subDe(r.id)));
}
const nomeCapacidade = (c) => { const t = String(c || '').replace(/-/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
const fasesReq = () => new Map([...doProjecto('phases'), ...lista(foto().phases)].map((f) => [f.id || f.file, f.name || f.title]));
const COMO = [['capacidade', 'Funcionalidade'], ['tipo', 'Tipo'], ['modulo', 'Parte do sistema'], ['prioridade', 'Prioridade'], ['fase', 'Fase'], ['estado', 'Estado']];
function grupoDe(r, como) {
  if (como === 'tipo') return NOME_TIPO[r.type] || 'Sem tipo';
  if (como === 'modulo') return [r.module, r.submodule].filter(Boolean).join(', ') || 'Sem parte dita';
  if (como === 'prioridade') return PRIORIDADE.find(([k]) => k === r.priority)?.[1] || 'Sem prioridade';
  if (como === 'fase') return fasesReq().get(r.phaseId || r.phase) || r.phase || 'Sem fase';
  if (como === 'estado') return r.repo ? 'No repositório' : ESTADO_REQ.find(([k]) => k === (r.status || 'draft'))?.[1] || 'Rascunho';
  return r.repo ? nomeCapacidade(r.capability) : doProjecto('capabilities').find((c) => lista(c.requirementIds).includes(r.id))?.name || 'Só na plataforma';
}

// ---- o que se está a escrever ----------------------------------------------------------
const CAMPOS_REPO = ['title', 'type', 'id', 'module', 'priority', 'shall', 'rationale', 'scenarios'];
const CAMPOS_PLAT = ['title', 'type', 'status', 'module', 'submodule', 'priority', 'phase', 'need', 'earsPattern', 'condition', 'shall', 'measure', 'rationale', 'verification', 'relatedRequirementIds', 'notes'];
const camposDe = (r) => (r.repo ? CAMPOS_REPO : CAMPOS_PLAT);
const soCampos = (r) => Object.fromEntries(camposDe(r).map((k) => [k, k === 'scenarios' ? lista(r.scenarios).map(({ title = '', when = '', then = '' }) => ({ title, when, then })) : k === 'relatedRequirementIds' ? lista(r[k]).join(', ') : k === 'shall' ? r.shall || r.description || '' : k === 'status' ? r.status || 'draft' : r[k] || '']));
const rascunhoReq = (r) => R1.rasc[`${S.pid}|${r.chave}`] || null;
const porRascunhoReq = (r, v) => { const k = `${S.pid}|${r.chave}`; if (!v || JSON.stringify(v) === JSON.stringify(soCampos(r))) delete R1.rasc[k]; else R1.rasc[k] = v; };
const NOVO = '*novo*';
/** O que aparece no formulário: o rascunho, se houver; senão o que está guardado. */
function abertoReq(l) {
  if (R1.chave === NOVO) return R1.novo;
  return l.find((r) => r.chave === R1.chave) || null;
}
const sujos = () => Object.keys(R1.rasc).filter((k) => k.startsWith(`${S.pid}|`)).length;

function novoRequisitoAqui(capability = '') {
  const repo = Boolean(ligada()) && lista(foto().requirements).length > 0;
  const cap = capability || lista(foto().requirements)[0]?.capability || '';
  R1.novo = { repo, chave: NOVO, capability: repo ? cap : '', type: 'functional', priority: 'medium', module: '', title: '', shall: '', scenarios: repo ? [{ title: '', when: '', then: '' }] : [] };
  delete R1.rasc[`${S.pid}|${NOVO}`];
  R1.chave = NOVO;
  desenhar();
  document.querySelector('[data-rq=title]')?.focus();
}

async function guardarRequisito(r) {
  const v = rascunhoReq(r) || soCampos(r);
  if (!v.title.trim()) throw new Error('Falta o título: o que se consegue fazer.');
  let chave;
  if (r.repo) {
    const path = r.chave === NOVO ? `openspec/specs/${r.capability}/spec.md` : ficheiroDe(r);
    const f = await lerFicheiro(path);
    const key = r.chave === NOVO ? '' : r.id || r.title;
    const la = lista(f.view?.piece?.requirements).find((x) => (x.id && x.id === r.id) || x.title === r.title);
    // O que se abriu já não é o que está no ficheiro: não se escreve por cima de outra pessoa.
    if (key && la && JSON.stringify(soCampos({ ...la, repo: true })) !== JSON.stringify(soCampos(r))) { esquecer('pasta'); await carregar(); throw new Error('Este requisito mudou no repositório entretanto. Já está aqui a versão nova; o que escreveu continua no formulário.'); }
    const { content } = await api(`${Q()}/workspace/spec-edit`, { method: 'POST', body: { path, content: f.content, key, requirement: { ...v, scenarios: v.scenarios.filter((c) => c.title || c.when || c.then).map((c, i) => ({ ...c, title: c.title || `Caso ${i + 1}` })) } } });
    chave = `${r.capability}/${v.id.trim() || v.title.trim()}`;
    delete R1.rasc[`${S.pid}|${r.chave}`];
    R1.chave = chave;
    const feito = await gravarFicheiro(path, content, f.sha);
    depoisDeGuardar(path, feito);
  } else {
    const antes = new Set(doProjecto('requirements').map((x) => x.id));
    const corpo = { ...v, relatedRequirementIds: v.relatedRequirementIds.split(/[\s,;]+/).filter(Boolean) };
    if (r.chave === NOVO) delete corpo.status; else delete corpo.type;
    if (corpo.status === 'approved' && r.status !== 'approved' && faltamPartes({ ...r, ...corpo })) throw new Error('Para aprovar, falta poder testá-lo: quando acontece, o que faz, quanto, porquê e como se testa.');
    const x = await api(`${P()}/requirements${r.chave === NOVO ? '' : `/${encodeURIComponent(r.id)}`}`, { method: r.chave === NOVO ? 'POST' : 'PATCH', body: corpo });
    chave = r.chave === NOVO ? lista(x?.project?.requirements).find((y) => !antes.has(y.id))?.id || '' : r.id;
    if (r.chave === NOVO && S.sub && chave) await mudar('etiquetar', { ids: [chave], sub: S.sub }, { calado: true });
    delete R1.rasc[`${S.pid}|${r.chave}`];
    R1.chave = chave;
    esquecer('projecto', 'historico');
    avisar('Guardado.');
    await carregar();
  }
}
const apagarRequisito = (r) => (r.repo
  ? confirmar(`Apagar «${curto(r.title, 80)}»?`, `Sai de ${ficheiroDe(r)}. A versão anterior fica no histórico do repositório.`, async () => {
    const path = ficheiroDe(r);
    const f = await lerFicheiro(path);
    const { content } = await api(`${Q()}/workspace/spec-edit`, { method: 'POST', body: { path, content: f.content, key: r.id || r.title, remove: true } });
    porRascunhoReq(r, null);
    R1.chave = '';
    await gravarFicheiro(path, content, f.sha);
  })
  : mudar('apagar', { tipo: 'requisito', id: r.id }).then(() => { R1.chave = ''; desenhar(); }));

/** A frase como vai ficar, enquanto se escreve. */
function fraseDe(r, v) {
  const resposta = String(v.shall || '').trim().replace(/[.;,]+$/, '');
  if (!resposta) return 'Escreva o que o sistema faz.';
  if (r.repo) return fraseBoa(v) ? `${resposta}.` : 'Falta dizer que é obrigatório: use «SHALL» ou «deve» na frase.';
  const [, , pede, fazer] = FORMAS_FRASE.find(([k]) => k === (v.earsPattern || '')) || FORMAS_FRASE[0];
  const gatilho = String(v.condition || '').trim().replace(/[.;,]+$/, '');
  return pede && !gatilho ? `Falta completar «${pede}».` : fazer(resposta, gatilho);
}
/** No repositório a frase escreve-se inteira: só se avisa quando lhe falta a obrigação. */
const fraseBoa = (v) => /\b(SHALL|MUST|DEVE)\b/i.test(v.shall || '');
/** O que falta para se poder testar, numa frase. */
function faltaNoRequisito(r, v) {
  if (r.repo) return v.scenarios.some((c) => c.when && c.then) ? '' : 'Falta pelo menos um caso, com «quando» e «então»: é o que se testa.';
  const f = v.type === 'functional' ? PARTES.filter(([k]) => !String(v[k] || '').trim()).map(([, n]) => n.toLowerCase().replace('?', '')) : [];
  return f.length ? `Para aprovar falta: ${f.join('; ')}.` : '';
}

// ---- o formulário ----------------------------------------------------------------------
function formularioReq(r, l) {
  const v = rascunhoReq(r) || soCampos(r);
  const novo = r.chave === NOVO;
  const mudou = novo || Boolean(rascunhoReq(r));
  const at = (k) => `data-rq="${k}"`;
  const texto = (k, nome, { linhas = 2, dica = '' } = {}) => `<label class="campo">${nome}<textarea class="i" rows="${linhas}" ${at(k)} placeholder="${h(dica)}">${h(v[k])}</textarea></label>`;
  const linha1 = (k, nome, dica = '', extra = '') => `<label class="campo">${nome}<input class="i" ${at(k)} value="${h(v[k])}" placeholder="${h(dica)}" ${extra} /></label>`;
  const escolha = (k, nome, op) => `<label class="campo">${nome}<select ${at(k)}>${(op.some(([x]) => x === v[k]) ? op : [[v[k], v[k] || 'Por dizer'], ...op]).map(([x, n]) => `<option value="${h(x)}" ${x === v[k] ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></label>`;
  const i = l.findIndex((x) => x.chave === r.chave);
  const forma = FORMAS_FRASE.find(([k]) => k === (v.earsPattern || '')) || FORMAS_FRASE[0];
  const falta = faltaNoRequisito(r, v);
  const caso = (c, k) => `<div class="caso2" data-caso="${k}"><div class="fila entre"><input class="i" data-rc="title" aria-label="Nome do caso ${k + 1}" placeholder="Nome do caso" value="${h(c.title)}" /><span class="fila junta"><button type="button" class="k" data-rc-faz="sobe" aria-label="Subir o caso ${k + 1}" ${k ? '' : 'disabled'}>↑</button><button type="button" class="k" data-rc-faz="copia" aria-label="Duplicar o caso ${k + 1}">Duplicar</button><button type="button" class="k perigo" data-rc-faz="tira" aria-label="Retirar o caso ${k + 1}">×</button></span></div>
<label><span>Quando</span><textarea class="i" rows="1" data-rc="when" placeholder="o que alguém faz, ou o que acontece">${h(c.when)}</textarea></label><label><span>Então</span><textarea class="i" rows="1" data-rc="then" placeholder="o que se tem de ver">${h(c.then)}</textarea></label></div>`;
  const ligadas = tarefas().filter((t) => r.id && (lista(t.linkedRequirementIds).includes(r.id) || String(t.description || '').includes(r.id)));
  const testes = r.repo || novo ? [] : testesDe(r);
  return `<section class="b req-form" data-req="${h(r.chave)}"><div class="fila entre"><span class="fila junta"><button type="button" class="k so-tel" ${faz(() => { R1.chave = ''; desenhar(); })}>‹ Lista</button><span class="sigla">${h(novo ? 'Novo' : r.id || SIGLA[r.type] || '')}</span><span class="m">${h(r.repo ? nomeCapacidade(r.capability) : 'Na plataforma')}</span></span><span class="fila junta">${novo ? '' : `${bt('‹', () => abrirReq(l[i - 1]), 'k', `aria-label="Anterior" ${i > 0 ? '' : 'disabled'}`)}${bt('›', () => abrirReq(l[i + 1]), 'k', `aria-label="Seguinte" ${i >= 0 && i < l.length - 1 ? '' : 'disabled'}`)}`}</span></div>
${novo && r.repo ? `<label class="campo">Em que funcionalidade?<select data-rq-cap>${lista(foto().requirements).map((s) => `<option value="${h(s.capability)}" ${s.capability === r.capability ? 'selected' : ''}>${h(nomeCapacidade(s.capability))}</option>`).join('')}</select></label>` : ''}
${linha1('title', 'O que se consegue fazer', 'Comece por um verbo')}
<div class="req-linha">${r.repo || novo ? escolha('type', 'Tipo', TIPO_REQUISITO) : `<div class="campo">Tipo<span class="i lido1">${h(NOME_TIPO[r.type] || r.type)}</span></div>`}${escolha('priority', 'Prioridade', PRIORIDADE)}${r.repo ? linha1('module', 'Parte do sistema', 'Backend', 'list="req-modulos"') : escolha('module', 'Parte do sistema', PARTES_SISTEMA.map(([k]) => [k, k]))}${r.repo ? linha1('id', 'Número', 'FR-12') : novo ? '' : escolha('status', 'Estado', ESTADO_REQ)}</div>
${r.repo ? `<datalist id="req-modulos">${[...new Set(l.map((x) => x.module).filter(Boolean))].map((m) => `<option value="${h(m)}"></option>`).join('')}</datalist>` : ''}
<fieldset><legend>A frase</legend>${r.repo ? '' : escolha('earsPattern', 'Como está escrito', FORMAS_FRASE.map(([k, n]) => [k, n]))}${!r.repo && forma[2] ? linha1('condition', forma[2], 'a recepção confirma uma reserva') : ''}${texto('shall', r.repo ? 'O sistema SHALL…' : 'O que faz o sistema', { linhas: 3, dica: r.repo ? 'A Digitu SHALL …' : 'avisar o consultor no telemóvel' }).replace('A Digitu SHALL …', 'O sistema SHALL …')}<p class="frase" data-frase ${r.repo && fraseBoa(v) ? 'hidden' : ''}>${h(fraseDe(r, v))}</p>${texto('rationale', 'Porque é preciso', { linhas: 2 })}</fieldset>
${r.repo ? `<fieldset><legend>Os casos que dizem quando está certo</legend><div data-casos-req>${v.scenarios.map(caso).join('') || '<p class="m">Ainda não há casos.</p>'}</div><div>${bt('Juntar um caso', () => { const n = { ...v, ...(rascunhoReq(r) || {}) }; porRascunhoReq(r, { ...n, scenarios: [...n.scenarios, { title: '', when: '', then: '' }] }); desenhar(); [...document.querySelectorAll('[data-rc=title]')].pop()?.focus(); }, 's')}</div></fieldset>`
    : `<fieldset><legend>Como se sabe que está feito</legend><div class="req-linha">${linha1('measure', 'Quanto, ou em quanto tempo', 'ao fim de duas horas')}${linha1('verification', 'Como se testa', 'escrever pelo chat e esperar pelo aviso')}</div>${testes.length ? `<p class="m">${testes.map((t) => `${h(t.title)}: ${t.status === 'validated' ? 'passa' : 'por confirmar'}`).join('. ')}</p>` : ''}</fieldset>
<details ${v.need || v.notes || v.relatedRequirementIds || v.submodule ? 'open' : ''}><summary>Mais: necessidade, área, fase, relações e notas</summary><div class="dentro-req">${texto('need', 'A necessidade de quem pede')}<div class="req-linha">${linha1('submodule', 'Área', 'entradas, pagamentos')}${escolha('phase', 'Fase', [['Backlog', 'Sem fase'], ...[...fasesReq().values()].filter(Boolean).map((n) => [n, n])])}</div>${linha1('relatedRequirementIds', 'Depende de, ou relaciona-se com', 'FR-03, FR-07')}${texto('notes', 'Notas')}</div></details>`}
<p class="req-falta" data-falta ${falta ? '' : 'hidden'}>${h(falta)}</p>
<div class="req-pe"><div class="fila junta"><button type="button" class="p" data-guardar-req ${faz(() => guardarRequisito(r))} ${mudou ? '' : 'disabled'}>${r.repo ? 'Guardar no repositório' : 'Guardar'}</button>${bt(novo ? 'Cancelar' : 'Deitar fora', () => { porRascunhoReq(r, null); delete R1.rasc[`${S.pid}|${r.chave}`]; if (novo) R1.chave = ''; desenhar(); }, 's', `data-largar-req ${mudou ? '' : 'disabled'}`)}<span class="m" data-sujo role="status">${mudou && !novo ? 'Por guardar' : ''}</span></div>${novo ? '' : `<div class="fila junta">${!r.repo && !APROVADO.has(r.status) ? bt('Aprovar', () => { if (rascunhoReq(r)) throw new Error('Guarde primeiro o que escreveu.'); return aprovarRequisito(r); }) : ''}${bt('Criar tarefa', () => tarefaDe(r).fn())}${r.repo ? bt('Abrir o ficheiro', () => abrirFicheiro(ficheiroDe(r), nomeCapacidade(r.capability))) : bt('Ver testes', () => verTestes(r))}${bt('Apagar', () => apagarRequisito(r), 'k perigo')}</div>`}</div>
${ligadas.length ? `<p class="m">Tarefas ligadas: ${ligadas.slice(0, 6).map((t) => elo(t.title, () => ir({ pag: 'Trabalho', tarefa: t.id }))).join(' ')}</p>` : ''}</section>`;
}
function abrirReq(r) {
  if (!r) return;
  R1.chave = r.chave;
  desenhar();
  if (window.matchMedia('(max-width: 1000px)').matches) document.querySelector('.req-form')?.scrollIntoView({ block: 'start' });
  else document.querySelector('.req-item[aria-current]')?.scrollIntoView({ block: 'nearest' });
}

// ---- a página --------------------------------------------------------------------------
function editorRequisitos() {
  const todos = todosRequisitos();
  if (!todos.length && R1.chave !== NOVO) return cartao(`<h2>Ainda não há requisitos</h2><p>Um requisito diz uma coisa que o sistema faz, e como se sabe que está certa.</p><div class="fila">${bt('Escrever o primeiro', () => novoRequisitoAqui(), 'p')}${bt('Pedir à IA uma proposta', rascunhoDe('requisitos'), 's')}${bt('Importar de um texto', importarTexto('requisito'), 's')}</div>`);
  const como = R1.como || (todos.some((r) => r.repo) ? 'capacidade' : 'tipo');
  const l = todos.filter((r) => (!R1.tipo || r.type === R1.tipo) && passa(r.id, r.title, r.shall, r.description, r.capability));
  const grupos = new Map();
  for (const r of l) { const k = grupoDe(r, como); grupos.set(k, [...(grupos.get(k) || []), r]); }
  const arrumados = [...grupos].sort((a, b) => a[0].localeCompare(b[0], 'pt'));
  const naOrdem = arrumados.flatMap(([, x]) => x);
  let r = abertoReq(todos);
  const largo = window.matchMedia('(min-width: 1001px)').matches;
  // Num ecrã largo há sempre um aberto; num telemóvel começa-se pela lista.
  if (!r && largo && naOrdem[0]) { r = naOrdem[0]; R1.chave = r.chave; }
  const item = (x) => { const n = lista(x.scenarios).length; const inteiro = !faltaNoRequisito(x, soCampos(x)); return `<button type="button" class="req-item" ${r?.chave === x.chave ? 'aria-current="true"' : ''} ${faz(() => abrirReq(x))}><span class="sigla">${h(x.id || SIGLA[x.type] || '')}</span><span><b>${h(rascunhoReq(x)?.title || x.title)}</b><small>${[x.module, PRIORIDADE.find(([k]) => k === x.priority)?.[1], x.repo ? conta(n, 'caso', 'casos') : ESTADO_REQ.find(([k]) => k === (x.status || 'draft'))?.[1]].filter(Boolean).map(h).join(' · ')}</small></span>${rascunhoReq(x) ? '<i class="ponto" title="Por guardar"></i>' : inteiro ? '' : '<i class="ponto falta" title="Falta com que se testa"></i>'}</button>`; };
  const abertoG = (k) => { const e = R1.abertos[`${como}|${k}`]; return e !== undefined ? e : Boolean(S.q) || arrumados.length < 3 || grupos.get(k).some((x) => x.chave === r?.chave); };
  const tipos = [...new Set(todos.map((x) => x.type))];
  const cap = r && r.repo ? r.capability : '';
  return `<div class="reqs ${r ? 'com-aberto' : ''}"><aside class="b req-lista"><div class="fila junta">${bt('Novo requisito', () => novoRequisitoAqui(cap), 'p')}<details class="req-mais"><summary>Mais</summary><div class="fila junta">${bt('Pedir à IA uma proposta', rascunhoDe('requisitos'))}${bt('Importar de um texto', importarTexto('requisito'))}${daBase().length ? bt('Mudar vários', mudarVarios) : ''}${bt('Exportar', exportarRequisitos)}</div></details></div>
<input class="i" type="search" data-m="q" value="${h(S.q || '')}" placeholder="Procurar por número, título ou texto" aria-label="Procurar requisitos" />
<div class="req-linha"><label class="campo">Arrumar por<select data-rq-como>${COMO.map(([k, n]) => `<option value="${k}" ${k === como ? 'selected' : ''}>${n}</option>`).join('')}</select></label>${tipos.length > 1 ? `<label class="campo">Tipo<select data-rq-tipo><option value="">Todos</option>${tipos.map((t) => `<option value="${h(t)}" ${t === R1.tipo ? 'selected' : ''}>${h(NOME_TIPO[t] || t)}</option>`).join('')}</select></label>` : ''}</div>
<p class="m">${conta(l.length, 'requisito', 'requisitos')}${sujos() ? `, ${sujos()} por guardar` : ''}</p>
<div class="req-grupos">${arrumados.map(([k, x]) => `<div><button type="button" class="req-grupo" aria-expanded="${abertoG(k)}" ${faz(() => { R1.abertos[`${como}|${k}`] = !abertoG(k); desenhar(); })}><span>${h(k)}</span><small>${x.length}</small></button>${abertoG(k) ? x.map(item).join('') : ''}</div>`).join('') || (todos.length ? '<p class="m">Nenhum com essa palavra.</p>' : '')}</div></aside>${r ? formularioReq(r, naOrdem) : ''}</div>`;
}

/** Requisitos, em Guiado: o editor, e as jornadas de onde eles vêm. */
function requisitosGuiado() {
  if (S.d.pasta === undefined && S.d.projecto?.workspace !== null && !(S.d.falhas || {}).pasta) return cartao('<p>A ler os requisitos…</p>');
  const vista = R1.vista || (todosRequisitos().length ? 'req' : 'jor');
  return `<nav class="abas" aria-label="O que ver">${[['jor', 'Jornadas'], ['req', 'Requisitos']].map(([k, t]) => `<button type="button" class="t" aria-pressed="${k === vista}" ${faz(async () => { await largarJornada(); R1.vista = k; desenhar(); })}>${t}</button>`).join('')}</nav>${vista === 'req' ? editorRequisitos() : jornadasNoQuadro()}`;
}

// Escrever não volta a desenhar a página: só a frase, o que falta e os botões.
function escreverReq(ev) {
  const casa = ev.target.closest?.('.req-form');
  if (!casa) return;
  const r = abertoReq(todosRequisitos());
  if (!r) return;
  const v = JSON.parse(JSON.stringify(rascunhoReq(r) || soCampos(r)));
  const { rq, rc } = ev.target.dataset;
  if (rq) v[rq] = ev.target.value;
  else if (rc) v.scenarios[Number(ev.target.closest('[data-caso]').dataset.caso)][rc] = ev.target.value;
  else return;
  porRascunhoReq(r, v);
  if (rq === 'earsPattern' && ev.type === 'change') { desenhar(); document.querySelector('[data-rq=condition]')?.focus(); return; }
  const mudou = r.chave === NOVO || Boolean(rascunhoReq(r));
  Object.assign(casa.querySelector('[data-frase]'), { textContent: fraseDe(r, v), hidden: r.repo && fraseBoa(v) });
  const falta = faltaNoRequisito(r, v);
  Object.assign(casa.querySelector('[data-falta]'), { textContent: falta, hidden: !falta });
  casa.querySelector('[data-guardar-req]').disabled = !mudou;
  casa.querySelector('[data-largar-req]').disabled = !mudou;
  casa.querySelector('[data-sujo]').textContent = mudou && r.chave !== NOVO ? 'Por guardar' : '';
}
document.addEventListener('input', escreverReq);
document.addEventListener('change', (ev) => {
  if (ev.target.matches?.('.req-form select')) escreverReq(ev);
  if (ev.target.matches?.('[data-rq-como]')) { R1.como = ev.target.value; desenhar(); }
  if (ev.target.matches?.('[data-rq-tipo]')) { R1.tipo = ev.target.value; desenhar(); }
  if (ev.target.matches?.('[data-rq-cap]')) { R1.novo.capability = ev.target.value; }
});
document.addEventListener('click', (ev) => {
  const b = ev.target.closest?.('[data-rc-faz]');
  if (!b) return;
  const r = abertoReq(todosRequisitos());
  const v = JSON.parse(JSON.stringify(rascunhoReq(r) || soCampos(r)));
  const i = Number(b.closest('[data-caso]').dataset.caso);
  const [c] = v.scenarios.splice(i, 1);
  if (b.dataset.rcFaz === 'sobe') v.scenarios.splice(i - 1, 0, c);
  if (b.dataset.rcFaz === 'copia') v.scenarios.splice(i, 0, c, { ...c, title: `${c.title} (cópia)` });
  porRascunhoReq(r, v);
  desenhar();
});
document.addEventListener('keydown', (ev) => {
  if (!(ev.ctrlKey || ev.metaKey) || ev.key.toLowerCase() !== 's' || !ev.target.closest?.('.req-form')) return;
  ev.preventDefault();
  document.querySelector('[data-guardar-req]:not(:disabled)')?.click();
});
window.addEventListener('beforeunload', (ev) => { if (Object.keys(R1.rasc).length || mesaAberta?.relogio) ev.preventDefault(); });
