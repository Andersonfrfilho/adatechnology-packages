/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
import {
  createKeycloakJwtVerifier,
  KeycloakJwtVerificationError,
  type KeycloakJwtVerifier,
} from '@adatechnology/keycloak-jwt'
import { decodeProtectedHeader, errors, jwtVerify } from 'jose'
import { CryptographyConfigurationError } from '../cryptography.error'
import { encodeSecret, importPublicVerificationKey, isMlDsaAlgorithm, type ImportedKey } from './token-key.service'
import {
  TOKEN_ALGORITHMS,
  type AsymmetricTokenAlgorithm,
  type MlDsaTokenAlgorithm,
  type TokenAlgorithm,
  type TokenRejectionCode,
  type TokenVerificationConfig,
  type TokenVerificationResult,
  type TokenVerifier,
} from './token.types'

type RemoteTokenAlgorithm = Exclude<AsymmetricTokenAlgorithm, MlDsaTokenAlgorithm>

type LocalKey = { readonly algorithm: TokenAlgorithm; readonly key: Promise<ImportedKey> }

const BASE_REQUIRED_CLAIMS = ['sub', 'exp'] as const

/**
 * Valida token com chave local por `kid` e, para `kid` que não é local, com a JWKS remota. A ordem
 * das recusas é a da spec: algoritmo fora da lista, `kid` ausente ou desconhecido, `kid` de outro
 * algoritmo, assinatura, claims.
 */
export function createTokenVerifier(config: TokenVerificationConfig): TokenVerifier {
  const algorithms = validateAlgorithms(config.algorithms)
  const localKeys = importLocalKeys(config, algorithms)
  const remote = createRemoteVerifier(config, algorithms)
  if (localKeys.size === 0 && remote === undefined) {
    throw new CryptographyConfigurationError('verification needs local keys or a jwksUrl')
  }
  const requiredClaims = [...new Set([...BASE_REQUIRED_CLAIMS, ...(config.requiredClaims ?? [])])]

  return {
    async verify(token): Promise<TokenVerificationResult> {
      const header = readHeader(token)
      if (header === undefined) return rejected('TOKEN_INVALID')
      if (!algorithms.has(header.algorithm)) return rejected('TOKEN_ALGORITHM_REJECTED')
      const keyId = header.keyId ?? config.keyIdForTokensWithoutKeyId
      if (keyId === undefined) return rejected('TOKEN_KEY_REJECTED')
      const local = localKeys.get(keyId)
      if (local !== undefined) {
        if (local.algorithm !== header.algorithm) return rejected('TOKEN_KEY_REJECTED')
        return verifyLocally({ config, header, key: await local.key, requiredClaims, token })
      }
      if (remote === undefined || header.keyId === undefined) return rejected('TOKEN_KEY_REJECTED')
      return verifyRemotely(remote, token, header)
    },
  }
}

type Header = { readonly algorithm: TokenAlgorithm; readonly keyId: string | undefined }

function readHeader(token: string): Header | undefined {
  try {
    const header = decodeProtectedHeader(token)
    if (typeof header.alg !== 'string') return undefined
    const keyId = typeof header.kid === 'string' && header.kid.trim() !== '' ? header.kid : undefined
    // `alg` fora da lista conhecida cai como `none`: a checagem seguinte o recusa.
    const algorithm = (TOKEN_ALGORITHMS as readonly string[]).includes(header.alg) ? header.alg : 'none'
    return { algorithm: algorithm as TokenAlgorithm, keyId }
  } catch {
    return undefined
  }
}

async function verifyLocally(input: {
  readonly config: TokenVerificationConfig
  readonly header: Header
  readonly key: ImportedKey
  readonly requiredClaims: readonly string[]
  readonly token: string
}): Promise<TokenVerificationResult> {
  try {
    const { payload } = await jwtVerify(input.token, input.key, {
      algorithms: [input.header.algorithm],
      ...(input.config.issuer === undefined ? {} : { issuer: input.config.issuer }),
      ...(input.config.audience === undefined ? {} : { audience: [...toArray(input.config.audience)] }),
      requiredClaims: [...input.requiredClaims],
      ...(input.config.clockToleranceSeconds === undefined
        ? {}
        : { clockTolerance: input.config.clockToleranceSeconds }),
    })
    return authenticated(payload, input.header)
  } catch (error) {
    return rejected(classifyJoseError(error))
  }
}

async function verifyRemotely(
  remote: KeycloakJwtVerifier,
  token: string,
  header: Header,
): Promise<TokenVerificationResult> {
  try {
    const verified = await remote.verify(token)
    return authenticated(verified.claims, header)
  } catch (error) {
    if (!(error instanceof KeycloakJwtVerificationError)) return rejected('TOKEN_INVALID')
    if (error.code === 'JWKS_UNAVAILABLE') return { status: 'unavailable' }
    return rejected(error.code)
  }
}

