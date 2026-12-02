/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ClockPort, JobRecord } from '@adatechnology/job-queue-contracts'
import { sql } from 'drizzle-orm'

import type { JobQueueDatabase } from '../database.types'
import { CLAIM_COLUMNS, rowsOf, timestamp, toJobRecord, type JobRow } from './jobRows'

/** `claimCount` é o token de fencing: nunca zera e só a reivindicação que o recebeu finaliza o job. */
export type ClaimedJob = { readonly job: JobRecord; readonly claimCount: number }

export type ClaimDueJobsParams = {
  readonly db: JobQueueDatabase
  readonly clock: ClockPort
  readonly leaseSeconds: number
  readonly limit: number
}

/**
 * Reivindica até `limit` jobs. Lease e sua expiração usam o `now()` do banco (relógio único para
 * todas as instâncias); só o vencimento do timer (`next_run_at`) compara com o `ClockPort`.
 * Job `running` de lease vencido só volta se ainda tem tentativa: o último vira `failed` em
 * `failAbandoned`, nunca roda uma vez a mais.
 */
export async function claimDueJobs(params: ClaimDueJobsParams): Promise<ClaimedJob[]> {
  const dueAt = timestamp(params.clock.now())
  const result = await params.db.execute(sql`
    UPDATE job_queue.jobs AS job
    SET status = 'running', lease_until = now() + make_interval(secs => ${params.leaseSeconds}::double precision),
        attempts = job.attempts + 1, claim_count = job.claim_count + 1, updated_at = ${dueAt}
    WHERE job.id IN (
      SELECT candidate.id FROM job_queue.jobs AS candidate
      WHERE (candidate.status = 'pending' AND candidate.next_run_at <= ${dueAt})
         OR (candidate.status = 'running' AND candidate.lease_until < now() AND candidate.attempts < candidate.max_attempts)
      ORDER BY candidate.next_run_at, candidate.id
      LIMIT ${params.limit}::int
      FOR UPDATE SKIP LOCKED
    )
    RETURNING ${CLAIM_COLUMNS}`)
  return rowsOf<JobRow>(result).map((row) => ({ job: toJobRecord(row), claimCount: Number(row.claim_count) }))
}
