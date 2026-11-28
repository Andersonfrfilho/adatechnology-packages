/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Parcelas pela condição de pagamento do fornecedor (`[30, 60, 90]` dias a partir da data base). Centavos exatos:
 * a diferença do arredondamento vai na primeira parcela, como no boleto.
 */

import { parseDecimal } from '@adatechnology/recipe-contracts'

import type { Installment } from '../purchase.types'
import { centsOf, fromCentsBig, money } from './money'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

export function isCivilDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function addDays(date: string, days: number): string {
  const base = new Date(`${date}T00:00:00Z`)
  base.setUTCDate(base.getUTCDate() + days)
  return base.toISOString().slice(0, 10)
}

/** Data civil de um instante num fuso (`America/Sao_Paulo`). */
export function civilDateIn(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant)
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function buildInstallments(params: {
  readonly total: string
  readonly termDays: readonly number[]
  readonly baseDate: string
}): Installment[] {
  const terms = params.termDays.length > 0 ? [...params.termDays].sort((a, b) => a - b) : [0]
  const totalCents = centsOf(parseDecimal(params.total))
  const count = BigInt(terms.length)
  const base = totalCents / count
  const first = totalCents - base * (count - 1n)
  return terms.map((days, index) => ({
    number: index + 1,
    dueDate: addDays(params.baseDate, days),
    amount: money(fromCentsBig(index === 0 ? first : base)),
  }))
}

/** `"30/60/90"`, `"30 60 90"`, `"à vista"` → `[30, 60, 90]` / `[0]`. `null` quando ilegível. */
export function parsePaymentTerms(text: string): number[] | null {
  const clean = text.trim().toLowerCase()
  if (clean === '' || clean === 'a vista' || clean === 'à vista' || clean === '0') return [0]
  const parts = clean.split(/[\s/,;+-]+/).filter(Boolean)
  const days = parts.map((part) => Number(part))
  if (days.some((day) => !Number.isInteger(day) || day < 0 || day > 365)) return null
  return [...new Set(days)].sort((a, b) => a - b)
}

export function formatPaymentTerms(days: readonly number[]): string {
  if (days.length === 0 || (days.length === 1 && days[0] === 0)) return 'à vista'
  return days.join('/')
}
