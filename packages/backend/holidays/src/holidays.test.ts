/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import {
  InvalidLocalDateError,
  addDaysToLocalDate,
  createHolidayCalendar,
  easterSunday,
  localDateToWeekday,
  listNationalHolidays,
  toLocalDate,
  type Holiday,
} from './index'

const datesOf = (holidays: readonly Holiday[]): string[] => holidays.map((holiday) => holiday.date)

describe('easterSunday', () => {
  it.each([
    [2024, '2024-03-31'],
    [2025, '2025-04-20'],
    [2026, '2026-04-05'],
    [2027, '2027-03-28'],
    [2028, '2028-04-16'],
    [2029, '2029-04-01'],
    [2030, '2030-04-21'],
    [1900, '1900-04-15'],
    [2000, '2000-04-23'],
    [2038, '2038-04-25'],
    [2285, '2285-03-22'],
  ])('year %d -> %s', (year, expected) => {
    expect(easterSunday({ year })).toBe(expected)
  })
})

describe('listNationalHolidays', () => {
  it('2026: fixed, Good Friday and optional days', () => {
    const holidays = listNationalHolidays({ year: 2026 })
    expect(holidays.filter((holiday) => holiday.kind === 'national').map((holiday) => holiday.date)).toEqual([
      '2026-01-01',
      '2026-04-03',
      '2026-04-21',
      '2026-05-01',
      '2026-09-07',
      '2026-10-12',
      '2026-11-02',
      '2026-11-15',
      '2026-11-20',
      '2026-12-25',
    ])
    expect(holidays.filter((holiday) => holiday.kind === 'optional').map((holiday) => holiday.date)).toEqual([
      '2026-02-16',
      '2026-02-17',
      '2026-02-18',
      '2026-06-04',
    ])
  })

  it('2027: fixed, Good Friday and optional days', () => {
    const holidays = listNationalHolidays({ year: 2027 })
    expect(holidays.filter((holiday) => holiday.kind === 'national').map((holiday) => holiday.date)).toEqual([
      '2027-01-01',
      '2027-03-26',
      '2027-04-21',
      '2027-05-01',
      '2027-09-07',
      '2027-10-12',
      '2027-11-02',
      '2027-11-15',
      '2027-11-20',
      '2027-12-25',
    ])
    expect(holidays.filter((holiday) => holiday.kind === 'optional').map((holiday) => holiday.date)).toEqual([
      '2027-02-08',
      '2027-02-09',
      '2027-02-10',
      '2027-05-27',
    ])
  })

  it('is sorted and names are pt-BR', () => {
    const holidays = listNationalHolidays({ year: 2026 })
    expect(datesOf(holidays)).toEqual([...datesOf(holidays)].sort())
    expect(holidays.find((holiday) => holiday.date === '2026-11-20')?.name).toBe('Consciência Negra')
  })

  it('Consciência Negra is national only from 2024', () => {
    expect(datesOf(listNationalHolidays({ year: 2023 }))).not.toContain('2023-11-20')
    expect(datesOf(listNationalHolidays({ year: 2024 }))).toContain('2024-11-20')
  })
})

