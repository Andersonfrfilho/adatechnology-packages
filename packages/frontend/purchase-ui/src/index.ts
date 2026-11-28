/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export { PurchaseProvider, usePurchaseApi, usePurchaseText } from './providers/PurchaseProvider'
export type { PurchaseProviderProps, PurchaseText } from './providers/PurchaseProvider'
export type { PurchaseApi, PurchaseCapabilities } from './providers/types'

export { PurchaseOrdersWorkspace } from './components/PurchaseOrdersWorkspace'
export type { PurchaseOrdersWorkspaceProps } from './components/PurchaseOrdersWorkspace'
export { PurchaseOrderPanel } from './components/PurchaseOrderPanel'
export type { PurchaseOrderPanelProps } from './components/PurchaseOrderPanel'
export { NewOrderDialog } from './components/NewOrderDialog'
export type { NewOrderDialogProps } from './components/NewOrderDialog'
export { SendOrderDialog } from './components/SendOrderDialog'
export type { SendOrderDialogProps } from './components/SendOrderDialog'
export { ReceiveOrderForm } from './components/ReceiveOrderForm'
export type { ReceiveOrderFormProps } from './components/ReceiveOrderForm'
export { ReasonDialog } from './components/ReasonDialog'
export type { ReasonDialogProps } from './components/ReasonDialog'
export { OrderStatusChip } from './components/OrderStatusChip'
export { PurchaseSuggestionWorkspace } from './components/PurchaseSuggestionWorkspace'
export type { PurchaseSuggestionWorkspaceProps } from './components/PurchaseSuggestionWorkspace'
export { PurchaseSuppliersWorkspace } from './components/PurchaseSuppliersWorkspace'
export { PurchaseSupplierDialog } from './components/PurchaseSupplierDialog'
export type { PurchaseSupplierDialogProps } from './components/PurchaseSupplierDialog'
export { PurchaseReportsWorkspace } from './components/PurchaseReportsWorkspace'

export { applyNfePreview, buildReceiveRows, rowDivergence, toReceiveInput } from './lib/receiveDraft'
export type { ReceiveExtras, ReceiveRow } from './lib/receiveDraft'
export { formatCivilDate, monthToDate } from './lib/format'
export { resolvePurchaseMessages } from './locales'
export type { PurchaseMessages, PurchaseLocale } from './locales'
