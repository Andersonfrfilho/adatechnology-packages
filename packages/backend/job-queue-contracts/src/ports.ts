/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type {
  CancelJobsByReferenceParams,
  JobQueueCallOptions,
  JobRecord,
  JobReference,
  ListFailedJobsParams,
  ListFailedJobsResult,
  RescheduleJobParams,
  RetryJobParams,
  ScheduleJobParams,
} from './jobQueue.types'

/**
 * Timers duráveis por referência. Regras de fluxo crítico: persistente, idempotente por
 * `idempotencyKey`, retry com backoff, status visível (`listFailed`) e reprocesso manual auditado
 * (`retry`).
 */
export interface JobQueuePort {
  /** Idempotente: a mesma `idempotencyKey` devolve o job existente, nunca cria uma segunda linha. */
  schedule(params: ScheduleJobParams, options?: JobQueueCallOptions): Promise<JobRecord>

  /** Cancela só jobs `pending` da referência; devolve quantos. Job em execução não é interrompido. */
  cancelByReference(params: CancelJobsByReferenceParams, options?: JobQueueCallOptions): Promise<number>

  /** Muda o horário de um job `pending`; `undefined` se não existe ou já não está pendente. */
  reschedule(params: RescheduleJobParams, options?: JobQueueCallOptions): Promise<JobRecord | undefined>

  listByReference(reference: JobReference): Promise<readonly JobRecord[]>

  /** Falhas para a tela de status, da mais recente para a mais antiga. */
  listFailed(params: ListFailedJobsParams): Promise<ListFailedJobsResult>

  /** Reprocesso manual de job `failed`: volta a `pending` agora e grava quem pediu e quando. */
  retry(params: RetryJobParams): Promise<JobRecord>
}

export type JobExecution = {
  readonly job: JobRecord
  /** Abortado quando o handler estoura `handlerTimeoutMs`; handlers longos devem respeitá-lo. */
  readonly signal: AbortSignal
}

/**
 * Executa o timer. A entrega é **pelo menos uma vez**: o handler deve ser idempotente e reler o
 * estado do domínio ao rodar (o job pode ter ficado obsoleto ou rodar de novo após lease vencido ou
 * timeout). Lançar `PermanentJobError` = não repetir; qualquer outro erro = repetir.
 */
export type JobHandler = (execution: JobExecution) => Promise<void>

/** Hooks rodam DEPOIS de o estado ser gravado, no máximo uma vez: se o processo morrer entre o commit e o hook, ele se perde. Alerta confiável = reconciliar por `listFailed`. */
export interface JobQueueHooks {
  /** Job foi para `failed` (tentativas esgotadas, erro permanente ou tipo sem handler): hora de alertar a equipe. */
  onExhausted?(job: JobRecord, error: Error): void | Promise<void>
  /** Uma tentativa falhou e outra foi agendada (`job.nextRunAt`). */
  onRetried?(job: JobRecord, error: Error): void | Promise<void>
}

export interface ClockPort {
  now(): Date
}

export type LogMeta = Readonly<Record<string, unknown>>

/** Só ids e `kind` entram no meta: nunca payload, nem mensagem de erro do domínio. */
export interface LoggerPort {
  debug(message: string, meta?: LogMeta): void
  info(message: string, meta?: LogMeta): void
  warn(message: string, meta?: LogMeta): void
  error(message: string, meta?: LogMeta): void
}
