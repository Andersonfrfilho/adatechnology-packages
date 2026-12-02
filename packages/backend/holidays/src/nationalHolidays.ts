/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { HOLIDAY_KIND, type Holiday } from './holidays.types'
import { addDaysToLocalDate, easterSunday } from './localDate'

const FIXED_NATIONAL_HOLIDAYS: readonly (readonly [string, string])[] = [
  ['01-01', 'Confraternização Universal'],
  ['04-21', 'Tiradentes'],
  ['05-01', 'Dia do Trabalho'],
  ['09-07', 'Independência do Brasil'],
  ['10-12', 'Nossa Senhora Aparecida'],
  ['11-02', 'Finados'],
  ['11-15', 'Proclamação da República'],
  ['11-20', 'Consciência Negra'],
  ['12-25', 'Natal'],
]

const NATIONAL_FROM_YEAR_CONSCIENCIA_NEGRA = 2024

const MOVABLE_HOLIDAYS: readonly (readonly [number, string, Holiday['kind']])[] = [
  [-48, 'Carnaval (segunda-feira)', HOLIDAY_KIND.OPTIONAL],
  [-47, 'Carnaval (terça-feira)', HOLIDAY_KIND.OPTIONAL],
  [-46, 'Quarta-feira de Cinzas (até 14h)', HOLIDAY_KIND.OPTIONAL],
  [-2, 'Sexta-feira Santa', HOLIDAY_KIND.NATIONAL],
  [60, 'Corpus Christi', HOLIDAY_KIND.OPTIONAL],
]

/** National holidays of `year` plus the optional (ponto facultativo) ones, sorted by date. */
export function listNationalHolidays(params: { readonly year: number }): readonly Holiday[] {
  const { year } = params
  const yearPrefix = String(year).padStart(4, '0')
  const fixed = FIXED_NATIONAL_HOLIDAYS.filter(
    ([monthDay]) => monthDay !== '11-20' || year >= NATIONAL_FROM_YEAR_CONSCIENCIA_NEGRA,
  ).map(([monthDay, name]): Holiday => ({ date: `${yearPrefix}-${monthDay}`, name, kind: HOLIDAY_KIND.NATIONAL }))
  const easter = easterSunday({ year })
  const movable = MOVABLE_HOLIDAYS.map(([offset, name, kind]): Holiday => ({
    date: addDaysToLocalDate({ date: easter, days: offset }),
    name,
    kind,
  }))
  return [...fixed, ...movable].sort((left, right) => left.date.localeCompare(right.date))
}
