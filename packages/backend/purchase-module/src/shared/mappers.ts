/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { normalizeDecimal, type RecipeUnit } from '@adatechnology/recipe-contracts'
import {
  isOrderLate,
  money,
  pendingQuantity,
  type DispatchChannel,
  type Divergence,
  type Installment,
  type IntegrationStatus,
  type OrderLine,
  type OrderStatus,
  type PaymentStatus,
  type PurchaseOrder,
  type PurchaseOrderSummary,
  type Receipt,
  type ReceiptLine,
  type Supplier,
  type SupplierItem,
} from '@adatechnology/purchase-contracts'
import { parseDecimal } from '@adatechnology/recipe-contracts'

import type { OrderLineRow, OrderRow, ReceiptLineRow, ReceiptRow, SupplierItemRow, SupplierRow } from '../schema/schema'

/** Bun SQL devolve `integer[]` como `Int32Array`; node-postgres, como array. */
export const intList = (value: ArrayLike<number> | null | undefined): number[] => Array.from(value ?? [])
const iso = (value: Date | null) => (value ? value.toISOString() : null)
const decimal = (value: string) => normalizeDecimal(value)
const moneyText = (value: string) => money(parseDecimal(value))

export function toSupplier(row: SupplierRow): Supplier {
  return {
    id: row.id,
    name: row.name,
    document: row.document,
    contactName: row.contactName,
    email: row.email,
    phone: row.phone,
    whatsapp: row.whatsapp,
    paymentTermDays: intList(row.paymentTermDays),
    leadTimeDays: row.leadTimeDays,
    minimumOrderAmount: row.minimumOrderAmount === null ? null : moneyText(row.minimumOrderAmount),
    deliveryWeekdays: intList(row.deliveryWeekdays),
    notes: row.notes,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function toSupplierItem(row: SupplierItemRow): SupplierItem {
  return {
    id: row.id,
    supplierId: row.supplierId,
    itemRef: row.itemRef,
    itemName: row.itemName,
    supplierSku: row.supplierSku,
    purchaseUnit: row.purchaseUnit,
    unitsPerPurchase: decimal(row.unitsPerPurchase),
    stockUnit: (row.stockUnit ?? null) as RecipeUnit | null,
    lastPrice: row.lastPrice === null ? null : decimal(row.lastPrice),
    lastPriceAt: iso(row.lastPriceAt),
    priority: row.priority,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function toOrderLine(row: OrderLineRow): OrderLine {
  return {
    id: row.id,
    position: row.position,
    supplierItemId: row.supplierItemId,
    itemRef: row.itemRef,
    itemName: row.itemName,
    supplierSku: row.supplierSku,
    purchaseUnit: row.purchaseUnit,
    unitsPerPurchase: decimal(row.unitsPerPurchase),
    stockUnit: (row.stockUnit ?? null) as RecipeUnit | null,
    quantity: decimal(row.quantity),
    unitPrice: decimal(row.unitPrice),
    lineTotal: moneyText(row.lineTotal),
    receivedQuantity: decimal(row.receivedQuantity),
    canceledQuantity: decimal(row.canceledQuantity),
    pendingQuantity: pendingQuantity(row),
    notes: row.notes,
  }
}

export function toOrderSummary(params: {
  readonly row: OrderRow
  readonly supplierName: string | null
  readonly lineCount: number
  readonly today: string
  readonly paymentStatus: PaymentStatus
}): PurchaseOrderSummary {
  const { row } = params
  return {
    id: row.id,
    number: row.number,
    supplierId: row.supplierId,
    supplierName: params.supplierName,
    status: row.status as OrderStatus,
    expectedAt: row.expectedAt,
    isLate: isOrderLate({ status: row.status as OrderStatus, expectedAt: row.expectedAt, today: params.today }),
    subtotal: moneyText(row.subtotal),
    freight: moneyText(row.freight),
    discount: moneyText(row.discount),
    total: moneyText(row.total),
    paymentTermDays: intList(row.paymentTermDays),
    notes: row.notes,
    requiresApproval: row.requiresApproval,
    createdBy: row.createdBy,
    submittedAt: iso(row.submittedAt),
    approvedBy: row.approvedBy,
    approvedAt: iso(row.approvedAt),
    rejectionReason: row.rejectionReason,
    sentAt: iso(row.sentAt),
    sentVia: (row.sentVia ?? null) as DispatchChannel | null,
    canceledAt: iso(row.canceledAt),
    cancelReason: row.cancelReason,
    closedAt: iso(row.closedAt),
    paymentStatus: params.paymentStatus,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    lineCount: params.lineCount,
  }
}

export function toOrder(params: {
  readonly row: OrderRow
  readonly supplierName: string | null
  readonly lines: readonly OrderLineRow[]
  readonly today: string
  readonly paymentStatus: PaymentStatus
}): PurchaseOrder {
  const summary: Partial<PurchaseOrderSummary> = toOrderSummary({ ...params, lineCount: params.lines.length })
  delete summary.lineCount
  return { ...(summary as Omit<PurchaseOrderSummary, 'lineCount'>), lines: params.lines.map(toOrderLine) }
}

export function toReceiptLine(row: ReceiptLineRow): ReceiptLine {
  return {
    id: row.id,
    orderLineId: row.orderLineId,
    itemRef: row.itemRef,
    itemName: row.itemName,
    supplierSku: row.supplierSku,
    purchaseUnit: row.purchaseUnit,
    unitsPerPurchase: decimal(row.unitsPerPurchase),
    stockUnit: (row.stockUnit ?? null) as RecipeUnit | null,
    quantity: decimal(row.quantity),
    unitPrice: decimal(row.unitPrice),
    lineTotal: moneyText(row.lineTotal),
    landedUnitCost: row.landedUnitCost === null ? null : decimal(row.landedUnitCost),
    batchCode: row.batchCode,
    expiresAt: row.expiresAt,
    divergence: row.divergence as Divergence,
    divergenceReason: row.divergenceReason,
    stockStatus: row.stockStatus as IntegrationStatus,
  }
}

export function toReceipt(params: {
  readonly row: ReceiptRow
  readonly lines: readonly ReceiptLineRow[]
  readonly supplierName: string | null
  readonly orderNumber: number | null
}): Receipt {
  const { row } = params
  return {
    id: row.id,
    orderId: row.orderId,
    orderNumber: params.orderNumber,
    supplierId: row.supplierId,
    supplierName: params.supplierName,
    receivedAt: row.receivedAt.toISOString(),
    invoiceNumber: row.invoiceNumber,
    invoiceKey: row.invoiceKey,
    invoiceIssuedAt: iso(row.invoiceIssuedAt),
    subtotal: moneyText(row.subtotal),
    freight: moneyText(row.freight),
    discount: moneyText(row.discount),
    total: moneyText(row.total),
    notes: row.notes,
    actorId: row.actorId,
    stockStatus: row.stockStatus as IntegrationStatus,
    payableStatus: row.payableStatus as IntegrationStatus,
    payableRef: row.payableRef,
    paymentStatus: row.paymentStatus as PaymentStatus,
    createdAt: row.createdAt.toISOString(),
    lines: params.lines.map(toReceiptLine),
  }
}

export function parseInstallments(text: string): Installment[] {
  try {
    const value = JSON.parse(text) as unknown
    return Array.isArray(value) ? (value as Installment[]) : []
  } catch {
    return []
  }
}
