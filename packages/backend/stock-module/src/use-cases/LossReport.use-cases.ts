/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Relatório de perdas e diferenças de inventário em dinheiro: por período, categoria e insumo, com série por dia,
 * semana ou mês. O banco agrupa (poucas linhas); o módulo valora, porque o custo de referência do insumo vem do
 * catálogo do host. Regra de valor em `shared/valuation.ts`.
 */

import {
  add,
  compare as compareDecimals,
  convertQuantity,
  formatDecimal,
  parseDecimal,
  toCents,
  ZERO,
  type Rational,
  type RecipeUnit,
} from '@adatechnology/recipe-contracts'
import {
  LOSS_CATEGORY,
  LOSS_REPORT_SORT,
  listBuckets,
  localDateIn,
  bucketOfLocalDate,
  StockReportRangeTooLongError,
  STOCK_LIMITS,
  VALUATION_SOURCE,
  type LossCategory,
  type LossReport,
  type LossReportQuery,
  type LossReportRow,
  type StockIngredient,
} from '@adatechnology/stock-contracts'

import { assertStockEnabled, loadIngredients } from '../shared/stockContext'
import { analyticsStore } from '../shared/supplierContext'
import { valueQuantity } from '../shared/valuation'
import type { LossGroupRow, StockDependencies } from './stockModule.types'

const DAY_MS = 86_400_000
const DEFAULT_REPORT_DAYS = 30
const DEFAULT_TIME_ZONE = 'UTC'

type RowAccumulator = {
  ingredientId: string
  category: LossCategory
  unit: string
  quantity: Rational
  value: Rational
  movementCount: number
  unvaluedMovementCount: number
}

function rowUnit(group: LossGroupRow, ingredient: StockIngredient | undefined): string {
  return ingredient?.unit ?? group.unit
}

function addGroup(params: {
  readonly rows: Map<string, RowAccumulator>
  readonly group: LossGroupRow
  readonly ingredient: StockIngredient | undefined
  readonly value: Rational
  readonly isUnvalued: boolean
}): void {
  const { group } = params
  const category = group.category ?? LOSS_CATEGORY.OTHER
  const key = `${group.ingredientId}|${category}`
  const row = params.rows.get(key) ?? {
    ingredientId: group.ingredientId,
    category,
    unit: rowUnit(group, params.ingredient),
    quantity: ZERO,
    value: ZERO,
    movementCount: 0,
    unvaluedMovementCount: 0,
  }
  const quantity = convertQuantity({
    quantity: parseDecimal(group.quantity),
    from: group.unit as RecipeUnit,
    to: row.unit as RecipeUnit,
  })
  // Unidade que não converte (insumo mudou de dimensão): o valor entra, a quantidade não se mistura.
  if (quantity) row.quantity = add(row.quantity, quantity)
  row.value = add(row.value, params.value)
  row.movementCount += group.movementCount
  if (params.isUnvalued) row.unvaluedMovementCount += group.movementCount
  params.rows.set(key, row)
}

function compareRows(sort: LossReportQuery['sort']): (left: LossReportRow, right: LossReportRow) => number {
  if (sort === LOSS_REPORT_SORT.QUANTITY)
    return (left, right) => compareDecimals(parseDecimal(left.quantity), parseDecimal(right.quantity))
  if (sort === LOSS_REPORT_SORT.INGREDIENT)
    return (left, right) =>
      (left.ingredientName ?? left.ingredientId).localeCompare(right.ingredientName ?? right.ingredientId)
  if (sort === LOSS_REPORT_SORT.CATEGORY) return (left, right) => left.category.localeCompare(right.category)
  if (sort === LOSS_REPORT_SORT.MOVEMENTS) return (left, right) => left.movementCount - right.movementCount
  return (left, right) => left.valueCents - right.valueCents
}

function totalsByCategory(rows: readonly LossReportRow[]): LossReport['totals']['byCategory'] {
  const byCategory = new Map<LossCategory, { valueCents: number; movementCount: number }>()
  for (const row of rows) {
    const total = byCategory.get(row.category) ?? { valueCents: 0, movementCount: 0 }
    byCategory.set(row.category, {
      valueCents: total.valueCents + row.valueCents,
      movementCount: total.movementCount + row.movementCount,
    })
  }
  return [...byCategory]
    .map(([category, total]) => ({ category, ...total }))
    .sort((left, right) => right.valueCents - left.valueCents)
}

