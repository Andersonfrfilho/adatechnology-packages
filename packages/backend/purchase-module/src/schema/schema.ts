/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Schema `purchase`. Quantidade e preço em numeric(14,4), dinheiro de pedido e nota em numeric(14,2). `item_ref` é
 * texto opaco (o catálogo ligado decide o formato); sem catálogo, o item é só o nome com unidade.
 */

import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

export const purchaseSchema = pgSchema('purchase')

export const suppliers = purchaseSchema.table(
  'suppliers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id').notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    document: varchar('document', { length: 20 }),
    contactName: varchar('contact_name', { length: 120 }),
    email: varchar('email', { length: 254 }),
    phone: varchar('phone', { length: 30 }),
    whatsapp: varchar('whatsapp', { length: 30 }),
    paymentTermDays: integer('payment_term_days')
      .array()
      .notNull()
      .default(sql`'{0}'::integer[]`),
    leadTimeDays: integer('lead_time_days'),
    minimumOrderAmount: numeric('minimum_order_amount', { precision: 14, scale: 2 }),
    deliveryWeekdays: integer('delivery_weekdays')
      .array()
      .notNull()
      .default(sql`'{}'::integer[]`),
    notes: text('notes').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_purchase_suppliers_company_name').on(table.companyId, table.name),
    uniqueIndex('uq_purchase_suppliers_company_document')
      .on(table.companyId, table.document)
      .where(sql`"document" is not null`),
  ],
)

export const supplierItems = purchaseSchema.table(
  'supplier_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id').notNull(),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id, { onDelete: 'cascade' }),
    itemRef: varchar('item_ref', { length: 128 }),
    itemName: varchar('item_name', { length: 160 }).notNull(),
    supplierSku: varchar('supplier_sku', { length: 100 }),
    purchaseUnit: varchar('purchase_unit', { length: 12 }).notNull(),
    unitsPerPurchase: numeric('units_per_purchase', { precision: 14, scale: 4 }).notNull().default('1'),
    stockUnit: varchar('stock_unit', { length: 8 }),
    lastPrice: numeric('last_price', { precision: 14, scale: 4 }),
    lastPriceAt: timestamp('last_price_at', { withTimezone: true }),
    priority: integer('priority').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_purchase_supplier_items_item').on(table.companyId, table.itemRef),
    uniqueIndex('uq_purchase_supplier_items_sku')
      .on(table.companyId, table.supplierId, table.supplierSku)
      .where(sql`"supplier_sku" is not null`),
    uniqueIndex('uq_purchase_supplier_items_ref')
      .on(table.companyId, table.supplierId, table.itemRef)
      .where(sql`"item_ref" is not null`),
    check('purchase_supplier_items_units_positive', sql`"units_per_purchase" > 0`),
    check('purchase_supplier_items_price_not_negative', sql`"last_price" is null or "last_price" >= 0`),
  ],
)

/** Próximo número de pedido por empresa (`UPDATE ... RETURNING` serializa a corrida). */
export const orderCounters = purchaseSchema.table('order_counters', {
  companyId: uuid('company_id').primaryKey(),
  lastNumber: integer('last_number').notNull().default(0),
})

