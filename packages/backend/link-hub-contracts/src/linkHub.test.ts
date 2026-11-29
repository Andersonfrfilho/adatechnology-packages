/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import { createLinkSchema, isSafeLinkUrl, localizeLink, type HubLink } from './index'

const LINK: HubLink = {
  id: '00000000-0000-4000-8000-000000000001',
  title: 'Reservas',
  subtitle: 'Hospedagem e day use',
  url: '/reservar',
  icon: 'calendar',
  isEnabled: true,
  isHighlighted: true,
  sortOrder: 0,
  translations: { en: { title: 'Bookings' }, 'zh-CN': { title: '预订', subtitle: '' } },
  clicks: { total: 0, last30Days: 0 },
  createdAt: '2026-11-29T00:00:00.000Z',
  updatedAt: '2026-11-29T00:00:00.000Z',
}

describe('isSafeLinkUrl', () => {
  it('accepts web, mail, phone and site paths', () => {
    for (const url of ['https://wa.me/5511999999999', 'http://a.com', 'mailto:a@b.com', 'tel:+5511', '/cardapio'])
      expect(isSafeLinkUrl(url)).toBe(true)
  })
  it('refuses script, data, protocol-relative and blank', () => {
    for (const url of ['javascript:alert(1)', 'data:text/html,x', '//evil.com', '/\\evil.com', '', 'https://', 'a b'])
      expect(isSafeLinkUrl(url)).toBe(false)
  })
})

describe('localizeLink', () => {
  it('uses the exact locale, then the language, then the base text', () => {
    expect(localizeLink({ link: LINK, locale: 'en' }).title).toBe('Bookings')
    expect(localizeLink({ link: LINK, locale: 'en-US' }).title).toBe('Bookings')
    expect(localizeLink({ link: LINK, locale: 'es' }).title).toBe('Reservas')
    expect(localizeLink({ link: LINK }).subtitle).toBe('Hospedagem e day use')
  })
  it('falls back when the translated text is empty', () => {
    expect(localizeLink({ link: LINK, locale: 'zh-CN' })).toMatchObject({
      title: '预订',
      subtitle: 'Hospedagem e day use',
    })
  })
})

describe('createLinkSchema', () => {
  it('applies defaults and rejects an unsafe URL', () => {
    expect(createLinkSchema.parse({ title: 'Site', url: '/' })).toMatchObject({ icon: 'link', isEnabled: true })
    expect(createLinkSchema.safeParse({ title: 'x', url: 'javascript:alert(1)' }).success).toBe(false)
  })
})
