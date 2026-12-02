/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { PermanentJobError } from '@adatechnology/job-queue-contracts'
import type { ClockPort, JobHandler, JobQueueHooks, JobRecord, LoggerPort } from '@adatechnology/job-queue-contracts'
import { sql } from 'drizzle-orm'

import type { JobQueueDatabase } from '../database.types'
import { decideAfterFailure, describeError, toError, type BackoffOptions } from '../shared/retryPolicy'
import { JOB_COLUMNS, rowsOf, timestamp, toJobRecord, type JobRow } from './jobRows'

const DEFAULT_POLL_INTERVAL_MS = 1_000
const DEFAULT_BATCH_SIZE = 10
const DEFAULT_LEASE_SECONDS = 60
const DEFAULT_STOP_TIMEOUT_MS = 10_000
const DEFAULT_RETENTION_DAYS = 30
const PURGE_INTERVAL_MS = 60 * 60 * 1_000
const ABANDONED_LEASE_MESSAGE = 'Lease expirado após a última tentativa (processo interrompido)'

export type JobWorkerOptions = {
  /** Espera entre ticks quando não há job vencido (um `schedule` na mesma instância acorda na hora). */
  readonly pollIntervalMs?: number
  /** Jobs reivindicados por tick e executados em paralelo nesta instância. */
  readonly batchSize?: number
  /** Quanto tempo um job reivindicado fica reservado; renovado enquanto o handler roda. */
  readonly leaseSeconds?: number
  readonly backoff?: BackoffOptions
  /** Quanto `stop()` espera handlers em andamento. */
  readonly stopTimeoutMs?: number
  /** Dias que job `done`/`cancelled` fica na tabela antes da limpeza. `failed` nunca é apagado sozinho. */
  readonly retentionDays?: number
}

export type JobWorker = {
  start(): void
  /** Para de reivindicar e espera os handlers em andamento (até `stopTimeoutMs`). */
  stop(): Promise<void>
  /** Um tick: retoma abandonados, reivindica até `batchSize` jobs vencidos e os executa. Devolve quantos. */
  runOnce(): Promise<number>
  /** Apaga `done`/`cancelled` terminados há mais que a retenção; devolve quantos. */
  purgeFinished(params?: { readonly olderThanDays?: number }): Promise<number>
  /** Acorda o laço agora (usado quando um job vencido acaba de ser agendado). */
  wake(): void
}

export type JobWorkerParams = {
  readonly db: JobQueueDatabase
  readonly handlers: Readonly<Record<string, JobHandler>>
  readonly clock: ClockPort
  readonly hooks?: JobQueueHooks
  readonly logger?: LoggerPort
  readonly options?: JobWorkerOptions
}