export const orders = purchaseSchema.table(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id').notNull(),
    number: integer('number').notNull(),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    expectedAt: date('expected_at', { mode: 'string' }),
    notes: text('notes').notNull().default(''),
    subtotal: numeric('subtotal', { precision: 14, scale: 2 }).notNull().default('0'),
    freight: numeric('freight', { precision: 14, scale: 2 }).notNull().default('0'),
    discount: numeric('discount', { precision: 14, scale: 2 }).notNull().default('0'),
    total: numeric('total', { precision: 14, scale: 2 }).notNull().default('0'),
    paymentTermDays: integer('payment_term_days')
      .array()
      .notNull()
      .default(sql`'{0}'::integer[]`),
    requiresApproval: boolean('requires_approval').notNull().default(false),
    createdBy: varchar('created_by', { length: 128 }),
    submittedBy: varchar('submitted_by', { length: 128 }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    approvedBy: varchar('approved_by', { length: 128 }),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    rejectionReason: varchar('rejection_reason', { length: 500 }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    sentVia: varchar('sent_via', { length: 12 }),
    canceledAt: timestamp('canceled_at', { withTimezone: true }),
    cancelReason: varchar('cancel_reason', { length: 500 }),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    lastLateAlertAt: date('last_late_alert_at', { mode: 'string' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_purchase_orders_company_number').on(table.companyId, table.number),
    index('idx_purchase_orders_company_status').on(table.companyId, table.status, table.createdAt),
    index('idx_purchase_orders_supplier').on(table.companyId, table.supplierId),
    // Varredura de atraso e "a caminho": só pedido aberto.
    index('idx_purchase_orders_open_expected')
      .on(table.expectedAt)
      .where(sql`"status" in ('approved', 'sent', 'partially_received')`),
  ],
)

export const orderLines = purchaseSchema.table(
  'order_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    companyId: uuid('company_id').notNull(),
    position: integer('position').notNull(),
    supplierItemId: uuid('supplier_item_id').references(() => supplierItems.id, { onDelete: 'set null' }),
    itemRef: varchar('item_ref', { length: 128 }),
    itemName: varchar('item_name', { length: 160 }).notNull(),
    supplierSku: varchar('supplier_sku', { length: 100 }),
    purchaseUnit: varchar('purchase_unit', { length: 12 }).notNull(),
    unitsPerPurchase: numeric('units_per_purchase', { precision: 14, scale: 4 }).notNull().default('1'),
    stockUnit: varchar('stock_unit', { length: 8 }),
    quantity: numeric('quantity', { precision: 14, scale: 4 }).notNull(),
    unitPrice: numeric('unit_price', { precision: 14, scale: 4 }).notNull().default('0'),
    lineTotal: numeric('line_total', { precision: 14, scale: 2 }).notNull().default('0'),
    receivedQuantity: numeric('received_quantity', { precision: 14, scale: 4 }).notNull().default('0'),
    canceledQuantity: numeric('canceled_quantity', { precision: 14, scale: 4 }).notNull().default('0'),
    notes: varchar('notes', { length: 500 }),
  },
  (table) => [
    index('idx_purchase_order_lines_order').on(table.orderId, table.position),
    index('idx_purchase_order_lines_item').on(table.companyId, table.itemRef),
    check('purchase_order_lines_quantity_positive', sql`"quantity" > 0`),
    check('purchase_order_lines_units_positive', sql`"units_per_purchase" > 0`),
  ],
)

export const receipts = purchaseSchema.table(
  'receipts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    companyId: uuid('company_id').notNull(),
    orderId: uuid('order_id').references(() => orders.id),
    supplierId: uuid('supplier_id')
      .notNull()
      .references(() => suppliers.id),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull(),
    invoiceNumber: varchar('invoice_number', { length: 30 }),
    invoiceKey: varchar('invoice_key', { length: 44 }),
    invoiceIssuedAt: timestamp('invoice_issued_at', { withTimezone: true }),
    subtotal: numeric('subtotal', { precision: 14, scale: 2 }).notNull(),
    freight: numeric('freight', { precision: 14, scale: 2 }).notNull().default('0'),
    discount: numeric('discount', { precision: 14, scale: 2 }).notNull().default('0'),
    total: numeric('total', { precision: 14, scale: 2 }).notNull(),
    notes: text('notes').notNull().default(''),
    actorId: varchar('actor_id', { length: 128 }),
    idempotencyKey: varchar('idempotency_key', { length: 128 }),
    /** Parcelas combinadas no recebimento (JSON `[{number,dueDate,amount}]`), usadas pela conta a pagar. */
    installments: text('installments').notNull().default('[]'),
    stockStatus: varchar('stock_status', { length: 10 }).notNull().default('skipped'),
    payableStatus: varchar('payable_status', { length: 10 }).notNull().default('skipped'),
    payableRef: varchar('payable_ref', { length: 200 }),
    paymentStatus: varchar('payment_status', { length: 10 }).notNull().default('none'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_purchase_receipts_company_received').on(table.companyId, table.receivedAt),
    index('idx_purchase_receipts_order').on(table.orderId),
    uniqueIndex('uq_purchase_receipts_invoice_key')
      .on(table.companyId, table.invoiceKey)
      .where(sql`"invoice_key" is not null`),
    uniqueIndex('uq_purchase_receipts_idempotency')
      .on(table.companyId, table.idempotencyKey)
      .where(sql`"idempotency_key" is not null`),
    index('idx_purchase_receipts_failed')
      .on(table.companyId)
      .where(sql`"stock_status" = 'failed' or "payable_status" = 'failed'`),
  ],
)

export const receiptLines = purchaseSchema.table(
  'receipt_lines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    receiptId: uuid('receipt_id')
      .notNull()
      .references(() => receipts.id, { onDelete: 'cascade' }),
    companyId: uuid('company_id').notNull(),
    position: integer('position').notNull(),
    orderLineId: uuid('order_line_id').references(() => orderLines.id, { onDelete: 'set null' }),
    supplierItemId: uuid('supplier_item_id').references(() => supplierItems.id, { onDelete: 'set null' }),
    itemRef: varchar('item_ref', { length: 128 }),
    itemName: varchar('item_name', { length: 160 }).notNull(),
    supplierSku: varchar('supplier_sku', { length: 100 }),
    purchaseUnit: varchar('purchase_unit', { length: 12 }).notNull(),
    unitsPerPurchase: numeric('units_per_purchase', { precision: 14, scale: 4 }).notNull().default('1'),
    stockUnit: varchar('stock_unit', { length: 8 }),
    quantity: numeric('quantity', { precision: 14, scale: 4 }).notNull(),
    unitPrice: numeric('unit_price', { precision: 14, scale: 4 }).notNull(),
    lineTotal: numeric('line_total', { precision: 14, scale: 2 }).notNull(),
    allocated: numeric('allocated', { precision: 14, scale: 2 }).notNull().default('0'),
    landedUnitCost: numeric('landed_unit_cost', { precision: 14, scale: 4 }),
    batchCode: varchar('batch_code', { length: 100 }),
    expiresAt: date('expires_at', { mode: 'string' }),
    divergence: varchar('divergence', { length: 10 }).notNull().default('none'),
    divergenceReason: varchar('divergence_reason', { length: 500 }),
    stockStatus: varchar('stock_status', { length: 10 }).notNull().default('skipped'),
  },
  (table) => [
    index('idx_purchase_receipt_lines_receipt').on(table.receiptId, table.position),
    // Histórico de preço e custo médio por item.
    index('idx_purchase_receipt_lines_item').on(table.companyId, table.itemRef),
    index('idx_purchase_receipt_lines_supplier_item').on(table.supplierItemId),
    check('purchase_receipt_lines_quantity_positive', sql`"quantity" > 0`),
  ],
)

/** Pagamentos informados pela porta de contas (`onOccurrenceSettled` do `expense-module`), por recebimento. */
export const receiptPayments = purchaseSchema.table(
  'receipt_payments',
  {
    companyId: uuid('company_id').notNull(),
    receiptId: uuid('receipt_id')
      .notNull()
      .references(() => receipts.id, { onDelete: 'cascade' }),
    installmentNumber: integer('installment_number').notNull(),
    paidAmount: numeric('paid_amount', { precision: 14, scale: 2 }).notNull(),
    paidAt: date('paid_at', { mode: 'string' }).notNull(),
  },
  (table) => [primaryKey({ columns: [table.receiptId, table.installmentNumber] })],
)

export type SupplierRow = typeof suppliers.$inferSelect
export type NewSupplierRow = typeof suppliers.$inferInsert
export type SupplierItemRow = typeof supplierItems.$inferSelect
export type NewSupplierItemRow = typeof supplierItems.$inferInsert
export type OrderRow = typeof orders.$inferSelect
export type NewOrderRow = typeof orders.$inferInsert
export type OrderLineRow = typeof orderLines.$inferSelect
export type NewOrderLineRow = typeof orderLines.$inferInsert
export type ReceiptRow = typeof receipts.$inferSelect
export type NewReceiptRow = typeof receipts.$inferInsert
export type ReceiptLineRow = typeof receiptLines.$inferSelect
export type NewReceiptLineRow = typeof receiptLines.$inferInsert
export type ReceiptPaymentRow = typeof receiptPayments.$inferSelect
