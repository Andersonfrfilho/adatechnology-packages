/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
import type { KeycloakJwtErrorCode } from './keycloak-jwt.types'

export class KeycloakJwtVerificationError extends Error {
  readonly code: KeycloakJwtErrorCode

  constructor(code: KeycloakJwtErrorCode) {
    super('Access token verification failed')
    this.name = 'KeycloakJwtVerificationError'
    this.code = code
  }
}

export class KeycloakJwtConfigurationError extends Error {
  constructor() {
    super('Invalid Keycloak JWT verifier configuration')
    this.name = 'KeycloakJwtConfigurationError'
  }
}

export class KeycloakJwtResponseLimitError extends Error {
  constructor() {
    super('Remote JWKS response exceeded configured limit')
    this.name = 'KeycloakJwtResponseLimitError'
  }
}

/**
 * The JWKS request never got a response (connection refused, DNS, TLS, reset). Bun 1.3 rejects these
 * with a plain `Error` and Bun 1.4 with a `TypeError`; wrapping them here keeps "Keycloak is down" from
 * ever being classified as an invalid token. Carries no URL or cause text.
 */
export class KeycloakJwtJwksFetchError extends Error {
  constructor() {
    super('Remote JWKS request failed before a response')
    this.name = 'KeycloakJwtJwksFetchError'
  }
}
