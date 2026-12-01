/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Contrato da capacidade `tokens` (spec da `@adatechnology/cryptography`, seção 6).
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import {
  createCryptography,
  createTokenSigner,
  createTokenVerifier,
  CryptographyConfigurationError,
  CryptographyInputError,
  generateTokenKeyPair,
  type GeneratedTokenKeyPair,
  type TokenVerificationResult,
} from '../src'

const ISSUER = 'https://emissor.test'
const AUDIENCE = 'api-test'
const LEGACY_SECRET = 'segredo-legado-de-trinta-e-dois-bytes!!'
const EDDSA_KEY_ID = 'tok-2026-12'
const LEGACY_KEY_ID = 'legacy-hs256'

let current: GeneratedTokenKeyPair
let foreign: GeneratedTokenKeyPair

beforeAll(async () => {
  current = await generateTokenKeyPair()
  foreign = await generateTokenKeyPair()
})

function eddsaSigner(pair = current, keyId = EDDSA_KEY_ID) {
  return createTokenSigner({
    algorithm: 'EdDSA',
    audience: AUDIENCE,
    issuer: ISSUER,
    keyId,
    privateKey: pair.privateKey,
  })
}

function migrationVerifier() {
  return createTokenVerifier({
    algorithms: ['HS256', 'EdDSA'],
    audience: AUDIENCE,
    issuer: ISSUER,
    keyIdForTokensWithoutKeyId: LEGACY_KEY_ID,
    keys: {
      [EDDSA_KEY_ID]: { algorithm: 'EdDSA', publicKey: current.publicKey },
      [LEGACY_KEY_ID]: { algorithm: 'HS256', secret: LEGACY_SECRET },
    },
  })
}

