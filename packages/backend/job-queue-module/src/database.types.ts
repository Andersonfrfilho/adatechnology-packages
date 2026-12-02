/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'

/**
 * `PgDatabase` (e não `PgAsyncDatabase`, que só existe no drizzle-orm 1.x): o peer aceita
 * `>=0.36 <2` e os hosts do ecossistema estão na 0.45. O módulo só usa `db.execute(sql)`, então
 * funciona com qualquer driver (Bun SQL, postgres.js, node-postgres).
 */
// `any` nos dois esquemas: um `db` de host tipado com o schema dele precisa ser atribuível aqui, e `unknown`/`never` quebram a variância.
export type JobQueueDatabase = PgDatabase<PgQueryResultHKT, any, any>

/** O que o módulo precisa de `db` ou de uma transação do host: só `execute`. */
export type JobQueueExecutor = Pick<JobQueueDatabase, 'execute'>
