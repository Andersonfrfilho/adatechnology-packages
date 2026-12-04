/**
 * Copyright (c) 2026 Ada Technology. All rights reserved.
 *
 * This source code is proprietary and confidential. Unauthorized copying,
 * modification, distribution, or use of this file, via any medium, is
 * strictly prohibited without prior written permission from Ada Technology.
 */

import { describe, expect, it } from 'bun:test'

import { resolveAvatarSrc } from './widget.avatar'
import { DEFAULT_LOCALE_CODE, resolveLocale } from './widget.locale'
import { resolveInitialSession } from './widget.session'

describe('resolveLocale', () => {
  it('usa portugues quando ausente ou desconhecido', () => {
    expect(resolveLocale(null).code).toBe(DEFAULT_LOCALE_CODE)
    expect(resolveLocale('fr').code).toBe(DEFAULT_LOCALE_CODE)
    expect(resolveLocale('toString').code).toBe(DEFAULT_LOCALE_CODE)
    expect(resolveLocale('').texts.launcher.open).toBe('Falar com a Ada')
  })

  it('escolhe os idiomas suportados', () => {
    expect(resolveLocale('en').texts.composer.send).toBe('Send message')
    expect(resolveLocale('es').texts.transcript.today).toBe('hoy')
    expect(resolveLocale('zh-CN').code).toBe('zh-CN')
  })

  it('traz as mesmas chaves em todos os idiomas', () => {
    const shape = (value: unknown): unknown =>
      typeof value === 'object' && value !== null
        ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]))
        : typeof value

    const reference = shape(resolveLocale('pt-BR').texts)
    for (const code of ['en', 'es', 'zh-CN']) expect(shape(resolveLocale(code).texts)).toEqual(reference)
  })
})

describe('resolveAvatarSrc', () => {
  it('aceita http(s) e caminho relativo', () => {
    expect(resolveAvatarSrc('https://cdn.exemplo.com/logo.png')).toBe('https://cdn.exemplo.com/logo.png')
    expect(resolveAvatarSrc('http://exemplo.com/logo.png')).toBe('http://exemplo.com/logo.png')
    expect(resolveAvatarSrc('/assets/logo.svg')).toBe('/assets/logo.svg')
    expect(resolveAvatarSrc('logo.svg')).toBe('logo.svg')
  })

  it('ignora o que nao e http(s) nem relativo', () => {
    expect(resolveAvatarSrc('javascript:alert(1)')).toBeUndefined()
    expect(resolveAvatarSrc('data:image/svg+xml,<svg/>')).toBeUndefined()
    expect(resolveAvatarSrc('//outro-host.com/logo.png')).toBeUndefined()
    expect(resolveAvatarSrc('ftp://exemplo.com/logo.png')).toBeUndefined()
    expect(resolveAvatarSrc('')).toBeUndefined()
    expect(resolveAvatarSrc(null)).toBeUndefined()
  })
})

describe('resolveInitialSession', () => {
  it('o atributo vence o valor guardado na aba e fica fixo', () => {
    expect(resolveInitialSession('host-session', 'stored')).toEqual({ sessionId: 'host-session', isFixed: true })
  })

  it('sem atributo usa o valor da aba, ou nenhum', () => {
    expect(resolveInitialSession(null, 'stored')).toEqual({ sessionId: 'stored', isFixed: false })
    expect(resolveInitialSession('  ', null)).toEqual({ sessionId: '', isFixed: false })
  })
})
