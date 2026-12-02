/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { LocalDate, Weekday } from './holidays.types'

const MILLISECONDS_PER_DAY = 86_400_000
const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

export class InvalidLocalDateError extends Error {
  readonly code = 'HOLIDAYS_INVALID_LOCAL_DATE'

  constructor(value: string) {
    super(`Data local inválida: "${value}" (esperado YYYY-MM-DD existente no calendário)`)
    this.name = 'InvalidLocalDateError'
  }
}

function toUtcMilliseconds(date: LocalDate): number {
  const match = LOCAL_DATE_PATTERN.exec(date)
  if (!match) throw new InvalidLocalDateError(date)
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const milliseconds = Date.UTC(year, month - 1, day)
  const parsed = new Date(milliseconds)
  if (parsed.getUTCFullYear() !== year || parsed.getUTCMonth() !== month - 1 || parsed.getUTCDate() !== day) {
    throw new InvalidLocalDateError(date)
  }
  return milliseconds
}

function fromUtcMilliseconds(milliseconds: number): LocalDate {
  return new Date(milliseconds).toISOString().slice(0, 10)
}

export function isLocalDate(value: unknown): value is LocalDate {
  if (typeof value !== 'string') return false
  try {
    toUtcMilliseconds(value)
    return true
  } catch {
    return false
  }
}

export function addDaysToLocalDate(params: { readonly date: LocalDate; readonly days: number }): LocalDate {
  return fromUtcMilliseconds(toUtcMilliseconds(params.date) + params.days * MILLISECONDS_PER_DAY)
}

/** Calendar days from `from` to `to` (negative when `to` is earlier). */
export function daysBetweenLocalDates(params: { readonly from: LocalDate; readonly to: LocalDate }): number {
  return Math.round((toUtcMilliseconds(params.to) - toUtcMilliseconds(params.from)) / MILLISECONDS_PER_DAY)
}

export function localDateToWeekday(params: { readonly date: LocalDate }): Weekday {
  return new Date(toUtcMilliseconds(params.date)).getUTCDay() as Weekday
}

/**
 * The calendar date that `instant` falls on in `timeZone` (IANA name, e.g. `America/Sao_Paulo`).
 * 2026-03-11T02:30:00Z is still 2026-03-10 in São Paulo.
 */
export function toLocalDate(params: { readonly instant: Date; readonly timeZone: string }): LocalDate {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: params.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(params.instant)
  const pick = (type: string): string => parts.find((part) => part.type === type)?.value ?? ''
  return `${pick('year').padStart(4, '0')}-${pick('month')}-${pick('day')}`
}

/** Easter Sunday of `year` (anonymous Gregorian algorithm, Meeus/Jones/Butcher). */
export function easterSunday(params: { readonly year: number }): LocalDate {
  const { year } = params
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