export function createJobWorker(params: JobWorkerParams): JobWorker {
  const { db, handlers, clock, hooks, logger } = params
  const pollIntervalMs = params.options?.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS
  const batchSize = Math.max(1, params.options?.batchSize ?? DEFAULT_BATCH_SIZE)
  const leaseSeconds = params.options?.leaseSeconds ?? DEFAULT_LEASE_SECONDS
  const stopTimeoutMs = params.options?.stopTimeoutMs ?? DEFAULT_STOP_TIMEOUT_MS
  const retentionDays = params.options?.retentionDays ?? DEFAULT_RETENTION_DAYS

  let isRunning = false
  let loop: Promise<void> | undefined
  let lastPurgeAt = 0
  const sleepers = new Set<() => void>()

  function leaseDeadline(): ReturnType<typeof timestamp> {
    return timestamp(new Date(clock.now().getTime() + leaseSeconds * 1_000))
  }

  async function safeHook(
    hookName: string,
    job: JobRecord,
    call: (() => void | Promise<void>) | undefined,
  ): Promise<void> {
    if (!call) return
    try {
      await call()
    } catch (error) {
      logger?.error(`job-queue.hook_failed`, {
        hook: hookName,
        jobId: job.id,
        kind: job.kind,
        error: toError(error).name,
      })
    }
  }

  async function claimDue(): Promise<JobRecord[]> {
    const now = timestamp(clock.now())
    const result = await db.execute(sql`
      UPDATE job_queue.jobs AS job
      SET status = 'running', lease_until = ${leaseDeadline()}, attempts = job.attempts + 1, updated_at = ${now}
      WHERE job.id IN (
        SELECT candidate.id FROM job_queue.jobs AS candidate
        WHERE (candidate.status = 'pending' AND candidate.next_run_at <= ${now})
           OR (candidate.status = 'running' AND candidate.lease_until < ${now})
        ORDER BY candidate.next_run_at, candidate.id
        LIMIT ${batchSize}::int
        FOR UPDATE SKIP LOCKED
      )
      RETURNING ${JOB_COLUMNS}`)
    return rowsOf<JobRow>(result).map(toJobRecord)
  }

  // Job cujo processo morreu na última tentativa: sai da fila como `failed`, não roda uma a mais.
  async function failAbandoned(): Promise<void> {
    const now = timestamp(clock.now())
    const result = await db.execute(sql`
      UPDATE job_queue.jobs
      SET status = 'failed', lease_until = NULL, finished_at = ${now}, updated_at = ${now},
          last_error = ${ABANDONED_LEASE_MESSAGE}
      WHERE status = 'running' AND lease_until < ${now} AND attempts >= max_attempts
      RETURNING ${JOB_COLUMNS}`)
    for (const job of rowsOf<JobRow>(result).map(toJobRecord)) {
      logger?.error('job-queue.job_abandoned', { jobId: job.id, kind: job.kind, attempts: job.attempts })
      await safeHook('onExhausted', job, () => hooks?.onExhausted?.(job, new Error(ABANDONED_LEASE_MESSAGE)))
    }
  }

  async function markDone(job: JobRecord): Promise<void> {
    const now = timestamp(clock.now())
    const result = await db.execute(sql`
      UPDATE job_queue.jobs
      SET status = 'done', lease_until = NULL, finished_at = ${now}, updated_at = ${now}
      WHERE id = ${job.id}::uuid AND status = 'running' AND attempts = ${job.attempts}::int
      RETURNING id`)
    if (rowsOf<unknown>(result).length === 0) {
      logger?.warn('job-queue.completion_ignored', { jobId: job.id, kind: job.kind })
    }
  }

  async function markFailure(job: JobRecord, error: Error): Promise<void> {
    const now = clock.now()
    const decision = decideAfterFailure({
      error,
      attempts: job.attempts,
      maxAttempts: job.maxAttempts,
      now,
      backoff: params.options?.backoff,
    })
    const isRetry = decision.outcome === 'retry'
    const result = await db.execute(sql`
      UPDATE job_queue.jobs
      SET status = ${isRetry ? 'pending' : 'failed'}, lease_until = NULL, last_error = ${describeError(error)},
          next_run_at = ${timestamp(decision.outcome === 'retry' ? decision.nextRunAt : job.nextRunAt)},
          finished_at = ${isRetry ? null : timestamp(now)}, updated_at = ${timestamp(now)}
      WHERE id = ${job.id}::uuid AND status = 'running' AND attempts = ${job.attempts}::int
      RETURNING ${JOB_COLUMNS}`)
    const updated = rowsOf<JobRow>(result)[0]
    if (!updated) {
      logger?.warn('job-queue.failure_ignored', { jobId: job.id, kind: job.kind })
      return
    }
    const record = toJobRecord(updated)
    if (isRetry) {
      logger?.warn('job-queue.job_retry_scheduled', { jobId: job.id, kind: job.kind, attempts: job.attempts })
      await safeHook('onRetried', record, () => hooks?.onRetried?.(record, error))
      return
    }
    logger?.error('job-queue.job_failed', { jobId: job.id, kind: job.kind, attempts: job.attempts })
    await safeHook('onExhausted', record, () => hooks?.onExhausted?.(record, error))
  }

  function startHeartbeat(job: JobRecord): ReturnType<typeof setInterval> {
    const timer = setInterval(
      () => {
        db.execute(
          sql`
        UPDATE job_queue.jobs SET lease_until = ${leaseDeadline()}
        WHERE id = ${job.id}::uuid AND status = 'running' AND attempts = ${job.attempts}::int`,
        ).catch((error: unknown) =>
          logger?.warn('job-queue.heartbeat_failed', { jobId: job.id, error: toError(error).name }),
        )
      },
      (leaseSeconds * 1_000) / 3,
    )
    timer.unref?.()
    return timer
  }

  async function runJob(job: JobRecord): Promise<void> {
    const handler = Object.hasOwn(handlers, job.kind) ? handlers[job.kind] : undefined
    if (!handler) {
      await markFailure(job, new PermanentJobError(`Nenhum handler registrado para o tipo "${job.kind}"`))
      return
    }
    const heartbeat = startHeartbeat(job)
    try {
      await handler(job)
    } catch (error) {
      clearInterval(heartbeat)
      await markFailure(job, toError(error))
      return
    }
    clearInterval(heartbeat)
    await markDone(job)
  }

  async function purgeFinished(purgeParams?: { readonly olderThanDays?: number }): Promise<number> {
    const days = purgeParams?.olderThanDays ?? retentionDays
    const cutoff = new Date(clock.now().getTime() - days * 24 * 60 * 60 * 1_000)
    const result = await db.execute(sql`
      DELETE FROM job_queue.jobs
      WHERE status IN ('done', 'cancelled') AND finished_at < ${timestamp(cutoff)}
      RETURNING id`)
    return rowsOf<unknown>(result).length
  }

  async function purgeIfDue(): Promise<void> {
    if (Date.now() - lastPurgeAt < PURGE_INTERVAL_MS) return
    lastPurgeAt = Date.now()
    const purged = await purgeFinished()
    if (purged > 0) logger?.info('job-queue.purged', { purged })
  }

  async function runOnce(): Promise<number> {
    await failAbandoned()
    const jobs = await claimDue()
    await Promise.allSettled(jobs.map(runJob))
    return jobs.length
  }

  function wake(): void {
    for (const resolve of sleepers) resolve()
  }

  async function sleepUntilWoken(): Promise<void> {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, pollIntervalMs)
      function done(): void {
        clearTimeout(timer)
        sleepers.delete(done)
        resolve()
      }
      sleepers.add(done)
    })
  }

  // Um laço (nunca setInterval): o tick seguinte só começa depois do anterior.
  async function runLoop(): Promise<void> {
    while (isRunning) {
      const processed = await runOnce().catch((error: unknown) => {
        logger?.error('job-queue.tick_failed', { error: toError(error).name })
        return 0
      })
      await purgeIfDue().catch((error: unknown) => {
        logger?.error('job-queue.purge_failed', { error: toError(error).name })
      })
      if (processed < batchSize && isRunning) await sleepUntilWoken()
    }
  }

  return {
    start(): void {
      if (isRunning) return
      isRunning = true
      loop = runLoop()
    },

    async stop(): Promise<void> {
      isRunning = false
      wake()
      let timer: ReturnType<typeof setTimeout> | undefined
      const timeout = new Promise<'timeout'>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), stopTimeoutMs)
      })
      const outcome = await Promise.race([loop?.then(() => 'stopped' as const), timeout])
      clearTimeout(timer)
      if (outcome === 'timeout') logger?.warn('job-queue.stop_timeout', { stopTimeoutMs })
      loop = undefined
    },

    runOnce,
    purgeFinished,
    wake,
  }
}
