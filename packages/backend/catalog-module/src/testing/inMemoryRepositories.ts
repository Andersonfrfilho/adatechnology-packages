/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Dublês em memória para a suíte de comportamento. O isolamento multiempresa real (cláusula SQL)
 * é coberto por `repositories/isolation.test.ts`, que renderiza SQL de verdade — aqui o foco é a
 * lógica de disponibilidade, evento de esgotado e importação em lote.
 */

import { randomUUID } from 'node:crypto'
import { InsufficientInventoryError } from '@adatechnology/catalog-contracts'

import type { CatalogRow, NewCatalogRow, NewProductRow, NewSectionRow, ProductRow, SectionRow } from '../schema/schema'

const EPOCH = new Date('2026-08-02T12:00:00.000Z')

/**
 * Leitura devolve **cópia**, não referência da linha guardada.
 *
 * Um `SELECT` real entrega um objeto novo, e o código de produção conta com isso: `ConsumeInventory`
 * lê o saldo anterior, desconta, e compara os dois para saber se **este** consumo foi o que zerou.
 * Um dublê que devolvesse a referência viva faria o "anterior" mudar sozinho junto com o update, e
 * a comparação nunca detectaria a transição — o teste passaria a mentir sobre um código correto.
 */
function snapshot<TRow>(row: TRow | undefined): TRow | undefined {
  return row ? { ...row } : undefined
}

