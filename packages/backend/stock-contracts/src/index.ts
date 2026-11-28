/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export { MOVEMENT_KIND, MOVEMENT_KINDS, INVENTORY_STATUS, DEDUCTION_STATUS } from './stock.types'
export type {
  MovementKind,
  InventoryStatus,
  DeductionStatus,
  StockLevelView,
  StockBatch,
  StockMovement,
  InventoryCount,
  InventoryCountLine,
  InventoryCountSummary,
  OrderLineDeduction,
  OrderDeductionResult,
  ExpiringBatch,
} from './stock.types'

export {
  LOSS_CATEGORY,
  LOSS_CATEGORIES,
  RECORDABLE_LOSS_CATEGORIES,
  REPORT_BUCKET,
  REPORT_BUCKETS,
  LOSS_REPORT_SORT,
  LOSS_REPORT_SORTS,
  VALUATION_SOURCE,
} from './losses.types'
export type {
  LossCategory,
  RecordableLossCategory,
  ReportBucket,
  LossReportSort,
  ValuationSource,
  LossReport,
  LossReportRow,
  LossReportCategoryTotal,
  LossReportPoint,
  WrittenOffBatch,
  WriteOffExpiredResult,
  BatchesWrittenOffEvent,
} from './losses.types'

export { SUPPLIER_SORT, SUPPLIER_SORTS, SORT_ORDER } from './suppliers.types'
export type { Supplier, SupplierSort, SortOrder, LastPurchase, IngredientSupplier } from './suppliers.types'

export {
  STOCK_LIMITS,
  ADJUST_DIRECTION,
  receiveBatchSchema,
  adjustStockSchema,
  recordLossSchema,
  setMinimumSchema,
  orderLineSchema,
  deductOrderSchema,
  listLevelsQuerySchema,
  listMovementsQuerySchema,
  listBatchesQuerySchema,
  openInventorySchema,
  recordCountsSchema,
  listInventoriesQuerySchema,
  stockLevelsLookupSchema,
  lossReportQuerySchema,
  writeOffExpiredSchema,
  createSupplierSchema,
  updateSupplierSchema,
  listSuppliersQuerySchema,
  ingredientSupplierSchema,
  lastPurchasesQuerySchema,
} from './schemas'
export type {
  AdjustDirection,
  ReceiveBatchInput,
  ReceiveBatchData,
  AdjustStockInput,
  AdjustStockData,
  RecordLossInput,
  RecordLossData,
  SetMinimumData,
  DeductOrderInput,
  DeductOrderData,
  ListLevelsQuery,
  ListMovementsQuery,
  ListBatchesQuery,
  OpenInventoryData,
  RecordCountsData,
  ListInventoriesQuery,
  StockLevelsLookupData,
  LossReportQuery,
  LossReportQueryInput,
  WriteOffExpiredData,
  CreateSupplierInput,
  CreateSupplierData,
  UpdateSupplierInput,
  UpdateSupplierData,
  ListSuppliersQuery,
  IngredientSupplierInput,
  IngredientSupplierData,
  LastPurchasesQuery,
} from './schemas'

export {
  StockError,
  STOCK_ERROR_CODES,
  StockDisabledError,
  StockIngredientNotFoundError,
  StockBatchNotFoundError,
  StockIncompatibleUnitError,
  InsufficientBatchError,
  InventoryNotFoundError,
  InventoryClosedError,
  InventoryAlreadyOpenError,
  StockConfigMissingError,
  StockUnauthenticatedError,
  StockBatchNotExpiredError,
  StockSupplierNotFoundError,
  StockSupplierDocumentTakenError,
  StockSupplierInUseError,
  StockReportRangeTooLongError,
  StockSuppliersManagedExternallyError,
} from './errors'

export { DEFAULT_STOCK_SCOPES } from './providers'
export type {
  StockIngredient,
  IngredientCatalogPort,
  RecipeSourcePort,
  IncomingSupplyPort,
  SupplierDirectoryPort,
  DirectorySupplier,
  BelowMinimumEvent,
  StockHooks,
  StockScopes,
  StockModuleConfig,
} from './providers'

export { planFefoConsumption } from './fefo'
export type { FefoBatch, FefoAllocation, FefoPlan } from './fefo'

export { localDateIn, bucketOfLocalDate, listBuckets } from './reportBuckets'
