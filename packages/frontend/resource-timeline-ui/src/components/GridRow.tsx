/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Linha de um recurso: coluna fixa com o nome, uma célula por dia e as barras por cima, em faixas.
 */

import { formatLongDate } from '../lib/format'
import type { TimelineRow } from '../lib/layout'
import { useTimelineContext, useTimelineText } from '../providers/TimelineContext'
import type { TimelineDayMarker, TimelineItem } from '../types/timeline.types'
import { ItemBar } from './ItemBar'
import { Tooltip } from './Tooltip'

export type GridRowProps = {
  readonly row: TimelineRow
  readonly rowIndex: number
  readonly days: readonly string[]
  readonly markersByDate: ReadonlyMap<string, readonly TimelineDayMarker[]>
  readonly today: string
  readonly activeCell: string
  readonly onCellClick?: ((resourceId: string, date: string) => void) | undefined
  readonly onItemClick?: ((item: TimelineItem) => void) | undefined
}

export function GridRow({
  row,
  rowIndex,
  days,
  markersByDate,
  today,
  activeCell,
  onCellClick,
  onItemClick,
}: GridRowProps) {
  const { locale } = useTimelineContext()
  const text = useTimelineText()
  const laneSpan = `1 / span ${row.laneCount}`

  return (
    <div className="rtl-row" role="group" aria-label={row.resource.label}>
      <div className="rtl-resource-cell" style={{ gridRow: laneSpan }}>
        <Tooltip
          text={row.resource.label}
          labelText={row.resource.label}
          isOnlyWhenTruncated
          wrapperClassName="rtl-resource-label"
        >
          <span>{row.resource.label}</span>
        </Tooltip>
      </div>
      {days.map((date, columnIndex) => {
        const firstMarker = markersByDate.get(date)?.[0]
        const classes = `rtl-cell${firstMarker ? ` rtl-marker--${firstMarker.kind}` : ''}`
        const placement = { gridColumn: columnIndex + 2, gridRow: laneSpan }
        const cellKey = `${rowIndex}:${columnIndex}`
        return onCellClick ? (
          <button
            key={date}
            type="button"
            className={classes}
            style={placement}
            data-cell={cellKey}
            data-today={date === today || undefined}
            tabIndex={cellKey === activeCell ? 0 : -1}
            aria-label={text('createAt', { resource: row.resource.label, date: formatLongDate(date, locale) })}
            onClick={() => onCellClick(row.resource.id, date)}
          />
        ) : (
          <div key={date} className={classes} style={placement} data-today={date === today || undefined} />
        )
      })}
      {row.bars.map((bar) => (
        <ItemBar key={bar.item.id} bar={bar} onItemClick={onItemClick} />
      ))}
    </div>
  )
}
