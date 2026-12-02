/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Aba de origem, selo de hóspede e denúncia na parte pública.
 */

import { describe, expect, it } from 'bun:test'
import type { PublicPost, PublicPostSummary } from '@adatechnology/content-contracts'
import { renderToStaticMarkup } from 'react-dom/server'

import { formatReferenceMonth, reportErrorMessageKey } from '../lib/communityAuthor'
import { parsePublicOriginTab, serializePublicListState } from '../lib/listUrlState'
import { ContentProvider } from '../providers/ContentProvider'
import type { ContentPublicApi } from '../providers/types'
import { PostCard } from './PostCard'
import { PostListPage } from './PostListPage'
import { PublicOriginTabs } from './PublicOriginTabs'
import { ReportPostControl } from './ReportPostControl'
import { ReportPostDialog } from './ReportPostDialog'

const staffPost: PublicPostSummary = {
  id: 'p1',
  slug: 'ola',
  shortId: 'a',
  tagLabels: {},
  title: 'Olá',
  excerpt: 'Resumo',
  coverImageUrl: null,
  coverImageAlt: null,
  tags: ['dicas'],
  publishedAt: '2026-11-20T12:00:00.000Z',
  updatedAt: '2026-11-20T12:00:00.000Z',
  authorName: null,
  seoTitle: null,
  seoDescription: null,
  canonicalUrl: null,
  readingTimeMinutes: 4,
  origin: 'staff',
  communityAuthor: null,
}
const guestPost: PublicPostSummary = {
  ...staffPost,
  origin: 'community',
  communityAuthor: { displayName: 'Maria S.', referenceMonth: '2026-03' },
}

const STAFF_CARD_HTML =
  '<article class="adc-card"><div class="adc-card-body"><h2 class="adc-card-title"><a href="/b" class="adc-card-link">Olá</a></h2><p class="adc-meta"><time dateTime="2026-11-20T12:00:00.000Z">November 20, 2026</time><span aria-hidden="true"> · </span>4 min read</p><p class="adc-card-excerpt">Resumo</p><ul class="adc-tag-list"><li class="adc-tag">Dicas</li></ul><span class="adc-card-more" aria-hidden="true">Read more</span></div></article>'

const publicApi = (extra: Partial<ContentPublicApi> = {}): ContentPublicApi => ({
  listPublishedPosts: async () => ({ data: [], pagination: { page: 1, pageSize: 10, total: 0, totalPages: 0 } }),
  getPublishedPost: async (): Promise<PublicPost | undefined> => undefined,
  ...extra,
})

describe('cartão de hóspede', () => {
  it('post da equipe sai idêntico ao de antes', () => {
    const html = renderToStaticMarkup(
      <ContentProvider locale="en">
        <PostCard post={staffPost} href="/b" />
      </ContentProvider>,
    )
    expect(html).toBe(STAFF_CARD_HTML)
  })

  it('post de hóspede mostra selo, nome e mês da estadia no idioma da tela', () => {
    const html = renderToStaticMarkup(
      <ContentProvider>
        <PostCard post={guestPost} href="/b" />
      </ContentProvider>,
    )
    expect(html).toContain('Hóspede')
    expect(html).toContain('por Maria S.')
    expect(html).toContain('Estadia em março de 2026')
    const en = renderToStaticMarkup(
      <ContentProvider locale="en">
        <PostCard post={guestPost} href="/b" />
      </ContentProvider>,
    )
    expect(en).toContain('Guest')
    expect(en).toContain('Stay in March 2026')
  })
})

