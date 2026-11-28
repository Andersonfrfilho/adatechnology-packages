/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Contra Postgres real: roda quando `DATABASE_URL` existe (CI tem o serviço; localmente,
 * `docker run --rm -p 55432:5432 -e POSTGRES_PASSWORD=pg postgres:17`). Cada arquivo cria e
 * descarta o próprio banco.
 */

import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { randomUUID } from 'node:crypto'

import type { NotificationJob } from '@adatechnology/notification-contracts'
import { SQL } from 'bun'
import { drizzle as drizzleBun } from 'drizzle-orm/bun-sql'
import { migrate as migrateBun } from 'drizzle-orm/bun-sql/migrator'
import { drizzle as drizzlePostgresJs } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

import type { NotificationDatabase } from '../database.types'
import { runNotificationMigrations } from '../runMigrations'
import { createPostgresQueue, type PostgresQueue, type PostgresQueueOptions } from './postgres'

const BASE_URL = process.env.DATABASE_URL
const databaseName = `notif_queue_${Date.now()}`
const POLL_MS = 25

let adminClient: SQL
let bunClient: SQL
let postgresJsClient: ReturnType<typeof postgres>
let bunDb: NotificationDatabase
let postgresJsDb: NotificationDatabase

function jobOf(attempt = 0): NotificationJob {
  return {
    notificationId: randomUUID(),
    deliveryId: randomUUID(),
    companyId: randomUUID(),
    channel: 'email',
    attempt,
  } as NotificationJob
}

function queueOf(db: NotificationDatabase, extra: Partial<PostgresQueueOptions> = {}): PostgresQueue {
  return createPostgresQueue({ db, pollIntervalMs: POLL_MS, ...extra })
}

async function waitFor(condition: () => boolean | Promise<boolean>, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await condition()) return
    await Bun.sleep(20)
  }
  throw new Error('waitFor: timeout')
}

async function rowOf(deliveryId: string, attempt: number): Promise<Record<string, any> | undefined> {
  const rows = await bunClient.unsafe(
    'SELECT status, claims, last_error, finished_at, EXTRACT(EPOCH FROM (run_at - now()))::float AS wait_seconds FROM notification.queue_jobs WHERE delivery_id = $1 AND attempt = $2',
    [deliveryId, attempt],
  )
  return rows[0]
}

