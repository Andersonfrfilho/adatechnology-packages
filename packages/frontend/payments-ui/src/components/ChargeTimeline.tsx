/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { buildTimeline } from '../lib/chargeTimeline'
import { formatDateTime } from '../lib/format'
import { usePaymentsText } from '../providers/PaymentsProvider'
import type { ChargeDetailData } from '../types/payments.types'
import { ChargeStatusPill } from './StatusPills'

export function ChargeTimeline({ charge }: { readonly charge: ChargeDetailData }) {
  const { messages, locale, timeZone } = usePaymentsText()
  const entries = buildTimeline(charge)
  return (
    <section className="apy-section" aria-labelledby="apy-timeline-title">
      <h3 id="apy-timeline-title" className="apy-section-title">
        {messages.sectionTimeline}
      </h3>
      <ol className="apy-timeline">
        {entries.map((entry) => (
          <li key={`${entry.status}-${entry.at}`} className="apy-timeline-item">
            <ChargeStatusPill status={entry.status} />
            <time dateTime={entry.at}>{formatDateTime(entry.at, locale, timeZone)}</time>
            {entry.reason ? <span className="apy-hint">{entry.reason}</span> : null}
          </li>
        ))}
      </ol>
    </section>
  )
}
