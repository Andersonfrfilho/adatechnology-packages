/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  HOLIDAY_KIND,
  type BridgeSuggestion,
  type Holiday,
  type HolidayCalendar,
  type HolidayCalendarOptions,
  type LocalDate,
} from './holidays.types'
import { addDaysToLocalDate, daysBetweenLocalDates, localDateToWeekday } from './localDate'
import { listNationalHolidays } from './nationalHolidays'

const SATURDAY = 6
const SUNDAY = 0
const TUESDAY = 2
const THURSDAY = 4

export function createHolidayCalendar(options: HolidayCalendarOptions = {}): HolidayCalendar {
  const includeOptional = options.includeOptional ?? false
  const extraHolidays = options.extraHolidays ?? []
  const holidaysByYear = new Map<number, ReadonlyMap<LocalDate, Holiday>>()

  function holidayMapOf(year: number): ReadonlyMap<LocalDate, Holiday> {
    const cached = holidaysByYear.get(year)
    if (cached) return cached
    const yearPrefix = String(year).padStart(4, '0')
    const candidates = [
      ...listNationalHolidays({ year }),
      ...extraHolidays.filter((holiday) => holiday.date.startsWith(`${yearPrefix}-`)),
    ]
    const map = new Map<LocalDate, Holiday>()
    for (const holiday of candidates) {
      if (holiday.kind === HOLIDAY_KIND.OPTIONAL && !includeOptional) continue
      if (!map.has(holiday.date)) map.set(holiday.date, holiday)
    }
    holidaysByYear.set(year, map)
    return map
  }

  function holidayOn(params: { readonly date: LocalDate }): Holiday | undefined {
    localDateToWeekday(params)
    return holidayMapOf(Number(params.date.slice(0, 4))).get(params.date)
  }

  function isHoliday(params: { readonly date: LocalDate }): boolean {
    return holidayOn(params) !== undefined
  }

  function isBusinessDay(params: { readonly date: LocalDate }): boolean {
    const weekday = localDateToWeekday(params)
    if (weekday === SATURDAY || weekday === SUNDAY) return false
    return !isHoliday(params)
  }

  function holidaysBetween(params: { readonly from: LocalDate; readonly to: LocalDate }): readonly Holiday[] {
    const found: Holiday[] = []
    for (let year = Number(params.from.slice(0, 4)); year <= Number(params.to.slice(0, 4)); year += 1) {
      for (const holiday of holidayMapOf(year).values()) {
        if (holiday.date >= params.from && holiday.date <= params.to) found.push(holiday)
      }
    }
    return found.sort((left, right) => left.date.localeCompare(right.date))
  }

  function addBusinessDays(params: { readonly date: LocalDate; readonly days: number }): LocalDate {
    if (!Number.isInteger(params.days)) throw new RangeError(`days deve ser inteiro: ${params.days}`)
    const step = params.days < 0 ? -1 : 1
    let current = params.date
    let remaining = Math.abs(params.days)
    localDateToWeekday({ date: current })
    while (remaining > 0) {
      current = addDaysToLocalDate({ date: current, days: step })
      if (isBusinessDay({ date: current })) remaining -= 1
    }
    return current
  }

  /** Business days in `(from, to]`; negative when `to` is before `from`. Inverse of `addBusinessDays`. */
  function businessDaysBetween(params: { readonly from: LocalDate; readonly to: LocalDate }): number {
    const totalDays = daysBetweenLocalDates(params)
    const step = totalDays < 0 ? -1 : 1
    let count = 0
    for (let offset = 1; offset <= Math.abs(totalDays); offset += 1) {
      if (isBusinessDay({ date: addDaysToLocalDate({ date: params.from, days: step * offset }) })) count += 1
    }
    return step * count
  }

  function bridgeDays(params: { readonly year: number }): readonly BridgeSuggestion[] {
    const suggestions: BridgeSuggestion[] = []
    for (const holiday of holidayMapOf(params.year).values()) {
      const weekday = localDateToWeekday({ date: holiday.date })
      if (weekday !== TUESDAY && weekday !== THURSDAY) continue
      const bridgeDate = addDaysToLocalDate({ date: holiday.date, days: weekday === TUESDAY ? -1 : 1 })
      if (!isBusinessDay({ date: bridgeDate })) continue
      const start = weekday === TUESDAY ? addDaysToLocalDate({ date: bridgeDate, days: -2 }) : holiday.date
      const end = weekday === TUESDAY ? holiday.date : addDaysToLocalDate({ date: bridgeDate, days: 2 })
      suggestions.push({
        holiday,
        bridgeDate,
        start,
        end,
        totalDays: daysBetweenLocalDates({ from: start, to: end }) + 1,
      })
    }
    return suggestions.sort((left, right) => left.start.localeCompare(right.start))
  }

  return { isHoliday, holidayOn, holidaysBetween, isBusinessDay, addBusinessDays, businessDaysBetween, bridgeDays }
}
