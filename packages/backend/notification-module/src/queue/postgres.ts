/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Fila durável em Postgres (`notification.queue_jobs`) — para quem não tem Redis/RabbitMQ e não
 * aceita perder e-mail, push ou aviso no restart (a `createInProcessQueue` perde tudo).
 *
 * - `enqueue` é um INSERT idempotente por `(deliveryId, attempt)`; só a referência da entrega
 *   entra na linha, nunca endereço, corpo ou payload.
 * - Cada tick reivindica UM job com `FOR UPDATE SKIP LOCKED` e um lease: duas instâncias nunca
 *   pegam o mesmo job, e o lease vencido (processo morto no meio) devolve o job à fila.
 * - O retry de entrega continua sendo do módulo: `applyDeliveryOutcome` re-enfileira a próxima
 *   tentativa (com `delaySeconds`) e o job atual termina. Esta fila só retenta quando o handler
 *   LANÇA (defeito de infraestrutura), com backoff exponencial e teto de reivindicações.
 * - Só `db.execute(sql)`: funciona com qualquer driver Drizzle (Bun SQL, postgres.js, node-postgres).
 */

import type { LoggerPort, NotificationJob, QueuePort } from '@adatechnology/notification-contracts'
import { sql } from 'drizzle-orm'

import type { NotificationDatabase } from '../database.types'

const DEFAULT_POLL_INTERVAL_MS = 1_000
const DEFAULT_CONCURRENCY = 1
const DEFAULT_LEASE_SECONDS = 120
const DEFAULT_MAXIMUM_CLAIMS = 8
const DEFAULT_BACKOFF_BASE_SECONDS = 5
const DEFAULT_RETENTION_DAYS = 7
const DEFAULT_CLOSE_TIMEOUT_MS = 10_000
const PURGE_INTERVAL_MS = 60 * 60 * 1_000

export type PostgresQueueOptions = {
  readonly db: NotificationDatabase
  /** Espera entre ticks quando não há job pronto (um `enqueue` na mesma instância acorda na hora). */
  readonly pollIntervalMs?: number
  /** Handlers simultâneos nesta instância. */
  readonly concurrency?: number
  /** Quanto tempo um job reivindicado fica reservado antes de outra instância poder pegá-lo. */
  readonly leaseSeconds?: number
  /** Reivindicações antes de o job virar `failed` (só conta quando o handler lança ou o processo morre). */
  readonly maximumClaims?: number
  /** Base do backoff exponencial quando o handler lança: base × 2^(reivindicações - 1). */
  readonly backoffBaseSeconds?: number
  /** Dias que job `done`/`failed` fica na tabela antes de a limpeza apagar. */
  readonly retentionDays?: number
  /** Quanto `close()` espera handlers em andamento antes de desistir. */
  readonly closeTimeoutMs?: number
  readonly logger?: LoggerPort
}

export type PostgresQueue = QueuePort & {
  /** Apaga jobs terminados há mais que a retenção; devolve quantos. Roda sozinho a cada hora com o consumidor ativo. */
  purgeFinished(): Promise<number>
}

type ClaimedRow = {
  readonly id: string
  readonly delivery_id: string
  readonly notification_id: string
  readonly company_id: string
  readonly channel: string
  readonly attempt: number
  readonly claims: number
}

// node-postgres devolve `{ rows }`; postgres.js e Bun SQL devolvem o array direto.
function rowsOf<TRow>(result: unknown): TRow[] {
  if (Array.isArray(result)) return result as TRow[]
  const rows = (result as { rows?: unknown } | undefined)?.rows
  return Array.isArray(rows) ? (rows as TRow[]) : []
}

function errorCodeOf(error: unknown): string {
  const raw = error instanceof Error ? error.name : 'unknown_error'
  return raw.slice(0, 64)
}

function toJob(row: ClaimedRow): NotificationJob {
  return {
    notificationId: row.notification_id,
    deliveryId: row.delivery_id,
    companyId: row.company_id,
    channel: row.channel,
    attempt: Number(row.attempt),
  } as NotificationJob
}

