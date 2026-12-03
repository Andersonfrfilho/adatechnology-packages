/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Rotas da comunidade, moderação e denúncia sobre o adaptador fetch: sessão e elegibilidade em toda
 * rota `/community/*`, `no-store`, escopo de admin, filtro de origem e ordem de registro.
 */

import { describe, expect, it } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { createModuleFetchRouter } from '@adatechnology/module-http/fetch'
import type { AuthContextResolverPort } from '@adatechnology/module-http'
import type { CommunityAuthorPort, CommunityEligibility } from '@adatechnology/content-contracts'

import { buildTestModule } from '../testing/buildTestModule'
import { CONTENT_RATE_LIMITED_OPERATIONS } from './rateLimitedOperations.constant'
import { createContentRoutes } from './routes'

const COMPANY = randomUUID()
const NO_STORE = 'no-store'

function setup() {
  let identity: { companyId: string; accountId: string; defaultDisplayName: string } | undefined = {
    companyId: COMPANY,
    accountId: 'account-a',
    defaultDisplayName: 'Maria S.',
  }
  let eligibility: CommunityEligibility = { eligible: true }
  const communityAuthor: CommunityAuthorPort = {
    resolveAuthor: async () => identity,
    checkEligibility: async () => eligibility,
  }
  const built = buildTestModule({
    communityAuthor,
    imageStorage: { upload: async ({ key }) => ({ key, url: `https://cdn.test/${key}` }) },
    config: { feed: { siteUrl: 'https://example.com', title: 'Blog' } },
  })
  const authResolver: AuthContextResolverPort = {
    async resolve({ headers }) {
      return headers['x-staff']
        ? { companyId: COMPANY, userId: headers['x-staff'], scopes: ['content:admin'] }
        : undefined
    },
  }
  const routes = createContentRoutes({
    module: built.module,
    publicCompanyResolver: { resolve: async () => COMPANY },
  })
  const router = createModuleFetchRouter({ routes, basePath: '/v1', authResolver })
  const call = (path: string, init: RequestInit & { staff?: boolean } = {}) =>
    router.handle(
      new Request(`http://localhost/v1${path}`, {
        ...init,
        headers: { 'content-type': 'application/json', ...(init.staff ? { 'x-staff': 'staff-1' } : {}) },
      }),
    )
  return {
    ...built,
    routes,
    call,
    anonymous: () => void (identity = undefined),
    ineligible: () => void (eligibility = { eligible: false }),
  }
}

const jsonOf = async <T>(response: Response): Promise<T> => (await response.json()) as T

// O corpo é validado antes do handler: precisa ser válido para a requisição chegar à checagem de sessão.
const VALID_BODIES: Record<string, string> = {
  createCommunityPost: JSON.stringify({ title: 'Relato', body: 'texto' }),
  updateOwnCommunityPost: JSON.stringify({ title: 'Novo' }),
  submitCommunityPost: JSON.stringify({ termsAccepted: true }),
}
const SESSION_ONLY_OPERATIONS = [
  'listOwnCommunityPosts',
  'getOwnCommunityPost',
  'deleteOwnCommunityPost',
  'getCommunityGuestSettings',
]
const bodyFor = (operationId: string): string => VALID_BODIES[operationId] ?? ''

