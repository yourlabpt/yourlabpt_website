/**
 * One answer from a model, with the keys configured in Definições da plataforma. Every AI
 * feature on the platform goes through here — no Agent Runtime, no personas. Without `motor`,
 * or with «rapido», it is DeepInfra (OpenAI-compatible); «sonnet» and «opus» go to Claude's
 * Messages API. Which one is chosen elsewhere (lib/motores.js).
 *
 * Returns `{ error, status }` for states the operator can fix (no key), and throws for
 * transport/provider failures so callers can word them.
 */
const llmProviderSettings = require('./llm-provider-settings');
const llmOptions = require('./llm-options');
const motores = require('./motores');

const TIMEOUT_MS = 120000;
const CLAUDE_TIMEOUT_MS = 6 * 60 * 1000;
/** With the two highest efforts it can think for much longer (still under what lib/async-jobs.js waits). */
const CLAUDE_MUITO_MS = 12 * 60 * 1000;

function costOf(model, usage) {
  const seed = llmOptions.SEED_OPTIONS.find((option) => option.model === model);
  if (!seed || !usage) return 0;
  const input = Number(usage.prompt_tokens) || 0;
  const output = Number(usage.completion_tokens) || 0;
  return (input * seed.pricing.inputPer1M + output * seed.pricing.outputPer1M) / 1e6;
}

/**
 * The answer as it comes, event by event: a long one takes minutes, and a connection that stays silent for five is
 * cut on the way. A provider in the tests answers in one piece, and that is read too.
 */
async function lerClaude(response) {
  if (!/event-stream/.test(response.headers?.get?.('content-type') || '')) {
    const b = await response.json();
    return { texto: (Array.isArray(b?.content) ? b.content : []).filter((x) => x?.type === 'text').map((x) => x.text).join(''), parou: b?.stop_reason || '', usage: b?.usage || {} };
  }
  const r = { texto: '', parou: '', usage: {} };
  const decoder = new TextDecoder();
  let resto = '';
  const evento = (bloco) => {
    const dados = bloco.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
    if (!dados) return;
    const e = JSON.parse(dados);
    if (e.type === 'error') throw new Error(`O Claude parou a meio: ${e.error?.message || 'sem dizer porquê'}.`);
    if (e.type === 'message_start') Object.assign(r.usage, e.message?.usage);
    if (e.type === 'content_block_delta' && e.delta?.type === 'text_delta') r.texto += e.delta.text;
    if (e.type === 'message_delta') { r.parou = e.delta?.stop_reason || r.parou; for (const [k, v] of Object.entries(e.usage || {})) if (typeof v === 'number') r.usage[k] = v; }
  };
  for await (const pedaco of response.body) {
    resto += decoder.decode(pedaco, { stream: true });
    const blocos = resto.split(/\r?\n\r?\n/);
    resto = blocos.pop();
    blocos.forEach(evento);
  }
  if (resto.trim()) evento(resto);
  if (!r.parou) throw new Error('A resposta do Claude foi cortada a meio. Tente outra vez.');
  return r;
}
/** Claude thinks before it writes, and the thinking counts for the same limit: it gets room of its own. */
const PARA_PENSAR = { low: 4000, medium: 8000, high: 16000, xhigh: 24000, max: 32000 };
async function completeClaude({ dataDir, prompt, maxTokens, timeoutMs, fetchImpl, modelo, esforco }) {
  const credential = await llmProviderSettings.resolveProviderCredential(dataDir, 'anthropic');
  if (!credential) return { error: 'Falta a chave do Claude. Adicione-a em Definições da plataforma → IA.', status: 409 };
  const response = await fetchImpl(`${credential.apiBaseUrl.replace(/\/+$/, '')}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...llmProviderSettings.PROVIDER_DEFS.anthropic.headers(credential.apiKey) },
    // No temperature: these models set their own. `effort` is what says how much to think.
    body: JSON.stringify({ model: modelo, stream: true, max_tokens: maxTokens + (PARA_PENSAR[esforco] || PARA_PENSAR.medium), output_config: { effort: esforco || 'medium' }, messages: [{ role: 'user', content: prompt }] }),
    signal: AbortSignal.timeout(Math.max(timeoutMs, ['xhigh', 'max'].includes(esforco) ? CLAUDE_MUITO_MS : CLAUDE_TIMEOUT_MS)),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) return { error: `O Claude recusou a chave (${response.status}). Veja-a em Definições, IA.`, status: 409 };
    const reason = await response.json().then((body) => body?.error?.message || '').catch(() => '');
    if (response.status === 404) return { error: `O Claude não conhece o modelo ${modelo}. Mude-o em Definições, IA, «Que modelo faz o quê».`, status: 409 };
    if (response.status === 429 || response.status === 529) return { error: 'O Claude está cheio neste momento. Tente outra vez daqui a um minuto.', status: 503 };
    throw new Error(`O Claude respondeu ${response.status}${reason ? `: ${String(reason).slice(0, 300)}` : ''}.`);
  }
  const { texto, parou, usage } = await lerClaude(response);
  const entra = (Number(usage.input_tokens) || 0) + (Number(usage.cache_creation_input_tokens) || 0) + (Number(usage.cache_read_input_tokens) || 0);
  const sai = Number(usage.output_tokens) || 0;
  if (parou === 'refusal') return { error: 'O Claude não quis responder a este pedido. Escreva-o de outra maneira, ou escolha outro modelo.', status: 422 };
  return {
    text: texto,
    finishReason: ['max_tokens', 'model_context_window_exceeded'].includes(parou) ? 'length' : parou,
    usage: { prompt_tokens: entra, completion_tokens: sai, total_tokens: entra + sai },
    costUsd: motores.custo(modelo, entra, sai),
    model: modelo,
  };
}

async function complete({ dataDir, prompt, maxTokens = 4000, timeoutMs = TIMEOUT_MS, fetchImpl = fetch, motor = '', modelo = '', esforco = '' }) {
  if (motores.MOTORES[motor]?.fornecedor === 'anthropic') return completeClaude({ dataDir, prompt, maxTokens, timeoutMs, fetchImpl, modelo: modelo || motores.MOTORES[motor].modelo, esforco });
  const credential = await llmProviderSettings.resolveProviderCredential(dataDir, 'deepinfra');
  if (!credential) {
    return { error: 'Falta a chave da DeepInfra. Adicione-a em Definições da plataforma → IA.', status: 409 };
  }
  const url = `${credential.apiBaseUrl.replace(/\/+$/, '')}/chat/completions`;
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${credential.apiKey}` },
    body: JSON.stringify({
      model: credential.model,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: maxTokens,
      temperature: 0.2,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    // Never echo an auth failure body — it can carry the key back. Anything else says why.
    if (response.status === 401 || response.status === 403) throw new Error(`DeepInfra rejeitou a chave (${response.status}).`);
    const reason = await response.json().then((body) => body?.error?.message || body?.detail?.error || body?.detail || '').catch(() => '');
    throw new Error(`DeepInfra respondeu ${response.status}${reason ? `: ${String(reason).slice(0, 300)}` : ''}.`);
  }
  const body = await response.json();
  return {
    text: String(body?.choices?.[0]?.message?.content || ''),
    // 'length' means the answer was cut at max_tokens.
    finishReason: String(body?.choices?.[0]?.finish_reason || ''),
    usage: body?.usage || null,
    costUsd: costOf(credential.model, body?.usage),
    model: credential.model,
  };
}

module.exports = { complete, costOf };
