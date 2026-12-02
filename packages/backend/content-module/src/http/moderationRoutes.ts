/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Rotas da equipe sobre a comunidade: moderação, configuração e denúncias. `adminScopes` como no resto
 * do painel; `companyId` e `actorUserId` vêm sempre do `auth`, nunca do corpo.
 */

import {
  approvePostSchema,
  bulkModerationSchema,
  contentSettingsSchema,
  DEFAULT_ADMIN_SCOPES,
  listPostReportsQuerySchema,
  rejectPostSchema,
  unpublishCommunityPostSchema,
  type ApprovePostInput,
  type BulkModerationInput,
  type ContentSettingsInput,
  type ListPostReportsQuery,
  type RejectPostInput,
  type UnpublishCommunityPostInput,
} from '@adatechnology/content-contracts'
import type { ModuleRoute, RequestContext } from '@adatechnology/module-http'

import type { ContentModule } from '../ContentModule'
import { requireActor, requireCompany } from './requireCompany'

const json = (status: number, data: unknown) => ({ kind: 'json' as const, status, body: { data } })

function staffTarget(context: RequestContext) {
  return { companyId: requireCompany(context), id: context.params.id ?? '', actorUserId: requireActor(context) }
}

export function buildModerationRoutes(module: ContentModule): ModuleRoute[] {
  const { useCases } = module
  if (!useCases.approveCommunityPost) return []
  const admin = { scope: 'admin' as const, requiredScopes: module.config.adminScopes ?? DEFAULT_ADMIN_SCOPES }

  return [
    {
      ...admin,
      method: 'POST',
      path: '/posts/moderation',
      bodySchema: bulkModerationSchema,
      operationId: 'moderateCommunityPostsInBulk',
      summary: 'Aprova, recusa, tira do ar ou arquiva vários posts da comunidade; devolve o que falhou e por quê',
      async handler(context) {
        const result = await useCases.moderateCommunityPostsInBulk?.execute({
          companyId: requireCompany(context),
          actorUserId: requireActor(context),
          input: context.body as BulkModerationInput,
        })
        return json(200, result)
      },
    },
    {
      ...admin,
      method: 'POST',
      path: '/posts/:id/approve',
      bodySchema: approvePostSchema.optional(),
      operationId: 'approveCommunityPost',
      summary:
        'Aprova o post em análise (publica) ou a revisão pendente de um publicado; `expectedUpdatedAt` opcional recusa (409) se o post mudou desde a leitura',
      async handler(context) {
        const input = context.body as ApprovePostInput | undefined
        const expectedUpdatedAt = input?.expectedUpdatedAt
        return json(
          200,
          await useCases.approveCommunityPost?.execute({
            ...staffTarget(context),
            ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
          }),
        )
      },
    },
    {
      ...admin,
      method: 'POST',
      path: '/posts/:id/reject',
      bodySchema: rejectPostSchema,
      operationId: 'rejectCommunityPost',
      summary: 'Recusa o post (ou a revisão pendente) com uma nota que o autor lê',
      async handler(context) {
        const input = context.body as RejectPostInput
        return json(200, await useCases.rejectCommunityPost?.execute({ ...staffTarget(context), input }))
      },
    },
    {
      ...admin,
      method: 'POST',
      path: '/posts/:id/unpublish-community',
      bodySchema: unpublishCommunityPostSchema.optional(),
      operationId: 'unpublishCommunityPost',
      summary: 'Tira do ar um post publicado da comunidade sem apagar; o autor vê a nota e pode reenviar',
      async handler(context) {
        const input = context.body as UnpublishCommunityPostInput | undefined
        return json(
          200,
          await useCases.unpublishCommunityPost?.execute({ ...staffTarget(context), ...(input ? { input } : {}) }),
        )
      },
    },
    ...settingsRoutes(module),
    ...reportRoutes(module),
  ]
}

function settingsRoutes(module: ContentModule): ModuleRoute[] {
  const { useCases } = module
  const admin = { scope: 'admin' as const, requiredScopes: module.config.adminScopes ?? DEFAULT_ADMIN_SCOPES }
  return [
    {
      ...admin,
      method: 'GET',
      path: '/settings',
      operationId: 'getContentSettings',
      summary: 'Configuração da comunidade da empresa: moderação, limite diário e fotos por post',
      async handler(context) {
        return json(200, await useCases.getContentSettings?.execute({ companyId: requireCompany(context) }))
      },
    },
    {
      ...admin,
      method: 'PUT',
      path: '/settings',
      bodySchema: contentSettingsSchema,
      operationId: 'updateContentSettings',
      summary: 'Substitui a configuração da comunidade; vale para os próximos envios',
      async handler(context) {
        const input = context.body as ContentSettingsInput
        return json(200, await useCases.updateContentSettings?.execute({ companyId: requireCompany(context), input }))
      },
    },
  ]
}

function reportRoutes(module: ContentModule): ModuleRoute[] {
  const { useCases } = module
  const admin = { scope: 'admin' as const, requiredScopes: module.config.adminScopes ?? DEFAULT_ADMIN_SCOPES }
  return [
    {
      ...admin,
      method: 'GET',
      path: '/reports',
      querySchema: listPostReportsQuerySchema,
      operationId: 'listPostReports',
      summary: 'Denúncias de posts da comunidade (abertas por padrão), com paginação',
      async handler(context) {
        const query = context.query as unknown as ListPostReportsQuery
        const result = await useCases.listPostReports?.execute({ companyId: requireCompany(context), ...query })
        return { kind: 'json', status: 200, body: result }
      },
    },
    {
      ...admin,
      method: 'POST',
      path: '/reports/:id/resolve',
      operationId: 'resolvePostReport',
      summary: 'Marca a denúncia como resolvida (repetir devolve a denúncia como está)',
      async handler(context) {
        return json(200, await useCases.resolvePostReport?.execute(staffTarget(context)))
      },
    },
  ]
}
