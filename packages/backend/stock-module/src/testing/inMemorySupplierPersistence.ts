/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Fornecedores e leituras de relatório do dublê em memória, sobre o mesmo estado (lido a cada chamada: a transação
 * desfeita troca o estado inteiro).
 */

import { add, formatDecimal, parseDecimal, ZERO, type Rational } from '@adatechnology/recipe-contracts'
import { localDateIn } from '@adatechnology/stock-contracts'

import type { IngredientSupplierRow, SupplierRow } from '../schema/schema'
import type { InMemoryStockState } from './inMemoryPersistence'
import type {
  IngredientLinkRow,
  LastPurchaseRow,
  LossGroupRow,
  Page,
  StockAnalyticsPort,
  SupplierStorePort,
} from '../use-cases/stockModule.types'

type StateReader = () => InMemoryStockState

function paginate<TRow>(rows: readonly TRow[], page: number, pageSize: number): Page<TRow> {
  return { rows: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length }
}

function suppliersOf(state: InMemoryStockState): Map<string, SupplierRow> {
  state.suppliers ??= new Map()
  return state.suppliers
}

function linksOf(state: InMemoryStockState): IngredientSupplierRow[] {
  state.ingredientLinks ??= []
  return state.ingredientLinks
}

const uniqueViolation = () => Object.assign(new Error('unique'), { code: '23505' })

function assertDocumentFree(state: InMemoryStockState, row: SupplierRow): void {
  if (row.document === null) return
  const taken = [...suppliersOf(state).values()].some(
    (other) => other.id !== row.id && other.companyId === row.companyId && other.document === row.document,
  )
  if (taken) throw uniqueViolation()
}

export function createInMemorySuppliers(state: StateReader): SupplierStorePort {
  return {
    async insert(values) {
      const row: SupplierRow = {
        id: values.id ?? crypto.randomUUID(),
        companyId: values.companyId,
        name: values.name,
        document: values.document ?? null,
        contactName: values.contactName ?? null,
        email: values.email ?? null,
        phone: values.phone ?? null,
        notes: values.notes ?? '',
        isActive: values.isActive ?? true,
        createdAt: values.createdAt ?? new Date(),
        updatedAt: values.updatedAt ?? new Date(),
      }
      assertDocumentFree(state(), row)
      suppliersOf(state()).set(row.id, row)
      return row
    },
    async upsertMirror(values) {
      const current = suppliersOf(state()).get(values.id)
      if (current && current.companyId !== values.companyId) throw uniqueViolation()
      const row: SupplierRow = {
        id: values.id,
        companyId: values.companyId,
        name: values.name,
        document: values.document ?? null,
        contactName: values.contactName ?? null,
        email: values.email ?? null,
        phone: values.phone ?? null,
        notes: current?.notes ?? values.notes ?? '',
        isActive: values.isActive ?? true,
        createdAt: current?.createdAt ?? values.createdAt ?? new Date(),
        updatedAt: values.updatedAt ?? new Date(),
      }
      try {
        assertDocumentFree(state(), row)
      } catch {
        row.document = null
      }
      suppliersOf(state()).set(row.id, row)
      return row
    },
    async update(params) {
      const current = suppliersOf(state()).get(params.id)
      if (current?.companyId !== params.companyId) return undefined
      const row = { ...current, ...params.values } as SupplierRow
      assertDocumentFree(state(), row)
      suppliersOf(state()).set(row.id, row)
      return row
    },
    async find(params) {
      const row = suppliersOf(state()).get(params.id)
      return row?.companyId === params.companyId ? row : undefined
    },
    async findMany(params) {
      return params.ids.flatMap((id) => {
        const row = suppliersOf(state()).get(id)
        return row?.companyId === params.companyId ? [row] : []
      })
    },
    async list(params) {
      const search = params.search?.toLocaleLowerCase()
      const direction = params.order === 'desc' ? -1 : 1
      const rows = [...suppliersOf(state()).values()]
        .filter(
          (row) =>
            row.companyId === params.companyId &&
            (params.isActive === undefined || row.isActive === params.isActive) &&
            (!search ||
              [row.name, row.document, row.contactName, row.email].some((field) =>
                field?.toLocaleLowerCase().includes(search),
              )),
        )
        .sort((left, right) => {
          const key = params.sort
          const compared =
            key === 'name' ? left.name.localeCompare(right.name) : left[key].getTime() - right[key].getTime()
          return direction * compared
        })
      return paginate(rows, params.page, params.pageSize)
    },
    async remove(params) {
      const row = suppliersOf(state()).get(params.id)
      if (row?.companyId !== params.companyId) return false
      suppliersOf(state()).delete(params.id)
      state().ingredientLinks = linksOf(state()).filter((link) => link.supplierId !== params.id)
      return true
    },
    async hasBatches(params) {
      return [...state().batches.values()].some(
        (batch) => batch.companyId === params.companyId && batch.supplierId === params.id,
      )
    },
    async listIngredientLinks(params): Promise<readonly IngredientLinkRow[]> {
      return linksOf(state())
        .filter((link) => link.companyId === params.companyId && link.ingredientId === params.ingredientId)
        .flatMap((link) => {
          const supplier = suppliersOf(state()).get(link.supplierId)
          return supplier ? [{ ...link, supplierName: supplier.name, isSupplierActive: supplier.isActive }] : []
        })
        .sort((left, right) => left.priority - right.priority || left.supplierName.localeCompare(right.supplierName))
    },
    async upsertIngredientLink(params) {
      const others = linksOf(state()).filter(
        (link) =>
          !(
            link.companyId === params.companyId &&
            link.ingredientId === params.ingredientId &&
            link.supplierId === params.supplierId
          ),
      )
      const existing = linksOf(state()).find(
        (link) =>
          link.companyId === params.companyId &&
          link.ingredientId === params.ingredientId &&
          link.supplierId === params.supplierId,
      )
      others.push({
        companyId: params.companyId,
        ingredientId: params.ingredientId,
        supplierId: params.supplierId,
        supplierSku: params.values.supplierSku,
        packSize: params.values.packSize ?? null,
        packUnit: params.values.packUnit ?? null,
        lastPrice: params.values.lastPrice ?? null,
        priority: params.values.priority,
        createdAt: existing?.createdAt ?? params.now,
        updatedAt: params.now,
      })
      state().ingredientLinks = others
    },
    async removeIngredientLink(params) {
      const before = linksOf(state()).length
      state().ingredientLinks = linksOf(state()).filter(
        (link) =>
          !(
            link.companyId === params.companyId &&
            link.ingredientId === params.ingredientId &&
            link.supplierId === params.supplierId
          ),
      )
      return linksOf(state()).length < before
    },
  }
}

