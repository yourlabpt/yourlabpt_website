// ===== Internationalization (i18n) =====
const SUPPORTED_LANGS = ['pt', 'en'];

// A shared link wins over a stored choice, and a first-time visitor gets the
// language their browser asks for rather than always landing on Portuguese.
function resolveInitialLang() {
    const fromUrl = new URLSearchParams(window.location.search).get('lang');
    if (SUPPORTED_LANGS.includes(fromUrl)) return fromUrl;

    const stored = localStorage.getItem('yourlab_lang_v2');
    if (SUPPORTED_LANGS.includes(stored)) return stored;

    const preferred = navigator.languages || [navigator.language || ''];
    return preferred.some((tag) => String(tag).toLowerCase().startsWith('pt')) ? 'pt' : 'en';
}

let currentLang = resolveInitialLang();

const translations = {
    pt: {
        pageTitle: 'YourLab — Engenharia de software e consultoria digital',
        metaDescription: 'A IA constrói em minutos. O valor, só você conhece. Damos estrutura e direção ao que a sua empresa precisa de construir. Primeira conversa gratuita.',

        homeLabel: 'YourLab, voltar ao início',
        pagesLabel: 'Páginas',
        goToPage: 'Ir para a página',
        langLabel: 'Mudar para inglês',
        next: 'Seguinte',
        backToStart: 'Voltar ao início',
        bookCall: 'Marcar conversa',
        techDetails: 'Detalhes técnicos',
        talkAbout: 'Falar sobre isto',

        heroEyebrow: 'YourLab · Engenharia de software',
        heroA: 'A IA constrói em minutos.',
        heroB: 'O valor, só você conhece.',
        heroSub: 'Damos estrutura e direção ao que a sua empresa precisa de construir.',

        startEyebrow: 'O ponto de partida',
        startA: 'Começou com tudo.',
        startB: 'Agora está preso.',
        start1: 'A app está quase pronta, mas não funciona.',
        start2: 'O código virou um emaranhado.',
        start3: 'Horas perdidas em tarefas repetidas.',
        start4: 'Não sabe por onde começar.',

        truthEyebrow: 'A verdade sobre a IA',
        truthA: 'A IA escreve código.',
        truthB: 'Não sabe porquê.',
        truthBody: 'Não sabe que o telefone toca quando está de mãos ocupadas, que há um caderno que só uma pessoa entende, ou o que fica por resolver depois de fechar. Conte-nos como é o seu dia. Criamos o sistema à volta do seu negócio, sem forçar uma solução.',

        s1Eyebrow: 'Serviço 01 · Destravar',
        s1A: 'Começou no Claude Code?',
        s1B: 'Nós terminamos.',
        s1Body: 'Aproveitamos o que já fez e pomos tudo a funcionar.',
        s1D1: 'Revisão do código existente',
        s1D2: 'Reorganização em módulos claros',
        s1D3: 'Testes, erros e segurança',
        s1D4: 'Publicação e monitorização',

        s2Eyebrow: 'Serviço 02 · Construir',
        s2A: 'Software feito',
        s2B: 'à sua medida.',
        s2Body: 'Apps, portais e sistemas internos desenhados à volta do seu negócio.',
        s2D1: 'Arquitetura pensada para crescer',
        s2D2: 'Design de interface e experiência',
        s2D3: 'Integrações: faturação, CRM, pagamentos',
        s2D4: 'Código documentado e modular',

        s3Eyebrow: 'Serviço 03 · Automatizar',
        s3A: 'Menos repetição.',
        s3B: 'Mais tempo.',
        s3Body: 'Chatbots, redes sociais e processos a trabalhar sozinhos.',
        s3D1: 'Chatbots para WhatsApp, Instagram e site',
        s3D2: 'Integrações por API e webhooks',
        s3D3: 'Conteúdo e agendamento nas redes',
        s3D4: 'Alertas e registos de tudo o que acontece',

        s4Eyebrow: 'Serviço 04 · Orientar',
        s4A: 'Não sabe por onde começar?',
        s4B: 'Começamos juntos.',
        s4Body: 'Um olhar honesto sobre onde o digital compensa e onde não.',
        s4D1: 'Diagnóstico de processos e ferramentas',
        s4D2: 'Prioridades por impacto e esforço',
        s4D3: 'Tecnologia sem dependências inúteis',
        s4D4: 'Plano de execução por fases',

        howEyebrow: 'Como trabalhamos',
        howA: 'Primeiro entender.',
        howB: 'Depois construir.',
        how1: 'Conversa',
        how1Body: 'Ouvimos onde está preso.',
        how2: 'Diagnóstico',
        how2Body: 'Entramos no seu dia a dia.',
        how3: 'Plano',
        how3Body: 'Claro, por fases, com prioridades.',
        how4: 'Execução',
        how4Body: 'Construímos e acompanhamos.',

        whyEyebrow: 'Porquê a YourLab',
        whyA: 'A IA dá velocidade.',
        whyB: 'Nós damos direção.',
        why1: 'Arquitetura sólida',
        why1Body: 'Estrutura antes do código.',
        why2: 'Feito para crescer',
        why2Body: 'Modular, sem recomeçar do zero.',
        why3: 'Negócio primeiro',
        why3Body: 'Cada decisão serve o seu valor.',
        whyDetails: 'Como garantimos a qualidade',
        whyD1: 'Revisão humana de todo o código, incluindo o gerado por IA',
        whyD2: 'Dados, lógica e interface separados',
        whyD3: 'Segurança e cópias de segurança',
        whyD4: 'Documentação para quem vier a seguir',

        contactEyebrow: 'Próximo passo',
        contactH2: 'Vamos <em>destravar</em><br>o seu negócio?',
        contactBody: 'Uma conversa gratuita, depois um plano completo.',
        directWhatsapp: 'Falar por WhatsApp',
        whatsappText: 'Olá, vi o site da YourLab e gostava de marcar uma conversa.',
        directCopyEmail: 'Copiar endereço',
        footerText: 'Engenharia de software e consultoria digital',
        footerContactShortcut: 'Cartão de contacto',

        chatHeading: 'Falar connosco',
        chatClose: 'Fechar conversa',
        chatOpen: 'Falar connosco',
        chatOpenShort: 'Falar',
        chatDescription: 'Marque uma conversa grátis com a equipa, conte o seu caso, ou venha só trocar ideias sobre IA.',
        chatGreeting: 'Olá! O que se passa no seu negócio? Também pode marcar já uma conversa, ou só falar de IA. Eu aguento.',
        inputPlaceholder: 'Escreva a sua mensagem aqui...',
        sendBtn: 'Enviar'
    },
    en: {
        pageTitle: 'YourLab — Software engineering and digital consulting',
        metaDescription: 'AI builds in minutes. Only you know the value. We bring structure and direction to what your company needs to build. First conversation free.',

        homeLabel: 'YourLab, back to start',
        pagesLabel: 'Pages',
        goToPage: 'Go to page',
        langLabel: 'Switch to Portuguese',
        next: 'Next',
        backToStart: 'Back to start',
        bookCall: 'Book a call',
        techDetails: 'Technical details',
        talkAbout: 'Talk about this',

        heroEyebrow: 'YourLab · Software engineering',
        heroA: 'AI builds in minutes.',
        heroB: 'Only you know the value.',
        heroSub: 'We bring structure and direction to what your company needs to build.',

        startEyebrow: 'The starting point',
        startA: 'You started strong.',
        startB: 'Now you are stuck.',
        start1: "The app is almost ready, but it doesn't work.",
        start2: 'The code became a tangle.',
        start3: 'Hours lost on repeated tasks.',
        start4: "You don't know where to start.",

        truthEyebrow: 'The truth about AI',
        truthA: 'AI writes code.',
        truthB: "It doesn't know why.",
        truthBody: "It doesn't know the phone rings when your hands are full, that there's a notebook only one person understands, or what's left to sort out after closing. Tell us what your day is like. We build the system around your business, without forcing a solution on it.",

        s1Eyebrow: 'Service 01 · Unblock',
        s1A: 'Started in Claude Code?',
        s1B: 'We finish it.',
        s1Body: 'We build on what you already have and get everything running.',
        s1D1: 'Review of the existing code',
        s1D2: 'Reorganisation into clear modules',
        s1D3: 'Tests, errors and security',
        s1D4: 'Deployment and monitoring',

        s2Eyebrow: 'Service 02 · Build',
        s2A: 'Software made',
        s2B: 'to measure.',
        s2Body: 'Apps, portals and internal systems designed around your business.',
        s2D1: 'Architecture designed to grow',
        s2D2: 'Interface and experience design',
        s2D3: 'Integrations: invoicing, CRM, payments',
        s2D4: 'Documented, modular code',

        s3Eyebrow: 'Service 03 · Automate',
        s3A: 'Less repetition.',
        s3B: 'More time.',
        s3Body: 'Chatbots, social media and processes that run on their own.',
        s3D1: 'Chatbots for WhatsApp, Instagram and your site',
        s3D2: 'API and webhook integrations',
        s3D3: 'Social content and scheduling',
        s3D4: 'Alerts and logs of everything that happens',

        s4Eyebrow: 'Service 04 · Guide',
        s4A: "Don't know where to start?",
        s4B: 'We start together.',
        s4Body: 'An honest look at where digital pays off and where it does not.',
        s4D1: 'Diagnosis of processes and tools',
        s4D2: 'Priorities by impact and effort',
        s4D3: 'Technology without needless dependencies',
        s4D4: 'Phased execution plan',

        howEyebrow: 'How we work',
        howA: 'Understand first.',
        howB: 'Then build.',
        how1: 'Conversation',
        how1Body: 'We listen to where you are stuck.',
        how2: 'Diagnosis',
        how2Body: 'We step into your day to day.',
        how3: 'Plan',
        how3Body: 'Clear, phased, prioritised.',
        how4: 'Execution',
        how4Body: 'We build it and stay with you.',

        whyEyebrow: 'Why YourLab',
        whyA: 'AI gives speed.',
        whyB: 'We give direction.',
        why1: 'Solid architecture',
        why1Body: 'Structure before code.',
        why2: 'Made to grow',
        why2Body: 'Modular, no starting over.',
        why3: 'Business first',
        why3Body: 'Every decision serves your value.',
        whyDetails: 'How we guarantee quality',
        whyD1: 'Human review of all code, including AI-generated code',
        whyD2: 'Data, logic and interface kept separate',
        whyD3: 'Security and backups',
        whyD4: 'Documentation for whoever comes next',

        contactEyebrow: 'Next step',
        contactH2: "Let's <em>unblock</em><br>your business.",
        contactBody: 'A free conversation, then a complete plan.',
        directWhatsapp: 'Talk on WhatsApp',
        whatsappText: 'Hello, I saw the YourLab website and would like to book a call.',
        directCopyEmail: 'Copy address',
        footerText: 'Software engineering and digital consulting',
        footerContactShortcut: 'Contact card',

        chatHeading: 'Talk to us',
        chatClose: 'Close conversation',
        chatOpen: 'Talk to us',
        chatOpenShort: 'Chat',
        chatDescription: 'Book a free call with the team, tell us your case, or just come and talk about AI.',
        chatGreeting: "Hi! What's going on in your business? You can also book a call right away, or just talk about AI. I can take it.",
        inputPlaceholder: 'Type your message here...',
        sendBtn: 'Send'
    }
};

