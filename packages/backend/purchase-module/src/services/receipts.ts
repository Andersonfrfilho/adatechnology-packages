/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Recebimento: confere o que chegou (parcial ou com diferença), grava lote, validade e custo com frete e desconto
 * rateados, e só depois do commit fala com as portas ligadas: entrada no estoque (idempotente por linha) e conta a
 * pagar (idempotente pelo recebimento). Porta que falha deixa a integração `failed`, e `retry` reenvia as mesmas
 * chaves sem duplicar nada.
 */

import { normalizeDecimal, parseDecimal, rational } from '@adatechnology/recipe-contracts'
import {
  add,
  addDays,
  allocateExtras,
  buildInstallments,
  centsOf,
  civilDateIn,
  compare,
  divergenceOf,
  InstallmentsMismatchError,
  INTEGRATION_STATUS,
  InvoiceAlreadyReceivedError,
  landedUnitCost,
  lineTotal,
  money,
  ORDER_ACTION,
  OrderLineNotFoundError,
  PAYMENT_STATUS,
  pendingQuantity,
  quantityText,
  ReceiptNotFoundError,
  statusAfterReceipt,
  subtract,
  SupplierItemNotFoundError,
  toStockQuantity,
  ZERO,
  type Installment,
  type IntegrationStatus,
  type ListReceiptsQuery,
  type OrderStatus,
  type PaymentStatus,
  type Receipt,
  type ReceiptLineData,
  type ReceiveData,
} from '@adatechnology/purchase-contracts'
import { and, asc, count, desc, eq, gte, inArray, lt, or, sql, type SQL } from 'drizzle-orm'

import {
  orderLines,
  orders,
  receiptLines,
  receiptPayments,
  receipts,
  supplierItems,
  suppliers,
  type NewReceiptLineRow,
  type OrderLineRow,
  type OrderRow,
  type ReceiptLineRow,
  type ReceiptRow,
} from '../schema/schema'
import {
  actorFields,
  assertEnabled,
  paginated,
  runHook,
  type Actor,
  type PurchaseDependencies,
} from '../shared/context'
import { intList, parseInstallments, toReceipt } from '../shared/mappers'
import { isUniqueViolation } from '../shared/postgresErrors'
import { assertAction, lockOrder } from './orders'
import { findSupplierRow, requireCatalogItems } from './suppliers'
import type { InsightService } from './insights'

export const AUTO_ITEM_PRIORITY = 100

export function receiptLineSourceKey(receiptId: string, lineId: string): string {
  return `purchase-receipt:${receiptId}:${lineId}`
}

export function receiptPayableRef(receiptId: string): string {
  return `purchase-receipt:${receiptId}`
}

type ResolvedLine = Omit<NewReceiptLineRow, 'receiptId'> & { readonly orderLine: OrderLineRow | null }

function aggregateStatus(statuses: readonly string[]): IntegrationStatus {
  if (statuses.length === 0 || statuses.every((status) => status === INTEGRATION_STATUS.SKIPPED))
    return INTEGRATION_STATUS.SKIPPED
  return statuses.some((status) => status === INTEGRATION_STATUS.FAILED)
    ? INTEGRATION_STATUS.FAILED
    : INTEGRATION_STATUS.DONE
}

/** Fim do dia da validade no fuso da empresa, em ISO (o estoque guarda instante). */
function expiryInstant(date: string | null, timeZone: string): string | null {
  if (!date) return null
  const noon = new Date(`${date}T12:00:00Z`)
  const offsetProbe = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(noon)
    .find((part) => part.type === 'timeZoneName')?.value
  const offset = /GMT([+-]\d{2}):?(\d{2})?/.exec(offsetProbe ?? '')
  const suffix = offset ? `${offset[1]}:${offset[2] ?? '00'}` : 'Z'
  return new Date(`${date}T23:59:59${suffix}`).toISOString()
}

