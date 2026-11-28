/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import en from './en.json'
import ptBR from './pt-BR.json'

export type PurchaseMessages = typeof ptBR
export type PurchaseLocale = 'pt-BR' | 'en'

const MESSAGES_BY_LOCALE: Record<PurchaseLocale, PurchaseMessages> = { 'pt-BR': ptBR, en }

export function resolvePurchaseMessages(locale: string): PurchaseMessages {
  return MESSAGES_BY_LOCALE[locale as PurchaseLocale] ?? ptBR
}

export function interpolate(message: string, values: Readonly<Record<string, string | number>>): string {
  return message.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match))
}
