/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { collectImageSources, parseMarkdown } from '@adatechnology/content-contracts'

/** Fotos que ainda cabem no post: o teto configurado menos as que o corpo já tem. */
export function remainingPhotoRoom(params: { readonly maxImages: number; readonly body: string }): number {
  return Math.max(0, params.maxImages - collectImageSources(parseMarkdown(params.body)).length)
}
