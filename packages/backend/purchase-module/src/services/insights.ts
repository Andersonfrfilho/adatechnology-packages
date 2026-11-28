/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Leituras que os outros módulos consomem: "a caminho" por item (o `IncomingSupplyPort` do estoque), custo por item
 * (último e médio, para a ficha técnica), histórico de preço e a sugestão de pedido.
 */

import { convertQuantity, formatDecimal, parseDecimal, type RecipeUnit } from '@adatechnology/recipe-contracts'
import {
  add,
  addDays,
  buildSuggestion,
  OPEN_ORDER_STATUSES,
  pendingQuantity,
  quantityText,
  toStockQuantity,
  weightedAverageCost,
  ZERO,
  type IncomingSupply,
  type ItemCost,
  type OrdersFromSuggestionData,
  type PriceHistoryQuery,
  type PricePoint,
  type PurchaseOrder,
  type PurchaseSuggestion,
  type SuggestionQuery,
} from '@adatechnology/purchase-contracts'
import { and, count, desc, eq, gte, inArray, isNotNull, lt, type SQL } from 'drizzle-orm'

import { orderLines, orders, receiptLines, receipts, supplierItems, suppliers } from '../schema/schema'
import { assertEnabled, paginated, today, type Actor, type PurchaseDependencies } from '../shared/context'
import type { OrderService } from './orders'

