/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { PostSummary } from '@adatechnology/content-contracts'

import { pluralMessage } from '../lib/bulkSummary'
import { useContentText } from '../providers/ContentProvider'

export type CommunityRowMetaProps = {
  readonly post: Pick<PostSummary, 'origin' | 'authorDisplayName' | 'openReportCount' | 'pendingRevision'>
}

/** Linha de apoio sob o título: origem, autor, edição pendente e denúncias abertas (sem e-mail nem telefone). */
export function CommunityRowMeta({ post }: CommunityRowMetaProps) {
  const { messages, locale, format } = useContentText()
  const isCommunity = post.origin === 'community'
  return (
    <span className="adc-row-meta">
      <span className={`adc-badge ${isCommunity ? 'adc-badge--community' : 'adc-badge--staff'}`}>
        {isCommunity ? messages.communityBadge : messages.originStaff}
      </span>
      {isCommunity && post.authorDisplayName && (
        <span className="adc-muted">{format('authorByline', { name: post.authorDisplayName })}</span>
      )}
      {post.pendingRevision?.state === 'pending' && <span className="adc-badge">{messages.revisionPendingBadge}</span>}
      {post.openReportCount > 0 && (
        <span className="adc-badge adc-chip--rejected">
          {pluralMessage(messages.reportsOpenCount, post.openReportCount, locale)}
        </span>
      )}
    </span>
  )
}
