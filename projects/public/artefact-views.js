/**
 * How each artefact looks in its own format. Pure: a piece read on the server
 * (lib/workspace-format.js pieceOf / the snapshot) goes in, markup comes out. The browser
 * never parses the files — the viewer, the live preview while editing, AI proposals and
 * Resumo all draw the same reading.
 *
 * Colour only where it means something: a state that is done, blocked or needs a look.
 */
(function initArtefactViews() {
  function kit() { return window.IosKit; }
  function esc(value) { return kit().escapeHtml(value); }

  const TYPE_FALLBACK = {
    stakeholder: { prefix: 'STK', label: 'Stakeholder' },
    functional: { prefix: 'FR', label: 'Funcional' },
    non_functional: { prefix: 'RNF', label: 'Não Funcional' },
    test_case: { prefix: 'TC', label: 'Teste / Aceite' },
    undefined: { prefix: 'UQ', label: 'Não Definido' },
    out_of_scope: { prefix: 'OOS', label: 'Fora de Escopo' },
  };
  // Labels come from the platform config (REQUIREMENT_TYPE_META); this is the order.
  function requirementTypes() {
    const config = window.state?.config?.types || {};
    return Object.fromEntries(Object.keys(TYPE_FALLBACK).map((id) => [id, { ...TYPE_FALLBACK[id], ...(config[id] || {}) }]));
  }

  const TYPE_WORD = { ideia: 'Ideia', resgate: 'Resgate', consolidacao: 'Consolidação', interno: 'Interno' };
  const STAGE_WORD = {
    idea: 'Ideia', discovery: 'Descoberta', requirements: 'Requisitos', architecture: 'Arquitectura', roadmap: 'Plano',
    implementation: 'Construção', validation: 'Validação', delivery: 'Entrega', operations: 'Manutenção',
  };
  const PHASE_BADGE = { in_progress: ['green', 'Em curso'], done: ['gray', 'Concluída'], planned: ['gray', 'Planeada'] };
  const IDEA_BADGE = { accepted: ['green', 'Aceite'], rejected: ['gray', 'Rejeitada'], exploring: ['gray', 'A explorar'], new: ['gray', 'Nova'] };

  function prose(text, extra = '') {
    return text ? `<p class="av-prose ${extra}">${esc(text).replace(/\n{2,}/g, '</p><p class="av-prose">').replace(/\n/g, '<br>')}</p>` : '';
  }
  function block(title, body) {
    return body ? `<section class="av-block"><h3 class="av-label">${esc(title)}</h3>${body}</section>` : '';
  }
  function bullets(items) {
    return items?.length ? `<ul class="av-bullets">${items.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>` : '';
  }
  function empty(text) {
    return `<p class="av-empty">${esc(text)}</p>`;
  }

  /* ------------------------------------------------------------ one renderer per kind */

  function project(piece, opts) {
    const k = kit();
    const meta = [piece.client && `Cliente: ${piece.client}`, TYPE_WORD[piece.type], piece.stage && `Etapa: ${STAGE_WORD[piece.stage] || piece.stage}`].filter(Boolean);
    return `
      <header class="av-hero">
        <h2 class="av-title">${esc(piece.name || 'Sem nome')}</h2>
        <div class="av-meta">${meta.map((entry) => `<span class="ios-chip">${esc(entry)}</span>`).join('')}${opts.generated ? k.badge('amber', 'Gerado do código · por rever') : ''}</div>
      </header>
      ${block('Propósito', prose(piece.purpose, 'is-lead') || empty('Ainda sem propósito.'))}
      ${block('Sucesso', bullets(piece.success) || empty('Ainda sem medida de sucesso: o que fica verdade, para quem, até quando.'))}
      ${block('Características', characteristics(piece.characteristics) || empty('Ainda sem características: as 3 qualidades que a arquitectura tem de garantir.'))}
      ${block('Contexto', prose(piece.context))}
      ${block('Riscos', bullets(piece.risks))}
      ${block('Assunções', bullets(piece.assumptions))}
      ${block('Adiado', deferred(piece.deferred))}`;
  }

  const ADR_BADGE = { proposed: ['amber', 'Proposta'], accepted: ['green', 'Aceite'], rejected: ['gray', 'Rejeitada'], superseded: ['gray', 'Substituída'] };
  const ADR_KIND = { structure: 'Estrutura', characteristics: 'Características', dependencies: 'Dependências', interfaces: 'Interfaces', construction: 'Construção' };
  const adrNumber = (n) => String(n || 0).padStart(4, '0');

  /** One architecture decision: what forced it, what was decided and why, what it costs, how it is checked. */
  function decision(piece) {
    const k = kit();
    const [tone, word] = ADR_BADGE[piece.status] || ['gray', piece.status || 'Sem estado'];
    const who = [piece.author && `Proposta por ${piece.author}${piece.date ? ` a ${piece.date}` : ''}`,
      piece.approvedBy && `${piece.status === 'rejected' ? 'Rejeitada' : 'Aceite'} por ${piece.approvedBy}${piece.decided ? ` a ${piece.decided}` : ''}`].filter(Boolean);
    const links = [piece.supersedes && `Substitui o ADR ${adrNumber(piece.supersedes)}.`, piece.supersededBy && `Substituída pelo ADR ${adrNumber(piece.supersededBy)}.`].filter(Boolean);
    return `
      <header class="av-hero">
        <h2 class="av-title">${esc(adrNumber(piece.number))}. ${esc(piece.title)}</h2>
        <div class="av-meta">${k.badge(tone, word)}${piece.kind ? `<span class="ios-chip">${esc(ADR_KIND[piece.kind] || piece.kind)}</span>` : ''}${piece.task ? '<span class="ios-chip">De uma tarefa</span>' : ''}</div>
        ${who.length ? `<p class="ios-footnote">${esc(who.join(' · '))}</p>` : ''}
        ${links.length ? `<p class="ios-footnote">${esc(links.join(' '))}</p>` : ''}
      </header>
      ${block('Decisão', prose(piece.decision, 'is-lead') || empty('Ainda sem decisão.'))}
      ${block('Contexto', prose(piece.context))}
      ${block('Consequências', prose(piece.consequences))}
      ${block('Conformidade', bullets(piece.checks) || empty('Diga como se verifica que a decisão se cumpre.'))}`;
  }

  /** The qualities the architecture holds, each with how it is checked. */
  function characteristics(list) {
    if (!list?.length) return '';
    return `<ul class="av-traits">${list.map((entry) => `
      <li>
        <span class="av-trait-name">${esc(entry.name)}${entry.implicit ? ' <span class="ios-chip">implícita</span>' : ''}</span>
        ${entry.why ? `<span class="av-trait-why">${esc(entry.why)}</span>` : ''}
        <span class="av-trait-check">${entry.check ? `Verifica-se: ${esc(entry.check)}` : 'Falta dizer como se verifica.'}</span>
      </li>`).join('')}</ul>`;
  }

  /** Decisions left open on purpose, and what will force each. */
  function deferred(list) {
    if (!list?.length) return '';
    return `<ul class="av-traits">${list.map((entry) => `
      <li>
        <span class="av-trait-name">${esc(entry.decision)}</span>
        <span class="av-trait-check">${entry.trigger ? `Decide-se quando: ${esc(entry.trigger)}` : 'Falta dizer o que obriga a decidir.'}</span>
      </li>`).join('')}</ul>`;
  }

  function ideas(list) {
    if (!list?.length) return empty('Ainda sem ideias.');
    const k = kit();
    return `<div class="ios-list">${list.map((idea) => {
      const [tone, word] = IDEA_BADGE[idea.state] || IDEA_BADGE.new;
      return `
        <div class="ios-row is-static av-row-top">
          <span class="ios-row-main">
            <span class="ios-row-title ios-wrap">${esc(idea.title)}</span>
            ${idea.text ? `<span class="ios-row-sub ios-wrap">${esc(idea.text)}</span>` : ''}
          </span>
          ${k.badge(tone, word)}
        </div>`;
    }).join('')}</div>`;
  }

  function questions(list) {
    if (!list?.length) return empty('Ainda sem perguntas.');
    const k = kit();
    const open = list.filter((q) => q.state !== 'answered');
    const answered = list.filter((q) => q.state === 'answered');
    const row = (q) => `
      <div class="ios-row is-static av-row-top">
        <span class="ios-row-main">
          <span class="ios-row-title ios-wrap">${esc(q.question)}</span>
          ${q.answer ? `<span class="ios-row-sub ios-wrap av-answer">${esc(q.answer)}</span>` : ''}
          ${q.notes ? `<span class="ios-row-sub ios-wrap">${esc(q.notes)}</span>` : ''}
        </span>
        <span class="ios-chip">${q.audience === 'client' ? 'Cliente' : 'Equipa'}</span>
        ${q.state === 'answered' ? '' : k.badge('amber', 'Aberta')}
      </div>`;
    return `
      ${open.length ? `<h3 class="av-label">Em aberto · ${open.length}</h3><div class="ios-list">${open.map(row).join('')}</div>` : ''}
      ${answered.length ? `<h3 class="av-label">Respondidas · ${answered.length}</h3><div class="ios-list">${answered.map(row).join('')}</div>` : ''}`;
  }

  function phase(piece, opts) {
    const k = kit();
    const [tone, word] = PHASE_BADGE[piece.status] || PHASE_BADGE.planned;
    const known = new Set(opts.capabilities || []);
    const features = piece.features?.length ? `<div class="ios-list">${piece.features.map((feature) => `
      <div class="ios-row is-static av-row-top">
        <span class="ios-row-main">
          <span class="ios-row-title ios-wrap">${esc(feature.title)}</span>
          ${feature.text ? `<span class="ios-row-sub ios-wrap">${esc(feature.text)}</span>` : ''}
          ${feature.requirements.length ? `<span class="av-chips">${feature.requirements.map((cap) => (known.has(cap)
    ? `<button type="button" class="ios-chip is-link" data-ws-open="openspec/specs/${esc(cap)}/spec.md">${esc(cap)}</button>`
    : `<span class="ios-chip is-missing" title="Não existe em openspec/specs/">${esc(cap)}</span>`)).join('')}</span>` : ''}
        </span>
      </div>`).join('')}</div>` : '';
    return `
      <header class="av-hero">
        <p class="av-kicker">Fase ${piece.number}</p>
        <h2 class="av-title">${esc(piece.title)}</h2>
        <div class="av-meta">${k.badge(tone, word)}${piece.weeks ? `<span class="ios-chip">${piece.weeks} semana${piece.weeks === 1 ? '' : 's'}</span>` : ''}</div>
      </header>
      ${block('Objetivo', prose(piece.objective, 'is-lead'))}
      ${block(`Features${piece.features?.length ? ` · ${piece.features.length}` : ''}`, features || empty('Ainda sem features.'))}
      ${block('Entregáveis', piece.deliverables?.length ? `<ul class="av-checklist">${piece.deliverables.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>` : '')}
      ${block('Critérios de fecho', piece.closeCriteria?.length ? `<ul class="av-checklist">${piece.closeCriteria.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>` : empty('Diga o que tem de ser verdade, e verificável, para esta fase fechar.'))}
      ${piece.lesson ? block('Lição', prose(piece.lesson)) : ''}
      ${piece.measurement ? block('Medição', prose(piece.measurement)) : ''}`;
  }

  /** A Mermaid diagram with its tools: zoom, fit, export, copy. The canvas pans and zooms. */
  function mermaidBlock(source, { tools = true } = {}) {
    return `
      <div class="av-diagram-wrap">
        ${tools ? `<div class="av-diagram-tools">
          <button type="button" class="btn tiny" data-av-zoom="out" aria-label="Reduzir">−</button>
          <button type="button" class="btn tiny" data-av-zoom="fit">Ajustar</button>
          <button type="button" class="btn tiny" data-av-zoom="in" aria-label="Ampliar">+</button>
          <span class="av-diagram-sep"></span>
          <button type="button" class="btn tiny" data-av-export="svg">SVG</button>
          <button type="button" class="btn tiny" data-av-export="png">PNG</button>
          <button type="button" class="btn tiny" data-av-copy>Copiar código</button>
          <span class="av-diagram-hint">roda do rato amplia · arrastar move</span>
        </div>` : ''}
        <div class="av-diagram" data-av-mermaid="${esc(source)}"><div class="av-diagram-canvas">A desenhar…</div></div>
        <p class="av-diagram-error" hidden></p>
      </div>`;
  }

  // Mermaid prints the %% title itself, so the view adds no heading of its own. An Archify
  // diagram is Archify's own page (public/archify-view.js); an older Mermaid one says it
  // can be converted.
  function diagram(piece) {
    if (piece.format === 'archify') {
      return `
        <div class="av-archify-wrap">
          <div class="av-meta"><span class="ios-chip">${esc(piece.kindLabel || 'Diagrama')}</span>${piece.parts ? `<span class="ios-chip">${plural(piece.parts, 'parte', 'partes')}</span>` : ''}</div>
          <div data-av-archify="${esc(piece.file)}" data-av-archify-source="${esc(piece.source)}"></div>
        </div>`;
    }
    // The type is the engineer's call; Archify's router suggests one (public/archify-diagram.js),
    // among the types the converter can write from this Mermaid (public/archify-mermaid.js).
    const A = window.ArchifyDiagram;
    const possible = window.ArchifyMermaid?.targets(piece.source) || [];
    if (!possible.length) return `${mermaidBlock(piece.source)}<p class="ios-footnote">Diagrama antigo, em Mermaid. Este tipo ainda não tem conversão automática: crie um diagrama novo para o editar no quadro.</p>`;
    const routed = A ? A.suggestType(piece.source, piece.title) : 'architecture';
    const suggested = possible.includes(routed) ? routed : possible[0];
    return `${mermaidBlock(piece.source)}
      <form class="av-mermaid-note" data-ws-convert-form="${esc(piece.file)}">
        <span class="ios-footnote">Diagrama antigo, em Mermaid. Para o editar no quadro, converta-o (na hora, sem IA) em</span>
        <select class="ios-input" name="type" aria-label="Tipo de diagrama">
          ${(A?.TYPES || []).filter((type) => possible.includes(type.id)).map((type) => `<option value="${esc(type.id)}" ${type.id === suggested ? 'selected' : ''} title="${esc(type.question)}">${esc(type.label)}${type.id === suggested ? ' (sugerido)' : ''}</option>`).join('')}
        </select>
        <button type="submit" class="btn tiny primary">Converter</button>
      </form>`;
  }

  function mermaidId(name) {
    return String(name || 'x').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'x';
  }
  function mermaidLabel(text) {
    return String(text || '').replace(/"/g, "'");
  }

  /** The entities as an ER diagram. A field named <entidade>_id, or typed as an entity, is a link. */
  function erDiagramFrom(entities) {
    const names = new Map(entities.map((entity) => [mermaidId(entity.name).toLowerCase(), entity]));
    const lines = ['erDiagram'];
    const links = [];
    for (const entity of entities) {
      const id = mermaidId(entity.name);
      lines.push(`  ${id} {`);
      for (const field of entity.fields) {
        const type = mermaidId(field.type || 'texto').toLowerCase();
        const key = /^id$/i.test(field.name) ? ' PK' : /_id$/i.test(field.name) ? ' FK' : '';
        lines.push(`    ${type} ${mermaidId(field.name)}${key}`);
        const ref = field.name.match(/^(.+)_id$/i)?.[1] || field.type;
        const target = ref && names.get(mermaidId(ref).toLowerCase());
        if (target && target !== entity) links.push(`  ${mermaidId(target.name)} ||--o{ ${id} : "${mermaidLabel(field.name)}"`);
      }
      lines.push('  }');
    }
    return [...lines, ...links].join('\n');
  }

  /** The steps as a flow, top to bottom. */
  function flowchartFrom(title, steps) {
    const lines = ['flowchart TD'];
    steps.forEach((step, index) => {
      lines.push(`  s${index + 1}["${index + 1}. ${mermaidLabel(step).slice(0, 80)}"]`);
      if (index) lines.push(`  s${index} --> s${index + 1}`);
    });
    return lines.join('\n');
  }

  /** Two ways of seeing the same thing, with a switch. The second is drawn only when shown. */
  function twoViews(first, second, labels) {
    return `
      <div class="av-two" data-av-mode="a">
        <div class="ios-segmented av-two-switch" role="tablist">
          <button type="button" class="ios-segment is-active" data-av-toggle="a">${esc(labels[0])}</button>
          <button type="button" class="ios-segment" data-av-toggle="b">${esc(labels[1])}</button>
        </div>
        <div class="av-two-a">${first}</div>
        <div class="av-two-b" hidden>${second}</div>
      </div>`;
  }

  function database(piece) {
    if (!piece?.entities?.length) return empty('Ainda sem entidades.');
    return twoViews(entityTables(piece), mermaidBlock(erDiagramFrom(piece.entities)), ['Tabelas', 'Diagrama']);
  }

  function entityTables(piece) {
    return `<div class="av-entities">${piece.entities.map((entity) => `
      <section class="av-entity">
        <h3 class="av-entity-name">${esc(entity.name)} <span class="ios-count">${entity.fields.length}</span></h3>
        ${entity.fields.length ? `<table class="av-table">
          <thead><tr><th>Campo</th><th>Tipo</th><th>Notas</th></tr></thead>
          <tbody>${entity.fields.map((field) => `<tr><td><code>${esc(field.name)}</code></td><td>${esc(field.type)}</td><td>${esc(field.notes)}</td></tr>`).join('')}</tbody>
        </table>` : empty('Sem campos.')}
        ${entity.notes ? prose(entity.notes) : ''}
      </section>`).join('')}</div>`;
  }

  function workflow(piece) {
    // The title is the viewer's own heading; the view is the steps.
    if (!piece.steps?.length) return empty('Ainda sem passos.');
    const list = `<ol class="av-steps">${piece.steps.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>`;
    return twoViews(list, mermaidBlock(flowchartFrom(piece.title, piece.steps)), ['Passos', 'Fluxo']);
  }

  /** What one task's work left behind (yourlab/sessions/, the master rule). */
  function session(piece) {
    const rows = [['O que foi pedido', [piece.request].filter(Boolean)], ['Código', piece.code], ['Artefactos', piece.artefacts], ['Decisões', piece.decisions], ['Requisitos', piece.requirements], ['Testes', piece.tests]];
    return rows.map(([label, lines]) => `<section class="av-section"><h3 class="av-label">${label}</h3>${lines.length ? `<ul>${lines.map((line) => `<li>${esc(line).replace(/`([^`]+)`/g, '<code>$1</code>')}</li>`).join('')}</ul>` : empty('Por preencher.')}</section>`).join('');
  }

  function mockup(piece) {
    // Same rule as the served mockup: no scripts, nothing loaded from this page.
    return `<iframe class="av-screen" sandbox="" referrerpolicy="no-referrer" title="${esc(piece.file)}" srcdoc="${esc(piece.html)}"></iframe>`;
  }

  function requirementFold(entry, opts = {}) {
    const k = kit();
    const { requirement, capability } = entry;
    const meta = [opts.showCapability ? capability : '', requirement.module, requirement.priority].filter(Boolean).join(' · ');
    const scenarios = requirement.scenarios.map((scenario) => `
      <div class="ios-row is-static">
        <span class="ios-row-main">
          <span class="ios-row-title ios-wrap">${esc(scenario.title)}</span>
          <span class="ios-row-sub ios-wrap">${esc([scenario.when && `QUANDO ${scenario.when}`, scenario.then && `ENTÃO ${scenario.then}`].filter(Boolean).join(' · '))}</span>
        </span>
      </div>`).join('');
    return `
      <details class="ios-fold">
        <summary class="ios-row">
          ${requirement.id ? `<span class="ios-chip">${esc(requirement.id)}</span>` : ''}
          <span class="ios-row-main">
            <span class="ios-row-title ios-wrap">${esc(requirement.title)}</span>
            ${meta ? `<span class="ios-row-sub">${esc(meta)}</span>` : ''}
          </span>
          ${requirement.scenarios.length ? k.badge('gray', `${requirement.scenarios.length} cenário${requirement.scenarios.length === 1 ? '' : 's'}`) : ''}
        </summary>
        <div class="ios-fold-body">
          ${requirement.shall ? `<p class="av-prose">${esc(requirement.shall)}</p>` : ''}
          ${requirement.rationale ? `<p class="ios-footnote">Porque: ${esc(requirement.rationale)}</p>` : ''}
          ${scenarios ? `<h3 class="av-label">Cenários de aceitação</h3><div class="ios-list ios-sublist">${scenarios}</div>` : ''}
          ${opts.showCapability ? `<div class="ios-card-actions"><button type="button" class="btn" data-ws-open="${esc(entry.path)}">Abrir ${esc(capability)}</button></div>` : ''}
          ${opts.editable ? `<div class="ios-card-actions"><button type="button" class="btn" data-ws-req-edit="${esc(requirement.id || requirement.title)}">Editar requisito</button></div>` : ''}
        </div>
      </details>`;
  }

  /** Requirements grouped by the six types, in order — one capability or all of them. */
  function byType(entries, opts = {}) {
    const types = requirementTypes();
    const sections = Object.entries(types).map(([id, meta]) => {
      const list = entries.filter((entry) => entry.requirement.type === id);
      if (!list.length) return '';
      return `
        <section class="av-block">
          <h3 class="av-label">${esc(meta.label)} · ${list.length} <span class="av-prefix">${esc(meta.prefix)}</span></h3>
          <div class="ios-list ios-fold-list">${list.map((entry) => requirementFold(entry, opts)).join('')}</div>
        </section>`;
    }).join('');
    return sections || empty('Ainda sem requisitos.');
  }

  function spec(piece, opts = {}) {
    const entries = (piece.requirements || []).map((requirement) => ({ requirement, capability: piece.capability, path: piece.file }));
    const untyped = entries.filter((entry) => entry.requirement.type === 'undefined').length;
    return `
      <header class="av-hero">
        <p class="av-kicker">Capacidade</p>
        <h2 class="av-title">${esc(piece.title || piece.capability)}</h2>
        <div class="av-meta">
          <span class="ios-chip">${entries.length} requisito${entries.length === 1 ? '' : 's'}</span>${untyped ? kit().badge('amber', `${untyped} por definir`) : ''}
          ${opts.editable ? '<button type="button" class="btn tiny" data-ws-req-new>+ Novo requisito</button>' : ''}
        </div>
      </header>
      ${byType(entries, { editable: opts.editable })}`;
  }

  /** Everything the snapshot holds as requirements, across capabilities, by type. */
  function requirementsOverview(snap) {
    const entries = [];
    for (const specEntry of snap?.requirements || []) {
      for (const requirement of specEntry.requirements) {
        entries.push({ requirement, capability: specEntry.capability, path: `openspec/specs/${specEntry.capability}/spec.md` });
      }
    }
    return `
      <header class="av-hero">
        <h2 class="av-title">Requisitos por tipo</h2>
        <div class="av-meta"><span class="ios-chip">${entries.length} em ${(snap?.requirements || []).length} capacidades</span></div>
      </header>
      ${byType(entries, { showCapability: true })}
      <p class="ios-footnote">O tipo vem da linha <code>&lt;!-- yourlab: type=… --&gt;</code> de cada requisito. Sem ela, fica em Não Definido.</p>`;
  }

  /**
   * What the AI decided on its own, shown with its proposal. Once the work is written each
   * one waits on the task for a person to accept or reject it.
   */
  // A decision that changes the architecture (or security) becomes an ADR when written.
  function adrTag(entry) {
    const significant = entry.kind && (entry.kind !== 'design' || entry.security);
    if (!significant) return '';
    const word = [ADR_KIND[entry.kind], entry.security && 'Segurança'].filter(Boolean).join(' · ');
    return ` <span class="ios-chip" title="Muda a arquitectura: ao escrever fica como ADR proposto, que uma pessoa decide em Decisões">${esc(word)} · vira ADR</span>`;
  }

  function decisionsBlock(decisions) {
    if (!Array.isArray(decisions) || !decisions.length) return '';
    return `
      <div class="av-decisions">
        <strong>${decisions.length === 1 ? 'Uma decisão da IA' : `${decisions.length} decisões da IA`} — ${decisions.some((entry) => adrTag(entry))
    ? 'as que mudam a arquitectura viram ADR, as outras ficam na tarefa; uma pessoa decide todas' : 'ficam na tarefa para aceitar ou rejeitar'}</strong>
        <ul>${decisions.map((entry) => `<li><span>${esc(entry.decision)}${adrTag(entry)}</span>${entry.why ? `<small>${esc(entry.why)}</small>` : ''}${entry.affects?.length ? `<small>${entry.affects.map((path) => `<code>${esc(path)}</code>`).join(' ')}</small>` : ''}</li>`).join('')}</ul>
      </div>`;
  }

  function findingsBanner(findings) {
    if (!findings?.length) return '';
    const errors = findings.filter((finding) => finding.level === 'error').length;
    return `
      <div class="av-findings ${errors ? 'is-error' : ''}">
        <strong>${errors ? `${errors} erro${errors === 1 ? '' : 's'} de formato` : `${findings.length} aviso${findings.length === 1 ? '' : 's'}`}</strong>
        <ul>${findings.map((finding) => `<li>${finding.line ? `<button type="button" class="av-line" data-av-line="${finding.line}">linha ${finding.line}</button> ` : ''}${esc(finding.message)}</li>`).join('')}</ul>
      </div>`;
  }

  /**
   * One file, drawn. `view` is what pieceOf returns: { kind, piece, findings, generated }.
   */
  function render(view, opts = {}) {
    if (!view?.kind) return empty('Nada para mostrar.');
    const { kind, piece } = view;
    const body = !piece ? empty('Ainda vazio.')
      : kind === 'project' ? project(piece, { ...opts, generated: view.generated })
        : kind === 'ideas' ? ideas(piece)
          : kind === 'questions' ? questions(piece)
            : kind === 'phase' ? phase(piece, opts)
              : kind === 'diagram' ? diagram(piece)
                : kind === 'database' ? database(piece)
                  : kind === 'workflow' ? workflow(piece)
                    : kind === 'mockup' ? mockup(piece)
                      : kind === 'spec' ? spec(piece, opts)
                        : kind === 'decision' ? decision(piece)
                        : kind === 'session' ? session(piece)
                        : empty('Formato desconhecido.');
    // `av-kind-…`, not `av-…`: `av-diagram` is the Mermaid canvas, and its rules (centred
    // grid, grab cursor, wheel zoom) would take hold of the whole document — an Archify
    // frame inside a centred grid shrinks to an iframe's default 300px.
    return `${opts.hideFindings ? '' : findingsBanner(view.findings)}<div class="av-doc av-kind-${kind}">${body}</div>`;
  }

  /** Draws what needs a script after the markup exists: Archify and Mermaid diagrams. */
  function hydrate(host) {
    const projectId = window.state?.selectedProject?.id;
    host?.querySelectorAll?.('[data-av-archify]').forEach((node) => {
      window.ArchifyView?.mount(node, { projectId, path: node.dataset.avArchify, content: node.dataset.avArchifySource });
    });
    const nodes = host?.querySelectorAll?.('[data-av-mermaid]') || [];
    if (!nodes.length) return;
    window.ensureMermaidLoaded?.().then((mermaid) => {
      nodes.forEach((node, index) => {
        const canvas = node.querySelector('.av-diagram-canvas') || node;
        const note = node.parentElement?.querySelector?.('.av-diagram-error');
        // Mermaid throws on a half-written diagram; that is normal while typing. The last
        // good drawing stays, dimmed, with the error and its line next to it.
        mermaid.render(`av-diagram-${Date.now()}-${index}`, node.dataset.avMermaid.trim())
          .then(({ svg }) => {
            canvas.innerHTML = svg;
            canvas.classList.remove('is-stale');
            if (note) note.hidden = true;
            canvas.style.transform = '';
            delete node.dataset.avZoom;
          })
          .catch((error) => {
            const raw = String(error.message || error);
            // A parse error names its line; a crash inside Mermaid (C4 with an empty field does
            // this) says nothing a person can act on, so it points at the checks instead.
            const message = /parse error|lexical error|syntax/i.test(raw)
              ? raw.split('\n').find((line) => /error/i.test(line)) || raw.split('\n')[0]
              : 'O Mermaid não conseguiu desenhar isto. Veja os avisos: uma seta sem rótulo ou um campo vazio costumam ser a causa.';
            if (canvas.querySelector('svg')) {
              canvas.classList.add('is-stale');
              if (note) { note.textContent = message; note.hidden = false; }
            } else {
              canvas.innerHTML = empty(message);
            }
          });
      });
    }).catch(() => nodes.forEach((node) => { (node.querySelector('.av-diagram-canvas') || node).innerHTML = empty('Mermaid não disponível.'); }));
  }

  /* ------------------------------------------------------------ one line per artefact */

  function plural(n, one, many) { return `${n} ${n === 1 ? one : many}`; }

  /**
   * What Resumo and the list say about each artefact. `target` is what the viewer opens:
   * a file path or a group key.
   */
  function summaries(snap) {
    if (!snap) return [];
    const reqs = (snap.requirements || []).flatMap((entry) => entry.requirements);
    const untyped = reqs.filter((requirement) => requirement.type === 'undefined').length;
    const openQuestions = (snap.questions || []).filter((q) => q.state !== 'answered').length;
    const inProgress = (snap.phases || []).filter((p) => p.status === 'in_progress').length;
    const entities = snap.database?.entities?.length || 0;
    // Diagrams sit in the section their type answers (ArtefactLine.sectionOf).
    const sectionOf = (kind) => window.ArtefactLine?.sectionOf?.(kind) || 'arquitectura';
    const drawn = (section) => (snap.diagrams || []).filter((entry) => sectionOf(entry.kind) === section);
    const [architecture, data, flows] = [drawn('arquitectura'), drawn('dados'), drawn('workflows')];
    return [
      { key: 'project', icon: 'sparkle', label: 'Propósito', target: 'yourlab/project.md', sub: snap.project?.purpose ? snap.project.purpose.split('\n')[0] : 'Por escrever' },
      { key: 'ideas', icon: 'notes', label: 'Ideias', target: 'yourlab/ideas.md', sub: snap.ideas?.length ? plural(snap.ideas.length, 'ideia', 'ideias') : 'Nenhuma' },
      { key: 'phases', icon: 'plan', label: 'Fases', target: snap.phases?.[0]?.file || '@group:phase', sub: snap.phases?.length ? `${plural(snap.phases.length, 'fase', 'fases')}${inProgress ? ` · ${inProgress} em curso` : ''}` : 'Nenhuma' },
      { key: 'requirements', icon: 'list', label: 'Requisitos', target: '@requisitos', sub: reqs.length ? `${plural(reqs.length, 'requisito', 'requisitos')}${untyped ? ` · ${untyped} por definir` : ''}` : 'Nenhum' },
      { key: 'diagrams', icon: 'branch', label: 'Arquitectura', target: architecture[0]?.file || '@group:diagram', sub: architecture.length ? plural(architecture.length, 'diagrama', 'diagramas') : 'Nenhum' },
      { key: 'database', icon: 'layers', label: 'Dados', target: data[0]?.file || (entities ? 'yourlab/database.md' : '@group:database'), sub: data.length ? plural(data.length, 'diagrama', 'diagramas') : entities ? `${plural(entities, 'entidade', 'entidades')} · texto` : 'Nenhum' },
      { key: 'workflows', icon: 'refresh', label: 'Workflows', target: flows[0]?.file || snap.workflows?.[0]?.file || '@group:workflow', sub: flows.length + (snap.workflows?.length || 0) ? plural(flows.length + snap.workflows.length, 'workflow', 'workflows') : 'Nenhum' },
      { key: 'mockup', icon: 'image', label: 'Mockup', target: snap.mockup?.screens?.length ? `yourlab/mockup/${snap.mockup.entry || snap.mockup.screens[0].file}` : '@group:mockup', sub: snap.mockup?.screens?.length ? plural(snap.mockup.screens.length, 'ecrã', 'ecrãs') : 'Nenhum' },
      { key: 'questions', icon: 'help', label: 'Perguntas', target: 'yourlab/questions.md', sub: snap.questions?.length ? `${plural(snap.questions.length, 'pergunta', 'perguntas')}${openQuestions ? ` · ${openQuestions} em aberto` : ''}` : 'Nenhuma' },
    ];
  }

  /** The exact prompt an answer came from, folded: what was asked is part of the answer. */
  function promptFold(outcome) {
    if (!outcome?.prompt) return '';
    return `
      <details class="av-prompt">
        <summary>Prompt enviado · método ${esc(outcome.promptVersion || 'base')} · ${outcome.prompt.length.toLocaleString('pt-PT')} caracteres</summary>
        <pre class="ios-code">${esc(outcome.prompt)}</pre>
      </details>`;
  }

  window.ArtefactViews = {
    promptFold,
    decisionsBlock,
    render,
    hydrate,
    erDiagramFrom,
    flowchartFrom,
    requirementsOverview,
    requirementTypes,
    findingsBanner,
    summaries,
  };
})();
