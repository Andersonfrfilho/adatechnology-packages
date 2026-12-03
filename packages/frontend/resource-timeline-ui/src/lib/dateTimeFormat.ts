/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * `Intl.DateTimeFormat` é caro de construir: uma instância por (locale, opções), reaproveitada.
 */

const cache = new Map<string, Intl.DateTimeFormat>()

export function getDateTimeFormat(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`
  const cached = cache.get(key)
  if (cached) return cached
  const created = new Intl.DateTimeFormat(locale, options)
  cache.set(key, created)
  return created
}
