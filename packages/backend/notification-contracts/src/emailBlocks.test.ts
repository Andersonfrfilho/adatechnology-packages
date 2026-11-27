/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import {
  readableTextOn,
  renderEmailButton,
  renderEmailPill,
  renderEmailRawLink,
  renderEmailSummaryCard,
  renderEmailTable,
  renderEmailTextLinks,
  safeHttpUrl,
} from './emailBlocks'

const HOSTILE = '<script>alert(1)</script><img src=x onerror=alert(1)>"&'

describe('readableTextOn', () => {
  it('usa branco em cor escura e quase preto em cor clara', () => {
    expect(readableTextOn('#2f5d4a')).toBe('#ffffff')
    expect(readableTextOn('#f5d142')).toBe('#16231d')
  })
})

describe('safeHttpUrl', () => {
  it('aceita só http e https', () => {
    expect(safeHttpUrl('https://x.test/a')).toBe('https://x.test/a')
    expect(safeHttpUrl('javascript:alert(1)')).toBeUndefined()
    expect(safeHttpUrl(undefined)).toBeUndefined()
  })
})

describe('renderEmailButton', () => {
  it('traz o fallback VML, escapa o rótulo e o endereço', () => {
    const html = renderEmailButton({ label: HOSTILE, url: 'https://x.test/a?b=1&c=2', color: '#2f5d4a' })
    expect(html).toContain('<v:roundrect')
    expect(html).toContain('<w:anchorlock/>')
    expect(html).toContain('href="https://x.test/a?b=1&amp;c=2"')
    expect(html).not.toContain('<script')
    expect(html).not.toMatch(/<img[^>]*onerror/i)
    expect(html).not.toMatch(/var\(|display:\s*(flex|grid)/)
  })

  it('não gera botão para endereço que não é http(s)', () => {
    expect(renderEmailButton({ label: 'Ir', url: 'javascript:alert(1)', color: '#2f5d4a' })).toBe('')
  })
})

describe('renderEmailSummaryCard', () => {
  it('mostra linhas, código em monoespaçado, valor riscado e a pílula, tudo escapado', () => {
    const html = renderEmailSummaryCard({
      title: 'Resumo',
      accentColor: '#2f5d4a',
      pill: { label: 'Confirmada', tone: 'success' },
      rows: [
        { icon: '🧾', label: 'Reserva', value: 'RES-1', isCode: true },
        { icon: '📅', label: 'Antes', value: HOSTILE, isStruck: true },
      ],
    })
    expect(html).toContain('Courier New')
    expect(html).toContain('line-through')
    expect(html).toContain('Confirmada')
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toContain('<script')
  })
})

describe('renderEmailTable', () => {
  it('escapa as células e avisa quando não há linhas', () => {
    expect(renderEmailTable({ columns: ['A'], rows: [[HOSTILE]], emptyText: 'Nenhuma.' })).toContain('&lt;script&gt;')
    expect(renderEmailTable({ columns: ['A'], rows: [], emptyText: 'Nenhuma.' })).toContain('Nenhuma.')
  })
})

describe('links', () => {
  it('descarta o link inseguro e escapa o rótulo', () => {
    const html = renderEmailTextLinks({ links: [{ label: HOSTILE, url: 'https://x.test' }, { label: 'x', url: 'javascript:1' }], color: '#2f5d4a' })
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toContain('javascript:')
    expect(renderEmailTextLinks({ links: [], color: '#2f5d4a' })).toBe('')
    expect(renderEmailRawLink({ url: 'https://x.test/?a=1&b=2', caption: 'Copie:' })).toContain('a=1&amp;b=2')
  })
})

describe('renderEmailPill', () => {
  it('escapa o texto', () => {
    expect(renderEmailPill({ label: HOSTILE, tone: 'danger' })).toContain('&lt;script&gt;')
  })
})
