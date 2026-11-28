/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Fornecedores da empresa, preferidos por insumo e último preço pago (do lote mais recente com custo). Tudo por
 * empresa do token: id de outra empresa responde 404.
 */

import {
  convertQuantity,
  formatDecimal,
  multiply,
  normalizeDecimal,
  ONE,
  parseDecimal,
  type Paginated,
  type RecipeUnit,
} from '@adatechnology/recipe-contracts'
import {
  StockSupplierDocumentTakenError,
  StockSupplierInUseError,
  StockSupplierNotFoundError,
  type CreateSupplierData,
  type IngredientSupplier,
  type IngredientSupplierData,
  type LastPurchase,
  type LastPurchasesQuery,
  type ListSuppliersQuery,
  type StockIngredient,
  type Supplier,
  type UpdateSupplierData,
} from '@adatechnology/stock-contracts'

import type { SupplierRow } from '../schema/schema'
import { isUniqueViolation } from '../shared/postgresErrors'
import { assertStockEnabled, loadIngredients, requireIngredient } from '../shared/stockContext'
import {
  analyticsStore,
  assertSuppliersEditable,
  mirrorSupplier,
  requireSupplier,
  supplierStore,
} from '../shared/supplierContext'
import { toPaginated } from '../shared/toContract'
import type { LastPurchaseRow, StockDependencies } from './stockModule.types'

