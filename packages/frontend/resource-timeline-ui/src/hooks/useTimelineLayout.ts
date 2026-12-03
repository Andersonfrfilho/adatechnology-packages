/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Layout memoizado: só recalcula quando período, recursos, itens ou marcadores mudam.
 */

import { useMemo } from 'react'

import { getVisibleRange, listDays } from '../lib/dates'
import {
  buildDayList,
  buildRows,
  groupMarkersByDate,
  groupRows,
  type DayListSection,
  type ResourceSection,
} from '../lib/layout'
import type {
  TimelineDayMarker,
  TimelineItem,
  TimelineRange,
  TimelineResource,
  TimelineView,
} from '../types/timeline.types'

export type TimelineLayoutParams = {
  readonly view: TimelineView
  readonly anchor: string
  readonly weekStartsOn: 0 | 1
  readonly resources: readonly TimelineResource[]
  readonly items: readonly TimelineItem[]
  readonly markers: readonly TimelineDayMarker[]
}

export type TimelineLayout = {
  readonly range: TimelineRange
  readonly days: readonly string[]
  readonly markersByDate: ReadonlyMap<string, readonly TimelineDayMarker[]>
  readonly sections: readonly ResourceSection[]
  readonly dayList: readonly DayListSection[]
}

export function useTimelineLayout(params: TimelineLayoutParams): TimelineLayout {
  const { view, anchor, weekStartsOn, resources, items, markers } = params
  const range = useMemo(() => getVisibleRange(view, anchor, weekStartsOn), [view, anchor, weekStartsOn])
  const days = useMemo(() => listDays(range), [range])
  const markersByDate = useMemo(() => groupMarkersByDate(markers), [markers])
  const sections = useMemo(() => groupRows(buildRows(resources, items, range)), [resources, items, range])
  const dayList = useMemo(() => buildDayList({ days, resources, items, markers }), [days, resources, items, markers])
  return { range, days, markersByDate, sections, dayList }
}
