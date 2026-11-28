/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Totais do pedido e da nota, rateio de frete e desconto e progresso do recebimento.
 */

import {
  divide,
  formatDecimal,
  multiply,
  parseDecimal,
  rational,
  subtract,
  ZERO,
  type Rational,
} from '@adatechnology/recipe-contracts'

import { DIVERGENCE, ORDER_STATUS, type Divergence, type OrderStatus } from '../purchase.types'
import { centsOf, clampToZero, compare, fromCentsBig, lineTotal, money, quantityText, sum } from './money'

export type PricedLine = { readonly quantity: string; readonly unitPrice: string }

export type Totals = {
  readonly subtotal: string
  readonly freight: string
  readonly discount: string
  readonly total: string
}

/** Desconto maior que subtotal + frete não deixa total negativo (fica zero). */
export function computeTotals(params: {
  readonly lines: readonly PricedLine[]
  readonly freight?: string
  readonly discount?: string
}): Totals {
  const subtotal = sum(params.lines.map((line) => lineTotal(line.quantity, line.unitPrice)))
  const freight = parseDecimal(params.freight ?? '0')
  const discount = parseDecimal(params.discount ?? '0')
  const total = clampToZero(subtract(add2(subtotal, freight), discount))
  return { subtotal: money(subtotal), freight: money(freight), discount: money(discount), total: money(total) }
}

function add2(left: Rational, right: Rational): Rational {
  return sum([left, right])
}

/**
 * Frete menos desconto distribuído pelas linhas na proporção do valor de cada uma, em centavos exatos: a soma do
 * rateio é igual ao líquido (o resto vai para as maiores frações, maior resto). Devolve o valor rateado por linha.
 */
export function allocateExtras(params: {
  readonly lineTotals: readonly string[]
  readonly freight: string
  readonly discount: string
}): string[] {
  const totals = params.lineTotals.map((value) => centsOf(parseDecimal(value)))
  const base = totals.reduce((acc, value) => acc + value, 0n)
  const net = centsOf(parseDecimal(params.freight)) - centsOf(parseDecimal(params.discount))
  if (totals.length === 0) return []
  if (base === 0n || net === 0n) {
    // Sem valor para ponderar: divide igual entre as linhas.
    if (net === 0n) return totals.map(() => '0.00')
    return splitEvenly(net, totals.length).map((cents) => money(fromCentsBig(cents)))
  }
  const sign = net < 0n ? -1n : 1n
  const absolute = net * sign
  const shares = totals.map((value, index) => {
    const exact = absolute * value
    return { index, floor: exact / base, remainder: exact % base }
  })
  let left = absolute - shares.reduce((acc, share) => acc + share.floor, 0n)
  const byRemainder = [...shares].sort((a, b) =>
    b.remainder > a.remainder ? 1 : b.remainder < a.remainder ? -1 : a.index - b.index,
  )
  const extra = new Map<number, bigint>()
  for (const share of byRemainder) {
    if (left <= 0n) break
    extra.set(share.index, 1n)
    left -= 1n
  }
  return shares.map((share) => money(fromCentsBig((share.floor + (extra.get(share.index) ?? 0n)) * sign)))
}

function splitEvenly(cents: bigint, parts: number): bigint[] {
  const count = BigInt(parts)
  const sign = cents < 0n ? -1n : 1n
  const absolute = cents * sign
  const base = absolute / count
  const rest = absolute % count
  return Array.from({ length: parts }, (_, index) => (base + (BigInt(index) < rest ? 1n : 0n)) * sign)
}

/**
 * Custo por unidade de estoque: (valor da linha + rateio) ÷ (quantidade × unidades por compra). 4 casas.
 * `null` quando a quantidade em estoque é zero.
 */
export function landedUnitCost(params: {
  readonly lineTotal: string
  readonly allocated: string
  readonly quantity: string
  readonly unitsPerPurchase: string
}): string | null {
  const stockQuantity = multiply(parseDecimal(params.quantity), parseDecimal(params.unitsPerPurchase))
  if (compare(stockQuantity, ZERO) <= 0) return null
  const value = clampToZero(sum([parseDecimal(params.lineTotal), parseDecimal(params.allocated)]))
  return formatDecimal(divide(value, stockQuantity))
}

/** Quantidade em unidade de estoque (`2 cx × 12` = `24`). */
export function toStockQuantity(quantity: string, unitsPerPurchase: string): string {
  return quantityText(multiply(parseDecimal(quantity), parseDecimal(unitsPerPurchase)))
}

export function pendingQuantity(params: {
  readonly quantity: string
  readonly receivedQuantity: string
  readonly canceledQuantity: string
}): string {
  const pending = subtract(
    subtract(parseDecimal(params.quantity), parseDecimal(params.receivedQuantity)),
    parseDecimal(params.canceledQuantity),
  )
  return quantityText(clampToZero(pending))
}

/** Status depois de um recebimento: tudo chegou (ou foi encerrado) = `received`. */
export function statusAfterReceipt(
  lines: readonly { readonly quantity: string; readonly receivedQuantity: string; readonly canceledQuantity: string }[],
): OrderStatus {
  const anyPending = lines.some((line) => compare(parseDecimal(pendingQuantity(line)), ZERO) > 0)
  return anyPending ? ORDER_STATUS.PARTIALLY_RECEIVED : ORDER_STATUS.RECEIVED
}

/** Diferença entre o pedido e o que chegou. Tolerância de preço em centavos (padrão: zero). */
export function divergenceOf(params: {
  readonly pendingQuantity: string | null
  readonly receivedQuantity: string
  readonly orderedPrice: string | null
  readonly receivedPrice: string
  readonly priceToleranceCents?: bigint
}): Divergence {
  const quantity =
    params.pendingQuantity !== null &&
    compare(parseDecimal(params.receivedQuantity), parseDecimal(params.pendingQuantity)) > 0
  const tolerance = params.priceToleranceCents ?? 0n
  let price = false
  if (params.orderedPrice !== null) {
    const ordered = parseDecimal(params.orderedPrice)
    const received = parseDecimal(params.receivedPrice)
    const delta = centsOf(subtract(received, ordered))
    price = (delta < 0n ? -delta : delta) > tolerance
  }
  if (quantity && price) return DIVERGENCE.BOTH
  if (quantity) return DIVERGENCE.QUANTITY
  if (price) return DIVERGENCE.PRICE
  return DIVERGENCE.NONE
}

/** Média ponderada pela quantidade (custo × quantidade ÷ quantidade). `null` sem nada para ponderar. */
export function weightedAverageCost(
  points: readonly { readonly cost: string; readonly quantity: string }[],
): string | null {
  const weight = sum(points.map((point) => parseDecimal(point.quantity)))
  if (compare(weight, ZERO) <= 0) return null
  const value = sum(points.map((point) => multiply(parseDecimal(point.cost), parseDecimal(point.quantity))))
  return formatDecimal(divide(value, weight))
}

export const UNIT_FACTOR_ONE = formatDecimal(rational(1n))
