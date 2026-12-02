# @adatechnology/job-queue-module

**Timers duráveis em PostgreSQL**: agende "rode isto às HH:MM" ligado a uma referência do seu domínio
(reserva, pedido, cobrança), cancele ou mude o horário quando o domínio mudar, e deixe um worker
executar com retry, status visível e reprocesso manual. Sem Redis nem broker; sobrevive a restart e deploy.
TypeScript, Drizzle + PostgreSQL, Bun ou Node.

- Schema próprio `job_queue` (tabela `jobs`) com migrations e journal próprios; nunca toca o `public`
- **`schedule` dentro da transação do host**: a reserva e o timer nascem juntos, ou nenhum dos dois
- Idempotente por `idempotencyKey`; `FOR UPDATE SKIP LOCKED` + lease (instâncias não pegam o mesmo job)
- Lease vencido de worker que morreu é retomado; backoff exponencial com jitter; erro permanente não repete
- `./testing`: fila em memória e relógio falso para o teste unitário do host

## Instalação

```bash
bun add @adatechnology/job-queue-module @adatechnology/job-queue-contracts
```

`drizzle-orm` é peer (`>=0.36 <2`).

## Migrations

```ts
import { runJobQueueMigrations } from '@adatechnology/job-queue-module'
import { migrate } from 'drizzle-orm/bun-sql/migrator'

await runJobQueueMigrations({ db, migrate }) // drizzle-orm 1.x: passe layout: 'v1'
```

As migrations vêm em dois formatos (journal para drizzle-orm 0.x e `migrations-v1` para 1.x), como o
`notification-module`. O journal fica em `drizzle.job_queue_migrations`.

## Exemplo: expirar o pré-agendamento 2 h depois, cancelar se a reserva for cancelada

```ts
import { createJobQueueModule } from '@adatechnology/job-queue-module'
import { PermanentJobError } from '@adatechnology/job-queue-contracts'

const HOLD_EXPIRY = 'reservation.hold-expiry'

const jobQueue = createJobQueueModule({
  db,
  logger,
  handlers: {
    [HOLD_EXPIRY]: async ({ job, signal }) => {
      const reservation = await reservations.findById(job.reference.id)
      if (!reservation) throw new PermanentJobError('Reserva não existe mais')
      if (reservation.status !== 'on_hold') return // cancelada ou confirmada no meio: nada a fazer
      await reservations.expire(reservation.id)
    },
  },
  hooks: {
    onExhausted: (job) => alertTeam(`Timer ${job.kind} falhou`, { jobId: job.id }), // sino/e-mail da equipe
  },
  worker: { pollIntervalMs: 1_000, batchSize: 10, leaseSeconds: 60, handlerTimeoutMs: 300_000, backoff: { baseSeconds: 5 } },
})

// no processo de worker do host
jobQueue.worker.start()
process.on('SIGTERM', () => void jobQueue.worker.stop()) // espera handlers em andamento

// cria a reserva E o timer na mesma transação: rollback não deixa timer órfão
await db.transaction(async (transaction) => {
  const reservation = await reservations.createOnHold(transaction, input)
  await jobQueue.queue.schedule(
    {
      kind: HOLD_EXPIRY,
      runAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
      reference: { type: 'reservation', id: reservation.id },
      ownerRef: companyId,
      idempotencyKey: `reservation:${reservation.id}:hold-expiry`,
    },
    { transaction },
  )
})

// reserva cancelada: cancela os timers pendentes (também pode ir na transação do host)
await jobQueue.queue.cancelByReference({ reference: { type: 'reservation', id } })

// pagamento do sinal confirmado: adia o vencimento
await jobQueue.queue.reschedule({ idempotencyKey: `reservation:${id}:hold-expiry`, runAt: newDeadline })
```

## API

`createJobQueueModule({ db, handlers, hooks?, logger?, clock?, worker? })` devolve `{ queue, worker }`.

| `queue` (`JobQueuePort`) | |
|---|---|
| `schedule(params, { transaction? })` | idempotente por `idempotencyKey`; mesma chave devolve o job existente, **mesmo cancelado ou concluído** (não reativa; use outra chave para rearmar) |
| `cancelByReference({ reference, kinds? }, { transaction? })` | cancela só `pending`; devolve quantos. Job em execução continua: o handler confere o estado |
| `reschedule({ idempotencyKey, runAt }, { transaction? })` | só `pending`; `undefined` se não existe ou já não está pendente |
| `listByReference(reference)` | todos os jobs da referência |
| `listFailed({ ownerRef?, limit, cursor? })` | falhas para a tela de status, mais recente primeiro, paginação por cursor; `limit` inteiro de 1 a 500 |
| `retry({ jobId, actor })` | reprocesso manual de `failed`: volta a `pending` agora, zera `attempts` (não o token de claim) e grava `retriedBy`/`retriedAt` |

