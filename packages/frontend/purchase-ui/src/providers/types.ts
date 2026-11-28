/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * O host implementa sobre as rotas do `purchase-module`. Método ausente = ação ausente na tela (sem `approveOrder`,
 * sem botão de aprovar; sem `previewNfe`, sem importar XML).
 */

import type {
  CreateOrderInput,
  CreateSupplierInput,
  DispatchChannel,
  NfePreview,
  OrderStatus,
  PurchaseOrder,
  PurchaseOrderSummary,
  PurchaseSuggestion,
  Receipt,
  ReceiveInput,
  ReportGroup,
  SpendReport,
  Supplier,
  SupplierItem,
  SupplierPerformanceReport,
  UpdateSupplierInput,
} from '@adatechnology/purchase-contracts'
import type { Paginated } from '@adatechnology/recipe-contracts'

export type PurchaseCapabilities = {
  readonly stock: boolean
  readonly payables: boolean
  readonly demand: boolean
  readonly catalog: boolean
  readonly dispatchChannels: readonly DispatchChannel[]
}

export type PurchaseApi = {
  getCapabilities?(): Promise<PurchaseCapabilities>
  listOrders(params: {
    readonly page: number
    readonly pageSize: number
    readonly status?: readonly OrderStatus[]
    readonly supplierId?: string
    readonly lateOnly?: boolean
    readonly search?: string
  }): Promise<Paginated<PurchaseOrderSummary>>
  getOrder(id: string): Promise<PurchaseOrder>
  createOrder?(input: CreateOrderInput): Promise<PurchaseOrder>
  submitOrder?(id: string): Promise<PurchaseOrder>
  approveOrder?(id: string): Promise<PurchaseOrder>
  rejectOrder?(id: string, reason: string): Promise<PurchaseOrder>
  /** Texto pronto do pedido (para copiar ou conferir antes de enviar). */
  getOrderMessage?(id: string, params: { readonly withPrices: boolean }): Promise<{ readonly text: string }>
  sendOrder?(
    id: string,
    params: { readonly channel: DispatchChannel; readonly withPrices: boolean },
  ): Promise<PurchaseOrder>
  cancelOrder?(id: string, reason: string): Promise<PurchaseOrder>
  closeOrder?(id: string, reason?: string): Promise<PurchaseOrder>
  duplicateOrder?(id: string): Promise<PurchaseOrder>
  receiveOrder?(orderId: string, input: ReceiveInput): Promise<Receipt>
  listReceipts?(params: {
    readonly orderId?: string
    readonly page: number
    readonly pageSize: number
  }): Promise<Paginated<Receipt>>
  retryReceipt?(id: string): Promise<Receipt>
  previewNfe?(input: { readonly xml: string; readonly orderId?: string }): Promise<NfePreview>
  getSuggestion?(params: { readonly supplierId?: string }): Promise<PurchaseSuggestion>
  createOrdersFromSuggestion?(input: {
    readonly supplierIds?: readonly string[]
    readonly expectedAt?: string | null
  }): Promise<readonly PurchaseOrder[]>
  listSuppliers(params: {
    readonly page: number
    readonly pageSize: number
    readonly search?: string
    readonly isActive?: boolean
  }): Promise<Paginated<Supplier>>
  createSupplier?(input: CreateSupplierInput): Promise<Supplier>
  updateSupplier?(id: string, input: UpdateSupplierInput): Promise<Supplier>
  listSupplierItems?(supplierId: string): Promise<readonly SupplierItem[]>
  getSpendReport?(query: {
    readonly from: string
    readonly to: string
    readonly groupBy: ReportGroup
  }): Promise<SpendReport>
  getSupplierPerformance?(query: { readonly from: string; readonly to: string }): Promise<SupplierPerformanceReport>
}
