/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { formatDayOfMonth, formatWeekday } from '../lib/format'
import type { TimelineDayMarker } from '../types/timeline.types'
import { useTimelineContext, useTimelineText } from '../providers/TimelineContext'
import { Tooltip } from './Tooltip'

export type GridHeaderProps = {
  readonly days: readonly string[]
  readonly markersByDate: ReadonlyMap<string, readonly TimelineDayMarker[]>
  readonly today: string
}

export function GridHeader({ days, markersByDate, today }: GridHeaderProps) {
  const { locale } = useTimelineContext()
  const text = useTimelineText()
  return (
    <div className="rtl-row rtl-row--header">
      <div className="rtl-resource-cell rtl-corner">{text('resourceHeader')}</div>
      {days.map((date) => {
        const markers = markersByDate.get(date) ?? []
        const firstMarker = markers[0]
        return (
          <div
            key={date}
            className={`rtl-day-head${firstMarker ? ` rtl-marker--${firstMarker.kind}` : ''}`}
            data-today={date === today || undefined}
          >
            <span className="rtl-day-weekday">{formatWeekday(date, locale)}</span>
            <span className="rtl-day-number">{formatDayOfMonth(date, locale)}</span>
            {firstMarker ? (
              <Tooltip
                text={markers.map((marker) => marker.label).join(' · ')}
                isTargetFocusable
                wrapperClassName="rtl-marker-target"
              >
                <span
                  className="rtl-marker-dot"
                  role="img"
                  aria-label={markers.map((marker) => marker.label).join(', ')}
                />
              </Tooltip>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