function authenticated(claims: Readonly<Record<string, unknown>>, header: Header): TokenVerificationResult {
  if (typeof claims.sub !== 'string' || claims.sub.trim() === '' || typeof claims.exp !== 'number') {
    return rejected('TOKEN_CLAIM_MISSING')
  }
  const audience = claims.aud
  return {
    status: 'authenticated',
    token: {
      algorithm: header.algorithm,
      audience: typeof audience === 'string' || Array.isArray(audience) ? (audience as string | string[]) : undefined,
      claims: Object.freeze({ ...claims }),
      expiresAt: claims.exp,
      issuer: typeof claims.iss === 'string' ? claims.iss : undefined,
      keyId: header.keyId,
      subject: claims.sub,
    },
  }
}

function rejected(code: TokenRejectionCode): TokenVerificationResult {
  return { code, status: 'rejected' }
}

function classifyJoseError(error: unknown): TokenRejectionCode {
  if (error instanceof errors.JWTExpired) return 'TOKEN_EXPIRED'
  if (error instanceof errors.JWTClaimValidationFailed) {
    if (error.reason === 'missing') return 'TOKEN_CLAIM_MISSING'
    if (error.claim === 'nbf') return 'TOKEN_NOT_ACTIVE'
    return 'TOKEN_INVALID'
  }
  if (error instanceof errors.JOSEAlgNotAllowed) return 'TOKEN_ALGORITHM_REJECTED'
  return 'TOKEN_INVALID'
}

function validateAlgorithms(algorithms: readonly TokenAlgorithm[]): ReadonlySet<TokenAlgorithm> {
  if (!Array.isArray(algorithms) || algorithms.length === 0) {
    throw new CryptographyConfigurationError('verification algorithms must not be empty')
  }
  for (const algorithm of algorithms) {
    if (!(TOKEN_ALGORITHMS as readonly string[]).includes(algorithm)) {
      throw new CryptographyConfigurationError(`algorithm ${String(algorithm)} is not supported`)
    }
  }
  return new Set(algorithms)
}

function importLocalKeys(
  config: TokenVerificationConfig,
  algorithms: ReadonlySet<TokenAlgorithm>,
): ReadonlyMap<string, LocalKey> {
  const keys = new Map<string, LocalKey>()
  for (const [keyId, definition] of Object.entries(config.keys ?? {})) {
    if (keyId.trim() === '') throw new CryptographyConfigurationError('local key ids must not be empty')
    if (!algorithms.has(definition.algorithm)) {
      throw new CryptographyConfigurationError(`local key ${keyId} uses an algorithm outside the accepted list`)
    }
    const key: Promise<ImportedKey> =
      definition.algorithm === 'HS256'
        ? Promise.resolve(encodeSecret(definition.secret))
        : importPublicVerificationKey(definition.publicKey, definition.algorithm)
    key.catch(() => undefined)
    keys.set(keyId, { algorithm: definition.algorithm, key })
  }
  const fallback = config.keyIdForTokensWithoutKeyId
  if (fallback !== undefined && !keys.has(fallback)) {
    throw new CryptographyConfigurationError('keyIdForTokensWithoutKeyId must name a local key')
  }
  return keys
}

function createRemoteVerifier(
  config: TokenVerificationConfig,
  algorithms: ReadonlySet<TokenAlgorithm>,
): KeycloakJwtVerifier | undefined {
  if (config.jwksUrl === undefined) return undefined
  if (config.issuer === undefined || config.audience === undefined) {
    throw new CryptographyConfigurationError('a remote JWKS requires issuer and audience')
  }
  // A JWKS remota é a do Keycloak, que ainda não assina com ML-DSA: ML-DSA só vale por chave local.
  const remoteAlgorithms = [...algorithms].filter(
    (algorithm): algorithm is RemoteTokenAlgorithm => algorithm !== 'HS256' && !isMlDsaAlgorithm(algorithm),
  )
  if (remoteAlgorithms.length === 0) {
    throw new CryptographyConfigurationError('a remote JWKS needs an asymmetric algorithm')
  }
  try {
    return createKeycloakJwtVerifier({
      algorithms: remoteAlgorithms,
      audience: config.audience,
      issuer: config.issuer,
      jwksUri: config.jwksUrl,
      ...(config.jwks === undefined ? {} : { jwks: config.jwks }),
      ...(config.requiredClaims === undefined ? {} : { requiredClaims: config.requiredClaims }),
      ...(config.clockToleranceSeconds === undefined ? {} : { clockToleranceSeconds: config.clockToleranceSeconds }),
    })
  } catch {
    throw new CryptographyConfigurationError('remote JWKS configuration is invalid')
  }
}

function toArray(value: string | readonly string[]): readonly string[] {
  return typeof value === 'string' ? [value] : value
}
