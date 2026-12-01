/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Verificação do access token do Keycloak pelo `@adatechnology/cryptography` (que usa o
 * `keycloak-jwt`): lista fechada de algoritmos, `iss` e `aud` obrigatórios, JWKS com cache. Substitui o
 * `@adatechnology/auth-keycloak`, que não conferia `aud`, aceitava token sem `iss` e só sabia RSA/EC.
 */
import { createTokenVerifier } from '@adatechnology/cryptography'
import { ProviderDisabledError } from '@adatechnology/user-contracts'
import type { KeycloakConfig } from '@adatechnology/user-contracts'

import type { KeycloakVerifierPort } from './keycloak.types'

const DEFAULT_ALGORITHMS = ['RS256', 'EdDSA'] as const

type RoleAccess = { readonly roles?: unknown }

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

/**
 * As claims vão inteiras ao `attributeMapping`, com os três campos que o `auth-keycloak` derivava
 * (`username`, `realmRoles`, `clientRoles`) para o mapeamento de quem já os usa continuar valendo.
 */
export function toKeycloakClaims(claims: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const realmAccess = (claims['realm_access'] ?? {}) as RoleAccess
  const resourceAccess = (claims['resource_access'] ?? {}) as Record<string, RoleAccess>
  const clientRoles: Record<string, string[]> = {}
  for (const [client, access] of Object.entries(resourceAccess)) {
    const roles = stringList(access?.roles)
    if (roles.length > 0) clientRoles[client] = roles
  }
  const username = claims['preferred_username']
  return {
    ...claims,
    ...(typeof username === 'string' ? { username } : {}),
    realmRoles: stringList(realmAccess.roles),
    clientRoles,
  }
}

export function createKeycloakTokenVerifier(config: KeycloakConfig): KeycloakVerifierPort {
  const issuer = `${config.authServerUrl.replace(/\/+$/, '')}/realms/${config.realm}`
  const verifier = createTokenVerifier({
    algorithms: [...(config.algorithms ?? DEFAULT_ALGORITHMS)],
    issuer,
    audience: config.audience ?? config.clientId,
    jwksUrl: `${issuer}/protocol/openid-connect/certs`,
  })
  return {
    async verify(accessToken: string) {
      const result = await verifier.verify(accessToken)
      // Keycloak fora do ar não é "token inválido": vira 503, e o cliente tenta de novo.
      if (result.status === 'unavailable') throw new ProviderDisabledError()
      return result.status === 'authenticated' ? toKeycloakClaims(result.token.claims) : undefined
    },
  }
}
