/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Operações que mexem em dinheiro já criado: cancelar, estornar, capturar. São escritas que não dá para
 * repetir às cegas, então lêem o estado antes de escrever e, se a escrita ficar sem resposta confiável,
 * falham com `OUTCOME_UNKNOWN` (nunca "temporário"). O host repete a mesma chamada com a mesma chave.
 */

import {
  CHARGE_KIND,
  CHARGE_STATUS,
  PAYMENT_METHOD,
  PaymentConfigInvalidError,
  REFUND_STATUS,
} from '@adatechnology/payment-contracts'
import type {
  CaptureChargeParams,
  Charge,
  ChargeRefund,
  Money,
  RefundChargeParams,
} from '@adatechnology/payment-contracts'
import { z } from 'zod'

import type { ResolvedAsaasConfig } from './asaasConfig'
import { ASAAS_LINK_ID_PREFIX, ASAAS_PROVIDER_NAME, ASAAS_REFUND_STATUS_MAP } from './asaasConstants'
import { AsaasPermanentError } from './asaasErrors'
import type { AsaasHttpClient } from './asaasHttpClient'
import { chargeBase, toMoney, toReais } from './asaasMappers'
import { paymentSchema, refundListSchema } from './asaasSchemas'
import type { AsaasRefund } from './asaasSchemas'

const deletedSchema = z.object({ deleted: z.boolean().nullish() })
const CURRENCY = 'BRL'

function refundedCents(refunds: readonly AsaasRefund[]): number {
  return refunds
    .filter((refund) => ASAAS_REFUND_STATUS_MAP[refund.status ?? ''] !== REFUND_STATUS.FAILED)
    .reduce((total, refund) => total + (toMoney(refund.value)?.cents ?? 0), 0)
}

export function createAsaasPaymentActions(config: ResolvedAsaasConfig, client: AsaasHttpClient) {
  const listRefunds = async (paymentId: string): Promise<AsaasRefund[]> =>
    (
      await client.request(
        { method: 'GET', path: `/payments/${encodeURIComponent(paymentId)}/refunds` },
        refundListSchema,
      )
    ).data

  function toChargeRefund(paymentId: string, refund: AsaasRefund, fallback: Money): ChargeRefund {
    return {
      provider: ASAAS_PROVIDER_NAME,
      id: refund.id ?? `${paymentId}:refund:${toMoney(refund.value)?.cents ?? fallback.cents}`,
      paymentId,
      amount: toMoney(refund.value) ?? fallback,
      status: ASAAS_REFUND_STATUS_MAP[refund.status ?? ''] ?? REFUND_STATUS.PENDING,
      createdAt: config.clock.now(),
    }
  }

  return {
    /** Link é apagado em `/paymentLinks`, pagamento em `/payments`. O vínculo com a reserva do cartão não está verificado. */
    async cancel({ id }: { readonly id: string }): Promise<void> {
      const isLink = id.startsWith(ASAAS_LINK_ID_PREFIX)
      const resource = isLink ? 'paymentLinks' : 'payments'
      const rawId = isLink ? id.slice(ASAAS_LINK_ID_PREFIX.length) : id
      await client.request(
        { method: 'DELETE', path: `/${resource}/${encodeURIComponent(rawId)}`, isWrite: true },
        deletedSchema,
      )
    },

    /**
     * A chave de idempotência vai na `description` do estorno (o Asaas não tem chave): estorno com a mesma
     * descrição já existente é devolvido sem estornar de novo. Ela aparece no comprovante: sem dado pessoal.
     */
    async refund(params: RefundChargeParams): Promise<ChargeRefund> {
      if (params.amount && (!Number.isInteger(params.amount.cents) || params.amount.cents <= 0)) {
        throw new PaymentConfigInvalidError('valor do estorno precisa ser inteiro em centavos e maior que zero')
      }
      const before = await listRefunds(params.paymentId)
      const repeated = before.find((refund) => refund.description === params.idempotencyKey)
      if (repeated) return toChargeRefund(params.paymentId, repeated, params.amount ?? { cents: 0, currency: CURRENCY })

      const payment = await client.request(
        { method: 'GET', path: `/payments/${encodeURIComponent(params.paymentId)}` },
        paymentSchema,
      )
      const remaining = (toMoney(payment.value)?.cents ?? 0) - refundedCents(before)
      const cents = params.amount?.cents ?? remaining
      if (cents <= 0 || cents > remaining) {
        throw new PaymentConfigInvalidError('o valor do estorno passa do que ainda pode ser devolvido')
      }
      await client.request(
        {
          method: 'POST',
          path: `/payments/${encodeURIComponent(params.paymentId)}/refund`,
          body: { ...(params.amount ? { value: toReais(cents) } : {}), description: params.idempotencyKey },
          isWrite: true,
        },
        paymentSchema,
      )
      const created = (await listRefunds(params.paymentId)).find(
        (refund) => refund.description === params.idempotencyKey,
      )
      const amount = { cents, currency: CURRENCY }
      return toChargeRefund(
        params.paymentId,
        created ?? { description: params.idempotencyKey, value: cents / 100 },
        amount,
      )
    },

    /** Lê antes: já capturada devolve o estado sem capturar de novo; só captura o valor inteiro reservado. */
    async capture(params: CaptureChargeParams): Promise<Charge> {
      const path = `/payments/${encodeURIComponent(params.id)}`
      const current = await client.request({ method: 'GET', path }, paymentSchema)
      const total = toMoney(current.value)
      if (params.amount && total && params.amount.cents !== total.cents) {
        throw new AsaasPermanentError(0, [], 'o Asaas só captura o valor inteiro da pré-autorização')
      }
      const status = chargeBase(current, {
        kind: CHARGE_KIND.PAYMENT_LINK,
        amount: total ?? { cents: 0, currency: CURRENCY },
        reference: '',
      })
      const isAuthorized = status.status === CHARGE_STATUS.AUTHORIZED
      if (!isAuthorized && status.status !== CHARGE_STATUS.APPROVED) {
        throw new AsaasPermanentError(
          0,
          [],
          'o pagamento não está pré-autorizado (expirou, foi cancelado ou nunca foi autorizado)',
        )
      }
      const captured = isAuthorized
        ? await client.request(
            { method: 'POST', path: `${path}/captureAuthorizedPayment`, isWrite: true },
            paymentSchema,
          )
        : current
      return {
        ...chargeBase(captured, {
          kind: CHARGE_KIND.PAYMENT_LINK,
          amount: total ?? { cents: 0, currency: CURRENCY },
          reference: '',
        }),
        expiresAt: null,
        paymentMethod: PAYMENT_METHOD.CREDIT_CARD,
      }
    },
  }
}
