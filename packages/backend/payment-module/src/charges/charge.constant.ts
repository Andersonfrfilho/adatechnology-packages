/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export const CHARGE_KIND_DESK = 'desk'
export const CHARGE_PROVIDER_MANUAL = 'manual'

/** Formas de receber no balcão: só registro, sem provedor. Pix, cartão e boleto à mão não existem. */
export const MANUAL_CHARGE_METHOD = {
  DEBIT: 'debit',
  CASH: 'cash',
  TRANSFER: 'transfer',
} as const
export type ManualChargeMethod = (typeof MANUAL_CHARGE_METHOD)[keyof typeof MANUAL_CHARGE_METHOD]
export const MANUAL_CHARGE_METHOD_VALUES = Object.values(MANUAL_CHARGE_METHOD) as ManualChargeMethod[]

export const REFUND_RECORD_STATUS = {
  PROPOSED: 'proposed',
  APPROVED: 'approved',
  SENT: 'sent',
  FAILED: 'failed',
  /** O provedor pode ter devolvido. Nunca reenvia sozinho: a equipe reconcilia. */
  OUTCOME_UNKNOWN: 'outcome_unknown',
} as const
export type RefundRecordStatus = (typeof REFUND_RECORD_STATUS)[keyof typeof REFUND_RECORD_STATUS]

/** Estados que ainda ocupam valor do pagamento: contam contra o teto do estorno. */
export const REFUND_STATUS_HOLDING_AMOUNT: readonly RefundRecordStatus[] = [
  REFUND_RECORD_STATUS.PROPOSED,
  REFUND_RECORD_STATUS.APPROVED,
  REFUND_RECORD_STATUS.SENT,
  REFUND_RECORD_STATUS.OUTCOME_UNKNOWN,
]

export const WEBHOOK_EVENT_STATUS = {
  RECEIVED: 'received',
  APPLIED: 'applied',
  IGNORED: 'ignored',
  /** Nenhuma cobrança casa com o evento (ainda): o reprocesso tenta de novo. */
  UNMATCHED: 'unmatched',
  FAILED: 'failed',
} as const
export type WebhookEventStatus = (typeof WEBHOOK_EVENT_STATUS)[keyof typeof WEBHOOK_EVENT_STATUS]

export const CHARGE_JOB_KIND = {
  PROCESS_WEBHOOK_EVENT: 'payment.process-webhook-event',
} as const

export const CHARGE_JOB_REFERENCE_TYPE = 'payment-webhook-event'
export const DEFAULT_TENANT_KEY = 'default'
export const DEFAULT_WEBHOOK_RECOVERY_AGE_MS = 5 * 60 * 1000
export const MAX_ERROR_LENGTH = 500
/** Aviso `applied` com gancho pendente: dentro deste prazo alguém está chamando o gancho; depois, retoma. */
export const HOOK_LEASE_MS = 60 * 1000
