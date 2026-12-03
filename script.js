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
        truthBody: 'Não conhece os seus clientes, as suas margens nem o que gera valor. Por isso começamos sempre pelo seu negócio.',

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

        chatHeading: 'Marcar conversa',
        chatClose: 'Fechar conversa',
        chatDescription: 'Conte-nos o seu caso e deixe o seu contacto. Uma pessoa da equipa responde-lhe diretamente.',
        chatGreeting: 'Conte-nos, em poucas palavras, o que está a acontecer na sua empresa.',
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
        truthBody: "It doesn't know your customers, your margins or what creates value. That's why we always start with your business.",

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

        chatHeading: 'Book a call',
        chatClose: 'Close conversation',
        chatDescription: 'Tell us your case and leave your contact. Someone from the team will reply to you directly.',
        chatGreeting: 'Tell us, in a few words, what is happening in your company.',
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

function saveConversationLocally(payload) {
    const conversations = JSON.parse(localStorage.getItem('yourlab_conversations') || '[]');
    conversations.push(payload);
    localStorage.setItem('yourlab_conversations', JSON.stringify(conversations));
}

// ===== Conversation engine =====
// Deliberately rule-based: no language model, no server round-trip for replies.
// The value here is the sequence of questions, which is fixed and predictable —
// the same questions a person would ask on a first call. Only the finished lead
// is sent to the server, so the team gets notified by email.

const CHAT_TRACK_STEPS = {
    idea: ['ideaWhat', 'ideaTalked', 'ideaFirst'],
    stuck: ['stuckTool', 'stuckBreaks', 'stuckUsers'],
    ops: ['opsProcess', 'opsPeople', 'opsWhere']
};
const CHAT_COMMON_STEPS = ['timing', 'name', 'contact', 'recap'];

