/**
 * Copyright (c) 2026 Ada Technology. All rights reserved.
 *
 * This source code is proprietary and confidential. Unauthorized copying,
 * modification, distribution, or use of this file, via any medium, is
 * strictly prohibited without prior written permission from Ada Technology.
 */

export type InitialSession = {
  readonly sessionId: string
  /** Sessao informada pelo host: nunca e trocada pelo valor da aba nem recriada apos uma falha. */
  readonly isFixed: boolean
}

/** O atributo `session-id` vence o `sessionStorage`: o host ja abriu a conversa do usuario logado. */
export function resolveInitialSession(attribute: string | null, stored: string | null): InitialSession {
  const fixed = attribute?.trim() ?? ''
  if (fixed) return { sessionId: fixed, isFixed: true }

  return { sessionId: stored ?? '', isFixed: false }
}
