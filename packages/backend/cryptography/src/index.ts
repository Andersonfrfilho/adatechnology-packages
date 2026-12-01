/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
export { createCryptography } from './cryptography.factory'
export type { Cryptography, CryptographyConfig } from './cryptography.factory'
export { CryptographyConfigurationError, CryptographyInputError } from './cryptography.error'
export { createTokenSigner } from './tokens/token-signer.factory'
export { createTokenVerifier } from './tokens/token-verifier.factory'
export { generateTokenKeyPair, isTokenAlgorithmAvailable } from './tokens/token-key.service'
export type { GeneratedTokenKeyPair } from './tokens/token-key.service'
export { ML_DSA_TOKEN_ALGORITHMS, TOKEN_ALGORITHMS, TOKEN_REJECTION_CODES } from './tokens/token.types'
export type {
  AsymmetricTokenAlgorithm,
  MlDsaTokenAlgorithm,
  SigningTokenAlgorithm,
  SignedToken,
  TokenAlgorithm,
  TokenRejectionCode,
  TokenRemoteJwksConfig,
  TokenSigner,
  TokenSignInput,
  TokenSigningConfig,
  TokenVerificationConfig,
  TokenVerificationKey,
  TokenVerificationResult,
  TokenVerifier,
  VerifiedToken,
} from './tokens/token.types'
export { createSecrets } from './secrets/secrets.factory'
export { LEGACY_SECRET_FORMATS, LEGACY_SECRET_REJECTION_REASONS } from './secrets/secret.types'
export type {
  LegacySecretFormat,
  LegacySecretFormats,
  OpenLegacySecretInput,
  Secrets,
  SecretsConfig,
} from './secrets/secret.types'
export {
  SECRET_ENVELOPE_ERROR_CODES,
  SecretEnvelopeConfigurationError,
  SecretEnvelopeError,
} from '@adatechnology/secret-envelope'
export type {
  DecryptSecretInput,
  EncryptSecretInput,
  SecretEnvelopeErrorCode,
  SecretEnvelopeV1,
  SecretKeyRing,
} from '@adatechnology/secret-envelope'
export { createPasswords } from './passwords/passwords.factory'
export type { PasswordVerification, Passwords, PasswordsConfig, PasswordVerifyInput } from './passwords/password.types'
