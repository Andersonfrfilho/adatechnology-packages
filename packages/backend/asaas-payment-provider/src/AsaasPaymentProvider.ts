/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Plugin Asaas do trio de pagamentos (API v3): Pix, boleto, link de cartão com parcelas, estorno,
 * pré-autorização de cartão e webhook. Uma instância por conta; nada fica guardado entre chamadas.
 *
 * Limites do Asaas que o plugin não esconde:
 * - Pix e boleto vencem por dia (`dueDate`), não por hora: `expiresAt` vale até o fim do dia de Brasília.
 * - A captura da pré-autorização é sempre do valor inteiro (`captureAuthorizedPayment` não recebe valor).
 * - A pré-autorização exige token de cartão (o número nunca passa por aqui). A reserva se desfaz sozinha
 *   em 3 a 7 dias (configurável na conta); que `cancelCharge` a libere antes não está verificado.
 * - Criação não é atômica: o host serializa por chave de idempotência (ver README).
 */

import { CHARGE_KIND, PAYMENT_METHOD } from '@adatechnology/payment-contracts'
import type { ChargeCapablePaymentProvider, CheckoutLinkParams } from '@adatechnology/payment-contracts'

import { createAsaasCharges } from './asaasCharges'
import { resolveAsaasConfig } from './asaasConfig'
import type { AsaasProviderConfig } from './asaasConfig'
import { ASAAS_PROVIDER_NAME } from './asaasConstants'
import { createAsaasHttpClient } from './asaasHttpClient'
import { createAsaasPaymentActions } from './asaasPaymentActions'
import { createAsaasWebhookParser } from './asaasWebhook'

export function createAsaasPaymentProvider(providerConfig: AsaasProviderConfig): ChargeCapablePaymentProvider {
  const config = resolveAsaasConfig(providerConfig)
  const client = createAsaasHttpClient(config)
  const charges = createAsaasCharges(config, client)
  const actions = createAsaasPaymentActions(config, client)

  return {
    name: ASAAS_PROVIDER_NAME,
    paymentMethods: [PAYMENT_METHOD.PIX, PAYMENT_METHOD.BOLETO, PAYMENT_METHOD.CREDIT_CARD],
    chargeKinds: [CHARGE_KIND.PIX, CHARGE_KIND.BOLETO, CHARGE_KIND.PAYMENT_LINK],
    isConfigured: () => config.webhookToken.length > 0,

    createCharge: charges.create,
    preAuthorize: charges.preAuthorize,
    captureCharge: actions.capture,
    cancelCharge: actions.cancel,
    refundCharge: actions.refund,
    parseWebhook: createAsaasWebhookParser(config, client),

    buildCheckoutUrl({ checkoutUrl }: CheckoutLinkParams): string {
      // Sem assinatura nesta versão: o link avulso vem de `createCharge`.
      return checkoutUrl
    },
  }
}
