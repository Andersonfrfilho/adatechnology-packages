/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
import { describe, expect, it } from 'bun:test'
import type { LossReport, StockLevelView } from '@adatechnology/stock-contracts'

import { createStockApiClient, StockApiError } from './stock-api.client'
import { parseEnvironment } from './stock-mcp.constant'
import {
  addCivilDays,
  civilDateIn,
  resolveIngredient,
  startOfCivilDay,
  summarizeLossReport,
  toApiQuantity,
} from './stock-mcp.helpers'
import { createTokenProvider } from './token-provider'

const base = { STOCK_API_BASE_URL: 'https://api.exemplo.com/v1/stock/', STOCK_API_TOKEN: 'tk' }

const level = (ingredientId: string, ingredientName: string): StockLevelView => ({
  ingredientId,
  ingredientName,
  unit: 'kg',
  quantity: '1.0000',
  minimumQuantity: null,
  isBelowMinimum: false,
  updatedAt: '2026-03-10T00:00:00.000Z',
})

describe('configuração', () => {
  it('exige token fixo ou OAuth, valida o fuso e nunca mostra o valor no erro', () => {
    expect(() => parseEnvironment({ STOCK_API_BASE_URL: 'https://x/v1' })).toThrow(/STOCK_API_TOKEN/)
    expect(() => parseEnvironment({ ...base, STOCK_TIME_ZONE: 'Marte/Base' })).toThrow(/STOCK_TIME_ZONE/)
    expect(() => parseEnvironment({ ...base, STOCK_OAUTH_PASSWORD: 'segredo-123' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('segredo-123') }),
    )
  })

  it('cabeçalhos extras, moeda e modo só leitura', () => {
    const environment = parseEnvironment({
      ...base,
      STOCK_API_HEADERS: '{"x-company-id":"c1"}',
      STOCK_MCP_READ_ONLY: '1',
    })
    expect(environment).toMatchObject({
      STOCK_API_HEADERS: { 'x-company-id': 'c1' },
      STOCK_MCP_READ_ONLY: true,
      STOCK_CURRENCY: 'BRL',
      STOCK_TIME_ZONE: 'America/Sao_Paulo',
    })
  })
})

describe('entrada do assistente', () => {
  it('quantidade em pt-BR ou com ponto; zero e texto recusados', () => {
    expect(toApiQuantity('1,5')).toBe('1.5')
    expect(toApiQuantity('1.250,75')).toBe('1250.75')
    expect(toApiQuantity('2')).toBe('2')
    expect(() => toApiQuantity('0')).toThrow()
    expect(() => toApiQuantity('dois')).toThrow()
  })

  it('insumo por id, nome sem acento ou trecho único', () => {
    const levels = [level('a', 'Açúcar'), level('f', 'Farinha de trigo'), level('l', 'Leite')]
    expect(resolveIngredient(levels, 'acucar').ingredientId).toBe('a')
    expect(resolveIngredient(levels, 'trigo').ingredientId).toBe('f')
    expect(() => resolveIngredient(levels, 'ar')).toThrow(/ambíguo/)
    expect(() => resolveIngredient(levels, 'ovo')).toThrow(/não tem estoque/)
  })

  it('dia civil e meia-noite no fuso (São Paulo é UTC-3)', () => {
    expect(civilDateIn({ instant: new Date('2026-03-10T02:00:00Z'), timeZone: 'America/Sao_Paulo' })).toBe('2026-03-09')
    expect(startOfCivilDay({ civilDate: '2026-03-10', timeZone: 'America/Sao_Paulo' })).toBe('2026-03-10T03:00:00.000Z')
    expect(startOfCivilDay({ civilDate: '2026-03-10', timeZone: 'UTC' })).toBe('2026-03-10T00:00:00.000Z')
    expect(addCivilDays('2026-02-28', 1)).toBe('2026-03-01')
  })

  it('resumo do relatório em reais, com o aviso de movimento sem custo', () => {
    const report: LossReport = {
      period: {
        from: '2026-03-01T03:00:00.000Z',
        to: '2026-03-11T03:00:00.000Z',
        timeZone: 'America/Sao_Paulo',
        bucket: 'day',
      },
      totals: {
        valueCents: 12345,
        movementCount: 3,
        unvaluedMovementCount: 1,
        byCategory: [{ category: 'expired', valueCents: 12345, movementCount: 3 }],
      },
      series: [],
      rows: [
        {
          ingredientId: 'f',
          ingredientName: 'Farinha',
          category: 'expired',
          unit: 'kg',
          quantity: '2.0000',
          valueCents: 12345,
          movementCount: 3,
          unvaluedMovementCount: 1,
        },
      ],
      pagination: { total: 1, page: 1, pageSize: 100, totalPages: 1 },
    }
    const text = summarizeLossReport({ report, currency: 'BRL' })
    expect(text).toContain('de 2026-03-01 a 2026-03-10')
    expect(text).toContain('R$')
    expect(text).toContain('123,45')
    expect(text).toContain('sem custo conhecido')
  })
})

