/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  InvalidJobParamsError,
  JobNotFoundError,
  JobNotRetryableError,
  validateScheduleParams,
} from '@adatechnology/job-queue-contracts'
import type { ClockPort, JobQueuePort, JobRecord } from '@adatechnology/job-queue-contracts'
import { sql } from 'drizzle-orm'

import type { JobQueueDatabase, JobQueueExecutor } from '../database.types'
import { DEFAULT_MAX_ATTEMPTS } from '../shared/retryPolicy'
import { JOB_COLUMNS, rowsOf, timestamp, toJobRecord, type JobRow } from './jobRows'

const MAX_PAGE_SIZE = 100
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type PostgresJobQueueParams = {
  readonly db: JobQueueDatabase
  readonly clock: ClockPort
  /** Chamado quando um job já vencido entra fora de transação: acorda o worker da mesma instância. */
  readonly onDueJobScheduled?: () => void
}

function resolveExecutor(db: JobQueueDatabase, transaction: unknown): JobQueueExecutor {
  if (transaction === undefined) return db
  if (typeof (transaction as JobQueueExecutor | null)?.execute !== 'function') {
    throw new InvalidJobParamsError('transaction deve ser a transação Drizzle do host (precisa de `execute`)')
  }
  return transaction as JobQueueExecutor
}

function encodeCursor(job: JobRecord): string {
  return Buffer.from(`${job.finishedAt?.getTime() ?? 0}:${job.id}`).toString('base64url')
}

function decodeCursor(cursor: string): { readonly finishedAt: Date; readonly id: string } {
  const [millis, id] = Buffer.from(cursor, 'base64url').toString('utf8').split(':')
  const finishedAt = new Date(Number(millis))
  if (!id || Number.isNaN(finishedAt.getTime())) throw new InvalidJobParamsError('cursor inválido')
  return { finishedAt, id }
}

