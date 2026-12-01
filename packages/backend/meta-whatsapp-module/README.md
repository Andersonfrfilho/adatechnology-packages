# @adatechnology/meta-whatsapp-module

Módulo de conversa sobre WhatsApp Cloud API: schema e migrations próprios (`meta_whatsapp`),
repositórios, use cases (envio, transcript, atendimento humano, fluxos) e webhook — tudo atrás de
portas que o host injeta. Tipos e portas vivem em `@adatechnology/meta-whatsapp-contracts`.

O módulo não lê `process.env` nem abre conexão: `db`, credenciais, storage, cache e fila chegam por
parâmetro.

## Instalação

```bash
bun add @adatechnology/meta-whatsapp-module @adatechnology/meta-whatsapp-contracts drizzle-orm
```

`drizzle-orm` é peer dependency (`>=0.36 <2`): o módulo usa a conexão do host.

## Migrations

O pacote publica as mesmas migrations em dois formatos, porque os migrators do drizzle-orm não se
entendem:

| Formato | Pasta | Migrator |
|---|---|---|
| `v1` (padrão) | `dist/migrations/<timestamp>_<nome>/migration.sql` | drizzle-orm 1.x |
| `journal` | `dist/migrations-journal/` (`meta/_journal.json` + `NNNN_<nome>.sql`) | drizzle-orm 0.36–0.45 |

```ts
import { migrate } from 'drizzle-orm/postgres-js/migrator' // ou node-postgres, bun-sql…
import { runMetaWhatsAppMigrations } from '@adatechnology/meta-whatsapp-module'

await runMetaWhatsAppMigrations({ db, migrate, layout: 'journal' }) // drizzle-orm 0.x
await runMetaWhatsAppMigrations({ db, migrate })                    // drizzle-orm 1.x (padrão)
```

Sem `layout`, o módulo tenta `v1` e cai para `journal` quando o migrator 0.x recusa a pasta (a recusa
acontece antes de qualquer SQL). O journal fica em `drizzle.meta_whatsapp_migrations`, separado do
journal do host. **Só se sobe: 0.x → 1.x, nunca de volta.** Os dois migrators gravam na mesma tabela
com critérios diferentes, e voltar ao 0.x depois de rodar com 1.x pode reaplicar migration já
aplicada. Para chamar o migrator por conta própria:
`metaWhatsAppMigrationsFolder({ layout: 'journal' })` + `META_WHATSAPP_MIGRATIONS_TABLE`.

Nos dois formatos o SQL é idêntico, e o `when` do journal é o timestamp do nome da pasta v1 — o mesmo
`created_at` que o migrator 1.x grava. Depois de `db:generate`, rode
`bun scripts/generate-journal-migrations.ts`; o `migrations.test.ts` reprova divergência.

## Montando o módulo

```ts
import { createMetaWhatsAppModule } from '@adatechnology/meta-whatsapp-module'

const whatsapp = createMetaWhatsAppModule({
  db,
  config: { phoneNumberId, accessToken, webhookVerifyToken, appSecret },
  nonceStore,                        // anti-replay do webhook (Redis, Postgres…)
  providers: { objectStorage, realtime, inboundQueue },
  hooks: { onMessageReceived, onConversationModeChanged },
})
```

As conversas automáticas são grafos de fluxo editados no editor do `@adatechnology/conversations-ui`
e interpretados por `whatsapp.flows` (`FlowInterpreter`); ações do produto entram por
`whatsapp.flows.registerFlowAction`. O simulador de conversa do mesmo pacote
(`ConversationSimulatorPanel` + `createPreviewBridgeClient`) entrega pelo webhook real, assinado no
servidor.

`db` é a conexão Drizzle do host. Em drizzle-orm 1.x o tipo é o `PgAsyncDatabase` exato; em 0.36–0.45
(onde `PgAsyncDatabase` não existe) o módulo checa contra a forma mínima `MetaWhatsAppDatabaseShape`
(`select`, `insert`, `update`, `delete`, `execute`, `transaction`) — um `Pool` do `pg` não passa.

Eventos de tempo real em `conv:<número>` (`message`, `message-status`, `mode-changed`,
`human-requested`) trazem `companyId` no payload: o canal é por número, e o host com várias empresas
não precisa buscar a sessão para saber de quem é o evento.

