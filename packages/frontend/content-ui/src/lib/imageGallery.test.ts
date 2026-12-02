/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import { parseMarkdown } from '@adatechnology/content-contracts'

import { collectViewerImages, resolveSwipeDirection, stepImageIndex } from './imageGallery'

describe('collectViewerImages', () => {
  it('reúne figuras e galerias na ordem do documento', () => {
    const document = parseMarkdown(
      ['![a](https://x.com/a.jpg "Legenda A")', '![b](https://x.com/b.jpg) ![c](https://x.com/c.jpg)', 'texto'].join(
        '\n\n',
      ),
    )
    const images = collectViewerImages(document)
    expect(images.map((image) => image.alt)).toEqual(['a', 'b', 'c'])
    expect(images[0]?.caption).toBe('Legenda A')
  })

  it('devolve vazio sem imagens', () => {
    expect(collectViewerImages(parseMarkdown('só texto'))).toEqual([])
  })
})

describe('stepImageIndex', () => {
  it('dá a volta nas duas pontas', () => {
    expect(stepImageIndex(2, 1, 3)).toBe(0)
    expect(stepImageIndex(0, -1, 3)).toBe(2)
    expect(stepImageIndex(1, 1, 3)).toBe(2)
  })

  it('total zero não quebra', () => {
    expect(stepImageIndex(0, 1, 0)).toBe(0)
  })
})

describe('resolveSwipeDirection', () => {
  it('arrastar para a esquerda avança, para a direita volta', () => {
    expect(resolveSwipeDirection(-80, 5)).toBe(1)
    expect(resolveSwipeDirection(80, 5)).toBe(-1)
  })

  it('ignora gesto curto ou vertical', () => {
    expect(resolveSwipeDirection(-50, 0)).toBe(0)
    expect(resolveSwipeDirection(-60, 120)).toBe(0)
  })
})