export function createPostgresQueue(options: PostgresQueueOptions): PostgresQueue {
  const { db } = options
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS
  const concurrency = Math.max(1, options.concurrency ?? DEFAULT_CONCURRENCY)
  const leaseSeconds = options.leaseSeconds ?? DEFAULT_LEASE_SECONDS
  const maximumClaims = options.maximumClaims ?? DEFAULT_MAXIMUM_CLAIMS
  const backoffBaseSeconds = options.backoffBaseSeconds ?? DEFAULT_BACKOFF_BASE_SECONDS
  const retentionDays = options.retentionDays ?? DEFAULT_RETENTION_DAYS
  const closeTimeoutMs = options.closeTimeoutMs ?? DEFAULT_CLOSE_TIMEOUT_MS

  let handler: ((job: NotificationJob) => Promise<void>) | undefined
  let isRunning = false
  let lastPurgeAt = 0
  const wakeUps = new Set<() => void>()
  const runners: Promise<void>[] = []

  function wake(): void {
    for (const resolve of wakeUps) resolve()
  }

  async function claimNext(): Promise<ClaimedRow | undefined> {
    const result = await db.execute(sql`
      UPDATE notification.queue_jobs AS job
      SET locked_until = now() + make_interval(secs => ${leaseSeconds}::double precision),
          claims = job.claims + 1,
          updated_at = now()
      WHERE job.id = (
        SELECT candidate.id FROM notification.queue_jobs AS candidate
        WHERE candidate.status = 'pending'
          AND candidate.run_at <= now()
          AND candidate.claims < ${maximumClaims}::int
          AND (candidate.locked_until IS NULL OR candidate.locked_until < now())
        ORDER BY candidate.run_at, candidate.created_at
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      RETURNING job.id, job.delivery_id, job.notification_id, job.company_id, job.channel,
                job.attempt::int AS attempt, job.claims::int AS claims`)
    return rowsOf<ClaimedRow>(result)[0]
  }

  async function markDone(id: string): Promise<void> {
    await db.execute(sql`
      UPDATE notification.queue_jobs
      SET status = 'done', locked_until = NULL, finished_at = now(), updated_at = now()
      WHERE id = ${id}::uuid`)
  }

  async function markFailedAttempt(row: ClaimedRow, error: unknown): Promise<void> {
    const isExhausted = Number(row.claims) >= maximumClaims
    const delaySeconds = backoffBaseSeconds * 2 ** (Number(row.claims) - 1)
    await db.execute(sql`
      UPDATE notification.queue_jobs
      SET status = ${isExhausted ? 'failed' : 'pending'},
          locked_until = NULL,
          run_at = now() + make_interval(secs => ${delaySeconds}::double precision),
          last_error = ${errorCodeOf(error)},
          finished_at = CASE WHEN ${isExhausted} THEN now() ELSE NULL END,
          updated_at = now()
      WHERE id = ${row.id}::uuid`)
    if (isExhausted)
      options.logger?.error('notification.queue.job_exhausted', { deliveryId: row.delivery_id, claims: row.claims })
  }

  // Job cujo processo morreu `maximumClaims` vezes seguidas: sai da fila em vez de girar para sempre.
  async function failAbandoned(): Promise<void> {
    await db.execute(sql`
      UPDATE notification.queue_jobs
      SET status = 'failed', last_error = COALESCE(last_error, 'lease_expired'), finished_at = now(), updated_at = now()
      WHERE status = 'pending' AND claims >= ${maximumClaims}::int AND locked_until < now()`)
  }

  async function purgeFinished(): Promise<number> {
    const result = await db.execute(sql`
      DELETE FROM notification.queue_jobs
      WHERE status IN ('done', 'failed') AND finished_at < now() - make_interval(days => ${retentionDays}::int)
      RETURNING id`)
    return rowsOf<unknown>(result).length
  }

  async function maintainIfDue(): Promise<void> {
    if (Date.now() - lastPurgeAt < PURGE_INTERVAL_MS) return
    lastPurgeAt = Date.now()
    try {
      await failAbandoned()
      const purged = await purgeFinished()
      if (purged > 0) options.logger?.info('notification.queue.purged', { purged })
    } catch (error) {
      options.logger?.error('notification.queue.maintenance_failed', { error: errorCodeOf(error) })
    }
  }

  async function processNext(): Promise<boolean> {
    const row = await claimNext()
    if (!row || !handler) return false
    try {
      await handler(toJob(row))
      await markDone(row.id)
    } catch (error) {
      options.logger?.warn('notification.queue.handler_failed', {
        deliveryId: row.delivery_id,
        claims: row.claims,
        error: errorCodeOf(error),
      })
      await markFailedAttempt(row, error)
    }
    return true
  }

  async function sleepUntilWoken(): Promise<void> {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, pollIntervalMs)
      function done(): void {
        clearTimeout(timer)
        wakeUps.delete(done)
        resolve()
      }
      wakeUps.add(done)
    })
  }

  // Um laço por unidade de concorrência (nunca setInterval): o tick seguinte só começa depois do anterior.
  async function runLoop(): Promise<void> {
    while (isRunning) {
      await maintainIfDue()
      const hasProcessed = await processNext().catch((error: unknown) => {
        options.logger?.error('notification.queue.tick_failed', { error: errorCodeOf(error) })
        return false
      })
      if (!hasProcessed && isRunning) await sleepUntilWoken()
    }
  }

  return {
    async enqueue({ job, delaySeconds }): Promise<void> {
      await db.execute(sql`
        INSERT INTO notification.queue_jobs (delivery_id, notification_id, company_id, channel, attempt, run_at)
        VALUES (${job.deliveryId}::uuid, ${job.notificationId}::uuid, ${job.companyId}::uuid, ${job.channel}, ${job.attempt}::int,
                now() + make_interval(secs => ${delaySeconds ?? 0}::double precision))
        ON CONFLICT (delivery_id, attempt) DO NOTHING`)
      if (!delaySeconds) wake()
    },

    async consume(consumer: (job: NotificationJob) => Promise<void>): Promise<void> {
      if (isRunning) throw new Error('notification-module: createPostgresQueue já tem um consumidor ativo')
      handler = consumer
      isRunning = true
      for (let index = 0; index < concurrency; index += 1) runners.push(runLoop())
    },

    // Para de reivindicar e espera os handlers em andamento (até `closeTimeoutMs`); o que não terminar
    // fica com o lease e volta à fila quando ele vencer.
    async close(): Promise<void> {
      isRunning = false
      wake()
      let timer: ReturnType<typeof setTimeout> | undefined
      const timeout = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, closeTimeoutMs)
      })
      await Promise.race([Promise.allSettled(runners), timeout])
      clearTimeout(timer)
      runners.length = 0
      handler = undefined
    },

    purgeFinished,
  }
}
