/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * O estoque não tem cadastro de insumo nem ficha: os dois vêm do `recipe-module` (ou do host) por
 * estas portas, no mesmo formato que `recipe-module` já devolve.
 */

import type { ClockPort, Ingredient, LoggerPort, Recipe, RecipeUnit } from '@adatechnology/recipe-contracts'

import type { BatchesWrittenOffEvent } from './losses.types'
import type { ExpiringBatch, MovementKind } from './stock.types'

export type { ClockPort, LoggerPort }

/**
 * `costPerUnit` (opcional, 0.2+): custo de referência do insumo, na sua unidade. O relatório de perdas usa o custo do
 * lote e, sem lote com custo, este. O `recipe-module` já devolve o campo em `findIngredients`.
 */
export type StockIngredient = Pick<Ingredient, 'id' | 'name' | 'unit'> & { readonly costPerUnit?: string | null }

/** Implementação natural: `recipeModule.useCases.lookupRecipes` / `ingredients.findByIds`. */
export interface IngredientCatalogPort {
  findIngredients(params: {
    readonly companyId: string
    readonly ingredientIds: readonly string[]
  }): Promise<readonly StockIngredient[]>
}

export interface RecipeSourcePort {
  /** O mesmo formato de `LookupRecipesResult` do `recipe-module`. */
  lookup(params: {
    readonly companyId: string
    readonly productIds: readonly string[]
  }): Promise<{ readonly recipes: readonly Recipe[]; readonly ingredients: readonly StockIngredient[] }>
}

/**
 * Quanto do insumo já foi pedido e ainda não chegou (0.3+). Natural: `purchaseModule.useCases.insights.incoming`
 * (`itemRef` = id do insumo). Com a porta, os níveis mostram "a caminho" e "previsto" (saldo + a caminho).
 */
export interface IncomingSupplyPort {
  getIncoming(params: { readonly companyId: string; readonly ingredientIds: readonly string[] }): Promise<
    readonly {
      readonly ingredientId: string
      readonly quantity: string
      readonly unit: RecipeUnit
      readonly nextExpectedAt: string | null
    }[]
  >
}

export type DirectorySupplier = {
  readonly id: string
  readonly name: string
  readonly document: string | null
  readonly contactName: string | null
  readonly email: string | null
  readonly phone: string | null
  readonly isActive: boolean
}

/**
 * Fornecedores vindos de outro módulo (0.3+). Natural: `purchaseModule.useCases.suppliers` (`findMany` e `list`).
 * Com a porta, o cadastro de fornecedor do estoque fica só leitura (criar/alterar/excluir = 409) e cada fornecedor
 * usado numa entrada é espelhado com o mesmo id (o histórico de lotes continua apontando para ele).
 */
export interface SupplierDirectoryPort {
  findSuppliers(params: {
    readonly companyId: string
    readonly ids: readonly string[]
  }): Promise<readonly DirectorySupplier[]>
  /** Ausente: a lista do estoque mostra os fornecedores já espelhados. */
  listSuppliers?(params: {
    readonly companyId: string
    readonly search?: string
    readonly isActive?: boolean
    readonly page: number
    readonly pageSize: number
  }): Promise<{ readonly rows: readonly DirectorySupplier[]; readonly total: number }>
}

export type BelowMinimumEvent = {
  readonly companyId: string
  readonly ingredientId: string
  readonly quantity: string
  readonly minimumQuantity: string
  /** A caminho (0.3+, com `IncomingSupplyPort`): o host decide se ainda avisa quando já há pedido. */
  readonly incomingQuantity?: string
}

export type StockHooks = {
  /** Nível cruzou o mínimo para baixo (avisa uma vez por cruzamento, não a cada saída). */
  readonly onBelowMinimum?: (event: BelowMinimumEvent) => void | Promise<void>
  /** Lotes vencendo na janela, por empresa, a cada rodada de `scanExpiringBatches`. */
  readonly onBatchesExpiring?: (event: {
    readonly companyId: string
    readonly batches: readonly ExpiringBatch[]
  }) => void | Promise<void>
  /** Lotes vencidos baixados como perda (`expired`), na ação manual ou no job com `autoWriteOffExpired`. */
  readonly onBatchesWrittenOff?: (event: BatchesWrittenOffEvent) => void | Promise<void>
  readonly onMovementsRecorded?: (event: {
    readonly companyId: string
    readonly actorId?: string
    readonly kinds: readonly MovementKind[]
    readonly ingredientIds: readonly string[]
  }) => void | Promise<void>
}

export const DEFAULT_STOCK_SCOPES = {
  read: ['stock:read'],
  write: ['stock:write'],
  service: ['stock:service'],
} as const

export type StockScopes = {
  readonly read?: readonly string[]
  readonly write?: readonly string[]
  readonly service?: readonly string[]
}

export type StockModuleConfig = {
  readonly scopes?: StockScopes
  /**
   * Liga o estoque por empresa. Ausente: ligado para todas. Desligado: rotas 404, baixa por pedido
   * vira `disabled` e `getLevels` devolve vazio (a lista de compras mostra a necessidade bruta).
   */
  readonly isEnabledForCompany?: (companyId: string) => boolean | Promise<boolean>
  /** Janela padrão do aviso de validade. Padrão: 7 dias. */
  readonly expiryAlertDays?: number
  /**
   * `scanExpiringBatches` também baixa como perda (`expired`) o que já venceu, antes de avisar o que vai vencer.
   * Padrão: desligado (a baixa fica para a ação explícita). Função = decisão por empresa.
   */
  readonly autoWriteOffExpired?: boolean | ((companyId: string) => boolean | Promise<boolean>)
  /** Fuso padrão dos dias do relatório de perdas (IANA). Padrão: `UTC`. */
  readonly reportTimeZone?: string
}
