/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Contra Postgres real: roda quando `DATABASE_URL` existe (CI tem o serviço; localmente,
 * `docker run --rm -p 55433:5432 -e POSTGRES_PASSWORD=pg postgres:17-alpine` e
 * `DATABASE_URL=postgres://postgres:pg@localhost:55433/postgres`). O arquivo cria e descarta o
 * próprio banco (`job_queue_it_<timestamp>`).
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'bun:test'
import { randomUUID } from 'node:crypto'

import {
  InvalidJobParamsError,
  JobNotFoundError,
  JobNotRetryableError,
  PermanentJobError,
  type JobHandler,
  type JobQueueHooks,
  type JobRecord,
  type LoggerPort,
  type ScheduleJobParams,
} from '@adatechnology/job-queue-contracts'
import { SQL } from 'bun'
import { drizzle as drizzleBun } from 'drizzle-orm/bun-sql'
import { migrate as migrateBun } from 'drizzle-orm/bun-sql/migrator'
import { drizzle as drizzlePostgresJs } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'

import type { JobQueueDatabase } from '../database.types'
import { createJobQueueModule, type JobQueueModule } from '../JobQueueModule'
import { runJobQueueMigrations } from '../runMigrations'
import { claimDueJobs } from './claim'
import { createFakeClock, type FakeClock } from '../testing'
import type { JobWorkerOptions } from './JobWorker'

const BASE_URL = process.env.DATABASE_URL
const databaseName = `job_queue_it_${Date.now()}`
const NO_JITTER = { baseSeconds: 10, maxSeconds: 1_000, jitterRatio: 0 }
const KIND = 'reservation.hold-expiry'
const HOUR_MS = 3_600_000

let adminClient: SQL
let bunClient: SQL
let postgresJsClient: ReturnType<typeof postgres>
let bunDb: JobQueueDatabase
let postgresJsDb: JobQueueDatabase
let clock: FakeClock
let started: JobQueueModule[] = []

type Row = Record<string, unknown>

function build(params: {
  readonly handlers?: Record<string, JobHandler>
  readonly hooks?: JobQueueHooks
  readonly logger?: LoggerPort
  readonly worker?: JobWorkerOptions
  readonly db?: JobQueueDatabase
}): JobQueueModule {
  return createJobQueueModule({
    db: params.db ?? bunDb,
    handlers: params.handlers ?? {},
    hooks: params.hooks,
    logger: params.logger,
    clock,
    worker: { pollIntervalMs: 20, backoff: NO_JITTER, ...params.worker },
  })
}

function job(overrides: Partial<ScheduleJobParams> = {}): ScheduleJobParams {
  return {
    kind: KIND,
    runAt: new Date(clock.now().getTime() - 1_000),
    reference: { type: 'reservation', id: 'r-1' },
    ownerRef: 'tenant-1',
    idempotencyKey: `key-${randomUUID()}`,
    ...overrides,
  }
}

async function rows(where = 'TRUE'): Promise<Row[]> {
  return bunClient.unsafe(`SELECT * FROM job_queue.jobs WHERE ${where} ORDER BY created_at, id`)
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

async function expireLeases(): Promise<void> {
  await bunClient.unsafe("UPDATE job_queue.jobs SET lease_until = now() - interval '1 second' WHERE status = 'running'")
}

// Estado que um worker morto no meio do handler deixa para trás.
async function simulateCrash(params: { readonly attempts: number; readonly claimCount: number }): Promise<void> {
  await bunClient.unsafe(
    `UPDATE job_queue.jobs SET status = 'running', attempts = ${params.attempts}, claim_count = ${params.claimCount}, lease_until = now() - interval '1 second'`,
  )
}

async function waitFor(condition: () => boolean | Promise<boolean>, timeoutMs = 5_000): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await condition()) return
    await Bun.sleep(15)
  }
  throw new Error('waitFor: timeout')
}

