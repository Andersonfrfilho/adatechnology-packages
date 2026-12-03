/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Visão do celular: um bloco por dia (dia da semana + marcadores) e cada item como um cartão.
 */

import { formatListDayTitle } from '../lib/format'
import { describeItem } from '../lib/itemText'
import type { DayListEntry, DayListSection } from '../lib/layout'
import { resolveStatus, useTimelineContext, useTimelineText } from '../providers/TimelineContext'
import type { TimelineItem } from '../types/timeline.types'
import { ItemCountdown } from './ItemCountdown'
import { StatusPill } from './StatusPill'

export type DayListProps = {
  readonly sections: readonly DayListSection[]
  readonly today: string
  readonly onItemClick?: (item: TimelineItem) => void
}

type DayCardProps = {
  readonly entry: DayListEntry
  readonly onItemClick?: ((item: TimelineItem) => void) | undefined
}

function DayCard({ entry, onItemClick }: DayCardProps) {
  const { statuses, locale } = useTimelineContext()
  const text = useTimelineText()
  const { item } = entry
  const summary = describeItem({ item, status: resolveStatus(statuses, item.status), locale, text })
  return (
    <li>
      <button type="button" className="rtl-card" aria-label={summary} onClick={() => onItemClick?.(item)}>
        <span className="rtl-card-title">{item.label}</span>
        <span className="rtl-card-meta">
          {entry.resourceLabel}
          {entry.isStart ? '' : ` · ${text('continues')}`}
        </span>
        <span className="rtl-card-pills">
          <StatusPill statusKey={item.status} />
          {item.isTentative ? <span className="rtl-pill rtl-pill--neutral">{text('tentative')}</span> : null}
          {item.countdownUntil ? <ItemCountdown until={item.countdownUntil} /> : null}
        </span>
      </button>
    </li>
  )
}

export function DayList({ sections, today, onItemClick }: DayListProps) {
  const { locale } = useTimelineContext()
  const text = useTimelineText()
  return (
    <div className="rtl-list" aria-label={text('listLabel')} role="group">
      {sections.map((section) => (
        <section key={section.date} className="rtl-day" data-today={section.date === today || undefined}>
          <h3 className="rtl-day-title">
            {formatListDayTitle(section.date, locale)}
            {section.markers.map((marker) => (
              <span key={`${marker.kind}-${marker.label}`} className={`rtl-day-marker rtl-marker--${marker.kind}`}>
                {marker.label}
              </span>
            ))}
          </h3>
          {section.entries.length === 0 ? (
            <p className="rtl-day-empty">{text('emptyDay')}</p>
          ) : (
            <ul className="rtl-day-cards">
              {section.entries.map((entry) => (
                <DayCard key={entry.item.id} entry={entry} onItemClick={onItemClick} />
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  )
}
