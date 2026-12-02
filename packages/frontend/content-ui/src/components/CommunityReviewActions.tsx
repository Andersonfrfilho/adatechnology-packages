/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Archive, CircleCheck, CircleX, EyeOff } from 'lucide-react'
import { useState } from 'react'

import type { ModerationActions } from '../lib/moderation'
import { useContentText } from '../providers/ContentProvider'
import { ActionDialog } from './ActionDialog'
import { ModerationNoteDialog } from './ModerationNoteDialog'

export type ReviewDecision =
  | { readonly kind: 'approve' }
  | { readonly kind: 'reject'; readonly note: string }
  | { readonly kind: 'unpublish'; readonly note?: string }
  | { readonly kind: 'archive' }

export type CommunityReviewActionsProps = {
  readonly available: ModerationActions
  readonly isBusy: boolean
  readonly error: string | undefined
  readonly onDecide: (decision: ReviewDecision) => void
}

type Dialog = 'reject' | 'unpublish' | 'archive'

export function CommunityReviewActions({ available, isBusy, error, onDecide }: CommunityReviewActionsProps) {
  const { messages } = useContentText()
  const [dialog, setDialog] = useState<Dialog | undefined>()
  const close = () => setDialog(undefined)

  return (
    <>
      {available.approve && (
        <button
          type="button"
          className="adc-button adc-button--primary"
          disabled={isBusy}
          onClick={() => onDecide({ kind: 'approve' })}
        >
          <CircleCheck aria-hidden="true" className="adc-icon" />
          {messages.reviewApprove}
        </button>
      )}
      {available.reject && (
        <button type="button" className="adc-button" disabled={isBusy} onClick={() => setDialog('reject')}>
          <CircleX aria-hidden="true" className="adc-icon" />
          {messages.reviewReject}
        </button>
      )}
      {available.unpublish && (
        <button type="button" className="adc-button" disabled={isBusy} onClick={() => setDialog('unpublish')}>
          <EyeOff aria-hidden="true" className="adc-icon" />
          {messages.reviewUnpublish}
        </button>
      )}
      {available.archive && (
        <button
          type="button"
          className="adc-button adc-button--danger"
          disabled={isBusy}
          onClick={() => setDialog('archive')}
        >
          <Archive aria-hidden="true" className="adc-icon" />
          {messages.reviewArchive}
        </button>
      )}
      {error && (
        <p className="adc-error" role="alert">
          {error}
        </p>
      )}
      {dialog === 'reject' && (
        <ModerationNoteDialog
          title={messages.noteDialogRejectTitle}
          confirmLabel={messages.reviewReject}
          isRequired
          isBusy={isBusy}
          onConfirm={(note) => {
            close()
            onDecide({ kind: 'reject', note })
          }}
          onClose={close}
        />
      )}
      {dialog === 'unpublish' && (
        <ModerationNoteDialog
          title={messages.noteDialogUnpublishTitle}
          confirmLabel={messages.reviewUnpublish}
          isRequired={false}
          isBusy={isBusy}
          onConfirm={(note) => {
            close()
            onDecide({ kind: 'unpublish', ...(note ? { note } : {}) })
          }}
          onClose={close}
        />
      )}
      {dialog === 'archive' && (
        <ActionDialog
          title={messages.reviewArchive}
          confirmLabel={messages.reviewArchive}
          isBusy={isBusy}
          onClose={close}
          onConfirm={() => {
            close()
            onDecide({ kind: 'archive' })
          }}
        >
          <p>{messages.reviewArchiveConfirm}</p>
        </ActionDialog>
      )}
    </>
  )
}
