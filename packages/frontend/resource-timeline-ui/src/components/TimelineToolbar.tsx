/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { ChevronLeft, ChevronRight } from 'lucide-react'

import { useTimelineText } from '../providers/TimelineContext'
import type { TimelineView } from '../types/timeline.types'

export type TimelineToolbarProps = {
  readonly title: string
  readonly view: TimelineView
  readonly onPrevious: () => void
  readonly onNext: () => void
  readonly onToday: () => void
  readonly onViewChange: (view: TimelineView) => void
}

const VIEWS: readonly TimelineView[] = ['month', 'week']

export function TimelineToolbar({ title, view, onPrevious, onNext, onToday, onViewChange }: TimelineToolbarProps) {
  const text = useTimelineText()
  return (
    <div className="rtl-toolbar" role="group" aria-label={text('navigationLabel')}>
      <div className="rtl-toolbar-nav">
        <button
          type="button"
          className="rtl-button rtl-button--icon"
          aria-label={text('previous')}
          onClick={onPrevious}
        >
          <ChevronLeft className="rtl-icon" aria-hidden="true" />
        </button>
        <button type="button" className="rtl-button rtl-button--icon" aria-label={text('next')} onClick={onNext}>
          <ChevronRight className="rtl-icon" aria-hidden="true" />
        </button>
        <button type="button" className="rtl-button" onClick={onToday}>
          {text('today')}
        </button>
      </div>
      <h2 className="rtl-title" aria-live="polite">
        {title}
      </h2>
      <div className="rtl-segmented" role="group" aria-label={text('viewSwitchLabel')}>
        {VIEWS.map((option) => (
          <button
            key={option}
            type="button"
            className="rtl-segment"
            aria-pressed={option === view}
            onClick={() => onViewChange(option)}
          >
            {text(option === 'month' ? 'viewMonth' : 'viewWeek')}
          </button>
        ))}
      </div>
    </div>
  )
}