function setLanguage(lang) {
    currentLang = lang;
    localStorage.setItem('yourlab_lang_v2', lang);
    document.documentElement.lang = lang;
    document.title = translations[lang].pageTitle;

    const description = document.querySelector('meta[name="description"]');
    if (description) description.setAttribute('content', translations[lang].metaDescription);

    // Keeps the address bar in sync so the page can be shared in the language being read.
    if (window.history && window.history.replaceState) {
        const url = new URL(window.location.href);
        if (url.searchParams.get('lang') !== lang) {
            url.searchParams.set('lang', lang);
            window.history.replaceState({}, '', url);
        }
    }

    // Update toggle UI
    document.querySelectorAll('.lang-option').forEach(opt => {
        opt.classList.toggle('active', opt.dataset.lang === lang);
    });

    // Translate all elements with data-i18n
    document.querySelectorAll('[data-i18n]').forEach(el => {
        const key = el.getAttribute('data-i18n');
        const text = translations[lang][key];
        if (text !== undefined) {
            if (el.getAttribute('data-i18n-html') === 'true') {
                el.innerHTML = text;
            } else {
                el.textContent = text;
            }
        }
    });

    // Translate accessible names
    document.querySelectorAll('[data-i18n-label]').forEach(el => {
        el.setAttribute('aria-label', translations[lang][el.dataset.i18nLabel]);
    });

    // Translate placeholders
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
        const key = el.getAttribute('data-i18n-placeholder');
        const text = translations[lang][key];
        if (text !== undefined) {
            el.placeholder = text;
        }
    });

    document.dispatchEvent(new CustomEvent('yourlab:language-changed', { detail: { lang } }));
}

