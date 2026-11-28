/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Portas que o host implementa. Todas opcionais: sem nenhuma, Compras funciona sozinho (itens livres, recebimento
 * só registrado, sem conta a pagar, envio por "copiar texto"). Cada porta liga um outro módulo sem que este pacote
 * dependa dele; a implementação natural de cada uma está no comentário.
 */

import type { RecipeUnit } from '@adatechnology/recipe-contracts'

import type { DispatchChannel, Installment, OrderStatus } from './purchase.types'
import type { DemandRow } from './rules/suggestion'

export type LogMeta = Readonly<Record<string, unknown>>

export interface LoggerPort {
  debug(message: string, meta?: LogMeta): void
  info(message: string, meta?: LogMeta): void
  warn(message: string, meta?: LogMeta): void
  error(message: string, meta?: LogMeta): void
}

export interface ClockPort {
  now(): Date
}

export type CatalogItem = { readonly itemRef: string; readonly name: string; readonly unit: RecipeUnit }

/**
 * Itens do catálogo ligado. Com a porta, `itemRef` de linha e de item do fornecedor é conferido (de outra empresa
 * = 404) e o nome/unidade vêm de lá. Sem ela, `itemRef` é aceito como veio (opaco).
 * Natural: `recipeModule` (`ingredients.findByIds`) ou o cadastro de produtos do host.
 */
export interface ItemCatalogPort {
  findItems(params: {
    readonly companyId: string
    readonly itemRefs: readonly string[]
  }): Promise<readonly CatalogItem[]>
}

/**
 * Entrada no estoque, uma chamada por linha recebida com `itemRef` e unidade de estoque. Precisa ser idempotente por
 * `sourceKey`: o módulo reenvia a mesma chave quando reprocessa um recebimento que falhou.
 * Natural: `stockModule.useCases.receiveBatch.execute({ ..., input: { ..., sourceKey } })`.
 */
export interface StockReceiptPort {
  receive(params: {
    readonly companyId: string
    readonly actorId?: string
    readonly sourceKey: string
    readonly itemRef: string
    /** Em unidade de estoque (já convertida da unidade de compra). */
    readonly quantity: string
    readonly unit: RecipeUnit
    readonly batchCode: string
    readonly costPerUnit: string | null
    /** ISO com fuso (fim do dia da validade) ou `null`. */
    readonly expiresAt: string | null
    readonly supplierId: string
    readonly reason: string
  }): Promise<void>
}

/**
 * Necessidade por item para a sugestão de pedido. Natural: os níveis do `stock-module` (saldo e mínimo) somados à
 * lista de compras do `recipe-module` (ficha técnica × pedidos/reservas previstos).
 */
export interface DemandSourcePort {
  getDemand(params: { readonly companyId: string }): Promise<readonly DemandRow[]>
}

export type PayableRequest = {
  readonly companyId: string
  readonly actorId?: string
  /** Idempotência: `purchase-receipt:<receiptId>`. Reenviar a mesma chave não cria outra conta. */
  readonly sourceRef: string
  readonly supplier: { readonly id: string; readonly name: string; readonly document: string | null }
  readonly description: string
  readonly total: string
  readonly installments: readonly Installment[]
  readonly invoiceNumber: string | null
  readonly invoiceKey: string | null
  readonly receiptId: string
  readonly orderId: string | null
}

/**
 * Conta a pagar do recebimento. Natural: `expense-module` (`createExpense` com `installments` e `sourceRef`, 0.2+).
 * Devolve a referência da conta, guardada no recebimento.
 */
export interface PayablesPort {
  createPayable(params: PayableRequest): Promise<{ readonly payableRef: string }>
}

/**
 * Envio do pedido ao fornecedor. Natural: `meta-whatsapp-module` (mensagem de texto; fora da janela de 24 h, um
 * modelo aprovado) e `email-provider`. Sem a porta, só o canal `manual` (o painel mostra o texto para copiar).
 */
