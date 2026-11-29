/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import {
  DEFAULT_ADMIN_SCOPES,
  createLinkSchema,
  reorderLinksSchema,
  updateLinkSchema,
  type CreateLinkInput,
  type ReorderLinksInput,
  type UpdateLinkInput,
} from '@adatechnology/link-hub-contracts'
import type { ModuleRoute } from '@adatechnology/module-http'

import type { LinkHubModule } from '../LinkHubModule'
import { requireCompany } from './requireCompany'

const json = (status: number, data: unknown) => ({ kind: 'json' as const, status, body: { data } })
const EMPTY = { kind: 'empty' as const, status: 204 }

export function buildAdminRoutes(module: LinkHubModule): ModuleRoute[] {
  const { useCases } = module
  const admin = { scope: 'admin' as const, requiredScopes: module.config.adminScopes ?? DEFAULT_ADMIN_SCOPES }

  return [
    {
      ...admin,
      method: 'GET',
      path: '/links',
      operationId: 'listHubLinks',
      summary: 'Every link of the company in page order, with clicks (total and last 30 days)',
      async handler(context) {
        return json(200, await useCases.listLinks.execute({ companyId: requireCompany(context) }))
      },
    },
    {
      ...admin,
      method: 'POST',
      path: '/links',
      bodySchema: createLinkSchema,
      operationId: 'createHubLink',
      summary: 'Adds a link at the end of the page',
      async handler(context) {
        const input = context.body as CreateLinkInput
        return json(201, await useCases.createLink.execute({ companyId: requireCompany(context), input }))
      },
    },
    {
      ...admin,
      method: 'PUT',
      path: '/links/order',
      bodySchema: reorderLinksSchema,
      operationId: 'reorderHubLinks',
      summary: 'Sets the page order; the list must contain every link once',
      async handler(context) {
        await useCases.reorderLinks.execute({
          companyId: requireCompany(context),
          input: context.body as ReorderLinksInput,
        })
        return EMPTY
      },
    },
    {
      ...admin,
      method: 'PATCH',
      path: '/links/:id',
      bodySchema: updateLinkSchema,
      operationId: 'updateHubLink',
      summary: 'Changes title, address, icon, translations, highlight or the on/off switch',
      async handler(context) {
        const input = context.body as UpdateLinkInput
        const link = await useCases.updateLink.execute({
          companyId: requireCompany(context),
          id: context.params.id ?? '',
          input,
        })
        return json(200, link)
      },
    },
    {
      ...admin,
      method: 'DELETE',
      path: '/links/:id',
      operationId: 'removeHubLink',
      summary: 'Removes a link and its click history',
      async handler(context) {
        await useCases.removeLink.execute({ companyId: requireCompany(context), id: context.params.id ?? '' })
        return EMPTY
      },
    },
  ]
}
