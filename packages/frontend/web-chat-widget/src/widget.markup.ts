/**
 * Copyright (c) 2026 Ada Technology. All rights reserved.
 *
 * This source code is proprietary and confidential. Unauthorized copying,
 * modification, distribution, or use of this file, via any medium, is
 * strictly prohibited without prior written permission from Ada Technology.
 */

/**
 * Le no site a mesma marcacao que o WhatsApp le: `*negrito*` e `_italico_`.
 *
 * O texto do fluxo e escrito uma vez e sai nos dois canais. Sem esta traducao, quem escreve escolhe
 * entre negrito no WhatsApp ou asterisco literal no site — e o site perde, porque e a vitrine.
 *
 * **Nada aqui monta HTML.** O conteudo vem do editor de fluxo do painel e o widget roda embutido em
 * pagina de cliente: `innerHTML` transformaria o editor num vetor de injecao. O parser so devolve
 * texto e marcacao reconhecida, e a montagem usa `createElement` mais no de texto — entao um
 * `<script>` no meio da frase continua aparecendo como os caracteres que ele e.
 */
const MARKER_TAG = {
  '*': 'strong',
  _: 'em',
} as const

type Marker = keyof typeof MARKER_TAG

export type MarkupTag = (typeof MARKER_TAG)[Marker]

export type MarkupNode =
  | { readonly type: 'text'; readonly value: string }
  | { readonly type: 'link'; readonly url: string }
  | { readonly type: 'marked'; readonly tag: MarkupTag; readonly children: readonly MarkupNode[] }

type MarkedSpan = {
  readonly start: number
  readonly end: number
  readonly tag: MarkupTag
  readonly content: string
}

type TextRange = { readonly start: number; readonly end: number }

const URL_PATTERN = /https:\/\/[^\s<>"'`]+/gi
const TRAILING_PUNCTUATION = /[.,;:!?*_]+$/

const MARKERS = Object.keys(MARKER_TAG) as Marker[]

export function parseMarkup(text: string): readonly MarkupNode[] {
  const nodes: MarkupNode[] = []
  const urls = findUrlRanges(text)
  let cursor = 0

  while (cursor < text.length) {
    const span = findNextSpan(text, cursor, urls)
    if (!span) break

    if (span.start > cursor) nodes.push(...splitLinks(text.slice(cursor, span.start)))
    nodes.push({ type: 'marked', tag: span.tag, children: parseMarkup(span.content) })
    cursor = span.end
  }

  if (cursor < text.length) nodes.push(...splitLinks(text.slice(cursor)))

  return nodes
}

/** So `https://`: `http://` e `javascript:` ficam como texto, que e o que o visitante le sem clicar. */
function findUrlRanges(text: string): readonly TextRange[] {
  const ranges: TextRange[] = []

  for (const match of text.matchAll(URL_PATTERN)) {
    const url = trimUrl(match[0])
    if (!isHttpsUrl(url)) continue

    ranges.push({ start: match.index, end: match.index + url.length })
  }

  return ranges
}

/** Pontuacao e marcador de fechamento colados ao endereco pertencem a frase, nao ao link. */
function trimUrl(raw: string): string {
  let url = raw.replace(TRAILING_PUNCTUATION, '')
  while (url.endsWith(')') && !url.includes('(')) url = url.slice(0, -1).replace(TRAILING_PUNCTUATION, '')

  return url
}

function isHttpsUrl(value: string): boolean {
  try {
    const { protocol, hostname } = new URL(value)

    return protocol === 'https:' && hostname.length > 0
  } catch {
    return false
  }
}

function splitLinks(text: string): readonly MarkupNode[] {
  const nodes: MarkupNode[] = []
  let cursor = 0

  for (const range of findUrlRanges(text)) {
    if (range.start > cursor) nodes.push({ type: 'text', value: text.slice(cursor, range.start) })
    nodes.push({ type: 'link', url: text.slice(range.start, range.end) })
    cursor = range.end
  }

  if (cursor < text.length) nodes.push({ type: 'text', value: text.slice(cursor) })

  return nodes
}

function buildLink(url: string): HTMLAnchorElement {
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.target = '_blank'
  anchor.rel = 'noopener noreferrer'
  anchor.textContent = url

  return anchor
}

export function buildFormattedFragment(text: string): DocumentFragment {
  return appendNodes(document.createDocumentFragment(), parseMarkup(text))
}

function appendNodes<TParent extends DocumentFragment | HTMLElement>(
  parent: TParent,
  nodes: readonly MarkupNode[],
): TParent {
  for (const node of nodes) {
    if (node.type === 'text') {
      parent.append(node.value)
      continue
    }
    if (node.type === 'link') {
      parent.append(buildLink(node.url))
      continue
    }

    parent.append(appendNodes(document.createElement(node.tag), node.children))
  }

  return parent
}

/**
 * Marcador so vale colado no conteudo, como no WhatsApp.
 *
 * `2 * 3 * 4` e multiplicacao, nao negrito; exigir caractere visivel logo depois da abertura e logo
 * antes do fechamento e o que separa um do outro sem precisar de lookbehind — que Safari antigo
 * ainda nao entende.
 */
function findNextSpan(text: string, from: number, urls: readonly TextRange[]): MarkedSpan | undefined {
  for (let index = from; index < text.length; index++) {
    const marker = text[index]
    if (!isMarker(marker) || isInsideUrl(index, urls)) continue

    const closing = findClosingMarker(text, index, marker, urls)
    if (closing === undefined) continue

    return {
      start: index,
      end: closing + 1,
      tag: MARKER_TAG[marker],
      content: text.slice(index + 1, closing),
    }
  }

  return undefined
}

/** `_` e comum em endereco (`/a_b_c`): sem isto o italico cortaria o link no meio. */
function isInsideUrl(index: number, urls: readonly TextRange[]): boolean {
  return urls.some((range) => index >= range.start && index < range.end)
}

function findClosingMarker(
  text: string,
  openingIndex: number,
  marker: Marker,
  urls: readonly TextRange[],
): number | undefined {
  if (isBlank(text[openingIndex + 1])) return undefined

  for (let index = openingIndex + 2; index < text.length; index++) {
    if (text[index] !== marker || isInsideUrl(index, urls)) continue
    if (isBlank(text[index - 1])) continue

    return index
  }

  return undefined
}

function isMarker(character: string | undefined): character is Marker {
  return character !== undefined && MARKERS.includes(character as Marker)
}

function isBlank(character: string | undefined): boolean {
  return character === undefined || character.trim().length === 0
}
