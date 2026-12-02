/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityPost } from '@adatechnology/content-contracts'

export type StoryDraft = {
  readonly title: string
  readonly displayName: string
  readonly body: string
}

/** Edição aberta (pendente ou recusada) tem precedência: o editor continua dela, não do texto no ar. */
export function draftFromPost(post: CommunityPost): StoryDraft {
  const source = post.pendingRevision ?? post
  return { title: source.title, displayName: post.displayName, body: source.body }
}