/** O token HS256 como os apps emitem hoje: sem `kid`. */
async function legacyToken(overrides: { readonly issuer?: string; readonly expiresAt?: number } = {}): Promise<string> {
  return new SignJWT({ role: 'admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('user-1')
    .setIssuer(overrides.issuer ?? ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(overrides.expiresAt ?? Math.floor(Date.now() / 1000) + 900)
    .sign(new TextEncoder().encode(LEGACY_SECRET))
}

function codeOf(result: TokenVerificationResult): string {
  return result.status === 'rejected' ? result.code : result.status
}

function headerOf(token: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split('.')[0] ?? '', 'base64url').toString('utf8'))
}

describe('emissão', () => {
  test('EdDSA leva alg, kid e as claims; a validação devolve o dono', async () => {
    const signed = await eddsaSigner().sign({ claims: { role: 'admin' }, expiresInSeconds: 900, subject: 'user-1' })

    expect(headerOf(signed.token)).toMatchObject({ alg: 'EdDSA', kid: EDDSA_KEY_ID })
    const result = await migrationVerifier().verify(signed.token)
    expect(result.status).toBe('authenticated')
    if (result.status !== 'authenticated') return
    expect(result.token).toMatchObject({
      algorithm: 'EdDSA',
      audience: AUDIENCE,
      issuer: ISSUER,
      keyId: EDDSA_KEY_ID,
      subject: 'user-1',
    })
    expect(result.token.claims.role).toBe('admin')
    expect(result.token.expiresAt).toBe(signed.expiresAt)
  })

  test('HS256 também leva kid', async () => {
    const signer = createTokenSigner({ algorithm: 'HS256', keyId: LEGACY_KEY_ID, secret: LEGACY_SECRET })
    const signed = await signer.sign({ expiresInSeconds: 60, subject: 'user-1' })

    expect(headerOf(signed.token)).toMatchObject({ alg: 'HS256', kid: LEGACY_KEY_ID })
  })

  test('claim controlada pelo emissor é recusada no pedido', async () => {
    const attempt = eddsaSigner().sign({ claims: { exp: 9_999_999_999 }, expiresInSeconds: 60, subject: 'user-1' })

    await expect(attempt).rejects.toBeInstanceOf(CryptographyInputError)
  })

  test('validade fora de 1 s a 400 dias é recusada', async () => {
    await expect(eddsaSigner().sign({ expiresInSeconds: 0, subject: 'user-1' })).rejects.toBeInstanceOf(
      CryptographyInputError,
    )
  })
})

describe('convivência HS256 + EdDSA (spec 5.1)', () => {
  test('o token HS256 antigo, sem kid, segue aceito pela chave declarada para ele', async () => {
    const result = await migrationVerifier().verify(await legacyToken())

    expect(codeOf(result)).toBe('authenticated')
  })

  test('sem a chave declarada para token sem kid, o HS256 antigo é recusado', async () => {
    const verifier = createTokenVerifier({
      algorithms: ['HS256', 'EdDSA'],
      keys: { [LEGACY_KEY_ID]: { algorithm: 'HS256', secret: LEGACY_SECRET } },
    })

    expect(codeOf(await verifier.verify(await legacyToken()))).toBe('TOKEN_KEY_REJECTED')
  })

  test('depois da convivência, só EdDSA: o HS256 é recusado pelo algoritmo', async () => {
    const verifier = createTokenVerifier({
      algorithms: ['EdDSA'],
      keys: { [EDDSA_KEY_ID]: { algorithm: 'EdDSA', publicKey: current.publicKey } },
    })

    expect(codeOf(await verifier.verify(await legacyToken()))).toBe('TOKEN_ALGORITHM_REJECTED')
  })
})

describe('recusas', () => {
  test('alg none é recusado', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', kid: EDDSA_KEY_ID })).toString('base64url')
    const payload = Buffer.from(JSON.stringify({ exp: 9_999_999_999, sub: 'user-1' })).toString('base64url')

    expect(codeOf(await migrationVerifier().verify(`${header}.${payload}.`))).toBe('TOKEN_ALGORITHM_REJECTED')
  })

  test('kid desconhecido é recusado sem tentar as outras chaves', async () => {
    const signed = await eddsaSigner(current, 'kid-que-ninguem-conhece').sign({
      expiresInSeconds: 60,
      subject: 'user-1',
    })

    expect(codeOf(await migrationVerifier().verify(signed.token))).toBe('TOKEN_KEY_REJECTED')
  })

  test('confusão de algoritmo: HS256 assinado com a chave pública e o kid do EdDSA', async () => {
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256', kid: EDDSA_KEY_ID })
      .setSubject('user-1')
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode(current.publicKey))

    expect(codeOf(await migrationVerifier().verify(token))).toBe('TOKEN_KEY_REJECTED')
  })

  test('assinado por outra chave Ed25519 com o mesmo kid', async () => {
    const signed = await eddsaSigner(foreign).sign({ expiresInSeconds: 60, subject: 'user-1' })

    expect(codeOf(await migrationVerifier().verify(signed.token))).toBe('TOKEN_INVALID')
  })

  test('assinatura adulterada', async () => {
    const signed = await eddsaSigner().sign({ claims: { role: 'user' }, expiresInSeconds: 60, subject: 'user-1' })
    const [header, , signature] = signed.token.split('.')
    const forged = Buffer.from(JSON.stringify({ exp: 9_999_999_999, role: 'admin', sub: 'user-1' })).toString(
      'base64url',
    )

    expect(codeOf(await migrationVerifier().verify(`${header}.${forged}.${signature}`))).toBe('TOKEN_INVALID')
  })

  test('vencido', async () => {
    const token = await legacyToken({ expiresAt: Math.floor(Date.now() / 1000) - 60 })

    expect(codeOf(await migrationVerifier().verify(token))).toBe('TOKEN_EXPIRED')
  })

  test('emissor diferente do configurado', async () => {
    expect(codeOf(await migrationVerifier().verify(await legacyToken({ issuer: 'https://outro' })))).toBe(
      'TOKEN_INVALID',
    )
  })

  test('iss e aud configurados passam a ser obrigatórios', async () => {
    const withoutIssuer = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-1')
      .setExpirationTime('5m')
      .sign(new TextEncoder().encode(LEGACY_SECRET))

    expect(codeOf(await migrationVerifier().verify(withoutIssuer))).toBe('TOKEN_CLAIM_MISSING')
  })

  test('exp é obrigatório mesmo sem iss nem aud configurados', async () => {
    const verifier = createTokenVerifier({
      algorithms: ['HS256'],
      keyIdForTokensWithoutKeyId: LEGACY_KEY_ID,
      keys: { [LEGACY_KEY_ID]: { algorithm: 'HS256', secret: LEGACY_SECRET } },
    })
    const withoutExpiration = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-1')
      .sign(new TextEncoder().encode(LEGACY_SECRET))

    expect(codeOf(await verifier.verify(withoutExpiration))).toBe('TOKEN_CLAIM_MISSING')
  })

  test('texto que não é token', async () => {
    expect(codeOf(await migrationVerifier().verify('isto-nao-e-um-jwt'))).toBe('TOKEN_INVALID')
  })
})

