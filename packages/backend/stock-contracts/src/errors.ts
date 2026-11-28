/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export class StockError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
    public readonly details?: Record<string, unknown>,
    public readonly publicDetails?: Readonly<Record<string, unknown>>,
  ) {
    super(message)
    this.name = 'StockError'
  }
}

export const STOCK_ERROR_CODES = {
  DISABLED: 'STOCK_DISABLED',
  INGREDIENT_NOT_FOUND: 'STOCK_INGREDIENT_NOT_FOUND',
  BATCH_NOT_FOUND: 'STOCK_BATCH_NOT_FOUND',
  INCOMPATIBLE_UNIT: 'STOCK_INCOMPATIBLE_UNIT',
  INSUFFICIENT_BATCH: 'STOCK_INSUFFICIENT_BATCH',
  INVENTORY_NOT_FOUND: 'STOCK_INVENTORY_NOT_FOUND',
  INVENTORY_CLOSED: 'STOCK_INVENTORY_CLOSED',
  INVENTORY_ALREADY_OPEN: 'STOCK_INVENTORY_ALREADY_OPEN',
  CONFIG_MISSING: 'STOCK_CONFIG_MISSING',
  UNAUTHENTICATED: 'STOCK_UNAUTHENTICATED',
  BATCH_NOT_EXPIRED: 'STOCK_BATCH_NOT_EXPIRED',
  SUPPLIER_NOT_FOUND: 'STOCK_SUPPLIER_NOT_FOUND',
  SUPPLIER_DOCUMENT_TAKEN: 'STOCK_SUPPLIER_DOCUMENT_TAKEN',
  SUPPLIER_IN_USE: 'STOCK_SUPPLIER_IN_USE',
  REPORT_RANGE_TOO_LONG: 'STOCK_REPORT_RANGE_TOO_LONG',
  SUPPLIERS_MANAGED_EXTERNALLY: 'STOCK_SUPPLIERS_MANAGED_EXTERNALLY',
} as const

/** Estoque desligado para a empresa: o módulo é opcional e a resposta é a de recurso inexistente. */
export class StockDisabledError extends StockError {
  constructor() {
    super('Estoque não habilitado para a empresa.', 404, STOCK_ERROR_CODES.DISABLED)
    this.name = 'StockDisabledError'
  }
}

export class StockIngredientNotFoundError extends StockError {
  constructor(ingredientId: string) {
    super('Insumo não encontrado.', 404, STOCK_ERROR_CODES.INGREDIENT_NOT_FOUND, { ingredientId })
    this.name = 'StockIngredientNotFoundError'
  }
}

export class StockBatchNotFoundError extends StockError {
  constructor(batchId: string) {
    super('Lote não encontrado.', 404, STOCK_ERROR_CODES.BATCH_NOT_FOUND, { batchId })
    this.name = 'StockBatchNotFoundError'
  }
}

export class StockIncompatibleUnitError extends StockError {
  constructor(params: { readonly unit: string; readonly ingredientUnit: string }) {
    super('Unidade não converte para a do insumo.', 422, STOCK_ERROR_CODES.INCOMPATIBLE_UNIT, params, params)
    this.name = 'StockIncompatibleUnitError'
  }
}

export class InsufficientBatchError extends StockError {
  constructor(params: { readonly batchId: string; readonly remainingQuantity: string }) {
    super('O lote não tem essa quantidade.', 422, STOCK_ERROR_CODES.INSUFFICIENT_BATCH, params, params)
    this.name = 'InsufficientBatchError'
  }
}

export class InventoryNotFoundError extends StockError {
  constructor(inventoryId: string) {
    super('Inventário não encontrado.', 404, STOCK_ERROR_CODES.INVENTORY_NOT_FOUND, { inventoryId })
    this.name = 'InventoryNotFoundError'
  }
}

export class InventoryClosedError extends StockError {
  constructor(inventoryId: string) {
    super('Inventário já aplicado ou cancelado.', 409, STOCK_ERROR_CODES.INVENTORY_CLOSED, { inventoryId })
    this.name = 'InventoryClosedError'
  }
}

/** Dois inventários abertos ao mesmo tempo aplicariam o mesmo ajuste duas vezes. */
export class InventoryAlreadyOpenError extends StockError {
  constructor(inventoryId: string) {
    super(
      'Já existe um inventário aberto.',
      409,
      STOCK_ERROR_CODES.INVENTORY_ALREADY_OPEN,
      { inventoryId },
      { inventoryId },
    )
    this.name = 'InventoryAlreadyOpenError'
  }
}

export class StockConfigMissingError extends StockError {
  constructor(field: string) {
    super(`Configuração ausente: ${field}.`, 500, STOCK_ERROR_CODES.CONFIG_MISSING, { field })
    this.name = 'StockConfigMissingError'
  }
}

export class StockUnauthenticatedError extends StockError {
  constructor() {
    super('Rota exige contexto autenticado.', 401, STOCK_ERROR_CODES.UNAUTHENTICATED)
    this.name = 'StockUnauthenticatedError'
  }
}

/** Baixa de vencido só de lote vencido: o que ainda vale é perda comum, com outra categoria. */
export class StockBatchNotExpiredError extends StockError {
  constructor(batchId: string) {
    super('O lote ainda não venceu.', 422, STOCK_ERROR_CODES.BATCH_NOT_EXPIRED, { batchId }, { batchId })
    this.name = 'StockBatchNotExpiredError'
  }
}

export class StockSupplierNotFoundError extends StockError {
  constructor(supplierId: string) {
    super('Fornecedor não encontrado.', 404, STOCK_ERROR_CODES.SUPPLIER_NOT_FOUND, { supplierId })
    this.name = 'StockSupplierNotFoundError'
  }
}

export class StockSupplierDocumentTakenError extends StockError {
  constructor() {
    super('Já existe fornecedor com este documento.', 409, STOCK_ERROR_CODES.SUPPLIER_DOCUMENT_TAKEN)
    this.name = 'StockSupplierDocumentTakenError'
  }
}

/** Fornecedor com lote recebido guarda o histórico de compras: desative em vez de excluir. */
export class StockSupplierInUseError extends StockError {
  constructor(supplierId: string) {
    super('Fornecedor com entradas registradas: desative em vez de excluir.', 409, STOCK_ERROR_CODES.SUPPLIER_IN_USE, {
      supplierId,
    })
    this.name = 'StockSupplierInUseError'
  }
}

export class StockReportRangeTooLongError extends StockError {
  constructor(maxDays: number) {
    super(`Período maior que ${maxDays} dias.`, 400, STOCK_ERROR_CODES.REPORT_RANGE_TOO_LONG, { maxDays }, { maxDays })
    this.name = 'StockReportRangeTooLongError'
  }
}

/** Com o diretório de fornecedores ligado (Compras), o cadastro é feito lá; aqui é só leitura. */
export class StockSuppliersManagedExternallyError extends StockError {
  constructor() {
    super('Fornecedores são cadastrados no módulo de Compras.', 409, STOCK_ERROR_CODES.SUPPLIERS_MANAGED_EXTERNALLY)
    this.name = 'StockSuppliersManagedExternallyError'
  }
}
