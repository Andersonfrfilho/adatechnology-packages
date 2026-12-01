/**
 * Copyright (c) 2026 Ada Technology. MIT License.
 */
import { createSecretEnvelopeProvider } from '@adatechnology/secret-envelope'

import { CryptographyConfigurationError } from '../cryptography.error'
import { createLegacySecretReader } from './legacy-secret-reader.service'
import type { Secrets, SecretsConfig } from './secret.types'

/**
 * Segredos guardados. Escrever é sempre o envelope atual (AES-256-GCM com `keyId` e AAD); os formatos
 * antigos só se leem, para a migração reler e regravar cada linha.
 */
export function createSecrets(config: SecretsConfig): Secrets {
  const envelope = config.keyRing === undefined ? undefined : createSecretEnvelopeProvider(config.keyRing)
  const openLegacy = createLegacySecretReader(config.legacy)
  const requireEnvelope = () => {
    if (envelope === undefined) throw new CryptographyConfigurationError('secrets.keyRing is not configured')
    return envelope
  }
  return {
    seal: async (input) => requireEnvelope().encrypt(input),
    open: async (input) => requireEnvelope().decrypt(input),
    openLegacy,
  }
}
