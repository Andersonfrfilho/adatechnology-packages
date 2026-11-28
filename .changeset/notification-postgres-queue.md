---
'@adatechnology/notification-module': minor
---

Fila durável em Postgres para o envio de notificações: `createPostgresQueue` em `@adatechnology/notification-module/queue/postgres`. Nova tabela `notification.queue_jobs` (migration `0002`, nos dois layouts), reivindicação com `FOR UPDATE SKIP LOCKED` e lease, retry com backoff, parada graciosa e retenção. Funciona com Drizzle sobre Bun SQL, postgres.js e node-postgres.
