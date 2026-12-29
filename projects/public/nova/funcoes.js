/**
 * Nova plataforma, o que cada página sabe fazer além de mostrar: escolher vários, comparar
 * versões, separar um texto, jornadas, dados, protótipos, fases, quadro, propostas, sinais.
 * O que vive no repositório está em ficheiros.js; as definições em definicoes.js.
 */
/* eslint-disable no-unused-vars, no-undef */
const rota = (...p) => p.map(encodeURIComponent).join('/');
const nomeDoc = (d) => d.title || d.originalName || d.fileName || 'Documento';
const textoDe = (r) => (typeof r === 'string' ? r : r.title || r.text || '');

// ---- peças comuns ----------------------------------------------------------------------
/** Escolher vários e mudá-los de uma vez. `itens`: { id, nome, desc, estado }. `accoesDe`: o que se faz à escolha. */
function escolherVarios(titulo, itens, accoesDe) {
  const sel = new Set();
  S.q = '';
  abrirEcra(titulo, () => {
    const l = itens().filter((x) => passa(x.nome, x.desc));
    return cartao(`<p>${sel.size ? conta(sel.size, 'escolhido', 'escolhidos') : 'Escolha na lista, e depois diga o que muda.'}</p><div class="fila">${accoesDe([...sel]).map((a) => bt(a.nome, () => { if (!sel.size) throw new Error('Escolha pelo menos um.'); return a.fn(); }, 's')).join('')}</div>${filtro('palavra')}
<div class="fila">${bt('Escolher os que se vêem', () => { l.slice(0, ALVO).forEach((x) => sel.add(x.id)); desenhar(); })}${bt('Limpar a escolha', () => { sel.clear(); desenhar(); })}</div>
<div class="w">${l.slice(0, ALVO).map((x) => `<div class="linha"><button type="button" class="r escolher" aria-pressed="${sel.has(x.id)}" ${faz(() => { if (!sel.delete(x.id)) sel.add(x.id); desenhar(); })}><span><b>${h(x.nome)}</b>${x.desc ? `<br><span class="m">${h(curto(x.desc))}</span>` : ''}</span><span class="fim">${sel.has(x.id) ? '<span class="e ok">Escolhido</span>' : estado(x.estado)}</span></button></div>`).join('')}</div>${l.length > ALVO ? `<p class="m">Mostro ${ALVO} de ${l.length}.</p>` : ''}`);
  });
}
/** Duas versões lado a lado, só com o que é diferente. `versoes`: { nome, partes: [[chave, nome, texto]] }. */
function compararVersoes(titulo, versoes) {
  if (versoes.length < 2) throw new Error('Ainda só há uma versão. Guarde outra para as comparar.');
  Object.assign(S, { cmpA: '1', cmpB: '0' });
  const qual = (m) => `<select data-m="${m}">${versoes.map((v, i) => `<option value="${i}" ${String(i) === S[m] ? 'selected' : ''}>${h(v.nome)}</option>`).join('')}</select>`;
  abrirEcra(titulo, () => {
    const [a, b] = [versoes[S.cmpA], versoes[S.cmpB]];
    const nomes = new Map([...a.partes, ...b.partes].map(([k, n]) => [k, n]));
    const de = (v, k) => v.partes.find((p) => p[0] === k)?.[2] || '';
    const dif = [...nomes].filter(([k]) => de(a, k) !== de(b, k));
    return cartao(`<div class="tabela"><table class="lado"><thead><tr><th scope="col">${qual('cmpA')}</th><th scope="col">${qual('cmpB')}</th></tr></thead><tbody>${dif.map(([k, n]) => `<tr><td><b>${h(n)}</b><br>${h(de(a, k)) || '<span class="m">Não existia.</span>'}</td><td><b>${h(n)}</b><br>${h(de(b, k)) || '<span class="m">Deixou de existir.</span>'}</td></tr>`).join('')}</tbody></table></div>${dif.length ? `<p class="m">${conta(dif.length, 'diferença', 'diferenças')}. O resto é igual.</p>` : '<p>São iguais.</p>'}`);
  });
}
const PARA_ONDE = { regra: 'Regra do negócio', requisito: 'Requisito', canvas: 'Canvas', decisao: 'Decisão', pergunta: 'Pergunta', tarefa: 'Tarefa', risco: 'Risco' };
/** A IA separa um texto; cada frase só entra quando a pessoa a juntar. */
async function separarTexto(corpo, titulo) {
  avisar('A IA está a ler o texto…');
  const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'texto', sub: S.sub, ...corpo } });
  const itens = r.itens.map((x, i) => ({ ...x, i, feito: '' }));
  const juntar = (x) => async () => {
    const pronto = (t) => { x.feito = t; respostaIA(r, true); desenhar(); };
    if (x.onde === 'regra') { await mudar('regra_guardar', { texto: x.titulo, de: titulo.slice(0, 80), sub: S.sub }, { calado: true }); return pronto('Juntada às regras'); }
    if (x.onde === 'requisito') { await criarRequisito({ title: x.titulo, type: 'functional', notes: `«${x.citacao}»` }); return pronto('Juntado, em rascunho'); }
    if (x.onde === 'pergunta') { await pedir(`${P()}/questions`, { method: 'POST', body: { question: x.titulo, context: `«${x.citacao}»`, status: 'open' } }, '', 'projecto'); return pronto('Juntado'); }
    if (x.onde === 'tarefa') { await criarTarefa({ titulo: x.titulo, texto: `${x.titulo}\n\nVem de: «${x.citacao}»` }); return pronto('Juntado'); }
    if (x.onde === 'risco') { await gravarProjecto({ risks: [...doProjecto('risks'), x.titulo] }); return pronto('Juntado'); }
    if (x.onde === 'decisao') return janela('Guardar para decidir', [{ id: 'titulo', nome: 'Que decisão?', valor: x.titulo, obrigatorio: true }, { id: 'sinal', nome: 'Quando tem de estar decidida?', obrigatorio: true, valor: 'Antes de começar a construir.' }], async (v) => { await mudar('adiar', { ...v, sub: S.sub }, { calado: true }); pronto('Juntado às adiadas'); });
    return janela('Em que bloco do canvas?', [{ id: 'bloco', nome: 'Bloco', tipo: 'escolha', opcoes: perguntas().map((q) => [q.id, `${q.nome}${respostas()[q.id]?.texto ? ' (já tem resposta)' : ''}`]) }, { id: 'texto', nome: 'O que fica escrito', tipo: 'texto', valor: x.titulo, obrigatorio: true, ajuda: 'Substitui o que lá está, num rascunho.' }], async (v) => { await mudar('canvas_responder', { sub: S.sub, bloco: v.bloco, texto: v.texto, prova: 'por_provar', quem: `«${x.citacao}»` }, { calado: true }); pronto('Juntado ao rascunho'); }, { botao: 'Juntar' });
  };
  abrirEcra(titulo, () => cartao(`<p>${h(r.summary || '')}</p><p class="m">${itens.length ? 'Nada entra sozinho. Junte só o que fizer sentido.' : 'A IA não encontrou nada que mude o projecto.'}</p>${naoServe(r, () => fecharEcra(), 'Não separou bem')}`)
    + itens.map((x) => cartao(`<p class="m">${h(PARA_ONDE[x.onde] || x.onde)}</p><h3>${h(x.titulo)}</h3><p>«${h(x.citacao)}»</p>${x.feito ? estado(`${x.feito}, feito`) : `<div class="fila">${bt('Juntar', juntar(x), 's')}${bt('Ignorar', () => { itens.splice(itens.indexOf(x), 1); desenhar(); })}</div>`}`)).join(''));
}
const importarTexto = (so = '') => () => janela('Importar de um texto', [{ id: 'texto', nome: 'Cole o texto', padrao: '', tipo: 'texto', linhas: 12, obrigatorio: true }], async (v) => { await separarTexto({ texto: v.texto, so }, 'O que o texto diz'); }, { botao: 'Separar', texto: 'A IA separa o texto em partes. Aceita-as uma a uma.' });
const gravarProjecto = (corpo, aviso = '') => pedir(P(), { method: 'PATCH', body: corpo }, aviso, 'projecto');

const UM_RASCUNHO = {
  jornadas: { titulo: 'Jornadas, em rascunho', nome: (x) => `${x.quem}: ${x.titulo}`, corpo: (x) => `${faixa(x)}${x.falha ? `<p class="m">${h(x.falha)}</p>` : ''}`, juntar: (x) => mudar('jornada_guardar', { ...x, sub: S.sub }, { calado: true }) },
  requisitos: { titulo: 'Requisitos, em rascunho', nome: (x) => x.titulo, corpo: (x) => `<p>${h([x.quando && `Quando ${x.quando}`, x.faz, x.medida].filter(Boolean).join(', '))}</p>${x.etiqueta ? `<p>${h([Ideias.ETIQUETAS.find((e) => e.id === x.etiqueta)?.nome, x.quem && `quem pode pedir para mudar: ${x.quem}`].filter(Boolean).join(', '))}.</p>` : ''}${x.teste ? `<p>Como se experimenta: ${h(x.teste)}</p>` : ''}`, juntar: async (x) => { const r = await criarRequisito({ title: x.titulo, type: x.etiqueta && ['regra', 'caso'].includes(x.etiqueta) === false ? 'non_functional' : 'functional', condition: x.quando, shall: x.faz, measure: x.medida, rationale: x.porque, verification: x.teste }); if (r && (x.etiqueta || x.quem)) await mudar('rotulo_guardar', { chave: r.id, etiqueta: x.etiqueta, quem: x.quem }, { calado: true }); } },
  regras: { titulo: 'Regras do negócio, em rascunho', nome: (x) => x.texto, corpo: (x) => `<p>${x.quem ? `Quem pode pedir para mudar: ${h(x.quem)}.` : 'Falta dizer quem pode pedir para mudar.'}</p>`, juntar: (x) => mudar('regra_guardar', { texto: x.texto, quem: x.quem, de: 'Proposta da IA', sub: S.sub }, { calado: true }) },
  dados: { titulo: 'O que guardar, em rascunho', nome: (x) => x.nome, corpo: (x) => `<p>${h(x.guarda)}${x.pessoal ? '. São dados de pessoas.' : ''}</p>`, juntar: (x) => { editarEntidade({ ...x, sub: S.sub }); return false; } },
  ciclo: { titulo: 'Metas para uma semana', nome: (x) => x.meta, corpo: () => '', juntar: (x) => { if (cicloAgora()) throw new Error('Já há um ciclo em curso. Feche-o primeiro.'); novoCiclo(x.meta); return false; } },
};
/** A IA escreve um rascunho a partir do que o projecto já diz. Cada um só entra se a pessoa o juntar. */
const rascunhoDe = (tipo) => async () => {
  const t = UM_RASCUNHO[tipo];
  avisar('A IA está a escrever um rascunho…');
  const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'rascunho', tipo, sub: S.sub } });
  const itens = r.itens.map((x) => ({ ...x, feito: false }));
  abrirEcra(t.titulo, () => cartao(`<p>${itens.length ? 'São palpites. Junte só o que reconhecer, e corrija depois.' : 'A IA não encontrou nada que o projecto já justifique. Responda primeiro ao canvas.'}</p>${itens.length ? naoServe(r, () => fecharEcra()) : ''}`)
    + itens.map((x) => cartao(`<h3>${h(t.nome(x))}</h3>${t.corpo(x)}<p class="m">Vem de: ${h(x.porque)}</p>${x.feito ? estado('Juntado, feito') : `<div class="fila">${bt('Juntar', async () => { respostaIA(r, true); if ((await t.juntar(x)) !== false) { x.feito = true; desenhar(); } }, 's')}${bt('Ignorar', () => { itens.splice(itens.indexOf(x), 1); desenhar(); })}</div>`}`)).join(''));
};

// ---- hoje ------------------------------------------------------------------------------
const AVISOS = { rever: 'Mudanças para rever', responder: 'Perguntas da IA', paradas: 'Tarefas paradas', decidir: 'Decisões por tomar', revisoes: 'Páginas a rever', problemas: 'Problemas abertos', canvas: 'Canvas por responder' };
const escolherAvisos = () => janela('O que quer ver em Hoje?', N().tiposAviso.map((t) => ({ id: t, nome: AVISOS[t] || t, tipo: 'escolha', valor: N().avisos.includes(t) ? '' : '1', opcoes: [['1', 'Mostrar'], ['', 'Não mostrar']] })), (v) => mudar('avisos_escolher', { escondidos: N().tiposAviso.filter((t) => !v[t]) }), { texto: 'Só muda a sua página. As outras pessoas continuam a ver tudo.' });
const separarSub = (s) => janela(`Passar ${s.nome} a projecto?`, [{ id: 'name', nome: 'Nome do projecto', valor: s.nome, obrigatorio: true }], async (v) => {
  const de = S.d.projecto;
  const r = await api('/projects', { method: 'POST', body: { name: v.name, projectType: de.projectType, clientName: de.clientName || '' } });
  const para = r.project?.id || r.id;
  try { await api(`${Q()}/nova/separar`, { method: 'POST', body: { sub: s.id, para } }); } catch (e) { await api(`/${rota(para)}/nova/estado`, { method: 'POST', body: { estado: 'lixo' } }).catch(() => null); throw e; }
  document.getElementById('janela').close();
  await lerProjectos();
  await ir({ pid: para });
  avisar('Agora é um projecto. Ligue o repositório em Definições.');
}, { botao: 'Passar a projecto', texto: 'Leva o canvas, o desenho, os requisitos e as tarefas deste subprojecto. O que o resto do projecto ainda usa fica escrito nas ligações.' });
const visita = () => abrirEcra('Para que serve cada página', () => Object.keys(PAGINAS).map((k) => cartao(`<h3>${k}</h3><p>${h(PAGINAS[k].porque)}</p>${bt(`Abrir ${k}`, () => ir({ pag: k }), 's')}`)).join(''));

