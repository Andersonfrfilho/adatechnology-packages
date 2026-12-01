/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * ML-DSA (FIPS 204, RFC 9964) nos tokens próprios. Depende do runtime: no Bun 1.3 a ML-DSA não
 * existe e só o bloco "runtime sem ML-DSA" roda; no Bun 1.4 roda o resto. A CI roda este arquivo
 * nos dois Bun, e com `REQUIRE_ML_DSA=1` a falta de suporte é falha, não teste pulado.
 */
import { beforeAll, describe, expect, test } from 'bun:test'
import { SignJWT } from 'jose'
import {
  createTokenSigner,
  createTokenVerifier,
  CryptographyConfigurationError,
  generateTokenKeyPair,
  isTokenAlgorithmAvailable,
  type GeneratedTokenKeyPair,
  type TokenVerificationResult,
} from '../src'

const ISSUER = 'https://emissor.test'
const AUDIENCE = 'api-test'
const ML_DSA_KEY_ID = 'pq-2026-12'
const EDDSA_KEY_ID = 'ed-2026-12'

const available = await isTokenAlgorithmAvailable('ML-DSA-65')
const required = process.env.REQUIRE_ML_DSA === '1'

function codeOf(result: TokenVerificationResult): string {
  return result.status === 'rejected' ? result.code : result.status
}

function headerOf(token: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(token.split('.')[0] ?? '', 'base64url').toString('utf8'))
}

test('o runtime exigido pela CI tem ML-DSA', () => {
  if (required) expect(available).toBe(true)
})

describe.if(!available)('runtime sem ML-DSA', () => {
  test('gerar, assinar e validar com ML-DSA recusam com a causa, sem cair para outro algoritmo', async () => {
    await expect(generateTokenKeyPair({ algorithm: 'ML-DSA-65' })).rejects.toThrow(/not available in this runtime/)
    const signer = createTokenSigner({ algorithm: 'ML-DSA-65', keyId: ML_DSA_KEY_ID, privateKey: 'AAAA' })
    await expect(signer.sign({ subject: 'user-1', expiresInSeconds: 60 })).rejects.toThrow(
      CryptographyConfigurationError,
    )
  })
})