const foldText = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function createInMemoryProducts(seed: ProductRow[] = []) {
  const rows: ProductRow[] = [...seed]

  return {
    rows,
    async create(values: NewProductRow): Promise<ProductRow> {
      const row = {
        id: randomUUID(),
        catalogId: null,
        sectionId: null,
        description: null,
        costPriceInCents: null,
        unit: null,
        barcode: null,
        imageUrl: null,
        imageStorageKey: null,
        inventory: null,
        active: true,
        sortOrder: 0,
        availability: 'in stock',
        preparationTimeMinutes: null,
        preparationInstructions: null,
        availabilitySchedule: null,
        attributes: {},
        externalId: null,
        syncStatus: null,
        syncError: null,
        deletedAt: null,
        createdAt: EPOCH,
        updatedAt: EPOCH,
        ...values,
      } as ProductRow
      rows.push(row)
      return row
    },
    async findById(params: { companyId: string; id: string }): Promise<ProductRow | undefined> {
      return snapshot(rows.find((row) => row.companyId === params.companyId && row.id === params.id && !row.deletedAt))
    },
    async findByBarcode(params: { companyId: string; barcode: string }): Promise<ProductRow | undefined> {
      return snapshot(
        rows.find((row) => row.companyId === params.companyId && row.barcode === params.barcode && !row.deletedAt),
      )
    },
    async list(query: {
      companyId: string
      page: number
      pageSize: number
      search?: string
      active?: boolean
      catalogId?: string
      sectionId?: string
      catalogIds?: readonly string[]
      sectionIds?: readonly string[]
      priceOnRequest?: boolean
      sortBy?: string
      sortDirection?: 'asc' | 'desc'
    }) {
      const matchesIds = (value: string | null | undefined, ids: readonly string[] | undefined): boolean =>
        !ids || ids.length === 0 || (value == null ? ids.includes('none') : ids.includes(value))
      const filtered = rows.filter(
        (row) =>
          row.companyId === query.companyId &&
          !row.deletedAt &&
          (query.search ? foldText(row.name).includes(foldText(query.search)) : true) &&
          (query.active === undefined ? true : row.active === query.active) &&
          (query.catalogId ? row.catalogId === query.catalogId : true) &&
          (query.sectionId ? row.sectionId === query.sectionId : true) &&
          (query.priceOnRequest === undefined ? true : (row.priceInCents == null) === query.priceOnRequest) &&
          matchesIds(row.catalogId, query.catalogIds) &&
          matchesIds(row.sectionId, query.sectionIds),
      )
      const sign = query.sortDirection === 'desc' ? -1 : 1
      const byName = (left: ProductRow, right: ProductRow): number => left.name.localeCompare(right.name)
      const ordered = [...filtered].sort((left, right) => {
        if (query.sortBy === 'name') return byName(left, right) * sign
        if (query.sortBy === 'price') {
          if (left.priceInCents === null || right.priceInCents === null) {
            return Number(left.priceInCents === null) - Number(right.priceInCents === null) || byName(left, right)
          }
          return (left.priceInCents - right.priceInCents) * sign || byName(left, right)
        }
        if (query.sortBy === 'active') return (Number(left.active) - Number(right.active)) * sign || byName(left, right)
        if (query.sortBy === 'sortOrder') return (left.sortOrder - right.sortOrder) * sign || byName(left, right)
        return left.sortOrder - right.sortOrder || byName(left, right)
      })
      return {
        rows: ordered.slice((query.page - 1) * query.pageSize, query.page * query.pageSize),
        total: ordered.length,
      }
    },
    async listActive(params: { companyId: string; catalogId?: string; sectionId?: string; limit: number }) {
      return rows
        .filter(
          (row) =>
            row.companyId === params.companyId &&
            !row.deletedAt &&
            row.active &&
            (params.catalogId ? row.catalogId === params.catalogId : true) &&
            (params.sectionId ? row.sectionId === params.sectionId : true),
        )
        .slice(0, params.limit)
        .map((row) => ({ ...row }))
    },
    async update(params: {
      companyId: string
      id: string
      values: Partial<NewProductRow>
    }): Promise<ProductRow | undefined> {
      const row = rows.find(
        (candidate) => candidate.companyId === params.companyId && candidate.id === params.id && !candidate.deletedAt,
      )
      if (!row) return undefined
      Object.assign(row, params.values)
      return snapshot(row)
    },
    async softDelete(params: { companyId: string; id: string }): Promise<boolean> {
      const row = rows.find((candidate) => candidate.companyId === params.companyId && candidate.id === params.id)
      if (!row) return false
      row.deletedAt = EPOCH
      return true
    },
    async countByCatalog(params: { companyId: string; catalogId: string }): Promise<number> {
      return rows.filter(
        (row) => row.companyId === params.companyId && row.catalogId === params.catalogId && !row.deletedAt,
      ).length
    },
    /**
     * Reproduz a semântica do `UPDATE ... WHERE inventory >= quantity`: a checagem e o desconto
     * acontecem **juntos**, sem ponto de suspensão entre ler e gravar. É o que permite o teste de
     * concorrência ser honesto — se este dublê lesse e depois gravasse, o teste passaria mesmo
     * com um repositório real defeituoso.
     */
    async consumeInventory(params: {
      companyId: string
      id: string
      quantity: number
    }): Promise<{ remaining: number }> {
      const row = rows.find(
        (candidate) => candidate.companyId === params.companyId && candidate.id === params.id && !candidate.deletedAt,
      )
      if (!row) throw new InsufficientInventoryError(params.id, 0, params.quantity)
      if (row.inventory === null) return { remaining: Number.POSITIVE_INFINITY }
      if (row.inventory < params.quantity)
        throw new InsufficientInventoryError(params.id, row.inventory, params.quantity)

      row.inventory -= params.quantity
      return { remaining: row.inventory }
    },
    async listBySyncStatus(params: { companyId: string; syncStatus: string; limit: number }): Promise<ProductRow[]> {
      return rows
        .filter((row) => row.companyId === params.companyId && row.syncStatus === params.syncStatus && !row.deletedAt)
        .slice(0, params.limit)
        .map((row) => ({ ...row }))
    },
    async markSync(params: {
      companyId: string
      id: string
      syncStatus: string
      externalId?: string
      syncError?: string | null
    }): Promise<void> {
      const row = rows.find((candidate) => candidate.companyId === params.companyId && candidate.id === params.id)
      if (!row) return
      row.syncStatus = params.syncStatus
      if (params.externalId !== undefined) row.externalId = params.externalId
      row.syncError = params.syncError ?? null
    },
  }
}

