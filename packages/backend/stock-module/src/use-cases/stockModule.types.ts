/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Portas de persistência. Toda escrita que mexe em saldo passa por `transaction`, com o nível (e
 * os lotes) travados: duas baixas simultâneas do mesmo insumo nunca leem o mesmo saldo.
 */

import type { ClockPort, LoggerPort, RecipeUnit } from '@adatechnology/recipe-contracts'
import type {
  IngredientCatalogPort,
  IncomingSupplyPort,
  SupplierDirectoryPort,
  IngredientSupplierData,
  InventoryStatus,
  ListBatchesQuery,
  ListMovementsQuery,
  ListSuppliersQuery,
  LossCategory,
  RecipeSourcePort,
  StockHooks,
  StockModuleConfig,
} from '@adatechnology/stock-contracts'

import type {
  BatchRow,
  IngredientSupplierRow,
  InventoryCountLineRow,
  InventoryCountRow,
  LevelRow,
  MovementRow,
  NewBatchRow,
  NewMovementRow,
  NewSupplierRow,
  SupplierRow,
} from '../schema/schema'

export type Page<TRow> = { readonly rows: readonly TRow[]; readonly total: number }

export type InventoryRecord = { readonly count: InventoryCountRow; readonly lines: readonly InventoryCountLineRow[] }
export type InventorySummaryRow = InventoryCountRow & { readonly lineCount: number; readonly countedCount: number }

export interface StockTransaction {
  /** Cria o nível que falta (na unidade dada) e trava todos, em ordem de id (sem deadlock). */
  lockLevels(params: {
    readonly companyId: string
    readonly ingredients: readonly { readonly id: string; readonly unit: RecipeUnit }[]
    readonly now: Date
  }): Promise<ReadonlyMap<string, LevelRow>>
  setLevelQuantity(params: {
    readonly companyId: string
    readonly ingredientId: string
    readonly quantity: string
    readonly now: Date
  }): Promise<void>
  /** Lotes com saldo do insumo, travados. */
  lockBatches(params: { readonly companyId: string; readonly ingredientId: string }): Promise<readonly BatchRow[]>
  lockBatch(params: { readonly companyId: string; readonly id: string }): Promise<BatchRow | undefined>
  insertBatch(values: NewBatchRow): Promise<BatchRow>
  setBatchRemaining(params: { readonly id: string; readonly remainingQuantity: string }): Promise<void>
  insertMovements(values: readonly NewMovementRow[]): Promise<readonly MovementRow[]>
  /** `false` quando a chave já foi baixada (idempotência por linha de pedido). */
  claimSourceKey(params: {
    readonly companyId: string
    readonly sourceKey: string
    readonly now: Date
  }): Promise<boolean>
  /** Marca o lote vencido como baixado (0.2+). Ausente numa persistência do host 0.1: só não marca. */
  markBatchWrittenOff?(params: { readonly id: string; readonly now: Date }): Promise<void>
  lockInventory(params: { readonly companyId: string; readonly id: string }): Promise<InventoryRecord | undefined>
  closeInventory(params: {
    readonly companyId: string
    readonly id: string
    readonly status: InventoryStatus
    readonly now: Date
  }): Promise<void>
}

export interface StockStorePort {
  transaction<TResult>(work: (transaction: StockTransaction) => Promise<TResult>): Promise<TResult>
  findLevels(params: {
    readonly companyId: string
    readonly ingredientIds: readonly string[]
  }): Promise<readonly LevelRow[]>
  listLevels(params: {
    readonly companyId: string
    readonly page: number
    readonly pageSize: number
    readonly belowMinimum?: boolean
  }): Promise<Page<LevelRow>>
  listLevelIngredientIds(params: { readonly companyId: string; readonly limit: number }): Promise<readonly string[]>
  upsertMinimum(params: {
    readonly companyId: string
    readonly ingredientId: string
    readonly unit: RecipeUnit
    readonly minimumQuantity: string | null
    readonly now: Date
  }): Promise<LevelRow>
  listMovements(params: ListMovementsQuery & { readonly companyId: string }): Promise<Page<MovementRow>>
  listBatches(
    params: ListBatchesQuery & { readonly companyId: string; readonly expiresBefore?: Date },
  ): Promise<Page<BatchRow>>
  /** Todas as empresas: a varredura de validade é um job do host. */
  findExpiringBatches(params: { readonly expiresBefore: Date; readonly limit: number }): Promise<readonly BatchRow[]>
}

