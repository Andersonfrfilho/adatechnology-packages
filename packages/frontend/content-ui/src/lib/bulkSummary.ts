/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { BulkModerationAction, BulkModerationResult } from '@adatechnology/content-contracts'

import { interpolate, type ContentMessages } from '../locales'

const SUCCESS_KEYS: Readonly<Record<BulkModerationAction, keyof ContentMessages>> = {
  approve: 'bulkApproved',
  reject: 'bulkRejected',
  unpublish: 'bulkUnpublished',
  archive: 'bulkArchived',
}

/** Mensagem "um|vários": `Intl.PluralRules` escolhe, e `{count}` entra no texto escolhido. */
export function pluralMessage(message: string, count: number, locale: string): string {
  const [one = message, other = one] = message.split('|')
  const chosen = new Intl.PluralRules(locale).select(count) === 'one' ? one : other
  return interpolate(chosen, { count })
}

type SummaryText = { readonly messages: ContentMessages; readonly locale: string }

/** "3 aprovados, 1 falhou: <motivo>" — motivos repetidos aparecem uma vez. */
export function summarizeBulkResult(
  result: BulkModerationResult,
  action: BulkModerationAction,
  { messages, locale }: SummaryText,
): string {
  const parts: string[] = []
  if (result.succeeded.length > 0) {
    parts.push(pluralMessage(messages[SUCCESS_KEYS[action]], result.succeeded.length, locale))
  }
  if (result.failed.length > 0) {
    const reasons = [...new Set(result.failed.map((entry) => entry.message))].join('; ')
    parts.push(`${pluralMessage(messages.bulkFailed, result.failed.length, locale)}: ${reasons}`)
  }
  return parts.join(', ')
}
