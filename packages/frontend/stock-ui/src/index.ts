/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export { StockProvider, useStockApi, useStockText } from './providers/StockProvider'
export type { StockProviderProps, StockText } from './providers/StockProvider'
export type { StockApi } from './providers/types'

export { StockLevelsWorkspace, levelStatus } from './components/StockLevelsWorkspace'
export { InventoryWorkspace } from './components/InventoryWorkspace'
export { IngredientStockPanel } from './components/IngredientStockPanel'
export type { IngredientStockPanelProps } from './components/IngredientStockPanel'
export { IngredientStockButton } from './components/IngredientStockButton'
export type { IngredientStockButtonProps } from './components/IngredientStockButton'
export { StockMovementForm } from './components/StockMovementForm'
export { BatchesTable, MovementsTable } from './components/StockHistory'
export type { BatchesTableProps } from './components/StockHistory'
export { LossReportWorkspace } from './components/LossReportWorkspace'
export { LossTrend } from './components/LossTrend'
export { ExpiredWriteOffAction } from './components/ExpiredWriteOffAction'
export type { ExpiredWriteOffActionProps } from './components/ExpiredWriteOffAction'
export { SuppliersWorkspace } from './components/SuppliersWorkspace'
export { SupplierDialog } from './components/SupplierDialog'
export type { SupplierDialogProps } from './components/SupplierDialog'
export { IngredientSuppliersSection } from './components/IngredientSuppliersSection'
export { useLossReport } from './hooks/useLossReport'
export type { LossReportState, LossReportFilters } from './hooks/useLossReport'

export { maskDate, parseDateInput, parseDateStart, toDateInput } from './lib/date'
export { resolvePeriod, barHeights, PERIOD_PRESETS } from './lib/lossReport'
export type { PeriodPreset, ReportPeriod } from './lib/lossReport'
export { resolveStockMessages } from './locales'
export type { StockMessages, StockLocale } from './locales'
