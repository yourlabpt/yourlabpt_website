/**
 * A diagram on the page. `mount` draws it with the platform's own board, in the browser
 * (public/diagram-canvas.js): at once, whatever its size, with the server down or not.
 *
 * «Vista Archify» on that board opens the same diagram in Archify's own page (POST
 * …/archify/render): its reader, with focus, search and routes. It is an option: when it
 * fails it says so and the diagram stays where it was. The page runs in a sandboxed frame
 * with no access to the platform; a few lines of ours follow the theme and tell the
 * platform when a part opens into another diagram.
 */
(function archifyView() {
  const SOURCE = 'yourlab-archify';
  let open = null; // { host, frame, onDrill }

  function bridge() {
    const config = JSON.stringify({ theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light', source: SOURCE }).replace(/</g, '\\u003c');
    return `<script>(function(){var c=${config};document.documentElement.setAttribute('data-theme',c.theme);
function post(m){m.source=c.source;parent.postMessage(m,'*');}
function file(h){var m=String(h||'').match(/([A-Za-z0-9][A-Za-z0-9._-]*[.]html)/);return m?m[1]:'';}
function first(n){try{var l=JSON.parse(n.getAttribute('data-node-drilldowns')||'[]');return l[0]&&l[0].href||'';}catch(_){return '';}}
function stop(e){e.preventDefault();e.stopImmediatePropagation();}
window.addEventListener('click',function(e){if(!e.target||!e.target.closest)return;
var a=e.target.closest('a[data-archify-drilldown],a.semantic-passport-drilldown');
if(a){stop(e);post({kind:'drill',href:file(a.getAttribute('data-archify-authored-href')||a.getAttribute('href'))});return;}
if(e.target.closest('.parent-back-bar button')){stop(e);post({kind:'up'});}},true);
window.addEventListener('dblclick',function(e){var n=e.target&&e.target.closest?e.target.closest('[data-node-drilldowns]'):null;if(!n)return;stop(e);post({kind:'drill',href:file(first(n))});},true);})();</script>`;
  }

  function close() {
    open?.host.remove();
    open = null;
    document.removeEventListener('keydown', keys, true);
  }
  function keys(event) { if (event.key === 'Escape') { event.stopPropagation(); close(); } }

  /** Archify's page over everything, asked for by hand. Never throws. */
  async function openArchify({ projectId, path, content, onDrill }) {
    close();
    const esc = window.IosKit.escapeHtml;
    const host = document.createElement('div');
    host.className = 'av-modal';
    host.innerHTML = `
      <div class="av-modal-card dgc-archify" role="dialog" aria-modal="true" aria-label="Vista Archify">
        <header class="av-modal-head"><h2>Vista Archify</h2><button type="button" class="btn ios-round" data-close aria-label="Fechar">×</button></header>
        <div class="dgc-archify-body"><p class="av-empty">O Archify está a desenhar…</p></div>
      </div>`;
    host.addEventListener('click', (event) => { if (event.target === host || event.target.closest('[data-close]')) close(); });
    document.body.appendChild(host);
    document.addEventListener('keydown', keys, true);
    host.querySelector('[data-close]').focus();
    open = { host, frame: null, onDrill };
    const body = host.querySelector('.dgc-archify-body');
    const refused = (why) => { body.innerHTML = `<div class="av-archify-error"><strong>A vista do Archify não abriu.</strong> O diagrama não mudou: continua a poder vê-lo e editá-lo na plataforma.<p>${esc(why)}</p></div>`; };
    try {
      const result = await window.apiRequest(`/${encodeURIComponent(projectId)}/archify/render`, { method: 'POST', body: { path, content } });
      if (open?.host !== host) return;
      const frame = document.createElement('iframe');
      frame.className = 'av-archify-frame';
      frame.title = 'Diagrama no leitor do Archify';
      frame.setAttribute('sandbox', 'allow-scripts allow-downloads allow-popups');
      const tail = result.html.lastIndexOf('</body>');
      frame.srcdoc = tail < 0 ? result.html + bridge() : `${result.html.slice(0, tail)}${bridge()}${result.html.slice(tail)}`;
      body.replaceChildren(frame);
      open.frame = frame;
    } catch (error) {
      if (open?.host !== host) return;
      // A gateway's HTML page is never shown as it is.
      refused(/<html|<!doctype/i.test(error.message) || [502, 503, 504, 524].includes(error.status) ? 'O servidor demorou demasiado a responder.' : error.message);
    }
  }

  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || data.source !== SOURCE || !open?.frame || event.source !== open.frame.contentWindow) return;
    const { onDrill } = open;
    close();
    onDrill?.({ kind: data.kind === 'up' ? 'up' : 'drill', file: data.kind === 'up' ? '' : window.ArchifyDiagram.fileOfHref(data.href) });
  });

  /** Draws `content` in `host`, or updates what is there. With `editable`, `onChange(text)` gets each change. */
  function mount(host, { projectId, path = '', content = '', onPart = null, onDrill = null, code = true, ...rest } = {}) {
    if (!host) return null;
    const drill = onDrill || window.ArchifyView.onDrill;
    // Marks, insides and the panel of each block, read from the code (public/block-explorer.js).
    const explorer = code && projectId && path && window.BlockExplorer?.host?.canRead() ? window.BlockExplorer.context({ projectId, file: path, editable: Boolean(rest.editable) }) : null;
    const { attach, ...fromCode } = explorer || {};
    const board = window.DiagramCanvas.mount(host, {
      level: /"diagram_type"\s*:\s*"architecture"/.test(content) ? window.ArchifyDiagram.layerOf(path, rest.name || '', 'architecture') : 0,
      ...rest, ...fromCode, key: path, path, text: content, onPart: onPart || window.ArchifyView.onPart, onDrill: drill,
      onArchify: projectId ? () => openArchify({ projectId, path, content, onDrill: drill }) : null,
    });
    attach?.(board);
    return board;
  }

  // The page's defaults for boards mounted without their own (artefact views).
  window.ArchifyView = { mount, onDrill: null, onPart: null };
})();
