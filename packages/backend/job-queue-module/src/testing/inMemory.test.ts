/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { beforeEach, describe, expect, it } from 'bun:test'

import {
  InvalidJobParamsError,
  JobNotFoundError,
  JobNotRetryableError,
  JobStatus,
  PermanentJobError,
  type JobRecord,
  type ScheduleJobParams,
} from '@adatechnology/job-queue-contracts'

import { createFakeClock, createInMemoryJobQueue, type FakeClock } from './index'

const NO_JITTER = { baseSeconds: 10, maxSeconds: 1_000, jitterRatio: 0 }
const KIND = 'reservation.hold-expiry'

let clock: FakeClock

function inTwoHours(overrides: Partial<ScheduleJobParams> = {}): ScheduleJobParams {
  return {
    kind: KIND,
    runAt: new Date(clock.now().getTime() + 2 * 3_600_000),
    reference: { type: 'reservation', id: 'r-1' },
    ownerRef: 'tenant-1',
    idempotencyKey: 'reservation:r-1:hold-expiry',
    ...overrides,
  }
}

beforeEach(() => {
  clock = createFakeClock()
})

describe('in-memory job queue', () => {
  it('schedule é idempotente por chave: devolve o mesmo job, sem segunda linha', async () => {
    const queue = createInMemoryJobQueue({ clock })
    const first = await queue.schedule(inTwoHours())
    const second = await queue.schedule(inTwoHours({ runAt: new Date(0) }))

    expect(second.id).toBe(first.id)
    expect(queue.all()).toHaveLength(1)
    expect(second.runAt).toEqual(first.runAt)
  })

  it('job cancelado ou concluído não é reativado pela mesma chave', async () => {
    const queue = createInMemoryJobQueue({ clock, handlers: { [KIND]: async () => undefined } })
    await queue.schedule(inTwoHours())
    await queue.cancelByReference({ reference: { type: 'reservation', id: 'r-1' } })

    expect((await queue.schedule(inTwoHours())).status).toBe(JobStatus.CANCELLED)
    expect(queue.all()).toHaveLength(1)
  })

  it('valida os parâmetros na fronteira', async () => {
    const queue = createInMemoryJobQueue({ clock })
    await expect(queue.schedule(inTwoHours({ idempotencyKey: '' }))).rejects.toBeInstanceOf(InvalidJobParamsError)
  })

  it('só roda quando vence, segundo o relógio', async () => {
    const calls: JobRecord[] = []
    const queue = createInMemoryJobQueue({ clock, handlers: { [KIND]: async ({ job }) => void calls.push(job) } })
    await queue.schedule(inTwoHours())

    expect(await queue.runDue()).toBe(0)
    clock.advanceMilliseconds(2 * 3_600_000)
    expect(await queue.runDue()).toBe(1)
    expect(calls).toHaveLength(1)
    expect(queue.all()[0]?.status).toBe(JobStatus.DONE)
    expect(await queue.runDue()).toBe(0)
  })

  it('erro comum repete com backoff; esgotando vira failed e chama onExhausted uma vez', async () => {
    const retried: number[] = []
    const exhausted: JobRecord[] = []
    const queue = createInMemoryJobQueue({
      clock,
      backoff: NO_JITTER,
      handlers: {
        [KIND]: async () => {
          throw new Error('boom')
        },
      },
      hooks: {
        onRetried: (job) => void retried.push(job.attempts),
        onExhausted: (job) => void exhausted.push(job),
      },
    })
    await queue.schedule(inTwoHours({ maxAttempts: 3 }))
    clock.advanceMilliseconds(2 * 3_600_000)

    await queue.runDue()
    expect(queue.all()[0]?.nextRunAt.getTime()).toBe(clock.now().getTime() + 10_000)
    expect(await queue.runDue()).toBe(0)
    clock.advanceMilliseconds(10_000)
    await queue.runDue()
    clock.advanceMilliseconds(20_000)
    await queue.runDue()

    expect(retried).toEqual([1, 2])
    expect(exhausted).toHaveLength(1)
    expect(queue.all()[0]).toMatchObject({ status: JobStatus.FAILED, attempts: 3, lastError: 'Error: boom' })
  })

  it('PermanentJobError não repete', async () => {
    const queue = createInMemoryJobQueue({
      clock,
      handlers: {
        [KIND]: async () => {
          throw new PermanentJobError('reserva não existe mais')
        },
      },
    })
    await queue.schedule(inTwoHours())
    clock.advanceMilliseconds(2 * 3_600_000)
    await queue.runDue()

    expect(queue.all()[0]).toMatchObject({ status: JobStatus.FAILED, attempts: 1 })
  })

  it('tipo sem handler falha de vez com motivo claro', async () => {
    const queue = createInMemoryJobQueue({ clock })
    await queue.schedule(inTwoHours({ kind: 'unknown.kind' }))
    clock.advanceMilliseconds(2 * 3_600_000)
    await queue.runDue()

    expect(queue.all()[0]?.status).toBe(JobStatus.FAILED)
    expect(queue.all()[0]?.lastError).toContain('Nenhum handler registrado para o tipo "unknown.kind"')
  })

  it('cancelByReference cancela só pendentes e respeita kinds', async () => {
    const queue = createInMemoryJobQueue({ clock, handlers: { [KIND]: async () => undefined } })
    const reference = { type: 'reservation', id: 'r-1' }
    await queue.schedule(inTwoHours({ runAt: new Date(clock.now().getTime() - 1), idempotencyKey: 'a' }))
    await queue.runDue()
    await queue.schedule(inTwoHours({ idempotencyKey: 'b' }))
    await queue.schedule(inTwoHours({ idempotencyKey: 'c', kind: 'reservation.balance-charge' }))

    expect(await queue.cancelByReference({ reference, kinds: ['reservation.balance-charge'] })).toBe(1)
    expect(await queue.cancelByReference({ reference })).toBe(1)
    const statuses = Object.fromEntries(queue.all().map((job) => [job.idempotencyKey, job.status]))
    expect(statuses).toEqual({ a: 'done', b: 'cancelled', c: 'cancelled' })
  })

  it('reschedule move só job pendente', async () => {
    const queue = createInMemoryJobQueue({ clock })
    await queue.schedule(inTwoHours())
    const target = new Date(clock.now().getTime() + 60_000)

    expect(
      (await queue.reschedule({ idempotencyKey: 'reservation:r-1:hold-expiry', runAt: target }))?.nextRunAt,
    ).toEqual(target)
    expect(await queue.reschedule({ idempotencyKey: 'nope', runAt: target })).toBeUndefined()
  })

  it('retry manual reabre job failed e grava quem pediu; recusa o que não falhou', async () => {
    const queue = createInMemoryJobQueue({
      clock,
      handlers: {
        [KIND]: async () => {
          throw new PermanentJobError('x')
        },
      },
    })
    const job = await queue.schedule(inTwoHours())
    await expect(queue.retry({ jobId: job.id, actor: 'user-1' })).rejects.toBeInstanceOf(JobNotRetryableError)
    await expect(queue.retry({ jobId: 'missing', actor: 'user-1' })).rejects.toBeInstanceOf(JobNotFoundError)

    clock.advanceMilliseconds(2 * 3_600_000)
    await queue.runDue()
    const retried = await queue.retry({ jobId: job.id, actor: 'user-1' })

    expect(retried).toMatchObject({ status: 'pending', attempts: 0, retriedBy: 'user-1', retriedAt: clock.now() })
  })

  it('listFailed pagina por cursor e filtra por ownerRef', async () => {
    const queue = createInMemoryJobQueue({ clock })
    for (const [index, owner] of ['t1', 't1', 't2'].entries()) {
      await queue.schedule(inTwoHours({ idempotencyKey: `k${index}`, ownerRef: owner, kind: 'x' }))
    }
    clock.advanceMilliseconds(2 * 3_600_000)
    await queue.runDue()

    const page = await queue.listFailed({ limit: 2 })
    expect(page.items).toHaveLength(2)
    expect((await queue.listFailed({ limit: 2, cursor: page.nextCursor })).items).toHaveLength(1)
    expect((await queue.listFailed({ limit: 10, ownerRef: 't2' })).items).toHaveLength(1)
  })
})
