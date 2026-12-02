/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

import { CONTENT_ERROR_CODES, ContentError } from '@adatechnology/content-contracts'
import type { RequestContext } from '@adatechnology/module-http'

/** `dispatchRoute` já recusa rota de admin sem identidade; isto só garante o tipo para o handler. */
export function requireCompany(context: RequestContext): string {
  if (!context.auth?.companyId) {
    throw new ContentError('Rota exige contexto autenticado.', 401, CONTENT_ERROR_CODES.CONFIG_MISSING)
  }
  return context.auth.companyId
}

/** Ações de moderação gravam quem decidiu: credencial de máquina (sem `userId`) não decide. */
export function requireActor(context: RequestContext): string {
  if (!context.auth?.userId) {
    throw new ContentError('Rota exige um usuário da equipe.', 403, CONTENT_ERROR_CODES.CONFIG_MISSING)
  }
  return context.auth.userId
}
