/**
 * Nova plataforma, «Trabalhar com a IA nesta página»: o mesmo bloco no fim de todas as páginas.
 * Escreve-se uma pergunta ou uma mudança; a IA lê só o que a página mostra (lib/nova-pagina.js) e
 * responde, ou propõe um texto ao lado do que lá está agora. Nada entra sem um sim, e depois do sim
 * diz-se onde ficou escrito, com que nome, o que rever, e como se anula.
 */
/* eslint-disable no-unused-vars, no-undef */
const CV = { de: {}, recusas: {} };
const cvChave = (pag) => `${S.pid}|${S.sub}|${pag}`;
const cv = (pag) => (CV.de[cvChave(pag)] = CV.de[cvChave(pag)] || {});
const RAZOES = ['Não é verdade', 'Não é isto que pedi', 'Está complicado', 'Inventou'];

/** Em cada página: o que a IA lê, o que pode propor mudar, e o que mais se pede ali. */
const CONVERSA = {
  Hoje: { le: 'o canvas, as regras, as tarefas por acabar e a meta da semana', muda: 'nada sozinha. Pode guardar uma pergunta', usos: () => [['O que devo fazer primeiro, e porquê?'], ['O que falta para mostrar isto a alguém?'], ['Pedir uma mudança', pedirMudanca]] },
  Caderno: { le: 'o caderno com as respostas e as notas, e as regras', muda: 'as caixas que escolher de uma lista, com o antes e o depois', usos: () => [['Que decisões se contradizem?'], ['O que falta perguntar ao cliente, e por que ordem?'], ['Que casos de uso não têm nenhuma regra por trás?']] },
  Canvas: { le: 'o canvas, o que falta em cada aspecto, os concorrentes, as regras e as perguntas em aberto', muda: 'uma resposta do canvas, ou uma regra', usos: () => [['O que ainda é palpite, e a quem pergunto?'], ['Preparar a conversa com quem sabe', prepararConversa], ['Propor o que falta', proporTodas]] },
  Requisitos: { le: 'o canvas, as regras, os requisitos, as jornadas e as sequências', muda: 'o título de um requisito, um requisito novo ou uma regra', usos: () => [['Que casos difíceis ainda ninguém escreveu?'], ['Há dois requisitos que dizem o mesmo?'], ['Pedir um rascunho de requisitos', rascunhoDe('requisitos')]] },
  Ecrãs: { le: 'os requisitos, as jornadas e os comentários dos ecrãs', muda: 'nada no ecrã. Pode deixar um comentário nele, para a próxima versão', usos: () => [['O que acontece neste ecrã se correr mal?'], ['Desenhar um ecrã novo', () => gerarEcra()]] },
  Desenho: { le: 'o desenho, as sequências, as regras e os requisitos', muda: 'nada. Aqui desenha você: a IA compara, pergunta e explica. Um primeiro desenho pede-se em cima', usos: () => (S.dq === 'neg' && S.vista === 'guiado' ? [['Que pessoa ou serviço falta à volta?'], ['Que estado não tem saída?'], ['Explica-me este desenho como a um cliente']] : S.dq === 'seq' && S.vista === 'guiado' ? [['Que caso difícil falta nesta sequência?'], ['Se um dos serviços não responder, o que acontece aqui?'], ['Há mensagens a mais entre estas partes?']] : [['Que parte sofre mais se mudar o negócio?'], ['Comparar com o código', irComparar()], ['Explica-me este desenho como a um cliente']]) },
  Código: { le: 'o plano do código, as regras e os requisitos', muda: 'nada no plano. Pode guardar uma pergunta', usos: () => [['Que módulo tem responsabilidades a mais?'], ['Que regra do negócio ainda não tem uma classe que a cumpra?'], ['O que vai ser mais difícil de mudar daqui a um ano?']] },
  Decisões: { le: 'as regras, as decisões tomadas, abertas e adiadas, e o canvas', muda: 'nada decidido. Pode guardar uma pergunta', usos: () => [['Qual destas é mais cara de desfazer?'], ['Que decisão pode esperar?'], ['Preparar as opções de uma decisão', () => prepararOpcoes()]] },
  Plano: { le: 'a meta da semana, as fases, as tarefas por acabar e os requisitos', muda: 'a meta da semana', usos: () => (S.pl && S.pl !== 'semana' && !S.sub ? [['Que fase dá mais cedo uma coisa que o cliente usa?'], ['O que é que o cliente não vai perceber nestas fases?'], ['Que risco falta dizer na proposta?']] : [['Esta meta mostra-se a funcionar?'], ['O que é mais arriscado, para fazer primeiro?'], ['Propor uma meta', rascunhoDe('ciclo')]]) },
  Trabalho: { le: 'as tarefas por acabar, a meta da semana e as regras', muda: 'nada sozinha. O que mudar a aplicação passa a pedido', usos: () => [['O que está parado, e porquê?'], ['Que tarefas fazem o mesmo?'], ['Pedir uma mudança', pedirMudanca]] },
  Publicar: { le: 'as versões, as tarefas por acabar e a meta', muda: 'as notas de uma versão', usos: () => [['Escreve as notas desta versão para quem usa'], ['O que pode correr mal ao publicar agora?']] },
  Observar: { le: 'os problemas, as lições, os requisitos e as versões', muda: 'um problema por registar, ou uma regra', usos: () => [['Que problemas se repetem?'], ['Que lição devia passar a regra?'], ['Registar um problema', () => novoProblema()]] },
  Biblioteca: { le: 'os títulos dos documentos e as regras', muda: 'nada. Pode guardar uma pergunta', usos: () => [['Que documento falta para decidir melhor?'], ['Tirar requisitos de um texto', colarTexto]] },
  Definições: { le: 'as regras da casa e as do negócio', muda: 'uma regra da casa', usos: () => [['Que regra da casa evita os erros que mais corrijo?'], ['Há regras da casa que se contradizem?']] },
};
const VAI_DEPOIS = { Hoje: [], Caderno: ['Canvas', 'Requisitos'], Canvas: ['Requisitos', 'Plano'], Requisitos: ['Ecrãs', 'Desenho'], Plano: ['Trabalho'], Publicar: ['Observar'], Observar: ['Canvas'], Definições: [] };

