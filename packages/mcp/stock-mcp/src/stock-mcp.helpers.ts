/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * O que o assistente digita vira o que a API espera: quantidade em pt-BR, insumo por nome, dia civil no fuso da
 * empresa. Puro, testável sem rede.
 */
import type { LossReport, StockLevelView } from '@adatechnology/stock-contracts'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu
const DECIMAL_PATTERN = /^\d{1,10}(\.\d{1,4})?$/u

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value)
}

/** `1,5` ou `1.5` → `1.5`; `1.250,5` → `1250.5`. Recusa zero, negativo e mais de 4 casas. */
export function toApiQuantity(value: string): string {
  const trimmed = value.trim().replace(/\s/gu, '')
  const normalized = trimmed.includes(',') ? trimmed.replace(/\./gu, '').replace(',', '.') : trimmed
  if (!DECIMAL_PATTERN.test(normalized) || Number(normalized) <= 0) throw new Error(`quantidade inválida: ${value}`)
  return normalized
}

function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()
}

/** Insumo por id, nome sem acento ou trecho único (entre os que têm saldo registrado). */
export function resolveIngredient(levels: readonly StockLevelView[], reference: string): StockLevelView {
  const byId = levels.find((level) => level.ingredientId === reference)
  if (byId) return byId
  const wanted = normalizeName(reference)
  const named = levels.filter((level) => level.ingredientName !== null)
  const exact = named.filter((level) => normalizeName(level.ingredientName as string) === wanted)
  if (exact.length === 1) return exact[0] as StockLevelView
  const partial = named.filter((level) => normalizeName(level.ingredientName as string).includes(wanted))
  if (partial.length === 1) return partial[0] as StockLevelView
  throw new Error(
    partial.length > 1
      ? `insumo "${reference}" é ambíguo: ${partial.map((level) => level.ingredientName).join(', ')}`
      : `insumo "${reference}" não tem estoque registrado (use list_stock_levels)`,
  )
}

export function formatCents(params: { readonly cents: number; readonly currency: string }): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: params.currency }).format(params.cents / 100)
}

/** Dia civil `aaaa-mm-dd` do instante no fuso. */
export function civilDateIn(params: { readonly instant: Date; readonly timeZone: string }): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: params.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(params.instant)
}

function offsetMinutes(params: { readonly instant: Date; readonly timeZone: string }): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: params.timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(params.instant)
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  const asUtc = Date.UTC(
    value('year'),
    value('month') - 1,
    value('day'),
    value('hour'),
    value('minute'),
    value('second'),
  )
  return Math.round((asUtc - params.instant.getTime()) / 60_000)
}

/** Meia-noite do dia civil no fuso, como instante ISO (o `from`/`to` que a API espera). */
export function startOfCivilDay(params: { readonly civilDate: string; readonly timeZone: string }): string {
  const guess = new Date(`${params.civilDate}T00:00:00.000Z`)
  const first = new Date(guess.getTime() - offsetMinutes({ instant: guess, timeZone: params.timeZone }) * 60_000)
  // Segunda volta corrige a borda de horário de verão.
  const second = new Date(guess.getTime() - offsetMinutes({ instant: first, timeZone: params.timeZone }) * 60_000)
  return second.toISOString()
}

export function addCivilDays(civilDate: string, days: number): string {
  const date = new Date(`${civilDate}T00:00:00.000Z`)
  return new Date(date.getTime() + days * 86_400_000).toISOString().slice(0, 10)
}

export function summarizeLossReport(params: { readonly report: LossReport; readonly currency: string }): string {
  const { report, currency } = params
  const money = (cents: number) => formatCents({ cents, currency })
  const top = report.rows.slice(0, 10)
  const timeZone = report.period.timeZone
  const first = civilDateIn({ instant: new Date(report.period.from), timeZone })
  const last = civilDateIn({ instant: new Date(new Date(report.period.to).getTime() - 1), timeZone })
  return [
    `Perdas de ${first} a ${last} (${timeZone}):`,
    `- Total: ${money(report.totals.valueCents)} em ${report.totals.movementCount} movimento(s)`,
    ...(report.totals.unvaluedMovementCount > 0
      ? [`- ${report.totals.unvaluedMovementCount} movimento(s) sem custo conhecido (entram com zero)`]
      : []),
    ...report.totals.byCategory.map(
      (total) => `  • ${total.category}: ${money(total.valueCents)} (${total.movementCount})`,
    ),
    ...(top.length > 0 ? ['Maiores:'] : []),
    ...top.map(
      (row) =>
        `  • ${row.ingredientName ?? row.ingredientId} [${row.category}]: ${row.quantity} ${row.unit} = ${money(row.valueCents)}`,
    ),
  ].join('\n')
}
