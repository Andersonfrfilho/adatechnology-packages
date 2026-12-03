/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Tipo e motivo do aviso em linguagem clara: id do provedor e texto do servidor nunca vão à tela.
 */

import type { PaymentsMessages } from '../locales'
import type { PaymentsText } from '../providers/PaymentsProvider'
import type { WebhookEvent } from '../types/payments.types'
import { formatCents } from './format'

export const WEBHOOK_REASON_CODE = {
  AMOUNT_MISMATCH: 'AMOUNT_MISMATCH',
  CHARGE_NOT_FOUND: 'CHARGE_NOT_FOUND',
} as const

const WEBHOOK_TYPE_LABEL_KEY: Readonly<Record<string, keyof PaymentsMessages>> = {
  'payment.created': 'webhookTypePaymentCreated',
  'payment.updated': 'webhookTypePaymentUpdated',
  'payment.approved': 'webhookTypePaymentApproved',
  'payment.failed': 'webhookTypePaymentFailed',
  'refund.updated': 'webhookTypeRefundUpdated',
  'chargeback.created': 'webhookTypeChargebackCreated',
}

function normalizeType(type: string): string {
  return type.trim().toLowerCase().replace(/_/g, '.')
}

/** Tipo conhecido vira rótulo; tipo desconhecido vira o rótulo genérico, nunca o texto cru. */
export function webhookTypeLabel(
  event: Pick<WebhookEvent, 'type' | 'providerEventType'>,
  messages: PaymentsMessages,
): string {
  const key =
    WEBHOOK_TYPE_LABEL_KEY[normalizeType(event.providerEventType)] ?? WEBHOOK_TYPE_LABEL_KEY[normalizeType(event.type)]
  return messages[key ?? 'webhookTypeGeneric']
}

type WebhookReasonEvent = Pick<
  WebhookEvent,
  'lastError' | 'lastErrorCode' | 'expectedAmountCents' | 'receivedAmountCents' | 'currency'
>

/** O motivo vem do código e dos valores estruturados; `lastError` (texto do servidor) nunca é exibido. */
export function webhookReasonText(
  event: WebhookReasonEvent,
  text: Pick<PaymentsText, 'messages' | 'format' | 'locale'>,
): string {
  const { messages, format, locale } = text
  const currency = event.currency ?? 'BRL'
  if (event.lastErrorCode === WEBHOOK_REASON_CODE.AMOUNT_MISMATCH) {
    const { expectedAmountCents: expected, receivedAmountCents: received } = event
    if (typeof expected !== 'number' || typeof received !== 'number') return messages.webhookReasonGeneric
    return format('webhookReasonAmountMismatch', {
      expected: formatCents(expected, locale, currency),
      received: formatCents(received, locale, currency),
    })
  }
  if (event.lastErrorCode === WEBHOOK_REASON_CODE.CHARGE_NOT_FOUND) return messages.webhookReasonChargeNotFound
  if (event.lastErrorCode || event.lastError) return messages.webhookReasonGeneric
  return messages.webhookNoReason
}
