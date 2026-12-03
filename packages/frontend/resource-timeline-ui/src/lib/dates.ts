/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Conta de datas sem fuso: tudo em dias desde 1970-01-01 UTC, sem horário de verão no caminho.
 */

import type { TimelineRange, TimelineView } from '../types/timeline.types'
import { getDateTimeFormat } from './dateTimeFormat'

const MS_PER_DAY = 86_400_000
const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const EPOCH_WEEKDAY = 4
const DAYS_IN_WEEK = 7

export function toDayNumber(isoDate: string): number {
  const match = ISO_DATE_PATTERN.exec(isoDate)
  if (!match) throw new RangeError(`Invalid date-only value: ${isoDate}`)
  const dayNumber = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / MS_PER_DAY
  if (fromDayNumber(dayNumber) !== isoDate) throw new RangeError(`Date does not exist: ${isoDate}`)
  return dayNumber
}

export function isValidIsoDate(value: string): boolean {
  try {
    toDayNumber(value)
    return true
  } catch {
    return false
  }
}

export function fromDayNumber(dayNumber: number): string {
  return new Date(dayNumber * MS_PER_DAY).toISOString().slice(0, 10)
}

export function addDays(isoDate: string, amount: number): string {
  return fromDayNumber(toDayNumber(isoDate) + amount)
}

export function diffDays(fromIso: string, toIso: string): number {
  return toDayNumber(toIso) - toDayNumber(fromIso)
}

/** 0 = domingo. */
export function weekdayOf(isoDate: string): number {
  return (((toDayNumber(isoDate) + EPOCH_WEEKDAY) % DAYS_IN_WEEK) + DAYS_IN_WEEK) % DAYS_IN_WEEK
}

export function startOfWeek(isoDate: string, weekStartsOn: 0 | 1): string {
  const offset = (weekdayOf(isoDate) - weekStartsOn + DAYS_IN_WEEK) % DAYS_IN_WEEK
  return addDays(isoDate, -offset)
}

/** Primeiro dia do mês que fica `amount` meses do mês de `isoDate`. */
export function addMonths(isoDate: string, amount: number): string {
  const monthIndex = Number(isoDate.slice(0, 4)) * 12 + (Number(isoDate.slice(5, 7)) - 1) + amount
  const year = String(Math.floor(monthIndex / 12)).padStart(4, '0')
  const month = String((monthIndex % 12) + 1).padStart(2, '0')
  return `${year}-${month}-01`
}

export function getVisibleRange(view: TimelineView, anchor: string, weekStartsOn: 0 | 1): TimelineRange {
  if (view === 'month') return { start: addMonths(anchor, 0), end: addMonths(anchor, 1) }
  const start = startOfWeek(anchor, weekStartsOn)
  return { start, end: addDays(start, DAYS_IN_WEEK) }
}

export function shiftAnchor(view: TimelineView, anchor: string, direction: 1 | -1): string {
  return view === 'month' ? addMonths(anchor, direction) : addDays(anchor, direction * DAYS_IN_WEEK)
}

export function listDays(range: TimelineRange): string[] {
  const first = toDayNumber(range.start)
  const count = toDayNumber(range.end) - first
  return Array.from({ length: Math.max(0, count) }, (_, index) => fromDayNumber(first + index))
}

/** Data de hoje (`YYYY-MM-DD`) no fuso IANA dado; sem fuso, o do navegador. */
export function todayIsoDate(now: Date, timeZone?: string): string {
  const parts = getDateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: string): string => parts.find((entry) => entry.type === type)?.value ?? ''
  return `${part('year').padStart(4, '0')}-${part('month')}-${part('day')}`
}
