# CLAUDE.md — @adatechnology/job-queue-module

Implementação Postgres da `JobQueuePort` (contratos em `@adatechnology/job-queue-contracts`).

## Mapa

| Arquivo | O que é |
|---|---|
| `schema/schema.ts` | `pgSchema('job_queue')`, tabela `jobs`; varchar + CHECK, nunca ENUM |
| `migrations/` + `migrations-v1/` | mesmo SQL em dois formatos (journal 0.x e pastas 1.x); `migrations.test.ts` cobra igualdade byte a byte |
| `postgres/PostgresJobQueue.ts` | `schedule`/`cancel`/`reschedule`/`list`/`retry`; só `db.execute(sql)`, funciona com qualquer driver |
| `postgres/claim.ts` | `claimDueJobs`: `FOR UPDATE SKIP LOCKED` + lease; `running` vencido só volta se `attempts < max_attempts` |
| `postgres/JobWorker.ts` | pool de concorrência, timeout de handler com `AbortSignal`, heartbeat, backoff, abandonados, purge em lotes, stop gracioso |
| `shared/retryPolicy.ts` | backoff e decisão de falha (pura; compartilhada com a fila em memória) |
| `testing/index.ts` | `createInMemoryJobQueue` + `createFakeClock` (subpath `./testing`) |

## Invariantes

- Lease, heartbeat e retomada usam o `now()` do banco; o `ClockPort` só calcula `runAt`/backoff, vencimento (`next_run_at`),
  `finished_at` e retenção (passado como `::timestamptz`).
- Conclusão, falha e heartbeat só atualizam `WHERE status = 'running' AND claim_count = <token da reivindicação>` (nunca zera; `attempts` zera no retry):
  worker que perdeu o lease não sobrescreve o que outro fez.
- `schedule`/`cancelByReference`/`reschedule` aceitam `{ transaction }` (o `tx` do Drizzle do host).
- **Ao gerar migration nova com `db:generate`, crie a pasta v1 correspondente** (`<when UTC>_<nome sem índice>/migration.sql`).
- Sem PII: payload com ids; logs só `jobId`/`kind`/nome do erro.

## Testes

```bash
pnpm --filter @adatechnology/job-queue-module run test                       # unitários (integração é pulada)
DATABASE_URL=postgres://postgres:pg@localhost:55433/postgres pnpm --filter @adatechnology/job-queue-module run test
# Postgres local: docker run --rm -p 55433:5432 -e POSTGRES_PASSWORD=pg postgres:17-alpine
```

A integração cria e descarta o próprio banco (`job_queue_it_<timestamp>`).
