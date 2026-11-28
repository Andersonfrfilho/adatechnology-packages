/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Contas de pedido e nota sobre a aritmética exata do `recipe-contracts`: nada de ponto flutuante. Linha e total
 * fecham em centavos (meio para cima); custo por unidade de estoque fica com 4 casas.
 */

import {
  add,
  compare,
  divide,
  formatDecimal,
  multiply,
  parseDecimal,
  rational,
  roundToScale,
  subtract,
  ZERO,
  type Rational,
} from '@adatechnology/recipe-contracts'

export const MONEY_SCALE = 2

export function money(value: Rational): string {
  return formatDecimal(value, MONEY_SCALE)
}

export function quantityText(value: Rational): string {
  return formatDecimal(value)
}

export function sum(values: readonly Rational[]): Rational {
  return values.reduce((total, value) => add(total, value), ZERO)
}

/** `quantity × unitPrice` em centavos (a linha mostrada ao fornecedor). */
export function lineTotal(quantity: string, unitPrice: string): Rational {
  return parseDecimal(money(multiply(parseDecimal(quantity), parseDecimal(unitPrice))))
}

/** Centavos exatos (arredonda meio para cima antes). */
export function centsOf(value: Rational): bigint {
  const rounded = roundToScale(value, MONEY_SCALE)
  return (rounded.numerator * 100n) / rounded.denominator
}

export function fromCentsBig(cents: bigint): Rational {
  return rational(cents, 100n)
}

export function isNegative(value: Rational): boolean {
  return compare(value, ZERO) < 0
}

export function clampToZero(value: Rational): Rational {
  return isNegative(value) ? ZERO : value
}

export { add, compare, divide, multiply, parseDecimal, subtract, ZERO }
export type { Rational }
