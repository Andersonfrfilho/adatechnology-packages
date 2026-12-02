/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { PostReportedEvent } from '@adatechnology/content-contracts'

import type { ContentDependencies } from '../use-cases/contentModule.types'

/** Mesma regra de `notifyPostChanged`: a denúncia já foi gravada, falha no aviso da equipe não a desfaz. */
export async function notifyPostReported(dependencies: ContentDependencies, event: PostReportedEvent): Promise<void> {
  const hook = dependencies.hooks?.onPostReported
  if (!hook) return
  try {
    await hook(event)
  } catch (error) {
    dependencies.logger?.error('content-module: hook onPostReported falhou', {
      postId: event.postId,
      reportId: event.reportId,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}
