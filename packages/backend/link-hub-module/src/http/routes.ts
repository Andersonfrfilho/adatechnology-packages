/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import type { ModuleRouteTable } from '@adatechnology/module-http'

import type { LinkHubModule } from '../LinkHubModule'
import { buildAdminRoutes } from './adminRoutes'
import { buildPublicRoutes, type PublicCompanyResolverPort } from './publicRoutes'

export type CreateLinkHubRoutesParams = {
  readonly module: LinkHubModule
  /** Without it the `/public/*` routes are not mounted: a panel-only host exposes no anonymous read. */
  readonly publicCompanyResolver?: PublicCompanyResolverPort
}

export function createLinkHubRoutes(params: CreateLinkHubRoutesParams): ModuleRouteTable {
  const admin = buildAdminRoutes(params.module)
  if (!params.publicCompanyResolver) return admin
  return [...admin, ...buildPublicRoutes({ module: params.module, companyResolver: params.publicCompanyResolver })]
}

export type { PublicCompanyResolverPort }