describe('rotas /community/*', () => {
  const ID = randomUUID()
  const BODY = JSON.stringify({ title: 'Relato', body: 'texto' })

  it('sem sessão é 401 e sem elegibilidade é 403, em TODA rota da comunidade', async () => {
    for (const mode of ['anonymous', 'ineligible'] as const) {
      const context = setup()
      context[mode]()
      const communityRoutes = context.routes.filter((route) => route.path.startsWith('/community/'))
      expect(communityRoutes.length).toBe(8)
      for (const route of communityRoutes) {
        const path = route.path.replace(':id', ID)
        const response = await context.call(path, {
          method: route.method,
          ...(route.method === 'POST' || route.method === 'PATCH' ? { body: bodyFor(route.operationId) } : {}),
        })
        // Ler, listar e excluir o que já é do autor só exige a sessão: quem perdeu a elegibilidade ainda o faz.
        const isSessionOnly = SESSION_ONLY_OPERATIONS.includes(route.operationId)
        const expected = mode === 'anonymous' ? 401 : isSessionOnly ? undefined : 403
        if (expected) expect([route.operationId, response.status]).toEqual([route.operationId, expected])
        else expect([route.operationId, response.status === 403]).toEqual([route.operationId, false])
      }
    }
  })

  it('cria, lê, edita, envia e exclui o próprio post, sempre com no-store', async () => {
    const { call } = setup()
    const created = await call('/community/posts', { method: 'POST', body: BODY })
    expect([created.status, created.headers.get('cache-control')]).toEqual([201, NO_STORE])
    const { data } = await jsonOf<{ data: { id: string } }>(created)

    const read = await call(`/community/posts/${data.id}`)
    expect([read.status, read.headers.get('cache-control')]).toEqual([200, NO_STORE])
    const patched = await call(`/community/posts/${data.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: 'Novo' }),
    })
    expect(patched.status).toBe(200)
    const list = await call('/community/posts?page=1')
    expect([list.status, list.headers.get('cache-control')]).toEqual([200, NO_STORE])

    const withoutTerms = await call(`/community/posts/${data.id}/submit`, { method: 'POST' })
    expect(withoutTerms.status).toBe(422)
    const submitted = await call(`/community/posts/${data.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ termsAccepted: true }),
    })
    expect([submitted.status, submitted.headers.get('cache-control')]).toEqual([200, NO_STORE])
    expect((await call(`/community/posts/${data.id}`, { method: 'DELETE' })).status).toBe(204)
  })

  it('limite diário: 429 com Retry-After (segundos) no cabeçalho e retryAfterSeconds no corpo', async () => {
    const { call, communityStore } = setup()
    communityStore.setSettings(COMPANY, { communityDailyLimit: 1 })
    expect((await call('/community/posts', { method: 'POST', body: BODY })).status).toBe(201)
    const limited = await call('/community/posts', {
      method: 'POST',
      body: JSON.stringify({ title: 'Outro', body: 'x' }),
    })
    expect(limited.status).toBe(429)
    const { error } = await jsonOf<{ error: { details: { retryAfterSeconds: number } } }>(limited)
    expect(limited.headers.get('retry-after')).toBe(String(error.details.retryAfterSeconds))
    expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(0)
  })

  it('/community/settings devolve as regras de moderação e limites ao hóspede, com no-store', async () => {
    const { call } = setup()
    const response = await call('/community/settings')
    expect([response.status, response.headers.get('cache-control')]).toEqual([200, NO_STORE])
    const { data } = await jsonOf<{ data: Record<string, unknown> }>(response)
    expect(data).toMatchObject({ communityModeration: 'before', communityDailyLimit: 3, maxImagesPerPost: 12 })
  })

  it('/community/images sobe antes de /community/posts/:id e recusa tipo inválido', async () => {
    const { call, routes } = setup()
    const paths = routes.map((route) => route.path)
    expect(paths.indexOf('/community/images')).toBeLessThan(paths.indexOf('/community/posts/:id'))
    const response = await call('/community/images', { method: 'POST', body: 'x' })
    expect(response.status).toBe(400)
  })

  it('toda operação limitada pelo app existe na tabela', () => {
    const ids = new Set(setup().routes.map((route) => route.operationId))
    for (const operationId of CONTENT_RATE_LIMITED_OPERATIONS) expect(ids.has(operationId)).toBe(true)
  })
})

