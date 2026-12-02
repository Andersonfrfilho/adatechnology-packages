/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityPost, CommunityPostStatus } from '@adatechnology/content-contracts'

import type { ContentMessages } from '../locales'

const STATUS_LABEL_KEYS: Readonly<Record<CommunityPostStatus, keyof ContentMessages>> = {
  draft: 'communityStatusDraft',
  pending_review: 'communityStatusPending',
  published: 'communityStatusPublished',
  rejected: 'communityStatusRejected',
}

export type CommunityPostView = {
  readonly status: CommunityPostStatus
  readonly statusLabelKey: keyof ContentMessages
  /** Nota da equipe do post recusado; só aparece quando o status é `rejected`. */
  readonly reviewNote: string | null
  /** Edição de post publicado: aguardando ou recusada (com a nota). */
  readonly revision: { readonly state: 'pending' | 'rejected'; readonly note: string | null } | undefined
}

type ViewSource = Pick<CommunityPost, 'status' | 'reviewNote' | 'pendingRevision'>

/** Pílula, nota e estado da edição de um post do hóspede — a regra num lugar só, testável sem tela. */
export function getCommunityPostView(post: ViewSource): CommunityPostView {
  const { pendingRevision } = post
  return {
    status: post.status,
    statusLabelKey: STATUS_LABEL_KEYS[post.status],
    reviewNote: post.status === 'rejected' ? post.reviewNote : null,
    revision: pendingRevision ? { state: pendingRevision.state, note: post.reviewNote } : undefined,
  }
}

/** Só rascunho e recusado voltam para a equipe pelo "Enviar"; publicado e em análise se editam e só. */
export function canSubmitCommunityPost(status: CommunityPostStatus): boolean {
  return status === 'draft' || status === 'rejected'
}