/** Onde fica escrita cada coisa que se aceita, e como se volta atrás. */
async function escreverProposta(r) {
  const [tipo, id] = [r.alvo.split(':')[0], r.alvo.slice(r.alvo.indexOf(':') + 1)];
  const sub = S.sub;
  if (tipo === 'canvas') {
    const antes = (canvasDe(sub).rascunho || canvasDe(sub).emUso)?.respostas?.[id] || {};
    await mudar('canvas_responder', { sub, bloco: id, texto: r.depois, prova: 'por_provar' }, { calado: true, quieto: true });
    return { onde: `no rascunho ${canvasDe(sub).rascunho?.v || ''} do canvas. Só vale quando o puser em uso`, anular: () => mudar('canvas_responder', { sub, bloco: id, texto: antes.texto || '', prova: antes.prova || 'por_provar', quem: antes.quem || '' }, { calado: true, quieto: true }) };
  }
  if (tipo === 'regra') {
    const antes = N().regras.find((x) => x.id === id);
    const f = await mudar('regra_guardar', antes ? { id, texto: r.depois } : { texto: r.depois, de: 'Proposta da IA, aceite', sub }, { calado: true, quieto: true });
    return { onde: 'nas regras do negócio, na plataforma. Vai no princípio de cada pedido à IA', anular: () => (antes ? mudar('regra_guardar', { id, texto: antes.texto }, { calado: true, quieto: true }) : mudar('regra_apagar', { id: f.id }, { calado: true, quieto: true })) };
  }
  if (tipo === 'requisito') {
    if (id !== 'novo') {
      await api(`${P()}/requirements/${encodeURIComponent(id)}`, { method: 'PATCH', body: { title: r.depois } });
      esquecer('projecto');
      return { onde: 'no requisito, na plataforma', anular: async () => { await api(`${P()}/requirements/${encodeURIComponent(id)}`, { method: 'PATCH', body: { title: r.agora } }); esquecer('projecto'); } };
    }
    const antes = new Set(doProjecto('requirements').map((x) => x.id));
    const x = await api(`${P()}/requirements`, { method: 'POST', body: { title: r.depois, type: 'functional', priority: 'medium', module: 'Backend' } });
    const novo = lista(x?.project?.requirements).find((y) => !antes.has(y.id));
    if (sub && novo) await mudar('etiquetar', { ids: [novo.id], sub }, { calado: true, quieto: true });
    esquecer('projecto');
    return { onde: 'nos requisitos, em rascunho. Falta dizer como se testa', anular: novo ? async () => { await mudar('apagar', { tipo: 'requisito', id: novo.id }, { calado: true, quieto: true }); esquecer('projecto'); } : null };
  }
  if (tipo === 'ciclo') {
    const c = cicloAgora();
    if (!c) { await mudar('ciclo_criar', { meta: r.depois, ate: daquiAUmaSemana() }, { calado: true, quieto: true }); return { onde: 'no Plano, como meta de uma semana nova', anular: null }; }
    await mudar('ciclo_editar', { id: c.id, meta: r.depois }, { calado: true, quieto: true });
    return { onde: 'no Plano, na meta da semana', anular: () => mudar('ciclo_editar', { id: c.id, meta: c.meta }, { calado: true, quieto: true }) };
  }
  if (tipo === 'versao') { await mudar('publicacao_editar', { id, notas: r.depois }, { calado: true, quieto: true }); return { onde: 'nas notas da versão, em Publicar', anular: r.agora ? () => mudar('publicacao_editar', { id, notas: r.agora }, { calado: true, quieto: true }) : null }; }
  if (tipo === 'problema') { await mudar('problema_criar', { titulo: curto(r.depois, 190), detalhe: r.depois, sub }, { calado: true, quieto: true }); return { onde: 'nos problemas, em Observar', anular: null }; }
  if (tipo === 'pergunta') { await api(`${P()}/questions`, { method: 'POST', body: { question: r.depois, context: r.porque, status: 'open' } }); esquecer('projecto'); return { onde: 'em Canvas, Perguntas, para levar a uma conversa', anular: null }; }
  if (tipo === 'ecra') { await mudar('ecra_comentar', { id, texto: r.depois }, { calado: true, quieto: true }); const nota = doEcra(id).notas.at(-1); return { onde: 'nos comentários do ecrã. Vai com a próxima versão que pedir', anular: nota ? () => mudar('ecra_tratadas', { id, notas: [nota.id] }, { calado: true, quieto: true }) : null }; }
  if (tipo === 'casa') {
    const { casa } = await api('/nova-casa');
    await api('/nova-casa', { method: 'PUT', body: { regras: [casa.regras, r.depois].filter(Boolean).join('\n') } });
    esquecer('nova');
    return { onde: 'nas regras da casa. Vale em todos os projectos', anular: async () => { await api('/nova-casa', { method: 'PUT', body: { regras: casa.regras } }); esquecer('nova'); } };
  }
  throw new Error('Não sei onde se escreve isto.');
}

