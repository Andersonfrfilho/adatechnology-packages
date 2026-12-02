/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Plus } from 'lucide-react'

import { useContentText } from '../providers/ContentProvider'

export type StoriesHeaderProps = {
  readonly onNew: () => void
}

export function StoriesHeader({ onNew }: StoriesHeaderProps) {
  const { messages } = useContentText()
  return (
    <header className="adc-toolbar">
      <h2 className="adc-title">{messages.storiesTitle}</h2>
      <button type="button" className="adc-button adc-button--primary" onClick={onNew}>
        <Plus aria-hidden="true" className="adc-icon" />
        {messages.storiesNew}
      </button>
    </header>
  )
}
