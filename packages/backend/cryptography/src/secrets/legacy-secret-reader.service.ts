/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
import { createDecipheriv, createHash, scryptSync } from 'node:crypto'

import { CryptographyConfigurationError, CryptographyInputError } from '../cryptography.error'
import type { LegacySecretFormats, OpenLegacySecretInput } from './secret.types'

const ALGORITHM = 'aes-256-gcm'
const KEY_BYTES = 32
const IV_BYTES = 12
const TAG_BYTES = 16
const INFRA_VERSION = 'v1'
const INFRA_AAD_PREFIX = 'ada.infra.railway-token'
const INFRA_KEY_ID_BYTES = 8

type AesKey = { readonly bytes: Uint8Array }

type LegacyKeys = {
  readonly infra?: AesKey & { readonly keyId: string }
  readonly scrypt?: AesKey
}

function deriveLegacyKeys(formats: LegacySecretFormats | undefined): LegacyKeys {
  const infraKey = formats?.infraSecretV1?.key
  if (infraKey !== undefined && infraKey.length !== KEY_BYTES) {
    throw new CryptographyConfigurationError('legacy.infraSecretV1.key must have 32 bytes')
  }
  const scrypt = formats?.scryptAesGcm
  if (scrypt !== undefined && (scrypt.secret.length === 0 || scrypt.salt.length === 0)) {
    throw new CryptographyConfigurationError('legacy.scryptAesGcm needs a secret and a salt')
  }
  return {
    ...(infraKey === undefined
      ? {}
      : {
          infra: {
            bytes: Uint8Array.from(infraKey),
            keyId: createHash('sha256').update(infraKey).digest().subarray(0, INFRA_KEY_ID_BYTES).toString('hex'),
          },
        }),
    // scrypt é caro de propósito: deriva uma vez só, e o segredo em texto não fica guardado.
    ...(scrypt === undefined ? {} : { scrypt: { bytes: scryptSync(scrypt.secret, scrypt.salt, KEY_BYTES) } }),
  }
}

type DecryptParams = {
  readonly key: Uint8Array
  readonly iv: Buffer
  readonly tag: Buffer
  readonly data: Buffer
  readonly aad?: Buffer
}

function decryptGcm(params: DecryptParams): Uint8Array {
  if (params.iv.length !== IV_BYTES || params.tag.length !== TAG_BYTES) {
    throw new CryptographyInputError('legacy_malformed')
  }
  try {
    const decipher = createDecipheriv(ALGORITHM, params.key, params.iv, { authTagLength: TAG_BYTES })
    if (params.aad !== undefined) decipher.setAAD(params.aad)
    decipher.setAuthTag(params.tag)
    return new Uint8Array(Buffer.concat([decipher.update(params.data), decipher.final()]))
  } catch {
    throw new CryptographyInputError('legacy_authentication_failed')
  }
}

function openInfraSecret(
  key: LegacyKeys['infra'],
  input: Extract<OpenLegacySecretInput, { format: 'infra-secret-v1' }>,
) {
  if (key === undefined) throw new CryptographyConfigurationError('legacy.infraSecretV1 is not configured')
  const parts = input.sealed.split('.')
  const [version, keyId, iv, tag, data] = parts
  if (parts.length !== 5 || version !== INFRA_VERSION) throw new CryptographyInputError('legacy_malformed')
  if (keyId !== key.keyId) throw new CryptographyInputError('legacy_key_mismatch')
  return decryptGcm({
    key: key.bytes,
    iv: Buffer.from(iv ?? '', 'base64url'),
    tag: Buffer.from(tag ?? '', 'base64url'),
    data: Buffer.from(data ?? '', 'base64url'),
    aad: Buffer.from(`${INFRA_AAD_PREFIX}|${key.keyId}|${input.provider}|${input.workspaceId}`, 'utf8'),
  })
}

function openScryptSecret(key: LegacyKeys['scrypt'], sealed: string) {
  if (key === undefined) throw new CryptographyConfigurationError('legacy.scryptAesGcm is not configured')
  const parts = sealed.split('.')
  const [iv, tag, data] = parts
  if (parts.length !== 3) throw new CryptographyInputError('legacy_malformed')
  return decryptGcm({
    key: key.bytes,
    iv: Buffer.from(iv ?? '', 'base64'),
    tag: Buffer.from(tag ?? '', 'base64'),
    data: Buffer.from(data ?? '', 'base64'),
  })
}

export function createLegacySecretReader(formats: LegacySecretFormats | undefined) {
  const keys = deriveLegacyKeys(formats)
  return (input: OpenLegacySecretInput): Uint8Array => {
    if (input.format === 'infra-secret-v1') return openInfraSecret(keys.infra, input)
    if (input.format === 'scrypt-aes-gcm') return openScryptSecret(keys.scrypt, input.sealed)
    throw new CryptographyInputError('legacy_malformed')
  }
}
