/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import { parseMarkdown } from '@adatechnology/content-contracts'

import { buildPhotosMarkdown, escapeImageAlt, formatImageTitle, insertPhotosBlock } from './photoMarkdown'
import {
  buildReducedFileName,
  computeTargetSize,
  didEncodeAs,
  extensionForMime,
  REDUCTION_ATTEMPTS,
  paintFrame,
  ReduceImageError,
  reduceWithLadder,
} from './reduceImage'
import { runWithConcurrency } from './runWithConcurrency'

describe('computeTargetSize', () => {
  it('reduz o lado maior mantendo a proporção', () => {
    expect(computeTargetSize({ width: 4000, height: 3000, maxSide: 1600 })).toEqual({ width: 1600, height: 1200 })
    expect(computeTargetSize({ width: 3000, height: 4000, maxSide: 1600 })).toEqual({ width: 1200, height: 1600 })
  })

  it('nunca amplia', () => {
    expect(computeTargetSize({ width: 800, height: 600, maxSide: 1600 })).toEqual({ width: 800, height: 600 })
  })

  it('não gera lado zero em imagem muito esticada', () => {
    expect(computeTargetSize({ width: 20000, height: 2, maxSide: 1600 }).height).toBe(1)
  })
})

describe('reduceWithLadder', () => {
  it('a escada baixa qualidade antes de baixar o tamanho', () => {
    expect(REDUCTION_ATTEMPTS.map((attempt) => [attempt.maxSide, attempt.quality])).toEqual([
      [1600, 0.82],
      [1600, 0.7],
      [1600, 0.6],
      [1280, 0.6],
    ])
  })

  it('para na primeira tentativa que cabe', async () => {
    const tried: number[] = []
    const { blob, mime } = await reduceWithLadder({
      encode: async ({ attempt: { quality }, mime: requested }) => {
        tried.push(quality)
        return new Blob([new Uint8Array(quality > 0.65 ? 200 : 50)], { type: requested })
      },
      maxBytes: 100,
    })
    expect(tried).toEqual([0.82, 0.7, 0.6])
    expect(blob.size).toBe(50)
    expect(mime).toBe('image/webp')
  })

  it('cai para JPEG quando o navegador devolve PNG no lugar do webp', async () => {
    const requests: string[] = []
    const { mime } = await reduceWithLadder({
      encode: async ({ mime: requested }) => {
        requests.push(requested)
        return new Blob([new Uint8Array(10)], { type: requested === 'image/webp' ? 'image/png' : requested })
      },
    })
    expect(requests).toEqual(['image/webp', 'image/jpeg'])
    expect(mime).toBe('image/jpeg')
  })

  it('tenta JPEG também quando o webp não cabe', async () => {
    const { mime } = await reduceWithLadder({
      encode: async ({ mime: requested }) =>
        new Blob([new Uint8Array(requested === 'image/webp' ? 200 : 50)], { type: requested }),
      maxBytes: 100,
    })
    expect(mime).toBe('image/jpeg')
  })

  it('falha com tooLarge quando nada cabe', async () => {
    const attempt = reduceWithLadder({
      encode: async ({ mime: requested }) => new Blob([new Uint8Array(200)], { type: requested }),
      maxBytes: 100,
    })
    await expect(attempt).rejects.toMatchObject({ code: 'tooLarge' })
    await expect(attempt).rejects.toBeInstanceOf(ReduceImageError)
  })

  it('falha com unsupported quando o navegador não codifica nenhum dos dois', async () => {
    const attempt = reduceWithLadder({ encode: async () => new Blob([new Uint8Array(10)], { type: 'image/png' }) })
    await expect(attempt).rejects.toMatchObject({ code: 'unsupported' })
  })

  it('decide tipo e extensão do arquivo sem o nome original', () => {
    expect(buildReducedFileName({ identifier: 'abc' })).toBe('abc.webp')
    expect(buildReducedFileName({ identifier: 'abc', mime: 'image/jpeg' })).toBe('abc.jpg')
    expect(extensionForMime('image/jpeg')).toBe('jpg')
    expect(didEncodeAs({ blob: new Blob([], { type: 'image/png' }), requested: 'image/webp' })).toBe(false)
    expect(didEncodeAs({ blob: new Blob([], { type: 'image/webp' }), requested: 'image/webp' })).toBe(true)
  })
})

