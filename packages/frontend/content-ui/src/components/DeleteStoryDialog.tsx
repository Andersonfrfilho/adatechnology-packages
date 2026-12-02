/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityPost } from '@adatechnology/content-contracts'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'

import { communityErrorMessage, type CommunityErrorMessage } from '../lib/communityAuthor'
import { useCommunityApi, useContentText } from '../providers/ContentProvider'
import { ActionDialog } from './ActionDialog'

export type DeleteStoryDialogProps = {
  readonly post: CommunityPost
  readonly onDeleted: () => void
  readonly onClose: () => void
}

export function DeleteStoryDialog({ post, onDeleted, onClose }: DeleteStoryDialogProps) {
  const api = useCommunityApi()
  const { messages, format } = useContentText()
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<CommunityErrorMessage | undefined>()

  async function handleConfirm(): Promise<void> {
    setIsBusy(true)
    try {
      await api.deletePost(post.id)
      onClose()
      onDeleted()
    } catch (caught) {
      setError(communityErrorMessage(caught))
      setIsBusy(false)
    }
  }

  return (
    <ActionDialog
      title={messages.storiesDeleteTitle}
      confirmLabel={messages.storiesDeleteAction}
      confirmIcon={<Trash2 aria-hidden="true" className="adc-icon" />}
      isBusy={isBusy}
      error={error ? format(error.key, error.values) : undefined}
      onClose={onClose}
      onConfirm={() => void handleConfirm()}
    >
      <p>{format('storiesDeleteConfirm', { title: post.title })}</p>
    </ActionDialog>
  )
}