export function createInsightService(dependencies: PurchaseDependencies, orderService: () => OrderService) {
  const { db } = dependencies

  async function incoming(params: {
    readonly companyId: string
    readonly itemRefs: readonly string[]
  }): Promise<IncomingSupply[]> {
    await assertEnabled(dependencies, params.companyId)
    const refs = [...new Set(params.itemRefs)]
    if (refs.length === 0) return []
    const rows = await db
      .select({ line: orderLines, expectedAt: orders.expectedAt })
      .from(orderLines)
      .innerJoin(orders, eq(orders.id, orderLines.orderId))
      .where(
        and(
          eq(orderLines.companyId, params.companyId),
          inArray(orderLines.itemRef, refs),
          isNotNull(orderLines.stockUnit),
          inArray(orders.status, [...OPEN_ORDER_STATUSES]),
        ),
      )
    const byItem = new Map<
      string,
      { quantity: ReturnType<typeof parseDecimal>; unit: RecipeUnit; orders: Set<string>; next: string | null }
    >()
    for (const { line, expectedAt } of rows) {
      const pending = parseDecimal(toStockQuantity(pendingQuantity(line), line.unitsPerPurchase))
      if (pending.numerator === 0n) continue
      const ref = line.itemRef as string
      const unit = line.stockUnit as RecipeUnit
      const current = byItem.get(ref) ?? { quantity: ZERO, unit, orders: new Set<string>(), next: null }
      // Linhas do mesmo item em unidades compatíveis (g e kg) somam na unidade da primeira.
      const converted = convertQuantity({ quantity: pending, from: unit, to: current.unit }) ?? pending
      current.quantity = add(current.quantity, converted)
      current.orders.add(line.orderId)
      if (expectedAt && (current.next === null || expectedAt < current.next)) current.next = expectedAt
      byItem.set(ref, current)
    }
    return [...byItem.entries()].map(([itemRef, value]) => ({
      itemRef,
      quantity: quantityText(value.quantity),
      unit: value.unit,
      orderCount: value.orders.size,
      nextExpectedAt: value.next,
    }))
  }

  async function itemCosts(params: {
    readonly companyId: string
    readonly itemRefs: readonly string[]
  }): Promise<ItemCost[]> {
    await assertEnabled(dependencies, params.companyId)
    const refs = [...new Set(params.itemRefs)]
    if (refs.length === 0) return []
    const windowDays = dependencies.averageCostWindowDays
    const since = new Date(dependencies.clock.now().getTime() - windowDays * 86_400_000)
    const rows = await db
      .select({
        itemRef: receiptLines.itemRef,
        stockUnit: receiptLines.stockUnit,
        cost: receiptLines.landedUnitCost,
        quantity: receiptLines.quantity,
        unitsPerPurchase: receiptLines.unitsPerPurchase,
        receivedAt: receipts.receivedAt,
        supplierId: receipts.supplierId,
      })
      .from(receiptLines)
      .innerJoin(receipts, eq(receipts.id, receiptLines.receiptId))
      .where(
        and(
          eq(receiptLines.companyId, params.companyId),
          inArray(receiptLines.itemRef, refs),
          isNotNull(receiptLines.landedUnitCost),
        ),
      )
      .orderBy(desc(receipts.receivedAt))
    return refs.map((itemRef) => {
      const points = rows.filter((row) => row.itemRef === itemRef)
      const last = points[0]
      const unit = (last?.stockUnit ?? null) as RecipeUnit | null
      const recent = points.filter((row) => row.receivedAt >= since)
      // Custo na unidade do último recebimento (custo por g → por kg multiplica por 1000).
      const normalized = recent.flatMap((row) => {
        const from = (row.stockUnit ?? unit) as RecipeUnit | null
        const quantity = toStockQuantity(row.quantity, row.unitsPerPurchase)
        if (!from || !unit || from === unit) return [{ cost: row.cost as string, quantity }]
        const factor = convertQuantity({ quantity: parseDecimal('1'), from: unit, to: from })
        const converted = convertQuantity({ quantity: parseDecimal(quantity), from, to: unit })
        if (!factor || !converted) return []
        const cost = formatDecimal({
          numerator: parseDecimal(row.cost as string).numerator * factor.numerator,
          denominator: parseDecimal(row.cost as string).denominator * factor.denominator,
        })
        return [{ cost, quantity: formatDecimal(converted) }]
      })
      return {
        itemRef,
        stockUnit: unit,
        lastCost: last?.cost ?? null,
        lastReceivedAt: last ? last.receivedAt.toISOString() : null,
        lastSupplierId: last?.supplierId ?? null,
        averageCost: weightedAverageCost(normalized),
        averageWindowDays: windowDays,
      }
    })
  }

  return {
    incoming,
    itemCosts,

    async priceHistory(params: { readonly companyId: string; readonly query: PriceHistoryQuery }) {
      await assertEnabled(dependencies, params.companyId)
      const { query } = params
      const conditions: SQL[] = [eq(receiptLines.companyId, params.companyId)]
      if (query.itemRef) conditions.push(eq(receiptLines.itemRef, query.itemRef))
      if (query.supplierItemId) conditions.push(eq(receiptLines.supplierItemId, query.supplierItemId))
      if (query.supplierId) conditions.push(eq(receipts.supplierId, query.supplierId))
      if (query.from) conditions.push(gte(receipts.receivedAt, new Date(`${query.from}T00:00:00Z`)))
      if (query.to) conditions.push(lt(receipts.receivedAt, new Date(`${addDays(query.to, 1)}T00:00:00Z`)))
      const where = and(...conditions) as SQL
      const [rows, totals] = await Promise.all([
        db
          .select({ line: receiptLines, receipt: receipts, supplierName: suppliers.name })
          .from(receiptLines)
          .innerJoin(receipts, eq(receipts.id, receiptLines.receiptId))
          .innerJoin(suppliers, eq(suppliers.id, receipts.supplierId))
          .where(where)
          .orderBy(desc(receipts.receivedAt), desc(receiptLines.id))
          .limit(query.pageSize)
          .offset((query.page - 1) * query.pageSize),
        db
          .select({ total: count() })
          .from(receiptLines)
          .innerJoin(receipts, eq(receipts.id, receiptLines.receiptId))
          .where(where),
      ])
      return paginated({
        rows,
        total: totals[0]?.total ?? 0,
        page: query.page,
        pageSize: query.pageSize,
        map: (row): PricePoint => ({
          supplierId: row.receipt.supplierId,
          supplierName: row.supplierName,
          receiptId: row.receipt.id,
          receivedAt: row.receipt.receivedAt.toISOString(),
          purchaseUnit: row.line.purchaseUnit,
          unitPrice: quantityText(parseDecimal(row.line.unitPrice)),
          landedUnitCost: row.line.landedUnitCost === null ? null : quantityText(parseDecimal(row.line.landedUnitCost)),
          stockUnit: (row.line.stockUnit ?? null) as RecipeUnit | null,
        }),
      })
    },

    async suggestion(params: {
      readonly companyId: string
      readonly query: SuggestionQuery
    }): Promise<PurchaseSuggestion> {
      await assertEnabled(dependencies, params.companyId)
      const demandSource = dependencies.providers.demand
      if (!demandSource) return { groups: [], hasDemandSource: false }
      const demand = await demandSource.getDemand({ companyId: params.companyId })
      const refs = demand.map((row) => row.itemRef)
      if (refs.length === 0) return { groups: [], hasDemandSource: true }
      const [incomingRows, items, supplierRows] = await Promise.all([
        incoming({ companyId: params.companyId, itemRefs: refs }),
        db
          .select()
          .from(supplierItems)
          .where(and(eq(supplierItems.companyId, params.companyId), inArray(supplierItems.itemRef, refs))),
        db.select().from(suppliers).where(eq(suppliers.companyId, params.companyId)),
      ])
      const demandUnits = new Map(demand.map((row) => [row.itemRef, row.stockUnit]))
      const incomingMap = new Map(
        incomingRows.map((row) => {
          const target = demandUnits.get(row.itemRef) ?? row.unit
          const converted = convertQuantity({ quantity: parseDecimal(row.quantity), from: row.unit, to: target })
          return [row.itemRef, converted ? formatDecimal(converted) : row.quantity]
        }),
      )
      return {
        hasDemandSource: true,
        groups: buildSuggestion({
          demand,
          incoming: incomingMap,
          supplierItems: items,
          suppliers: new Map(
            supplierRows.map((row) => [
              row.id,
              { id: row.id, name: row.name, minimumOrderAmount: row.minimumOrderAmount, isActive: row.isActive },
            ]),
          ),
          ...(params.query.supplierId ? { supplierId: params.query.supplierId } : {}),
        }),
      }
    },

    /** Um rascunho por fornecedor da sugestão (itens sem fornecedor ficam de fora). */
    async ordersFromSuggestion(params: Actor & { readonly input: OrdersFromSuggestionData }): Promise<PurchaseOrder[]> {
      const suggestion = await this.suggestion({ companyId: params.companyId, query: {} })
      const wanted = params.input.supplierIds ? new Set(params.input.supplierIds) : null
      const created: PurchaseOrder[] = []
      for (const group of suggestion.groups) {
        if (!group.supplierId || (wanted && !wanted.has(group.supplierId))) continue
        const lines = group.lines.filter((line) => line.supplierItemId && line.suggestedQuantity)
        if (lines.length === 0) continue
        created.push(
          await orderService().create({
            ...params,
            input: {
              supplierId: group.supplierId,
              notes: '',
              freight: '0',
              discount: '0',
              ...(params.input.expectedAt !== undefined ? { expectedAt: params.input.expectedAt } : {}),
              lines: lines.map((line) => ({
                supplierItemId: line.supplierItemId as string,
                quantity: line.suggestedQuantity as string,
              })),
            },
          }),
        )
      }
      return created
    },

    /** Pedidos abertos com previsão vencida, por empresa, para `scanLateOrders`. */
    async lateOrders(params: { readonly companyId?: string } = {}) {
      const day = today(dependencies)
      const conditions: SQL[] = [inArray(orders.status, [...OPEN_ORDER_STATUSES]), lt(orders.expectedAt, day)]
      if (params.companyId) conditions.push(eq(orders.companyId, params.companyId))
      const rows = await db
        .select({ order: orders, supplierName: suppliers.name })
        .from(orders)
        .innerJoin(suppliers, eq(suppliers.id, orders.supplierId))
        .where(and(...conditions))
      return { day, rows }
    },
  }
}

export type InsightService = ReturnType<typeof createInsightService>
