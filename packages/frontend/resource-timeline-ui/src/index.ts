/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

export { ResourceTimeline } from './components/ResourceTimeline'
export type { ResourceTimelineProps } from './components/ResourceTimeline'
export { StatusPill } from './components/StatusPill'
export type {
  TimelineDayMarker,
  TimelineItem,
  TimelineRange,
  TimelineResource,
  TimelineStatus,
  TimelineView,
} from './types/timeline.types'
export type { TimelineLocale, TimelineMessages } from './locales'
export { clipItem, assignLanes, buildRows, buildDayList } from './lib/layout'
export type { ClippedItem, PositionedBar, TimelineRow, DayListSection } from './lib/layout'
export { addDays, diffDays, getVisibleRange, listDays, todayIsoDate } from './lib/dates'
