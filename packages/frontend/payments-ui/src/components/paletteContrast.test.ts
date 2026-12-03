/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Contraste medido dos tokens da prévia: texto de pílula depois da mistura de 75% e a borda da
 * caixa de seleção (incluindo a desabilitada) contra a superfície.
 */

import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'

type Rgb = readonly [number, number, number]

const preview = readFileSync(new URL('../../preview/preview.css', import.meta.url), 'utf8')
const PILL_TOKENS = ['accent', 'success', 'warning', 'danger', 'refunded', 'chargeback', 'muted'] as const
const MINIMUM_TEXT_CONTRAST = 4.5
const MINIMUM_COMPONENT_CONTRAST = 3

function parseHex(hex: string): Rgb {
  const value = hex.replace('#', '')
  return [0, 2, 4].map((start) => Number.parseInt(value.slice(start, start + 2), 16)) as unknown as Rgb
}

function mix(first: Rgb, firstShare: number, second: Rgb): Rgb {
  return first.map((channel, index) => channel * firstShare + (second[index] ?? 0) * (1 - firstShare)) as unknown as Rgb
}

function luminance(color: Rgb): number {
  const [red, green, blue] = color.map((channel) => {
    const unit = channel / 255
    return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4
  }) as unknown as Rgb
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(first: Rgb, second: Rgb): number {
  const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [number, number]
  return (lighter + 0.05) / (darker + 0.05)
}

function readThemes(): ReadonlyMap<string, Readonly<Record<string, Rgb>>> {
  const themes = new Map<string, Record<string, Rgb>>()
  for (const [, selector, body] of preview.matchAll(/(:root|\[data-theme='[a-z]+'\])\s*\{([^}]*)\}/g)) {
    const tokens: Record<string, Rgb> = {}
    for (const [, name, hex] of (body ?? '').matchAll(/--apy-([a-z-]+):\s*(#[0-9a-f]{6})/gi)) {
      if (name && hex) tokens[name] = parseHex(hex)
    }
    themes.set(selector ?? '', tokens)
  }
  return themes
}

const themes = readThemes()
const rootTokens = themes.get(':root') ?? {}

describe('contraste dos tokens da prévia', () => {
  it('lê os três temas da prévia', () => {
    expect([...themes.keys()]).toEqual([':root', "[data-theme='verde']", "[data-theme='escuro']"])
  })

  for (const [selector, overrides] of themes) {
    const tokens = { ...rootTokens, ...overrides }
    const surface = tokens['surface'] as Rgb
    const text = tokens['text'] as Rgb

    it(`${selector}: texto de pílula (mistura de 75%) tem pelo menos 4,5:1 sobre o fundo da pílula`, () => {
      for (const name of PILL_TOKENS) {
        const color = tokens[name] as Rgb
        const ratio = contrast(mix(color, 0.75, text), mix(color, 0.12, surface))
        expect(`${name} ${ratio >= MINIMUM_TEXT_CONTRAST}`).toBe(`${name} true`)
      }
    })

    it(`${selector}: borda da caixa de seleção tem pelo menos 3:1 sobre a superfície`, () => {
      expect(contrast(tokens['muted'] as Rgb, surface)).toBeGreaterThanOrEqual(MINIMUM_COMPONENT_CONTRAST)
    })
  }
})
