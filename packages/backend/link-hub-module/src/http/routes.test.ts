/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Real routes over the fetch adapter: admin scope, BOLA (always 404), public page without identity,
 * enabled-only clicks, order and the 30-day window.
 */

import { describe, expect, it } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { AuthContextResolverPort } from '@adatechnology/module-http'
import { createModuleFetchRouter } from '@adatechnology/module-http/fetch'

import { createLinkHubModule } from '../LinkHubModule'
import { createInMemoryLinkStore } from '../testing/inMemoryLinkStore'
import { createLinkHubRoutes } from './routes'

const COMPANY_A = randomUUID()
const COMPANY_B = randomUUID()

function setup(params: { readonly scopes?: string[]; readonly maxLinks?: number; readonly now?: () => Date } = {}) {
  let now = params.now ?? (() => new Date('2026-11-29T12:00:00.000Z'))
  const module = createLinkHubModule({
    config: params.maxLinks ? { maxLinks: params.maxLinks } : {},
    providers: { linkStore: createInMemoryLinkStore(), clock: { now: () => now() } },
  })
  const authResolver: AuthContextResolverPort = {
    async resolve({ headers }) {
      const companyId = headers['x-company']
      return companyId ? { companyId, scopes: params.scopes ?? ['link-hub:admin'] } : undefined
    },
  }
  const routes = createLinkHubRoutes({
    module,
    publicCompanyResolver: { resolve: async ({ headers }) => (headers.host === 'a.test' ? COMPANY_A : undefined) },
  })
  const router = createModuleFetchRouter({ routes, basePath: '/v1', authResolver })
  const call = (path: string, init: RequestInit & { company?: string; host?: string } = {}) =>
    router.handle(
      new Request(`http://localhost/v1${path}`, {
        ...init,
        headers: {
          'content-type': 'application/json',
          ...(init.company ? { 'x-company': init.company } : {}),
          ...(init.host ? { host: init.host } : {}),
        },
      }),
    )
  const setNow = (next: Date) => {
    now = () => next
  }
  return { call, setNow }
}

type Call = ReturnType<typeof setup>['call']

async function createLink(call: Call, body: Record<string, unknown>): Promise<string> {
  const response = await call('/links', { method: 'POST', company: COMPANY_A, body: JSON.stringify(body) })
  expect(response.status).toBe(201)
  return ((await response.json()) as { data: { id: string } }).data.id
}

async function listAdmin(call: Call, company = COMPANY_A) {
  const response = await call('/links', { company })
  return ((await response.json()) as { data: Array<Record<string, any>> }).data
}

describe('admin', () => {
  it('requires identity (401) and the scope (403)', async () => {
    expect((await setup().call('/links')).status).toBe(401)
    expect((await setup({ scopes: ['other'] }).call('/links', { company: COMPANY_A })).status).toBe(403)
  })

  it('creates at the end, edits, reorders and removes', async () => {
    const { call } = setup()
    const first = await createLink(call, { title: 'Site', url: '/', icon: 'website' })
    const second = await createLink(call, { title: 'WhatsApp', url: 'https://wa.me/550000000000', icon: 'whatsapp' })
    expect((await listAdmin(call)).map((link) => link.id)).toEqual([first, second])

    const patched = await call(`/links/${second}`, {
      method: 'PATCH',
      company: COMPANY_A,
      body: JSON.stringify({ title: 'Fale conosco', translations: { en: { title: 'Contact us' } } }),
    })
    expect(patched.status).toBe(200)
    expect(((await patched.json()) as { data: { title: string } }).data.title).toBe('Fale conosco')

    const order = await call('/links/order', {
      method: 'PUT',
      company: COMPANY_A,
      body: JSON.stringify({ ids: [second, first] }),
    })
    expect(order.status).toBe(204)
    expect((await listAdmin(call)).map((link) => link.id)).toEqual([second, first])

    expect((await call(`/links/${first}`, { method: 'DELETE', company: COMPANY_A })).status).toBe(204)
    expect((await listAdmin(call)).map((link) => link.id)).toEqual([second])
  })

  it('refuses an unsafe URL and an incomplete order', async () => {
    const { call } = setup()
    const id = await createLink(call, { title: 'Site', url: '/' })
    const unsafe = await call('/links', {
      method: 'POST',
      company: COMPANY_A,
      body: JSON.stringify({ title: 'x', url: 'javascript:alert(1)' }),
    })
    expect(unsafe.status).toBe(400)
    await createLink(call, { title: 'Outro', url: '/b' })
    const partial = await call('/links/order', {
      method: 'PUT',
      company: COMPANY_A,
      body: JSON.stringify({ ids: [id] }),
    })
    expect(partial.status).toBe(400)
  })

  it('answers 404 for another company link (BOLA) and caps the number of links', async () => {
    const { call } = setup({ maxLinks: 1 })
    const id = await createLink(call, { title: 'Site', url: '/' })
    expect(
      (await call(`/links/${id}`, { method: 'PATCH', company: COMPANY_B, body: JSON.stringify({ title: 'x' }) }))
        .status,
    ).toBe(404)
    expect((await call(`/links/${id}`, { method: 'DELETE', company: COMPANY_B })).status).toBe(404)
    const over = await call('/links', {
      method: 'POST',
      company: COMPANY_A,
      body: JSON.stringify({ title: 'B', url: '/b' }),
    })
    expect(over.status).toBe(409)
  })
})

describe('public page', () => {
  it('lists only enabled links, localized, with cache; unknown company is 404', async () => {
    const { call } = setup()
    await createLink(call, {
      title: 'Reservas',
      url: '/reservar',
      translations: { en: { title: 'Bookings' } },
      isHighlighted: true,
    })
    await createLink(call, { title: 'Airbnb', url: 'https://airbnb.com/x', icon: 'airbnb', isEnabled: false })

    const response = await call('/public/links?lang=en', { host: 'a.test' })
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toContain('max-age')
    const { data } = (await response.json()) as { data: Array<Record<string, unknown>> }
    expect(data).toEqual([expect.objectContaining({ title: 'Bookings', isHighlighted: true, url: '/reservar' })])
    expect(data[0]).not.toHaveProperty('clicks')
    expect((await call('/public/links', { host: 'other.test' })).status).toBe(404)
  })

  it('counts clicks of enabled links only and keeps a 30-day window', async () => {
    const { call, setNow } = setup()
    const on = await createLink(call, { title: 'Site', url: '/' })
    const off = await createLink(call, { title: 'Booking', url: 'https://booking.com/x', isEnabled: false })

    setNow(new Date('2026-10-01T12:00:00.000Z'))
    expect((await call(`/public/links/${on}/clicks`, { method: 'POST', host: 'a.test' })).status).toBe(204)
    setNow(new Date('2026-11-29T12:00:00.000Z'))
    await call(`/public/links/${on}/clicks`, { method: 'POST', host: 'a.test' })
    await call(`/public/links/${on}/clicks`, { method: 'POST', host: 'a.test' })
    expect((await call(`/public/links/${off}/clicks`, { method: 'POST', host: 'a.test' })).status).toBe(404)

    const [site] = await listAdmin(call)
    expect(site?.clicks).toMatchObject({ total: 3, last30Days: 2 })
  })
})
