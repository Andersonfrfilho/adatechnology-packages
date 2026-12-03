/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useEffect, useMemo, useRef, useState } from 'react'

import { useIsMobileLayout } from '../hooks/useIsMobileLayout'
import { useTimelineLayout } from '../hooks/useTimelineLayout'
import { getVisibleRange, isValidIsoDate, shiftAnchor, todayIsoDate } from '../lib/dates'
import { formatPeriodTitle } from '../lib/format'
import {
  DEFAULT_TIMELINE_LOCALE,
  resolveTimelineMessages,
  type TimelineLocale,
  type TimelineMessages,
} from '../locales'
import { TimelineContext, type TimelineContextValue } from '../providers/TimelineContext'
import type {
  TimelineDayMarker,
  TimelineItem,
  TimelineRange,
  TimelineResource,
  TimelineStatus,
  TimelineView,
} from '../types/timeline.types'
import { DayList } from './DayList'
import { TimelineGrid } from './TimelineGrid'
import { TimelineLegend } from './TimelineLegend'
import { TimelineToolbar } from './TimelineToolbar'

const systemNow = (): Date => new Date()
const NO_MARKERS: readonly TimelineDayMarker[] = []

export type ResourceTimelineProps = {
  readonly resources: readonly TimelineResource[]
  readonly items: readonly TimelineItem[]
  readonly statuses: readonly TimelineStatus[]
  readonly dayMarkers?: readonly TimelineDayMarker[]
  readonly defaultView?: TimelineView
  /** Qualquer dia do período inicial (`YYYY-MM-DD`). Padrão (e se for inválido): hoje. */
  readonly defaultAnchor?: string
  readonly weekStartsOn?: 0 | 1
  readonly locale?: TimelineLocale
  readonly messages?: Partial<TimelineMessages>
  /** Fuso IANA só para saber o "hoje"; as datas dos itens não têm fuso. */
  readonly timeZone?: string
  readonly now?: () => Date
  readonly onItemClick?: (item: TimelineItem) => void
  readonly onCellClick?: (resourceId: string, date: string) => void
  /** O host busca os itens do período aqui: uma vez ao montar (período inicial) e a cada navegação. `end` exclusivo. */
  readonly onRangeChange?: (range: TimelineRange, view: TimelineView) => void
}

export function ResourceTimeline(props: ResourceTimelineProps) {
  const { resources, items, statuses, locale = DEFAULT_TIMELINE_LOCALE, now = systemNow } = props
  const weekStartsOn = props.weekStartsOn ?? 1
  const today = todayIsoDate(now(), props.timeZone)
  const [view, setView] = useState<TimelineView>(props.defaultView ?? 'month')
  const [anchor, setAnchor] = useState<string>(() =>
    props.defaultAnchor !== undefined && isValidIsoDate(props.defaultAnchor) ? props.defaultAnchor : today,
  )
  const isMobile = useIsMobileLayout()
  const hasReportedInitialRange = useRef(false)

  const markers = props.dayMarkers ?? NO_MARKERS
  const { range, days, markersByDate, sections, dayList } = useTimelineLayout({
    view,
    anchor,
    weekStartsOn,
    resources,
    items,
    markers,
  })
  const contextValue = useMemo<TimelineContextValue>(
    () => ({
      locale,
      messages: resolveTimelineMessages(locale, props.messages),
      statuses: new Map(statuses.map((status) => [status.key, status])),
      now,
    }),
    [locale, props.messages, statuses, now],
  )

  const { onRangeChange } = props
  useEffect(() => {
    if (hasReportedInitialRange.current) return
    hasReportedInitialRange.current = true
    onRangeChange?.(range, view)
  }, [onRangeChange, range, view])

  function moveTo(nextView: TimelineView, nextAnchor: string): void {
    setView(nextView)
    setAnchor(nextAnchor)
    props.onRangeChange?.(getVisibleRange(nextView, nextAnchor, weekStartsOn), nextView)
  }

  function handleViewChange(nextView: TimelineView): void {
    if (nextView === view) return
    moveTo(nextView, anchor)
  }

  return (
    <TimelineContext.Provider value={contextValue}>
      <div className="rtl-root">
        <TimelineToolbar
          title={formatPeriodTitle(view, range.start, range.end, locale)}
          view={view}
          onPrevious={() => moveTo(view, shiftAnchor(view, anchor, -1))}
          onNext={() => moveTo(view, shiftAnchor(view, anchor, 1))}
          onToday={() => moveTo(view, today)}
          onViewChange={handleViewChange}
        />
        <TimelineLegend statuses={statuses} />
        {resources.length === 0 ? (
          <p className="rtl-empty">{contextValue.messages.noResources}</p>
        ) : (
          <div className={isMobile ? 'rtl-mobile' : 'rtl-desktop'}>
            {isMobile ? (
              <DayList sections={dayList} today={today} onItemClick={props.onItemClick} />
            ) : (
              <TimelineGrid
                view={view}
                days={days}
                sections={sections}
                markersByDate={markersByDate}
                today={today}
                onCellClick={props.onCellClick}
                onItemClick={props.onItemClick}
                onPreviousPeriod={() => moveTo(view, shiftAnchor(view, anchor, -1))}
                onNextPeriod={() => moveTo(view, shiftAnchor(view, anchor, 1))}
              />
            )}
          </div>
        )}
      </div>
    </TimelineContext.Provider>
  )
}
