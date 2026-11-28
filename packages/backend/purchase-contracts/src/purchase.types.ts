/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Compras funciona sozinho: o item comprado é um texto com unidade de compra (`cx`, `fardo`, `kg`). Com um catálogo
 * ligado (ficha técnica, estoque ou o do host), o item aponta para ele por `itemRef`, opaco para o módulo. Quantidade
 * e preço são texto decimal exato (até 4 casas); dinheiro de pedido e nota fecha em 2 casas.
 */

import type { RecipeUnit } from '@adatechnology/recipe-contracts'

export const ORDER_STATUS = {
  DRAFT: 'draft',
  PENDING_APPROVAL: 'pending_approval',
  APPROVED: 'approved',
  SENT: 'sent',
  PARTIALLY_RECEIVED: 'partially_received',
  RECEIVED: 'received',
  CLOSED: 'closed',
  CANCELED: 'canceled',
} as const
export type OrderStatus = (typeof ORDER_STATUS)[keyof typeof ORDER_STATUS]
export const ORDER_STATUSES = Object.values(ORDER_STATUS) as readonly OrderStatus[]

/** Pedido que ainda pode chegar: conta como "a caminho" no estoque previsto. */
export const OPEN_ORDER_STATUSES: readonly OrderStatus[] = [
  ORDER_STATUS.APPROVED,
  ORDER_STATUS.SENT,
  ORDER_STATUS.PARTIALLY_RECEIVED,
]

export const DISPATCH_CHANNEL = { WHATSAPP: 'whatsapp', EMAIL: 'email', MANUAL: 'manual' } as const
export type DispatchChannel = (typeof DISPATCH_CHANNEL)[keyof typeof DISPATCH_CHANNEL]
export const DISPATCH_CHANNELS = Object.values(DISPATCH_CHANNEL) as readonly DispatchChannel[]

export const DIVERGENCE = { NONE: 'none', QUANTITY: 'quantity', PRICE: 'price', BOTH: 'both' } as const
export type Divergence = (typeof DIVERGENCE)[keyof typeof DIVERGENCE]

/** Situação de cada integração de um recebimento: `skipped` = porta não ligada. */
export const INTEGRATION_STATUS = { SKIPPED: 'skipped', DONE: 'done', FAILED: 'failed' } as const
export type IntegrationStatus = (typeof INTEGRATION_STATUS)[keyof typeof INTEGRATION_STATUS]

export const PAYMENT_STATUS = { NONE: 'none', OPEN: 'open', PARTIAL: 'partial', PAID: 'paid' } as const
export type PaymentStatus = (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS]

export const SORT_ORDER = { ASC: 'asc', DESC: 'desc' } as const
export type SortOrder = (typeof SORT_ORDER)[keyof typeof SORT_ORDER]

export type Supplier = {
  readonly id: string
  readonly name: string
  /** CPF/CNPJ só com dígitos (ou alfanumérico), sem máscara. */
  readonly document: string | null
  readonly contactName: string | null
  readonly email: string | null
  readonly phone: string | null
  /** Número para receber o pedido (E.164 sem `+` ou com). */
  readonly whatsapp: string | null
  /** Condição de pagamento em dias a partir do recebimento: `[0]` à vista, `[30, 60, 90]`. */
  readonly paymentTermDays: readonly number[]
  /** Dias entre o envio e a entrega, para a previsão padrão do pedido. */
  readonly leadTimeDays: number | null
  /** Valor mínimo de pedido (2 casas). */
  readonly minimumOrderAmount: string | null
  /** 0 = domingo … 6 = sábado. Vazio = qualquer dia. */
  readonly deliveryWeekdays: readonly number[]
  readonly notes: string
  readonly isActive: boolean
  readonly createdAt: string
  readonly updatedAt: string
}