describe.skipIf(!BASE_URL)('createPostgresQueue (Postgres real)', () => {
  beforeAll(async () => {
    adminClient = new SQL(BASE_URL!)
    await adminClient.unsafe(`CREATE DATABASE ${databaseName}`)
    const url = new URL(BASE_URL!)
    url.pathname = `/${databaseName}`
    bunClient = new SQL(url.toString())
    bunDb = drizzleBun(bunClient) as unknown as NotificationDatabase
    postgresJsClient = postgres(url.toString(), { max: 4, onnotice: () => undefined })
    postgresJsDb = drizzlePostgresJs(postgresJsClient) as unknown as NotificationDatabase
    await runNotificationMigrations({ db: bunDb, migrate: migrateBun as never, layout: 'journal' })
  })

  afterAll(async () => {
    await postgresJsClient.end({ timeout: 2 })
    await bunClient.close()
    await adminClient.unsafe(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`)
    await adminClient.close()
  })

  it('processa o job e o marca como done; enqueue repetido não duplica', async () => {
    const queue = queueOf(bunDb)
    const job = jobOf()
    const seen: NotificationJob[] = []
    await queue.enqueue({ job })
    await queue.enqueue({ job })
    await queue.consume(async (received) => void seen.push(received))
    await waitFor(async () => (await rowOf(job.deliveryId, 0))?.status === 'done')
    await queue.close()
    expect(seen).toHaveLength(1)
    expect(seen[0]).toEqual(job)
  })

  it('só guarda referências: nenhuma coluna da fila carrega endereço ou corpo', async () => {
    const columns = await bunClient.unsafe(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = 'notification' AND table_name = 'queue_jobs'",
    )
    const names = columns.map((column: { column_name: string }) => column.column_name)
    expect(names).not.toContain('payload')
    expect(names).not.toContain('target')
  })

  it('respeita delaySeconds: o job só roda depois do run_at', async () => {
    const queue = queueOf(bunDb)
    const job = jobOf(1)
    const calls: number[] = []
    await queue.consume(async () => void calls.push(Date.now()))
    const startedAt = Date.now()
    await queue.enqueue({ job, delaySeconds: 1 })
    await Bun.sleep(400)
    expect(calls).toHaveLength(0)
    await waitFor(() => calls.length === 1, 4_000)
    await queue.close()
    expect(calls[0]! - startedAt).toBeGreaterThanOrEqual(900)
  })

  it('restart no meio do retry: o job reagendado sobrevive e roda numa instância nova', async () => {
    const first = queueOf(bunDb)
    const job = jobOf(0)
    // o handler faz o que `applyDeliveryOutcome` faz num retriable: re-enfileira a próxima tentativa e termina
    await first.consume(async (received) => {
      await first.enqueue({ job: { ...received, attempt: received.attempt + 1 }, delaySeconds: 1 })
    })
    await first.enqueue({ job })
    await waitFor(async () => (await rowOf(job.deliveryId, 1)) !== undefined)
    await first.close() // "processo derrubado" antes de a tentativa 1 vencer

    const seen: number[] = []
    const second = queueOf(postgresJsDb) // outro processo, outro driver
    await second.consume(async (received) => void seen.push(received.attempt))
    await waitFor(() => seen.length === 1, 4_000)
    await second.close()
    expect(seen).toEqual([1])
    expect((await rowOf(job.deliveryId, 0))?.status).toBe('done')
    expect((await rowOf(job.deliveryId, 1))?.status).toBe('done')
  })

  it('duas instâncias concorrentes nunca enviam a mesma entrega duas vezes', async () => {
    const jobs = Array.from({ length: 40 }, () => jobOf())
    const sent = new Map<string, number>()
    const handler = async (received: NotificationJob): Promise<void> => {
      await Bun.sleep(5)
      sent.set(received.deliveryId, (sent.get(received.deliveryId) ?? 0) + 1)
    }
    const workerA = queueOf(bunDb, { concurrency: 3 })
    const workerB = queueOf(postgresJsDb, { concurrency: 3 })
    for (const job of jobs) await workerA.enqueue({ job })
    await Promise.all([workerA.consume(handler), workerB.consume(handler)])
    await waitFor(() => sent.size === jobs.length, 8_000)
    await Bun.sleep(300)
    await Promise.all([workerA.close(), workerB.close()])
    expect(sent.size).toBe(40)
    expect([...sent.values()].every((count) => count === 1)).toBe(true)
  })

  it('lease vencido devolve o job à fila (processo morreu no meio do handler)', async () => {
    const job = jobOf()
    const stuck = queueOf(bunDb, { leaseSeconds: 1, closeTimeoutMs: 50 })
    await stuck.enqueue({ job })
    await stuck.consume(() => new Promise<void>(() => undefined)) // nunca termina
    await waitFor(async () => (await rowOf(job.deliveryId, 0))?.claims === 1)
    await stuck.close() // desiste do handler pendurado, como um processo morto

    const seen: string[] = []
    const rescuer = queueOf(postgresJsDb, { leaseSeconds: 1 })
    await rescuer.consume(async (received) => void seen.push(received.deliveryId))
    await Bun.sleep(300)
    expect(seen).toHaveLength(0) // lease ainda vale
    await waitFor(() => seen.length === 1, 4_000)
    await rescuer.close()
    expect(seen).toEqual([job.deliveryId])
  })

  it('handler que lança: backoff exponencial, guarda só o código e esgota em failed', async () => {
    const job = jobOf()
    const queue = queueOf(bunDb, { maximumClaims: 2, backoffBaseSeconds: 2 })
    await queue.enqueue({ job })
    await queue.consume(async () => {
      throw new TypeError('smtp user@example.com recusou')
    })
    await waitFor(async () => (await rowOf(job.deliveryId, 0))?.last_error === 'TypeError')
    const afterFirst = await rowOf(job.deliveryId, 0)
    // base 2s × 2^(claims-1) = 2s de espera até a próxima reivindicação
    expect(afterFirst?.status).toBe('pending')
    expect(afterFirst?.claims).toBe(1)
    expect(afterFirst?.wait_seconds).toBeGreaterThan(0.5)
    expect(afterFirst?.wait_seconds).toBeLessThanOrEqual(2)
    await waitFor(async () => (await rowOf(job.deliveryId, 0))?.status === 'failed', 8_000)
    await queue.close()
    const final = await rowOf(job.deliveryId, 0)
    expect(final?.claims).toBe(2)
    expect(final?.last_error).toBe('TypeError')
    expect(JSON.stringify(final)).not.toContain('example.com')
  })

  it('purgeFinished apaga done/failed antigos e mantém o resto', async () => {
    const queue = queueOf(bunDb, { retentionDays: 7 })
    const old = jobOf()
    const fresh = jobOf()
    const waiting = jobOf()
    for (const job of [old, fresh, waiting]) await queue.enqueue({ job, delaySeconds: 3600 })
    await bunClient.unsafe(
      "UPDATE notification.queue_jobs SET status='done', finished_at = now() - interval '8 days' WHERE delivery_id = $1",
      [old.deliveryId],
    )
    await bunClient.unsafe(
      "UPDATE notification.queue_jobs SET status='done', finished_at = now() WHERE delivery_id = $1",
      [fresh.deliveryId],
    )
    expect(await queue.purgeFinished()).toBe(1)
    expect(await rowOf(old.deliveryId, 0)).toBeUndefined()
    expect(await rowOf(fresh.deliveryId, 0)).toBeDefined()
    expect((await rowOf(waiting.deliveryId, 0))?.status).toBe('pending')
  })

  it('close() espera o handler em andamento terminar', async () => {
    const queue = queueOf(bunDb)
    const job = jobOf()
    let finished = false
    await queue.enqueue({ job })
    await queue.consume(async () => {
      await Bun.sleep(300)
      finished = true
    })
    await waitFor(async () => (await rowOf(job.deliveryId, 0))?.claims === 1)
    await queue.close()
    expect(finished).toBe(true)
    expect((await rowOf(job.deliveryId, 0))?.status).toBe('done')
  })
})

describe('createPostgresQueue (unitário)', () => {
  it('recusa um segundo consumidor na mesma instância', async () => {
    const execute = async (): Promise<unknown[]> => []
    const queue = createPostgresQueue({ db: { execute } as unknown as NotificationDatabase, pollIntervalMs: 10 })
    await queue.consume(async () => undefined)
    await expect(queue.consume(async () => undefined)).rejects.toThrow('consumidor ativo')
    await queue.close()
  })

  it('aceita o formato `{ rows }` do node-postgres e o array puro', async () => {
    const claimedRow = {
      id: randomUUID(),
      delivery_id: randomUUID(),
      notification_id: randomUUID(),
      company_id: randomUUID(),
      channel: 'push',
      attempt: 2,
      claims: 1,
    }
    for (const shape of [(rows: unknown[]): unknown => rows, (rows: unknown[]): unknown => ({ rows })]) {
      let isServed = false
      const db = {
        execute: async (query: { queryChunks: unknown[] }): Promise<unknown> => {
          const isClaim = JSON.stringify(query.queryChunks).includes('SKIP LOCKED')
          if (isServed || !isClaim) return shape([])
          isServed = true
          return shape([claimedRow])
        },
      }
      const received: NotificationJob[] = []
      const queue = createPostgresQueue({ db: db as unknown as NotificationDatabase, pollIntervalMs: 10 })
      await queue.consume(async (job) => void received.push(job))
      await waitFor(() => received.length === 1)
      await queue.close()
      expect(received[0]?.attempt).toBe(2)
    }
  })
})
