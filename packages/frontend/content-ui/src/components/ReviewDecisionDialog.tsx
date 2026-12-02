/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { useContentText } from '../providers/ContentProvider'
import { ActionDialog } from './ActionDialog'
import type { ReviewDecision } from './CommunityReviewActions'
import { ModerationNoteDialog } from './ModerationNoteDialog'

export type DecisionDialogKind = 'reject' | 'unpublish' | 'archive'

export type ReviewDecisionDialogProps = {
  readonly kind: DecisionDialogKind
  readonly isBusy: boolean
  readonly onDecide: (decision: ReviewDecision) => void
  readonly onClose: () => void
}

/** Recusar e despublicar pedem o motivo; arquivar pede só a confirmação. */
export function ReviewDecisionDialog({ kind, isBusy, onDecide, onClose }: ReviewDecisionDialogProps) {
  const { messages } = useContentText()
  const decide = (decision: ReviewDecision) => {
    onClose()
    onDecide(decision)
  }
  if (kind === 'archive') {
    return (
      <ActionDialog
        title={messages.reviewArchive}
        confirmLabel={messages.reviewArchive}
        isBusy={isBusy}
        onClose={onClose}
        onConfirm={() => decide({ kind: 'archive' })}
      >
        <p>{messages.reviewArchiveConfirm}</p>
      </ActionDialog>
    )
  }
  const isReject = kind === 'reject'
  return (
    <ModerationNoteDialog
      title={isReject ? messages.noteDialogRejectTitle : messages.noteDialogUnpublishTitle}
      confirmLabel={isReject ? messages.reviewReject : messages.reviewUnpublish}
      isRequired={isReject}
      isBusy={isBusy}
      onClose={onClose}
      onConfirm={(note) =>
        decide(isReject ? { kind: 'reject', note } : { kind: 'unpublish', ...(note ? { note } : {}) })
      }
    />
  )
}
