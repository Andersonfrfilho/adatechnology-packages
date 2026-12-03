/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Mapeadores explícitos: o que sai pela rota é campo a campo, nunca o registro inteiro do banco
 * (`tenantKey`, chaves de idempotência, ids do provedor, `receiptObjectKey` e `lastError` não saem).
 */

import type { ChargeDto, ChargeWithRefundsDto, RefundDto } from '@adatechnology/payment-contracts'

import type { StoredCharge, StoredRefund } from '../charges/charge.types'

export function toRefundDto(refund: StoredRefund): RefundDto {
  return {
    id: refund.id,
    chargeId: refund.chargeId,
    amountCents: refund.amountCents,
    reason: refund.reason,
    status: refund.status,
    proposedBy: refund.proposedBy,
    approvedBy: refund.approvedBy,
    lastErrorCode: refund.lastErrorCode,
    createdAt: refund.createdAt.toISOString(),
    updatedAt: refund.updatedAt.toISOString(),
  }
}

export function toChargeDto(charge: StoredCharge): ChargeDto {
  return {
    id: charge.id,
    reference: charge.reference,
    purpose: charge.purpose,
    kind: charge.kind,
    manualMethod: charge.manualMethod,
    amountCents: charge.amountCents,
    currency: charge.currency,
    refundedCents: charge.refundedCents,
    status: charge.status,
    statusReason: charge.statusReason,
    provider: charge.provider,
    paymentMethod: charge.paymentMethod,
    dueAt: charge.dueAt?.toISOString() ?? null,
    payer: { name: charge.payer.name, email: charge.payer.email },
    pix: charge.pix
      ? { copyPaste: charge.pix.copyPaste, qrCodeBase64: charge.pix.qrCodeBase64, ticketUrl: charge.pix.ticketUrl }
      : null,
    paymentUrl: charge.paymentUrl,
    boleto: charge.boleto
      ? {
          url: charge.boleto.url,
          identificationField: charge.boleto.identificationField,
          barCode: charge.boleto.barCode,
        }
      : null,
    recordedBy: charge.recordedBy,
    hasReceipt: charge.receiptObjectKey !== null,
    createdAt: charge.createdAt.toISOString(),
    updatedAt: charge.updatedAt.toISOString(),
  }
}

export function toChargeWithRefundsDto(charge: StoredCharge, refunds: readonly StoredRefund[]): ChargeWithRefundsDto {
  return { ...toChargeDto(charge), refunds: refunds.map(toRefundDto) }
}
