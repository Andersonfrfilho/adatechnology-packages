/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityPost } from '@adatechnology/content-contracts'

import { useCommunityStoryEditor } from '../hooks/useCommunityStoryEditor'
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard'
import { getCommunityPostView } from '../lib/communityStatus'
import { useContentText } from '../providers/ContentProvider'
import { CommunityPublicNotice } from './CommunityPublicNotice'
import { CommunityTermsConfirmation } from './CommunityTermsConfirmation'
import { StoryBodyField } from './StoryBodyField'
import { StoryEditorActions } from './StoryEditorActions'
import { StoryEditorHeader } from './StoryEditorHeader'
import { StoryTextFields } from './StoryTextFields'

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
  const { post } = editor

  if (editor.isLoading) {
    return (
      <p className="adc-root adc-state" role="status">
        {messages.loading}
      </p>
    )
  }

  const view = post ? getCommunityPostView(post) : undefined
  const reviewNote = view?.reviewNote ?? (view?.revision?.state === 'rejected' ? view.revision.note : null)
  return (
    <form
      className="adc-root adc-editor adc-story-editor"
      onSubmit={(event) => {
        event.preventDefault()
        void editor.save()
      }}
    >
      <StoryEditorHeader editor={editor} onLeave={() => confirmLeave() && onClose()} />
      <CommunityPublicNotice moderation={editor.moderation} />
      {reviewNote && <p className="adc-story__note">{format('communityReviewNote', { note: reviewNote })}</p>}
      <StoryTextFields editor={editor} />
      <StoryBodyField editor={editor} />
      {editor.canSubmit && (
        <CommunityTermsConfirmation isAccepted={editor.hasAcceptedTerms} onChange={editor.setHasAcceptedTerms} />
      )}
      <StoryEditorActions editor={editor} />
    </form>
  )
}
