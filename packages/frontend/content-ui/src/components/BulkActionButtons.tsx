/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { BulkModerationAction } from '@adatechnology/content-contracts'
import { Archive, CircleCheck, CircleX, EyeOff, type LucideIcon } from 'lucide-react'

import { POST_LIST_TAB, type PostListTab } from '../hooks/usePostList'
import type { ContentMessages } from '../locales'
import { useContentText } from '../providers/ContentProvider'

type ActionView = {
  readonly action: BulkModerationAction
  readonly icon: LucideIcon
  readonly label: keyof ContentMessages
}

const ACTIONS: readonly ActionView[] = [
  { action: 'approve', icon: CircleCheck, label: 'bulkApprove' },
  { action: 'reject', icon: CircleX, label: 'bulkReject' },
  { action: 'unpublish', icon: EyeOff, label: 'bulkUnpublish' },
  { action: 'archive', icon: Archive, label: 'bulkArchiveCommunity' },
]

/** Aprovar/recusar só na fila; despublicar só no que está no ar; arquivar em qualquer aba. */
function isActionAvailable(action: BulkModerationAction, tab: PostListTab | undefined): boolean {
  if (action === 'approve' || action === 'reject') return tab === POST_LIST_TAB.PENDING_REVIEW
  if (action === 'unpublish') return tab === POST_LIST_TAB.PUBLISHED
  return true
}

export type BulkActionButtonsProps = {
  readonly tab: PostListTab | undefined
  readonly isBusy: boolean
  readonly onAction: (action: BulkModerationAction) => void
}

export function BulkActionButtons({ tab, isBusy, onAction }: BulkActionButtonsProps) {
  const { messages } = useContentText()
  return (
    <>
      {ACTIONS.filter(({ action }) => isActionAvailable(action, tab)).map(({ action, icon: Icon, label }) => (
        <button
          key={action}
          type="button"
          className={`adc-button adc-button--compact${action === 'archive' ? ' adc-button--danger' : ''}`}
          disabled={isBusy}
          onClick={() => onAction(action)}
        >
          <Icon aria-hidden="true" className="adc-icon" />
          {messages[label]}
        </button>
      ))}
    </>
  )
}
