/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Rotas do hóspede autor. Escopo `public` (sem `auth` do host): quem é o autor sai da
 * `CommunityAuthorPort` a cada requisição, e o handler chama `resolveCommunityAuthor` antes de tudo.
 */

import {
  createCommunityPostSchema,
  submitCommunityPostSchema,
  updateCommunityPostSchema,
  type CreateCommunityPostInput,
  type UpdateCommunityPostInput,
} from '@adatechnology/content-contracts'
import type { HttpResult, ModuleRoute, RequestContext } from '@adatechnology/module-http'
import { z } from 'zod'

import type { ContentModule } from '../ContentModule'
import type { CommunityAuthorContext } from '../use-cases/types/community.types'

export const NO_STORE_HEADERS = { 'Cache-Control': 'no-store' } as const

const SELF_SERVICE = { scope: 'public' as const }
const AUTHOR_NOTE = 'exige a sessão do hóspede (CommunityAuthorPort)'

const listOwnQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
})

export const noStoreJson = (status: number, data: unknown): HttpResult => ({
  kind: 'json',
  status,
  body: { data },
  headers: NO_STORE_HEADERS,
})

export function buildCommunityRoutes(module: ContentModule): ModuleRoute[] {
  const { useCases } = module
  const { resolveCommunityAuthor } = useCases
  if (!resolveCommunityAuthor) return []

  const authenticated: Authenticated = (handle) => async (context) =>
    handle(context, await resolveCommunityAuthor.execute({ headers: context.headers }))
  // Ler e excluir o que já é do autor não depende de ele ainda ser elegível.
  const withSession: Authenticated = (handle) => async (context) =>
    handle(context, await resolveCommunityAuthor.resolveSession({ headers: context.headers }))

  const routes: ModuleRoute[] = [
    {
      ...SELF_SERVICE,
      method: 'GET',
      path: '/community/posts',
      querySchema: listOwnQuerySchema,
      operationId: 'listOwnCommunityPosts',
      summary: `Posts do próprio hóspede, mais recentes primeiro; ${AUTHOR_NOTE}`,
      handler: withSession(async (context, author) => {
        const { page, pageSize } = context.query as unknown as z.output<typeof listOwnQuerySchema>
        const result = await useCases.listOwnCommunityPosts?.execute({
          author,
          ...(page ? { page } : {}),
          ...(pageSize ? { pageSize } : {}),
        })
        return { kind: 'json', status: 200, body: result, headers: NO_STORE_HEADERS }
      }),
    },
    {
      ...SELF_SERVICE,
      method: 'POST',
      path: '/community/posts',
      bodySchema: createCommunityPostSchema,
      operationId: 'createCommunityPost',
      summary: `Cria um rascunho do hóspede (respeita o limite diário); ${AUTHOR_NOTE}`,
      handler: authenticated(async (context, author) =>
        noStoreJson(
          201,
          await useCases.createCommunityPost?.execute({ author, input: context.body as CreateCommunityPostInput }),
        ),
      ),
    },
    {
      ...SELF_SERVICE,
      method: 'GET',
      path: '/community/settings',
      operationId: 'getCommunityGuestSettings',
      summary: `Regras que o hóspede precisa saber antes de enviar (moderação, limite diário, fotos por post); ${AUTHOR_NOTE}`,
      handler: withSession(async (_context, author) =>
        noStoreJson(200, await useCases.getContentSettings?.execute({ companyId: author.companyId })),
      ),
    },
    // Antes de `/community/posts/:id`: `images` não pode ser lido como id.
    ...imageRoutes(module, authenticated),
    {
      ...SELF_SERVICE,
      method: 'GET',
      path: '/community/posts/:id',
      operationId: 'getOwnCommunityPost',
      summary: `Lê um post do próprio hóspede (post alheio é 404); ${AUTHOR_NOTE}`,
      handler: withSession(async (context, author) =>
        noStoreJson(200, await useCases.getOwnCommunityPost?.execute({ author, id: context.params.id ?? '' })),
      ),
    },
    {
      ...SELF_SERVICE,
      method: 'PATCH',
      path: '/community/posts/:id',
      bodySchema: updateCommunityPostSchema,
      operationId: 'updateOwnCommunityPost',
      summary: `Edita o próprio post; publicado em moderação prévia vira revisão pendente; ${AUTHOR_NOTE}`,
      handler: authenticated(async (context, author) =>
        noStoreJson(
          200,
          await useCases.updateOwnCommunityPost?.execute({
            author,
            id: context.params.id ?? '',
            input: context.body as UpdateCommunityPostInput,
          }),
        ),
      ),
    },
    {
      ...SELF_SERVICE,
      method: 'DELETE',
      path: '/community/posts/:id',
      operationId: 'deleteOwnCommunityPost',
      summary: `Exclui o próprio post (anonimiza o publicado); ${AUTHOR_NOTE}`,
      handler: withSession(async (context, author) => {
        await useCases.deleteOwnCommunityPost?.execute({ author, id: context.params.id ?? '' })
        return { kind: 'empty', status: 204, headers: NO_STORE_HEADERS }
      }),
    },
    {
      ...SELF_SERVICE,
      method: 'POST',
      path: '/community/posts/:id/submit',
      // Corpo ausente chega ao use case como `undefined` e vira 422 de termos, não 400 de formato.
      bodySchema: submitCommunityPostSchema.partial().optional(),
      operationId: 'submitCommunityPost',
      summary: `Envia o post para a comunidade, com aceite dos termos; ${AUTHOR_NOTE}`,
      handler: authenticated(async (context, author) =>
        noStoreJson(
          200,
          await useCases.submitCommunityPost?.execute({
            author,
            id: context.params.id ?? '',
            termsAccepted: (context.body as { termsAccepted?: boolean } | undefined)?.termsAccepted,
          }),
        ),
      ),
    },
  ]
  return routes
}

type Authenticated = (
  handle: (context: RequestContext, author: CommunityAuthorContext) => Promise<HttpResult>,
) => (context: RequestContext) => Promise<HttpResult>

function imageRoutes(module: ContentModule, authenticated: Authenticated): ModuleRoute[] {
  const upload = module.useCases.uploadCommunityImage
  if (!upload) return []
  return [
    {
      ...SELF_SERVICE,
      method: 'POST',
      path: '/community/images',
      operationId: 'uploadCommunityImage',
      summary: `Envia uma foto do hóspede (bytes crus, Content-Type jpeg/png/webp); ${AUTHOR_NOTE}`,
      handler: authenticated(async (context, author) =>
        noStoreJson(
          201,
          await upload.execute({
            author,
            bytes: context.rawBody ?? new Uint8Array(),
            mimeType: context.headers['content-type'] ?? '',
          }),
        ),
      ),
    },
  ]
}
