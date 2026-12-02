/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityPostReviewedEvent } from '@adatechnology/content-contracts'

import type { ContentDependencies } from '../use-cases/contentModule.types'

/** Mesma regra de `notifyPostChanged`: a decisão já foi gravada, falha no aviso ao autor não a desfaz. */
export async function notifyCommunityPostReviewed(
  dependencies: ContentDependencies,
  event: CommunityPostReviewedEvent,
): Promise<void> {
  const hook = dependencies.hooks?.onCommunityPostReviewed
  if (!hook) return
  try {
    await hook(event)
  } catch (error) {
    dependencies.logger?.error('content-module: hook onCommunityPostReviewed falhou', {
      postId: event.postId,
      decision: event.decision,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}