const ACTOS = { project_created: 'Projecto criado', project_updated: 'Projecto alterado', workspace_file_saved: 'Ficheiro guardado', workspace_synced: 'Repositório lido', workspace_initialized: 'Pasta da documentação criada', repository_linked: 'Repositório ligado', repository_unlinked: 'Repositório desligado', repository_surveyed: 'Código lido', work_item_created: 'Tarefa criada', work_item_updated: 'Tarefa alterada', work_item_deleted: 'Tarefa retirada', work_item_update_posted: 'Nota numa tarefa', task_resolved: 'Documentação entregue', code_written: 'Código escrito', requirement_created: 'Requisito criado', requirement_updated: 'Requisito alterado', requirement_deleted: 'Requisito retirado', openspec_pushed: 'Requisitos escritos no repositório', openspec_pulled: 'Requisitos lidos do repositório', meeting_minutes_added: 'Ata guardada', clarification_question_created: 'Pergunta criada', clarification_question_updated: 'Pergunta alterada', clarification_question_deleted: 'Pergunta retirada', project_document_uploaded: 'Documento carregado', project_document_created: 'Documento criado', project_member_assigned: 'Pessoa adicionada', project_member_removed: 'Pessoa retirada', intake_answered: 'Limite respondido', ai_run: 'Pedido à IA', ai_run_failed: 'Um pedido à IA falhou', access_key_created: 'Chave criada', access_key_revoked: 'Chave revogada', audit_reverted: 'Mudança anulada', artefact_approved: 'Ficheiro aprovado', work_item_decision_proposed: 'A IA propôs uma decisão', adr_proposed: 'Decisão proposta', adr_accepted: 'Decisão aceite', adr_rejected: 'Decisão rejeitada', change_merged: 'Mudança juntada', gate_override: 'Avançou sem todas as decisões', phase_closed: 'Fase fechada',
  mockup_session_started: 'Ecrã desenhado', mockup_iterated: 'Versão nova de um ecrã', mockup_approved: 'Ecrã aprovado', mockup_discarded: 'Ecrã deitado fora', requirements_pushed: 'Requisitos escritos no repositório', requirements_batch_updated: 'Vários requisitos alterados', requirement_renumbered: 'Requisitos com números novos', work_item_split: 'Tarefa partida em duas ou mais', work_item_update_edited: 'Nota corrigida', proposal_bundle_generated: 'Proposta feita', proposal_bundle_deleted: 'Proposta retirada', project_document_updated: 'Documento alterado', repository_created: 'Repositório criado', roadmap_phase_updated: 'Fase alterada', user_created: 'Pessoa criada', user_updated: 'Dados de uma pessoa alterados', own_account_updated: 'Conta alterada', question_answered: 'Pergunta respondida', change_opened: 'Mudança pronta para rever', nova_adiada_acordar: 'Decisão adiada voltou', nova_adiada_ainda: 'Decisão continua adiada', nova_adiada_apagar: 'Decisão adiada retirada', nova_adiar_item: 'Item deixado para outro dia', nova_apagar_de_vez: 'Item apagado de vez', nova_aprovacao_pedir: 'Aprovação pedida', nova_aprovacao_responder: 'Aprovação respondida', nova_aprovacao_retirar: 'Pedido de aprovação retirado', nova_avisos_escolher: 'Avisos escolhidos', nova_avisos_vistos: 'Avisos vistos', nova_bloco_criar: 'Parte criada no desenho', nova_bloco_editar: 'Parte do desenho alterada', nova_bloco_apagar: 'Parte do desenho apagada', nova_blocos_importar: 'Partes trazidas para o desenho', nova_canvas_responder: 'Resposta escrita no canvas', nova_canvas_usar: 'Versão nova do canvas em uso', nova_canvas_repor: 'Versão antiga do canvas reposta', nova_canvas_descartar: 'Rascunho do canvas deitado fora', nova_canvas_propor: 'Proposta para o canvas', nova_ciclo_criar: 'Semana aberta', nova_ciclo_editar: 'Meta da semana alterada', nova_ciclo_fechar: 'Semana fechada', nova_critica_responder: 'Crítica ao desenho respondida', nova_criticas_guardar: 'Desenho criticado', nova_decisao_abrir: 'Decisão aberta', nova_decisao_fechar: 'Decisão tomada', nova_decisao_apagar: 'Decisão retirada', nova_decisao_melhorar: 'Opções de uma decisão alteradas', nova_desenho_guardar: 'Versão do desenho guardada', nova_desenho_repor: 'Versão antiga do desenho reposta', nova_ecra_ligar: 'Ecrã ligado a uma jornada', nova_ecra_comentar: 'Comentário num ecrã', nova_ecra_tratadas: 'Comentários de um ecrã tratados', nova_ecra_percebeu: 'Ecrã experimentado por uma pessoa', nova_vistoria_guardar: 'Mudança experimentada', nova_ideia_guardar: 'Ideia escrita', nova_jornada_guardar: 'Jornada guardada', nova_jornada_aprovar: 'Jornada aprovada', nova_jornada_apagar: 'Jornada apagada', nova_jornada_desenhar: 'Jornada desenhada', nova_ligacao_trocar: 'Ligação do desenho posta ou tirada', nova_ligacao_virar: 'Seta do desenho virada', nova_ligacao_editar: 'Ligação do desenho alterada', nova_pergunta_responder: 'Pergunta respondida', nova_pergunta_fechar: 'Pergunta fechada', nova_ponto_guardar: 'Ponto de partida escolhido', nova_problema_criar: 'Problema registado', nova_problema_fechar: 'Problema fechado', nova_problema_apagar: 'Problema apagado', nova_publicacao_registar: 'Versão publicada', nova_publicacao_editar: 'Notas de uma versão alteradas', nova_quadro_guardar: 'Quadro guardado', nova_regra_guardar: 'Regra guardada', nova_regra_apagar: 'Regra apagada', nova_revisao_fechar: 'Página revista', nova_sinal_registar: 'Endereço da aplicação aberto', nova_sinais_limites: 'Limites dos números alterados', nova_sub_criar: 'Subprojecto criado', nova_sub_editar: 'Subprojecto alterado', nova_sub_arquivar: 'Subprojecto arquivado', nova_sub_apagar: 'Subprojecto apagado', nova_tradutor_meter: 'Tradutor posto no desenho' };
const nomeActo = (a) => { const aviso = String(a.details?.aviso || ''); const t = String((/^guardad/i.test(aviso) && ACTOS[a.action]) || aviso || a.summary || ACTOS[a.action] || String(a.action || '').replace(/^nova_/, '')).replace(/_/g, ' '); return t.charAt(0).toUpperCase() + t.slice(1); };
/** O que aconteceu sem a pessoa: o que saiu, e o que outros fizeram. */
const avisos = () => {
  const visto = N().vistos || '';
  const desde = new Date(Date.now() - 21 * 86400000).toISOString();
  const l = [
    ...N().publicacoes.map((p) => ({ id: `av${p.id}`, em: p.em, nome: `Versão ${p.versao} em ${nomeAmb(p.ambiente)}`, desc: p.notas, accoes: [ac('Abrir', () => ir({ pag: 'Publicar', tab: 'Versões' }))] })),
    ...lista(S.d.historico?.activity).filter((a) => a.actorUserId !== S.user?.id).map((a, i) => ({ id: `ax${i}`, em: a.at || a.createdAt, nome: nomeActo(a), desc: a.actorName || '', accoes: [ac('Abrir', () => (a.details?.workItemId || a.details?.taskId ? ir({ pag: 'Trabalho', tarefa: a.details.workItemId || a.details.taskId }) : ir({ pag: 'Biblioteca', tab: 'Histórico' })))] })),
  ].filter((x) => String(x.em) > desde).sort((a, b) => String(b.em).localeCompare(String(a.em))).slice(0, ALVO);
  return falta('historico', 'os avisos') + comTexto('O que aconteceu sem precisar de si.', [l.some((x) => x.em > visto) ? ac('Marcar tudo como visto', () => mudar('avisos_vistos')) : null, ac('Escolher avisos', escolherAvisos)], linhas(l.map((x) => ({ ...x, desc: [x.desc, `${quando(x.em)}.`].filter(Boolean).join(' '), estado: x.em > visto ? 'Novo' : 'Visto' })), 'Nada de novo.'));
};

// ---- canvas ----------------------------------------------------------------------------
/** O que depende do canvas, e o que já está marcado para rever. */
const umAUm = () => abrirEcra('O que ficou para rever', () => cartao(linhas(revisoes().map((r) => ({ id: r.id, nome: `${r.pagina}: ${r.texto}`, desc: r.porque, sub: r.sub, estado: 'Para rever', accoes: [ac(`Abrir ${r.pagina}`, () => ir({ pag: r.pagina })), ac('Já revi, está certo', () => mudar('revisao_fechar', { id: r.id }))] })), 'Nada para rever.')));
const verAfecta = (pag) => { const c = cicloAgora(); abrirEcra('O que uma mudança afecta', () => cartao(`<p>Nada muda sozinho. Ao pôr uma versão nova em uso, estas páginas ficam marcadas para rever.</p><div class="w">${[pag === 'Canvas' && ['Requisitos', `${conta(requisitos().length, 'requisito', 'requisitos')} e ${conta(N().jornadas.filter((j) => aqui(j.sub)).length, 'jornada', 'jornadas')}`], pag !== 'Desenho' && ['Desenho', conta(N().blocos.length, 'bloco', 'blocos')], pag === 'Desenho' && ['Decisões', conta(lista(S.d.decisoes?.adrs).length, 'decisão', 'decisões')], ['Plano', c ? `Ciclo ${c.numero}: ${c.meta}` : 'Sem ciclo em curso'], ['Trabalho', `${conta(tarefas().filter((t) => !['completed', 'cancelled'].includes(t.status)).length, 'tarefa', 'tarefas')} por acabar`]].filter(Boolean).map(([p, t]) => linhaSimples(`<b>${p}</b>`, t, () => ir({ pag: p }))).join('')}</div>`)); };
const verCiclo = (c) => abrirEcra(`Ciclo ${c.numero}`, () => cartao(`<h2>${h(c.meta)}</h2><p>${c.cumprida ? 'A meta foi cumprida' : 'A meta não foi cumprida'}, ${h(quando(c.fechadoEm))}.</p><p><b>O que aprendeu.</b> ${h(c.licao)}</p>${c.custou ? `<p><b>Onde custou mais do que devia.</b> ${h(c.custou)}</p>` : ''}${c.cedo ? `<p><b>O que se decidiu cedo demais.</b> ${h(c.cedo)}</p>` : ''}${linhas(lista(S.d.tarefas).filter((t) => c.tarefas.includes(t.id)).map(linhaTarefa), 'Este ciclo não teve tarefas.')}`));
const aprofundar = (q) => async () => {
  avisar('A IA está a ler a sua resposta…');
  const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'aprofundar', pergunta: q.id, sub: S.sub } });
  abrirEcra(q.pergunta, () => cartao(`<p>A sua resposta: «${h(respostas()[q.id]?.texto)}»</p>${bt('Mudar a resposta', () => responder(q), 'p')}`) + lista(r.perguntas).map((p) => cartao(`<h3>${h(typeof p === 'string' ? p : p.pergunta || p.texto)}</h3>${p.porque ? `<p>Porque pergunta: ${h(p.porque)}</p>` : ''}${bt('Guardar em Perguntas', () => pedir(`${P()}/questions`, { method: 'POST', body: { question: typeof p === 'string' ? p : p.pergunta || p.texto, context: `Canvas, ${q.nome}`, status: 'open' } }, 'Guardada em Perguntas.', 'projecto'), 's')}`)).join(''));
};
/** O engenheiro pensa primeiro: a proposta só aparece quando é pedida, e entra como palpite. */
const propor = (q) => async () => {
  avisar('A IA está a escrever um rascunho…');
  const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'proposta', pergunta: q.id, sub: S.sub } });
  responder(q, { texto: r.rascunho, prova: 'por_provar', nota: `É um rascunho da IA. ${r.assumi ? `Ela assumiu: ${r.assumi}` : 'Corrija o que não for verdade.'}${r.confirmar ? ` Para confirmar, pergunte: ${r.confirmar}` : ''}`, proposta: { texto: r.rascunho, run: r.runId } });
};
const partesCanvas = (v) => perguntas().map((q) => [q.id, q.nome, v.respostas[q.id]?.texto || '']);
const compararCanvas = () => { const c = canvasDe(S.sub); compararVersoes('Comparar versões do canvas', [c.rascunho && { ...c.rascunho, r: ', rascunho' }, c.emUso && { ...c.emUso, r: ', em uso' }, ...lista(c.anteriores)].filter(Boolean).map((v) => ({ nome: `Versão ${v.v}${v.r || ''}`, partes: partesCanvas(v) }))); };
const canvasTexto = () => `# Canvas, ${S.d.projecto.name}${S.sub ? `, ${nomeSub(S.sub)}` : ''}\n\n${perguntas().map((q) => `## ${q.nome}\n\n${q.pergunta}\n\n${respostas()[q.id]?.texto || 'Por responder.'}${respostas()[q.id]?.texto ? `\n\n${PROVA[respostas()[q.id].prova]}${respostas()[q.id].quem ? `: ${respostas()[q.id].quem}` : ''}` : ''}`).join('\n\n')}\n`;
const canvasGrande = () => abrirEcra(`Canvas de ${S.sub ? nomeSub(S.sub) : S.d.projecto.name}`, () => `<div class="fila">${bt('Descarregar', () => guardarNoAparelho(`Canvas ${S.d.projecto.name}.md`, canvasTexto()), 's')}${bt('Imprimir ou guardar em PDF', () => window.print(), 's')}</div><div class="grande">${perguntas().map((q) => { const r = respostas()[q.id] || {}; return `<section class="b"><h3>${h(q.nome)}</h3><p>${h(r.texto || q.pergunta)}</p>${estado(r.texto ? PROVA[r.prova] : 'Falta responder')}</section>`; }).join('')}</div>`);
/** As perguntas em aberto e os palpites, por ordem, prontos a levar para uma conversa. */
const prepararConversa = () => {
  const abertas = doProjecto('clarificationQuestions').filter((q) => !q.answer && aqui(subDe(q.id)));
  const palpites = perguntas().filter((q) => respostas()[q.id]?.texto && respostas()[q.id].prova !== 'provado');
  const t = [`Conversa sobre ${S.sub ? nomeSub(S.sub) : S.d.projecto.name}`, '', 'Comece por ouvir', 'Conte-me a última vez que isto lhe aconteceu. O que fez? Quanto tempo ou dinheiro custou?', '', ...(palpites.length ? ['O que pensamos, e queremos confirmar sem dizer', ...palpites.map((q) => `${q.nome}: pergunte como é hoje, e compare com «${respostas()[q.id].texto}»`), ''] : []), ...(abertas.length ? ['O que falta saber', ...abertas.map((q) => q.question), ''] : []), 'No fim', 'Com quem mais devo falar?'].join('\n');
  abrirEcra('Guião da conversa', () => cartao(`<p>Pergunte pelo que já aconteceu, e não pelo que a pessoa faria. Escreva a frase exacta que ouvir.</p><div class="fila">${bt('Copiar', () => copiar(t), 'p')}${bt('Descarregar', () => guardarNoAparelho('Guião da conversa.txt', t), 's')}${bt('Escrever o que ouvi', novaAta, 's')}</div>`) + cartao(`<p style="white-space:pre-wrap">${h(t)}</p>`));
};
const reescrever = (q) => janela('Reescrever para o cliente', [{ id: 'question', nome: 'A pergunta, como a diria a quem não é técnico', tipo: 'texto', valor: q.question, obrigatorio: true }], (v) => pedir(`${P()}/questions/${rota(q.id)}`, { method: 'PATCH', body: v }, 'Guardada.', 'projecto'));

