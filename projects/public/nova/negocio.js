/**
 * Nova plataforma, Desenho › Negócio: os desenhos que se mostram a quem não programa. Quem está à volta, os
 * percursos de cada pessoa, e os estados por que cada coisa passa. Os de código estão em Partes (os quatro
 * níveis) e em Sequências. Aqui nada se guarda duas vezes: os dois primeiros lêem-se dos blocos e das
 * jornadas, e só os estados vivem aqui.
 */
/* eslint-disable no-unused-vars, no-undef */
const ES = window.Estados;
const partirT = (t, max, linhasN = 3) => { const out = ['']; for (const p of String(t).split(' ')) { const a = out[out.length - 1]; if (a && a.length + p.length + 1 > max) out.push(p); else out[out.length - 1] = a ? `${a} ${p}` : p; } return out.length > linhasN ? [...out.slice(0, linhasN - 1), `${out[linhasN - 1]}…`] : out; };
const linhasSvg = (l, x, y, cls = '', ancora = 'middle', dy = 15) => l.map((t, i) => `<text class="${cls}" x="${x}" y="${y + i * dy}" text-anchor="${ancora}">${h(t)}</text>`).join('');
let nMarca = 0;
const pontaSvg = () => { nMarca += 1; const id = `ng${nMarca}`; return [id, `<defs><marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z"></path></marker></defs>`]; };

