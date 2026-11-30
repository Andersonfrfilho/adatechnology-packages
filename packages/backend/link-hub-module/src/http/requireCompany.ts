/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { LINK_HUB_ERROR_CODES, LinkHubError } from '@adatechnology/link-hub-contracts'
import type { RequestContext } from '@adatechnology/module-http'

/** `dispatchRoute` already refuses an admin route without identity; this only narrows the type. */
export function requireCompany(context: RequestContext): string {
  if (!context.auth?.companyId) {
    throw new LinkHubError('Rota exige contexto autenticado.', 401, LINK_HUB_ERROR_CODES.CONFIG_MISSING)
  }
  return context.auth.companyId
}
