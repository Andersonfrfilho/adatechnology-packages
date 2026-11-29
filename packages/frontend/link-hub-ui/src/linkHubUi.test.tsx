/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'
import type { PublicHubLink } from '@adatechnology/link-hub-contracts'
import { renderToStaticMarkup } from 'react-dom/server'

import { draftToInput, EMPTY_LINK_DRAFT, validateLinkDraft } from './lib/linkDraft'
import { moveItem } from './lib/moveItem'
import { linkHubPublicLabelsFor } from './locales/publicLabels'
import { LinkHubHeader, LinkHubPage } from './public/LinkHubPage'

const LINKS: PublicHubLink[] = [
  { id: 'a', title: 'Reservas', subtitle: 'Hospedagem', url: '/reservar', icon: 'calendar', isHighlighted: true },
  { id: 'b', title: 'Airbnb', url: 'https://www.airbnb.com/rooms/1', icon: 'airbnb', isHighlighted: false },
]

describe('LinkHubPage', () => {
  it('renders the header, highlight, brand chip and external link attributes', () => {
    const html = renderToStaticMarkup(
      <LinkHubPage links={LINKS} locale="en" header={<LinkHubHeader name="Pousada" tagline="No campo" />} />,
    )
    expect(html).toContain('<h1 class="alh-header-name">Pousada</h1>')
    expect(html).toContain('alh-link alh-link--highlighted')
    expect(html).toContain('href="/reservar"')
    expect(html).toContain('target="_blank" rel="noopener noreferrer"')
    expect(html).toContain('opens in a new tab')
    expect(html).toContain('--alh-chip-bg:#FF5A5F')
  })

  it('uses the host router for site paths only', () => {
    const html = renderToStaticMarkup(
      <LinkHubPage links={LINKS} renderLink={({ href, children }) => <span data-router={href}>{children}</span>} />,
    )
    expect(html).toContain('data-router="/reservar"')
    expect(html).toContain('href="https://www.airbnb.com/rooms/1"')
  })

  it('shows the empty text in the visitor language', () => {
    expect(renderToStaticMarkup(<LinkHubPage links={[]} locale="es" />)).toContain('Todavía no hay enlaces.')
    expect(linkHubPublicLabelsFor('zh-CN').listLabel).toBe('链接')
    expect(linkHubPublicLabelsFor('fr').listLabel).toBe('Links')
  })
})

describe('panel helpers', () => {
  it('moves an item and ignores out-of-range moves', () => {
    expect(moveItem({ items: [1, 2, 3], from: 0, to: 2 })).toEqual([2, 3, 1])
    expect(moveItem({ items: [1, 2, 3], from: 0, to: 5 })).toEqual([1, 2, 3])
  })

  it('validates the draft and drops empty translations', () => {
    expect(validateLinkDraft(EMPTY_LINK_DRAFT)).toEqual({ title: 'required', url: 'required' })
    expect(validateLinkDraft({ ...EMPTY_LINK_DRAFT, title: 'x', url: 'javascript:1' })).toEqual({ url: 'invalid' })
    const input = draftToInput({
      ...EMPTY_LINK_DRAFT,
      title: ' Site ',
      url: '/',
      translations: { en: { title: ' ' }, es: { title: 'Sitio' } },
    })
    expect(input).toMatchObject({ title: 'Site', subtitle: '', translations: { es: { title: 'Sitio' } } })
  })
})
