/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Nenhum texto visível vive em componente. O host sobrescreve chaves pontuais por `messages` no
 * provider (o slot de rótulos) sem fornecer um locale inteiro.
 */

import en from './en.json'
import ptBR from './pt-BR.json'

export type PaymentsMessages = typeof ptBR
export type PaymentsLocale = 'pt-BR' | 'en'

export const DEFAULT_PAYMENTS_LOCALE: PaymentsLocale = 'pt-BR'

const MESSAGES_BY_LOCALE: Record<PaymentsLocale, PaymentsMessages> = { 'pt-BR': ptBR, en }

export function resolvePaymentsMessages(locale: PaymentsLocale): PaymentsMessages {
  return MESSAGES_BY_LOCALE[locale] ?? MESSAGES_BY_LOCALE[DEFAULT_PAYMENTS_LOCALE]
}

/** `{name}` → valor. Chave sem valor fica como está, para o defeito aparecer em vez de sumir. */
export function interpolate(message: string, values: Readonly<Record<string, string | number>>): string {
  return message.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match))
}
