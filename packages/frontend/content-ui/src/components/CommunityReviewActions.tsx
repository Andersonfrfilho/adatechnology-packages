/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { Archive, CircleCheck, CircleX, EyeOff, type LucideIcon } from 'lucide-react'
import { useState } from 'react'

import type { ModerationActions } from '../lib/moderation'
import type { ContentMessages } from '../locales'
import { useContentText } from '../providers/ContentProvider'
import { ReviewDecisionDialog, type DecisionDialogKind } from './ReviewDecisionDialog'

export type ReviewDecision =
  | { readonly kind: 'approve' }
  | { readonly kind: 'reject'; readonly note: string }
  | { readonly kind: 'unpublish'; readonly note?: string }
  | { readonly kind: 'archive' }

export type CommunityReviewActionsProps = {
  readonly available: ModerationActions
  readonly isBusy: boolean
  /** Erro fixo ao lado dos botões; a tela de revisão avisa por `Toast`. */
  readonly error?: string | undefined
  readonly onDecide: (decision: ReviewDecision) => void
}

type ButtonView = {
  readonly action: keyof ModerationActions
  readonly icon: LucideIcon
  readonly label: keyof ContentMessages
  readonly className: string
}

const BUTTONS: readonly ButtonView[] = [
  { action: 'approve', icon: CircleCheck, label: 'reviewApprove', className: 'adc-button adc-button--primary' },
  { action: 'reject', icon: CircleX, label: 'reviewReject', className: 'adc-button' },
  { action: 'unpublish', icon: EyeOff, label: 'reviewUnpublish', className: 'adc-button' },
  { action: 'archive', icon: Archive, label: 'reviewArchive', className: 'adc-button adc-button--danger' },
]

export function CommunityReviewActions({ available, isBusy, error, onDecide }: CommunityReviewActionsProps) {
  const { messages } = useContentText()
  const [dialog, setDialog] = useState<DecisionDialogKind | undefined>()

  return (
    <>
      {BUTTONS.filter(({ action }) => available[action]).map(({ action, icon: Icon, label, className }) => (
        <button
          key={action}
          type="button"
          className={className}
          disabled={isBusy}
          onClick={() => (action === 'approve' ? onDecide({ kind: 'approve' }) : setDialog(action))}
        >
          <Icon aria-hidden="true" className="adc-icon" />
          {messages[label]}
        </button>
      ))}
      {error && (
        <p className="adc-error" role="alert">
          {error}
        </p>
      )}
      {dialog && (
        <ReviewDecisionDialog kind={dialog} isBusy={isBusy} onDecide={onDecide} onClose={() => setDialog(undefined)} />
      )}
    </>
  )
}
