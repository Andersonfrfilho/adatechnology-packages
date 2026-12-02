/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { MarkdownBlock, MarkdownGalleryImage, MarkdownInline } from './markdown.types'

type ImageInline = Extract<MarkdownInline, { type: 'image' }>

function isFiller(node: MarkdownInline): boolean {
  return node.type === 'break' || (node.type === 'text' && !node.value.trim())
}

/** Imagem insegura já chegou como texto, então qualquer outro nó mantém o parágrafo como está. */
export function paragraphToBlock(children: readonly MarkdownInline[]): MarkdownBlock {
  const meaningful = children.filter((node) => !isFiller(node))
  const images = meaningful.filter((node): node is ImageInline => node.type === 'image')
  if (images.length === 0 || images.length !== meaningful.length) return { type: 'paragraph', children }

  const [only] = images
  if (images.length === 1 && only?.title) {
    return { type: 'figure', image: { src: only.src, alt: only.alt }, caption: only.title }
  }
  if (images.length < 2) return { type: 'paragraph', children }

  const gallery: MarkdownGalleryImage[] = images.map((image) => ({
    src: image.src,
    alt: image.alt,
    ...(image.title ? { caption: image.title } : {}),
  }))
  return { type: 'gallery', images: gallery }
}