Sem Redis: ver [`docs/postgres-only.md`](./docs/postgres-only.md) (nonce store e fila em tabela).
Durabilidade do webhook: [`docs/webhook-durability.md`](./docs/webhook-durability.md).

## Mensagens interativas

```ts
await whatsapp.conversations.send.sendInteractive({
  companyId,
  whatsappNumber,
  sender: 'bot',
  startState: 'start',
  interactive: {
    kind: 'list',
    body: 'Qual horário?',
    buttonLabel: 'Ver horários',
    sections: [
      { title: 'Manhã', rows: [{ id: 'morning_9', title: '09:00', description: 'Unidade centro' }] },
      { title: 'Tarde', rows: [{ id: 'afternoon_14', title: '14:00' }] },
    ],
  },
})

await whatsapp.conversations.send.sendInteractive({
  companyId,
  whatsappNumber,
  sender: 'agent',
  agentUserId,
  startState: 'start',
  interactive: { kind: 'buttons', body: 'Confirma?', buttons: [{ id: 'confirm', title: '✅ Confirmar' }] },
})
```

Mesmo caminho do `sendText`: janela de 24h (`WindowExpiredError`), envio pelo canal e registro no
transcript (`type: 'interactive'`, `content` = corpo, `payload.interactive` = a mensagem com ids e
títulos), idempotente pelo `waMessageId`. Antes de tudo, os limites de `WHATSAPP_CHOICE_LIMIT` são
conferidos e a violação vira `InteractiveLimitExceededError` (422) com **todas** as violações em
`violations`:

| Campo | Limite |
|---|---|
| botões | 1 a 3, título ≤ 20 |
| linhas de lista | 1 a 10 no total, título ≤ 24, descrição ≤ 72 |
| seções | até 10; título ≤ 24, obrigatório com mais de uma |
| rótulo do botão da lista | ≤ 20 |
| corpo | ≤ 1024 |
| ids | únicos na mensagem |

Os caracteres são contados por code point (um emoji = 1). Para validar ao publicar um fluxo, use
`listInteractiveLimitViolations` dos contracts. Canal sem `sendInteractiveButtons` recebe os botões
como lista (`fallbackListLabel`, padrão `DEFAULT_FALLBACK_LIST_LABEL`).

## Atendimento humano e auditoria

```ts
await whatsapp.conversations.requestHuman.execute({ companyId, whatsappNumber })           // fila "aguardando"
await whatsapp.conversations.takeover.execute({ companyId, whatsappNumber, agentUserId })  // atendente assume
await whatsapp.conversations.release.execute({ companyId, whatsappNumber, actorId })       // volta ao bot

hooks: {
  onConversationModeChanged: async (change) => {
    // change: { companyId, whatsappNumber, kind: 'takeover' | 'release' | 'human-requested',
    //           mode, assignedUserId, actorId, occurredAt }
    await auditTrail.record(change)
  },
}
```

O hook roda depois de a mudança estar gravada; erro lançado nele sobe para quem chamou. `takeover`
aceita `actorId` quando quem executa não é o próprio atendente (padrão: `agentUserId`); em `release` e
`requestHuman`, `actorId` omitido é `null` (o sistema). `requestHuman` também dispara
`onHumanRequested`.

## Atribuição de anúncio (clique para o WhatsApp)

A primeira mensagem de quem clicou num anúncio traz `message.referral` (`source_url`, `source_id`,
`source_type`, `headline`, `body`, `media_type`, `image_url`, `video_url`, `thumbnail_url`, `ctwa_clid`;
campos novos da Meta passam sem quebrar). O `onMessageReceived` já a recebe, mas não roda com a conversa
em atendimento humano; para registrar a atribuição sempre, use o hook próprio:

```ts
hooks: {
  onReferralReceived: async ({ companyId, referral, message, session, contact }) => {
    // session é null quando a conversa ainda não tem sessão gravada
    await adAttribution.record({ companyId, clickId: referral.ctwa_clid, sourceId: referral.source_id })
  },
}
```

Roda uma vez por mensagem com `referral`, antes da checagem de modo, em bot e em humano. Erro lançado
sobe (a fila reenvia). O módulo nunca loga o `referral` nem o número.

## Runner de fluxo

