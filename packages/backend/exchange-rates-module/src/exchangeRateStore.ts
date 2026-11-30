/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { eq } from 'drizzle-orm'

import type { ExchangeRate } from '@adatechnology/exchange-rates-contracts'

import type { ExchangeRatesDatabase } from './database.types'
import { exchangeRates } from './schema'

export type StoredExchangeRate = ExchangeRate & {
  readonly base: string
  readonly currency: string
  readonly fetchedAt: Date
}

export type ExchangeRateStorePort = {
  readonly listByBase: (base: string) => Promise<StoredExchangeRate[]>
  readonly upsert: (rate: StoredExchangeRate) => Promise<void>
}

export function createPostgresExchangeRateStore(db: ExchangeRatesDatabase): ExchangeRateStorePort {
  return {
    async listByBase(base) {
      const rows = await db.select().from(exchangeRates).where(eq(exchangeRates.base, base))
      return rows.map((row) => ({
        base: row.base,
        currency: row.currency,
        rate: row.rate,
        date: row.quotedOn,
        source: row.source,
        fetchedAt: row.fetchedAt,
      }))
    },
    async upsert(rate) {
      const values = {
        base: rate.base,
        currency: rate.currency,
        rate: rate.rate,
        quotedOn: rate.date,
        source: rate.source,
        fetchedAt: rate.fetchedAt,
      }
      await db
        .insert(exchangeRates)
        .values(values)
        .onConflictDoUpdate({ target: [exchangeRates.base, exchangeRates.currency], set: values })
    },
  }
}

export function createInMemoryExchangeRateStore(): ExchangeRateStorePort {
  const rows = new Map<string, StoredExchangeRate>()
  return {
    async listByBase(base) {
      return [...rows.values()].filter((row) => row.base === base)
    },
    async upsert(rate) {
      rows.set(`${rate.base}:${rate.currency}`, rate)
    },
  }
}
