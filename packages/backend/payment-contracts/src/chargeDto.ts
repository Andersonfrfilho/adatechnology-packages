/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Forma JSON que as rotas de cobrança entregam (datas como texto ISO). Fica de fora tudo o que é interno:
 * `tenantKey`, chaves de idempotência e ids do provedor (`providerChargeId`, `providerPaymentId`, `providerRefundId`).
 */

import { CHARGE_KIND, CHARGE_STATUS } from './charges'
import type { ChargeStatus } from './charges'
import type { PaymentMethod } from './payment.types'

/** Como a cobrança foi feita: os tipos do provedor mais o registro de balcão. */
export const CHARGE_RECORD_KIND = {
  ...CHARGE_KIND,
  DESK: 'desk',
} as const
export type ChargeRecordKind = (typeof CHARGE_RECORD_KIND)[keyof typeof CHARGE_RECORD_KIND]
export const CHARGE_RECORD_KIND_VALUES = Object.values(CHARGE_RECORD_KIND) as [ChargeRecordKind, ...ChargeRecordKind[]]

export const CHARGE_RECORD_STATUS = CHARGE_STATUS
export type ChargeRecordStatus = ChargeStatus

/** Formas de receber no balcão: só registro, sem provedor. */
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

export type RefundDto = {
  readonly id: string
  readonly chargeId: string
  readonly amountCents: number
  readonly reason: string
  readonly status: RefundRecordStatus
  readonly proposedBy: string
  readonly approvedBy: string | null
  readonly lastError: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export type ChargeDto = {
  readonly id: string
  /** Opaca: o host põe `reservation:<id>`; o módulo nunca interpreta. */
  readonly reference: string
  readonly purpose: string
  readonly kind: ChargeRecordKind
  readonly manualMethod: ManualChargeMethod | null
  readonly amountCents: number
  readonly currency: string
  readonly refundedCents: number
  readonly status: ChargeRecordStatus
  readonly statusReason: string | null
  readonly provider: string
  /** Cartão de crédito ou débito, Pix, boleto... Distingue crédito de débito no link de pagamento. */
  readonly paymentMethod: PaymentMethod | null
  readonly dueAt: string | null
  readonly payer: { readonly name: string | null; readonly email: string | null }
  readonly pix: {
    readonly copyPaste: string
    readonly qrCodeBase64: string | null
    readonly ticketUrl: string | null
  } | null
  readonly paymentUrl: string | null
  readonly boleto: {
    readonly url: string | null
    readonly identificationField: string | null
    readonly barCode: string | null
  } | null
  readonly recordedBy: string | null
  readonly receiptObjectKey: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

export type ChargeWithRefundsDto = ChargeDto & { readonly refunds: readonly RefundDto[] }
