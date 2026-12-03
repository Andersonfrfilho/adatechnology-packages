/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { usePaymentsText } from '../providers/PaymentsProvider'
import { REFUND_STATUS_LABEL_KEY, STATUS_LABEL_KEY, WEBHOOK_STATUS_LABEL_KEY } from '../lib/labels'
import type { ChargeStatus, RefundStatus, WebhookEventStatus } from '../types/payments.types'
import { Pill, PILL_TONE, type PillTone } from './Pill'

const HINT_KEY = {
  pending: 'statusPendingHint',
  authorized: 'statusAuthorizedHint',
  failed: 'statusFailedHint',
  approved: 'statusApprovedHint',
  refunded: 'statusRefundedHint',
  chargeback: 'statusChargebackHint',
} as const

export function ChargeStatusPill({ status }: { readonly status: ChargeStatus }) {
  const { messages } = usePaymentsText()
  return <Pill tone={status} label={messages[STATUS_LABEL_KEY[status]]} hint={messages[HINT_KEY[status]]} />
}

const REFUND_TONE: Record<RefundStatus, PillTone> = {
  proposed: PILL_TONE.PENDING,
  approved: PILL_TONE.AUTHORIZED,
  sent: PILL_TONE.APPROVED,
  failed: PILL_TONE.FAILED,
  outcome_unknown: PILL_TONE.CHARGEBACK,
}

export function RefundStatusPill({ status }: { readonly status: RefundStatus }) {
  const { messages } = usePaymentsText()
  return <Pill tone={REFUND_TONE[status]} label={messages[REFUND_STATUS_LABEL_KEY[status]]} />
}

const WEBHOOK_TONE: Record<WebhookEventStatus, PillTone> = {
  received: PILL_TONE.MUTED,
  applied: PILL_TONE.APPROVED,
  ignored: PILL_TONE.MUTED,
  unmatched: PILL_TONE.PENDING,
  failed: PILL_TONE.FAILED,
}

export function WebhookStatusPill({ status }: { readonly status: WebhookEventStatus }) {
  const { messages } = usePaymentsText()
  const hint =
    status === 'unmatched'
      ? messages.webhookUnmatchedHint
      : status === 'failed'
        ? messages.webhookFailedHint
        : undefined
  return (
    <Pill tone={WEBHOOK_TONE[status]} label={messages[WEBHOOK_STATUS_LABEL_KEY[status]]} {...(hint ? { hint } : {})} />
  )
}