describe('moderação, configuração, denúncia e origem', () => {
  async function publishedFromCommunity(context: ReturnType<typeof setup>): Promise<string> {
    const created = await jsonOf<{ data: { id: string } }>(
      await context.call('/community/posts', { method: 'POST', body: JSON.stringify({ title: 'Relato', body: 'oi' }) }),
    )
    await context.call(`/community/posts/${created.data.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ termsAccepted: true }),
    })
    return created.data.id
  }

  it('rotas de moderação exigem sessão da equipe: 401 sem identidade', async () => {
    const context = setup()
    const id = randomUUID()
    const targets: [string, string][] = [
      ['POST', `/posts/${id}/approve`],
      ['POST', `/posts/${id}/reject`],
      ['POST', `/posts/${id}/unpublish-community`],
      ['POST', '/posts/moderation'],
      ['GET', '/settings'],
      ['PUT', '/settings'],
      ['GET', '/reports'],
      ['POST', `/reports/${id}/resolve`],
    ]
    for (const [method, path] of targets)
      expect([path, (await context.call(path, { method })).status]).toEqual([path, 401])
  })

  it('aprova, publica, filtra por origem e permite denunciar sem identidade (202 no-store)', async () => {
    const context = setup()
    const id = await publishedFromCommunity(context)
    const { call } = context

    const approved = await call(`/posts/${id}/approve`, { method: 'POST', staff: true })
    expect(approved.status).toBe(200)

    const staffOnly = await jsonOf<{ pagination: { total: number } }>(await call('/public/posts'))
    const community = await jsonOf<{ pagination: { total: number } }>(await call('/public/posts?origin=community'))
    expect([staffOnly.pagination.total, community.pagination.total]).toEqual([0, 1])
    const adminCommunity = await jsonOf<{ pagination: { total: number } }>(
      await call('/posts?origin=community', { staff: true }),
    )
    expect(adminCommunity.pagination.total).toBe(1)

    const reported = await call(`/public/posts/${id}/reports`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Conteúdo impróprio neste relato' }),
    })
    expect([reported.status, reported.headers.get('cache-control')]).toEqual([202, NO_STORE])
    const { data: report } = await jsonOf<{ data: { id: string } }>(reported)

    const open = await jsonOf<{ pagination: { total: number } }>(await call('/reports', { staff: true }))
    expect(open.pagination.total).toBe(1)
    expect((await call(`/reports/${report.id}/resolve`, { method: 'POST', staff: true })).status).toBe(200)
  })

  it('recusar exige nota (400), em lote devolve o que falhou e a configuração faz round trip', async () => {
    const context = setup()
    const id = await publishedFromCommunity(context)
    const { call } = context
    expect((await call(`/posts/${id}/reject`, { method: 'POST', staff: true, body: '{}' })).status).toBe(400)
    const rejected = await call(`/posts/${id}/reject`, {
      method: 'POST',
      staff: true,
      body: JSON.stringify({ note: 'Faltou contexto' }),
    })
    expect(rejected.status).toBe(200)

    const bulk = await jsonOf<{ data: { succeeded: string[]; failed: { id: string }[] } }>(
      await call('/posts/moderation', {
        method: 'POST',
        staff: true,
        body: JSON.stringify({ action: 'approve', ids: [randomUUID()] }),
      }),
    )
    expect([bulk.data.succeeded.length, bulk.data.failed.length]).toEqual([0, 1])

    const settings = { communityModeration: 'after', communityDailyLimit: 5, maxImagesPerPost: 4 }
    const put = await call('/settings', { method: 'PUT', staff: true, body: JSON.stringify(settings) })
    expect(put.status).toBe(200)
    expect((await jsonOf<{ data: unknown }>(await call('/settings', { staff: true }))).data).toEqual(settings)
  })

  it('denúncia de post da equipe ou inexistente é 404', async () => {
    const context = setup()
    const response = await context.call(`/public/posts/${randomUUID()}/reports`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Conteúdo impróprio neste relato' }),
    })
    expect(response.status).toBe(404)
  })
})
