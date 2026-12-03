/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Lê o erro que o cliente HTTP do host lançou (`{ code }` direto ou em `body.error`) e devolve texto
 * em linguagem clara. Código desconhecido vira a mensagem genérica: texto do servidor não vai à tela.
 */

import type { PaymentsMessages } from '../locales'

export function readErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined
  const candidate = error as { code?: unknown; body?: { error?: { code?: unknown } } }
  const code = candidate.body?.error?.code ?? candidate.code
  return typeof code === 'string' ? code : undefined
}

export function describeError(messages: PaymentsMessages, error: unknown): string {
  const code = readErrorCode(error)
  const key = `error_${code}` as keyof PaymentsMessages
  return (code && messages[key]) || messages.errorGeneric
}