const lerIntencao = async () => { S.d.intencao = await api(`${Q()}/intake`); };
const responderIntencao = (q) => janela(q.question, [{ id: 'answer', nome: 'A sua resposta', tipo: 'texto', valor: respostaIntencao(q), ajuda: q.why }], async (v) => { await api(`${Q()}/intake`, { method: 'PATCH', body: { answers: [{ questionId: q.id, answer: v.answer }] } }); await lerIntencao(); desenhar(); });
const respostaIntencao = (q) => { const a = lista(S.d.intencao?.answers).find((x) => x.questionId === q.id)?.answer; return typeof a === 'string' ? a : a ? textoDe(a) : ''; };
const regrasProjecto = async () => { const v = (await api(`${Q()}/epics`)).vision; janela('Regras que valem sempre', [{ id: 'vision', nome: 'Para onde vai, numa frase', tipo: 'texto', valor: v.vision }, { id: 'constitution', nome: 'O que nunca pode acontecer', tipo: 'texto', linhas: 6, valor: v.constitution, ajuda: 'Uma regra por linha. Exemplo: o sistema nunca inventa preços.' }], (x) => pedir(`${Q()}/vision`, { method: 'PATCH', body: x }, 'Guardado.', 'projecto'), { texto: 'Vai com cada tarefa que a IA recebe.' }); };
const editarNaLista = (campo, i, nome) => janela(nome, [{ id: 't', nome: 'Numa frase', tipo: 'texto', linhas: 2, valor: i < 0 ? '' : textoDe(doProjecto(campo)[i]), obrigatorio: true }], (v) => { const l = [...doProjecto(campo)]; if (i < 0) l.push(v.t); else l[i] = typeof l[i] === 'string' ? v.t : { ...l[i], title: v.t }; return gravarProjecto({ [campo]: l }, 'Guardado.'); });
const limites = () => {
  const q = lista(S.d.intencao?.questions);
  return falta('intencao', 'os limites') + comTexto('O que conta como resultado, e o que não se pode ultrapassar.', [ac('Acrescentar um risco', () => editarNaLista('risks', -1, 'Que pode correr mal?')), ac('Acrescentar o que se assume', () => editarNaLista('assumptions', -1, 'O que está a assumir, sem prova?')), ac('Regras que valem sempre', regrasProjecto)], linhas([
    ...doProjecto('risks').map((r, i) => ({ id: `r${i}`, nome: textoDe(r), desc: 'Risco', estado: 'Aberto', accoes: [ac('Editar', () => editarNaLista('risks', i, 'Risco')), ac('Criar tarefa', async () => { const t = await criarTarefa({ titulo: `Reduzir o risco: ${curto(textoDe(r), 90)}` }); ir({ pag: 'Trabalho', tarefa: t.id }); }), ac('Apagar', () => mudar('apagar', typeof r === 'string' || !r.id ? { tipo: 'risco', indice: i } : { tipo: 'risco', id: r.id }))] })),
    ...doProjecto('assumptions').map((r, i) => ({ id: `s${i}`, nome: textoDe(r), desc: 'Assumido', estado: 'Por provar', accoes: [ac('Editar', () => editarNaLista('assumptions', i, 'O que se assume')), ac('Apagar', () => confirmar('Apagar o que se assume?', textoDe(r), () => gravarProjecto({ assumptions: doProjecto('assumptions').filter((_, k) => k !== i) }, 'Apagado.')))] })),
  ], 'Nenhum risco escrito.')) + lista(S.d.intencao?.groupOrder).map((g) => { const l = q.filter((x) => x.group === g); return l.length ? cartao(`<h3>${h(g)}</h3>${linhas(l.map((x) => ({ id: `in${x.id}`, nome: x.question, desc: respostaIntencao(x) || x.why, estado: respostaIntencao(x) ? 'Definido, feito' : x.required ? 'Falta responder' : '', accoes: [ac(respostaIntencao(x) ? 'Editar' : 'Responder', () => responderIntencao(x))] })))}`) : ''; }).join('');
};

// ---- requisitos ------------------------------------------------------------------------
async function criarRequisito(corpo) {
  const antes = new Set(doProjecto('requirements').map((x) => x.id));
  const x = await api(`${P()}/requirements`, { method: 'POST', body: corpo });
  const novo = lista(x?.project?.requirements).find((y) => !antes.has(y.id));
  esquecer('projecto');
  if (S.sub && novo) await mudar('etiquetar', { ids: [novo.id], sub: S.sub }, { calado: true }); else await carregar();
  return novo;
}
const R = (r) => `${P()}/requirements/${rota(r.id)}`;
const fasesPlano = () => [['Backlog', 'Ainda sem fase'], ...doProjecto('phases').map((f) => [f.name, f.name])];
const mudarVariosReq = (ids, changes, aviso) => pedir(`${P()}/requirements/batch`, { method: 'PATCH', body: { requirementIds: ids, changes } }, aviso, 'projecto');
const porNaFase = (ids) => janela('Em que fase?', [{ id: 'phase', nome: 'Fase', tipo: 'escolha', opcoes: fasesPlano() }], (v) => mudarVariosReq(ids, v, 'Guardado.'));
const mudarPrioridade = (ids, valor) => janela('Prioridade', [{ id: 'priority', nome: 'Prioridade', tipo: 'escolha', valor: valor || 'medium', opcoes: PRIORIDADE }], (v) => mudarVariosReq(ids, v, 'Guardado.'));
const daBase = () => requisitos().filter((r) => r.source !== 'openspec');
const mudarVarios = () => escolherVarios('Mudar vários requisitos', () => daBase().filter((r) => r.type !== 'test_case').map((r) => ({ id: r.id, nome: r.title, desc: textoRequisito(r), estado: APROVADO.has(r.status) ? 'Aprovado' : 'Rascunho' })), (ids) => [ac('Mudar a prioridade', () => mudarPrioridade(ids)), ac('Pôr numa fase', () => porNaFase(ids)), ...(N().subs.length ? [ac('Pôr num subprojecto', () => janela('A que subprojecto?', [{ id: 'sub', nome: 'Subprojecto', tipo: 'escolha', opcoes: [['', 'Ao projecto inteiro'], ...N().subs.map((s) => [s.id, s.nome])] }], (v) => mudar('etiquetar', { ids, sub: v.sub })))] : [])]);
const dentroDeOutro = (r) => janela(`Pôr «${curto(r.title, 60)}» dentro de outro`, [{ id: 'parentId', nome: 'Requisito de cima', tipo: 'escolha', valor: r.parentId || '', opcoes: [['', 'Nenhum: fica no topo'], ...daBase().filter((x) => x.id !== r.id && x.type !== 'test_case').map((x) => [x.id, curto(x.title, 80)])] }], (v) => pedir(`${R(r)}/hierarchy`, { method: 'PATCH', body: v.parentId ? { parentId: v.parentId } : { parentId: null, unlink: true } }, 'Guardado.', 'projecto'));
const renumerar = (r) => janela('Mudar o número', [{ id: 'number', nome: 'Número', tipo: 'number', valor: Number(String(r.id).match(/(\d+)$/)?.[1] || 1), obrigatorio: true }], (v) => pedir(`${R(r)}/renumber`, { method: 'POST', body: { number: Number(v.number) } }, 'Renumerado.', 'projecto'), { texto: `Hoje é ${r.id}. As ligações acompanham o número novo.` });
const testesDe = (r) => doProjecto('requirements').filter((x) => x.type === 'test_case' && (lista(x.relatedRequirementIds).includes(r.id) || x.linkedFunctionalRequirement === r.id));
const verTestes = (r) => abrirEcra(`Testes de «${curto(r.title, 80)}»`, () => comTexto(r.verification ? `Como se testa: ${r.verification}` : 'Cada teste diz o que se faz e o que se tem de ver.', [ac('Novo teste', () => janela('Novo teste', [{ id: 'title', nome: 'O que se faz', obrigatorio: true, ajuda: 'Exemplo: marcar duas vezes a mesma hora' }, { id: 'verification', nome: 'O que se tem de ver', tipo: 'texto', obrigatorio: true }], (v) => pedir(`${P()}/requirements`, { method: 'POST', body: { ...v, description: v.verification, type: 'test_case', relatedRequirementIds: [r.id], linkedFunctionalRequirement: r.id } }, 'Teste guardado.', 'projecto')))], linhas(testesDe(r).map((t) => ({ id: t.id, nome: t.title, desc: t.verification || t.description, estado: t.status === 'validated' ? 'Passa' : 'Por confirmar', accoes: [ac(t.status === 'validated' ? 'Já não passa' : 'Passou', () => pedir(`${P()}/requirements/${rota(t.id)}`, { method: 'PATCH', body: { status: t.status === 'validated' ? 'draft' : 'validated' } }, 'Guardado.', 'projecto')), lixoDe('requisito', t.id)] })), 'Ainda não há testes escritos.')));
const maisDoRequisito = (r) => [ac('Mudar prioridade', () => mudarPrioridade([r.id], r.priority)), ac('Pôr numa fase', () => porNaFase([r.id])), ac('Pôr dentro de outro', () => dentroDeOutro(r)), // Renumerar mexe em todos: não se faz quando os números vêm do repositório.
  /^[A-Z]+-\d+$/.test(r.id) && !doProjecto('requirements').some((x) => x.source === 'openspec') ? ac('Mudar o número', () => renumerar(r)) : null, ac('Ver testes', () => verTestes(r))];

