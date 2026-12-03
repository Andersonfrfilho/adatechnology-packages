/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { createContext, useContext } from 'react'

import { interpolate, type TimelineMessages } from '../locales'
import type { TimelineStatus } from '../types/timeline.types'

export type TimelineContextValue = {
  readonly locale: string
  readonly messages: TimelineMessages
  readonly statuses: ReadonlyMap<string, TimelineStatus>
  readonly now: () => Date
}

export const TimelineContext = createContext<TimelineContextValue | null>(null)

export function useTimelineContext(): TimelineContextValue {
  const value = useContext(TimelineContext)
  if (!value) throw new Error('Timeline components must render inside ResourceTimeline')
  return value
}

export type TimelineText = (key: keyof TimelineMessages, values?: Readonly<Record<string, string | number>>) => string

export function useTimelineText(): TimelineText {
  const { messages } = useTimelineContext()
  return (key, values) => (values ? interpolate(messages[key], values) : messages[key])
}

export function resolveStatus(statuses: ReadonlyMap<string, TimelineStatus>, key: string): TimelineStatus {
  return statuses.get(key) ?? { key, label: key }
}

export function statusClassName(status: TimelineStatus): string {
  return status.className ?? `rtl-status--${status.key}`
}
