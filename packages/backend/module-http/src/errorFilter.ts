/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Filtro único de exceção (`code-standart.md` §7): use-case não faz try/catch, controller não
 * captura — o erro propaga até aqui, que loga e responde. É o que permite o host montar as rotas
 * sem escrever um `try/catch` por endpoint.
 */

import { isDomainErrorShape } from './types'
import type { LoggerPort, JsonResult } from './types'
import { ZodError } from 'zod'

export const VALIDATION_ERROR_CODE = 'VALIDATION_ERROR'
export const INTERNAL_ERROR_CODE = 'INTERNAL_ERROR'
export const MALFORMED_JSON_BODY_CODE = 'MALFORMED_JSON_BODY'

// Nunca `String(error)`/`.message` para um erro não traduzido: um erro de driver (ex.
// `DrizzleQueryError`) embute a SQL inteira e os parâmetros vinculados na mensagem — inclusive
// campos de texto livre do cliente (`security.md` §1). Só o nome da classe do erro é seguro de
// logar sem inspecionar o conteúdo caso a caso. Compartilhado por todo sink de erro cru do módulo.
export function errorNameOf(error: unknown): string {
  return error instanceof Error ? error.name : typeof error
}

export type ValidationIssue = {
  readonly path: string
  readonly message: string
}

function errorResult(params: {
  status: number
  code: string
  message: string
  issues?: readonly ValidationIssue[]
  details?: Readonly<Record<string, unknown>>
  headers?: Readonly<Record<string, string>>
}): JsonResult {
  return {
    kind: 'json',
    status: params.status,
    ...(params.headers ? { headers: params.headers } : {}),
    body: {
      error: {
        code: params.code,
        message: params.message,
        issues: params.issues,
        ...(params.details ? { details: params.details } : {}),
      },
    },
  }
}

/**
 * `ZodError` vira 400 com **todos** os problemas de uma vez, não só o primeiro (`apis.md`,
 * "Return all validation errors at once").
 */
export function toValidationResult(error: ZodError): JsonResult {
  const issues = error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }))
  return errorResult({ status: 400, code: VALIDATION_ERROR_CODE, message: 'Requisição inválida.', issues })
}

export function toErrorResult(params: { error: unknown; logger?: LoggerPort }): JsonResult {
  if (params.error instanceof ZodError) return toValidationResult(params.error)

  // M-3 (T9.3): `JSON.parse` do corpo lança `SyntaxError` para JSON malformado — sem esta
  // checagem ele caía no branch de erro desconhecido abaixo e virava 500, quando a causa é
  // entrada do cliente (400), não falha do servidor.
  if (params.error instanceof SyntaxError) {
    return errorResult({
      status: 400,
      code: MALFORMED_JSON_BODY_CODE,
      message: 'Corpo da requisição não é um JSON válido.',
    })
  }

  if (isDomainErrorShape(params.error)) {
    // `details` NÃO vai para a resposta: carrega userId, deviceId e afins, que são contexto de
    // servidor. O cliente recebe código estável + mensagem; o resto vive no log.
    params.logger?.warn('module.http.domain_error', { code: params.error.code, details: params.error.details })
    const { publicDetails, publicHeaders } = params.error
    return errorResult({
      status: params.error.statusCode,
      code: params.error.code,
      message: params.error.message,
      ...(publicDetails ? { details: publicDetails } : {}),
      ...(publicHeaders ? { headers: publicHeaders } : {}),
    })
  }

  // Erro desconhecido → 500 genérico, sem stack trace para o cliente (`code-standart.md` §7).
  params.logger?.error('module.http.unhandled_error', { errorName: errorNameOf(params.error) })
  return errorResult({ status: 500, code: INTERNAL_ERROR_CODE, message: 'Erro interno.' })
}