| `worker` | |
|---|---|
| `start()` / `stop()` | `start` é ignorado enquanto o laço anterior vive; `stop` espera handlers em andamento (`stopTimeoutMs`, padrão 10 s); o que não terminar volta pelo lease |
| `runOnce()` | um tick (retoma abandonados, reivindica, executa); útil em cron ou teste |
| `purgeFinished({ olderThanDays? })` | apaga em lotes de 1000 `done`/`cancelled` antigos (retenção `retentionDays`, padrão 30; roda de hora em hora com o worker ligado). `failed` nunca é apagado sozinho |

Opções do worker: `pollIntervalMs` (1000), `batchSize` (10, **máximo de jobs em execução ao mesmo tempo**: um pool que
reivindica conforme os slots liberam, então um handler lento não trava os outros), `leaseSeconds` (60, renovado por
heartbeat enquanto o handler roda), `handlerTimeoutMs` (`leaseSeconds × 5`; estourou = erro repetível e o `signal` do
handler é abortado), `backoff` (`baseSeconds` 5, `maxSeconds` 3600, `jitterRatio` 0.2), `stopTimeoutMs`,
`retentionDays`. `maxAttempts` por job (padrão 5, a primeira execução conta). O teto do backoff vale depois do jitter.

### Handler: `({ job, signal })`

O handler recebe `{ job, signal }`. `signal` é abortado no timeout (`handlerTimeoutMs`); handlers longos devem
respeitá-lo (`fetch(url, { signal })`). Um handler que ignora o `signal` continua rodando em segundo plano, mas já
sem heartbeat e o job é repetido: por isso **a entrega é pelo menos uma vez e o handler precisa ser idempotente**
(timeout, lease vencido e falha ao gravar a conclusão podem rodar o mesmo job de novo).

### Como o erro é tratado

- `PermanentJobError` → `failed` na hora, sem retry.
- Qualquer outro erro → `pending` com backoff `base × 2^(tentativa-1)` (± jitter, até o teto), `onRetried`.
- Tentativas esgotadas, erro permanente ou **tipo sem handler registrado** → `failed` com `lastError` claro e
  `onExhausted` (uma vez por job).
- Processo que morreu no meio: o lease vence e outro worker retoma; se era a última tentativa, o job vira
  `failed` (motivo "Lease expirado...") em vez de rodar uma a mais.
- Hook que lança não derruba o worker; é logado. Hooks rodam **depois** de o estado ser gravado e **no máximo uma vez**: se o processo morrer entre o commit e o hook, ele se perde. Para alerta confiável, reconcilie por `listFailed`.
- Falha ao gravar a conclusão (banco fora) é logada como `job-queue.job_finalize_failed` (`jobId`, `kind`, nome do erro); o lease vence e o job volta.
- Conclusão, falha e heartbeat usam um **token de claim** (`claim_count`, nunca zera): worker que perdeu o lease (zumbi) nunca sobrescreve o que outro fez, nem depois de um `retry` manual (que zera só `attempts`).

## Fluxo crítico (regras da casa)

| Regra | Como o módulo cumpre |
|---|---|
| Fila persistente | tabela `job_queue.jobs`; restart/deploy não perde timer |
| Idempotente | índice único em `idempotency_key`; conclusão/falha só vale para a reivindicação (`claim_count`) que a obteve |
| Retry com backoff | exponencial com jitter, limite `maxAttempts`, classificação por `PermanentJobError` |
| Status visível | `listFailed` e `listByReference` alimentam a tela da área; `lastError`, `attempts`, `nextRunAt` |
| Reprocesso manual auditado | `retry({ jobId, actor })` grava quem e quando; o host expõe o botão (e o em massa, chamando em lote) |
| Recuperação automática | lease vencido é retomado; `onExhausted` é o gancho para alertar a equipe |
| Sem PII | payload só com ids; logs só com `jobId` e `kind`; mensagem de erro do handler não pode ter dado pessoal |

## Testes do host

```ts
import { createFakeClock, createInMemoryJobQueue } from '@adatechnology/job-queue-module/testing'

const clock = createFakeClock()
const queue = createInMemoryJobQueue({ clock, handlers: { [HOLD_EXPIRY]: expireHold } })
await queue.schedule({ kind: HOLD_EXPIRY, runAt: inTwoHours(clock), reference, idempotencyKey })
clock.advanceMilliseconds(2 * 60 * 60 * 1000)
await queue.runDue()
```

A fila em memória segue as mesmas regras (idempotência, backoff, erro permanente, `onExhausted`), **exceto**
a transação do host, que ela ignora: "rollback não deixa job" só se prova contra Postgres.

## Limites conhecidos

- O worker reivindica **qualquer** `kind`. Com vários serviços, todo worker precisa registrar todos os
  handlers, senão o tipo sem handler vira `failed`. Tipos de serviços diferentes: use um banco/schema por serviço.
- **Dois relógios, de propósito.** Lease, heartbeat e retomada de abandonados usam o `now()` do Postgres (um relógio
  só para todas as instâncias). O `ClockPort` (padrão: relógio do processo) só calcula `runAt`/backoff, o vencimento do
  timer (`next_run_at`), `finished_at` e a retenção; é ele que o relógio falso substitui nos testes. Para testar lease
  expirado contra Postgres, vença o lease por SQL (`lease_until = now() - interval '1 second'`) em vez de avançar o relógio.
