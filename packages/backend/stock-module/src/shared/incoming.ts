/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * "A caminho" e "previsto" nos níveis (0.3+), só com `IncomingSupplyPort`. Falha da porta não derruba a leitura do
 * saldo: loga e devolve o nível sem os campos novos.
 */

import { add, convertQuantity, formatDecimal, parseDecimal } from '@adatechnology/recipe-contracts'
import type { StockLevelView } from '@adatechnology/stock-contracts'

import type { StockDependencies } from '../use-cases/stockModule.types'

export async function withIncoming(
  dependencies: StockDependencies,
  companyId: string,
  views: readonly StockLevelView[],
): Promise<StockLevelView[]> {
  const port = dependencies.incoming
  if (!port || views.length === 0) return [...views]
  let rows: Awaited<ReturnType<typeof port.getIncoming>>
  try {
    rows = await port.getIncoming({ companyId, ingredientIds: views.map((view) => view.ingredientId) })
  } catch (error) {
    dependencies.logger?.warn('stock: porta de "a caminho" falhou', {
      companyId,
      error: error instanceof Error ? error.name : 'unknown',
    })
    return [...views]
  }
  const byIngredient = new Map(rows.map((row) => [row.ingredientId, row]))
  return views.map((view) => {
    const row = byIngredient.get(view.ingredientId)
    const converted = row
      ? convertQuantity({ quantity: parseDecimal(row.quantity), from: row.unit, to: view.unit })
      : undefined
    const incoming = converted ?? parseDecimal('0')
    return {
      ...view,
      incomingQuantity: formatDecimal(incoming),
      projectedQuantity: formatDecimal(add(parseDecimal(view.quantity), incoming)),
      nextExpectedAt: row?.nextExpectedAt ?? null,
    }
  })
}