/** O que o fornecedor vende: código dele, embalagem e conversão para a unidade do estoque. */
export type SupplierItem = {
  readonly id: string
  readonly supplierId: string
  /** Id do item no catálogo ligado (insumo do `recipe-module`, produto do host); `null` = item livre. */
  readonly itemRef: string | null
  readonly itemName: string
  readonly supplierSku: string | null
  /** Unidade em que se compra: `cx`, `fardo`, `kg`, `un`… */
  readonly purchaseUnit: string
  /** Quantas unidades de estoque vêm em uma unidade de compra (caixa com 12 = `12`). */
  readonly unitsPerPurchase: string
  /** Unidade de estoque (`kg`, `un`…); `null` em item livre sem estoque. */
  readonly stockUnit: RecipeUnit | null
  /** Último preço por unidade de compra (do último recebimento ou digitado). */
  readonly lastPrice: string | null
  readonly lastPriceAt: string | null
  /** Menor = preferido primeiro, entre os fornecedores do mesmo item. */
  readonly priority: number
  readonly isActive: boolean
  readonly createdAt: string
  readonly updatedAt: string
}

export type OrderLine = {
  readonly id: string
  readonly position: number
  readonly supplierItemId: string | null
  readonly itemRef: string | null
  readonly itemName: string
  readonly supplierSku: string | null
  readonly purchaseUnit: string
  readonly unitsPerPurchase: string
  readonly stockUnit: RecipeUnit | null
  /** Na unidade de compra. */
  readonly quantity: string
  readonly unitPrice: string
  /** `quantity × unitPrice`, 2 casas. */
  readonly lineTotal: string
  readonly receivedQuantity: string
  readonly canceledQuantity: string
  /** `quantity − received − canceled` (nunca negativo). */
  readonly pendingQuantity: string
  readonly notes: string | null
}

export type PurchaseOrder = {
  readonly id: string
  /** Sequencial por empresa: o número que se fala com o fornecedor. */
  readonly number: number
  readonly supplierId: string
  readonly supplierName: string | null
  readonly status: OrderStatus
  /** `aaaa-mm-dd`. */
  readonly expectedAt: string | null
  readonly isLate: boolean
  readonly subtotal: string
  readonly freight: string
  readonly discount: string
  readonly total: string
  readonly paymentTermDays: readonly number[]
  readonly notes: string
  readonly requiresApproval: boolean
  readonly createdBy: string | null
  readonly submittedAt: string | null
  readonly approvedBy: string | null
  readonly approvedAt: string | null
  readonly rejectionReason: string | null
  readonly sentAt: string | null
  readonly sentVia: DispatchChannel | null
  readonly canceledAt: string | null
  readonly cancelReason: string | null
  readonly closedAt: string | null
  readonly paymentStatus: PaymentStatus
  readonly createdAt: string
  readonly updatedAt: string
  readonly lines: readonly OrderLine[]
}

export type PurchaseOrderSummary = Omit<PurchaseOrder, 'lines'> & {
  readonly lineCount: number
}

export type ReceiptLine = {
  readonly id: string
  readonly orderLineId: string | null
  readonly itemRef: string | null
  readonly itemName: string
  readonly supplierSku: string | null
  readonly purchaseUnit: string
  readonly unitsPerPurchase: string
  readonly stockUnit: RecipeUnit | null
  /** Na unidade de compra. */
  readonly quantity: string
  readonly unitPrice: string
  readonly lineTotal: string
  /** Custo por unidade de estoque com frete e desconto rateados (4 casas). */
  readonly landedUnitCost: string | null
  readonly batchCode: string | null
  readonly expiresAt: string | null
  readonly divergence: Divergence
  readonly divergenceReason: string | null
  readonly stockStatus: IntegrationStatus
}

export type Receipt = {
  readonly id: string
  readonly orderId: string | null
  readonly orderNumber: number | null
  readonly supplierId: string
  readonly supplierName: string | null
  readonly receivedAt: string
  readonly invoiceNumber: string | null
  /** Chave de acesso da NF-e (44 dígitos), única por empresa. */
  readonly invoiceKey: string | null
  readonly invoiceIssuedAt: string | null
  readonly subtotal: string
  readonly freight: string
  readonly discount: string
  readonly total: string
  readonly notes: string
  readonly actorId: string | null
  readonly stockStatus: IntegrationStatus
  readonly payableStatus: IntegrationStatus
  /** Referência da conta a pagar criada pela porta `payables` (opaca). */
  readonly payableRef: string | null
  readonly paymentStatus: PaymentStatus
  readonly createdAt: string
  readonly lines: readonly ReceiptLine[]
}