describe.skipIf(!BASE_URL)('job-queue-module (Postgres real)', () => {
  beforeAll(async () => {
    adminClient = new SQL(BASE_URL!)
    await adminClient.unsafe(`CREATE DATABASE ${databaseName}`)
    const url = new URL(BASE_URL!)
    url.pathname = `/${databaseName}`
    bunClient = new SQL(url.toString())
    bunDb = drizzleBun(bunClient) as unknown as JobQueueDatabase
    postgresJsClient = postgres(url.toString(), { max: 4, onnotice: () => undefined })
    postgresJsDb = drizzlePostgresJs(postgresJsClient) as unknown as JobQueueDatabase
    await runJobQueueMigrations({ db: bunDb, migrate: migrateBun as never, layout: 'journal' })
  })

  afterAll(async () => {
    await postgresJsClient.end({ timeout: 2 })
    await bunClient.close()
    await adminClient.unsafe(`DROP DATABASE IF EXISTS ${databaseName} WITH (FORCE)`)
    await adminClient.close()
  })

  beforeEach(async () => {
    clock = createFakeClock(new Date('2026-12-02T12:00:00.000Z'))
    await bunClient.unsafe('TRUNCATE job_queue.jobs')
  })

  afterEach(async () => {
    await Promise.all(started.map((module) => module.worker.stop()))
    started = []
  })

  it('migrations são re-executáveis', async () => {
    await runJobQueueMigrations({ db: bunDb, migrate: migrateBun as never })
    expect((await rows()).length).toBe(0)
  })

  describe('schedule', () => {
    it('é idempotente: mesma chave devolve o mesmo job, inclusive em chamadas concorrentes', async () => {
      const { queue } = build({})
      const params = job({ idempotencyKey: 'reservation:r-1:hold-expiry' })

      const results = await Promise.all(Array.from({ length: 6 }, () => queue.schedule(params)))

      expect(new Set(results.map((result) => result.id)).size).toBe(1)
      expect(await rows()).toHaveLength(1)
    })

    it('devolve job cancelado ou concluído como está, sem reativar', async () => {
      const { queue, worker } = build({ handlers: { [KIND]: async () => undefined } })
      const done = await queue.schedule(job({ idempotencyKey: 'done', reference: { type: 'reservation', id: 'done' } }))
      await worker.runOnce()
      const cancelled = await queue.schedule(
        job({ idempotencyKey: 'cancelled', runAt: new Date(clock.now().getTime() + HOUR_MS) }),
      )
      await queue.cancelByReference({ reference: cancelled.reference })

      expect((await queue.schedule(job({ idempotencyKey: 'done' }))).status).toBe('done')
      expect((await queue.schedule(job({ idempotencyKey: 'cancelled' }))).status).toBe('cancelled')
      expect(await rows()).toHaveLength(2)
      expect(done.id).toBeDefined()
    })

    it('grava e devolve todos os campos', async () => {
      const { queue } = build({})
      const runAt = new Date(clock.now().getTime() + 2 * HOUR_MS)
      const record = await queue.schedule(
        job({
          runAt,
          payload: { reservationId: 'r-1', retries: 2, flag: true },
          maxAttempts: 7,
          idempotencyKey: 'full',
        }),
      )

      expect(record).toMatchObject({
        kind: KIND,
        status: 'pending',
        runAt,
        nextRunAt: runAt,
        reference: { type: 'reservation', id: 'r-1' },
        ownerRef: 'tenant-1',
        payload: { reservationId: 'r-1', retries: 2, flag: true },
        attempts: 0,
        maxAttempts: 7,
        lastError: undefined,
        finishedAt: undefined,
      })
      expect(record.createdAt).toEqual(clock.now())
    })

    it('rejeita parâmetro inválido e transação sem execute', async () => {
      const { queue } = build({})
      await expect(queue.schedule(job({ idempotencyKey: ' ' }))).rejects.toBeInstanceOf(InvalidJobParamsError)
      await expect(queue.schedule(job(), { transaction: {} })).rejects.toBeInstanceOf(InvalidJobParamsError)
    })

    it('na transação do host: commit grava, rollback não deixa job nenhum', async () => {
      const { queue } = build({})

      await expect(
        bunDb.transaction(async (transaction) => {
          await queue.schedule(job({ idempotencyKey: 'rolled-back' }), { transaction })
          throw new Error('rollback do host')
        }),
      ).rejects.toThrow('rollback do host')
      expect(await rows()).toHaveLength(0)

      await bunDb.transaction(async (transaction) => {
        await queue.schedule(job({ idempotencyKey: 'committed' }), { transaction })
      })
      expect(await rows()).toHaveLength(1)
    })

    it('cancelamento e reagendamento também participam da transação do host', async () => {
      const { queue } = build({})
      const future = new Date(clock.now().getTime() + HOUR_MS)
      const record = await queue.schedule(job({ runAt: future, idempotencyKey: 'tx-cancel' }))

      await bunDb
        .transaction(async (transaction) => {
          await queue.cancelByReference({ reference: record.reference }, { transaction })
          throw new Error('rollback')
        })
        .catch(() => undefined)
      expect((await rows())[0]?.status).toBe('pending')

      await bunDb
        .transaction(async (transaction) => {
          await queue.reschedule({ idempotencyKey: 'tx-cancel', runAt: new Date(0) }, { transaction })
          throw new Error('rollback')
        })
        .catch(() => undefined)
      expect(new Date((await rows())[0]?.run_at as string)).toEqual(future)
    })
  })

  describe('worker', () => {
    it('executa o job vencido uma vez e marca done; não executa o que ainda não venceu', async () => {
      const calls: JobRecord[] = []
      const { queue, worker } = build({ handlers: { [KIND]: async ({ job: record }) => void calls.push(record) } })
      await queue.schedule(job({ idempotencyKey: 'due', payload: { reservationId: 'r-1' } }))
      await queue.schedule(job({ idempotencyKey: 'later', runAt: new Date(clock.now().getTime() + HOUR_MS) }))

      expect(await worker.runOnce()).toBe(1)
      expect(await worker.runOnce()).toBe(0)

      expect(calls).toHaveLength(1)
      expect(calls[0]).toMatchObject({ attempts: 1, status: 'running', payload: { reservationId: 'r-1' } })
      expect((await rows("idempotency_key = 'due'"))[0]).toMatchObject({ status: 'done', attempts: 1 })
      expect((await rows("idempotency_key = 'later'"))[0]?.status).toBe('pending')
    })

    it('dois workers concorrentes (drivers diferentes): cada job roda exatamente uma vez', async () => {
      const executions = new Map<string, number>()
      const workersSeen = new Set<string>()
      const handlerFor =
        (name: string): JobHandler =>
        async ({ job: record }) => {
          executions.set(record.id, (executions.get(record.id) ?? 0) + 1)
          workersSeen.add(name)
          await Bun.sleep(15)
        }
      const workerA = build({ db: bunDb, handlers: { [KIND]: handlerFor('A') }, worker: { batchSize: 3 } })
      const workerB = build({ db: postgresJsDb, handlers: { [KIND]: handlerFor('B') }, worker: { batchSize: 3 } })
      started.push(workerA, workerB)
      for (let index = 0; index < 30; index += 1) await workerA.queue.schedule(job({ idempotencyKey: `n-${index}` }))

      workerA.worker.start()
      workerB.worker.start()
      await waitFor(async () => (await rows("status = 'done'")).length === 30)

      expect(executions.size).toBe(30)
      expect([...executions.values()].every((count) => count === 1)).toBe(true)
      expect([...workersSeen].sort()).toEqual(['A', 'B'])
    })

    it('lease vencido é reivindicado por outro worker; a conclusão tardia do antigo é ignorada', async () => {
      const gate = deferred()
      const warnings: string[] = []
      const logger: LoggerPort = { debug() {}, info() {}, error() {}, warn: (message) => void warnings.push(message) }
      const first = build({ handlers: { [KIND]: () => gate.promise }, worker: { leaseSeconds: 60 }, logger })
      const recovery = build({ db: postgresJsDb, handlers: { [KIND]: async () => undefined } })
      await first.queue.schedule(job({ idempotencyKey: 'lease' }))

      const inFlight = first.worker.runOnce()
      await waitFor(async () => (await rows("status = 'running'")).length === 1)
      expect(await recovery.worker.runOnce()).toBe(0)

      await expireLeases()
      expect(await recovery.worker.runOnce()).toBe(1)
      expect((await rows())[0]).toMatchObject({ status: 'done', attempts: 2, claim_count: 2 })

      gate.resolve()
      await inFlight
      expect((await rows())[0]).toMatchObject({ status: 'done', claim_count: 2 })
      expect(warnings).toContain('job-queue.completion_ignored')
    })

    it('processo morto na última tentativa: vira failed (sem rodar uma a mais) e chama onExhausted', async () => {
      const exhausted: JobRecord[] = []
      const executed: string[] = []
      const recovery = build({
        handlers: { [KIND]: async ({ job: record }) => void executed.push(record.id) },
        hooks: { onExhausted: (record) => void exhausted.push(record) },
      })
      await recovery.queue.schedule(job({ idempotencyKey: 'abandoned', maxAttempts: 2 }))
      await simulateCrash({ attempts: 2, claimCount: 2 })

      await recovery.worker.runOnce()

      expect(executed).toHaveLength(0)
      expect(exhausted).toHaveLength(1)
      expect((await rows())[0]).toMatchObject({ status: 'failed', attempts: 2 })
      expect(String((await rows())[0]?.last_error)).toContain('Lease expirado')
    })

    it('claim não reivindica job running de lease vencido que já gastou todas as tentativas (brecha entre failAbandoned e claim)', async () => {
      const { queue } = build({})
      await queue.schedule(job({ idempotencyKey: 'gap', maxAttempts: 3 }))
      await simulateCrash({ attempts: 3, claimCount: 3 })
      const claim = { db: bunDb, clock, leaseSeconds: 60, limit: 5 }

      expect(await claimDueJobs(claim)).toEqual([])

      await bunClient.unsafe('UPDATE job_queue.jobs SET attempts = 2')
      const reclaimed = await claimDueJobs(claim)
      expect(reclaimed).toHaveLength(1)
      expect(reclaimed[0]).toMatchObject({ claimCount: 4, job: { attempts: 3 } })
    })

    it('fencing sobrevive ao retry manual: worker zumbi não conclui o ciclo novo', async () => {
      const zombieGate = deferred()
      const secondCycleGate = deferred()
      const warnings: string[] = []
      const logger: LoggerPort = { debug() {}, info() {}, error() {}, warn: (message) => void warnings.push(message) }
      const zombie = build({ handlers: { [KIND]: () => zombieGate.promise }, worker: { leaseSeconds: 60 }, logger })
      const failing = build({
        db: postgresJsDb,
        handlers: {
          [KIND]: async () => {
            throw new PermanentJobError('definitivo')
          },
        },
      })
      const secondCycle = build({ db: postgresJsDb, handlers: { [KIND]: () => secondCycleGate.promise } })
      const scheduled = await zombie.queue.schedule(job({ idempotencyKey: 'fence' }))

      const zombieRun = zombie.worker.runOnce()
      await waitFor(async () => (await rows("status = 'running'")).length === 1)
      await expireLeases()
      await failing.worker.runOnce()
      expect((await rows())[0]).toMatchObject({ status: 'failed', attempts: 2, claim_count: 2 })

      await failing.queue.retry({ jobId: scheduled.id, actor: 'user-1' })
      const secondRun = secondCycle.worker.runOnce()
      await waitFor(async () => (await rows("status = 'running'")).length === 1)
      // `attempts` voltou a 1, igual ao do zumbi; só o token de claim os distingue.
      expect((await rows())[0]).toMatchObject({ attempts: 1, claim_count: 3 })

      zombieGate.resolve()
      await zombieRun
      expect((await rows())[0]).toMatchObject({ status: 'running', claim_count: 3 })
      expect(warnings).toContain('job-queue.completion_ignored')

      secondCycleGate.resolve()
      await secondRun
      expect((await rows())[0]).toMatchObject({ status: 'done', claim_count: 3 })
    })

    it('handler pendurado estoura o timeout, é repetido e os outros jobs seguem fluindo', async () => {
      let hungCalls = 0
      let wasAborted = false
      const finished: string[] = []
      const module = build({
        handlers: {
          [KIND]: async ({ job: record, signal }) => {
            if (record.idempotencyKey === 'hung' && ++hungCalls === 1) {
              signal.addEventListener('abort', () => void (wasAborted = true))
              await new Promise<never>(() => undefined) // nunca volta, nem ao abortar
            }
            finished.push(record.idempotencyKey)
          },
        },
        worker: { batchSize: 2, handlerTimeoutMs: 500, leaseSeconds: 60 },
      })
      started.push(module)
      await module.queue.schedule(job({ idempotencyKey: 'hung' }))
      for (let index = 0; index < 6; index += 1) await module.queue.schedule(job({ idempotencyKey: `quick-${index}` }))

      module.worker.start()
      await waitFor(() => finished.length === 6)
      expect((await rows("idempotency_key = 'hung'"))[0]?.status).toBe('running')

      await waitFor(async () => (await rows("idempotency_key = 'hung'"))[0]?.status === 'pending')
      expect(wasAborted).toBe(true)
      expect(String((await rows("idempotency_key = 'hung'"))[0]?.last_error)).toContain('JobHandlerTimeoutError')

      clock.advanceMilliseconds(10_000)
      module.worker.wake()
      await waitFor(async () => (await rows("idempotency_key = 'hung'"))[0]?.status === 'done')
      expect((await rows("idempotency_key = 'hung'"))[0]).toMatchObject({ attempts: 2 })
    })

    it('o banco recusa job running sem lease', async () => {
      const { queue } = build({})
      await queue.schedule(job({ idempotencyKey: 'check' }))

      // `expect(...).rejects` sobre erro do Bun.SQL trava o processo no Bun 1.3.14 (CPU a 100%, nunca encerra).
      const failure = await bunClient
        .unsafe("UPDATE job_queue.jobs SET status = 'running', lease_until = NULL")
        .then(() => undefined, (error: unknown) => error)
      expect(failure).toBeInstanceOf(Error)
    })

    it('heartbeat renova o lease enquanto o handler roda: outro worker não rouba job lento', async () => {
      const realClock = { now: () => new Date() }
      const slow = createJobQueueModule({
        db: bunDb,
        clock: realClock,
        handlers: { [KIND]: () => Bun.sleep(900) },
        worker: { leaseSeconds: 0.6 },
      })
      const rival = createJobQueueModule({
        db: postgresJsDb,
        clock: realClock,
        handlers: { [KIND]: async () => undefined },
        worker: { leaseSeconds: 0.6 },
      })
      await slow.queue.schedule(job({ idempotencyKey: 'slow', runAt: new Date(Date.now() - 1_000) }))

      const inFlight = slow.worker.runOnce()
      await waitFor(async () => (await rows("status = 'running'")).length === 1)
      await Bun.sleep(700)

      expect(await rival.worker.runOnce()).toBe(0)
      await inFlight
      expect((await rows())[0]).toMatchObject({ status: 'done', attempts: 1 })
    })

    it('erro comum: backoff exponencial, depois failed com onExhausted chamado uma só vez', async () => {
      const retried: Array<{ attempts: number; nextRunAt: Date }> = []
      const exhausted: JobRecord[] = []
      const { queue, worker } = build({
        handlers: {
          [KIND]: async () => {
            throw new Error('provedor fora do ar')
          },
        },
        hooks: {
          onRetried: (record) => void retried.push({ attempts: record.attempts, nextRunAt: record.nextRunAt }),
          onExhausted: (record) => void exhausted.push(record),
        },
      })
      await queue.schedule(job({ idempotencyKey: 'flaky', maxAttempts: 3 }))

      await worker.runOnce()
      expect(await worker.runOnce()).toBe(0)
      clock.advanceMilliseconds(10_000)
      await worker.runOnce()
      clock.advanceMilliseconds(20_000)
      await worker.runOnce()
      clock.advanceMilliseconds(1_000_000)
      expect(await worker.runOnce()).toBe(0)

      expect(retried.map((entry) => entry.attempts)).toEqual([1, 2])
      expect(retried[0]?.nextRunAt).toEqual(new Date('2026-12-02T12:00:10.000Z'))
      expect(exhausted).toHaveLength(1)
      expect(exhausted[0]).toMatchObject({ status: 'failed', attempts: 3 })
      expect((await rows())[0]).toMatchObject({
        status: 'failed',
        attempts: 3,
        last_error: 'Error: provedor fora do ar',
      })
    })

    it('PermanentJobError não repete e chama onExhausted', async () => {
      const exhausted: JobRecord[] = []
      const { queue, worker } = build({
        handlers: {
          [KIND]: async () => {
            throw new PermanentJobError('reserva não existe mais')
          },
        },
        hooks: { onExhausted: (record) => void exhausted.push(record) },
      })
      await queue.schedule(job({ idempotencyKey: 'permanent', maxAttempts: 9 }))

      await worker.runOnce()
      clock.advanceMilliseconds(10_000_000)
      expect(await worker.runOnce()).toBe(0)

      expect(exhausted).toHaveLength(1)
      expect((await rows())[0]).toMatchObject({ status: 'failed', attempts: 1 })
    })

    it('tipo sem handler falha de vez com motivo claro', async () => {
      const { queue, worker } = build({ handlers: { [KIND]: async () => undefined } })
      await queue.schedule(job({ idempotencyKey: 'unknown', kind: 'unknown.kind' }))
      await worker.runOnce()

      const [row] = await rows()
      expect(row).toMatchObject({ status: 'failed', attempts: 1 })
      expect(String(row?.last_error)).toContain('Nenhum handler registrado para o tipo "unknown.kind"')
    })

    it('hook que lança não derruba o worker nem o estado do job', async () => {
      const { queue, worker } = build({
        handlers: {
          [KIND]: async () => {
            throw new PermanentJobError('x')
          },
        },
        hooks: {
          onExhausted: () => {
            throw new Error('alerta fora do ar')
          },
        },
      })
      await queue.schedule(job({ idempotencyKey: 'hook-throws' }))

      await worker.runOnce()
      expect((await rows())[0]?.status).toBe('failed')
    })

    it('stop espera o handler em andamento terminar', async () => {
      let isHandlerRunning = false
      const { queue, worker } = build({
        handlers: {
          [KIND]: async () => {
            isHandlerRunning = true
            await Bun.sleep(200)
          },
        },
      })
      await queue.schedule(job({ idempotencyKey: 'graceful' }))

      worker.start()
      await waitFor(() => isHandlerRunning)
      await worker.stop()

      expect((await rows())[0]?.status).toBe('done')
    })

    it('stop desiste após o timeout e deixa o job com o lease', async () => {
      const warnings: string[] = []
      const logger: LoggerPort = { debug() {}, info() {}, error() {}, warn: (message) => void warnings.push(message) }
      let isHandlerRunning = false
      const { queue, worker } = build({
        handlers: {
          [KIND]: async () => {
            isHandlerRunning = true
            await Bun.sleep(400)
          },
        },
        worker: { stopTimeoutMs: 50 },
        logger,
      })
      await queue.schedule(job({ idempotencyKey: 'timeout' }))

      worker.start()
      await waitFor(() => isHandlerRunning)
      const startedAt = Date.now()
      await worker.stop()

      expect(Date.now() - startedAt).toBeLessThan(300)
      expect(warnings).toContain('job-queue.stop_timeout')
      expect((await rows())[0]?.status).toBe('running')
      await waitFor(async () => (await rows())[0]?.status === 'done')
    })
  })

  describe('cancelByReference, reschedule', () => {
    it('cancela só pendentes da referência (running, done e outras referências ficam)', async () => {
      let releaseRunning: () => void = () => undefined
      const gate = new Promise<void>((resolve) => {
        releaseRunning = resolve
      })
      const { queue, worker } = build({
        handlers: { [KIND]: ({ job: record }) => (record.idempotencyKey === 'running' ? gate : Promise.resolve()) },
      })
      await queue.schedule(job({ idempotencyKey: 'done' }))
      await worker.runOnce()
      await queue.schedule(job({ idempotencyKey: 'running' }))
      const inFlight = worker.runOnce()
      await waitFor(async () => (await rows("status = 'running'")).length === 1)
      const future = new Date(clock.now().getTime() + HOUR_MS)
      await queue.schedule(job({ idempotencyKey: 'pending-a', runAt: future }))
      await queue.schedule(job({ idempotencyKey: 'pending-b', runAt: future, kind: 'reservation.balance-charge' }))
      await queue.schedule(
        job({ idempotencyKey: 'other', runAt: future, reference: { type: 'reservation', id: 'r-2' } }),
      )

      expect(await queue.cancelByReference({ reference: { type: 'reservation', id: 'r-1' }, kinds: [KIND] })).toBe(1)
      expect(await queue.cancelByReference({ reference: { type: 'reservation', id: 'r-1' }, kinds: [] })).toBe(0)
      expect(await queue.cancelByReference({ reference: { type: 'reservation', id: 'r-1' } })).toBe(1)

      releaseRunning()
      await inFlight
      const statuses = Object.fromEntries((await rows()).map((row) => [row.idempotency_key, row.status]))
      expect(statuses).toEqual({
        done: 'done',
        running: 'done',
        'pending-a': 'cancelled',
        'pending-b': 'cancelled',
        other: 'pending',
      })
      expect(
        (await queue.listByReference({ type: 'reservation', id: 'r-1' })).map((record) => record.status).sort(),
      ).toEqual(['cancelled', 'cancelled', 'done', 'done'])
    })

    it('reschedule move job pendente e ignora o que não está pendente', async () => {
      const { queue, worker } = build({ handlers: { [KIND]: async () => undefined } })
      await queue.schedule(job({ idempotencyKey: 'move', runAt: new Date(clock.now().getTime() + HOUR_MS) }))
      const target = new Date(clock.now().getTime() + 5 * HOUR_MS)

      const moved = await queue.reschedule({ idempotencyKey: 'move', runAt: target })
      expect(moved).toMatchObject({ runAt: target, nextRunAt: target })
      expect(await queue.reschedule({ idempotencyKey: 'missing', runAt: target })).toBeUndefined()

      clock.advanceMilliseconds(6 * HOUR_MS)
      await worker.runOnce()
      expect(await queue.reschedule({ idempotencyKey: 'move', runAt: target })).toBeUndefined()
    })
  })

  describe('status screen and manual retry', () => {
    async function failedJobs(count: number): Promise<JobQueueModule> {
      const module = build({
        handlers: {
          [KIND]: async () => {
            throw new PermanentJobError('definitivo')
          },
        },
      })
      for (let index = 0; index < count; index += 1) {
        clock.advanceMilliseconds(1_000)
        await module.queue.schedule(
          job({ idempotencyKey: `f-${index}`, ownerRef: index % 2 === 0 ? 'tenant-a' : 'tenant-b' }),
        )
        await module.worker.runOnce()
      }
      return module
    }

    it('listFailed pagina por cursor (mais recente primeiro) e filtra por ownerRef', async () => {
      const { queue } = await failedJobs(5)

      const first = await queue.listFailed({ limit: 2 })
      const second = await queue.listFailed({ limit: 2, cursor: first.nextCursor })
      const third = await queue.listFailed({ limit: 2, cursor: second.nextCursor })

      expect(first.items.map((item) => item.idempotencyKey)).toEqual(['f-4', 'f-3'])
      expect(second.items.map((item) => item.idempotencyKey)).toEqual(['f-2', 'f-1'])
      expect(third.items.map((item) => item.idempotencyKey)).toEqual(['f-0'])
      expect(third.nextCursor).toBeUndefined()
      expect((await queue.listFailed({ limit: 10, ownerRef: 'tenant-b' })).items).toHaveLength(2)
      await expect(queue.listFailed({ limit: 2, cursor: 'lixo' })).rejects.toBeInstanceOf(InvalidJobParamsError)
      const forged = Buffer.from(`${Date.now()}:not-a-uuid`).toString('base64url')
      await expect(queue.listFailed({ limit: 2, cursor: forged })).rejects.toBeInstanceOf(InvalidJobParamsError)
      for (const limit of [0, 501, 1.5, Number.NaN]) {
        await expect(queue.listFailed({ limit })).rejects.toBeInstanceOf(InvalidJobParamsError)
      }
    })

    it('retry manual reabre o job failed, grava quem pediu e quando, e ele roda de novo', async () => {
      let isHealthy = false
      const calls: string[] = []
      const { queue, worker } = build({
        handlers: {
          [KIND]: async ({ job: record }) => {
            calls.push(record.id)
            if (!isHealthy) throw new PermanentJobError('destino inválido')
          },
        },
      })
      const scheduled = await queue.schedule(job({ idempotencyKey: 'manual' }))
      await worker.runOnce()
      expect((await queue.listFailed({ limit: 5 })).items).toHaveLength(1)

      isHealthy = true
      clock.advanceMilliseconds(60_000)
      const retried = await queue.retry({ jobId: scheduled.id, actor: 'user-42' })

      expect(retried).toMatchObject({
        status: 'pending',
        attempts: 0,
        retriedBy: 'user-42',
        retriedAt: clock.now(),
        finishedAt: undefined,
      })
      expect((await queue.listFailed({ limit: 5 })).items).toHaveLength(0)
      await worker.runOnce()
      expect(calls).toHaveLength(2)
      expect((await rows())[0]).toMatchObject({ status: 'done', retried_by: 'user-42' })
    })

    it('retry recusa job que não falhou, inexistente e id malformado', async () => {
      const { queue } = build({})
      const pending = await queue.schedule(
        job({ idempotencyKey: 'pending', runAt: new Date(clock.now().getTime() + HOUR_MS) }),
      )

      await expect(queue.retry({ jobId: pending.id, actor: 'user-1' })).rejects.toBeInstanceOf(JobNotRetryableError)
      await expect(queue.retry({ jobId: randomUUID(), actor: 'user-1' })).rejects.toBeInstanceOf(JobNotFoundError)
      await expect(queue.retry({ jobId: 'não-é-uuid', actor: 'user-1' })).rejects.toBeInstanceOf(JobNotFoundError)
      await expect(queue.retry({ jobId: pending.id, actor: ' ' })).rejects.toBeInstanceOf(InvalidJobParamsError)
    })
  })

  describe('retention', () => {
    it('purgeFinished apaga done/cancelled antigos e preserva recentes e failed', async () => {
      const { queue, worker } = build({
        handlers: {
          [KIND]: async ({ job: record }) => {
            if (record.idempotencyKey.startsWith('fail')) throw new PermanentJobError('x')
          },
        },
      })
      const future = new Date(clock.now().getTime() + 100 * 24 * HOUR_MS)
      await queue.schedule(job({ idempotencyKey: 'old-done' }))
      await queue.schedule(
        job({ idempotencyKey: 'old-cancelled', runAt: future, reference: { type: 'reservation', id: 'c' } }),
      )
      await queue.schedule(job({ idempotencyKey: 'fail-old' }))
      await worker.runOnce()
      await queue.cancelByReference({ reference: { type: 'reservation', id: 'c' } })

      clock.advanceMilliseconds(40 * 24 * HOUR_MS)
      await queue.schedule(job({ idempotencyKey: 'new-done' }))
      await worker.runOnce()

      expect(await worker.purgeFinished()).toBe(2)
      expect((await rows()).map((row) => row.idempotency_key).sort()).toEqual(['fail-old', 'new-done'])
      clock.advanceMilliseconds(1_000)
      expect(await worker.purgeFinished({ olderThanDays: 0 })).toBe(1)
    })
  })
})
