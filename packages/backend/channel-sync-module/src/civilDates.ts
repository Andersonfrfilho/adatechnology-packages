/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Datas civis `YYYY-MM-DD` em UTC: a diária não tem fuso.
 */

import type { CivilDate } from '@adatechnology/scheduling-contracts'

const DAY_MS = 86_400_000

export function addDays(date: CivilDate, days: number): CivilDate {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10)
}

export function listDates(from: CivilDate, until: CivilDate): CivilDate[] {
  const dates: CivilDate[] = []
  for (let date = from; date < until; date = addDays(date, 1)) dates.push(date)
  return dates
}