const chatCopy = {
    pt: {
        route: 'Só para eu perceber melhor — qual destes está mais perto do seu caso?',
        routeChips: ['Tenho uma ideia por começar', 'Construí algo e está preso', 'A empresa está desorganizada'],
        openers: {
            idea: 'Boa. É o melhor momento para pensar nisto — antes de gastar dinheiro.',
            stuck: 'Isso acontece mais vezes do que se imagina. Costuma dar-se a volta.',
            ops: 'Normalmente é sinal de que a empresa cresceu mais depressa do que os processos.'
        },
        ask: {
            ideaWhat: 'Conte-me a ideia em duas linhas: que problema resolve, e para quem?',
            ideaTalked: 'Já falou com alguém que tem esse problema?',
            ideaFirst: 'Se só uma coisa pudesse funcionar na primeira versão, qual seria?',
            stuckTool: 'Com que ferramenta é que aquilo foi construído?',
            stuckBreaks: 'O que é que falha exatamente?',
            stuckUsers: 'Já há alguém a usar isso a sério?',
            opsProcess: 'Qual é o processo que dá mais dores de cabeça hoje?',
            opsPeople: 'Quantas pessoas mexem nisso, e com que frequência?',
            opsWhere: 'Onde é que a informação vive agora?',
            timing: 'Para quando gostaria de ter isto resolvido?',
            name: 'Como se chama?',
            contact: 'E o melhor contacto para lhe responder — email ou telemóvel?',
            recap: 'Está certo assim?'
        },
        chips: {
            ideaTalked: ['Sim, já falei', 'Ainda não', 'Só com pessoas próximas'],
            stuckTool: ['ChatGPT ou Claude', 'Cursor, Lovable ou parecido', 'Contratei alguém', 'Outra coisa'],
            stuckUsers: ['Já há pessoas a usar', 'Só no meu computador', 'Parou a meio'],
            opsWhere: ['Excel', 'WhatsApp e email', 'Papel', 'Um sistema antigo'],
            timing: ['O quanto antes', 'Nas próximas semanas', 'Ainda estou a explorar'],
            recap: ['Está certo', 'Quero corrigir']
        },
        retry: {
            ideaWhat: 'Ajude-me com um pouco mais: o que é que a pessoa não consegue fazer hoje?',
            ideaFirst: 'Pense na coisa mais simples que já valia a pena — só essa.',
            stuckBreaks: 'Descreva como se estivesse a contar a um amigo: o que acontece quando falha?',
            opsProcess: 'Por exemplo: encomendas, turnos, orçamentos, faturação, marcações.',
            opsPeople: 'Um número aproximado serve — duas pessoas? dez? todos os dias?',
            name: 'Só o primeiro nome basta.',
            contact: 'Preciso de um email ou de um número para lhe responder.'
        },
        ack: {
            generic: ['Percebo.', 'Certo.', 'Isso faz sentido.', 'Já vi isto antes.'],
            excel: 'Excel — clássico. Funciona até deixar de funcionar.',
            whatsapp: 'Quando as decisões vivem no WhatsApp, ninguém consegue ver o todo.',
            paper: 'Papel ainda é mais comum do que se pensa.',
            legacy: 'Sistemas antigos costumam obrigar a inventar atalhos.',
            billing: 'Orçamentos e faturas à mão são dos sítios onde se perde mais tempo.',
            orders: 'Encomendas e stock são fáceis de descontrolar quando o volume sobe.',
            shifts: 'Turnos e horários costumam ser a maior dor de cabeça semanal.',
            bookings: 'Marcações mal organizadas custam clientes sem ninguém notar.',
            soon: 'Semanas é um prazo realista para ter a primeira versão a funcionar.',
            aiTool: 'Isso explica muita coisa — sai depressa, mas ninguém fica a saber o que está lá dentro.',
            hired: 'Acontece muito: quem construiu foi-se embora e o conhecimento foi com ele.',
            alone: 'Enquanto ninguém usa, ainda dá para arrumar sem stress.',
            inUse: 'Estar em uso muda as prioridades — primeiro estabilizar, depois melhorar.',
            notTalked: 'Vale a pena testar isso cedo. É mais barato que construir e descobrir depois.',
            talked: 'Ótimo. Isso poupa meio caminho.',
            urgent: 'Anotado que é urgente.',
            exploring: 'Explorar também é um bom sítio para começar. Sem pressa.'
        },
        faq: {
            price: 'Depende do que precisa — não temos tabela de preços. Diga-me o que quer resolver e a equipa dá-lhe um orçamento fechado. A primeira chamada é gratuita.',
            time: 'A primeira versão costuma ficar pronta em 4 a 6 semanas, e o prazo concreto vai no orçamento.',
            lockin: 'O sistema e o código ficam seus, e fica tudo escrito para outra pessoa poder continuar.',
            who: 'Somos uma equipa pequena, a trabalhar de Portugal para clientes em Portugal e no resto da Europa.',
            how: 'Primeiro entendemos, depois organizamos, e só depois construímos — por etapas, para ver resultado cedo.',
            bot: 'Nem robô, nem inteligência artificial. Mas guardo a explicação completa para o fim da conversa.',
            human: 'Claro. WhatsApp 927 319 412 ou yourlabpt@gmail.com — e continuo aqui se preferir escrever.',
            dontKnow: 'Sem problema, isso é normal. Diga só o que nota no dia a dia: quem se queixa, o que atrasa.',
            thanks: 'De nada.'
        },
        back: 'Voltando ao que interessa:',
        recapIntro: 'Deixe-me resumir, para garantir que entendi:',
        recapLabels: {
            situation: 'Situação',
            ideaWhat: 'A ideia',
            ideaTalked: 'Já falou com alguém',
            ideaFirst: 'Primeira versão',
            stuckTool: 'Construído com',
            stuckBreaks: 'O que falha',
            stuckUsers: 'Em uso',
            opsProcess: 'Processo',
            opsPeople: 'Quem e com que frequência',
            opsWhere: 'Onde está a informação',
            timing: 'Prazo',
            contact: 'Contacto'
        },
        tracks: {
            idea: 'uma ideia por começar',
            stuck: 'algo construído que ficou preso',
            ops: 'uma empresa a precisar de organização'
        },
        nameAck: (name) => `Muito bem, ${name}.`,
        correct: 'Diga-me o que está errado e eu corrijo.',
        saved: (name) => `Ficou registado${name ? `, ${name}` : ''}. Uma pessoa da equipa responde-lhe diretamente — não é resposta automática.`,
        savedNote: 'A primeira conversa é gratuita e serve para entender o problema. Se não fizer sentido construir nada, também lhe dizemos isso.',
        joke1: 'Ah, e uma confissão antes de ir: esta conversa não teve inteligência artificial nenhuma. Nem um bocadinho.',
        joke2: 'Sou algumas centenas de linhas de código, escritas por alguém que já teve esta conversa muitas vezes e sabe que perguntas fazer. Sem modelo, sem agente, sem nuvem.',
        joke3: 'E correu bem, não correu? É precisamente esse o ponto: quase nunca falta tecnologia — falta alguém perceber o problema primeiro. 🙂',
        after: 'Se quiser acrescentar mais alguma coisa, escreva. Fica tudo no mesmo registo.',
        afterAcks: [
            'Anotado, isso vai junto com o resto.',
            'Também fica registado, obrigado.',
            'Guardado. Daqui para a frente é melhor falarmos a sério: WhatsApp 927 319 412 ou yourlabpt@gmail.com.'
        ]
    },
    en: {
        route: 'Just so I understand — which of these is closest to your case?',
        routeChips: ['I have an idea, not started yet', "I built something and it's stuck", 'The company is disorganised'],
        openers: {
            idea: 'Good. This is the best moment to think it through — before spending money.',
            stuck: "That happens more often than people think. It's usually fixable.",
            ops: 'Usually that means the company grew faster than its processes.'
        },
        ask: {
            ideaWhat: 'Tell me the idea in two lines: what problem does it solve, and for whom?',
            ideaTalked: 'Have you spoken to anyone who has that problem?',
            ideaFirst: 'If only one thing could work in the first version, what would it be?',
            stuckTool: 'What was it built with?',
            stuckBreaks: 'What exactly breaks?',
            stuckUsers: 'Is anyone actually using it yet?',
            opsProcess: 'Which process causes the most headaches today?',
            opsPeople: 'How many people touch it, and how often?',
            opsWhere: 'Where does the information live right now?',
            timing: 'When would you like this sorted?',
            name: 'What should I call you?',
            contact: 'And the best way to reach you — email or phone?',
            recap: 'Is that right?'
        },
        chips: {
            ideaTalked: ['Yes, I have', 'Not yet', 'Only with people close to me'],
            stuckTool: ['ChatGPT or Claude', 'Cursor, Lovable or similar', 'I hired someone', 'Something else'],
            stuckUsers: ['People are using it', 'Only on my computer', 'It stalled halfway'],
            opsWhere: ['Excel', 'WhatsApp and email', 'Paper', 'An old system'],
            timing: ['As soon as possible', 'In the next few weeks', 'Still exploring'],
            recap: ["That's right", 'I want to correct something']
        },
        retry: {
            ideaWhat: "Help me a little more: what can't that person do today?",
            ideaFirst: 'Think of the simplest thing that would already be worth it — just that one.',
            stuckBreaks: 'Describe it like you would to a friend: what happens when it fails?',
            opsProcess: 'For example: orders, shifts, quotes, invoicing, bookings.',
            opsPeople: 'A rough number is fine — two people? ten? every day?',
            name: 'A first name is enough.',
            contact: 'I need an email or a phone number to get back to you.'
        },
        ack: {
            generic: ['I see.', 'Right.', 'That makes sense.', "I've seen this before."],
            excel: "Excel — a classic. It works until it doesn't.",
            whatsapp: 'When decisions live in WhatsApp, nobody can see the whole picture.',
            paper: 'Paper is still more common than people admit.',
            legacy: 'Old systems usually force people to invent workarounds.',
            billing: 'Quotes and invoices by hand are where most time quietly disappears.',
            orders: 'Orders and stock get out of hand quickly once volume goes up.',
            shifts: 'Shifts and schedules are usually the biggest weekly headache.',
            bookings: 'Badly organised bookings cost clients without anyone noticing.',
            soon: 'A few weeks is a realistic window for a first working version.',
            aiTool: "That explains a lot — it comes out fast, but nobody ends up knowing what's inside.",
            hired: 'Happens often: whoever built it left, and the knowledge went with them.',
            alone: 'While nobody is using it, it can still be sorted out calmly.',
            inUse: 'Being in use changes the priorities — stabilise first, improve after.',
            notTalked: 'Worth testing that early. Cheaper than building and finding out later.',
            talked: 'Good. That saves half the work.',
            urgent: "Noted, it's urgent.",
            exploring: 'Exploring is a fine place to start. No rush.'
        },
        faq: {
            price: "It depends on what you need — we don't have a price list. Tell me what you want to solve and the team gives you a fixed quote. The first call is free.",
            time: 'The first version is usually ready in 4 to 6 weeks, and the exact deadline goes in the quote.',
            lockin: 'The system and the code stay yours, and everything is written down so someone else can carry on.',
            who: "We're a small team, working from Portugal for clients in Portugal and across Europe.",
            how: 'First we understand, then we organise, and only then we build — in stages, so you see results early.',
            bot: "Neither a robot nor artificial intelligence. But I'm saving the full explanation for the end of this conversation.",
            human: "Of course. WhatsApp +351 927 319 412 or yourlabpt@gmail.com — and I'm still here if you'd rather type.",
            dontKnow: "No problem, that's normal. Just tell me what you notice day to day: who complains, what runs late.",
            thanks: "You're welcome."
        },
        back: 'Back to what matters:',
        recapIntro: 'Let me summarise, to make sure I understood:',
        recapLabels: {
            situation: 'Situation',
            ideaWhat: 'The idea',
            ideaTalked: 'Talked to anyone',
            ideaFirst: 'First version',
            stuckTool: 'Built with',
            stuckBreaks: 'What breaks',
            stuckUsers: 'In use',
            opsProcess: 'Process',
            opsPeople: 'Who and how often',
            opsWhere: 'Where the information lives',
            timing: 'Timing',
            contact: 'Contact'
        },
        tracks: {
            idea: 'an idea not started yet',
            stuck: 'something built that got stuck',
            ops: 'a company that needs organising'
        },
        nameAck: (name) => `Good to meet you, ${name}.`,
        correct: "Tell me what's wrong and I'll fix it.",
        saved: (name) => `It's on record${name ? `, ${name}` : ''}. Someone from the team will reply to you directly — not an automated answer.`,
        savedNote: 'The first conversation is free and exists to understand the problem. If building makes no sense, we will tell you that too.',
        joke1: 'Oh, and a confession before you go: there was no artificial intelligence in this conversation. Not a drop.',
        joke2: "I'm a few hundred lines of code, written by someone who has had this conversation many times and knows which questions to ask. No model, no agent, no cloud.",
        joke3: "And it went well, didn't it? That's exactly the point: technology is rarely the thing that's missing — someone understanding the problem first usually is. 🙂",
        after: 'If you want to add anything else, type it. It goes into the same record.',
        afterAcks: [
            'Noted, that goes in with the rest.',
            'Recorded as well, thank you.',
            'Saved. From here it is better to talk properly: WhatsApp +351 927 319 412 or yourlabpt@gmail.com.'
        ]
    }
};

