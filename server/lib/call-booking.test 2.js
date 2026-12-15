// Booking the free call from the chat, with Digitu's public booking API mocked.
// Run: node --test lib/call-booking.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { bookingTurn, endpoint } = require('./call-booking');

const URL_PAGE = 'https://digitu.pt/marcar/abc123';

function fakeDigitu({ bookStatus = 200 } = {}) {
    const calls = [];
    const impl = async (url, init = {}) => {
        const u = new URL(url);
        calls.push({ path: u.pathname, query: Object.fromEntries(u.searchParams), method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null });
        const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
        if (u.pathname === '/api/marcar' && !init.method) {
            return reply(200, { usavel: true, servicos: [{ id: 's1', nome: 'Destravar uma app parada' }, { id: 's2', nome: 'Construir software à medida' }, { id: 's3', nome: 'Automatizar processos' }, { id: 's4', nome: 'Orientar: diagnóstico e plano' }] });
        }
        if (u.pathname === '/api/marcar/horas') {
            return reply(200, { duracaoMin: 30, dias: { '2026-12-10': ['16:00', '16:30'], '2026-12-07': ['17:00'], '2026-12-08': [], '2026-12-11': ['16:00'], '2026-12-14': ['18:00'] } });
        }
        if (bookStatus !== 200) return reply(bookStatus, { error: 'Essa hora acabou de ficar ocupada.', ocupado: true });
        return reply(200, { ok: true, pendente: false, quando: 'segunda-feira, 7 de dezembro às 17:00', link: 'https://digitu.pt/marcacao/tok' });
    };
    impl.calls = calls;
    return impl;
}

const turnOf = (lead = {}, extra = {}) => ({ reply: 'Combinado.', wantsCall: false, lead: { language: 'pt', name: '', phone: '', email: '', ...lead }, ...extra });

test('endpoint keeps the page code, or the host alone', () => {
    assert.equal(endpoint(URL_PAGE, '/horas').href, 'https://digitu.pt/api/marcar/horas?chave=abc123');
    assert.equal(endpoint('https://yourlab.digitu.pt/marcar').href, 'https://yourlab.digitu.pt/api/marcar');
});

test('wants a call → three free times on three days → pick → name and phone → booked', async () => {
    const fetchImpl = fakeDigitu();
    const session = { turns: [] };
    const opts = { bookingUrl: URL_PAGE, fetchImpl };

    const offered = await bookingTurn(session, 'pode ser, quero falar', turnOf({}, { wantsCall: true }), opts);
    assert.deepEqual(offered.options, ['segunda-feira 07/12, 17:00', 'quinta-feira 10/12, 16:00', 'sexta-feira 11/12, 16:00']);
    assert.match(offered.reply, /^Combinado\. .*30 minutos/);
    assert.equal(fetchImpl.calls[1].query.servico, 's4'); // case unknown yet: Orientar

    const pickTurn = turnOf({ problem: offered.options[0] }); // the scripted path took the tap as the need
    const asked = await bookingTurn(session, offered.options[0], pickTurn, opts);
    assert.equal(pickTurn.lead.problem, '');
    assert.equal(asked.reply, 'Ótimo. Para marcar, diga-me o seu nome e telemóvel.');
    session.turns.push({ user: offered.options[0], assistant: asked.reply });

    const done = await bookingTurn(session, 'Rui Costa, 912 345 678', turnOf({ phone: '912 345 678' }), opts);
    assert.match(done.reply, /^Está marcado: segunda-feira, 7 de dezembro às 17:00\. .*marcacao\/tok/);
    const sent = fetchImpl.calls.at(-1);
    assert.equal(sent.method, 'POST');
    assert.deepEqual(sent.body, { servico: 's4', dia: '2026-12-07', hora: '17:00', nome: 'Rui Costa', telefone: '912 345 678', email: '', membro: 'qualquer' });
    assert.equal(sent.query.chave, 'abc123');

    assert.equal(await bookingTurn(session, 'quero outra chamada', turnOf({}, { wantsCall: true }), opts), null); // once booked, done
});

