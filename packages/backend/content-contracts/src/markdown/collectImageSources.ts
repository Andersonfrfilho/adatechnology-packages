/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { MarkdownBlock, MarkdownDocument, MarkdownInline } from './markdown.types'

function collectFromInline(nodes: readonly MarkdownInline[], sources: string[]): void {
  for (const node of nodes) {
    if (node.type === 'image') sources.push(node.src)
    else if ('children' in node) collectFromInline(node.children, sources)
  }
}

function collectFromBlock(block: MarkdownBlock, sources: string[]): void {
  switch (block.type) {
    case 'heading':
    case 'paragraph':
      collectFromInline(block.children, sources)
      return
    case 'blockquote':
      for (const child of block.children) collectFromBlock(child, sources)
      return
    case 'list':
      for (const item of block.items) for (const child of item) collectFromBlock(child, sources)
      return
    case 'figure':
      sources.push(block.image.src)
      return
    case 'gallery':
      for (const image of block.images) sources.push(image.src)
      return
    case 'codeBlock':
    case 'thematicBreak':
      return
  }
}

/** Endereço de toda imagem do corpo (inline, figura e galeria), na ordem do texto: base do limite e da lista permitida. */
export function collectImageSources(document: MarkdownDocument): string[] {
  const sources: string[] = []
  for (const block of document.children) collectFromBlock(block, sources)
  return sources
}
