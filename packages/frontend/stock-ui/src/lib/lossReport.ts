/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Período do relatório de perdas a partir do que a pessoa escolheu: atalho (7, 30, 90 dias, até hoje) ou datas
 * digitadas (`dd/mm/aaaa`, o fim é o dia inteiro).
 */

import type { LossReport, LossReportRow } from '@adatechnology/stock-contracts'

import { parseDateStart } from './date'

export const PERIOD_PRESETS = ['7', '30', '90', 'custom'] as const
export type PeriodPreset = (typeof PERIOD_PRESETS)[number]

const DAY_MS = 86_400_000

export type ReportPeriod = { readonly from: string; readonly to: string }

/** `undefined`: data digitada inválida ou fim antes do início. */
export function resolvePeriod(params: {
  readonly preset: PeriodPreset
  readonly fromText: string
  readonly toText: string
  readonly now: Date
}): ReportPeriod | undefined {
  if (params.preset !== 'custom') {
    const tomorrow = new Date(params.now)
    tomorrow.setHours(0, 0, 0, 0)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const from = new Date(tomorrow.getTime() - Number(params.preset) * DAY_MS)
    return { from: from.toISOString(), to: tomorrow.toISOString() }
  }
  const from = parseDateStart(params.fromText)
  const toStart = parseDateStart(params.toText)
  if (!from || !toStart) return undefined
  const to = new Date(toStart)
  to.setDate(to.getDate() + 1)
  return from < to ? { from: from.toISOString(), to: to.toISOString() } : undefined
}

export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}

/** Altura relativa de cada barra (0–100); sobra de inventário (negativo) não desenha barra. */
export function barHeights(series: LossReport['series']): number[] {
  const maximum = Math.max(0, ...series.map((point) => point.valueCents))
  return series.map((point) => (maximum === 0 ? 0 : Math.round((Math.max(0, point.valueCents) / maximum) * 100)))
}

export function lossRowsTable(params: {
  readonly rows: readonly LossReportRow[]
  readonly header: readonly string[]
  readonly categoryLabel: (row: LossReportRow) => string
}): { header: readonly string[]; rows: (string | number | null)[][] } {
  return {
    header: params.header,
    rows: params.rows.map((row) => [
      row.ingredientName ?? row.ingredientId,
      params.categoryLabel(row),
      Number(row.quantity),
      row.unit,
      row.valueCents / 100,
      row.movementCount,
    ]),
  }
}
