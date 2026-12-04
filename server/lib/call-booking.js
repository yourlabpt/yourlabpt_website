/**
 * Books the free first call from the website chat, on the spot.
 *
 * It uses YourLab's own Digitu booking page (YOURLAB_BOOKING_URL, e.g.
 * https://digitu.pt/marcar/<código> or https://<nome>.digitu.pt/marcar) through
 * the page's public API — the same calls the page makes — so the times offered
 * are the real free ones in YourLab's agenda and Google Calendar, and a booking
 * lands there with the owner's alert. Digitu is reached over HTTP only; no code
 * is shared with that repo.
 *
 * The flow: the visitor wants a call → three times on different days, as buttons
 * → a tap picks one → name and phone (Digitu needs both) → booked.
 */

// The booking page offers the site's four services, each a 30-minute call. The call is booked
// under the one that fits the visitor's case; unknown → Orientar. A page without them falls back
// to "Primeira conversa", then to its first service: a call is a call.
const SERVICE_BY_TYPE = { resgate: 'Destravar', ideia: 'Construir', consolidacao: 'Automatizar' };
const DEFAULT_SERVICE = 'Orientar';
// YourLab's own booking page in Digitu (public). YOURLAB_BOOKING_URL overrides it; set it empty to switch booking off.
const DEFAULT_URL = 'https://yourlab.digitu.pt/marcar';
const bookingUrlFromEnv = () => (process.env.YOURLAB_BOOKING_URL !== undefined ? process.env.YOURLAB_BOOKING_URL : DEFAULT_URL);

const COPY = {
    pt: {
        offer: (min) => `Pode marcar já uma conversa grátis${min ? ` de ${min} minutos` : ''} com a equipa. Escolha um horário:`,
        none: 'De momento não tenho horários livres online. A equipa responde pelo WhatsApp +351 935 262 760.',
        unavailable: 'Agora não consigo mostrar os horários. Deixe aqui o seu email ou telemóvel e a equipa marca consigo, ou fale pelo WhatsApp +351 935 262 760.',
        taken: 'Esse horário acabou de ficar ocupado. Tenho estes:',
        pickOne: 'Só consigo marcar nos horários livres. Escolha um destes:',
        needBoth: 'Ótimo. Para marcar, diga-me o seu nome e telemóvel.',
        needName: 'Ótimo. E o seu nome?',
        needPhone: 'Ótimo. Qual o telemóvel para lhe ligarmos?',
        declined: 'Sem problema. Sem nome e telemóvel não consigo reservar a hora, mas pode contar-me aqui o que se passa no seu negócio, ou falar com a equipa pelo WhatsApp +351 935 262 760.',
        booked: (r) => `${r.pendente ? 'Fica reservado' : 'Está marcado'}: ${r.quando}.${r.pendente ? ' A equipa confirma em breve.' : ''} Para mudar ou cancelar: ${r.link}`,
        failed: 'Não consegui marcar agora. A equipa responde pelo WhatsApp +351 935 262 760.'
    },
    en: {
        offer: (min) => `You can book a free${min ? ` ${min}-minute` : ''} call with the team right now. Pick a time:`,
        none: 'There are no free times online right now. The team answers on WhatsApp +351 935 262 760.',
        unavailable: "I can't show the free times right now. Leave your email or phone here and the team will set it up with you, or message us on WhatsApp +351 935 262 760.",
        taken: 'That time was just taken. These are free:',
        pickOne: 'I can only book the free times. Pick one of these:',
        needBoth: 'Great. To book it, tell me your name and phone number.',
        needName: 'Great. And your name?',
        needPhone: 'Great. What phone number should we call?',
        declined: "No problem. Without a name and phone I can't hold the time, but you can tell me here what is going on in your business, or message the team on WhatsApp +351 935 262 760.",
        booked: (r) => `${r.pendente ? 'Reserved' : 'Booked'}: ${r.quando}.${r.pendente ? ' The team will confirm shortly.' : ''} To change or cancel: ${r.link}`,
        failed: "I couldn't book it right now. The team answers on WhatsApp +351 935 262 760."
    }
};

