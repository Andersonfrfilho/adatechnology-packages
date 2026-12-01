/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import {
  createKeycloakJwtVerifier,
  KeycloakJwtVerificationError,
  type KeycloakJwtAlgorithm,
  type KeycloakJwtErrorCode,
  type KeycloakJwtVerifier,
} from '../src'

/**
 * Contrato da migracao RS256 -> EdDSA (Ed25519) do Keycloak: durante a convivencia o realm publica as
 * duas chaves na JWKS, e quem valida aceita os dois algoritmos so enquanto a configuracao mandar.
 */
const ISSUER = 'https://identity.test/realms/transportada'
const AUDIENCE = 'transportada-api'
const RSA_KEY_ID = 'rsa-generated'
const EDDSA_KEY_ID = 'eddsa-generated'
const NOW_SECONDS = Math.floor(Date.now() / 1_000)

let rsaPrivateKey: CryptoKey
let eddsaPrivateKey: CryptoKey
let otherEddsaPrivateKey: CryptoKey
let jwksServer: ReturnType<typeof Bun.serve>

beforeAll(async () => {
  const rsaKeyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  )
  const eddsaKeyPair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair
  const otherEddsaKeyPair = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair
  rsaPrivateKey = rsaKeyPair.privateKey
  eddsaPrivateKey = eddsaKeyPair.privateKey
  otherEddsaPrivateKey = otherEddsaKeyPair.privateKey

  const rsaPublicJwk = await crypto.subtle.exportKey('jwk', rsaKeyPair.publicKey)
  const eddsaPublicJwk = await crypto.subtle.exportKey('jwk', eddsaKeyPair.publicKey)
  const jwks = {
    keys: [
      { ...rsaPublicJwk, alg: 'RS256', kid: RSA_KEY_ID, use: 'sig' },
      // O Keycloak publica a chave OKP com `alg: EdDSA` (provedor `eddsa-generated`).
      { ...eddsaPublicJwk, alg: 'EdDSA', kid: EDDSA_KEY_ID, use: 'sig' },
    ],
  }

  jwksServer = Bun.serve({
    port: 0,
    fetch(request) {
      if (new URL(request.url).pathname !== '/jwks') {
        return new Response(null, { status: 404 })
      }

      return Response.json(jwks)
    },
  })
})

afterAll(() => {
  jwksServer.stop(true)
})

describe('RS256 -> EdDSA migration contract', () => {
  test('accepts both RS256 and EdDSA tokens while both algorithms are configured', async () => {
    const verifier = createVerifier(['RS256', 'EdDSA'])

    await expect(verifier.verify(await signRsaToken())).resolves.toMatchObject({ subject: 'user-123' })
    await expect(verifier.verify(await signEddsaToken())).resolves.toMatchObject({ subject: 'user-123' })
  })

  test('rejects an EdDSA token while only RS256 is configured', async () => {
    const verifier = createVerifier(['RS256'])

    await expectVerificationError(verifier, await signEddsaToken(), 'TOKEN_ALGORITHM_REJECTED')
  })

  test('rejects an RS256 token after the migration leaves only EdDSA', async () => {
    const verifier = createVerifier(['EdDSA'])

    await expect(verifier.verify(await signEddsaToken())).resolves.toMatchObject({ subject: 'user-123' })
    await expectVerificationError(verifier, await signRsaToken(), 'TOKEN_ALGORITHM_REJECTED')
  })

  test('rejects an EdDSA token that points at the RSA key', async () => {
    const verifier = createVerifier(['RS256', 'EdDSA'])

    await expectVerificationError(verifier, await signEddsaToken({ kid: RSA_KEY_ID }), 'TOKEN_KEY_REJECTED')
  })

  test('rejects an RS256 token that points at the EdDSA key', async () => {
    const verifier = createVerifier(['RS256', 'EdDSA'])

    await expectVerificationError(verifier, await signRsaToken({ kid: EDDSA_KEY_ID }), 'TOKEN_KEY_REJECTED')
  })

  test('rejects an EdDSA token signed by a key outside the JWKS', async () => {
    const verifier = createVerifier(['EdDSA'])
    const token = await signEddsaToken({}, otherEddsaPrivateKey)

    await expectVerificationError(verifier, token, 'TOKEN_INVALID')
  })

  test('rejects the Ed25519 algorithm name, which is not in the allowlist', async () => {
    const verifier = createVerifier(['RS256', 'EdDSA'])

    await expectVerificationError(verifier, await signEddsaToken({ alg: 'Ed25519' }), 'TOKEN_ALGORITHM_REJECTED')
  })

  test('reports the JWKS as ready when only the EdDSA key is usable', async () => {
    const verifier = createVerifier(['EdDSA'])

    await expect(verifier.probeJwks()).resolves.toEqual({ ready: true })
  })
})

function createVerifier(algorithms: KeycloakJwtAlgorithm[]): KeycloakJwtVerifier {
  return createKeycloakJwtVerifier({
    issuer: ISSUER,
    audience: AUDIENCE,
    jwksUri: new URL('/jwks', jwksServer.url),
    algorithms,
    clockToleranceSeconds: 0,
  })
}

async function signRsaToken(headerOverrides: Record<string, unknown> = {}): Promise<string> {
  const signingInput = createSigningInput({ alg: 'RS256', kid: RSA_KEY_ID, typ: 'JWT', ...headerOverrides })
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', rsaPrivateKey, new TextEncoder().encode(signingInput))

  return `${signingInput}.${Buffer.from(signature).toString('base64url')}`
}

async function signEddsaToken(
  headerOverrides: Record<string, unknown> = {},
  privateKey: CryptoKey = eddsaPrivateKey,
): Promise<string> {
  const signingInput = createSigningInput({ alg: 'EdDSA', kid: EDDSA_KEY_ID, typ: 'JWT', ...headerOverrides })
  const signature = await crypto.subtle.sign('Ed25519', privateKey, new TextEncoder().encode(signingInput))

  return `${signingInput}.${Buffer.from(signature).toString('base64url')}`
}

function createSigningInput(header: Record<string, unknown>): string {
  const payload = {
    iss: ISSUER,
    aud: AUDIENCE,
    sub: 'user-123',
    exp: NOW_SECONDS + 300,
    iat: NOW_SECONDS - 30,
  }

  return `${encodeJson(header)}.${encodeJson(payload)}`
}

function encodeJson(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

async function expectVerificationError(
  verifier: KeycloakJwtVerifier,
  token: string,
  code: KeycloakJwtErrorCode,
): Promise<void> {
  try {
    await verifier.verify(token)
    throw new Error('Expected access-token verification to fail')
  } catch (error) {
    expect(error).toBeInstanceOf(KeycloakJwtVerificationError)
    expect(error).toMatchObject({ code, message: 'Access token verification failed' })
    expect(String(error)).not.toContain(token)
  }
}