/** `products` opcional: com ele, `list` conta os produtos vivos de cada catálogo como o Postgres. */
export function createInMemoryCatalogs(seed: CatalogRow[] = [], products?: { readonly rows: readonly ProductRow[] }) {
  const rows: CatalogRow[] = [...seed]
  const countProducts = (catalog: CatalogRow): number =>
    (products?.rows ?? []).filter(
      (product) => product.catalogId === catalog.id && product.companyId === catalog.companyId && !product.deletedAt,
    ).length

  return {
    rows,
    async create(values: NewCatalogRow): Promise<CatalogRow> {
      const row = {
        id: randomUUID(),
        description: null,
        active: true,
        sortOrder: 0,
        externalId: null,
        syncStatus: null,
        syncError: null,
        deletedAt: null,
        createdAt: EPOCH,
        updatedAt: EPOCH,
        ...values,
      } as CatalogRow
      rows.push(row)
      return row
    },
    async findById(params: { companyId: string; id: string }) {
      return snapshot(rows.find((row) => row.companyId === params.companyId && row.id === params.id && !row.deletedAt))
    },
    async list(query: { companyId: string; page: number; pageSize: number; search?: string }) {
      const filtered = rows.filter(
        (row) =>
          row.companyId === query.companyId &&
          !row.deletedAt &&
          (query.search ? foldText(row.name).includes(foldText(query.search)) : true),
      )
      return { rows: filtered.map((row) => ({ ...row, productCount: countProducts(row) })), total: filtered.length }
    },
    async findNamesByIds(params: { companyId: string; ids: readonly string[] }) {
      return rows
        .filter((row) => row.companyId === params.companyId && params.ids.includes(row.id) && !row.deletedAt)
        .map((row) => ({ id: row.id, name: row.name }))
    },
    async update(params: { companyId: string; id: string; values: Partial<NewCatalogRow> }) {
      const row = rows.find((candidate) => candidate.companyId === params.companyId && candidate.id === params.id)
      if (!row) return undefined
      Object.assign(row, params.values)
      return snapshot(row)
    },
    async softDelete(params: { companyId: string; id: string }) {
      const row = rows.find((candidate) => candidate.companyId === params.companyId && candidate.id === params.id)
      if (!row) return false
      row.deletedAt = EPOCH
      return true
    },
    async markSync(params: {
      companyId: string
      id: string
      syncStatus: string
      externalId?: string
      syncError?: string | null
    }): Promise<void> {
      const row = rows.find((candidate) => candidate.companyId === params.companyId && candidate.id === params.id)
      if (!row) return
      row.syncStatus = params.syncStatus
      if (params.externalId !== undefined) row.externalId = params.externalId
      row.syncError = params.syncError ?? null
    },
  }
}

export function createInMemorySections(seed: SectionRow[] = []) {
  const rows: SectionRow[] = [...seed]

  return {
    rows,
    async create(values: NewSectionRow): Promise<SectionRow> {
      const row = {
        id: randomUUID(),
        catalogId: null,
        sortOrder: 0,
        createdAt: EPOCH,
        updatedAt: EPOCH,
        ...values,
      } as SectionRow
      rows.push(row)
      return row
    },
    async findById(params: { companyId: string; id: string }) {
      return snapshot(rows.find((row) => row.companyId === params.companyId && row.id === params.id))
    },
    async listByCompany(params: { companyId: string; catalogId?: string }) {
      return rows.filter(
        (row) =>
          row.companyId === params.companyId &&
          (params.catalogId ? row.catalogId === params.catalogId || row.catalogId === null : true),
      )
    },
    async update(params: { companyId: string; id: string; values: Partial<NewSectionRow> }) {
      const row = rows.find((candidate) => candidate.companyId === params.companyId && candidate.id === params.id)
      if (!row) return undefined
      Object.assign(row, params.values)
      return snapshot(row)
    },
    async delete(params: { companyId: string; id: string }) {
      const index = rows.findIndex((row) => row.companyId === params.companyId && row.id === params.id)
      if (index === -1) return false
      rows.splice(index, 1)
      return true
    },
  }
}
