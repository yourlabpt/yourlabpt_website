/**
 * Nova plataforma, o que vive no repositório: abrir, mudar, comparar e aprovar um ficheiro
 * de yourlab/, e por cima disso as decisões, as fases, os diagramas, os requisitos escritos
 * em openspec/ e o código de cada peça.
 */
/* eslint-disable no-unused-vars, no-undef */

/** Uma coisa aberta por cima da página. `desenha` devolve o HTML; «Voltar» fecha. */
function abrirEcra(titulo, desenha) { S.ecra = { titulo, desenha }; window.scrollTo(0, 0); desenhar(); }
const fecharEcra = () => { S.ecra = null; desenhar(); };
/** Um endereço que se guarda como ficheiro no aparelho da pessoa. */
function guardarNoAparelho(nome, conteudo, tipo = 'text/markdown;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo }));
  a.download = nome.replace(/[^\p{L}\p{N} ._-]+/gu, '').trim() || 'ficheiro';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const copiar = async (texto, aviso = 'Copiado.') => { await navigator.clipboard.writeText(texto); avisar(aviso); };

/** As linhas que mudaram, com três de contexto. Grande demais para comparar: mostra o novo. */
function difLinhas(antes, depois) {
  const a = String(antes || '').split('\n');
  const b = String(depois || '').split('\n');
  if (a.length * b.length > 4e6) return b.map((l) => [' ', l]);
  const t = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const r = [];
  let i = 0; let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) { r.push([' ', a[i]]); i += 1; j += 1; } else if (j >= b.length || (i < a.length && t[i + 1][j] >= t[i][j + 1])) { r.push(['-', a[i]]); i += 1; } else { r.push(['+', b[j]]); j += 1; }
  }
  const perto = r.map((_, k) => r.slice(Math.max(0, k - 3), k + 4).some(([s]) => s !== ' '));
  return r.map((l, k) => (perto[k] ? l : null)).filter((l, k, todas) => l || (k && todas[k - 1])).map((l) => l || ['…', '']);
}
const verDif = (linhasDif) => `<pre>${linhasDif.map(([s, l]) => (s === '+' ? `<span class="mais">+ ${h(l)}</span>` : s === '-' ? `<span class="menos">- ${h(l)}</span>` : h(s === '…' ? '…' : `  ${l}`))).join('\n')}</pre>`;
const deUnificado = (t) => `<pre>${String(t || '').split('\n').map((l) => (l[0] === '+' ? `<span class="mais">${h(l)}</span>` : l[0] === '-' ? `<span class="menos">${h(l)}</span>` : h(l))).join('\n')}</pre>`;
/** Markdown simples, lido como texto: títulos, pontos, negrito. Nada do que lá está corre. */
function lerMarkdown(t) {
  const dentro = (s) => h(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
  return String(t || '').replace(/^---\n[\s\S]*?\n---\n/, '').split('\n').map((l) => {
    const m = l.match(/^(#{1,4})\s+(.*)/);
    if (m) return `<h3>${dentro(m[2])}</h3>`;
    return l.trim() ? `<p class="lido">${dentro(l.replace(/^\s*[-*]\s+/, ''))}</p>` : '';
  }).join('');
}

const doRepo = () => falta('pasta', 'o repositório') || (S.d.pasta && !S.d.pasta.workspace?.snapshot ? cartao(`<h3>O repositório ainda não foi lido</h3><p>${S.d.projecto?.repository?.name ? 'Leia-o para ver o que lá está.' : 'Ligue um repositório em Definições.'}</p>${S.d.projecto?.repository?.name ? bt('Ler o repositório', relerRepo, 's') : bt('Abrir Definições', () => ir({ pag: 'Definições' }), 's')}`) : '');
const foto = () => S.d.pasta?.workspace?.snapshot || {};
const relerRepo = () => pedir(`${Q()}/workspace/sync`, { method: 'POST', body: {} }, 'Repositório lido.', 'pasta', 'projecto', 'decisoes');
const lerFicheiro = (path) => api(`${Q()}/workspace/file?path=${encodeURIComponent(path)}`);
/** Grava um ficheiro inteiro. Com o sha de quando se abriu: se alguém o mudou, recusa. */
const gravarFicheiro = (path, content, sha = '') => pedir(`${Q()}/workspace/file`, { method: 'PUT', body: { path, content, previousSha: sha } }, 'Guardado no repositório.', 'pasta', 'projecto', 'decisoes', 'tarefas');

/** Um ficheiro aberto: lê-se, muda-se à mão ou por uma frase à IA, comparam-se versões, aprova-se. */
async function abrirFicheiro(path, titulo = '') {
  const e = { path, f: null, hist: null, dif: null, prop: null, erro: '', vista: '' };
  const diagrama = /diagrams\/[^/]+\.json$/.test(path);
  const ecraMockup = /mockup\/.+\.html$/.test(path);
  const reler = async () => {
    try { e.f = await lerFicheiro(path); } catch (x) { e.erro = x.message; }
    desenhar();
    e.hist = await api(`${Q()}/workspace/history?path=${encodeURIComponent(path)}`).catch(() => null);
    if (diagrama && e.f) e.vista = await api(`${Q()}/archify/render`, { method: 'POST', body: { path } }).then((r) => r.html).catch(() => '');
    desenhar();
  };
  const guardar = async (conteudo) => { await gravarFicheiro(path, conteudo, e.f.sha); e.prop = null; await reler(); };
  const editar = () => janela(`Editar ${titulo || path.split('/').pop()}`, [{ id: 'c', nome: 'Texto', tipo: 'texto', linhas: 18, valor: e.prop?.content || e.f.content, obrigatorio: true }], (v) => guardar(v.c.endsWith('\n') ? v.c : `${v.c}\n`), { texto: 'Fica guardado no repositório, com a versão anterior no histórico.' });
  const pedirIA = () => janela('Dizer a mudança à IA', [{ id: 'request', nome: 'O que mudar, numa frase', tipo: 'texto', obrigatorio: true }], async (v) => {
    const r = await api(`${Q()}/packs/edit_artefact`, { method: 'POST', body: { path, request: v.request } });
    if (!r.result?.file) throw new Error('A IA não devolveu um ficheiro válido. Diga de outra forma.');
    e.prop = { ...r.result.file, resumo: r.result.summary };
    desenhar();
  }, { botao: 'Pedir', texto: 'Mostra a mudança antes de guardar. Pode demorar um minuto.' });
  const aprovado = lista(e.hist?.approvals);
  abrirEcra(titulo || path.split('/').pop(), () => {
    if (e.erro) return cartao(`<h3>Não consegui abrir</h3><p>${h(e.erro)}</p>`, 'laranja');
    if (!e.f) return cartao('<p>A abrir…</p>');
    const v = lista(e.hist?.approvals).slice(-1)[0];
    return cartao(`<p class="m">${h(path)}${v ? `. Versão ${v.version} aprovada por ${h(v.by)}` : ''}</p><div class="fila">${bt('Editar', editar, 'p')}${bt('Dizer a mudança à IA', pedirIA, 's')}${/decisions\//.test(path) ? '' : bt('Aprovar', async () => { await pedir(`${Q()}/workspace/approve`, { method: 'POST', body: { path } }, 'Aprovado. A IA só o muda se você deixar.', 'pasta'); await reler(); }, 's')}${bt('Descarregar', () => guardarNoAparelho(path.split('/').pop(), e.f.content), 's')}</div>`)
      + (e.prop ? cartao(`<h3>A IA propõe: ${h(e.prop.resumo || '')}</h3>${lista(e.prop.findings).length ? `<p class="m">${e.prop.findings.map(h).join(' ')}</p>` : ''}${verDif(difLinhas(e.f.content, e.prop.content))}<div class="fila">${bt('Guardar esta versão', () => guardar(e.prop.content), 'p')}${bt('Mudar antes de guardar', editar, 's')}${bt('Descartar', () => { e.prop = null; desenhar(); }, 's')}</div>`, 'ouro') : '')
      + (diagrama ? cartao(e.vista ? `<iframe class="desenhado" sandbox="allow-scripts" title="${h(titulo)}" srcdoc="${h(e.vista)}"></iframe>` : '<p class="m">A desenhar…</p>') : ecraMockup ? cartao(`<iframe class="desenhado" sandbox="" title="${h(titulo)}" srcdoc="${h(e.f.content)}"></iframe>`) : cartao(lerMarkdown(e.f.content)))
      + (e.f.view?.findings?.length ? cartao(`<h3>A rever no texto</h3>${e.f.view.findings.map((x) => `<p class="m">Linha ${x.line}: ${h(x.message)}</p>`).join('')}`, 'laranja') : '')
      + cartao(`<h3>Versões</h3>${linhas(lista(e.hist?.revisions).slice(0, 20).map((r, i) => ({ id: r.sha, nome: r.message, desc: `${r.author}, ${quando(r.committedAt)}`, estado: i ? '' : 'Em uso', accoes: i ? [ac('Ver o que mudou', async () => { const x = await api(`${Q()}/workspace/version?path=${encodeURIComponent(path)}&sha=${encodeURIComponent(r.sha)}`); e.dif = { sha: r.sha, t: x.diffToCurrent, content: x.content }; desenhar(); }), ac('Repor versão', () => confirmar('Voltar a este texto?', 'O actual fica no histórico.', async () => { const x = await api(`${Q()}/workspace/version?path=${encodeURIComponent(path)}&sha=${encodeURIComponent(r.sha)}`); await guardar(x.content); }, 'Repor'))] : [] })), e.hist ? 'Só há a versão actual.' : 'A ler o histórico…')}${e.dif ? `<h3>Desde então mudou</h3>${deUnificado(e.dif.t)}` : ''}`);
  });
  await reler();
}
/** Um ficheiro novo, no formato certo, aberto para acabar de escrever. */
const novoFicheiro = (kind, titulo, ajuda, extra = []) => janela(titulo, [{ id: 'name', nome: 'Nome', obrigatorio: true, ajuda }, ...extra], async (v) => {
  const t = await api(`${Q()}/workspace/template?kind=${kind}&name=${encodeURIComponent(v.name)}&type=${encodeURIComponent(v.type || '')}`);
  let { content } = t;
  let sha = '';
  if (t.append) { const f = await lerFicheiro(t.path).catch(() => null); if (f?.content) { content = `${f.content.trimEnd()}\n\n${content}`; sha = f.sha; } }
  await gravarFicheiro(t.path, content, sha);
  await abrirFicheiro(t.path, v.name);
}, { botao: 'Criar' });

// ---- decisões --------------------------------------------------------------------------
const TIPO_DECISAO = [['estrutura', 'Como se divide'], ['características', 'Uma qualidade a garantir'], ['dependências', 'De que biblioteca ou serviço depende'], ['interfaces', 'Como as partes falam'], ['construção', 'Como se constrói e publica']];
/** Escreve o texto de uma secção, no sítio onde o modelo a deixou. */
const naSeccao = (doc, nome, texto) => (texto ? doc.replace(new RegExp(`(## ${nome}\\n)[\\s\\S]*?(?=\\n## |$)`), (_, t) => `${t}${texto}\n`) : doc);
/** Uma decisão escrita, com motivo. `antes`: a que esta substitui. */
function novaDecisao({ titulo = '', contexto = '', decisao = '', custa = '', verificar = '' } = {}, antes = null) {
  if (!S.d.projecto?.repository?.name) throw new Error('As decisões ficam no repositório. Ligue um em Definições.');
  janela(antes ? `Substituir: ${curto(antes.title, 70)}` : 'Escrever uma decisão', [
    { id: 'titulo', nome: 'O que se decide, numa frase', valor: titulo, obrigatorio: true, ajuda: 'Exemplo: Guardar em SQLite' },
    { id: 'kind', nome: 'É sobre quê?', tipo: 'escolha', opcoes: TIPO_DECISAO },
    { id: 'contexto', nome: antes ? 'O que mudou desde a anterior?' : 'O que obriga a decidir, e que outras opções há?', tipo: 'texto', valor: contexto, obrigatorio: true },
    { id: 'decisao', nome: 'O que decidiu, e porquê?', tipo: 'texto', valor: decisao, obrigatorio: true },
    { id: 'custa', nome: 'O que ganha, e o que fica mais difícil?', tipo: 'texto', valor: custa, obrigatorio: true },
    { id: 'verificar', nome: 'Como se confirma que o código a respeita?', valor: verificar, ajuda: 'Uma pessoa a rever, ou uma regra: boundary src/regras !-> src/dados' },
  ], async (v) => {
    const t = await api(`${Q()}/workspace/template?kind=decision&name=${encodeURIComponent(v.titulo)}`);
    let c = t.content.replace(/^(status: .*)$/m, `$1\nkind: ${v.kind}${antes ? `\nsupersedes: ${String(antes.number).padStart(4, '0')}` : ''}`);
    c = naSeccao(naSeccao(naSeccao(c, 'Contexto', v.contexto), 'Decisão', v.decisao), 'Consequências', v.custa);
    if (v.verificar) c = naSeccao(c, 'Conformidade', `- Verificação: ${/^(boundary|exists|manual)\b/.test(v.verificar) ? v.verificar : `manual — ${v.verificar}`}`);
    await gravarFicheiro(t.path, c);
    S.ecra = null;
    await ir({ pag: 'Decisões', vista: 'guiado' });
    avisar('Escrita. Falta aceitá-la.');
  }, { botao: 'Guardar como proposta', texto: 'Fica proposta. Só vale depois de a aceitar.' });
}
/** A IA prepara as opções; a pessoa escolhe e escreve o motivo. */
const prepararOpcoes = (pergunta = '') => janela('O que tem de decidir?', [{ id: 'pergunta', nome: 'Escreva-o como pergunta', valor: pergunta, obrigatorio: true, ajuda: 'Exemplo: Como evitar duas marcações à mesma hora?' }], async (v) => {
  const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'opcoes', pergunta: v.pergunta } });
  if (!r.opcoes.length) throw new Error('A IA não encontrou opções claras. Escreva a pergunta com mais contexto.');
  abrirEcra(v.pergunta, () => cartao(`<p>Escolha uma. A decisão e o motivo são seus.</p>${r.inclina ? `<p class="m">Pelo que o projecto diz hoje: ${h(r.inclina)}</p>` : ''}`)
    + r.opcoes.map((o) => cartao(`<h3>${h(o.nome)}</h3><p><b>Ganha.</b> ${h(o.ganha)}</p><p><b>Custa.</b> ${h(o.custa)}</p>${o.quando ? `<p><b>Serve quando.</b> ${h(o.quando)}</p>` : ''}${bt('Escolher esta', () => novaDecisao({ titulo: o.nome, contexto: `${v.pergunta} Opções vistas: ${r.opcoes.map((x) => x.nome).join('; ')}.`, custa: `${o.ganha} ${o.custa}` }), 's')}`)).join('')
    + cartao(`${r.confirmar.length ? `<h3>Confirme na fonte antes de decidir</h3><p class="m">A IA não consultou a internet. Pode estar desactualizada em: ${r.confirmar.map(h).join('; ')}.</p>` : ''}<div class="fila">${bt('Adiar com um sinal', () => janela('Adiar com um sinal', [{ id: 'titulo', nome: 'Que decisão?', valor: v.pergunta, obrigatorio: true }, { id: 'sinal', nome: 'O que tem de acontecer para voltar a isto?', valor: r.sinal, obrigatorio: true }], async (x) => { await mudar('adiar', { ...x, sub: S.sub }); await ir({ pag: 'Decisões', tab: 'Adiadas' }); }, { botao: 'Adiar' }), 's')}${bt('Escrever outra opção', () => novaDecisao({ contexto: v.pergunta }), 's')}</div>`));
}, { botao: 'Preparar opções', texto: 'A IA mostra duas ou três opções e o que cada uma custa. Não decide por si.' });
/** O mesmo, com o que a internet diz hoje: cada opção traz as páginas de onde veio. */
const pesquisarOpcoes = (pergunta = '') => janela('Procurar opções actuais', [{ id: 'pergunta', nome: 'O que quer saber?', valor: pergunta, obrigatorio: true, ajuda: 'Exemplo: quanto custa um servidor pequeno na Europa' }], async (v) => {
  const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'pesquisar', pergunta: v.pergunta } });
  const de = (l) => l.map((n) => r.fontes.find((f) => f.n === n)).filter(Boolean);
  const pagina = (f) => `<a href="${h(f.url)}" target="_blank" rel="noopener noreferrer">${h(f.titulo)}</a>${f.data ? `<span class="m">, ${h(quando(f.data) || f.data)}</span>` : ''}`;
  abrirEcra(v.pergunta, () => cartao(`<p>${r.opcoes.length ? 'Abra as páginas antes de decidir. A decisão e o motivo são seus.' : 'As páginas encontradas não chegam para propor opções. Leia-as, ou escreva a pergunta de outra forma.'}</p>${r.atencao ? `<p class="m">Atenção: ${h(r.atencao)}</p>` : ''}`)
    + r.opcoes.map((o) => cartao(`<h3>${h(o.nome)}</h3><p><b>Ganha.</b> ${h(o.ganha)}</p><p><b>Custa.</b> ${h(o.custa)}</p>${o.quando ? `<p><b>Serve quando.</b> ${h(o.quando)}</p>` : ''}<p><b>De onde vem.</b> ${de(o.fontes).map(pagina).join('. ')}</p>${bt('Escolher esta', () => novaDecisao({ titulo: o.nome, contexto: `${v.pergunta} Opções vistas: ${r.opcoes.map((x) => x.nome).join('; ')}. Lido hoje em: ${de(o.fontes).map((f) => f.url).join(' ')}`, custa: `${o.ganha} ${o.custa}` }), 's')}`)).join('')
    + cartao(`<h3>Tudo o que se encontrou</h3>${r.fontes.map((f) => `<p>${pagina(f)}</p>`).join('')}`));
}, { botao: 'Procurar', texto: 'A pergunta sai para um serviço de pesquisa. Não escreva nomes de clientes nem segredos.' });
/** Uma decisão ou um pedaço de código, por outras palavras. A pergunta no fim é para quem lê. */
async function explicar(nome, texto) {
  avisar('A IA está a ler…');
  const r = await api(`${Q()}/nova/ia`, { method: 'POST', body: { pedido: 'explicar', nome, texto } });
  const antes = S.ecra;
  abrirEcra(nome, () => cartao(`<p>${h(r.ideia)}</p>${r.exemplo ? `<p><b>Por exemplo.</b> ${h(r.exemplo)}</p>` : ''}${r.cuidado ? `<p><b>Cuidado.</b> ${h(r.cuidado)}</p>` : ''}`) + (r.pergunta ? cartao(`<h3>Percebeu? Responda para si</h3><p>${h(r.pergunta)}</p>`, 'ouro') : '') + (antes ? bt('Voltar ao código', () => { S.ecra = antes; desenhar(); }, 's') : ''));
}
const exportarDecisoes = () => guardarNoAparelho(`Decisões ${S.d.projecto.name}.md`, `# Decisões, ${S.d.projecto.name}\n\n${lista(S.d.decisoes?.adrs).map((a) => `## ${a.number}. ${a.title}\n\nEstado: ${a.status}\n\n${a.context || ''}\n\n${a.decision || ''}\n\n${a.consequences || ''}`).join('\n\n')}\n`);

// ---- fases do repositório --------------------------------------------------------------
/** O que falta para fechar, e fechar com lição e medida. */
async function fecharFase(f) {
  const c = await api(`${Q()}/workspace/phases/close?path=${encodeURIComponent(f.file)}`);
  const confirma = [...c.criteria, ...c.manual];
  abrirEcra(`Fechar: ${f.title}`, () => (c.blockers.length
    ? cartao(`<h2>${conta(c.blockers.length, 'coisa ainda falta', 'coisas ainda faltam')}</h2>${linhas(c.blockers.map((b, i) => ({ id: `bl${i}`, nome: b.what, desc: b.why, estado: 'Falta', accoes: [String(b.open).startsWith('task:') ? ac('Abrir a tarefa', () => ir({ pag: 'Trabalho', tarefa: b.open.slice(5) })) : ac('Abrir', () => abrirFicheiro(b.open, b.what))] })))}`, 'laranja')
    : cartao(`<h2>Pode fechar</h2><p>${h(c.measured || 'Todas as tarefas acabaram.')}</p>${bt('Fechar a fase', () => janela(`Fechar: ${f.title}`, [...confirma.map((x, i) => ({ id: `c${i}`, nome: x.text, tipo: 'escolha', opcoes: [['', 'Ainda não confirmei'], ['1', 'Confirmo']] })), { id: 'measurement', nome: 'O que se mediu?', tipo: 'texto', valor: c.measured, obrigatorio: true }, { id: 'lesson', nome: 'O que aprendeu?', tipo: 'texto', obrigatorio: true }], async (v) => { await pedir(`${Q()}/workspace/phases/close`, { method: 'POST', body: { path: f.file, confirmed: confirma.filter((_, i) => v[`c${i}`]).map((x) => x.id), lesson: v.lesson, measurement: v.measurement } }, 'Fase fechada.', 'pasta'); fecharEcra(); }, { botao: 'Fechar' }), 'p')}`, 'verde')));
}

// ---- requisitos escritos no repositório ------------------------------------------------
const ficheiroDe = (r) => `openspec/specs/${r.capability}/spec.md`;
/** Os casos escrevem-se um por linha: nome | quando | então. */
const deCenarios = (l) => lista(l).map((c) => `${c.title} | ${c.when} | ${c.then}`).join('\n');
const paraCenarios = (t) => String(t || '').split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((x) => x[0]).map(([title, when = '', then = '']) => ({ title, when, then }));
async function editarNoRepo(r) {
  const path = ficheiroDe(r);
  const f = await lerFicheiro(path);
  const la = lista(f.view?.piece?.requirements).find((x) => (x.id && x.id === r.id) || x.title === r.title) || r;
  const mudarSpec = async (corpo, aviso) => { const { content } = await api(`${Q()}/workspace/spec-edit`, { method: 'POST', body: { path, content: f.content, key: la.id || la.title, ...corpo } }); await gravarFicheiro(path, content, f.sha); if (aviso) avisar(aviso); };
  janela(r.title, [
    { id: 'title', nome: 'O que se consegue fazer', valor: la.title, obrigatorio: true },
    { id: 'shall', nome: 'O que faz o sistema?', tipo: 'texto', valor: la.shall, obrigatorio: true },
    { id: 'rationale', nome: 'Porque é preciso?', valor: la.rationale },
    { id: 'cenarios', nome: 'Os casos que dizem quando está certo', tipo: 'texto', linhas: 5, valor: deCenarios(la.scenarios), ajuda: 'Um por linha: nome | quando acontece | o que se vê' },
    { id: 'apagar', nome: 'Ou apagar este requisito', tipo: 'escolha', opcoes: [['', 'Não, só guardar'], ['1', 'Sim, tirar do ficheiro']] },
  ], (v) => (v.apagar ? mudarSpec({ remove: true }, 'Tirado do ficheiro. O texto anterior fica no histórico.') : mudarSpec({ requirement: { ...la, title: v.title, shall: v.shall, rationale: v.rationale, scenarios: paraCenarios(v.cenarios) } })), { texto: `Está escrito em ${path}.` });
}

// ---- diagramas e código ----------------------------------------------------------------
const TIPO_DIAGRAMA = [['sequence', 'Sequência: o que acontece, por ordem'], ['lifecycle', 'Estados: por que fases passa uma coisa'], ['architecture', 'Arquitectura: que partes há, e onde correm'], ['dataflow', 'Fluxo de dados: por onde passam'], ['erd', 'Dados: o que se guarda e como se liga'], ['workflow', 'Fluxo: passos e escolhas']];
const novoDiagrama = () => novoFicheiro('diagram', 'Novo diagrama', 'A que pergunta responde? Exemplo: mensagem que chega duas vezes', [{ id: 'type', nome: 'Tipo', tipo: 'escolha', opcoes: TIPO_DIAGRAMA }]);

const lerCodigo = async () => { if (!S.d.codigo) { avisar('A ler o código…'); S.d.codigo = await api(`${Q()}/workspace/code-index`); } return S.d.codigo; };
const dentroDe = (caminho, pastas) => pastas.some((p) => caminho === p || caminho.startsWith(`${p}/`));
/** O código de uma peça: os ficheiros, e as funções de cada um. A linha abre o texto. */
async function verCodigo(b) {
  if (!b.ficheiros.length) throw new Error('Diga primeiro em que pasta ou ficheiro está este bloco, em «Editar».');
  const c = await lerCodigo();
  const fs = c.files.filter((f) => !f.test && dentroDe(f.path, b.ficheiros));
  const testes = c.files.filter((f) => f.test && fs.some((x) => f.path.split('/').pop().replace(/\.(test|spec)\./, '.') === x.path.split('/').pop()));
  const aberto = {};
  const TIPO = { function: 'função', class: 'classe', route: 'rota', method: 'método' };
  abrirEcra(`O código de ${b.nome}`, () => cartao(`<p>${conta(fs.length, 'ficheiro', 'ficheiros')}, ${conta(fs.reduce((s, f) => s + f.lines, 0), 'linha', 'linhas')}. ${testes.length ? `${conta(testes.length, 'ficheiro de testes', 'ficheiros de testes')}.` : 'Não encontrei testes com o mesmo nome.'}</p>`)
    + fs.slice(0, ALVO).map((f) => cartao(`<h3>${h(f.path)}</h3><p class="m">${f.lines} linhas. ${lista(f.imports).length ? `Usa ${f.imports.slice(0, 6).map((i) => h(String(i.to).split('/').pop())).join(', ')}.` : 'Não usa outros ficheiros.'}</p>${linhas(lista(f.symbols).filter((x) => x.n).slice(0, 80).map((x) => ({ id: `${f.path}:${x.l}`, nome: x.n, desc: `${TIPO[x.k] || x.k}, linhas ${x.l} a ${x.e || x.l}`, estado: '', corpo: () => { const t = aberto[f.path]; return t ? `<pre>${h(t.content.split('\n').slice(x.l - (t.firstLine || 1), (x.e || x.l) - (t.firstLine || 1) + 1).join('\n'))}</pre>` : '<p class="m">A abrir…</p>'; }, abrir: async () => { aberto[f.path] = await api(`${Q()}/repository/file?path=${encodeURIComponent(f.path)}&line=${x.l}&end=${x.e || x.l}`); desenhar(); }, accoes: [ac('Explicar', async () => { const y = aberto[f.path] || await api(`${Q()}/repository/file?path=${encodeURIComponent(f.path)}&line=${x.l}&end=${x.e || x.l}`); await explicar(x.n, `${f.path}\n\n${y.content.split('\n').slice(x.l - (y.firstLine || 1), (x.e || x.l) - (y.firstLine || 1) + 1).join('\n')}`); }), ac('Criar tarefa', async () => { const t = await criarTarefa({ titulo: `Mudar ${x.n}`, texto: `${f.path}, linha ${x.l}`, sub: b.sub }); ir({ pag: 'Trabalho', tarefa: t.id }); })] })), 'Sem funções com nome.')}`)).join('')
    + (fs.length > ALVO ? cartao(`<p>Mostro ${ALVO} de ${fs.length} ficheiros. Desça a uma peça para ver menos.</p>`) : '') + (fs.length ? '' : cartao(`<h3>Não encontrei código em ${h(b.ficheiros.join(', '))}</h3>`, 'laranja')));
}
/** Pastas do código que nenhum bloco diz ter. */
async function semLugar() {
  const c = await lerCodigo();
  const ditas = N().blocos.flatMap((b) => b.ficheiros);
  const soltos = new Map();
  for (const f of c.files) if (!f.test && !dentroDe(f.path, ditas)) { const p = f.path.split('/').slice(0, 2).join('/'); soltos.set(p, (soltos.get(p) || 0) + 1); }
  const l = [...soltos].sort((a, b) => b[1] - a[1]);
  abrirEcra('Código sem lugar no desenho', () => cartao(`<p>${l.length ? 'Cada pasta é uma pergunta: pertence a um bloco que já existe, ou falta um?' : 'Todo o código tem um bloco.'}</p>${linhas(l.slice(0, ALVO).map(([p, n]) => ({ id: `sl${p}`, nome: p, desc: conta(n, 'ficheiro', 'ficheiros'), estado: 'Sem bloco', accoes: [
    ac('Ligar a um bloco', () => janela(`A que bloco pertence ${p}?`, [{ id: 'id', nome: 'Bloco', tipo: 'escolha', opcoes: N().blocos.filter((b) => !DE_FORA.includes(b.tipo)).map((b) => [b.id, b.nome]) }], async (v) => { await mudar('bloco_editar', { id: v.id, ficheiros: [...bloco(v.id).ficheiros, p] }); await semLugar(); })),
    ac('Novo bloco', () => janela('Novo bloco', [{ id: 'nome', nome: 'Nome', valor: p.split('/').pop(), obrigatorio: true }, { id: 'frase', nome: 'O que faz, numa frase' }], async (v) => { await mudar('bloco_criar', { ...v, tipo: 'aplicacao', ficheiros: [p] }); await semLugar(); })),
  ] })))}`));
}