async function perguntarPagina(pag, texto, { recusada = '', motivo = '', tipo = '', motor } = {}) {
  const c = cv(pag);
  const t = String(texto || '').trim();
  if (t.length < 4) throw new Error('Escreva primeiro o que quer saber ou mudar.');
  if (pedeSincronizar(t)) return sincronizar();
  // O género é o que se tocou, ou o que as palavras dizem; uma resposta simples deixa a IA ver se era antes um pedido.
  const t1 = tipo || c.tipo || PedidoIA.tipoDe(t, pag);
  const dito = tipo || c.tipo || (t1 === 'responder' ? '' : t1);
  if (motor !== undefined) c.motor = motor;
  // Foi: a caixa fica livre. «Mudar o que escrevi» traz o texto de volta.
  const el = document.querySelector('.conversa [data-enviar]');
  if (el?.value.trim() === t) el.value = '';
  Object.assign(c, { texto: t, r: null, feito: null, erro: '', aPensar: true, explica: null, sem: null, pediu: t1 });
  desenhar();
  try { c.r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: t1 === 'corrigir' ? 'corrigir' : 'pagina', pagina: pag, tipo: dito, motor: c.motor || '', texto: t, sub: S.sub, recusada, motivo, ...(t1 === 'corrigir' ? { folha: folhaAgora().id } : {}) } }); } catch (e) { c.erro = e.message; }
  c.aPensar = false;
  if (S.pag === pag) { desenhar(); document.querySelector('.conversa')?.scrollIntoView({ block: 'nearest' }); }
}
async function aceitarPagina(pag) {
  const c = cv(pag);
  const { r } = c;
  c.feito = { ...(await escreverProposta(r)), nome: r.nome };
  respostaIA(r, true);
  esquecer('historico');
  await carregar();
}
/** Uma recusa diz porquê. A mesma razão, outra vez: talvez falte escrever uma regra. */
async function recusarPagina(pag, razao) {
  const c = cv(pag);
  const r = c.r;
  respostaIA(r, false, { motivo: razao });
  const k = `${S.pid}|${razao}`;
  CV.recusas[k] = (CV.recusas[k] || 0) + 1;
  c.repete = CV.recusas[k] > 1 ? razao : '';
  await perguntarPagina(pag, c.texto, { recusada: r.depois || r.resposta || lista(r.pontos || r.mudancas).map((x) => x.diz || `${x.faz} ${x.codigo || x.titulo}`).join('; '), motivo: razao, tipo: c.pediu });
}

