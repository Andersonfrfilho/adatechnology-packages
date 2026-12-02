/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { CONTENT_ERROR_CODES } from '@adatechnology/content-contracts'

import type { ContentMessages } from '../locales'

/** `YYYY-MM` → "março de 2026" no idioma da tela; formato inesperado volta vazio. */
export function formatReferenceMonth(referenceMonth: string | null | undefined, locale: string): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(referenceMonth ?? '')
  if (!match) return ''
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1))
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)
}

type ErrorShape = { readonly statusCode?: unknown; readonly status?: unknown; readonly code?: unknown }

/** Mensagem da denúncia que falhou, pelo `statusCode`/`code` que o host repassa do `ContentError`. */
export function reportErrorMessageKey(error: unknown): keyof ContentMessages {
  const { statusCode, status, code } = (typeof error === 'object' && error !== null ? error : {}) as ErrorShape
  if ((statusCode ?? status) === 429) return 'reportTooMany'
  if (code === CONTENT_ERROR_CODES.POST_NOT_FOUND || (statusCode ?? status) === 404) return 'reportNotFound'
  return 'reportError'
}
