/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type {
  ChargeCapablePaymentProvider,
  ChargeStatus,
  ClockPort,
  LoggerPort,
  PaymentMethod,
} from '@adatechnology/payment-contracts'
import type { JobHandler, JobQueuePort } from '@adatechnology/job-queue-contracts'

import type { ChargeRecordKind, ManualChargeMethod, RefundRecordStatus, WebhookEventStatus } from './charge.constant'

export type StoredCharge = {
  readonly id: string
  readonly tenantKey: string
  /** Opaca: o host põe `reservation:<id>`; o módulo nunca interpreta. */
  readonly reference: string
  readonly purpose: string
  readonly kind: ChargeRecordKind
  readonly manualMethod: ManualChargeMethod | null
  readonly amountCents: number
  readonly currency: string
  readonly refundedCents: number
  readonly status: ChargeStatus
  readonly statusReason: string | null
  readonly provider: string
  readonly providerChargeId: string | null
  readonly providerPaymentId: string | null
  readonly paymentMethod: PaymentMethod | null
  readonly dueAt: Date | null
  readonly idempotencyKey: string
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
  readonly createdAt: Date
  readonly updatedAt: Date
}

export type NewCharge = Omit<StoredCharge, 'id' | 'refundedCents' | 'createdAt' | 'updatedAt'>

export type StoredRefund = {
  readonly id: string
  readonly chargeId: string
  readonly tenantKey: string
  readonly amountCents: number
  readonly reason: string
  readonly status: RefundRecordStatus
  readonly proposedBy: string
  readonly approvedBy: string | null
  readonly providerRefundId: string | null
  /** Texto livre, pode trazer a mensagem crua do provedor: só para log e operação, nunca sai por rota. */
  readonly lastError: string | null
  readonly lastErrorCode: string | null
  readonly idempotencyKey: string
  readonly createdAt: Date
  readonly updatedAt: Date
}

export type NewRefund = Pick<
  StoredRefund,
  'chargeId' | 'tenantKey' | 'amountCents' | 'reason' | 'proposedBy' | 'idempotencyKey'
>

export type StoredWebhookEvent = {
  readonly id: string
  readonly tenantKey: string
  readonly provider: string
  readonly eventId: string
  readonly payloadHash: string
  readonly type: string
  readonly providerEventType: string
  readonly occurredAt: Date
  readonly providerObjectId: string | null
  readonly transactionId: string | null
  readonly reference: string | null
  readonly paymentMethod: PaymentMethod | null
  readonly amountCents: number | null
  readonly currency: string | null
  readonly status: WebhookEventStatus
  readonly chargeId: string | null
  readonly attempts: number
  readonly lastError: string | null
  readonly receivedAt: Date
  readonly processedAt: Date | null
  readonly hookedAt: Date | null
}

export type NewWebhookEvent = Pick<
  StoredWebhookEvent,
  | 'tenantKey'
  | 'provider'
  | 'eventId'
  | 'payloadHash'
  | 'type'
  | 'providerEventType'
  | 'occurredAt'
  | 'providerObjectId'
  | 'transactionId'
  | 'reference'
  | 'paymentMethod'
  | 'amountCents'
  | 'currency'
>

/** Ganchos do host. Rodam depois do commit; o host os torna idempotentes pelo `eventId`. */
export type ChargeHookParams = {
  readonly charge: StoredCharge
  /** Id do aviso do provedor (ou `local:<operação>:<id>` quando a mudança nasceu de uma chamada daqui). */
  readonly eventId: string
  readonly previousStatus: ChargeStatus | undefined
}

export type ChargeHooks = {
  onChargeApproved?(params: ChargeHookParams): Promise<void> | void
  onChargeFailed?(params: ChargeHookParams): Promise<void> | void
  onChargeRefunded?(params: ChargeHookParams): Promise<void> | void
  onChargeAuthorized?(params: ChargeHookParams): Promise<void> | void
}

export type ResolveChargeProvider = (params: {
  readonly tenantKey: string
  readonly provider: string
}) => Promise<ChargeCapablePaymentProvider | undefined> | ChargeCapablePaymentProvider | undefined

export type ChargeJobHandlers = Readonly<Record<string, JobHandler>>

export type ChargeQueue = Pick<JobQueuePort, 'schedule'>

export type ChargeDeps = {
  readonly store: import('./ChargeStore').ChargeStore
  readonly resolveProvider: ResolveChargeProvider
  readonly queue: ChargeQueue | undefined
  readonly hooks: ChargeHooks | undefined
  readonly logger: LoggerPort | undefined
  readonly clock: ClockPort | undefined
  readonly defaultTenantKey: string
  readonly now: () => Date
}
