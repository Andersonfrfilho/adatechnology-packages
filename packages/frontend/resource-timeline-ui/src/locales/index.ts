/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Nenhum texto visível vive em componente. O host sobrescreve chaves pontuais pela prop `messages`.
 */

import en from './en.json'
import ptBR from './pt-BR.json'

export type TimelineMessages = typeof ptBR
export type TimelineLocale = 'pt-BR' | 'en'

export const DEFAULT_TIMELINE_LOCALE: TimelineLocale = 'pt-BR'

const MESSAGES_BY_LOCALE: Record<TimelineLocale, TimelineMessages> = { 'pt-BR': ptBR, en }

export function resolveTimelineMessages(
  locale: TimelineLocale,
  overrides?: Partial<TimelineMessages>,
): TimelineMessages {
  return { ...(MESSAGES_BY_LOCALE[locale] ?? MESSAGES_BY_LOCALE[DEFAULT_TIMELINE_LOCALE]), ...overrides }
}

/** `{name}` → valor. Chave sem valor fica como está, para o defeito aparecer em vez de sumir. */
export function interpolate(message: string, values: Readonly<Record<string, string | number>>): string {
  return message.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match))
}
