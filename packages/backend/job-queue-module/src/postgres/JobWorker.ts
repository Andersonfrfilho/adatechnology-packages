/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { PermanentJobError } from '@adatechnology/job-queue-contracts'
import type { ClockPort, JobHandler, JobQueueHooks, JobRecord, LoggerPort } from '@adatechnology/job-queue-contracts'
import { sql } from 'drizzle-orm'

import type { JobQueueDatabase } from '../database.types'
import { decideAfterFailure, describeError, toError, type BackoffOptions } from '../shared/retryPolicy'
import { claimDueJobs, type ClaimedJob } from './claim'
import { JOB_COLUMNS, rowsOf, timestamp, toJobRecord, type JobRow } from './jobRows'

const DEFAULT_POLL_INTERVAL_MS = 1_000
const DEFAULT_BATCH_SIZE = 10
const DEFAULT_LEASE_SECONDS = 60
const HANDLER_TIMEOUT_LEASE_FACTOR = 5
const DEFAULT_STOP_TIMEOUT_MS = 10_000
const DEFAULT_RETENTION_DAYS = 30
const PURGE_INTERVAL_MS = 60 * 60 * 1_000
const PURGE_BATCH_SIZE = 1_000
const ABANDONED_LEASE_MESSAGE = 'Lease expirado após a última tentativa (processo interrompido)'

