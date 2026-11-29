/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ApproximateAmount, ExchangeRate } from './exchangeRates.types'

export type BuildApproximateAmountParams = {
  /** Price in the base currency, in cents. */
  readonly amountCents: number
  readonly base: string
  readonly currency: string
  readonly locale: string
  readonly rate: ExchangeRate
}

export function convertFromBase(params: { readonly amountCents: number; readonly rate: number }): number {
  return Math.round(params.amountCents / 100 / params.rate)
}

function formatMoney(params: {
  readonly locale: string
  readonly currency: string
  readonly value: number
  readonly fractionDigits: number
}): string {
  return new Intl.NumberFormat(params.locale, {
    style: 'currency',
    currency: params.currency,
    minimumFractionDigits: params.fractionDigits,
    maximumFractionDigits: params.fractionDigits,
  }).format(params.value)
}

/** Whole units in the visitor's currency plus the data of the "this is a conversion" tooltip. Nothing when it would show 0. */
export function buildApproximateAmount(params: BuildApproximateAmountParams): ApproximateAmount | undefined {
  const amount = convertFromBase({ amountCents: params.amountCents, rate: params.rate.rate })
  if (amount <= 0) return undefined
  const { locale, currency, base, rate } = params
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${rate.date}T12:00:00Z`),
  )
  return {
    currency,
    amount,
    text: `≈ ${formatMoney({ locale, currency, value: amount, fractionDigits: 0 })}`,
    tooltip: {
      oneUnit: formatMoney({ locale, currency, value: 1, fractionDigits: 0 }),
      rateInBase: formatMoney({ locale, currency: base, value: rate.rate, fractionDigits: 2 }),
      date,
      source: rate.source,
    },
  }
}

/** A rate fetched more than `staleAfterDays` ago is not trusted: the conversion is hidden instead of showing an old number. */
export function isRateStale(params: {
  readonly fetchedAt: Date
  readonly now: Date
  readonly staleAfterDays: number
}): boolean {
  return params.now.getTime() - params.fetchedAt.getTime() > params.staleAfterDays * 24 * 60 * 60 * 1000
}
