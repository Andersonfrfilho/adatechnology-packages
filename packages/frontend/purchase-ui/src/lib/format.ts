/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { formatMoney } from '@adatechnology/recipes-ui'

/** `yyyy-mm-dd` → data curta do idioma, sem o fuso do navegador mexer no dia. */
export function formatCivilDate(value: string | null, locale: string): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC' }).format(new Date(`${value.slice(0, 10)}T12:00:00Z`))
}

export function money(value: string, text: { readonly locale: string; readonly currency: string }): string {
  return formatMoney({ value, locale: text.locale, currency: text.currency })
}

/** Primeiro dia do mês e hoje, em `yyyy-mm-dd`, no relógio do navegador. */
export function monthToDate(now: Date = new Date()): { readonly from: string; readonly to: string } {
  const pad = (value: number) => String(value).padStart(2, '0')
  const year = now.getFullYear()
  const month = pad(now.getMonth() + 1)
  return { from: `${year}-${month}-01`, to: `${year}-${month}-${pad(now.getDate())}` }
}
