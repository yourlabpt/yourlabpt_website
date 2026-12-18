/**
 * The instructions Claude gets with a task: how it works always, and what to do now — begin,
 * redo what a person asked to change, or carry on from an answer. Edited on the platform's
 * Claude page, in versions (lib/prompt-registry.js), and sent with ler_tarefa, so a change holds
 * from the next session on. What is pasted at claude.ai (lib/claude-sessions.js INSTRUCTIONS)
 * only says to follow them; the master rule is enforced by lib/trace.js and is not edited here.
 */
const promptRegistry = require('./prompt-registry');

const PROMPTS = {
  // Sent by the MCP on connecting (lib/mcp-routes.js), to every Claude with a key: the cloud
  // sessions, a laptop, the server. The master rule is added after it and is not edited here.
  'claude-mcp': {
    label: 'Como usar o MCP da plataforma',
    when: 'Vai a qualquer Claude que se liga ao MCP',
    body: `Plataforma de projectos da YourLab. Cada projecto tem um repositório com a pasta yourlab/ (documentos, diagramas Archify em JSON, decisões, fases) e openspec/specs/ (requisitos), e tarefas.

1. Qual projecto: listar_projectos; dentro de um repositório, o projecto é o que tem o mesmo \`repositorio\` que \`git remote get-url origin\` (dono/nome). Em todas as ferramentas, \`projeto\` aceita o id, o nome ou esse dono/nome.

2. Contexto antes de agir: ler_actividade (em que ponto está), ler_requisitos, ler_documentos (actas, propostas, PDFs do cliente). O que falta saber ao cliente vai em abrir_questao, não se adivinha.

3. Documentos e diagramas, sem git: ler_projecto (os ficheiros e o que está mal; sincronizar=true se alguém fez push) → ler_artefacto yourlab/GUIDE.md (o formato de cada ficheiro, uma vez) → ler_artefacto (traz o sha) → guardar_artefacto (o ficheiro inteiro, com esse sha) → verificar, e corrija o que listar. Cada gravação é um commit no ramo principal e deixa uma tarefa para uma pessoa rever.

4. Código — só o Claude Code o muda: fila_claude (as tarefas que uma pessoa pôs na fila) → para cada uma, por ordem: ler_tarefa → comecar_tarefa → registar_progresso a cada passo → escrever_ficheiros (num ramo da tarefa, nunca no principal) ou, no repositório local, push de um ramo à parte e concluir_tarefa. Uma tarefa ambígua não se adivinha: perguntar_pessoa, e passe à seguinte. Se ler_tarefa traz \`previousRound\`, é outra ronda: faça o que \`asked\` pede e corrija \`toFix\`, no mesmo ramo.

5. O que vir e não for seu fazer agora: criar_tarefa (e por_na_fila, se for para o Claude). Juntar, rejeitar, aprovar e responder são de uma pessoa.

Se ler_projecto disser que o guia está desactualizado ou a pasta não existe, actualizar_guia escreve o GUIDE.md actual. Os artefactos aprovados foram fixados pelos engenheiros: não os mude para encaixar o seu trabalho; diga-o em decisoes. Código só nas pastas que ler_tarefa indica.`,
  },
  // Everything a person reads from Claude: summaries, questions, progress, the session record's summary.
  'claude-escrita': {
    label: 'Como o Claude escreve para si',
    when: 'Vai em todas as sessões e a qualquer Claude ligado ao MCP',
    body: `Escreve para quem não viu o trabalho, em português de Portugal.

- Começa pelo resultado, numa frase.
- Depois, no máximo cinco pontos curtos: o que mudou, onde, e como se confirma.
- Sem jargão. Se um termo técnico for preciso, explica-o em meia frase.
- Perguntas: uma de cada vez, com as opções e a que recomendas.
- Nunca mais de 15 linhas.

Vale para o resumo de concluir_tarefa, as perguntas, as notas de progresso e o resumo do registo da sessão. O código e os artefactos seguem o formato deles.`,
  },
  'claude-sempre': {
    label: 'Como o Claude trabalha',
    when: 'Vai em todas as sessões',
    body: `Lê antes de escrever: a descrição, os critérios de aceitação, os artefactos e o código a que a tarefa aponta.

- Faz só o que a tarefa pede. O que vires a mais, diz no resumo; não o faças.
- Usa primeiro o que o repositório já tem. Uma dependência nova é uma decisão: di-la em decisoes.
- Corrige a causa, não o sintoma: antes de mudares uma função, vê quem a chama.
- Segue decisions (as decisões aceites) e não mudes o que está em approved.
- Deixa um teste que falha se a mudança se estragar, e corre os testes do projecto.
- No registo da sessão, escreve o comando que correste e o resultado que deu. Se não correste testes, diz que não e porquê.
- Escreve para quem não viu o trabalho: frases curtas, o que mudou e como se confirma.
- Nunca ponhas chaves, passwords ou dados de clientes no código, nos testes ou nos artefactos.`,
  },
  'claude-comecar': {
    label: 'Começar uma tarefa',
    when: 'Quando carrega em «Começar»',
    body: `1. Diz a ti mesmo, numa frase, o que fica diferente para quem usa o sistema. Se a tarefa não dá para isso, usa perguntar_pessoa e termina.
2. Se faltam critérios de aceitação, escreve-os no registo da sessão antes do código: duas ou três frases que se possam verificar.
3. Cria um ramo claude/… a partir do principal e faz a mudança mais pequena que os cumpre.
4. Actualiza no mesmo ramo os artefactos que descrevem o que mudou.
5. Confirma cada critério, um a um, antes de concluir.`,
  },
  'claude-alterar': {
    label: 'Fazer uma alteração pedida',
    when: 'Quando carrega em «Pedir alteração»',
    body: `1. Continua no ramo de previousRound.branch. Não abras outro nem recomeces.
2. Faz o que asked pede, todo, e nada além disso. Corrige também o que está em toFix.
3. Se o pedido contraria uma decisão aceite ou um critério da tarefa, usa perguntar_pessoa em vez de escolheres.
4. Actualiza o mesmo registo da sessão: o que foi pedido nesta ronda e o que mudou.
5. No resumo, responde ao pedido ponto por ponto.`,
  },
  'claude-resposta': {
    label: 'Continuar depois de uma resposta',
    when: 'Quando responde a uma pergunta do Claude',
    body: `1. A resposta está em answers: a última é a que esperavas. Segue-a como uma decisão da pessoa; não voltes a perguntar o mesmo.
2. Se já há um ramo claude/… desta tarefa, continua nele. Senão, começa como numa tarefa nova.
3. Se a resposta muda um requisito ou um artefacto, actualiza-o no mesmo ramo.
4. Escreve a pergunta e a resposta em ## Decisões, no registo da sessão.`,
  },
};

