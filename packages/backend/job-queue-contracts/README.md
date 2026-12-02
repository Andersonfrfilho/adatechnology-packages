# @adatechnology/job-queue-contracts

Tipos, portas e erros tipados dos **timers duráveis por referência**: "daqui a 2 horas, expire o
pré-agendamento da reserva", "cancele o timer se a reserva for cancelada". Isomórfico, **sem
dependências**; o comportamento vem do [`@adatechnology/job-queue-module`](../job-queue-module).

## Instalação

```bash
bun add @adatechnology/job-queue-contracts
```

## O que exporta

| Export | Para quê |
|---|---|
| `ScheduleJobParams`, `JobRecord`, `JobStatus` (`pending`, `running`, `done`, `failed`, `cancelled`) | o job e o pedido de agendamento |
| `JobQueuePort` | `schedule`, `cancelByReference`, `reschedule`, `listByReference`, `listFailed`, `retry` |
| `JobHandler` (`({ job, signal }) => Promise<void>`), `PermanentJobError`, `isPermanentJobError` | o que roda e como classificar o erro |
| `JobQueueHooks` (`onExhausted`, `onRetried`), `ClockPort`, `LoggerPort` | observação e testabilidade |
| `validateScheduleParams`, `InvalidJobParamsError`, `JobNotFoundError`, `JobNotRetryableError` | fronteira e erros |

```ts
import { PermanentJobError, type JobHandler } from '@adatechnology/job-queue-contracts'

const expireHold: JobHandler = async ({ job, signal }) => {
  const reservation = await reservations.findById(job.reference.id)
  if (!reservation) throw new PermanentJobError('Reserva não existe mais') // não repete
  if (reservation.status !== 'on_hold') return                              // obsoleto: nada a fazer
  await reservations.expire(reservation.id)                                 // qualquer outro erro: repete com backoff
}
```

## Regras que o contrato impõe

- **`idempotencyKey` é obrigatória.** Mesma chave = mesmo job, nunca uma segunda linha. Job já
  `cancelled` ou `done` é devolvido como está, **não é reativado**: para armar de novo, use outra chave
  (ex.: `reservation:${id}:hold-expiry:v2`).
- **`payload` só leva ids e flags**, nunca dado pessoal (nome, telefone, e-mail, CPF, corpo de mensagem).
  O handler lê o dado atual pela `reference` no momento de rodar. Valores aninhados são recusados.
- **Entrega pelo menos uma vez: o handler é idempotente e relê o estado.** `cancelByReference` só cancela `pending`; um job já em
  execução não é interrompido, então o handler confere se o timer ainda faz sentido.
- **`lastError` é texto para a equipe**: a mensagem do erro do handler não pode carregar dado pessoal.
- **`transaction` é `unknown` de propósito** (o contrato não conhece ORM); o módulo Postgres valida.

## Fluxo crítico

Persistente · idempotente · retry com backoff · status visível (`listFailed`) · reprocesso manual
auditado (`retry({ jobId, actor })`). Detalhes e exemplo de host no README do módulo.
