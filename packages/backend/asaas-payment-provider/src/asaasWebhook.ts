/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Webhook do Asaas. Autenticidade: o Asaas repete, no cabeçalho `asaas-access-token`, o token que
 * configuramos na tela do webhook (não há HMAC). Comparação por digests de tamanho fixo; sem token
 * configurado, nada passa. `eventId` é o id do evento (o Asaas reenvia o mesmo id).
 * Privacidade: o payload só traz o id do cliente, então e-mail e nome ficam nulos.
 */

import { createHash, timingSafeEqual } from 'node:crypto'

import {
  PAYMENT_EVENT_TYPE,
  PaymentWebhookInvalidError,
  PaymentWebhookUnauthorizedError,
} from '@adatechnology/payment-contracts'
import type { IncomingWebhook, PaymentEvent } from '@adatechnology/payment-contracts'

import type { ResolvedAsaasConfig } from './asaasConfig'
import { ASAAS_EVENT_MAP, ASAAS_PROVIDER_NAME, ASAAS_WEBHOOK_TOKEN_HEADER } from './asaasConstants'
import { AsaasApiError } from './asaasErrors'
import type { AsaasHttpClient } from './asaasHttpClient'
import { decodeExternalReference, paymentMethodOf, parseAsaasDate, toMoney } from './asaasMappers'
import { paymentLinkSchema, webhookPayloadSchema } from './asaasSchemas'

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest()
}

function findHeader(headers: IncomingWebhook['headers'], name: string): string {
  const found = Object.entries(headers).find(([key]) => key.toLowerCase() === name)
  return found?.[1] ?? ''
}

function decode(rawBody: IncomingWebhook['rawBody']): string {
  return typeof rawBody === 'string' ? rawBody : new TextDecoder().decode(rawBody)
}

function verifyToken(config: ResolvedAsaasConfig, headers: IncomingWebhook['headers']): void {
  const received = findHeader(headers, ASAAS_WEBHOOK_TOKEN_HEADER)
  if (config.webhookToken.length === 0 || received.length === 0) {
    throw new PaymentWebhookUnauthorizedError(ASAAS_PROVIDER_NAME)
  }
  if (!timingSafeEqual(digest(received), digest(config.webhookToken))) {
    throw new PaymentWebhookUnauthorizedError(ASAAS_PROVIDER_NAME)
  }
}

export function createAsaasWebhookParser(config: ResolvedAsaasConfig, client: AsaasHttpClient) {
  /** Pagamento vindo de link não traz a nossa referência: ela está no link. */
  async function customerRefOf(payment: {
    externalReference?: string | null | undefined
    paymentLink?: string | null | undefined
  }) {
    const direct = decodeExternalReference(payment.externalReference)
    if (direct || !payment.paymentLink) return direct
    try {
      const link = await client.request(
        { method: 'GET', path: `/paymentLinks/${encodeURIComponent(payment.paymentLink)}` },
        paymentLinkSchema,
      )
      return decodeExternalReference(link.externalReference)
    } catch (error) {
      // Link apagado ou sem permissão: o evento continua válido, só sem a referência. Falha temporária o Asaas reenvia.
      if (error instanceof AsaasApiError && !error.isTemporary) return null
      throw error
    }
  }

  return async function parseWebhook({ headers, rawBody }: IncomingWebhook): Promise<PaymentEvent> {
    verifyToken(config, headers)
    let json: unknown
    try {
      json = JSON.parse(decode(rawBody))
    } catch {
      throw new PaymentWebhookInvalidError(ASAAS_PROVIDER_NAME, 'corpo não é JSON')
    }
    const parsed = webhookPayloadSchema.safeParse(json)
    if (!parsed.success) throw new PaymentWebhookInvalidError(ASAAS_PROVIDER_NAME, 'corpo fora do formato do Asaas')

    const { id, event, dateCreated, payment } = parsed.data
    const type = payment ? (ASAAS_EVENT_MAP[event] ?? PAYMENT_EVENT_TYPE.IGNORED) : PAYMENT_EVENT_TYPE.IGNORED
    return {
      provider: ASAAS_PROVIDER_NAME,
      eventId: id,
      type,
      providerEventType: event,
      occurredAt: parseAsaasDate(dateCreated) ?? config.clock.now(),
      subscriptionId: payment?.id ?? null,
      transactionId: payment?.id ?? null,
      customer: { email: null, name: null },
      customerRef: payment && type !== PAYMENT_EVENT_TYPE.IGNORED ? await customerRefOf(payment) : null,
      offerCode: null,
      planName: null,
      paymentMethod: paymentMethodOf(payment?.billingType),
      amount: toMoney(payment?.value),
      periodEndsAt: null,
    }
  }
}
