/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { LocaleCurrencyMap } from './exchangeRates.types'

export function currencyForLocale(params: {
  readonly map: LocaleCurrencyMap
  readonly locale: string
  readonly base: string
}): string | undefined {
  const currency = params.map[params.locale]
  return currency === undefined || currency === params.base ? undefined : currency
}

/** Every currency the map asks for, once each, never the base: what the module has to keep quoted. */
export function currenciesOf(params: { readonly map: LocaleCurrencyMap; readonly base: string }): string[] {
  return [...new Set(Object.values(params.map))].filter((currency) => currency !== params.base)
}
