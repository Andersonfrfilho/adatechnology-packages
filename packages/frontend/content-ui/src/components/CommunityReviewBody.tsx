/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { Post } from '@adatechnology/content-contracts'
import type { ReactNode } from 'react'

import { formatReferenceMonth } from '../lib/communityAuthor'
import { useContentText } from '../providers/ContentProvider'
import { CommunityRevisionCompare } from './CommunityRevisionCompare'
import { COMMUNITY_MARKDOWN_PROPS, MarkdownContent } from './MarkdownContent'
import { StatusChip } from './StatusChip'

export type CommunityReviewBodyProps = {
  readonly post: Post
  /** Botões de moderação (ou nada, quando o host não oferece nenhuma). */
  readonly actions: ReactNode
}

/** Leitura do post de hóspede: sem campo editável — a equipe só modera. */
export function CommunityReviewBody({ post, actions }: CommunityReviewBodyProps) {
  const { messages, locale, format } = useContentText()
  const month = formatReferenceMonth(post.authorReferenceMonth, locale)
  const revision = post.pendingRevision?.state === 'pending' ? post.pendingRevision : undefined
  return (
    <article className="adc-review">
      <p className="adc-hint">{messages.reviewReadOnly}</p>
      <div className="adc-review__meta">
        <StatusChip status={post.status} />
        {post.authorDisplayName && (
          <span>
            {messages.reviewAuthor}: {post.authorDisplayName}
            {month ? ` · ${format('stayMonth', { month })}` : ''}
          </span>
        )}
        {revision && <span className="adc-badge">{messages.revisionPendingBadge}</span>}
      </div>
      {post.reviewNote && <p className="adc-story__note">{format('communityReviewNote', { note: post.reviewNote })}</p>}
      <div className="adc-review__actions">{actions}</div>
      <h3 className="adc-review__title">{post.title}</h3>
      {revision ? (
        <CommunityRevisionCompare post={post} revision={revision} />
      ) : (
        <MarkdownContent markdown={post.body} headingLevelOffset={2} {...COMMUNITY_MARKDOWN_PROPS} />
      )}
    </article>
  )
}
