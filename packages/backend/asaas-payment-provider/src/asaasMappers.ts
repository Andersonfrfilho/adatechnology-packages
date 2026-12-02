/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { CHARGE_KIND, PAYMENT_METHOD, PaymentConfigInvalidError } from '@adatechnology/payment-contracts'
import type { Charge, ChargeKind, Money, PaymentMethod } from '@adatechnology/payment-contracts'

import {
  ASAAS_CHARGE_STATUS_MAP,
  ASAAS_EXTERNAL_REFERENCE_MAX_LENGTH,
  ASAAS_UNKNOWN_STATUS_FALLBACK,
  ASAAS_PAYMENT_METHOD_MAP,
  ASAAS_REFERENCE_SEPARATOR,
  ASAAS_PROVIDER_NAME,
  ASAAS_UTC_OFFSET_HOURS,
} from './asaasConstants'
import type { AsaasPayment } from './asaasSchemas'

const HOUR_IN_MILLISECONDS = 3_600_000
const BRAZILIAN_CURRENCY = 'BRL'

export function toReais(cents: number): number {
  return Math.round(cents) / 100
}

export function toMoney(reais: number | null | undefined): Money | null {
  if (typeof reais !== 'number' || !Number.isFinite(reais)) return null
  return { cents: Math.round(reais * 100), currency: BRAZILIAN_CURRENCY }
}

/** `yyyy-MM-dd` no relógio de Brasília, o que o Asaas espera em `dueDate` e `endDate`. */
export function toAsaasDate(value: Date): string {
  return new Date(value.getTime() + ASAAS_UTC_OFFSET_HOURS * HOUR_IN_MILLISECONDS).toISOString().slice(0, 10)
}

/** `yyyy-MM-dd HH:mm:ss` (Brasília) ou `yyyy-MM-dd` → instante. */
export function parseAsaasDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const match = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}:\d{2}))?$/.exec(value)
  if (!match) return null
  const parsed = new Date(`${match[1]}T${match[2] ?? '23:59:59'}-03:00`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/** O Asaas só tem um campo de referência: levamos a do host e a chave de idempotência juntas. */
export function encodeExternalReference(reference: string, idempotencyKey: string): string {
  const encoded = `${reference}${ASAAS_REFERENCE_SEPARATOR}${idempotencyKey}`
  if (encoded.length > ASAAS_EXTERNAL_REFERENCE_MAX_LENGTH) {
    throw new PaymentConfigInvalidError(
      `reference + idempotencyKey passam de ${ASAAS_EXTERNAL_REFERENCE_MAX_LENGTH} caracteres`,
    )
  }
  return encoded
}

export function decodeExternalReference(value: string | null | undefined): string | null {
  if (!value) return null
  const index = value.lastIndexOf(ASAAS_REFERENCE_SEPARATOR)
  return index < 0 ? value : value.slice(0, index)
}

export function paymentMethodOf(billingType: string | null | undefined): PaymentMethod | null {
  if (!billingType) return null
  return ASAAS_PAYMENT_METHOD_MAP[billingType] ?? (billingType === 'UNDEFINED' ? null : PAYMENT_METHOD.OTHER)
}

export function chargeStatusOf(payment: Pick<AsaasPayment, 'status'>): Charge['status'] {
  return ASAAS_CHARGE_STATUS_MAP[payment.status ?? ''] ?? ASAAS_UNKNOWN_STATUS_FALLBACK
}

export function chargeBase(
  payment: Pick<AsaasPayment, 'id'> & Partial<AsaasPayment>,
  fallback: { kind: ChargeKind; amount: Money; reference: string },
): Pick<Charge, 'provider' | 'id' | 'kind' | 'status' | 'amount' | 'reference' | 'paymentMethod'> {
  return {
    provider: ASAAS_PROVIDER_NAME,
    id: payment.id,
    kind: fallback.kind,
    status: chargeStatusOf(payment),
    amount: toMoney(payment.value) ?? fallback.amount,
    reference: decodeExternalReference(payment.externalReference) ?? fallback.reference,
    paymentMethod:
      paymentMethodOf(payment.billingType) ?? (fallback.kind === CHARGE_KIND.PIX ? PAYMENT_METHOD.PIX : null),
  }
}
