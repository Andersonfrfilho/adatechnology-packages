/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Modelo de dados da comunidade: o que o público enxerga, o que o painel conta e o que o contrato
 * público nunca expõe. Casos de uso e rotas da comunidade chegam nas tasks seguintes.
 */

import { describe, expect, it } from 'bun:test'
import { randomUUID } from 'node:crypto'
import {
  COMMUNITY_REVISION_STATE,
  CONTENT_ERROR_CODES,
  POST_ORIGIN,
  POST_STATUS,
  type CommunityAuthorPort,
} from '@adatechnology/content-contracts'

import { createContentRoutes } from './http/routes'
import type { NewPostRow } from './schema/schema'
import { toPublicPost, toPublicPostSummary } from './shared/toContract'
import { buildTestModule } from './testing/buildTestModule'

const COMPANY = randomUUID()
const ACCOUNT = 'account-opaque-1'
const PAST = new Date('2026-11-01T12:00:00.000Z')

const PORT: CommunityAuthorPort = {
  resolveAuthor: async () => undefined,
  checkEligibility: async () => ({ eligible: false }),
}

let sequence = 0
function communityRow(overrides: Partial<NewPostRow> = {}): NewPostRow {
  sequence += 1
  return {
    companyId: COMPANY,
    slug: `comunidade-${sequence}`,
    shortId: `c${String(sequence).padStart(5, '0')}`,
    title: `Relato ${sequence}`,
    body: 'texto',
    origin: POST_ORIGIN.COMMUNITY,
    authorAccountId: ACCOUNT,
    authorDisplayName: 'Maria S.',
    authorReferenceMonth: '2026-10',
    reviewNote: 'nota interna',
    termsAcceptedAt: PAST,
    submittedAt: PAST,
    ...overrides,
  }
}

describe('posts da comunidade fora do público até a aprovação', () => {
  it('draft, pending_review e rejected não aparecem na lista nem por slug', async () => {
    const { module, store } = buildTestModule()
    const hidden = [POST_STATUS.DRAFT, POST_STATUS.PENDING_REVIEW, POST_STATUS.REJECTED]
    const rows = await Promise.all(
      hidden.map((status) => store.create(communityRow({ status, publishedAt: status === 'draft' ? null : PAST }))),
    )
    const visible = await store.create(communityRow({ status: POST_STATUS.PUBLISHED, publishedAt: PAST }))

    const list = await module.useCases.listPublishedPosts.execute({ companyId: COMPANY, origin: 'all' })
    expect(list.data.map((post) => post.id)).toEqual([visible.id])
    for (const row of rows) {
      await expect(
        module.useCases.getPublishedPostBySlug.execute({ companyId: COMPANY, slug: row.slug }),
      ).rejects.toMatchObject({ code: CONTENT_ERROR_CODES.POST_NOT_FOUND })
    }
    const bySlug = await module.useCases.getPublishedPostBySlug.execute({ companyId: COMPANY, slug: visible.slug })
    expect(bySlug.origin).toBe(POST_ORIGIN.COMMUNITY)
  })

  it('a lista pública padrão continua só com a equipe; community e all abrem a outra origem', async () => {
    const { module, store } = buildTestModule()
    const staff = await store.create({
      companyId: COMPANY,
      slug: 'equipe',
      shortId: 'e00001',
      title: 'Da equipe',
      status: POST_STATUS.PUBLISHED,
      publishedAt: PAST,
    })
    const community = await store.create(communityRow({ status: POST_STATUS.PUBLISHED, publishedAt: PAST }))
    const ids = async (origin?: 'staff' | 'community' | 'all') =>
      (await module.useCases.listPublishedPosts.execute({ companyId: COMPANY, ...(origin ? { origin } : {}) })).data
        .map((post) => post.id)
        .sort()

    expect(await ids()).toEqual([staff.id])
    expect(await ids('community')).toEqual([community.id])
    expect(await ids('all')).toEqual([staff.id, community.id].sort())
  })

  it('o painel lista só a equipe por padrão', async () => {
    const { module, store } = buildTestModule()
    await store.create(communityRow({ status: POST_STATUS.PENDING_REVIEW }))
    const staff = await module.useCases.createPost.execute({ companyId: COMPANY, input: { title: 'Da equipe' } })

    const fallback = await module.useCases.listPosts.execute({ companyId: COMPANY })
    expect(fallback.data.map((post) => post.id)).toEqual([staff.id])
    const all = await module.useCases.listPosts.execute({ companyId: COMPANY, origin: 'all' })
    expect(all.data).toHaveLength(2)
  })
})

describe('contrato público sem dado do autor', () => {
  it('expõe só origin e communityAuthor {displayName, referenceMonth}', async () => {
    const { store } = buildTestModule()
    const row = await store.create(
      communityRow({
        status: POST_STATUS.PUBLISHED,
        publishedAt: PAST,
        pendingRevision: {
          title: 'novo',
          excerpt: null,
          body: 'novo texto',
          state: COMMUNITY_REVISION_STATE.PENDING,
          submittedAt: PAST.toISOString(),
        },
      }),
    )
    for (const view of [toPublicPost(row), toPublicPostSummary(row)]) {
      const serialized = JSON.stringify(view)
      for (const forbidden of ['authorAccountId', 'reviewNote', 'pendingRevision', 'termsAcceptedAt', 'submittedAt']) {
        expect(serialized).not.toContain(forbidden)
      }
      expect(serialized).not.toContain(ACCOUNT)
      expect(serialized).not.toContain('nota interna')
      expect(serialized).not.toContain('novo texto')
      expect(view.origin).toBe(POST_ORIGIN.COMMUNITY)
      expect(view.communityAuthor).toEqual({ displayName: 'Maria S.', referenceMonth: '2026-10' })
    }
  })

  it('post da equipe tem communityAuthor nulo', async () => {
    const { store } = buildTestModule()
    const row = await store.create({
      companyId: COMPANY,
      slug: 'equipe',
      shortId: 'e00001',
      title: 'Da equipe',
      status: POST_STATUS.PUBLISHED,
      publishedAt: PAST,
    })
    expect(toPublicPostSummary(row)).toMatchObject({ origin: POST_ORIGIN.STAFF, communityAuthor: null })
  })
})

