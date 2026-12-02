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

type ErrorWithDetails = ErrorShape & { readonly publicDetails?: unknown; readonly details?: unknown }

export type CommunityErrorMessage = {
  readonly key: keyof ContentMessages
  readonly values: Readonly<Record<string, string | number>>
}

/** `retryAfterSeconds` → horas inteiras para cima (mínimo 1): "Tente de novo em ~3 h". */
export function retryAfterHours(seconds: number): number {
  return Math.max(1, Math.ceil(seconds / 3600))
}

function readDetails(error: object): Readonly<Record<string, unknown>> {
  const { publicDetails, details } = error as ErrorWithDetails
  for (const candidate of [publicDetails, details, error]) {
    if (typeof candidate === 'object' && candidate !== null) return candidate as Record<string, unknown>
  }
  return {}
}

const CODE_MESSAGE_KEYS: Readonly<Record<string, keyof ContentMessages>> = {
  [CONTENT_ERROR_CODES.COMMUNITY_UNAUTHENTICATED]: 'communityErrorUnauthenticated',
  [CONTENT_ERROR_CODES.COMMUNITY_AUTHOR_NOT_ELIGIBLE]: 'communityErrorNotEligible',
  [CONTENT_ERROR_CODES.COMMUNITY_TERMS_REQUIRED]: 'communityErrorTermsRequired',
  [CONTENT_ERROR_CODES.COMMUNITY_IMAGE_NOT_ALLOWED]: 'communityErrorImageNotAllowed',
  [CONTENT_ERROR_CODES.INVALID_TRANSITION]: 'communityErrorInvalidTransition',
}

/** Mensagem do erro da área do hóspede, pelo `code` (e `statusCode` quando o `code` não veio). */
export function communityErrorMessage(error: unknown): CommunityErrorMessage {
  if (typeof error !== 'object' || error === null) return { key: 'communityErrorGeneric', values: {} }
  const { statusCode, status, code } = error as ErrorShape
  const details = readDetails(error)
  const isDailyLimit = code === CONTENT_ERROR_CODES.COMMUNITY_DAILY_LIMIT || (statusCode ?? status) === 429
  if (isDailyLimit) {
    const seconds = details.retryAfterSeconds
    if (typeof seconds !== 'number') return { key: 'communityErrorDailyLimitNoTime', values: {} }
    return { key: 'communityErrorDailyLimit', values: { hours: retryAfterHours(seconds) } }
  }
  if (code === CONTENT_ERROR_CODES.COMMUNITY_TOO_MANY_IMAGES) {
    const max = details.max
    return typeof max === 'number'
      ? { key: 'communityErrorTooManyImages', values: { max } }
      : { key: 'communityErrorGeneric', values: {} }
  }
  const keyByCode = typeof code === 'string' ? CODE_MESSAGE_KEYS[code] : undefined
  if (keyByCode) return { key: keyByCode, values: {} }
  if ((statusCode ?? status) === 403) return { key: 'communityErrorNotEligible', values: {} }
  return { key: 'communityErrorGeneric', values: {} }
}
