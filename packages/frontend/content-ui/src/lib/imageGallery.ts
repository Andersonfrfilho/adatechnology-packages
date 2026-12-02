/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { MarkdownBlock, MarkdownDocument } from '@adatechnology/content-contracts'

export type ViewerImage = {
  readonly src: string
  readonly alt: string
  readonly caption?: string
}

export const SWIPE_THRESHOLD_PX = 50

function collectFromBlock(block: MarkdownBlock): ViewerImage[] {
  switch (block.type) {
    case 'figure':
      return [{ ...block.image, caption: block.caption }]
    case 'gallery':
      return [...block.images]
    case 'blockquote':
      return block.children.flatMap(collectFromBlock)
    case 'list':
      return block.items.flatMap((item) => item.flatMap(collectFromBlock))
    default:
      return []
  }
}

/** Mesma ordem em que o corpo é desenhado: figuras e galerias dividem uma só sequência. */
export function collectViewerImages(document: MarkdownDocument): ViewerImage[] {
  return document.children.flatMap(collectFromBlock)
}

/** Navegação circular: depois da última volta à primeira. */
export function stepImageIndex(current: number, delta: number, total: number): number {
  if (total <= 0) return 0
  return (((current + delta) % total) + total) % total
}

/** -1 anterior, 1 próxima, 0 ignorar (gesto curto ou mais vertical que horizontal). */
export function resolveSwipeDirection(deltaX: number, deltaY: number): -1 | 0 | 1 {
  if (Math.abs(deltaX) <= SWIPE_THRESHOLD_PX || Math.abs(deltaX) <= Math.abs(deltaY)) return 0
  return deltaX < 0 ? 1 : -1
}
