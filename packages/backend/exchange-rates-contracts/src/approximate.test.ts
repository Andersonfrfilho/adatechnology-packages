import { describe, expect, it } from 'bun:test'

import { buildApproximateAmount, convertFromBase, isRateStale } from './approximate'
import { currenciesOf, currencyForLocale } from './currencyMap'
import { exchangeRatesSnapshotSchema } from './schemas'

const rate = { rate: 5.32, date: '2026-11-28', source: 'bcb-ptax' }

describe('convertFromBase', () => {
  it('rounds to whole units', () => {
    expect(convertFromBase({ amountCents: 210000, rate: 5.32 })).toBe(395)
    expect(convertFromBase({ amountCents: 100, rate: 5.32 })).toBe(0)
  })
})

describe('buildApproximateAmount', () => {
  it('formats in the visitor locale and exposes the tooltip data', () => {
    const result = buildApproximateAmount({ amountCents: 210000, base: 'BRL', currency: 'USD', locale: 'en', rate })
    expect(result?.amount).toBe(395)
    expect(result?.text).toBe('≈ $395')
    expect(result?.tooltip.oneUnit).toBe('$1')
    expect(result?.tooltip.rateInBase).toBe('R$5.32')
    expect(result?.tooltip.date).toBe('Nov 28, 2026')
    expect(result?.tooltip.source).toBe('bcb-ptax')
  })

  it('uses the locale separators', () => {
    const result = buildApproximateAmount({
      amountCents: 210000,
      base: 'BRL',
      currency: 'EUR',
      locale: 'es',
      rate: { ...rate, rate: 6.2 },
    })
    expect(result?.text).toContain('339')
    expect(result?.text).toContain('€')
  })

  it('shows nothing for a price that converts to zero', () => {
    expect(
      buildApproximateAmount({ amountCents: 100, base: 'BRL', currency: 'USD', locale: 'en', rate }),
    ).toBeUndefined()
  })
})

describe('currency map', () => {
  const map = { en: 'USD', es: 'EUR', 'zh-CN': 'CNY', 'pt-BR': 'BRL' }
  it('has no currency for the base language', () => {
    expect(currencyForLocale({ map, locale: 'pt-BR', base: 'BRL' })).toBeUndefined()
    expect(currencyForLocale({ map, locale: 'en', base: 'BRL' })).toBe('USD')
    expect(currencyForLocale({ map, locale: 'fr', base: 'BRL' })).toBeUndefined()
  })
  it('lists the currencies to keep quoted', () => {
    expect(currenciesOf({ map, base: 'BRL' })).toEqual(['USD', 'EUR', 'CNY'])
  })
})

describe('isRateStale', () => {
  const now = new Date('2026-11-29T12:00:00Z')
  it('is stale only after the limit', () => {
    expect(isRateStale({ fetchedAt: new Date('2026-11-27T00:00:00Z'), now, staleAfterDays: 3 })).toBe(false)
    expect(isRateStale({ fetchedAt: new Date('2026-11-25T00:00:00Z'), now, staleAfterDays: 3 })).toBe(true)
  })
})

describe('snapshot schema', () => {
  it('rejects a non positive rate', () => {
    expect(exchangeRatesSnapshotSchema.safeParse({ base: 'BRL', rates: { USD: { ...rate, rate: 0 } } }).success).toBe(
      false,
    )
    expect(exchangeRatesSnapshotSchema.safeParse({ base: 'BRL', rates: { USD: rate } }).success).toBe(true)
  })
})
