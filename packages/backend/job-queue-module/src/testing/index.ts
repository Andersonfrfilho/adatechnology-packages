/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Para o host testar o próprio wiring sem Postgres. Segue as mesmas regras da implementação
 * Postgres (idempotência por chave, só `pending` cancela/reagenda, backoff, `PermanentJobError`,
 * `maxAttempts`, `onExhausted`), exceto a transação do host: `options.transaction` é ignorada, então
 * "rollback não deixa job" só se prova contra Postgres. Exportado em
 * `@adatechnology/job-queue-module/testing`.
 */

import { randomUUID } from 'node:crypto'

import {
  InvalidJobParamsError,
  JobNotFoundError,
  JobNotRetryableError,
  JobStatus,
  PermanentJobError,
  validatePageLimit,
  validateScheduleParams,
} from '@adatechnology/job-queue-contracts'
import type { ClockPort, JobHandler, JobQueueHooks, JobQueuePort, JobRecord } from '@adatechnology/job-queue-contracts'

import {
  DEFAULT_MAX_ATTEMPTS,
  decideAfterFailure,
  describeError,
  toError,
  type BackoffOptions,
} from '../shared/retryPolicy'

export type FakeClock = ClockPort & {
  advanceMilliseconds(milliseconds: number): void
  set(date: Date): void
}

export function createFakeClock(start: Date = new Date('2026-01-01T00:00:00.000Z')): FakeClock {
  let current = start.getTime()
  return {
    now: () => new Date(current),
    advanceMilliseconds(milliseconds: number): void {
      current += milliseconds
    },
    set(date: Date): void {
      current = date.getTime()
    },
  }
}

export type InMemoryJobQueueParams = {
  readonly clock?: ClockPort
  readonly handlers?: Readonly<Record<string, JobHandler>>
  readonly hooks?: JobQueueHooks
  readonly backoff?: BackoffOptions
}

export type InMemoryJobQueue = JobQueuePort & {
  /** Executa os jobs vencidos segundo o relógio (um por vez, em ordem); devolve quantos rodaram. */
  runDue(): Promise<number>
  /** Todos os jobs, para asserção. */
  all(): readonly JobRecord[]
}

type MutableJob = { -readonly [Key in keyof JobRecord]: JobRecord[Key] }

