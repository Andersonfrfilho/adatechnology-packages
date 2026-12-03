/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { PaymentsMessages } from '../locales'
import type {
  ChargeKind,
  ChargeStatus,
  ManualChargeMethod,
  RefundStatus,
  WebhookEventStatus,
} from '../types/payments.types'

export const STATUS_LABEL_KEY: Record<ChargeStatus, keyof PaymentsMessages> = {
  pending: 'statusPending',
  authorized: 'statusAuthorized',
  failed: 'statusFailed',
  approved: 'statusApproved',
  refunded: 'statusRefunded',
  chargeback: 'statusChargeback',
}

export const KIND_LABEL_KEY: Record<ChargeKind, keyof PaymentsMessages> = {
  pix: 'kindPix',
  payment_link: 'kindPaymentLink',
  boleto: 'kindBoleto',
  desk: 'kindDesk',
}

export const METHOD_LABEL_KEY: Record<ManualChargeMethod, keyof PaymentsMessages> = {
  debit: 'methodDebit',
  cash: 'methodCash',
  transfer: 'methodTransfer',
}

export const REFUND_STATUS_LABEL_KEY: Record<RefundStatus, keyof PaymentsMessages> = {
  proposed: 'refundProposed',
  approved: 'refundApproved',
  sent: 'refundSent',
  failed: 'refundFailed',
  outcome_unknown: 'refundOutcomeUnknown',
}

export const WEBHOOK_STATUS_LABEL_KEY: Record<WebhookEventStatus, keyof PaymentsMessages> = {
  received: 'webhookReceived',
  applied: 'webhookApplied',
  ignored: 'webhookIgnored',
  unmatched: 'webhookUnmatched',
  failed: 'webhookFailed',
}
