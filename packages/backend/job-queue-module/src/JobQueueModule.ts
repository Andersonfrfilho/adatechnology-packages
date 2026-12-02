/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ClockPort, JobHandler, JobQueueHooks, JobQueuePort, LoggerPort } from '@adatechnology/job-queue-contracts'

import type { JobQueueDatabase } from './database.types'
import { createPostgresJobQueue } from './postgres/PostgresJobQueue'
import { createJobWorker, type JobWorker, type JobWorkerOptions } from './postgres/JobWorker'

export type CreateJobQueueModuleParams = {
  readonly db: JobQueueDatabase
  /** Um handler por `kind`. Tipo sem handler vira `failed` com motivo claro. */
  readonly handlers: Readonly<Record<string, JobHandler>>
  readonly hooks?: JobQueueHooks
  readonly logger?: LoggerPort
  readonly clock?: ClockPort
  readonly worker?: JobWorkerOptions
}

export type JobQueueModule = {
  readonly queue: JobQueuePort
  readonly worker: JobWorker
}

const SYSTEM_CLOCK: ClockPort = { now: () => new Date() }

export function createJobQueueModule(params: CreateJobQueueModuleParams): JobQueueModule {
  const clock = params.clock ?? SYSTEM_CLOCK
  const worker = createJobWorker({
    db: params.db,
    handlers: params.handlers,
    clock,
    hooks: params.hooks,
    logger: params.logger,
    options: params.worker,
  })
  const queue = createPostgresJobQueue({ db: params.db, clock, onDueJobScheduled: worker.wake })
  return { queue, worker }
}
