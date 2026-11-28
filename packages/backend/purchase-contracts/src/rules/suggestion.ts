/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Sugestão de pedido: falta = max(necessidade − saldo, mínimo − saldo) − a caminho. A falta vira unidades de compra
 * do fornecedor preferido, arredondadas para cima (não se compra meia caixa), e o resultado é agrupado por fornecedor.
 */

import {
  divide,
  maximum,
  multiply,
  parseDecimal,
  ROUNDING,
  roundToScale,
  subtract,
  ZERO,
  type RecipeUnit,
} from '@adatechnology/recipe-contracts'

import type { SuggestionGroup, SuggestionLine } from '../purchase.types'
import { centsOf, clampToZero, compare, lineTotal, money, quantityText, sum } from './money'

export type DemandRow = {
  readonly itemRef: string
  readonly itemName: string
  readonly stockUnit: RecipeUnit
  /** Necessidade prevista (ficha técnica × reservas/pedidos); `'0'` quando só o mínimo importa. */
  readonly neededQuantity: string
  readonly onHandQuantity: string | null
  readonly minimumQuantity: string | null
}

export type SuggestionSupplierItem = {
  readonly id: string
  readonly supplierId: string
  readonly itemRef: string | null
  readonly purchaseUnit: string
  readonly unitsPerPurchase: string
  readonly lastPrice: string | null
  readonly priority: number
  readonly isActive: boolean
}

export type SuggestionSupplier = {
  readonly id: string
  readonly name: string
  readonly minimumOrderAmount: string | null
  readonly isActive: boolean
}

export function shortageOf(row: DemandRow & { readonly incomingQuantity: string }): string {
  const onHand = clampToZero(parseDecimal(row.onHandQuantity ?? '0'))
  const byNeed = subtract(parseDecimal(row.neededQuantity), onHand)
  const byMinimum = row.minimumQuantity === null ? ZERO : subtract(parseDecimal(row.minimumQuantity), onHand)
  const raw = subtract(maximum(byNeed, byMinimum), parseDecimal(row.incomingQuantity))
  return quantityText(clampToZero(raw))
}

/** Unidades de compra para cobrir a falta: `ceil(falta ÷ unidadesPorCompra)`. */
export function packsFor(shortage: string, unitsPerPurchase: string): string {
  const packs = divide(parseDecimal(shortage), parseDecimal(unitsPerPurchase))
  return quantityText(roundToScale(packs, 0, ROUNDING.UP))
}

/** Empate de prioridade: o mais barato por unidade de estoque; sem preço vai por último. */
function comparePerStockUnit(left: SuggestionSupplierItem, right: SuggestionSupplierItem): number {
  if (left.lastPrice === null) return right.lastPrice === null ? 0 : 1
  if (right.lastPrice === null) return -1
  const leftCost = divide(parseDecimal(left.lastPrice), parseDecimal(left.unitsPerPurchase))
  const rightCost = divide(parseDecimal(right.lastPrice), parseDecimal(right.unitsPerPurchase))
  return compare(leftCost, rightCost)
}

export function buildSuggestion(params: {
  readonly demand: readonly DemandRow[]
  readonly incoming: ReadonlyMap<string, string>
  readonly supplierItems: readonly SuggestionSupplierItem[]
  readonly suppliers: ReadonlyMap<string, SuggestionSupplier>
  /** Só este fornecedor (sugestão para um pedido já aberto). */
  readonly supplierId?: string
}): SuggestionGroup[] {
  const groups = new Map<string | null, SuggestionLine[]>()
  for (const row of params.demand) {
    const incomingQuantity = params.incoming.get(row.itemRef) ?? '0'
    const shortage = shortageOf({ ...row, incomingQuantity })
    if (compare(parseDecimal(shortage), ZERO) <= 0) continue
    const candidates = params.supplierItems
      .filter(
        (item) =>
          item.itemRef === row.itemRef &&
          item.isActive &&
          params.suppliers.get(item.supplierId)?.isActive === true &&
          (params.supplierId === undefined || item.supplierId === params.supplierId),
      )
      .sort((left, right) => left.priority - right.priority || comparePerStockUnit(left, right))
    const chosen = candidates[0]
    if (!chosen && params.supplierId !== undefined) continue
    const suggested = chosen ? packsFor(shortage, chosen.unitsPerPurchase) : null
    const line: SuggestionLine = {
      itemRef: row.itemRef,
      itemName: row.itemName,
      stockUnit: row.stockUnit,
      neededQuantity: quantityText(parseDecimal(row.neededQuantity)),
      onHandQuantity: row.onHandQuantity === null ? null : quantityText(parseDecimal(row.onHandQuantity)),
      incomingQuantity: quantityText(parseDecimal(incomingQuantity)),
      minimumQuantity: row.minimumQuantity === null ? null : quantityText(parseDecimal(row.minimumQuantity)),
      shortageQuantity: shortage,
      supplierItemId: chosen?.id ?? null,
      purchaseUnit: chosen?.purchaseUnit ?? null,
      unitsPerPurchase: chosen ? quantityText(parseDecimal(chosen.unitsPerPurchase)) : null,
      suggestedQuantity: suggested,
      unitPrice: chosen?.lastPrice ? quantityText(parseDecimal(chosen.lastPrice)) : null,
      estimatedTotal: chosen?.lastPrice && suggested ? money(lineTotal(suggested, chosen.lastPrice)) : null,
    }
    const key = chosen?.supplierId ?? null
    groups.set(key, [...(groups.get(key) ?? []), line])
  }
  return [...groups.entries()]
    .map(([supplierId, lines]) => {
      const supplier = supplierId ? params.suppliers.get(supplierId) : undefined
      const estimated = sum(lines.map((line) => parseDecimal(line.estimatedTotal ?? '0')))
      const minimum = supplier?.minimumOrderAmount ? parseDecimal(supplier.minimumOrderAmount) : null
      return {
        supplierId,
        supplierName: supplier?.name ?? null,
        lines: lines.sort((a, b) => a.itemName.localeCompare(b.itemName, 'pt-BR')),
        estimatedTotal: money(estimated),
        belowMinimumOrder: minimum !== null && centsOf(estimated) < centsOf(minimum),
      }
    })
    .sort((left, right) => {
      if (left.supplierId === null) return 1
      if (right.supplierId === null) return -1
      return (left.supplierName ?? '').localeCompare(right.supplierName ?? '', 'pt-BR')
    })
}

/** Para mostrar a falta em unidade de compra na tela: `quantidade × unidadesPorCompra`. */
export function stockQuantityOf(quantity: string, unitsPerPurchase: string): string {
  return quantityText(multiply(parseDecimal(quantity), parseDecimal(unitsPerPurchase)))
}
