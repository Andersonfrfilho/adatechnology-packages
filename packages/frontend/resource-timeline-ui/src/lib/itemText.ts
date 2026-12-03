/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { TimelineItem, TimelineStatus } from '../types/timeline.types'
import type { TimelineText } from '../providers/TimelineContext'
import { formatLongDate } from './format'

/** Nome acessível do item: rótulo, datas, situação (e "provisório"). Sem o contador, que muda a cada segundo. */
export function describeItem(params: {
  readonly item: TimelineItem
  readonly status: TimelineStatus
  readonly locale: string
  readonly text: TimelineText
}): string {
  const { item, status, locale, text } = params
  const summary = text('itemSummary', {
    label: item.label,
    start: formatLongDate(item.start, locale),
    end: formatLongDate(item.end, locale),
    status: status.label,
  })
  return item.isTentative ? `${summary}, ${text('tentative')}` : summary
}
