/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  StockConfigMissingError,
  StockSupplierNotFoundError,
  StockSuppliersManagedExternallyError,
  type DirectorySupplier,
} from '@adatechnology/stock-contracts'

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

/** Espelha (mesmo id) o fornecedor do diretório, para o lote e os preferidos apontarem para ele. */
export async function mirrorSupplier(
  dependencies: StockDependencies,
  companyId: string,
  supplier: DirectorySupplier,
): Promise<SupplierRow> {
  const store = supplierStore(dependencies)
  if (!store.upsertMirror) throw new StockConfigMissingError('persistence.suppliers.upsertMirror')
  const now = dependencies.clock.now()
  return store.upsertMirror({
    id: supplier.id,
    companyId,
    name: supplier.name.slice(0, 160),
    document: supplier.document,
    contactName: supplier.contactName,
    email: supplier.email,
    phone: supplier.phone,
    notes: '',
    isActive: supplier.isActive,
    createdAt: now,
    updatedAt: now,
  })
}

/** Com o diretório ligado, criar/alterar/excluir fornecedor é no outro módulo. */
export function assertSuppliersEditable(dependencies: StockDependencies): void {
  if (dependencies.supplierDirectory) throw new StockSuppliersManagedExternallyError()
}

/** Fornecedor da empresa (BOLA: id de outra empresa = 404). Com o diretório, a verdade é a de lá. */
export async function requireSupplier(params: {
  readonly dependencies: StockDependencies
  readonly companyId: string
  readonly supplierId: string
}): Promise<SupplierRow> {
  const directory = params.dependencies.supplierDirectory
  if (directory) {
    const [found] = await directory.findSuppliers({ companyId: params.companyId, ids: [params.supplierId] })
    if (!found || found.id !== params.supplierId) throw new StockSupplierNotFoundError(params.supplierId)
    return mirrorSupplier(params.dependencies, params.companyId, found)
  }
  const row = await supplierStore(params.dependencies).find({ companyId: params.companyId, id: params.supplierId })
  if (!row) throw new StockSupplierNotFoundError(params.supplierId)
  return row
}
