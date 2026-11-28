/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Baixa de lote vencido como perda (`expired`): o saldo inteiro do lote sai, uma vez. A chave
 * `batch-write-off:<lote>` entra em `stock.deductions` na mesma transação, então retry, clique duplo e o job diário
 * rodando junto com a ação manual baixam uma vez só.
 */

import { parseDecimal, toCents, type RecipeUnit } from '@adatechnology/recipe-contracts'
import {
  LOSS_CATEGORY,
  MOVEMENT_KIND,
  StockBatchNotExpiredError,
  StockBatchNotFoundError,
  type StockIngredient,
  type WriteOffExpiredData,
  type WriteOffExpiredResult,
  type WrittenOffBatch,
} from '@adatechnology/stock-contracts'

import type { BatchRow } from '../schema/schema'
import { actor, type ActorParams } from '../shared/actor'
import { runHook } from '../shared/runHook'
import { assertStockEnabled, loadIngredients, notifyAfterCommit } from '../shared/stockContext'
import { applyLedgerChange, type LedgerResult } from '../shared/stockLedger'
import { analyticsStore } from '../shared/supplierContext'
import { inIngredientUnit } from '../shared/toContract'
import { valueQuantity } from '../shared/valuation'
import type { StockDependencies } from './stockModule.types'

const WRITE_OFF_LIMIT = 200
const AUTOMATIC_REASON = 'Baixa automática de lote vencido'
const MANUAL_REASON = 'Baixa de lote vencido'

export function writeOffSourceKey(batchId: string): string {
  return `batch-write-off:${batchId}`
}

type BatchOutcome =
  | { readonly kind: 'written'; readonly batch: BatchRow; readonly result: LedgerResult }
  | { readonly kind: 'already' }
  | { readonly kind: 'skipped' }

const isExpired = (batch: BatchRow, now: Date) => batch.expiresAt !== null && batch.expiresAt.getTime() <= now.getTime()

/** Uma transação por lote: trava o nível antes do lote (a mesma ordem da baixa por pedido, sem deadlock). */
async function writeOffOne(params: {
  readonly dependencies: StockDependencies
  readonly companyId: string
  readonly actorId: string | null
  readonly batch: BatchRow
  readonly automatic: boolean
  readonly strict: boolean
  readonly now: Date
}): Promise<BatchOutcome> {
  const { dependencies, companyId, now } = params
  return dependencies.persistence.stock.transaction(async (transaction): Promise<BatchOutcome> => {
    const levels = await transaction.lockLevels({
      companyId,
      ingredients: [{ id: params.batch.ingredientId, unit: params.batch.unit as RecipeUnit }],
      now,
    })
    const level = levels.get(params.batch.ingredientId)
    const batch = await transaction.lockBatch({ companyId, id: params.batch.id })
    if (!level || !batch) throw new StockBatchNotFoundError(params.batch.id)
    if (batch.writtenOffAt) return { kind: 'already' }
    if (!isExpired(batch, now)) {
      if (params.strict) throw new StockBatchNotExpiredError(batch.id)
      return { kind: 'skipped' }
    }
    const remaining = parseDecimal(batch.remainingQuantity)
    if (remaining.numerator <= 0n) return { kind: 'skipped' }
    if (!(await transaction.claimSourceKey({ companyId, sourceKey: writeOffSourceKey(batch.id), now })))
      return { kind: 'already' }
    const result = await applyLedgerChange({
      transaction,
      level,
      change: {
        companyId,
        ingredientId: batch.ingredientId,
        delta: { numerator: -remaining.numerator, denominator: remaining.denominator },
        unit: batch.unit as RecipeUnit,
        kind: MOVEMENT_KIND.LOSS,
        reason: params.automatic ? AUTOMATIC_REASON : MANUAL_REASON,
        actorId: params.actorId,
        sourceKey: writeOffSourceKey(batch.id),
        batch: { mode: 'specific', batchId: batch.id },
        now,
        category: LOSS_CATEGORY.EXPIRED,
      },
    })
    await transaction.markBatchWrittenOff?.({ id: batch.id, now })
    return { kind: 'written', batch, result }
  })
}

