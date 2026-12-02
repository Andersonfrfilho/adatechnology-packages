/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Save, Send } from 'lucide-react'

import type { StoryEditorState } from '../hooks/useCommunityStoryEditor'
import { useContentText } from '../providers/ContentProvider'

export type StoryEditorActionsProps = {
  readonly editor: StoryEditorState
}

const FEEDBACK_KEYS = {
  saved: 'storiesSaved',
  submitted: 'storiesSubmitted',
  publishedNow: 'storiesPublishedNow',
} as const

/** Salvar rascunho, Enviar (só com o aceite dos termos) e o retorno visível da ação. */
export function StoryEditorActions({ editor }: StoryEditorActionsProps) {
  const { messages, format } = useContentText()
  const isBusy = editor.busy !== 'idle'
  const saveLabel = editor.canSubmit ? messages.storiesSaveDraft : messages.storiesSaveChanges
  return (
    <>
      <div className="adc-story-editor__actions">
        <button type="submit" className="adc-button" disabled={isBusy}>
          <Save aria-hidden="true" className="adc-icon" />
          {editor.busy === 'saving' ? messages.saving : saveLabel}
        </button>
        {editor.canSubmit && (
          <button
            type="button"
            className="adc-button adc-button--primary"
            disabled={!editor.hasAcceptedTerms || isBusy}
            onClick={() => void editor.submit()}
          >
            <Send aria-hidden="true" className="adc-icon" />
            {editor.busy === 'submitting' ? messages.storiesSubmitting : messages.storiesSubmit}
          </button>
        )}
      </div>
      {editor.feedback && (
        <p className="adc-success" role="status">
          {messages[FEEDBACK_KEYS[editor.feedback]]}
        </p>
      )}
      {editor.error && (
        <p className="adc-error" role="alert">
          {format(editor.error.key, editor.error.values)}
        </p>
      )}
    </>
  )
}
