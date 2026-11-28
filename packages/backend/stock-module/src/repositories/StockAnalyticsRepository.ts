/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Leituras de relatório: o banco agrupa e soma (numeric exato), o módulo valora.
 */

import type { LossCategory } from '@adatechnology/stock-contracts'
import { and, count, desc, eq, gte, inArray, isNotNull, lt, sql, type SQL } from 'drizzle-orm'

import type { StockDatabase } from '../database.types'
import { batches, movements, type BatchRow } from '../schema/schema'
import type { LastPurchaseRow, LossGroupRow, Page, StockAnalyticsPort } from '../use-cases/stockModule.types'

const IS_LOSS = sql`(${movements.kind} = 'loss' or ${movements.category} is not null)`
const CATEGORY_OR_OTHER = sql`coalesce(${movements.category}, 'other')`

export class StockAnalyticsRepository implements StockAnalyticsPort {
  constructor(private readonly db: StockDatabase) {}

  async findBatch(params: { companyId: string; id: string }): Promise<BatchRow | undefined> {
    const [row] = await this.db
      .select()
      .from(batches)
      .where(and(eq(batches.companyId, params.companyId), eq(batches.id, params.id)))
    return row
  }

  async lossGroups(params: {
    companyId: string
    from: Date
    to: Date
    timeZone: string
    categories?: readonly LossCategory[]
    ingredientId?: string
  }): Promise<readonly LossGroupRow[]> {
    const conditions: SQL[] = [
      eq(movements.companyId, params.companyId),
      gte(movements.createdAt, params.from),
      lt(movements.createdAt, params.to),
      IS_LOSS,
    ]
    if (params.categories?.length) conditions.push(inArray(CATEGORY_OR_OTHER, [...params.categories]))
    if (params.ingredientId) conditions.push(eq(movements.ingredientId, params.ingredientId))
    // Fuso já validado no schema e passado como parâmetro, nunca concatenado.
    const localDate = sql<string>`to_char((${movements.createdAt} at time zone ${params.timeZone})::date, 'YYYY-MM-DD')`
    const rows = await this.db
      .select({
        ingredientId: movements.ingredientId,
        category: movements.category,
        unit: movements.unit,
        batchCostPerUnit: batches.costPerUnit,
        batchUnit: batches.unit,
        localDate,
        quantity: sql<string>`sum(-${movements.delta})::text`,
        movementCount: sql<number>`count(*)::int`,
      })
      .from(movements)
      .leftJoin(batches, eq(batches.id, movements.batchId))
      .where(and(...conditions))
      // Por posição: o mesmo parâmetro do fuso em select e group by viraria duas expressões diferentes.
      .groupBy(sql`1, 2, 3, 4, 5, 6`)
    return rows.map((row) => ({
      ...row,
      category: (row.category ?? null) as LossCategory | null,
      movementCount: Number(row.movementCount),
    }))
  }

  async lastPurchases(params: {
    companyId: string
    ingredientId?: string
    supplierId?: string
    page: number
    pageSize: number
  }): Promise<Page<LastPurchaseRow>> {
    const conditions: SQL[] = [
      eq(batches.companyId, params.companyId),
      isNotNull(batches.supplierId),
      isNotNull(batches.costPerUnit),
    ]
    if (params.ingredientId) conditions.push(eq(batches.ingredientId, params.ingredientId))
    if (params.supplierId) conditions.push(eq(batches.supplierId, params.supplierId))
    const latest = this.db
      .selectDistinctOn([batches.ingredientId, batches.supplierId], {
        ingredientId: batches.ingredientId,
        supplierId: batches.supplierId,
        batchId: sql<string>`${batches.id}`.as('batch_id'),
        costPerUnit: batches.costPerUnit,
        unit: batches.unit,
        receivedAt: batches.receivedAt,
      })
      .from(batches)
      .where(and(...conditions))
      .orderBy(batches.ingredientId, batches.supplierId, desc(batches.receivedAt), desc(batches.id))
      .as('latest')
    const [rows, totals] = await Promise.all([
      this.db
        .select()
        .from(latest)
        .orderBy(desc(latest.receivedAt), latest.ingredientId)
        .limit(params.pageSize)
        .offset((params.page - 1) * params.pageSize),
      this.db.select({ total: count() }).from(latest),
    ])
    return {
      rows: rows.map((row) => ({
        ingredientId: row.ingredientId,
        supplierId: row.supplierId as string,
        batchId: row.batchId,
        costPerUnit: row.costPerUnit as string,
        unit: row.unit,
        receivedAt: row.receivedAt,
      })),
      total: totals[0]?.total ?? 0,
    }
  }
}
