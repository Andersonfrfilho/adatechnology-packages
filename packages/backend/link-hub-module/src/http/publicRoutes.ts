/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Public page routes. No identity: the company comes from the host's `PublicCompanyResolverPort`
 * (domain, header, fixed company…). No answer from the resolver = 404.
 */

import {
  DEFAULT_PUBLIC_CACHE_CONTROL,
  LinkNotFoundError,
  publicLinksQuerySchema,
  type PublicLinksQuery,
} from '@adatechnology/link-hub-contracts'
import type { ModuleRoute, RequestContext } from '@adatechnology/module-http'

import type { LinkHubModule } from '../LinkHubModule'

export interface PublicCompanyResolverPort {
  resolve(params: {
    readonly headers: Readonly<Record<string, string>>
    readonly query: Readonly<Record<string, string>>
  }): Promise<string | undefined>
}

const PUBLIC = { scope: 'public' as const }

export function buildPublicRoutes(params: {
  readonly module: LinkHubModule
  readonly companyResolver: PublicCompanyResolverPort
}): ModuleRoute[] {
  const { useCases } = params.module
  const cacheControl = params.module.config.publicCacheControl ?? DEFAULT_PUBLIC_CACHE_CONTROL

  async function resolveCompany(context: RequestContext): Promise<string> {
    const companyId = await params.companyResolver.resolve({ headers: context.headers, query: context.query })
    if (!companyId) throw new LinkNotFoundError('company')
    return companyId
  }

  return [
    {
      ...PUBLIC,
      method: 'GET',
      path: '/public/links',
      querySchema: publicLinksQuerySchema,
      operationId: 'listPublicHubLinks',
      summary: 'Enabled links in page order, in the language of `?lang=` (base text when missing)',
      async handler(context) {
        const { lang } = context.query as unknown as PublicLinksQuery
        const data = await useCases.listPublicLinks.execute({ companyId: await resolveCompany(context), locale: lang })
        return {
          kind: 'json',
          status: 200,
          body: { data },
          headers: { 'Cache-Control': cacheControl, Vary: 'Accept-Language' },
        }
      },
    },
    {
      ...PUBLIC,
      method: 'POST',
      path: '/public/links/:id/clicks',
      operationId: 'recordHubLinkClick',
      summary: 'Counts one click (sent by the page with sendBeacon); off or unknown link answers 404',
      async handler(context) {
        await useCases.recordLinkClick.execute({
          companyId: await resolveCompany(context),
          id: context.params.id ?? '',
        })
        return { kind: 'empty', status: 204, headers: { 'Cache-Control': 'no-store' } }
      },
    },
  ]
}
