/**
 * Website chat (yourlabpt.com): one visitor turn → one short reply + the partial lead.
 *
 * Each turn goes to DeepInfra (OpenAI-compatible chat completions), server-side only:
 * the key comes from DEEPINFRA_API_KEY and never reaches the browser. The model answers
 * in free form and returns the lead fields it heard; this module merges them so nothing
 * already captured is lost. When the call fails or is slow, a scripted reply asks for
 * the next missing field instead — the visitor always gets an answer.
 */

const LEAD_FIELDS = ['name', 'email', 'phone', 'company', 'problem', 'projectType', 'urgencyLevel', 'budgetRange'];
const PROJECT_TYPES = ['ideia', 'resgate', 'consolidacao'];

const DEFAULTS = {
    baseUrl: 'https://api.deepinfra.com/v1/openai',
    model: 'deepseek-ai/DeepSeek-V4.1-Flash',
    timeoutMs: 12000
};

function emptyLead(language = 'pt') {
    const lead = { language: language === 'en' ? 'en' : 'pt' };
    LEAD_FIELDS.forEach((field) => { lead[field] = ''; });
    return lead;
}

function clean(value, max = 300) {
    return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, max) : '';
}

function findEmail(text) {
    const match = String(text || '').match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}/);
    return match ? match[0].toLowerCase() : '';
}

function findPhone(text) {
    const match = String(text || '').match(/\+?\d[\d\s().-]{6,}\d/);
    if (!match) return '';
    const digits = match[0].replace(/\D/g, '');
    return digits.length >= 9 && digits.length <= 15 ? match[0].trim() : '';
}

function normalizeType(value) {
    const text = clean(value, 40).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    return PROJECT_TYPES.find((type) => text.startsWith(type.slice(0, 6))) || '';
}

/** Fills empty fields and refreshes known ones with non-empty values; never blanks a field. */
function mergeLead(base, incoming) {
    const next = { ...base };
    if (!incoming || typeof incoming !== 'object') return next;
    LEAD_FIELDS.forEach((field) => {
        let value = clean(incoming[field], field === 'problem' ? 600 : 160);
        if (field === 'email') value = findEmail(value);
        if (field === 'phone') value = findPhone(value);
        if (field === 'projectType') value = normalizeType(value);
        if (value) next[field] = value;
    });
    return next;
}

/** The model must not invent contacts: keep an email/phone only if the visitor typed it. */
function dropUnheardContacts(lead, visitorText) {
    const said = String(visitorText || '').toLowerCase();
    const saidDigits = said.replace(/\D/g, '');
    const out = { ...lead };
    if (out.email && !said.includes(out.email.toLowerCase())) out.email = '';
    if (out.phone && !saidDigits.includes(out.phone.replace(/\D/g, ''))) out.phone = '';
    return out;
}

/** What to ask next: the need, then a way to reply (contact first once there is intent), then name, then business. */
function nextMissing(lead) {
    if (!lead.problem) return 'problem';
    if (!lead.email && !lead.phone) return 'contact';
    if (!lead.name) return 'name';
    if (!lead.company) return 'company';
    return 'done';
}

const FALLBACK = {
    pt: {
        problem: 'Conte-me em poucas palavras o que quer resolver no seu negócio.',
        contact: 'Percebido. Qual o melhor email ou telemóvel para lhe respondermos?',
        name: 'Obrigado. Como se chama?',
        company: 'E qual é o nome do seu negócio?',
        done: 'Ficou tudo registado. Uma pessoa da equipa responde-lhe diretamente.',
        again: {
            problem: 'Diga-me só o que se passa no negócio. Por exemplo: marcações, faturas, stock ou uma app que parou.',
            contact: 'Sem problema. Pode falar connosco pelo WhatsApp +351 927 319 412, ou deixar aqui um email ou telemóvel.'
        }
    },
    en: {
        problem: 'Tell me in a few words what you want to solve in your business.',
        contact: 'Got it. What is the best email or phone number to reply to you?',
        name: 'Thanks. What is your name?',
        company: 'And what is your business called?',
        done: 'All noted. Someone from the team will reply to you directly.',
        again: {
            problem: 'Just tell me what is going on in the business. For example: bookings, invoices, stock or an app that stopped working.',
            contact: 'No problem. You can reach us on WhatsApp +351 927 319 412, or leave an email or phone number here.'
        }
    }
};

/** A repeated ask gets other words; for contact, those offer the WhatsApp way out. */
function fallbackReply(lead, askedBefore) {
    const copy = FALLBACK[lead.language === 'en' ? 'en' : 'pt'];
    const next = nextMissing(lead);
    return (next === askedBefore && copy.again[next]) || copy[next];
}

const SYSTEM_PROMPT = `You are the website assistant of YourLab (yourlabpt.com), a small software studio in Portugal that turns messy business processes into simple systems. Your only job: understand what the visitor needs and get a way to contact them, so the founder, Túlio, can reply personally.

Facts you may state. Nothing else: never invent prices, deadlines, clients, cases or features.
- The first call is free and without commitment. If building does not make sense, we say so.
- Closed budget agreed before any work starts. Projects are usually four figures; consulting from 200 €. There is no price list.
- First usable version in 4 to 6 weeks.
- The client owns the system and the code.
- Three kinds of work: ideia (build something new from an idea), resgate (an app built with AI tools or by someone else that is stuck, broken or never went live), consolidacao (work scattered across Excel, WhatsApp, email or paper brought into one system).
- Direct contact: WhatsApp +351 927 319 412.
For anything else, say Túlio answers it on the free call.

How to reply:
- European Portuguese (pt-PT, "você", never Brazilian forms) unless the visitor writes in another language; then reply in theirs.
- Match the visitor's length. A short message gets one short sentence before your question. Never more than 3 sentences. No lists, no emojis, no markdown.
- End with exactly one question, about the field given as NEXT. Never ask for something in KNOWN.
- Once you roughly know what they need, ask for an email or phone. If they refuse, accept it, give the WhatsApp number and keep helping briefly.
- Off-topic messages get a few friendly words, then steer back to their business.
- If asked whether you are a person: you are YourLab's automatic assistant; a person replies afterwards.
- When NEXT is done, thank them and say a person from the team will reply directly. No question needed.

Output only a JSON object, nothing around it:
{"reply":"...","lead":{"name":"","email":"","phone":"","company":"","problem":"","projectType":"","urgencyLevel":"","budgetRange":""}}
In "lead", put only what the visitor actually said in this conversation; empty string otherwise. "problem" = what they need, one short sentence. "projectType" = ideia, resgate or consolidacao, only when clear. "urgencyLevel" and "budgetRange" only if they mentioned them.`;

