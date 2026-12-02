/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { ChargeValidationError } from './charge.errors'

export function assertNonEmpty(value: string | undefined, field: string): void {
  if (value === undefined || value.trim() === '') throw new ChargeValidationError(`${field} é obrigatório`)
}

export function assertMoney(amount: { readonly cents: number; readonly currency: string }): void {
  if (!Number.isSafeInteger(amount.cents) || amount.cents <= 0) {
    throw new ChargeValidationError('o valor precisa ser um inteiro positivo, em centavos')
  }
  if (!/^[A-Z]{3}$/.test(amount.currency)) throw new ChargeValidationError('moeda deve ser ISO 4217 (BRL)')
}

export function truncateError(error: unknown, max: number): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.slice(0, max)
}