/** Todo período do intervalo aparece, com zero quando não houve perda (a tendência não pula buraco). */
function fillSeries(params: {
  readonly series: ReadonlyMap<string, { readonly value: Rational; readonly movementCount: number }>
  readonly from: Date
  readonly to: Date
  readonly timeZone: string
  readonly bucket: LossReportQuery['bucket']
}): LossReport['series'] {
  const lastInstant = new Date(Math.max(params.from.getTime(), params.to.getTime() - 1))
  const buckets = listBuckets({
    fromLocalDate: localDateIn({ instant: params.from, timeZone: params.timeZone }),
    toLocalDate: localDateIn({ instant: lastInstant, timeZone: params.timeZone }),
    bucket: params.bucket,
  })
  return buckets.map((bucket) => {
    const point = params.series.get(bucket)
    return { bucket, valueCents: point ? toCents(point.value) : 0, movementCount: point?.movementCount ?? 0 }
  })
}

function resolvePeriod(params: { readonly query: LossReportQuery; readonly now: Date }): { from: Date; to: Date } {
  // `to` é exclusivo; o padrão inclui o que acabou de acontecer.
  const to = params.query.to ? new Date(params.query.to) : new Date(params.now.getTime() + 1)
  const from = params.query.from ? new Date(params.query.from) : new Date(to.getTime() - DEFAULT_REPORT_DAYS * DAY_MS)
  if (to.getTime() - from.getTime() > STOCK_LIMITS.REPORT_DAYS * DAY_MS)
    throw new StockReportRangeTooLongError(STOCK_LIMITS.REPORT_DAYS)
  return { from, to }
}

export class GetLossReportUseCase {
  constructor(private readonly dependencies: StockDependencies) {}

  async execute(params: { readonly companyId: string; readonly query: LossReportQuery }): Promise<LossReport> {
    const { dependencies } = this
    const { query } = params
    await assertStockEnabled(dependencies, params.companyId)
    const { from, to } = resolvePeriod({ query, now: dependencies.clock.now() })
    const timeZone = query.timeZone ?? dependencies.config.reportTimeZone ?? DEFAULT_TIME_ZONE
    const groups = await analyticsStore(dependencies).lossGroups({
      companyId: params.companyId,
      from,
      to,
      timeZone,
      ...(query.category?.length ? { categories: query.category } : {}),
      ...(query.ingredientId ? { ingredientId: query.ingredientId } : {}),
    })
    const ingredients = await loadIngredients({
      dependencies,
      companyId: params.companyId,
      ingredientIds: groups.map((group) => group.ingredientId),
    })

    const rows = new Map<string, RowAccumulator>()
    const series = new Map<string, { value: Rational; movementCount: number }>()
    for (const group of groups) {
      const ingredient = ingredients.get(group.ingredientId)
      const valuation = valueQuantity({
        quantity: parseDecimal(group.quantity),
        unit: group.unit,
        batchCostPerUnit: group.batchCostPerUnit,
        batchUnit: group.batchUnit,
        ingredient,
      })
      const isUnvalued = valuation.source === VALUATION_SOURCE.NONE
      addGroup({ rows, group, ingredient, value: valuation.value, isUnvalued })
      const bucket = bucketOfLocalDate({ localDate: group.localDate, bucket: query.bucket })
      const point = series.get(bucket) ?? { value: ZERO, movementCount: 0 }
      series.set(bucket, {
        value: add(point.value, valuation.value),
        movementCount: point.movementCount + group.movementCount,
      })
    }

    const reportRows: LossReportRow[] = [...rows.values()].map((row) => ({
      ingredientId: row.ingredientId,
      ingredientName: ingredients.get(row.ingredientId)?.name ?? null,
      category: row.category,
      unit: row.unit as RecipeUnit,
      quantity: formatDecimal(row.quantity),
      valueCents: toCents(row.value),
      movementCount: row.movementCount,
      unvaluedMovementCount: row.unvaluedMovementCount,
    }))
    const direction = query.order === 'asc' ? 1 : -1
    const compare = compareRows(query.sort)
    reportRows.sort(
      (left, right) => direction * compare(left, right) || left.ingredientId.localeCompare(right.ingredientId),
    )

    const start = (query.page - 1) * query.pageSize
    return {
      period: { from: from.toISOString(), to: to.toISOString(), timeZone, bucket: query.bucket },
      totals: {
        // Soma das linhas já arredondadas: o total bate com o que a tabela mostra.
        valueCents: reportRows.reduce((sum, row) => sum + row.valueCents, 0),
        movementCount: reportRows.reduce((sum, row) => sum + row.movementCount, 0),
        unvaluedMovementCount: reportRows.reduce((sum, row) => sum + row.unvaluedMovementCount, 0),
        byCategory: totalsByCategory(reportRows),
      },
      series: fillSeries({ series, from, to, timeZone, bucket: query.bucket }),
      rows: reportRows.slice(start, start + query.pageSize),
      pagination: {
        total: reportRows.length,
        page: query.page,
        pageSize: query.pageSize,
        totalPages: Math.max(1, Math.ceil(reportRows.length / query.pageSize)),
      },
    }
  }
}
