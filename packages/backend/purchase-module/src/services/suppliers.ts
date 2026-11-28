/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Fornecedores e o que cada um vende. Tudo por empresa do token: id de outra empresa responde 404.
 */

import {
  PurchaseItemNotFoundError,
  SupplierDocumentTakenError,
  SupplierInUseError,
  SupplierItemNotFoundError,
  SupplierItemTakenError,
  SupplierNotFoundError,
  type CatalogItem,
  type CreateSupplierData,
  type CreateSupplierItemData,
  type ListSupplierItemsQuery,
  type ListSuppliersQuery,
  type Supplier,
  type SupplierItem,
  type UpdateSupplierData,
  type UpdateSupplierItemData,
} from '@adatechnology/purchase-contracts'
import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from 'drizzle-orm'

import { orders, receipts, supplierItems, suppliers, type SupplierItemRow, type SupplierRow } from '../schema/schema'
import { assertEnabled, paginated, type PurchaseDependencies } from '../shared/context'
import { toSupplier, toSupplierItem } from '../shared/mappers'
import { isUniqueViolation, likePattern } from '../shared/postgresErrors'

const SORT_COLUMNS = { name: suppliers.name, createdAt: suppliers.createdAt, updatedAt: suppliers.updatedAt } as const

function defined<T extends Record<string, unknown>>(values: T): Partial<T> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Partial<T>
}

async function guard<TResult>(work: () => Promise<TResult>, onUnique: () => Error): Promise<TResult> {
  try {
    return await work()
  } catch (error) {
    if (isUniqueViolation(error)) throw onUnique()
    throw error
  }
}

export async function findSupplierRow(
  dependencies: PurchaseDependencies,
  companyId: string,
  supplierId: string,
): Promise<SupplierRow> {
  const [row] = await dependencies.db
    .select()
    .from(suppliers)
    .where(and(eq(suppliers.companyId, companyId), eq(suppliers.id, supplierId)))
  if (!row) throw new SupplierNotFoundError(supplierId)
  return row
}

/** Itens do catálogo ligado; sem porta, cada `itemRef` é aceito como veio (nome e unidade do próprio cadastro). */
export async function loadCatalogItems(
  dependencies: PurchaseDependencies,
  companyId: string,
  itemRefs: readonly string[],
): Promise<Map<string, CatalogItem> | null> {
  const catalog = dependencies.providers.catalog
  if (!catalog) return null
  const ids = [...new Set(itemRefs)]
  if (ids.length === 0) return new Map()
  const found = await catalog.findItems({ companyId, itemRefs: ids })
  return new Map(found.map((item) => [item.itemRef, item]))
}

export async function requireCatalogItems(
  dependencies: PurchaseDependencies,
  companyId: string,
  itemRefs: readonly string[],
): Promise<Map<string, CatalogItem> | null> {
  const found = await loadCatalogItems(dependencies, companyId, itemRefs)
  if (!found) return null
  for (const itemRef of itemRefs) if (!found.has(itemRef)) throw new PurchaseItemNotFoundError(itemRef)
  return found
}

