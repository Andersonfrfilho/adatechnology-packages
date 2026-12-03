/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Chamada HTTP à Beds24: autenticação, leitura da cota de créditos e classificação de erro. O token
 * só existe dentro deste módulo e nunca entra em mensagem de erro.
 */

import {
  CHANNEL_SYNC_ERROR_CODES,
  ChannelSyncError,
  ChannelSyncRateLimitedError,
} from '@adatechnology/scheduling-contracts'
import type { ChannelCreditStatus } from '@adatechnology/scheduling-contracts'
import type { z } from 'zod'

import { createBeds24TokenSource } from './beds24Auth'
import type { ResolvedBeds24Config } from './beds24Config'
import {
  BEDS24_CREDIT_WINDOW_SECONDS,
  BEDS24_HEADER,
  BEDS24_REQUEST_TIMEOUT_MS,
  BEDS24_USAGE_LIMIT_TEXT,
} from './beds24Constants'
import { errorResponseSchema } from './beds24Schemas'

export type Beds24Request = {
  readonly method: 'GET' | 'POST'
  readonly path: string
  /** Valor em lista vira chave repetida (`status=a&status=b`), como a API espera. */
  readonly query?: Readonly<Record<string, string | readonly string[]>> | undefined
  readonly body?: unknown
}

export type Beds24Response<TData> = {
  readonly data: TData
  readonly credits: ChannelCreditStatus | undefined
}

export type Beds24HttpClient = {
  request<TSchema extends z.ZodTypeAny>(
    request: Beds24Request,
    schema: TSchema,
  ): Promise<Beds24Response<z.infer<TSchema>>>
}

function readFirstHeader(response: Response, names: readonly string[]): number | undefined {
  for (const name of names) {
    const raw = response.headers.get(name)
    if (raw !== null && raw.trim() !== '' && Number.isFinite(Number(raw))) return Number(raw)
  }
  return undefined
}

export function readCredits(response: Response): ChannelCreditStatus | undefined {
  const remaining = readFirstHeader(response, BEDS24_HEADER.CREDITS_REMAINING)
  const resetsInSeconds = readFirstHeader(response, BEDS24_HEADER.CREDITS_RESETS_IN)
  if (remaining === undefined || resetsInSeconds === undefined) return undefined
  return { remaining, resetsInSeconds }
}

function describeError(raw: string): string {
  try {
    const parsed = errorResponseSchema.safeParse(JSON.parse(raw))
    // A mensagem da Beds24 não repete token; ainda assim corta para não carregar corpo grande no log.
    if (parsed.success && parsed.data.error) return parsed.data.error.slice(0, 200)
  } catch {
    return 'resposta sem JSON'
  }
  return 'sem detalhe'
}

function classifyFailure(response: Response, summary: string): ChannelSyncError {
  const isUsageLimit = response.status === 429 || summary.toLowerCase().includes(BEDS24_USAGE_LIMIT_TEXT)
  if (isUsageLimit) {
    return new ChannelSyncRateLimitedError(readCredits(response)?.resetsInSeconds ?? BEDS24_CREDIT_WINDOW_SECONDS)
  }
  const isAuth = response.status === 401 || response.status === 403
  const isTemporary = response.status === 408 || response.status >= 500
  return new ChannelSyncError({
    message: `Beds24 recusou a chamada (${response.status}): ${summary}`,
    code: isAuth
      ? CHANNEL_SYNC_ERROR_CODES.UNAUTHORIZED
      : isTemporary
        ? CHANNEL_SYNC_ERROR_CODES.TEMPORARY
        : CHANNEL_SYNC_ERROR_CODES.REJECTED,
    isTemporary,
    details: { httpStatus: response.status },
  })
}

function temporary(message: string): ChannelSyncError {
  return new ChannelSyncError({ message, code: CHANNEL_SYNC_ERROR_CODES.TEMPORARY, isTemporary: true })
}

function buildUrl(config: ResolvedBeds24Config, request: Beds24Request): string {
  const url = new URL(`${config.apiUrl}${request.path}`)
  for (const [key, value] of Object.entries(request.query ?? {})) {
    for (const item of typeof value === 'string' ? [value] : value) url.searchParams.append(key, item)
  }
  return url.toString()
}

export function createBeds24HttpClient(config: ResolvedBeds24Config): Beds24HttpClient {
  const tokenSource = createBeds24TokenSource(config)

  async function send(request: Beds24Request): Promise<Response> {
    const authHeaders = await tokenSource.headers()
    try {
      return await config.fetch(buildUrl(config, request), {
        method: request.method,
        headers: { ...authHeaders, accept: 'application/json', 'content-type': 'application/json' },
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        signal: AbortSignal.timeout(BEDS24_REQUEST_TIMEOUT_MS),
      })
    } catch {
      // A escrita do calendário grava valores absolutos: repetir é seguro, então falha de rede é temporária.
      throw temporary('Beds24 fora do ar ou tempo esgotado')
    }
  }

  return {
    async request(request, schema) {
      const response = await send(request)
      const raw = await response.text()
      if (!response.ok) {
        if (response.status === 401) tokenSource.invalidate()
        throw classifyFailure(response, describeError(raw))
      }
      let parsed: unknown
      try {
        parsed = raw.length > 0 ? JSON.parse(raw) : {}
      } catch {
        throw temporary('Beds24 respondeu sem JSON')
      }
      const result = schema.safeParse(parsed)
      if (!result.success) {
        const failure = errorResponseSchema.safeParse(parsed)
        if (failure.success && failure.data.success === false) {
          throw classifyFailure(response, failure.data.error?.slice(0, 200) ?? 'sem detalhe')
        }
        throw new ChannelSyncError({
          message: 'Beds24 respondeu fora do formato esperado',
          code: CHANNEL_SYNC_ERROR_CODES.REJECTED,
          isTemporary: false,
        })
      }
      return { data: result.data, credits: readCredits(response) }
    },
  }
}
