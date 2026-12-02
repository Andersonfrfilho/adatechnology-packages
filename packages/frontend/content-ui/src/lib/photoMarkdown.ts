/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Markdown das fotos inseridas: uma foto vira figura (com legenda no título), duas ou mais viram
 * galeria — o parser trata um parágrafo só de imagens como galeria.
 */

import { insertText, type TextSelection } from './markdownFormat'

export type PhotoMarkdownItem = {
  readonly url: string
  readonly alt: string
  readonly caption: string
}

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/** O parser descarta colchetes do alt; tirar aqui evita que o texto digitado mude de sentido. */
export function escapeImageAlt(alt: string): string {
  return collapseWhitespace(alt).replace(/[\\[\]]/g, '')
}

/** O parser não lê escape dentro do título: troca o delimitador, e só em último caso as aspas do texto. */
export function formatImageTitle(caption: string): string {
  const text = collapseWhitespace(caption)
  if (!text) return ''
  if (!text.includes('"')) return ` "${text}"`
  if (!text.includes("'")) return ` '${text}'`
  return ` "${text.replace(/"/g, '\u201d')}"`
}

const URL_ESCAPES: Readonly<Record<string, string>> = { '(': '%28', ')': '%29', ' ': '%20' }

function escapeImageUrl(url: string): string {
  return url.replace(/[()\s]/g, (character) => URL_ESCAPES[character] ?? '%20')
}

function buildImageMarkdown(item: PhotoMarkdownItem): string {
  return `![${escapeImageAlt(item.alt)}](${escapeImageUrl(item.url)}${formatImageTitle(item.caption)})`
}

export function buildPhotosMarkdown(items: readonly PhotoMarkdownItem[]): string {
  return items.map(buildImageMarkdown).join('\n')
}

function countTrailingNewlines(text: string): number {
  return text.length - text.replace(/\n+$/, '').length
}

function countLeadingNewlines(text: string): number {
  return text.length - text.replace(/^\n+/, '').length
}

/** Garante linha em branco antes e depois, para as fotos formarem um parágrafo só delas. */
export function insertPhotosBlock(source: TextSelection, items: readonly PhotoMarkdownItem[]): TextSelection {
  const before = source.value.slice(0, source.start)
  const after = source.value.slice(source.end)
  const prefix = before ? '\n'.repeat(Math.max(0, 2 - countTrailingNewlines(before))) : ''
  const suffix = after ? '\n'.repeat(Math.max(0, 2 - countLeadingNewlines(after))) : ''
  return insertText(source, `${prefix}${buildPhotosMarkdown(items)}${suffix}`)
}