const { DECLINE } = require('./website-chat');
// "amanhã às 3", "sexta de manhã", "10h": a time typed instead of tapped.
const TIME_WORDS = /(\b\d{1,2}\s*(h|horas|am|pm)\b|\b\d{1,2}:\d{2}|\bamanh[aã]|\bhoje\b|\bsegunda|\bter[cç]a|\bquarta|\bquinta|\bsexta|\bs[aá]bado|\bdomingo|\bmanh[aã]|\btarde\b|\bnoite\b|\b(tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|afternoon|evening)\b)/i;
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** /api/marcar{path} on the page's host, with the page's code when the link carries one. */
function endpoint(bookingUrl, path = '') {
    const page = new URL(bookingUrl);
    const api = new URL(`/api/marcar${path}`, page.origin);
    const code = page.pathname.match(/\/marcar\/([^/]+)/);
    if (code) api.searchParams.set('chave', decodeURIComponent(code[1]));
    return api;
}

async function request(fetchImpl, url, init = {}) {
    const response = await fetchImpl(url, {
        ...init,
        headers: init.body ? { 'Content-Type': 'application/json' } : {},
        signal: AbortSignal.timeout(8000)
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(body.error || `Digitu HTTP ${response.status}`), { status: response.status });
    return body;
}

/** «quinta-feira 10/12, 16:00» — the day key is the business's own day. */
function label(dia, hora, language) {
    const date = new Date(`${dia}T12:00:00Z`);
    const weekday = date.toLocaleDateString(language === 'en' ? 'en-GB' : 'pt-PT', { weekday: 'long', timeZone: 'UTC' });
    return `${weekday} ${dia.slice(8, 10)}/${dia.slice(5, 7)}, ${hora}`;
}

/** Three free starts on three different days (the first of each), like Digitu's own assistant offers. */
async function freeSlots({ bookingUrl, service = DEFAULT_SERVICE, language = 'pt', count = 3, fetchImpl = fetch }) {
    const page = await request(fetchImpl, endpoint(bookingUrl));
    if (!page.usavel) throw new Error('The booking page is not taking bookings.');
    const services = page.servicos || [];
    const found = services.find((s) => norm(s.nome).startsWith(norm(service)))
        || services.find((s) => norm(s.nome) === 'primeira conversa')
        || services[0];
    if (!found) throw new Error('The booking page has no services.');
    const url = endpoint(bookingUrl, '/horas');
    url.searchParams.set('servico', found.id);
    url.searchParams.set('membro', 'qualquer');
    const hours = await request(fetchImpl, url);
    const slots = Object.keys(hours.dias || {}).sort()
        .filter((dia) => (hours.dias[dia] || []).length)
        .slice(0, count)
        .map((dia) => ({ servico: found.id, dia, hora: hours.dias[dia][0], label: label(dia, hours.dias[dia][0], language) }));
    return { slots, minutes: hours.duracaoMin || 0 };
}

function book({ bookingUrl, slot, name, phone, email = '', fetchImpl = fetch }) {
    return request(fetchImpl, endpoint(bookingUrl), {
        method: 'POST',
        body: JSON.stringify({ servico: slot.servico, dia: slot.dia, hora: slot.hora, nome: name, telefone: phone, email, membro: 'qualquer' })
    });
}

/**
 * The booking part of one chat turn, after the model's turn. Returns null when it has
 * nothing to add, else { reply, options } to show instead. Keeps its state on the session:
 * slots (offered), pendingSlot (picked, waiting for name/phone), booked (done).
 */
async function bookingTurn(session, message, turn, {
    bookingUrl = bookingUrlFromEnv(),
    service = process.env.YOURLAB_BOOKING_SERVICE || SERVICE_BY_TYPE[turn.lead.projectType] || DEFAULT_SERVICE,
    fetchImpl = fetch
} = {}) {
    if (!bookingUrl || session.booked) return null;
    const language = turn.lead.language === 'en' ? 'en' : 'pt';
    const copy = COPY[language];
    const offer = async (intro) => {
        try {
            const { slots, minutes } = await freeSlots({ bookingUrl, service, language, fetchImpl });
            session.slots = slots;
            if (!slots.length) return { reply: [intro, copy.none].filter(Boolean).join(' '), options: [] };
            return { reply: [intro, intro === copy.taken ? '' : copy.offer(minutes)].filter(Boolean).join(' '), options: slots.map((s) => s.label) };
        } catch (err) {
            console.warn(`Call booking: no slots (${err.message})`);
            // The visitor asked for a call: never leave them with a bare "Combinado.".
            return { reply: [intro === copy.taken ? '' : intro, copy.unavailable].filter(Boolean).join(' '), options: [] };
        }
    };

    const picked = (session.slots || []).find((slot) => norm(message).includes(norm(slot.label)));
    const typedTime = !picked && !session.pendingSlot && (session.slots || []).length && !turn.wantsCall && TIME_WORDS.test(message);
    // The scripted path takes any sentence as the need; a time, tapped or typed, is not one.
    if ((picked || typedTime) && turn.lead.problem === message.trim()) turn.lead.problem = (session.lead && session.lead.problem) || '';
    if (picked) session.pendingSlot = picked;
    if (typedTime) return { reply: copy.pickOne, options: session.slots.map((s) => s.label) };
    const slot = session.pendingSlot;

    const refused = turn.declinedNow !== undefined ? turn.declinedNow : DECLINE.test(message);
    if (slot && !picked && refused && !turn.lead.phone) {
        // "Não quero dizer": not a name. Let the slot go and say what still works;
        // the model already said it in its own words.
        session.pendingSlot = null;
        session.bookingDeclined = true;
        return { reply: turn.usedFallback === false ? turn.reply : copy.declined, options: [] };
    }

    if (slot) {
        // We just asked for the name: a short line without contacts is the name.
        const rest = message.replace(/[\w.+-]+@[\w.-]+/g, '').replace(/\+?\d[\d\s().-]{6,}\d/g, '').replace(/[,;.]/g, ' ').trim();
        if (!picked && !turn.lead.name && rest && rest.split(/\s+/).length <= 4 && !/^(sim|n[aã]o|ok|yes|no)$/i.test(rest)) {
            turn.lead.name = rest.slice(0, 80);
        }
        const { name, phone, email } = turn.lead;
        if (!name || !phone) {
            const ask = !name && !phone ? copy.needBoth : !phone ? copy.needPhone : copy.needName;
            const lastReply = (session.turns || []).length ? session.turns[session.turns.length - 1].assistant : '';
            // Asked once and not answered: let the conversation go on instead of asking again.
            if (lastReply === ask) { session.pendingSlot = null; return null; }
            return { reply: ask, options: [] };
        }
        try {
            session.booked = await book({ bookingUrl, slot, name, phone, email, fetchImpl });
            session.pendingSlot = null;
            session.slots = [];
            return { reply: copy.booked(session.booked), options: [] };
        } catch (err) {
            session.pendingSlot = null;
            if (err.status === 409) return (await offer(copy.taken)) || { reply: copy.failed, options: [] };
            console.warn(`Call booking failed (${err.message})`);
            return { reply: copy.failed, options: [] };
        }
    }

    // The scripted reply asks for the next field; in front of the times it only confuses.
    if (turn.wantsCall) {
        session.bookingDeclined = false;
        return offer(turn.usedFallback ? '' : turn.reply);
    }
    return null;
}

module.exports = { bookingTurn, freeSlots, book, endpoint, label, bookingUrlFromEnv };