Com `features.flowRunner`, o próprio módulo dirige a conversa pelo grafo publicado depois que
`onMessageReceived` devolve `'continue'` (ou quando não há hook): envia a pergunta, botões (até 3
opções simples) ou lista (com descrição e seção), valida a resposta, avança, grava posição e contexto
numa escrita só, registra tudo no transcript e segue saltos `flow:<chave>`. **Desligado por omissão**
— host que já dirige o próprio fluxo continua igual.

```ts
const whatsapp = createMetaWhatsAppModule({
  // ...
  features: {
    flowRunner: {
      startFlowKey: 'main',
      timeZone: 'America/Sao_Paulo',
      cancelMessage: 'Tudo bem! Cancelei por aqui.', // texto da palavra global 'cancel'
      globalKeywords: [
        { keywords: ['menu', 'início'], target: 'restart' },
        { keywords: ['atendente', 'pessoa'], target: 'handoff', match: 'word' },
        { keywords: ['sair', 'cancelar'], target: 'cancel' },
        { keywords: ['voltar'], target: 'back' },
      ],
      handoff: {
        message: 'Já chamei alguém da equipe, {{contactFirstName}}.',
        outOfHoursMessage: 'Estamos fechados agora. Respondemos às 8h.',
        businessHours: {
          timeZone: 'America/Sao_Paulo',
          windows: [1, 2, 3, 4, 5].map((weekday) => ({ weekday, start: '08:00', end: '18:00' })),
          closedDates: ['2026-12-25'],
        },
      },
      resolveVariables: async ({ session }) => ({ unitName: await units.nameFor(session.companyId) }),
    },
  },
  hooks: {
    // Nunca o número inteiro no log (é dado pessoal): etapa, fluxo, nó e os 4 últimos dígitos.
    onFlowRunnerError: (error, { stage, flowKey, nodeId, whatsappNumber }) =>
      logger.error('flow_runner_failed', { stage, flowKey, nodeId, contact: `****${whatsappNumber.slice(-4)}` }),
  },
})

// Ação do produto: o contexto devolvido aparece no nó seguinte por {{code}}.
whatsapp.flows!.registerFlowAction('create_request', async ({ session, context }) => {
  const request = await requests.create({ companyId: session.companyId, date: context.date })
  return { context: { code: request.code } }
})

// Opções calculadas na hora, com "ver mais" automático.
whatsapp.flows!.registerDynamicChoiceProvider('free_slots', async ({ context, page, pageSize }) => {
  const slots = await agenda.freeSlots({ date: String(context.date), offset: page * pageSize, limit: pageSize + 1 })
  return {
    options: slots.slice(0, pageSize).map((slot) => ({ id: slot.id, title: slot.label, description: slot.room })),
    hasMore: slots.length > pageSize,
  }
})
```

| No nó | O que o runner faz |
|---|---|
| `question` + `questionType` | valida (`date`, `time`, `int`, `money`, `cpf`, `text`) e guarda o valor convertido em `contextKey` (data `yyyy-mm-dd`, horário `HH:MM`, número) |
| `validation` | `minDate: 'today'`, `afterContextKey`, `minTime`/`maxTime`, `windowsContextKey`, `min`/`max`, `minLength`/`maxLength` |
| `skipKeywords` | a resposta pula a pergunta: `contextKey` recebe `null` |
| resposta inválida | `fallbackMessage` (ou `rejectionMessages` / texto padrão) e repergunta; na `maxInvalidAnswers`ª (padrão 2) chama uma pessoa |
| `menu` / `choice` | aceita toque, número ("2"), id, rótulo ou palavras do rótulo — o rótulo **como o cliente viu**, com `{{chave}}` já resolvido; `optionDetails` dá descrição e seção |
| `listButtonLabel` (nó ou config) | texto do botão que abre a lista (até 20 caracteres), com `{{chave}}` interpolado como o título das opções; interpolado acima de 20, a escolha sai numerada |
| `next.byKeyword` | texto livre com a palavra (sem acento/caixa) vai ao destino — FAQ sem menu; na primeira mensagem também vale |
| `dynamic_choice` | opções do provedor em `choiceProvider`, páginas de 9 + "ver mais", id escolhido em `contextKey` |
| `directMessage` | enviado ao entrar no nó, com `{{chave}}` interpolado (contexto, variáveis do host, `contactName`, `contactFirstName`) |
| `action` sem `actionKind` | nó de mensagem: envia o `directMessage` e segue |
| action que devolve `next` | o handler escolhe o destino na hora (`return { next: 'lotado' }`) e vence o `next` do nó; declare os destinos possíveis em `possibleNext` para o editor desenhar esses caminhos (o runtime não lê a lista) |
| `actionKind: 'handoff'` | `requestHuman` (dispara `onHumanRequested` e `onConversationModeChanged`) + mensagem conforme o horário; `handoffWithinBusinessHours` vai para o contexto |

