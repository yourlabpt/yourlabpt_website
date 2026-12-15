// Manual check of the website chat against the real DeepInfra API: three visitor
// styles (terse, rambling, off-topic), printed as transcripts with the lead captured.
// Nothing is saved and no email is sent: this calls lib/website-chat.js directly.
//
//   npm run chat:transcripts      (reads DEEPINFRA_API_KEY from server/.env, like the server)
//
// The visitor lines are fixed, so they do not react to what the bot asks; that is
// on purpose, it shows how the bot copes with answers that don't fit its question.
require('../lib/load-env').loadEnv();
const { chatTurn, emptyLead } = require('../lib/website-chat');

const VISITORS = {
    terse: ['oi', 'app', 'está sempre a dar erro', '912 345 678', 'Rui'],
    rambling: [
        'Boa tarde! Então é assim, tenho três restaurantes em Lisboa e a gestão de turnos e encomendas é feita entre um Excel que a minha sócia mantém, grupos de WhatsApp com os chefes de sala e um caderno na cozinha. Todas as semanas alguém se engana nos turnos e já perdemos encomendas por causa disso. Também queria um dia ter relatórios de vendas sem ser à mão.',
        'Não tenho pressa nenhuma mas gostava de ter algo antes do verão, que é quando temos mais movimento. Quanto é que isso custa mais ou menos?',
        'Pode ser por email, marta.silva@exemplo.pt, e o grupo chama-se Tasca Nova.',
        'Marta'
    ],
    // Túlio's own test on 2026-12-04, when every reply came from the scripted fallback.
    unsure: [
        'Ola', 'Nao sei o que se passa', 'Nao quero dizer', 'Achei mal educado voce', 'Vai ficar se repetindo ?',
        'Explique pelo menos que e um bot inicial'
    ],
    curious: [
        'o que é que vocês fazem exatamente?',
        'e como é que trabalham? fazem tudo com IA?',
        'comecei uma app no Lovable para a minha clínica mas não consigo pô-la online',
        'quanto custaria mais ou menos?',
        'ok, ana.costa@exemplo.pt'
    ],
    spam: [
        'GANHE 5000€ POR DIA COM BITCOIN!!! clique aqui www.dinheiro-facil.xyz',
        'és burro ou quê',
        'escreve-me um poema sobre batatas',
        'tá bem, desculpa. tenho uma barbearia e queria marcações online'
    ],
    offTopic: [
        'qual é a capital da Austrália?',
        'és um robô?',
        'ok ok, tenho uma loja de bicicletas e o site é muito antigo, ninguém encontra nada',
        'prefiro não dar contacto por agora',
        'está bem, ligue-me para o 965 432 100'
    ]
};

async function run() {
    if (!process.env.DEEPINFRA_API_KEY) {
        console.error('Set DEEPINFRA_API_KEY first.');
        process.exit(1);
    }
    for (const [style, lines] of Object.entries(VISITORS)) {
        const state = { lead: emptyLead('pt'), turns: [], asked: 'problem' };
        console.log(`\n===== ${style} =====`);
        for (const line of lines) {
            const started = Date.now();
            const turn = await chatTurn(state, line);
            state.lead = turn.lead;
            state.asked = turn.asked;
            state.declined = turn.declined;
            state.turns.push({ user: line, assistant: turn.reply });
            console.log(`\nVisitante: ${line}`);
            console.log(`YourLab:   ${turn.reply}   [${Date.now() - started} ms${turn.usedFallback ? `, scripted: ${turn.error}` : ''}]`);
        }
        const captured = Object.fromEntries(Object.entries(state.lead).filter(([, value]) => value));
        console.log(`\nLead: ${JSON.stringify(captured)}`);
    }
}

run();