export class JobHandlerTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Handler excedeu ${timeoutMs} ms`)
    this.name = 'JobHandlerTimeoutError'
  }
}

export type JobWorkerOptions = {
  /** Espera entre ticks quando não há job vencido (um `schedule` ou o fim de um job acorda na hora). */
  readonly pollIntervalMs?: number
  /** Máximo de jobs em execução ao mesmo tempo nesta instância (concorrência). */
  readonly batchSize?: number
  /** Quanto tempo um job reivindicado fica reservado; renovado enquanto o handler roda. */
  readonly leaseSeconds?: number
  /** Tempo máximo de um handler; estourou = erro repetível e `signal` abortado. Padrão `leaseSeconds × 5`. */
  readonly handlerTimeoutMs?: number
  readonly backoff?: BackoffOptions
  /** Quanto `stop()` espera handlers em andamento. */
  readonly stopTimeoutMs?: number
  /** Dias que job `done`/`cancelled` fica na tabela antes da limpeza. `failed` nunca é apagado sozinho. */
  readonly retentionDays?: number
}

export type JobWorker = {
  /** Ignorado enquanto o laço anterior ainda estiver vivo. */
  start(): void
  /** Para de reivindicar e espera os handlers em andamento (até `stopTimeoutMs`). */
  stop(): Promise<void>
  /** Um tick explícito: retoma abandonados, reivindica até `batchSize` jobs e espera todos. Devolve quantos. */
  runOnce(): Promise<number>
  /** Apaga `done`/`cancelled` terminados há mais que a retenção, em lotes; devolve quantos. */
  purgeFinished(params?: { readonly olderThanDays?: number }): Promise<number>
  /** Acorda o laço agora (um job vencido acaba de ser agendado). */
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
  const handlerTimeoutMs = params.options?.handlerTimeoutMs ?? leaseSeconds * 1_000 * HANDLER_TIMEOUT_LEASE_FACTOR
  const stopTimeoutMs = params.options?.stopTimeoutMs ?? DEFAULT_STOP_TIMEOUT_MS
  const retentionDays = params.options?.retentionDays ?? DEFAULT_RETENTION_DAYS

  let isRunning = false
  let loop: Promise<void> | undefined
  let lastPurgeAt = 0
  let hasPendingWake = false
  const sleepers = new Set<() => void>()
  const inFlight = new Set<Promise<void>>()

  async function safeHook(hookName: string, job: JobRecord, call: () => void | Promise<void>): Promise<void> {
    try {
      await call()
    } catch (error) {
      logger?.error('job-queue.hook_failed', {
        hook: hookName,
        jobId: job.id,
        kind: job.kind,
        error: toError(error).name,
      })
    }
  }

  // Job cujo processo morreu na última tentativa: sai da fila como `failed`, não roda uma a mais.
  async function failAbandoned(): Promise<void> {
    const now = timestamp(clock.now())
    const result = await db.execute(sql`
      UPDATE job_queue.jobs
      SET status = 'failed', lease_until = NULL, finished_at = ${now}, updated_at = ${now},
          last_error = ${ABANDONED_LEASE_MESSAGE}
      WHERE status = 'running' AND lease_until < now() AND attempts >= max_attempts
      RETURNING ${JOB_COLUMNS}`)
    for (const job of rowsOf<JobRow>(result).map(toJobRecord)) {
      logger?.error('job-queue.job_abandoned', { jobId: job.id, kind: job.kind, attempts: job.attempts })
      await safeHook('onExhausted', job, async () => hooks?.onExhausted?.(job, new Error(ABANDONED_LEASE_MESSAGE)))
    }
  }

  async function markDone({ job, claimCount }: ClaimedJob): Promise<void> {
    const now = timestamp(clock.now())
    const result = await db.execute(sql`
      UPDATE job_queue.jobs
      SET status = 'done', lease_until = NULL, finished_at = ${now}, updated_at = ${now}
      WHERE id = ${job.id}::uuid AND status = 'running' AND claim_count = ${claimCount}::int
      RETURNING id`)
    if (rowsOf<unknown>(result).length === 0) {
      logger?.warn('job-queue.completion_ignored', { jobId: job.id, kind: job.kind })
    }
  }

  async function markFailure({ job, claimCount }: ClaimedJob, error: Error): Promise<void> {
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
      WHERE id = ${job.id}::uuid AND status = 'running' AND claim_count = ${claimCount}::int
      RETURNING ${JOB_COLUMNS}`)
    const updated = rowsOf<JobRow>(result)[0]
    if (!updated) {
      logger?.warn('job-queue.failure_ignored', { jobId: job.id, kind: job.kind })
      return
    }
    const record = toJobRecord(updated)
    if (isRetry) {
      logger?.warn('job-queue.job_retry_scheduled', { jobId: job.id, kind: job.kind, attempts: job.attempts })
      await safeHook('onRetried', record, async () => hooks?.onRetried?.(record, error))
      return
    }
    logger?.error('job-queue.job_failed', { jobId: job.id, kind: job.kind, attempts: job.attempts })
    await safeHook('onExhausted', record, async () => hooks?.onExhausted?.(record, error))
  }

  function startHeartbeat({ job, claimCount }: ClaimedJob): ReturnType<typeof setInterval> {
    const timer = setInterval(
      () => {
        db.execute(
          sql`
        UPDATE job_queue.jobs SET lease_until = now() + make_interval(secs => ${leaseSeconds}::double precision)
        WHERE id = ${job.id}::uuid AND status = 'running' AND claim_count = ${claimCount}::int`,
        ).catch((error: unknown) =>
          logger?.warn('job-queue.heartbeat_failed', { jobId: job.id, error: toError(error).name }),
        )
      },
      (leaseSeconds * 1_000) / 3,
    )
    timer.unref?.()
    return timer
  }

  // Roda o handler com timeout; devolve o erro (ou `undefined` se concluiu). O handler pendurado continua
  // em segundo plano, mas já sem heartbeat e com `signal` abortado.
  async function executeHandler(claimed: ClaimedJob, handler: JobHandler): Promise<Error | undefined> {
    const controller = new AbortController()
    const heartbeat = startHeartbeat(claimed)
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const execution = Promise.resolve().then(() => handler({ job: claimed.job, signal: controller.signal }))
      execution.catch(() => undefined)
      const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const error = new JobHandlerTimeoutError(handlerTimeoutMs)
          controller.abort(error)
          reject(error)
        }, handlerTimeoutMs)
      })
      await Promise.race([execution, timeout])
      return undefined
    } catch (error) {
      return toError(error)
    } finally {
      clearInterval(heartbeat)
      clearTimeout(timer)
    }
  }

  async function runJob(claimed: ClaimedJob): Promise<void> {
    const { job } = claimed
    const handler = Object.hasOwn(handlers, job.kind) ? handlers[job.kind] : undefined
    if (!handler) {
      await markFailure(claimed, new PermanentJobError(`Nenhum handler registrado para o tipo "${job.kind}"`))
      return
    }
    const error = await executeHandler(claimed, handler)
    if (error) await markFailure(claimed, error)
    else await markDone(claimed)
  }

  // Falha ao finalizar (banco fora) não derruba o laço: o lease vence e o job volta.
  function execute(claimed: ClaimedJob): Promise<void> {
    return runJob(claimed).catch((error: unknown) => {
      logger?.error('job-queue.job_finalize_failed', {
        jobId: claimed.job.id,
        kind: claimed.job.kind,
        error: toError(error).name,
      })
    })
  }

  function wake(): void {
    hasPendingWake = true
    for (const resolve of sleepers) resolve()
  }

  function track(claimed: ClaimedJob): void {
    const running = execute(claimed).finally(() => {
      inFlight.delete(running)
      wake()
    })
    inFlight.add(running)
  }

  async function purgeFinished(purgeParams?: { readonly olderThanDays?: number }): Promise<number> {
    const days = purgeParams?.olderThanDays ?? retentionDays
    const cutoff = timestamp(new Date(clock.now().getTime() - days * 24 * 60 * 60 * 1_000))
    let total = 0
    for (;;) {
      // Sequencial de propósito: um lote por vez, para não segurar lock longo na tabela.
      const result = await db.execute(sql`
        DELETE FROM job_queue.jobs
        WHERE id IN (
          SELECT id FROM job_queue.jobs
          WHERE status IN ('done', 'cancelled') AND finished_at < ${cutoff}
          LIMIT ${PURGE_BATCH_SIZE}::int)
        RETURNING id`)
      const deleted = rowsOf<unknown>(result).length
      total += deleted
      if (deleted < PURGE_BATCH_SIZE) return total
    }
  }

  async function purgeIfDue(): Promise<void> {
    if (Date.now() - lastPurgeAt < PURGE_INTERVAL_MS) return
    lastPurgeAt = Date.now()
    const purged = await purgeFinished()
    if (purged > 0) logger?.info('job-queue.purged', { purged })
  }

  async function runOnce(): Promise<number> {
    await failAbandoned()
    const claimed = await claimDueJobs({ db, clock, leaseSeconds, limit: batchSize })
    await Promise.all(claimed.map(execute))
    return claimed.length
  }

  async function sleepUntilWoken(): Promise<void> {
    if (hasPendingWake) {
      hasPendingWake = false
      return
    }
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, pollIntervalMs)
      function done(): void {
        clearTimeout(timer)
        sleepers.delete(done)
        hasPendingWake = false
        resolve()
      }
      sleepers.add(done)
    })
  }

  // Pool de concorrência: reivindica só o que cabe nos slots livres, e cada job que termina libera o seu.
  async function runLoop(): Promise<void> {
    while (isRunning) {
      try {
        const freeSlots = batchSize - inFlight.size
        if (freeSlots > 0) {
          await failAbandoned()
          for (const claimed of await claimDueJobs({ db, clock, leaseSeconds, limit: freeSlots })) track(claimed)
        }
        await purgeIfDue()
      } catch (error) {
        logger?.error('job-queue.tick_failed', { error: toError(error).name })
      }
      if (isRunning) await sleepUntilWoken()
    }
  }

  return {
    start(): void {
      if (isRunning || loop) return
      isRunning = true
      loop = runLoop().finally(() => {
        loop = undefined
      })
    },

    async stop(): Promise<void> {
      isRunning = false
      wake()
      let timer: ReturnType<typeof setTimeout> | undefined
      const timeout = new Promise<'timeout'>((resolve) => {
        timer = setTimeout(() => resolve('timeout'), stopTimeoutMs)
      })
      const drained = Promise.all([loop, ...inFlight]).then(() => 'stopped' as const)
      const outcome = await Promise.race([drained, timeout])
      clearTimeout(timer)
      if (outcome === 'timeout') logger?.warn('job-queue.stop_timeout', { stopTimeoutMs })
    },

    runOnce,
    purgeFinished,
    wake,
  }
}
