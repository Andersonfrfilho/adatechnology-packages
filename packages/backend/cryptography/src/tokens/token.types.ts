/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */

/**
 * Lista fechada. `EdDSA` (Ed25519) é o algoritmo ativo recomendado; `RS256` e `ES256` existem para
 * conviver com o Keycloak numa migração e `HS256` para conviver com os tokens próprios antigos.
 * `ML-DSA-44/65/87` (FIPS 204, RFC 9964) são as assinaturas pós-quânticas: dependem do runtime
 * (Bun 1.4 ou Node 24.7 em diante) e a configuração recusa com mensagem clara onde não existem.
 */
export const ML_DSA_TOKEN_ALGORITHMS = ['ML-DSA-44', 'ML-DSA-65', 'ML-DSA-87'] as const

export type MlDsaTokenAlgorithm = (typeof ML_DSA_TOKEN_ALGORITHMS)[number]

export const TOKEN_ALGORITHMS = ['EdDSA', 'RS256', 'ES256', 'HS256', ...ML_DSA_TOKEN_ALGORITHMS] as const

export type TokenAlgorithm = (typeof TOKEN_ALGORITHMS)[number]

/** Os algoritmos com que este pacote assina (os outros só se validam). */
export type SigningTokenAlgorithm = 'EdDSA' | MlDsaTokenAlgorithm | 'HS256'

export type AsymmetricTokenAlgorithm = Exclude<TokenAlgorithm, 'HS256'>

export const TOKEN_REJECTION_CODES = [
  'TOKEN_INVALID',
  'TOKEN_EXPIRED',
  'TOKEN_NOT_ACTIVE',
  'TOKEN_CLAIM_MISSING',
  'TOKEN_ALGORITHM_REJECTED',
  'TOKEN_KEY_REJECTED',
] as const

export type TokenRejectionCode = (typeof TOKEN_REJECTION_CODES)[number]

/**
 * Chave de emissão. A privada (Ed25519 ou ML-DSA) vai em PKCS#8, em PEM ou no DER em base64 (o
 * formato que cabe numa variável do Railway; a ML-DSA em PKCS#8 é só a semente, 54 bytes). O
 * `keyId` vai no cabeçalho de todo token: sem ele não há rotação.
 */
export type TokenSigningConfig =
  | {
      readonly algorithm: 'EdDSA' | MlDsaTokenAlgorithm
      readonly keyId: string
      readonly privateKey: string
      readonly issuer?: string
      readonly audience?: string | readonly string[]
    }
  | {
      readonly algorithm: 'HS256'
      readonly keyId: string
      readonly secret: string
      readonly issuer?: string
      readonly audience?: string | readonly string[]
    }

/** Chave local de validação. A pública vai em SPKI, em PEM ou no DER em base64. */
export type TokenVerificationKey =
  | { readonly algorithm: AsymmetricTokenAlgorithm; readonly publicKey: string }
  | { readonly algorithm: 'HS256'; readonly secret: string }

export type TokenRemoteJwksConfig = {
  readonly timeoutMilliseconds?: number
  readonly cooldownMilliseconds?: number
  readonly cacheMaxAgeMilliseconds?: number
  readonly responseSizeLimitBytes?: number
}

export type TokenVerificationConfig = {
  /** Os algoritmos aceitos. O do token nunca decide sozinho: fora desta lista é recusado. */
  readonly algorithms: readonly TokenAlgorithm[]
  /** Quando presentes, `iss` e `aud` passam a ser obrigatórios no token. A JWKS remota exige os dois. */
  readonly issuer?: string
  readonly audience?: string | readonly string[]
  /** Chaves locais por `kid`. */
  readonly keys?: Readonly<Record<string, TokenVerificationKey>>
  /**
   * Só para a convivência com tokens antigos emitidos sem `kid`: qual chave local os valida. Sem
   * isto, token sem `kid` é recusado.
   */
  readonly keyIdForTokensWithoutKeyId?: string
  /** JWKS remota (Keycloak). Consultada só para `kid` que não é local. */
  readonly jwksUrl?: string | URL
  readonly jwks?: TokenRemoteJwksConfig
  readonly requiredClaims?: readonly string[]
  readonly clockToleranceSeconds?: number
}

export type VerifiedToken = {
  readonly subject: string
  readonly keyId: string | undefined
  readonly algorithm: TokenAlgorithm
  readonly expiresAt: number
  readonly issuer: string | undefined
  readonly audience: string | readonly string[] | undefined
  readonly claims: Readonly<Record<string, unknown>>
}

export type TokenVerificationResult =
  | { readonly status: 'authenticated'; readonly token: VerifiedToken }
  | { readonly status: 'rejected'; readonly code: TokenRejectionCode }
  /** A JWKS não respondeu. O host responde 503: nunca é "inválido" e nunca é autenticado. */
  | { readonly status: 'unavailable' }

export type TokenSignInput = {
  readonly subject: string
  readonly expiresInSeconds: number
  readonly claims?: Readonly<Record<string, unknown>>
}

export type SignedToken = {
  readonly token: string
  readonly keyId: string
  readonly algorithm: TokenAlgorithm
  readonly expiresAt: number
}

export type TokenSigner = {
  readonly sign: (input: TokenSignInput) => Promise<SignedToken>
}

export type TokenVerifier = {
  readonly verify: (token: string) => Promise<TokenVerificationResult>
}