describe('contagem do painel', () => {
  it('pendingReview soma envios e revisões abertas; rejected à parte; abas da equipe não misturam', async () => {
    const { module, store } = buildTestModule()
    const revision = (state: 'pending' | 'rejected') => ({
      title: 't',
      excerpt: null,
      body: 'b',
      state,
      submittedAt: PAST.toISOString(),
    })
    await store.create(communityRow({ status: POST_STATUS.PENDING_REVIEW }))
    await store.create(
      communityRow({ status: POST_STATUS.PUBLISHED, publishedAt: PAST, pendingRevision: revision('pending') }),
    )
    await store.create(
      communityRow({ status: POST_STATUS.PUBLISHED, publishedAt: PAST, pendingRevision: revision('rejected') }),
    )
    await store.create(communityRow({ status: POST_STATUS.REJECTED }))
    await store.create(communityRow({ status: POST_STATUS.DRAFT }))

    expect(await module.useCases.countPosts.execute({ companyId: COMPANY })).toEqual({
      published: 0,
      scheduled: 0,
      draft: 0,
      archived: 0,
      templates: 0,
      pendingReview: 2,
      rejected: 1,
    })
  })
})

describe('contagem do painel por origem', () => {
  it('staff (padrão) e community separam; all soma as duas e bate com a lista', async () => {
    const { module, store } = buildTestModule()
    await store.create(communityRow({ origin: POST_ORIGIN.STAFF, status: POST_STATUS.PUBLISHED, publishedAt: PAST }))
    await store.create(
      communityRow({ origin: POST_ORIGIN.COMMUNITY, status: POST_STATUS.PUBLISHED, publishedAt: PAST }),
    )
    await store.create(
      communityRow({ origin: POST_ORIGIN.COMMUNITY, status: POST_STATUS.PUBLISHED, publishedAt: PAST }),
    )
    await store.create(communityRow({ origin: POST_ORIGIN.COMMUNITY, status: POST_STATUS.PENDING_REVIEW }))

    const count = async (origin?: 'staff' | 'community' | 'all') =>
      (await module.useCases.countPosts.execute({ companyId: COMPANY, ...(origin ? { origin } : {}) })).published
    expect(await count()).toBe(1)
    expect(await count('staff')).toBe(1)
    expect(await count('community')).toBe(2)
    expect(await count('all')).toBe(3)
    const listed = await module.useCases.listPosts.execute({ companyId: COMPANY, status: 'published', origin: 'all' })
    expect(listed.pagination.total).toBe(3)
    expect((await module.useCases.countPosts.execute({ companyId: COMPANY, origin: 'staff' })).pendingReview).toBe(1)
  })
})

describe('porta de autor da comunidade é opcional', () => {
  const operationIds = (withPort: boolean) => {
    const { module } = buildTestModule({
      config: { feed: { siteUrl: 'https://example.com', title: 'Novidades' } },
      imageStorage: { upload: async ({ key }) => ({ url: key, key }) },
      ...(withPort ? { communityAuthor: PORT } : {}),
    })
    return createContentRoutes({ module, publicCompanyResolver: { resolve: async () => undefined } }).map(
      (route) => `${route.method} ${route.path} ${route.operationId}`,
    )
  }

  const EXISTING_ROUTES = [
    'GET /posts listPosts',
    'POST /posts createPost',
    'GET /posts/tags listPostTags',
    'GET /posts/counts countPosts',
    'GET /recurrences listRecurrences',
    'POST /recurrences createRecurrence',
    'PATCH /recurrences/:id updateRecurrence',
    'DELETE /recurrences/:id removeRecurrence',
    'POST /posts/cover-images uploadPostCoverImage',
    'POST /posts/images uploadPostImage',
    'GET /posts/:id getPost',
    'PATCH /posts/:id updatePost',
    'DELETE /posts/:id archivePost',
    'POST /posts/:id/publish publishPost',
    'POST /posts/:id/unpublish unpublishPost',
    'POST /posts/:id/republish republishPost',
    'POST /posts/:id/save-as-template savePostAsTemplate',
    'POST /posts/:id/from-template createPostFromTemplate',
    'GET /public/posts listPublishedPosts',
    'GET /public/posts/:slug getPublishedPost',
    'GET /public/tags listPublishedTags',
    'GET /public/feed.xml getRssFeed',
    'GET /public/atom.xml getAtomFeed',
    'GET /public/sitemap-entries listSitemapEntries',
  ]

  it('sem a porta, a tabela de rotas é a de antes e não há use case de comunidade', () => {
    expect(operationIds(false)).toEqual(EXISTING_ROUTES)
    const { module } = buildTestModule()
    expect((module.useCases as Record<string, unknown>).createCommunityPost).toBeUndefined()
  })

  it('com a porta, as rotas existentes seguem iguais e as da comunidade vêm depois', () => {
    const withPort = operationIds(true)
    expect(withPort.filter((route) => EXISTING_ROUTES.includes(route))).toEqual(EXISTING_ROUTES)
    expect(withPort.length).toBeGreaterThan(EXISTING_ROUTES.length)
  })
})
