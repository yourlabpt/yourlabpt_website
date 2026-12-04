// Lead merge and model-output parsing for the website chat, with DeepInfra mocked.
// Run: node --test lib/website-chat.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const chat = require('./website-chat');

function fakeFetch(content, status = 200) {
    const calls = [];
    const impl = async (url, init) => {
        calls.push({ url, body: JSON.parse(init.body), auth: init.headers.Authorization });
        return { ok: status < 400, status, json: async () => ({ choices: [{ message: { content } }] }) };
    };
    impl.calls = calls;
    return impl;
}

test('parseModelOutput tolerates fences and prose, rejects junk', () => {
    const json = '{"reply":"Olá!","lead":{"name":"Ana"}}';
    assert.deepEqual(chat.parseModelOutput(json), { reply: 'Olá!', lead: { name: 'Ana' } });
    assert.equal(chat.parseModelOutput('```json\n' + json + '\n```').reply, 'Olá!');
    assert.equal(chat.parseModelOutput('Claro: ' + json + ' espero ajudar').lead.name, 'Ana');
    assert.equal(chat.parseModelOutput('sem json aqui'), null);
    assert.equal(chat.parseModelOutput('{"lead":{}}'), null); // no reply = unusable
});

test('mergeLead fills and refreshes, never blanks, validates', () => {
    let lead = chat.mergeLead(chat.emptyLead(), { name: 'Ana', problem: 'faturas à mão', projectType: 'Consolidação' });
    lead = chat.mergeLead(lead, { name: '', email: 'not-an-email', phone: '12', projectType: 'banana', company: 'Padaria Sol' });
    assert.equal(lead.name, 'Ana');
    assert.equal(lead.email, '');
    assert.equal(lead.phone, '');
    assert.equal(lead.projectType, 'consolidacao');
    assert.equal(lead.company, 'Padaria Sol');
    assert.equal(chat.mergeLead(lead, null).name, 'Ana');
});

test('contacts the visitor never typed are dropped', () => {
    const lead = chat.dropUnheardContacts({ email: 'x@y.pt', phone: '912 345 678' }, 'ligue para o 912345678');
    assert.equal(lead.email, '');
    assert.equal(lead.phone, '912 345 678');
});

test('nextMissing: need, then contact, then name, then business', () => {
    const lead = chat.emptyLead();
    assert.equal(chat.nextMissing(lead), 'problem');
    assert.equal(chat.nextMissing({ ...lead, problem: 'x' }), 'contact');
    assert.equal(chat.nextMissing({ ...lead, problem: 'x', phone: '912345678' }), 'name');
    assert.equal(chat.nextMissing({ ...lead, problem: 'x', phone: '9', name: 'Ana' }), 'company');
    assert.equal(chat.nextMissing({ ...lead, problem: 'x', email: 'a@b.pt', name: 'Ana', company: 'Sol' }), 'done');
});

test('chatTurn merges the model lead into the known lead and sends known data', async () => {
    const fetchImpl = fakeFetch(JSON.stringify({
        reply: 'Qual o melhor contacto?',
        lead: { problem: 'marcações no caderno', projectType: 'consolidacao', email: 'invented@x.pt' }
    }));
    const state = { lead: { ...chat.emptyLead(), name: 'Rui' }, turns: [] };
    const out = await chat.chatTurn(state, 'tenho uma barbearia e as marcações estão num caderno', { apiKey: 'k', fetchImpl });
    assert.equal(out.usedFallback, false);
    assert.equal(out.reply, 'Qual o melhor contacto?');
    assert.equal(out.lead.name, 'Rui');
    assert.equal(out.lead.problem, 'marcações no caderno');
    assert.equal(out.lead.email, ''); // invented by the model, not typed
    assert.equal(out.asked, 'contact');
    const sent = fetchImpl.calls[0];
    assert.equal(sent.auth, 'Bearer k');
    assert.match(sent.body.messages[0].content, /KNOWN: \{"name":"Rui"\}/);
    assert.match(sent.body.messages[0].content, /NEXT: problem/);
});

test('chatTurn keeps typed contacts and falls back when the model fails', async () => {
    const state = { lead: { ...chat.emptyLead(), problem: 'app parada' }, turns: [], asked: 'contact' };
    const out = await chat.chatTurn(state, 'o meu email é Ana@Exemplo.pt', { apiKey: 'k', fetchImpl: fakeFetch('', 500) });
    assert.equal(out.usedFallback, true);
    assert.equal(out.lead.email, 'ana@exemplo.pt');
    assert.equal(out.asked, 'name');
    assert.equal(out.reply, 'Obrigado. Como se chama?');
});

test('chatTurn without a key: scripted reply stores the answer to what was asked', async () => {
    const out = await chat.chatTurn({ lead: chat.emptyLead('en'), turns: [], asked: 'problem' }, 'my shop runs on spreadsheets', { apiKey: '' });
    assert.equal(out.usedFallback, true);
    assert.equal(out.lead.problem, 'my shop runs on spreadsheets');
    assert.match(out.reply, /email or phone/);
    const greeting = await chat.chatTurn({ lead: chat.emptyLead(), turns: [], asked: 'problem' }, 'olá', { apiKey: '' });
    assert.equal(greeting.lead.problem, '');
});

test('scripted path: a question is not a need, and a repeated ask changes words', async () => {
    const off = await chat.chatTurn({ lead: chat.emptyLead(), turns: [], asked: 'problem' }, 'qual é a capital da Austrália?', { apiKey: '' });
    assert.equal(off.lead.problem, '');
    assert.match(off.reply, /Por exemplo/);
    const state = { lead: { ...chat.emptyLead(), problem: 'site antigo' }, turns: [], asked: 'contact' };
    const refused = await chat.chatTurn(state, 'prefiro não dar contacto', { apiKey: '' });
    assert.match(refused.reply, /WhatsApp/);
});

test('callModel (also used by the demo generator): needs a key, passes maxTokens', async () => {
    await assert.rejects(chat.callModel({ messages: [], apiKey: '' }), /DEEPINFRA_API_KEY/);
    const fetchImpl = fakeFetch('{"ok":true}');
    const raw = await chat.callModel({ messages: [{ role: 'user', content: 'x' }], apiKey: 'k', maxTokens: 1200, fetchImpl });
    assert.equal(raw, '{"ok":true}');
    assert.equal(fetchImpl.calls[0].body.max_tokens, 1200);
    assert.equal(fetchImpl.calls[0].body.model, 'deepseek-ai/DeepSeek-V4.1-Flash');
});

test('chatTurn times out into the fallback', async () => {
    const slow = (url, init) => new Promise((resolve, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason));
    });
    const out = await chat.chatTurn({ lead: chat.emptyLead(), turns: [] }, 'preciso de ajuda com a faturação', { apiKey: 'k', fetchImpl: slow, timeoutMs: 50 });
    assert.equal(out.usedFallback, true);
    assert.equal(out.error, 'DeepInfra timed out.');
});
