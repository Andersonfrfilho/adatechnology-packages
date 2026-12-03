/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

/**
 * `operationId` das rotas que o app deve limitar (por IP e, nas de autoria, por conta): o módulo não
 * tem contador nem relógio de janela. O app envolve o `handler` dessas rotas na tabela e responde 429
 * com `Retry-After`; o 429 do limite diário do módulo leva `retryAfterSeconds` em `publicDetails` e `Retry-After` no cabeçalho.
 */
export const CONTENT_RATE_LIMITED_OPERATIONS = [
  'createCommunityPost',
  'updateOwnCommunityPost',
  'submitCommunityPost',
  'uploadCommunityImage',
  'createPostReport',
] as const

export type ContentRateLimitedOperation = (typeof CONTENT_RATE_LIMITED_OPERATIONS)[number]
