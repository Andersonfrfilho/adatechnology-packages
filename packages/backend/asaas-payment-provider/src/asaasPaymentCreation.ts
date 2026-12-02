/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Criação de pagamento com busca prévia pelo `externalReference` (referência + chave de idempotência).
 * É "procurar e depois criar", não atômico: o host precisa serializar por chave de idempotência (a fila
 * do produto faz isso). Achou um pagamento com valor ou tipo diferentes da chave? Conflito, nunca devolve.
 */

import { PaymentChargeConflictError, PaymentConfigInvalidError } from '@adatechnology/payment-contracts'
import type { CreateChargeParams } from '@adatechnology/payment-contracts'

import type { ResolvedAsaasConfig } from './asaasConfig'
import { ASAAS_PROVIDER_NAME, ASAAS_REFERENCE_SEPARATOR } from './asaasConstants'
import type { AsaasHttpClient } from './asaasHttpClient'
import { toAsaasDate, toMoney } from './asaasMappers'
import { paymentListSchema, paymentSchema } from './asaasSchemas'
import type { AsaasPayment } from './asaasSchemas'

export type PaymentCreation = {
  readonly externalReference: string
  readonly billingType: string
  /** Valor em reais, como vai para a API. */
  readonly value: number
  readonly body: Record<string, unknown>
  readonly timeoutMs?: number | undefined
}

export function assertValidChargeParams(params: Pick<CreateChargeParams, 'amount' | 'idempotencyKey'>): void {
  if (!Number.isInteger(params.amount.cents) || params.amount.cents <= 0) {
    throw new PaymentConfigInvalidError('valor da cobrança precisa ser inteiro em centavos e maior que zero')
  }
  if (params.idempotencyKey.includes(ASAAS_REFERENCE_SEPARATOR)) {
    throw new PaymentConfigInvalidError(`a chave de idempotência não pode conter "${ASAAS_REFERENCE_SEPARATOR}"`)
  }
}

export function assertSameCharge(
  existing: { value?: number | null | undefined; billingType?: string | null | undefined },
  expected: { value: number; billingType: string },
): void {
  const sameValue =
    existing.value === undefined ||
    existing.value === null ||
    toMoney(existing.value)?.cents === toMoney(expected.value)?.cents
  const sameType = !existing.billingType || existing.billingType === expected.billingType
  if (!sameValue || !sameType) {
    throw new PaymentChargeConflictError(
      ASAAS_PROVIDER_NAME,
      'a chave de idempotência já foi usada com outro valor ou tipo',
    )
  }
}

export function createAsaasPaymentCreation(config: ResolvedAsaasConfig, client: AsaasHttpClient) {
  return {
    /** Vencimento por dia de Brasília; no passado, recusa antes de chamar a API. */
    dueDateOf(expiresAt: Date): string {
      const dueDate = toAsaasDate(expiresAt)
      if (dueDate < toAsaasDate(config.clock.now())) throw new PaymentConfigInvalidError('expiresAt já passou')
      return dueDate
    },

    async createOrFind(creation: PaymentCreation): Promise<AsaasPayment> {
      const list = await client.request(
        { method: 'GET', path: '/payments', query: { externalReference: creation.externalReference, limit: '1' } },
        paymentListSchema,
      )
      const existing = list.data[0]
      if (existing) {
        assertSameCharge(existing, creation)
        return existing
      }
      return client.request(
        {
          method: 'POST',
          path: '/payments',
          body: {
            ...creation.body,
            billingType: creation.billingType,
            value: creation.value,
            externalReference: creation.externalReference,
          },
          timeoutMs: creation.timeoutMs,
        },
        paymentSchema,
      )
    },
  }
}
