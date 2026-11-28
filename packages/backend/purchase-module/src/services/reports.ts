/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Gasto por fornecedor, item ou mês (linha + rateio = o que saiu do caixa) e desempenho do fornecedor (entrega no
 * prazo e divergência). Datas civis no fuso da configuração.
 */

import {
  buildCsv,
  buildXlsx,
  CSV_BOM,
  CSV_CONTENT_TYPE,
  formatDecimal,
  parseDecimal,
  XLSX_CONTENT_TYPE,
} from '@adatechnology/recipe-contracts'
import {
  add,
  addDays,
  centsOf,
  civilDateIn,
  money,
  PURCHASE_LIMITS,
  REPORT_GROUP,
  ReportRangeTooLongError,
  ZERO,
  type Rational,
  type SpendReport,
  type SpendReportQuery,
  type SupplierPerformanceQuery,
  type SupplierPerformanceReport,
} from '@adatechnology/purchase-contracts'
import { and, eq, gte, inArray, lt, type SQL } from 'drizzle-orm'

import { orders, receiptLines, receipts, suppliers } from '../schema/schema'
import { assertEnabled, type PurchaseDependencies } from '../shared/context'

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
}

function assertRange(from: string, to: string): void {
  if (daysBetween(from, to) > PURCHASE_LIMITS.REPORT_DAYS)
    throw new ReportRangeTooLongError(PURCHASE_LIMITS.REPORT_DAYS)
}

/** Margem de um dia nas pontas (fuso) e o filtro fino pela data civil no módulo. */
function instantRange(from: string, to: string): { start: Date; end: Date } {
  return { start: new Date(`${addDays(from, -1)}T00:00:00Z`), end: new Date(`${addDays(to, 2)}T00:00:00Z`) }
}

