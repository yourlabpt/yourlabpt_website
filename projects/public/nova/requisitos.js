/**
 * Nova plataforma, o editor de requisitos: a lista à esquerda, o requisito aberto à direita, a
 * escrever-se ali mesmo. Serve os que estão no repositório (openspec/specs, um commit por
 * mudança) e os da plataforma. O que se escreve fica em rascunho neste ecrã até se guardar.
 */
/* eslint-disable no-unused-vars, no-undef */
const R1 = { abertos: {}, chave: '', como: '', tipo: '', rasc: {}, rot: {}, vista: '' };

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
/** O nome escrito no ficheiro, se alguém o escreveu; senão, o da pasta, com os acentos que uma pasta não leva. */
const ACENTOS = { acoes: 'acções', accoes: 'acções', financas: 'finanças', ligacoes: 'ligações', marcacoes: 'marcações', automaticos: 'automáticos', dominio: 'domínio', dominios: 'domínios', cartao: 'cartão', paginas: 'páginas', pagina: 'página', publicacoes: 'publicações', notificacoes: 'notificações', definicoes: 'definições', sessao: 'sessão', sessoes: 'sessões', gestao: 'gestão', autenticacao: 'autenticação', integracoes: 'integrações', relatorios: 'relatórios', servicos: 'serviços', orcamentos: 'orçamentos', historico: 'histórico', seguranca: 'segurança', negocio: 'negócio', negocios: 'negócios', operacao: 'operação', area: 'área', areas: 'áreas', google: 'Google', instagram: 'Instagram', whatsapp: 'WhatsApp', mcp: 'MCP', api: 'API' };
const nomeCapacidade = (c) => {
  const escrito = String(lista(foto().requirements).find((s) => s.capability === c)?.title || '').replace(/\s+Specification$/i, '').trim();
  const t = escrito && escrito !== c && !/^(backend|frontend|system|capacidade|spec)$/i.test(escrito) ? escrito : String(c || '').replace(/-/g, ' ').replace(/[a-z]+/g, (x) => ACENTOS[x] || x);
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const fasesReq = () => new Map([...doProjecto('phases'), ...lista(foto().phases)].map((f) => [f.id || f.file, f.name || f.title]));
const COMO = [['etiqueta', 'Negócio e engenharia'], ['capacidade', 'Funcionalidade'], ['tipo', 'Tipo'], ['modulo', 'Parte do sistema'], ['prioridade', 'Prioridade'], ['fase', 'Fase'], ['estado', 'Estado']];
/** Quatro perguntas diferentes: o que faz, quão bem, como se constrói, e com que ferramentas. */
const GRUPO_REQ = { regra: 'Do negócio', caso: 'Do negócio', qualidade: 'Promessas: quão bem funciona', estrutura: 'De engenharia', codigo: 'De engenharia', paradigma: 'De engenharia', tecnologia: 'De tecnologia' };
function grupoDe(r, como) {
  if (como === 'etiqueta') return ['test_case', 'out_of_scope'].includes(r.type) ? 'Testes, e o que fica de fora' : GRUPO_REQ[etiquetaReq(r).id];
  if (como === 'tipo') return NOME_TIPO[r.type] || 'Sem tipo';
  if (como === 'modulo') return [r.module, r.submodule].filter(Boolean).join(', ') || 'Sem parte dita';
  if (como === 'prioridade') return PRIORIDADE.find(([k]) => k === r.priority)?.[1] || 'Sem prioridade';
  if (como === 'fase') return fasesReq().get(r.phaseId || r.phase) || r.phase || 'Sem fase';
  if (como === 'estado') return r.repo ? 'No repositório' : ESTADO_REQ.find(([k]) => k === (r.status || 'draft'))?.[1] || 'Rascunho';
  return r.repo ? nomeCapacidade(r.capability) : doProjecto('capabilities').find((c) => lista(c.requirementIds).includes(r.id))?.name || 'Só na plataforma';
}

// ---- o que se está a escrever ----------------------------------------------------------
const CAMPOS_REPO = ['title', 'type', 'id', 'module', 'priority', 'shall', 'rationale', 'code', 'scenarios'];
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
/** A etiqueta, quem pode pedir e o que serve: ficam ao lado do requisito, e guardam-se com ele. */
const rascRot = (r) => R1.rot[`${S.pid}|${r.chave}`] || null;
const rotAgora = (r) => ({ ...rotuloDe(r.chave), ...rascRot(r) });
const largarRot = (r) => { delete R1.rot[`${S.pid}|${r.chave}`]; };
const porRot = (r, v) => { const g = rotuloDe(r.chave); const x = Object.fromEntries(Object.entries({ ...rascRot(r), ...v }).filter(([k, t]) => t !== (g[k] || ''))); if (Object.keys(x).length) R1.rot[`${S.pid}|${r.chave}`] = x; else largarRot(r); };
const mudouReq = (r) => r.chave === NOVO || Boolean(rascunhoReq(r) || rascRot(r));
const sujos = () => new Set([...Object.keys(R1.rasc), ...Object.keys(R1.rot)].filter((k) => k.startsWith(`${S.pid}|`))).size;

function novoRequisitoAqui(capability = '', antes = {}, rotulo = null) {
  const repo = Boolean(ligada()) && lista(foto().requirements).length > 0;
  const cap = capability || lista(foto().requirements)[0]?.capability || '';
  R1.novo = { repo, chave: NOVO, capability: repo ? cap : '', type: 'functional', priority: 'medium', module: '', title: '', shall: '', scenarios: repo ? [{ title: '', when: '', then: '' }] : [], ...antes };
  delete R1.rasc[`${S.pid}|${NOVO}`];
  delete R1.rot[`${S.pid}|${NOVO}`];
  if (rotulo) R1.rot[`${S.pid}|${NOVO}`] = rotulo;
  R1.chave = NOVO;
  desenhar();
  document.querySelector('[data-rq=title]')?.focus();
}

async function guardarRequisito(r) {
  const v = rascunhoReq(r) || soCampos(r);
  if (!v.title.trim()) throw new Error('Falta o título: o que se consegue fazer.');
  let chave;
  const rot = rascRot(r);
  // Mudar o número ou o título muda a chave: o que se disse dele vai atrás.
  const guardarRot = async (nova) => { const antes = r.chave !== NOVO && nova !== r.chave && N().rotulos?.[r.chave] ? r.chave : ''; if (nova && (rot || antes)) await mudar('rotulo_guardar', { chave: nova, ...rot, ...(antes ? { antes } : {}) }, { calado: true, quieto: true }); largarRot(r); };
  if (r.chave !== NOVO && !rascunhoReq(r)) { await guardarRot(r.chave); avisar('Guardado.'); return carregar(); }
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
    await guardarRot(chave);
    if (r.chave === NOVO) await ligarRequisitoNovo(chave);
    depoisDeGuardar(path, feito);
  } else {
    const antes = new Set(doProjecto('requirements').map((x) => x.id));
    const corpo = { ...v, relatedRequirementIds: v.relatedRequirementIds.split(/[\s,;]+/).filter(Boolean) };
    if (r.chave === NOVO) delete corpo.status; else delete corpo.type;
    if (corpo.status === 'approved' && r.status !== 'approved' && faltamPartes({ ...r, ...corpo })) throw new Error('Para aprovar, falta poder testá-lo: quando acontece, o que faz, quanto, porquê e como se testa, sem abrir o ecrã.');
    const x = await api(`${P()}/requirements${r.chave === NOVO ? '' : `/${encodeURIComponent(r.id)}`}`, { method: r.chave === NOVO ? 'POST' : 'PATCH', body: corpo });
    chave = r.chave === NOVO ? lista(x?.project?.requirements).find((y) => !antes.has(y.id))?.id || '' : r.id;
    if (r.chave === NOVO && S.sub && chave) await mudar('etiquetar', { ids: [chave], sub: S.sub }, { calado: true });
    delete R1.rasc[`${S.pid}|${r.chave}`];
    await guardarRot(chave);
    if (r.chave === NOVO) await ligarRequisitoNovo(chave);
    R1.chave = chave;
    esquecer('projecto', 'historico');
    avisar('Guardado.');
    await carregar();
  }
  return undefined;
}
/** Um cartão do negócio que fala de uma ferramenta são dois: a necessidade fica, a ferramenta pode trocar-se. */
const externosDoDesenho = () => N().blocos.filter((b) => b.tipo === 'externo').map((b) => b.nome);
const ferramentaEm = (r, v) => (r.chave !== NOVO && pergunto('ferramenta') && !respondida1(`ferr:${r.chave}`) && Ideias.ETIQUETAS.find((e) => e.id === (rotAgora(r).etiqueta || etiquetaReq(r).id))?.grupo === 'negocio' && !['test_case', 'out_of_scope'].includes(r.type) ? Ideias.ferramentasEm(`${v.title} ${v.shall}`, externosDoDesenho())[0] : '') || '';
function separarEmDois(r, v, ferr) {
  if (rascunhoReq(r)) throw new Error('Guarde primeiro o que escreveu.');
  janela('Separar em dois', [
    { id: 'negocio', nome: 'Fica no negócio: o que a pessoa precisa', valor: Ideias.semFerramenta(v.title, ferr) || v.title, obrigatorio: true, ajuda: 'Sem nomes de ferramentas.' },
    { id: 'tecnica', nome: 'Vai para a engenharia: a ferramenta', valor: `Usar ${ferr}`, obrigatorio: true, ajuda: 'Pode mudar-se mais tarde, sem mexer no primeiro.' },
  ], async (x) => {
    porRascunhoReq(r, { ...soCampos(r), title: x.negocio, ...(r.repo ? {} : { shall: Ideias.semFerramenta(v.shall, ferr) }) });
    await guardarRequisito(r);
    const chave = R1.chave;
    const serve = { etiqueta: 'tecnologia', serve: chave };
    if (r.repo) {
      document.getElementById('janela').close();
      novoRequisitoAqui(r.capability, { title: x.tecnica, type: 'non_functional' }, serve);
      return avisar('O primeiro já está guardado. Acabe de escrever o segundo, e guarde.');
    }
    const antes = new Set(doProjecto('requirements').map((y) => y.id));
    const f = await api(`${P()}/requirements`, { method: 'POST', body: { title: x.tecnica, type: 'non_functional', priority: v.priority || 'medium', module: 'Integrations', rationale: `Serve: ${x.negocio}` } });
    const novo = lista(f?.project?.requirements).find((y) => !antes.has(y.id));
    if (novo) await mudar('rotulo_guardar', { chave: novo.id, ...serve }, { calado: true, quieto: true });
    if (novo && S.sub) await mudar('etiquetar', { ids: [novo.id], sub: S.sub }, { calado: true, quieto: true });
    esquecer('projecto', 'historico');
    await carregar();
    return avisar('São dois. Trocar a ferramenta já não mexe no que o negócio precisa.');
  }, { botao: 'Separar em dois' });
}
/** Uma pergunta de cada vez, em cima do formulário: a ferramenta primeiro, depois a regra. */
function perguntaDoReq(r, v) {
  const ferr = ferramentaEm(r, v);
  if (ferr) return `<div class="alerta" role="status"><h3>Isto fala de uma ferramenta: ${h(ferr)}.</h3><p>Separamos em dois? O que a pessoa precisa fica no negócio. A ferramenta vai para a engenharia, e pode trocar-se.</p><div class="fila">${bt('Separar em dois', () => separarEmDois(r, v, ferr), 'p')}${bt('Deixar assim', () => mudar('pergunta_fechar', { chave: `ferr:${r.chave}`, resposta: 'Deixar assim' }), 's')}${pq('ferramenta')}</div></div>`;
  const chave = `regra:${r.title.slice(0, 120)}`;
  if (r.chave === NOVO || !pergunto('regra') || rotAgora(r).etiqueta || r.type === 'test_case' || !Ideias.pareceRegra(r.title) || respondida1(chave)) return '';
  return `<div class="alerta calma" role="status"><h3>${h(pergunta1('regra'))}</h3><p>«${h(r.title)}» parece uma regra do negócio.</p><div class="fila">${bt('É uma regra', () => mudar('rotulo_guardar', { chave: r.chave, etiqueta: 'regra' }), 'p')}${bt('É do programa', () => mudar('pergunta_fechar', { chave, resposta: 'É do programa' }), 's')}${pq('regra')}</div></div>`;
}
const apagarRequisito = (r) => (r.repo
  ? confirmar(`Apagar «${curto(r.title, 80)}»?`, `Sai de ${ficheiroDe(r)}. A versão anterior fica no histórico do repositório.`, async () => {
    const path = ficheiroDe(r);
    const f = await lerFicheiro(path);
    const { content } = await api(`${Q()}/workspace/spec-edit`, { method: 'POST', body: { path, content: f.content, key: r.id || r.title, remove: true } });
    porRascunhoReq(r, null);
    largarRot(r);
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

/** Lê-se bem por quem não programa? O que há a dizer, enquanto se escreve. */
const claroHtml = (v) => { const l = FraseClara.doRequisito(v); return l.map((p) => `<p>${h(p.onde)}: ${h(p.texto)}</p>`).join(''); };
/** Passa o código que está entre parênteses para a linha própria. O que sobrar na frase só se resolve a reescrever. */
function arrumarCodigo(r) {
  const x = FraseClara.arrumar(rascunhoReq(r) || soCampos(r));
  if (!x.mudou) throw new Error('O código faz parte da frase. Escreva-a de outra maneira, ou use «Melhorar com a IA».');
  porRascunhoReq(r, x.requisito);
  desenhar();
  avisar(x.resta ? 'Passei o que estava entre parênteses. Ainda há código na frase: reescreva-a.' : 'O código passou para a linha dele. Leia a frase, e guarde.');
}

// ---- o formulário ----------------------------------------------------------------------
function formularioReq(r, l) {
  const v = rascunhoReq(r) || soCampos(r);
  const novo = r.chave === NOVO;
  const mudou = mudouReq(r);
  const rot = rotAgora(r);
  const etq = Ideias.ETIQUETAS.find((e) => e.id === rot.etiqueta) || etiquetaReq(novo ? { ...r, ...v } : r);
  const negocio = etq.grupo === 'negocio';
  const teste = ['test_case', 'out_of_scope'].includes(r.type);
  const at = (k) => `data-rq="${k}"`;
  const texto = (k, nome, { linhas = 2, dica = '' } = {}) => `<label class="campo">${nome}<textarea class="i" rows="${linhas}" ${at(k)} placeholder="${h(dica)}">${h(v[k])}</textarea></label>`;
  const linha1 = (k, nome, dica = '', extra = '') => `<label class="campo">${nome}<input class="i" ${at(k)} value="${h(v[k])}" placeholder="${h(dica)}" ${extra} /></label>`;
  const escolha = (k, nome, op) => `<label class="campo">${nome}<select ${at(k)}>${(op.some(([x]) => x === v[k]) ? op : [[v[k], v[k] || 'Por dizer'], ...op]).map(([x, n]) => `<option value="${h(x)}" ${x === v[k] ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></label>`;
  const parte = r.repo ? linha1('module', 'Parte do sistema', 'Backend', 'list="req-modulos"') : escolha('module', 'Parte do sistema', PARTES_SISTEMA.map(([k]) => [k, k]));
  const tipo = r.repo || novo ? escolha('type', 'Tipo', TIPO_REQUISITO) : `<div class="campo">Tipo<span class="i lido1">${h(NOME_TIPO[r.type] || r.type)}</span></div>`;
  const i = l.findIndex((x) => x.chave === r.chave);
  const forma = FORMAS_FRASE.find(([k]) => k === (v.earsPattern || '')) || FORMAS_FRASE[0];
  const falta = faltaNoRequisito(r, v);
  const caso = (c, k) => `<div class="caso2" data-caso="${k}"><div class="fila entre"><input class="i" data-rc="title" aria-label="Nome do caso ${k + 1}" placeholder="Nome do caso" value="${h(c.title)}" /><span class="fila junta"><button type="button" class="k" data-rc-faz="sobe" aria-label="Subir o caso ${k + 1}" ${k ? '' : 'disabled'}>↑</button><button type="button" class="k" data-rc-faz="copia" aria-label="Duplicar o caso ${k + 1}">Duplicar</button><button type="button" class="k perigo" data-rc-faz="tira" aria-label="Retirar o caso ${k + 1}">×</button></span></div>
<label><span>Quando</span><textarea class="i" rows="1" data-rc="when" placeholder="o que alguém faz, ou o que acontece">${h(c.when)}</textarea></label><label><span>Então</span><textarea class="i" rows="1" data-rc="then" placeholder="o que se tem de ver">${h(c.then)}</textarea></label></div>`;
  const ligadas = tarefas().filter((t) => r.id && (lista(t.linkedRequirementIds).includes(r.id) || String(t.description || '').includes(r.id)));
  const testes = r.repo || novo ? [] : testesDe(r);
  return `<section class="b req-form" data-req="${h(r.chave)}"><div class="fila entre"><span class="fila junta"><button type="button" class="k so-tel" ${faz(() => { R1.chave = ''; desenhar(); })}>‹ Lista</button><span class="sigla">${h(novo ? 'Novo' : r.id || SIGLA[r.type] || '')}</span><span class="m">${h(r.repo ? nomeCapacidade(r.capability) : 'Na plataforma')}</span></span><span class="fila junta">${novo ? '' : `${bt('‹', () => abrirReq(l[i - 1]), 'k', `aria-label="Anterior" ${i > 0 ? '' : 'disabled'}`)}${bt('›', () => abrirReq(l[i + 1]), 'k', `aria-label="Seguinte" ${i >= 0 && i < l.length - 1 ? '' : 'disabled'}`)}`}</span></div>
${novo && r.repo ? `<label class="campo">Em que funcionalidade?<select data-rq-cap>${lista(foto().requirements).map((s) => `<option value="${h(s.capability)}" ${s.capability === r.capability ? 'selected' : ''}>${h(nomeCapacidade(s.capability))}</option>`).join('')}</select></label>` : ''}
${linha1('title', negocio ? 'O que se consegue fazer' : 'O que se decide', negocio ? 'Comece por um verbo' : 'As regras não conhecem o ecrã')}
${novo ? '' : perguntaDoReq(r, v)}
<div class="req-linha">${teste ? '' : `<label class="campo">Etiqueta<select data-rot="etiqueta">${Object.entries(Ideias.GRUPOS).map(([g, n]) => `<optgroup label="${n}">${Ideias.ETIQUETAS.filter((e) => e.grupo === g).map((e) => `<option value="${e.id}" ${e.id === etq.id ? 'selected' : ''}>${h(e.nome)}</option>`).join('')}</optgroup>`).join('')}</select></label>`}${escolha('priority', 'Prioridade', PRIORIDADE)}${negocio ? '' : parte}${r.repo ? linha1('id', 'Número', 'FR-12') : novo ? '' : escolha('status', 'Estado', ESTADO_REQ)}</div>
${r.repo ? `<datalist id="req-modulos">${[...new Set(l.map((x) => x.module).filter(Boolean))].map((m) => `<option value="${h(m)}"></option>`).join('')}</datalist>` : ''}
${teste ? '' : `<p class="m">${h(etq.diz)}</p>${negocio
    ? `<label class="campo">${h(pergunta1('quem'))}<input class="i" data-rot="quem" value="${h(rot.quem)}" placeholder="a dona do salão" /></label><p class="m" data-quem ${Ideias.maisDeUma(rot.quem) ? '' : 'hidden'}>Mais do que uma pessoa? Então é melhor ter dois cartões: cada um muda por causa de uma só.</p>`
    : `<label class="campo">${h(pergunta1('serve'))}<select data-rot="serve"><option value="">Ainda não sei</option>${necessidades().filter(([k]) => k !== r.chave).map(([k, t]) => `<option value="${h(k)}" ${k === rot.serve ? 'selected' : ''}>${h(curto(t, 90))}</option>`).join('')}</select></label>${rot.serve ? '' : '<p class="m">Nada técnico devia existir sem motivo.</p>'}`}<div>${pq(negocio ? 'quem' : 'serve')}</div>`}
<fieldset><legend>A frase</legend>${r.repo ? '' : escolha('earsPattern', 'Como está escrito', FORMAS_FRASE.map(([k, n]) => [k, n]))}${!r.repo && forma[2] ? linha1('condition', forma[2], 'a recepção confirma uma reserva') : ''}${texto('shall', r.repo ? 'O sistema SHALL…' : 'O que faz o sistema', { linhas: 3, dica: r.repo ? 'A Digitu SHALL …' : 'avisar o consultor no telemóvel' }).replace('A Digitu SHALL …', 'O sistema SHALL …')}<p class="frase" data-frase ${r.repo && fraseBoa(v) ? 'hidden' : ''}>${h(fraseDe(r, v))}</p><div class="alerta calma" data-claro role="status" ${teste || !claroHtml(v) ? 'hidden' : ''}><h3>Quem não programa percebe isto?</h3><div data-claro-diz>${teste ? '' : claroHtml(v)}</div>${r.repo ? `<div class="fila" data-claro-arruma ${FraseClara.temCodigo(v) ? '' : 'hidden'}>${bt('Passar o código para a linha dele', () => arrumarCodigo(r), 's')}</div>` : ''}</div>${texto('rationale', 'Porque é preciso', { linhas: 2 })}${r.repo ? `<details ${v.code ? 'open' : ''}><summary>Código: onde isto está feito</summary>${linha1('code', 'Para quem programa', 'agenda.cancelar, POST /marcacoes')}</details>` : ''}</fieldset>
${r.repo ? `<fieldset><legend>Os casos que dizem quando está certo</legend>${negocio && pergunto('semecra') ? `<p class="m">${h(pergunta1('semecra'))} Um caso que teste a regra, e não o botão. ${pq('semecra')}</p>` : ''}<div data-casos-req>${v.scenarios.map(caso).join('') || '<p class="m">Ainda não há casos.</p>'}</div><div>${bt('Juntar um caso', () => { const n = { ...v, ...(rascunhoReq(r) || {}) }; porRascunhoReq(r, { ...n, scenarios: [...n.scenarios, { title: '', when: '', then: '' }] }); desenhar(); [...document.querySelectorAll('[data-rc=title]')].pop()?.focus(); }, 's')}</div></fieldset><details><summary>Mais: o tipo no ficheiro</summary><div class="req-linha">${tipo}</div></details>`
    : `<fieldset><legend>Como se sabe que está feito</legend><div class="req-linha">${linha1('measure', 'Quanto, ou em quanto tempo', 'ao fim de duas horas')}${linha1('verification', negocio ? 'Como se testa, sem abrir o ecrã?' : 'Como se testa', 'desmarcar uma hora cria um aviso')}</div>${negocio ? `<div>${pq('semecra')}</div>` : ''}${testes.length ? `<p class="m">${testes.map((t) => `${h(t.title)}: ${t.status === 'validated' ? 'passa' : 'por confirmar'}`).join('. ')}</p>` : ''}</fieldset>
<details ${v.need || v.notes || v.relatedRequirementIds || v.submodule ? 'open' : ''}><summary>Mais: tipo, necessidade, área, fase, relações e notas</summary><div class="dentro-req">${texto('need', 'A necessidade de quem pede')}<div class="req-linha">${tipo}${linha1('submodule', 'Área', 'entradas, pagamentos')}${escolha('phase', 'Fase', [['Backlog', 'Sem fase'], ...[...fasesReq().values()].filter(Boolean).map((n) => [n, n])])}</div>${linha1('relatedRequirementIds', 'Depende de, ou relaciona-se com', 'FR-03, FR-07')}${texto('notes', 'Notas')}</div></details>`}
<p class="req-falta" data-falta ${falta ? '' : 'hidden'}>${h(falta)}</p>
<div class="req-pe"><div class="fila junta"><button type="button" class="p" data-guardar-req ${faz(() => guardarRequisito(r))} ${mudou ? '' : 'disabled'}>${r.repo ? 'Guardar no repositório' : 'Guardar'}</button>${btMelhorar(() => camposDoReq(r, v), () => `Requisito: ${document.querySelector('[data-rq=title]')?.value || ''}`)}${bt(novo ? 'Cancelar' : 'Deitar fora', () => { porRascunhoReq(r, null); largarRot(r); delete R1.rasc[`${S.pid}|${r.chave}`]; if (novo) R1.chave = ''; desenhar(); }, 's', `data-largar-req ${mudou ? '' : 'disabled'}`)}<span class="m" data-sujo role="status">${mudou && !novo ? 'Por guardar' : ''}</span></div>${novo ? '' : `<div class="fila junta">${!r.repo && !APROVADO.has(r.status) ? bt('Aprovar', () => { if (rascunhoReq(r)) throw new Error('Guarde primeiro o que escreveu.'); return aprovarRequisito(r); }) : ''}${bt('Criar tarefa', () => tarefaDe(r).fn())}${r.repo ? bt('Abrir o ficheiro', () => abrirFicheiro(ficheiroDe(r), nomeCapacidade(r.capability))) : bt('Ver testes', () => verTestes(r))}${bt('Apagar', () => apagarRequisito(r), 'k perigo')}</div>`}</div>
${ligadas.length ? `<p class="m">Tarefas ligadas: ${ligadas.slice(0, 6).map((t) => elo(t.title, () => ir({ pag: 'Trabalho', tarefa: t.id }))).join(' ')}</p>` : ''}</section>`;
}
/** Os textos do formulário, cada um com a forma que se consegue testar. */
const camposDoReq = (r, v) => [['title', 'O que se consegue fazer', 'titulo'], ['condition', 'O que a faz acontecer', 'acontece'], ['shall', 'O que faz o sistema', r.repo ? 'shall' : 'faz'], ['rationale', 'Porque é preciso', 'razao'], ['measure', 'Quanto, ou em quanto tempo', 'medida'], ['verification', 'Como se testa', 'teste']]
  // Uma regra e uma escolha técnica são frases, e não acções de alguém.
  .map(([k, nome, padrao]) => ({ sel: `.req-form [data-rq=${k}]`, nome, padrao: k === 'title' && ['regra', 'estrutura', 'codigo', 'paradigma', 'tecnologia'].includes(rotAgora(r).etiqueta) ? 'regra' : padrao }));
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
  const como = R1.como || 'etiqueta';
  const l = todos.filter((r) => (!R1.tipo || r.type === R1.tipo) && passa(r.id, r.title, r.shall, r.description, r.capability));
  const grupos = new Map();
  for (const r of l) { const k = grupoDe(r, como); grupos.set(k, [...(grupos.get(k) || []), r]); }
  const ordemG = [...new Set(Object.values(GRUPO_REQ))];
  const arrumados = [...grupos].sort((a, b) => (como === 'etiqueta' ? (ordemG.indexOf(a[0]) + 1 || 9) - (ordemG.indexOf(b[0]) + 1 || 9) : a[0].localeCompare(b[0], 'pt')));
  // Dentro de cada grupo, primeiro as regras: é o que menos muda.
  if (como === 'etiqueta') for (const [, x] of arrumados) x.sort((a, b) => Ideias.ETIQUETAS.indexOf(etiquetaReq(a)) - Ideias.ETIQUETAS.indexOf(etiquetaReq(b)));
  const naOrdem = arrumados.flatMap(([, x]) => x);
  let r = abertoReq(todos);
  const largo = window.matchMedia('(min-width: 1001px)').matches;
  // Num ecrã largo há sempre um aberto; num telemóvel começa-se pela lista.
  if (!r && largo && naOrdem[0]) { r = naOrdem[0]; R1.chave = r.chave; }
  const item = (x) => { const n = lista(x.scenarios).length; const inteiro = !faltaNoRequisito(x, soCampos(x)); return `<button type="button" class="req-item" ${r?.chave === x.chave ? 'aria-current="true"' : ''} ${faz(() => abrirReq(x))}><span class="sigla">${h(x.id || SIGLA[x.type] || '')}</span><span><b>${h(rascunhoReq(x)?.title || x.title)}</b><small>${como === 'etiqueta' && !['test_case', 'out_of_scope'].includes(x.type) ? etiqueta(etiquetaReq(x).id) : ''}${[como === 'etiqueta' ? '' : x.module, PRIORIDADE.find(([k]) => k === x.priority)?.[1], x.repo ? conta(n, 'caso', 'casos') : ESTADO_REQ.find(([k]) => k === (x.status || 'draft'))?.[1]].filter(Boolean).map(h).join(' · ')}</small></span>${rascunhoReq(x) || rascRot(x) ? '<i class="ponto" title="Por guardar"></i>' : inteiro ? '' : '<i class="ponto falta" title="Falta com que se testa"></i>'}</button>`; };
  const abertoG = (k) => { const e = R1.abertos[`${como}|${k}`]; return e !== undefined ? e : Boolean(S.q) || arrumados.length < 3 || grupos.get(k).some((x) => x.chave === r?.chave); };
  const tipos = [...new Set(todos.map((x) => x.type))];
  const cap = r && r.repo ? r.capability : '';
  return `<div class="reqs em-foco ${r ? 'com-aberto' : ''}"><aside class="b req-lista"><div class="fila junta">${bt('Novo requisito', () => novoRequisitoAqui(cap), 'p')}<details class="req-mais"><summary>Mais</summary><div class="fila junta">${bt('Pedir à IA uma proposta', rascunhoDe('requisitos'))}${bt('Importar de um texto', importarTexto('requisito'))}${daBase().length ? bt('Mudar vários', mudarVarios) : ''}${bt('Exportar', exportarRequisitos)}</div></details></div>
<input class="i" type="search" data-m="q" value="${h(S.q || '')}" placeholder="Procurar por número, título ou texto" aria-label="Procurar requisitos" />
<div class="req-linha"><label class="campo">Arrumar por<select data-rq-como>${COMO.map(([k, n]) => `<option value="${k}" ${k === como ? 'selected' : ''}>${n}</option>`).join('')}</select></label>${tipos.length > 1 ? `<label class="campo">Tipo<select data-rq-tipo><option value="">Todos</option>${tipos.map((t) => `<option value="${h(t)}" ${t === R1.tipo ? 'selected' : ''}>${h(NOME_TIPO[t] || t)}</option>`).join('')}</select></label>` : ''}</div>
<p class="m">${conta(l.length, 'requisito', 'requisitos')}${sujos() ? `, ${sujos()} por guardar` : ''}</p>
${aprovaveis().length ? bt(`Aprovar ${aprovaveis().length === 1 ? 'o que já se pode testar' : `os ${aprovaveis().length} que já se podem testar`}`, aprovarOsQueConferem, 's') : ''}
<div class="req-grupos">${arrumados.map(([k, x]) => `<div><button type="button" class="req-grupo" aria-expanded="${abertoG(k)}" ${faz(() => { R1.abertos[`${como}|${k}`] = !abertoG(k); desenhar(); })}><span>${h(k)}</span><small>${x.length}</small></button>${abertoG(k) ? x.map(item).join('') : ''}</div>`).join('') || (todos.length ? '<p class="m">Nenhum com essa palavra.</p>' : '')}</div></aside>${r ? formularioReq(r, naOrdem) : ''}</div>`;
}

/** Os da plataforma em rascunho a que não falta nada: dizem quando, o que faz, quanto, porquê e como se testa. */
const aprovaveis = () => requisitos().filter((r) => r.source !== 'openspec' && r.type === 'functional' && !APROVADO.has(r.status) && !faltamPartes(r));
/** Lêem-se todos na mesma janela, e só depois se diz que sim. */
const aprovarOsQueConferem = () => { const l = aprovaveis(); janela(l.length === 1 ? 'Aprovar este requisito?' : `Aprovar estes ${l.length} requisitos?`, [], async () => { for (const r of l) await api(`${P()}/requirements/${encodeURIComponent(r.id)}`, { method: 'PATCH', body: { status: 'approved' } }); esquecer('projecto', 'historico'); await carregar(); avisar(l.length === 1 ? 'Aprovado.' : 'Aprovados.'); }, { botao: l.length === 1 ? 'Aprovar' : 'Aprovar todos', texto: 'Todos dizem quando acontecem, o que fazem e como se testam. Leia-os: aprovar é dizer que é mesmo isto.' }); document.querySelector('#janela header')?.insertAdjacentHTML('beforeend', filas(l.map((r) => `<b>${h(r.title)}.</b> ${h(textoRequisito(r) || '')}`))); };

/** Requisitos, em Guiado: a lista que se lê, o editor para os escrever, e as jornadas de onde vêm. */
function requisitosGuiado() {
  if (S.d.pasta === undefined && S.d.projecto?.workspace !== null && !(S.d.falhas || {}).pasta) return cartao('<p>A ler os requisitos…</p>');
  const vista = R1.vista || (todosRequisitos().length ? 'lista' : 'jor');
  const troca = (k) => faz(async () => { await largarJornada(); await largarSequencia(); R1.vista = k; desenhar(); });
  if (vista === 'req' && !S.estudio) return `<div>${bt('‹ Ver a lista', async () => { R1.vista = 'lista'; desenhar(); })}</div>${editorRequisitos()}`;
  return `<nav class="abas vai-barra" aria-label="O que ver">${[['lista', 'Requisitos'], ['jor', 'Jornadas']].map(([k, t]) => `<button type="button" class="t" aria-pressed="${k === (vista === 'req' ? 'lista' : vista)}" ${troca(k)}>${t}</button>`).join('')}</nav>${vista === 'jor' ? jornadasNoQuadro() : S.estudio ? editorRequisitos() : listaRequisitos()}`; // no estúdio trabalha-se: a lista ao lado, e um requisito aberto
}

// Escrever não volta a desenhar a página: só a frase, o que falta e os botões.
function escreverReq(ev) {
  const casa = ev.target.closest?.('.req-form');
  if (!casa) return;
  const r = abertoReq(todosRequisitos());
  if (!r) return;
  const v = JSON.parse(JSON.stringify(rascunhoReq(r) || soCampos(r)));
  const { rq, rc, rot } = ev.target.dataset;
  if (rot) {
    porRot(r, { [rot]: ev.target.value });
    // Num requisito novo, a etiqueta já diz o tipo.
    if (rot === 'etiqueta' && r.chave === NOVO) porRascunhoReq(r, { ...v, type: ev.target.value === 'qualidade' || !['regra', 'caso'].includes(ev.target.value) ? 'non_functional' : 'functional' });
    if (rot !== 'quem') { if (ev.type === 'change') { desenhar(); document.querySelector(`[data-rot=${rot}]`)?.focus(); } return; }
    casa.querySelector('[data-quem]').hidden = !Ideias.maisDeUma(ev.target.value);
  } else if (rq) v[rq] = ev.target.value;
  else if (rc) v.scenarios[Number(ev.target.closest('[data-caso]').dataset.caso)][rc] = ev.target.value;
  else return;
  if (!rot) porRascunhoReq(r, v);
  if (rq === 'earsPattern' && ev.type === 'change') { desenhar(); document.querySelector('[data-rq=condition]')?.focus(); return; }
  const mudou = mudouReq(r);
  Object.assign(casa.querySelector('[data-frase]'), { textContent: fraseDe(r, v), hidden: r.repo && fraseBoa(v) });
  const claro = casa.querySelector('[data-claro]');
  if (claro && !['test_case', 'out_of_scope'].includes(r.type)) {
    const diz = claroHtml(v);
    claro.hidden = !diz;
    claro.querySelector('[data-claro-diz]').innerHTML = diz;
    const a = claro.querySelector('[data-claro-arruma]');
    if (a) a.hidden = !FraseClara.temCodigo(v);
  }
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
window.addEventListener('beforeunload', (ev) => { if (Object.keys(R1.rasc).length || Object.keys(R1.rot).length || mesaAberta?.relogio) ev.preventDefault(); });
