/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Sem navegador aqui: garante que o bloco de alvos de toque existe e cobre cada controle pequeno.
 */

import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8')
const TOUCH_QUERY = '@media (pointer: coarse), (max-width: 600px) {'
const touchBlock = css.slice(css.lastIndexOf(TOUCH_QUERY))

describe('alvos de toque de 44 px', () => {
  it('o bloco é o último do arquivo, para vencer as regras de base', () => {
    expect(css.lastIndexOf(TOUCH_QUERY)).toBeGreaterThan(css.indexOf('.adc-button--compact {'))
  })

  it.each(['.adc-button--icon', '.adc-button--compact', '.adc-tag-toggle', '.adc-sort', '.adc-checkbox::after'])(
    '%s é coberto',
    (selector) => {
      expect(touchBlock).toContain(selector)
    },
  )

  it('usa 2.75rem (44 px) e a caixa de marcar segue com 1.25rem de desenho', () => {
    expect(touchBlock).toContain('min-height: 2.75rem')
    expect(css).toMatch(/\.adc-checkbox \{[^}]*width: 1\.25rem;[^}]*height: 1\.25rem;/)
    expect(touchBlock).toContain('inset: -0.75rem')
  })
})
