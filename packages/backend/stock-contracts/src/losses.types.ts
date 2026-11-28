/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Categoria da perda e relatório de perdas e diferenças de inventário em dinheiro. Valor em centavos
 * inteiros; quantidade em texto decimal na unidade atual do insumo.
 */

import type { RecipeUnit } from '@adatechnology/recipe-contracts'

/** Conjunto fixo e genérico (qualquer produto). `count_difference` só nasce do inventário aplicado. */
export const LOSS_CATEGORY = {
  EXPIRED: 'expired',
  SPOILED: 'spoiled',
  DAMAGED: 'damaged',
  PREPARATION: 'preparation',
  THEFT: 'theft',
  UNEXPLAINED: 'unexplained',
  OTHER: 'other',
  COUNT_DIFFERENCE: 'count_difference',
} as const
export type LossCategory = (typeof LOSS_CATEGORY)[keyof typeof LOSS_CATEGORY]
export const LOSS_CATEGORIES = Object.values(LOSS_CATEGORY) as readonly LossCategory[]

/** As que uma perda manual pode ter (a diferença de contagem é do inventário). */
export const RECORDABLE_LOSS_CATEGORIES = LOSS_CATEGORIES.filter(
  (category) => category !== LOSS_CATEGORY.COUNT_DIFFERENCE,
) as readonly Exclude<LossCategory, 'count_difference'>[]
export type RecordableLossCategory = Exclude<LossCategory, 'count_difference'>

export const REPORT_BUCKET = { DAY: 'day', WEEK: 'week', MONTH: 'month' } as const
export type ReportBucket = (typeof REPORT_BUCKET)[keyof typeof REPORT_BUCKET]
export const REPORT_BUCKETS = Object.values(REPORT_BUCKET) as readonly ReportBucket[]

export const LOSS_REPORT_SORT = {
  VALUE: 'value',
  QUANTITY: 'quantity',
  INGREDIENT: 'ingredient',
  CATEGORY: 'category',
  MOVEMENTS: 'movements',
} as const
export type LossReportSort = (typeof LOSS_REPORT_SORT)[keyof typeof LOSS_REPORT_SORT]
export const LOSS_REPORT_SORTS = Object.values(LOSS_REPORT_SORT) as readonly LossReportSort[]

/** De onde veio o valor: custo do lote, custo do insumo no cadastro, ou nenhum (sem custo conhecido). */
export const VALUATION_SOURCE = { BATCH: 'batch', INGREDIENT: 'ingredient', NONE: 'none' } as const
export type ValuationSource = (typeof VALUATION_SOURCE)[keyof typeof VALUATION_SOURCE]

export type LossReportRow = {
  readonly ingredientId: string
  readonly ingredientName: string | null
  readonly category: LossCategory
  readonly unit: RecipeUnit
  /** Líquido: positivo = saiu (perda); negativo = sobrou na contagem. */
  readonly quantity: string
  readonly valueCents: number
  readonly movementCount: number
  /** Movimentos sem custo conhecido (nem no lote, nem no insumo): entram com valor zero. */
  readonly unvaluedMovementCount: number
}

export type LossReportCategoryTotal = {
  readonly category: LossCategory
  readonly valueCents: number
  readonly movementCount: number
}

export type LossReportPoint = {
  /** Início do período no fuso do relatório: `aaaa-mm-dd` (semana começa na segunda; mês no dia 1). */
  readonly bucket: string
  readonly valueCents: number
  readonly movementCount: number
}

export type LossReport = {
  readonly period: {
    readonly from: string
    readonly to: string
    readonly timeZone: string
    readonly bucket: ReportBucket
  }
  readonly totals: {
    readonly valueCents: number
    readonly movementCount: number
    readonly unvaluedMovementCount: number
    readonly byCategory: readonly LossReportCategoryTotal[]
  }
  readonly series: readonly LossReportPoint[]
  readonly rows: readonly LossReportRow[]
  readonly pagination: {
    readonly total: number
    readonly page: number
    readonly pageSize: number
    readonly totalPages: number
  }
}

export type WrittenOffBatch = {
  readonly batchId: string
  readonly ingredientId: string
  readonly ingredientName: string | null
  readonly batchCode: string
  readonly unit: RecipeUnit
  readonly quantity: string
  readonly expiresAt: string
  readonly valueCents: number
  readonly valuationSource: ValuationSource
}

export type WriteOffExpiredResult = {
  readonly writtenOff: readonly WrittenOffBatch[]
  /** Já baixados antes (idempotência): não geram movimento de novo. */
  readonly alreadyWrittenOff: number
  /** Ainda há vencidos além do limite desta rodada: chame de novo. */
  readonly hasMore: boolean
}

export type BatchesWrittenOffEvent = {
  readonly companyId: string
  readonly actorId?: string
  /** `true` quando veio do job diário (`autoWriteOffExpired`). */
  readonly automatic: boolean
  readonly batches: readonly WrittenOffBatch[]
}
