/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
import { SignJWT } from 'jose'
import { CryptographyConfigurationError, CryptographyInputError } from '../cryptography.error'
import { encodeSecret, importPrivateSigningKey, isMlDsaAlgorithm, type ImportedKey } from './token-key.service'
import type { SignedToken, TokenSigner, TokenSigningConfig } from './token.types'

/** Claims que o signer controla: vir delas pelo `claims` seria sobrescrever expiração ou dono. */
const RESERVED_CLAIMS = new Set(['sub', 'exp', 'iat', 'nbf', 'iss', 'aud', 'jti'])
const MAXIMUM_EXPIRES_IN_SECONDS = 400 * 24 * 60 * 60

export function createTokenSigner(config: TokenSigningConfig): TokenSigner {
  if (typeof config.keyId !== 'string' || config.keyId.trim() === '') {
    throw new CryptographyConfigurationError('signing keyId is required')
  }
  if (config.algorithm !== 'EdDSA' && config.algorithm !== 'HS256' && !isMlDsaAlgorithm(config.algorithm)) {
    throw new CryptographyConfigurationError('signing algorithm must be EdDSA, ML-DSA-44/65/87 or HS256')
  }
  const key: Promise<ImportedKey> =
    config.algorithm === 'HS256'
      ? Promise.resolve(encodeSecret(config.secret))
      : importPrivateSigningKey(config.privateKey, config.algorithm)
  // A chave inválida aparece no primeiro `sign`; o `catch` vazio só evita a rejeição sem dono.
  key.catch(() => undefined)

  return {
    async sign(input): Promise<SignedToken> {
      assertSignInput(input.subject, input.expiresInSeconds, input.claims)
      const issuedAt = Math.floor(Date.now() / 1000)
      const expiresAt = issuedAt + input.expiresInSeconds
      let builder = new SignJWT({ ...input.claims })
        .setProtectedHeader({ alg: config.algorithm, kid: config.keyId, typ: 'JWT' })
        .setSubject(input.subject)
        .setIssuedAt(issuedAt)
        .setExpirationTime(expiresAt)
        .setJti(crypto.randomUUID())
      if (config.issuer !== undefined) builder = builder.setIssuer(config.issuer)
      if (config.audience !== undefined) builder = builder.setAudience(toAudience(config.audience))
      const token = await builder.sign(await key)
      return { algorithm: config.algorithm, expiresAt, keyId: config.keyId, token }
    },
  }
}

function assertSignInput(
  subject: string,
  expiresInSeconds: number,
  claims: Readonly<Record<string, unknown>> | undefined,
): void {
  if (typeof subject !== 'string' || subject.trim() === '') {
    throw new CryptographyInputError('subject is required')
  }
  if (!Number.isInteger(expiresInSeconds) || expiresInSeconds <= 0 || expiresInSeconds > MAXIMUM_EXPIRES_IN_SECONDS) {
    throw new CryptographyInputError('expiresInSeconds must be a positive integer up to 400 days')
  }
  for (const name of Object.keys(claims ?? {})) {
    if (RESERVED_CLAIMS.has(name)) throw new CryptographyInputError(`claim ${name} is controlled by the signer`)
  }
}

function toAudience(value: string | readonly string[]): string | string[] {
  return typeof value === 'string' ? value : [...value]
}