export function createInMemoryAnalytics(state: StateReader): StockAnalyticsPort {
  return {
    async findBatch(params) {
      const row = state().batches.get(params.id)
      return row?.companyId === params.companyId ? row : undefined
    },
    async lossGroups(params): Promise<readonly LossGroupRow[]> {
      const groups = new Map<
        string,
        { -readonly [Key in keyof LossGroupRow]: Key extends 'quantity' ? Rational : LossGroupRow[Key] }
      >()
      for (const movement of state().movements) {
        const isLoss = movement.kind === 'loss' || movement.category !== null
        const category = (movement.category ?? 'other') as NonNullable<LossGroupRow['category']>
        if (movement.companyId !== params.companyId || !isLoss) continue
        if (movement.createdAt < params.from || movement.createdAt >= params.to) continue
        if (params.ingredientId && movement.ingredientId !== params.ingredientId) continue
        if (params.categories?.length && !params.categories.includes(category)) continue
        const batch = movement.batchId ? state().batches.get(movement.batchId) : undefined
        const localDate = localDateIn({ instant: movement.createdAt, timeZone: params.timeZone })
        const batchCostPerUnit = batch?.costPerUnit ?? null
        const batchUnit = batch?.unit ?? null
        const key = [
          movement.ingredientId,
          movement.category,
          movement.unit,
          batchCostPerUnit,
          batchUnit,
          localDate,
        ].join('|')
        const group = groups.get(key) ?? {
          ingredientId: movement.ingredientId,
          category: (movement.category ?? null) as LossGroupRow['category'],
          unit: movement.unit,
          batchCostPerUnit,
          batchUnit,
          localDate,
          quantity: ZERO,
          movementCount: 0,
        }
        const delta = parseDecimal(movement.delta)
        group.quantity = add(group.quantity, { numerator: -delta.numerator, denominator: delta.denominator })
        group.movementCount += 1
        groups.set(key, group)
      }
      return [...groups.values()].map((group) => ({ ...group, quantity: formatDecimal(group.quantity) }))
    },
    async lastPurchases(params): Promise<Page<LastPurchaseRow>> {
      const latest = new Map<string, LastPurchaseRow>()
      for (const batch of state().batches.values()) {
        if (batch.companyId !== params.companyId || !batch.supplierId || batch.costPerUnit === null) continue
        if (params.ingredientId && batch.ingredientId !== params.ingredientId) continue
        if (params.supplierId && batch.supplierId !== params.supplierId) continue
        const key = `${batch.ingredientId}|${batch.supplierId}`
        const current = latest.get(key)
        if (current && current.receivedAt >= batch.receivedAt) continue
        latest.set(key, {
          ingredientId: batch.ingredientId,
          supplierId: batch.supplierId,
          batchId: batch.id,
          costPerUnit: batch.costPerUnit,
          unit: batch.unit,
          receivedAt: batch.receivedAt,
        })
      }
      const rows = [...latest.values()].sort((left, right) => right.receivedAt.getTime() - left.receivedAt.getTime())
      return paginate(rows, params.page, params.pageSize)
    },
  }
}