export type PricePoint = {
  readonly supplierId: string
  readonly supplierName: string | null
  readonly receiptId: string
  readonly receivedAt: string
  readonly purchaseUnit: string
  readonly unitPrice: string
  /** Por unidade de estoque, com rateio. */
  readonly landedUnitCost: string | null
  readonly stockUnit: RecipeUnit | null
}

export type ItemCost = {
  readonly itemRef: string
  readonly stockUnit: RecipeUnit | null
  readonly lastCost: string | null
  readonly lastReceivedAt: string | null
  readonly lastSupplierId: string | null
  /** Média ponderada pela quantidade, na janela de dias da configuração. */
  readonly averageCost: string | null
  readonly averageWindowDays: number
}

/** Quanto do item já foi pedido e ainda não chegou, em unidade de estoque. */
export type IncomingSupply = {
  readonly itemRef: string
  readonly quantity: string
  readonly unit: RecipeUnit
  readonly orderCount: number
  /** Previsão mais próxima (`aaaa-mm-dd`) entre os pedidos abertos. */
  readonly nextExpectedAt: string | null
}

export type SuggestionLine = {
  readonly itemRef: string
  readonly itemName: string
  readonly stockUnit: RecipeUnit
  readonly neededQuantity: string
  readonly onHandQuantity: string | null
  readonly incomingQuantity: string
  readonly minimumQuantity: string | null
  /** Falta, já descontando o que está a caminho, na unidade de estoque. */
  readonly shortageQuantity: string
  readonly supplierItemId: string | null
  readonly purchaseUnit: string | null
  readonly unitsPerPurchase: string | null
  /** Quantidade sugerida na unidade de compra (arredondada para cima). */
  readonly suggestedQuantity: string | null
  readonly unitPrice: string | null
  readonly estimatedTotal: string | null
}

export type SuggestionGroup = {
  readonly supplierId: string | null
  readonly supplierName: string | null
  readonly lines: readonly SuggestionLine[]
  readonly estimatedTotal: string
  /** Total abaixo do pedido mínimo do fornecedor. */
  readonly belowMinimumOrder: boolean
}

export type PurchaseSuggestion = {
  readonly groups: readonly SuggestionGroup[]
  /** `false` sem porta de demanda: a sugestão sai vazia. */
  readonly hasDemandSource: boolean
}

export type Installment = {
  readonly number: number
  /** `aaaa-mm-dd`. */
  readonly dueDate: string
  /** 2 casas. A soma das parcelas é exatamente o total. */
  readonly amount: string
}

/** Item da nota já casado com o cadastro, pronto para virar linha de recebimento (a pessoa confere antes). */
export type NfePreviewLine = {
  readonly itemNumber: number
  readonly supplierSku: string
  readonly description: string
  readonly unit: string
  readonly quantity: string
  readonly unitPrice: string
  readonly total: string
  readonly batchCode: string | null
  readonly expiresAt: string | null
  /** Item do fornecedor com o mesmo código (`cProd`); `null` = item novo, precisa ligar. */
  readonly supplierItemId: string | null
  readonly itemRef: string | null
  readonly itemName: string | null
  readonly unitsPerPurchase: string | null
  readonly stockUnit: RecipeUnit | null
  /** Linha pendente do pedido para o mesmo item. */
  readonly orderLineId: string | null
}

export type NfePreview = {
  readonly accessKey: string
  readonly number: string
  readonly series: string | null
  readonly issuedAt: string | null
  readonly issuer: { readonly document: string | null; readonly name: string }
  /** Fornecedor com o mesmo CNPJ/CPF do emitente; `null` = cadastrar antes de receber. */
  readonly supplierId: string | null
  /** Recebimento que já usou esta chave (nota repetida). */
  readonly alreadyReceivedReceiptId: string | null
  readonly freight: string
  readonly discount: string
  readonly total: string
  readonly installments: readonly Installment[]
  readonly lines: readonly NfePreviewLine[]
}