describe('JWKS remota (Keycloak) ao lado das chaves locais', () => {
  const RSA_KEY_ID = 'keycloak-rsa'
  let server: ReturnType<typeof Bun.serve>
  let up = true
  let rsaPrivateKey: CryptoKey

  beforeAll(async () => {
    const pair = await generateKeyPair('RS256', { extractable: true })
    rsaPrivateKey = pair.privateKey
    const jwk = { ...(await exportJWK(pair.publicKey)), alg: 'RS256', kid: RSA_KEY_ID, use: 'sig' }
    server = Bun.serve({
      port: 0,
      fetch: () => (up ? Response.json({ keys: [jwk] }) : new Response('fora', { status: 503 })),
    })
  })

  afterAll(async () => {
    await server.stop(true)
  })

  function mixedVerifier() {
    return createTokenVerifier({
      algorithms: ['RS256', 'EdDSA'],
      audience: AUDIENCE,
      issuer: ISSUER,
      jwks: { cooldownMilliseconds: 1_000, timeoutMilliseconds: 500 },
      jwksUrl: new URL('/certs', server.url),
      keys: { [EDDSA_KEY_ID]: { algorithm: 'EdDSA', publicKey: current.publicKey } },
    })
  }

  function rsaToken(): Promise<string> {
    return new SignJWT({})
      .setProtectedHeader({ alg: 'RS256', kid: RSA_KEY_ID })
      .setSubject('user-1')
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setExpirationTime('5m')
      .sign(rsaPrivateKey)
  }

  test('RS256 da JWKS e EdDSA local aceitos juntos', async () => {
    const verifier = mixedVerifier()
    const local = await eddsaSigner().sign({ expiresInSeconds: 60, subject: 'user-1' })

    expect(codeOf(await verifier.verify(await rsaToken()))).toBe('authenticated')
    expect(codeOf(await verifier.verify(local.token))).toBe('authenticated')
  })

  test('JWKS fora do ar é unavailable, nunca rejected nem autenticado', async () => {
    up = false
    try {
      expect(codeOf(await mixedVerifier().verify(await rsaToken()))).toBe('unavailable')
    } finally {
      up = true
    }
  })
})

describe('configuração', () => {
  test('nenhum erro carrega a chave ou o segredo', async () => {
    const errors: unknown[] = []
    for (const attempt of [
      () => createTokenVerifier({ algorithms: ['HS256'], keys: { k: { algorithm: 'HS256', secret: 'curto-demais' } } }),
      () => createTokenVerifier({ algorithms: ['EdDSA'], keys: { k: { algorithm: 'HS256', secret: LEGACY_SECRET } } }),
      () => createTokenVerifier({ algorithms: ['EdDSA'] }),
    ]) {
      try {
        attempt()
      } catch (error) {
        errors.push(error)
      }
    }
    const badKey = createTokenVerifier({
      algorithms: ['EdDSA'],
      keys: { k: { algorithm: 'EdDSA', publicKey: 'nao-e-chave-secreta-xyz' } },
    })
    const token = (await eddsaSigner(current, 'k').sign({ expiresInSeconds: 60, subject: 'u' })).token
    await badKey.verify(token).catch((error: unknown) => errors.push(error))

    expect(errors).toHaveLength(4)
    for (const error of errors) {
      expect(error).toBeInstanceOf(CryptographyConfigurationError)
      const serialized = `${String(error)} ${JSON.stringify(error)}`
      expect(serialized).not.toContain('curto-demais')
      expect(serialized).not.toContain(LEGACY_SECRET)
      expect(serialized).not.toContain('nao-e-chave-secreta-xyz')
    }
  })

  test('opção da JWKS fora do intervalo vira erro de configuração deste pacote', () => {
    expect(() =>
      createTokenVerifier({
        algorithms: ['RS256'],
        audience: AUDIENCE,
        issuer: ISSUER,
        jwks: { cooldownMilliseconds: 0 },
        jwksUrl: 'https://keycloak.test/certs',
      }),
    ).toThrow(CryptographyConfigurationError)
  })

  test('JWKS remota sem issuer e audience é erro de configuração', () => {
    expect(() => createTokenVerifier({ algorithms: ['RS256'], jwksUrl: 'https://keycloak.test/certs' })).toThrow(
      CryptographyConfigurationError,
    )
  })

  test('createCryptography: capacidade não configurada é erro de configuração', async () => {
    const onlyVerify = createCryptography({
      tokens: { verify: { algorithms: ['EdDSA'], keys: { k: { algorithm: 'EdDSA', publicKey: current.publicKey } } } },
    })

    await expect(onlyVerify.tokens.sign({ expiresInSeconds: 60, subject: 'u' })).rejects.toBeInstanceOf(
      CryptographyConfigurationError,
    )
  })

  test('createCryptography emite e valida com a mesma configuração', async () => {
    const cryptography = createCryptography({
      tokens: {
        sign: { algorithm: 'EdDSA', keyId: EDDSA_KEY_ID, privateKey: current.privateKey },
        verify: {
          algorithms: ['EdDSA'],
          keys: { [EDDSA_KEY_ID]: { algorithm: 'EdDSA', publicKey: current.publicKey } },
        },
      },
    })
    const signed = await cryptography.tokens.sign({ expiresInSeconds: 60, subject: 'user-1' })

    expect(codeOf(await cryptography.tokens.verify(signed.token))).toBe('authenticated')
  })
})
