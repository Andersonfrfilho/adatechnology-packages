/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Mesma forma dos erros dos outros módulos (`statusCode`, `code`, `publicDetails`): o filtro do `module-http`
 * reconhece pela forma.
 */

export class PurchaseError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
    public readonly details?: Record<string, unknown>,
    public readonly publicDetails?: Readonly<Record<string, unknown>>,
  ) {
    super(message)
    this.name = 'PurchaseError'
  }
}

export const PURCHASE_ERROR_CODES = {
  DISABLED: 'PURCHASE_DISABLED',
  UNAUTHENTICATED: 'PURCHASE_UNAUTHENTICATED',
  CONFIG_MISSING: 'PURCHASE_CONFIG_MISSING',
  SUPPLIER_NOT_FOUND: 'PURCHASE_SUPPLIER_NOT_FOUND',
  SUPPLIER_INACTIVE: 'PURCHASE_SUPPLIER_INACTIVE',
  SUPPLIER_DOCUMENT_TAKEN: 'PURCHASE_SUPPLIER_DOCUMENT_TAKEN',
  SUPPLIER_IN_USE: 'PURCHASE_SUPPLIER_IN_USE',
  SUPPLIER_ITEM_NOT_FOUND: 'PURCHASE_SUPPLIER_ITEM_NOT_FOUND',
  SUPPLIER_ITEM_TAKEN: 'PURCHASE_SUPPLIER_ITEM_TAKEN',
  ITEM_NOT_FOUND: 'PURCHASE_ITEM_NOT_FOUND',
  ORDER_NOT_FOUND: 'PURCHASE_ORDER_NOT_FOUND',
  ORDER_LINE_NOT_FOUND: 'PURCHASE_ORDER_LINE_NOT_FOUND',
  INVALID_TRANSITION: 'PURCHASE_INVALID_TRANSITION',
  SELF_APPROVAL: 'PURCHASE_SELF_APPROVAL',
  RECEIPT_NOT_FOUND: 'PURCHASE_RECEIPT_NOT_FOUND',
  INVOICE_ALREADY_RECEIVED: 'PURCHASE_INVOICE_ALREADY_RECEIVED',
  INSTALLMENTS_MISMATCH: 'PURCHASE_INSTALLMENTS_MISMATCH',
  DISPATCH_UNAVAILABLE: 'PURCHASE_DISPATCH_UNAVAILABLE',
  NO_CONTACT: 'PURCHASE_SUPPLIER_NO_CONTACT',
  NFE_INVALID: 'PURCHASE_NFE_INVALID',
  REPORT_RANGE_TOO_LONG: 'PURCHASE_REPORT_RANGE_TOO_LONG',
} as const

export class PurchaseDisabledError extends PurchaseError {
  constructor() {
    super('Compras não habilitado para a empresa.', 404, PURCHASE_ERROR_CODES.DISABLED)
    this.name = 'PurchaseDisabledError'
  }
}

export class PurchaseUnauthenticatedError extends PurchaseError {
  constructor() {
    super('Sem empresa autenticada.', 401, PURCHASE_ERROR_CODES.UNAUTHENTICATED)
    this.name = 'PurchaseUnauthenticatedError'
  }
}

export class PurchaseConfigMissingError extends PurchaseError {
  constructor(field: string) {
    super(`Configuração ausente ou inválida: ${field}.`, 500, PURCHASE_ERROR_CODES.CONFIG_MISSING, { field })
    this.name = 'PurchaseConfigMissingError'
  }
}

export class SupplierNotFoundError extends PurchaseError {
  constructor(supplierId: string) {
    super('Fornecedor não encontrado.', 404, PURCHASE_ERROR_CODES.SUPPLIER_NOT_FOUND, { supplierId })
    this.name = 'SupplierNotFoundError'
  }
}

export class SupplierInactiveError extends PurchaseError {
  constructor(supplierId: string) {
    super('Fornecedor desativado.', 422, PURCHASE_ERROR_CODES.SUPPLIER_INACTIVE, { supplierId })
    this.name = 'SupplierInactiveError'
  }
}

export class SupplierDocumentTakenError extends PurchaseError {
  constructor() {
    super('Já existe fornecedor com este documento.', 409, PURCHASE_ERROR_CODES.SUPPLIER_DOCUMENT_TAKEN)
    this.name = 'SupplierDocumentTakenError'
  }
}

export class SupplierInUseError extends PurchaseError {
  constructor(supplierId: string) {
    super(
      'Fornecedor com pedidos ou recebimentos: desative em vez de excluir.',
      409,
      PURCHASE_ERROR_CODES.SUPPLIER_IN_USE,
      {
        supplierId,
      },
    )
    this.name = 'SupplierInUseError'
  }
}

