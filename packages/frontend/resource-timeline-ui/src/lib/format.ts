/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { toDayNumber } from './dates'
import { getDateTimeFormat } from './dateTimeFormat'

const MS_PER_DAY = 86_400_000

function formatDay(isoDate: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  const date = new Date(toDayNumber(isoDate) * MS_PER_DAY)
  return getDateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(date)
}

/** Só a primeira letra sobe ("dezembro de 2026" → "Dezembro de 2026"): `capitalize` em CSS põe "De" maiúsculo. */
export const capitalizeFirst = (text: string, locale: string): string =>
  text.charAt(0).toLocaleUpperCase(locale) + text.slice(1)

export const formatLongDate = (isoDate: string, locale: string): string =>
  formatDay(isoDate, locale, { day: 'numeric', month: 'long', year: 'numeric' })

export const formatShortDate = (isoDate: string, locale: string): string =>
  formatDay(isoDate, locale, { day: '2-digit', month: '2-digit' })

export const formatWeekday = (isoDate: string, locale: string): string =>
  capitalizeFirst(formatDay(isoDate, locale, { weekday: 'short' }), locale)

export const formatDayOfMonth = (isoDate: string, locale: string): string =>
  formatDay(isoDate, locale, { day: 'numeric' })

export const formatListDayTitle = (isoDate: string, locale: string): string =>
  capitalizeFirst(formatDay(isoDate, locale, { weekday: 'long', day: 'numeric', month: 'long' }), locale)

export const formatPeriodTitle = (
  view: 'month' | 'week',
  start: string,
  endExclusive: string,
  locale: string,
): string => {
  if (view === 'month') return capitalizeFirst(formatDay(start, locale, { month: 'long', year: 'numeric' }), locale)
  const lastDay = new Date((toDayNumber(endExclusive) - 1) * MS_PER_DAY).toISOString().slice(0, 10)
  return `${formatDay(start, locale, { day: 'numeric', month: 'short' })} – ${formatDay(lastDay, locale, { day: 'numeric', month: 'short', year: 'numeric' })}`
}