**Garantias de execução**

- **Um turno por conversa de cada vez.** O runner roda dentro de `pg_advisory_xact_lock` por
  empresa+número (`PostgresAdvisoryFlowTurnLock`, padrão): duas mensagens do mesmo cliente nunca leem a
  mesma posição. Custa uma conexão do pool por conversa em atendimento simultâneo; troque por outro
  lock em `providers.flowTurnLock`.
- **No máximo uma vez por mensagem.** A primeira escrita do turno grava o id da mensagem
  (`__flow.lastInboundId`) antes de qualquer envio; reentrega da Meta ou retentativa da fila devolve
  `'duplicate'` sem reenviar nem reavisar a equipe. Erro depois dessa escrita **não sobe** — vai para
  `onFlowRunnerError` (ou é descartado sem o gancho) e a conversa fica no último ponto gravado. Erro
  antes dela (leitura do grafo, banco fora) sobe, e a retentativa é segura.
- **Retentativa do envio (`sendRetry`).** Cada mensagem do turno é retentada sozinha (padrão 3 tentativas, espera
  500 ms e 1 s, teto de 5 s), então o que já saiu nunca é reenviado. Só repete falha de rede antes de a Meta receber
  a mensagem (`isTransientSendError`); recusa da Meta, erro de banco depois do envio e janela expirada sobem na
  primeira vez. Timeout **não** repete por padrão (a Meta pode ter aceitado e a Cloud API não tem chave de
  idempotência); quem prefere repetir passa `sendRetry.shouldRetry`. As esperas rodam com o lock da conversa preso,
  por isso o total é curto. Esgotadas as tentativas, o erro segue para `onFlowRunnerError`, agora com
  `details.send = { attempts, messageKind, isTransient }` para o host avisar a equipe. Não cobre a mensagem do
  encaminhamento (`handoff`) nem mídia de ação.
- **Fuso obrigatório.** `timeZone` (ou `handoff.businessHours.timeZone`, quando fixo) define "hoje";
  sem ele o módulo falha na montagem. Servidor em UTC aceitaria "hoje" errado entre 21h e meia-noite.
- **Variáveis do host vencem.** Em `{{chave}}`, `resolveVariables`, `contactName` e `contactFirstName`
  têm precedência sobre as respostas guardadas no contexto — uma resposta não troca o nome que o
  sistema conhece. Use chaves distintas para o que o cliente responde.
- **Áudio, imagem e afins** num nó que espera texto recebem `nonTextAnswerMessage` e a pergunta de novo,
  sem contar tentativa. Quem transcreve áudio responde pelo `onMessageReceived`. Botão de template
  (`type: 'button'`) vale pelo texto do botão.
- **Resposta fora das opções**: `unmatchedChoice: 'reask'` (padrão) repergunta e conta tentativa;
  `'default'` (no runner ou no nó) segue `next.default` guardando o texto — o comportamento do
  interpretador puro. O editor avisa quando um `default` ficaria sem efeito.
- **Grafo removido**: conversa parada num fluxo que não existe mais volta ao início do fluxo de partida
  e o erro sai em `onFlowRunnerError`.

Palavra global: `match: 'exact'` (padrão) só vale quando a mensagem inteira é a palavra; `match: 'word'` vale
quando a palavra (ou frase) aparece inteira dentro da mensagem ("quero falar com o atendente"), sem acento e
sem caixa, e nunca como pedaço de outra palavra. Havendo várias, vence a mais longa.