export function createSupplierService(dependencies: PurchaseDependencies) {
  const { db } = dependencies

  async function findItemRow(companyId: string, id: string): Promise<SupplierItemRow> {
    const [row] = await db
      .select()
      .from(supplierItems)
      .where(and(eq(supplierItems.companyId, companyId), eq(supplierItems.id, id)))
    if (!row) throw new SupplierItemNotFoundError(id)
    return row
  }

  return {
    async create(params: { readonly companyId: string; readonly input: CreateSupplierData }): Promise<Supplier> {
      await assertEnabled(dependencies, params.companyId)
      const now = dependencies.clock.now()
      const { id, ...values } = params.input
      const [row] = await guard(
        () =>
          db
            .insert(suppliers)
            .values({ ...values, ...(id ? { id } : {}), companyId: params.companyId, createdAt: now, updatedAt: now })
            .returning(),
        () => new SupplierDocumentTakenError(),
      )
      return toSupplier(row as SupplierRow)
    },

    async get(params: { readonly companyId: string; readonly id: string }): Promise<Supplier> {
      await assertEnabled(dependencies, params.companyId)
      return toSupplier(await findSupplierRow(dependencies, params.companyId, params.id))
    },

    /** Para o `SupplierDirectoryPort` do estoque e outras leituras em lote do host. */
    async findMany(params: { readonly companyId: string; readonly ids: readonly string[] }): Promise<Supplier[]> {
      await assertEnabled(dependencies, params.companyId)
      if (params.ids.length === 0) return []
      const rows = await db
        .select()
        .from(suppliers)
        .where(and(eq(suppliers.companyId, params.companyId), inArray(suppliers.id, [...new Set(params.ids)])))
      return rows.map(toSupplier)
    },

    async list(params: { readonly companyId: string; readonly query: ListSuppliersQuery }) {
      await assertEnabled(dependencies, params.companyId)
      const { query } = params
      const conditions: SQL[] = [eq(suppliers.companyId, params.companyId)]
      if (query.isActive !== undefined) conditions.push(eq(suppliers.isActive, query.isActive))
      if (query.search) {
        const pattern = likePattern(query.search)
        conditions.push(
          or(
            ilike(suppliers.name, pattern),
            ilike(suppliers.document, pattern),
            ilike(suppliers.contactName, pattern),
            ilike(suppliers.email, pattern),
          ) as SQL,
        )
      }
      const where = and(...conditions) as SQL
      const column = SORT_COLUMNS[query.sort]
      const [rows, totals] = await Promise.all([
        db
          .select()
          .from(suppliers)
          .where(where)
          .orderBy(query.order === 'desc' ? desc(column) : asc(column), asc(suppliers.id))
          .limit(query.pageSize)
          .offset((query.page - 1) * query.pageSize),
        db.select({ total: count() }).from(suppliers).where(where),
      ])
      return paginated({
        rows,
        total: totals[0]?.total ?? 0,
        page: query.page,
        pageSize: query.pageSize,
        map: toSupplier,
      })
    },

    async update(params: {
      readonly companyId: string
      readonly id: string
      readonly input: UpdateSupplierData
    }): Promise<Supplier> {
      await assertEnabled(dependencies, params.companyId)
      const [row] = await guard(
        () =>
          db
            .update(suppliers)
            .set({ ...defined(params.input), updatedAt: dependencies.clock.now() })
            .where(and(eq(suppliers.companyId, params.companyId), eq(suppliers.id, params.id)))
            .returning(),
        () => new SupplierDocumentTakenError(),
      )
      if (!row) throw new SupplierNotFoundError(params.id)
      return toSupplier(row)
    },

    /** Com pedido ou recebimento, o histórico depende dele: 409 (desative). */
    async remove(params: { readonly companyId: string; readonly id: string }): Promise<void> {
      await assertEnabled(dependencies, params.companyId)
      await findSupplierRow(dependencies, params.companyId, params.id)
      const [order] = await db
        .select({ id: orders.id })
        .from(orders)
        .where(and(eq(orders.companyId, params.companyId), eq(orders.supplierId, params.id)))
        .limit(1)
      const [receipt] = await db
        .select({ id: receipts.id })
        .from(receipts)
        .where(and(eq(receipts.companyId, params.companyId), eq(receipts.supplierId, params.id)))
        .limit(1)
      if (order || receipt) throw new SupplierInUseError(params.id)
      await db.delete(suppliers).where(and(eq(suppliers.companyId, params.companyId), eq(suppliers.id, params.id)))
    },

    async createItem(params: {
      readonly companyId: string
      readonly supplierId: string
      readonly input: CreateSupplierItemData
    }): Promise<SupplierItem> {
      await assertEnabled(dependencies, params.companyId)
      await findSupplierRow(dependencies, params.companyId, params.supplierId)
      const { input } = params
      let stockUnit = input.stockUnit
      if (input.itemRef) {
        const catalog = await requireCatalogItems(dependencies, params.companyId, [input.itemRef])
        stockUnit = stockUnit ?? catalog?.get(input.itemRef)?.unit ?? null
      }
      const now = dependencies.clock.now()
      const [row] = await guard(
        () =>
          db
            .insert(supplierItems)
            .values({
              ...input,
              stockUnit,
              companyId: params.companyId,
              supplierId: params.supplierId,
              lastPriceAt: input.lastPrice === null ? null : now,
              createdAt: now,
              updatedAt: now,
            })
            .returning(),
        () => new SupplierItemTakenError(),
      )
      return toSupplierItem(row as SupplierItemRow)
    },

    async getItem(params: { readonly companyId: string; readonly id: string }): Promise<SupplierItem> {
      await assertEnabled(dependencies, params.companyId)
      return toSupplierItem(await findItemRow(params.companyId, params.id))
    },

    async listItems(params: { readonly companyId: string; readonly query: ListSupplierItemsQuery }) {
      await assertEnabled(dependencies, params.companyId)
      const { query } = params
      const conditions: SQL[] = [eq(supplierItems.companyId, params.companyId)]
      if (query.supplierId) conditions.push(eq(supplierItems.supplierId, query.supplierId))
      if (query.itemRef) conditions.push(eq(supplierItems.itemRef, query.itemRef))
      if (query.isActive !== undefined) conditions.push(eq(supplierItems.isActive, query.isActive))
      if (query.search) {
        const pattern = likePattern(query.search)
        conditions.push(or(ilike(supplierItems.itemName, pattern), ilike(supplierItems.supplierSku, pattern)) as SQL)
      }
      const where = and(...conditions) as SQL
      const [rows, totals] = await Promise.all([
        db
          .select()
          .from(supplierItems)
          .where(where)
          .orderBy(asc(supplierItems.itemName), asc(supplierItems.priority), asc(supplierItems.id))
          .limit(query.pageSize)
          .offset((query.page - 1) * query.pageSize),
        db.select({ total: count() }).from(supplierItems).where(where),
      ])
      return paginated({
        rows,
        total: totals[0]?.total ?? 0,
        page: query.page,
        pageSize: query.pageSize,
        map: toSupplierItem,
      })
    },

    async updateItem(params: {
      readonly companyId: string
      readonly id: string
      readonly input: UpdateSupplierItemData
    }): Promise<SupplierItem> {
      await assertEnabled(dependencies, params.companyId)
      const current = await findItemRow(params.companyId, params.id)
      if (params.input.itemRef) await requireCatalogItems(dependencies, params.companyId, [params.input.itemRef])
      const now = dependencies.clock.now()
      const priceChanged = params.input.lastPrice !== undefined && params.input.lastPrice !== current.lastPrice
      const [row] = await guard(
        () =>
          db
            .update(supplierItems)
            .set({ ...defined(params.input), ...(priceChanged ? { lastPriceAt: now } : {}), updatedAt: now })
            .where(and(eq(supplierItems.companyId, params.companyId), eq(supplierItems.id, params.id)))
            .returning(),
        () => new SupplierItemTakenError(),
      )
      return toSupplierItem(row as SupplierItemRow)
    },

    async removeItem(params: { readonly companyId: string; readonly id: string }): Promise<void> {
      await assertEnabled(dependencies, params.companyId)
      const rows = await db
        .delete(supplierItems)
        .where(and(eq(supplierItems.companyId, params.companyId), eq(supplierItems.id, params.id)))
        .returning({ id: supplierItems.id })
      if (rows.length === 0) throw new SupplierItemNotFoundError(params.id)
    },
  }
}

export type SupplierService = ReturnType<typeof createSupplierService>
