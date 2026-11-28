/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Pedido de compra: rascunho, aprovação acima do limite, envio ao fornecedor, cancelamento e encerramento do saldo.
 * Toda transição trava a linha do pedido (`FOR UPDATE`): dois cliques não aprovam nem cancelam duas vezes.
 */

import { normalizeDecimal, parseDecimal } from '@adatechnology/recipe-contracts'
import {
  addDays,
  buildOrderMessage,
  canPerform,
  centsOf,
  computeTotals,
  DispatchUnavailableError,
  DISPATCH_CHANNEL,
  InvalidOrderTransitionError,
  lineTotal,
  money,
  ORDER_ACTION,
  ORDER_STATUS,
  OrderNotFoundError,
  pendingQuantity,
  requiresApproval as needsApproval,
  SelfApprovalError,
  statusAfterSend,
  SupplierInactiveError,
  SupplierItemNotFoundError,
  SupplierNoContactError,
  type CreateOrderData,
  type ListOrdersQuery,
  type OrderAction,
  type OrderLineData,
  type OrderStatus,
  type PaymentStatus,
  type PurchaseOrder,
  type SendOrderData,
  type UpdateOrderData,
} from '@adatechnology/purchase-contracts'
import { and, asc, count, desc, eq, gte, ilike, inArray, lt, lte, or, sql, type SQL } from 'drizzle-orm'

import type { PurchaseDatabase } from '../database.types'
import {
  orderCounters,
  orderLines,
  orders,
  receipts,
  supplierItems,
  suppliers,
  type NewOrderLineRow,
  type OrderLineRow,
  type OrderRow,
  type SupplierRow,
} from '../schema/schema'
import {
  actorFields,
  assertEnabled,
  paginated,
  runHook,
  today,
  type Actor,
  type PurchaseDependencies,
} from '../shared/context'
import { intList, toOrder, toOrderSummary } from '../shared/mappers'
import { likePattern } from '../shared/postgresErrors'
import { findSupplierRow, requireCatalogItems } from './suppliers'

type Tx = PurchaseDatabase

const ORDER_SORT_COLUMNS = {
  number: orders.number,
  createdAt: orders.createdAt,
  expectedAt: orders.expectedAt,
  total: orders.total,
} as const

export async function lockOrder(tx: Tx, companyId: string, orderId: string): Promise<OrderRow> {
  const [row] = await tx
    .select()
    .from(orders)
    .where(and(eq(orders.companyId, companyId), eq(orders.id, orderId)))
    .for('update')
  if (!row) throw new OrderNotFoundError(orderId)
  return row
}

export function assertAction(row: OrderRow, action: OrderAction): void {
  if (!canPerform(row.status as OrderStatus, action))
    throw new InvalidOrderTransitionError({ status: row.status, action })
}

async function nextOrderNumber(tx: Tx, companyId: string): Promise<number> {
  const [row] = await tx
    .insert(orderCounters)
    .values({ companyId, lastNumber: 1 })
    .onConflictDoUpdate({ target: orderCounters.companyId, set: { lastNumber: sql`${orderCounters.lastNumber} + 1` } })
    .returning({ lastNumber: orderCounters.lastNumber })
  return row?.lastNumber ?? 1
}

/** Pagamento do pedido a partir dos recebimentos: todos pagos = `paid`, algum pago = `partial`. */
export async function paymentStatusByOrder(
  db: PurchaseDatabase,
  companyId: string,
  orderIds: readonly string[],
): Promise<Map<string, PaymentStatus>> {
  if (orderIds.length === 0) return new Map()
  const rows = await db
    .select({ orderId: receipts.orderId, status: receipts.paymentStatus })
    .from(receipts)
    .where(and(eq(receipts.companyId, companyId), inArray(receipts.orderId, [...orderIds])))
  const byOrder = new Map<string, string[]>()
  for (const row of rows) if (row.orderId) byOrder.set(row.orderId, [...(byOrder.get(row.orderId) ?? []), row.status])
  const result = new Map<string, PaymentStatus>()
  for (const [orderId, statuses] of byOrder) {
    const tracked = statuses.filter((status) => status !== 'none')
    if (tracked.length === 0) result.set(orderId, 'none')
    else if (tracked.every((status) => status === 'paid') && tracked.length === statuses.length)
      result.set(orderId, 'paid')
    else if (tracked.some((status) => status === 'paid' || status === 'partial')) result.set(orderId, 'partial')
    else result.set(orderId, 'open')
  }
  return result
}

