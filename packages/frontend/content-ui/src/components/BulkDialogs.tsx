/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { BulkModerationAction } from '@adatechnology/content-contracts'

import type { useBulkModeration } from '../hooks/useBulkModeration'
import { useContentText } from '../providers/ContentProvider'
import { ActionDialog } from './ActionDialog'
import { ModerationNoteDialog } from './ModerationNoteDialog'

export type BulkDialogsProps = {
  readonly pending: BulkModerationAction | undefined
  readonly count: number
  readonly bulk: ReturnType<typeof useBulkModeration>
  readonly onClose: () => void
}

/** Recusar pede o motivo; arquivar pede a confirmação. Aprovar e despublicar vão direto. */
export function BulkDialogs({ pending, count, bulk, onClose }: BulkDialogsProps) {
  const { messages, format } = useContentText()
  if (pending === 'reject') {
    return (
      <ModerationNoteDialog
        title={messages.noteDialogRejectTitle}
        confirmLabel={messages.reviewReject}
        isRequired
        isBusy={bulk.isBusy}
        onConfirm={(note) => void bulk.run('reject', note)}
        onClose={onClose}
      />
    )
  }
  if (pending !== 'archive') return null
  return (
    <ActionDialog
      title={messages.bulkArchiveCommunity}
      confirmLabel={messages.bulkArchiveCommunity}
      isBusy={bulk.isBusy}
      onClose={onClose}
      onConfirm={() => void bulk.run('archive')}
    >
      <p>{format('bulkArchiveCommunityConfirm', { count })}</p>
    </ActionDialog>
  )
}
