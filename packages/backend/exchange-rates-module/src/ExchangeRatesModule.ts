/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Composition root. The host injects the database; the provider defaults to Banco Central PTAX with Frankfurter as fallback.
 * `provider: undefined` + no network is the host's call (feature off = do not create the module).
 */

import {
  currenciesOf,
  type ExchangeRateProviderPort,
  type LocaleCurrencyMap,
} from '@adatechnology/exchange-rates-contracts'
import type { LoggerPort, ModuleRouteTable } from '@adatechnology/module-http'

import type { ExchangeRatesDatabase } from './database.types'
import { createPostgresExchangeRateStore, type ExchangeRateStorePort } from './exchangeRateStore'
import { ExchangeRatesRefreshJob } from './ExchangeRatesRefreshJob'
import { ExchangeRatesService } from './ExchangeRatesService'
import { createExchangeRatesRoutes } from './http/routes'
import { createDefaultRateProvider } from './providers/composite.providers'

export type CreateExchangeRatesModuleParams = {
  readonly db: ExchangeRatesDatabase
  readonly base: string
  /** Which locale shows which currency; the module keeps quoted exactly those currencies. */
  readonly localeCurrencies: LocaleCurrencyMap
  readonly provider?: ExchangeRateProviderPort
  readonly store?: ExchangeRateStorePort
  readonly staleAfterDays?: number
  readonly routePath?: string
  readonly now?: () => Date
  readonly logger?: LoggerPort
}

export type ExchangeRatesModule = {
  readonly service: ExchangeRatesService
  readonly job: ExchangeRatesRefreshJob
  readonly routes: ModuleRouteTable
}

export function createExchangeRatesModule(params: CreateExchangeRatesModuleParams): ExchangeRatesModule {
  const service = new ExchangeRatesService({
    base: params.base,
    currencies: currenciesOf({ map: params.localeCurrencies, base: params.base }),
    provider: params.provider ?? createDefaultRateProvider(params.logger ? { logger: params.logger } : {}),
    store: params.store ?? createPostgresExchangeRateStore(params.db),
    ...(params.staleAfterDays !== undefined ? { staleAfterDays: params.staleAfterDays } : {}),
    ...(params.now ? { now: params.now } : {}),
    ...(params.logger ? { logger: params.logger } : {}),
  })
  const job = new ExchangeRatesRefreshJob({
    db: params.db,
    service,
    ...(params.logger ? { logger: params.logger } : {}),
  })
  const routes = createExchangeRatesRoutes({ service, ...(params.routePath ? { path: params.routePath } : {}) })
  return { service, job, routes }
}
