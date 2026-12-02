/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { describe, expect, it } from 'bun:test'

import { CONTENT_RATE_LIMITED_OPERATIONS } from './http/rateLimitedOperations.constant'
import { createContentRoutes } from './http/routes'
import { contentOpenApiPaths } from './openapi'
import { buildTestModule } from './testing/buildTestModule'

const { module } = buildTestModule({
  config: { feed: { siteUrl: 'https://example.com', title: 'Blog' } },
  imageStorage: { upload: async ({ key }) => ({ url: key, key }) },
  communityAuthor: { resolveAuthor: async () => undefined, checkEligibility: async () => ({ eligible: false }) },
})
const routes = createContentRoutes({ module, publicCompanyResolver: { resolve: async () => undefined } })

describe('contentOpenApiPaths', () => {
  it('documenta TODA rota da tabela', () => {
    const paths = contentOpenApiPaths({ routes, basePath: '/v1' })
    for (const route of routes) {
      const openApiPath = `/v1${route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}')}`
      const operation = (paths[openApiPath] as Record<string, { operationId: string }> | undefined)?.[
        route.method.toLowerCase()
      ]
      expect(operation?.operationId).toBe(route.operationId)
    }
  })

  it('lista POST /posts/images com o operationId uploadPostImage', () => {
    const paths = contentOpenApiPaths({ routes, basePath: '/v1' })
    expect((paths['/v1/posts/images'] as Record<string, { operationId: string }> | undefined)?.post?.operationId).toBe(
      'uploadPostImage',
    )
  })

  it('operationIds são únicos e a tag é content', () => {
    const ids = routes.map((route) => route.operationId)
    expect(new Set(ids).size).toBe(ids.length)
    const paths = contentOpenApiPaths({ routes })
    expect((paths['/posts'] as Record<string, { tags: string[] }>).get?.tags).toEqual(['content'])
  })

  it('rotas fixas vêm antes das com parâmetro (`/posts/tags` antes de `/posts/:id`)', () => {
    const paths = routes.map((route) => route.path)
    expect(paths.indexOf('/posts/tags')).toBeLessThan(paths.indexOf('/posts/:id'))
    expect(paths.indexOf('/posts/cover-images')).toBeLessThan(paths.indexOf('/posts/:id'))
    expect(paths.indexOf('/posts/images')).toBeLessThan(paths.indexOf('/posts/:id'))
    expect(paths.indexOf('/posts/counts')).toBeLessThan(paths.indexOf('/posts/:id'))
  })

  it('o módulo completo (comunidade + storage + feed) tem todo operationId no documento', () => {
    const paths = contentOpenApiPaths({ routes })
    const documented = new Set(
      Object.values(paths).flatMap((operations) =>
        Object.values(operations as Record<string, { operationId: string }>).map((operation) => operation.operationId),
      ),
    )
    const operationIds = routes.map((route) => route.operationId)
    for (const operationId of [...CONTENT_RATE_LIMITED_OPERATIONS, 'moderateCommunityPostsInBulk', 'getRssFeed']) {
      expect(operationIds).toContain(operationId)
    }
    for (const operationId of operationIds) expect(documented.has(operationId)).toBe(true)
  })

  it('rotas de comunidade dizem no resumo que exigem a sessão do hóspede', () => {
    const community = routes.filter((route) => route.path.startsWith('/community/'))
    expect(community.length).toBeGreaterThan(0)
    for (const route of community) expect(route.summary).toContain('CommunityAuthorPort')
  })

  it('moderação sobe antes de `/posts/:id`', () => {
    const paths = routes.map((route) => route.path)
    expect(paths.indexOf('/posts/moderation')).toBeLessThan(paths.indexOf('/posts/:id'))
  })
})
