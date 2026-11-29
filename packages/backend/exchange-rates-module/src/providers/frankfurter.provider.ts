/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Frankfurter (api.frankfurter.dev, European Central Bank reference rates): the fallback when the central bank is down or lacks a currency.
 */

import { z } from 'zod'

import type { ExchangeRate, ExchangeRateProviderPort, FetchRateParams } from '@adatechnology/exchange-rates-contracts'

export const FRANKFURTER_SOURCE = 'frankfurter'
export const FRANKFURTER_BASE_URL = 'https://api.frankfurter.dev/v1'

const frankfurterResponseSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rates: z.record(z.string(), z.number().positive().finite()),
})

export type FrankfurterProviderOptions = {
  readonly fetch?: typeof fetch
  readonly baseUrl?: string
  readonly timeoutMilliseconds?: number
}

export function parseFrankfurterResponse(params: {
  readonly payload: unknown
  readonly base: string
}): ExchangeRate | undefined {
  const parsed = frankfurterResponseSchema.safeParse(params.payload)
  if (!parsed.success) throw new Error('Frankfurter: unexpected response shape')
  const rate = parsed.data.rates[params.base]
  return rate === undefined ? undefined : { rate, date: parsed.data.date, source: FRANKFURTER_SOURCE }
}

export function createFrankfurterProvider(options: FrankfurterProviderOptions = {}): ExchangeRateProviderPort {
  const fetchImpl = options.fetch ?? fetch
  const baseUrl = options.baseUrl ?? FRANKFURTER_BASE_URL
  const timeoutMilliseconds = options.timeoutMilliseconds ?? 8000
  return {
    name: FRANKFURTER_SOURCE,
    async fetchRate({ base, currency }: FetchRateParams): Promise<ExchangeRate | undefined> {
      // from the visitor's currency to the base: how many base units one unit of it buys.
      const response = await fetchImpl(
        `${baseUrl}/latest?from=${encodeURIComponent(currency)}&to=${encodeURIComponent(base)}`,
        { signal: AbortSignal.timeout(timeoutMilliseconds) },
      )
      if (response.status === 404) return undefined
      if (!response.ok) throw new Error(`Frankfurter: HTTP ${response.status}`)
      return parseFrankfurterResponse({ payload: await response.json(), base })
    },
  }
}
