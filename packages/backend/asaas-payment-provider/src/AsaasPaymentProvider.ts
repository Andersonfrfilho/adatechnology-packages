/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Plugin Asaas do trio de pagamentos (API v3): Pix, boleto, link de cartão com parcelas, estorno,
 * pré-autorização de cartão e webhook. Uma instância por conta; nada fica guardado entre chamadas.
 *
 * Limites do Asaas que o plugin não esconde:
 * - Pix e boleto vencem por dia (`dueDate`), não por hora: `expiresAt` vale até o fim do dia de Brasília.
 * - A captura da pré-autorização é sempre do valor inteiro (`captureAuthorizedPayment` não recebe valor).
 * - O estorno não aceita chave de idempotência: o host não deve repetir `refundCharge` às cegas.
 * - A pré-autorização exige token de cartão (o número nunca passa por aqui), e liberar o limite é
 *   `cancelCharge`.
 */

import { CHARGE_KIND, PAYMENT_METHOD, PaymentConfigInvalidError, REFUND_STATUS } from '@adatechnology/payment-contracts'
import type {
  Charge,
  ChargeCapablePaymentProvider,
  ChargeRefund,
  CaptureChargeParams,
  CheckoutLinkParams,
  RefundChargeParams,
} from '@adatechnology/payment-contracts'
import { z } from 'zod'

import { createAsaasCharges } from './asaasCharges'
import { resolveAsaasConfig } from './asaasConfig'
import type { AsaasProviderConfig } from './asaasConfig'
import { ASAAS_PAYMENT_ID_PREFIX, ASAAS_PROVIDER_NAME } from './asaasConstants'
import { AsaasPermanentError } from './asaasErrors'
import { createAsaasHttpClient } from './asaasHttpClient'
import { chargeBase, toMoney, toReais } from './asaasMappers'
import { paymentSchema } from './asaasSchemas'
import { createAsaasWebhookParser } from './asaasWebhook'

const deletedSchema = z.object({ deleted: z.boolean().nullish() })
const IN_PROGRESS_STATUSES: ReadonlySet<string> = new Set(['REFUND_REQUESTED', 'REFUND_IN_PROGRESS'])

export function createAsaasPaymentProvider(providerConfig: AsaasProviderConfig): ChargeCapablePaymentProvider {
  const config = resolveAsaasConfig(providerConfig)
  const client = createAsaasHttpClient(config)
  const charges = createAsaasCharges(config, client)
  const parseWebhook = createAsaasWebhookParser(config, client)

  async function capture(params: CaptureChargeParams): Promise<Charge> {
    const path = `/payments/${encodeURIComponent(params.id)}`
    const authorized = await client.request({ method: 'GET', path }, paymentSchema)
    const total = toMoney(authorized.value)
    if (params.amount && total && params.amount.cents !== total.cents) {
      throw new AsaasPermanentError(0, [], 'o Asaas só captura o valor inteiro da pré-autorização')
    }
    const captured = await client.request({ method: 'POST', path: `${path}/captureAuthorizedPayment` }, paymentSchema)
    return {
      ...chargeBase(captured, {
        kind: CHARGE_KIND.PAYMENT_LINK,
        amount: total ?? params.amount ?? { cents: 0, currency: 'BRL' },
        reference: '',
      }),
      expiresAt: null,
      paymentMethod: PAYMENT_METHOD.CREDIT_CARD,
    }
  }

  return {
    name: ASAAS_PROVIDER_NAME,
    paymentMethods: [PAYMENT_METHOD.PIX, PAYMENT_METHOD.BOLETO, PAYMENT_METHOD.CREDIT_CARD],
    chargeKinds: [CHARGE_KIND.PIX, CHARGE_KIND.BOLETO, CHARGE_KIND.PAYMENT_LINK],
    isConfigured: () => config.webhookToken.length > 0,

    createCharge: charges.create,
    preAuthorize: charges.preAuthorize,
    captureCharge: capture,
    parseWebhook,

    async cancelCharge({ id }): Promise<void> {
      // Pagamento tem id `pay_...`; link de pagamento tem id numérico.
      const resource = id.startsWith(ASAAS_PAYMENT_ID_PREFIX) ? 'payments' : 'paymentLinks'
      await client.request({ method: 'DELETE', path: `/${resource}/${encodeURIComponent(id)}` }, deletedSchema)
    },

    async refundCharge(params: RefundChargeParams): Promise<ChargeRefund> {
      if (params.amount && (!Number.isInteger(params.amount.cents) || params.amount.cents <= 0)) {
        throw new PaymentConfigInvalidError('valor do estorno precisa ser inteiro em centavos e maior que zero')
      }
      const payment = await client.request(
        {
          method: 'POST',
          path: `/payments/${encodeURIComponent(params.paymentId)}/refund`,
          body: params.amount ? { value: toReais(params.amount.cents) } : {},
        },
        paymentSchema,
      )
      const amount = params.amount ?? toMoney(payment.refundedValue ?? payment.value)
      if (!amount) throw new PaymentConfigInvalidError('o Asaas não informou o valor estornado')
      return {
        provider: ASAAS_PROVIDER_NAME,
        // O Asaas não tem id de estorno: este é estável por pagamento e total já devolvido.
        id: `${payment.id}:refunded:${toMoney(payment.refundedValue)?.cents ?? amount.cents}`,
        paymentId: payment.id,
        amount,
        status: IN_PROGRESS_STATUSES.has(payment.status ?? '') ? REFUND_STATUS.PENDING : REFUND_STATUS.APPROVED,
        createdAt: config.clock.now(),
      }
    },

    buildCheckoutUrl({ checkoutUrl }: CheckoutLinkParams): string {
      // Sem assinatura nesta versão: o link avulso vem de `createCharge`.
      return checkoutUrl
    },
  }
}
