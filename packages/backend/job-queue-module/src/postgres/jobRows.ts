/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { JobPayload, JobRecord, JobStatus } from '@adatechnology/job-queue-contracts'
import { sql } from 'drizzle-orm'

export type JobRow = {
  readonly id: string
  readonly kind: string
  readonly status: string
  readonly run_at: Date | string
  readonly next_run_at: Date | string
  readonly attempts: number | string
  readonly max_attempts: number | string
  readonly reference_type: string
  readonly reference_id: string
  readonly owner_ref: string | null
  readonly payload: JobPayload | string | null
  readonly idempotency_key: string
  readonly last_error: string | null
  readonly retried_by: string | null
  readonly retried_at: Date | string | null
  readonly created_at: Date | string
  readonly updated_at: Date | string
  readonly finished_at: Date | string | null
  readonly claim_count?: number | string
}

const JOB_COLUMNS_TEXT =
  'id, kind, status, run_at, next_run_at, attempts, max_attempts, reference_type, reference_id, owner_ref, payload, idempotency_key, last_error, retried_by, retried_at, created_at, updated_at, finished_at'

export const JOB_COLUMNS = sql.raw(JOB_COLUMNS_TEXT)

export const CLAIM_COLUMNS = sql.raw(`${JOB_COLUMNS_TEXT}, claim_count`)

// node-postgres devolve `{ rows }`; postgres.js e Bun SQL devolvem o array direto.
export function rowsOf<TRow>(result: unknown): TRow[] {
  if (Array.isArray(result)) return result as TRow[]
  const rows = (result as { rows?: unknown } | undefined)?.rows
  return Array.isArray(rows) ? (rows as TRow[]) : []
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value)
}

function toOptionalDate(value: Date | string | null): Date | undefined {
  return value === null ? undefined : toDate(value)
}

function toPayload(value: JobPayload | string | null): JobPayload {
  if (value === null) return {}
  return typeof value === 'string' ? (JSON.parse(value) as JobPayload) : value
}

export function toJobRecord(row: JobRow): JobRecord {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status as JobStatus,
    runAt: toDate(row.run_at),
    reference: { type: row.reference_type, id: row.reference_id },
    ownerRef: row.owner_ref ?? undefined,
    payload: toPayload(row.payload),
    idempotencyKey: row.idempotency_key,
    attempts: Number(row.attempts),
    maxAttempts: Number(row.max_attempts),
    lastError: row.last_error ?? undefined,
    nextRunAt: toDate(row.next_run_at),
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
    finishedAt: toOptionalDate(row.finished_at),
    retriedBy: row.retried_by ?? undefined,
    retriedAt: toOptionalDate(row.retried_at),
  }
}

/** Parâmetro de instante: ISO + cast, igual em todo driver. */
export function timestamp(value: Date): ReturnType<typeof sql> {
  return sql`${value.toISOString()}::timestamptz`
}
