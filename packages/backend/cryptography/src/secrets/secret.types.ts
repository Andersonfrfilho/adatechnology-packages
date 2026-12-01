/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
import type {
  DecryptSecretInput,
  EncryptSecretInput,
  SecretEnvelopeV1,
  SecretKeyRing,
} from '@adatechnology/secret-envelope'

/**
 * Formatos antigos que só se LEEM. Nada sai deles: quem lê um segredo antigo o regrava com `seal`.
 *
 * - `infraSecretV1`: o `infraSecretCipher` do `@adatechnology/infra-module` (api-ada), texto
 *   `v1.<keyId>.<iv>.<tag>.<dados>` em base64url, AES-256-GCM com AAD `prefixo|keyId|provedor|workspace`.
 * - `scryptAesGcm`: o `SecretCipher` do comandada, texto `<iv>.<tag>.<dados>` em base64, chave
 *   `scrypt(segredo, sal, 32)` e sem AAD.
 */
export type LegacySecretFormats = {
  readonly infraSecretV1?: { readonly key: Uint8Array }
  readonly scryptAesGcm?: { readonly secret: string; readonly salt: string }
}

export const LEGACY_SECRET_FORMATS = Object.freeze(['infra-secret-v1', 'scrypt-aes-gcm'] as const)

export type LegacySecretFormat = (typeof LEGACY_SECRET_FORMATS)[number]

export type OpenLegacySecretInput =
  | {
      readonly format: 'infra-secret-v1'
      readonly sealed: string
      readonly provider: string
      readonly workspaceId: string
    }
  | { readonly format: 'scrypt-aes-gcm'; readonly sealed: string }

export const LEGACY_SECRET_REJECTION_REASONS = Object.freeze([
  'legacy_malformed',
  'legacy_key_mismatch',
  'legacy_authentication_failed',
] as const)

export type SecretsConfig = {
  /** Chaveiro do envelope atual (`@adatechnology/secret-envelope`). Sem ele, só `openLegacy` funciona. */
  readonly keyRing?: SecretKeyRing
  readonly legacy?: LegacySecretFormats
}

export type Secrets = {
  readonly seal: (input: EncryptSecretInput) => Promise<SecretEnvelopeV1>
  readonly open: (input: DecryptSecretInput) => Promise<Uint8Array>
  /** Só leitura. Erro de leitura é `CryptographyInputError` com um dos `LEGACY_SECRET_REJECTION_REASONS`. */
  readonly openLegacy: (input: OpenLegacySecretInput) => Uint8Array
}
