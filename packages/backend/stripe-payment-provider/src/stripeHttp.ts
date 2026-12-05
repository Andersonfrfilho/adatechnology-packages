/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Cliente HTTP mínimo da API da Stripe: corpo em `application/x-www-form-urlencoded` com chaves
 * aninhadas (`metadata[reference]`), chave secreta no `Authorization` e `Idempotency-Key` nas escritas.
 * Sem o SDK oficial: o pacote fica sem dependência e o `fetch` é injetável nos testes.
 */

import {
  PAYMENT_ERROR_CODE,
  PaymentConfigInvalidError,
  PaymentError,
  PaymentOutcomeUnknownError,
  PaymentProviderUnavailableError,
} from '@adatechnology/payment-contracts'

import { STRIPE_API_URL, STRIPE_PROVIDER_NAME, STRIPE_REQUEST_TIMEOUT_MS } from './stripeConstants'

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

export type Json = Record<string, unknown>

/** Valor aceito no corpo: aninha objetos (`a[b]=1`) e listas (`a[0]=x`). */
export type FormValue =
  string | number | boolean | null | undefined | readonly FormValue[] | { readonly [key: string]: FormValue }

/** Erro que a Stripe devolveu com resposta (4xx). O texto do provedor fica só aqui, para log. */
export class StripeApiError extends PaymentError {
  constructor(
    readonly httpStatus: number,
    readonly stripeCode: string | null,
    readonly providerMessage: string,
  ) {
    super(
      `Stripe recusou a chamada (${httpStatus}${stripeCode ? `, ${stripeCode}` : ''}): ${providerMessage}`,
      httpStatus === 401 || httpStatus === 403
        ? PAYMENT_ERROR_CODE.PROVIDER_NOT_CONFIGURED
        : PAYMENT_ERROR_CODE.CONFIG_INVALID,
      { provider: STRIPE_PROVIDER_NAME, httpStatus },
    )
  }
}

export function encodeForm(body: Readonly<Record<string, FormValue>>): string {
  const pairs: string[] = []
  const walk = (prefix: string, value: FormValue): void => {
    if (value === undefined || value === null) return
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(`${prefix}[${index}]`, item))
      return
    }
    if (typeof value === 'object') {
      for (const [key, inner] of Object.entries(value as Record<string, FormValue>)) walk(`${prefix}[${key}]`, inner)
      return
    }
    pairs.push(`${encodeURIComponent(prefix)}=${encodeURIComponent(String(value))}`)
  }
  for (const [key, value] of Object.entries(body)) walk(key, value)
  return pairs.join('&')
}

export function asObject(value: unknown): Json | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : undefined
}

export function pick(source: unknown, path: string): unknown {
  let current: unknown = source
  for (const key of path.split('.')) {
    const object = asObject(current)
    if (!object) return undefined
    current = object[key]
  }
  return current
}

export function text(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) return value.trim()
  }
  return null
}

export function createStripeHttp(params: {
  readonly secretKey: string
  readonly apiUrl?: string | undefined
  readonly apiVersion?: string | undefined
  readonly fetch?: FetchLike | undefined
}) {
  const apiUrl = (params.apiUrl ?? STRIPE_API_URL).replace(/\/$/, '')
  const doFetch: FetchLike = params.fetch ?? ((input, init) => fetch(input, init))

  /**
   * Leitura (`GET`) que falha por rede/5xx/429 é `Unavailable` (repetir é seguro). Escrita que falha
   * assim é `OutcomeUnknown`: mesmo com `Idempotency-Key`, quem chama confere o estado antes de repetir.
   */
  async function call(request: {
    readonly method: 'GET' | 'POST'
    readonly path: string
    readonly body?: Readonly<Record<string, FormValue>> | undefined
    readonly query?: Readonly<Record<string, FormValue>> | undefined
    readonly idempotencyKey?: string | undefined
  }): Promise<Json> {
    if (params.secretKey.length === 0) throw new PaymentConfigInvalidError('Stripe sem chave secreta')
    const isWrite = request.method !== 'GET'
    const headers: Record<string, string> = { Authorization: `Bearer ${params.secretKey}` }
    if (params.apiVersion) headers['Stripe-Version'] = params.apiVersion
    if (isWrite) headers['Content-Type'] = 'application/x-www-form-urlencoded'
    if (request.idempotencyKey) headers['Idempotency-Key'] = request.idempotencyKey
    const query = request.query ? encodeForm(request.query) : ''
    let response: Response
    try {
      response = await doFetch(`${apiUrl}${request.path}${query ? `?${query}` : ''}`, {
        method: request.method,
        headers,
        body: isWrite ? encodeForm(request.body ?? {}) : undefined,
        signal: AbortSignal.timeout(STRIPE_REQUEST_TIMEOUT_MS),
      })
    } catch {
      throw isWrite
        ? new PaymentOutcomeUnknownError(STRIPE_PROVIDER_NAME, 'sem resposta')
        : new PaymentProviderUnavailableError(STRIPE_PROVIDER_NAME, 'sem resposta')
    }
    const raw = await response.text()
    let parsed: unknown
    try {
      parsed = raw.length > 0 ? JSON.parse(raw) : {}
    } catch {
      parsed = undefined
    }
    if (response.status === 429 || response.status >= 500) {
      throw isWrite
        ? new PaymentOutcomeUnknownError(STRIPE_PROVIDER_NAME, `HTTP ${response.status}`)
        : new PaymentProviderUnavailableError(STRIPE_PROVIDER_NAME, `HTTP ${response.status}`)
    }
    if (!response.ok) {
      throw new StripeApiError(
        response.status,
        text(pick(parsed, 'error.code'), pick(parsed, 'error.type')),
        text(pick(parsed, 'error.message')) ?? raw.slice(0, 200),
      )
    }
    return asObject(parsed) ?? {}
  }

  return { call }
}

export type StripeHttp = ReturnType<typeof createStripeHttp>
