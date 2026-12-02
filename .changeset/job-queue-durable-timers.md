---
'@adatechnology/job-queue-contracts': minor
'@adatechnology/job-queue-module': minor
---

Novo par `job-queue-*`: timers duráveis por referência em PostgreSQL. `schedule` idempotente por `idempotencyKey` e atômico com a transação do host, `cancelByReference`, `reschedule`, `listFailed` e `retry` manual auditado (quem e quando). Worker com `FOR UPDATE SKIP LOCKED` + lease, backoff exponencial com jitter, `PermanentJobError` sem retry, retomada de lease vencido, `onExhausted`/`onRetried`, retenção e parada graciosa. `./testing` traz fila em memória e relógio falso. Primeira publicação sai `0.1.0`.
