/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Períodos da série do relatório, puros: o mesmo corte no servidor (Postgres ou memória) e na tela.
 */

import { REPORT_BUCKET, type ReportBucket } from './losses.types'

const DAY_MS = 86_400_000

/** Dia civil do instante no fuso dado, `aaaa-mm-dd`. */
export function localDateIn(params: { readonly instant: Date; readonly timeZone: string }): string {
  // `en-CA` formata como `aaaa-mm-dd`.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: params.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(params.instant)
}

/** Início do período de um dia civil: o próprio dia, a segunda-feira da semana ou o dia 1 do mês. */
export function bucketOfLocalDate(params: { readonly localDate: string; readonly bucket: ReportBucket }): string {
  if (params.bucket === REPORT_BUCKET.DAY) return params.localDate
  if (params.bucket === REPORT_BUCKET.MONTH) return `${params.localDate.slice(0, 7)}-01`
  const date = new Date(`${params.localDate}T00:00:00.000Z`)
  const daysSinceMonday = (date.getUTCDay() + 6) % 7
  return new Date(date.getTime() - daysSinceMonday * DAY_MS).toISOString().slice(0, 10)
}

/** Todos os períodos entre dois dias civis (inclusive), para a série não pular período sem perda. */
export function listBuckets(params: {
  readonly fromLocalDate: string
  readonly toLocalDate: string
  readonly bucket: ReportBucket
}): string[] {
  const buckets: string[] = []
  const last = bucketOfLocalDate({ localDate: params.toLocalDate, bucket: params.bucket })
  let current = bucketOfLocalDate({ localDate: params.fromLocalDate, bucket: params.bucket })
  while (current <= last) {
    buckets.push(current)
    current = nextBucket({ bucket: current, kind: params.bucket })
  }
  return buckets
}

function nextBucket(params: { readonly bucket: string; readonly kind: ReportBucket }): string {
  const date = new Date(`${params.bucket}T00:00:00.000Z`)
  if (params.kind === REPORT_BUCKET.MONTH) {
    date.setUTCMonth(date.getUTCMonth() + 1)
    return date.toISOString().slice(0, 10)
  }
  const step = params.kind === REPORT_BUCKET.WEEK ? 7 : 1
  return new Date(date.getTime() + step * DAY_MS).toISOString().slice(0, 10)
}