export function createReceiptService(dependencies: PurchaseDependencies, insights: () => InsightService) {
  const { db } = dependencies

  async function load(companyId: string, receiptId: string): Promise<Receipt> {
    const [row] = await db
      .select({ receipt: receipts, supplierName: suppliers.name, orderNumber: orders.number })
      .from(receipts)
      .innerJoin(suppliers, eq(suppliers.id, receipts.supplierId))
      .leftJoin(orders, eq(orders.id, receipts.orderId))
      .where(and(eq(receipts.companyId, companyId), eq(receipts.id, receiptId)))
    if (!row) throw new ReceiptNotFoundError(receiptId)
    const lines = await db
      .select()
      .from(receiptLines)
      .where(eq(receiptLines.receiptId, receiptId))
      .orderBy(asc(receiptLines.position))
    return toReceipt({ row: row.receipt, lines, supplierName: row.supplierName, orderNumber: row.orderNumber ?? null })
  }

  async function findByIdempotency(companyId: string, key: string): Promise<ReceiptRow | undefined> {
    const [row] = await db
      .select()
      .from(receipts)
      .where(and(eq(receipts.companyId, companyId), eq(receipts.idempotencyKey, key)))
    return row
  }

  async function findByInvoiceKey(companyId: string, key: string): Promise<ReceiptRow | undefined> {
    const [row] = await db
      .select()
      .from(receipts)
      .where(and(eq(receipts.companyId, companyId), eq(receipts.invoiceKey, key)))
    return row
  }

  /** Entrada no estoque das linhas ainda não confirmadas. */
  async function postStock(actor: Actor, receipt: ReceiptRow): Promise<void> {
    const port = dependencies.providers.stock
    if (!port) return
    const lines = await db
      .select()
      .from(receiptLines)
      .where(and(eq(receiptLines.receiptId, receipt.id), eq(receiptLines.stockStatus, INTEGRATION_STATUS.FAILED)))
    for (const line of lines) {
      let status: IntegrationStatus = INTEGRATION_STATUS.DONE
      try {
        await port.receive({
          ...actorFields(actor),
          sourceKey: receiptLineSourceKey(receipt.id, line.id),
          itemRef: line.itemRef as string,
          quantity: toStockQuantity(line.quantity, line.unitsPerPurchase),
          unit: line.stockUnit as never,
          batchCode: line.batchCode || `NF${receipt.invoiceNumber ?? ''}-${receipt.id.slice(0, 8)}`.slice(0, 100),
          costPerUnit: line.landedUnitCost,
          expiresAt: expiryInstant(line.expiresAt, dependencies.timeZone),
          supplierId: receipt.supplierId,
          reason: `Compra${receipt.invoiceNumber ? ` NF ${receipt.invoiceNumber}` : ''}`.slice(0, 255),
        })
      } catch (error) {
        status = INTEGRATION_STATUS.FAILED
        dependencies.logger?.error('purchase: entrada no estoque falhou', {
          companyId: actor.companyId,
          receiptId: receipt.id,
          lineId: line.id,
          error: error instanceof Error ? error.name : 'unknown',
        })
      }
      await db.update(receiptLines).set({ stockStatus: status }).where(eq(receiptLines.id, line.id))
    }
    const statuses = await db
      .select({ status: receiptLines.stockStatus })
      .from(receiptLines)
      .where(eq(receiptLines.receiptId, receipt.id))
    await db
      .update(receipts)
      .set({ stockStatus: aggregateStatus(statuses.map((row) => row.status)) })
      .where(eq(receipts.id, receipt.id))
  }

  async function postPayable(actor: Actor, receipt: ReceiptRow): Promise<void> {
    const port = dependencies.providers.payables
    if (!port || receipt.payableStatus !== INTEGRATION_STATUS.FAILED) return
    const supplier = await findSupplierRow(dependencies, actor.companyId, receipt.supplierId)
    let order: OrderRow | undefined
    if (receipt.orderId) [order] = await db.select().from(orders).where(eq(orders.id, receipt.orderId))
    try {
      const { payableRef } = await port.createPayable({
        ...actorFields(actor),
        sourceRef: receiptPayableRef(receipt.id),
        supplier: { id: supplier.id, name: supplier.name, document: supplier.document },
        description: [
          `Compra ${supplier.name}`,
          order ? `pedido ${order.number}` : null,
          receipt.invoiceNumber ? `NF ${receipt.invoiceNumber}` : null,
        ]
          .filter(Boolean)
          .join(' · ')
          .slice(0, 160),
        total: money(parseDecimal(receipt.total)),
        installments: parseInstallments(receipt.installments),
        invoiceNumber: receipt.invoiceNumber,
        invoiceKey: receipt.invoiceKey,
        receiptId: receipt.id,
        orderId: receipt.orderId,
      })
      await db
        .update(receipts)
        .set({ payableStatus: INTEGRATION_STATUS.DONE, payableRef, paymentStatus: PAYMENT_STATUS.OPEN })
        .where(eq(receipts.id, receipt.id))
    } catch (error) {
      dependencies.logger?.error('purchase: conta a pagar falhou', {
        companyId: actor.companyId,
        receiptId: receipt.id,
        error: error instanceof Error ? error.name : 'unknown',
      })
    }
  }

  async function resolveLines(params: {
    readonly companyId: string
    readonly supplierId: string
    readonly lines: readonly ReceiptLineData[]
    readonly orderLines: readonly OrderLineRow[]
  }): Promise<ResolvedLine[]> {
    const byOrderLine = new Map(params.orderLines.map((line) => [line.id, line]))
    const itemIds = [
      ...new Set(
        params.lines.flatMap((line) => {
          const fromOrder = line.orderLineId ? byOrderLine.get(line.orderLineId)?.supplierItemId : null
          return [line.supplierItemId, fromOrder].filter((id): id is string => Boolean(id))
        }),
      ),
    ]
    const items =
      itemIds.length === 0
        ? []
        : await db
            .select()
            .from(supplierItems)
            .where(
              and(
                eq(supplierItems.companyId, params.companyId),
                eq(supplierItems.supplierId, params.supplierId),
                inArray(supplierItems.id, itemIds),
              ),
            )
    const itemsById = new Map(items.map((item) => [item.id, item]))
    // Duas linhas da nota para a mesma linha do pedido somam contra o mesmo pendente.
    const consumed = new Map<string, string>()
    const priceTolerance = BigInt(dependencies.config.priceToleranceCents ?? 0)
    const resolved = params.lines.map((line, position) => {
      const orderLine = line.orderLineId ? byOrderLine.get(line.orderLineId) : undefined
      if (line.orderLineId && !orderLine) throw new OrderLineNotFoundError(line.orderLineId)
      const supplierItemId = line.supplierItemId ?? orderLine?.supplierItemId ?? null
      const item = supplierItemId ? itemsById.get(supplierItemId) : undefined
      if (line.supplierItemId && !item) throw new SupplierItemNotFoundError(line.supplierItemId)
      const quantity = normalizeDecimal(line.quantity)
      const unitPrice = normalizeDecimal(line.unitPrice ?? orderLine?.unitPrice ?? item?.lastPrice ?? '0')
      let divergence: ResolvedLine['divergence'] = 'none'
      if (orderLine) {
        const already = consumed.get(orderLine.id) ?? '0'
        const pending = quantityText(subtract(parseDecimal(pendingQuantity(orderLine)), parseDecimal(already)))
        consumed.set(orderLine.id, quantityText(add(parseDecimal(already), parseDecimal(quantity))))
        divergence = divergenceOf({
          pendingQuantity: compare(parseDecimal(pending), ZERO) < 0 ? '0' : pending,
          receivedQuantity: quantity,
          orderedPrice: orderLine.unitPrice,
          receivedPrice: unitPrice,
          priceToleranceCents: priceTolerance,
        })
      }
      return {
        companyId: params.companyId,
        position,
        orderLineId: orderLine?.id ?? null,
        supplierItemId: item?.id ?? null,
        itemRef: line.itemRef ?? orderLine?.itemRef ?? item?.itemRef ?? null,
        itemName: line.itemName ?? orderLine?.itemName ?? item?.itemName ?? 'Item',
        supplierSku: line.supplierSku ?? orderLine?.supplierSku ?? item?.supplierSku ?? null,
        purchaseUnit: line.purchaseUnit ?? orderLine?.purchaseUnit ?? item?.purchaseUnit ?? 'un',
        unitsPerPurchase: normalizeDecimal(
          line.unitsPerPurchase ?? orderLine?.unitsPerPurchase ?? item?.unitsPerPurchase ?? '1',
        ),
        stockUnit: line.stockUnit ?? orderLine?.stockUnit ?? item?.stockUnit ?? null,
        quantity,
        unitPrice,
        lineTotal: money(lineTotal(quantity, unitPrice)),
        batchCode: line.batchCode || null,
        expiresAt: line.expiresAt ?? null,
        divergence,
        divergenceReason: line.divergenceReason || null,
        orderLine: orderLine ?? null,
      }
    })
    const refs = resolved.flatMap((line) => (line.itemRef ? [line.itemRef] : []))
    const catalog = await requireCatalogItems(dependencies, params.companyId, refs)
    if (catalog)
      for (const line of resolved)
        if (line.itemRef && !line.stockUnit) line.stockUnit = catalog.get(line.itemRef)?.unit ?? null
    return resolved
  }

  function chooseInstallments(params: {
    readonly input: ReceiveData
    readonly total: string
    readonly termDays: readonly number[]
    readonly baseDate: string
  }): Installment[] {
    if (params.input.installments) {
      const installments = [...params.input.installments]
        .sort((left, right) => left.dueDate.localeCompare(right.dueDate))
        .map((item, index) => ({ number: index + 1, dueDate: item.dueDate, amount: money(parseDecimal(item.amount)) }))
      const sum = installments.reduce((acc, item) => acc + centsOf(parseDecimal(item.amount)), 0n)
      if (sum !== centsOf(parseDecimal(params.total)))
        throw new InstallmentsMismatchError({ total: params.total, installments: money(rational(sum, 100n)) })
      return installments
    }
    return buildInstallments({ total: params.total, termDays: params.termDays, baseDate: params.baseDate })
  }

  const service = {
    load,

    async receive(params: Actor & { readonly orderId?: string; readonly input: ReceiveData }): Promise<Receipt> {
      await assertEnabled(dependencies, params.companyId)
      const { input } = params
      if (input.idempotencyKey) {
        const existing = await findByIdempotency(params.companyId, input.idempotencyKey)
        if (existing) return load(params.companyId, existing.id)
      }
      if (input.invoiceKey) {
        const existing = await findByInvoiceKey(params.companyId, input.invoiceKey)
        if (existing) throw new InvoiceAlreadyReceivedError(existing.id)
      }
      const now = dependencies.clock.now()
      const receivedAt = input.receivedAt ? new Date(input.receivedAt) : now
      const hasStockPort = dependencies.providers.stock !== undefined
      const hasPayables = dependencies.providers.payables !== undefined
      let statusChange: { order: OrderRow; from: OrderStatus; to: OrderStatus } | null = null
      let receiptRow: ReceiptRow
      try {
        receiptRow = await db.transaction(async (tx) => {
          let order: OrderRow | null = null
          let lockedLines: OrderLineRow[] = []
          let supplierId = input.supplierId
          if (params.orderId) {
            order = await lockOrder(tx, params.companyId, params.orderId)
            assertAction(order, ORDER_ACTION.RECEIVE)
            supplierId = order.supplierId
            lockedLines = await tx.select().from(orderLines).where(eq(orderLines.orderId, order.id)).for('update')
          }
          if (!supplierId) throw new OrderLineNotFoundError('supplierId')
          const supplier = await findSupplierRow(dependencies, params.companyId, supplierId)
          const lines = await resolveLines({
            companyId: params.companyId,
            supplierId: supplier.id,
            lines: input.lines,
            orderLines: lockedLines,
          })
          const shares = allocateExtras({
            lineTotals: lines.map((line) => line.lineTotal as string),
            freight: input.freight,
            discount: input.discount,
          })
          const subtotal = lines.reduce((acc, line) => add(acc, parseDecimal(line.lineTotal as string)), ZERO)
          const totalValue = subtract(add(subtotal, parseDecimal(input.freight)), parseDecimal(input.discount))
          const total = money(compare(totalValue, ZERO) < 0 ? ZERO : totalValue)
          const baseDate = civilDateIn(receivedAt, dependencies.timeZone)
          const installments = chooseInstallments({
            input,
            total,
            termDays: intList(order?.paymentTermDays ?? supplier.paymentTermDays),
            baseDate,
          })
          const [inserted] = await tx
            .insert(receipts)
            .values({
              companyId: params.companyId,
              orderId: order?.id ?? null,
              supplierId: supplier.id,
              receivedAt,
              invoiceNumber: input.invoiceNumber || null,
              invoiceKey: input.invoiceKey || null,
              invoiceIssuedAt: input.invoiceIssuedAt ? new Date(input.invoiceIssuedAt) : null,
              subtotal: money(subtotal),
              freight: input.freight,
              discount: input.discount,
              total,
              notes: input.notes,
              actorId: params.actorId ?? null,
              idempotencyKey: input.idempotencyKey ?? null,
              installments: JSON.stringify(installments),
              // `failed` até a porta confirmar: um crash entre o commit e a entrada deixa o reprocessamento visível.
              stockStatus: hasStockPort ? INTEGRATION_STATUS.FAILED : INTEGRATION_STATUS.SKIPPED,
              payableStatus: hasPayables ? INTEGRATION_STATUS.FAILED : INTEGRATION_STATUS.SKIPPED,
              paymentStatus: PAYMENT_STATUS.NONE,
              createdAt: now,
            })
            .returning()
          const receipt = inserted as ReceiptRow
          await tx.insert(receiptLines).values(
            lines.map((resolved, index) => {
              const { orderLine, ...line } = resolved
              void orderLine
              const allocated = shares[index] ?? '0.00'
              const stockable = hasStockPort && line.itemRef !== null && line.stockUnit !== null
              return {
                ...line,
                receiptId: receipt.id,
                allocated,
                landedUnitCost: landedUnitCost({
                  lineTotal: line.lineTotal as string,
                  allocated,
                  quantity: line.quantity,
                  unitsPerPurchase: line.unitsPerPurchase as string,
                }),
                stockStatus: stockable ? INTEGRATION_STATUS.FAILED : INTEGRATION_STATUS.SKIPPED,
              }
            }),
          )
          if (order) {
            const receivedByLine = new Map<string, string>()
            for (const line of lines) {
              if (!line.orderLine) continue
              const sum = add(parseDecimal(receivedByLine.get(line.orderLine.id) ?? '0'), parseDecimal(line.quantity))
              receivedByLine.set(line.orderLine.id, quantityText(sum))
            }
            const updated = lockedLines.map((line) => {
              const extra = receivedByLine.get(line.id)
              return extra
                ? {
                    ...line,
                    receivedQuantity: quantityText(add(parseDecimal(line.receivedQuantity), parseDecimal(extra))),
                  }
                : line
            })
            for (const line of updated)
              if (receivedByLine.has(line.id))
                await tx
                  .update(orderLines)
                  .set({ receivedQuantity: line.receivedQuantity })
                  .where(eq(orderLines.id, line.id))
            const next = statusAfterReceipt(updated)
            await tx.update(orders).set({ status: next, updatedAt: now }).where(eq(orders.id, order.id))
            statusChange = { order, from: order.status as OrderStatus, to: next }
          }
          // Último preço por item do fornecedor; linha com item do catálogo sem cadastro ganha o cadastro.
          for (const line of lines) {
            if (line.supplierItemId) {
              await tx
                .update(supplierItems)
                .set({ lastPrice: line.unitPrice, lastPriceAt: receivedAt, updatedAt: now })
                .where(eq(supplierItems.id, line.supplierItemId))
            } else if (line.itemRef) {
              await tx
                .insert(supplierItems)
                .values({
                  companyId: params.companyId,
                  supplierId: supplier.id,
                  itemRef: line.itemRef,
                  itemName: line.itemName,
                  supplierSku: null,
                  purchaseUnit: line.purchaseUnit as string,
                  unitsPerPurchase: line.unitsPerPurchase as string,
                  stockUnit: line.stockUnit ?? null,
                  lastPrice: line.unitPrice,
                  lastPriceAt: receivedAt,
                  // Cadastro criado sozinho perde para o feito à mão na escolha do preferido.
                  priority: AUTO_ITEM_PRIORITY,
                  createdAt: now,
                  updatedAt: now,
                })
                .onConflictDoUpdate({
                  target: [supplierItems.companyId, supplierItems.supplierId, supplierItems.itemRef],
                  targetWhere: sql`"item_ref" is not null`,
                  set: { lastPrice: line.unitPrice, lastPriceAt: receivedAt, updatedAt: now },
                })
            }
          }
          return receipt
        })
      } catch (error) {
        if (isUniqueViolation(error)) {
          if (input.idempotencyKey) {
            const existing = await findByIdempotency(params.companyId, input.idempotencyKey)
            if (existing) return load(params.companyId, existing.id)
          }
          if (input.invoiceKey) {
            const existing = await findByInvoiceKey(params.companyId, input.invoiceKey)
            if (existing) throw new InvoiceAlreadyReceivedError(existing.id)
          }
        }
        throw error
      }
      await postStock(params, receiptRow)
      await postPayable(params, receiptRow)
      const change = statusChange as { order: OrderRow; from: OrderStatus; to: OrderStatus } | null
      if (change && change.from !== change.to)
        await runHook(
          dependencies,
          'onOrderStatusChanged',
          { companyId: params.companyId, orderId: change.order.id },
          () =>
            dependencies.hooks.onOrderStatusChanged?.({
              ...actorFields(params),
              orderId: change.order.id,
              number: change.order.number,
              from: change.from,
              to: change.to,
            }),
        )
      const receipt = await load(params.companyId, receiptRow.id)
      await service.notifyPosted(params, receipt)
      return receipt
    },

    async notifyPosted(actor: Actor, receipt: Receipt): Promise<void> {
      if (!dependencies.hooks.onReceiptPosted) return
      const refs = receipt.lines.flatMap((line) => (line.itemRef ? [line.itemRef] : []))
      const costs = refs.length ? await insights().itemCosts({ companyId: actor.companyId, itemRefs: refs }) : []
      const averages = new Map(costs.map((cost) => [cost.itemRef, cost.averageCost]))
      await runHook(dependencies, 'onReceiptPosted', { companyId: actor.companyId, receiptId: receipt.id }, () =>
        dependencies.hooks.onReceiptPosted?.({
          ...actorFields(actor),
          receiptId: receipt.id,
          orderId: receipt.orderId,
          supplierId: receipt.supplierId,
          total: receipt.total,
          lines: receipt.lines.map((line) => ({
            itemRef: line.itemRef,
            itemName: line.itemName,
            stockUnit: line.stockUnit,
            stockQuantity: toStockQuantity(line.quantity, line.unitsPerPurchase),
            landedUnitCost: line.landedUnitCost,
            averageCost: line.itemRef ? (averages.get(line.itemRef) ?? null) : null,
          })),
        }),
      )
    },

    /** Reenvia ao estoque e às contas o que falhou (as mesmas chaves: nada duplica). */
    async retry(params: Actor & { readonly id: string }): Promise<Receipt> {
      await assertEnabled(dependencies, params.companyId)
      const [row] = await db
        .select()
        .from(receipts)
        .where(and(eq(receipts.companyId, params.companyId), eq(receipts.id, params.id)))
      if (!row) throw new ReceiptNotFoundError(params.id)
      await postStock(params, row)
      await postPayable(params, row)
      return load(params.companyId, params.id)
    },

    async get(params: { readonly companyId: string; readonly id: string }): Promise<Receipt> {
      await assertEnabled(dependencies, params.companyId)
      return load(params.companyId, params.id)
    },

    async list(params: { readonly companyId: string; readonly query: ListReceiptsQuery }) {
      await assertEnabled(dependencies, params.companyId)
      const { query } = params
      const conditions: SQL[] = [eq(receipts.companyId, params.companyId)]
      if (query.supplierId) conditions.push(eq(receipts.supplierId, query.supplierId))
      if (query.orderId) conditions.push(eq(receipts.orderId, query.orderId))
      if (query.from) conditions.push(gte(receipts.receivedAt, new Date(`${query.from}T00:00:00Z`)))
      if (query.to) conditions.push(lt(receipts.receivedAt, new Date(`${addDays(query.to, 1)}T00:00:00Z`)))
      if (query.failed === true)
        conditions.push(or(eq(receipts.stockStatus, 'failed'), eq(receipts.payableStatus, 'failed')) as SQL)
      const where = and(...conditions) as SQL
      const [rows, totals] = await Promise.all([
        db
          .select({ receipt: receipts, supplierName: suppliers.name, orderNumber: orders.number })
          .from(receipts)
          .innerJoin(suppliers, eq(suppliers.id, receipts.supplierId))
          .leftJoin(orders, eq(orders.id, receipts.orderId))
          .where(where)
          .orderBy(desc(receipts.receivedAt), desc(receipts.id))
          .limit(query.pageSize)
          .offset((query.page - 1) * query.pageSize),
        db.select({ total: count() }).from(receipts).where(where),
      ])
      const ids = rows.map((row) => row.receipt.id)
      const lines: ReceiptLineRow[] = ids.length
        ? await db
            .select()
            .from(receiptLines)
            .where(inArray(receiptLines.receiptId, ids))
            .orderBy(asc(receiptLines.position))
        : []
      const byReceipt = new Map<string, ReceiptLineRow[]>()
      for (const line of lines) byReceipt.set(line.receiptId, [...(byReceipt.get(line.receiptId) ?? []), line])
      return paginated({
        rows,
        total: totals[0]?.total ?? 0,
        page: query.page,
        pageSize: query.pageSize,
        map: (row) =>
          toReceipt({
            row: row.receipt,
            lines: byReceipt.get(row.receipt.id) ?? [],
            supplierName: row.supplierName,
            orderNumber: row.orderNumber ?? null,
          }),
      })
    },

    /**
     * Pagamento de uma parcela, vindo do financeiro (gancho `onOccurrenceSettled` do `expense-module`). Busca pelo
     * recebimento ou pela `payableRef`. Idempotente: a mesma parcela paga de novo só atualiza o valor.
     */
    async recordPayment(params: {
      readonly companyId: string
      readonly receiptId?: string
      readonly payableRef?: string
      readonly installmentNumber: number
      readonly paidAmount: string | null
      readonly paidAt: string | null
    }): Promise<Receipt> {
      await assertEnabled(dependencies, params.companyId)
      const condition = params.receiptId
        ? eq(receipts.id, params.receiptId)
        : eq(receipts.payableRef, params.payableRef ?? '')
      const [row] = await db
        .select()
        .from(receipts)
        .where(and(eq(receipts.companyId, params.companyId), condition))
      if (!row) throw new ReceiptNotFoundError(params.receiptId ?? params.payableRef ?? '')
      if (params.paidAmount === null || params.paidAt === null) {
        await db
          .delete(receiptPayments)
          .where(
            and(eq(receiptPayments.receiptId, row.id), eq(receiptPayments.installmentNumber, params.installmentNumber)),
          )
      } else {
        await db
          .insert(receiptPayments)
          .values({
            companyId: params.companyId,
            receiptId: row.id,
            installmentNumber: params.installmentNumber,
            paidAmount: params.paidAmount,
            paidAt: params.paidAt,
          })
          .onConflictDoUpdate({
            target: [receiptPayments.receiptId, receiptPayments.installmentNumber],
            set: { paidAmount: params.paidAmount, paidAt: params.paidAt },
          })
      }
      const payments = await db.select().from(receiptPayments).where(eq(receiptPayments.receiptId, row.id))
      const paid = payments.reduce((acc, payment) => acc + centsOf(parseDecimal(payment.paidAmount)), 0n)
      const total = centsOf(parseDecimal(row.total))
      const status: PaymentStatus =
        paid === 0n ? PAYMENT_STATUS.OPEN : paid >= total ? PAYMENT_STATUS.PAID : PAYMENT_STATUS.PARTIAL
      await db.update(receipts).set({ paymentStatus: status }).where(eq(receipts.id, row.id))
      return load(params.companyId, row.id)
    },
  }
  return service
}

export type ReceiptService = ReturnType<typeof createReceiptService>