/** Model text → object: tolerates ```json fences and prose around the JSON. */
function parseModelOutput(text) {
    const raw = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    const candidates = [raw];
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start >= 0 && end > start) candidates.push(raw.slice(start, end + 1));
    for (const candidate of candidates) {
        try {
            const parsed = JSON.parse(candidate);
            const reply = clean(parsed && parsed.reply, 700);
            if (reply) return { reply, lead: parsed.lead && typeof parsed.lead === 'object' ? parsed.lead : {} };
        } catch (_) { /* next candidate */ }
    }
    return null;
}

/**
 * One JSON-mode chat completion on DeepInfra. Also used by the Digitalize Portugal
 * demo generator (server.js, generateDemoCopy). Defaults come from env.
 */
async function callModel({
    messages,
    apiKey = process.env.DEEPINFRA_API_KEY,
    baseUrl = process.env.DEEPINFRA_BASE_URL || DEFAULTS.baseUrl,
    model = process.env.DEEPINFRA_MODEL || DEFAULTS.model,
    timeoutMs = Number(process.env.DEEPINFRA_TIMEOUT_MS) || DEFAULTS.timeoutMs,
    maxTokens = 300,
    fetchImpl = fetch
}) {
    if (!apiKey) throw new Error('DEEPINFRA_API_KEY is not set.');
    const response = await fetchImpl(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature: 0.4, response_format: { type: 'json_object' } }),
        signal: AbortSignal.timeout(timeoutMs)
    });
    // Never echo the body of an auth failure: it can carry the key back.
    if (!response.ok) throw new Error(`DeepInfra HTTP ${response.status}`);
    const body = await response.json();
    return String(body?.choices?.[0]?.message?.content || '');
}

/**
 * One visitor turn.
 * @param state  { lead, turns: [{ user, assistant }], asked }  — kept by the caller between turns
 * @param message the visitor's text
 * @param options { apiKey, baseUrl, model, timeoutMs, fetchImpl } — tests pass a fake fetchImpl
 * @returns { reply, lead, asked, usedFallback, error }
 */
async function chatTurn(state, message, options = {}) {
    const text = clean(message, 1000);
    const visitorText = [...(state.turns || []).map((turn) => turn.user), text].join('\n');
    // Contacts typed by the visitor are kept even if the model call fails.
    let lead = mergeLead(state.lead || emptyLead(), { email: findEmail(text), phone: findPhone(text) });

    const apiKey = options.apiKey !== undefined ? options.apiKey : process.env.DEEPINFRA_API_KEY;
    let parsed = null;
    let error = '';
    if (apiKey) {
        const known = Object.fromEntries(LEAD_FIELDS.filter((field) => lead[field]).map((field) => [field, lead[field]]));
        const messages = [
            { role: 'system', content: `${SYSTEM_PROMPT}\n\nKNOWN: ${JSON.stringify(known)}\nNEXT: ${nextMissing(lead)}\nSite language: ${lead.language}` },
            ...(state.turns || []).slice(-10).flatMap((turn) => [
                { role: 'user', content: turn.user },
                { role: 'assistant', content: turn.assistant }
            ]),
            { role: 'user', content: text }
        ];
        try {
            // Only the options a caller actually set; callModel fills the rest from env.
            const set = Object.fromEntries(['baseUrl', 'model', 'timeoutMs', 'fetchImpl']
                .filter((key) => options[key]).map((key) => [key, options[key]]));
            parsed = parseModelOutput(await callModel({ messages, apiKey, ...set }));
            if (!parsed) error = 'Model reply was not valid JSON.';
        } catch (err) {
            error = err.name === 'TimeoutError' || err.name === 'AbortError' ? 'DeepInfra timed out.' : err.message;
        }
    } else {
        error = 'DEEPINFRA_API_KEY is not set.';
    }

    if (parsed) {
        lead = mergeLead(lead, dropUnheardContacts(parsed.lead, visitorText));
        return { reply: parsed.reply, lead, asked: nextMissing(lead), usedFallback: false, error: '' };
    }

    // Scripted path: whatever the visitor wrote answers the question we asked last.
    const asked = state.asked || 'problem';
    // "olá" or "qual é a capital da Austrália?" is not a need.
    const looksLikeAnswer = asked !== 'problem' || (text.split(' ').length >= 3 && !text.endsWith('?'));
    if (['problem', 'name', 'company'].includes(asked) && looksLikeAnswer && !lead[asked] && !findEmail(text) && !findPhone(text)) {
        lead = mergeLead(lead, { [asked]: text });
    }
    return { reply: fallbackReply(lead, asked), lead, asked: nextMissing(lead), usedFallback: true, error };
}

module.exports = { chatTurn, callModel, emptyLead, mergeLead, parseModelOutput, nextMissing, dropUnheardContacts, findEmail, findPhone, LEAD_FIELDS };
