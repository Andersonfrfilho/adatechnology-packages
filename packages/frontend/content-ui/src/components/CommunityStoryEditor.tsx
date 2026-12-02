/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityPost } from '@adatechnology/content-contracts'
import { ArrowLeft, Save, Send } from 'lucide-react'
import { useId } from 'react'

import { useCommunityStoryEditor } from '../hooks/useCommunityStoryEditor'
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard'
import { getCommunityPostView } from '../lib/communityStatus'
import { useContentText } from '../providers/ContentProvider'
import { CommunityStatusPill } from './CommunityStatusPill'
import { CommunityTermsConfirmation } from './CommunityTermsConfirmation'
import { MarkdownEditor } from './MarkdownEditor'

export type CommunityStoryEditorProps = {
  /** Ausente: história nova. */
  readonly postId?: string
  readonly onChanged?: (post: CommunityPost) => void
  /** Só é chamado depois de confirmar alterações não salvas. */
  readonly onClose: () => void
}

export function CommunityStoryEditor({ postId, onChanged, onClose }: CommunityStoryEditorProps) {
  const { messages, format } = useContentText()
  const editor = useCommunityStoryEditor({
    ...(postId ? { postId } : {}),
    ...(onChanged ? { onChanged } : {}),
  })
  const { confirmLeave } = useUnsavedChangesGuard(editor.isDirty, messages.unsavedConfirm)
  const ids = { title: useId(), name: useId(), body: useId() }
  const { draft, errors, post, busy } = editor

  if (editor.isLoading) {
    return (
      <p className="adc-root adc-state" role="status">
        {messages.loading}
      </p>
    )
  }

  const view = post ? getCommunityPostView(post) : undefined
  const isBusy = busy !== 'idle'
  const canSend = editor.canSubmit && editor.hasAcceptedTerms && !isBusy
  const feedbackKey = {
    saved: 'storiesSaved',
    submitted: 'storiesSubmitted',
    publishedNow: 'storiesPublishedNow',
  } as const

  return (
    <form
      className="adc-root adc-editor adc-story-editor"
      onSubmit={(event) => {
        event.preventDefault()
        void editor.save()
      }}
    >
      <header className="adc-toolbar">
        <button type="button" className="adc-button adc-button--ghost" onClick={() => confirmLeave() && onClose()}>
          <ArrowLeft aria-hidden="true" className="adc-icon" />
          {messages.storiesBack}
        </button>
        <h2 className="adc-title">{post ? messages.storiesEditorEdit : messages.storiesEditorNew}</h2>
        {post && <CommunityStatusPill status={post.status} />}
        {editor.isDirty && <span className="adc-badge">{messages.unsavedBadge}</span>}
      </header>

      {view?.reviewNote && (
        <p className="adc-story__note">{format('communityReviewNote', { note: view.reviewNote })}</p>
      )}

      <div className="adc-field">
        <label htmlFor={ids.title}>{messages.storiesFieldTitle}</label>
        <input
          id={ids.title}
          type="text"
          maxLength={200}
          value={draft.title}
          aria-invalid={errors.title || undefined}
          onChange={(event) => editor.update('title', event.target.value)}
        />
        {errors.title && <small className="adc-error">{messages.storiesTitleRequired}</small>}
      </div>

      <div className="adc-field">
        <label htmlFor={ids.name}>{messages.storiesFieldDisplayName}</label>
        <input
          id={ids.name}
          type="text"
          maxLength={40}
          autoComplete="off"
          value={draft.displayName}
          aria-describedby={`${ids.name}-hint`}
          onChange={(event) => editor.update('displayName', event.target.value)}
        />
        <small id={`${ids.name}-hint`} className="adc-hint">
          {messages.storiesDisplayNameHint}
        </small>
      </div>

      <div className="adc-field">
        <span className="adc-label" id={`${ids.body}-label`}>
          {messages.storiesFieldBody}
        </span>
        <MarkdownEditor
          value={draft.body}
          onChange={(value) => editor.update('body', value)}
          labelledBy={`${ids.body}-label`}
          describedBy={`${ids.body}-hint`}
          onUploadImage={editor.uploadImage}
          {...(editor.maxImages === undefined ? {} : { maxImages: editor.maxImages })}
        />
        {editor.maxImages !== undefined && (
          <small id={`${ids.body}-hint`} className="adc-hint">
            {format('storiesPhotoLimit', { max: editor.maxImages })}
          </small>
        )}
        {errors.body && <small className="adc-error">{messages.storiesBodyRequired}</small>}
      </div>

      {editor.canSubmit && (
        <CommunityTermsConfirmation isAccepted={editor.hasAcceptedTerms} onChange={editor.setHasAcceptedTerms} />
      )}

      <div className="adc-story-editor__actions">
        <button type="submit" className="adc-button" disabled={isBusy}>
          <Save aria-hidden="true" className="adc-icon" />
          {busy === 'saving'
            ? messages.saving
            : editor.canSubmit
              ? messages.storiesSaveDraft
              : messages.storiesSaveChanges}
        </button>
        {editor.canSubmit && (
          <button
            type="button"
            className="adc-button adc-button--primary"
            disabled={!canSend}
            onClick={() => void editor.submit()}
          >
            <Send aria-hidden="true" className="adc-icon" />
            {busy === 'submitting' ? messages.storiesSubmitting : messages.storiesSubmit}
          </button>
        )}
      </div>

      {editor.feedback && (
        <p className="adc-success" role="status">
          {messages[feedbackKey[editor.feedback]]}
        </p>
      )}
      {editor.error && (
        <p className="adc-error" role="alert">
          {format(editor.error.key, editor.error.values)}
        </p>
      )}
    </form>
  )
}
