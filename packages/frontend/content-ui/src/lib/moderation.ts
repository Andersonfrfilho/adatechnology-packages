/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { CONTENT_ERROR_CODES, type Post } from '@adatechnology/content-contracts'

import type { ContentAdminApi } from '../providers/types'

export const NOTE_MAX_LENGTH = 500

/** 409 do servidor: o post mudou depois que a tela o leu, então a decisão não foi gravada. */
export function isPostStateChanged(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === CONTENT_ERROR_CODES.POST_STATE_CHANGED
  )
}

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
