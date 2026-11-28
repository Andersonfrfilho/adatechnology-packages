/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export { createPurchaseModule } from './PurchaseModule'
export type { PurchaseModule, CreatePurchaseModuleParams } from './PurchaseModule'
export type { PurchaseProviders, PurchaseDependencies } from './shared/context'

export { createPurchaseRoutes } from './http/routes'
export type { CreatePurchaseRoutesParams } from './http/routes'

export { runPurchaseMigrations, purchaseMigrationsFolder, PURCHASE_MIGRATIONS_TABLE } from './runMigrations'
export type { RunPurchaseMigrationsParams } from './runMigrations'
export type { PurchaseDatabase, DrizzleMigrateFunction } from './database.types'

export {
  purchaseSchema,
  suppliers,
  supplierItems,
  orderCounters,
  orders,
  orderLines,
  receipts,
  receiptLines,
  receiptPayments,
} from './schema/schema'
export type {
  SupplierRow,
  SupplierItemRow,
  OrderRow,
  OrderLineRow,
  ReceiptRow,
  ReceiptLineRow,
  ReceiptPaymentRow,
} from './schema/schema'

export { receiptLineSourceKey, receiptPayableRef } from './services/receipts'
export type { ScanLateOrdersResult } from './services/jobs'
