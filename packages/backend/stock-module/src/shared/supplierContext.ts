/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { StockConfigMissingError, StockSupplierNotFoundError } from '@adatechnology/stock-contracts'

import type { SupplierRow } from '../schema/schema'
import type { StockAnalyticsPort, StockDependencies, SupplierStorePort } from '../use-cases/stockModule.types'

export function supplierStore(dependencies: StockDependencies): SupplierStorePort {
  const store = dependencies.persistence.suppliers
  if (!store) throw new StockConfigMissingError('persistence.suppliers')
  return store
}

export function analyticsStore(dependencies: StockDependencies): StockAnalyticsPort {
  const store = dependencies.persistence.analytics
  if (!store) throw new StockConfigMissingError('persistence.analytics')
  return store
}

/** Fornecedor da empresa (BOLA: id de outra empresa = 404). */
export async function requireSupplier(params: {
  readonly dependencies: StockDependencies
  readonly companyId: string
  readonly supplierId: string
}): Promise<SupplierRow> {
  const row = await supplierStore(params.dependencies).find({ companyId: params.companyId, id: params.supplierId })
  if (!row) throw new StockSupplierNotFoundError(params.supplierId)
  return row
}
