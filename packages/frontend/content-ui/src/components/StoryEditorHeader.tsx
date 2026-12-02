/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { ArrowLeft } from 'lucide-react'

import type { StoryEditorState } from '../hooks/useCommunityStoryEditor'
import { useContentText } from '../providers/ContentProvider'
import { CommunityStatusPill } from './CommunityStatusPill'

export type StoryEditorHeaderProps = {
  readonly editor: StoryEditorState
  /** Já passou pela confirmação de alterações não salvas. */
  readonly onLeave: () => void
}

export function StoryEditorHeader({ editor, onLeave }: StoryEditorHeaderProps) {
  const { messages } = useContentText()
  return (
    <header className="adc-toolbar">
      <button type="button" className="adc-button adc-button--ghost" onClick={onLeave}>
        <ArrowLeft aria-hidden="true" className="adc-icon" />
        {messages.storiesBack}
      </button>
      <h2 className="adc-title">{editor.post ? messages.storiesEditorEdit : messages.storiesEditorNew}</h2>
      {editor.post && <CommunityStatusPill status={editor.post.status} />}
      {editor.isDirty && <span className="adc-badge">{messages.unsavedBadge}</span>}
    </header>
  )
}
