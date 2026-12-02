/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import { collectImageSources } from './collectImageSources'
import { parseMarkdown } from './parseMarkdown'

const collect = (markdown: string): string[] => collectImageSources(parseMarkdown(markdown))

describe('collectImageSources', () => {
  it('imagem inline no meio do texto', () => {
    expect(collect('veja ![a](https://cdn.example/1.png) aqui')).toEqual(['https://cdn.example/1.png'])
  })

  it('figura (imagem sozinha com título)', () => {
    expect(collect('![a](https://cdn.example/2.png "legenda")')).toEqual(['https://cdn.example/2.png'])
  })

  it('galeria (duas ou mais imagens no mesmo parágrafo)', () => {
    expect(collect('![a](https://cdn.example/3.png) ![b](https://cdn.example/4.png)')).toEqual([
      'https://cdn.example/3.png',
      'https://cdn.example/4.png',
    ])
  })

  it('conta inline, figura e galeria juntas, também dentro de citação e lista', () => {
    const markdown = [
      'texto ![a](https://cdn.example/1.png) fim',
      '![b](https://cdn.example/2.png "legenda")',
      '![c](https://cdn.example/3.png) ![d](https://cdn.example/4.png)',
      '> ![e](https://cdn.example/5.png "citada")',
      '- item ![f](https://cdn.example/6.png) texto',
    ].join('\n\n')
    expect(collect(markdown)).toHaveLength(6)
  })

  it('sem imagem, lista vazia; imagem com endereço inseguro não é imagem', () => {
    expect(collect('só texto')).toEqual([])
    expect(collect('![x](javascript:alert(1))')).toEqual([])
  })
})
