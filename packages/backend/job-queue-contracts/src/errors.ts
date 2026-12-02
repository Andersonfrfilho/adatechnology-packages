/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export const JOB_QUEUE_ERROR_CODE = {
  PERMANENT_JOB: 'JOB_QUEUE_PERMANENT_JOB',
  INVALID_PARAMS: 'JOB_QUEUE_INVALID_PARAMS',
  JOB_NOT_FOUND: 'JOB_QUEUE_JOB_NOT_FOUND',
  JOB_NOT_RETRYABLE: 'JOB_QUEUE_JOB_NOT_RETRYABLE',
} as const
export type JobQueueErrorCode = (typeof JOB_QUEUE_ERROR_CODE)[keyof typeof JOB_QUEUE_ERROR_CODE]

export class JobQueueError extends Error {
  readonly code: JobQueueErrorCode

  constructor(params: { readonly code: JobQueueErrorCode; readonly message: string; readonly cause?: unknown }) {
    super(params.message, params.cause === undefined ? undefined : { cause: params.cause })
    this.name = new.target.name
    this.code = params.code
  }
}

/**
 * O handler lança isto quando repetir não adianta (a reserva não existe mais, o destino é
 * inválido). O job vai direto para `failed`, sem backoff. Qualquer outro erro é tratado como
 * temporário e repetido com backoff até `maxAttempts`.
 */
export class PermanentJobError extends JobQueueError {
  /** Marca para `isPermanentJobError` funcionar entre cópias do pacote (ESM + CJS). */
  readonly isPermanentJobError = true

  constructor(message: string, options?: { readonly cause?: unknown }) {
    super({ code: JOB_QUEUE_ERROR_CODE.PERMANENT_JOB, message, cause: options?.cause })
  }
}

export function isPermanentJobError(error: unknown): error is PermanentJobError {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { isPermanentJobError?: unknown }).isPermanentJobError === true
  )
}

export class InvalidJobParamsError extends JobQueueError {
  constructor(message: string) {
    super({ code: JOB_QUEUE_ERROR_CODE.INVALID_PARAMS, message })
  }
}

export class JobNotFoundError extends JobQueueError {
  constructor(jobId: string) {
    super({ code: JOB_QUEUE_ERROR_CODE.JOB_NOT_FOUND, message: `Job ${jobId} não encontrado` })
  }
}

export class JobNotRetryableError extends JobQueueError {
  constructor(params: { readonly jobId: string; readonly status: string }) {
    super({
      code: JOB_QUEUE_ERROR_CODE.JOB_NOT_RETRYABLE,
      message: `Job ${params.jobId} está "${params.status}"; só job "failed" pode ser reprocessado`,
    })
  }
}