Depois de um encaminhamento que encerra o fluxo, a conversa fica em silêncio até alguém assumir ou
devolver ao bot (`whileAwaitingHuman: 'continue'` muda isso). Palavras globais continuam valendo:
"menu" reabre o fluxo **sem** tirar o pedido da fila (a equipe ainda responde).
`whatsapp.flows.runner.start({ companyId, whatsappNumber })` abre o fluxo sem esperar mensagem.
Contexto reservado: `__flow` (tentativas e página da escolha dinâmica).

**Horário (`questionType: 'time'`)** aceita `12:30`, `12h30`, `12h`, `9h` e guarda `HH:MM`. Número solto
("12") é recusado. `minTime`/`maxTime` são inclusivos; `windowsContextKey` aponta a chave do contexto com
as faixas permitidas — `[{ start: '11:00', end: '14:00' }]` ou `['11:00-14:00', '22:00-02:00']` (faixa
que vira a meia-noite vale) — que uma action ou `resolveVariables` preenche antes da pergunta. Sem lista
nessa chave, não há restrição. Motivos de recusa: `before-min-time`, `after-max-time`,
`outside-allowed-windows`.

**Validador do host** (`validateAnswer`): roda depois que a validação do pacote aceitou a resposta de uma
pergunta (não de escolha, nunca de resposta pulada) e recebe o valor já convertido. Recusa conta como
resposta inválida, com o mesmo mecanismo de nova tentativa e encaminhamento:

```ts
validateAnswer: async ({ companyId, node, value }) => {
  if (node.questionType !== 'time') return undefined
  const isFree = await agenda.isFree({ companyId, time: String(value) })
  return isFree ? undefined : { isValid: false, message: 'Às {{time}} não temos vaga. Outro horário?' }
},
```

Sem `message`, vale `rejectionMessages['rejected-by-host']`. Se o validador lançar, o erro vai para
`onFlowRunnerError` (`stage: 'validate-answer'`) e a resposta é aceita.

**Textos por empresa.** `defaultFallbackMessage`, cada `rejectionMessages[motivo]`,
`nonTextAnswerMessage`, `handoff.message` e `handoff.outOfHoursMessage` aceitam texto fixo **ou** um
resolvedor `(ctx) => string | undefined` (síncrono ou não), chamado a cada uso com
`{ companyId, whatsappNumber, kind, rejection?, nodeId?, flowKey? }` — é como servir textos editados
por empresa (modelos do módulo de notificação, idioma). `undefined` segue a cadeia de sempre (nó →
motivo → padrão do host → padrão do pacote); erro do resolvedor vai para `onFlowRunnerError`
(`stage: 'text'`) e vale o padrão. O texto devolvido aceita `{{chave}}`.

```ts
defaultFallbackMessage: ({ companyId }) => templates.text(companyId, 'bot.fallback'),
rejectionMessages: {
  'outside-allowed-windows': ({ companyId }) => templates.text(companyId, 'bot.time-outside-hours'),
},
handoff: {
  // `kind` diz se é dentro ('handoff') ou fora ('handoff-out-of-hours') do horário.
  message: ({ companyId, kind }) => templates.text(companyId, `bot.${kind}`),
},
```

Guia completo: [`docs/front-desk-bot-with-flows.md`](./docs/front-desk-bot-with-flows.md).

### Seed de grafos: atualizar o que ninguém editou

Cada grafo guarda `origin` (`'seed'` ou `'edited'`) e `seedVersion`. O produto semeia com
`module.flows.create.execute({ ..., seedVersion: 'v3' })` (grafo nasce `seed`); qualquer salvamento pelo editor
(`module.flows.save`) vira `edited`, **mesmo que o payload traga `origin: 'seed'`**. Quando o seed muda, o produto
chama o reseed no boot, para cada grafo:

```ts
const result = await module.flows.reseed.execute({
  companyId, key: 'order', seedVersion: 'v4', content: { label, startNodeId, nodes },
})
// 'updated' (trocou e subiu a versão) | 'current' (já está na v4) | 'edited' (alguém mexeu: intocado) | 'missing'
```

A condição `origin = 'seed'` vai no próprio `UPDATE`, então uma edição concorrente nunca é sobrescrita. Grafos que já
existiam antes do campo viram `edited` (sem como saber): só apagar e recriar os troca, uma vez.

## Respostas rápidas

Texto pronto por empresa que o atendente chama com `/atalho` no composer do `conversations-ui`. O módulo
guarda (`meta_whatsapp.quick_replies`, migration aditiva) e expõe casos de uso e rotas; **só texto, sem
anexos**.

