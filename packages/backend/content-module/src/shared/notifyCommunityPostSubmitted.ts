/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { CommunityPostSubmittedEvent } from '@adatechnology/content-contracts'

import type { ContentDependencies } from '../use-cases/contentModule.types'

/** Mesma regra de `notifyPostChanged`: o envio já foi gravado, falha no aviso da equipe não o desfaz. */
export async function notifyCommunityPostSubmitted(
  dependencies: ContentDependencies,
  event: CommunityPostSubmittedEvent,
): Promise<void> {
  const hook = dependencies.hooks?.onCommunityPostSubmitted
  if (!hook) return
  try {
    await hook(event)
  } catch (error) {
    dependencies.logger?.error('content-module: hook onCommunityPostSubmitted falhou', {
      postId: event.postId,
      kind: event.kind,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}