// Language toggle click handler
document.getElementById('langToggle').addEventListener('click', () => {
    setLanguage(currentLang === 'en' ? 'pt' : 'en');
});

// Apply saved language on load
setLanguage(currentLang);


const chatForm = document.getElementById('chatForm');
const userInput = document.getElementById('userInput');
const chatMessages = document.getElementById('chatMessages');

function scrollChatToBottom() {
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function addBotMessage(text) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message bot-message';
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    paragraph.style.whiteSpace = 'pre-line';
    messageDiv.appendChild(paragraph);
    chatMessages.appendChild(messageDiv);
    scrollChatToBottom();
}

function addUserMessage(text) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'message user-message';
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    paragraph.style.whiteSpace = 'pre-line';
    messageDiv.appendChild(paragraph);
    chatMessages.appendChild(messageDiv);
    scrollChatToBottom();
}

// ===== Conversation =====
// Each message goes to /api/chat: the server asks DeepInfra for a short reply and
// keeps the partial lead on every turn (server/lib/website-chat.js). The page only
// shows the conversation. The three suggestions are shortcuts, never required.
const chatCopy = {
    pt: {
        routeChips: ['Tenho uma ideia por começar', 'Construí algo e está preso', 'A empresa está desorganizada'],
        // The chat opens on these: book the call here (the server shows the free times), or reach us directly.
        contactChips: ['Marcar uma conversa', { label: 'WhatsApp', href: 'https://wa.me/351935262760' }, { label: 'Email', href: 'mailto:yourlabpt@gmail.com' }, { label: 'Ligar', href: 'tel:+351935262760' }],
        offline: 'Não consegui responder agora. Fale connosco diretamente: WhatsApp 935 262 760 ou yourlabpt@gmail.com.'
    },
    en: {
        routeChips: ['I have an idea, not started yet', "I built something and it's stuck", 'The company is disorganised'],
        contactChips: ['Book a call', { label: 'WhatsApp', href: 'https://wa.me/351935262760' }, { label: 'Email', href: 'mailto:yourlabpt@gmail.com' }, { label: 'Call', href: 'tel:+351935262760' }],
        offline: "I couldn't answer just now. Reach us directly: WhatsApp +351 935 262 760 or yourlabpt@gmail.com."
    }
};
const chatState = { sessionId: '', busy: false };

