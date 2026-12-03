/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * As rotas de leitura de cobrança entregam o DTO, nunca o registro inteiro do banco.
 */

import { describe, expect, it } from 'bun:test'

import { compileRoutes, dispatchRoute } from '@adatechnology/module-http'
import { CHARGE_KIND, REFUND_RECORD_STATUS } from '@adatechnology/payment-contracts'

import { createChargeModule } from '../charges/ChargeModule'
import { createFakeChargeProvider, createInMemoryChargeStore } from '../testing'
import { createChargeRoutes } from './chargeRoutes'
import { PAYMENT_SCOPE } from './routes'

const INTERNAL_KEYS = [
  'tenantKey',
  'idempotencyKey',
  'providerChargeId',
  'providerPaymentId',
  'providerRefundId',
  'receiptObjectKey',
  'lastError',
] as const

const DTO_KEYS = [
  'id',
  'reference',
  'purpose',
  'kind',
  'manualMethod',
  'amountCents',
  'currency',
  'refundedCents',
  'status',
  'statusReason',
  'provider',
  'paymentMethod',
  'dueAt',
  'payer',
  'pix',
  'paymentUrl',
  'boleto',
  'recordedBy',
  'hasReceipt',
  'createdAt',
  'updatedAt',
].sort()

const REFUND_DTO_KEYS = [
  'id',
  'chargeId',
  'amountCents',
  'reason',
  'status',
  'proposedBy',
  'approvedBy',
  'lastErrorCode',
  'createdAt',
  'updatedAt',
].sort()

function build() {
  const provider = createFakeChargeProvider({ secret: 'segredo' })
  const module = createChargeModule({
    store: createInMemoryChargeStore(),
    resolveProvider: async () => provider,
    defaultTenantKey: 'empresa-1',
  })
  const compiled = compileRoutes(createChargeRoutes({ module }), '')
  async function get(path: string, query: Record<string, string> = {}) {
    const result = await dispatchRoute({
      compiledRoutes: compiled,
      request: { method: 'GET', pathname: path, query, headers: {}, rawBody: undefined },
      authResolver: { resolve: async () => ({ companyId: 'c1', userId: 'u1', scopes: [PAYMENT_SCOPE.READ] }) },
    })
    if (!result || result.kind !== 'json') throw new Error(`sem resposta json para ${path}`)
    return result as { status: number; body: any }
  }
  return { module, get }
}

async function createPaidCharge(module: ReturnType<typeof build>['module']) {
  const { charge } = await module.useCases.createCharge({
    provider: 'fake',
    kind: CHARGE_KIND.PIX,
    amount: { cents: 10000, currency: 'BRL' },
    reference: 'reservation:r1',
    purpose: 'deposit',
    description: 'Sinal',
    idempotencyKey: 'k-1',
    expiresAt: new Date(Date.now() + 86_400_000),
  })
  return charge
}

const keysOf = (value: object) => Object.keys(value).sort()

describe('createChargeRoutes: DTO sem campos internos', () => {
  it('GET /admin/charges/:id entrega a cobrança e os estornos só com o DTO', async () => {
    const { module, get } = build()
    const charge = await createPaidCharge(module)
    expect(charge.providerChargeId).toBeTruthy()
    const { row } = await module.store.insertRefund({
      chargeId: charge.id,
      tenantKey: charge.tenantKey,
      amountCents: 500,
      reason: 'teste',
      proposedBy: 'ana',
      idempotencyKey: 'refund-key-1',
    })
    const refund = await module.store.transitionRefund({
      id: row.id,
      from: [REFUND_RECORD_STATUS.PROPOSED],
      to: REFUND_RECORD_STATUS.SENT,
      approvedBy: 'bia',
      providerRefundId: 'prov-refund-1',
      at: new Date(),
    })
    if (!refund) throw new Error('estorno não avançou')

    const response = await get(`/charges/admin/charges/${charge.id}`)

    expect(response.status).toBe(200)
    const { refunds, ...data } = response.body.data
    expect(keysOf(data)).toEqual(DTO_KEYS)
    expect(refunds).toHaveLength(1)
    expect(keysOf(refunds[0])).toEqual(REFUND_DTO_KEYS)
    expect(refunds[0]).toMatchObject({ id: refund.id, status: REFUND_RECORD_STATUS.SENT, amountCents: 500 })
    expect(typeof data.createdAt).toBe('string')
    expect(typeof refunds[0].updatedAt).toBe('string')
    const text = JSON.stringify(response.body)
    for (const key of INTERNAL_KEYS) {
      expect(text).not.toContain(`"${key}"`)
      expect(key in data).toBe(false)
      expect(key in refunds[0]).toBe(false)
    }
    expect(text).not.toContain('refund-key-1')
    expect(text).not.toContain('prov-refund-1')
  })

  it('GET /admin/charges?reference= entrega a lista só com o DTO', async () => {
    const { module, get } = build()
    const charge = await createPaidCharge(module)

    const response = await get('/charges/admin/charges', { reference: 'reservation:r1' })

    expect(response.status).toBe(200)
    expect(response.body.data).toHaveLength(1)
    const [item] = response.body.data
    expect(keysOf(item)).toEqual(DTO_KEYS)
    expect(item).toMatchObject({ id: charge.id, kind: 'pix', paymentMethod: charge.paymentMethod })
    const text = JSON.stringify(response.body)
    for (const key of INTERNAL_KEYS) expect(text).not.toContain(`"${key}"`)
  })
})
