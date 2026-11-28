/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Contrato das rotas sem banco: OpenAPI cobre toda rota, escopos (leitura não escreve, escrita não aprova), id
 * inválido = 404 e empresa desligada = 404. O caminho com banco fica na suíte de integração.
 */

import { describe, expect, it } from 'bun:test'
import type { AuthContextResolverPort } from '@adatechnology/module-http'
import { createModuleFetchRouter } from '@adatechnology/module-http/fetch'

import type { PurchaseDatabase } from '../database.types'
import { purchaseOpenApiPaths } from '../openapi'
import { createPurchaseModule } from '../PurchaseModule'
import { createPurchaseRoutes } from './routes'

const COMPANY = '11111111-1111-4111-8111-111111111111'
const DISABLED = '22222222-2222-4222-8222-222222222222'
const ORDER = '33333333-3333-4333-8333-333333333333'

// Nenhum caso aqui chega ao banco: um acesso derruba o teste.
const db = new Proxy(
  {},
  {
    get: () => {
      throw new Error('banco não deveria ser usado')
    },
  },
) as PurchaseDatabase
const module = createPurchaseModule({ db, config: { isEnabledForCompany: (companyId) => companyId !== DISABLED } })
const routes = createPurchaseRoutes({ module })

function call(path: string, init: { method?: string; body?: unknown; company?: string; scopes?: string } = {}) {
  const authResolver: AuthContextResolverPort = {
    async resolve({ headers }) {
      const companyId = headers['x-company']
      return companyId
        ? { companyId, userId: 'user-1', scopes: (headers['x-scopes'] ?? 'purchase:write').split(',') }
        : undefined
    },
  }
  const router = createModuleFetchRouter({ routes, basePath: '/v1', authResolver })
  return router.handle(
    new Request(`http://localhost/v1${path}`, {
      method: init.method ?? 'GET',
      headers: {
        'content-type': 'application/json',
        ...(init.company ? { 'x-company': init.company } : {}),
        ...(init.scopes ? { 'x-scopes': init.scopes } : {}),
      },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    }),
  )
}

describe('rotas de compras', () => {
  it('OpenAPI documenta toda rota, operationIds únicos, nenhuma pública', () => {
    const paths = purchaseOpenApiPaths({ routes, basePath: '/v1' })
    for (const route of routes) {
      const openApiPath = `/v1${route.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}')}`
      const operation = (paths[openApiPath] as Record<string, { operationId: string; tags: string[] }> | undefined)?.[
        route.method.toLowerCase()
      ]
      expect(operation?.operationId).toBe(route.operationId)
      expect(operation?.tags).toEqual(['purchase'])
    }
    const ids = routes.map((route) => route.operationId)
    expect(new Set(ids).size).toBe(ids.length)
    expect(routes.some((route) => route.scope === 'public')).toBe(false)
  })

  it('sem token 401; leitura não escreve; escrita não aprova; serviço separado', async () => {
    expect((await call('/orders')).status).toBe(401)
    const body = { supplierId: COMPANY, lines: [{ itemName: 'X', purchaseUnit: 'un', quantity: '1' }] }
    expect((await call('/orders', { method: 'POST', company: COMPANY, scopes: 'purchase:read', body })).status).toBe(
      403,
    )
    expect(
      (await call(`/orders/${ORDER}/approve`, { method: 'POST', company: COMPANY, scopes: 'purchase:write' })).status,
    ).toBe(403)
    expect(
      (await call('/service/items/incoming', { method: 'POST', company: COMPANY, body: { itemRefs: ['a'] } })).status,
    ).toBe(403)
  })

  it('corpo inválido 400 com todos os problemas; id inválido 404; empresa desligada 404', async () => {
    const invalid = await call('/orders', { method: 'POST', company: COMPANY, body: { lines: [] } })
    expect(invalid.status).toBe(400)
    const payload = (await invalid.json()) as { error: { issues: { path: string }[] } }
    expect(payload.error.issues.map((issue) => issue.path).sort()).toEqual(['lines', 'supplierId'])
    expect((await call('/orders/nao-uuid', { company: COMPANY })).status).toBe(404)
    const disabled = await call('/suppliers', { company: DISABLED, scopes: 'purchase:read' })
    expect(disabled.status).toBe(404)
    expect(((await disabled.json()) as { error: { code: string } }).error.code).toBe('PURCHASE_DISABLED')
  })

  it('capacidades: nada ligado no módulo sozinho', async () => {
    const response = await call('/capabilities', { company: COMPANY, scopes: 'purchase:read' })
    expect(((await response.json()) as { data: unknown }).data).toEqual({
      catalog: false,
      stock: false,
      demand: false,
      payables: false,
      dispatchChannels: [],
      approvalThreshold: null,
    })
  })
})
