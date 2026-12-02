/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export { JobStatus, JOB_STATUS_VALUES } from './jobQueue.types'
export type {
  JobReference,
  JobPayload,
  ScheduleJobParams,
  JobRecord,
  JobQueueCallOptions,
  CancelJobsByReferenceParams,
  RescheduleJobParams,
  ListFailedJobsParams,
  ListFailedJobsResult,
  RetryJobParams,
} from './jobQueue.types'
export type { JobQueuePort, JobHandler, JobQueueHooks, ClockPort, LoggerPort, LogMeta } from './ports'
export {
  JOB_QUEUE_ERROR_CODE,
  JobQueueError,
  PermanentJobError,
  InvalidJobParamsError,
  JobNotFoundError,
  JobNotRetryableError,
  isPermanentJobError,
} from './errors'
export type { JobQueueErrorCode } from './errors'
export { validateScheduleParams } from './validateScheduleParams'