/** `vivo`: cada caixa e cada seta podem tocar-se, e uma seta sem dono pergunta por ele. */
function svgEstados(passos, vivo = false) {
  if (!passos.length) return '<p class="m">Ainda sem passos.</p>';
  const c = ES.cena(passos);
  const [id, defs] = pontaSvg();
  return `<svg class="ng" style="min-width:${Math.round(c.largura * 0.74)}px" width="${c.largura}" viewBox="0 0 ${c.largura} ${c.altura}" role="img" aria-label="${h(ES.paraLinhas(passos))}">${defs}${c.setas.map((s) => `<path class="fio ${s.desvio ? 'desvio' : ''}" d="${s.d}" marker-end="url(#${id})"></path>`).join('')}${c.setas.map((s0, i) => { const s = vivo && !s0.quando ? { ...s0, quando: 'Quem a faz andar?' } : s0; const l = partirT(s.quando, s.inicio ? 20 : 15, 3); return s.quando ? `${vivo ? `<g role="button" tabindex="0" data-cd="seta:${i}" data-seta="${i}">` : ''}${linhasSvg(l, s.tx, s.ty - (s.inicio ? (l.length - 1) * 6 : (l.length - 1) * 13), 'dito', s.inicio ? 'start' : 'middle', 13)}${vivo ? '</g>' : ''}` : ''; }).join('')}${c.caixas.map((b) => { const l = partirT(b.nome, 17, 2); return `<g class="${b.desvio ? 'desvio' : ''}" ${vivo ? `role="button" tabindex="0" data-cd="no:${h(b.nome)}" data-no="${h(b.nome)}"` : ''}><rect x="${b.x}" y="${b.y}" width="${c.w}" height="${c.h}" rx="${b.desvio ? 8 : 22}"></rect>${linhasSvg(l, b.x + c.w / 2, b.y + c.h / 2 + 5 - (l.length - 1) * 7, 'nome', 'middle', 14)}</g>`; }).join('')}</svg>`;
}
/** Um percurso: uma raia por pessoa, da esquerda para a direita. As setas que voltam atrás passam por baixo. */
function svgPercurso(d) {
  const L = { esq: 112, col: 158, w: 134, h: 62, raia: 88 };
  // Uma raia sem passos não diz nada a quem lê.
  const raias = d.raias.filter((r) => d.passos.some((p) => p.raia === r.id));
  const linhaDe = new Map(raias.map((r, i) => [r.id, i]));
  const cols = [...new Set(d.passos.map((p) => p.col))].sort((a, b) => a - b);
  const sitio = new Map(d.passos.map((p) => [p.id, { x: L.esq + 12 + cols.indexOf(p.col) * L.col, y: linhaDe.get(p.raia) * L.raia + 13 }]));
  const largura = L.esq + cols.length * L.col + 16;
  const altura = raias.length * L.raia + 20;
  const [id, defs] = pontaSvg();
  const setas = d.ligacoes.map((l) => { const [a, b] = [sitio.get(l.de), sitio.get(l.para)]; if (!a || !b) return ''; const ay = a.y + L.h / 2; const by = b.y + L.h / 2; if (b.x > a.x) { const mx = a.x + L.w + (L.col - L.w) / 2; return `<path class="fio" d="M${a.x + L.w} ${ay}H${mx}V${by}H${b.x - 2}" marker-end="url(#${id})"></path>${l.frase ? linhasSvg([curto(l.frase, 22)], mx + 4, Math.min(ay, by) + (ay === by ? -6 : 16), 'dito', 'start') : ''}`; } if (b.x === a.x) return `<path class="fio" d="M${a.x + L.w / 2} ${b.y > a.y ? a.y + L.h : a.y}V${b.y > a.y ? b.y - 2 : b.y + L.h + 2}" marker-end="url(#${id})"></path>`; const fundo = Math.max(a.y, b.y) + L.h + 9; return `<path class="fio desvio" d="M${a.x + L.w / 2} ${a.y + L.h}V${fundo}H${b.x + L.w / 2}V${b.y + L.h + 2}" marker-end="url(#${id})"></path>${l.frase ? linhasSvg([curto(l.frase, 26)], (a.x + b.x + L.w) / 2, fundo - 3, 'dito') : ''}`; }).join('');
  return `<svg class="ng" style="min-width:${Math.round(largura * 0.74)}px" width="${largura}" viewBox="0 0 ${largura} ${altura}" role="img" aria-label="Percurso com ${d.passos.length} passos">${defs}${raias.map((r, i) => `<rect class="raia" x="0" y="${i * L.raia + 4}" width="${largura}" height="${L.raia - 8}" rx="10"></rect>${linhasSvg(partirT(r.nome, 13, 3), 12, i * L.raia + 40, 'nome', 'start')}`).join('')}${setas}${d.passos.map((p) => { const s = sitio.get(p.id); const l = partirT(p.nome, 17, 3); return `<rect x="${s.x}" y="${s.y}" width="${L.w}" height="${L.h}" rx="${p.tipo === 'decide' ? 22 : 9}"></rect>${linhasSvg(l, s.x + L.w / 2, s.y + L.h / 2 + 5 - (l.length - 1) * 7.5, '', 'middle', 15)}`; }).join('')}</svg>`;
}
/** Quem usa à esquerda, nós no meio, os serviços de fora à direita, e em cada seta o que passa. */
function svgVolta() {
  const n = N();
  const [pessoas, fora] = ['pessoa', 'externo'].map((t) => n.blocos.filter((b) => !b.pai && b.tipo === t));
  const nossas = n.blocos.filter((b) => !b.pai && !['pessoa', 'externo', 'sistema'].includes(b.tipo));
  const frase = (id) => n.ligacoes.find((l) => l.de === id || l.para === id)?.frase || '';
  const L = { w: 190, h: 62, sep: 80, meio: 250, vao: 170 };
  const linhasN = Math.max(pessoas.length, fora.length, 1);
  const altura = Math.max(linhasN * L.sep + 10, 90 + nossas.length * 24);
  const largura = L.w * 2 + L.meio + L.vao * 2 + 8;
  const mx = L.w + L.vao + 4;
  const [id, defs] = pontaSvg();
  const lado = (l, x, dir) => l.map((b, i) => { const y = 6 + i * L.sep + ((linhasN - l.length) * L.sep) / 2; const cy = y + L.h / 2; const [a, z] = dir ? [x + L.w, mx - 3] : [mx + L.meio, x - 3]; return `<path class="fio" d="M${a} ${cy}H${z}" marker-end="url(#${id})"></path>${linhasSvg(partirT(frase(b.id), 24, 2), (a + z) / 2, cy - (frase(b.id).length > 24 ? 21 : 7), 'dito', 'middle', 13)}<g><rect x="${x}" y="${y}" width="${L.w}" height="${L.h}" rx="${dir ? 22 : 9}"></rect>${linhasSvg([curto(b.nome, 24)], x + L.w / 2, y + (b.frase ? 24 : 36), 'nome')}${b.frase ? linhasSvg(partirT(b.frase, 30, 2), x + L.w / 2, y + 40, 'dito', 'middle', 13) : ''}</g>`; }).join('');
  return `<svg class="ng" style="min-width:${Math.round(largura * 0.74)}px" width="${largura}" viewBox="0 0 ${largura} ${altura}" role="img" aria-label="Quem está à volta">${defs}<g class="nos"><rect x="${mx}" y="4" width="${L.meio}" height="${altura - 8}" rx="16"></rect>${linhasSvg([curto(S.d.projecto?.name || 'Nós', 26)], mx + L.meio / 2, 32, 'nome')}${linhasSvg(nossas.map((b) => curto(b.nome, 32)), mx + L.meio / 2, 62, '', 'middle', 24)}</g>${lado(pessoas, 4, true)}${lado(fora, largura - L.w - 4, false)}</svg>`;
}
const novoEstado = (e = null) => janela(e ? e.nome : 'Uma coisa que muda de estado', [
  { id: 'nome', nome: 'O quê?', valor: e?.nome || '', obrigatorio: true, ajuda: 'Exemplo: uma encomenda' },
  { id: 'passos', nome: 'Por onde passa, uma mudança por linha', tipo: 'texto', linhas: 8, valor: e ? ES.paraLinhas(e.passos) : '', obrigatorio: true, ajuda: 'De -> Para: quem a faz andar. Exemplo: Reservada -> Paga: o cliente paga' },
], (v) => mudar('estado_guardar', { sub: S.sub, id: e?.id, ...v }, { calado: true }));
function negocioNoDesenho() {
  const n = N();
  const js = jornadasAqui().filter((j) => desenhoAgora(j).passos.length);
  const es = n.estados.filter((e) => aqui(e.sub));
  const ha = n.blocos.some((b) => !b.pai && ['pessoa', 'externo'].includes(b.tipo));
  const rolo = (svg) => `<div class="cd-desenho">${svg}</div>`;
  return `<p class="m">Estes mostram-se ao cliente. A IA lê os mesmos, em cada pedido.</p>
${cartao(`<div class="fila entre"><h2>Quem está à volta</h2>${bt(ha ? 'Mudar' : 'Desenhar', irNivelDe('volta'), 's')}</div>${ha ? rolo(svgVolta()) : '<p>Quem usa isto, e de que serviços de fora depende?</p>'}`)}
${js.map((j) => cartao(`<div class="fila entre"><div><h2>${h(j.titulo)}</h2><p class="m">${h(j.quem)}. ${j.estado === 'aprovada' ? 'Aprovado.' : 'Em rascunho.'}</p></div>${bt('Mudar', () => abrirJornada(j.id), 's')}</div>${rolo(svgPercurso(desenhoAgora(j)))}`)).join('') || cartao(`<h2>Os percursos</h2><p>O que cada pessoa faz, do princípio ao fim.</p>${bt('Desenhar o primeiro', () => ir({ pag: 'Requisitos', vista: 'guiado' }).then(() => { R1.vista = 'jor'; desenhar(); }), 's')}`)}
${es.map((e) => cartao(`<div class="fila entre"><div><h2>${h(e.nome)}</h2><p class="m">Os estados por que passa. Cada seta é uma regra.</p></div><span class="fila junta">${bt('Mudar', () => novoEstado(e), 's')}${bt('Apagar', () => mudar('estado_apagar', { id: e.id }))}</span></div>${rolo(svgEstados(e.passos))}${ES.faltas(e.passos).map((t) => `<p class="cd-falta">${h(t)}</p>`).join('')}`)).join('')}
${cartao(`<h2>${es.length ? 'Outra coisa que muda de estado?' : 'Os estados por que tudo passa'}</h2><p>Uma encomenda, um pagamento, uma conta: por onde passam, e quem faz andar cada seta.</p>${bt('Desenhar estados', () => novoEstado(), es.length ? 's' : 'p')}`)}`;
}
/** Leva à mesa dos blocos, no nível certo. */
const irNivelDe = (lente) => () => { S.dq = ''; return irNivel(lente)(); };