describe('cliente HTTP', () => {
  it('lista paginada inteira, query montada, cabeçalhos e renovação num 401', async () => {
    const seen: { url: string; auth: string | undefined; company: string | undefined }[] = []
    let tokenCalls = 0
    const tokens = { invalidate: () => undefined, token: async () => `t${++tokenCalls}` }
    const fetchImpl = async (url: string, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string>
      seen.push({ auth: headers['authorization'], company: headers['x-company-id'], url })
      if (seen.length === 1) return new Response('', { status: 401 })
      return Response.json({
        data: [level('f', 'Farinha')],
        pagination: { total: 1, page: 1, pageSize: 100, totalPages: 1 },
      })
    }
    const client = createStockApiClient({
      environment: parseEnvironment({ ...base, STOCK_API_HEADERS: '{"x-company-id":"c1"}' }),
      fetchImpl,
      tokens,
    })
    const page = await client.listLevels({ belowMinimum: true, page: 1, pageSize: 100 })
    expect(page.pagination.total).toBe(1)
    expect(seen[1]).toEqual({
      auth: 'Bearer t2',
      company: 'c1',
      url: 'https://api.exemplo.com/v1/stock/levels?belowMinimum=true&page=1&pageSize=100',
    })
  })

  it('objeto único sai do envelope; erro da API vira mensagem com o código', async () => {
    const ok = createStockApiClient({
      environment: parseEnvironment(base),
      fetchImpl: async () => Response.json({ data: { writtenOff: [], alreadyWrittenOff: 1, hasMore: false } }),
      tokens: { invalidate: () => undefined, token: async () => 't' },
    })
    expect(await ok.writeOffExpired({})).toEqual({ writtenOff: [], alreadyWrittenOff: 1, hasMore: false })
    const failing = createStockApiClient({
      environment: parseEnvironment(base),
      fetchImpl: async () =>
        Response.json(
          { error: { code: 'STOCK_BATCH_NOT_EXPIRED', message: 'O lote ainda não venceu.' } },
          { status: 422 },
        ),
      tokens: { invalidate: () => undefined, token: async () => 't' },
    })
    const error = await failing.writeOffExpired({ batchId: 'b' }).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(StockApiError)
    expect((error as StockApiError).code).toBe('STOCK_BATCH_NOT_EXPIRED')
  })
})

describe('token OAuth', () => {
  it('client_credentials sem usuário e o token fica em cache', async () => {
    const bodies: string[] = []
    const provider = createTokenProvider(
      parseEnvironment({
        STOCK_API_BASE_URL: 'https://x/v1',
        STOCK_OAUTH_CLIENT_ID: 'cli',
        STOCK_OAUTH_TOKEN_URL: 'https://sso/token',
      }),
      async (_url, init) => {
        bodies.push(String(init?.body))
        return Response.json({ access_token: 'abc', expires_in: 300 })
      },
    )
    expect(await provider.token()).toBe('abc')
    expect(await provider.token()).toBe('abc')
    expect(bodies).toHaveLength(1)
    expect(bodies[0]).toContain('grant_type=client_credentials')
  })
})
