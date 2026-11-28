/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Valor de uma quantidade que saiu do estoque: custo do lote quando o movimento tem lote com custo; senão o custo de
 * referência do insumo (`costPerUnit` do catálogo, ex.: `recipe-module`); senão zero, contado como "sem custo".
 * Conta exata em racional; o arredondamento para centavos é só na saída.
 */

import {
  convertQuantity,
  multiply,
  parseDecimal,
  ZERO,
  type Rational,
  type RecipeUnit,
} from '@adatechnology/recipe-contracts'
import { VALUATION_SOURCE, type StockIngredient, type ValuationSource } from '@adatechnology/stock-contracts'

export type Valuation = { readonly value: Rational; readonly source: ValuationSource }

function costTimes(params: {
  readonly quantity: Rational
  readonly from: RecipeUnit
  readonly costUnit: RecipeUnit
  readonly costPerUnit: string
}): Rational | undefined {
  const converted = convertQuantity({ quantity: params.quantity, from: params.from, to: params.costUnit })
  return converted ? multiply(converted, parseDecimal(params.costPerUnit)) : undefined
}

export function valueQuantity(params: {
  readonly quantity: Rational
  readonly unit: string
  readonly batchCostPerUnit: string | null
  readonly batchUnit: string | null
  readonly ingredient: StockIngredient | undefined
}): Valuation {
  const from = params.unit as RecipeUnit
  if (params.batchCostPerUnit !== null && params.batchUnit !== null) {
    const value = costTimes({
      quantity: params.quantity,
      from,
      costUnit: params.batchUnit as RecipeUnit,
      costPerUnit: params.batchCostPerUnit,
    })
    if (value) return { value, source: VALUATION_SOURCE.BATCH }
  }
  const ingredientCost = params.ingredient?.costPerUnit
  if (params.ingredient && ingredientCost !== undefined && ingredientCost !== null) {
    const value = costTimes({
      quantity: params.quantity,
      from,
      costUnit: params.ingredient.unit,
      costPerUnit: ingredientCost,
    })
    if (value) return { value, source: VALUATION_SOURCE.INGREDIENT }
  }
  return { value: ZERO, source: VALUATION_SOURCE.NONE }
}
