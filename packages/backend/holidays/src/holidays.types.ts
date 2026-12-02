/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

/** Local calendar date, `YYYY-MM-DD`. A string on purpose: it carries no instant, so no timezone can shift it. */
export type LocalDate = string

export const HOLIDAY_KIND = {
  NATIONAL: 'national',
  OPTIONAL: 'optional',
  STATE: 'state',
  MUNICIPAL: 'municipal',
  CUSTOM: 'custom',
} as const
export type HolidayKind = (typeof HOLIDAY_KIND)[keyof typeof HOLIDAY_KIND]

export type Holiday = {
  readonly date: LocalDate
  readonly name: string
  readonly kind: HolidayKind
}

/** 0 = Sunday ... 6 = Saturday (same as `Date#getUTCDay`). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type BridgeSuggestion = {
  readonly holiday: Holiday
  /** The business day to take off to join the holiday to the weekend. */
  readonly bridgeDate: LocalDate
  /** First day (Saturday or the holiday itself) of the resulting long weekend. */
  readonly start: LocalDate
  /** Last day (Sunday or the holiday itself) of the resulting long weekend. */
  readonly end: LocalDate
  readonly totalDays: number
}

export type HolidayCalendarOptions = {
  /** State, municipal or custom holidays injected by the host. */
  readonly extraHolidays?: readonly Holiday[]
  /** Treat `kind: 'optional'` entries (Carnaval, Corpus Christi) as holidays. Default `false`. */
  readonly includeOptional?: boolean
}

export type HolidayCalendar = {
  isHoliday(params: { readonly date: LocalDate }): boolean
  holidayOn(params: { readonly date: LocalDate }): Holiday | undefined
  holidaysBetween(params: { readonly from: LocalDate; readonly to: LocalDate }): readonly Holiday[]
  isBusinessDay(params: { readonly date: LocalDate }): boolean
  addBusinessDays(params: { readonly date: LocalDate; readonly days: number }): LocalDate
  businessDaysBetween(params: { readonly from: LocalDate; readonly to: LocalDate }): number
  bridgeDays(params: { readonly year: number }): readonly BridgeSuggestion[]
}
