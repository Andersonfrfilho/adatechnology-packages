/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ExchangeRate, ExchangeRateProviderPort, FetchRateParams } from '@adatechnology/exchange-rates-contracts'
import type { LoggerPort } from '@adatechnology/module-http'

import { createBcbPtaxProvider } from './bcbPtax.provider'
import { createFrankfurterProvider } from './frankfurter.provider'

/** First provider with the pair wins; one that throws or lacks it hands over to the next. */
export function createFallbackRateProvider(params: {
  readonly providers: readonly ExchangeRateProviderPort[]
  readonly logger?: LoggerPort
}): ExchangeRateProviderPort {
  return {
    name: params.providers.map((provider) => provider.name).join('>'),
    async fetchRate(fetchParams: FetchRateParams): Promise<ExchangeRate | undefined> {
      for (const provider of params.providers) {
        try {
          const rate = await provider.fetchRate(fetchParams)
          if (rate !== undefined) return rate
        } catch (error) {
          params.logger?.warn('exchange rate provider failed', {
            provider: provider.name,
            currency: fetchParams.currency,
            error: error instanceof Error ? error.message : 'unknown',
          })
        }
      }
      return undefined
    },
  }
}

/** Banco Central PTAX, falling back to Frankfurter (ECB). */
export function createDefaultRateProvider(params: { readonly logger?: LoggerPort } = {}): ExchangeRateProviderPort {
  return createFallbackRateProvider({
    providers: [createBcbPtaxProvider(), createFrankfurterProvider()],
    ...(params.logger ? { logger: params.logger } : {}),
  })
}

/** Deterministic stand-in for tests and demos (never in production): fixed rates, no network. */
export function createFakeRateProvider(params: {
  readonly rates: Readonly<Record<string, number>>
  readonly date?: string
}): ExchangeRateProviderPort {
  return {
    name: 'fake',
    async fetchRate({ currency, now }: FetchRateParams): Promise<ExchangeRate | undefined> {
      const rate = params.rates[currency]
      return rate === undefined
        ? undefined
        : { rate, date: params.date ?? now.toISOString().slice(0, 10), source: 'fake' }
    },
  }
}
