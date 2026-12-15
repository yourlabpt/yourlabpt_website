/**
 * An Archify diagram on the page: the server draws it with Archify (POST …/archify/render)
 * and the page Archify makes is shown as it is, in a sandboxed frame — its own reader:
 * focus, search, routes, zoom levels, export.
 *
 * The frame has no access to the platform (no same-origin). A few lines of ours go in with
 * the page: they follow the platform's theme, mark the parts an AI changed, and tell the
 * platform which part was tapped (postMessage), so the studio edits it the Archify way:
 * tap a part, say what changes.
 */
(function archifyView() {
  const SOURCE = 'yourlab-archify';
  const frames = new Map(); // window → { onPart }

  function theme() {
    return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  }

  // Ours, inside the frame. Kept tiny and free of the platform's code.
  function bridge({ marks = [], embed = false }) {
    const config = JSON.stringify({ marks, embed, theme: theme(), source: SOURCE }).replace(/</g, '\\u003c');
    return `<script>(function(){var c=${config};var html=document.documentElement;
html.setAttribute('data-theme',c.theme);if(c.embed)html.setAttribute('data-embed','true');
if(c.marks.length){var s=document.createElement('style');var sel=c.marks.map(function(id){return '[data-node-id="'+String(id).replace(/["\\\\]/g,'')+'"]'}).join(',');
s.textContent=sel+'{filter:drop-shadow(0 0 5px #d4a72c) drop-shadow(0 0 2px #d4a72c)}';document.head.appendChild(s);}
function post(m){m.source=c.source;parent.postMessage(m,'*');}
function file(h){var m=String(h||'').match(/([A-Za-z0-9][A-Za-z0-9._-]*[.]html)/);return m?m[1]:'';}
function first(n){try{var l=JSON.parse(n.getAttribute('data-node-drilldowns')||'[]');return l[0]&&l[0].href||'';}catch(_){return '';}}
function stop(e){e.preventDefault();e.stopImmediatePropagation();}
window.addEventListener('click',function(e){var t=e.target&&e.target.closest;if(!t)return;
var a=e.target.closest('a[data-archify-drilldown],a.semantic-passport-drilldown');
if(a){stop(e);post({kind:'drill',href:file(a.getAttribute('data-archify-authored-href')||a.getAttribute('href'))});return;}
if(e.target.closest('.parent-back-bar button')){stop(e);post({kind:'up'});return;}
var n=e.target.closest('[data-node-drilldowns]');if(n&&(e.ctrlKey||e.metaKey)){stop(e);post({kind:'drill',href:file(first(n))});}},true);
window.addEventListener('dblclick',function(e){var n=e.target&&e.target.closest?e.target.closest('[data-node-drilldowns]'):null;if(!n)return;stop(e);post({kind:'drill',href:file(first(n))});},true);
document.addEventListener('click',function(e){var t=e.target&&e.target.closest?e.target.closest('[data-node-id],[data-edge-id]'):null;if(!t)return;
var d=t.dataset;parent.postMessage(d.nodeId?{source:c.source,kind:'node',id:d.nodeId,label:d.nodeLabel||d.nodeId}
:{source:c.source,kind:'edge',id:d.edgeId||'',from:d.edgeFrom||'',to:d.edgeTo||'',label:d.edgeLabel||''},'*');},true);})();</script>`;
  }

  function withBridge(html, options) {
    const tail = html.lastIndexOf('</body>');
    return tail < 0 ? html + bridge(options) : `${html.slice(0, tail)}${bridge(options)}${html.slice(tail)}`;
  }

  function esc(value) { return window.IosKit?.escapeHtml?.(value) ?? String(value); }

  function problems(diagnostics = []) {
    return diagnostics.map((entry) => `<li><strong>${esc(entry.where || entry.code)}</strong> ${esc(entry.message)}${entry.fixes?.length ? ` <em>— ${esc(entry.fixes.join('; '))}</em>` : ''}</li>`).join('');
  }

  // One request per diagram text in flight; typing fast asks once.
  const inflight = new Map();
  function draw(projectId, body) {
    const key = `${projectId}\u0000${body.path || ''}\u0000${body.content ?? ''}`;
    if (!inflight.has(key)) {
      inflight.set(key, window.apiRequest(`/${encodeURIComponent(projectId)}/archify/render`, { method: 'POST', body })
        // A gateway page (Cloudflare 524, an HTML error) is never shown as it is: say what happened.
        .catch((error) => ({ ok: false, diagnostics: error.payload?.diagnostics || [{ code: 'render', message: /<html|<!doctype/i.test(error.message) || [502, 503, 504, 524].includes(error.status)
          ? 'O servidor demorou demasiado a desenhar este diagrama e o pedido foi cortado. Tente de novo daqui a pouco; se voltar a acontecer, divida-o em camadas ou use «Fixar as posições».'
          : error.message }] }))
        .finally(() => setTimeout(() => inflight.delete(key), 0)));
    }
    return inflight.get(key);
  }

  /**
   * Draws into `host`. `content` (a draft) wins over `path` (the saved file). `onPart`
   * gets { kind, id, label } when a part is tapped. A refusal keeps the last drawing,
   * dimmed, with Archify's diagnostics beside it.
   */
  async function mount(host, { projectId, path = '', content = null, marks = [], embed = false, onPart = null, onDrill = null, tall = false } = {}) {
    if (!host || !projectId) return null;
    const seq = String(Date.now() + Math.random());
    host.dataset.archifySeq = seq;
    host.classList.add('av-archify');
    if (!host.querySelector('iframe')) {
      host.innerHTML = '<p class="av-empty">O Archify está a desenhar…</p>';
      // A big diagram's first drawing takes a while; after that it is kept and opens at once.
      setTimeout(() => {
        const waiting = host.dataset.archifySeq === seq && host.querySelector('.av-empty');
        if (waiting) waiting.textContent = 'O Archify está a arrumar este diagrama pela primeira vez: pode levar um minuto. Depois fica guardado e abre num instante.';
      }, 3000);
    }
    const result = await draw(projectId, content === null ? { path } : { path, content });
    if (host.dataset.archifySeq !== seq) return null;
    const note = host.querySelector('.av-archify-error');
    if (!result?.ok || !result.html) {
      const list = `<div class="av-archify-error"><strong>O Archify não consegue desenhar isto:</strong><ul>${problems(result?.diagnostics)}</ul></div>`;
      const frame = host.querySelector('iframe');
      if (frame) {
        frame.classList.add('is-stale');
        if (note) note.outerHTML = list; else host.insertAdjacentHTML('afterbegin', list);
      } else {
        host.innerHTML = list;
      }
      return result;
    }
    note?.remove();
    const frame = document.createElement('iframe');
    frame.className = `av-archify-frame${tall ? ' is-tall' : ''}`;
    frame.title = 'Diagrama (Archify)';
    // Scripts run (it is Archify's reader); nothing else of the platform is reachable.
    frame.setAttribute('sandbox', 'allow-scripts allow-downloads allow-popups');
    frame.srcdoc = withBridge(result.html, { marks, embed });
    const old = host.querySelector('iframe');
    if (old) { frames.delete(old.contentWindow); old.replaceWith(frame); } else { host.innerHTML = ''; host.appendChild(frame); }
    const warnings = (result.diagnostics || []).filter((entry) => entry.severity === 'warning' && /^repository-evidence\//.test(entry.code));
    host.querySelector('.av-archify-warn')?.remove();
    if (warnings.length) host.insertAdjacentHTML('beforeend', `<p class="av-archify-warn">${esc(warnings.map((entry) => entry.message).join(' · '))}</p>`);
    frame.addEventListener('load', () => frames.set(frame.contentWindow, { onPart, onDrill, path }), { once: true });
    return result;
  }

  window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || data.source !== SOURCE) return;
    const entry = frames.get(event.source);
    // A part opening into another diagram (Archify's drilldowns), or its Back control.
    if (data.kind === 'drill' || data.kind === 'up') {
      const handler = entry?.onDrill || window.ArchifyView.onDrill;
      handler?.({ kind: data.kind, file: data.kind === 'drill' ? window.ArchifyDiagram?.fileOfHref(data.href) || '' : '' });
      return;
    }
    // A frame mounted without its own handler (an artefact view) uses the page's: the part's links.
    const onPart = entry?.onPart || window.ArchifyView.onPart;
    if (onPart) onPart({ kind: data.kind, id: String(data.id || ''), label: String(data.label || ''), from: data.from || '', to: data.to || '', path: entry?.path || '' });
  });

  // `onDrill` is the page's default for frames mounted without one (artefact views).
  window.ArchifyView = { mount, onDrill: null, onPart: null };
})();