test('a time taken meanwhile offers new ones; an unanswered ask is not repeated', async () => {
    const session = { turns: [] };
    const opts = { bookingUrl: URL_PAGE, fetchImpl: fakeDigitu({ bookStatus: 409 }) };
    const offered = await bookingTurn(session, 'sim', turnOf({}, { wantsCall: true }), opts);
    const taken = await bookingTurn(session, offered.options[1], turnOf({ name: 'Ana', phone: '912345678' }), opts);
    assert.match(taken.reply, /^Esse horário acabou de ficar ocupado/);
    assert.equal(taken.options.length, 3);

    const other = { turns: [] };
    const offer2 = await bookingTurn(other, 'sim', turnOf({}, { wantsCall: true }), opts);
    const ask = await bookingTurn(other, offer2.options[0], turnOf({ name: 'Ana' }), opts);
    other.turns.push({ user: 'x', assistant: ask.reply });
    assert.equal(await bookingTurn(other, 'quanto custa um site?', turnOf({ name: 'Ana' }), opts), null); // the model answers
    assert.equal(other.pendingSlot, null);
});

test('without a booking page the model reply stands; with Digitu down it says how to reach us', async () => {
    assert.equal(await bookingTurn({}, 'chamada', turnOf({}, { wantsCall: true }), { bookingUrl: '' }), null);
    const down = async () => { throw new Error('ECONNREFUSED'); };
    const out = await bookingTurn({}, 'chamada', turnOf({}, { wantsCall: true }), { bookingUrl: URL_PAGE, fetchImpl: down });
    assert.match(out.reply, /^Combinado\. Agora não consigo mostrar os horários\..*WhatsApp/); // never a bare lead-in
});

test('the call is booked under the site service that fits the case', async () => {
    const fetchImpl = fakeDigitu();
    await bookingTurn({ turns: [] }, 'quero falar', turnOf({ projectType: 'resgate' }, { wantsCall: true }), { bookingUrl: URL_PAGE, fetchImpl });
    assert.equal(fetchImpl.calls[1].query.servico, 's1'); // Destravar
});

test('the scripted chat (no model) books without asking for a need first, and a refusal is respected', async () => {
    const { chatTurn } = require('./website-chat');
    const opts = { bookingUrl: URL_PAGE, fetchImpl: fakeDigitu() };
    const session = { turns: [] };
    const say = async (text) => { // what /api/chat does with one message
        const turn = await chatTurn(session, text, { apiKey: '' });
        const booking = await bookingTurn(session, text, turn, opts);
        if (booking) turn.reply = booking.reply;
        Object.assign(session, { lead: turn.lead, asked: turn.asked, declined: turn.declined });
        session.turns.push({ user: text, assistant: turn.reply });
        return { reply: turn.reply, options: booking ? booking.options : [] };
    };

    const offered = await say('Marcar uma conversa');
    assert.match(offered.reply, /^Pode marcar já/); // no "Qual o melhor email…" in front of the times
    assert.equal(session.lead.problem, '');
    assert.match((await say(offered.options[0])).reply, /nome e telemóvel/);
    assert.match((await say('Nao quero dizer')).reply, /^Sem problema\./);
    assert.equal(session.lead.name, '');
    assert.equal((await say('Agora quero falar')).options.length, 3);
    assert.match((await say('Quero explicar meu problema agora')).reply, /o que (quer resolver|se passa)/);
    assert.equal(session.lead.problem, '');
    await say('As faturas são feitas à mão no Excel');
    assert.equal(session.lead.problem, 'As faturas são feitas à mão no Excel');
});

test('a time typed instead of tapped gets the free times again, and "não tenho telemóvel" is a refusal', async () => {
    const session = { turns: [] };
    const opts = { bookingUrl: URL_PAGE, fetchImpl: fakeDigitu() };
    const offered = await bookingTurn(session, 'sim', turnOf({}, { wantsCall: true }), opts);
    const typed = turnOf({ problem: 'amanhã às 3 da manhã' });
    const again = await bookingTurn(session, 'amanhã às 3 da manhã', typed, opts);
    assert.match(again.reply, /^Só consigo marcar nos horários livres/);
    assert.deepEqual(again.options, offered.options);
    assert.equal(typed.lead.problem, '');
    await bookingTurn(session, offered.options[0], turnOf(), opts);
    assert.match((await bookingTurn(session, 'não tenho telemóvel', turnOf({ name: 'Ana' }), opts)).reply, /^Sem problema/);
    assert.equal(session.pendingSlot, null);
});
