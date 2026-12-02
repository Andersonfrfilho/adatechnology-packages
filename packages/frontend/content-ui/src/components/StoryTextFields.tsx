/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useId } from 'react'

import type { StoryEditorState } from '../hooks/useCommunityStoryEditor'
import { useContentText } from '../providers/ContentProvider'

export type StoryTextFieldsProps = {
  readonly editor: StoryEditorState
}

/** Título e nome exibido (com a dica de não usar e-mail ou telefone). */
export function StoryTextFields({ editor }: StoryTextFieldsProps) {
  const { messages } = useContentText()
  const titleId = useId()
  const nameId = useId()
  return (
    <>
      <div className="adc-field">
        <label htmlFor={titleId}>{messages.storiesFieldTitle}</label>
        <input
          id={titleId}
          type="text"
          maxLength={200}
          value={editor.draft.title}
          aria-invalid={editor.errors.title || undefined}
          onChange={(event) => editor.update('title', event.target.value)}
        />
        {editor.errors.title && <small className="adc-error">{messages.storiesTitleRequired}</small>}
      </div>
      <div className="adc-field">
        <label htmlFor={nameId}>{messages.storiesFieldDisplayName}</label>
        <input
          id={nameId}
          type="text"
          maxLength={40}
          autoComplete="off"
          value={editor.draft.displayName}
          aria-describedby={`${nameId}-hint`}
          onChange={(event) => editor.update('displayName', event.target.value)}
        />
        <small id={`${nameId}-hint`} className="adc-hint">
          {messages.storiesDisplayNameHint}
        </small>
      </div>
    </>
  )
}
