/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Refresh keeps the last known rate when a provider fails; reading hides a rate fetched more than
 * `staleAfterDays` ago (an old number shown as current is worse than no conversion).
 */

import {
  isRateStale,
  type ExchangeRate,
  type ExchangeRateProviderPort,
  type ExchangeRatesSnapshot,
} from '@adatechnology/exchange-rates-contracts'
import type { LoggerPort } from '@adatechnology/module-http'

import type { ExchangeRateStorePort } from './exchangeRateStore'

export type ExchangeRatesServiceParams = {
  readonly base: string
  readonly currencies: readonly string[]
  readonly provider: ExchangeRateProviderPort
  readonly store: ExchangeRateStorePort
  readonly staleAfterDays?: number
  /** A currency refreshed more recently than this is skipped (at most one fetch a day per currency). */
  readonly minRefreshIntervalHours?: number
  readonly now?: () => Date
  readonly logger?: LoggerPort
}

export type RefreshResult = { readonly updated: string[]; readonly skipped: string[]; readonly failed: string[] }

const HOUR_MILLISECONDS = 60 * 60 * 1000

export class ExchangeRatesService {
  private readonly staleAfterDays: number
  private readonly minRefreshMilliseconds: number
  private readonly now: () => Date

  constructor(private readonly params: ExchangeRatesServiceParams) {
    this.staleAfterDays = params.staleAfterDays ?? 3
    this.minRefreshMilliseconds = (params.minRefreshIntervalHours ?? 20) * HOUR_MILLISECONDS
    this.now = params.now ?? (() => new Date())
  }

  async refresh(options: { readonly force?: boolean } = {}): Promise<RefreshResult> {
    const { base, currencies, store, logger } = this.params
    const stored = new Map((await store.listByBase(base)).map((row) => [row.currency, row]))
    const result: RefreshResult = { updated: [], skipped: [], failed: [] }
    for (const currency of currencies) {
      const current = stored.get(currency)
      if (
        !options.force &&
        current !== undefined &&
        this.now().getTime() - current.fetchedAt.getTime() < this.minRefreshMilliseconds
      ) {
        result.skipped.push(currency)
        continue
      }
      const rate = await this.fetchOne(currency)
      if (rate === undefined) {
        result.failed.push(currency)
        logger?.warn('exchange rate refresh failed; keeping the last known rate', { base, currency })
        continue
      }
      await store.upsert({ ...rate, base, currency, fetchedAt: this.now() })
      result.updated.push(currency)
    }
    return result
  }

  private async fetchOne(currency: string): Promise<ExchangeRate | undefined> {
    try {
      return await this.params.provider.fetchRate({ base: this.params.base, currency, now: this.now() })
    } catch (error) {
      this.params.logger?.warn('exchange rate provider error', {
        currency,
        error: error instanceof Error ? error.message : 'unknown',
      })
      return undefined
    }
  }

  /** Only fresh rates of the configured currencies. Empty `rates` = nothing to convert. */
  async getSnapshot(): Promise<ExchangeRatesSnapshot> {
    const { base, currencies, store } = this.params
    const now = this.now()
    const rates: Record<string, ExchangeRate> = {}
    for (const row of await store.listByBase(base)) {
      if (
        !currencies.includes(row.currency) ||
        isRateStale({ fetchedAt: row.fetchedAt, now, staleAfterDays: this.staleAfterDays })
      )
        continue
      rates[row.currency] = { rate: row.rate, date: row.date, source: row.source }
    }
    return { base, rates }
  }
}
