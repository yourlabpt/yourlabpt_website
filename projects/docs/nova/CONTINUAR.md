# Nova plataforma: continuar a partir daqui

Ponto de entrada para quem retoma, pessoa ou IA. Leia este ficheiro, depois `ESPECIFICACAO.md`.

Ramo: `nova-plataforma`. A plataforma antiga continua em `/projects`, sem mudanças além de uma ligação no menu da pessoa. A nova está em `/projects/nova` e usa a mesma conta, os mesmos projectos e a mesma sessão.

> **Este repositório é público.** Não escreva aqui nomes de clientes, dados de projectos nem código de repositórios privados.

## Onde está cada coisa

| Ficheiro | O que é |
| --- | --- |
| `projects/lib/nova.js` | O modelo (`project.nova`) e todas as mudanças possíveis (`OPS`). Puro, sem Express |
| `projects/lib/nova-routes.js` | As rotas: ler, mudar, comparar com o código, trazer um diagrama, arquivar ou apagar |
| `projects/public/nova/base.js` | Estado, servidor, janelas, peças de ecrã, `FONTES` (o que se lê de onde) |
| `projects/public/nova/desenho.js` | A mesa de desenho, os níveis, a comparação, os acessos |
| `projects/public/nova/paginas.js` | `PAGINAS`: as onze páginas, com `guiado` e `tabs` |
| `projects/public/nova/app.js` | Entrar, lista de projectos, menu, endereço, vista do cliente, procurar |
| `projects/tests/nova.test.js` | Os testes do modelo |
| `projects/api.js` | Só quatro sítios: registo das rotas, `/projects/nova`, e as listas que escondem o lixo e o arquivado |

## Como acrescentar uma função

1. Se guarda alguma coisa nova: uma operação em `OPS` (`lib/nova.js`) e um teste. Se a plataforma já o faz, use a rota que existe com `pedir(...)`.
2. Na página, em `paginas.js`: uma linha com `ac('Nome', função)`. Perguntas à pessoa vão numa `janela(...)`.
3. Se passou da antiga para a nova, troque o `naAntiga(...)` e mude a coluna na `ESPECIFICACAO.md`.
4. Ao mexer em `public/nova/`, suba o `?v=` em `public/nova/index.html`.

## Correr e testar

```
cd projects && node --test tests/nova.test.js     # só o modelo
node --test tests/*.test.js                       # tudo
```

Quatro testes já falhavam antes deste ramo e não têm a ver com ele: CityPass agent runtime, digitalizept boilerplates (13×2), digitalizept etapa/resultado (cores), digitalizept lead process (service worker).

Para experimentar sem tocar nos dados: copie a pasta do repositório para outro sítio, apague `projects/data`, e arranque lá:

```
cd server && npm install
REQ_PLATFORM_SUPER_ADMIN_EMAIL=eu@example.com REQ_PLATFORM_SUPER_ADMIN_PASSWORD=uma-qualquer PORT=3911 node server.js
```

## Estado

- [x] Modelo, rotas e testes
- [x] As onze páginas, com Guiado e Tudo, em computador e telemóvel
- [x] Subprojectos em todas as páginas
- [x] Mesa de desenho, níveis, «Ver como», vistas e versões
- [x] Comparar com o código, experimentado num repositório real
- [x] Canvas com versões e o que rever; ciclos; decisões adiadas; lixo de 30 dias
- [x] Rever e juntar mudanças da IA (as rotas são as que já existiam; falta experimentar com uma mudança verdadeira)
- [x] Crítica da IA ao desenho, em perguntas, e o desenho enviado com cada tarefa (experimentada com um modelo simulado; falta com o verdadeiro)
- [ ] O que está em «Falta» na tabela da `ESPECIFICACAO.md`

## A seguir, por esta ordem

1. O dono experimenta com um projecto real e confirma os quatro desvios da `ESPECIFICACAO.md`.
2. Experimentar «Rever e juntar» com uma mudança real do Claude.
3. Pedir uma crítica com a chave verdadeira da DeepInfra e ler as perguntas: se derem a resposta ou forem vagas, afinar o método em `skills/_packs/criticar-desenho/SKILL.md`.
4. Passar para a nova o que ainda abre a antiga, página a página. Comece por Decisões (escrever uma nova) e Requisitos (fases e ordem).
5. Jornadas, dados e código função a função.
6. Sinais do servidor em Observar, e publicar pela plataforma.
7. Só quando a coluna «Abre a antiga» estiver vazia: `/projects` passa a abrir a nova, e apagam-se as páginas antigas.

## Pôr no servidor

1. Reveja o ramo e junte-o a `master`.
2. No servidor, **com os dados do servidor protegidos**:

```
KEEP_SERVER_DATA=1 ./scripts/deploy-pull.sh
```

Sem `KEEP_SERVER_DATA=1`, o script repõe os ficheiros de `projects/data` que estão no repositório por cima dos do servidor. A nova plataforma guarda o seu trabalho nesses ficheiros, por isso perdia-se (fica uma cópia ao lado, em `yourlab-deploy-backups`).

3. Abra `/projects/nova`. Não há migração: `project.nova` nasce vazio na primeira mudança.

Voltar atrás: `git revert` da junção e o mesmo comando. A antiga ignora `project.nova`.

## O que foi apagado neste ramo

`projects/data/platform 2.db-shm` e `platform 2.db-wal`: sobras de uma cópia da base de dados que nenhum código lê. As páginas antigas **não** foram apagadas, porque ainda têm funções que a nova só abre. Os `.pre-hybrid.bak` também ficam: o código de reparação usa-os.
