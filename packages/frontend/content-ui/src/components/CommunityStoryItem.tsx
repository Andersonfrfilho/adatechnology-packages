/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityPost } from '@adatechnology/content-contracts'
import { Pencil, Trash2 } from 'lucide-react'

import { formatPostDate } from '../lib/format'
import { getCommunityPostView } from '../lib/communityStatus'
import { useContentText } from '../providers/ContentProvider'
import { CommunityStatusPill } from './CommunityStatusPill'

export type CommunityStoryItemProps = {
  readonly post: CommunityPost
  readonly onEdit: (post: CommunityPost) => void
  readonly onDelete: (post: CommunityPost) => void
}

export function CommunityStoryItem({ post, onEdit, onDelete }: CommunityStoryItemProps) {
  const { messages, locale, format } = useContentText()
  const view = getCommunityPostView(post)
  const revisionNote = view.revision?.note
  return (
    <li className="adc-story">
      <div className="adc-story__main">
        <strong className="adc-story__title">{post.title}</strong>
        <div className="adc-story__meta">
          <CommunityStatusPill status={post.status} />
          {view.revision?.state === 'pending' && <span className="adc-badge">{messages.communityRevisionPending}</span>}
          <span className="adc-muted">{formatPostDate(post.updatedAt, locale, true)}</span>
        </div>
        {view.reviewNote && (
          <p className="adc-story__note">{format('communityReviewNote', { note: view.reviewNote })}</p>
        )}
        {view.revision?.state === 'rejected' && (
          <p className="adc-story__note">
            {revisionNote
              ? format('communityRevisionRejected', { note: revisionNote })
              : messages.communityRevisionRejectedNoNote}
          </p>
        )}
      </div>
      <div className="adc-story__actions">
        <button type="button" className="adc-button" onClick={() => onEdit(post)}>
          <Pencil aria-hidden="true" className="adc-icon" />
          {messages.storiesEdit}
        </button>
        <button type="button" className="adc-button adc-button--danger" onClick={() => onDelete(post)}>
          <Trash2 aria-hidden="true" className="adc-icon" />
          {messages.storiesDelete}
        </button>
      </div>
    </li>
  )
}