describe.if(available)('ML-DSA-65 com chave local', () => {
  let current: GeneratedTokenKeyPair
  let foreign: GeneratedTokenKeyPair
  let classic: GeneratedTokenKeyPair

  beforeAll(async () => {
    current = await generateTokenKeyPair({ algorithm: 'ML-DSA-65' })
    foreign = await generateTokenKeyPair({ algorithm: 'ML-DSA-65' })
    classic = await generateTokenKeyPair()
  })

  const signerFor = (pair: GeneratedTokenKeyPair, keyId = ML_DSA_KEY_ID) =>
    createTokenSigner({
      algorithm: 'ML-DSA-65',
      audience: AUDIENCE,
      issuer: ISSUER,
      keyId,
      privateKey: pair.privateKey,
    })

  const verifier = () =>
    createTokenVerifier({
      algorithms: ['EdDSA', 'ML-DSA-65'],
      audience: AUDIENCE,
      issuer: ISSUER,
      keys: {
        [ML_DSA_KEY_ID]: { algorithm: 'ML-DSA-65', publicKey: current.publicKey },
        [EDDSA_KEY_ID]: { algorithm: 'EdDSA', publicKey: classic.publicKey },
      },
    })

  test('a privada é só a semente (cabe numa variável) e a pública é a SPKI de 1.974 bytes', () => {
    expect(Buffer.from(current.privateKey, 'base64').byteLength).toBe(54)
    expect(Buffer.from(current.publicKey, 'base64').byteLength).toBe(1974)
  })

  test('assina com alg e kid e valida devolvendo o dono e as claims', async () => {
    const signed = await signerFor(current).sign({ subject: 'user-1', expiresInSeconds: 60, claims: { role: 'admin' } })
    expect(headerOf(signed.token)).toMatchObject({ alg: 'ML-DSA-65', kid: ML_DSA_KEY_ID })
    expect(signed.algorithm).toBe('ML-DSA-65')
    const result = await verifier().verify(signed.token)
    expect(result.status).toBe('authenticated')
    if (result.status === 'authenticated') {
      expect(result.token.subject).toBe('user-1')
      expect(result.token.algorithm).toBe('ML-DSA-65')
      expect(result.token.claims.role).toBe('admin')
    }
  })

  test('convive com EdDSA: cada kid vale só pelo próprio algoritmo', async () => {
    const eddsa = await createTokenSigner({
      algorithm: 'EdDSA',
      audience: AUDIENCE,
      issuer: ISSUER,
      keyId: EDDSA_KEY_ID,
      privateKey: classic.privateKey,
    }).sign({ subject: 'user-1', expiresInSeconds: 60 })
    expect(codeOf(await verifier().verify(eddsa.token))).toBe('authenticated')

    const wrongKid = await createTokenSigner({
      algorithm: 'EdDSA',
      audience: AUDIENCE,
      issuer: ISSUER,
      keyId: ML_DSA_KEY_ID,
      privateKey: classic.privateKey,
    }).sign({ subject: 'user-1', expiresInSeconds: 60 })
    expect(codeOf(await verifier().verify(wrongKid.token))).toBe('TOKEN_KEY_REJECTED')
  })

  test('outra chave ML-DSA com o mesmo kid é recusada', async () => {
    const forged = await signerFor(foreign).sign({ subject: 'user-1', expiresInSeconds: 60 })
    expect(codeOf(await verifier().verify(forged.token))).toBe('TOKEN_INVALID')
  })

  test('ML-DSA fora da lista aceita é recusado pelo algoritmo', async () => {
    const signed = await signerFor(current).sign({ subject: 'user-1', expiresInSeconds: 60 })
    const onlyClassic = createTokenVerifier({
      algorithms: ['EdDSA'],
      keys: { [EDDSA_KEY_ID]: { algorithm: 'EdDSA', publicKey: classic.publicKey } },
    })
    expect(codeOf(await onlyClassic.verify(signed.token))).toBe('TOKEN_ALGORITHM_REJECTED')
  })

  test('cabeçalho trocado para ML-DSA-44 sobre o kid de ML-DSA-65 é recusado', async () => {
    const signed = await signerFor(current).sign({ subject: 'user-1', expiresInSeconds: 60 })
    const [, payload, signature] = signed.token.split('.')
    const header = Buffer.from(JSON.stringify({ alg: 'ML-DSA-44', kid: ML_DSA_KEY_ID, typ: 'JWT' })).toString(
      'base64url',
    )
    const withAllLevels = createTokenVerifier({
      algorithms: ['ML-DSA-44', 'ML-DSA-65'],
      keys: { [ML_DSA_KEY_ID]: { algorithm: 'ML-DSA-65', publicKey: current.publicKey } },
    })
    expect(codeOf(await withAllLevels.verify(`${header}.${payload}.${signature}`))).toBe('TOKEN_KEY_REJECTED')
  })

  test('chave de nível diferente do declarado é recusada na configuração', async () => {
    const level44 = await generateTokenKeyPair({ algorithm: 'ML-DSA-44' })
    const signer = createTokenSigner({ algorithm: 'ML-DSA-65', keyId: ML_DSA_KEY_ID, privateKey: level44.privateKey })
    await expect(signer.sign({ subject: 'user-1', expiresInSeconds: 60 })).rejects.toThrow(
      CryptographyConfigurationError,
    )
  })

  test('token vencido é recusado', async () => {
    const expired = await new SignJWT({})
      .setProtectedHeader({ alg: 'ML-DSA-65', kid: ML_DSA_KEY_ID })
      .setSubject('user-1')
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 120)
      .sign(await importForTest(current.privateKey))
    expect(codeOf(await verifier().verify(expired))).toBe('TOKEN_EXPIRED')
  })

  test('com JWKS remota configurada, ML-DSA continua só local (o Keycloak não emite ML-DSA)', async () => {
    const mixed = createTokenVerifier({
      algorithms: ['RS256', 'ML-DSA-65'],
      audience: AUDIENCE,
      issuer: ISSUER,
      jwksUrl: 'https://keycloak.invalid/certs',
      keys: { [ML_DSA_KEY_ID]: { algorithm: 'ML-DSA-65', publicKey: current.publicKey } },
    })
    const signed = await signerFor(current).sign({ subject: 'user-1', expiresInSeconds: 60 })
    expect(codeOf(await mixed.verify(signed.token))).toBe('authenticated')
  })
})

async function importForTest(privateKey: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'pkcs8',
    Buffer.from(privateKey, 'base64'),
    { name: 'ML-DSA-65' } as unknown as AlgorithmIdentifier,
    false,
    ['sign'],
  )
}