const passosDe = (j) => lista(j?.passos).join('\n');
const jornadas = () => comTexto('Quem faz o quê, passo a passo.', [ac('Nova jornada', () => editarJornada(null)), ac('Pedir à IA uma proposta', rascunhoDe('jornadas'))], linhas(N().jornadas.filter((j) => aqui(j.sub)).map((j) => ({ id: j.id, nome: j.titulo, desc: `${j.quem}. ${conta(j.passos.length, 'passo', 'passos')}.`, sub: j.sub, estado: j.estado === 'aprovada' ? 'Aprovado' : 'Rascunho', corpo: () => `${faixa(j)}${j.falha ? `<p class="m">${h(j.falha)}</p>` : ''}`, accoes: [ac('Abrir no quadro', () => abrirJornada(j.id)), ac('Mudar o objectivo', () => editarJornada(j)), j.estado === 'aprovada' ? null : ac('Aprovar', () => mudar('jornada_aprovar', { id: j.id })), ac('Criar requisitos daqui', () => separarTexto({ texto: `${j.quem} quer ${j.titulo}.\n${passosDe(j)}`, so: 'requisito' }, 'Requisitos desta jornada')), ac('Apagar', () => mudar('jornada_apagar', { id: j.id }))] })), 'Escolha uma pessoa, e conte o que ela faz do princípio ao fim.'));

const conjuntos = () => N().conjuntos.filter((c) => c.sub === S.sub);
const partesReq = (c) => [...c.requisitos.map((r) => [r.id, r.title, [`${textoRequisito(r) || r.title}.`.replace(/\.\.$/, '.'), r.verification && `Testa-se: ${r.verification}`, APROVADO.has(r.status) ? 'Aprovado.' : 'Rascunho.'].filter(Boolean).join(' ')]), ...c.jornadas.map((j) => [j.id, `Jornada: ${j.titulo}`, passosDe(j)])];
const versoesReq = () => comTexto('Melhorar não pára o trabalho: o ciclo continua na versão em uso.', [ac('Guardar esta versão', () => janela('Guardar esta versão', [{ id: 'motivo', nome: 'Porque mudou?', obrigatorio: true }], (v) => mudar('requisitos_guardar', { sub: S.sub, ...v }))), ac('Comparar versões', () => compararVersoes('Comparar versões dos requisitos', [{ nome: 'Como está agora', partes: partesReq({ requisitos: requisitos(), jornadas: N().jornadas.filter((j) => !S.sub || j.sub === S.sub) }) }, ...conjuntos().map((c) => ({ nome: `Versão ${c.v}`, partes: partesReq(c) }))]))], linhas(conjuntos().map((c) => ({ id: `cj${c.v}`, nome: `Versão ${c.v}`, desc: `${c.motivo} ${conta(c.requisitos.length, 'requisito', 'requisitos')}. ${quando(c.em)}, por ${c.por}.`, accoes: [ac('Repor versão', () => confirmar(`Voltar à versão ${c.v}?`, 'Os textos voltam ao que eram. O que foi criado depois fica, e o que está no repositório não muda.', () => mudar('requisitos_repor', { sub: S.sub, v: c.v }).then(() => { esquecer('projecto'); return carregar(); }), 'Repor'))] })), 'Ainda não guardou nenhuma versão.'));

// ---- protótipo -------------------------------------------------------------------------
const M = (m, ...r) => `${Q()}/mockups/${rota(m.id, ...r)}`;
const veredicto = (it) => (typeof it?.verdict === 'string' ? it.verdict : it?.verdict?.verdict || it?.verdict?.value || '');
// «Desenhar um ecrã» está em ecras.js, com a jornada, a situação e o que cumpre.
async function abrirMockup(id) {
  let v = '';
  let ticket = null;
  const m = () => lista(S.d.mockups).find((x) => x.id === id);
  const mostrar = async (it) => { v = it; ticket = null; desenhar(); try { ticket = { it, t: (await api(M({ id }, it, 'ticket'), { method: 'POST', body: {} })).ticket }; } catch (e) { ticket = { it, erro: e.message }; } desenhar(); };
  await ler('mockups');
  if (!m()) { esquecer('mockups'); await ler('mockups'); }
  const its = lista(m()?.iterations);
  const url = () => `${API}${M({ id }, v, 'render')}?t=${encodeURIComponent(ticket.t)}`;
  abrirEcra(m()?.title || 'Ecrã', () => {
    const l = lista(m()?.iterations);
    const it = l.find((x) => x.id === v);
    const dizer = (verdict, aviso) => async () => { await pedir(M({ id }, 'verdict'), { method: 'POST', body: { iterationId: v, verdict } }, aviso, 'mockups'); };
    return cartao(`<div class="fila">${l.map((x, i) => `<button type="button" class="t" aria-pressed="${x.id === v}" ${faz(() => mostrar(x.id))}>Versão ${i + 1}${veredicto(x) === 'approved' ? ', aprovada' : ''}</button>`).join('')}</div>${it ? `<div class="fila">${bt('Aprovar', dizer('approved', 'Aprovado.'), 'p')}${bt('Pedir alteração', () => janela('O que tem de mudar?', [{ id: 'requestText', nome: 'Numa frase', tipo: 'texto', obrigatorio: true }], async (x) => { await pedir(M({ id }, 'iterate'), { method: 'POST', body: x }, 'Versão nova pronta.', 'mockups'); await mostrar(lista(m()?.iterations).slice(-1)[0].id); }, { botao: 'Pedir' }), 's')}${bt('Descartar esta versão', dizer('discarded', 'Descartada.'), 's')}${ticket?.t ? bt('Abrir em tamanho real', url(), 's', 'target="_blank" rel="noopener"') : ''}</div>` : ''}`)
      + (ticket?.erro ? cartao(`<p>${h(ticket.erro)}</p>`, 'laranja') : ticket?.t && ticket.it === v ? `<iframe class="desenhado" sandbox="allow-scripts" title="Ecrã" src="${h(url())}"></iframe>` : cartao('<p class="m">A abrir…</p>'));
  });
  if (its.length) await mostrar(its.slice(-1)[0].id);
}

// ---- desenho ---------------------------------------------------------------------------
/** O que está no quadro, como imagem. */
async function desenhoSVG() {
  if (!blocosAgora().length) throw new Error('Ainda não há nada desenhado neste nível.');
  await comQuadro();
  const pai = paiAgora();
  const lente = S.lente === 'volta' ? 'volta' : 'apps';
  return window.DiagramLayout.svg(window.DiagramLayout.scene(C4.paraQuadro(N(), { pai, lente, nome: contornoDe(pai) }), { level: C4.nivelDe({ pai, lente }), kinds: C4.TIPOS[C4.nivelDe({ pai, lente })] }));
}
const nomeNivel = () => (paiAgora() ? `Peças de ${bloco(paiAgora()).nome}` : `${S.lente === 'volta' ? 'À volta de' : 'Aplicações de'} ${S.d.projecto.name}`);
const exportarDesenho = () => janela('Exportar este desenho', [{ id: 'f', nome: 'Formato', tipo: 'escolha', opcoes: [['png', 'Imagem, para um documento ou uma mensagem'], ['svg', 'Imagem que se amplia sem perder qualidade'], ['md', 'Texto: blocos, frases e ligações']] }], async (v) => {
  if (v.f === 'md') return guardarNoAparelho(`${nomeNivel()}.md`, `# ${nomeNivel()}\n\n${blocosAgora().map((b) => `## ${b.nome}\n\n${b.frase || 'Sem frase.'}\n\nPrecisa de: ${N().ligacoes.filter((l) => l.de === b.id && bloco(l.para)).map((l) => `${bloco(l.para).nome} (${[l.frase, dizerRelacao(l)].filter(Boolean).join('; ')})`).join(', ') || 'nada'}.`).join('\n\n')}\n`);
  const svg = await desenhoSVG();
  if (v.f === 'svg') return guardarNoAparelho(`${nomeNivel()}.svg`, svg, 'image/svg+xml');
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.width * 2; c.height = img.height * 2;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return guardarNoAparelho(`${nomeNivel()}.png`, await new Promise((ok) => { c.toBlob(ok, 'image/png'); }));
}, { botao: 'Descarregar' });
const apresentar = async () => {
  const d = document.createElement('div');
  d.className = 'apresentar';
  d.innerHTML = `<h1>${h(nomeNivel())}</h1>${await desenhoSVG()}<button type="button" class="s">Fechar</button>`;
  const fim = () => { d.remove(); if (document.fullscreenElement) document.exitFullscreen(); };
  d.querySelector('button').onclick = fim;
  document.body.append(d);
  await d.requestFullscreen?.().catch(() => null);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) d.remove(); }, { once: !document.fullscreenElement });
  d.querySelector('button').focus();
  d.onkeydown = (ev) => { if (ev.key === 'Escape') fim(); };
};
const compararPessoas = () => { if (N().pessoas.length < 2) throw new Error('Crie primeiro dois tipos de pessoa.'); const op = N().pessoas.map((p) => [p.id, p.nome]); janela('Comparar dois tipos de pessoa', [{ id: 'a', nome: 'Um', tipo: 'escolha', opcoes: op }, { id: 'b', nome: 'Outro', tipo: 'escolha', opcoes: op, valor: op[1][0] }], (v) => {
  const [a, b] = [v.a, v.b].map((id) => N().pessoas.find((p) => p.id === id));
  const l = N().blocos.filter((x) => !x.pai && !DE_FORA.includes(x.tipo));
  abrirEcra(`${a.nome} e ${b.nome}`, () => cartao(`<div class="tabela"><table><thead><tr><th scope="col">Aplicação</th><th scope="col">${h(a.nome)}</th><th scope="col">${h(b.nome)}</th></tr></thead><tbody>${l.map((x) => { const [p, q] = [a.acessos[x.id] || '', b.acessos[x.id] || '']; return `<tr ${p === q ? '' : 'class="dif"'}><th scope="row">${h(x.nome)}</th><td>${h(p || 'não entra')}</td><td>${h(q || 'não entra')}</td></tr>`; }).join('')}</tbody></table></div><p class="m">As linhas marcadas são diferentes.</p>`));
}, { botao: 'Comparar' }); };
/** Um ponto de partida quando já há código: um bloco por pasta, sem ligações nem frases. */
const desenhoDoCodigo = async () => {
  const c = await lerCodigo();
  const pai = paiAgora();
  const base = pai ? bloco(pai).ficheiros : [];
  if (pai && !base.length) throw new Error('Diga primeiro em que pasta está este bloco.');
  const n = new Map();
  const raiz = (c.files.filter((f) => !f.test).map((f) => f.path));
  const fundo = (f) => { const b = base.find((x) => f.startsWith(`${x}/`)); const partes = f.slice(b ? b.length + 1 : 0).split('/'); return b ? (partes.length > 1 ? `${b}/${partes[0]}` : f) : partes.length > 2 ? partes.slice(0, 2).join('/') : partes[0]; };
  for (const f of raiz) if (!pai || base.some((x) => f.startsWith(`${x}/`))) { const p = fundo(f); n.set(p, (n.get(p) || 0) + 1); }
  const ja = new Set(N().blocos.flatMap((b) => (b.pai === pai ? b.ficheiros : [])));
  const l = [...n].filter(([p]) => !ja.has(p)).sort((a, b) => b[1] - a[1]).slice(0, 12);
  if (!l.length) throw new Error('Não encontrei pastas que ainda não estejam no desenho.');
  confirmar('Criar blocos a partir das pastas?', `Junta ${l.length} blocos ao que já desenhou: ${l.map(([p]) => p.split('/').pop()).join(', ')}. As frases e as ligações são consigo, e uma pasta nem sempre é um bloco.`, async () => {
    for (const [p] of l) await mudar('bloco_criar', { nome: p.split('/').pop().replace(/\.\w+$/, ''), pai, tipo: pai ? 'peca' : 'aplicacao', ficheiros: [p] }, { calado: true });
    await ir({ vista: 'guiado' });
  }, 'Juntar');
};
const partesDesenho = (d) => [...d.blocos.map((b) => [b.id, b.nome, `${b.nome}. ${b.frase || 'Sem frase.'}`]), ...d.ligacoes.map((l) => { const n = (id) => d.blocos.find((b) => b.id === id)?.nome || '?'; return [`${l.de}>${l.para}`, 'Ligação', `${n(l.de)} precisa de ${n(l.para)}`]; })];
const compararDesenhos = (pai) => () => { const b = N().blocos.filter((x) => x.pai === pai); const ids = new Set(b.map((x) => x.id)); compararVersoes('Comparar versões do desenho', [{ nome: 'Como está agora', partes: partesDesenho({ blocos: b, ligacoes: N().ligacoes.filter((l) => ids.has(l.de) && ids.has(l.para)) }) }, ...N().desenhos.filter((d) => d.pai === pai).map((d) => ({ nome: `Versão ${d.v}`, partes: partesDesenho(d) }))]); };
const editarLigacao = (l) => janela(`${bloco(l.de)?.nome} e ${bloco(l.para)?.nome}`, camposRelacao({ ...l, tipo: C4.tipoDe(l, bloco(l.de), bloco(l.para)) }), (v) => mudar('ligacao_editar', { de: l.de, para: l.para, ...v, linha: { escreve: 'emphasis', envia: 'dashed', avisa: 'dashed', autentica: 'security' }[v.tipo] || '' }));

