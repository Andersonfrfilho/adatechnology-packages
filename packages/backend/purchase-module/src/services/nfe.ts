/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Prévia do recebimento a partir do XML da NF-e: casa o emitente com o fornecedor (pelo documento), cada item com o
 * item do fornecedor (pelo código `cProd`) e com a linha pendente do pedido. Não grava nada: a pessoa confere a
 * prévia e confirma pelo `receive` de sempre (com `invoiceKey`, que impede receber a mesma nota duas vezes).
 */

import { normalizeDecimal, parseDecimal } from '@adatechnology/recipe-contracts'
import {
  compare,
  NfeInvalidError,
  NfeParseError,
  OrderNotFoundError,
  parseNfeXml,
  pendingQuantity,
  ZERO,
  type NfePreview,
  type NfePreviewLine,
} from '@adatechnology/purchase-contracts'
import { and, eq } from 'drizzle-orm'

import { orderLines, orders, receipts, supplierItems, suppliers } from '../schema/schema'
import { assertEnabled, type PurchaseDependencies } from '../shared/context'

export function createNfeService(dependencies: PurchaseDependencies) {
  const { db } = dependencies
  return {
    async preview(params: {
      readonly companyId: string
      readonly xml: string
      readonly orderId?: string
    }): Promise<NfePreview> {
      await assertEnabled(dependencies, params.companyId)
      let nfe
      try {
        nfe = parseNfeXml(params.xml)
      } catch (error) {
        throw new NfeInvalidError(error instanceof NfeParseError ? error.message : 'XML ilegível')
      }
      const [supplier] = nfe.issuer.document
        ? await db
            .select()
            .from(suppliers)
            .where(and(eq(suppliers.companyId, params.companyId), eq(suppliers.document, nfe.issuer.document)))
        : []
      const [existing] = await db
        .select({ id: receipts.id })
        .from(receipts)
        .where(and(eq(receipts.companyId, params.companyId), eq(receipts.invoiceKey, nfe.accessKey)))
      const items = supplier
        ? await db
            .select()
            .from(supplierItems)
            .where(and(eq(supplierItems.companyId, params.companyId), eq(supplierItems.supplierId, supplier.id)))
        : []
      const bySku = new Map(
        items.flatMap((item) => (item.supplierSku ? [[item.supplierSku.toUpperCase(), item] as const] : [])),
      )
      let pending: (typeof orderLines.$inferSelect)[] = []
      if (params.orderId) {
        const [order] = await db
          .select()
          .from(orders)
          .where(and(eq(orders.companyId, params.companyId), eq(orders.id, params.orderId)))
        if (!order) throw new OrderNotFoundError(params.orderId)
        if (supplier && order.supplierId !== supplier.id) pending = []
        else
          pending = (await db.select().from(orderLines).where(eq(orderLines.orderId, order.id))).filter(
            (line) => compare(parseDecimal(pendingQuantity(line)), ZERO) > 0,
          )
      }
      const usedOrderLines = new Set<string>()
      const lines: NfePreviewLine[] = nfe.items.flatMap((item) => {
        const supplierItem = bySku.get(item.supplierSku.toUpperCase())
        const orderLine = pending.find(
          (line) =>
            !usedOrderLines.has(line.id) &&
            ((supplierItem && line.supplierItemId === supplierItem.id) ||
              (line.supplierSku !== null && line.supplierSku.toUpperCase() === item.supplierSku.toUpperCase())),
        )
        if (orderLine) usedOrderLines.add(orderLine.id)
        const batches = item.batches.length > 0 ? item.batches : [null]
        // Um item com vários lotes vira uma linha por lote (cada um com a sua validade).
        return batches.map((batch) => ({
          itemNumber: item.itemNumber,
          supplierSku: item.supplierSku,
          description: item.description,
          unit: item.unit,
          quantity: batch ? batch.quantity : item.quantity,
          unitPrice: item.unitPrice,
          total: item.total,
          batchCode: batch?.batchCode ?? null,
          expiresAt: batch?.expiresAt ?? null,
          supplierItemId: supplierItem?.id ?? null,
          itemRef: supplierItem?.itemRef ?? orderLine?.itemRef ?? null,
          itemName: supplierItem?.itemName ?? orderLine?.itemName ?? null,
          unitsPerPurchase: supplierItem ? normalizeDecimal(supplierItem.unitsPerPurchase) : null,
          stockUnit: (supplierItem?.stockUnit ?? orderLine?.stockUnit ?? null) as NfePreviewLine['stockUnit'],
          orderLineId: orderLine?.id ?? null,
        }))
      })
      return {
        accessKey: nfe.accessKey,
        number: nfe.number,
        series: nfe.series,
        issuedAt: nfe.issuedAt,
        issuer: { document: nfe.issuer.document, name: nfe.issuer.name },
        supplierId: supplier?.id ?? null,
        alreadyReceivedReceiptId: existing?.id ?? null,
        freight: nfe.totals.freight,
        discount: nfe.totals.discount,
        total: nfe.totals.total,
        installments: nfe.installments.map((installment, index) => ({
          number: index + 1,
          dueDate: installment.dueDate,
          amount: installment.amount,
        })),
        lines,
      }
    },
  }
}

export type NfeService = ReturnType<typeof createNfeService>