| Campo | Regra |
|---|---|
| `title` | 1 a 40 caracteres |
| `shortcut` | `^[a-z0-9-]{1,20}$`, único por empresa (outra empresa pode usar o mesmo) |
| `body` | 1 a 1000 caracteres, com `{{marcador}}` onde entra o dado da conversa |
| `sortOrder` | opcional; sem ele a resposta nova vai para o fim, e a lista sai por `sortOrder`, depois título |
| por empresa | no máximo 500 (`422 QUICK_REPLY_LIMIT_REACHED`) |

Rotas prontas (tabela do `module-http`, as mesmas do `catalog-module` e companhia). O `companyId` vem da
identidade, nunca do corpo; resposta de outra empresa responde `404`:

```ts
import { createMetaWhatsAppQuickReplyRoutes } from '@adatechnology/meta-whatsapp-module'
import { createModuleFetchRouter } from '@adatechnology/module-http/fetch'

const quickReplyRoutes = createMetaWhatsAppQuickReplyRoutes({
  module: whatsapp,
  // opcional — padrão: escrita exige `quick-replies:write`, leitura é de qualquer agente autenticado
  scopes: { write: ['admin'], read: ['admin', 'agent'] },
})
const http = createModuleFetchRouter({ routes: quickReplyRoutes, basePath: '/v1/whatsapp', authResolver })
```

| Rota | Quem | Resposta |
|---|---|---|
| `GET /quick-replies?search=` | agente autenticado (`scopes.read`, se o host exigir) | `200 { data: WhatsAppQuickReply[] }`; a busca olha título, atalho e texto |
| `POST /quick-replies` | `quick-replies:write` | `201 { data }`; `409 QUICK_REPLY_SHORTCUT_TAKEN` |
| `PUT /quick-replies/:id` | `quick-replies:write` | `200 { data }`; troca título, atalho e texto (`sortOrder` só se vier) |
| `DELETE /quick-replies/:id` | `quick-replies:write` | `204`; `404 QUICK_REPLY_NOT_FOUND` |

Corpo inválido volta `400` com todos os problemas em `error.issues[{ path, message }]`. Quem monta as
rotas por conta própria usa `module.quickReplies.{ list, create, update, delete }` — cada um recebe
`companyId`. Os schemas, limites e erros vêm de `@adatechnology/meta-whatsapp-contracts`
(`whatsAppQuickReplyInputSchema`, `QUICK_REPLY_LIMITS`, `QuickReplyShortcutTakenError`…).

No painel, `createMetaWhatsAppQuickRepliesClient({ baseUrl: '/v1/whatsapp', getHeaders })`, do
`@adatechnology/conversations-ui`, entrega as quatro funções da porta (`listQuickReplies`,
`createQuickReply`, `updateQuickReply`, `deleteQuickReply`) para `ConversationsApi` ou direto para o
`QuickRepliesWorkspace`/`QuickRepliesPicker`.

## Contatos do simulador

Com `features.previewContacts`, envio para número que começa com `0` (`isPreviewContact`; nenhum
`wa_id` real começa com zero) volta `preview.<uuid>` sem chamar a Meta. Janela, transcript, SSE e
status seguem iguais. É opt-in nas duas pontas: o servidor liga `features.previewContacts` e o
simulador do `conversations-ui` passa `from: DEFAULT_PREVIEW_CONTACT` (o `from` continua obrigatório e
é usado como veio — quem não muda nada continua com o mesmo contato e a mesma conversa). Só um lado
ligado não serve: sem a flag, o servidor responderia pela Meta a um número que não existe.

Na rota da ponte do simulador, monte o payload com o `phone_number_id` deste módulo — com o padrão
do builder, o filtro de número descartava a entrega. **A rota assina com o app secret: exige a sessão
autenticada do painel e nunca é registrada em produção** (quem a alcança forja mensagens de qualquer
número). Registre-a só onde `features.previewContacts` está ligado:

```ts
const payload = whatsapp.webhook.buildPreviewPayload(command) // command: PreviewInboundCommand
const rawBody = JSON.stringify(payload)
await whatsapp.webhook.receive.execute({ companyId, rawBody, signatureHeader: sign(rawBody, appSecret) })
```
