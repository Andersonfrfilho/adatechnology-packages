/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Fornecedores da empresa, preferidos por insumo e o último preço pago (dos lotes recebidos). Base de
 * uma sugestão de compra futura: o estoque guarda os dados, não decide a compra.
 */

import type { RecipeUnit } from '@adatechnology/recipe-contracts'

export type Supplier = {
  readonly id: string
  readonly name: string
  /** CPF/CNPJ só com dígitos (ou alfanumérico), sem máscara. */
  readonly document: string | null
  readonly contactName: string | null
  readonly email: string | null
  readonly phone: string | null
  readonly notes: string
  readonly isActive: boolean
  readonly createdAt: string
  readonly updatedAt: string
}

export const SUPPLIER_SORT = { NAME: 'name', CREATED_AT: 'createdAt', UPDATED_AT: 'updatedAt' } as const
export type SupplierSort = (typeof SUPPLIER_SORT)[keyof typeof SUPPLIER_SORT]
export const SUPPLIER_SORTS = Object.values(SUPPLIER_SORT) as readonly SupplierSort[]

export const SORT_ORDER = { ASC: 'asc', DESC: 'desc' } as const
export type SortOrder = (typeof SORT_ORDER)[keyof typeof SORT_ORDER]

export type LastPurchase = {
  readonly ingredientId: string
  readonly supplierId: string
  readonly supplierName: string | null
  /** Custo por unidade do lote, na unidade atual do insumo. */
  readonly costPerUnit: string
  readonly unit: RecipeUnit
  readonly receivedAt: string
  readonly batchId: string
}

export type IngredientSupplier = {
  readonly ingredientId: string
  readonly supplierId: string
  readonly supplierName: string
  readonly isSupplierActive: boolean
  readonly supplierSku: string | null
  /** Tamanho da embalagem comprada (ex.: saco de 25 kg). */
  readonly packSize: string | null
  readonly packUnit: RecipeUnit | null
  /** Último preço informado à mão (da embalagem, se houver; senão da unidade). */
  readonly lastPrice: string | null
  /** Menor = preferido primeiro. */
  readonly priority: number
  /** Da última entrada de lote com custo deste fornecedor, se houver. */
  readonly lastPurchase: LastPurchase | null
}