export function toSupplier(row: SupplierRow): Supplier {
  return {
    id: row.id,
    name: row.name,
    document: row.document,
    contactName: row.contactName,
    email: row.email,
    phone: row.phone,
    notes: row.notes,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

async function withDocumentGuard<TResult>(work: () => Promise<TResult>): Promise<TResult> {
  try {
    return await work()
  } catch (error) {
    if (isUniqueViolation(error)) throw new StockSupplierDocumentTakenError()
    throw error
  }
}

export class CreateSupplierUseCase {
  constructor(private readonly dependencies: StockDependencies) {}

  async execute(params: { readonly companyId: string; readonly input: CreateSupplierData }): Promise<Supplier> {
    await assertStockEnabled(this.dependencies, params.companyId)
    assertSuppliersEditable(this.dependencies)
    const now = this.dependencies.clock.now()
    const row = await withDocumentGuard(() =>
      supplierStore(this.dependencies).insert({
        ...params.input,
        companyId: params.companyId,
        createdAt: now,
        updatedAt: now,
      }),
    )
    return toSupplier(row)
  }
}

export class GetSupplierUseCase {
  constructor(private readonly dependencies: StockDependencies) {}

  async execute(params: { readonly companyId: string; readonly id: string }): Promise<Supplier> {
    await assertStockEnabled(this.dependencies, params.companyId)
    return toSupplier(await requireSupplier({ dependencies: this.dependencies, ...params, supplierId: params.id }))
  }
}

export class ListSuppliersUseCase {
  constructor(private readonly dependencies: StockDependencies) {}

  async execute(params: {
    readonly companyId: string
    readonly query: ListSuppliersQuery
  }): Promise<Paginated<Supplier>> {
    await assertStockEnabled(this.dependencies, params.companyId)
    const directory = this.dependencies.supplierDirectory
    if (directory?.listSuppliers) {
      const page = await directory.listSuppliers({
        companyId: params.companyId,
        page: params.query.page,
        pageSize: params.query.pageSize,
        ...(params.query.search ? { search: params.query.search } : {}),
        ...(params.query.isActive !== undefined ? { isActive: params.query.isActive } : {}),
      })
      const rows = []
      for (const supplier of page.rows) rows.push(await mirrorSupplier(this.dependencies, params.companyId, supplier))
      return toPaginated({
        rows,
        total: page.total,
        page: params.query.page,
        pageSize: params.query.pageSize,
        map: toSupplier,
      })
    }
    const page = await supplierStore(this.dependencies).list({ ...params.query, companyId: params.companyId })
    return toPaginated({ ...page, page: params.query.page, pageSize: params.query.pageSize, map: toSupplier })
  }
}

export class UpdateSupplierUseCase {
  constructor(private readonly dependencies: StockDependencies) {}

  async execute(params: {
    readonly companyId: string
    readonly id: string
    readonly input: UpdateSupplierData
  }): Promise<Supplier> {
    await assertStockEnabled(this.dependencies, params.companyId)
    assertSuppliersEditable(this.dependencies)
    const values = Object.fromEntries(Object.entries(params.input).filter(([, value]) => value !== undefined))
    const row = await withDocumentGuard(() =>
      supplierStore(this.dependencies).update({
        companyId: params.companyId,
        id: params.id,
        values: { ...values, updatedAt: this.dependencies.clock.now() },
      }),
    )
    if (!row) throw new StockSupplierNotFoundError(params.id)
    return toSupplier(row)
  }
}

/** Fornecedor com lote recebido não sai: o histórico de compras depende dele (desative). */
export class DeleteSupplierUseCase {
  constructor(private readonly dependencies: StockDependencies) {}

  async execute(params: { readonly companyId: string; readonly id: string }): Promise<void> {
    await assertStockEnabled(this.dependencies, params.companyId)
    assertSuppliersEditable(this.dependencies)
    const store = supplierStore(this.dependencies)
    await requireSupplier({ dependencies: this.dependencies, companyId: params.companyId, supplierId: params.id })
    if (await store.hasBatches(params)) throw new StockSupplierInUseError(params.id)
    if (!(await store.remove(params))) throw new StockSupplierNotFoundError(params.id)
  }
}

/** Custo por unidade `from` expresso por unidade `to` (R$ 0,01/g → R$ 10/kg); incompatível fica como está. */
export function costPerTargetUnit(params: {
  readonly costPerUnit: string
  readonly from: string
  readonly to: string
}): {
  costPerUnit: string
  unit: RecipeUnit
} {
  const fromInTarget = convertQuantity({ quantity: ONE, from: params.to as RecipeUnit, to: params.from as RecipeUnit })
  if (!fromInTarget) return { costPerUnit: normalizeDecimal(params.costPerUnit), unit: params.from as RecipeUnit }
  return {
    costPerUnit: formatDecimal(multiply(parseDecimal(params.costPerUnit), fromInTarget)),
    unit: params.to as RecipeUnit,
  }
}

function toLastPurchase(params: {
  readonly row: LastPurchaseRow
  readonly supplierName: string | null
  readonly ingredient: StockIngredient | undefined
}): LastPurchase {
  const { row } = params
  const cost = costPerTargetUnit({
    costPerUnit: row.costPerUnit,
    from: row.unit,
    to: params.ingredient?.unit ?? row.unit,
  })
  return {
    ingredientId: row.ingredientId,
    supplierId: row.supplierId,
    supplierName: params.supplierName,
    costPerUnit: cost.costPerUnit,
    unit: cost.unit,
    receivedAt: row.receivedAt.toISOString(),
    batchId: row.batchId,
  }
}

async function loadLastPurchases(params: {
  readonly dependencies: StockDependencies
  readonly companyId: string
  readonly query: LastPurchasesQuery
}): Promise<{ rows: LastPurchase[]; total: number }> {
  const { dependencies, companyId, query } = params
  const page = await analyticsStore(dependencies).lastPurchases({
    companyId,
    page: query.page,
    pageSize: query.pageSize,
    ...(query.ingredientId ? { ingredientId: query.ingredientId } : {}),
    ...(query.supplierId ? { supplierId: query.supplierId } : {}),
  })
  const [ingredients, suppliers] = await Promise.all([
    loadIngredients({ dependencies, companyId, ingredientIds: page.rows.map((row) => row.ingredientId) }),
    supplierStore(dependencies).findMany({ companyId, ids: [...new Set(page.rows.map((row) => row.supplierId))] }),
  ])
  const names = new Map(suppliers.map((supplier) => [supplier.id, supplier.name]))
  return {
    total: page.total,
    rows: page.rows.map((row) =>
      toLastPurchase({
        row,
        supplierName: names.get(row.supplierId) ?? null,
        ingredient: ingredients.get(row.ingredientId),
      }),
    ),
  }
}

/** Para a sugestão de compra: último custo pago e data, por insumo e fornecedor. */
export class ListLastPurchasesUseCase {
  constructor(private readonly dependencies: StockDependencies) {}

  async execute(params: {
    readonly companyId: string
    readonly query: LastPurchasesQuery
  }): Promise<Paginated<LastPurchase>> {
    await assertStockEnabled(this.dependencies, params.companyId)
    const { rows, total } = await loadLastPurchases({ dependencies: this.dependencies, ...params })
    return toPaginated({ rows, total, page: params.query.page, pageSize: params.query.pageSize, map: (row) => row })
  }
}

export class ListIngredientSuppliersUseCase {
  constructor(private readonly dependencies: StockDependencies) {}

  async execute(params: { readonly companyId: string; readonly ingredientId: string }): Promise<IngredientSupplier[]> {
    const { dependencies } = this
    await assertStockEnabled(dependencies, params.companyId)
    await requireIngredient({ dependencies, ...params })
    const [links, purchases] = await Promise.all([
      supplierStore(dependencies).listIngredientLinks(params),
      loadLastPurchases({
        dependencies,
        companyId: params.companyId,
        query: { ingredientId: params.ingredientId, page: 1, pageSize: 100 },
      }),
    ])
    const lastBySupplier = new Map(purchases.rows.map((purchase) => [purchase.supplierId, purchase]))
    return links.map((link) => ({
      ingredientId: link.ingredientId,
      supplierId: link.supplierId,
      supplierName: link.supplierName,
      isSupplierActive: link.isSupplierActive,
      supplierSku: link.supplierSku,
      packSize: link.packSize,
      packUnit: (link.packUnit ?? null) as RecipeUnit | null,
      lastPrice: link.lastPrice,
      priority: link.priority,
      lastPurchase: lastBySupplier.get(link.supplierId) ?? null,
    }))
  }
}

export class SetIngredientSupplierUseCase {
  constructor(private readonly dependencies: StockDependencies) {}

  async execute(params: {
    readonly companyId: string
    readonly ingredientId: string
    readonly supplierId: string
    readonly input: IngredientSupplierData
  }): Promise<IngredientSupplier[]> {
    const { dependencies } = this
    await assertStockEnabled(dependencies, params.companyId)
    await Promise.all([
      requireIngredient({ dependencies, companyId: params.companyId, ingredientId: params.ingredientId }),
      requireSupplier({ dependencies, companyId: params.companyId, supplierId: params.supplierId }),
    ])
    await supplierStore(dependencies).upsertIngredientLink({
      ...params,
      values: params.input,
      now: dependencies.clock.now(),
    })
    return new ListIngredientSuppliersUseCase(dependencies).execute(params)
  }
}

export class RemoveIngredientSupplierUseCase {
  constructor(private readonly dependencies: StockDependencies) {}

  async execute(params: {
    readonly companyId: string
    readonly ingredientId: string
    readonly supplierId: string
  }): Promise<void> {
    await assertStockEnabled(this.dependencies, params.companyId)
    if (!(await supplierStore(this.dependencies).removeIngredientLink(params)))
      throw new StockSupplierNotFoundError(params.supplierId)
  }
}