describe('paintFrame', () => {
  const bitmap = {} as ImageBitmap
  const record = () => {
    const calls: string[] = []
    const context = {
      fillStyle: '' as unknown,
      fillRect: () => void calls.push(`fill:${String(context.fillStyle)}`),
      drawImage: () => void calls.push('draw'),
    }
    return { calls, context }
  }
  const frame = { width: 10, height: 10, quality: 0.8 }

  it('JPEG: pinta o fundo de branco antes de desenhar, senão o alfa vira preto', () => {
    const { calls, context } = record()
    paintFrame({ context, bitmap, target: { ...frame, mime: 'image/jpeg' } })
    expect(calls).toEqual(['fill:#ffffff', 'draw'])
  })

  it('WebP: só desenha, preservando a transparência', () => {
    const { calls, context } = record()
    paintFrame({ context, bitmap, target: { ...frame, mime: 'image/webp' } })
    expect(calls).toEqual(['draw'])
  })
})

describe('photoMarkdown', () => {
  it('uma foto sem legenda não leva título', () => {
    expect(buildPhotosMarkdown([{ url: 'https://x.test/a.webp', alt: 'Varanda', caption: '' }])).toBe(
      '![Varanda](https://x.test/a.webp)',
    )
  })

  it('troca o delimitador do título conforme as aspas da legenda e tira colchetes do alt', () => {
    expect(formatImageTitle('Simples')).toBe(' "Simples"')
    expect(formatImageTitle('Ele disse "oi"')).toBe(` 'Ele disse "oi"'`)
    expect(formatImageTitle(`"a" e 'b'`)).toBe(' "\u201da\u201d e \'b\'"')
    expect(formatImageTitle('  ')).toBe('')
    expect(escapeImageAlt('a [b] c')).toBe('a b c')
  })

  it('uma foto com legenda vira figura no parser', () => {
    const markdown = buildPhotosMarkdown([{ url: 'https://x.test/a(1).webp', alt: 'Alt', caption: 'Diz "oi") ok' }])
    const [block] = parseMarkdown(markdown).children
    expect(block).toMatchObject({
      type: 'figure',
      image: { src: 'https://x.test/a%281%29.webp' },
      caption: 'Diz "oi") ok',
    })
  })

  it('duas ou mais fotos viram uma galeria na ordem da lista', () => {
    const markdown = buildPhotosMarkdown([
      { url: 'https://x.test/1.webp', alt: 'Um', caption: '' },
      { url: 'https://x.test/2.webp', alt: 'Dois', caption: 'Legenda' },
    ])
    const blocks = parseMarkdown(markdown).children
    expect(blocks).toHaveLength(1)
    expect(blocks[0]).toMatchObject({ type: 'gallery' })
  })

  it('cerca o bloco com linhas em branco', () => {
    const photo = [{ url: 'https://x.test/1.webp', alt: 'A', caption: '' }]
    const result = insertPhotosBlock({ value: 'antes\ndepois', start: 6, end: 6 }, photo)
    expect(result.value).toBe('antes\n\n![A](https://x.test/1.webp)\n\ndepois')
    expect(insertPhotosBlock({ value: '', start: 0, end: 0 }, photo).value).toBe('![A](https://x.test/1.webp)')
  })
})

describe('runWithConcurrency', () => {
  it('respeita o limite e devolve na ordem da lista', async () => {
    let inFlight = 0
    let peak = 0
    const results = await runWithConcurrency([30, 5, 20, 1], 2, async (delay) => {
      inFlight += 1
      peak = Math.max(peak, inFlight)
      await new Promise((resolve) => setTimeout(resolve, delay))
      inFlight -= 1
      return delay
    })
    expect(results).toEqual([30, 5, 20, 1])
    expect(peak).toBe(2)
  })
})
