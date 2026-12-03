/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useTimelineText } from '../providers/TimelineContext'
import type { TimelineStatus } from '../types/timeline.types'
import { StatusPill } from './StatusPill'

export type TimelineLegendProps = {
  readonly statuses: readonly TimelineStatus[]
}

export function TimelineLegend({ statuses }: TimelineLegendProps) {
  const text = useTimelineText()
  if (statuses.length === 0) return null
  return (
    <ul className="rtl-legend" aria-label={text('legendLabel')}>
      {statuses.map((status) => (
        <li key={status.key}>
          <StatusPill statusKey={status.key} />
        </li>
      ))}
    </ul>
  )
}