describe('createHolidayCalendar', () => {
  const calendar = createHolidayCalendar()

  it('ignores optional days by default and honours includeOptional', () => {
    expect(calendar.isHoliday({ date: '2026-02-16' })).toBe(false)
    expect(calendar.isBusinessDay({ date: '2026-02-16' })).toBe(true)
    const withOptional = createHolidayCalendar({ includeOptional: true })
    expect(withOptional.isHoliday({ date: '2026-02-16' })).toBe(true)
    expect(withOptional.isBusinessDay({ date: '2026-06-04' })).toBe(false)
  })

  it('injects extra holidays from the host', () => {
    const custom = createHolidayCalendar({
      extraHolidays: [{ date: '2026-07-09', name: 'Revolução Constitucionalista', kind: 'state' }],
    })
    expect(custom.holidayOn({ date: '2026-07-09' })?.kind).toBe('state')
    expect(custom.isBusinessDay({ date: '2026-07-09' })).toBe(false)
    expect(calendar.isBusinessDay({ date: '2026-07-09' })).toBe(true)
  })

  it('isBusinessDay: weekends and holidays are not', () => {
    expect(calendar.isBusinessDay({ date: '2026-04-04' })).toBe(false) // saturday
    expect(calendar.isBusinessDay({ date: '2026-04-03' })).toBe(false) // Good Friday
    expect(calendar.isBusinessDay({ date: '2026-04-06' })).toBe(true)
  })

  it('holidaysBetween spans years, inclusive and sorted', () => {
    expect(datesOf(calendar.holidaysBetween({ from: '2026-12-20', to: '2027-01-05' }))).toEqual([
      '2026-12-25',
      '2027-01-01',
    ])
    expect(calendar.holidaysBetween({ from: '2026-12-26', to: '2026-12-31' })).toEqual([])
  })

  it('addBusinessDays skips a holiday in the middle', () => {
    // Thu 02/04 + 2 business days: Fri 03/04 is Good Friday, so Mon 06/04, Tue 07/04
    expect(calendar.addBusinessDays({ date: '2026-04-02', days: 2 })).toBe('2026-04-07')
  })

  it('addBusinessDays crosses the year boundary', () => {
    // Wed 30/12/2026 + 3: Thu 31, (Fri 01/01 holiday), Mon 04, Tue 05
    expect(calendar.addBusinessDays({ date: '2026-12-30', days: 3 })).toBe('2027-01-05')
  })

  it('addBusinessDays supports negative days and zero', () => {
    // "saldo vence 7 dias úteis antes da entrada"
    expect(calendar.addBusinessDays({ date: '2026-04-21', days: -1 })).toBe('2026-04-20')
    expect(calendar.addBusinessDays({ date: '2026-04-07', days: -2 })).toBe('2026-04-02')
    expect(calendar.addBusinessDays({ date: '2027-01-05', days: -3 })).toBe('2026-12-30')
    expect(calendar.addBusinessDays({ date: '2026-04-04', days: 0 })).toBe('2026-04-04')
  })

  it('addBusinessDays from a weekend lands on the next business day for 1', () => {
    expect(calendar.addBusinessDays({ date: '2026-04-04', days: 1 })).toBe('2026-04-06')
  })

  it('addBusinessDays rejects non-integer days', () => {
    expect(() => calendar.addBusinessDays({ date: '2026-04-04', days: 1.5 })).toThrow(RangeError)
  })

  it('businessDaysBetween is the inverse of addBusinessDays', () => {
    expect(calendar.businessDaysBetween({ from: '2026-04-02', to: '2026-04-07' })).toBe(2)
    expect(calendar.businessDaysBetween({ from: '2026-04-07', to: '2026-04-02' })).toBe(-2)
    expect(calendar.businessDaysBetween({ from: '2026-12-30', to: '2027-01-05' })).toBe(3)
    expect(calendar.businessDaysBetween({ from: '2026-04-06', to: '2026-04-06' })).toBe(0)
  })

  it('rejects invalid dates', () => {
    expect(() => calendar.isHoliday({ date: '2026-02-30' })).toThrow(InvalidLocalDateError)
    expect(() => calendar.isBusinessDay({ date: '26-01-01' })).toThrow(InvalidLocalDateError)
  })

  it('bridgeDays 2026', () => {
    expect(calendar.bridgeDays({ year: 2026 })).toEqual([
      {
        holiday: { date: '2026-01-01', name: 'Confraternização Universal', kind: 'national' },
        bridgeDate: '2026-01-02',
        start: '2026-01-01',
        end: '2026-01-04',
        totalDays: 4,
      },
      {
        holiday: { date: '2026-04-21', name: 'Tiradentes', kind: 'national' },
        bridgeDate: '2026-04-20',
        start: '2026-04-18',
        end: '2026-04-21',
        totalDays: 4,
      },
    ])
  })

  it('bridgeDays 2026 with optional includes Corpus Christi (Thursday)', () => {
    const bridges = createHolidayCalendar({ includeOptional: true }).bridgeDays({ year: 2026 })
    const corpusChristi = bridges.find((bridge) => bridge.holiday.date === '2026-06-04')
    expect(corpusChristi).toMatchObject({
      bridgeDate: '2026-06-05',
      start: '2026-06-04',
      end: '2026-06-07',
      totalDays: 4,
    })
  })

  it('bridgeDays 2027 (Tuesdays) and skips a bridge that is itself a holiday', () => {
    const bridges = calendar.bridgeDays({ year: 2027 })
    expect(bridges.map((bridge) => bridge.holiday.date)).toEqual(['2027-09-07', '2027-10-12', '2027-11-02'])
    const adjacent = createHolidayCalendar({
      extraHolidays: [{ date: '2027-09-06', name: 'Ponte municipal', kind: 'municipal' }],
    }).bridgeDays({ year: 2027 })
    expect(adjacent.map((bridge) => bridge.holiday.date)).not.toContain('2027-09-07')
  })
})

describe('local dates', () => {
  it('toLocalDate respects the timezone around midnight', () => {
    const instant = new Date('2026-03-11T02:30:00Z') // 23:30 on the 10th in São Paulo (UTC-3)
    expect(toLocalDate({ instant, timeZone: 'America/Sao_Paulo' })).toBe('2026-03-10')
    expect(toLocalDate({ instant, timeZone: 'UTC' })).toBe('2026-03-11')
    expect(toLocalDate({ instant: new Date('2026-03-11T03:00:00Z'), timeZone: 'America/Sao_Paulo' })).toBe('2026-03-11')
    expect(toLocalDate({ instant: new Date('2026-12-31T23:59:59-03:00'), timeZone: 'America/Sao_Paulo' })).toBe(
      '2026-12-31',
    )
  })

  it('localDateToWeekday and addDaysToLocalDate', () => {
    expect(localDateToWeekday({ date: '2026-04-21' })).toBe(2)
    expect(localDateToWeekday({ date: '2026-04-19' })).toBe(0)
    expect(addDaysToLocalDate({ date: '2026-12-31', days: 1 })).toBe('2027-01-01')
    expect(addDaysToLocalDate({ date: '2028-03-01', days: -1 })).toBe('2028-02-29')
  })
})