describe('abas de origem', () => {
  it('nav com um link por origem e aria-current na ativa, sem papel de aba', () => {
    const html = renderToStaticMarkup(
      <ContentProvider>
        <PublicOriginTabs
          active="hospedes"
          getTabHref={(origin) => (origin === 'casa' ? '/blog' : '/blog?origem=hospedes')}
        />
      </ContentProvider>,
    )
    expect(html).toMatch(/^<nav[^>]*aria-label=/)
    expect(html).not.toContain('role="tab')
    expect(html).not.toContain('aria-selected')
    expect(html).toContain('href="/blog"')
    expect(html).toMatch(
      /href="\/blog\?origem=hospedes"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/blog\?origem=hospedes"/,
    )
    expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    expect(html).toContain('Da casa')
    expect(html).toContain('Dos hóspedes')
  })

  it('estado na URL: casa e página 1 ficam de fora, e a leitura tolera lixo', () => {
    expect(serializePublicListState({ origin: 'casa', page: 1 })).toBe('')
    expect(serializePublicListState({ origin: 'hospedes', page: 1 })).toBe('origem=hospedes')
    expect(serializePublicListState({ origin: 'hospedes', page: 3, tag: 'dicas' })).toBe(
      'origem=hospedes&tag=dicas&page=3',
    )
    expect(parsePublicOriginTab('?origem=hospedes')).toBe('hospedes')
    expect(parsePublicOriginTab('?origem=xyz')).toBe('casa')
    expect(parsePublicOriginTab('')).toBe('casa')
  })
})

describe('lista pública', () => {
  const page = (api: ContentPublicApi, origin?: 'hospedes') =>
    renderToStaticMarkup(
      <ContentProvider publicApi={api}>
        <PostListPage
          getPostHref={(slug) => `/blog/${slug}`}
          getListHref={() => '/blog'}
          {...(origin ? { origin } : {})}
        />
      </ContentProvider>,
    )

  it('sem isCommunityEnabled não há abas', () => {
    expect(page(publicApi())).not.toContain('adc-origin-tabs')
  })

  it('com isCommunityEnabled as abas aparecem', () => {
    expect(page(publicApi({ isCommunityEnabled: true }), 'hospedes')).toContain('adc-origin-tabs')
  })
})

describe('denúncia', () => {
  it('botão só existe quando o host implementa reportPost', () => {
    const withReport = renderToStaticMarkup(
      <ContentProvider publicApi={publicApi({ reportPost: async () => undefined })}>
        <ReportPostControl postId="p1" />
      </ContentProvider>,
    )
    expect(withReport).toContain('Denunciar')
    const without = renderToStaticMarkup(
      <ContentProvider publicApi={publicApi()}>
        <ReportPostControl postId="p1" />
      </ContentProvider>,
    )
    expect(without).toBe('')
  })

  it('janela tem rótulo, contador e limite de 300', () => {
    const html = renderToStaticMarkup(
      <ContentProvider>
        <ReportPostDialog
          postId="p1"
          onReport={async () => undefined}
          onSent={() => undefined}
          onClose={() => undefined}
        />
      </ContentProvider>,
    )
    expect(html).toContain('role="dialog"')
    expect(html).toContain('Motivo da denúncia')
    expect(html).toContain('maxLength="300"')
    expect(html).toContain('0 de 300')
  })

  it('erro vira mensagem: 429, post sumido e genérico', () => {
    expect(reportErrorMessageKey({ statusCode: 429 })).toBe('reportTooMany')
    expect(reportErrorMessageKey({ status: 429 })).toBe('reportTooMany')
    expect(reportErrorMessageKey({ code: 'CONTENT_POST_NOT_FOUND' })).toBe('reportNotFound')
    expect(reportErrorMessageKey(new Error('x'))).toBe('reportError')
    expect(reportErrorMessageKey(undefined)).toBe('reportError')
  })
})

describe('mês da estadia', () => {
  it('formata YYYY-MM e ignora formato inesperado', () => {
    expect(formatReferenceMonth('2026-03', 'pt-BR')).toBe('março de 2026')
    expect(formatReferenceMonth('2026-13', 'pt-BR')).toBe('')
    expect(formatReferenceMonth(null, 'en')).toBe('')
  })
})