function chatText() {
    return chatCopy[currentLang] || chatCopy.pt;
}

function setChatStatus(mode) {
    const dot = document.getElementById('chatStatusDot');
    const label = document.getElementById('chatStatusLabel');
    if (!dot || !label) return;
    const isPt = currentLang === 'pt';
    const labels = {
        ready: isPt ? 'pronto para falar' : 'ready to talk',
        typing: isPt ? 'a escrever…' : 'typing…'
    };
    dot.className = 'chat-status-dot ' + (mode === 'typing' ? 'server' : 'ai');
    label.textContent = labels[mode] || labels.ready;
}

function renderQuickReplies(options) {
    const box = document.getElementById('chatQuickReplies');
    if (!box) return;
    box.innerHTML = '';
    // A string is sent as the visitor's message; { label, href } opens WhatsApp, email or the phone.
    (options || []).forEach((option) => {
        const link = typeof option === 'object' && option.href;
        const button = document.createElement(link ? 'a' : 'button');
        button.className = 'chat-quick-reply';
        button.textContent = link ? option.label : option;
        if (link) {
            button.href = option.href;
            if (option.href.startsWith('http')) { button.target = '_blank'; button.rel = 'noopener noreferrer'; }
        } else {
            button.type = 'button';
            button.addEventListener('click', () => handleChatInput(option));
        }
        box.appendChild(button);
    });
}

