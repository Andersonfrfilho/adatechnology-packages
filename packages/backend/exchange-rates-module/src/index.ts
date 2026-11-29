/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export * from './schema'
export {
  runExchangeRatesMigrations,
  exchangeRatesMigrationsFolder,
  EXCHANGE_RATES_MIGRATIONS_TABLE,
} from './runMigrations'
export type { RunExchangeRatesMigrationsParams } from './runMigrations'
export type { ExchangeRatesDatabase } from './database.types'
export { createPostgresExchangeRateStore, createInMemoryExchangeRateStore } from './exchangeRateStore'
export type { ExchangeRateStorePort, StoredExchangeRate } from './exchangeRateStore'
export { ExchangeRatesService } from './ExchangeRatesService'
export type { ExchangeRatesServiceParams, RefreshResult } from './ExchangeRatesService'
export { ExchangeRatesRefreshJob } from './ExchangeRatesRefreshJob'
export type { ExchangeRatesRefreshJobParams } from './ExchangeRatesRefreshJob'
export { createExchangeRatesRoutes } from './http/routes'
export type { CreateExchangeRatesRoutesParams } from './http/routes'
export { createExchangeRatesModule } from './ExchangeRatesModule'
export type { ExchangeRatesModule, CreateExchangeRatesModuleParams } from './ExchangeRatesModule'
export {
  createBcbPtaxProvider,
  buildBcbPtaxUrl,
  parseBcbPtaxResponse,
  BCB_PTAX_SOURCE,
} from './providers/bcbPtax.provider'
export {
  createFrankfurterProvider,
  parseFrankfurterResponse,
  FRANKFURTER_SOURCE,
} from './providers/frankfurter.provider'
export {
  createFallbackRateProvider,
  createDefaultRateProvider,
  createFakeRateProvider,
} from './providers/composite.providers'
