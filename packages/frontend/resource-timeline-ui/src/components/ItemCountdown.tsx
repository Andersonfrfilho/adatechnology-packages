/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useCountdown } from '../hooks/useCountdown'
import { formatRemaining } from '../lib/countdown'
import { useTimelineContext, useTimelineText } from '../providers/TimelineContext'

export type ItemCountdownProps = {
  readonly until: string
}

export function ItemCountdown({ until }: ItemCountdownProps) {
  const { now } = useTimelineContext()
  const text = useTimelineText()
  const remaining = useCountdown(until, now)
  if (!remaining) return null
  const label = remaining.isExpired
    ? text('expired')
    : text('expiresIn', { time: formatRemaining(remaining, text('daysSuffix')) })
  return <span className="rtl-countdown">{label}</span>
}