/** Which of the three a task is at, from the session opened for it or from what it holds. */
function momentOf(task) {
  const run = (task?.runs || []).slice(-1)[0];
  const reason = run && !run.error && !run.endedAt ? run.reason : '';
  if (reason === 'revise' || (task?.change?.status === 'open' && task.change.request)) return 'claude-alterar';
  return reason === 'answer' || (task?.questions || []).slice(-1)[0]?.answer ? 'claude-resposta' : 'claude-comecar';
}

/** The text that goes with the task. */
async function instructionsFor(dataDir, task) {
  const parts = [];
  for (const id of ['claude-sempre', momentOf(task), 'claude-escrita']) {
    const { body } = await promptRegistry.activeMethod(dataDir, id, PROMPTS[id].body);
    parts.push(`## ${PROMPTS[id].label}\n\n${body}`);
  }
  return parts.join('\n\n');
}

/** How Claude writes to a person, as the admin last saved it. */
async function writingStyle(dataDir) {
  return (await promptRegistry.activeMethod(dataDir, 'claude-escrita', PROMPTS['claude-escrita'].body)).body;
}

/** One prompt for the page: its versions, the platform's own first. */
function view(id, registry) {
  const entry = registry.packs[id] || { active: 'base', versions: [] };
  const { label, when, body } = PROMPTS[id];
  return { id, label, when, active: entry.active || 'base', versions: [{ id: 'base', body, note: 'O texto original', createdAt: '' }, ...entry.versions.map((version) => ({ id: version.id, body: version.body, note: version.note, createdAt: version.createdAt }))] };
}

module.exports = { PROMPTS, momentOf, instructionsFor, writingStyle, view };