const editarEntidade = (e) => janela(e ? e.nome : 'Nova entidade', [{ id: 'nome', nome: 'O que é', valor: e?.nome, obrigatorio: true, ajuda: 'Exemplo: Marcação' }, { id: 'guarda', nome: 'O que se guarda', tipo: 'texto', valor: e?.guarda, obrigatorio: true, ajuda: 'Exemplo: hora, contacto e consultor' }, { id: 'pessoal', nome: 'São dados de pessoas?', tipo: 'escolha', valor: e?.pessoal ? 'sim' : '', opcoes: [['', 'Não'], ['sim', 'Sim']] }, { id: 'prazo', nome: 'Por quanto tempo se guarda', valor: e?.prazo, ajuda: 'Obrigatório se forem dados de pessoas.' }, { id: 'quemVe', nome: 'Quem vê', valor: e?.quemVe }], (v) => mudar('entidade_guardar', { id: e?.id, sub: e ? e.sub : S.sub, ...v }));
const verDoCodigo = async () => { const c = await lerCodigo(); abrirEcra('O que o código já guarda', () => comTexto(`${conta(lista(c.tables).length, 'tabela', 'tabelas')} no código. Junte só as que alguém precisa de perceber.`, [], linhas(lista(c.tables).slice(0, 150).map((t) => ({ id: `tb${t.name}`, nome: t.name, desc: lista(t.columns).join(', '), estado: N().entidades.some((e) => e.nome === t.name) ? 'Já está nos dados, feito' : '', accoes: [ac('Juntar aos dados', () => editarEntidade({ nome: t.name, guarda: lista(t.columns).join(', '), sub: S.sub }))] })), 'Não encontrei tabelas.'))); };
const dados = () => comTexto('O que se guarda, por quanto tempo e quem vê.', [ac('Nova entidade', () => editarEntidade(null)), ac('Ver o que o código já guarda', verDoCodigo), ac('Pedir à IA uma proposta', rascunhoDe('dados'))], linhas(N().entidades.filter((e) => aqui(e.sub)).map((e) => ({ id: e.id, nome: e.nome, desc: `${e.guarda}.${e.pessoal ? ` Dados de pessoas, ${e.prazo}.` : ''}`, sub: e.sub, estado: e.estado === 'aprovada' ? 'Aprovado' : 'Rascunho', corpo: () => `<p class="m">${h(e.quemVe ? `Quem vê: ${e.quemVe}` : 'Falta dizer quem vê.')}</p>`, accoes: [ac('Editar', () => editarEntidade(e)), e.estado === 'aprovada' ? null : ac('Aprovar', () => mudar('entidade_guardar', { ...e, estado: 'aprovada' })), ac('Preparar mudança nos dados', async () => { const t = await criarTarefa({ titulo: `Mudar os dados: ${e.nome}`, texto: `O que deve guardar: ${e.guarda}${e.prazo ? `\nPrazo: ${e.prazo}` : ''}${e.quemVe ? `\nQuem vê: ${e.quemVe}` : ''}\n\nPronto quando: há um passo numerado que muda os dados que já existem, uma cópia de segurança antes, e um teste com dados antigos.`, sub: e.sub }); ir({ pag: 'Trabalho', tarefa: t.id }); }), ac('Apagar', () => mudar('entidade_apagar', { id: e.id }))] })), 'Comece pela coisa mais importante que o sistema tem de se lembrar.'));

