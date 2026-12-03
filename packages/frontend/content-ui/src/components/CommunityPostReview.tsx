/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { Post } from '@adatechnology/content-contracts'
import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'

import { useAsyncResource } from '../hooks/useAsyncResource'
import { getModerationActions, isPostStateChanged } from '../lib/moderation'
import { useToast } from '../hooks/useToast'
import { useContentAdminApi, useContentText } from '../providers/ContentProvider'
import type { ContentMessages } from '../locales'
import type { ContentAdminApi } from '../providers/types'
import { AsyncGate } from './AsyncGate'
import { CommunityReviewActions, type ReviewDecision } from './CommunityReviewActions'
import { CommunityReviewBody } from './CommunityReviewBody'
import { Toast } from './Toast'

export type CommunityPostReviewProps = {
  readonly postId: string
  /** Depois de qualquer decisão: o host recarrega a lista e a contagem. */
  readonly onChanged?: () => void
  readonly onClose: () => void
}

const DECISION_TOAST = {
  approve: 'toastApproved',
  reject: 'toastRejected',
  unpublish: 'toastUnpublished',
  archive: 'toastArchived',
} as const satisfies Record<ReviewDecision['kind'], keyof ContentMessages>

/** Os botões só aparecem para o que a porta do host oferece (`getModerationActions`). */
async function decide(
  api: ContentAdminApi,
  postId: string,
  decision: ReviewDecision,
  expectedUpdatedAt: string | undefined,
): Promise<void> {
  if (decision.kind === 'approve') await api.approvePost?.(postId, expectedUpdatedAt)
  if (decision.kind === 'reject') {
    await api.rejectPost?.({ id: postId, note: decision.note, ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}) })
  }
  if (decision.kind === 'unpublish') {
    await api.unpublishCommunityPost?.({ id: postId, ...(decision.note ? { note: decision.note } : {}) })
  }
  if (decision.kind === 'archive') await api.archivePost(postId)
}

function useReviewDecision(params: {
  readonly postId: string
  /** O `updatedAt` com que a tela abriu: decidir sobre texto que já mudou é recusado pelo servidor. */
  readonly loadedUpdatedAt: string | undefined
  readonly onDone: () => void
}) {
  const { postId, loadedUpdatedAt, onDone } = params
  const api = useContentAdminApi()
  const { messages } = useContentText()
  const [isBusy, setIsBusy] = useState(false)
  const toast = useToast()

  async function handleDecide(decision: ReviewDecision): Promise<void> {
    setIsBusy(true)
    try {
      await decide(api, postId, decision, loadedUpdatedAt)
      toast.showSuccess(messages[DECISION_TOAST[decision.kind]])
      onDone()
    } catch (caught) {
      toast.showError(isPostStateChanged(caught) ? messages.reviewStateChanged : messages.reviewActionError)
    } finally {
      setIsBusy(false)
    }
  }
  return { isBusy, toast, handleDecide }
}

/** Tela de revisão de um post de hóspede: leitura + Aprovar / Recusar / Despublicar / Arquivar. */
export function CommunityPostReview({ postId, onChanged, onClose }: CommunityPostReviewProps) {
  const api = useContentAdminApi()
  const { messages } = useContentText()
  const post = useAsyncResource<Post>(() => api.getPost(postId), `review-${postId}`)
  const { isBusy, toast, handleDecide } = useReviewDecision({
    postId,
    loadedUpdatedAt: post.data?.updatedAt,
    onDone: () => {
      post.reload()
      onChanged?.()
    },
  })

  return (
    <section className="adc-root adc-review-page">
      <header className="adc-toolbar">
        <button type="button" className="adc-button adc-button--ghost" onClick={onClose}>
          <ArrowLeft aria-hidden="true" className="adc-icon" />
          {messages.backToList}
        </button>
        <h2 className="adc-title">{messages.reviewTitle}</h2>
      </header>
      <AsyncGate resource={post}>
        {post.data && (
          <CommunityReviewBody
            post={post.data}
            actions={
              <CommunityReviewActions
                available={getModerationActions(post.data, api)}
                isBusy={isBusy}
                onDecide={(decision) => void handleDecide(decision)}
              />
            }
          />
        )}
      </AsyncGate>
      <Toast toast={toast.toast} onDismiss={toast.dismiss} />
    </section>
  )
}
