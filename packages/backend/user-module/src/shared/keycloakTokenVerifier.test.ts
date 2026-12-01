/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Keycloak falso: um `Bun.serve` com a JWKS do realm, como o transportada serve hoje (RS256 antiga e
 * EdDSA nova lado a lado).
 */
import { afterAll, beforeAll, describe, expect, it } from 'bun:test'
import { ProviderDisabledError } from '@adatechnology/user-contracts'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'

import { createKeycloakTokenVerifier, toKeycloakClaims } from './keycloakTokenVerifier'

const realm = 'demo'
const clientId = 'demo-api'

type Keys = {
  readonly ed: Awaited<ReturnType<typeof generateKeyPair>>
  readonly rsa: Awaited<ReturnType<typeof generateKeyPair>>
  readonly server: ReturnType<typeof Bun.serve>
  readonly authServerUrl: string
  readonly issuer: string
}
let fixture: Keys
let verifier: ReturnType<typeof createKeycloakTokenVerifier>

beforeAll(async () => {
  const ed = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true })
  const rsa = await generateKeyPair('RS256', { extractable: true })
  const keys = [
    { ...(await exportJWK(ed.publicKey)), kid: 'ed-1', alg: 'EdDSA', use: 'sig' },
    { ...(await exportJWK(rsa.publicKey)), kid: 'rsa-1', alg: 'RS256', use: 'sig' },
  ]
  const server = Bun.serve({
    port: 0,
    fetch: (request) =>
      new URL(request.url).pathname === `/realms/${realm}/protocol/openid-connect/certs`
        ? Response.json({ keys })
        : new Response('not found', { status: 404 }),
  })
  const authServerUrl = `http://127.0.0.1:${server.port}`
  fixture = { ed, rsa, server, authServerUrl, issuer: `${authServerUrl}/realms/${realm}` }
  verifier = createKeycloakTokenVerifier({ realm, authServerUrl, clientId })
})
afterAll(() => fixture.server.stop(true))

async function token(
  params: { alg?: 'EdDSA' | 'RS256'; aud?: string; iss?: string; extra?: Record<string, unknown> } = {},
) {
  const alg = params.alg ?? 'EdDSA'
  return new SignJWT({
    email: 'ana@example.com',
    preferred_username: 'ana',
    realm_access: { roles: ['staff'] },
    resource_access: { [clientId]: { roles: ['admin'] }, account: { roles: [] } },
    ...params.extra,
  })
    .setProtectedHeader({ alg, kid: alg === 'EdDSA' ? 'ed-1' : 'rsa-1' })
    .setSubject('user-1')
    .setIssuer(params.iss ?? fixture.issuer)
    .setAudience(params.aud ?? clientId)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(alg === 'EdDSA' ? fixture.ed.privateKey : fixture.rsa.privateKey)
}

describe('createKeycloakTokenVerifier', () => {
  it('aceita o token EdDSA do realm e devolve as claims com os campos derivados', async () => {
    const claims = await verifier.verify(await token({ extra: { tenant: 'c-1' } }))
    expect(claims).toMatchObject({
      sub: 'user-1',
      email: 'ana@example.com',
      username: 'ana',
      realmRoles: ['staff'],
      clientRoles: { [clientId]: ['admin'] },
      tenant: 'c-1',
    })
  })

  it('aceita o token RS256 emitido antes da troca da chave', async () => {
    expect(await verifier.verify(await token({ alg: 'RS256' }))).toMatchObject({ sub: 'user-1' })
  })

  it('recusa aud de outro client e iss de outro realm', async () => {
    expect(await verifier.verify(await token({ aud: 'account' }))).toBeUndefined()
    expect(await verifier.verify(await token({ iss: `${fixture.authServerUrl}/realms/outro` }))).toBeUndefined()
  })

  it('aceita a audiência declarada em vez do clientId', async () => {
    const custom = createKeycloakTokenVerifier({
      realm,
      authServerUrl: fixture.authServerUrl,
      clientId,
      audience: 'account',
    })
    expect(await custom.verify(await token({ aud: 'account' }))).toMatchObject({ sub: 'user-1' })
  })

  it('só aceita os algoritmos declarados', async () => {
    const edOnly = createKeycloakTokenVerifier({
      realm,
      authServerUrl: fixture.authServerUrl,
      clientId,
      algorithms: ['EdDSA'],
    })
    expect(await edOnly.verify(await token({ alg: 'RS256' }))).toBeUndefined()
    expect(await edOnly.verify(await token())).toMatchObject({ sub: 'user-1' })
  })

  it('lixo é inválido, não exceção', async () => {
    expect(await verifier.verify('nao.e.jwt')).toBeUndefined()
  })

  it('Keycloak fora do ar é ProviderDisabledError (503), não token inválido', async () => {
    const offline = createKeycloakTokenVerifier({ realm, authServerUrl: 'http://127.0.0.1:1', clientId })
    await expect(offline.verify(await token())).rejects.toBeInstanceOf(ProviderDisabledError)
  })
})

describe('toKeycloakClaims', () => {
  it('ignora papéis que não são texto e cliente sem papel', () => {
    expect(
      toKeycloakClaims({ sub: 's', realm_access: { roles: ['a', 1] }, resource_access: { x: { roles: [] }, y: 'z' } }),
    ).toEqual({
      sub: 's',
      realm_access: { roles: ['a', 1] },
      resource_access: { x: { roles: [] }, y: 'z' },
      realmRoles: ['a'],
      clientRoles: {},
    })
  })
})
