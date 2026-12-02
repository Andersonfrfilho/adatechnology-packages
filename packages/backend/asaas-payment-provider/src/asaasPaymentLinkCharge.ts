/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Link de pagamento só de cartão (`/paymentLinks`). O `Charge.id` leva o prefixo `link:` para o
 * `cancelCharge` saber que é um link. Mesma busca prévia por `externalReference` das outras cobranças.
 */

import { CHARGE_KIND, PaymentConfigInvalidError } from '@adatechnology/payment-contracts'
import type { Charge, CreateChargeParams } from '@adatechnology/payment-contracts'

import { ASAAS_LINK_ID_PREFIX } from './asaasConstants'
import type { AsaasHttpClient } from './asaasHttpClient'
import { chargeBase, encodeExternalReference, parseAsaasDate, toReais } from './asaasMappers'
import { assertSameCharge } from './asaasPaymentCreation'
import { paymentLinkListSchema, paymentLinkSchema } from './asaasSchemas'

const LINK_BILLING_TYPE = 'CREDIT_CARD'

export function createAsaasPaymentLinkCharge(client: AsaasHttpClient, dueDateOf: (expiresAt: Date) => string) {
  return async function createPaymentLink(params: CreateChargeParams): Promise<Charge> {
    const externalReference = encodeExternalReference(params.reference, params.idempotencyKey)
    const maxInstallments = params.maxInstallments ?? 1
    if (!Number.isInteger(maxInstallments) || maxInstallments < 1) {
      throw new PaymentConfigInvalidError('maxInstallments precisa ser inteiro e maior que zero')
    }
    const value = toReais(params.amount.cents)
    const endDate = dueDateOf(params.expiresAt)
    const found = await client.request(
      { method: 'GET', path: '/paymentLinks', query: { externalReference, limit: '1' } },
      paymentLinkListSchema,
    )
    const existing = found.data[0]
    if (existing) assertSameCharge(existing, { value, billingType: LINK_BILLING_TYPE })
    const link =
      existing ??
      (await client.request(
        {
          method: 'POST',
          path: '/paymentLinks',
          body: {
            name: params.description.slice(0, 255),
            description: params.description,
            value,
            billingType: LINK_BILLING_TYPE,
            chargeType: maxInstallments > 1 ? 'INSTALLMENT' : 'DETACHED',
            ...(maxInstallments > 1 ? { maxInstallmentCount: maxInstallments } : {}),
            endDate,
            externalReference,
            notificationEnabled: false,
          },
        },
        paymentLinkSchema,
      ))
    if (!link.url) throw new PaymentConfigInvalidError('o Asaas não devolveu a URL do link de pagamento')
    return {
      ...chargeBase(
        { id: `${ASAAS_LINK_ID_PREFIX}${link.id}`, externalReference: link.externalReference },
        { kind: CHARGE_KIND.PAYMENT_LINK, amount: params.amount, reference: params.reference },
      ),
      expiresAt: parseAsaasDate(link.endDate) ?? params.expiresAt,
      paymentUrl: link.url,
    }
  }
}
