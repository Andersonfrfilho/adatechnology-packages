/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Chamada HTTP ao Asaas: cabeçalhos, classificação de erro e validação da resposta. A chave só existe
 * dentro deste módulo.
 */

import type { z } from 'zod'

import { ASAAS_API_KEY_HEADER } from './asaasConstants'
import type { ResolvedAsaasConfig } from './asaasConfig'
import { AsaasPermanentError, AsaasTemporaryError, isTemporaryStatus, redactProviderText } from './asaasErrors'
import { errorBodySchema } from './asaasSchemas'

export type AsaasRequest = {
  readonly method: 'GET' | 'POST' | 'DELETE'
  readonly path: string
  readonly query?: Readonly<Record<string, string>> | undefined
  readonly body?: unknown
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
      })
    } catch {
      // A mensagem do erro de rede pode trazer a URL com filtros (CPF): não propaga.
      throw new AsaasTemporaryError(0, [], 'falha de rede')
    }
  }

  return {
    async request(request, schema) {
      const response = await send(request)
      const raw = await response.text()
      if (!response.ok) {
        const { codes, summary } = describeError(raw)
        const ErrorClass = isTemporaryStatus(response.status) ? AsaasTemporaryError : AsaasPermanentError
        throw new ErrorClass(response.status, codes, summary)
      }
      let parsed: unknown
      try {
        parsed = raw.length > 0 ? JSON.parse(raw) : {}
      } catch {
        throw new AsaasTemporaryError(response.status, [], 'resposta sem JSON')
      }
      const result = schema.safeParse(parsed)
      if (!result.success) throw new AsaasTemporaryError(response.status, [], 'resposta fora do formato esperado')
      return result.data
    },
  }
}
