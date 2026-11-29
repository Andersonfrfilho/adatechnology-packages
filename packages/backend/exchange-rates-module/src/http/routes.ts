/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Public, read-only. Rates are global (no tenant); the host adds its own IP rate limit like the sibling public routes.
 */

import { ROUTE_SCOPE, type ModuleRouteTable } from '@adatechnology/module-http'

import type { ExchangeRatesService } from '../ExchangeRatesService'

export type CreateExchangeRatesRoutesParams = {
  readonly service: ExchangeRatesService
  /** Where the host mounts it (default `/exchange-rates`; a multi-tenant host may use `/public/:slug/exchange-rates`). */
  readonly path?: string
  readonly cacheSeconds?: number
}

export function createExchangeRatesRoutes(params: CreateExchangeRatesRoutesParams): ModuleRouteTable {
  const cacheSeconds = params.cacheSeconds ?? 3600
  return [
    {
      method: 'GET',
      path: params.path ?? '/exchange-rates',
      scope: ROUTE_SCOPE.PUBLIC,
      operationId: 'getExchangeRates',
      summary: 'Fresh exchange rates of the base currency, for showing converted prices',
      async handler() {
        return {
          kind: 'json',
          status: 200,
          body: { data: await params.service.getSnapshot() },
          headers: { 'cache-control': `public, max-age=${cacheSeconds}` },
        }
      },
    },
  ]
}