export function createOrderService(dependencies: PurchaseDependencies) {
  const { db } = dependencies

  /** Completa cada linha pelo item do fornecedor (que precisa ser deste fornecedor) e confere o catálogo. */
  async function resolveLines(
    tx: Tx,
    params: { readonly companyId: string; readonly supplierId: string; readonly lines: readonly OrderLineData[] },
  ): Promise<(Omit<NewOrderLineRow, 'orderId'> & { quantity: string; unitPrice: string })[]> {
    const itemIds = [...new Set(params.lines.flatMap((line) => (line.supplierItemId ? [line.supplierItemId] : [])))]
    const items =
      itemIds.length === 0
        ? []
        : await tx
            .select()
            .from(supplierItems)
            .where(
              and(
                eq(supplierItems.companyId, params.companyId),
                eq(supplierItems.supplierId, params.supplierId),
                inArray(supplierItems.id, itemIds),
              ),
            )
    const byId = new Map(items.map((item) => [item.id, item]))
    const resolved = params.lines.map((line, position) => {
      const item = line.supplierItemId ? byId.get(line.supplierItemId) : undefined
      if (line.supplierItemId && !item) throw new SupplierItemNotFoundError(line.supplierItemId)
      const unitPrice = normalizeDecimal(line.unitPrice ?? item?.lastPrice ?? '0')
      const quantity = normalizeDecimal(line.quantity)
      return {
        companyId: params.companyId,
        position,
        supplierItemId: item?.id ?? null,
        itemRef: line.itemRef ?? item?.itemRef ?? null,
        itemName: line.itemName ?? item?.itemName ?? '',
        supplierSku: line.supplierSku ?? item?.supplierSku ?? null,
        purchaseUnit: line.purchaseUnit ?? item?.purchaseUnit ?? 'un',
        unitsPerPurchase: normalizeDecimal(line.unitsPerPurchase ?? item?.unitsPerPurchase ?? '1'),
        stockUnit: line.stockUnit ?? item?.stockUnit ?? null,
        quantity,
        unitPrice,
        lineTotal: money(lineTotal(quantity, unitPrice)),
        notes: line.notes ?? null,
      }
    })
    const refs = resolved.flatMap((line) => (line.itemRef ? [line.itemRef] : []))
    const catalog = await requireCatalogItems(dependencies, params.companyId, refs)
    if (catalog) {
      for (const line of resolved) {
        if (!line.itemRef) continue
        const entry = catalog.get(line.itemRef)
        if (entry && !line.stockUnit) line.stockUnit = entry.unit
        if (entry && !line.itemName) line.itemName = entry.name
      }
    }
    return resolved.map((line) => ({ ...line, itemName: line.itemName || 'Item' }))
  }

  async function load(companyId: string, orderId: string, runner: Tx = db): Promise<PurchaseOrder> {
    const [row] = await runner
      .select({ order: orders, supplierName: suppliers.name })
      .from(orders)
      .innerJoin(suppliers, eq(suppliers.id, orders.supplierId))
      .where(and(eq(orders.companyId, companyId), eq(orders.id, orderId)))
    if (!row) throw new OrderNotFoundError(orderId)
    const lines = await runner
      .select()
      .from(orderLines)
      .where(eq(orderLines.orderId, orderId))
      .orderBy(asc(orderLines.position))
    const payments = await paymentStatusByOrder(runner, companyId, [orderId])
    return toOrder({
      row: row.order,
      supplierName: row.supplierName,
      lines,
      today: today(dependencies),
      paymentStatus: payments.get(orderId) ?? 'none',
    })
  }

  async function notifyStatus(actor: Actor, order: OrderRow, from: OrderStatus, to: OrderStatus): Promise<void> {
    if (from === to) return
    await runHook(dependencies, 'onOrderStatusChanged', { companyId: actor.companyId, orderId: order.id }, () =>
      dependencies.hooks.onOrderStatusChanged?.({
        ...actorFields(actor),
        orderId: order.id,
        number: order.number,
        from,
        to,
      }),
    )
  }

  /** Transição simples com trava: valida a ação, grava e avisa depois do commit. */
  async function transition(
    actor: Actor & { readonly orderId: string },
    action: OrderAction,
    change: (row: OrderRow, tx: Tx) => Promise<Partial<OrderRow>>,
  ): Promise<PurchaseOrder> {
    await assertEnabled(dependencies, actor.companyId)
    const result = await db.transaction(async (tx) => {
      const row = await lockOrder(tx, actor.companyId, actor.orderId)
      assertAction(row, action)
      const values = await change(row, tx)
      const [updated] = await tx
        .update(orders)
        .set({ ...values, updatedAt: dependencies.clock.now() })
        .where(eq(orders.id, row.id))
        .returning()
      return { before: row, after: updated as OrderRow }
    })
    await notifyStatus(actor, result.after, result.before.status as OrderStatus, result.after.status as OrderStatus)
    return load(actor.companyId, actor.orderId)
  }

  function defaultExpectedAt(supplier: SupplierRow): string | null {
    return supplier.leadTimeDays === null ? null : addDays(today(dependencies), supplier.leadTimeDays)
  }

  const service = {
    load,

    async create(params: Actor & { readonly input: CreateOrderData }): Promise<PurchaseOrder> {
      await assertEnabled(dependencies, params.companyId)
      const supplier = await findSupplierRow(dependencies, params.companyId, params.input.supplierId)
      if (!supplier.isActive) throw new SupplierInactiveError(supplier.id)
      const orderId = await db.transaction(async (tx) => {
        const lines = await resolveLines(tx, {
          companyId: params.companyId,
          supplierId: supplier.id,
          lines: params.input.lines,
        })
        const totals = computeTotals({ lines, freight: params.input.freight, discount: params.input.discount })
        const now = dependencies.clock.now()
        const [order] = await tx
          .insert(orders)
          .values({
            companyId: params.companyId,
            number: await nextOrderNumber(tx, params.companyId),
            supplierId: supplier.id,
            status: ORDER_STATUS.DRAFT,
            expectedAt: params.input.expectedAt === undefined ? defaultExpectedAt(supplier) : params.input.expectedAt,
            notes: params.input.notes,
            ...totals,
            paymentTermDays: params.input.paymentTermDays ?? intList(supplier.paymentTermDays),
            createdBy: params.actorId ?? null,
            createdAt: now,
            updatedAt: now,
          })
          .returning({ id: orders.id })
        const id = (order as { id: string }).id
        await tx.insert(orderLines).values(lines.map((line) => ({ ...line, orderId: id })))
        return id
      })
      return load(params.companyId, orderId)
    },

    async get(params: { readonly companyId: string; readonly id: string }): Promise<PurchaseOrder> {
      await assertEnabled(dependencies, params.companyId)
      return load(params.companyId, params.id)
    },

    async list(params: { readonly companyId: string; readonly query: ListOrdersQuery }) {
      await assertEnabled(dependencies, params.companyId)
      const { query } = params
      const conditions: SQL[] = [eq(orders.companyId, params.companyId)]
      if (query.status?.length) conditions.push(inArray(orders.status, query.status))
      if (query.supplierId) conditions.push(eq(orders.supplierId, query.supplierId))
      if (query.from) conditions.push(gte(orders.createdAt, new Date(`${query.from}T00:00:00Z`)))
      if (query.to) conditions.push(lt(orders.createdAt, new Date(`${addDays(query.to, 1)}T00:00:00Z`)))
      if (query.late === true) {
        conditions.push(inArray(orders.status, ['approved', 'sent', 'partially_received']))
        conditions.push(lt(orders.expectedAt, today(dependencies)))
      }
      if (query.search) {
        const asNumber = Number(query.search.replace(/^#/, ''))
        const byName = ilike(suppliers.name, likePattern(query.search))
        conditions.push(
          (Number.isInteger(asNumber) && asNumber > 0 ? or(eq(orders.number, asNumber), byName) : byName) as SQL,
        )
      }
      const where = and(...conditions) as SQL
      const column = ORDER_SORT_COLUMNS[query.sort]
      const lineCounts = db
        .select({ orderId: orderLines.orderId, lineCount: count().as('line_count') })
        .from(orderLines)
        .where(eq(orderLines.companyId, params.companyId))
        .groupBy(orderLines.orderId)
        .as('line_counts')
      const [rows, totals] = await Promise.all([
        db
          .select({ order: orders, supplierName: suppliers.name, lineCount: lineCounts.lineCount })
          .from(orders)
          .innerJoin(suppliers, eq(suppliers.id, orders.supplierId))
          .leftJoin(lineCounts, eq(lineCounts.orderId, orders.id))
          .where(where)
          .orderBy(query.order === 'asc' ? asc(column) : desc(column), desc(orders.number))
          .limit(query.pageSize)
          .offset((query.page - 1) * query.pageSize),
        db
          .select({ total: count() })
          .from(orders)
          .innerJoin(suppliers, eq(suppliers.id, orders.supplierId))
          .where(where),
      ])
      const payments = await paymentStatusByOrder(
        db,
        params.companyId,
        rows.map((row) => row.order.id),
      )
      const currentDay = today(dependencies)
      return paginated({
        rows,
        total: totals[0]?.total ?? 0,
        page: query.page,
        pageSize: query.pageSize,
        map: (row) =>
          toOrderSummary({
            row: row.order,
            supplierName: row.supplierName,
            lineCount: Number(row.lineCount ?? 0),
            today: currentDay,
            paymentStatus: payments.get(row.order.id) ?? 'none',
          }),
      })
    },

    async update(params: Actor & { readonly id: string; readonly input: UpdateOrderData }): Promise<PurchaseOrder> {
      await assertEnabled(dependencies, params.companyId)
      const { input } = params
      await db.transaction(async (tx) => {
        const row = await lockOrder(tx, params.companyId, params.id)
        assertAction(row, ORDER_ACTION.EDIT)
        let lineValues: { quantity: string; unitPrice: string }[]
        if (input.lines) {
          const lines = await resolveLines(tx, {
            companyId: params.companyId,
            supplierId: row.supplierId,
            lines: input.lines,
          })
          await tx.delete(orderLines).where(eq(orderLines.orderId, row.id))
          await tx.insert(orderLines).values(lines.map((line) => ({ ...line, orderId: row.id })))
          lineValues = lines
        } else {
          lineValues = await tx
            .select({ quantity: orderLines.quantity, unitPrice: orderLines.unitPrice })
            .from(orderLines)
            .where(eq(orderLines.orderId, row.id))
        }
        const totals = computeTotals({
          lines: lineValues,
          freight: input.freight ?? row.freight,
          discount: input.discount ?? row.discount,
        })
        await tx
          .update(orders)
          .set({
            ...(input.expectedAt !== undefined ? { expectedAt: input.expectedAt } : {}),
            ...(input.notes !== undefined ? { notes: input.notes } : {}),
            ...(input.paymentTermDays !== undefined ? { paymentTermDays: input.paymentTermDays } : {}),
            ...totals,
            updatedAt: dependencies.clock.now(),
          })
          .where(eq(orders.id, row.id))
      })
      return load(params.companyId, params.id)
    },

    /** Rascunho → aprovado, ou → aguardando aprovação quando o total passa do limite da empresa. */
    async submit(params: Actor & { readonly id: string }): Promise<PurchaseOrder> {
      const threshold = (await dependencies.config.approvalThresholdFor?.(params.companyId)) ?? null
      const thresholdCents = threshold === null ? null : centsOf(parseDecimal(threshold))
      let approvalNeeded = false
      const order = await transition({ ...params, orderId: params.id }, ORDER_ACTION.SUBMIT, async (row) => {
        approvalNeeded = needsApproval({ totalCents: centsOf(parseDecimal(row.total)), thresholdCents })
        const now = dependencies.clock.now()
        return {
          status: approvalNeeded ? ORDER_STATUS.PENDING_APPROVAL : ORDER_STATUS.APPROVED,
          requiresApproval: approvalNeeded,
          submittedBy: params.actorId ?? null,
          submittedAt: now,
          rejectionReason: null,
          ...(approvalNeeded ? {} : { approvedAt: now, approvedBy: params.actorId ?? null }),
        }
      })
      if (approvalNeeded)
        await runHook(dependencies, 'onApprovalRequested', { companyId: params.companyId, orderId: order.id }, () =>
          dependencies.hooks.onApprovalRequested?.({
            companyId: params.companyId,
            orderId: order.id,
            number: order.number,
            total: order.total,
            ...(params.actorId ? { requestedBy: params.actorId } : {}),
          }),
        )
      return order
    },

    async approve(params: Actor & { readonly id: string }): Promise<PurchaseOrder> {
      return transition({ ...params, orderId: params.id }, ORDER_ACTION.APPROVE, async (row) => {
        if (row.submittedBy && params.actorId && row.submittedBy === params.actorId) throw new SelfApprovalError()
        return {
          status: ORDER_STATUS.APPROVED,
          approvedBy: params.actorId ?? null,
          approvedAt: dependencies.clock.now(),
        }
      })
    },

    async reject(params: Actor & { readonly id: string; readonly reason: string }): Promise<PurchaseOrder> {
      return transition({ ...params, orderId: params.id }, ORDER_ACTION.REJECT, async () => ({
        status: ORDER_STATUS.DRAFT,
        rejectionReason: params.reason,
        submittedAt: null,
        submittedBy: null,
      }))
    },

    async cancel(params: Actor & { readonly id: string; readonly reason: string }): Promise<PurchaseOrder> {
      return transition({ ...params, orderId: params.id }, ORDER_ACTION.CANCEL, async () => ({
        status: ORDER_STATUS.CANCELED,
        cancelReason: params.reason,
        canceledAt: dependencies.clock.now(),
      }))
    },

    /** Recebido em parte e o resto não vem: o saldo de cada linha vira cancelado e o pedido fecha. */
    async close(params: Actor & { readonly id: string; readonly reason: string }): Promise<PurchaseOrder> {
      return transition({ ...params, orderId: params.id }, ORDER_ACTION.CLOSE, async (row, tx) => {
        const lines = await tx.select().from(orderLines).where(eq(orderLines.orderId, row.id)).for('update')
        for (const line of lines) {
          const pending = pendingQuantity(line)
          if (parseDecimal(pending).numerator === 0n) continue
          await tx
            .update(orderLines)
            .set({ canceledQuantity: sql`${orderLines.canceledQuantity} + ${pending}::numeric` })
            .where(eq(orderLines.id, line.id))
        }
        return {
          status: ORDER_STATUS.CLOSED,
          closedAt: dependencies.clock.now(),
          cancelReason: params.reason || null,
        }
      })
    },

    /** Texto do pedido (o mesmo que vai no WhatsApp), para conferir ou copiar. */
    async message(params: { readonly companyId: string; readonly id: string; readonly withPrices?: boolean }) {
      await assertEnabled(dependencies, params.companyId)
      const order = await load(params.companyId, params.id)
      const companyName = (await dependencies.config.companyNameFor?.(params.companyId)) ?? ''
      return {
        text: buildOrderMessage(
          {
            companyName,
            number: order.number,
            supplierName: order.supplierName ?? '',
            expectedAt: order.expectedAt,
            paymentTermDays: order.paymentTermDays,
            notes: order.notes,
            total: order.total,
            lines: order.lines,
          },
          { withPrices: params.withPrices === true },
        ),
      }
    },

    /**
     * Envia pelo canal pedido (porta `dispatch`) ou só marca como enviado (`manual`). O envio acontece fora da
     * transação; se a porta falhar, o pedido continua como estava.
     */
    async send(params: Actor & { readonly id: string; readonly input: SendOrderData }) {
      await assertEnabled(dependencies, params.companyId)
      const { channel } = params.input
      const dispatch = dependencies.providers.dispatch
      if (channel !== DISPATCH_CHANNEL.MANUAL && !dispatch?.channels.includes(channel))
        throw new DispatchUnavailableError(channel)
      const current = await load(params.companyId, params.id)
      if (!canPerform(current.status, ORDER_ACTION.SEND))
        throw new InvalidOrderTransitionError({ status: current.status, action: ORDER_ACTION.SEND })
      const supplier = await findSupplierRow(dependencies, params.companyId, current.supplierId)
      const phone = supplier.whatsapp ?? supplier.phone
      if (channel === DISPATCH_CHANNEL.WHATSAPP && !phone) throw new SupplierNoContactError(channel)
      if (channel === DISPATCH_CHANNEL.EMAIL && !supplier.email) throw new SupplierNoContactError(channel)
      const { text } = await service.message({ ...params, withPrices: params.input.withPrices })
      let messageRef: string | undefined
      if (channel !== DISPATCH_CHANNEL.MANUAL && dispatch) {
        const sent = await dispatch.dispatch({
          ...actorFields(params),
          channel,
          orderId: current.id,
          orderNumber: current.number,
          to: { name: supplier.contactName ?? supplier.name, phone, email: supplier.email },
          text,
        })
        messageRef = sent.messageRef
      }
      const order = await transition({ ...params, orderId: params.id }, ORDER_ACTION.SEND, async (row) => ({
        status: statusAfterSend(row.status as OrderStatus),
        sentAt: dependencies.clock.now(),
        sentVia: channel,
      }))
      return { order, text, ...(messageRef ? { messageRef } : {}) }
    },

    /** Novo rascunho com as mesmas linhas e o último preço de cada item (compra de rotina). */
    async duplicate(params: Actor & { readonly id: string }): Promise<PurchaseOrder> {
      await assertEnabled(dependencies, params.companyId)
      const source = await load(params.companyId, params.id)
      return service.create({
        ...params,
        input: {
          supplierId: source.supplierId,
          notes: source.notes,
          freight: '0',
          discount: '0',
          paymentTermDays: [...source.paymentTermDays],
          lines: source.lines.map((line) => ({
            ...(line.supplierItemId ? { supplierItemId: line.supplierItemId } : {}),
            ...(line.itemRef ? { itemRef: line.itemRef } : {}),
            itemName: line.itemName,
            purchaseUnit: line.purchaseUnit,
            unitsPerPurchase: line.unitsPerPurchase,
            ...(line.stockUnit ? { stockUnit: line.stockUnit } : {}),
            ...(line.supplierSku ? { supplierSku: line.supplierSku } : {}),
            quantity: line.quantity,
            // Sem `unitPrice`: com item do fornecedor, vem o último preço; linha livre repete o anterior.
            ...(line.supplierItemId ? {} : { unitPrice: line.unitPrice }),
          })),
        },
      })
    },

    /** Para a varredura de atraso e o "a caminho": pedidos abertos com previsão até a data. */
    async openOrdersExpectedBefore(day: string) {
      return db
        .select({ order: orders, supplierName: suppliers.name })
        .from(orders)
        .innerJoin(suppliers, eq(suppliers.id, orders.supplierId))
        .where(and(inArray(orders.status, ['approved', 'sent', 'partially_received']), lte(orders.expectedAt, day)))
    },
  }
  return service
}

export type OrderService = ReturnType<typeof createOrderService>
export type { OrderLineRow }
