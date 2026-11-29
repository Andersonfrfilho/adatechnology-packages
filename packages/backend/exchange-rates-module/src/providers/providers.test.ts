import { describe, expect, it } from 'bun:test'

import { buildBcbPtaxUrl, createBcbPtaxProvider, parseBcbPtaxResponse } from './bcbPtax.provider'
import { createFallbackRateProvider, createFakeRateProvider } from './composite.providers'
import { createFrankfurterProvider, parseFrankfurterResponse } from './frankfurter.provider'

const NOW = new Date('2026-11-29T12:00:00Z')
const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

// Shape of the real `CotacaoMoedaPeriodo` answer (several bulletins a day, newest first once ordered).
const BCB_FIXTURE = {
  '@odata.context':
    'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/$metadata#_CotacaoMoedaPeriodo(cotacaoVenda,dataHoraCotacao)',
  value: [
    { cotacaoVenda: 5.3101, dataHoraCotacao: '2026-11-27 10:07:11.321' },
    { cotacaoVenda: 5.3215, dataHoraCotacao: '2026-11-27 13:03:05.112' },
    { cotacaoVenda: 5.2999, dataHoraCotacao: '2026-11-26 13:03:05.112' },
  ],
}

describe('BCB PTAX', () => {
  it('builds the OData URL with MM-DD-YYYY dates', () => {
    const url = buildBcbPtaxUrl({
      baseUrl: 'https://x/odata',
      currency: 'USD',
      from: new Date('2026-11-22T00:00:00Z'),
      to: NOW,
    })
    expect(url).toContain("@moeda='USD'")
    expect(url).toContain("@dataInicial='11-22-2026'")
    expect(url).toContain("@dataFinalCotacao='11-29-2026'")
  })

  it('takes the newest bulletin of the window', () => {
    expect(parseBcbPtaxResponse(BCB_FIXTURE)).toEqual({ rate: 5.3215, date: '2026-11-27', source: 'bcb-ptax' })
  })

  it('has no rate for an empty window (weekend beyond the lookback)', () => {
    expect(parseBcbPtaxResponse({ value: [] })).toBeUndefined()
  })

  it('refuses a response of another shape', () => {
    expect(() => parseBcbPtaxResponse({ value: [{ cotacaoVenda: 'x' }] })).toThrow()
    expect(() =>
      parseBcbPtaxResponse({ value: [{ cotacaoVenda: -1, dataHoraCotacao: '2026-11-27 10:00:00' }] }),
    ).toThrow()
  })

  it('only quotes BRL as base and never calls the network otherwise', async () => {
    let calls = 0
    const provider = createBcbPtaxProvider({
      fetch: (async () => {
        calls += 1
        return json(BCB_FIXTURE)
      }) as unknown as typeof fetch,
    })
    expect(await provider.fetchRate({ base: 'USD', currency: 'EUR', now: NOW })).toBeUndefined()
    expect(calls).toBe(0)
    expect((await provider.fetchRate({ base: 'BRL', currency: 'USD', now: NOW }))?.rate).toBe(5.3215)
    expect(calls).toBe(1)
  })

  it('throws on a failed HTTP status so the fallback can take over', async () => {
    const provider = createBcbPtaxProvider({ fetch: (async () => json({}, 500)) as unknown as typeof fetch })
    await expect(provider.fetchRate({ base: 'BRL', currency: 'USD', now: NOW })).rejects.toThrow('HTTP 500')
  })
})

describe('Frankfurter', () => {
  it('reads the base units one unit of the currency buys', () => {
    expect(
      parseFrankfurterResponse({
        payload: { amount: 1, base: 'USD', date: '2026-11-27', rates: { BRL: 5.34 } },
        base: 'BRL',
      }),
    ).toEqual({ rate: 5.34, date: '2026-11-27', source: 'frankfurter' })
    expect(parseFrankfurterResponse({ payload: { date: '2026-11-27', rates: {} }, base: 'BRL' })).toBeUndefined()
    expect(() => parseFrankfurterResponse({ payload: { rates: { BRL: 5 } }, base: 'BRL' })).toThrow()
  })

  it('treats 404 as "pair not available"', async () => {
    const provider = createFrankfurterProvider({
      fetch: (async () => json({ message: 'not found' }, 404)) as unknown as typeof fetch,
    })
    expect(await provider.fetchRate({ base: 'BRL', currency: 'XXX', now: NOW })).toBeUndefined()
  })
})

describe('fallback provider', () => {
  const failing = {
    name: 'broken',
    fetchRate: async () => {
      throw new Error('down')
    },
  }
  const lacking = { name: 'lacking', fetchRate: async () => undefined }

  it('moves on when a provider throws or lacks the pair', async () => {
    const provider = createFallbackRateProvider({
      providers: [failing, lacking, createFakeRateProvider({ rates: { USD: 5.4 }, date: '2026-11-28' })],
    })
    expect(await provider.fetchRate({ base: 'BRL', currency: 'USD', now: NOW })).toEqual({
      rate: 5.4,
      date: '2026-11-28',
      source: 'fake',
    })
  })

  it('answers nothing when every provider fails', async () => {
    expect(
      await createFallbackRateProvider({ providers: [failing, lacking] }).fetchRate({
        base: 'BRL',
        currency: 'USD',
        now: NOW,
      }),
    ).toBeUndefined()
  })
})
