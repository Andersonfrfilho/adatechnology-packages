/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Self-contained hierarchy: `module-http` maps it by shape (`statusCode`, `code`).
 */

export class LinkHubError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message)
    this.name = 'LinkHubError'
  }
}

export const LINK_HUB_ERROR_CODES = {
  LINK_NOT_FOUND: 'LINK_HUB_LINK_NOT_FOUND',
  LINK_LIMIT_REACHED: 'LINK_HUB_LINK_LIMIT_REACHED',
  INVALID_ORDER: 'LINK_HUB_INVALID_ORDER',
  CONFIG_MISSING: 'LINK_HUB_CONFIG_MISSING',
} as const
export type LinkHubErrorCode = (typeof LINK_HUB_ERROR_CODES)[keyof typeof LINK_HUB_ERROR_CODES]

/** 404 also for another company's link: confirming it exists would already leak. */
export class LinkNotFoundError extends LinkHubError {
  constructor(public readonly reference: string) {
    super('Link não encontrado.', 404, LINK_HUB_ERROR_CODES.LINK_NOT_FOUND, { reference })
  }
}

export class LinkLimitReachedError extends LinkHubError {
  constructor(public readonly limit: number) {
    super(`Limite de ${limit} links atingido.`, 409, LINK_HUB_ERROR_CODES.LINK_LIMIT_REACHED, { limit })
  }
}

/** The new order must list every link of the company exactly once. */
export class InvalidLinkOrderError extends LinkHubError {
  constructor() {
    super('A nova ordem precisa conter todos os links, cada um uma vez.', 400, LINK_HUB_ERROR_CODES.INVALID_ORDER)
  }
}

export class LinkHubConfigMissingError extends LinkHubError {
  constructor(public readonly field: string) {
    super(`Configuração ausente ou inválida: ${field}.`, 500, LINK_HUB_ERROR_CODES.CONFIG_MISSING, { field })
  }
}
