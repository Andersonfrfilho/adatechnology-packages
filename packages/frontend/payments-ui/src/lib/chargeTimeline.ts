/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { CHARGE_STATUS, type ChargeDetailData, type ChargeTimelineEntry } from '../types/payments.types'

/**
 * O histórico que o host mandou, ou o que dá para saber só com a cobrança: criada pendente e, se o
 * estado mudou, a última mudança. Estados que o módulo não guardou não são inventados.
 */
export function buildTimeline(charge: ChargeDetailData): readonly ChargeTimelineEntry[] {
  if (charge.timeline?.length) {
    return [...charge.timeline].sort((left, right) => left.at.localeCompare(right.at))
  }
  const created: ChargeTimelineEntry = { status: CHARGE_STATUS.PENDING, at: charge.createdAt }
  if (charge.status === CHARGE_STATUS.PENDING) return [created]
  return [created, { status: charge.status, at: charge.updatedAt, reason: charge.statusReason }]
}
