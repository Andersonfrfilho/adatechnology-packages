/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

const DAY_MS = 86_400_000

export function toUtcDay(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/** First day of a window of `days` days ending today (inclusive). */
export function windowStartDay(params: { readonly now: Date; readonly days: number }): string {
  return toUtcDay(new Date(params.now.getTime() - (params.days - 1) * DAY_MS))
}
