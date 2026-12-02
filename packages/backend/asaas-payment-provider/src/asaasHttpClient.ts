/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Chamada HTTP ao Asaas: cabeçalhos, classificação de erro e validação da resposta. A chave só existe
 * dentro deste módulo.
 */

import type { z } from 'zod'

import { ASAAS_API_KEY_HEADER, ASAAS_REQUEST_TIMEOUT_MS } from './asaasConstants'
import type { ResolvedAsaasConfig } from './asaasConfig'
import {
  AsaasOutcomeUnknownError,
  AsaasPermanentError,
  AsaasTemporaryError,
  isTemporaryStatus,
  redactProviderText,
} from './asaasErrors'
import { errorBodySchema } from './asaasSchemas'

export type AsaasRequest = {
  readonly method: 'GET' | 'POST' | 'DELETE'
  readonly path: string
  readonly query?: Readonly<Record<string, string>> | undefined
  readonly body?: unknown
  /** Escrita que não dá para repetir às cegas: falha de rede/5xx vira `OutcomeUnknown`, não `Temporary`. */
  readonly isWrite?: boolean | undefined
  readonly timeoutMs?: number | undefined
}

export type AsaasHttpClient = {
  request<TSchema extends z.ZodTypeAny>(request: AsaasRequest, schema: TSchema): Promise<z.infer<TSchema>>
}

function describeError(raw: string): { codes: string[]; summary: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { codes: [], summary: 'resposta sem JSON' }
  }
  const body = errorBodySchema.safeParse(parsed)
  if (!body.success) return { codes: [], summary: 'resposta de erro inesperada' }
  const codes = body.data.errors.map((error) => error.code ?? 'unknown')
  const summary = body.data.errors.map((error) =>
    redactProviderText(error.description ?? error.code ?? 'sem descrição'),
  )
  return { codes, summary: summary.join(' | ') || 'sem detalhe' }
}

function unreliable(
  request: AsaasRequest,
  httpStatus: number,
  summary: string,
): AsaasTemporaryError | AsaasOutcomeUnknownError {
  return request.isWrite
    ? new AsaasOutcomeUnknownError(httpStatus, [], summary)
    : new AsaasTemporaryError(httpStatus, [], summary)
}

export function createAsaasHttpClient(config: ResolvedAsaasConfig): AsaasHttpClient {
  async function send(request: AsaasRequest): Promise<Response> {
    const url = new URL(`${config.apiUrl}${request.path}`)
    for (const [key, value] of Object.entries(request.query ?? {})) url.searchParams.set(key, value)
    try {
      return await config.fetch(url.toString(), {
        method: request.method,
        headers: {
          [ASAAS_API_KEY_HEADER]: config.apiKey,
          'User-Agent': config.userAgent,
          'Content-Type': 'application/json',
        },
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
        signal: AbortSignal.timeout(request.timeoutMs ?? ASAAS_REQUEST_TIMEOUT_MS),
      })
    } catch {
      // A mensagem do erro de rede pode trazer a URL com filtros (CPF): não propaga.
      throw unreliable(request, 0, 'falha de rede ou tempo esgotado')
    }
  }

  return {
    async request(request, schema) {
      const response = await send(request)
      const raw = await response.text()
      if (!response.ok) {
        const { codes, summary } = describeError(raw)
        if (isTemporaryStatus(response.status)) {
          if (request.isWrite) throw new AsaasOutcomeUnknownError(response.status, codes, summary)
          throw new AsaasTemporaryError(response.status, codes, summary)
        }
        throw new AsaasPermanentError(response.status, codes, summary)
      }
      let parsed: unknown
      try {
        parsed = raw.length > 0 ? JSON.parse(raw) : {}
      } catch {
        throw unreliable(request, response.status, 'resposta sem JSON')
      }
      const result = schema.safeParse(parsed)
      if (!result.success) throw unreliable(request, response.status, 'resposta fora do formato esperado')
      return result.data
    },
  }
}