const chatState = {
    track: '',
    step: 'route',
    stepQueue: [],
    retries: 0,
    answers: {},
    contact: { name: '', email: '', phone: '' },
    messages: [],
    lastAck: '',
    extras: 0,
    submitted: false,
    additionSaved: false,
    correcting: false
};

function chatText() {
    return chatCopy[currentLang] || chatCopy.pt;
}

function normalizeChatText(value) {
    return (value || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

function chatPickRandom(list) {
    return list[Math.floor(Math.random() * list.length)];
}

function chatExtractEmail(text) {
    const match = (text || '').match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/);
    return match ? match[0].toLowerCase() : '';
}

function chatExtractPhone(text) {
    const match = (text || '').match(/(?:\+?\d[\d\s().-]{6,}\d)/);
    if (!match) return '';
    const digits = match[0].replace(/\D/g, '');
    return digits.length >= 8 && digits.length <= 16 ? match[0].trim() : '';
}

// Words that show up in answers to the other questions, so they can never be a name.
const CHAT_NOT_A_NAME = new Set([
    'o', 'a', 'os', 'as', 'e', 'de', 'da', 'do', 'em', 'sim', 'nao', 'ok', 'talvez',
    'quanto', 'antes', 'agora', 'hoje', 'amanha', 'semanas', 'semana', 'proximas', 'meses', 'dias',
    'excel', 'whatsapp', 'email', 'papel', 'sistema', 'antigo', 'outra', 'coisa',
    'chatgpt', 'claude', 'gemini', 'cursor', 'lovable', 'bolt', 'replit',
    'contratei', 'alguem', 'pessoas', 'pessoa', 'usar', 'computador', 'meu', 'parou', 'meio',
    'ainda', 'estou', 'explorar', 'certo', 'esta', 'quero', 'corrigir', 'falei', 'proximos',
    'obrigado', 'obrigada', 'ola', 'oi', 'bom', 'boa', 'dia', 'tarde', 'noite', 'empresa',
    'hi', 'hello', 'hey', 'yes', 'no', 'not', 'yet', 'asap', 'soon', 'possible', 'weeks',
    'next', 'few', 'still', 'exploring', 'right', 'correct', 'want', 'something', 'people',
    'using', 'only', 'computer', 'stalled', 'halfway', 'else', 'hired', 'someone', 'similar',
    'paper', 'old', 'system', 'and', 'the', 'that', 'is', 'with', 'close', 'me', 'have', 'or'
]);

function chatExtractName(text) {
    const cleaned = (text || '')
        .replace(/(?:o meu nome e|meu nome e|chamo-me|chamo me|sou o|sou a|eu sou|my name is|i am|i'm|call me|this is)/i, ' ')
        .replace(/[^A-Za-zÀ-ÿ' -]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!cleaned) return '';
    const tokens = cleaned.split(' ').filter((token) => token.length >= 2 && token.length <= 24);
    if (!tokens.length || tokens.length > 4) return '';
    if (tokens.some((token) => CHAT_NOT_A_NAME.has(normalizeChatText(token)))) return '';
    return tokens
        .slice(0, 3)
        .map((token) => token.charAt(0).toUpperCase() + token.slice(1).toLowerCase())
        .join(' ');
}

// ── Routing: which of the three doors on the page is this person coming through?
function chatDetectTrack(text) {
    const value = normalizeChatText(text);
    if (!value) return '';

    const ideaHints = /\b(ideia|idea|comecar|come[cç]ar|start|startup|validar|validate|testar|test|nova|new|do zero|from scratch|lancar|launch|projeto novo|mvp|prototipo|prototype|want to build|thinking of building)\b/;
    const stuckHints = /\b(bug|bugs|erro|erros|error|errors|preso|travado|stuck|parou|stalled|nao funciona|not working|broken|quebrado|deploy|publicar|servidor|server|lento|slow|crashes|half.?finished|abandoned|chatgpt|claude|cursor|lovable|bolt|replit|copilot|gemini|vibe|no-?code|wordpress|bubble)\b/;
    const opsHints = /(\b(excel|folhas de calculo|spreadsheet|whatsapp|manual|papel|paper|cresceu|grew|equipa|team|funcionarios|staff|relatorios|reports|organizar|organise|organize|processo|process|clientes|customers|faturacao|invoicing|turnos|shifts|encomendas|orders|stock|marcacoes|bookings|sistema antigo|legacy|scattered|by hand)\b|desorganiz|disorganis|disorganiz)/;

    const scores = {
        stuck: (value.match(stuckHints) || []).length,
        ops: (value.match(opsHints) || []).length,
        idea: (value.match(ideaHints) || []).length
    };
    // "stuck" wins ties: someone with a broken build usually mentions the idea too.
    const best = ['stuck', 'ops', 'idea'].reduce((a, b) => (scores[b] > scores[a] ? b : a), 'stuck');
    return scores[best] > 0 ? best : '';
}

function chatMatchTrackChip(text) {
    const value = normalizeChatText(text);
    const chips = chatCopy.pt.routeChips.concat(chatCopy.en.routeChips).map(normalizeChatText);
    const index = chips.indexOf(value);
    if (index === -1) return '';
    return ['idea', 'stuck', 'ops'][index % 3];
}

// ── Side questions the visitor may ask at any point, answered without derailing.
// Patterns stay narrow on purpose: a visitor answering "orçamentos" or "WhatsApp
// e email" is describing their business, not asking about price or contacts.
function chatDetectQuestion(text) {
    const value = normalizeChatText(text);
    if (!value) return '';
    if (/(quanto custa|quanto fica|quanto cobram|quanto e que custa|qual o (preco|valor|custo)|how much|what does it cost|pricing|e muito caro|e caro\b)/.test(value)) return 'price';
    if (/(quanto tempo|em quanto tempo|qual o prazo|prazo de entrega|demora quanto|quantas semanas|how long|what is the timeline|when would it be ready)/.test(value)) return 'time';
    if (/(fico dependente|ficamos dependentes|dependencia do fornecedor|lock-?in|o codigo e meu|codigo fica meu|is the code mine|do i own|ownership)/.test(value)) return 'lockin';
    if (/(quem sao voces|quem e que voces|who are you|onde ficam|onde estao|de onde sao|where are you (based|from)|voces sao de onde)/.test(value)) return 'who';
    if (/(como funciona|como e que funciona|como trabalham|how do you work|how does it work|qual e o processo|qual o metodo)/.test(value)) return 'how';
    if (/(es um (robo|bot)|e um (robo|bot)|isto e um (robo|bot)|are you (a )?(bot|robot|human|real)|falo com (uma )?maquina|estou a falar com (um )?(robo|computador)|usam (ia|inteligencia artificial|ai)|isto (e|usa) (ia|inteligencia artificial)|do you use ai|is this ai)/.test(value)) return 'bot';
    if (/(falar com (uma )?pessoa|falar com alguem|quero falar com|talk to (a )?(human|person|someone)|posso ligar|qual o (vosso|seu) (numero|telefone)|your phone number)/.test(value)) return 'human';
    if (/^(obrigad[oa]|thanks|thank you|ty|valeu)\b/.test(value)) return 'thanks';
    if (/^(nao sei|n sei|sei la|no idea|not sure|i dont know|dont know|do not know|nao tenho certeza|nao faco ideia)\b/.test(value)) return 'dontKnow';
    return '';
}

// Clicking a suggested answer is always an answer, never a question.
function chatIsSuggestedAnswer(step, text) {
    const value = normalizeChatText(text);
    const pools = [chatCopy.pt, chatCopy.en].map((copy) => (step === 'route' ? copy.routeChips : copy.chips[step] || []));
    return pools.some((pool) => pool.map(normalizeChatText).includes(value));
}

// ── Acknowledgements that prove the answer was actually read.
function chatAcknowledge(step, text) {
    const value = normalizeChatText(text);
    const ack = chatText().ack;

    const specific = (() => {
        if (step === 'opsWhere') {
            if (/excel|folha|spreadsheet/.test(value)) return ack.excel;
            if (/whatsapp|email|mensagen|messages/.test(value)) return ack.whatsapp;
            if (/papel|paper|caderno|livro/.test(value)) return ack.paper;
            if (/antigo|legacy|velho|old|software/.test(value)) return ack.legacy;
        }
        if (step === 'opsProcess') {
            if (/orcament|fatura|invoic|quote|recibo|cobranc|billing/.test(value)) return ack.billing;
            if (/encomend|stock|order|entrega|deliver|armazem/.test(value)) return ack.orders;
            if (/turno|shift|horario|schedule|escala/.test(value)) return ack.shifts;
            if (/marcac|agenda|booking|appointment|reserva/.test(value)) return ack.bookings;
            if (/excel|folha|spreadsheet/.test(value)) return ack.excel;
            if (/whatsapp/.test(value)) return ack.whatsapp;
        }
        if (step === 'stuckTool') {
            if (/chatgpt|claude|gemini|cursor|lovable|bolt|replit|copilot|vibe|no-?code|bubble/.test(value)) return ack.aiTool;
            if (/contratei|hired|freelancer|agencia|agency|empresa/.test(value)) return ack.hired;
        }
        if (step === 'stuckUsers') {
            if (/so no meu|only on my|ninguem|nobody|nao|not yet/.test(value)) return ack.alone;
            if (/usar|using|clientes|customers|equipa|team|sim|yes/.test(value)) return ack.inUse;
        }
        if (step === 'ideaTalked') {
            if (/ainda nao|not yet|nao|^no\b/.test(value)) return ack.notTalked;
            if (/sim|yes|ja falei|have/.test(value)) return ack.talked;
        }
        if (step === 'timing') {
            if (/quanto antes|urgente|asap|as soon|agora|now/.test(value)) return ack.urgent;
            if (/explorar|exploring|sem pressa|no rush/.test(value)) return ack.exploring;
            if (/semana|weeks|mes\b|month/.test(value)) return ack.soon;
        }
        return '';
    })();

    // The same line twice in a row would give the game away too early.
    const chosen = specific && specific !== chatState.lastAck
        ? specific
        : chatPickRandom(ack.generic.filter((line) => line !== chatState.lastAck));
    chatState.lastAck = chosen;
    return chosen;
}

function chatAnswerIsThin(step, text) {
    const openSteps = ['ideaWhat', 'ideaFirst', 'stuckBreaks', 'opsProcess', 'opsPeople'];
    if (!openSteps.includes(step)) return false;
    const value = (text || '').trim();
    const words = value.split(/\s+/).filter(Boolean);
    return value.length < 12 || words.length < 3;
}

function chatBuildRecap() {
    const copy = chatText();
    const labels = copy.recapLabels;
    const answers = chatState.answers;
    const contact = [chatState.contact.email, chatState.contact.phone].filter(Boolean).join(' · ');

    const lines = [copy.recapIntro, '', `${labels.situation}: ${copy.tracks[chatState.track]}`];
    (CHAT_TRACK_STEPS[chatState.track] || []).concat('timing').forEach((step) => {
        if (answers[step]) lines.push(`${labels[step]}: ${answers[step]}`);
    });
    if (contact) lines.push(`${labels.contact}: ${contact}`);
    return lines.join('\n');
}

function chatSaveLead(options) {
    const isAddition = Boolean(options && options.addition);
    if (chatState.submitted && !isAddition) return;
    chatState.submitted = true;

    const a = chatState.answers;
    const story = CHAT_TRACK_STEPS[chatState.track]
        .map((step) => a[step])
        .filter(Boolean)
        .join(' · ');

    const payload = {
        source: isAddition ? 'website-chat-addition' : 'website-chat',
        language: currentLang,
        contact: { ...chatState.contact },
        businessIdea: story,
        preferredCallTime: a.timing || '',
        lead: {
            name: chatState.contact.name,
            email: chatState.contact.email,
            phone: chatState.contact.phone,
            problem: story,
            goal: a.timing || '',
            track: chatState.track
        },
        messages: [...chatState.messages]
    };

    saveConversationLocally({ timestamp: new Date().toISOString(), ...payload });

    const apiBase = (window.YOURLAB_API_URL || '').replace(/\/$/, '');
    fetch(`${apiBase}/api/save-inquiry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    }).catch((err) => console.warn('Could not reach server to save the lead:', err.message));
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
    (options || []).forEach((option) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'chat-quick-reply';
        button.textContent = option;
        button.addEventListener('click', () => {
            renderQuickReplies([]);
            handleChatInput(option);
        });
        box.appendChild(button);
    });
}

function chatQuickRepliesFor(step) {
    if (step === 'route') return chatText().routeChips;
    return chatText().chips[step] || [];
}

function chatCurrentQuestion() {
    const copy = chatText();
    if (chatState.step === 'route') return copy.route;
    if (chatState.step === 'after') return '';
    return copy.ask[chatState.step] || '';
}

function chatAdvanceStep() {
    chatState.retries = 0;
    while (chatState.stepQueue.length) {
        const next = chatState.stepQueue.shift();
        // Anything already given earlier in the conversation is not asked again.
        if (next === 'name' && chatState.contact.name) continue;
        if (next === 'contact' && (chatState.contact.email || chatState.contact.phone)) continue;
        chatState.step = next;
        return;
    }
    chatState.step = 'after';
}

// Replies are queued so they arrive one at a time, like someone typing.
function chatSay(messages, options) {
    const list = Array.isArray(messages) ? messages.filter(Boolean) : [messages].filter(Boolean);
    const quickReplies = (options && options.quickReplies) || [];
    let delay = 0;

    list.forEach((text, index) => {
        chatState.messages.push({ bot: text, timestamp: new Date().toISOString() });
        delay += Math.min(1100, 320 + String(text).length * 8);
        setTimeout(() => {
            addBotMessage(text);
            if (index === list.length - 1) {
                setChatStatus('ready');
                renderQuickReplies(quickReplies);
            }
        }, delay);
    });

    if (list.length) setChatStatus('typing');
    return delay;
}

// Asks whatever the current step needs, optionally after an acknowledgement.
function chatPrompt(prefix) {
    const copy = chatText();
    const messages = (Array.isArray(prefix) ? prefix : [prefix]).filter(Boolean);
    if (chatState.step === 'recap') {
        messages.push(chatBuildRecap(), copy.ask.recap);
    } else {
        messages.push(chatCurrentQuestion());
    }
    chatSay(messages, { quickReplies: chatQuickRepliesFor(chatState.step) });
}

function chatFinish() {
    const copy = chatText();
    chatSaveLead();
    const closing = [
        copy.saved(chatState.contact.name),
        copy.savedNote,
        copy.joke1,
        copy.joke2,
        copy.joke3,
        copy.after
    ];
    chatState.step = 'after';
    chatSay(closing);
}

function handleChatInput(rawText) {
    const userText = (rawText || '').trim();
    if (!userText) return;

    addUserMessage(userText);
    renderQuickReplies([]);
    const copy = chatText();
    const step = chatState.step;

    // Contact details are captured whenever they appear, not only when asked.
    const email = chatExtractEmail(userText);
    const phone = chatExtractPhone(userText);
    if (email) chatState.contact.email = email;
    if (phone) chatState.contact.phone = phone;

    chatState.messages.push({ user: userText, timestamp: new Date().toISOString() });

    // Side questions get a real answer, then the pending question comes back.
    const question = chatDetectQuestion(userText);
    if (question && !chatIsSuggestedAnswer(step, userText) && !(step === 'contact' && (email || phone))) {
        const pending = chatCurrentQuestion();
        const replies = [copy.faq[question]];
        if (pending) replies.push(`${copy.back} ${pending}`);
        chatSay(replies, { quickReplies: chatQuickRepliesFor(chatState.step) });
        return;
    }

    if (step === 'route') {
        const suggested = chatIsSuggestedAnswer('route', userText);
        const track = chatMatchTrackChip(userText) || chatDetectTrack(userText);
        if (!track) {
            chatSay([copy.route], { quickReplies: copy.routeChips });
            return;
        }
        chatState.track = track;
        chatState.stepQueue = CHAT_TRACK_STEPS[track].concat(CHAT_COMMON_STEPS);

        // Someone who typed their story already answered the first question;
        // someone who clicked a suggestion still has to tell it.
        const firstStep = chatState.stepQueue[0];
        const alreadyTold = !suggested && !chatAnswerIsThin(firstStep, userText);
        if (alreadyTold) {
            chatState.answers[firstStep] = userText;
            chatState.stepQueue.shift();
        }
        chatAdvanceStep();
        chatPrompt(alreadyTold ? chatAcknowledge(firstStep, userText) : copy.openers[track]);
        return;
    }

    if (step === 'name') {
        const name = chatExtractName(userText);
        if (!name) {
            chatState.retries += 1;
            chatSay([copy.retry.name], {});
            return;
        }
        chatState.contact.name = name;
        chatAdvanceStep();
        chatPrompt(copy.nameAck(name));
        return;
    }

    if (step === 'contact') {
        if (!chatState.contact.email && !chatState.contact.phone) {
            chatState.retries += 1;
            chatSay([copy.retry.contact], {});
            return;
        }
        chatAdvanceStep();
        chatPrompt('');
        return;
    }

    if (step === 'recap') {
        const value = normalizeChatText(userText);
        const wantsFix = /corrigir|corrige|errado|nao|correct|wrong|change|mudar/.test(value);
        if (wantsFix && !chatState.correcting) {
            chatState.correcting = true;
            chatSay([copy.correct], {});
            return;
        }
        if (chatState.correcting) {
            // Whatever they correct is appended to the story rather than overwritten,
            // so nothing they said is silently dropped.
            const firstStep = CHAT_TRACK_STEPS[chatState.track][0];
            chatState.answers[firstStep] = `${chatState.answers[firstStep] || ''} — ${userText}`.trim();
            chatState.correcting = false;
        }
        chatFinish();
        return;
    }

    if (step === 'after') {
        const firstStep = CHAT_TRACK_STEPS[chatState.track] ? CHAT_TRACK_STEPS[chatState.track][0] : '';
        if (firstStep) {
            chatState.answers[firstStep] = `${chatState.answers[firstStep] || ''} — ${userText}`.trim();
        }
        // Everything after the closing is still kept, but the reply stops being
        // the same sentence over and over and ends up pointing to a real person.
        const acks = copy.afterAcks;
        chatSay([acks[Math.min(chatState.extras, acks.length - 1)]], {});
        chatState.extras += 1;
        if (!chatState.additionSaved) {
            chatState.additionSaved = true;
            chatSaveLead({ addition: true });
        }
        return;
    }

    // Remaining steps are the track questions plus timing.
    if (chatAnswerIsThin(step, userText) && chatState.retries === 0 && copy.retry[step]) {
        chatState.retries += 1;
        chatSay([copy.retry[step]], { quickReplies: chatQuickRepliesFor(step) });
        return;
    }

    chatState.answers[step] = userText;
    const acknowledgement = chatAcknowledge(step, userText);
    chatAdvanceStep();
    chatPrompt(acknowledgement);
}

function resetChat() {
    chatState.track = '';
    chatState.step = 'route';
    chatState.stepQueue = [];
    chatState.retries = 0;
    chatState.answers = {};
    chatState.contact = { name: '', email: '', phone: '' };
    chatState.messages = [];
    chatState.lastAck = '';
    chatState.extras = 0;
    chatState.submitted = false;
    chatState.additionSaved = false;
    chatState.correcting = false;

    chatMessages.innerHTML = '';
    addBotMessage(translations[currentLang].chatGreeting);
    setChatStatus('ready');
    renderQuickReplies(chatText().routeChips);
}

chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const userText = userInput.value.trim();
    if (!userText) return;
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

// Switching language mid-conversation should not throw away what was typed:
// only an untouched chat is restarted, otherwise just the buttons are relabelled.
document.addEventListener('yourlab:language-changed', () => {
    if (chatState.step === 'route' && !chatState.messages.length) {
        resetChat();
        return;
    }
    setChatStatus('ready');
    renderQuickReplies(chatQuickRepliesFor(chatState.step));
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

function showSavedConversations() {
    const conversations = JSON.parse(localStorage.getItem('yourlab_conversations') || '[]');
    console.log('Saved Conversations:', conversations);
    return conversations;
}

// ===== Contact chat dialog =====
const chatDialog = document.getElementById('chatDialog');

// A service page opens the chat already on its track, unless a conversation is under way.
function openChat(track) {
    chatDialog.showModal();
    const index = ['idea', 'stuck', 'ops'].indexOf(track);
    if (index !== -1 && chatState.step === 'route' && !chatState.messages.length) {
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
    // The contact button leads to the contact page; once there, it starts the conversation.
    document.querySelectorAll('[data-go-contact]').forEach((button) => {
        button.addEventListener('click', () => (idx === last ? openChat() : go(last)));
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