async function handleChatInput(rawText) {
    const text = (rawText || '').trim();
    if (!text || chatState.busy) return;
    chatState.busy = true;
    addUserMessage(text);
    renderQuickReplies([]);
    setChatStatus('typing');

    let reply = chatText().offline;
    let options = [];
    try {
        const apiBase = (window.YOURLAB_API_URL || '').replace(/\/$/, '');
        const response = await fetch(`${apiBase}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: text, language: currentLang, sessionId: chatState.sessionId })
        });
        const data = await response.json();
        if (response.ok && data.reply) {
            reply = data.reply;
            options = Array.isArray(data.options) ? data.options : []; // free call times, as buttons
            chatState.sessionId = data.sessionId || chatState.sessionId;
        }
    } catch (err) {
        console.warn('Chat server unreachable:', err.message);
    }

    chatState.busy = false;
    addBotMessage(reply);
    renderQuickReplies(options);
    setChatStatus('ready');
}

function resetChat() {
    chatState.sessionId = '';
    chatState.busy = false;
    chatMessages.innerHTML = '';
    addBotMessage(translations[currentLang].chatGreeting);
    setChatStatus('ready');
    renderQuickReplies(chatText().contactChips);
}

chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const userText = userInput.value.trim();
    if (!userText || chatState.busy) return;
    userInput.value = '';
    handleChatInput(userText);
    userInput.focus();
});

userInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        chatForm.dispatchEvent(new Event('submit'));
    }
});

// Switching language before the first message restarts the greeting; mid-conversation
// it changes nothing here (the assistant follows the visitor's language anyway).
document.addEventListener('yourlab:language-changed', () => {
    if (!chatState.sessionId && !chatState.busy) resetChat();
});

resetChat();

// ===== Direct contact: copy address =====
(function setupCopyEmail() {
    const button = document.getElementById('copyEmailBtn');
    const feedback = document.getElementById('copyEmailFeedback');
    if (!button || !feedback) return;

    const address = button.dataset.email || 'yourlabpt@gmail.com';
    let resetTimer = null;

    async function copyAddress() {
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(address);
                return true;
            }
        } catch (err) {
            // Falls through to the textarea approach below.
        }
        const helper = document.createElement('textarea');
        helper.value = address;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        let ok = false;
        try {
            ok = document.execCommand('copy');
        } catch (err) {
            ok = false;
        }
        document.body.removeChild(helper);
        return ok;
    }

    // When the clipboard is refused (older browsers, blocked permission), the
    // address is selected instead so a manual copy is one shortcut away.
    function selectAddress() {
        const selection = window.getSelection();
        if (!selection) return;
        const range = document.createRange();
        range.selectNodeContents(feedback);
        selection.removeAllRanges();
        selection.addRange(range);
    }

    async function handleCopy() {
        const copied = await copyAddress();
        const isPt = currentLang === 'pt';
        feedback.textContent = copied
            ? `${address} — ${isPt ? 'copiado' : 'copied'} ✓`
            : `${address} — ${isPt ? 'selecione e copie' : 'select and copy'}`;
        feedback.classList.add('is-copied');
        if (!copied) selectAddress();
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => {
            feedback.textContent = address;
            feedback.classList.remove('is-copied');
        }, 4000);
    }

    button.addEventListener('click', handleCopy);
    feedback.addEventListener('click', handleCopy);
    feedback.style.cursor = 'pointer';
})();

// ===== Contact chat dialog =====
const chatDialog = document.getElementById('chatDialog');

// A service page opens the chat already on its track, unless a conversation is under way.
function openChat(track) {
    chatDialog.showModal();
    const index = ['idea', 'stuck', 'ops'].indexOf(track);
    if (index !== -1 && !chatState.sessionId && !chatState.busy) {
        handleChatInput(chatText().routeChips[index]);
    }
    // Touch screens keep the keyboard down so the questions stay visible.
    if (window.matchMedia('(pointer: fine)').matches) userInput.focus();
}

document.querySelectorAll('[data-chat]').forEach((button) => {
    button.addEventListener('click', () => openChat(button.dataset.chat));
});
document.getElementById('chatClose').addEventListener('click', () => chatDialog.close());
chatDialog.addEventListener('click', (e) => {
    if (e.target === chatDialog) chatDialog.close();
});

// ===== Slide deck =====
// One page at a time: the next slides over the previous, driven by a spring that
// follows wheel, touch and keyboard. x is the (fractional) position, target where it rests.
(function setupDeck() {
    const root = document.getElementById('deck');
    const slides = Array.from(root.querySelectorAll('.slide'));
    const last = slides.length - 1;
    const dotsNav = document.getElementById('deckDots');
    const counter = document.getElementById('deckCounter');
    const nextBtn = document.getElementById('deckNext');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    let idx = -1;
    let x = 0;
    let v = 0;
    let target = 0;
    let raf = 0;
    let lastT = 0;
    let wheelGesture = null;
    let lastWheel = 0;
    let wheelTimer = 0;
    let touch = null;

    const dots = slides.map((_, i) => {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.addEventListener('click', () => go(i));
        dotsNav.appendChild(dot);
        return dot;
    });

    function clampIdx(n) { return Math.max(0, Math.min(last, n)); }

    function rubber(n) {
        if (n < 0) return n * 0.3;
        if (n > last) return last + (n - last) * 0.3;
        return n;
    }

    function scroller() { return slides[clampIdx(Math.round(x))].querySelector('.slide-scroll'); }

    // A page taller than the screen scrolls to its end before the deck moves on.
    function canLeave(dir) {
        const el = scroller();
        return dir > 0 ? el.scrollTop + el.clientHeight >= el.scrollHeight - 2 : el.scrollTop <= 2;
    }

    function updateLabels() {
        const t = translations[currentLang];
        dots.forEach((dot, i) => dot.setAttribute('aria-label', `${t.goToPage} ${i + 1}`));
        nextBtn.querySelector('span').textContent = idx === last ? t.backToStart : t.next;
    }

    function setIdx(n) {
        if (n === idx) return;
        const hadFocus = idx >= 0 && slides[idx].contains(document.activeElement);
        idx = n;
        root.dataset.theme = slides[n].dataset.theme;
        counter.textContent = `${String(n + 1).padStart(2, '0')} / ${slides.length}`;
        slides.forEach((slide, i) => { slide.inert = i !== n; });
        dots.forEach((dot, i) => {
            if (i === n) dot.setAttribute('aria-current', 'true');
            else dot.removeAttribute('aria-current');
        });
        if (hadFocus) slides[n].focus({ preventScroll: true });
        updateLabels();
    }

    function apply() {
        slides.forEach((slide, i) => {
            const st = slide.style;
            const d = i - x;
            if (d >= 1) { st.visibility = 'hidden'; st.transform = 'translate3d(0,100%,0)'; st.boxShadow = 'none'; return; }
            if (d <= -2) { st.visibility = 'hidden'; return; }
            st.visibility = 'visible';
            if (d >= 0) {
                const r = Math.min(1, d * 3) * 32;
                st.transform = `translate3d(0,${(d * 100).toFixed(3)}%,0)`;
                st.filter = 'none';
                st.opacity = '1';
                st.borderRadius = `${r}px ${r}px 0 0`;
                st.boxShadow = d > 0.002 ? `0 -30px 80px rgba(0,0,0,${(0.45 * (1 - d)).toFixed(3)})` : 'none';
            } else {
                const p = Math.min(1, -d);
                st.transform = `translate3d(0,${(-4 * p).toFixed(3)}%,0) scale(${(1 - 0.08 * p).toFixed(4)})`;
                st.filter = `brightness(${(1 - 0.55 * p).toFixed(3)})`;
                st.borderRadius = `${(32 * p).toFixed(1)}px`;
                st.boxShadow = 'none';
                st.opacity = -d > 1 ? String(Math.max(0, 2 + d)) : '1';
            }
        });
        setIdx(clampIdx(Math.round(x)));
    }

    function stop() { cancelAnimationFrame(raf); raf = 0; }

    function animate() {
        if (reducedMotion.matches) { stop(); x = target; v = 0; apply(); return; }
        if (!raf) { lastT = 0; raf = requestAnimationFrame(tick); }
    }

    function tick(t) {
        const dt = lastT ? Math.min(0.032, (t - lastT) / 1000) : 0.016;
        lastT = t;
        for (let n = 0; n < 3; n += 1) {
            const h = dt / 3;
            v += (-320 * (x - target) - 34 * v) * h;
            x += v * h;
        }
        if (Math.abs(x - target) < 0.0005 && Math.abs(v) < 0.005) {
            x = target; v = 0; raf = 0; apply();
            return;
        }
        apply();
        raf = requestAnimationFrame(tick);
    }

    function go(n) {
        wheelGesture = null;
        target = clampIdx(n);
        animate();
    }

    root.addEventListener('wheel', (e) => {
        if (e.ctrlKey) return; // pinch zoom
        const now = performance.now();
        const height = root.clientHeight;
        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 33; else if (e.deltaMode === 2) dy *= height;
        if (Math.abs(dy) < 0.5) return;
        const gap = now - lastWheel;
        lastWheel = now;
        const dir = dy > 0 ? 1 : -1;
        let g = wheelGesture;
        if (!g || gap > 180) {
            if (!canLeave(dir)) { wheelGesture = null; return; }
            const anchor = clampIdx(Math.round(target));
            g = wheelGesture = { anchor, disp: x - anchor, committed: false, at: now };
        }
        if (g.committed) {
            if (Math.abs(dy) >= 60 && now - g.at > 300 && Math.abs(x - target) < 0.35 && canLeave(dir)) {
                const nextTarget = clampIdx(target + dir);
                if (nextTarget !== target) { target = nextTarget; g.at = now; animate(); }
            }
            return;
        }
        if (Math.abs(dy) >= 60) {
            g.committed = true; g.at = now;
            target = clampIdx(g.anchor + dir);
            animate();
            return;
        }
        stop();
        const prevX = x;
        g.disp = Math.max(-1, Math.min(1, g.disp + (dy / height) * 1.2));
        x = rubber(g.anchor + g.disp);
        v = (x - prevX) / (Math.max(8, Math.min(gap, 40)) / 1000);
        target = x;
        apply();
        clearTimeout(wheelTimer);
        if (Math.abs(g.disp) > 0.5) settleWheel(g, 0.5);
        else wheelTimer = setTimeout(() => settleWheel(wheelGesture, 0.12), 120);
    }, { passive: true });

    function settleWheel(g, threshold) {
        if (!g || g.committed) return;
        g.committed = true; g.at = performance.now();
        target = clampIdx(Math.abs(g.disp) > threshold ? g.anchor + (g.disp > 0 ? 1 : -1) : g.anchor);
        animate();
    }

    root.addEventListener('touchstart', (e) => {
        const p = e.touches[0];
        if (!p || e.touches.length > 1) { touch = null; return; }
        stop();
        wheelGesture = null;
        touch = { y0: p.clientY, x0: x, anchor: clampIdx(Math.round(x)), decided: false, skip: false, samples: [[performance.now(), x]] };
    }, { passive: true });

    // Not passive: once the deck owns the gesture, native scroll and pull-to-refresh must not.
    root.addEventListener('touchmove', (e) => {
        const p = e.touches[0];
        if (!touch || !p || touch.skip) return;
        const dy = touch.y0 - p.clientY;
        if (!touch.decided) {
            if (Math.abs(dy) < 6) return;
            touch.decided = true;
            if (!canLeave(dy > 0 ? 1 : -1)) { touch.skip = true; return; }
        }
        if (e.cancelable) e.preventDefault();
        x = rubber(Math.max(touch.anchor - 1, Math.min(touch.anchor + 1, touch.x0 + dy / root.clientHeight)));
        target = x;
        touch.samples.push([performance.now(), x]);
        if (touch.samples.length > 6) touch.samples.shift();
        apply();
    }, { passive: false });

    function touchEnd() {
        const t = touch;
        touch = null;
        if (!t) return;
        if (t.skip || !t.decided) { target = clampIdx(Math.round(x)); if (x !== target) animate(); return; }
        const now = performance.now();
        const recent = t.samples.filter((s) => now - s[0] < 100);
        let speed = 0;
        if (recent.length >= 2) {
            const a = recent[0];
            const b = recent[recent.length - 1];
            if (b[0] > a[0]) speed = (b[1] - a[1]) / ((b[0] - a[0]) / 1000);
        }
        const disp = x - t.anchor;
        let dest = t.anchor;
        if (Math.abs(speed) > 0.5) dest += speed > 0 ? 1 : -1;
        else if (Math.abs(disp) > 0.25) dest += disp > 0 ? 1 : -1;
        target = clampIdx(dest);
        v = Math.max(-6, Math.min(6, speed));
        animate();
    }
    root.addEventListener('touchend', touchEnd);
    root.addEventListener('touchcancel', touchEnd);

    document.addEventListener('keydown', (e) => {
        if (chatDialog.open || e.metaKey || e.ctrlKey || e.altKey) return;
        const dir = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key];
        if (dir) {
            e.preventDefault();
            if (canLeave(dir)) go(Math.round(target) + dir);
            else scroller().scrollBy({ top: dir * root.clientHeight * 0.4, behavior: 'smooth' });
        } else if (e.key === 'Home') go(0);
        else if (e.key === 'End') go(last);
    });

    nextBtn.addEventListener('click', () => go(idx === last ? 0 : Math.round(target) + 1));
    document.getElementById('deckHome').addEventListener('click', () => go(0));
    // "Marcar conversa" opens the chat at once: booking and the direct contacts are its first buttons.
    document.querySelectorAll('[data-go-contact]').forEach((button) => {
        button.addEventListener('click', () => openChat());
    });

    function setWhatsappText() {
        const link = document.getElementById('whatsappLink');
        link.href = `${link.href.split('?')[0]}?text=${encodeURIComponent(translations[currentLang].whatsappText)}`;
    }
    document.addEventListener('yourlab:language-changed', () => { updateLabels(); setWhatsappText(); });

    // #convite is the old site's contact anchor; links already shared keep working.
    function goToHash() {
        if (!['#contacto', '#convite'].includes(window.location.hash)) return;
        x = target = last;
        apply();
    }
    window.addEventListener('hashchange', goToHash);

    apply();
    goToHash();
    setWhatsappText();
})();
