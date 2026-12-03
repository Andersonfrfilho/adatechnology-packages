/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Grade recursos x dias. Rola na horizontal só aqui dentro; cabeçalho e coluna de recursos ficam fixos.
 * As células de criação formam um único ponto de tabulação (setas, Home, End, PageUp e PageDown movem o foco).
 */

import type { CSSProperties } from 'react'

import { useCellNavigation } from '../hooks/useCellNavigation'

import type { ResourceSection } from '../lib/layout'
import { useTimelineText } from '../providers/TimelineContext'
import type { TimelineDayMarker, TimelineItem, TimelineView } from '../types/timeline.types'
import { GridHeader } from './GridHeader'
import { GridRow } from './GridRow'

export type TimelineGridProps = {
  readonly view: TimelineView
  readonly days: readonly string[]
  readonly sections: readonly ResourceSection[]
  readonly markersByDate: ReadonlyMap<string, readonly TimelineDayMarker[]>
  readonly today: string
  readonly onCellClick?: ((resourceId: string, date: string) => void) | undefined
  readonly onItemClick?: ((item: TimelineItem) => void) | undefined
  readonly onPreviousPeriod: () => void
  readonly onNextPeriod: () => void
}

export function TimelineGrid({
  view,
  days,
  sections,
  markersByDate,
  today,
  onCellClick,
  onItemClick,
  onPreviousPeriod,
  onNextPeriod,
}: TimelineGridProps) {
  const text = useTimelineText()
  const rowCount = sections.reduce((total, section) => total + section.rows.length, 0)
  const { activeCell, handleFocus, handleKeyDown } = useCellNavigation(rowCount, days.length, {
    onPreviousPeriod,
    onNextPeriod,
  })
  let rowIndex = 0

  return (
    <div className="rtl-scroll" onKeyDown={handleKeyDown} onFocus={handleFocus}>
      <div
        className={`rtl-grid rtl-grid--${view}`}
        role="group"
        aria-label={text('gridLabel')}
        style={{ '--rtl-columns': days.length } as CSSProperties}
      >
        <GridHeader days={days} markersByDate={markersByDate} today={today} />
        {sections.map((section) => (
          <div key={section.group === undefined ? 'ungrouped' : `group:${section.group}`} className="rtl-section">
            {section.group ? <div className="rtl-group-title">{section.group}</div> : null}
            {section.rows.map((row) => (
              <GridRow
                key={row.resource.id}
                row={row}
                rowIndex={rowIndex++}
                days={days}
                markersByDate={markersByDate}
                today={today}
                activeCell={activeCell}
                onCellClick={onCellClick}
                onItemClick={onItemClick}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
