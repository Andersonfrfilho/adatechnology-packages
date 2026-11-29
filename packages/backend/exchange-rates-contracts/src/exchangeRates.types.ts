/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

/** Units of the base currency that buy ONE unit of the target currency (BRL base, USD target: 5.32). */
export type ExchangeRate = {
  readonly rate: number
  /** Quotation day, `YYYY-MM-DD`. */
  readonly date: string
  /** Who quoted it (`bcb-ptax`, `frankfurter`...). Shown to the visitor. */
  readonly source: string
}

export type ExchangeRatesSnapshot = {
  readonly base: string
  readonly rates: Readonly<Record<string, ExchangeRate>>
}

/** Locale (as the app names it) to the currency its visitors should see; locales without an entry see nothing extra. */
export type LocaleCurrencyMap = Readonly<Record<string, string>>

export type FetchRateParams = {
  readonly base: string
  readonly currency: string
  readonly now: Date
}

/** Port for one source of quotations. `undefined` = this source does not have that pair (the next one is tried). */
export type ExchangeRateProviderPort = {
  readonly name: string
  readonly fetchRate: (params: FetchRateParams) => Promise<ExchangeRate | undefined>
}

/** What the UI needs to print `≈ US$ 395` and explain it; the sentence itself is the app's (it owns the languages). */
export type ApproximationTooltipData = {
  /** One unit of the visitor's currency, formatted: `US$ 1`. */
  readonly oneUnit: string
  /** The rate in the base currency, formatted: `R$ 5.32`. */
  readonly rateInBase: string
  /** Quotation day in the visitor's language: `28 Nov 2026`. */
  readonly date: string
  readonly source: string
}

export type ApproximateAmount = {
  readonly currency: string
  /** Whole units of the visitor's currency. */
  readonly amount: number
  /** `≈ US$ 395`. */
  readonly text: string
  readonly tooltip: ApproximationTooltipData
}