function toWrittenOff(batch: BatchRow, ingredient: StockIngredient | undefined): WrittenOffBatch {
  const valuation = valueQuantity({
    quantity: parseDecimal(batch.remainingQuantity),
    unit: batch.unit,
    batchCostPerUnit: batch.costPerUnit,
    batchUnit: batch.unit,
    ingredient,
  })
  const quantity = inIngredientUnit({
    value: batch.remainingQuantity,
    from: batch.unit,
    ...(ingredient ? { ingredient } : {}),
  })
  return {
    batchId: batch.id,
    ingredientId: batch.ingredientId,
    ingredientName: ingredient?.name ?? null,
    batchCode: batch.batchCode,
    unit: quantity.unit,
    quantity: quantity.value,
    expiresAt: batch.expiresAt?.toISOString() ?? '',
    valueCents: toCents(valuation.value),
    valuationSource: valuation.source,
  }
}

/** Baixa os lotes dados (já vencidos ou o único pedido) e avisa depois do commit. */
export async function writeOffBatches(params: {
  readonly dependencies: StockDependencies
  readonly actor: ActorParams
  readonly batches: readonly BatchRow[]
  readonly automatic: boolean
  readonly strict: boolean
}): Promise<Omit<WriteOffExpiredResult, 'hasMore'>> {
  const { dependencies } = params
  const companyId = params.actor.companyId
  const now = dependencies.clock.now()
  const outcomes: BatchOutcome[] = []
  // Sequencial de propósito: cada lote é a sua transação, e dois do mesmo insumo esperariam a mesma trava.
  for (const batch of params.batches)
    outcomes.push(
      await writeOffOne({
        dependencies,
        companyId,
        actorId: params.actor.actorId ?? null,
        batch,
        automatic: params.automatic,
        strict: params.strict,
        now,
      }),
    )
  const written = outcomes.flatMap((outcome) => (outcome.kind === 'written' ? [outcome] : []))
  const ingredients = await loadIngredients({
    dependencies,
    companyId,
    ingredientIds: written.map((outcome) => outcome.batch.ingredientId),
  })
  const writtenOff = written.map((outcome) => toWrittenOff(outcome.batch, ingredients.get(outcome.batch.ingredientId)))
  await notifyAfterCommit({
    dependencies,
    actor: params.actor,
    results: written.map((outcome) => outcome.result),
    kinds: [MOVEMENT_KIND.LOSS],
  })
  if (writtenOff.length > 0)
    await runHook({
      name: 'onBatchesWrittenOff',
      logger: dependencies.logger,
      meta: { companyId, batches: writtenOff.length },
      run: () =>
        dependencies.hooks?.onBatchesWrittenOff?.({
          ...actor(params.actor),
          automatic: params.automatic,
          batches: writtenOff,
        }),
    })
  return { writtenOff, alreadyWrittenOff: outcomes.filter((outcome) => outcome.kind === 'already').length }
}

/** Lotes vencidos com saldo da empresa, os que venceram antes primeiro. */
export async function findExpiredBatches(params: {
  readonly dependencies: StockDependencies
  readonly companyId: string
}): Promise<{ readonly rows: readonly BatchRow[]; readonly hasMore: boolean }> {
  const page = await params.dependencies.persistence.stock.listBatches({
    companyId: params.companyId,
    onlyWithRemaining: true,
    expiresBefore: params.dependencies.clock.now(),
    page: 1,
    pageSize: WRITE_OFF_LIMIT,
  })
  return { rows: page.rows, hasMore: page.total > page.rows.length }
}

export class WriteOffExpiredBatchesUseCase {
  constructor(private readonly dependencies: StockDependencies) {}

  async execute(params: ActorParams & { readonly input: WriteOffExpiredData }): Promise<WriteOffExpiredResult> {
    const { dependencies } = this
    await assertStockEnabled(dependencies, params.companyId)
    if (params.input.batchId) {
      const batch = await analyticsStore(dependencies).findBatch({
        companyId: params.companyId,
        id: params.input.batchId,
      })
      if (!batch) throw new StockBatchNotFoundError(params.input.batchId)
      const result = await writeOffBatches({
        dependencies,
        actor: params,
        batches: [batch],
        automatic: false,
        strict: true,
      })
      return { ...result, hasMore: false }
    }
    const expired = await findExpiredBatches({ dependencies, companyId: params.companyId })
    const result = await writeOffBatches({
      dependencies,
      actor: params,
      batches: expired.rows,
      automatic: false,
      strict: false,
    })
    return { ...result, hasMore: expired.hasMore }
  }
}
