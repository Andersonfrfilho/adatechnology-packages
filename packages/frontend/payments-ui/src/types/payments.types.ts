/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Os tipos de cobrança e estorno vêm dos DTOs do `payment-module` (`@adatechnology/payment-contracts`):
 * o que o módulo entrega é a única fonte da forma. Aqui ficam só os valores usados em runtime (a
 * `satisfies` garante que batem com os do contrato) e os tipos que são só da tela.
 */

import type {
  ChargeDto,
  ChargeRecordKind,
  ChargeRecordStatus,
  ChargeWithRefundsDto,
  ManualChargeMethod as ContractManualChargeMethod,
  RefundDto,
  RefundRecordStatus,
} from '@adatechnology/payment-contracts'

export type Charge = ChargeDto
export type Refund = RefundDto
export type ChargeStatus = ChargeRecordStatus
export type ChargeKind = ChargeRecordKind
export type ManualChargeMethod = ContractManualChargeMethod
export type RefundStatus = RefundRecordStatus

export type PixPayment = NonNullable<Charge['pix']>
export type BoletoPayment = NonNullable<Charge['boleto']>

/** Id que o módulo grava nas cobranças registradas à mão (balcão). */
export const MANUAL_PROVIDER_ID = 'manual'

export const CHARGE_STATUS = {
  PENDING: 'pending',
  AUTHORIZED: 'authorized',
  FAILED: 'failed',
  APPROVED: 'approved',
  REFUNDED: 'refunded',
  CHARGEBACK: 'chargeback',
} as const satisfies Record<string, ChargeStatus>
export const CHARGE_STATUS_VALUES = Object.values(CHARGE_STATUS) as ChargeStatus[]

export const CHARGE_KIND = {
  PIX: 'pix',
  PAYMENT_LINK: 'payment_link',
  BOLETO: 'boleto',
  DESK: 'desk',
} as const satisfies Record<string, ChargeKind>
export const CHARGE_KIND_VALUES = Object.values(CHARGE_KIND) as ChargeKind[]

export const MANUAL_CHARGE_METHOD = {
  DEBIT: 'debit',
  CASH: 'cash',
  TRANSFER: 'transfer',
} as const satisfies Record<string, ManualChargeMethod>
export const MANUAL_CHARGE_METHOD_VALUES = Object.values(MANUAL_CHARGE_METHOD) as ManualChargeMethod[]

export const REFUND_STATUS = {
  PROPOSED: 'proposed',
  APPROVED: 'approved',
  SENT: 'sent',
  FAILED: 'failed',
  OUTCOME_UNKNOWN: 'outcome_unknown',
} as const satisfies Record<string, RefundStatus>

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

/** Uma passagem de estado. O módulo guarda só o estado atual; o host pode mandar o histórico. */
export type ChargeTimelineEntry = {
  readonly status: ChargeStatus
  readonly at: string
  readonly reason?: string | null
}

export type ChargeDetailData = ChargeWithRefundsDto & {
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
  /** Texto do servidor: fica para o log do host, a tela mostra o motivo montado de `lastErrorCode`. */
  readonly lastError: string | null
  /** Motivo estruturado ("AMOUNT_MISMATCH", "CHARGE_NOT_FOUND"); outro valor vira o motivo genérico. */
  readonly lastErrorCode?: string | null
  readonly expectedAmountCents?: number | null
  readonly receivedAmountCents?: number | null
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
