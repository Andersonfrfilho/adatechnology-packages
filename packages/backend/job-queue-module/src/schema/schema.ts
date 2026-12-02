/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { sql } from 'drizzle-orm'
import { check, index, integer, jsonb, pgSchema, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core'

// Schema Postgres dedicado: o módulo nunca escreve em `public`.
export const jobQueueSchema = pgSchema('job_queue')

// varchar + CHECK em vez de ENUM nativo (`code-standart.md` §8); valores espelham `JobStatus`.
export const jobs = jobQueueSchema.table(
  'jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: varchar('kind', { length: 128 }).notNull(),
    status: varchar('status', { length: 16 }).notNull().default('pending'),
    runAt: timestamp('run_at', { withTimezone: true }).notNull(),
    nextRunAt: timestamp('next_run_at', { withTimezone: true }).notNull(),
    leaseUntil: timestamp('lease_until', { withTimezone: true }),
    // Tentativas do ciclo atual (zera no `retry` manual); decide quando esgotar.
    attempts: integer('attempts').notNull().default(0),
    // Token de fencing: +1 a cada reivindicação, nunca zera. Conclusão/falha/heartbeat só valem com o token que reivindicou.
    claimCount: integer('claim_count').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    referenceType: varchar('reference_type', { length: 64 }).notNull(),
    referenceId: varchar('reference_id', { length: 128 }).notNull(),
    ownerRef: varchar('owner_ref', { length: 128 }),
    // Só ids e flags (nunca dado pessoal): o handler lê o dado atual pela referência.
    payload: jsonb('payload')
      .notNull()
      .default(sql`'{}'::jsonb`),
    idempotencyKey: varchar('idempotency_key', { length: 255 }).notNull(),
    lastError: varchar('last_error', { length: 512 }),
    retriedBy: varchar('retried_by', { length: 128 }),
    retriedAt: timestamp('retried_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('idx_jobs_idempotency_key').on(table.idempotencyKey),
    // Consulta de poll: pendentes vencidos.
    index('idx_jobs_poll').on(table.status, table.nextRunAt),
    // Retomada de lease vencido.
    index('idx_jobs_lease').on(table.status, table.leaseUntil),
    index('idx_jobs_reference').on(table.referenceType, table.referenceId),
    // Tela de falhas e limpeza por retenção.
    index('idx_jobs_finished').on(table.status, table.finishedAt),
    check('jobs_status_check', sql`${table.status} IN ('pending', 'running', 'done', 'failed', 'cancelled')`),
    check('jobs_running_lease_check', sql`${table.status} <> 'running' OR ${table.leaseUntil} IS NOT NULL`),
    check('jobs_attempts_check', sql`${table.attempts} >= 0`),
    check('jobs_max_attempts_check', sql`${table.maxAttempts} >= 1`),
  ],
)
