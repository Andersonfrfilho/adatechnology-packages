import { describe, expect, it } from 'bun:test'

import { createInMemoryExchangeRateStore } from './exchangeRateStore'
import { ExchangeRatesService } from './ExchangeRatesService'
import { createExchangeRatesRoutes } from './http/routes'
import { createFakeRateProvider } from './providers/composite.providers'

const DAY = 24 * 60 * 60 * 1000
const start = new Date('2026-11-29T12:00:00Z')

function build(options: { provider?: Parameters<typeof createFakeRateProvider>[0] | 'broken' } = {}) {
  let current = start
  const store = createInMemoryExchangeRateStore()
  const provider =
    options.provider === 'broken'
      ? {
          name: 'broken',
          fetchRate: async () => {
            throw new Error('down')
          },
        }
      : createFakeRateProvider(options.provider ?? { rates: { USD: 5.32, EUR: 6.2, CNY: 0.75 }, date: '2026-11-28' })
  const service = new ExchangeRatesService({
    base: 'BRL',
    currencies: ['USD', 'EUR', 'CNY'],
    provider,
    store,
    now: () => current,
  })
  return {
    service,
    store,
    advance: (ms: number) => {
      current = new Date(current.getTime() + ms)
    },
  }
}

describe('ExchangeRatesService', () => {
  it('stores what the provider quotes and serves it', async () => {
    const { service } = build()
    expect((await service.refresh()).updated).toEqual(['USD', 'EUR', 'CNY'])
    expect(await service.getSnapshot()).toEqual({
      base: 'BRL',
      rates: {
        USD: { rate: 5.32, date: '2026-11-28', source: 'fake' },
        EUR: { rate: 6.2, date: '2026-11-28', source: 'fake' },
        CNY: { rate: 0.75, date: '2026-11-28', source: 'fake' },
      },
    })
  })

  it('fetches at most once a day per currency unless forced', async () => {
    const { service, advance } = build()
    await service.refresh()
    expect((await service.refresh()).skipped).toHaveLength(3)
    advance(DAY)
    expect((await service.refresh()).updated).toHaveLength(3)
    expect((await service.refresh({ force: true })).updated).toHaveLength(3)
  })

  it('keeps serving the last known rate when a refresh fails', async () => {
    const { service, store, advance } = build()
    await service.refresh()
    const failing = new ExchangeRatesService({
      base: 'BRL',
      currencies: ['USD'],
      provider: {
        name: 'broken',
        fetchRate: async () => {
          throw new Error('down')
        },
      },
      store,
      now: () => new Date(start.getTime() + DAY),
    })
    advance(DAY)
    expect((await failing.refresh()).failed).toEqual(['USD'])
    expect((await failing.getSnapshot()).rates['USD']?.rate).toBe(5.32)
  })

  it('hides a rate after the stale limit (3 days by default)', async () => {
    const { service, advance } = build()
    await service.refresh()
    advance(3 * DAY - 1000)
    expect(Object.keys((await service.getSnapshot()).rates)).toHaveLength(3)
    advance(2000)
    expect((await service.getSnapshot()).rates).toEqual({})
  })

  it('serves nothing before the first refresh and for currencies nobody asked for', async () => {
    const { service, store } = build()
    expect((await service.getSnapshot()).rates).toEqual({})
    await store.upsert({ base: 'BRL', currency: 'JPY', rate: 0.03, date: '2026-11-28', source: 'x', fetchedAt: start })
    expect((await service.getSnapshot()).rates).toEqual({})
  })

  it('reports the currencies a provider lacks as failed', async () => {
    const { service } = build({ provider: { rates: { USD: 5.32 } } })
    const result = await service.refresh()
    expect(result.updated).toEqual(['USD'])
    expect(result.failed).toEqual(['EUR', 'CNY'])
  })
})

describe('exchange rates route', () => {
  it('is public, cached for an hour and wraps the snapshot in data', async () => {
    const { service } = build()
    await service.refresh()
    const [route] = createExchangeRatesRoutes({ service })
    expect(route?.scope).toBe('public')
    expect(route?.path).toBe('/exchange-rates')
    const result = await route!.handler({ params: {}, query: {}, body: undefined, headers: {} })
    expect(result.kind).toBe('json')
    if (result.kind !== 'json') return
    expect(result.headers?.['cache-control']).toBe('public, max-age=3600')
    expect((result.body as { data: { base: string } }).data.base).toBe('BRL')
  })
})
