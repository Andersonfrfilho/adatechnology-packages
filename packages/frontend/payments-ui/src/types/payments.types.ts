/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Forma JSON das cobranças que o `payment-module` entrega (datas como texto ISO). `reference` e
 * `purpose` são textos opacos do host: o pacote nunca os interpreta, só mostra com o rótulo que o
 * host der.
 */

export const CHARGE_STATUS = {
  PENDING: 'pending',
  AUTHORIZED: 'authorized',
  FAILED: 'failed',
  APPROVED: 'approved',
  REFUNDED: 'refunded',
  CHARGEBACK: 'chargeback',
} as const
export type ChargeStatus = (typeof CHARGE_STATUS)[keyof typeof CHARGE_STATUS]
export const CHARGE_STATUS_VALUES = Object.values(CHARGE_STATUS) as ChargeStatus[]

export const CHARGE_KIND = {
  PIX: 'pix',
  PAYMENT_LINK: 'payment_link',
  BOLETO: 'boleto',
  DESK: 'desk',
} as const
export type ChargeKind = (typeof CHARGE_KIND)[keyof typeof CHARGE_KIND]
export const CHARGE_KIND_VALUES = Object.values(CHARGE_KIND) as ChargeKind[]

export const MANUAL_CHARGE_METHOD = {
  DEBIT: 'debit',
  CASH: 'cash',
  TRANSFER: 'transfer',
} as const
export type ManualChargeMethod = (typeof MANUAL_CHARGE_METHOD)[keyof typeof MANUAL_CHARGE_METHOD]
export const MANUAL_CHARGE_METHOD_VALUES = Object.values(MANUAL_CHARGE_METHOD) as ManualChargeMethod[]

export const REFUND_STATUS = {
  PROPOSED: 'proposed',
  APPROVED: 'approved',
  SENT: 'sent',
  FAILED: 'failed',
  OUTCOME_UNKNOWN: 'outcome_unknown',
} as const
export type RefundStatus = (typeof REFUND_STATUS)[keyof typeof REFUND_STATUS]

/** Estados que ainda ocupam valor do pagamento: contam contra o teto do estorno. */
export const REFUND_STATUS_HOLDING_AMOUNT: readonly RefundStatus[] = [
  REFUND_STATUS.PROPOSED,
  REFUND_STATUS.APPROVED,
  REFUND_STATUS.SENT,
  REFUND_STATUS.OUTCOME_UNKNOWN,
]

export const WEBHOOK_EVENT_STATUS = {
  RECEIVED: 'received',
  APPLIED: 'applied',
  IGNORED: 'ignored',
  UNMATCHED: 'unmatched',
  FAILED: 'failed',
} as const
export type WebhookEventStatus = (typeof WEBHOOK_EVENT_STATUS)[keyof typeof WEBHOOK_EVENT_STATUS]

/** Os dois estados que pedem a atenção da equipe. */
export const WEBHOOK_ATTENTION_STATUSES: readonly WebhookEventStatus[] = [
  WEBHOOK_EVENT_STATUS.FAILED,
  WEBHOOK_EVENT_STATUS.UNMATCHED,
]

export type PixPayment = {
  readonly copyPaste: string
  /** PNG em base64, sem o prefixo `data:`. */
  readonly qrCodeBase64: string | null
  readonly ticketUrl: string | null
}

export type BoletoPayment = {
  readonly url: string | null
  readonly identificationField: string | null
  readonly barCode: string | null
}

export type Charge = {
  readonly id: string
  readonly reference: string
  readonly purpose: string
  readonly kind: ChargeKind
  readonly manualMethod: ManualChargeMethod | null
  readonly amountCents: number
  readonly currency: string
  readonly refundedCents: number
  readonly status: ChargeStatus
  readonly statusReason: string | null
  readonly provider: string
  readonly dueAt: string | null
  readonly payer: { readonly name: string | null; readonly email: string | null }
  readonly pix: PixPayment | null
  readonly paymentUrl: string | null
  readonly boleto: BoletoPayment | null
  readonly recordedBy: string | null
  readonly receiptObjectKey: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export type Refund = {
  readonly id: string
  readonly chargeId: string
  readonly amountCents: number
  readonly reason: string
  readonly status: RefundStatus
  readonly proposedBy: string
  readonly approvedBy: string | null
  readonly lastError: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

/** Uma passagem de estado. O módulo guarda só o estado atual; o host pode mandar o histórico. */
export type ChargeTimelineEntry = {
  readonly status: ChargeStatus
  readonly at: string
  readonly reason?: string | null
}

export type ChargeDetailData = Charge & {
  readonly refunds: readonly Refund[]
  readonly timeline?: readonly ChargeTimelineEntry[]
}

export type WebhookEvent = {
  readonly id: string
  readonly provider: string
  readonly eventId: string
  readonly type: string
  readonly providerEventType: string
  readonly reference: string | null
  readonly amountCents: number | null
  readonly currency: string | null
  readonly status: WebhookEventStatus
  readonly attempts: number
  readonly lastError: string | null
  readonly occurredAt: string
  readonly receivedAt: string
}

export type Paginated<TItem> = {
  readonly data: readonly TItem[]
  readonly pagination: {
    readonly total: number
    readonly page: number
    readonly pageSize: number
    readonly totalPages: number
  }
}

export type SortOrder = 'asc' | 'desc'
export const CHARGE_SORT_KEYS = ['createdAt', 'amountCents', 'dueAt', 'status'] as const
export type ChargeSortKey = (typeof CHARGE_SORT_KEYS)[number]
export type ExportFormat = 'csv' | 'xlsx'
export type ExportScope = 'page' | 'filtered'