function cartaoResposta(pag, c) {
  const { r } = c;
  if (c.aPensar) return `<div class="cv-r" role="status"><p><b>A IA está a ler ${h(CONVERSA[pag].le)}.</b> ${c.pediu === 'pensar' ? 'Pensar a fundo pode demorar dois ou três minutos.' : 'Costuma demorar menos de um minuto.'}</p><progress aria-label="A pensar"></progress></div>`;
  if (c.erro) return `<div class="cv-r mal" role="alert"><p>${h(c.erro)}</p><div class="fila junta">${bt('Tentar outra vez', () => perguntarPagina(pag, c.texto))}${/chave|liga/i.test(c.erro) ? bt('Ligar a IA', () => ir({ pag: 'Definições', tab: 'IA' })) : ''}${c.motor ? bt('Usar o modelo sugerido', () => perguntarPagina(pag, c.texto, { motor: '', tipo: c.pediu })) : ''}</div></div>`;
  if (c.feito) {
    const vai = VAI_DEPOIS[pag] || [];
    return `<div class="cv-r bem" role="status"><p><b>Ficou escrito ${h(c.feito.onde)}.</b></p><p class="m">Com o nome de ${h(S.user.name || S.user.email)}, ${quandoHora(new Date().toISOString())}.</p><div class="fila junta">${vai.length ? `<span class="m">Ao mudar isto, reveja</span>${vai.map((x) => bt(x, () => ir({ pag: x }))).join('')}` : ''}${c.feito.anular ? bt('Anular', async () => { await c.feito.anular(); CV.de[cvChave(pag)] = { texto: c.texto }; await carregar(); avisar('Voltou ao que estava.'); }) : ''}${bt('Outra pergunta', () => { CV.de[cvChave(pag)] = {}; desenhar(); })}</div></div>`;
  }
  if (!r) return '';
  const quem = r.tipo === 'proposta';
  const explicar1 = async () => { c.explica = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'explicar', nome: c.texto, texto: [r.resposta, r.agora && `Agora: ${r.agora}`, r.depois && `Proposta: ${r.depois}`, r.porque].filter(Boolean).join('\n\n') } }); desenhar(); };
  return `<div class="cv-r">${r.entendi ? `<p class="m">Percebi assim: ${h(r.entendi)}</p>` : ''}${quem
    ? `<p><b>${h(r.nome)}</b></p><div class="cv-lados"><div><span class="m">Agora</span><p class="dito">${h(r.agora || 'Está vazio.')}</p></div><div class="novo"><span class="m">A IA propõe</span><p class="dito">${h(r.depois)}</p></div></div>`
    : r.tipo === 'caderno' ? mudancasIA(pag, c) : `${r.resposta ? `<p class="dito">${h(r.resposta)}</p>` : ''}${r.pontos ? pontosIA(pag, r) : ''}`}
${r.porque && quem ? `<p><b>Porquê.</b> ${h(r.porque)}</p>` : ''}${r.de ? `<p class="m"><b>De onde veio.</b> ${h(r.de)}</p>` : ''}${r.aprender ? `<p class="m"><b>Para a próxima.</b> ${h(r.aprender)}</p>` : ''}
${c.explica ? `<div class="caixa"><p><b>Para perceber melhor.</b> ${h(c.explica.ideia)}</p>${c.explica.exemplo ? `<p>${h(c.explica.exemplo)}</p>` : ''}${c.explica.cuidado ? `<p class="m"><b>Cuidado.</b> ${h(c.explica.cuidado)}</p>` : ''}${c.explica.pergunta ? `<p class="m"><b>Pergunte-se:</b> ${h(c.explica.pergunta)}</p>` : ''}</div>` : ''}
${quemRespondeu(r, () => perguntarPagina(pag, c.texto, { motor: 'opus', tipo: c.pediu }))}
${c.repete ? `<div class="alerta calma"><p>Já disse «${h(c.repete)}» mais do que uma vez. Falta alguma regra que a IA devia ler sempre?</p><div class="fila junta">${bt('Escrever uma regra do negócio', () => escreverRegra())}${S.user.role === 'super_admin' ? bt('Escrever uma regra da casa', daCasa) : ''}</div></div>` : ''}
<div class="fila">${quem ? bt('Está certo, escrever', () => aceitarPagina(pag), 'p') : r.tipo === 'pedido' ? bt('Fazer disto um pedido', () => pedirAlgo({ para: 'produto', texto: r.resposta || c.texto }), 'p') : ''}${c.explica || r.tipo === 'caderno' ? '' : bt('Explicar melhor', explicar1, 's')}${bt('Mudar o que escrevi', () => { CV.de[cvChave(pag)] = { texto: c.texto, tipo: c.tipo, motor: c.motor }; desenhar(); const el = document.querySelector('.conversa [data-enviar]'); el?.focus(); })}${quem ? '' : bt('Outra pergunta', () => { CV.de[cvChave(pag)] = {}; desenhar(); }, 's')}</div>
<details class="dentro1"><summary>Não está bem</summary><p class="m">Diga porquê, e a IA tenta de outra maneira.</p><div class="fila junta">${RAZOES.map((x) => bt(x, () => recusarPagina(pag, x))).join('')}</div></details></div>`;
}
/** O bloco, no fim de cada página. */
function blocoIA(pag) {
  const x = CONVERSA[pag];
  if (!x || !S.pid || ehCliente()) return '';
  const c = cv(pag);
  const id = `cv-${pag.toLowerCase().replace(/[^a-z]/g, '')}`;
  const enviar = () => perguntarPagina(pag, campoDe(id));
  const escrito = c.r || c.feito || c.aPensar ? '' : c.texto || '';
  lerQuemFaz();
  return `<section class="b conversa" aria-label="Trabalhar com a IA nesta página"><h3>Perguntar à IA</h3>${cartaoResposta(pag, c)}
<div class="escrever" data-crescer><textarea id="${id}" rows="1" data-enviar aria-label="Pergunte, ou diga o que quer mudar" placeholder="Pergunte, ou diga o que quer mudar">${h(escrito)}</textarea><button type="button" class="p redondo" aria-label="Enviar" ${faz(enviar)}>${icone('enviar')}</button><small class="m">${matchMedia('(pointer:coarse)').matches ? '' : `${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'} e Enter envia. Enter muda de linha.`}</small></div>${tiposIA(pag, escrito)}
<details id="${id}-ex"><summary>Exemplos, e o que a IA lê aqui</summary><div class="fila junta">${x.usos().map(([t, fn]) => bt(t, fn || (() => perguntarPagina(pag, t)))).join('')}</div><p class="m"><b>Lê</b> ${h(x.le)}. <b>${/^nada sozinha/.test(x.muda) ? 'Não muda' : 'Pode mudar'}</b> ${h(x.muda)}. Nada entra sem o seu sim.</p></details></section>`;
}
/**
 * Uma linha é uma pergunta: «Enter» envia. À segunda linha a caixa abre, com o texto todo à vista, e
 * passa a ser um sítio para escrever: «Enter» muda de linha, e envia-se no botão ou com Ctrl e Enter.
 * Fica aberta até se esvaziar, para não saltar enquanto se corrige.
 */
function crescer(el) {
  const casa = el.closest('[data-crescer]');
  if (!casa) return;
  const topo = window.scrollY;
  if (!el.value) { casa.classList.remove('grande'); el.style.height = ''; return; }
  el.style.height = '0px';
  // Uma linha tem 24 px de texto e 20 de margem.
  if (el.scrollHeight > 58) { casa.classList.add('grande'); el.style.height = '0px'; }
  el.style.height = `${el.scrollHeight}px`;
  if (window.scrollY !== topo) window.scrollTo(0, topo);
  // Quem escreve no fim continua a ver o fim, acima da barra do telemóvel.
  if (document.activeElement !== el || el.selectionEnd < el.value.length) return;
  const passa = casa.getBoundingClientRect().bottom - (window.innerHeight - (window.innerWidth <= 820 ? 100 : 16));
  if (passa > 0) window.scrollBy(0, passa);
}
const crescerTodos = () => document.querySelectorAll('[data-crescer] textarea').forEach(crescer);
document.addEventListener('input', (ev) => { if (ev.target.matches?.('[data-crescer] textarea')) crescer(ev.target); });
window.addEventListener('resize', crescerTodos);
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing || !ev.target.matches?.('textarea[data-enviar]')) return;
  const casa = ev.target.parentElement;
  if (casa.classList.contains('grande') && !ev.ctrlKey && !ev.metaKey) return;
  ev.preventDefault();
  casa.querySelector('button').click();
});