export class SupplierItemNotFoundError extends PurchaseError {
  constructor(supplierItemId: string) {
    super('Item do fornecedor não encontrado.', 404, PURCHASE_ERROR_CODES.SUPPLIER_ITEM_NOT_FOUND, { supplierItemId })
    this.name = 'SupplierItemNotFoundError'
  }
}

export class SupplierItemTakenError extends PurchaseError {
  constructor() {
    super(
      'Este fornecedor já tem um item com este código ou ligado a este item do catálogo.',
      409,
      PURCHASE_ERROR_CODES.SUPPLIER_ITEM_TAKEN,
    )
    this.name = 'SupplierItemTakenError'
  }
}

export class PurchaseItemNotFoundError extends PurchaseError {
  constructor(itemRef: string) {
    super('Item não encontrado no catálogo.', 404, PURCHASE_ERROR_CODES.ITEM_NOT_FOUND, { itemRef }, { itemRef })
    this.name = 'PurchaseItemNotFoundError'
  }
}

export class OrderNotFoundError extends PurchaseError {
  constructor(orderId: string) {
    super('Pedido de compra não encontrado.', 404, PURCHASE_ERROR_CODES.ORDER_NOT_FOUND, { orderId })
    this.name = 'OrderNotFoundError'
  }
}

export class OrderLineNotFoundError extends PurchaseError {
  constructor(orderLineId: string) {
    super(
      'Linha do pedido não encontrada.',
      422,
      PURCHASE_ERROR_CODES.ORDER_LINE_NOT_FOUND,
      { orderLineId },
      { orderLineId },
    )
    this.name = 'OrderLineNotFoundError'
  }
}

export class InvalidOrderTransitionError extends PurchaseError {
  constructor(params: { readonly status: string; readonly action: string }) {
    super('Ação não permitida no status atual do pedido.', 409, PURCHASE_ERROR_CODES.INVALID_TRANSITION, params, params)
    this.name = 'InvalidOrderTransitionError'
  }
}

export class SelfApprovalError extends PurchaseError {
  constructor() {
    super('Quem enviou o pedido para aprovação não pode aprová-lo.', 403, PURCHASE_ERROR_CODES.SELF_APPROVAL)
    this.name = 'SelfApprovalError'
  }
}

export class ReceiptNotFoundError extends PurchaseError {
  constructor(receiptId: string) {
    super('Recebimento não encontrado.', 404, PURCHASE_ERROR_CODES.RECEIPT_NOT_FOUND, { receiptId })
    this.name = 'ReceiptNotFoundError'
  }
}

export class InvoiceAlreadyReceivedError extends PurchaseError {
  constructor(receiptId: string) {
    super(
      'Esta nota já foi recebida.',
      409,
      PURCHASE_ERROR_CODES.INVOICE_ALREADY_RECEIVED,
      { receiptId },
      { receiptId },
    )
    this.name = 'InvoiceAlreadyReceivedError'
  }
}

export class InstallmentsMismatchError extends PurchaseError {
  constructor(params: { readonly total: string; readonly installments: string }) {
    super(
      'A soma das parcelas não fecha com o total do recebimento.',
      422,
      PURCHASE_ERROR_CODES.INSTALLMENTS_MISMATCH,
      params,
      params,
    )
    this.name = 'InstallmentsMismatchError'
  }
}

export class DispatchUnavailableError extends PurchaseError {
  constructor(channel: string) {
    super(
      'Envio por este canal não está configurado.',
      422,
      PURCHASE_ERROR_CODES.DISPATCH_UNAVAILABLE,
      { channel },
      { channel },
    )
    this.name = 'DispatchUnavailableError'
  }
}

export class SupplierNoContactError extends PurchaseError {
  constructor(channel: string) {
    super('Fornecedor sem contato para este canal.', 422, PURCHASE_ERROR_CODES.NO_CONTACT, { channel }, { channel })
    this.name = 'SupplierNoContactError'
  }
}

export class NfeInvalidError extends PurchaseError {
  constructor(reason: string) {
    super('XML de NF-e inválido.', 422, PURCHASE_ERROR_CODES.NFE_INVALID, { reason }, { reason })
    this.name = 'NfeInvalidError'
  }
}

export class ReportRangeTooLongError extends PurchaseError {
  constructor(maxDays: number) {
    super(
      'Período longo demais para o relatório.',
      422,
      PURCHASE_ERROR_CODES.REPORT_RANGE_TOO_LONG,
      { maxDays },
      { maxDays },
    )
    this.name = 'ReportRangeTooLongError'
  }
}
