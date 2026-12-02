/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { Post } from '@adatechnology/content-contracts'

import type { ContentAdminApi } from '../providers/types'

export const NOTE_MAX_LENGTH = 500

/** Moderação ligada pelo host: sem `approvePost`, o painel é exatamente o de antes. */
export function hasCommunityModeration(api: ContentAdminApi): boolean {
  return Boolean(api.approvePost)
}

export type ModerationActions = {
  readonly approve: boolean
  readonly reject: boolean
  readonly unpublish: boolean
  readonly archive: boolean
}

type ActionSource = Pick<Post, 'status' | 'pendingRevision' | 'origin'>

/** O que a equipe pode fazer agora (máquina de estados do desenho §4), só do que a porta do host oferece. */
export function getModerationActions(post: ActionSource, api: ContentAdminApi): ModerationActions {
  const isCommunity = post.origin === 'community'
  const isAwaiting = post.status === 'pending_review' || post.pendingRevision?.state === 'pending'
  return {
    approve: isCommunity && isAwaiting && Boolean(api.approvePost),
    reject: isCommunity && isAwaiting && Boolean(api.rejectPost),
    unpublish: isCommunity && post.status === 'published' && Boolean(api.unpublishCommunityPost),
    archive: isCommunity && post.status !== 'archived',
  }
}

/** Nota obrigatória de 1 a 500 caracteres (recusar); opcional é só o teto. */
export function isNoteValid(note: string, isRequired: boolean): boolean {
  const length = note.trim().length
  return length <= NOTE_MAX_LENGTH && (!isRequired || length >= 1)
}
