/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

// varchar + CHECK no banco, nunca ENUM nativo (`code-standart.md` §8): os valores são estes.
export const JobStatus = {
  PENDING: 'pending',
  RUNNING: 'running',
  DONE: 'done',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
} as const
export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus]

export const JOB_STATUS_VALUES: readonly JobStatus[] = Object.values(JobStatus)

/** A que o timer se refere no domínio do host (ex.: `{ type: 'reservation', id }`). */
export type JobReference = {
  readonly type: string
  readonly id: string
}

/**
 * Só identificadores e flags — **nunca dado pessoal** (nome, telefone, e-mail, CPF, corpo de
 * mensagem). O handler lê o dado atual no momento da execução, a partir da referência.
 */
export type JobPayload = Readonly<Record<string, string | number | boolean>>

export type ScheduleJobParams = {
  /** Tipo do timer; é a chave do handler registrado no módulo (`reservation.hold-expiry`). */
  readonly kind: string
  readonly runAt: Date
  readonly reference: JobReference
  /** Dono do timer (empresa/tenant), para filtrar a tela de falhas. */
  readonly ownerRef?: string
  readonly payload?: JobPayload
  /**
   * Obrigatória. Mesma chave = mesmo job: nunca uma segunda linha. Se o job existente já foi
   * cancelado ou concluído ele é devolvido como está — não é reativado. Para armar de novo depois
   * de cancelar, use outra chave (ex.: com uma versão da reserva).
   */
  readonly idempotencyKey: string
  /** Tentativas totais (a primeira conta). Padrão do módulo: 5. */
  readonly maxAttempts?: number
}

export type JobRecord = {
  readonly id: string
  readonly kind: string
  readonly status: JobStatus
  readonly runAt: Date
  readonly reference: JobReference
  readonly ownerRef: string | undefined
  readonly payload: JobPayload
  readonly idempotencyKey: string
  /** Execuções já iniciadas (inclui a que está em andamento). */
  readonly attempts: number
  readonly maxAttempts: number
  /** Motivo da última falha, em texto — sem dado pessoal. */
  readonly lastError: string | undefined
  /** Quando o job volta a ser elegível (muda no backoff e no `reschedule`). */
  readonly nextRunAt: Date
  readonly createdAt: Date
  readonly updatedAt: Date
  readonly finishedAt: Date | undefined
  /** Quem pediu o último reprocesso manual e quando. */
  readonly retriedBy: string | undefined
  readonly retriedAt: Date | undefined
}

export type JobQueueCallOptions = {
  /**
   * Transação do host (o objeto `tx` do Drizzle). Com ela, o job nasce, é cancelado ou
   * reagendado atomicamente com a mudança de domínio: rollback do host não deixa job.
   * Tipada como `unknown` para o contrato não depender de ORM; o módulo valida.
   */
  readonly transaction?: unknown
}

export type CancelJobsByReferenceParams = {
  readonly reference: JobReference
  /** Só estes tipos; omitido, cancela todos os pendentes da referência. */
  readonly kinds?: readonly string[]
}

export type RescheduleJobParams = {
  readonly idempotencyKey: string
  readonly runAt: Date
}

export type ListFailedJobsParams = {
  readonly ownerRef?: string
  readonly limit: number
  /** `nextCursor` da página anterior. */
  readonly cursor?: string
}

export type ListFailedJobsResult = {
  readonly items: readonly JobRecord[]
  readonly nextCursor: string | undefined
}

export type RetryJobParams = {
  readonly jobId: string
  /** Quem pediu (id do usuário da equipe); fica gravado no job. */
  readonly actor: string
}
