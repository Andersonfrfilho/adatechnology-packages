/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import {
  CHARGE_KIND,
  CHARGE_RECORD_KIND,
  CHARGE_STATUS,
  MANUAL_CHARGE_METHOD,
  PAYMENT_ERROR_CODE,
  REFUND_RECORD_STATUS,
  REFUND_RECORD_STATUS_VALUES,
} from '@adatechnology/payment-contracts'

import type { StoredCharge, StoredRefund } from '../charges/charge.types'
import { toChargeDto, toChargeWithRefundsDto, toRefundDto } from './chargeDto'

const CREATED_AT = new Date('2026-12-01T10:00:00.000Z')
const UPDATED_AT = new Date('2026-12-01T11:30:00.000Z')

function storedCharge(overrides: Partial<StoredCharge> = {}): StoredCharge {
  return {
    id: 'charge-1',
    tenantKey: 'tenant-1',
    reference: 'reservation:r1',
    purpose: 'deposit',
    kind: CHARGE_KIND.PIX,
    manualMethod: null,
    amountCents: 10000,
    currency: 'BRL',
    refundedCents: 0,
    status: CHARGE_STATUS.PENDING,
    statusReason: null,
    provider: 'fake',
    providerChargeId: 'prov-charge-1',
    providerPaymentId: null,
    paymentMethod: null,
    dueAt: null,
    payer: { name: null, email: null },
    pix: null,
    paymentUrl: null,
    boleto: null,
    idempotencyKey: 'k-1',
    recordedBy: null,
    receiptObjectKey: null,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  } as StoredCharge
}

function storedRefund(overrides: Partial<StoredRefund> = {}): StoredRefund {
  return {
    id: 'refund-1',
    chargeId: 'charge-1',
    tenantKey: 'tenant-1',
    amountCents: 500,
    reason: 'teste',
    status: REFUND_RECORD_STATUS.PROPOSED,
    proposedBy: 'ana',
    approvedBy: null,
    providerRefundId: null,
    lastError: null,
    lastErrorCode: null,
    idempotencyKey: 'refund-key-1',
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  }
}

describe('toChargeDto', () => {
  it('cobrança de balcão: dinheiro, sem ids do provedor', () => {
    const dto = toChargeDto(
      storedCharge({
        kind: CHARGE_RECORD_KIND.DESK,
        manualMethod: MANUAL_CHARGE_METHOD.CASH,
        provider: 'manual',
        providerChargeId: null,
        providerPaymentId: null,
        recordedBy: 'user-9',
        status: CHARGE_STATUS.APPROVED,
      }),
    )
    expect(dto).toMatchObject({ kind: 'desk', manualMethod: 'cash', provider: 'manual', recordedBy: 'user-9' })
    expect(JSON.stringify(dto)).not.toContain('providerChargeId')
  })

  it('boleto com vencimento: dueAt em ISO e dados do boleto', () => {
    const dueAt = new Date('2026-12-10T00:00:00.000Z')
    const dto = toChargeDto(
      storedCharge({
        kind: CHARGE_KIND.BOLETO,
        dueAt,
        boleto: { url: 'https://x/boleto.pdf', identificationField: '123', barCode: '456' },
      }),
    )
    expect(dto.dueAt).toBe('2026-12-10T00:00:00.000Z')
    expect(dto.boleto).toEqual({ url: 'https://x/boleto.pdf', identificationField: '123', barCode: '456' })
    expect(dto.createdAt).toBe('2026-12-01T10:00:00.000Z')
  })

  it('pix nulo e vencimento nulo continuam nulos', () => {
    const dto = toChargeDto(storedCharge())
    expect(dto.pix).toBeNull()
    expect(dto.boleto).toBeNull()
    expect(dto.dueAt).toBeNull()
  })

  it('hasReceipt reflete o comprovante e a chave nunca sai', () => {
    const withReceipt = toChargeDto(storedCharge({ receiptObjectKey: 'receipts/abc.pdf' }))
    const withoutReceipt = toChargeDto(storedCharge({ receiptObjectKey: null }))
    expect(withReceipt.hasReceipt).toBe(true)
    expect(withoutReceipt.hasReceipt).toBe(false)
    expect(JSON.stringify(withReceipt)).not.toContain('receipts/abc.pdf')
    expect('receiptObjectKey' in withReceipt).toBe(false)
  })
})

describe('toRefundDto', () => {
  it.each(REFUND_RECORD_STATUS_VALUES)('estorno em estado %s: sem texto livre nem ids do provedor', (status) => {
    const dto = toRefundDto(storedRefund({ status, lastError: 'mensagem crua do provedor' }))
    expect(dto.status).toBe(status)
    expect(dto.createdAt).toBe('2026-12-01T10:00:00.000Z')
    const text = JSON.stringify(dto)
    expect(text).not.toContain('mensagem crua')
    expect(text).not.toContain('lastError"')
  })

  it('lastErrorCode sai como código; nulo quando não há erro', () => {
    const failed = toRefundDto(
      storedRefund({
        status: REFUND_RECORD_STATUS.OUTCOME_UNKNOWN,
        lastError: 'timeout',
        lastErrorCode: PAYMENT_ERROR_CODE.OUTCOME_UNKNOWN,
      }),
    )
    expect(failed.lastErrorCode).toBe('PAYMENT_OUTCOME_UNKNOWN')
    expect(toRefundDto(storedRefund()).lastErrorCode).toBeNull()
  })

  it('toChargeWithRefundsDto junta cobrança e estornos', () => {
    const dto = toChargeWithRefundsDto(storedCharge(), [storedRefund(), storedRefund({ id: 'refund-2' })])
    expect(dto.refunds.map((refund) => refund.id)).toEqual(['refund-1', 'refund-2'])
  })
})