export function createInMemoryJobQueue(params: InMemoryJobQueueParams = {}): InMemoryJobQueue {
  const clock = params.clock ?? { now: () => new Date() }
  const jobs: MutableJob[] = []
  const snapshot = (job: MutableJob): JobRecord => ({ ...job, reference: { ...job.reference } })
  const byKey = (key: string): MutableJob | undefined => jobs.find((job) => job.idempotencyKey === key)

  async function finishFailure(job: MutableJob, error: Error): Promise<void> {
    const now = clock.now()
    const decision = decideAfterFailure({
      error,
      attempts: job.attempts,
      maxAttempts: job.maxAttempts,
      now,
      backoff: params.backoff,
    })
    job.lastError = describeError(error)
    job.updatedAt = now
    if (decision.outcome === 'retry') {
      job.status = JobStatus.PENDING
      job.nextRunAt = decision.nextRunAt
      await params.hooks?.onRetried?.(snapshot(job), error)
      return
    }
    job.status = JobStatus.FAILED
    job.finishedAt = now
    await params.hooks?.onExhausted?.(snapshot(job), error)
  }

  async function runJob(job: MutableJob): Promise<void> {
    const now = clock.now()
    job.status = JobStatus.RUNNING
    job.attempts += 1
    job.updatedAt = now
    const handler = params.handlers && Object.hasOwn(params.handlers, job.kind) ? params.handlers[job.kind] : undefined
    if (!handler) {
      await finishFailure(job, new PermanentJobError(`Nenhum handler registrado para o tipo "${job.kind}"`))
      return
    }
    try {
      await handler({ job: snapshot(job), signal: new AbortController().signal })
    } catch (error) {
      await finishFailure(job, toError(error))
      return
    }
    job.status = JobStatus.DONE
    job.finishedAt = clock.now()
    job.updatedAt = job.finishedAt
  }

  return {
    async schedule(scheduleParams) {
      validateScheduleParams(scheduleParams)
      const existing = byKey(scheduleParams.idempotencyKey)
      if (existing) return snapshot(existing)
      const now = clock.now()
      const job: MutableJob = {
        id: randomUUID(),
        kind: scheduleParams.kind,
        status: JobStatus.PENDING,
        runAt: scheduleParams.runAt,
        reference: { ...scheduleParams.reference },
        ownerRef: scheduleParams.ownerRef,
        payload: { ...scheduleParams.payload },
        idempotencyKey: scheduleParams.idempotencyKey,
        attempts: 0,
        maxAttempts: scheduleParams.maxAttempts ?? DEFAULT_MAX_ATTEMPTS,
        lastError: undefined,
        nextRunAt: scheduleParams.runAt,
        createdAt: now,
        updatedAt: now,
        finishedAt: undefined,
        retriedBy: undefined,
        retriedAt: undefined,
      }
      jobs.push(job)
      return snapshot(job)
    },

    async cancelByReference({ reference, kinds }) {
      const now = clock.now()
      const targets = jobs.filter(
        (job) =>
          job.status === JobStatus.PENDING &&
          job.reference.type === reference.type &&
          job.reference.id === reference.id &&
          (kinds === undefined || kinds.includes(job.kind)),
      )
      for (const job of targets) {
        job.status = JobStatus.CANCELLED
        job.finishedAt = now
        job.updatedAt = now
      }
      return targets.length
    },

    async reschedule({ idempotencyKey, runAt }) {
      if (!(runAt instanceof Date) || Number.isNaN(runAt.getTime())) {
        throw new InvalidJobParamsError('runAt deve ser uma Date válida')
      }
      const job = byKey(idempotencyKey)
      if (!job || job.status !== JobStatus.PENDING) return undefined
      job.runAt = runAt
      job.nextRunAt = runAt
      job.updatedAt = clock.now()
      return snapshot(job)
    },

    async listByReference(reference) {
      return jobs
        .filter((job) => job.reference.type === reference.type && job.reference.id === reference.id)
        .map(snapshot)
    },

    async listFailed({ ownerRef, limit, cursor }) {
      const failed = jobs
        .filter((job) => job.status === JobStatus.FAILED && (ownerRef === undefined || job.ownerRef === ownerRef))
        .sort((a, b) => (b.finishedAt?.getTime() ?? 0) - (a.finishedAt?.getTime() ?? 0) || b.id.localeCompare(a.id))
      const start = cursor === undefined ? 0 : failed.findIndex((job) => job.id === cursor) + 1
      validatePageLimit(limit)
      const page = failed.slice(start, start + limit)
      const last = page[page.length - 1]
      const hasMore = start + page.length < failed.length
      return { items: page.map(snapshot), nextCursor: hasMore && last ? last.id : undefined }
    },

    async retry({ jobId, actor }) {
      if (actor.trim().length === 0) throw new InvalidJobParamsError('actor deve ser um texto não vazio')
      const job = jobs.find((candidate) => candidate.id === jobId)
      if (!job) throw new JobNotFoundError(jobId)
      if (job.status !== JobStatus.FAILED) throw new JobNotRetryableError({ jobId, status: job.status })
      const now = clock.now()
      job.status = JobStatus.PENDING
      job.attempts = 0
      job.nextRunAt = now
      job.finishedAt = undefined
      job.retriedBy = actor
      job.retriedAt = now
      job.updatedAt = now
      return snapshot(job)
    },

    async runDue() {
      const now = clock.now()
      const due = jobs
        .filter((job) => job.status === JobStatus.PENDING && job.nextRunAt <= now)
        .sort((a, b) => a.nextRunAt.getTime() - b.nextRunAt.getTime())
      for (const job of due) await runJob(job)
      return due.length
    },

    all: () => jobs.map(snapshot),
  }
}
