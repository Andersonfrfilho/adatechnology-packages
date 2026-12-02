/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { Post } from '@adatechnology/content-contracts'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'

import { useAsyncResource } from '../hooks/useAsyncResource'
import { getModerationActions } from '../lib/moderation'
import { useContentAdminApi, useContentText } from '../providers/ContentProvider'
import type { ContentAdminApi } from '../providers/types'
import { CommunityReviewActions, type ReviewDecision } from './CommunityReviewActions'
import { CommunityReviewBody } from './CommunityReviewBody'

export type CommunityPostReviewProps = {
  readonly postId: string
  /** Depois de qualquer decisão: o host recarrega a lista e a contagem. */
  readonly onChanged?: () => void
  readonly onClose: () => void
}

/** Os botões só aparecem para o que a porta do host oferece (`getModerationActions`). */
async function decide(api: ContentAdminApi, postId: string, decision: ReviewDecision): Promise<void> {
  if (decision.kind === 'approve') await api.approvePost?.(postId)
  if (decision.kind === 'reject') await api.rejectPost?.({ id: postId, note: decision.note })
  if (decision.kind === 'unpublish') {
    await api.unpublishCommunityPost?.({ id: postId, ...(decision.note ? { note: decision.note } : {}) })
  }
  if (decision.kind === 'archive') await api.archivePost(postId)
}

/** Tela de revisão de um post de hóspede: leitura + Aprovar / Recusar / Despublicar / Arquivar. */
export function CommunityPostReview({ postId, onChanged, onClose }: CommunityPostReviewProps) {
  const api = useContentAdminApi()
  const { messages } = useContentText()
  const post = useAsyncResource<Post>(() => api.getPost(postId), `review-${postId}`)
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState<string | undefined>()

  async function handleDecide(decision: ReviewDecision): Promise<void> {
    setIsBusy(true)
    setError(undefined)
    try {
      await decide(api, postId, decision)
      post.reload()
      onChanged?.()
    } catch {
      setError(messages.reviewActionError)
    } finally {
      setIsBusy(false)
    }
  }

  return (
    <section className="adc-root adc-review-page">
      <header className="adc-toolbar">
        <button type="button" className="adc-button adc-button--ghost" onClick={onClose}>
          <ArrowLeft aria-hidden="true" className="adc-icon" />
          {messages.backToList}
        </button>
        <h2 className="adc-title">{messages.reviewTitle}</h2>
      </header>
      {post.error !== undefined && !post.isLoading ? (
        <div className="adc-state adc-state--error" role="alert">
          {messages.loadError}
          <button type="button" className="adc-button" onClick={post.reload}>
            {messages.retry}
          </button>
        </div>
      ) : !post.data ? (
        <p className="adc-state" role="status">
          {messages.loading}
        </p>
      ) : (
        <CommunityReviewBody
          post={post.data}
          actions={
            <CommunityReviewActions
              available={getModerationActions(post.data, api)}
              isBusy={isBusy}
              error={error}
              onDecide={(decision) => void handleDecide(decision)}
            />
          }
        />
      )}
    </section>
  )
}