// ---- decisões --------------------------------------------------------------------------
const novaVerificacao = () => { const a = lista(S.d.decisoes?.adrs).filter((x) => x.status !== 'rejected'); if (!a.length) throw new Error('Uma verificação pertence a uma decisão. Escreva primeiro a decisão.'); janela('Nova verificação', [{ id: 'file', nome: 'De que decisão?', tipo: 'escolha', opcoes: a.map((x) => [x.file, curto(x.title, 80)]) }, { id: 'tipo', nome: 'O que confirma?', tipo: 'escolha', opcoes: [['boundary', 'Uma pasta não pode usar outra'], ['exists', 'Um ficheiro tem de existir'], ['manual', 'Uma pessoa confirma']] }, { id: 'a', nome: 'Pasta, ficheiro ou frase', obrigatorio: true, ajuda: 'Exemplo: src/regras' }, { id: 'b', nome: 'A pasta que não pode usar', ajuda: 'Só na primeira opção. Exemplo: src/dados' }], async (v) => {
  if (v.tipo === 'boundary' && !v.b) throw new Error('Falta a segunda pasta.');
  const f = await lerFicheiro(v.file);
  const regra = `- Verificação: ${v.tipo === 'boundary' ? `boundary ${v.a} !-> ${v.b}` : `${v.tipo} ${v.tipo === 'manual' ? '— ' : ''}${v.a}`}`;
  await gravarFicheiro(v.file, /## Conformidade\n/.test(f.content) ? f.content.replace(/## Conformidade\n/, `## Conformidade\n${regra}\n`) : `${f.content.trimEnd()}\n\n## Conformidade\n${regra}\n`, f.sha);
  esquecer('deriva');
}); };

// ---- plano -----------------------------------------------------------------------------
const linhasTexto = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
const editarFase = (i) => { const l = doProjecto('phases'); const f = l[i] || {}; janela(f.name || 'Nova fase', [{ id: 'name', nome: 'Nome', valor: f.name, obrigatorio: true }, { id: 'objective', nome: 'O que se entrega no fim?', tipo: 'texto', linhas: 2, valor: f.objective, obrigatorio: true }, { id: 'durationWeeks', nome: 'Semanas', tipo: 'number', valor: f.durationWeeks || 3 }, { id: 'deliverables', nome: 'Entregas, uma por linha', tipo: 'texto', linhas: 3, valor: lista(f.deliverables).join('\n') }, { id: 'acceptanceCriteria', nome: 'Como se sabe que acabou, um por linha', tipo: 'texto', linhas: 3, valor: lista(f.acceptanceCriteria).join('\n') }], (v) => { const x = { ...f, ...v, durationWeeks: Math.max(1, Number(v.durationWeeks) || 1), deliverables: linhasTexto(v.deliverables), acceptanceCriteria: linhasTexto(v.acceptanceCriteria) }; const n = l.map((y, k) => (k === i ? x : y)); if (i === undefined) n.push({ ...x, id: `F${Date.now().toString(36)}` }); return gravarProjecto({ phases: n }, 'Guardada.'); }); };
const trocados = (l, i, d) => { const n = l.map((x) => x.file); [n[i], n[i + d]] = [n[i + d], n[i]]; return n; };
const fases = () => {
  const l = doProjecto('phases');
  const troca = (i, d) => () => { const n = [...l]; [n[i], n[i + d]] = [n[i + d], n[i]]; return gravarProjecto({ phases: n }, 'Ordem guardada.'); };
  const repo = lista(foto().phases);
  const req = (f) => doProjecto('requirements').filter((r) => r.phase === f.name).length;
  const daPlataforma = comTexto('Vários ciclos que dão uma entrega.', [ac('Nova fase', () => editarFase()), ac('Ver cronologia', () => ir({ tab: 'Cronologia' }))], linhas(l.map((f, i) => ({ id: f.id || `f${i}`, nome: f.name, desc: `${f.objective} ${conta(Number(f.durationWeeks) || 0, 'semana', 'semanas')}.${req(f) ? ` ${conta(req(f), 'requisito', 'requisitos')}.` : ''}`, accoes: [ac('Editar', () => editarFase(i)), i ? ac('Pôr antes', troca(i, -1)) : null, i < l.length - 1 ? ac('Pôr depois', troca(i, 1)) : null, ac('Pôr requisitos', () => escolherVarios(`Requisitos de «${f.name}»`, () => daBase().filter((r) => r.type !== 'test_case').map((r) => ({ id: r.id, nome: r.title, desc: r.phase === f.name ? 'Já está nesta fase' : textoRequisito(r) })), (ids) => [ac('Pôr nesta fase', async () => { await mudarVariosReq(ids, { phase: f.name }, 'Guardado.'); fecharEcra(); })])), ac('Apagar', () => confirmar(`Apagar «${f.name}»?`, 'Os requisitos ficam sem fase. Não vai para o lixo.', () => gravarProjecto({ phases: l.filter((_, k) => k !== i) }, 'Apagada.')))] })), 'Ainda não há fases.'));
  const doRepositorio = (S.d.projecto.repository?.name ? cartao(`<h3>As fases</h3><p>${repo.length ? 'Estão no repositório, e é por elas que a IA constrói. Mude-as aqui: fica escrito lá.' : 'Ainda não há fases no repositório.'}</p>${bt('Nova fase no repositório', () => novoFicheiro('phase', 'Nova fase no repositório', 'O que se entrega. Exemplo: avisos de contactos'), 's')}${linhas(repo.map((f, i) => ({ id: f.file, nome: `Fase ${f.number}: ${f.title}`, desc: f.objective, estado: { planned: 'Por começar', active: 'Em curso', in_progress: 'Em curso', done: 'Feita', closed: 'Concluída' }[f.status] || f.status, accoes: [ac('Abrir', () => abrirFicheiro(f.file, f.title)), ['done', 'closed'].includes(f.status) ? null : ac('Ver o que falta para fechar', () => fecharFase(f)), i ? ac('Pôr antes', () => ordemFases(trocados(repo, i, -1), 'Ordem guardada no repositório.')) : null, i < repo.length - 1 ? ac('Pôr depois', () => ordemFases(trocados(repo, i, 1), 'Ordem guardada no repositório.')) : null, repo.length > 1 ? ac('Apagar', () => confirmar(`Apagar «${f.title}» do repositório?`, 'As outras mudam de número. O texto fica no histórico do git.', () => ordemFases(repo.filter((x) => x !== f).map((x) => x.file), 'Apagada. O texto fica no histórico.'))) : null] })), 'Não há fases no repositório.')}`) : '');
  // Uma só lista manda. A outra, se existir, diz-se que está a mais e como se resolve.
  if (!repo.length) return falta('pasta', 'o repositório') + daPlataforma + (ligada() && l.length ? cartao(`<p class="m">A IA lê as fases do repositório. Estas só estão na plataforma.</p>${bt('Escrever a primeira no repositório', () => novoFicheiro('phase', 'Nova fase no repositório', 'O que se entrega. Exemplo: avisos de contactos'), 's')}`) : '');
  return doRepositorio + (l.length ? cartao(`<h3>${conta(l.length, 'fase só na plataforma', 'fases só na plataforma')}</h3><p>${h(l.map((f) => f.name).join(', '))}. A IA não as lê. Passe para cima o que ainda interessa, e tire-as.</p>${bt('Ficar só com as do repositório', divergencias().find((x) => x.id === 'fases')?.lados[0][1] || (() => null), 's')}`, 'laranja') + `<details class="dobra"><summary>Ver as da plataforma</summary>${daPlataforma}</details>` : '');
};
/** As fases do repositório têm a ordem no nome do ficheiro: mudar uma muda o nome das outras. */
const ordemFases = (l, aviso) => pedir(`${Q()}/nova/fases`, { method: 'POST', body: { ordem: l } }, aviso, 'tarefas').then(relerRepo);
const cronologia = () => {
  const l = lista(S.d.projecto?.roadmap?.phases);
  const datas = l.flatMap((f) => [f.startDate, f.endDate]).map((d) => Date.parse(d)).filter(Boolean);
  const [de, ate] = [Math.min(...datas), Math.max(...datas)];
  const pos = (d) => ((Date.parse(d) - de) / (ate - de || 1)) * 100;
  const dia = (d) => (d ? new Date(`${d}T12:00`).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', year: 'numeric' }) : 'sem data');
  return comTexto('As fases no tempo.', [ac(l.length ? 'Refazer a partir das fases' : 'Criar a partir das fases', () => pedir(`${P()}/roadmap/sync-from-phases`, { method: 'POST', body: {} }, 'Cronologia feita a partir das fases.', 'projecto'))], linhas(l.map((f) => ({ id: f.id, nome: f.name, desc: `${dia(f.startDate)} a ${dia(f.endDate)}`, corpo: () => (f.startDate && f.endDate ? `<div class="tempo"><i style="left:${pos(f.startDate)}%;width:${Math.max(2, pos(f.endDate) - pos(f.startDate))}%"></i></div>` : '<p class="m">Falta dizer as datas.</p>'), accoes: [ac('Mudar as datas', () => janela(f.name, [{ id: 'startDate', nome: 'Começa', tipo: 'date', valor: f.startDate, obrigatorio: true }, { id: 'endDate', nome: 'Acaba', tipo: 'date', valor: f.endDate, obrigatorio: true }], (v) => { if (v.endDate < v.startDate) throw new Error('Acaba antes de começar.'); return pedir(`${P()}/roadmap/phases/${rota(f.id)}`, { method: 'PATCH', body: v }, 'Guardado.', 'projecto'); }))] })), 'Ainda não há cronologia. Escreva primeiro as fases.'));
};
const lerTemas = async () => { esquecer('temas'); await ler('temas'); desenhar(); };
const ESTADO_TEMA = [['draft', 'Rascunho'], ['refining', 'A preparar'], ['active', 'Em curso'], ['done', 'Feito'], ['dropped', 'Abandonado']];
const editarTema = (e) => janela(e ? e.title : 'Novo tema', [{ id: 'title', nome: 'Nome', valor: e?.title, obrigatorio: true }, { id: 'summary', nome: 'Para que serve', tipo: 'texto', linhas: 2, valor: e?.summary }, ...(e ? [{ id: 'status', nome: 'Estado', tipo: 'escolha', valor: e.status, opcoes: ESTADO_TEMA }] : [])], async (v) => { await api(`${Q()}/epics${e ? `/${rota(e.id)}` : ''}`, { method: e ? 'PATCH' : 'POST', body: v }); await lerTemas(); });
const temas = () => falta('temas', 'os temas') + comTexto('Agrupam funções que servem o mesmo objectivo.', [ac('Novo tema', () => editarTema(null))], linhas(lista(S.d.temas?.epics).filter((e) => e.status !== 'dropped').map((e) => ({ id: e.id, nome: e.title, desc: e.summary || conta(lista(e.features).length, 'função', 'funções'), estado: Object.fromEntries(ESTADO_TEMA)[e.status], corpo: () => `<p class="m">${lista(e.features).map((f) => h(f.title)).join('. ') || 'Ainda sem funções.'}</p>`, accoes: [ac('Editar', () => editarTema(e)), ac('Juntar função', () => { const l = lista(S.d.temas?.unassignedFeatures); if (l.length) return janela('Que função?', [{ id: 'featureId', nome: 'Função', tipo: 'escolha', opcoes: l.map((f) => [f.id, f.title]) }], async (v) => { await api(`${Q()}/epics/${rota(e.id)}/features`, { method: 'POST', body: v }); await lerTemas(); }); return janela('Nova função', [{ id: 'titulo', nome: 'O que alguém passa a conseguir', obrigatorio: true }], async (v) => { const r = await api(`${P()}/work-items`, { method: 'POST', body: { title: v.titulo, descriptionMarkdown: v.titulo, complexity: 'high', deliveryStageId: 'implementation', status: 'planned', taskRole: 'coordination' } }); await api(`${Q()}/epics/${rota(e.id)}/features`, { method: 'POST', body: { featureId: r.workItem.id } }); esquecer('tarefas'); await lerTemas(); }); }), ac('Apagar', () => confirmar(`Apagar «${e.title}»?`, 'As funções ficam. O tema deixa de aparecer.', async () => { await api(`${Q()}/epics/${rota(e.id)}`, { method: 'PATCH', body: { status: 'dropped' } }); await lerTemas(); }))] })), 'Ainda não há temas.'));

// ---- trabalho --------------------------------------------------------------------------
const T = (t) => `${P()}/work-items/${rota(t.id)}`;
const PRIO_T = [['', 'Sem prioridade'], ['critical', 'Urgente'], ...PRIORIDADE];
const pessoasDoProjecto = async () => { const u = S.user.role === 'client' ? [] : await api('/users').then((r) => r.users).catch(() => []); return [['', 'Ninguém'], [S.user.id, `Eu, ${S.user.name}`], ...u.filter((x) => x.id !== S.user.id && x.isActive !== false).map((x) => [x.id, x.name])]; };
const mudarTarefas = async (ids, corpo) => { for (const id of ids) await api(`${P()}/work-items/${rota(id)}`, { method: 'PATCH', body: corpo }); esquecer('tarefas'); S.d.aberta = null; avisar('Guardado.'); await carregar(); };
const responsavel = (ids, valor = '') => async () => { const op = await pessoasDoProjecto(); janela('Quem fica com isto?', [{ id: 'assigneeUserId', nome: 'Responsável', tipo: 'escolha', valor, opcoes: op }], (v) => mudarTarefas(ids, v)); };
const prioridadeT = (ids, valor = '') => () => janela('Prioridade', [{ id: 'priority', nome: 'Prioridade', tipo: 'escolha', valor, opcoes: PRIO_T }], (v) => mudarTarefas(ids, v));
const mudarVariasT = () => escolherVarios('Mudar várias tarefas', () => tarefas().filter((t) => !['completed', 'cancelled'].includes(t.status)).map((t) => ({ id: t.id, nome: t.title, estado: estadoTarefa(t).label })), (ids) => [ac('Mudar responsável', responsavel(ids)), ac('Mudar prioridade', prioridadeT(ids)), ...(cicloAgora() ? [ac('Pôr neste ciclo', () => mudar('ciclo_editar', { id: cicloAgora().id, tarefas: [...new Set([...cicloAgora().tarefas, ...ids])] }))] : [])]);
const COLUNAS = [['Por fazer', ['planned', 'ready'], 'planned'], ['Em curso', ['in_progress'], 'in_progress'], ['À espera de si', ['waiting_review', 'waiting_input', 'blocked', 'failed'], ''], ['Feitas', ['completed'], 'completed']];
const quadro = () => abrirEcra('As tarefas em quadro', () => `<div class="colunas">${COLUNAS.map(([nome, est]) => { const l = tarefasDe(...est); return `<section><h3>${nome}, ${l.length}</h3>${l.slice(0, 30).map((t) => `<div class="b"><b>${h(t.title)}</b><span class="m">${h(estadoTarefa(t).label)}</span><div class="fila">${bt('Abrir', () => ir({ pag: 'Trabalho', tarefa: t.id }))}${t.change?.status === 'open' ? '' : COLUNAS.filter((c) => c[2] && !c[1].includes(t.status)).map((c) => bt(c[0], () => mudarTarefas([t.id], { status: c[2] }), 'k', `aria-label="Passar «${h(t.title)}» a ${c[0]}"`)).join('')}</div></div>`).join('')}${l.length > 30 ? `<p class="m">E mais ${l.length - 30}.</p>` : ''}</section>`; }).join('')}</div>`);
const comentar = (t, fim) => () => janela('Comentar', [{ id: 'bodyMarkdown', nome: 'O que quer deixar escrito?', tipo: 'texto', obrigatorio: true }], async (v) => { await api(`${T(t)}/updates`, { method: 'POST', body: v }); await fim(); });
const dividir = (t) => async () => {
  avisar('A IA está a dividir a tarefa…');
  const r = await api(`${Q()}/packs/split_task`, { method: 'POST', body: { taskId: t.id } });
  const l = lista(r.result?.tasks);
  if (l.length < 2) throw new Error(r.result?.summary || 'A tarefa já é pequena.');
  abrirEcra(`Dividir «${curto(t.title, 80)}»`, () => cartao(`<p>${h(r.result.summary || '')}</p>${linhas(l.map((x, i) => ({ id: `dv${i}`, nome: x.title, desc: x.goal, accoes: [ac('Editar', () => janela('Tarefa', [{ id: 'title', nome: 'O que quer?', valor: x.title, obrigatorio: true }, { id: 'goal', nome: 'Como se sabe que está pronto?', tipo: 'texto', valor: x.goal, obrigatorio: true }], (v) => { Object.assign(x, v); desenhar(); })), l.length > 2 ? ac('Retirar', () => { l.splice(i, 1); desenhar(); }) : null] })))}${bt(`Criar ${l.length} tarefas`, async () => { respostaIA(r, true); await pedir(`${T(t)}/split`, { method: 'POST', body: { tasks: l } }, 'Dividida.', 'tarefas'); await ir({ tab: 'Tarefas', tarefa: '' }); }, 'p')}`));
};
const instrucoesTarefa = (t) => async () => { const c = await api(`${W(t)}/context`); await copiar(`${c.instructions || ''}\n\n# ${t.title}\n\n${t.descriptionMarkdown || ''}\n\n${c.drawing ? `## O desenho\n\n${Object.values(c.drawing).filter((x) => typeof x === 'string').join('\n\n')}\n\n` : ''}${lista(c.code?.mayWriteIn).length ? `Pode escrever em: ${c.code.mayWriteIn.join(', ')}\n\n` : ''}${c.masterRule || ''}`, 'Instruções copiadas. Cole-as na sua IA.'); };
const dentroDeTarefa = (t) => () => janela('Pôr dentro de outra', [{ id: 'parentTaskId', nome: 'Tarefa de cima', tipo: 'escolha', valor: t.parentTaskId || '', opcoes: [['', 'Nenhuma'], ...lista(S.d.tarefas).filter((x) => x.id !== t.id && x.parentTaskId !== t.id && !['completed', 'cancelled'].includes(x.status)).map((x) => [x.id, curto(x.title, 80)])] }], (v) => mudarTarefas([t.id], v));
const maisDaTarefa = (t, fim) => `<details><summary>Mais opções</summary><div class="fila">${[t.status === 'completed' || t.forClaude || t.change?.status === 'open' ? null : ac('Apagar', async () => { await mudar('apagar', { tipo: 'tarefa', id: t.id }); await ir({ tarefa: '' }); }), noCiclo(t), ac('Comentar', comentar(t, fim)), ac('Mudar responsável', responsavel([t.id], t.assigneeUserId)), ac('Mudar prioridade', prioridadeT([t.id], t.priority)), datasTarefa(t, fim), t.change?.status === 'open' || t.status === 'completed' ? null : registarResultado(t, fim), ac('Dividir com a IA', dividir(t)), t.status === 'completed' || t.change?.status === 'open' ? null : ac('Pedir só a documentação', documentarTarefa(t, fim)), ac('Copiar instruções', instrucoesTarefa(t)), ac('Pôr dentro de outra', dentroDeTarefa(t)), S.d.projecto?.clientName ? ac(t.clientVisible ? 'Deixar de mostrar ao cliente' : 'Mostrar ao cliente', () => mudarTarefas([t.id], { clientVisible: !t.clientVisible })) : null].filter(Boolean).map((a) => bt(a.nome, a.fn, 's')).join('')}</div>${t.aiCostUsd ? `<p class="m">Custou ${Number(t.aiCostUsd).toFixed(2)} USD de IA até agora.</p>` : ''}</details>`;
/** Só as sessões no servidor dizem quanto custaram. As da nuvem gastam o plano de quem as abre. */
const custoPorTarefa = () => { const l = tarefas().map((t) => ({ t, c: Number(t.aiCostUsd) || lista(t.runs).reduce((s, r) => s + (Number(r.costUsd) || 0), 0) })).filter((x) => x.c > 0).sort((a, b) => b.c - a.c).slice(0, 10); return l.length ? cartao(`<h3>As tarefas que mais custaram</h3>${linhas(l.map(({ t, c }) => ({ id: `ct${t.id}`, nome: t.title, estado: `${c.toFixed(2)} USD`, accoes: [ac('Abrir', () => ir({ pag: 'Trabalho', tarefa: t.id }))] })))}`) : ''; };
const verFila = async () => { const l = lista((await api(`${Q()}/claude-queue`)).tasks); abrirEcra('A fila da IA', () => cartao(`<p>${l.length ? 'Por esta ordem.' : 'A fila está vazia.'}</p>${linhas(l.map((t) => ({ id: t.id, nome: t.title, desc: t.goal || '', estado: t.running ? 'Em curso' : 'Na fila', accoes: [ac('Abrir', () => ir({ pag: 'Trabalho', tarefa: t.id }))] })), 'Peça uma mudança e carregue em «Pedir à IA».')}`)); };

/** Um projecto que já tem código: lê-se, cria-se a pasta da documentação, e a IA rascunha um ficheiro de cada vez. */
const prepararRepo = async () => {
  if (!S.d.projecto?.repository?.name) throw new Error('Ligue primeiro um repositório.');
  if (!S.d.pasta) await ler('pasta');
  let rev = null; // o rascunho à espera de resposta
  let guardados = [];
  const passos = () => lista(S.d.pasta?.aiSteps);
  const levantar = () => pedir(`${Q()}/survey`, { method: 'POST', body: {} }, 'Código lido.', 'pasta', 'projecto');
  const criar = async () => { const r = await pedir(`${Q()}/workspace/initialize`, { method: 'POST', body: {} }, 'Pasta criada no repositório.', 'pasta', 'projecto'); return r; };
  const rascunhar = (x) => async () => { avisar('A IA está a ler o código. Pode demorar um minuto.'); rev = await api(`${Q()}/ai-steps/run`, { method: 'POST', body: { key: x.key } }); rev.nome = x.title; guardados = []; if (!lista(rev.result?.files).length) { rev = null; throw new Error('A IA não encontrou o que escrever nesta parte.'); } desenhar(); };
  const gravar = async () => { for (const f of rev.result.files.filter((y) => !guardados.includes(y.path))) { await api(`${Q()}/workspace/file`, { method: 'PUT', body: { path: f.path, content: f.content, previousSha: f.sha, aiStep: rev.key } }); guardados.push(f.path); } rev = null; esquecer('pasta', 'projecto', 'decisoes', 'tarefas'); await ler('pasta', 'projecto'); avisar('Guardado no repositório.'); desenhar(); };
  abrirEcra('Preparar a documentação', () => {
    if (rev) return cartao(`<h2>${h(rev.nome)}, em rascunho</h2><p>${h(rev.result.summary || '')}</p><p>Leia antes de guardar: a IA só leu o código, não sabe porque foi feito assim.</p><div class="fila">${bt('Guardar no repositório', gravar, 'p')}${bt('Deitar fora', () => { rev = null; desenhar(); }, 's')}</div>`, 'ouro') + rev.result.files.map((f) => cartao(`<h3>${h(f.path)}${f.exists ? '' : ', novo'}</h3>${deUnificado(f.diff)}`)).join('');
    const pronta = foto().initialized;
    return cartao(`<h3>1. Ler o código</h3><p>${passos().length ? 'Lido.' : 'Vê que partes o código tem. Não usa IA e não muda nada.'}</p>${bt(passos().length ? 'Ler outra vez' : 'Ler o código', levantar, 's')}`)
      + cartao(`<h3>2. Criar a pasta da documentação</h3><p>${pronta ? 'Já existe.' : 'Escreve a pasta yourlab/ no repositório, com o que a plataforma já sabe. Não mexe no código.'}</p>${pronta ? '' : bt('Criar a pasta', criar, 's')}`)
      + cartao(`<h3>3. Rascunhar a partir do código</h3>${pronta ? linhas(passos().map((x) => ({ id: `ps${x.key}`, nome: x.title, desc: x.target, accoes: [ac('Pedir um rascunho à IA', rascunhar(x)), x.target.endsWith('/') ? null : ac('Abrir o ficheiro', () => abrirFicheiro(x.target))] })), 'Leia primeiro o código.') : '<p class="m">Depois de criar a pasta.</p>'}`);
  });
};
/** A IA da plataforma escreve a documentação de uma tarefa. Fica num ramo à parte, à espera de quem reveja. */
const documentarTarefa = (t, fim) => async () => {
  avisar('A IA está a escrever. Pode demorar um minuto.');
  const r = await api(`${W(t)}/resolve`, { method: 'POST', body: {} });
  if (!lista(r.files).length) return avisar(r.refused || r.summary || 'A IA não encontrou documentação para escrever.', null, true);
  return abrirEcra('Documentação, em rascunho', () => cartao(`<p>${h(r.summary)}</p><p class="m">Entra como proposta: ainda a revê e junta na tarefa.</p>${bt('Entregar para rever', async () => { await api(`${W(t)}/resolve/apply`, { method: 'POST', body: { files: r.files.map(({ path, content }) => ({ path, content })), decisions: r.decisions } }); S.ecra = null; avisar('Entregue. Falta rever e juntar.'); await fim(); }, 'p')}`) + r.files.map((f) => cartao(`<h3>${h(f.path)}${f.exists ? '' : ', novo'}</h3>${deUnificado(f.diff)}`)).join(''));
};
/** O que cada ronda mudou em relação a outra: é a resposta ao que se pediu. */
const compararRondas = (t) => {
  const l = lista(t.change?.rounds);
  if (l.length < 2) throw new Error('Só há uma ronda guardada. A comparação aparece quando a IA entregar outra.');
  const nome = (r) => `Ronda ${r.round}${r.at ? `, ${quando(r.at)}` : ''}`;
  const mostrar = async (de, ate) => { const r = await api(`${W(t)}/change/rounds?de=${de}&ate=${ate}`); abrirEcra(`Da ronda ${de} para a ${ate}`, () => cartao(`${r.to.asked ? `<p><b>Pediu.</b> ${h(r.to.asked)}</p>` : ''}<p>${r.files.length ? `${conta(r.files.length, 'ficheiro mudou', 'ficheiros mudaram')} entre as duas.` : 'As duas são iguais.'}</p>${bt('Comparar outras', escolher, 's')}`) + r.files.map((f) => cartao(`<h3>${h(f.path)}, ${h(f.status)}</h3>${deUnificado(f.diff)}`)).join('')); };
  const escolher = () => janela('Comparar rondas', [{ id: 'de', nome: 'De', tipo: 'escolha', valor: l.at(-2).round, opcoes: l.map((r) => [r.round, nome(r)]) }, { id: 'ate', nome: 'Para', tipo: 'escolha', valor: l.at(-1).round, opcoes: l.map((r) => [r.round, nome(r)]) }], (v) => mostrar(v.de, v.ate), { botao: 'Comparar' });
  return mostrar(l.at(-2).round, l.at(-1).round);
};
/** Começar ou continuar a sessão do Claude. Se faltar decidir alguma coisa, pede o motivo para avançar assim mesmo. */
const mandarClaude = (t, caminho, corpo, aviso, fim) => async () => {
  const pedido = async (override) => { const r = await api(`${W(t)}${caminho}`, { method: 'POST', body: { ...corpo, ...(override ? { override } : {}) } }); avisar(aviso); await fim(r); };
  try { await pedido(); } catch (e) {
    if (e.dados?.needsSetup) return avisar(e.message, ['Ligar', () => ir({ pag: 'Definições', tab: 'IA' })], true);
    if (!e.dados?.needsOverride) throw e;
    return janela('Falta decidir antes do código', [{ id: 'motivo', nome: 'Porque avança assim mesmo?', tipo: 'texto', obrigatorio: true, ajuda: 'Fica escrito na tarefa, com o seu nome.' }], (v) => pedido(v.motivo), { botao: 'Avançar assim mesmo', texto: e.message });
  }
  return undefined;
};

// ---- publicar e observar ---------------------------------------------------------------
const pedirAprovacao = () => janela('Pedir aprovação ao cliente', [{ id: 'titulo', nome: 'O que aprova?', obrigatorio: true, ajuda: 'Exemplo: o ecrã de marcações' }, { id: 'texto', nome: 'Explique em palavras simples', tipo: 'texto', linhas: 6, obrigatorio: true }], (v) => mudar('aprovacao_pedir', v), { botao: 'Pedir', texto: 'O cliente vê o pedido quando entrar. A plataforma não envia email: avise-o como já costuma fazer.' });
const aprovacoes = () => {
  const c = S.d.projecto?.clientName;
  return comTexto(c ? `O que ${c} vê, e o que lhe falta aprovar.` : 'Este projecto é interno: não é preciso. Diga quem é o cliente em Definições se deixar de ser.', c ? [ac('Pedir aprovação', pedirAprovacao), ac('Ver como o cliente', () => { S.comoCliente = true; desenhar(); })] : [], c ? linhas(N().aprovacoes.map((a) => ({ id: a.id, nome: a.titulo, desc: a.resposta || a.texto, estado: { pedida: 'À espera do cliente', aprovada: 'Aprovado', recusada: 'Falta mudar' }[a.estado], corpo: () => `<p class="m">${h(a.texto)}${a.quem ? `<br>Respondeu ${h(a.quem)}, ${h(quando(a.respondidaEm))}.` : ''}</p>`, accoes: [a.estado === 'pedida' ? ac('Retirar o pedido', () => mudar('aprovacao_retirar', { id: a.id })) : null, a.estado === 'recusada' ? ac('Criar tarefa', async () => { const t = await criarTarefa({ titulo: `Mudar: ${a.titulo}`, texto: `O cliente disse: ${a.resposta}` }); ir({ pag: 'Trabalho', tarefa: t.id }); }) : null] })), 'Ainda não pediu nenhuma aprovação.') : '');
};
const responderCliente = (op, id, titulo, sim) => janela(titulo, [{ id: 'resposta', nome: sim ? 'Quer acrescentar alguma coisa?' : op === 'pergunta_responder' ? 'A sua resposta' : 'O que falta mudar?', tipo: 'texto', obrigatorio: !sim }], async (v) => { const r = await api(`${Q()}/nova/cliente`, { method: 'POST', body: { op, args: { id, sim, ...v } } }); S.d.nova = r.nova; avisar(r.aviso); desenhar(); }, { botao: sim ? 'Aprovar' : 'Enviar' });

const ACCAO = { publicar: 'Publicar', voltar: 'Voltar atrás', registos: 'Ver registos', repor: 'Repor os dados do teste' };
const nomeAmb = (a) => (a === 'teste' ? 'teste' : 'produção');
const ordemAberta = (a) => N().ordens.find((o) => (!a || o.ambiente === a) && ['pedida', 'a_correr'].includes(o.estado));
const ligadoServidor = (a) => { const v = Date.parse(S.d.servidor?.vistos?.[a] || ''); return v && Date.now() - v < 180000; };
let vigia = 0;
/** Enquanto há um pedido a correr, a página vai vendo como está. */
const vigiar = () => { clearTimeout(vigia); if (S.pag === 'Publicar' && S.pid && ordemAberta()) vigia = setTimeout(async () => { if (S.pag !== 'Publicar' || document.getElementById('janela').open) return vigiar(); const pid = S.pid; const [nova, servidor] = await Promise.all([FONTES.nova(), FONTES.servidor()]).catch(() => []); if (nova && pid === S.pid) { Object.assign(S.d, { nova, servidor }); desenhar(); } return vigiar(); }, 8000); };
const darOrdem = async (args, op = 'pedir') => { const r = await api(`${Q()}/nova/ordens`, { method: 'POST', body: { op, args } }); S.d.nova = r.nova; esquecer('historico'); avisar(r.aviso); desenhar(); vigiar(); };
const publicarEm = (ambiente) => { const t = N().publicacoes.find((p) => p.ambiente === 'teste'); janela(`Publicar em ${nomeAmb(ambiente)}`, [{ id: 'versao', nome: 'Versão', obrigatorio: true, valor: ambiente === 'producao' ? t?.versao : '', ajuda: 'O nome que lhe dá. Exemplo: 0.9' }, { id: 'notas', nome: 'O que mudou, para quem usa', tipo: 'texto', valor: ambiente === 'producao' ? t?.notas : '' }, ...(ambiente === 'producao' ? N().confirmacoes.map((c, i) => ({ id: `c${i}`, nome: c, tipo: 'escolha', opcoes: [['', 'Ainda não confirmei'], ['1', 'Confirmo']] })) : []), ...campoPorDecidir(ambiente), ...(ambiente === 'producao' ? [{ id: 'config', tipo: 'ideia' }] : [])], (v) => darOrdem({ accao: 'publicar', ambiente, versao: v.versao, notas: v.notas, porDecidir: v.porDecidir, confirmacoes: N().confirmacoes.filter((_, i) => v[`c${i}`]) }), { botao: 'Publicar', texto: `O servidor corre o comando que está escrito nele. ${ligadoServidor(ambiente) ? '' : 'Ainda não vi o servidor a perguntar por pedidos: veja «Ligar o servidor».'}` }); };
const voltarA = (p) => confirmar(`Voltar à versão ${p.versao} em ${nomeAmb(p.ambiente)}?`, 'Volta o código. Os dados ficam como estão: o que entrou entretanto não se perde.', () => darOrdem({ accao: 'voltar', ambiente: p.ambiente, publicacao: p.id }), 'Voltar a esta versão');
const comCommit = (a) => { const l = N().publicacoes.filter((p) => p.ambiente === a && p.commit); return l.filter((p, i) => i && p.commit !== l[0].commit && l.findIndex((x) => x.commit === p.commit) === i); };
const notasVersao = (p) => janela(`Notas da versão ${p.versao}`, [{ id: 'notas', nome: 'O que mudou, para quem usa', tipo: 'texto', valor: p.notas, obrigatorio: true }], (v) => mudar('publicacao_editar', { id: p.id, notas: v.notas }));
const linhaOrdem = (o) => ({ id: o.id, nome: `${ACCAO[o.accao]}${o.versao ? `, versão ${o.versao}` : ''}, em ${nomeAmb(o.ambiente)}`, desc: `${quando(o.em)}, por ${o.por}.`, estado: { pedida: 'À espera do servidor', a_correr: 'A correr', feita: 'Feito', falhou: 'Falhou', cancelada: 'Cancelado' }[o.estado], corpo: () => (o.saida ? `<pre>${h(o.saida)}</pre>` : '<p class="m">Sem texto do servidor.</p>'), accoes: [o.estado === 'pedida' || (o.estado === 'a_correr' && Date.now() - Date.parse(o.comecou) > 3600000) ? ac('Cancelar', () => darOrdem({ id: o.id }, 'cancelar')) : null, o.saida ? ac('Copiar o texto', () => copiar(o.saida)) : null] });
const ambientes = () => { vigiar(); return comTexto('Primeiro teste, depois produção.', [ac('Publicar em teste', () => publicarEm('teste')), ac('Publicar em produção', () => publicarEm('producao')), ac('Ligar o servidor', ligarPublicacao), ac('Só registar', () => janela('Registar uma versão que já saiu', [{ id: 'a', nome: 'Onde', tipo: 'escolha', opcoes: [['teste', 'Teste'], ['producao', 'Produção']] }], (v) => { setTimeout(() => registar(v.a), 0); }, { botao: 'Continuar', texto: 'Para quando publicou à mão. Uma versão registada assim não tem volta atrás pela plataforma.' }))], linhas(['teste', 'producao'].map((k) => { const p = N().publicacoes.find((x) => x.ambiente === k); const u = ligacao(N().alojamento?.[k]); const antes = comCommit(k)[0]; const o = ordemAberta(k); return { id: k, nome: k === 'teste' ? 'Teste' : 'Produção', desc: `${p ? `Versão ${p.versao}, ${quando(p.em)}.` : 'Nada publicado.'} ${ligadoServidor(k) ? 'O servidor está ligado.' : 'O servidor ainda não está ligado.'}`, estado: o ? (o.estado === 'pedida' ? 'À espera do servidor' : 'A correr') : '', accoes: [u && ac('Abrir a aplicação', u), ac('Ver registos', () => darOrdem({ accao: 'registos', ambiente: k })), antes && ac(`Voltar à versão ${antes.versao}`, () => voltarA(antes)), k === 'teste' ? ac('Repor os dados do teste', () => confirmar('Repor os dados do teste?', 'O que está no teste apaga-se, e voltam os dados inventados do início. A produção não muda.', () => darOrdem({ accao: 'repor', ambiente: 'teste' }), 'Repor')) : null, ac('Mudar o endereço', mudarAlojamento)] }; }))) + cartao(`<h3>Pedidos ao servidor</h3>${linhas(N().ordens.slice(0, 12).map(linhaOrdem), 'Ainda não fez nenhum pedido.')}`); };
function ligarPublicacao() {
  const base = `${window.location.origin}${API}${Q()}/nova`;
  const conf = `ENDERECO='${base}'\nCHAVE='cole aqui a chave'\nAMBIENTE='teste'          # ou producao: um ficheiro por ambiente\nPASTA='/caminho/do/repositorio'\n\n# Os comandos deste servidor. A plataforma só diz qual correr. $COMMIT é a versão a que se volta.\nPUBLICAR='bash scripts/deploy.sh'\nVOLTAR='bash scripts/deploy.sh voltar $COMMIT'\nREGISTOS='journalctl -u o-meu-servico -n 200 --no-pager'\nREPOR=''                  # só no teste\n`;
  const instalar = `mkdir -p ~/publicar && cd ~/publicar\ncurl -fsSO ${window.location.origin}/projects/static/nova/publicar.sh\nnano teste.conf        # cole o texto do passo 2\nchmod 600 teste.conf\n(crontab -l 2>/dev/null; echo "* * * * * bash $HOME/publicar/publicar.sh $HOME/publicar/teste.conf") | crontab -`;
  abrirEcra('Ligar o servidor à publicação', () => cartao('<h2>O servidor vem buscar o pedido</h2><p>A plataforma não entra no servidor e não guarda acessos a ele. De minuto a minuto, o servidor pergunta se há um pedido e corre o comando que está escrito nele. O que se escreve aqui nunca é executado lá.</p>')
    + cartao(`<h3>1. Criar uma chave</h3><p>Uma por servidor, para a poder revogar sozinha. Tem o acesso da sua conta na plataforma, menos publicar, aprovar e juntar: guarde-a só no servidor.</p>${bt('Criar a chave', () => ir({ pag: 'Definições', tab: 'A minha conta' }), 's')}`)
    + cartao(`<h3>2. Escrever os comandos deste servidor</h3><pre>${h(conf)}</pre>${bt('Copiar', () => copiar(conf), 's')}`)
    + cartao(`<h3>3. Pôr a perguntar de minuto a minuto</h3><pre>${h(instalar)}</pre>${bt('Copiar', () => copiar(instalar), 's')}<p class="m">Se o seu comando usa sudo, tem de correr sem pedir password: aqui não há ninguém para a escrever.</p>`)
    + cartao(`<h3>${ligadoServidor('teste') || ligadoServidor('producao') ? 'Já o vejo' : 'Ainda não o vejo'}</h3><p>Teste: ${ligadoServidor('teste') ? 'ligado' : 'por ligar'}. Produção: ${ligadoServidor('producao') ? 'ligada' : 'por ligar'}.</p>${bt('Ver outra vez', async () => { esquecer('servidor'); await ler('servidor'); desenhar(); }, 's')}`, ligadoServidor('teste') || ligadoServidor('producao') ? 'verde' : ''));
}

const pontos = (amb) => N().sinais.pontos.filter((p) => p.ambiente === amb);
const GRANDEZAS = [['demoraMs', 'Demora', (v) => (v < 1000 ? `${Math.round(v)} milésimos de segundo` : `${(v / 1000).toFixed(1).replace('.', ',')} segundos`), 'demoraMs'], ['pedidos', 'Uso', (v) => `${v} pedidos`, ''], ['erros', 'Erros', (v) => conta(v, 'erro', 'erros'), 'erros'], ['disco', 'Disco', (v) => `${v} % ocupado`, 'disco'], ['carga', 'Carga da máquina', (v) => String(v), '']];
const linhaTempo = (l, k) => { const v = l.map((p) => Number(p[k])).reverse(); const m = Math.max(...v, 1); return `<svg class="hist" viewBox="0 0 300 60" preserveAspectRatio="none" role="img" aria-label="Os últimos ${v.length} valores, o maior é ${m}"><polyline fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke" points="${v.map((y, i) => `${(i / Math.max(1, v.length - 1)) * 300},${58 - (y / m) * 54}`).join(' ')}"/></svg>`; };
const verAgora = (ambiente) => async () => { avisar('A abrir o endereço…'); const r = await api(`${Q()}/nova/sinais/ver`, { method: 'POST', body: { ambiente } }); S.d.nova = r.nova; const p = N().sinais.pontos[0]; avisar(p.erro ? p.erro : `Respondeu ${p.codigo} em ${GRANDEZAS[0][2](p.demoraMs)}.`, null, Boolean(p.erro)); desenhar(); };
const mudarLimites = () => { const l = N().sinais.limites; janela('Quando quer ser avisado?', [{ id: 'demoraMs', nome: 'Demora, em milésimos de segundo', tipo: 'number', valor: l.demoraMs }, { id: 'erros', nome: 'Erros de cada vez que o servidor envia', tipo: 'number', valor: l.erros }, { id: 'disco', nome: 'Disco ocupado, em percentagem', tipo: 'number', valor: l.disco }], (v) => mudar('sinais_limites', Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Number(x)])))); };
const comoEnviar = () => { const cmd = `curl -fsS -X POST ${window.location.origin}${API}${Q()}/nova/sinais \\\n  -H "Authorization: Bearer $CHAVE" -H "Content-Type: application/json" \\\n  -d "{\\"ambiente\\":\\"producao\\",\\"disco\\":$(df --output=pcent / | tail -1 | tr -dc 0-9),\\"carga\\":$(cut -d' ' -f1 /proc/loadavg)}"`; abrirEcra('Ligar o servidor', () => cartao(`<h2>O servidor diz como está</h2><p>1. Crie uma chave em Definições, A minha conta. Guarde-a no servidor, fora do código.</p><p>2. Corra este comando de dez em dez minutos. Só envia números: nenhum texto, nenhum dado de clientes.</p><pre>${h(cmd)}</pre><p class="m">Também aceita «pedidos» e «erros», se a sua aplicação os contar.</p><div class="fila">${bt('Copiar', () => copiar(cmd), 'p')}${bt('Criar a chave', () => ir({ pag: 'Definições', tab: 'A minha conta' }), 's')}</div>`)); };
/** Os últimos valores, com o que passou do limite em primeiro lugar. */
/** Os sinais da produção acima do que se escolheu. */
const sinaisMaus = () => GRANDEZAS.map(([k, nome, fmt, limite]) => { const p = pontos('producao').find((x) => x[k] !== undefined); return p && (p.erro || (limite && Number(p[k]) > N().sinais.limites[limite])) ? { nome, desc: `${p.erro || fmt(Number(p[k]))}. ${quando(p.em)}.` } : null; }).filter(Boolean);
const sinais = () => {
  const lim = N().sinais.limites;
  const de = (amb) => GRANDEZAS.map(([k, nome, fmt, limite]) => { const l = pontos(amb).filter((p) => p[k] !== undefined); if (!l.length) return null; const mau = limite && Number(l[0][k]) > lim[limite]; return { id: `sg${amb}${k}`, nome: `${nome}, ${amb === 'teste' ? 'teste' : 'produção'}`, desc: `${l[0].erro || fmt(Number(l[0][k]))}. ${quando(l[0].em)}.`, estado: l[0].erro ? 'Falhou' : mau ? 'A rever, acima do limite' : 'Normal', corpo: () => linhaTempo(l.slice(0, 60), k), accoes: [ac('Mudar limite', mudarLimites), l[0].erro || mau ? ac('Registar um problema', () => novoProblema(`${nome} em ${amb === 'teste' ? 'teste' : 'produção'}`, l[0].erro || fmt(Number(l[0][k])))) : null] }; }).filter(Boolean);
  return comTexto('Demora, uso, erros e folga da máquina.', [ac('Ver a produção agora', verAgora('producao')), ac('Ver o teste agora', verAgora('teste')), ac('Escolher limites', mudarLimites), ac('Ligar o servidor', comoEnviar)], linhas([...de('producao'), ...de('teste')], 'Ainda sem sinais. Escreva o endereço em Publicar, e carregue em «Ver a produção agora».'));
};

// ---- biblioteca ------------------------------------------------------------------------
const abrirDocumento = (d) => async () => { const r = await api(`${P()}/documents/${rota(d.id)}`); const x = r.document || r; const t = x.contentMarkdown || x.extractedText || ''; abrirEcra(nomeDoc(d), () => cartao(`<div class="fila">${bt('Descarregar', () => descarregarDoc(d), 's')}${bt('Separar com a IA', () => separarTexto({ documento: d.id }, `O que diz «${nomeDoc(d)}»`), 's')}</div>`) + cartao(t ? lerMarkdown(t) : '<p>Este ficheiro não se lê aqui. Descarregue-o para o abrir.</p>')); };
const descarregarDoc = (d) => descarregar(`${P()}/documents/${rota(d.id)}/download`, d.originalName || `${nomeDoc(d)}.md`);
const mudarNome = (caminho, t) => () => janela('Mudar o nome', [{ id: 'title', nome: 'Nome', valor: t, obrigatorio: true }], (v) => pedir(caminho, { method: 'PATCH', body: v }, 'Guardado.', 'projecto'));
/** As condições, e depois o documento. O cliente só recebe o que você lhe enviar. */
const gerarProposta = async () => {
  const { config: c } = await api(`${P()}/proposal-config`);
  const f = lista(c.phases);
  const s = c.summary || {};
  janela('Gerar proposta', [
    { id: 'businessContext', nome: 'O problema do cliente, nas palavras dele', tipo: 'texto', linhas: 3, valor: s.businessContext, obrigatorio: true }, { id: 'solutionOverview', nome: 'O que vai fazer por ele', tipo: 'texto', linhas: 3, valor: s.solutionOverview, obrigatorio: true }, { id: 'scopeInPlainLanguage', nome: 'O que está incluído', tipo: 'texto', linhas: 3, valor: s.scopeInPlainLanguage },
    { id: 'fases', nome: 'Fases: nome | semanas | valor', tipo: 'texto', linhas: 4, valor: f.map((x) => `${x.name} | ${x.durationWeeks} | ${x.amount}`).join('\n'), obrigatorio: true, ajuda: `Uma por linha. Valores em ${c.currency}, sem IVA.` },
    { id: 'initialPercent', nome: 'Quanto paga ao assinar, em percentagem', tipo: 'number', valor: c.initialPercent }, { id: 'finalPercent', nome: 'Quanto paga no fim, em percentagem', tipo: 'number', valor: c.finalPercent }, { id: 'validityDays', nome: 'Dias de validade', tipo: 'number', valor: c.validityDays }, { id: 'warrantyDays', nome: 'Dias de garantia', tipo: 'number', valor: c.warrantyDays },
    { id: 'exclusions', nome: 'O que não está incluído, um por linha', tipo: 'texto', valor: lista(c.exclusions).join('\n') }, { id: 'notes', nome: 'Condições, uma por linha', tipo: 'texto', valor: lista(c.notes).join('\n') },
  ], async (v) => {
    const phases = linhasTexto(v.fases).map((l, i) => { const [name, w, a] = l.split('|').map((x) => x.trim()); return { ...(f[i] || {}), order: i + 1, name, durationWeeks: Number(w) || 1, amount: Number(String(a || '').replace(/[^\d.,]/g, '').replace(',', '.')) || 0 }; });
    if (!phases.some((x) => x.amount > 0)) throw new Error('Falta o valor de pelo menos uma fase.');
    const n = Object.fromEntries(['initialPercent', 'finalPercent', 'validityDays', 'warrantyDays'].map((k) => [k, Number(v[k])]));
    await pedir(`${P()}/generate`, { method: 'POST', body: { mode: 'commercial', proposalConfig: { ...c, ...n, phases, summary: { ...s, businessContext: v.businessContext, solutionOverview: v.solutionOverview, scopeInPlainLanguage: v.scopeInPlainLanguage }, exclusions: linhasTexto(v.exclusions), notes: linhasTexto(v.notes) } } }, 'Proposta pronta. Leia-a antes de a enviar.', 'projecto');
  }, { botao: 'Gerar' });
};
const abrirGerado = (g) => async () => { const r = await fetch(`${API}${P()}/generated/${rota(g.id)}/html`, { headers: { Authorization: `Bearer ${S.token}` } }); if (!r.ok) throw new Error('Não consegui abrir este documento.'); const t = await r.text(); abrirEcra(g.label || 'Documento', () => cartao(`<div class="fila">${bt('Descarregar para imprimir', () => guardarNoAparelho(`${g.label || 'documento'}.html`, t, 'text/html'), 's')}${bt('Descarregar em texto', () => descarregar(`${P()}/generated/${rota(g.id)}/markdown?download=1`, `${g.label || 'documento'}.md`), 's')}</div>`) + `<iframe class="desenhado" sandbox="" title="Documento" srcdoc="${h(t)}"></iframe>`); };
const verDiferenca = (a) => `<p class="m">${Object.entries(a.changes || a.diff || a.details || {}).slice(0, 12).map(([k, v]) => `${h(k)}: ${h(curto(typeof v === 'object' ? JSON.stringify(v) : v, 200))}`).join('<br>')}</p>`;