export interface OrderDispatchPort {
  readonly channels: readonly DispatchChannel[]
  dispatch(params: {
    readonly companyId: string
    readonly actorId?: string
    readonly channel: DispatchChannel
    readonly orderId: string
    readonly orderNumber: number
    readonly to: { readonly name: string; readonly phone: string | null; readonly email: string | null }
    readonly text: string
  }): Promise<{ readonly messageRef?: string }>
}

export type ReceiptPostedLine = {
  readonly itemRef: string | null
  readonly itemName: string
  readonly stockUnit: RecipeUnit | null
  /** Em unidade de estoque. */
  readonly stockQuantity: string
  readonly landedUnitCost: string | null
  /** Média ponderada do item na janela da configuração, já contando este recebimento. */
  readonly averageCost: string | null
}

export type PurchaseHooks = {
  readonly onOrderStatusChanged?: (event: {
    readonly companyId: string
    readonly actorId?: string
    readonly orderId: string
    readonly number: number
    readonly from: OrderStatus
    readonly to: OrderStatus
  }) => void | Promise<void>
  /** Pedido acima do limite esperando aprovação (avisar quem aprova). */
  readonly onApprovalRequested?: (event: {
    readonly companyId: string
    readonly orderId: string
    readonly number: number
    readonly total: string
    readonly requestedBy?: string
  }) => void | Promise<void>
  /**
   * Depois do recebimento gravado. Natural, com ficha técnica: atualizar o `costPerUnit` do insumo
   * (`landedUnitCost` ou `averageCost`, política do host) para o custo do prato acompanhar a compra.
   */
  readonly onReceiptPosted?: (event: {
    readonly companyId: string
    readonly actorId?: string
    readonly receiptId: string
    readonly orderId: string | null
    readonly supplierId: string
    readonly total: string
    readonly lines: readonly ReceiptPostedLine[]
  }) => void | Promise<void>
  /** Pedidos atrasados, por empresa, a cada rodada de `scanLateOrders`. */
  readonly onOrdersLate?: (event: {
    readonly companyId: string
    readonly orders: readonly {
      readonly orderId: string
      readonly number: number
      readonly supplierId: string
      readonly supplierName: string | null
      readonly expectedAt: string
      readonly daysLate: number
    }[]
  }) => void | Promise<void>
}

export const DEFAULT_PURCHASE_SCOPES = {
  read: ['purchase:read'],
  write: ['purchase:write'],
  approve: ['purchase:approve'],
  service: ['purchase:service'],
} as const

export type PurchaseScopes = {
  readonly read?: readonly string[]
  readonly write?: readonly string[]
  readonly approve?: readonly string[]
  readonly service?: readonly string[]
}

export type PurchaseModuleConfig = {
  readonly scopes?: PurchaseScopes
  /** Liga Compras por empresa. Ausente: ligado para todas. Desligado: rotas 404. */
  readonly isEnabledForCompany?: (companyId: string) => boolean | Promise<boolean>
  /**
   * Total (2 casas) acima do qual o pedido precisa de aprovação, por empresa. `null`/ausente: nunca precisa.
   * Aprovar exige o escopo `approve`, e quem submeteu não aprova o próprio pedido.
   */
  readonly approvalThresholdFor?: (companyId: string) => string | null | Promise<string | null>
  /** Nome que vai no texto do pedido ao fornecedor. */
  readonly companyNameFor?: (companyId: string) => string | Promise<string>
  /** Fuso das datas civis (previsão, vencimento, atraso). Padrão: `America/Sao_Paulo`. */
  readonly timeZone?: string
  /** Janela da média ponderada de custo. Padrão: 90 dias. */
  readonly averageCostWindowDays?: number
  /** Diferença de preço tolerada antes de marcar divergência, em centavos. Padrão: 0. */
  readonly priceToleranceCents?: number
}