export function createPostgresJobQueue(params: PostgresJobQueueParams): JobQueuePort {
  const { db, clock } = params

  async function selectByKey(executor: JobQueueExecutor, idempotencyKey: string): Promise<JobRecord> {
    const result = await executor.execute(
      sql`SELECT ${JOB_COLUMNS} FROM job_queue.jobs WHERE idempotency_key = ${idempotencyKey}`,
    )
    return toJobRecord(rowsOf<JobRow>(result)[0] as JobRow)
  }

  return {
    async schedule(scheduleParams, options) {
      validateScheduleParams(scheduleParams)
      const executor = resolveExecutor(db, options?.transaction)
      const now = clock.now()
      const result = await executor.execute(sql`
        INSERT INTO job_queue.jobs
          (kind, run_at, next_run_at, max_attempts, reference_type, reference_id, owner_ref, payload,
           idempotency_key, created_at, updated_at)
        VALUES (${scheduleParams.kind}, ${timestamp(scheduleParams.runAt)}, ${timestamp(scheduleParams.runAt)},
                ${scheduleParams.maxAttempts ?? DEFAULT_MAX_ATTEMPTS}::int, ${scheduleParams.reference.type},
                ${scheduleParams.reference.id}, ${scheduleParams.ownerRef ?? null},
                ${JSON.stringify(scheduleParams.payload ?? {})}::jsonb, ${scheduleParams.idempotencyKey},
                ${timestamp(now)}, ${timestamp(now)})
        ON CONFLICT (idempotency_key) DO NOTHING
        RETURNING ${JOB_COLUMNS}`)
      const inserted = rowsOf<JobRow>(result)[0]
      if (!inserted) return selectByKey(executor, scheduleParams.idempotencyKey)
      if (options?.transaction === undefined && scheduleParams.runAt <= now) params.onDueJobScheduled?.()
      return toJobRecord(inserted)
    },

    async cancelByReference({ reference, kinds }, options) {
      if (kinds?.length === 0) return 0
      const executor = resolveExecutor(db, options?.transaction)
      const now = timestamp(clock.now())
      const kindFilter = kinds
        ? sql`AND kind IN (${sql.join(
            kinds.map((kind) => sql`${kind}`),
            sql`, `,
          )})`
        : sql``
      const result = await executor.execute(sql`
        UPDATE job_queue.jobs
        SET status = 'cancelled', lease_until = NULL, finished_at = ${now}, updated_at = ${now}
        WHERE reference_type = ${reference.type} AND reference_id = ${reference.id}
          AND status = 'pending' ${kindFilter}
        RETURNING id`)
      return rowsOf<unknown>(result).length
    },

    async reschedule({ idempotencyKey, runAt }, options) {
      if (!(runAt instanceof Date) || Number.isNaN(runAt.getTime())) {
        throw new InvalidJobParamsError('runAt deve ser uma Date válida')
      }
      const executor = resolveExecutor(db, options?.transaction)
      const result = await executor.execute(sql`
        UPDATE job_queue.jobs
        SET run_at = ${timestamp(runAt)}, next_run_at = ${timestamp(runAt)}, updated_at = ${timestamp(clock.now())}
        WHERE idempotency_key = ${idempotencyKey} AND status = 'pending'
        RETURNING ${JOB_COLUMNS}`)
      const row = rowsOf<JobRow>(result)[0]
      return row ? toJobRecord(row) : undefined
    },

    async listByReference(reference) {
      const result = await db.execute(sql`
        SELECT ${JOB_COLUMNS} FROM job_queue.jobs
        WHERE reference_type = ${reference.type} AND reference_id = ${reference.id}
        ORDER BY created_at, id`)
      return rowsOf<JobRow>(result).map(toJobRecord)
    },

    async listFailed({ ownerRef, limit, cursor }) {
      const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(limit)))
      const ownerFilter = ownerRef === undefined ? sql`` : sql`AND owner_ref = ${ownerRef}`
      let cursorFilter = sql``
      if (cursor !== undefined) {
        const position = decodeCursor(cursor)
        cursorFilter = sql`AND (finished_at, id) < (${timestamp(position.finishedAt)}, ${position.id}::uuid)`
      }
      const result = await db.execute(sql`
        SELECT ${JOB_COLUMNS} FROM job_queue.jobs
        WHERE status = 'failed' ${ownerFilter} ${cursorFilter}
        ORDER BY finished_at DESC, id DESC
        LIMIT ${pageSize + 1}::int`)
      const rows = rowsOf<JobRow>(result).map(toJobRecord)
      const items = rows.slice(0, pageSize)
      const lastItem = items[items.length - 1]
      return { items, nextCursor: rows.length > pageSize && lastItem ? encodeCursor(lastItem) : undefined }
    },

    async retry({ jobId, actor }) {
      if (actor.trim().length === 0) throw new InvalidJobParamsError('actor deve ser um texto não vazio')
      if (!UUID_PATTERN.test(jobId)) throw new JobNotFoundError(jobId)
      const now = timestamp(clock.now())
      const result = await db.execute(sql`
        UPDATE job_queue.jobs
        SET status = 'pending', attempts = 0, next_run_at = ${now}, lease_until = NULL, finished_at = NULL,
            retried_by = ${actor}, retried_at = ${now}, updated_at = ${now}
        WHERE id = ${jobId}::uuid AND status = 'failed'
        RETURNING ${JOB_COLUMNS}`)
      const row = rowsOf<JobRow>(result)[0]
      if (row) {
        params.onDueJobScheduled?.()
        return toJobRecord(row)
      }
      const current = rowsOf<{ status: string }>(
        await db.execute(sql`SELECT status FROM job_queue.jobs WHERE id = ${jobId}::uuid`),
      )[0]
      if (!current) throw new JobNotFoundError(jobId)
      throw new JobNotRetryableError({ jobId, status: current.status })
    },
  }
}
