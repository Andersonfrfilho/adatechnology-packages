/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cliente das rotas do `@adatechnology/stock-module` (envelope `{ data }`, lista `{ data, pagination }`). A empresa é
 * a do token; o servidor MCP nunca escolhe empresa.
 */
import type {
  IngredientSupplier,
  LastPurchase,
  LossReport,
  StockBatch,
  StockLevelView,
  Supplier,
  WriteOffExpiredResult,
} from '@adatechnology/stock-contracts'

import type { ServerEnvironment } from './stock-mcp.constant'
import type { TokenProvider } from './token-provider'

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

export class StockApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
  ) {
    super(message)
    this.name = 'StockApiError'
  }
}

export type PageOf<TItem> = {
  readonly data: readonly TItem[]
  readonly pagination: {
    readonly total: number
    readonly page: number
    readonly pageSize: number
    readonly totalPages: number
  }
}

type Query = Record<string, string | number | boolean | undefined>

export type StockApiClient = ReturnType<typeof createStockApiClient>

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

export function createStockApiClient(params: {
  readonly environment: ServerEnvironment
  readonly fetchImpl?: FetchLike
  readonly tokens: TokenProvider
}) {
  const fetchImpl = params.fetchImpl ?? fetch
  const base = params.environment.STOCK_API_BASE_URL.replace(/\/+$/u, '')

  /** `unwrap`: abre `{ data }`; lista paginada fica inteira (`data` + `pagination`). */
  async function call<T>(
    method: string,
    path: string,
    options: { body?: unknown; query?: Query; unwrap?: boolean } = {},
  ): Promise<T> {
    const url = new URL(`${base}${path}`)
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined && value !== '') url.searchParams.set(key, String(value))
    }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const headers: Record<string, string> = {
        ...params.environment.STOCK_API_HEADERS,
        accept: 'application/json',
        authorization: `Bearer ${await params.tokens.token()}`,
      }
      if (options.body !== undefined) headers['content-type'] = 'application/json'
      const response = await fetchImpl(url.toString(), {
        headers,
        method,
        signal: AbortSignal.timeout(params.environment.STOCK_API_TIMEOUT_MS),
        ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
      })
      // Token vencido do lado do servidor antes do previsto: renova uma vez.
      if (response.status === 401 && attempt === 0) {
        params.tokens.invalidate()
        continue
      }
      const text = await response.text()
      const parsed: unknown = text === '' ? undefined : safeJson(text)
      if (!response.ok) {
        const error = (parsed as { error?: { code?: unknown; message?: unknown } } | undefined)?.error
        const code = typeof error?.code === 'string' ? error.code : undefined
        const message = typeof error?.message === 'string' ? error.message : `HTTP ${response.status}`
        throw new StockApiError(
          response.status,
          code,
          `${method} ${path} → ${response.status}${code ? ` ${code}` : ''}: ${message}`,
        )
      }
      if (options.unwrap === false) return parsed as T
      const data = (parsed as { data?: unknown } | undefined)?.data
      return (data === undefined ? parsed : data) as T
    }
    throw new StockApiError(401, 'UNAUTHENTICATED', `${method} ${path} → 401`)
  }

  const list = <TItem>(path: string, query: Query) => call<PageOf<TItem>>('GET', path, { query, unwrap: false })

  return {
    listLevels: (query: { page?: number; pageSize?: number; belowMinimum?: boolean }) =>
      list<StockLevelView>('/levels', query),
    listBatches: (query: { expiringWithinDays?: number; ingredientId?: string; page?: number; pageSize?: number }) =>
      list<StockBatch>('/batches', query),
    getLossReport: (query: Query) => call<LossReport>('GET', '/reports/losses', { query }),
    recordLoss: (body: Record<string, unknown>) => call<StockLevelView>('POST', '/losses', { body }),
    writeOffExpired: (body: { batchId?: string }) =>
      call<WriteOffExpiredResult>('POST', '/batches/expired/write-offs', { body }),
    listSuppliers: (query: { search?: string; isActive?: boolean; page?: number; pageSize?: number }) =>
      list<Supplier>('/suppliers', query),
    listIngredientSuppliers: (ingredientId: string) =>
      call<IngredientSupplier[]>('GET', `/ingredients/${encodeURIComponent(ingredientId)}/suppliers`),
    listLastPurchases: (query: { ingredientId?: string; supplierId?: string; page?: number; pageSize?: number }) =>
      list<LastPurchase>('/purchases/last-prices', query),
  }
}