export function createReportService(dependencies: PurchaseDependencies) {
  const { db } = dependencies

  async function spend(params: { readonly companyId: string; readonly query: SpendReportQuery }): Promise<SpendReport> {
    await assertEnabled(dependencies, params.companyId)
    const { query } = params
    assertRange(query.from, query.to)
    const { start, end } = instantRange(query.from, query.to)
    const conditions: SQL[] = [
      eq(receipts.companyId, params.companyId),
      gte(receipts.receivedAt, start),
      lt(receipts.receivedAt, end),
    ]
    if (query.supplierId) conditions.push(eq(receipts.supplierId, query.supplierId))
    if (query.itemRef) conditions.push(eq(receiptLines.itemRef, query.itemRef))
    const rows = await db
      .select({
        receiptId: receipts.id,
        receivedAt: receipts.receivedAt,
        supplierId: receipts.supplierId,
        supplierName: suppliers.name,
        itemRef: receiptLines.itemRef,
        itemName: receiptLines.itemName,
        lineTotal: receiptLines.lineTotal,
        allocated: receiptLines.allocated,
      })
      .from(receiptLines)
      .innerJoin(receipts, eq(receipts.id, receiptLines.receiptId))
      .innerJoin(suppliers, eq(suppliers.id, receipts.supplierId))
      .where(and(...conditions))
    const groups = new Map<string, { label: string; receipts: Set<string>; lines: number; total: Rational }>()
    const allReceipts = new Set<string>()
    let grand: Rational = ZERO
    for (const row of rows) {
      const day = civilDateIn(row.receivedAt, dependencies.timeZone)
      if (day < query.from || day > query.to) continue
      const value = add(parseDecimal(row.lineTotal), parseDecimal(row.allocated))
      const key =
        query.groupBy === REPORT_GROUP.SUPPLIER
          ? row.supplierId
          : query.groupBy === REPORT_GROUP.MONTH
            ? day.slice(0, 7)
            : (row.itemRef ?? `name:${row.itemName.toLowerCase()}`)
      const label =
        query.groupBy === REPORT_GROUP.SUPPLIER
          ? row.supplierName
          : query.groupBy === REPORT_GROUP.MONTH
            ? day.slice(0, 7)
            : row.itemName
      const group = groups.get(key) ?? { label, receipts: new Set<string>(), lines: 0, total: ZERO }
      group.receipts.add(row.receiptId)
      group.lines += 1
      group.total = add(group.total, value)
      groups.set(key, group)
      allReceipts.add(row.receiptId)
      grand = add(grand, value)
    }
    const sorted = [...groups.entries()].sort((left, right) => {
      if (query.groupBy === REPORT_GROUP.MONTH) return left[0].localeCompare(right[0])
      const difference = centsOf(right[1].total) - centsOf(left[1].total)
      return difference > 0n ? 1 : difference < 0n ? -1 : left[1].label.localeCompare(right[1].label, 'pt-BR')
    })
    return {
      from: query.from,
      to: query.to,
      groupBy: query.groupBy,
      rows: sorted.map(([key, group]) => ({
        key,
        label: group.label,
        receiptCount: group.receipts.size,
        lineCount: group.lines,
        total: money(group.total),
      })),
      total: money(grand),
      receiptCount: allReceipts.size,
    }
  }

  return {
    spend,

    async exportSpend(params: {
      readonly companyId: string
      readonly query: SpendReportQuery
      readonly format: 'csv' | 'xlsx'
    }): Promise<{ readonly contentType: string; readonly fileName: string; readonly body: Uint8Array | string }> {
      const report = await spend(params)
      const table = {
        header: ['Grupo', 'Recebimentos', 'Linhas', 'Total (R$)'],
        rows: [
          ...report.rows.map((row) => [row.label, row.receiptCount, row.lineCount, row.total]),
          ['Total', report.receiptCount, null, report.total],
        ],
      }
      const fileName = `compras-${report.groupBy}-${report.from}-${report.to}`
      if (params.format === 'xlsx')
        return {
          contentType: XLSX_CONTENT_TYPE,
          fileName: `${fileName}.xlsx`,
          body: buildXlsx({ table, sheetName: 'Compras' }),
        }
      return { contentType: CSV_CONTENT_TYPE, fileName: `${fileName}.csv`, body: CSV_BOM + buildCsv(table) }
    },

    async supplierPerformance(params: {
      readonly companyId: string
      readonly query: SupplierPerformanceQuery
    }): Promise<SupplierPerformanceReport> {
      await assertEnabled(dependencies, params.companyId)
      const { query } = params
      assertRange(query.from, query.to)
      const { start, end } = instantRange(query.from, query.to)
      const receiptRows = await db
        .select({ receipt: receipts, supplierName: suppliers.name })
        .from(receipts)
        .innerJoin(suppliers, eq(suppliers.id, receipts.supplierId))
        .where(
          and(eq(receipts.companyId, params.companyId), gte(receipts.receivedAt, start), lt(receipts.receivedAt, end)),
        )
      const inRange = receiptRows.filter((row) => {
        const day = civilDateIn(row.receipt.receivedAt, dependencies.timeZone)
        return day >= query.from && day <= query.to
      })
      const receiptIds = inRange.map((row) => row.receipt.id)
      const orderIds = [...new Set(inRange.flatMap((row) => (row.receipt.orderId ? [row.receipt.orderId] : [])))]
      const [lines, orderRows, firstReceipts] = await Promise.all([
        receiptIds.length
          ? db
              .select({ receiptId: receiptLines.receiptId, divergence: receiptLines.divergence })
              .from(receiptLines)
              .where(inArray(receiptLines.receiptId, receiptIds))
          : Promise.resolve([]),
        orderIds.length ? db.select().from(orders).where(inArray(orders.id, orderIds)) : Promise.resolve([]),
        orderIds.length
          ? db
              .select({ orderId: receipts.orderId, receivedAt: receipts.receivedAt })
              .from(receipts)
              .where(inArray(receipts.orderId, orderIds))
          : Promise.resolve([]),
      ])
      const firstByOrder = new Map<string, Date>()
      for (const row of firstReceipts) {
        if (!row.orderId) continue
        const current = firstByOrder.get(row.orderId)
        if (!current || row.receivedAt < current) firstByOrder.set(row.orderId, row.receivedAt)
      }
      const supplierOf = new Map(inRange.map((row) => [row.receipt.id, row.receipt.supplierId]))
      type Acc = {
        name: string
        orders: Set<string>
        onTime: number
        late: number
        lateDays: number
        divergent: number
        lines: number
        total: Rational
      }
      const bySupplier = new Map<string, Acc>()
      const accOf = (supplierId: string, name: string): Acc => {
        const current = bySupplier.get(supplierId) ?? {
          name,
          orders: new Set<string>(),
          onTime: 0,
          late: 0,
          lateDays: 0,
          divergent: 0,
          lines: 0,
          total: ZERO,
        }
        bySupplier.set(supplierId, current)
        return current
      }
      for (const row of inRange) {
        const acc = accOf(row.receipt.supplierId, row.supplierName)
        acc.total = add(acc.total, parseDecimal(row.receipt.total))
      }
      for (const line of lines) {
        const supplierId = supplierOf.get(line.receiptId)
        if (!supplierId) continue
        const acc = bySupplier.get(supplierId)
        if (!acc) continue
        acc.lines += 1
        if (line.divergence !== 'none') acc.divergent += 1
      }
      for (const order of orderRows) {
        const acc = bySupplier.get(order.supplierId)
        if (!acc || acc.orders.has(order.id)) continue
        acc.orders.add(order.id)
        const first = firstByOrder.get(order.id)
        if (!order.expectedAt || !first) continue
        const arrived = civilDateIn(first, dependencies.timeZone)
        const late = daysBetween(order.expectedAt, arrived)
        if (late > 0) {
          acc.late += 1
          acc.lateDays += late
        } else acc.onTime += 1
      }
      return {
        from: query.from,
        to: query.to,
        rows: [...bySupplier.entries()]
          .map(([supplierId, acc]) => ({
            supplierId,
            supplierName: acc.name,
            orderCount: acc.orders.size,
            onTimeCount: acc.onTime,
            lateCount: acc.late,
            averageDaysLate: acc.late
              ? formatDecimal({ numerator: BigInt(acc.lateDays), denominator: BigInt(acc.late) }, 1)
              : null,
            divergentLineCount: acc.divergent,
            receivedLineCount: acc.lines,
            total: money(acc.total),
          }))
          .sort((left, right) => left.supplierName.localeCompare(right.supplierName, 'pt-BR')),
      }
    },
  }
}

export type ReportService = ReturnType<typeof createReportService>
