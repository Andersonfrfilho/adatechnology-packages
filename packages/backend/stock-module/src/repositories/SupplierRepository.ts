/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { IngredientSupplierData, ListSuppliersQuery } from '@adatechnology/stock-contracts'
import { and, asc, count, desc, eq, ilike, inArray, or, type SQL } from 'drizzle-orm'

import type { StockDatabase } from '../database.types'
import { batches, ingredientSuppliers, suppliers, type NewSupplierRow, type SupplierRow } from '../schema/schema'
import { isUniqueViolation, likePattern } from '../shared/postgresErrors'
import type { IngredientLinkRow, Page, SupplierStorePort } from '../use-cases/stockModule.types'

const SORT_COLUMNS = {
  name: suppliers.name,
  createdAt: suppliers.createdAt,
  updatedAt: suppliers.updatedAt,
} as const

export class SupplierRepository implements SupplierStorePort {
  constructor(private readonly db: StockDatabase) {}

  async insert(values: NewSupplierRow): Promise<SupplierRow> {
    const [row] = await this.db.insert(suppliers).values(values).returning()
    return row as SupplierRow
  }

  /**
   * Espelho de fornecedor de outro módulo, mesmo id. Documento que já está noutro fornecedor local (cadastro antigo
   * do estoque) fica `null` no espelho em vez de recusar a entrada.
   */
  async upsertMirror(values: NewSupplierRow & { readonly id: string }): Promise<SupplierRow> {
    const write = (document: string | null | undefined) =>
      this.db
        .insert(suppliers)
        .values({ ...values, document: document ?? null })
        .onConflictDoUpdate({
          target: suppliers.id,
          set: {
            name: values.name,
            document: document ?? null,
            contactName: values.contactName ?? null,
            email: values.email ?? null,
            phone: values.phone ?? null,
            isActive: values.isActive ?? true,
            updatedAt: values.updatedAt ?? new Date(),
          },
          // Id de outra empresa nunca é sobrescrito.
          setWhere: eq(suppliers.companyId, values.companyId),
        })
        .returning()
    let rows: SupplierRow[]
    try {
      rows = await write(values.document)
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      rows = await write(null)
    }
    const row = rows[0]
    if (!row) throw new Error('stock: fornecedor espelhado de outra empresa')
    return row
  }

  async update(params: {
    companyId: string
    id: string
    values: Partial<Omit<NewSupplierRow, 'id' | 'companyId' | 'createdAt'>>
  }): Promise<SupplierRow | undefined> {
    const [row] = await this.db
      .update(suppliers)
      .set(params.values)
      .where(and(eq(suppliers.companyId, params.companyId), eq(suppliers.id, params.id)))
      .returning()
    return row
  }

  async find(params: { companyId: string; id: string }): Promise<SupplierRow | undefined> {
    const [row] = await this.db
      .select()
      .from(suppliers)
      .where(and(eq(suppliers.companyId, params.companyId), eq(suppliers.id, params.id)))
    return row
  }

  findMany(params: { companyId: string; ids: readonly string[] }): Promise<readonly SupplierRow[]> {
    if (params.ids.length === 0) return Promise.resolve([])
    return this.db
      .select()
      .from(suppliers)
      .where(and(eq(suppliers.companyId, params.companyId), inArray(suppliers.id, [...params.ids])))
  }

  async list(params: ListSuppliersQuery & { companyId: string }): Promise<Page<SupplierRow>> {
    const conditions: SQL[] = [eq(suppliers.companyId, params.companyId)]
    if (params.isActive !== undefined) conditions.push(eq(suppliers.isActive, params.isActive))
    if (params.search) {
      const pattern = likePattern(params.search)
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
    const column = SORT_COLUMNS[params.sort]
    const [rows, totals] = await Promise.all([
      this.db
        .select()
        .from(suppliers)
        .where(where)
        .orderBy(params.order === 'desc' ? desc(column) : asc(column), asc(suppliers.id))
        .limit(params.pageSize)
        .offset((params.page - 1) * params.pageSize),
      this.db.select({ total: count() }).from(suppliers).where(where),
    ])
    return { rows, total: totals[0]?.total ?? 0 }
  }

  async remove(params: { companyId: string; id: string }): Promise<boolean> {
    const rows = await this.db
      .delete(suppliers)
      .where(and(eq(suppliers.companyId, params.companyId), eq(suppliers.id, params.id)))
      .returning({ id: suppliers.id })
    return rows.length > 0
  }

  async hasBatches(params: { companyId: string; id: string }): Promise<boolean> {
    const rows = await this.db
      .select({ id: batches.id })
      .from(batches)
      .where(and(eq(batches.companyId, params.companyId), eq(batches.supplierId, params.id)))
      .limit(1)
    return rows.length > 0
  }

  async listIngredientLinks(params: {
    companyId: string
    ingredientId: string
  }): Promise<readonly IngredientLinkRow[]> {
    const rows = await this.db
      .select({ link: ingredientSuppliers, supplierName: suppliers.name, isSupplierActive: suppliers.isActive })
      .from(ingredientSuppliers)
      .innerJoin(suppliers, eq(suppliers.id, ingredientSuppliers.supplierId))
      .where(
        and(
          eq(ingredientSuppliers.companyId, params.companyId),
          eq(ingredientSuppliers.ingredientId, params.ingredientId),
          eq(suppliers.companyId, params.companyId),
        ),
      )
      .orderBy(asc(ingredientSuppliers.priority), asc(suppliers.name))
    return rows.map((row) => ({ ...row.link, supplierName: row.supplierName, isSupplierActive: row.isSupplierActive }))
  }

  async upsertIngredientLink(params: {
    companyId: string
    ingredientId: string
    supplierId: string
    values: IngredientSupplierData
    now: Date
  }): Promise<void> {
    const values = {
      supplierSku: params.values.supplierSku,
      packSize: params.values.packSize ?? null,
      packUnit: params.values.packUnit ?? null,
      lastPrice: params.values.lastPrice ?? null,
      priority: params.values.priority,
      updatedAt: params.now,
    }
    await this.db
      .insert(ingredientSuppliers)
      .values({
        ...values,
        companyId: params.companyId,
        ingredientId: params.ingredientId,
        supplierId: params.supplierId,
        createdAt: params.now,
      })
      .onConflictDoUpdate({
        target: [ingredientSuppliers.companyId, ingredientSuppliers.ingredientId, ingredientSuppliers.supplierId],
        set: values,
      })
  }

  async removeIngredientLink(params: {
    companyId: string
    ingredientId: string
    supplierId: string
  }): Promise<boolean> {
    const rows = await this.db
      .delete(ingredientSuppliers)
      .where(
        and(
          eq(ingredientSuppliers.companyId, params.companyId),
          eq(ingredientSuppliers.ingredientId, params.ingredientId),
          eq(ingredientSuppliers.supplierId, params.supplierId),
        ),
      )
      .returning({ supplierId: ingredientSuppliers.supplierId })
    return rows.length > 0
  }
}
