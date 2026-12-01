/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 *
 * Assinatura/verificação de access token. Viver aqui (não no host) é o que torna isto um módulo de
 * verdade — o host nunca lê nem valida o JWT diretamente.
 *
 * Dois emissores convivem durante a migração do HS256 para EdDSA (ver `AccessTokenConfig`): o HS256
 * legado continua byte a byte como sempre foi (sem `kid`, via `jose`), e o EdDSA sai pelo
 * `@adatechnology/cryptography` com `kid`. A verificação escolhe pelo `alg` do cabeçalho, mas só entre
 * os que a configuração liga.
 */

import { createPrivateKey, createPublicKey } from 'node:crypto'

import { createTokenSigner, createTokenVerifier } from '@adatechnology/cryptography'
import type { TokenSigner, TokenVerificationKey, TokenVerifier } from '@adatechnology/cryptography'
import type { AccessTokenSigningKey, AccessTokenVerificationKey, UserProfile } from '@adatechnology/user-contracts'
import { decodeProtectedHeader, jwtVerify, SignJWT } from 'jose'

const DEFAULT_ACCESS_TOKEN_EXPIRES_IN_SECONDS = 15 * 60
const LEGACY_ALGORITHM = 'HS256'
const EDDSA_ALGORITHM = 'EdDSA'

export type AccessTokenClaims = {
  readonly sub: string
  readonly email: string
  readonly role: string
  readonly companyId?: string
}

export type TokenServiceParams = {
  readonly secret?: string
  readonly signingKey?: AccessTokenSigningKey
  readonly verificationKeys?: readonly AccessTokenVerificationKey[]
  readonly expiresInSeconds?: number
  readonly issuer?: string
  readonly audience?: string
}

const PEM_MARKER = '-----BEGIN'

/** A pública sai da privada: quem emite não precisa configurar as duas. */
export function publicKeyFromPrivateKey(privateKey: string): string {
  const key = privateKey.includes(PEM_MARKER)
    ? createPrivateKey(privateKey)
    : createPrivateKey({ key: Buffer.from(privateKey, 'base64'), format: 'der', type: 'pkcs8' })
  return createPublicKey(key).export({ type: 'spki', format: 'der' }).toString('base64')
}

function eddsaVerificationKeys(params: TokenServiceParams): Record<string, TokenVerificationKey> {
  const keys: Record<string, TokenVerificationKey> = {}
  for (const key of params.verificationKeys ?? [])
    keys[key.keyId] = { algorithm: EDDSA_ALGORITHM, publicKey: key.publicKey }
  if (params.signingKey) {
    keys[params.signingKey.keyId] = {
      algorithm: EDDSA_ALGORITHM,
      publicKey: publicKeyFromPrivateKey(params.signingKey.privateKey),
    }
  }
  return keys
}

function toClaims(payload: Readonly<Record<string, unknown>>): AccessTokenClaims | undefined {
  if (typeof payload.sub !== 'string' || typeof payload.email !== 'string' || typeof payload.role !== 'string') {
    return undefined
  }
  return {
    sub: payload.sub,
    email: payload.email,
    role: payload.role,
    ...(typeof payload.companyId === 'string' ? { companyId: payload.companyId } : {}),
  }
}

export class TokenService {
  private readonly secretKey: Uint8Array | undefined
  private readonly expiresInSeconds: number
  private readonly issuer: string | undefined
  private readonly audience: string | undefined
  private readonly eddsaSigner: TokenSigner | undefined
  private readonly eddsaVerifier: TokenVerifier | undefined

  constructor(params: TokenServiceParams) {
    if (!params.secret && !params.signingKey) throw new Error('TokenService needs a secret or a signingKey')
    this.secretKey = params.secret ? new TextEncoder().encode(params.secret) : undefined
    this.expiresInSeconds = params.expiresInSeconds ?? DEFAULT_ACCESS_TOKEN_EXPIRES_IN_SECONDS
    this.issuer = params.issuer
    this.audience = params.audience
    const scope = {
      ...(params.issuer ? { issuer: params.issuer } : {}),
      ...(params.audience ? { audience: params.audience } : {}),
    }
    this.eddsaSigner = params.signingKey
      ? createTokenSigner({ algorithm: EDDSA_ALGORITHM, ...params.signingKey, ...scope })
      : undefined
    const keys = eddsaVerificationKeys(params)
    this.eddsaVerifier =
      Object.keys(keys).length > 0 ? createTokenVerifier({ algorithms: [EDDSA_ALGORITHM], keys, ...scope }) : undefined
  }

  async sign(profile: UserProfile): Promise<{ accessToken: string; expiresInSeconds: number }> {
    const claims: AccessTokenClaims = {
      sub: profile.id,
      email: profile.email,
      role: profile.role,
      ...(profile.companyId ? { companyId: profile.companyId } : {}),
    }
    if (this.eddsaSigner) {
      const signed = await this.eddsaSigner.sign({
        subject: profile.id,
        expiresInSeconds: this.expiresInSeconds,
        // `sub` vai pelo `subject`: o emissor recusa claim registrada no corpo.
        claims: {
          email: claims.email,
          role: claims.role,
          ...(claims.companyId ? { companyId: claims.companyId } : {}),
        },
      })
      return { accessToken: signed.token, expiresInSeconds: this.expiresInSeconds }
    }
    return { accessToken: await this.signLegacy(claims), expiresInSeconds: this.expiresInSeconds }
  }

  async verify(accessToken: string): Promise<AccessTokenClaims | undefined> {
    let algorithm: unknown
    try {
      algorithm = decodeProtectedHeader(accessToken).alg
    } catch {
      return undefined
    }
    if (algorithm === EDDSA_ALGORITHM && this.eddsaVerifier) {
      const result = await this.eddsaVerifier.verify(accessToken)
      return result.status === 'authenticated' ? toClaims(result.token.claims) : undefined
    }
    if (algorithm === LEGACY_ALGORITHM && this.secretKey) return this.verifyLegacy(accessToken, this.secretKey)
    return undefined
  }

  private async signLegacy(claims: AccessTokenClaims): Promise<string> {
    if (!this.secretKey) throw new Error('TokenService has no secret for HS256')
    let builder = new SignJWT({ ...claims })
      .setProtectedHeader({ alg: LEGACY_ALGORITHM })
      .setSubject(claims.sub)
      .setIssuedAt()
      .setExpirationTime(`${this.expiresInSeconds}s`)
    if (this.issuer) builder = builder.setIssuer(this.issuer)
    if (this.audience) builder = builder.setAudience(this.audience)
    return builder.sign(this.secretKey)
  }

  private async verifyLegacy(accessToken: string, secretKey: Uint8Array): Promise<AccessTokenClaims | undefined> {
    try {
      const { payload } = await jwtVerify(accessToken, secretKey, {
        algorithms: [LEGACY_ALGORITHM],
        ...(this.issuer ? { issuer: this.issuer } : {}),
        ...(this.audience ? { audience: this.audience } : {}),
      })
      return toClaims(payload)
    } catch {
      return undefined
    }
  }
}