export interface InventoryStorePort {
  /** Lança violação de unicidade se já houver inventário aberto na empresa. */
  insert(params: {
    readonly companyId: string
    readonly note: string
    readonly actorId: string | null
    readonly lines: readonly Omit<InventoryCountLineRow, 'countId' | 'companyId'>[]
    readonly now: Date
  }): Promise<InventoryRecord>
  find(params: { readonly companyId: string; readonly id: string }): Promise<InventoryRecord | undefined>
  findOpen(params: { readonly companyId: string }): Promise<InventoryCountRow | undefined>
  list(params: {
    readonly companyId: string
    readonly page: number
    readonly pageSize: number
  }): Promise<Page<InventorySummaryRow>>
  setCounts(params: {
    readonly companyId: string
    readonly id: string
    readonly counts: readonly { readonly ingredientId: string; readonly countedQuantity: string | null }[]
  }): Promise<number>
}

/** Perdas agrupadas no banco (por insumo, categoria, custo do lote e dia civil): poucas linhas, valoradas no módulo. */
export type LossGroupRow = {
  readonly ingredientId: string
  /** `null` em perda antiga (conta como `other`). */
  readonly category: LossCategory | null
  readonly unit: string
  readonly batchCostPerUnit: string | null
  readonly batchUnit: string | null
  /** `aaaa-mm-dd` no fuso pedido. */
  readonly localDate: string
  /** Soma de `-delta`: positivo = saiu. */
  readonly quantity: string
  readonly movementCount: number
}

export type LastPurchaseRow = {
  readonly ingredientId: string
  readonly supplierId: string
  readonly batchId: string
  readonly costPerUnit: string
  readonly unit: string
  readonly receivedAt: Date
}

export interface StockAnalyticsPort {
  /** Leitura sem trava (para saber o insumo e travar o nível antes do lote, na ordem de sempre). */
  findBatch(params: { readonly companyId: string; readonly id: string }): Promise<BatchRow | undefined>
  lossGroups(params: {
    readonly companyId: string
    readonly from: Date
    readonly to: Date
    readonly timeZone: string
    readonly categories?: readonly LossCategory[]
    readonly ingredientId?: string
  }): Promise<readonly LossGroupRow[]>
  /** O lote mais recente com custo, por insumo e fornecedor. */
  lastPurchases(params: {
    readonly companyId: string
    readonly ingredientId?: string
    readonly supplierId?: string
    readonly page: number
    readonly pageSize: number
  }): Promise<Page<LastPurchaseRow>>
}

export type IngredientLinkRow = IngredientSupplierRow & {
  readonly supplierName: string
  readonly isSupplierActive: boolean
}

export interface SupplierStorePort {
  /** Lança violação de unicidade se o documento já existe na empresa. */
  insert(values: NewSupplierRow): Promise<SupplierRow>
  update(params: {
    readonly companyId: string
    readonly id: string
    readonly values: Partial<Omit<NewSupplierRow, 'id' | 'companyId' | 'createdAt'>>
  }): Promise<SupplierRow | undefined>
  find(params: { readonly companyId: string; readonly id: string }): Promise<SupplierRow | undefined>
  findMany(params: { readonly companyId: string; readonly ids: readonly string[] }): Promise<readonly SupplierRow[]>
  list(params: ListSuppliersQuery & { readonly companyId: string }): Promise<Page<SupplierRow>>
  remove(params: { readonly companyId: string; readonly id: string }): Promise<boolean>
  hasBatches(params: { readonly companyId: string; readonly id: string }): Promise<boolean>
  listIngredientLinks(params: {
    readonly companyId: string
    readonly ingredientId: string
  }): Promise<readonly IngredientLinkRow[]>
  upsertIngredientLink(params: {
    readonly companyId: string
    readonly ingredientId: string
    readonly supplierId: string
    readonly values: IngredientSupplierData
    readonly now: Date
  }): Promise<void>
  removeIngredientLink(params: {
    readonly companyId: string
    readonly ingredientId: string
    readonly supplierId: string
  }): Promise<boolean>
  /** 0.3+: espelho de fornecedor de outro módulo, mesmo id (cria ou atualiza nome e contato). */
  upsertMirror?(values: NewSupplierRow & { readonly id: string }): Promise<SupplierRow>
}

/**
 * `suppliers` e `analytics` (0.2+) são opcionais para não quebrar persistência própria do host feita sobre a 0.1;
 * as duas que o pacote entrega (Drizzle e memória) trazem tudo. Sem elas, as rotas novas respondem erro de configuração.
 */
export type StockPersistence = {
  readonly stock: StockStorePort
  readonly inventories: InventoryStorePort
  readonly suppliers?: SupplierStorePort
  readonly analytics?: StockAnalyticsPort
}

export type StockDependencies = {
  readonly persistence: StockPersistence
  readonly config: StockModuleConfig
  readonly clock: ClockPort
  readonly catalog: IngredientCatalogPort
  readonly recipes?: RecipeSourcePort
  readonly hooks?: StockHooks
  readonly logger?: LoggerPort
  /** 0.3+: "a caminho" nos níveis (Compras). */
  readonly incoming?: IncomingSupplyPort
  /** 0.3+: fornecedores de outro módulo (Compras); o cadastro daqui fica só leitura. */
  readonly supplierDirectory?: SupplierDirectoryPort
}
